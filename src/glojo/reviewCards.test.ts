import { describe, expect, it } from 'vitest';
import { getCollectibleCards } from '@/engine';
import { maxCopiesPerCard } from '@/engine/deckRules';
import { filterReviewCards, glojoColors, reviewCards } from './reviewCards';

describe('GLOJO review safety', () => {
  it('matches the 190-card source and all seven color slices', () => {
    expect(reviewCards).toHaveLength(190);
    expect(new Set(reviewCards.map(({ card }) => card.id)).size).toBe(190);
    for (const color of glojoColors) {
      expect(filterReviewCards(color, '', 'GLO-CTL-')).toHaveLength(15);
      expect(filterReviewCards(color, '', 'GLO-CLR-')).toHaveLength(color==='RED'?0:3);
    }
    for (const {card,copyLimit} of reviewCards) {
      expect(card.colors).toEqual([card.color]);
      expect(copyLimit).toBe(maxCopiesPerCard(card.rarity));
      expect(card.collectible).toBe(false);
    }
  });
  it('keeps the original review as a source while the playable registry excludes retired cards and tokens', () => {
    const registered = getCollectibleCards().filter(card => card.id.startsWith('glo-'));
    expect(registered.some(card=>card.id.startsWith('glo-tok-') || card.id.startsWith('glo-echo-') || card.retired)).toBe(false);
    expect(registered.some(card=>card.id==='glo-pdf-yel-archery')).toBe(true);
    const sourceIds = new Set(reviewCards.map(({card})=>card.id));
    expect(registered.every(card=>sourceIds.has(card.id) || card.id.startsWith('glo-pdf-'))).toBe(true);
  });
});
