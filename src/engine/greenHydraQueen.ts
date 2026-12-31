import {findCardDef} from './cardRegistry';
import {changeCreatureForm} from './glojoConfirmed';
import {getEffectiveCreatureStats} from './positioning';
import type {GameState, MinionInstance, PlayerId} from './types';
export const HYDRA_QUEEN_DAY='dec13-green-015', HYDRA_QUEEN_NIGHT='dec13-green-016';
export const HYDRA_ROYAL_GUARD='dec13-green-017', ONE_HEADED_HYDRA='dec11-grn-hydra-one-head';
export const isHydraQueenForm=(id:string)=>id===HYDRA_QUEEN_DAY||id===HYDRA_QUEEN_NIGHT;
export const hasHydraName=(name:string,nameEn:string)=>/ไฮดร้?า/.test(name)||/\bhydra\b/i.test(nameEn);
/** Inherent sleep belongs to the night form, not the removable Sleep counter. */
export const creatureSleepStacks=(m:Pick<MinionInstance,'cardId'|'statuses'|'timeDragonAwake'|'timeSleeper'|'grayV2Alarm'>)=>Math.max(m.cardId===HYDRA_QUEEN_NIGHT||m.cardId==='dec13-time-007'&&!m.timeDragonAwake||m.timeSleeper||m.grayV2Alarm?1:0,m.statuses.sleep);
export function syncHydraQueenForms(state:GameState):boolean {
  const next=state.timeOfDay==='NIGHT'?HYDRA_QUEEN_NIGHT:HYDRA_QUEEN_DAY;
  let changed=false;
  for(const player of Object.values(state.players))for(const m of player.board){
    if(!m||m.myrSeal||!isHydraQueenForm(m.cardId)||m.cardId===next||getEffectiveCreatureStats(state,m).health<=0)continue;
    const from=findCardDef(m.cardId),to=findCardDef(next);
    if(from&&to)changed=changeCreatureForm(m,from,to)||changed;
  }
  return changed;
}

/** Resource upgrade is a live aura of the day form, not a permanent match flag. */
export const hasHydraQueenAura=(state:GameState,side:PlayerId)=>state.players[side].board.some(m=>m?.cardId===HYDRA_QUEEN_DAY&&!m.myrSeal&&!m.diveState&&getEffectiveCreatureStats(state,m).health>0);
export const hydraAuraCandidates=(state:GameState,side:PlayerId)=>state.players[side].board.filter((m):m is MinionInstance=>{if(!m||m.diveState||getEffectiveCreatureStats(state,m).health<=0)return false;const d=findCardDef(m.cardId);return !!d&&hasHydraName(d.name,d.nameEn);});


export const HYDRA_EGG='dec11-grn-hydra-egg';
/** The egg consumes its incubation ATK and becomes the printed 1/1 form in the same slot.
 * Preserve instance identity, statuses and action timing; this is neither a death nor a summon.
 */
export function hatchHydraEgg(state:GameState,m:MinionInstance):boolean {
  if(m.cardId!==HYDRA_EGG||m.myrSeal||m.diveState||m.edenStatsLocked||state.players[m.ownerId].board[m.slotIndex]!==m)return false;
  const stats=getEffectiveCreatureStats(state,m);
  if(stats.attack<1||stats.health<=0)return false;
  const next=findCardDef(ONE_HEADED_HYDRA);
  if(!next)return false;
  m.cardId=next.id;
  m.baseAttack=next.attack??1;
  m.attack=Math.max(m.baseAttack,stats.attack);
  m.baseHealth=m.maxHealth=m.health=next.health??1;
  m.tempAttackBonus=0;
  m.tempHealthBonus=0;
  m.createdToken=true;
  m.keywords=m.keywords.filter(k=>k!=='FINAL_TRIGGER');
  return true;
}
export function settleHydraEggs(state:GameState):boolean {
  let changed=false;
  for(const side of Object.values(state.players))for(const m of side.board)
    if(m?.cardId===HYDRA_EGG)changed=hatchHydraEgg(state,m)||changed;
  return changed;
}
