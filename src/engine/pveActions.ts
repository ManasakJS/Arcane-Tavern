import { chooseEndTurnDiscards } from './endTurnHandLimit';
import { createEmptyManaPool, findCardDef, withInstanceManaCost, MANA_COLOR_ORDER,
  getEffectiveXCost, getMinimumX, type GameState, type GameAction, type PlayerId, type ManaColor } from './index';

export type PveMove = GameAction | 'bot' | 'timeout-choice' | 'timeout-end';
export interface PveTicket { runId: string; seed: number; colors: ManaColor[] }

export function isAiPriority(state: GameState): boolean {
  if (state.phase !== 'PLAYING') return false;
  if (state.pendingBoardKeepChoice) return state.pendingBoardKeepChoice.playerId === 'ai';
  if (state.pendingDrawHandChoice) return state.pendingDrawHandChoice.playerId === 'ai';
  if (state.turnStep === 'DECLARE_BLOCKERS') {
    return state.combat?.defendingPlayer === 'ai';
  }
  if (state.turnStep === 'COMBAT_TRICKS') {
    return state.combat?.priorityPlayer === 'ai';
  }
  return state.activePlayer === 'ai';
}

export function chooseAutoPrimaryManaColor(state: GameState, playerId: PlayerId): ManaColor {
  const player = state.players[playerId];
  const fallback = player.deckColors[0] ?? player.hero.color;
  if (player.deckColors.length <= 1) {
    return fallback;
  }

  const deficits = createEmptyManaPool();

  for (const card of player.hand) {
    const printed = findCardDef(card.cardId);
    if (!printed) continue;
    const def = withInstanceManaCost(printed, card, state, playerId);
    for (const color of MANA_COLOR_ORDER) {
      const {manaCost: cost} = def;
      const req = (cost.colored[color] ?? 0) +
        (cost.xColor === color ? Math.max(0, getEffectiveXCost(state, def, getMinimumX(cost))) : 0);
      const missing = Math.max(0, req - player.maxManaPool[color]);
      if (missing > 0) {
        deficits[color] += missing * 2 + 1;
      }
    }
  }

  let best = fallback;
  let bestScore = -1;
  for (const color of player.deckColors) {
    const score = deficits[color];
    if (score > bestScore) {
      bestScore = score;
      best = color;
    }
  }
  return bestScore > 0 ? best : fallback;
}

export const buildSafeAiFallback = (state: GameState): GameAction => {
    if (state.pendingDrawHandChoice?.destination === 'END_TURN_DISCARD' &&
        state.pendingDrawHandChoice.playerId === 'ai') {
      const ids = chooseEndTurnDiscards(state, 'ai');
      return {type:'RESOLVE_DRAW_HAND_CHOICE',playerId:'ai',instanceId:ids[0] ?? '',instanceIds:ids};
    }
    switch (state.turnStep) {
      case 'MANA_PICK':
        return {
          type: 'PICK_TURN_MANA',
          playerId: 'ai',
          color: chooseAutoPrimaryManaColor(state, 'ai'),
        };
      case 'DECLARE_BLOCKERS':
        return { type: 'CONFIRM_BLOCKERS', playerId: 'ai' };
      case 'COMBAT_TRICKS':
        return { type: 'PASS_COMBAT_TRICKS', playerId: 'ai' };
      case 'DECLARE_ATTACKERS':
        return { type: 'CONFIRM_ATTACKERS', playerId: 'ai' };
      default:
        return { type: 'END_TURN', playerId: 'ai' };
    }
  };
