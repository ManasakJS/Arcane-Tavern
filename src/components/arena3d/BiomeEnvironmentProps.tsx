import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { ArenaBiome, ArenaFxQuality } from './FieldBiomeTerrain3D';

type Half = -1 | 1;

interface BiomeAuraPalette {
  dayA: string;
  dayB: string;
  nightA: string;
  nightB: string;
  riseSpeed: number;
  swirlRadius: number;
}

const BIOME_AURA_PALETTES: Record<Exclude<ArenaBiome, 'STONE'>, BiomeAuraPalette> = {
  VOLCANO: {
    dayA: '#ff7828',
    dayB: '#ffb347',
    nightA: '#ff5722',
    nightB: '#ff9800',
    riseSpeed: 0.72,
    swirlRadius: 0.28,
  },
  OCEAN: {
    dayA: '#5eead4',
    dayB: '#38bdf8',
    nightA: '#2dd4bf',
    nightB: '#60a5fa',
    riseSpeed: 0.24,
    swirlRadius: 0.42,
  },
  FOREST: {
    dayA: '#a3e635',
    dayB: '#34d399',
    nightA: '#6ee7b7',
    nightB: '#10b981',
    riseSpeed: 0.32,
    swirlRadius: 0.36,
  },
  CITADEL: {
    dayA: '#fde047',
    dayB: '#93c5fd',
    nightA: '#fbbf24',
    nightB: '#60a5fa',
    riseSpeed: 0.48,
    swirlRadius: 0.25,
  },
  SANCTUARY: {
    dayA: '#fef3c7',
    dayB: '#c4b5fd',
    nightA: '#ddd6fe',
    nightB: '#93c5fd',
    riseSpeed: 0.26,
    swirlRadius: 0.34,
  },
  NECROPOLIS: {
    dayA: '#c084fc',
    dayB: '#6ee7b7',
    nightA: '#a855f7',
    nightB: '#34d399',
    riseSpeed: 0.34,
    swirlRadius: 0.38,
  },
  CHRONOS: {
    dayA: '#67e8f9',
    dayB: '#fbbf24',
    nightA: '#38bdf8',
    nightB: '#f59e0b',
    riseSpeed: 0.28,
    swirlRadius: 0.48,
  },
};

function seededUnit(seed: number): number {
  const x = Math.sin(seed * 93.31 + 17.42) * 42937.25;
  return x - Math.floor(x);
}

export interface BiomeEnvironmentPropsInput {
  biome: Exclude<ArenaBiome, 'STONE'>;
  half: Half;
  dayFactorRef: MutableRefObject<number>;
  fxQuality: ArenaFxQuality;
}

/** Lightweight elemental particle aura positioned outside the tabletop perimeter for non-STONE biomes. */
export function BiomeEnvironmentProps({
  biome,
  half,
  dayFactorRef,
  fxQuality,
}: BiomeEnvironmentPropsInput) {
  const matRef = useRef<THREE.ShaderMaterial | null>(null);
  const spec = BIOME_AURA_PALETTES[biome];

  const { geometry, material } = useMemo(() => {
    const count = 30;
    const positions = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    const sizes = new Float32Array(count);

    for (let i = 0; i < count; i += 1) {
      const seed = i + 1 + (half > 0 ? 131 : 17) + biome.length * 19;
      const sideSign = i % 2 === 0 ? 1 : -1;
      const band = seededUnit(seed * 1.7);
      const x =
        band < 0.7
          ? sideSign * (6.15 + seededUnit(seed * 2.3) * 4.2)
          : (seededUnit(seed * 3.1) - 0.5) * 14.4;
      const z =
        band < 0.7
          ? half * (0.4 + seededUnit(seed * 4.1) * 4.35)
          : half * (4.3 + seededUnit(seed * 5.3) * 1.5);
      const y = 0.15 + seededUnit(seed * 6.7) * 2.1;

      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      phases[i] = seededUnit(seed * 7.9) * Math.PI * 2;
      sizes[i] = 7.0 + seededUnit(seed * 8.7) * 7.5;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uDayFactor: { value: dayFactorRef.current },
        uDayA: { value: new THREE.Color(spec.dayA) },
        uDayB: { value: new THREE.Color(spec.dayB) },
        uNightA: { value: new THREE.Color(spec.nightA) },
        uNightB: { value: new THREE.Color(spec.nightB) },
        uRiseSpeed: { value: spec.riseSpeed },
        uSwirl: { value: spec.swirlRadius },
      },
      vertexShader: /* glsl */ `
        attribute float aPhase;
        attribute float aSize;
        uniform float uTime;
        uniform float uRiseSpeed;
        uniform float uSwirl;
        varying float vAlpha;
        varying float vPhase;
        void main() {
          vec3 p = position;
          float t = uTime * (0.65 + uRiseSpeed * 0.5);
          p.x += sin(t + aPhase) * uSwirl;
          p.z += cos(t * 0.85 + aPhase * 1.2) * uSwirl * 0.8;
          float loopY = mod(uTime * uRiseSpeed + fract(aPhase) * 2.2, 2.2);
          p.y = position.y * 0.5 + loopY;
          float fadeEdge = sin(clamp(loopY / 2.2, 0.0, 1.0) * 3.14159265);
          vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = aSize * (18.0 / max(1.0, -mvPosition.z));
          gl_Position = projectionMatrix * mvPosition;
          vAlpha = (0.36 + 0.42 * sin(uTime * 1.4 + aPhase * 2.1)) * max(0.25, fadeEdge);
          vPhase = aPhase;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uDayFactor;
        uniform vec3 uDayA;
        uniform vec3 uDayB;
        uniform vec3 uNightA;
        uniform vec3 uNightB;
        varying float vAlpha;
        varying float vPhase;
        void main() {
          vec2 c = gl_PointCoord - vec2(0.5);
          float r = length(c);
          if (r > 0.5) discard;
          float soft = pow(1.0 - r * 2.0, 1.75);
          vec3 dayCol = mix(uDayA, uDayB, fract(vPhase * 0.73));
          vec3 nightCol = mix(uNightA, uNightB, fract(vPhase * 0.73));
          vec3 col = mix(nightCol, dayCol, uDayFactor);
          gl_FragColor = vec4(col, soft * vAlpha * 0.8);
        }
      `,
    });

    matRef.current = mat;
    return { geometry: geo, material: mat };
  }, [biome, dayFactorRef, half, spec]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useFrame(({ clock }) => {
    if (matRef.current) {
      matRef.current.uniforms.uTime.value = clock.getElapsedTime();
      matRef.current.uniforms.uDayFactor.value = dayFactorRef.current;
    }
  });

  if (fxQuality === 'low') {
    return null;
  }

  return <points geometry={geometry} material={material} frustumCulled={false} />;
}
