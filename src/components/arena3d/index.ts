export { Arena3DCanvas, ArenaCssFallback } from './Arena3DCanvas';
export type {
  Arena3DCanvasProps,
  ArenaBiome,
  ArenaFxQuality,
  ArenaTimeOfDay,
} from './Arena3DCanvas';
export { DayNightLighting3D } from './DayNightLighting3D';
export { ArenaFoliage3D } from './ArenaFoliage3D';
export {
  BIOME_PALETTES,
  FieldBiomeTerrain3D,
  resolveEffectiveBiomes,
} from './FieldBiomeTerrain3D';
export type { BiomePalette, EffectiveBiomes } from './FieldBiomeTerrain3D';
export { SunMoonDial } from './SunMoonDial';
export type { SunMoonDialProps } from './SunMoonDial';
export {
  BACK_SLOT_COUNT,
  BACK_SLOT_SIZE,
  BACK_SLOT_X,
  getBackSlotWorldPos,
  projectArenaAnchors,
  areAnchorsClose,
} from './arenaSlotCoords';
export type { ArenaProjectedAnchors, ScreenRect } from './arenaSlotCoords';
export { CombatEmblem3DOverlay } from './CombatEmblem3DOverlay';
export {
  ACTIVE_TEMPLE_THEME,
  isValidTempleThemeId,
  LOCK_PRIMARY_TEMPLE_ARENA,
  resolveActiveTempleThemeId,
  TEMPLE_THEME_IDS,
  type TempleThemeId,
} from './templeThemeConfig';
export {
  disposeTempleThemeModelCache,
  getTempleThemePack,
  TEMPLE_THEMES,
  type TempleThemePack,
} from './TempleArenaManager';
