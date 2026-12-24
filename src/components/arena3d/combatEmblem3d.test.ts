import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  buildEmblemRig,
  createEmblemGeometryLibrary,
  resolveBladeCoreColor,
  resolveEmblemKindForStatus,
  shouldSpawnCombatEmblem,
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

  it('gates 3D foreground emblems by threshold and VFX preset (R2)', () => {
    const pt = { x: 500, y: 300 };
    // Balanced (default): routine +1/+1 buffs, small heals, small armor, non-freeze statuses are suppressed
    expect(shouldSpawnCombatEmblem({ type: 'BUFF_RING', at: pt, amount: 2 }, 'balanced')).toBe(false);
    expect(shouldSpawnCombatEmblem({ type: 'BUFF_RING', at: pt, amount: 3 }, 'balanced')).toBe(true);
    expect(shouldSpawnCombatEmblem({ type: 'BUFF_RING', at: pt, amount: 1, isLegendary: true }, 'balanced')).toBe(true);
    expect(shouldSpawnCombatEmblem({ type: 'HEAL_MOTES', at: pt, amount: 2 }, 'balanced')).toBe(false);
    expect(shouldSpawnCombatEmblem({ type: 'HEAL_MOTES', at: pt, amount: 3 }, 'balanced')).toBe(true);
    expect(shouldSpawnCombatEmblem({ type: 'ARMOR_SHIELD', at: pt, amount: 2 }, 'balanced')).toBe(false);
    expect(shouldSpawnCombatEmblem({ type: 'ARMOR_SHIELD', at: pt, amount: 3 }, 'balanced')).toBe(true);
    // Single-target freeze, wet, and burn are owned by dedicated 4-Stage 3D pipelines
    expect(shouldSpawnCombatEmblem({ type: 'STATUS_PROC', at: pt, status: 'freeze' }, 'balanced')).toBe(false);
    expect(shouldSpawnCombatEmblem({ type: 'STATUS_PROC', at: pt, status: 'freeze' }, 'cinematic')).toBe(false);
    expect(shouldSpawnCombatEmblem({ type: 'STATUS_PROC', at: pt, status: 'wet' }, 'balanced')).toBe(false);
    expect(shouldSpawnCombatEmblem({ type: 'STATUS_PROC', at: pt, status: 'wet' }, 'cinematic')).toBe(false);
    expect(shouldSpawnCombatEmblem({ type: 'STATUS_PROC', at: pt, status: 'burn' }, 'balanced')).toBe(false);
    expect(shouldSpawnCombatEmblem({ type: 'STATUS_PROC', at: pt, status: 'burn' }, 'cinematic')).toBe(false);
    expect(shouldSpawnCombatEmblem({ type: 'REANIMATE_RISE', at: pt }, 'balanced')).toBe(true);
    expect(shouldSpawnCombatEmblem({ type: 'COLOR_STRIKE', color: 'RED', from: pt, to: pt, damage: 4 }, 'balanced')).toBe(false);
    expect(shouldSpawnCombatEmblem({ type: 'COLOR_STRIKE', color: 'RED', from: pt, to: pt, damage: 5 }, 'balanced')).toBe(true);

    // Minimal disables all foreground emblems
    expect(shouldSpawnCombatEmblem({ type: 'REANIMATE_RISE', at: pt }, 'minimal')).toBe(false);
    expect(shouldSpawnCombatEmblem({ type: 'COLOR_STRIKE', color: 'RED', from: pt, to: pt, damage: 8 }, 'minimal')).toBe(false);

    // Cinematic shows non-4-stage status and support emblems
    expect(shouldSpawnCombatEmblem({ type: 'BUFF_RING', at: pt, amount: 1 }, 'cinematic')).toBe(true);
    expect(shouldSpawnCombatEmblem({ type: 'STATUS_PROC', at: pt, status: 'poison' }, 'cinematic')).toBe(true);
  });
});
