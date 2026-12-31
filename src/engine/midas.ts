import {manaCapFor} from './mana';
import {emberFieldLeaves} from './redEmber';
import {leaveFrostAcademy} from './frostWave';
import {recordPermanentExile} from './grayTimeline';
import { findCardDef, getAllCards } from './cardRegistry';
import {
  addCardToGraveyard, allocEventId, allocInstanceId, buffCreature, drawCards, emitManaUpdated,
  findMinionOnBoard, gainResource, spendSupplementalResource, setCreatureTapped, resolveEffects, syncActiveClockPlayer, spendPlayerMana, exileCreature
} from './effects';
import { offerGrayModeChoice } from './grayModeChoice';
import { MANA_COLOR_ORDER } from './mana';
import { getBoardMinions } from './positioning';
import {nextInt,shuffleWithRng} from './rng';
import {  MAX_CREATURE_SLOTS, type CardDefinition, type CardInstance, type GameState, type ManaPool, type MidasCrownGrant, type PlayerState, type PlayerId, type TargetRef } from './types';
import { getOpponentId } from './validation';
import type { GameEvent } from './events';

export const midasId = (n:number) => 'dec13-midas-'+String(n).padStart(3,'0');
export const MIDAS_KING = 'dec13-midas-001';
const letterIds = Array.from({length:4},(_,i)=>midasId(i+28));

export type MidasEffect =
  | 'KING_ENTRY'|'KING_FINAL'|'COMMAND'|'BLIND'|'RINGS'|'FORGE'|'GAUNTLET'|'LETTER_MERGE'|'HORSE'|'POWER'|'CROWN'|'RECRUIT'|'ORE_DROP'|'SMALL_ORE'|'LARGE_ORE'
  | 'MINE'|'OFFER_MODE'|'LIE_SHORT'|'LIE_LONG'|'GREED_FIRST'|'TRADE_SELF'
  | 'REFUND_THREE'|'REFUND_CONFIDANT'|'HAND_DISCOUNT'|'CASTLE_CHOICE'|'APPLICATION_CHOICE';

function chance(state:GameState,pct:number) {
  if(pct<=0)return false;
  if(pct>=100)return true;
  const roll=nextInt(state.rngState,100);
  state.rngState=roll.nextState;
  return roll.value<pct;
}

function pushCard(s:GameState,owner:PlayerId,cardId:string,extra:Partial<Pick<CardInstance,'midasGauntletBonus'>>={}) {
  s.players[owner].hand.push({cardId,instanceId:allocInstanceId(s),...extra});
}

export function gainedMidasLetter(s:GameState,owner:PlayerId) {
  const p=s.players[owner];
  p.midasLettersAdded=(p.midasLettersAdded??0)+1;
  p.midasKingCost=(p.midasKingCost??120)+5;
  const available=p.hand.filter(c=>letterIds.indexOf(c.cardId)>=0&&c.cardId!==letterIds[3])
    .sort((a,b)=>letterIds.indexOf(b.cardId)-letterIds.indexOf(a.cardId));
  const existing=available[0];
  if(!existing){pushCard(s,owner,letterIds[0]);return;}
  p.hand=p.hand.filter(c=>c.instanceId!==existing.instanceId);
  pushCard(s,owner,letterIds[letterIds.indexOf(existing.cardId)+1]);
}

function gainOre(s:GameState,owner:PlayerId) {
  const p=s.players[owner];
  pushCard(s,owner,midasId(9));
  const ore=p.hand.filter(c=>c.cardId===midasId(9));
  if(ore.length>=4) {
    const combined=new Set(ore.slice(0,4).map(x=>x.instanceId));
    p.hand=p.hand.filter(c=>!combined.has(c.instanceId));
    pushCard(s,owner,midasId(10));
  }
}

function giveMana(s:GameState,owner:PlayerId,amount:number,events:GameEvent[],color= 'YELLOW' as typeof MANA_COLOR_ORDER[number],temporary=false) {
  const p=s.players[owner];
  const actual=Math.min(amount, manaCapFor(p,color)-p.manaPool[color]);
  if(actual<=0)return 0;
  p.manaPool[color]+=actual;
  if(temporary)p.midasTempMana={...p.midasTempMana,[color]:(p.midasTempMana?.[color]??0)+actual};
  emitManaUpdated(s,owner,events);
  return actual;
}

export function advanceMidasTurn(s:GameState,owner:PlayerId,events:GameEvent[]) {
  for(const side of [owner,getOpponentId(owner)]) {
    const p=s.players[side];
    for(const minion of getBoardMinions(p)) if(minion.cardId===midasId(21)&&midasPlayableMana(p).YELLOW>0&&chance(s,50)){
      spendPlayerMana(s,side,{colored:{YELLOW:1},generic:0},0,events);
      minion.midasBonusRefund=(minion.midasBonusRefund??0)+1;
    }
  }
}
export function triggerMidasTurnEnd(s:GameState,owner:PlayerId,events:GameEvent[]) {
  for(const m of getBoardMinions(s.players[owner])) if(m.cardId===midasId(18)&&!m.tapped&&chance(s,70)) {
    setCreatureTapped(s,owner,m,true,events);
  }
}

export function exileMidasCastleBlocker(s:GameState,owner:PlayerId,id:string,exile:()=>void) {
  if(getBoardMinions(s.players[owner]).some(m=>m.instanceId===id&&m.cardId===midasId(14))) exile();
}

export function resolveMidasEffect(s:GameState,owner:PlayerId,def:CardDefinition,source:string,
  effect:MidasEffect,target:TargetRef|undefined,events:GameEvent[],departedMidasRefund=0) {
  const p=s.players[owner];
  const scrap=()=>p.resources.YELLOW;
  const useScrap=()=>{const amount=scrap();if(amount)spendSupplementalResource(s,owner,'YELLOW',amount,events);return amount;};
  switch(effect) {
    case 'GAUNTLET':return; // A sourced instance supplies the amount at cast.
    case 'LETTER_MERGE':{
      const level=letterIds.indexOf(def.id);
      if(level<0||level>=3)return;
      const spare=p.hand.find(c=>c.cardId===letterIds[0]);
      if(!spare)return;
      p.hand=p.hand.filter(c=>c.instanceId!==spare.instanceId);
      pushCard(s,owner,letterIds[level+1]);
      return;
    }

    case 'KING_FINAL': {
      const letters=p.hand.filter(c=>letterIds.includes(c.cardId));
      if(!letters.length)return;
      const ids=new Set(letters.map(c=>c.instanceId));
      p.hand=p.hand.filter(c=>!ids.has(c.instanceId));
      for(const card of letters)addCardToGraveyard(s,owner,card,events,false);
      const all=[32,33,34,35].map(midasId);
      const alreadyHeld=new Set(p.hand.map(c=>c.cardId));
      const notHeld=all.filter(id=>!alreadyHeld.has(id));
      const seen=p.midasRewardsSeen??[];
      const fresh=notHeld.filter(id=>!seen.includes(id));
      let rewards:string[]=[];
      if(letters.some(card=>card.cardId===midasId(31)))rewards=notHeld;
      else if(fresh.length){
        const roll=nextInt(s.rngState,fresh.length);s.rngState=roll.nextState;
        rewards=[fresh[roll.value]];
      }
      for(const id of rewards)pushCard(s,owner,id);
      p.midasRewardsSeen=[...new Set([...seen,...rewards])];
      return;
    }
    case 'COMMAND': {
      if(!midasCommandCandidates(s,owner).length){gainedMidasLetter(s,owner);return;}
      s.pendingBoardKeepChoice={casterId:owner,playerId:owner,sourceInstanceId:source,casterCardId:def.id,
        outcome:'MIDAS_COMMAND',limit:5};
      syncActiveClockPlayer(s);
      return;
    }
    case 'BLIND': {
      const before=p.graveyard.filter(c=>c.cardId===def.id&&c.instanceId!==source).length;
      if(chance(s,100-before*25))gainResource(s,owner,'YELLOW',4,def.id,events);
      else {useScrap();gainedMidasLetter(s,owner);}
      return;
    }
    case 'RINGS': {
      const board=getBoardMinions(p);
      if(chance(s,15*(MAX_CREATURE_SLOTS-board.length)))gainedMidasLetter(s,owner);
      else for(const minion of board)buffCreature(s,minion,2,2,false,undefined,events);
      return;
    }
    case 'KING_ENTRY': {
      const amount=useScrap();
      const converted=giveMana(s,owner,amount,events);
      const m=findMinionOnBoard(s,source)?.minion;
      if(m&&amount>converted)buffCreature(s,m,2*(amount-converted),2*(amount-converted),false,undefined,events);
      return;
    }
    case 'FORGE': {
      const amount=useScrap();
      if(amount)pushCard(s,owner,midasId(3),{midasGauntletBonus:amount});
      else gainedMidasLetter(s,owner);
      return;
    }
    case 'HORSE': {
      const m=target?.kind==='MINION'?findMinionOnBoard(s,target.instanceId)?.minion:undefined;
      if(m?.ownerId===owner) {
        buffCreature(s,m,0,4,false,undefined,events);
        if(!m.keywords.includes('FIRST_STRIKE'))m.keywords=[...m.keywords,'FIRST_STRIKE'];
      }
      return;
    }
    case 'POWER': p.midasScrapDiscount=(p.midasScrapDiscount??0)+useScrap();return;
    case 'RECRUIT': {
      const eligible=p.deck.filter(c=>{const d=findCardDef(c.cardId);return d?.type==='CREATURE'&&d.cost<3;});
      if(!eligible.length){gainedMidasLetter(s,owner);return;}
      const shuffled=shuffleWithRng(eligible,s.rngState);s.rngState=shuffled.nextState;
      const removed=shuffled.items.slice(0,3);
      const ids=new Set(removed.map(c=>c.instanceId));
      p.deck=p.deck.filter(c=>!ids.has(c.instanceId));
      for(const card of removed)recordPermanentExile(s,owner,card);
      for(let i=0;i<removed.length;i++)pushCard(s,owner,midasId(8));
      return;
    }
    case 'ORE_DROP':gainOre(s,owner);return;
    case 'SMALL_ORE':if(chance(s,10))giveMana(s,owner,1,events,'YELLOW',true);return;
    case 'LARGE_ORE':if(chance(s,50))giveMana(s,owner,4,events,'YELLOW',true);return;
    case 'MINE':{
      if(!p.field)return;
      const field=p.field;leaveFrostAcademy(s,owner,field,events);p.field=null;emberFieldLeaves(s,owner,field,events);
      addCardToGraveyard(s,owner,{cardId:field.cardId,instanceId:field.instanceId},events);
      for(let i=0;i<4;i++)pushCard(s,owner,midasId(10));
      return;
    }
    case 'CASTLE_CHOICE':
    case 'APPLICATION_CHOICE':
      s.pendingDrawHandChoice={playerId:owner,sourceInstanceId:source,
        destination:effect==='CASTLE_CHOICE'?'MIDAS_CASTLE':'MIDAS_APPLICATION'};
      syncActiveClockPlayer(s);
      return;
    case 'OFFER_MODE':offerGrayModeChoice(s,owner,def.id,source,events);return;
    case 'LIE_SHORT':
    case 'LIE_LONG': {
      if(!chance(s,effect==='LIE_SHORT'?80:20)){gainedMidasLetter(s,owner);return;}
      const [color]=[...MANA_COLOR_ORDER].sort((a,b)=>p.maxManaPool[b]-p.maxManaPool[a]);
      giveMana(s,owner,effect==='LIE_SHORT'?3:6,events,color,true);
      return;
    }
    case 'GREED_FIRST':resolveMidasGreed(s,owner,def.id,source,1,events);return;
    case 'TRADE_SELF':return; // The reducer moves the actual paid card, without making a new copy.
    case 'REFUND_THREE':giveMana(s,owner,3,events,'YELLOW',true);return;
    case 'REFUND_CONFIDANT':giveMana(s,owner,2+departedMidasRefund,events,'YELLOW',true);return;
    case 'CROWN': {
      const n=giveMana(s,owner,40,events);
      if(n>0)p.midasCrownGrants=[...(p.midasCrownGrants??[]),{
        id:source,remaining:n,eligibleIds:p.hand.map(c=>c.instanceId),
      }];
      return;
    }
    case 'HAND_DISCOUNT':
      p.hand=p.hand.map(c=>({...c,coloredManaDiscount:{...c.coloredManaDiscount,YELLOW:(c.coloredManaDiscount?.YELLOW??0)+12}}));
      return;
  }
}

export function resolveMidasGreed(s:GameState,owner:PlayerId,id:string,source:string,step:number,events:GameEvent[]){
  const [drawn]=drawCards(s,owner,1,events);
  if(!drawn)return;
  if(chance(s,100/(2**(step-1)))) {
    drawn.coloredManaDiscount={...drawn.coloredManaDiscount,YELLOW:(drawn.coloredManaDiscount?.YELLOW??0)+2*step};
  } else {
    const def=findCardDef(drawn.cardId);
    if(def) {
      const colors=MANA_COLOR_ORDER.filter(color=>(def.manaCost.colored[color]??0)-(drawn.coloredManaDiscount?.[color]??0)>0);
      if(colors.length) {
        const r=nextInt(s.rngState,colors.length);s.rngState=r.nextState;
        const color=colors[r.value];
        const printed=def.manaCost.colored[color]??0;
        const penalty=Math.min(40-printed,printed-(drawn.coloredManaDiscount?.[color]??0));
        drawn.coloredManaDiscount={...drawn.coloredManaDiscount,[color]:(drawn.coloredManaDiscount?.[color]??0)-penalty};
      }
    }
    gainedMidasLetter(s,owner);
  }
  if(step<3)offerGrayModeChoice(s,owner,step===1?id:id+'-next',source,events);
}

export function debitMidasTemporaryMana(p:GameState['players'][PlayerId],color:typeof MANA_COLOR_ORDER[number],spent:number){
  const bank=p.midasTempMana;
  if(!bank?.[color]||spent<=0)return;
  p.midasTempMana={...bank,[color]:Math.max(0,(bank[color]??0)-spent)};
}

export function expireMidasTemporaryMana(s:GameState,events:GameEvent[]){
  for(const owner of ['player','ai'] as const){
    const player=s.players[owner];
    if(!player.midasTempMana&&!player.midasCrownGrants)continue;
    const crown=pendingCrownMana(player);
    for(const color of MANA_COLOR_ORDER)
      player.manaPool[color]=Math.max(0,player.manaPool[color]-(player.midasTempMana?.[color]??0)-(color==='YELLOW'?crown:0));
    delete player.midasTempMana;
    delete player.midasCrownGrants;
    emitManaUpdated(s,owner,events);
  }
}

export const isMidasHandChoice = (kind?:string): kind is 'MIDAS_CASTLE'|'MIDAS_APPLICATION' =>
  kind==='MIDAS_CASTLE'||kind==='MIDAS_APPLICATION';

export function midasHandCandidates(s:GameState,owner:PlayerId) {
  const kind=s.pendingDrawHandChoice?.destination;
  return s.players[owner].hand.filter(c=>kind==='MIDAS_CASTLE' ? c.cardId===midasId(9)||c.cardId===midasId(10) :
    kind==='MIDAS_APPLICATION' && isMidasRecruit(c));
}

export function isMidasRecruit(c:CardInstance) {
  const def=findCardDef(c.cardId);
  return def?.type==='CREATURE'&&def.cost<=3;
}

export function validMidasHandChoice(s:GameState,owner:PlayerId,ids?:readonly string[]) {
  const choice=s.pendingDrawHandChoice;
  if(choice?.playerId!==owner||!isMidasHandChoice(choice.destination)||!ids||new Set(ids).size!==ids.length)return false;
  const candidates=midasHandCandidates(s,owner);
  if(choice.destination==='MIDAS_APPLICATION' ? ids.length!==Math.min(2,candidates.length) : ids.length<Math.min(1,candidates.length))return false;
  return ids.every(id=>candidates.some(c=>c.instanceId===id));
}

export function autoMidasHandChoice(s:GameState,owner:PlayerId) {
  const c=midasHandCandidates(s,owner);
  if(s.pendingDrawHandChoice?.destination==='MIDAS_APPLICATION')
    return c.slice(0,2).map(x=>x.instanceId);
  const sorted=[...c].sort((a,b)=>Number(b.cardId===midasId(10))-Number(a.cardId===midasId(10)));
  let odds=0;
  return sorted.filter(card=>{
    if(odds>=100)return false;
    odds+=card.cardId===midasId(10)?50:10;
    return true;
  }).map(x=>x.instanceId);
}

export function settleMidasHandChoice(s:GameState,owner:PlayerId,ids:readonly string[],events:GameEvent[]) {
  const pending=s.pendingDrawHandChoice!;
  const player=s.players[owner];
  const chosen=player.hand.filter(c=>ids.includes(c.instanceId));
  delete s.pendingDrawHandChoice;
  player.hand=player.hand.filter(c=>!ids.includes(c.instanceId));
  for(const c of chosen)addCardToGraveyard(s,owner,c,events,findCardDef(c.cardId)?.collectible??false);
  if(pending.destination==='MIDAS_APPLICATION'){
    for(let i=0;i<chosen.length;i++)pushCard(s,owner,midasId(8));
  }else{
    const odds=chosen.reduce((total,c)=>total+(c.cardId===midasId(10)?50:10),0);
    const castle=findCardDef(midasId(13))!;
    const success=chance(s,odds),start=events.length;
    if(success)resolveEffects(s,owner,castle,pending.sourceInstanceId,undefined,events,0,[
      {type:'SUMMON_TOKEN',tokenCardId:midasId(14),count:4},
    ]);
    const slots=events.slice(start).flatMap(e=>e.type==='MINION_SUMMONED'&&e.playerId===owner&&e.cardId===midasId(14)?[e.slotIndex]:[]);
    events.push({id:allocEventId(s),type:'MIDAS_CASTLE_RESOLVED',playerId:owner,cardId:castle.id,instanceId:pending.sourceInstanceId,small:chosen.filter(c=>c.cardId===midasId(9)).length,large:chosen.filter(c=>c.cardId===midasId(10)).length,odds:Math.min(100,odds),success,slots});
  }
  syncActiveClockPlayer(s);
}

export function tradeMidasCard(s:GameState,owner:PlayerId,card:CardInstance){
  const o=s.players[getOpponentId(owner)];
  const result=shuffleWithRng([...o.deck,card],s.rngState);
  s.rngState=result.nextState;o.deck=result.items;
  o.hiddenZoneEpoch=(o.hiddenZoneEpoch??0)+1;
}

export function settleMidasCargo(s:GameState,owner:PlayerId,mode:string,entry:CardInstance,events:GameEvent[],spent?:Partial<ManaPool>,crownPaid?:readonly MidasCrownGrant[]){
  if(mode==='midas-box-trade'){
    tradeMidasCard(s,owner,{...entry,midasTradeChance:Math.min(100,(entry.midasTradeChance??5)+5)});
    return;
  }
  const def=findCardDef(entry.cardId)!;
  addCardToGraveyard(s,owner,entry,events,def.collectible);
  if(mode==='midas-empty-refund'){
    const player=s.players[owner];
    for(const grant of crownPaid??[]){
      const restored=giveMana(s,owner,grant.remaining,events);
      if(restored<=0)continue;
      const existing=player.midasCrownGrants?.find(x=>x.id===grant.id);
      const inHand=new Set(player.hand.map(c=>c.instanceId));
      player.midasCrownGrants=[...(player.midasCrownGrants??[]).filter(x=>x.id!==grant.id),
        {id:grant.id,remaining:(existing?.remaining??0)+restored,eligibleIds:grant.eligibleIds.filter(id=>inHand.has(id))}];
    }
    const totalRestricted=crownPaid?.reduce((n,g)=>n+g.remaining,0)??0;
    for(const color of MANA_COLOR_ORDER)giveMana(s,owner,Math.max(0,(spent?.[color]??0)-(color==='YELLOW'?totalRestricted:0)),events,color);
  }else if(mode==='midas-box-roll'){
    if(chance(s,entry.midasTradeChance??5)){
      for(const color of MANA_COLOR_ORDER)gainResource(s,owner,color,6,entry.cardId,events);
      tradeMidasCard(s,owner,{cardId:midasId(23),instanceId:allocInstanceId(s)});
    }else gainedMidasLetter(s,owner);
  }else if(chance(s,5)){
    const tokens=getAllCards().filter(c=>!c.collectible && !c.retired && !c.graveyardOnly &&
      (c.type==='SORCERY'||c.type==='INSTANT'));
    if(tokens.length){
      const count=nextInt(s.rngState,4);s.rngState=count.nextState;
      for(let i=0;i<=count.value;i++){
        const pick=nextInt(s.rngState,tokens.length);s.rngState=pick.nextState;
        pushCard(s,owner,tokens[pick.value].id);
      }
    }
  }else gainedMidasLetter(s,owner);
}

export function midasCommandCandidates(s:GameState,owner:PlayerId){
  return getBoardMinions(s.players[owner]).filter(m=>{
    const def=findCardDef(m.cardId);
    return !!m.combatWear&&def?.type==='CREATURE'&&def.colors.length===1&&def.colors[0]==='YELLOW'&&
      def.manaCost.generic===0&&Object.entries(def.manaCost.colored).every(([color,pips])=>color==='YELLOW'||!pips);
  });
}

export function resolveMidasCommand(s:GameState,owner:PlayerId,source:string,choices:readonly string[],events:GameEvent[]){
  if(!choices.length){gainedMidasLetter(s,owner);return;}
  for(const id of choices)exileCreature(s,id,events);
  const card=findCardDef(midasId(11))!;
  resolveEffects(s,owner,card,source,undefined,events,0,[
    {type:'SUMMON_TOKEN',tokenCardId:midasId(8),count:choices.length,resolveEntryEffects:true,useSummonedCardWear:true},
  ]);
}

function pendingCrownMana(player:PlayerState,instanceId?:string){
  return player.midasCrownGrants?.reduce((sum,grant)=>sum+(!instanceId||!grant.eligibleIds.includes(instanceId)?grant.remaining:0),0)??0;
}

export function midasPlayableMana(player:PlayerState,instanceId?:string):ManaPool {
  const reserved=pendingCrownMana(player,instanceId);
  return reserved>0?{...player.manaPool,YELLOW:Math.max(0,player.manaPool.YELLOW-reserved)}:player.manaPool;
}

export function spendMidasCrown(player:PlayerState,spentYellow:number,instanceId?:string){
  let cost=spentYellow;
  if(cost<=0||!instanceId||!player.midasCrownGrants)return 0;
  const grants=player.midasCrownGrants.map(grant=>{
    if(cost<=0||!grant.eligibleIds.includes(instanceId))return grant;
    const spent=Math.min(cost,grant.remaining);
    cost-=spent;
    return {...grant,remaining:grant.remaining-spent};
  }).filter(grant=>grant.remaining>0);
  player.midasCrownGrants=grants.length?grants:undefined;
  return spentYellow-cost;
}

export function pruneMidasCrown(s:GameState,castId?:string){
  for(const p of Object.values(s.players)){
    if(!p.midasCrownGrants?.length)continue;
    const hand=new Set(p.hand.map(c=>c.instanceId));
    let room=p.manaPool.YELLOW;
    p.midasCrownGrants=p.midasCrownGrants.map(g=>{
      const remaining=Math.min(g.remaining,room);
      room-=remaining;
      return {...g,remaining,eligibleIds:g.eligibleIds.filter(id=>id!==castId&&hand.has(id))};
    }).filter(g=>g.remaining>0);
  }
}
