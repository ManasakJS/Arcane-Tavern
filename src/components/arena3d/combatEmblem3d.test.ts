import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  buildEmblemRig,
  createEmblemGeometryLibrary,
  resolveBladeCoreColor,
  resolveEmblemKindForStatus,
  type EmblemKind,
} from './combatEmblem3dFactory';
import { screenPointToOverlayWorld } from './CombatEmblem3DOverlay';

const ALL_EMBLEM_KINDS: EmblemKind[] = [
  'aegis_shield',
  'warblade',
  'empower_crest',
  'heal_cross',
  'ice_cage',
  'water_splash',
  'ember_crown',
  'venom_sigil',
  'moon_sigil',
  'necro_seal',
];

describe('3D AAA Combat Emblem Factory & Overlay', () => {
  it('builds sculpted PBR rigs for all 10 emblem kinds and disposes cleanly', () => {
    const lib = createEmblemGeometryLibrary();
    try {
      for (const kind of ALL_EMBLEM_KINDS) {
        const rig = buildEmblemRig(kind, lib);
        expect(rig.root.children.length).toBeGreaterThan(0);
        expect(rig.materials.length).toBeGreaterThanOrEqual(3);
        if (kind === 'ice_cage' || kind === 'water_splash') {
          expect(rig.shaderMaterials?.length).toBeGreaterThan(0);
        }
        rig.materials.forEach((m) => m.dispose());
      }
    } finally {
      lib.dispose();
    }
  });

  it('maps status kinds to distinct 3D emblem categories (separating freeze and wet)', () => {
    expect(resolveEmblemKindForStatus('freeze')).toBe('ice_cage');
    expect(resolveEmblemKindForStatus('wet')).toBe('water_splash');
    expect(resolveEmblemKindForStatus('burn')).toBe('ember_crown');
    expect(resolveEmblemKindForStatus('bleeding')).toBe('ember_crown');
    expect(resolveEmblemKindForStatus('poison')).toBe('venom_sigil');
    expect(resolveEmblemKindForStatus('spore')).toBe('venom_sigil');
    expect(resolveEmblemKindForStatus('sleep')).toBe('moon_sigil');
    expect(resolveEmblemKindForStatus('vulnerable')).toBe('necro_seal');
  });

  it('resolves distinct warblade core colors by VfxElement', () => {
    expect(resolveBladeCoreColor('fire')).not.toBe(resolveBladeCoreColor('frost'));
    expect(resolveBladeCoreColor('frost')).not.toBe(resolveBladeCoreColor('shadow'));
    expect(resolveBladeCoreColor('nature')).not.toBe(resolveBladeCoreColor('gold'));
  });

  it('maps screen coordinates to foreground overlay world coordinates accurately', () => {
    const camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.5, 40);
    const center = screenPointToOverlayWorld({ x: 640, y: 360 }, 1280, 720, camera);
    expect(Math.abs(center.x)).toBeLessThan(1e-4);
    expect(Math.abs(center.y)).toBeLessThan(1e-4);

    const topRight = screenPointToOverlayWorld({ x: 1280, y: 0 }, 1280, 720, camera);
    expect(topRight.x).toBeGreaterThan(0);
    expect(topRight.y).toBeGreaterThan(0);

    expect(screenPointToOverlayWorld({ x: 100, y: 100 }, 0, 0, camera)).toEqual({ x: 0, y: 0 });
  });
});
