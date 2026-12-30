import { loadAiRuntime } from '@/store/lobbyLazyModules';
import { getHydratedCardCatalog, NEEDS_CATALOG_HYDRATION } from '@/engine/cardCatalogSource';
import type { BotReplayProfile } from '@/engine/botReplayProfile';
import type { AiDifficulty, GameAction, GameState } from '@/engine/types';
import type { AiWorkerInitCatalogMessage, AiWorkerRequest, AiWorkerResponse } from './aiWorker';

const IDLE_TERMINATE_MS = 45_000;

let workerInstance: Worker | null = null;
let workerReady = false;
let workerFailed = false;
let nextRequestId = 1;
let idleTimer: ReturnType<typeof setTimeout> | null = null;

const pending = new Map<number, { resolve: (action: GameAction | null) => void; reject: (err: Error) => void }>();

function clearIdleTimer(): void {
  if (idleTimer !== null) {
    clearTimeout(idleTimer);
    idleTimer = null;
  }
}

function scheduleIdleTermination(): void {
  clearIdleTimer();
  if (!workerInstance || pending.size > 0) return;
  idleTimer = setTimeout(() => {
    idleTimer = null;
    if (pending.size === 0) {
      terminateAiWorker();
    }
  }, IDLE_TERMINATE_MS);
}

export function hasActiveAiWorker(): boolean {
  return workerInstance !== null;
}

/**
 * Terminates the cached Master/Nightmare AI Web Worker and frees its memory/card-database clone.
 * Safe to call repeatedly; a new worker will be lazily spawned if needed later.
 */
export function terminateAiWorker(): void {
  clearIdleTimer();
  if (workerInstance) {
    try {
      workerInstance.terminate();
    } catch {
      // Ignore already-terminated worker errors
    }
    workerInstance = null;
  }
  workerReady = false;
  if (pending.size > 0) {
    const err = new Error('AI Worker terminated');
    for (const entry of pending.values()) entry.reject(err);
    pending.clear();
  }
  workerFailed = false;
}

function ensureWorker(): Worker | null {
  if (workerFailed || typeof Worker === 'undefined') return null;
  if (workerInstance) return workerInstance;
  try {
    const worker = new Worker(new URL('./aiWorker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (event: MessageEvent<AiWorkerResponse>) => {
      workerReady = true;
      const { id, action, error } = event.data;
      const entry = pending.get(id);
      if (!entry) return;
      pending.delete(id);
      if (error) entry.reject(new Error(error));
      else entry.resolve(action);
      if (pending.size === 0) scheduleIdleTermination();
    };
    worker.onerror = (err) => {
      clearIdleTimer();
      workerFailed = true;
      workerReady = false;
      workerInstance = null;
      const error = new Error(err.message || 'AI Worker crashed');
      for (const entry of pending.values()) entry.reject(error);
      pending.clear();
    };
    workerInstance = worker;
    if (NEEDS_CATALOG_HYDRATION) {
      const catalog = getHydratedCardCatalog();
      if (catalog) {
        const initMsg: AiWorkerInitCatalogMessage = { type: 'INIT_CATALOG', catalog };
        worker.postMessage(initMsg);
      }
    }
    return worker;
  } catch {
    workerFailed = true;
    workerReady = false;
    return null;
  }
}

/**
 * Pre-downloads and boots the Master/Nightmare AI Web Worker in the background
 * (e.g. while the player is inspecting their opening Mulligan hand) so Turn 1 responds immediately.
 */
export function prewarmAiWorker(): void {
  const worker = ensureWorker();
  if (worker && pending.size === 0) {
    scheduleIdleTermination();
  }
}

/**
 * Trivial decisions that never benefit from multi-turn search (mono-color mana pick or
 * immediate pending choice handlers) run synchronously in <2ms so Turn 1 never stalls waiting
 * on a cold Web Worker download.
 */
function shouldRunSynchronously(state: GameState): boolean {
  if (!state) return false;
  if (state.pendingBoardKeepChoice || state.pendingDrawHandChoice) return true;
  if (state.turnStep === 'MANA_PICK') {
    const aiPlayer = state.players?.ai;
    if (aiPlayer && Array.isArray(aiPlayer.deckColors)) {
      if (aiPlayer.manaPickedThisTurn || aiPlayer.deckColors.length <= 1) {
        return true;
      }
    }
  }
  return false;
}

function syncFallbackBudget(difficulty: AiDifficulty): { timeBudgetMs: number } | undefined {
  if (typeof window === 'undefined') return undefined;
  return difficulty === 'nightmare' ? { timeBudgetMs: 900 } : { timeBudgetMs: 500 };
}

/**
 * Runs heavy search difficulties ('master' / 'nightmare') off the main UI thread via Web Worker
 * in browsers so the 3D Arena stays smooth, with seamless sync fallback in Node/Vitest/SSR.
 * Automatically terminates after 45s idle to avoid keeping an extra card DB copy in RAM.
 */
export async function computeAiActionAsync(
  state: GameState,
  difficulty: AiDifficulty,
  profile?: BotReplayProfile,
): Promise<GameAction | null> {
  if (difficulty !== 'master' && difficulty !== 'nightmare') {
    const { computeNextAiAction } = await loadAiRuntime();
    return computeNextAiAction(state, difficulty, profile);
  }
  if (shouldRunSynchronously(state)) {
    prewarmAiWorker();
    const { computeNextAiAction } = await loadAiRuntime();
    return computeNextAiAction(state, difficulty, profile);
  }
  const worker = ensureWorker();
  if (!worker) {
    const { computeNextAiAction } = await loadAiRuntime();
    return computeNextAiAction(state, difficulty, profile, syncFallbackBudget(difficulty));
  }

  clearIdleTimer();
  const id = nextRequestId++;
  const timeoutMs = workerReady ? 6_000 : 10_000;
  try {
    return await new Promise<GameAction | null>((resolve, reject) => {
      const timer = setTimeout(() => {
        if (pending.delete(id)) {
          // Recycle a hung worker so subsequent moves don't queue behind it.
          if (workerInstance === worker) {
            try {
              worker.terminate();
            } catch {
              // Ignore already-terminated worker errors
            }
            workerInstance = null;
            workerReady = false;
          }
          reject(new Error('AI Worker timed out'));
          if (pending.size === 0) scheduleIdleTermination();
        }
      }, timeoutMs);
      pending.set(id, {
        resolve: (action) => {
          clearTimeout(timer);
          resolve(action);
        },
        reject: (err) => {
          clearTimeout(timer);
          reject(err);
        },
      });
      const req: AiWorkerRequest = { id, state, difficulty, profile };
      worker.postMessage(req);
    });
  } catch {
    // Never stall a live match if a worker fails or times out; fall back synchronously with a safe budget.
    const { computeNextAiAction } = await loadAiRuntime();
    return computeNextAiAction(state, difficulty, profile, syncFallbackBudget(difficulty));
  }
}
