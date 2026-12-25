import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry32, type TempleResourceTracker } from './types';

export type IvyVineKind = 'climbing' | 'hanging';

export interface IvyVineSpec {
  /** 'climbing' hugs stone surfaces; 'hanging' adds a denser crevice tuft and cascades under gravity. */
  kind: IvyVineKind;
  /** Control points defining the organic CatmullRomCurve3 vine path. */
  points: THREE.Vector3[];
  /** Stem radius at the root/anchor (default 0.020 climbing, 0.012 hanging). */
  startRadius?: number;
  /** Stem radius at the tip (default 0.005 climbing, 0.004 hanging). */
  endRadius?: number;
  /** Approximate outward surface normal hint so leaves fan away from stone instead of sinking in. */
  outwardHint?: THREE.Vector3;
  /** Leaf count multiplier for this vine (default 1.0). */
  density?: number;
}

export interface IvyMaterials {
  leafMaterial: THREE.MeshStandardMaterial;
  stemMaterial: THREE.MeshStandardMaterial;
  leafTexture: THREE.Texture;
  /** Shared GPU wind-sway uniform driven by elapsedTime (zero CPU vertex rebuilds!). */
  windTimeUniform: { value: number };
  /** Updates the subtle mountain-breeze sway phase for hanging ivy tendril tips. */
  setWindTime: (elapsedTime: number) => void;
  dispose: () => void;
}

export interface IvyVineBuildOptions {
  /** List of climbing & hanging vine specs to generate. */
  vines: IvyVineSpec[];
  /** Deterministic seed controlling leaf jitter, angles, scale, and color variation. */
  seed?: number;
  /** Higher stem segments & leaf density when true (default true). */
  highFx?: boolean;
  /** Optional shared IvyMaterials bundle to reuse the 256x256 leaf texture across ruins. */
  materials?: IvyMaterials;
  /** Optional resource tracker for unified arena disposal. */
  tracker?: TempleResourceTracker;
  /** Optional mesh names for debugging & unit tests. */
  stemMeshName?: string;
  leafMeshName?: string;
}

// ── Procedural 256x256 English Ivy Alpha-Cutout CanvasTexture ─────────────────

function canUseCanvas2D(): boolean {
  if (typeof document === 'undefined') return false;
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) return false;
  return true;
}

const ivyLeafTextureCache = new Map<string, THREE.Texture>();

export function disposeIvyTextureCache(): void {
  for (const tex of ivyLeafTextureCache.values()) {
    tex.dispose();
  }
  ivyLeafTextureCache.clear();
}

/**
 * Synthesizes a 256x256 transparent-background English Ivy leaf texture (5-lobed silhouette,
 * natural #4c6b32 -> #6d8c45 gradient, delicate pale leaf veins, and crisp alpha cutout).
 */
export function createProceduralIvyLeafTexture(size = 256): THREE.Texture {
  const hasCanvas = canUseCanvas2D();
  const cacheKey = `${size}_${hasCanvas ? 1 : 0}`;
  const cached = ivyLeafTextureCache.get(cacheKey);
  if (cached) return cached;

  if (!hasCanvas) {
    const tex = new THREE.DataTexture(new Uint8Array([92, 124, 59, 255]), 1, 1, THREE.RGBAFormat);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    ivyLeafTextureCache.set(cacheKey, tex);
    return tex;
  }

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const tex = new THREE.DataTexture(new Uint8Array([92, 124, 59, 255]), 1, 1, THREE.RGBAFormat);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  ctx.clearRect(0, 0, size, size);
  const s = size / 256;
  const px = (v: number) => v * s;

  // 1. Short petiole stem at bottom center (anchors neatly to geometry pivot at y = 0)
  ctx.save();
  ctx.strokeStyle = '#4c6230';
  ctx.lineWidth = px(6.5);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(px(128), px(252));
  ctx.lineTo(px(128), px(214));
  ctx.stroke();
  ctx.restore();

  // 2. Crisp 5-lobed English Ivy silhouette path
  const traceIvyPath = () => {
    ctx.beginPath();
    // Base sinus right above petiole
    ctx.moveTo(px(128), px(216));
    // Lower-right basal lobe
    ctx.bezierCurveTo(px(148), px(230), px(184), px(228), px(200), px(200));
    // Notch between basal and lateral right lobe
    ctx.quadraticCurveTo(px(184), px(182), px(188), px(166));
    // Sharp lateral right lobe
    ctx.bezierCurveTo(px(214), px(158), px(238), px(134), px(240), px(106));
    // Deep sinus between lateral right and central main lobe
    ctx.bezierCurveTo(px(210), px(104), px(188), px(112), px(174), px(116));
    // Sweeping right edge up to central pointed apex
    ctx.bezierCurveTo(px(178), px(80), px(162), px(40), px(128), px(12));
    // Sweeping left edge from central apex down to left sinus
    ctx.bezierCurveTo(px(94), px(40), px(78), px(80), px(82), px(116));
    // Deep sinus to lateral left lobe
    ctx.bezierCurveTo(px(68), px(112), px(46), px(104), px(16), px(106));
    // Sharp lateral left lobe
    ctx.bezierCurveTo(px(18), px(134), px(42), px(158), px(68), px(166));
    // Notch to lower-left basal lobe
    ctx.quadraticCurveTo(px(72), px(182), px(56), px(200));
    // Lower-left basal lobe back to petiole
    ctx.bezierCurveTo(px(72), px(228), px(108), px(230), px(128), px(216));
    ctx.closePath();
  };

  // Fill with rich botanical green gradient (#4c6b32 -> #6d8c45)
  traceIvyPath();
  const grad = ctx.createRadialGradient(px(128), px(124), px(14), px(128), px(134), px(126));
  grad.addColorStop(0.0, '#6d8c45');
  grad.addColorStop(0.58, '#5c7c3b');
  grad.addColorStop(1.0, '#4c6b32');
  ctx.fillStyle = grad;
  ctx.fill();

  // Clip interior for subtle organic leaf surface mottling & veins
  ctx.save();
  traceIvyPath();
  ctx.clip();

  // Subtle sunlit highlight across upper central lobe
  const lobeGlow = ctx.createLinearGradient(px(128), px(20), px(128), px(220));
  lobeGlow.addColorStop(0, 'rgba(136, 168, 86, 0.28)');
  lobeGlow.addColorStop(0.5, 'rgba(109, 140, 69, 0.08)');
  lobeGlow.addColorStop(1, 'rgba(54, 78, 34, 0.24)');
  ctx.fillStyle = lobeGlow;
  ctx.fillRect(0, 0, size, size);

  // Delicate pale veins radiating palmately from petiole base (128, 212)
  const drawVein = (
    x0: number,
    y0: number,
    cx: number,
    cy: number,
    x1: number,
    y1: number,
    width: number,
    alpha: number,
  ) => {
    ctx.strokeStyle = `rgba(182, 206, 134, ${alpha})`;
    ctx.lineWidth = px(width);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(px(x0), px(y0));
    ctx.quadraticCurveTo(px(cx), px(cy), px(x1), px(y1));
    ctx.stroke();
  };

  // Central midrib + 4 primary lobe veins
  drawVein(128, 212, 128, 120, 128, 24, 3.0, 0.56);
  drawVein(128, 206, 174, 154, 228, 112, 2.3, 0.48);
  drawVein(128, 206, 82, 154, 28, 112, 2.3, 0.48);
  drawVein(128, 212, 162, 210, 192, 198, 1.8, 0.42);
  drawVein(128, 212, 94, 210, 64, 198, 1.8, 0.42);

  // Fine secondary veinlets branching off the midrib
  drawVein(128, 148, 146, 124, 164, 102, 1.3, 0.34);
  drawVein(128, 148, 110, 124, 92, 102, 1.3, 0.34);
  drawVein(128, 102, 144, 82, 154, 62, 1.15, 0.30);
  drawVein(128, 102, 112, 82, 102, 62, 1.15, 0.30);

  ctx.restore();

  // Subtle dark leaf margin edge for crisp cutout contrast
  traceIvyPath();
  ctx.strokeStyle = 'rgba(46, 66, 28, 0.55)';
  ctx.lineWidth = px(2.4);
  ctx.stroke();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  ivyLeafTextureCache.set(cacheKey, texture);
  return texture;
}

/**
 * Attaches a lightweight GPU vertex-shader breeze sway (sin(uWindTime * 1.4 + phase))
 * strictly affecting vertices/instances with non-zero aWindSway.x (hanging tendril tips).
 * Climbing vines carry aWindSway.x = 0 and stay locked firmly to stone.
 */
function attachIvyWindSwayHook(
  material: THREE.MeshStandardMaterial,
  windTimeUniform: { value: number },
  cacheKey: string,
): void {
  material.customProgramCacheKey = () => cacheKey;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windTimeUniform;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec2 aWindSway;
uniform float uWindTime;`,
      )
      .replace(
        '#include <project_vertex>',
        `vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
#endif
if (aWindSway.x > 0.0001) {
  float swayWave = sin(uWindTime * 1.4 + aWindSway.y);
  float swayCross = cos(uWindTime * 0.95 + aWindSway.y * 1.3) * 0.45;
  mvPosition.x += swayWave * aWindSway.x;
  mvPosition.z += swayCross * aWindSway.x;
}
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`,
      );
  };
}

/**
 * Creates shared PBR materials for procedural 3D ivy leaves (alpha-cutout) and thin woody stems,
 * equipped with zero-GC GPU wind sway strictly for hanging tendril tips.
 */
export function createIvyMaterials(tracker?: TempleResourceTracker): IvyMaterials {
  const leafTexture = createProceduralIvyLeafTexture(256);
  const windTimeUniform = { value: 0 };

  const leafMaterial = new THREE.MeshStandardMaterial({
    map: leafTexture,
    color: '#ffffff', // Multiplied by per-instance color tint
    alphaTest: 0.5,
    side: THREE.DoubleSide,
    roughness: 0.65,
    metalness: 0.0,
    emissive: '#14200d',
    emissiveIntensity: 0.12,
  });
  attachIvyWindSwayHook(leafMaterial, windTimeUniform, 'temple-ivy-leaf-wind-sway');

  const stemMaterial = new THREE.MeshStandardMaterial({
    color: '#4a472e',
    roughness: 0.9,
    metalness: 0.02,
    emissive: '#111109',
    emissiveIntensity: 0.06,
  });
  attachIvyWindSwayHook(stemMaterial, windTimeUniform, 'temple-ivy-stem-wind-sway');

  if (tracker) {
    // Cached ivy leaf texture persists across matches; only track per-instance materials
    tracker.mat(leafMaterial);
    tracker.mat(stemMaterial);
  }

  return {
    leafMaterial,
    stemMaterial,
    leafTexture,
    windTimeUniform,
    setWindTime: (elapsedTime: number) => {
      windTimeUniform.value = elapsedTime;
    },
    dispose: () => {
      leafMaterial.dispose();
      stemMaterial.dispose();
    },
  };
}

// ── Curved Leaf Geometry (PlaneGeometry 2x2 with Base Pivot) ──────────────────

/**
 * Builds a small, naturally curved 3D ivy leaf from PlaneGeometry(w, h, 2, 2)
 * with vertices arched slightly along midrib & length and pivot moved to the leaf petiole base (y = 0).
 */
export function createCurvedIvyLeafGeometry(width = 0.066, height = 0.074): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, height, 2, 2);
  // Shift pivot to bottom center (petiole base) so leaf extends along +Y
  geo.translate(0, height * 0.5, 0);

  const pos = geo.attributes.position;
  const halfW = Math.max(0.001, width * 0.5);
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const nx = x / halfW; // -1 .. +1
    const ny = Math.max(0, Math.min(1, y / Math.max(0.001, height))); // 0 .. 1

    // Gentle midrib cup + natural forward arch & slight tip droop (never a flat paper card)
    const archAlongLength = Math.sin(ny * Math.PI) * 0.011 - ny * ny * 0.013;
    const cupAcrossWidth = Math.abs(nx) * 0.0065 * Math.sin(ny * Math.PI);
    pos.setZ(i, archAlongLength + cupAcrossWidth);
  }

  geo.computeVertexNormals();
  return geo;
}

// ── Tapered Tube Stem Geometry ────────────────────────────────────────────────

/**
 * Builds a thin, smoothly tapered stem geometry along a CatmullRomCurve3
 * (thickest at root startRadius ~0.018-0.025, tapering cleanly to endRadius ~0.004-0.005 at tip).
 */
export function createTaperedVineTubeGeometry(
  curve: THREE.CatmullRomCurve3,
  tubularSegments: number,
  startRadius: number,
  endRadius: number,
  radialSegments = 5,
  windSwayAmp = 0,
  windPhase = 0,
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const ringStride = radialSegments + 1;
  const vertexCount = (tubularSegments + 1) * ringStride;

  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  const windSway = new Float32Array(vertexCount * 2);
  const indices: number[] = [];

  const pt = new THREE.Vector3();
  const normalVec = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i += 1) {
    const u = i / tubularSegments;
    curve.getPointAt(u, pt);
    // Smooth taper from startRadius down to endRadius
    const radius = startRadius + (endRadius - startRadius) * Math.pow(u, 0.85);
    // Pinned at crevice root (u = 0), swaying smoothly toward free hanging tip (u = 1)
    const swayWeight = windSwayAmp > 0 ? Math.pow(u, 1.55) * windSwayAmp : 0;
    const N = frames.normals[i];
    const B = frames.binormals[i];

    for (let j = 0; j <= radialSegments; j += 1) {
      const v = j / radialSegments;
      const theta = v * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      normalVec.set(
        cosT * N.x + sinT * B.x,
        cosT * N.y + sinT * B.y,
        cosT * N.z + sinT * B.z,
      ).normalize();

      const idx = i * ringStride + j;
      positions[idx * 3] = pt.x + radius * normalVec.x;
      positions[idx * 3 + 1] = pt.y + radius * normalVec.y;
      positions[idx * 3 + 2] = pt.z + radius * normalVec.z;

      normals[idx * 3] = normalVec.x;
      normals[idx * 3 + 1] = normalVec.y;
      normals[idx * 3 + 2] = normalVec.z;

      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = v;

      windSway[idx * 2] = swayWeight;
      windSway[idx * 2 + 1] = windPhase;
    }
  }

  for (let i = 0; i < tubularSegments; i += 1) {
    for (let j = 0; j < radialSegments; j += 1) {
      const a = i * ringStride + j;
      const b = (i + 1) * ringStride + j;
      const c = (i + 1) * ringStride + (j + 1);
      const d = i * ringStride + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('aWindSway', new THREE.BufferAttribute(windSway, 2));
  geo.setIndex(indices);
  return geo;
}

/**
 * Helper to construct a hanging gravity-swayed tendril curve starting at an anchor crevice.
 */
export function createHangingTendrilPoints(
  anchor: THREE.Vector3,
  dropLength: number,
  swayAmpX: number,
  swayAmpZ: number,
  phase: number,
  outwardZ = 0.02,
): THREE.Vector3[] {
  const segs = 5;
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= segs; i += 1) {
    const t = i / segs;
    // Slight outward push right out of the crevice before dropping under gravity with gentle wave
    const sway = Math.sin(t * Math.PI * 1.65 + phase) * t;
    const x = anchor.x + sway * swayAmpX;
    const y = anchor.y - dropLength * t;
    const z = anchor.z + Math.sin(t * Math.PI * 0.85) * outwardZ + Math.cos(t * Math.PI * 1.4 + phase) * swayAmpZ * t;
    pts.push(new THREE.Vector3(x, y, z));
  }
  return pts;
}

// ── Color Palette (Sunlit Olive, Mid Green, Shaded Deep Green, 5-8% Dry Accent) ─

const LEAF_TINT_SUNLIT = new THREE.Color('#dceca8');
const LEAF_TINT_MID = new THREE.Color('#b6cf8e');
const LEAF_TINT_SHADED = new THREE.Color('#7d9662');
const LEAF_TINT_DRY = new THREE.Color('#d2ba76');

function pickLeafTint(rand: () => number, target: THREE.Color): THREE.Color {
  const r = rand();
  if (r < 0.065) {
    // 6.5% subtle dry yellow-brown accent leaf
    return target.copy(LEAF_TINT_DRY).lerp(LEAF_TINT_MID, rand() * 0.25);
  }
  if (r < 0.42) {
    // Sunlit bright olive
    return target.copy(LEAF_TINT_SUNLIT).lerp(LEAF_TINT_MID, rand() * 0.45);
  }
  if (r < 0.80) {
    // Mid natural green
    return target.copy(LEAF_TINT_MID).lerp(LEAF_TINT_SHADED, rand() * 0.35);
  }
  // Shaded deep green
  return target.copy(LEAF_TINT_SHADED).lerp(LEAF_TINT_MID, rand() * 0.25);
}

// ── Public Reusable Ivy Vine Builder ──────────────────────────────────────────

interface LeafTransformSample {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  scale: number;
  color: THREE.Color;
  windWeight: number;
  windPhase: number;
}

/**
 * Builds a complete, lightweight 3D Ivy Vine group reusable across archways, pillars, and ruins:
 * - 1 merged Mesh for all thin tapered vine stems (`IvyVineStems` by default)
 * - 1 InstancedMesh for all small curved alpha-cutout ivy leaves (`IvyVineLeaves` by default)
 */
export function buildIvyVines(options: IvyVineBuildOptions): THREE.Group {
  const seed = options.seed ?? 1.0;
  const highFx = options.highFx ?? true;
  const tracker = options.tracker;
  const materials = options.materials ?? createIvyMaterials(tracker);
  const rand = mulberry32(Math.floor(Math.abs(seed) * 100000) + 4219);

  const stemParts: THREE.BufferGeometry[] = [];
  const leafSamples: LeafTransformSample[] = [];

  const pt = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const outward = new THREE.Vector3();
  const sideVec = new THREE.Vector3();
  const leafDir = new THREE.Vector3();
  const leafNormal = new THREE.Vector3();
  const leafRight = new THREE.Vector3();
  const rotMat = new THREE.Matrix4();
  const tmpQuat = new THREE.Quaternion();
  const jitterEuler = new THREE.Euler();
  const jitterQuat = new THREE.Quaternion();
  const worldUp = new THREE.Vector3(0, 1, 0);

  for (const spec of options.vines) {
    if (spec.points.length < 2) continue;
    const curve = new THREE.CatmullRomCurve3(spec.points);
    const length = curve.getLength();
    if (length < 0.05) continue;

    const isHanging = spec.kind === 'hanging';
    const startR = spec.startRadius ?? (isHanging ? 0.012 : 0.020);
    const endR = spec.endRadius ?? (isHanging ? 0.004 : 0.005);
    const tubularSegs = Math.max(8, Math.round(length * (highFx ? 16 : 10)));
    const radialSegs = highFx ? 5 : 4;
    // Only hanging tendrils sway gently in the mountain breeze; climbing vines remain pinned to stone
    const vineWindAmp = isHanging ? Math.min(0.055, 0.028 + length * 0.026) : 0;
    const vineWindPhase = rand() * Math.PI * 2;

    const rawStem = createTaperedVineTubeGeometry(
      curve,
      tubularSegs,
      startR,
      endR,
      radialSegs,
      vineWindAmp,
      vineWindPhase,
    );
    const nonIndexed = rawStem.index ? rawStem.toNonIndexed() : rawStem;
    if (nonIndexed !== rawStem) rawStem.dispose();
    stemParts.push(nonIndexed);

    const density = spec.density ?? 1.0;
    const baseSpacing = isHanging ? (highFx ? 0.052 : 0.075) : (highFx ? 0.068 : 0.095);
    const leafCount = Math.max(4, Math.round((length / baseSpacing) * density));
    const defaultOutward = spec.outwardHint ? spec.outwardHint.clone().normalize() : new THREE.Vector3(0, 0, 1);

    const pushLeafAt = (t: number, lr: number, scaleBoost: number, radialSpread: number) => {
      const clampedT = Math.max(0.01, Math.min(0.99, t));
      curve.getPointAt(clampedT, pt);
      curve.getTangentAt(clampedT, tan).normalize();

      // Compute outward normal orthogonal to stem tangent so leaves stay proud of stone
      outward.copy(defaultOutward);
      const dot = outward.dot(tan);
      outward.addScaledVector(tan, -dot);
      if (outward.lengthSq() < 0.002) {
        outward.crossVectors(tan, worldUp);
      }
      outward.normalize();

      sideVec.crossVectors(outward, tan).normalize();

      // Leaf points outward & forward along vine with alternating left/right fan
      leafDir
        .copy(tan)
        .multiplyScalar(isHanging ? 0.58 : 0.42)
        .addScaledVector(sideVec, lr * (0.68 + rand() * 0.25))
        .addScaledVector(outward, 0.24 + rand() * 0.28)
        .normalize();

      leafNormal
        .copy(outward)
        .addScaledVector(sideVec, lr * (0.22 + (rand() - 0.5) * 0.35))
        .normalize();
      leafRight.crossVectors(leafDir, leafNormal).normalize();
      leafNormal.crossVectors(leafRight, leafDir).normalize();

      // Basis: X = leafRight, Y = leafDir (tip along +Y), Z = leafNormal (face normal)
      rotMat.makeBasis(leafRight, leafDir, leafNormal);
      tmpQuat.setFromRotationMatrix(rotMat);
      jitterEuler.set(
        (rand() - 0.5) * 0.55,
        (rand() - 0.5) * 0.55,
        (rand() - 0.5) * 0.42,
      );
      jitterQuat.setFromEuler(jitterEuler);
      tmpQuat.multiply(jitterQuat);

      // Scale tapering: larger near anchor/crevice (t = 0), tapering smoothly to delicate tips (t = 1)
      const taperScale = (1.18 - clampedT * 0.62) * scaleBoost * (0.85 + rand() * 0.32);

      const pos = pt
        .clone()
        .addScaledVector(sideVec, lr * (0.008 + rand() * radialSpread))
        .addScaledVector(outward, 0.006 + rand() * 0.014);

      leafSamples.push({
        position: pos,
        quaternion: tmpQuat.clone(),
        scale: taperScale,
        color: pickLeafTint(rand, new THREE.Color()),
        windWeight: vineWindAmp > 0 ? Math.pow(clampedT, 1.55) * vineWindAmp : 0,
        windPhase: vineWindPhase,
      });
    };

    // Optional denser root tuft at the crevice anchor for hanging tendrils
    if (isHanging) {
      const tuftCount = highFx ? 5 : 3;
      for (let ti = 0; ti < tuftCount; ti += 1) {
        const t = rand() * 0.13;
        pushLeafAt(t, ti % 2 === 0 ? 1 : -1, 1.16, 0.032);
      }
    }

    // Alternating left-right leaves along the vine length with subtle negative space gaps
    for (let li = 0; li < leafCount; li += 1) {
      const t = (li + 0.25 + rand() * 0.5) / leafCount;
      // Leave occasional small breathing gaps (negative space) on climbing vines so stone & gold show through
      if (!isHanging && li > 2 && li < leafCount - 2 && rand() < 0.16) {
        continue;
      }
      const lr = li % 2 === 0 ? 1 : -1;
      pushLeafAt(t, lr, isHanging ? 0.94 : 1.0, isHanging ? 0.018 : 0.022);
    }
  }

  const group = new THREE.Group();
  group.name = 'TempleIvyVines';

  // 1. Merge all tapered vine stems into 1 Mesh
  if (stemParts.length > 0) {
    const mergedStems = mergeGeometries(stemParts, false);
    stemParts.forEach((g) => g.dispose());
    if (mergedStems) {
      if (tracker) tracker.geo(mergedStems);
      const stemMesh = new THREE.Mesh(mergedStems, materials.stemMaterial);
      stemMesh.name = options.stemMeshName ?? 'IvyVineStems';
      stemMesh.castShadow = highFx;
      stemMesh.receiveShadow = true;
      group.add(stemMesh);
    }
  }

  // 2. Place all small curved alpha-cutout leaves into 1 InstancedMesh
  const leafGeo = createCurvedIvyLeafGeometry();
  if (tracker) tracker.geo(leafGeo);

  const count = Math.max(1, leafSamples.length);
  const leafSwayData = new Float32Array(count * 2);
  const leafMesh = new THREE.InstancedMesh(leafGeo, materials.leafMaterial, count);
  leafMesh.name = options.leafMeshName ?? 'IvyVineLeaves';
  leafMesh.receiveShadow = true;
  leafMesh.castShadow = false; // Prevent speckled shadow-map artifacts from tiny foliage

  const dummy = new THREE.Object3D();
  for (let i = 0; i < leafSamples.length; i += 1) {
    const s = leafSamples[i];
    dummy.position.copy(s.position);
    dummy.quaternion.copy(s.quaternion);
    dummy.scale.setScalar(s.scale);
    dummy.updateMatrix();
    leafMesh.setMatrixAt(i, dummy.matrix);
    leafMesh.setColorAt(i, s.color);
    leafSwayData[i * 2] = s.windWeight;
    leafSwayData[i * 2 + 1] = s.windPhase;
  }
  leafGeo.setAttribute('aWindSway', new THREE.InstancedBufferAttribute(leafSwayData, 2));
  leafMesh.count = leafSamples.length;
  leafMesh.instanceMatrix.needsUpdate = true;
  if (leafMesh.instanceColor) leafMesh.instanceColor.needsUpdate = true;
  group.add(leafMesh);

  return group;
}
