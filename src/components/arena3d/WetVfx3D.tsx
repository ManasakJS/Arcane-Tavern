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
  computeSlotWaveTriggerTime,
  resolveBlizzardZoneLayout,
  WIND_RIBBON_VERTEX,
  type BlizzardZoneLayout,
} from './freezeVfxShaders';
import {
  acquireWetTextures,
  CARD_WET_SHELL_FRAGMENT,
  CARD_WET_SHELL_VERTEX,
  clearCardWetRipples,
  computeParabolicArcVelocity,
  DELUGE_BOARD_WET_FRAGMENT,
  DELUGE_CLOUD_FRAGMENT,
  DELUGE_TIDAL_WAVE_FRAGMENT,
  DELUGE_TIDAL_WAVE_VERTEX,
  getCardWetRipples,
  MAX_WET_RIPPLE_SEEDS,
  recordCardWetRipple,
  releaseWetTextures,
  resolveWetEmitterOrigin,
  resolveWetParticleBudget,
  testCardSurfaceCollision,
  WET_GRAVITY,
  WET_POINTS_FRAGMENT,
  WET_POINTS_VERTEX,
} from './wetVfxShaders';

export interface WetVfx3DProps {
  fxQuality: ArenaFxQuality;
  gameState: GameState | null;
}

const MAX_3D_DROPLETS = 72;
const MAX_WET_POINTS = 160;
const MAX_SPLASH_EMITTERS = 6;

interface Droplet3D {
  active: boolean;
  age: number;
  life: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  scale: number;
  targetId: string;
  targetX: number;
  targetZ: number;
  targetTopY: number;
  targetRotY: number;
}

interface WetPointParticle {
  active: boolean;
  isSplash: boolean;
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
}

interface SplashEmitter {
  active: boolean;
  age: number;
  duration: number;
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

interface WetCardSlot {
  instanceId: string;
  x: number;
  z: number;
  topY: number;
  rotY: number;
}

interface DelugeTargetNode {
  instanceId: string;
  x: number;
  z: number;
  topY: number;
  triggerT: number;
  triggered: boolean;
}

interface DelugeSweepState {
  active: boolean;
  age: number;
  waveDuration: number;
  totalDuration: number;
  rainAcc: number;
  layout: BlizzardZoneLayout;
  targets: DelugeTargetNode[];
}

const TMP_DUMMY = new THREE.Object3D();
const TMP_VEL = { x: 0, y: 0, z: 0 };
const TMP_UP = new THREE.Vector3(0, 1, 0);
const TMP_DIR = new THREE.Vector3();
const TMP_QUAT = new THREE.Quaternion();

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  );
}

function findWetCardSlot(
  gameState: GameState | null,
  instanceId: string | undefined,
): WetCardSlot | null {
  if (!gameState || !instanceId) return null;
  const sides: PlayerId[] = ['player', 'ai'];
  for (const side of sides) {
    const board = gameState.players[side].board;
    for (let slot = 0; slot < board.length; slot += 1) {
      const m = board[slot];
      if (m && m.instanceId === instanceId) {
        const [wx, , wz] = getCreatureSlotWorldPos(side, slot);
        return {
          instanceId: m.instanceId,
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

function createTeardropGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -0.095),
    new THREE.Vector2(0.052, -0.075),
    new THREE.Vector2(0.068, -0.025),
    new THREE.Vector2(0.050, 0.045),
    new THREE.Vector2(0.020, 0.105),
    new THREE.Vector2(0.0, 0.145),
  ];
  return new THREE.LatheGeometry(pts, 10);
}

/**
 * 4-Stage Three.js Wet VFX Pipeline (Stages 01–03 + Idle Edge Drips).
 *
 * - Stage 01: Splash Emitter (`InstancedMesh` 3D glossy teardrop droplets + `THREE.Points` `water-atlas.png`)
 * - Stage 02: Parabolic Gravity (`g = -9.8 m/s^2`) & Fluid Arc Trajectory with air damping
 * - Stage 03: Exact 3D Card OBB Surface Collision -> crown splash + live concentric ripple UV seeds
 *             for Stage 04 (`CardWetShell3D` on `BoardCreatureMesh3D`)
 */
export const WetVfx3D: React.FC<WetVfx3DProps> = ({ fxQuality, gameState }) => {
  const { camera, gl, invalidate } = useThree();
  const highFx = fxQuality === 'high';
  const reducedMotion = useMemo(() => prefersReducedMotion(), []);

  const gameStateRef = useRef<GameState | null>(gameState);
  gameStateRef.current = gameState;
  const clockSecRef = useRef(0);
  const simActiveRef = useRef(false);
  const hadDropsRef = useRef(false);

  const dropletsRef = useRef<Droplet3D[]>(
    Array.from({ length: MAX_3D_DROPLETS }, () => ({
      active: false,
      age: 0,
      life: 0.6,
      x: 0,
      y: -30,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      scale: 1,
      targetId: '',
      targetX: 0,
      targetZ: 0,
      targetTopY: ARENA_SURFACE_Y + CARD_THICKNESS,
      targetRotY: 0,
    })),
  );
  const nextDropletRef = useRef(0);
  const dropletInstRef = useRef<THREE.InstancedMesh | null>(null);

  const pointsRef = useRef<WetPointParticle[]>(
    Array.from({ length: MAX_WET_POINTS }, () => ({
      active: false,
      isSplash: false,
      age: 0,
      life: 0.4,
      x: 0,
      y: -30,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      size: 0.3,
      tile: 0,
      rot: 0,
      vRot: 0,
    })),
  );
  const nextPointRef = useRef(0);

  const emittersRef = useRef<SplashEmitter[]>(
    Array.from({ length: MAX_SPLASH_EMITTERS }, () => ({
      active: false,
      age: 0,
      duration: 0.28,
      spawnAcc: 0,
      originX: 0,
      originY: ARENA_SURFACE_Y + 1.3,
      originZ: 0,
      targetId: '',
      targetX: 0,
      targetZ: 0,
      targetTopY: ARENA_SURFACE_Y + CARD_THICKNESS,
      targetRotY: 0,
    })),
  );
  const nextEmitterRef = useRef(0);

  // Full-Board Wet AoE (Deluge) state & mesh refs
  const delugeRef = useRef<DelugeSweepState>({
    active: false,
    age: 0,
    waveDuration: 0.72,
    totalDuration: 1.55,
    rainAcc: 0,
    layout: resolveBlizzardZoneLayout('ai'),
    targets: [],
  });
  const cloudMeshRef = useRef<THREE.Mesh | null>(null);
  const tidalWaveMeshRef = useRef<THREE.Mesh | null>(null);
  const boardWetMeshRef = useRef<THREE.Mesh | null>(null);

  const resources = useMemo(() => {
    const textures = acquireWetTextures(() => invalidate());

    const dropGeo = createTeardropGeometry();
    const dropMat = new THREE.MeshStandardMaterial({
      color: '#67e8f9',
      emissive: '#0ea5e9',
      emissiveIntensity: 0.55,
      roughness: 0.08,
      metalness: 0.12,
      transparent: true,
      opacity: 0.9,
      toneMapped: false,
    });

    const positions = new Float32Array(MAX_WET_POINTS * 3);
    const sizes = new Float32Array(MAX_WET_POINTS);
    const alphas = new Float32Array(MAX_WET_POINTS);
    const tiles = new Float32Array(MAX_WET_POINTS);
    const rots = new Float32Array(MAX_WET_POINTS);
    const splashes = new Float32Array(MAX_WET_POINTS);
    for (let i = 0; i < MAX_WET_POINTS; i += 1) {
      positions[i * 3 + 1] = -30;
    }

    const pointsGeo = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(positions, 3);
    const sizeAttr = new THREE.BufferAttribute(sizes, 1);
    const alphaAttr = new THREE.BufferAttribute(alphas, 1);
    const tileAttr = new THREE.BufferAttribute(tiles, 1);
    const rotAttr = new THREE.BufferAttribute(rots, 1);
    const splashAttr = new THREE.BufferAttribute(splashes, 1);

    posAttr.setUsage(THREE.DynamicDrawUsage);
    sizeAttr.setUsage(THREE.DynamicDrawUsage);
    alphaAttr.setUsage(THREE.DynamicDrawUsage);
    tileAttr.setUsage(THREE.DynamicDrawUsage);
    rotAttr.setUsage(THREE.DynamicDrawUsage);
    splashAttr.setUsage(THREE.DynamicDrawUsage);

    pointsGeo.setAttribute('position', posAttr);
    pointsGeo.setAttribute('aSize', sizeAttr);
    pointsGeo.setAttribute('aAlpha', alphaAttr);
    pointsGeo.setAttribute('aTile', tileAttr);
    pointsGeo.setAttribute('aRot', rotAttr);
    pointsGeo.setAttribute('aSplash', splashAttr);

    const pointsMat = new THREE.ShaderMaterial({
      vertexShader: WET_POINTS_VERTEX,
      fragmentShader: WET_POINTS_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      uniforms: {
        uAtlas: { value: textures.waterAtlas },
        uPixelRatio: {
          value: Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2),
        },
        uIntensity: { value: 1.0 },
      },
    });

    // Full-Board Wet AoE (Deluge) geometries & materials
    const cloudGeo = new THREE.PlaneGeometry(5.8, 3.6);
    const cloudMat = new THREE.ShaderMaterial({
      vertexShader: WIND_RIBBON_VERTEX,
      fragmentShader: DELUGE_CLOUD_FRAGMENT,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
      uniforms: {
        uProgress: { value: 1 },
        uTime: { value: 0 },
        uIntensity: { value: 1 },
      },
    });

    // 3D subdivided crest plane (length along X = board depth, arch along Y = wave width)
    const tidalWaveGeo = new THREE.PlaneGeometry(1, 1.5, 24, 14);
    tidalWaveGeo.rotateX(-Math.PI / 2);
    const tidalWaveMat = new THREE.ShaderMaterial({
      vertexShader: DELUGE_TIDAL_WAVE_VERTEX,
      fragmentShader: DELUGE_TIDAL_WAVE_FRAGMENT,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
      uniforms: {
        uTime: { value: 0 },
        uProgress: { value: 1 },
        uIntensity: { value: 1 },
      },
    });

    const boardWetGeo = new THREE.PlaneGeometry(1, 1);
    const boardWetMat = new THREE.ShaderMaterial({
      vertexShader: WIND_RIBBON_VERTEX,
      fragmentShader: DELUGE_BOARD_WET_FRAGMENT,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      uniforms: {
        uBeadsMap: { value: textures.wetBeadsMap },
        uBeadsNormalMap: { value: textures.wetBeadsNormal },
        uWaveProgress: { value: 0 },
        uFade: { value: 0 },
        uTime: { value: 0 },
        uIntensity: { value: 1 },
        uTileScale: { value: new THREE.Vector2(3.6, 1.4) },
      },
    });

    return {
      dropGeo,
      dropMat,
      pointsGeo,
      pointsMat,
      posAttr,
      sizeAttr,
      alphaAttr,
      tileAttr,
      rotAttr,
      splashAttr,
      cloudGeo,
      cloudMat,
      tidalWaveGeo,
      tidalWaveMat,
      boardWetGeo,
      boardWetMat,
    };
  }, [invalidate]);

  useEffect(() => {
    return () => {
      resources.dropGeo.dispose();
      resources.dropMat.dispose();
      resources.pointsGeo.dispose();
      resources.pointsMat.dispose();
      resources.cloudGeo.dispose();
      resources.cloudMat.dispose();
      resources.tidalWaveGeo.dispose();
      resources.tidalWaveMat.dispose();
      resources.boardWetGeo.dispose();
      resources.boardWetMat.dispose();
      releaseWetTextures();
    };
  }, [resources]);

  useEffect(() => {
    if (fxQuality === 'low' || reducedMotion) return;

    const spawnWetSplash = (atPt: Point, sourcePt?: Point, targetId?: string) => {
      if (vfxClock.getPreset() === 'minimal') return;
      const rect = gl.domElement.getBoundingClientRect();
      const cardSlot = findWetCardSlot(gameStateRef.current, targetId);
      const projected = screenToArenaGround(atPt, camera, rect);
      if (!cardSlot && !projected) return;

      const target3D = cardSlot ? { x: cardSlot.x, z: cardSlot.z } : projected!;
      const source3D = sourcePt ? screenToArenaGround(sourcePt, camera, rect) : null;
      const origin = resolveWetEmitterOrigin(source3D, target3D);

      const idx = nextEmitterRef.current;
      nextEmitterRef.current = (idx + 1) % MAX_SPLASH_EMITTERS;
      const em = emittersRef.current[idx];
      em.active = true;
      em.age = 0;
      em.duration = 0.28;
      em.spawnAcc = 0.05;
      em.originX = origin.x;
      em.originY = origin.y;
      em.originZ = origin.z;
      em.targetId = targetId ?? '';
      em.targetX = target3D.x;
      em.targetZ = target3D.z;
      em.targetTopY = cardSlot ? cardSlot.topY : ARENA_SURFACE_Y + CARD_THICKNESS;
      em.targetRotY = cardSlot ? cardSlot.rotY : 0;

      // Immediate central splash ripple so the card reacts on frame 1 while arcing droplets arrive
      if (targetId) {
        recordCardWetRipple(targetId, 0.5, 0.5, clockSecRef.current);
      }
    };

    const spawnDeluge = (side: PlayerId | 'BOTH', targetIds?: string[]) => {
      if (vfxClock.getPreset() === 'minimal') return;
      const layout = resolveBlizzardZoneLayout(side);
      const dl = delugeRef.current;
      dl.active = true;
      dl.age = 0;
      dl.waveDuration = 0.72;
      dl.totalDuration = 1.55;
      dl.rainAcc = 0.05;
      dl.layout = layout;
      dl.targets = [];

      const gs = gameStateRef.current;
      if (gs) {
        const idSet = targetIds && targetIds.length > 0 ? new Set(targetIds) : null;
        const sides: PlayerId[] = side === 'BOTH' ? ['ai', 'player'] : [side];
        for (const s of sides) {
          const board = gs.players[s].board;
          for (let slot = 0; slot < board.length; slot += 1) {
            const m = board[slot];
            if (!m) continue;
            if (idSet && !idSet.has(m.instanceId)) continue;
            const [wx, , wz] = getCreatureSlotWorldPos(s, slot);
            const triggerT = computeSlotWaveTriggerTime(wx, wz, layout);
            dl.targets.push({
              instanceId: m.instanceId,
              x: wx,
              z: wz,
              topY: ARENA_SURFACE_Y + CARD_THICKNESS,
              triggerT,
              triggered: false,
            });
          }
        }
      }

      resources.boardWetMat.uniforms.uTileScale.value.set(
        side === 'BOTH' ? 3.8 : 3.6,
        side === 'BOTH' ? 2.5 : 1.4,
      );
    };

    const clearAll = () => {
      emittersRef.current.forEach((e) => { e.active = false; });
      dropletsRef.current.forEach((d) => { d.active = false; });
      pointsRef.current.forEach((p) => { p.active = false; });
      delugeRef.current.active = false;
      clearCardWetRipples();
      simActiveRef.current = true;
    };

    return vfxBus.subscribe((cmd: VfxCommand) => {
      if (cmd.type === 'CLEAR_ALL') {
        clearAll();
      } else if (cmd.type === 'STATUS_PROC' && cmd.status === 'wet') {
        simActiveRef.current = true;
        spawnWetSplash(cmd.at, cmd.sourceAt, cmd.targetId);
      } else if (cmd.type === 'DELUGE_WET') {
        simActiveRef.current = true;
        spawnDeluge(cmd.side, cmd.targetIds);
      }
    });
  }, [camera, fxQuality, gl, reducedMotion, resources]);

  const budgetRef = useRef(0);
  const spawnPointSplashRef = useRef(
    (
      x: number,
      y: number,
      z: number,
      isCrown: boolean,
      vx: number,
      vy: number,
      vz: number,
      tile: number,
      size: number,
      life: number,
    ) => {
      const budget = budgetRef.current;
      if (budget <= 0) return;
      const pIdx = nextPointRef.current;
      nextPointRef.current = (pIdx + 1) % budget;
      const pt = pointsRef.current[pIdx];
      pt.active = true;
      pt.isSplash = isCrown;
      pt.age = 0;
      pt.life = life;
      pt.x = x;
      pt.y = y;
      pt.z = z;
      pt.vx = vx;
      pt.vy = vy;
      pt.vz = vz;
      pt.tile = tile;
      pt.size = size;
      pt.rot = Math.random() * Math.PI * 2;
      pt.vRot = (Math.random() - 0.5) * 4.5;
    },
  );

  useFrame((state, delta) => {
    const timeSec = state.clock.elapsedTime;
    clockSecRef.current = timeSec;
    if (!simActiveRef.current) {
      return;
    }
    const nowMs = performance.now();
    const dt = Math.min(delta, 0.05) * vfxClock.getTimeScale(nowMs);

    const preset = vfxClock.getPreset();
    const budget = resolveWetParticleBudget(preset, highFx);
    budgetRef.current = budget;
    const droplets = dropletsRef.current;
    const points = pointsRef.current;
    const spawnPointSplash = spawnPointSplashRef.current;
    let anyEmitterActive = false;

    // 1. Step Stage 01-02 Splash Emitters (parabolic 3D droplets + streaking mist sprites)
    if (budget > 0) {
      const emitters = emittersRef.current;
      const spawnInterval = highFx ? 0.028 : 0.045;
      for (let e = 0; e < MAX_SPLASH_EMITTERS; e += 1) {
        const em = emitters[e];
        if (!em.active) continue;
        anyEmitterActive = true;
        em.age += dt;
        if (em.age >= em.duration) {
          em.active = false;
          continue;
        }
        em.spawnAcc += dt;
        while (em.spawnAcc >= spawnInterval) {
          em.spawnAcc -= spawnInterval;
          const dropBatch = preset === 'cinematic' ? 3 : 2;
          for (let k = 0; k < dropBatch; k += 1) {
            const dIdx = nextDropletRef.current;
            nextDropletRef.current = (dIdx + 1) % MAX_3D_DROPLETS;
            const d = droplets[dIdx];
            const ox = em.originX + (Math.random() - 0.5) * 0.45;
            const oy = em.originY + (Math.random() - 0.5) * 0.25;
            const oz = em.originZ + (Math.random() - 0.5) * 0.45;
            const aimX = em.targetX + (Math.random() - 0.5) * CARD_WIDTH * 1.08;
            const aimZ = em.targetZ + (Math.random() - 0.5) * CARD_DEPTH * 1.08;
            const flightT = 0.24 + Math.random() * 0.16;

            computeParabolicArcVelocity(
              { x: ox, y: oy, z: oz },
              { x: aimX, y: em.targetTopY + 0.02, z: aimZ },
              flightT,
              WET_GRAVITY,
              TMP_VEL,
            );

            d.active = true;
            d.age = 0;
            d.life = flightT + 0.22;
            d.x = ox;
            d.y = oy;
            d.z = oz;
            d.vx = TMP_VEL.x;
            d.vy = TMP_VEL.y;
            d.vz = TMP_VEL.z;
            d.scale = 0.65 + Math.random() * 0.65;
            d.targetId = em.targetId;
            d.targetX = em.targetX;
            d.targetZ = em.targetZ;
            d.targetTopY = em.targetTopY;
            d.targetRotY = em.targetRotY;

            // Companion streaking mist sprite along the fluid arc (tiles 2/3)
            spawnPointSplash(
              ox,
              oy,
              oz,
              false,
              TMP_VEL.x * 0.92 + (Math.random() - 0.5) * 0.8,
              TMP_VEL.y * 0.92,
              TMP_VEL.z * 0.92 + (Math.random() - 0.5) * 0.8,
              Math.random() < 0.55 ? 2 : 3,
              0.24 + Math.random() * 0.24,
              flightT + 0.1,
            );
          }
        }
      }

      // 1b. Full-Board Wet AoE (Deluge): Storm Cloud + 3D Tidal Wave Front + Angled Downpour + Sequential Card Ripples
      const dl = delugeRef.current;
      const cloudMesh = cloudMeshRef.current;
      const tidalMesh = tidalWaveMeshRef.current;
      const boardWetMesh = boardWetMeshRef.current;
      const dlIntensity = vfxClock.isReduceFlashes() ? 0.72 : 1.0;

      if (dl.active) {
        dl.age += dt;
        if (dl.age >= dl.totalDuration) {
          dl.active = false;
          if (cloudMesh) cloudMesh.visible = false;
          if (tidalMesh) tidalMesh.visible = false;
          if (boardWetMesh) boardWetMesh.visible = false;
        } else {
          const waveP = Math.min(1, dl.age / dl.waveDuration);
          const fadeOut = 1 - THREE.MathUtils.smoothstep(dl.age, dl.waveDuration + 0.34, dl.totalDuration);

          // Stage 01: Swirling Storm / Rain Cloud rolling over the upper-left entry
          const cloudP = Math.min(1, dl.age / 0.78);
          if (cloudMesh) {
            cloudMesh.visible = cloudP < 1;
            if (cloudMesh.visible) {
              const cloudX = dl.layout.centerX - dl.layout.width * 0.36 + cloudP * 2.2;
              cloudMesh.position.set(cloudX, ARENA_SURFACE_Y + 1.85, dl.layout.centerZ - 0.4);
              cloudMesh.rotation.set(-Math.PI * 0.44, 0, 0);
              resources.cloudMat.uniforms.uProgress.value = cloudP;
              resources.cloudMat.uniforms.uTime.value = timeSec;
              resources.cloudMat.uniforms.uIntensity.value = dlIntensity;
            }
          }

          // Stage 02: 3D Curling Tidal Wave Crest sweeping left -> right across the entire zone
          const crestX =
            dl.layout.centerX -
            dl.layout.width * 0.52 +
            (1 - Math.pow(1 - waveP, 1.45)) * dl.layout.width * 1.08;
          if (tidalMesh) {
            tidalMesh.visible = waveP < 0.96;
            if (tidalMesh.visible) {
              tidalMesh.position.set(crestX, ARENA_SURFACE_Y + 0.04, dl.layout.centerZ);
              // Rotate 90deg around Y so the wave crest runs along Z (depth) and sweeps along +X
              tidalMesh.rotation.set(0, Math.PI / 2, 0);
              tidalMesh.scale.set(dl.layout.depth * 1.04, 1, 1.15);
              resources.tidalWaveMat.uniforms.uTime.value = timeSec;
              resources.tidalWaveMat.uniforms.uProgress.value = waveP;
              resources.tidalWaveMat.uniforms.uIntensity.value = dlIntensity;
            }
          }

          // Stage 03-04: Global Board Wetness Overlay (darkening + specular pooling + leading foam)
          if (boardWetMesh) {
            boardWetMesh.visible = true;
            boardWetMesh.position.set(dl.layout.centerX, ARENA_SURFACE_Y + 0.032, dl.layout.centerZ);
            boardWetMesh.scale.set(dl.layout.width, dl.layout.depth, 1);
            resources.boardWetMat.uniforms.uWaveProgress.value = waveP;
            resources.boardWetMat.uniforms.uFade.value = fadeOut;
            resources.boardWetMat.uniforms.uTime.value = timeSec;
            resources.boardWetMat.uniforms.uIntensity.value = dlIntensity;
          }

          // Stage 01-02: Angled Downpour Rain + Crest Seafoam Spray
          if (waveP < 0.92) {
            dl.rainAcc += dt;
            const rainInterval = highFx ? 0.022 : 0.038;
            while (dl.rainAcc >= rainInterval) {
              dl.rainAcc -= rainInterval;
              const rainBatch = preset === 'cinematic' ? 3 : 2;
              for (let k = 0; k < rainBatch; k += 1) {
                const dIdx = nextDropletRef.current;
                nextDropletRef.current = (dIdx + 1) % MAX_3D_DROPLETS;
                const d = droplets[dIdx];
                d.active = true;
                d.age = 0;
                d.life = 0.42;
                d.x = crestX + (Math.random() - 0.5) * 3.2;
                d.y = ARENA_SURFACE_Y + 1.55 + Math.random() * 0.65;
                d.z = dl.layout.centerZ + (Math.random() - 0.5) * dl.layout.depth * 0.98;
                d.vx = 3.2 + Math.random() * 1.8;
                d.vy = -5.6 - Math.random() * 2.2;
                d.vz = 0.8 + (Math.random() - 0.5) * 1.0;
                d.scale = 0.55 + Math.random() * 0.45;
                d.targetId = '';
                d.targetTopY = ARENA_SURFACE_Y + CARD_THICKNESS;
              }
              // Foam spray flying off the breaking wave crest
              spawnPointSplash(
                crestX + (Math.random() - 0.5) * 0.4,
                ARENA_SURFACE_Y + 0.45 + Math.random() * 0.45,
                dl.layout.centerZ + (Math.random() - 0.5) * dl.layout.depth * 0.9,
                false,
                4.2 + Math.random() * 2.4,
                1.4 + Math.random() * 1.4,
                (Math.random() - 0.5) * 1.4,
                Math.random() < 0.5 ? 3 : 2,
                0.34 + Math.random() * 0.28,
                0.36,
              );
            }
          }

          // Stage 03: Sequential Grid Slot Intersection (triggers crown splash + live CardWetShell3D ripples!)
          for (let ti = 0; ti < dl.targets.length; ti += 1) {
            const node = dl.targets[ti];
            if (node.triggered || waveP < node.triggerT) continue;
            node.triggered = true;

            // Feed 3 distributed concentric ripples into this card's Stage 04 Wetness Shader
            recordCardWetRipple(node.instanceId, 0.28, 0.36, timeSec);
            recordCardWetRipple(node.instanceId, 0.72, 0.54, timeSec + 0.05);
            recordCardWetRipple(node.instanceId, 0.46, 0.74, timeSec + 0.10);

            // Bold liquid crown splash + 3 rebounding mist droplets on the intersected card
            spawnPointSplash(
              node.x,
              node.topY + 0.06,
              node.z,
              true,
              0.4,
              0.5,
              0,
              1,
              0.68 + Math.random() * 0.22,
              0.34,
            );
            for (let s = 0; s < 3; s += 1) {
              const ang = (s / 3) * Math.PI * 2 + Math.random() * 0.6;
              const spd = 1.2 + Math.random() * 1.4;
              spawnPointSplash(
                node.x + (Math.random() - 0.5) * 0.3,
                node.topY + 0.06,
                node.z + (Math.random() - 0.5) * 0.3,
                false,
                Math.cos(ang) * spd + 0.8,
                1.6 + Math.random() * 1.2,
                Math.sin(ang) * spd,
                s === 0 ? 0 : 3,
                0.28 + Math.random() * 0.2,
                0.34,
              );
            }
          }
        }
      } else {
        if (cloudMesh) cloudMesh.visible = false;
        if (tidalMesh) tidalMesh.visible = false;
        if (boardWetMesh) boardWetMesh.visible = false;
      }
    }

    // 2. Step Stage 02-03 3D Glossy Droplets (`InstancedMesh`) + Surface Collision & Ripple Trigger
    const dropInst = dropletInstRef.current;
    let anyDrop = false;
    if (dropInst) {
      for (let i = 0; i < MAX_3D_DROPLETS; i += 1) {
        const d = droplets[i];
        if (!d.active) {
          if (hadDropsRef.current) {
            TMP_DUMMY.position.set(0, -30, 0);
            TMP_DUMMY.scale.setScalar(0.0001);
            TMP_DUMMY.updateMatrix();
            dropInst.setMatrixAt(i, TMP_DUMMY.matrix);
          }
          continue;
        }
        d.age += dt;
        if (d.age >= d.life) {
          d.active = false;
          TMP_DUMMY.position.set(0, -30, 0);
          TMP_DUMMY.scale.setScalar(0.0001);
          TMP_DUMMY.updateMatrix();
          dropInst.setMatrixAt(i, TMP_DUMMY.matrix);
          continue;
        }

        anyDrop = true;
        // Downward gravity (g = -9.8 m/s^2) + subtle air resistance damping
        const airDamp = Math.pow(0.985, dt * 60);
        d.vx *= airDamp;
        d.vz *= airDamp;
        d.vy -= WET_GRAVITY * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.z += d.vz * dt;

        // Stage 03: Test 3D Card Mesh Surface Collision
        if (d.vy < 0) {
          const hit = testCardSurfaceCollision(
            d.x,
            d.y,
            d.z,
            d.targetX,
            d.targetZ,
            d.targetTopY,
            d.targetRotY,
            CARD_WIDTH * 1.06,
            CARD_DEPTH * 1.06,
          );
          if (hit.hit) {
            d.active = false;
            TMP_DUMMY.position.set(0, -30, 0);
            TMP_DUMMY.scale.setScalar(0.0001);
            TMP_DUMMY.updateMatrix();
            dropInst.setMatrixAt(i, TMP_DUMMY.matrix);

            // Feed exact impact UV + timestamp into Stage 04 Concentric Ripple Shader
            if (d.targetId) {
              recordCardWetRipple(d.targetId, hit.u, hit.v, timeSec);
            }
            // Crown splash sprite at impact point + 2 rebounding water mist beads
            spawnPointSplash(
              d.x,
              d.targetTopY + 0.04,
              d.z,
              true,
              0,
              0.42,
              0,
              1, // tile 1 = liquid crown splash burst
              0.46 + Math.random() * 0.26,
              0.28,
            );
            for (let s = 0; s < 2; s += 1) {
              const ang = Math.random() * Math.PI * 2;
              const spd = 0.8 + Math.random() * 1.2;
              spawnPointSplash(
                d.x,
                d.targetTopY + 0.04,
                d.z,
                false,
                Math.cos(ang) * spd,
                1.3 + Math.random() * 1.1,
                Math.sin(ang) * spd,
                s === 0 ? 0 : 3,
                0.20 + Math.random() * 0.16,
                0.30,
              );
            }
            continue;
          }
        }

        // Floor splash for drips or missed droplets
        if (d.y <= ARENA_SURFACE_Y + 0.03) {
          d.active = false;
          TMP_DUMMY.position.set(0, -30, 0);
          TMP_DUMMY.scale.setScalar(0.0001);
          TMP_DUMMY.updateMatrix();
          dropInst.setMatrixAt(i, TMP_DUMMY.matrix);
          spawnPointSplash(d.x, ARENA_SURFACE_Y + 0.04, d.z, true, 0, 0.25, 0, 1, 0.28, 0.22);
          continue;
        }

        // Orient glossy teardrop along flight velocity & stretch slightly with speed
        TMP_DIR.set(d.vx, d.vy, d.vz);
        const speed = TMP_DIR.length();
        if (speed > 0.01) {
          TMP_DIR.divideScalar(speed);
          // Point tail opposite velocity so round belly leads downward
          TMP_QUAT.setFromUnitVectors(TMP_UP, TMP_DIR.negate());
        } else {
          TMP_QUAT.identity();
        }
        const stretch = 1 + Math.min(0.85, speed * 0.11);
        TMP_DUMMY.position.set(d.x, d.y, d.z);
        TMP_DUMMY.quaternion.copy(TMP_QUAT);
        TMP_DUMMY.scale.set(d.scale, d.scale * stretch, d.scale);
        TMP_DUMMY.updateMatrix();
        dropInst.setMatrixAt(i, TMP_DUMMY.matrix);
      }
      dropInst.visible = anyDrop;
      if (anyDrop || hadDropsRef.current) {
        dropInst.instanceMatrix.needsUpdate = true;
      }
      hadDropsRef.current = anyDrop;
    }

    // 3. Step `THREE.Points` Splash Crowns & Aquatic Mist
    const posArr = resources.posAttr.array as Float32Array;
    const sizeArr = resources.sizeAttr.array as Float32Array;
    const alphaArr = resources.alphaAttr.array as Float32Array;
    const tileArr = resources.tileAttr.array as Float32Array;
    const rotArr = resources.rotAttr.array as Float32Array;
    const splashArr = resources.splashAttr.array as Float32Array;

    let anyPointChanged = false;
    for (let i = 0; i < MAX_WET_POINTS; i += 1) {
      const pt = points[i];
      if (!pt.active) {
        if (alphaArr[i] !== 0) {
          alphaArr[i] = 0;
          posArr[i * 3 + 1] = -30;
          anyPointChanged = true;
        }
        continue;
      }

      pt.age += dt;
      if (pt.age >= pt.life) {
        pt.active = false;
        alphaArr[i] = 0;
        posArr[i * 3 + 1] = -30;
        anyPointChanged = true;
        continue;
      }

      anyPointChanged = true;
      const t = pt.age / pt.life;
      if (!pt.isSplash) {
        pt.vy -= WET_GRAVITY * 0.72 * dt;
      } else {
        pt.vy *= Math.pow(0.85, dt * 60);
      }
      pt.x += pt.vx * dt;
      pt.y = Math.max(ARENA_SURFACE_Y + 0.03, pt.y + pt.vy * dt);
      pt.z += pt.vz * dt;
      pt.rot += pt.vRot * dt;

      const fadeIn = Math.min(1, t * 7.0);
      const fadeOut = 1 - Math.pow(t, 1.7);
      posArr[i * 3] = pt.x;
      posArr[i * 3 + 1] = pt.y;
      posArr[i * 3 + 2] = pt.z;
      sizeArr[i] = pt.isSplash ? pt.size * (0.75 + t * 0.65) : pt.size;
      alphaArr[i] = fadeIn * fadeOut * (pt.isSplash ? 0.94 : 0.82);
      tileArr[i] = pt.tile;
      rotArr[i] = pt.rot;
      splashArr[i] = pt.isSplash ? 1.0 : 0.0;
    }

    if (anyPointChanged) {
      resources.posAttr.needsUpdate = true;
      resources.sizeAttr.needsUpdate = true;
      resources.alphaAttr.needsUpdate = true;
      resources.tileAttr.needsUpdate = true;
      resources.rotAttr.needsUpdate = true;
      resources.splashAttr.needsUpdate = true;
    }
    resources.pointsMat.uniforms.uIntensity.value = vfxClock.isReduceFlashes() ? 0.72 : 1.0;

    if (!anyEmitterActive && !delugeRef.current.active && !anyDrop && !anyPointChanged) {
      simActiveRef.current = false;
    }
  });

  if (fxQuality === 'low' || reducedMotion) {
    return null;
  }

  return (
    <group name="wet-vfx-3d">
      {/* Full-Board Wet AoE Stage 03-04 Global Wetness & Pooling Overlay */}
      <mesh
        ref={boardWetMeshRef}
        geometry={resources.boardWetGeo}
        material={resources.boardWetMat}
        rotation={[-Math.PI / 2, 0, 0]}
        visible={false}
        frustumCulled={false}
        renderOrder={13}
      />
      {/* Full-Board Wet AoE Stage 02 3D Curling Tidal Wave Front */}
      <mesh
        ref={tidalWaveMeshRef}
        geometry={resources.tidalWaveGeo}
        material={resources.tidalWaveMat}
        visible={false}
        frustumCulled={false}
        renderOrder={16}
      />
      {/* Full-Board Wet AoE Stage 01 Volumetric Storm / Rain Cloud */}
      <mesh
        ref={cloudMeshRef}
        geometry={resources.cloudGeo}
        material={resources.cloudMat}
        visible={false}
        frustumCulled={false}
        renderOrder={17}
      />
      <instancedMesh
        ref={dropletInstRef}
        args={[resources.dropGeo, resources.dropMat, MAX_3D_DROPLETS]}
        visible={false}
        frustumCulled={false}
        renderOrder={18}
      />
      <points
        geometry={resources.pointsGeo}
        material={resources.pointsMat}
        frustumCulled={false}
        renderOrder={19}
      />
    </group>
  );
};

// ============================================================================
// STAGE 04: CardWetShell3D — Glossy Wetness, Ripples, Normal-Mapped Beads & Drips
// ============================================================================

export interface CardWetShell3DProps {
  instanceId: string;
  wet: boolean;
}

const CardWetShellInner: React.FC<{
  instanceId: string;
  wet: boolean;
  initialWetness: number;
  onDryFinished: () => void;
}> = ({ instanceId, wet, initialWetness, onDryFinished }) => {
  const { invalidate } = useThree();
  const wetnessRef = useRef(initialWetness);
  const finishedRef = useRef(false);

  const shellResources = useMemo(() => {
    const textures = acquireWetTextures(() => invalidate());
    const topGeo = new THREE.PlaneGeometry(CARD_WIDTH * 1.02, CARD_DEPTH * 1.02);
    const rippleUniforms = Array.from(
      { length: MAX_WET_RIPPLE_SEEDS },
      () => new THREE.Vector3(0.5, 0.5, -10),
    );
    const topMat = new THREE.ShaderMaterial({
      vertexShader: CARD_WET_SHELL_VERTEX,
      fragmentShader: CARD_WET_SHELL_FRAGMENT,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      uniforms: {
        uBeadsMap: { value: textures.wetBeadsMap },
        uBeadsNormalMap: { value: textures.wetBeadsNormal },
        uTime: { value: 0 },
        uWetness: { value: initialWetness },
        uIntensity: { value: 1.0 },
        uRipples: { value: rippleUniforms },
      },
    });
    return { topGeo, topMat, rippleUniforms };
  }, [invalidate]);

  useEffect(() => {
    return () => {
      shellResources.topGeo.dispose();
      shellResources.topMat.dispose();
      releaseWetTextures();
    };
  }, [shellResources]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05) * vfxClock.getTimeScale(performance.now());
    const uniforms = shellResources.topMat.uniforms;
    const elapsed = state.clock.elapsedTime;

    // Pull live Stage 03 Droplet Impact Ripple Points (zero allocation)
    const stateRipples = getCardWetRipples(instanceId);
    if (stateRipples) {
      for (let i = 0; i < MAX_WET_RIPPLE_SEEDS; i += 1) {
        shellResources.rippleUniforms[i].copy(stateRipples.ripples[i]);
      }
    }

    if (wet) {
      finishedRef.current = false;
      const rate = prefersReducedMotion() ? 10 : 1 / 0.42;
      wetnessRef.current = Math.min(1, wetnessRef.current + dt * rate);
    } else {
      const dryRate = prefersReducedMotion() ? 10 : 1 / 0.40;
      wetnessRef.current = Math.max(0, wetnessRef.current - dt * dryRate);
      if (wetnessRef.current <= 0.005 && !finishedRef.current) {
        finishedRef.current = true;
        onDryFinished();
      }
    }

    uniforms.uTime.value = elapsed;
    uniforms.uWetness.value = wetnessRef.current;
    uniforms.uIntensity.value = vfxClock.isReduceFlashes() ? 0.78 : 1.0;
  });

  return (
    <mesh
      name="card-wet-shell-3d"
      geometry={shellResources.topGeo}
      material={shellResources.topMat}
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, CARD_THICKNESS / 2 + 0.011, 0]}
      renderOrder={15}
    />
  );
};

/**
 * Lazy-mounted Stage 04 Glossy Wetness overlay on a 3D creature card.
 * Allocates zero materials on dry cards; renders darkened glossy wet finish,
 * normal-mapped water beads, animated dripping streaks, and live concentric ripples.
 */
export const CardWetShell3D: React.FC<CardWetShell3DProps> = ({ instanceId, wet }) => {
  const [mounted, setMounted] = useState(wet);
  const initialWetnessRef = useRef(wet ? 1 : 0);

  useEffect(() => {
    if (wet && !mounted) {
      initialWetnessRef.current = 0;
      setMounted(true);
    }
  }, [wet, mounted]);

  if (!mounted) return null;

  return (
    <CardWetShellInner
      instanceId={instanceId}
      wet={wet}
      initialWetness={initialWetnessRef.current}
      onDryFinished={() => setMounted(false)}
    />
  );
};
