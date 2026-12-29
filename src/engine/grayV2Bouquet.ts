import {findCardDef} from './cardRegistry';
import {allocEventId,buffCreature,emitClockUpdated,exileCreature} from './effects';
import type {GameEvent} from './events';
import {getBoardMinions} from './positioning';
import {nextInt,nextRandom} from './rng';
import {recordPermanentExile} from './grayTimeline';
import type {GameState,PlayerId} from './types';
import {getOpponentId} from './validation';

export const GRAY_V2_BOUQUET='gray-v2-141';
const BRIDE='dec12-gray-058';
type Zone='hand'|'board'|'grave';
type Candidate={zone:Zone;instanceId:string};
type Counts=Record<Zone,number>;

function eligible(cardId:string):boolean {
 const def=findCardDef(cardId);
 return !!def&&def.rarity!=='LEGENDARY';
}
function candidates(s:GameState,side:PlayerId):Candidate[]{
 const p=s.players[side];
 return [
  ...p.hand.filter(c=>eligible(c.cardId)).map(c=>({zone:'hand' as const,instanceId:c.instanceId})),
  ...getBoardMinions(p).filter(m=>m.health>0&&m.diveState?.level!=='ABYSSAL'&&eligible(m.cardId)).map(m=>({zone:'board' as const,instanceId:m.instanceId})),
  ...p.graveyard.filter(c=>eligible(c.cardId)).map(c=>({zone:'grave' as const,instanceId:c.instanceId})),
 ];
}
function roll(s:GameState,round:number,guaranteed:number):boolean {
 if(round<guaranteed)return true;
 const r=nextRandom(s.rngState);s.rngState=r.nextState;
 return r.value<Math.pow(.5,round-guaranteed+1);
}
function pick(s:GameState,pool:Candidate[]):Candidate|undefined{
 if(!pool.length)return;
 const r=nextInt(s.rngState,pool.length);s.rngState=r.nextState;
 return pool[r.value];
}
/** Only pending temporary hand cards count toward this exact Altar's lifetime. */
function syncBouquetAltars(s:GameState):void{
 const jobs=Object.values(s.players).flatMap(p=>p.grayV2BouquetHeld??[]);
 for(const p of Object.values(s.players))for(const a of p.altars??[])
  if(a?.cardId===GRAY_V2_BOUQUET)a.remaining=jobs.filter(j=>j.sourceId===a.instanceId).length;
}
function exileOne(s:GameState,side:PlayerId,source:string,candidate:Candidate,events:GameEvent[]):boolean{
 const p=s.players[side];
 if(candidate.zone==='hand'){
  const i=p.hand.findIndex(c=>c.instanceId===candidate.instanceId);if(i<0)return false;
  const card=p.hand.splice(i,1)[0]!;
  (p.grayV2BouquetHeld??=[]).push({card,sourceId:source,remainingOwnerStarts:3,lastCountedTurn:s.turnNumber});
  // Rotate opaque opponent hand handles; neither the held identity nor the index is exposed.
  p.hiddenZoneEpoch=(p.hiddenZoneEpoch??0)+1;
  return true;
 }
 if(candidate.zone==='grave'){
  const i=p.graveyard.findIndex(c=>c.instanceId===candidate.instanceId);if(i<0)return false;
  const card=p.graveyard.splice(i,1)[0]!;
  recordPermanentExile(s,side,card);
  events.push({id:allocEventId(s),type:'GRAVEYARD_UPDATED',playerId:side,count:p.graveyard.length,removedCardIds:[card.cardId]});
  return true;
 }
 if(!getBoardMinions(p).some(m=>m.instanceId===candidate.instanceId))return false;
 exileCreature(s,candidate.instanceId,events);
 if(getBoardMinions(p).some(m=>m.instanceId===candidate.instanceId))return false;
 s.clock.remainingMs[side]+=30_000;
 emitClockUpdated(s,events);
 return true;
}
/** A shared round gate requires a target on both sides, even after one side has failed.
 * After that gate each active side's probability and one uniform target are independent. */
export function resolveGrayV2Bouquet(s:GameState,owner:PlayerId,source:string,events:GameEvent[]):void{
 const enemy=getOpponentId(owner),sides=[owner,enemy];
 const guaranteed:Record<PlayerId,number>={player:0,ai:0};
 guaranteed[owner]=getBoardMinions(s.players[owner]).some(m=>m.cardId===BRIDE&&m.health>0&&m.diveState?.level!=='ABYSSAL')?2:3;
 guaranteed[enemy]=4;
 const running:Record<PlayerId,boolean>={player:true,ai:true};
 const counts:Record<PlayerId,Counts>={player:{hand:0,board:0,grave:0},ai:{hand:0,board:0,grave:0}};
 for(let round=0; s.phase==='PLAYING'&&(running[owner]||running[enemy]);round++){
  if(sides.some(side=>!candidates(s,side).length))break;
  const successful=sides.filter(side=>{
   if(!running[side])return false;
   const hit=roll(s,round,guaranteed[side]);
   if(!hit)running[side]=false;
   return hit;
  });
  let removed=0;
  for(const side of successful){
   // A previous side's clock/exile trigger can change state; choose only a still-present target.
   if(s.phase!=='PLAYING')break;
   const chosen=pick(s,candidates(s,side));
   if(chosen&&exileOne(s,side,source,chosen,events)){counts[side][chosen.zone]++;removed++;}
  }
  if(removed)for(const m of getBoardMinions(s.players[owner]))
   if(m.cardId===BRIDE&&m.health>0)buffCreature(s,m,removed,removed,false,undefined,events);
  // A defensive stop prevents any repeat if eligibility vanished mid-round.
  if(!removed&&successful.length)break;
 }
 syncBouquetAltars(s);
 for(const side of sides)events.push({id:allocEventId(s),type:'GRAY_V2_BOUQUET_RESOLVED',playerId:side,sourceInstanceId:source,
   handRemoved:counts[side].hand,boardRemoved:counts[side].board,graveRemoved:counts[side].grave});
}
/** Restore the very same physical card on the third later start of that card owner's turn.
 * This is a temporary displacement, not a draw/exile action; only the hand-arrival event is emitted. */
export function advanceGrayV2Bouquet(s:GameState,owner:PlayerId,events:GameEvent[]):void{
 const p=s.players[owner],jobs=p.grayV2BouquetHeld;
 if(!jobs?.length)return;
 for(const job of jobs)if(job.lastCountedTurn<s.turnNumber){
  job.lastCountedTurn=s.turnNumber;
  job.remainingOwnerStarts--;
 }
 const ready=jobs.filter(j=>j.remainingOwnerStarts<=0);
 p.grayV2BouquetHeld=jobs.filter(j=>j.remainingOwnerStarts>0);
 if(!p.grayV2BouquetHeld.length)delete p.grayV2BouquetHeld;
 if(ready.length){
  p.hiddenZoneEpoch=(p.hiddenZoneEpoch??0)+1;
  for(const {card} of ready){
   p.hand.push(card);
   events.push({id:allocEventId(s),type:'CARD_DRAWN',playerId:owner,instanceId:card.instanceId,cardId:card.cardId,handCount:p.hand.length,deckRemaining:p.deck.length});
  }
 }
 syncBouquetAltars(s);
}
