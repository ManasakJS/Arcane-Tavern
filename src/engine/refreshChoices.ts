import {findCardDef} from './cardRegistry';
import {canAffordManaCost} from './mana';
import {midasPlayableMana} from './midas';
import {nextInt} from './rng';
import type {CardInstance, GameState, PlayerId} from './types';
import {getFreeBoardSlots} from './positioning';

export type RefreshOutcome='DECK_SEVEN'|'DECK_SPLIT'|'SCOUT_MODE'|'SCOUT_RESULT'|'GOLEM'|'NATURE'|'GRAVE_MARK'|'CORPSE_RECAST'|import('./batchFifteen').FifteenRend|'ABYSSAL_STRIKE'|'BONE_ARMOR'|'GRAVE_OFFERING'|'CARRION_RAT'|'HEROIC_DISCOUNT'|'ANIMAL_GRAVE'|'PANSA_MODE'|'PANSA_EXILE'|'APE_BLOW_HAND'|'LEECH_BREED_HAND'|'LEECH_BREED_MODE'|'CORPSE_DOLL_HAND'|'VAMPIRE_SEARCH_DECK'|'SKELETON_SWORD_GRAVE'|'GRAVE_DEAL_ACCEPT'|'SPIRIT_BLIND_ATTACKERS'|'SPIRIT_BLIND_GRAVE'|'MANOR_MARK_THREE'|'MANOR_BUTLER_DECK'|'MANOR_OFFER_VAL'|'MANOR_OFFER_EVA'|'MANOR_CLUMSY_HAND'|'MANOR_CALL_DECK'|'MANOR_CREATE_MAIDS';
export const scoutModes=['scout-low','scout-high'] as const;
const natureIds=new Set([
 'zephyr_hawk','stampede_rhino','ccr-green-023','ccr-green-024','ccr-green-099','ccr-green-101','ccr-green-102',
 'dec13-green-001','dec13-green-002','dec13-green-004','dec13-green-018','dec13-green-019','dec13-green-021',
 'dec13-green-023','dec13-green-024','glo-grn-001','glo-grn-003','glo-grn-004','glo-grn-005','glo-grn-006',
 'glo-grn-007','glo-grn-008','glo-grn-010','glo-grn-011','glo-grn-015','glo-grn-016','glo-grn-018','glo-grn-019',
 'glo-grn-020','glo-grn-002','glo-grn-009','glo-grn-012','glo-grn-013','glo-grn-017','glo-grn-021','glo-grn-022',
 'dec13-green-003','dec13-green-010','dec13-green-011','dec13-green-013','dec13-green-014','dec13-green-025','ex-blue-019','ex-black-001','ex-white-005','ex-red-001','ex-red-010','ex-red-013',
 'red-rework-fire-hawk','red-rework-blazing-serpent','red-rework-fire-turtle','dec11-blue-031','dec11-blue-043','dec11-blue-055',
 'glo-tok-grn-mouse','glo-grn-tok-rabbit','glo-tok-grn-beast','wolf_pup_token',
]);

export function natureGraveCandidates(state:GameState,side:PlayerId) {
  const p=state.players[side];
  if(!getFreeBoardSlots(p).length)return [];
  return p.graveyard.filter(c=>{
    const def=findCardDef(c.cardId);
    return (c.graveyardOriginalOwnerId??side)===side&&natureIds.has(c.cardId)&&def?.type==='CREATURE'&&
      def.rarity!=='LEGENDARY'&&!c.soulHarvestSpent&&canAffordManaCost(midasPlayableMana(p),def.manaCost);
  });
}
export const isDeckOrder=(outcome:string)=>outcome==='DECK_SEVEN'||outcome==='DECK_SPLIT'||outcome==='GRAVE_OFFERING'||outcome==='HEROIC_DISCOUNT';
export function deckOrderCards(cards:CardInstance[], outcome:string) {
  return outcome==='DECK_SPLIT'?cards.filter(c=>orderKind(c)!==undefined):cards;
}
export function orderKind(c:CardInstance) {
  const type=findCardDef(c.cardId)?.type;
  return type==='CREATURE'?'CREATURE':type==='INSTANT'||type==='SORCERY'?'SPELL':undefined;
}
export function scoutCards(state:GameState,side:PlayerId,mode:'RANDOM'|'LOW'|'HIGH') {
  const remaining=state.players[side==='player'?'ai':'player'].hand.slice();
  const results:CardInstance[]=[];
  const cost=(c:CardInstance)=>findCardDef(c.cardId)?.cost??0;
  while(results.length<(mode==='RANDOM'?1:2)&&remaining.length) {
    const eligible=mode==='RANDOM'?remaining:remaining.filter(c=>cost(c)===(mode==='LOW'?
      Math.min(...remaining.map(cost)):Math.max(...remaining.map(cost))));
    const roll=nextInt(state.rngState,eligible.length);state.rngState=roll.nextState;
    const selected=eligible[roll.value]!;
    remaining.splice(remaining.indexOf(selected),1);
    results.push({cardId:selected.cardId,instanceId:'scout-reveal-'+results.length});
  }
  return results;
}
