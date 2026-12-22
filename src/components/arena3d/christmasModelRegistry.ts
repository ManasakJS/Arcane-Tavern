export type ChristmasModelId =
  | 'tree-decorated-snow'
  | 'tree-snow-a'
  | 'tree-snow-b'
  | 'snowman-hat'
  | 'reindeer'
  | 'sled'
  | 'present-a-cube'
  | 'present-b-rectangle'
  | 'present-b-round'
  | 'candy-cane-red'
  | 'candy-cane-green'
  | 'lantern'
  | 'lights-colored'
  | 'rocks-large'
  | 'rocks-medium'
  | 'snow-pile'
  | 'nutcracker';

export interface ChristmasModelAsset {
  id: ChristmasModelId;
  url: string;
  /** Target max bounding-box dimension (world units) after grounding to y=0. */
  targetSize: number;
  /** Emissive boost at night for lanterns/decorated lights. */
  nightGlow?: boolean;
  /** Subtle frosty specular sheen for icy/metallic props. */
  roughnessRange?: [number, number];
}

export interface ChristmasModelPlacement {
  key: string;
  assetId: ChristmasModelId;
  position: [number, number, number];
  rotation: [number, number, number];
  scale: number;
  /** Contact AO shadow disc radius (0 = none). */
  shadowRadius: number;
  sway?: 'gentle' | 'tree';
  highFxOnly?: boolean;
}

const BASE_URL = (import.meta.env?.BASE_URL ?? '/').replace(/\/?$/, '/');
const BASE = `${BASE_URL}models/christmas`;

export const CHRISTMAS_MODEL_ASSETS: Readonly<Record<ChristmasModelId, ChristmasModelAsset>> = {
  'tree-decorated-snow': { id: 'tree-decorated-snow', url: `${BASE}/tree-decorated-snow.glb`, targetSize: 2.35, nightGlow: true },
  'tree-snow-a': { id: 'tree-snow-a', url: `${BASE}/tree-snow-a.glb`, targetSize: 2.05 },
  'tree-snow-b': { id: 'tree-snow-b', url: `${BASE}/tree-snow-b.glb`, targetSize: 1.85 },
  'snowman-hat': { id: 'snowman-hat', url: `${BASE}/snowman-hat.glb`, targetSize: 1.32 },
  reindeer: { id: 'reindeer', url: `${BASE}/reindeer.glb`, targetSize: 1.18 },
  sled: { id: 'sled', url: `${BASE}/sled.glb`, targetSize: 1.05 },
  'present-a-cube': { id: 'present-a-cube', url: `${BASE}/present-a-cube.glb`, targetSize: 0.44 },
  'present-b-rectangle': { id: 'present-b-rectangle', url: `${BASE}/present-b-rectangle.glb`, targetSize: 0.5 },
  'present-b-round': { id: 'present-b-round', url: `${BASE}/present-b-round.glb`, targetSize: 0.44 },
  'candy-cane-red': { id: 'candy-cane-red', url: `${BASE}/candy-cane-red.glb`, targetSize: 0.72 },
  'candy-cane-green': { id: 'candy-cane-green', url: `${BASE}/candy-cane-green.glb`, targetSize: 0.68 },
  lantern: { id: 'lantern', url: `${BASE}/lantern.glb`, targetSize: 0.72, nightGlow: true, roughnessRange: [0.3, 0.55] },
  'lights-colored': { id: 'lights-colored', url: `${BASE}/lights-colored.glb`, targetSize: 1.6, nightGlow: true },
  'rocks-large': { id: 'rocks-large', url: `${BASE}/rocks-large.glb`, targetSize: 1.55, roughnessRange: [0.45, 0.75] },
  'rocks-medium': { id: 'rocks-medium', url: `${BASE}/rocks-medium.glb`, targetSize: 1.05, roughnessRange: [0.45, 0.75] },
  'snow-pile': { id: 'snow-pile', url: `${BASE}/snow-pile.glb`, targetSize: 1.1 },
  nutcracker: { id: 'nutcracker', url: `${BASE}/nutcracker.glb`, targetSize: 1.02 },
};

/**
 * Curated stylized-AAA holiday placements around the outer courtyard & carved peninsula.
 * Every coordinate stays outside the playboard (|x| < 5.95, z ∈ [-4.15, 4.25]) and clears SunMoonDial (x ∈ [6.2, 7.8], z ∈ [-1.6, 1.6]).
 */
export const CHRISTMAS_MODEL_PLACEMENTS: readonly ChristmasModelPlacement[] = [
  // Decorated Hero Christmas Trees (flanking corners)
  { key: 'tree-hero-bl', assetId: 'tree-decorated-snow', position: [-7.95, -0.16, 2.95], rotation: [0, 0.65, 0], scale: 1.08, shadowRadius: 1.15, sway: 'tree' },
  { key: 'tree-hero-br', assetId: 'tree-decorated-snow', position: [8.15, -0.16, 2.85], rotation: [0, -0.55, 0], scale: 1.06, shadowRadius: 1.15, sway: 'tree' },
  { key: 'tree-hero-tl', assetId: 'tree-decorated-snow', position: [-7.05, -0.16, -2.55], rotation: [0, 0.4, 0], scale: 0.92, shadowRadius: 0.98, sway: 'tree' },
  { key: 'tree-hero-tr', assetId: 'tree-decorated-snow', position: [7.15, -0.16, -2.65], rotation: [0, -0.45, 0], scale: 0.9, shadowRadius: 0.98, sway: 'tree' },

  // Secondary Snow Pine Trees (outer grove depth)
  { key: 'pine-tl-outer', assetId: 'tree-snow-a', position: [-8.25, -0.16, -1.65], rotation: [0, 1.35, 0], scale: 0.88, shadowRadius: 0.9, sway: 'tree', highFxOnly: true },
  { key: 'pine-tr-outer', assetId: 'tree-snow-b', position: [8.35, -0.16, -1.75], rotation: [0, -1.25, 0], scale: 0.86, shadowRadius: 0.9, sway: 'tree', highFxOnly: true },
  { key: 'pine-bl-far', assetId: 'tree-snow-b', position: [-9.35, -0.16, 1.85], rotation: [0, 2.1, 0], scale: 0.96, shadowRadius: 0.95, sway: 'tree', highFxOnly: true },
  { key: 'pine-br-far', assetId: 'tree-snow-a', position: [9.4, -0.16, 1.95], rotation: [0, -2.0, 0], scale: 0.94, shadowRadius: 0.95, sway: 'tree', highFxOnly: true },

  // Charming Snowmen
  { key: 'snowman-bl', assetId: 'snowman-hat', position: [-6.65, -0.16, 2.15], rotation: [0, 0.58, 0], scale: 1.0, shadowRadius: 0.58, sway: 'gentle' },
  { key: 'snowman-tr', assetId: 'snowman-hat', position: [6.75, -0.16, -2.1], rotation: [0, -0.72, 0], scale: 0.9, shadowRadius: 0.54, sway: 'gentle' },

  // Cute Reindeer & Santa Sled storytelling vignettes
  { key: 'reindeer-bl', assetId: 'reindeer', position: [-7.25, -0.16, 1.45], rotation: [0, 1.05, 0], scale: 0.98, shadowRadius: 0.55, sway: 'gentle' },
  { key: 'sled-bl', assetId: 'sled', position: [-8.55, -0.16, 3.65], rotation: [0, 0.45, 0], scale: 1.0, shadowRadius: 0.65, highFxOnly: true },
  { key: 'nutcracker-br', assetId: 'nutcracker', position: [6.65, -0.16, 2.35], rotation: [0, -0.55, 0], scale: 0.96, shadowRadius: 0.42 },

  // Wrapped Presents nestled under the trees
  { key: 'gift-bl-1', assetId: 'present-a-cube', position: [-7.2, -0.16, 3.35], rotation: [0, 0.38, 0], scale: 1.05, shadowRadius: 0.34 },
  { key: 'gift-bl-2', assetId: 'present-b-rectangle', position: [-7.65, -0.16, 3.62], rotation: [0, -0.3, 0], scale: 1.0, shadowRadius: 0.36, highFxOnly: true },
  { key: 'gift-br-1', assetId: 'present-b-round', position: [7.25, -0.16, 3.25], rotation: [0, -0.45, 0], scale: 1.05, shadowRadius: 0.34 },
  { key: 'gift-br-2', assetId: 'present-a-cube', position: [7.68, -0.16, 3.55], rotation: [0, 0.25, 0], scale: 0.95, shadowRadius: 0.32, highFxOnly: true },
  { key: 'gift-tl-1', assetId: 'present-b-rectangle', position: [-6.5, -0.16, -2.05], rotation: [0, 0.52, 0], scale: 0.92, shadowRadius: 0.32 },
  { key: 'gift-tr-1', assetId: 'present-a-cube', position: [7.55, -0.16, -2.05], rotation: [0, -0.4, 0], scale: 0.9, shadowRadius: 0.3, highFxOnly: true },

  // Sculpted Candy Canes
  { key: 'cane-bl', assetId: 'candy-cane-red', position: [-6.35, -0.16, 3.4], rotation: [0, 0.4, 0.1], scale: 1.0, shadowRadius: 0.25 },
  { key: 'cane-br', assetId: 'candy-cane-green', position: [6.4, -0.16, 3.32], rotation: [0, -0.5, -0.1], scale: 1.0, shadowRadius: 0.25 },

  // Warm Glowing Festive Lanterns (paired with real PointLights in ChristmasArena3D)
  { key: 'lantern-tl', assetId: 'lantern', position: [-6.45, -0.16, -1.55], rotation: [0, 0.3, 0], scale: 1.05, shadowRadius: 0.35 },
  { key: 'lantern-br', assetId: 'lantern', position: [6.5, -0.16, 1.95], rotation: [0, -0.4, 0], scale: 1.05, shadowRadius: 0.35 },

  // Sculpted Snowy Rocks & Snow Piles grounding the outer flanks
  { key: 'rock-l-bank', assetId: 'rocks-medium', position: [-8.65, -0.18, 0.95], rotation: [0, 0.9, 0], scale: 1.05, shadowRadius: 0.72, highFxOnly: true },
  { key: 'rock-r-bank', assetId: 'rocks-large', position: [8.85, -0.18, 0.98], rotation: [0, -0.8, 0], scale: 0.95, shadowRadius: 0.85, highFxOnly: true },
  { key: 'snow-pile-l', assetId: 'snow-pile', position: [-6.45, -0.17, 2.85], rotation: [0, 0.4, 0], scale: 0.9, shadowRadius: 0.55, highFxOnly: true },
  { key: 'snow-pile-r', assetId: 'snow-pile', position: [6.55, -0.17, 2.95], rotation: [0, -0.5, 0], scale: 0.9, shadowRadius: 0.55, highFxOnly: true },
];
