import * as THREE from 'three';
import stoneDayUrl from '../../assets/arena-painterly/stone-tabletop-day.webp';
import stoneNightUrl from '../../assets/arena-painterly/stone-tabletop-night.webp';
import astrolabeSealUrl from '../../assets/arena-painterly/astrolabe-seal.webp';
import foliageDayCornerUrl from '../../assets/arena-painterly/foliage-day-corner.webp';
import foliageNightBlossomUrl from '../../assets/arena-painterly/foliage-night-blossom.webp';
import foliageNightTreeUrl from '../../assets/arena-painterly/foliage-night-tree.webp';
import sunlitTabletopDayUrl from '../../assets/arena-painterly/sunlit-tabletop-day.webp';
import sunlitTabletopNightUrl from '../../assets/arena-painterly/sunlit-tabletop-night.webp';
import sunlitCourtyardDayUrl from '../../assets/arena-painterly/sunlit-courtyard-day.webp';
import sunlitCourtyardNightUrl from '../../assets/arena-painterly/sunlit-courtyard-night.webp';
import templeWildflowersDayUrl from '../../assets/arena-painterly/temple-wildflowers-day.webp';
import templeWildflowersNightUrl from '../../assets/arena-painterly/temple-wildflowers-night.webp';
import sunlitTempleBackdropDayUrl from '../../assets/arena-painterly/sunlit-temple-backdrop-day.webp';
import sunlitTempleBackdropNightUrl from '../../assets/arena-painterly/sunlit-temple-backdrop-night.webp';
import christmasVistaDayUrl from '../../assets/arena-painterly/christmas-vista-day.webp';
import christmasVistaNightUrl from '../../assets/arena-painterly/christmas-vista-night.webp';

export const PAINTERLY_ARENA_URLS = {
  stoneDay: stoneDayUrl,
  stoneNight: stoneNightUrl,
  astrolabeSeal: astrolabeSealUrl,
  foliageDayCorner: foliageDayCornerUrl,
  foliageNightBlossom: foliageNightBlossomUrl,
  foliageNightTree: foliageNightTreeUrl,
  sunlitTabletopDay: sunlitTabletopDayUrl,
  sunlitTabletopNight: sunlitTabletopNightUrl,
  sunlitCourtyardDay: sunlitCourtyardDayUrl,
  sunlitCourtyardNight: sunlitCourtyardNightUrl,
  templeWildflowersDay: templeWildflowersDayUrl,
  templeWildflowersNight: templeWildflowersNightUrl,
  sunlitTempleBackdropDay: sunlitTempleBackdropDayUrl,
  sunlitTempleBackdropNight: sunlitTempleBackdropNightUrl,
  christmasVistaDay: christmasVistaDayUrl,
  christmasVistaNight: christmasVistaNightUrl,
} as const;

export function createPainterlyTexture(
  url: string,
  { anisotropy = 4, srgb = true }: { anisotropy?: number; srgb?: boolean } = {},
): THREE.Texture {
  const loader = new THREE.TextureLoader();
  const texture = loader.load(url);
  texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.anisotropy = anisotropy;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  return texture;
}
