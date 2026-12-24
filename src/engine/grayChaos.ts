import { getRandomCollectibleCards, findCardDef } from './cardRegistry';
import {
  allocEventId, allocInstanceId, chooseFreeBoardSlot, exileCreature, emitClockUpdated,
  phaseCreature, putPhasedCreatureBack,
} from './effects';
import type { GameEvent } from './events';
import { getBoardMinions } from './positioning';
import { nextRandom } from './rng';
import { recordPermanentExile } from './grayTimeline';
import { type GameState, type PlayerId } from './types';

export const GRAY_PUG_ID = 'dec12-gray-053';

function roll(draft:GameState):number {
  const {value,nextState}=nextRandom(draft.rngState);
  draft.rngState=nextState;
  return value;
}

/** Runs after turn-start statuses. Snapshot each zone before movement so Pug
 * cannot leave and return (or receive two rewards) on the same owner turn. */
export function advanceGrayPugs(draft:GameState,ownerId:PlayerId,events:GameEvent[]):void {
  if (draft.phase!=='PLAYING' || draft.activePlayer!==ownerId) return;
  const player=draft.players[ownerId];
  const rabbit='gray-v2-058',cat='dec13-time-004';
  const onBoard=getBoardMinions(player).filter(minion=>[GRAY_PUG_ID,rabbit,cat].includes(minion.cardId));
  const away=player.phasedOut.filter(entry=>entry.grayPugAway && [GRAY_PUG_ID,rabbit,cat].includes(entry.minion.cardId));
  for (const minion of onBoard) {
    if(minion.cardId===cat){
      if(roll(draft)>=.5)continue;
      const take=roll(draft)<.5,returns=roll(draft)<.2;
      if(take&&player.hand.length){const [hit]=player.hand.splice(Math.floor(roll(draft)*player.hand.length),1);recordPermanentExile(draft,ownerId,hit);player.hiddenZoneEpoch=(player.hiddenZoneEpoch??0)+1;}
      if(returns)phaseCreature(draft,minion.instanceId,events,{grayPugAway:true});
      else exileCreature(draft,minion.instanceId,events);
    }else if(roll(draft)<.80)phaseCreature(draft,minion.instanceId,events,{grayPugAway:true});
  }
  for (const entry of away) {
    const m=entry.minion;
    const returns=m.cardId===cat||roll(draft)<(m.cardId===rabbit?.30:.20);
    if(!returns)continue;
    const slot=chooseFreeBoardSlot(player,m.slotIndex);
    if(slot===undefined)continue;
    player.phasedOut=player.phasedOut.filter(candidate=>candidate!==entry);
    putPhasedCreatureBack(draft,ownerId,entry,slot,events);
    grayPugReturnReward(draft,ownerId,m,events);
  }

}

export function grayPugReturnReward(draft:GameState,ownerId:PlayerId,m:import('./types').MinionInstance,events:GameEvent[]):void {
 const player=draft.players[ownerId];
 if(m.cardId===GRAY_PUG_ID&&roll(draft)<(m.grayV2CatScent?.20:.05)){
   const pool=getRandomCollectibleCards().filter(def=>def.rarity==='EPIC'&&!def.graveyardOnly);
   if(pool.length){const def=pool[Math.floor(roll(draft)*pool.length)]!;player.hand.push({instanceId:allocInstanceId(draft),cardId:def.id});player.hiddenZoneEpoch=(player.hiddenZoneEpoch??0)+1;}
 }
 if(m.cardId==='gray-v2-058'){const n=roll(draft);const seconds=n<.70?0:n<.95?30:120;if(seconds){draft.clock.remainingMs[ownerId]+=seconds*1000;emitClockUpdated(draft,events);}}
}
type ChaosCandidate = {zone:'BOARD'|'GRAVE';instanceId:string};
const aliveEligible = (id:string) => {
  const def=findCardDef(id);
  return def?.type==='CREATURE' && def.rarity!=='LEGENDARY';
};
function boardAndGravePool(draft:GameState,ownerId:PlayerId):ChaosCandidate[] {
  const player=draft.players[ownerId];
  return [
    ...getBoardMinions(player).filter(m=>aliveEligible(m.cardId))
      .map(m=>({zone:'BOARD' as const,instanceId:m.instanceId})),
    ...player.graveyard.filter(c=>aliveEligible(c.cardId))
      .map(c=>({zone:'GRAVE' as const,instanceId:c.instanceId})),
  ];
}

function exileChaosGraveCard(draft:GameState,ownerId:PlayerId,candidate:ChaosCandidate,events:GameEvent[]):void {
  const player=draft.players[ownerId];
  const index=player.graveyard.findIndex(c=>c.instanceId===candidate.instanceId);
  if (index<0) return;
  const [card]=player.graveyard.splice(index,1);
  recordPermanentExile(draft,ownerId,card);
  events.push({id:allocEventId(draft),type:'GRAVEYARD_UPDATED',playerId:ownerId,
    count:player.graveyard.length,removedCardIds:[card.cardId]});
}

/** First round is certain; each later failure ends the entire spell. A
 * depleted side does not prevent another roll for the other side. */
export function resolveGreatTimeChaos(draft:GameState,events:GameEvent[]):void {
  const sides=['player','ai'] as const;
  const pools={player:boardAndGravePool(draft,'player'),ai:boardAndGravePool(draft,'ai')};
  if(!pools.player.length&&!pools.ai.length)return;
  // Record only public locations, never the identity of a card in the graveyard.
  const resolved: Extract<GameEvent,{type:'TEMPORAL_CHAOS_RESOLVED'}>={id:allocEventId(draft),type:'TEMPORAL_CHAOS_RESOLVED',waves:[]};
  events.push(resolved);
  for (let probability=1;pools.player.length||pools.ai.length;probability*=.5) {

    if (probability<1 && roll(draft)>=probability) return;
    const wave: (typeof resolved.waves)[number]=[];
    resolved.waves.push(wave);
    for (const side of sides) {
      const pool=pools[side];
      if (!pool.length) continue;
      const [target]=pool.splice(Math.floor(roll(draft)*pool.length),1);
      wave.push(target.zone==='BOARD'?{zone:'BOARD',ownerId:side,instanceId:target.instanceId}:{zone:'GRAVE',ownerId:side});
      if (target.zone==='BOARD') exileCreature(draft,target.instanceId,events);
      else exileChaosGraveCard(draft,side,target,events);
    }
  }
}
