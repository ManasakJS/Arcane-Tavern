import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as T from 'three';
import type { ManaColor } from '@/engine/types';
import { createPainterlyTexture, PAINTERLY_ARENA_URLS } from './painterlyAssets';
import type { ArenaFxQuality } from './FieldBiomeTerrain3D';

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
  turnNumber?: number;
}

function createAstrolabeClockworkTexture(kind: 'outer' | 'inner'): T.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;
    ctx.strokeStyle = 'rgba(255, 232, 166, 0.85)';
    ctx.fillStyle = 'rgba(255, 240, 196, 0.88)';
    if (kind === 'outer') {
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(cx, cy, 236, 0, Math.PI * 2);
      ctx.stroke();

      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(cx, cy, 222, 0, Math.PI * 2);
      ctx.stroke();

      for (let i = 0; i < 72; i += 1) {
        const a = (i / 72) * Math.PI * 2;
        const isMajor = i % 6 === 0;
        const r0 = isMajor ? 215 : 225;
        const r1 = isMajor ? 243 : 237;
        ctx.globalAlpha = isMajor ? 0.88 : 0.45;
        ctx.lineWidth = isMajor ? 2.4 : 1.2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
        ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
        ctx.stroke();
        if (isMajor) {
          const px = cx + Math.cos(a) * 246;
          const py = cy + Math.sin(a) * 246;
          ctx.beginPath();
          ctx.arc(px, py, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else {
      ctx.globalAlpha = 0.68;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(cx, cy, 208, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 0.38;
      ctx.setLineDash([12, 10]);
      ctx.beginPath();
      ctx.arc(cx, cy, 184, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2;
        ctx.globalAlpha = i % 2 === 0 ? 0.85 : 0.48;
        ctx.lineWidth = i % 2 === 0 ? 2.2 : 1.4;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * 168, cy + Math.sin(a) * 168);
        ctx.lineTo(cx + Math.cos(a) * 220, cy + Math.sin(a) * 220);
        ctx.stroke();
      }
    }
  }
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function StarterArenaInlay({
  dayFactorRef,
  fxQuality = 'high',
  activeManaColors = [],
  turnNumber,
}: StarterArenaInlayProps) {
  const sealTex = useMemo(
    () => createPainterlyTexture(PAINTERLY_ARENA_URLS.astrolabeSeal, { anisotropy: 8 }),
    [],
  );
  const haloTex = useMemo(createGemHaloTexture, []);
  const outerClockTex = useMemo(() => createAstrolabeClockworkTexture('outer'), []);
  const innerClockTex = useMemo(() => createAstrolabeClockworkTexture('inner'), []);

  const sealMatRef = useRef<T.MeshStandardMaterial>(null);
  const bezelMatRef = useRef<T.MeshStandardMaterial>(null);
  const outerRingRef = useRef<T.Mesh>(null);
  const innerRingRef = useRef<T.Mesh>(null);
  const outerRingMatRef = useRef<T.MeshBasicMaterial>(null);
  const innerRingMatRef = useRef<T.MeshBasicMaterial>(null);
  const gemMatRefs = useRef<Array<T.MeshStandardMaterial | null>>([]);
  const gemHaloRefs = useRef<Array<T.MeshBasicMaterial | null>>([]);
  const pulseRingRef = useRef<T.Mesh>(null);
  const pulseMatRef = useRef<T.MeshBasicMaterial>(null);

  const leyLineMat = useMemo(
    () =>
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uDayFactor: { value: dayFactorRef?.current ?? 1 },
          uPulse: { value: 1 },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          varying vec2 vUv;
          uniform float uTime;
          uniform float uDayFactor;
          uniform float uPulse;
          void main() {
            float halfX = abs(vUv.x - 0.5) * 2.0; // 0 at center, 1 at +/-5.575
            // Show conduit outside the Astrolabe rim (|x| > 2.02 -> halfX > 0.36)
            float outerBand = smoothstep(0.34, 0.40, halfX) * smoothstep(1.0, 0.90, halfX);
            float lineCore = exp(-pow((vUv.y - 0.5) * 7.5, 2.0));
            float breath = 0.22 + 0.14 * sin(uTime * 1.9 - halfX * 9.0);

            // Outward energy packet when mana/turn/day-night triggers
            float waveCenter = mix(0.36, 0.98, uPulse);
            float waveMask = uPulse < 0.995 ? exp(-pow((halfX - waveCenter) * 14.0, 2.0)) * sin(uPulse * 3.14159265) : 0.0;

            vec3 dayCol = vec3(1.0, 0.87, 0.48);
            vec3 nightCol = vec3(0.46, 0.76, 1.0);
            vec3 col = mix(nightCol, dayCol, uDayFactor);
            float alpha = outerBand * lineCore * (breath * 0.45 + waveMask * 0.95);
            gl_FragColor = vec4(col, alpha);
          }
        `,
      }),
    [dayFactorRef],
  );

  const activeSet = useMemo(() => new Set(activeManaColors), [activeManaColors]);
  const prevHalfDayRef = useRef<boolean | null>(null);
  const prevManaCountRef = useRef<number>(activeManaColors.length);
  const prevTurnRef = useRef<number | undefined>(turnNumber);
  const pulseProgressRef = useRef<number>(1);
  const spinBoostRef = useRef<number>(0);

  const tintPalette = useMemo(
    () => ({
      sealDay: new T.Color('#f7efdf'),
      sealNight: new T.Color('#7f94bf'),
      bezelDay: new T.Color('#e5c172'),
      bezelNight: new T.Color('#7c91be'),
      pulseDay: new T.Color('#fbbf24'),
      pulseNight: new T.Color('#60a5fa'),
    }),
    [],
  );

  useEffect(() => {
    if (activeManaColors.length > prevManaCountRef.current && fxQuality !== 'low') {
      pulseProgressRef.current = 0;
      spinBoostRef.current = 1;
    }
    prevManaCountRef.current = activeManaColors.length;
  }, [activeManaColors.length, fxQuality]);

  useEffect(() => {
    if (
      turnNumber !== undefined &&
      prevTurnRef.current !== undefined &&
      turnNumber !== prevTurnRef.current &&
      fxQuality !== 'low'
    ) {
      pulseProgressRef.current = 0;
      spinBoostRef.current = 1;
    }
    prevTurnRef.current = turnNumber;
  }, [turnNumber, fxQuality]);

  useEffect(() => {
    return () => {
      sealTex.dispose();
      haloTex.dispose();
      outerClockTex.dispose();
      innerClockTex.dispose();
      leyLineMat.dispose();
    };
  }, [sealTex, haloTex, outerClockTex, innerClockTex, leyLineMat]);

  useFrame(({ clock }, delta) => {
    const t = clock.getElapsedTime();
    const df = dayFactorRef?.current ?? 1;
    const clampedDelta = Math.min(delta, 0.08);

    const isDaySide = df >= 0.5;
    if (prevHalfDayRef.current !== null && prevHalfDayRef.current !== isDaySide && fxQuality !== 'low') {
      pulseProgressRef.current = 0;
      spinBoostRef.current = 1;
    }
    prevHalfDayRef.current = isDaySide;

    if (spinBoostRef.current > 0) {
      spinBoostRef.current = Math.max(0, spinBoostRef.current - clampedDelta * 0.72);
    }

    if (fxQuality !== 'low') {
      if (outerRingRef.current) {
        outerRingRef.current.rotation.z += clampedDelta * (0.036 + spinBoostRef.current * 0.85);
      }
      if (innerRingRef.current) {
        innerRingRef.current.rotation.z -= clampedDelta * (0.052 + spinBoostRef.current * 1.15);
      }
    }

    if (outerRingMatRef.current) {
      outerRingMatRef.current.color.lerpColors(tintPalette.pulseNight, tintPalette.bezelDay, df);
      outerRingMatRef.current.opacity =
        T.MathUtils.lerp(0.24, 0.42, df) + spinBoostRef.current * 0.25;
    }
    if (innerRingMatRef.current) {
      innerRingMatRef.current.color.lerpColors(tintPalette.pulseNight, tintPalette.pulseDay, df);
      innerRingMatRef.current.opacity =
        T.MathUtils.lerp(0.2, 0.36, df) + spinBoostRef.current * 0.28;
    }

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

    leyLineMat.uniforms.uTime.value = t;
    leyLineMat.uniforms.uDayFactor.value = df;
    leyLineMat.uniforms.uPulse.value = pulseProgressRef.current;
  });

  return (
    <group name="starter-arena-metal-inlay">
      {/* Subtle outer antique-brass floor rim */}
      <mesh position={[0, 0.035, 0]} rotation={flat}>
        <torusGeometry args={[2.06, 0.016, 6, 96]} />
        <meshStandardMaterial ref={bezelMatRef} color="#e5c172" roughness={0.54} metalness={0.22} />
      </mesh>

      {/* Painterly Astrolabe Seal flush over stone tiles */}
      <mesh position={[0, 0.036, 0]} rotation={flat} receiveShadow>
        <planeGeometry args={[ASTROLABE_SIZE, ASTROLABE_SIZE]} />
        <meshStandardMaterial
          ref={sealMatRef}
          map={sealTex}
          transparent
          alphaTest={0.04}
          roughness={0.64}
          metalness={0.16}
          depthWrite={false}
        />
      </mesh>

      {/* Dual Counter-Rotating Mechanical Clockwork Astrolabe Rings */}
      <mesh ref={outerRingRef} position={[0, 0.0375, 0]} rotation={flat}>
        <planeGeometry args={[4.44, 4.44]} />
        <meshBasicMaterial
          ref={outerRingMatRef}
          map={outerClockTex}
          color="#e5c172"
          transparent
          opacity={0.42}
          depthWrite={false}
          blending={T.AdditiveBlending}
        />
      </mesh>
      <mesh ref={innerRingRef} position={[0, 0.0385, 0]} rotation={flat}>
        <planeGeometry args={[2.62, 2.62]} />
        <meshBasicMaterial
          ref={innerRingMatRef}
          map={innerClockTex}
          color="#fbbf24"
          transparent
          opacity={0.36}
          depthWrite={false}
          blending={T.AdditiveBlending}
        />
      </mesh>

      {/* Horizontal Arcane Ley-Line Conduit channeling Astrolabe pulses to outer board rims */}
      <mesh position={[0, 0.037, 0]} rotation={flat} material={leyLineMat}>
        <planeGeometry args={[11.15, 0.24]} />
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

const seededUnit = (seed: number): number => {
  const raw = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return raw - Math.floor(raw);
};

function SunlitTemplePetalsOverlay({ half, dayFactorRef, fxQuality }: StarterArenaBorderProps) {
  const matRef = useRef<T.ShaderMaterial | null>(null);

  const { geometry, material } = useMemo(() => {
    const count = 24;
    const positions = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    const sizes = new Float32Array(count);

    for (let i = 0; i < count; i += 1) {
      const seed = i + 1 + (half > 0 ? 100 : 0);
      const sideSign = i % 2 === 0 ? 1 : -1;
      const band = seededUnit(seed * 1.7);
      // Place particles around outer courtyard margins so cards remain uncluttered
      const x =
        band < 0.72
          ? sideSign * (6.25 + seededUnit(seed * 2.3) * 4.2)
          : (seededUnit(seed * 3.1) - 0.5) * 14.0;
      const z =
        band < 0.72
          ? half * (0.5 + seededUnit(seed * 4.1) * 4.4)
          : half * (4.35 + seededUnit(seed * 5.3) * 1.4);
      const y = 0.25 + seededUnit(seed * 6.7) * 1.85;

      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      phases[i] = seededUnit(seed * 7.9) * Math.PI * 2;
      sizes[i] = 7.5 + seededUnit(seed * 8.3) * 6.5;
    }

    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(positions, 3));
    geo.setAttribute('aPhase', new T.BufferAttribute(phases, 1));
    geo.setAttribute('aSize', new T.BufferAttribute(sizes, 1));

    const mat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uDayFactor: { value: dayFactorRef.current },
      },
      vertexShader: /* glsl */ `
        attribute float aPhase;
        attribute float aSize;
        uniform float uTime;
        varying float vAlpha;
        varying float vPhase;
        void main() {
          vec3 p = position;
          p.x += sin(uTime * 0.45 + aPhase) * 0.38;
          p.y += sin(uTime * 0.65 + aPhase * 1.3) * 0.22;
          p.z += cos(uTime * 0.35 + aPhase * 0.8) * 0.26;
          vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = aSize * (18.0 / max(1.0, -mvPosition.z));
          gl_Position = projectionMatrix * mvPosition;
          vAlpha = 0.42 + 0.38 * sin(uTime * 1.15 + aPhase * 2.0);
          vPhase = aPhase;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uDayFactor;
        varying float vAlpha;
        varying float vPhase;
        void main() {
          vec2 c = gl_PointCoord - vec2(0.5);
          float r = length(c);
          if (r > 0.5) discard;
          float soft = pow(1.0 - r * 2.0, 1.7);
          vec3 dayColor = mix(vec3(1.0, 0.96, 0.78), vec3(1.0, 0.84, 0.48), fract(vPhase));
          vec3 nightColor = mix(vec3(0.58, 0.85, 1.0), vec3(0.74, 0.56, 1.0), fract(vPhase));
          vec3 col = mix(nightColor, dayColor, uDayFactor);
          gl_FragColor = vec4(col, soft * vAlpha * 0.72);
        }
      `,
    });

    matRef.current = mat;
    return { geometry: geo, material: mat };
  }, [dayFactorRef, half]);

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

function StarterCornerFoliageClasps({
  half,
  dayFactorRef,
  fxQuality,
}: StarterArenaBorderProps) {
  const wildPair = useMemo(
    () => ({
      day: createPainterlyTexture(PAINTERLY_ARENA_URLS.templeWildflowersDay, { anisotropy: 4 }),
      night: createPainterlyTexture(PAINTERLY_ARENA_URLS.templeWildflowersNight, { anisotropy: 4 }),
    }),
    [],
  );

  const createClaspMat = (flipX: number) =>
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uWildDay: { value: wildPair.day },
        uWildNight: { value: wildPair.night },
        uDayFactor: { value: dayFactorRef.current },
        uTime: { value: 0 },
        uFlipX: { value: flipX },
        uPhase: { value: half > 0 ? 1.4 : 0.2 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        uniform sampler2D uWildDay;
        uniform sampler2D uWildNight;
        uniform float uDayFactor;
        uniform float uTime;
        uniform float uFlipX;
        uniform float uPhase;
        void main() {
          vec2 sampleUv = vUv;
          sampleUv.x = mix(sampleUv.x, 1.0 - sampleUv.x, step(0.0, -uFlipX));
          float sway = sin(uTime * 1.55 + sampleUv.y * 4.2 + uPhase) * 0.015 * (1.0 - sampleUv.y);
          sampleUv.x = clamp(sampleUv.x + sway, 0.01, 0.99);
          vec4 dTex = texture2D(uWildDay, sampleUv);
          vec4 nTex = texture2D(uWildNight, sampleUv);
          vec4 col = mix(nTex, dTex, uDayFactor);
          float dist = length(vUv - vec2(0.5));
          float edgeMask = smoothstep(0.52, 0.25, dist);
          float alpha = col.a * edgeMask * 0.9;
          if (alpha < 0.02) discard;
          gl_FragColor = vec4(col.rgb, alpha);
        }
      `,
    });

  const mats = useMemo(
    () => ({
      left: createClaspMat(1),
      right: createClaspMat(-1),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [wildPair, half],
  );

  useEffect(() => {
    return () => {
      wildPair.day.dispose();
      wildPair.night.dispose();
      mats.left.dispose();
      mats.right.dispose();
    };
  }, [wildPair, mats]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const df = dayFactorRef.current;
    mats.left.uniforms.uTime.value = fxQuality === 'low' ? 0 : t;
    mats.left.uniforms.uDayFactor.value = df;
    mats.right.uniforms.uTime.value = fxQuality === 'low' ? 0 : t;
    mats.right.uniforms.uDayFactor.value = df;
  });

  const zCorner = half * 3.92;
  return (
    <group name={`starter-corner-clasps-${half > 0 ? 'bottom' : 'top'}`}>
      <mesh
        position={[-5.52, 0.048, zCorner]}
        rotation={[-Math.PI / 2, 0, half > 0 ? 0.22 : -0.22]}
        material={mats.left}
      >
        <planeGeometry args={[1.32, 0.96]} />
      </mesh>
      <mesh
        position={[5.52, 0.048, zCorner]}
        rotation={[-Math.PI / 2, 0, half > 0 ? -0.22 : 0.22]}
        material={mats.right}
      >
        <planeGeometry args={[1.32, 0.96]} />
      </mesh>
    </group>
  );
}

interface ShrubPlacement25D {
  key: string;
  position: [number, number, number];
  size: [number, number];
  flipX: number;
  phase: number;
}

const BOTTOM_CORNER_SHRUBS: readonly ShrubPlacement25D[] = [
  // Left bottom ultrawide lush foliage cluster
  { key: 'left-inner', position: [-7.55, 0.24, 4.95], size: [2.55, 1.95], flipX: 1, phase: 0.3 },
  { key: 'left-mid', position: [-8.95, 0.34, 5.55], size: [2.95, 2.25], flipX: -1, phase: 1.7 },
  { key: 'left-outer', position: [-10.45, 0.28, 4.55], size: [2.65, 2.05], flipX: 1, phase: 3.1 },
  // Right bottom ultrawide lush foliage cluster
  { key: 'right-inner', position: [7.65, 0.24, 5.05], size: [2.55, 1.95], flipX: -1, phase: 0.9 },
  { key: 'right-mid', position: [9.05, 0.34, 5.65], size: [2.95, 2.25], flipX: 1, phase: 2.3 },
  { key: 'right-outer', position: [10.55, 0.28, 4.65], size: [2.65, 2.05], flipX: -1, phase: 3.9 },
];

function createShrubGroundShadowTexture(): T.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, 'rgba(12, 16, 24, 0.56)');
    g.addColorStop(0.55, 'rgba(12, 16, 24, 0.24)');
    g.addColorStop(1, 'rgba(12, 16, 24, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

function StarterBottomCornerShrubs25D({
  dayFactorRef,
  fxQuality,
}: {
  dayFactorRef: MutableRefObject<number>;
  fxQuality: ArenaFxQuality;
}) {
  const textures = useMemo(
    () => ({
      day: createPainterlyTexture(PAINTERLY_ARENA_URLS.foliageDayCorner, { anisotropy: 4 }),
      nightTree: createPainterlyTexture(PAINTERLY_ARENA_URLS.foliageNightTree, { anisotropy: 4 }),
      nightBlossom: createPainterlyTexture(PAINTERLY_ARENA_URLS.foliageNightBlossom, { anisotropy: 4 }),
    }),
    [],
  );
  const shadowTex = useMemo(createShrubGroundShadowTexture, []);

  const shadowMat = useMemo(
    () =>
      new T.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      }),
    [shadowTex],
  );

  const shrubMaterials = useMemo(() => {
    return BOTTOM_CORNER_SHRUBS.map(
      (cfg) =>
        new T.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: T.DoubleSide,
          uniforms: {
            uDayTex: { value: textures.day },
            uNightTreeTex: { value: textures.nightTree },
            uNightBlossomTex: { value: textures.nightBlossom },
            uDayFactor: { value: dayFactorRef.current },
            uTime: { value: 0 },
            uFlipX: { value: cfg.flipX },
            uPhase: { value: cfg.phase },
          },
          vertexShader: /* glsl */ `
            varying vec2 vUv;
            void main() {
              vUv = uv;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `,
          fragmentShader: /* glsl */ `
            varying vec2 vUv;
            uniform sampler2D uDayTex;
            uniform sampler2D uNightTreeTex;
            uniform sampler2D uNightBlossomTex;
            uniform float uDayFactor;
            uniform float uTime;
            uniform float uFlipX;
            uniform float uPhase;

            void main() {
              vec2 uv = vUv;
              uv.x = mix(uv.x, 1.0 - uv.x, step(0.0, -uFlipX));
              float sway = sin(uTime * 1.45 + uPhase + uv.y * 3.8) * 0.014 * (1.0 - uv.y);
              uv.x = clamp(uv.x + sway, 0.005, 0.995);

              vec4 daySample = texture2D(uDayTex, uv);
              vec4 nightTree = texture2D(uNightTreeTex, uv);
              vec4 nightBlossom = texture2D(uNightBlossomTex, uv);

              // Blend night base with soft glowing moonlit purple blossoms
              vec3 nightRgb = mix(nightTree.rgb * vec3(0.84, 0.90, 1.04), nightBlossom.rgb * 1.08, nightBlossom.a * 0.52);
              float nightAlpha = max(nightTree.a, nightBlossom.a * 0.72);

              vec3 col = mix(nightRgb, daySample.rgb, uDayFactor);
              float alpha = mix(nightAlpha, daySample.a, uDayFactor);
              if (alpha < 0.03) discard;

              // Soft grounding fade at the very bottom edge so shrubs settle naturally onto flagstones
              float bottomSoft = smoothstep(0.0, 0.08, vUv.y);
              gl_FragColor = vec4(col, alpha * bottomSoft);
            }
          `,
        }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [textures]);

  useEffect(() => {
    return () => {
      textures.day.dispose();
      textures.nightTree.dispose();
      textures.nightBlossom.dispose();
      shadowTex.dispose();
      shadowMat.dispose();
      shrubMaterials.forEach((mat) => mat.dispose());
    };
  }, [textures, shadowTex, shadowMat, shrubMaterials]);

  useFrame(({ clock }) => {
    const t = fxQuality === 'low' ? 0 : clock.getElapsedTime();
    const df = dayFactorRef.current;
    shadowMat.opacity = T.MathUtils.lerp(0.45, 0.72, df);
    for (let i = 0; i < shrubMaterials.length; i += 1) {
      shrubMaterials[i].uniforms.uTime.value = t;
      shrubMaterials[i].uniforms.uDayFactor.value = df;
    }
  });

  return (
    <group name="starter-bottom-corner-shrubs-25d">
      {BOTTOM_CORNER_SHRUBS.map((cfg, idx) => (
        <group key={cfg.key}>
          <mesh
            position={[cfg.position[0], -0.125, cfg.position[2] + 0.12]}
            rotation={[-Math.PI / 2, 0, 0]}
            material={shadowMat}
          >
            <planeGeometry args={[cfg.size[0] * 0.92, cfg.size[1] * 0.78]} />
          </mesh>
          <mesh
            position={cfg.position}
            rotation={[-0.82, 0, 0]}
            material={shrubMaterials[idx]}
            renderOrder={3}
          >
            <planeGeometry args={cfg.size} />
          </mesh>
        </group>
      ))}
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
      <StarterCornerFoliageClasps half={half} dayFactorRef={dayFactorRef} fxQuality={fxQuality} />
      {half === 1 && fxQuality !== 'low' && (
        <StarterBottomCornerShrubs25D dayFactorRef={dayFactorRef} fxQuality={fxQuality} />
      )}
      <SunlitTemplePetalsOverlay half={half} dayFactorRef={dayFactorRef} fxQuality={fxQuality} />
    </group>
  );
}
