import * as THREE from 'three';
import stoneDayUrl from '../../assets/arena-painterly/stone-tabletop-day.jpg';
import stoneNightUrl from '../../assets/arena-painterly/stone-tabletop-night.jpg';
import astrolabeSealUrl from '../../assets/arena-painterly/astrolabe-seal.png';
import foliageDayCornerUrl from '../../assets/arena-painterly/foliage-day-corner.png';
import foliageNightBlossomUrl from '../../assets/arena-painterly/foliage-night-blossom.png';
import foliageNightTreeUrl from '../../assets/arena-painterly/foliage-night-tree.png';
import skyCastleDayUrl from '../../assets/arena-painterly/sky-castle-day.png';
import skyCastleNightUrl from '../../assets/arena-painterly/sky-castle-night.png';
import monumentDayStatueUrl from '../../assets/arena-painterly/monument-day-statue.png';
import monumentNightCrystalUrl from '../../assets/arena-painterly/monument-night-crystal.png';
import treeDaySanctuaryUrl from '../../assets/arena-painterly/tree-day-sanctuary.png';
import treeNightArcaneUrl from '../../assets/arena-painterly/tree-night-arcane.png';
import sunlitTabletopDayUrl from '../../assets/arena-painterly/sunlit-tabletop-day.jpg';
import sunlitTabletopNightUrl from '../../assets/arena-painterly/sunlit-tabletop-night.jpg';
import sunlitCourtyardDayUrl from '../../assets/arena-painterly/sunlit-courtyard-day.jpg';
import sunlitCourtyardNightUrl from '../../assets/arena-painterly/sunlit-courtyard-night.jpg';
import templeColumnPillarUrl from '../../assets/arena-painterly/temple-column-pillar.png';
import templeBannerLeftUrl from '../../assets/arena-painterly/temple-banner-left.png';
import templeWildflowersDayUrl from '../../assets/arena-painterly/temple-wildflowers-day.png';
import templeWildflowersNightUrl from '../../assets/arena-painterly/temple-wildflowers-night.png';
import templeDistantSpireDayUrl from '../../assets/arena-painterly/temple-distant-spire-day.png';
import templeDistantSpireNightUrl from '../../assets/arena-painterly/temple-distant-spire-night.png';
import sunlitTempleBackdropDayUrl from '../../assets/arena-painterly/sunlit-temple-backdrop-day.jpg';
import sunlitTempleBackdropNightUrl from '../../assets/arena-painterly/sunlit-temple-backdrop-night.jpg';
import christmasVistaDayUrl from '../../assets/arena-painterly/christmas-vista-day.jpg';
import christmasVistaNightUrl from '../../assets/arena-painterly/christmas-vista-night.jpg';

export const PAINTERLY_ARENA_URLS = {
  stoneDay: stoneDayUrl,
  stoneNight: stoneNightUrl,
  astrolabeSeal: astrolabeSealUrl,
  foliageDayCorner: foliageDayCornerUrl,
  foliageNightBlossom: foliageNightBlossomUrl,
  foliageNightTree: foliageNightTreeUrl,
  skyCastleDay: skyCastleDayUrl,
  skyCastleNight: skyCastleNightUrl,
  monumentDayStatue: monumentDayStatueUrl,
  monumentNightCrystal: monumentNightCrystalUrl,
  treeDaySanctuary: treeDaySanctuaryUrl,
  treeNightArcane: treeNightArcaneUrl,
  sunlitTabletopDay: sunlitTabletopDayUrl,
  sunlitTabletopNight: sunlitTabletopNightUrl,
  sunlitCourtyardDay: sunlitCourtyardDayUrl,
  sunlitCourtyardNight: sunlitCourtyardNightUrl,
  templeColumnPillar: templeColumnPillarUrl,
  templeBannerLeft: templeBannerLeftUrl,
  templeWildflowersDay: templeWildflowersDayUrl,
  templeWildflowersNight: templeWildflowersNightUrl,
  templeDistantSpireDay: templeDistantSpireDayUrl,
  templeDistantSpireNight: templeDistantSpireNightUrl,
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
