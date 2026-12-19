import { describe, expect, it } from 'vitest';
import { HEROIC_KNIGHT_DURATION, HEROIC_KNIGHT_ID, knightOathLayout } from '../heroicKnightOath';
import { getLegendarySummon } from '../legendarySummon';

describe('Heroic Knight oath', () => {
  it('reuses the actual Legendary portrait and lasts four seconds', () => {
    expect(HEROIC_KNIGHT_DURATION).toBe(4);
    expect(getLegendarySummon(HEROIC_KNIGHT_ID)?.url).toMatch(/glo-yel-014/);
  });

  it('follows the occupied slot when it can, and fits edge slots', () => {
    const middle = knightOathLayout({x:520,y:470},1280,800,false);
    expect(middle.x).toBe(520);
    expect(middle.y).toBe(486);
    const edge = knightOathLayout({x:16,y:115},390,844,true);
    expect(edge.x - 150*edge.scale).toBeGreaterThanOrEqual(8);
    expect(edge.y - 406*edge.scale).toBeGreaterThanOrEqual(12-1e-9);
    expect(edge.scale).toBeLessThan(middle.scale);
  });
});
