import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ParticleEngine } from '@/vfx/particleEngine';
import { ARENA_SURFACE_Y } from './arenaSlotCoords';
import {
  acquireWetTextures,
  CARD_WET_SHELL_FRAGMENT,
  CARD_WET_SHELL_VERTEX,
  clearCardWetRipples,
  computeParabolicArcVelocity,
  DELUGE_BOARD_WET_FRAGMENT,
  DELUGE_CLOUD_FRAGMENT,
  DELUGE_TIDAL_WAVE_FRAGMENT,
  DELUGE_TIDAL_WAVE_VERTEX,
  getCardWetRipples,
  MAX_WET_RIPPLE_SEEDS,
  recordCardWetRipple,
  releaseWetTextures,
  resolveWetEmitterOrigin,
  resolveWetParticleBudget,
  WET_GRAVITY,
  WET_POINTS_FRAGMENT,
  WET_POINTS_VERTEX,
  WET_TEXTURE_PATHS,
} from './wetVfxShaders';

afterEach(() => {
  clearCardWetRipples();
  releaseWetTextures();
});

describe('4-Stage Three.js Wet VFX Pipeline (wetVfxShaders)', () => {
  it('ships valid non-empty PNG textures for water atlas, wet beads map, and wet beads normal map', () => {
    const publicDir = path.resolve(process.cwd(), 'public');
    for (const rel of Object.values(WET_TEXTURE_PATHS)) {
      const fullPath = path.join(publicDir, rel.replace(/^\//, ''));
      expect(fs.existsSync(fullPath)).toBe(true);
      const buf = fs.readFileSync(fullPath);
      expect(buf.length).toBeGreaterThan(1024);
      expect(buf[0]).toBe(0x89);
      expect(buf[1]).toBe(0x50);
      expect(buf[2]).toBe(0x4e);
      expect(buf[3]).toBe(0x47);
    }
  });

  it('Stage 01: resolves near-card splash emitter origin & preset particle budgets', () => {
    const target = { x: 1.2, z: -1.4 };
    const farCaster = { x: -2.5, z: 2.5 };

    const fromCaster = resolveWetEmitterOrigin(farCaster, target);
    expect(Math.hypot(fromCaster.x - target.x, fromCaster.z - target.z)).toBeCloseTo(0.95, 2);
    expect(fromCaster.y).toBeGreaterThan(ARENA_SURFACE_Y + 1.0);

    const fallback = resolveWetEmitterOrigin(null, target);
    expect(fallback.y).toBeGreaterThan(ARENA_SURFACE_Y + 1.0);

    expect(resolveWetParticleBudget('minimal', true)).toBe(0);
    expect(resolveWetParticleBudget('balanced', true)).toBe(110);
    expect(resolveWetParticleBudget('balanced', false)).toBe(56);
    expect(resolveWetParticleBudget('cinematic', true)).toBe(160);
  });

  it('Stage 02: computes exact parabolic gravity arc velocity landing cleanly on target', () => {
    const origin = { x: -0.6, y: ARENA_SURFACE_Y + 1.3, z: -0.4 };
    const aim = { x: 0.2, y: ARENA_SURFACE_Y + 0.08, z: 0.1 };
    const flightT = 0.32;

    const vel = computeParabolicArcVelocity(origin, aim, flightT, WET_GRAVITY);
    // Verify kinematic integration: p(t) = p0 + v*t - 0.5*g*t^2 == aim
    const landX = origin.x + vel.x * flightT;
    const landY = origin.y + vel.y * flightT - 0.5 * WET_GRAVITY * flightT * flightT;
    const landZ = origin.z + vel.z * flightT;

    expect(landX).toBeCloseTo(aim.x, 4);
    expect(landY).toBeCloseTo(aim.y, 4);
    expect(landZ).toBeCloseTo(aim.z, 4);
  });

  it('Stage 03: records & cycles live droplet ripple impact seeds cleanly up to MAX_WET_RIPPLE_SEEDS', () => {
    for (let i = 0; i < MAX_WET_RIPPLE_SEEDS + 2; i += 1) {
      recordCardWetRipple('wet_minion_1', 0.1 + i * 0.1, 0.5, 10 + i * 0.1);
    }
    const state = getCardWetRipples('wet_minion_1');
    expect(state).toBeDefined();
    expect(state!.ripples).toHaveLength(MAX_WET_RIPPLE_SEEDS);
    expect(state!.ripples[0].z).toBeGreaterThan(10);

    clearCardWetRipples('wet_minion_1');
    expect(getCardWetRipples('wet_minion_1')).toBeUndefined();
  });

  it('Stage 04: validates GLSL ES compliance, required wetness/ripple uniforms, and safe texture lifecycle', () => {
    for (const src of [
      WET_POINTS_VERTEX,
      WET_POINTS_FRAGMENT,
      DELUGE_CLOUD_FRAGMENT,
      DELUGE_TIDAL_WAVE_VERTEX,
      DELUGE_TIDAL_WAVE_FRAGMENT,
      DELUGE_BOARD_WET_FRAGMENT,
      CARD_WET_SHELL_VERTEX,
      CARD_WET_SHELL_FRAGMENT,
    ]) {
      expect(src).not.toMatch(/uniform\s+\w+\s+\w+\s*=/);
    }

    expect(DELUGE_BOARD_WET_FRAGMENT).toContain('uBeadsMap');
    expect(DELUGE_BOARD_WET_FRAGMENT).toContain('uBeadsNormalMap');
    expect(DELUGE_BOARD_WET_FRAGMENT).toContain('uWaveProgress');

    expect(WET_POINTS_FRAGMENT).toContain('uAtlas');
    expect(CARD_WET_SHELL_FRAGMENT).toContain('uBeadsMap');
    expect(CARD_WET_SHELL_FRAGMENT).toContain('uBeadsNormalMap');
    expect(CARD_WET_SHELL_FRAGMENT).toContain('uRipples[6]');
    expect(CARD_WET_SHELL_FRAGMENT).toContain('uWetness');

    const tex = acquireWetTextures();
    expect(tex.waterAtlas).toBeDefined();
    expect(tex.wetBeadsMap).toBeDefined();
    expect(tex.wetBeadsNormal).toBeDefined();
    releaseWetTextures();
  });

  it('Full-Board Wet AoE (DELUGE_WET): spawns 2D fallback wave on non-hybrid3d', () => {
    const engine = new ParticleEngine();
    engine.setViewport(1280, 720);
    engine.setQuality('high');
    engine.spawn({ type: 'DELUGE_WET', side: 'ai', targetIds: ['m1', 'm2', 'm3'] });
    expect(engine.getActiveCount()).toBeGreaterThan(15);
  });
});
