import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { ArenaBiome, ArenaFxQuality } from './FieldBiomeTerrain3D';

interface PropAnchor {
  x: number;
  z: number;
  rotY: number;
  scale: number;
  variant: 'corner' | 'flank';
}

const TOP_ANCHORS: PropAnchor[] = [
  { x: -6.1, z: -3.5, rotY: 0.4, scale: 1.18, variant: 'corner' },
  { x: 6.1, z: -3.5, rotY: -0.5, scale: 1.16, variant: 'corner' },
  { x: -5.8, z: -1.7, rotY: 1.1, scale: 1.12, variant: 'flank' },
  { x: 5.8, z: -1.7, rotY: -1.2, scale: 1.14, variant: 'flank' },
];

const BOTTOM_ANCHORS: PropAnchor[] = [
  { x: -6.1, z: 3.5, rotY: 2.3, scale: 1.16, variant: 'corner' },
  { x: 6.1, z: 3.5, rotY: -2.4, scale: 1.2, variant: 'corner' },
  { x: -5.8, z: 1.7, rotY: 0.7, scale: 1.12, variant: 'flank' },
  { x: 5.8, z: 1.7, rotY: -0.8, scale: 1.14, variant: 'flank' },
];

interface HalfFoliageProps {
  anchors: PropAnchor[];
  biome: ArenaBiome;
  dayFactorRef: React.MutableRefObject<number>;
  fxQuality: ArenaFxQuality;
}

const BiomeFoliageHalf: React.FC<HalfFoliageProps> = ({
  anchors,
  biome,
  dayFactorRef,
  fxQuality,
}) => {
  const animatedRefs = useRef<(THREE.Object3D | null)[]>([]);
  const castShadow = fxQuality === 'high';

  // Shared materials per half so we update colors cleanly in useFrame with zero allocations
  const mats = useMemo(() => {
    const rock = new THREE.MeshStandardMaterial({
      color: '#4a4542',
      roughness: 0.88,
      metalness: 0.08,
    });
    const wood = new THREE.MeshStandardMaterial({
      color: biome === 'NECROPOLIS' ? '#231d29' : '#4a3222',
      roughness: 0.9,
      metalness: 0.05,
    });
    const canopy = new THREE.MeshStandardMaterial({
      color: '#5f9438',
      emissive: '#f59e0b',
      emissiveIntensity: 0.14,
      roughness: 0.72,
      metalness: 0.05,
    });
    const canopyAlt = new THREE.MeshStandardMaterial({
      color: '#7ab044',
      emissive: '#84cc16',
      emissiveIntensity: 0.12,
      roughness: 0.7,
      metalness: 0.05,
    });
    const accent = new THREE.MeshStandardMaterial({
      color: '#d4a84f',
      emissive: '#f59e0b',
      emissiveIntensity: 0.65,
      roughness: 0.35,
      metalness: 0.4,
    });
    const stone = new THREE.MeshStandardMaterial({
      color:
        biome === 'SANCTUARY'
          ? '#ede9fe'
          : biome === 'CITADEL'
            ? '#c9a66b'
            : biome === 'VOLCANO'
              ? '#241c20'
              : '#57534e',
      roughness: biome === 'SANCTUARY' ? 0.35 : 0.78,
      metalness: biome === 'CHRONOS' ? 0.55 : 0.15,
    });
    const sand = new THREE.MeshStandardMaterial({
      color: '#d6be8a',
      roughness: 0.92,
      metalness: 0.02,
    });
    const brass = new THREE.MeshStandardMaterial({
      color: '#d97706',
      roughness: 0.28,
      metalness: 0.82,
    });

    return { rock, wood, canopy, canopyAlt, accent, stone, sand, brass };
  }, [biome]);

  useEffect(() => {
    return () => {
      Object.values(mats).forEach((m) => m.dispose());
    };
  }, [mats]);

  const colorTable = useMemo(
    () => ({
      canopyDay: new THREE.Color(biome === 'FOREST' ? '#4d8c37' : '#65983d'),
      canopyNight: new THREE.Color(biome === 'FOREST' ? '#5b21b6' : '#6d28d9'),
      canopyEmissiveDay: new THREE.Color('#d97706'),
      canopyEmissiveNight: new THREE.Color('#818cf8'),
      canopyAltDay: new THREE.Color(biome === 'FOREST' ? '#84cc16' : '#7eb046'),
      canopyAltNight: new THREE.Color(biome === 'FOREST' ? '#2dd4bf' : '#4f46e5'),
      canopyAltEmissiveDay: new THREE.Color('#a3e635'),
      canopyAltEmissiveNight: new THREE.Color('#a855f7'),
      rockDay: new THREE.Color(biome === 'VOLCANO' ? '#241b1e' : '#575049'),
      rockNight: new THREE.Color(biome === 'VOLCANO' ? '#171116' : '#262b42'),
      sandDay: new THREE.Color('#d6be8a'),
      sandNight: new THREE.Color('#475569'),
      stoneDay: new THREE.Color(
        biome === 'SANCTUARY' ? '#f1eef8' : biome === 'CITADEL' ? '#cca86e' : '#645e58',
      ),
      stoneNight: new THREE.Color(
        biome === 'SANCTUARY' ? '#6366f1' : biome === 'CITADEL' ? '#475569' : '#282f47',
      ),
      accentDay: new THREE.Color(
        biome === 'VOLCANO'
          ? '#ff5500'
          : biome === 'NECROPOLIS'
            ? '#a855f7'
            : biome === 'CHRONOS'
              ? '#fbbf24'
              : biome === 'SANCTUARY'
                ? '#fef08a'
                : biome === 'OCEAN'
                  ? '#2dd4bf'
                  : '#f59e0b',
      ),
      accentNight: new THREE.Color(
        biome === 'VOLCANO'
          ? '#ff3300'
          : biome === 'NECROPOLIS'
            ? '#c084fc'
            : biome === 'CHRONOS'
              ? '#38bdf8'
              : biome === 'SANCTUARY'
                ? '#c4b5fd'
                : biome === 'OCEAN'
                  ? '#38bdf8'
                  : '#818cf8',
      ),
    }),
    [biome],
  );

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const df = dayFactorRef.current;

    mats.canopy.color.lerpColors(colorTable.canopyNight, colorTable.canopyDay, df);
    mats.canopy.emissive.lerpColors(
      colorTable.canopyEmissiveNight,
      colorTable.canopyEmissiveDay,
      df,
    );
    mats.canopy.emissiveIntensity = THREE.MathUtils.lerp(0.45, 0.12, df);

    mats.canopyAlt.color.lerpColors(colorTable.canopyAltNight, colorTable.canopyAltDay, df);
    mats.canopyAlt.emissive.lerpColors(
      colorTable.canopyAltEmissiveNight,
      colorTable.canopyAltEmissiveDay,
      df,
    );
    mats.canopyAlt.emissiveIntensity = THREE.MathUtils.lerp(0.52, 0.14, df);

    mats.rock.color.lerpColors(colorTable.rockNight, colorTable.rockDay, df);
    mats.sand.color.lerpColors(colorTable.sandNight, colorTable.sandDay, df);
    mats.stone.color.lerpColors(colorTable.stoneNight, colorTable.stoneDay, df);

    mats.accent.color.lerpColors(colorTable.accentNight, colorTable.accentDay, df);
    mats.accent.emissive.lerpColors(colorTable.accentNight, colorTable.accentDay, df);
    mats.accent.emissiveIntensity =
      (biome === 'VOLCANO' || biome === 'NECROPOLIS' ? 1.15 : 0.78) + Math.sin(t * 2.5) * 0.16;

    // Biome-specific kinetic animations (palm sway, gear spin, floating rings, lantern bob)
    for (let i = 0; i < animatedRefs.current.length; i++) {
      const obj = animatedRefs.current[i];
      if (!obj) continue;
      if (biome === 'OCEAN') {
        obj.rotation.z = Math.sin(t * 1.45 + i * 1.3) * 0.075;
        obj.rotation.x = Math.cos(t * 1.1 + i * 0.9) * 0.04;
      } else if (biome === 'CHRONOS') {
        obj.rotation.y = t * (i % 2 === 0 ? 0.65 : -0.85);
        obj.rotation.z = Math.sin(t * 0.9 + i) * 0.18;
      } else if (biome === 'SANCTUARY') {
        obj.rotation.y = t * 0.55 + i;
        obj.position.y = 2.05 + Math.sin(t * 1.7 + i * 1.4) * 0.12;
      } else if (biome === 'NECROPOLIS') {
        obj.position.y = 1.45 + Math.sin(t * 2.1 + i * 1.7) * 0.09;
      } else {
        // Gentle breeze on tree canopies
        obj.rotation.z = Math.sin(t * 0.85 + i * 1.2) * 0.03;
      }
    }
  });

  const setAnimRef = (idx: number) => (el: THREE.Object3D | null) => {
    animatedRefs.current[idx] = el;
  };

  return (
    <group>
      {anchors.map((anchor, idx) => {
        const key = `${biome}-${idx}`;
        const isCorner = anchor.variant === 'corner';

        return (
          <group
            key={key}
            position={[anchor.x, -0.18, anchor.z]}
            rotation={[0, anchor.rotY, 0]}
            scale={anchor.scale}
          >
            {/* Base island / mound pedestal */}
            {biome === 'OCEAN' ? (
              <group>
                {/* Sculpted sandy/rocky 3D island */}
                <mesh position={[0, 0.02, 0]} material={mats.sand} receiveShadow={castShadow}>
                  <cylinderGeometry args={[1.15, 1.48, 0.34, 12]} />
                </mesh>
                <mesh
                  position={[-0.68, 0.1, 0.55]}
                  rotation={[0.2, 0.6, 0.1]}
                  material={mats.rock}
                  castShadow={castShadow}
                >
                  <dodecahedronGeometry args={[0.38, 0]} />
                </mesh>
                <mesh
                  position={[0.72, 0.08, -0.45]}
                  rotation={[-0.2, 1.2, 0.3]}
                  material={mats.rock}
                  castShadow={castShadow}
                >
                  <dodecahedronGeometry args={[0.32, 0]} />
                </mesh>
                {/* Tropical coastal bush */}
                <mesh position={[0.45, 0.34, 0.32]} material={mats.canopyAlt} castShadow={castShadow}>
                  <icosahedronGeometry args={[0.34, 1]} />
                </mesh>
                {/* Glowing sea-coral crystal */}
                <mesh position={[-0.42, 0.36, -0.42]} rotation={[0.2, 0.3, -0.25]} material={mats.accent}>
                  <octahedronGeometry args={[0.22, 0]} />
                </mesh>
                {/* Swaying 3D Palm Tree */}
                <group ref={setAnimRef(idx)} position={[0, 0.16, 0]}>
                  <mesh position={[0, 0.52, 0]} rotation={[0.08, 0, -0.09]} material={mats.wood} castShadow={castShadow}>
                    <cylinderGeometry args={[0.1, 0.15, 1.1, 7]} />
                  </mesh>
                  <mesh position={[0.11, 1.42, -0.06]} rotation={[0.14, 0, -0.16]} material={mats.wood} castShadow={castShadow}>
                    <cylinderGeometry args={[0.075, 0.1, 0.95, 7]} />
                  </mesh>
                  {/* Arching palm fronds */}
                  <group position={[0.21, 1.88, -0.12]}>
                    {[0, 1, 2, 3, 4, 5].map((f) => {
                      const angle = (f / 6) * Math.PI * 2;
                      return (
                        <group key={f} rotation={[0, angle, 0]}>
                          <mesh
                            position={[0.52, -0.06, 0]}
                            rotation={[0, 0, -0.42]}
                            scale={[1.2, 0.16, 0.36]}
                            material={f % 2 === 0 ? mats.canopy : mats.canopyAlt}
                            castShadow={castShadow}
                          >
                            <sphereGeometry args={[0.48, 8, 6]} />
                          </mesh>
                        </group>
                      );
                    })}
                  </group>
                </group>
              </group>
            ) : biome === 'VOLCANO' ? (
              <group>
                <mesh position={[0, 0.05, 0]} material={mats.rock} receiveShadow={castShadow}>
                  <cylinderGeometry args={[1.05, 1.38, 0.3, 8]} />
                </mesh>
                {/* Jagged charred basalt spires */}
                <mesh
                  position={[-0.18, 1.05, 0]}
                  rotation={[0.08, 0.2, 0.12]}
                  material={mats.stone}
                  castShadow={castShadow}
                >
                  <coneGeometry args={[0.42, 2.2, 6]} />
                </mesh>
                <mesh
                  position={[0.42, 0.72, 0.22]}
                  rotation={[-0.15, 0.5, -0.22]}
                  material={mats.stone}
                  castShadow={castShadow}
                >
                  <coneGeometry args={[0.3, 1.45, 6]} />
                </mesh>
                {/* Glowing magma crystals */}
                <mesh
                  ref={setAnimRef(idx)}
                  position={[-0.48, 0.58, 0.36]}
                  rotation={[0.3, 0.2, 0.35]}
                  material={mats.accent}
                >
                  <octahedronGeometry args={[0.28, 0]} />
                </mesh>
                <mesh position={[0.25, 0.42, -0.42]} rotation={[-0.25, 0.7, -0.2]} material={mats.accent}>
                  <octahedronGeometry args={[0.2, 0]} />
                </mesh>
              </group>
            ) : biome === 'CITADEL' ? (
              <group>
                <mesh position={[0, 0.06, 0]} material={mats.stone} receiveShadow={castShadow}>
                  <boxGeometry args={[1.7, 0.22, 1.5]} />
                </mesh>
                {/* Twin sandstone pillars (and arch lintel on corner anchors) */}
                <mesh position={[-0.48, 1.05, 0]} material={mats.stone} castShadow={castShadow}>
                  <cylinderGeometry args={[0.18, 0.22, 1.9, 10]} />
                </mesh>
                <mesh position={[0.48, 1.05, 0]} material={mats.stone} castShadow={castShadow}>
                  <cylinderGeometry args={[0.18, 0.22, 1.9, 10]} />
                </mesh>
                {isCorner && (
                  <mesh position={[0, 2.06, 0]} material={mats.stone} castShadow={castShadow}>
                    <boxGeometry args={[1.45, 0.24, 0.46]} />
                  </mesh>
                )}
                {/* Warm torch brazier */}
                <mesh position={[0, 0.45, 0.48]} material={mats.brass} castShadow={castShadow}>
                  <cylinderGeometry args={[0.16, 0.1, 0.6, 8]} />
                </mesh>
                <mesh ref={setAnimRef(idx)} position={[0, 0.88, 0.48]} material={mats.accent}>
                  <coneGeometry args={[0.14, 0.34, 6]} />
                </mesh>
              </group>
            ) : biome === 'SANCTUARY' ? (
              <group>
                <mesh position={[0, 0.06, 0]} material={mats.stone} receiveShadow={castShadow}>
                  <cylinderGeometry args={[1.05, 1.25, 0.22, 12]} />
                </mesh>
                {/* White-gold marble pillar */}
                <mesh position={[-0.36, 1.0, -0.15]} material={mats.stone} castShadow={castShadow}>
                  <cylinderGeometry args={[0.16, 0.2, 1.8, 12]} />
                </mesh>
                {/* Floating luminous halo ring */}
                <mesh ref={setAnimRef(idx)} position={[-0.36, 2.05, -0.15]} material={mats.accent}>
                  <torusGeometry args={[0.36, 0.04, 10, 24]} />
                </mesh>
                {/* Crystal-blossom tree */}
                <mesh position={[0.38, 0.65, 0.2]} material={mats.stone} castShadow={castShadow}>
                  <cylinderGeometry args={[0.08, 0.12, 1.1, 8]} />
                </mesh>
                <mesh position={[0.38, 1.32, 0.2]} material={mats.accent} castShadow={castShadow}>
                  <icosahedronGeometry args={[0.45, 0]} />
                </mesh>
              </group>
            ) : biome === 'NECROPOLIS' ? (
              <group>
                <mesh position={[0, 0.04, 0]} material={mats.rock} receiveShadow={castShadow}>
                  <cylinderGeometry args={[1.0, 1.25, 0.24, 9]} />
                </mesh>
                {/* Twisted dark deadwood tree */}
                <mesh position={[0, 0.72, 0]} rotation={[0.08, 0, -0.14]} material={mats.wood} castShadow={castShadow}>
                  <cylinderGeometry args={[0.1, 0.18, 1.35, 7]} />
                </mesh>
                <mesh position={[0.25, 1.48, 0.06]} rotation={[0.12, 0, -0.58]} material={mats.wood} castShadow={castShadow}>
                  <cylinderGeometry args={[0.05, 0.1, 0.85, 6]} />
                </mesh>
                <mesh position={[-0.24, 1.35, -0.1]} rotation={[-0.18, 0, 0.62]} material={mats.wood} castShadow={castShadow}>
                  <cylinderGeometry args={[0.04, 0.09, 0.78, 6]} />
                </mesh>
                {/* Glowing purple soul lantern */}
                <mesh ref={setAnimRef(idx)} position={[0.52, 1.45, 0.14]} material={mats.accent}>
                  <octahedronGeometry args={[0.18, 0]} />
                </mesh>
                {isCorner && (
                  <mesh position={[-0.52, 0.56, 0.38]} rotation={[0, 0.2, 0.08]} material={mats.stone} castShadow={castShadow}>
                    <boxGeometry args={[0.28, 0.88, 0.16]} />
                  </mesh>
                )}
              </group>
            ) : biome === 'CHRONOS' ? (
              <group>
                <mesh position={[0, 0.05, 0]} material={mats.stone} receiveShadow={castShadow}>
                  <cylinderGeometry args={[1.05, 1.25, 0.22, 8]} />
                </mesh>
                {/* Hourglass obelisk */}
                <mesh position={[0, 0.55, 0]} material={mats.brass} castShadow={castShadow}>
                  <coneGeometry args={[0.32, 0.75, 6]} />
                </mesh>
                <mesh position={[0, 1.28, 0]} rotation={[Math.PI, 0, 0]} material={mats.brass} castShadow={castShadow}>
                  <coneGeometry args={[0.32, 0.75, 6]} />
                </mesh>
                <mesh position={[0, 0.92, 0]} material={mats.accent}>
                  <octahedronGeometry args={[0.2, 0]} />
                </mesh>
                {/* Floating rotating brass gear ring */}
                <mesh ref={setAnimRef(idx)} position={[0, 1.78, 0]} material={mats.brass}>
                  <torusGeometry args={[0.52, 0.06, 6, 16]} />
                </mesh>
                {/* Temporal shard */}
                <mesh position={[0.56, 0.72, 0.34]} rotation={[0.2, 0.4, -0.3]} material={mats.accent}>
                  <octahedronGeometry args={[0.18, 0]} />
                </mesh>
              </group>
            ) : (
              /* STONE (Default) & FOREST: Lush stylized 3D trees, bushes, boulders & magical foliage */
              <group>
                {/* Mossy earth/stone base */}
                <mesh position={[0, 0.04, 0]} material={mats.rock} receiveShadow={castShadow}>
                  <cylinderGeometry args={[1.08, 1.38, 0.26, 10]} />
                </mesh>
                <mesh
                  position={[-0.6, 0.22, 0.48]}
                  rotation={[0.2, 0.5, 0.1]}
                  material={mats.rock}
                  castShadow={castShadow}
                >
                  <dodecahedronGeometry args={[0.32, 0]} />
                </mesh>

                {/* Primary Stylized Tree */}
                <mesh position={[0, 0.72, 0]} material={mats.wood} castShadow={castShadow}>
                  <cylinderGeometry args={[0.11, 0.19, 1.25, 8]} />
                </mesh>
                <group ref={setAnimRef(idx)} position={[0, 1.52, 0]}>
                  <mesh position={[0, 0.12, 0]} material={mats.canopy} castShadow={castShadow}>
                    <icosahedronGeometry args={[isCorner || biome === 'FOREST' ? 0.72 : 0.62, 1]} />
                  </mesh>
                  <mesh position={[-0.36, -0.14, 0.22]} material={mats.canopyAlt} castShadow={castShadow}>
                    <icosahedronGeometry args={[0.45, 1]} />
                  </mesh>
                  <mesh position={[0.38, -0.1, -0.16]} material={mats.canopyAlt} castShadow={castShadow}>
                    <icosahedronGeometry args={[0.48, 1]} />
                  </mesh>
                  <mesh position={[0.05, 0.52, -0.05]} material={mats.canopy} castShadow={castShadow}>
                    <icosahedronGeometry args={[0.42, 1]} />
                  </mesh>
                </group>

                {/* Secondary Bush / Smaller Tree */}
                <mesh position={[0.62, 0.36, 0.38]} material={mats.canopyAlt} castShadow={castShadow}>
                  <icosahedronGeometry args={[0.34, 1]} />
                </mesh>
                {(isCorner || biome === 'FOREST') && (
                  <>
                    <mesh position={[-0.58, 0.42, -0.35]} material={mats.canopy} castShadow={castShadow}>
                      <icosahedronGeometry args={[0.38, 1]} />
                    </mesh>
                    {/* Glowing forest lantern / spirit mushroom */}
                    <mesh position={[0.35, 0.28, -0.45]} material={mats.accent}>
                      <sphereGeometry args={[0.11, 8, 8]} />
                    </mesh>
                  </>
                )}
              </group>
            )}
          </group>
        );
      })}
    </group>
  );
};

interface ArenaFoliage3DProps {
  dayFactorRef: React.MutableRefObject<number>;
  playerBiome: ArenaBiome;
  aiBiome: ArenaBiome;
  fxQuality: ArenaFxQuality;
}

export const ArenaFoliage3D: React.FC<ArenaFoliage3DProps> = ({
  dayFactorRef,
  playerBiome,
  aiBiome,
  fxQuality,
}) => {
  return (
    <group>
      {/* Top half (z < 0) renders aiBiome perimeter props */}
      <BiomeFoliageHalf
        anchors={TOP_ANCHORS}
        biome={aiBiome}
        dayFactorRef={dayFactorRef}
        fxQuality={fxQuality}
      />
      {/* Bottom half (z > 0) renders playerBiome perimeter props */}
      <BiomeFoliageHalf
        anchors={BOTTOM_ANCHORS}
        biome={playerBiome}
        dayFactorRef={dayFactorRef}
        fxQuality={fxQuality}
      />
    </group>
  );
};
