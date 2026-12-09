import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

export type ArenaBiome =
  | 'STONE'
  | 'OCEAN'
  | 'VOLCANO'
  | 'FOREST'
  | 'CITADEL'
  | 'SANCTUARY'
  | 'NECROPOLIS'
  | 'CHRONOS';

export type ArenaTimeOfDay = 'DAY' | 'NIGHT';
export type ArenaFxQuality = 'high' | 'medium' | 'low';

export interface EffectiveBiomes {
  topBiome: ArenaBiome;
  bottomBiome: ArenaBiome;
  hasRift: boolean;
}

/**
 * Resolves the effective top (z < 0, AI) and bottom (z > 0, Player) biomes.
 * - If both sides are STONE: both halves are STONE.
 * - If only one side has a non-STONE biome: that single active Field controls the full arena.
 * - If both sides have different non-STONE biomes: split-biome with an Arcane Rift along z = 0.
 */
export function resolveEffectiveBiomes(
  playerBiome: ArenaBiome,
  aiBiome: ArenaBiome,
): EffectiveBiomes {
  if (playerBiome === 'STONE' && aiBiome === 'STONE') {
    return { topBiome: 'STONE', bottomBiome: 'STONE', hasRift: false };
  }
  if (playerBiome !== 'STONE' && aiBiome === 'STONE') {
    return { topBiome: playerBiome, bottomBiome: playerBiome, hasRift: false };
  }
  if (aiBiome !== 'STONE' && playerBiome === 'STONE') {
    return { topBiome: aiBiome, bottomBiome: aiBiome, hasRift: false };
  }
  return {
    topBiome: aiBiome,
    bottomBiome: playerBiome,
    hasRift: aiBiome !== playerBiome,
  };
}

export interface BiomePalette {
  surfaceDay: string;
  surfaceNight: string;
  surroundDay: string;
  surroundNight: string;
  trimDay: string;
  trimNight: string;
  runeDay: string;
  runeNight: string;
  roughness: number;
  metalness: number;
}

export const BIOME_PALETTES: Record<ArenaBiome, BiomePalette> = {
  STONE: {
    surfaceDay: '#4c4036',
    surfaceNight: '#1d2438',
    surroundDay: '#2a201a',
    surroundNight: '#0c1122',
    trimDay: '#c79b47',
    trimNight: '#64748b',
    runeDay: '#f59e0b',
    runeNight: '#38bdf8',
    roughness: 0.78,
    metalness: 0.12,
  },
  OCEAN: {
    surfaceDay: '#3b4a59',
    surfaceNight: '#182438',
    surroundDay: '#074e6c',
    surroundNight: '#041d33',
    trimDay: '#5eead4',
    trimNight: '#38bdf8',
    runeDay: '#2dd4bf',
    runeNight: '#38bdf8',
    roughness: 0.65,
    metalness: 0.22,
  },
  VOLCANO: {
    surfaceDay: '#281d1d',
    surfaceNight: '#181014',
    surroundDay: '#1a0c0a',
    surroundNight: '#120709',
    trimDay: '#ea580c',
    trimNight: '#f97316',
    runeDay: '#fb923c',
    runeNight: '#ef4444',
    roughness: 0.85,
    metalness: 0.18,
  },
  FOREST: {
    surfaceDay: '#2b4530',
    surfaceNight: '#132726',
    surroundDay: '#1a2e1c',
    surroundNight: '#091716',
    trimDay: '#84cc16',
    trimNight: '#34d399',
    runeDay: '#a3e635',
    runeNight: '#2dd4bf',
    roughness: 0.84,
    metalness: 0.08,
  },
  CITADEL: {
    surfaceDay: '#9c7e54',
    surfaceNight: '#333146',
    surroundDay: '#685031',
    surroundNight: '#1c1b2b',
    trimDay: '#fbbf24',
    trimNight: '#94a3b8',
    runeDay: '#fde047',
    runeNight: '#93c5fd',
    roughness: 0.62,
    metalness: 0.25,
  },
  SANCTUARY: {
    surfaceDay: '#dcd8e6',
    surfaceNight: '#2d3252',
    surroundDay: '#a8a2bc',
    surroundNight: '#161a32',
    trimDay: '#facc15',
    trimNight: '#c4b5fd',
    runeDay: '#fef08a',
    runeNight: '#e0e7ff',
    roughness: 0.42,
    metalness: 0.3,
  },
  NECROPOLIS: {
    surfaceDay: '#2b2434',
    surfaceNight: '#151021',
    surroundDay: '#181220',
    surroundNight: '#090611',
    trimDay: '#9333ea',
    trimNight: '#a855f7',
    runeDay: '#c084fc',
    runeNight: '#34d399',
    roughness: 0.82,
    metalness: 0.2,
  },
  CHRONOS: {
    surfaceDay: '#2e384d',
    surfaceNight: '#11182c',
    surroundDay: '#1c2333',
    surroundNight: '#080c1a',
    trimDay: '#d97706',
    trimNight: '#60a5fa',
    runeDay: '#fbbf24',
    runeNight: '#38bdf8',
    roughness: 0.48,
    metalness: 0.55,
  },
};

// Generates a crisp procedural stone/tile texture with mortar seams & surface grain
function createTileCanvasTexture(biome: ArenaBiome): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#c8c8c8';
    ctx.fillRect(0, 0, size, size);

    // Subtle noise grain
    for (let i = 0; i < 4200; i++) {
      const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
      const y = (Math.sin(i * 78.233) * 43758.5453) % 1;
      const px = Math.abs(x) * size;
      const py = Math.abs(y) * size;
      const shade = i % 2 === 0 ? 235 : 155;
      ctx.fillStyle = `rgba(${shade},${shade},${shade},0.14)`;
      ctx.fillRect(px, py, 2 + (i % 3), 2 + (i % 3));
    }

    // Tile grid seams
    ctx.strokeStyle = 'rgba(40,40,40,0.55)';
    ctx.lineWidth = biome === 'SANCTUARY' ? 2 : 3.5;
    const step = biome === 'CITADEL' || biome === 'SANCTUARY' ? 128 : 85.33;
    for (let x = 0; x <= size; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, size);
      ctx.stroke();
    }
    for (let y = 0; y <= size; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
    }

    // Biome-specific decorative inlays
    if (biome === 'CHRONOS') {
      ctx.strokeStyle = 'rgba(255,235,190,0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, 160, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, 95, 0, Math.PI * 2);
      ctx.stroke();
    } else if (biome === 'SANCTUARY') {
      // Marble veins
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 1.6;
      for (let v = 0; v < 7; v++) {
        ctx.beginPath();
        ctx.moveTo(0, v * 76);
        ctx.bezierCurveTo(170, v * 76 + 30, 340, v * 76 - 35, size, v * 76 + 10);
        ctx.stroke();
      }
    } else if (biome === 'FOREST') {
      // Soft mossy patches
      for (let m = 0; m < 18; m++) {
        const mx = Math.abs((Math.sin(m * 91.7) * 43758.5) % 1) * size;
        const my = Math.abs((Math.sin(m * 37.3) * 43758.5) % 1) * size;
        const grad = ctx.createRadialGradient(mx, my, 2, mx, my, 36);
        grad.addColorStop(0, 'rgba(90,150,80,0.28)');
        grad.addColorStop(1, 'rgba(90,150,80,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(mx - 36, my - 36, 72, 72);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1.5);
  tex.needsUpdate = true;
  return tex;
}

// Custom GLSL Ocean Water Shader
const OCEAN_VERTEX_SHADER = `
  uniform float uTime;
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying float vWaveHeight;

  void main() {
    vUv = uv;
    vec3 pos = position;
    vec4 worldBase = modelMatrix * vec4(pos, 1.0);
    float w1 = sin(worldBase.x * 0.72 + uTime * 1.45) * cos(worldBase.z * 0.65 + uTime * 1.1);
    float w2 = sin((worldBase.x + worldBase.z) * 1.25 - uTime * 1.9) * 0.45;
    float w3 = cos(worldBase.x * 2.1 - worldBase.z * 1.7 + uTime * 2.4) * 0.22;
    float wave = (w1 + w2 + w3) * 0.085;
    pos.z += wave; // PlaneGeometry is rotated -PI/2 on X, so local Z is world Y
    vWaveHeight = wave;
    vec4 wp = modelMatrix * vec4(pos, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const OCEAN_FRAGMENT_SHADER = `
  uniform float uTime;
  uniform float uDayFactor;
  uniform float uZSign;
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying float vWaveHeight;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  void main() {
    vec2 p = vWorldPos.xz;
    // Rippling water normal approximation
    float nx = cos(p.x * 1.6 + uTime * 1.7) * 0.16 + sin(p.y * 2.3 - uTime * 1.4) * 0.1;
    float nz = sin(p.y * 1.8 + uTime * 1.5) * 0.16 + cos(p.x * 2.1 + uTime * 1.9) * 0.1;
    vec3 N = normalize(vec3(nx, 1.0, nz));
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(vec3(9.0, 12.0, 4.0));

    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), mix(42.0, 68.0, uDayFactor));

    // Caustic shimmer
    float c1 = noise(p * 1.35 + vec2(uTime * 0.25, -uTime * 0.2));
    float c2 = noise(p * 2.4 - vec2(uTime * 0.3, uTime * 0.18));
    float caustic = smoothstep(0.55, 0.92, c1 * 0.55 + c2 * 0.45);

    vec3 dayDeep = vec3(0.02, 0.23, 0.38);
    vec3 dayShallow = vec3(0.05, 0.58, 0.62);
    vec3 nightDeep = vec3(0.02, 0.06, 0.18);
    vec3 nightShallow = vec3(0.06, 0.24, 0.42);

    vec3 baseWater = mix(
      mix(nightDeep, nightShallow, clamp(vWaveHeight * 5.0 + 0.5, 0.0, 1.0)),
      mix(dayDeep, dayShallow, clamp(vWaveHeight * 5.0 + 0.5, 0.0, 1.0)),
      uDayFactor
    );

    // Foamy rings lapping around perimeter islands and floating platform shadow
    float dIsland1 = length(p - vec2(-7.3, 2.4 * uZSign));
    float dIsland2 = length(p - vec2(7.3, 2.4 * uZSign));
    float dIsland3 = length(p - vec2(-7.8, 4.2 * uZSign));
    float dIsland4 = length(p - vec2(7.8, 4.2 * uZSign));
    float islandDist = min(min(dIsland1, dIsland2), min(dIsland3, dIsland4));
    float islandFoam = smoothstep(0.18, 0.0, abs(islandDist - 1.55 - sin(uTime * 2.0 + islandDist) * 0.12));

    // Foam around floating platform footprint
    vec2 platBox = abs(p - vec2(0.0, 2.05 * uZSign)) - vec2(5.35, 1.65);
    float platDist = length(max(platBox, 0.0)) + min(max(platBox.x, platBox.y), 0.0);
    float platFoam = smoothstep(0.32, 0.02, abs(platDist - 0.18 - sin(uTime * 1.8) * 0.06)) * 0.65;

    vec3 specColor = mix(vec3(0.45, 0.85, 1.0), vec3(1.0, 0.88, 0.62), uDayFactor);
    vec3 foamColor = mix(vec3(0.45, 0.78, 0.95), vec3(0.88, 0.97, 1.0), uDayFactor);

    vec3 col = baseWater;
    col += caustic * mix(vec3(0.04, 0.16, 0.28), vec3(0.08, 0.28, 0.30), uDayFactor);
    col = mix(col, specColor, fresnel * 0.28);
    col += specColor * spec * mix(0.65, 1.05, uDayFactor);
    col = mix(col, foamColor, clamp((islandFoam + platFoam) * 0.72, 0.0, 0.85));

    // Distance fade at outer edge
    float edgeFade = smoothstep(14.5, 9.5, length(p * vec2(0.65, 1.0)));
    col *= mix(0.45, 1.0, edgeFade);

    gl_FragColor = vec4(col, 1.0);
  }
`;

// Custom GLSL Magma Shader (VOLCANO)
const MAGMA_VERTEX_SHADER = `
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const MAGMA_FRAGMENT_SHADER = `
  uniform float uTime;
  uniform float uDayFactor;
  varying vec3 vWorldPos;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p *= 2.05;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 p = vWorldPos.xz * 0.55;
    float flow = fbm(p + vec2(uTime * 0.08, -uTime * 0.06));
    float cracks = abs(fbm(p * 1.9 + vec2(flow * 1.4)) - 0.5);
    float vein = smoothstep(0.11, 0.015, cracks);
    float emberPulse = 0.8 + 0.2 * sin(uTime * 2.4 + flow * 6.0);

    vec3 obsidian = mix(vec3(0.06, 0.04, 0.06), vec3(0.13, 0.09, 0.09), uDayFactor);
    vec3 magmaCore = vec3(1.0, 0.72, 0.16);
    vec3 magmaEdge = vec3(0.92, 0.22, 0.04);
    vec3 lava = mix(magmaEdge, magmaCore, smoothstep(0.04, 0.0, cracks)) * emberPulse;

    vec3 col = mix(obsidian, lava * 1.35, vein);
    // Subtle outer vignette
    float vig = smoothstep(14.0, 7.5, length(vWorldPos.xz * vec2(0.65, 1.0)));
    col *= mix(0.45, 1.0, vig);

    gl_FragColor = vec4(col, 1.0);
  }
`;

// Arcane Rift Seam along z = 0 when two distinct non-STONE biomes clash
const RIFT_VERTEX_SHADER = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const RIFT_FRAGMENT_SHADER = `
  uniform float uTime;
  uniform vec3 uTopColor;
  uniform vec3 uBottomColor;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  void main() {
    float wave = (noise(vec2(vUv.x * 16.0 - uTime * 1.4, uTime * 0.7)) - 0.5) * 0.22;
    float dist = abs((vUv.y - 0.5) + wave);
    float core = smoothstep(0.14, 0.0, dist);
    float aura = smoothstep(0.48, 0.0, dist);
    float edgeFade = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);

    vec3 sideTint = mix(uBottomColor, uTopColor, smoothstep(0.35, 0.65, vUv.y));
    vec3 col = mix(sideTint, vec3(0.95, 0.98, 1.0), core * 0.85);
    float alpha = (aura * 0.65 + core * 0.95) * edgeFade;
    gl_FragColor = vec4(col, alpha);
  }
`;

interface BiomeHalfProps {
  side: 'top' | 'bottom';
  biome: ArenaBiome;
  dayFactorRef: React.MutableRefObject<number>;
  fxQuality: ArenaFxQuality;
}

const BiomeHalfTerrain: React.FC<BiomeHalfProps> = ({
  side,
  biome,
  dayFactorRef,
  fxQuality,
}) => {
  const zSign = side === 'top' ? -1 : 1;
  const palette = BIOME_PALETTES[biome];

  const surroundMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const slabMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const trimMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const trimLeftMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const trimRightMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const runeMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const platformGroupRef = useRef<THREE.Group>(null);

  const dayColors = useMemo(
    () => ({
      surfaceDay: new THREE.Color(palette.surfaceDay),
      surfaceNight: new THREE.Color(palette.surfaceNight),
      surroundDay: new THREE.Color(palette.surroundDay),
      surroundNight: new THREE.Color(palette.surroundNight),
      trimDay: new THREE.Color(palette.trimDay),
      trimNight: new THREE.Color(palette.trimNight),
      runeDay: new THREE.Color(palette.runeDay),
      runeNight: new THREE.Color(palette.runeNight),
    }),
    [palette],
  );

  const tileTexture = useMemo(() => createTileCanvasTexture(biome), [biome]);

  useEffect(() => {
    return () => {
      tileTexture.dispose();
    };
  }, [tileTexture]);

  const oceanShaderMat = useMemo(() => {
    if (biome !== 'OCEAN') return null;
    return new THREE.ShaderMaterial({
      vertexShader: OCEAN_VERTEX_SHADER,
      fragmentShader: OCEAN_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uDayFactor: { value: dayFactorRef.current },
        uZSign: { value: zSign },
      },
    });
  }, [biome, zSign, dayFactorRef]);

  const magmaShaderMat = useMemo(() => {
    if (biome !== 'VOLCANO') return null;
    return new THREE.ShaderMaterial({
      vertexShader: MAGMA_VERTEX_SHADER,
      fragmentShader: MAGMA_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uDayFactor: { value: dayFactorRef.current },
      },
    });
  }, [biome, dayFactorRef]);

  useEffect(() => {
    return () => {
      oceanShaderMat?.dispose();
    };
  }, [oceanShaderMat]);

  useEffect(() => {
    return () => {
      magmaShaderMat?.dispose();
    };
  }, [magmaShaderMat]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const df = dayFactorRef.current;

    if (oceanShaderMat) {
      oceanShaderMat.uniforms.uTime.value = t;
      oceanShaderMat.uniforms.uDayFactor.value = df;
    }
    if (magmaShaderMat) {
      magmaShaderMat.uniforms.uTime.value = t;
      magmaShaderMat.uniforms.uDayFactor.value = df;
    }
    if (surroundMatRef.current) {
      surroundMatRef.current.color.lerpColors(dayColors.surroundNight, dayColors.surroundDay, df);
    }
    if (slabMatRef.current) {
      slabMatRef.current.color.lerpColors(dayColors.surfaceNight, dayColors.surfaceDay, df);
    }
    const trimEmissiveIntensity = biome === 'STONE' ? 0.08 : 0.25;
    if (trimMatRef.current) {
      trimMatRef.current.color.lerpColors(dayColors.trimNight, dayColors.trimDay, df);
      trimMatRef.current.emissive.lerpColors(dayColors.runeNight, dayColors.runeDay, df);
      trimMatRef.current.emissiveIntensity = trimEmissiveIntensity;
    }
    if (trimLeftMatRef.current) {
      trimLeftMatRef.current.color.lerpColors(dayColors.trimNight, dayColors.trimDay, df);
      trimLeftMatRef.current.emissive.lerpColors(dayColors.runeNight, dayColors.runeDay, df);
      trimLeftMatRef.current.emissiveIntensity = trimEmissiveIntensity;
    }
    if (trimRightMatRef.current) {
      trimRightMatRef.current.color.lerpColors(dayColors.trimNight, dayColors.trimDay, df);
      trimRightMatRef.current.emissive.lerpColors(dayColors.runeNight, dayColors.runeDay, df);
      trimRightMatRef.current.emissiveIntensity = trimEmissiveIntensity;
    }
    if (runeMatRef.current) {
      runeMatRef.current.color.lerpColors(dayColors.runeNight, dayColors.runeDay, df);
    }
    if (platformGroupRef.current && biome === 'OCEAN') {
      platformGroupRef.current.position.y = Math.sin(t * 1.15 + (side === 'top' ? 0 : 1.6)) * 0.055;
    }
  });

  const waterSegments = fxQuality === 'high' ? 64 : 36;
  const isOcean = biome === 'OCEAN';
  const isVolcano = biome === 'VOLCANO';

  return (
    <group>
      {/* Outer half surround plane (z from 0 to 13 * zSign) */}
      {isOcean && oceanShaderMat ? (
        <mesh
          key={`surround-ocean-${side}`}
          position={[0, -0.24, 6.5 * zSign]}
          rotation={[-Math.PI / 2, 0, 0]}
          material={oceanShaderMat}
          receiveShadow={fxQuality === 'high'}
        >
          <planeGeometry args={[32, 13, waterSegments, Math.round(waterSegments / 2)]} />
        </mesh>
      ) : isVolcano && magmaShaderMat ? (
        <mesh
          key={`surround-volcano-${side}`}
          position={[0, -0.2, 6.5 * zSign]}
          rotation={[-Math.PI / 2, 0, 0]}
          material={magmaShaderMat}
          receiveShadow={fxQuality === 'high'}
        >
          <planeGeometry args={[32, 13, 1, 1]} />
        </mesh>
      ) : (
        <mesh
          key={`surround-std-${side}-${biome}`}
          position={[0, -0.22, 6.5 * zSign]}
          rotation={[-Math.PI / 2, 0, 0]}
          receiveShadow={fxQuality === 'high'}
        >
          <planeGeometry args={[32, 13]} />
          <meshStandardMaterial
            ref={surroundMatRef}
            color={palette.surroundDay}
            roughness={0.92}
            metalness={0.05}
          />
        </mesh>
      )}

      {/* Play slab / floating platform for this half */}
      <group key={`platform-${side}-${biome}`} ref={platformGroupRef}>
        {isOcean ? (
          // Floating rune-carved stone play platform hovering over the ocean
          <group position={[0, -0.04, 2.05 * zSign]}>
            <mesh castShadow={fxQuality === 'high'} receiveShadow={fxQuality === 'high'}>
              <boxGeometry args={[10.7, 0.24, 3.3]} />
              <meshStandardMaterial
                ref={slabMatRef}
                map={tileTexture}
                color={palette.surfaceDay}
                roughness={palette.roughness}
                metalness={palette.metalness}
              />
            </mesh>
            {/* Glowing arcane levitation rim underneath */}
            <mesh position={[0, -0.14, 0]}>
              <boxGeometry args={[10.2, 0.05, 2.95]} />
              <meshBasicMaterial ref={runeMatRef} color={palette.runeDay} transparent opacity={0.55} />
            </mesh>
            {/* Outer beveled stone/gold edge */}
            <mesh position={[0, 0.08, 1.65 * zSign]}>
              <boxGeometry args={[10.9, 0.14, 0.14]} />
              <meshStandardMaterial
                ref={trimMatRef}
                color={palette.trimDay}
                roughness={0.35}
                metalness={0.65}
              />
            </mesh>
          </group>
        ) : (
          // Grounded engraved tabletop slab
          <group position={[0, -0.09, 2.02 * zSign]}>
            <mesh castShadow={fxQuality === 'high'} receiveShadow={fxQuality === 'high'}>
              <boxGeometry args={[11.4, 0.22, 4.04]} />
              <meshStandardMaterial
                ref={slabMatRef}
                map={tileTexture}
                color={palette.surfaceDay}
                roughness={palette.roughness}
                metalness={palette.metalness}
              />
            </mesh>
            {/* Metallic outer border rail */}
            <mesh position={[0, 0.11, 2.0 * zSign]}>
              <boxGeometry args={[11.64, 0.14, 0.16]} />
              <meshStandardMaterial
                ref={trimMatRef}
                color={palette.trimDay}
                roughness={0.35}
                metalness={0.72}
              />
            </mesh>
            {/* Side borders */}
            <mesh position={[-5.74, 0.11, 0]}>
              <boxGeometry args={[0.16, 0.14, 4.08]} />
              <meshStandardMaterial
                ref={trimLeftMatRef}
                color={palette.trimDay}
                roughness={0.38}
                metalness={0.72}
              />
            </mesh>
            <mesh position={[5.74, 0.11, 0]}>
              <boxGeometry args={[0.16, 0.14, 4.08]} />
              <meshStandardMaterial
                ref={trimRightMatRef}
                color={palette.trimDay}
                roughness={0.38}
                metalness={0.72}
              />
            </mesh>
            {/* Subtle glowing lane rune accent strip */}
            <mesh position={[0, 0.125, 1.82 * zSign]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[10.8, 0.045]} />
              <meshBasicMaterial
                ref={runeMatRef}
                color={palette.runeDay}
                transparent
                opacity={0.45}
              />
            </mesh>
          </group>
        )}
      </group>
    </group>
  );
};

// Procedural texture for the rotating central 3D Arcane Magic Circle
function createArcaneCircleTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;
    ctx.clearRect(0, 0, size, size);

    ctx.strokeStyle = '#ffffff';
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 10;

    // Outer & inner concentric rings
    [232, 212, 168, 152, 88].forEach((r, idx) => {
      ctx.lineWidth = idx % 2 === 0 ? 4 : 2;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    });

    // 12 radial ticks / rune glyphs
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 168, cy + Math.sin(a) * 168);
      ctx.lineTo(cx + Math.cos(a) * 212, cy + Math.sin(a) * 212);
      ctx.stroke();

      // Tiny diamond node
      const rMid = 190;
      const nx = cx + Math.cos(a + Math.PI / 12) * rMid;
      const ny = cy + Math.sin(a + Math.PI / 12) * rMid;
      ctx.beginPath();
      ctx.arc(nx, ny, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    }

    // Two interlocking arcane squares (8-point star)
    ctx.lineWidth = 3;
    for (let s = 0; s < 2; s++) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((s * Math.PI) / 4);
      ctx.strokeRect(-106, -106, 212, 212);
      ctx.restore();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

interface FieldBiomeTerrain3DProps {
  dayFactorRef: React.MutableRefObject<number>;
  playerBiome: ArenaBiome;
  aiBiome: ArenaBiome;
  fxQuality: ArenaFxQuality;
  turnsUntilShift: number;
}

export const FieldBiomeTerrain3D: React.FC<FieldBiomeTerrain3DProps> = ({
  dayFactorRef,
  playerBiome,
  aiBiome,
  fxQuality,
  turnsUntilShift,
}) => {
  const { topBiome, bottomBiome, hasRift } = useMemo(
    () => resolveEffectiveBiomes(playerBiome, aiBiome),
    [playerBiome, aiBiome],
  );

  const circleOuterRef = useRef<THREE.Mesh>(null);
  const circleInnerRef = useRef<THREE.Mesh>(null);
  const circleOuterMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const circleInnerMatRef = useRef<THREE.MeshBasicMaterial>(null);

  const arcaneTex = useMemo(() => createArcaneCircleTexture(), []);
  useEffect(() => {
    return () => {
      arcaneTex.dispose();
    };
  }, [arcaneTex]);

  const topPalette = BIOME_PALETTES[topBiome];
  const bottomPalette = BIOME_PALETTES[bottomBiome];

  const riftMat = useMemo(() => {
    if (!hasRift) return null;
    return new THREE.ShaderMaterial({
      vertexShader: RIFT_VERTEX_SHADER,
      fragmentShader: RIFT_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uTopColor: { value: new THREE.Color(topPalette.runeDay) },
        uBottomColor: { value: new THREE.Color(bottomPalette.runeDay) },
      },
    });
  }, [hasRift, topPalette.runeDay, bottomPalette.runeDay]);

  useEffect(() => {
    return () => {
      riftMat?.dispose();
    };
  }, [riftMat]);

  const circleColors = useMemo(
    () => ({
      day: new THREE.Color('#f59e0b').lerp(new THREE.Color(bottomPalette.runeDay), 0.35),
      night: new THREE.Color('#38bdf8').lerp(new THREE.Color(topPalette.runeNight), 0.35),
      topDay: new THREE.Color(topPalette.runeDay),
      topNight: new THREE.Color(topPalette.runeNight),
      botDay: new THREE.Color(bottomPalette.runeDay),
      botNight: new THREE.Color(bottomPalette.runeNight),
    }),
    [topPalette, bottomPalette],
  );

  useFrame(({ clock }, delta) => {
    const t = clock.getElapsedTime();
    const df = dayFactorRef.current;
    const isUrgent = turnsUntilShift <= 2;
    const speedMul = isUrgent ? 1.85 : 1.0;

    if (circleOuterRef.current) {
      circleOuterRef.current.rotation.z += delta * 0.14 * speedMul;
    }
    if (circleInnerRef.current) {
      circleInnerRef.current.rotation.z -= delta * 0.24 * speedMul;
      const pulse = isUrgent ? 1 + Math.sin(t * 4.5) * 0.045 : 1 + Math.sin(t * 1.6) * 0.015;
      circleInnerRef.current.scale.set(pulse, pulse, 1);
    }
    if (circleOuterMatRef.current) {
      circleOuterMatRef.current.color.lerpColors(circleColors.night, circleColors.day, df);
      circleOuterMatRef.current.opacity =
        (isUrgent ? 0.56 + Math.sin(t * 4.2) * 0.14 : 0.44) * (df * 0.15 + 0.85);
    }
    if (circleInnerMatRef.current) {
      circleInnerMatRef.current.color.lerpColors(circleColors.night, circleColors.day, df);
      circleInnerMatRef.current.opacity = isUrgent ? 0.5 + Math.sin(t * 5.0) * 0.18 : 0.34;
    }
    if (riftMat) {
      riftMat.uniforms.uTime.value = t;
      riftMat.uniforms.uTopColor.value.lerpColors(circleColors.topNight, circleColors.topDay, df);
      riftMat.uniforms.uBottomColor.value.lerpColors(
        circleColors.botNight,
        circleColors.botDay,
        df,
      );
    }
  });

  return (
    <group>
      {/* Top Half (AI side, z < 0) */}
      <BiomeHalfTerrain
        side="top"
        biome={topBiome}
        dayFactorRef={dayFactorRef}
        fxQuality={fxQuality}
      />

      {/* Bottom Half (Player side, z > 0) */}
      <BiomeHalfTerrain
        side="bottom"
        biome={bottomBiome}
        dayFactorRef={dayFactorRef}
        fxQuality={fxQuality}
      />

      {/* Rotating Central 3D Arcane Magic Circle */}
      <mesh
        ref={circleOuterRef}
        position={[0, 0.032, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <planeGeometry args={[3.9, 3.9]} />
        <meshBasicMaterial
          ref={circleOuterMatRef}
          map={arcaneTex}
          transparent
          opacity={0.44}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
      <mesh
        ref={circleInnerRef}
        position={[0, 0.036, 0]}
        rotation={[-Math.PI / 2, 0, Math.PI / 6]}
      >
        <ringGeometry args={[0.72, 0.84, 32]} />
        <meshBasicMaterial
          ref={circleInnerMatRef}
          color="#f59e0b"
          transparent
          opacity={0.34}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>

      {/* Split-Biome Animated Arcane Rift Energy Seam along z = 0 */}
      {hasRift && riftMat && (
        <mesh position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]} material={riftMat}>
          <planeGeometry args={[24, 0.72]} />
        </mesh>
      )}
    </group>
  );
};
