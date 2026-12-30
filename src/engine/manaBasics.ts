import type { ManaColor, ManaPool } from './types';

export const MANA_COLOR_ORDER: readonly ManaColor[] = [
  'YELLOW',
  'WHITE',
  'BLUE',
  'BLACK',
  'RED',
  'GREEN',
  'GRAY',
];

/**
 * Creates a zeroed 7-color ManaPool.
 */
export function createEmptyManaPool(): ManaPool {
  return {
    YELLOW: 0,
    WHITE: 0,
    BLUE: 0,
    BLACK: 0,
    RED: 0,
    GREEN: 0,
    GRAY: 0,
  };
}

/**
 * Shallow-clones a 7-color ManaPool.
 */
export function cloneManaPool(pool: Partial<ManaPool>): ManaPool {
  return {
    YELLOW: pool.YELLOW ?? 0,
    WHITE: pool.WHITE ?? 0,
    BLUE: pool.BLUE ?? 0,
    BLACK: pool.BLACK ?? 0,
    RED: pool.RED ?? 0,
    GREEN: pool.GREEN ?? 0,
    GRAY: pool.GRAY ?? 0,
  };
}
