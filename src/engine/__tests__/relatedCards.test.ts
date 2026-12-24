import { describe, expect, it } from 'vitest';
import { getCardRelatedInfo } from '../relatedCards';
import { getCollectibleCards } from '../cardRegistry';

describe('getCardRelatedInfo', () => {
  it('returns two option groups for Vampire Manor with exact tokens and even/odd reward pools', () => {
    const info = getCardRelatedInfo('dec12-black-051');
    expect(info).not.toBeNull();
    expect(info!.groups).toHaveLength(2);

    const [valGroup, evaGroup] = info!.groups;
    expect(valGroup!.direct.map((e) => [e.card.id, e.role, e.count])).toEqual([
      ['manor-v2-058', 'SUMMON', 2],
    ]);
    expect(evaGroup!.direct.map((e) => [e.card.id, e.role, e.count])).toEqual([
      ['manor-v2-059', 'SUMMON', 2],
    ]);

    const expectedEven = getCollectibleCards().filter(
      (c) =>
        !c.retired &&
        c.rarity !== 'LEGENDARY' &&
        c.name.includes('คฤหาสน์แวมไพร์') &&
        c.cost > 0 &&
        c.cost <= 40 &&
        !c.manaCost.hasX &&
        c.cost % 2 === 0 &&
        c.id !== 'dec12-black-051',
    );
    const expectedOdd = getCollectibleCards().filter(
      (c) =>
        !c.retired &&
        c.rarity !== 'LEGENDARY' &&
        c.name.includes('คฤหาสน์แวมไพร์') &&
        c.cost > 0 &&
        c.cost <= 40 &&
        !c.manaCost.hasX &&
        c.cost % 2 === 1 &&
        c.id !== 'dec12-black-051',
    );

    expect(valGroup!.pools).toHaveLength(1);
    expect(valGroup!.pools[0]!.cards).toHaveLength(expectedEven.length);
    expect(valGroup!.pools[0]!.cards.every((c) => c.rarity !== 'LEGENDARY' && c.cost % 2 === 0)).toBe(true);

    expect(evaGroup!.pools).toHaveLength(1);
    expect(evaGroup!.pools[0]!.cards).toHaveLength(expectedOdd.length);
    expect(evaGroup!.pools[0]!.cards.every((c) => c.rarity !== 'LEGENDARY' && c.cost % 2 === 1)).toBe(true);
  });

  it('extracts generic SUMMON_TOKEN, SHUFFLE_RANDOM_NAMED_CARDS, and custom BLACK_MANOR_V2 pools', () => {
    const hire = getCardRelatedInfo('manor-v2-052');
    expect(hire?.groups[0]?.direct.map((e) => [e.card.id, e.role, e.count])).toEqual([
      ['ccr-black-022', 'SUMMON', 2],
    ]);

    const petShop = getCardRelatedInfo('black-v2-123');
    expect(petShop?.groups[0]?.pools[0]?.cards).toHaveLength(6);

    const bloodArmy = getCardRelatedInfo('black-v2-155');
    expect(bloodArmy?.groups[0]?.direct[0]?.card.id).toBe('black-v2-158');

    const storage = getCardRelatedInfo('dec12-black-076');
    expect(storage?.groups[0]?.pools[0]?.cards.length).toBeGreaterThanOrEqual(4);
    expect(storage?.groups[0]?.pools[0]?.cards.every((c) => c.name.includes('ขวด'))).toBe(true);
  });

  it('links Day/Night alternate forms bidirectionally for Valerian and Evangeline', () => {
    const val = getCardRelatedInfo('dec12-black-086');
    expect(val?.groups[0]?.direct).toEqual([
      expect.objectContaining({
        role: 'TRANSFORM',
        card: expect.objectContaining({ id: 'manor-v2-005' }),
      }),
    ]);

    const valDay = getCardRelatedInfo('manor-v2-005');
    expect(valDay?.groups[0]?.direct).toEqual([
      expect.objectContaining({
        role: 'TRANSFORM',
        card: expect.objectContaining({ id: 'dec12-black-086' }),
      }),
    ]);

    const eva = getCardRelatedInfo('dec13-purple-001');
    expect(eva?.groups[0]?.direct[0]?.card.id).toBe('dec13-purple-002');
  });

  it('returns null for cards with no tokens, generated pools, or alternate forms', () => {
    expect(getCardRelatedInfo('iron_golem')).toBeNull();
  });
});
