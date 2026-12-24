/**
 * Central feature flag and layout constants for the seasonal Christmas 3D Arena theme.
 * Flip `CHRISTMAS_ARENA_THEME` to `false` after the holiday season to restore the
 * default Sunlit Temple starter arena without touching gameplay or other biomes.
 */
export const CHRISTMAS_ARENA_THEME = false;

/** World Z coordinate where the upper courtyard is carved away to reveal the Christmas vista. */
export const CHRISTMAS_REAR_CLIFF_Z = -4.20;

export function isChristmasStarterActive(
  playerBiome: string,
  aiBiome: string,
  isFieldShifting = false,
): boolean {
  return (
    CHRISTMAS_ARENA_THEME &&
    playerBiome === 'STONE' &&
    aiBiome === 'STONE' &&
    !isFieldShifting
  );
}
