import * as THREE from 'three';
import { ARENA_SURFACE_Y } from '../arenaSlotCoords';
import type { TempleTextureBundle } from '../templeProceduralTextures';
import type { TemplePillarMaterials } from './TemplePillar';
import type { IvyMaterials } from './IvyVineBuilder';
import {
  createTempleBrazier,
  createTempleBrazierSharedAssets,
  type TempleBrazierInstance,
} from './TempleBrazier';
import {
  TEMPLE_BRAZIER_CORNERS,
  type TempleResourceTracker,
  type TempleSharedMaterials,
  type TempleTimeMode,
} from './types';
import type { TempleBrazierThemeSpec, TempleMaterialsThemeSpec } from './themes/types';
import { applyMaterialPatch } from './themes/surfaceShaders';

export interface BrazierPropsRig {
  group: THREE.Group;
  braziers: TempleBrazierInstance[];
  update: (dt: number, elapsedTime: number, dayFactor: number) => void;
}

const CORNER_SEEDS = [17.3, 31.7, 47.9, 63.1] as const;

/**
 * Module 4: 4 Corner Procedural Classical Temple Braziers sharing Weathered Limestone,
 * Antique Gold, Oxidized Bronze PBR, 2-Layer Animated Flame Shader, Rising Embers,
 * Optional Base Ivy, and Calibrated Day/Night PointLights (castShadow = false).
 */
export function buildBrazierProps(
  tracker: TempleResourceTracker,
  _mats: TempleSharedMaterials,
  _textures: TempleTextureBundle,
  highFx: boolean,
  pillarMaterials?: TemplePillarMaterials,
  ivyMaterials?: IvyMaterials,
  initialMode: TempleTimeMode = 'day',
  brazierSpec?: TempleBrazierThemeSpec,
  materialsSpec?: TempleMaterialsThemeSpec,
): BrazierPropsRig {
  const group = new THREE.Group();
  group.name = 'TempleCornerBraziers';

  // Build shared stone/gold/bronze/coal/flame geometries & PBR materials once for all 4 corners
  const sharedAssets = createTempleBrazierSharedAssets(
    highFx,
    pillarMaterials,
    ivyMaterials,
    tracker,
  );
  applyMaterialPatch(sharedAssets.materials.oxidizedBronze, materialsSpec?.brazierBronze);

  const braziers: TempleBrazierInstance[] = [];

  for (let i = 0; i < TEMPLE_BRAZIER_CORNERS.length; i += 1) {
    const corner = TEMPLE_BRAZIER_CORNERS[i];
    const brazier = createTempleBrazier({
      name: corner.name,
      seed: CORNER_SEEDS[i % CORNER_SEEDS.length],
      highFx,
      includeIvy: brazierSpec?.includeIvy ?? true,
      initialMode,
      lightColor: brazierSpec?.lightColor,
      dayLightIntensity: brazierSpec?.dayLightIntensity,
      nightLightIntensity: brazierSpec?.nightLightIntensity,
      lightDistance: brazierSpec?.lightDistance,
      flickerStrength: brazierSpec?.flickerStrength,
      sharedAssets,
      tracker,
    });
    brazier.group.position.set(corner.x, ARENA_SURFACE_Y - 0.03, corner.z);
    group.add(brazier.group);
    braziers.push(brazier);
  }

  const update = (dt: number, elapsedTime: number, dayFactor: number) => {
    for (let i = 0; i < braziers.length; i += 1) {
      braziers[i].setDayFactor(dayFactor);
      braziers[i].update(elapsedTime, dt);
    }
  };

  return { group, braziers, update };
}
