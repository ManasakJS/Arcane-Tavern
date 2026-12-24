import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ARENA_HALF_DEPTH, ARENA_HALF_WIDTH, ARENA_SURFACE_Y } from '../arenaSlotCoords';
import {
  createTemplePillarMaterials,
  type TemplePillarMaterials,
} from './TemplePillar';
import {
  buildIvyVines,
  createIvyMaterials,
  type IvyMaterials,
  type IvyVineSpec,
} from './IvyVineBuilder';
import { createAngularRubbleGeometry } from './TempleRuinsKit';
import { mulberry32, type TempleResourceTracker } from './types';

export type TerraceBorderSide = 'left' | 'right' | 'rear';

export interface TempleTerraceBorderOptions {
  /** Deterministic seed controlling chipped corners, ashlar variation, rubble, and moss (default 512). */
  chippedCornerSeed?: number;
  /** Higher detail & extra rubble/moss density when true (default true). */
  highFx?: boolean;
  /** Shared Weathered Limestone & Antique Gold materials from TemplePillar.ts. */
  materials?: TemplePillarMaterials;
  /** Shared 3D ivy materials from IvyVineBuilder.ts. */
  ivyMaterials?: IvyMaterials;
  /** Optional resource tracker for unified arena disposal. */
  tracker?: TempleResourceTracker;
}

export interface TerracePolylinePoint {
  x: number;
  z: number;
}

// Strict 90-degree orthogonal perimeter strictly parallel to the central board & flagstone grid:
// - Flank centerline sits at x = +-7.58 (strictly outside archways +-6.92/7.32, balustrades +-6.28,
//   front columns +-6.82/7.40 & foreground ruins, with ZERO outward flare or diagonal bend).
// - Joins at exact 90-degree corners with the straight rear terrace edge (z = -4.12) aligned behind
//   the rear balustrades (z = -3.96) and terminates naturally beside the front broken columns (z = 4.18).
export const TERRACE_FLANK_X = 7.58;
export const TERRACE_REAR_Z = -4.12;
export const TERRACE_FRONT_END_Z = 4.18;

export const LEFT_TERRACE_CONTOUR: ReadonlyArray<TerracePolylinePoint> = [
  { x: -TERRACE_FLANK_X, z: TERRACE_REAR_Z },
  { x: -TERRACE_FLANK_X, z: -2.05 },
  { x: -TERRACE_FLANK_X, z: 0.0 },
  { x: -TERRACE_FLANK_X, z: 2.05 },
  { x: -TERRACE_FLANK_X, z: TERRACE_FRONT_END_Z },
];

export const RIGHT_TERRACE_CONTOUR: ReadonlyArray<TerracePolylinePoint> = [
  { x: TERRACE_FLANK_X, z: TERRACE_REAR_Z },
  { x: TERRACE_FLANK_X, z: -2.05 },
  { x: TERRACE_FLANK_X, z: 0.0 },
  { x: TERRACE_FLANK_X, z: 2.05 },
  { x: TERRACE_FLANK_X, z: TERRACE_FRONT_END_Z },
];

export const REAR_TERRACE_CONTOUR: ReadonlyArray<TerracePolylinePoint> = [
  { x: -TERRACE_FLANK_X, z: TERRACE_REAR_Z },
  { x: -3.79, z: TERRACE_REAR_Z },
  { x: 0.0, z: TERRACE_REAR_Z },
  { x: 3.79, z: TERRACE_REAR_Z },
  { x: TERRACE_FLANK_X, z: TERRACE_REAR_Z },
];

// Low Stepped Curb vertical profile (~36% of prior wall height -> subtle classical curb, never a tall wall):
// Retaining base anchors down below y = 0 while only a refined 2-step curb + dentils + gold band + coping rises above floor.
const CURB_SUNKEN_BASE = -0.32;
const PLINTH_TIER1_TOP = 0.056;
const ASHLAR_CURB_TOP = 0.118;
const DENTIL_BOTTOM = 0.118;
const DENTIL_TOP = 0.142;
const GOLD_FRIEZE_BOTTOM = 0.142;
const GOLD_FRIEZE_TOP = 0.178;
const COPING_BOTTOM = 0.178;
const COPING_TOP = 0.236;
const CURB_DEPTH = 0.50;
const FRONT_PIER_TOP = 0.305;

// ── Procedural Textures (Celestial Gold Frieze Bump, Warm Sand Seam, Crevice Moss) ──

function canUseCanvas2D(): boolean {
  if (typeof document === 'undefined') return false;
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) return false;
  return true;
}

/**
 * Synthesizes a seamless 512x64 bumpMap depicting embossed Antique Gold celestial sun/star
 * motifs alternating with 4-point diamond stars and upper/lower molded border rails.
 */
export function createCelestialGoldFriezeBumpMap(width = 512, height = 64): THREE.Texture {
  if (!canUseCanvas2D()) {
    const tex = new THREE.DataTexture(new Uint8Array([140, 140, 140, 255]), 1, 1, THREE.RGBAFormat);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.colorSpace = THREE.NoColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const tex = new THREE.DataTexture(new Uint8Array([140, 140, 140, 255]), 1, 1, THREE.RGBAFormat);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.colorSpace = THREE.NoColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  ctx.fillStyle = '#5c5c5c';
  ctx.fillRect(0, 0, width, height);

  const rand = mulberry32(4711);
  for (let i = 0; i < 650; i += 1) {
    const gx = rand() * width;
    const gy = rand() * height;
    const v = 78 + Math.floor(rand() * 32);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(gx, gy, 2, 2);
  }

  ctx.fillStyle = '#e8e8e8';
  ctx.fillRect(0, 0, width, Math.round(height * 0.14));
  ctx.fillRect(0, Math.round(height * 0.86), width, Math.round(height * 0.14));

  ctx.fillStyle = '#282828';
  ctx.fillRect(0, Math.round(height * 0.14), width, Math.max(2, Math.round(height * 0.05)));
  ctx.fillRect(0, Math.round(height * 0.81), width, Math.max(2, Math.round(height * 0.05)));

  const drawStar = (cx: number, cy: number, outerR: number, innerR: number, points: number) => {
    ctx.beginPath();
    for (let i = 0; i < points * 2; i += 1) {
      const a = (i / (points * 2)) * Math.PI * 2 - Math.PI * 0.5;
      const r = i % 2 === 0 ? outerR : innerR;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  };

  const cells = 8;
  const cellW = width / cells;
  const cy = height * 0.5;
  for (let c = 0; c < cells; c += 1) {
    const cx = (c + 0.5) * cellW;
    ctx.fillStyle = '#3a3a3a';
    ctx.beginPath();
    ctx.arc(cx, cy, height * 0.27, 0, Math.PI * 2);
    ctx.fill();

    if (c % 2 === 0) {
      ctx.fillStyle = '#e2e2e2';
      drawStar(cx, cy, height * 0.25, height * 0.085, 8);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx, cy, height * 0.075, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#dcdcdc';
      drawStar(cx, cy, height * 0.20, height * 0.065, 4);
      ctx.fillStyle = '#cccccc';
      ctx.beginPath();
      ctx.arc(cx - cellW * 0.28, cy, height * 0.045, 0, Math.PI * 2);
      ctx.arc(cx + cellW * 0.28, cy, height * 0.045, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Derives the Antique Gold celestial frieze material sharing exact PBR parameters
 * (#b89242, metalness 0.85, roughness 0.35, envMapIntensity 1.35) + bumpMap star-sun relief.
 */
export function createTerraceGoldFriezeMaterial(
  baseAntiqueGold: THREE.MeshStandardMaterial,
  highFx = true,
  tracker?: TempleResourceTracker,
): THREE.MeshStandardMaterial {
  const bumpMap = createCelestialGoldFriezeBumpMap(highFx ? 512 : 256, highFx ? 64 : 32);
  const mat = baseAntiqueGold.clone();
  mat.color.set('#b89242');
  mat.metalness = 0.85;
  mat.roughness = 0.35;
  mat.envMapIntensity = 1.35;
  mat.bumpMap = bumpMap;
  mat.bumpScale = 0.028;

  if (tracker) {
    tracker.tex(bumpMap);
    tracker.mat(mat);
  }
  return mat;
}

function createWarmSandSeamMaterial(highFx = true, tracker?: TempleResourceTracker): THREE.MeshStandardMaterial {
  let tex: THREE.Texture;
  if (!canUseCanvas2D()) {
    tex = new THREE.DataTexture(new Uint8Array([206, 193, 168, 165]), 1, 1, THREE.RGBAFormat);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
  } else {
    const w = highFx ? 256 : 128;
    const h = 64;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const img = ctx.createImageData(w, h);
      const d = img.data;
      const rand = mulberry32(6823);
      for (let y = 0; y < h; y += 1) {
        const v = y / (h - 1);
        const edgeFade = Math.max(0, 1 - v);
        for (let x = 0; x < w; x += 1) {
          const u = x / w;
          const idx = (y * w + x) * 4;
          const wave = 0.5 + 0.5 * Math.sin(u * Math.PI * 6 + Math.cos(u * Math.PI * 14) * 0.6);
          const grit = (rand() - 0.5) * 12;
          const alpha = Math.pow(edgeFade, 1.5) * (0.36 + wave * 0.28);
          d[idx] = Math.max(0, Math.min(255, Math.round(206 + grit)));
          d[idx + 1] = Math.max(0, Math.min(255, Math.round(193 + grit * 0.94)));
          d[idx + 2] = Math.max(0, Math.min(255, Math.round(168 + grit * 0.88)));
          d[idx + 3] = Math.max(0, Math.min(255, Math.round(alpha * 255)));
        }
      }
      ctx.putImageData(img, 0, 0);
      tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
    } else {
      tex = new THREE.DataTexture(new Uint8Array([206, 193, 168, 165]), 1, 1, THREE.RGBAFormat);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
    }
  }

  const mat = new THREE.MeshStandardMaterial({
    color: '#cbbda4',
    map: tex,
    transparent: true,
    opacity: 0.86,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0.30,
  });
  if (tracker) {
    tracker.tex(tex);
    tracker.mat(mat);
  }
  return mat;
}

function createTerraceMossMaterial(tracker?: TempleResourceTracker): THREE.MeshStandardMaterial {
  let tex: THREE.Texture;
  if (!canUseCanvas2D()) {
    tex = new THREE.DataTexture(new Uint8Array([84, 106, 58, 255]), 1, 1, THREE.RGBAFormat);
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
      const rand = mulberry32(3197);
      for (let i = 0; i < 16; i += 1) {
        const a = rand() * Math.PI * 2;
        const r = rand() * 32;
        const mx = 64 + Math.cos(a) * r;
        const my = 64 + Math.sin(a) * r * 0.72;
        ctx.fillStyle = i % 3 === 0 ? '#4a5f32' : i % 3 === 1 ? '#556c3a' : '#617944';
        ctx.beginPath();
        ctx.ellipse(mx, my, 10 + rand() * 14, 7 + rand() * 10, rand() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
      tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
    } else {
      tex = new THREE.DataTexture(new Uint8Array([84, 106, 58, 255]), 1, 1, THREE.RGBAFormat);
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

// ── Geometry & Soft Fake AO Helpers ───────────────────────────────────────────

function createRoundedRectShape(width: number, height: number, cornerRadius: number): THREE.Shape {
  const hw = width * 0.5;
  const hh = height * 0.5;
  const r = Math.min(cornerRadius, hw * 0.42, hh * 0.42);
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

function createBeveledStoneBlock(
  lengthX: number,
  heightY: number,
  depthZ: number,
  cx: number,
  cy: number,
  cz: number,
  bevel = 0.010,
): THREE.BufferGeometry {
  const b = Math.min(bevel, lengthX * 0.22, heightY * 0.22, depthZ * 0.22);
  const innerW = Math.max(0.014, lengthX - b * 2);
  const innerH = Math.max(0.014, heightY - b * 2);
  const coreD = Math.max(0.014, depthZ - b * 2);
  const shape = createRoundedRectShape(innerW, innerH, Math.min(innerW, innerH) * 0.09);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: coreD,
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 1,
    curveSegments: 2,
  });
  geo.translate(cx, cy, cz - coreD * 0.5);

  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i += 1) {
    uv.setXY(i, uv.getX(i) * 0.72, uv.getY(i) * 0.72);
  }
  return geo;
}

function createBeveledHorizontalSlab(
  widthX: number,
  depthZ: number,
  thicknessY: number,
  cx: number,
  bottomY: number,
  cz: number,
  bevelSize = 0.012,
  bevelThickness = 0.009,
): THREE.BufferGeometry {
  const bS = Math.min(bevelSize, widthX * 0.22, depthZ * 0.22);
  const bT = Math.min(bevelThickness, thicknessY * 0.35);
  const innerW = Math.max(0.02, widthX - bS * 2);
  const innerD = Math.max(0.02, depthZ - bS * 2);
  const coreH = Math.max(0.01, thicknessY - bT * 2);
  const shape = createRoundedRectShape(innerW, innerD, Math.min(innerW, innerD) * 0.14);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: coreH,
    bevelEnabled: true,
    bevelThickness: bT,
    bevelSize: bS,
    bevelSegments: 1,
    curveSegments: 3,
  });
  geo.rotateX(-Math.PI * 0.5);
  geo.translate(cx, bottomY + bT, cz);

  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i += 1) {
    uv.setXY(i, uv.getX(i) * 0.72, uv.getY(i) * 0.72);
  }
  return geo;
}

function createPierGoldCollar(
  outerW: number,
  outerD: number,
  bandThickness: number,
  bandHeight: number,
  cx: number,
  bottomY: number,
  cz: number,
): THREE.BufferGeometry {
  const shape = createRoundedRectShape(outerW, outerD, Math.min(outerW, outerD) * 0.12);
  const innerW = Math.max(0.03, outerW - bandThickness * 2);
  const innerD = Math.max(0.03, outerD - bandThickness * 2);
  const hole = createRoundedRectShape(innerW, innerD, Math.min(innerW, innerD) * 0.09);
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: bandHeight,
    bevelEnabled: true,
    bevelThickness: Math.min(bandHeight * 0.22, 0.006),
    bevelSize: Math.min(bandThickness * 0.35, 0.006),
    bevelSegments: 1,
    curveSegments: 3,
  });
  geo.rotateX(-Math.PI * 0.5);
  geo.translate(cx, bottomY, cz);
  return geo;
}

function applyCopingCornerChip(
  geo: THREE.BufferGeometry,
  cornerX: number,
  cornerY: number,
  cornerZ: number,
  seed: number,
  radius = 0.22,
  strength = 0.075,
): void {
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const dist = Math.hypot(x - cornerX, y - cornerY, z - cornerZ);
    if (dist < radius) {
      const w = 1 - dist / radius;
      const crag = 0.72 + 0.28 * Math.sin(x * 34 + y * 29 + z * 27 + seed * 3.7);
      const amt = w * w * strength * crag;
      x -= Math.sign(cornerX || 1) * amt * 0.45;
      y -= amt * 0.68;
      z -= Math.sign(cornerZ || 1) * amt * 0.72;
      pos.setXYZ(i, x, y, z);
    }
  }
  geo.computeVertexNormals();
}

interface TerraceAoContext {
  seed: number;
  aoBias?: number;
  isRearDrop?: boolean;
}

/**
 * Normalizes geometry and bakes restrained, soft Fake AO so the outer curb blends harmoniously
 * with the courtyard flagstones without high-contrast distraction from the archways or center board.
 */
function normalizeForMerge(
  source: THREE.BufferGeometry,
  aoCtx: TerraceAoContext | null,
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
      uvs[i * 2] = pos.getX(i) * 0.55;
      uvs[i * 2 + 1] = pos.getY(i) * 0.55;
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }

  for (const attr of Object.keys(geo.attributes)) {
    if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') {
      geo.deleteAttribute(attr);
    }
  }

  if (aoCtx) {
    const { seed, aoBias = 1.0, isRearDrop = false } = aoCtx;
    const colors = new Float32Array(pos.count * 3);

    for (let i = 0; i < pos.count; i += 1) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const ny = norm ? norm.getY(i) : 0;

      let shade = 1.0;
      let mossTint = 0;

      if (isRearDrop) {
        const depthNorm = Math.max(0, Math.min(1, -vy / 0.55));
        shade = 1.0 - depthNorm * 0.24;
        mossTint = depthNorm * 0.07;
      } else {
        // Gentle contact Fake AO near courtyard surface y = 0 (kept softer to reduce outer contrast)
        const wave = 0.88 + 0.24 * Math.sin(vx * 2.4 + vz * 2.1 + seed * 1.9);
        const h = Math.max(0, Math.min(1, vy / (0.16 * wave)));
        const groundFactor = (1 - h) * (1 - h);
        shade = 1.0 - groundFactor * 0.22;
        mossTint = groundFactor * 0.08;

        // Subtle under-coping lip shadow (y around 0.11 .. 0.18)
        if (vy > 0.105 && vy < 0.182) {
          const bandDist = Math.abs(vy - 0.155) / 0.055;
          const underCoping = Math.max(0, 1 - bandDist);
          shade *= 1.0 - underCoping * 0.12;
        }
      }

      if (ny < -0.15) {
        shade *= 0.90;
      }

      const r = shade * (1.0 - mossTint * 0.45) * aoBias;
      const g = shade * (1.0 - mossTint * 0.18) * aoBias;
      const b = shade * (1.0 - mossTint * 0.72) * aoBias;

      // Soft luminance floor (~0.56) prevents overly dark outer silhouettes competing with focal architecture
      colors[i * 3] = Math.max(0.56, Math.min(1, r));
      colors[i * 3 + 1] = Math.max(0.57, Math.min(1, g));
      colors[i * 3 + 2] = Math.max(0.53, Math.min(1, b));
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }

  return geo;
}

// ── Segment Frame Helper ──────────────────────────────────────────────────────

interface SegmentFrame {
  midX: number;
  midZ: number;
  length: number;
  tangentX: number;
  tangentZ: number;
  inwardX: number;
  inwardZ: number;
  matrix: THREE.Matrix4;
}

function buildSegmentFrame(p0: TerracePolylinePoint, p1: TerracePolylinePoint): SegmentFrame {
  const dx = p1.x - p0.x;
  const dz = p1.z - p0.z;
  const length = Math.max(0.05, Math.hypot(dx, dz));
  let tx = dx / length;
  let tz = dz / length;

  let nx = -tz;
  let nz = tx;
  const midX = (p0.x + p1.x) * 0.5;
  const midZ = (p0.z + p1.z) * 0.5;
  if (nx * -midX + nz * -midZ < 0) {
    nx = -nx;
    nz = -nz;
    tx = -tx;
    tz = -tz;
  }

  const m = new THREE.Matrix4().makeBasis(
    new THREE.Vector3(tx, 0, tz),
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(nx, 0, nz),
  );
  m.setPosition(midX, 0, midZ);

  return {
    midX,
    midZ,
    length,
    tangentX: tx,
    tangentZ: tz,
    inwardX: nx,
    inwardZ: nz,
    matrix: m,
  };
}

interface DentilInstanceData {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  scale: THREE.Vector3;
}

interface ChippedCornerAnchor {
  x: number;
  z: number;
  inwardX: number;
  inwardZ: number;
}

interface MossAnchor {
  x: number;
  z: number;
  rotY: number;
  scale: number;
}

// ── Flank Low Stepped Curb Builder (Strict 90° Parallel to Z-Axis + Front End Pier) ──

function buildFlankTerraceSide(
  side: 'left' | 'right',
  contour: ReadonlyArray<TerracePolylinePoint>,
  chippedCornerSeed: number,
  highFx: boolean,
  materials: TemplePillarMaterials,
  goldFriezeMat: THREE.MeshStandardMaterial,
  ivyMaterials: IvyMaterials,
  dentilCollector: DentilInstanceData[],
  sandDecalCollector: THREE.BufferGeometry[],
  chippedAnchors: ChippedCornerAnchor[],
  mossAnchors: MossAnchor[],
  tracker?: TempleResourceTracker,
): THREE.Group {
  const sideSign = side === 'left' ? -1 : 1;
  const inwardX = -sideSign;
  const sideSeed = chippedCornerSeed + (side === 'left' ? 11.3 : 47.9);
  const rand = mulberry32(Math.floor(Math.abs(sideSeed) * 1000) + 5101);

  const stoneEntries: Array<{ geo: THREE.BufferGeometry; ctx: TerraceAoContext }> = [];
  const goldParts: THREE.BufferGeometry[] = [];

  const segCount = contour.length - 1;
  const chipSegA = side === 'left' ? 1 : 0;
  const chipSegB = Math.min(segCount - 1, chipSegA + 2);

  // Asymmetric single-strand ivy target segments (left: mid-rear, right: mid-front)
  const ivyTargetSeg = side === 'left' ? 1 : 2;
  let ivyFrame: SegmentFrame | null = null;

  for (let sIdx = 0; sIdx < segCount; sIdx += 1) {
    const frame = buildSegmentFrame(contour[sIdx], contour[sIdx + 1]);
    if (sIdx === ivyTargetSeg) {
      ivyFrame = frame;
    }

    const segLen = frame.length + 0.04;
    const segQuat = new THREE.Quaternion().setFromRotationMatrix(frame.matrix);

    // 1. Sunken Retaining Core anchoring deep below y = 0 up to the coping soffit
    const core = createBeveledStoneBlock(
      segLen,
      COPING_BOTTOM - CURB_SUNKEN_BASE,
      CURB_DEPTH - 0.06,
      0,
      (COPING_BOTTOM + CURB_SUNKEN_BASE) * 0.5,
      -CURB_DEPTH * 0.5 - 0.01,
      0.008,
    );
    core.applyMatrix4(frame.matrix);
    stoneEntries.push({ geo: core, ctx: { seed: sideSeed + sIdx, aoBias: 0.88 } });

    // 2. Low Rounded Stepped Plinth Base resting flush on courtyard y = 0
    const plinthDivs = Math.max(2, Math.round(frame.length / 0.72));
    const plinthStepW = segLen / plinthDivs;
    for (let i = 0; i < plinthDivs; i += 1) {
      const bx = -segLen * 0.5 + (i + 0.5) * plinthStepW;
      const t1 = createBeveledStoneBlock(
        plinthStepW - 0.014,
        PLINTH_TIER1_TOP + 0.025,
        0.16,
        bx,
        (PLINTH_TIER1_TOP - 0.025) * 0.5,
        0.032,
        0.011,
      );
      t1.applyMatrix4(frame.matrix);
      stoneEntries.push({ geo: t1, ctx: { seed: sideSeed + sIdx * 7 + i, aoBias: 0.96 } });
    }

    // 3. Low Staggered Running-Bond Ashlar Curb Face (1 crisp low course with +-0.012 depth relief)
    const cols = Math.max(3, Math.round(frame.length / (highFx ? 0.46 : 0.62)));
    const colW = segLen / cols;
    const ashlarH = ASHLAR_CURB_TOP - PLINTH_TIER1_TOP;
    const ashlarY = (PLINTH_TIER1_TOP + ASHLAR_CURB_TOP) * 0.5;
    for (let k = 0; k < cols; k += 1) {
      const rawX = -segLen * 0.5 + (k + 0.5) * colW;
      const depthJitter = (rand() - 0.5) * 0.024;
      const ashlar = createBeveledStoneBlock(
        colW - 0.014,
        ashlarH - 0.006,
        0.10,
        rawX,
        ashlarY,
        -0.028 + depthJitter,
        0.009,
      );
      ashlar.applyMatrix4(frame.matrix);
      stoneEntries.push({
        geo: ashlar,
        ctx: {
          seed: sideSeed + sIdx * 19 + k,
          aoBias: 0.95 + (rand() - 0.5) * 0.06,
        },
      });
    }

    // 4. Compact Dentil Course (collected into 1 shared InstancedMesh right below the gold band)
    const dentilSpacing = highFx ? 0.145 : 0.195;
    const dentilCount = Math.max(3, Math.floor(frame.length / dentilSpacing));
    const dentilY = (DENTIL_BOTTOM + DENTIL_TOP) * 0.5;
    const tmpLocal = new THREE.Vector3();
    for (let d = 0; d < dentilCount; d += 1) {
      const dx = ((d + 0.5) / dentilCount - 0.5) * (frame.length - 0.06);
      tmpLocal.set(dx, dentilY, 0.026).applyMatrix4(frame.matrix);
      dentilCollector.push({
        position: tmpLocal.clone(),
        quaternion: segQuat.clone(),
        scale: new THREE.Vector3(1, 1, 1),
      });
    }

    // 5. Slim Antique Gold Celestial Frieze Strip (bump-mapped repeating stars/suns, 1 merged Gold Mesh)
    const friezeH = GOLD_FRIEZE_TOP - GOLD_FRIEZE_BOTTOM;
    const friezeGeo = new THREE.BoxGeometry(segLen, friezeH, 0.056);
    const uvAttr = friezeGeo.attributes.uv;
    const repeatU = Math.max(1, segLen * 1.15);
    for (let u = 0; u < uvAttr.count; u += 1) {
      uvAttr.setX(u, uvAttr.getX(u) * repeatU);
    }
    friezeGeo.translate(0, (GOLD_FRIEZE_BOTTOM + GOLD_FRIEZE_TOP) * 0.5, 0.016);
    friezeGeo.applyMatrix4(frame.matrix);
    goldParts.push(friezeGeo);

    // 6. Overhanging Beveled Coping Slabs (segmented with thin seams + chipped corners via chippedCornerSeed)
    const copingDivs = Math.max(2, Math.round(frame.length / 0.68));
    const copingW = segLen / copingDivs;
    const copingH = COPING_TOP - COPING_BOTTOM;
    const copingY = (COPING_BOTTOM + COPING_TOP) * 0.5;
    const copingDepth = CURB_DEPTH + 0.07;
    const copingZ = -CURB_DEPTH * 0.5 + 0.045;

    for (let i = 0; i < copingDivs; i += 1) {
      const cx = -segLen * 0.5 + (i + 0.5) * copingW;
      const slab = createBeveledStoneBlock(
        copingW - 0.015,
        copingH,
        copingDepth,
        cx,
        copingY,
        copingZ,
        0.012,
      );

      const isChippedSlab =
        (sIdx === chipSegA && i === 0) || (sIdx === chipSegB && i === copingDivs - 1);
      if (isChippedSlab) {
        const cornerLocalX = cx + (i === 0 ? -copingW * 0.42 : copingW * 0.42);
        const cornerLocalZ = copingZ + copingDepth * 0.46;
        applyCopingCornerChip(slab, cornerLocalX, COPING_TOP - 0.01, cornerLocalZ, sideSeed + sIdx * 13);

        const worldAnchor = new THREE.Vector3(cornerLocalX, 0, 0.19).applyMatrix4(frame.matrix);
        chippedAnchors.push({
          x: worldAnchor.x,
          z: worldAnchor.z,
          inwardX: frame.inwardX,
          inwardZ: frame.inwardZ,
        });
      }

      slab.applyMatrix4(frame.matrix);
      stoneEntries.push({ geo: slab, ctx: { seed: sideSeed + sIdx * 23 + i, aoBias: 0.99 } });
    }

    // 7. Subtle Warm Sand Seam Strip hugging the stepped plinth base (y = 0.004)
    const sandStrip = new THREE.PlaneGeometry(segLen, 0.28, 1, 1);
    sandStrip.rotateX(-Math.PI * 0.5);
    sandStrip.translate(0, 0.004, 0.22);
    sandStrip.applyMatrix4(frame.matrix);
    const sandNonIdx = sandStrip.index ? sandStrip.toNonIndexed() : sandStrip;
    if (sandNonIdx !== sandStrip) sandStrip.dispose();
    sandDecalCollector.push(sandNonIdx);

    // 8. Sparse olive base crevice moss anchor
    if (sIdx % 2 === (side === 'left' ? 0 : 1)) {
      const mPos = new THREE.Vector3((rand() - 0.5) * frame.length * 0.45, 0, 0.16).applyMatrix4(
        frame.matrix,
      );
      mossAnchors.push({
        x: mPos.x,
        z: mPos.z,
        rotY: rand() * Math.PI * 2,
        scale: 0.55 + rand() * 0.35,
      });
    }
  }

  // ── 9. Clean 90° Rear Corner Join Block (ties flank directly into rear terrace border) ──
  const rearCornerX = sideSign * (TERRACE_FLANK_X + CURB_DEPTH * 0.5 - 0.02);
  const rearCornerZ = TERRACE_REAR_Z - 0.02;
  const rearCornerBlock = createBeveledHorizontalSlab(
    CURB_DEPTH + 0.12,
    CURB_DEPTH + 0.12,
    COPING_TOP + 0.24,
    rearCornerX,
    -0.24,
    rearCornerZ,
    0.013,
    0.010,
  );
  stoneEntries.push({ geo: rearCornerBlock, ctx: { seed: sideSeed + 201, aoBias: 0.96 } });

  // ── 10. Natural Front End Termination: Low End Pier + Ruined Step-Down Tail (beside front broken columns) ──
  const pierX = sideSign * (TERRACE_FLANK_X + CURB_DEPTH * 0.5 - 0.04);
  const pierZ = TERRACE_FRONT_END_Z + 0.22;
  const pierW = 0.54;

  // 2-tier rounded plinth + pier body + beveled overhanging cap (height 0.305, chipped asymmetrically)
  stoneEntries.push({
    geo: createBeveledHorizontalSlab(pierW + 0.12, pierW + 0.12, 0.075, pierX, -0.02, pierZ, 0.012, 0.009),
    ctx: { seed: sideSeed + 301, aoBias: 0.96 },
  });
  stoneEntries.push({
    geo: createBeveledHorizontalSlab(pierW, pierW, 0.165, pierX, 0.055, pierZ, 0.012, 0.009),
    ctx: { seed: sideSeed + 307, aoBias: 0.94 },
  });
  const pierCap = createBeveledHorizontalSlab(
    pierW + 0.09,
    pierW + 0.09,
    FRONT_PIER_TOP - 0.22,
    pierX,
    0.22,
    pierZ,
    0.013,
    0.010,
  );
  applyCopingCornerChip(
    pierCap,
    pierX + inwardX * (pierW * 0.44),
    FRONT_PIER_TOP - 0.01,
    pierZ + pierW * 0.44,
    sideSeed + 313,
    0.22,
    0.08,
  );
  stoneEntries.push({ geo: pierCap, ctx: { seed: sideSeed + 313, aoBias: 0.98 } });

  // Slim Antique Gold collar wrapping the low front end pier
  goldParts.push(createPierGoldCollar(pierW + 0.036, pierW + 0.036, 0.018, 0.038, pierX, 0.145, pierZ));

  // Ruined step-down stones fading gently into the courtyard flagstones right past the front end pier
  // (rotate around local origin FIRST, then translate into position!)
  const fadeStone1 = createBeveledHorizontalSlab(0.42, 0.34, 0.135, 0, 0, 0, 0.014, 0.010);
  applyCopingCornerChip(fadeStone1, inwardX * 0.14, 0.11, 0.14, sideSeed + 331, 0.20, 0.075);
  fadeStone1.rotateY(sideSign * 0.08);
  fadeStone1.translate(pierX - sideSign * 0.04, -0.02, pierZ + 0.44);
  stoneEntries.push({ geo: fadeStone1, ctx: { seed: sideSeed + 331, aoBias: 0.95 } });

  const fadeStone2 = createBeveledHorizontalSlab(0.28, 0.24, 0.075, 0, 0, 0, 0.012, 0.008);
  fadeStone2.rotateY(sideSign * -0.18);
  fadeStone2.translate(pierX + inwardX * 0.10, -0.015, pierZ + 0.72);
  stoneEntries.push({ geo: fadeStone2, ctx: { seed: sideSeed + 347, aoBias: 0.94 } });

  // Add rubble anchor right beside the ruined front step-down end!
  chippedAnchors.push({
    x: pierX + inwardX * 0.32,
    z: pierZ + 0.38,
    inwardX,
    inwardZ: 0.35,
  });

  // Merge all stone -> 1 Mesh & all antique gold -> 1 Mesh for this flank
  const normalizedStone = stoneEntries.map(({ geo, ctx }) => normalizeForMerge(geo, ctx));
  const normalizedGold = goldParts.map((g) => normalizeForMerge(g, null));
  const mergedStone = mergeGeometries(normalizedStone, false);
  normalizedStone.forEach((g) => g.dispose());
  const mergedGold = mergeGeometries(normalizedGold, false);
  normalizedGold.forEach((g) => g.dispose());

  const sideGroup = new THREE.Group();
  sideGroup.name = `TempleTerraceBorder_${side}`;

  if (mergedStone) {
    if (tracker) tracker.geo(mergedStone);
    const stoneMesh = new THREE.Mesh(mergedStone, materials.limestone);
    stoneMesh.name = `TempleTerraceStone_${side}`;
    stoneMesh.castShadow = true;
    stoneMesh.receiveShadow = true;
    sideGroup.add(stoneMesh);
  }

  if (mergedGold) {
    if (tracker) tracker.geo(mergedGold);
    const goldMesh = new THREE.Mesh(mergedGold, goldFriezeMat);
    goldMesh.name = `TempleTerraceGold_${side}`;
    goldMesh.castShadow = true;
    goldMesh.receiveShadow = true;
    sideGroup.add(goldMesh);
  }

  // 11. Single slender 3D Ivy vine draping cleanly over the low coping onto the stepped base (asymmetric!)
  if (ivyFrame) {
    const localPts = [
      new THREE.Vector3(-0.30, COPING_TOP + 0.012, -0.26),
      new THREE.Vector3(-0.10, COPING_TOP + 0.012, -0.06),
      new THREE.Vector3(0.04, COPING_TOP + 0.008, 0.06),
      new THREE.Vector3(0.09, ASHLAR_CURB_TOP + 0.01, 0.07),
      new THREE.Vector3(0.11, 0.025, 0.14),
    ];
    const worldPts = localPts.map((pt) => pt.clone().applyMatrix4(ivyFrame!.matrix));
    const outwardHint = new THREE.Vector3(ivyFrame.inwardX, 0.42, ivyFrame.inwardZ).normalize();

    const vines: IvyVineSpec[] = [
      {
        kind: 'climbing',
        startRadius: 0.0085,
        endRadius: 0.003,
        outwardHint,
        density: 0.68,
        points: worldPts,
      },
    ];

    const ivyGroup = buildIvyVines({
      vines,
      seed: chippedCornerSeed * 13.7 + (side === 'left' ? 311 : 619),
      highFx,
      materials: ivyMaterials,
      tracker,
      stemMeshName: `TempleTerraceIvyStems_${side}`,
      leafMeshName: `TempleTerraceIvyLeaves_${side}`,
    });
    ivyGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = false;
        obj.receiveShadow = true;
      }
    });
    while (ivyGroup.children.length > 0) {
      sideGroup.add(ivyGroup.children[0]);
    }
  }

  return sideGroup;
}

// ── Rear Cliff Terrace Edge Builder (Strict 90° Straight Flush Coping) ────────

function buildRearTerraceEdge(
  contour: ReadonlyArray<TerracePolylinePoint>,
  chippedCornerSeed: number,
  highFx: boolean,
  materials: TemplePillarMaterials,
  goldFriezeMat: THREE.MeshStandardMaterial,
  sandDecalCollector: THREE.BufferGeometry[],
  tracker?: TempleResourceTracker,
): THREE.Group {
  const stoneEntries: Array<{ geo: THREE.BufferGeometry; ctx: TerraceAoContext }> = [];
  const goldParts: THREE.BufferGeometry[] = [];

  const segCount = contour.length - 1;

  for (let sIdx = 0; sIdx < segCount; sIdx += 1) {
    const frame = buildSegmentFrame(contour[sIdx], contour[sIdx + 1]);
    const segLen = frame.length + 0.04;

    // 1. Strict Straight Flush Beveled Coping Lip (top at y = +0.024 -> keeps rear skyline wide open
    //    and connects cleanly under the rear balustrades & columns without raising or sinking them)
    const copingDivs = Math.max(3, Math.round(frame.length / 0.82));
    const copingW = segLen / copingDivs;
    for (let i = 0; i < copingDivs; i += 1) {
      const cx = -segLen * 0.5 + (i + 0.5) * copingW;
      const slab = createBeveledStoneBlock(
        copingW - 0.015,
        0.10,
        0.66,
        cx,
        -0.026,
        -0.06,
        0.013,
      );
      if ((sIdx === 1 && i === 1) || (sIdx === 2 && i === copingDivs - 1)) {
        applyCopingCornerChip(slab, cx + copingW * 0.35, 0.02, -0.35, chippedCornerSeed + sIdx * 17, 0.20, 0.06);
      }
      slab.applyMatrix4(frame.matrix);
      stoneEntries.push({
        geo: slab,
        ctx: { seed: chippedCornerSeed + sIdx * 9 + i, aoBias: 0.97, isRearDrop: true },
      });
    }

    // 2. Stepped Retaining Cliff Backing dropping downward below y = 0
    const retBlock = createBeveledStoneBlock(segLen, 0.54, 0.58, 0, -0.34, -0.10, 0.012);
    retBlock.applyMatrix4(frame.matrix);
    stoneEntries.push({
      geo: retBlock,
      ctx: { seed: chippedCornerSeed + sIdx * 23, aoBias: 0.90, isRearDrop: true },
    });

    // 3. Slim Antique Gold rear border inlay trim flush along the inner courtyard edge
    const goldStrip = new THREE.BoxGeometry(segLen, 0.022, 0.040);
    const uvAttr = goldStrip.attributes.uv;
    const repeatU = Math.max(1, segLen * 1.1);
    for (let u = 0; u < uvAttr.count; u += 1) {
      uvAttr.setX(u, uvAttr.getX(u) * repeatU);
    }
    goldStrip.translate(0, 0.010, 0.25);
    goldStrip.applyMatrix4(frame.matrix);
    goldParts.push(goldStrip);

    // 4. Warm sand seam strip along the rear coping joint
    if (highFx || sIdx % 2 === 0) {
      const sandStrip = new THREE.PlaneGeometry(segLen, 0.24, 1, 1);
      sandStrip.rotateX(-Math.PI * 0.5);
      sandStrip.translate(0, 0.004, 0.34);
      sandStrip.applyMatrix4(frame.matrix);
      const sandNonIdx = sandStrip.index ? sandStrip.toNonIndexed() : sandStrip;
      if (sandNonIdx !== sandStrip) sandStrip.dispose();
      sandDecalCollector.push(sandNonIdx);
    }
  }

  const normalizedStone = stoneEntries.map(({ geo, ctx }) => normalizeForMerge(geo, ctx));
  const normalizedGold = goldParts.map((g) => normalizeForMerge(g, null));
  const mergedStone = mergeGeometries(normalizedStone, false);
  normalizedStone.forEach((g) => g.dispose());
  const mergedGold = mergeGeometries(normalizedGold, false);
  normalizedGold.forEach((g) => g.dispose());

  const rearGroup = new THREE.Group();
  rearGroup.name = 'TempleTerraceBorder_rear';

  if (mergedStone) {
    if (tracker) tracker.geo(mergedStone);
    const stoneMesh = new THREE.Mesh(mergedStone, materials.limestone);
    stoneMesh.name = 'TempleTerraceStone_rear';
    stoneMesh.castShadow = true;
    stoneMesh.receiveShadow = true;
    rearGroup.add(stoneMesh);
  }

  if (mergedGold) {
    if (tracker) tracker.geo(mergedGold);
    const goldMesh = new THREE.Mesh(mergedGold, goldFriezeMat);
    goldMesh.name = 'TempleTerraceGold_rear';
    goldMesh.castShadow = false;
    goldMesh.receiveShadow = true;
    rearGroup.add(goldMesh);
  }

  return rearGroup;
}

// ── Master Terrace Border Builder ─────────────────────────────────────────────

/**
 * Builds the strict 90-degree Procedural Outer Temple Terrace Border:
 * - Left & Right flanks run strictly straight parallel to the Z-axis (x = +-7.58) as low stepped curbs
 *   (height ~0.236) with 90° rear corner joins and natural low ruined end piers beside the front columns
 * - Rear edge runs strictly straight parallel to the X-axis (z = -4.12) flush with the courtyard surface
 * - Reuses TemplePillarMaterials.limestone, bump-mapped Antique Gold celestial frieze, IvyVineBuilder,
 *   and TempleRuinsKit angular rubble in merged/instanced draw calls
 */
export function createTempleTerraceBorder(
  options: TempleTerraceBorderOptions = {},
): THREE.Group {
  const chippedCornerSeed = options.chippedCornerSeed ?? 512;
  const highFx = options.highFx ?? true;
  const tracker = options.tracker;
  const materials = options.materials ?? createTemplePillarMaterials(highFx, tracker);
  const ivyMaterials = options.ivyMaterials ?? createIvyMaterials(tracker);
  const goldFriezeMat = createTerraceGoldFriezeMaterial(materials.antiqueGold, highFx, tracker);
  const sandSeamMat = createWarmSandSeamMaterial(highFx, tracker);
  const mossMat = createTerraceMossMaterial(tracker);

  const root = new THREE.Group();
  root.name = 'TempleTerraceBorder';
  // Align local y = 0 strictly with TempleCourtyardFloor surface (ARENA_SURFACE_Y - 0.01)
  root.position.set(0, ARENA_SURFACE_Y - 0.01, 0);

  const dentils: DentilInstanceData[] = [];
  const sandDecalGeos: THREE.BufferGeometry[] = [];
  const chippedAnchors: ChippedCornerAnchor[] = [];
  const mossAnchors: MossAnchor[] = [];

  const leftSide = buildFlankTerraceSide(
    'left',
    LEFT_TERRACE_CONTOUR,
    chippedCornerSeed,
    highFx,
    materials,
    goldFriezeMat,
    ivyMaterials,
    dentils,
    sandDecalGeos,
    chippedAnchors,
    mossAnchors,
    tracker,
  );
  const rightSide = buildFlankTerraceSide(
    'right',
    RIGHT_TERRACE_CONTOUR,
    chippedCornerSeed + 73,
    highFx,
    materials,
    goldFriezeMat,
    ivyMaterials,
    dentils,
    sandDecalGeos,
    chippedAnchors,
    mossAnchors,
    tracker,
  );
  const rearEdge = buildRearTerraceEdge(
    REAR_TERRACE_CONTOUR,
    chippedCornerSeed + 149,
    highFx,
    materials,
    goldFriezeMat,
    sandDecalGeos,
    tracker,
  );

  root.add(leftSide, rightSide, rearEdge);

  const dummy = new THREE.Object3D();

  // 1. Shared InstancedMesh for all Compact Dentil Course Blocks
  if (dentils.length > 0) {
    const dentilGeo = normalizeForMerge(
      createBeveledStoneBlock(0.056, 0.022, 0.044, 0, 0, 0, 0.004),
      { seed: chippedCornerSeed + 5, aoBias: 0.90 },
    );
    if (tracker) tracker.geo(dentilGeo);

    const dentilMesh = new THREE.InstancedMesh(dentilGeo, materials.limestone, dentils.length);
    dentilMesh.name = 'TempleTerraceDentilsInstanced';
    dentilMesh.castShadow = false;
    dentilMesh.receiveShadow = true;

    for (let i = 0; i < dentils.length; i += 1) {
      const d = dentils[i];
      dummy.position.copy(d.position);
      dummy.quaternion.copy(d.quaternion);
      dummy.scale.copy(d.scale);
      dummy.updateMatrix();
      dentilMesh.setMatrixAt(i, dummy.matrix);
    }
    dentilMesh.instanceMatrix.needsUpdate = true;
    root.add(dentilMesh);
  }

  // 2. Shared InstancedMesh for Small Angular Rubble Chunks beside Chipped Corners & Ruined Front Ends
  const rubbleRand = mulberry32(Math.floor(Math.abs(chippedCornerSeed) * 1000) + 7731);
  const rubbleGeo = createAngularRubbleGeometry(chippedCornerSeed + 91, 0);
  if (tracker) tracker.geo(rubbleGeo);

  const piecesPerAnchor = highFx ? 4 : 3;
  const rubbleItems: Array<{
    x: number;
    y: number;
    z: number;
    rx: number;
    ry: number;
    rz: number;
    sx: number;
    sy: number;
    sz: number;
  }> = [];

  for (const anchor of chippedAnchors) {
    for (let i = 0; i < piecesPerAnchor; i += 1) {
      const spread = (rubbleRand() - 0.5) * 0.48;
      const forward = 0.05 + rubbleRand() * 0.22;
      const rx = anchor.x + anchor.inwardX * forward - anchor.inwardZ * spread;
      const rz = anchor.z + anchor.inwardZ * forward + anchor.inwardX * spread;

      if (Math.abs(rx) < ARENA_HALF_WIDTH + 0.65 && Math.abs(rz) < ARENA_HALF_DEPTH + 0.65) {
        continue;
      }

      const base = 0.048 + rubbleRand() * 0.062;
      const sx = base * (0.95 + rubbleRand() * 0.42);
      const sy = base * (0.50 + rubbleRand() * 0.28);
      const sz = base * (0.90 + rubbleRand() * 0.42);
      const sink = -sy * (0.10 + rubbleRand() * 0.05);

      rubbleItems.push({
        x: rx,
        y: sink,
        z: rz,
        rx: (rubbleRand() - 0.5) * 0.14,
        ry: rubbleRand() * Math.PI * 2,
        rz: (rubbleRand() - 0.5) * 0.14,
        sx,
        sy,
        sz,
      });
    }
  }

  if (rubbleItems.length > 0) {
    const rubbleMesh = new THREE.InstancedMesh(rubbleGeo, materials.limestone, rubbleItems.length);
    rubbleMesh.name = 'TempleTerraceRubbleInstanced';
    rubbleMesh.castShadow = false;
    rubbleMesh.receiveShadow = true;

    for (let i = 0; i < rubbleItems.length; i += 1) {
      const it = rubbleItems[i];
      dummy.position.set(it.x, it.y, it.z);
      dummy.rotation.set(it.rx, it.ry, it.rz);
      dummy.scale.set(it.sx, it.sy, it.sz);
      dummy.updateMatrix();
      rubbleMesh.setMatrixAt(i, dummy.matrix);
    }
    rubbleMesh.instanceMatrix.needsUpdate = true;
    root.add(rubbleMesh);
  }

  // 3. Single Merged Warm Sand Base Seam Decal Mesh
  if (sandDecalGeos.length > 0) {
    const mergedSand = mergeGeometries(sandDecalGeos, false);
    sandDecalGeos.forEach((g) => g.dispose());
    if (mergedSand) {
      if (tracker) tracker.geo(mergedSand);
      const sandMesh = new THREE.Mesh(mergedSand, sandSeamMat);
      sandMesh.name = 'TempleTerraceSandSeams';
      sandMesh.castShadow = false;
      sandMesh.receiveShadow = true;
      sandMesh.renderOrder = 1;
      root.add(sandMesh);
    }
  }

  // 4. Sparse Flat Olive Moss Patches along Stepped Plinth Joints
  if (mossAnchors.length > 0) {
    const mossGeo = new THREE.PlaneGeometry(0.32, 0.22, 1, 1);
    mossGeo.rotateX(-Math.PI * 0.5);
    if (tracker) tracker.geo(mossGeo);

    const mossMesh = new THREE.InstancedMesh(mossGeo, mossMat, mossAnchors.length);
    mossMesh.name = 'TempleTerraceMossPatches';
    mossMesh.castShadow = false;
    mossMesh.receiveShadow = true;
    mossMesh.renderOrder = 2;

    for (let i = 0; i < mossAnchors.length; i += 1) {
      const m = mossAnchors[i];
      dummy.position.set(m.x, 0.006, m.z);
      dummy.rotation.set(0, m.rotY, 0);
      dummy.scale.setScalar(m.scale);
      dummy.updateMatrix();
      mossMesh.setMatrixAt(i, dummy.matrix);
    }
    mossMesh.instanceMatrix.needsUpdate = true;
    root.add(mossMesh);
  }

  return root;
}
