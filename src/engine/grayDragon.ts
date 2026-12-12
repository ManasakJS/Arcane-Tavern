import {allocEventId,applyDamage,checkHeroDeath,chooseFreeBoardSlot,phaseCreature,putPhasedCreatureBack,resolveDeaths} from './effects';
import type {GameEvent} from './events';
import {getBoardMinions} from './positioning';
import {nextInt} from './rng';
import type {GameState,PlayerId} from './types';

const CLAW_ID='dec12-gray-051';
const amount=8;
const sides=['player','ai'] as const;

export function scheduleGrayDragonClaw(draft:GameState,owner:PlayerId,sourceId:string):void {
  const pick=nextInt(draft.rngState,10);
  draft.rngState=pick.nextState;
  const side=draft.players[owner];
  side.scheduledGrayDragonClaws=[...(side.scheduledGrayDragonClaws??[]),{
    dueTurn:draft.turnNumber+1+pick.value,sourceId,
  }];
}

export function phaseGrayDragonBreath(draft:GameState,events:GameEvent[]):void {
  for(const owner of sides){
    const side=draft.players[owner];
    for(const minion of getBoardMinions(side)){
      phaseCreature(draft,minion.instanceId,events,{turns:8,retryIfBoardFull:true});
      const entry=side.phasedOut.find(x=>x.minion.instanceId===minion.instanceId);
      if(entry)entry.grayDragonReturnTurn=draft.turnNumber+8;
    }
  }
}

export function advanceGrayDragon(draft:GameState,events:GameEvent[]):void {
  if(draft.phase!=='PLAYING')return;
  // Finish phase returns before delayed damage, as with ordinary phased creatures.
  for(const owner of sides){
    const side=draft.players[owner];
    side.phasedOut=side.phasedOut.filter(entry=>{
      if(entry.grayDragonReturnTurn===undefined||entry.grayDragonReturnTurn>draft.turnNumber)return true;
      const slot=chooseFreeBoardSlot(side,entry.minion.slotIndex);
      if(slot===undefined)return true; // Preserve the real instance when no slot is legal yet.
      putPhasedCreatureBack(draft,owner,entry,slot,events);
      return false;
    });
  }
  for(const owner of sides){
    const side=draft.players[owner];
    const queue=side.scheduledGrayDragonClaws;
    if(!queue?.length)continue;
    const due=queue.filter(entry=>entry.dueTurn<=draft.turnNumber);
    side.scheduledGrayDragonClaws=queue.filter(entry=>entry.dueTurn>draft.turnNumber);
    for(const entry of due){
      events.push({id:allocEventId(draft),type:'SCHEDULED_SPELL_IMPACT',cardId:CLAW_ID,playerId:owner});
      const each=sides.flatMap(p=>getBoardMinions(draft.players[p]));
      for(const minion of each){
        applyDamage(draft,owner,entry.sourceId,CLAW_ID,{kind:'MINION',instanceId:minion.instanceId},amount,events);
      }
      resolveDeaths(draft,events);
      checkHeroDeath(draft,events);
      if(draft.winner)return;
    }
  }
}
