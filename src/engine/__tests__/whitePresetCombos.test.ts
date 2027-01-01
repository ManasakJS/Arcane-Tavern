import { describe, expect, it } from 'vitest';
import { getAllDecks, getCardDef } from '@/engine';
import { validateDeckSubmission } from '../../../server/deckValidator';

const WHITE = getAllDecks().filter(deck => deck.colors.includes('WHITE'));
const SECOND_COLORS = ['BLACK', 'BLUE', 'GRAY', 'GREEN', 'RED', 'YELLOW'];

describe('White preset identity', () => {
  it('offers eight mono and thirteen dual decks, with all six White partnerships represented', () => {
    expect(WHITE.filter(deck => deck.colors.length === 1)).toHaveLength(8);
    const mixed = WHITE.filter(deck => deck.colors.length === 2);
    expect(mixed).toHaveLength(13);
    expect([...new Set(mixed.flatMap(deck => deck.colors).filter(color => color !== 'WHITE'))].sort()).toEqual(SECOND_COLORS);
  });

  it('keeps all White presets playable with genuine early creatures and no retired cards', () => {
    for (const deck of WHITE) {
      expect(validateDeckSubmission({ deckId: deck.id, cardIds: deck.cardIds }).cardIds, deck.id).toHaveLength(40);
      const cards = deck.cardIds.map(getCardDef);
      expect(cards.every(card => card.collectible && !card.retired), deck.id).toBe(true);
      expect(cards.filter(card => card.type === 'CREATURE' && card.cost <= 3).length, deck.id).toBeGreaterThanOrEqual(8);
    }
  });

  it('locks in key combo packages and legacy IDs', () => {
    const combos: Record<string,string[]> = {
      white_deck: ['dec11-white-056','dec11-white-011','dec11-white-012'],
      variant_white_bellkeep: ['dec11-white-024','dec11-white-038','dec11-white-025','dec11-white-039'],
      variant_white_cleanse: ['dec11-white-062','dec11-white-063','dec11-white-019'],
      variant_white_tofu: ['tofu-campaign-007','tofu-campaign-009','tofu-campaign-010','dec11-white-057','dec11-white-060'],
      variant_white_glass_dome: ['dec11-white-044','dec11-white-010'],
      wu_aegis: ['dec11-blue-035','dec11-blue-042'],
      variant_white_forge_afterlight: ['gbr-v2-red-085','dec11-white-055','dec11-white-062','dec11-white-063'],
    };
    for (const [id, cards] of Object.entries(combos)) {
      expect(WHITE.find(deck => deck.id === id)?.cardIds, id).toEqual(expect.arrayContaining(cards));
    }
  });

  it('keeps at least 22 changed slots between two White presets', () => {
    for (const [i, left] of WHITE.entries()) {
      const counts = new Map<string,number>();
      for (const id of left.cardIds) counts.set(id, (counts.get(id) ?? 0) + 1);
      for (const right of WHITE.slice(i+1)) {
        const remaining = new Map(counts);
        let overlap = 0;
        for (const id of right.cardIds) {
          const qty = remaining.get(id) ?? 0;
          if (qty) { overlap++; remaining.set(id, qty-1); }
        }
        expect(overlap, left.id+' / '+right.id).toBeLessThanOrEqual(18);
      }
    }
  });
});
