import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createFastNoiseTable, sampleFastFbm } from './fastNoise';
import {
  createTemplePillarMaterials,
  type TemplePillarMaterials,
} from './TemplePillar';
import {
  buildIvyVines,
  createIvyMaterials,
  type IvyMaterials,
} from './IvyVineBuilder';
import { mulberry32, type TempleResourceTracker, type TempleTimeMode } from './types';

export interface TempleBrazierMaterials {
  limestone: THREE.MeshStandardMaterial;
  antiqueGold: THREE.MeshStandardMaterial;
  oxidizedBronze: THREE.MeshStandardMaterial;
  charcoalEmber: THREE.MeshStandardMaterial;
  ivyMaterials: IvyMaterials;
  textures: THREE.Texture[];
  dispose: () => void;
}

export interface TempleBrazierSharedAssets {
  materials: TempleBrazierMaterials;
  stoneGeo: THREE.BufferGeometry;
  goldGeo: THREE.BufferGeometry;
  bronzeBowlGeo: THREE.BufferGeometry;
  emberBedGeo: THREE.BufferGeometry;
  flameOuterGeo: THREE.BufferGeometry;
  flameInnerGeo: THREE.BufferGeometry;
}

export interface TempleBrazierOptions {
  /** Deterministic seed for flicker phase, ember drift, and optional base ivy placement. */
  seed?: number;
  /** Optional name for the root group (e.g. 'brazier_top_left'). */
  name?: string;
  /** Higher texture resolution & spark count when true (default true). */
  highFx?: boolean;
  /** Add 1 delicate climbing ivy runner on the stepped stone base (default true). */
  includeIvy?: boolean;
  /** Initial time of day calibrating PointLight intensity (default 'day'). */
  initialMode?: TempleTimeMode;
  /** Optional Theme Pack PointLight color override (default '#ff8c2b'). */
  lightColor?: string;
  /** Optional Theme Pack Day PointLight intensity override (default 1.05). */
  dayLightIntensity?: number;
  /** Optional Theme Pack Night PointLight intensity override (default 4.45). */
  nightLightIntensity?: number;
  /** Optional Theme Pack PointLight distance override (default 7). */
  lightDistance?: number;
  /** Optional Theme Pack flame light flicker multiplier (default 1.0). */
  flickerStrength?: number;
  /** Optional prebuilt shared geometries & materials reused across all 4 corners. */
  sharedAssets?: TempleBrazierSharedAssets;
  /** Optional shared limestone & antique gold materials from TemplePillar.ts. */
  pillarMaterials?: TemplePillarMaterials;
  /** Optional shared ivy materials from IvyVineBuilder.ts. */
  ivyMaterials?: IvyMaterials;
  /** Optional resource tracker for unified arena disposal. */
  tracker?: TempleResourceTracker;
}

export interface TempleBrazierInstance {
  group: THREE.Group;
  light: THREE.PointLight;
  setTimeOfDay: (mode: TempleTimeMode) => void;
  setDayFactor: (dayFactor: number) => void;
  setLightIntensityScale: (scale: number) => void;
  update: (elapsedTime: number, delta: number) => void;
}

// ── Day/Night Light Calibration Constants ─────────────────────────────────────

const BRAZIER_LIGHT_COLOR = new THREE.Color('#ff8c2b');
const DAY_LIGHT_INTENSITY = 1.05;   // Soft warm reflection on gold/bronze without washing out sunlight
const NIGHT_LIGHT_INTENSITY = 4.45; // Compensates deeper Night ambient (+11.25%) for richer torchlight contrast

// ── Procedural Texture Synthesis (Oxidized Bronze + Glowing Coal Emissive) ───

function canUseCanvas2D(): boolean {
  if (typeof document === 'undefined') return false;
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) return false;
  return true;
}

function configureTexture(tex: THREE.Texture, isColor: boolean, repeatX = 1, repeatY = 1): THREE.Texture {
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

interface OxidizedBronzeTextureSet {
  map: THREE.Texture;
  roughnessMap: THREE.Texture;
  bumpMap: THREE.Texture;
}

const bronzeTextureCache = new Map<string, OxidizedBronzeTextureSet>();
const coalEmissiveCache = new Map<string, THREE.Texture>();

export function disposeTempleBrazierTextureCache(): void {
  for (const set of bronzeTextureCache.values()) {
    set.map.dispose();
    set.roughnessMap.dispose();
    set.bumpMap.dispose();
  }
  bronzeTextureCache.clear();
  for (const tex of coalEmissiveCache.values()) {
    tex.dispose();
  }
  coalEmissiveCache.clear();
}

/**
 * Synthesizes Oxidized Bronze PBR maps (cached across matches):
 * - Deep bronze base (#4d3c2d) mottled with Verdigris green patina blotches (#3b6357)
 * - Roughness map: bare bronze ~0.42 vs matte verdigris patina ~0.85
 * - Hammered metal & patina crust bump map
 */
function createOxidizedBronzeTextures(size = 256, seed = 73): OxidizedBronzeTextureSet {
  const hasCanvas = canUseCanvas2D();
  const cacheKey = `${size}_${seed}_${hasCanvas ? 1 : 0}`;
  const cached = bronzeTextureCache.get(cacheKey);
  if (cached) return cached;

  if (!hasCanvas) {
    const fb: OxidizedBronzeTextureSet = {
      map: createSolidFallback(77, 60, 45, true),       // #4d3c2d
      roughnessMap: createSolidFallback(124, 124, 124, false),
      bumpMap: createSolidFallback(128, 128, 128, false),
    };
    bronzeTextureCache.set(cacheKey, fb);
    return fb;
  }

  const aCanvas = document.createElement('canvas');
  const rCanvas = document.createElement('canvas');
  const bCanvas = document.createElement('canvas');
  aCanvas.width = rCanvas.width = bCanvas.width = size;
  aCanvas.height = rCanvas.height = bCanvas.height = size;

  const aCtx = aCanvas.getContext('2d');
  const rCtx = rCanvas.getContext('2d');
  const bCtx = bCanvas.getContext('2d');
  if (!aCtx || !rCtx || !bCtx) {
    return {
      map: createSolidFallback(77, 60, 45, true),
      roughnessMap: createSolidFallback(124, 124, 124, false),
      bumpMap: createSolidFallback(128, 128, 128, false),
    };
  }

  const aImg = aCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);
  const aData = aImg.data;
  const rData = rImg.data;
  const bData = bImg.data;

  const lutMacro = createFastNoiseTable(64, seed);
  const lutPatina = createFastNoiseTable(64, seed + 131);

  // Deep bronze #3d2e22 -> (61, 46, 34); High-contrast Verdigris patina #3f6f62 -> (63, 111, 98)
  for (let y = 0; y < size; y += 1) {
    const v = y / size;
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const idx = (y * size + x) * 4;

      const macro = sampleFastFbm(lutMacro, u, v, 5, 4);
      const patinaNoise = sampleFastFbm(lutPatina, u + 0.23, v + 0.41, 6, 4);
      const fineHammer = sampleFastFbm(lutMacro, u + 0.47, v + 0.13, 24, 3);

      // Higher-contrast Verdigris teal-green blotches concentrated across weathered outer bowl patches
      const bandBoost = Math.sin(v * Math.PI) * 0.10;
      const blotchRaw = patinaNoise * 0.76 + (1 - macro) * 0.24 + bandBoost;
      const patinaMask = Math.max(0, Math.min(1, (blotchRaw - 0.43) / 0.24));
      const patina = patinaMask * patinaMask * (3 - 2 * patinaMask);

      // Deep aged bronze contrast against gleaming Antique Gold rim
      const bronzeR = 61 + (macro - 0.5) * 38 + (fineHammer - 0.5) * 14;
      const bronzeG = 46 + (macro - 0.5) * 28 + (fineHammer - 0.5) * 11;
      const bronzeB = 34 + (macro - 0.5) * 18 + (fineHammer - 0.5) * 9;

      const r = bronzeR * (1 - patina) + (63 + (fineHammer - 0.5) * 24) * patina;
      const g = bronzeG * (1 - patina) + (111 + (fineHammer - 0.5) * 30) * patina;
      const b = bronzeB * (1 - patina) + (98 + (fineHammer - 0.5) * 26) * patina;

      aData[idx] = Math.max(0, Math.min(255, Math.round(r)));
      aData[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      aData[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
      aData[idx + 3] = 255;

      // Roughness: bare bronze ~0.40, matte verdigris crust ~0.86
      const rough01 = Math.max(
        0.35,
        Math.min(0.90, 0.40 + (1 - macro) * 0.06 + patina * 0.46 + (fineHammer - 0.5) * 0.05),
      );
      const rByte = Math.round(rough01 * 255);
      rData[idx] = rData[idx + 1] = rData[idx + 2] = rByte;
      rData[idx + 3] = 255;

      // Bump: hammered dimples + crusty raised verdigris patina
      const bumpByte = Math.max(
        0,
        Math.min(255, Math.round(122 + (fineHammer - 0.5) * 88 + patina * 42)),
      );
      bData[idx] = bData[idx + 1] = bData[idx + 2] = bumpByte;
      bData[idx + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  const result: OxidizedBronzeTextureSet = {
    map: configureTexture(new THREE.CanvasTexture(aCanvas), true, 2, 1),
    roughnessMap: configureTexture(new THREE.CanvasTexture(rCanvas), false, 2, 1),
    bumpMap: configureTexture(new THREE.CanvasTexture(bCanvas), false, 2, 1),
  };
  bronzeTextureCache.set(cacheKey, result);
  return result;
}

/**
 * Synthesizes glowing orange-red ember crevice emissiveMap (#ff4500 -> #ffaa00) for charcoal chunks.
 */
function createCoalEmissiveTexture(size = 128, seed = 91): THREE.Texture {
  const hasCanvas = canUseCanvas2D();
  const cacheKey = `${size}_${seed}_${hasCanvas ? 1 : 0}`;
  const cached = coalEmissiveCache.get(cacheKey);
  if (cached) return cached;

  if (!hasCanvas) {
    const fb = createSolidFallback(255, 96, 12, true);
    coalEmissiveCache.set(cacheKey, fb);
    return fb;
  }

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return createSolidFallback(255, 96, 12, true);
  }

  const img = ctx.createImageData(size, size);
  const d = img.data;
  const lut = createFastNoiseTable(64, seed);
  for (let y = 0; y < size; y += 1) {
    const v = y / size;
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const idx = (y * size + x) * 4;
      const n1 = sampleFastFbm(lut, u, v, 6, 3);
      const n2 = sampleFastFbm(lut, u + 0.37, v + 0.19, 12, 3);
      // Brighter, wider glowing ridges where noise crosses 0.5 so orange-red cracks read clearly from afar
      const crack = Math.max(0, 1.0 - Math.abs(n1 - 0.5) * 7.2);
      const hotSpot = Math.max(0, (n2 - 0.48) * 2.4) * crack;
      const heat = Math.min(1, crack * crack * 1.05 + hotSpot * 0.85);

      // Black (#000000) on cool crust -> #ff4500 in ember grooves -> #ffaa00 in hottest cores
      d[idx] = Math.round(255 * Math.min(1, heat * 1.6));
      d[idx + 1] = Math.round(74 * heat + 112 * heat * heat);
      d[idx + 2] = Math.round(18 * heat * heat);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = configureTexture(new THREE.CanvasTexture(canvas), true, 1, 1);
  coalEmissiveCache.set(cacheKey, tex);
  return tex;
}

export function warmTempleBrazierTextures(highFx = true): void {
  createOxidizedBronzeTextures(highFx ? 256 : 128);
  createCoalEmissiveTexture(highFx ? 128 : 64);
}

/**
 * Builds or reuses the complete TempleBrazier PBR material bundle:
 * - Weathered Limestone + Antique Gold (shared from TemplePillar.ts)
 * - Oxidized Bronze (256px procedural patina map + roughnessMap 0.42/0.85 + bumpMap)
 * - Charcoal Ember (matte #1b1715 + glowing #ff4500-#ffaa00 emissiveMap)
 * - Ivy Materials (shared from IvyVineBuilder.ts)
 */
export function createTempleBrazierMaterials(
  highFx = true,
  pillarMaterials?: TemplePillarMaterials,
  ivyMaterials?: IvyMaterials,
  tracker?: TempleResourceTracker,
): TempleBrazierMaterials {
  const ownedPillarMats = !pillarMaterials;
  const ownedIvyMats = !ivyMaterials;
  const pMats = pillarMaterials ?? createTemplePillarMaterials(highFx, tracker);
  const iMats = ivyMaterials ?? createIvyMaterials(tracker);

  // Corner brazier bowls are compact outer-corner props -> 256px bronze / 128px coal cuts CPU/VRAM 4x seamlessly
  const bronzeTex = createOxidizedBronzeTextures(highFx ? 256 : 128);
  const coalEmissiveTex = createCoalEmissiveTexture(highFx ? 128 : 64);
  const textures = [
    bronzeTex.map,
    bronzeTex.roughnessMap,
    bronzeTex.bumpMap,
    coalEmissiveTex,
  ];

  const oxidizedBronze = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: bronzeTex.map,
    roughnessMap: bronzeTex.roughnessMap,
    roughness: 1.0, // Driven by roughnessMap (~0.42 metal / ~0.85 verdigris)
    bumpMap: bronzeTex.bumpMap,
    bumpScale: 0.035,
    metalness: 0.78,
    envMapIntensity: 1.3,
  });

  const charcoalEmber = new THREE.MeshStandardMaterial({
    color: '#1b1715',
    roughness: 0.94,
    metalness: 0.04,
    emissive: '#ff5e00',
    emissiveMap: coalEmissiveTex,
    emissiveIntensity: 2.1,
    bumpMap: bronzeTex.bumpMap,
    bumpScale: 0.04,
  });

  if (tracker) {
    // Cached procedural textures persist across matches; only track per-instance materials
    tracker.mat(oxidizedBronze);
    tracker.mat(charcoalEmber);
  }

  return {
    limestone: pMats.limestone,
    antiqueGold: pMats.antiqueGold,
    oxidizedBronze,
    charcoalEmber,
    ivyMaterials: iMats,
    textures,
    dispose: () => {
      oxidizedBronze.dispose();
      charcoalEmber.dispose();
      if (ownedPillarMats) pMats.dispose();
      if (ownedIvyMats) iMats.dispose();
    },
  };
}

// ── Modular Geometry Builders ─────────────────────────────────────────────────

function createRoundedSquareShape(width: number, cornerRadius: number): THREE.Shape {
  const hw = width * 0.5;
  const r = Math.min(cornerRadius, hw * 0.42);
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hw);
  shape.lineTo(hw - r, -hw);
  shape.quadraticCurveTo(hw, -hw, hw, -hw + r);
  shape.lineTo(hw, hw - r);
  shape.quadraticCurveTo(hw, hw, hw - r, hw);
  shape.lineTo(-hw + r, hw);
  shape.quadraticCurveTo(-hw, hw, -hw, hw - r);
  shape.lineTo(-hw, -hw + r);
  shape.quadraticCurveTo(-hw, -hw, -hw + r, -hw);
  shape.closePath();
  return shape;
}

function createBeveledSquareSlab(
  width: number,
  thickness: number,
  bottomY: number,
  bevelSize = 0.016,
  bevelThickness = 0.012,
): THREE.BufferGeometry {
  const innerW = Math.max(0.06, width - bevelSize * 2);
  const coreH = Math.max(0.01, thickness - bevelThickness * 2);
  const shape = createRoundedSquareShape(innerW, Math.min(innerW * 0.14, 0.04));
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: coreH,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments: 2,
    curveSegments: 5,
  });
  geo.rotateX(-Math.PI * 0.5);
  geo.translate(0, bottomY + bevelThickness, 0);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i += 1) {
    uv.setXY(i, uv.getX(i) * 0.75, uv.getY(i) * 0.75);
  }
  return geo;
}

const BRAZIER_FLUTES = 14;

function normalizeForMerge(
  source: THREE.BufferGeometry,
  applyStoneAo: boolean,
  applyFluteAo = false,
): THREE.BufferGeometry {
  const geo = source.index ? source.toNonIndexed() : source.clone();
  source.dispose();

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

  if (applyStoneAo) {
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i += 1) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const h = Math.max(0, Math.min(1, vy / 0.42));
      const gFactor = (1 - h) * (1 - h);
      const baseShade = 1.0 - gFactor * 0.34;
      let r = baseShade * (1.0 - gFactor * 0.13);
      let g = baseShade * (1.0 - gFactor * 0.04);
      let b = baseShade * (1.0 - gFactor * 0.22);

      if (applyFluteAo && Math.hypot(vx, vz) > 0.02) {
        const ang = Math.atan2(vz, vx);
        const valley = Math.pow(0.5 + 0.5 * Math.sin(ang * BRAZIER_FLUTES), 1.25);
        const ao = 1.0 - valley * 0.24;
        r *= ao;
        g *= ao * 0.99;
        b *= ao * 0.96;
      }

      colors[i * 3] = Math.max(0.36, Math.min(1, r));
      colors[i * 3 + 1] = Math.max(0.38, Math.min(1, g));
      colors[i * 3 + 2] = Math.max(0.34, Math.min(1, b));
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }

  return geo;
}

/**
 * Creates 1 ornate S-scroll bracket supporting the bronze bowl underside, flared outward for top-down readability.
 */
function createScrollBracketGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  // Flared classical S-scroll volute extending from pedestal collar (x=0.145, y=0.54) outward to x=0.395 under bowl belly
  shape.moveTo(0.142, 0.535);
  shape.bezierCurveTo(0.205, 0.520, 0.245, 0.558, 0.242, 0.608);
  shape.bezierCurveTo(0.240, 0.658, 0.325, 0.688, 0.382, 0.735);
  shape.bezierCurveTo(0.415, 0.764, 0.402, 0.818, 0.358, 0.828);
  shape.bezierCurveTo(0.318, 0.836, 0.285, 0.806, 0.282, 0.778);
  shape.bezierCurveTo(0.278, 0.742, 0.215, 0.732, 0.168, 0.750);
  shape.lineTo(0.142, 0.750);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.060,
    bevelEnabled: true,
    bevelThickness: 0.013,
    bevelSize: 0.012,
    bevelSegments: 2,
    curveSegments: 10,
  });
  geo.translate(0, 0, -0.030);
  return geo;
}

/**
 * Creates a small low-relief Antique Gold sun/star medallion positioned on the rim or collar.
 */
function createMiniSunOrnament(radius: number, depth: number, isSun: boolean): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  if (isSun) {
    const boss = new THREE.SphereGeometry(radius * 0.42, 8, 6);
    boss.scale(1, 1, 0.45);
    parts.push(boss);
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      const ray = new THREE.ConeGeometry(radius * 0.14, radius * 0.62, 4);
      ray.rotateZ(a - Math.PI * 0.5);
      ray.translate(Math.cos(a) * radius * 0.64, Math.sin(a) * radius * 0.64, 0);
      ray.scale(1, 1, 0.4);
      parts.push(ray);
    }
  } else {
    // 4-point classical diamond star
    const starShape = new THREE.Shape();
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      const r = i % 2 === 0 ? radius * 0.92 : radius * 0.30;
      if (i === 0) starShape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else starShape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    starShape.closePath();
    const starGeo = new THREE.ExtrudeGeometry(starShape, {
      depth,
      bevelEnabled: true,
      bevelThickness: depth * 0.3,
      bevelSize: radius * 0.06,
      bevelSegments: 1,
    });
    starGeo.translate(0, 0, -depth * 0.5);
    parts.push(starGeo);
  }
  return parts;
}

/**
 * Creates 3 intersecting tapered curved flame blades (0°, 60°, 120°) so fire reads volumetrically from every angle.
 */
function createIntersectingFlameGeometry(width: number, height: number): THREE.BufferGeometry {
  const blades: THREE.BufferGeometry[] = [];
  for (let b = 0; b < 3; b += 1) {
    const angle = (b / 3) * Math.PI;
    const plane = new THREE.PlaneGeometry(width, height, 6, 10);
    plane.translate(0, height * 0.5, 0);
    // Subtle S-curve across each blade so intersecting flames feel organic, never flat cards
    const pos = plane.attributes.position;
    for (let i = 0; i < pos.count; i += 1) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const ny = y / Math.max(0.001, height);
      const taper = 1.0 - ny * 0.28;
      const curveZ = Math.sin(ny * Math.PI) * 0.028 * (b % 2 === 0 ? 1 : -1);
      pos.setX(i, x * taper);
      pos.setZ(i, curveZ);
    }
    plane.rotateY(angle);
    plane.computeVertexNormals();
    const nonIdx = plane.index ? plane.toNonIndexed() : plane;
    if (nonIdx !== plane) plane.dispose();
    blades.push(nonIdx);
  }
  const merged = mergeGeometries(blades, false);
  blades.forEach((g) => g.dispose());
  return merged ?? new THREE.PlaneGeometry(width, height, 4, 6);
}

/**
 * Builds reusable shared geometries + materials for all 4 corner braziers (1 stone mesh + 1 gold mesh + 1 bronze bowl + 1 ember bed).
 */
export function createTempleBrazierSharedAssets(
  highFx = true,
  pillarMaterials?: TemplePillarMaterials,
  ivyMaterials?: IvyMaterials,
  tracker?: TempleResourceTracker,
): TempleBrazierSharedAssets {
  const materials = createTempleBrazierMaterials(highFx, pillarMaterials, ivyMaterials, tracker);

  // ── 1. Merged Stone Pedestal (Elevated ~18% for crisp top-down silhouette readability) ──
  const stoneParts: THREE.BufferGeometry[] = [];

  // Low circular stone pad grounding the brazier
  const groundPad = new THREE.CylinderGeometry(0.455, 0.47, 0.042, 28);
  groundPad.translate(0, 0.021, 0);
  stoneParts.push(normalizeForMerge(groundPad, true));

  // 3-tier beveled rounded-square stepped plinth (bolder steps visible from elevated gameplay camera)
  stoneParts.push(normalizeForMerge(createBeveledSquareSlab(0.70, 0.082, 0.042, 0.015, 0.011), true));
  stoneParts.push(normalizeForMerge(createBeveledSquareSlab(0.59, 0.078, 0.124, 0.015, 0.011), true));
  stoneParts.push(normalizeForMerge(createBeveledSquareSlab(0.48, 0.072, 0.202, 0.014, 0.010), true));

  // Molded circular Attic transition collar (y = 0.274 .. 0.355)
  const collarPts = [
    new THREE.Vector2(0.224, 0.274),
    new THREE.Vector2(0.232, 0.302),
    new THREE.Vector2(0.195, 0.330),
    new THREE.Vector2(0.178, 0.355),
  ];
  stoneParts.push(normalizeForMerge(new THREE.LatheGeometry(collarPts, 24), true));

  // Elevated 14-flute pedestal shaft (y = 0.355 .. 0.745, +22% taller shaft for top-down readability)
  const shaftH = 0.39;
  const shaftR = 0.168;
  const shaftGeo = new THREE.CylinderGeometry(shaftR * 0.96, shaftR, shaftH, highFx ? 42 : 28, 4);
  shaftGeo.translate(0, 0.355 + shaftH * 0.5, 0);
  const sPos = shaftGeo.attributes.position;
  for (let i = 0; i < sPos.count; i += 1) {
    const vx = sPos.getX(i);
    const vz = sPos.getZ(i);
    if (Math.hypot(vx, vz) > 0.02) {
      const ang = Math.atan2(vz, vx);
      const flute = 0.5 + 0.5 * Math.sin(ang * BRAZIER_FLUTES);
      const scale = 1.0 - 0.082 * flute;
      sPos.setX(i, vx * scale);
      sPos.setZ(i, vz * scale);
    }
  }
  shaftGeo.computeVertexNormals();
  stoneParts.push(normalizeForMerge(shaftGeo, true, true));

  // Upper pedestal stone seat right beneath the bronze bowl
  const seatGeo = new THREE.CylinderGeometry(0.202, 0.174, 0.048, 24);
  seatGeo.translate(0, 0.764, 0);
  stoneParts.push(normalizeForMerge(seatGeo, true));

  const stoneGeo = mergeGeometries(stoneParts, false)!;
  stoneParts.forEach((g) => g.dispose());

  // ── 2. Merged Antique Gold Parts (Pedestal Collar + Flared 4 S-Scroll Brackets + Bold Wide Bowl Rim) ──
  const goldParts: THREE.BufferGeometry[] = [];

  // Pedestal neck gold band (y = 0.535 .. 0.610)
  const neckBandPts = [
    new THREE.Vector2(0.164, 0.534),
    new THREE.Vector2(0.184, 0.544),
    new THREE.Vector2(0.179, 0.572),
    new THREE.Vector2(0.184, 0.600),
    new THREE.Vector2(0.164, 0.610),
  ];
  goldParts.push(normalizeForMerge(new THREE.LatheGeometry(neckBandPts, 28), false));

  // 4 Flared S-Scroll Brackets rotated every 90° clearly visible from angled top-down camera
  for (let k = 0; k < 4; k += 1) {
    const bracket = createScrollBracketGeometry();
    bracket.rotateY((k * Math.PI) * 0.5 + Math.PI * 0.25);
    goldParts.push(normalizeForMerge(bracket, false));
  }

  // Prominent, wider Antique Gold Rim Band (outer r = 0.468, thick upward-facing gold crown for top-down pop)
  const rimPts = [
    new THREE.Vector2(0.402, 0.928),
    new THREE.Vector2(0.434, 0.936),
    new THREE.Vector2(0.428, 0.948),
    new THREE.Vector2(0.448, 1.016),
    new THREE.Vector2(0.470, 1.030),
    new THREE.Vector2(0.466, 1.048),
    new THREE.Vector2(0.400, 1.048),
    new THREE.Vector2(0.390, 1.030),
  ];
  goldParts.push(normalizeForMerge(new THREE.LatheGeometry(rimPts, 32), false));

  // 12 Alternating Low-Relief Sun & Star Medallions around the bold gold bowl rim
  const ornamentCount = 12;
  for (let i = 0; i < ornamentCount; i += 1) {
    const ang = (i / ornamentCount) * Math.PI * 2;
    const isSun = i % 2 === 0;
    const ornParts = createMiniSunOrnament(isSun ? 0.034 : 0.029, 0.013, isSun);
    for (const op of ornParts) {
      op.rotateY(Math.PI * 0.5 - ang);
      op.translate(Math.cos(ang) * 0.442, 0.984, Math.sin(ang) * 0.442);
      goldParts.push(normalizeForMerge(op, false));
    }
  }

  // 4 Mini Sun Medallions around the pedestal gold neck band
  for (let i = 0; i < 4; i += 1) {
    const ang = (i / 4) * Math.PI * 2;
    const ornParts = createMiniSunOrnament(0.024, 0.010, true);
    for (const op of ornParts) {
      op.rotateY(Math.PI * 0.5 - ang);
      op.translate(Math.cos(ang) * 0.182, 0.572, Math.sin(ang) * 0.182);
      goldParts.push(normalizeForMerge(op, false));
    }
  }

  const goldGeo = mergeGeometries(goldParts, false)!;
  goldParts.forEach((g) => g.dispose());

  // ── 3. Oxidized Bronze Deep Bowl (LatheGeometry, radialSegments: 32, real wall thickness) ──
  const bowlProfile = [
    new THREE.Vector2(0.001, 0.760), // Outer center bottom
    new THREE.Vector2(0.192, 0.764), // Bowl seat over pedestal
    new THREE.Vector2(0.295, 0.798), // Curved lower belly
    new THREE.Vector2(0.376, 0.862), // Mid curved belly
    new THREE.Vector2(0.415, 0.935), // Upper belly meeting bold gold rim
    new THREE.Vector2(0.422, 1.028), // Outer mouth inside gold rim
    new THREE.Vector2(0.392, 1.032), // Inner lip thickness
    new THREE.Vector2(0.356, 0.932), // Inner wall slope
    new THREE.Vector2(0.248, 0.862), // Inner concave basin
    new THREE.Vector2(0.001, 0.848), // Inner floor center
  ];
  const bronzeBowlGeo = new THREE.LatheGeometry(bowlProfile, 32);

  // ── 4. Merged Glowing Coal / Ember Bed (12 Vertex-Roughened IcosahedronGeometry Lumps) ──
  const coalParts: THREE.BufferGeometry[] = [];
  const coalRand = mulberry32(8087);
  const coalCount = 12;
  for (let c = 0; c < coalCount; c += 1) {
    const isCenter = c < 4;
    const ang = (c / (isCenter ? 4 : coalCount - 4)) * Math.PI * 2 + (coalRand() - 0.5) * 0.45;
    const rad = isCenter ? 0.04 + coalRand() * 0.08 : 0.145 + coalRand() * 0.155;
    const chunkR = isCenter ? 0.086 + coalRand() * 0.025 : 0.072 + coalRand() * 0.026;

    const chunk = new THREE.IcosahedronGeometry(chunkR, 0);
    const cPos = chunk.attributes.position;
    for (let vi = 0; vi < cPos.count; vi += 1) {
      const vx = cPos.getX(vi);
      const vy = cPos.getY(vi);
      const vz = cPos.getZ(vi);
      const jag = 0.80 + 0.38 * Math.sin(vx * 31.0 + vy * 27.0 + vz * 23.0 + c * 5.7);
      cPos.setXYZ(vi, vx * jag, vy * jag * 0.72, vz * jag);
    }
    chunk.rotateX(coalRand() * Math.PI);
    chunk.rotateY(coalRand() * Math.PI);
    chunk.rotateZ(coalRand() * Math.PI);
    chunk.translate(
      Math.cos(ang) * rad,
      0.968 + (isCenter ? 0.058 : 0.024) + coalRand() * 0.030,
      Math.sin(ang) * rad,
    );
    chunk.computeVertexNormals();
    coalParts.push(normalizeForMerge(chunk, false));
  }
  const emberBedGeo = mergeGeometries(coalParts, false)!;
  coalParts.forEach((g) => g.dispose());

  // ── 5. Shared Intersecting Flame Blade Geometries ──
  const flameOuterGeo = createIntersectingFlameGeometry(0.48, 0.72);
  const flameInnerGeo = createIntersectingFlameGeometry(0.32, 0.54);

  if (tracker) {
    tracker.geo(stoneGeo);
    tracker.geo(goldGeo);
    tracker.geo(bronzeBowlGeo);
    tracker.geo(emberBedGeo);
    tracker.geo(flameOuterGeo);
    tracker.geo(flameInnerGeo);
  }

  return {
    materials,
    stoneGeo,
    goldGeo,
    bronzeBowlGeo,
    emberBedGeo,
    flameOuterGeo,
    flameInnerGeo,
  };
}

// ── Animated 2-Layer Flame & Rising Embers Shaders ────────────────────────────

const FLAME_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPhase;
  uniform float uSwayAmp;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec3 pos = position;
    float swayWeight = pow(clamp(vUv.y, 0.0, 1.0), 1.5);
    float swayX = sin(uTime * 5.4 + uPhase + vUv.y * 4.2) * 0.65
                + sin(uTime * 9.1 + uPhase * 1.7 + vUv.y * 7.5) * 0.35;
    float swayZ = cos(uTime * 4.7 + uPhase * 1.3 + vUv.y * 3.8) * 0.65
                + cos(uTime * 8.3 + uPhase * 0.9 + vUv.y * 6.4) * 0.35;
    pos.x += swayX * uSwayAmp * swayWeight;
    pos.z += swayZ * uSwayAmp * swayWeight;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const FLAME_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPhase;
  uniform float uIsCore;
  uniform float uOpacity;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 3; i++) {
      v += a * vnoise(p);
      p = p * 2.05 + vec2(1.7, 3.1);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    float xDist = abs(vUv.x - 0.5) * 2.0;
    float y = clamp(vUv.y, 0.0, 1.0);

    // Scroll procedural noise upward for licking fire tongues
    float n1 = fbm(vec2(vUv.x * 3.6 + uPhase, y * 3.2 - uTime * 2.65));
    float n2 = fbm(vec2(vUv.x * 6.5 - uPhase * 0.7, y * 5.2 - uTime * 4.1));
    float turb = n1 * 0.68 + n2 * 0.32;

    // Teardrop flame silhouette tapering naturally toward the tip
    float halfWidth = mix(0.88, 0.04, pow(y, 0.72));
    float distortedX = xDist + (turb - 0.5) * mix(0.28, 0.85, y);
    float shape = 1.0 - smoothstep(halfWidth * 0.35, halfWidth, distortedX);

    // Soft bottom anchor into coal bed & wispy top fade
    float baseFade = smoothstep(0.0, 0.11, y);
    float topFade = 1.0 - smoothstep(0.68, 1.0, y + (0.5 - turb) * 0.32);
    float mask = shape * baseFade * topFade;

    if (mask < 0.03) discard;

    // Color ramp: #fff2a6 (hot inner yellow) -> #ff9914 (bright orange) -> #cc2900 (deep red-orange tip)
    vec3 colYellow = vec3(1.000, 0.949, 0.651);
    vec3 colOrange = vec3(1.000, 0.600, 0.078);
    vec3 colRed    = vec3(0.800, 0.161, 0.000);

    float heat = clamp((1.0 - y * 0.85) * 0.65 + (1.0 - xDist) * 0.35 + (turb - 0.45) * 0.35 + uIsCore * 0.32, 0.0, 1.0);
    vec3 color = mix(colRed, colOrange, smoothstep(0.18, 0.58, heat));
    color = mix(color, colYellow, smoothstep(0.56, 0.92, heat));

    float alpha = clamp(mask * uOpacity, 0.0, 1.0);
    gl_FragColor = vec4(color, alpha);
  }
`;

const SPARK_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uSize;
  attribute float aPhase;
  attribute float aSpeed;
  attribute float aRadius;
  attribute float aAngle;
  varying float vLife;

  void main() {
    float life = fract(aPhase + uTime * aSpeed);
    vLife = life;

    float swirl = aAngle + life * 2.2 + sin(uTime * 2.4 + aPhase * 12.0) * 0.35;
    float r = aRadius * (0.55 + life * 0.95);
    vec3 pos = vec3(
      cos(swirl) * r + sin(uTime * 3.1 + aPhase * 19.0) * 0.055 * life,
      1.02 + life * 1.12,
      sin(swirl) * r + cos(uTime * 2.7 + aPhase * 15.0) * 0.055 * life
    );

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;
    float sizeScale = (1.0 - life * 0.50);
    gl_PointSize = clamp((uSize * sizeScale) * (255.0 / max(1.0, -mvPos.z)), 2.5, 18.0);
  }
`;

const SPARK_FRAGMENT_SHADER = /* glsl */ `
  varying float vLife;

  void main() {
    vec2 c = gl_PointCoord - vec2(0.5);
    float d = length(c) * 2.0;
    if (d > 1.0) discard;

    float glow = pow(1.0 - d, 1.8);
    float alpha = glow * smoothstep(0.0, 0.12, vLife) * (1.0 - smoothstep(0.55, 1.0, vLife));
    vec3 col = mix(vec3(1.0, 0.86, 0.42), vec3(1.0, 0.42, 0.08), vLife);
    gl_FragColor = vec4(col, alpha);
  }
`;

function createRisingEmbersPoints(
  sparkCount: number,
  seed: number,
  tracker?: TempleResourceTracker,
): { points: THREE.Points; material: THREE.ShaderMaterial } {
  const rand = mulberry32(Math.floor(Math.abs(seed) * 10000) + 5153);
  const positions = new Float32Array(sparkCount * 3);
  const phases = new Float32Array(sparkCount);
  const speeds = new Float32Array(sparkCount);
  const radii = new Float32Array(sparkCount);
  const angles = new Float32Array(sparkCount);

  for (let i = 0; i < sparkCount; i += 1) {
    phases[i] = rand();
    speeds[i] = 0.34 + rand() * 0.36;
    radii[i] = 0.04 + rand() * 0.22;
    angles[i] = rand() * Math.PI * 2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
  geo.setAttribute('aRadius', new THREE.BufferAttribute(radii, 1));
  geo.setAttribute('aAngle', new THREE.BufferAttribute(angles, 1));

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSize: { value: 0.36 },
    },
    vertexShader: SPARK_VERTEX_SHADER,
    fragmentShader: SPARK_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });

  if (tracker) {
    tracker.geo(geo);
    tracker.mat(material);
  }

  const points = new THREE.Points(geo, material);
  points.name = 'TempleBrazierEmbers';
  points.frustumCulled = false;
  points.renderOrder = 18;
  return { points, material };
}

// ── Public Brazier Instance Builder ───────────────────────────────────────────

/**
 * Builds a procedural Classical Temple Brazier sharing Weathered Limestone & Antique Gold
 * with TemplePillar/TempleArchway, Oxidized Bronze bowl, glowing coal bed, 2-layer animated
 * flame shader, rising ember sparks, optional base ivy accent, and calibrated PointLight.
 */
export function createTempleBrazier(options: TempleBrazierOptions = {}): TempleBrazierInstance {
  const seed = options.seed ?? 1.0;
  const highFx = options.highFx ?? true;
  const includeIvy = options.includeIvy ?? true;
  const tracker = options.tracker;
  const assets =
    options.sharedAssets ??
    createTempleBrazierSharedAssets(highFx, options.pillarMaterials, options.ivyMaterials, tracker);

  const rand = mulberry32(Math.floor(Math.abs(seed) * 10000) + 9011);
  const phase = rand() * Math.PI * 2;

  const group = new THREE.Group();
  group.name = options.name ?? 'TempleBrazier';

  // 1. Merged Stone Pedestal (shared geometry & limestone material)
  const stoneMesh = new THREE.Mesh(assets.stoneGeo, assets.materials.limestone);
  stoneMesh.name = 'TempleBrazierStone';
  stoneMesh.castShadow = true;
  stoneMesh.receiveShadow = true;
  group.add(stoneMesh);

  // 2. Merged Antique Gold Trim, 4 S-Scroll Brackets & Decorated Rim
  const goldMesh = new THREE.Mesh(assets.goldGeo, assets.materials.antiqueGold);
  goldMesh.name = 'TempleBrazierGold';
  goldMesh.castShadow = true;
  goldMesh.receiveShadow = true;
  group.add(goldMesh);

  // 3. Oxidized Bronze Deep Bowl
  const bowlMesh = new THREE.Mesh(assets.bronzeBowlGeo, assets.materials.oxidizedBronze);
  bowlMesh.name = 'TempleBrazierBronzeBowl';
  bowlMesh.castShadow = true;
  bowlMesh.receiveShadow = true;
  group.add(bowlMesh);

  // 4. Glowing Coal / Ember Bed (per-brazier material clone so each corner flickers independently!)
  const coalMat = assets.materials.charcoalEmber.clone();
  if (tracker) tracker.mat(coalMat);
  const coalMesh = new THREE.Mesh(assets.emberBedGeo, coalMat);
  coalMesh.name = 'TempleBrazierCoalBed';
  coalMesh.receiveShadow = true;
  coalMesh.rotation.y = rand() * Math.PI * 2;
  group.add(coalMesh);

  // 5. Optional delicate 1-strand climbing ivy accent on a seeded corner of the stepped base
  if (includeIvy) {
    const cornerIdx = Math.floor(rand() * 4);
    const cornerRot = cornerIdx * Math.PI * 0.5;
    const cosR = Math.cos(cornerRot);
    const sinR = Math.sin(cornerRot);
    const rotPt = (x: number, y: number, z: number) =>
      new THREE.Vector3(x * cosR - z * sinR, y, x * sinR + z * cosR);

    const ivyGroup = buildIvyVines({
      vines: [
        {
          kind: 'climbing',
          startRadius: 0.011,
          endRadius: 0.004,
          outwardHint: rotPt(0.4, 0.35, 0.85),
          density: 0.95,
          points: [
            rotPt(-0.19, 0.05, 0.37),
            rotPt(-0.09, 0.13, 0.33),
            rotPt(0.02, 0.21, 0.275),
            rotPt(0.11, 0.30, 0.22),
            rotPt(0.04, 0.43, 0.19),
          ],
        },
      ],
      seed: seed * 17.3 + cornerIdx * 31,
      highFx,
      materials: assets.materials.ivyMaterials,
      tracker,
      stemMeshName: 'TempleBrazierIvyStem',
      leafMeshName: 'TempleBrazierIvyLeaves',
    });
    group.add(ivyGroup);
  }

  // 6. 2-Layer Animated Flame Shader (Outer NormalBlending + Inner AdditiveBlending Core)
  const outerFlameMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPhase: { value: phase },
      uSwayAmp: { value: 0.085 },
      uIsCore: { value: 0.0 },
      uOpacity: { value: 0.92 },
    },
    vertexShader: FLAME_VERTEX_SHADER,
    fragmentShader: FLAME_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
  });

  const innerFlameMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPhase: { value: phase + 1.9 },
      uSwayAmp: { value: 0.062 },
      uIsCore: { value: 1.0 },
      uOpacity: { value: 0.88 },
    },
    vertexShader: FLAME_VERTEX_SHADER,
    fragmentShader: FLAME_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });

  if (tracker) {
    tracker.mat(outerFlameMat);
    tracker.mat(innerFlameMat);
  }

  const outerFlameMesh = new THREE.Mesh(assets.flameOuterGeo, outerFlameMat);
  outerFlameMesh.name = 'TempleBrazierFlameOuter';
  outerFlameMesh.position.set(0, 0.99, 0);
  outerFlameMesh.renderOrder = 16;
  group.add(outerFlameMesh);

  const innerFlameMesh = new THREE.Mesh(assets.flameInnerGeo, innerFlameMat);
  innerFlameMesh.name = 'TempleBrazierFlameInner';
  innerFlameMesh.position.set(0, 1.00, 0);
  innerFlameMesh.rotation.y = Math.PI / 6;
  innerFlameMesh.renderOrder = 17;
  group.add(innerFlameMesh);

  // 7. Rising Ember Sparks (28-36 points per brazier drifting clearly above the bowl rim)
  const sparkCount = highFx ? 36 : 28;
  const embers = createRisingEmbersPoints(sparkCount, seed, tracker);
  group.add(embers.points);

  // 8. Calibrated PointLight (#ff8c2b default, distance: 7 default, decay: 2, castShadow = false ALWAYS)
  const lightColor = options.lightColor ? new THREE.Color(options.lightColor) : BRAZIER_LIGHT_COLOR;
  const dayLightIntensity = options.dayLightIntensity ?? DAY_LIGHT_INTENSITY;
  const nightLightIntensity = options.nightLightIntensity ?? NIGHT_LIGHT_INTENSITY;
  const lightDistance = options.lightDistance ?? 7;
  const flickerStrength = options.flickerStrength ?? 1.0;
  let dayFactor = (options.initialMode ?? 'day') === 'day' ? 1 : 0;
  let intensityScale = 1.0;
  const initialIntensity = THREE.MathUtils.lerp(nightLightIntensity, dayLightIntensity, dayFactor);
  const light = new THREE.PointLight(lightColor, initialIntensity, lightDistance, 2);
  light.name = 'TempleBrazierLight';
  light.castShadow = false;
  light.position.set(0, 1.38, 0);
  group.add(light);

  const applyLight = (flicker: number) => {
    const base = THREE.MathUtils.lerp(nightLightIntensity, dayLightIntensity, dayFactor);
    light.intensity = base * intensityScale * flicker;
  };

  const setDayFactor = (df: number) => {
    dayFactor = Math.max(0, Math.min(1, df));
    applyLight(1.0);
  };

  const setTimeOfDay = (mode: TempleTimeMode) => {
    setDayFactor(mode === 'day' ? 1 : 0);
  };

  const setLightIntensityScale = (scale: number) => {
    intensityScale = Math.max(0, scale);
    applyLight(1.0);
  };

  const update = (elapsedTime: number, _delta: number) => {
    outerFlameMat.uniforms.uTime.value = elapsedTime;
    innerFlameMat.uniforms.uTime.value = elapsedTime * 1.12;
    embers.material.uniforms.uTime.value = elapsedTime;

    const flickerWave =
      0.065 * Math.sin(elapsedTime * 7.8 + phase) +
      0.045 * Math.sin(elapsedTime * 14.3 + phase * 1.7);
    const flicker = Math.max(0.72, 0.90 + flickerWave * flickerStrength);

    const baseEmber = THREE.MathUtils.lerp(2.65, 1.75, dayFactor);
    coalMat.emissiveIntensity = baseEmber * flicker;
    applyLight(flicker);
  };

  return {
    group,
    light,
    setTimeOfDay,
    setDayFactor,
    setLightIntensityScale,
    update,
  };
}
