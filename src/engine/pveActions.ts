import { grayV2ActingSeat,isGrayV2AutoTurn } from './grayV2Timeline';
import { mirror,unmirror } from './botPerspective';
import { computeNextAiAction } from './ai';
import type { BotReplayProfile } from './botReplayProfile';
import type { AiDifficulty } from './types';
import { chooseEndTurnDiscards } from './endTurnHandLimit';
import { createEmptyManaPool, findCardDef, withInstanceManaCost, MANA_COLOR_ORDER,
  getEffectiveXCost, getMinimumX, dispatchAction, resolveMandatoryChoiceOnTimeout, type GameState, type GameAction, type PlayerId, type ManaColor } from './index';

export type PveMove = GameAction | 'bot' | 'timeout-choice' | 'timeout-end';
export interface PveTicket { runId: string; seed: number; colors: ManaColor[] }

export function isAiPriority(state: GameState): boolean {
  if(state.phase!=='PLAYING')return false;
  const seat=grayV2ActingSeat(state);
  return seat==='ai'||isGrayV2AutoTurn(state,seat);
}

/** Run the very same AI policy from the selected seat's own perspective. */
export function computeAutoSeatAction(state:GameState,seat:PlayerId,difficulty?:AiDifficulty,profile?:BotReplayProfile):GameAction|null {
  if(state.phase!=='PLAYING'||grayV2ActingSeat(state)!==seat)return null;
  const view=seat==='player'?mirror(state):state;
  const action=computeNextAiAction(view,difficulty,seat==='ai'?profile:undefined);
  return action&&seat==='player'?unmirror(action):action;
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

const buildAiFallbackForPerspective = (state: GameState): GameAction => {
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

/** Safe fallback for either automated seat, with legal choice/turn actions. */
export function buildSafeAiFallback(state:GameState,seat:PlayerId=grayV2ActingSeat(state)):GameAction{
  const view=seat==='player'?mirror(state):state;
  const p=view.pendingBoardKeepChoice;
  if(p?.playerId==='ai'&&p.outcome==='GRAY_V2_TIMELINE_SETUP'){
    const action:GameAction={type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:(p.eligibleInstanceIds??[]).slice(0,1)};
    return seat==='player'?unmirror(action):action;
  }
  const action=buildAiFallbackForPerspective(view);
  return seat==='player'?unmirror(action):action;
}

/** Single authoritative recovery path for local bot games, PvE replay and online bots.
 * A rejected decision must not try to end a turn while a modal owns priority.
 * A failed policy never bypasses the reducer or modifies mana/HP directly.
 */
export function dispatchAutomatedDecision(state:GameState,action:GameAction|null){
  if(action){
    try{
      const result=dispatchAction(state,action);
      if(result.state!==state||result.events.length)return result;
    }catch{ /* recover a legal turn or the mandatory choice below */ }
  }
  if(state.pendingBoardKeepChoice||state.pendingDrawHandChoice){
    return resolveMandatoryChoiceOnTimeout(state);
  }
  return dispatchAction(state,buildSafeAiFallback(state));
}
