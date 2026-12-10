import { describe, expect, it } from 'vitest';
import cards from '../../data/cards.json';
import expansion from '../../data/expansion-cards.json';
import glojo from '../../data/glojo-cards.json';
import redRework from '../../data/red-rework-cards.json';
import {
  canAffordManaCost, createEmptyManaPool, getCardDef, getCollectibleCards,
  getMaxAffordableX, getMinimumX, MANA_COLOR_ORDER, spendManaAutoTap,
} from '..';

const rawCards = new Map([...cards, ...glojo, ...expansion, ...redRework].map(card => [card.id, card]));

describe('printed colored casting costs', () => {
  it('uses only the card color for each collectible single-color card of every card type', () => {
    const deckCatalog = getCollectibleCards();
    const coveredColors = new Set();
    const coveredTypes = new Set();
    for (const card of deckCatalog) {
      const raw = rawCards.get(card.id)!;
      if ("activatedAbility" in raw && raw.activatedAbility) {
        expect(card.activatedAbility?.cost, card.id).toEqual(raw.activatedAbility.cost);
      }
      if (card.color === 'COLORLESS' || card.color === 'MULTI') {
        expect(card.manaCost, card.id).toEqual(raw.manaCost);
        continue;
      }

      coveredColors.add(card.color);
      coveredTypes.add(card.type);
      expect(card.manaCost.generic, card.id).toBe(0);
      expect(card.manaCost.colored, card.id).toEqual(card.cost ? { [card.color]: card.cost } : {});
      expect(card.manaCost, card.id).toEqual(getCardDef(card.id).manaCost);

      const rightPool = { ...createEmptyManaPool(), [card.color]: card.cost };
      expect(canAffordManaCost(rightPool, card.manaCost), card.id).toBe(true);
      if (card.cost > 0) {
        const wrongColor = MANA_COLOR_ORDER.find(color => color !== card.color)!;
        const wrongPool = { ...createEmptyManaPool(), [wrongColor]: card.cost };
        expect(canAffordManaCost(wrongPool, card.manaCost), card.id).toBe(false);
      }
    }
    expect([...coveredColors].sort()).toEqual([...MANA_COLOR_ORDER].sort());
    expect([...coveredTypes].sort()).toEqual(['CREATURE', 'FIELD', 'INSTANT', 'SORCERY']);
  });

  it.each([
    ['radiant_aegis_x', 'WHITE', 1, 0],
    ['mind_tide_x', 'BLUE', 2, 0],
    ['blaze_x_invocation', 'RED', 0, 1],
  ] as const)('%s spends only %s mana for X and preserves its original minimum', (id, color, fixedCost, minX) => {
    const { manaCost } = getCardDef(id);
    const wrongColor = MANA_COLOR_ORDER.find(other => other !== color)!;
    const pool = { ...createEmptyManaPool(), [color]: fixedCost + 2, [wrongColor]: 9 };
    expect(manaCost.xColor).toBe(color);
    expect(getMinimumX(manaCost)).toBe(minX);
    expect(getMaxAffordableX(pool, manaCost)).toBe(2);
    expect(canAffordManaCost(pool, manaCost, 3)).toBe(false);
    const paid = spendManaAutoTap(pool, createEmptyManaPool(), manaCost, 2);
    expect(paid?.manaPool[color]).toBe(0);
    expect(paid?.manaPool[wrongColor]).toBe(9);
  });
});
