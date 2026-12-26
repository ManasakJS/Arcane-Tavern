/**
 * Public entry point re-exporting the modular 6-part Temple Arena orchestrator
 * from `./temple/TempleArena` so existing imports & tests remain stable.
 */
export {
  acquireCachedTempleArena,
  createTempleArena,
  disposeCachedTempleArenas,
  disposeTempleProceduralCaches,
  disposeTempleThemeModelCache,
  getCachedTempleArenaPoolSize,
  getTempleThemePack,
  isOutsidePlayableBoard,
  releaseCachedTempleArena,
  TEMPLE_BRAZIER_CORNERS,
  TEMPLE_RUIN_PLACEMENTS,
  TEMPLE_THEMES,
  TempleArenaManager,
  VISTA_PANORAMA_PATHS,
  WINTER_TEMPLE_PROP_PLACEMENTS,
  type TempleArenaOptions,
  type TemplePlacementCheck,
  type TempleThemeId,
  type TempleThemePack,
  type TempleTimeMode,
} from './temple/TempleArena';
