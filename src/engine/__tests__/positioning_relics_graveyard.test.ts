import { describe, expect, it } from 'vitest';
import {
  canPlayCard,
  createEmptyManaPool,
  createEmptyStatuses,
  createMatch,
  dispatchAction,
  getActiveField,
  getBoardMinions,
  getEffectiveCreatureStats,
  MAX_CREATURE_SLOTS,
  MAX_FIELD_SLOTS,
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

describe('v3 7-Slot Positioning, 1-Slot Field, Graveyard Resources & Blue X Abilities', () => {
  it('supports free 7-slot placement and applies Flank (0/6), Center (3), Adjacent Auras, and FLANK-only Vigilance', () => {
    const base = createPlayingState();
    let state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          manaPool: poolOf({ RED: 4, GREEN: 10, YELLOW: 6 }),
          maxManaPool: poolOf({ RED: 4, GREEN: 10, YELLOW: 6 }),
          hand: [
            { instanceId: 'h_raider', cardId: 'cinder_raider' }, // 3/2 FLANK (+1 atk)
            { instanceId: 'h_colossus', cardId: 'heartwood_colossus' }, // 4/5 CENTER (+1/+1)
            { instanceId: 'h_wolf', cardId: 'timber_wolf_alpha' }, // 2/3 ADJACENT_AURA (+1/+1) + token 1/1
            { instanceId: 'h_knight', cardId: 'sunblade_knight' }, // VIGILANCE only active on Flank (0/6)
          ],
        },
      },
    };

    // 1. Place Flank creature on slot 6 -> 3 + 1 = 4 attack
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'h_raider',
      slotIndex: 6,
    }).state;
    const raider = state.players.player.board[6]!;
    expect(raider.slotIndex).toBe(6);
    expect(getEffectiveCreatureStats(state, raider).attack).toBe(3);

    // Attempting to play onto already-occupied slot 6 fails
    expect(canPlayCard(state, 'player', 'h_colossus', 0, 6).valid).toBe(false);

    // 2. Place Center creature on slot 3 -> 5/6 (VIGILANCE is strictly FLANK-only in v3!)
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'h_colossus',
      slotIndex: 3,
    }).state;
    const colossus = state.players.player.board[3]!;
    const effColossus = getEffectiveCreatureStats(state, colossus);
    expect(effColossus.attack).toBe(5);
    expect(effColossus.health).toBe(6);
    expect(effColossus.keywords).not.toContain('VIGILANCE');

    // 3. Place Timber Wolf Alpha on slot 4 -> buffs Colossus at slot 3 (+1/+1 -> 6/7) & Wolf Pup at slot 5 (+1/+1 -> 2/2)
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'h_wolf',
      slotIndex: 4,
    }).state;
    const effColossusBuffed = getEffectiveCreatureStats(state, state.players.player.board[3]!);
    expect(effColossusBuffed.attack).toBe(6);
    expect(effColossusBuffed.health).toBe(7);
    const pup = state.players.player.board[5]!;
    expect(pup.cardId).toBe('wolf_pup_token');
    expect(getEffectiveCreatureStats(state, pup)).toMatchObject({ attack: 2, health: 2 });

    // 4. Place Sunblade Knight on Flank slot 0 -> keeps VIGILANCE
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'h_knight',
      slotIndex: 0,
    }).state;
    expect(getEffectiveCreatureStats(state, state.players.player.board[0]!).keywords).toContain(
      'VIGILANCE',
    );
  });

  it('enforces 1-slot Field replacement (old Field -> graveyard -> resource) and applies Field Auras', () => {
    expect(MAX_FIELD_SLOTS).toBe(1);
    const base = createPlayingState();

    let state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          manaPool: poolOf({ YELLOW: 5, BLUE: 5 }),
          maxManaPool: poolOf({ YELLOW: 5, BLUE: 5 }),
          hand: [
            { instanceId: 'f_citadel', cardId: 'golden_citadel_field' }, // Permanently buffs allied creatures on entry
            { instanceId: 'f_ocean', cardId: 'ocean_archipelago_field' }, // MANA_BONUS_ON_PICK +1 BLUE
          ],
        },
      },
    };

    // 1. Play Golden Citadel -> occupies single Field slot
    const firstFieldRes = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'f_citadel',
    });
    state = firstFieldRes.state;
    expect(getActiveField(state.players.player)?.cardId).toBe('golden_citadel_field');
    expect(state.players.player.hero.armor).toBe(0);
    expect(firstFieldRes.events).toContainEqual(
      expect.objectContaining({
        type: 'FIELD_PLAYED',
        cardId: 'golden_citadel_field',
        biome: 'CITADEL',
      }),
    );

    // No automatic end-turn Armor on the revised Citadel.
    state = dispatchAction(state, { type: 'END_TURN', playerId: 'player' }).state;
    expect(state.players.player.hero.armor).toBe(0);

    // AI turn -> back to player
    state = dispatchAction(state, { type: 'PICK_TURN_MANA', playerId: 'ai', color: 'BLACK' }).state;
    state = dispatchAction(state, { type: 'END_TURN', playerId: 'ai' }).state;
    state = dispatchAction(state, { type: 'PICK_TURN_MANA', playerId: 'player', color: 'BLUE' }).state;

    // 2. Replace with Ocean Archipelago -> old Citadel sent to graveyard + grants +1 YELLOW Scrap resource!
    const replaceRes = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'f_ocean',
    });
    state = replaceRes.state;
    expect(getActiveField(state.players.player)?.cardId).toBe('ocean_archipelago_field');
    expect(state.players.player.graveyard.some((c) => c.cardId === 'golden_citadel_field')).toBe(
      true,
    );
    expect(state.players.player.resources.YELLOW).toBe(1);
    expect(replaceRes.events).toContainEqual(
      expect.objectContaining({
        type: 'FIELD_PLAYED',
        cardId: 'ocean_archipelago_field',
        replacedCardId: 'golden_citadel_field',
      }),
    );

    // Next turn MANA_PICK BLUE with Ocean Archipelago gives base +1 + fieldBonus +1 = +2 BLUE mana!
    state = dispatchAction(state, { type: 'END_TURN', playerId: 'player' }).state;
    state = dispatchAction(state, { type: 'PICK_TURN_MANA', playerId: 'ai', color: 'BLACK' }).state;
    state = dispatchAction(state, { type: 'END_TURN', playerId: 'ai' }).state;

    const blueBefore = state.players.player.manaPool.BLUE;
    const afterPick = dispatchAction(state, {
      type: 'PICK_TURN_MANA',
      playerId: 'player',
      color: 'BLUE',
    }).state;
    expect(afterPick.players.player.manaPool.BLUE).toBe(blueBefore + 2);
  });

  it('tracks collectible cards and tokens in Graveyard but pays Resources only for collectible cards, and uses Black PAY_HP + FINAL_TRIGGER', () => {
    const base = createPlayingState();
    let state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          manaPool: poolOf({ BLACK: 10 }),
          maxManaPool: poolOf({ BLACK: 10 }),
          board: makeBoard([
            makeCreature({
              instanceId: 'tok_1',
              cardId: 'skeleton_token',
              ownerId: 'player',
              slotIndex: 0,
              attack: 1,
              health: 1,
              maxHealth: 1,
            }),
          ]),
          hand: [
            { instanceId: 'h_ritual', cardId: 'blood_ritual' }, // sacrifice friendly -> draw 2 + 2B
            { instanceId: 'h_necro', cardId: 'dread_necromancer' }, // PAY_HP 2 + summon 2 skeletons + FINAL_TRIGGER 1 skeleton
          ],
        },
        ai: {
          ...base.players.ai,
          board: makeBoard([
            makeCreature({
              instanceId: 'ai_5_5',
              ownerId: 'ai',
              slotIndex: 0,
              attack: 5,
              health: 5,
              maxHealth: 5,
            }),
          ]),
        },
      },
    };

    // Sacrifice token: token enters the graveyard without payout; blood_ritual enters & grants +1 BLACK Corpse resource!
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'h_ritual',
      target: { kind: 'MINION', instanceId: 'tok_1' },
    }).state;
    expect(state.players.player.graveyard.some((c) => c.cardId === 'skeleton_token')).toBe(true);
    expect(state.players.player.graveyard.some((c) => c.cardId === 'blood_ritual')).toBe(true);
    expect(state.players.player.resources.BLACK).toBe(1);

    // Dread Necromancer pays 2 HP (30 -> 28) and summons 2 skeletons
    const hpBefore = state.players.player.hero.hp;
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'h_necro',
      slotIndex: 0,
    }).state;
    expect(state.players.player.hero.hp).toBe(hpBefore - 2);
    const skeletons = getBoardMinions(state.players.player).filter(
      (m) => m.cardId === 'skeleton_token',
    );
    expect(skeletons).toHaveLength(2);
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

  it('routes SACRIFICE_FRIENDLY_FOR through resolveDeaths so lastCreatureDeathTurn, FRIENDLY_DEATH reactions, allyDeathSummons, and minionsDestroyed trigger', () => {
    const base = createPlayingState();
    const tribute = makeCreature({
      instanceId: 'p_tribute',
      cardId: 'iron_golem',
      ownerId: 'player',
      slotIndex: 0,
      attack: 2,
      health: 2,
      maxHealth: 2,
      allyDeathSummons: [{ sourceId: 'mark_1', cardId: 'skeleton_token', limit: 1 }],
    });
    const bear = makeCreature({
      instanceId: 'p_bear',
      cardId: 'glo-grn-020',
      ownerId: 'player',
      slotIndex: 1,
      attack: 5,
      health: 5,
      maxHealth: 5,
    });
    const commander = makeCreature({
      instanceId: 'p_cmd',
      cardId: 'glo-yel-021',
      ownerId: 'player',
      slotIndex: 2,
      attack: 5,
      health: 7,
      maxHealth: 7,
    });

    const state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          manaPool: poolOf({ BLACK: 4 }),
          maxManaPool: poolOf({ BLACK: 4 }),
          board: makeBoard([tribute, bear, commander]),
          hand: [{ instanceId: 'h_ritual', cardId: 'blood_ritual' }],
        },
      },
    };
    const destroyedBefore = state.stats.minionsDestroyed.ai;
    const deckBefore = state.players.player.deck.length;

    const next = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'h_ritual',
      target: { kind: 'MINION', instanceId: 'p_tribute' },
    }).state;

    expect(next.players.player.lastCreatureDeathTurn).toBe(next.turnNumber);
    expect(next.stats.minionsDestroyed.ai).toBe(destroyedBefore + 1);
    // GBR G53 Cave Bear now uses Predator (enemy HP damage), not friendly deaths.
    expect(next.players.player.board[1]).toMatchObject({ instanceId: 'p_bear', attack: 5, health: 5, maxHealth: 5 });
    expect(next.players.player.board[1]!.predatorUses??0).toBe(0);
    // glo-yel-021 FRIENDLY_DEATH -> summons glo-tok-yel-soldier; allyDeathSummons -> summons skeleton_token
    const boardCardIds = getBoardMinions(next.players.player).map((m) => m.cardId);
    expect(boardCardIds).toContain('glo-tok-yel-soldier');
    expect(boardCardIds).toContain('skeleton_token');
    // blood_ritual bonusEffects still resolved: draw 2 + 2 BLACK mana (started 4, spent 2, gained 2 = 4)
    expect(next.players.player.deck.length).toBe(deckBefore - 2);
    expect(next.players.player.manaPool.BLACK).toBe(4);
  });
});
