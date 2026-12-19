import {isUndeadOrDarkness} from './batchNineteen';
import {boneGrave} from './batchSeventeen';
import {fifteenGraveCandidates,isFifteenRend} from './batchFifteen';
import {natureGraveCandidates} from './refreshChoices';
import {citadelFallen} from './citadelOrders';
import {greenGraveCreatures} from './sporeCycle';
import { findCardDef } from './cardRegistry';
import { getBoardMinions } from './positioning';
import type { CardInstance, GameState, PlayerId } from './types';

export const isBatchNineGrave = (mode: string) => mode === 'PANSA_EXILE' || mode === 'ANIMAL_GRAVE' || mode === 'CARRION_RAT' || mode === 'CORPSECRAFT' || mode === 'BONE_BANK' || mode === 'INFECTION_GRAVE' || mode==='CITADEL_TRIBUTE' || mode==='GOLEM' || mode==='NATURE' || mode==='CORPSE_RECAST' || mode==='BONE_ARMOR' || isFifteenRend(mode);
export const isBatchNineHand = (mode: string) => mode === 'BURY_SOUL' || mode === 'BLUE_REPRICE';
export const printedCost = (card: CardInstance) => findCardDef(card.cardId)?.cost ?? 0;
export function batchNineGraveCards(state: GameState, side: PlayerId, mode: string) {
  if(mode==='PANSA_EXILE')return state.players[side].graveyard;
  if(mode==='BONE_ARMOR')return boneGrave(state,side);
  if(isFifteenRend(mode)||mode==='CORPSE_RECAST')return fifteenGraveCandidates(state,side,mode,state.pendingBoardKeepChoice?.sourceInstanceId);
  if(mode==='NATURE')return natureGraveCandidates(state,side).filter(c=>(state.pendingBoardKeepChoice?.eligibleInstanceIds??[]).includes(c.instanceId));
  if(mode==='CITADEL_TRIBUTE')return citadelFallen(state,side);
  if(mode==='INFECTION_GRAVE'||mode==='ANIMAL_GRAVE')return greenGraveCreatures(state,side);
  return state.players[side].graveyard.filter(c => {
    const def = findCardDef(c.cardId);
    if (!def) return false;
    if(mode==='CARRION_RAT')return def.type==='CREATURE'&&!isUndeadOrDarkness(def.id);
    if (mode === 'CORPSECRAFT'||mode==='GOLEM') return true;
    return mode === 'BONE_BANK' && def.type === 'CREATURE' && (/โครงกระดูก/.test(def.name) || /\bskeleton\b/i.test(def.nameEn));
  });
}
export function batchNineHandCards(state: GameState, side: PlayerId, mode: string, exclude?: string) {
  return state.players[side].hand.filter(c => {
    if(c.instanceId === exclude) return false;
    const def=findCardDef(c.cardId);
    if(mode==='BURY_SOUL')return Boolean(def?.soulHarvestThreshold && !c.soulHarvestSpent);
    return mode==='BLUE_REPRICE' && def?.colors.length===1 && def.colors[0]==='BLUE' &&
      (def.manaCost.colored.BLUE ?? 0)>0 && def.manaCost.generic===0;
  });
}
export function healthSwapCandidates(state: GameState) {
  return [...getBoardMinions(state.players.player),...getBoardMinions(state.players.ai)]
    .filter(m=>m.health>0 && findCardDef(m.cardId)?.rarity!=='LEGENDARY');
}
