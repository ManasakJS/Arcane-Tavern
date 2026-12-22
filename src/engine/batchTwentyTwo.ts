import {findCardDef} from './cardRegistry';
import {addCardToGraveyard,allocEventId,allocInstanceId,applyDamage,resolveDeaths,resolveEffects} from './effects';
import {getFreeBoardSlots} from './positioning';
import {isAnimalCard} from './predator';
import {emberLoseHP} from './redEmber';
import {nextInt,shuffleWithRng} from './rng';
import {recordPermanentExile} from './grayTimeline';
import {findMinionOnBoard} from './effects';
import type {GameEvent} from './events';
import type {GameState,PlayerId,TargetRef} from './types';

export const APE_BLOW='ccr-green-112';
export const LEECH_HATCHERY='ccr-black-084';
export const LEECH='ccr-black-062';
export const LEECH_HAND='leech-in-hand';
export const LEECH_SUMMON='leech-summon';

const vampireCreatures=new Set([
 'vampire_initiate','ccr-black-022','ccr-black-063','black-v2-105','black-v2-106','black-v2-158',
 'dec12-black-007','dec12-black-044','dec12-black-045','dec12-black-046','dec12-black-047',
 'dec12-black-050','dec12-black-054','dec12-black-056','dec12-black-058','dec12-black-059',
 'dec12-black-060','dec12-black-061','dec12-black-062','dec12-black-063','dec12-black-080',
 'dec12-black-086','dec12-purple-eresa-day','dec12-purple-eresa-night',
 'dec13-purple-001','dec13-purple-002','dec13-purple-003','dec13-purple-004','dec13-purple-006',
 'dec13-purple-007','dec13-purple-009','dec13-purple-030','dec13-purple-034','dec13-purple-035','dec13-purple-036',
]);

export const isVampireCreature=(id:string)=>vampireCreatures.has(id);

export const isBlackV2PrivateChoice=(outcome:string)=>['CORPSE_DOLL_HAND','VAMPIRE_SEARCH_DECK','SKELETON_SWORD_GRAVE'].includes(outcome);
export const isBatchTwentyTwoHand=(outcome:string)=>outcome==='APE_BLOW_HAND'||outcome==='LEECH_BREED_HAND'||isBlackV2PrivateChoice(outcome);
export const blackV2DollCandidates=(s:GameState,side:PlayerId)=>s.players[side].hand.filter(c=>findCardDef(c.cardId)?.type==='CREATURE');
export const blackV2SwordCandidates=(s:GameState,side:PlayerId)=>s.players[side].graveyard.filter(c=>{
 const def=findCardDef(c.cardId);return def?.type==='CREATURE'&&def.name.includes('โครงกระดูก');
});
export const blackV2VampireCandidates=(s:GameState,side:PlayerId)=>s.players[side].deck.filter(c=>{
 const d=findCardDef(c.cardId);return d?.type==='CREATURE'&&isVampireCreature(c.cardId)&&d.cost<=8;
});
export function blackV2ChoiceDefault(state:GameState):string[]{
 const p=state.pendingBoardKeepChoice;
 if(!p||!isBlackV2PrivateChoice(p.outcome))return [];
 const cards=p.privateCards??[];
 if(p.outcome==='CORPSE_DOLL_HAND')return cards.slice(0,2).map(c=>c.instanceId);
 if(p.outcome==='SKELETON_SWORD_GRAVE')return cards.slice(0,1).map(c=>c.instanceId);
 const chosen:string[]=[];let budget=8;
 for(const c of [...cards].sort((a,b)=>(findCardDef(a.cardId)?.cost??0)-(findCardDef(b.cardId)?.cost??0))){
   const cost=findCardDef(c.cardId)?.cost??Infinity;
   if(cost<=budget){chosen.push(c.instanceId);budget-=cost;}
   if(chosen.length===2)break;
 }
 return chosen;
}
export function openBlackV2Choice(s:GameState,side:PlayerId,source:string,cardId:string,mode:'VAMPIRE_SEARCH'|'CORPSE_DOLL'|'SKELETON_SWORD',target?:TargetRef){
 const outcome=mode==='VAMPIRE_SEARCH'?'VAMPIRE_SEARCH_DECK':mode==='CORPSE_DOLL'?'CORPSE_DOLL_HAND':'SKELETON_SWORD_GRAVE';
 const candidates=mode==='VAMPIRE_SEARCH'?blackV2VampireCandidates(s,side):mode==='CORPSE_DOLL'?blackV2DollCandidates(s,side):blackV2SwordCandidates(s,side);
 const minimum=mode==='CORPSE_DOLL'?2:mode==='SKELETON_SWORD'?1:0;
 if(candidates.length<minimum||!candidates.length||s.pendingBoardKeepChoice||s.pendingDrawHandChoice)return;
 s.pendingBoardKeepChoice={outcome,casterId:side,playerId:side,casterCardId:cardId,sourceInstanceId:source,
   limit:mode==='SKELETON_SWORD'?candidates.length:Math.min(2,candidates.length),
   ...(mode==='CORPSE_DOLL'&&{casterMustMaximize:true as const}),
   privateCards:candidates.map(c=>({...c})),
   ...(target?.kind==='MINION'&&{blackV2TargetId:target.instanceId})};
}
function resolveBlackV2PrivateChoice(s:GameState,side:PlayerId,choices:string[],events:GameEvent[]){
 const pending=s.pendingBoardKeepChoice!,p=s.players[side],mode=pending.outcome;
 const pool=mode==='VAMPIRE_SEARCH_DECK'?blackV2VampireCandidates(s,side):mode==='CORPSE_DOLL_HAND'?blackV2DollCandidates(s,side):blackV2SwordCandidates(s,side);
 const picked=pool.filter(c=>choices.includes(c.instanceId));
 if(picked.length!==choices.length)throw new Error('Invalid Black V2 selection');
 if(mode==='VAMPIRE_SEARCH_DECK'){
   if(picked.length>2||picked.reduce((sum,c)=>sum+(findCardDef(c.cardId)?.cost??Infinity),0)>8)throw new Error('Choose at most two Vampires totaling eight printed mana');
   p.deck=p.deck.filter(c=>!choices.includes(c.instanceId));p.hand.push(...picked);
   const sh=shuffleWithRng(p.deck,s.rngState);p.deck=sh.items;s.rngState=sh.nextState;
 }else if(mode==='CORPSE_DOLL_HAND'){
   if(picked.length!==2)throw new Error('Choose two creature cards');
   const a=nextInt(s.rngState,2);s.rngState=a.nextState;
   const h=nextInt(s.rngState,2);s.rngState=h.nextState;
   const atk=findCardDef(picked[a.value]!.cardId)?.attack??0,hp=findCardDef(picked[h.value]!.cardId)?.health??1;
   p.hand=p.hand.filter(c=>!choices.includes(c.instanceId));
   for(const c of picked)addCardToGraveyard(s,side,c,events,false);
   const doll={cardId:'black-v2-135',instanceId:allocInstanceId(s),createdToken:true as const,handAttackBonus:atk,handHealthBonus:hp-1};
   const sh=shuffleWithRng([...p.deck,doll],s.rngState);p.deck=sh.items;s.rngState=sh.nextState;
 }else{
   if(!picked.length||!pending.blackV2TargetId)throw new Error('Choose at least one Skeleton creature');
   const target=findMinionOnBoard(s,pending.blackV2TargetId);
   if(!target||target.ownerId===side)throw new Error('Enemy target is unavailable');
   p.graveyard=p.graveyard.filter(c=>!choices.includes(c.instanceId));
   for(const c of picked)recordPermanentExile(s,side,c,false);
   events.push({id:allocEventId(s),type:'GRAVEYARD_UPDATED',playerId:side,count:p.graveyard.length,removedCardIds:picked.map(c=>c.cardId)});
   applyDamage(s,side,pending.sourceInstanceId,pending.casterCardId,{kind:'MINION',instanceId:pending.blackV2TargetId},picked.length,events);
   resolveDeaths(s,events);
 }
 p.hiddenZoneEpoch=(p.hiddenZoneEpoch??0)+1;
}

export function batchTwentyTwoHand(state:GameState,side:PlayerId,id:string){
 return state.players[side].hand.filter(c=>{
   const def=findCardDef(c.cardId);
   return def?.type==='CREATURE'&&(id===APE_BLOW?
      isAnimalCard(def.id)&&def.cost>=8:vampireCreatures.has(def.id));
 });
}
const canPayLeechHp=(s:GameState,side:PlayerId)=>s.players[side].hero.hp>6&&getFreeBoardSlots(s.players[side]).length>0;

export function leechModeLabels(){
 return [
  {id:LEECH_HAND,th:'รับปลิง 3 ใบขึ้นมือ',en:'Add 3 Leeches to hand'},
  {id:LEECH_SUMMON,th:'สละ HP 6 เพื่อเรียกปลิง',en:'Pay 6 HP to summon Leeches'},
 ];
}

export function openBatchTwentyTwoChoice(s:GameState, side:PlayerId,id:string,source:string,target?:TargetRef){
 const limit=id===APE_BLOW?1:2;
 const cards=batchTwentyTwoHand(s,side,id);
 if(cards.length<limit||s.pendingBoardKeepChoice||s.pendingDrawHandChoice)return;
 s.pendingBoardKeepChoice={outcome:id===APE_BLOW?'APE_BLOW_HAND':'LEECH_BREED_HAND',casterId:side,playerId:side,
   casterCardId:id,sourceInstanceId:source,limit,casterMustMaximize:true,
   privateCards:cards.map(({cardId,instanceId})=>({cardId,instanceId})),
   ...(target?.kind==='MINION'&&{apeTargetId:target.instanceId})};
}

function hatchLeeches(s:GameState,side:PlayerId,source:string,toBoard:boolean,events:GameEvent[]){
 const def=findCardDef(LEECH_HATCHERY)!;
 if(toBoard){
   if(!canPayLeechHp(s,side))throw new Error('You need more than 6 HP and an empty creature slot');
   emberLoseHP(s,side,6,events);
   resolveEffects(s,side,def,source,undefined,events,0,[{type:'SUMMON_TOKEN',tokenCardId:LEECH,count:3,resolveEntryEffects:true}]);
 }else resolveEffects(s,side,def,source,undefined,events,0,[{type:'ADD_GENERATED_CARD_TO_HAND',cardId:LEECH,count:3}]);
}

export function resolveBatchTwentyTwoChoice(s:GameState,side:PlayerId,choices:string[],events:GameEvent[]){
 const p=s.players[side],pending=s.pendingBoardKeepChoice!;
 if(isBlackV2PrivateChoice(pending.outcome)){resolveBlackV2PrivateChoice(s,side,choices,events);delete s.pendingBoardKeepChoice;return;}
 delete s.pendingBoardKeepChoice;
 if(pending.outcome==='LEECH_BREED_MODE'){
   if(choices.length!==1||![LEECH_HAND,LEECH_SUMMON].includes(choices[0]!))throw new Error('Choose how to hatch Leeches');
   hatchLeeches(s,side,pending.sourceInstanceId,choices[0]===LEECH_SUMMON,events);
   return;
 }
 const id=pending.outcome==='APE_BLOW_HAND'?APE_BLOW:LEECH_HATCHERY;
 const eligible=batchTwentyTwoHand(s,side,id).filter(c=>choices.includes(c.instanceId));
 if(eligible.length!==(id===APE_BLOW?1:2))throw new Error('Choose valid creatures in your hand');
 p.hand=p.hand.filter(c=>!choices.includes(c.instanceId));
 p.hiddenZoneEpoch=(p.hiddenZoneEpoch??0)+1;
 if(id===APE_BLOW){
   const [animal]=eligible;
   const target=pending.apeTargetId;
   if(!target)throw new Error('Ape Blow requires a creature target');
   const def=findCardDef(animal!.cardId)!;
   addCardToGraveyard(s,side,animal!,events,false);
   applyDamage(s,side,pending.sourceInstanceId,id,{kind:'MINION',instanceId:target},Math.max(0,(def.attack??0)+(animal!.handAttackBonus??0)),events);
   resolveDeaths(s,events);
   return;
 }
 const shuffled=shuffleWithRng([...p.deck,...eligible],s.rngState);
 p.deck=shuffled.items;s.rngState=shuffled.nextState;
 if(canPayLeechHp(s,side)){
   s.pendingBoardKeepChoice={...pending,outcome:'LEECH_BREED_MODE',limit:1,privateCards:undefined,
     eligibleInstanceIds:[LEECH_HAND,LEECH_SUMMON]};
 }else hatchLeeches(s,side,pending.sourceInstanceId,false,events);
}
