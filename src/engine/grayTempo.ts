import { getAllCards } from './cardRegistry';
import { allocEventId,allocInstanceId,chooseFreeBoardSlot,emitManaUpdated,exileCreature,findMinionOnBoard,phaseCreature,putPhasedCreatureBack,recordExiledBoardCard } from './effects';
import type {GameEvent} from './events';
import { getBoardMinions,getFreeBoardSlots } from './positioning';
import {nextInt} from './rng';
import {MAX_MANA_PER_COLOR,type GameState,type PlayerId,type TargetRef} from './types';
import {spendGrayCardTime} from './grayCore';

export type GrayTempoRule='SPEEDRUN_FORFEIT'|'UNPREDICTABLE'|'TIMEWARP'|'SCHEDULE_COIN'|'SCHEDULE_WATCH'|'GROUND'|'FILL_FISH';
const POLICE_PAYMENT=15_000;
export const GRAY_TEMPO_POLICE_COST_MS=POLICE_PAYMENT;
const roll=(draft:GameState, ceiling:number)=>{
  const random=nextInt(draft.rngState,ceiling);
  draft.rngState=random.nextState;
  return random.value;
};

export function resolveGrayTempo(draft:GameState,owner:PlayerId,sourceId:string,
  target:TargetRef|undefined,action:GrayTempoRule,events:GameEvent[]):void {
  const p=draft.players[owner];
  switch(action){
    case 'SPEEDRUN_FORFEIT': {
      const found=findMinionOnBoard(draft,sourceId);
      if(found?.ownerId===owner)found.minion.grayTempoExpiresAtTurn=draft.turnNumber;
      break;
    }
    case 'UNPREDICTABLE':
    case 'TIMEWARP': {
      const found=findMinionOnBoard(draft,sourceId);
      if(found?.ownerId!==owner)break;
      const globalTurns=action==='UNPREDICTABLE'?1+roll(draft,24):3;
      const bonus=action==='TIMEWARP'?3:0;
      // Never put the secret duration in the public phase log/countdown.
      phaseCreature(draft,sourceId,events,{turns:action==='UNPREDICTABLE'?1:globalTurns,
        bonusAttack:bonus,bonusHealth:bonus,retryIfBoardFull:true});
      const publicPhase=events[events.length-1];
      if(action==='UNPREDICTABLE'&&publicPhase?.type==='CREATURE_PHASED_OUT')publicPhase.turns=0;
      const entry=p.phasedOut.find(candidate=>candidate.minion.instanceId===sourceId);
      if(entry){
        entry.grayTempoDueTurn=draft.turnNumber+globalTurns;
        entry.grayTempoSecret=action==='UNPREDICTABLE';
        if(entry.grayTempoSecret)entry.turnsRemaining=0;
      }
      break;
    }
    case 'SCHEDULE_WATCH': {
      const due=draft.turnNumber+2;
      p.scheduledGrayManaTurns=[...(p.scheduledGrayManaTurns??[]),due,due];
      break;
    }
    case 'SCHEDULE_COIN':
      p.scheduledGrayManaTurns=[...(p.scheduledGrayManaTurns??[]),draft.turnNumber+2*(1+roll(draft,10))];
      break;
    case 'GROUND': {
      if(draft.clock.remainingMs[owner]<POLICE_PAYMENT||target?.kind!=='MINION')break;
      const victim=findMinionOnBoard(draft,target.instanceId);
      if(!victim)break;
      spendGrayCardTime(draft,owner,POLICE_PAYMENT,events);
      const throughTurn=draft.turnNumber+(draft.activePlayer===owner?1:0);
      victim.minion.grayKeywordRemoval=[...(victim.minion.grayKeywordRemoval??[]),{throughTurn,keyword:'FLYING'}];
      break;
    }
    case 'FILL_FISH': {
      const pool=getAllCards().filter(card=>!card.retired&&!card.graveyardOnly&&card.rarity!=='LEGENDARY'&&card.name.includes('ปลา'));
      if(!pool.length)break;
      const cards=p.hand;
      while(cards.length<10){
        const pick=pool[roll(draft,pool.length)];
        const fixedManaPip=pick.colors.find(color=>(pick.manaCost.colored[color]??0)>0)??pick.colors[0]??'GENERIC';
        cards.push({instanceId:allocInstanceId(draft),cardId:pick.id,fixedManaPip});
      }
      // No event lists generated identities; authoritative hand projection stays private.
      break;
    }
  }
}

export function forfeitSpeedrunners(draft:GameState,events:GameEvent[]):void {
  for(const owner of ['player','ai'] as const){
    const p=draft.players[owner];
    for(const m of getBoardMinions(p)){
      if(m.grayTempoExpiresAtTurn===draft.turnNumber)exileCreature(draft,m.instanceId,events);
    }
    p.phasedOut=p.phasedOut.filter(entry=>{
      if(entry.minion.grayTempoExpiresAtTurn!==draft.turnNumber)return true;
      recordExiledBoardCard(draft,entry.minion);
      events.push({id:allocEventId(draft),type:'CREATURE_LEFT_BOARD',ownerId:owner,instanceId:entry.minion.instanceId,
        cardId:entry.minion.cardId,destination:'EXILE'});
      return false;
    });
  }
}

export function expireGrayCoins(draft:GameState,events:GameEvent[]):void {
  for(const owner of ['player','ai'] as const){
    const p=draft.players[owner];
    if(p.grayCoinManaThisTurn){
      p.manaPool.GRAY=Math.max(0,p.manaPool.GRAY-p.grayCoinManaThisTurn);
      emitManaUpdated(draft,owner,events);
    }
    delete p.grayCoinManaThisTurn;
  }
}

export function advanceGrayTempo(draft:GameState,events:GameEvent[]):void {
  for(const owner of ['player','ai'] as const){
    const p=draft.players[owner];
    if(p.scheduledGrayManaTurns?.length){
      const pending=p.scheduledGrayManaTurns;
      const due=pending.filter(t=>t===draft.turnNumber).length;
      p.scheduledGrayManaTurns=pending.filter(t=>t>draft.turnNumber);
      const gained=Math.max(0,Math.min(due,MAX_MANA_PER_COLOR-p.manaPool.GRAY));
      if(gained){
        p.manaPool.GRAY+=gained;
        p.grayCoinManaThisTurn=(p.grayCoinManaThisTurn??0)+gained;
        emitManaUpdated(draft,owner,events);
      }
    }
    p.phasedOut=p.phasedOut.filter(entry=>{
      if(entry.grayTempoDueTurn===undefined||entry.grayTempoDueTurn>draft.turnNumber)return true;
      const slots=getFreeBoardSlots(p);
      if(slots.length){
        const slot=entry.grayTempoSecret?chooseFreeBoardSlot(p,entry.minion.slotIndex)!:slots[roll(draft,slots.length)];
        putPhasedCreatureBack(draft,owner,entry,slot,events);
        return false;
      }
      if(!entry.grayTempoSecret)return true;
      recordExiledBoardCard(draft,entry.minion);
      events.push({id:allocEventId(draft),type:'CREATURE_LEFT_BOARD',ownerId:owner,instanceId:entry.minion.instanceId,
        cardId:entry.minion.cardId,destination:'EXILE'});
      return false;
    });
  }
}
