import { getRandomCollectibleCards, findCardDef } from './cardRegistry';
import {
  allocEventId, allocInstanceId, chooseFreeBoardSlot, exileCreature,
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
  const onBoard=getBoardMinions(player).filter(minion=>minion.cardId===GRAY_PUG_ID);
  const away=player.phasedOut.filter(entry=>entry.grayPugAway && entry.minion.cardId===GRAY_PUG_ID);
  const reward=()=>{
    // This is a separate roll, even when movement succeeds or has no legal slot.
    if (roll(draft)>=(getBoardMinions(player).some(m=>m.cardId==='dec13-time-004')?0.25:0.05)) return;
    const pool=getRandomCollectibleCards().filter(def=>def.rarity==='EPIC'&&!def.graveyardOnly);
    if (!pool.length) return;
    const def=pool[Math.floor(roll(draft)*pool.length)];
    // Nothing was drawn from the deck. Online only the authoritative owner's
    // hand knows the generated card, exactly like other generated rewards.
    player.hand.push({instanceId:allocInstanceId(draft),cardId:def.id});
  };

  for (const minion of onBoard) {
    if (roll(draft)<.80) phaseCreature(draft,minion.instanceId,events,{grayPugAway:true});
    reward();
  }
  for (const entry of away) {
    if (roll(draft)<.20) {
      const slot=chooseFreeBoardSlot(player,entry.minion.slotIndex);
      if (slot!==undefined) {
        player.phasedOut=player.phasedOut.filter(candidate=>candidate!==entry);
        putPhasedCreatureBack(draft,ownerId,entry,slot,events);
      }
      // A failed placement is neither a death nor loss. Try on a future owner turn.
    }
    reward();
  }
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
