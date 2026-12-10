import * as THREE from 'three';
import stoneDayUrl from '../../assets/arena-painterly/stone-tabletop-day.jpg';
import stoneNightUrl from '../../assets/arena-painterly/stone-tabletop-night.jpg';
import astrolabeSealUrl from '../../assets/arena-painterly/astrolabe-seal.png';
import foliageDayCornerUrl from '../../assets/arena-painterly/foliage-day-corner.png';
import foliageNightBlossomUrl from '../../assets/arena-painterly/foliage-night-blossom.png';
import foliageNightTreeUrl from '../../assets/arena-painterly/foliage-night-tree.png';

export const PAINTERLY_ARENA_URLS = {
  stoneDay: stoneDayUrl,
  stoneNight: stoneNightUrl,
  astrolabeSeal: astrolabeSealUrl,
  foliageDayCorner: foliageDayCornerUrl,
  foliageNightBlossom: foliageNightBlossomUrl,
  foliageNightTree: foliageNightTreeUrl,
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
