import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { createPainterlyTexture, PAINTERLY_ARENA_URLS } from './painterlyAssets';
import type { ArenaBiome, ArenaFxQuality } from './FieldBiomeTerrain3D';

type Half = -1 | 1;

interface CastlePlacement {
  id: string;
  x: number;
  y: number;
  z: number;
  size: number;
  yaw: number;
  phase: number;
  flip?: boolean;
}

const CASTLE_PLACEMENTS: Record<Half, readonly CastlePlacement[]> = {
  [-1]: [
    { id: 'sky-castle-ul', x: -9.6, y: -0.45, z: -5.65, size: 3.25, yaw: 0.24, phase: 0.4 },
    { id: 'sky-castle-ur', x: 9.7, y: -0.35, z: -5.55, size: 3.35, yaw: -0.24, phase: 1.9, flip: true },
    { id: 'sky-castle-rmid', x: 11.6, y: -0.75, z: -2.5, size: 2.35, yaw: -0.38, phase: 3.2 },
  ],
  [1]: [
    { id: 'sky-castle-ll', x: -10.4, y: -0.85, z: 3.6, size: 2.45, yaw: 0.34, phase: 1.2, flip: true },
    { id: 'sky-castle-lr', x: 10.4, y: -0.80, z: 3.6, size: 2.45, yaw: -0.34, phase: 2.7 },
  ],
};

interface ShrinePlacement {
  id: string;
  x: number;
  y: number;
  z: number;
  size: number;
  yaw: number;
  phase: number;
  flip?: boolean;
}

const SHRINE_PLACEMENTS: Record<Half, readonly ShrinePlacement[]> = {
  [-1]: [
    { id: 'shrine-ul', x: -6.45, y: 0.34, z: -3.55, size: 1.42, yaw: 0.42, phase: 0.3 },
    { id: 'shrine-ur', x: 6.45, y: 0.34, z: -3.55, size: 1.42, yaw: -0.42, phase: 1.7, flip: true },
  ],
  [1]: [
    { id: 'shrine-ll', x: -6.45, y: 0.32, z: 3.55, size: 1.38, yaw: 0.40, phase: 2.4 },
    { id: 'shrine-lr', x: 6.45, y: 0.32, z: 3.55, size: 1.38, yaw: -0.40, phase: 0.9, flip: true },
  ],
};

interface SkyTreePlacement {
  id: string;
  x: number;
  y: number;
  z: number;
  scale: number;
  yaw: number;
  phase: number;
  flip?: boolean;
}

const TREE_PLACEMENTS: Record<Half, readonly SkyTreePlacement[]> = {
  [-1]: [
    { id: 'sky-tree-ml', x: -6.85, y: 0.24, z: -2.75, scale: 1.46, yaw: 0.28, phase: 0.6 },
    { id: 'sky-tree-ul', x: -6.75, y: 0.28, z: -3.95, scale: 1.56, yaw: 0.40, phase: 1.8, flip: true },
    { id: 'sky-tree-ur', x: 6.82, y: 0.26, z: -3.92, scale: 1.54, yaw: -0.38, phase: 2.9, flip: true },
  ],
  [1]: [
    { id: 'sky-tree-ll-mid', x: -6.85, y: 0.24, z: 2.55, scale: 1.44, yaw: 0.24, phase: 1.1 },
    { id: 'sky-tree-bl', x: -6.65, y: 0.28, z: 3.85, scale: 1.54, yaw: 0.34, phase: 2.2, flip: true },
    { id: 'sky-tree-br', x: 6.72, y: 0.26, z: 3.82, scale: 1.52, yaw: -0.34, phase: 0.4 },
  ],
};

interface CloudWispPlacement {
  id: string;
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  phase: number;
  speed: number;
}

// Soft cloud banks tucking directly around the rough outer stone skirt & cliff undersides
const CLOUD_WISP_PLACEMENTS: Record<Half, readonly CloudWispPlacement[]> = {
  [-1]: [
    { id: 'wisp-top-l', x: -4.8, y: -0.45, z: -4.65, width: 5.2, height: 2.6, phase: 0.2, speed: 0.12 },
    { id: 'wisp-top-c', x: 0.0,  y: -0.48, z: -4.75, width: 5.8, height: 2.7, phase: 1.4, speed: -0.10 },
    { id: 'wisp-top-r', x: 4.9,  y: -0.45, z: -4.65, width: 5.2, height: 2.6, phase: 2.6, speed: 0.11 },
    { id: 'wisp-flk-ul', x: -7.1, y: -0.40, z: -2.2, width: 4.4, height: 2.4, phase: 3.4, speed: 0.14 },
    { id: 'wisp-flk-ur', x: 7.2,  y: -0.42, z: -3.2, width: 4.4, height: 2.4, phase: 4.5, speed: -0.13 },
  ],
  [1]: [
    { id: 'wisp-bot-l', x: -5.0, y: -0.42, z: 4.55, width: 5.4, height: 2.6, phase: 0.8, speed: 0.11 },
    { id: 'wisp-bot-cl', x: -1.7, y: -0.46, z: 4.68, width: 5.2, height: 2.5, phase: 2.0, speed: -0.09 },
    { id: 'wisp-bot-cr', x: 1.8,  y: -0.46, z: 4.68, width: 5.2, height: 2.5, phase: 3.1, speed: 0.10 },
    { id: 'wisp-bot-r', x: 5.0,  y: -0.42, z: 4.55, width: 5.4, height: 2.6, phase: 4.2, speed: -0.11 },
    { id: 'wisp-flk-ll', x: -7.1, y: -0.38, z: 2.3, width: 4.4, height: 2.4, phase: 5.1, speed: 0.13 },
    { id: 'wisp-flk-lr', x: 7.2,  y: -0.42, z: 3.2, width: 4.4, height: 2.4, phase: 1.7, speed: -0.12 },
  ],
};

const BIOME_CASTLE_TINTS: Record<ArenaBiome, { day: string; night: string }> = {
  STONE:      { day: '#ffffff', night: '#edf2ff' },
  FOREST:     { day: '#d8f5d6', night: '#8ce6c8' },
  CITADEL:    { day: '#fff2cf', night: '#b8c4f0' },
  SANCTUARY:  { day: '#ffffff', night: '#dde2ff' },
  NECROPOLIS: { day: '#d4bdf0', night: '#a687e6' },
  CHRONOS:    { day: '#dfeeff', night: '#94c9ff' },
  OCEAN:      { day: '#ffffff', night: '#edf2ff' },
  VOLCANO:    { day: '#ffffff', night: '#edf2ff' },
};

function createCloudWispTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const puffs: ReadonlyArray<[number, number, number, number]> = [
      [68, 72, 46, 0.58],
      [128, 58, 58, 0.78],
      [188, 72, 46, 0.58],
      [96, 76, 44, 0.54],
      [160, 76, 44, 0.54],
      [128, 80, 50, 0.45],
    ];
    for (const [cx, cy, r, a] of puffs) {
      const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
      g.addColorStop(0, `rgba(255, 255, 255, ${a})`);
      g.addColorStop(0.45, `rgba(255, 255, 255, ${a * 0.52})`);
      g.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 128);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWaterfallMistTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.2, 'rgba(220,245,255,0.62)');
    grad.addColorStop(0.55, 'rgba(255,255,255,0.75)');
    grad.addColorStop(0.85, 'rgba(200,235,255,0.38)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    for (let s = 0; s < 5; s += 1) {
      const x = 10 + s * 10;
      ctx.fillRect(x, 0, 5, 128);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createDomedBillboardGeometry(): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(1, 1, 4, 4);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const r2 = Math.min(1, 3.6 * (x * x + y * y));
    pos.setZ(i, (1 - r2) * 0.12);
  }
  geo.computeVertexNormals();
  return geo;
}

export interface SkySanctuary25DPropsInput {
  half: Half;
  dayFactorRef: MutableRefObject<number>;
  fxQuality: ArenaFxQuality;
  biome: ArenaBiome;
  skyOnly?: boolean;
}

export function SkySanctuary25DProps({
  half,
  dayFactorRef,
  fxQuality,
  biome,
  skyOnly = false,
}: SkySanctuary25DPropsInput) {
  const isStarter = !skyOnly && biome === 'STONE';
  const castleTintSpec = BIOME_CASTLE_TINTS[biome];

  const textures = useMemo(
    () => ({
      skyCastleDay: createPainterlyTexture(PAINTERLY_ARENA_URLS.skyCastleDay, { anisotropy: 4 }),
      skyCastleNight: createPainterlyTexture(PAINTERLY_ARENA_URLS.skyCastleNight, { anisotropy: 4 }),
      monumentDay: isStarter
        ? createPainterlyTexture(PAINTERLY_ARENA_URLS.monumentDayStatue, { anisotropy: 4 })
        : null,
      monumentNight: isStarter
        ? createPainterlyTexture(PAINTERLY_ARENA_URLS.monumentNightCrystal, { anisotropy: 4 })
        : null,
      treeDay: isStarter
        ? createPainterlyTexture(PAINTERLY_ARENA_URLS.treeDaySanctuary, { anisotropy: 4 })
        : null,
      treeNight: isStarter
        ? createPainterlyTexture(PAINTERLY_ARENA_URLS.treeNightArcane, { anisotropy: 4 })
        : null,
    }),
    [isStarter],
  );
  const cloudWispTex = useMemo(createCloudWispTexture, []);
  const waterfallMistTex = useMemo(createWaterfallMistTexture, []);
  const domedGeo = useMemo(createDomedBillboardGeometry, []);

  // Parent-group & material refs ONLY (never mutate leaf mesh transform/visibility directly)
  const castleBobRefs = useRef<Array<THREE.Group | null>>([]);
  const castleDayGroupRefs = useRef<Array<THREE.Group | null>>([]);
  const castleNightGroupRefs = useRef<Array<THREE.Group | null>>([]);
  const castleDayMatRefs = useRef<Array<THREE.MeshBasicMaterial | null>>([]);
  const castleNightMatRefs = useRef<Array<THREE.MeshBasicMaterial | null>>([]);
  const mistMatRefs = useRef<Array<THREE.MeshBasicMaterial | null>>([]);

  const shrineDayGroupRefs = useRef<Array<THREE.Group | null>>([]);
  const shrineNightGroupRefs = useRef<Array<THREE.Group | null>>([]);
  const shrineDayMatRefs = useRef<Array<THREE.MeshStandardMaterial | null>>([]);
  const shrineNightMatRefs = useRef<Array<THREE.MeshStandardMaterial | null>>([]);
  const shrineHaloMatRefs = useRef<Array<THREE.MeshBasicMaterial | null>>([]);

  const treeSwayRefs = useRef<Array<THREE.Group | null>>([]);
  const treeDayGroupRefs = useRef<Array<THREE.Group | null>>([]);
  const treeNightGroupRefs = useRef<Array<THREE.Group | null>>([]);
  const treeDayMatRefs = useRef<Array<Array<THREE.MeshStandardMaterial | null>>>([]);
  const treeNightMatRefs = useRef<Array<Array<THREE.MeshStandardMaterial | null>>>([]);

  const wispGroupRefs = useRef<Array<THREE.Group | null>>([]);
  const wispMatRefs = useRef<Array<THREE.MeshBasicMaterial | null>>([]);

  const palette = useMemo(
    () => ({
      castleDayTint: new THREE.Color(castleTintSpec.day),
      castleNightTint: new THREE.Color(castleTintSpec.night),
      mistDay: new THREE.Color('#e0f4ff'),
      mistNight: new THREE.Color('#96a8ff'),
      shrineHaloDay: new THREE.Color('#ffd35c'),
      shrineHaloNight: new THREE.Color('#b86bff'),
      wispDay: new THREE.Color('#ffffff'),
      wispNight: new THREE.Color('#6f87cc'),
    }),
    [castleTintSpec],
  );

  useEffect(() => {
    return () => {
      textures.skyCastleDay.dispose();
      textures.skyCastleNight.dispose();
      textures.monumentDay?.dispose();
      textures.monumentNight?.dispose();
      textures.treeDay?.dispose();
      textures.treeNight?.dispose();
    };
  }, [textures]);

  useEffect(() => {
    return () => {
      cloudWispTex.dispose();
      waterfallMistTex.dispose();
      domedGeo.dispose();
    };
  }, [cloudWispTex, waterfallMistTex, domedGeo]);

  const castles = CASTLE_PLACEMENTS[half];
  const shrines = SHRINE_PLACEMENTS[half];
  const trees = TREE_PLACEMENTS[half];
  const wisps = CLOUD_WISP_PLACEMENTS[half];

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const df = dayFactorRef.current;
    const nightWeight = 1 - df;
    const allowMotion = fxQuality !== 'low';

    const dayAlpha = THREE.MathUtils.smoothstep(df, 0.08, 0.72);
    const nightAlpha = THREE.MathUtils.smoothstep(nightWeight, 0.08, 0.72);

    if (allowMotion) {
      waterfallMistTex.offset.y = (t * 0.42) % 1;
    }

    // 1. Distant floating sky-castles
    castles.forEach((castle, idx) => {
      const bob = castleBobRefs.current[idx];
      if (bob) {
        bob.position.y = allowMotion ? castle.y + Math.sin(t * 0.68 + castle.phase) * 0.14 : castle.y;
      }
      const dGrp = castleDayGroupRefs.current[idx];
      const nGrp = castleNightGroupRefs.current[idx];
      if (dGrp) dGrp.visible = dayAlpha > 0.02;
      if (nGrp) nGrp.visible = nightAlpha > 0.02;

      const dMat = castleDayMatRefs.current[idx];
      const nMat = castleNightMatRefs.current[idx];
      if (dMat) {
        dMat.opacity = dayAlpha * 0.96;
        dMat.color.copy(palette.castleDayTint);
      }
      if (nMat) {
        nMat.opacity = nightAlpha * 0.96;
        nMat.color.copy(palette.castleNightTint);
      }
      const mMat = mistMatRefs.current[idx];
      if (mMat) {
        mMat.color.lerpColors(palette.mistNight, palette.mistDay, df);
        mMat.opacity = allowMotion ? 0.34 + 0.10 * Math.sin(t * 1.6 + castle.phase) : 0.34;
      }
    });

    // 2. Corner 2.5D Shrines
    if (isStarter) {
      shrines.forEach((shrine, idx) => {
        const dGrp = shrineDayGroupRefs.current[idx];
        const nGrp = shrineNightGroupRefs.current[idx];
        if (dGrp) dGrp.visible = dayAlpha > 0.02;
        if (nGrp) nGrp.visible = nightAlpha > 0.02;

        const dMat = shrineDayMatRefs.current[idx];
        const nMat = shrineNightMatRefs.current[idx];
        const pulse = allowMotion ? 0.88 + 0.12 * Math.sin(t * 2.0 + shrine.phase) : 1;
        if (dMat) {
          dMat.opacity = dayAlpha;
          dMat.emissiveIntensity = 0.24 * dayAlpha * pulse;
        }
        if (nMat) {
          nMat.opacity = nightAlpha;
          nMat.emissiveIntensity = 0.56 * nightAlpha * pulse;
        }
        const halo = shrineHaloMatRefs.current[idx];
        if (halo) {
          halo.color.lerpColors(palette.shrineHaloNight, palette.shrineHaloDay, df);
          halo.opacity = (0.34 + nightAlpha * 0.22) * pulse;
        }
      });

      // 3. 2.5D Sanctuary & Arcane Trees
      trees.forEach((tree, idx) => {
        const sway = treeSwayRefs.current[idx];
        if (sway) {
          sway.rotation.z = allowMotion ? Math.sin(t * 0.92 + tree.phase) * 0.022 : 0;
          sway.rotation.x = allowMotion ? Math.cos(t * 0.74 + tree.phase) * 0.010 : 0;
        }
        const dGrp = treeDayGroupRefs.current[idx];
        const nGrp = treeNightGroupRefs.current[idx];
        if (dGrp) dGrp.visible = dayAlpha > 0.02;
        if (nGrp) nGrp.visible = nightAlpha > 0.02;

        const dMats = treeDayMatRefs.current[idx];
        const nMats = treeNightMatRefs.current[idx];
        dMats?.forEach((mat) => {
          if (!mat) return;
          mat.opacity = dayAlpha;
          mat.emissiveIntensity = 0.14 * dayAlpha;
        });
        nMats?.forEach((mat) => {
          if (!mat) return;
          mat.opacity = nightAlpha;
          mat.emissiveIntensity = 0.44 * nightAlpha;
        });
      });
    }

    // 4. Drifting Edge-Veiling Cloud Banks
    wisps.forEach((wisp, idx) => {
      const grp = wispGroupRefs.current[idx];
      if (grp) {
        grp.position.x = allowMotion ? wisp.x + Math.sin(t * wisp.speed + wisp.phase) * 0.42 : wisp.x;
      }
      const mat = wispMatRefs.current[idx];
      if (mat) {
        mat.color.lerpColors(palette.wispNight, palette.wispDay, df);
        mat.opacity = 0.62 + dayAlpha * 0.24;
      }
    });
  });

  return (
    <group name={`sky-sanctuary-25d-${half}-${biome.toLowerCase()}`}>
      {/* Distant Floating Sky-Castles + Cascading Waterfall Mist */}
      {castles.map((castle, idx) => (
        <group
          key={castle.id}
          ref={(el) => {
            castleBobRefs.current[idx] = el;
          }}
          position={[castle.x, castle.y, castle.z]}
        >
          <group rotation={[-0.46, castle.yaw, 0]} scale={[castle.flip ? -1 : 1, 1, 1]}>
            <group
              ref={(el) => {
                castleDayGroupRefs.current[idx] = el;
              }}
            >
              <mesh>
                <planeGeometry args={[castle.size, castle.size]} />
                <meshBasicMaterial
                  ref={(el) => {
                    castleDayMatRefs.current[idx] = el;
                  }}
                  map={textures.skyCastleDay}
                  transparent
                  alphaTest={0.08}
                  depthWrite={false}
                />
              </mesh>
            </group>

            <group
              ref={(el) => {
                castleNightGroupRefs.current[idx] = el;
              }}
            >
              <mesh position={[0, 0, -0.02]}>
                <planeGeometry args={[castle.size, castle.size]} />
                <meshBasicMaterial
                  ref={(el) => {
                    castleNightMatRefs.current[idx] = el;
                  }}
                  map={textures.skyCastleNight}
                  transparent
                  alphaTest={0.08}
                  depthWrite={false}
                />
              </mesh>
            </group>

            {/* Waterfall shimmer ribbon below the floating rock island */}
            <mesh position={[0.12, -castle.size * 0.34, 0.04]}>
              <planeGeometry args={[castle.size * 0.36, castle.size * 0.46]} />
              <meshBasicMaterial
                ref={(el) => {
                  mistMatRefs.current[idx] = el;
                }}
                map={waterfallMistTex}
                transparent
                opacity={0.38}
                depthWrite={false}
                blending={THREE.AdditiveBlending}
              />
            </mesh>
          </group>
        </group>
      ))}

      {/* 2.5D Corner Sanctuary Shrines (STONE Starter Arena only) */}
      {isStarter &&
        textures.monumentDay &&
        textures.monumentNight &&
        shrines.map((shrine, idx) => (
          <group key={shrine.id} position={[shrine.x, shrine.y, shrine.z]}>
            <group rotation={[-0.52, shrine.yaw, 0]} scale={[shrine.flip ? -1 : 1, 1, 1]}>
              <group
                ref={(el) => {
                  shrineDayGroupRefs.current[idx] = el;
                }}
              >
                <mesh>
                  <planeGeometry args={[shrine.size, shrine.size]} />
                  <meshStandardMaterial
                    ref={(el) => {
                      shrineDayMatRefs.current[idx] = el;
                    }}
                    map={textures.monumentDay!}
                    emissiveMap={textures.monumentDay!}
                    emissive="#ffcf6b"
                    emissiveIntensity={0.24}
                    roughness={0.78}
                    transparent
                    alphaTest={0.1}
                    side={THREE.DoubleSide}
                  />
                </mesh>
              </group>

              <group
                ref={(el) => {
                  shrineNightGroupRefs.current[idx] = el;
                }}
              >
                <mesh position={[0, 0, -0.01]}>
                  <planeGeometry args={[shrine.size, shrine.size]} />
                  <meshStandardMaterial
                    ref={(el) => {
                      shrineNightMatRefs.current[idx] = el;
                    }}
                    map={textures.monumentNight!}
                    emissiveMap={textures.monumentNight!}
                    emissive="#a855f7"
                    emissiveIntensity={0.56}
                    roughness={0.78}
                    transparent
                    alphaTest={0.1}
                    side={THREE.DoubleSide}
                  />
                </mesh>
              </group>

              <mesh position={[0, 0.14, 0.05]}>
                <planeGeometry args={[shrine.size * 0.95, shrine.size * 0.95]} />
                <meshBasicMaterial
                  ref={(el) => {
                    shrineHaloMatRefs.current[idx] = el;
                  }}
                  map={cloudWispTex}
                  color="#ffd35c"
                  transparent
                  opacity={0.34}
                  depthWrite={false}
                  blending={THREE.AdditiveBlending}
                />
              </mesh>
            </group>
          </group>
        ))}

      {/* 2.5D Painterly Sanctuary & Arcane Trees (STONE Starter Arena only) */}
      {isStarter &&
        textures.treeDay &&
        textures.treeNight &&
        trees.map((tree, idx) => {
          const cards: ReadonlyArray<{ dx: number; dz: number; yawOffset: number; tint: string }> = [
            { dx: 0, dz: 0, yawOffset: 0, tint: '#ffffff' },
            { dx: 0.05, dz: -0.14, yawOffset: 0.42, tint: '#dde2ef' },
          ];
          return (
            <group key={tree.id} position={[tree.x, tree.y, tree.z]}>
              <group
                ref={(el) => {
                  treeSwayRefs.current[idx] = el;
                }}
                rotation-y={tree.yaw}
                scale={[tree.scale * (tree.flip ? -1 : 1), tree.scale, tree.scale]}
              >
                <group
                  ref={(el) => {
                    treeDayGroupRefs.current[idx] = el;
                  }}
                >
                  {cards.map((card, cIdx) => (
                    <mesh
                      key={`${tree.id}-day-${cIdx}`}
                      geometry={domedGeo}
                      position={[card.dx, 0, card.dz]}
                      rotation={[-0.56, card.yawOffset, 0]}
                    >
                      <meshStandardMaterial
                        ref={(el) => {
                          if (!treeDayMatRefs.current[idx]) treeDayMatRefs.current[idx] = [];
                          treeDayMatRefs.current[idx][cIdx] = el;
                        }}
                        map={textures.treeDay!}
                        emissiveMap={textures.treeDay!}
                        emissive="#d6b86b"
                        emissiveIntensity={0.14}
                        color={card.tint}
                        roughness={0.88}
                        transparent
                        alphaTest={0.14}
                        side={THREE.DoubleSide}
                      />
                    </mesh>
                  ))}
                </group>

                <group
                  ref={(el) => {
                    treeNightGroupRefs.current[idx] = el;
                  }}
                >
                  {cards.map((card, cIdx) => (
                    <mesh
                      key={`${tree.id}-night-${cIdx}`}
                      geometry={domedGeo}
                      position={[card.dx, 0, card.dz - 0.01]}
                      rotation={[-0.56, card.yawOffset, 0]}
                    >
                      <meshStandardMaterial
                        ref={(el) => {
                          if (!treeNightMatRefs.current[idx]) treeNightMatRefs.current[idx] = [];
                          treeNightMatRefs.current[idx][cIdx] = el;
                        }}
                        map={textures.treeNight!}
                        emissiveMap={textures.treeNight!}
                        emissive="#a855f7"
                        emissiveIntensity={0.44}
                        color={card.tint}
                        roughness={0.88}
                        transparent
                        alphaTest={0.14}
                        side={THREE.DoubleSide}
                      />
                    </mesh>
                  ))}
                </group>
              </group>
            </group>
          );
        })}

      {/* Drifting Foreground Cloud Wisps around outer terrace flanks */}
      {wisps.map((wisp, idx) => (
        <group
          key={wisp.id}
          ref={(el) => {
            wispGroupRefs.current[idx] = el;
          }}
          position={[wisp.x, wisp.y, wisp.z]}
        >
          <mesh rotation={[-0.85, 0, 0]}>
            <planeGeometry args={[wisp.width, wisp.height]} />
            <meshBasicMaterial
              ref={(el) => {
                wispMatRefs.current[idx] = el;
              }}
              map={cloudWispTex}
              color="#fff7e8"
              transparent
              opacity={0.5}
              depthWrite={false}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}
