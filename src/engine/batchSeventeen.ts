import {findCardDef,getCardDef,getRandomCollectibleCards} from './cardRegistry';
import {allocEventId,allocInstanceId,applyDamage,findMinionOnBoard,placeMinionInSlot,chooseFreeBoardSlot,resolveDeaths,resolveEffects,syncActiveClockPlayer,addCardToGraveyard} from './effects';
import {FROST_ICE_KNIFE} from './frostWave';
import {getBoardMinions,getEffectiveCreatureStats} from './positioning';
import {isAnimalCard} from './predator';
import {emberLoseHP} from './redEmber';
import {nextInt,shuffleWithRng} from './rng';
import {getOpponentId,getTargetRejectionReason,getValidTargetsForRequirement} from './validation';
import type {GameEvent} from './events';
import type {CardDefinition,CardInstance,CardRarity,GameState,PlayerId,TargetRef} from './types';
export type SeventeenMode='FISH_ABYSSAL'|'BEASTS'|'BEASTS_INFECTED'|'BREED'|'BREED_INFECTED'|'SCENT_HOUNDS'|'BLOOD_CHAIN'|'BONE_ARMOR';
export const BONE_ARMOR_LIMIT=6;
export const TREASURE_FLOOR='ccr-blue-042', DEEP_HORROR='ccr-blue-075', FLYING_FISH='ccr-blue-115', BONE_ARMOR='dec12-black-006';
const hounds='ex-black-004', skeleton='dec12-black-002';
const roll=(s:GameState,n:number)=>{const r=nextInt(s.rngState,n);s.rngState=r.nextState;return r.value;};
const rr:CardRarity[]=['COMMON','RARE','EPIC'];
export const isMonoGreenCreature=(d:CardDefinition|undefined)=>d?.type==='CREATURE'&&d.colors.length===1&&d.colors[0]==='GREEN'&&d.manaCost.generic===0&&(d.manaCost.colored.GREEN??0)>0;
export function floorIndex(s:GameState,side:PlayerId,chance:number){
 const index=s.players[side].deck.findIndex(c=>c.cardId===TREASURE_FLOOR);
 return index>=0&&roll(s,100)<chance?index:-1;
}
export function stableBuryFloor<T extends CardInstance>(deck:T[]){
 const bottom=deck.filter(c=>c.cardId===TREASURE_FLOOR);
 return bottom.length?[...deck.filter(c=>c.cardId!==TREASURE_FLOOR),...bottom]:deck;
}
export function boneGrave(s:GameState,side:PlayerId){return s.players[side].graveyard.filter(c=>c.cardId===skeleton);}
export function abyssalStrikeTargets(s:GameState,side:PlayerId){
 return getBoardMinions(s.players[getOpponentId(side)]).filter(m=>!m.diveState&&getEffectiveCreatureStats(s,m).health>0);
}
export function offerAbyssalStrike(s:GameState){
 if(s.pendingBoardKeepChoice||s.pendingDrawHandChoice||s.phase!=='PLAYING')return;
 const item=s.abyssalStrikes?.shift();
 if(!item)return;
 if(!abyssalStrikeTargets(s,item.side).length){offerAbyssalStrike(s);return;}
 s.pendingBoardKeepChoice={playerId:item.side,casterId:item.side,sourceInstanceId:item.source,casterCardId:DEEP_HORROR,
  outcome:'ABYSSAL_STRIKE',limit:1,casterMustMaximize:true};
 syncActiveClockPlayer(s);
}
export function castMasterKnives(s:GameState,side:PlayerId,e:GameEvent[],knifeId:string=FROST_ICE_KNIFE,count=2){
 const p=s.players[side];
 for(const c of p.hand.filter(c=>c.cardId===knifeId).slice(0,count)){
  const d=getCardDef(c.cardId),targets=getValidTargetsForRequirement(s,side,d.targetRequirement)
   .filter(t=>!getTargetRejectionReason(s,side,d,t)&&(t.kind==='HERO'?t.playerId!==side:findMinionOnBoard(s,t.instanceId)?.ownerId!==side));
  if(!targets.length)break;
  const target=targets[roll(s,targets.length)]!;
  p.hand=p.hand.filter(x=>x.instanceId!==c.instanceId);
  e.push({id:allocEventId(s),type:'SPELL_CAST',playerId:side,cardId:c.cardId,instanceId:c.instanceId,target});
  const dead=resolveEffects(s,side,d,c.instanceId,target,e);
  addCardToGraveyard(s,side,c,e,false);resolveDeaths(s,e,dead);
  if(s.players[getOpponentId(side)].hero.hp<=0)break;
 }
}
export function settleNightHounds(s:GameState,events:GameEvent[]){
 for(const side of ['player','ai'] as const){
  const p=s.players[side],n=p.scentedHounds??0;
  if(!n)continue;delete p.scentedHounds;
  const def=getCardDef(hounds);
  for(let i=0;i<n;i++){const slot=chooseFreeBoardSlot(p);if(slot===undefined)break;placeMinionInSlot(s,side,def,allocInstanceId(s),slot,{isToken:true},events);}
 }
}
export function resolveSeventeen(s:GameState,side:PlayerId,card:CardDefinition,source:string,target:TargetRef|undefined,e:GameEvent[],mode:SeventeenMode){
 const p=s.players[side],enemy=s.players[getOpponentId(side)];
 if(mode==='SCENT_HOUNDS'){p.scentedHounds=(p.scentedHounds??0)+2;return;}
 if(mode==='BLOOD_CHAIN'){
  while(p.hero.hp>1){
   const live=getBoardMinions(enemy).filter(m=>m.diveState?.level!=='ABYSSAL'&&getEffectiveCreatureStats(s,m).health>0);
   if(!live.length)break;
   emberLoseHP(s,side,1,e);
   for(const m of live)applyDamage(s,side,source,card.id,{kind:'MINION',instanceId:m.instanceId},1,e,{nonCard:true});
   resolveDeaths(s,e);
  }
  return;
 }
 if(mode==='BONE_ARMOR'){
  if(!boneGrave(s,side).length)return;
  s.pendingBoardKeepChoice={playerId:side,casterId:side,sourceInstanceId:source,casterCardId:card.id,outcome:'BONE_ARMOR',limit:BONE_ARMOR_LIMIT};
  syncActiveClockPlayer(s);
  return;
 }
 const pool=getRandomCollectibleCards().filter(c=>isMonoGreenCreature(c)&&!!c.rarity&&rr.includes(c.rarity));
 if(mode==='BEASTS'||mode==='BEASTS_INFECTED'){
  const infected=mode==='BEASTS_INFECTED';
  const animals=pool.filter(c=>isAnimalCard(c.id)&&(!infected||c.rarity!=='COMMON'));
  for(let i=0;i<4&&animals.length;i++){
   const slot=chooseFreeBoardSlot(p);
   if(slot===undefined)break;
   const d=animals[roll(s,animals.length)]!,inst=allocInstanceId(s);
   placeMinionInSlot(s,side,d,inst,slot,{isToken:true,bonusAttack:infected?1:0,bonusHealth:infected?1:0},e);
   if(d.keywords.includes('ETB')&&p.board[slot]?.instanceId===inst){
    const refs=getValidTargetsForRequirement(s,side,d.targetRequirement).filter(t=>!getTargetRejectionReason(s,side,d,t));
    if(d.targetRequirement==='NONE'||refs.length){
     const t=refs.length?refs[roll(s,refs.length)]:undefined;
     const dead=resolveEffects(s,side,d,inst,t,e);resolveDeaths(s,e,dead);
    }
   }
  }
 }else{
  const m=target?.kind==='MINION'?findMinionOnBoard(s,target.instanceId)?.minion:undefined;
  const d=m&&findCardDef(m.cardId);
  if(!d||!isMonoGreenCreature(d)||!d.rarity||!rr.includes(d.rarity)||m?.ownerId!==side)return;
  const others=rr.filter(r=>r!==d.rarity);
  for(let i=0;i<3;i++){
   const chance=mode==='BREED_INFECTED'?0:roll(s,4);
   const chosen=chance<2?d.rarity:others[chance-2]!;
   const options=pool.filter(c=>c.rarity===chosen);
   if(options.length)p.deck.push({cardId:options[roll(s,options.length)]!.id,instanceId:allocInstanceId(s)});
  }
  const shuffled=shuffleWithRng(p.deck,s.rngState);p.deck=shuffled.items;s.rngState=shuffled.nextState;
  p.hiddenZoneEpoch=(p.hiddenZoneEpoch??0)+1;
 }
}
