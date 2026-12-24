import { getRandomCollectibleCards } from './cardRegistry';
import { allocInstanceId,allocEventId } from './effects';
import type { GameEvent } from './events';
import { nextInt } from './rng';
import { type GameState, type PlayerId } from './types';

export function isGrayAfk(state: GameState, owner: PlayerId): boolean {
  if(state.activePlayer===owner&&state.players[owner].grayV2AutoTurn===state.turnNumber)return false;
  return (state.players[owner].grayV2BrideAfkTurnsRemaining??0)>0||state.players[owner].timeAfkThisTurn===true||(state.players[owner].grayAfkOwnerTurnsRemaining ?? 0) > 0;
}

export function finishGrayAfkOwnerTurn(draft: GameState, owner: PlayerId, events?:GameEvent[]): void {
  const player = draft.players[owner];
  if(player.grayV2BrideAfkTurnsRemaining){
    const before=player.hand.length;
    player.grayV2BrideAfkTurnsRemaining--;
    if(!player.grayV2BrideAfkTurnsRemaining){delete player.grayV2BrideAfkTurnsRemaining;for(const rarity of ['COMMON','RARE','EPIC'] as const){
      const pool=getRandomCollectibleCards().filter(c=>c.type==='CREATURE'&&c.rarity===rarity);if(!pool.length)continue;
      const roll=nextInt(draft.rngState,pool.length);draft.rngState=roll.nextState;const card=pool[roll.value]!;
      player.hand.push({cardId:card.id,instanceId:allocInstanceId(draft),fixedManaPip:card.colors.find(c=>(card.manaCost.colored[c]??0)>0)??card.colors[0]??'GENERIC'});
    }}
    if(events)events.push({id:allocEventId(draft),type:'GRAY_V2_BRIDE_WORK_PROGRESS',playerId:owner,remaining:player.grayV2BrideAfkTurnsRemaining??0,received:player.hand.length-before,initial:false});
  }
  const remaining = player.grayAfkOwnerTurnsRemaining;
  if (!remaining) return;
  if (remaining > 1) {
    player.grayAfkOwnerTurnsRemaining = remaining - 1;
    return;
  }

  delete player.grayAfkOwnerTurnsRemaining;
  const creatures = getRandomCollectibleCards().filter(card => card.type === 'CREATURE' && !card.graveyardOnly);
  for (const rarity of ['EPIC', 'RARE'] as const) {
    const pool = creatures.filter(card => card.rarity === rarity);
    if (!pool.length) continue;
    const roll = nextInt(draft.rngState, pool.length);
    draft.rngState = roll.nextState;
    const card = pool[roll.value]!;
    const fixedManaPip = card.colors.find(color => (card.manaCost.colored[color] ?? 0) > 0) ?? 'GENERIC';
    // Do not emit an event with the generated card ID; only the owner's projection has the hand.
    player.hand.push({ instanceId: allocInstanceId(draft), cardId: card.id, fixedManaPip });
  }
}
