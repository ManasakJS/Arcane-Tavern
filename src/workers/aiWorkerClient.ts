import { computeNextAiAction } from '@/engine/ai';
import type { BotReplayProfile } from '@/engine/botReplayProfile';
import type { AiDifficulty, GameAction, GameState } from '@/engine/types';
import type { AiWorkerRequest, AiWorkerResponse } from './aiWorker';

let workerInstance: Worker | null = null;
let workerFailed = false;
let nextRequestId = 1;

const pending = new Map<number, { resolve: (action: GameAction | null) => void; reject: (err: Error) => void }>();

function ensureWorker(): Worker | null {
  if (workerFailed || typeof Worker === 'undefined') return null;
  if (workerInstance) return workerInstance;
  try {
    const worker = new Worker(new URL('./aiWorker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (event: MessageEvent<AiWorkerResponse>) => {
      const { id, action, error } = event.data;
      const entry = pending.get(id);
      if (!entry) return;
      pending.delete(id);
      if (error) entry.reject(new Error(error));
      else entry.resolve(action);
    };
    worker.onerror = (err) => {
      workerFailed = true;
      workerInstance = null;
      const error = new Error(err.message || 'AI Worker crashed');
      for (const entry of pending.values()) entry.reject(error);
      pending.clear();
    };
    workerInstance = worker;
    return worker;
  } catch {
    workerFailed = true;
    return null;
  }
}

/**
 * Runs heavy search difficulties ('master' / 'nightmare') off the main UI thread via Web Worker
 * in browsers so the 3D Arena stays smooth, with seamless sync fallback in Node/Vitest/SSR.
 */
export async function computeAiActionAsync(
  state: GameState,
  difficulty: AiDifficulty,
  profile?: BotReplayProfile,
): Promise<GameAction | null> {
  if (difficulty !== 'master' && difficulty !== 'nightmare') {
    return computeNextAiAction(state, difficulty, profile);
  }
  const worker = ensureWorker();
  if (!worker) {
    return computeNextAiAction(state, difficulty, profile);
  }

  const id = nextRequestId++;
  try {
    return await new Promise<GameAction | null>((resolve, reject) => {
      const timer = setTimeout(() => {
        if (pending.delete(id)) {
          reject(new Error('AI Worker timed out'));
        }
      }, 15000);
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
    // Never stall a live match if a worker fails or times out; fall back synchronously.
    return computeNextAiAction(state, difficulty, profile);
  }
}
