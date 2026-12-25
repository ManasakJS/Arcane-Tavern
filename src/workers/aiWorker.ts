/// <reference lib="webworker" />
import { computeNextAiAction } from '../engine/ai';
import type { BotReplayProfile } from '../engine/botReplayProfile';
import type { AiDifficulty, GameAction, GameState } from '../engine/types';

export interface AiWorkerRequest {
  id: number;
  state: GameState;
  difficulty: AiDifficulty;
  profile?: BotReplayProfile;
}

export interface AiWorkerResponse {
  id: number;
  action: GameAction | null;
  error?: string;
}

const ctx: DedicatedWorkerGlobalScope = self as unknown as DedicatedWorkerGlobalScope;

ctx.onmessage = (event: MessageEvent<AiWorkerRequest>) => {
  const { id, state, difficulty, profile } = event.data;
  try {
    // Wall-clock caps keep browser responsiveness crisp:
    // Master ~0.6-1.0s max, Fair Nightmare ~1.5-2.5s max (purely deterministic in Node/tests)
    const workerBudget =
      difficulty === 'nightmare'
        ? { timeBudgetMs: 2100 }
        : difficulty === 'master'
          ? { timeBudgetMs: 850 }
          : undefined;
    const action = computeNextAiAction(state, difficulty, profile, workerBudget);
    const response: AiWorkerResponse = { id, action };
    ctx.postMessage(response);
  } catch (err) {
    const response: AiWorkerResponse = {
      id,
      action: null,
      error: err instanceof Error ? err.message : String(err),
    };
    ctx.postMessage(response);
  }
};
