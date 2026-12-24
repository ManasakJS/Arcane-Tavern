import {timeBankPayment} from './grayTimeWave';
import { findCardDef } from './cardRegistry';
import { addCardToGraveyard,allocInstanceId, buffCreature, emitClockUpdated, exileCreature, findMinionOnBoard, phaseCreature, placeMinionInSlot, syncActiveClockPlayer } from './effects';
import type { GameEvent } from './events';
import { getBoardMinions, getFreeBoardSlots, isBoardSlotAvailable } from './positioning';
import type { CardDefinition, GameState, Keyword, PlayerId, TargetRef } from './types';
import { getOpponentId, hasKeyword } from './validation';

export type GrayCoreRule =
  | { action:'PHASE'; turns?:number; attack?:number; health?:number; keyword?:Keyword; chooseSlot?:true }
  | { action:'REMOVE_FIRST_STRIKE'|'REDUCE_ESTABLISHED'|'SCHEDULE_GROUNDING'|'GROUND_FLIERS'|
      'EXILE_TARGET'|'CENTER_TOKEN'|'TIMED_HEALTH'|'ADD_TURN_TIME'|'PHASE_ARMY' }
  | { action:'ADD_MATCH_TIME'; seconds:number; onlyWhenBehind?:true }
  | { action:'PARITY_BUFF'; parity:0|1; attack:number; health:number; keyword?:Keyword }
  | { action:'SCHEDULE_PASSENGERS'; turns:number }
  | { action:'SUMMON_PASSENGERS' };

export const GRAY_CORE = {
  station:'dec12-gray-011', passenger:'dec12-gray-012', center:'dec12-gray-018',
  centerToken:'dec12-gray-019', armyToken:'dec12-gray-028', recorder:'dec12-gray-035',
  exileSlotSpell:'dec12-gray-005',
} as const;

/** A discrete card or ability cost (not natural clock ticks or time added by resources). */
export function grayV2CardTimeCost(draft:GameState,owner:PlayerId,ms:number):number{
 return draft.players[owner].field?.cardId==='gray-v2-127'?ms-Math.floor(ms/2000)*1000:ms;
}
export function grayV2BankAdjust(draft:GameState,owner:PlayerId,seconds:number,events:GameEvent[]):void{
 const p=draft.players[owner],f=p.field;if(f?.cardId!=='gray-v2-127')return;
 f.grayV2BankSeconds=(f.grayV2BankSeconds??0)+seconds;
 if(f.grayV2BankSeconds<0||f.grayV2BankSeconds>60){p.field=null;addCardToGraveyard(draft,owner,{cardId:f.cardId,instanceId:f.instanceId},events);draft.clock.remainingMs[owner]=Math.max(0,draft.clock.remainingMs[owner]-180000);emitClockUpdated(draft,events);}
}
export function spendGrayCardTime(draft:GameState, owner:PlayerId, ms:number, events:GameEvent[],cardCast=false):void {
  const payable=cardCast?grayV2CardTimeCost(draft,owner,ms):ms;
  if(cardCast&&payable<ms)grayV2BankAdjust(draft,owner,-Math.floor(ms/2000),events);
  ms=payable;
  const before=draft.clock.remainingMs[owner];
  draft.clock.remainingMs[owner]=Math.max(0,before-Math.max(0,ms));
  if(draft.clock.remainingMs[owner]===before)return;
  emitClockUpdated(draft,events);
  timeBankPayment(draft,owner,before-draft.clock.remainingMs[owner],events);
  for(const member of getBoardMinions(draft.players[owner])) {
    if(member.cardId!==GRAY_CORE.recorder || (member.grayClockReactions??0)>=3)continue;
    member.grayClockReactions=(member.grayClockReactions??0)+1;
    buffCreature(draft,member,1,1,false,undefined,events);
  }
}

export const GRAY_SLOT_PREFIX='gray-slot-';
export function grayFreeReturnSlots(draft:GameState, owner:PlayerId):number[] {
  return getFreeBoardSlots(draft.players[owner]).filter(slot=>isBoardSlotAvailable(draft.players[owner],slot));
}
export function offerGrayPhaseSlotChoice(draft:GameState,events:GameEvent[]):void {
  if(draft.phase!=='PLAYING'||draft.pendingBoardKeepChoice||draft.pendingDrawHandChoice)return;
  const owner=draft.activePlayer;
  const entry=draft.players[owner].phasedOut.find(p=>p.chooseGraySlot && p.turnsRemaining===0);
  if(!entry||!grayFreeReturnSlots(draft,owner).length)return;
  draft.pendingBoardKeepChoice={casterId:owner,playerId:owner,sourceInstanceId:entry.minion.instanceId,
    outcome:'GRAY_PHASE_SLOT',limit:1,casterMustMaximize:true,casterCardId:GRAY_CORE.exileSlotSpell};
  syncActiveClockPlayer(draft);
  emitClockUpdated(draft,events);
}

export function resolveGrayCore(draft:GameState,owner:PlayerId,def:CardDefinition,sourceId:string,
  target:TargetRef|undefined,rule:GrayCoreRule,events:GameEvent[]):void {
  const enemy=getOpponentId(owner), p=draft.players[owner];
  const targetCreature=target?.kind==='MINION'?findMinionOnBoard(draft,target.instanceId)?.minion:undefined;
  const source=()=>findMinionOnBoard(draft,sourceId)?.minion;
  function summon(cardId:string,slot:number) {
    const token=findCardDef(cardId);
    if(token)placeMinionInSlot(draft,owner,token,allocInstanceId(draft),slot,{isToken:true},events);
  }
  switch(rule.action) {
    case 'PHASE': {
      const m=targetCreature??source();
      if(m?.ownerId===owner)phaseCreature(draft,m.instanceId,events,{turns:rule.turns,
        bonusAttack:rule.attack,bonusHealth:rule.health,retryIfBoardFull:true,
        grantOnReturn:rule.keyword,chooseGraySlot:rule.chooseSlot});
      break;
    }
    case 'REMOVE_FIRST_STRIKE':
      if(targetCreature?.ownerId===enemy)targetCreature.grayKeywordRemoval=[...(targetCreature.grayKeywordRemoval??[]),
        {throughTurn:draft.turnNumber,keyword:'FIRST_STRIKE'}];
      break;
    case 'REDUCE_ESTABLISHED':
      for(const m of getBoardMinions(draft.players[enemy]))if(m.enteredBoardAtTurn!==draft.turnNumber){
        m.timedAttackReductions=[...(m.timedAttackReductions??[]),{throughTurn:draft.turnNumber,amount:3}];
      }
      break;
    case 'SCHEDULE_GROUNDING':
    case 'SCHEDULE_PASSENGERS': {
      const grounding=rule.action==='SCHEDULE_GROUNDING';
      (p.scheduledGrayCore??=[]).push({turns:rule.action==='SCHEDULE_PASSENGERS'?rule.turns:1,observedOwner:grounding?enemy:owner,
        sourceCardId:def.id,sourceInstanceId:sourceId,resolve:grounding?'GROUND_FLIERS':'SUMMON_PASSENGERS'});
      break;
    }
    case 'GROUND_FLIERS':
      for(const m of getBoardMinions(draft.players[enemy]))if(hasKeyword(m,'FLYING',draft)){
        m.grayKeywordRemoval=[...(m.grayKeywordRemoval??[]),
          {throughTurn:draft.turnNumber,keyword:'FLYING'}];
      }
      break;
    case 'SUMMON_PASSENGERS':
      for(const slot of grayFreeReturnSlots(draft,owner).slice(0,3))summon(GRAY_CORE.passenger,slot);
      break;
    case 'ADD_MATCH_TIME':
      if(!rule.onlyWhenBehind || draft.clock.remainingMs[owner] < draft.clock.remainingMs[enemy]){
        draft.clock.remainingMs[owner]+=rule.seconds*1000;
        emitClockUpdated(draft,events);
      }
      break;
    case 'PARITY_BUFF': {
      const m=source();
      if(m&&draft.turnNumber%2===rule.parity){
        buffCreature(draft,m,rule.attack,rule.health,false,undefined,events);
        if(rule.keyword&&!m.keywords.includes(rule.keyword))m.keywords.push(rule.keyword);
      }
      break;
    }
    case 'EXILE_TARGET':
      if(targetCreature?.ownerId===owner)exileCreature(draft,targetCreature.instanceId,events);
      break;
    case 'CENTER_TOKEN':
      if(isBoardSlotAvailable(p,3))summon(GRAY_CORE.centerToken,3);
      break;
    case 'TIMED_HEALTH':
      if(targetCreature?.ownerId===owner && !targetCreature.edenStatsLocked && !findCardDef(targetCreature.cardId)?.cannotGainStats){
        buffCreature(draft,targetCreature,0,4,false,undefined,events);
        targetCreature.grayHealthLayers=[...(targetCreature.grayHealthLayers??[]),
          {throughTurn:draft.turnNumber+1,amount:4}];
      }
      break;
    case 'ADD_TURN_TIME':
      draft.clock.turnRemainingMs+=30_000;
      emitClockUpdated(draft,events);
      break;
    case 'PHASE_ARMY': {
      const army=getBoardMinions(p);
      if(!army.length)break;
      p.grayArmyReturnPending=true;
      for(const m of army)phaseCreature(draft,m.instanceId,events,{retryIfBoardFull:true});
      for(const {slotIndex} of army)if(isBoardSlotAvailable(p,slotIndex))summon(GRAY_CORE.armyToken,slotIndex);
      break;
    }
  }
}

export function advanceGrayCoreAtStart(draft:GameState,active:PlayerId,events:GameEvent[]):void {
  // Army tokens are exiled before their originals try to reclaim slots.
  const p=draft.players[active];
  if(p.grayArmyReturnPending){
    delete p.grayArmyReturnPending;
    for(const m of getBoardMinions(p))if(m.cardId===GRAY_CORE.armyToken)exileCreature(draft,m.instanceId,events);
    // If an army token was itself phased, do not let it escape the deadline.
    p.phasedOut=p.phasedOut.filter(entry=>entry.minion.cardId!==GRAY_CORE.armyToken);
  }
  for(const owner of ['player','ai'] as const){
    const current=draft.players[owner];
    if(!current.scheduledGrayCore?.length)continue;
    const next:NonNullable<typeof current.scheduledGrayCore>=[];
    for(const pending of current.scheduledGrayCore){
      if(pending.observedOwner!==active){next.push(pending);continue;}
      if(pending.turns>1){next.push({...pending,turns:pending.turns-1});continue;}
      const def=findCardDef(pending.sourceCardId);
      if(def)resolveGrayCore(draft,owner,def,pending.sourceInstanceId,undefined,{action:pending.resolve},events);
    }
    current.scheduledGrayCore=next;
  }
}
