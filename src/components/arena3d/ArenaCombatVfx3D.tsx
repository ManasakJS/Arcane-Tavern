import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { CardColor, PlayerId, StatusKind } from '@/engine/types';
import { vfxBus } from '@/vfx/vfxBus';
import { vfxClock } from '@/vfx/vfxClock';
import type { Point, VfxCommand, VfxElement } from '@/vfx/types';
import { ARENA_SURFACE_Y } from './arenaSlotCoords';
import type { ArenaFxQuality } from './FieldBiomeTerrain3D';
import {
  AOE_WAVE_FRAGMENT,
  COMBAT_QUAD_VERTEX,
  computeCrowdOpacityScale,
  DECAL_FRAGMENT,
  fillLightningSegments,
  isRecentStrikeDuplicate,
  PILLAR_FRAGMENT,
  recordRecentStrike,
  resolveAoeWaveLayout,
  resolveAuraProfile,
  resolveBuffPalette,
  resolveDamageTier,
  resolveHealPalette,
  resolveProjectileStyle,
  resolveScarDuration,
  resolveScarMode,
  resolveStrikePaletteFromColor,
  resolveStrikePaletteFromElement,
  screenToArenaGround,
  SHIELD_DOME_FRAGMENT,
  SHIELD_DOME_VERTEX,
  SHOCKWAVE_FRAGMENT,
  SLASH_FRAGMENT,
  SUPPORT_RING_FRAGMENT,
  type AuraKind,
  type ProjectileStyle,
  type RecentStrikeRecord,
  type StrikePalette,
} from './combatVfxShaders';

export {
  resolveDamageTier,
  resolveStrikePaletteFromColor,
  resolveStrikePaletteFromElement,
  screenToArenaGround,
  type StrikePalette,
};

export interface ArenaCombatVfx3DProps {
  fxQuality: ArenaFxQuality;
}

// Pre-allocated zero-GC pool capacities
const MAX_STRIKES = 6;
const MAX_PROJECTILES = 6;
const MAX_BOLTS = 4;
const BOLT_MAX_VERTS = 48; // 10 trunk segments (20 verts) + up to 4×2 branch segments (16 verts) + margin
const MAX_WAVES = 3;
const MAX_AURAS = 8;
const MAX_SHARED_LIGHTS = 4; // R10: 4 shared dynamic pointLights replace 19 dedicated pool lights

interface SharedLightRequest {
  intensity: number;
  x: number;
  y: number;
  z: number;
  distance: number;
  color: THREE.Color;
}

const TOTAL_SPARKS = 144; // Shared bouncing HDR sparks & trail particles
const TOTAL_DEBRIS = 96;  // 3D tumbling shatter shards
const TOTAL_MOTES = 112;  // Spiraling ascending heal / burn / reanimate motes

interface StrikeSlot {
  active: boolean;
  age: number;
  strikeDuration: number;
  decalDuration: number;
  x: number;
  z: number;
  yaw: number;
  scale: number;
  heavy: boolean;
  lightBoost: number;
  scarWispAcc: number;
  scarMode: number;
  palette: StrikePalette;
  midColor: THREE.Color;
}

interface ProjectileSlot {
  active: boolean;
  age: number;
  duration: number;
  fromX: number;
  fromZ: number;
  toX: number;
  toZ: number;
  arcHeight: number;
  trailAcc: number;
  style: ProjectileStyle;
  palette: StrikePalette;
  midColor: THREE.Color;
}

interface BoltSlot {
  active: boolean;
  age: number;
  duration: number;
  fromX: number;
  fromZ: number;
  toX: number;
  toZ: number;
  branches: number;
  seed: number;
  flickerAcc: number;
  coreColor: THREE.Color;
}

interface WaveSlot {
  active: boolean;
  age: number;
  duration: number;
  centerX: number;
  centerZ: number;
  width: number;
  depth: number;
  directionZ: number;
  sparkAcc: number;
  palette: StrikePalette;
  midColor: THREE.Color;
}

interface AuraSlot {
  active: boolean;
  kind: AuraKind;
  age: number;
  duration: number;
  x: number;
  z: number;
  ringScale: number;
  pillarHeight: number;
  hasPillar: boolean;
  hasDome: boolean;
  midColor: THREE.Color;
}

interface SparkParticle {
  active: boolean;
  age: number;
  life: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  gravity: number;
  color: THREE.Color;
}

interface DebrisParticle {
  active: boolean;
  age: number;
  life: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  vrx: number;
  vry: number;
  vrz: number;
  sx: number;
  sy: number;
  sz: number;
  color: THREE.Color;
}

interface MoteParticle {
  active: boolean;
  age: number;
  life: number;
  cx: number;
  cz: number;
  y: number;
  vy: number;
  radius: number;
  angle: number;
  omega: number;
  size: number;
  color: THREE.Color;
}

const TMP_DUMMY = new THREE.Object3D();

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  );
}

interface DevCombatVfxHarness {
  play: (
    type:
      | 'COLOR_STRIKE'
      | 'IMPACT_BURST'
      | 'PROJECTILE'
      | 'LIGHTNING_BOLT'
      | 'AOE_WAVE'
      | 'DEATH_SHATTER'
      | 'CARD_BURN'
      | 'REANIMATE_RISE'
      | 'HEAL_MOTES'
      | 'BUFF_RING'
      | 'ARMOR_SHIELD'
      | 'STATUS_PROC'
      | 'BLIZZARD_FREEZE'
      | 'DELUGE_WET'
      | 'INFERNO_BURN'
      | 'BURN_COMBUSTION',
    opts?: {
      element?: VfxElement;
      color?: CardColor;
      damage?: number;
      side?: PlayerId | 'ALL_ENEMIES' | 'BOTH';
      status?: StatusKind;
    },
  ) => void;
  showcase: () => void;
  clear: () => void;
}

declare global {
  interface Window {
    __testCombatVfx?: DevCombatVfxHarness;
  }
}

export const ArenaCombatVfx3D: React.FC<ArenaCombatVfx3DProps> = ({ fxQuality }) => {
  const { camera, gl } = useThree();
  const highFx = fxQuality === 'high';
  const reducedMotion = useMemo(() => prefersReducedMotion(), []);

  // --- Pools ---
  const strikesRef = useRef<StrikeSlot[]>(
    Array.from({ length: MAX_STRIKES }, () => ({
      active: false,
      age: 0,
      strikeDuration: 0.62,
      decalDuration: 0.9,
      x: 0,
      z: 0,
      yaw: 0,
      scale: 1,
      heavy: false,
      lightBoost: 1,
      scarWispAcc: 0,
      scarMode: 3,
      palette: resolveStrikePaletteFromElement('fire'),
      midColor: new THREE.Color('#ff7b29'),
    })),
  );
  const nextStrikeRef = useRef(0);

  const projectilesRef = useRef<ProjectileSlot[]>(
    Array.from({ length: MAX_PROJECTILES }, () => ({
      active: false,
      age: 0,
      duration: 0.34,
      fromX: 0,
      fromZ: 0,
      toX: 0,
      toZ: 0,
      arcHeight: 1.0,
      trailAcc: 0,
      style: 'arcane_bolt',
      palette: resolveStrikePaletteFromElement('fire'),
      midColor: new THREE.Color('#ff7b29'),
    })),
  );
  const nextProjectileRef = useRef(0);

  const boltsRef = useRef<BoltSlot[]>(
    Array.from({ length: MAX_BOLTS }, () => ({
      active: false,
      age: 0,
      duration: 0.34,
      fromX: 0,
      fromZ: 0,
      toX: 0,
      toZ: 0,
      branches: 3,
      seed: 1,
      flickerAcc: 0,
      coreColor: new THREE.Color('#7ce8ff'),
    })),
  );
  const nextBoltRef = useRef(0);

  const wavesRef = useRef<WaveSlot[]>(
    Array.from({ length: MAX_WAVES }, () => ({
      active: false,
      age: 0,
      duration: 0.68,
      centerX: 0,
      centerZ: 0,
      width: 11.4,
      depth: 4.4,
      directionZ: -1,
      sparkAcc: 0,
      palette: resolveStrikePaletteFromElement('fire'),
      midColor: new THREE.Color('#ff7b29'),
    })),
  );
  const nextWaveRef = useRef(0);

  const aurasRef = useRef<AuraSlot[]>(
    Array.from({ length: MAX_AURAS }, () => ({
      active: false,
      kind: 'buff',
      age: 0,
      duration: 0.95,
      x: 0,
      z: 0,
      ringScale: 1.1,
      pillarHeight: 1.6,
      hasPillar: false,
      hasDome: false,
      midColor: new THREE.Color('#ffe680'),
    })),
  );
  const nextAuraRef = useRef(0);

  const sparksRef = useRef<SparkParticle[]>(
    Array.from({ length: TOTAL_SPARKS }, () => ({
      active: false,
      age: 0,
      life: 0.55,
      x: 0,
      y: -20,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      size: 0.09,
      gravity: 14.5,
      color: new THREE.Color('#ff7b29'),
    })),
  );
  const nextSparkRef = useRef(0);

  const debrisRef = useRef<DebrisParticle[]>(
    Array.from({ length: TOTAL_DEBRIS }, () => ({
      active: false,
      age: 0,
      life: 0.85,
      x: 0,
      y: -20,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      rx: 0,
      ry: 0,
      rz: 0,
      vrx: 0,
      vry: 0,
      vrz: 0,
      sx: 0.14,
      sy: 0.14,
      sz: 0.14,
      color: new THREE.Color('#94a3b8'),
    })),
  );
  const nextDebrisRef = useRef(0);

  const motesRef = useRef<MoteParticle[]>(
    Array.from({ length: TOTAL_MOTES }, () => ({
      active: false,
      age: 0,
      life: 0.95,
      cx: 0,
      cz: 0,
      y: -20,
      vy: 1.6,
      radius: 0.55,
      angle: 0,
      omega: 3.5,
      size: 0.1,
      color: new THREE.Color('#4ade80'),
    })),
  );
  const nextMoteRef = useRef(0);

  // --- Scene object refs ---
  const shockMeshRefs = useRef<Array<THREE.Mesh | null>>([]);
  const decalMeshRefs = useRef<Array<THREE.Mesh | null>>([]);
  const slashMeshRefs = useRef<Array<THREE.Mesh | null>>([]);

  const projGroupRefs = useRef<Array<THREE.Group | null>>([]);
  const projCoreMeshRefs = useRef<Array<THREE.Mesh | null>>([]);
  const projHaloMeshRefs = useRef<Array<THREE.Mesh | null>>([]);

  const boltLineRefs = useRef<Array<THREE.LineSegments | null>>([]);
  const boltHaloLineRefs = useRef<Array<THREE.LineSegments | null>>([]);

  const waveMeshRefs = useRef<Array<THREE.Mesh | null>>([]);

  const auraRingRefs = useRef<Array<THREE.Mesh | null>>([]);
  const auraPillarRefs = useRef<Array<THREE.Mesh | null>>([]);
  const auraDomeRefs = useRef<Array<THREE.Mesh | null>>([]);

  // R10: 4 shared dynamic pointLights + zero-alloc candidate slots
  const sharedLightRefs = useRef<Array<THREE.PointLight | null>>([]);
  const lightSlotsRef = useRef<SharedLightRequest[]>(
    Array.from({ length: MAX_SHARED_LIGHTS }, () => ({
      intensity: 0,
      x: 0,
      y: ARENA_SURFACE_Y + 0.85,
      z: 0,
      distance: 4.8,
      color: new THREE.Color('#ffffff'),
    })),
  );
  // R1: Recent COLOR_STRIKE screen positions for IMPACT_BURST deduplication
  const recentStrikesRef = useRef<RecentStrikeRecord[]>([]);

  const sparksMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const debrisMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const motesMeshRef = useRef<THREE.InstancedMesh | null>(null);

  // --- Pre-allocated geometries & materials (100% disposed on unmount) ---
  const resources = useMemo(() => {
    const shockGeo = new THREE.PlaneGeometry(4.0, 4.0);
    const decalGeo = new THREE.PlaneGeometry(2.8, 2.8);
    const slashGeo = new THREE.CylinderGeometry(1.38, 1.38, 0.78, 24, 1, true, -Math.PI * 0.46, Math.PI * 0.92);
    const waveGeo = new THREE.PlaneGeometry(1, 1);
    const auraRingGeo = new THREE.PlaneGeometry(3.1, 3.1);
    const pillarGeo = new THREE.CylinderGeometry(0.68, 0.82, 1.0, 20, 1, true);
    const domeGeo = new THREE.SphereGeometry(1.02, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56);

    // Elemental 3D Projectile geometries (shared, zero per-frame alloc)
    const projSpearCoreGeo = new THREE.OctahedronGeometry(0.20, 1);
    projSpearCoreGeo.scale(0.85, 0.85, 2.35);
    const projSpearHaloGeo = new THREE.OctahedronGeometry(0.32, 1);
    projSpearHaloGeo.scale(0.95, 0.95, 2.6);

    const projMeteorCoreGeo = new THREE.DodecahedronGeometry(0.26, 1);
    const projMeteorHaloGeo = new THREE.SphereGeometry(0.40, 14, 12);

    const projIceLanceCoreGeo = new THREE.CylinderGeometry(0.012, 0.14, 1.05, 6);
    projIceLanceCoreGeo.rotateX(Math.PI * 0.5);
    const projIceLanceHaloGeo = new THREE.CylinderGeometry(0.02, 0.22, 1.18, 6);
    projIceLanceHaloGeo.rotateX(Math.PI * 0.5);

    const projVoidCoreGeo = new THREE.SphereGeometry(0.24, 14, 12);
    const projVoidHaloGeo = new THREE.SphereGeometry(0.38, 14, 12);

    // Instanced particle geometries
    const sparkGeo = new THREE.OctahedronGeometry(0.105, 0);
    const debrisGeo = new THREE.DodecahedronGeometry(0.13, 0);
    const moteGeo = new THREE.OctahedronGeometry(0.085, 0);
    // Elongated upward-pointing diamond prism so ascending Buff/Heal motes read clearly as "UP / EMPOWER"
    moteGeo.scale(0.68, 1.9, 0.68);

    const sparkMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      toneMapped: false,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
    });
    const debrisMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.35,
      metalness: 0.25,
      emissive: '#ffffff',
      emissiveIntensity: 0.35,
      toneMapped: false,
    });
    const moteMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      toneMapped: false,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });

    const shockMats = Array.from({ length: MAX_STRIKES }, () =>
      new THREE.ShaderMaterial({
        vertexShader: COMBAT_QUAD_VERTEX,
        fragmentShader: SHOCKWAVE_FRAGMENT,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
        uniforms: {
          uProgress: { value: 1 },
          uHeavy: { value: 0 },
          uIntensity: { value: 1 },
          uCoreColor: { value: new THREE.Color('#ffffff') },
          uOuterColor: { value: new THREE.Color('#ff7b29') },
        },
      }),
    );

    const decalMats = Array.from({ length: MAX_STRIKES }, () =>
      new THREE.ShaderMaterial({
        vertexShader: COMBAT_QUAD_VERTEX,
        fragmentShader: DECAL_FRAGMENT,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uAge: { value: 1 },
          uScarMode: { value: 3 },
          uDecalColor: { value: new THREE.Color('#2a1208') },
          uGlowColor: { value: new THREE.Color('#ff7b29') },
        },
      }),
    );

    const slashMats = Array.from({ length: MAX_STRIKES }, () =>
      new THREE.ShaderMaterial({
        vertexShader: COMBAT_QUAD_VERTEX,
        fragmentShader: SLASH_FRAGMENT,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
        uniforms: {
          uProgress: { value: 1 },
          uIntensity: { value: 1 },
          uCoreColor: { value: new THREE.Color('#ffffff') },
          uMidColor: { value: new THREE.Color('#ff7b29') },
        },
      }),
    );

    const projCoreMats = Array.from({ length: MAX_PROJECTILES }, () =>
      new THREE.MeshBasicMaterial({
        color: '#ffffff',
        toneMapped: false,
        transparent: true,
        opacity: 0.98,
        depthWrite: false,
      }),
    );
    const projHaloMats = Array.from({ length: MAX_PROJECTILES }, () =>
      new THREE.MeshBasicMaterial({
        color: '#ff7b29',
        toneMapped: false,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      }),
    );

    const boltGeos = Array.from({ length: MAX_BOLTS }, () => {
      const geo = new THREE.BufferGeometry();
      const positions = new Float32Array(BOLT_MAX_VERTS * 3);
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setDrawRange(0, 0);
      return geo;
    });
    const boltMats = Array.from({ length: MAX_BOLTS }, () =>
      new THREE.LineBasicMaterial({
        color: '#ffffff',
        toneMapped: false,
        transparent: true,
        opacity: 0.98,
        depthWrite: false,
      }),
    );
    const boltHaloMats = Array.from({ length: MAX_BOLTS }, () =>
      new THREE.LineBasicMaterial({
        color: '#38bdf8',
        toneMapped: false,
        transparent: true,
        opacity: 0.58,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );

    const waveMats = Array.from({ length: MAX_WAVES }, () =>
      new THREE.ShaderMaterial({
        vertexShader: COMBAT_QUAD_VERTEX,
        fragmentShader: AOE_WAVE_FRAGMENT,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
        uniforms: {
          uProgress: { value: 1 },
          uDirection: { value: -1 },
          uIntensity: { value: 1 },
          uCoreColor: { value: new THREE.Color('#ffffff') },
          uMidColor: { value: new THREE.Color('#ff7b29') },
          uOuterColor: { value: new THREE.Color('#e62e1a') },
        },
      }),
    );

    const auraRingMats = Array.from({ length: MAX_AURAS }, () =>
      new THREE.ShaderMaterial({
        vertexShader: COMBAT_QUAD_VERTEX,
        fragmentShader: SUPPORT_RING_FRAGMENT,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
        uniforms: {
          uProgress: { value: 1 },
          uReverse: { value: 0 },
          uMode: { value: 0 },
          uIntensity: { value: 1 },
          uCoreColor: { value: new THREE.Color('#ffffff') },
          uMidColor: { value: new THREE.Color('#ffe680') },
          uOuterColor: { value: new THREE.Color('#f5a623') },
        },
      }),
    );

    const pillarMats = Array.from({ length: MAX_AURAS }, () =>
      new THREE.ShaderMaterial({
        vertexShader: COMBAT_QUAD_VERTEX,
        fragmentShader: PILLAR_FRAGMENT,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
        uniforms: {
          uProgress: { value: 1 },
          uReverse: { value: 0 },
          uChevrons: { value: 0 },
          uIntensity: { value: 1 },
          uCoreColor: { value: new THREE.Color('#ffffff') },
          uMidColor: { value: new THREE.Color('#ffe680') },
        },
      }),
    );

    const domeMats = Array.from({ length: MAX_AURAS }, () =>
      new THREE.ShaderMaterial({
        vertexShader: SHIELD_DOME_VERTEX,
        fragmentShader: SHIELD_DOME_FRAGMENT,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
        uniforms: {
          uProgress: { value: 1 },
          uIntensity: { value: 1 },
          uCoreColor: { value: new THREE.Color('#f0fdff') },
          uMidColor: { value: new THREE.Color('#5ee7ff') },
          uOuterColor: { value: new THREE.Color('#1d7ef2') },
        },
      }),
    );

    return {
      shockGeo,
      decalGeo,
      slashGeo,
      waveGeo,
      auraRingGeo,
      pillarGeo,
      domeGeo,
      projSpearCoreGeo,
      projSpearHaloGeo,
      projMeteorCoreGeo,
      projMeteorHaloGeo,
      projIceLanceCoreGeo,
      projIceLanceHaloGeo,
      projVoidCoreGeo,
      projVoidHaloGeo,
      sparkGeo,
      debrisGeo,
      moteGeo,
      sparkMat,
      debrisMat,
      moteMat,
      shockMats,
      decalMats,
      slashMats,
      projCoreMats,
      projHaloMats,
      boltGeos,
      boltMats,
      boltHaloMats,
      waveMats,
      auraRingMats,
      pillarMats,
      domeMats,
    };
  }, []);

  useEffect(() => {
    return () => {
      resources.shockGeo.dispose();
      resources.decalGeo.dispose();
      resources.slashGeo.dispose();
      resources.waveGeo.dispose();
      resources.auraRingGeo.dispose();
      resources.pillarGeo.dispose();
      resources.domeGeo.dispose();
      resources.projSpearCoreGeo.dispose();
      resources.projSpearHaloGeo.dispose();
      resources.projMeteorCoreGeo.dispose();
      resources.projMeteorHaloGeo.dispose();
      resources.projIceLanceCoreGeo.dispose();
      resources.projIceLanceHaloGeo.dispose();
      resources.projVoidCoreGeo.dispose();
      resources.projVoidHaloGeo.dispose();
      resources.sparkGeo.dispose();
      resources.debrisGeo.dispose();
      resources.moteGeo.dispose();
      resources.sparkMat.dispose();
      resources.debrisMat.dispose();
      resources.moteMat.dispose();
      resources.shockMats.forEach((m) => m.dispose());
      resources.decalMats.forEach((m) => m.dispose());
      resources.slashMats.forEach((m) => m.dispose());
      resources.projCoreMats.forEach((m) => m.dispose());
      resources.projHaloMats.forEach((m) => m.dispose());
      resources.boltGeos.forEach((g) => g.dispose());
      resources.boltMats.forEach((m) => m.dispose());
      resources.boltHaloMats.forEach((m) => m.dispose());
      resources.waveMats.forEach((m) => m.dispose());
      resources.auraRingMats.forEach((m) => m.dispose());
      resources.pillarMats.forEach((m) => m.dispose());
      resources.domeMats.forEach((m) => m.dispose());
    };
  }, [resources]);

  // --- Subscribe to vfxBus for all combat events ---
  useEffect(() => {
    if (fxQuality === 'low' || reducedMotion) return;

    const emitSparksAt = (
      x: number,
      y: number,
      z: number,
      count: number,
      palette: StrikePalette,
      speedScale: number,
      heavy: boolean,
      gravity = 14.5,
    ) => {
      const actualCount = highFx ? count : Math.max(3, Math.ceil(count * 0.5));
      for (let s = 0; s < actualCount; s += 1) {
        const idx = nextSparkRef.current;
        nextSparkRef.current = (idx + 1) % TOTAL_SPARKS;
        const sp = sparksRef.current[idx];
        const angle = (s / actualCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.65;
        const speed = (1.4 + Math.random() * 2.5) * speedScale;
        sp.active = true;
        sp.age = 0;
        sp.life = 0.40 + Math.random() * 0.34;
        sp.x = x + (Math.random() - 0.5) * 0.24;
        sp.y = y;
        sp.z = z + (Math.random() - 0.5) * 0.24;
        sp.vx = Math.cos(angle) * speed;
        sp.vy = (2.3 + Math.random() * 2.9) * (heavy ? 1.2 : 1.0);
        sp.vz = Math.sin(angle) * speed;
        sp.size = (0.68 + Math.random() * 0.8) * (heavy ? 1.22 : 1.0);
        sp.gravity = gravity;
        sp.color.set(s % 3 === 0 ? palette.core : palette.mid).multiplyScalar(1.65);
      }
    };

    const emitDebrisAt = (x: number, z: number, count: number, palette: StrikePalette) => {
      const actualCount = highFx ? count : Math.max(6, Math.ceil(count * 0.55));
      for (let d = 0; d < actualCount; d += 1) {
        const idx = nextDebrisRef.current;
        nextDebrisRef.current = (idx + 1) % TOTAL_DEBRIS;
        const db = debrisRef.current[idx];
        const angle = (d / actualCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.55;
        const speed = 1.6 + Math.random() * 3.1;
        db.active = true;
        db.age = 0;
        db.life = 0.68 + Math.random() * 0.42;
        db.x = x + (Math.random() - 0.5) * 0.45;
        db.y = ARENA_SURFACE_Y + 0.24 + Math.random() * 0.28;
        db.z = z + (Math.random() - 0.5) * 0.45;
        db.vx = Math.cos(angle) * speed;
        db.vy = 2.6 + Math.random() * 3.4;
        db.vz = Math.sin(angle) * speed;
        db.rx = Math.random() * Math.PI;
        db.ry = Math.random() * Math.PI;
        db.rz = Math.random() * Math.PI;
        db.vrx = (Math.random() - 0.5) * 14;
        db.vry = (Math.random() - 0.5) * 14;
        db.vrz = (Math.random() - 0.5) * 14;
        db.sx = 0.75 + Math.random() * 0.85;
        db.sy = 0.55 + Math.random() * 0.75;
        db.sz = 0.65 + Math.random() * 0.85;
        db.color.set(d % 3 === 0 ? palette.core : d % 2 === 0 ? palette.mid : palette.outer).multiplyScalar(1.25);
      }
    };

    const emitMotesAt = (
      x: number,
      z: number,
      count: number,
      palette: StrikePalette,
      reverseSpin: boolean,
      burnAsh: boolean,
    ) => {
      const actualCount = highFx ? count : Math.max(6, Math.ceil(count * 0.5));
      for (let m = 0; m < actualCount; m += 1) {
        const idx = nextMoteRef.current;
        nextMoteRef.current = (idx + 1) % TOTAL_MOTES;
        const mt = motesRef.current[idx];
        mt.active = true;
        mt.age = 0;
        mt.life = 0.68 + Math.random() * 0.46;
        mt.cx = x;
        mt.cz = z;
        mt.y = ARENA_SURFACE_Y + 0.08 + Math.random() * 0.22;
        mt.vy = 1.45 + Math.random() * 1.45;
        mt.radius = 0.35 + Math.random() * 0.65;
        mt.angle = (m / actualCount) * Math.PI * 2 + Math.random() * 0.5;
        mt.omega = (reverseSpin ? -1 : 1) * (2.6 + Math.random() * 2.8);
        mt.size = 0.7 + Math.random() * 0.75;
        if (burnAsh && m % 3 === 0) {
          mt.color.set('#3b180e');
        } else {
          mt.color.set(m % 3 === 0 ? palette.core : palette.mid).multiplyScalar(1.65);
        }
      }
    };

    const spawnStrikeAt3D = (
      target3D: { x: number; z: number },
      origin3D: { x: number; z: number } | null,
      palette: StrikePalette,
      damageScore: number,
      withSlash = true,
      scarMode = 3,
    ) => {
      const yaw = origin3D
        ? Math.atan2(target3D.x - origin3D.x, target3D.z - origin3D.z)
        : Math.random() * Math.PI * 2;

      const tier = resolveDamageTier(damageScore);
      const idx = nextStrikeRef.current;
      nextStrikeRef.current = (idx + 1) % MAX_STRIKES;

      const slot = strikesRef.current[idx];
      slot.active = true;
      slot.age = 0;
      slot.strikeDuration = tier.heavy ? 0.78 : 0.56;
      // R3: Capped lingering battlefield scars (heavy 1.4s / normal 0.9s)
      slot.decalDuration = resolveScarDuration(highFx, damageScore);
      slot.x = target3D.x;
      slot.z = target3D.z;
      slot.yaw = yaw;
      slot.scale = tier.scale;
      slot.heavy = tier.heavy;
      slot.lightBoost = tier.lightBoost;
      slot.scarWispAcc = 0;
      slot.scarMode = scarMode;
      slot.palette = palette;
      slot.midColor.set(palette.mid);

      const sMat = resources.shockMats[idx];
      sMat.uniforms.uProgress.value = 0;
      sMat.uniforms.uHeavy.value = tier.heavy ? 1.0 : 0.0;
      sMat.uniforms.uCoreColor.value.set(palette.core);
      sMat.uniforms.uOuterColor.value.set(palette.outer);

      const dMat = resources.decalMats[idx];
      dMat.uniforms.uAge.value = 0;
      dMat.uniforms.uScarMode.value = scarMode;
      dMat.uniforms.uDecalColor.value.set(palette.decal);
      dMat.uniforms.uGlowColor.value.set(palette.mid);

      const slMat = resources.slashMats[idx];
      slMat.uniforms.uProgress.value = withSlash ? 0 : 1;
      slMat.uniforms.uCoreColor.value.set(palette.core);
      slMat.uniforms.uMidColor.value.set(palette.mid);

      emitSparksAt(target3D.x, ARENA_SURFACE_Y + 0.16, target3D.z, 14, palette, tier.scale, tier.heavy);
    };

    const spawnProjectile = (fromPt: Point, toPt: Point, element: VfxElement, durationMs?: number) => {
      const rect = gl.domElement.getBoundingClientRect();
      const from3D = screenToArenaGround(fromPt, camera, rect);
      const to3D = screenToArenaGround(toPt, camera, rect);
      if (!from3D || !to3D) return;

      const palette = resolveStrikePaletteFromElement(element);
      const style = resolveProjectileStyle(element);
      const idx = nextProjectileRef.current;
      nextProjectileRef.current = (idx + 1) % MAX_PROJECTILES;

      const dist = Math.hypot(to3D.x - from3D.x, to3D.z - from3D.z);
      const slot = projectilesRef.current[idx];
      slot.active = true;
      slot.age = 0;
      slot.duration = THREE.MathUtils.clamp((durationMs ?? 320) / 1000, 0.18, 0.72);
      slot.fromX = from3D.x;
      slot.fromZ = from3D.z;
      slot.toX = to3D.x;
      slot.toZ = to3D.z;
      slot.arcHeight = THREE.MathUtils.clamp(0.45 + dist * 0.14, 0.55, 1.55);
      slot.trailAcc = 0;
      slot.style = style;
      slot.palette = palette;
      slot.midColor.set(palette.mid);

      // Swap pre-allocated elemental projectile geometry (zero heap allocation)
      const coreMesh = projCoreMeshRefs.current[idx];
      const haloMesh = projHaloMeshRefs.current[idx];
      if (coreMesh && haloMesh) {
        if (style === 'meteor') {
          coreMesh.geometry = resources.projMeteorCoreGeo;
          haloMesh.geometry = resources.projMeteorHaloGeo;
        } else if (style === 'ice_lance') {
          coreMesh.geometry = resources.projIceLanceCoreGeo;
          haloMesh.geometry = resources.projIceLanceHaloGeo;
        } else if (style === 'void_orb') {
          coreMesh.geometry = resources.projVoidCoreGeo;
          haloMesh.geometry = resources.projVoidHaloGeo;
        } else {
          coreMesh.geometry = resources.projSpearCoreGeo;
          haloMesh.geometry = resources.projSpearHaloGeo;
        }
      }

      if (style === 'void_orb') {
        // Dark obsidian void sphere core with vivid HDR violet outer aura
        resources.projCoreMats[idx].color.set('#0b0316');
        resources.projHaloMats[idx].color.set(palette.mid).multiplyScalar(1.85);
      } else {
        resources.projCoreMats[idx].color.set(palette.core).multiplyScalar(1.85);
        resources.projHaloMats[idx].color.set(palette.mid).multiplyScalar(1.45);
      }
    };

    const spawnLightning = (fromPt: Point, toPt: Point, colorHex?: string, branches?: number) => {
      const rect = gl.domElement.getBoundingClientRect();
      const from3D = screenToArenaGround(fromPt, camera, rect);
      const to3D = screenToArenaGround(toPt, camera, rect);
      if (!from3D || !to3D) return;

      const palette = resolveStrikePaletteFromElement('lightning');
      const idx = nextBoltRef.current;
      nextBoltRef.current = (idx + 1) % MAX_BOLTS;

      const slot = boltsRef.current[idx];
      slot.active = true;
      slot.age = 0;
      slot.duration = 0.36;
      slot.fromX = from3D.x;
      slot.fromZ = from3D.z;
      slot.toX = to3D.x;
      slot.toZ = to3D.z;
      slot.branches = branches ?? 3;
      slot.seed = Math.random() * 1000;
      slot.flickerAcc = 0;
      slot.coreColor.set(colorHex || palette.mid);

      const geo = resources.boltGeos[idx];
      const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
      const verts = fillLightningSegments(
        posAttr.array as Float32Array,
        slot.fromX,
        slot.fromZ,
        slot.toX,
        slot.toZ,
        slot.branches,
        slot.seed,
      );
      posAttr.needsUpdate = true;
      geo.setDrawRange(0, verts);
      resources.boltMats[idx].color.set(colorHex || palette.core).multiplyScalar(1.9);

      emitSparksAt(to3D.x, ARENA_SURFACE_Y + 0.14, to3D.z, 12, palette, 1.1, false);
    };

    const spawnAoeWave = (originPt: Point, side: PlayerId | 'ALL_ENEMIES', element: VfxElement) => {
      const rect = gl.domElement.getBoundingClientRect();
      const origin3D = screenToArenaGround(originPt, camera, rect);
      const layout = resolveAoeWaveLayout(side, origin3D);
      const palette = resolveStrikePaletteFromElement(element);

      const idx = nextWaveRef.current;
      nextWaveRef.current = (idx + 1) % MAX_WAVES;
      const slot = wavesRef.current[idx];
      slot.active = true;
      slot.age = 0;
      slot.duration = 0.70;
      slot.centerX = layout.centerX;
      slot.centerZ = layout.centerZ;
      slot.width = layout.width;
      slot.depth = layout.depth;
      slot.directionZ = layout.directionZ;
      slot.sparkAcc = 0;
      slot.palette = palette;
      slot.midColor.set(palette.mid);

      const mat = resources.waveMats[idx];
      mat.uniforms.uProgress.value = 0;
      mat.uniforms.uDirection.value = layout.directionZ;
      mat.uniforms.uCoreColor.value.set(palette.core);
      mat.uniforms.uMidColor.value.set(palette.mid);
      mat.uniforms.uOuterColor.value.set(palette.outer);
    };

    const spawnAura = (atPt: Point, kind: AuraKind, palette: StrikePalette, countHint?: number) => {
      const rect = gl.domElement.getBoundingClientRect();
      const pos3D = screenToArenaGround(atPt, camera, rect);
      if (!pos3D) return;

      const profile = resolveAuraProfile(kind);
      const idx = nextAuraRef.current;
      nextAuraRef.current = (idx + 1) % MAX_AURAS;

      const slot = aurasRef.current[idx];
      slot.active = true;
      slot.kind = kind;
      slot.age = 0;
      slot.duration = profile.duration;
      slot.x = pos3D.x;
      slot.z = pos3D.z;
      slot.ringScale = profile.ringScale;
      slot.pillarHeight = profile.pillarHeight;
      slot.hasPillar = profile.hasPillar;
      slot.hasDome = profile.hasDome;
      slot.midColor.set(palette.mid);

      const rMat = resources.auraRingMats[idx];
      rMat.uniforms.uProgress.value = 0;
      rMat.uniforms.uReverse.value = profile.reverseSpin ? 1.0 : 0.0;
      rMat.uniforms.uMode.value =
        kind === 'buff'
          ? 0.0
          : kind === 'heal'
            ? 1.0
            : kind === 'frost_rime'
              ? 3.0
              : kind === 'water_ripple'
                ? 4.0
                : 2.0;
      rMat.uniforms.uCoreColor.value.set(palette.core);
      rMat.uniforms.uMidColor.value.set(palette.mid);
      rMat.uniforms.uOuterColor.value.set(palette.outer);

      const pMat = resources.pillarMats[idx];
      pMat.uniforms.uProgress.value = 0;
      pMat.uniforms.uReverse.value = profile.reverseSpin ? 1.0 : 0.0;
      pMat.uniforms.uChevrons.value = kind === 'buff' || kind === 'heal' ? 1.0 : 0.0;
      pMat.uniforms.uCoreColor.value.set(palette.core);
      pMat.uniforms.uMidColor.value.set(palette.mid);

      const dMat = resources.domeMats[idx];
      dMat.uniforms.uProgress.value = 0;
      dMat.uniforms.uCoreColor.value.set(palette.core);
      dMat.uniforms.uMidColor.value.set(palette.mid);
      dMat.uniforms.uOuterColor.value.set(palette.outer);

      if (kind === 'shatter') {
        emitDebrisAt(pos3D.x, pos3D.z, 18, palette);
        emitSparksAt(pos3D.x, ARENA_SURFACE_Y + 0.18, pos3D.z, 12, palette, 1.15, true);
      } else if (kind === 'burn') {
        emitMotesAt(pos3D.x, pos3D.z, 16, palette, false, true);
      } else if (kind === 'reanimate') {
        emitMotesAt(pos3D.x, pos3D.z, 18, palette, true, false);
      } else if (kind === 'heal') {
        emitMotesAt(pos3D.x, pos3D.z, Math.min(20, countHint ?? 14), palette, false, false);
      } else if (kind === 'buff') {
        emitMotesAt(pos3D.x, pos3D.z, 12, palette, false, false);
      } else if (kind === 'shield') {
        emitSparksAt(pos3D.x, ARENA_SURFACE_Y + 0.42, pos3D.z, 10, palette, 0.85, false, 6.0);
      } else if (kind === 'frost_rime') {
        emitMotesAt(pos3D.x, pos3D.z, 16, palette, false, false);
        emitSparksAt(pos3D.x, ARENA_SURFACE_Y + 0.22, pos3D.z, 10, palette, 0.9, false, 8.5);
      } else if (kind === 'water_ripple') {
        emitSparksAt(pos3D.x, ARENA_SURFACE_Y + 0.24, pos3D.z, 10, palette, 0.95, false, 12.5);
      }
    };

    const clearAll = () => {
      strikesRef.current.forEach((s) => { s.active = false; });
      projectilesRef.current.forEach((p) => { p.active = false; });
      boltsRef.current.forEach((b) => { b.active = false; });
      wavesRef.current.forEach((w) => { w.active = false; });
      aurasRef.current.forEach((a) => { a.active = false; });
      sparksRef.current.forEach((sp) => { sp.active = false; });
      debrisRef.current.forEach((db) => { db.active = false; });
      motesRef.current.forEach((mt) => { mt.active = false; });
      recentStrikesRef.current.length = 0;
    };

    return vfxBus.subscribe((cmd: VfxCommand) => {
      if (vfxClock.getPreset() === 'minimal' && cmd.type !== 'CLEAR_ALL') {
        // Minimal mode keeps only clean ground strikes/shatter without heavy waves or auras
        if (cmd.type === 'BUFF_RING' || cmd.type === 'HEAL_MOTES' || cmd.type === 'STATUS_PROC') {
          return;
        }
      }
      const rect = gl.domElement.getBoundingClientRect();
      const nowMs = performance.now();
      switch (cmd.type) {
        case 'COLOR_STRIKE': {
          recordRecentStrike(recentStrikesRef.current, cmd.to, nowMs);
          const to3D = screenToArenaGround(cmd.to, camera, rect);
          if (!to3D) return;
          const from3D = screenToArenaGround(cmd.from, camera, rect);
          const scarElem: VfxElement =
            cmd.color === 'RED' ? 'fire' : cmd.color === 'BLUE' ? 'frost' : cmd.color === 'BLACK' ? 'shadow' : 'arcane';
          spawnStrikeAt3D(
            to3D,
            from3D,
            resolveStrikePaletteFromColor(cmd.color),
            cmd.damage,
            true,
            resolveScarMode(scarElem),
          );
          break;
        }
        case 'IMPACT_BURST': {
          const at3D = screenToArenaGround(cmd.at, camera, rect);
          if (!at3D) return;
          const palette = resolveStrikePaletteFromElement(cmd.element);
          // R1: When DAMAGE_DEALT fires right after COLOR_STRIKE at the same spot, emit only 6 crisp accent sparks
          if (isRecentStrikeDuplicate(recentStrikesRef.current, cmd.at, nowMs, 40, 520)) {
            emitSparksAt(at3D.x, ARENA_SURFACE_Y + 0.16, at3D.z, 6, palette, 0.72, false);
            break;
          }
          const score = cmd.intensity === 'heavy' ? 7 : cmd.intensity === 'light' ? 1 : 4;
          spawnStrikeAt3D(
            at3D,
            null,
            palette,
            score,
            false,
            resolveScarMode(cmd.element),
          );
          break;
        }
        case 'PROJECTILE':
          // Polished fire spells are owned by BurnVfx3D on High FX (2D fallback remains intact on Low FX/minimal)
          if (cmd.element === 'fire' && highFx && !reducedMotion && vfxClock.getPreset() !== 'minimal') break;
          spawnProjectile(cmd.from, cmd.to, cmd.element, cmd.durationMs);
          break;
        case 'LIGHTNING_BOLT':
          spawnLightning(cmd.from, cmd.to, cmd.color, cmd.branches);
          break;
        case 'AOE_WAVE':
          // Polished fire AoE waves are owned by BurnVfx3D Full-Board Firestorm on High FX
          if (cmd.element === 'fire' && highFx && !reducedMotion && vfxClock.getPreset() !== 'minimal') break;
          spawnAoeWave(cmd.origin, cmd.side, cmd.element);
          break;
        case 'DEATH_SHATTER':
          spawnAura(cmd.at, 'shatter', resolveStrikePaletteFromElement(cmd.element));
          break;
        case 'CARD_BURN':
          spawnAura(cmd.at, 'burn', resolveStrikePaletteFromElement('fire'));
          break;
        case 'REANIMATE_RISE':
          spawnAura(cmd.at, 'reanimate', resolveStrikePaletteFromElement(cmd.element ?? 'shadow'));
          break;
        case 'HEAL_MOTES':
          spawnAura(cmd.at, 'heal', resolveHealPalette(), cmd.count);
          break;
        case 'BUFF_RING':
          spawnAura(cmd.at, 'buff', resolveBuffPalette(cmd.element ?? 'gold'));
          break;
        case 'ARMOR_SHIELD':
          spawnAura(cmd.at, 'shield', resolveStrikePaletteFromElement('frost'));
          break;
        case 'STATUS_PROC':
          // Single-target freeze, wet, and burn are owned by dedicated 4-Stage 3D pipelines
          break;
        case 'CLEAR_ALL':
          clearAll();
          break;
        default:
          break;
      }
    });
  }, [camera, fxQuality, gl, highFx, reducedMotion, resources]);

  // --- DEV-only VFX preview harness (`window.__testCombatVfx`) ---
  useEffect(() => {
    if (!import.meta.env.DEV || typeof window === 'undefined') return;
    const timers: number[] = [];

    const getBoardAnchors = () => {
      const rect = gl.domElement.getBoundingClientRect();
      const w = rect.width || window.innerWidth;
      const h = rect.height || window.innerHeight;
      return {
        center: { x: rect.left + w * 0.5, y: rect.top + h * 0.5 },
        playerSlot: { x: rect.left + w * 0.42, y: rect.top + h * 0.64 },
        aiSlot: { x: rect.left + w * 0.58, y: rect.top + h * 0.36 },
      };
    };

    const play: DevCombatVfxHarness['play'] = (type, opts = {}) => {
      const { center, playerSlot, aiSlot } = getBoardAnchors();
      const element: VfxElement = opts.element ?? 'fire';
      switch (type) {
        case 'COLOR_STRIKE':
          vfxBus.emit({ type: 'COLOR_STRIKE', color: opts.color ?? 'RED', from: playerSlot, to: aiSlot, damage: opts.damage ?? 6 });
          break;
        case 'IMPACT_BURST':
          vfxBus.emit({ type: 'IMPACT_BURST', at: aiSlot, element, intensity: 'heavy' });
          break;
        case 'PROJECTILE':
          vfxBus.emit({ type: 'PROJECTILE', from: playerSlot, to: aiSlot, element, durationMs: 360 });
          break;
        case 'LIGHTNING_BOLT':
          vfxBus.emit({ type: 'LIGHTNING_BOLT', from: playerSlot, to: aiSlot, branches: 3 });
          break;
        case 'AOE_WAVE':
          vfxBus.emit({
            type: 'AOE_WAVE',
            origin: center,
            side: opts.side === 'BOTH' ? 'ALL_ENEMIES' : (opts.side ?? 'ai'),
            element,
          });
          break;
        case 'DEATH_SHATTER':
          vfxBus.emit({ type: 'DEATH_SHATTER', at: aiSlot, element });
          break;
        case 'CARD_BURN':
          vfxBus.emit({ type: 'CARD_BURN', at: aiSlot });
          break;
        case 'REANIMATE_RISE':
          vfxBus.emit({ type: 'REANIMATE_RISE', at: playerSlot, element: opts.element ?? 'shadow' });
          break;
        case 'HEAL_MOTES':
          vfxBus.emit({ type: 'HEAL_MOTES', at: playerSlot, count: 16 });
          break;
        case 'BUFF_RING':
          vfxBus.emit({ type: 'BUFF_RING', at: playerSlot, element: opts.element ?? 'gold' });
          break;
        case 'ARMOR_SHIELD':
          vfxBus.emit({ type: 'ARMOR_SHIELD', at: playerSlot, amount: 4 });
          break;
        case 'STATUS_PROC':
          vfxBus.emit({ type: 'STATUS_PROC', at: aiSlot, status: opts.status ?? 'freeze' });
          break;
        case 'BLIZZARD_FREEZE':
          vfxBus.emit({
            type: 'BLIZZARD_FREEZE',
            side: opts.side === 'player' ? 'player' : opts.side === 'BOTH' ? 'BOTH' : 'ai',
          });
          break;
        case 'DELUGE_WET':
          vfxBus.emit({
            type: 'DELUGE_WET',
            side: opts.side === 'player' ? 'player' : opts.side === 'BOTH' ? 'BOTH' : 'ai',
          });
          break;
        case 'INFERNO_BURN':
          vfxBus.emit({
            type: 'INFERNO_BURN',
            side: opts.side === 'player' ? 'player' : opts.side === 'BOTH' ? 'BOTH' : 'ai',
          });
          break;
        case 'BURN_COMBUSTION':
          vfxBus.emit({ type: 'BURN_COMBUSTION', at: aiSlot });
          break;
      }
    };

    const showcase = () => {
      timers.forEach((id) => window.clearTimeout(id));
      timers.length = 0;
      const steps: Array<() => void> = [
        () => play('COLOR_STRIKE', { color: 'RED', damage: 7 }),
        () => play('PROJECTILE', { element: 'frost' }),
        () => play('LIGHTNING_BOLT'),
        () => play('AOE_WAVE', { element: 'fire', side: 'ai' }),
        () => play('BUFF_RING', { element: 'gold' }),
        () => play('HEAL_MOTES'),
        () => play('ARMOR_SHIELD'),
        () => play('CARD_BURN'),
        () => play('DEATH_SHATTER', { element: 'arcane' }),
        () => play('REANIMATE_RISE', { element: 'shadow' }),
      ];
      steps.forEach((fn, i) => {
        timers.push(window.setTimeout(fn, i * 850));
      });
    };

    window.__testCombatVfx = {
      play,
      showcase,
      clear: () => vfxBus.emit({ type: 'CLEAR_ALL' }),
    };

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      delete window.__testCombatVfx;
    };
  }, [gl]);

  // --- Per-frame Zero-Allocation Update Loop ---
  useFrame((_, delta) => {
    const nowMs = performance.now();
    // A1: Visual-only hit-stop / lethal slow-mo (never touches game logic or input)
    const dt = Math.min(delta, 0.05) * vfxClock.getTimeScale(nowMs);
    const reduceFlashes = vfxClock.isReduceFlashes();

    // R10: Reset 4 shared light candidates (zero heap allocation)
    const lightSlots = lightSlotsRef.current;
    for (let li = 0; li < MAX_SHARED_LIGHTS; li += 1) {
      lightSlots[li].intensity = 0;
    }
    const submitSharedLight = (
      x: number,
      y: number,
      z: number,
      color: THREE.Color,
      intensity: number,
      distance: number,
    ) => {
      if (!highFx || intensity <= 0.05) return;
      const governedIntensity = reduceFlashes ? intensity * 0.55 : intensity;
      let weakestIdx = 0;
      let weakestVal = lightSlots[0].intensity;
      for (let li = 1; li < MAX_SHARED_LIGHTS; li += 1) {
        if (lightSlots[li].intensity < weakestVal) {
          weakestVal = lightSlots[li].intensity;
          weakestIdx = li;
        }
      }
      if (governedIntensity > weakestVal) {
        const slot = lightSlots[weakestIdx];
        slot.intensity = governedIntensity;
        slot.x = x;
        slot.y = y;
        slot.z = z;
        slot.distance = distance;
        slot.color.copy(color);
      }
    };

    // R5: Count total overlapping bright 3D effects to govern shader emissive + alpha
    const strikes = strikesRef.current;
    const waves = wavesRef.current;
    const auras = aurasRef.current;
    let activeBrightCount = 0;
    for (let i = 0; i < MAX_STRIKES; i += 1) {
      if (strikes[i].active && strikes[i].age < strikes[i].strikeDuration) activeBrightCount += 1;
    }
    for (let i = 0; i < MAX_WAVES; i += 1) {
      if (waves[i].active) activeBrightCount += 1;
    }
    for (let i = 0; i < MAX_AURAS; i += 1) {
      if (auras[i].active) activeBrightCount += 1;
    }
    const crowdScale = computeCrowdOpacityScale(activeBrightCount);
    const shaderIntensity = reduceFlashes ? Math.min(0.72, crowdScale) : crowdScale;

    // 1. Strikes (Shockwave + Capped Scar Decal + Crescent Slash + Shared PointLight)
    for (let i = 0; i < MAX_STRIKES; i += 1) {
      const slot = strikes[i];
      const shockMesh = shockMeshRefs.current[i];
      const decalMesh = decalMeshRefs.current[i];
      const slashMesh = slashMeshRefs.current[i];

      if (!slot.active) {
        if (shockMesh) shockMesh.visible = false;
        if (decalMesh) decalMesh.visible = false;
        if (slashMesh) slashMesh.visible = false;
        continue;
      }

      slot.age += dt;
      if (slot.age >= slot.decalDuration) {
        slot.active = false;
        if (shockMesh) shockMesh.visible = false;
        if (decalMesh) decalMesh.visible = false;
        if (slashMesh) slashMesh.visible = false;
        continue;
      }

      const strikeP = Math.min(1, slot.age / slot.strikeDuration);
      const decalP = Math.min(1, slot.age / slot.decalDuration);

      if (shockMesh) {
        shockMesh.visible = strikeP < 1;
        if (shockMesh.visible) {
          shockMesh.position.set(slot.x, ARENA_SURFACE_Y + 0.025, slot.z);
          shockMesh.scale.setScalar(slot.scale);
          resources.shockMats[i].uniforms.uProgress.value = strikeP;
          resources.shockMats[i].uniforms.uIntensity.value = shaderIntensity;
        }
      }

      if (decalMesh) {
        decalMesh.visible = decalP < 1;
        if (decalMesh.visible) {
          decalMesh.position.set(slot.x, ARENA_SURFACE_Y + 0.018, slot.z);
          decalMesh.rotation.z = slot.yaw;
          decalMesh.scale.setScalar(slot.scale);
          resources.decalMats[i].uniforms.uAge.value = decalP;
        }
      }

      // Emit subtle rising embers / frost wisps from lingering 1.4s heavy battlefield scars
      if (highFx && slot.decalDuration >= 1.3 && slot.age > 0.25 && slot.age < 1.05) {
        slot.scarWispAcc += dt;
        if (slot.scarWispAcc >= 0.22) {
          slot.scarWispAcc = 0;
          const mIdx = nextMoteRef.current;
          nextMoteRef.current = (mIdx + 1) % TOTAL_MOTES;
          const mt = motesRef.current[mIdx];
          mt.active = true;
          mt.age = 0;
          mt.life = 0.55 + Math.random() * 0.3;
          mt.cx = slot.x + (Math.random() - 0.5) * 0.75;
          mt.cz = slot.z + (Math.random() - 0.5) * 0.75;
          mt.y = ARENA_SURFACE_Y + 0.06;
          mt.vy = 0.75 + Math.random() * 0.65;
          mt.radius = 0.14 + Math.random() * 0.16;
          mt.angle = Math.random() * Math.PI * 2;
          mt.omega = (Math.random() - 0.5) * 2.4;
          mt.size = 0.48 + Math.random() * 0.32;
          mt.color.set(slot.scarMode === 0 ? '#ff7b29' : slot.palette.mid).multiplyScalar(1.35);
        }
      }

      if (slashMesh) {
        const hasSlash = resources.slashMats[i].uniforms.uProgress.value < 1 || slot.age <= dt * 1.5;
        slashMesh.visible = hasSlash && strikeP < 0.92;
        if (slashMesh.visible) {
          slashMesh.position.set(slot.x, ARENA_SURFACE_Y + 0.56, slot.z);
          slashMesh.rotation.set(0.32, slot.yaw + Math.PI * 0.15, -0.24);
          slashMesh.scale.setScalar(slot.scale * 0.95);
          resources.slashMats[i].uniforms.uProgress.value = Math.min(1, strikeP / 0.92);
          resources.slashMats[i].uniforms.uIntensity.value = shaderIntensity;
        }
      }

      const flashP = Math.min(1, slot.age / 0.42);
      if (flashP < 1) {
        submitSharedLight(
          slot.x,
          ARENA_SURFACE_Y + 0.85,
          slot.z,
          slot.midColor,
          Math.pow(1 - flashP, 2.0) * 6.8 * slot.lightBoost * crowdScale,
          4.8,
        );
      }
    }

    // 2. Projectiles (Parabolic 3D spear + ground tracking light + spark trail + arrival ripple)
    const projectiles = projectilesRef.current;
    for (let i = 0; i < MAX_PROJECTILES; i += 1) {
      const p = projectiles[i];
      const grp = projGroupRefs.current[i];

      if (!p.active) {
        if (grp) grp.visible = false;
        continue;
      }

      p.age += dt;
      const t = Math.min(1, p.age / p.duration);
      const x = THREE.MathUtils.lerp(p.fromX, p.toX, t);
      const z = THREE.MathUtils.lerp(p.fromZ, p.toZ, t);
      const y = ARENA_SURFACE_Y + 0.36 + Math.sin(t * Math.PI) * p.arcHeight;

      if (grp) {
        grp.visible = true;
        grp.position.set(x, y, z);
        // Orient along instantaneous velocity vector
        const tNext = Math.min(1, t + 0.04);
        const nx = THREE.MathUtils.lerp(p.fromX, p.toX, tNext);
        const nz = THREE.MathUtils.lerp(p.fromZ, p.toZ, tNext);
        const ny = ARENA_SURFACE_Y + 0.36 + Math.sin(tNext * Math.PI) * p.arcHeight;
        grp.lookAt(nx, ny, nz);
        grp.rotation.z += p.age * 10;
      }

      submitSharedLight(
        x,
        ARENA_SURFACE_Y + 0.72,
        z,
        p.midColor,
        4.6 * Math.sin(Math.min(1, t * 1.1) * Math.PI) * crowdScale,
        4.2,
      );

      // Emit continuous trail sparks
      p.trailAcc += dt;
      if (p.trailAcc >= (highFx ? 0.022 : 0.045)) {
        p.trailAcc = 0;
        const sIdx = nextSparkRef.current;
        nextSparkRef.current = (sIdx + 1) % TOTAL_SPARKS;
        const sp = sparksRef.current[sIdx];
        sp.active = true;
        sp.age = 0;
        sp.life = 0.24 + Math.random() * 0.16;
        sp.x = x + (Math.random() - 0.5) * 0.14;
        sp.y = y + (Math.random() - 0.5) * 0.14;
        sp.z = z + (Math.random() - 0.5) * 0.14;
        sp.vx = (Math.random() - 0.5) * 0.8;
        sp.vy = 0.25 + Math.random() * 0.6;
        sp.vz = (Math.random() - 0.5) * 0.8;
        sp.size = 0.55 + Math.random() * 0.4;
        sp.gravity = 4.5;
        sp.color.set(Math.random() > 0.4 ? p.palette.mid : p.palette.core).multiplyScalar(1.65);
      }

      if (t >= 1) {
        p.active = false;
        if (grp) grp.visible = false;
        // Arrival ground ripple without crescent slash (capped 0.85s)
        const sIdx = nextStrikeRef.current;
        nextStrikeRef.current = (sIdx + 1) % MAX_STRIKES;
        const sSlot = strikesRef.current[sIdx];
        sSlot.active = true;
        sSlot.age = 0;
        sSlot.strikeDuration = 0.44;
        sSlot.decalDuration = 0.85;
        sSlot.x = p.toX;
        sSlot.z = p.toZ;
        sSlot.yaw = Math.random() * Math.PI * 2;
        sSlot.scale = 0.78;
        sSlot.heavy = false;
        sSlot.lightBoost = 0.78;
        sSlot.midColor.set(p.palette.mid);

        resources.shockMats[sIdx].uniforms.uProgress.value = 0;
        resources.shockMats[sIdx].uniforms.uHeavy.value = 0;
        resources.shockMats[sIdx].uniforms.uIntensity.value = shaderIntensity;
        resources.shockMats[sIdx].uniforms.uCoreColor.value.set(p.palette.core);
        resources.shockMats[sIdx].uniforms.uOuterColor.value.set(p.palette.outer);

        resources.decalMats[sIdx].uniforms.uAge.value = 0;
        resources.decalMats[sIdx].uniforms.uDecalColor.value.set(p.palette.decal);
        resources.decalMats[sIdx].uniforms.uGlowColor.value.set(p.palette.mid);

        resources.slashMats[sIdx].uniforms.uProgress.value = 1;
      }
    }

    // 3. Double-Pass Branching 3D Lightning Bolts (White-Hot Core + Electric Halo)
    const bolts = boltsRef.current;
    for (let i = 0; i < MAX_BOLTS; i += 1) {
      const b = bolts[i];
      const line = boltLineRefs.current[i];
      const haloLine = boltHaloLineRefs.current[i];

      if (!b.active) {
        if (line) line.visible = false;
        if (haloLine) haloLine.visible = false;
        continue;
      }

      b.age += dt;
      if (b.age >= b.duration) {
        b.active = false;
        if (line) line.visible = false;
        if (haloLine) haloLine.visible = false;
        continue;
      }

      const p = b.age / b.duration;
      // Re-jitter lightning path ~18Hz for authentic crackling energy
      b.flickerAcc += dt;
      if (b.flickerAcc >= 0.055) {
        b.flickerAcc = 0;
        b.seed += 13.7;
        const geo = resources.boltGeos[i];
        const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
        const verts = fillLightningSegments(
          posAttr.array as Float32Array,
          b.fromX,
          b.fromZ,
          b.toX,
          b.toZ,
          b.branches,
          b.seed,
        );
        posAttr.needsUpdate = true;
        geo.setDrawRange(0, verts);
      }

      const flicker = 0.65 + 0.35 * Math.sin(b.age * 75);
      const env = Math.pow(1 - p, 1.35) * flicker;
      if (line) {
        line.visible = true;
        resources.boltMats[i].opacity = Math.min(1, env * 1.15 * shaderIntensity);
      }
      if (haloLine) {
        haloLine.visible = true;
        haloLine.position.set(0.035, 0.04, 0.02);
        resources.boltHaloMats[i].color.copy(b.coreColor).multiplyScalar(1.65);
        resources.boltHaloMats[i].opacity = Math.min(0.75, env * 0.72 * shaderIntensity);
      }
      submitSharedLight(b.toX, ARENA_SURFACE_Y + 0.95, b.toZ, b.coreColor, env * 8.2 * crowdScale, 5.4);
    }

    // 4. Sweeping 3D AoE Waves
    for (let i = 0; i < MAX_WAVES; i += 1) {
      const w = waves[i];
      const mesh = waveMeshRefs.current[i];

      if (!w.active) {
        if (mesh) mesh.visible = false;
        continue;
      }

      w.age += dt;
      if (w.age >= w.duration) {
        w.active = false;
        if (mesh) mesh.visible = false;
        continue;
      }

      const p = w.age / w.duration;
      if (mesh) {
        mesh.visible = true;
        mesh.position.set(w.centerX, ARENA_SURFACE_Y + 0.04, w.centerZ);
        mesh.scale.set(w.width, w.depth, 1);
        resources.waveMats[i].uniforms.uProgress.value = p;
        resources.waveMats[i].uniforms.uIntensity.value = shaderIntensity;
      }

      const headNorm = 1 - Math.pow(1 - p, 1.85);
      const zSweep = w.centerZ + (headNorm - 0.5) * w.depth * w.directionZ;
      submitSharedLight(w.centerX, ARENA_SURFACE_Y + 1.25, zSweep, w.midColor, Math.sin(p * Math.PI) * 7.5 * crowdScale, 7.0);

      // Spawn sparks along the advancing wavefront
      w.sparkAcc += dt;
      if (w.sparkAcc >= (highFx ? 0.032 : 0.065) && p < 0.85) {
        w.sparkAcc = 0;
        const burst = highFx ? 3 : 2;
        for (let k = 0; k < burst; k += 1) {
          const sIdx = nextSparkRef.current;
          nextSparkRef.current = (sIdx + 1) % TOTAL_SPARKS;
          const sp = sparksRef.current[sIdx];
          sp.active = true;
          sp.age = 0;
          sp.life = 0.38 + Math.random() * 0.25;
          sp.x = w.centerX + (Math.random() - 0.5) * w.width * 0.78;
          sp.y = ARENA_SURFACE_Y + 0.14;
          sp.z = zSweep + (Math.random() - 0.5) * 0.35;
          sp.vx = (Math.random() - 0.5) * 1.4;
          sp.vy = 2.0 + Math.random() * 2.2;
          sp.vz = w.directionZ * (1.2 + Math.random() * 1.6);
          sp.size = 0.75 + Math.random() * 0.65;
          sp.gravity = 11.5;
          sp.color.set(k === 0 ? w.palette.core : w.palette.mid).multiplyScalar(1.65);
        }
      }
    }

    // 5. Creature Fate & Support Auras (Ring + Pillar + Shield Dome)
    for (let i = 0; i < MAX_AURAS; i += 1) {
      const a = auras[i];
      const ring = auraRingRefs.current[i];
      const pillar = auraPillarRefs.current[i];
      const dome = auraDomeRefs.current[i];

      if (!a.active) {
        if (ring) ring.visible = false;
        if (pillar) pillar.visible = false;
        if (dome) dome.visible = false;
        continue;
      }

      a.age += dt;
      if (a.age >= a.duration) {
        a.active = false;
        if (ring) ring.visible = false;
        if (pillar) pillar.visible = false;
        if (dome) dome.visible = false;
        continue;
      }

      const p = a.age / a.duration;
      if (ring) {
        ring.visible = true;
        ring.position.set(a.x, ARENA_SURFACE_Y + 0.03, a.z);
        ring.scale.setScalar(a.ringScale);
        resources.auraRingMats[i].uniforms.uProgress.value = p;
        resources.auraRingMats[i].uniforms.uIntensity.value = shaderIntensity;
      }

      if (pillar) {
        pillar.visible = a.hasPillar;
        if (a.hasPillar) {
          const rise = Math.min(1, p * 2.4);
          const h = a.pillarHeight * (0.45 + 0.55 * rise);
          pillar.position.set(a.x, ARENA_SURFACE_Y + h * 0.5, a.z);
          pillar.scale.set(a.ringScale * 0.88, h, a.ringScale * 0.88);
          resources.pillarMats[i].uniforms.uProgress.value = p;
          resources.pillarMats[i].uniforms.uIntensity.value = shaderIntensity;
        }
      }

      if (dome) {
        dome.visible = a.hasDome;
        if (a.hasDome) {
          const pop = 0.82 + 0.22 * Math.sin(Math.min(1, p * 2.6) * Math.PI * 0.5);
          dome.position.set(a.x, ARENA_SURFACE_Y + 0.02, a.z);
          dome.scale.setScalar(a.ringScale * pop);
          dome.rotation.y = a.age * 1.25;
          resources.domeMats[i].uniforms.uProgress.value = p;
          resources.domeMats[i].uniforms.uIntensity.value = shaderIntensity;
        }
      }
    }

    // Apply top-4 shared dynamic pointLights
    if (highFx) {
      for (let li = 0; li < MAX_SHARED_LIGHTS; li += 1) {
        const light = sharedLightRefs.current[li];
        if (!light) continue;
        const req = lightSlots[li];
        if (req.intensity > 0.05) {
          light.position.set(req.x, req.y, req.z);
          light.color.copy(req.color);
          light.distance = req.distance;
          light.intensity = req.intensity;
        } else {
          light.intensity = 0;
        }
      }
    }

    // 6. InstancedMesh: Sparks & Trails
    const sparkInst = sparksMeshRef.current;
    if (sparkInst) {
      let anySpark = false;
      for (let i = 0; i < TOTAL_SPARKS; i += 1) {
        const sp = sparksRef.current[i];
        if (!sp.active) {
          TMP_DUMMY.position.set(0, -20, 0);
          TMP_DUMMY.scale.setScalar(0.0001);
          TMP_DUMMY.updateMatrix();
          sparkInst.setMatrixAt(i, TMP_DUMMY.matrix);
          continue;
        }
        sp.age += dt;
        if (sp.age >= sp.life) {
          sp.active = false;
          TMP_DUMMY.position.set(0, -20, 0);
          TMP_DUMMY.scale.setScalar(0.0001);
          TMP_DUMMY.updateMatrix();
          sparkInst.setMatrixAt(i, TMP_DUMMY.matrix);
          continue;
        }
        anySpark = true;
        sp.vy -= sp.gravity * dt;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.z += sp.vz * dt;

        const floorY = ARENA_SURFACE_Y + 0.04;
        if (sp.y < floorY) {
          sp.y = floorY;
          sp.vy = Math.abs(sp.vy) * 0.42;
          sp.vx *= 0.72;
          sp.vz *= 0.72;
        }

        const lifeRem = 1 - sp.age / sp.life;
        TMP_DUMMY.position.set(sp.x, sp.y, sp.z);
        TMP_DUMMY.rotation.set(sp.age * 8, sp.age * 11, 0);
        TMP_DUMMY.scale.setScalar(sp.size * lifeRem);
        TMP_DUMMY.updateMatrix();
        sparkInst.setMatrixAt(i, TMP_DUMMY.matrix);
        sparkInst.setColorAt(i, sp.color);
      }
      sparkInst.instanceMatrix.needsUpdate = true;
      if (anySpark && sparkInst.instanceColor) sparkInst.instanceColor.needsUpdate = true;
    }

    // 7. InstancedMesh: 3D Tumbling Shatter Debris
    const debrisInst = debrisMeshRef.current;
    if (debrisInst) {
      let anyDebris = false;
      for (let i = 0; i < TOTAL_DEBRIS; i += 1) {
        const db = debrisRef.current[i];
        if (!db.active) {
          TMP_DUMMY.position.set(0, -20, 0);
          TMP_DUMMY.scale.setScalar(0.0001);
          TMP_DUMMY.updateMatrix();
          debrisInst.setMatrixAt(i, TMP_DUMMY.matrix);
          continue;
        }
        db.age += dt;
        if (db.age >= db.life) {
          db.active = false;
          TMP_DUMMY.position.set(0, -20, 0);
          TMP_DUMMY.scale.setScalar(0.0001);
          TMP_DUMMY.updateMatrix();
          debrisInst.setMatrixAt(i, TMP_DUMMY.matrix);
          continue;
        }
        anyDebris = true;
        db.vy -= 15.5 * dt;
        db.x += db.vx * dt;
        db.y += db.vy * dt;
        db.z += db.vz * dt;
        db.rx += db.vrx * dt;
        db.ry += db.vry * dt;
        db.rz += db.vrz * dt;

        const floorY = ARENA_SURFACE_Y + 0.06;
        if (db.y < floorY) {
          db.y = floorY;
          db.vy = Math.abs(db.vy) * 0.36;
          db.vx *= 0.66;
          db.vz *= 0.66;
          db.vrx *= 0.65;
          db.vry *= 0.65;
        }

        const shrink = 1 - Math.pow(db.age / db.life, 2.2);
        TMP_DUMMY.position.set(db.x, db.y, db.z);
        TMP_DUMMY.rotation.set(db.rx, db.ry, db.rz);
        TMP_DUMMY.scale.set(db.sx * shrink, db.sy * shrink, db.sz * shrink);
        TMP_DUMMY.updateMatrix();
        debrisInst.setMatrixAt(i, TMP_DUMMY.matrix);
        debrisInst.setColorAt(i, db.color);
      }
      debrisInst.instanceMatrix.needsUpdate = true;
      if (anyDebris && debrisInst.instanceColor) debrisInst.instanceColor.needsUpdate = true;
    }

    // 8. InstancedMesh: Spiraling Ascending Motes (Heal / Buff / Reanimate / Burn)
    const moteInst = motesMeshRef.current;
    if (moteInst) {
      let anyMote = false;
      for (let i = 0; i < TOTAL_MOTES; i += 1) {
        const mt = motesRef.current[i];
        if (!mt.active) {
          TMP_DUMMY.position.set(0, -20, 0);
          TMP_DUMMY.scale.setScalar(0.0001);
          TMP_DUMMY.updateMatrix();
          moteInst.setMatrixAt(i, TMP_DUMMY.matrix);
          continue;
        }
        mt.age += dt;
        if (mt.age >= mt.life) {
          mt.active = false;
          TMP_DUMMY.position.set(0, -20, 0);
          TMP_DUMMY.scale.setScalar(0.0001);
          TMP_DUMMY.updateMatrix();
          moteInst.setMatrixAt(i, TMP_DUMMY.matrix);
          continue;
        }
        anyMote = true;
        const p = mt.age / mt.life;
        mt.angle += mt.omega * dt;
        mt.y += mt.vy * dt;
        const rad = mt.radius * (1 - p * 0.35);
        const mx = mt.cx + Math.cos(mt.angle) * rad;
        const mz = mt.cz + Math.sin(mt.angle) * rad;
        const env = Math.sin(p * Math.PI);

        TMP_DUMMY.position.set(mx, mt.y, mz);
        TMP_DUMMY.rotation.set(mt.age * 5, mt.angle, 0);
        TMP_DUMMY.scale.setScalar(mt.size * env);
        TMP_DUMMY.updateMatrix();
        moteInst.setMatrixAt(i, TMP_DUMMY.matrix);
        moteInst.setColorAt(i, mt.color);
      }
      moteInst.instanceMatrix.needsUpdate = true;
      if (anyMote && moteInst.instanceColor) moteInst.instanceColor.needsUpdate = true;
    }
  });

  if (fxQuality === 'low' || reducedMotion) {
    return null;
  }

  return (
    <group name="arena-combat-vfx-3d">
      {/* R10: 4 Shared Dynamic Combat PointLights (replaces 19 per-slot lights) */}
      {highFx &&
        Array.from({ length: MAX_SHARED_LIGHTS }, (_, li) => (
          <pointLight
            key={`combat-vfx-shared-light-${li}`}
            ref={(el) => { sharedLightRefs.current[li] = el; }}
            intensity={0}
            distance={5.0}
            decay={2}
          />
        ))}

      {/* Pool 1: Strike Shockwaves, Decals & Slashes */}
      {Array.from({ length: MAX_STRIKES }, (_, i) => (
        <React.Fragment key={`combat-vfx-slot-${i}`}>
          <mesh
            ref={(el) => { shockMeshRefs.current[i] = el; }}
            geometry={resources.shockGeo}
            material={resources.shockMats[i]}
            rotation={[-Math.PI / 2, 0, 0]}
            visible={false}
            renderOrder={12}
          />
          <mesh
            ref={(el) => { decalMeshRefs.current[i] = el; }}
            geometry={resources.decalGeo}
            material={resources.decalMats[i]}
            rotation={[-Math.PI / 2, 0, 0]}
            visible={false}
            renderOrder={10}
          />
          <mesh
            ref={(el) => { slashMeshRefs.current[i] = el; }}
            geometry={resources.slashGeo}
            material={resources.slashMats[i]}
            visible={false}
            renderOrder={14}
          />
        </React.Fragment>
      ))}

      {/* Pool 2: 3D Parabolic Elemental Projectiles */}
      {Array.from({ length: MAX_PROJECTILES }, (_, i) => (
        <React.Fragment key={`combat-vfx-proj-${i}`}>
          <group ref={(el) => { projGroupRefs.current[i] = el; }} visible={false}>
            <mesh
              ref={(el) => { projCoreMeshRefs.current[i] = el; }}
              geometry={resources.projSpearCoreGeo}
              material={resources.projCoreMats[i]}
              renderOrder={16}
            />
            <mesh
              ref={(el) => { projHaloMeshRefs.current[i] = el; }}
              geometry={resources.projSpearHaloGeo}
              material={resources.projHaloMats[i]}
              renderOrder={15}
            />
          </group>
        </React.Fragment>
      ))}

      {/* Pool 3: Double-Pass 3D Branching Lightning Bolts */}
      {Array.from({ length: MAX_BOLTS }, (_, i) => (
        <React.Fragment key={`combat-vfx-bolt-${i}`}>
          <lineSegments
            ref={(el) => { boltLineRefs.current[i] = el; }}
            geometry={resources.boltGeos[i]}
            material={resources.boltMats[i]}
            visible={false}
            frustumCulled={false}
            renderOrder={17}
          />
          <lineSegments
            ref={(el) => { boltHaloLineRefs.current[i] = el; }}
            geometry={resources.boltGeos[i]}
            material={resources.boltHaloMats[i]}
            visible={false}
            frustumCulled={false}
            renderOrder={16}
          />
        </React.Fragment>
      ))}

      {/* Pool 4: 3D Sweeping AoE Waves */}
      {Array.from({ length: MAX_WAVES }, (_, i) => (
        <React.Fragment key={`combat-vfx-wave-${i}`}>
          <mesh
            ref={(el) => { waveMeshRefs.current[i] = el; }}
            geometry={resources.waveGeo}
            material={resources.waveMats[i]}
            rotation={[-Math.PI / 2, 0, 0]}
            visible={false}
            renderOrder={13}
          />
        </React.Fragment>
      ))}

      {/* Pool 5: Creature Fate & Support Auras (Rune Rings, Pillars, Shield Domes) */}
      {Array.from({ length: MAX_AURAS }, (_, i) => (
        <React.Fragment key={`combat-vfx-aura-${i}`}>
          <mesh
            ref={(el) => { auraRingRefs.current[i] = el; }}
            geometry={resources.auraRingGeo}
            material={resources.auraRingMats[i]}
            rotation={[-Math.PI / 2, 0, 0]}
            visible={false}
            renderOrder={11}
          />
          <mesh
            ref={(el) => { auraPillarRefs.current[i] = el; }}
            geometry={resources.pillarGeo}
            material={resources.pillarMats[i]}
            visible={false}
            renderOrder={14}
          />
          <mesh
            ref={(el) => { auraDomeRefs.current[i] = el; }}
            geometry={resources.domeGeo}
            material={resources.domeMats[i]}
            visible={false}
            renderOrder={15}
          />
        </React.Fragment>
      ))}

      {/* Shared Instanced Particle Systems */}
      <instancedMesh
        ref={sparksMeshRef}
        args={[resources.sparkGeo, resources.sparkMat, TOTAL_SPARKS]}
        frustumCulled={false}
        renderOrder={15}
      />
      <instancedMesh
        ref={debrisMeshRef}
        args={[resources.debrisGeo, resources.debrisMat, TOTAL_DEBRIS]}
        frustumCulled={false}
        renderOrder={15}
      />
      <instancedMesh
        ref={motesMeshRef}
        args={[resources.moteGeo, resources.moteMat, TOTAL_MOTES]}
        frustumCulled={false}
        renderOrder={16}
      />
    </group>
  );
};
