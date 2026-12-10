import { addFieldFlowShaders, useFieldFlowShader, type FlowUniforms } from './fieldFlowMaterial';
import { createPainterlyTexture, PAINTERLY_ARENA_URLS } from './painterlyAssets';
import { StarterArenaInlay } from './StarterArenaDetails';
import type { ManaColor } from '@/engine/types';
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { arenaSurfaceMaterial } from './arenaSurfaceMaterial';
import { sculptDeck, sculptSurround } from './arenaWorldGeometry';
import { ArenaSculptedRim3D } from './ArenaSculptedRim3D';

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

export type FieldHalves = { top: boolean; bottom: boolean };

export function changedFieldHalves(
  oldPlayer: ArenaBiome, oldAi: ArenaBiome,
  nextPlayer: ArenaBiome, nextAi: ArenaBiome,
): FieldHalves {
  const before = resolveEffectiveBiomes(oldPlayer, oldAi);
  const after = resolveEffectiveBiomes(nextPlayer, nextAi);
  return { top: before.topBiome !== after.topBiome, bottom: before.bottomBiome !== after.bottomBiome };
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
    surfaceDay: '#f7f1e7',
    surfaceNight: '#dce4f8',
    surroundDay: '#c9b79e',
    surroundNight: '#7f93c2',
    trimDay: '#d6b06b',
    trimNight: '#7b8db8',
    runeDay: '#f59e0b',
    runeNight: '#60a5fa',
    roughness: 0.80,
    metalness: 0.10,
  },
  OCEAN: {
    surfaceDay: '#eaf4f6',
    surfaceNight: '#cadff2',
    surroundDay: '#074e6c',
    surroundNight: '#041d33',
    trimDay: '#5eead4',
    trimNight: '#38bdf8',
    runeDay: '#2dd4bf',
    runeNight: '#38bdf8',
    roughness: 0.76,
    metalness: 0.12,
  },
  VOLCANO: {
    surfaceDay: '#f5e4d6',
    surfaceNight: '#d4c6dc',
    surroundDay: '#1a0c0a',
    surroundNight: '#120709',
    trimDay: '#ea580c',
    trimNight: '#f97316',
    runeDay: '#fb923c',
    runeNight: '#ef4444',
    roughness: 0.82,
    metalness: 0.12,
  },
  FOREST: {
    surfaceDay: '#eef4e6',
    surfaceNight: '#cbe2db',
    surroundDay: '#5c7a49',
    surroundNight: '#1f453c',
    trimDay: '#84cc16',
    trimNight: '#34d399',
    runeDay: '#a3e635',
    runeNight: '#2dd4bf',
    roughness: 0.82,
    metalness: 0.08,
  },
  CITADEL: {
    surfaceDay: '#faf0dc',
    surfaceNight: '#d6d4e8',
    surroundDay: '#c9a468',
    surroundNight: '#4c4866',
    trimDay: '#fbbf24',
    trimNight: '#94a3b8',
    runeDay: '#fde047',
    runeNight: '#93c5fd',
    roughness: 0.76,
    metalness: 0.14,
  },
  SANCTUARY: {
    surfaceDay: '#fbf7ff',
    surfaceNight: '#dce3fa',
    surroundDay: '#e4dcef',
    surroundNight: '#54628c',
    trimDay: '#facc15',
    trimNight: '#c4b5fd',
    runeDay: '#fef08a',
    runeNight: '#e0e7ff',
    roughness: 0.72,
    metalness: 0.14,
  },
  NECROPOLIS: {
    surfaceDay: '#e3daf0',
    surfaceNight: '#c3c4e6',
    surroundDay: '#524269',
    surroundNight: '#22193b',
    trimDay: '#9333ea',
    trimNight: '#a855f7',
    runeDay: '#c084fc',
    runeNight: '#34d399',
    roughness: 0.82,
    metalness: 0.12,
  },
  CHRONOS: {
    surfaceDay: '#e6eef5',
    surfaceNight: '#c7d9f2',
    surroundDay: '#667c96',
    surroundNight: '#253759',
    trimDay: '#d97706',
    trimNight: '#60a5fa',
    runeDay: '#fbbf24',
    runeNight: '#38bdf8',
    roughness: 0.74,
    metalness: 0.18,
  },
};

const BIOME_VOID_COLORS: Record<ArenaBiome, { day: string; night: string }> = {
  STONE:      { day: '#211711', night: '#0a1126' },
  VOLCANO:    { day: '#180907', night: '#120608' },
  OCEAN:      { day: '#052738', night: '#031224' },
  FOREST:     { day: '#121f13', night: '#071714' },
  CITADEL:    { day: '#241a10', night: '#0d1024' },
  SANCTUARY:  { day: '#262133', night: '#0d132b' },
  NECROPOLIS: { day: '#171024', night: '#090617' },
  CHRONOS:    { day: '#121926', night: '#070d1f' },
};

const BIOME_SURROUND_WASH: Record<
  Exclude<ArenaBiome, 'OCEAN' | 'VOLCANO'>,
  { day: readonly [number, number, number]; night: readonly [number, number, number] }
> = {
  STONE:      { day: [0.26, 0.17, 0.07], night: [0.06, 0.11, 0.26] },
  FOREST:     { day: [0.16, 0.24, 0.08], night: [0.04, 0.18, 0.14] },
  CITADEL:    { day: [0.30, 0.20, 0.06], night: [0.08, 0.12, 0.28] },
  SANCTUARY:  { day: [0.28, 0.24, 0.16], night: [0.12, 0.14, 0.30] },
  NECROPOLIS: { day: [0.18, 0.09, 0.24], night: [0.10, 0.06, 0.22] },
  CHRONOS:    { day: [0.16, 0.20, 0.26], night: [0.06, 0.16, 0.30] },
};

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

    // Foam around unified 11.4 x 4.04 stone platform footprint
    vec2 platBox = abs(p - vec2(0.0, 2.02 * uZSign)) - vec2(5.78, 2.04);
    float platDist = length(max(platBox, 0.0)) + min(max(platBox.x, platBox.y), 0.0);
    float platFoam = smoothstep(0.32, 0.02, abs(platDist - 0.16 - sin(uTime * 1.8) * 0.05)) * 0.65;

    vec3 specColor = mix(vec3(0.45, 0.85, 1.0), vec3(1.0, 0.88, 0.62), uDayFactor);
    vec3 foamColor = mix(vec3(0.45, 0.78, 0.95), vec3(0.88, 0.97, 1.0), uDayFactor);

    vec3 col = baseWater;
    col += caustic * mix(vec3(0.04, 0.16, 0.28), vec3(0.08, 0.28, 0.30), uDayFactor);
    col = mix(col, specColor, fresnel * 0.28);
    col += specColor * spec * mix(0.65, 1.05, uDayFactor);
    col = mix(col, foamColor, clamp(platFoam * 0.72, 0.0, 0.85));

    // Distance fade at outer edge
    float edgeFade = smoothstep(14.5, 9.5, length(p * vec2(0.65, 1.0)));
    col *= mix(0.45, 1.0, edgeFade);

    gl_FragColor = vec4(col, 1.0);
  }
`;

// Custom GLSL Magma Shader (VOLCANO)
const MAGMA_VERTEX_SHADER = `
  uniform float uTime;
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    float rim = smoothstep(4.8, 6.4, abs(wp.x)) + smoothstep(3.6, 5.6, abs(wp.z));
    wp.y += rim * (0.045*sin(wp.x*3.2 + wp.z*2.6 + uTime*.49)
      + 0.024*cos(wp.x*6.0 - wp.z*4.4 + uTime*.37));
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
    float vein = 1.0 - smoothstep(0.012, 0.079, cracks);
    float emberPulse = 0.8 + 0.2 * sin(uTime * 2.4 + flow * 6.0);

    vec3 obsidian = mix(vec3(0.06, 0.04, 0.06), vec3(0.13, 0.09, 0.09), uDayFactor);
    vec3 magmaCore = vec3(1.0, 0.72, 0.16);
    vec3 magmaEdge = vec3(0.92, 0.22, 0.04);
    vec3 lava = mix(magmaEdge, magmaCore, smoothstep(0.04, 0.0, cracks)) * emberPulse;

    vec3 col = mix(obsidian, lava * mix(0.65, 1.03, uDayFactor), vein);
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
  flow?: FlowUniforms;
  side: 'top' | 'bottom';
  biome: ArenaBiome;
  dayFactorRef: React.MutableRefObject<number>;
  fxQuality: ArenaFxQuality;
}

const BiomeHalfTerrain: React.FC<BiomeHalfProps> = ({
  side,
  flow,
  biome,
  dayFactorRef,
  fxQuality,
}) => {
  const zSign = side === 'top' ? -1 : 1;
  const palette = BIOME_PALETTES[biome];

  const surroundMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const slabMatRef = useRef<THREE.MeshStandardMaterial>(null);

  const dayColors = useMemo(
    () => ({
      surfaceDay: new THREE.Color(palette.surfaceDay),
      surfaceNight: new THREE.Color(palette.surfaceNight),
      surroundDay: new THREE.Color(palette.surroundDay),
      surroundNight: new THREE.Color(palette.surroundNight),
      topDay: new THREE.Color(palette.runeDay),
      topNight: new THREE.Color(palette.runeNight),
    }),
    [palette],
  );

  // Unified painterly STONE tabletop textures across ALL 8 biomes so the board stays readable and cohesive
  const stonePair = useMemo(
    () => ({
      day: createPainterlyTexture(PAINTERLY_ARENA_URLS.stoneDay, { anisotropy: 8 }),
      night: createPainterlyTexture(PAINTERLY_ARENA_URLS.stoneNight, { anisotropy: 8 }),
    }),
    [],
  );

  const isOcean = biome === 'OCEAN';
  const isVolcano = biome === 'VOLCANO';

  const stoneSurroundPair = useMemo(() => {
    if (isOcean || isVolcano) return null;
    const day = createPainterlyTexture(PAINTERLY_ARENA_URLS.stoneDay, { anisotropy: 4 });
    const night = createPainterlyTexture(PAINTERLY_ARENA_URLS.stoneNight, { anisotropy: 4 });
    day.wrapS = day.wrapT = THREE.MirroredRepeatWrapping;
    night.wrapS = night.wrapT = THREE.MirroredRepeatWrapping;
    return { day, night };
  }, [isOcean, isVolcano]);

  const deckGeometry = useMemo(() => sculptDeck(biome), [biome]);
  const groundGeometry = useMemo(() => sculptSurround(biome, zSign), [biome, zSign]);
  useEffect(() => () => { deckGeometry.dispose(); groundGeometry.dispose(); }, [deckGeometry, groundGeometry]);

  useEffect(() => {
    return () => {
      stonePair.day.dispose();
      stonePair.night.dispose();
      stoneSurroundPair?.day.dispose();
      stoneSurroundPair?.night.dispose();
    };
  }, [stonePair, stoneSurroundPair]);

  const stoneMixUniforms = useMemo(
    () => ({
      uNightStoneMap: { value: stonePair.night },
      uDayFactor: { value: dayFactorRef.current },
      uStoneHalfOffset: { value: side === 'top' ? 1.0 : 0.5 },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [stonePair, side],
  );

  const stoneSurroundUniforms = useMemo(() => {
    const voidSpec = BIOME_VOID_COLORS[biome];
    const washSpec =
      biome !== 'OCEAN' && biome !== 'VOLCANO'
        ? BIOME_SURROUND_WASH[biome]
        : BIOME_SURROUND_WASH.STONE;
    return {
      uSurroundNightMap: { value: stoneSurroundPair?.night ?? null },
      uSurroundDayFactor: { value: dayFactorRef.current },
      uVoidColor: { value: new THREE.Color(dayFactorRef.current >= 0.5 ? voidSpec.day : voidSpec.night) },
      uVoidDay: new THREE.Color(voidSpec.day),
      uVoidNight: new THREE.Color(voidSpec.night),
      uWashColor: {
        value: new THREE.Color().fromArray(dayFactorRef.current >= 0.5 ? washSpec.day : washSpec.night),
      },
      uWashDay: new THREE.Color().fromArray(washSpec.day),
      uWashNight: new THREE.Color().fromArray(washSpec.night),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stoneSurroundPair, biome]);

  const oceanShaderMat = useMemo(() => {
    if (biome !== 'OCEAN') return null;
    return new THREE.ShaderMaterial({
      ...(() => {
        if (!flow) return { vertexShader: OCEAN_VERTEX_SHADER, fragmentShader: OCEAN_FRAGMENT_SHADER };
        const built = addFieldFlowShaders(OCEAN_VERTEX_SHADER, OCEAN_FRAGMENT_SHADER);
        return { vertexShader: built.vertex, fragmentShader: built.fragment };
      })(),
      uniforms: {
        ...flow,
        uTime: { value: 0 },
        uDayFactor: { value: dayFactorRef.current },
        uZSign: { value: zSign },
      },
    });
  }, [biome, zSign, dayFactorRef, flow]);

  const magmaShaderMat = useMemo(() => {
    if (biome !== 'VOLCANO') return null;
    return new THREE.ShaderMaterial({
      ...(() => {
        if (!flow) return { vertexShader: MAGMA_VERTEX_SHADER, fragmentShader: MAGMA_FRAGMENT_SHADER };
        const built = addFieldFlowShaders(MAGMA_VERTEX_SHADER, MAGMA_FRAGMENT_SHADER);
        return { vertexShader: built.vertex, fragmentShader: built.fragment };
      })(),
      uniforms: {
        ...flow,
        uTime: { value: 0 },
        uDayFactor: { value: dayFactorRef.current },
      },
    });
  }, [biome, dayFactorRef, flow]);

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
    stoneMixUniforms.uDayFactor.value = df;
    if (!isOcean && !isVolcano) {
      stoneSurroundUniforms.uSurroundDayFactor.value = df;
      stoneSurroundUniforms.uVoidColor.value.lerpColors(
        stoneSurroundUniforms.uVoidNight,
        stoneSurroundUniforms.uVoidDay,
        df,
      );
      stoneSurroundUniforms.uWashColor.value.lerpColors(
        stoneSurroundUniforms.uWashNight,
        stoneSurroundUniforms.uWashDay,
        df,
      );
    }
  });

  const waterSegments = fxQuality === 'high' ? 64 : 36;

  return (
    <group>
      {/* Outer half surround plane (z from 0 to 13 * zSign) */}
      {isOcean && oceanShaderMat ? (
        <mesh
          name="field-flow-surface"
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
          name="field-flow-surface"
          key={`surround-volcano-${side}`}
          position={[0, -0.2, 6.5 * zSign]}
          rotation={[-Math.PI / 2, 0, 0]}
          material={magmaShaderMat}
          receiveShadow={fxQuality === 'high'}
        >
          <planeGeometry args={[32, 13, waterSegments, Math.round(waterSegments / 2)]} />
        </mesh>
      ) : (
        <mesh
          name="field-flow-surface"
          key={`surround-std-${side}-${biome}`}
          position={[0, -0.22, 6.5 * zSign]}
          geometry={groundGeometry}
          receiveShadow={fxQuality === 'high'}
        >
          <meshStandardMaterial
            ref={surroundMatRef}
            map={stoneSurroundPair?.day}
            bumpMap={stoneSurroundPair?.day}
            bumpScale={0.014}
            onBeforeCompile={shader => {
              arenaSurfaceMaterial(shader, biome);
              shader.uniforms.uSurroundNightMap = stoneSurroundUniforms.uSurroundNightMap;
              shader.uniforms.uSurroundDayFactor = stoneSurroundUniforms.uSurroundDayFactor;
              shader.uniforms.uVoidColor = stoneSurroundUniforms.uVoidColor;
              shader.uniforms.uWashColor = stoneSurroundUniforms.uWashColor;
              shader.vertexShader = shader.vertexShader
                .replace('#include <common>', '#include <common>\nvarying vec2 vSurroundWorldXZ;')
                .replace(
                  '#include <begin_vertex>',
                  '#include <begin_vertex>\nvSurroundWorldXZ = (modelMatrix * vec4(transformed, 1.0)).xz;',
                );
              shader.fragmentShader = shader.fragmentShader
                .replace(
                  '#include <common>',
                  '#include <common>\nuniform sampler2D uSurroundNightMap;\nuniform float uSurroundDayFactor;\nuniform vec3 uVoidColor;\nuniform vec3 uWashColor;\nvarying vec2 vSurroundWorldXZ;',
                )
                .replace(
                  '#include <map_fragment>',
                  `#ifdef USE_MAP
                    vec2 surUv = vSurroundWorldXZ * 0.088 + vec2(0.5);
                    vec4 daySurTex = texture2D(map, surUv);
                    vec4 nightSurTex = texture2D(uSurroundNightMap, surUv);
                    diffuseColor *= mix(nightSurTex, daySurTex, uSurroundDayFactor) * 0.72;
                  #endif`,
                )
                .replace(
                  '#include <fog_fragment>',
                  `float lightWash = smoothstep(-2.5, 7.5, vSurroundWorldXZ.x * 0.68 - vSurroundWorldXZ.y * 0.52);
                  gl_FragColor.rgb += uWashColor * lightWash * 0.65;
                  vec2 stoneEdgeDist = max(abs(vSurroundWorldXZ) - vec2(5.65, 3.98), vec2(0.0));
                  float stoneVigFade = smoothstep(3.2, 8.2, length(stoneEdgeDist));
                  gl_FragColor.rgb = mix(gl_FragColor.rgb, uVoidColor, stoneVigFade * 0.85);
                  #include <fog_fragment>`,
                );
              useFieldFlowShader(shader, flow);
            }}
            customProgramCacheKey={() =>
              flow ? `arena-flow-courtyard-${biome}` : `arena-courtyard-${biome}`
            }
            color={palette.surroundDay}
            roughness={0.92}
            metalness={0.05}
          />
        </mesh>
      )}

      {/* Unified sculpted stone tabletop preserves exact 3D slot/card alignment across all 8 biomes. */}
      <group key={`platform-${side}-${biome}`}>
        <group position={[0, -0.09, 2.02 * zSign]}>
          <mesh name="field-flow-surface" geometry={deckGeometry} castShadow={fxQuality === 'high'} receiveShadow={fxQuality === 'high'}>
            <meshStandardMaterial
              ref={slabMatRef}
              map={stonePair.day}
              color={palette.surfaceDay}
              roughness={palette.roughness}
              metalness={palette.metalness}
              bumpMap={stonePair.day}
              bumpScale={0.012}
              onBeforeCompile={shader => {
                arenaSurfaceMaterial(shader, 'STONE');
                Object.assign(shader.uniforms, stoneMixUniforms);
                shader.fragmentShader = shader.fragmentShader
                  .replace(
                    '#include <common>',
                    '#include <common>\nuniform sampler2D uNightStoneMap;\nuniform float uDayFactor;\nuniform float uStoneHalfOffset;',
                  )
                  .replace(
                    '#include <map_fragment>',
                    `#ifdef USE_MAP
                      vec2 stoneUv = vec2(vMapUv.x, clamp(uStoneHalfOffset - vMapUv.y * 0.5, 0.002, 0.998));
                      vec4 dayStoneTexel = texture2D(map, stoneUv);
                      vec4 nightStoneTexel = texture2D(uNightStoneMap, stoneUv);
                      diffuseColor *= mix(nightStoneTexel, dayStoneTexel, uDayFactor);
                    #endif`,
                  );
                useFieldFlowShader(shader, flow);
              }}
              customProgramCacheKey={() => (flow ? 'arena-flow-stone' : 'arena-stone')}
            />
          </mesh>
          <ArenaSculptedRim3D
            flow={flow}
            biome={biome}
            side={zSign}
            shadow={fxQuality === 'high'}
            dayFactorRef={dayFactorRef}
          />
        </group>
      </group>
    </group>
  );
};

interface FieldBiomeTerrain3DProps {
  flow?: FlowUniforms;
  hideInlay?: boolean;
  includedHalves?: FieldHalves;
  flowHalves?: FieldHalves;
  dayFactorRef: React.MutableRefObject<number>;
  playerBiome: ArenaBiome;
  aiBiome: ArenaBiome;
  fxQuality: ArenaFxQuality;
  turnsUntilShift: number;
  activeManaColors?: readonly ManaColor[];
}

export const FieldBiomeTerrain3D: React.FC<FieldBiomeTerrain3DProps> = ({
  flow,
  hideInlay = false,
  includedHalves,
  flowHalves,
  dayFactorRef,
  playerBiome,
  aiBiome,
  fxQuality,
  turnsUntilShift: _turnsUntilShift,
  activeManaColors = [],
}) => {
  const { topBiome, bottomBiome, hasRift } = useMemo(
    () => resolveEffectiveBiomes(playerBiome, aiBiome),
    [playerBiome, aiBiome],
  );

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

  const riftColors = useMemo(
    () => ({
      topDay: new THREE.Color(topPalette.runeDay),
      topNight: new THREE.Color(topPalette.runeNight),
      botDay: new THREE.Color(bottomPalette.runeDay),
      botNight: new THREE.Color(bottomPalette.runeNight),
    }),
    [topPalette, bottomPalette],
  );

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const df = dayFactorRef.current;

    if (riftMat) {
      riftMat.uniforms.uTime.value = t;
      riftMat.uniforms.uTopColor.value.lerpColors(riftColors.topNight, riftColors.topDay, df);
      riftMat.uniforms.uBottomColor.value.lerpColors(
        riftColors.botNight,
        riftColors.botDay,
        df,
      );
    }
  });

  return (
    <group>
      {includedHalves?.top !== false && (
        <BiomeHalfTerrain
          flow={flowHalves?.top !== false ? flow : undefined}
          side="top"
          biome={topBiome}
          dayFactorRef={dayFactorRef}
          fxQuality={fxQuality}
        />
      )}

      {includedHalves?.bottom !== false && (
        <BiomeHalfTerrain
          flow={flowHalves?.bottom !== false ? flow : undefined}
          side="bottom"
          biome={bottomBiome}
          dayFactorRef={dayFactorRef}
          fxQuality={fxQuality}
        />
      )}

      {/* Keep the unified painterly Astrolabe with 7 reactive mana gems across all 8 biomes */}
      {!hideInlay && (
        <StarterArenaInlay
          dayFactorRef={dayFactorRef}
          fxQuality={fxQuality}
          activeManaColors={activeManaColors}
        />
      )}

      {/* Split-Biome Animated Arcane Rift Energy Seam along z = 0 */}
      {!hideInlay && hasRift && riftMat && (
        <mesh position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]} material={riftMat}>
          <planeGeometry args={[24, 0.72]} />
        </mesh>
      )}
    </group>
  );
};
