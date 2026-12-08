import { describe, expect, it } from 'vitest';
import { ALL_COLOR_ATTACK_COLORS } from '../colorCombat';
import { getStrikeMote, getStrikeMoteCount } from '../strikeParticles';

describe('polished impact motes', () => {
  it('fades each color (including MULTI) in and out without popping at the start or end', () => {
    for (const color of ALL_COLOR_ATTACK_COLORS) {
      const start = getStrikeMote(color, 0, 13, 170, 0);
      const middle = getStrikeMote(color, 0, 13, 170, .42);
      const finish = getStrikeMote(color, 0, 13, 170, 1);
      expect(start.alpha).toBe(0);
      expect(middle.alpha).toBeGreaterThan(.3);
      expect(finish.alpha).toBe(0);
      expect(Math.hypot(middle.x,middle.y)).toBeGreaterThan(Math.hypot(start.x,start.y));
    }
  });

  it('staggers lifetimes and keeps the low FX mode lighter', () => {
    expect(getStrikeMote('RED', 7, 15, 170, .07).alpha)
      .toBeLessThan(getStrikeMote('RED', 0, 15, 170, .07).alpha);
    expect(getStrikeMoteCount(7, true)).toBeLessThan(getStrikeMoteCount(7, false));
    expect(getStrikeMoteCount(7, false)).toBeGreaterThan(getStrikeMoteCount(2, false));
  });
});
