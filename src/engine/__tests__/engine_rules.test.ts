import { describe, expect, it } from 'vitest';
import {
  canAttackCreature,
  canPlayCard,
  checkHeroDeath,
  createMatch,
  dispatchAction,
  MAX_BOARD_SIZE,
  MAX_MANA_CAP,
  type GameAction,
  type GameEvent,
  type GameState,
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
  return dispatchAction(afterP, {
    type: 'CONFIRM_MULLIGAN',
    playerId: 'ai',
    replaceInstanceIds: [],
  }).state;
}

function makeCreature(overrides: Partial<MinionInstance> = {}): MinionInstance {
  return {
    instanceId: 'm_test_1',
    cardId: 'iron_golem',
    ownerId: 'player',
    attack: 2,
    health: 3,
    maxHealth: 3,
    baseAttack: 2,
    baseHealth: 3,
    keywords: [],
    tempAttackBonus: 0,
    tempHealthBonus: 0,
    tempKeywords: [],
    tapped: false,
    summoningSickness: false,
    ...overrides,
  };
}

describe('Core MTG Engine Rules, Board Cap, Stats & Determinism', () => {
  it('scales mana 1->10 across turns, refills each turn, and clears tempMana at turn start', () => {
    // Arrange
    let state = createStartedMatch();
    expect(state.players.player.maxMana).toBe(1);
    expect(state.players.player.mana).toBe(1);

    state = {
      ...state,
      players: {
        ...state.players,
        player: {
          ...state.players.player,
          mana: 0,
          tempMana: 2,
        },
      },
    };

    // Act & Assert across 12 player turns
    for (let expectedMax = 2; expectedMax <= 12; expectedMax++) {
      state = dispatchAction(state, { type: 'END_TURN', playerId: 'player' }).state;
      state = dispatchAction(state, { type: 'END_TURN', playerId: 'ai' }).state;

      const expectedCapped = Math.min(MAX_MANA_CAP, expectedMax);
      expect(state.players.player.maxMana).toBe(expectedCapped);
      expect(state.players.player.mana).toBe(expectedCapped);
      expect(state.players.player.tempMana).toBe(0);
    }
  });

  it('enforces the 7-creature board cap and prevents playing an 8th creature', () => {
    // Arrange
    const base = createStartedMatch();
    const sevenCreatures: MinionInstance[] = Array.from({ length: MAX_BOARD_SIZE }, (_, idx) =>
      makeCreature({ instanceId: `m_${idx}` }),
    );
    const state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          mana: 10,
          maxMana: 10,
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
          mana: 5,
          maxMana: 5,
          hand: [{ instanceId: 'h_golem', cardId: 'iron_golem' }],
        },
      },
    };

    // Act 1: Summon non-Haste creature
    const summoned = dispatchAction(stateWithCreature, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'h_golem',
    }).state;

    // Assert 1: Summoning sickness blocks attacking
    const creature = summoned.players.player.board[0];
    expect(creature.summoningSickness).toBe(true);
    expect(canAttackCreature(summoned, 'player', creature.instanceId).valid).toBe(false);

    // Act 2: Pass AI turn -> Player next turn clears summoning sickness
    const afterPlayerEnd = dispatchAction(summoned, { type: 'END_TURN', playerId: 'player' }).state;
    let nextPlayerTurn = dispatchAction(afterPlayerEnd, { type: 'END_TURN', playerId: 'ai' }).state;
    // Clear hands so COMBAT_TRICKS auto-skips when confirming empty blockers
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
    expect(confirmed.players.player.board[0].tapped).toBe(true);

    // Act 3: Confirm empty blockers -> resolves 2 combat damage -> next player turn untaps creature
    const afterBlock = dispatchAction(confirmed, {
      type: 'CONFIRM_BLOCKERS',
      playerId: 'ai',
      assignments: {},
    }).state;
    expect(afterBlock.players.ai.hero.hp).toBe(18);

    const endMain2 = dispatchAction(afterBlock, { type: 'END_TURN', playerId: 'player' }).state;
    const playerUntap = dispatchAction(endMain2, { type: 'END_TURN', playerId: 'ai' }).state;
    expect(playerUntap.players.player.board[0].tapped).toBe(false);
  });

  it('handles Win, Loss, Draw (both heroes <= 0), and Concede cleanly', () => {
    // Arrange
    const base = createStartedMatch();

    // 1. Player Win via lethal spell
    const playerWinSetup: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          mana: 4,
          maxMana: 4,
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

  it('tracks MatchStats accurately across turns, cards played, damage dealt, and creatures destroyed', () => {
    // Arrange
    const base = createStartedMatch();
    const playerAttacker = makeCreature({
      instanceId: 'p_att',
      ownerId: 'player',
      attack: 3,
      health: 3,
    });
    const aiBlocker = makeCreature({
      instanceId: 'ai_blk',
      ownerId: 'ai',
      attack: 3,
      health: 2,
    });

    let state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          mana: 5,
          maxMana: 5,
          hand: [{ instanceId: 'bolt_1', cardId: 'lightning_bolt' }],
          board: [playerAttacker],
        },
        ai: {
          ...base.players.ai,
          hand: [],
          board: [aiBlocker],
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
        { type: 'END_TURN', playerId: 'player' },
        { type: 'END_TURN', playerId: 'ai' },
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
