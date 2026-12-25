import React, { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { ArenaFxQuality, ArenaTimeOfDay } from './FieldBiomeTerrain3D';
import {
  createTempleArena,
  type TempleThemeId,
  type TempleTimeMode,
} from './TempleArenaManager';

export interface AbandonedTempleArena3DProps {
  timeOfDay: ArenaTimeOfDay;
  fxQuality: ArenaFxQuality;
  cinematic?: boolean;
  compactGpu?: boolean;
  themeId?: TempleThemeId;
}

export const AbandonedTempleArena3D: React.FC<AbandonedTempleArena3DProps> = ({
  timeOfDay,
  fxQuality,
  cinematic,
  compactGpu = false,
  themeId,
}) => {
  const { scene, camera, size } = useThree();
  const highFx = fxQuality === 'high' && !compactGpu;
  const resolvedCinematic = cinematic ?? highFx;
  const initialMode: TempleTimeMode = timeOfDay === 'DAY' ? 'day' : 'night';

  const manager = useMemo(
    () =>
      createTempleArena({
        highFx,
        cinematic: resolvedCinematic,
        compactGpu,
        initialMode,
        themeId,
      }),
    // Re-create only when quality tier or active Theme Pack changes; Day/Night transitions smoothly
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [highFx, resolvedCinematic, compactGpu, themeId],
  );

  useEffect(() => {
    const prevFog = scene.fog;
    scene.fog = manager.fog;
    manager.syncCamera(camera);
    return () => {
      if (scene.fog === manager.fog) {
        scene.fog = prevFog;
      }
      manager.dispose();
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
