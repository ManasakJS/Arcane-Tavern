/**
 * Public entry point re-exporting the modular 6-part Temple Arena orchestrator
 * from `./temple/TempleArena` so existing imports & tests remain stable.
 */
export {
  createTempleArena,
  isOutsidePlayableBoard,
  TEMPLE_BRAZIER_CORNERS,
  TEMPLE_RUIN_PLACEMENTS,
  TempleArenaManager,
  VISTA_PANORAMA_PATHS,
  type TempleArenaOptions,
  type TemplePlacementCheck,
  type TempleTimeMode,
} from './temple/TempleArena';
