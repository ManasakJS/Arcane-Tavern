import {findCardDef} from './cardRegistry';
import {applyStatus,resolveEffects} from './effects';
import {FROST_ICE_KNIFE,FROST_WATER_KNIFE} from './frostWave';
import {getBoardMinions,getEffectiveCreatureStats,isBoardSlotOpen} from './positioning';
import {nextInt} from './rng';
import {isFrozen} from './types';
import type {GameEvent} from './events';
import type {GameState,PlayerId,PlayerState} from './types';
export type FifteenRend='REND_WATER'|'REND_FROST'|'REND_TWIN';
export const isFifteenRend=(mode:string):mode is FifteenRend=>mode==='REND_WATER'||mode==='REND_FROST'||mode==='REND_TWIN';
export function fifteenGraveCandidates(s:GameState,side:PlayerId,mode:string,source?:string){
  return s.players[side].graveyard.filter(c=>c.instanceId!==source&&(mode==='CORPSE_RECAST'?Boolean(findCardDef(c.cardId)):
    (mode==='REND_WATER'||mode==='REND_TWIN')&&c.cardId===FROST_WATER_KNIFE||
    (mode==='REND_FROST'||mode==='REND_TWIN')&&c.cardId===FROST_ICE_KNIFE));
}
export function hauntedSlots(p:PlayerState,slot:number) {
  // Avoid moving Titan reservations into inconsistent positions, including by swapping one.
  if(p.board[slot]?.keywords.includes('TITAN'))return [];
  return [slot-1,slot+1].filter(i=>isBoardSlotOpen(p,i)&&!p.board[i]?.keywords.includes('TITAN')&&(!p.board[i]||isBoardSlotOpen(p,slot)));
}
export function settleRending(s:GameState,side:PlayerId,cardId:string,source:string,mode:string,count:number,events:GameEvent[]){
  if(mode==='REND_TWIN'&&count!==14)throw Error('Twin Rending Deluge requires exactly fourteen knives');
  const enemy=s.players[side==='player'?'ai':'player'];
  const used=new Set<string>();
  for(let i=0;i<count;i++){
    const targets=getBoardMinions(enemy).filter(m=>!used.has(m.instanceId)&&getEffectiveCreatureStats(s,m).health>0);
    if(!targets.length)break;
    const roll=nextInt(s.rngState,targets.length);s.rngState=roll.nextState;
    const m=targets[roll.value]!;
    const target={kind:'MINION',instanceId:m.instanceId} as const;
    if(mode==='REND_TWIN'){
      const choice=nextInt(s.rngState,2);s.rngState=choice.nextState;
      applyStatus(s,side,target,choice.value===0||isFrozen(m.statuses)?'wet':'freeze',1,events);
    }else{
      if(mode==='REND_FROST')used.add(m.instanceId);
      const last=events.length;
      applyStatus(s,side,target,mode==='REND_WATER'?'wet':'freeze',mode==='REND_WATER'?2:1,events);
      const status=events[last];if(status?.type==='STATUS_APPLIED'){status.sourceCardId=cardId;status.sourceInstanceId=source;}
    }
  }
  if(mode==='REND_TWIN'){
    const card=findCardDef(cardId);
    if(card)resolveEffects(s,side,card,source,undefined,events,0,[
      {type:'ADD_GENERATED_CARD_TO_HAND',cardId:FROST_WATER_KNIFE,count:3},
      {type:'ADD_GENERATED_CARD_TO_HAND',cardId:FROST_ICE_KNIFE,count:3},
    ]);
  }
}
