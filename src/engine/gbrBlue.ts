import {getCardDef,findCardDef} from './cardRegistry';
import {applyDamage,applyStatus,allocInstanceId,chooseFreeBoardSlot,placeMinionInSlot,resolveDeaths,findMinionOnBoard,exileCreature,allocEventId} from './effects';
import {getBoardMinions,getEffectiveCreatureStats} from './positioning';
import {nextInt} from './rng';
import {getOpponentId} from './validation';
import {isFrozen,type GameState,type PlayerId,type CardDefinition,type TargetRef,type MinionInstance} from './types';
import type {GameEvent} from './events';
import {castFrostKnives,FROST_WATER_KNIFE,FROST_ICE_KNIFE} from './frostWave';
import {GBR_TOWER,GBR_XINGLING,GBR_SWORD,GBR_SCHOOL,xinglingModeBit,xinglingModesUsed,XINGLING_MODE_COUNT,XINGLING_COMBO_IDS,XINGLING_DISCIPLE_IDS,XINGLING_MANUAL_ID,XINGLING_CATACLYSM_ID} from './gbrBlueIds';
export {GBR_TOWER,GBR_XINGLING,GBR_SWORD,GBR_SCHOOL} from './gbrBlueIds';
export type GbrBlueMode='FREEZE_WET'|'TOWER_STORE'|'GROUND_ENEMY'|'ICE_VOLLEY'|'WATER_VOLLEY'|'MIX_VOLLEY'|'FREEZE_FIELD'|'CATACLYSM'|'SCHOOL';
const roll=(s:GameState,n:number)=>{const r=nextInt(s.rngState,n);s.rngState=r.nextState;return r.value;};
const ref=(m:MinionInstance):TargetRef=>({kind:'MINION',instanceId:m.instanceId});
const livingEnemies=(s:GameState,side:PlayerId)=>getBoardMinions(s.players[getOpponentId(side)]).filter(m=>!m.diveState&&getEffectiveCreatureStats(s,m).health>0);
const grant=(s:GameState,side:PlayerId,id:string,n:number)=>{for(let i=0;i<n;i++)s.players[side].hand.push({cardId:id,instanceId:allocInstanceId(s),...(!getCardDef(id).collectible&&{createdToken:true as const})});};
export function applyGbrFreezeField(s:GameState,m:MinionInstance,events?:GameEvent[],side?:PlayerId,source?:string){
 const until=s.gbrBlueFreezeFieldThroughTurn;
 if(until===undefined||until<s.turnNumber||m.cardId===GBR_XINGLING||m.diveState?.level==='ABYSSAL')return;
 const newlyFrozen=!isFrozen(m.statuses);
 m.statuses.prisonFreezeThroughTurn=Math.max(m.statuses.prisonFreezeThroughTurn??0,until);
 if(newlyFrozen||(side&&source))s.creatureFreezeApplications=(s.creatureFreezeApplications??0)+1;
 if(events&&side&&source)events.push({id:allocEventId(s),type:'STATUS_APPLIED',sourcePlayerId:side,target:ref(m),status:'freeze',amount:1,totalStacks:Math.max(1,m.statuses.freeze),sourceCardId:'dec11-blue-042',sourceInstanceId:source});
}
export function resolveGbrBlue(s:GameState,side:PlayerId,card:CardDefinition,source:string,events:GameEvent[],mode:GbrBlueMode,x:number){
 const p=s.players[side],enemy=s.players[getOpponentId(side)];
 if(mode==='TOWER_STORE'){
  const field=p.field;if(field?.cardId===GBR_TOWER&&field.instanceId===source)field.gbrBlueReserve=Math.min(10,(field.gbrBlueReserve??0)+x);return;
 }
 if(mode==='GROUND_ENEMY'){
  for(const m of getBoardMinions(enemy))m.timedKeywords=[...(m.timedKeywords??[]),{throughTurn:s.turnNumber+1,keyword:'FLYING',operation:'REMOVE'}];
  return;
 }
 if(mode==='FREEZE_WET'){
  const candidates=livingEnemies(s,side).filter(m=>m.statuses.wet>=2);
  if(candidates.length)applyStatus(s,side,ref(candidates[roll(s,candidates.length)]!),'freeze',1,events);
  return;
 }
 if(mode==='FREEZE_FIELD'){
  s.gbrBlueFreezeFieldThroughTurn=Math.max(s.gbrBlueFreezeFieldThroughTurn??0,s.turnNumber+4);
  for(const m of [...getBoardMinions(p),...getBoardMinions(enemy)])applyGbrFreezeField(s,m,events,side,source);
  return;
 }
 if(mode==='CATACLYSM'){
  for(let i=0;i<14;i++){
   const status=roll(s,2)===0?'wet':'freeze';
   const targets:TargetRef[]=[{kind:'HERO',playerId:side},{kind:'HERO',playerId:getOpponentId(side)}];
   // Integer weights avoid floating-point and remain deterministic across clients:
   // heroes/ordinary minions weight 2; minions with printed Blue mana weight 1.
   targets.push(...targets.slice());
   for(const m of [...getBoardMinions(p),...getBoardMinions(enemy)].filter(m=>m.diveState?.level!=='ABYSSAL'&&getEffectiveCreatureStats(s,m).health>0)){
    targets.push(ref(m));if(!(findCardDef(m.cardId)?.manaCost.colored.BLUE??0))targets.push(ref(m));
   }
   const target=targets[roll(s,targets.length)]!;
   // Record the actual selected target before applying the existing rule. Immune targets
   // still receive a sword animation, but no fabricated STATUS_APPLIED event.
   const marker:Extract<GameEvent,{type:'FROSTWATER_SWORD_STRUCK'}>={id:allocEventId(s),type:'FROSTWATER_SWORD_STRUCK',playerId:side,cardId:card.id,instanceId:source,index:i,target,status};
   events.push(marker);
   const first=events.length;
   applyStatus(s,side,target,status,status==='wet'?2:1,events,undefined,undefined,undefined,undefined,50);
   const applied=events.slice(first).find(e=>e.type==='STATUS_APPLIED'&&e.status===status);
   if(applied)marker.statusEventId=applied.id;
  }return;
 }
 if(mode==='SCHOOL'){
  const field=p.field;if(field?.cardId!==GBR_SCHOOL||field.instanceId!==source)return;
  const n=field.activatedUseCount??0;grant(s,side,'dec11-blue-046',Math.min(15,4+n));grant(s,side,'dec13-frost-021',Math.min(8,2+n));field.activatedUseCount=n+1;return;
 }
 for(let i=0;i<(mode==='MIX_VOLLEY'?12:6);i++){
  const choices=livingEnemies(s,side);if(!choices.length)break;
  const m=choices[roll(s,choices.length)]!;
  const status=mode==='ICE_VOLLEY'?'freeze':mode==='WATER_VOLLEY'?'wet':roll(s,2)===0?'wet':'freeze';
  if(status==='freeze'&&isFrozen(m.statuses)){
   applyDamage(s,side,source,card.id,ref(m),1,events);resolveDeaths(s,events);
  }else applyStatus(s,side,ref(m),status,1,events);
 }
 if(mode==='MIX_VOLLEY'&&card.id==='gbr-v2-blue-102'){
  const water=p.hand.filter(c=>c.cardId===FROST_WATER_KNIFE);
  const ice=p.hand.filter(c=>c.cardId===FROST_ICE_KNIFE);
  if(water.length&&ice.length)castFrostKnives(s,side,[...water.slice(0,3),...ice.slice(0,3)],events,2);
 }
}
export function availableXinglingModes<T extends {id:string}>(m:MinionInstance|undefined,options:readonly T[]):T[]{
 return !m?[]:options.filter(o=>xinglingModeBit(o.id)>0&&!((m.gbrXinglingMask??0)&xinglingModeBit(o.id)));
}
export function resolveXingling(s:GameState,side:PlayerId,mode:string,source:string,events:GameEvent[]){
 const m=findMinionOnBoard(s,source)?.minion,p=s.players[side];
 const bit=xinglingModeBit(mode);
 if(!m||m.cardId!==GBR_XINGLING||m.ownerId!==side||!bit||m.gbrXinglingUsedTurn===s.turnNumber||((m.gbrXinglingMask??0)&bit))throw Error('Invalid Xingling option');
 m.gbrXinglingMask=(m.gbrXinglingMask??0)|bit;
 m.gbrXinglingUsedTurn=s.turnNumber;
 if(mode==='gbr-xingling-combo'){
  for(const rarity of ['RARE','EPIC'] as const){
   const ids=XINGLING_COMBO_IDS.filter(id=>findCardDef(id)?.rarity===rarity);
   for(let i=0;i<2&&ids.length;i++)grant(s,side,ids[roll(s,ids.length)]!,1);
  }
 }else if(mode==='gbr-xingling-summon'){
  for(let i=0;i<10;i++){
   const slot=chooseFreeBoardSlot(p);
   if(slot===undefined||slot===-1)grant(s,side,GBR_SWORD,1);
   else placeMinionInSlot(s,side,getCardDef(GBR_SWORD),allocInstanceId(s),slot,{isToken:true},events);
  }
 }else if(mode==='gbr-xingling-manual')grant(s,side,XINGLING_MANUAL_ID,2);
 else if(mode==='gbr-xingling-disciples'){
  for(const id of XINGLING_DISCIPLE_IDS){
   const slot=chooseFreeBoardSlot(p);
   if(slot===undefined||slot===-1)break;
   // These existing disciples have no ETB. Summon only into legal free slots.
   placeMinionInSlot(s,side,getCardDef(id),allocInstanceId(s),slot,{isToken:true},events);
  }
 }else if(mode==='gbr-xingling-cataclysm')grant(s,side,XINGLING_CATACLYSM_ID,1);
 if(xinglingModesUsed(m.gbrXinglingMask)===XINGLING_MODE_COUNT)exileCreature(s,m.instanceId,events);
}
export function blueReserve(s:GameState,side:PlayerId,card:CardDefinition){
 const field=s.players[side].field;
 return s.activePlayer!==side&&card.type==='INSTANT'&&field?.cardId===GBR_TOWER?field.gbrBlueReserve??0:0;
}
