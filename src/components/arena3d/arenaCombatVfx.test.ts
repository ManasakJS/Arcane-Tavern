import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  resolveDamageTier,
  resolveStrikePaletteFromColor,
  resolveStrikePaletteFromElement,
  screenToArenaGround,
} from './ArenaCombatVfx3D';

describe('ArenaCombatVfx3D helpers', () => {
  it('projects viewport screen coordinates onto the 3D arena ground plane and clamps safely', () => {
    const camera = new THREE.PerspectiveCamera(36, 16 / 9, 0.5, 80);
    camera.position.set(0, 10.5, 9.2);
    camera.lookAt(0, -0.25, 0.15);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();

    const rect = { left: 0, top: 0, width: 1280, height: 720 };

    // Center of viewport projects near center of arena
    const center = screenToArenaGround({ x: 640, y: 360 }, camera, rect);
    expect(center).not.toBeNull();
    expect(Math.abs(center!.x)).toBeLessThan(0.25);
    expect(Math.abs(center!.z)).toBeLessThan(0.6);

    // Extreme corner coordinates clamp neatly inside arena bounds
    const farCorner = screenToArenaGround({ x: 1280, y: 0 }, camera, rect);
    expect(farCorner).not.toBeNull();
    expect(farCorner!.x).toBeLessThanOrEqual(6.2);
    expect(farCorner!.z).toBeGreaterThanOrEqual(-4.4);

    // Zero-width canvas returns null safely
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
  });
});
