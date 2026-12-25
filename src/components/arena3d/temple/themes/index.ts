import {
  ACTIVE_TEMPLE_THEME,
  isValidTempleThemeId,
  resolveActiveTempleThemeId,
  TEMPLE_THEME_IDS,
  type TempleThemeId,
} from '../../templeThemeConfig';
import { DEFAULT_TEMPLE_THEME } from './defaultTheme';
import {
  CHRISTMAS_TEMPLE_THEME,
  disposeChristmasThemeModelCache,
} from './christmasTheme';
import type { TempleThemePack } from './types';

export {
  ACTIVE_TEMPLE_THEME,
  isValidTempleThemeId,
  resolveActiveTempleThemeId,
  TEMPLE_THEME_IDS,
  type TempleThemeId,
};
export { DEFAULT_TEMPLE_THEME } from './defaultTheme';
export {
  CHRISTMAS_TEMPLE_THEME,
  WINTER_ARCHWAY_GARLAND_SPECS,
  WINTER_COLUMN_GARLAND_SPECS,
  WINTER_FOREGROUND_SNOW_DRIFTS,
  WINTER_TEMPLE_PROP_PLACEMENTS,
} from './christmasTheme';
export {
  buildForegroundSnowDrifts,
  type ForegroundSnowDriftsRig,
  type SnowDriftSpec,
} from './ProceduralSnowDrifts';
export {
  createProceduralChristmasTree,
  type ProceduralChristmasTreeInstance,
  type ProceduralChristmasTreeOptions,
} from './ProceduralChristmasTree';
export {
  buildProceduralPineGarlands,
  type ProceduralPineGarlandsOptions,
  type ProceduralPineGarlandsRig,
} from './ProceduralPineGarland';
export { applyMaterialPatch, applySurfaceOverlayToMaterial } from './surfaceShaders';
export type {
  TempleBrazierThemeSpec,
  TempleEnvironmentLightformerSpec,
  TempleFallback2DSpec,
  TempleLightingThemeSpec,
  TempleMaterialPatch,
  TempleMaterialsThemeSpec,
  TempleParticlesThemeSpec,
  TempleSeasonalPropsContext,
  TempleSeasonalPropsRig,
  TempleSurfaceOverlaySpec,
  TempleSurfaceOverlayTarget,
  TempleThemePack,
  TempleVistaThemeSpec,
} from './types';

/**
 * Central Registry of all Temple Theme Packs layered onto the upgraded 3D Abandoned Temple base.
 * To add a new seasonal theme:
 * 1. Create `<name>Theme.ts` implementing `TempleThemePack`.
 * 2. Add its ID to `TEMPLE_THEME_IDS` in `templeThemeConfig.ts`.
 * 3. Register it in `TEMPLE_THEMES` below.
 */
export const TEMPLE_THEMES: Readonly<Record<TempleThemeId, TempleThemePack>> = {
  default: DEFAULT_TEMPLE_THEME,
  christmas: CHRISTMAS_TEMPLE_THEME,
};

export function getTempleThemePack(id?: TempleThemeId): TempleThemePack {
  if (id && isValidTempleThemeId(id)) {
    return TEMPLE_THEMES[id];
  }
  return TEMPLE_THEMES[ACTIVE_TEMPLE_THEME];
}

export function disposeTempleThemeModelCache(): void {
  disposeChristmasThemeModelCache();
}
