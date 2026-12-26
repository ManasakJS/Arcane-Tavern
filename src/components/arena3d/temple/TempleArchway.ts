import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  createTemplePillarMaterials,
  type TemplePillarMaterials,
} from './TemplePillar';
import {
  buildIvyVines,
  createHangingTendrilPoints,
  createIvyMaterials,
  type IvyMaterials,
  type IvyVineSpec,
} from './IvyVineBuilder';
import { mulberry32, type TempleResourceTracker } from './types';

export type ArchwayRuinSide = 'left' | 'right';

export interface TempleArchwayOptions {
  /** Which side of the upper cornice & spandrel collapses into stepped ruins (default 'right'). */
  ruinSide?: ArchwayRuinSide;
  /** Deterministic seed for stone jitter, chipping, and ivy placement (default 1.0). */
  seed?: number;
  /** Higher bevel/curve/leaf detail when true (default true). */
  highFx?: boolean;
  /** Optional shared limestone + antique gold materials from TemplePillar.ts. */
  materials?: TemplePillarMaterials;
  /** Optional shared ivy leaf/stem materials from IvyVineBuilder.ts. */
  ivyMaterials?: IvyMaterials;
  /** Optional resource tracker for unified arena disposal. */
  tracker?: TempleResourceTracker;
}

// ── Archway Architectural Dimensions (matches legacy arena base footprint) ────

const HALF_W = 1.46;
const OPEN_R = 0.90;
const PIER_W = HALF_W - OPEN_R; // 0.56
const PIER_CENTER_X = OPEN_R + PIER_W * 0.5; // 1.18
const PIER_D = 0.54;
const SPRING_Y = 2.04;
const ARCH_OUTER_R = 1.18;
const ARCH_TOP_Y = 3.26;

// ── Geometry Template Cache (vertex-identical cloning across piers & archways) ─

const archwayTemplateCache = new Map<string, THREE.BufferGeometry>();

export function disposeTempleArchwayTemplateCache(): void {
  for (const geo of archwayTemplateCache.values()) {
    geo.dispose();
  }
  archwayTemplateCache.clear();
}

function getCachedArchwayGeo(
  key: string,
  factory: () => THREE.BufferGeometry,
): THREE.BufferGeometry {
  let tpl = archwayTemplateCache.get(key);
  if (!tpl) {
    tpl = factory();
    archwayTemplateCache.set(key, tpl);
  }
  return tpl.clone();
}

// ── Shape & Geometry Builders ─────────────────────────────────────────────────

function createRoundedRectShape(width: number, height: number, cornerRadius: number): THREE.Shape {
  const hw = width * 0.5;
  const hh = height * 0.5;
  const r = Math.min(cornerRadius, hw * 0.45, hh * 0.45);
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  shape.closePath();
  return shape;
}

function scaleUVs(geo: THREE.BufferGeometry, scaleX: number, scaleY: number): void {
  const uv = geo.attributes.uv;
  if (!uv) return;
  for (let i = 0; i < uv.count; i += 1) {
    uv.setXY(i, uv.getX(i) * scaleX, uv.getY(i) * scaleY);
  }
}

/**
 * Creates a horizontal beveled rounded-rectangle slab resting on y = bottomY .. bottomY + thickness.
 */
function createBeveledHorizontalSlab(
  width: number,
  depth: number,
  thickness: number,
  centerX: number,
  bottomY: number,
  centerZ = 0,
  bevelSize = 0.02,
  bevelThickness = 0.016,
): THREE.BufferGeometry {
  const key = `ahs:${width.toFixed(4)}:${depth.toFixed(4)}:${thickness.toFixed(4)}:${bevelSize.toFixed(4)}:${bevelThickness.toFixed(4)}`;
  const geo = getCachedArchwayGeo(key, () => {
    const innerW = Math.max(0.06, width - bevelSize * 2);
    const innerD = Math.max(0.06, depth - bevelSize * 2);
    const coreH = Math.max(0.012, thickness - bevelThickness * 2);
    const shape = createRoundedRectShape(innerW, innerD, Math.min(innerW, innerD) * 0.12);
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: coreH,
      bevelEnabled: true,
      bevelThickness,
      bevelSize,
      bevelSegments: 2,
      curveSegments: 5,
    });
    g.rotateX(-Math.PI * 0.5);
    scaleUVs(g, 0.55, 0.55);
    return g;
  });
  geo.translate(centerX, bottomY + bevelThickness, centerZ);
  return geo;
}

/**
 * Creates a beveled stone block oriented along XY and extruded along Z.
 */
function createBeveledBlock(
  width: number,
  height: number,
  depth: number,
  centerX: number,
  centerY: number,
  centerZ = 0,
  bevel = 0.014,
): THREE.BufferGeometry {
  const b = Math.min(bevel, width * 0.2, height * 0.2, depth * 0.2);
  const coreD = Math.max(0.02, depth - b * 2);
  const key = `abb:${width.toFixed(4)}:${height.toFixed(4)}:${depth.toFixed(4)}:${b.toFixed(4)}`;
  const geo = getCachedArchwayGeo(key, () => {
    const innerW = Math.max(0.02, width - b * 2);
    const innerH = Math.max(0.02, height - b * 2);
    const shape = createRoundedRectShape(innerW, innerH, Math.min(innerW, innerH) * 0.08);
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: coreD,
      bevelEnabled: true,
      bevelThickness: b,
      bevelSize: b,
      bevelSegments: 1,
      curveSegments: 3,
    });
    scaleUVs(g, 0.52, 0.52);
    return g;
  });
  geo.translate(centerX, centerY, centerZ - coreD * 0.5);
  return geo;
}

/**
 * Creates a hollow rounded-rectangle antique gold trim band wrapping a pier.
 */
function createRectGoldBand(
  outerW: number,
  outerD: number,
  bandThickness: number,
  bandHeight: number,
  centerX: number,
  bottomY: number,
): THREE.BufferGeometry {
  const key = `agb:${outerW.toFixed(4)}:${outerD.toFixed(4)}:${bandThickness.toFixed(4)}:${bandHeight.toFixed(4)}`;
  const geo = getCachedArchwayGeo(key, () => {
    const shape = createRoundedRectShape(outerW, outerD, Math.min(outerW, outerD) * 0.1);
    const innerW = Math.max(0.04, outerW - bandThickness * 2);
    const innerD = Math.max(0.04, outerD - bandThickness * 2);
    const hole = createRoundedRectShape(innerW, innerD, Math.min(innerW, innerD) * 0.08);
    shape.holes.push(hole);

    const g = new THREE.ExtrudeGeometry(shape, {
      depth: bandHeight,
      bevelEnabled: true,
      bevelThickness: Math.min(bandHeight * 0.22, 0.012),
      bevelSize: Math.min(bandThickness * 0.35, 0.012),
      bevelSegments: 2,
      curveSegments: 5,
    });
    g.rotateX(-Math.PI * 0.5);
    return g;
  });
  geo.translate(centerX, bottomY, 0);
  return geo;
}

/**
 * Builds a low-relief Antique Gold Sun Emblem (flattened sun dome + alternating sharp rays).
 * Oriented in the XY plane facing +Z by default, centered at (0, 0, 0).
 */
function createSunEmblemGeometries(
  radius: number,
  rayCount: number,
  depth: number,
): THREE.BufferGeometry[] {
  const key = `asun_merged:${radius.toFixed(4)}:${rayCount}:${depth.toFixed(4)}`;
  return [
    getCachedArchwayGeo(key, () => {
      const parts: THREE.BufferGeometry[] = [];

      // Central flattened sun dome
      const bossR = radius * 0.36;
      const boss = new THREE.SphereGeometry(bossR, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);
      boss.rotateX(Math.PI * 0.5); // Pole points along +Z
      boss.scale(1, 1, Math.max(0.28, depth / Math.max(0.01, bossR)));
      parts.push(boss);

      // Thin circular collar ring around the sun boss
      const collarShape = new THREE.Shape();
      collarShape.absarc(0, 0, bossR * 1.18, 0, Math.PI * 2, false);
      const collarHole = new THREE.Path();
      collarHole.absarc(0, 0, bossR * 0.92, 0, Math.PI * 2, true);
      collarShape.holes.push(collarHole);
      const collar = new THREE.ExtrudeGeometry(collarShape, {
        depth: depth * 0.45,
        bevelEnabled: true,
        bevelThickness: depth * 0.14,
        bevelSize: radius * 0.025,
        bevelSegments: 1,
        curveSegments: 14,
      });
      parts.push(collar);

      const buildRayTemplate = (isMajor: boolean) => {
        const rayLen = radius * (isMajor ? 1.0 : 0.72);
        const halfBase = radius * (isMajor ? 0.115 : 0.085);
        const startR = bossR * 0.98;

        const rayShape = new THREE.Shape();
        rayShape.moveTo(startR, -halfBase);
        rayShape.lineTo(rayLen, 0);
        rayShape.lineTo(startR, halfBase);
        rayShape.closePath();

        return new THREE.ExtrudeGeometry(rayShape, {
          depth: depth * (isMajor ? 0.55 : 0.42),
          bevelEnabled: true,
          bevelThickness: depth * 0.14,
          bevelSize: radius * 0.014,
          bevelSegments: 1,
          curveSegments: 1,
        });
      };

      const majorTpl = buildRayTemplate(true);
      const minorTpl = buildRayTemplate(false);
      for (let i = 0; i < rayCount; i += 1) {
        const angle = (i / rayCount) * Math.PI * 2;
        const rayGeo = (i % 2 === 0 ? majorTpl : minorTpl).clone();
        rayGeo.rotateZ(angle);
        parts.push(rayGeo);
      }
      majorTpl.dispose();
      minorTpl.dispose();

      const norm = parts.map((p) => normalizeArchGeometry(p, null));
      const merged = mergeGeometries(norm, false)!;
      norm.forEach((p) => p.dispose());
      return merged;
    }),
  ];
}

/**
 * Creates a radial wedge stone (Voussoir or Keystone) centered at arch origin (0, SPRING_Y, 0).
 */
function createVoussoirGeometry(
  angleStart: number,
  angleEnd: number,
  rInner: number,
  rOuter: number,
  depth: number,
  bevelSize: number,
  bevelThickness: number,
  zOffset = 0,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const arcSteps = 4;
  shape.moveTo(Math.cos(angleStart) * rInner, Math.sin(angleStart) * rInner);
  for (let i = 1; i <= arcSteps; i += 1) {
    const a = angleStart + (angleEnd - angleStart) * (i / arcSteps);
    shape.lineTo(Math.cos(a) * rInner, Math.sin(a) * rInner);
  }
  for (let i = arcSteps; i >= 0; i -= 1) {
    const a = angleStart + (angleEnd - angleStart) * (i / arcSteps);
    shape.lineTo(Math.cos(a) * rOuter, Math.sin(a) * rOuter);
  }
  shape.closePath();

  const coreD = Math.max(0.04, depth - bevelThickness * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: coreD,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments: 2,
    curveSegments: 4,
  });
  geo.translate(0, SPRING_Y, -coreD * 0.5 + zOffset);
  scaleUVs(geo, 0.55, 0.55);
  return geo;
}

/**
 * Applies slight deterministic weathered vertex perturbation to a stone block so corners feel hand-hewn.
 */
function applyStoneChipping(
  geo: THREE.BufferGeometry,
  seed: number,
  amplitude = 0.012,
): void {
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n1 = Math.sin(x * 11.3 + y * 9.7 + z * 13.1 + seed * 3.7);
    const n2 = Math.cos(x * 7.9 - y * 14.3 + z * 8.3 - seed * 2.1);
    pos.setXYZ(
      i,
      x + n1 * amplitude * 0.65,
      y + n2 * amplitude * 0.5,
      z + (n1 - n2) * amplitude * 0.45,
    );
  }
  geo.computeVertexNormals();
}

// ── Fake AO Vertex Color Baking & Merge Normalization ─────────────────────────

interface ArchStoneAoContext {
  seed: number;
  /** Extra ambient occlusion multiplier (e.g. 0.78 for recessed panels or arch crevices). */
  aoBias?: number;
  /** Darken seam edges on voussoirs around the arch ring. */
  isVoussoir?: boolean;
  voussoirCenterAngle?: number;
  voussoirHalfSpan?: number;
}

function normalizeArchGeometry(
  source: THREE.BufferGeometry,
  aoCtx: ArchStoneAoContext | null,
): THREE.BufferGeometry {
  const geo = source.index ? source.toNonIndexed() : source;
  if (geo !== source) {
    source.dispose();
  }

  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }

  const pos = geo.attributes.position;
  if (!geo.attributes.uv) {
    const uvs = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i += 1) {
      uvs[i * 2] = pos.getX(i) * 0.5 + 0.5;
      uvs[i * 2 + 1] = pos.getY(i) * 0.5;
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }

  // Keep strictly identical attribute layout for BufferGeometryUtils.mergeGeometries
  for (const attrName of Object.keys(geo.attributes)) {
    if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv') {
      geo.deleteAttribute(attrName);
    }
  }

  if (aoCtx) {
    const { seed, aoBias = 1.0, isVoussoir, voussoirCenterAngle = 0, voussoirHalfSpan = 0.14 } = aoCtx;
    const colors = new Float32Array(pos.count * 3);
    const groundHeight = 0.85;

    for (let i = 0; i < pos.count; i += 1) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);

      // 1. Base Grounding Fake AO + subtle olive-moss tint near y = 0 (matches TemplePillar.ts)
      const mossWave = 0.84 + 0.32 * Math.sin(vx * 3.1 + seed * 2.1) * Math.cos(vz * 4.2 - seed);
      const h = Math.max(0, Math.min(1, vy / (groundHeight * mossWave)));
      const groundFactor = (1 - h) * (1 - h);
      const baseShade = 1.0 - groundFactor * 0.32;

      let r = baseShade * (1.0 - groundFactor * 0.13);
      let g = baseShade * (1.0 - groundFactor * 0.04);
      let b = baseShade * (1.0 - groundFactor * 0.21);

      // 2. Under-Impost Capital Shadow AO (right beneath y = 1.82 overhang)
      if (vy > 1.56 && vy < 1.86 && Math.abs(vx) > OPEN_R - 0.08) {
        const underImpost = 1.0 - Math.abs(vy - 1.81) / 0.25;
        const shade = 1.0 - Math.max(0, underImpost) * 0.18;
        r *= shade;
        g *= shade * 0.99;
        b *= shade * 0.97;
      }

      // 3. Under-Cornice Shadow AO (right beneath y = 3.22 overhang)
      if (vy > 2.98 && vy < 3.28) {
        const underCornice = 1.0 - Math.abs(vy - 3.22) / 0.24;
        const shade = 1.0 - Math.max(0, underCornice) * 0.16;
        r *= shade;
        g *= shade * 0.99;
        b *= shade * 0.97;
      }

      // 4. Voussoir crevice & inner soffit AO
      if (isVoussoir) {
        const dx = vx;
        const dy = vy - SPRING_Y;
        const dist = Math.hypot(dx, dy);
        const ang = Math.atan2(dy, dx);
        const edgeRatio = Math.min(1, Math.abs(ang - voussoirCenterAngle) / Math.max(0.02, voussoirHalfSpan));
        const jointAo = 1.0 - Math.pow(edgeRatio, 2.2) * 0.22;
        const soffitRatio = Math.max(0, 1.0 - Math.max(0, dist - OPEN_R) / 0.14);
        const soffitAo = 1.0 - soffitRatio * 0.14;
        const vShade = jointAo * soffitAo;
        r *= vShade;
        g *= vShade * 0.99;
        b *= vShade * 0.96;
      }

      // 5. Part-specific AO bias (e.g., recessed pier panel grooves)
      r *= aoBias;
      g *= aoBias;
      b *= aoBias * (aoBias < 0.95 ? 0.97 : 1.0);

      colors[i * 3] = Math.max(0.34, Math.min(1, r));
      colors[i * 3 + 1] = Math.max(0.36, Math.min(1, g));
      colors[i * 3 + 2] = Math.max(0.32, Math.min(1, b));
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }

  return geo;
}

// ── Archway Ivy Vine Specs (Type A Climbing + Type B Hanging Tendrils) ────────

/**
 * Builds seed-varied Type A (stone-hugging climbing) & Type B (gravity-swayed hanging) vine specs
 * tailored to the archway's stepped plinth, pier shaft, impost overhang, and broken cornice.
 */
function buildArchwayIvySpecs(
  ruinDir: number,
  rand: () => number,
  highFx: boolean,
): IvyVineSpec[] {
  const intactDir = -ruinDir;
  const shaftZ = PIER_D * 0.5 + 0.028;   // Closely hugs pier face (offset ~0.028)
  const plinth1Z = PIER_D * 0.5 + 0.145; // Hugs lower plinth step
  const plinth2Z = PIER_D * 0.5 + 0.095; // Hugs upper plinth step
  const impostZ = PIER_D * 0.5 + 0.145;  // Hugs impost capital overhang
  const frontOutward = new THREE.Vector3(0, 0.15, 1).normalize();

  const vines: IvyVineSpec[] = [];

  // ── Type A: Climbing Vines hugging the stone contours from plinth up across impost ──
  const climbShiftA = (rand() - 0.5) * 0.12;
  vines.push({
    kind: 'climbing',
    startRadius: 0.021,
    endRadius: 0.005,
    outwardHint: frontOutward,
    density: 0.92,
    points: [
      new THREE.Vector3(intactDir * (PIER_CENTER_X + 0.22 + climbShiftA * 0.4), 0.04, plinth1Z),
      new THREE.Vector3(intactDir * (PIER_CENTER_X + 0.16 + climbShiftA * 0.3), 0.22, plinth2Z),
      new THREE.Vector3(intactDir * (PIER_CENTER_X + 0.04 + climbShiftA), 0.56, shaftZ),
      new THREE.Vector3(intactDir * (PIER_CENTER_X - 0.16 + climbShiftA * 0.5), 1.02, shaftZ),
      new THREE.Vector3(intactDir * (PIER_CENTER_X + 0.08 + climbShiftA * 0.4), 1.48, shaftZ + 0.015),
      new THREE.Vector3(intactDir * (PIER_CENTER_X + 0.24), 1.82, shaftZ + 0.02),
      new THREE.Vector3(intactDir * (PIER_CENTER_X + 0.18), 2.02, impostZ),
      new THREE.Vector3(intactDir * (PIER_CENTER_X + 0.04), 2.26, shaftZ + 0.01),
      new THREE.Vector3(intactDir * (PIER_CENTER_X + 0.22), 2.58, shaftZ),
    ],
  });

  const climbShiftB = (rand() - 0.5) * 0.12;
  vines.push({
    kind: 'climbing',
    startRadius: 0.020,
    endRadius: 0.005,
    outwardHint: frontOutward,
    density: 0.9,
    points: [
      new THREE.Vector3(ruinDir * (PIER_CENTER_X - 0.18 + climbShiftB * 0.3), 0.04, plinth1Z),
      new THREE.Vector3(ruinDir * (PIER_CENTER_X - 0.10 + climbShiftB * 0.3), 0.24, plinth2Z),
      new THREE.Vector3(ruinDir * (PIER_CENTER_X + 0.06 + climbShiftB), 0.62, shaftZ),
      new THREE.Vector3(ruinDir * (PIER_CENTER_X + 0.22), 1.08, shaftZ + 0.005),
      new THREE.Vector3(ruinDir * (PIER_CENTER_X + 0.28), 1.46, PIER_D * 0.36),
      new THREE.Vector3(ruinDir * (PIER_CENTER_X + 0.16), 1.86, shaftZ + 0.03),
      new THREE.Vector3(ruinDir * (PIER_CENTER_X - 0.02), 2.04, impostZ),
      new THREE.Vector3(ruinDir * (PIER_CENTER_X - 0.14), 2.24, shaftZ + 0.01),
    ],
  });

  if (highFx) {
    // 3rd delicate climbing runner hugging the ruined stepped masonry edge
    vines.push({
      kind: 'climbing',
      startRadius: 0.016,
      endRadius: 0.0045,
      outwardHint: new THREE.Vector3(ruinDir * 0.35, 0.25, 0.9).normalize(),
      density: 0.85,
      points: [
        new THREE.Vector3(ruinDir * (HALF_W + 0.02), 2.12, 0.14),
        new THREE.Vector3(ruinDir * (HALF_W - 0.04), 2.38, shaftZ),
        new THREE.Vector3(ruinDir * (HALF_W - 0.24), 2.66, shaftZ),
        new THREE.Vector3(ruinDir * (HALF_W - 0.44), 2.94, shaftZ),
      ],
    });
  }

  // ── Type B: Hanging Tendrils (2-3 gravity-swayed strands per cornice / impost crevice) ──
  const addHangingCluster = (
    anchorX: number,
    anchorY: number,
    anchorZ: number,
    strandCount: number,
    minDrop: number,
    maxDrop: number,
  ) => {
    for (let s = 0; s < strandCount; s += 1) {
      const spreadX = (s - (strandCount - 1) * 0.5) * (0.065 + rand() * 0.035);
      const drop = minDrop + rand() * (maxDrop - minDrop);
      const swayX = (0.022 + rand() * 0.028) * (rand() > 0.5 ? 1 : -1);
      const swayZ = 0.014 + rand() * 0.018;
      const phase = rand() * Math.PI * 2;
      const anchor = new THREE.Vector3(anchorX + spreadX, anchorY, anchorZ + (rand() - 0.5) * 0.015);
      vines.push({
        kind: 'hanging',
        startRadius: 0.012,
        endRadius: 0.004,
        outwardHint: frontOutward,
        density: 0.95,
        points: createHangingTendrilPoints(anchor, drop, swayX, swayZ, phase, 0.022),
      });
    }
  };

  // Cluster 1: Upper cornice crevice on intact side
  const intactCorniceX = intactDir * (0.76 + rand() * 0.24);
  addHangingCluster(intactCorniceX, ARCH_TOP_Y + 0.03, shaftZ + 0.025, highFx ? 3 : 2, 0.52, 0.98);

  // Cluster 2: Ruin-side broken upper cornice crevice
  const ruinCorniceX = ruinDir * (0.44 + rand() * 0.20);
  addHangingCluster(ruinCorniceX, ARCH_TOP_Y + 0.04, shaftZ + 0.02, highFx ? 3 : 2, 0.48, 0.92);

  // Cluster 3: Impost capital crevice (alternates pier side by seed for natural asymmetry)
  const impostClusterSide = rand() > 0.5 ? intactDir : ruinDir;
  addHangingCluster(
    impostClusterSide * (PIER_CENTER_X - 0.14 + (rand() - 0.5) * 0.12),
    2.01,
    impostZ - 0.01,
    2,
    0.34,
    0.62,
  );

  return vines;
}

// ── Public Archway Builder ────────────────────────────────────────────────────

/**
 * Builds a procedural Classical Ruined Temple Archway matching TemplePillar.ts materials & aesthetics:
 * - `TempleArchwayStone` (1 merged Mesh, Weathered Limestone + Fake AO vertexColors)
 * - `TempleArchwayGold` (1 merged Mesh, Antique Gold trim, arch ring & sun emblems)
 * - `TempleArchwayVineStems` (1 merged Mesh, 3D CatmullRomCurve3 + TubeGeometry vines)
 * - `TempleArchwayIvyLeaves` (1 InstancedMesh, low-poly 3D leaves with per-instance color variation)
 */
export function createTempleArchway(options: TempleArchwayOptions = {}): THREE.Group {
  const ruinSide: ArchwayRuinSide = options.ruinSide ?? 'right';
  const ruinDir = ruinSide === 'right' ? 1 : -1;
  const intactDir = -ruinDir;
  const seed = options.seed ?? 1.0;
  const highFx = options.highFx ?? true;
  const tracker = options.tracker;
  const materials = options.materials ?? createTemplePillarMaterials(highFx, tracker);
  const rand = mulberry32(Math.floor(Math.abs(seed) * 10000) + (ruinSide === 'right' ? 7919 : 3571));

  const stoneEntries: Array<{ geo: THREE.BufferGeometry; ctx: ArchStoneAoContext }> = [];
  const goldParts: THREE.BufferGeometry[] = [];

  // ── 1. Two Classical Piers (Stepped Plinths, Gold Trim, Recessed Panels, Sun Frieze, Impost Capitals) ──
  for (const sx of [-1, 1]) {
    const px = sx * PIER_CENTER_X;

    // 2-tier beveled rounded-rectangle plinth
    stoneEntries.push({
      geo: createBeveledHorizontalSlab(PIER_W + 0.24, PIER_D + 0.24, 0.16, px, 0.0, 0, 0.022, 0.016),
      ctx: { seed },
    });
    stoneEntries.push({
      geo: createBeveledHorizontalSlab(PIER_W + 0.14, PIER_D + 0.14, 0.14, px, 0.16, 0, 0.02, 0.014),
      ctx: { seed },
    });

    // Lower gold band + stone core + molding ledge above it
    stoneEntries.push({
      geo: createBeveledBlock(PIER_W + 0.06, 0.13, PIER_D + 0.06, px, 0.365, 0, 0.01),
      ctx: { seed, aoBias: 0.90 },
    });
    goldParts.push(createRectGoldBand(PIER_W + 0.11, PIER_D + 0.11, 0.036, 0.10, px, 0.315));
    stoneEntries.push({
      geo: createBeveledHorizontalSlab(PIER_W + 0.14, PIER_D + 0.14, 0.08, px, 0.43, 0, 0.016, 0.012),
      ctx: { seed },
    });

    // Pier shaft: recessed inner core (darker Fake AO) + 4 protruding corner pilasters -> crisp recessed panels!
    const shaftBottomY = 0.51;
    const shaftTopY = 1.44;
    const shaftH = shaftTopY - shaftBottomY;
    const shaftMidY = (shaftBottomY + shaftTopY) * 0.5;

    stoneEntries.push({
      geo: createBeveledBlock(PIER_W - 0.08, shaftH, PIER_D - 0.08, px, shaftMidY, 0, 0.008),
      ctx: { seed, aoBias: 0.80 },
    });

    // 4 corner pilasters forming the recessed panel frames on all 4 faces
    const pilW = 0.125;
    const pilD = 0.125;
    const cornerOffX = PIER_W * 0.5 - pilW * 0.5;
    const cornerOffZ = PIER_D * 0.5 - pilD * 0.5;
    for (const cx of [-1, 1]) {
      for (const cz of [-1, 1]) {
        const pilGeo = createBeveledBlock(
          pilW,
          shaftH,
          pilD,
          px + cx * cornerOffX,
          shaftMidY,
          cz * cornerOffZ,
          0.014,
        );
        applyStoneChipping(pilGeo, seed + sx * 3.1 + cx * 1.7 + cz * 2.3, 0.008);
        stoneEntries.push({ geo: pilGeo, ctx: { seed } });
      }
    }

    // Horizontal top & bottom panel border bars on shaft
    stoneEntries.push({
      geo: createBeveledBlock(PIER_W - 0.01, 0.07, PIER_D - 0.01, px, shaftBottomY + 0.035, 0, 0.01),
      ctx: { seed, aoBias: 0.92 },
    });
    stoneEntries.push({
      geo: createBeveledBlock(PIER_W - 0.01, 0.07, PIER_D - 0.01, px, shaftTopY - 0.035, 0, 0.01),
      ctx: { seed, aoBias: 0.92 },
    });

    // Upper gold collar band beneath sun relief frieze
    stoneEntries.push({
      geo: createBeveledBlock(PIER_W + 0.02, 0.11, PIER_D + 0.02, px, 1.495, 0, 0.01),
      ctx: { seed, aoBias: 0.90 },
    });
    goldParts.push(createRectGoldBand(PIER_W + 0.075, PIER_D + 0.075, 0.034, 0.095, px, 1.448));

    // Sun-motif relief frieze box under impost capital (y = 1.55 .. 1.82)
    const friezeY = 1.685;
    const friezeH = 0.27;
    stoneEntries.push({
      geo: createBeveledBlock(PIER_W - 0.05, friezeH, PIER_D - 0.05, px, friezeY, 0, 0.008),
      ctx: { seed, aoBias: 0.82 },
    });
    // Frieze corner frames
    for (const cx of [-1, 1]) {
      for (const cz of [-1, 1]) {
        stoneEntries.push({
          geo: createBeveledBlock(
            0.09,
            friezeH,
            0.09,
            px + cx * (PIER_W * 0.5 - 0.045),
            friezeY,
            cz * (PIER_D * 0.5 - 0.045),
            0.01,
          ),
          ctx: { seed, aoBias: 0.93 },
        });
      }
    }

    // Low-relief Antique Gold Sun Medallions on front (+Z) and back (-Z) of each pier frieze
    for (const fz of [-1, 1]) {
      const emblemParts = createSunEmblemGeometries(0.115, 10, 0.024);
      for (const ep of emblemParts) {
        if (fz < 0) ep.rotateY(Math.PI);
        ep.translate(px, friezeY, fz * (PIER_D * 0.5 - 0.018));
        goldParts.push(ep);
      }
    }

    // 3-tier outward-flaring Impost Capital (y = 1.82 .. 2.04)
    stoneEntries.push({
      geo: createBeveledHorizontalSlab(PIER_W + 0.08, PIER_D + 0.08, 0.06, px, 1.82, 0, 0.014, 0.01),
      ctx: { seed, aoBias: 0.90 },
    });
    stoneEntries.push({
      geo: createBeveledHorizontalSlab(PIER_W + 0.16, PIER_D + 0.16, 0.07, px, 1.88, 0, 0.016, 0.012),
      ctx: { seed, aoBias: 0.95 },
    });
    stoneEntries.push({
      geo: createBeveledHorizontalSlab(PIER_W + 0.24, PIER_D + 0.24, 0.09, px, 1.95, 0, 0.02, 0.014),
      ctx: { seed },
    });
  }

  // ── 2. Archway Ring: 11 Wedge Voussoirs (10 Regular + 1 Protruding Keystone) & Inner Gold Arch Rim ──
  const voussoirCount = 11;
  const keystoneIndex = Math.floor(voussoirCount / 2); // 5
  const totalAngle = Math.PI;
  const stepAngle = totalAngle / voussoirCount;
  const mortarGap = 0.014;

  for (let i = 0; i < voussoirCount; i += 1) {
    const a0 = i * stepAngle;
    const a1 = (i + 1) * stepAngle;
    const midA = (a0 + a1) * 0.5;
    const isKey = i === keystoneIndex;

    if (isKey) {
      // Larger protruding Keystone at the crown of the arch
      const keyDepth = PIER_D + 0.16;
      const keyGeo = createVoussoirGeometry(
        a0 - 0.012,
        a1 + 0.012,
        OPEN_R - 0.025,
        ARCH_OUTER_R + 0.14,
        keyDepth,
        0.02,
        0.02,
        0,
      );
      applyStoneChipping(keyGeo, seed + 51.3, 0.006);
      stoneEntries.push({
        geo: keyGeo,
        ctx: { seed, isVoussoir: true, voussoirCenterAngle: midA, voussoirHalfSpan: stepAngle * 0.55 },
      });

      // Antique Gold Sun Crest + Trapezoidal Inset Frame on front (+Z) & back (-Z) of Keystone
      const keystoneCenterY = SPRING_Y + (OPEN_R + ARCH_OUTER_R + 0.11) * 0.5;
      const crestZ = keyDepth * 0.5 - 0.008;
      for (const fz of [-1, 1]) {
        // Gold trapezoidal backing frame
        const frameShape = new THREE.Shape();
        frameShape.moveTo(-0.11, -0.14);
        frameShape.lineTo(0.11, -0.14);
        frameShape.lineTo(0.155, 0.145);
        frameShape.lineTo(-0.155, 0.145);
        frameShape.closePath();
        const frameHole = new THREE.Path();
        frameHole.moveTo(-0.085, -0.115);
        frameHole.lineTo(0.085, -0.115);
        frameHole.lineTo(0.128, 0.12);
        frameHole.lineTo(-0.128, 0.12);
        frameHole.closePath();
        frameShape.holes.push(frameHole);

        const frameGeo = new THREE.ExtrudeGeometry(frameShape, {
          depth: 0.018,
          bevelEnabled: true,
          bevelThickness: 0.006,
          bevelSize: 0.006,
          bevelSegments: 1,
        });
        if (fz < 0) frameGeo.rotateY(Math.PI);
        frameGeo.translate(0, keystoneCenterY, fz * crestZ);
        goldParts.push(frameGeo);

        // Sun Crest (central boss + 12 sharp radiating gold rays)
        const sunParts = createSunEmblemGeometries(0.135, 12, 0.032);
        for (const sp of sunParts) {
          if (fz < 0) sp.rotateY(Math.PI);
          sp.translate(0, keystoneCenterY, fz * crestZ);
          goldParts.push(sp);
        }
      }
    } else {
      // Regular wedge voussoir with subtle random Z/radial weathering jitter
      const zJitter = (rand() - 0.5) * 0.032;
      const rJitter = (rand() - 0.5) * 0.022;
      const vGeo = createVoussoirGeometry(
        a0 + mortarGap,
        a1 - mortarGap,
        OPEN_R,
        ARCH_OUTER_R + rJitter,
        PIER_D + 0.035,
        0.016,
        0.016,
        zJitter,
      );
      applyStoneChipping(vGeo, seed + i * 7.13, 0.009);
      stoneEntries.push({
        geo: vGeo,
        ctx: { seed, isVoussoir: true, voussoirCenterAngle: midA, voussoirHalfSpan: stepAngle * 0.5 },
      });
    }
  }

  // Inner Antique Gold Arch Rim (semicircular beveled ring framing the inner arch opening)
  const goldRimShape = new THREE.Shape();
  goldRimShape.absarc(0, 0, OPEN_R + 0.055, 0, Math.PI, false);
  goldRimShape.absarc(0, 0, OPEN_R - 0.018, Math.PI, 0, true);
  goldRimShape.closePath();
  const goldRimGeo = new THREE.ExtrudeGeometry(goldRimShape, {
    depth: PIER_D + 0.055,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.012,
    bevelSegments: 2,
    curveSegments: highFx ? 28 : 18,
  });
  goldRimGeo.translate(0, SPRING_Y, -(PIER_D + 0.055) * 0.5);
  goldParts.push(goldRimGeo);

  // ── 3. Upper Spandrel Masonry Courses & Asymmetric Broken Cornice (ruinSide) ──
  // 5 horizontal ashlar stone courses from y = SPRING_Y to ARCH_TOP_Y
  const courseCount = 5;
  const courseH = (ARCH_TOP_Y - SPRING_Y) / courseCount;
  const spandrelDepth = PIER_D - 0.02;

  for (let row = 0; row < courseCount; row += 1) {
    const yBottom = SPRING_Y + row * courseH;
    const yCenter = yBottom + courseH * 0.5;
    const dy = yCenter - SPRING_Y;

    // On ruinSide, upper rows step inward dramatically to create a collapsed diagonal ruin edge
    const ruinMaxX =
      row === 0
        ? HALF_W
        : row === 1
          ? HALF_W - 0.04
          : row === 2
            ? HALF_W - 0.16
            : row === 3
              ? HALF_W - 0.42
              : HALF_W - 0.72;

    for (const side of [-1, 1]) {
      const isRuinSide = side === ruinDir;
      const outerLimit = isRuinSide ? ruinMaxX : HALF_W;

      // Minimum X outside the circular voussoir ring at this course height
      const archXAtRow =
        dy < ARCH_OUTER_R - 0.04
          ? Math.sqrt(Math.max(0, (ARCH_OUTER_R - 0.03) ** 2 - dy * dy))
          : 0.18;

      const span = outerLimit - archXAtRow;
      if (span < 0.16) continue;

      const blocksInRow = span > 0.65 ? 2 : 1;
      const blockW = span / blocksInRow;
      for (let b = 0; b < blocksInRow; b += 1) {
        const bx = side * (archXAtRow + (b + 0.5) * blockW);
        const zOff = (rand() - 0.5) * 0.024;
        const blockGeo = createBeveledBlock(
          blockW - 0.018,
          courseH - 0.016,
          spandrelDepth + (rand() - 0.5) * 0.02,
          bx,
          yCenter,
          zOff,
          0.014,
        );
        applyStoneChipping(blockGeo, seed + row * 13.7 + side * 5.3 + b * 2.9, 0.01);
        stoneEntries.push({ geo: blockGeo, ctx: { seed, aoBias: 0.96 } });
      }
    }
  }

  // Asymmetric Broken Cornice & Stepped Ruined Crown Blocks above ARCH_TOP_Y
  // 1) Intact-side overhanging cornice section (from intactDir * HALF_W across center to ruinDir * 0.52)
  const corniceStart = intactDir * (HALF_W + 0.10);
  const corniceEnd = ruinDir * 0.54;
  const corniceSpan = Math.abs(corniceEnd - corniceStart);
  const corniceMidX = (corniceStart + corniceEnd) * 0.5;

  // Lower dentil / frieze course under cornice
  stoneEntries.push({
    geo: createBeveledHorizontalSlab(
      corniceSpan - 0.08,
      PIER_D + 0.08,
      0.09,
      corniceMidX,
      ARCH_TOP_Y,
      0,
      0.014,
      0.01,
    ),
    ctx: { seed, aoBias: 0.90 },
  });
  // Main overhanging cornice cap
  const corniceCapGeo = createBeveledHorizontalSlab(
    corniceSpan + 0.06,
    PIER_D + 0.22,
    0.13,
    corniceMidX,
    ARCH_TOP_Y + 0.09,
    0,
    0.018,
    0.014,
  );
  applyStoneChipping(corniceCapGeo, seed + 88.1, 0.01);
  stoneEntries.push({ geo: corniceCapGeo, ctx: { seed } });

  // 2) Weathered crown masonry blocks perched unevenly atop the cornice (center + intact side)
  const crownSpecs: Array<{ x: number; y: number; w: number; h: number; d: number }> = [
    { x: intactDir * 1.18, y: ARCH_TOP_Y + 0.30, w: 0.52, h: 0.18, d: PIER_D + 0.02 },
    { x: intactDir * 0.34, y: ARCH_TOP_Y + 0.33, w: 0.58, h: 0.22, d: PIER_D + 0.04 },
    { x: ruinDir * 0.14, y: ARCH_TOP_Y + 0.36, w: 0.48, h: 0.28, d: PIER_D },
    { x: ruinDir * 0.54, y: ARCH_TOP_Y + 0.24, w: 0.36, h: 0.18, d: PIER_D - 0.04 },
    // Broken stepped block on ruinSide edge
    { x: ruinDir * 0.86, y: ARCH_TOP_Y - 0.06, w: 0.34, h: 0.18, d: PIER_D - 0.06 },
  ];
  for (let ci = 0; ci < crownSpecs.length; ci += 1) {
    const c = crownSpecs[ci];
    const cGeo = createBeveledBlock(c.w, c.h, c.d, c.x, c.y, (rand() - 0.5) * 0.03, 0.016);
    applyStoneChipping(cGeo, seed + 121.4 + ci * 9.7, 0.013);
    stoneEntries.push({ geo: cGeo, ctx: { seed } });
  }

  // ── 4. Merge Stone & Gold Geometries (1 Mesh Stone + 1 Mesh Gold) ──
  const normalizedStone = stoneEntries.map(({ geo, ctx }) => normalizeArchGeometry(geo, ctx));
  const normalizedGold = goldParts.map((g) => normalizeArchGeometry(g, null));

  const mergedStone = mergeGeometries(normalizedStone, false);
  normalizedStone.forEach((g) => g.dispose());
  const mergedGold = mergeGeometries(normalizedGold, false);
  normalizedGold.forEach((g) => g.dispose());

  const group = new THREE.Group();
  group.name = `TempleArchway_${ruinSide}`;

  if (mergedStone) {
    if (tracker) tracker.geo(mergedStone);
    const stoneMesh = new THREE.Mesh(mergedStone, materials.limestone);
    stoneMesh.name = 'TempleArchwayStone';
    stoneMesh.castShadow = true;
    stoneMesh.receiveShadow = true;
    group.add(stoneMesh);
  }

  if (mergedGold) {
    if (tracker) tracker.geo(mergedGold);
    const goldMesh = new THREE.Mesh(mergedGold, materials.antiqueGold);
    goldMesh.name = 'TempleArchwayGold';
    goldMesh.castShadow = true;
    goldMesh.receiveShadow = true;
    group.add(goldMesh);
  }

  // ── 5. 3D Procedural Ivy Vines (IvyVineBuilder: Climbing + Hanging Tendrils + Alpha-Cutout Curved Leaves) ──
  const ivyMaterials = options.ivyMaterials ?? createIvyMaterials(tracker);
  const ivySpecs = buildArchwayIvySpecs(ruinDir, rand, highFx);
  const ivyGroup = buildIvyVines({
    vines: ivySpecs,
    seed: seed * 13.7 + (ruinSide === 'right' ? 101 : 211),
    highFx,
    materials: ivyMaterials,
    tracker,
    stemMeshName: 'TempleArchwayVineStems',
    leafMeshName: 'TempleArchwayIvyLeaves',
  });
  // Attach stem & instanced leaf meshes directly so the archway stays a clean 4-mesh group
  while (ivyGroup.children.length > 0) {
    group.add(ivyGroup.children[0]);
  }

  return group;
}
