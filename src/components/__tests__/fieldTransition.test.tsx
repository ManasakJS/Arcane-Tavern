import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GameEvent } from '@/engine/events';
import type { FieldBiome } from '@/engine/types';
import { FIELD_REVEAL_MS, useFieldTransition } from '../arena3d/FieldTransition';

type Cue = Extract<GameEvent, { type: 'FIELD_PLAYED' }>;
const volcano: Cue = { type:'FIELD_PLAYED', id:'f1', playerId:'player', instanceId:'v', cardId:'volcanic_caldera_field', biome:'VOLCANO' };
const ocean: Cue = { type:'FIELD_PLAYED', id:'f2', playerId:'ai', instanceId:'o', cardId:'ocean_archipelago_field', biome:'OCEAN' };
const renderShift = (reduced = false) => {
  vi.useFakeTimers();
  vi.stubGlobal('matchMedia', () => ({matches:reduced}));
  return renderHook(({player, ai, cue, match}) => useFieldTransition({player, ai, cue, match}),
    {initialProps:{player:'STONE' as FieldBiome, ai:'STONE' as FieldBiome, cue:null as Cue | null, match:'match'}});
};
afterEach(() => {vi.useRealTimers(); vi.unstubAllGlobals();});

describe('Field backdrop transition', () => {
  it('keeps the old backdrop until the build begins, then reveals the new biome without changing actual field timing', () => {
    const { result, rerender } = renderShift();
    rerender({player:'VOLCANO', ai:'STONE', cue:volcano, match:'match'});
    expect(result.current.scene.player).toBe('STONE');
    expect(result.current.shift?.biome).toBe('VOLCANO');
    rerender({player:'VOLCANO', ai:'STONE', cue:null, match:'match'});
    act(() => { vi.advanceTimersByTime(FIELD_REVEAL_MS); });
    expect(result.current.scene.player).toBe('VOLCANO');
    act(() => { vi.advanceTimersByTime(6300); });
    expect(result.current.shift).toBeNull();
  });

  it('does not replay on a snapshot and cancels pending effects when a new match starts', () => {
    const { result, rerender } = renderShift();
    rerender({player:'VOLCANO', ai:'OCEAN', cue:null, match:'match'});
    expect(result.current.scene.ai).toBe('OCEAN');
    expect(result.current.shift).toBeNull();
    rerender({player:'VOLCANO', ai:'OCEAN', cue:ocean, match:'match'});
    expect(result.current.shift?.side).toBe('ai');
    rerender({player:'STONE', ai:'STONE', cue:null, match:'new'});
    act(() => { vi.advanceTimersByTime(6300); });
    expect(result.current.scene).toEqual({player:'STONE', ai:'STONE'});
    expect(result.current.shift).toBeNull();
  });

  it('reveals the new biome without animation under reduced motion', () => {
    const { result, rerender } = renderShift(true);
    rerender({player:'VOLCANO', ai:'STONE', cue:volcano, match:'match'});
    expect(result.current.scene.player).toBe('VOLCANO');
    expect(result.current.shift).toBeNull();
  });
});
