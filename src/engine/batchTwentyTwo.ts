import {findCardDef} from './cardRegistry';
import {addCardToGraveyard,applyDamage,resolveDeaths,resolveEffects} from './effects';
import {getFreeBoardSlots} from './positioning';
import {isAnimalCard} from './predator';
import {emberLoseHP} from './redEmber';
import {shuffleWithRng} from './rng';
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

export const isBatchTwentyTwoHand=(outcome:string)=>outcome==='APE_BLOW_HAND'||outcome==='LEECH_BREED_HAND';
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
