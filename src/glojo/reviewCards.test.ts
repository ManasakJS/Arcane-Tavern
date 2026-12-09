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
  it('advertises exactly the complete playable set and never exposes generated tokens to deck building', () => {
    const registered = getCollectibleCards().filter(card => card.id.startsWith('glo-'));
    expect(registered.map(card=>card.id).sort()).toEqual(reviewCards.map(({card})=>card.id).sort());
    expect(registered.some(card=>card.id.startsWith('glo-tok-') || card.id.startsWith('glo-echo-'))).toBe(false);
    for (const {card} of reviewCards) {
      const playable = registered.find(candidate=>candidate.id===card.id);
      expect(playable).toMatchObject({color:card.color,rarity:card.rarity,cost:card.cost});
    }
  });
});
