import type { CardRarity } from './types';

export const MAX_COPIES_BY_RARITY: Readonly<Record<CardRarity, number>> = {
  COMMON: 4,
  RARE: 3,
  EPIC: 2,
  LEGENDARY: 1,
};

export function maxCopiesPerCard(rarity: CardRarity | undefined): number {
  return MAX_COPIES_BY_RARITY[rarity ?? 'COMMON'];
}
