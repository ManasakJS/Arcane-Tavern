import * as THREE from 'three';
import { ARENA_HALF_DEPTH, ARENA_HALF_WIDTH } from '../arenaSlotCoords';
import type { TempleThemeId } from '../templeThemeConfig';

export type TempleTimeMode = 'day' | 'night';

export interface TempleArenaOptions {
  highFx: boolean;
  /** True for ultra/cinematic tier (2048px board marble & 2048px shadow map); defaults to `highFx` when omitted. */
  cinematic?: boolean;
  compactGpu?: boolean;
  initialMode?: TempleTimeMode;
  themeId?: TempleThemeId;
}

export interface TemplePlacementCheck {
  name: string;
  x: number;
  z: number;
  radius: number;
}

export const TEMPLE_BRAZIER_CORNERS: ReadonlyArray<{ name: string; x: number; z: number }> = [
  { name: 'brazier_top_left', x: -5.66, z: -3.26 },
  { name: 'brazier_top_right', x: 5.66, z: -3.26 },
  { name: 'brazier_bottom_left', x: -5.78, z: 2.15 },
  { name: 'brazier_bottom_right', x: 5.78, z: 2.15 },
];

export const TEMPLE_RUIN_PLACEMENTS: ReadonlyArray<TemplePlacementCheck> = [
  { name: 'col_rear_left_outer', x: -6.18, z: -3.72, radius: 0.42 },
  { name: 'col_rear_left_inner', x: -4.92, z: -4.08, radius: 0.40 },
  { name: 'col_rear_right_outer', x: 6.18, z: -3.72, radius: 0.42 },
  { name: 'col_rear_right_inner', x: 4.92, z: -4.08, radius: 0.40 },
  { name: 'col_back_stump_left', x: -2.42, z: -4.02, radius: 0.32 },
  { name: 'col_back_stump_right', x: 2.48, z: -4.02, radius: 0.32 },
  { name: 'arch_left', x: -6.92, z: -0.25, radius: 0.65 },
  { name: 'arch_right', x: 6.92, z: -0.25, radius: 0.65 },
  { name: 'col_front_left', x: -6.82, z: 3.92, radius: 0.48 },
  { name: 'col_front_right', x: 6.82, z: 3.92, radius: 0.48 },
  ...TEMPLE_BRAZIER_CORNERS.map((b) => ({ name: b.name, x: b.x, z: b.z, radius: 0.36 })),
];

export function isOutsidePlayableBoard(x: number, z: number, radius = 0): boolean {
  const clearX = Math.abs(x) - radius > ARENA_HALF_WIDTH;
  const clearZ = Math.abs(z) - radius > ARENA_HALF_DEPTH;
  return clearX || clearZ;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function fbm1D(x: number, seed: number): number {
  let v = 0;
  let amp = 0.5;
  let freq = 1;
  for (let o = 0; o < 5; o += 1) {
    v += amp * (0.5 + 0.5 * Math.sin(x * freq + seed * (o + 1) * 1.9 + Math.cos(x * freq * 0.63 + seed)));
    freq *= 2.08;
    amp *= 0.5;
  }
  return v;
}

export class TempleResourceTracker {
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly textures: THREE.Texture[] = [];

  public geo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometries.push(g);
    return g;
  }

  public mat<T extends THREE.Material>(m: T): T {
    this.materials.push(m);
    return m;
  }

  public tex<T extends THREE.Texture>(t: T): T {
    this.textures.push(t);
    return t;
  }

  public dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    for (const t of this.textures) t.dispose();
    this.geometries.length = 0;
    this.materials.length = 0;
    this.textures.length = 0;
  }
}

export interface TempleSharedMaterials {
  boardLimestone: THREE.MeshStandardMaterial;
  ruinLimestone: THREE.MeshStandardMaterial;
  cliffRock: THREE.MeshStandardMaterial;
  ringSlate: THREE.MeshStandardMaterial;
  ringInnerStone: THREE.MeshStandardMaterial;
  brushedGold: THREE.MeshStandardMaterial;
  goldGroovePatina: THREE.MeshStandardMaterial;
  inlaidAstrolabeGold: THREE.MeshStandardMaterial;
}
