import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { fbm1D, mulberry32, type TempleResourceTracker } from './types';

export interface TemplePillarOptions {
  /** Total height of the pillar in world units (default 3.4). */
  height?: number;
  /** Base radius of the fluted shaft (default 0.34). */
  radius?: number;
  /** When true, cuts the shaft at an oblique jagged angle and omits the capital. */
  isBroken?: boolean;
  /** Deterministic seed for fracture noise and weathering variation (default 1.0). */
  seed?: number;
  /** Higher segment counts & 512px procedural maps when true (default true). */
  highFx?: boolean;
  /** Optional shared materials bundle to avoid regenerating textures per pillar. */
  materials?: TemplePillarMaterials;
  /** Optional resource tracker for unified arena disposal. */
  tracker?: TempleResourceTracker;
}

export interface TemplePillarMaterials {
  limestone: THREE.MeshStandardMaterial;
  antiqueGold: THREE.MeshStandardMaterial;
  textures: THREE.Texture[];
  dispose: () => void;
}

// ── Procedural Texture Synthesis (Weathered Limestone) ────────────────────────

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

function valueNoise2D(x: number, y: number, period: number, seed: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const p = Math.max(1, period);
  const wrap = (v: number) => ((v % p) + p) % p;

  const v00 = hash2D(wrap(x0), wrap(y0), seed);
  const v10 = hash2D(wrap(x0 + 1), wrap(y0), seed);
  const v01 = hash2D(wrap(x0), wrap(y0 + 1), seed);
  const v11 = hash2D(wrap(x0 + 1), wrap(y0 + 1), seed);

  const nx0 = v00 + (v10 - v00) * ux;
  const nx1 = v01 + (v11 - v01) * ux;
  return nx0 + (nx1 - nx0) * uy;
}

function fbmTileable(u: number, v: number, baseFreq: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = baseFreq;
  for (let o = 0; o < octaves; o += 1) {
    sum += amp * valueNoise2D(u * freq, v * freq, freq, seed + o * 31);
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return norm > 0 ? sum / norm : 0.5;
}

function configureSeamlessTexture(
  tex: THREE.Texture,
  isColor: boolean,
  repeatX = 2,
  repeatY = 3,
): THREE.Texture {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createFallbackTexture(r: number, g: number, b: number, isColor: boolean): THREE.DataTexture {
  const tex = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1, THREE.RGBAFormat);
  return configureSeamlessTexture(tex, isColor) as THREE.DataTexture;
}

interface LimestoneTextureSet {
  map: THREE.Texture;
  bumpMap: THREE.Texture;
  roughnessMap: THREE.Texture;
}

function createWeatheredLimestoneTextures(size = 512, seed = 41): LimestoneTextureSet {
  if (!canUseCanvas2D()) {
    return {
      map: createFallbackTexture(216, 207, 194, true),       // #d8cfc2
      bumpMap: createFallbackTexture(128, 128, 128, false),
      roughnessMap: createFallbackTexture(224, 224, 224, false), // ~0.88 roughness
    };
  }

  const albedoCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  albedoCanvas.width = bumpCanvas.width = roughCanvas.width = size;
  albedoCanvas.height = bumpCanvas.height = roughCanvas.height = size;

  const aCtx = albedoCanvas.getContext('2d');
  const bCtx = bumpCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');
  if (!aCtx || !bCtx || !rCtx) {
    return {
      map: createFallbackTexture(216, 207, 194, true),
      bumpMap: createFallbackTexture(128, 128, 128, false),
      roughnessMap: createFallbackTexture(224, 224, 224, false),
    };
  }

  const aImg = aCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const aData = aImg.data;
  const bData = bImg.data;
  const rData = rImg.data;

  // Base limestone #d8cfc2 -> RGB(216, 207, 194)
  const baseR = 216;
  const baseG = 207;
  const baseB = 194;

  for (let y = 0; y < size; y += 1) {
    const v = y / size;
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const idx = (y * size + x) * 4;

      const macro = fbmTileable(u, v, 4, 4, seed);
      const grain = fbmTileable(u, v, 18, 3, seed + 101);
      const stain = fbmTileable(u + 0.17, v + 0.31, 5, 4, seed + 211);
      const dustPatch = fbmTileable(u + 0.53, v + 0.19, 9, 3, seed + 419);
      const pit = valueNoise2D(u * 52, v * 52, 52, seed + 307);

      // Higher-contrast brown-gray weathering stains, dust mottling, and limestone pores
      const stainDark = Math.max(0, stain - 0.48) * 1.15;
      const dustDark = Math.max(0, dustPatch - 0.52) * 0.85;
      const pitMask = pit < 0.18 ? (0.18 - pit) / 0.18 : 0;
      const delta =
        (macro - 0.5) * 42 +
        (grain - 0.5) * 24 -
        stainDark * 58 -
        dustDark * 34 -
        pitMask * 32;

      aData[idx] = Math.max(0, Math.min(255, Math.round(baseR + delta - dustDark * 8)));
      aData[idx + 1] = Math.max(0, Math.min(255, Math.round(baseG + delta * 0.95 - stainDark * 12 - dustDark * 10)));
      aData[idx + 2] = Math.max(0, Math.min(255, Math.round(baseB + delta * 0.85 - stainDark * 22 - dustDark * 14)));
      aData[idx + 3] = 255;

      // High-contrast bump height [0..255] for crisp relief at bumpScale ~0.08
      const heightVal = Math.max(
        0,
        Math.min(255, Math.round(142 + (macro - 0.5) * 82 + (grain - 0.5) * 64 - pitMask * 86 - stainDark * 24)),
      );
      bData[idx] = bData[idx + 1] = bData[idx + 2] = heightVal;
      bData[idx + 3] = 255;

      // Roughness strictly in 0.80 .. 0.95 (204 .. 242)
      const rough01 = Math.min(
        0.95,
        Math.max(0.80, 0.82 + (1 - macro) * 0.07 + stainDark * 0.08 + dustDark * 0.05 + pitMask * 0.06),
      );
      const roughByte = Math.round(rough01 * 255);
      rData[idx] = rData[idx + 1] = rData[idx + 2] = roughByte;
      rData[idx + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  // Draw sharp, high-contrast hairline stone cracks with subtle eroded highlights & branches
  const rng = mulberry32(seed * 97 + 13);
  const crackCount = Math.max(16, Math.round(size / 20));
  const strokeCrack = (
    ctx: CanvasRenderingContext2D,
    pts: Array<[number, number]>,
    stroke: string,
    width: number,
    offsetX = 0,
    offsetY = 0,
  ) => {
    ctx.save();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pts[0][0] + offsetX, pts[0][1] + offsetY);
    for (let i = 1; i < pts.length; i += 1) {
      ctx.lineTo(pts[i][0] + offsetX, pts[i][1] + offsetY);
    }
    ctx.stroke();
    ctx.restore();
  };

  for (let c = 0; c < crackCount; c += 1) {
    let cx = rng() * size;
    let cy = rng() * size;
    let angle = rng() * Math.PI * 2;
    const steps = 7 + Math.floor(rng() * 11);
    const segLen = size * (0.014 + rng() * 0.024);
    const lineW = 0.8 + rng() * 1.3;

    const pts: Array<[number, number]> = [[cx, cy]];
    for (let s = 0; s < steps; s += 1) {
      angle += (rng() - 0.5) * 1.05;
      cx += Math.cos(angle) * segLen;
      cy += Math.sin(angle) * segLen;
      pts.push([cx, cy]);
    }

    // Eroded light lip beside crack + crisp dark brown-gray fissure core
    strokeCrack(aCtx, pts, 'rgba(236, 228, 214, 0.34)', lineW * 1.15, 0.9, 0.9);
    strokeCrack(aCtx, pts, 'rgba(62, 53, 44, 0.72)', lineW);
    strokeCrack(bCtx, pts, 'rgba(14, 14, 14, 0.92)', lineW * 1.25);
    strokeCrack(rCtx, pts, 'rgba(242, 242, 242, 0.92)', lineW * 1.25);

    // Optional fine forked hairline branch
    if (pts.length > 4 && rng() > 0.45) {
      const branchIdx = 2 + Math.floor(rng() * (pts.length - 3));
      let bx = pts[branchIdx][0];
      let by = pts[branchIdx][1];
      let bAngle = angle + (rng() > 0.5 ? 0.8 : -0.8);
      const bPts: Array<[number, number]> = [[bx, by]];
      for (let bs = 0; bs < 4; bs += 1) {
        bAngle += (rng() - 0.5) * 0.7;
        bx += Math.cos(bAngle) * segLen * 0.7;
        by += Math.sin(bAngle) * segLen * 0.7;
        bPts.push([bx, by]);
      }
      strokeCrack(aCtx, bPts, 'rgba(68, 58, 48, 0.58)', lineW * 0.7);
      strokeCrack(bCtx, bPts, 'rgba(22, 22, 22, 0.82)', lineW * 0.85);
    }
  }

  return {
    map: configureSeamlessTexture(new THREE.CanvasTexture(albedoCanvas), true),
    bumpMap: configureSeamlessTexture(new THREE.CanvasTexture(bumpCanvas), false),
    roughnessMap: configureSeamlessTexture(new THREE.CanvasTexture(roughCanvas), false),
  };
}

/**
 * Builds shared PBR materials for TemplePillar:
 * - Weathered Limestone (#d8cfc2 procedural map + bumpMap ~0.04 + roughnessMap 0.80-0.95 + vertexColors grounding)
 * - Antique Gold (#b89242, metalness 0.85, roughness 0.35)
 */
export function createTemplePillarMaterials(
  highFx = true,
  tracker?: TempleResourceTracker,
): TemplePillarMaterials {
  const texSet = createWeatheredLimestoneTextures(highFx ? 512 : 256);
  const textures = [texSet.map, texSet.bumpMap, texSet.roughnessMap];

  const limestone = new THREE.MeshStandardMaterial({
    color: '#ffffff', // Driven by procedural #d8cfc2 albedo + Fake AO & grounding vertexColors
    map: texSet.map,
    bumpMap: texSet.bumpMap,
    bumpScale: 0.08,
    roughnessMap: texSet.roughnessMap,
    roughness: 1.0, // Multiplied by roughnessMap (0.80 - 0.95)
    metalness: 0.03,
    vertexColors: true,
    envMapIntensity: 0.65,
  });

  const antiqueGold = new THREE.MeshStandardMaterial({
    color: '#b89242',
    metalness: 0.85,
    roughness: 0.35,
    envMapIntensity: 1.4,
  });

  if (tracker) {
    textures.forEach((t) => tracker.tex(t));
    tracker.mat(limestone);
    tracker.mat(antiqueGold);
  }

  return {
    limestone,
    antiqueGold,
    textures,
    dispose: () => {
      textures.forEach((t) => t.dispose());
      limestone.dispose();
      antiqueGold.dispose();
    },
  };
}

// ── Geometry Helpers ──────────────────────────────────────────────────────────

function createRoundedSquareShape(width: number, cornerRadius: number): THREE.Shape {
  const hw = width * 0.5;
  const r = Math.min(cornerRadius, hw * 0.45);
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

/**
 * Creates a beveled rounded-square slab resting at y = bottomY .. bottomY + thickness.
 */
function createBeveledSquareSlab(
  width: number,
  thickness: number,
  bottomY: number,
  bevelSize = 0.025,
  bevelThickness = 0.02,
): THREE.BufferGeometry {
  const innerWidth = Math.max(0.08, width - bevelSize * 2);
  const coreDepth = Math.max(0.015, thickness - bevelThickness * 2);
  const shape = createRoundedSquareShape(innerWidth, Math.min(innerWidth * 0.14, 0.06));
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: coreDepth,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments: 2,
    curveSegments: 6,
  });
  // Extrude runs along +Z; rotate -90 deg around X so extrusion runs upward along +Y
  geo.rotateX(-Math.PI * 0.5);
  geo.translate(0, bottomY + bevelThickness, 0);

  // Scale UVs into balanced stone density
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i += 1) {
    uv.setXY(i, uv.getX(i) * 0.75, uv.getY(i) * 0.75);
  }
  return geo;
}

/**
 * Creates a hollow rounded-square gold perimeter trim band around a plinth or abacus.
 */
function createSquareGoldTrimBand(
  outerWidth: number,
  bandThickness: number,
  bandHeight: number,
  bottomY: number,
): THREE.BufferGeometry {
  const shape = createRoundedSquareShape(outerWidth, Math.min(outerWidth * 0.13, 0.055));
  const innerW = Math.max(0.05, outerWidth - bandThickness * 2);
  const hole = createRoundedSquareShape(innerW, Math.min(innerW * 0.12, 0.04));
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: bandHeight,
    bevelEnabled: true,
    bevelThickness: Math.min(bandHeight * 0.28, 0.012),
    bevelSize: Math.min(bandThickness * 0.42, 0.012),
    bevelSegments: 2,
    curveSegments: 6,
  });
  geo.rotateX(-Math.PI * 0.5);
  geo.translate(0, bottomY, 0);
  return geo;
}

/**
 * Creates a thicker, embossed circular antique gold inlay collar hugging the fluted shaft.
 */
export function createCircularGoldBand(
  shaftRadiusAtY: number,
  centerY: number,
  bandHeight: number,
  radialSegs: number,
): THREE.BufferGeometry {
  const halfH = bandHeight * 0.5;
  const rInner = shaftRadiusAtY * 0.992;
  const rBody = shaftRadiusAtY * 1.054;
  const rCenterRidge = shaftRadiusAtY * 1.068;
  const rLip = shaftRadiusAtY * 1.076;
  const pts = [
    new THREE.Vector2(rInner, -halfH),
    new THREE.Vector2(rLip, -halfH * 0.82),
    new THREE.Vector2(rBody, -halfH * 0.56),
    new THREE.Vector2(rCenterRidge, -halfH * 0.16),
    new THREE.Vector2(rCenterRidge, halfH * 0.16),
    new THREE.Vector2(rBody, halfH * 0.56),
    new THREE.Vector2(rLip, halfH * 0.82),
    new THREE.Vector2(rInner, halfH),
  ];
  const geo = new THREE.LatheGeometry(pts, radialSegs);
  geo.translate(0, centerY, 0);
  return geo;
}

export const FLUTE_COUNT = 16;

function computeFractureOffsetY(
  fx: number,
  fz: number,
  radius: number,
  seed: number,
  maxBreakAmp: number,
  isCapInterior: boolean,
): number {
  const tiltCos = Math.cos(seed * 1.37);
  const tiltSin = Math.sin(seed * 1.37);
  const nx = fx / Math.max(0.05, radius);
  const nz = fz / Math.max(0.05, radius);
  const rNorm = Math.min(1, Math.hypot(nx, nz));

  // Oblique fracture plane + multi-frequency chiseled rock noise & terraced fracture steps
  const slantedPlane = (nx * tiltCos + nz * tiltSin) * 0.52;
  const rockRidge =
    Math.sin(nx * 4.6 + seed * 2.1) * Math.cos(nz * 4.3 - seed * 1.7) * 0.28 +
    Math.sin((nx * 7.8 - nz * 6.4) + seed * 3.3) * 0.14;
  const rimChips =
    rNorm > 0.02
      ? (fbm1D(Math.atan2(fz, fx) * 3.0, seed) - 0.5) * 0.34 * rNorm
      : 0;

  // Extra craggy rock chunks across the broken cross-section interior (never a flat plane!)
  let interiorCrag = 0;
  if (isCapInterior) {
    const radialChip =
      Math.cos(nx * 9.5 + nz * 8.2 + seed * 4.7) * 0.16 +
      Math.sin(rNorm * Math.PI * 3.2 + seed * 1.9) * 0.12;
    const steppedShelf = Math.round((rockRidge + radialChip) * 3.5) / 3.5;
    interiorCrag = (radialChip * 0.6 + steppedShelf * 0.4) * (1.0 - rNorm * 0.45);
  }

  return (slantedPlane + rockRidge + rimChips + interiorCrag) * maxBreakAmp;
}

/**
 * Builds a subdivided craggy rock fracture cap stitched cleanly to the jagged broken shaft rim.
 */
function createBrokenFractureCapGeometry(
  capRadius: number,
  baseRadius: number,
  capY: number,
  seed: number,
  maxBreakAmp: number,
  radialSegs: number,
  rings: number,
  ySign: 1 | -1 = 1,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  // Center vertex (ring 0)
  const centerY = capY + ySign * computeFractureOffsetY(0, 0, baseRadius, seed, maxBreakAmp, true);
  positions.push(0, centerY, 0);
  uvs.push(0.5, 0.5);

  // Concentric rings 1 .. rings (outermost ring matches the exact fluted shaft rim!)
  for (let ring = 1; ring <= rings; ring += 1) {
    const frac = ring / rings;
    const isOuterRim = ring === rings;
    for (let seg = 0; seg < radialSegs; seg += 1) {
      // Match Three.js CylinderGeometry theta convention: x = r * sin(theta), z = r * cos(theta)
      const theta = (seg / radialSegs) * Math.PI * 2;
      const baseX = Math.sin(theta) * capRadius * frac;
      const baseZ = Math.cos(theta) * capRadius * frac;
      const ang = Math.atan2(baseZ, baseX);
      const fluteWave = 0.5 + 0.5 * Math.sin(ang * FLUTE_COUNT);
      const fluteScale = 1.0 - 0.072 * fluteWave * frac;
      const fx = baseX * fluteScale;
      const fz = baseZ * fluteScale;
      const fy =
        capY +
        ySign * computeFractureOffsetY(fx, fz, baseRadius, seed, maxBreakAmp, !isOuterRim);

      positions.push(fx, fy, fz);
      uvs.push(0.5 + fx / (baseRadius * 2.2), 0.5 + fz / (baseRadius * 2.2));
    }
  }

  // Center fan triangles (flip winding when ySign === -1 so bottom fracture cap faces -Y outward)
  for (let seg = 0; seg < radialSegs; seg += 1) {
    const nextSeg = (seg + 1) % radialSegs;
    if (ySign > 0) {
      indices.push(0, 1 + seg, 1 + nextSeg);
    } else {
      indices.push(0, 1 + nextSeg, 1 + seg);
    }
  }

  // Quad strips between concentric rings
  for (let ring = 1; ring < rings; ring += 1) {
    const ringStart = 1 + (ring - 1) * radialSegs;
    const nextRingStart = 1 + ring * radialSegs;
    for (let seg = 0; seg < radialSegs; seg += 1) {
      const nextSeg = (seg + 1) % radialSegs;
      const a = ringStart + seg;
      const b = ringStart + nextSeg;
      const c = nextRingStart + seg;
      const d = nextRingStart + nextSeg;
      if (ySign > 0) {
        indices.push(a, c, d);
        indices.push(a, d, b);
      } else {
        indices.push(a, d, c);
        indices.push(a, b, d);
      }
    }
  }

  const capGeo = new THREE.BufferGeometry();
  capGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  capGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  capGeo.setIndex(indices);
  capGeo.computeVertexNormals();
  return capGeo;
}

export interface TempleFlutedDrumGeometryOptions {
  radius?: number;
  length?: number;
  radialSegments?: number;
  seed?: number;
  highFx?: boolean;
  /** Optional override for upper (+Y / right-facing when laid down) fracture amplitude to match upright broken pillars. */
  topBreakAmp?: number;
  /** Optional override for lower (-Y) fracture amplitude. */
  bottomBreakAmp?: number;
}

export interface TempleFlutedDrumGeometries {
  shaft: THREE.BufferGeometry;
  topCap: THREE.BufferGeometry;
  bottomCap: THREE.BufferGeometry;
  radialSegments: number;
}

/**
 * Reusable 16-flute short column drum generator derived directly from TemplePillar's shaft & fracture math.
 * Centered at y = 0 (spanning -length/2 .. +length/2) with layered-noise craggy fracture caps on BOTH ends.
 */
export function createTempleFlutedDrumGeometries(
  options: TempleFlutedDrumGeometryOptions = {},
): TempleFlutedDrumGeometries {
  const radius = Math.max(0.14, options.radius ?? 0.28);
  const length = Math.max(0.45, options.length ?? 1.15);
  const highFx = options.highFx ?? true;
  const radialSegs = Math.max(24, Math.min(28, Math.round(options.radialSegments ?? (highFx ? 28 : 24))));
  const seed = options.seed ?? 1.0;
  const topSeed = seed;
  const bottomSeed = seed + 17.43;

  const halfL = length * 0.5;
  const topRadius = radius * 0.96;
  const bottomRadius = radius;
  const heightSegs = highFx ? 10 : 6;
  const topBreakAmp = options.topBreakAmp ?? Math.min(length * 0.23, 0.26);
  const bottomBreakAmp = options.bottomBreakAmp ?? Math.min(length * 0.17, 0.19);

  const shaft = new THREE.CylinderGeometry(
    topRadius,
    bottomRadius,
    length,
    radialSegs,
    heightSegs,
    true, // Open-ended; sealed cleanly on both sides by craggy fracture caps
  );

  const pos = shaft.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const r = Math.hypot(vx, vz);
    const yNorm = Math.max(0, Math.min(1, (vy + halfL) / Math.max(0.001, length)));

    let fx = vx;
    let fz = vz;
    if (r > 0.008) {
      const ang = Math.atan2(vz, vx);
      const fluteWave = 0.5 + 0.5 * Math.sin(ang * FLUTE_COUNT);
      // Slight subtle weathering irregularity along drum body while keeping rim stitch exact
      const rimMask = Math.min(1, yNorm * 4, (1 - yNorm) * 4);
      const chip = Math.sin(ang * 5.0 + yNorm * 9.0 + seed * 2.7) * 0.008 * rimMask;
      const fluteScale = 1.0 - 0.072 * fluteWave + chip;
      fx = vx * fluteScale;
      fz = vz * fluteScale;
      pos.setX(i, fx);
      pos.setZ(i, fz);
    }

    if (yNorm > 0.68) {
      const topFactor = (yNorm - 0.68) / 0.32;
      const dy = computeFractureOffsetY(fx, fz, radius, topSeed, topBreakAmp, false);
      pos.setY(i, vy + dy * topFactor);
    } else if (yNorm < 0.28) {
      const botFactor = (0.28 - yNorm) / 0.28;
      const dy = computeFractureOffsetY(fx, fz, radius, bottomSeed, bottomBreakAmp, false);
      pos.setY(i, vy - dy * botFactor);
    }
  }

  shaft.computeVertexNormals();

  // Match upright TemplePillar's 5-ring craggy cross-section detail on highFx
  const rings = highFx ? 5 : 3;
  const topCap = createBrokenFractureCapGeometry(
    topRadius,
    radius,
    halfL,
    topSeed,
    topBreakAmp,
    radialSegs,
    rings,
    1,
  );
  const bottomCap = createBrokenFractureCapGeometry(
    bottomRadius,
    radius,
    -halfL,
    bottomSeed,
    bottomBreakAmp,
    radialSegs,
    rings,
    -1,
  );

  return { shaft, topCap, bottomCap, radialSegments: radialSegs };
}

/**
 * Creates a 16-flute tapered limestone shaft (top taper ~0.92) with optional oblique jagged break
 * and subdivided rocky fracture cross-section cap.
 */
function createPillarFlutedShaftGeometries(
  radius: number,
  shaftHeight: number,
  shaftBottomY: number,
  isBroken: boolean,
  seed: number,
  highFx: boolean,
): THREE.BufferGeometry[] {
  const radialSegs = highFx ? 64 : 40;
  const heightSegs = isBroken ? 10 : 6;
  const topRadius = radius * 0.92;
  const geo = new THREE.CylinderGeometry(
    topRadius,
    radius,
    shaftHeight,
    radialSegs,
    heightSegs,
    isBroken, // Open-ended when broken so our multi-ring rocky fracture cap seals the top
  );
  geo.translate(0, shaftBottomY + shaftHeight * 0.5, 0);

  const pos = geo.attributes.position;
  const maxBreakAmp = Math.min(shaftHeight * 0.30, 0.38);

  for (let i = 0; i < pos.count; i += 1) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const r = Math.hypot(vx, vz);
    const yNorm = Math.max(0, Math.min(1, (vy - shaftBottomY) / Math.max(0.001, shaftHeight)));

    let fx = vx;
    let fz = vz;
    if (r > 0.008) {
      const ang = Math.atan2(vz, vx);
      // 16 concave flutes carved via Sine wave + subtle classical entasis swell
      const fluteWave = 0.5 + 0.5 * Math.sin(ang * FLUTE_COUNT);
      const entasis = 1.0 + Math.sin(yNorm * Math.PI) * 0.022;
      const fluteScale = entasis * (1.0 - 0.072 * fluteWave);
      fx = vx * fluteScale;
      fz = vz * fluteScale;
      pos.setX(i, fx);
      pos.setZ(i, fz);
    }

    if (isBroken && yNorm > 0.76) {
      const topFactor = (yNorm - 0.76) / 0.24;
      const dy = computeFractureOffsetY(fx, fz, radius, seed, maxBreakAmp, false);
      pos.setY(i, vy + dy * topFactor);
    }
  }

  geo.computeVertexNormals();
  const result: THREE.BufferGeometry[] = [geo];

  if (isBroken) {
    const rings = highFx ? 5 : 3;
    result.push(
      createBrokenFractureCapGeometry(
        topRadius,
        radius,
        shaftBottomY + shaftHeight,
        seed,
        maxBreakAmp,
        radialSegs,
        rings,
      ),
    );
  }

  return result;
}

interface StoneVertexColorContext {
  seed: number;
  applyFluteValleyAo?: boolean;
  shaftBottomY?: number;
  shaftTopY?: number;
  isFractureCap?: boolean;
}

/**
 * Normalizes any geometry to non-indexed with identical attributes so BufferGeometryUtils.mergeGeometries
 * never fails due to attribute or index mismatches, and bakes Fake AO (flute valleys + base plinth grounding).
 */
function normalizeForMerge(
  source: THREE.BufferGeometry,
  colorCtx: StoneVertexColorContext | null,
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

  // Strip any unexpected attributes (e.g., tangent) so all merged parts share an identical schema
  for (const attrName of Object.keys(geo.attributes)) {
    if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv') {
      geo.deleteAttribute(attrName);
    }
  }

  if (colorCtx) {
    const { seed, applyFluteValleyAo, shaftBottomY = 0, shaftTopY = 1, isFractureCap } = colorCtx;
    const colors = new Float32Array(pos.count * 3);
    const groundHeight = 0.92;
    const shaftSpan = Math.max(0.01, shaftTopY - shaftBottomY);

    for (let i = 0; i < pos.count; i += 1) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const rHoriz = Math.hypot(vx, vz);
      const ang = Math.atan2(vz, vx);
      const mossWave = 0.82 + 0.36 * Math.sin(ang * 3.0 + seed * 2.3) * Math.cos(ang * 2.0 - seed);
      const h = Math.max(0, Math.min(1, vy / (groundHeight * mossWave)));
      const groundFactor = (1 - h) * (1 - h);

      // Base Fake AO: darker shadow + muted olive-moss tint near y = 0 so the pillar anchors to floor
      const baseShade = 1.0 - groundFactor * 0.32;
      let r = baseShade * (1.0 - groundFactor * 0.14);
      let g = baseShade * (1.0 - groundFactor * 0.04);
      let b = baseShade * (1.0 - groundFactor * 0.22);

      // Flute Valley Fake Ambient Occlusion: darken inside concave Sine-wave grooves
      if (applyFluteValleyAo && rHoriz > 0.02) {
        const yShaftNorm = Math.max(0, Math.min(1, (vy - shaftBottomY) / shaftSpan));
        const endFade = Math.min(1, yShaftNorm * 10, (1 - yShaftNorm) * 10);
        const valleyDepth = Math.pow(0.5 + 0.5 * Math.sin(ang * FLUTE_COUNT), 1.25);
        const fluteAo = 1.0 - valleyDepth * 0.25 * endFade;
        r *= fluteAo;
        g *= fluteAo * 0.99;
        b *= fluteAo * 0.96;
      }

      // Subtle warm-gray inner stone shading on fractured broken top cross-section
      if (isFractureCap) {
        const chipShade = 0.86 + 0.12 * Math.sin(vx * 9.0 + vz * 8.0 + seed);
        r *= chipShade * 0.97;
        g *= chipShade * 0.96;
        b *= chipShade * 0.93;
      }

      colors[i * 3] = Math.max(0.36, Math.min(1, r));
      colors[i * 3 + 1] = Math.max(0.38, Math.min(1, g));
      colors[i * 3 + 2] = Math.max(0.34, Math.min(1, b));
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }

  return geo;
}

// ── Public Pillar Builder ─────────────────────────────────────────────────────

/**
 * Builds a procedural Classical Temple Pillar as a THREE.Group containing strictly 2 merged meshes:
 * 1. `TemplePillarStone` — 2-tier beveled square plinth + circular base + 16-flute tapered shaft + optional Lathe capital & beveled abacus
 * 2. `TemplePillarGold` — plinth top gold rim + 3 shaft antique gold inlay bands + optional abacus gold rim
 *
 * All meshes have castShadow = true and receiveShadow = true.
 */
export function createTemplePillar(options: TemplePillarOptions = {}): THREE.Group {
  const height = Math.max(0.85, options.height ?? 3.4);
  const radius = Math.max(0.16, options.radius ?? 0.34);
  const isBroken = Boolean(options.isBroken);
  const seed = options.seed ?? 1.0;
  const highFx = options.highFx ?? true;
  const tracker = options.tracker;
  const materials = options.materials ?? createTemplePillarMaterials(highFx, tracker);

  const stoneEntries: Array<{ geo: THREE.BufferGeometry; ctx: StoneVertexColorContext }> = [];
  const goldParts: THREE.BufferGeometry[] = [];
  const radialSegs = highFx ? 32 : 20;

  // ── 1. Base (2-tier beveled square plinth + bolder gold rim + circular molded base) ──
  const plinth1H = 0.15;
  const plinth2H = 0.13;
  const plinth1W = radius * 2.78;
  const plinth2W = radius * 2.38;

  stoneEntries.push({
    geo: createBeveledSquareSlab(plinth1W, plinth1H, 0, 0.024, 0.018),
    ctx: { seed },
  });
  stoneEntries.push({
    geo: createBeveledSquareSlab(plinth2W, plinth2H, plinth1H, 0.022, 0.016),
    ctx: { seed },
  });

  // Prominent antique gold inlay band along the top rim of the upper square plinth
  const plinthTopY = plinth1H + plinth2H;
  goldParts.push(
    createSquareGoldTrimBand(plinth2W * 1.01, 0.044, 0.042, plinthTopY - 0.020),
  );

  // Circular molded Attic base tier supporting the fluted shaft
  const circBaseH = 0.24;
  const baseProfile = [
    new THREE.Vector2(radius * 1.24, 0.0),
    new THREE.Vector2(radius * 1.28, circBaseH * 0.22),
    new THREE.Vector2(radius * 1.16, circBaseH * 0.44),
    new THREE.Vector2(radius * 1.04, circBaseH * 0.66),
    new THREE.Vector2(radius * 1.12, circBaseH * 0.86),
    new THREE.Vector2(radius * 1.01, circBaseH),
  ];
  const circularBase = new THREE.LatheGeometry(baseProfile, radialSegs);
  circularBase.translate(0, plinthTopY, 0);
  stoneEntries.push({ geo: circularBase, ctx: { seed } });

  // ── 2. Fluted Shaft (16 flutes via Sine wave, 0.92 top taper + Flute Valley Fake AO) ──
  const shaftBottomY = plinthTopY + circBaseH;
  const capitalTotalH = isBroken ? 0 : 0.42;
  const shaftHeight = Math.max(0.32, height - shaftBottomY - capitalTotalH);
  const shaftTopY = shaftBottomY + shaftHeight;

  const shaftGeos = createPillarFlutedShaftGeometries(
    radius,
    shaftHeight,
    shaftBottomY,
    isBroken,
    seed,
    highFx,
  );
  stoneEntries.push({
    geo: shaftGeos[0],
    ctx: { seed, applyFluteValleyAo: true, shaftBottomY, shaftTopY },
  });
  if (shaftGeos[1]) {
    stoneEntries.push({
      geo: shaftGeos[1],
      ctx: { seed, isFractureCap: true },
    });
  }

  // ── 3. Embossed Gold Inlay Bands (3 thicker rings along shaft: base, mid, under capital) ──
  const bandPositions = isBroken
    ? shaftHeight >= 1.15
      ? [0.10, 0.50]
      : [0.14]
    : [0.08, 0.50, 0.92];
  const bandHeight = Math.min(0.088, Math.max(0.052, shaftHeight * 0.042));

  for (const t of bandPositions) {
    const bandY = shaftBottomY + shaftHeight * t;
    const taperAtT = 1.0 - 0.08 * t; // Matches 1.0 -> 0.92 shaft taper
    const entasisAtT = 1.0 + Math.sin(t * Math.PI) * 0.022;
    const shaftRAtT = radius * taperAtT * entasisAtT;
    goldParts.push(createCircularGoldBand(shaftRAtT, bandY, bandHeight, radialSegs));
  }

  // ── 4. Capital (Lathe flared echinus + beveled square Abacus + bold gold frieze rim) ──
  if (!isBroken) {
    const capBottomY = shaftTopY;
    const echinusH = 0.24;
    const echinusPts = [
      new THREE.Vector2(radius * 0.92, 0.0),
      new THREE.Vector2(radius * 0.98, echinusH * 0.18),
      new THREE.Vector2(radius * 1.09, echinusH * 0.46),
      new THREE.Vector2(radius * 1.24, echinusH * 0.80),
      new THREE.Vector2(radius * 1.30, echinusH),
    ];
    const echinusGeo = new THREE.LatheGeometry(echinusPts, radialSegs);
    echinusGeo.translate(0, capBottomY, 0);
    stoneEntries.push({ geo: echinusGeo, ctx: { seed } });

    const abacusW = radius * 2.66;
    const abacusH = 0.18;
    const abacusBottomY = capBottomY + echinusH;
    stoneEntries.push({
      geo: createBeveledSquareSlab(abacusW, abacusH, abacusBottomY, 0.022, 0.016),
      ctx: { seed },
    });

    // Raised gold inlay frieze rim beneath the abacus overhang
    goldParts.push(
      createSquareGoldTrimBand(abacusW * 0.98, 0.044, 0.048, abacusBottomY - 0.012),
    );
  }

  // ── 5. Merge by Material to Minimize Draw Calls (2 Meshes total) ──
  const normalizedStone = stoneEntries.map(({ geo, ctx }) => normalizeForMerge(geo, ctx));
  const normalizedGold = goldParts.map((g) => normalizeForMerge(g, null));

  const mergedStone = mergeGeometries(normalizedStone, false);
  normalizedStone.forEach((g) => g.dispose());
  const mergedGold = mergeGeometries(normalizedGold, false);
  normalizedGold.forEach((g) => g.dispose());

  const group = new THREE.Group();
  group.name = isBroken ? 'TemplePillarBroken' : 'TemplePillar';

  if (mergedStone) {
    if (tracker) tracker.geo(mergedStone);
    const stoneMesh = new THREE.Mesh(mergedStone, materials.limestone);
    stoneMesh.name = 'TemplePillarStone';
    stoneMesh.castShadow = true;
    stoneMesh.receiveShadow = true;
    group.add(stoneMesh);
  }

  if (mergedGold) {
    if (tracker) tracker.geo(mergedGold);
    const goldMesh = new THREE.Mesh(mergedGold, materials.antiqueGold);
    goldMesh.name = 'TemplePillarGold';
    goldMesh.castShadow = true;
    goldMesh.receiveShadow = true;
    group.add(goldMesh);
  }

  return group;
}
