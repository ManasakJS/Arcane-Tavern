import { describe, expect, it } from 'vitest';
import {
  canPlayCard,
  createEmptyManaPool,
  createEmptyStatuses,
  createMatch,
  dispatchAction,
  getBoardMinions,
  getTotalAvailableMana,
  MAX_CREATURE_SLOTS,
  END_TURN_HAND_LIMIT,
  MAX_MANA_PER_COLOR,
  STARTING_HERO_HP,
  type GameState,
  type ManaPool,
  type MinionInstance,
} from '@/engine';

function createPlayingState(): GameState {
  for (let seed = 1; seed < 200; seed++) {
    const created = createMatch({
      playerDeckId: 'green_deck',
      aiDeckId: 'blue_deck',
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
        color: 'GREEN',
      }).state;
    }
  }
  throw new Error('Seed not found');
}

function makeCreature(overrides: Partial<MinionInstance> = {}): MinionInstance {
  return {
    instanceId: 'c_inst_1',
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

describe('MTG v2 Instants, Combat Tricks Priority, Effects & 5 Color Legendaries', () => {
  it('auto-skips COMBAT_TRICKS when neither player has a playable Instant, and opens priority window when one does', () => {
    // Arrange
    const base = createPlayingState();
    const pAtt = makeCreature({ instanceId: 'p_att', ownerId: 'player', slotIndex: 0, attack: 2, health: 3 });
    const aiBlk = makeCreature({ instanceId: 'ai_blk', ownerId: 'ai', slotIndex: 0, attack: 2, health: 3 });

    // Case 1: No playable Instants -> skips COMBAT_TRICKS directly to MAIN_2
    let noTrickState: GameState = {
      ...base,
      players: {
        ...base.players,
        player: { ...base.players.player, manaPool: createEmptyManaPool(), hand: [], board: makeBoard([pAtt]) },
        ai: { ...base.players.ai, manaPool: createEmptyManaPool(), hand: [], board: makeBoard([aiBlk]) },
      },
    };
    noTrickState = dispatchAction(noTrickState, { type: 'ENTER_COMBAT', playerId: 'player' }).state;
    noTrickState = dispatchAction(noTrickState, {
      type: 'CONFIRM_ATTACKERS',
      playerId: 'player',
      attackerInstanceIds: ['p_att'],
    }).state;
    const afterNoTrick = dispatchAction(noTrickState, {
      type: 'CONFIRM_BLOCKERS',
      playerId: 'ai',
      assignments: { p_att: ['ai_blk'] },
    }).state;
    expect(afterNoTrick.turnStep).toBe('MAIN_2');

    // Case 2: Player holds Giant Growth (1G Instant) -> enters COMBAT_TRICKS with player priority,
    // while Sorceries/Creatures are NOT playable during COMBAT_TRICKS
    let trickState: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          manaPool: poolOf({ GREEN: 2, RED: 4 }),
          maxManaPool: poolOf({ GREEN: 2, RED: 4 }),
          hand: [
            { instanceId: 'gg_1', cardId: 'giant_growth' },
            { instanceId: 'fs_sorc', cardId: 'flame_sweep' },
          ],
          board: makeBoard([{ ...pAtt }]),
        },
        ai: { ...base.players.ai, manaPool: createEmptyManaPool(), hand: [], board: makeBoard([{ ...aiBlk }]) },
      },
    };
    trickState = dispatchAction(trickState, { type: 'ENTER_COMBAT', playerId: 'player' }).state;
    trickState = dispatchAction(trickState, {
      type: 'CONFIRM_ATTACKERS',
      playerId: 'player',
      attackerInstanceIds: ['p_att'],
    }).state;
    trickState = dispatchAction(trickState, {
      type: 'CONFIRM_BLOCKERS',
      playerId: 'ai',
      assignments: { p_att: ['ai_blk'] },
    }).state;

    expect(trickState.turnStep).toBe('COMBAT_TRICKS');
    expect(trickState.combat?.priorityPlayer).toBe('player');
    expect(canPlayCard(trickState, 'player', 'gg_1').valid).toBe(true);
    expect(canPlayCard(trickState, 'player', 'fs_sorc').valid).toBe(false);

    // Cast Giant Growth on p_att (+2/+3 -> 4/6) -> survives 2 dmg and kills 2/3 blocker!
    const afterGiantGrowth = dispatchAction(trickState, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'gg_1',
      target: { kind: 'MINION', instanceId: 'p_att' },
    }).state;

    expect(afterGiantGrowth.turnStep).toBe('MAIN_2');
    expect(getBoardMinions(afterGiantGrowth.players.ai)).toHaveLength(0);
    expect(afterGiantGrowth.players.ai.graveyard.map((c) => c.instanceId)).toContain('ai_blk');
    expect(getBoardMinions(afterGiantGrowth.players.player)[0]).toMatchObject({
      attack: 4,
      health: 4,
      maxHealth: 6,
    });
  });

  it('resolves lightning_bolt, murder_blade, frost_bind, valiant_stance, elven_scout, and unsummon_wave (incl. bounce to hands already at ten)', () => {
    // Arrange
    const base = createPlayingState();
    const friendly = makeCreature({ instanceId: 'f_1', ownerId: 'player', slotIndex: 0, attack: 2, health: 2 });
    const enemy1 = makeCreature({ instanceId: 'e_1', ownerId: 'ai', slotIndex: 0, attack: 4, health: 5 });
    const enemy2 = makeCreature({ instanceId: 'e_2', ownerId: 'ai', slotIndex: 1, attack: 3, health: 4 });
    const fullAiHand = Array.from({ length: END_TURN_HAND_LIMIT }, (_, idx) => ({
      instanceId: `ai_h_${idx}`,
      cardId: 'zephyr_hawk',
    }));

    let state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          manaPool: poolOf({ YELLOW: 3, RED: 2, BLUE: 4, WHITE: 3, BLACK: 3, GREEN: 3 }),
          maxManaPool: poolOf({ YELLOW: 3, RED: 2, BLUE: 4, WHITE: 3, BLACK: 3, GREEN: 3 }),
          board: makeBoard([friendly]),
          hand: [
            { instanceId: 'c_bolt', cardId: 'lightning_bolt' },
            { instanceId: 'c_frost', cardId: 'frost_bind' },
            { instanceId: 'c_valiant', cardId: 'valiant_stance' },
            { instanceId: 'c_scout', cardId: 'elven_scout' },
            { instanceId: 'c_unsummon', cardId: 'unsummon_wave' },
            { instanceId: 'c_murder', cardId: 'murder_blade' },
          ],
        },
        ai: {
          ...base.players.ai,
          hand: fullAiHand,
          board: makeBoard([enemy1, enemy2]),
        },
      },
    };

    // 1. Lightning Bolt (3 dmg to AI hero: 30 -> 27)
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'c_bolt',
      target: { kind: 'HERO', playerId: 'ai' },
    }).state;
    expect(state.players.ai.hero.hp).toBe(STARTING_HERO_HP - 3);

    // 2. Frost Bind (tap e_1 + draw 1)
    const handBeforeFrost = state.players.player.hand.length;
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'c_frost',
      target: { kind: 'MINION', instanceId: 'e_1' },
    }).state;
    expect(getBoardMinions(state.players.ai).find((m) => m.instanceId === 'e_1')!.tapped).toBe(true);
    expect(state.players.player.hand).toHaveLength(handBeforeFrost);

    // 3. Valiant Stance (+2/+3 + FIRST_STRIKE + 1 Armor on f_1)
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'c_valiant',
      target: { kind: 'MINION', instanceId: 'f_1' },
    }).state;
    expect(getBoardMinions(state.players.player).find((m) => m.instanceId === 'f_1')).toMatchObject({
      attack: 4,
      health: 5,
      armor: 1,
      tempKeywords: ['FIRST_STRIKE'],
    });

    // 4. Elven Scout (cost 1G+1, ETB: Gain +1 GREEN permanent mana)
    const greenMaxBefore = state.players.player.maxManaPool.GREEN;
    const totalBeforeScout = getTotalAvailableMana(state.players.player);
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'c_scout',
      slotIndex: 1,
    }).state;
    expect(state.players.player.maxManaPool.GREEN).toBe(greenMaxBefore + 1);
    expect(getTotalAvailableMana(state.players.player)).toBe(totalBeforeScout - 2 + 1);

    // 5. Unsummon Wave on e_1 while AI hand is 10 -> returns the card to hand
    const bounceRes = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'c_unsummon',
      target: { kind: 'MINION', instanceId: 'e_1' },
    });
    state = bounceRes.state;
    expect(getBoardMinions(state.players.ai).some((m) => m.instanceId === 'e_1')).toBe(false);
    expect(state.players.ai.hand).toHaveLength(END_TURN_HAND_LIMIT + 1);
    expect(bounceRes.events).toContainEqual(
      expect.objectContaining({ type: 'CREATURE_BOUNCED', instanceId: 'e_1', burned: false }),
    );

    // 6. Murder Blade destroys e_2 cleanly and sends e_2 to AI graveyard
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'c_murder',
      target: { kind: 'MINION', instanceId: 'e_2' },
    }).state;
    expect(getBoardMinions(state.players.ai)).toHaveLength(0);
    expect(state.players.ai.graveyard.map((c) => c.instanceId)).toContain('e_2');
    expect(state.players.player.graveyard.map((c) => c.cardId)).toEqual(
      expect.arrayContaining([
        'lightning_bolt',
        'frost_bind',
        'valiant_stance',
        'unsummon_wave',
        'murder_blade',
      ]),
    );
    expect(state.players.player.maxManaPool.GREEN).toBeLessThanOrEqual(MAX_MANA_PER_COLOR);
  });

  it('resolves all 5 Color Legendaries (Aurelia, Leviathan, Malakor, Inferno Hellkite, Worldspine Behemoth)', () => {
    // Arrange
    const base = createPlayingState();
    const ally = makeCreature({ instanceId: 'ally', ownerId: 'player', slotIndex: 0, attack: 2, health: 2 });
    const enemyA = makeCreature({ instanceId: 'ea', ownerId: 'ai', slotIndex: 0, attack: 2, health: 2 });
    const enemyB = makeCreature({ instanceId: 'eb', ownerId: 'ai', slotIndex: 1, attack: 4, health: 6, maxHealth: 6 });

    let state: GameState = {
      ...base,
      timeOfDay: 'DAY',
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          manaPool: poolOf({ WHITE: 10, BLUE: 10, BLACK: 10, RED: 10, GREEN: 10 }),
          maxManaPool: poolOf({ WHITE: 10, BLUE: 10, BLACK: 10, RED: 10, GREEN: 10 }),
          board: makeBoard([ally]),
          hand: [{ instanceId: 'l_aurelia', cardId: 'archangel_aurelia' }],
        },
        ai: {
          ...base.players.ai,
          board: makeBoard([enemyA, enemyB]),
        },
      },
    };

    // 1. Archangel Aurelia (5/6, armor 2 + DAY armorOnEnter 3, ETB: +1/+1 permanent all friendly)
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'l_aurelia',
      slotIndex: 1,
    }).state;
    expect(getBoardMinions(state.players.player).find((m) => m.instanceId === 'ally')).toMatchObject({
      attack: 3,
      health: 3,
      tempAttackBonus: 0,
    });
    expect(getBoardMinions(state.players.player).find((m) => m.instanceId === 'l_aurelia')).toMatchObject({
      attack: 6,
      health: 7,
      armor: 5, // baseArmor 2 + dayBonus.armorOnEnter 3
    });

    // 2. Leviathan Tempest (6/7 Flying, ETB: Tap all enemies + Draw 1)
    state = {
      ...state,
      players: {
        ...state.players,
        player: {
          ...state.players.player,
          hand: [{ instanceId: 'l_levi', cardId: 'leviathan_tempest' }],
        },
      },
    };
    const deckBeforeLevi = state.players.player.deck.length;
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'l_levi',
      slotIndex: 2,
    }).state;
    expect(getBoardMinions(state.players.ai).every((m) => m.tapped)).toBe(true);
    expect(state.players.player.deck).toHaveLength(deckBeforeLevi - 1);

    // 3. Dreadlord Malakor (6/6 Flying/Lifelink, ETB: Destroy target enemy creature)
    state = {
      ...state,
      players: {
        ...state.players,
        player: {
          ...state.players.player,
          hand: [{ instanceId: 'l_malakor', cardId: 'dreadlord_malakor' }],
        },
      },
    };
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'l_malakor',
      slotIndex: 3,
      target: { kind: 'MINION', instanceId: 'eb' },
    }).state;
    expect(getBoardMinions(state.players.ai).some((m) => m.instanceId === 'eb')).toBe(false);

    // 4. Inferno Hellkite (5/5 Flying/Haste, ETB: AoE 2 all enemies including hero)
    state = {
      ...state,
      players: {
        ...state.players,
        player: {
          ...state.players.player,
          hand: [{ instanceId: 'l_kite', cardId: 'inferno_hellkite' }],
        },
      },
    };
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'l_kite',
      slotIndex: 4,
    }).state;
    expect(getBoardMinions(state.players.ai)).toHaveLength(0);
    expect(state.players.ai.hero.hp).toBe(STARTING_HERO_HP - 2);

    // 5. Worldspine Behemoth (5/7 Trample/Reach, ETB: +1/+1 temp all friendly + Gain Green Mana 1 permanent)
    const greenBefore = state.players.player.maxManaPool.GREEN;
    state = {
      ...state,
      players: {
        ...state.players,
        player: {
          ...state.players.player,
          hand: [{ instanceId: 'l_behemoth', cardId: 'worldspine_behemoth' }],
        },
      },
    };
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'l_behemoth',
      slotIndex: 5,
    }).state;
    expect(state.players.player.maxManaPool.GREEN).toBe(greenBefore + 1);
    expect(getBoardMinions(state.players.player).find((m) => m.instanceId === 'l_behemoth')).toMatchObject({
      attack: 6,
      health: 8,
      tempAttackBonus: 1,
      tempHealthBonus: 1,
    });
  });
});
