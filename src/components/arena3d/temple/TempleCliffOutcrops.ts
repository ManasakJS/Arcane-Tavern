import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ARENA_SURFACE_Y } from '../arenaSlotCoords';
import {
  createTemplePillarMaterials,
  type TemplePillarMaterials,
} from './TemplePillar';
import { createAngularRubbleGeometry } from './TempleRuinsKit';
import { TERRACE_FLANK_X } from './TempleTerraceBorder';
import { mulberry32, type TempleResourceTracker } from './types';
import type { TempleMaterialsThemeSpec } from './themes/types';
import { applyMaterialPatch, applySurfaceOverlayToMaterial } from './themes/surfaceShaders';

export interface TempleCliffOutcropsOptions {
  /** Deterministic seed for left/right asymmetric rock stratification & scree scatter (default 711). */
  seed?: number;
  /** Higher subdivision, texture resolution & scree/grass density when true (default true). */
  highFx?: boolean;
  /** Optional shared pillar limestone material reused for angular scree stones. */
  pillarMaterials?: TemplePillarMaterials;
  /** Optional Theme Pack material & surface-overlay overrides. */
  materialsSpec?: TempleMaterialsThemeSpec;
  /** Optional resource tracker for unified arena disposal. */
  tracker?: TempleResourceTracker;
}

interface OutcropBlockSpec {
  /** World X distance outward from center (positive; mirrored by sideSign). */
  outX: number;
  /** World Z center along the flank. */
  z: number;
  /** Top plateau elevation in local courtyard coordinates (y = 0 is courtyard surface; kept <= 0.12). */
  topY: number;
  /** Total vertical cliff height dropping downward from topY into the valley mist. */
  height: number;
  /** Width along X (outward span). */
  width: number;
  /** Length along Z (flank span). */
  depth: number;
  /** Subtle yaw angle (radians) for natural terraced rock stagger. */
  rotY: number;
  /** Number of horizontal sedimentary strata bands. */
  strataBands: number;
  /** Whether to place sparse moss, dry grass, and scree accents on this upper shelf. */
  isUpperShelf: boolean;
}

// Asymmetric left-flank terraced outcrops (6 stepped masses hugging outside left terrace border |x| >= 7.82)
const LEFT_OUTCROP_SPECS: ReadonlyArray<OutcropBlockSpec> = [
  // 1. Rear-left corner upper shelf hugging outside rear-left terrace corner
  { outX: 9.12, z: -3.55, topY: 0.04, height: 1.95, width: 2.05, depth: 2.25, rotY: 0.06, strataBands: 5, isUpperShelf: true },
  // 2. Mid-rear outer lower canyon shelf stepping down beneath rear-left arch approach
  { outX: 10.65, z: -2.05, topY: -0.42, height: 2.35, width: 2.45, depth: 2.65, rotY: -0.09, strataBands: 6, isUpperShelf: false },
  // 3. Mid-flank upper shelf snugly supporting outside left archway curb
  { outX: 9.22, z: -0.65, topY: 0.08, height: 1.85, width: 2.10, depth: 2.55, rotY: -0.04, strataBands: 5, isUpperShelf: true },
  // 4. Mid-front stepped terrace shelf beside left front balustrade / fallen drum flank
  { outX: 9.52, z: 1.85, topY: -0.04, height: 1.95, width: 2.45, depth: 2.75, rotY: 0.07, strataBands: 5, isUpperShelf: true },
  // 5. Far-front canyon buttress framing outside the left ruined end pier
  { outX: 9.95, z: 4.15, topY: -0.18, height: 2.15, width: 2.65, depth: 2.70, rotY: -0.06, strataBands: 6, isUpperShelf: true },
  // 6. Outer abyss lower cliff step extending deep into valley mist
  { outX: 11.25, z: 0.65, topY: -0.62, height: 2.40, width: 2.65, depth: 3.15, rotY: 0.05, strataBands: 6, isUpperShelf: false },
];

// Asymmetric right-flank terraced outcrops (distinct Z positions, widths, heights & yaw angles)
const RIGHT_OUTCROP_SPECS: ReadonlyArray<OutcropBlockSpec> = [
  // 1. Rear-right corner upper shelf hugging outside rear-right terrace corner
  { outX: 9.18, z: -3.35, topY: 0.06, height: 1.90, width: 2.10, depth: 2.35, rotY: -0.07, strataBands: 5, isUpperShelf: true },
  // 2. Mid-rear upper shelf outside right archway
  { outX: 9.28, z: -0.85, topY: -0.02, height: 1.88, width: 2.20, depth: 2.45, rotY: 0.05, strataBands: 5, isUpperShelf: true },
  // 3. Outer mid-rear canyon step dropping lower
  { outX: 10.85, z: -1.75, topY: -0.48, height: 2.38, width: 2.55, depth: 2.85, rotY: 0.08, strataBands: 6, isUpperShelf: false },
  // 4. Mid-front shelf with slightly stepped-up limestone terrace edge
  { outX: 9.38, z: 1.55, topY: 0.05, height: 1.92, width: 2.30, depth: 2.60, rotY: -0.05, strataBands: 5, isUpperShelf: true },
  // 5. Front-right lower buttress beside right ruined end pier
  { outX: 9.92, z: 3.95, topY: -0.14, height: 2.10, width: 2.60, depth: 2.85, rotY: 0.07, strataBands: 6, isUpperShelf: true },
  // 6. Outer abyss lower cliff shelf stepping outward
  { outX: 11.15, z: 1.25, topY: -0.58, height: 2.35, width: 2.60, depth: 3.05, rotY: -0.06, strataBands: 6, isUpperShelf: false },
];

// Color-bridging endpoints for Vertex Color blending:
// Top shelves -> warm sandy limestone matching TempleTerraceBorder & TempleCourtyardFloor
const COLOR_TOP_WARM_LIGHT = new THREE.Color('#d4c7b0');
const COLOR_TOP_WARM_MID = new THREE.Color('#c5b69d');
// Steep canyon faces -> grey-brown mountain rock bridging into the panoramic Skybox peaks
const COLOR_CLIFF_MID = new THREE.Color('#6b6257');
const COLOR_CLIFF_DEEP = new THREE.Color('#4a4642');

// ── Procedural Textures (Horizontal Sedimentary Strata, Crevice Moss, Dry Straw Grass) ──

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

function valueNoise2D(x: number, y: number, periodX: number, periodY: number, seed: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const px = Math.max(1, periodX);
  const py = Math.max(1, periodY);
  const wx = (v: number) => ((v % px) + px) % px;
  const wy = (v: number) => ((v % py) + py) % py;

  const v00 = hash2D(wx(x0), wy(y0), seed);
  const v10 = hash2D(wx(x0 + 1), wy(y0), seed);
  const v01 = hash2D(wx(x0), wy(y0 + 1), seed);
  const v11 = hash2D(wx(x0 + 1), wy(y0 + 1), seed);
  return (v00 + (v10 - v00) * ux) * (1 - uy) + (v01 + (v11 - v01) * ux) * uy;
}

function fbmTileable(u: number, v: number, fx: number, fy: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freqX = fx;
  let freqY = fy;
  for (let o = 0; o < octaves; o += 1) {
    sum += amp * valueNoise2D(u * freqX, v * freqY, freqX, freqY, seed + o * 31);
    norm += amp;
    amp *= 0.5;
    freqX *= 2;
    freqY *= 2;
  }
  return norm > 0 ? sum / norm : 0.5;
}

function createSolidFallback(r: number, g: number, b: number, isColor: boolean): THREE.DataTexture {
  const tex = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

interface CliffStrataTextureSet {
  map: THREE.Texture;
  bumpMap: THREE.Texture;
}

/**
 * Synthesizes seamless procedural Horizontal Sedimentary Strata albedo + bumpMap
 * (neutral bright stone base so Vertex Color bridging tints warm top <-> grey-brown sides accurately).
 */
export function createStratifiedRockTextures(size = 512, seed = 617): CliffStrataTextureSet {
  if (!canUseCanvas2D()) {
    return {
      map: createSolidFallback(236, 232, 224, true),
      bumpMap: createSolidFallback(128, 128, 128, false),
    };
  }

  const aCanvas = document.createElement('canvas');
  const bCanvas = document.createElement('canvas');
  aCanvas.width = bCanvas.width = size;
  aCanvas.height = bCanvas.height = size;
  const aCtx = aCanvas.getContext('2d');
  const bCtx = bCanvas.getContext('2d');
  if (!aCtx || !bCtx) {
    return {
      map: createSolidFallback(236, 232, 224, true),
      bumpMap: createSolidFallback(128, 128, 128, false),
    };
  }

  const aImg = aCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);
  const aData = aImg.data;
  const bData = bImg.data;

  // Neutral high-value limestone base (~236, 232, 226) -> multiplied cleanly by Vertex Colors
  for (let y = 0; y < size; y += 1) {
    const v = y / size;
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const idx = (y * size + x) * 4;

      // Strong horizontal sedimentary bedding planes with slight organic wave warp
      const warp = (fbmTileable(u, v, 3, 3, 3, seed + 17) - 0.5) * 0.045;
      const vStrata = v + warp;
      const strataFine = fbmTileable(u, vStrata, 2, 16, 4, seed);
      const strataBand = Math.sin(vStrata * Math.PI * 12) * 0.5 + 0.5;
      const seamCrack = Math.pow(Math.abs(Math.sin(vStrata * Math.PI * 6)), 0.35);
      const grain = fbmTileable(u, v, 14, 14, 3, seed + 97);
      const pit = valueNoise2D(u * 44, v * 44, 44, 44, seed + 223);
      const pitMask = pit < 0.16 ? (0.16 - pit) / 0.16 : 0;

      const seamDark = (1 - seamCrack) * 42;
      const delta =
        (strataFine - 0.5) * 34 +
        (strataBand - 0.5) * 18 +
        (grain - 0.5) * 20 -
        seamDark -
        pitMask * 26;

      aData[idx] = Math.max(0, Math.min(255, Math.round(236 + delta)));
      aData[idx + 1] = Math.max(0, Math.min(255, Math.round(232 + delta * 0.97)));
      aData[idx + 2] = Math.max(0, Math.min(255, Math.round(226 + delta * 0.93)));
      aData[idx + 3] = 255;

      const bump = Math.max(
        0,
        Math.min(
          255,
          Math.round(
            142 +
              (strataFine - 0.5) * 86 +
              (strataBand - 0.5) * 48 +
              (grain - 0.5) * 44 -
              seamDark * 2.1 -
              pitMask * 70,
          ),
        ),
      );
      bData[idx] = bData[idx + 1] = bData[idx + 2] = bump;
      bData[idx + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  // Crisp horizontal bedding fissures + vertical fracture joints
  const rng = mulberry32(seed * 53 + 19);
  const drawCrack = (pts: Array<[number, number]>, width: number, alphaA: number, alphaB: number) => {
    for (const [ctx, style, w] of [
      [aCtx, `rgba(52, 46, 40, ${alphaA})`, width],
      [bCtx, `rgba(12, 12, 12, ${alphaB})`, width * 1.3],
    ] as const) {
      ctx.save();
      ctx.strokeStyle = style;
      ctx.lineWidth = w;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.stroke();
      ctx.restore();
    }
  };

  // Horizontal sedimentary fracture lines
  const hLines = 8;
  for (let h = 0; h < hLines; h += 1) {
    let py = ((h + 0.25 + rng() * 0.5) / hLines) * size;
    const pts: Array<[number, number]> = [[0, py]];
    const segs = 12;
    for (let s = 1; s <= segs; s += 1) {
      py += (rng() - 0.5) * (size * 0.018);
      pts.push([(s / segs) * size, py]);
    }
    drawCrack(pts, 1.1 + rng() * 1.2, 0.55, 0.88);
  }

  // Vertical/oblique joint cracks breaking strata into angular blocks
  const vCracks = 14;
  for (let c = 0; c < vCracks; c += 1) {
    let px = rng() * size;
    let py = rng() * size;
    let ang = Math.PI * 0.5 + (rng() - 0.5) * 0.55;
    const pts: Array<[number, number]> = [[px, py]];
    const steps = 6 + Math.floor(rng() * 7);
    for (let s = 0; s < steps; s += 1) {
      ang += (rng() - 0.5) * 0.5;
      px += Math.cos(ang) * size * 0.024;
      py += Math.sin(ang) * size * 0.024;
      pts.push([px, py]);
    }
    drawCrack(pts, 0.9 + rng() * 1.1, 0.52, 0.82);
  }

  const map = new THREE.CanvasTexture(aCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.anisotropy = 4;
  bumpMap.needsUpdate = true;

  return { map, bumpMap };
}

export function createStratifiedCliffMaterial(
  highFx = true,
  tracker?: TempleResourceTracker,
): THREE.MeshStandardMaterial {
  const texSet = createStratifiedRockTextures(highFx ? 512 : 256);
  const mat = new THREE.MeshStandardMaterial({
    color: '#ffffff', // Driven by Vertex Color bridging (#d4c7b0 top <-> #6b6257 / #4a4642 cliff walls)
    map: texSet.map,
    bumpMap: texSet.bumpMap,
    bumpScale: 0.09,
    roughness: 0.92,
    metalness: 0.02,
    vertexColors: true,
    envMapIntensity: 0.52,
  });

  if (tracker) {
    tracker.tex(texSet.map);
    tracker.tex(texSet.bumpMap);
    tracker.mat(mat);
  }
  return mat;
}

function createCliffMossMaterial(tracker?: TempleResourceTracker): THREE.MeshStandardMaterial {
  let tex: THREE.Texture;
  if (!canUseCanvas2D()) {
    tex = new THREE.DataTexture(new Uint8Array([88, 110, 60, 255]), 1, 1, THREE.RGBAFormat);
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
      const rand = mulberry32(4909);
      const shades = ['#4f6636', '#59703d', '#637844'];
      for (let i = 0; i < 18; i += 1) {
        const a = rand() * Math.PI * 2;
        const r = rand() * 34;
        const mx = 64 + Math.cos(a) * r;
        const my = 64 + Math.sin(a) * r * 0.72;
        ctx.fillStyle = shades[i % shades.length];
        ctx.beginPath();
        ctx.ellipse(mx, my, 9 + rand() * 14, 7 + rand() * 10, rand() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
      tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
    } else {
      tex = new THREE.DataTexture(new Uint8Array([88, 110, 60, 255]), 1, 1, THREE.RGBAFormat);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
    }
  }

  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    color: '#d6e0c2',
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

/**
 * Synthesizes 128x128 Alpha-Cutout muted dry straw grass tuft texture (#8d8263) for sunny rock crevices.
 */
function createDryGrassMaterial(tracker?: TempleResourceTracker): THREE.MeshStandardMaterial {
  let tex: THREE.Texture;
  if (!canUseCanvas2D()) {
    tex = new THREE.DataTexture(new Uint8Array([141, 130, 99, 255]), 1, 1, THREE.RGBAFormat);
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
      const rand = mulberry32(7333);
      const bladeCount = 13;
      for (let i = 0; i < bladeCount; i += 1) {
        const t = (i / (bladeCount - 1)) * 2 - 1; // -1 .. +1 fan
        const bx = 64 + t * 18 + (rand() - 0.5) * 6;
        const tipX = 64 + t * 52 + (rand() - 0.5) * 14;
        const tipY = 18 + Math.abs(t) * 28 + rand() * 18;
        const ctrlX = (bx + tipX) * 0.5 + t * 8;
        const ctrlY = (124 + tipY) * 0.5 - 10;

        const grad = ctx.createLinearGradient(bx, 124, tipX, tipY);
        grad.addColorStop(0.0, '#6a6249');
        grad.addColorStop(0.5, '#8d8263');
        grad.addColorStop(1.0, '#a99d7c');
        ctx.strokeStyle = grad;
        ctx.lineWidth = 4.2 + rand() * 2.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(bx, 124);
        ctx.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY);
        ctx.stroke();
      }
      tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
    } else {
      tex = new THREE.DataTexture(new Uint8Array([141, 130, 99, 255]), 1, 1, THREE.RGBAFormat);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
    }
  }

  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    color: '#ffffff',
    alphaTest: 0.45,
    side: THREE.DoubleSide,
    roughness: 0.88,
    metalness: 0.0,
    emissive: '#1a1710',
    emissiveIntensity: 0.06,
  });
  if (tracker) {
    tracker.tex(tex);
    tracker.mat(mat);
  }
  return mat;
}

/**
 * Crossed-plane low-poly dry grass tuft geometry with pivot at y = 0.
 */
function createDryGrassTuftGeometry(): THREE.BufferGeometry {
  const p1 = new THREE.PlaneGeometry(0.26, 0.22, 1, 1);
  p1.translate(0, 0.10, 0);
  const p2 = p1.clone();
  p2.rotateY(Math.PI * 0.52);

  const g1 = p1.index ? p1.toNonIndexed() : p1;
  if (g1 !== p1) p1.dispose();
  const g2 = p2.index ? p2.toNonIndexed() : p2;
  if (g2 !== p2) p2.dispose();

  const merged = mergeGeometries([g1, g2], false);
  g1.dispose();
  g2.dispose();
  return merged ?? new THREE.PlaneGeometry(0.24, 0.20);
}

// ── Stratified Angular Cliff Block Generator (100% Watertight + Crisp Facets) ──

function computeStrataStepSignal(yNorm: number, bands: number, seed: number): number {
  const phase = yNorm * bands * Math.PI * 2 + seed * 1.3;
  // Asymmetric stepped sedimentary wave: crisp ledges & narrow indented bedding grooves
  const s1 = Math.sin(phase);
  const s2 = Math.sin(phase * 2.0 - 0.6) * 0.36;
  const raw = s1 + s2;
  // Quantize gently into chiseled horizontal shelves
  return Math.tanh(raw * 1.45);
}

/**
 * Builds one 100% watertight stratified angular cliff outcrop block:
 * - Displaces vertices strictly via quantized spatial keys so shared edges stay welded (watertight!)
 * - Shapes flat stepped top shelves (Stepped Ledges) + horizontal sedimentary side strata + chiseled facets
 * - Converts to non-indexed & computes sharp flat-faceted normals + triplanar horizontal strata UVs
 * - Bakes Color-Bridging Vertex Colors (#d4c7b0/#c5b69d warm top -> #6b6257/#4a4642 cliff faces + Fake AO)
 */
export function createStratifiedOutcropBlock(
  spec: OutcropBlockSpec,
  sideSign: -1 | 1,
  seed: number,
  highFx: boolean,
): THREE.BufferGeometry {
  const segX = highFx ? 6 : 4;
  const segY = highFx ? 6 : 4;
  const segZ = highFx ? 6 : 4;

  // Start with a subdivided BoxGeometry centered at (0, 0, 0) -> top at +h/2, bottom at -h/2
  const raw = new THREE.BoxGeometry(spec.width, spec.height, spec.depth, segX, segY, segZ);
  const geo = raw.index ? raw.toNonIndexed() : raw;
  if (geo !== raw) raw.dispose();

  const pos = geo.attributes.position;
  const halfW = spec.width * 0.5;
  const halfH = spec.height * 0.5;
  const halfD = spec.depth * 0.5;

  // Spatial-key map guarantees every vertex sharing a corner receives identical displacement (100% watertight!)
  const dispCache = new Map<string, [number, number, number, number]>();
  const keyOf = (x: number, y: number, z: number) =>
    `${Math.round(x * 1e4)},${Math.round(y * 1e4)},${Math.round(z * 1e4)}`;

  for (let i = 0; i < pos.count; i += 1) {
    const ox = pos.getX(i);
    const oy = pos.getY(i);
    const oz = pos.getZ(i);
    const k = keyOf(ox, oy, oz);
    let cached = dispCache.get(k);

    if (!cached) {
      const nx = ox / Math.max(0.01, halfW); // -1 .. +1
      const ny = (oy + halfH) / Math.max(0.01, spec.height); // 0 (bottom) .. 1 (top)
      const nz = oz / Math.max(0.01, halfD); // -1 .. +1

      const isTopFace = ny > 0.96;
      const isBottomFace = ny < 0.04;
      const edgeMask = Math.max(Math.abs(nx), Math.abs(nz));

      // 1. Horizontal sedimentary strata wave + sharp vertical angular fracture facets
      const strata = computeStrataStepSignal(ny, spec.strataBands, seed);
      const ridgeA = Math.sin(nx * 3.8 + nz * 4.4 + seed * 2.1);
      const ridgeB = Math.cos(nx * 6.5 - nz * 5.7 - seed * 3.3);
      const chiseledFacet = Math.round((ridgeA * 0.65 + ridgeB * 0.35) * 3.0) / 3.0;

      // Slight outward talus flare toward bottom of cliff face (stable trapezoidal cliff mass)
      const baseFlare = 1.0 + (1.0 - ny) * 0.16;

      let dx = ox * baseFlare;
      let dy = oy;
      let dz = oz * baseFlare;

      // Apply horizontal strata ledges & angular side cuts (strongest on outer canyon walls!)
      const sideFactor = isBottomFace ? 0.35 : 1.0;
      const strataIndent = strata * 0.11 * sideFactor;
      const facetShift = chiseledFacet * 0.14 * sideFactor;

      // Keep the terrace-facing inner vertical side slightly tighter so it hugs TempleTerraceBorder cleanly
      const inwardSide = nx * sideSign < -0.5;
      const sideScale = inwardSide ? 0.42 : 1.0;

      if (Math.abs(nx) > 0.12) {
        dx += Math.sign(nx) * (strataIndent + facetShift) * sideScale;
      }
      if (Math.abs(nz) > 0.12) {
        dz += Math.sign(nz) * (strataIndent * 0.85 + Math.sin(nx * 5.2 + seed) * 0.10);
      }

      // 2. Stepped flat ledges on the top plateau (terraced limestone slabs, NOT rounded domes!)
      if (isTopFace) {
        // Divide top surface into 2-3 discrete flat rock steps descending slightly toward outer abyss
        const outwardProgress = (nx * sideSign + 1.0) * 0.5; // 0 = inner terrace edge, 1 = outer cliff rim
        const rawStep = outwardProgress * 2.2 + (ridgeA * 0.35);
        const stepIndex = Math.floor(Math.max(0, Math.min(2.9, rawStep)));
        const stepDrop = stepIndex * 0.085;
        const microFlat = Math.sin(ox * 4.5 + oz * 3.8 + seed) * 0.012;
        dy = halfH - stepDrop + microFlat;
        // Slight crisp shoulder chamfer only at outermost rim
        if (edgeMask > 0.92 && outwardProgress > 0.65) {
          dy -= 0.035;
        }
      } else if (!isBottomFace) {
        // Snap intermediate Y layers gently onto stepped horizontal strata planes
        const quantizedNy = ny + strata * 0.022;
        dy = -halfH + Math.max(0.03, Math.min(0.97, quantizedNy)) * spec.height;
      }

      // Store crevice recession metric [0..1] for Fake AO darkening inside indented horizontal grooves
      const creviceFactor = Math.max(0, -strata) * 0.75 + Math.max(0, -chiseledFacet) * 0.25;
      cached = [dx, dy, dz, Math.min(1, creviceFactor)];
      dispCache.set(k, cached);
    }

    pos.setXYZ(i, cached[0], cached[1], cached[2]);
  }

  // Transform into world-local courtyard coordinates BEFORE computing normals & vertex colors!
  const worldCenterX = sideSign * spec.outX;
  const worldCenterY = spec.topY - halfH;
  const worldMat = new THREE.Matrix4().compose(
    new THREE.Vector3(worldCenterX, worldCenterY, spec.z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, spec.rotY, 0)),
    new THREE.Vector3(1, 1, 1),
  );
  geo.applyMatrix4(worldMat);

  // Clamp innermost X strictly outside TERRACE_FLANK_X + 0.16 (~7.74) so rocks NEVER intrude onto courtyard floor!
  const minOuterX = TERRACE_FLANK_X + 0.16;
  for (let i = 0; i < pos.count; i += 1) {
    const wx = pos.getX(i);
    if (sideSign < 0 && wx > -minOuterX) {
      pos.setX(i, -minOuterX);
    } else if (sideSign > 0 && wx < minOuterX) {
      pos.setX(i, minOuterX);
    }
    // Clamp top Y strictly <= 0.14 so cliff rocks NEVER rise above the terrace curb or block archways!
    if (pos.getY(i) > 0.14) {
      pos.setY(i, 0.14);
    }
  }

  // Non-indexed computeVertexNormals -> razor-sharp flat-faceted chiseled rock lighting!
  geo.computeVertexNormals();

  // Triplanar-style horizontal strata UVs + Color-Bridging Vertex Colors (Top warm limestone -> Cliff grey-brown)
  const norm = geo.attributes.normal;
  const uvs = new Float32Array(pos.count * 2);
  const colors = new Float32Array(pos.count * 3);
  const tmpColor = new THREE.Color();
  const topColor = new THREE.Color();
  const wallColor = new THREE.Color();

  for (let i = 0; i < pos.count; i += 1) {
    const wx = pos.getX(i);
    const wy = pos.getY(i);
    const wz = pos.getZ(i);
    const nx = norm.getX(i);
    const ny = norm.getY(i);
    const nz = norm.getZ(i);

    // World-space planar UVs keeping horizontal sedimentary strata strictly level on vertical walls
    if (Math.abs(ny) > 0.65) {
      uvs[i * 2] = wx * 0.42;
      uvs[i * 2 + 1] = wz * 0.42;
    } else if (Math.abs(nx) >= Math.abs(nz)) {
      uvs[i * 2] = wz * 0.42;
      uvs[i * 2 + 1] = wy * 0.58;
    } else {
      uvs[i * 2] = wx * 0.42;
      uvs[i * 2 + 1] = wy * 0.58;
    }

    // Color Bridging calculation:
    // 1. Top-facing shelves (normal.y > 0.65) & terrace-adjacent stone -> warm sandy limestone (#d4c7b0 - #c5b69d)
    const skyFacing = THREE.MathUtils.smoothstep(ny, 0.48, 0.72);
    const distFromTerrace = Math.max(0, Math.abs(wx) - (TERRACE_FLANK_X + 0.35));
    const terraceProximity = Math.max(0, 1 - distFromTerrace / 2.2) * THREE.MathUtils.smoothstep(wy, -0.55, 0.05);

    const warmMix = Math.min(1, Math.max(skyFacing, terraceProximity * 0.78));
    const warmToneT = Math.min(1, distFromTerrace / 3.2 + Math.max(0, -wy) * 0.45);
    topColor.copy(COLOR_TOP_WARM_LIGHT).lerp(COLOR_TOP_WARM_MID, warmToneT);

    // 2. Vertical & deep canyon faces -> grey-brown mountain rock (#6b6257 -> #4a4642) bridging into Skybox mountains
    const depthT = Math.max(0, Math.min(1, (-wy - 0.12) / 1.95));
    wallColor.copy(COLOR_CLIFF_MID).lerp(COLOR_CLIFF_DEEP, depthT);

    tmpColor.copy(wallColor).lerp(topColor, warmMix);

    // 3. Crevice / Horizontal Strata Groove / Overhang Fake AO darkening
    const strataGroove = Math.max(0, -Math.sin(wy * 9.5 + seed * 1.7));
    const overhangAo = ny < -0.08 ? 0.78 : 1.0;
    const microVar = 0.94 + 0.10 * Math.sin(wx * 3.1 + wz * 2.9 + wy * 5.2 + seed);
    const aoMult = (1.0 - strataGroove * 0.16) * overhangAo * microVar;

    colors[i * 3] = Math.max(0.18, Math.min(1, tmpColor.r * aoMult));
    colors[i * 3 + 1] = Math.max(0.17, Math.min(1, tmpColor.g * aoMult));
    colors[i * 3 + 2] = Math.max(0.16, Math.min(1, tmpColor.b * aoMult));
  }

  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

// ── Master Stratified Cliff Outcrops Builder ──────────────────────────────────

/**
 * Builds the procedural Stratified Angular Cliff Outcrops flanking the outside of TempleTerraceBorder:
 * - `TempleCliffOutcrops_left` (1 merged Mesh, castShadow & receiveShadow = true, 100% watertight)
 * - `TempleCliffOutcrops_right` (1 merged Mesh, castShadow & receiveShadow = true, 100% watertight)
 * - `TempleCliffMossInstanced` (sparse olive crevice moss on top shelves, castShadow = false)
 * - `TempleCliffDryGrassInstanced` (sparse dry straw grass tufts in sunny rock joints, castShadow = false)
 * - `TempleCliffScreeInstanced` (angular rubble/scree reusing TempleRuinsKit geometry, castShadow = false)
 */
export function createTempleCliffOutcrops(
  options: TempleCliffOutcropsOptions = {},
): THREE.Group {
  const seed = options.seed ?? 711;
  const highFx = options.highFx ?? true;
  const tracker = options.tracker;
  const cliffMat = createStratifiedCliffMaterial(highFx, tracker);
  const mossMat = createCliffMossMaterial(tracker);
  const dryGrassMat = createDryGrassMaterial(tracker);
  if (options.materialsSpec) {
    applyMaterialPatch(cliffMat, options.materialsSpec.cliffOutcrops);
    applyMaterialPatch(mossMat, options.materialsSpec.courtyardMoss);
    applySurfaceOverlayToMaterial(cliffMat, options.materialsSpec.surfaceOverlay, 'cliff');
  }
  const pillarMats = options.pillarMaterials ?? createTemplePillarMaterials(highFx, tracker);

  const root = new THREE.Group();
  root.name = 'TempleCliffOutcrops';
  // Align local y = 0 strictly with TempleCourtyardFloor & TempleTerraceBorder surface
  root.position.set(0, ARENA_SURFACE_Y - 0.01, 0);

  const mossSpots: Array<{ x: number; y: number; z: number; rotY: number; scale: number }> = [];
  const grassSpots: Array<{ x: number; y: number; z: number; rotY: number; scale: number }> = [];
  const screeSpots: Array<{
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

  const buildSide = (
    sideName: 'left' | 'right',
    sideSign: -1 | 1,
    specs: ReadonlyArray<OutcropBlockSpec>,
    sideSeed: number,
  ) => {
    const rand = mulberry32(Math.floor(Math.abs(sideSeed) * 1000) + 3313);
    const parts: THREE.BufferGeometry[] = [];

    for (let idx = 0; idx < specs.length; idx += 1) {
      const sp = specs[idx];
      const blockGeo = createStratifiedOutcropBlock(sp, sideSign, sideSeed + idx * 17.3, highFx);
      parts.push(blockGeo);

      if (!sp.isUpperShelf) continue;

      // Top shelf elevation right near the terrace border edge (inner ledge step)
      const shelfY = Math.min(0.10, sp.topY - 0.02);
      const innerEdgeX = sideSign * (TERRACE_FLANK_X + 0.45 + rand() * 0.55);

      // 1. Sparse crevice olive moss (1-2 small patches per upper shelf)
      const mossN = highFx ? 2 : 1;
      for (let m = 0; m < mossN; m += 1) {
        const mx = sideSign * (TERRACE_FLANK_X + 0.48 + rand() * (sp.width * 0.55));
        const mz = sp.z + (rand() - 0.5) * (sp.depth * 0.65);
        mossSpots.push({
          x: mx,
          y: shelfY + 0.012,
          z: mz,
          rotY: rand() * Math.PI * 2,
          scale: 0.65 + rand() * 0.55,
        });
      }

      // 2. Sparse dry straw grass tufts tucked into rock crevices & terrace seam (1-2 tufts per upper shelf)
      const grassN = highFx ? 2 : 1;
      for (let g = 0; g < grassN; g += 1) {
        const gx = g === 0 ? innerEdgeX : sideSign * (sp.outX + (rand() - 0.35) * sp.width * 0.42);
        const gz = sp.z + (rand() - 0.5) * (sp.depth * 0.72);
        grassSpots.push({
          x: gx,
          y: shelfY - 0.02,
          z: gz,
          rotY: rand() * Math.PI * 2,
          scale: 0.78 + rand() * 0.45,
        });
      }

      // 3. Angular scree & rock chips along shelf joints and terrace seam (2-3 per upper shelf)
      const screeN = highFx ? 3 : 2;
      for (let r = 0; r < screeN; r += 1) {
        const rx =
          r === 0
            ? sideSign * (TERRACE_FLANK_X + 0.36 + rand() * 0.34)
            : sideSign * (sp.outX + (rand() - 0.45) * sp.width * 0.55);
        const rz = sp.z + (rand() - 0.5) * (sp.depth * 0.72);
        const base = 0.065 + rand() * 0.095;
        const sx = base * (0.95 + rand() * 0.45);
        const sy = base * (0.48 + rand() * 0.30);
        const sz = base * (0.90 + rand() * 0.45);
        screeSpots.push({
          x: rx,
          y: shelfY - sy * (0.12 + rand() * 0.06),
          z: rz,
          rx: (rand() - 0.5) * 0.16,
          ry: rand() * Math.PI * 2,
          rz: (rand() - 0.5) * 0.16,
          sx,
          sy,
          sz,
        });
      }
    }

    const merged = mergeGeometries(parts, false);
    parts.forEach((p) => p.dispose());
    if (merged) {
      if (tracker) tracker.geo(merged);
      const mesh = new THREE.Mesh(merged, cliffMat);
      mesh.name = `TempleCliffOutcrops_${sideName}`;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      root.add(mesh);
    }
  };

  buildSide('left', -1, LEFT_OUTCROP_SPECS, seed);
  buildSide('right', 1, RIGHT_OUTCROP_SPECS, seed + 712);

  const dummy = new THREE.Object3D();

  // 1. Sparse Olive Crevice Moss InstancedMesh (castShadow = false)
  if (mossSpots.length > 0) {
    const mossGeo = new THREE.PlaneGeometry(0.42, 0.30, 1, 1);
    mossGeo.rotateX(-Math.PI * 0.5);
    if (tracker) tracker.geo(mossGeo);

    const mossMesh = new THREE.InstancedMesh(mossGeo, mossMat, mossSpots.length);
    mossMesh.name = 'TempleCliffMossInstanced';
    mossMesh.castShadow = false;
    mossMesh.receiveShadow = true;
    mossMesh.renderOrder = 2;

    for (let i = 0; i < mossSpots.length; i += 1) {
      const ms = mossSpots[i];
      dummy.position.set(ms.x, ms.y, ms.z);
      dummy.rotation.set(0, ms.rotY, 0);
      dummy.scale.setScalar(ms.scale);
      dummy.updateMatrix();
      mossMesh.setMatrixAt(i, dummy.matrix);
    }
    mossMesh.instanceMatrix.needsUpdate = true;
    root.add(mossMesh);
  }

  // 2. Sparse Dry Straw Grass Tufts InstancedMesh (castShadow = false)
  if (grassSpots.length > 0) {
    const grassGeo = createDryGrassTuftGeometry();
    if (tracker) tracker.geo(grassGeo);

    const grassMesh = new THREE.InstancedMesh(grassGeo, dryGrassMat, grassSpots.length);
    grassMesh.name = 'TempleCliffDryGrassInstanced';
    grassMesh.castShadow = false;
    grassMesh.receiveShadow = true;

    for (let i = 0; i < grassSpots.length; i += 1) {
      const gs = grassSpots[i];
      dummy.position.set(gs.x, gs.y, gs.z);
      dummy.rotation.set(0, gs.rotY, 0);
      dummy.scale.setScalar(gs.scale);
      dummy.updateMatrix();
      grassMesh.setMatrixAt(i, dummy.matrix);
    }
    grassMesh.instanceMatrix.needsUpdate = true;
    root.add(grassMesh);
  }

  // 3. Angular Scree Stones InstancedMesh reusing TempleRuinsKit angular rubble (castShadow = false)
  if (screeSpots.length > 0) {
    const screeGeo = createAngularRubbleGeometry(seed + 137, 0);
    if (tracker) tracker.geo(screeGeo);

    const screeMesh = new THREE.InstancedMesh(screeGeo, pillarMats.limestone, screeSpots.length);
    screeMesh.name = 'TempleCliffScreeInstanced';
    screeMesh.castShadow = false;
    screeMesh.receiveShadow = true;

    for (let i = 0; i < screeSpots.length; i += 1) {
      const sc = screeSpots[i];
      dummy.position.set(sc.x, sc.y, sc.z);
      dummy.rotation.set(sc.rx, sc.ry, sc.rz);
      dummy.scale.set(sc.sx, sc.sy, sc.sz);
      dummy.updateMatrix();
      screeMesh.setMatrixAt(i, dummy.matrix);
    }
    screeMesh.instanceMatrix.needsUpdate = true;
    root.add(screeMesh);
  }

  return root;
}
