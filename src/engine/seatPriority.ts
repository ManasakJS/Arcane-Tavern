import type { GameState, PlayerId } from './types';

export function isGrayV2AutoTurn(s: GameState, owner: PlayerId): boolean {
  return (
    s.phase === 'PLAYING' &&
    s.activePlayer === owner &&
    s.players[owner].grayV2AutoTurn === s.turnNumber
  );
}

export function grayV2ActingSeat(s: GameState): PlayerId {
  return (
    s.pendingBoardKeepChoice?.playerId ??
    s.pendingDrawHandChoice?.playerId ??
    (s.turnStep === 'DECLARE_BLOCKERS'
      ? s.combat?.defendingPlayer
      : s.turnStep === 'COMBAT_TRICKS'
        ? s.combat?.priorityPlayer
        : undefined) ??
    s.activePlayer
  );
}

export function isAiPriority(state: GameState): boolean {
  if (state.phase !== 'PLAYING') return false;
  const seat = grayV2ActingSeat(state);
  return seat === 'ai' || isGrayV2AutoTurn(state, seat);
}
