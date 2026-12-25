/**
 * Central feature flag and layout constants for the 3D Abandoned Ancient Temple starter arena.
 * Keeps all playable board coordinates (`ARENA_HALF_WIDTH`, `ARENA_HALF_DEPTH`, `ARENA_SURFACE_Y`)
 * 100% intact across every Theme Pack.
 *
 * Theme switching and arena locking are configured in `./templeThemeConfig.ts`.
 */
export {
  ACTIVE_TEMPLE_THEME,
  isValidTempleThemeId,
  LOCK_PRIMARY_TEMPLE_ARENA,
  resolveActiveTempleThemeId,
  TEMPLE_THEME_IDS,
  type ResolveTempleThemeOptions,
  type TempleThemeId,
} from './templeThemeConfig';

export const ABANDONED_TEMPLE_THEME = true;

/** World Z coordinate of the rear cliff drop-off tightly behind the top board border to open the panoramic vista. */
export const TEMPLE_REAR_CLIFF_Z = -3.76;

/** Minimum perimeter clearance outside the playable board so ruins never block cards or UI. */
export const TEMPLE_SAFE_HALF_WIDTH = 5.36;
export const TEMPLE_SAFE_HALF_DEPTH = 3.70;

export function isAbandonedTempleStarterActive(
  playerBiome: string,
  aiBiome: string,
  isFieldShifting = false,
): boolean {
  return (
    ABANDONED_TEMPLE_THEME &&
    playerBiome === 'STONE' &&
    aiBiome === 'STONE' &&
    !isFieldShifting
  );
}
