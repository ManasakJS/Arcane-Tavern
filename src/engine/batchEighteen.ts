import type { CardInstance, FieldInstance, PlayerState } from './types';

export const CANOPY_ID = 'emerald_canopy_field';
export const BLOODY_GRIN_ID = 'dec13-purple-032';
export const FRUIT_IDS = ['ccr-green-125', 'ccr-green-126', 'ccr-green-127'] as const;
export const CANOPY_STEP = 15;
const FRUIT_STAGE_TURNS = 2;

export function ageSeasonalFruit(deck: CardInstance[]): void {
  for (const card of deck) {
    if (card.cardId === FRUIT_IDS[2] || (card.cardId !== FRUIT_IDS[0] && card.cardId !== FRUIT_IDS[1])) continue;
    const turns = (card.fruitTurnsInStage ?? 0) + 1;
    if (turns < FRUIT_STAGE_TURNS) card.fruitTurnsInStage = turns;
    else {
      card.cardId = card.cardId === FRUIT_IDS[0] ? FRUIT_IDS[1] : FRUIT_IDS[2];
      delete card.fruitTurnsInStage;
    }
  }
}

export function canopyFieldLimit(field: FieldInstance, base: number): number {
  return base + (field.cardId === CANOPY_ID ? Math.min(2, Math.floor((field.canopyInfection ?? 0) / CANOPY_STEP)) : 0);
}

export function advanceCanopyInfection(owner: PlayerState): void {
  const field = owner.field;
  if (field?.cardId !== CANOPY_ID) return;
  const previous = canopyFieldLimit(field, 2);
  field.canopyInfection = Math.min(CANOPY_STEP * 2, (field.canopyInfection ?? 0) + 1);
  if (canopyFieldLimit(field, 2) > previous && (owner.fieldAbilityUsesThisTurn?.canopy_thorns ?? 0) === previous) {
    field.tapped = false;
  }
}

export function canopyEnemies(enemy: PlayerState) {
  return enemy.board.flatMap(m => m && m.health > 0 && !m.diveState ? [m] : []);
}
