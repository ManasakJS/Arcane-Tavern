import {
  MAX_MANA_PER_COLOR,
  type ManaColor,
  type ManaCost,
  type ManaPool,
  type PlayerState,
} from './types';

export const MANA_COLOR_ORDER: readonly ManaColor[] = [
  'WHITE',
  'BLUE',
  'BLACK',
  'RED',
  'GREEN',
];

/**
 * Creates a zeroed 5-color ManaPool.
 */
export function createEmptyManaPool(): ManaPool {
  return {
    WHITE: 0,
    BLUE: 0,
    BLACK: 0,
    RED: 0,
    GREEN: 0,
  };
}

/**
 * Shallow-clones a ManaPool.
 */
export function cloneManaPool(pool: ManaPool): ManaPool {
  return {
    WHITE: pool.WHITE,
    BLUE: pool.BLUE,
    BLACK: pool.BLACK,
    RED: pool.RED,
    GREEN: pool.GREEN,
  };
}

/**
 * Returns the permanent mana gained per turn-start mana pick based on the current round:
 * - Rounds 1–9: +1
 * - Rounds 10–19: +2
 * - Rounds 20–29: +3
 * - Rounds 30+: +4
 */
export function getTurnManaGain(roundNumber: number): number {
  if (roundNumber >= 30) return 4;
  if (roundNumber >= 20) return 3;
  if (roundNumber >= 10) return 2;
  return 1;
}

/**
 * Sums total available mana across all 5 colors from a ManaPool or PlayerState.
 */
export function getTotalAvailableMana(poolOrPlayer: ManaPool | PlayerState): number {
  const pool = 'manaPool' in poolOrPlayer ? poolOrPlayer.manaPool : poolOrPlayer;
  return pool.WHITE + pool.BLUE + pool.BLACK + pool.RED + pool.GREEN;
}

/**
 * Checks whether a ManaPool can pay a given ManaCost (plus optional X value).
 */
export function canAffordManaCost(
  pool: ManaPool,
  cost: ManaCost,
  xValue = 0,
): boolean {
  if (!Number.isInteger(xValue) || xValue < 0) {
    return false;
  }

  let remainingTotal = 0;
  for (const color of MANA_COLOR_ORDER) {
    const required = Math.max(0, cost.colored[color] ?? 0);
    if (pool[color] < required) {
      return false;
    }
    remainingTotal += pool[color] - required;
  }

  const effectiveX = cost.hasX ? xValue : 0;
  const genericRequired = Math.max(0, cost.generic) + effectiveX;
  return remainingTotal >= genericRequired;
}

/**
 * Returns the maximum non-negative integer X payable from `pool` for a ManaCost with `hasX`.
 * Returns 0 if `cost.hasX` is false or the base cost cannot be afforded.
 */
export function getMaxAffordableX(pool: ManaPool, cost: ManaCost): number {
  if (!cost.hasX || !canAffordManaCost(pool, cost, 0)) {
    return 0;
  }

  let remainingTotal = 0;
  for (const color of MANA_COLOR_ORDER) {
    const required = Math.max(0, cost.colored[color] ?? 0);
    remainingTotal += pool[color] - required;
  }

  return Math.max(0, remainingTotal - Math.max(0, cost.generic));
}

export interface AutoTapResult {
  manaPool: ManaPool;
  tappedLands: ManaPool;
  spent: ManaPool;
  totalSpent: number;
}

/**
 * Pays a ManaCost (colored requirements first, then generic + X using smart auto-tap
 * that drains the most abundant colors first while preserving priority colors on ties).
 * Throws if `pool` cannot afford the cost.
 */
export function spendManaAutoTap(
  pool: ManaPool,
  tapped: ManaPool,
  cost: ManaCost,
  xValue = 0,
  priorityColors: readonly ManaColor[] = [],
): AutoTapResult {
  if (!canAffordManaCost(pool, cost, xValue)) {
    throw new Error('Cannot afford mana cost');
  }

  const nextPool = cloneManaPool(pool);
  const nextTapped = cloneManaPool(tapped);
  const spent = createEmptyManaPool();
  let totalSpent = 0;

  // 1. Spend colored pip requirements first
  for (const color of MANA_COLOR_ORDER) {
    const req = Math.max(0, cost.colored[color] ?? 0);
    if (req > 0) {
      nextPool[color] -= req;
      nextTapped[color] += req;
      spent[color] += req;
      totalSpent += req;
    }
  }

  // 2. Spend generic + X mana one pip at a time from the highest-remaining pool
  const effectiveX = cost.hasX ? Math.max(0, xValue) : 0;
  let genericRemaining = Math.max(0, cost.generic) + effectiveX;
  const prioritySet = new Set<ManaColor>(priorityColors);

  while (genericRemaining > 0) {
    let bestColor: ManaColor | null = null;
    for (const color of MANA_COLOR_ORDER) {
      const avail = nextPool[color];
      if (avail <= 0) continue;
      if (bestColor === null) {
        bestColor = color;
        continue;
      }
      const bestAvail = nextPool[bestColor];
      if (avail > bestAvail) {
        bestColor = color;
      } else if (avail === bestAvail) {
        // On ties, prefer spending non-priority colors first so deck colors stay open
        const colorIsPriority = prioritySet.has(color);
        const bestIsPriority = prioritySet.has(bestColor);
        if (!colorIsPriority && bestIsPriority) {
          bestColor = color;
        }
      }
    }

    if (!bestColor) {
      throw new Error('Auto-tap failed: insufficient generic mana');
    }

    nextPool[bestColor] -= 1;
    nextTapped[bestColor] += 1;
    spent[bestColor] += 1;
    totalSpent += 1;
    genericRemaining -= 1;
  }

  return {
    manaPool: nextPool,
    tappedLands: nextTapped,
    spent,
    totalSpent,
  };
}

/**
 * Returns a cloned PlayerState with turn-start untap & mana refill applied:
 * - Refills manaPool from maxManaPool (clamped to MAX_MANA_PER_COLOR)
 * - Resets tappedLands and manaPickedThisTurn
 * - Untaps all creatures & relics, clears summoning sickness, resets activatedUsedThisTurn
 */
export function applyTurnStartManaAndUntap(player: PlayerState): PlayerState {
  const refilledPool = createEmptyManaPool();
  const cappedMax = createEmptyManaPool();

  for (const color of MANA_COLOR_ORDER) {
    const val = Math.min(MAX_MANA_PER_COLOR, Math.max(0, player.maxManaPool[color]));
    cappedMax[color] = val;
    refilledPool[color] = val;
  }

  return {
    ...player,
    hero: {
      ...player.hero,
      colors: [...player.hero.colors],
      statuses: { ...player.hero.statuses },
    },
    manaPool: refilledPool,
    maxManaPool: cappedMax,
    tappedLands: createEmptyManaPool(),
    manaPickedThisTurn: false,
    deck: player.deck.map((c) => ({ ...c })),
    hand: player.hand.map((c) => ({ ...c })),
    graveyard: player.graveyard.map((c) => ({ ...c })),
    deckColors: [...player.deckColors],
    board: player.board.map((m) =>
      m
        ? {
            ...m,
            keywords: [...m.keywords],
            tempKeywords: [...m.tempKeywords],
            statuses: { ...m.statuses },
            combatWear: m.combatWear ? { ...m.combatWear } : undefined,
            tapped: false,
            summoningSickness: false,
            activatedUsedThisTurn: false,
          }
        : null,
    ),
    relics: player.relics.map((r) =>
      r
        ? {
            ...r,
            tapped: false,
            activatedUsedThisTurn: false,
          }
        : null,
    ),
  };
}
