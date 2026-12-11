import { describe, expect, it } from 'vitest';
import { getAllCards } from '@/engine';
import { getCardIllustrationUrl } from '../cardArtRegistry';
import { getLegendarySummon } from '@/vfx/legendarySummon';
import { legendaryVoicePath } from '@/audio/legendaryVoicePaths';

describe('December 11 card media', () => {
  const batch = getAllCards().filter(c => c.id.startsWith('dec11-'));
  it('provides unique art for every registered card in the batch', () => {
    expect(batch.length).toBeGreaterThan(0);
    const urls = batch.map(c => getCardIllustrationUrl(c.id));
    expect(urls.every(Boolean)).toBe(true);
    const copies = batch.filter(c => c.id === 'dec11-blue-069');
    expect(new Set(urls).size).toBe(batch.length - copies.length);
    if (copies.length) expect(getCardIllustrationUrl(copies[0].id)).toBe(getCardIllustrationUrl('dec11-blue-056'));
  });

  it('uses per-card cutouts and summon clips only on Legendary creatures', () => {
    for (const card of batch) {
      const summon = getLegendarySummon(card.id);
      const legendaryCreature = card.type === 'CREATURE' && card.rarity === 'LEGENDARY';
      expect(Boolean(summon?.url)).toBe(legendaryCreature);
      expect(Boolean(legendaryVoicePath(card.id))).toBe(
        legendaryCreature && !!card.collectible && !card.retired,
      );
    }
  });
});
