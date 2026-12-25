import { afterEach, describe, expect, it, vi } from 'vitest';
import { computeNextAiAction, createMatch, dispatchAction } from '@/engine';
import {
  computeAiActionAsync,
  hasActiveAiWorker,
  prewarmAiWorker,
  terminateAiWorker,
} from '@/workers/aiWorkerClient';

describe('aiWorkerClient fast-path, prewarm, timeout recovery & Master timeBudgetMs', () => {
  afterEach(() => {
    terminateAiWorker();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('bypasses Web Worker round-trip for mono-color MANA_PICK while prewarming Worker in background', async () => {
    const postMessageSpy = vi.fn();
    const terminateSpy = vi.fn();

    class MockWorker {
      onmessage: ((ev: MessageEvent) => void) | null = null;
      onerror: ((ev: ErrorEvent) => void) | null = null;
      postMessage(req: unknown) {
        postMessageSpy(req);
      }
      terminate() {
        terminateSpy();
      }
    }

    vi.stubGlobal('Worker', MockWorker);

    const { state } = createMatch({
      playerDeckId: 'blue_deck',
      aiDeckId: 'white_deck',
      playerColor: 'BLUE',
      aiColor: 'WHITE',
      aiDifficulty: 'nightmare',
      seed: 42,
    });
    state.phase = 'PLAYING';
    state.firstPlayer = 'ai';
    state.activePlayer = 'ai';
    state.turnStep = 'MANA_PICK';
    state.players.ai.manaPickedThisTurn = false;

    const action = await computeAiActionAsync(state, 'nightmare');
    expect(action).toEqual({ type: 'PICK_TURN_MANA', playerId: 'ai', color: 'WHITE' });
    // Instant sync fast-path did not wait for Worker postMessage...
    expect(postMessageSpy).not.toHaveBeenCalled();
    // ...while still prewarming the Worker in the background for upcoming Main Phase!
    expect(hasActiveAiWorker()).toBe(true);

    terminateAiWorker();
    expect(terminateSpy).toHaveBeenCalledTimes(1);
  });

  it('prewarmAiWorker() boots Worker cleanly and terminates hung Worker on timeout with sync fallback', async () => {
    vi.useFakeTimers();
    const terminateSpy = vi.fn();

    class HungWorker {
      onmessage: ((ev: MessageEvent) => void) | null = null;
      onerror: ((ev: ErrorEvent) => void) | null = null;
      postMessage() {
        // Deliberately never replies
      }
      terminate() {
        terminateSpy();
      }
    }

    vi.stubGlobal('Worker', HungWorker);
    prewarmAiWorker();
    expect(hasActiveAiWorker()).toBe(true);

    const { state } = createMatch({
      playerDeckId: 'blue_deck',
      aiDeckId: 'white_deck',
      playerColor: 'BLUE',
      aiColor: 'WHITE',
      aiDifficulty: 'nightmare',
      seed: 43,
    });
    state.phase = 'PLAYING';
    state.firstPlayer = 'ai';
    state.activePlayer = 'ai';
    state.turnStep = 'MAIN_1';
    state.players.ai.manaPickedThisTurn = true;
    state.players.ai.maxManaPool.WHITE = 1;
    state.players.ai.manaPool.WHITE = 1;

    const pendingPromise = computeAiActionAsync(state, 'nightmare');
    await vi.advanceTimersByTimeAsync(10_500);
    const fallbackAction = await pendingPromise;

    expect(fallbackAction).not.toBeNull();
    // Hung worker must be terminated & evicted so future turns don't queue behind it
    expect(terminateSpy).toHaveBeenCalledTimes(1);
    expect(hasActiveAiWorker()).toBe(false);
  });

  it('enforces wall-clock timeBudgetMs inside Nightmare search and still returns a legal action', () => {
    let { state } = createMatch({
      playerDeckId: 'variant_red_ignition',
      aiDeckId: 'variant_white_dispatch',
      playerColor: 'RED',
      aiColor: 'WHITE',
      aiDifficulty: 'nightmare',
      seed: 77,
    });
    state.phase = 'PLAYING';
    state.firstPlayer = 'ai';
    state.activePlayer = 'ai';
    state.turnStep = 'MAIN_1';
    state.roundNumber = 5;
    state.turnNumber = 9;
    state.players.ai.manaPickedThisTurn = true;
    state.players.ai.maxManaPool.WHITE = 5;
    state.players.ai.manaPool.WHITE = 5;

    const t0 = performance.now();
    const action = computeNextAiAction(state, 'nightmare', undefined, { timeBudgetMs: 1 });
    const elapsedMs = performance.now() - t0;

    expect(action).not.toBeNull();
    // Even with a 1ms budget cap on a midgame turn, search aborts promptly and stays legal
    expect(elapsedMs).toBeLessThan(250);
    const result = dispatchAction(state, action!);
    expect(result.state).not.toBe(state);
  });
});
