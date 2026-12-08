import { describe, expect, it } from 'vitest';
import {
  canPlayCard,
  createEmptyManaPool,
  createEmptyStatuses,
  createMatch,
  dispatchAction,
  getActiveRelics,
  getBoardMinions,
  getEffectiveCreatureStats,
  MAX_CREATURE_SLOTS,
  MAX_RELIC_SLOTS,
  type GameState,
  type ManaPool,
  type MinionInstance,
} from '@/engine';

function createPlayingState(): GameState {
  for (let seed = 1; seed < 200; seed++) {
    const created = createMatch({
      playerDeckId: 'wu_aegis',
      aiDeckId: 'black_deck',
      aiDifficulty: 'normal',
      seed,
    });
    if (created.state.firstPlayer === 'player') {
      const s1 = dispatchAction(created.state, {
        type: 'CONFIRM_MULLIGAN',
        playerId: 'player',
        replaceInstanceIds: [],
      }).state;
      const s2 = dispatchAction(s1, {
        type: 'CONFIRM_MULLIGAN',
        playerId: 'ai',
        replaceInstanceIds: [],
      }).state;
      return dispatchAction(s2, {
        type: 'PICK_TURN_MANA',
        playerId: 'player',
        color: 'WHITE',
      }).state;
    }
  }
  throw new Error('Seed not found');
}

function makeCreature(overrides: Partial<MinionInstance> = {}): MinionInstance {
  return {
    instanceId: 'm_1',
    cardId: 'iron_golem',
    ownerId: 'player',
    slotIndex: 0,
    attack: 2,
    health: 3,
    maxHealth: 3,
    baseAttack: 2,
    baseHealth: 3,
    armor: 0,
    keywords: [],
    tempAttackBonus: 0,
    tempHealthBonus: 0,
    tempKeywords: [],
    statuses: createEmptyStatuses(),
    tapped: false,
    summoningSickness: false,
    activatedUsedThisTurn: false,
    ...overrides,
  };
}

function makeBoard(creatures: MinionInstance[]): (MinionInstance | null)[] {
  const board: (MinionInstance | null)[] = Array.from({ length: MAX_CREATURE_SLOTS }, () => null);
  creatures.forEach((c, idx) => {
    const slot = c.slotIndex >= 0 && c.slotIndex < MAX_CREATURE_SLOTS ? c.slotIndex : idx;
    board[slot] = { ...c, slotIndex: slot };
  });
  return board;
}

function poolOf(partial: Partial<ManaPool>): ManaPool {
  return { ...createEmptyManaPool(), ...partial };
}

describe('v2 7-Slot Positioning, Relics, Graveyard Reanimate & Blue X Abilities', () => {
  it('supports free 7-slot placement and applies Flank (0/6), Center (3), and Adjacent Auras', () => {
    const base = createPlayingState();
    let state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          manaPool: poolOf({ RED: 4, GREEN: 10, WHITE: 6 }),
          maxManaPool: poolOf({ RED: 4, GREEN: 10, WHITE: 6 }),
          hand: [
            { instanceId: 'h_raider', cardId: 'cinder_raider' }, // 4/1 FLANK (+2 atk)
            { instanceId: 'h_colossus', cardId: 'heartwood_colossus' }, // 6/7 CENTER (+2/+2 + VIGILANCE)
            { instanceId: 'h_wolf', cardId: 'timber_wolf_alpha' }, // 3/3 ADJACENT_AURA (+1/+1) + token 1/1
          ],
        },
      },
    };

    // 1. Place Flank creature on slot 6 -> 4 + 2 = 6 attack
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'h_raider',
      slotIndex: 6,
    }).state;
    const raider = state.players.player.board[6]!;
    expect(raider.slotIndex).toBe(6);
    expect(getEffectiveCreatureStats(state, raider).attack).toBe(6);

    // Attempting to play onto already-occupied slot 6 fails
    expect(canPlayCard(state, 'player', 'h_colossus', 0, 6).valid).toBe(false);

    // 2. Place Center creature on slot 3 -> 8/9 + VIGILANCE
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'h_colossus',
      slotIndex: 3,
    }).state;
    const colossus = state.players.player.board[3]!;
    const effColossus = getEffectiveCreatureStats(state, colossus);
    expect(effColossus.attack).toBe(8);
    expect(effColossus.health).toBe(9);
    expect(effColossus.keywords).toContain('VIGILANCE');

    // 3. Place Timber Wolf Alpha on slot 2 -> adjacent to slot 3 (colossus) and summons 1/1 pup to slot 4? Wait: preferredSlot is index+1 = 3 (occupied), nearest free is 4 or 1 -> let's check chooseFreeBoardSlot: abs(2-3)=1, abs(4-3)=1 -> 2 is occupied, 4 wins! Wait: if placed on slot 4, adjacent to 3 AND token goes to slot 5!
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'h_wolf',
      slotIndex: 4,
    }).state;
    // Wolf Alpha at slot 4 buffs Colossus at slot 3 (+1/+1 -> 9/10) AND Wolf Pup token at slot 5 (+1/+1 -> 2/2)!
    const effColossusBuffed = getEffectiveCreatureStats(state, state.players.player.board[3]!);
    expect(effColossusBuffed.attack).toBe(9);
    expect(effColossusBuffed.health).toBe(10);
    const pup = state.players.player.board[5]!;
    expect(pup.cardId).toBe('wolf_pup_token');
    expect(getEffectiveCreatureStats(state, pup)).toMatchObject({ attack: 2, health: 2 });
  });

  it('enforces 3 Relic slots, applies Relic Auras (FRIENDLY_CREATURES_BUFF, MANA_BONUS_ON_PICK, EOT Armor/Damage)', () => {
    const base = createPlayingState();
    const ally = makeCreature({ instanceId: 'p_ally', ownerId: 'player', slotIndex: 1, attack: 2, health: 2 });

    let state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          manaPool: poolOf({ WHITE: 4, BLUE: 4, RED: 4, GREEN: 4 }),
          maxManaPool: poolOf({ WHITE: 4, BLUE: 4, RED: 4, GREEN: 4 }),
          board: makeBoard([ally]),
          hand: [
            { instanceId: 'r_totem', cardId: 'primal_totem' }, // +1/+1 friendly aura, +4 maxHP
            { instanceId: 'r_geode', cardId: 'mana_geode' }, // MANA_BONUS_ON_PICK +1, +1 temp mana
            { instanceId: 'r_solar', cardId: 'solar_sanctuary' }, // END_OF_TURN_ARMOR +2
            { instanceId: 'r_crystal', cardId: 'prison_crystal' },
          ],
        },
      },
    };

    state = dispatchAction(state, { type: 'PLAY_CARD', playerId: 'player', instanceId: 'r_totem', slotIndex: 0 }).state;
    state = dispatchAction(state, { type: 'PLAY_CARD', playerId: 'player', instanceId: 'r_geode', slotIndex: 1 }).state;
    state = dispatchAction(state, { type: 'PLAY_CARD', playerId: 'player', instanceId: 'r_solar', slotIndex: 2 }).state;

    expect(getActiveRelics(state.players.player)).toHaveLength(MAX_RELIC_SLOTS);
    expect(state.players.player.hero.maxHp).toBe(34);
    expect(getEffectiveCreatureStats(state, state.players.player.board[1]!)).toMatchObject({
      attack: 3,
      health: 3,
    });

    // 4th Relic blocked by 3-slot cap
    const fourthCheck = canPlayCard(state, 'player', 'r_crystal');
    expect(fourthCheck.valid).toBe(false);
    expect(fourthCheck.reason).toBe('Relic slots are full');

    // End turn triggers Solar Sanctuary (+2 Armor, 2 from ETB + 2 from EOT = 4)
    state = dispatchAction(state, { type: 'END_TURN', playerId: 'player' }).state;
    expect(state.players.player.hero.armor).toBe(4);

    // Next turn MANA_PICK with Mana Geode gives base +1 + relicBonus +1 = +2 mana!
    state = dispatchAction(state, { type: 'PICK_TURN_MANA', playerId: 'ai', color: 'BLACK' }).state;
    state = dispatchAction(state, { type: 'END_TURN', playerId: 'ai' }).state;
    const redBefore = state.players.player.manaPool.RED;
    const afterPick = dispatchAction(state, {
      type: 'PICK_TURN_MANA',
      playerId: 'player',
      color: 'RED',
    }).state;
    expect(afterPick.players.player.manaPool.RED).toBe(redBefore + 2);
  });

  it('tracks collectible creatures & spells in Graveyard (excluding tokens) and reanimates via Black effects', () => {
    const base = createPlayingState();
    let state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          manaPool: poolOf({ BLACK: 10 }),
          maxManaPool: poolOf({ BLACK: 10 }),
          graveyard: [
            { instanceId: 'gy_1', cardId: 'shadow_reaper' }, // cost 4 (4/4)
            { instanceId: 'gy_2', cardId: 'dreadlord_malakor' }, // cost 6 (6/6)
          ],
          board: makeBoard([
            makeCreature({ instanceId: 'tok_1', cardId: 'skeleton_token', ownerId: 'player', slotIndex: 0, attack: 1, health: 1, maxHealth: 1 }),
          ]),
          hand: [
            { instanceId: 'h_ritual', cardId: 'blood_ritual' }, // sacrifice friendly -> draw 2 + 2B
            { instanceId: 'h_necro', cardId: 'dread_necromancer' }, // maxCost 4, +1/+1
            { instanceId: 'h_res', cardId: 'dark_resurrection' }, // any cost, +2/+2 +2 armor
          ],
        },
      },
    };

    // Sacrifice token: token is non-collectible -> NOT added to graveyard; blood_ritual IS added to graveyard!
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'h_ritual',
      target: { kind: 'MINION', instanceId: 'tok_1' },
    }).state;
    expect(state.players.player.graveyard.some((c) => c.cardId === 'skeleton_token')).toBe(false);
    expect(state.players.player.graveyard.some((c) => c.cardId === 'blood_ritual')).toBe(true);

    // Dread Necromancer (maxCost: 4) reanimates shadow_reaper (cost 4) with +1/+1 (5/5), ignoring Malakor (cost 6)
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'h_necro',
      slotIndex: 0,
    }).state;
    const reanimatedReaper = getBoardMinions(state.players.player).find(
      (m) => m.cardId === 'shadow_reaper',
    )!;
    expect(reanimatedReaper).toBeDefined();
    expect(reanimatedReaper).toMatchObject({ attack: 5, health: 5 });
    expect(state.players.player.graveyard.some((c) => c.cardId === 'shadow_reaper')).toBe(false);

    // Dark Resurrection reanimates dreadlord_malakor (cost 6) with +2/+2 (8/8) + 2 hero armor
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'h_res',
    }).state;
    const reanimatedMalakor = getBoardMinions(state.players.player).find(
      (m) => m.cardId === 'dreadlord_malakor',
    )!;
    expect(reanimatedMalakor).toBeDefined();
    expect(reanimatedMalakor).toMatchObject({ attack: 8, health: 8 });
    expect(state.players.player.hero.armor).toBe(2);
  });

  it('activates Blue X abilities (Astral Scholar & Aegis Archmage) once per turn', () => {
    const base = createPlayingState();
    const scholar = makeCreature({
      instanceId: 'p_scholar',
      cardId: 'astral_scholar',
      ownerId: 'player',
      slotIndex: 0,
      attack: 2,
      health: 3,
      maxHealth: 3,
    });
    const archmage = makeCreature({
      instanceId: 'p_archmage',
      cardId: 'aegis_archmage',
      ownerId: 'player',
      slotIndex: 1,
      attack: 4,
      health: 6,
      maxHealth: 6,
      armor: 2,
    });

    let state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          manaPool: poolOf({ WHITE: 3, BLUE: 8 }),
          maxManaPool: poolOf({ WHITE: 3, BLUE: 8 }),
          board: makeBoard([scholar, archmage]),
          hand: [],
        },
      },
    };

    // 1. Astral Scholar: pay U + X=3 (4 BLUE) -> +3/+3 permanent (5/6)
    state = dispatchAction(state, {
      type: 'ACTIVATE_ABILITY',
      playerId: 'player',
      sourceKind: 'MINION',
      instanceId: 'p_scholar',
      abilityId: 'astral_surge',
      xValue: 3,
    }).state;
    expect(state.players.player.board[0]).toMatchObject({
      attack: 5,
      health: 6,
      activatedUsedThisTurn: true,
    });

    // Cannot activate oncePerTurn ability twice in same turn
    expect(() =>
      dispatchAction(state, {
        type: 'ACTIVATE_ABILITY',
        playerId: 'player',
        sourceKind: 'MINION',
        instanceId: 'p_scholar',
        abilityId: 'astral_surge',
        xValue: 1,
      }),
    ).toThrow(/already activated/i);

    // 2. Aegis Archmage: pay W + U + X=4 (6 mana: 1W + 1U + 4 generic) -> +8 hero armor & draw 2 cards
    const handBefore = state.players.player.hand.length;
    state = dispatchAction(state, {
      type: 'ACTIVATE_ABILITY',
      playerId: 'player',
      sourceKind: 'MINION',
      instanceId: 'p_archmage',
      abilityId: 'aegis_ward',
      xValue: 4,
    }).state;
    expect(state.players.player.hero.armor).toBe(8);
    expect(state.players.player.hand).toHaveLength(handBefore + 2);
  });
});
