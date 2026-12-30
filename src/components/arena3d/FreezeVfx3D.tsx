import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { isFrozen, type GameState, type PlayerId } from '@/engine/types';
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
  acquireFreezeTextures,
  BLIZZARD_BOARD_FROST_FRAGMENT,
  BLIZZARD_VORTEX_FRAGMENT,
  CARD_FROST_SHELL_FRAGMENT,
  CARD_FROST_SHELL_VERTEX,
  clearCardFreezeContacts,
  computeSlotWaveTriggerTime,
  fillWindRibbonPositions,
  FREEZE_POINTS_FRAGMENT,
  FREEZE_POINTS_VERTEX,
  getCardFreezeContacts,
  MAX_FROST_CONTACT_SEEDS,
  recordCardFreezeContact,
  releaseFreezeTextures,
  resolveBlizzardZoneLayout,
  resolveFreezeEmitterOrigin,
  resolveFreezeParticleBudget,
  sampleCurlWind,
  testCardSurfaceCollision,
  WIND_RIBBON_FRAGMENT,
  WIND_RIBBON_SEGMENTS,
  WIND_RIBBON_VERTEX,
  WIND_RIBBON_VERTS,
  type BlizzardZoneLayout,
  type Vec3Like,
} from './freezeVfxShaders';

export interface FreezeVfx3DProps {
  fxQuality: ArenaFxQuality;
  gameState: GameState | null;
}

const MAX_POINTS = 220;
const MAX_STREAMS = 8;
const MAX_SHARDS = 96;
const MAX_WIND_RIBBONS = 12; // Supports 3 per single-target cast or 5 wide ribbons for Full-Board Blizzard

interface WindRibbonSlot {
  active: boolean;
  age: number;
  delay: number;
  duration: number;
}

interface BlizzardTargetNode {
  instanceId: string;
  x: number;
  z: number;
  topY: number;
  triggerT: number;
  triggered: boolean;
}

interface BlizzardSweepState {
  active: boolean;
  age: number;
  waveDuration: number;
  totalDuration: number;
  spawnAcc: number;
  layout: BlizzardZoneLayout;
  targets: BlizzardTargetNode[];
}

interface FreezeParticle {
  active: boolean;
  mode: 'stream' | 'sticky' | 'mist' | 'blizzard';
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

interface FreezeStreamEmitter {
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
  aimX: number;
  aimZ: number;
  targetTopY: number;
  targetRotY: number;
}

interface ThawShard {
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

interface FrozenCardSlot {
  instanceId: string;
  x: number;
  z: number;
  topY: number;
  rotY: number;
}

const TMP_CURL: Vec3Like = { x: 0, y: 0, z: 0 };
const TMP_DUMMY = new THREE.Object3D();

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  );
}

function collectFrozenBoardCards(gameState: GameState | null): Map<string, FrozenCardSlot> {
  const map = new Map<string, FrozenCardSlot>();
  if (!gameState) return map;
  const sides: PlayerId[] = ['player', 'ai'];
  for (const side of sides) {
    const board = gameState.players[side].board;
    for (let slot = 0; slot < board.length; slot += 1) {
      const m = board[slot];
      if (!m || !isFrozen(m.statuses)) continue;
      const [wx, , wz] = getCreatureSlotWorldPos(side, slot);
      map.set(m.instanceId, {
        instanceId: m.instanceId,
        x: wx,
        z: wz,
        topY: ARENA_SURFACE_Y + CARD_THICKNESS,
        rotY: m.tapped ? -0.25 : 0,
      });
    }
  }
  return map;
}

function findCreatureWorldSlot(
  gameState: GameState | null,
  instanceId: string | undefined,
): FrozenCardSlot | null {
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

/**
 * 4-Stage Three.js Freeze VFX Pipeline (Stages 01–03 + Idle Frozen Mist + 0.35s Thaw Shatter).
 *
 * - Stage 01: THREE.Points + BufferGeometry using `snowflake-atlas.png` (2x2 real PNG atlas)
 * - Stage 02: Directional caster->target Wind Force Vector Field + Analytic Curl Turbulence
 * - Stage 03: Exact 3D Card OBB Surface Collision -> Sticky Contact Points -> UV Contact Seeds
 *             for Stage 04 (`CardFrostShell3D` on `BoardCreatureMesh3D`)
 * - Lifecycle: Sparse idle cold mist while frozen + 0.35s 3D crystal shatter on thaw
 */
export const FreezeVfx3D: React.FC<FreezeVfx3DProps> = ({ fxQuality, gameState }) => {
  const { camera, gl, invalidate } = useThree();
  const highFx = fxQuality === 'high';
  const reducedMotion = useMemo(() => prefersReducedMotion(), []);

  const gameStateRef = useRef<GameState | null>(gameState);
  gameStateRef.current = gameState;

  const prevFrozenRef = useRef<Map<string, FrozenCardSlot>>(new Map());
  const frozenSlotsRef = useRef<FrozenCardSlot[]>([]);
  const mistAccRef = useRef(0);
  const simActiveRef = useRef(false);
  const hadShardsRef = useRef(false);

  // Pre-allocated zero-GC pools
  const particlesRef = useRef<FreezeParticle[]>(
    Array.from({ length: MAX_POINTS }, () => ({
      active: false,
      mode: 'stream',
      age: 0,
      life: 0.7,
      x: 0,
      y: -30,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      size: 0.35,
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
  const nextParticleRef = useRef(0);

  const streamsRef = useRef<FreezeStreamEmitter[]>(
    Array.from({ length: MAX_STREAMS }, () => ({
      active: false,
      age: 0,
      emitDuration: 0.42,
      spawnAcc: 0,
      originX: 0,
      originY: ARENA_SURFACE_Y + 1.4,
      originZ: 0,
      targetId: '',
      targetX: 0,
      targetZ: 0,
      aimX: 0,
      aimZ: 0,
      targetTopY: ARENA_SURFACE_Y + CARD_THICKNESS,
      targetRotY: 0,
    })),
  );
  const nextStreamRef = useRef(0);

  const shardsRef = useRef<ThawShard[]>(
    Array.from({ length: MAX_SHARDS }, () => ({
      active: false,
      age: 0,
      life: 0.35,
      x: 0,
      y: -30,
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
  const nextShardRef = useRef(0);
  const shardsMeshRef = useRef<THREE.InstancedMesh | null>(null);

  const ribbonsRef = useRef<WindRibbonSlot[]>(
    Array.from({ length: MAX_WIND_RIBBONS }, () => ({
      active: false,
      age: 0,
      delay: 0,
      duration: 0.48,
    })),
  );
  const nextRibbonRef = useRef(0);
  const ribbonMeshRefs = useRef<Array<THREE.Mesh | null>>([]);

  // Full-Board Blizzard Freeze (AoE) state & mesh refs
  const blizzardRef = useRef<BlizzardSweepState>({
    active: false,
    age: 0,
    waveDuration: 0.68,
    totalDuration: 1.5,
    spawnAcc: 0,
    layout: resolveBlizzardZoneLayout('ai'),
    targets: [],
  });
  const vortexMeshRef = useRef<THREE.Mesh | null>(null);
  const boardFrostMeshRef = useRef<THREE.Mesh | null>(null);

  const resources = useMemo(() => {
    const textures = acquireFreezeTextures(() => invalidate());

    const positions = new Float32Array(MAX_POINTS * 3);
    const sizes = new Float32Array(MAX_POINTS);
    const alphas = new Float32Array(MAX_POINTS);
    const tiles = new Float32Array(MAX_POINTS);
    const rots = new Float32Array(MAX_POINTS);
    const stickies = new Float32Array(MAX_POINTS);
    for (let i = 0; i < MAX_POINTS; i += 1) {
      positions[i * 3 + 1] = -30;
    }

    const pointsGeo = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(positions, 3);
    const sizeAttr = new THREE.BufferAttribute(sizes, 1);
    const alphaAttr = new THREE.BufferAttribute(alphas, 1);
    const tileAttr = new THREE.BufferAttribute(tiles, 1);
    const rotAttr = new THREE.BufferAttribute(rots, 1);
    const stickyAttr = new THREE.BufferAttribute(stickies, 1);

    posAttr.setUsage(THREE.DynamicDrawUsage);
    sizeAttr.setUsage(THREE.DynamicDrawUsage);
    alphaAttr.setUsage(THREE.DynamicDrawUsage);
    tileAttr.setUsage(THREE.DynamicDrawUsage);
    rotAttr.setUsage(THREE.DynamicDrawUsage);
    stickyAttr.setUsage(THREE.DynamicDrawUsage);

    pointsGeo.setAttribute('position', posAttr);
    pointsGeo.setAttribute('aSize', sizeAttr);
    pointsGeo.setAttribute('aAlpha', alphaAttr);
    pointsGeo.setAttribute('aTile', tileAttr);
    pointsGeo.setAttribute('aRot', rotAttr);
    pointsGeo.setAttribute('aSticky', stickyAttr);

    const pointsMat = new THREE.ShaderMaterial({
      vertexShader: FREEZE_POINTS_VERTEX,
      fragmentShader: FREEZE_POINTS_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      uniforms: {
        uAtlas: { value: textures.snowflakeAtlas },
        uPixelRatio: { value: Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2) },
        uIntensity: { value: 1.0 },
      },
    });

    const shardGeo = new THREE.OctahedronGeometry(0.105, 0);
    shardGeo.scale(0.55, 1.55, 0.45);
    const shardMat = new THREE.MeshStandardMaterial({
      color: '#bae6fd',
      emissive: '#38bdf8',
      emissiveIntensity: 0.9,
      roughness: 0.16,
      metalness: 0.12,
      transparent: true,
      opacity: 0.92,
      toneMapped: false,
    });

    // Stage 02: Pre-allocated curved wind-stream leading ribbon geometries & materials
    const sharedRibbonUvs = new Float32Array(WIND_RIBBON_VERTS * 2);
    for (let i = 0; i <= WIND_RIBBON_SEGMENTS; i += 1) {
      const u = i / WIND_RIBBON_SEGMENTS;
      const o = i * 4;
      sharedRibbonUvs[o] = u;
      sharedRibbonUvs[o + 1] = 0;
      sharedRibbonUvs[o + 2] = u;
      sharedRibbonUvs[o + 3] = 1;
    }
    const sharedRibbonIndices: number[] = [];
    for (let i = 0; i < WIND_RIBBON_SEGMENTS; i += 1) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      sharedRibbonIndices.push(a, b, c, b, d, c);
    }

    const ribbonGeos = Array.from({ length: MAX_WIND_RIBBONS }, () => {
      const geo = new THREE.BufferGeometry();
      const posAttr = new THREE.BufferAttribute(new Float32Array(WIND_RIBBON_VERTS * 3), 3);
      posAttr.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('position', posAttr);
      geo.setAttribute('uv', new THREE.BufferAttribute(sharedRibbonUvs, 2));
      geo.setIndex(sharedRibbonIndices);
      return geo;
    });

    const ribbonMats = Array.from({ length: MAX_WIND_RIBBONS }, (_, idx) =>
      new THREE.ShaderMaterial({
        vertexShader: WIND_RIBBON_VERTEX,
        fragmentShader: WIND_RIBBON_FRAGMENT,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
        uniforms: {
          uProgress: { value: 1 },
          uIntensity: { value: 1 },
          uPhase: { value: idx * 1.9 },
        },
      }),
    );

    // Full-Board Blizzard Stage 01 Vortex & Stage 03-04 Global Board Frost Overlay
    const vortexGeo = new THREE.PlaneGeometry(3.4, 3.4);
    const vortexMat = new THREE.ShaderMaterial({
      vertexShader: WIND_RIBBON_VERTEX,
      fragmentShader: BLIZZARD_VORTEX_FRAGMENT,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      uniforms: {
        uProgress: { value: 1 },
        uTime: { value: 0 },
        uIntensity: { value: 1 },
      },
    });

    const boardFrostGeo = new THREE.PlaneGeometry(1, 1);
    const boardFrostMat = new THREE.ShaderMaterial({
      vertexShader: WIND_RIBBON_VERTEX,
      fragmentShader: BLIZZARD_BOARD_FROST_FRAGMENT,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      uniforms: {
        uFrostMap: { value: textures.frostMap },
        uFrostNormalMap: { value: textures.frostNormal },
        uWaveProgress: { value: 0 },
        uFade: { value: 0 },
        uTime: { value: 0 },
        uIntensity: { value: 1 },
        uTileScale: { value: new THREE.Vector2(3.4, 1.35) },
      },
    });

    return {
      pointsGeo,
      pointsMat,
      posAttr,
      sizeAttr,
      alphaAttr,
      tileAttr,
      rotAttr,
      stickyAttr,
      shardGeo,
      shardMat,
      ribbonGeos,
      ribbonMats,
      vortexGeo,
      vortexMat,
      boardFrostGeo,
      boardFrostMat,
    };
  }, [invalidate]);

  useEffect(() => {
    return () => {
      resources.pointsGeo.dispose();
      resources.pointsMat.dispose();
      resources.shardGeo.dispose();
      resources.shardMat.dispose();
      resources.ribbonGeos.forEach((g) => g.dispose());
      resources.ribbonMats.forEach((m) => m.dispose());
      resources.vortexGeo.dispose();
      resources.vortexMat.dispose();
      resources.boardFrostGeo.dispose();
      resources.boardFrostMat.dispose();
      releaseFreezeTextures();
    };
  }, [resources]);

  const emitThawShatter = (slot: FrozenCardSlot) => {
    if (vfxClock.getPreset() === 'minimal') return;
    simActiveRef.current = true;
    const count = highFx ? 16 : 10;
    for (let i = 0; i < count; i += 1) {
      const idx = nextShardRef.current;
      nextShardRef.current = (idx + 1) % MAX_SHARDS;
      const sh = shardsRef.current[idx];
      const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
      const spd = 1.6 + Math.random() * 2.4;
      sh.active = true;
      sh.age = 0;
      sh.life = 0.28 + Math.random() * 0.11; // crisp ~0.35s ice shatter
      sh.x = slot.x + (Math.random() - 0.5) * CARD_WIDTH * 0.82;
      sh.y = slot.topY + 0.04 + Math.random() * 0.08;
      sh.z = slot.z + (Math.random() - 0.5) * CARD_DEPTH * 0.82;
      sh.vx = Math.cos(angle) * spd;
      sh.vy = 2.1 + Math.random() * 2.6;
      sh.vz = Math.sin(angle) * spd;
      sh.rx = Math.random() * Math.PI;
      sh.ry = Math.random() * Math.PI;
      sh.rz = Math.random() * Math.PI;
      sh.vrx = (Math.random() - 0.5) * 18;
      sh.vry = (Math.random() - 0.5) * 18;
      sh.vrz = (Math.random() - 0.5) * 18;
      sh.sx = 0.75 + Math.random() * 0.65;
      sh.sy = 0.7 + Math.random() * 0.8;
      sh.sz = 0.7 + Math.random() * 0.6;
    }
  };

  // Track frozen cards to trigger Idle Mist and Thaw Shatter (true -> false)
  useEffect(() => {
    if (fxQuality === 'low' || reducedMotion) return;
    const current = collectFrozenBoardCards(gameState);
    const prev = prevFrozenRef.current;

    for (const [id, prevSlot] of prev.entries()) {
      if (!current.has(id)) {
        // Card unfroze (or left board): clear contact seeds and shatter ice shards!
        clearCardFreezeContacts(id);
        emitThawShatter(prevSlot);
      }
    }

    prevFrozenRef.current = current;
    frozenSlotsRef.current = Array.from(current.values());
    if (frozenSlotsRef.current.length > 0) {
      simActiveRef.current = true;
    }
  }, [gameState, fxQuality, reducedMotion, highFx]);

  // Subscribe to vfxBus for Stage 01-03 Freeze Streams
  useEffect(() => {
    if (fxQuality === 'low' || reducedMotion) return;

    const spawnStream = (atPt: Point, sourcePt?: Point, targetId?: string) => {
      if (vfxClock.getPreset() === 'minimal') return;
      const rect = gl.domElement.getBoundingClientRect();
      const cardSlot = findCreatureWorldSlot(gameStateRef.current, targetId);
      const projected = screenToArenaGround(atPt, camera, rect);
      if (!cardSlot && !projected) return;

      const target3D = cardSlot
        ? { x: cardSlot.x, z: cardSlot.z }
        : projected!;
      const source3D = sourcePt ? screenToArenaGround(sourcePt, camera, rect) : null;
      const origin = resolveFreezeEmitterOrigin(source3D, target3D);

      const idx = nextStreamRef.current;
      nextStreamRef.current = (idx + 1) % MAX_STREAMS;
      const stream = streamsRef.current[idx];
      stream.active = true;
      stream.age = 0;
      stream.emitDuration = 0.34;
      stream.spawnAcc = 0.05; // emit immediately on first frame
      stream.originX = origin.x;
      stream.originY = origin.y;
      stream.originZ = origin.z;
      stream.targetId = targetId ?? '';
      stream.targetX = target3D.x;
      stream.targetZ = target3D.z;
      stream.targetTopY = cardSlot ? cardSlot.topY : ARENA_SURFACE_Y + CARD_THICKNESS;
      stream.targetRotY = cardSlot ? cardSlot.rotY : 0;

      if (targetId) {
        clearCardFreezeContacts(targetId);
      }

      // Stage 02: Spawn 3 snappy staggered wind-stream leading ribbons arching down onto the card
      const ribbonSpecs = [
        { curveSign: 1, lateral: -0.58, width: 0.24, delay: 0.0, dur: 0.34 },
        { curveSign: -0.75, lateral: 0.04, width: 0.30, delay: 0.032, dur: 0.37 },
        { curveSign: -1, lateral: 0.62, width: 0.22, delay: 0.065, dur: 0.34 },
      ];
      const targetVec: Vec3Like = {
        x: stream.targetX,
        y: stream.targetTopY,
        z: stream.targetZ,
      };
      for (let r = 0; r < ribbonSpecs.length; r += 1) {
        const spec = ribbonSpecs[r];
        const rIdx = nextRibbonRef.current;
        nextRibbonRef.current = (rIdx + 1) % MAX_WIND_RIBBONS;
        const rSlot = ribbonsRef.current[rIdx];
        rSlot.active = true;
        rSlot.age = 0;
        rSlot.delay = spec.delay;
        rSlot.duration = spec.dur;

        const rGeo = resources.ribbonGeos[rIdx];
        const posAttr = rGeo.getAttribute('position') as THREE.BufferAttribute;
        fillWindRibbonPositions(
          posAttr.array as Float32Array,
          origin,
          targetVec,
          spec.curveSign,
          spec.lateral,
          spec.width,
        );
        posAttr.needsUpdate = true;
        resources.ribbonMats[rIdx].uniforms.uProgress.value = 0;
      }
    };

    const spawnBlizzard = (side: PlayerId | 'BOTH', targetIds?: string[]) => {
      if (vfxClock.getPreset() === 'minimal') return;
      const layout = resolveBlizzardZoneLayout(side);
      const bz = blizzardRef.current;
      bz.active = true;
      bz.age = 0;
      bz.waveDuration = 0.68;
      bz.totalDuration = 1.5;
      bz.spawnAcc = 0.05;
      bz.layout = layout;
      bz.targets = [];

      // Resolve sequential grid-slot intersection targets (ordered left->right by wavefront)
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
            clearCardFreezeContacts(m.instanceId);
            bz.targets.push({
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

      // Stage 02: Launch 5 sweeping diagonal blizzard mist ribbons across the entire zone
      const ribbonCount = 5;
      for (let r = 0; r < ribbonCount; r += 1) {
        const frac = ribbonCount > 1 ? r / (ribbonCount - 1) : 0.5;
        const laneZ = layout.centerZ + (frac - 0.5) * layout.depth * 0.85;
        const rIdx = nextRibbonRef.current;
        nextRibbonRef.current = (rIdx + 1) % MAX_WIND_RIBBONS;
        const rSlot = ribbonsRef.current[rIdx];
        rSlot.active = true;
        rSlot.age = 0;
        rSlot.delay = r * 0.04;
        rSlot.duration = 0.68;

        const rGeo = resources.ribbonGeos[rIdx];
        const posAttr = rGeo.getAttribute('position') as THREE.BufferAttribute;
        fillWindRibbonPositions(
          posAttr.array as Float32Array,
          { x: layout.centerX - layout.width * 0.54, y: ARENA_SURFACE_Y + 1.35, z: laneZ - 0.55 },
          { x: layout.centerX + layout.width * 0.46, y: ARENA_SURFACE_Y + 0.14, z: laneZ + 0.42 },
          r % 2 === 0 ? 1.15 : -1.05,
          (frac - 0.5) * 0.35,
          0.44,
        );
        posAttr.needsUpdate = true;
        resources.ribbonMats[rIdx].uniforms.uProgress.value = 0;
      }

      resources.boardFrostMat.uniforms.uTileScale.value.set(
        side === 'BOTH' ? 3.6 : 3.4,
        side === 'BOTH' ? 2.4 : 1.35,
      );
    };

    const clearAll = () => {
      streamsRef.current.forEach((s) => { s.active = false; });
      particlesRef.current.forEach((p) => { p.active = false; });
      shardsRef.current.forEach((sh) => { sh.active = false; });
      ribbonsRef.current.forEach((rb) => { rb.active = false; });
      blizzardRef.current.active = false;
      clearCardFreezeContacts();
      simActiveRef.current = true;
    };

    return vfxBus.subscribe((cmd: VfxCommand) => {
      if (cmd.type === 'CLEAR_ALL') {
        clearAll();
      } else if (cmd.type === 'STATUS_PROC' && cmd.status === 'freeze') {
        simActiveRef.current = true;
        spawnStream(cmd.at, cmd.sourceAt, cmd.targetId);
      } else if (cmd.type === 'BLIZZARD_FREEZE') {
        simActiveRef.current = true;
        spawnBlizzard(cmd.side, cmd.targetIds);
      }
    });
  }, [camera, fxQuality, gl, reducedMotion, resources]);

  // Zero-allocation simulation loop for Stages 01-03 + Idle Mist + Thaw Shatter
  useFrame((state, delta) => {
    if (!simActiveRef.current && frozenSlotsRef.current.length === 0) {
      return;
    }
    const nowMs = performance.now();
    const dt = Math.min(delta, 0.05) * vfxClock.getTimeScale(nowMs);
    const timeSec = state.clock.elapsedTime;
    const preset = vfxClock.getPreset();
    const budget = resolveFreezeParticleBudget(preset, highFx);

    // 1. Step active Stage 01-02 Freeze Stream Emitters
    const streams = streamsRef.current;
    const particles = particlesRef.current;
    const spawnBatchSize = preset === 'cinematic' ? 5 : 4;
    const spawnInterval = highFx ? 0.024 : 0.04;
    let anyStreamActive = false;

    if (budget > 0) {
      for (let s = 0; s < MAX_STREAMS; s += 1) {
        const em = streams[s];
        if (!em.active) continue;
        anyStreamActive = true;
        em.age += dt;
        if (em.age >= em.emitDuration) {
          em.active = false;
          continue;
        }
        em.spawnAcc += dt;
        while (em.spawnAcc >= spawnInterval) {
          em.spawnAcc -= spawnInterval;
          const dx = em.targetX - em.originX;
          const dz = em.targetZ - em.originZ;
          const dist = Math.max(0.35, Math.hypot(dx, dz));
          const dirX = dx / dist;
          const dirZ = dz / dist;
          // Perpendicular horizontal axis for wider wind ribbon & impact fan-out
          const perpX = -dirZ;
          const perpZ = dirX;

          for (let k = 0; k < spawnBatchSize; k += 1) {
            const pIdx = nextParticleRef.current;
            nextParticleRef.current = (pIdx + 1) % budget;
            const p = particles[pIdx];
            p.active = true;
            p.mode = 'stream';
            p.age = 0;
            p.life = 0.46 + Math.random() * 0.26;
            const lateralStart = (Math.random() - 0.5) * 1.15;
            p.x = em.originX + perpX * lateralStart + (Math.random() - 0.5) * 0.3;
            p.y = em.originY + (Math.random() - 0.5) * 0.45;
            p.z = em.originZ + perpZ * lateralStart + (Math.random() - 0.5) * 0.3;

            // Distribute landing targets widely across the full card face + slight rim overflow
            p.aimX = em.targetX + (Math.random() - 0.5) * CARD_WIDTH * 1.38;
            p.aimZ = em.targetZ + (Math.random() - 0.5) * CARD_DEPTH * 1.38;

            const toAimX = p.aimX - p.x;
            const toAimZ = p.aimZ - p.z;
            const aimDist = Math.max(0.35, Math.hypot(toAimX, toAimZ));
            const speed = (aimDist / 0.24) * (0.88 + Math.random() * 0.38);
            const fanBoost = (Math.random() - 0.5) * 2.5;
            p.vx = (toAimX / aimDist) * speed + perpX * fanBoost;
            p.vy = -3.1 + (Math.random() - 0.5) * 1.0;
            p.vz = (toAimZ / aimDist) * speed + perpZ * fanBoost;

            // Mixed small / medium / hero-large snowflake sizes for natural depth & rhythm
            const sizeRoll = Math.random();
            if (sizeRoll < 0.45) {
              // Fine sparkling micro-flakes
              p.tile = Math.random() < 0.55 ? 3 : 2;
              p.size = 0.20 + Math.random() * 0.15;
            } else if (sizeRoll < 0.80) {
              // Medium faceted crystals & snowflakes
              p.tile = Math.floor(Math.random() * 3);
              p.size = 0.42 + Math.random() * 0.22;
            } else {
              // Hero large 6-point & dendritic snowflakes
              p.tile = Math.random() < 0.55 ? 0 : 2;
              p.size = 0.72 + Math.random() * 0.26;
            }
            p.rot = Math.random() * Math.PI * 2;
            p.vRot = (Math.random() - 0.5) * 5.2;
            p.targetId = em.targetId;
            p.targetX = em.targetX;
            p.targetZ = em.targetZ;
            p.targetTopY = em.targetTopY;
            p.targetRotY = em.targetRotY;
          }
        }
      }

      // 2. Full-Board Blizzard Freeze (Stage 01 Vortex + Stage 02 Wind Sweep + Stage 03 Sequential Wave + Stage 04 Global Frost)
      const bz = blizzardRef.current;
      const vortexMesh = vortexMeshRef.current;
      const boardFrostMesh = boardFrostMeshRef.current;
      const bzIntensity = vfxClock.isReduceFlashes() ? 0.72 : 1.0;

      if (bz.active) {
        bz.age += dt;
        if (bz.age >= bz.totalDuration) {
          bz.active = false;
          if (vortexMesh) vortexMesh.visible = false;
          if (boardFrostMesh) boardFrostMesh.visible = false;
        } else {
          const waveP = Math.min(1, bz.age / bz.waveDuration);
          const fadeOut = 1 - THREE.MathUtils.smoothstep(bz.age, bz.waveDuration + 0.34, bz.totalDuration);

          // Stage 01: Volumetric Vortex Emitter spinning at upper-left corner during gust launch
          const vortexP = Math.min(1, bz.age / 0.65);
          if (vortexMesh) {
            vortexMesh.visible = vortexP < 1;
            if (vortexMesh.visible) {
              vortexMesh.position.set(bz.layout.vortexX, ARENA_SURFACE_Y + 0.72, bz.layout.vortexZ);
              vortexMesh.rotation.set(-Math.PI * 0.36, 0.25, 0);
              resources.vortexMat.uniforms.uProgress.value = vortexP;
              resources.vortexMat.uniforms.uTime.value = timeSec;
              resources.vortexMat.uniforms.uIntensity.value = bzIntensity;
            }
          }

          // Stage 02/03/04: Global Board Frost Overlay + Glowing Frost Wavefront Line
          if (boardFrostMesh) {
            boardFrostMesh.visible = true;
            boardFrostMesh.position.set(bz.layout.centerX, ARENA_SURFACE_Y + 0.034, bz.layout.centerZ);
            boardFrostMesh.scale.set(bz.layout.width, bz.layout.depth, 1);
            resources.boardFrostMat.uniforms.uWaveProgress.value = waveP;
            resources.boardFrostMat.uniforms.uFade.value = fadeOut;
            resources.boardFrostMat.uniforms.uTime.value = timeSec;
            resources.boardFrostMat.uniforms.uIntensity.value = bzIntensity;
          }

          // Stage 01-02: Emit high-count diagonal sweeping blizzard snowflakes while wavefront advances
          if (waveP < 0.92) {
            bz.spawnAcc += dt;
            const bzSpawnInterval = highFx ? 0.018 : 0.032;
            while (bz.spawnAcc >= bzSpawnInterval) {
              bz.spawnAcc -= bzSpawnInterval;
              const batch = preset === 'cinematic' ? 6 : 4;
              for (let k = 0; k < batch; k += 1) {
                const pIdx = nextParticleRef.current;
                nextParticleRef.current = (pIdx + 1) % budget;
                const p = particles[pIdx];
                p.active = true;
                p.mode = 'blizzard';
                p.age = 0;
                p.life = 0.58 + Math.random() * 0.36;
                // Spawn along the advancing diagonal wavefront + left emitter edge
                const spawnX =
                  bz.layout.centerX -
                  bz.layout.width * 0.52 +
                  Math.max(0, waveP - 0.12) * bz.layout.width * 0.85 +
                  (Math.random() - 0.5) * 1.6;
                p.x = spawnX;
                p.y = ARENA_SURFACE_Y + 0.28 + Math.random() * 1.45;
                p.z = bz.layout.centerZ + (Math.random() - 0.5) * bz.layout.depth * 1.05;
                p.vx = 7.2 + Math.random() * 4.4;
                p.vy = -1.1 - Math.random() * 1.1;
                p.vz = 1.4 + (Math.random() - 0.5) * 2.0;

                const roll = Math.random();
                if (roll < 0.45) {
                  p.tile = Math.random() < 0.55 ? 3 : 2;
                  p.size = 0.22 + Math.random() * 0.16;
                } else if (roll < 0.80) {
                  p.tile = Math.floor(Math.random() * 3);
                  p.size = 0.44 + Math.random() * 0.22;
                } else {
                  p.tile = Math.random() < 0.55 ? 0 : 2;
                  p.size = 0.74 + Math.random() * 0.26;
                }
                p.rot = Math.random() * Math.PI * 2;
                p.vRot = (Math.random() - 0.5) * 6.5;
                p.targetId = '';
                p.targetTopY = ARENA_SURFACE_Y + CARD_THICKNESS;
              }
            }
          }

          // Stage 03: Sequential Grid Slot Intersection (triggers impact sparks + CardFrostShell3D UV seeds as wavefront crosses each card!)
          for (let ti = 0; ti < bz.targets.length; ti += 1) {
            const node = bz.targets[ti];
            if (node.triggered || waveP < node.triggerT) continue;
            node.triggered = true;

            // Feed 4 distributed contact seeds into this card's Stage 04 Frost Shader
            recordCardFreezeContact(node.instanceId, 0.24, 0.32, nowMs);
            recordCardFreezeContact(node.instanceId, 0.74, 0.28, nowMs);
            recordCardFreezeContact(node.instanceId, 0.30, 0.76, nowMs);
            recordCardFreezeContact(node.instanceId, 0.72, 0.70, nowMs);

            // Burst 10 crisp impact crystals & sticky snowflakes right on the intersected card
            for (let b = 0; b < 10; b += 1) {
              const pIdx = nextParticleRef.current;
              nextParticleRef.current = (pIdx + 1) % budget;
              const p = particles[pIdx];
              const ang = (b / 10) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
              const isStick = b < 4;
              p.active = true;
              p.mode = isStick ? 'sticky' : 'blizzard';
              p.age = 0;
              p.life = isStick ? 0.48 : 0.36 + Math.random() * 0.16;
              p.x = node.x + (Math.random() - 0.5) * CARD_WIDTH * 0.85;
              p.y = node.topY + (isStick ? 0.03 : 0.08);
              p.z = node.z + (Math.random() - 0.5) * CARD_DEPTH * 0.85;
              p.vx = Math.cos(ang) * (isStick ? 0.28 : 2.2 + Math.random() * 1.8);
              p.vy = isStick ? 0 : 1.4 + Math.random() * 1.8;
              p.vz = Math.sin(ang) * (isStick ? 0.28 : 2.2 + Math.random() * 1.8);
              p.tile = isStick ? 0 : b % 4;
              p.size = isStick ? 0.52 + Math.random() * 0.24 : 0.34 + Math.random() * 0.26;
              p.rot = Math.random() * Math.PI * 2;
              p.vRot = (Math.random() - 0.5) * 6.0;
              p.targetId = node.instanceId;
              p.targetTopY = node.topY;
            }
          }
        }
      } else {
        if (vortexMesh) vortexMesh.visible = false;
        if (boardFrostMesh) boardFrostMesh.visible = false;
      }

      // 2b. Sparse Idle Frozen Mist rising gently off frozen card borders
      const frozenSlots = frozenSlotsRef.current;
      if (frozenSlots.length > 0) {
        mistAccRef.current += dt;
        const mistInterval = preset === 'cinematic' ? 0.08 : 0.14;
        if (mistAccRef.current >= mistInterval) {
          mistAccRef.current = 0;
          const slot = frozenSlots[Math.floor(Math.random() * frozenSlots.length)];
          const pIdx = nextParticleRef.current;
          nextParticleRef.current = (pIdx + 1) % budget;
          const p = particles[pIdx];
          if (!p.active || p.mode === 'mist') {
            p.active = true;
            p.mode = 'mist';
            p.age = 0;
            p.life = 0.85 + Math.random() * 0.55;
            const onEdge = Math.random() < 0.7;
            const rx = (Math.random() - 0.5) * CARD_WIDTH * (onEdge ? 1.04 : 0.75);
            const rz = (Math.random() - 0.5) * CARD_DEPTH * (onEdge ? 1.04 : 0.75);
            p.x = slot.x + rx;
            p.y = slot.topY + 0.04;
            p.z = slot.z + rz;
            p.vx = (Math.random() - 0.5) * 0.28;
            p.vy = 0.34 + Math.random() * 0.28;
            p.vz = (Math.random() - 0.5) * 0.28;
            p.tile = Math.random() < 0.45 ? 0 : 3;
            p.size = 0.24 + Math.random() * 0.18;
            p.rot = Math.random() * Math.PI * 2;
            p.vRot = (Math.random() - 0.5) * 1.8;
            p.targetId = slot.instanceId;
          }
        }
      }
    }

    // 3. Step Stage 02 Wind & Turbulence + Stage 03 Card Collision + Update BufferGeometry Attributes
    const posArr = resources.posAttr.array as Float32Array;
    const sizeArr = resources.sizeAttr.array as Float32Array;
    const alphaArr = resources.alphaAttr.array as Float32Array;
    const tileArr = resources.tileAttr.array as Float32Array;
    const rotArr = resources.rotAttr.array as Float32Array;
    const stickyArr = resources.stickyAttr.array as Float32Array;

    let anyPointChanged = false;
    for (let i = 0; i < MAX_POINTS; i += 1) {
      const p = particles[i];
      if (!p.active) {
        if (alphaArr[i] !== 0) {
          alphaArr[i] = 0;
          posArr[i * 3 + 1] = -30;
          anyPointChanged = true;
        }
        continue;
      }

      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        alphaArr[i] = 0;
        posArr[i * 3 + 1] = -30;
        anyPointChanged = true;
        continue;
      }

      anyPointChanged = true;
      const t = p.age / p.life;

      if (p.mode === 'stream') {
        // Stage 02: Snappy Storm Curl Turbulence + Distributed Aim Pull across the full card face
        sampleCurlWind(p.x, p.y, p.z, timeSec, TMP_CURL);
        const toX = p.aimX - p.x;
        const toY = p.targetTopY + 0.02 - p.y;
        const toZ = p.aimZ - p.z;
        const pull = 13.5;
        const turb = 3.8;

        p.vx += (toX * pull + TMP_CURL.x * turb) * dt;
        p.vy += (toY * pull * 1.25 + TMP_CURL.y * turb) * dt;
        p.vz += (toZ * pull + TMP_CURL.z * turb) * dt;

        // Mild aerodynamic drag so particles curve gracefully and fan out across the card
        const drag = Math.pow(0.91, dt * 60);
        p.vx *= drag;
        p.vy *= drag;
        p.vz *= drag;

        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.rot += p.vRot * dt;

        // Stage 03: Test exact 3D Card Mesh OBB Surface Collision
        const hit = testCardSurfaceCollision(
          p.x,
          p.y,
          p.z,
          p.targetX,
          p.targetZ,
          p.targetTopY,
          p.targetRotY,
          CARD_WIDTH * 1.18,
          CARD_DEPTH * 1.18,
        );
        if (hit.hit) {
          p.mode = 'sticky';
          p.age = 0;
          p.life = 0.44 + Math.random() * 0.24;
          // Gentle outward fan-out slip on impact before freezing solid onto the surface
          const outX = p.x - p.targetX;
          const outZ = p.z - p.targetZ;
          const outLen = Math.max(0.12, Math.hypot(outX, outZ));
          p.vx = p.vx * 0.05 + (outX / outLen) * 0.35;
          p.vy = 0;
          p.vz = p.vz * 0.05 + (outZ / outLen) * 0.35;
          p.y = p.targetTopY + 0.028;
          p.vRot *= 0.1;
          // Feed Stage 03 Sticky Contact UV directly into Stage 04 Frost Shader
          if (p.targetId) {
            recordCardFreezeContact(p.targetId, hit.u, hit.v, nowMs);
          }
        }
      } else if (p.mode === 'sticky') {
        // Sticky contact point rapidly decelerates into a locked crystal on the card face
        const stickDrag = Math.pow(0.78, dt * 60);
        p.vx *= stickDrag;
        p.vz *= stickDrag;
        p.x += p.vx * dt;
        p.z += p.vz * dt;
        p.rot += p.vRot * dt;
      } else if (p.mode === 'blizzard') {
        // Stage 02: Global board-wide diagonal wind vector field + curl turbulence
        sampleCurlWind(p.x * 0.75, p.y, p.z * 0.75, timeSec * 1.25, TMP_CURL);
        p.vx += TMP_CURL.x * 2.8 * dt;
        p.vy += TMP_CURL.y * 1.8 * dt;
        p.vz += TMP_CURL.z * 2.4 * dt;
        p.x += p.vx * dt;
        p.y = Math.max(ARENA_SURFACE_Y + 0.04, p.y + p.vy * dt);
        p.z += p.vz * dt;
        p.rot += p.vRot * dt;
      } else {
        // Gentle idle frozen mist floating upward with soft curl sway
        sampleCurlWind(p.x * 0.8, p.y, p.z * 0.8, timeSec * 0.6, TMP_CURL);
        p.x += (p.vx + TMP_CURL.x * 0.18) * dt;
        p.y += p.vy * dt;
        p.z += (p.vz + TMP_CURL.z * 0.18) * dt;
        p.rot += p.vRot * dt;
      }

      const fadeIn = Math.min(1, t * 5.0);
      const fadeOut = 1 - Math.pow(t, p.mode === 'sticky' ? 1.6 : 2.0);
      const alpha = p.mode === 'mist' ? fadeIn * fadeOut * 0.62 : fadeIn * fadeOut * 0.98;

      posArr[i * 3] = p.x;
      posArr[i * 3 + 1] = p.y;
      posArr[i * 3 + 2] = p.z;
      sizeArr[i] = p.mode === 'sticky' ? p.size * (1.22 - t * 0.24) : p.size;
      alphaArr[i] = alpha;
      tileArr[i] = p.tile;
      rotArr[i] = p.rot;
      stickyArr[i] = p.mode === 'sticky' ? 1.0 : 0.0;
    }

    if (anyPointChanged) {
      resources.posAttr.needsUpdate = true;
      resources.sizeAttr.needsUpdate = true;
      resources.alphaAttr.needsUpdate = true;
      resources.tileAttr.needsUpdate = true;
      resources.rotAttr.needsUpdate = true;
      resources.stickyAttr.needsUpdate = true;
    }

    resources.pointsMat.uniforms.uIntensity.value = vfxClock.isReduceFlashes() ? 0.72 : 1.0;

    // 3b. Step Stage 02 Blizzard Wind Leading Ribbons
    const ribbonIntensity = vfxClock.isReduceFlashes() ? 0.65 : 1.0;
    const ribbons = ribbonsRef.current;
    let anyRibbonActive = false;
    for (let r = 0; r < MAX_WIND_RIBBONS; r += 1) {
      const rb = ribbons[r];
      const mesh = ribbonMeshRefs.current[r];
      if (!rb.active) {
        if (mesh) mesh.visible = false;
        continue;
      }
      if (rb.delay > 0) {
        anyRibbonActive = true;
        rb.delay -= dt;
        if (mesh) mesh.visible = false;
        continue;
      }
      rb.age += dt;
      if (rb.age >= rb.duration) {
        rb.active = false;
        if (mesh) mesh.visible = false;
        continue;
      }
      anyRibbonActive = true;
      if (mesh) {
        mesh.visible = true;
        resources.ribbonMats[r].uniforms.uProgress.value = rb.age / rb.duration;
        resources.ribbonMats[r].uniforms.uIntensity.value = ribbonIntensity;
      }
    }

    // 4. Step 0.35s 3D Ice Shatter Shards on Thaw
    const shardInst = shardsMeshRef.current;
    let anyShard = false;
    if (shardInst) {
      const shards = shardsRef.current;
      for (let i = 0; i < MAX_SHARDS; i += 1) {
        const sh = shards[i];
        if (!sh.active) {
          if (hadShardsRef.current) {
            TMP_DUMMY.position.set(0, -30, 0);
            TMP_DUMMY.scale.setScalar(0.0001);
            TMP_DUMMY.updateMatrix();
            shardInst.setMatrixAt(i, TMP_DUMMY.matrix);
          }
          continue;
        }
        sh.age += dt;
        if (sh.age >= sh.life) {
          sh.active = false;
          TMP_DUMMY.position.set(0, -30, 0);
          TMP_DUMMY.scale.setScalar(0.0001);
          TMP_DUMMY.updateMatrix();
          shardInst.setMatrixAt(i, TMP_DUMMY.matrix);
          continue;
        }
        anyShard = true;
        sh.vy -= 14.0 * dt;
        sh.x += sh.vx * dt;
        sh.y += sh.vy * dt;
        sh.z += sh.vz * dt;
        sh.rx += sh.vrx * dt;
        sh.ry += sh.vry * dt;
        sh.rz += sh.vrz * dt;

        const floorY = ARENA_SURFACE_Y + 0.04;
        if (sh.y < floorY) {
          sh.y = floorY;
          sh.vy = Math.abs(sh.vy) * 0.34;
          sh.vx *= 0.65;
          sh.vz *= 0.65;
        }

        const shrink = 1 - Math.pow(sh.age / sh.life, 1.8);
        TMP_DUMMY.position.set(sh.x, sh.y, sh.z);
        TMP_DUMMY.rotation.set(sh.rx, sh.ry, sh.rz);
        TMP_DUMMY.scale.set(sh.sx * shrink, sh.sy * shrink, sh.sz * shrink);
        TMP_DUMMY.updateMatrix();
        shardInst.setMatrixAt(i, TMP_DUMMY.matrix);
      }
      shardInst.visible = anyShard;
      if (anyShard || hadShardsRef.current) {
        shardInst.instanceMatrix.needsUpdate = true;
      }
      hadShardsRef.current = anyShard;
    }

    if (
      !anyStreamActive &&
      !blizzardRef.current.active &&
      frozenSlotsRef.current.length === 0 &&
      !anyPointChanged &&
      !anyRibbonActive &&
      !anyShard
    ) {
      simActiveRef.current = false;
    }
  });

  if (fxQuality === 'low' || reducedMotion) {
    return null;
  }

  return (
    <group name="freeze-vfx-3d">
      {/* Full-Board Blizzard Stage 03-04 Global Crystalline Ice Overlay & Frost Wavefront */}
      <mesh
        ref={boardFrostMeshRef}
        geometry={resources.boardFrostGeo}
        material={resources.boardFrostMat}
        rotation={[-Math.PI / 2, 0, 0]}
        visible={false}
        frustumCulled={false}
        renderOrder={13}
      />
      {/* Full-Board Blizzard Stage 01 Volumetric Vortex Emitter */}
      <mesh
        ref={vortexMeshRef}
        geometry={resources.vortexGeo}
        material={resources.vortexMat}
        visible={false}
        frustumCulled={false}
        renderOrder={17}
      />
      {Array.from({ length: MAX_WIND_RIBBONS }, (_, idx) => (
        <mesh
          key={`freeze-wind-ribbon-${idx}`}
          ref={(el) => { ribbonMeshRefs.current[idx] = el; }}
          geometry={resources.ribbonGeos[idx]}
          material={resources.ribbonMats[idx]}
          visible={false}
          frustumCulled={false}
          renderOrder={18}
        />
      ))}
      <points
        geometry={resources.pointsGeo}
        material={resources.pointsMat}
        frustumCulled={false}
        renderOrder={19}
      />
      <instancedMesh
        ref={shardsMeshRef}
        args={[resources.shardGeo, resources.shardMat, MAX_SHARDS]}
        visible={false}
        frustumCulled={false}
        renderOrder={18}
      />
    </group>
  );
};

// ============================================================================
// STAGE 04: CardFrostShell3D — Full-Plate (85-95%) Sculpted Ice Block Overlay
// ============================================================================

export interface CardFrostShell3DProps {
  instanceId: string;
  frozen: boolean;
}

const CardFrostShellInner: React.FC<{
  instanceId: string;
  frozen: boolean;
  initialProgress: number;
  onThawFinished: () => void;
}> = ({ instanceId, frozen, initialProgress, onThawFinished }) => {
  const { invalidate } = useThree();
  const progressRef = useRef(initialProgress);
  const thawRef = useRef(0);
  const finishedRef = useRef(false);
  const collarMatRef = useRef<THREE.MeshStandardMaterial | null>(null);

  const shellResources = useMemo(() => {
    const textures = acquireFreezeTextures(() => invalidate());
    const topGeo = new THREE.PlaneGeometry(CARD_WIDTH * 1.035, CARD_DEPTH * 1.035);
    const collarGeo = new THREE.BoxGeometry(
      CARD_WIDTH + 0.044,
      CARD_THICKNESS + 0.024,
      CARD_DEPTH + 0.044,
    );
    const seedUniforms = Array.from(
      { length: MAX_FROST_CONTACT_SEEDS },
      () => new THREE.Vector2(0.5, 0.5),
    );
    const topMat = new THREE.ShaderMaterial({
      vertexShader: CARD_FROST_SHELL_VERTEX,
      fragmentShader: CARD_FROST_SHELL_FRAGMENT,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      uniforms: {
        uFrostMap: { value: textures.frostMap },
        uFrostNormalMap: { value: textures.frostNormal },
        uTime: { value: 0 },
        uProgress: { value: initialProgress },
        uThaw: { value: 0 },
        uIntensity: { value: 1.0 },
        uSeedCount: { value: 0 },
        uSeeds: { value: seedUniforms },
      },
    });
    const collarMat = new THREE.MeshStandardMaterial({
      color: '#bae6fd',
      emissive: '#0284c7',
      emissiveIntensity: 0.75,
      roughness: 0.12,
      metalness: 0.14,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      toneMapped: false,
    });
    return { topGeo, collarGeo, topMat, collarMat, seedUniforms };
  }, [invalidate]);

  useEffect(() => {
    collarMatRef.current = shellResources.collarMat;
    return () => {
      shellResources.topGeo.dispose();
      shellResources.collarGeo.dispose();
      shellResources.topMat.dispose();
      shellResources.collarMat.dispose();
      releaseFreezeTextures();
    };
  }, [shellResources]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05) * vfxClock.getTimeScale(performance.now());
    const uniforms = shellResources.topMat.uniforms;

    // Pull live Stage 03 Sticky Contact Points (zero allocation)
    const contacts = getCardFreezeContacts(instanceId);
    if (contacts && contacts.seedCount > 0) {
      uniforms.uSeedCount.value = contacts.seedCount;
      for (let i = 0; i < contacts.seedCount; i += 1) {
        shellResources.seedUniforms[i].copy(contacts.seeds[i]);
      }
    }

    if (frozen) {
      finishedRef.current = false;
      thawRef.current = 0;
      // Full-plate ice growth completes over ~0.62s for punchy storm impact (instant if reduced motion)
      const rate = prefersReducedMotion() ? 10 : 1 / 0.62;
      progressRef.current = Math.min(1, progressRef.current + dt * rate);
    } else {
      // Crisp 0.28s shatter dissolve on unfreeze
      const thawRate = prefersReducedMotion() ? 10 : 1 / 0.28;
      thawRef.current = Math.min(1, thawRef.current + dt * thawRate);
      if (thawRef.current >= 1 && !finishedRef.current) {
        finishedRef.current = true;
        onThawFinished();
      }
    }

    const intensity = vfxClock.isReduceFlashes() ? 0.78 : 1.0;
    uniforms.uTime.value = state.clock.elapsedTime;
    uniforms.uProgress.value = progressRef.current;
    uniforms.uThaw.value = thawRef.current;
    uniforms.uIntensity.value = intensity;

    if (collarMatRef.current) {
      const collarAlpha = progressRef.current * (1 - thawRef.current) * 0.48 * intensity;
      collarMatRef.current.opacity = collarAlpha;
    }
  });

  return (
    <group name="card-frost-shell-3d">
      {/* Translucent beveled icy collar framing all 4 edges of the 3D card */}
      <mesh
        geometry={shellResources.collarGeo}
        material={shellResources.collarMat}
        position={[0, 0.006, 0]}
        renderOrder={16}
      />
      {/* Top Custom GLSL Frost Plate (frost-map.png + frost-normal.png, 85-95% coverage) */}
      <mesh
        geometry={shellResources.topGeo}
        material={shellResources.topMat}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, CARD_THICKNESS / 2 + 0.015, 0]}
        renderOrder={17}
      />
    </group>
  );
};

/**
 * Lazy-mounted Stage 04 Ice Block overlay on a 3D creature card.
 * Allocates zero materials on unfrozen cards; persists across idle frozen turns and
 * plays a 0.28s shatter dissolve before unmounting on thaw.
 */
export const CardFrostShell3D: React.FC<CardFrostShell3DProps> = ({ instanceId, frozen }) => {
  const [mounted, setMounted] = useState(frozen);
  const initialProgressRef = useRef(frozen ? 1 : 0);

  useEffect(() => {
    if (frozen) {
      if (!mounted) {
        initialProgressRef.current = 0;
        setMounted(true);
      }
    }
  }, [frozen, mounted]);

  if (!mounted) return null;

  return (
    <CardFrostShellInner
      instanceId={instanceId}
      frozen={frozen}
      initialProgress={initialProgressRef.current}
      onThawFinished={() => setMounted(false)}
    />
  );
};
