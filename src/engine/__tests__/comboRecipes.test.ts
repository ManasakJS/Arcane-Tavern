import { describe, expect, it } from 'vitest';
import {
  getCardComboInfo,
  hasActiveComboBadge,
  MIDAS_LETTER_STACK_IDS,
} from '../comboRecipes';
import { LEVIATHAN_COMBO, LEVIATHAN_PIECES } from '../glojoConfirmed';

describe('comboRecipes single source of truth', () => {
  it.each([
    ['ccr-blue-033', 'ccr-blue-034', 'ccr-blue-059'],
    ['ccr-blue-049', 'ccr-blue-050', 'ccr-blue-056'],
    ['ccr-blue-096', 'ccr-blue-097', 'ccr-blue-103'],
    ['gbr-v2-blue-100', 'gbr-v2-blue-101', 'gbr-v2-blue-102'],
    ['ccr-blue-124', 'ccr-blue-133', 'ccr-blue-139'],
    ['ccr-blue-132', 'ccr-blue-125', 'ccr-blue-140'],
  ] as const)(
    'resolves active Water/Frost pair %s + %s -> %s bidirectionally',
    (a, b, result) => {
      const infoA = getCardComboInfo(a);
      expect(infoA?.kind).toBe('COMBINE');
      if (infoA?.kind === 'COMBINE') {
        expect(infoA.role).toBe('INGREDIENT');
        expect(infoA.partners.map((c) => c.id)).toEqual([b]);
        expect(infoA.result.id).toBe(result);
      }

      const infoB = getCardComboInfo(b);
      expect(infoB?.kind).toBe('COMBINE');
      if (infoB?.kind === 'COMBINE') {
        expect(infoB.role).toBe('INGREDIENT');
        expect(infoB.partners.map((c) => c.id)).toEqual([a]);
        expect(infoB.result.id).toBe(result);
      }

      const infoRes = getCardComboInfo(result);
      expect(infoRes?.kind).toBe('COMBINE');
      if (infoRes?.kind === 'COMBINE') {
        expect(infoRes.role).toBe('RESULT');
        expect(infoRes.partners).toEqual([]);
        expect(infoRes.ingredients.map((c) => c.id)).toEqual([a, b]);
      }

      expect(hasActiveComboBadge(a)).toBe(true);
      expect(hasActiveComboBadge(b)).toBe(true);
      expect(hasActiveComboBadge(result)).toBe(false);
    },
  );

  it('excludes retired Frost recipes cleanly', () => {
    expect(getCardComboInfo('dec12-blue-023')).toBeNull();
    expect(getCardComboInfo('dec13-frost-004')).toBeNull();
    expect(hasActiveComboBadge('dec12-blue-023')).toBe(false);
  });

  it('resolves Leviathan 4-piece combo forward and reverse', () => {
    const piece = getCardComboInfo(LEVIATHAN_PIECES[0]);
    expect(piece?.kind).toBe('COMBINE');
    if (piece?.kind === 'COMBINE') {
      expect(piece.role).toBe('INGREDIENT');
      expect(piece.partners.map((c) => c.id)).toEqual(LEVIATHAN_PIECES.slice(1));
      expect(piece.result.id).toBe(LEVIATHAN_COMBO);
    }

    const result = getCardComboInfo(LEVIATHAN_COMBO);
    expect(result?.kind).toBe('COMBINE');
    if (result?.kind === 'COMBINE') {
      expect(result.role).toBe('RESULT');
      expect(result.ingredients.map((c) => c.id)).toEqual([...LEVIATHAN_PIECES]);
    }
  });

  it('resolves Midas Letter 1 -> 4 stack progression', () => {
    MIDAS_LETTER_STACK_IDS.forEach((id, idx) => {
      const info = getCardComboInfo(id);
      expect(info?.kind).toBe('STACK');
      if (info?.kind === 'STACK') {
        expect(info.currentStage).toBe(idx + 1);
        expect(info.maxStage).toBe(4);
        expect(info.stages.map((c) => c.id)).toEqual([...MIDAS_LETTER_STACK_IDS]);
        expect(info.nextStage?.id).toBe(MIDAS_LETTER_STACK_IDS[idx + 1]);
      }
      expect(hasActiveComboBadge(id)).toBe(true);
    });
  });

  it('returns null for ordinary non-combo cards', () => {
    expect(getCardComboInfo('iron_golem')).toBeNull();
    expect(hasActiveComboBadge('iron_golem')).toBe(false);
  });
});
