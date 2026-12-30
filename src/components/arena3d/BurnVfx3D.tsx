import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { GameState, PlayerId } from '@/engine/types';
import { vfxBus } from '@/vfx/vfxBus';
import { vfxClock } from '@/vfx/vfxClock';
import type { Point, VfxCommand } from '@/vfx/types';
import {
  ARENA_SURFACE_Y,
  CARD_DEPTH,
  CARD_THICKNESS,
  CARD_WIDTH,
  getCreatureSlotWorldPos,
} from './arenaSlotCoords';
import type { ArenaFxQuality } from './FieldBiomeTerrain3D';
import { screenToArenaGround } from './combatVfxShaders';
import {
  acquireBurnTextures,
  BURN_POINTS_FRAGMENT,
  BURN_POINTS_VERTEX,
  CARD_BURN_SHELL_FRAGMENT,
  CARD_BURN_SHELL_VERTEX,
  clearCardBurnContacts,
  computeInfernoSlotTriggerTime,
  fillFlameRibbonPositions,
  FLAME_RIBBON_FRAGMENT,
  FLAME_RIBBON_SEGMENTS,
  FLAME_RIBBON_VERTEX,
  FLAME_RIBBON_VERTS,
  getCardBurnContacts,
  INFERNO_BOARD_SCORCH_FRAGMENT,
  INFERNO_VORTEX_FRAGMENT,
  INFERNO_WAVEFRONT_FRAGMENT,
  MAX_BURN_CONTACT_SEEDS,
  recordCardBurnContact,
  releaseBurnTextures,
  resolveBurnEmitterOrigin,
  resolveBurnParticleBudget,
  resolveInfernoZoneLayout,
  sampleThermalBuoyancyCurl,
  testCardBurnCollision,
  triggerCardBurnCombustion,
  triggerCardBurnFlare,
  type BurnVec3Like,
  type InfernoZoneLayout,
} from './burnVfxShaders';

export interface BurnVfx3DProps {
  fxQuality: ArenaFxQuality;
  gameState: GameState | null;
}

const MAX_POINTS = 240;
const MAX_STREAMS = 8;
const MAX_CINDERS = 96;
const MAX_FLAME_RIBBONS = 12;
const MAX_FIREBALLS = 6;

interface FireballSlot {
  active: boolean;
  age: number;
  duration: number;
  fromX: number;
  fromZ: number;
  toX: number;
  toZ: number;
  arcHeight: number;
  trailAcc: number;
}

interface FlameRibbonSlot {
  active: boolean;
  age: number;
  delay: number;
  duration: number;
}

interface InfernoTargetNode {
  instanceId: string;
  x: number;
  z: number;
  topY: number;
  triggerT: number;
  triggered: boolean;
}

interface InfernoSweepState {
  active: boolean;
  age: number;
  waveDuration: number;
  scorchCoolDuration: number;
  totalDuration: number;
  spawnAcc: number;
  applyBurnContacts: boolean;
  layout: InfernoZoneLayout;
  targets: InfernoTargetNode[];
}

interface BurnParticle {
  active: boolean;
  mode: 'stream' | 'ignite' | 'rise' | 'inferno' | 'smoke';
  age: number;
  life: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  tile: number;
  rot: number;
  vRot: number;
  targetId: string;
  targetX: number;
  targetZ: number;
  aimX: number;
  aimZ: number;
  targetTopY: number;
  targetRotY: number;
}

interface BurnStreamEmitter {
  active: boolean;
  age: number;
  emitDuration: number;
  spawnAcc: number;
  originX: number;
  originY: number;
  originZ: number;
  targetId: string;
  targetX: number;
  targetZ: number;
  targetTopY: number;
  targetRotY: number;
}

interface CinderShard {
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
}

interface BurningCardSlot {
  instanceId: string;
  x: number;
  z: number;
  topY: number;
  rotY: number;
  stacks: number;
}

const TMP_CURL: BurnVec3Like = { x: 0, y: 0, z: 0 };
const TMP_ORIGIN: BurnVec3Like = { x: 0, y: 0, z: 0 };
const TMP_DUMMY = new THREE.Object3D();

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  );
}

function collectBurningBoardCards(gameState: GameState | null): Map<string, BurningCardSlot> {
  const map = new Map<string, BurningCardSlot>();
  if (!gameState) return map;
  const sides: PlayerId[] = ['player', 'ai'];
  for (const side of sides) {
    const board = gameState.players[side].board;
    for (let slot = 0; slot < board.length; slot += 1) {
      const m = board[slot];
      if (!m || m.statuses.burn <= 0) continue;
      const [wx, , wz] = getCreatureSlotWorldPos(side, slot);
      map.set(m.instanceId, {
        instanceId: m.instanceId,
        x: wx,
        z: wz,
        topY: ARENA_SURFACE_Y + CARD_THICKNESS,
        rotY: m.tapped ? -0.25 : 0,
        stacks: m.statuses.burn,
      });
    }
  }
  return map;
}

function findCardWorldSlot(
  gameState: GameState | null,
  instanceId?: string,
): { x: number; z: number; topY: number; rotY: number } | null {
  if (!gameState || !instanceId) return null;
  const sides: PlayerId[] = ['player', 'ai'];
  for (const side of sides) {
    const board = gameState.players[side].board;
    for (let slot = 0; slot < board.length; slot += 1) {
      const m = board[slot];
      if (m && m.instanceId === instanceId) {
        const [wx, , wz] = getCreatureSlotWorldPos(side, slot);
        return {
          x: wx,
          z: wz,
          topY: ARENA_SURFACE_Y + CARD_THICKNESS,
          rotY: m.tapped ? -0.25 : 0,
        };
      }
    }
  }
  return null;
}

function createFlameRibbonGeometry(): THREE.BufferGeometry {
  const geom = new THREE.BufferGeometry();
  const positions = new Float32Array(FLAME_RIBBON_VERTS * 3);
  const uvs = new Float32Array(FLAME_RIBBON_VERTS * 2);
  const indices: number[] = [];

  for (let i = 0; i <= FLAME_RIBBON_SEGMENTS; i += 1) {
    const t = i / FLAME_RIBBON_SEGMENTS;
    uvs[i * 4] = t;
    uvs[i * 4 + 1] = 0;
    uvs[i * 4 + 2] = t;
    uvs[i * 4 + 3] = 1;
    if (i < FLAME_RIBBON_SEGMENTS) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
  }

  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  return geom;
}

// ============================================================================
// STAGE 01–04 WORLD-SPACE BURN VFX SYSTEM (Single, Tick, Combustion, AoE)
// ============================================================================

export const BurnVfx3D: React.FC<BurnVfx3DProps> = ({ fxQuality, gameState }) => {
  const { camera, gl, invalidate } = useThree();
  const highFx = fxQuality === 'high';
  const gameStateRef = useRef<GameState | null>(gameState);
  gameStateRef.current = gameState;

  const textures = useMemo(() => acquireBurnTextures(() => invalidate()), [invalidate]);

  useEffect(() => {
    return () => {
      releaseBurnTextures();
    };
  }, []);

  // --- Shared Zero-Alloc GPU Buffers ---
  const { pointsGeometry, pointsMaterial, posAttr, sizeAttr, alphaAttr, tileAttr, rotAttr } = useMemo(() => {
    const geom = new THREE.BufferGeometry();
    const pos = new Float32Array(MAX_POINTS * 3);
    const size = new Float32Array(MAX_POINTS);
    const alpha = new Float32Array(MAX_POINTS);
    const tile = new Float32Array(MAX_POINTS);
    const rot = new Float32Array(MAX_POINTS);

    const pAttr = new THREE.BufferAttribute(pos, 3);
    const sAttr = new THREE.BufferAttribute(size, 1);
    const aAttr = new THREE.BufferAttribute(alpha, 1);
    const tAttr = new THREE.BufferAttribute(tile, 1);
    const rAttr = new THREE.BufferAttribute(rot, 1);
    pAttr.setUsage(THREE.DynamicDrawUsage);
    sAttr.setUsage(THREE.DynamicDrawUsage);
    aAttr.setUsage(THREE.DynamicDrawUsage);
    tAttr.setUsage(THREE.DynamicDrawUsage);
    rAttr.setUsage(THREE.DynamicDrawUsage);

    geom.setAttribute('position', pAttr);
    geom.setAttribute('aSize', sAttr);
    geom.setAttribute('aAlpha', aAttr);
    geom.setAttribute('aTile', tAttr);
    geom.setAttribute('aRot', rAttr);

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uAtlas: { value: textures.flameAtlas },
        uPixelRatio: { value: Math.min(gl.getPixelRatio(), 2) },
        uIntensity: { value: 1.0 },
      },
      vertexShader: BURN_POINTS_VERTEX,
      fragmentShader: BURN_POINTS_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    return {
      pointsGeometry: geom,
      pointsMaterial: mat,
      posAttr: pAttr,
      sizeAttr: sAttr,
      alphaAttr: aAttr,
      tileAttr: tAttr,
      rotAttr: rAttr,
    };
  }, [gl, textures]);

  const { cinderGeo, cinderMat, fireballCoreGeo, fireballHaloGeo, fireballCoreMat, fireballHaloMat } = useMemo(() => {
    const geo = new THREE.OctahedronGeometry(0.055, 0);
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#2a120a'),
      emissive: new THREE.Color('#ff5a14'),
      emissiveIntensity: 2.4,
      roughness: 0.72,
      metalness: 0.15,
    });
    const fbCoreGeo = new THREE.IcosahedronGeometry(0.13, 1);
    const fbHaloGeo = new THREE.IcosahedronGeometry(0.24, 1);
    const fbCoreMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.6, 1.85, 0.85),
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    const fbHaloMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.1, 0.58, 0.08),
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    return {
      cinderGeo: geo,
      cinderMat: mat,
      fireballCoreGeo: fbCoreGeo,
      fireballHaloGeo: fbHaloGeo,
      fireballCoreMat: fbCoreMat,
      fireballHaloMat: fbHaloMat,
    };
  }, []);

  const ribbons = useMemo(() => {
    return Array.from({ length: MAX_FLAME_RIBBONS }, () => ({
      geometry: createFlameRibbonGeometry(),
      material: new THREE.ShaderMaterial({
        uniforms: {
          uProgress: { value: 0 },
          uTime: { value: 0 },
          uIntensity: { value: 1.0 },
        },
        vertexShader: FLAME_RIBBON_VERTEX,
        fragmentShader: FLAME_RIBBON_FRAGMENT,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      }),
    }));
  }, []);

  const { vortexGeo, vortexMat, wavefrontGeo, wavefrontMat, scorchGeo, scorchMat } = useMemo(() => {
    const vGeo = new THREE.PlaneGeometry(3.4, 3.4);
    const vMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uProgress: { value: 0 },
        uIntensity: { value: 1.0 },
      },
      vertexShader: FLAME_RIBBON_VERTEX,
      fragmentShader: INFERNO_VORTEX_FRAGMENT,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });

    const wGeo = new THREE.PlaneGeometry(1, 1);
    const wMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uWaveX: { value: 0 },
        uFade: { value: 0 },
        uIntensity: { value: 1.0 },
      },
      vertexShader: FLAME_RIBBON_VERTEX,
      fragmentShader: INFERNO_WAVEFRONT_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const sGeo = new THREE.PlaneGeometry(1, 1);
    const sMat = new THREE.ShaderMaterial({
      uniforms: {
        uCharMap: { value: textures.charCracksMap },
        uTime: { value: 0 },
        uWaveX: { value: 0 },
        uCoolDown: { value: 0 },
        uIntensity: { value: 1.0 },
      },
      vertexShader: FLAME_RIBBON_VERTEX,
      fragmentShader: INFERNO_BOARD_SCORCH_FRAGMENT,
      transparent: true,
      depthWrite: false,
    });

    return {
      vortexGeo: vGeo,
      vortexMat: vMat,
      wavefrontGeo: wGeo,
      wavefrontMat: wMat,
      scorchGeo: sGeo,
      scorchMat: sMat,
    };
  }, [textures]);

  useEffect(() => {
    return () => {
      pointsGeometry.dispose();
      pointsMaterial.dispose();
      cinderGeo.dispose();
      cinderMat.dispose();
      fireballCoreGeo.dispose();
      fireballHaloGeo.dispose();
      fireballCoreMat.dispose();
      fireballHaloMat.dispose();
      for (const r of ribbons) {
        r.geometry.dispose();
        r.material.dispose();
      }
      vortexGeo.dispose();
      vortexMat.dispose();
      wavefrontGeo.dispose();
      wavefrontMat.dispose();
      scorchGeo.dispose();
      scorchMat.dispose();
    };
  }, [
    cinderGeo,
    cinderMat,
    fireballCoreGeo,
    fireballHaloGeo,
    fireballCoreMat,
    fireballHaloMat,
    pointsGeometry,
    pointsMaterial,
    ribbons,
    scorchGeo,
    scorchMat,
    vortexGeo,
    vortexMat,
    wavefrontGeo,
    wavefrontMat,
  ]);

  // --- Pools ---
  const particlesRef = useRef<BurnParticle[]>(
    Array.from({ length: MAX_POINTS }, () => ({
      active: false,
      mode: 'stream',
      age: 0,
      life: 0.7,
      x: 0,
      y: -10,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      size: 0.25,
      tile: 0,
      rot: 0,
      vRot: 0,
      targetId: '',
      targetX: 0,
      targetZ: 0,
      aimX: 0,
      aimZ: 0,
      targetTopY: ARENA_SURFACE_Y + CARD_THICKNESS,
      targetRotY: 0,
    })),
  );

  const streamsRef = useRef<BurnStreamEmitter[]>(
    Array.from({ length: MAX_STREAMS }, () => ({
      active: false,
      age: 0,
      emitDuration: 0.42,
      spawnAcc: 0,
      originX: 0,
      originY: 1,
      originZ: 0,
      targetId: '',
      targetX: 0,
      targetZ: 0,
      targetTopY: ARENA_SURFACE_Y + CARD_THICKNESS,
      targetRotY: 0,
    })),
  );

  const cindersRef = useRef<CinderShard[]>(
    Array.from({ length: MAX_CINDERS }, () => ({
      active: false,
      age: 0,
      life: 0.55,
      x: 0,
      y: -10,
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
      sx: 1,
      sy: 1,
      sz: 1,
    })),
  );

  const ribbonSlotsRef = useRef<FlameRibbonSlot[]>(
    Array.from({ length: MAX_FLAME_RIBBONS }, () => ({
      active: false,
      age: 0,
      delay: 0,
      duration: 0.55,
    })),
  );

  const infernoRef = useRef<InfernoSweepState>({
    active: false,
    age: 0,
    waveDuration: 0.72,
    scorchCoolDuration: 1.7,
    totalDuration: 2.42,
    spawnAcc: 0,
    applyBurnContacts: true,
    layout: resolveInfernoZoneLayout('ai'),
    targets: [],
  });

  const fireballsRef = useRef<FireballSlot[]>(
    Array.from({ length: MAX_FIREBALLS }, () => ({
      active: false,
      age: 0,
      duration: 0.28,
      fromX: 0,
      fromZ: 0,
      toX: 0,
      toZ: 0,
      arcHeight: 0.75,
      trailAcc: 0,
    })),
  );
  const fireballGroupRefs = useRef<Array<THREE.Group | null>>([]);
  const nextFireballRef = useRef(0);

  const cindersMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const vortexMeshRef = useRef<THREE.Mesh | null>(null);
  const wavefrontMeshRef = useRef<THREE.Mesh | null>(null);
  const scorchMeshRef = useRef<THREE.Mesh | null>(null);
  const ribbonMeshRefs = useRef<Array<THREE.Mesh | null>>([]);
  const fireLightRef = useRef<THREE.PointLight | null>(null);
  const lightIntensityRef = useRef(0);
  const idleEmberAccRef = useRef(0);
  const simTimeRef = useRef(0);
  const particleCursorRef = useRef(0);
  const burningSlotsRef = useRef<BurningCardSlot[]>([]);
  const simActiveRef = useRef(false);
  const hadCindersRef = useRef(false);

  useEffect(() => {
    const slots = Array.from(collectBurningBoardCards(gameState).values());
    burningSlotsRef.current = slots;
    if (slots.length > 0) {
      simActiveRef.current = true;
    }
  }, [gameState]);

  const allocParticle = (): BurnParticle | null => {
    const pool = particlesRef.current;
    const budget = resolveBurnParticleBudget(vfxClock.getPreset(), highFx);
    if (budget <= 0) return null;
    const cap = Math.min(MAX_POINTS, budget);
    for (let n = 0; n < cap; n += 1) {
      const idx = (particleCursorRef.current + n) % cap;
      if (!pool[idx].active) {
        particleCursorRef.current = (idx + 1) % cap;
        return pool[idx];
      }
    }
    return null;
  };

  const spawnCinderBurst = (cx: number, cy: number, cz: number, count: number, spread = 2.4) => {
    const pool = cindersRef.current;
    let spawned = 0;
    for (let i = 0; i < pool.length && spawned < count; i += 1) {
      const s = pool[i];
      if (s.active) continue;
      const ang = (Math.PI * 2 * spawned) / Math.max(count, 1) + (Math.random() - 0.5) * 0.45;
      const spd = spread * (0.45 + Math.random() * 0.85);
      s.active = true;
      s.age = 0;
      s.life = 0.42 + Math.random() * 0.36;
      s.x = cx + (Math.random() - 0.5) * CARD_WIDTH * 0.7;
      s.y = cy + 0.05 + Math.random() * 0.14;
      s.z = cz + (Math.random() - 0.5) * CARD_DEPTH * 0.7;
      s.vx = Math.cos(ang) * spd;
      s.vy = 2.1 + Math.random() * 2.4;
      s.vz = Math.sin(ang) * spd;
      s.rx = Math.random() * Math.PI;
      s.ry = Math.random() * Math.PI;
      s.rz = Math.random() * Math.PI;
      s.vrx = (Math.random() - 0.5) * 14;
      s.vry = (Math.random() - 0.5) * 14;
      s.vrz = (Math.random() - 0.5) * 14;
      const sc = 0.55 + Math.random() * 0.9;
      s.sx = sc;
      s.sy = sc * (0.45 + Math.random() * 0.5);
      s.sz = sc;
      spawned += 1;
    }
  };

  const spawnSparkBurst = (
    cx: number,
    cy: number,
    cz: number,
    count: number,
    speedScale = 1.0,
    includeSmoke = false,
  ) => {
    for (let i = 0; i < count; i += 1) {
      const p = allocParticle();
      if (!p) break;
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.65 + Math.random() * 1.45) * speedScale;
      const isSmoke = includeSmoke && i % 4 === 0;
      p.active = true;
      p.mode = isSmoke ? 'smoke' : 'rise';
      p.age = 0;
      p.life = isSmoke ? 0.62 + Math.random() * 0.32 : 0.34 + Math.random() * 0.28;
      p.x = cx + (Math.random() - 0.5) * CARD_WIDTH * 0.65;
      p.y = cy + 0.04 + Math.random() * 0.12;
      p.z = cz + (Math.random() - 0.5) * CARD_DEPTH * 0.65;
      p.vx = Math.cos(ang) * spd;
      p.vy = (isSmoke ? 1.1 : 1.7 + Math.random() * 1.9) * speedScale;
      p.vz = Math.sin(ang) * spd;
      p.size = isSmoke ? 0.52 + Math.random() * 0.28 : 0.22 + Math.random() * 0.28;
      p.tile = isSmoke ? 3 : i % 3 === 0 ? 2 : i % 2 === 0 ? 0 : 1;
      p.rot = Math.random() * Math.PI * 2;
      p.vRot = (Math.random() - 0.5) * 4.5;
      p.targetId = '';
    }
  };

  const resolveScreenPointToWorld = (pt: Point): { x: number; topY: number; z: number } => {
    const rect = gl.domElement.getBoundingClientRect();
    const g = screenToArenaGround(pt, camera, rect);
    return g
      ? { x: g.x, topY: ARENA_SURFACE_Y + CARD_THICKNESS, z: g.z }
      : { x: 0, topY: ARENA_SURFACE_Y + CARD_THICKNESS, z: 0 };
  };

  // --- Subscribe to vfxBus ---
  useEffect(() => {
    return vfxBus.subscribe((cmd: VfxCommand) => {
      if (prefersReducedMotion() || vfxClock.getPreset() === 'minimal') return;

      if (cmd.type === 'CLEAR_ALL') {
        for (const p of particlesRef.current) p.active = false;
        for (const s of streamsRef.current) s.active = false;
        for (const c of cindersRef.current) c.active = false;
        for (const r of ribbonSlotsRef.current) r.active = false;
        for (const fb of fireballsRef.current) fb.active = false;
        infernoRef.current.active = false;
        clearCardBurnContacts();
        simActiveRef.current = true;
        return;
      }

      if (cmd.type === 'PROJECTILE' && cmd.element === 'fire') {
        simActiveRef.current = true;
        const fromW = resolveScreenPointToWorld(cmd.from);
        const toW = resolveScreenPointToWorld(cmd.to);
        const dist = Math.hypot(toW.x - fromW.x, toW.z - fromW.z);
        const idx = nextFireballRef.current;
        nextFireballRef.current = (idx + 1) % MAX_FIREBALLS;
        const fb = fireballsRef.current[idx];
        fb.active = true;
        fb.age = 0;
        fb.duration = THREE.MathUtils.clamp((cmd.durationMs ?? 280) / 1000, 0.18, 0.65);
        fb.fromX = fromW.x;
        fb.fromZ = fromW.z;
        fb.toX = toW.x;
        fb.toZ = toW.z;
        fb.arcHeight = THREE.MathUtils.clamp(0.48 + dist * 0.14, 0.55, 1.45);
        fb.trailAcc = 0;

        // Seed 2 swirling flame ribbons chasing the fireball arc
        let assigned = 0;
        for (let i = 0; i < MAX_FLAME_RIBBONS && assigned < 2; i += 1) {
          const rSlot = ribbonSlotsRef.current[i];
          if (rSlot.active) continue;
          rSlot.active = true;
          rSlot.age = 0;
          rSlot.delay = assigned * 0.04;
          rSlot.duration = fb.duration + 0.18;
          const posArr = ribbons[i].geometry.attributes.position.array as Float32Array;
          fillFlameRibbonPositions(
            posArr,
            fromW.x,
            ARENA_SURFACE_Y + 0.36,
            fromW.z,
            toW.x,
            ARENA_SURFACE_Y + 0.16,
            toW.z,
            fb.arcHeight * 0.92,
            0.18 * (assigned === 0 ? 1 : -1),
            0.15,
            assigned * 2.8,
          );
          ribbons[i].geometry.attributes.position.needsUpdate = true;
          assigned += 1;
        }

        if (fireLightRef.current) {
          fireLightRef.current.position.set(fromW.x, ARENA_SURFACE_Y + 0.9, fromW.z);
          lightIntensityRef.current = Math.max(lightIntensityRef.current, 2.8);
        }
        invalidate();
        return;
      }

      if (cmd.type === 'STATUS_PROC' && cmd.status === 'burn') {
        simActiveRef.current = true;
        const nowMs = performance.now();
        const cardSlot = findCardWorldSlot(gameStateRef.current, cmd.targetId);
        const target = cardSlot ?? {
          ...resolveScreenPointToWorld(cmd.at),
          rotY: 0,
        };

        if (cmd.isTick) {
          // Snappy DoT Tick flare (~0.45s): upward ember/flame burst + card shell flare pulse
          if (cmd.targetId) {
            triggerCardBurnFlare(cmd.targetId, nowMs);
          }
          spawnSparkBurst(target.x, target.topY, target.z, highFx ? 20 : 10, 0.95, true);
          if (fireLightRef.current) {
            fireLightRef.current.position.set(target.x, target.topY + 0.85, target.z);
            lightIntensityRef.current = Math.max(lightIntensityRef.current, 2.2);
          }
          invalidate();
          return;
        }

        // Full 4-Stage Single-Target Burn Application
        const srcWorld = cmd.sourceAt ? resolveScreenPointToWorld(cmd.sourceAt) : null;
        resolveBurnEmitterOrigin(
          { x: target.x, y: target.topY, z: target.z },
          srcWorld ? { x: srcWorld.x, y: srcWorld.topY, z: srcWorld.z } : null,
          TMP_ORIGIN,
        );

        const stream = streamsRef.current.find((s) => !s.active);
        if (stream) {
          stream.active = true;
          stream.age = 0;
          stream.emitDuration = 0.42;
          stream.spawnAcc = 0;
          stream.originX = TMP_ORIGIN.x;
          stream.originY = TMP_ORIGIN.y;
          stream.originZ = TMP_ORIGIN.z;
          stream.targetId = cmd.targetId ?? '';
          stream.targetX = target.x;
          stream.targetZ = target.z;
          stream.targetTopY = target.topY;
          stream.targetRotY = target.rotY;
        }

        // Seed 3 curling flame ribbons from emitter origin to target card
        let assignedRibbons = 0;
        for (let i = 0; i < MAX_FLAME_RIBBONS && assignedRibbons < 3; i += 1) {
          const rSlot = ribbonSlotsRef.current[i];
          if (rSlot.active) continue;
          rSlot.active = true;
          rSlot.age = 0;
          rSlot.delay = assignedRibbons * 0.06;
          rSlot.duration = 0.52;
          const posArr = ribbons[i].geometry.attributes.position.array as Float32Array;
          fillFlameRibbonPositions(
            posArr,
            TMP_ORIGIN.x + (assignedRibbons - 1) * 0.16,
            TMP_ORIGIN.y,
            TMP_ORIGIN.z,
            target.x + (assignedRibbons - 1) * 0.22,
            target.topY + 0.08,
            target.z,
            0.35 + assignedRibbons * 0.1,
            0.22,
            0.14 + (assignedRibbons === 1 ? 0.05 : 0),
            assignedRibbons * 2.1,
          );
          ribbons[i].geometry.attributes.position.needsUpdate = true;
          assignedRibbons += 1;
        }

        if (fireLightRef.current) {
          fireLightRef.current.position.set(target.x, target.topY + 1.0, target.z);
          lightIntensityRef.current = Math.max(lightIntensityRef.current, 3.0);
        }
        invalidate();
        return;
      }

      if (cmd.type === 'BURN_COMBUSTION') {
        simActiveRef.current = true;
        const nowMs = performance.now();
        const cardSlot = findCardWorldSlot(gameStateRef.current, cmd.targetId);
        const target = cardSlot ?? {
          ...resolveScreenPointToWorld(cmd.at),
          rotY: 0,
        };
        if (cmd.targetId) {
          triggerCardBurnCombustion(cmd.targetId, nowMs);
        }
        spawnSparkBurst(target.x, target.topY, target.z, highFx ? 42 : 20, 1.55, true);
        spawnCinderBurst(target.x, target.topY, target.z, highFx ? 22 : 10, 2.8);
        if (fireLightRef.current) {
          fireLightRef.current.position.set(target.x, target.topY + 1.15, target.z);
          lightIntensityRef.current = Math.max(lightIntensityRef.current, 4.8);
        }
        invalidate();
        return;
      }

      if (cmd.type === 'INFERNO_BURN' || (cmd.type === 'AOE_WAVE' && cmd.element === 'fire')) {
        simActiveRef.current = true;
        const resolvedSide: PlayerId | 'BOTH' =
          cmd.type === 'INFERNO_BURN'
            ? cmd.side
            : cmd.side === 'ALL_ENEMIES'
              ? 'BOTH'
              : cmd.side;
        const applyBurnContacts = cmd.type === 'INFERNO_BURN';
        const layout = resolveInfernoZoneLayout(resolvedSide);
        const sweep = infernoRef.current;
        sweep.active = true;
        sweep.age = 0;
        sweep.waveDuration = 0.72;
        sweep.scorchCoolDuration = 1.7;
        sweep.totalDuration = sweep.waveDuration + sweep.scorchCoolDuration;
        sweep.spawnAcc = 0;
        sweep.applyBurnContacts = applyBurnContacts;
        sweep.layout = layout;
        sweep.targets = [];

        // Build sequential target list for Stage 03 slot-by-slot ignition
        const state = gameStateRef.current;
        const targetIdSet =
          cmd.type === 'INFERNO_BURN' && cmd.targetIds && cmd.targetIds.length > 0
            ? new Set(cmd.targetIds)
            : null;
        if (state) {
          const sides: PlayerId[] = resolvedSide === 'BOTH' ? ['ai', 'player'] : [resolvedSide];
          for (const s of sides) {
            const board = state.players[s].board;
            for (let slot = 0; slot < board.length; slot += 1) {
              const m = board[slot];
              if (!m) continue;
              if (targetIdSet && !targetIdSet.has(m.instanceId)) continue;
              const [wx, , wz] = getCreatureSlotWorldPos(s, slot);
              sweep.targets.push({
                instanceId: m.instanceId,
                x: wx,
                z: wz,
                topY: ARENA_SURFACE_Y + CARD_THICKNESS,
                triggerT: computeInfernoSlotTriggerTime(wx, layout, sweep.waveDuration),
                triggered: false,
              });
            }
          }
        }

        // Seed 5 sweeping board-wide flame/ash ribbons across the inferno zone
        let assigned = 0;
        for (let i = 0; i < MAX_FLAME_RIBBONS && assigned < 5; i += 1) {
          const rSlot = ribbonSlotsRef.current[i];
          rSlot.active = true;
          rSlot.age = 0;
          rSlot.delay = assigned * 0.055;
          rSlot.duration = 0.78;
          const zFrac = (assigned / 4 - 0.5) * layout.depth * 0.85;
          const posArr = ribbons[i].geometry.attributes.position.array as Float32Array;
          fillFlameRibbonPositions(
            posArr,
            layout.vortexX,
            ARENA_SURFACE_Y + 0.55 + (assigned % 2) * 0.25,
            layout.centerZ + zFrac * 0.6,
            layout.endX + 0.65,
            ARENA_SURFACE_Y + 0.35 + (assigned % 3) * 0.18,
            layout.centerZ + zFrac,
            0.55,
            0.35,
            0.26,
            assigned * 1.45,
          );
          ribbons[i].geometry.attributes.position.needsUpdate = true;
          assigned += 1;
        }

        if (fireLightRef.current) {
          fireLightRef.current.position.set(layout.centerX, ARENA_SURFACE_Y + 2.2, layout.centerZ);
          lightIntensityRef.current = Math.max(lightIntensityRef.current, 4.5);
        }
        invalidate();
      }
    });
  }, [camera, gl, highFx, invalidate, ribbons]);

  // --- Per-frame Zero-Allocation Simulation Loop ---
  useFrame((_, rawDelta) => {
    if (!simActiveRef.current && burningSlotsRef.current.length === 0) {
      return;
    }
    const nowMs = performance.now();
    const dt = Math.min(rawDelta, 0.05) * vfxClock.getTimeScale(nowMs);
    if (dt <= 0) return;

    simTimeRef.current += dt;
    const t = simTimeRef.current;
    const reduceFlashes = vfxClock.isReduceFlashes();
    const intensityScale = reduceFlashes ? 0.58 : 1.0;

    pointsMaterial.uniforms.uIntensity.value = intensityScale;
    vortexMat.uniforms.uIntensity.value = intensityScale;
    wavefrontMat.uniforms.uIntensity.value = intensityScale;
    scorchMat.uniforms.uIntensity.value = intensityScale;

    let anyActive = false;

    // 1. Update Single-Target Stage 01 Ember Stream Emitters
    for (let i = 0; i < streamsRef.current.length; i += 1) {
      const s = streamsRef.current[i];
      if (!s.active) continue;
      anyActive = true;
      s.age += dt;
      if (s.age >= s.emitDuration) {
        s.active = false;
        continue;
      }
      const rate = highFx ? 145 : 70;
      s.spawnAcc += dt * rate;
      while (s.spawnAcc >= 1) {
        s.spawnAcc -= 1;
        const p = allocParticle();
        if (!p) break;
        p.active = true;
        p.mode = 'stream';
        p.age = 0;
        p.life = 0.52 + Math.random() * 0.28;
        p.x = s.originX + (Math.random() - 0.5) * 0.34;
        p.y = s.originY + (Math.random() - 0.5) * 0.24;
        p.z = s.originZ + (Math.random() - 0.5) * 0.34;

        const aimX = s.targetX + (Math.random() - 0.5) * CARD_WIDTH * 0.86;
        const aimZ = s.targetZ + (Math.random() - 0.5) * CARD_DEPTH * 0.86;
        const travelT = 0.24 + Math.random() * 0.14;
        p.vx = (aimX - p.x) / travelT;
        p.vy = (s.targetTopY - p.y) / travelT - 0.55;
        p.vz = (aimZ - p.z) / travelT;
        p.size = 0.22 + Math.random() * 0.26;
        p.tile = Math.random() < 0.45 ? 0 : Math.random() < 0.8 ? 1 : 2;
        p.rot = Math.random() * Math.PI * 2;
        p.vRot = (Math.random() - 0.5) * 5.0;
        p.targetId = s.targetId;
        p.targetX = s.targetX;
        p.targetZ = s.targetZ;
        p.aimX = aimX;
        p.aimZ = aimZ;
        p.targetTopY = s.targetTopY;
        p.targetRotY = s.targetRotY;
      }
    }

    // 2. Update Full-Board INFERNO_BURN AoE Sweep (Stages 01–04)
    const sweep = infernoRef.current;
    if (sweep.active) {
      anyActive = true;
      sweep.age += dt;
      const waveProgress = THREE.MathUtils.clamp(sweep.age / sweep.waveDuration, 0, 1);
      const coolDown = THREE.MathUtils.clamp(
        (sweep.age - sweep.waveDuration * 0.72) / sweep.scorchCoolDuration,
        0,
        1,
      );

      // Stage 01: Firestorm Vortex mesh
      if (vortexMeshRef.current) {
        const showVortex = sweep.age < sweep.waveDuration * 1.15;
        vortexMeshRef.current.visible = showVortex;
        if (showVortex) {
          vortexMeshRef.current.position.set(
            sweep.layout.vortexX,
            ARENA_SURFACE_Y + 0.95,
            sweep.layout.vortexZ,
          );
          vortexMat.uniforms.uTime.value = t;
          vortexMat.uniforms.uProgress.value = THREE.MathUtils.clamp(
            sweep.age / (sweep.waveDuration * 1.15),
            0,
            1,
          );
        }
      }

      // Stage 03: Fiery Shockwave Front mesh
      if (wavefrontMeshRef.current) {
        const showFront = sweep.age < sweep.waveDuration * 1.18;
        wavefrontMeshRef.current.visible = showFront;
        if (showFront) {
          wavefrontMeshRef.current.position.set(
            sweep.layout.centerX,
            ARENA_SURFACE_Y + 0.12,
            sweep.layout.centerZ,
          );
          wavefrontMeshRef.current.scale.set(sweep.layout.width, sweep.layout.depth, 1);
          wavefrontMat.uniforms.uTime.value = t;
          wavefrontMat.uniforms.uWaveX.value = waveProgress * 1.12;
          wavefrontMat.uniforms.uFade.value =
            1.0 - THREE.MathUtils.smoothstep(sweep.age, sweep.waveDuration * 0.78, sweep.waveDuration * 1.18);
        }
      }

      // Stage 04: Global Board Scorch & Molten Veins overlay (cools & fades in ~1.7s)
      if (scorchMeshRef.current) {
        scorchMeshRef.current.visible = true;
        scorchMeshRef.current.position.set(
          sweep.layout.centerX,
          ARENA_SURFACE_Y + 0.024,
          sweep.layout.centerZ,
        );
        scorchMeshRef.current.scale.set(sweep.layout.width * 1.04, sweep.layout.depth * 1.08, 1);
        scorchMat.uniforms.uTime.value = t;
        scorchMat.uniforms.uWaveX.value = Math.min(1.08, waveProgress * 1.12);
        scorchMat.uniforms.uCoolDown.value = coolDown;
      }

      // Stage 02: High-density diagonal embers & rolling smoke swept by heat wind
      if (sweep.age < sweep.waveDuration * 1.05) {
        const waveWorldX = THREE.MathUtils.lerp(sweep.layout.startX, sweep.layout.endX, waveProgress);
        if (fireLightRef.current) {
          fireLightRef.current.position.set(waveWorldX, ARENA_SURFACE_Y + 1.65, sweep.layout.centerZ);
          lightIntensityRef.current = Math.max(lightIntensityRef.current, 4.2 * (1 - waveProgress * 0.4));
        }

        sweep.spawnAcc += dt * (highFx ? 170 : 80);
        while (sweep.spawnAcc >= 1) {
          sweep.spawnAcc -= 1;
          const p = allocParticle();
          if (!p) break;
          const isSmoke = Math.random() < 0.22;
          p.active = true;
          p.mode = isSmoke ? 'smoke' : 'inferno';
          p.age = 0;
          p.life = isSmoke ? 0.72 + Math.random() * 0.35 : 0.45 + Math.random() * 0.34;
          p.x = waveWorldX - Math.random() * 1.1;
          p.y = ARENA_SURFACE_Y + 0.1 + Math.random() * 0.65;
          p.z = sweep.layout.centerZ + (Math.random() - 0.5) * sweep.layout.depth * 0.92;
          p.vx = 4.2 + Math.random() * 3.2;
          p.vy = isSmoke ? 1.1 + Math.random() * 0.9 : 1.5 + Math.random() * 2.1;
          p.vz = (Math.random() - 0.5) * 1.2;
          p.size = isSmoke ? 0.62 + Math.random() * 0.35 : 0.24 + Math.random() * 0.32;
          p.tile = isSmoke ? 3 : Math.random() < 0.45 ? 0 : Math.random() < 0.8 ? 1 : 2;
          p.rot = Math.random() * Math.PI * 2;
          p.vRot = (Math.random() - 0.5) * 5.0;
          p.targetId = '';
        }
      }

      // Stage 03: Sequential slot-by-slot card ignition impacts
      for (let i = 0; i < sweep.targets.length; i += 1) {
        const node = sweep.targets[i];
        if (!node.triggered && sweep.age >= node.triggerT) {
          node.triggered = true;
          if (sweep.applyBurnContacts) {
            recordCardBurnContact(node.instanceId, 0.25 + Math.random() * 0.5, 0.25 + Math.random() * 0.5, nowMs);
            recordCardBurnContact(node.instanceId, 0.15 + Math.random() * 0.7, 0.15 + Math.random() * 0.7, nowMs);
          }
          spawnSparkBurst(node.x, node.topY, node.z, highFx ? 16 : 8, 1.15, false);
          spawnCinderBurst(node.x, node.topY, node.z, highFx ? 6 : 3, 1.9);
        }
      }

      if (sweep.age >= sweep.totalDuration) {
        sweep.active = false;
        if (vortexMeshRef.current) vortexMeshRef.current.visible = false;
        if (wavefrontMeshRef.current) wavefrontMeshRef.current.visible = false;
        if (scorchMeshRef.current) scorchMeshRef.current.visible = false;
      }
    } else {
      if (vortexMeshRef.current) vortexMeshRef.current.visible = false;
      if (wavefrontMeshRef.current) wavefrontMeshRef.current.visible = false;
      if (scorchMeshRef.current) scorchMeshRef.current.visible = false;
    }

    // 3. Gentle Idle Rising Embers on Active Burning Cards
    const burningEntries = burningSlotsRef.current;
    if (highFx && vfxClock.getPreset() !== 'minimal' && burningEntries.length > 0) {
      anyActive = true;
      idleEmberAccRef.current += dt * Math.min(burningEntries.length * 5.5, 22);
      while (idleEmberAccRef.current >= 1) {
        idleEmberAccRef.current -= 1;
        const card = burningEntries[Math.floor(Math.random() * burningEntries.length)];
        const p = allocParticle();
        if (!p) break;
        // Emit mostly along card perimeter so center art stays super crisp
        const sideEdge = Math.floor(Math.random() * 4);
        let ex = (Math.random() - 0.5) * CARD_WIDTH * 0.92;
        let ez = (Math.random() - 0.5) * CARD_DEPTH * 0.92;
        if (sideEdge === 0) ex = -CARD_WIDTH * 0.48;
        else if (sideEdge === 1) ex = CARD_WIDTH * 0.48;
        else if (sideEdge === 2) ez = -CARD_DEPTH * 0.48;
        else ez = CARD_DEPTH * 0.48;

        p.active = true;
        p.mode = 'rise';
        p.age = 0;
        p.life = 0.55 + Math.random() * 0.42;
        p.x = card.x + ex;
        p.y = card.topY + 0.03;
        p.z = card.z + ez;
        p.vx = (Math.random() - 0.5) * 0.32;
        p.vy = 0.65 + Math.random() * 0.75;
        p.vz = (Math.random() - 0.5) * 0.32;
        p.size = 0.14 + Math.random() * 0.12 * Math.min(card.stacks, 3) * 0.5;
        p.tile = Math.random() < 0.72 ? 1 : 0;
        p.rot = Math.random() * Math.PI * 2;
        p.vRot = (Math.random() - 0.5) * 3.0;
        p.targetId = '';
      }
    }

    // 4. Simulate All Active Burn Particles (Stage 02 Buoyancy + Curl, Stage 03 OBB Collision)
    const posArr = posAttr.array as Float32Array;
    const sizeArr = sizeAttr.array as Float32Array;
    const alphaArr = alphaAttr.array as Float32Array;
    const tileArr = tileAttr.array as Float32Array;
    const rotArr = rotAttr.array as Float32Array;

    const pool = particlesRef.current;
    let anyPointChanged = false;
    for (let i = 0; i < MAX_POINTS; i += 1) {
      const p = pool[i];
      if (!p.active) {
        if (alphaArr[i] !== 0) {
          alphaArr[i] = 0;
          anyPointChanged = true;
        }
        continue;
      }
      anyActive = true;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        alphaArr[i] = 0;
        anyPointChanged = true;
        continue;
      }

      anyPointChanged = true;

      const lifeT = p.age / p.life;
      sampleThermalBuoyancyCurl(p.x, p.y, p.z, t, TMP_CURL);

      if (p.mode === 'stream') {
        // Guide toward target card with curl turbulence
        p.vx += TMP_CURL.x * dt * 1.4;
        p.vy += (TMP_CURL.y * 0.25 - 1.2) * dt;
        p.vz += TMP_CURL.z * dt * 1.4;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;

        // Stage 03: Exact 3D Card OBB surface collision -> Ignition Contact Seed!
        const hit = testCardBurnCollision(
          p.x,
          p.y,
          p.z,
          p.targetX,
          p.targetTopY,
          p.targetZ,
          p.targetRotY,
          CARD_WIDTH * 0.5,
          CARD_DEPTH * 0.5,
        );
        if (hit.hit) {
          if (p.targetId) {
            recordCardBurnContact(p.targetId, hit.u, hit.v, nowMs);
          }
          p.mode = 'ignite';
          p.age = 0;
          p.life = 0.28 + Math.random() * 0.18;
          p.y = p.targetTopY + 0.04;
          p.vx = (Math.random() - 0.5) * 1.1;
          p.vy = 1.25 + Math.random() * 1.4;
          p.vz = (Math.random() - 0.5) * 1.1;
          p.tile = 2; // star-flare ignition burst
          p.size *= 1.35;
        }
      } else {
        // Rising thermal convection (ignite, rise, inferno, smoke)
        const buoyMul = p.mode === 'smoke' ? 0.55 : 0.9;
        p.vx += TMP_CURL.x * dt * 0.85;
        p.vy += TMP_CURL.y * dt * buoyMul;
        p.vz += TMP_CURL.z * dt * 0.85;
        p.vx *= 1 - dt * 1.2;
        p.vz *= 1 - dt * 1.2;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
      }

      p.rot += p.vRot * dt;

      const fadeIn = Math.min(1, lifeT * 5.5);
      const fadeOut = 1 - Math.pow(lifeT, 1.4);
      const alpha = fadeIn * fadeOut * (p.mode === 'smoke' ? 0.42 : 0.92);

      posArr[i * 3] = p.x;
      posArr[i * 3 + 1] = p.y;
      posArr[i * 3 + 2] = p.z;
      sizeArr[i] = p.size * (p.mode === 'smoke' ? 1 + lifeT * 0.9 : 1 - lifeT * 0.25);
      alphaArr[i] = alpha;
      tileArr[i] = p.tile;
      rotArr[i] = p.rot;
    }

    if (anyPointChanged) {
      posAttr.needsUpdate = true;
      sizeAttr.needsUpdate = true;
      alphaAttr.needsUpdate = true;
      tileAttr.needsUpdate = true;
      rotAttr.needsUpdate = true;
    }

    // 5. Update Swirling Flame & Ash Ribbons
    for (let i = 0; i < MAX_FLAME_RIBBONS; i += 1) {
      const slot = ribbonSlotsRef.current[i];
      const mesh = ribbonMeshRefs.current[i];
      if (!mesh) continue;
      if (!slot.active) {
        mesh.visible = false;
        continue;
      }
      anyActive = true;
      slot.age += dt;
      if (slot.age < slot.delay) {
        mesh.visible = false;
        continue;
      }
      const p = (slot.age - slot.delay) / slot.duration;
      if (p >= 1) {
        slot.active = false;
        mesh.visible = false;
        continue;
      }
      mesh.visible = true;
      ribbons[i].material.uniforms.uProgress.value = p;
      ribbons[i].material.uniforms.uTime.value = t;
      ribbons[i].material.uniforms.uIntensity.value = intensityScale;
    }

    // 6. Update Instanced Cinder Shards (Combustion & AoE ignition debris)
    if (cindersMeshRef.current) {
      let activeCinders = 0;
      const cinders = cindersRef.current;
      for (let i = 0; i < MAX_CINDERS; i += 1) {
        const c = cinders[i];
        if (!c.active) {
          if (hadCindersRef.current) {
            TMP_DUMMY.scale.set(0, 0, 0);
            TMP_DUMMY.updateMatrix();
            cindersMeshRef.current.setMatrixAt(i, TMP_DUMMY.matrix);
          }
          continue;
        }
        anyActive = true;
        c.age += dt;
        if (c.age >= c.life) {
          c.active = false;
          TMP_DUMMY.scale.set(0, 0, 0);
          TMP_DUMMY.updateMatrix();
          cindersMeshRef.current.setMatrixAt(i, TMP_DUMMY.matrix);
          continue;
        }
        c.vy -= 7.8 * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.z += c.vz * dt;
        if (c.y < ARENA_SURFACE_Y + 0.03) {
          c.y = ARENA_SURFACE_Y + 0.03;
          c.vy = Math.abs(c.vy) * 0.35;
          c.vx *= 0.65;
          c.vz *= 0.65;
        }
        c.rx += c.vrx * dt;
        c.ry += c.vry * dt;
        c.rz += c.vrz * dt;
        const sc = 1 - Math.pow(c.age / c.life, 1.8);
        TMP_DUMMY.position.set(c.x, c.y, c.z);
        TMP_DUMMY.rotation.set(c.rx, c.ry, c.rz);
        TMP_DUMMY.scale.set(c.sx * sc, c.sy * sc, c.sz * sc);
        TMP_DUMMY.updateMatrix();
        cindersMeshRef.current.setMatrixAt(i, TMP_DUMMY.matrix);
        activeCinders += 1;
      }
      cindersMeshRef.current.visible = activeCinders > 0;
      if (activeCinders > 0 || hadCindersRef.current) {
        cindersMeshRef.current.instanceMatrix.needsUpdate = true;
      }
      hadCindersRef.current = activeCinders > 0;
    }

    // 6.5 Update Polished Fireball Projectiles (RED spells without Burn)
    for (let i = 0; i < MAX_FIREBALLS; i += 1) {
      const fb = fireballsRef.current[i];
      const grp = fireballGroupRefs.current[i];
      if (!fb.active) {
        if (grp) grp.visible = false;
        continue;
      }
      anyActive = true;
      fb.age += dt;
      const u = Math.min(1, fb.age / fb.duration);
      const fx = THREE.MathUtils.lerp(fb.fromX, fb.toX, u);
      const fz = THREE.MathUtils.lerp(fb.fromZ, fb.toZ, u);
      const fy = ARENA_SURFACE_Y + 0.34 + Math.sin(u * Math.PI) * fb.arcHeight;

      if (grp) {
        grp.visible = true;
        grp.position.set(fx, fy, fz);
        grp.rotation.x += dt * 7.5;
        grp.rotation.y += dt * 9.0;
        const pulse = 0.92 + 0.16 * Math.sin(fb.age * 28);
        grp.scale.setScalar(pulse);
      }

      if (fireLightRef.current) {
        fireLightRef.current.position.set(fx, fy + 0.45, fz);
        lightIntensityRef.current = Math.max(lightIntensityRef.current, 3.2);
      }

      // Continuous flame-atlas ember + curling flame + smoke trail
      fb.trailAcc += dt * (highFx ? 120 : 55);
      while (fb.trailAcc >= 1) {
        fb.trailAcc -= 1;
        const p = allocParticle();
        if (!p) break;
        const isSmoke = Math.random() < 0.22;
        p.active = true;
        p.mode = isSmoke ? 'smoke' : 'rise';
        p.age = 0;
        p.life = isSmoke ? 0.46 + Math.random() * 0.22 : 0.24 + Math.random() * 0.2;
        p.x = fx + (Math.random() - 0.5) * 0.22;
        p.y = fy + (Math.random() - 0.5) * 0.18;
        p.z = fz + (Math.random() - 0.5) * 0.22;
        p.vx = (Math.random() - 0.5) * 0.7;
        p.vy = isSmoke ? 0.8 + Math.random() * 0.6 : 0.55 + Math.random() * 0.9;
        p.vz = (Math.random() - 0.5) * 0.7;
        p.size = isSmoke ? 0.44 + Math.random() * 0.2 : 0.22 + Math.random() * 0.24;
        p.tile = isSmoke ? 3 : Math.random() < 0.55 ? 0 : 1;
        p.rot = Math.random() * Math.PI * 2;
        p.vRot = (Math.random() - 0.5) * 5.0;
        p.targetId = '';
      }

      if (u >= 1) {
        fb.active = false;
        if (grp) grp.visible = false;
        // Arrival Thermal Impact Detonation (sparks + rising flames + bouncing cinders)
        spawnSparkBurst(fb.toX, ARENA_SURFACE_Y + CARD_THICKNESS, fb.toZ, highFx ? 24 : 12, 1.25, true);
        spawnCinderBurst(fb.toX, ARENA_SURFACE_Y + CARD_THICKNESS, fb.toZ, highFx ? 10 : 5, 2.2);
        if (fireLightRef.current) {
          fireLightRef.current.position.set(fb.toX, ARENA_SURFACE_Y + 0.95, fb.toZ);
          lightIntensityRef.current = Math.max(lightIntensityRef.current, 3.8);
        }
      }
    }

    // 7. Decay Dynamic Fire Point Light
    if (fireLightRef.current) {
      if (lightIntensityRef.current > 0.02) {
        anyActive = true;
        lightIntensityRef.current = Math.max(0, lightIntensityRef.current - dt * 5.2);
        fireLightRef.current.intensity = lightIntensityRef.current * intensityScale;
      } else {
        fireLightRef.current.intensity = 0;
      }
    }

    if (anyActive) {
      invalidate();
    } else if (!anyPointChanged && !hadCindersRef.current && burningEntries.length === 0) {
      simActiveRef.current = false;
    }
  });

  return (
    <group name="BurnVfx3D">
      <points geometry={pointsGeometry} material={pointsMaterial} frustumCulled={false} renderOrder={24} />
      <instancedMesh
        ref={cindersMeshRef}
        args={[cinderGeo, cinderMat, MAX_CINDERS]}
        frustumCulled={false}
        renderOrder={23}
        visible={false}
      />
      {Array.from({ length: MAX_FIREBALLS }, (_, idx) => (
        <group
          key={`fb-${idx}`}
          ref={(el) => {
            fireballGroupRefs.current[idx] = el;
          }}
          visible={false}
        >
          <mesh geometry={fireballCoreGeo} material={fireballCoreMat} renderOrder={25} />
          <mesh geometry={fireballHaloGeo} material={fireballHaloMat} renderOrder={24} />
        </group>
      ))}
      {ribbons.map((r, idx) => (
        <mesh
          key={idx}
          ref={(el) => {
            ribbonMeshRefs.current[idx] = el;
          }}
          geometry={r.geometry}
          material={r.material}
          visible={false}
          frustumCulled={false}
          renderOrder={22}
        />
      ))}
      <mesh
        ref={vortexMeshRef}
        geometry={vortexGeo}
        material={vortexMat}
        rotation={[-Math.PI / 2.45, 0, 0]}
        visible={false}
        frustumCulled={false}
        renderOrder={21}
      />
      <mesh
        ref={wavefrontMeshRef}
        geometry={wavefrontGeo}
        material={wavefrontMat}
        rotation={[-Math.PI / 2, 0, 0]}
        visible={false}
        frustumCulled={false}
        renderOrder={20}
      />
      <mesh
        ref={scorchMeshRef}
        geometry={scorchGeo}
        material={scorchMat}
        rotation={[-Math.PI / 2, 0, 0]}
        visible={false}
        frustumCulled={false}
        renderOrder={18}
      />
      <pointLight ref={fireLightRef} color="#ff6a1a" intensity={0} distance={7.5} decay={2} />
    </group>
  );
};

// ============================================================================
// STAGE 04: LAZY-MOUNTED PER-CARD BURN & CHAR GLSL SHELL
// ============================================================================

export interface CardBurnShell3DProps {
  instanceId: string;
  burnStacks: number;
}

export const CardBurnShell3D: React.FC<CardBurnShell3DProps> = ({ instanceId, burnStacks }) => {
  const burning = burnStacks > 0;
  const [mounted, setMounted] = useState(burning);

  useEffect(() => {
    if (burning) setMounted(true);
  }, [burning]);

  if (!mounted) return null;

  return (
    <CardBurnShellInner
      instanceId={instanceId}
      burnStacks={burnStacks}
      onExtinguishComplete={() => setMounted(false)}
    />
  );
};

interface CardBurnShellInnerProps {
  instanceId: string;
  burnStacks: number;
  onExtinguishComplete: () => void;
}

const CardBurnShellInner: React.FC<CardBurnShellInnerProps> = ({
  instanceId,
  burnStacks,
  onExtinguishComplete,
}) => {
  const { invalidate } = useThree();
  const textures = useMemo(() => acquireBurnTextures(() => invalidate()), [invalidate]);

  useEffect(() => {
    return () => {
      releaseBurnTextures();
    };
  }, []);

  const growthRef = useRef(0);
  const extinguishRef = useRef(0);
  const stackSmoothRef = useRef(0.45);
  const timeRef = useRef(0);
  const finishedRef = useRef(false);

  const { geometry, material } = useMemo(() => {
    const geo = new THREE.PlaneGeometry(CARD_WIDTH * 1.03, CARD_DEPTH * 1.03);
    const seedVecs = Array.from({ length: MAX_BURN_CONTACT_SEEDS }, () => new THREE.Vector2(0.5, 0.5));
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uCharMap: { value: textures.charCracksMap },
        uCharNormal: { value: textures.charCracksNormal },
        uTime: { value: 0 },
        uBurnGrowth: { value: 0 },
        uStackIntensity: { value: 0.45 },
        uFlare: { value: 0 },
        uCombustion: { value: 0 },
        uExtinguish: { value: 0 },
        uIntensity: { value: 1.0 },
        uSeeds: { value: seedVecs },
        uSeedCount: { value: 0 },
      },
      vertexShader: CARD_BURN_SHELL_VERTEX,
      fragmentShader: CARD_BURN_SHELL_FRAGMENT,
      transparent: true,
      depthWrite: false,
    });
    return { geometry: geo, material: mat };
  }, [textures]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const nowMs = performance.now();
    timeRef.current += dt;

    const burning = burnStacks > 0;
    const targetStackIntensity =
      burnStacks >= 3 ? 1.0 : burnStacks === 2 ? 0.72 : 0.44;
    stackSmoothRef.current += (targetStackIntensity - stackSmoothRef.current) * Math.min(1, dt * 6);

    if (burning) {
      finishedRef.current = false;
      extinguishRef.current = Math.max(0, extinguishRef.current - dt * 4.0);
      growthRef.current = Math.min(1, growthRef.current + dt / 0.52);
    } else {
      extinguishRef.current = Math.min(1, extinguishRef.current + dt / 0.42);
      if (extinguishRef.current >= 1 && !finishedRef.current) {
        finishedRef.current = true;
        onExtinguishComplete();
      }
    }

    // Read Stage 03 -> Stage 04 ignition contact seeds, DoT flare, and Combustion disintegration
    const contacts = getCardBurnContacts(instanceId);
    let flare = 0;
    let combustion = 0;
    if (contacts) {
      const seedUniform = material.uniforms.uSeeds.value as THREE.Vector2[];
      for (let i = 0; i < contacts.seedCount && i < MAX_BURN_CONTACT_SEEDS; i += 1) {
        seedUniform[i].copy(contacts.seeds[i]);
      }
      material.uniforms.uSeedCount.value = contacts.seedCount;

      const flareAge = (nowMs - contacts.flareMs) / 1000;
      if (flareAge >= 0 && flareAge < 0.48) {
        flare = Math.sin((flareAge / 0.48) * Math.PI);
      }

      const combAge = (nowMs - contacts.combustionMs) / 1000;
      if (combAge >= 0 && combAge < 0.62) {
        combustion = Math.sin((combAge / 0.62) * Math.PI);
      }
    }

    material.uniforms.uTime.value = timeRef.current;
    material.uniforms.uBurnGrowth.value = growthRef.current;
    material.uniforms.uStackIntensity.value = stackSmoothRef.current;
    material.uniforms.uFlare.value = flare;
    material.uniforms.uCombustion.value = combustion;
    material.uniforms.uExtinguish.value = extinguishRef.current;
    material.uniforms.uIntensity.value = vfxClock.isReduceFlashes() ? 0.62 : 1.0;

    invalidate();
  });

  return (
    <mesh
      geometry={geometry}
      material={material}
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, CARD_THICKNESS / 2 + 0.008, 0]}
      renderOrder={16}
    />
  );
};
