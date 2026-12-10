import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as T from 'three';
import type { ManaColor } from '@/engine/types';
import { createPainterlyTexture, PAINTERLY_ARENA_URLS } from './painterlyAssets';
import type { ArenaFxQuality } from './FieldBiomeTerrain3D';
import { StarterTreeSprites } from './StarterTreeSprites';
import { SkySanctuaryArchitecture3D } from './SkySanctuaryArchitecture3D';
import { SkySanctuary25DProps } from './SkySanctuary25DProps';

const flat: [number, number, number] = [-Math.PI / 2, 0, 0];

// Aligned directly to the 7 empty recessed brass sockets in astrolabe-seal.png
const GEM_SOCKETS: ReadonlyArray<{
  color: ManaColor;
  angleDeg: number;
  hex: string;
}> = [
  { color: 'YELLOW', angleDeg: -90, hex: '#facc15' },
  { color: 'WHITE', angleDeg: -21, hex: '#fef3c7' },
  { color: 'BLUE', angleDeg: 21, hex: '#38bdf8' },
  { color: 'BLACK', angleDeg: 54, hex: '#a855f7' },
  { color: 'RED', angleDeg: 126, hex: '#f97316' },
  { color: 'GREEN', angleDeg: 159, hex: '#22c55e' },
  { color: 'GRAY', angleDeg: -159, hex: '#94a3b8' },
];

const ASTROLABE_SIZE = 4.16;
const SOCKET_RADIUS = ASTROLABE_SIZE * 0.412;

function createGemHaloTexture(): T.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 31);
    g.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    g.addColorStop(0.35, 'rgba(255, 255, 255, 0.45)');
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

export interface StarterArenaInlayProps {
  dayFactorRef?: MutableRefObject<number>;
  fxQuality?: ArenaFxQuality;
  activeManaColors?: readonly ManaColor[];
}

export function StarterArenaInlay({
  dayFactorRef,
  fxQuality = 'high',
  activeManaColors = [],
}: StarterArenaInlayProps) {
  const sealTex = useMemo(
    () => createPainterlyTexture(PAINTERLY_ARENA_URLS.astrolabeSeal, { anisotropy: 8 }),
    [],
  );
  const haloTex = useMemo(createGemHaloTexture, []);
  const sealMatRef = useRef<T.MeshStandardMaterial>(null);
  const bezelMatRef = useRef<T.MeshStandardMaterial>(null);
  const gemMatRefs = useRef<Array<T.MeshStandardMaterial | null>>([]);
  const gemHaloRefs = useRef<Array<T.MeshBasicMaterial | null>>([]);
  const pulseRingRef = useRef<T.Mesh>(null);
  const pulseMatRef = useRef<T.MeshBasicMaterial>(null);

  const activeSet = useMemo(() => new Set(activeManaColors), [activeManaColors]);
  const prevHalfDayRef = useRef<boolean | null>(null);
  const prevManaCountRef = useRef<number>(activeManaColors.length);
  const pulseProgressRef = useRef<number>(1);

  const tintPalette = useMemo(
    () => ({
      sealDay: new T.Color('#f2ebdf'),
      sealNight: new T.Color('#c7d4ee'),
      bezelDay: new T.Color('#c7a05d'),
      bezelNight: new T.Color('#7487b0'),
      pulseDay: new T.Color('#fbbf24'),
      pulseNight: new T.Color('#60a5fa'),
    }),
    [],
  );

  useEffect(() => {
    if (activeManaColors.length > prevManaCountRef.current && fxQuality !== 'low') {
      pulseProgressRef.current = 0;
    }
    prevManaCountRef.current = activeManaColors.length;
  }, [activeManaColors.length, fxQuality]);

  useEffect(() => {
    return () => {
      sealTex.dispose();
      haloTex.dispose();
    };
  }, [sealTex, haloTex]);

  useFrame(({ clock }, delta) => {
    const t = clock.getElapsedTime();
    const df = dayFactorRef?.current ?? 1;
    const clampedDelta = Math.min(delta, 0.08);

    const isDaySide = df >= 0.5;
    if (prevHalfDayRef.current !== null && prevHalfDayRef.current !== isDaySide && fxQuality !== 'low') {
      pulseProgressRef.current = 0;
    }
    prevHalfDayRef.current = isDaySide;

    if (sealMatRef.current) {
      sealMatRef.current.color.lerpColors(tintPalette.sealNight, tintPalette.sealDay, df);
    }
    if (bezelMatRef.current) {
      bezelMatRef.current.color.lerpColors(tintPalette.bezelNight, tintPalette.bezelDay, df);
    }

    GEM_SOCKETS.forEach((socket, idx) => {
      const active = activeSet.has(socket.color);
      const gemMat = gemMatRefs.current[idx];
      const haloMat = gemHaloRefs.current[idx];
      const shimmer = fxQuality === 'low' ? 1 : 0.88 + 0.12 * Math.sin(t * 2.2 + idx * 0.9);
      const targetIntensity = active ? 1.15 * shimmer : 0.14;
      if (gemMat) {
        gemMat.emissiveIntensity = T.MathUtils.lerp(
          gemMat.emissiveIntensity,
          targetIntensity,
          Math.min(1, clampedDelta * 6),
        );
      }
      if (haloMat) {
        const targetOpacity = active ? 0.56 * shimmer : 0.04;
        haloMat.opacity = T.MathUtils.lerp(
          haloMat.opacity,
          targetOpacity,
          Math.min(1, clampedDelta * 6),
        );
      }
    });

    if (pulseRingRef.current && pulseMatRef.current) {
      if (pulseProgressRef.current < 1) {
        pulseProgressRef.current = Math.min(1, pulseProgressRef.current + clampedDelta * 0.95);
        const p = pulseProgressRef.current;
        const scale = 0.55 + p * 1.45;
        pulseRingRef.current.scale.set(scale, scale, 1);
        pulseMatRef.current.color.lerpColors(tintPalette.pulseNight, tintPalette.pulseDay, df);
        pulseMatRef.current.opacity = Math.sin(p * Math.PI) * 0.42;
      } else {
        pulseMatRef.current.opacity = 0;
      }
    }
  });

  return (
    <group name="starter-arena-metal-inlay">
      {/* Subtle outer antique-brass floor rim */}
      <mesh position={[0, 0.035, 0]} rotation={flat}>
        <torusGeometry args={[2.06, 0.016, 6, 96]} />
        <meshStandardMaterial ref={bezelMatRef} color="#c7a05d" roughness={0.46} metalness={0.62} />
      </mesh>

      {/* Painterly Astrolabe Seal flush over stone tiles */}
      <mesh position={[0, 0.036, 0]} rotation={flat} receiveShadow>
        <planeGeometry args={[ASTROLABE_SIZE, ASTROLABE_SIZE]} />
        <meshStandardMaterial
          ref={sealMatRef}
          map={sealTex}
          transparent
          alphaTest={0.04}
          roughness={0.58}
          metalness={0.44}
          depthWrite={false}
        />
      </mesh>

      {/* 7 Reactive Mana Gems aligned inside the Astrolabe's 7 sockets */}
      {GEM_SOCKETS.map((socket, idx) => {
        const rad = (socket.angleDeg * Math.PI) / 180;
        const gx = Math.cos(rad) * SOCKET_RADIUS;
        const gz = Math.sin(rad) * SOCKET_RADIUS;
        return (
          <group key={socket.color} position={[gx, 0.039, gz]}>
            <mesh>
              <cylinderGeometry args={[0.088, 0.095, 0.016, 18]} />
              <meshStandardMaterial
                ref={(el) => {
                  gemMatRefs.current[idx] = el;
                }}
                color={socket.hex}
                emissive={socket.hex}
                emissiveIntensity={0.14}
                roughness={0.22}
                metalness={0.18}
              />
            </mesh>
            <mesh position={[0, 0.01, 0]} rotation={flat}>
              <planeGeometry args={[0.42, 0.42]} />
              <meshBasicMaterial
                ref={(el) => {
                  gemHaloRefs.current[idx] = el;
                }}
                map={haloTex}
                color={socket.hex}
                transparent
                opacity={0.04}
                depthWrite={false}
                blending={T.AdditiveBlending}
              />
            </mesh>
          </group>
        );
      })}

      {/* Expanding Day/Night & Mana activation pulse ring */}
      <mesh ref={pulseRingRef} position={[0, 0.041, 0]} rotation={flat}>
        <ringGeometry args={[1.45, 1.62, 64]} />
        <meshBasicMaterial
          ref={pulseMatRef}
          color="#fbbf24"
          transparent
          opacity={0}
          depthWrite={false}
          blending={T.AdditiveBlending}
        />
      </mesh>
    </group>
  );
}

export interface StarterArenaBorderProps {
  half: -1 | 1;
  dayFactorRef: MutableRefObject<number>;
  fxQuality: ArenaFxQuality;
}

export function StarterArenaBorder({ half, dayFactorRef, fxQuality }: StarterArenaBorderProps) {
  return (
    <group name="starter-arena-low-border">
      <SkySanctuaryArchitecture3D
        half={half}
        dayFactorRef={dayFactorRef}
        fxQuality={fxQuality}
        biome="STONE"
      />
      <SkySanctuary25DProps
        half={half}
        dayFactorRef={dayFactorRef}
        fxQuality={fxQuality}
        biome="STONE"
      />
      <StarterTreeSprites half={half} dayFactorRef={dayFactorRef} fxQuality={fxQuality} />
    </group>
  );
}
