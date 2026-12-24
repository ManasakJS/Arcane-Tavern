import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  ABANDONED_TEMPLE_THEME,
  isAbandonedTempleStarterActive,
} from './abandonedTempleConfig';
import { resolveBoardFitRect } from './ArenaGroundLayout';
import { CHRISTMAS_ARENA_THEME } from './christmasArenaConfig';
import {
  createTempleArena,
  isOutsidePlayableBoard,
  TEMPLE_BRAZIER_CORNERS,
  TEMPLE_RUIN_PLACEMENTS,
} from './TempleArenaManager';

describe('3D Abandoned Ancient Temple Arena (TempleArenaManager)', () => {
  it('ships all panoramic Day/Night vistas and temple PBR assets on disk', () => {
    const publicRoot = path.resolve(process.cwd(), 'public');
    for (const rel of [
      'textures/temple_vista_day.jpeg',
      'textures/temple_vista_night.jpeg',
      'vfx/temple/tarnished-bronze.jpg',
      'vfx/temple/tarnished-bronze-normal.png',
    ]) {
      const full = path.join(publicRoot, rel);
      expect(fs.existsSync(full), `${rel} must exist`).toBe(true);
      expect(fs.statSync(full).size).toBeGreaterThan(50_000);
    }
  });
  it('activates Abandoned Temple starter theme and disables Christmas starter theme', () => {
    expect(ABANDONED_TEMPLE_THEME).toBe(true);
    expect(CHRISTMAS_ARENA_THEME).toBe(false);
    expect(isAbandonedTempleStarterActive('STONE', 'STONE', false)).toBe(true);
    expect(isAbandonedTempleStarterActive('VOLCANO', 'STONE', false)).toBe(false);
    expect(isAbandonedTempleStarterActive('STONE', 'STONE', true)).toBe(false);
  });

  it('keeps every column, archway, and corner brazier strictly outside playable board bounds', () => {
    expect(TEMPLE_BRAZIER_CORNERS.length).toBe(4);
    for (const item of TEMPLE_RUIN_PLACEMENTS) {
      expect(
        isOutsidePlayableBoard(item.x, item.z, item.radius),
        `${item.name} at (${item.x}, ${item.z}) must stay outside playable board`,
      ).toBe(true);
    }
  });

  it('builds modular 6-part scene, transitions Day <-> Night smoothly, and disposes cleanly', () => {
    const manager = createTempleArena({ highFx: true, initialMode: 'day' });
    expect(manager.root.name).toBe('AbandonedTempleArena3D');
    const childNames = manager.root.children.map((c) => c.name);
    expect(childNames).toEqual([
      'TempleVistaBackdrop',
      'TempleFloorAndCliff',
      'TempleClassicalRuins',
      'TempleCornerBraziers',
      'TempleDebrisAndFoliage',
      'TempleLightingAndFX',
    ]);
    expect(manager.getTimeOfDay()).toBe('day');
    expect(manager.fog.density).toBeCloseTo(0.012, 4);

    // Trigger smooth Day -> Night transition (step in 50ms frames to respect dt spike clamp)
    manager.setTimeOfDay('night', 1.6);
    expect(manager.getTimeOfDay()).toBe('night');
    for (let i = 1; i <= 16; i += 1) {
      manager.update(0.05, i * 0.05);
    }
    expect(manager.fog.density).toBeGreaterThan(0.013);
    expect(manager.fog.density).toBeLessThan(0.0175);

    // Complete transition to Night
    for (let i = 17; i <= 38; i += 1) {
      manager.update(0.05, i * 0.05);
    }
    expect(manager.fog.density).toBeCloseTo(0.018, 4);

    // Instant switch back to Day
    manager.setTimeOfDay('day', 0);
    expect(manager.fog.density).toBeCloseTo(0.012, 4);

    expect(() => manager.dispose()).not.toThrow();
  });

  it('supports lightweight Low FX / Mobile tier without errors', () => {
    const mobileManager = createTempleArena({ highFx: false, initialMode: 'night' });
    expect(mobileManager.getTimeOfDay()).toBe('night');
    expect(() => {
      mobileManager.update(0.016, 1.2);
      mobileManager.dispose();
    }).not.toThrow();
  });

  it('keeps central elemental ring & inlaid gems strictly flush below 3D card top surface (zero occlusion)', () => {
    const manager = createTempleArena({ highFx: true, initialMode: 'day' });
    manager.root.updateMatrixWorld(true);
    let checkedRingMeshes = 0;
    const wp = manager.root.position.clone();
    manager.root.traverse((obj) => {
      if (obj.type !== 'Mesh') return;
      obj.getWorldPosition(wp);
      // Only inspect meshes on the central playable board ring (radius < 1.65 in world XZ)
      if (Math.hypot(wp.x, wp.z) < 1.65 && wp.y > 0.08 && wp.y < 0.25) {
        // Must stay strictly flush below 3D board card top face (ARENA_SURFACE_Y + CARD_THICKNESS = 0.150)
        expect(wp.y).toBeLessThan(0.12);
        checkedRingMeshes += 1;
      }
    });
    expect(checkedRingMeshes).toBeGreaterThanOrEqual(40);
    manager.dispose();
  });

  it('builds Honed Creamy White Marble board PBR, Brushed Gold border frame, and Harmonized Alabaster/Gold rune ring', () => {
    const manager = createTempleArena({ highFx: true, initialMode: 'day' });
    const board = manager.root.getObjectByName('PlayableBoardSlab') as THREE.Mesh<
      THREE.BoxGeometry,
      THREE.MeshStandardMaterial
    >;
    expect(board).toBeDefined();
    expect(board.geometry.attributes.uv1).toBeDefined();
    expect(board.material.map).toBeDefined();
    expect(board.material.normalMap).toBeDefined();
    expect(board.material.roughnessMap).toBeDefined();
    expect(board.material.aoMap).toBeDefined();
    expect(board.material.roughness).toBe(1.0);
    expect(board.material.metalness).toBeCloseTo(0.04, 3);
    expect(board.material.envMapIntensity).toBeCloseTo(0.75, 3);

    const borderFrame = manager.root.getObjectByName('AntiqueBronzeBorderFrame') as THREE.Group;
    expect(borderFrame).toBeDefined();
    // Includes 4 stepped brushed-gold rails + 4 patina grooves + 4 inner gold inlay strips + 8 corner caps + 4 corner brackets + 4 mid-edge medallions
    expect(borderFrame.children.length).toBeGreaterThanOrEqual(24);
    const firstRail = borderFrame.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
    expect(firstRail.material.metalness).toBeCloseTo(0.85, 2);
    expect(firstRail.material.emissiveIntensity).toBe(1); // default 1 with black emissive -> zero glow blowout
    expect(firstRail.material.emissive.getHex()).toBe(0x000000);

    const ring = manager.root.getObjectByName('CentralElementalRing');
    expect(ring).toBeDefined();

    // Switch to Night and verify clean transition without throwing
    manager.setTimeOfDay('night', 0);
    expect(manager.getTimeOfDay()).toBe('night');
    manager.dispose();
  });

  it('locks flat PanoramicVistaPlane strictly perpendicular to camera with full 1.08x frustum coverage (zero curved seams)', () => {
    const manager = createTempleArena({ highFx: true, initialMode: 'night' });
    const plane = manager.root.getObjectByName('PanoramicVistaPlane') as THREE.Mesh<
      THREE.PlaneGeometry,
      THREE.ShaderMaterial
    >;
    expect(plane).toBeDefined();
    expect(plane.renderOrder).toBe(-100);
    expect(plane.material.depthWrite).toBe(false);
    expect(plane.material.depthTest).toBe(true);
    expect(plane.material.fog).toBe(false);

    for (const [w, h, syShift] of [
      [1920, 912, -0.14],
      [1920, 1080, -0.11],
      [2560, 1080, -0.10],
      [1440, 900, -0.12],
    ] as const) {
      const cam = new THREE.PerspectiveCamera(41, w / h, 0.5, 260);
      cam.position.set(0, 10.19, 9.55);
      cam.lookAt(0, -0.25, 0.15);
      cam.updateMatrixWorld(true);
      cam.updateProjectionMatrix();
      // Simulate ArenaGroundLayout's shifted/scaled projectionMatrix
      const shift = new THREE.Matrix4().set(0.94, 0, 0, 0, 0, 0.94, 0, syShift, 0, 0, 1, 0, 0, 0, 0, 1);
      cam.projectionMatrix.premultiply(shift);
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();

      manager.syncCamera(cam);
      plane.updateMatrixWorld(true);

      // Strictly perpendicular to camera
      expect(plane.quaternion.angleTo(cam.quaternion)).toBeLessThan(1e-5);
      expect(plane.material.uniforms.uScreenAspect.value).toBeCloseTo(w / h, 4);

      // All 4 plane corners project cleanly to exact +/- 1.08 NDC (flat, level, zero top/bottom bowing!)
      const tl = new THREE.Vector3(-0.5, 0.5, 0).applyMatrix4(plane.matrixWorld).project(cam);
      const tr = new THREE.Vector3(0.5, 0.5, 0).applyMatrix4(plane.matrixWorld).project(cam);
      const bl = new THREE.Vector3(-0.5, -0.5, 0).applyMatrix4(plane.matrixWorld).project(cam);
      const br = new THREE.Vector3(0.5, -0.5, 0).applyMatrix4(plane.matrixWorld).project(cam);

      expect(tl.x).toBeCloseTo(-1.08, 3);
      expect(tr.x).toBeCloseTo(1.08, 3);
      expect(tl.y).toBeCloseTo(1.08, 3);
      expect(tr.y).toBeCloseTo(1.08, 3);
      expect(bl.y).toBeCloseTo(-1.08, 3);
      expect(br.y).toBeCloseTo(-1.08, 3);
    }

    manager.dispose();
  });

  it('locks the standard cinematic low-angle camera (~28.5% top vista) with zero jump when condition banners appear', () => {
    const vp = { width: 1920, height: 912 };
    // Normal state (no active spell condition banner)
    const normalRect = resolveBoardFitRect(
      { left: 384, top: 132, width: 1152, height: 450 },
      vp,
      true,
    );
    // With Legendary spell condition banner pushing top HUD down by +58px (same bottom = 582)
    const withBannerRect = resolveBoardFitRect(
      { left: 384, top: 190, width: 1152, height: 392 },
      vp,
      true,
    );

    expect(normalRect.top).toBeCloseTo(vp.height * 0.285, 1);
    expect(withBannerRect.top).toBeCloseTo(normalRect.top, 1);
    expect(Math.abs(withBannerRect.height - normalRect.height)).toBeLessThan(0.5);

    // Compact mobile landscape (< 540px tall) bypasses extra vista headroom to preserve card tap area
    const mobileRect = resolveBoardFitRect(
      { left: 40, top: 44, width: 760, height: 290 },
      { width: 844, height: 390 },
      true,
    );
    expect(mobileRect.top).toBeLessThan(60);
  });

  it('extends outer courtyard floor far past foreground bottom cutoff and keeps ambient particles outside center board', () => {
    const manager = createTempleArena({ highFx: true, initialMode: 'night' });
    manager.root.updateMatrixWorld(true);

    const yard = manager.root.getObjectByName('OuterCourtyardTerrace') as THREE.Mesh;
    expect(yard).toBeDefined();
    const box = new THREE.Box3().setFromObject(yard);
    // Must extend far toward camera (+Z >= 14.0) and wide enough horizontally so bottom/corner gray void never appears
    expect(box.max.z).toBeGreaterThanOrEqual(14.0);
    expect(box.max.x).toBeGreaterThanOrEqual(16.5);
    expect(box.min.x).toBeLessThanOrEqual(-16.5);

    // Every ambient dust/firefly particle must stay strictly outside the center playable board
    const ambient = manager.root.getObjectByName('TempleAmbientParticles') as THREE.Points;
    expect(ambient).toBeDefined();
    const pos = ambient.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i += 1) {
      const px = pos.getX(i);
      const pz = pos.getZ(i);
      const insideCenterBoard = Math.abs(px) <= 5.13 && Math.abs(pz) <= 3.58;
      expect(insideCenterBoard, `ambient particle #${i} at (${px.toFixed(2)}, ${pz.toFixed(2)}) must stay outside center board`).toBe(false);
    }

    // Every flank cliff rock geometry must be 100% watertight (zero torn triangles from non-indexed displacement!)
    const checkedGeos = new Set<THREE.BufferGeometry>();
    manager.root.traverse((obj) => {
      if (obj.type !== 'Mesh') return;
      if (obj.name !== 'WatertightCliffCrag' && obj.name !== 'WatertightCliffLedge') return;
      const geo = (obj as THREE.Mesh).geometry;
      if (checkedGeos.has(geo)) return;
      checkedGeos.add(geo);

      const gPos = geo.attributes.position as THREE.BufferAttribute;
      const edgeCounts = new Map<string, number>();
      const vKey = (idx: number) =>
        `${Math.round(gPos.getX(idx) * 1e4)},${Math.round(gPos.getY(idx) * 1e4)},${Math.round(gPos.getZ(idx) * 1e4)}`;
      for (let t = 0; t < gPos.count; t += 3) {
        const keys = [vKey(t), vKey(t + 1), vKey(t + 2)];
        for (const [a, b] of [
          [keys[0], keys[1]],
          [keys[1], keys[2]],
          [keys[2], keys[0]],
        ]) {
          const edge = a < b ? `${a}|${b}` : `${b}|${a}`;
          edgeCounts.set(edge, (edgeCounts.get(edge) ?? 0) + 1);
        }
      }
      expect(edgeCounts.size).toBeGreaterThan(30);
      for (const [edge, count] of edgeCounts) {
        expect(count, `cliff rock edge ${edge} must be shared cleanly (watertight)`).toBe(2);
      }
    });
    expect(checkedGeos.size).toBe(2);

    manager.dispose();
  });
});
