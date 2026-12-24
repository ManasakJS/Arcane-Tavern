import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ARENA_HALF_DEPTH, ARENA_HALF_WIDTH, ARENA_SURFACE_Y } from '../arenaSlotCoords';
import {
  createCircularGoldBand,
  createTempleFlutedDrumGeometries,
  createTemplePillarMaterials,
  FLUTE_COUNT,
  type TemplePillarMaterials,
} from './TemplePillar';
import {
  buildIvyVines,
  createIvyMaterials,
  type IvyMaterials,
  type IvyVineSpec,
} from './IvyVineBuilder';
import {
  mulberry32,
  TEMPLE_BRAZIER_CORNERS,
  TEMPLE_RUIN_PLACEMENTS,
  type TempleResourceTracker,
} from './types';

export type TempleRuinClusterKind = 'fallen_column_drum' | 'fallen_frieze_beam' | 'cornice_fragment';

export interface TempleRuinClusterPlacement {
  name: string;
  kind: TempleRuinClusterKind;
  x: number;
  z: number;
  rotY: number;
  footprintRadius: number;
  decalScaleX: number;
  decalScaleZ: number;
}

/**
 * Single Source of Truth for the 3 foreground ruin clusters replacing the legacy
 * fallen drums, isolated lower-edge block, and hard-edged circular frieze slabs.
 * Every cluster stays strictly outside the gold board frame (|x| <= 5.38, |z| <= 3.83)
 * and keeps the central player-hand zone clean and unobstructed.
 */
export const TEMPLE_RUINS_KIT_PLACEMENTS: ReadonlyArray<TempleRuinClusterPlacement> = [
  {
    name: 'ruin_fallen_column_drum',
    kind: 'fallen_column_drum',
    x: -6.46,
    z: 3.38,
    rotY: 1.22,
    footprintRadius: 0.72,
    decalScaleX: 2.18,
    decalScaleZ: 1.66,
  },
  {
    name: 'ruin_fallen_frieze_beam',
    kind: 'fallen_frieze_beam',
    x: 5.02,
    z: 4.72,
    rotY: -0.36,
    footprintRadius: 0.84,
    decalScaleX: 2.48,
    decalScaleZ: 1.72,
  },
  {
    name: 'ruin_cornice_fragment',
    kind: 'cornice_fragment',
    x: -4.38,
    z: 4.54,
    rotY: 0.28,
    footprintRadius: 0.64,
    decalScaleX: 1.88,
    decalScaleZ: 1.46,
  },
];

// Outer bounds of AntiqueBronzeBorderFrame in TempleFloorAndCliff.ts
const GOLD_BORDER_HALF_X = ARENA_HALF_WIDTH + 0.27; // ~5.40
const GOLD_BORDER_HALF_Z = ARENA_HALF_DEPTH + 0.27; // ~3.85

export interface TempleRuinPieceOptions {
  /** Deterministic seed for fracture noise, chipping, and ivy placement. */
  seed?: number;
  /** Higher geometric detail & denser ivy when true (default true). */
  highFx?: boolean;
  /** Whether to attach delicate 3D ivy vines (applicable to Point 1 & Point 2). */
  includeIvy?: boolean;
  /** Shared Weathered Limestone & Antique Gold materials from TemplePillar.ts. */
  materials?: TemplePillarMaterials;
  /** Shared 3D ivy materials from IvyVineBuilder.ts. */
  ivyMaterials?: IvyMaterials;
  /** Optional resource tracker for unified arena disposal. */
  tracker?: TempleResourceTracker;
  /** Optional root group name. */
  name?: string;
}

export interface TempleRuinsKitOptions {
  /** Deterministic seed for rubble scatter, moss crevices, and ruin weathering (default 409). */
  seed?: number;
  /** Higher detail & rubble count when true (default true). */
  highFx?: boolean;
  /** Shared Weathered Limestone & Antique Gold materials from TemplePillar.ts. */
  materials?: TemplePillarMaterials;
  /** Shared 3D ivy materials from IvyVineBuilder.ts. */
  ivyMaterials?: IvyMaterials;
  /** Optional resource tracker for unified arena disposal. */
  tracker?: TempleResourceTracker;
}

// ── Procedural Textures (Sand Grounding Decal & Crevice Moss) ─────────────────

function canUseCanvas2D(): boolean {
  if (typeof document === 'undefined') return false;
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) return false;
  return true;
}

function hash2D(ix: number, iy: number, seed: number): number {
  let n = (ix * 374761393 + iy * 668265263 + seed * 1442695041) | 0;
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function valueNoise2D(x: number, y: number, seed: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const v00 = hash2D(x0, y0, seed);
  const v10 = hash2D(x0 + 1, y0, seed);
  const v01 = hash2D(x0, y0 + 1, seed);
  const v11 = hash2D(x0 + 1, y0 + 1, seed);
  return (v00 + (v10 - v00) * ux) * (1 - uy) + (v01 + (v11 - v01) * ux) * uy;
}

function fbm2D(x: number, y: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = 1;
  for (let o = 0; o < octaves; o += 1) {
    sum += amp * valueNoise2D(x * freq, y * freq, seed + o * 37);
    norm += amp;
    amp *= 0.5;
    freq *= 2.04;
  }
  return norm > 0 ? sum / norm : 0.5;
}

/**
 * Synthesizes a procedural radial-alpha warm sand dust CanvasTexture (#cbbda4 matching
 * TempleCourtyardFloor mortar sand) with wispy wind-blown edges and fine mineral speckles.
 */
function createSandDustDecalTexture(size = 256, seed = 713): THREE.Texture {
  if (!canUseCanvas2D()) {
    const tex = new THREE.DataTexture(new Uint8Array([203, 189, 164, 180]), 1, 1, THREE.RGBAFormat);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const tex = new THREE.DataTexture(new Uint8Array([203, 189, 164, 180]), 1, 1, THREE.RGBAFormat);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  const img = ctx.createImageData(size, size);
  const d = img.data;
  // Base warm sand #cbbda4 -> RGB(203, 189, 164), blending smoothly with #d2c5ae mortar
  const baseR = 203;
  const baseG = 189;
  const baseB = 164;

  for (let y = 0; y < size; y += 1) {
    const ny = (y / size) * 2 - 1;
    for (let x = 0; x < size; x += 1) {
      const nx = (x / size) * 2 - 1;
      const idx = (y * size + x) * 4;
      const radial = Math.hypot(nx, ny);
      if (radial >= 1.0) {
        d[idx] = baseR;
        d[idx + 1] = baseG;
        d[idx + 2] = baseB;
        d[idx + 3] = 0;
        continue;
      }

      const wisp = fbm2D(nx * 2.8 + 4.2, ny * 2.8 + 3.1, 4, seed);
      const grit = valueNoise2D(nx * 24 + 17, ny * 24 + 9, seed + 191);
      // Organic edge distortion so sand drift never reads as a geometric oval
      const warpedR = radial + (wisp - 0.5) * 0.32;
      const falloff = Math.max(0, 1 - Math.min(1, Math.max(0, (warpedR - 0.16) / 0.80)));
      const smoothAlpha = falloff * falloff * (3 - 2 * falloff);
      // Subtle darker sand core under heavy stone -> brighter warm dust rim
      const coreShade = 1.0 - (1.0 - Math.min(1, radial)) * 0.12;
      const grainDelta = (wisp - 0.5) * 16 + (grit - 0.5) * 14;

      d[idx] = Math.max(0, Math.min(255, Math.round(baseR * coreShade + grainDelta)));
      d[idx + 1] = Math.max(0, Math.min(255, Math.round(baseG * coreShade + grainDelta * 0.94)));
      d[idx + 2] = Math.max(0, Math.min(255, Math.round(baseB * coreShade + grainDelta * 0.86)));
      d[idx + 3] = Math.max(0, Math.min(255, Math.round(smoothAlpha * 0.78 * 255)));
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Creates a lit MeshStandardMaterial for the sand/dust grounding decals so they naturally
 * respond to both Daytime sunlight and Nighttime moonlight / corner brazier PointLights.
 */
export function createSandDustDecalMaterial(
  highFx = true,
  tracker?: TempleResourceTracker,
): THREE.MeshStandardMaterial {
  const tex = createSandDustDecalTexture(highFx ? 256 : 128);
  const mat = new THREE.MeshStandardMaterial({
    color: '#cbbda4',
    map: tex,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0.32,
  });

  if (tracker) {
    tracker.tex(tex);
    tracker.mat(mat);
  }
  return mat;
}

function createCreviceMossMaterial(tracker?: TempleResourceTracker): THREE.MeshStandardMaterial {
  let tex: THREE.Texture;
  if (!canUseCanvas2D()) {
    tex = new THREE.DataTexture(new Uint8Array([82, 104, 56, 255]), 1, 1, THREE.RGBAFormat);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
  } else {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, size, size);
      const rand = mulberry32(8291);
      for (let i = 0; i < 16; i += 1) {
        const a = rand() * Math.PI * 2;
        const r = rand() * 32;
        const mx = 64 + Math.cos(a) * r;
        const my = 64 + Math.sin(a) * r * 0.72;
        const rx = 10 + rand() * 14;
        const ry = 8 + rand() * 11;
        ctx.fillStyle = i % 3 === 0 ? '#495e31' : i % 3 === 1 ? '#556c3a' : '#617944';
        ctx.beginPath();
        ctx.ellipse(mx, my, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
      tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
    } else {
      tex = new THREE.DataTexture(new Uint8Array([82, 104, 56, 255]), 1, 1, THREE.RGBAFormat);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
    }
  }

  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    color: '#d4dec0',
    alphaTest: 0.5,
    side: THREE.DoubleSide,
    roughness: 0.90,
    metalness: 0.0,
    emissive: '#131d0d',
    emissiveIntensity: 0.08,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  if (tracker) {
    tracker.tex(tex);
    tracker.mat(mat);
  }
  return mat;
}

// ── Shared Geometry & Fake AO Helpers ─────────────────────────────────────────

function createRoundedRectShape(width: number, height: number, cornerRadius: number): THREE.Shape {
  const hw = width * 0.5;
  const hh = height * 0.5;
  const r = Math.min(cornerRadius, hw * 0.44, hh * 0.44);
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

function scaleUVs(geo: THREE.BufferGeometry, sx: number, sy: number): void {
  const uv = geo.attributes.uv;
  if (!uv) return;
  for (let i = 0; i < uv.count; i += 1) {
    uv.setXY(i, uv.getX(i) * sx, uv.getY(i) * sy);
  }
}

function createBeveledBlock(
  width: number,
  height: number,
  depth: number,
  cx: number,
  cy: number,
  cz: number,
  bevel = 0.012,
  cornerRatio = 0.09,
): THREE.BufferGeometry {
  const b = Math.min(bevel, width * 0.22, height * 0.22, depth * 0.22);
  const innerW = Math.max(0.014, width - b * 2);
  const innerH = Math.max(0.014, height - b * 2);
  const coreD = Math.max(0.014, depth - b * 2);
  const shape = createRoundedRectShape(innerW, innerH, Math.min(innerW, innerH) * cornerRatio);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: coreD,
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 2,
    curveSegments: 4,
  });
  geo.translate(cx, cy, cz - coreD * 0.5);
  scaleUVs(geo, 0.72, 0.72);
  return geo;
}

function createBeveledHorizontalSlab(
  width: number,
  depth: number,
  thickness: number,
  cx: number,
  bottomY: number,
  cz = 0,
  bevelSize = 0.015,
  bevelThickness = 0.011,
): THREE.BufferGeometry {
  const bS = Math.min(bevelSize, width * 0.22, depth * 0.22);
  const bT = Math.min(bevelThickness, thickness * 0.35);
  const innerW = Math.max(0.02, width - bS * 2);
  const innerD = Math.max(0.02, depth - bS * 2);
  const coreH = Math.max(0.01, thickness - bT * 2);
  const shape = createRoundedRectShape(innerW, innerD, Math.min(innerW, innerD) * 0.14);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: coreH,
    bevelEnabled: true,
    bevelThickness: bT,
    bevelSize: bS,
    bevelSegments: 2,
    curveSegments: 4,
  });
  geo.rotateX(-Math.PI * 0.5);
  geo.translate(cx, bottomY + bT, cz);
  scaleUVs(geo, 0.72, 0.72);
  return geo;
}

function createHollowRectGoldBand(
  outerW: number,
  outerD: number,
  bandThickness: number,
  bandHeight: number,
  cx: number,
  bottomY: number,
  cz = 0,
): THREE.BufferGeometry {
  const shape = createRoundedRectShape(outerW, outerD, Math.min(outerW, outerD) * 0.12);
  const innerW = Math.max(0.03, outerW - bandThickness * 2);
  const innerD = Math.max(0.03, outerD - bandThickness * 2);
  const hole = createRoundedRectShape(innerW, innerD, Math.min(innerW, innerD) * 0.09);
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: bandHeight,
    bevelEnabled: true,
    bevelThickness: Math.min(bandHeight * 0.24, 0.007),
    bevelSize: Math.min(bandThickness * 0.38, 0.007),
    bevelSegments: 1,
    curveSegments: 4,
  });
  geo.rotateX(-Math.PI * 0.5);
  geo.translate(cx, bottomY, cz);
  return geo;
}

/**
 * Low-relief 8-point celestial star ornament facing +Z (shared across gold band & medallions).
 */
function createCelestialStarRelief(radius: number, depth: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const points = 16;
  for (let i = 0; i < points; i += 1) {
    const a = (i / points) * Math.PI * 2;
    const isTip = i % 2 === 0;
    const isCardinal = i % 4 === 0;
    const r = isTip ? radius * (isCardinal ? 1.0 : 0.78) : radius * 0.30;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: depth * 0.32,
    bevelSize: radius * 0.04,
    bevelSegments: 1,
    curveSegments: 1,
  });
  return geo;
}

/**
 * Thin beveled Antique Gold circular ring bezel facing +Z for recessed medallions.
 */
function createThinGoldMedallionRing(
  outerRadius: number,
  ringWidth: number,
  depth: number,
  segments = 24,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, outerRadius, 0, Math.PI * 2, false);
  const hole = new THREE.Path();
  hole.absarc(0, 0, Math.max(0.01, outerRadius - ringWidth), 0, Math.PI * 2, true);
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: depth * 0.30,
    bevelSize: ringWidth * 0.22,
    bevelSegments: 1,
    curveSegments: segments,
  });
  return geo;
}

/**
 * Applies deterministic layered-noise weathering, corner chips, and optional hairline crack grooves.
 */
function applyFracturedStoneWeathering(
  geo: THREE.BufferGeometry,
  seed: number,
  amplitude: number,
  options?: {
    chipCorners?: Array<{ x: number; y: number; z: number; radius: number; strength: number }>;
    crackPlanes?: Array<{ nx: number; ny: number; offset: number; width: number; depth: number }>;
    endFractureX?: { minX: number; maxX: number; amp: number };
  },
): void {
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // Layered multi-octave stone chiseled roughness
    const n1 = Math.sin(x * 14.3 + y * 17.7 + z * 12.1 + seed * 3.1);
    const n2 = Math.cos(x * 23.7 - y * 19.3 + z * 27.1 - seed * 2.3);
    const n3 = Math.sin((x + y - z) * 31.5 + seed * 5.7);
    x += (n1 * 0.55 + n2 * 0.30 + n3 * 0.15) * amplitude;
    y += (n2 * 0.55 - n1 * 0.30 + n3 * 0.15) * amplitude * 0.85;
    z += (n3 * 0.45 + (n1 - n2) * 0.35) * amplitude;

    if (options?.endFractureX) {
      const { minX, maxX, amp } = options.endFractureX;
      const span = Math.max(0.05, maxX - minX);
      const tLeft = Math.max(0, 1 - (x - minX) / (span * 0.18));
      const tRight = Math.max(0, 1 - (maxX - x) / (span * 0.18));
      const endMask = Math.max(tLeft, tRight);
      if (endMask > 0) {
        const jagged =
          Math.sin(y * 13.0 + z * 11.0 + seed * 1.9) * 0.55 +
          Math.cos(y * 23.0 - z * 19.0 + seed * 4.3) * 0.30 +
          Math.sin((y - z) * 37.0 + seed) * 0.15;
        const dir = tRight >= tLeft ? 1 : -1;
        x += dir * jagged * amp * endMask;
      }
    }

    if (options?.chipCorners) {
      for (const c of options.chipCorners) {
        const dist = Math.hypot(x - c.x, y - c.y, z - c.z);
        if (dist < c.radius) {
          const w = 1 - dist / c.radius;
          const chip = w * w * c.strength * (0.75 + 0.25 * Math.sin(x * 38 + y * 29 + seed));
          const len = Math.max(0.001, Math.hypot(c.x, c.y, c.z));
          x -= (c.x / len) * chip;
          y -= (c.y / len) * chip;
          z -= (c.z / len) * chip;
        }
      }
    }

    if (options?.crackPlanes) {
      for (const cr of options.crackPlanes) {
        const dist = Math.abs(x * cr.nx + y * cr.ny - cr.offset);
        if (dist < cr.width && z > 0.04) {
          const groove = Math.cos((dist / cr.width) * Math.PI * 0.5);
          z -= groove * groove * cr.depth;
        }
      }
    }

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
}

interface RuinStoneAoContext {
  seed: number;
  aoBias?: number;
  groundHeight?: number;
  /** Optional pre-computed multiplier per vertex (e.g., flute valley AO before tilting). */
  perVertexAo?: Float32Array;
}

/**
 * Normalizes a BufferGeometry for mergeGeometries and bakes Fake AO into vertex colors
 * (darkening bottom surfaces near y = 0, crevices, and optional pre-baked flute valleys).
 */
function normalizeForMerge(
  source: THREE.BufferGeometry,
  aoCtx: RuinStoneAoContext | null,
): THREE.BufferGeometry {
  const geo = source.index ? source.toNonIndexed() : source.clone();
  source.dispose();

  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }

  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  if (!geo.attributes.uv) {
    const uvs = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i += 1) {
      uvs[i * 2] = pos.getX(i) * 0.65 + 0.5;
      uvs[i * 2 + 1] = pos.getY(i) * 0.65 + pos.getZ(i) * 0.35;
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }

  for (const attr of Object.keys(geo.attributes)) {
    if (attr !== 'position' && attr !== 'normal' && attr !== 'uv' && attr !== 'color') {
      geo.deleteAttribute(attr);
    }
  }

  if (aoCtx) {
    const { seed, aoBias = 1.0, groundHeight = 0.36, perVertexAo } = aoCtx;
    const existingColor = geo.attributes.color;
    const colors = new Float32Array(pos.count * 3);

    for (let i = 0; i < pos.count; i += 1) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const ny = norm ? norm.getY(i) : 0;

      // Ground-contact Fake AO + subtle warm earthiness near y = 0
      const wave = 0.86 + 0.28 * Math.sin(vx * 5.2 + seed * 2.1) * Math.cos(vz * 4.8 - seed);
      const h = Math.max(0, Math.min(1, vy / (groundHeight * wave)));
      const groundFactor = (1 - h) * (1 - h);
      const baseShade = 1.0 - groundFactor * 0.36;

      // Darken underside faces pointing downward into sand/crevices
      const undersideAo = ny < 0 ? 1.0 + ny * 0.22 : 1.0;

      let r = baseShade * undersideAo * (1.0 - groundFactor * 0.08);
      let g = baseShade * undersideAo * (1.0 - groundFactor * 0.07);
      let b = baseShade * undersideAo * (1.0 - groundFactor * 0.16);

      if (perVertexAo && i < perVertexAo.length) {
        const fAo = perVertexAo[i];
        r *= fAo;
        g *= fAo * 0.99;
        b *= fAo * 0.97;
      }

      if (existingColor) {
        r *= existingColor.getX(i);
        g *= existingColor.getY(i);
        b *= existingColor.getZ(i);
      }

      r *= aoBias;
      g *= aoBias;
      b *= aoBias * (aoBias < 0.92 ? 0.96 : 1.0);

      colors[i * 3] = Math.max(0.32, Math.min(1, r));
      colors[i * 3 + 1] = Math.max(0.33, Math.min(1, g));
      colors[i * 3 + 2] = Math.max(0.29, Math.min(1, b));
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  } else if (geo.attributes.color) {
    geo.deleteAttribute('color');
  }

  return geo;
}

/**
 * Stamps flute-valley Fake AO onto a pre-transform upright fluted shaft geometry so
 * rotating the drum onto its side preserves crisp shading inside all 16 grooves.
 */
function bakePreTransformFluteAo(geo: THREE.BufferGeometry, halfLen: number): void {
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const span = Math.max(0.01, halfLen * 2);
  for (let i = 0; i < pos.count; i += 1) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const r = Math.hypot(vx, vz);
    let ao = 1.0;
    if (r > 0.02) {
      const ang = Math.atan2(vz, vx);
      const yNorm = Math.max(0, Math.min(1, (vy + halfLen) / span));
      const endFade = Math.min(1, yNorm * 7, (1 - yNorm) * 7);
      const valley = Math.pow(0.5 + 0.5 * Math.sin(ang * FLUTE_COUNT), 1.25);
      ao = 1.0 - valley * 0.26 * endFade;
    }
    colors[i * 3] = ao;
    colors[i * 3 + 1] = ao * 0.99;
    colors[i * 3 + 2] = ao * 0.96;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

function disableShadowsOnIvy(ivyGroup: THREE.Group): void {
  ivyGroup.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = false;
      obj.receiveShadow = true;
    }
  });
}

// ── Piece 1: Fallen Fluted Column Drum (มุมซ้ายล่าง) ──────────────────────────

/**
 * Builds Point 1 — Fallen 16-flute Column Drum resting tilted on a fractured plinth base:
 * - Reuses TemplePillar's 16-flute shaft & dual-end layered-noise fracture caps (radialSegments: 24-28)
 * - Embossed Antique Gold celestial star band around mid-shaft
 * - Broken rounded-edge plinth block supporting the elevated end
 * - Merged into 1 Stone Mesh + 1 Gold Mesh (castShadow/receiveShadow = true) + optional sparse 3D ivy
 */
export function createFallenColumnDrum(options: TempleRuinPieceOptions = {}): THREE.Group {
  const seed = options.seed ?? 14.7;
  const highFx = options.highFx ?? true;
  const includeIvy = options.includeIvy ?? true;
  const tracker = options.tracker;
  const materials = options.materials ?? createTemplePillarMaterials(highFx, tracker);

  const stoneEntries: Array<{ geo: THREE.BufferGeometry; ctx: RuinStoneAoContext }> = [];
  const goldParts: THREE.BufferGeometry[] = [];

  const drumRadius = 0.265;
  const drumLength = 1.08;
  const radialSegs = highFx ? 28 : 24;

  // 1. 16-Flute Drum Shaft + Dual-End Layered-Noise Craggy Fracture Caps (reused from TemplePillar.ts)
  //    Elevated right-facing fracture face (topCap) gets bolder craggy chipping matching the broken column beside it
  const { shaft, topCap, bottomCap } = createTempleFlutedDrumGeometries({
    radius: drumRadius,
    length: drumLength,
    radialSegments: radialSegs,
    seed,
    highFx,
    topBreakAmp: 0.27,
    bottomBreakAmp: 0.19,
  });
  bakePreTransformFluteAo(shaft, drumLength * 0.5);

  // Transform drum into a natural fallen, leaning pose:
  // Upper broken end rests on the broken plinth at (+X), lower broken end beds into sand at (-X, y ~ 0)
  const drumMatrix = new THREE.Matrix4();
  const drumQuat = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(0.08, 0.14, -Math.PI * 0.5 + 0.26, 'YXZ'),
  );
  const drumPos = new THREE.Vector3(-0.04, 0.34, 0.02);
  drumMatrix.compose(drumPos, drumQuat, new THREE.Vector3(1, 1, 1));

  shaft.applyMatrix4(drumMatrix);
  topCap.applyMatrix4(drumMatrix);
  bottomCap.applyMatrix4(drumMatrix);

  stoneEntries.push({ geo: shaft, ctx: { seed, groundHeight: 0.44 } });
  stoneEntries.push({ geo: topCap, ctx: { seed: seed + 3.1, aoBias: 0.90, groundHeight: 0.44 } });
  stoneEntries.push({ geo: bottomCap, ctx: { seed: seed + 7.4, aoBias: 0.86, groundHeight: 0.44 } });

  // 2. Mid-Shaft Antique Gold Star Band (1 embossed collar + 8 low-relief celestial stars)
  const midBand = createCircularGoldBand(drumRadius * 0.99, 0.02, 0.125, radialSegs);
  midBand.applyMatrix4(drumMatrix);
  goldParts.push(midBand);

  const starCount = 8;
  const starRingRadius = drumRadius * 1.055;
  for (let i = 0; i < starCount; i += 1) {
    const theta = (i / starCount) * Math.PI * 2 + 0.2;
    const star = createCelestialStarRelief(0.032, 0.011);
    star.rotateY(theta);
    star.translate(
      Math.sin(theta) * starRingRadius,
      0.02,
      Math.cos(theta) * starRingRadius,
    );
    star.applyMatrix4(drumMatrix);
    goldParts.push(star);
  }

  // 3. Fractured Rounded-Edge Supporting Plinth Block tucked askew under the raised end (+X)
  const plinthMatrix = new THREE.Matrix4().compose(
    new THREE.Vector3(0.41, -0.025, -0.12),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0.05, -0.34, -0.07)),
    new THREE.Vector3(1, 1, 1),
  );

  const plinthLow = createBeveledHorizontalSlab(0.58, 0.56, 0.11, 0, 0.0, 0, 0.018, 0.014);
  applyFracturedStoneWeathering(plinthLow, seed + 21.1, 0.008, {
    chipCorners: [{ x: 0.26, y: 0.08, z: 0.24, radius: 0.18, strength: 0.07 }],
  });
  plinthLow.applyMatrix4(plinthMatrix);
  stoneEntries.push({ geo: plinthLow, ctx: { seed: seed + 21.1, aoBias: 0.94, groundHeight: 0.34 } });

  const plinthMid = createBeveledHorizontalSlab(0.49, 0.47, 0.14, 0, 0.105, 0, 0.016, 0.012);
  applyFracturedStoneWeathering(plinthMid, seed + 31.7, 0.009, {
    chipCorners: [
      { x: 0.22, y: 0.22, z: 0.21, radius: 0.16, strength: 0.08 },
      { x: -0.22, y: 0.21, z: -0.20, radius: 0.14, strength: 0.05 },
    ],
  });
  plinthMid.applyMatrix4(plinthMatrix);
  stoneEntries.push({ geo: plinthMid, ctx: { seed: seed + 31.7, aoBias: 0.88, groundHeight: 0.34 } });

  const plinthCap = createBeveledHorizontalSlab(0.52, 0.50, 0.065, 0, 0.238, 0, 0.014, 0.010);
  applyFracturedStoneWeathering(plinthCap, seed + 41.3, 0.010, {
    chipCorners: [{ x: 0.23, y: 0.29, z: 0.22, radius: 0.18, strength: 0.09 }],
  });
  plinthCap.applyMatrix4(plinthMatrix);
  stoneEntries.push({ geo: plinthCap, ctx: { seed: seed + 41.3, aoBias: 0.92, groundHeight: 0.34 } });

  // Slim antique gold collar band around the broken supporting plinth
  const plinthGold = createHollowRectGoldBand(0.505, 0.485, 0.022, 0.052, 0, 0.142, 0);
  plinthGold.applyMatrix4(plinthMatrix);
  goldParts.push(plinthGold);

  // 4. Companion fractured limestone chunk resting beside the lower drum end for weighted silhouette
  const sideBlock = createBeveledHorizontalSlab(0.30, 0.22, 0.14, -0.50, -0.022, 0.28, 0.016, 0.012);
  applyFracturedStoneWeathering(sideBlock, seed + 53.9, 0.011, {
    chipCorners: [{ x: -0.44, y: 0.10, z: 0.41, radius: 0.14, strength: 0.06 }],
  });
  sideBlock.rotateY(0.42);
  stoneEntries.push({ geo: sideBlock, ctx: { seed: seed + 53.9, groundHeight: 0.26 } });

  // 5. Merge Stone -> 1 Mesh & Gold -> 1 Mesh
  const normalizedStone = stoneEntries.map(({ geo, ctx }) => normalizeForMerge(geo, ctx));
  const normalizedGold = goldParts.map((g) => normalizeForMerge(g, null));
  const mergedStone = mergeGeometries(normalizedStone, false);
  normalizedStone.forEach((g) => g.dispose());
  const mergedGold = mergeGeometries(normalizedGold, false);
  normalizedGold.forEach((g) => g.dispose());

  const group = new THREE.Group();
  group.name = options.name ?? 'TempleRuinsFallenColumnDrum';

  if (mergedStone) {
    if (tracker) tracker.geo(mergedStone);
    const stoneMesh = new THREE.Mesh(mergedStone, materials.limestone);
    stoneMesh.name = 'TempleRuinsFallenDrumStone';
    stoneMesh.castShadow = true;
    stoneMesh.receiveShadow = true;
    group.add(stoneMesh);
  }

  if (mergedGold) {
    if (tracker) tracker.geo(mergedGold);
    const goldMesh = new THREE.Mesh(mergedGold, materials.antiqueGold);
    goldMesh.name = 'TempleRuinsFallenDrumGold';
    goldMesh.castShadow = true;
    goldMesh.receiveShadow = true;
    group.add(goldMesh);
  }

  // 6. Single delicate slender 3D ivy strand draping cleanly across the lower left shaft
  //    (generous negative space so the fluted limestone & mid-shaft Antique Gold star collar stay unobstructed)
  if (includeIvy) {
    const ivyMats = options.ivyMaterials ?? createIvyMaterials(tracker);
    const vines: IvyVineSpec[] = [
      {
        kind: 'climbing',
        startRadius: 0.0085,
        endRadius: 0.003,
        outwardHint: new THREE.Vector3(-0.22, 0.72, 0.66).normalize(),
        density: 0.62,
        points: [
          new THREE.Vector3(-0.38, 0.02, 0.26),
          new THREE.Vector3(-0.33, 0.19, 0.23),
          new THREE.Vector3(-0.26, 0.38, 0.15),
          new THREE.Vector3(-0.18, 0.50, 0.04),
          new THREE.Vector3(-0.11, 0.52, -0.06),
        ],
      },
    ];

    const ivyGroup = buildIvyVines({
      vines,
      seed: seed * 17.1 + 109,
      highFx,
      materials: ivyMats,
      tracker,
      stemMeshName: 'TempleRuinsFallenDrumIvyStems',
      leafMeshName: 'TempleRuinsFallenDrumIvyLeaves',
    });
    disableShadowsOnIvy(ivyGroup);
    while (ivyGroup.children.length > 0) {
      group.add(ivyGroup.children[0]);
    }
  }

  return group;
}

// ── Piece 2: Fallen Three-Medallion Frieze Beam (มุมขวาล่าง) ──────────────────

/**
 * Builds Point 2 — Fallen Carved Frieze Beam with cornice ledge, dentil row,
 * recessed rectangular frame, 3 circular medallions lined with thin Antique Gold rings,
 * low-relief celestial stars on the left & right medallions, corner chipping & fine cracks.
 */
export function createFallenFriezeBeam(options: TempleRuinPieceOptions = {}): THREE.Group {
  const seed = options.seed ?? 29.3;
  const highFx = options.highFx ?? true;
  const includeIvy = options.includeIvy ?? true;
  const tracker = options.tracker;
  const materials = options.materials ?? createTemplePillarMaterials(highFx, tracker);

  const stoneEntries: Array<{ geo: THREE.BufferGeometry; ctx: RuinStoneAoContext }> = [];
  const goldParts: THREE.BufferGeometry[] = [];

  const beamL = 1.46;
  const beamH = 0.48;
  const beamD = 0.38;
  const frontZ = beamD * 0.5;

  // Tilt beam slightly back & askew resting on a supporting stone block so the top-down camera
  // gets an unmistakable view of the dentils and all 3 recessed gold-rimmed medallions
  const beamMatrix = new THREE.Matrix4().compose(
    new THREE.Vector3(0.04, 0.255, 0.0),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.34, 0.04, -0.10, 'YXZ')),
    new THREE.Vector3(1, 1, 1),
  );

  const chipSpecs = [
    { x: beamL * 0.5, y: beamH * 0.45, z: frontZ, radius: 0.20, strength: 0.075 },
    { x: -beamL * 0.5, y: -beamH * 0.44, z: frontZ, radius: 0.18, strength: 0.065 },
    { x: beamL * 0.48, y: -beamH * 0.46, z: -frontZ, radius: 0.18, strength: 0.06 },
  ];
  const crackSpecs = [
    { nx: 0.88, ny: 0.47, offset: 0.29, width: 0.022, depth: 0.016 },
    { nx: -0.78, ny: 0.62, offset: 0.36, width: 0.018, depth: 0.012 },
  ];

  // 1. Main Recessed Beam Core (darker Fake AO inside front recessed medallion panel)
  const core = createBeveledBlock(beamL, beamH - 0.10, beamD - 0.05, 0, -0.02, -0.025, 0.014, 0.06);
  applyFracturedStoneWeathering(core, seed + 1.3, 0.006, {
    endFractureX: { minX: -beamL * 0.5, maxX: beamL * 0.5, amp: 0.055 },
    chipCorners: chipSpecs,
    crackPlanes: crackSpecs,
  });
  core.applyMatrix4(beamMatrix);
  stoneEntries.push({ geo: core, ctx: { seed, aoBias: 0.80, groundHeight: 0.42 } });

  // 2. Stepped Upper Cornice Molding (2-tier overhanging crown ledge at top of beam)
  const corniceLower = createBeveledBlock(beamL + 0.04, 0.055, beamD + 0.04, 0, beamH * 0.5 - 0.045, 0.015, 0.010, 0.08);
  applyFracturedStoneWeathering(corniceLower, seed + 5.7, 0.005, {
    endFractureX: { minX: -beamL * 0.52, maxX: beamL * 0.52, amp: 0.045 },
    chipCorners: chipSpecs,
    crackPlanes: crackSpecs,
  });
  corniceLower.applyMatrix4(beamMatrix);
  stoneEntries.push({ geo: corniceLower, ctx: { seed: seed + 5.7, aoBias: 0.90, groundHeight: 0.42 } });

  const corniceTop = createBeveledBlock(beamL + 0.09, 0.062, beamD + 0.09, 0, beamH * 0.5 + 0.012, 0.032, 0.012, 0.08);
  applyFracturedStoneWeathering(corniceTop, seed + 9.1, 0.006, {
    endFractureX: { minX: -beamL * 0.54, maxX: beamL * 0.54, amp: 0.050 },
    chipCorners: chipSpecs,
    crackPlanes: crackSpecs,
  });
  corniceTop.applyMatrix4(beamMatrix);
  stoneEntries.push({ geo: corniceTop, ctx: { seed: seed + 9.1, aoBias: 0.98, groundHeight: 0.42 } });

  // 3. Dentil Row (แถวบัวฟันปลา) tucked crisply beneath the overhanging cornice lip
  const dentilCount = highFx ? 13 : 10;
  const dentilSpan = beamL - 0.14;
  const dentilY = beamH * 0.5 - 0.090;
  const dentilW = (dentilSpan / dentilCount) * 0.56;
  for (let i = 0; i < dentilCount; i += 1) {
    const t = (i + 0.5) / dentilCount - 0.5;
    const dx = t * dentilSpan;
    // Skip 1 weathered broken dentil near cracked right edge for authentic ruin character
    if (i === dentilCount - 2) continue;
    const dentil = createBeveledBlock(dentilW, 0.038, 0.048, dx, dentilY, frontZ + 0.018, 0.005, 0.10);
    dentil.applyMatrix4(beamMatrix);
    stoneEntries.push({ geo: dentil, ctx: { seed: seed + 13 + i, aoBias: 0.87, groundHeight: 0.42 } });
  }

  // 4. Recessed Panel Frame Borders (Upper rail, Lower molded architrave, 4 vertical bay dividers)
  const panelTopY = beamH * 0.5 - 0.132;
  const panelBotY = -beamH * 0.5 + 0.045;
  const panelMidY = (panelTopY + panelBotY) * 0.5;
  const panelH = panelTopY - panelBotY;

  const upperFrameRail = createBeveledBlock(beamL + 0.01, 0.036, 0.058, 0, panelTopY, frontZ - 0.002, 0.007, 0.08);
  applyFracturedStoneWeathering(upperFrameRail, seed + 18.2, 0.004, { crackPlanes: crackSpecs });
  upperFrameRail.applyMatrix4(beamMatrix);
  stoneEntries.push({ geo: upperFrameRail, ctx: { seed: seed + 18.2, aoBias: 0.92, groundHeight: 0.42 } });

  const lowerArchitrave = createBeveledBlock(beamL + 0.05, 0.072, beamD + 0.04, 0, -beamH * 0.5 + 0.012, 0.012, 0.011, 0.08);
  applyFracturedStoneWeathering(lowerArchitrave, seed + 22.4, 0.006, {
    endFractureX: { minX: -beamL * 0.52, maxX: beamL * 0.52, amp: 0.048 },
    chipCorners: chipSpecs,
    crackPlanes: crackSpecs,
  });
  lowerArchitrave.applyMatrix4(beamMatrix);
  stoneEntries.push({ geo: lowerArchitrave, ctx: { seed: seed + 22.4, aoBias: 0.89, groundHeight: 0.42 } });

  // 4 Vertical raised frame pilasters dividing the frieze into 3 medallion bays
  const dividerXs = [-0.62, -0.205, 0.205, 0.62];
  for (let i = 0; i < dividerXs.length; i += 1) {
    const pil = createBeveledBlock(0.054, panelH, 0.048, dividerXs[i], panelMidY, frontZ - 0.004, 0.006, 0.08);
    applyFracturedStoneWeathering(pil, seed + 30 + i * 3.1, 0.003);
    pil.applyMatrix4(beamMatrix);
    stoneEntries.push({ geo: pil, ctx: { seed: seed + 30 + i, aoBias: 0.94, groundHeight: 0.42 } });
  }

  // 5. Three Recessed Circular Medallions (Left, Center, Right) with Thin Antique Gold Rings
  //    inlaid cleanly inside each circular stone recess + subtle sun/star low-relief on Left & Right
  const medallionXs = [-0.41, 0.0, 0.41];
  const medRadius = 0.102;
  const medSegs = highFx ? 24 : 18;

  for (let i = 0; i < medallionXs.length; i += 1) {
    const mx = medallionXs[i];

    // Recessed circular stone dish darkened with subtle cavity Fake AO
    const disc = new THREE.CylinderGeometry(medRadius * 0.86, medRadius * 0.94, 0.016, medSegs);
    disc.rotateX(Math.PI * 0.5);
    disc.translate(mx, panelMidY, frontZ - 0.042);
    disc.applyMatrix4(beamMatrix);
    stoneEntries.push({ geo: disc, ctx: { seed: seed + 45 + i, aoBias: 0.78, groundHeight: 0.42 } });

    // Thin Antique Gold inner bezel ring nested cleanly inside the medallion recess
    const ring = createThinGoldMedallionRing(medRadius, 0.018, 0.022, medSegs);
    ring.translate(mx, panelMidY, frontZ - 0.036);
    ring.applyMatrix4(beamMatrix);
    goldParts.push(ring);

    // Subtle low-relief Antique Gold sun/star crest centered inside Left (0) & Right (2) medallions
    if (i === 0 || i === 2) {
      const star = createCelestialStarRelief(medRadius * 0.64, 0.014);
      star.translate(mx, panelMidY, frontZ - 0.032);
      star.applyMatrix4(beamMatrix);
      goldParts.push(star);

      // Tiny sun boss dome at the center of the 8-ray celestial star
      const sunBoss = new THREE.SphereGeometry(medRadius * 0.18, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55);
      sunBoss.rotateX(Math.PI * 0.5);
      sunBoss.scale(1, 1, 0.48);
      sunBoss.translate(mx, panelMidY, frontZ - 0.020);
      sunBoss.applyMatrix4(beamMatrix);
      goldParts.push(sunBoss);
    }
  }

  // 6. Fractured Ashlar Support Block resting beneath left-rear of the tilted frieze beam
  const supportBlock = createBeveledHorizontalSlab(0.42, 0.34, 0.22, -0.58, -0.025, -0.10, 0.016, 0.012);
  applyFracturedStoneWeathering(supportBlock, seed + 71.3, 0.011, {
    chipCorners: [{ x: -0.74, y: 0.18, z: 0.04, radius: 0.16, strength: 0.065 }],
  });
  supportBlock.rotateY(0.18);
  stoneEntries.push({ geo: supportBlock, ctx: { seed: seed + 71.3, aoBias: 0.88, groundHeight: 0.30 } });

  // 7. Merge Stone -> 1 Mesh & Gold -> 1 Mesh
  const normalizedStone = stoneEntries.map(({ geo, ctx }) => normalizeForMerge(geo, ctx));
  const normalizedGold = goldParts.map((g) => normalizeForMerge(g, null));
  const mergedStone = mergeGeometries(normalizedStone, false);
  normalizedStone.forEach((g) => g.dispose());
  const mergedGold = mergeGeometries(normalizedGold, false);
  normalizedGold.forEach((g) => g.dispose());

  const group = new THREE.Group();
  group.name = options.name ?? 'TempleRuinsFallenFriezeBeam';

  if (mergedStone) {
    if (tracker) tracker.geo(mergedStone);
    const stoneMesh = new THREE.Mesh(mergedStone, materials.limestone);
    stoneMesh.name = 'TempleRuinsFriezeBeamStone';
    stoneMesh.castShadow = true;
    stoneMesh.receiveShadow = true;
    group.add(stoneMesh);
  }

  if (mergedGold) {
    if (tracker) tracker.geo(mergedGold);
    const goldMesh = new THREE.Mesh(mergedGold, materials.antiqueGold);
    goldMesh.name = 'TempleRuinsFriezeBeamGold';
    goldMesh.castShadow = true;
    goldMesh.receiveShadow = true;
    group.add(goldMesh);
  }

  // 8. Single delicate slender 3D ivy strand creeping across the upper-left corner & cornice edge
  //    (kept airy & off-center so all 3 recessed gold-rimmed medallions stay cleanly visible)
  if (includeIvy) {
    const ivyMats = options.ivyMaterials ?? createIvyMaterials(tracker);
    const vines: IvyVineSpec[] = [
      {
        kind: 'climbing',
        startRadius: 0.0085,
        endRadius: 0.003,
        outwardHint: new THREE.Vector3(-0.14, 0.48, 0.86).normalize(),
        density: 0.65,
        points: [
          new THREE.Vector3(-0.64, 0.02, 0.16),
          new THREE.Vector3(-0.58, 0.20, 0.22),
          new THREE.Vector3(-0.52, 0.38, 0.19),
          new THREE.Vector3(-0.44, 0.51, 0.12),
          new THREE.Vector3(-0.30, 0.54, 0.04),
        ],
      },
    ];

    const ivyGroup = buildIvyVines({
      vines,
      seed: seed * 23.7 + 317,
      highFx,
      materials: ivyMats,
      tracker,
      stemMeshName: 'TempleRuinsFriezeBeamIvyStems',
      leafMeshName: 'TempleRuinsFriezeBeamIvyLeaves',
    });
    disableShadowsOnIvy(ivyGroup);
    while (ivyGroup.children.length > 0) {
      group.add(ivyGroup.children[0]);
    }
  }

  return group;
}

// ── Piece 3: Low Cornice Fragment & Paired Ashlar Blocks (ขอบล่างหน้ากระดาน) ─

/**
 * Builds Point 3 — Low-profile tilted cornice fragment with dentil teeth paired with
 * 2 fractured rounded-edge Ashlar blocks. Strictly kept low (maxY <= 0.30) and ivy-free
 * so it never clutters or blocks the gold border or player hand cards.
 */
export function createCorniceFragment(options: TempleRuinPieceOptions = {}): THREE.Group {
  const seed = options.seed ?? 47.1;
  const highFx = options.highFx ?? true;
  const tracker = options.tracker;
  const materials = options.materials ?? createTemplePillarMaterials(highFx, tracker);

  const stoneEntries: Array<{ geo: THREE.BufferGeometry; ctx: RuinStoneAoContext }> = [];

  // 1. Short Broken Cornice Block with Upper Molding & 6 Dentils (tilted gently toward camera, low height <= 0.28)
  const fragL = 0.62;
  const fragH = 0.21;
  const fragD = 0.30;
  const fragFrontZ = fragD * 0.5;

  const fragMatrix = new THREE.Matrix4().compose(
    new THREE.Vector3(-0.22, 0.115, -0.02),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.20, 0.14, 0.08, 'YXZ')),
    new THREE.Vector3(1, 1, 1),
  );

  const fragChips = [
    { x: -fragL * 0.5, y: fragH * 0.4, z: fragFrontZ, radius: 0.15, strength: 0.06 },
    { x: fragL * 0.48, y: -fragH * 0.4, z: fragFrontZ, radius: 0.14, strength: 0.05 },
  ];

  const body = createBeveledBlock(fragL, fragH - 0.04, fragD - 0.02, 0, -0.015, -0.01, 0.011, 0.09);
  applyFracturedStoneWeathering(body, seed + 2.1, 0.006, {
    endFractureX: { minX: -fragL * 0.5, maxX: fragL * 0.5, amp: 0.042 },
    chipCorners: fragChips,
  });
  body.applyMatrix4(fragMatrix);
  stoneEntries.push({ geo: body, ctx: { seed, aoBias: 0.90, groundHeight: 0.24 } });

  const lip = createBeveledBlock(fragL + 0.05, 0.048, fragD + 0.05, 0, fragH * 0.5 - 0.012, 0.018, 0.010, 0.09);
  applyFracturedStoneWeathering(lip, seed + 6.5, 0.005, {
    endFractureX: { minX: -fragL * 0.52, maxX: fragL * 0.52, amp: 0.038 },
    chipCorners: fragChips,
  });
  lip.applyMatrix4(fragMatrix);
  stoneEntries.push({ geo: lip, ctx: { seed: seed + 6.5, aoBias: 0.98, groundHeight: 0.24 } });

  const dentilCount = 6;
  const dentilSpan = fragL - 0.10;
  for (let i = 0; i < dentilCount; i += 1) {
    const dx = ((i + 0.5) / dentilCount - 0.5) * dentilSpan;
    const dentil = createBeveledBlock(0.046, 0.030, 0.042, dx, fragH * 0.5 - 0.052, fragFrontZ + 0.014, 0.004, 0.10);
    dentil.applyMatrix4(fragMatrix);
    stoneEntries.push({ geo: dentil, ctx: { seed: seed + 11 + i, aoBias: 0.86, groundHeight: 0.24 } });
  }

  // 2. Paired Fractured Rounded-Edge Ashlar Block A (right-front, low profile ~0.15)
  const ashlarA = createBeveledHorizontalSlab(0.36, 0.25, 0.155, 0, 0, 0, 0.016, 0.012);
  applyFracturedStoneWeathering(ashlarA, seed + 25.3, 0.010, {
    chipCorners: [{ x: 0.16, y: 0.13, z: 0.11, radius: 0.13, strength: 0.055 }],
  });
  ashlarA.rotateZ(-0.04);
  ashlarA.rotateY(-0.32);
  ashlarA.translate(0.28, -0.022, 0.10);
  stoneEntries.push({ geo: ashlarA, ctx: { seed: seed + 25.3, aoBias: 0.94, groundHeight: 0.22 } });

  // 3. Paired Fractured Rounded-Edge Ashlar Block B (right-rear companion, low profile ~0.13)
  const ashlarB = createBeveledHorizontalSlab(0.29, 0.22, 0.135, 0, 0, 0, 0.015, 0.011);
  applyFracturedStoneWeathering(ashlarB, seed + 37.9, 0.009, {
    chipCorners: [{ x: -0.13, y: 0.11, z: -0.09, radius: 0.12, strength: 0.05 }],
  });
  ashlarB.rotateX(0.05);
  ashlarB.rotateY(0.48);
  ashlarB.translate(0.46, -0.020, -0.11);
  stoneEntries.push({ geo: ashlarB, ctx: { seed: seed + 37.9, aoBias: 0.92, groundHeight: 0.22 } });

  // 4. Merge into 1 single Stone Mesh (ZERO ivy to keep foreground hand edge crisp & clean)
  const normalizedStone = stoneEntries.map(({ geo, ctx }) => normalizeForMerge(geo, ctx));
  const mergedStone = mergeGeometries(normalizedStone, false);
  normalizedStone.forEach((g) => g.dispose());

  const group = new THREE.Group();
  group.name = options.name ?? 'TempleRuinsCorniceFragment';

  if (mergedStone) {
    if (tracker) tracker.geo(mergedStone);
    const stoneMesh = new THREE.Mesh(mergedStone, materials.limestone);
    stoneMesh.name = 'TempleRuinsCorniceFragmentStone';
    stoneMesh.castShadow = true;
    stoneMesh.receiveShadow = true;
    group.add(stoneMesh);
  }

  return group;
}

// ── Angular Rubble Geometry (Watertight Faceted Icosahedron + Flat Base) ──────

/**
 * Builds an angular fractured limestone rock prototype from IcosahedronGeometry (detail 0-1)
 * using watertight spatial-key vertex displacement, flattened base at y = 0, top at y = 1,
 * and baked bottom-darkened Fake AO vertex colors.
 */
export function createAngularRubbleGeometry(seed = 19, detail: 0 | 1 = 1): THREE.BufferGeometry {
  const raw = new THREE.IcosahedronGeometry(0.5, detail);
  const geo = raw.index ? raw.toNonIndexed() : raw;
  if (geo !== raw) raw.dispose();

  const pos = geo.attributes.position;
  // Spatial key cache keeps coincident vertices welded -> 100% watertight rock facets
  const displaced = new Map<string, [number, number, number]>();
  const keyOf = (x: number, y: number, z: number) =>
    `${Math.round(x * 1e4)},${Math.round(y * 1e4)},${Math.round(z * 1e4)}`;

  let minY = Infinity;
  let maxY = -Infinity;

  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const k = keyOf(x, y, z);
    let out = displaced.get(k);
    if (!out) {
      const r = Math.max(0.001, Math.hypot(x, y, z));
      const nx = x / r;
      const ny = y / r;
      const nz = z / r;

      // Angular chiseled plane facets + asymmetric limestone fracture silhouette
      const facet1 = Math.sin(nx * 5.2 + ny * 3.8 + nz * 4.4 + seed * 1.7);
      const facet2 = Math.cos(nx * 8.4 - ny * 6.2 + nz * 7.1 - seed * 2.9);
      const radialScale = 0.86 + facet1 * 0.18 + facet2 * 0.11;

      let dx = x * radialScale * 1.12;
      let dy = y * radialScale * 0.82;
      let dz = z * radialScale * 0.96;

      // Flatten the bottom hemisphere cleanly so rubble sits firmly on the courtyard floor
      if (dy < -0.18) {
        dy = -0.18 + (dy + 0.18) * 0.15;
      }
      // Subtle angled fracture cut across one top shoulder for sharp angular silhouette
      if (dx + dy * 0.85 > 0.34) {
        const cut = (dx + dy * 0.85 - 0.34) * 0.52;
        dx -= cut * 0.6;
        dy -= cut * 0.5;
      }

      out = [dx, dy, dz];
      displaced.set(k, out);
    }
    pos.setXYZ(i, out[0], out[1], out[2]);
    if (out[1] < minY) minY = out[1];
    if (out[1] > maxY) maxY = out[1];
  }

  // Normalize height strictly to y in [0, 1] so sinking by -scaleY * (0.10..0.15) is exact!
  const heightSpan = Math.max(0.01, maxY - minY);
  const uvs = new Float32Array(pos.count * 2);
  const colors = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i += 1) {
    const vx = pos.getX(i);
    const vy = (pos.getY(i) - minY) / heightSpan;
    const vz = pos.getZ(i);
    pos.setY(i, vy);

    uvs[i * 2] = vx * 0.8 + 0.5;
    uvs[i * 2 + 1] = vz * 0.8 + vy * 0.4;

    // Bottom Fake AO darkening so embedded rubble seamlessly blends into sand & flagstones
    const gf = (1 - Math.min(1, vy)) * (1 - Math.min(1, vy));
    const shade = 1.0 - gf * 0.32;
    colors[i * 3] = shade * (1.0 - gf * 0.06);
    colors[i * 3 + 1] = shade * (1.0 - gf * 0.05);
    colors[i * 3 + 2] = shade * (1.0 - gf * 0.12);
  }

  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

// 3 distinct rubble scale-ratio archetypes (broken slab, blocky angular chunk, sharp gravel wedge)
const RUBBLE_ARCHETYPES: ReadonlyArray<readonly [number, number, number]> = [
  [1.42, 0.52, 1.04], // Flat broken limestone slab
  [1.06, 0.78, 0.94], // Chunky angular stone block
  [0.86, 0.60, 1.28], // Sharp fractured gravel wedge
];

const RUBBLE_TINT_PALETTE = [
  new THREE.Color('#ebe4d6'),
  new THREE.Color('#dfd5c3'),
  new THREE.Color('#d2c6b2'),
  new THREE.Color('#c7baa6'),
] as const;

function isClearForRubble(x: number, z: number, pad = 0.08): boolean {
  // Never intrude onto the central gold board frame
  if (Math.abs(x) < GOLD_BORDER_HALF_X + pad && Math.abs(z) < GOLD_BORDER_HALF_Z + pad) {
    return false;
  }
  // Keep central player-hand area cleanly uncluttered
  if (Math.abs(x) < 3.45 && z > 3.6) {
    return false;
  }
  // Stay clear of upright columns & corner brazier bases
  for (const r of TEMPLE_RUIN_PLACEMENTS) {
    if (Math.hypot(x - r.x, z - r.z) < r.radius + 0.16) return false;
  }
  for (const b of TEMPLE_BRAZIER_CORNERS) {
    if (Math.hypot(x - b.x, z - b.z) < 0.58) return false;
  }
  return true;
}

// ── Master Ruins Kit Assembly ─────────────────────────────────────────────────

/**
 * Builds the complete Procedural Temple Ruins Kit mounted at courtyard surface y = ARENA_SURFACE_Y - 0.01:
 * 1. Point 1 (`ruin_fallen_column_drum`): Bottom-left 16-flute fallen column drum + gold star band + sparse ivy
 * 2. Point 2 (`ruin_fallen_frieze_beam`): Bottom-right 3-medallion carved frieze beam + gold rings/stars + sparse ivy
 * 3. Point 3 (`ruin_cornice_fragment`): Low bottom-edge cornice fragment + 2 ashlar blocks (clean, no ivy)
 * 4. Shared `TempleRuinsRubbleInstanced`: Single InstancedMesh (38-50 angular stones, 10-15% embedded below y = 0)
 * 5. Shared `TempleRuinsSandDecals`: Single merged mesh of 3 warm sand (#cbbda4) grounding decals at y = 0.004
 * 6. Shared `TempleRuinsMossPatches`: Sparse olive crevice moss around Points 1 & 2 only (clean Point 3)
 */
export function createTempleRuinsKit(options: TempleRuinsKitOptions = {}): THREE.Group {
  const seed = options.seed ?? 409;
  const highFx = options.highFx ?? true;
  const tracker = options.tracker;
  const materials = options.materials ?? createTemplePillarMaterials(highFx, tracker);
  const ivyMaterials = options.ivyMaterials ?? createIvyMaterials(tracker);
  const rand = mulberry32(Math.floor(Math.abs(seed) * 1000) + 9217);

  const root = new THREE.Group();
  root.name = 'TempleRuinsKit';
  // Local y = 0 matches TempleCourtyardFloor surface (ARENA_SURFACE_Y - 0.01)
  root.position.set(0, ARENA_SURFACE_Y - 0.01, 0);

  // ── 1. Mount the 3 Modular Hero Ruin Pieces ──
  for (const spec of TEMPLE_RUINS_KIT_PLACEMENTS) {
    let piece: THREE.Group;
    if (spec.kind === 'fallen_column_drum') {
      piece = createFallenColumnDrum({
        seed: seed + 14.7,
        highFx,
        includeIvy: true,
        materials,
        ivyMaterials,
        tracker,
        name: spec.name,
      });
    } else if (spec.kind === 'fallen_frieze_beam') {
      piece = createFallenFriezeBeam({
        seed: seed + 29.3,
        highFx,
        includeIvy: true,
        materials,
        ivyMaterials,
        tracker,
        name: spec.name,
      });
    } else {
      piece = createCorniceFragment({
        seed: seed + 47.1,
        highFx,
        includeIvy: false,
        materials,
        tracker,
        name: spec.name,
      });
    }
    piece.position.set(spec.x, 0, spec.z);
    piece.rotation.y = spec.rotY;
    root.add(piece);
  }

  // ── 2. Dust / Sand Grounding Decals (3 decals merged into 1 single Mesh at y = 0.004) ──
  const sandDecalMat = createSandDustDecalMaterial(highFx, tracker);
  const decalGeos: THREE.BufferGeometry[] = [];
  for (const spec of TEMPLE_RUINS_KIT_PLACEMENTS) {
    const plane = new THREE.PlaneGeometry(spec.decalScaleX, spec.decalScaleZ, 1, 1);
    plane.rotateX(-Math.PI * 0.5);
    plane.rotateY(spec.rotY);
    plane.translate(spec.x, 0.004, spec.z);
    const nonIdx = plane.index ? plane.toNonIndexed() : plane;
    if (nonIdx !== plane) plane.dispose();
    decalGeos.push(nonIdx);
  }
  const mergedDecals = mergeGeometries(decalGeos, false);
  decalGeos.forEach((g) => g.dispose());
  if (mergedDecals) {
    if (tracker) tracker.geo(mergedDecals);
    const decalMesh = new THREE.Mesh(mergedDecals, sandDecalMat);
    decalMesh.name = 'TempleRuinsSandDecals';
    decalMesh.castShadow = false;
    decalMesh.receiveShadow = true;
    decalMesh.renderOrder = 1;
    root.add(decalMesh);
  }

  // ── 3. Angular Rubble (1 single InstancedMesh spanning all 3 clusters: 38-50 stones, 10-15% embedded) ──
  const rubbleGeo = createAngularRubbleGeometry(seed + 83, highFx ? 1 : 0);
  if (tracker) tracker.geo(rubbleGeo);

  // Per-cluster allocation: inner medium stones hugging main ruin -> outer gravel chips tapering away
  const clusterQuotas = highFx
    ? [
        { inner: 7, outer: 11 }, // Point 1: 18 pieces
        { inner: 7, outer: 11 }, // Point 2: 18 pieces
        { inner: 5, outer: 7 },  // Point 3: 12 pieces -> Total 48 (within 35-55)
      ]
    : [
        { inner: 5, outer: 9 },  // Point 1: 14 pieces
        { inner: 5, outer: 9 },  // Point 2: 14 pieces
        { inner: 4, outer: 6 },  // Point 3: 10 pieces -> Total 38 (within 35-55)
      ];

  interface RubbleSample {
    x: number;
    y: number;
    z: number;
    rx: number;
    ry: number;
    rz: number;
    sx: number;
    sy: number;
    sz: number;
    color: THREE.Color;
  }
  const rubbleSamples: RubbleSample[] = [];

  for (let cIdx = 0; cIdx < TEMPLE_RUINS_KIT_PLACEMENTS.length; cIdx += 1) {
    const spec = TEMPLE_RUINS_KIT_PLACEMENTS[cIdx];
    const quota = clusterQuotas[cIdx];
    const isLowEdge = spec.kind === 'cornice_fragment';

    const spawnRing = (count: number, minR: number, maxR: number, minScale: number, maxScale: number) => {
      let placed = 0;
      let guard = 0;
      while (placed < count && guard < count * 24) {
        guard += 1;
        const baseAngle =
          guard <= count ? (placed / count) * Math.PI * 2 : rand() * Math.PI * 2;
        const angle = baseAngle + (rand() - 0.5) * 0.75;
        const dist = minR + rand() * (maxR - minR);
        // Slightly elliptical scatter aligned with the ruin's primary axis
        const localX = Math.cos(angle) * dist * 1.15;
        const localZ = Math.sin(angle) * dist * 0.85;
        const cosR = Math.cos(spec.rotY);
        const sinR = Math.sin(spec.rotY);
        const wx = spec.x + localX * cosR + localZ * sinR;
        const wz = spec.z - localX * sinR + localZ * cosR;

        if (!isClearForRubble(wx, wz, minScale * 0.5)) continue;

        const archetype = RUBBLE_ARCHETYPES[(placed + cIdx) % RUBBLE_ARCHETYPES.length];
        const baseScale = minScale + rand() * (maxScale - minScale);
        const sx = baseScale * archetype[0] * (0.86 + rand() * 0.28);
        const sy = Math.min(isLowEdge ? 0.14 : 0.22, baseScale * archetype[1] * (0.84 + rand() * 0.30));
        const sz = baseScale * archetype[2] * (0.86 + rand() * 0.28);

        // Sink base strictly 10-15% below y = 0 so zero stones ever appear floating!
        const sinkFrac = 0.10 + rand() * 0.05;
        const wy = -sy * sinkFrac;

        rubbleSamples.push({
          x: wx,
          y: wy,
          z: wz,
          rx: (rand() - 0.5) * 0.14,
          ry: rand() * Math.PI * 2,
          rz: (rand() - 0.5) * 0.14,
          sx,
          sy,
          sz,
          color: RUBBLE_TINT_PALETTE[Math.floor(rand() * RUBBLE_TINT_PALETTE.length)],
        });
        placed += 1;
      }
    };

    // Inner ring: larger/medium broken stone chunks hugging closely around the ruin perimeter
    spawnRing(
      quota.inner,
      spec.footprintRadius * 0.58,
      spec.footprintRadius * 1.05,
      isLowEdge ? 0.12 : 0.14,
      isLowEdge ? 0.19 : 0.24,
    );
    // Outer ring: smaller angular rubble & fine gravel tapering naturally outward
    spawnRing(
      quota.outer,
      spec.footprintRadius * 0.92,
      spec.footprintRadius * 1.58,
      0.045,
      0.115,
    );
  }

  const rubbleMesh = new THREE.InstancedMesh(
    rubbleGeo,
    materials.limestone,
    Math.max(1, rubbleSamples.length),
  );
  rubbleMesh.name = 'TempleRuinsRubbleInstanced';
  rubbleMesh.castShadow = false;
  rubbleMesh.receiveShadow = true;

  const dummy = new THREE.Object3D();
  for (let i = 0; i < rubbleSamples.length; i += 1) {
    const s = rubbleSamples[i];
    dummy.position.set(s.x, s.y, s.z);
    dummy.rotation.set(s.rx, s.ry, s.rz);
    dummy.scale.set(s.sx, s.sy, s.sz);
    dummy.updateMatrix();
    rubbleMesh.setMatrixAt(i, dummy.matrix);
    rubbleMesh.setColorAt(i, s.color);
  }
  rubbleMesh.count = rubbleSamples.length;
  rubbleMesh.instanceMatrix.needsUpdate = true;
  if (rubbleMesh.instanceColor) rubbleMesh.instanceColor.needsUpdate = true;
  root.add(rubbleMesh);

  // ── 4. Sparse Flat Olive Crevice Moss Patches (Points 1 & 2 ONLY; Point 3 stays clean) ──
  const mossMat = createCreviceMossMaterial(tracker);
  const mossGeo = new THREE.PlaneGeometry(0.32, 0.24, 1, 1);
  mossGeo.rotateX(-Math.PI * 0.5);
  if (tracker) tracker.geo(mossGeo);

  const mossClusters = TEMPLE_RUINS_KIT_PLACEMENTS.filter((p) => p.kind !== 'cornice_fragment');
  const mossSpots: Array<{ x: number; z: number; rotY: number; scale: number }> = [];
  const patchesPerCluster = highFx ? 5 : 3;

  for (const spec of mossClusters) {
    for (let i = 0; i < patchesPerCluster; i += 1) {
      const a = (i / patchesPerCluster) * Math.PI * 2 + rand() * 0.55;
      const dist = spec.footprintRadius * (0.45 + rand() * 0.48);
      const mx = spec.x + Math.cos(a) * dist;
      const mz = spec.z + Math.sin(a) * dist * 0.85;
      if (!isClearForRubble(mx, mz, 0.14)) continue;
      mossSpots.push({
        x: mx,
        z: mz,
        rotY: rand() * Math.PI * 2,
        scale: 0.58 + rand() * 0.52,
      });
    }
  }

  if (mossSpots.length > 0) {
    const mossMesh = new THREE.InstancedMesh(mossGeo, mossMat, mossSpots.length);
    mossMesh.name = 'TempleRuinsMossPatches';
    mossMesh.castShadow = false;
    mossMesh.receiveShadow = true;
    mossMesh.renderOrder = 2;

    for (let i = 0; i < mossSpots.length; i += 1) {
      const mp = mossSpots[i];
      dummy.position.set(mp.x, 0.006, mp.z);
      dummy.rotation.set(0, mp.rotY, 0);
      dummy.scale.setScalar(mp.scale);
      dummy.updateMatrix();
      mossMesh.setMatrixAt(i, dummy.matrix);
    }
    mossMesh.instanceMatrix.needsUpdate = true;
    root.add(mossMesh);
  }

  return root;
}
