import { describe, expect, it } from 'vitest';
import { createMatch, getCardDef } from '@/engine';
import { placeMinionInSlot } from '@/engine/effects';
import { ERESA_DAY, ERESA_NIGHT, syncEresaForms } from '@/engine/glojoConfirmed';
import { eresaShifts } from '../eresaShift';

function create() {
  return createMatch({ aiDeckId: 'green_deck', playerDeckId: 'variant_black_manor', aiDifficulty: 'normal', seed: 13 }).state;
}
describe('Eresa transformation effect', () => {
  it('detects both transformation directions on either side, without changing game state', () => {
    const day = create();
    for (const side of ['player', 'ai'] as const) placeMinionInSlot(day, side, getCardDef(ERESA_DAY), side, 0);
    const night = structuredClone(day);
    night.timeOfDay = 'NIGHT';
    expect(syncEresaForms(night)).toBe(true);
    const snapshot = structuredClone(night);
    expect(eresaShifts(day, night)).toEqual([
      { instanceId: 'player', intoNight: true }, { instanceId: 'ai', intoNight: true },
    ]);
    expect(night).toEqual(snapshot);
    const restored = structuredClone(night);
    restored.timeOfDay = 'DAY';
    expect(syncEresaForms(restored)).toBe(true);
    expect(eresaShifts(night, restored)).toEqual([
      { instanceId: 'player', intoNight: false }, { instanceId: 'ai', intoNight: false },
    ]);
    expect(eresaShifts(restored, structuredClone(restored))).toEqual([]);
  });
  it('does not trigger on first load, a different match, a summon, or a removal', () => {
    const empty = create(), summoned = structuredClone(empty);
    placeMinionInSlot(summoned, 'player', getCardDef(ERESA_NIGHT), 'summon', 0);
    expect(eresaShifts(null, summoned)).toEqual([]);
    expect(eresaShifts(empty, summoned)).toEqual([]);
    expect(eresaShifts(summoned, empty)).toEqual([]);
    const next = { ...structuredClone(summoned), matchId: 'other-match', timeOfDay: 'DAY' as const };
    expect(syncEresaForms(next)).toBe(true);
    expect(eresaShifts(summoned, next)).toEqual([]);
  });
});
