// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createEmptyStatuses,
  createMatch,
  type GameState,
  type MinionInstance,
} from '@/engine';
import { sfx } from '@/audio/sfx';
import { HIDDEN_CARD_ID, onlineClient } from '@/net/onlineClient';
import { preloadMatchVfxPlayback, useGameStore } from '@/store/useGameStore';

beforeAll(async () => {
  await preloadMatchVfxPlayback();
}, 30_000);

function makeMinion(
  overrides: Partial<MinionInstance> & {
    instanceId: string;
    cardId: string;
    ownerId: 'player' | 'ai';
    slotIndex: number;
  },
): MinionInstance {
  return {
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

function makePlayingState(turnStep: GameState['turnStep']): GameState {
  const { state } = createMatch({
    playerDeckId: 'red_deck',
    aiDeckId: 'blue_deck',
    playerColor: 'RED',
    aiColor: 'BLUE',
    aiDifficulty: 'normal',
    seed: 17,
  });
  state.phase = 'PLAYING';
  state.firstPlayer = 'player';
  state.activePlayer = 'player';
  state.turnNumber = 1;
  state.turnStep = turnStep;
  state.players.player.manaPickedThisTurn = turnStep !== 'MANA_PICK';
  return state;
}

describe('useGameStore UI/client regressions (U1/U2/U3)', () => {
  beforeEach(() => {
    sfx.setMuted(true);
    useGameStore.getState().returnToLobby();
  });

  afterEach(() => {
    useGameStore.getState().returnToLobby();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('U1: tickTurnTimer resolves mandatory choice on MANA_PICK and dispatches PICK_TURN_MANA instead of END_TURN', () => {
    useGameStore.getState().startMatch({
      seed: 17,
      instantAnimations: true,
    });

    const state = makePlayingState('MANA_PICK');
    const initialHandCount = state.players.player.hand.length;
    state.pendingDrawHandChoice = {
      playerId: 'player',
      destination: 'BOTTOM',
      sourceInstanceId: 'test_draw_choice',
    };

    useGameStore.setState({
      gameState: state,
      displayState: state,
      isAnimating: false,
      turnSecondsLeft: 1,
      settings: {
        ...useGameStore.getState().settings,
        turnTimerEnabled: true,
        autoPickPrimaryMana: false,
      },
    });

    expect(() => useGameStore.getState().tickTurnTimer()).not.toThrow();

    const after = useGameStore.getState().gameState!;
    expect(after.pendingDrawHandChoice).toBeUndefined();
    expect(after.players.player.hand.length).toBe(initialHandCount - 1);
    expect(after.players.player.manaPickedThisTurn).toBe(true);
    expect(after.turnStep).toBe('MAIN_1');
  });

  it('U1: tickTurnTimer resolves pendingBoardKeepChoice during DECLARE_ATTACKERS and confirms attackers', () => {
    useGameStore.getState().startMatch({
      seed: 17,
      instantAnimations: true,
    });

    const state = makePlayingState('DECLARE_ATTACKERS');
    const pMinion = makeMinion({
      instanceId: 'p_m1',
      cardId: 'ember_goblin',
      ownerId: 'player',
      slotIndex: 2,
    });
    const pMinion2 = makeMinion({
      instanceId: 'p_m2',
      cardId: 'ember_goblin',
      ownerId: 'player',
      slotIndex: 3,
    });
    state.players.player.board[2] = pMinion;
    state.players.player.board[3] = pMinion2;
    state.combat = {
      attackingPlayer: 'player',
      defendingPlayer: 'ai',
      attackers: [],
      blockers: {},
      blockedSnapshot: {},
      priorityPlayer: 'player',
      tricksPassedBy: [],
    };
    state.pendingBoardKeepChoice = {
      casterId: 'ai',
      playerId: 'player',
      sourceInstanceId: 'test_keep',
      limit: 1,
      outcome: 'DESTROY',
      casterKept: [],
    };

    useGameStore.setState({
      gameState: state,
      displayState: state,
      isAnimating: false,
      turnSecondsLeft: 1,
      settings: {
        ...useGameStore.getState().settings,
        turnTimerEnabled: true,
        autoPickPrimaryMana: false,
      },
    });

    expect(() => useGameStore.getState().tickTurnTimer()).not.toThrow();

    const after = useGameStore.getState().gameState!;
    expect(after.pendingBoardKeepChoice).toBeUndefined();
    // With 0 declared attackers confirmed, combat ends cleanly into MAIN_2
    expect(after.turnStep).toBe('MAIN_2');
  });

  it('U1: tickTurnTimer resolves pendingBoardKeepChoice during DECLARE_BLOCKERS and confirms blockers', () => {
    useGameStore.getState().startMatch({
      seed: 17,
      instantAnimations: true,
    });

    const state = makePlayingState('DECLARE_BLOCKERS');
    state.activePlayer = 'ai';
    const aiAttacker = makeMinion({
      instanceId: 'ai_atk_1',
      cardId: 'ember_goblin',
      ownerId: 'ai',
      slotIndex: 2,
      tapped: true,
    });
    const pMinion1 = makeMinion({
      instanceId: 'p_blk_1',
      cardId: 'ember_goblin',
      ownerId: 'player',
      slotIndex: 2,
    });
    const pMinion2 = makeMinion({
      instanceId: 'p_blk_2',
      cardId: 'ember_goblin',
      ownerId: 'player',
      slotIndex: 3,
    });
    state.players.ai.board[2] = aiAttacker;
    state.players.player.board[2] = pMinion1;
    state.players.player.board[3] = pMinion2;
    state.players.player.hand = [];
    state.players.ai.hand = [];
    state.combat = {
      attackingPlayer: 'ai',
      defendingPlayer: 'player',
      attackers: ['ai_atk_1'],
      blockers: { ai_atk_1: [] },
      blockedSnapshot: {},
      priorityPlayer: 'player',
      tricksPassedBy: [],
    };
    state.pendingBoardKeepChoice = {
      casterId: 'ai',
      playerId: 'player',
      sourceInstanceId: 'test_keep_blk',
      limit: 1,
      outcome: 'DESTROY',
      casterKept: ['ai_atk_1'],
    };

    useGameStore.setState({
      gameState: state,
      displayState: state,
      isAnimating: false,
      turnSecondsLeft: 1,
      settings: {
        ...useGameStore.getState().settings,
        turnTimerEnabled: true,
        autoPickPrimaryMana: false,
      },
    });

    expect(() => useGameStore.getState().tickTurnTimer()).not.toThrow();

    const after = useGameStore.getState().gameState!;
    expect(after.pendingBoardKeepChoice).toBeUndefined();
    expect(after.turnStep).not.toBe('DECLARE_BLOCKERS');
  });

  it('U2: chains 0-event ONLINE STATE_UPDATE onto onlineEventChain so prior animation never overwrites displayState', async () => {
    vi.useFakeTimers();

    // Ensure async animation mode is active (reset any prior instantAnimations: true)
    useGameStore.getState().startMatch({ seed: 17, instantAnimations: false });
    useGameStore.getState().returnToLobby();

    const { state: baseState } = createMatch({
      playerDeckId: 'red_deck',
      aiDeckId: 'blue_deck',
      playerColor: 'RED',
      aiColor: 'BLUE',
      aiDifficulty: 'normal',
      seed: 42,
    });
    baseState.phase = 'PLAYING';
    baseState.activePlayer = 'player';
    baseState.turnStep = 'DECLARE_ATTACKERS';
    baseState.players.player.board[2] = makeMinion({
      instanceId: 'p_atk_1',
      cardId: 'ember_goblin',
      ownerId: 'player',
      slotIndex: 2,
    });
    baseState.combat = {
      attackingPlayer: 'player',
      defendingPlayer: 'ai',
      attackers: [],
      blockers: {},
      blockedSnapshot: {},
      priorityPlayer: 'player',
      tricksPassedBy: [],
    };

    onlineClient.emitForTest({
      type: 'MATCH_START',
      matchId: baseState.matchId,
      roomCode: 'ZZ99AA',
      sessionToken: 'tok_u2_chain',
      seat: 'player',
      opponentName: 'Rival',
      state: baseState,
      events: [],
      turnSecondsLeft: 60,
      turnDurationSeconds: 60,
    });

    await vi.runAllTimersAsync();

    // Update #1: has a CARD_DRAWN event so runEventQueue sleeps mid-animation
    const state1: GameState = {
      ...baseState,
      players: {
        ...baseState.players,
        ai: {
          ...baseState.players.ai,
          hand: [
            ...baseState.players.ai.hand,
            { instanceId: 'opp_draw_u2', cardId: HIDDEN_CARD_ID },
          ],
        },
      },
    };
    onlineClient.emitForTest({
      type: 'STATE_UPDATE',
      matchId: baseState.matchId,
      state: state1,
      events: [
        {
          id: 'ev_u2_draw',
          type: 'CARD_DRAWN',
          playerId: 'ai',
          instanceId: 'opp_draw_u2',
          cardId: HIDDEN_CARD_ID,
          handCount: state1.players.ai.hand.length,
          deckRemaining: state1.players.ai.deck.length,
        },
      ],
      turnSecondsLeft: 59,
      turnDurationSeconds: 60,
    });

    // Let update #1 enter runEventQueue and pause mid-animation
    await Promise.resolve();
    expect(useGameStore.getState().isAnimating).toBe(true);

    // Update #2: 0-event STATE_UPDATE (e.g. attacker toggled) arrives while #1 is still animating
    const state2: GameState = {
      ...state1,
      combat: {
        ...state1.combat!,
        attackers: ['p_atk_1'],
        blockers: { p_atk_1: [] },
      },
    };
    onlineClient.emitForTest({
      type: 'STATE_UPDATE',
      matchId: baseState.matchId,
      state: state2,
      events: [],
      turnSecondsLeft: 58,
      turnDurationSeconds: 60,
    });

    // Authoritative gameState is already state2, while displayState waits for #1 to finish animating
    expect(useGameStore.getState().gameState?.combat?.attackers).toEqual(['p_atk_1']);
    expect(useGameStore.getState().isAnimating).toBe(true);

    // Once all timers & queued animations finish, displayState MUST reflect state2 (not overwritten by state1)
    await vi.runAllTimersAsync();

    expect(useGameStore.getState().isAnimating).toBe(false);
    expect(useGameStore.getState().displayState?.combat?.attackers).toEqual(['p_atk_1']);
    expect(useGameStore.getState().gameState?.combat?.attackers).toEqual(['p_atk_1']);
  });

  it('U3: tickClock does not spawn a second concurrent runAiTurn loop while AI is sleeping', async () => {
    vi.useFakeTimers();

    useGameStore.getState().startMatch({
      seed: 17,
      instantAnimations: false,
    });

    const state = makePlayingState('MAIN_1');
    // Put a burning Wall minion on AI's board so tickClock emits a Burn event during AI turn
    // without causing AI to declare an attack that pauses for player blockers.
    const burningAiMinion = makeMinion({
      instanceId: 'ai_burn_target',
      cardId: 'ember_goblin',
      ownerId: 'ai',
      slotIndex: 2,
      health: 5,
      maxHealth: 5,
      keywords: ['WALL'],
    });
    burningAiMinion.statuses.burn = 1;
    burningAiMinion.statuses.burnRemainingMs = 30000;
    burningAiMinion.statuses.burnStacks = [{ sourcePlayerId: 'player', ticksLeft: 1, ownElapsedMs: 0, opposingElapsedMs: 14_500 }];
    state.players.ai.board[2] = burningAiMinion;
    state.players.ai.hand = [];

    useGameStore.setState({
      gameState: state,
      displayState: state,
      isAnimating: false,
      settings: {
        ...useGameStore.getState().settings,
        autoPickPrimaryMana: false,
      },
    });

    // End player turn -> passes priority to AI -> wait until END_TURN animation finishes and runAiTurn enters its 450ms sleep
    useGameStore.getState().endTurn();
    for (let i = 0; i < 30 && useGameStore.getState().isAnimating; i++) {
      await vi.advanceTimersByTimeAsync(100);
    }

    const midAi = useGameStore.getState().gameState!;
    expect(useGameStore.getState().isAnimating).toBe(false);
    expect(midAi.activePlayer).toBe('ai');
    expect(midAi.turnStep).toBe('MANA_PICK');

    // While AI is mid-sleep (not animating), trigger tickClock with enough deltaMs to fire a Burn event,
    // which invokes commitPlayerTransition -> runEventQueue -> attempts to call runAiTurn(sessionId) again.
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    useGameStore.getState().tickClock(600);
    expect(useGameStore.getState().isAnimating).toBe(true);
    expect(useGameStore.getState().gameState?.players.ai.board[2]?.health).toBe(4);

    // Finish all timers/animations until AI completes its turn cleanly back to player
    await vi.runAllTimersAsync();

    expect(consoleErrorSpy).not.toHaveBeenCalled();
    const afterAi = useGameStore.getState().gameState!;
    expect(afterAi.activePlayer).toBe('player');
    expect(afterAi.turnStep).toBe('MANA_PICK');
    expect(afterAi.players.ai.board[2]?.health).toBe(4);
  });
});
