import React, { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { CHRISTMAS_REAR_CLIFF_Z } from './christmasArenaConfig';
import {
  CHRISTMAS_MODEL_ASSETS,
  CHRISTMAS_MODEL_PLACEMENTS,
  type ChristmasModelAsset,
  type ChristmasModelId,
  type ChristmasModelPlacement,
} from './christmasModelRegistry';
import type { ArenaFxQuality } from './FieldBiomeTerrain3D';

export interface ChristmasArena3DProps {
  dayFactorRef: MutableRefObject<number>;
  fxQuality: ArenaFxQuality;
}

interface IcebergSpec {
  pos: [number, number, number];
  scale: [number, number, number];
  rotY: number;
  highFxOnly?: boolean;
}

const ICEBERGS: readonly IcebergSpec[] = [
  // Far-left & far-right sculpted glacial peaks framing the wide panoramic vista
  { pos: [-10.65, -0.45, -4.35], scale: [1.38, 1.65, 1.2], rotY: 0.35 },
  { pos: [-9.55, -0.48, -2.85], scale: [0.92, 1.08, 0.85], rotY: 1.05, highFxOnly: true },
  { pos: [10.75, -0.45, -4.45], scale: [1.42, 1.72, 1.22], rotY: -0.42 },
  { pos: [9.65, -0.48, -2.9], scale: [0.9, 1.05, 0.84], rotY: -1.1, highFxOnly: true },
  // Floating glacial ice floes in the frozen side canals
  { pos: [-7.7, -0.14, 0.12], scale: [0.62, 0.24, 0.54], rotY: 0.5 },
  { pos: [7.85, -0.14, 0.24], scale: [0.58, 0.22, 0.52], rotY: -0.6 },
];

const CLIFF_SNOW_MOUNDS: readonly { x: number; sx: number; sy: number; sz: number; zOff: number }[] = [
  { x: -8.2, sx: 1.55, sy: 0.24, sz: 0.58, zOff: 1.65 },
  { x: -7.1, sx: 1.65, sy: 0.24, sz: 0.58, zOff: 0.58 },
  { x: -5.2, sx: 1.85, sy: 0.2, sz: 0.52, zOff: -0.02 },
  { x: -2.8, sx: 1.9, sy: 0.17, sz: 0.48, zOff: 0.02 },
  { x: -0.4, sx: 1.95, sy: 0.16, sz: 0.46, zOff: -0.02 },
  { x: 2.1, sx: 1.9, sy: 0.17, sz: 0.48, zOff: 0.02 },
  { x: 4.6, sx: 1.85, sy: 0.2, sz: 0.52, zOff: -0.02 },
  { x: 7.0, sx: 1.65, sy: 0.24, sz: 0.58, zOff: 0.52 },
  { x: 8.15, sx: 1.55, sy: 0.24, sz: 0.58, zOff: 1.6 },
];

const CLIFF_ICICLES: readonly { x: number; len: number; rad: number }[] = [
  { x: -5.5, len: 0.52, rad: 0.095 },
  { x: -3.8, len: 0.44, rad: 0.085 },
  { x: -2.1, len: 0.5, rad: 0.09 },
  { x: -0.5, len: 0.42, rad: 0.08 },
  { x: 1.1, len: 0.52, rad: 0.095 },
  { x: 2.7, len: 0.45, rad: 0.085 },
  { x: 4.3, len: 0.54, rad: 0.095 },
  { x: 5.7, len: 0.48, rad: 0.09 },
];

// Glowing HDR star, lantern core & twinkling fairy-light bulb accents (for Selective Bloom)
const HDR_GLOW_ORBS: readonly { pos: [number, number, number]; scale: number; color: 'gold' | 'amber' | 'red' | 'cyan' }[] = [
  // Hero bottom-left tree star + fairy bulbs
  { pos: [-7.95, 2.38, 2.95], scale: 0.12, color: 'gold' },
  { pos: [-7.48, 0.92, 3.25], scale: 0.055, color: 'red' },
  { pos: [-8.38, 0.98, 3.22], scale: 0.055, color: 'gold' },
  { pos: [-7.88, 1.48, 3.32], scale: 0.055, color: 'cyan' },
  { pos: [-7.65, 1.56, 2.72], scale: 0.055, color: 'gold' },
  // Hero bottom-right tree star + fairy bulbs
  { pos: [8.15, 2.33, 2.85], scale: 0.12, color: 'gold' },
  { pos: [7.68, 0.92, 3.12], scale: 0.055, color: 'gold' },
  { pos: [8.58, 0.96, 3.12], scale: 0.055, color: 'red' },
  { pos: [8.12, 1.46, 3.22], scale: 0.055, color: 'cyan' },
  { pos: [7.88, 1.54, 2.62], scale: 0.055, color: 'red' },
  // Hero top-left tree star + fairy bulbs
  { pos: [-7.05, 2.0, -2.55], scale: 0.1, color: 'gold' },
  { pos: [-6.68, 0.85, -2.28], scale: 0.05, color: 'red' },
  { pos: [-7.42, 0.92, -2.28], scale: 0.05, color: 'gold' },
  { pos: [-7.02, 1.38, -2.22], scale: 0.05, color: 'cyan' },
  // Hero top-right tree star + fairy bulbs
  { pos: [7.15, 1.96, -2.65], scale: 0.1, color: 'gold' },
  { pos: [6.78, 0.85, -2.38], scale: 0.05, color: 'gold' },
  { pos: [7.52, 0.92, -2.38], scale: 0.05, color: 'red' },
  { pos: [7.12, 1.36, -2.32], scale: 0.05, color: 'cyan' },
  // Warm lantern glass cores
  { pos: [-6.45, 0.24, -1.55], scale: 0.1, color: 'amber' },
  { pos: [6.5, 0.24, 1.95], scale: 0.1, color: 'amber' },
];

// Custom GLSL Stylized AAA Glacial Ice Shader (Fresnel rim glow + subsurface cyan + snow-slope cap)
const GLACIAL_ICE_VERTEX = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const GLACIAL_ICE_FRAGMENT = /* glsl */ `
  uniform float uDayFactor;
  uniform float uTime;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  float iceHash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(mix(vec3(-6.0, 10.0, -4.0), vec3(8.5, 12.0, -5.0), uDayFactor));

    float ndl = max(dot(N, L), 0.0);
    float wrapDiffuse = clamp(dot(N, L) * 0.55 + 0.45, 0.0, 1.0);
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.6);
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), 42.0);

    // Height gradient: deeper glacial teal at base, bright translucent ice toward peaks
    float hGrad = clamp((vWorldPos.y + 0.4) * 0.45, 0.0, 1.0);
    vec3 dayDeep = vec3(0.18, 0.56, 0.78);
    vec3 dayBright = vec3(0.68, 0.92, 1.00);
    vec3 nightDeep = vec3(0.08, 0.22, 0.46);
    vec3 nightBright = vec3(0.28, 0.56, 0.84);

    vec3 iceBase = mix(
      mix(nightDeep, nightBright, hGrad),
      mix(dayDeep, dayBright, hGrad),
      uDayFactor
    );

    // Subsurface turquoise transmission glow & Fresnel icy rim
    vec3 rimCol = mix(vec3(0.45, 0.84, 1.0), vec3(0.86, 0.98, 1.0), uDayFactor);
    vec3 col = iceBase * (0.48 + 0.58 * wrapDiffuse) + rimCol * fresnel * mix(0.42, 0.55, uDayFactor);
    col += vec3(0.95, 0.99, 1.0) * spec * mix(0.35, 0.65, uDayFactor);

    // Subtle snow accumulation on upward-facing facets (snow-slope blending)
    float snowSlope = smoothstep(0.56, 0.84, N.y) * smoothstep(0.15, 0.75, hGrad);
    vec3 snowCol = mix(vec3(0.56, 0.72, 0.94), vec3(0.97, 0.99, 1.0), uDayFactor);
    col = mix(col, snowCol * (0.72 + 0.28 * ndl), snowSlope * 0.78);

    // Gentle crystalline glint
    float sparkle = step(0.965, iceHash(floor(vWorldPos.xz * 7.5 + vWorldPos.y * 4.0))) *
      (0.5 + 0.5 * sin(uTime * 3.1 + vWorldPos.x * 5.0));
    col += vec3(0.85, 0.96, 1.0) * sparkle * 0.35;

    gl_FragColor = vec4(col, 0.96);
  }
`;

// Ethereal Aurora Borealis sweeping gently across the center arena surface (flush under cards)
const AURORA_VEIL_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const AURORA_VEIL_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uDayFactor;
  varying vec2 vUv;

  float auroraHash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float auroraNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = auroraHash(i);
    float b = auroraHash(i + vec2(1.0, 0.0));
    float c = auroraHash(i + vec2(0.0, 1.0));
    float d = auroraHash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  void main() {
    // Soft feathered oval mask so the ribbon never shows hard rectangle edges
    float edgeX = pow(max(sin(vUv.x * 3.14159265), 0.0), 1.25);
    float edgeY = pow(max(sin(vUv.y * 3.14159265), 0.0), 1.65);

    // Two slow sinuous aurora ribbons gliding gracefully across the center line
    float flowX = vUv.x * 3.2 - uTime * 0.16;
    float waveA = 0.5 + 0.17 * sin(flowX * 2.1 + sin(vUv.x * 4.5 - uTime * 0.11));
    float waveB = 0.5 + 0.19 * cos(flowX * 1.65 - uTime * 0.09 + 1.4);

    float bandA = exp(-pow((vUv.y - waveA) * 5.6, 2.0));
    float bandB = exp(-pow((vUv.y - waveB) * 6.4, 2.0));

    // Shimmering vertical curtain filaments drifting slowly along the ribbon
    float curtain = auroraNoise(vec2(vUv.x * 11.0 - uTime * 0.24, vUv.y * 3.2 + uTime * 0.06));
    float shimmer = 0.58 + 0.42 * sin(vUv.x * 18.0 - uTime * 0.65 + curtain * 4.0);
    float intensity = (bandA * 0.78 + bandB * 0.58) * (0.55 + 0.45 * curtain) * shimmer;

    // Emerald-mint -> Glacier cyan -> Ethereal aurora violet
    vec3 emerald = vec3(0.16, 0.94, 0.68);
    vec3 cyan = vec3(0.22, 0.84, 1.0);
    vec3 violet = vec3(0.64, 0.42, 1.0);
    float hueMix = 0.5 + 0.5 * sin(vUv.x * 3.6 - uTime * 0.18 + vUv.y * 2.0);
    vec3 col = mix(emerald, cyan, smoothstep(0.15, 0.65, hueMix));
    col = mix(col, violet, smoothstep(0.55, 0.95, bandB * 0.75 + hueMix * 0.4));

    // Ethereal & gentle in Day, richer magical aurora glow at Night — never blocks card readability
    float alpha = clamp(intensity * edgeX * edgeY * mix(0.44, 0.24, uDayFactor), 0.0, 0.52);
    gl_FragColor = vec4(col, alpha);
  }
`;

// Low-lying drifting winter cliff mist shader
const CLIFF_MIST_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const CLIFF_MIST_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uDayFactor;
  varying vec2 vUv;

  float mistHash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float mistNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = mistHash(i);
    float b = mistHash(i + vec2(1.0, 0.0));
    float c = mistHash(i + vec2(0.0, 1.0));
    float d = mistHash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  void main() {
    float edgeX = sin(vUv.x * 3.14159265);
    float edgeY = sin(vUv.y * 3.14159265);
    float envelope = pow(max(edgeX, 0.0), 1.4) * pow(max(edgeY, 0.0), 1.5);

    float n1 = mistNoise(vec2(vUv.x * 5.5 - uTime * 0.14, vUv.y * 2.8 + uTime * 0.04));
    float n2 = mistNoise(vec2(vUv.x * 9.5 + uTime * 0.09, vUv.y * 4.5 - uTime * 0.03));
    float wisp = smoothstep(0.28, 0.85, n1 * 0.65 + n2 * 0.35);

    vec3 mistCol = mix(vec3(0.42, 0.62, 0.90), vec3(0.92, 0.97, 1.0), uDayFactor);
    float alpha = envelope * wisp * mix(0.24, 0.30, uDayFactor);
    gl_FragColor = vec4(mistCol, alpha);
  }
`;

interface PreparedChristmasModel {
  scene: THREE.Group;
  nightGlow: boolean;
}

interface ClonedChristmasModel {
  scene: THREE.Group;
  materials: Array<{
    material: THREE.MeshStandardMaterial;
    baseColor: THREE.Color;
    baseEmissive: THREE.Color;
    isGlowAccent: boolean;
  }>;
  meshes: THREE.Mesh[];
  dispose: () => void;
}

const christmasModelCache = new Map<ChristmasModelId, Promise<PreparedChristmasModel | null>>();
let sharedGltfLoader: GLTFLoader | null = null;

export function disposeChristmasModelCache(): void {
  christmasModelCache.forEach((promise) => {
    void promise.then((prepared) => {
      if (!prepared) return;
      prepared.scene.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        obj.geometry?.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) m?.dispose();
      });
    });
  });
  christmasModelCache.clear();
}

function getGltfLoader(): GLTFLoader {
  if (!sharedGltfLoader) {
    sharedGltfLoader = new GLTFLoader();
  }
  return sharedGltfLoader;
}

function loadChristmasModel(asset: ChristmasModelAsset): Promise<PreparedChristmasModel | null> {
  const existing = christmasModelCache.get(asset.id);
  if (existing) return existing;

  const promise = new Promise<PreparedChristmasModel | null>((resolve) => {
    getGltfLoader().load(
      asset.url,
      (gltf) => {
        const root = new THREE.Group();
        root.add(gltf.scene);
        root.updateMatrixWorld(true);

        const box = new THREE.Box3().setFromObject(root);
        if (box.isEmpty()) {
          resolve(null);
          return;
        }
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        const maxDim = Math.max(size.x, size.y, size.z, 0.001);
        const uniformScale = asset.targetSize / maxDim;
        gltf.scene.scale.multiplyScalar(uniformScale);
        gltf.scene.position.set(
          -center.x * uniformScale,
          -box.min.y * uniformScale,
          -center.z * uniformScale,
        );

        const [minR, maxR] = asset.roughnessRange ?? [0.55, 0.85];
        root.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh)) return;
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const mat of mats) {
            if (!(mat instanceof THREE.MeshStandardMaterial)) continue;
            mat.roughness = THREE.MathUtils.clamp(
              Number.isFinite(mat.roughness) ? mat.roughness : 0.72,
              minR,
              maxR,
            );
            mat.envMapIntensity = 0.85;
            mat.needsUpdate = true;
          }
        });

        resolve({ scene: root, nightGlow: Boolean(asset.nightGlow) });
      },
      undefined,
      () => resolve(null),
    );
  });

  christmasModelCache.set(asset.id, promise);
  return promise;
}

function cloneChristmasModel(prepared: PreparedChristmasModel): ClonedChristmasModel {
  const scene = prepared.scene.clone(true);
  const materials: ClonedChristmasModel['materials'] = [];
  const meshes: THREE.Mesh[] = [];
  const clonedMaterialMap = new Map<THREE.Material, THREE.Material>();

  scene.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    meshes.push(obj);
    const orig = obj.material;
    const cloneOne = (m: THREE.Material): THREE.Material => {
      const cached = clonedMaterialMap.get(m);
      if (cached) return cached;
      const next = m.clone();
      clonedMaterialMap.set(m, next);
      if (next instanceof THREE.MeshStandardMaterial) {
        // Kenney .glb props share a single textured colormap.png material (color = #ffffff).
        // Never add solid white emissive across textured meshes; dedicated HDR orbs handle night glow.
        const isGlowAccent = prepared.nightGlow && !next.map;
        materials.push({
          material: next,
          baseColor: next.color.clone(),
          baseEmissive: isGlowAccent ? next.color.clone() : next.emissive.clone(),
          isGlowAccent,
        });
      }
      return next;
    };
    obj.material = Array.isArray(orig) ? orig.map(cloneOne) : cloneOne(orig);
  });

  return {
    scene,
    materials,
    meshes,
    dispose: () => {
      clonedMaterialMap.forEach((mat) => mat.dispose());
      clonedMaterialMap.clear();
    },
  };
}

function createSnowflakeTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.45, 'rgba(235, 248, 255, 0.85)');
  grad.addColorStop(1, 'rgba(210, 238, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 31);
  grad.addColorStop(0, 'rgba(18, 36, 68, 0.56)');
  grad.addColorStop(0.55, 'rgba(24, 48, 86, 0.24)');
  grad.addColorStop(1, 'rgba(24, 48, 86, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  );
}

const DAY_SNOW = new THREE.Color('#f4f9ff');
const NIGHT_SNOW = new THREE.Color('#8ca8d4');
const DAY_MODEL_TINT = new THREE.Color('#ffffff');
const NIGHT_MODEL_TINT = new THREE.Color('#9ab6e0');
const TMP_TINT = new THREE.Color();

interface MountedPropInstance {
  placement: ChristmasModelPlacement;
  cloned: ClonedChristmasModel;
  index: number;
}

export const ChristmasArena3D: React.FC<ChristmasArena3DProps> = ({
  dayFactorRef,
  fxQuality,
}) => {
  const highFx = fxQuality === 'high';
  const reducedMotion = useMemo(() => prefersReducedMotion(), []);
  const snowCount = reducedMotion || fxQuality === 'low' ? 0 : highFx ? 280 : 120;

  const [mountedProps, setMountedProps] = useState<MountedPropInstance[]>([]);
  const propGroupRefs = useRef<Array<THREE.Group | null>>([]);
  const snowPointsRef = useRef<THREE.Points | null>(null);
  const leftLanternLightRef = useRef<THREE.PointLight | null>(null);
  const rightLanternLightRef = useRef<THREE.PointLight | null>(null);

  const visiblePlacements = useMemo(
    () => CHRISTMAS_MODEL_PLACEMENTS.filter((p) => highFx || !p.highFxOnly),
    [highFx],
  );

  // Load & mount curated CC0 Kenney Holiday .glb models
  useEffect(() => {
    let cancelled = false;
    const mountedClones: ClonedChristmasModel[] = [];
    const uniqueIds = Array.from(new Set<ChristmasModelId>(visiblePlacements.map((p) => p.assetId)));

    void Promise.all(
      uniqueIds.map(async (id) => [id, await loadChristmasModel(CHRISTMAS_MODEL_ASSETS[id])] as const),
    ).then((entries) => {
      if (cancelled) return;
      const byId = new Map(entries);
      const next: MountedPropInstance[] = [];

      visiblePlacements.forEach((placement, index) => {
        const prepared = byId.get(placement.assetId);
        if (!prepared) return;
        const cloned = cloneChristmasModel(prepared);
        for (const mesh of cloned.meshes) {
          mesh.castShadow = highFx;
          mesh.receiveShadow = true;
        }
        mountedClones.push(cloned);
        next.push({ placement, cloned, index });
      });

      setMountedProps(next);
    });

    return () => {
      cancelled = true;
      mountedClones.forEach((c) => c.dispose());
      setMountedProps([]);
    };
  }, [highFx, visiblePlacements]);

  // Shared procedural geometries, PBR/GLSL shaders & contact shadow resources
  const resources = useMemo(() => {
    const contactShadowTex = createContactShadowTexture();

    const geometries = {
      icePeakMain: new THREE.ConeGeometry(1.0, 2.25, 7),
      icePeakSide: new THREE.ConeGeometry(0.7, 1.5, 6),
      iceBase: new THREE.DodecahedronGeometry(0.98, 1),
      icicle: new THREE.ConeGeometry(1, 1, 5),
      snowMound: new THREE.SphereGeometry(0.65, 12, 9),
      contactDisc: new THREE.PlaneGeometry(2, 2),
      mistPlane: new THREE.PlaneGeometry(18, 3.6),
      auroraPlane: new THREE.PlaneGeometry(11.2, 4.4),
      glowOrb: new THREE.OctahedronGeometry(1, 1),
    };

    const glacialIceMat = new THREE.ShaderMaterial({
      vertexShader: GLACIAL_ICE_VERTEX,
      fragmentShader: GLACIAL_ICE_FRAGMENT,
      transparent: true,
      uniforms: {
        uDayFactor: { value: dayFactorRef.current },
        uTime: { value: 0 },
      },
    });

    const cliffMistMat = new THREE.ShaderMaterial({
      vertexShader: CLIFF_MIST_VERTEX,
      fragmentShader: CLIFF_MIST_FRAGMENT,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uDayFactor: { value: dayFactorRef.current },
        uTime: { value: 0 },
      },
    });

    const auroraMat = new THREE.ShaderMaterial({
      vertexShader: AURORA_VEIL_VERTEX,
      fragmentShader: AURORA_VEIL_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uDayFactor: { value: dayFactorRef.current },
        uTime: { value: 0 },
      },
    });

    const materials = {
      snow: new THREE.MeshStandardMaterial({
        color: DAY_SNOW.clone(),
        roughness: 0.86,
        metalness: 0.04,
        envMapIntensity: 0.75,
        flatShading: true,
      }),
      icicle: new THREE.MeshStandardMaterial({
        color: '#c2f2ff',
        roughness: 0.14,
        metalness: 0.18,
        envMapIntensity: 1.15,
        flatShading: true,
        transparent: true,
        opacity: 0.84,
      }),
      contactShadow: new THREE.MeshBasicMaterial({
        map: contactShadowTex ?? undefined,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      }),
      hdrGold: new THREE.MeshStandardMaterial({
        color: '#ffe588',
        emissive: new THREE.Color('#ffbe3b'),
        emissiveIntensity: 1.4,
        roughness: 0.2,
        toneMapped: false,
      }),
      hdrAmber: new THREE.MeshStandardMaterial({
        color: '#fff1c2',
        emissive: new THREE.Color('#ff9f38'),
        emissiveIntensity: 1.6,
        roughness: 0.15,
        toneMapped: false,
      }),
      hdrRed: new THREE.MeshStandardMaterial({
        color: '#ff6b7a',
        emissive: new THREE.Color('#ff2e4c'),
        emissiveIntensity: 1.5,
        roughness: 0.2,
        toneMapped: false,
      }),
      hdrCyan: new THREE.MeshStandardMaterial({
        color: '#8ff2ff',
        emissive: new THREE.Color('#32d8ff'),
        emissiveIntensity: 1.45,
        roughness: 0.2,
        toneMapped: false,
      }),
    };

    return { geometries, materials, glacialIceMat, cliffMistMat, auroraMat, contactShadowTex };
  }, [dayFactorRef]);

  // Falling 3D snow particle system — gentle cozy winter snowfall across vista & arena
  const snowParticles = useMemo(() => {
    if (snowCount === 0) return null;
    const positions = new Float32Array(snowCount * 3);
    const seeds = new Float32Array(snowCount * 3); // [speed, phase, drift]
    for (let i = 0; i < snowCount; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * 24;
      positions[i * 3 + 1] = 0.2 + Math.random() * 10.2;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 14.5 - 1.0;
      seeds[i * 3] = 0.45 + Math.random() * 0.65;
      seeds[i * 3 + 1] = Math.random() * Math.PI * 2;
      seeds[i * 3 + 2] = 0.26 + Math.random() * 0.38;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const texture = createSnowflakeTexture();
    const material = new THREE.PointsMaterial({
      size: 0.36,
      map: texture ?? undefined,
      color: '#f7fcff',
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    return { geometry, material, texture, seeds };
  }, [snowCount]);

  useEffect(() => {
    return () => {
      Object.values(resources.geometries).forEach((g) => g.dispose());
      Object.values(resources.materials).forEach((m) => m.dispose());
      resources.glacialIceMat.dispose();
      resources.cliffMistMat.dispose();
      resources.auroraMat.dispose();
      resources.contactShadowTex?.dispose();
    };
  }, [resources]);

  useEffect(() => {
    return () => {
      if (!snowParticles) return;
      snowParticles.geometry.dispose();
      snowParticles.material.dispose();
      snowParticles.texture?.dispose();
    };
  }, [snowParticles]);

  useFrame(({ clock }, delta) => {
    const t = clock.getElapsedTime();
    const df = dayFactorRef.current;
    const nightWeight = 1 - df;
    const clampedDelta = Math.min(delta, 0.08);

    // Sync Day/Night shaders & materials
    resources.glacialIceMat.uniforms.uDayFactor.value = df;
    resources.glacialIceMat.uniforms.uTime.value = t;
    resources.cliffMistMat.uniforms.uDayFactor.value = df;
    resources.cliffMistMat.uniforms.uTime.value = t;
    resources.auroraMat.uniforms.uDayFactor.value = df;
    resources.auroraMat.uniforms.uTime.value = t;
    resources.materials.snow.color.copy(NIGHT_SNOW).lerp(DAY_SNOW, df);
    resources.materials.contactShadow.opacity = THREE.MathUtils.lerp(0.5, 0.68, df);

    const twinkle = 0.85 + 0.15 * Math.sin(t * 2.6);
    const twinkleAlt = 0.85 + 0.15 * Math.sin(t * 3.1 + 2.0);
    resources.materials.hdrGold.emissiveIntensity = THREE.MathUtils.lerp(0.65, 1.9, nightWeight) * twinkle;
    resources.materials.hdrAmber.emissiveIntensity = THREE.MathUtils.lerp(0.75, 2.2, nightWeight) * twinkle;
    resources.materials.hdrRed.emissiveIntensity = THREE.MathUtils.lerp(0.55, 1.85, nightWeight) * twinkleAlt;
    resources.materials.hdrCyan.emissiveIntensity = THREE.MathUtils.lerp(0.55, 1.8, nightWeight) * twinkle;

    // Warm golden lantern PointLights intensify at Night
    const lanternIntensity = THREE.MathUtils.lerp(0.35, 3.6, nightWeight) * (0.94 + 0.06 * Math.sin(t * 4.2));
    if (leftLanternLightRef.current) leftLanternLightRef.current.intensity = lanternIntensity;
    if (rightLanternLightRef.current) rightLanternLightRef.current.intensity = lanternIntensity;

    // Update mounted CC0 .glb props (Day/Night tint, night emissive glow & subtle breeze sway)
    TMP_TINT.copy(NIGHT_MODEL_TINT).lerp(DAY_MODEL_TINT, df);
    for (let i = 0; i < mountedProps.length; i += 1) {
      const { placement, cloned, index } = mountedProps[i];
      const group = propGroupRefs.current[i];

      if (group && !reducedMotion && placement.sway) {
        if (placement.sway === 'tree') {
          group.rotation.z = placement.rotation[2] + Math.sin(t * 1.15 + index * 1.3) * 0.016;
        } else if (placement.sway === 'gentle') {
          group.rotation.z = placement.rotation[2] + Math.sin(t * 1.6 + index * 2.1) * 0.032;
        }
      }

      for (let m = 0; m < cloned.materials.length; m += 1) {
        const entry = cloned.materials[m];
        entry.material.color.copy(entry.baseColor).multiply(TMP_TINT);
        if (entry.isGlowAccent) {
          entry.material.emissive.copy(entry.baseEmissive);
          entry.material.emissiveIntensity = THREE.MathUtils.lerp(0.08, 1.35, nightWeight) * twinkle;
        }
      }
    }

    // Drift falling snow particles
    if (snowParticles && snowPointsRef.current) {
      const attr = snowParticles.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      const seeds = snowParticles.seeds;
      for (let i = 0; i < snowCount; i += 1) {
        const idx = i * 3;
        const speed = seeds[idx];
        const phase = seeds[idx + 1];
        const drift = seeds[idx + 2];
        arr[idx + 1] -= speed * clampedDelta;
        arr[idx] += (Math.sin(t * 0.8 + phase) * drift + 0.14) * clampedDelta;
        if (arr[idx + 1] < -0.25) {
          arr[idx + 1] = 10.2;
          arr[idx] = ((i * 1.6180339) % 1 - 0.5) * 24;
        }
      }
      attr.needsUpdate = true;
      snowParticles.material.opacity = THREE.MathUtils.lerp(0.94, 0.88, df);
    }
  });

  const visibleIcebergs = useMemo(
    () => ICEBERGS.filter((item) => highFx || !item.highFxOnly),
    [highFx],
  );

  const { geometries: G, materials: M, glacialIceMat, cliffMistMat, auroraMat } = resources;

  return (
    <group name="christmas-arena-3d">
      {/* Real Warm Lantern PointLights (Desktop High FX) casting cozy glow on snow at Night */}
      {highFx && (
        <>
          <pointLight
            ref={leftLanternLightRef}
            position={[-6.45, 0.65, -1.55]}
            color="#ffb65c"
            intensity={0.35}
            distance={6.2}
            decay={2}
          />
          <pointLight
            ref={rightLanternLightRef}
            position={[6.5, 0.65, 1.95]}
            color="#ffb65c"
            intensity={0.35}
            distance={6.2}
            decay={2}
          />
        </>
      )}

      {/* Carved Rear Cliff Snowy Ledge & Dangling Icicles */}
      <group name="christmas-rear-cliff-rim" position={[0, -0.18, CHRISTMAS_REAR_CLIFF_Z]}>
        {CLIFF_SNOW_MOUNDS.map((m, idx) => (
          <mesh
            key={`cliff-snow-${idx}`}
            geometry={G.snowMound}
            material={M.snow}
            position={[m.x, 0.04, m.zOff]}
            scale={[m.sx, m.sy, m.sz]}
            receiveShadow
          />
        ))}
        {CLIFF_ICICLES.map((ic, idx) => (
          <mesh
            key={`cliff-icicle-${idx}`}
            geometry={G.icicle}
            material={M.icicle}
            position={[ic.x, -ic.len * 0.45 - 0.02, -0.18]}
            rotation={[Math.PI, idx * 0.7, 0]}
            scale={[ic.rad, ic.len, ic.rad]}
          />
        ))}
      </group>

      {/* Ethereal Aurora Borealis ribbon gliding gently along the center tabletop (flush beneath cards) */}
      {!reducedMotion && (
        <mesh
          name="christmas-center-aurora"
          geometry={G.auroraPlane}
          material={auroraMat}
          position={[0, 0.008, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          renderOrder={2}
        />
      )}

      {/* Low-Lying Drifting Winter Mist along the carved cliff & frozen river */}
      {!reducedMotion && (
        <group name="christmas-cliff-mist">
          <mesh
            geometry={G.mistPlane}
            material={cliffMistMat}
            position={[0, -0.12, CHRISTMAS_REAR_CLIFF_Z - 0.65]}
            rotation={[-Math.PI / 2, 0, 0]}
          />
          {highFx && (
            <>
              <mesh
                geometry={G.mistPlane}
                material={cliffMistMat}
                position={[-8.2, -0.08, 0.15]}
                rotation={[-Math.PI / 2, 0, 0.08]}
                scale={[0.38, 0.55, 1]}
              />
              <mesh
                geometry={G.mistPlane}
                material={cliffMistMat}
                position={[8.2, -0.08, 0.2]}
                rotation={[-Math.PI / 2, 0, -0.08]}
                scale={[0.38, 0.55, 1]}
              />
            </>
          )}
        </group>
      )}

      {/* Sculpted Stylized-AAA Glacial 3D Icebergs (Custom Fresnel + Snow-Slope Shader) */}
      {visibleIcebergs.map((berg, idx) => (
        <group
          key={`iceberg-${idx}`}
          position={berg.pos}
          rotation={[0, berg.rotY, 0]}
          scale={berg.scale}
        >
          <mesh
            geometry={G.iceBase}
            material={glacialIceMat}
            position={[0, 0.25, 0]}
            scale={[1.15, 0.55, 1.0]}
            castShadow={highFx}
            receiveShadow
          />
          <mesh
            geometry={G.icePeakMain}
            material={glacialIceMat}
            position={[0, 1.15, 0]}
            castShadow={highFx}
            receiveShadow
          />
          <mesh
            geometry={G.icePeakSide}
            material={glacialIceMat}
            position={[0.72, 0.72, 0.24]}
            rotation={[0.06, 0.6, -0.08]}
            castShadow={highFx}
            receiveShadow
          />
          <mesh
            geometry={G.icePeakSide}
            material={glacialIceMat}
            position={[-0.65, 0.58, -0.18]}
            rotation={[-0.05, -0.8, 0.1]}
            scale={[0.82, 0.85, 0.82]}
            receiveShadow
          />
        </group>
      ))}

      {/* Mounted CC0 Kenney Holiday .glb 3D Props + Contact AO Shadow Discs */}
      {mountedProps.map(({ placement, cloned }, idx) => (
        <React.Fragment key={placement.key}>
          {placement.shadowRadius > 0 && (
            <mesh
              geometry={G.contactDisc}
              material={M.contactShadow}
              position={[placement.position[0], placement.position[1] + 0.012, placement.position[2]]}
              rotation={[-Math.PI / 2, 0, 0]}
              scale={[placement.shadowRadius, placement.shadowRadius, 1]}
            />
          )}
          <group
            name={`christmas-prop-${placement.key}`}
            ref={(el) => {
              propGroupRefs.current[idx] = el;
            }}
            position={placement.position}
            rotation={placement.rotation}
            scale={placement.scale}
          >
            <primitive object={cloned.scene} />
          </group>
        </React.Fragment>
      ))}

      {/* Selective-Bloom HDR Star, Fairy-Light Bulbs & Lantern Core Accents */}
      {highFx &&
        HDR_GLOW_ORBS.map((orb, idx) => {
          const orbMat =
            orb.color === 'gold'
              ? M.hdrGold
              : orb.color === 'amber'
                ? M.hdrAmber
                : orb.color === 'red'
                  ? M.hdrRed
                  : M.hdrCyan;
          return (
            <mesh
              key={`hdr-orb-${idx}`}
              geometry={G.glowOrb}
              material={orbMat}
              position={orb.pos}
              scale={orb.scale}
            />
          );
        })}

      {/* Gentle 3D Falling Snow */}
      {snowParticles && (
        <points
          ref={snowPointsRef}
          geometry={snowParticles.geometry}
          material={snowParticles.material}
          frustumCulled={false}
        />
      )}
    </group>
  );
};
