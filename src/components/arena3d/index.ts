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
  projectArenaAnchors,
  areAnchorsClose,
} from './arenaSlotCoords';
export type { ArenaProjectedAnchors, ScreenRect } from './arenaSlotCoords';
export { BiomeStage25D, BIOME_25D_STAGES, subscribeBiomeToy, triggerBiomeToy } from './BiomeStage25D';
export type { BiomeStage25DProps, Biome25DStageConfig, BiomeToyId } from './BiomeStage25D';
export { BiomeBoardToys } from './BiomeBoardToys';
export type { BiomeBoardToysProps } from './BiomeBoardToys';
export { SunlitTempleDiorama3D } from './SunlitTempleDiorama3D';
export type { SunlitTempleDiorama3DProps } from './SunlitTempleDiorama3D';
export {
  ARENA_DIORAMA_ASSETS,
  MAX_DIORAMA_INSTANCED_TRIANGLES,
  STONE_DIORAMA_PLACEMENTS,
  getTotalInstancedTriangleBudget,
} from './arenaDioramaRegistry';
export type {
  ArenaDioramaAssetDef,
  ArenaDioramaAssetId,
  ArenaDioramaBounds,
  ArenaDioramaMaterialClass,
  ArenaDioramaPlacement,
  ArenaDioramaSwayKind,
} from './arenaDioramaRegistry';
export { disposeArenaModelCache } from './arenaModelLoader';
export { CombatEmblem3DOverlay } from './CombatEmblem3DOverlay';
