import {EDEN_BURNT} from './whiteEden';
import {findCardDef} from './cardRegistry';
import {getTotalAvailableMana, withInstanceManaCost} from './mana';
import { END_TURN_HAND_LIMIT, type GameState, type PlayerId } from './types';

export function getEndTurnHandLimit(state: GameState, owner: PlayerId): number {
  const p=state.players[owner];const base=p.field?.cardId==='gbr-v2-blue-162'?24:END_TURN_HAND_LIMIT;
  const menus=p.altars?.some(a=>a?.cardId==='tofu-campaign-027')?Math.min(10,p.hand.filter(c=>findCardDef(c.cardId)?.name.includes('เมนู')).length):0;
  return base+menus;
}

export function endTurnDiscardCount(state: GameState, owner: PlayerId): number {
  return Math.min(endTurnDiscardCandidates(state,owner).length,Math.max(0, state.players[owner].hand.length - getEndTurnHandLimit(state,owner)));
}

export const endTurnDiscardCandidates=(state:GameState,owner:PlayerId)=>state.players[owner].hand.filter(card=>card.cardId!==EDEN_BURNT&&card.cardId!=='tofu-campaign-016');

export function validEndTurnDiscardChoice(
  state: GameState,
  owner: PlayerId,
  selected: unknown,
): selected is string[] {
  const pending = state.pendingDrawHandChoice;
  if (pending?.playerId !== owner || pending.destination !== 'END_TURN_DISCARD' ||
      state.activePlayer !== owner || state.phase !== 'PLAYING' || !Array.isArray(selected) ||
      selected.length !== endTurnDiscardCount(state, owner) || new Set(selected).size !== selected.length) {
    return false;
  }
  const eligible = new Set(endTurnDiscardCandidates(state,owner).map(card => card.instanceId));
  return selected.every(id => typeof id === 'string' && eligible.has(id));
}

/** Only the owner's visible hand/deck colors and mana are used. Also a deterministic timeout fallback. */
export function chooseEndTurnDiscards(state: GameState, owner: PlayerId): string[] {
  const player = state.players[owner];
  const reserve = getTotalAvailableMana(player) + 2;
  const counts = new Map<string, number>();
  for (const card of player.hand) counts.set(card.cardId, (counts.get(card.cardId) ?? 0) + 1);
  const candidates = endTurnDiscardCandidates(state,owner).map((card, order) => {
    const def = findCardDef(card.cardId);
    const cost = def ? withInstanceManaCost(def, card, state, owner).cost : 99;
    const score = Math.max(0, cost - reserve) * 1.2 +
      (card.borrowedEmberExpiresAtMs !== undefined || card.forgeDrillExpiresAtMs !== undefined || card.expiresAtTurn !== undefined ? 3 : 0) -
      (def?.rarity === 'LEGENDARY' ? 5 : 0) -
      (def?.type === 'CREATURE' && cost <= reserve ? 2 : 0);
    return {card, order, score};
  });
  const discard: string[] = [];
  for (let i = endTurnDiscardCount(state, owner); i > 0 && candidates.length > 0; i--) {
    const rank = (e: typeof candidates[number]) => e.score + Math.max(0, (counts.get(e.card.cardId) ?? 1) - 1) * 2;
    candidates.sort((a,b) => rank(b) - rank(a) || a.order - b.order);
    const taken = candidates.shift()!.card;
    discard.push(taken.instanceId);
    counts.set(taken.cardId, (counts.get(taken.cardId) ?? 1) - 1);
  }
  return discard;
}
