import {findCardDef} from './cardRegistry';
import {getBoardMinions,getFreeBoardSlots} from './positioning';
import type {GameState,PlayerId} from './types';

export const CITADEL_SLOT_PREFIX='citadel-seal-';
export const CITADEL_SOLDIER='glo-tok-yel-soldier';
export const HEAVY_SHIELD='ccr-yellow-010';
export function citadelSealSlots(state:GameState,owner:PlayerId) {
  return getFreeBoardSlots(state.players[owner==='player'?'ai':'player']);
}
export function citadelFallen(state:GameState,owner:PlayerId) {
  return state.players[owner].graveyard.filter(c=>(c.graveyardOriginalOwnerId??owner)===owner&&findCardDef(c.cardId)?.type==='CREATURE');
}
export function citadelReserves(state:GameState,owner:PlayerId) {
  return getBoardMinions(state.players[owner]).filter(m=>m.tapped && !m.soulHarvestSpent);
}
