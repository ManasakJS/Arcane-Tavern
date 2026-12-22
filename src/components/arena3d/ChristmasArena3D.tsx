import React, { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CHRISTMAS_REAR_CLIFF_Z } from './christmasArenaConfig';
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

interface TreeSpec {
  pos: [number, number, number];
  scale: number;
  rotY: number;
  highFxOnly?: boolean;
}

interface GiftSpec {
  pos: [number, number, number];
  size: [number, number, number];
  rotY: number;
  boxColor: 'red' | 'green' | 'blue';
  highFxOnly?: boolean;
}

interface SnowmanSpec {
  pos: [number, number, number];
  scale: number;
  rotY: number;
}

interface CandyCaneSpec {
  pos: [number, number, number];
  rotY: number;
  tiltZ: number;
  scale: number;
  highFxOnly?: boolean;
}

const ICEBERGS: readonly IcebergSpec[] = [
  // Rear-left glacial mountains flanking the carved vista opening
  { pos: [-8.6, -0.35, -5.55], scale: [1.55, 1.95, 1.35], rotY: 0.35 },
  { pos: [-6.75, -0.42, -5.35], scale: [1.05, 1.28, 0.95], rotY: 1.1 },
  // Rear-right glacial mountains flanking the carved vista opening
  { pos: [8.7, -0.35, -5.65], scale: [1.62, 2.05, 1.4], rotY: -0.42 },
  { pos: [6.8, -0.42, -5.3], scale: [1.02, 1.22, 0.92], rotY: -1.15 },
  // Outer mid-flank glacial formations
  { pos: [-10.15, -0.38, -2.15], scale: [1.28, 1.52, 1.15], rotY: 0.8, highFxOnly: true },
  { pos: [10.2, -0.38, -2.35], scale: [1.25, 1.48, 1.12], rotY: -0.75, highFxOnly: true },
  // Cute floating ice floes in the frozen side canals
  { pos: [-7.7, -0.14, 0.12], scale: [0.62, 0.24, 0.54], rotY: 0.5 },
  { pos: [7.85, -0.14, 0.24], scale: [0.58, 0.22, 0.52], rotY: -0.6 },
];

const TREES: readonly TreeSpec[] = [
  { pos: [-7.35, -0.16, -3.15], scale: 1.08, rotY: 0.3 },
  { pos: [-8.35, -0.16, -2.25], scale: 0.86, rotY: 1.4, highFxOnly: true },
  { pos: [-7.85, -0.16, 2.95], scale: 1.12, rotY: 0.9 },
  { pos: [7.55, -0.16, -3.25], scale: 1.05, rotY: -0.4 },
  { pos: [8.45, -0.16, -2.35], scale: 0.84, rotY: -1.3, highFxOnly: true },
  { pos: [8.05, -0.16, 2.85], scale: 1.1, rotY: -0.8 },
  { pos: [-9.2, -0.16, 1.85], scale: 0.92, rotY: 2.1, highFxOnly: true },
  { pos: [9.25, -0.16, 1.95], scale: 0.9, rotY: -2.0, highFxOnly: true },
];

const SNOWMEN: readonly SnowmanSpec[] = [
  { pos: [-6.7, -0.16, 2.25], scale: 0.95, rotY: 0.55 },
  { pos: [6.85, -0.16, -2.55], scale: 0.88, rotY: -0.7 },
];

const GIFTS: readonly GiftSpec[] = [
  { pos: [-6.85, -0.02, -2.55], size: [0.34, 0.3, 0.34], rotY: 0.35, boxColor: 'red' },
  { pos: [-7.25, -0.05, -2.25], size: [0.26, 0.22, 0.26], rotY: -0.45, boxColor: 'green' },
  { pos: [-7.2, -0.02, 3.45], size: [0.36, 0.3, 0.32], rotY: 0.5, boxColor: 'blue' },
  { pos: [-7.55, -0.05, 3.65], size: [0.25, 0.24, 0.25], rotY: -0.25, boxColor: 'red', highFxOnly: true },
  { pos: [7.15, -0.02, 3.35], size: [0.35, 0.28, 0.35], rotY: -0.4, boxColor: 'red' },
  { pos: [7.55, -0.05, 3.55], size: [0.26, 0.24, 0.26], rotY: 0.3, boxColor: 'green', highFxOnly: true },
  { pos: [7.15, -0.03, -2.85], size: [0.3, 0.26, 0.3], rotY: 0.65, boxColor: 'blue', highFxOnly: true },
];

const CANDY_CANES: readonly CandyCaneSpec[] = [
  { pos: [-6.35, -0.16, 3.45], rotY: 0.4, tiltZ: 0.12, scale: 0.9 },
  { pos: [6.42, -0.16, 3.35], rotY: -0.5, tiltZ: -0.12, scale: 0.9 },
  { pos: [-6.45, -0.16, -3.55], rotY: 0.8, tiltZ: 0.1, scale: 0.82, highFxOnly: true },
  { pos: [6.5, -0.16, -3.55], rotY: -0.8, tiltZ: -0.1, scale: 0.82, highFxOnly: true },
];

const LANTERNS: readonly [number, number, number][] = [
  [-6.45, -0.16, -1.95],
  [6.55, -0.16, 2.05],
];

const CLIFF_SNOW_MOUNDS: readonly { x: number; sx: number; sy: number; sz: number; zOff: number }[] = [
  { x: -9.6, sx: 1.65, sy: 0.28, sz: 0.64, zOff: -0.04 },
  { x: -7.5, sx: 1.8, sy: 0.28, sz: 0.66, zOff: 0.03 },
  { x: -5.2, sx: 1.85, sy: 0.22, sz: 0.56, zOff: -0.02 },
  { x: -2.8, sx: 1.9, sy: 0.19, sz: 0.52, zOff: 0.02 },
  { x: -0.4, sx: 1.95, sy: 0.18, sz: 0.5, zOff: -0.02 },
  { x: 2.1, sx: 1.9, sy: 0.19, sz: 0.52, zOff: 0.02 },
  { x: 4.6, sx: 1.85, sy: 0.22, sz: 0.56, zOff: -0.02 },
  { x: 7.1, sx: 1.8, sy: 0.28, sz: 0.66, zOff: 0.03 },
  { x: 9.4, sx: 1.7, sy: 0.28, sz: 0.64, zOff: -0.04 },
];

const CLIFF_ICICLES: readonly { x: number; len: number; rad: number }[] = [
  { x: -8.4, len: 0.62, rad: 0.11 },
  { x: -6.9, len: 0.48, rad: 0.09 },
  { x: -5.3, len: 0.56, rad: 0.1 },
  { x: -3.7, len: 0.44, rad: 0.085 },
  { x: -2.1, len: 0.52, rad: 0.095 },
  { x: -0.6, len: 0.42, rad: 0.08 },
  { x: 1.1, len: 0.54, rad: 0.095 },
  { x: 2.7, len: 0.46, rad: 0.085 },
  { x: 4.3, len: 0.58, rad: 0.1 },
  { x: 5.9, len: 0.49, rad: 0.09 },
  { x: 7.4, len: 0.6, rad: 0.105 },
  { x: 8.8, len: 0.5, rad: 0.095 },
];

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

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  );
}

const DAY_SNOW = new THREE.Color('#f4f9ff');
const NIGHT_SNOW = new THREE.Color('#8ca8d4');
const DAY_ICE = new THREE.Color('#8cdbf5');
const NIGHT_ICE = new THREE.Color('#3b6ea6');
const DAY_ICE_DEEP = new THREE.Color('#4fa8d6');
const NIGHT_ICE_DEEP = new THREE.Color('#1d4473');
const DAY_PINE = new THREE.Color('#1e6b43');
const NIGHT_PINE = new THREE.Color('#103828');

export const ChristmasArena3D: React.FC<ChristmasArena3DProps> = ({
  dayFactorRef,
  fxQuality,
}) => {
  const highFx = fxQuality === 'high';
  const reducedMotion = useMemo(() => prefersReducedMotion(), []);
  const snowCount = reducedMotion || fxQuality === 'low' ? 0 : highFx ? 220 : 90;

  const snowmanRefs = useRef<Array<THREE.Group | null>>([]);
  const snowPointsRef = useRef<THREE.Points | null>(null);

  // Shared geometries & materials — all explicitly disposed on unmount.
  const resources = useMemo(() => {
    const geometries = {
      // Icebergs (flat-shaded faceted low-poly peaks)
      icePeakMain: new THREE.ConeGeometry(1.0, 2.2, 6),
      icePeakSide: new THREE.ConeGeometry(0.68, 1.45, 5),
      iceBase: new THREE.DodecahedronGeometry(0.95, 0),
      iceCap: new THREE.ConeGeometry(0.48, 0.72, 6),
      icicle: new THREE.ConeGeometry(1, 1, 5),
      // Cliff snow mound
      snowMound: new THREE.SphereGeometry(0.65, 10, 8),
      // Christmas tree
      trunk: new THREE.CylinderGeometry(0.11, 0.16, 0.45, 7),
      pineLow: new THREE.ConeGeometry(0.72, 0.92, 8),
      pineMid: new THREE.ConeGeometry(0.56, 0.82, 8),
      pineTop: new THREE.ConeGeometry(0.38, 0.68, 8),
      snowCapLow: new THREE.ConeGeometry(0.58, 0.34, 8),
      snowCapMid: new THREE.ConeGeometry(0.43, 0.3, 8),
      snowCapTop: new THREE.ConeGeometry(0.28, 0.28, 8),
      star: new THREE.OctahedronGeometry(0.15, 0),
      ornament: new THREE.SphereGeometry(0.065, 8, 8),
      // Snowman
      snowBodyBot: new THREE.SphereGeometry(0.34, 12, 10),
      snowBodyMid: new THREE.SphereGeometry(0.24, 12, 10),
      snowHead: new THREE.SphereGeometry(0.17, 12, 10),
      carrot: new THREE.ConeGeometry(0.036, 0.16, 6),
      coal: new THREE.SphereGeometry(0.022, 6, 6),
      scarf: new THREE.TorusGeometry(0.175, 0.042, 6, 12),
      hatBrim: new THREE.CylinderGeometry(0.17, 0.17, 0.03, 10),
      hatTop: new THREE.CylinderGeometry(0.11, 0.12, 0.19, 10),
      // Gifts
      giftBox: new THREE.BoxGeometry(1, 1, 1),
      giftRibbonX: new THREE.BoxGeometry(1.04, 1.03, 0.18),
      giftRibbonZ: new THREE.BoxGeometry(0.18, 1.03, 1.04),
      giftBow: new THREE.TorusGeometry(0.12, 0.035, 6, 10),
      // Candy cane
      caneShaft: new THREE.CylinderGeometry(0.045, 0.045, 0.68, 8),
      caneHook: new THREE.TorusGeometry(0.12, 0.045, 8, 12, Math.PI),
      // Lantern
      lampPost: new THREE.CylinderGeometry(0.045, 0.065, 1.15, 7),
      lampBase: new THREE.CylinderGeometry(0.14, 0.18, 0.14, 7),
      lampCap: new THREE.ConeGeometry(0.18, 0.14, 6),
      lampGlass: new THREE.CylinderGeometry(0.11, 0.09, 0.24, 6),
    };

    const materials = {
      snow: new THREE.MeshStandardMaterial({
        color: DAY_SNOW.clone(),
        roughness: 0.88,
        metalness: 0.02,
        flatShading: true,
      }),
      iceLight: new THREE.MeshStandardMaterial({
        color: DAY_ICE.clone(),
        roughness: 0.24,
        metalness: 0.12,
        flatShading: true,
        transparent: true,
        opacity: 0.92,
      }),
      iceDeep: new THREE.MeshStandardMaterial({
        color: DAY_ICE_DEEP.clone(),
        roughness: 0.3,
        metalness: 0.16,
        flatShading: true,
      }),
      icicle: new THREE.MeshStandardMaterial({
        color: '#b8eeff',
        roughness: 0.16,
        metalness: 0.15,
        flatShading: true,
        transparent: true,
        opacity: 0.82,
      }),
      pine: new THREE.MeshStandardMaterial({
        color: DAY_PINE.clone(),
        roughness: 0.82,
        metalness: 0.02,
        flatShading: true,
      }),
      wood: new THREE.MeshStandardMaterial({
        color: '#5b3922',
        roughness: 0.9,
        flatShading: true,
      }),
      starGold: new THREE.MeshStandardMaterial({
        color: '#ffd65c',
        emissive: new THREE.Color('#ffba2e'),
        emissiveIntensity: 0.55,
        roughness: 0.25,
        metalness: 0.6,
        flatShading: true,
      }),
      bulbRed: new THREE.MeshStandardMaterial({
        color: '#ff4258',
        emissive: new THREE.Color('#ff2942'),
        emissiveIntensity: 0.5,
        roughness: 0.25,
      }),
      bulbGold: new THREE.MeshStandardMaterial({
        color: '#ffe27a',
        emissive: new THREE.Color('#ffbf3b'),
        emissiveIntensity: 0.55,
        roughness: 0.25,
      }),
      bulbCyan: new THREE.MeshStandardMaterial({
        color: '#6ce8ff',
        emissive: new THREE.Color('#3ad5ff'),
        emissiveIntensity: 0.45,
        roughness: 0.25,
      }),
      scarfRed: new THREE.MeshStandardMaterial({
        color: '#d92638',
        roughness: 0.72,
      }),
      carrotOrange: new THREE.MeshStandardMaterial({
        color: '#f97316',
        roughness: 0.65,
      }),
      coalDark: new THREE.MeshStandardMaterial({
        color: '#1e2430',
        roughness: 0.8,
      }),
      giftRed: new THREE.MeshStandardMaterial({ color: '#d62839', roughness: 0.5 }),
      giftGreen: new THREE.MeshStandardMaterial({ color: '#1b8a5a', roughness: 0.5 }),
      giftBlue: new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.5 }),
      ribbonGold: new THREE.MeshStandardMaterial({
        color: '#facc15',
        roughness: 0.35,
        metalness: 0.45,
      }),
      candyWhite: new THREE.MeshStandardMaterial({ color: '#fff7f7', roughness: 0.35 }),
      ironDark: new THREE.MeshStandardMaterial({
        color: '#2c3545',
        roughness: 0.45,
        metalness: 0.65,
      }),
      lanternGlow: new THREE.MeshStandardMaterial({
        color: '#fff1c1',
        emissive: new THREE.Color('#ffb84d'),
        emissiveIntensity: 0.75,
        roughness: 0.2,
      }),
    };

    return { geometries, materials };
  }, []);

  // Falling 3D snow particle system
  const snowParticles = useMemo(() => {
    if (snowCount === 0) return null;
    const positions = new Float32Array(snowCount * 3);
    const seeds = new Float32Array(snowCount * 3); // [speed, phase, drift]
    for (let i = 0; i < snowCount; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * 24;
      positions[i * 3 + 1] = Math.random() * 9.5;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 14 - 0.8;
      seeds[i * 3] = 0.55 + Math.random() * 0.75;
      seeds[i * 3 + 1] = Math.random() * Math.PI * 2;
      seeds[i * 3 + 2] = 0.22 + Math.random() * 0.35;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const texture = createSnowflakeTexture();
    const material = new THREE.PointsMaterial({
      size: 0.24,
      map: texture ?? undefined,
      color: '#ffffff',
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    return { geometry, material, texture, seeds };
  }, [snowCount]);

  useEffect(() => {
    return () => {
      Object.values(resources.geometries).forEach((g) => g.dispose());
      Object.values(resources.materials).forEach((m) => m.dispose());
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

    // Day/Night palette sync for snow, icebergs, pine foliage, and warm festive lights
    resources.materials.snow.color.copy(NIGHT_SNOW).lerp(DAY_SNOW, df);
    resources.materials.iceLight.color.copy(NIGHT_ICE).lerp(DAY_ICE, df);
    resources.materials.iceDeep.color.copy(NIGHT_ICE_DEEP).lerp(DAY_ICE_DEEP, df);
    resources.materials.pine.color.copy(NIGHT_PINE).lerp(DAY_PINE, df);

    const twinkleA = 0.75 + 0.25 * Math.sin(t * 2.8);
    const twinkleB = 0.75 + 0.25 * Math.sin(t * 3.3 + 2.1);
    const twinkleC = 0.75 + 0.25 * Math.sin(t * 2.4 + 4.2);
    const nightBoost = THREE.MathUtils.lerp(0.38, 1.55, nightWeight);

    resources.materials.starGold.emissiveIntensity = nightBoost * (0.85 + 0.15 * twinkleA);
    resources.materials.bulbRed.emissiveIntensity = nightBoost * twinkleA;
    resources.materials.bulbGold.emissiveIntensity = nightBoost * twinkleB;
    resources.materials.bulbCyan.emissiveIntensity = nightBoost * twinkleC;
    resources.materials.lanternGlow.emissiveIntensity = THREE.MathUtils.lerp(0.45, 2.1, nightWeight);

    // Cute gentle idle sway for snowmen
    if (!reducedMotion) {
      for (let i = 0; i < snowmanRefs.current.length; i += 1) {
        const group = snowmanRefs.current[i];
        if (!group) continue;
        group.rotation.z = Math.sin(t * 1.65 + i * 2.3) * 0.045;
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
        arr[idx] += Math.sin(t * 0.85 + phase) * drift * clampedDelta;
        if (arr[idx + 1] < -0.3) {
          arr[idx + 1] = 9.2;
          arr[idx] = ((i * 1.6180339) % 1 - 0.5) * 24;
        }
      }
      attr.needsUpdate = true;
      snowParticles.material.opacity = THREE.MathUtils.lerp(0.68, 0.86, df);
    }
  });

  const visibleIcebergs = useMemo(
    () => ICEBERGS.filter((item) => highFx || !item.highFxOnly),
    [highFx],
  );
  const visibleTrees = useMemo(
    () => TREES.filter((item) => highFx || !item.highFxOnly),
    [highFx],
  );
  const visibleGifts = useMemo(
    () => GIFTS.filter((item) => highFx || !item.highFxOnly),
    [highFx],
  );
  const visibleCandyCanes = useMemo(
    () => CANDY_CANES.filter((item) => highFx || !item.highFxOnly),
    [highFx],
  );

  const { geometries: G, materials: M } = resources;

  return (
    <group name="christmas-arena-3d">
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

      {/* Cute Stylized Low-Poly 3D Icebergs (ภูเขาน้ำแข็ง) */}
      {visibleIcebergs.map((berg, idx) => (
        <group
          key={`iceberg-${idx}`}
          position={berg.pos}
          rotation={[0, berg.rotY, 0]}
          scale={berg.scale}
        >
          {/* Broad glacial base */}
          <mesh
            geometry={G.iceBase}
            material={M.iceDeep}
            position={[0, 0.25, 0]}
            scale={[1.15, 0.55, 1.0]}
            castShadow={highFx}
            receiveShadow
          />
          {/* Main faceted ice peak */}
          <mesh
            geometry={G.icePeakMain}
            material={M.iceLight}
            position={[0, 1.15, 0]}
            castShadow={highFx}
            receiveShadow
          />
          {/* Snow cap on main peak */}
          <mesh
            geometry={G.iceCap}
            material={M.snow}
            position={[0, 1.96, 0]}
            receiveShadow
          />
          {/* Secondary companion ice spire */}
          <mesh
            geometry={G.icePeakSide}
            material={M.iceLight}
            position={[0.72, 0.72, 0.24]}
            rotation={[0.06, 0.6, -0.08]}
            castShadow={highFx}
            receiveShadow
          />
          <mesh
            geometry={G.icePeakSide}
            material={M.iceDeep}
            position={[-0.65, 0.58, -0.18]}
            rotation={[-0.05, -0.8, 0.1]}
            scale={[0.82, 0.85, 0.82]}
            receiveShadow
          />
        </group>
      ))}

      {/* Cute Decorated Christmas Pine Trees */}
      {visibleTrees.map((tree, idx) => (
        <group
          key={`xmas-tree-${idx}`}
          position={tree.pos}
          rotation={[0, tree.rotY, 0]}
          scale={tree.scale}
        >
          <mesh geometry={G.trunk} material={M.wood} position={[0, 0.22, 0]} castShadow={highFx} />
          {/* Tier 1 */}
          <mesh geometry={G.pineLow} material={M.pine} position={[0, 0.78, 0]} castShadow={highFx} receiveShadow />
          <mesh geometry={G.snowCapLow} material={M.snow} position={[0, 1.09, 0]} receiveShadow />
          {/* Tier 2 */}
          <mesh geometry={G.pineMid} material={M.pine} position={[0, 1.28, 0]} castShadow={highFx} receiveShadow />
          <mesh geometry={G.snowCapMid} material={M.snow} position={[0, 1.56, 0]} receiveShadow />
          {/* Tier 3 */}
          <mesh geometry={G.pineTop} material={M.pine} position={[0, 1.72, 0]} castShadow={highFx} receiveShadow />
          <mesh geometry={G.snowCapTop} material={M.snow} position={[0, 1.94, 0]} receiveShadow />
          {/* Glowing Golden Star */}
          <mesh geometry={G.star} material={M.starGold} position={[0, 2.15, 0]} rotation={[0, Math.PI / 4, 0]} />
          {/* Twinkling Ornaments / Fairy Lights */}
          <mesh geometry={G.ornament} material={M.bulbRed} position={[0.45, 0.68, 0.25]} />
          <mesh geometry={G.ornament} material={M.bulbGold} position={[-0.44, 0.72, 0.26]} />
          <mesh geometry={G.ornament} material={M.bulbCyan} position={[0.04, 0.68, 0.54]} />
          <mesh geometry={G.ornament} material={M.bulbGold} position={[0.32, 1.18, 0.24]} />
          <mesh geometry={G.ornament} material={M.bulbRed} position={[-0.31, 1.22, 0.22]} />
          <mesh geometry={G.ornament} material={M.bulbCyan} position={[0.16, 1.62, 0.18]} />
        </group>
      ))}

      {/* Cute Idle-Swaying 3D Snowmen */}
      {SNOWMEN.map((sm, idx) => (
        <group
          key={`snowman-${idx}`}
          ref={(el) => {
            snowmanRefs.current[idx] = el;
          }}
          position={sm.pos}
          rotation={[0, sm.rotY, 0]}
          scale={sm.scale}
        >
          <mesh geometry={G.snowBodyBot} material={M.snow} position={[0, 0.3, 0]} castShadow={highFx} receiveShadow />
          <mesh geometry={G.snowBodyMid} material={M.snow} position={[0, 0.74, 0]} castShadow={highFx} receiveShadow />
          <mesh geometry={G.snowHead} material={M.snow} position={[0, 1.07, 0]} castShadow={highFx} receiveShadow />
          {/* Red Scarf */}
          <mesh geometry={G.scarf} material={M.scarfRed} position={[0, 0.93, 0]} rotation={[Math.PI / 2, 0, 0]} />
          {/* Carrot Nose & Coal Eyes */}
          <mesh geometry={G.carrot} material={M.carrotOrange} position={[0, 1.06, 0.2]} rotation={[Math.PI / 2, 0, 0]} />
          <mesh geometry={G.coal} material={M.coalDark} position={[-0.06, 1.11, 0.145]} />
          <mesh geometry={G.coal} material={M.coalDark} position={[0.06, 1.11, 0.145]} />
          <mesh geometry={G.coal} material={M.coalDark} position={[0, 0.78, 0.23]} />
          <mesh geometry={G.coal} material={M.coalDark} position={[0, 0.67, 0.24]} />
          {/* Top Hat */}
          <mesh geometry={G.hatBrim} material={M.coalDark} position={[0, 1.22, 0]} />
          <mesh geometry={G.hatTop} material={M.coalDark} position={[0, 1.32, 0]} />
          <mesh geometry={G.scarf} material={M.scarfRed} position={[0, 1.245, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[0.68, 0.68, 0.65]} />
        </group>
      ))}

      {/* Wrapped Gift Boxes */}
      {visibleGifts.map((gift, idx) => {
        const boxMat =
          gift.boxColor === 'red'
            ? M.giftRed
            : gift.boxColor === 'green'
              ? M.giftGreen
              : M.giftBlue;
        return (
          <group
            key={`gift-${idx}`}
            position={gift.pos}
            rotation={[0, gift.rotY, 0]}
            scale={gift.size}
          >
            <mesh geometry={G.giftBox} material={boxMat} castShadow={highFx} receiveShadow />
            <mesh geometry={G.giftRibbonX} material={M.ribbonGold} />
            <mesh geometry={G.giftRibbonZ} material={M.ribbonGold} />
            <mesh geometry={G.giftBow} material={M.ribbonGold} position={[0, 0.56, 0]} rotation={[0, 0.6, 0]} />
          </group>
        );
      })}

      {/* Candy Canes */}
      {visibleCandyCanes.map((cane, idx) => (
        <group
          key={`candy-cane-${idx}`}
          position={cane.pos}
          rotation={[0, cane.rotY, cane.tiltZ]}
          scale={cane.scale}
        >
          <mesh geometry={G.caneShaft} material={M.candyWhite} position={[0, 0.34, 0]} />
          <mesh geometry={G.caneHook} material={M.scarfRed} position={[0.12, 0.68, 0]} />
          <mesh geometry={G.scarf} material={M.scarfRed} position={[0, 0.2, 0]} rotation={[Math.PI / 2, 0.2, 0]} scale={[0.28, 0.28, 0.65]} />
          <mesh geometry={G.scarf} material={M.scarfRed} position={[0, 0.44, 0]} rotation={[Math.PI / 2, 0.2, 0]} scale={[0.28, 0.28, 0.65]} />
        </group>
      ))}

      {/* Warm Festive Lantern Posts */}
      {LANTERNS.map((pos, idx) => (
        <group key={`xmas-lantern-${idx}`} position={pos}>
          <mesh geometry={G.lampBase} material={M.ironDark} position={[0, 0.07, 0]} />
          <mesh geometry={G.lampPost} material={M.ironDark} position={[0, 0.64, 0]} castShadow={highFx} />
          <mesh geometry={G.lampGlass} material={M.lanternGlow} position={[0, 1.3, 0]} />
          <mesh geometry={G.lampCap} material={M.ironDark} position={[0, 1.47, 0]} />
        </group>
      ))}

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
