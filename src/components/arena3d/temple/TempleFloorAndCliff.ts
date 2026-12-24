import * as THREE from 'three';
import {
  ARENA_HALF_DEPTH,
  ARENA_HALF_WIDTH,
  ARENA_SURFACE_Y,
  BACK_ROW_Z,
  CARD_DEPTH,
  CARD_WIDTH,
  CREATURE_ROW_Z,
  DECK_X,
  FIELD_SIZE,
  FIELD_X,
  GRAVEYARD_X,
  PILE_SIZE,
  SLOT_STEP_X,
} from '../arenaSlotCoords';
import { TEMPLE_REAR_CLIFF_Z } from '../abandonedTempleConfig';
import type { TempleTextureBundle } from '../templeProceduralTextures';
import { mulberry32, type TempleResourceTracker, type TempleSharedMaterials } from './types';

const ELEMENTAL_GEMS: ReadonlyArray<{ angle: number; color: string }> = [
  { angle: -Math.PI / 2, color: '#facc15' },      // Top: Gold / Yellow
  { angle: -Math.PI / 6, color: '#38bdf8' },      // Upper-Right: Frost / Blue
  { angle: Math.PI / 6, color: '#a855f7' },       // Lower-Right: Shadow / Purple
  { angle: Math.PI / 2, color: '#f1f5f9' },       // Bottom: Pearl / White
  { angle: (5 * Math.PI) / 6, color: '#f97316' }, // Lower-Left: Fire / Red-Orange
  { angle: (-5 * Math.PI) / 6, color: '#22c55e' }, // Upper-Left: Nature / Green
];

export interface TempleFloorAndCliffRig {
  group: THREE.Group;
  gemMaterials: THREE.MeshStandardMaterial[];
  gemGlowMaterials: THREE.MeshBasicMaterial[];
}

/**
 * Extrudes a hollow 3D circular ring in the XZ plane with crisp subtle top bevels so metallic
 * astrolabe rims & gem bezels catch low-angle sunlight and moonlight realistically.
 */
function createExtrudedRingGeo(
  tracker: TempleResourceTracker,
  rIn: number,
  rOut: number,
  depth: number,
  bevel = 0.0008,
  segments = 64,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, rOut, 0, Math.PI * 2, false);
  const hole = new THREE.Path();
  hole.absarc(0, 0, rIn, 0, Math.PI * 2, true);
  shape.holes.push(hole);

  const g = tracker.geo(
    new THREE.ExtrudeGeometry(shape, {
      depth,
      curveSegments: segments,
      bevelEnabled: bevel > 0,
      bevelThickness: bevel,
      bevelSize: bevel * 2.2,
      bevelSegments: 1,
    }),
  );
  g.rotateX(-Math.PI / 2);
  return g;
}

/**
 * Builds a multi-step classical bronze border rail along X (centered at X=0, Y=0 base, Z=0 center)
 * with outer raised stepped plinth, chamfered central ridge, and inner recessed lip framing the board.
 */
function buildSteppedBorderRailGeo(
  tracker: TempleResourceTracker,
  length: number,
  outerDirZ: 1 | -1,
): THREE.BufferGeometry {
  // Cross-section in 2D (x = width across rail from inner edge -0.10 to outer edge +0.14, y = height)
  // After rotateY(+PI/2) and center shift, outerDirZ flips inner vs outer lip cleanly.
  const s = new THREE.Shape();
  const o = outerDirZ;
  // Inner recessed lip (closest to playable limestone board) -> raised main ridge -> outer stepped base
  s.moveTo(-o * 0.11, 0.0);
  s.lineTo(-o * 0.11, 0.026);
  s.lineTo(-o * 0.072, 0.036);
  s.lineTo(-o * 0.056, 0.072);
  s.lineTo(-o * 0.032, 0.092);
  s.lineTo(o * 0.048, 0.092);
  s.lineTo(o * 0.076, 0.070);
  s.lineTo(o * 0.095, 0.044);
  s.lineTo(o * 0.138, 0.038);
  s.lineTo(o * 0.148, 0.0);
  s.closePath();

  const g = tracker.geo(
    new THREE.ExtrudeGeometry(s, {
      depth: length,
      bevelEnabled: true,
      bevelThickness: 0.010,
      bevelSize: 0.008,
      bevelSegments: 2,
    }),
  );
  // ExtrudeGeometry extrudes along +Z; rotate so extrusion runs along X centered at 0
  g.translate(0, 0, -length * 0.5);
  g.rotateY(Math.PI / 2);
  return g;
}

/**
 * Sculpted ornate antique-bronze inner corner bracket matching the Concept Art's carved corner triangles.
 */
function buildOrnateCornerBracket(
  tracker: TempleResourceTracker,
  mats: TempleSharedMaterials,
  highFx: boolean,
): THREE.Group {
  const g = new THREE.Group();
  const span = 0.68;

  // Outer stepped bronze triangular frame
  const outer = new THREE.Shape();
  outer.moveTo(0, 0);
  outer.lineTo(span, 0);
  outer.lineTo(span, 0.065);
  outer.lineTo(0.065, span);
  outer.lineTo(0, span);
  outer.closePath();

  const baseGeo = tracker.geo(
    new THREE.ExtrudeGeometry(outer, {
      depth: 0.020,
      bevelEnabled: true,
      bevelThickness: 0.007,
      bevelSize: 0.007,
      bevelSegments: 2,
    }),
  );
  baseGeo.rotateX(-Math.PI / 2);
  const baseMesh = new THREE.Mesh(baseGeo, mats.brushedGold);
  baseMesh.castShadow = highFx;
  baseMesh.receiveShadow = highFx;
  g.add(baseMesh);

  // Subtle recessed dark-gold patina (#6E511B) triangular bed
  const inset = new THREE.Shape();
  inset.moveTo(0.075, 0.075);
  inset.lineTo(span - 0.14, 0.075);
  inset.lineTo(0.075, span - 0.14);
  inset.closePath();
  const insetGeo = tracker.geo(new THREE.ShapeGeometry(inset));
  insetGeo.rotateX(-Math.PI / 2);
  const insetMesh = new THREE.Mesh(insetGeo, mats.goldGroovePatina);
  insetMesh.position.y = 0.0275;
  g.add(insetMesh);

  // Raised sculpted gilded filigree diamond & twin scroll ribs inside corner bracket
  const rib = new THREE.Shape();
  rib.moveTo(0.11, 0.11);
  rib.lineTo(0.32, 0.17);
  rib.lineTo(0.36, 0.36);
  rib.lineTo(0.17, 0.32);
  rib.closePath();
  const ribGeo = tracker.geo(
    new THREE.ExtrudeGeometry(rib, {
      depth: 0.009,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 1,
    }),
  );
  ribGeo.rotateX(-Math.PI / 2);
  const ribMesh = new THREE.Mesh(ribGeo, mats.inlaidAstrolabeGold);
  ribMesh.position.y = 0.026;
  g.add(ribMesh);

  // Accent corner stud
  const stud = new THREE.Mesh(
    tracker.geo(new THREE.CylinderGeometry(0.042, 0.052, 0.016, 12)),
    mats.inlaidAstrolabeGold,
  );
  stud.position.set(0.16, 0.036, -0.16);
  g.add(stud);

  return g;
}

/**
 * Sculpted pointed triangular antique-bronze filigree medallion anchored along mid-edges of the border.
 */
function buildMidEdgeFiligreeMedallion(
  tracker: TempleResourceTracker,
  mats: TempleSharedMaterials,
  highFx: boolean,
): THREE.Group {
  const g = new THREE.Group();
  const halfW = 0.52;
  const depth = 0.25;

  const s = new THREE.Shape();
  s.moveTo(-halfW, 0);
  s.lineTo(halfW, 0);
  s.lineTo(halfW * 0.52, depth * 0.48);
  s.lineTo(0, depth);
  s.lineTo(-halfW * 0.52, depth * 0.48);
  s.closePath();

  const bodyGeo = tracker.geo(
    new THREE.ExtrudeGeometry(s, {
      depth: 0.018,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.006,
      bevelSegments: 2,
    }),
  );
  bodyGeo.rotateX(-Math.PI / 2);
  const body = new THREE.Mesh(bodyGeo, mats.brushedGold);
  body.castShadow = highFx;
  body.receiveShadow = highFx;
  g.add(body);

  // Recessed patina triangle inlay
  const rec = new THREE.Shape();
  rec.moveTo(-halfW * 0.66, 0.032);
  rec.lineTo(halfW * 0.66, 0.032);
  rec.lineTo(0, depth * 0.72);
  rec.closePath();
  const recGeo = tracker.geo(new THREE.ShapeGeometry(rec));
  recGeo.rotateX(-Math.PI / 2);
  const recMesh = new THREE.Mesh(recGeo, mats.goldGroovePatina);
  recMesh.position.y = 0.025;
  g.add(recMesh);

  // Raised central gilded diamond scroll crest
  const crest = new THREE.Shape();
  crest.moveTo(0, 0.036);
  crest.lineTo(0.12, 0.105);
  crest.lineTo(0, 0.195);
  crest.lineTo(-0.12, 0.105);
  crest.closePath();
  const crestGeo = tracker.geo(
    new THREE.ExtrudeGeometry(crest, {
      depth: 0.008,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.003,
      bevelSegments: 1,
    }),
  );
  crestGeo.rotateX(-Math.PI / 2);
  const crestMesh = new THREE.Mesh(crestGeo, mats.inlaidAstrolabeGold);
  crestMesh.position.y = 0.024;
  g.add(crestMesh);

  return g;
}

/**
 * Module 2: Hero Architectural Limestone Playable Board, Sculpted Multi-Step Antique Bronze
 * Border Frame, 3D Central Elemental Rune Ring Medallion & Stepped Natural Cliff Edges.
 * Preserves 100% of playable board bounds, slot coordinates, and zero-occlusion card clearance.
 */
export function buildTempleFloorAndCliff(
  tracker: TempleResourceTracker,
  mats: TempleSharedMaterials,
  textures: TempleTextureBundle,
  highFx: boolean,
): TempleFloorAndCliffRig {
  const group = new THREE.Group();
  group.name = 'TempleFloorAndCliff';
  const gemMaterials: THREE.MeshStandardMaterial[] = [];
  const gemGlowMaterials: THREE.MeshBasicMaterial[] = [];

  const boardW = ARENA_HALF_WIDTH * 2;
  const boardD = ARENA_HALF_DEPTH * 2;
  const slabH = 0.24;

  // 1. Hero 2048x2048 Architectural Limestone Playable Board (exact playable coordinates!)
  const boardGeo = tracker.geo(new THREE.BoxGeometry(boardW, slabH, boardD));
  boardGeo.setAttribute('uv1', boardGeo.attributes.uv);
  const boardMesh = new THREE.Mesh(boardGeo, mats.boardLimestone);
  boardMesh.name = 'PlayableBoardSlab';
  boardMesh.position.set(0, ARENA_SURFACE_Y - slabH * 0.5, 0);
  boardMesh.receiveShadow = highFx;
  group.add(boardMesh);

  // 2. Organic Stepped Outer Courtyard Terrace:
  // Extended far toward camera (+Z up to 14.8, width +/-17.5) so bottom cutoff & gray void NEVER appear
  // on any aspect ratio, with irregular jagged side edges organically anchored into mountain cliff rock!
  const rearY = -TEMPLE_REAR_CLIFF_Z; // +3.76
  const yardShape = new THREE.Shape();
  yardShape.moveTo(-17.5, -14.8);
  yardShape.lineTo(17.5, -14.8);
  yardShape.lineTo(16.2, -6.2);
  yardShape.lineTo(11.4, -3.6);
  yardShape.lineTo(10.35, -1.7);
  yardShape.lineTo(9.15, -0.35);
  yardShape.lineTo(8.55, 0.85);
  yardShape.lineTo(7.85, 2.25);
  yardShape.lineTo(7.20, rearY + 0.08);
  yardShape.lineTo(4.0, rearY + 0.10);
  yardShape.lineTo(1.85, rearY - 0.04);
  yardShape.lineTo(-1.85, rearY - 0.04);
  yardShape.lineTo(-4.0, rearY + 0.10);
  yardShape.lineTo(-7.20, rearY + 0.08);
  yardShape.lineTo(-7.85, 2.25);
  yardShape.lineTo(-8.55, 0.85);
  yardShape.lineTo(-9.15, -0.35);
  yardShape.lineTo(-10.35, -1.7);
  yardShape.lineTo(-11.4, -3.6);
  yardShape.lineTo(-16.2, -6.2);
  yardShape.closePath();

  const yardGeo = tracker.geo(
    new THREE.ExtrudeGeometry(yardShape, {
      depth: 0.44,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.06,
      bevelSegments: 2,
    }),
  );
  // Consistent world-unit UV projection so foreground extension keeps exact architectural stone scale!
  const yPos = yardGeo.attributes.position;
  const yUv = yardGeo.attributes.uv;
  for (let i = 0; i < yPos.count; i += 1) {
    yUv.setXY(i, (yPos.getX(i) + 12) / 11.2, (yPos.getY(i) + 7) / 11.2);
  }
  const yardMesh = new THREE.Mesh(yardGeo, mats.courtyardStone);
  yardMesh.name = 'OuterCourtyardTerrace';
  yardMesh.rotation.x = -Math.PI / 2;
  yardMesh.position.set(0, ARENA_SURFACE_Y - 0.49, 0);
  yardMesh.receiveShadow = highFx;
  group.add(yardMesh);

  // 3. Stepped Broken Stone Slabs & Natural Cliff Ledges dropping DOWNWARD into mist
  const rand = mulberry32(55109);
  const cliffBlockGeo = tracker.geo(new THREE.BoxGeometry(1.0, 1.0, 1.0));

  // Rear cliff edge rugged stepping stones + drop-off ledges (x: -7.2 to +7.2, z: -3.85 to -4.65)
  const rearLedgeBlocks: Array<[number, number, number, number, number, number]> = [
    [-6.6, -4.15, -0.35, 1.9, 0.72, 1.25],
    [-4.8, -4.28, -0.45, 2.2, 0.95, 1.15],
    [-2.7, -4.18, -0.32, 1.85, 0.68, 1.05],
    [-0.95, -4.02, -0.26, 1.95, 0.56, 0.95],
    [0.95, -4.04, -0.28, 1.9, 0.58, 0.98],
    [2.8, -4.22, -0.34, 1.85, 0.74, 1.08],
    [4.8, -4.28, -0.46, 2.2, 0.96, 1.15],
    [6.6, -4.15, -0.36, 1.9, 0.75, 1.25],
  ];
  for (const [bx, bz, yOff, sx, sy, sz] of rearLedgeBlocks) {
    const slab = new THREE.Mesh(cliffBlockGeo, mats.ruinLimestone);
    slab.position.set(bx, ARENA_SURFACE_Y + yOff, bz);
    slab.scale.set(sx, sy * 0.42, sz);
    slab.rotation.y = (rand() - 0.5) * 0.16;
    slab.receiveShadow = highFx;
    group.add(slab);

    const deep = new THREE.Mesh(cliffBlockGeo, mats.cliffRock);
    deep.position.set(bx, ARENA_SURFACE_Y - 1.85, bz - 0.18);
    deep.scale.set(sx * 1.12, 3.1, sz * 1.15);
    deep.rotation.y = (rand() - 0.5) * 0.22;
    group.add(deep);
  }

  // Far-left & far-right watertight sculpted canyon cliff rocks, crumbled masonry walls & broken flagstones.
  // Uses deterministic spatial (nx, ny, nz) displacement on IcosahedronGeometry so every shared corner moves
  // identically -> 100% WATERTIGHT solid stone with ZERO torn or exploded triangles!
  const createWatertightCliffRockGeo = (radius: number, detail: number, seed: number): THREE.BufferGeometry => {
    const geo = tracker.geo(new THREE.IcosahedronGeometry(radius, detail));
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i += 1) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const len = Math.max(1e-5, Math.hypot(vx, vy, vz));
      const nx = vx / len;
      const ny = vy / len;
      const nz = vz / len;

      // Deterministic continuous spatial rock stratification (identical for all vertices sharing a corner!)
      const n1 = Math.sin(nx * 3.1 + seed) * Math.cos(nz * 2.7 - seed * 0.6) * Math.cos(ny * 2.4 + 0.5);
      const n2 = Math.sin((nx * 5.8 - nz * 4.9) + seed * 1.7) * 0.45 + Math.cos(ny * 6.4 + nx * 3.2) * 0.35;
      // Subtle horizontal canyon rock strata ledges
      const strata = Math.sin(ny * 7.5 + seed) * 0.06;
      const radialScale = 0.88 + n1 * 0.14 + n2 * 0.07 + strata;
      const yFlatten = 0.60 + Math.max(0, ny) * 0.12;

      pos.setXYZ(i, vx * radialScale, vy * radialScale * yFlatten, vz * radialScale);
    }
    geo.computeVertexNormals();
    return geo;
  };

  const rockLedgeGeo = createWatertightCliffRockGeo(1.02, 2, 1.35);
  const cragGeo = createWatertightCliffRockGeo(0.76, 2, 4.15);

  for (const side of [-1, 1]) {
    // 1. Crumbled low masonry wall chunks & watertight sculpted cliff rock shelves lining the flank rims
    const rimMasonry: Array<[number, number, number, number, number, number]> = [
      [7.18, -3.65, 0.22, 1.05, 0.52, 1.15],
      [7.68, -2.45, 0.30, 0.92, 0.64, 1.38],
      [8.22, -1.15, 0.20, 0.96, 0.48, 1.48],
      [8.82, 0.25, 0.24, 1.04, 0.54, 1.56],
      [9.55, 1.65, 0.16, 1.18, 0.44, 1.72],
      [10.55, 3.15, 0.20, 1.32, 0.48, 1.85],
      [11.75, 4.75, 0.15, 1.48, 0.42, 2.05],
    ];
    for (const [mx, mz, yTop, sx, sy, sz] of rimMasonry) {
      // Crumbled limestone wall chunk hugging the outer edge
      const wall = new THREE.Mesh(cliffBlockGeo, mats.ruinLimestone);
      wall.position.set(side * mx, ARENA_SURFACE_Y + yTop - sy * 0.5, mz);
      wall.scale.set(sx, sy, sz);
      wall.rotation.set(
        (rand() - 0.5) * 0.05,
        side * (0.28 + (rand() - 0.5) * 0.20),
        (rand() - 0.5) * 0.05,
      );
      wall.castShadow = highFx;
      wall.receiveShadow = highFx;
      group.add(wall);

      // Upper watertight sculpted sandstone cliff rock breaking up the straight sky silhouette
      const upperCrag = new THREE.Mesh(cragGeo, mats.cliffRock);
      upperCrag.name = 'WatertightCliffCrag';
      upperCrag.position.set(side * (mx + 0.78), ARENA_SURFACE_Y - 0.22 + (rand() - 0.35) * 0.16, mz - 0.12);
      upperCrag.scale.set(sx * 1.12, 0.92 + rand() * 0.30, sz * 0.96);
      upperCrag.rotation.set((rand() - 0.5) * 0.16, rand() * Math.PI, (rand() - 0.5) * 0.16);
      upperCrag.castShadow = highFx;
      upperCrag.receiveShadow = highFx;
      group.add(upperCrag);

      // Deeper watertight rocky cliff shelf stepping downward into the valley mist
      const rock = new THREE.Mesh(rockLedgeGeo, mats.cliffRock);
      rock.name = 'WatertightCliffLedge';
      rock.position.set(side * (mx + 1.25), ARENA_SURFACE_Y - 0.92, mz - 0.16);
      rock.scale.set(sx * 1.52, 1.32, sz * 1.22);
      rock.rotation.set((rand() - 0.5) * 0.14, rand() * Math.PI, (rand() - 0.5) * 0.14);
      rock.receiveShadow = highFx;
      group.add(rock);
    }

    // 2. Uneven broken cantilevered flagstones & tumbled wall blocks jutting organically over the cliff rim
    for (let k = 0; k < 6; k += 1) {
      const bx = side * (7.42 + k * 0.68);
      const bz = -3.15 + k * 1.38;
      const flagstone = new THREE.Mesh(cliffBlockGeo, mats.ruinLimestone);
      flagstone.position.set(bx, ARENA_SURFACE_Y + 0.03 + (k % 2) * 0.05, bz);
      flagstone.scale.set(0.86 + rand() * 0.42, 0.18 + rand() * 0.10, 0.92 + rand() * 0.44);
      flagstone.rotation.set(
        (rand() - 0.5) * 0.10,
        side * 0.32 + (rand() - 0.5) * 0.36,
        side * (-0.04 - rand() * 0.06),
      );
      flagstone.castShadow = highFx;
      flagstone.receiveShadow = highFx;
      group.add(flagstone);
    }
  }

  // Subtle darker moss & weathered seam shading patches on outer courtyard to break tile uniformity
  const seamPatchGeo = tracker.geo(new THREE.CircleGeometry(0.95, 16));
  const seamPatchMat = tracker.mat(
    new THREE.MeshBasicMaterial({
      color: '#343b2a',
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    }),
  );
  const seamPatches: Array<[number, number, number]> = [
    [-6.2, -2.8, 1.35], [6.2, -2.8, 1.35],
    [-6.6, 1.4, 1.45], [6.6, 1.4, 1.45],
    [-5.4, 4.1, 1.65], [5.4, 4.1, 1.65],
    [-7.4, 4.6, 1.55], [7.4, 4.6, 1.55],
    [-2.8, -3.7, 1.15], [2.8, -3.7, 1.15],
  ];
  for (const [px, pz, sc] of seamPatches) {
    const patch = new THREE.Mesh(seamPatchGeo, seamPatchMat);
    patch.rotation.x = -Math.PI / 2;
    patch.scale.set(sc, sc * 0.72, 1);
    patch.position.set(px, ARENA_SURFACE_Y + 0.002, pz);
    group.add(patch);
  }

  // 4. Hero Sculpted Multi-Step Brushed Gold Perimeter Frame, Inner Inlay Strip & Ornate Filigree
  const borderGroup = new THREE.Group();
  borderGroup.name = 'AntiqueBronzeBorderFrame';
  const railBaseY = ARENA_SURFACE_Y - 0.014;
  const railOffset = 0.11;

  // Top & Bottom stepped architectural brushed-gold rails (outerDirZ=+1 puts wider plinth on -Z, -1 on +Z after rotateY(+PI/2))
  const topRailGeo = buildSteppedBorderRailGeo(tracker, boardW + railOffset * 2.1, 1);
  const botRailGeo = buildSteppedBorderRailGeo(tracker, boardW + railOffset * 2.1, -1);
  const topRail = new THREE.Mesh(topRailGeo, mats.brushedGold);
  topRail.position.set(0, railBaseY, -ARENA_HALF_DEPTH - railOffset);
  topRail.castShadow = highFx;
  topRail.receiveShadow = highFx;

  const botRail = new THREE.Mesh(botRailGeo, mats.brushedGold);
  botRail.position.set(0, railBaseY, ARENA_HALF_DEPTH + railOffset);
  botRail.castShadow = highFx;
  botRail.receiveShadow = highFx;

  // Left & Right stepped architectural brushed-gold rails (rotated +90 deg around Y: outerDirZ=+1 -> -X outer, -1 -> +X outer)
  const leftRailGeo = buildSteppedBorderRailGeo(tracker, boardD + railOffset * 2.1, 1);
  const rightRailGeo = buildSteppedBorderRailGeo(tracker, boardD + railOffset * 2.1, -1);
  const leftRail = new THREE.Mesh(leftRailGeo, mats.brushedGold);
  leftRail.rotation.y = Math.PI / 2;
  leftRail.position.set(-ARENA_HALF_WIDTH - railOffset, railBaseY, 0);
  leftRail.castShadow = highFx;
  leftRail.receiveShadow = highFx;

  const rightRail = new THREE.Mesh(rightRailGeo, mats.brushedGold);
  rightRail.rotation.y = Math.PI / 2;
  rightRail.position.set(ARENA_HALF_WIDTH + railOffset, railBaseY, 0);
  rightRail.castShadow = highFx;
  rightRail.receiveShadow = highFx;

  borderGroup.add(topRail, botRail, leftRail, rightRail);

  // Subtle dark-gold patina molding groove inset right along the inner frame lip (#6E511B)
  const trimW = 0.022;
  const hTrimGeo = tracker.geo(new THREE.BoxGeometry(boardW + 0.02, 0.012, trimW));
  const vTrimGeo = tracker.geo(new THREE.BoxGeometry(trimW, 0.012, boardD + 0.02));
  for (const sz of [-1, 1]) {
    const t = new THREE.Mesh(hTrimGeo, mats.goldGroovePatina);
    t.position.set(0, ARENA_SURFACE_Y + 0.008, sz * (ARENA_HALF_DEPTH + 0.006));
    borderGroup.add(t);
  }
  for (const sx of [-1, 1]) {
    const t = new THREE.Mesh(vTrimGeo, mats.goldGroovePatina);
    t.position.set(sx * (ARENA_HALF_WIDTH + 0.006), ARENA_SURFACE_Y + 0.008, 0);
    borderGroup.add(t);
  }

  // Clean thin inner brushed-gold inlay strip framing the creamy white marble slabs cleanly
  const inlayInset = 0.072;
  const inlayThick = 0.022;
  const hInlayGeo = tracker.geo(new THREE.BoxGeometry(boardW - inlayInset * 2 + inlayThick, 0.0032, inlayThick));
  const vInlayGeo = tracker.geo(new THREE.BoxGeometry(inlayThick, 0.0032, boardD - inlayInset * 2 - inlayThick));
  for (const sz of [-1, 1]) {
    const strip = new THREE.Mesh(hInlayGeo, mats.inlaidAstrolabeGold);
    strip.position.set(0, ARENA_SURFACE_Y + 0.0018, sz * (ARENA_HALF_DEPTH - inlayInset));
    borderGroup.add(strip);
  }
  for (const sx of [-1, 1]) {
    const strip = new THREE.Mesh(vInlayGeo, mats.inlaidAstrolabeGold);
    strip.position.set(sx * (ARENA_HALF_WIDTH - inlayInset), ARENA_SURFACE_Y + 0.0018, 0);
    borderGroup.add(strip);
  }

  // 4 Sculpted Mitered Brushed-Gold Corner Cap Pedestals anchoring the border frame corners
  const capBaseGeo = tracker.geo(new THREE.BoxGeometry(0.30, 0.092, 0.30));
  const capTopGeo = tracker.geo(new THREE.BoxGeometry(0.22, 0.028, 0.22));
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const cx = sx * (ARENA_HALF_WIDTH + railOffset);
      const cz = sz * (ARENA_HALF_DEPTH + railOffset);
      const capBase = new THREE.Mesh(capBaseGeo, mats.brushedGold);
      capBase.position.set(cx, railBaseY + 0.046, cz);
      capBase.castShadow = highFx;
      capBase.receiveShadow = highFx;
      const capTop = new THREE.Mesh(capTopGeo, mats.inlaidAstrolabeGold);
      capTop.position.set(cx, railBaseY + 0.098, cz);
      borderGroup.add(capBase, capTop);
    }
  }

  // 4 Ornate 3D Inner Corner Filigree Brackets (tucked inside border corners, clear of all slots)
  const cornerPlacements: Array<[number, number, number]> = [
    [-ARENA_HALF_WIDTH, -ARENA_HALF_DEPTH, -Math.PI / 2],
    [ARENA_HALF_WIDTH, -ARENA_HALF_DEPTH, Math.PI],
    [ARENA_HALF_WIDTH, ARENA_HALF_DEPTH, Math.PI / 2],
    [-ARENA_HALF_WIDTH, ARENA_HALF_DEPTH, 0],
  ];
  for (const [cx, cz, ry] of cornerPlacements) {
    const bracket = buildOrnateCornerBracket(tracker, mats, highFx);
    bracket.position.set(cx, ARENA_SURFACE_Y + 0.001, cz);
    bracket.rotation.y = ry;
    borderGroup.add(bracket);
  }

  // 4 Sculpted Mid-Edge Filigree Medallions (Top, Bottom, Left, Right inner border centers)
  const midEdgeSpecs: Array<[number, number, number]> = [
    [0, -ARENA_HALF_DEPTH, Math.PI],          // Top center pointing inward (+Z)
    [0, ARENA_HALF_DEPTH, 0],                 // Bottom center pointing inward (-Z)
    [-ARENA_HALF_WIDTH, 0, -Math.PI / 2],     // Left center pointing inward (+X)
    [ARENA_HALF_WIDTH, 0, Math.PI / 2],       // Right center pointing inward (-X)
  ];
  for (const [mx, mz, ry] of midEdgeSpecs) {
    const med = buildMidEdgeFiligreeMedallion(tracker, mats, highFx);
    med.position.set(mx, ARENA_SURFACE_Y + 0.001, mz);
    med.rotation.y = ry;
    borderGroup.add(med);
  }

  group.add(borderGroup);

  // 5. Exact Axis-Aligned Champagne-Gold Slot Grooves + Inlaid Brushed-Gold Center Dividing Line
  const grooveMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: '#a89368',
      roughness: 0.46,
      metalness: 0.52,
      transparent: true,
      opacity: 0.32,
    }),
  );

  // Clean inlaid brushed-gold center dividing line extending left & right from central medallion
  const divOuterX = ARENA_HALF_WIDTH - 0.24;
  const divInnerX = 1.60;
  const divLen = divOuterX - divInnerX;
  const divMidX = (divOuterX + divInnerX) * 0.5;
  const divChannelGeo = tracker.geo(new THREE.PlaneGeometry(divLen + 0.06, 0.054));
  const divBarGeo = tracker.geo(new THREE.BoxGeometry(divLen, 0.0036, 0.024));
  const divTipShape = new THREE.Shape();
  divTipShape.moveTo(0, -0.026);
  divTipShape.lineTo(0.18, 0);
  divTipShape.lineTo(0, 0.026);
  divTipShape.closePath();
  const divTipGeo = tracker.geo(
    new THREE.ExtrudeGeometry(divTipShape, { depth: 0.0036, bevelEnabled: false }),
  );
  divTipGeo.rotateX(-Math.PI / 2);

  for (const side of [-1, 1]) {
    const channel = new THREE.Mesh(divChannelGeo, mats.goldGroovePatina);
    channel.rotation.x = -Math.PI / 2;
    channel.position.set(side * divMidX, ARENA_SURFACE_Y + 0.0007, 0);
    group.add(channel);

    const bar = new THREE.Mesh(divBarGeo, mats.inlaidAstrolabeGold);
    bar.position.set(side * divMidX, ARENA_SURFACE_Y + 0.0024, 0);
    group.add(bar);

    const tip = new THREE.Mesh(divTipGeo, mats.inlaidAstrolabeGold);
    tip.position.set(side * divOuterX, ARENA_SURFACE_Y + 0.0008, 0);
    tip.rotation.y = side > 0 ? 0 : Math.PI;
    group.add(tip);
  }

  const createExactRectFrameGeo = (w: number, d: number, thick = 0.022) => {
    const hw = w * 0.5;
    const hd = d * 0.5;
    const outer = new THREE.Shape();
    outer.moveTo(-hw, -hd);
    outer.lineTo(hw, -hd);
    outer.lineTo(hw, hd);
    outer.lineTo(-hw, hd);
    outer.closePath();

    const hole = new THREE.Path();
    hole.moveTo(-hw + thick, -hd + thick);
    hole.lineTo(-hw + thick, hd - thick);
    hole.lineTo(hw - thick, hd - thick);
    hole.lineTo(hw - thick, -hd + thick);
    hole.closePath();
    outer.holes.push(hole);

    const g = tracker.geo(new THREE.ShapeGeometry(outer));
    g.rotateX(-Math.PI / 2);
    return g;
  };

  const creatureSlotGeo = createExactRectFrameGeo(CARD_WIDTH, CARD_DEPTH, 0.022);
  const fieldSlotGeo = createExactRectFrameGeo(FIELD_SIZE.width, FIELD_SIZE.depth, 0.022);
  const pileSlotGeo = createExactRectFrameGeo(PILE_SIZE.width, PILE_SIZE.depth, 0.022);

  for (const side of ['ai', 'player'] as const) {
    for (let i = 0; i < 7; i += 1) {
      const sx = (i - 3) * SLOT_STEP_X;
      const m = new THREE.Mesh(creatureSlotGeo, grooveMat);
      m.position.set(sx, ARENA_SURFACE_Y + 0.0007, CREATURE_ROW_Z[side]);
      group.add(m);
    }
    const fieldM = new THREE.Mesh(fieldSlotGeo, grooveMat);
    fieldM.position.set(FIELD_X, ARENA_SURFACE_Y + 0.0007, BACK_ROW_Z[side]);
    group.add(fieldM);

    const deckM = new THREE.Mesh(pileSlotGeo, grooveMat);
    deckM.position.set(DECK_X, ARENA_SURFACE_Y + 0.0007, BACK_ROW_Z[side]);
    group.add(deckM);

    const gyM = new THREE.Mesh(pileSlotGeo, grooveMat);
    gyM.position.set(GRAVEYARD_X, ARENA_SURFACE_Y + 0.0007, BACK_ROW_Z[side]);
    group.add(gyM);
  }

  // 6. Harmonized Hero Centerpiece: Alabaster Marble + Brushed Gold Central Elemental Rune Ring
  // Pale warm alabaster interior (#DDD5C7), slim high-contrast charcoal-slate gem track (#2A2E38),
  // and crisp raised brushed-gold astrolabe geometry (#DFB85E) kept strictly < 0.12 (ZERO card occlusion!).
  const ringGroup = new THREE.Group();
  ringGroup.name = 'CentralElementalRing';
  ringGroup.position.set(0, ARENA_SURFACE_Y + 0.0005, 0);

  // Subtle recessed gold-patina grounding seam around outer medallion rim
  const outerSeat = new THREE.Mesh(
    tracker.geo(new THREE.RingGeometry(1.56, 1.62, 72)),
    mats.goldGroovePatina,
  );
  outerSeat.rotation.x = -Math.PI / 2;
  outerSeat.position.y = 0.0002;
  ringGroup.add(outerSeat);

  // Outer pale alabaster dial apron (R = 1.40..1.56) framing the engraved gold ticks
  const outerDialApron = new THREE.Mesh(
    tracker.geo(new THREE.RingGeometry(1.40, 1.56, 72)),
    mats.ringInnerStone,
  );
  outerDialApron.rotation.x = -Math.PI / 2;
  outerDialApron.position.y = 0.0005;
  outerDialApron.receiveShadow = highFx;
  ringGroup.add(outerDialApron);

  // Slim high-contrast recessed dark charcoal-slate gem track (#2A2E38, R = 1.09..1.41) ONLY beneath the 6 gems
  const gemTrack = new THREE.Mesh(
    tracker.geo(new THREE.RingGeometry(1.09, 1.41, 72)),
    mats.ringSlate,
  );
  gemTrack.rotation.x = -Math.PI / 2;
  gemTrack.position.y = 0.0006;
  gemTrack.receiveShadow = highFx;
  ringGroup.add(gemTrack);

  // Pale warm alabaster marble / light travertine inner medallion (#DDD5C7) harmonizing with the marble board
  const innerLimestoneField = new THREE.Mesh(
    tracker.geo(new THREE.CircleGeometry(1.095, 72)),
    mats.ringInnerStone,
  );
  innerLimestoneField.rotation.x = -Math.PI / 2;
  innerLimestoneField.position.y = 0.0007;
  innerLimestoneField.receiveShadow = highFx;
  ringGroup.add(innerLimestoneField);

  // Slim charcoal-slate accent halo directly framing the brushed-gold 4-point central compass star
  const coreContrastHalo = new THREE.Mesh(
    tracker.geo(new THREE.RingGeometry(0.365, 0.432, 48)),
    mats.ringSlate,
  );
  coreContrastHalo.rotation.x = -Math.PI / 2;
  coreContrastHalo.position.y = 0.0009;
  ringGroup.add(coreContrastHalo);

  // Raised 3D beveled metallic tarnished-gold concentric astrolabe rings
  const ringSpecs: Array<[number, number, number, number]> = [
    [1.49, 1.585, 0.0038, 0.0008], // Monumental outer bronze rim
    [1.395, 1.422, 0.0028, 0.0005], // Outer dial track wire
    [1.065, 1.115, 0.0036, 0.0007], // Gem track inner framing ring
    [0.845, 0.870, 0.0028, 0.0004], // Mid astrolabe orbit ring
    [0.625, 0.648, 0.0026, 0.0004], // Inner sacred orbit ring
    [0.428, 0.468, 0.0036, 0.0007], // Central compass bezel ring
  ];
  for (const [rIn, rOut, depth, bevel] of ringSpecs) {
    const rGeo = createExtrudedRingGeo(tracker, rIn, rOut, depth, bevel, highFx ? 64 : 40);
    const rMesh = new THREE.Mesh(rGeo, mats.inlaidAstrolabeGold);
    rMesh.position.y = 0.0009;
    ringGroup.add(rMesh);
  }

  // 24 engraved radial degree ticks around the outer bronze track (matching Concept Art dial)
  const tickGeo = tracker.geo(new THREE.BoxGeometry(0.015, 0.0030, 0.068));
  for (let i = 0; i < 24; i += 1) {
    const ang = (i / 24) * Math.PI * 2;
    const tick = new THREE.Mesh(tickGeo, mats.inlaidAstrolabeGold);
    const rad = 1.456;
    tick.position.set(Math.cos(ang) * rad, 0.0022, Math.sin(ang) * rad);
    tick.rotation.y = -ang + Math.PI / 2;
    ringGroup.add(tick);
  }

  // 6 raised metallic diametral astrolabe spokes spanning from core ring to outer rim
  const spokeGeo = tracker.geo(new THREE.BoxGeometry(2.14, 0.0030, 0.018));
  for (let i = 0; i < 6; i += 1) {
    const spoke = new THREE.Mesh(spokeGeo, mats.inlaidAstrolabeGold);
    spoke.rotation.y = (i * Math.PI) / 6;
    spoke.position.y = 0.0022;
    ringGroup.add(spoke);
  }

  // Intersecting hexagram / star astrolabe chords connecting elemental vertices inside R = 1.07
  const chordRadius = 1.06;
  const chordLen = chordRadius * Math.sqrt(3); // Equilateral triangle side inside circle
  const chordGeo = tracker.geo(new THREE.BoxGeometry(chordLen, 0.0028, 0.015));
  for (let i = 0; i < 6; i += 1) {
    const a0 = -Math.PI / 2 + (i * Math.PI) / 3;
    const a1 = a0 + (2 * Math.PI) / 3;
    const x0 = Math.cos(a0) * chordRadius;
    const z0 = Math.sin(a0) * chordRadius;
    const x1 = Math.cos(a1) * chordRadius;
    const z1 = Math.sin(a1) * chordRadius;
    const chord = new THREE.Mesh(chordGeo, mats.inlaidAstrolabeGold);
    chord.position.set((x0 + x1) * 0.5, 0.0021, (z0 + z1) * 0.5);
    chord.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
    ringGroup.add(chord);
  }

  // Sculpted 3D 4-Point Astrolabe Compass Diamond Star at dead center (0, 0)
  const starShape = new THREE.Shape();
  const rLong = 0.37;
  const rShort = 0.115;
  for (let i = 0; i < 8; i += 1) {
    const a = (i * Math.PI) / 4;
    const r = i % 2 === 0 ? rLong : rShort;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) starShape.moveTo(px, py);
    else starShape.lineTo(px, py);
  }
  starShape.closePath();
  const starGeo = tracker.geo(
    new THREE.ExtrudeGeometry(starShape, {
      depth: 0.0030,
      bevelEnabled: true,
      bevelThickness: 0.0005,
      bevelSize: 0.0028,
      bevelSegments: 1,
    }),
  );
  starGeo.rotateX(-Math.PI / 2);
  const compassStar = new THREE.Mesh(starGeo, mats.inlaidAstrolabeGold);
  compassStar.position.y = 0.0011;
  ringGroup.add(compassStar);

  // Dark inner compass recess & gilded center boss pin sitting crisply above star center
  const innerStarDisc = new THREE.Mesh(
    tracker.geo(new THREE.CircleGeometry(0.108, 24)),
    mats.ringSlate,
  );
  innerStarDisc.rotation.x = -Math.PI / 2;
  innerStarDisc.position.y = 0.0047;
  ringGroup.add(innerStarDisc);

  const centerPin = new THREE.Mesh(
    tracker.geo(new THREE.CylinderGeometry(0.050, 0.066, 0.0042, 16)),
    mats.inlaidAstrolabeGold,
  );
  centerPin.position.y = 0.0033;
  ringGroup.add(centerPin);

  // 6 Recessed Elemental Gem Sockets: sculpted brushed-gold bezel + glossy crystalline cabochon + soft inner glow halo
  const socketWellGeo = tracker.geo(new THREE.CircleGeometry(0.144, 24));
  const bezelGeo = createExtrudedRingGeo(tracker, 0.104, 0.150, 0.0036, 0.0008, 28);
  const gemDomeGeo = tracker.geo(
    new THREE.SphereGeometry(0.106, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
  );
  gemDomeGeo.scale(1, 0.042, 1); // Low-profile faceted cabochon dome: height 0.0044 (strictly < 0.12!)
  const gemHaloGeo = tracker.geo(new THREE.PlaneGeometry(0.38, 0.38));

  for (const gemSpec of ELEMENTAL_GEMS) {
    const gx = Math.cos(gemSpec.angle) * 1.255;
    const gz = Math.sin(gemSpec.angle) * 1.255;

    // Recessed charcoal-slate socket well contrasting vividly under each colored gem
    const well = new THREE.Mesh(socketWellGeo, mats.ringSlate);
    well.rotation.x = -Math.PI / 2;
    well.position.set(gx, 0.0011, gz);
    ringGroup.add(well);

    // Sculpted 3D metallic bezel
    const bezel = new THREE.Mesh(bezelGeo, mats.inlaidAstrolabeGold);
    bezel.position.set(gx, 0.0012, gz);
    ringGroup.add(bezel);

    // Glossy crystalline elemental gem (0.7 Day <-> 1.8 Night)
    const gemMat = tracker.mat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(gemSpec.color),
        emissive: new THREE.Color(gemSpec.color),
        emissiveIntensity: 0.7,
        roughness: 0.14,
        metalness: 0.12,
        toneMapped: false,
      }),
    );
    gemMaterials.push(gemMat);

    const gem = new THREE.Mesh(gemDomeGeo, gemMat);
    gem.position.set(gx, 0.0013, gz);
    ringGroup.add(gem);

    // Subtle soft inner glow halo tucked gently around socket
    const haloMat = tracker.mat(
      new THREE.MeshBasicMaterial({
        map: textures.particleDot,
        color: new THREE.Color(gemSpec.color),
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    );
    gemGlowMaterials.push(haloMat);

    const halo = new THREE.Mesh(gemHaloGeo, haloMat);
    halo.rotation.x = -Math.PI / 2;
    halo.position.set(gx, 0.0019, gz);
    halo.renderOrder = 2;
    ringGroup.add(halo);
  }

  group.add(ringGroup);

  return { group, gemMaterials, gemGlowMaterials };
}
