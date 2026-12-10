import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { createPainterlyTexture, PAINTERLY_ARENA_URLS } from './painterlyAssets';
import type { ArenaBiome, ArenaFxQuality } from './FieldBiomeTerrain3D';

type Half = -1 | 1;

interface CastlePlacement {
  id: string;
  x: number;
  y: number;
  z: number;
  size: number;
  yaw: number;
  phase: number;
  flip?: boolean;
}

const CASTLE_PLACEMENTS: Record<Half, readonly CastlePlacement[]> = {
  [-1]: [
    { id: 'sky-castle-ul', x: -9.35, y: -0.58, z: -4.95, size: 3.05, yaw: 0.24, phase: 0.4 },
    { id: 'sky-castle-ur', x: 9.35, y: -0.52, z: -4.90, size: 3.10, yaw: -0.24, phase: 1.9, flip: true },
    { id: 'sky-castle-rmid', x: 11.95, y: -0.82, z: -3.15, size: 2.25, yaw: -0.38, phase: 3.2 },
  ],
  [1]: [
    { id: 'sky-castle-ll', x: -10.6, y: -0.95, z: 3.85, size: 2.30, yaw: 0.34, phase: 1.2, flip: true },
    { id: 'sky-castle-lr', x: 10.6, y: -0.92, z: 3.85, size: 2.30, yaw: -0.34, phase: 2.7 },
  ],
};

interface ShrinePlacement {
  id: string;
  x: number;
  y: number;
  z: number;
  size: number;
  yaw: number;
  phase: number;
  flip?: boolean;
}

const SHRINE_PLACEMENTS: Record<Half, readonly ShrinePlacement[]> = {
  [-1]: [
    { id: 'shrine-ul', x: -6.95, y: 0.36, z: -3.88, size: 1.36, yaw: 0.42, phase: 0.3 },
    { id: 'shrine-ur', x: 6.95, y: 0.36, z: -3.88, size: 1.36, yaw: -0.42, phase: 1.7, flip: true },
  ],
  [1]: [
    { id: 'shrine-ll', x: -6.95, y: 0.36, z: 3.88, size: 1.36, yaw: 0.40, phase: 2.4 },
    { id: 'shrine-lr', x: 6.95, y: 0.36, z: 3.88, size: 1.36, yaw: -0.40, phase: 0.9, flip: true },
  ],
};

interface SkyTreePlacement {
  id: string;
  x: number;
  y: number;
  z: number;
  scale: number;
  yaw: number;
  phase: number;
  flip?: boolean;
}

const TREE_PLACEMENTS: Record<Half, readonly SkyTreePlacement[]> = {
  [-1]: [
    { id: 'sky-tree-ml', x: -6.85, y: 0.24, z: -2.75, scale: 1.46, yaw: 0.28, phase: 0.6 },
    { id: 'sky-tree-ul', x: -6.75, y: 0.28, z: -3.95, scale: 1.56, yaw: 0.40, phase: 1.8, flip: true },
    { id: 'sky-tree-ur', x: 6.82, y: 0.26, z: -3.92, scale: 1.54, yaw: -0.38, phase: 2.9, flip: true },
  ],
  [1]: [
    { id: 'sky-tree-ll-mid', x: -6.85, y: 0.24, z: 2.55, scale: 1.44, yaw: 0.24, phase: 1.1 },
    { id: 'sky-tree-bl', x: -6.65, y: 0.28, z: 3.85, scale: 1.54, yaw: 0.34, phase: 2.2, flip: true },
    { id: 'sky-tree-br', x: 6.72, y: 0.26, z: 3.82, scale: 1.52, yaw: -0.34, phase: 0.4 },
  ],
};

type CloudLayer = 'horizon' | 'rim';

interface CloudWispPlacement {
  id: string;
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  phase: number;
  speed: number;
  layer: CloudLayer;
}

// 3-depth cloud architecture:
// - Layer 1 ('horizon'): distant low-altitude horizon wisps
// - Layer 2: dedicated Cloud Pillows inside each floating castle's bobbing group
// - Layer 3 ('rim'): rim-veiling cloud banks around z = ±4.65 & outer flanks
// Strictly keeps right-hand SunMoonDial pocket (x in [5.75, 8.2], z in [-1.65, +1.65]) open sky.
const CLOUD_WISP_PLACEMENTS: Record<Half, readonly CloudWispPlacement[]> = {
  [-1]: [
    // Layer 3: Rim-veiling cloud banks
    { id: 'wisp-top-l', x: -4.85, y: -0.44, z: -4.65, width: 5.4, height: 2.6, phase: 0.2, speed: 0.12, layer: 'rim' },
    { id: 'wisp-top-c', x: 0.0, y: -0.48, z: -4.72, width: 5.8, height: 2.7, phase: 1.4, speed: -0.10, layer: 'rim' },
    { id: 'wisp-top-r', x: 4.85, y: -0.44, z: -4.65, width: 5.4, height: 2.6, phase: 2.6, speed: 0.11, layer: 'rim' },
    { id: 'wisp-flk-ul', x: -7.15, y: -0.40, z: -2.25, width: 4.4, height: 2.3, phase: 3.4, speed: 0.14, layer: 'rim' },
    { id: 'wisp-flk-ur', x: 7.25, y: -0.42, z: -3.45, width: 4.1, height: 2.1, phase: 4.5, speed: -0.11, layer: 'rim' },
    // Layer 1: Distant horizon wisps
    { id: 'horizon-top-l', x: -7.4, y: -1.25, z: -7.15, width: 8.4, height: 3.8, phase: 0.9, speed: 0.05, layer: 'horizon' },
    { id: 'horizon-top-c', x: 0.2, y: -1.30, z: -7.45, width: 9.2, height: 4.0, phase: 2.1, speed: -0.04, layer: 'horizon' },
    { id: 'horizon-top-r', x: 7.8, y: -1.25, z: -7.05, width: 8.4, height: 3.8, phase: 3.7, speed: 0.05, layer: 'horizon' },
    { id: 'horizon-flk-ul', x: -11.4, y: -1.18, z: -3.6, width: 6.4, height: 3.2, phase: 4.9, speed: 0.06, layer: 'horizon' },
    { id: 'horizon-flk-ur', x: 11.8, y: -1.20, z: -4.2, width: 5.8, height: 3.0, phase: 1.5, speed: -0.05, layer: 'horizon' },
  ],
  [1]: [
    // Layer 3: Rim-veiling cloud banks
    { id: 'wisp-bot-l', x: -5.0, y: -0.42, z: 4.60, width: 5.4, height: 2.6, phase: 0.8, speed: 0.11, layer: 'rim' },
    { id: 'wisp-bot-cl', x: -1.7, y: -0.46, z: 4.68, width: 5.2, height: 2.5, phase: 2.0, speed: -0.09, layer: 'rim' },
    { id: 'wisp-bot-cr', x: 1.8, y: -0.46, z: 4.68, width: 5.2, height: 2.5, phase: 3.1, speed: 0.10, layer: 'rim' },
    { id: 'wisp-bot-r', x: 5.0, y: -0.42, z: 4.60, width: 5.4, height: 2.6, phase: 4.2, speed: -0.11, layer: 'rim' },
    { id: 'wisp-flk-ll', x: -7.15, y: -0.38, z: 2.30, width: 4.4, height: 2.3, phase: 5.1, speed: 0.13, layer: 'rim' },
    { id: 'wisp-flk-lr', x: 7.25, y: -0.42, z: 3.45, width: 4.1, height: 2.1, phase: 1.7, speed: -0.11, layer: 'rim' },
    // Layer 1: Distant horizon wisps
    { id: 'horizon-bot-l', x: -7.2, y: -1.25, z: 6.45, width: 8.2, height: 3.6, phase: 1.1, speed: -0.05, layer: 'horizon' },
    { id: 'horizon-bot-c', x: 0.0, y: -1.30, z: 6.65, width: 8.8, height: 3.8, phase: 2.8, speed: 0.04, layer: 'horizon' },
    { id: 'horizon-bot-r', x: 7.4, y: -1.25, z: 6.45, width: 8.2, height: 3.6, phase: 4.1, speed: -0.05, layer: 'horizon' },
    { id: 'horizon-flk-ll', x: -11.4, y: -1.18, z: 2.6, width: 6.2, height: 3.0, phase: 5.4, speed: 0.06, layer: 'horizon' },
    { id: 'horizon-flk-lr', x: 11.6, y: -1.20, z: 3.6, width: 5.6, height: 2.9, phase: 0.6, speed: -0.05, layer: 'horizon' },
  ],
};

interface CastlePillowPuff {
  dx: number;
  dy: number;
  dz: number;
  wScale: number;
  hScale: number;
  dayTint: string;
  nightTint: string;
}

const CASTLE_PILLOW_PUFFS: readonly CastlePillowPuff[] = [
  { dx: 0.0, dy: -0.44, dz: -0.04, wScale: 1.16, hScale: 0.56, dayTint: '#eef5ff', nightTint: '#596eb5' },
  { dx: -0.17, dy: -0.47, dz: 0.08, wScale: 0.80, hScale: 0.44, dayTint: '#ffffff', nightTint: '#7289d4' },
  { dx: 0.18, dy: -0.46, dz: 0.10, wScale: 0.78, hScale: 0.42, dayTint: '#fff9ee', nightTint: '#6980cc' },
];

const BIOME_CASTLE_TINTS: Record<ArenaBiome, { day: string; night: string }> = {
  STONE:      { day: '#ffffff', night: '#edf2ff' },
  FOREST:     { day: '#d8f5d6', night: '#8ce6c8' },
  CITADEL:    { day: '#fff2cf', night: '#b8c4f0' },
  SANCTUARY:  { day: '#ffffff', night: '#dde2ff' },
  NECROPOLIS: { day: '#d4bdf0', night: '#a687e6' },
  CHRONOS:    { day: '#dfeeff', night: '#94c9ff' },
  OCEAN:      { day: '#ffffff', night: '#edf2ff' },
  VOLCANO:    { day: '#ffffff', night: '#edf2ff' },
};

function createCloudWispTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const puffs: ReadonlyArray<[number, number, number, number]> = [
      [68, 72, 46, 0.58],
      [128, 58, 58, 0.78],
      [188, 72, 46, 0.58],
      [96, 76, 44, 0.54],
      [160, 76, 44, 0.54],
      [128, 80, 50, 0.45],
    ];
    for (const [cx, cy, r, a] of puffs) {
      const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
      g.addColorStop(0, `rgba(255, 255, 255, ${a})`);
      g.addColorStop(0.45, `rgba(255, 255, 255, ${a * 0.52})`);
      g.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 128);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const WATERFALL_VERTEX_SHADER = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const WATERFALL_FRAGMENT_SHADER = `
  uniform float uTime;
  uniform float uDayFactor;
  uniform float uPhase;
  varying vec2 vUv;

  float wfHash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float wfNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = wfHash(i);
    float b = wfHash(i + vec2(1.0, 0.0));
    float c = wfHash(i + vec2(0.0, 1.0));
    float d = wfHash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float wfFbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * wfNoise(p);
      p *= 2.03;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    float radialX = (vUv.x - 0.5) * 2.0;
    // Smooth elliptical edge mask with zero rectangular quad edges
    float edgeMask = pow(max(0.0, 1.0 - radialX * radialX), 1.8)
      * smoothstep(0.0, 0.22, vUv.y)
      * (1.0 - smoothstep(0.16, 1.0, vUv.y));

    float flowT = uTime + uPhase * 3.1;
    float curtain = wfFbm(vec2(vUv.x * 6.5 + uPhase * 1.3, vUv.y * 2.4 + flowT * 0.78));
    float streaks = wfFbm(vec2(vUv.x * 15.0 - uPhase * 2.1, vUv.y * 4.2 + flowT * 1.42 + curtain * 0.65));
    float foam = smoothstep(0.46, 0.84, streaks) * 0.85 + smoothstep(0.42, 0.78, curtain) * 0.45;
    float lowerBloom = smoothstep(0.40, 0.08, vUv.y) * (0.45 + 0.55 * curtain);

    vec3 dayWater = vec3(0.56, 0.89, 0.98);
    vec3 dayFoam = vec3(0.97, 0.99, 1.0);
    vec3 nightWater = vec3(0.44, 0.66, 0.98);
    vec3 nightFoam = vec3(0.76, 0.66, 1.0);

    vec3 baseCol = mix(nightWater, dayWater, uDayFactor);
    vec3 foamCol = mix(nightFoam, dayFoam, uDayFactor);
    vec3 col = mix(baseCol, foamCol, clamp(foam * 0.72 + lowerBloom * 0.35, 0.0, 1.0));

    float density = clamp(0.32 + curtain * 0.45 + foam * 0.42 + lowerBloom * 0.25, 0.0, 1.0);
    float alpha = edgeMask * density * mix(0.76, 0.68, uDayFactor);
    if (alpha < 0.005) discard;

    gl_FragColor = vec4(col, alpha);
  }
`;

const OUTER_PARTICLE_VERTEX_SHADER = `
  uniform float uTime;
  uniform float uPixelRatio;
  attribute float aPhase;
  attribute float aSpeed;
  attribute float aSize;
  attribute float aHue;
  varying float vPhase;
  varying float vSpeed;
  varying float vHue;

  void main() {
    vPhase = aPhase;
    vSpeed = aSpeed;
    vHue = aHue;

    vec3 pos = position;
    pos.x += sin(uTime * aSpeed + aPhase) * 0.22;
    pos.y += cos(uTime * aSpeed * 0.8 + aPhase * 1.3) * 0.16;
    pos.z += sin(uTime * aSpeed * 0.65 - aPhase) * 0.18;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;
    gl_PointSize = aSize * uPixelRatio * (10.0 / max(4.0, -mvPos.z));
  }
`;

const OUTER_PARTICLE_FRAGMENT_SHADER = `
  uniform float uTime;
  uniform float uDayFactor;
  varying float vPhase;
  varying float vSpeed;
  varying float vHue;

  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;

    float core = smoothstep(0.52, 0.0, d);
    float halo = pow(max(0.0, 1.0 - d), 2.1);
    float pulse = 0.60 + 0.40 * sin(uTime * (1.7 + vSpeed) + vPhase * 2.1);

    vec3 dayMote = mix(vec3(1.0, 0.84, 0.42), vec3(1.0, 0.95, 0.76), vHue);
    vec3 nightFirefly = mix(vec3(0.74, 0.46, 1.0), vec3(0.38, 0.94, 1.0), vHue);
    vec3 col = mix(nightFirefly, dayMote, uDayFactor);

    float alpha = (halo * 0.68 + core * 0.32) * pulse * mix(0.88, 0.70, uDayFactor);
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

function particleRand(seed: number): number {
  const v = Math.sin(seed * 91.37 + 17.13) * 43758.5453;
  return v - Math.floor(v);
}

function createOuterParticleGeometry(half: Half, count: number): THREE.BufferGeometry {
  const positions = new Float32Array(count * 3);
  const phases = new Float32Array(count);
  const speeds = new Float32Array(count);
  const sizes = new Float32Array(count);
  const hues = new Float32Array(count);

  let placed = 0;
  let attempt = 0;
  while (placed < count && attempt < count * 20) {
    const s = attempt * 13 + (half < 0 ? 101 : 503);
    attempt += 1;

    const x = (particleRand(s + 1) * 2 - 1) * 11.4;
    const z = half * (0.55 + particleRand(s + 2) * 5.25);
    const y = -0.35 + particleRand(s + 3) * 1.45;

    // Strictly outside |x| > 6.2 or |z| > 4.4 (padded for ±0.22 drift)
    if (Math.abs(x) <= 6.55 && Math.abs(z) <= 4.72) continue;
    // Keep right-hand SunMoonDial pocket (x in [5.75, 8.2], z in [-1.65, +1.65]) completely clear
    if (x >= 5.45 && x <= 8.55 && z >= -1.95 && z <= 1.95) continue;

    positions[placed * 3] = x;
    positions[placed * 3 + 1] = y;
    positions[placed * 3 + 2] = z;
    phases[placed] = particleRand(s + 4) * Math.PI * 2;
    speeds[placed] = 0.45 + particleRand(s + 5) * 0.50;
    sizes[placed] = 14 + particleRand(s + 6) * 12;
    hues[placed] = particleRand(s + 7);
    placed += 1;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions.subarray(0, placed * 3), 3));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phases.subarray(0, placed), 1));
  geo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds.subarray(0, placed), 1));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes.subarray(0, placed), 1));
  geo.setAttribute('aHue', new THREE.BufferAttribute(hues.subarray(0, placed), 1));
  return geo;
}

function createDomedBillboardGeometry(): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(1, 1, 4, 4);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const r2 = Math.min(1, 3.6 * (x * x + y * y));
    pos.setZ(i, (1 - r2) * 0.12);
  }
  geo.computeVertexNormals();
  return geo;
}

export interface SkySanctuary25DPropsInput {
  half: Half;
  dayFactorRef: MutableRefObject<number>;
  fxQuality: ArenaFxQuality;
  biome: ArenaBiome;
  skyOnly?: boolean;
}

export function SkySanctuary25DProps({
  half,
  dayFactorRef,
  fxQuality,
  biome,
  skyOnly = false,
}: SkySanctuary25DPropsInput) {
  const isStarter = !skyOnly && biome === 'STONE';
  const castleTintSpec = BIOME_CASTLE_TINTS[biome];

  const textures = useMemo(
    () => ({
      skyCastleDay: createPainterlyTexture(PAINTERLY_ARENA_URLS.skyCastleDay, { anisotropy: 4 }),
      skyCastleNight: createPainterlyTexture(PAINTERLY_ARENA_URLS.skyCastleNight, { anisotropy: 4 }),
      monumentDay: isStarter
        ? createPainterlyTexture(PAINTERLY_ARENA_URLS.monumentDayStatue, { anisotropy: 4 })
        : null,
      monumentNight: isStarter
        ? createPainterlyTexture(PAINTERLY_ARENA_URLS.monumentNightCrystal, { anisotropy: 4 })
        : null,
      treeDay: isStarter
        ? createPainterlyTexture(PAINTERLY_ARENA_URLS.treeDaySanctuary, { anisotropy: 4 })
        : null,
      treeNight: isStarter
        ? createPainterlyTexture(PAINTERLY_ARENA_URLS.treeNightArcane, { anisotropy: 4 })
        : null,
    }),
    [isStarter],
  );
  const cloudWispTex = useMemo(createCloudWispTexture, []);
  const domedGeo = useMemo(createDomedBillboardGeometry, []);

  const castles = CASTLE_PLACEMENTS[half];
  const shrines = SHRINE_PLACEMENTS[half];
  const trees = TREE_PLACEMENTS[half];
  const wisps = CLOUD_WISP_PLACEMENTS[half];

  const waterfallMats = useMemo(
    () =>
      castles.map(
        (castle) =>
          new THREE.ShaderMaterial({
            vertexShader: WATERFALL_VERTEX_SHADER,
            fragmentShader: WATERFALL_FRAGMENT_SHADER,
            transparent: true,
            depthWrite: false,
            uniforms: {
              uTime: { value: 0 },
              uDayFactor: { value: dayFactorRef.current },
              uPhase: { value: castle.phase },
            },
          }),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [castles],
  );

  const particleCount = fxQuality === 'high' ? 28 : fxQuality === 'medium' ? 16 : 0;
  const outerParticles = useMemo(() => {
    if (particleCount <= 0) return null;
    const geometry = createOuterParticleGeometry(half, particleCount);
    const pixelRatio =
      typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
    const material = new THREE.ShaderMaterial({
      vertexShader: OUTER_PARTICLE_VERTEX_SHADER,
      fragmentShader: OUTER_PARTICLE_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uDayFactor: { value: dayFactorRef.current },
        uPixelRatio: { value: pixelRatio },
      },
    });
    return { geometry, material };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [half, particleCount]);

  // Parent-group & material refs ONLY (never mutate leaf mesh transform/visibility directly)
  const castleBobRefs = useRef<Array<THREE.Group | null>>([]);
  const castleDayGroupRefs = useRef<Array<THREE.Group | null>>([]);
  const castleNightGroupRefs = useRef<Array<THREE.Group | null>>([]);
  const castleDayMatRefs = useRef<Array<THREE.MeshBasicMaterial | null>>([]);
  const castleNightMatRefs = useRef<Array<THREE.MeshBasicMaterial | null>>([]);
  const castlePillowMatRefs = useRef<Array<Array<THREE.MeshBasicMaterial | null>>>([]);

  const shrineDayGroupRefs = useRef<Array<THREE.Group | null>>([]);
  const shrineNightGroupRefs = useRef<Array<THREE.Group | null>>([]);
  const shrineDayMatRefs = useRef<Array<THREE.MeshStandardMaterial | null>>([]);
  const shrineNightMatRefs = useRef<Array<THREE.MeshStandardMaterial | null>>([]);
  const shrineHaloMatRefs = useRef<Array<THREE.MeshBasicMaterial | null>>([]);

  const treeSwayRefs = useRef<Array<THREE.Group | null>>([]);
  const treeDayGroupRefs = useRef<Array<THREE.Group | null>>([]);
  const treeNightGroupRefs = useRef<Array<THREE.Group | null>>([]);
  const treeDayMatRefs = useRef<Array<Array<THREE.MeshStandardMaterial | null>>>([]);
  const treeNightMatRefs = useRef<Array<Array<THREE.MeshStandardMaterial | null>>>([]);

  const wispGroupRefs = useRef<Array<THREE.Group | null>>([]);
  const wispMatRefs = useRef<Array<THREE.MeshBasicMaterial | null>>([]);

  const palette = useMemo(
    () => ({
      castleDayTint: new THREE.Color(castleTintSpec.day),
      castleNightTint: new THREE.Color(castleTintSpec.night),
      shrineHaloDay: new THREE.Color('#ffd35c'),
      shrineHaloNight: new THREE.Color('#b86bff'),
      wispDay: new THREE.Color('#ffffff'),
      wispNight: new THREE.Color('#6f87cc'),
      horizonDay: new THREE.Color('#f4f9ff'),
      horizonNight: new THREE.Color('#4d63a8'),
      pillowDayColors: CASTLE_PILLOW_PUFFS.map((p) => new THREE.Color(p.dayTint)),
      pillowNightColors: CASTLE_PILLOW_PUFFS.map((p) => new THREE.Color(p.nightTint)),
    }),
    [castleTintSpec],
  );

  useEffect(() => {
    return () => {
      textures.skyCastleDay.dispose();
      textures.skyCastleNight.dispose();
      textures.monumentDay?.dispose();
      textures.monumentNight?.dispose();
      textures.treeDay?.dispose();
      textures.treeNight?.dispose();
    };
  }, [textures]);

  useEffect(() => {
    return () => {
      cloudWispTex.dispose();
      domedGeo.dispose();
    };
  }, [cloudWispTex, domedGeo]);

  useEffect(() => {
    return () => {
      waterfallMats.forEach((mat) => mat.dispose());
    };
  }, [waterfallMats]);

  useEffect(() => {
    return () => {
      outerParticles?.geometry.dispose();
      outerParticles?.material.dispose();
    };
  }, [outerParticles]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const df = dayFactorRef.current;
    const nightWeight = 1 - df;
    const allowMotion = fxQuality !== 'low';
    const animTime = allowMotion ? t : 0;

    const dayAlpha = THREE.MathUtils.smoothstep(df, 0.08, 0.72);
    const nightAlpha = THREE.MathUtils.smoothstep(nightWeight, 0.08, 0.72);

    if (outerParticles) {
      outerParticles.material.uniforms.uTime.value = animTime;
      outerParticles.material.uniforms.uDayFactor.value = df;
    }

    // 1. Distant floating sky-castles, GLSL waterfalls, and dedicated Cloud Pillows
    castles.forEach((castle, idx) => {
      const bob = castleBobRefs.current[idx];
      if (bob) {
        bob.position.y = allowMotion ? castle.y + Math.sin(t * 0.68 + castle.phase) * 0.14 : castle.y;
      }
      const dGrp = castleDayGroupRefs.current[idx];
      const nGrp = castleNightGroupRefs.current[idx];
      if (dGrp) dGrp.visible = dayAlpha > 0.02;
      if (nGrp) nGrp.visible = nightAlpha > 0.02;

      const dMat = castleDayMatRefs.current[idx];
      const nMat = castleNightMatRefs.current[idx];
      if (dMat) {
        dMat.opacity = dayAlpha * 0.96;
        dMat.color.copy(palette.castleDayTint);
      }
      if (nMat) {
        nMat.opacity = nightAlpha * 0.96;
        nMat.color.copy(palette.castleNightTint);
      }
      const wfMat = waterfallMats[idx];
      if (wfMat) {
        wfMat.uniforms.uTime.value = animTime;
        wfMat.uniforms.uDayFactor.value = df;
      }
      const pillowMats = castlePillowMatRefs.current[idx];
      pillowMats?.forEach((pMat, pIdx) => {
        if (!pMat) return;
        pMat.color.lerpColors(palette.pillowNightColors[pIdx], palette.pillowDayColors[pIdx], df);
        pMat.opacity = (0.68 + dayAlpha * 0.22) * (pIdx === 0 ? 0.88 : 1.0);
      });
    });

    // 2. Corner 2.5D Shrines
    if (isStarter) {
      shrines.forEach((shrine, idx) => {
        const dGrp = shrineDayGroupRefs.current[idx];
        const nGrp = shrineNightGroupRefs.current[idx];
        if (dGrp) dGrp.visible = dayAlpha > 0.02;
        if (nGrp) nGrp.visible = nightAlpha > 0.02;

        const dMat = shrineDayMatRefs.current[idx];
        const nMat = shrineNightMatRefs.current[idx];
        const pulse = allowMotion ? 0.88 + 0.12 * Math.sin(t * 2.0 + shrine.phase) : 1;
        if (dMat) {
          dMat.opacity = dayAlpha;
          dMat.emissiveIntensity = 0.24 * dayAlpha * pulse;
        }
        if (nMat) {
          nMat.opacity = nightAlpha;
          nMat.emissiveIntensity = 0.56 * nightAlpha * pulse;
        }
        const halo = shrineHaloMatRefs.current[idx];
        if (halo) {
          halo.color.lerpColors(palette.shrineHaloNight, palette.shrineHaloDay, df);
          halo.opacity = (0.34 + nightAlpha * 0.22) * pulse;
        }
      });

      // 3. 2.5D Sanctuary & Arcane Trees
      trees.forEach((tree, idx) => {
        const sway = treeSwayRefs.current[idx];
        if (sway) {
          sway.rotation.z = allowMotion ? Math.sin(t * 0.92 + tree.phase) * 0.022 : 0;
          sway.rotation.x = allowMotion ? Math.cos(t * 0.74 + tree.phase) * 0.010 : 0;
        }
        const dGrp = treeDayGroupRefs.current[idx];
        const nGrp = treeNightGroupRefs.current[idx];
        if (dGrp) dGrp.visible = dayAlpha > 0.02;
        if (nGrp) nGrp.visible = nightAlpha > 0.02;

        const dMats = treeDayMatRefs.current[idx];
        const nMats = treeNightMatRefs.current[idx];
        dMats?.forEach((mat) => {
          if (!mat) return;
          mat.opacity = dayAlpha;
          mat.emissiveIntensity = 0.14 * dayAlpha;
        });
        nMats?.forEach((mat) => {
          if (!mat) return;
          mat.opacity = nightAlpha;
          mat.emissiveIntensity = 0.44 * nightAlpha;
        });
      });
    }

    // 4. Drifting 3-Depth Cloud Layers (horizon wisps & rim-veiling banks)
    wisps.forEach((wisp, idx) => {
      const grp = wispGroupRefs.current[idx];
      if (grp) {
        grp.position.x = allowMotion ? wisp.x + Math.sin(t * wisp.speed + wisp.phase) * 0.42 : wisp.x;
      }
      const mat = wispMatRefs.current[idx];
      if (mat) {
        if (wisp.layer === 'horizon') {
          mat.color.lerpColors(palette.horizonNight, palette.horizonDay, df);
          mat.opacity = 0.36 + dayAlpha * 0.18;
        } else {
          mat.color.lerpColors(palette.wispNight, palette.wispDay, df);
          mat.opacity = 0.64 + dayAlpha * 0.24;
        }
      }
    });
  });

  return (
    <group name={`sky-sanctuary-25d-${half}-${biome.toLowerCase()}`}>
      {/* Distant Floating Sky-Castles + Seamless GLSL Waterfall + Dedicated Cloud Pillows */}
      {castles.map((castle, idx) => (
        <group
          key={castle.id}
          ref={(el) => {
            castleBobRefs.current[idx] = el;
          }}
          position={[castle.x, castle.y, castle.z]}
        >
          <group rotation={[-0.46, castle.yaw, 0]} scale={[castle.flip ? -1 : 1, 1, 1]}>
            <group
              ref={(el) => {
                castleDayGroupRefs.current[idx] = el;
              }}
            >
              <mesh>
                <planeGeometry args={[castle.size, castle.size]} />
                <meshBasicMaterial
                  ref={(el) => {
                    castleDayMatRefs.current[idx] = el;
                  }}
                  map={textures.skyCastleDay}
                  transparent
                  alphaTest={0.08}
                  depthWrite={false}
                />
              </mesh>
            </group>

            <group
              ref={(el) => {
                castleNightGroupRefs.current[idx] = el;
              }}
            >
              <mesh position={[0, 0, -0.02]}>
                <planeGeometry args={[castle.size, castle.size]} />
                <meshBasicMaterial
                  ref={(el) => {
                    castleNightMatRefs.current[idx] = el;
                  }}
                  map={textures.skyCastleNight}
                  transparent
                  alphaTest={0.08}
                  depthWrite={false}
                />
              </mesh>
            </group>

            {/* Seamless GLSL Waterfall below the floating rock island */}
            <mesh position={[0.10, -castle.size * 0.33, 0.04]} material={waterfallMats[idx]}>
              <planeGeometry args={[castle.size * 0.44, castle.size * 0.54]} />
            </mesh>
          </group>

          {/* Layer 2: Dedicated Cloud Pillows cradling castle rocks & cascading waterfall */}
          <group rotation={[-0.58, castle.yaw * 0.4, 0]}>
            {CASTLE_PILLOW_PUFFS.map((puff, pIdx) => (
              <mesh
                key={`${castle.id}-pillow-${pIdx}`}
                position={[puff.dx * castle.size, puff.dy * castle.size, puff.dz * castle.size]}
              >
                <planeGeometry args={[castle.size * puff.wScale, castle.size * puff.hScale]} />
                <meshBasicMaterial
                  ref={(el) => {
                    if (!castlePillowMatRefs.current[idx]) castlePillowMatRefs.current[idx] = [];
                    castlePillowMatRefs.current[idx][pIdx] = el;
                  }}
                  map={cloudWispTex}
                  color={puff.dayTint}
                  transparent
                  opacity={0.78}
                  depthWrite={false}
                />
              </mesh>
            ))}
          </group>
        </group>
      ))}

      {/* 2.5D Corner Sanctuary Shrines (STONE Starter Arena only) */}
      {isStarter &&
        textures.monumentDay &&
        textures.monumentNight &&
        shrines.map((shrine, idx) => (
          <group key={shrine.id} position={[shrine.x, shrine.y, shrine.z]}>
            <group rotation={[-0.52, shrine.yaw, 0]} scale={[shrine.flip ? -1 : 1, 1, 1]}>
              <group
                ref={(el) => {
                  shrineDayGroupRefs.current[idx] = el;
                }}
              >
                <mesh>
                  <planeGeometry args={[shrine.size, shrine.size]} />
                  <meshStandardMaterial
                    ref={(el) => {
                      shrineDayMatRefs.current[idx] = el;
                    }}
                    map={textures.monumentDay!}
                    emissiveMap={textures.monumentDay!}
                    emissive="#ffcf6b"
                    emissiveIntensity={0.24}
                    roughness={0.78}
                    transparent
                    alphaTest={0.1}
                    side={THREE.DoubleSide}
                  />
                </mesh>
              </group>

              <group
                ref={(el) => {
                  shrineNightGroupRefs.current[idx] = el;
                }}
              >
                <mesh position={[0, 0, -0.01]}>
                  <planeGeometry args={[shrine.size, shrine.size]} />
                  <meshStandardMaterial
                    ref={(el) => {
                      shrineNightMatRefs.current[idx] = el;
                    }}
                    map={textures.monumentNight!}
                    emissiveMap={textures.monumentNight!}
                    emissive="#a855f7"
                    emissiveIntensity={0.56}
                    roughness={0.78}
                    transparent
                    alphaTest={0.1}
                    side={THREE.DoubleSide}
                  />
                </mesh>
              </group>

              <mesh position={[0, 0.14, 0.05]}>
                <planeGeometry args={[shrine.size * 0.95, shrine.size * 0.95]} />
                <meshBasicMaterial
                  ref={(el) => {
                    shrineHaloMatRefs.current[idx] = el;
                  }}
                  map={cloudWispTex}
                  color="#ffd35c"
                  transparent
                  opacity={0.34}
                  depthWrite={false}
                  blending={THREE.AdditiveBlending}
                />
              </mesh>
            </group>
          </group>
        ))}

      {/* 2.5D Painterly Sanctuary & Arcane Trees (STONE Starter Arena only) */}
      {isStarter &&
        textures.treeDay &&
        textures.treeNight &&
        trees.map((tree, idx) => {
          const cards: ReadonlyArray<{ dx: number; dz: number; yawOffset: number; tint: string }> = [
            { dx: 0, dz: 0, yawOffset: 0, tint: '#ffffff' },
            { dx: 0.05, dz: -0.14, yawOffset: 0.42, tint: '#dde2ef' },
          ];
          return (
            <group key={tree.id} position={[tree.x, tree.y, tree.z]}>
              <group
                ref={(el) => {
                  treeSwayRefs.current[idx] = el;
                }}
                rotation-y={tree.yaw}
                scale={[tree.scale * (tree.flip ? -1 : 1), tree.scale, tree.scale]}
              >
                <group
                  ref={(el) => {
                    treeDayGroupRefs.current[idx] = el;
                  }}
                >
                  {cards.map((card, cIdx) => (
                    <mesh
                      key={`${tree.id}-day-${cIdx}`}
                      geometry={domedGeo}
                      position={[card.dx, 0, card.dz]}
                      rotation={[-0.56, card.yawOffset, 0]}
                    >
                      <meshStandardMaterial
                        ref={(el) => {
                          if (!treeDayMatRefs.current[idx]) treeDayMatRefs.current[idx] = [];
                          treeDayMatRefs.current[idx][cIdx] = el;
                        }}
                        map={textures.treeDay!}
                        emissiveMap={textures.treeDay!}
                        emissive="#d6b86b"
                        emissiveIntensity={0.14}
                        color={card.tint}
                        roughness={0.88}
                        transparent
                        alphaTest={0.14}
                        side={THREE.DoubleSide}
                      />
                    </mesh>
                  ))}
                </group>

                <group
                  ref={(el) => {
                    treeNightGroupRefs.current[idx] = el;
                  }}
                >
                  {cards.map((card, cIdx) => (
                    <mesh
                      key={`${tree.id}-night-${cIdx}`}
                      geometry={domedGeo}
                      position={[card.dx, 0, card.dz - 0.01]}
                      rotation={[-0.56, card.yawOffset, 0]}
                    >
                      <meshStandardMaterial
                        ref={(el) => {
                          if (!treeNightMatRefs.current[idx]) treeNightMatRefs.current[idx] = [];
                          treeNightMatRefs.current[idx][cIdx] = el;
                        }}
                        map={textures.treeNight!}
                        emissiveMap={textures.treeNight!}
                        emissive="#a855f7"
                        emissiveIntensity={0.44}
                        color={card.tint}
                        roughness={0.88}
                        transparent
                        alphaTest={0.14}
                        side={THREE.DoubleSide}
                      />
                    </mesh>
                  ))}
                </group>
              </group>
            </group>
          );
        })}

      {/* Drifting 3-Depth Cloud Layers (Layer 1 Horizon Wisps + Layer 3 Rim-Veiling Banks) */}
      {wisps.map((wisp, idx) => (
        <group
          key={wisp.id}
          ref={(el) => {
            wispGroupRefs.current[idx] = el;
          }}
          position={[wisp.x, wisp.y, wisp.z]}
        >
          <mesh rotation={[wisp.layer === 'horizon' ? -0.68 : -0.85, 0, 0]}>
            <planeGeometry args={[wisp.width, wisp.height]} />
            <meshBasicMaterial
              ref={(el) => {
                wispMatRefs.current[idx] = el;
              }}
              map={cloudWispTex}
              color="#fff7e8"
              transparent
              opacity={wisp.layer === 'horizon' ? 0.44 : 0.68}
              depthWrite={false}
            />
          </mesh>
        </group>
      ))}

      {/* Outer-Perimeter Drifting Particles (Day golden blossom motes <-> Night violet/cyan fireflies) */}
      {outerParticles && (
        <points
          geometry={outerParticles.geometry}
          material={outerParticles.material}
          frustumCulled={false}
        />
      )}
    </group>
  );
}
