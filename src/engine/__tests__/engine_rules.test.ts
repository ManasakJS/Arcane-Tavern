import { describe, expect, it } from 'vitest';
import {
  canAttackCreature,
  canPlayCard,
  checkHeroDeath,
  createEmptyManaPool,
  createEmptyStatuses,
  createMatch,
  dispatchAction,
  getBoardMinions,
  getTotalAvailableMana,
  MAX_CREATURE_SLOTS,
  MAX_MANA_PER_COLOR,
  STARTING_HERO_HP,
  type GameAction,
  type GameEvent,
  type GameState,
  type ManaPool,
  type MinionInstance,
} from '@/engine';

function findPlayerFirstSeed(): number {
  for (let seed = 1; seed < 200; seed++) {
    const { state } = createMatch({
      playerDeckId: 'red_deck',
      aiDeckId: 'green_deck',
      aiDifficulty: 'normal',
      seed,
    });
    if (state.firstPlayer === 'player') {
      return seed;
    }
  }
  throw new Error('Could not find seed where player goes first');
}

function createStartedMatch(seed = findPlayerFirstSeed()): GameState {
  const created = createMatch({
    playerDeckId: 'red_deck',
    aiDeckId: 'green_deck',
    aiDifficulty: 'normal',
    seed,
  });
  const afterP = dispatchAction(created.state, {
    type: 'CONFIRM_MULLIGAN',
    playerId: 'player',
    replaceInstanceIds: [],
  }).state;
  const afterAi = dispatchAction(afterP, {
    type: 'CONFIRM_MULLIGAN',
    playerId: 'ai',
    replaceInstanceIds: [],
  }).state;
  return dispatchAction(afterAi, {
    type: 'PICK_TURN_MANA',
    playerId: 'player',
    color: 'RED',
  }).state;
}

function makeCreature(overrides: Partial<MinionInstance> = {}): MinionInstance {
  return {
    instanceId: 'm_test_1',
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

describe('Core MTG v2 Engine Rules, 7-Slot Board Cap, Graveyard, Stats & Determinism', () => {
  it('progresses MANA_PICK -> MAIN_1, refills manaPool at turn start, clears temp mana, and caps at 40/color', () => {
    // Arrange
    const created = createMatch({
      playerDeckId: 'red_deck',
      aiDeckId: 'green_deck',
      aiDifficulty: 'normal',
      seed: findPlayerFirstSeed(),
    });
    const p1 = dispatchAction(created.state, {
      type: 'CONFIRM_MULLIGAN',
      playerId: 'player',
      replaceInstanceIds: [],
    }).state;
    let state = dispatchAction(p1, {
      type: 'CONFIRM_MULLIGAN',
      playerId: 'ai',
      replaceInstanceIds: [],
    }).state;

    expect(state.turnStep).toBe('MANA_PICK');
    expect(state.players.player.manaPickedThisTurn).toBe(false);

    state = dispatchAction(state, {
      type: 'PICK_TURN_MANA',
      playerId: 'player',
      color: 'RED',
    }).state;
    expect(state.turnStep).toBe('MAIN_1');
    expect(state.players.player.maxManaPool.RED).toBe(1);
    expect(state.players.player.manaPool.RED).toBe(1);

    // Give temp mana and exhaust pool
    state = {
      ...state,
      players: {
        ...state.players,
        player: {
          ...state.players.player,
          manaPool: poolOf({ RED: 3 }),
          tappedLands: poolOf({ RED: 1 }),
        },
      },
    };

    // Act & Assert across several rounds
    for (let expectedMax = 2; expectedMax <= 6; expectedMax++) {
      state = dispatchAction(state, { type: 'END_TURN', playerId: 'player' }).state;
      expect(state.turnStep).toBe('MANA_PICK');
      state = dispatchAction(state, { type: 'PICK_TURN_MANA', playerId: 'ai', color: 'GREEN' }).state;
      state = dispatchAction(state, { type: 'END_TURN', playerId: 'ai' }).state;

      // Turn start cleared temp mana & untapped lands before MANA_PICK
      expect(state.turnStep).toBe('MANA_PICK');
      expect(state.players.player.manaPool.RED).toBe(expectedMax - 1);
      expect(state.players.player.tappedLands.RED).toBe(0);

      state = dispatchAction(state, { type: 'PICK_TURN_MANA', playerId: 'player', color: 'RED' }).state;
      expect(state.players.player.maxManaPool.RED).toBe(expectedMax);
      expect(state.players.player.manaPool.RED).toBe(expectedMax);
    }

    // Verify 40 per color cap
    const nearCap: GameState = {
      ...state,
      turnStep: 'MANA_PICK',
      players: {
        ...state.players,
        player: {
          ...state.players.player,
          manaPickedThisTurn: false,
          manaPool: poolOf({ RED: MAX_MANA_PER_COLOR }),
          maxManaPool: poolOf({ RED: MAX_MANA_PER_COLOR }),
        },
      },
    };
    const atCap = dispatchAction(nearCap, {
      type: 'PICK_TURN_MANA',
      playerId: 'player',
      color: 'RED',
    }).state;
    expect(atCap.players.player.maxManaPool.RED).toBe(MAX_MANA_PER_COLOR);
    expect(atCap.players.player.manaPool.RED).toBe(MAX_MANA_PER_COLOR);
  });

  it('enforces the 7-creature board cap and prevents playing an 8th creature', () => {
    // Arrange
    const base = createStartedMatch();
    const sevenCreatures = makeBoard(
      Array.from({ length: MAX_CREATURE_SLOTS }, (_, idx) =>
        makeCreature({ instanceId: `m_${idx}`, slotIndex: idx }),
      ),
    );
    const state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          manaPool: poolOf({ RED: 10 }),
          maxManaPool: poolOf({ RED: 10 }),
          hand: [{ instanceId: 'hand_creature', cardId: 'iron_golem' }],
          board: sevenCreatures,
        },
      },
    };

    // Act
    const check = canPlayCard(state, 'player', 'hand_creature');

    // Assert
    expect(check.valid).toBe(false);
    expect(check.reason).toBe('Board is full');
    expect(() =>
      dispatchAction(state, {
        type: 'PLAY_CARD',
        playerId: 'player',
        instanceId: 'hand_creature',
      }),
    ).toThrow(/Board is full/);
  });

  it('enforces summoning sickness on non-Haste creatures and refreshes/untaps at turn start', () => {
    // Arrange
    const base = createStartedMatch();
    const stateWithCreature: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          manaPool: poolOf({ RED: 5 }),
          maxManaPool: poolOf({ RED: 5 }),
          hand: [{ instanceId: 'h_golem', cardId: 'iron_golem' }],
        },
      },
    };

    // Act 1: Summon non-Haste creature
    const summoned = dispatchAction(stateWithCreature, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'h_golem',
      slotIndex: 2,
    }).state;

    // Assert 1: Summoning sickness blocks attacking
    const creature = summoned.players.player.board[2]!;
    expect(creature.summoningSickness).toBe(true);
    expect(canAttackCreature(summoned, 'player', creature.instanceId).valid).toBe(false);

    // Act 2: Pass AI turn -> Player next turn clears summoning sickness
    const afterPlayerEnd = dispatchAction(summoned, { type: 'END_TURN', playerId: 'player' }).state;
    const aiPicked = dispatchAction(afterPlayerEnd, {
      type: 'PICK_TURN_MANA',
      playerId: 'ai',
      color: 'GREEN',
    }).state;
    const afterAiEnd = dispatchAction(aiPicked, { type: 'END_TURN', playerId: 'ai' }).state;
    let nextPlayerTurn = dispatchAction(afterAiEnd, {
      type: 'PICK_TURN_MANA',
      playerId: 'player',
      color: 'RED',
    }).state;

    nextPlayerTurn = {
      ...nextPlayerTurn,
      players: {
        player: { ...nextPlayerTurn.players.player, hand: [] },
        ai: { ...nextPlayerTurn.players.ai, hand: [] },
      },
    };

    // Assert 2: Can attack now, and attacking taps it
    expect(canAttackCreature(nextPlayerTurn, 'player', creature.instanceId).valid).toBe(true);
    const combatState = dispatchAction(nextPlayerTurn, {
      type: 'ENTER_COMBAT',
      playerId: 'player',
    }).state;
    const confirmed = dispatchAction(combatState, {
      type: 'CONFIRM_ATTACKERS',
      playerId: 'player',
      attackerInstanceIds: [creature.instanceId],
    }).state;
    expect(confirmed.players.player.board[2]!.tapped).toBe(true);

    // Act 3: Confirm empty blockers -> resolves 2 combat damage (30 -> 28) -> next turn untaps creature
    const afterBlock = dispatchAction(confirmed, {
      type: 'CONFIRM_BLOCKERS',
      playerId: 'ai',
      assignments: {},
    }).state;
    expect(afterBlock.players.ai.hero.hp).toBe(STARTING_HERO_HP - 2);

    const endMain2 = dispatchAction(afterBlock, { type: 'END_TURN', playerId: 'player' }).state;
    const aiPicked2 = dispatchAction(endMain2, {
      type: 'PICK_TURN_MANA',
      playerId: 'ai',
      color: 'GREEN',
    }).state;
    const playerUntap = dispatchAction(aiPicked2, { type: 'END_TURN', playerId: 'ai' }).state;
    expect(playerUntap.players.player.board[2]!.tapped).toBe(false);
  });

  it('handles Win, Loss, Draw (both heroes <= 0), and Concede cleanly at 30 starting HP', () => {
    // Arrange
    const base = createStartedMatch();
    expect(base.players.player.hero.hp).toBe(30);
    expect(base.players.ai.hero.hp).toBe(30);

    // 1. Player Win via lethal spell
    const playerWinSetup: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          manaPool: poolOf({ RED: 4 }),
          maxManaPool: poolOf({ RED: 4 }),
          hand: [{ instanceId: 'lb_1', cardId: 'lightning_bolt' }],
        },
        ai: {
          ...base.players.ai,
          hero: { ...base.players.ai.hero, hp: 3 },
        },
      },
    };
    const playerWin = dispatchAction(playerWinSetup, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'lb_1',
      target: { kind: 'HERO', playerId: 'ai' },
    });
    expect(playerWin.state.phase).toBe('GAME_OVER');
    expect(playerWin.state.winner).toBe('PLAYER_WIN');
    expect(playerWin.state.endReason).toBe('HP_ZERO');

    // 2. AI Win via Player Concede
    const concedeResult = dispatchAction(base, {
      type: 'CONCEDE',
      playerId: 'player',
    });
    expect(concedeResult.state.phase).toBe('GAME_OVER');
    expect(concedeResult.state.winner).toBe('AI_WIN');
    expect(concedeResult.state.endReason).toBe('CONCEDE');
    expect(concedeResult.events).toContainEqual(
      expect.objectContaining({ type: 'GAME_OVER', winner: 'AI_WIN', reason: 'CONCEDE' }),
    );

    // 3. Draw when both heroes drop to <= 0 HP
    const bothZeroDraft: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          hero: { ...base.players.player.hero, hp: 0 },
        },
        ai: {
          ...base.players.ai,
          hero: { ...base.players.ai.hero, hp: -2 },
        },
      },
    };
    const drawEvents: GameEvent[] = [];
    checkHeroDeath(bothZeroDraft, drawEvents);
    expect(bothZeroDraft.phase).toBe('GAME_OVER');
    expect(bothZeroDraft.winner).toBe('DRAW');
    expect(bothZeroDraft.endReason).toBe('HP_ZERO');
    expect(drawEvents).toContainEqual(
      expect.objectContaining({ type: 'GAME_OVER', winner: 'DRAW', reason: 'HP_ZERO' }),
    );
  });

  it('tracks MatchStats and Graveyard accurately across spells cast and creatures destroyed', () => {
    // Arrange
    const base = createStartedMatch();
    const playerAttacker = makeCreature({
      instanceId: 'p_att',
      ownerId: 'player',
      slotIndex: 0,
      attack: 3,
      health: 3,
    });
    const aiBlocker = makeCreature({
      instanceId: 'ai_blk',
      ownerId: 'ai',
      slotIndex: 0,
      attack: 3,
      health: 2,
    });

    let state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          manaPool: poolOf({ RED: 5 }),
          maxManaPool: poolOf({ RED: 5 }),
          hand: [{ instanceId: 'bolt_1', cardId: 'lightning_bolt' }],
          board: makeBoard([playerAttacker]),
        },
        ai: {
          ...base.players.ai,
          hand: [],
          board: makeBoard([aiBlocker]),
        },
      },
    };

    // Act: Cast Lightning Bolt (3 dmg to AI hero), combat mutual trade (3v3 lethal), end turn
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'bolt_1',
      target: { kind: 'HERO', playerId: 'ai' },
    }).state;
    expect(getTotalAvailableMana(state.players.player)).toBe(4);
    expect(state.players.player.graveyard.map((c) => c.cardId)).toEqual(['lightning_bolt']);

    state = dispatchAction(state, { type: 'ENTER_COMBAT', playerId: 'player' }).state;
    state = dispatchAction(state, {
      type: 'CONFIRM_ATTACKERS',
      playerId: 'player',
      attackerInstanceIds: ['p_att'],
    }).state;
    state = dispatchAction(state, {
      type: 'CONFIRM_BLOCKERS',
      playerId: 'ai',
      assignments: { p_att: ['ai_blk'] },
    }).state;
    state = dispatchAction(state, { type: 'END_TURN', playerId: 'player' }).state;

    // Assert
    expect(getBoardMinions(state.players.player)).toHaveLength(0);
    expect(getBoardMinions(state.players.ai)).toHaveLength(0);
    expect(state.players.player.graveyard.map((c) => c.cardId)).toEqual([
      'lightning_bolt',
      'iron_golem',
    ]);
    expect(state.players.ai.graveyard.map((c) => c.cardId)).toEqual(['iron_golem']);
    expect(state.stats).toEqual({
      turnsPlayed: 1,
      cardsPlayed: { player: 1, ai: 0 },
      damageDealt: { player: 3 + 3, ai: 3 },
      minionsDestroyed: { player: 1, ai: 1 },
    });
  });

  it('is strictly deterministic and pure (identical seeds + actions yield identical state & events without mutating input)', () => {
    // Arrange
    const seed = findPlayerFirstSeed();
    const runSequence = () => {
      const created = createMatch({
        playerDeckId: 'white_deck',
        aiDeckId: 'black_deck',
        aiDifficulty: 'normal',
        seed,
      });
      const snapshotBefore = JSON.stringify(created.state);
      const events: GameEvent[] = [...created.events];
      let state = created.state;

      const actions: GameAction[] = [
        {
          type: 'CONFIRM_MULLIGAN',
          playerId: 'player',
          replaceInstanceIds: [state.players.player.hand[0].instanceId],
        },
        {
          type: 'CONFIRM_MULLIGAN',
          playerId: 'ai',
          replaceInstanceIds: [],
        },
        { type: 'PICK_TURN_MANA', playerId: 'player', color: 'WHITE' },
        { type: 'END_TURN', playerId: 'player' },
        { type: 'PICK_TURN_MANA', playerId: 'ai', color: 'BLACK' },
        { type: 'END_TURN', playerId: 'ai' },
        { type: 'PICK_TURN_MANA', playerId: 'player', color: 'WHITE' },
        { type: 'END_TURN', playerId: 'player' },
      ];

      for (const action of actions) {
        const res = dispatchAction(state, action);
        state = res.state;
        events.push(...res.events);
      }

      expect(JSON.stringify(created.state)).toBe(snapshotBefore);
      return { state, events };
    };

    // Act
    const runA = runSequence();
    const runB = runSequence();

    // Assert
    expect(runA.state).toEqual(runB.state);
    expect(runA.events).toEqual(runB.events);
  });
});
