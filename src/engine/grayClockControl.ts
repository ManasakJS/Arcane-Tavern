import { getRandomCollectibleCards } from './cardRegistry';
import { allocInstanceId } from './effects';
import { nextInt } from './rng';
import { type GameState, type PlayerId } from './types';

export function isGrayAfk(state: GameState, owner: PlayerId): boolean {
  return state.players[owner].timeAfkThisTurn===true||(state.players[owner].grayAfkOwnerTurnsRemaining ?? 0) > 0;
}

export function finishGrayAfkOwnerTurn(draft: GameState, owner: PlayerId): void {
  const player = draft.players[owner];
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
