import { describe, expect, it } from 'vitest';
import { findCardDef } from '@/engine';

describe('card pace budgets', () => {
  it('keeps early haste pressure within its mana bracket', () => {
    for (const [id, maxFlankAttack] of [
      ['ember_goblin', 2],
      ['spark_striker', 2],
      ['cinder_raider', 4],
    ] as const) {
      const card = findCardDef(id)!;
      expect(card.keywords).toContain('HASTE');
      expect((card.attack ?? 0) + (card.positionRule?.attackBonus ?? 0)).toBeLessThanOrEqual(maxFlankAttack);
    }
  });

  it('limits direct damage and repeat mana without disabling the archetypes', () => {
    expect(findCardDef('blaze_x_invocation')?.effects).toContainEqual({type: 'X_DAMAGE', multiplier: 1});
    expect(findCardDef('ember_forge')?.relicAura).toMatchObject({kind: 'END_OF_TURN_DAMAGE', amount: 1});
    expect(findCardDef('volcanic_burst')?.effects).toContainEqual({type: 'DAMAGE', amount: 3});
    expect(findCardDef('lightning_bolt')?.effects).toContainEqual({type: 'DAMAGE', amount: 3});
    expect(findCardDef('mana_geode')?.cost).toBe(3);
    expect(findCardDef('tidal_mana_geode')?.cost).toBe(2);
  });
});
