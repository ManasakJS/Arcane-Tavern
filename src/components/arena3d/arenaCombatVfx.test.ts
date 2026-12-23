import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ParticleEngine } from '@/vfx/particleEngine';
import { ARENA_SURFACE_Y } from './arenaSlotCoords';
import {
  resolveDamageTier,
  resolveStrikePaletteFromColor,
  resolveStrikePaletteFromElement,
  screenToArenaGround,
} from './ArenaCombatVfx3D';
import {
  computeComboStaggerDelay,
  computeCrowdOpacityScale,
  fillLightningSegments,
  isRecentStrikeDuplicate,
  recordRecentStrike,
  resolveAoeWaveLayout,
  resolveAuraProfile,
  resolveBuffPalette,
  resolveHealPalette,
  resolveProjectileStyle,
  resolveScarDuration,
  resolveScarMode,
  type RecentStrikeRecord,
} from './combatVfxShaders';

describe('ArenaCombatVfx3D & combatVfxShaders helpers', () => {
  it('projects viewport screen coordinates onto the 3D arena ground plane and clamps safely', () => {
    const camera = new THREE.PerspectiveCamera(36, 16 / 9, 0.5, 80);
    camera.position.set(0, 10.5, 9.2);
    camera.lookAt(0, -0.25, 0.15);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();

    const rect = { left: 0, top: 0, width: 1280, height: 720 };

    const center = screenToArenaGround({ x: 640, y: 360 }, camera, rect);
    expect(center).not.toBeNull();
    expect(Math.abs(center!.x)).toBeLessThan(0.25);
    expect(Math.abs(center!.z)).toBeLessThan(0.6);

    const farCorner = screenToArenaGround({ x: 1280, y: 0 }, camera, rect);
    expect(farCorner).not.toBeNull();
    expect(farCorner!.x).toBeLessThanOrEqual(6.2);
    expect(farCorner!.z).toBeGreaterThanOrEqual(-4.4);

    expect(screenToArenaGround({ x: 100, y: 100 }, camera, { left: 0, top: 0, width: 0, height: 0 })).toBeNull();
  });

  it('scales strike tier cleanly by damage threshold', () => {
    const light = resolveDamageTier(2);
    const medium = resolveDamageTier(4);
    const heavy = resolveDamageTier(6);

    expect(light.heavy).toBe(false);
    expect(medium.heavy).toBe(false);
    expect(heavy.heavy).toBe(true);
    expect(light.scale).toBeLessThan(medium.scale);
    expect(medium.scale).toBeLessThan(heavy.scale);
  });

  it('resolves distinct elemental palettes for all 7 mana colors and VfxElements', () => {
    const red = resolveStrikePaletteFromColor('RED');
    const blue = resolveStrikePaletteFromColor('BLUE');
    const black = resolveStrikePaletteFromColor('BLACK');
    expect(red.mid).not.toBe(blue.mid);
    expect(blue.mid).not.toBe(black.mid);
    expect(resolveStrikePaletteFromElement('frost')).toEqual(blue);
    expect(resolveStrikePaletteFromElement('fire')).toEqual(red);

    // Buff palettes are gold-infused and visibly distinct from raw hostile damage palettes
    const redBuff = resolveBuffPalette('fire');
    const shadowBuff = resolveBuffPalette('shadow');
    const heal = resolveHealPalette();
    expect(redBuff.mid).not.toBe(red.mid);
    expect(shadowBuff.mid).not.toBe(black.mid);
    expect(redBuff.core).toBe('#fffbe6');
    expect(heal.mid).toBe('#34d399');
  });

  it('computes AoE wave layouts for ai, player, and ALL_ENEMIES sides', () => {
    const aiWave = resolveAoeWaveLayout('ai', null);
    const playerWave = resolveAoeWaveLayout('player', null);
    const allFromPlayer = resolveAoeWaveLayout('ALL_ENEMIES', { x: 0, z: 2.0 });
    const allFromAi = resolveAoeWaveLayout('ALL_ENEMIES', { x: 0, z: -2.0 });

    expect(aiWave.directionZ).toBe(-1);
    expect(aiWave.centerZ).toBeLessThan(0);
    expect(playerWave.directionZ).toBe(1);
    expect(playerWave.centerZ).toBeGreaterThan(0);
    expect(allFromPlayer.directionZ).toBe(-1);
    expect(allFromAi.directionZ).toBe(1);
  });

  it('maps each creature fate and support aura to its expected 3D geometry profile', () => {
    const shield = resolveAuraProfile('shield');
    const reanimate = resolveAuraProfile('reanimate');
    const shatter = resolveAuraProfile('shatter');
    const heal = resolveAuraProfile('heal');
    const buff = resolveAuraProfile('buff');
    const burn = resolveAuraProfile('burn');

    expect(shield.hasDome).toBe(true);
    expect(shield.hasPillar).toBe(false);
    expect(reanimate.hasPillar).toBe(true);
    expect(reanimate.reverseSpin).toBe(true);
    expect(shatter.hasPillar).toBe(false);
    expect(shatter.hasDome).toBe(false);
    expect(heal.hasPillar).toBe(true);
    expect(buff.hasPillar).toBe(true);
    expect(burn.hasPillar).toBe(true);

    const frostRime = resolveAuraProfile('frost_rime');
    const waterRipple = resolveAuraProfile('water_ripple');
    expect(frostRime.duration).toBeGreaterThan(waterRipple.duration);
    expect(frostRime.hasPillar).toBe(false);
    expect(waterRipple.hasPillar).toBe(false);
  });

  it('fills 3D branching lightning segments deterministically without overflowing buffer', () => {
    const buf = new Float32Array(48 * 3);
    const verts = fillLightningSegments(buf, -1.5, 2.0, 1.5, -2.0, 3, 42);

    expect(verts).toBeGreaterThanOrEqual(20);
    expect(verts % 2).toBe(0);
    expect(verts).toBeLessThanOrEqual(48);

    // Every written vertex is finite and stays above the arena floor
    for (let i = 0; i < verts; i += 1) {
      expect(Number.isFinite(buf[i * 3])).toBe(true);
      expect(buf[i * 3 + 1]).toBeGreaterThan(ARENA_SURFACE_Y);
      expect(Number.isFinite(buf[i * 3 + 2])).toBe(true);
    }

    // Small buffer guard never overflows
    const tinyBuf = new Float32Array(6 * 3);
    const tinyVerts = fillLightningSegments(tinyBuf, 0, 1, 0, -1, 4, 7);
    expect(tinyVerts).toBeLessThanOrEqual(6);
    expect(tinyVerts % 2).toBe(0);
  });

  it('toggles hybrid3d state on ParticleEngine cleanly', () => {
    const engine = new ParticleEngine();
    expect(engine.isHybrid3d()).toBe(false);
    engine.setHybrid3d(true);
    expect(engine.isHybrid3d()).toBe(true);
    engine.setHybrid3d(false);
    expect(engine.isHybrid3d()).toBe(false);
  });

  it('resolves distinct elemental 3D projectile styles and battlefield scar modes', () => {
    expect(resolveProjectileStyle('fire')).toBe('meteor');
    expect(resolveProjectileStyle('frost')).toBe('ice_lance');
    expect(resolveProjectileStyle('shadow')).toBe('void_orb');
    expect(resolveProjectileStyle('holy')).toBe('solar_spear');
    expect(resolveProjectileStyle('arcane')).toBe('arcane_bolt');

    expect(resolveScarMode('fire')).toBe(0);
    expect(resolveScarMode('frost')).toBe(1);
    expect(resolveScarMode('shadow')).toBe(2);
    expect(resolveScarMode('arcane')).toBe(3);
  });

  it('computes 45ms combo stagger cascade and crowd opacity attenuation safely', () => {
    expect(computeComboStaggerDelay(0)).toBe(0);
    expect(computeComboStaggerDelay(1)).toBeCloseTo(0.045, 4);
    expect(computeComboStaggerDelay(3)).toBeCloseTo(0.135, 4);
    expect(computeComboStaggerDelay(20)).toBeCloseTo(0.225, 4); // capped

    expect(computeCrowdOpacityScale(1)).toBe(1.0);
    expect(computeCrowdOpacityScale(2)).toBe(1.0);
    expect(computeCrowdOpacityScale(3)).toBeLessThan(1.0);
    expect(computeCrowdOpacityScale(8)).toBe(0.72);
  });

  it('deduplicates follow-up IMPACT_BURST after COLOR_STRIKE (R1) and caps scar/aura durations (R3)', () => {
    const recent: RecentStrikeRecord[] = [];
    recordRecentStrike(recent, { x: 400, y: 300 }, 1000);
    expect(isRecentStrikeDuplicate(recent, { x: 418, y: 312 }, 1210)).toBe(true);
    expect(isRecentStrikeDuplicate(recent, { x: 480, y: 300 }, 1210)).toBe(false);
    expect(isRecentStrikeDuplicate(recent, { x: 400, y: 300 }, 1600)).toBe(false);

    expect(resolveScarDuration(true, 6)).toBe(1.4);
    expect(resolveScarDuration(true, 2)).toBe(0.9);
    expect(resolveScarDuration(false, 6)).toBe(0.9);
    expect(resolveAuraProfile('frost_rime').duration).toBeLessThanOrEqual(1.1);
    expect(resolveAuraProfile('heal').duration).toBeLessThanOrEqual(1.0);
    expect(resolveAuraProfile('buff').duration).toBeLessThanOrEqual(1.0);
    expect(resolveAuraProfile('reanimate').duration).toBeLessThanOrEqual(1.0);
  });

  it('suppresses 2D ambient embers and redundant buff/heal symbols when hybrid3d is active (R2 + R8)', () => {
    const engine = new ParticleEngine();
    engine.setQuality('high');
    expect(engine.isAmbientEnabled()).toBe(true);

    engine.spawn({ type: 'BUFF_RING', at: { x: 300, y: 300 }, element: 'gold', amount: 4 });
    expect(engine.getSymbolCount()).toBe(3);
    expect(engine.getRingCount()).toBe(1);

    engine.clear();
    engine.setHybrid3d(true);
    expect(engine.isAmbientEnabled()).toBe(false);
    engine.spawn({ type: 'BUFF_RING', at: { x: 300, y: 300 }, element: 'gold', amount: 4 });
    engine.spawn({ type: 'HEAL_MOTES', at: { x: 300, y: 300 }, amount: 4 });
    expect(engine.getSymbolCount()).toBe(0);
    expect(engine.getRingCount()).toBe(0);
  });
});
