import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, afterEach } from 'vitest';
import {
  acquireBurnTextures,
  BURN_TEXTURE_PATHS,
  clearCardBurnContacts,
  computeInfernoSlotTriggerTime,
  fillFlameRibbonPositions,
  FLAME_RIBBON_VERTS,
  getCardBurnContacts,
  MAX_BURN_CONTACT_SEEDS,
  recordCardBurnContact,
  releaseBurnTextures,
  resolveBurnEmitterOrigin,
  resolveBurnParticleBudget,
  resolveInfernoZoneLayout,
  sampleThermalBuoyancyCurl,
  testCardBurnCollision,
  triggerCardBurnCombustion,
  triggerCardBurnFlare,
} from './burnVfxShaders';
import { shouldSpawnCombatEmblem } from './combatEmblem3dFactory';

describe('4-Stage Burn VFX Pipeline (burnVfxShaders)', () => {
  afterEach(() => {
    clearCardBurnContacts();
  });

  it('ships all 3 real WebP textures in public/vfx/burn/ and caches cleanly', () => {
    const publicRoot = path.resolve(process.cwd(), 'public');
    for (const rel of ['vfx/burn/flame-atlas.webp', 'vfx/burn/char-cracks-map.webp', 'vfx/burn/char-cracks-normal.webp']) {
      const full = path.join(publicRoot, rel);
      expect(fs.existsSync(full)).toBe(true);
      expect(fs.statSync(full).size).toBeGreaterThan(10_000);
    }

    expect(BURN_TEXTURE_PATHS.flameAtlas).toContain('vfx/burn/flame-atlas.webp');
    const a = acquireBurnTextures();
    const b = acquireBurnTextures();
    expect(a).toBe(b);
    releaseBurnTextures();
    releaseBurnTextures();
  });

  it('scales particle budgets across presets and quality tiers', () => {
    expect(resolveBurnParticleBudget('minimal', true)).toBe(0);
    expect(resolveBurnParticleBudget('balanced', false)).toBeGreaterThan(0);
    expect(resolveBurnParticleBudget('balanced', true)).toBeGreaterThan(
      resolveBurnParticleBudget('balanced', false),
    );
    expect(resolveBurnParticleBudget('cinematic', true)).toBeGreaterThan(
      resolveBurnParticleBudget('balanced', true),
    );
  });

  it('computes Stage 02 thermal buoyancy (+Y lift) and curl turbulence without NaN', () => {
    const out = { x: 0, y: 0, z: 0 };
    sampleThermalBuoyancyCurl(1.2, 0.6, -0.8, 0.75, out);
    expect(Number.isFinite(out.x)).toBe(true);
    expect(Number.isFinite(out.y)).toBe(true);
    expect(Number.isFinite(out.z)).toBe(true);
    expect(out.y).toBeGreaterThan(1.5);
  });

  it('computes Stage 01 emitter origin upstream of target card', () => {
    const origin = { x: 0, y: 0, z: 0 };
    resolveBurnEmitterOrigin({ x: 0, y: 0.1, z: -1.2 }, { x: 0, y: 0.1, z: 1.2 }, origin);
    expect(origin.z).toBeGreaterThan(-1.2);
    expect(origin.y).toBeGreaterThan(0.1);
  });

  it('detects Stage 03 card OBB surface collisions including tapped rotation and rejects misses', () => {
    const hit = testCardBurnCollision(0.1, 0.1, -1.2, 0, 0.1, -1.2, -0.25, 0.55, 0.78);
    expect(hit.hit).toBe(true);
    expect(hit.u).toBeGreaterThan(0);
    expect(hit.u).toBeLessThan(1);
    expect(hit.v).toBeGreaterThan(0);
    expect(hit.v).toBeLessThan(1);

    const missHigh = testCardBurnCollision(0, 1.5, -1.2, 0, 0.1, -1.2, 0, 0.55, 0.78);
    expect(missHigh.hit).toBe(false);

    const missFar = testCardBurnCollision(3.0, 0.1, -1.2, 0, 0.1, -1.2, 0, 0.55, 0.78);
    expect(missFar.hit).toBe(false);
  });

  it('bridges Stage 03 -> Stage 04 contact seeds, DoT flare, and Combustion triggers with zero-alloc cap', () => {
    for (let i = 0; i < MAX_BURN_CONTACT_SEEDS + 3; i += 1) {
      recordCardBurnContact('card_1', -0.5 + i * 0.25, 1.5 - i * 0.2, 1000 + i * 10);
    }
    triggerCardBurnFlare('card_1', 2500);
    triggerCardBurnCombustion('card_1', 3500);

    const state = getCardBurnContacts('card_1');
    expect(state).toBeDefined();
    expect(state!.seedCount).toBe(MAX_BURN_CONTACT_SEEDS);
    expect(state!.flareMs).toBe(2500);
    expect(state!.combustionMs).toBe(3500);
    for (const s of state!.seeds) {
      expect(s.x).toBeGreaterThanOrEqual(0.04);
      expect(s.x).toBeLessThanOrEqual(0.96);
      expect(s.y).toBeGreaterThanOrEqual(0.04);
      expect(s.y).toBeLessThanOrEqual(0.96);
    }

    clearCardBurnContacts('card_1');
    expect(getCardBurnContacts('card_1')).toBeUndefined();
  });

  it('resolves Full-Board INFERNO_BURN layouts and monotonic left-to-right slot ignition timing', () => {
    const aiLayout = resolveInfernoZoneLayout('ai');
    const playerLayout = resolveInfernoZoneLayout('player');
    const bothLayout = resolveInfernoZoneLayout('BOTH');

    expect(aiLayout.centerZ).toBeLessThan(0);
    expect(playerLayout.centerZ).toBeGreaterThan(0);
    expect(bothLayout.depth).toBeGreaterThan(aiLayout.depth);

    const tLeft = computeInfernoSlotTriggerTime(-3.2, aiLayout, 0.72);
    const tMid = computeInfernoSlotTriggerTime(0, aiLayout, 0.72);
    const tRight = computeInfernoSlotTriggerTime(3.2, aiLayout, 0.72);
    expect(tLeft).toBeLessThan(tMid);
    expect(tMid).toBeLessThan(tRight);

    const verts = new Float32Array(FLAME_RIBBON_VERTS * 3);
    fillFlameRibbonPositions(verts, -4, 0.5, -1, 4, 0.4, -1, 0.5, 0.3, 0.25, 1.0);
    expect(verts.every((v) => Number.isFinite(v))).toBe(true);
  });

  it('retires legacy ember_crown emblem for STATUS_PROC burn', () => {
    expect(
      shouldSpawnCombatEmblem(
        { type: 'STATUS_PROC', at: { x: 100, y: 100 }, status: 'burn' },
        'cinematic',
      ),
    ).toBe(false);
    expect(
      shouldSpawnCombatEmblem(
        { type: 'STATUS_PROC', at: { x: 100, y: 100 }, status: 'burn' },
        'balanced',
      ),
    ).toBe(false);
  });
});
