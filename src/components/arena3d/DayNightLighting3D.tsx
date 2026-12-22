import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { ArenaFxQuality } from './FieldBiomeTerrain3D';
import { CHRISTMAS_ARENA_THEME } from './christmasArenaConfig';

const GOD_RAY_VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const GOD_RAY_FRAGMENT = `
  uniform float uTime;
  uniform float uDayFactor;
  uniform float uSeed;
  uniform float uBeamScale;
  varying vec2 vUv;

  void main() {
    // Horizontal soft beam envelope so there are zero hard quad edges
    float edgeX = sin(vUv.x * 3.14159265);
    edgeX = pow(max(edgeX, 0.0), 1.85);

    // Top-to-bottom fade along the ray
    float fadeY = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.12, vUv.y);

    // Gentle striated light shafts + slow shimmer
    float rays = 0.58 + 0.42 * sin(vUv.x * 14.0 + uSeed * 4.0 + uTime * 0.45);
    float shimmer = 0.85 + 0.15 * sin(uTime * 0.9 + uSeed * 7.0);

    vec3 dayCol = mix(vec3(1.0, 0.84, 0.44), vec3(1.0, 0.97, 0.82), vUv.y);
    vec3 nightCol = mix(vec3(0.42, 0.56, 1.0), vec3(0.76, 0.90, 1.0), vUv.y);
    vec3 col = mix(nightCol, dayCol, uDayFactor);

    float intensity = mix(0.32, 0.40, uDayFactor) * uBeamScale;
    float alpha = edgeX * fadeY * rays * shimmer * intensity;

    gl_FragColor = vec4(col, alpha);
  }
`;

const MOTES_VERTEX = `
  attribute float aPhase;
  attribute float aSpeed;
  attribute float aSize;
  attribute float aKind;
  uniform float uTime;
  uniform float uDayFactor;
  uniform float uPixelRatio;
  varying float vAlpha;
  varying float vKind;
  varying float vTwinkle;

  void main() {
    vKind = aKind;
    vec3 p = position;

    // Gentle drift: dust floats lazily down/across; fireflies wander slightly wider
    float driftRate = mix(0.42, 0.22, uDayFactor);
    p.x += sin(uTime * aSpeed * driftRate + aPhase) * mix(0.75, 0.45, uDayFactor);
    p.y += cos(uTime * aSpeed * 0.6 + aPhase * 1.3) * 0.35;
    p.z += sin(uTime * aSpeed * 0.5 + aPhase * 2.1) * 0.55;

    // Night fireflies twinkle; Day motes shimmer softly in sunbeams
    float twinkle = 0.55 + 0.45 * sin(uTime * (1.8 + aSpeed) + aPhase * 3.7);
    vTwinkle = twinkle;

    // Split visibility smoothly: half biased toward day motes, half toward night fireflies
    float isNightParticle = step(0.45, aKind);
    float phaseVis = mix(1.0 - uDayFactor, uDayFactor, 1.0 - isNightParticle);
    vAlpha = mix(0.32, 0.95, phaseVis) * twinkle;

    vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
    gl_PointSize = aSize * uPixelRatio * (18.0 / max(-mvPos.z, 1.0));
    gl_Position = projectionMatrix * mvPos;
  }
`;

const MOTES_FRAGMENT = `
  uniform float uDayFactor;
  varying float vAlpha;
  varying float vKind;
  varying float vTwinkle;

  void main() {
    float d = length(gl_PointCoord - vec2(0.5));
    if (d > 0.5) discard;
    float glow = smoothstep(0.5, 0.05, d);
    glow = pow(glow, 1.7);

    // Day: warm golden dust motes; Night: glowing lavender-violet & cyan fireflies
    vec3 dayColor = mix(vec3(1.0, 0.86, 0.48), vec3(1.0, 0.96, 0.78), vKind);
    vec3 nightCyan = vec3(0.46, 0.86, 1.0);
    vec3 nightViolet = vec3(0.76, 0.56, 1.0);
    vec3 nightColor = mix(nightViolet, nightCyan, fract(vKind * 3.7));

    vec3 col = mix(nightColor, dayColor, uDayFactor);
    gl_FragColor = vec4(col * (0.9 + 0.4 * vTwinkle), glow * vAlpha * 0.78);
  }
`;

interface GodRayBeamConfig {
  position: [number, number, number];
  rotation: [number, number, number];
  size: [number, number];
  seed: number;
}

const GOD_RAY_CONFIGS: GodRayBeamConfig[] = [
  { position: [6.0, 4.6, -2.5], rotation: [-0.24, -0.34, -0.58], size: [5.2, 14.0], seed: 0.4 },
  { position: [4.2, 5.1, -1.6], rotation: [-0.22, -0.28, -0.54], size: [5.6, 14.2], seed: 1.7 },
  { position: [7.4, 4.4, 0.2], rotation: [-0.20, -0.36, -0.60], size: [4.6, 13.0], seed: 2.9 },
  { position: [2.2, 5.4, -3.0], rotation: [-0.26, -0.24, -0.50], size: [4.4, 13.2], seed: 4.1 },
  { position: [5.2, 4.3, 1.4], rotation: [-0.18, -0.30, -0.55], size: [4.0, 12.4], seed: 5.3 },
];

function deterministicRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

interface DayNightLighting3DProps {
  dayFactorRef: React.MutableRefObject<number>;
  fxQuality: ArenaFxQuality;
  cycleProgress: number;
  starter?: boolean;
  compactGpu?: boolean;
}

export const DayNightLighting3D: React.FC<DayNightLighting3DProps> = ({
  dayFactorRef,
  fxQuality,
  cycleProgress,
  starter = false,
  compactGpu = false,
}) => {
  const mainLightRef = useRef<THREE.DirectionalLight>(null);
  const rimLightRef = useRef<THREE.DirectionalLight>(null);
  const ambientLightRef = useRef<THREE.AmbientLight>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight>(null);
  const centerPointRef = useRef<THREE.PointLight>(null);
  const leftLanternRef = useRef<THREE.PointLight>(null);
  const rightLanternRef = useRef<THREE.PointLight>(null);

  // Pre-allocated color pairs to prevent GC allocations inside useFrame
  const colors = useMemo(
    () => ({
      sunMain: new THREE.Color(starter ? '#fff0c4' : '#ffd89b'),
      moonMain: new THREE.Color('#7dd3fc'),
      moonIndigo: new THREE.Color('#6366f1'),
      moonBlended: starter
        ? new THREE.Color('#c4e0ff')
        : new THREE.Color('#7dd3fc').lerp(new THREE.Color('#6366f1'), 0.35),
      dayRim: new THREE.Color(starter ? '#ffe4a8' : '#f59e0b'),
      nightRim: new THREE.Color(starter ? '#8ea8e8' : '#818cf8'),
      dayAmbient: new THREE.Color(starter ? '#f7f0df' : '#ffe7c2'),
      nightAmbient: new THREE.Color(starter ? '#4b5e8a' : '#0b1024'),
      dayHemiSky: new THREE.Color(starter ? '#fff9e8' : '#ffe4b5'),
      nightHemiSky: new THREE.Color(starter ? '#7da4dc' : '#3b4cca'),
      dayHemiGround: new THREE.Color(starter ? '#9e8d70' : '#2a1d14'),
      nightHemiGround: new THREE.Color(starter ? '#2e3954' : '#070a18'),
      dayPoint: new THREE.Color(starter ? '#ffe094' : '#ffb85c'),
      nightPoint: new THREE.Color(starter ? '#c7d9f8' : '#38bdf8'),
    }),
    [starter],
  );

  const visibleBeamCount = compactGpu ? 0 : fxQuality === 'high' ? 5 : fxQuality === 'medium' ? 3 : 0;

  const godRayMaterials = useMemo(() => {
    return GOD_RAY_CONFIGS.slice(0, visibleBeamCount).map(
      (cfg) =>
        new THREE.ShaderMaterial({
          vertexShader: GOD_RAY_VERTEX,
          fragmentShader: GOD_RAY_FRAGMENT,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          uniforms: {
            uTime: { value: 0 },
            uDayFactor: { value: dayFactorRef.current },
            uSeed: { value: cfg.seed },
            uBeamScale: { value: starter ? 1.18 : 1.0 },
          },
        }),
    );
  }, [visibleBeamCount, dayFactorRef, starter]);

  useEffect(() => {
    return () => {
      godRayMaterials.forEach((m) => m.dispose());
    };
  }, [godRayMaterials]);

  // Atmospheric Dust Motes (Day) & Glowing Fireflies (Night)
  const particleCount = fxQuality === 'high' ? 160 : fxQuality === 'medium' ? 85 : 0;

  const { particleGeo, particleMat } = useMemo(() => {
    if (particleCount === 0) return { particleGeo: null, particleMat: null };

    const positions = new Float32Array(particleCount * 3);
    const phases = new Float32Array(particleCount);
    const speeds = new Float32Array(particleCount);
    const sizes = new Float32Array(particleCount);
    const kinds = new Float32Array(particleCount);

    for (let i = 0; i < particleCount; i++) {
      const rx = deterministicRand(i * 3 + 1);
      const ry = deterministicRand(i * 3 + 2);
      const rz = deterministicRand(i * 3 + 3);
      const rk = deterministicRand(i * 7 + 5);

      positions[i * 3] = (rx - 0.5) * 16.5;
      positions[i * 3 + 1] = 0.45 + ry * 3.8;
      positions[i * 3 + 2] = (rz - 0.5) * 9.5;
      phases[i] = rx * Math.PI * 2;
      speeds[i] = 0.5 + ry * 0.9;
      sizes[i] = 1.6 + rk * 2.4;
      kinds[i] = rk;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aKind', new THREE.BufferAttribute(kinds, 1));

    const mat = new THREE.ShaderMaterial({
      vertexShader: MOTES_VERTEX,
      fragmentShader: MOTES_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uDayFactor: { value: dayFactorRef.current },
        uPixelRatio: {
          value: typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1,
        },
      },
    });

    return { particleGeo: geo, particleMat: mat };
  }, [particleCount, dayFactorRef]);

  useEffect(() => {
    return () => {
      particleGeo?.dispose();
      particleMat?.dispose();
    };
  }, [particleGeo, particleMat]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const df = dayFactorRef.current;

    if (mainLightRef.current) {
      mainLightRef.current.color.lerpColors(colors.moonBlended, colors.sunMain, df);
      const dayStarterIntensity = CHRISTMAS_ARENA_THEME ? 1.92 : 2.65;
      mainLightRef.current.intensity = THREE.MathUtils.lerp(
        starter ? 2.05 : 1.42,
        starter ? dayStarterIntensity : 2.35,
        df,
      );
      // Subtle sun/moon arc across the sky using cycleProgress
      const arc = (Math.min(1, Math.max(0, cycleProgress)) - 0.5) * 2.2;
      mainLightRef.current.position.set(
        (starter ? 11 : 9) - arc,
        (starter ? 14 : 12) - Math.abs(arc) * 0.4,
        (starter ? -7 : 4) + arc * 0.5,
      );
    }

    if (rimLightRef.current) {
      rimLightRef.current.color.lerpColors(colors.nightRim, colors.dayRim, df);
      rimLightRef.current.intensity = THREE.MathUtils.lerp(starter ? 0.92 : 0.75, 0.52, df);
    }

    if (ambientLightRef.current) {
      ambientLightRef.current.color.lerpColors(colors.nightAmbient, colors.dayAmbient, df);
      ambientLightRef.current.intensity = THREE.MathUtils.lerp(
        starter ? 0.95 : 0.65,
        starter ? 0.68 : 0.44,
        df,
      );
    }

    if (hemiLightRef.current) {
      hemiLightRef.current.color.lerpColors(colors.nightHemiSky, colors.dayHemiSky, df);
      hemiLightRef.current.groundColor.lerpColors(colors.nightHemiGround, colors.dayHemiGround, df);
      hemiLightRef.current.intensity = THREE.MathUtils.lerp(
        starter ? 0.85 : 0.55,
        starter ? 0.82 : 0.68,
        df,
      );
    }

    if (centerPointRef.current) {
      centerPointRef.current.color.lerpColors(colors.nightPoint, colors.dayPoint, df);
      centerPointRef.current.intensity = THREE.MathUtils.lerp(starter ? 0.72 : 1.05, 0.78, df);
    }

    const lanternIntensity = starter && fxQuality !== 'low' ? THREE.MathUtils.lerp(2.6, 0.0, df) : 0;
    if (leftLanternRef.current) {
      leftLanternRef.current.intensity = lanternIntensity;
    }
    if (rightLanternRef.current) {
      rightLanternRef.current.intensity = lanternIntensity;
    }

    for (let i = 0; i < godRayMaterials.length; i++) {
      godRayMaterials[i].uniforms.uTime.value = t;
      godRayMaterials[i].uniforms.uDayFactor.value = df;
      if (starter && CHRISTMAS_ARENA_THEME) {
        // Keep upper-right corner glare-free on bright snowy Christmas arena
        godRayMaterials[i].uniforms.uBeamScale.value = THREE.MathUtils.lerp(0.32, 0.22, df);
      }
    }

    if (particleMat) {
      particleMat.uniforms.uTime.value = t;
      particleMat.uniforms.uDayFactor.value = df;
    }
  });

  return (
    <group>
      {/* Primary Sun / Moon Directional Light from upper-right */}
      <directionalLight
        ref={mainLightRef}
        position={starter ? [11, 14, -7] : [9, 12, 4]}
        intensity={2.35}
        color="#ffd89b"
        castShadow={fxQuality === 'high'}
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-bias={-0.0004}
        shadow-camera-left={-12}
        shadow-camera-right={12}
        shadow-camera-top={12}
        shadow-camera-bottom={-12}
        shadow-camera-near={1}
        shadow-camera-far={34}
      />

      {/* Opposite Rim Light */}
      <directionalLight ref={rimLightRef} position={[-8, 6, -5]} intensity={0.52} color="#f59e0b" />

      {/* Ambient & Hemisphere Fill */}
      <ambientLight ref={ambientLightRef} intensity={0.44} color="#ffe7c2" />
      <hemisphereLight
        ref={hemiLightRef}
        color="#ffe4b5"
        groundColor="#2a1d14"
        intensity={0.68}
      />

      {/* Subtle Arena Center Glow Light */}
      <pointLight
        ref={centerPointRef}
        position={[0, 4.2, 0.2]}
        intensity={0.78}
        distance={18}
        decay={1.8}
        color="#ffb85c"
      />

      {/* Warm Golden Temple Flank Lanterns (Night Mode accents) */}
      {starter && fxQuality !== 'low' && !compactGpu && (
        <>
          <pointLight
            ref={leftLanternRef}
            position={[-6.4, 2.35, -1.7]}
            intensity={0}
            distance={15}
            decay={1.6}
            color="#ffba66"
          />
          <pointLight
            ref={rightLanternRef}
            position={[6.4, 2.35, 1.25]}
            intensity={0}
            distance={15}
            decay={1.6}
            color="#ffba66"
          />
        </>
      )}

      {/* Volumetric Sunbeam / Moonbeam God-Ray Planes */}
      {godRayMaterials.map((mat, idx) => {
        const cfg = GOD_RAY_CONFIGS[idx];
        return (
          <mesh
            key={cfg.seed}
            position={cfg.position}
            rotation={cfg.rotation}
            material={mat}
          >
            <planeGeometry args={cfg.size} />
          </mesh>
        );
      })}

      {/* Floating Dust Motes (Day) & Glowing Fireflies (Night) */}
      {particleGeo && particleMat && <points geometry={particleGeo} material={particleMat} />}
    </group>
  );
};
