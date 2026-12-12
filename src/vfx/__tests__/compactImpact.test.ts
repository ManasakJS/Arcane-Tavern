import { afterEach, describe, expect, it, vi } from 'vitest';
import { reactToHeroHit } from '../domCoords';
import { ParticleEngine } from '../particleEngine';

const to = { x: 190, y: 135 };
const heavyImpact = { type: 'IMPACT_BURST', at: to, element: 'fire', intensity: 'heavy' } as const;

afterEach(() => {
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

describe('mobile-web heavy-hit feedback', () => {
  it('keeps the primary strike and avoids a second burst at the same point', () => {
    const engine = new ParticleEngine();
    engine.setCompactCombat(true);
    engine.spawn({ type: 'COLOR_STRIKE', color: 'RED', from: { x: 190, y: 500 }, to, damage: 18 });
    expect(engine.getActiveCount()).toBe(1);
    engine.spawn(heavyImpact);
    expect(engine.getActiveCount()).toBe(1);
    engine.spawn({ ...heavyImpact, at: { x: 230, y: 170 } });
    expect(engine.getActiveCount()).toBe(8);
  });

  it('caps a stand-alone mobile impact but preserves full desktop visuals', () => {
    const engine = new ParticleEngine();
    engine.setCompactCombat(true);
    engine.spawn(heavyImpact);
    expect(engine.getActiveCount()).toBe(7);
    engine.clear();
    engine.setCompactCombat(false);
    engine.spawn(heavyImpact);
    expect(engine.getActiveCount()).toBe(36);
  });

  it('highlights only the struck portrait without translating or scaling it and honors reduced motion', () => {
    let reduced = false;
    vi.stubGlobal('matchMedia', () => ({ matches: reduced }));
    document.body.innerHTML = '<button data-target-kind="HERO" data-target-id="player"></button><button data-target-kind="HERO" data-target-id="ai"></button>';
    const [player, ai] = [...document.querySelectorAll('button')];
    const hit = vi.fn((_keyframes: Keyframe[]) => ({ cancel: vi.fn() }));
    const untouched = vi.fn();
    Object.assign(player, { animate: untouched });
    Object.assign(ai, { animate: hit });
    reactToHeroHit({ kind: 'HERO', playerId: 'ai' });
    expect(hit).toHaveBeenCalledTimes(1);
    expect(untouched).not.toHaveBeenCalled();
    for (const frame of hit.mock.calls[0][0]) {
      expect('translate' in frame || 'transform' in frame || 'scale' in frame).toBe(false);
    }
    reduced = true;
    reactToHeroHit({ kind: 'HERO', playerId: 'ai' });
    expect(hit).toHaveBeenCalledTimes(1);
  });
});
