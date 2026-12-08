/**
 * Deterministic Mulberry32 PRNG utilities for the pure game engine.
 * All functions are pure and return the next RNG state alongside the generated value.
 */

export interface RandomResult {
  value: number;
  nextState: number;
}

export interface RandomIntResult {
  value: number;
  nextState: number;
}

export interface ShuffleResult<T> {
  items: T[];
  nextState: number;
}

/**
 * Advances a Mulberry32 PRNG state and returns a float in [0, 1).
 */
export function nextRandom(rngState: number): RandomResult {
  const nextState = (rngState + 0x6d2b79f5) | 0;
  let t = Math.imul(nextState ^ (nextState >>> 15), 1 | nextState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return {
    value,
    nextState: nextState >>> 0,
  };
}

/**
 * Advances the PRNG state and returns a deterministic integer in [0, maxExclusive).
 */
export function nextInt(rngState: number, maxExclusive: number): RandomIntResult {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
    throw new Error(`maxExclusive must be a positive integer, received ${maxExclusive}`);
  }
  const { value, nextState } = nextRandom(rngState);
  return {
    value: Math.min(maxExclusive - 1, Math.floor(value * maxExclusive)),
    nextState,
  };
}

/**
 * Returns a new shuffled array using Fisher-Yates without mutating the input array.
 */
export function shuffleWithRng<T>(items: readonly T[], rngState: number): ShuffleResult<T> {
  const result = [...items];
  let currentState = rngState >>> 0;

  for (let i = result.length - 1; i > 0; i--) {
    const step = nextInt(currentState, i + 1);
    currentState = step.nextState;
    const j = step.value;
    const temp = result[i];
    result[i] = result[j];
    result[j] = temp;
  }

  return {
    items: result,
    nextState: currentState,
  };
}
