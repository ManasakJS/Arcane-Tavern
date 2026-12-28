import {applyGbrFreezeField} from './gbrBlue';
import {DEEP_HORROR,floorIndex,offerAbyssalStrike} from './batchSeventeen';
import {findCardDef,getCardDef,getRandomCollectibleCards} from './cardRegistry';
import {allocEventId,allocInstanceId,addCardToGraveyard,applyDamage,applyStatus,buffCreature,drawCards,findMinionOnBoard,gainResource,resolveDeaths,resolveEffects,setCreatureTapped,spendPlayerMana} from './effects';
import {MANA_COLOR_ORDER,withInstanceManaCost} from './mana';
import {getBoardMinions,getEffectiveCreatureStats,isBoardSlotAvailable,isCenterSlot,isFlankSlot} from './positioning';
import {consumeBleeding,getBurnStacks,setBurnStacks} from './status';
import {nextInt} from './rng';
import {hasKeyword,canPlayCard} from './validation';
import {isFrozen,type CardInstance,type CardRarity,type GameState,type MinionInstance,type PlayerId} from './types';
import type {GameEvent} from './events';

export type DiveLevel='DEEP'|'ABYSSAL';
export interface DiveState {level:DiveLevel; chestId?:string; dueAfter?:number; credit?:number; target?:string; pressure?:number}
export interface SalvageChest {id:string;ownerId:PlayerId;slotIndex:number;remaining:number;initial:number;source?:CardInstance}
const ids={manorLake:'manor-v2-031',wreck:'ccr-blue-036',crate:'ccr-blue-085',orb:'ccr-blue-089',bottle:'ccr-blue-094',cargo:'ccr-blue-126',chart:'ccr-blue-136',ray:'ccr-blue-023',eel:'ccr-blue-026',octopus:'ccr-blue-074',diver:'ccr-blue-114',ship:'ccr-blue-113'};
const other=(side:PlayerId)=>side==='player'?'ai':'player';
const main=(s:GameState,side:PlayerId)=>s.phase==='PLAYING'&&s.activePlayer===side&&(s.turnStep==='MAIN_1'||s.turnStep==='MAIN_2')&&!s.pendingBoardKeepChoice&&!s.pendingDrawHandChoice;
const die=(s:GameState,n:number)=>{const r=nextInt(s.rngState,n);s.rngState=r.nextState;return r.value;};
const ref=(m:MinionInstance)=>({kind:'MINION' as const,instanceId:m.instanceId});
const canTap=(s:GameState,m:MinionInstance)=>!m.tapped&&!m.diveState&&!isFrozen(m.statuses)&&!m.statuses.sleep&&(!m.summoningSickness||hasKeyword(m,'HASTE',s))&&!hasKeyword(m,'UNTAPPABLE',s)&&getEffectiveCreatureStats(s,m).health>0;
export function chestOptions(s:GameState,side:PlayerId,id:string){
 const center=id!==ids.bottle;
 const targets=id===ids.wreck?[3]:id===ids.manorLake?[5]:id===ids.cargo||id===ids.chart?[5,10]:[ids.crate,ids.orb,ids.bottle].includes(id)?[6]:[];
 const slots=s.players[side].board.flatMap((_,i)=>(center?isCenterSlot(i):isFlankSlot(i))&&isBoardSlotAvailable(s.players[side],i)?[i]:[]);
 return slots.flatMap(slot=>targets.map(amount=>({amount,slot})));
}
export function hasCargoShip(s:GameState,side:PlayerId){
 if(s.players[side].gbrCargoReturned)return false;
 return getBoardMinions(s.players[side]).some(m=>m.cardId===ids.ship&&!m.myrSeal&&!m.diveState&&getEffectiveCreatureStats(s,m).health>0);
}
export function salvageCandidates(s:GameState,side:PlayerId,chest:SalvageChest){
 if(!main(s,side)||s.players[side].salvageUsedTurn===s.turnNumber)return [];
 const slots=side===chest.ownerId?[chest.slotIndex-1,chest.slotIndex+1]:[chest.slotIndex];
 return slots.flatMap(i=>{const m=s.players[side].board[i];return m&&canTap(s,m)?[m]:[];});
}
export const divingTargets=(s:GameState,side:PlayerId)=>getBoardMinions(s.players[other(side)]).filter(m=>!m.diveState&&getEffectiveCreatureStats(s,m).health>0);
export function canSetDive(s:GameState,side:PlayerId,m:MinionInstance,level?:DiveLevel){
 if(!main(s,side)||m.ownerId!==side||m.lastDiveChoiceTurn===s.turnNumber)return false;
 if(!level)return Boolean(m.diveState&&m.diveState.dueAfter===undefined);
 return canTap(s,m)&&Boolean(findCardDef(m.cardId)?.diveOptions?.includes(level))&&(m.cardId!==ids.octopus||divingTargets(s,side).length>0);
}
function gainCards(s:GameState,side:PlayerId,count:number,filter:(c:ReturnType<typeof getCardDef>)=>boolean){
 const pool=getRandomCollectibleCards().filter(filter);
 for(let i=0;i<count&&pool.length;i++){
  const c=pool[die(s,pool.length)]!;
  s.players[side].hand.push({cardId:c.id,instanceId:allocInstanceId(s)});
 }
}
const monoBlue=(c:ReturnType<typeof getCardDef>)=>c.colors.length===1&&c.colors[0]==='BLUE'&&(c.manaCost.colored.BLUE??0)>0&&!c.manaCost.generic;
function randomColor(s:GameState,side:PlayerId,count:number,amount:number,id:string,events:GameEvent[],excludeBlue=false){
 const colors=MANA_COLOR_ORDER.filter(c=>!(excludeBlue&&c==='BLUE'));
 for(let i=0;i<count&&colors.length;i++){
  const [c]=colors.splice(die(s,colors.length),1);gainResource(s,side,c!,amount,id,events);
 }
}
export function settleSalvageNow(s:GameState,side:PlayerId,id:string,source:string,events:GameEvent[]){
 if(id===ids.manorLake)resolveEffects(s,side,getCardDef(id),source,undefined,events,0,[{type:'SCHEDULE_TURN_EFFECTS',turns:1,onceOn:'NEXT_OWNER_TURN',effects:[{type:'GAIN_COLOR_MANA',amount:2,color:'BLACK',temporaryUntilTurnEnd:true}]}]);
 if(id===ids.wreck)drawCards(s,side,1,events,'BOTTOM');
 if(id===ids.chart)gainCards(s,side,1,c=>monoBlue(c)&&c.rarity==='COMMON');
 if(id===ids.crate)gainResource(s,side,'BLUE',3,id,events);
 if(id===ids.orb)resolveEffects(s,side,getCardDef(id),source,undefined,events,0,[{type:'SCHEDULE_TURN_EFFECTS',turns:1,onceOn:'NEXT_OWNER_TURN',effects:[{type:'GAIN_COLOR_MANA',amount:3,color:'BLUE',temporaryUntilTurnEnd:true}]}]);
 if(id===ids.bottle)drawCards(s,side,1,events);
 if(id===ids.cargo)randomColor(s,side,1,3,id,events);
}
export function castSalvage(s:GameState,side:PlayerId,instanceId:string,slot:number,amount:number,events:GameEvent[]){
 const p=s.players[side],card=p.hand.find(c=>c.instanceId===instanceId),def=card&&findCardDef(card.cardId);
 if(!card||!def?.salvageSpell||!main(s,side))throw new Error('Not a Salvage card in your Main Phase');
 const returning=amount===0&&slot===-1&&card.cardId===ids.cargo&&hasCargoShip(s,side)&&!p.gbrCargoReturned;
 if(!returning&&(!canPlayCard(s,side,instanceId).valid||!chestOptions(s,side,card.cardId).some(c=>c.amount===amount&&c.slot===slot)))throw new Error('Choose an available Salvage slot and mode');
 if(!returning)spendPlayerMana(s,side,withInstanceManaCost(def,card,s,side).manaCost,0,events,instanceId);
 p.hand=p.hand.filter(c=>c.instanceId!==instanceId);
 p.hiddenZoneEpoch=(p.hiddenZoneEpoch??0)+1;
 s.stats.cardsPlayed[side]+=1;
 if(returning){
  p.gbrCargoReturned=true;
  events.push({id:allocEventId(s),type:'SPELL_CAST',playerId:side,instanceId,cardId:def.id});
  for(const c of MANA_COLOR_ORDER)gainResource(s,side,c,2,def.id,events);
  addCardToGraveyard(s,side,card,events,def.collectible);
 }else{
  p.salvageSlots=[...(p.salvageSlots??[]),slot];
  (s.salvageChests??=[]).push({id:allocInstanceId(s),ownerId:side,slotIndex:slot,remaining:amount,initial:amount,source:card});
 }
}
function reduceChest(s:GameState,id:string,side:PlayerId,amount:number,events:GameEvent[]){
 const c=s.salvageChests?.find(chest=>chest.id===id);
 if(!c?.source||amount<=0)return;
 c.remaining=Math.max(0,c.remaining-amount);
 if(c.remaining)return;
 s.salvageChests=s.salvageChests!.filter(chest=>chest.id!==id);
 const owner=s.players[c.ownerId];
 owner.salvageSlots=owner.salvageSlots?.filter(i=>i!==c.slotIndex);
 const source=c.source;
 events.push({id:allocEventId(s),type:'SPELL_CAST',playerId:side,instanceId:source.instanceId,cardId:source.cardId});
 addCardToGraveyard(s,c.ownerId,source,events,true);
 const k=source.cardId;
 if(k===ids.manorLake)resolveEffects(s,side,getCardDef(k),source.instanceId,undefined,events,0,[{type:'MODIFY_COLOR_MAX_MANA',color:'BLACK',amount:2},{type:'ADD_GENERATED_CARD_TO_HAND',cardId:'manor-v2-068',count:1}]);
 if(k===ids.wreck)gainResource(s,side,'BLUE',4,k,events);
 if(k===ids.crate)randomColor(s,side,1,6,k,events);
 if(k===ids.orb)resolveEffects(s,side,getCardDef(k),source.instanceId,undefined,events,0,[{type:'MODIFY_COLOR_MAX_MANA',color:'BLUE',amount:6}]);
 if(k===ids.bottle){
  drawCards(s,side,2,events);
  for(const next of [...s.salvageChests].filter(chest=>chest.ownerId===side))reduceChest(s,next.id,side,1,events);
 }
 if(k===ids.cargo)randomColor(s,side,c.initial===5?2:3,3,k,events);
 if(k===ids.chart){
  const rarities:CardRarity[]=c.initial===5?['COMMON','RARE']:['COMMON','RARE','EPIC'];
  for(const r of rarities)gainCards(s,side,c.initial===5?1:2,d=>monoBlue(d)&&d.rarity===r);
  if(c.initial===10&&die(s,2)===0) applyDamage(s,side,source.instanceId,k,{kind:'HERO',playerId:side},6,events,{piercing:true});
 }
}
export function enterDive(s:GameState,m:MinionInstance,dive:DiveState,events:GameEvent[],paidTap=false){
 if(m.diveState)return false;
 if(m.statuses.burn>0){
  const prior=getBurnStacks(m.statuses,other(m.ownerId)),locked=prior.filter(stack=>stack.gbrSolarLock);
  const cleared=prior.length-locked.length;
  setBurnStacks(m.statuses,locked,m.ownerId);
  if(cleared>0)events.push({id:allocEventId(s),type:'STATUS_REMOVED',sourcePlayerId:m.ownerId,target:ref(m),status:'burn',amount:cleared,totalStacks:m.statuses.burn});
 }
 if(paidTap)setCreatureTapped(s,m.ownerId,m,true,events);
 else if(m.statuses.bleeding>0)consumeBleeding(s,m.ownerId,m,ref(m),events);
 if(getEffectiveCreatureStats(s,m).health<=0){resolveDeaths(s,events);return false;}
 delete m.leviathanDiveUsed;
 if(m.cardId===ids.octopus&&dive.target){
  const target=findMinionOnBoard(s,dive.target)?.minion;
  if(target){
   const hp=getEffectiveCreatureStats(s,target).health;
   dive={...dive,pressure:getCardDef(target.cardId).rarity==='LEGENDARY'?Math.min(3,Math.max(0,hp-1)):3};
  }
 }
 m.diveState=dive;
 m.statuses.sleep=0;
 return true;
}
export function surfaceDive(s:GameState,m:MinionInstance,events:GameEvent[],forced:boolean){
 const d=m.diveState;
 if(!d)return;
 delete m.diveState;
 applyGbrFreezeField(s,m);
 delete m.leviathanDiveUsed;
 if(forced||d.level==='ABYSSAL'){
  if(!m.tapped){m.tapped=true;events.push({id:allocEventId(s),type:'CREATURE_TAPPED',ownerId:m.ownerId,instanceId:m.instanceId,tapped:true});}
  if(d.level==='ABYSSAL')m.skipUntapOwnerTurns=Math.max(m.skipUntapOwnerTurns??0,s.activePlayer===m.ownerId?1:2);
 }
 const treasure=floorIndex(s,m.ownerId,15);
 if(treasure>=0)drawCards(s,m.ownerId,1,events,treasure);
 if(m.cardId===DEEP_HORROR&&d.level==='ABYSSAL'){
  buffCreature(s,m,0,-3,false,undefined,events);
  (s.abyssalStrikes??=[]).push({side:m.ownerId,source:m.instanceId});
  offerAbyssalStrike(s);
 }
 if(m.cardId===ids.eel&&!m.diveBonusUsed&&d.level==='ABYSSAL'){m.diveBonusUsed=true;buffCreature(s,m,2,0,false,undefined,events);}
 if(m.cardId===ids.ray){
  const pool=divingTargets(s,m.ownerId);
  for(let i=0;i<2&&pool.length;i++){
    const [target]=pool.splice(die(s,pool.length),1);
    applyStatus(s,m.ownerId,ref(target!),'freeze',1,events);
  }
 }
 if(m.cardId===ids.diver){
  if((d.chestId||d.level==='DEEP')&&die(s,100)<10)gainCards(s,m.ownerId,1,c=>Boolean(c.salvageSpell)&&(c.rarity==='COMMON'||c.rarity==='RARE'));
  if(!d.chestId&&d.level==='ABYSSAL'){
   if(die(s,100)<5)gainCards(s,m.ownerId,2,c=>c.rarity==='EPIC'&&(c.type==='INSTANT'||c.type==='SORCERY'));
   if(die(s,100)<80){resolveDeaths(s,events,new Set([m.instanceId]));return;}
  }
 }
 if(d.chestId&&d.credit)reduceChest(s,d.chestId,m.ownerId,d.credit,events);
}
export function recoverChest(s:GameState,side:PlayerId,chestId:string,picks:string[],events:GameEvent[]){
 const chest=s.salvageChests?.find(c=>c.id===chestId);
 if(!chest||!Array.isArray(picks)||!picks.length||picks.length>2||new Set(picks).size!==picks.length)throw new Error('Select eligible nearby creatures');
 const eligible=salvageCandidates(s,side,chest);
 if(picks.some(id=>!eligible.some(m=>m.instanceId===id)))throw new Error('No valid salvage attempt in this turn');
 s.players[side].salvageUsedTurn=s.turnNumber;
 for(const id of picks){
  if(!s.salvageChests?.some(x=>x.id===chestId))break;
  const m=eligible.find(m=>m.instanceId===id)!;
  const modes=findCardDef(m.cardId)?.diveOptions??[];
  const depth=modes.includes('ABYSSAL')?'ABYSSAL':'DEEP';
  const weight=modes.length===2?4:depth==='ABYSSAL'?3:modes.length?2:1;
  if(!findMinionOnBoard(s,id)||!enterDive(s,m,{level:depth,chestId,dueAfter:s.turnNumber,credit:m.cardId===ids.diver?0:weight},events,true))continue;
  if(m.cardId===ids.diver)reduceChest(s,chestId,side,4,events);
 }
}
export function setDive(s:GameState,side:PlayerId,id:string,level:DiveLevel|undefined,target:string|undefined,events:GameEvent[]){
 const m=findMinionOnBoard(s,id)?.minion;
 if(!m||!canSetDive(s,side,m,level))throw new Error('This creature cannot dive or surface now');
 if(level&&m.cardId===ids.octopus&&!divingTargets(s,side).some(e=>e.instanceId===target))throw new Error('Choose an enemy on the surface');
 m.lastDiveChoiceTurn=s.turnNumber;
 if(level)enterDive(s,m,{level,...(m.cardId===ids.octopus&&{target})},events);
 else surfaceDive(s,m,events,false);
 resolveDeaths(s,events);
}
export function settleDiveOwnersTurn(s:GameState,side:PlayerId,events:GameEvent[]){
 for(const m of getBoardMinions(s.players[side])){
  const d=m.diveState;
  if(d?.dueAfter!==undefined&&d.dueAfter<s.turnNumber)surfaceDive(s,m,events,true);
 }
}
export function settleDivePressure(s:GameState,events:GameEvent[]){
 for(const owner of Object.values(s.players))for(const m of getBoardMinions(owner)){
  const t=m.diveState?.target;
  if(t&&!findMinionOnBoard(s,t))surfaceDive(s,m,events,true);
 }
}
