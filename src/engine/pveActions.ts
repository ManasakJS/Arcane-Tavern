import { grayV2ActingSeat } from './grayV2Timeline';
import { mirror, unmirror } from './botPerspective';
import { computeNextAiAction } from './ai';
import type { BotReplayProfile } from './botReplayProfile';
import type { AiDifficulty, GameAction, GameState, PlayerId } from './types';

export {
  buildSafeAiFallback,
  chooseAutoPrimaryManaColor,
  dispatchAutomatedDecision,
  isAiPriority,
  type PveMove,
  type PveTicket,
} from './pveActionHelpers';

/** Run the very same AI policy from the selected seat's own perspective. */
export function computeAutoSeatAction(
  state: GameState,
  seat: PlayerId,
  difficulty?: AiDifficulty,
  profile?: BotReplayProfile,
): GameAction | null {
  if (state.phase !== 'PLAYING' || grayV2ActingSeat(state) !== seat) return null;
  const view = seat === 'player' ? mirror(state) : state;
  const action = computeNextAiAction(view, difficulty, seat === 'ai' ? profile : undefined);
  return action && seat === 'player' ? unmirror(action) : action;
}
