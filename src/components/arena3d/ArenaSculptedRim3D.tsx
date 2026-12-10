import { useFieldFlowShader, type FlowUniforms } from './fieldFlowMaterial';
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { ArenaBiome } from './FieldBiomeTerrain3D';
import { arenaSurfaceMaterial } from './arenaSurfaceMaterial';
import { sculptRim } from './arenaWorldGeometry';

function createSoftRimGlowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 64);
    grad.addColorStop(0.0, 'rgba(255, 255, 255, 0)');
    grad.addColorStop(0.28, 'rgba(255, 255, 255, 0.28)');
    grad.addColorStop(0.5, 'rgba(255, 255, 255, 0.92)');
    grad.addColorStop(0.72, 'rgba(255, 255, 255, 0.28)');
    grad.addColorStop(1.0, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 16, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const BIOME_RIM_TINTS: Record<
  ArenaBiome,
  {
    solidDay: string;
    solidNight: string;
    inlayDay: string;
    inlayNight: string;
    glowDay: string;
    glowNight: string;
  }
> = {
  STONE: {
    solidDay: '#f4e7cc',
    solidNight: '#7b8fb8',
    inlayDay: '#ffe9a8',
    inlayNight: '#a6c6ff',
    glowDay: '#f5ce74',
    glowNight: '#84b2ff',
  },
  VOLCANO: {
    solidDay: '#f2cfc2',
    solidNight: '#c9888a',
    inlayDay: '#ffab66',
    inlayNight: '#ff7a45',
    glowDay: '#ff8a3d',
    glowNight: '#ff5722',
  },
  OCEAN: {
    solidDay: '#dcf6f8',
    solidNight: '#79a8d6',
    inlayDay: '#a7f3d0',
    inlayNight: '#7dd3fc',
    glowDay: '#5eead4',
    glowNight: '#38bdf8',
  },
  FOREST: {
    solidDay: '#e8f4dc',
    solidNight: '#7ba89b',
    inlayDay: '#d9f99d',
    inlayNight: '#6ee7b7',
    glowDay: '#a3e635',
    glowNight: '#34d399',
  },
  CITADEL: {
    solidDay: '#fff2d6',
    solidNight: '#9aa4cf',
    inlayDay: '#fef08a',
    inlayNight: '#93c5fd',
    glowDay: '#fbbf24',
    glowNight: '#60a5fa',
  },
  SANCTUARY: {
    solidDay: '#fcf7ff',
    solidNight: '#a9b5e6',
    inlayDay: '#fef9c3',
    inlayNight: '#e0e7ff',
    glowDay: '#fde68a',
    glowNight: '#c4b5fd',
  },
  NECROPOLIS: {
    solidDay: '#e6d8f5',
    solidNight: '#8f7bb8',
    inlayDay: '#e9d5ff',
    inlayNight: '#6ee7b7',
    glowDay: '#c084fc',
    glowNight: '#a855f7',
  },
  CHRONOS: {
    solidDay: '#e3eff7',
    solidNight: '#7b99c9',
    inlayDay: '#a5f3fc',
    inlayNight: '#7dd3fc',
    glowDay: '#67e8f9',
    glowNight: '#38bdf8',
  },
};

export function ArenaSculptedRim3D({
  biome,
  side,
  shadow,
  flow,
  dayFactorRef,
}: {
  biome: ArenaBiome;
  side: number;
  shadow: boolean;
  flow?: FlowUniforms;
  dayFactorRef?: MutableRefObject<number>;
}) {
  const { solid, inlays, glow } = useMemo(() => sculptRim(biome, side), [biome, side]);
  const glowTex = useMemo(createSoftRimGlowTexture, []);
  const solidMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const inlayMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const glowMatRef = useRef<THREE.MeshBasicMaterial>(null);

  const rimColors = useMemo(() => {
    const spec = BIOME_RIM_TINTS[biome];
    return {
      solidDay: new THREE.Color(spec.solidDay),
      solidNight: new THREE.Color(spec.solidNight),
      inlayDay: new THREE.Color(spec.inlayDay),
      inlayNight: new THREE.Color(spec.inlayNight),
      glowDay: new THREE.Color(spec.glowDay),
      glowNight: new THREE.Color(spec.glowNight),
    };
  }, [biome]);

  useEffect(() => {
    return () => {
      solid.dispose();
      inlays.dispose();
      glow.dispose();
    };
  }, [solid, inlays, glow]);

  useEffect(() => {
    return () => {
      glowTex.dispose();
    };
  }, [glowTex]);

  useFrame(() => {
    const df = dayFactorRef?.current ?? 1;
    if (solidMatRef.current) {
      solidMatRef.current.color.lerpColors(rimColors.solidNight, rimColors.solidDay, df);
    }
    if (inlayMatRef.current) {
      inlayMatRef.current.color.lerpColors(rimColors.inlayNight, rimColors.inlayDay, df);
    }
    if (glowMatRef.current) {
      glowMatRef.current.color.lerpColors(rimColors.glowNight, rimColors.glowDay, df);
      const baseOpacity = biome === 'STONE' ? 0.28 + 0.10 * df : 0.34 + 0.12 * df;
      glowMatRef.current.opacity = baseOpacity;
    }
  });

  return (
    <>
      <mesh name="field-flow-surface" geometry={solid} receiveShadow={shadow}>
        <meshStandardMaterial
          ref={solidMatRef}
          vertexColors
          roughness={biome === 'STONE' ? 0.78 : 0.48}
          metalness={biome === 'STONE' ? 0.12 : 0.34}
          onBeforeCompile={(s) => {
            arenaSurfaceMaterial(s, biome);
            useFieldFlowShader(s, flow);
          }}
          customProgramCacheKey={() => (flow ? 'arena-flow-rim' : 'arena-rim')}
        />
      </mesh>
      <mesh name="field-flow-surface" geometry={inlays}>
        <meshBasicMaterial
          ref={inlayMatRef}
          vertexColors
          toneMapped={false}
          transparent
          opacity={0.74}
          onBeforeCompile={(s) => useFieldFlowShader(s, flow)}
          customProgramCacheKey={() => (flow ? 'arena-flow-rim-ink' : 'arena-rim-ink')}
        />
      </mesh>
      <mesh name="field-flow-surface" geometry={glow}>
        <meshBasicMaterial
          ref={glowMatRef}
          map={glowTex}
          color={BIOME_RIM_TINTS[biome].glowDay}
          transparent
          opacity={0.38}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          polygonOffset
          polygonOffsetFactor={-2}
          onBeforeCompile={(s) => useFieldFlowShader(s, flow)}
          customProgramCacheKey={() => (flow ? 'arena-flow-rim-glow' : 'arena-rim-glow')}
        />
      </mesh>
    </>
  );
}
