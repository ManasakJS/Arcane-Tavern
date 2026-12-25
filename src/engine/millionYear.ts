import type { PlayerState } from './types';

export const MILLION_YEAR_AMBER='million-year-041';
export const MILLION_YEAR_AMBER_FEAST='million-year-025';
/** Only the caster's actual Amber instances can be consumed, at most 9 per cast. */
export function millionYearAmberLimit(player:PlayerState):number {
  return Math.min(9,player.graveyard.filter(card=>card.cardId===MILLION_YEAR_AMBER).length);
}

export const MILLION_YEAR_RAPTOR='million-year-035';
export const MILLION_YEAR_RAPTOR_EGG='million-year-token-raptor-egg';
/** Independent directional pseudo-random draw for a pair of live raptor
 * identities. Seeds come from the authoritative game RNG on entry. No
 * repeated viewer/stat read consumes RNG or changes a pair's result.
 * Scope is friendly-only provisionally, pending designer confirmation. */
export function millionYearRaptorPairAttack(seed:number,partnerSeed:number):boolean {
  let n=Math.imul(seed ^ 0x9e3779b9,0x85ebca6b) ^ partnerSeed;
  n=Math.imul(n ^ (n>>>16),0xc2b2ae35);
  return ((n ^ (n>>>13)) & 1)===0;
}
