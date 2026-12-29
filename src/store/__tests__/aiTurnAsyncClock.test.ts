// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMatch, type GameAction, type GameState } from '@/engine';
import { sfx } from '@/audio/sfx';

const mockComputeAiActionAsync = vi.fn<
  (state: GameState, difficulty: GameState['aiDifficulty'], profile?: unknown) => Promise<GameAction | null>
>();
const mockPrewarmAiWorker = vi.fn();
const mockTerminateAiWorker = vi.fn();

vi.mock('@/workers/aiWorkerClient', () => ({
  computeAiActionAsync: (
    state: GameState,
    difficulty: GameState['aiDifficulty'],
    profile?: unknown,
  ) => mockComputeAiActionAsync(state, difficulty, profile),
  prewarmAiWorker: () => mockPrewarmAiWorker(),
  terminateAiWorker: () => mockTerminateAiWorker(),
  hasActiveAiWorker: () => false,
}));

import { preloadMatchVfxPlayback, useGameStore } from '@/store/useGameStore';

beforeAll(async () => {
  await preloadMatchVfxPlayback();
}, 30_000);

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

async function waitForCondition(predicate: () => boolean, timeoutMs = 4000): Promise<void> {
  const start = Date.now();
  while (!predicate()) {
    if (Date.now() - start > timeoutMs) {
      throw new Error('Timed out waiting for condition');
    }
    await new Promise((r) => setTimeout(r, 15));
  }
}

describe('Async AI turn resilience against 250ms tickClock updates', () => {
  beforeEach(() => {
    sfx.setMuted(true);
    mockComputeAiActionAsync.mockReset();
    mockPrewarmAiWorker.mockReset();
    mockTerminateAiWorker.mockReset();
    useGameStore.getState().returnToLobby();
  });

  afterEach(() => {
    useGameStore.getState().returnToLobby();
    vi.restoreAllMocks();
  });

  it('prewarms AI Worker on Nightmare startMatch and never stalls on MANA_PICK when tickClock fires during async Worker think', async () => {
    const manaPickDeferred = createDeferred<GameAction | null>();
    let callCount = 0;

    mockComputeAiActionAsync.mockImplementation((state) => {
      callCount += 1;
      if (state.turnStep === 'MANA_PICK') {
        return manaPickDeferred.promise;
      }
      if (state.turnStep === 'MAIN_1' || state.turnStep === 'MAIN_2') {
        return Promise.resolve({ type: 'END_TURN', playerId: 'ai' });
      }
      return Promise.resolve({ type: 'END_TURN', playerId: 'ai' });
    });

    // Configure Nightmare match with White mono-color AI deck
    useGameStore.getState().updateSettings({
      aiDifficulty: 'nightmare',
      playerDeckId: 'blue_deck',
      aiDeckId: 'white_deck',
    });
    useGameStore.getState().startMatch({ seed: 101, instantAnimations: false });

    // Worker should be prewarmed during Mulligan for Nightmare matches
    expect(mockPrewarmAiWorker).toHaveBeenCalledTimes(1);

    // Force AI to go first on Turn 1 MANA_PICK right after Mulligan
    const match = createMatch({
      playerDeckId: 'blue_deck',
      aiDeckId: 'white_deck',
      playerColor: 'BLUE',
      aiColor: 'WHITE',
      aiDifficulty: 'nightmare',
      seed: 101,
    }).state;
    match.firstPlayer = 'ai';
    match.activePlayer = 'ai';
    match.players.player.mulliganDone = false;
    match.players.ai.mulliganDone = false;
    useGameStore.setState({ gameState: match, displayState: match, isAnimating: false });

    // Confirm Mulligan -> triggers async runAiTurn on Turn 1 MANA_PICK
    useGameStore.getState().confirmMulligan([]);

    // Wait until runAiTurn enters computeAiActionAsync for Turn 1 MANA_PICK
    await waitForCondition(() => callCount === 1);
    const initialAiClockMs = useGameStore.getState().gameState!.clock.remainingMs.ai;

    // Simulate 6 x 250ms clock ticks (1.5s) while Web Worker is still downloading/thinking!
    // Previously, the very first tickClock(250) replaced gameState reference and silently aborted runAiTurn forever.
    for (let i = 0; i < 6; i += 1) {
      useGameStore.getState().tickClock(250);
    }

    const tickedClockMs = useGameStore.getState().gameState!.clock.remainingMs.ai;
    expect(tickedClockMs).toBe(initialAiClockMs - 1500);

    // Now Worker finishes and returns PICK_TURN_MANA('WHITE')
    manaPickDeferred.resolve({ type: 'PICK_TURN_MANA', playerId: 'ai', color: 'WHITE' });

    // AI MUST complete MANA_PICK and pass turn to player (never stall on MANA_PICK!)
    await waitForCondition(() => {
      const gs = useGameStore.getState().gameState;
      return Boolean(gs && gs.activePlayer === 'player' && gs.turnNumber >= 2);
    }, 5000);

    const finalState = useGameStore.getState().gameState!;
    expect(finalState.players.ai.maxManaPool.WHITE).toBeGreaterThanOrEqual(1);
    // Elapsed clock time during AI thinking MUST be preserved (never rolled back!)
    expect(finalState.clock.remainingMs.ai).toBeLessThanOrEqual(tickedClockMs);
    expect(useGameStore.getState().aiThinking).toBe(false);
  });

  it('re-evaluates cleanly instead of stalling when a real non-clock state mutation happens during async AI thinking', async () => {
    const firstThink = createDeferred<GameAction | null>();
    const secondThink = createDeferred<GameAction | null>();
    let callCount = 0;

    mockComputeAiActionAsync.mockImplementation((state) => {
      callCount += 1;
      if (callCount === 1) return firstThink.promise;
      if (callCount === 2) return secondThink.promise;
      if (state.turnStep === 'MANA_PICK') {
        return Promise.resolve({ type: 'PICK_TURN_MANA', playerId: 'ai', color: 'WHITE' });
      }
      return Promise.resolve({ type: 'END_TURN', playerId: 'ai' });
    });

    useGameStore.getState().updateSettings({
      aiDifficulty: 'nightmare',
      playerDeckId: 'blue_deck',
      aiDeckId: 'white_deck',
    });
    useGameStore.getState().startMatch({ seed: 202, instantAnimations: false });

    const match = createMatch({
      playerDeckId: 'blue_deck',
      aiDeckId: 'white_deck',
      playerColor: 'BLUE',
      aiColor: 'WHITE',
      aiDifficulty: 'nightmare',
      seed: 202,
    }).state;
    match.firstPlayer = 'ai';
    match.activePlayer = 'ai';
    match.players.player.mulliganDone = false;
    match.players.ai.mulliganDone = false;
    useGameStore.setState({ gameState: match, displayState: match, isAnimating: false });

    useGameStore.getState().confirmMulligan([]);
    await waitForCondition(() => callCount === 1);

    // Simulate a non-clock gameplay mutation (e.g. burn tick changed board/HP) while Worker #1 is pending
    const current = useGameStore.getState().gameState!;
    const mutated: GameState = {
      ...current,
      players: {
        ...current.players,
        ai: {
          ...current.players.ai,
          hero: { ...current.players.ai.hero, hp: current.players.ai.hero.hp - 1 },
        },
      },
    };
    useGameStore.setState({ gameState: mutated, displayState: mutated });

    // Stale Worker #1 resolves — runAiTurn must discard stale result and recompute (#2) instead of stalling!
    firstThink.resolve({ type: 'PICK_TURN_MANA', playerId: 'ai', color: 'WHITE' });
    await waitForCondition(() => callCount === 2);

    // Fresh Worker #2 resolves -> AI proceeds normally
    secondThink.resolve({ type: 'PICK_TURN_MANA', playerId: 'ai', color: 'WHITE' });
    await waitForCondition(() => {
      const gs = useGameStore.getState().gameState;
      return Boolean(gs && gs.activePlayer === 'player' && gs.turnNumber >= 2);
    }, 5000);

    expect(callCount).toBeGreaterThanOrEqual(2);
    expect(useGameStore.getState().gameState!.players.ai.hero.hp).toBe(mutated.players.ai.hero.hp);
  });
  it('recovers when a worker rejects and completes the turn without skipping mana',async()=>{
    const quiet=vi.spyOn(console,'error').mockImplementation(()=>{});
    mockComputeAiActionAsync.mockRejectedValue(new Error('worker crashed'));
    useGameStore.getState().updateSettings({
      aiDifficulty:'nightmare',playerDeckId:'blue_deck',aiDeckId:'white_deck',
    });
    useGameStore.getState().startMatch({seed:303,instantAnimations:false});
    const match=createMatch({playerDeckId:'blue_deck',aiDeckId:'white_deck',
      playerColor:'BLUE',aiColor:'WHITE',aiDifficulty:'nightmare',seed:303}).state;
    match.firstPlayer=match.activePlayer='ai';
    useGameStore.setState({gameState:match,displayState:match,isAnimating:false});
    useGameStore.getState().confirmMulligan([]);
    await waitForCondition(()=>useGameStore.getState().gameState?.activePlayer==='player',6000);
    const final=useGameStore.getState().gameState!;
    expect(final.turnNumber).toBeGreaterThanOrEqual(2);
    expect(final.players.ai.maxManaPool.WHITE).toBeGreaterThanOrEqual(1);
    expect(useGameStore.getState().aiThinking).toBe(false);
    expect(quiet).toHaveBeenCalled();
  });

});
