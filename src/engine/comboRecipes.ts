import { findCardDef } from './cardRegistry';
import { isCollectionCardVisible } from './deckVisibility';
import { FROST_COMBO_RECIPES } from './frostWave';
import { LEVIATHAN_COMBO, LEVIATHAN_PIECES } from './glojoConfirmed';
import type { CardDefinition } from './types';

export const MIDAS_LETTER_STACK_IDS = [
  'dec13-midas-028',
  'dec13-midas-029',
  'dec13-midas-030',
  'dec13-midas-031',
] as const;

export interface CombineComboRecipeInfo {
  kind: 'COMBINE';
  role: 'INGREDIENT' | 'RESULT';
  /** Other ingredient cards needed alongside this card (empty when role === 'RESULT'). */
  partners: CardDefinition[];
  /** All ingredient cards required for the hand-combine recipe. */
  ingredients: CardDefinition[];
  /** Resulting card created in hand when all ingredients are held together. */
  result: CardDefinition;
}

export interface StackComboRecipeInfo {
  kind: 'STACK';
  /** Ordered stack progression (1 → N). */
  stages: CardDefinition[];
  /** 1-based stage number of this card. */
  currentStage: number;
  maxStage: number;
  nextStage?: CardDefinition;
}

export type CardComboInfo = CombineComboRecipeInfo | StackComboRecipeInfo;

interface RawCombineRecipe {
  ingredientIds: readonly string[];
  resultId: string;
}

const ALL_RAW_COMBINE_RECIPES: readonly RawCombineRecipe[] = [
  ...FROST_COMBO_RECIPES.map(([a, b, resultId]) => ({
    ingredientIds: [a, b] as const,
    resultId,
  })),
  {
    ingredientIds: LEVIATHAN_PIECES,
    resultId: LEVIATHAN_COMBO,
  },
];

function resolveVisibleCard(cardId: string): CardDefinition | undefined {
  const def = findCardDef(cardId);
  if (!def || !isCollectionCardVisible(def)) return undefined;
  return def;
}

function resolveCombineRecipe(raw: RawCombineRecipe): {
  ingredients: CardDefinition[];
  result: CardDefinition;
} | null {
  const result = resolveVisibleCard(raw.resultId);
  if (!result) return null;
  const ingredients: CardDefinition[] = [];
  for (const id of raw.ingredientIds) {
    const def = resolveVisibleCard(id);
    if (!def) return null;
    ingredients.push(def);
  }
  return { ingredients, result };
}

/**
 * Returns active, non-retired hand-combo recipe metadata for a card:
 * - Water/Frost 2-card hand combos (from `FROST_COMBO_RECIPES`)
 * - Leviathan 4-piece hand combo (from `LEVIATHAN_PIECES` → `LEVIATHAN_COMBO`)
 * - Midas Letter 1→4 auto-stacking progression
 * Works bidirectionally for both ingredient cards and combined result cards.
 */
export function getCardComboInfo(cardId: string): CardComboInfo | null {
  const midasIdx = MIDAS_LETTER_STACK_IDS.indexOf(
    cardId as (typeof MIDAS_LETTER_STACK_IDS)[number],
  );
  if (midasIdx >= 0) {
    const stages = MIDAS_LETTER_STACK_IDS.map(resolveVisibleCard).filter(
      (c): c is CardDefinition => Boolean(c),
    );
    if (stages.length === MIDAS_LETTER_STACK_IDS.length) {
      return {
        kind: 'STACK',
        stages,
        currentStage: midasIdx + 1,
        maxStage: stages.length,
        nextStage: stages[midasIdx + 1],
      };
    }
  }

  for (const raw of ALL_RAW_COMBINE_RECIPES) {
    if (raw.resultId === cardId) {
      const resolved = resolveCombineRecipe(raw);
      if (!resolved) continue;
      return {
        kind: 'COMBINE',
        role: 'RESULT',
        partners: [],
        ingredients: resolved.ingredients,
        result: resolved.result,
      };
    }
    if (raw.ingredientIds.includes(cardId)) {
      const resolved = resolveCombineRecipe(raw);
      if (!resolved) continue;
      return {
        kind: 'COMBINE',
        role: 'INGREDIENT',
        partners: resolved.ingredients.filter((c) => c.id !== cardId),
        ingredients: resolved.ingredients,
        result: resolved.result,
      };
    }
  }

  return null;
}

/**
 * True when a card participates in an active hand-combine (as an ingredient)
 * or stackable combo — used to render the UI Combo badge without altering card JSON keywords.
 */
export function hasActiveComboBadge(cardId: string): boolean {
  const info = getCardComboInfo(cardId);
  if (!info) return false;
  return info.kind === 'STACK' || info.role === 'INGREDIENT';
}
