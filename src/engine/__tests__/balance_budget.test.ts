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
    expect(findCardDef('golden_citadel_field')?.activatedAbility).toMatchObject({tapSelf:true,oncePerTurn:true,graveResourceCost:{color:'YELLOW',amount:4}});
    expect(findCardDef('volcanic_caldera_field')?.fieldAura).toMatchObject({kind: 'BURN_AMPLIFY', amount: 1});
    expect(findCardDef('volcanic_burst')?.effects).toContainEqual({type: 'DAMAGE', amount: 5});
    expect(findCardDef('lightning_bolt')?.effects).toContainEqual({type: 'DAMAGE', amount: 3});
    expect(findCardDef('ocean_archipelago_field')?.cost).toBe(3);
    expect(findCardDef('arcane_conduit')?.cost).toBe(3);
  });
});
