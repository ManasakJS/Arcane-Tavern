import type * as THREE from 'three';
import type { TempleThemeId } from '../../templeThemeConfig';
import type { TempleResourceTracker } from '../types';

export interface TempleEnvironmentLightformerSpec {
  form: 'rect' | 'ring' | 'circle';
  dayIntensity: number;
  nightIntensity: number;
  dayColor: string;
  nightColor: string;
  position: [number, number, number];
  rotation?: [number, number, number];
  scale: [number, number, number] | number;
}

export interface TempleFallback2DSpec {
  dayImage: string;
  nightImage: string;
  dayGradient: string;
  nightGradient: string;
  /** Optional subtle vignette overlay on Desktop High FX. */
  desktopHighFxVignette?: string;
}

export interface TempleVistaThemeSpec {
  dayPath: string;
  nightPath: string;
  texAspect: number;
  zoom: number;
  offsetX: number;
  offsetY: number;
  dayZenith: [number, number, number];
  nightZenith: [number, number, number];
  dayMist: [number, number, number];
  nightMist: [number, number, number];
  fallbackDayRgb: [number, number, number];
  fallbackNightRgb: [number, number, number];
}

export interface TempleLightingThemeSpec {
  dayFogColor: string;
  nightFogColor: string;
  dayFogDensity: number;
  nightFogDensity: number;
  daySunColor: string;
  nightMoonColor: string;
  daySunIntensity: number;
  nightMoonIntensity: number;
  dayHemiSky: string;
  dayHemiGround: string;
  nightHemiSky: string;
  nightHemiGround: string;
  dayHemiIntensity: number;
  nightHemiIntensity: number;
  dayAmbientColor: string;
  nightAmbientColor: string;
  dayAmbientIntensity: number;
  nightAmbientIntensity: number;
  nightForeRimColor: string;
  nightForeRimIntensity: number;
  godRayColor: string;
  godRayOpacity: number;
  showGodRays: boolean;
}

export interface TempleBrazierThemeSpec {
  lightColor: string;
  dayLightIntensity: number;
  nightLightIntensity: number;
  /** Optional PointLight attenuation distance (defaults to 7). */
  lightDistance?: number;
  /** Optional flicker amplitude multiplier (defaults to 1.0). */
  flickerStrength?: number;
  includeIvy: boolean;
  flameTint?: string;
  emberTint?: string;
}

export interface TempleMaterialPatch {
  color?: string;
  roughness?: number;
  metalness?: number;
  emissive?: string;
  emissiveIntensity?: number;
  envMapIntensity?: number;
}

export type TempleSurfaceOverlayTarget =
  | 'architecture'
  | 'courtyard'
  | 'board'
  | 'cliff';

export interface TempleSurfaceOverlaySpec {
  kind: 'snow_cap' | 'frost_glaze';
  /** Primary snow/frost accumulation color on upward-facing surfaces. */
  snowColor: string;
  /** Secondary subtle frost glaze tint on oblique edges. */
  frostTint: string;
  /** Minimum world normal Y where snow starts accumulating (e.g. 0.52). */
  minNormalY: number;
  /** Overall snow/frost intensity on ruins, pillars, archways & cliffs [0..1]. */
  strength: number;
  /** Lighter frost coverage on courtyard flagstones [0..1]. */
  courtyardStrength: number;
  /** Subtle edge-only frost on the playable marble board so cards stay 100% readable [0..1]. */
  boardFrostStrength: number;
  /** Target roughness for snow-covered areas (e.g. 0.72). */
  snowRoughness: number;
}

export interface TempleMaterialsThemeSpec {
  boardLimestone?: TempleMaterialPatch;
  ruinLimestone?: TempleMaterialPatch;
  cliffRock?: TempleMaterialPatch;
  ringSlate?: TempleMaterialPatch;
  ringInnerStone?: TempleMaterialPatch;
  brushedGold?: TempleMaterialPatch;
  goldGroovePatina?: TempleMaterialPatch;
  inlaidAstrolabeGold?: TempleMaterialPatch;
  pillarLimestone?: TempleMaterialPatch;
  pillarGold?: TempleMaterialPatch;
  ivyLeaf?: TempleMaterialPatch;
  ivyStem?: TempleMaterialPatch;
  hangingIvy?: TempleMaterialPatch;
  courtyardLimestone?: TempleMaterialPatch;
  courtyardCoping?: TempleMaterialPatch;
  courtyardMortar?: TempleMaterialPatch;
  courtyardMoss?: TempleMaterialPatch;
  cliffOutcrops?: TempleMaterialPatch;
  brazierBronze?: TempleMaterialPatch;
  /** Optional custom playable board texture override (replaces procedural marble albedo when set). */
  boardCustomMapUrl?: string;
  /** Optional GPU surface overlay shader (e.g. World-Normal Snow Cap / Frost Glaze). */
  surfaceOverlay?: TempleSurfaceOverlaySpec;
}

export interface TempleParticlesThemeSpec {
  ambientDayColor: string;
  ambientNightColorA: string;
  ambientNightColorB: string;
  ambientDayOpacity: number;
  ambientNightOpacity: number;
  ambientSizeScale?: number;
  fallingMode: 'autumn_leaves' | 'snowfall' | 'none';
  fallingDayOnly: boolean;
  fallingColorDay?: string;
  fallingColorNight?: string;
  fallingCountHigh?: number;
  fallingCountLow?: number;
  fallingSizeHigh?: number;
  fallingSizeLow?: number;
  fallingSpeed?: number;
}

export interface TempleSeasonalPropsContext {
  tracker: TempleResourceTracker;
  highFx: boolean;
  compactGpu: boolean;
  initialDayFactor: number;
}

export interface TempleSeasonalPropsRig {
  group: THREE.Group;
  update: (dt: number, elapsedTime: number, dayFactor: number) => void;
  dispose?: () => void;
}

export interface TempleThemePack {
  id: TempleThemeId;
  labelTh: string;
  labelEn: string;
  vista: TempleVistaThemeSpec;
  fallback2d: TempleFallback2DSpec;
  environmentLightformers: readonly TempleEnvironmentLightformerSpec[];
  lighting: TempleLightingThemeSpec;
  braziers: TempleBrazierThemeSpec;
  materials: TempleMaterialsThemeSpec;
  particles: TempleParticlesThemeSpec;
  buildSeasonalProps?: (ctx: TempleSeasonalPropsContext) => TempleSeasonalPropsRig;
}
