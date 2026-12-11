import { canAffordManaCost, spendManaAutoTap } from './mana';
import type { ManaColor, ManaCost, ManaPool } from './types';

interface PlannedPlay {
  manaCost: ManaCost;
  x: number;
  score: number;
  addsCreature: boolean;
}

/** Scores a legal own-hand sequence without drawing or sampling either deck. */
export function scoreTwoPlayPlan(
  first: PlannedPlay,
  options: readonly PlannedPlay[],
  pool: ManaPool,
  tapped: ManaPool,
  colors: readonly ManaColor[],
  freeSlots: number,
): number {
  if (!canAffordManaCost(pool,first.manaCost,first.x)) return first.score;
  const remaining = spendManaAutoTap(pool,tapped,first.manaCost,first.x,colors).manaPool;
  const slots = freeSlots - Number(first.addsCreature);
  let followup = 0;
  for (const next of options) {
    if (next===first || (next.addsCreature&&slots<=0)) continue;
    if (canAffordManaCost(remaining,next.manaCost,next.x)) followup=Math.max(followup,next.score);
  }
  return first.score + 0.65 * Math.min(32,followup);
}
