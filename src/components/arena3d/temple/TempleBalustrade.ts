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

export type BalustradeIvySide = 'left' | 'right';

export interface TempleBalustradeOptions {
  /** Total span of the balustrade section between outer pier edges (default 1.72). */
  length?: number;
  /** Number of turned classical balusters between end newel piers (default 5). */
  balusterCount?: number;
  /** Deterministic seed for baluster rotation, chipping, and ivy placement (default 1.0). */
  seed?: number;
  /** Subtle weathering / edge-chipping & cracked-baluster intensity in [0..1] (default 0.35). */
  ruinLevel?: number;
  /** Add delicate 1-2 strand ivy accent on one end newel pier & handrail edge (default true). */
  includeIvy?: boolean;
  /** Which end newel pier the ivy climbs up (default 'left'). */
  ivySide?: BalustradeIvySide;
  /** Higher Lathe segments & extra hanging ivy tendril when true (default true). */
  highFx?: boolean;
  /** Optional shared turned baluster LatheGeometry reused across left/right balustrade sections. */
  sharedBalusterGeo?: THREE.BufferGeometry;
  /** Optional shared limestone & antique gold materials from TemplePillar.ts. */
  materials?: TemplePillarMaterials;
  /** Optional shared ivy materials from IvyVineBuilder.ts. */
  ivyMaterials?: IvyMaterials;
  /** Optional resource tracker for unified arena disposal. */
  tracker?: TempleResourceTracker;
  /** Optional name for the root group. */
  name?: string;
}

// ── Architectural Proportions (sits flush on courtyard without blocking skyline) ─

const PIER_W = 0.28;
const PIER_D = 0.28;
const SILL_TOP_Y = 0.17;
const RAIL_BOTTOM_Y = 0.60;
const BALUSTER_H = RAIL_BOTTOM_Y - SILL_TOP_Y; // 0.43
const RAIL_TOP_Y = 0.78;

// ── Geometry Template Cache (100% vertex-identical cloning, avoids repeated ExtrudeGeometry triangulation) ─

const balustradeTemplateCache = new Map<string, THREE.BufferGeometry>();

export function disposeTempleBalustradeTemplateCache(): void {
  for (const geo of balustradeTemplateCache.values()) {
    geo.dispose();
  }
  balustradeTemplateCache.clear();
}

function getCachedBalustradeGeo(
  key: string,
  factory: () => THREE.BufferGeometry,
): THREE.BufferGeometry {
  let tpl = balustradeTemplateCache.get(key);
  if (!tpl) {
    tpl = factory();
    balustradeTemplateCache.set(key, tpl);
  }
  return tpl.clone();
}

// ── Shape & Geometry Helpers ──────────────────────────────────────────────────

function createRoundedRectShape(width: number, depth: number, cornerRadius: number): THREE.Shape {
  const hw = width * 0.5;
  const hd = depth * 0.5;
  const r = Math.min(cornerRadius, hw * 0.42, hd * 0.42);
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hd);
  shape.lineTo(hw - r, -hd);
  shape.quadraticCurveTo(hw, -hd, hw, -hd + r);
  shape.lineTo(hw, hd - r);
  shape.quadraticCurveTo(hw, hd, hw - r, hd);
  shape.lineTo(-hw + r, hd);
  shape.quadraticCurveTo(-hw, hd, -hw, hd - r);
  shape.lineTo(-hw, -hd + r);
  shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);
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
 * Horizontal beveled rounded-rectangle slab spanning y = bottomY .. bottomY + thickness.
 */
function createBeveledHorizontalSlab(
  width: number,
  depth: number,
  thickness: number,
  centerX: number,
  bottomY: number,
  bevelSize = 0.014,
  bevelThickness = 0.010,
): THREE.BufferGeometry {
  const bS = Math.min(bevelSize, width * 0.2, depth * 0.2);
  const bT = Math.min(bevelThickness, thickness * 0.35);
  const key = `hs:${width.toFixed(4)}:${depth.toFixed(4)}:${thickness.toFixed(4)}:${bS.toFixed(4)}:${bT.toFixed(4)}`;
  const geo = getCachedBalustradeGeo(key, () => {
    const innerW = Math.max(0.03, width - bS * 2);
    const innerD = Math.max(0.03, depth - bS * 2);
    const coreH = Math.max(0.008, thickness - bT * 2);
    const shape = createRoundedRectShape(innerW, innerD, Math.min(innerW, innerD) * 0.14);
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: coreH,
      bevelEnabled: true,
      bevelThickness: bT,
      bevelSize: bS,
      bevelSegments: 2,
      curveSegments: 4,
    });
    g.rotateX(-Math.PI * 0.5);
    scaleUVs(g, 0.72, 0.72);
    return g;
  });
  geo.translate(centerX, bottomY + bT, 0);
  return geo;
}

/**
 * Beveled rectangular stone block oriented along XY and extruded along Z.
 */
function createBeveledBlock(
  width: number,
  height: number,
  depth: number,
  centerX: number,
  centerY: number,
  centerZ = 0,
  bevel = 0.009,
): THREE.BufferGeometry {
  const b = Math.min(bevel, width * 0.22, height * 0.22, depth * 0.22);
  const coreD = Math.max(0.015, depth - b * 2);
  const key = `bb:${width.toFixed(4)}:${height.toFixed(4)}:${depth.toFixed(4)}:${b.toFixed(4)}`;
  const geo = getCachedBalustradeGeo(key, () => {
    const innerW = Math.max(0.015, width - b * 2);
    const innerH = Math.max(0.015, height - b * 2);
    const shape = createRoundedRectShape(innerW, innerH, Math.min(innerW, innerH) * 0.08);
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: coreD,
      bevelEnabled: true,
      bevelThickness: b,
      bevelSize: b,
      bevelSegments: 1,
      curveSegments: 3,
    });
    scaleUVs(g, 0.68, 0.68);
    return g;
  });
  geo.translate(centerX, centerY, centerZ - coreD * 0.5);
  return geo;
}

/**
 * Hollow rounded-rectangle antique gold trim collar wrapping a newel pier.
 */
function createPierGoldBand(
  outerW: number,
  outerD: number,
  bandThickness: number,
  bandHeight: number,
  centerX: number,
  bottomY: number,
): THREE.BufferGeometry {
  const key = `gb:${outerW.toFixed(4)}:${outerD.toFixed(4)}:${bandThickness.toFixed(4)}:${bandHeight.toFixed(4)}`;
  const geo = getCachedBalustradeGeo(key, () => {
    const shape = createRoundedRectShape(outerW, outerD, Math.min(outerW, outerD) * 0.12);
    const innerW = Math.max(0.03, outerW - bandThickness * 2);
    const innerD = Math.max(0.03, outerD - bandThickness * 2);
    const hole = createRoundedRectShape(innerW, innerD, Math.min(innerW, innerD) * 0.09);
    shape.holes.push(hole);

    const g = new THREE.ExtrudeGeometry(shape, {
      depth: bandHeight,
      bevelEnabled: true,
      bevelThickness: Math.min(bandHeight * 0.22, 0.007),
      bevelSize: Math.min(bandThickness * 0.36, 0.007),
      bevelSegments: 1,
      curveSegments: 4,
    });
    g.rotateX(-Math.PI * 0.5);
    return g;
  });
  geo.translate(centerX, bottomY, 0);
  return geo;
}

/**
 * Low-relief Antique Gold Sun Medallion (central flattened dome + 10 sharp rays) facing +Z.
 */
function createMiniSunMedallion(radius: number, depth: number): THREE.BufferGeometry[] {
  const key = `sun_merged:${radius.toFixed(4)}:${depth.toFixed(4)}`;
  return [
    getCachedBalustradeGeo(key, () => {
      const parts: THREE.BufferGeometry[] = [];
      const bossR = radius * 0.38;
      const boss = new THREE.SphereGeometry(bossR, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55);
      boss.rotateX(Math.PI * 0.5);
      boss.scale(1, 1, Math.max(0.32, depth / Math.max(0.006, bossR)));
      parts.push(boss);

      const buildRayTemplate = (isMajor: boolean) => {
        const rayLen = radius * (isMajor ? 1.0 : 0.72);
        const halfBase = radius * (isMajor ? 0.13 : 0.095);
        const startR = bossR * 0.94;
        const rayShape = new THREE.Shape();
        rayShape.moveTo(startR, -halfBase);
        rayShape.lineTo(rayLen, 0);
        rayShape.lineTo(startR, halfBase);
        rayShape.closePath();

        return new THREE.ExtrudeGeometry(rayShape, {
          depth: depth * (isMajor ? 0.55 : 0.42),
          bevelEnabled: true,
          bevelThickness: depth * 0.14,
          bevelSize: radius * 0.015,
          bevelSegments: 1,
          curveSegments: 1,
        });
      };

      const majorTpl = buildRayTemplate(true);
      const minorTpl = buildRayTemplate(false);
      const rayCount = 10;
      for (let i = 0; i < rayCount; i += 1) {
        const angle = (i / rayCount) * Math.PI * 2;
        const rayGeo = (i % 2 === 0 ? majorTpl : minorTpl).clone();
        rayGeo.rotateZ(angle);
        parts.push(rayGeo);
      }
      majorTpl.dispose();
      minorTpl.dispose();

      const norm = parts.map((p) => normalizeForMerge(p, null));
      const merged = mergeGeometries(norm, false)!;
      norm.forEach((p) => p.dispose());
      return merged;
    }),
  ];
}

/**
 * Low-relief 8-point celestial star or 4-point diamond chevron ornament facing +Z.
 */
function createCelestialReliefStud(radius: number, depth: number, isStar: boolean): THREE.BufferGeometry {
  const key = `stud:${radius.toFixed(4)}:${depth.toFixed(4)}:${isStar ? 1 : 0}`;
  return getCachedBalustradeGeo(key, () => {
    const shape = new THREE.Shape();
    const points = isStar ? 16 : 8;
    for (let i = 0; i < points; i += 1) {
      const a = (i / points) * Math.PI * 2;
      const r =
        i % 2 === 0
          ? radius
          : radius * (isStar ? 0.34 : 0.38);
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    shape.closePath();

    return new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelThickness: depth * 0.25,
      bevelSize: radius * 0.05,
      bevelSegments: 1,
      curveSegments: 1,
    });
  });
}

/**
 * Creates a reusable turned classical vase/urn baluster LatheGeometry (radialSegments: 16-20).
 * Resting at y = 0 .. BALUSTER_H (0.43). Share across left & right balustrade sections!
 */
export function createSharedBalusterGeometry(
  highFx = true,
  tracker?: TempleResourceTracker,
): THREE.BufferGeometry {
  const radialSegs = highFx ? 20 : 16;
  const h = BALUSTER_H;
  // Classical vase/urn silhouette: plinth collar -> neck -> teardrop belly -> waist -> collar ring -> capital cup
  const pts = [
    new THREE.Vector2(0.068, 0.0),
    new THREE.Vector2(0.068, h * 0.06),
    new THREE.Vector2(0.056, h * 0.09),
    new THREE.Vector2(0.040, h * 0.16), // Lower narrow neck
    new THREE.Vector2(0.052, h * 0.23),
    new THREE.Vector2(0.069, h * 0.35), // Lush teardrop vase belly
    new THREE.Vector2(0.064, h * 0.48),
    new THREE.Vector2(0.044, h * 0.62), // Tapered upper neck
    new THREE.Vector2(0.036, h * 0.72), // Narrow waist
    new THREE.Vector2(0.048, h * 0.78), // Astragal collar ring
    new THREE.Vector2(0.038, h * 0.83),
    new THREE.Vector2(0.054, h * 0.91), // Flared capital cup
    new THREE.Vector2(0.066, h * 0.96),
    new THREE.Vector2(0.068, h),
  ];
  const geo = new THREE.LatheGeometry(pts, radialSegs);
  if (tracker) tracker.geo(geo);
  return geo;
}

/**
 * Applies subtle deterministic hand-hewn chipping & optional crack indentation.
 */
function applyStoneWeathering(
  geo: THREE.BufferGeometry,
  seed: number,
  amplitude: number,
  crackedBelly = false,
): void {
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n1 = Math.sin(x * 19.3 + y * 17.1 + z * 21.7 + seed * 4.3);
    const n2 = Math.cos(x * 13.7 - y * 23.9 + z * 15.1 - seed * 2.9);
    let nx = x + n1 * amplitude * 0.6;
    let ny = y + n2 * amplitude * 0.45;
    let nz = z + (n1 - n2) * amplitude * 0.5;

    // Optional weathered chip notch on one baluster belly (keeps structural silhouette intact)
    if (crackedBelly && y > 0.12 && y < 0.22 && z > 0.025 && x > 0) {
      const notch = Math.exp(-Math.pow((y - 0.17) / 0.035, 2)) * 0.018;
      nx -= notch * 0.75;
      nz -= notch;
    }

    pos.setXYZ(i, nx, ny, nz);
  }
  geo.computeVertexNormals();
}

// ── Fake AO Baking & Geometry Normalization ───────────────────────────────────

interface BalustradeAoContext {
  seed: number;
  aoBias?: number;
}

function normalizeForMerge(
  source: THREE.BufferGeometry,
  aoCtx: BalustradeAoContext | null,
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

  for (const attr of Object.keys(geo.attributes)) {
    if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') {
      geo.deleteAttribute(attr);
    }
  }

  if (aoCtx) {
    const { seed, aoBias = 1.0 } = aoCtx;
    const colors = new Float32Array(pos.count * 3);
    const groundHeight = 0.34;

    for (let i = 0; i < pos.count; i += 1) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);

      // Base Fake AO + subtle muted olive-moss grounding near y = 0
      const mossWave = 0.85 + 0.30 * Math.sin(vx * 4.2 + seed * 2.1) * Math.cos(vz * 5.0 - seed);
      const h = Math.max(0, Math.min(1, vy / (groundHeight * mossWave)));
      const groundFactor = (1 - h) * (1 - h);
      const baseShade = 1.0 - groundFactor * 0.34;

      let r = baseShade * (1.0 - groundFactor * 0.13);
      let g = baseShade * (1.0 - groundFactor * 0.04);
      let b = baseShade * (1.0 - groundFactor * 0.22);

      // Subtle under-rail & under-pier-cap shadow AO
      if (vy > 0.54 && vy < 0.62) {
        const underRail = 1.0 - Math.abs(vy - 0.59) / 0.06;
        const shade = 1.0 - Math.max(0, underRail) * 0.15;
        r *= shade;
        g *= shade * 0.99;
        b *= shade * 0.97;
      }
      if (vy > 0.71 && vy < 0.78) {
        const underCap = 1.0 - Math.abs(vy - 0.76) / 0.06;
        const shade = 1.0 - Math.max(0, underCap) * 0.13;
        r *= shade;
        g *= shade * 0.99;
        b *= shade * 0.97;
      }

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

// ── Public Balustrade Section Builder ─────────────────────────────────────────

/**
 * Builds a procedural Classical Temple Balustrade section sharing Weathered Limestone & Antique Gold
 * with TemplePillar/TempleArchway and 3D ivy from IvyVineBuilder:
 * - `TempleBalustradeStone` (1 merged Mesh, castShadow & receiveShadow = true)
 * - `TempleBalustradeGold` (1 merged Mesh, celestial star/sun frieze + pier bands + sun medallions)
 * - Optional `TempleBalustradeIvyStems` + `TempleBalustradeIvyLeaves` (1-2 delicate vines)
 */
export function createTempleBalustrade(options: TempleBalustradeOptions = {}): THREE.Group {
  const length = Math.max(0.86, options.length ?? 1.72);
  const balusterCount = Math.max(2, Math.round(options.balusterCount ?? 5));
  const seed = options.seed ?? 1.0;
  const ruinLevel = Math.max(0, Math.min(1, options.ruinLevel ?? 0.35));
  const includeIvy = options.includeIvy ?? true;
  const ivySide: BalustradeIvySide = options.ivySide ?? 'left';
  const highFx = options.highFx ?? true;
  const tracker = options.tracker;
  const materials = options.materials ?? createTemplePillarMaterials(highFx, tracker);
  const rand = mulberry32(Math.floor(Math.abs(seed) * 10000) + 6131);

  const stoneEntries: Array<{ geo: THREE.BufferGeometry; ctx: BalustradeAoContext }> = [];
  const goldParts: THREE.BufferGeometry[] = [];

  const halfL = length * 0.5;
  const pierCenterX = halfL - PIER_W * 0.5;
  const innerSpan = Math.max(0.26, length - PIER_W * 2);

  // ── 1. End Newel Piers (Left & Right at x = +/-pierCenterX) ──
  for (const sx of [-1, 1]) {
    const px = sx * pierCenterX;

    // 2-tier rounded-square stepped plinth (y = 0 .. 0.14)
    stoneEntries.push({
      geo: createBeveledHorizontalSlab(PIER_W + 0.10, PIER_D + 0.10, 0.075, px, 0.0, 0.012, 0.009),
      ctx: { seed },
    });
    stoneEntries.push({
      geo: createBeveledHorizontalSlab(PIER_W + 0.05, PIER_D + 0.05, 0.065, px, 0.075, 0.011, 0.008),
      ctx: { seed },
    });

    // Lower Antique Gold celestial band (y = 0.14 .. 0.205)
    stoneEntries.push({
      geo: createBeveledBlock(PIER_W + 0.01, 0.07, PIER_D + 0.01, px, 0.175, 0, 0.006),
      ctx: { seed, aoBias: 0.90 },
    });
    goldParts.push(createPierGoldBand(PIER_W + 0.044, PIER_D + 0.044, 0.022, 0.056, px, 0.145));

    // Recessed-panel pier shaft (y = 0.21 .. 0.56) -> inner core darker AO + 4 beveled corner pilasters
    const shaftBottom = 0.21;
    const shaftTop = 0.56;
    const shaftH = shaftTop - shaftBottom;
    const shaftMid = (shaftBottom + shaftTop) * 0.5;

    stoneEntries.push({
      geo: createBeveledBlock(PIER_W - 0.045, shaftH, PIER_D - 0.045, px, shaftMid, 0, 0.006),
      ctx: { seed, aoBias: 0.80 },
    });

    const pilSize = 0.068;
    const offX = PIER_W * 0.5 - pilSize * 0.5;
    const offZ = PIER_D * 0.5 - pilSize * 0.5;
    for (const cx of [-1, 1]) {
      for (const cz of [-1, 1]) {
        const pil = createBeveledBlock(
          pilSize,
          shaftH,
          pilSize,
          px + cx * offX,
          shaftMid,
          cz * offZ,
          0.008,
        );
        applyStoneWeathering(pil, seed + sx * 3.1 + cx * 2.2 + cz * 1.7, 0.003 + ruinLevel * 0.004);
        stoneEntries.push({ geo: pil, ctx: { seed } });
      }
    }

    // Horizontal top & bottom panel border bars
    stoneEntries.push({
      geo: createBeveledBlock(PIER_W - 0.006, 0.036, PIER_D - 0.006, px, shaftBottom + 0.018, 0, 0.006),
      ctx: { seed, aoBias: 0.92 },
    });
    stoneEntries.push({
      geo: createBeveledBlock(PIER_W - 0.006, 0.036, PIER_D - 0.006, px, shaftTop - 0.018, 0, 0.006),
      ctx: { seed, aoBias: 0.92 },
    });

    // Upper Antique Gold celestial collar band (y = 0.56 .. 0.62)
    stoneEntries.push({
      geo: createBeveledBlock(PIER_W + 0.008, 0.065, PIER_D + 0.008, px, 0.59, 0, 0.006),
      ctx: { seed, aoBias: 0.90 },
    });
    goldParts.push(createPierGoldBand(PIER_W + 0.038, PIER_D + 0.038, 0.020, 0.052, px, 0.564));

    // Tiny relief stars on front/back of pier upper & lower gold bands
    for (const fz of [-1, 1]) {
      for (const bandY of [0.173, 0.59]) {
        const star = createCelestialReliefStud(0.018, 0.008, true);
        if (fz < 0) star.rotateY(Math.PI);
        star.translate(px, bandY, fz * (PIER_D * 0.5 + 0.021));
        goldParts.push(star);
      }
    }

    // Upper Sun Medallion frieze panel (y = 0.62 .. 0.76)
    const friezeMidY = 0.69;
    const friezeH = 0.14;
    stoneEntries.push({
      geo: createBeveledBlock(PIER_W - 0.03, friezeH, PIER_D - 0.03, px, friezeMidY, 0, 0.005),
      ctx: { seed, aoBias: 0.83 },
    });
    for (const cx of [-1, 1]) {
      for (const cz of [-1, 1]) {
        stoneEntries.push({
          geo: createBeveledBlock(
            0.05,
            friezeH,
            0.05,
            px + cx * (PIER_W * 0.5 - 0.025),
            friezeMidY,
            cz * (PIER_D * 0.5 - 0.025),
            0.006,
          ),
          ctx: { seed, aoBias: 0.94 },
        });
      }
    }

    // Low-relief Antique Gold Sun Medallions on front (+Z), back (-Z), and outer side (sx)
    for (const fz of [-1, 1]) {
      const sunParts = createMiniSunMedallion(0.054, 0.015);
      for (const sp of sunParts) {
        if (fz < 0) sp.rotateY(Math.PI);
        sp.translate(px, friezeMidY, fz * (PIER_D * 0.5 - 0.008));
        goldParts.push(sp);
      }
    }
    const sideSunParts = createMiniSunMedallion(0.048, 0.014);
    for (const sp of sideSunParts) {
      sp.rotateY(sx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5);
      sp.translate(px + sx * (PIER_W * 0.5 - 0.008), friezeMidY, 0);
      goldParts.push(sp);
    }

    // 2-tier stepped beveled overhanging pier cap (y = 0.76 .. 0.90)
    stoneEntries.push({
      geo: createBeveledHorizontalSlab(PIER_W + 0.08, PIER_D + 0.08, 0.062, px, 0.76, 0.012, 0.009),
      ctx: { seed, aoBias: 0.94 },
    });
    const capTop = createBeveledHorizontalSlab(PIER_W + 0.13, PIER_D + 0.13, 0.072, px, 0.822, 0.014, 0.010);
    applyStoneWeathering(capTop, seed + sx * 11.7, 0.003 + ruinLevel * 0.004);
    stoneEntries.push({ geo: capTop, ctx: { seed } });
  }

  // ── 2. Stepped Curb Sill (2-tier beveled blocks connecting both piers, y = 0 .. SILL_TOP_Y) ──
  const sillSegments = innerSpan > 1.0 ? 3 : 2;
  const sillSegW = innerSpan / sillSegments;
  const jointGap = 0.010;
  for (let i = 0; i < sillSegments; i += 1) {
    const segX = -innerSpan * 0.5 + (i + 0.5) * sillSegW;
    const lowBlock = createBeveledHorizontalSlab(
      sillSegW - jointGap,
      0.34,
      0.085,
      segX,
      0.0,
      0.011,
      0.008,
    );
    applyStoneWeathering(lowBlock, seed + 21.3 + i * 5.7, 0.003 + ruinLevel * 0.004);
    stoneEntries.push({ geo: lowBlock, ctx: { seed } });

    const upBlock = createBeveledHorizontalSlab(
      sillSegW - jointGap,
      0.26,
      SILL_TOP_Y - 0.085,
      segX,
      0.085,
      0.010,
      0.008,
    );
    applyStoneWeathering(upBlock, seed + 33.9 + i * 7.1, 0.003 + ruinLevel * 0.004);
    stoneEntries.push({ geo: upBlock, ctx: { seed } });
  }

  // ── 3. Turned Classical Balusters (Shared LatheGeometry, evenly spaced between piers) ──
  const ownsBalusterGeo = !options.sharedBalusterGeo;
  const baseBalusterGeo = options.sharedBalusterGeo ?? createSharedBalusterGeometry(highFx);
  const crackedIdx =
    ruinLevel >= 0.42 && balusterCount >= 4
      ? 1 + Math.floor(rand() * (balusterCount - 2))
      : -1;

  for (let i = 0; i < balusterCount; i += 1) {
    const t = (i + 0.5) / balusterCount - 0.5;
    const bx = t * (innerSpan - 0.08);
    const bGeo = baseBalusterGeo.clone();
    bGeo.rotateY(rand() * Math.PI * 2);
    applyStoneWeathering(
      bGeo,
      seed + 61.1 + i * 13.3,
      0.002 + ruinLevel * 0.0035,
      i === crackedIdx,
    );
    bGeo.translate(bx, SILL_TOP_Y, 0);
    stoneEntries.push({ geo: bGeo, ctx: { seed } });

    // Subtle square plinth pad beneath each baluster & top abacus pad beneath handrail
    stoneEntries.push({
      geo: createBeveledHorizontalSlab(0.145, 0.145, 0.026, bx, SILL_TOP_Y - 0.004, 0.006, 0.004),
      ctx: { seed, aoBias: 0.92 },
    });
    stoneEntries.push({
      geo: createBeveledHorizontalSlab(0.145, 0.145, 0.024, bx, RAIL_BOTTOM_Y - 0.020, 0.006, 0.004),
      ctx: { seed, aoBias: 0.90 },
    });
  }
  if (ownsBalusterGeo) {
    baseBalusterGeo.dispose();
  }

  // ── 4. Molded Handrail & Celestial Antique Gold Frieze (y = 0.60 .. 0.78) ──
  // Lower stone soffit beam supporting the gold frieze
  stoneEntries.push({
    geo: createBeveledHorizontalSlab(innerSpan + 0.02, 0.24, 0.044, 0, RAIL_BOTTOM_Y, 0.008, 0.006),
    ctx: { seed, aoBias: 0.90 },
  });

  // Stone core behind gold frieze band (y = 0.644 .. 0.706)
  stoneEntries.push({
    geo: createBeveledBlock(innerSpan + 0.01, 0.064, 0.19, 0, 0.675, 0, 0.005),
    ctx: { seed, aoBias: 0.88 },
  });

  // Recessed Antique Gold celestial frieze band on front (+Z) and back (-Z)
  const friezeY = 0.675;
  const friezeD = 0.228;
  goldParts.push(createBeveledBlock(innerSpan + 0.016, 0.054, friezeD, 0, friezeY, 0, 0.005));

  // Low-relief celestial stars & diamond accents along both faces of the handrail gold band
  const studSpacing = 0.145;
  const studCount = Math.max(3, Math.floor((innerSpan - 0.06) / studSpacing));
  for (let i = 0; i < studCount; i += 1) {
    const sxPos = ((i + 0.5) / studCount - 0.5) * (innerSpan - 0.08);
    const isStar = i % 2 === 0;
    for (const fz of [-1, 1]) {
      const stud = createCelestialReliefStud(isStar ? 0.021 : 0.015, 0.008, isStar);
      if (fz < 0) stud.rotateY(Math.PI);
      stud.translate(sxPos, friezeY, fz * (friezeD * 0.5 - 0.001));
      goldParts.push(stud);
    }
  }

  // Top beveled stone handrail segmented into 2-3 blocks (authentic carved masonry joints, never 1 flat bar!)
  const railSegments = innerSpan > 1.0 ? 3 : 2;
  const railSegW = (innerSpan + 0.02) / railSegments;
  for (let i = 0; i < railSegments; i += 1) {
    const rx = -(innerSpan + 0.02) * 0.5 + (i + 0.5) * railSegW;
    const railBlock = createBeveledHorizontalSlab(
      railSegW - jointGap,
      0.275,
      RAIL_TOP_Y - 0.704,
      rx,
      0.704,
      0.013,
      0.010,
    );
    applyStoneWeathering(railBlock, seed + 91.7 + i * 11.3, 0.003 + ruinLevel * 0.006);
    stoneEntries.push({ geo: railBlock, ctx: { seed } });
  }

  // ── 5. Merge Stone -> 1 Mesh & Gold -> 1 Mesh ──
  const normalizedStone = stoneEntries.map(({ geo, ctx }) => normalizeForMerge(geo, ctx));
  const normalizedGold = goldParts.map((g) => normalizeForMerge(g, null));

  const mergedStone = mergeGeometries(normalizedStone, false);
  normalizedStone.forEach((g) => g.dispose());
  const mergedGold = mergeGeometries(normalizedGold, false);
  normalizedGold.forEach((g) => g.dispose());

  const group = new THREE.Group();
  group.name = options.name ?? `TempleBalustrade_${ivySide}`;

  if (mergedStone) {
    if (tracker) tracker.geo(mergedStone);
    const stoneMesh = new THREE.Mesh(mergedStone, materials.limestone);
    stoneMesh.name = 'TempleBalustradeStone';
    stoneMesh.castShadow = true;
    stoneMesh.receiveShadow = true;
    group.add(stoneMesh);
  }

  if (mergedGold) {
    if (tracker) tracker.geo(mergedGold);
    const goldMesh = new THREE.Mesh(mergedGold, materials.antiqueGold);
    goldMesh.name = 'TempleBalustradeGold';
    goldMesh.castShadow = true;
    goldMesh.receiveShadow = true;
    group.add(goldMesh);
  }

  // ── 6. Delicate 3D Ivy Accent (Reusing IvyVineBuilder.ts on 1 end newel pier + handrail edge) ──
  if (includeIvy) {
    const ivyMats = options.ivyMaterials ?? createIvyMaterials(tracker);
    const sideDir = ivySide === 'left' ? -1 : 1;
    const pierX = sideDir * pierCenterX;
    const innerDir = -sideDir;
    const frontZ = PIER_D * 0.5 + 0.022;

    const vines: IvyVineSpec[] = [
      // Climbing vine winding up the newel pier & trailing slightly over the top handrail
      {
        kind: 'climbing',
        startRadius: 0.012,
        endRadius: 0.004,
        outwardHint: new THREE.Vector3(0, 0.25, 0.95).normalize(),
        density: 0.92,
        points: [
          new THREE.Vector3(pierX + sideDir * 0.05, 0.03, frontZ + 0.04),
          new THREE.Vector3(pierX - sideDir * 0.02, 0.24, frontZ + 0.01),
          new THREE.Vector3(pierX + sideDir * 0.06, 0.46, frontZ),
          new THREE.Vector3(pierX + innerDir * 0.09, 0.68, frontZ + 0.01),
          new THREE.Vector3(pierX + innerDir * 0.22, RAIL_TOP_Y + 0.018, 0.08),
          new THREE.Vector3(pierX + innerDir * Math.min(0.46, innerSpan * 0.34), RAIL_TOP_Y + 0.015, 0.02),
        ],
      },
    ];

    if (highFx) {
      // Short delicate hanging tendril draping down right at the pier/handrail corner
      const anchor = new THREE.Vector3(pierX + innerDir * 0.16, RAIL_TOP_Y - 0.02, frontZ + 0.01);
      vines.push({
        kind: 'hanging',
        startRadius: 0.009,
        endRadius: 0.0035,
        outwardHint: new THREE.Vector3(0, 0.1, 1).normalize(),
        density: 0.85,
        points: createHangingTendrilPoints(
          anchor,
          0.26 + rand() * 0.12,
          0.022 * innerDir,
          0.014,
          rand() * Math.PI * 2,
          0.016,
        ),
      });
    }

    const ivyGroup = buildIvyVines({
      vines,
      seed: seed * 19.3 + (ivySide === 'left' ? 73 : 157),
      highFx,
      materials: ivyMats,
      tracker,
      stemMeshName: 'TempleBalustradeIvyStems',
      leafMeshName: 'TempleBalustradeIvyLeaves',
    });
    while (ivyGroup.children.length > 0) {
      group.add(ivyGroup.children[0]);
    }
  }

  return group;
}
