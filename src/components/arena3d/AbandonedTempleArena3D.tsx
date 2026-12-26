import React, { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { ArenaFxQuality, ArenaTimeOfDay } from './FieldBiomeTerrain3D';
import {
  acquireCachedTempleArena,
  releaseCachedTempleArena,
  type TempleThemeId,
  type TempleTimeMode,
} from './TempleArenaManager';

export interface AbandonedTempleArena3DProps {
  timeOfDay: ArenaTimeOfDay;
  fxQuality: ArenaFxQuality;
  cinematic?: boolean;
  compactGpu?: boolean;
  themeId?: TempleThemeId;
  onArenaBuilt?: (stats: { buildMs: number; reused: boolean }) => void;
}

export const AbandonedTempleArena3D: React.FC<AbandonedTempleArena3DProps> = ({
  timeOfDay,
  fxQuality,
  cinematic,
  compactGpu = false,
  themeId,
  onArenaBuilt,
}) => {
  const { scene, camera, size } = useThree();
  const highFx = fxQuality === 'high' && !compactGpu;
  const resolvedCinematic = cinematic ?? highFx;
  const initialMode: TempleTimeMode = timeOfDay === 'DAY' ? 'day' : 'night';

  const acquired = useMemo(() => {
    const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
    const res = acquireCachedTempleArena({
      highFx,
      cinematic: resolvedCinematic,
      compactGpu,
      initialMode,
      themeId,
    });
    const buildMs = typeof performance !== 'undefined' ? performance.now() - t0 : 0;
    return { ...res, buildMs };
    // Re-acquire only when quality tier or active Theme Pack changes; Day/Night transitions smoothly
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [highFx, resolvedCinematic, compactGpu, themeId]);

  const { manager, reused, buildMs } = acquired;

  useEffect(() => {
    onArenaBuilt?.({ buildMs, reused });
  }, [buildMs, onArenaBuilt, reused]);

  useEffect(() => {
    const prevFog = scene.fog;
    scene.fog = manager.fog;
    manager.syncCamera(camera);
    return () => {
      if (scene.fog === manager.fog) {
        scene.fog = prevFog;
      }
      releaseCachedTempleArena(manager);
    };
  }, [manager, scene, camera]);

  useEffect(() => {
    manager.syncCamera(camera);
  }, [manager, camera, size.width, size.height]);

  useEffect(() => {
    const mode: TempleTimeMode = timeOfDay === 'DAY' ? 'day' : 'night';
    manager.setTimeOfDay(mode, 1.8);
  }, [manager, timeOfDay]);

  useFrame((state, delta) => {
    manager.update(delta, state.clock.elapsedTime, state.camera);
  });

  return <primitive object={manager.root} />;
};
