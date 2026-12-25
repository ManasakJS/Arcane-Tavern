import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry32, type TempleResourceTracker } from '../types';

export interface ProceduralChristmasTreeOptions {
  name?: string;
  seed?: number;
  highFx?: boolean;
  compactGpu?: boolean;
  initialDayFactor?: number;
  tracker?: TempleResourceTracker;
}

export interface ProceduralChristmasTreeInstance {
  group: THREE.Group;
  canopyGroup: THREE.Group;
  nightLight: THREE.PointLight | null;
  update: (elapsedTime: number, dayFactor: number) => void;
}

const PINE_DARK = new THREE.Color('#163d26');
const PINE_MID = new THREE.Color('#1d4b30');
const PINE_LIGHT = new THREE.Color('#235737');
const PINE_INNER_AO = new THREE.Color('#0f2a1a');

const BAUBLE_RED = new THREE.Color('#b81d24');
const BAUBLE_GOLD = new THREE.Color('#e6b84c');

const GIFT_PALETTES: ReadonlyArray<{ body: string; ribbon: string }> = [
  { body: '#b81d24', ribbon: '#e6b84c' }, // Crimson & Gold
  { body: '#1c5733', ribbon: '#d9a840' }, // Evergreen & Gold
  { body: '#d4ab48', ribbon: '#a81920' }, // Champagne Gold & Red
  { body: '#9e1920', ribbon: '#ece8de' }, // Deep Red & Ivory
  { body: '#225e3b', ribbon: '#c7262d' }, // Pine Green & Red
  { body: '#e8e2d5', ribbon: '#b81d24' }, // Warm Ivory & Crimson
];

function normalizeGeometry(geo: THREE.BufferGeometry, vertexColor?: THREE.Color): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (!g.attributes.normal) {
    g.computeVertexNormals();
  }
  // Ensure consistent attribute set across merged parts (position, normal, color)
  if (g.attributes.uv) {
    g.deleteAttribute('uv');
  }
  const count = g.attributes.position.count;
  if (!g.attributes.color) {
    const col = vertexColor ?? new THREE.Color('#ffffff');
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      arr[i * 3] = col.r;
      arr[i * 3 + 1] = col.g;
      arr[i * 3 + 2] = col.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  }
  return g;
}

/**
 * Builds a single organic scalloped pine bough frond (pointed, multi-notched fan with slight droop)
 * extending along +Z from origin (0, 0, 0) to (0, -droop, length), shaded dark at base -> bright tip.
 */
function createPineBoughGeometry(
  length: number,
  width: number,
  thickness: number,
  droop: number,
  tipColor: THREE.Color,
): THREE.BufferGeometry {
  // 2D scalloped frond silhouette (3 notched sub-lobes per side for feathery layered pine silhouette)
  const pts: Array<[number, number]> = [
    [0, 0],
    [-width * 0.28, length * 0.14],
    [-width * 0.50, length * 0.24],
    [-width * 0.34, length * 0.36],
    [-width * 0.46, length * 0.50],
    [-width * 0.26, length * 0.62],
    [-width * 0.34, length * 0.76],
    [-width * 0.14, length * 0.88],
    [0, length],
    [width * 0.14, length * 0.88],
    [width * 0.34, length * 0.76],
    [width * 0.26, length * 0.62],
    [width * 0.46, length * 0.50],
    [width * 0.34, length * 0.36],
    [width * 0.50, length * 0.24],
    [width * 0.28, length * 0.14],
  ];

  // Build volumetric ridged frond (top central spine + bottom central keel -> perimeter rim)
  const positions: number[] = [];
  const colors: number[] = [];
  const tmp = new THREE.Color();

  const evalY = (z: number, isTop: boolean, isSpine: boolean): number => {
    const t = Math.max(0, Math.min(1, z / Math.max(length, 0.001)));
    const curveDroop = -droop * t * t;
    const arch = Math.sin(t * Math.PI) * thickness * 0.55;
    if (isSpine) {
      return curveDroop + (isTop ? thickness * (1.0 - t * 0.62) + arch : -thickness * 0.45 * (1.0 - t * 0.65));
    }
    return curveDroop + arch * 0.25;
  };

  const pushTri = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    ca: THREE.Color,
    cb: THREE.Color,
    cc: THREE.Color,
  ) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    colors.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b);
  };

  const spineTop: [number, number, number] = [0, evalY(length * 0.38, true, true), length * 0.38];
  const spineBot: [number, number, number] = [0, evalY(length * 0.38, false, true), length * 0.38];
  const spineColor = PINE_INNER_AO.clone().lerp(tipColor, 0.45);
  const botColor = PINE_INNER_AO.clone().lerp(PINE_DARK, 0.4);

  const n = pts.length;
  for (let i = 0; i < n; i += 1) {
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const v1: [number, number, number] = [p1[0], evalY(p1[1], false, false), p1[1]];
    const v2: [number, number, number] = [p2[0], evalY(p2[1], false, false), p2[1]];

    const t1 = Math.max(0, Math.min(1, p1[1] / Math.max(length, 0.001)));
    const t2 = Math.max(0, Math.min(1, p2[1] / Math.max(length, 0.001)));
    const c1 = tmp.copy(PINE_INNER_AO).lerp(tipColor, 0.32 + t1 * 0.68).clone();
    const c2 = tmp.copy(PINE_INNER_AO).lerp(tipColor, 0.32 + t2 * 0.68).clone();

    // Upper surface (CCW looking from +Y)
    pushTri(spineTop, v2, v1, spineColor, c2, c1);
    // Lower surface
    pushTri(spineBot, v1, v2, botColor, c1, c2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a delicate thin snow patch hugging strictly the upper outer tip of a pine bough.
 */
function createSnowTipPatchGeometry(
  length: number,
  width: number,
  thickness: number,
  droop: number,
): THREE.BufferGeometry {
  const startZ = length * 0.44;
  const endZ = length * 1.01;
  const midZ = (startZ + endZ) * 0.5;
  const wMid = width * 0.28;
  const wNear = width * 0.16;
  const yAt = (z: number, lift: number) => {
    const t = Math.max(0, Math.min(1, z / Math.max(length, 0.001)));
    return -droop * t * t + Math.sin(t * Math.PI) * thickness * 0.45 + lift;
  };

  const peak: [number, number, number] = [0, yAt(midZ, thickness * 0.48 + 0.014), midZ];
  const rim: Array<[number, number, number]> = [
    [0, yAt(startZ, thickness * 0.25), startZ],
    [-wNear, yAt(startZ + (midZ - startZ) * 0.45, 0.008), startZ + (midZ - startZ) * 0.45],
    [-wMid, yAt(midZ + (endZ - midZ) * 0.15, 0.006), midZ + (endZ - midZ) * 0.15],
    [-wNear * 0.65, yAt(endZ - (endZ - midZ) * 0.22, 0.004), endZ - (endZ - midZ) * 0.22],
    [0, yAt(endZ, 0.006), endZ],
    [wNear * 0.65, yAt(endZ - (endZ - midZ) * 0.22, 0.004), endZ - (endZ - midZ) * 0.22],
    [wMid, yAt(midZ + (endZ - midZ) * 0.15, 0.006), midZ + (endZ - midZ) * 0.15],
    [wNear, yAt(startZ + (midZ - startZ) * 0.45, 0.008), startZ + (midZ - startZ) * 0.45],
  ];

  const positions: number[] = [];
  for (let i = 0; i < rim.length; i += 1) {
    const a = rim[i];
    const b = rim[(i + 1) % rim.length];
    positions.push(peak[0], peak[1], peak[2], b[0], b[1], b[2], a[0], a[1], a[2]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a sleek metallic gold spiral ribbon sweeping along a CatmullRomCurve3 around the canopy.
 */
function createSpiralGoldRibbonGeometry(
  curve: THREE.CatmullRomCurve3,
  segments: number,
  ribbonWidth: number,
  ribbonThickness: number,
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(segments, false);
  const pts = curve.getSpacedPoints(segments);
  const positions: number[] = [];
  const indices: number[] = [];

  // Flattened diamond/rectangular ribbon cross-section (4 vertices per ring)
  const hw = ribbonWidth * 0.5;
  const ht = ribbonThickness * 0.5;
  const up = new THREE.Vector3(0, 1, 0);
  const outward = new THREE.Vector3();
  const sideY = new THREE.Vector3();
  const tmp = new THREE.Vector3();

  for (let i = 0; i <= segments; i += 1) {
    const p = pts[i];
    const tang = frames.tangents[i];
    // Outward radial vector in XZ plane keeps the ribbon facing outward cleanly around the tree
    outward.set(p.x, 0, p.z);
    if (outward.lengthSq() < 1e-4) {
      outward.set(1, 0, 0);
    } else {
      outward.normalize();
    }
    sideY.crossVectors(tang, outward).normalize();
    if (sideY.dot(up) < 0) sideY.negate();

    // 4 cross-section points: top edge, outer ridge, bottom edge, inner ridge
    const offsets: Array<[number, number]> = [
      [0, hw],
      [ht, 0],
      [0, -hw],
      [-ht, 0],
    ];
    for (const [oOut, oUp] of offsets) {
      tmp.copy(p).addScaledVector(outward, oOut).addScaledVector(sideY, oUp);
      positions.push(tmp.x, tmp.y, tmp.z);
    }

    if (i < segments) {
      const a0 = i * 4;
      const b0 = (i + 1) * 4;
      for (let s = 0; s < 4; s += 1) {
        const sNext = (s + 1) % 4;
        indices.push(a0 + s, b0 + s, b0 + sNext);
        indices.push(a0 + s, b0 + sNext, a0 + sNext);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  const nonIndexed = geo.toNonIndexed();
  geo.dispose();
  nonIndexed.computeVertexNormals();
  return nonIndexed;
}

/**
 * Builds a faceted 3D 5-pointed star topper with raised front & back center apexes.
 */
function create3DStarGeometry(outerR = 0.16, innerR = 0.068, depth = 0.055): THREE.BufferGeometry {
  const ring: Array<[number, number]> = [];
  for (let i = 0; i < 10; i += 1) {
    const ang = (i / 10) * Math.PI * 2 + Math.PI * 0.5;
    const r = i % 2 === 0 ? outerR : innerR;
    ring.push([Math.cos(ang) * r, Math.sin(ang) * r]);
  }

  const positions: number[] = [];
  const frontApex: [number, number, number] = [0, 0, depth];
  const backApex: [number, number, number] = [0, 0, -depth];

  for (let i = 0; i < 10; i += 1) {
    const a = ring[i];
    const b = ring[(i + 1) % 10];
    // Front pyramid facet
    positions.push(
      frontApex[0], frontApex[1], frontApex[2],
      a[0], a[1], 0,
      b[0], b[1], 0,
    );
    // Back pyramid facet
    positions.push(
      backApex[0], backApex[1], backApex[2],
      b[0], b[1], 0,
      a[0], a[1], 0,
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Injects GPU per-instance twinkle (`aTwinklePhase`) onto a MeshStandardMaterial
 * so fairy light InstancedMeshes shimmer softly at night with zero per-frame JS uploads.
 */
function attachFairyTwinkleShader(
  material: THREE.MeshStandardMaterial,
  uniforms: { uTime: { value: number }; uDayFactor: { value: number } },
  cacheKey: string,
): void {
  material.customProgramCacheKey = () => cacheKey;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uFairyTime = uniforms.uTime;
    shader.uniforms.uFairyDayFactor = uniforms.uDayFactor;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute float aTwinklePhase;
varying float vFairyPhase;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vFairyPhase = aTwinklePhase;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uFairyTime;
uniform float uFairyDayFactor;
varying float vFairyPhase;`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
{
  float twinkle = 0.68 + 0.32 * sin(uFairyTime * 3.1 + vFairyPhase) * cos(uFairyTime * 1.7 + vFairyPhase * 0.6);
  totalEmissiveRadiance *= mix(twinkle, 0.85 + 0.15 * twinkle, uFairyDayFactor);
}`,
      );
  };
}

/**
 * Builds a complete, AAA procedural Christmas Tree with:
 * - Dark-brown wood trunk & 8-tier scalloped pine bough clusters (zero smooth cones)
 * - Snow-dusted upper branch tips (#e8f1f8, roughness 0.9)
 * - Spiral metallic gold ribbon (#d4af37) swept along CatmullRomCurve3
 * - InstancedMesh glossy crimson & gold baubles (#b81d24 / #e6b84c)
 * - InstancedMesh warm twinkling fairy lights (#ffd97d) + Night-only warm PointLight
 * - 3D faceted glowing gold 5-pointed star topper (#ffe066)
 * - 6 stacked wrapped gift boxes with contrasting ribbons around the base
 * - Soft dual-harmonic breeze sway on the canopy while gift boxes stay grounded
 */
export function createProceduralChristmasTree(
  options: ProceduralChristmasTreeOptions = {},
): ProceduralChristmasTreeInstance {
  const seed = options.seed ?? 12.25;
  const highFx = options.highFx ?? true;
  const compactGpu = options.compactGpu ?? false;
  const initialDayFactor = options.initialDayFactor ?? 1;
  const tracker = options.tracker;
  const rand = mulberry32(Math.floor(Math.abs(seed) * 10000) + 1225);

  const group = new THREE.Group();
  group.name = options.name ?? 'ProceduralChristmasTree';

  // Canopy sub-group sways gently in the breeze while grounded gifts stay stationary
  const canopyGroup = new THREE.Group();
  canopyGroup.name = 'ChristmasTreeCanopy';
  group.add(canopyGroup);

  // ── 1. Dark-Brown Wood Trunk ──
  const trunkGeo = new THREE.CylinderGeometry(0.11, 0.165, 0.56, 8);
  trunkGeo.translate(0, 0.28, 0);
  const trunkMat = new THREE.MeshStandardMaterial({
    color: '#3d2415',
    roughness: 0.92,
    metalness: 0.02,
  });
  if (tracker) {
    tracker.geo(trunkGeo);
    tracker.mat(trunkMat);
  }
  const trunkMesh = new THREE.Mesh(trunkGeo, trunkMat);
  trunkMesh.name = 'ChristmasTreeTrunk';
  trunkMesh.castShadow = highFx && !compactGpu;
  trunkMesh.receiveShadow = true;
  canopyGroup.add(trunkMesh);

  // ── 2. 8-Tier Layered Pine Boughs + Snow-Dusted Branch Tips ──
  const foliageParts: THREE.BufferGeometry[] = [];
  const snowParts: THREE.BufferGeometry[] = [];
  const baubleAnchors: Array<{ pos: THREE.Vector3; isGold: boolean; scale: number }> = [];

  const tierSpecs = [
    { y: 0.42, radius: 0.90, boughs: 13, width: 0.44, thickness: 0.12, droop: 0.20 },
    { y: 0.68, radius: 0.80, boughs: 12, width: 0.41, thickness: 0.115, droop: 0.18 },
    { y: 0.95, radius: 0.70, boughs: 11, width: 0.37, thickness: 0.11, droop: 0.16 },
    { y: 1.22, radius: 0.60, boughs: 10, width: 0.34, thickness: 0.10, droop: 0.145 },
    { y: 1.48, radius: 0.50, boughs: 9, width: 0.30, thickness: 0.092, droop: 0.13 },
    { y: 1.74, radius: 0.40, boughs: 8, width: 0.26, thickness: 0.084, droop: 0.11 },
    { y: 1.99, radius: 0.30, boughs: 7, width: 0.22, thickness: 0.075, droop: 0.09 },
    { y: 2.23, radius: 0.21, boughs: 6, width: 0.17, thickness: 0.065, droop: 0.07 },
  ];

  const tmpColor = new THREE.Color();
  const mat4 = new THREE.Matrix4();
  const euler = new THREE.Euler();
  const quat = new THREE.Quaternion();
  const posV = new THREE.Vector3();
  const scaleV = new THREE.Vector3();

  // Central inner core column hidden inside boughs so there are zero see-through gaps
  const coreGeo = new THREE.ConeGeometry(0.36, 2.15, 7);
  coreGeo.translate(0, 1.42, 0);
  foliageParts.push(normalizeGeometry(coreGeo, PINE_INNER_AO));
  coreGeo.dispose();

  for (let ti = 0; ti < tierSpecs.length; ti += 1) {
    const tier = tierSpecs[ti];
    const boughCount = highFx ? tier.boughs : Math.max(5, tier.boughs - 2);
    const tierT = ti / (tierSpecs.length - 1);
    const tierAngleOff = ti * 0.52 + rand() * 0.3;

    for (let bi = 0; bi < boughCount; bi += 1) {
      const ang = tierAngleOff + (bi / boughCount) * Math.PI * 2 + (rand() - 0.5) * 0.18;
      const len = tier.radius * (0.92 + rand() * 0.16);
      const wid = tier.width * (0.90 + rand() * 0.18);
      const drp = tier.droop * (0.85 + rand() * 0.28);
      const yJitter = (rand() - 0.5) * 0.055;

      // Rich deep-pine shade variation (#163d26 -> #235737)
      tmpColor.copy(PINE_DARK).lerp(PINE_MID, 0.35 + tierT * 0.4).lerp(PINE_LIGHT, rand() * 0.55);

      const boughGeo = createPineBoughGeometry(len, wid, tier.thickness, drp, tmpColor);
      euler.set(0.08 + rand() * 0.10, ang, (rand() - 0.5) * 0.09);
      quat.setFromEuler(euler);
      posV.set(Math.sin(ang) * 0.04, tier.y + yJitter, Math.cos(ang) * 0.04);
      scaleV.set(1, 1, 1);
      mat4.compose(posV, quat, scaleV);
      boughGeo.applyMatrix4(mat4);
      foliageParts.push(boughGeo);

      // Snow-dusted upper tip on ~85% of boughs (organic non-uniform snow blanket!)
      if (rand() < 0.88) {
        const snowPatch = createSnowTipPatchGeometry(len, wid, tier.thickness, drp);
        snowPatch.applyMatrix4(mat4);
        snowParts.push(snowPatch);
      }

      // Curated ornament anchor near the outer drooping tip of selected boughs
      if (ti < 7 && (bi + ti) % (highFx ? 2 : 3) === 0) {
        const tipLocal = new THREE.Vector3(
          (rand() - 0.5) * wid * 0.22,
          -drp * 0.92 - 0.032,
          len * 0.84,
        );
        tipLocal.applyMatrix4(mat4);
        baubleAnchors.push({
          pos: tipLocal,
          isGold: (bi + ti) % 4 === 0,
          scale: 0.85 + rand() * 0.30,
        });
      }
    }
  }

  // Pointed apical crown tuft reaching cleanly up to the star base (y = 2.64)
  for (let ci = 0; ci < 5; ci += 1) {
    const ang = (ci / 5) * Math.PI * 2 + 0.3;
    const crownBough = createPineBoughGeometry(0.24, 0.12, 0.055, 0.04, PINE_LIGHT);
    euler.set(-0.78, ang, 0);
    quat.setFromEuler(euler);
    posV.set(0, 2.34, 0);
    mat4.compose(posV, quat, scaleV.set(1, 1, 1));
    crownBough.applyMatrix4(mat4);
    foliageParts.push(crownBough);

    const crownSnow = createSnowTipPatchGeometry(0.24, 0.12, 0.055, 0.04);
    crownSnow.applyMatrix4(mat4);
    snowParts.push(crownSnow);
  }

  const foliageGeo = mergeGeometries(foliageParts, false)!;
  foliageParts.forEach((g) => g.dispose());
  const foliageMat = new THREE.MeshStandardMaterial({
    color: '#ffffff', // Driven by vertexColors (#163d26 -> #235737)
    vertexColors: true,
    roughness: 0.85,
    metalness: 0.0,
    emissive: new THREE.Color(0x000000),
    emissiveIntensity: 0,
    flatShading: true,
  });

  const snowGeo = mergeGeometries(snowParts, false)!;
  snowParts.forEach((g) => g.dispose());
  const snowMat = new THREE.MeshStandardMaterial({
    color: '#e8f1f8',
    roughness: 0.90,
    metalness: 0.0,
    flatShading: true,
  });

  if (tracker) {
    tracker.geo(foliageGeo);
    tracker.mat(foliageMat);
    tracker.geo(snowGeo);
    tracker.mat(snowMat);
  }

  const foliageMesh = new THREE.Mesh(foliageGeo, foliageMat);
  foliageMesh.name = 'ChristmasTreeFoliage';
  foliageMesh.castShadow = highFx && !compactGpu;
  foliageMesh.receiveShadow = true;
  canopyGroup.add(foliageMesh);

  const snowMesh = new THREE.Mesh(snowGeo, snowMat);
  snowMesh.name = 'ChristmasTreeSnowTips';
  snowMesh.castShadow = false;
  snowMesh.receiveShadow = true;
  canopyGroup.add(snowMesh);

  // ── 3. Metallic Gold Spiral Ribbon (CatmullRomCurve3) ──
  const ribbonCtrlPts: THREE.Vector3[] = [];
  const ribbonTurns = 4.25;
  const ribbonSamples = 42;
  for (let i = 0; i <= ribbonSamples; i += 1) {
    const t = i / ribbonSamples; // 0 = top -> 1 = bottom
    const ang = t * Math.PI * 2 * ribbonTurns + seed;
    const y = THREE.MathUtils.lerp(2.30, 0.36, t) + Math.sin(t * Math.PI * 10) * 0.025;
    const r = THREE.MathUtils.lerp(0.18, 0.86, Math.pow(t, 0.92));
    ribbonCtrlPts.push(new THREE.Vector3(Math.cos(ang) * r, y, Math.sin(ang) * r));
  }
  const ribbonCurve = new THREE.CatmullRomCurve3(ribbonCtrlPts);
  const ribbonGeo = createSpiralGoldRibbonGeometry(
    ribbonCurve,
    highFx ? 120 : 72,
    0.056,
    0.016,
  );
  const ribbonMat = new THREE.MeshStandardMaterial({
    color: '#d4af37',
    metalness: 0.72,
    roughness: 0.28,
    envMapIntensity: 1.35,
  });
  if (tracker) {
    tracker.geo(ribbonGeo);
    tracker.mat(ribbonMat);
  }
  const ribbonMesh = new THREE.Mesh(ribbonGeo, ribbonMat);
  ribbonMesh.name = 'ChristmasTreeGoldRibbon';
  ribbonMesh.castShadow = false;
  ribbonMesh.receiveShadow = true;
  canopyGroup.add(ribbonMesh);

  // ── 4. Glossy Baubles (InstancedMesh: Crimson #b81d24 & Gold #e6b84c) ──
  const baubleGeo = new THREE.SphereGeometry(0.050, highFx ? 10 : 7, highFx ? 10 : 7);
  const baubleMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    metalness: 0.65,
    roughness: 0.18,
    envMapIntensity: 1.45,
  });
  if (tracker) {
    tracker.geo(baubleGeo);
    tracker.mat(baubleMat);
  }
  const baubleInst = new THREE.InstancedMesh(baubleGeo, baubleMat, Math.max(1, baubleAnchors.length));
  baubleInst.name = 'ChristmasTreeBaubles';
  baubleInst.castShadow = false;
  baubleInst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  for (let i = 0; i < baubleAnchors.length; i += 1) {
    const b = baubleAnchors[i];
    dummy.position.copy(b.pos);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(b.scale);
    dummy.updateMatrix();
    baubleInst.setMatrixAt(i, dummy.matrix);
    baubleInst.setColorAt(i, b.isGold ? BAUBLE_GOLD : BAUBLE_RED);
  }
  baubleInst.instanceMatrix.needsUpdate = true;
  if (baubleInst.instanceColor) baubleInst.instanceColor.needsUpdate = true;
  canopyGroup.add(baubleInst);

  // ── 5. Twinkling Warm Gold Fairy Lights (InstancedMesh + GPU Twinkle Shader) ──
  const fairyCount = highFx ? 56 : 32;
  const fairyGeo = new THREE.SphereGeometry(0.023, 6, 6);
  const fairyPhases = new Float32Array(fairyCount);
  const fairyUniforms = {
    uTime: { value: 0 },
    uDayFactor: { value: initialDayFactor },
  };
  const fairyMat = new THREE.MeshStandardMaterial({
    color: '#ffe8a8',
    emissive: new THREE.Color('#ffd97d'),
    emissiveIntensity: THREE.MathUtils.lerp(2.75, 0.55, initialDayFactor),
    roughness: 0.25,
    metalness: 0.1,
    toneMapped: false,
  });
  attachFairyTwinkleShader(fairyMat, fairyUniforms, 'christmas-tree-fairy-twinkle');

  const fairyInst = new THREE.InstancedMesh(fairyGeo, fairyMat, fairyCount);
  fairyInst.name = 'ChristmasTreeFairyLights';
  fairyInst.castShadow = false;
  fairyInst.receiveShadow = false;

  const fairyTurns = 6.2;
  for (let i = 0; i < fairyCount; i += 1) {
    const t = (i + 0.35) / fairyCount;
    const ang = t * Math.PI * 2 * fairyTurns + seed * 1.7;
    const y = THREE.MathUtils.lerp(2.36, 0.35, t) + (rand() - 0.5) * 0.04;
    const r = THREE.MathUtils.lerp(0.16, 0.89, Math.pow(t, 0.90)) + (rand() - 0.5) * 0.03;
    dummy.position.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(0.85 + rand() * 0.35);
    dummy.updateMatrix();
    fairyInst.setMatrixAt(i, dummy.matrix);
    fairyPhases[i] = rand() * Math.PI * 2;
  }
  fairyGeo.setAttribute('aTwinklePhase', new THREE.InstancedBufferAttribute(fairyPhases, 1));
  fairyInst.instanceMatrix.needsUpdate = true;

  if (tracker) {
    tracker.geo(fairyGeo);
    tracker.mat(fairyMat);
  }
  canopyGroup.add(fairyInst);

  // ── 6. 3D Faceted Gold 5-Pointed Star Topper (#ffe066) seated snugly on the tree apex ──
  const starGeo = create3DStarGeometry(0.165, 0.070, 0.052);
  const starMat = new THREE.MeshStandardMaterial({
    color: '#ffe066',
    emissive: new THREE.Color('#ffd24c'),
    emissiveIntensity: THREE.MathUtils.lerp(2.15, 0.55, initialDayFactor),
    metalness: 0.78,
    roughness: 0.22,
    envMapIntensity: 1.5,
    toneMapped: false,
  });
  const starCollarGeo = new THREE.CylinderGeometry(0.018, 0.032, 0.11, 6);
  starCollarGeo.translate(0, 2.43, 0);
  if (tracker) {
    tracker.geo(starGeo);
    tracker.geo(starCollarGeo);
    tracker.mat(starMat);
  }
  const starCollarMesh = new THREE.Mesh(starCollarGeo, ribbonMat);
  starCollarMesh.name = 'ChristmasTreeStarMount';
  canopyGroup.add(starCollarMesh);

  const starMesh = new THREE.Mesh(starGeo, starMat);
  starMesh.name = 'ChristmasTreeStarTopper';
  // Seated directly onto the crown apex (y ~ 2.49-2.51) so there is zero floating gap
  starMesh.position.set(0, 2.52, 0);
  starMesh.rotation.y = (rand() - 0.5) * 0.35;
  canopyGroup.add(starMesh);

  // ── 7. Night-Only Warm Tree PointLight (1 per tree, castShadow = false) ──
  let nightLight: THREE.PointLight | null = null;
  if (!compactGpu) {
    nightLight = new THREE.PointLight(
      '#ffd278',
      THREE.MathUtils.lerp(2.1, 0.0, initialDayFactor),
      5.2,
      2,
    );
    nightLight.name = 'ChristmasTreeNightLight';
    nightLight.castShadow = false;
    nightLight.position.set(0, 1.55, 0.22);
    canopyGroup.add(nightLight);
  }

  // ── 8. Clustered Wrapped Gift Boxes at Base (6 varied boxes, merged into 2 draw calls) ──
  const giftSpecs: Array<{
    x: number;
    y: number;
    z: number;
    w: number;
    h: number;
    d: number;
    rotY: number;
    paletteIdx: number;
  }> = [
    { x: -0.44, y: 0, z: 0.38, w: 0.30, h: 0.24, d: 0.28, rotY: 0.32, paletteIdx: 0 },
    { x: 0.42, y: 0, z: 0.34, w: 0.32, h: 0.22, d: 0.26, rotY: -0.42, paletteIdx: 1 },
    { x: 0.02, y: 0, z: 0.56, w: 0.26, h: 0.20, d: 0.26, rotY: 0.18, paletteIdx: 2 },
    { x: -0.18, y: 0, z: -0.46, w: 0.28, h: 0.26, d: 0.24, rotY: -0.22, paletteIdx: 3 },
    { x: 0.34, y: 0, z: -0.36, w: 0.24, h: 0.22, d: 0.24, rotY: 0.54, paletteIdx: 4 },
    // Stacked upper gift sitting neatly atop gift #1
    { x: -0.43, y: 0.24, z: 0.36, w: 0.19, h: 0.16, d: 0.19, rotY: 0.85, paletteIdx: 5 },
  ];

  const giftBodyParts: THREE.BufferGeometry[] = [];
  const giftRibbonParts: THREE.BufferGeometry[] = [];

  for (const g of giftSpecs) {
    const pal = GIFT_PALETTES[g.paletteIdx % GIFT_PALETTES.length];
    const bodyCol = new THREE.Color(pal.body);
    const ribCol = new THREE.Color(pal.ribbon);

    euler.set(0, g.rotY, 0);
    quat.setFromEuler(euler);
    posV.set(g.x, g.y + g.h * 0.5, g.z);
    mat4.compose(posV, quat, scaleV.set(1, 1, 1));

    const box = new THREE.BoxGeometry(g.w, g.h, g.d);
    box.applyMatrix4(mat4);
    giftBodyParts.push(normalizeGeometry(box, bodyCol));
    box.dispose();

    // Crossed satin ribbons wrapping both X and Z faces + compact bow knot on top
    const bandW = Math.min(g.w, g.d) * 0.18;
    const bandX = new THREE.BoxGeometry(g.w + 0.012, g.h + 0.012, bandW);
    bandX.applyMatrix4(mat4);
    giftRibbonParts.push(normalizeGeometry(bandX, ribCol));
    bandX.dispose();

    const bandZ = new THREE.BoxGeometry(bandW, g.h + 0.012, g.d + 0.012);
    bandZ.applyMatrix4(mat4);
    giftRibbonParts.push(normalizeGeometry(bandZ, ribCol));
    bandZ.dispose();

    const bowLoopA = new THREE.BoxGeometry(bandW * 2.1, bandW * 0.9, bandW * 0.85);
    bowLoopA.translate(0, g.h * 0.5 + bandW * 0.45, 0);
    bowLoopA.rotateY(0.55);
    bowLoopA.applyMatrix4(mat4);
    giftRibbonParts.push(normalizeGeometry(bowLoopA, ribCol));
    bowLoopA.dispose();

    const bowLoopB = new THREE.BoxGeometry(bandW * 2.1, bandW * 0.9, bandW * 0.85);
    bowLoopB.translate(0, g.h * 0.5 + bandW * 0.45, 0);
    bowLoopB.rotateY(-0.55);
    bowLoopB.applyMatrix4(mat4);
    giftRibbonParts.push(normalizeGeometry(bowLoopB, ribCol));
    bowLoopB.dispose();
  }

  const giftBodyGeo = mergeGeometries(giftBodyParts, false)!;
  giftBodyParts.forEach((p) => p.dispose());
  const giftBodyMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    vertexColors: true,
    roughness: 0.62,
    metalness: 0.06,
  });

  const giftRibbonGeo = mergeGeometries(giftRibbonParts, false)!;
  giftRibbonParts.forEach((p) => p.dispose());
  const giftRibbonMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    vertexColors: true,
    roughness: 0.30,
    metalness: 0.55,
    envMapIntensity: 1.2,
  });

  if (tracker) {
    tracker.geo(giftBodyGeo);
    tracker.mat(giftBodyMat);
    tracker.geo(giftRibbonGeo);
    tracker.mat(giftRibbonMat);
  }

  const giftBodyMesh = new THREE.Mesh(giftBodyGeo, giftBodyMat);
  giftBodyMesh.name = 'ChristmasTreeGiftsBody';
  giftBodyMesh.castShadow = highFx && !compactGpu;
  giftBodyMesh.receiveShadow = true;
  group.add(giftBodyMesh);

  const giftRibbonMesh = new THREE.Mesh(giftRibbonGeo, giftRibbonMat);
  giftRibbonMesh.name = 'ChristmasTreeGiftsRibbon';
  giftRibbonMesh.castShadow = false;
  giftRibbonMesh.receiveShadow = true;
  group.add(giftRibbonMesh);

  // ── Gentle Wind Sway & Day/Night Glow Animation ──
  const swayPhase = seed * 1.9;
  const update = (elapsedTime: number, dayFactor: number) => {
    const df = Math.max(0, Math.min(1, dayFactor));

    // Soft dual-harmonic breeze sway on canopy (grounded gifts stay completely still)
    canopyGroup.rotation.z =
      Math.sin(elapsedTime * 1.15 + swayPhase) * 0.017 +
      Math.sin(elapsedTime * 2.1 + swayPhase * 0.7) * 0.005;
    canopyGroup.rotation.x = Math.cos(elapsedTime * 0.85 + swayPhase * 1.3) * 0.009;

    // Twinkling warm fairy lights & glowing star topper
    fairyUniforms.uTime.value = elapsedTime;
    fairyUniforms.uDayFactor.value = df;
    fairyMat.emissiveIntensity = THREE.MathUtils.lerp(2.75, 0.55, df);

    const starPulse = 0.90 + 0.10 * Math.sin(elapsedTime * 2.6 + swayPhase);
    starMat.emissiveIntensity = THREE.MathUtils.lerp(2.15, 0.55, df) * starPulse;

    if (nightLight) {
      const shimmer = 0.92 + 0.08 * Math.sin(elapsedTime * 3.8 + swayPhase);
      // Night-only warm glow (strictly 0 in Day so winter sun stays clean)
      const nightWeight = Math.max(0, 1 - df * 1.15);
      nightLight.intensity = 2.1 * nightWeight * shimmer;
    }
  };

  return { group, canopyGroup, nightLight, update };
}
