import React, { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  ARENA_DIORAMA_ASSETS,
  STONE_DIORAMA_PLACEMENTS,
  type ArenaDioramaAssetId,
  type ArenaDioramaPlacement,
} from './arenaDioramaRegistry';
import {
  clonePreparedArenaModel,
  loadArenaModel,
  type ClonedArenaModel,
} from './arenaModelLoader';
import { subscribeBiomeToy, type BiomeToyId } from './BiomeStage25D';
import type { ArenaBiome, ArenaFxQuality } from './FieldBiomeTerrain3D';

export interface SunlitTempleDiorama3DProps {
  dayFactorRef: MutableRefObject<number>;
  playerBiome: ArenaBiome;
  aiBiome: ArenaBiome;
  isFieldShifting: boolean;
  fxQuality: ArenaFxQuality;
}

interface MountedDioramaInstance {
  placement: ArenaDioramaPlacement;
  cloned: ClonedArenaModel;
  index: number;
}

const DAY_TINT = new THREE.Color('#ffffff');
const NIGHT_TINT = new THREE.Color('#b6c7e6');
const TMP_TINT = new THREE.Color();

export const SunlitTempleDiorama3D: React.FC<SunlitTempleDiorama3DProps> = ({
  dayFactorRef,
  playerBiome,
  aiBiome,
  isFieldShifting,
  fxQuality,
}) => {
  const active =
    playerBiome === 'STONE' &&
    aiBiome === 'STONE' &&
    !isFieldShifting &&
    fxQuality !== 'low';

  const [instances, setInstances] = useState<MountedDioramaInstance[]>([]);
  const groupRefs = useRef<Array<THREE.Group | null>>([]);
  const toyBoostUntilRef = useRef<Record<BiomeToyId, number>>({
    banner: 0,
    'wildflowers-left': 0,
    'wildflowers-right': 0,
    'column-right': 0,
  });

  const visiblePlacements = useMemo(() => {
    if (!active) return [];
    return STONE_DIORAMA_PLACEMENTS.filter(
      (placement) => fxQuality === 'high' || !placement.highFxOnly,
    );
  }, [active, fxQuality]);

  useEffect(() => {
    return subscribeBiomeToy((id) => {
      toyBoostUntilRef.current[id] = performance.now() + 1700;
    });
  }, []);

  useEffect(() => {
    if (!active || visiblePlacements.length === 0) {
      setInstances([]);
      return;
    }

    let cancelled = false;
    const mountedClones: ClonedArenaModel[] = [];

    const uniqueAssetIds = Array.from(
      new Set<ArenaDioramaAssetId>(visiblePlacements.map((p) => p.assetId)),
    );

    void Promise.all(
      uniqueAssetIds.map(async (id) => {
        const model = await loadArenaModel(ARENA_DIORAMA_ASSETS[id]);
        return [id, model] as const;
      }),
    ).then((entries) => {
      if (cancelled) return;

      const byId = new Map(entries);
      const nextInstances: MountedDioramaInstance[] = [];

      visiblePlacements.forEach((placement, index) => {
        const prepared = byId.get(placement.assetId);
        if (!prepared) return;

        const cloned = clonePreparedArenaModel(prepared);
        const canCastShadow = fxQuality === 'high' || !placement.smallProp;
        for (const mesh of cloned.meshes) {
          mesh.castShadow = canCastShadow;
          mesh.receiveShadow = true;
        }

        mountedClones.push(cloned);
        nextInstances.push({ placement, cloned, index });
      });

      setInstances(nextInstances);
    });

    return () => {
      cancelled = true;
      mountedClones.forEach((cloned) => cloned.dispose());
      setInstances([]);
    };
  }, [active, fxQuality, visiblePlacements]);

  useFrame(({ clock }, delta) => {
    if (!active || instances.length === 0) return;

    const t = clock.getElapsedTime();
    const df = dayFactorRef.current;
    const nightWeight = 1 - df;
    const now = performance.now();
    const clampedDelta = Math.min(delta, 0.08);

    TMP_TINT.copy(NIGHT_TINT).lerp(DAY_TINT, df);

    for (let i = 0; i < instances.length; i += 1) {
      const { placement, cloned, index } = instances[i];
      const group = groupRefs.current[i];

      const toyBoostUntil = placement.toyId
        ? toyBoostUntilRef.current[placement.toyId]
        : 0;
      const boostFactor =
        toyBoostUntil > now ? Math.min(1, (toyBoostUntil - now) / 1700) : 0;
      const boosted = boostFactor > 0;

      if (group) {
        if (placement.swayKind === 'banner') {
          const amp = boosted ? 0.08 : 0.022;
          const spd = boosted ? 5.2 : 1.7;
          group.rotation.z = placement.rotation[2] + Math.sin(t * spd + index) * amp;
          group.rotation.x =
            placement.rotation[0] + Math.cos(t * spd * 0.8 + index) * (amp * 0.5);
        } else if (placement.swayKind === 'foliage') {
          const amp = boosted ? 0.065 : 0.018;
          const spd = boosted ? 5.8 : 1.45;
          group.rotation.z =
            placement.rotation[2] + Math.sin(t * spd + index * 1.1) * amp;
          group.rotation.x =
            placement.rotation[0] + Math.cos(t * spd * 0.9 + index * 0.7) * (amp * 0.6);
        } else if (placement.swayKind === 'spin') {
          group.rotation.y += clampedDelta * (0.04 + boostFactor * 0.35);
        }
      }

      for (let m = 0; m < cloned.materials.length; m += 1) {
        const entry = cloned.materials[m];
        entry.material.color.copy(entry.baseColor).multiply(TMP_TINT);
      }

      for (let e = 0; e < cloned.emissiveMaterials.length; e += 1) {
        const entry = cloned.emissiveMaterials[e];
        entry.material.emissive.copy(entry.baseEmissive);
        const baseNightGlow = entry.hasAuthoredEmissive
          ? 0.42
          : entry.isNightLanternAccent
            ? 0.14
            : 0.0;
        entry.material.emissiveIntensity =
          THREE.MathUtils.lerp(0.0, baseNightGlow, nightWeight) +
          boostFactor * 0.45;
      }
    }
  });

  if (!active || instances.length === 0) {
    return null;
  }

  return (
    <group name="sunlit-temple-diorama-3d">
      {instances.map(({ placement, cloned }, idx) => (
        <group
          key={placement.key}
          name={`diorama-prop-${placement.key}`}
          ref={(el) => {
            groupRefs.current[idx] = el;
          }}
          position={placement.position}
          rotation={placement.rotation}
          scale={placement.scale}
        >
          <primitive object={cloned.scene} />
        </group>
      ))}
    </group>
  );
};
