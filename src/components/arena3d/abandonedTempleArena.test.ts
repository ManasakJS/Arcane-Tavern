import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  ABANDONED_TEMPLE_THEME,
  isAbandonedTempleStarterActive,
} from './abandonedTempleConfig';
import { BOARD_CARD_FACE_MATERIAL_TUNING } from './ArenaCards3D';
import { resolveBoardFitRect } from './ArenaGroundLayout';
import {
  ALTAR_SLOT_COUNT,
  ALTAR_SLOT_X,
  BACK_ROW_Z,
  FIELD_SIZE,
} from './arenaSlotCoords';
import {
  createTempleFlutedDrumGeometries,
  createTemplePillar,
  createTemplePillarMaterials,
} from './temple/TemplePillar';
import {
  createAngularRubbleGeometry,
  createCorniceFragment,
  createFallenColumnDrum,
  createFallenFriezeBeam,
  createTempleRuinsKit,
  TEMPLE_RUINS_KIT_PLACEMENTS,
} from './temple/TempleRuinsKit';
import { createTempleArchway } from './temple/TempleArchway';
import {
  createSharedBalusterGeometry,
  createTempleBalustrade,
} from './temple/TempleBalustrade';
import {
  createTempleBrazier,
  createTempleBrazierSharedAssets,
} from './temple/TempleBrazier';
import { createTempleCourtyardFloor } from './temple/TempleCourtyardFloor';
import { createTempleCliffOutcrops } from './temple/TempleCliffOutcrops';
import {
  createTempleTerraceBorder,
  LEFT_TERRACE_CONTOUR,
  REAR_TERRACE_CONTOUR,
  RIGHT_TERRACE_CONTOUR,
  TERRACE_FLANK_X,
  TERRACE_REAR_Z,
} from './temple/TempleTerraceBorder';
import {
  buildIvyVines,
  createCurvedIvyLeafGeometry,
  createHangingTendrilPoints,
  createIvyMaterials,
  createTaperedVineTubeGeometry,
} from './temple/IvyVineBuilder';
import { TempleResourceTracker } from './temple/types';
import {
  ACTIVE_TEMPLE_THEME,
  LOCK_PRIMARY_TEMPLE_ARENA,
  resolveActiveTempleThemeId,
  TEMPLE_THEME_IDS,
} from './templeThemeConfig';
import {
  createTempleArena,
  getTempleThemePack,
  isOutsidePlayableBoard,
  TEMPLE_BRAZIER_CORNERS,
  TEMPLE_RUIN_PLACEMENTS,
  TEMPLE_THEMES,
  WINTER_TEMPLE_PROP_PLACEMENTS,
} from './TempleArenaManager';

describe('3D Abandoned Ancient Temple Arena (TempleArenaManager)', () => {
  it('ships all panoramic Day/Night vistas on disk', () => {
    const publicRoot = path.resolve(process.cwd(), 'public');
    for (const rel of [
      'textures/temple_vista_day.webp',
      'textures/temple_vista_night.webp',
    ]) {
      const full = path.join(publicRoot, rel);
      expect(fs.existsSync(full), `${rel} must exist`).toBe(true);
      expect(fs.statSync(full).size).toBeGreaterThan(50_000);
    }
  });
  it('locks primary Abandoned Temple starter arena and activates christmas theme in central config', () => {
    expect(ABANDONED_TEMPLE_THEME).toBe(true);
    expect(LOCK_PRIMARY_TEMPLE_ARENA).toBe(true);
    expect(ACTIVE_TEMPLE_THEME).toBe('christmas');
    expect(TEMPLE_THEME_IDS).toContain('default');
    expect(TEMPLE_THEME_IDS).toContain('christmas');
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
    const manager = createTempleArena({ highFx: true, initialMode: 'day', themeId: 'default' });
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
    const mobileManager = createTempleArena({ highFx: false, initialMode: 'night', themeId: 'default' });
    expect(mobileManager.getTimeOfDay()).toBe('night');
    expect(() => {
      mobileManager.update(0.016, 1.2);
      mobileManager.dispose();
    }).not.toThrow();
  });

  it('keeps central elemental ring & inlaid gems strictly flush below 3D card top surface (zero occlusion)', () => {
    const manager = createTempleArena({ highFx: true, initialMode: 'day', themeId: 'default' });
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
    const manager = createTempleArena({ highFx: true, initialMode: 'day', themeId: 'default' });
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
    const manager = createTempleArena({ highFx: true, initialMode: 'night', themeId: 'default' });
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
    const manager = createTempleArena({ highFx: true, initialMode: 'night', themeId: 'default' });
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

    // Every flank stratified cliff outcrop geometry must be 100% watertight (zero torn triangles!)
    const checkedGeos = new Set<THREE.BufferGeometry>();
    manager.root.traverse((obj) => {
      if (obj.type !== 'Mesh') return;
      if (obj.name !== 'TempleCliffOutcrops_left' && obj.name !== 'TempleCliffOutcrops_right') return;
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
        expect(count, `cliff outcrop edge ${edge} must be shared cleanly (watertight)`).toBe(2);
      }
    });
    expect(checkedGeos.size).toBe(2);

    manager.dispose();
  });

  it('builds merged 2-draw-call TemplePillar with weathered limestone PBR, antique gold bands, grounding tint, and broken variant', () => {
    const tracker = new TempleResourceTracker();
    const materials = createTemplePillarMaterials(true, tracker);

    expect(materials.limestone.vertexColors).toBe(true);
    expect(materials.limestone.bumpScale).toBeGreaterThanOrEqual(0.07);
    expect(materials.limestone.bumpScale).toBeLessThanOrEqual(0.09);
    expect(materials.limestone.map).toBeDefined();
    expect(materials.limestone.bumpMap).toBeDefined();
    expect(materials.limestone.roughnessMap).toBeDefined();
    expect(materials.antiqueGold.color.getHexString()).toBe('b89242');
    expect(materials.antiqueGold.metalness).toBeCloseTo(0.85, 2);
    expect(materials.antiqueGold.roughness).toBeCloseTo(0.35, 2);
    expect(materials.antiqueGold.envMapIntensity).toBeGreaterThanOrEqual(1.3);

    const intact = createTemplePillar({ height: 3.6, radius: 0.34, isBroken: false, materials, tracker });
    const intactMeshes = intact.children.filter((c): c is THREE.Mesh => c instanceof THREE.Mesh);
    expect(intactMeshes).toHaveLength(2);
    for (const mesh of intactMeshes) {
      expect(mesh.castShadow).toBe(true);
      expect(mesh.receiveShadow).toBe(true);
    }

    const stoneMesh = intact.getObjectByName('TemplePillarStone') as THREE.Mesh;
    const pos = stoneMesh.geometry.attributes.position as THREE.BufferAttribute;
    const col = stoneMesh.geometry.attributes.color as THREE.BufferAttribute;
    expect(col).toBeDefined();

    // Verify grounding vertex colors darken & moss-tint near base AND flute valleys have Fake AO
    let baseLum = 0;
    let baseCount = 0;
    let baseGreenBias = 0;
    let ridgeLum = 0;
    let ridgeCount = 0;
    let valleyLum = 0;
    let valleyCount = 0;
    for (let i = 0; i < pos.count; i += 1) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const r = col.getX(i);
      const g = col.getY(i);
      const b = col.getZ(i);
      const lum = (r + g + b) / 3;
      if (y < 0.12) {
        baseLum += lum;
        baseGreenBias += g - b;
        baseCount += 1;
      } else if (y > 1.5 && y < 2.6) {
        const ang = Math.atan2(z, x);
        const wave = 0.5 + 0.5 * Math.sin(ang * 16);
        if (wave > 0.8) {
          valleyLum += lum;
          valleyCount += 1;
        } else if (wave < 0.2) {
          ridgeLum += lum;
          ridgeCount += 1;
        }
      }
    }
    expect(baseCount).toBeGreaterThan(0);
    expect(ridgeCount).toBeGreaterThan(0);
    expect(valleyCount).toBeGreaterThan(0);
    expect(baseLum / baseCount).toBeLessThan(ridgeLum / ridgeCount - 0.14);
    expect(baseGreenBias / baseCount).toBeGreaterThan(0.03);
    expect(valleyLum / valleyCount).toBeLessThan(ridgeLum / ridgeCount - 0.10);

    // Broken variant: shorter oblique fractured shaft with craggy non-planar cap, no capital, 2 merged meshes
    const broken = createTemplePillar({ height: 1.6, radius: 0.34, isBroken: true, seed: 5.5, materials, tracker });
    const brokenMeshes = broken.children.filter((c): c is THREE.Mesh => c instanceof THREE.Mesh);
    expect(brokenMeshes).toHaveLength(2);
    for (const mesh of brokenMeshes) {
      expect(mesh.castShadow).toBe(true);
      expect(mesh.receiveShadow).toBe(true);
    }

    const brokenStone = broken.getObjectByName('TemplePillarStone') as THREE.Mesh;
    const bPos = brokenStone.geometry.attributes.position as THREE.BufferAttribute;
    const bNorm = brokenStone.geometry.attributes.normal as THREE.BufferAttribute;
    let capMinY = Infinity;
    let capMaxY = -Infinity;
    let capInteriorVerts = 0;
    for (let i = 0; i < bPos.count; i += 1) {
      const bx = bPos.getX(i);
      const by = bPos.getY(i);
      const bz = bPos.getZ(i);
      if (by > 1.2 && Math.hypot(bx, bz) < 0.24) {
        capInteriorVerts += 1;
        capMinY = Math.min(capMinY, by);
        capMaxY = Math.max(capMaxY, by);
        // Every fracture cap vertex must face upward (+Y) so backface culling never makes the top hollow
        expect(bNorm.getY(i)).toBeGreaterThan(0.2);
      }
    }
    expect(capInteriorVerts).toBeGreaterThan(10);
    expect(capMaxY - capMinY).toBeGreaterThan(0.04);

    const intactBox = new THREE.Box3().setFromObject(intact);
    const brokenBox = new THREE.Box3().setFromObject(broken);
    expect(intactBox.max.y).toBeGreaterThan(3.4);
    expect(brokenBox.max.y).toBeLessThan(2.1);

    tracker.dispose();
  });

  it('builds merged procedural TempleArchway reusing pillar materials, Fake AO, asymmetric ruinSide, and 3D instanced ivy', () => {
    const tracker = new TempleResourceTracker();
    const sharedMats = createTemplePillarMaterials(true, tracker);

    const archRightRuin = createTempleArchway({
      ruinSide: 'right',
      seed: 11.3,
      highFx: true,
      materials: sharedMats,
      tracker,
    });
    const archLeftRuin = createTempleArchway({
      ruinSide: 'left',
      seed: 23.7,
      highFx: true,
      materials: sharedMats,
      tracker,
    });

    // Strictly 4 renderable meshes per archway: 1 Stone + 1 Gold + 1 Vine Stems + 1 Instanced Leaves
    const stoneMesh = archRightRuin.getObjectByName('TempleArchwayStone') as THREE.Mesh;
    const goldMesh = archRightRuin.getObjectByName('TempleArchwayGold') as THREE.Mesh;
    const vineMesh = archRightRuin.getObjectByName('TempleArchwayVineStems') as THREE.Mesh;
    const leafMesh = archRightRuin.getObjectByName('TempleArchwayIvyLeaves') as THREE.InstancedMesh;

    expect(archRightRuin.children).toHaveLength(4);
    expect(stoneMesh).toBeInstanceOf(THREE.Mesh);
    expect(goldMesh).toBeInstanceOf(THREE.Mesh);
    expect(vineMesh).toBeInstanceOf(THREE.Mesh);
    expect(leafMesh).toBeInstanceOf(THREE.InstancedMesh);

    // Exact shared material reuse with TemplePillar
    expect(stoneMesh.material).toBe(sharedMats.limestone);
    expect(goldMesh.material).toBe(sharedMats.antiqueGold);

    // Shadow configuration
    expect(stoneMesh.castShadow).toBe(true);
    expect(stoneMesh.receiveShadow).toBe(true);
    expect(goldMesh.castShadow).toBe(true);
    expect(goldMesh.receiveShadow).toBe(true);
    expect(leafMesh.receiveShadow).toBe(true);
    expect(leafMesh.castShadow).toBe(false);

    // Procedural alpha-cutout curved ivy leaf material & instanced color variation
    const leafMat = leafMesh.material as THREE.MeshStandardMaterial;
    expect(leafMat.map).toBeDefined();
    expect(leafMat.alphaTest).toBeCloseTo(0.5, 2);
    expect(leafMat.side).toBe(THREE.DoubleSide);
    expect(leafMat.roughness).toBeCloseTo(0.65, 2);
    expect(leafMat.metalness).toBe(0);
    expect(leafMesh.count).toBeGreaterThanOrEqual(100);
    expect(leafMesh.instanceColor).toBeDefined();
    const sampleColor = new THREE.Color();
    let greenLeaves = 0;
    let dryLeaves = 0;
    for (let i = 0; i < leafMesh.count; i += 1) {
      leafMesh.getColorAt(i, sampleColor);
      if (sampleColor.r > sampleColor.g * 1.02) {
        dryLeaves += 1;
      } else if (sampleColor.g > sampleColor.b) {
        greenLeaves += 1;
      }
    }
    expect(greenLeaves).toBeGreaterThan(leafMesh.count * 0.85);
    expect(dryLeaves / leafMesh.count).toBeLessThan(0.15);

    // Fake AO vertex colors: base plinth darker than mid-height stone
    const pos = stoneMesh.geometry.attributes.position as THREE.BufferAttribute;
    const col = stoneMesh.geometry.attributes.color as THREE.BufferAttribute;
    expect(col).toBeDefined();
    let baseLum = 0;
    let baseCount = 0;
    let midLum = 0;
    let midCount = 0;
    for (let i = 0; i < pos.count; i += 1) {
      const y = pos.getY(i);
      const lum = (col.getX(i) + col.getY(i) + col.getZ(i)) / 3;
      if (y < 0.14) {
        baseLum += lum;
        baseCount += 1;
      } else if (y > 2.2 && y < 2.8) {
        midLum += lum;
        midCount += 1;
      }
    }
    expect(baseCount).toBeGreaterThan(0);
    expect(midCount).toBeGreaterThan(0);
    expect(baseLum / baseCount).toBeLessThan(midLum / midCount - 0.12);

    // Asymmetric ruinSide: upper cornice/crown mass shifts away from the ruined side
    const meanUpperX = (arch: THREE.Group) => {
      const s = arch.getObjectByName('TempleArchwayStone') as THREE.Mesh;
      const p = s.geometry.attributes.position as THREE.BufferAttribute;
      let sumX = 0;
      let n = 0;
      for (let i = 0; i < p.count; i += 1) {
        if (p.getY(i) > 3.22) {
          sumX += p.getX(i);
          n += 1;
        }
      }
      return n > 0 ? sumX / n : 0;
    };
    expect(meanUpperX(archRightRuin)).toBeLessThan(-0.15);
    expect(meanUpperX(archLeftRuin)).toBeGreaterThan(0.15);

    // Scale matches legacy archway footprint (~2.9–3.2 wide, ~3.5–3.8 tall)
    const box = new THREE.Box3().setFromObject(archRightRuin);
    expect(box.max.x - box.min.x).toBeGreaterThan(2.8);
    expect(box.max.x - box.min.x).toBeLessThan(3.5);
    expect(box.max.y).toBeGreaterThan(3.4);
    expect(box.max.y).toBeLessThan(4.0);

    // Full arena integration mounts both opposite-ruin archways sharing the exact same pillar & ivy materials
    const manager = createTempleArena({ highFx: true, initialMode: 'day', themeId: 'default' });
    const leftMounted = manager.root.getObjectByName('TempleArchway_right');
    const rightMounted = manager.root.getObjectByName('TempleArchway_left');
    const anyPillarStone = manager.root.getObjectByName('TemplePillarStone') as THREE.Mesh;
    expect(leftMounted).toBeDefined();
    expect(rightMounted).toBeDefined();
    expect((leftMounted?.getObjectByName('TempleArchwayStone') as THREE.Mesh).material).toBe(
      anyPillarStone.material,
    );
    expect((rightMounted?.getObjectByName('TempleArchwayStone') as THREE.Mesh).material).toBe(
      anyPillarStone.material,
    );
    const leftLeaves = leftMounted?.getObjectByName('TempleArchwayIvyLeaves') as THREE.InstancedMesh;
    const rightLeaves = rightMounted?.getObjectByName('TempleArchwayIvyLeaves') as THREE.InstancedMesh;
    expect(leftLeaves.material).toBe(rightLeaves.material);

    manager.dispose();
    tracker.dispose();
  });

  it('builds reusable IvyVineBuilder with curved base-pivot leaf, tapered thin stems, and climbing/hanging tapering', () => {
    const tracker = new TempleResourceTracker();
    const mats = createIvyMaterials(tracker);

    // 1. Alpha-cutout English Ivy material & woody stem material
    expect(mats.leafMaterial.map).toBe(mats.leafTexture);
    expect(mats.leafMaterial.alphaTest).toBe(0.5);
    expect(mats.leafMaterial.side).toBe(THREE.DoubleSide);
    expect(mats.leafMaterial.roughness).toBeCloseTo(0.65, 2);
    expect(mats.leafMaterial.metalness).toBe(0);
    expect(mats.stemMaterial.color.getHexString()).toBe('4a472e');
    expect(mats.stemMaterial.roughness).toBeCloseTo(0.9, 2);

    // 2. Curved 2x2 leaf geometry with pivot at petiole base (y = 0) and non-flat 3D arch
    const leafGeo = createCurvedIvyLeafGeometry();
    tracker.geo(leafGeo);
    const lPos = leafGeo.attributes.position as THREE.BufferAttribute;
    expect(lPos.count).toBe(9); // PlaneGeometry(w, h, 2, 2) -> 3x3 vertices
    leafGeo.computeBoundingBox();
    const lb = leafGeo.boundingBox!;
    expect(lb.min.y).toBeCloseTo(0, 4);
    expect(lb.max.y).toBeGreaterThan(0.06);
    expect(lb.max.y).toBeLessThan(0.09);
    expect(lb.max.z - lb.min.z).toBeGreaterThan(0.005);

    // 3. Tapered tube stem: start ring radius strictly larger than tip ring radius
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0.5, 0),
      new THREE.Vector3(0, 1.0, 0),
    ]);
    const tubeGeo = createTaperedVineTubeGeometry(curve, 12, 0.022, 0.005, 5);
    tracker.geo(tubeGeo);
    const tPos = tubeGeo.attributes.position as THREE.BufferAttribute;
    let startAvgR = 0;
    let startN = 0;
    let endAvgR = 0;
    let endN = 0;
    for (let i = 0; i < tPos.count; i += 1) {
      const r = Math.hypot(tPos.getX(i), tPos.getZ(i));
      const y = tPos.getY(i);
      if (y < 0.05) {
        startAvgR += r;
        startN += 1;
      } else if (y > 0.95) {
        endAvgR += r;
        endN += 1;
      }
    }
    expect(startAvgR / startN).toBeCloseTo(0.022, 3);
    expect(endAvgR / endN).toBeCloseTo(0.005, 3);

    // 4. Full buildIvyVines with climbing + hanging tendrils produces scale-tapered leaves
    const anchor = new THREE.Vector3(0, 2.0, 0.3);
    const hangingPts = createHangingTendrilPoints(anchor, 0.9, 0.03, 0.02, 0.5);
    const ivyGrp = buildIvyVines({
      vines: [{ kind: 'hanging', points: hangingPts, startRadius: 0.012, endRadius: 0.004 }],
      seed: 42,
      highFx: true,
      materials: mats,
      tracker,
    });
    const inst = ivyGrp.getObjectByName('IvyVineLeaves') as THREE.InstancedMesh;
    expect(inst).toBeInstanceOf(THREE.InstancedMesh);
    expect(inst.receiveShadow).toBe(true);
    expect(inst.castShadow).toBe(false);

    // Leaves near top anchor (y > 1.75) should average larger scale than leaves near bottom tip (y < 1.35)
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    let topScaleSum = 0;
    let topCount = 0;
    let tipScaleSum = 0;
    let tipCount = 0;
    for (let i = 0; i < inst.count; i += 1) {
      inst.getMatrixAt(i, m);
      m.decompose(p, q, s);
      if (p.y > 1.75) {
        topScaleSum += s.x;
        topCount += 1;
      } else if (p.y < 1.35) {
        tipScaleSum += s.x;
        tipCount += 1;
      }
    }
    expect(topCount).toBeGreaterThan(0);
    expect(tipCount).toBeGreaterThan(0);
    expect(topScaleSum / topCount).toBeGreaterThan(tipScaleSum / tipCount + 0.2);

    tracker.dispose();
  });

  it('builds procedural TempleBrazier with Oxidized Bronze PBR, 2-layer flame shader, rising embers, and calibrated 4-corner lights', () => {
    const tracker = new TempleResourceTracker();
    const pillarMats = createTemplePillarMaterials(true, tracker);
    const ivyMats = createIvyMaterials(tracker);
    const sharedAssets = createTempleBrazierSharedAssets(true, pillarMats, ivyMats, tracker);

    // 1. Material reuse & Oxidized Bronze PBR checks
    expect(sharedAssets.materials.limestone).toBe(pillarMats.limestone);
    expect(sharedAssets.materials.antiqueGold).toBe(pillarMats.antiqueGold);
    expect(sharedAssets.materials.oxidizedBronze.metalness).toBeCloseTo(0.78, 2);
    expect(sharedAssets.materials.oxidizedBronze.envMapIntensity).toBeCloseTo(1.3, 2);
    expect(sharedAssets.materials.oxidizedBronze.map).toBeDefined();
    expect(sharedAssets.materials.oxidizedBronze.roughnessMap).toBeDefined();
    expect(sharedAssets.materials.oxidizedBronze.bumpMap).toBeDefined();
    expect(sharedAssets.materials.charcoalEmber.color.getHexString()).toBe('1b1715');
    expect(sharedAssets.materials.charcoalEmber.emissiveMap).toBeDefined();

    // 2. Single brazier instance structure, shaders, sparks, and Day/Night light calibration
    const brazier = createTempleBrazier({
      name: 'test_brazier',
      seed: 17.3,
      highFx: true,
      includeIvy: true,
      initialMode: 'day',
      sharedAssets,
      tracker,
    });

    const outerFlame = brazier.group.getObjectByName('TempleBrazierFlameOuter') as THREE.Mesh<
      THREE.BufferGeometry,
      THREE.ShaderMaterial
    >;
    const innerFlame = brazier.group.getObjectByName('TempleBrazierFlameInner') as THREE.Mesh<
      THREE.BufferGeometry,
      THREE.ShaderMaterial
    >;
    const embers = brazier.group.getObjectByName('TempleBrazierEmbers') as THREE.Points<
      THREE.BufferGeometry,
      THREE.ShaderMaterial
    >;
    expect(outerFlame).toBeDefined();
    expect(innerFlame).toBeDefined();
    expect(embers).toBeDefined();

    expect(outerFlame.material.blending).toBe(THREE.NormalBlending);
    expect(outerFlame.material.transparent).toBe(true);
    expect(outerFlame.material.depthWrite).toBe(false);
    expect(outerFlame.material.side).toBe(THREE.DoubleSide);

    expect(innerFlame.material.blending).toBe(THREE.AdditiveBlending);
    expect(innerFlame.material.transparent).toBe(true);
    expect(innerFlame.material.depthWrite).toBe(false);
    expect(innerFlame.material.side).toBe(THREE.DoubleSide);

    const sparkAttr = embers.geometry.attributes.position as THREE.BufferAttribute;
    expect(sparkAttr.count).toBeGreaterThanOrEqual(24);
    expect(sparkAttr.count).toBeLessThanOrEqual(36);

    // PointLight properties & Day/Night calibration
    expect(brazier.light.color.getHexString()).toBe('ff8c2b');
    expect(brazier.light.distance).toBe(7);
    expect(brazier.light.decay).toBe(2);
    expect(brazier.light.castShadow).toBe(false);
    expect(brazier.light.intensity).toBeGreaterThanOrEqual(0.9);
    expect(brazier.light.intensity).toBeLessThanOrEqual(1.2);

    brazier.setTimeOfDay('night');
    expect(brazier.light.intensity).toBeGreaterThanOrEqual(3.5);
    expect(brazier.light.intensity).toBeLessThanOrEqual(4.5);

    brazier.update(2.5, 0.016);
    expect(outerFlame.material.uniforms.uTime.value).toBeCloseTo(2.5, 3);
    expect(innerFlame.material.uniforms.uTime.value).toBeGreaterThan(2.5);
    expect(embers.material.uniforms.uTime.value).toBeCloseTo(2.5, 3);

    // 3. Full arena check: ALL 4 corners (including bottom_right) are lit, animated, and share geometries & pillar materials
    const manager = createTempleArena({ highFx: true, initialMode: 'night', themeId: 'default' });
    manager.update(0.016, 1.5);

    const anyPillarStone = manager.root.getObjectByName('TemplePillarStone') as THREE.Mesh;
    const brazierGeos = new Set<THREE.BufferGeometry>();

    for (const corner of TEMPLE_BRAZIER_CORNERS) {
      const grp = manager.root.getObjectByName(corner.name) as THREE.Group;
      expect(grp, `${corner.name} must be mounted`).toBeDefined();

      const stone = grp.getObjectByName('TempleBrazierStone') as THREE.Mesh;
      const gold = grp.getObjectByName('TempleBrazierGold') as THREE.Mesh;
      const coal = grp.getObjectByName('TempleBrazierCoalBed') as THREE.Mesh<
        THREE.BufferGeometry,
        THREE.MeshStandardMaterial
      >;
      const flameO = grp.getObjectByName('TempleBrazierFlameOuter') as THREE.Mesh<
        THREE.BufferGeometry,
        THREE.ShaderMaterial
      >;
      const flameI = grp.getObjectByName('TempleBrazierFlameInner') as THREE.Mesh<
        THREE.BufferGeometry,
        THREE.ShaderMaterial
      >;
      const sparks = grp.getObjectByName('TempleBrazierEmbers') as THREE.Points<
        THREE.BufferGeometry,
        THREE.ShaderMaterial
      >;
      const light = grp.getObjectByName('TempleBrazierLight') as THREE.PointLight;

      expect(stone.material).toBe(anyPillarStone.material);
      expect(stone.castShadow).toBe(true);
      expect(gold.castShadow).toBe(true);
      brazierGeos.add(stone.geometry);

      // Verify elevated top-down silhouette & wider Antique Gold rim
      gold.geometry.computeBoundingBox();
      expect(gold.geometry.boundingBox!.max.y).toBeGreaterThan(1.02);
      expect(gold.geometry.boundingBox!.max.x).toBeGreaterThanOrEqual(0.45);

      // Every corner including brazier_bottom_right must have active 2-layer flames, glowing coals, embers & Night PointLight
      expect(flameO.material.uniforms.uTime.value).toBeCloseTo(1.5, 3);
      expect(flameI.material.uniforms.uTime.value).toBeGreaterThan(1.5);
      expect(sparks.material.uniforms.uTime.value).toBeCloseTo(1.5, 3);
      expect(coal.material.emissiveIntensity).toBeGreaterThan(2.0);
      expect(light.castShadow).toBe(false);
      expect(light.intensity).toBeGreaterThan(3.0);
    }

    // All 4 corners share the exact same merged stone geometry (1 geometry instance across all 4 braziers)
    expect(brazierGeos.size).toBe(1);

    manager.dispose();
    tracker.dispose();
  });

  it('builds 5-draw-call TempleCourtyardFloor with softened limestone, running-bond flagstones, focus vignette, gold coping inlay, and clean hand-zone grass', () => {
    const tracker = new TempleResourceTracker();
    const pillarMats = createTemplePillarMaterials(true, tracker);
    const courtyard = createTempleCourtyardFloor({
      seed: 307,
      highFx: true,
      pillarMaterials: pillarMats,
      tracker,
    });

    // Strictly 5 draw-call meshes
    expect(courtyard.children).toHaveLength(5);

    const mortar = courtyard.getObjectByName('OuterCourtyardTerrace') as THREE.Mesh<
      THREE.BufferGeometry,
      THREE.MeshStandardMaterial
    >;
    const flagstones = courtyard.getObjectByName('TempleCourtyardFlagstones') as THREE.InstancedMesh<
      THREE.BufferGeometry,
      THREE.MeshStandardMaterial
    >;
    const copingStone = courtyard.getObjectByName('TempleCourtyardCopingStone') as THREE.Mesh<
      THREE.BufferGeometry,
      THREE.MeshStandardMaterial
    >;
    const copingGold = courtyard.getObjectByName('TempleCourtyardCopingGold') as THREE.Mesh;
    const tufts = courtyard.getObjectByName('TempleCourtyardGrassTufts') as THREE.InstancedMesh<
      THREE.BufferGeometry,
      THREE.MeshStandardMaterial
    >;

    expect(mortar).toBeInstanceOf(THREE.Mesh);
    expect(flagstones).toBeInstanceOf(THREE.InstancedMesh);
    expect(copingStone).toBeInstanceOf(THREE.Mesh);
    expect(copingGold).toBeInstanceOf(THREE.Mesh);
    expect(tufts).toBeInstanceOf(THREE.InstancedMesh);

    // 1. Softened Courtyard Limestone PBR + per-instance UV offset attribute
    expect(flagstones.material.bumpScale).toBeGreaterThanOrEqual(0.03);
    expect(flagstones.material.bumpScale).toBeLessThanOrEqual(0.045);
    expect(flagstones.material.metalness).toBeCloseTo(0.02, 3);
    expect(flagstones.material.map).toBeDefined();
    expect(flagstones.material.bumpMap).toBeDefined();
    expect(flagstones.material.roughnessMap).toBeDefined();
    expect(flagstones.geometry.attributes.aUvOffset).toBeDefined();
    expect(flagstones.receiveShadow).toBe(true);
    expect(flagstones.castShadow).toBe(false);

    // 2. Ultra-shallow warm-sand mortar bed (y = -0.0045) with Focus Vignette shader hook, harmonized coping limestone & shared Antique Gold inlay
    mortar.geometry.computeBoundingBox();
    expect(mortar.geometry.boundingBox!.max.y).toBeCloseTo(-0.0045, 3);
    expect(mortar.material.roughness).toBeCloseTo(0.96, 2);
    expect(mortar.material.customProgramCacheKey?.()).toBe('courtyard-mortar-vignette');
    expect(copingStone.material).not.toBe(flagstones.material);
    expect(copingStone.material.color.getHexString()).toBe('d2c7b1');
    expect(copingStone.material.roughness).toBeCloseTo(0.85, 2);
    expect(copingGold.material).toBe(pillarMats.antiqueGold);

    // 3. Varied ashlar flagstone widths (0.65x/1.0x/1.45x) & synced 15-20% Focus Vignette toward outer/foreground edges
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const c = new THREE.Color();
    let nearLumSum = 0;
    let nearN = 0;
    let farLumSum = 0;
    let farN = 0;
    let minWidth = Infinity;
    let maxWidth = 0;
    for (let i = 0; i < flagstones.count; i += 1) {
      flagstones.getMatrixAt(i, m);
      m.decompose(p, q, s);
      if (p.z < 5.0) {
        minWidth = Math.min(minWidth, s.x);
        maxWidth = Math.max(maxWidth, s.x);
      }
      flagstones.getColorAt(i, c);
      const lum = (c.r + c.g + c.b) / 3;
      const dist = Math.hypot(Math.max(0, Math.abs(p.x) - 5.38), Math.max(0, Math.abs(p.z) - 3.83));
      if (dist > 0.9 && dist < 1.8) {
        nearLumSum += lum;
        nearN += 1;
      } else if (dist > 5.5) {
        farLumSum += lum;
        farN += 1;
      }
    }
    expect(maxWidth / minWidth).toBeGreaterThan(1.7);
    expect(nearN).toBeGreaterThan(6);
    expect(farN).toBeGreaterThan(14);
    const darkeningRatio = 1 - (farLumSum / farN) / (nearLumSum / nearN);
    expect(darkeningRatio).toBeGreaterThan(0.13);
    expect(darkeningRatio).toBeLessThan(0.25);

    // 4. Flat ground-hugging olive moss patches: alphaTest 0.5, roughness 0.9, zero clutter in foreground player-hand zone
    expect(tufts.material.alphaTest).toBe(0.5);
    expect(tufts.material.roughness).toBeCloseTo(0.9, 2);
    expect(tufts.material.side).toBe(THREE.DoubleSide);
    expect(tufts.receiveShadow).toBe(true);
    expect(tufts.castShadow).toBe(false);
    tufts.geometry.computeBoundingBox();
    expect(tufts.geometry.boundingBox!.max.y - tufts.geometry.boundingBox!.min.y).toBeLessThan(0.01);
    for (let i = 0; i < tufts.count; i += 1) {
      tufts.getMatrixAt(i, m);
      m.decompose(p, q, s);
      const inCleanHandZone = Math.abs(p.x) < 6.4 && p.z > 3.2;
      expect(inCleanHandZone, `moss #${i} at (${p.x.toFixed(2)}, ${p.z.toFixed(2)}) must stay out of foreground hand zone`).toBe(false);
    }

    tracker.dispose();
  });

  it('builds merged procedural TempleBalustrade sharing pillar/ivy materials, Lathe balusters, shadows, and rear placement', () => {
    const tracker = new TempleResourceTracker();
    const pillarMats = createTemplePillarMaterials(true, tracker);
    const ivyMats = createIvyMaterials(tracker);
    const sharedBalGeo = createSharedBalusterGeometry(true, tracker);

    const leftBal = createTempleBalustrade({
      length: 1.72,
      balusterCount: 5,
      seed: 19.4,
      ruinLevel: 0.35,
      includeIvy: true,
      ivySide: 'left',
      highFx: true,
      sharedBalusterGeo: sharedBalGeo,
      materials: pillarMats,
      ivyMaterials: ivyMats,
      tracker,
      name: 'test_bal_left',
    });

    const stone = leftBal.getObjectByName('TempleBalustradeStone') as THREE.Mesh;
    const gold = leftBal.getObjectByName('TempleBalustradeGold') as THREE.Mesh;
    const ivyStems = leftBal.getObjectByName('TempleBalustradeIvyStems') as THREE.Mesh;
    const ivyLeaves = leftBal.getObjectByName('TempleBalustradeIvyLeaves') as THREE.InstancedMesh;

    // 1 merged Stone + 1 merged Gold + 1 Ivy Stems + 1 Instanced Ivy Leaves = 4 meshes
    expect(leftBal.children).toHaveLength(4);
    expect(stone.material).toBe(pillarMats.limestone);
    expect(gold.material).toBe(pillarMats.antiqueGold);
    expect(ivyLeaves.material).toBe(ivyMats.leafMaterial);

    // Shadow flags: stone & gold cast/receive shadows (for sunlight baluster-gap shadows); leaves receive only
    expect(stone.castShadow).toBe(true);
    expect(stone.receiveShadow).toBe(true);
    expect(gold.castShadow).toBe(true);
    expect(gold.receiveShadow).toBe(true);
    expect(ivyLeaves.receiveShadow).toBe(true);
    expect(ivyLeaves.castShadow).toBe(false);

    // Fake AO grounding vertex colors: base curb darker & moss-tinted vs top handrail
    const pos = stone.geometry.attributes.position as THREE.BufferAttribute;
    const col = stone.geometry.attributes.color as THREE.BufferAttribute;
    expect(col).toBeDefined();
    let baseLum = 0;
    let baseN = 0;
    let topLum = 0;
    let topN = 0;
    for (let i = 0; i < pos.count; i += 1) {
      const y = pos.getY(i);
      const lum = (col.getX(i) + col.getY(i) + col.getZ(i)) / 3;
      if (y < 0.05) {
        baseLum += lum;
        baseN += 1;
      } else if (y > 0.72) {
        topLum += lum;
        topN += 1;
      }
    }
    expect(baseN).toBeGreaterThan(0);
    expect(topN).toBeGreaterThan(0);
    expect(baseLum / baseN).toBeLessThan(topLum / topN - 0.14);

    // Compact height keeping rear horizon/skyline unobstructed
    const box = new THREE.Box3().setFromObject(leftBal);
    expect(box.max.x - box.min.x).toBeGreaterThan(1.65);
    expect(box.max.y).toBeGreaterThan(0.84);
    expect(box.max.y).toBeLessThan(1.05);

    // Full arena integration mounts both rear balustrades sharing exact pillar & ivy materials
    const manager = createTempleArena({ highFx: true, initialMode: 'day', themeId: 'default' });
    manager.root.updateMatrixWorld(true);
    const rearLeft = manager.root.getObjectByName('TempleBalustrade_rear_left') as THREE.Group;
    const rearRight = manager.root.getObjectByName('TempleBalustrade_rear_right') as THREE.Group;
    const anyPillarStone = manager.root.getObjectByName('TemplePillarStone') as THREE.Mesh;
    expect(rearLeft).toBeDefined();
    expect(rearRight).toBeDefined();
    expect((rearLeft.getObjectByName('TempleBalustradeStone') as THREE.Mesh).material).toBe(
      anyPillarStone.material,
    );
    expect((rearRight.getObjectByName('TempleBalustradeStone') as THREE.Mesh).material).toBe(
      anyPillarStone.material,
    );
    const rearLeftBox = new THREE.Box3().setFromObject(rearLeft);
    expect(rearLeftBox.min.y).toBeGreaterThan(0.06);
    expect(rearLeftBox.max.y).toBeLessThan(1.15);

    expect(ivyStems).toBeInstanceOf(THREE.Mesh);
    manager.dispose();
    tracker.dispose();
  });

  it('builds procedural TempleRuinsKit with shared materials, 3 modular ruins, grounded rubble InstancedMesh, sand decals, and shadow rules', () => {
    const tracker = new TempleResourceTracker();
    const pillarMats = createTemplePillarMaterials(true, tracker);
    const ivyMats = createIvyMaterials(tracker);

    // 1. Reusable 16-flute drum helper from TemplePillar.ts (radialSegments 24-28 + craggy dual caps, deeper right-end break)
    const drumParts = createTempleFlutedDrumGeometries({
      radius: 0.265,
      length: 1.08,
      seed: 14.7,
      highFx: true,
      topBreakAmp: 0.27,
      bottomBreakAmp: 0.19,
    });
    expect(drumParts.radialSegments).toBeGreaterThanOrEqual(24);
    expect(drumParts.radialSegments).toBeLessThanOrEqual(28);
    drumParts.topCap.computeBoundingBox();
    drumParts.bottomCap.computeBoundingBox();
    const topSpreadY = drumParts.topCap.boundingBox!.max.y - drumParts.topCap.boundingBox!.min.y;
    const botSpreadY = drumParts.bottomCap.boundingBox!.max.y - drumParts.bottomCap.boundingBox!.min.y;
    expect(topSpreadY, 'right-facing fracture cap must match upright broken pillar cragginess').toBeGreaterThan(0.14);
    expect(botSpreadY, 'left fracture cap must be jagged, never flat').toBeGreaterThan(0.08);
    drumParts.shaft.dispose();
    drumParts.topCap.dispose();
    drumParts.bottomCap.dispose();

    // 2. Angular rubble prototype is watertight with normalized y in [0, 1] and Fake AO vertex colors
    const rubbleProto = createAngularRubbleGeometry(42, 1);
    rubbleProto.computeBoundingBox();
    expect(rubbleProto.boundingBox!.min.y).toBeCloseTo(0, 4);
    expect(rubbleProto.boundingBox!.max.y).toBeCloseTo(1, 4);
    expect(rubbleProto.attributes.color).toBeDefined();
    rubbleProto.dispose();

    // 3. Individual modular builders
    const drum = createFallenColumnDrum({ materials: pillarMats, ivyMaterials: ivyMats, tracker });
    const drumStone = drum.getObjectByName('TempleRuinsFallenDrumStone') as THREE.Mesh;
    const drumGold = drum.getObjectByName('TempleRuinsFallenDrumGold') as THREE.Mesh;
    const drumIvyLeaves = drum.getObjectByName('TempleRuinsFallenDrumIvyLeaves') as THREE.InstancedMesh;
    expect(drumStone.material).toBe(pillarMats.limestone);
    expect(drumGold.material).toBe(pillarMats.antiqueGold);
    expect(drumStone.castShadow).toBe(true);
    expect(drumStone.receiveShadow).toBe(true);
    expect(drumGold.castShadow).toBe(true);
    expect(drumGold.receiveShadow).toBe(true);
    expect(drumIvyLeaves.material).toBe(ivyMats.leafMaterial);
    expect(drumIvyLeaves.castShadow).toBe(false);
    expect(drumIvyLeaves.receiveShadow).toBe(true);
    expect(drumIvyLeaves.count).toBeGreaterThanOrEqual(4);
    expect(drumIvyLeaves.count).toBeLessThanOrEqual(18);

    const beam = createFallenFriezeBeam({ materials: pillarMats, ivyMaterials: ivyMats, tracker });
    const beamStone = beam.getObjectByName('TempleRuinsFriezeBeamStone') as THREE.Mesh;
    const beamGold = beam.getObjectByName('TempleRuinsFriezeBeamGold') as THREE.Mesh;
    const beamIvyLeaves = beam.getObjectByName('TempleRuinsFriezeBeamIvyLeaves') as THREE.InstancedMesh;
    expect(beamStone.material).toBe(pillarMats.limestone);
    expect(beamGold.material).toBe(pillarMats.antiqueGold);
    expect(beamStone.castShadow).toBe(true);
    expect(beamGold.castShadow).toBe(true);
    expect(beamIvyLeaves.castShadow).toBe(false);
    expect(beamIvyLeaves.receiveShadow).toBe(true);
    expect(beamIvyLeaves.count).toBeGreaterThanOrEqual(4);
    expect(beamIvyLeaves.count).toBeLessThanOrEqual(18);

    // Fake AO check on frieze beam: lower contact vertices darker than top cornice vertices
    const bPos = beamStone.geometry.attributes.position as THREE.BufferAttribute;
    const bCol = beamStone.geometry.attributes.color as THREE.BufferAttribute;
    let lowLum = 0;
    let lowN = 0;
    let highLum = 0;
    let highN = 0;
    for (let i = 0; i < bPos.count; i += 1) {
      const y = bPos.getY(i);
      const lum = (bCol.getX(i) + bCol.getY(i) + bCol.getZ(i)) / 3;
      if (y < 0.05) {
        lowLum += lum;
        lowN += 1;
      } else if (y > 0.44) {
        highLum += lum;
        highN += 1;
      }
    }
    expect(lowN).toBeGreaterThan(0);
    expect(highN).toBeGreaterThan(0);
    expect(lowLum / lowN).toBeLessThan(highLum / highN - 0.14);

    // Cornice fragment: clean (no ivy), single merged stone mesh, strictly low profile (<= 0.30)
    const cornice = createCorniceFragment({ materials: pillarMats, tracker });
    expect(cornice.children).toHaveLength(1);
    const corniceStone = cornice.getObjectByName('TempleRuinsCorniceFragmentStone') as THREE.Mesh;
    expect(corniceStone.material).toBe(pillarMats.limestone);
    expect(corniceStone.castShadow).toBe(true);
    expect(corniceStone.receiveShadow).toBe(true);
    const corniceBox = new THREE.Box3().setFromObject(cornice);
    expect(corniceBox.max.y).toBeLessThanOrEqual(0.30);

    // 4. Full Ruins Kit assembly (highFx & lowFx): rubble count in [35..55], 10-15% embedded, decals at y = 0.004
    for (const highFx of [true, false]) {
      const kit = createTempleRuinsKit({ highFx, materials: pillarMats, ivyMaterials: ivyMats, tracker });
      const rubble = kit.getObjectByName('TempleRuinsRubbleInstanced') as THREE.InstancedMesh;
      const decals = kit.getObjectByName('TempleRuinsSandDecals') as THREE.Mesh<
        THREE.BufferGeometry,
        THREE.MeshStandardMaterial
      >;
      const moss = kit.getObjectByName('TempleRuinsMossPatches') as THREE.InstancedMesh;

      expect(rubble).toBeInstanceOf(THREE.InstancedMesh);
      expect(rubble.material).toBe(pillarMats.limestone);
      expect(rubble.castShadow).toBe(false);
      expect(rubble.receiveShadow).toBe(true);
      expect(rubble.count).toBeGreaterThanOrEqual(35);
      expect(rubble.count).toBeLessThanOrEqual(55);

      const m = new THREE.Matrix4();
      const p = new THREE.Vector3();
      const q = new THREE.Quaternion();
      const s = new THREE.Vector3();
      for (let i = 0; i < rubble.count; i += 1) {
        rubble.getMatrixAt(i, m);
        m.decompose(p, q, s);
        const sinkRatio = -p.y / s.y;
        expect(sinkRatio, `rubble #${i} must sink 10-15% below y=0`).toBeGreaterThanOrEqual(0.099);
        expect(sinkRatio, `rubble #${i} must sink 10-15% below y=0`).toBeLessThanOrEqual(0.151);
        const overlapsGoldBoard = Math.abs(p.x) < 5.38 && Math.abs(p.z) < 3.83;
        expect(overlapsGoldBoard, `rubble #${i} at (${p.x.toFixed(2)}, ${p.z.toFixed(2)}) must stay outside gold border`).toBe(false);
      }

      expect(decals).toBeInstanceOf(THREE.Mesh);
      expect(decals.castShadow).toBe(false);
      expect(decals.receiveShadow).toBe(true);
      expect(decals.material.color.getHexString()).toBe('cbbda4');
      expect(decals.material.polygonOffset).toBe(true);
      expect(decals.material.depthWrite).toBe(false);
      expect(decals.material.transparent).toBe(true);
      decals.geometry.computeBoundingBox();
      expect(decals.geometry.boundingBox!.min.y).toBeCloseTo(0.004, 4);
      expect(decals.geometry.boundingBox!.max.y).toBeCloseTo(0.004, 4);

      expect(moss).toBeInstanceOf(THREE.InstancedMesh);
      expect(moss.castShadow).toBe(false);
      expect(moss.receiveShadow).toBe(true);
      const cornicePlacement = TEMPLE_RUINS_KIT_PLACEMENTS.find((x) => x.kind === 'cornice_fragment')!;
      for (let i = 0; i < moss.count; i += 1) {
        moss.getMatrixAt(i, m);
        m.decompose(p, q, s);
        expect(Math.hypot(p.x - cornicePlacement.x, p.z - cornicePlacement.z)).toBeGreaterThan(0.75);
      }
    }

    // 5. Full Arena integration: all 3 placements sit strictly outside the gold border & share pillar materials
    const manager = createTempleArena({ highFx: true, initialMode: 'day', themeId: 'default' });
    manager.root.updateMatrixWorld(true);
    const anyPillarStone = manager.root.getObjectByName('TemplePillarStone') as THREE.Mesh;
    const mountedKit = manager.root.getObjectByName('TempleRuinsKit') as THREE.Group;
    expect(mountedKit).toBeDefined();

    for (const spec of TEMPLE_RUINS_KIT_PLACEMENTS) {
      const cluster = mountedKit.getObjectByName(spec.name) as THREE.Group;
      expect(cluster, `${spec.name} must be mounted in arena`).toBeDefined();
      const box = new THREE.Box3().setFromObject(cluster);
      // Verify bounding box stays outside the gold border rectangle (|x| <= 5.38, |z| <= 3.83)
      const clearX = box.max.x < -5.38 || box.min.x > 5.38;
      const clearZ = box.min.z > 3.83 || box.max.z < -3.83;
      expect(
        clearX || clearZ,
        `${spec.name} box X[${box.min.x.toFixed(2)}, ${box.max.x.toFixed(2)}] Z[${box.min.z.toFixed(2)}, ${box.max.z.toFixed(2)}] must not overlap gold border`,
      ).toBe(true);
      if (spec.kind === 'fallen_frieze_beam') {
        // Extra ~0.22u clearance off the bottom-right corner of the gold border frame (z = 3.83)
        expect(box.min.z).toBeGreaterThan(4.08);
      }
    }

    const mountedRubble = mountedKit.getObjectByName('TempleRuinsRubbleInstanced') as THREE.InstancedMesh;
    expect(mountedRubble.material).toBe(anyPillarStone.material);

    manager.setTimeOfDay('night', 0);
    manager.update(0.016, 1.0);
    expect(() => manager.dispose()).not.toThrow();
    tracker.dispose();
  });

  it('builds procedural TempleTerraceBorder with shared limestone, bump-mapped gold frieze, instanced dentils/rubble, asymmetric ivy, and clean footprint', () => {
    const tracker = new TempleResourceTracker();
    const pillarMats = createTemplePillarMaterials(true, tracker);
    const ivyMats = createIvyMaterials(tracker);

    const borderA = createTempleTerraceBorder({
      chippedCornerSeed: 512,
      highFx: true,
      materials: pillarMats,
      ivyMaterials: ivyMats,
      tracker,
    });
    const borderB = createTempleTerraceBorder({
      chippedCornerSeed: 997,
      highFx: true,
      materials: pillarMats,
      ivyMaterials: ivyMats,
      tracker,
    });

    const stoneL = borderA.getObjectByName('TempleTerraceStone_left') as THREE.Mesh;
    const stoneR = borderA.getObjectByName('TempleTerraceStone_right') as THREE.Mesh;
    const stoneRear = borderA.getObjectByName('TempleTerraceStone_rear') as THREE.Mesh;
    const goldL = borderA.getObjectByName('TempleTerraceGold_left') as THREE.Mesh<
      THREE.BufferGeometry,
      THREE.MeshStandardMaterial
    >;
    const goldR = borderA.getObjectByName('TempleTerraceGold_right') as THREE.Mesh<
      THREE.BufferGeometry,
      THREE.MeshStandardMaterial
    >;
    const dentils = borderA.getObjectByName('TempleTerraceDentilsInstanced') as THREE.InstancedMesh;
    const rubble = borderA.getObjectByName('TempleTerraceRubbleInstanced') as THREE.InstancedMesh;
    const sandSeams = borderA.getObjectByName('TempleTerraceSandSeams') as THREE.Mesh<
      THREE.BufferGeometry,
      THREE.MeshStandardMaterial
    >;
    const moss = borderA.getObjectByName('TempleTerraceMossPatches') as THREE.InstancedMesh;
    const ivyL = borderA.getObjectByName('TempleTerraceIvyLeaves_left') as THREE.InstancedMesh;
    const ivyR = borderA.getObjectByName('TempleTerraceIvyLeaves_right') as THREE.InstancedMesh;

    // 1. Shared Weathered Limestone & Bump-Mapped Antique Gold PBR + Shared Ivy materials
    expect(stoneL.material).toBe(pillarMats.limestone);
    expect(stoneR.material).toBe(pillarMats.limestone);
    expect(stoneRear.material).toBe(pillarMats.limestone);
    expect(dentils.material).toBe(pillarMats.limestone);
    expect(rubble.material).toBe(pillarMats.limestone);

    expect(goldL.material).toBe(goldR.material);
    expect(goldL.material.color.getHexString()).toBe('b89242');
    expect(goldL.material.metalness).toBeCloseTo(0.85, 2);
    expect(goldL.material.roughness).toBeCloseTo(0.35, 2);
    expect(goldL.material.envMapIntensity).toBeGreaterThanOrEqual(1.3);
    expect(goldL.material.envMapIntensity).toBeLessThanOrEqual(1.4);
    expect(goldL.material.bumpMap).toBeDefined();
    expect(goldL.material.bumpScale).toBeGreaterThan(0.02);

    expect(ivyL.material).toBe(ivyMats.leafMaterial);
    expect(ivyR.material).toBe(ivyMats.leafMaterial);

    // 2. Shadow rules: main merged stone/gold cast & receive; instanced rubble, sand seams, moss & ivy receive only
    expect(stoneL.castShadow).toBe(true);
    expect(stoneL.receiveShadow).toBe(true);
    expect(stoneR.castShadow).toBe(true);
    expect(stoneR.receiveShadow).toBe(true);
    expect(stoneRear.castShadow).toBe(true);
    expect(goldL.castShadow).toBe(true);
    expect(goldR.castShadow).toBe(true);

    expect(dentils.count).toBeGreaterThan(30);
    expect(dentils.receiveShadow).toBe(true);
    expect(rubble.count).toBeGreaterThanOrEqual(8);
    expect(rubble.castShadow).toBe(false);
    expect(rubble.receiveShadow).toBe(true);
    expect(ivyL.castShadow).toBe(false);
    expect(ivyL.receiveShadow).toBe(true);
    expect(ivyR.castShadow).toBe(false);
    expect(ivyR.receiveShadow).toBe(true);
    expect(moss.castShadow).toBe(false);
    expect(moss.receiveShadow).toBe(true);

    expect(sandSeams.material.color.getHexString()).toBe('cbbda4');
    expect(sandSeams.material.polygonOffset).toBe(true);
    expect(sandSeams.material.depthWrite).toBe(false);
    expect(sandSeams.castShadow).toBe(false);
    expect(sandSeams.receiveShadow).toBe(true);

    // 3. Soft Fake AO vertex colors: lower plinth subtly darker than top coping without harsh contrast
    const posL = stoneL.geometry.attributes.position as THREE.BufferAttribute;
    const colL = stoneL.geometry.attributes.color as THREE.BufferAttribute;
    let baseLum = 0;
    let baseN = 0;
    let topLum = 0;
    let topN = 0;
    let minLum = 1;
    for (let i = 0; i < posL.count; i += 1) {
      const y = posL.getY(i);
      const lum = (colL.getX(i) + colL.getY(i) + colL.getZ(i)) / 3;
      if (lum < minLum) minLum = lum;
      if (y >= -0.02 && y < 0.04) {
        baseLum += lum;
        baseN += 1;
      } else if (y > 0.21) {
        topLum += lum;
        topN += 1;
      }
    }
    expect(baseN).toBeGreaterThan(0);
    expect(topN).toBeGreaterThan(0);
    expect(baseLum / baseN).toBeLessThan(topLum / topN - 0.08);
    expect(minLum).toBeGreaterThanOrEqual(0.54);

    // 3b. Strict 90° orthogonal alignment (zero outward flare/curve) & low stepped curb profile (~35% height)
    for (const pt of LEFT_TERRACE_CONTOUR) expect(pt.x).toBe(-TERRACE_FLANK_X);
    for (const pt of RIGHT_TERRACE_CONTOUR) expect(pt.x).toBe(TERRACE_FLANK_X);
    for (const pt of REAR_TERRACE_CONTOUR) expect(pt.z).toBe(TERRACE_REAR_Z);
    stoneL.geometry.computeBoundingBox();
    expect(stoneL.geometry.boundingBox!.max.y).toBeGreaterThan(0.22);
    expect(stoneL.geometry.boundingBox!.max.y).toBeLessThanOrEqual(0.34);
    expect(stoneL.geometry.boundingBox!.max.z).toBeLessThan(5.35);

    // 4. Asymmetric left vs right single-strand ivy Z placement
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    let leftIvyZ = 0;
    for (let i = 0; i < ivyL.count; i += 1) {
      ivyL.getMatrixAt(i, m);
      m.decompose(p, q, s);
      leftIvyZ += p.z;
    }
    let rightIvyZ = 0;
    for (let i = 0; i < ivyR.count; i += 1) {
      ivyR.getMatrixAt(i, m);
      m.decompose(p, q, s);
      rightIvyZ += p.z;
    }
    expect(Math.abs(leftIvyZ / ivyL.count - rightIvyZ / ivyR.count)).toBeGreaterThan(0.8);

    // 5. chippedCornerSeed alters vertex geometry deterministically
    const stoneLB = borderB.getObjectByName('TempleTerraceStone_left') as THREE.Mesh;
    const posA = stoneL.geometry.attributes.position as THREE.BufferAttribute;
    const posB = stoneLB.geometry.attributes.position as THREE.BufferAttribute;
    let maxDiff = 0;
    const nCheck = Math.min(posA.count, posB.count);
    for (let i = 0; i < nCheck; i += 1) {
      maxDiff = Math.max(
        maxDiff,
        Math.abs(posA.getX(i) - posB.getX(i)) +
          Math.abs(posA.getY(i) - posB.getY(i)) +
          Math.abs(posA.getZ(i) - posB.getZ(i)),
      );
    }
    expect(maxDiff).toBeGreaterThan(0.01);

    // 6. Rubble chunks beside chipped corners sink 10-15% below y = 0 & stay clear of gold board
    for (let i = 0; i < rubble.count; i += 1) {
      rubble.getMatrixAt(i, m);
      m.decompose(p, q, s);
      const sinkRatio = -p.y / s.y;
      expect(sinkRatio).toBeGreaterThanOrEqual(0.099);
      expect(sinkRatio).toBeLessThanOrEqual(0.151);
      expect(Math.abs(p.x)).toBeGreaterThan(5.8);
    }

    // 7. Full Arena integration: mounted cleanly, rear flush with courtyard, flanks strictly outside gold board & monuments
    const manager = createTempleArena({ highFx: true, initialMode: 'day', themeId: 'default' });
    manager.root.updateMatrixWorld(true);
    const anyPillarStone = manager.root.getObjectByName('TemplePillarStone') as THREE.Mesh;
    const mountedBorder = manager.root.getObjectByName('TempleTerraceBorder') as THREE.Group;
    expect(mountedBorder).toBeDefined();

    const mountedLeft = mountedBorder.getObjectByName('TempleTerraceStone_left') as THREE.Mesh;
    const mountedRight = mountedBorder.getObjectByName('TempleTerraceStone_right') as THREE.Mesh;
    const mountedRear = mountedBorder.getObjectByName('TempleTerraceStone_rear') as THREE.Mesh;
    expect(mountedLeft.material).toBe(anyPillarStone.material);

    const leftBox = new THREE.Box3().setFromObject(mountedLeft);
    const rightBox = new THREE.Box3().setFromObject(mountedRight);
    const rearBox = new THREE.Box3().setFromObject(mountedRear);

    // Left & right strict 90° straight curbs stay strictly outside the gold border & side monuments without flaring off-screen
    expect(leftBox.max.x).toBeLessThan(-7.25);
    expect(leftBox.min.x).toBeGreaterThan(-8.45);
    expect(rightBox.min.x).toBeGreaterThan(7.25);
    expect(rightBox.max.x).toBeLessThan(8.45);
    expect(leftBox.max.y).toBeLessThanOrEqual(0.45);
    expect(leftBox.max.z).toBeLessThan(5.35);
    // Rear coping stays flush with courtyard floor so rear vista & columns remain unobstructed
    expect(rearBox.max.y).toBeLessThanOrEqual(0.16);
    expect(rearBox.max.z).toBeLessThan(-3.70);

    manager.setTimeOfDay('night', 0);
    manager.update(0.016, 1.0);
    expect(() => manager.dispose()).not.toThrow();
    tracker.dispose();
  });

  it('builds procedural TempleCliffOutcrops with faceted stratified rock, warm-to-grey vertex color bridging, sparse moss/grass/scree, and clean height bounds', () => {
    const tracker = new TempleResourceTracker();
    const pillarMats = createTemplePillarMaterials(true, tracker);
    const outcrops = createTempleCliffOutcrops({
      seed: 711,
      highFx: true,
      pillarMaterials: pillarMats,
      tracker,
    });

    // Strictly 5 draw-call meshes: Left cliff, Right cliff, Crevice moss, Dry grass, Angular scree
    expect(outcrops.children).toHaveLength(5);

    const leftCliff = outcrops.getObjectByName('TempleCliffOutcrops_left') as THREE.Mesh<
      THREE.BufferGeometry,
      THREE.MeshStandardMaterial
    >;
    const rightCliff = outcrops.getObjectByName('TempleCliffOutcrops_right') as THREE.Mesh<
      THREE.BufferGeometry,
      THREE.MeshStandardMaterial
    >;
    const moss = outcrops.getObjectByName('TempleCliffMossInstanced') as THREE.InstancedMesh;
    const dryGrass = outcrops.getObjectByName('TempleCliffDryGrassInstanced') as THREE.InstancedMesh;
    const scree = outcrops.getObjectByName('TempleCliffScreeInstanced') as THREE.InstancedMesh;

    // 1. Merged faceted non-indexed geometry & stratified rock PBR material
    expect(leftCliff).toBeInstanceOf(THREE.Mesh);
    expect(rightCliff).toBeInstanceOf(THREE.Mesh);
    expect(leftCliff.geometry.index).toBeNull();
    expect(rightCliff.geometry.index).toBeNull();
    expect(leftCliff.material).toBe(rightCliff.material);
    expect(leftCliff.material.vertexColors).toBe(true);
    expect(leftCliff.material.roughness).toBeCloseTo(0.92, 2);
    expect(leftCliff.material.metalness).toBeCloseTo(0.02, 3);
    expect(leftCliff.material.bumpScale).toBeGreaterThanOrEqual(0.08);
    expect(leftCliff.material.bumpScale).toBeLessThanOrEqual(0.10);
    expect(leftCliff.material.map).toBeDefined();
    expect(leftCliff.material.bumpMap).toBeDefined();

    // 2. Shadow rules: main outcrops cast & receive; moss, dry grass & scree receive only
    expect(leftCliff.castShadow).toBe(true);
    expect(leftCliff.receiveShadow).toBe(true);
    expect(rightCliff.castShadow).toBe(true);
    expect(rightCliff.receiveShadow).toBe(true);
    expect(moss.castShadow).toBe(false);
    expect(moss.receiveShadow).toBe(true);
    expect(dryGrass.castShadow).toBe(false);
    expect(dryGrass.receiveShadow).toBe(true);
    expect(scree.castShadow).toBe(false);
    expect(scree.receiveShadow).toBe(true);
    expect(scree.material).toBe(pillarMats.limestone);

    // 3. Vertex Color Bridging: top ledges (normal.y > 0.65) are significantly brighter & warmer than steep/deep canyon faces
    const pos = leftCliff.geometry.attributes.position as THREE.BufferAttribute;
    const norm = leftCliff.geometry.attributes.normal as THREE.BufferAttribute;
    const col = leftCliff.geometry.attributes.color as THREE.BufferAttribute;
    let topLum = 0;
    let topWarmth = 0;
    let topN = 0;
    let cliffLum = 0;
    let cliffN = 0;
    for (let i = 0; i < pos.count; i += 1) {
      const ny = norm.getY(i);
      const y = pos.getY(i);
      const r = col.getX(i);
      const g = col.getY(i);
      const b = col.getZ(i);
      const lum = (r + g + b) / 3;
      if (ny > 0.65 && y > -0.25) {
        topLum += lum;
        topWarmth += r - b;
        topN += 1;
      } else if (ny < 0.35 && y < -0.65) {
        cliffLum += lum;
        cliffN += 1;
      }
    }
    expect(topN).toBeGreaterThan(20);
    expect(cliffN).toBeGreaterThan(20);
    expect(topLum / topN).toBeGreaterThan(cliffLum / cliffN + 0.22);
    expect(topWarmth / topN).toBeGreaterThan(0.05);

    // 4. Placement & height bounds: strictly outside TempleTerraceBorder (|x| >= 7.72) & below terrace coping (<= 0.14 local)
    leftCliff.geometry.computeBoundingBox();
    rightCliff.geometry.computeBoundingBox();
    expect(leftCliff.geometry.boundingBox!.max.x).toBeLessThanOrEqual(-7.72);
    expect(rightCliff.geometry.boundingBox!.min.x).toBeGreaterThanOrEqual(7.72);
    expect(leftCliff.geometry.boundingBox!.max.y).toBeLessThanOrEqual(0.141);
    expect(rightCliff.geometry.boundingBox!.max.y).toBeLessThanOrEqual(0.141);

    // 5. Full Arena integration: mounted cleanly, asymmetric left/right, Day <-> Night & dispose
    const manager = createTempleArena({ highFx: true, initialMode: 'day', themeId: 'default' });
    manager.root.updateMatrixWorld(true);
    const mountedOutcrops = manager.root.getObjectByName('TempleCliffOutcrops') as THREE.Group;
    expect(mountedOutcrops).toBeDefined();
    const mountedL = mountedOutcrops.getObjectByName('TempleCliffOutcrops_left') as THREE.Mesh;
    const mountedR = mountedOutcrops.getObjectByName('TempleCliffOutcrops_right') as THREE.Mesh;
    const boxL = new THREE.Box3().setFromObject(mountedL);
    const boxR = new THREE.Box3().setFromObject(mountedR);
    expect(boxL.max.y).toBeLessThanOrEqual(0.25);
    expect(boxR.max.y).toBeLessThanOrEqual(0.25);
    expect(Math.abs(boxL.max.z - boxR.max.z)).toBeGreaterThan(0.05);

    manager.setTimeOfDay('night', 0);
    manager.update(0.016, 1.0);
    expect(() => manager.dispose()).not.toThrow();
    tracker.dispose();
  });

  it('applies Final Polish Pass: matte card-art material tuning, deeper Night contrast with boosted braziers, twinkling atmospheric particles, and hanging-only ivy wind sway', () => {
    // 1. Matte card-face readability tuning (no moonlight glare while keeping metallic rims untouched)
    expect(BOARD_CARD_FACE_MATERIAL_TUNING.roughness).toBeGreaterThanOrEqual(0.72);
    expect(BOARD_CARD_FACE_MATERIAL_TUNING.roughness).toBeLessThanOrEqual(0.85);
    expect(BOARD_CARD_FACE_MATERIAL_TUNING.metalness).toBe(0.0);
    expect(BOARD_CARD_FACE_MATERIAL_TUNING.envMapIntensity).toBeGreaterThanOrEqual(0.30);
    expect(BOARD_CARD_FACE_MATERIAL_TUNING.envMapIntensity).toBeLessThanOrEqual(0.45);

    // 2. Deeper Night lighting contrast + boosted 4-corner brazier compensation
    const manager = createTempleArena({ highFx: true, initialMode: 'day', themeId: 'default' });
    const fxGroup = manager.root.getObjectByName('TempleLightingAndFX') as THREE.Group;
    const hemi = fxGroup.children.find((c) => c instanceof THREE.HemisphereLight) as THREE.HemisphereLight;
    const amb = fxGroup.children.find((c) => c instanceof THREE.AmbientLight) as THREE.AmbientLight;
    const dirLights = fxGroup.children.filter((c) => c instanceof THREE.DirectionalLight) as THREE.DirectionalLight[];
    const mainDir = dirLights[0];
    const ambientPts = fxGroup.getObjectByName('TempleAmbientParticles') as THREE.Points<
      THREE.BufferGeometry,
      THREE.PointsMaterial
    >;

    // Day state checks: golden dust opacity in [0.35..0.45], particle count in [50..70]
    manager.update(0.016, 1.2);
    expect(ambientPts.geometry.attributes.position.count).toBeGreaterThanOrEqual(50);
    expect(ambientPts.geometry.attributes.position.count).toBeLessThanOrEqual(70);
    expect(ambientPts.geometry.attributes.aTwinklePhase).toBeDefined();
    expect(ambientPts.material.opacity).toBeGreaterThanOrEqual(0.35);
    expect(ambientPts.material.opacity).toBeLessThanOrEqual(0.45);
    expect(ambientPts.material.blending).toBe(THREE.AdditiveBlending);

    // Switch to Night: deeper Hemisphere & Ambient (-18%), preserved Moon DirectionalLight (1.42), boosted braziers (~4.45)
    manager.setTimeOfDay('night', 0);
    manager.update(0.016, 2.5);
    expect(hemi.intensity).toBeCloseTo(0.41, 2);
    expect(amb.intensity).toBeCloseTo(0.115, 3);
    expect(mainDir.intensity).toBeCloseTo(1.42, 2);
    expect(ambientPts.material.opacity).toBeGreaterThan(0.75);

    let nightLightSum = 0;
    for (const corner of TEMPLE_BRAZIER_CORNERS) {
      const grp = manager.root.getObjectByName(corner.name) as THREE.Group;
      const light = grp.getObjectByName('TempleBrazierLight') as THREE.PointLight;
      // With live flame flicker [0.79..1.01] around 4.45 base, every corner stays >= 3.5 and averages ~4.0
      expect(light.intensity).toBeGreaterThanOrEqual(3.5);
      nightLightSum += light.intensity;
    }
    expect(nightLightSum / TEMPLE_BRAZIER_CORNERS.length).toBeGreaterThan(3.85);

    // 3. Subtle Ivy Wind Sway: hanging tendrils carry non-zero tip sway, climbing vines stay strictly pinned (0.0)
    const tracker = new TempleResourceTracker();
    const ivyMats = createIvyMaterials(tracker);
    expect(ivyMats.leafMaterial.customProgramCacheKey?.()).toBe('temple-ivy-leaf-wind-sway');
    expect(ivyMats.stemMaterial.customProgramCacheKey?.()).toBe('temple-ivy-stem-wind-sway');
    ivyMats.setWindTime(3.25);
    expect(ivyMats.windTimeUniform.value).toBeCloseTo(3.25, 4);

    const climbGrp = buildIvyVines({
      vines: [
        {
          kind: 'climbing',
          points: [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.5, 0), new THREE.Vector3(0, 1, 0)],
        },
      ],
      materials: ivyMats,
      tracker,
    });
    const climbLeaves = climbGrp.getObjectByName('IvyVineLeaves') as THREE.InstancedMesh;
    const climbSway = climbLeaves.geometry.attributes.aWindSway as THREE.InstancedBufferAttribute;
    expect(climbSway).toBeDefined();
    for (let i = 0; i < climbLeaves.count; i += 1) {
      expect(climbSway.getX(i)).toBe(0);
    }

    const hangGrp = buildIvyVines({
      vines: [
        {
          kind: 'hanging',
          points: createHangingTendrilPoints(new THREE.Vector3(0, 2.0, 0), 0.85, 0.04, 0.02, 0.5),
        },
      ],
      materials: ivyMats,
      tracker,
    });
    const hangLeaves = hangGrp.getObjectByName('IvyVineLeaves') as THREE.InstancedMesh;
    const hangSway = hangLeaves.geometry.attributes.aWindSway as THREE.InstancedBufferAttribute;
    let maxHangSway = 0;
    for (let i = 0; i < hangLeaves.count; i += 1) {
      maxHangSway = Math.max(maxHangSway, hangSway.getX(i));
    }
    expect(maxHangSway).toBeGreaterThan(0.02);
    expect(maxHangSway).toBeLessThanOrEqual(0.06);

    tracker.dispose();
    manager.dispose();
  });

  it('resolves central Temple Theme config and restricts ?templeTheme URL preview strictly to Dev mode', () => {
    // Production strictly ignores URL query parameters
    expect(
      resolveActiveTempleThemeId({ devMode: false, search: '?templeTheme=default' }),
    ).toBe(ACTIVE_TEMPLE_THEME);

    // Dev mode honors valid ?templeTheme=<id> overrides and falls back cleanly on invalid values
    expect(
      resolveActiveTempleThemeId({ devMode: true, search: '?templeTheme=christmas' }),
    ).toBe('christmas');
    expect(
      resolveActiveTempleThemeId({ devMode: true, search: '?templeTheme=default' }),
    ).toBe('default');
    expect(
      resolveActiveTempleThemeId({ devMode: true, search: '?templeTheme=unknown_theme' }),
    ).toBe(ACTIVE_TEMPLE_THEME);
    expect(
      resolveActiveTempleThemeId({ devMode: true, search: '', fallback: 'default' }),
    ).toBe('default');

    expect(getTempleThemePack('default').id).toBe('default');
    expect(getTempleThemePack('christmas').id).toBe('christmas');
    expect(Object.keys(TEMPLE_THEMES).sort()).toEqual(['christmas', 'default']);
  });

  it('layers Festive Winter Temple (christmas) Theme Pack onto the Abandoned Temple base with Snow Cap shader, snowfall, procedural trees, and pine garlands', () => {
    // 1. Both procedural hero Christmas trees sit cleanly inside main camera framing & strictly outside playable board
    expect(WINTER_TEMPLE_PROP_PLACEMENTS.length).toBe(2);
    for (const prop of WINTER_TEMPLE_PROP_PLACEMENTS) {
      expect(prop.kind).toBe('procedural_tree');
      expect(Math.abs(prop.position[0])).toBeLessThanOrEqual(7.6);
      expect(
        isOutsidePlayableBoard(prop.position[0], prop.position[2], prop.radius),
        `${prop.key} at (${prop.position[0]}, ${prop.position[2]}) must stay outside playable board`,
      ).toBe(true);
    }

    // 2. Build christmas Theme Pack on the upgraded Temple base (Day -> Night)
    const winter = createTempleArena({
      highFx: true,
      compactGpu: false,
      initialMode: 'day',
      themeId: 'christmas',
    });
    expect(winter.themeId).toBe('christmas');
    expect(winter.root.userData.templeThemeId).toBe('christmas');

    // All 6 base modules remain intact + 1 seasonal prop layer mounted cleanly
    const childNames = winter.root.children.map((c) => c.name);
    expect(childNames).toEqual([
      'TempleVistaBackdrop',
      'TempleFloorAndCliff',
      'TempleClassicalRuins',
      'TempleCornerBraziers',
      'TempleDebrisAndFoliage',
      'TempleLightingAndFX',
      'TempleSeasonalProps_christmas',
    ]);

    // 3. World-Normal Snow Cap shader injected without clobbering existing courtyard/board hooks
    const boardMesh = winter.root.getObjectByName('PlayableBoardSlab') as THREE.Mesh;
    const boardMat = boardMesh.material as THREE.MeshStandardMaterial;
    expect(boardMat.userData.surfaceOverlayKind).toBe('snow_cap');
    expect(boardMat.userData.surfaceOverlayTarget).toBe('board');

    const flagstones = winter.root.getObjectByName('TempleCourtyardFlagstones') as THREE.InstancedMesh;
    const flagMat = flagstones.material as THREE.MeshStandardMaterial;
    expect(flagMat.userData.surfaceOverlayKind).toBe('snow_cap');
    expect(flagMat.userData.surfaceOverlayTarget).toBe('courtyard');
    expect(flagMat.customProgramCacheKey?.()).toContain('courtyard-flagstone-uv-offset');
    expect(flagMat.customProgramCacheKey?.()).toContain('temple-overlay-snow_cap');

    const cliffLeft = winter.root.getObjectByName('TempleCliffOutcrops_left') as THREE.Mesh;
    const cliffMat = cliffLeft.material as THREE.MeshStandardMaterial;
    expect(cliffMat.userData.surfaceOverlayKind).toBe('snow_cap');
    expect(cliffMat.userData.surfaceOverlayTarget).toBe('cliff');
    // Board & cliff share one unified snow_cap shader cache key (uniform-driven -> avoids duplicate ANGLE/D3D11 compiles)
    expect(boardMat.customProgramCacheKey?.()).toBe('temple-overlay-snow_cap');
    expect(cliffMat.customProgramCacheKey?.()).toBe('temple-overlay-snow_cap');

    // 4. Multi-depth gentle snowfall (300-500 flakes, varied sizes, soft opacity 0.5-0.7, Day #ffffff <-> Night #c8e0ff)
    const snowfall = winter.root.getObjectByName('TempleSnowfall') as THREE.Points;
    expect(snowfall).toBeDefined();
    expect(winter.root.getObjectByName('TempleAutumnLeaves')).toBeUndefined();
    expect(snowfall.visible).toBe(true);
    expect(snowfall.geometry.attributes.position.count).toBe(420);
    expect(snowfall.geometry.attributes.aFlakeSize).toBeDefined();
    const snowMat = snowfall.material as THREE.PointsMaterial;
    expect(snowMat.opacity).toBeGreaterThanOrEqual(0.5);
    expect(snowMat.opacity).toBeLessThanOrEqual(0.7);
    expect(snowMat.color.getHexString()).toBe('ffffff');
    // Snowfall motion runs 100% on GPU vertex shader (zero CPU position buffer uploads at 60Hz!)
    const snowPosAttr = snowfall.geometry.attributes.position as THREE.BufferAttribute;
    const snowVersionBefore = snowPosAttr.version;
    expect(snowfall.geometry.attributes.aSnowSeed).toBeDefined();
    expect(snowfall.userData.gpuSnowUniforms).toBeDefined();
    winter.update(0.05, 0.5);
    expect(snowfall.userData.gpuSnowUniforms.uSnowTime.value).toBeCloseTo(0.5, 4);
    expect(snowPosAttr.version).toBe(snowVersionBefore);

    // 5. Winter Warm vs. Cool Lighting, Fog, Brazier Reach/Flicker & Glare-Free Center Marble (isolated from default)
    const winterLighting = winter.root.getObjectByName('TempleLightingAndFX') as THREE.Group;
    let winterDir!: THREE.DirectionalLight;
    let winterHemi!: THREE.HemisphereLight;
    winterLighting.traverse((obj) => {
      if ((obj as THREE.DirectionalLight).isDirectionalLight && !winterDir) {
        winterDir = obj as THREE.DirectionalLight;
      }
      if ((obj as THREE.HemisphereLight).isHemisphereLight) {
        winterHemi = obj as THREE.HemisphereLight;
      }
    });

    // Day Mode: cool crisp winter sun (#e6f2ff), blue-gray snow shadows (#b8d8f8 / #7a8fa6), light mist (#cfe0f5)
    expect(winterDir.color.getHexString()).toBe('e6f2ff');
    expect(winterHemi.color.getHexString()).toBe('b8d8f8');
    expect(winterHemi.groundColor.getHexString()).toBe('7a8fa6');
    expect(winter.fog.color.getHexString()).toBe('cfe0f5');
    expect(winter.fog.density).toBeCloseTo(0.0115, 4);
    expect(boardMat.envMapIntensity).toBeLessThanOrEqual(0.65);

    // Warm Braziers: #ff9d3b, extended distance > 7, boosted Night intensity & lively flicker
    const sampleBrazier = winter.root.getObjectByName('brazier_top_left') as THREE.Group;
    const sampleLight = sampleBrazier.getObjectByName('TempleBrazierLight') as THREE.PointLight;
    expect(sampleLight.color.getHexString()).toBe('ff9d3b');
    expect(sampleLight.distance).toBeCloseTo(8.8, 2);

    // Night Mode: calm snowy moon (#6b92c9), winter night hemi (#1e3150 / #0f172a), deep navy fog (#101b2d), icy snow (#c8e0ff)
    winter.setTimeOfDay('night', 0);
    winter.update(0.016, 1.5);
    expect(snowfall.visible).toBe(true);
    expect(snowMat.color.getHexString()).toBe('c8e0ff');
    expect(snowMat.opacity).toBeGreaterThanOrEqual(0.5);
    expect(snowMat.opacity).toBeLessThanOrEqual(0.7);
    expect(winterDir.color.getHexString()).toBe('6b92c9');
    expect(winterDir.intensity).toBeCloseTo(1.15, 2);
    expect(winterHemi.color.getHexString()).toBe('1e3150');
    expect(winterHemi.groundColor.getHexString()).toBe('0f172a');
    expect(winter.fog.color.getHexString()).toBe('101b2d');
    expect(winter.fog.density).toBeCloseTo(0.0175, 4);
    const nightIntensityT1 = sampleLight.intensity;
    expect(nightIntensityT1).toBeGreaterThan(4.0);
    winter.update(0.016, 1.9);
    expect(sampleLight.intensity).not.toBeCloseTo(nightIntensityT1, 4);

    // 6. Procedural Christmas trees (zero GLB) + Spiral Column & Archway Pine Garlands (no red bows, open center sky)
    const fullPropsGrp = winter.root.getObjectByName('TempleSeasonalProps_christmas') as THREE.Group;
    const leftTree = fullPropsGrp.getObjectByName('winter-tree-left') as THREE.Group;
    const rightTree = fullPropsGrp.getObjectByName('winter-tree-right') as THREE.Group;
    expect(leftTree).toBeDefined();
    expect(rightTree).toBeDefined();

    const foliage = leftTree.getObjectByName('ChristmasTreeFoliage') as THREE.Mesh;
    const foliageMat = foliage.material as THREE.MeshStandardMaterial;
    expect(foliageMat.vertexColors).toBe(true);
    expect(foliageMat.roughness).toBeCloseTo(0.85, 2);
    expect(foliageMat.emissive.getHex()).toBe(0x000000);

    const snowTips = leftTree.getObjectByName('ChristmasTreeSnowTips') as THREE.Mesh;
    expect((snowTips.material as THREE.MeshStandardMaterial).color.getHexString()).toBe('e8f1f8');

    const ribbon = leftTree.getObjectByName('ChristmasTreeGoldRibbon') as THREE.Mesh;
    const ribbonMat = ribbon.material as THREE.MeshStandardMaterial;
    expect(ribbonMat.color.getHexString()).toBe('d4af37');
    expect(ribbonMat.metalness).toBeGreaterThanOrEqual(0.7);

    const baubles = leftTree.getObjectByName('ChristmasTreeBaubles') as THREE.InstancedMesh;
    const fairyLights = leftTree.getObjectByName('ChristmasTreeFairyLights') as THREE.InstancedMesh;
    expect(baubles.isInstancedMesh).toBe(true);
    expect(baubles.count).toBeGreaterThanOrEqual(20);
    expect(fairyLights.isInstancedMesh).toBe(true);
    expect(fairyLights.count).toBeGreaterThanOrEqual(40);
    expect((fairyLights.material as THREE.MeshStandardMaterial).emissive.getHexString()).toBe('ffd97d');
    expect(fairyLights.geometry.attributes.aTwinklePhase).toBeDefined();

    const star = leftTree.getObjectByName('ChristmasTreeStarTopper') as THREE.Mesh;
    expect((star.material as THREE.MeshStandardMaterial).color.getHexString()).toBe('ffe066');
    expect(star.position.y).toBeCloseTo(2.52, 2);
    expect(leftTree.getObjectByName('ChristmasTreeStarMount')).toBeDefined();
    expect(leftTree.getObjectByName('ChristmasTreeGiftsBody')).toBeDefined();
    expect(leftTree.getObjectByName('ChristmasTreeGiftsRibbon')).toBeDefined();

    // Foreground Snow Drifts: low-profile wind-carved snow mesh (#d8e6f2 in Day, roughness ~0.94, metalness 0, center stone open)
    const snowDrifts = fullPropsGrp.getObjectByName('TempleForegroundSnowDrifts') as THREE.Mesh;
    expect(snowDrifts).toBeDefined();
    expect(snowDrifts.castShadow).toBe(false);
    expect(snowDrifts.receiveShadow).toBe(true);
    const driftMat = snowDrifts.material as THREE.MeshStandardMaterial;
    expect(driftMat.roughness).toBeGreaterThanOrEqual(0.92);
    expect(driftMat.metalness).toBe(0);
    // Keep foreground center stone under player hand cards (|x| < 3.8) completely clear of drifts
    const dPos = snowDrifts.geometry.attributes.position;
    let minDriftAbsX = Infinity;
    for (let i = 0; i < dPos.count; i += 1) {
      if (dPos.getY(i) > 0.01) {
        minDriftAbsX = Math.min(minDriftAbsX, Math.abs(dPos.getX(i)));
      }
    }
    expect(minDriftAbsX).toBeGreaterThan(3.5);

    // Night-only tree PointLight shines warmly at Night and turns off cleanly during Day; canopy sways gently
    const treeNightLight = leftTree.getObjectByName('ChristmasTreeNightLight') as THREE.PointLight;
    expect(treeNightLight).toBeDefined();
    expect(treeNightLight.intensity).toBeGreaterThan(1.5);

    const canopy = leftTree.getObjectByName('ChristmasTreeCanopy') as THREE.Group;
    const swayAtT1 = canopy.rotation.z;
    winter.update(0.016, 2.75);
    expect(canopy.rotation.z).not.toBeCloseTo(swayAtT1, 4);

    // Garlands wrap rear columns + side archways with InstancedMesh warm-white lights (#ffdf9e) & open center gap
    const garlands = fullPropsGrp.getObjectByName('TempleWinterGarlands') as THREE.Group;
    expect(garlands).toBeDefined();
    const garlandFoliage = garlands.getObjectByName('TempleGarlandFoliage') as THREE.Mesh;
    const garlandLights = garlands.getObjectByName('TempleGarlandLights') as THREE.InstancedMesh;
    expect(garlandLights.isInstancedMesh).toBe(true);
    expect(garlandLights.count).toBeGreaterThanOrEqual(100);
    expect((garlandLights.material as THREE.MeshStandardMaterial).emissive.getHexString()).toBe('ffdf9e');
    const gPos = garlandFoliage.geometry.attributes.position;
    let minAbsX = Infinity;
    for (let i = 0; i < gPos.count; i += 1) {
      minAbsX = Math.min(minAbsX, Math.abs(gPos.getX(i)));
    }
    // Center rear skyline stays strictly open (no overhead bridge across center gap)
    expect(minAbsX).toBeGreaterThan(4.2);

    // Switch back to Day -> Night-only tree PointLight turns completely off & foreground snow uses softened Day tone #d8e6f2
    winter.setTimeOfDay('day', 0);
    winter.update(0.016, 3.0);
    expect(treeNightLight.intensity).toBe(0);
    expect(driftMat.color.getHexString()).toBe('d8e6f2');

    // 7. compactGpu omits extra per-tree PointLights and reduces foliage/light instance counts cleanly
    const compactWinter = createTempleArena({
      highFx: false,
      compactGpu: true,
      initialMode: 'night',
      themeId: 'christmas',
    });
    const compactPropsGrp = compactWinter.root.getObjectByName('TempleSeasonalProps_christmas') as THREE.Group;
    const compactTree = compactPropsGrp.getObjectByName('winter-tree-left') as THREE.Group;
    const compactLights = compactTree.getObjectByName('ChristmasTreeFairyLights') as THREE.InstancedMesh;
    expect(compactTree.getObjectByName('ChristmasTreeNightLight')).toBeUndefined();
    expect(compactLights.count).toBeLessThan(fairyLights.count);

    compactWinter.dispose();
    winter.dispose();
  });

  it('inlays 3 Field-sized Altar slot grooves on both sides aligned under creature slots 1–3', () => {
    const manager = createTempleArena({ highFx: true, initialMode: 'day', themeId: 'default' });
    const size = new THREE.Vector3();
    for (const side of ['ai', 'player'] as const) {
      for (let i = 0; i < ALTAR_SLOT_COUNT; i += 1) {
        const groove = manager.root.getObjectByName(`AltarSlotGroove_${side}_${i}`) as THREE.Mesh;
        expect(groove).toBeDefined();
        expect(groove.position.x).toBeCloseTo(ALTAR_SLOT_X[i], 4);
        expect(groove.position.z).toBeCloseTo(BACK_ROW_Z[side], 4);
        groove.geometry.computeBoundingBox();
        groove.geometry.boundingBox!.getSize(size);
        expect(size.x).toBeCloseTo(FIELD_SIZE.width, 3);
        expect(size.z).toBeCloseTo(FIELD_SIZE.depth, 3);
      }
    }
    manager.dispose();
  });
});
