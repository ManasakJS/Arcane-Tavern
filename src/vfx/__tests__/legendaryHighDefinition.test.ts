import { describe, expect, it } from 'vitest';
import { getAllCards } from '@/engine';
import {
  getLegendarySummon, legendaryRenderBudget, shockwaveBands, LEGENDARY_SUMMON_DURATION,
} from '../legendarySummon';

describe('High-definition summon effects', () => {
  it('adds a personal elemental palette and at least two staggered waves to every legendary creature', () => {
    const cards = getAllCards().filter(c => c.rarity === 'LEGENDARY' && c.type === 'CREATURE');
    expect(cards.length).toBeGreaterThan(30);
    for (const card of cards) {
      const fx = getLegendarySummon(card.id)!;
      expect(fx.url, card.id).toBeDefined();
      const bands = shockwaveBands(fx, .53, 110, legendaryRenderBudget('high', false, false));
      expect(bands.length, card.id).toBeGreaterThanOrEqual(3);
      expect(new Set(bands.map(b => b.radius)).size).toBe(bands.length);
      expect(bands.every(b => b.alpha > 0 && b.alpha <= 1 && b.radius > 0)).toBe(true);
    }
  });

  it('uses both colors on mixed creatures and distinguishes elemental wave shapes', () => {
    const budget = legendaryRenderBudget('high', false, false);
    const mixed = getLegendarySummon('bloodflame_reaver')!;
    const bands = shockwaveBands(mixed, .48, 100, budget);
    expect(new Set(bands.map(b => b.style.key))).toEqual(new Set(mixed.styles.map(s => s.key)));
    const elemental = (id:string) => shockwaveBands(getLegendarySummon(id)!, .48, 100, budget)[0].style.ripple;
    expect(elemental('red-rework-phoenix')).not.toEqual(elemental('glo-grn-014'));
  });

  it('bounds mobile and low-FX work and draws no bonus waves in reduced motion', () => {
    const fx = getLegendarySummon('glo-grn-014')!;
    const desktop = legendaryRenderBudget('high', false, false);
    const mobile = legendaryRenderBudget('high', true, false);
    const low = legendaryRenderBudget('low', true, false);
    const reduced = legendaryRenderBudget('high', true, true);
    expect(mobile.samples).toBeLessThan(desktop.samples);
    expect(mobile.spriteResolution).toBeLessThan(desktop.spriteResolution);
    expect(low.sparks).toBeLessThan(mobile.sparks);
    expect(low.spriteResolution).toBeLessThan(mobile.spriteResolution);
    expect(shockwaveBands(fx, .53,100, low)).toHaveLength(1);
    expect(shockwaveBands(fx, .53,100, reduced)).toEqual([]);
    expect(shockwaveBands(fx, 0,100, desktop)).toEqual([]);
    expect(shockwaveBands(fx, LEGENDARY_SUMMON_DURATION,100, desktop)).toEqual([]);
  });
});
