import {potBurialDormant} from './batchNineteen';
import type { CardDefinition, CardInstance, PlayerId } from './types';

type PrintedThreshold = (cardId: string) => number | undefined;

export function soulHarvestThreshold(findDefinition: (cardId: string) => CardDefinition | undefined): PrintedThreshold {
  return cardId => findDefinition(cardId)?.soulHarvestThreshold;
}

export function getSoulHarvestProgress(card: CardInstance, threshold: PrintedThreshold) {
  if(potBurialDormant(card))return undefined;
  const required = threshold(card.cardId);
  if (required === undefined || !Number.isSafeInteger(required) || required < 1) return undefined;
  const souls = Math.min(required, Math.max(0, card.soulHarvestSouls ?? 0));
  return { souls, required, ready: souls === required };
}

/**
 * Resolve only actual creature deaths that reached a graveyard. The caller
 * snapshots the receiving player's original graveyard size before clearing
 * simultaneous deaths. Cards entering in that batch cannot earn from it.
 */
export function awardSoulsForCreatureDeaths(
  graveyard: CardInstance[], priorLength: number, seat: PlayerId, deaths: number, threshold: PrintedThreshold,
): CardInstance[] {
  let next: CardInstance[] | undefined;
  for (let pos = 0; pos < priorLength; pos += 1) {
    const card = graveyard[pos];
    if (!card || (card.graveyardOriginalOwnerId ?? seat) !== seat) continue;
    const progress = getSoulHarvestProgress(card, threshold);
    if (!progress || progress.ready) continue;
    next ??= [...graveyard];
    next[pos] = { ...card, soulHarvestSouls: Math.min(progress.required, progress.souls + deaths) };
  }
  return next ?? graveyard;
}
