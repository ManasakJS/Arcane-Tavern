import {findCardDef} from './cardRegistry';
import {getBoardMinions,getEffectiveCreatureStats,isFlankSlot} from './positioning';
import {nextInt} from './rng';
import type {GameState,MinionInstance,PlayerId,StatusKind} from './types';

export const WHITE_DOME_CHARGE_CAP = 60;
export const WHITE_STATUS_CLEANSE = ['bleeding','burn','poison','wet','freeze','weakened','laceration','vulnerable','sleep','bloodMark','spore'] as const satisfies readonly StatusKind[];

export function getWhiteZone(state:GameState,m:MinionInstance,kind:'HEAL'|'DAYLIGHT'|'BOUNDARY'):boolean {
  return state.players[m.ownerId].whiteZones?.some(z=>z.zone===kind && z.slot===m.slotIndex && z.throughTurn>=state.turnNumber)??false;
}
export function awakenWhiteDamageCrest(state:GameState,minion:MinionInstance,damage:number):void {
  if (damage>0 && findCardDef(minion.cardId)?.whiteDamageCrest &&
       getEffectiveCreatureStats(state,minion).health>0) minion.whiteDamageCrestActivated=true;
}

export function preventsWhiteCreatureDamage(state:GameState,minion:MinionInstance):boolean {
  return (state.players[minion.ownerId].coreWhiteWardThroughTurn??-1)>=state.turnNumber || (minion.whiteWard?.throughTurn??-1)>=state.turnNumber || getWhiteZone(state,minion,'BOUNDARY');
}

export function setWhiteZone(state:GameState,side:PlayerId,slot:number,zone:'HEAL'|'DAYLIGHT'|'BOUNDARY',
  caster:PlayerId,cardId:string,throughTurn:number) {
  const p=state.players[side];
  p.whiteZones=[...(p.whiteZones??[]).filter(z=>z.zone!==zone||z.slot!==slot||z.caster!==caster),{zone,slot,caster,cardId,throughTurn}];
}
export function randomWhiteIndex(state:GameState,n:number) {
  if(n<=1) return 0;
  const {value,nextState}=nextInt(state.rngState,n);state.rngState=nextState;
  return value;
}
export function whiteRemielMultiplier(state:GameState,owner:PlayerId,kind:'DAMAGE'|'HEAL'):number {
  return state.players[owner].board.some(m=>m && !m.myrSeal && !m.diveState && m.health>0 && findCardDef(m.cardId)?.whiteRemiel &&
    (kind==='HEAL' ? m.slotIndex===3 : isFlankSlot(m.slotIndex)))?2:1;
}
export function storeWhiteHealing(state:GameState,actual:number) {
  if(actual>0)state.coreWhiteLastHealTurn=state.turnNumber;
  const bank=Math.floor(actual/2);
  if(!bank)return;
  for(const p of Object.values(state.players)) for(const m of getBoardMinions(p)) {
    if(m.health>0 && findCardDef(m.cardId)?.whiteGlassDome)
      m.whiteDomeCharges=Math.min(WHITE_DOME_CHARGE_CAP,(m.whiteDomeCharges??0)+bank);
  }
}
