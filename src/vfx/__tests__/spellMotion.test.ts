import { describe, expect, it, vi } from 'vitest';
import { drawSpellMotion, fieldWavePhase, impactEnvelope, spellWaveBeats, SPELL_MOTION_LIFETIME } from '../spellMotion';
import type { SpellCue } from '../spellShowcase';

function tracingContext() {
  const calls: string[] = [];
  const ctx = new Proxy({}, { get: (_target, name) => {
    if (name === 'createLinearGradient' || name === 'createRadialGradient') return () => ({ addColorStop: vi.fn() });
    return (..._args: unknown[]) => calls.push(String(name));
  }}) as CanvasRenderingContext2D;
  return { ctx, calls };
}

const cue: SpellCue = { at: { x: 270, y: 150 }, from: { x: 560, y: 450 }, kind: 'wave',
  motif: 'fire', glow: '#ff6942', accent: '#fff0ab', core: '#fff0ab', width: 620, scale: 1, delay: 0, seed: 9 };

describe('layered spell motion', () => {
  it('brings the leading edge to each lane in order, and opens the void from the center', () => {
    expect(fieldWavePhase(.30, -1)).toBeGreaterThan(0);
    expect(fieldWavePhase(.30, 1)).toBeLessThan(0);
    expect(fieldWavePhase(.30, -1, true)).toBe(fieldWavePhase(.30, 1, true));
    expect(fieldWavePhase(.30, 0, true)).toBeGreaterThan(0);
  });
  it('keeps one or two focal shapes, with smaller accents and unequal spacing even in Low FX', () => {
    for (const compact of [false, true]) {
      const full = spellWaveBeats(9, compact, false);
      const low = spellWaveBeats(9, compact, true);
      expect(low.length).toBeLessThan(full.length);
      const v = low.map(b => b.size);
      expect(Math.max(...v)).toBeGreaterThan(2.25 * Math.min(...v));
      expect(low.filter(b => b.size >= 1.06)).toHaveLength(compact ? 1 : 2);
      expect(new Set(low.map(b => b.delay)).size).toBe(low.length);
      expect(spellWaveBeats(9, compact, true)).toEqual(low);
    }
  });
  it('expands the pressure crest first, then scatters dust and clears both completely', () => {
    const early = impactEnvelope(.12), later = impactEnvelope(.54), end = impactEnvelope(1);
    expect(early.edge).toBeGreaterThan(later.edge);
    expect(early.dust).toBe(0);
    expect(later.dust).toBeGreaterThan(.5);
    expect(later.radius).toBeGreaterThan(early.radius);
    expect(end.edge).toBe(0);
    expect(end.dust).toBe(0);
  });
  it('adds the broken shock front to a heavy row cast but not an ordinary wave', () => {
    const hard = tracingContext(), soft = tracingContext();
    drawSpellMotion(hard.ctx, { ...cue, impact: 'sweep' }, 420, 'high', false, false);
    drawSpellMotion(soft.ctx, cue, 420, 'high', false, false);
    expect(hard.calls.filter(name => name === 'stroke').length).toBeGreaterThan(0);
    expect(soft.calls).not.toContain('stroke');
  });
  it('draws shaped flames without sprites at the traveling front, not generic ellipse rings', () => {
    const { ctx, calls } = tracingContext();
    drawSpellMotion(ctx, cue, 390, 'high', false, false);
    expect(calls).toContain('bezierCurveTo');
    expect(calls).toContain('clip');
    expect(calls).not.toContain('stroke');
  });
  it('draws an organic curved weave for growth and shields with distinct silhouettes', () => {
    const shield = tracingContext(), growth = tracingContext();
    drawSpellMotion(shield.ctx, { ...cue, kind: 'shield' }, 385, 'high', false, false);
    drawSpellMotion(growth.ctx, { ...cue, kind: 'growth', motif: 'vine' }, 385, 'high', false, false);
    expect(shield.calls).toContain('bezierCurveTo');
    expect(growth.calls).toContain('quadraticCurveTo');
  });
  it('draws a still mark with reduced motion and nothing when the spell has ended', () => {
    const first = tracingContext(), finished = tracingContext();
    drawSpellMotion(first.ctx, cue, 130, 'low', true, true);
    drawSpellMotion(finished.ctx, cue, SPELL_MOTION_LIFETIME, 'high', false, false);
    expect(first.calls.filter(c => c === 'ellipse')).toHaveLength(1);
    expect(first.calls).not.toContain('drawImage');
    expect(first.calls).not.toContain('bezierCurveTo');
    expect(finished.calls).toHaveLength(0);
  });
});
