import * as THREE from 'three';
import { ARENA_HALF_DEPTH, ARENA_HALF_WIDTH, ARENA_SURFACE_Y } from '../arenaSlotCoords';
import { TEMPLE_REAR_CLIFF_Z } from '../abandonedTempleConfig';
import { createFastNoiseTable, sampleFastFbm, sampleFastNoise2D } from './fastNoise';
import {
  createTemplePillarMaterials,
  type TemplePillarMaterials,
} from './TemplePillar';
import { TEMPLE_RUINS_KIT_PLACEMENTS } from './TempleRuinsKit';
import {
  mulberry32,
  TEMPLE_RUIN_PLACEMENTS,
  type TempleResourceTracker,
} from './types';
import type { TempleMaterialsThemeSpec } from './themes/types';
import { applyMaterialPatch, applySurfaceOverlayToMaterial } from './themes/surfaceShaders';

export interface TempleCourtyardFloorOptions {
  /** Deterministic seed for running-bond stone widths, micro-tilt, colors, and sparse grass tufts. */
  seed?: number;
  /** Higher texture resolution & flagstone/tuft detail when true (default true). */
  highFx?: boolean;
  /** Optional shared limestone & antique gold materials from TemplePillar.ts. */
  pillarMaterials?: TemplePillarMaterials;
  /** Optional Theme Pack material & surface-overlay overrides. */
  materialsSpec?: TempleMaterialsThemeSpec;
  /** Optional resource tracker for unified arena disposal. */
  tracker?: TempleResourceTracker;
}

export interface TempleCourtyardMaterials {
  courtyardLimestone: THREE.MeshStandardMaterial;
  copingLimestone: THREE.MeshStandardMaterial;
  mortarSand: THREE.MeshStandardMaterial;
  antiqueGold: THREE.MeshStandardMaterial;
  grassTuft: THREE.MeshStandardMaterial;
  textures: THREE.Texture[];
  dispose: () => void;
}

// ── Warm Limestone Flagstone Palette & Bounds ─────────────────────────────────

const SLAB_PALETTE = [
  new THREE.Color('#e2d8c5'), // Warm cream
  new THREE.Color('#d4c6ae'), // Light sand
  new THREE.Color('#c8bba5'), // Warm gray-cream
  new THREE.Color('#c2b6a2'), // Soft warm stone (reduced dark-tile contrast)
] as const;

const MOSS_SHADES = [
  new THREE.Color('#d8e2c4'), // Subtle tint multiplier over #556c3a olive moss texture
  new THREE.Color('#e4eccf'),
  new THREE.Color('#cbd6b8'),
] as const;

// Foreground ruin cluster footprints (from TempleRuinsKit.ts) for Soft Contact AO grounding on flagstones
const FALLEN_DEBRIS_AO_SPOTS: ReadonlyArray<{ x: number; z: number; radius: number }> =
  TEMPLE_RUINS_KIT_PLACEMENTS.map((p) => ({ x: p.x, z: p.z, radius: p.footprintRadius }));

// Outer edge of AntiqueBronzeBorderFrame in TempleFloorAndCliff.ts
const BORDER_OUTER_X = ARENA_HALF_WIDTH + 0.25; // ~5.38
const BORDER_OUTER_Z = ARENA_HALF_DEPTH + 0.25; // ~3.83

// Inner Coping Border sits right outside AntiqueBronzeBorderFrame
const COPING_WIDTH = 0.34;
const COPING_OUTER_X = BORDER_OUTER_X + COPING_WIDTH; // ~5.72
const COPING_OUTER_Z = BORDER_OUTER_Z + COPING_WIDTH; // ~4.17

// ── Procedural Texture Synthesis (Softened Limestone, Sand Mortar, Grass Tuft) ─

function canUseCanvas2D(): boolean {
  if (typeof document === 'undefined') return false;
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) return false;
  return true;
}

function configureTexture(
  tex: THREE.Texture,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1,
): THREE.Texture {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createSolidFallback(r: number, g: number, b: number, isColor: boolean): THREE.DataTexture {
  const tex = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1, THREE.RGBAFormat);
  return configureTexture(tex, isColor) as THREE.DataTexture;
}

interface CourtyardLimestoneTextureSet {
  map: THREE.Texture;
  bumpMap: THREE.Texture;
  roughnessMap: THREE.Texture;
}

const courtyardStoneCache = new Map<string, CourtyardLimestoneTextureSet>();
const mortarSandCache = new Map<string, THREE.Texture>();
let cachedFlatMossTex: THREE.Texture | null = null;

export function disposeTempleCourtyardTextureCache(): void {
  for (const set of courtyardStoneCache.values()) {
    set.map.dispose();
    set.bumpMap.dispose();
    set.roughnessMap.dispose();
  }
  courtyardStoneCache.clear();
  for (const tex of mortarSandCache.values()) {
    tex.dispose();
  }
  mortarSandCache.clear();
  cachedFlatMossTex?.dispose();
  cachedFlatMossTex = null;
}

/**
 * Synthesizes 512x512 seamless softened Courtyard Limestone PBR maps (ZERO grid lines):
 * - Gentle travertine grain, warm sand dust, 2-3 fine hairline cracks
 * - Foot-worn roughnessMap: smoother center (~0.82) -> rougher edges (~0.94)
 */
function createSoftenedCourtyardLimestoneTextures(
  size = 512,
  seed = 151,
): CourtyardLimestoneTextureSet {
  const hasCanvas = canUseCanvas2D();
  const cacheKey = `${size}_${seed}_${hasCanvas ? 1 : 0}`;
  const cached = courtyardStoneCache.get(cacheKey);
  if (cached) return cached;

  if (!hasCanvas) {
    const fb: CourtyardLimestoneTextureSet = {
      map: createSolidFallback(238, 232, 220, true),
      bumpMap: createSolidFallback(128, 128, 128, false),
      roughnessMap: createSolidFallback(224, 224, 224, false),
    };
    courtyardStoneCache.set(cacheKey, fb);
    return fb;
  }

  const aCanvas = document.createElement('canvas');
  const bCanvas = document.createElement('canvas');
  const rCanvas = document.createElement('canvas');
  aCanvas.width = bCanvas.width = rCanvas.width = size;
  aCanvas.height = bCanvas.height = rCanvas.height = size;

  const aCtx = aCanvas.getContext('2d');
  const bCtx = bCanvas.getContext('2d');
  const rCtx = rCanvas.getContext('2d');
  if (!aCtx || !bCtx || !rCtx) {
    return {
      map: createSolidFallback(238, 232, 220, true),
      bumpMap: createSolidFallback(128, 128, 128, false),
      roughnessMap: createSolidFallback(224, 224, 224, false),
    };
  }

  const aImg = aCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const aData = aImg.data;
  const bData = bImg.data;
  const rData = rImg.data;

  const lutA = createFastNoiseTable(64, seed);
  const lutB = createFastNoiseTable(64, seed + 137);
  const lutPore = createFastNoiseTable(64, seed + 277);

  // Neutral bright warm base (~#ede8de) so per-slab setColorAt (#d8ceba..#b8afa0) tints cleanly without double-darkening
  const baseR = 238;
  const baseG = 234;
  const baseB = 226;

  for (let y = 0; y < size; y += 1) {
    const v = y / size;
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const idx = (y * size + x) * 4;

      // Horizontal Travertine sedimentary banding + gentle mineral blotches & sand dust
      const travertineBand = sampleFastFbm(lutA, u * 0.45, v * 2.6, 4, 3);
      const macro = sampleFastFbm(lutA, u, v, 4, 4);
      const blotch = sampleFastFbm(lutB, u + 0.43, v + 0.27, 4, 3);
      const fine = sampleFastFbm(lutA, u + 0.19, v + 0.61, 16, 3);
      const dust = sampleFastFbm(lutB, u + 0.31, v + 0.17, 6, 3);
      const pore = sampleFastNoise2D(lutPore, u * 42, v * 28, 42, 42);
      const poreMask = pore < 0.14 ? (0.14 - pore) / 0.14 : 0;

      const delta =
        (travertineBand - 0.5) * 18 +
        (macro - 0.5) * 16 +
        (blotch - 0.5) * 14 +
        (fine - 0.5) * 10 -
        Math.max(0, dust - 0.50) * 16 -
        poreMask * 14;

      aData[idx] = Math.max(0, Math.min(255, Math.round(baseR + delta)));
      aData[idx + 1] = Math.max(0, Math.min(255, Math.round(baseG + delta * 0.96)));
      aData[idx + 2] = Math.max(0, Math.min(255, Math.round(baseB + delta * 0.90)));
      aData[idx + 3] = 255;

      // Soft travertine relief for bumpScale ~0.032 (zero harsh edge darkening)
      const bVal = Math.max(
        0,
        Math.min(255, Math.round(134 + (travertineBand - 0.5) * 38 + (macro - 0.5) * 36 + (fine - 0.5) * 30 - poreMask * 44)),
      );
      bData[idx] = bData[idx + 1] = bData[idx + 2] = bVal;
      bData[idx + 3] = 255;

      // Foot-worn roughness: smoother center (~0.82) -> slightly rougher edges (~0.92)
      const edgeDist = Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) * 2.0;
      const wornFactor = edgeDist * edgeDist;
      const rough01 = Math.max(
        0.82,
        Math.min(0.93, 0.82 + wornFactor * 0.06 + (1 - macro) * 0.03 + poreMask * 0.02),
      );
      const rByte = Math.round(rough01 * 255);
      rData[idx] = rData[idx + 1] = rData[idx + 2] = rByte;
      rData[idx + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  // Draw 1 subtle hairline crack confined to a ~15% patch so only ~15% of UV-offset slabs display a crack
  const rng = mulberry32(seed * 71 + 19);
  const cx = size * 0.24;
  const cy = size * 0.30;
  let tx = cx;
  let ty = cy;
  let ta = rng() * Math.PI * 2;
  const crackPts: Array<[number, number]> = [[tx, ty]];
  for (let s = 0; s < 7; s += 1) {
    ta += (rng() - 0.5) * 0.75;
    tx += Math.cos(ta) * size * 0.018;
    ty += Math.sin(ta) * size * 0.018;
    crackPts.push([tx, ty]);
  }
  const strokePts = (ctx: CanvasRenderingContext2D, color: string, width: number) => {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(crackPts[0][0], crackPts[0][1]);
    for (let i = 1; i < crackPts.length; i += 1) {
      ctx.lineTo(crackPts[i][0], crackPts[i][1]);
    }
    ctx.stroke();
    ctx.restore();
  };
  strokePts(aCtx, 'rgba(104, 94, 80, 0.32)', 1.0);
  strokePts(bCtx, 'rgba(54, 54, 54, 0.55)', 1.2);
  strokePts(rCtx, 'rgba(236, 236, 236, 0.65)', 1.2);

  const result: CourtyardLimestoneTextureSet = {
    map: configureTexture(new THREE.CanvasTexture(aCanvas), true, 1, 1),
    bumpMap: configureTexture(new THREE.CanvasTexture(bCanvas), false, 1, 1),
    roughnessMap: configureTexture(new THREE.CanvasTexture(rCanvas), false, 1, 1),
  };
  courtyardStoneCache.set(cacheKey, result);
  return result;
}

/**
 * Synthesizes 256x256 bright warm sand mortar bed texture (#ded3be) softened ~25-30% closer to stone tone so seams blend smoothly.
 */
function createMortarSandTexture(size = 256, seed = 211): THREE.Texture {
  const hasCanvas = canUseCanvas2D();
  const cacheKey = `${size}_${seed}_${hasCanvas ? 1 : 0}`;
  const cached = mortarSandCache.get(cacheKey);
  if (cached) return cached;

  if (!hasCanvas) {
    const fb = createSolidFallback(222, 211, 190, true); // #ded3be
    mortarSandCache.set(cacheKey, fb);
    return fb;
  }

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return createSolidFallback(222, 211, 190, true);

  const img = ctx.createImageData(size, size);
  const d = img.data;
  const lut = createFastNoiseTable(64, seed);
  // Soft warm sand #ded3be -> (222, 211, 190) closer to travertine slab value
  for (let y = 0; y < size; y += 1) {
    const v = y / size;
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const idx = (y * size + x) * 4;
      const n1 = sampleFastFbm(lut, u, v, 8, 3);
      const grit = sampleFastNoise2D(lut, u * 48, v * 48, 48, 48);
      const delta = (n1 - 0.5) * 12 + (grit - 0.5) * 8;
      d[idx] = Math.max(0, Math.min(255, Math.round(222 + delta)));
      d[idx + 1] = Math.max(0, Math.min(255, Math.round(211 + delta * 0.96)));
      d[idx + 2] = Math.max(0, Math.min(255, Math.round(190 + delta * 0.92)));
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = configureTexture(new THREE.CanvasTexture(canvas), true, 12, 10);
  mortarSandCache.set(cacheKey, tex);
  return tex;
}

/**
 * Synthesizes 128x128 Alpha-Cutout flat organic olive moss patch texture (#556c3a, zero spiky grass blades).
 */
function createFlatMossPatchTexture(size = 128): THREE.Texture {
  if (cachedFlatMossTex) return cachedFlatMossTex;
  if (!canUseCanvas2D()) {
    const tex = new THREE.DataTexture(new Uint8Array([85, 108, 58, 255]), 1, 1, THREE.RGBAFormat);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    cachedFlatMossTex = tex;
    return tex;
  }

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const tex = new THREE.DataTexture(new Uint8Array([85, 108, 58, 255]), 1, 1, THREE.RGBAFormat);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  ctx.clearRect(0, 0, size, size);
  const s = size / 128;
  const rand = mulberry32(4321);

  // Soft irregular overlapping moss cushions in muted olive (#4c6134 -> #556c3a -> #637b45)
  for (let m = 0; m < 18; m += 1) {
    const ang = rand() * Math.PI * 2;
    const rad = rand() * 34 * s;
    const mx = 64 * s + Math.cos(ang) * rad;
    const my = 64 * s + Math.sin(ang) * rad * 0.72;
    const rx = (12 + rand() * 16) * s;
    const ry = (9 + rand() * 13) * s;
    const shades = ['#4c6134', '#556c3a', '#5f7742'];
    ctx.fillStyle = shades[m % shades.length];
    ctx.beginPath();
    ctx.ellipse(mx, my, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // Tiny organic moss speckles around the outer rim
  for (let d = 0; d < 24; d += 1) {
    const ang = rand() * Math.PI * 2;
    const rad = (24 + rand() * 32) * s;
    const dx = 64 * s + Math.cos(ang) * rad;
    const dy = 64 * s + Math.sin(ang) * rad * 0.75;
    ctx.fillStyle = d % 2 === 0 ? '#556c3a' : '#637b45';
    ctx.beginPath();
    ctx.arc(dx, dy, (2.2 + rand() * 3.5) * s, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  cachedFlatMossTex = tex;
  return tex;
}

export function warmTempleCourtyardTextures(highFx = true): void {
  createSoftenedCourtyardLimestoneTextures(highFx ? 512 : 256);
  createMortarSandTexture(highFx ? 256 : 128);
  createFlatMossPatchTexture(128);
}

export function createTempleCourtyardMaterials(
  highFx = true,
  pillarMaterials?: TemplePillarMaterials,
  tracker?: TempleResourceTracker,
): TempleCourtyardMaterials {
  const ownedPillarMats = !pillarMaterials;
  const pMats = pillarMaterials ?? createTemplePillarMaterials(highFx, tracker);

  const stoneTex = createSoftenedCourtyardLimestoneTextures(highFx ? 512 : 256);
  const sandTex = createMortarSandTexture(highFx ? 256 : 128);
  const grassTex = createFlatMossPatchTexture(128);
  const textures = [stoneTex.map, stoneTex.bumpMap, stoneTex.roughnessMap, sandTex, grassTex];

  const courtyardLimestone = new THREE.MeshStandardMaterial({
    color: '#ffffff', // Driven by per-slab setColorAt (#e2d8c5..#b5a996) + Focus Vignette + Contact AO
    map: stoneTex.map,
    bumpMap: stoneTex.bumpMap,
    bumpScale: 0.032, // Soft travertine relief so outer floor never competes with center board
    roughnessMap: stoneTex.roughnessMap,
    roughness: 1.0, // Multiplied by roughnessMap (0.82 center .. 0.93 edges)
    metalness: 0.02,
    envMapIntensity: 0.55,
  });

  // Inject per-instance UV offset so no two flagstones repeat the same grain/cracks
  courtyardLimestone.customProgramCacheKey = () => 'courtyard-flagstone-uv-offset';
  courtyardLimestone.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec2 aUvOffset;`,
      )
      .replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
#ifdef USE_UV
  vMapUv += aUvOffset;
#endif
#ifdef USE_BUMPMAP
  vBumpMapUv += aUvOffset;
#endif
#ifdef USE_ROUGHNESSMAP
  vRoughnessMapUv += aUvOffset;
#endif`,
      );
  };

  // Warm limestone coping material reusing stoneTex maps (zero extra VRAM) to harmonize with pillars & avoid stark white border
  const copingLimestone = new THREE.MeshStandardMaterial({
    color: '#d2c7b1', // Within #cfc4ae - #d5cab5 warm limestone range
    map: stoneTex.map,
    bumpMap: stoneTex.bumpMap,
    bumpScale: 0.032,
    roughness: 0.85,
    metalness: 0.02,
    envMapIntensity: 0.50,
  });

  const mortarSand = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: sandTex,
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0.35,
  });
  mortarSand.customProgramCacheKey = () => 'courtyard-mortar-vignette';
  mortarSand.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec2 vCourtyardXZ;`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
vCourtyardXZ = (modelMatrix * vec4(transformed, 1.0)).xz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec2 vCourtyardXZ;`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
{
  float dx = max(0.0, abs(vCourtyardXZ.x) - 5.38);
  float dz = max(0.0, abs(vCourtyardXZ.y) - 3.83);
  float dist = length(vec2(dx, dz));
  float normDist = clamp(dist / 5.6, 0.0, 1.0);
  float handBoost = smoothstep(3.8, 7.2, vCourtyardXZ.y) * 0.055;
  float vignette = 1.0 - (normDist * 0.145 + handBoost);
  diffuseColor.rgb *= vignette;
}`,
      );
  };

  const grassTuft = new THREE.MeshStandardMaterial({
    map: grassTex,
    color: '#ffffff',
    alphaTest: 0.5,
    side: THREE.DoubleSide,
    roughness: 0.9,
    metalness: 0.0,
    emissive: '#131d0d',
    emissiveIntensity: 0.08,
  });

  if (tracker) {
    // Cached procedural textures persist across matches; only track per-instance materials
    tracker.mat(courtyardLimestone);
    tracker.mat(copingLimestone);
    tracker.mat(mortarSand);
    tracker.mat(grassTuft);
  }

  return {
    courtyardLimestone,
    copingLimestone,
    mortarSand,
    antiqueGold: pMats.antiqueGold,
    grassTuft,
    textures,
    dispose: () => {
      textures.forEach((t) => t.dispose());
      courtyardLimestone.dispose();
      copingLimestone.dispose();
      mortarSand.dispose();
      grassTuft.dispose();
      if (ownedPillarMats) pMats.dispose();
    },
  };
}

// ── Geometry Helpers ──────────────────────────────────────────────────────────

function createRoundedRectShape(width: number, depth: number, cornerRadius: number): THREE.Shape {
  const hw = width * 0.5;
  const hd = depth * 0.5;
  const r = Math.min(cornerRadius, hw * 0.4, hd * 0.4);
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

/**
 * Creates a unit 1x1 beveled rounded-corner flagstone whose top surface sits cleanly at y = 0.
 */
function createBeveledFlagstoneGeometry(): THREE.BufferGeometry {
  // Ultra-shallow gently sloped bevel (0.005 deep) meeting the warm sand mortar bed at y = -0.0045 -> soft blended seams!
  const bevelSize = 0.015;
  const bevelThickness = 0.005;
  const coreHeight = 0.022;
  const innerSize = 1.0 - bevelSize * 2;
  const shape = createRoundedRectShape(innerSize, innerSize, 0.055);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: coreHeight,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments: 2,
    curveSegments: 4,
  });
  // ExtrudeGeometry runs along +Z; rotate -90 deg X so extrusion runs +Y, then shift top face to y = 0
  geo.rotateX(-Math.PI * 0.5);
  const totalTop = coreHeight + bevelThickness;
  geo.translate(0, -totalTop, 0);

  // Normalize top-down UVs neatly into [0..1]
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i += 1) {
    uv.setXY(i, pos.getX(i) + 0.5, pos.getZ(i) + 0.5);
  }
  return geo;
}

/**
 * Returns the outer courtyard half-width at a given world Z coordinate, matching the organic cliff rim.
 */
function courtyardHalfWidthAtZ(z: number): number {
  if (z <= -3.7) return 7.15;
  if (z <= -2.2) return THREE.MathUtils.lerp(7.15, 7.85, (z + 3.7) / 1.5);
  if (z <= -0.8) return THREE.MathUtils.lerp(7.85, 8.55, (z + 2.2) / 1.4);
  if (z <= 0.4) return THREE.MathUtils.lerp(8.55, 9.15, (z + 0.8) / 1.2);
  if (z <= 1.7) return THREE.MathUtils.lerp(9.15, 10.35, (z - 0.4) / 1.3);
  if (z <= 3.6) return THREE.MathUtils.lerp(10.35, 11.4, (z - 1.7) / 1.9);
  if (z <= 6.2) return THREE.MathUtils.lerp(11.4, 16.0, (z - 3.6) / 2.6);
  return 17.3;
}

/**
 * Builds the sandy mortar bed polygon matching the exact outer terrace silhouette (extending to z = +14.8, x = +-17.5).
 */
function createMortarBedGeometry(): THREE.BufferGeometry {
  const rearY = -TEMPLE_REAR_CLIFF_Z; // +3.76
  const shape = new THREE.Shape();
  shape.moveTo(-17.5, -14.8);
  shape.lineTo(17.5, -14.8);
  shape.lineTo(16.2, -6.2);
  shape.lineTo(11.4, -3.6);
  shape.lineTo(10.35, -1.7);
  shape.lineTo(9.15, -0.35);
  shape.lineTo(8.55, 0.85);
  shape.lineTo(7.85, 2.25);
  shape.lineTo(7.20, rearY + 0.08);
  shape.lineTo(4.0, rearY + 0.10);
  shape.lineTo(1.85, rearY - 0.04);
  shape.lineTo(-1.85, rearY - 0.04);
  shape.lineTo(-4.0, rearY + 0.10);
  shape.lineTo(-7.20, rearY + 0.08);
  shape.lineTo(-7.85, 2.25);
  shape.lineTo(-8.55, 0.85);
  shape.lineTo(-9.15, -0.35);
  shape.lineTo(-10.35, -1.7);
  shape.lineTo(-11.4, -3.6);
  shape.lineTo(-16.2, -6.2);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.42,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.05,
    bevelSegments: 1,
  });
  geo.rotateX(-Math.PI * 0.5);
  // Ultra-shallow mortar bed at local y = -0.0045 (fills seams with warm #ded3be sand right beneath the beveled edges!)
  geo.translate(0, -0.4545, 0);

  // World-space planar UV projection for uniform sand grain
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i += 1) {
    uv.setXY(i, pos.getX(i) * 0.18, pos.getZ(i) * 0.18);
  }
  return geo;
}

/**
 * Builds a flat ground-hugging moss patch geometry lying flush on XZ (zero spiky upright blades).
 */
function createFlatMossGeometry(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(0.42, 0.32, 1, 1);
  geo.rotateX(-Math.PI * 0.5);
  return geo;
}

/**
 * Creates a hollow beveled rectangular coping frame or inlaid gold strip around the playable board.
 */
function createPerimeterFrameGeometry(
  innerHalfX: number,
  innerHalfZ: number,
  outerHalfX: number,
  outerHalfZ: number,
  thickness: number,
  topY: number,
  bevelSize: number,
  bevelThickness: number,
): THREE.BufferGeometry {
  const shape = createRoundedRectShape(outerHalfX * 2, outerHalfZ * 2, 0.16);
  const hole = createRoundedRectShape(innerHalfX * 2, innerHalfZ * 2, 0.10);
  shape.holes.push(hole);

  const coreH = Math.max(0.01, thickness - bevelThickness * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: coreH,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments: 2,
    curveSegments: 5,
  });
  geo.rotateX(-Math.PI * 0.5);
  geo.translate(0, topY - (coreH + bevelThickness), 0);

  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i += 1) {
    uv.setXY(i, pos.getX(i) * 0.45, pos.getZ(i) * 0.45);
  }
  return geo;
}

// ── Public Courtyard Floor Builder ────────────────────────────────────────────

/**
 * Builds the complete Procedural Temple Courtyard Floor (~5 Draw Calls total):
 * 1. `OuterCourtyardTerrace` — Warm sandy mortar bed (#b8a98e, y = -0.025) extending to viewport edges
 * 2. `TempleCourtyardFlagstones` — Running-bond/Ashlar beveled InstancedMesh flagstones with focus vignette
 * 3. `TempleCourtyardCopingStone` — Low rounded limestone coping border around the central board
 * 4. `TempleCourtyardCopingGold` — Embedded parallel Antique Gold trim inlay strip
 * 5. `TempleCourtyardGrassTufts` — Sparse olive grass/moss tufts around ruins & rims (clean hand zone)
 *
 * Local y = 0 aligns strictly with the courtyard surface (mounted at ARENA_SURFACE_Y - 0.01).
 */
export function createTempleCourtyardFloor(
  options: TempleCourtyardFloorOptions = {},
): THREE.Group {
  const seed = options.seed ?? 307;
  const highFx = options.highFx ?? true;
  const tracker = options.tracker;
  const mats = createTempleCourtyardMaterials(highFx, options.pillarMaterials, tracker);
  if (options.materialsSpec) {
    applyMaterialPatch(mats.courtyardLimestone, options.materialsSpec.courtyardLimestone);
    applyMaterialPatch(mats.copingLimestone, options.materialsSpec.courtyardCoping);
    applyMaterialPatch(mats.mortarSand, options.materialsSpec.courtyardMortar);
    applyMaterialPatch(mats.grassTuft, options.materialsSpec.courtyardMoss);
    applySurfaceOverlayToMaterial(
      mats.courtyardLimestone,
      options.materialsSpec.surfaceOverlay,
      'courtyard',
    );
    applySurfaceOverlayToMaterial(
      mats.copingLimestone,
      options.materialsSpec.surfaceOverlay,
      'courtyard',
    );
    applySurfaceOverlayToMaterial(
      mats.mortarSand,
      options.materialsSpec.surfaceOverlay,
      'courtyard',
    );
  }
  const rand = mulberry32(Math.floor(Math.abs(seed) * 1000) + 1777);

  const group = new THREE.Group();
  group.name = 'TempleCourtyardFloor';
  // Align local y = 0 cleanly with the temple courtyard elevation (ARENA_SURFACE_Y - 0.01)
  group.position.set(0, ARENA_SURFACE_Y - 0.01, 0);

  // ── 1. Mortar / Sand Bed (y = -0.025) ──
  const mortarGeo = createMortarBedGeometry();
  if (tracker) tracker.geo(mortarGeo);
  const mortarMesh = new THREE.Mesh(mortarGeo, mats.mortarSand);
  mortarMesh.name = 'OuterCourtyardTerrace';
  mortarMesh.receiveShadow = true;
  mortarMesh.castShadow = false;
  group.add(mortarMesh);

  // ── 2. Running-Bond / Ashlar Instanced Flagstones with Focus Vignette ──
  interface SlabSample {
    x: number;
    y: number;
    z: number;
    w: number;
    d: number;
    rx: number;
    ry: number;
    rz: number;
    color: THREE.Color;
    uvOffX: number;
    uvOffY: number;
  }

  const slabs: SlabSample[] = [];
  const jointCrevices: Array<{ x: number; z: number }> = [];
  const gap = 0.015; // Tight softened sandy mortar seam blending gently under hand cards
  const zMin = -3.82;
  const zMax = highFx ? 13.8 : 11.4;
  let curZ = zMin;
  let rowIdx = 0;

  // Deterministic varied ashlar width multipliers: short (0.65x), medium (1.0x), long (1.45x)
  const ASHLAR_WIDTH_TIERS = [0.65, 1.45, 1.0, 0.68, 1.42, 1.02] as const;

  const allContactAoSpots = [...TEMPLE_RUIN_PLACEMENTS, ...FALLEN_DEBRIS_AO_SPOTS];

  while (curZ < zMax) {
    // Larger overall slabs (+25%) to dramatically reduce seam lines beneath player hand cards
    const farForeground = curZ > 5.8;
    const baseUnit = farForeground ? 1.52 : (highFx ? 1.18 : 1.32);
    const rowDepth = farForeground
      ? 1.38 + rand() * 0.36
      : (highFx ? 0.90 + rand() * 0.28 : 1.08 + rand() * 0.28);
    const zCenter = curZ + rowDepth * 0.5;
    const halfSpanX = courtyardHalfWidthAtZ(zCenter);

    // Running-bond stagger: irregular row offset so vertical joints never line up
    const stagger = ((rowIdx * 0.618) % 1.0) * baseUnit * 1.15;
    let curX = -halfSpanX - stagger;
    let colIdx = 0;
    let prevTier = -1;

    while (curX < halfSpanX) {
      let tierIdx = (rowIdx * 5 + colIdx * 3 + Math.floor(rand() * 3)) % ASHLAR_WIDTH_TIERS.length;
      if (tierIdx === prevTier) tierIdx = (tierIdx + 1) % ASHLAR_WIDTH_TIERS.length;
      prevTier = tierIdx;
      const tierMult = ASHLAR_WIDTH_TIERS[tierIdx];
      const slabW = baseUnit * tierMult * (0.95 + rand() * 0.10);
      const xCenter = curX + slabW * 0.5;
      const jointX = curX + slabW + gap * 0.5;
      curX += slabW + gap;
      colIdx += 1;

      // Skip slabs outside the organic courtyard cliff rim
      if (Math.abs(xCenter) - slabW * 0.35 > halfSpanX) continue;

      // Skip slabs inside the central board + coping border footprint
      const insideBoardX = Math.abs(xCenter) < COPING_OUTER_X - slabW * 0.18;
      const insideBoardZ = Math.abs(zCenter) < COPING_OUTER_Z - rowDepth * 0.18;
      if (insideBoardX && insideBoardZ) continue;

      // Clamp slab edges cleanly against the coping border so no slab pokes into the playable board
      let adjW = slabW;
      let adjX = xCenter;
      if (Math.abs(zCenter) < COPING_OUTER_Z - 0.05) {
        const innerEdge = xCenter > 0 ? xCenter - slabW * 0.5 : xCenter + slabW * 0.5;
        if (xCenter > 0 && innerEdge < COPING_OUTER_X + gap * 0.5) {
          const trim = COPING_OUTER_X + gap * 0.5 - innerEdge;
          adjW -= trim;
          adjX += trim * 0.5;
        } else if (xCenter < 0 && innerEdge > -(COPING_OUTER_X + gap * 0.5)) {
          const trim = innerEdge + (COPING_OUTER_X + gap * 0.5);
          adjW -= trim;
          adjX -= trim * 0.5;
        }
        if (adjW < 0.32) continue;
      }

      // Record real joint intersection between slabs for nestled flat olive moss placement
      jointCrevices.push({ x: jointX, z: curZ + rowDepth + gap * 0.5 });

      // 1. Focus Vignette synced with mortarSand shader (15-20% outer & foreground hand-zone darkening)
      const dx = Math.max(0, Math.abs(adjX) - BORDER_OUTER_X);
      const dz = Math.max(0, Math.abs(zCenter) - BORDER_OUTER_Z);
      const dist = Math.hypot(dx, dz);
      const normDist = Math.min(1, dist / 5.6);
      const handZoneBoost = zCenter > 3.8 ? Math.min(1, (zCenter - 3.8) / 3.4) * 0.055 : 0;
      const vignetteFactor = 1.0 - (normDist * 0.145 + handZoneBoost);

      // 2. Soft Contact AO Tinting near pillar bases, archways, braziers, fallen ruins & board coping edge
      let contactAo = 1.0;
      if (dist < 0.85) {
        contactAo -= (1.0 - dist / 0.85) * 0.05;
      }
      for (let ri = 0; ri < allContactAoSpots.length; ri += 1) {
        const spot = allContactAoSpots[ri];
        const rDist = Math.hypot(adjX - spot.x, zCenter - spot.z);
        const aoRadius = spot.radius + 0.95;
        if (rDist < aoRadius) {
          const k = 1.0 - rDist / aoRadius;
          contactAo -= k * k * 0.10;
        }
      }
      contactAo = Math.max(0.84, contactAo);

      // 3. Rich distinct warm per-slab variation (#e2d8c5, #d4c6ae, #c3b6a0, #b5a996)
      const baseSwatch = SLAB_PALETTE[Math.floor(rand() * SLAB_PALETTE.length)];
      const accentSwatch = SLAB_PALETTE[Math.floor(rand() * SLAB_PALETTE.length)];
      const color = baseSwatch
        .clone()
        .lerp(accentSwatch, rand() * 0.22)
        .multiplyScalar(vignetteFactor * contactAo);

      slabs.push({
        x: adjX,
        y: (rand() - 0.5) * 0.006, // Ultra-subtle +/-0.003 relief so edges stay flush with shallow sand bed
        z: zCenter,
        w: adjW,
        d: rowDepth,
        rx: (rand() - 0.5) * 0.005,
        ry: rand() > 0.5 ? Math.PI : 0, // 180 deg flip breaks texture orientation
        rz: (rand() - 0.5) * 0.005,
        color,
        uvOffX: rand(),
        uvOffY: rand(),
      });
    }

    curZ += rowDepth + gap;
    rowIdx += 1;
  }

  const slabGeo = createBeveledFlagstoneGeometry();
  const uvOffsets = new Float32Array(slabs.length * 2);
  for (let i = 0; i < slabs.length; i += 1) {
    uvOffsets[i * 2] = slabs[i].uvOffX;
    uvOffsets[i * 2 + 1] = slabs[i].uvOffY;
  }
  slabGeo.setAttribute('aUvOffset', new THREE.InstancedBufferAttribute(uvOffsets, 2));
  if (tracker) tracker.geo(slabGeo);

  const flagstoneMesh = new THREE.InstancedMesh(slabGeo, mats.courtyardLimestone, slabs.length);
  flagstoneMesh.name = 'TempleCourtyardFlagstones';
  flagstoneMesh.receiveShadow = true;
  flagstoneMesh.castShadow = false;

  const dummy = new THREE.Object3D();
  for (let i = 0; i < slabs.length; i += 1) {
    const s = slabs[i];
    dummy.position.set(s.x, s.y, s.z);
    dummy.rotation.set(s.rx, s.ry, s.rz);
    dummy.scale.set(s.w, 1.0, s.d);
    dummy.updateMatrix();
    flagstoneMesh.setMatrixAt(i, dummy.matrix);
    flagstoneMesh.setColorAt(i, s.color);
  }
  flagstoneMesh.instanceMatrix.needsUpdate = true;
  if (flagstoneMesh.instanceColor) flagstoneMesh.instanceColor.needsUpdate = true;
  group.add(flagstoneMesh);

  // ── 3. Inner Coping Border + Embedded Antique Gold Trim Inlay ──
  const copingGeo = createPerimeterFrameGeometry(
    BORDER_OUTER_X - 0.02,
    BORDER_OUTER_Z - 0.02,
    COPING_OUTER_X,
    COPING_OUTER_Z,
    0.075,
    0.012,
    0.022,
    0.014,
  );
  if (tracker) tracker.geo(copingGeo);
  const copingMesh = new THREE.Mesh(copingGeo, mats.copingLimestone);
  copingMesh.name = 'TempleCourtyardCopingStone';
  copingMesh.receiveShadow = true;
  copingMesh.castShadow = false;
  group.add(copingMesh);

  // Parallel thin Antique Gold inlay strip running cleanly along the center of the coping border
  const goldMidX = (BORDER_OUTER_X + COPING_OUTER_X) * 0.5;
  const goldMidZ = (BORDER_OUTER_Z + COPING_OUTER_Z) * 0.5;
  const goldHalfStrip = 0.024;
  const copingGoldGeo = createPerimeterFrameGeometry(
    goldMidX - goldHalfStrip,
    goldMidZ - goldHalfStrip,
    goldMidX + goldHalfStrip,
    goldMidZ + goldHalfStrip,
    0.022,
    0.017,
    0.005,
    0.004,
  );
  if (tracker) tracker.geo(copingGoldGeo);
  const copingGoldMesh = new THREE.Mesh(copingGoldGeo, mats.antiqueGold);
  copingGoldMesh.name = 'TempleCourtyardCopingGold';
  copingGoldMesh.receiveShadow = true;
  copingGoldMesh.castShadow = false;
  group.add(copingGoldMesh);

  // ── 4. Flat Ground-Hugging Olive Moss Patches (#556c3a, roughness 0.9; zero spiky tufts & clean foreground!) ──
  const tuftSpots: Array<{ x: number; z: number; scale: number; rotY: number }> = [];
  const isCleanHandZone = (x: number, z: number) => Math.abs(x) < 6.4 && z > 3.2;

  // A. Flat olive moss nestled strictly inside real flagstone mortar joints near upright ruins & outer cliff rims
  for (let ji = 0; ji < jointCrevices.length; ji += 1) {
    const jc = jointCrevices[ji];
    if (isCleanHandZone(jc.x, jc.z)) continue;
    if (Math.abs(jc.x) < COPING_OUTER_X + 0.14 && Math.abs(jc.z) < COPING_OUTER_Z + 0.14) continue;

    let nearRuin = false;
    for (let ri = 0; ri < TEMPLE_RUIN_PLACEMENTS.length; ri += 1) {
      const spot = TEMPLE_RUIN_PLACEMENTS[ri];
      if (Math.hypot(jc.x - spot.x, jc.z - spot.z) < spot.radius + 0.65) {
        nearRuin = true;
        break;
      }
    }
    const nearOuterEdge = Math.abs(jc.x) > courtyardHalfWidthAtZ(jc.z) - 1.0 || jc.z < -3.35;
    if (!nearRuin && !nearOuterEdge) continue;

    const spawnChance = nearRuin ? (highFx ? 0.45 : 0.28) : (highFx ? 0.18 : 0.10);
    if (rand() > spawnChance) continue;

    tuftSpots.push({
      x: jc.x,
      z: jc.z,
      scale: 0.72 + rand() * 0.48,
      rotY: rand() * Math.PI * 2,
    });
  }

  // B. 1 subtle flat moss patch tucked tightly at each upright pillar/archway base outside the foreground zone
  for (const item of TEMPLE_RUIN_PLACEMENTS) {
    const ang = rand() * Math.PI * 2;
    const dist = item.radius + 0.10 + rand() * 0.16;
    const tx = item.x + Math.cos(ang) * dist;
    const tz = item.z + Math.sin(ang) * dist;
    if (Math.abs(tx) < COPING_OUTER_X && Math.abs(tz) < COPING_OUTER_Z) continue;
    if (isCleanHandZone(tx, tz)) continue;
    tuftSpots.push({
      x: tx,
      z: tz,
      scale: 0.78 + rand() * 0.45,
      rotY: rand() * Math.PI * 2,
    });
  }

  const tuftGeo = createFlatMossGeometry();
  if (tracker) tracker.geo(tuftGeo);
  const tuftMesh = new THREE.InstancedMesh(tuftGeo, mats.grassTuft, Math.max(1, tuftSpots.length));
  tuftMesh.name = 'TempleCourtyardGrassTufts';
  tuftMesh.receiveShadow = true;
  tuftMesh.castShadow = false;

  for (let i = 0; i < tuftSpots.length; i += 1) {
    const t = tuftSpots[i];
    dummy.position.set(t.x, 0.004, t.z);
    dummy.rotation.set(0, t.rotY, 0);
    dummy.scale.setScalar(t.scale);
    dummy.updateMatrix();
    tuftMesh.setMatrixAt(i, dummy.matrix);
    tuftMesh.setColorAt(i, MOSS_SHADES[i % MOSS_SHADES.length]);
  }
  tuftMesh.count = tuftSpots.length;
  tuftMesh.instanceMatrix.needsUpdate = true;
  if (tuftMesh.instanceColor) tuftMesh.instanceColor.needsUpdate = true;
  group.add(tuftMesh);

  return group;
}
