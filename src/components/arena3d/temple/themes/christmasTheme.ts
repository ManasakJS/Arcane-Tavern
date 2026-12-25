import * as THREE from 'three';
import { PAINTERLY_ARENA_URLS } from '../../painterlyAssets';
import { ARENA_SURFACE_Y } from '../../arenaSlotCoords';
import {
  createProceduralChristmasTree,
  type ProceduralChristmasTreeInstance,
} from './ProceduralChristmasTree';
import {
  buildProceduralPineGarlands,
  WINTER_ARCHWAY_GARLAND_SPECS,
  WINTER_COLUMN_GARLAND_SPECS,
} from './ProceduralPineGarland';
import {
  buildForegroundSnowDrifts,
  WINTER_FOREGROUND_SNOW_DRIFTS,
} from './ProceduralSnowDrifts';
import type { TempleSeasonalPropsContext, TempleSeasonalPropsRig, TempleThemePack } from './types';

export interface WinterTemplePropPlacement {
  key: string;
  kind: 'procedural_tree';
  position: [number, number, number];
  rotationY: number;
  scale: number;
  radius: number;
  seed: number;
}

/**
 * Curated procedural Christmas Tree placements flanking the left & right sides
 * beside the side archways and behind the broken front corner columns so each
 * full tree silhouette (stacked gifts -> glowing 3D star topper) stays completely
 * inside the main camera frame and strictly outside the playable board.
 */
export const WINTER_TEMPLE_PROP_PLACEMENTS: readonly WinterTemplePropPlacement[] = [
  {
    key: 'winter-tree-left',
    kind: 'procedural_tree',
    position: [-7.32, ARENA_SURFACE_Y - 0.04, 2.08],
    rotationY: 0.35,
    scale: 1.0,
    radius: 0.90,
    seed: 12.25,
  },
  {
    key: 'winter-tree-right',
    kind: 'procedural_tree',
    position: [7.32, ARENA_SURFACE_Y - 0.04, 2.08],
    rotationY: -0.42,
    scale: 1.0,
    radius: 0.90,
    seed: 25.12,
  },
];

export {
  WINTER_ARCHWAY_GARLAND_SPECS,
  WINTER_COLUMN_GARLAND_SPECS,
  WINTER_FOREGROUND_SNOW_DRIFTS,
};

/**
 * Kept as a clean lifecycle hook for `disposeTempleThemeModelCache()` if any future
 * theme pack introduces external GLTF assets (Christmas theme is now 100% procedural).
 */
export function disposeChristmasThemeModelCache(): void {
  // No external GLB cache needed — Festive Winter Temple props are 100% procedural Three.js geometry.
}

function buildChristmasSeasonalProps(ctx: TempleSeasonalPropsContext): TempleSeasonalPropsRig {
  const { tracker, highFx, compactGpu, initialDayFactor } = ctx;
  const group = new THREE.Group();
  group.name = 'TempleSeasonalProps_christmas';

  const trees: ProceduralChristmasTreeInstance[] = [];
  for (const spec of WINTER_TEMPLE_PROP_PLACEMENTS) {
    const tree = createProceduralChristmasTree({
      name: spec.key,
      seed: spec.seed,
      highFx,
      compactGpu,
      initialDayFactor,
      tracker,
    });
    tree.group.position.set(spec.position[0], spec.position[1], spec.position[2]);
    tree.group.rotation.y = spec.rotationY;
    tree.group.scale.setScalar(spec.scale);
    group.add(tree.group);
    trees.push(tree);
  }

  const garlands = buildProceduralPineGarlands({
    highFx,
    compactGpu,
    initialDayFactor,
    tracker,
  });
  group.add(garlands.group);

  // Sculpted low-profile foreground snow drifts tightly hugging broken columns, frieze & outer corners
  const snowDrifts = buildForegroundSnowDrifts(highFx, initialDayFactor, tracker);
  group.add(snowDrifts.mesh);

  const update = (_dt: number, elapsedTime: number, dayFactor: number) => {
    for (let i = 0; i < trees.length; i += 1) {
      trees[i].update(elapsedTime, dayFactor);
    }
    garlands.update(elapsedTime, dayFactor);
    snowDrifts.update(dayFactor);
  };

  return { group, update };
}

/**
 * Festive Winter Temple Theme Pack (`christmas`):
 * Layers a cohesive Warm-vs-Cool winter reskin directly onto the upgraded 3D Abandoned Temple base:
 * - World-Normal Snow Cap & Frost Glaze GPU shader across columns, archways, balustrades,
 *   terrace curbs, cliffs, courtyard flagstones, and outer marble rim
 * - Crisp Winter Day (#e6f2ff / #b8d8f8 / #7a8fa6 / #cfe0f5) & calm Winter Night (#6b92c9 / #1e3150 / #0f172a / #101b2d)
 * - Warm golden-orange braziers (#ff9d3b, extended distance & lively flicker) + anti-glare center marble
 * - Continuous gentle snowfall (Day & Night) + warm/icy twinkling night motes
 * - 100% Procedural Hero Christmas Trees (left & right, zero GLB) + Spiral Column & Archway Pine Garlands (no red bows, open center aurora gap)
 */
export const CHRISTMAS_TEMPLE_THEME: TempleThemePack = {
  id: 'christmas',
  labelTh: 'วิหารหิมะคริสต์มาส',
  labelEn: 'Festive Winter Temple',

  vista: {
    dayPath: PAINTERLY_ARENA_URLS.christmasVistaDay,
    nightPath: PAINTERLY_ARENA_URLS.christmasVistaNight,
    texAspect: 16 / 9,
    zoom: 1.14,
    offsetX: 0.0,
    offsetY: -0.14,
    dayZenith: [0.42, 0.68, 0.91],
    nightZenith: [0.025, 0.06, 0.16],
    // Synced directly to Winter Day (#cfe0f5) & Winter Night (#101b2d) FogExp2 for seamless alpine depth
    dayMist: [0.812, 0.878, 0.961],
    nightMist: [0.063, 0.106, 0.176],
    fallbackDayRgb: [195, 224, 246],
    fallbackNightRgb: [16, 27, 45],
  },

  fallback2d: {
    dayImage: PAINTERLY_ARENA_URLS.christmasVistaDay,
    nightImage: PAINTERLY_ARENA_URLS.christmasVistaNight,
    dayGradient:
      'radial-gradient(ellipse 85% 65% at 80% 10%, rgba(230, 242, 255, 0.68), transparent 62%), linear-gradient(180deg, #88b9e6 0%, #cfe0f5 48%, #dde9f6 100%)',
    nightGradient:
      'radial-gradient(ellipse 85% 65% at 76% 12%, rgba(107, 146, 201, 0.24), transparent 60%), linear-gradient(180deg, #0b1322 0%, #101b2d 48%, #1e3150 100%)',
    desktopHighFxVignette:
      'radial-gradient(ellipse 82% 78% at 50% 52%, transparent 64%, rgba(10, 18, 34, 0.32) 100%)',
  },

  environmentLightformers: [
    {
      form: 'rect',
      // Restrained Day IBL intensity keeps center marble glare-free under ACESFilmic (exposure 1.2)
      dayIntensity: 0.78,
      nightIntensity: 0.48,
      dayColor: '#d8ecff',
      nightColor: '#36588c',
      position: [0, 12, -4],
      rotation: [Math.PI / 2, 0, 0],
      scale: [24, 14, 1],
    },
    {
      form: 'ring',
      dayIntensity: 0.50,
      nightIntensity: 0.72,
      dayColor: '#ffefd0',
      nightColor: '#5089c8',
      position: [10, 6, -8],
      scale: 8,
    },
    {
      form: 'rect',
      dayIntensity: 0.36,
      nightIntensity: 0.88,
      dayColor: '#ffdbb0',
      nightColor: '#ffba6b',
      position: [-10, 4, 4],
      rotation: [0, Math.PI / 2, 0],
      scale: [10, 6, 1],
    },
  ],

  lighting: {
    // 1. Winter Day Mode: crisp cool sunlight (#e6f2ff), soft blue-gray snow shadows (#b8d8f8 / #7a8fa6), light alpine mist (#cfe0f5)
    dayFogColor: '#cfe0f5',
    dayFogDensity: 0.0115,
    daySunColor: '#e6f2ff',
    daySunIntensity: 2.85,
    dayHemiSky: '#b8d8f8',
    dayHemiGround: '#7a8fa6',
    dayHemiIntensity: 0.80,
    dayAmbientColor: '#e6f2ff',
    dayAmbientIntensity: 0.16,
    // 2. Winter Night Mode: calm snowy moonlight (#6b92c9), deep winter sky/ground (#1e3150 / #0f172a), dark navy fog (#101b2d)
    nightFogColor: '#101b2d',
    nightFogDensity: 0.0175,
    nightMoonColor: '#6b92c9',
    nightMoonIntensity: 1.15,
    nightHemiSky: '#1e3150',
    nightHemiGround: '#0f172a',
    nightHemiIntensity: 0.44,
    nightAmbientColor: '#16243d',
    nightAmbientIntensity: 0.11,
    nightForeRimColor: '#7ea8de',
    nightForeRimIntensity: 0.38,
    godRayColor: '#dceeff',
    godRayOpacity: 0.04,
    showGodRays: true,
  },

  braziers: {
    // 3. Warm Braziers: golden-orange hearth glow (#ff9d3b), boosted intensity/distance & lively flicker for Warm vs. Cool contrast
    lightColor: '#ff9d3b',
    dayLightIntensity: 1.45,
    nightLightIntensity: 5.4,
    lightDistance: 8.8,
    flickerStrength: 1.35,
    includeIvy: true,
  },

  materials: {
    // 4. Center marble board calibrated against glare/blowout under ACESFilmic tone mapping while staying bright & crisp
    boardLimestone: { color: '#e6ecf4', envMapIntensity: 0.62 },
    ruinLimestone: { color: '#dde5ef' },
    cliffRock: { color: '#9aa8b8' },
    ringSlate: { color: '#243144' },
    ringInnerStone: { color: '#dce4ef' },
    brushedGold: { color: '#f0da9e', envMapIntensity: 0.98 },
    pillarLimestone: { color: '#ebf2fa' },
    pillarGold: { color: '#cfa95c', envMapIntensity: 1.35 },
    ivyLeaf: { color: '#9ec2b8', emissive: '#102620', emissiveIntensity: 0.15 },
    ivyStem: { color: '#455059' },
    hangingIvy: { color: '#8ab5ab', emissive: '#122823', emissiveIntensity: 0.15 },
    courtyardLimestone: { color: '#e3ecf6' },
    courtyardCoping: { color: '#d5e0ec' },
    courtyardMortar: { color: '#c2d2e4' },
    courtyardMoss: { color: '#90b3a8', emissive: '#0e201b', emissiveIntensity: 0.1 },
    cliffOutcrops: { color: '#dce6f2' },
    surfaceOverlay: {
      kind: 'snow_cap',
      snowColor: '#eef6ff',
      frostTint: '#cce4fa',
      minNormalY: 0.50,
      strength: 0.82,
      courtyardStrength: 0.48,
      boardFrostStrength: 0.22,
      snowRoughness: 0.74,
    },
  },

  particles: {
    ambientDayColor: '#ffffff',
    ambientNightColorA: '#ffd27a',
    ambientNightColorB: '#7ee6ff',
    ambientDayOpacity: 0.42,
    ambientNightOpacity: 0.84,
    ambientSizeScale: 1.0,
    fallingMode: 'snowfall',
    fallingDayOnly: false,
    fallingColorDay: '#ffffff',
    fallingColorNight: '#c8e0ff',
    fallingCountHigh: 420,
    fallingCountLow: 220,
    fallingSizeHigh: 0.145,
    fallingSizeLow: 0.13,
    fallingSpeed: 0.72,
  },

  buildSeasonalProps: buildChristmasSeasonalProps,
};
