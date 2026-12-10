import { describe, expect, it } from 'vitest';
import { getAllCards } from '@/engine';
import { canAffordManaCost, createEmptyManaPool, MANA_COLOR_ORDER } from '../mana';

describe('single-color creature costs', () => {
  for (const color of MANA_COLOR_ORDER) {
    it(`requires only ${color} mana at the unchanged printed cost`, () => {
      const creatures = getAllCards().filter(
        (card) => card.type === 'CREATURE' && card.colors.length === 1 && card.colors[0] === color,
      );
      expect(creatures.some((card) => card.cost > 0)).toBe(true);
      for (const { id, cost, manaCost } of creatures) {
        expect(manaCost.generic, id).toBe(0);
        expect(manaCost.colored, id).toEqual(cost === 0 ? {} : { [color]: cost });

        const pool = createEmptyManaPool();
        pool[color] = cost;
        expect(canAffordManaCost(pool, manaCost), id).toBe(true);

        if (cost > 0) {
          const offColor = color === 'RED' ? 'BLUE' : 'RED';
          pool[color]--;
          pool[offColor] = 1;
          expect(canAffordManaCost(pool, manaCost), id).toBe(false);
        }
      }
    });
  }
});
