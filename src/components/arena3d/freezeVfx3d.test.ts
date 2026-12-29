import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ParticleEngine } from '@/vfx/particleEngine';
import { ARENA_SURFACE_Y, CARD_DEPTH, CARD_THICKNESS, CARD_WIDTH } from './arenaSlotCoords';
import {
  acquireFreezeTextures,
  BLIZZARD_BOARD_FROST_FRAGMENT,
  BLIZZARD_VORTEX_FRAGMENT,
  CARD_FROST_SHELL_FRAGMENT,
  CARD_FROST_SHELL_VERTEX,
  clearCardFreezeContacts,
  computeSlotWaveTriggerTime,
  fillWindRibbonPositions,
  FREEZE_POINTS_FRAGMENT,
  FREEZE_POINTS_VERTEX,
  FREEZE_TEXTURE_PATHS,
  getCardFreezeContacts,
  MAX_FROST_CONTACT_SEEDS,
  recordCardFreezeContact,
  releaseFreezeTextures,
  resolveBlizzardZoneLayout,
  resolveFreezeEmitterOrigin,
  resolveFreezeParticleBudget,
  sampleCurlWind,
  testCardSurfaceCollision,
  WIND_RIBBON_FRAGMENT,
  WIND_RIBBON_VERTEX,
  WIND_RIBBON_VERTS,
} from './freezeVfxShaders';

afterEach(() => {
  clearCardFreezeContacts();
  releaseFreezeTextures();
});

describe('4-Stage Three.js Freeze VFX Pipeline (freezeVfxShaders)', () => {
  it('ships valid non-empty WebP textures for snowflake atlas, frost map, and frost normal map', () => {
    const publicDir = path.resolve(process.cwd(), 'public');
    for (const rel of Object.values(FREEZE_TEXTURE_PATHS)) {
      const fullPath = path.join(publicDir, rel.replace(/^\//, ''));
      expect(fs.existsSync(fullPath)).toBe(true);
      const buf = fs.readFileSync(fullPath);
      expect(buf.length).toBeGreaterThan(1024);
      // Verify WebP RIFF....WEBP magic signature
      expect(buf.subarray(0, 4).toString('ascii')).toBe('RIFF');
      expect(buf.subarray(8, 12).toString('ascii')).toBe('WEBP');
    }
  });

  it('Stage 01: anchors emitter cleanly above & upstream of target card with diagonal fallback & preset budgets', () => {
    const target = { x: 1.5, z: -1.4 };
    const farCaster = { x: -2.2, z: 2.8 };

    const fromCaster = resolveFreezeEmitterOrigin(farCaster, target);
    const horizDist = Math.hypot(fromCaster.x - target.x, fromCaster.z - target.z);
    // Clamped near-card (~1.25u) instead of starting far away across the board, while preserving incoming direction
    expect(horizDist).toBeCloseTo(1.25, 2);
    expect(fromCaster.x).toBeLessThan(target.x);
    expect(fromCaster.z).toBeGreaterThan(target.z);
    expect(fromCaster.y).toBeGreaterThan(ARENA_SURFACE_Y + 1.0);

    // Null or near-identical source falls back to near-card diagonal winter gust
    const fallback = resolveFreezeEmitterOrigin(null, target);
    expect(fallback.x).toBeLessThan(target.x - 0.8);
    expect(fallback.z).toBeLessThan(target.z - 0.3);
    const sameSpotFallback = resolveFreezeEmitterOrigin({ x: target.x + 0.1, z: target.z }, target);
    expect(sameSpotFallback.x).toBeLessThan(target.x - 0.8);

    expect(resolveFreezeParticleBudget('minimal', true)).toBe(0);
    expect(resolveFreezeParticleBudget('balanced', true)).toBe(150);
    expect(resolveFreezeParticleBudget('balanced', false)).toBe(75);
    expect(resolveFreezeParticleBudget('cinematic', true)).toBe(220);
  });

  it('Stage 02: evaluates smooth, finite, time-varying 3D curl turbulence wind vector field', () => {
    const a = { x: 0, y: 0, z: 0 };
    const b = { x: 0, y: 0, z: 0 };
    sampleCurlWind(0.5, 0.8, -0.7, 0.25, a);
    sampleCurlWind(0.5, 0.8, -0.7, 1.05, b);

    for (const v of [a.x, a.y, a.z, b.x, b.y, b.z]) {
      expect(Number.isFinite(v)).toBe(true);
    }
    expect(Math.hypot(a.x, a.y, a.z)).toBeGreaterThan(0.05);
    expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)).toBeGreaterThan(0.05);
  });

  it('Stage 03: detects exact 3D card OBB surface hits (upright & tapped) and stores UV contact seeds', () => {
    const cardTopY = ARENA_SURFACE_Y + CARD_THICKNESS;

    // Direct center hit
    const centerHit = testCardSurfaceCollision(
      0, cardTopY + 0.02, 0,
      0, 0, cardTopY, 0, CARD_WIDTH, CARD_DEPTH,
    );
    expect(centerHit.hit).toBe(true);
    expect(centerHit.u).toBeCloseTo(0.5, 3);
    expect(centerHit.v).toBeCloseTo(0.5, 3);

    // Too high above card -> miss
    const highMiss = testCardSurfaceCollision(
      0, cardTopY + 0.4, 0,
      0, 0, cardTopY, 0, CARD_WIDTH, CARD_DEPTH,
    );
    expect(highMiss.hit).toBe(false);

    // Outside card X bounds -> miss
    const sideMiss = testCardSurfaceCollision(
      CARD_WIDTH, cardTopY + 0.02, 0,
      0, 0, cardTopY, 0, CARD_WIDTH, CARD_DEPTH,
    );
    expect(sideMiss.hit).toBe(false);

    // Tapped rotated card hit inside rotated corner
    const rotHit = testCardSurfaceCollision(
      0.15, cardTopY + 0.01, -0.1,
      0, 0, cardTopY, -0.25, CARD_WIDTH, CARD_DEPTH,
    );
    expect(rotHit.hit).toBe(true);
    expect(rotHit.u).toBeGreaterThan(0);
    expect(rotHit.u).toBeLessThan(1);

    // Contact seed bridge caps cleanly at MAX_FROST_CONTACT_SEEDS
    for (let i = 0; i < 10; i += 1) {
      recordCardFreezeContact('minion_1', i * 0.1, 0.5, 1000 + i * 20);
    }
    const contacts = getCardFreezeContacts('minion_1');
    expect(contacts).toBeDefined();
    expect(contacts!.seedCount).toBe(MAX_FROST_CONTACT_SEEDS);
    clearCardFreezeContacts('minion_1');
    expect(getCardFreezeContacts('minion_1')).toBeUndefined();
  });

  it('Stage 04: validates GLSL uniforms, ES compliance, and safe texture acquire/release lifecycle', () => {
    // WebGL/GLSL ES forbids uniform initializers like `uniform float x = 1.0;`
    for (const src of [
      FREEZE_POINTS_VERTEX,
      FREEZE_POINTS_FRAGMENT,
      WIND_RIBBON_VERTEX,
      WIND_RIBBON_FRAGMENT,
      BLIZZARD_VORTEX_FRAGMENT,
      BLIZZARD_BOARD_FROST_FRAGMENT,
      CARD_FROST_SHELL_VERTEX,
      CARD_FROST_SHELL_FRAGMENT,
    ]) {
      expect(src).not.toMatch(/uniform\s+\w+\s+\w+\s*=/);
    }

    // Wind leading ribbon writes finite 3D strip descending above ARENA_SURFACE_Y
    const ribbonPos = new Float32Array(WIND_RIBBON_VERTS * 3);
    fillWindRibbonPositions(
      ribbonPos,
      { x: -1.2, y: ARENA_SURFACE_Y + 1.45, z: -0.6 },
      { x: 0, y: ARENA_SURFACE_Y + CARD_THICKNESS, z: 0 },
      1,
      0.4,
      0.26,
    );
    for (let i = 0; i < WIND_RIBBON_VERTS; i += 1) {
      expect(Number.isFinite(ribbonPos[i * 3])).toBe(true);
      expect(ribbonPos[i * 3 + 1]).toBeGreaterThan(ARENA_SURFACE_Y);
      expect(Number.isFinite(ribbonPos[i * 3 + 2])).toBe(true);
    }

    expect(FREEZE_POINTS_FRAGMENT).toContain('uAtlas');
    expect(CARD_FROST_SHELL_FRAGMENT).toContain('uFrostMap');
    expect(CARD_FROST_SHELL_FRAGMENT).toContain('uFrostNormalMap');
    expect(CARD_FROST_SHELL_FRAGMENT).toContain('uSeeds[6]');
    expect(CARD_FROST_SHELL_FRAGMENT).toContain('uThaw');
    expect(CARD_FROST_SHELL_FRAGMENT).toContain('sharpCracks');
    expect(CARD_FROST_SHELL_FRAGMENT).toContain('cornerFactor');
    expect(CARD_FROST_SHELL_FRAGMENT).toContain('centerWindowAlpha');

    const tex = acquireFreezeTextures();
    expect(tex.snowflakeAtlas).toBeDefined();
    expect(tex.frostMap).toBeDefined();
    expect(tex.frostNormal).toBeDefined();
    releaseFreezeTextures();
  });

  it('Full-Board Blizzard (AoE): resolves zone layouts, sequential left-to-right slot trigger times, and 2D fallback', () => {
    const aiLayout = resolveBlizzardZoneLayout('ai');
    const playerLayout = resolveBlizzardZoneLayout('player');
    const bothLayout = resolveBlizzardZoneLayout('BOTH');

    expect(aiLayout.centerZ).toBeLessThan(0);
    expect(playerLayout.centerZ).toBeGreaterThan(0);
    expect(bothLayout.depth).toBeGreaterThan(aiLayout.depth);

    // Sequential wavefront sweeps cleanly left -> center -> right
    const tLeft = computeSlotWaveTriggerTime(-4.2, aiLayout.centerZ, aiLayout);
    const tMid = computeSlotWaveTriggerTime(0, aiLayout.centerZ, aiLayout);
    const tRight = computeSlotWaveTriggerTime(4.2, aiLayout.centerZ, aiLayout);
    expect(tLeft).toBeGreaterThanOrEqual(0.08);
    expect(tLeft).toBeLessThan(tMid);
    expect(tMid).toBeLessThan(tRight);
    expect(tRight).toBeLessThanOrEqual(0.88);

    // 2D fallback (!hybrid3d) spawns frost sweep particles on BLIZZARD_FREEZE
    const engine = new ParticleEngine();
    engine.setViewport(1280, 720);
    engine.setQuality('high');
    engine.spawn({ type: 'BLIZZARD_FREEZE', side: 'ai', targetIds: ['m1', 'm2'] });
    expect(engine.getActiveCount()).toBeGreaterThan(15);
  });
});
