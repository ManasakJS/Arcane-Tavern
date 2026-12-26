import * as THREE from 'three';
import stoneDayUrl from '../../assets/arena-painterly/stone-tabletop-day.jpg';
import stoneNightUrl from '../../assets/arena-painterly/stone-tabletop-night.jpg';
import astrolabeSealUrl from '../../assets/arena-painterly/astrolabe-seal.png';
import foliageDayCornerUrl from '../../assets/arena-painterly/foliage-day-corner.png';
import foliageNightBlossomUrl from '../../assets/arena-painterly/foliage-night-blossom.png';
import foliageNightTreeUrl from '../../assets/arena-painterly/foliage-night-tree.png';
import sunlitTabletopDayUrl from '../../assets/arena-painterly/sunlit-tabletop-day.jpg';
import sunlitTabletopNightUrl from '../../assets/arena-painterly/sunlit-tabletop-night.jpg';
import sunlitCourtyardDayUrl from '../../assets/arena-painterly/sunlit-courtyard-day.jpg';
import sunlitCourtyardNightUrl from '../../assets/arena-painterly/sunlit-courtyard-night.jpg';
import templeWildflowersDayUrl from '../../assets/arena-painterly/temple-wildflowers-day.png';
import templeWildflowersNightUrl from '../../assets/arena-painterly/temple-wildflowers-night.png';
import sunlitTempleBackdropDayUrl from '../../assets/arena-painterly/sunlit-temple-backdrop-day.jpg';
import sunlitTempleBackdropNightUrl from '../../assets/arena-painterly/sunlit-temple-backdrop-night.jpg';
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
