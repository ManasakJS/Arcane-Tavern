import { PAINTERLY_ARENA_URLS } from '../../painterlyAssets';
import { VISTA_PANORAMA_PATHS } from '../VistaBackdrop';
import type { TempleThemePack } from './types';

/**
 * Default Theme Pack: the upgraded 3D Abandoned Ancient Temple.
 * Matches every original lighting, fog, vista, brazier, material, and particle constant 1:1
 * with zero surface-shader overhead and zero extra seasonal draw calls.
 */
export const DEFAULT_TEMPLE_THEME: TempleThemePack = {
  id: 'default',
  labelTh: 'วิหารโบราณร้าง',
  labelEn: 'Abandoned Ancient Temple',

  vista: {
    dayPath: VISTA_PANORAMA_PATHS.day,
    nightPath: VISTA_PANORAMA_PATHS.night,
    texAspect: 2986 / 1280, // Exact 21:9 panorama aspect
    zoom: 1.22,
    offsetX: 0.082,
    offsetY: -0.22,
    dayZenith: [0.29, 0.38, 0.53],
    nightZenith: [0.035, 0.06, 0.14],
    dayMist: [0.84, 0.72, 0.60],
    nightMist: [0.09, 0.15, 0.27],
    fallbackDayRgb: [238, 182, 134],
    fallbackNightRgb: [20, 32, 62],
  },

  fallback2d: {
    dayImage: PAINTERLY_ARENA_URLS.sunlitTempleBackdropDay,
    nightImage: PAINTERLY_ARENA_URLS.sunlitTempleBackdropNight,
    dayGradient:
      'radial-gradient(ellipse 85% 65% at 82% 10%, rgba(255, 246, 208, 0.65), transparent 62%), linear-gradient(180deg, #efe4ca 0%, #f7f0de 48%, #d6c59f 100%)',
    nightGradient:
      'radial-gradient(ellipse 85% 65% at 78% 12%, rgba(167, 139, 250, 0.28), transparent 60%), linear-gradient(180deg, #070d24 0%, #101d47 48%, #1d2d63 100%)',
  },

  environmentLightformers: [
    {
      form: 'rect',
      dayIntensity: 1.15,
      nightIntensity: 0.45,
      dayColor: '#fff5e4',
      nightColor: '#3a5a9c',
      position: [-8, 12, -6],
      rotation: [Math.PI / 3, 0.3, 0],
      scale: [22, 12, 1],
    },
    {
      form: 'rect',
      dayIntensity: 0.65,
      nightIntensity: 0.75,
      dayColor: '#a3d5ff',
      nightColor: '#8ab4f8',
      position: [6, 11, 2],
      rotation: [Math.PI / 2, 0, 0],
      scale: [20, 14, 1],
    },
  ],

  lighting: {
    dayFogColor: '#D8A98C',
    nightFogColor: '#101A33',
    dayFogDensity: 0.012,
    nightFogDensity: 0.018,
    daySunColor: '#fff5e4',
    nightMoonColor: '#9BC4FF',
    daySunIntensity: 3.4,
    nightMoonIntensity: 1.42,
    dayHemiSky: '#a3d5ff',
    dayHemiGround: '#6e6255',
    nightHemiSky: '#243B6E',
    nightHemiGround: '#0D111C',
    dayHemiIntensity: 0.72,
    nightHemiIntensity: 0.41,
    dayAmbientColor: '#fff7eb',
    nightAmbientColor: '#1d2b4f',
    dayAmbientIntensity: 0.18,
    nightAmbientIntensity: 0.115,
    nightForeRimColor: '#9AC6FF',
    nightForeRimIntensity: 0.42,
    godRayColor: '#ffe0a4',
    godRayOpacity: 0.06,
    showGodRays: true,
  },

  braziers: {
    lightColor: '#ff8c2b',
    dayLightIntensity: 1.05,
    nightLightIntensity: 4.45,
    includeIvy: true,
  },

  materials: {},

  particles: {
    ambientDayColor: '#ffe8b0',
    ambientNightColorA: '#ffaa44',
    ambientNightColorB: '#99ccff',
    ambientDayOpacity: 0.40,
    ambientNightOpacity: 0.82,
    ambientSizeScale: 1.0,
    fallingMode: 'autumn_leaves',
    fallingDayOnly: true,
    fallingCountHigh: 20,
    fallingCountLow: 10,
    fallingSizeHigh: 0.22,
    fallingSizeLow: 0.18,
    fallingSpeed: 1.0,
  },
};
