import { describe, expect, it } from 'vitest';
import manor from '@/data/dec13-purple-manor-cards.json';
import pain from '@/data/dec13-purple-pain-cards.json';
import { getCardIllustrationUrl } from '../cardArtRegistry';
import { getLegendarySummonArtwork } from '@/vfx/legendarySummon';

describe('Dec 13 Purple primary card artwork', () => {
  const cards = [...manor, ...pain];
  it('uses distinct artwork for all 38 entries, including tokens and the alternate form', () => {
    expect(cards).toHaveLength(38);
    const urls = cards.map(card => getCardIllustrationUrl(card.id, { fitted: true }));
    for (const [index,url] of urls.entries()) {
      expect(url,cards[index].id).toMatch(new RegExp(cards[index].id+'(?:\\.fitted)?\\.webp$'));
    }
    expect(new Set(urls).size).toBe(38);
  });
  it.each(['dec13-purple-001', 'dec13-purple-002', 'dec13-purple-018'])(
    'keeps the existing transparent Legendary summon cutout separate: %s', id => {
      expect(getLegendarySummonArtwork(id)).toContain('/legendary-art/');
      expect(getLegendarySummonArtwork(id)).not.toEqual(getCardIllustrationUrl(id, { fitted: true }));
    },
  );
});
