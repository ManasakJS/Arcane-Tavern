import { getRandomCollectibleCards } from './cardRegistry';
import { allocInstanceId,allocEventId } from './effects';
import type { GameEvent } from './events';
import { nextInt } from './rng';
import { edenBlocksCard } from './whiteEden';
import { type GameState, type PlayerId } from './types';

export function isGrayAfk(state: GameState, owner: PlayerId): boolean {
  if(state.activePlayer===owner&&state.players[owner].grayV2AutoTurn===state.turnNumber)return false;
  return state.players[owner].timeAfkThisTurn===true||(state.players[owner].grayAfkOwnerTurnsRemaining ?? 0) > 0;
}

export function finishGrayAfkOwnerTurn(draft: GameState, owner: PlayerId, events?:GameEvent[]): void {
  const player = draft.players[owner];
  if(player.grayV2BrideAfkTurnsRemaining){
    // Each Altar has its own countdown; legacy matches with only the aggregate
    // countdown still finish safely. The aggregate reflects AI takeover duration.
    const jobs=(player.altars??[]).filter(a=>a?.cardId==='gray-v2-142'&&(a.remaining??0)>0);
    const advance=(left:number,set:(n:number)=>void)=>{
      const next=Math.max(0,left-1),before=player.hand.length;
      set(next);
      if(!next){
        for(const rarity of ['COMMON','RARE','EPIC'] as const){
          const pool=getRandomCollectibleCards().filter(c=>c.type==='CREATURE'&&c.rarity===rarity&&!c.graveyardOnly&&!c.startOfGameContract&&!edenBlocksCard(draft,owner,c.id));
          for(let i=0;i<2&&pool.length;i++){
            const roll=nextInt(draft.rngState,pool.length);draft.rngState=roll.nextState;
            player.hand.push({cardId:pool[roll.value]!.id,instanceId:allocInstanceId(draft),coreWhiteGenericCost:2});
          }
        }
      }
      if(events)events.push({id:allocEventId(draft),type:'GRAY_V2_BRIDE_WORK_PROGRESS',playerId:owner,remaining:next,received:player.hand.length-before,initial:false});
    };
    if(jobs.length){for(const job of jobs)advance(job!.remaining!,n=>{job!.remaining=n;});
      player.grayV2BrideAfkTurnsRemaining=Math.max(...jobs.map(a=>a!.remaining??0));}
    else advance(player.grayV2BrideAfkTurnsRemaining,n=>{player.grayV2BrideAfkTurnsRemaining=n;});
    if(!player.grayV2BrideAfkTurnsRemaining)delete player.grayV2BrideAfkTurnsRemaining;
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
