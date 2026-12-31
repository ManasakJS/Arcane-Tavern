import { describe, expect, it } from 'vitest';
import { getAllDecks, getCardDef } from '../cardRegistry';

const decks = getAllDecks();
const combos = {
  variant_blue_codex: ['dec11-blue-016', 'dec11-blue-043', 'dec11-blue-037', 'dec11-blue-038'],
  variant_blue_rebound: ['ccr-blue-071', 'dec11-blue-027', 'dec11-blue-032'],
  variant_blue_waterblades: ['dec11-blue-047', 'ccr-blue-050', 'dec11-blue-014', 'dec11-blue-035', 'ccr-blue-084', 'gbr-v2-blue-162'],
  variant_blue_fusion: ['ccr-blue-124', 'ccr-blue-133', 'ccr-blue-125', 'ccr-blue-132'],
  variant_green_hydra: ['dec11-grn-hydra-egg', 'dec11-grn-twinhead-hydra', 'dec13-green-012', 'glo-pdf-grn-hydra-onslaught'],
  variant_green_quills: ['stampede_rhino', 'ccr-green-149', 'dec11-grn-king-hedgehog'],
  variant_green_venom: ['venomfang_stalker', 'dec13-green-004'],
  variant_red_forgedeath: ['gbr-v2-red-085', 'gbr-v2-red-073', 'gbr-v2-red-104', 'gbr-v2-red-110'],
  variant_yellow_artillery: ['glo-pdf-yel-execution', 'glo-pdf-yel-catapult-crew', 'glo-pdf-yel-war-prep'],
  variant_white_cleanse: ['dec11-white-019', 'dec11-white-062', 'dec11-white-063', 'dec11-white-031'],
  yellow_deck: ['golden_citadel_field', 'dec12-yellow-035'],
  variant_black_pestilence: ['dec12-black-042', 'dec12-black-012', 'dec12-black-024', 'dec12-black-022', 'dec12-black-014', 'black-v2-103'],
  variant_black_manor: ['dec12-black-044', 'manor-v2-025', 'dec12-black-051', 'manor-v2-009', 'dec12-black-086', 'dec13-purple-001'],
  variant_black_ossuary: ['dec12-black-002', 'dec12-black-012', 'dec12-black-020', 'ccr-black-058', 'dec12-black-031', 'dec12-black-036'],
  variant_black_green_bloodtrail: ['glo-grn-002', 'dec12-black-020', 'ccr-green-085', 'ccr-green-149'],
  variant_blue_black_frozen_rites: ['dec11-blue-014', 'dec11-blue-015', 'ccr-black-075', 'dec12-black-022'],
  variant_yellow_black_skeletal_bastion: ['ex-multi-003', 'glo-yel-003', 'glo-ctl-yel-05', 'ccr-black-058', 'dec12-black-022'],
  variant_white_black_lifedrain: ['ccr-black-018', 'dec12-black-017', 'dec11-white-007', 'dec12-black-020', 'core-white-v2-080'],
  variant_gray_phasing: ['gray-v2-018', 'dec12-gray-003', 'dec12-gray-008', 'dec12-gray-022', 'gray-v2-103'],
  variant_gray_clockbank: ['gray-v2-127', 'gray-v2-013', 'dec13-time-001', 'dec12-gray-032'],
  variant_gray_train: ['gray-v2-125', 'gray-v2-103', 'gray-v2-021', 'dec12-gray-003'],
  variant_gray_seconds: ['gray-v2-015', 'gray-v2-017', 'gray-v2-033', 'dec12-gray-001', 'dec13-time-007'],
  variant_white_gray_sky: ['gray-v2-115', 'dec11-white-011', 'dec13-eden-044', 'dec11-white-012'],
  variant_blue_green_bulwark: ['ancient_treant_wall', 'ccr-blue-073', 'dec11-blue-058'],
  variant_green_white_tall: ['ex-multi-023', 'glo-grn-029', 'stampede_rhino'],
  variant_yellow_white_walls: ['glo-ctl-yel-05', 'dec11-white-038', 'dec11-white-039', 'dec11-white-055'],
  variant_blue_gray_snowball: ['dec11-blue-060', 'dec11-blue-011', 'dec11-blue-043'],
} as const;

const counts = (ids: readonly string[]) => ids.reduce<Record<string, number>>((seen, id) => {
  seen[id] = (seen[id] ?? 0) + 1;
  return seen;
}, {});

describe('combo-driven preset refresh', () => {
  it.each(Object.entries(combos))('keeps the advertised %s combo playable from its list', (id, core) => {
    const deck = decks.find(d => d.id === id);
    expect(deck?.cardIds).toEqual(expect.arrayContaining([...core]));
    expect(deck?.descriptionEn?.trim()).toBeTruthy();
    expect(core.every(cardId => getCardDef(cardId).collectible && !getCardDef(cardId).retired)).toBe(true);
  });

  it('keeps same-color variants meaningfully distinct, counting actual copies', () => {
    for (const [i, a] of decks.entries()) {
      const left = counts(a.cardIds);
      for (const b of decks.slice(i + 1)) {
        if (a.colors.length !== b.colors.length || !a.colors.every(color => b.colors.includes(color))) continue;
        const right = counts(b.cardIds);
        const shared = Object.entries(left).reduce((n, [id, copies]) => n + Math.min(copies, right[id] ?? 0), 0);
        expect(shared, a.id + ' / ' + b.id).toBeLessThanOrEqual(22);
      }
    }
  });

  it('keeps early creatures available regardless of which color a pilot opens with', () => {
    for (const deck of decks) {
      const cards = deck.cardIds.map(getCardDef);
      expect(cards.filter(c => c.type === 'CREATURE').length, deck.id).toBeGreaterThanOrEqual(20);
      for (const color of deck.colors) {
        const early = cards.filter(c => c.color === color && c.type === 'CREATURE' && c.cost <= 3);
        expect(early.length, deck.id + ' / ' + color).toBeGreaterThanOrEqual(4);
      }
    }
  });
});
