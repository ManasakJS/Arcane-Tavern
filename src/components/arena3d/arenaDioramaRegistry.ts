import {
  ARENA_HALF_DEPTH,
  ARENA_HALF_WIDTH,
  ARENA_SURFACE_Y,
  BACK_ROW_Z,
  DECK_X,
  FIELD_X,
  GRAVEYARD_X,
} from './arenaSlotCoords';
import type { BiomeToyId } from './BiomeStage25D';

export type ArenaDioramaAssetId =
  | 'temple_column_tall'
  | 'temple_pillar_broken'
  | 'temple_balustrade'
  | 'heraldic_compass_banner'
  | 'wildflower_vine_cluster'
  | 'angel_sanctuary_cliff'
  | 'astrolabe_compass_ring'
  | 'board_corner_ornament'
  | 'deck_pedestal_cradle'
  | 'graveyard_crypt_tray'
  | 'field_shrine_pedestal'
  | 'sun_obelisk_marker';

export type ArenaDioramaMaterialClass = 'stone' | 'metal' | 'foliage' | 'banner';

export type ArenaDioramaSwayKind = 'banner' | 'foliage' | 'spin' | 'none';

export interface ArenaDioramaBounds {
  width: number;
  height: number;
  depth: number;
  topY: number;
}

export interface ArenaDioramaAssetDef {
  id: ArenaDioramaAssetId;
  url: string;
  instances: number;
  targetTriangles: number;
  textureSize: 512 | 1024;
  emissiveNight: boolean;
  materialClass: ArenaDioramaMaterialClass;
  targetWorldBounds: ArenaDioramaBounds;
}

export const MAX_DIORAMA_INSTANCED_TRIANGLES = 80_000;

export const ARENA_DIORAMA_ASSETS: Record<ArenaDioramaAssetId, ArenaDioramaAssetDef> = {
  temple_column_tall: {
    id: 'temple_column_tall',
    url: '/models/arena/temple_column_tall.glb',
    instances: 4,
    targetTriangles: 2800,
    textureSize: 512,
    emissiveNight: false,
    materialClass: 'stone',
    targetWorldBounds: { width: 1.25, height: 4.3, depth: 1.25, topY: 4.1 },
  },
  temple_pillar_broken: {
    id: 'temple_pillar_broken',
    url: '/models/arena/temple_pillar_broken.glb',
    instances: 3,
    targetTriangles: 2200,
    textureSize: 512,
    emissiveNight: true,
    materialClass: 'stone',
    targetWorldBounds: { width: 1.35, height: 1.45, depth: 1.35, topY: 1.35 },
  },
  temple_balustrade: {
    id: 'temple_balustrade',
    url: '/models/arena/temple_balustrade.glb',
    instances: 6,
    targetTriangles: 1800,
    textureSize: 512,
    emissiveNight: false,
    materialClass: 'stone',
    targetWorldBounds: { width: 2.75, height: 1.05, depth: 0.42, topY: 0.95 },
  },
  heraldic_compass_banner: {
    id: 'heraldic_compass_banner',
    url: '/models/arena/heraldic_compass_banner.glb',
    instances: 1,
    targetTriangles: 2800,
    textureSize: 512,
    emissiveNight: true,
    materialClass: 'banner',
    targetWorldBounds: { width: 1.15, height: 3.3, depth: 0.85, topY: 3.15 },
  },
  wildflower_vine_cluster: {
    id: 'wildflower_vine_cluster',
    url: '/models/arena/wildflower_vine_cluster.glb',
    instances: 8,
    targetTriangles: 2400,
    textureSize: 512,
    emissiveNight: true,
    materialClass: 'foliage',
    targetWorldBounds: { width: 2.1, height: 0.95, depth: 1.75, topY: 0.85 },
  },
  angel_sanctuary_cliff: {
    id: 'angel_sanctuary_cliff',
    url: '/models/arena/angel_sanctuary_cliff.glb',
    instances: 1,
    targetTriangles: 5000,
    textureSize: 1024,
    emissiveNight: true,
    materialClass: 'stone',
    targetWorldBounds: { width: 5.2, height: 6.4, depth: 4.4, topY: 5.6 },
  },
  astrolabe_compass_ring: {
    id: 'astrolabe_compass_ring',
    url: '/models/arena/astrolabe_compass_ring.glb',
    instances: 1,
    targetTriangles: 4200,
    textureSize: 1024,
    emissiveNight: true,
    materialClass: 'metal',
    targetWorldBounds: { width: 4.35, height: 0.08, depth: 4.35, topY: 0.125 },
  },
  board_corner_ornament: {
    id: 'board_corner_ornament',
    url: '/models/arena/board_corner_ornament.glb',
    instances: 4,
    targetTriangles: 1500,
    textureSize: 512,
    emissiveNight: true,
    materialClass: 'stone',
    targetWorldBounds: { width: 0.68, height: 0.24, depth: 0.68, topY: 0.16 },
  },
  deck_pedestal_cradle: {
    id: 'deck_pedestal_cradle',
    url: '/models/arena/deck_pedestal_cradle.glb',
    instances: 2,
    targetTriangles: 1600,
    textureSize: 512,
    emissiveNight: false,
    materialClass: 'stone',
    targetWorldBounds: { width: 0.96, height: 0.14, depth: 1.22, topY: 0.114 },
  },
  graveyard_crypt_tray: {
    id: 'graveyard_crypt_tray',
    url: '/models/arena/graveyard_crypt_tray.glb',
    instances: 2,
    targetTriangles: 1600,
    textureSize: 512,
    emissiveNight: true,
    materialClass: 'stone',
    targetWorldBounds: { width: 0.96, height: 0.14, depth: 1.22, topY: 0.114 },
  },
  field_shrine_pedestal: {
    id: 'field_shrine_pedestal',
    url: '/models/arena/field_shrine_pedestal.glb',
    instances: 2,
    targetTriangles: 1800,
    textureSize: 512,
    emissiveNight: true,
    materialClass: 'stone',
    targetWorldBounds: { width: 1.18, height: 0.1, depth: 1.12, topY: 0.114 },
  },
  sun_obelisk_marker: {
    id: 'sun_obelisk_marker',
    url: '/models/arena/sun_obelisk_marker.glb',
    instances: 1,
    targetTriangles: 2200,
    textureSize: 512,
    emissiveNight: true,
    materialClass: 'metal',
    targetWorldBounds: { width: 0.72, height: 2.35, depth: 0.72, topY: 2.2 },
  },
};

export interface ArenaDioramaPlacement {
  key: string;
  assetId: ArenaDioramaAssetId;
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
  swayKind: ArenaDioramaSwayKind;
  toyId?: BiomeToyId;
  smallProp?: boolean;
  highFxOnly?: boolean;
}

const colY = ARENA_DIORAMA_ASSETS.temple_column_tall.targetWorldBounds.topY -
  ARENA_DIORAMA_ASSETS.temple_column_tall.targetWorldBounds.height;
const brokenY = ARENA_DIORAMA_ASSETS.temple_pillar_broken.targetWorldBounds.topY -
  ARENA_DIORAMA_ASSETS.temple_pillar_broken.targetWorldBounds.height;
const balY = ARENA_DIORAMA_ASSETS.temple_balustrade.targetWorldBounds.topY -
  ARENA_DIORAMA_ASSETS.temple_balustrade.targetWorldBounds.height;
const vineY = ARENA_DIORAMA_ASSETS.wildflower_vine_cluster.targetWorldBounds.topY -
  ARENA_DIORAMA_ASSETS.wildflower_vine_cluster.targetWorldBounds.height;
const astrolabeY = ARENA_DIORAMA_ASSETS.astrolabe_compass_ring.targetWorldBounds.topY -
  ARENA_DIORAMA_ASSETS.astrolabe_compass_ring.targetWorldBounds.height;
const cornerY = ARENA_DIORAMA_ASSETS.board_corner_ornament.targetWorldBounds.topY -
  ARENA_DIORAMA_ASSETS.board_corner_ornament.targetWorldBounds.height;
const deckCradleY = ARENA_SURFACE_Y -
  ARENA_DIORAMA_ASSETS.deck_pedestal_cradle.targetWorldBounds.height;
const graveyardTrayY = ARENA_SURFACE_Y -
  ARENA_DIORAMA_ASSETS.graveyard_crypt_tray.targetWorldBounds.height;
const fieldShrineY = ARENA_SURFACE_Y -
  ARENA_DIORAMA_ASSETS.field_shrine_pedestal.targetWorldBounds.height;
const obeliskY = ARENA_DIORAMA_ASSETS.sun_obelisk_marker.targetWorldBounds.topY -
  ARENA_DIORAMA_ASSETS.sun_obelisk_marker.targetWorldBounds.height;

const CORNER_X = ARENA_HALF_WIDTH + 0.56;
const CORNER_Z = ARENA_HALF_DEPTH + 0.42;

export const STONE_DIORAMA_PLACEMENTS: readonly ArenaDioramaPlacement[] = [
  // Centerpiece Astrolabe Ring (1)
  {
    key: 'astrolabe-center',
    assetId: 'astrolabe_compass_ring',
    position: [0, astrolabeY, 0],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    swayKind: 'spin',
    smallProp: true,
  },

  // Tabletop Back-Row Pedestals aligned strictly to arenaSlotCoords.ts (6)
  {
    key: 'deck-cradle-ai',
    assetId: 'deck_pedestal_cradle',
    position: [DECK_X, deckCradleY, BACK_ROW_Z.ai],
    rotation: [0, Math.PI, 0],
    scale: [1, 1, 1],
    swayKind: 'none',
    smallProp: true,
  },
  {
    key: 'deck-cradle-player',
    assetId: 'deck_pedestal_cradle',
    position: [DECK_X, deckCradleY, BACK_ROW_Z.player],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    swayKind: 'none',
    smallProp: true,
  },
  {
    key: 'graveyard-tray-ai',
    assetId: 'graveyard_crypt_tray',
    position: [GRAVEYARD_X, graveyardTrayY, BACK_ROW_Z.ai],
    rotation: [0, Math.PI, 0],
    scale: [1, 1, 1],
    swayKind: 'none',
    smallProp: true,
  },
  {
    key: 'graveyard-tray-player',
    assetId: 'graveyard_crypt_tray',
    position: [GRAVEYARD_X, graveyardTrayY, BACK_ROW_Z.player],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    swayKind: 'none',
    smallProp: true,
  },
  {
    key: 'field-shrine-ai',
    assetId: 'field_shrine_pedestal',
    position: [FIELD_X, fieldShrineY, BACK_ROW_Z.ai],
    rotation: [0, Math.PI, 0],
    scale: [1, 1, 1],
    swayKind: 'none',
    smallProp: true,
  },
  {
    key: 'field-shrine-player',
    assetId: 'field_shrine_pedestal',
    position: [FIELD_X, fieldShrineY, BACK_ROW_Z.player],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    swayKind: 'none',
    smallProp: true,
  },

  // Board Rim Corner Ornaments (4)
  {
    key: 'corner-nw',
    assetId: 'board_corner_ornament',
    position: [-CORNER_X, cornerY, -CORNER_Z],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    swayKind: 'none',
    smallProp: true,
  },
  {
    key: 'corner-ne',
    assetId: 'board_corner_ornament',
    position: [CORNER_X, cornerY, -CORNER_Z],
    rotation: [0, Math.PI * 0.5, 0],
    scale: [1, 1, 1],
    swayKind: 'none',
    smallProp: true,
  },
  {
    key: 'corner-se',
    assetId: 'board_corner_ornament',
    position: [CORNER_X, cornerY, CORNER_Z],
    rotation: [0, Math.PI, 0],
    scale: [1, 1, 1],
    swayKind: 'none',
    smallProp: true,
  },
  {
    key: 'corner-sw',
    assetId: 'board_corner_ornament',
    position: [-CORNER_X, cornerY, CORNER_Z],
    rotation: [0, -Math.PI * 0.5, 0],
    scale: [1, 1, 1],
    swayKind: 'none',
    smallProp: true,
  },

  // Tall Temple Colonnade Columns (4)
  {
    key: 'column-tall-back-left',
    assetId: 'temple_column_tall',
    position: [-(ARENA_HALF_WIDTH + 1.72), colY, -(ARENA_HALF_DEPTH + 1.02)],
    rotation: [0, 0.15, 0],
    scale: [1, 1, 1],
    swayKind: 'none',
  },
  {
    key: 'column-tall-mid-left',
    assetId: 'temple_column_tall',
    position: [-(ARENA_HALF_WIDTH + 1.48), colY, 1.85],
    rotation: [0, 0.4, 0],
    scale: [1, 1, 1],
    swayKind: 'none',
  },
  {
    key: 'column-tall-front-left',
    assetId: 'temple_column_tall',
    position: [-(ARENA_HALF_WIDTH + 1.32), colY, ARENA_HALF_DEPTH + 0.22],
    rotation: [0, -0.2, 0],
    scale: [1, 1, 1],
    swayKind: 'none',
  },
  {
    key: 'column-tall-back-right',
    assetId: 'temple_column_tall',
    position: [ARENA_HALF_WIDTH + 1.97, colY, -(ARENA_HALF_DEPTH + 0.72)],
    rotation: [0, -0.25, 0],
    scale: [1, 1, 1],
    swayKind: 'none',
  },

  // Weathered Broken Pillars (3)
  {
    key: 'pillar-broken-back-left',
    assetId: 'temple_pillar_broken',
    position: [-(ARENA_HALF_WIDTH - 0.73), brokenY, -(ARENA_HALF_DEPTH + 1.32)],
    rotation: [0, 0.35, 0],
    scale: [1, 1, 1],
    swayKind: 'none',
  },
  {
    key: 'pillar-broken-mid-right',
    assetId: 'temple_pillar_broken',
    position: [ARENA_HALF_WIDTH + 1.97, brokenY, -1.6],
    rotation: [0, -0.5, 0],
    scale: [1, 1, 1],
    swayKind: 'none',
  },
  {
    key: 'pillar-broken-front-right',
    assetId: 'temple_pillar_broken',
    position: [ARENA_HALF_WIDTH + 1.22, brokenY, ARENA_HALF_DEPTH + 0.02],
    rotation: [0, 0.2, 0],
    scale: [1, 1, 1],
    swayKind: 'none',
    toyId: 'column-right',
  },

  // Courtyard Balustrades along back & right terrace edge (6)
  {
    key: 'balustrade-back-left',
    assetId: 'temple_balustrade',
    position: [-2.9, balY, -(ARENA_HALF_DEPTH + 1.22)],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    swayKind: 'none',
  },
  {
    key: 'balustrade-back-center',
    assetId: 'temple_balustrade',
    position: [0, balY, -(ARENA_HALF_DEPTH + 1.22)],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    swayKind: 'none',
  },
  {
    key: 'balustrade-back-right',
    assetId: 'temple_balustrade',
    position: [2.9, balY, -(ARENA_HALF_DEPTH + 1.22)],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    swayKind: 'none',
  },
  {
    key: 'balustrade-right-top',
    assetId: 'temple_balustrade',
    position: [ARENA_HALF_WIDTH + 1.67, balY, -3.0],
    rotation: [0, Math.PI / 2, 0],
    scale: [1, 1, 1],
    swayKind: 'none',
  },
  {
    key: 'balustrade-right-mid',
    assetId: 'temple_balustrade',
    position: [ARENA_HALF_WIDTH + 1.67, balY, -0.2],
    rotation: [0, Math.PI / 2, 0],
    scale: [1, 1, 1],
    swayKind: 'none',
  },
  {
    key: 'balustrade-right-bot',
    assetId: 'temple_balustrade',
    position: [ARENA_HALF_WIDTH + 1.67, balY, 2.6],
    rotation: [0, Math.PI / 2, 0],
    scale: [1, 1, 1],
    swayKind: 'none',
  },

  // Heraldic Compass Banner (1)
  {
    key: 'banner-left',
    assetId: 'heraldic_compass_banner',
    position: [-(ARENA_HALF_WIDTH + 1.45), -0.38, -2.05],
    rotation: [0, 0.28, 0],
    scale: [1, 1, 1],
    swayKind: 'banner',
    toyId: 'banner',
  },

  // Wildflower & Vine Clusters (8)
  {
    key: 'wildflowers-left-mid',
    assetId: 'wildflower_vine_cluster',
    position: [-(ARENA_HALF_WIDTH + 1.45), vineY, -1.05],
    rotation: [0, 0.3, 0],
    scale: [1, 1, 1],
    swayKind: 'foliage',
    toyId: 'wildflowers-left',
    smallProp: true,
  },
  {
    key: 'wildflowers-left-riverbank',
    assetId: 'wildflower_vine_cluster',
    position: [-(ARENA_HALF_WIDTH + 1.35), vineY, 1.35],
    rotation: [0, 0.7, 0],
    scale: [0.95, 0.95, 0.95],
    swayKind: 'foliage',
    smallProp: true,
  },
  {
    key: 'wildflowers-left-front',
    assetId: 'wildflower_vine_cluster',
    position: [-(ARENA_HALF_WIDTH + 1.25), vineY, 2.45],
    rotation: [0, 1.1, 0],
    scale: [0.92, 0.92, 0.92],
    swayKind: 'foliage',
    smallProp: true,
  },
  {
    key: 'wildflowers-left-back',
    assetId: 'wildflower_vine_cluster',
    position: [-(ARENA_HALF_WIDTH + 1.35), vineY, -2.55],
    rotation: [0, -0.45, 0],
    scale: [0.95, 0.95, 0.95],
    swayKind: 'foliage',
    smallProp: true,
  },
  {
    key: 'wildflowers-right-mid',
    assetId: 'wildflower_vine_cluster',
    position: [ARENA_HALF_WIDTH + 1.40, vineY, 1.35],
    rotation: [0, -0.4, 0],
    scale: [1, 1, 1],
    swayKind: 'foliage',
    toyId: 'wildflowers-right',
    smallProp: true,
  },
  {
    key: 'wildflowers-right-riverbank',
    assetId: 'wildflower_vine_cluster',
    position: [ARENA_HALF_WIDTH + 1.35, vineY, -0.95],
    rotation: [0, -0.8, 0],
    scale: [0.95, 0.95, 0.95],
    swayKind: 'foliage',
    smallProp: true,
  },
  {
    key: 'wildflowers-right-back',
    assetId: 'wildflower_vine_cluster',
    position: [ARENA_HALF_WIDTH + 1.35, vineY, -2.25],
    rotation: [0, 2.4, 0],
    scale: [0.9, 0.9, 0.9],
    swayKind: 'foliage',
    smallProp: true,
  },
  {
    key: 'wildflowers-right-front',
    assetId: 'wildflower_vine_cluster',
    position: [ARENA_HALF_WIDTH + 1.15, vineY, 2.85],
    rotation: [0, -1.35, 0],
    scale: [0.92, 0.92, 0.92],
    swayKind: 'foliage',
    smallProp: true,
  },

  // Distant Angel Sanctuary Cliff Landmark (1)
  {
    key: 'angel-sanctuary-cliff',
    assetId: 'angel_sanctuary_cliff',
    position: [ARENA_HALF_WIDTH + 1.65, -1.85, -(ARENA_HALF_DEPTH + 2.35)],
    rotation: [0, -0.45, 0],
    scale: [0.76, 0.76, 0.76],
    swayKind: 'none',
  },

  // Sun Obelisk Marker (1)
  {
    key: 'sun-obelisk-marker',
    assetId: 'sun_obelisk_marker',
    position: [ARENA_HALF_WIDTH + 1.05, obeliskY, 1.35],
    rotation: [0, -0.3, 0],
    scale: [0.85, 0.85, 0.85],
    swayKind: 'none',
    toyId: 'column-right',
  },
];

export function getTotalInstancedTriangleBudget(): number {
  let total = 0;
  for (const placement of STONE_DIORAMA_PLACEMENTS) {
    total += ARENA_DIORAMA_ASSETS[placement.assetId].targetTriangles;
  }
  return total;
}
