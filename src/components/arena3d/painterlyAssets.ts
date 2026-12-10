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
