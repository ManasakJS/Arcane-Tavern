import * as THREE from 'three';
import type { PlayerId } from '@/engine/types';
import type { VfxPreset } from '@/vfx/types';
import { ARENA_SURFACE_Y } from './arenaSlotCoords';

// ============================================================================
// FREEZE TEXTURE ASSET REGISTRY (public/vfx/freeze/*.png)
// ============================================================================

const PUBLIC_BASE = (import.meta.env?.BASE_URL ?? '/').replace(/\/?$/, '/');

export const FREEZE_TEXTURE_PATHS = {
  snowflakeAtlas: `${PUBLIC_BASE}vfx/freeze/snowflake-atlas.webp`,
  frostMap: `${PUBLIC_BASE}vfx/freeze/frost-map.webp`,
  frostNormal: `${PUBLIC_BASE}vfx/freeze/frost-normal.webp`,
} as const;

export interface FreezeTextureSet {
  snowflakeAtlas: THREE.Texture;
  frostMap: THREE.Texture;
  frostNormal: THREE.Texture;
}

let cachedTextures: FreezeTextureSet | null = null;
let textureRefCount = 0;

function createFallbackDataTexture(r: number, g: number, b: number, a: number): THREE.DataTexture {
  const data = new Uint8Array([r, g, b, a]);
  const tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Loads and shares the 3 real PNG textures for the 4-Stage Freeze Pipeline.
 * Safe in headless/jsdom environments (falls back gracefully when Image/fetch unavailable).
 */
export function acquireFreezeTextures(onLoaded?: () => void): FreezeTextureSet {
  textureRefCount += 1;
  if (cachedTextures) return cachedTextures;

  const isBrowser = typeof window !== 'undefined' && typeof Image !== 'undefined';
  if (!isBrowser) {
    cachedTextures = {
      snowflakeAtlas: createFallbackDataTexture(255, 255, 255, 255),
      frostMap: createFallbackDataTexture(180, 220, 255, 255),
      frostNormal: createFallbackDataTexture(128, 128, 255, 255),
    };
    return cachedTextures;
  }

  const loader = new THREE.TextureLoader();

  const snowflakeAtlas = loader.load(FREEZE_TEXTURE_PATHS.snowflakeAtlas, () => onLoaded?.());
  snowflakeAtlas.colorSpace = THREE.SRGBColorSpace;
  snowflakeAtlas.wrapS = THREE.ClampToEdgeWrapping;
  snowflakeAtlas.wrapT = THREE.ClampToEdgeWrapping;
  snowflakeAtlas.minFilter = THREE.LinearMipmapLinearFilter;
  snowflakeAtlas.magFilter = THREE.LinearFilter;

  const frostMap = loader.load(FREEZE_TEXTURE_PATHS.frostMap, () => onLoaded?.());
  frostMap.colorSpace = THREE.SRGBColorSpace;
  frostMap.wrapS = THREE.ClampToEdgeWrapping;
  frostMap.wrapT = THREE.ClampToEdgeWrapping;
  frostMap.minFilter = THREE.LinearMipmapLinearFilter;
  frostMap.magFilter = THREE.LinearFilter;

  const frostNormal = loader.load(FREEZE_TEXTURE_PATHS.frostNormal, () => onLoaded?.());
  // Linear color space is mandatory for tangent-space normal maps
  frostNormal.colorSpace = THREE.NoColorSpace;
  frostNormal.wrapS = THREE.ClampToEdgeWrapping;
  frostNormal.wrapT = THREE.ClampToEdgeWrapping;
  frostNormal.minFilter = THREE.LinearMipmapLinearFilter;
  frostNormal.magFilter = THREE.LinearFilter;

  cachedTextures = { snowflakeAtlas, frostMap, frostNormal };
  return cachedTextures;
}

export function releaseFreezeTextures(): void {
  textureRefCount = Math.max(0, textureRefCount - 1);
  if (textureRefCount === 0 && cachedTextures) {
    cachedTextures.snowflakeAtlas.dispose();
    cachedTextures.frostMap.dispose();
    cachedTextures.frostNormal.dispose();
    cachedTextures = null;
  }
}

// ============================================================================
// STAGE 03 -> STAGE 04 ZERO-ALLOC CONTACT SEED BRIDGE
// ============================================================================

export const MAX_FROST_CONTACT_SEEDS = 6;

export interface CardFreezeContactState {
  seeds: THREE.Vector2[];
  seedCount: number;
  lastImpactMs: number;
}

const cardFreezeContacts = new Map<string, CardFreezeContactState>();

export function getCardFreezeContacts(instanceId: string): CardFreezeContactState | undefined {
  return cardFreezeContacts.get(instanceId);
}

export function recordCardFreezeContact(instanceId: string, u: number, v: number, nowMs: number): void {
  let state = cardFreezeContacts.get(instanceId);
  if (!state) {
    state = {
      seeds: Array.from({ length: MAX_FROST_CONTACT_SEEDS }, () => new THREE.Vector2(0.5, 0.5)),
      seedCount: 0,
      lastImpactMs: nowMs,
    };
    cardFreezeContacts.set(instanceId, state);
  }
  const clampedU = THREE.MathUtils.clamp(u, 0.05, 0.95);
  const clampedV = THREE.MathUtils.clamp(v, 0.05, 0.95);
  const slot = state.seedCount < MAX_FROST_CONTACT_SEEDS
    ? state.seedCount
    : state.seedCount % MAX_FROST_CONTACT_SEEDS;
  state.seeds[slot].set(clampedU, clampedV);
  state.seedCount = Math.min(MAX_FROST_CONTACT_SEEDS, state.seedCount + 1);
  state.lastImpactMs = nowMs;
}

export function clearCardFreezeContacts(instanceId?: string): void {
  if (instanceId) {
    cardFreezeContacts.delete(instanceId);
  } else {
    cardFreezeContacts.clear();
  }
}

// ============================================================================
// STAGE 01 / 02 / 03 PURE MATH HELPERS (ZERO-ALLOC & UNIT-TESTABLE)
// ============================================================================

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export interface CardCollisionResult {
  hit: boolean;
  u: number;
  v: number;
  localX: number;
  localZ: number;
}

/**
 * Scales particle count budget cleanly across VFX presets and quality tiers.
 */
export function resolveFreezeParticleBudget(preset: VfxPreset, highFx: boolean): number {
  if (preset === 'minimal') return 0;
  if (preset === 'cinematic') return highFx ? 220 : 110;
  return highFx ? 150 : 75;
}

/**
 * Resolves Stage 01 emitter origin: anchors cleanly above and slightly upstream of the
 * target card (~1.25 units horizontally, +1.45 units high) along the caster's direction
 * so the winter gust sweeps down across the card without starting too far away.
 */
export function resolveFreezeEmitterOrigin(
  source3D: { x: number; z: number } | null,
  target3D: { x: number; z: number },
): Vec3Like {
  if (source3D) {
    const dx = source3D.x - target3D.x;
    const dz = source3D.z - target3D.z;
    const dist = Math.hypot(dx, dz);
    if (dist >= 0.3) {
      const offsetDist = Math.min(dist, 1.25);
      return {
        x: target3D.x + (dx / dist) * offsetDist,
        y: ARENA_SURFACE_Y + 1.45,
        z: target3D.z + (dz / dist) * offsetDist,
      };
    }
  }
  return {
    x: target3D.x - 1.15,
    y: ARENA_SURFACE_Y + 1.45,
    z: target3D.z - 0.65,
  };
}

/**
 * Stage 02: Analytic 3D curl-like turbulence field (divergence-free swirling airflow).
 * Writes directly into `out` with zero heap allocation.
 */
export function sampleCurlWind(
  x: number,
  y: number,
  z: number,
  timeSec: number,
  out: Vec3Like,
): void {
  const f = 1.65;
  const t = timeSec * 2.4;
  // Analytic curl of a smooth 3D trigonometric vector potential
  out.x = Math.cos(z * f + t) * 0.9 - Math.sin(y * f * 1.3 - t * 0.8) * 0.65;
  out.y = Math.sin(x * f - t * 1.1) * 0.45 + Math.cos(z * f * 1.2 + t) * 0.35;
  out.z = Math.sin(x * f * 1.1 + t * 0.9) * 0.9 + Math.cos(y * f + t * 1.2) * 0.55;
}

/**
 * Stage 03: Exact 3D card surface OBB collision test (supports tapped card Y rotation).
 * Returns whether the particle struck the card face plus surface UV coordinates in [0, 1].
 */
export function testCardSurfaceCollision(
  px: number,
  py: number,
  pz: number,
  cardX: number,
  cardZ: number,
  cardTopY: number,
  cardRotY: number,
  cardWidth: number,
  cardDepth: number,
): CardCollisionResult {
  const dx = px - cardX;
  const dz = pz - cardZ;
  const cosR = Math.cos(-cardRotY);
  const sinR = Math.sin(-cardRotY);
  const localX = dx * cosR - dz * sinR;
  const localZ = dx * sinR + dz * cosR;

  const halfW = cardWidth * 0.5;
  const halfD = cardDepth * 0.5;
  const withinBounds =
    Math.abs(localX) <= halfW &&
    Math.abs(localZ) <= halfD &&
    py <= cardTopY + 0.085 &&
    py >= cardTopY - 0.32;

  const u = THREE.MathUtils.clamp((localX + halfW) / Math.max(0.001, cardWidth), 0, 1);
  // Three.js PlaneGeometry rotated -PI/2 around X maps local -Z to v=1 and +Z to v=0
  const v = THREE.MathUtils.clamp(1 - (localZ + halfD) / Math.max(0.001, cardDepth), 0, 1);

  return { hit: withinBounds, u, v, localX, localZ };
}

export const WIND_RIBBON_SEGMENTS = 18;
export const WIND_RIBBON_VERTS = (WIND_RIBBON_SEGMENTS + 1) * 2;

/**
 * Builds a smooth curved 3D blizzard wind-trail ribbon from `origin` down across
 * `target` into a pre-allocated Float32Array (zero heap allocation).
 * Flares slightly wider as it sweeps over the card face.
 */
export function fillWindRibbonPositions(
  outPositions: Float32Array,
  origin: Vec3Like,
  target: Vec3Like,
  curveSign: number,
  lateralSpread: number,
  baseWidth: number,
): void {
  const dx = target.x - origin.x;
  const dz = target.z - origin.z;
  const horizLen = Math.max(0.25, Math.hypot(dx, dz));
  // Horizontal perpendicular vector for graceful S-curve swirl and ribbon width
  const perpX = -dz / horizLen;
  const perpZ = dx / horizLen;

  for (let i = 0; i <= WIND_RIBBON_SEGMENTS; i += 1) {
    const t = i / WIND_RIBBON_SEGMENTS;
    // Slight overshoot past card center so the wind visually sweeps across the card face
    const travel = t * 1.18;
    const swirl =
      Math.sin(t * Math.PI * 1.45) * 0.34 * curveSign +
      lateralSpread * (0.28 + 0.72 * t);

    const cx = origin.x + dx * travel + perpX * swirl;
    const cz = origin.z + dz * travel + perpZ * swirl;
    // Smooth descending arc: starts high at emitter, swoops gently just above card surface
    const yEase = Math.pow(1 - t, 1.55);
    const cy = Math.max(
      target.y + 0.05,
      target.y + 0.06 + (origin.y - target.y) * yEase + Math.sin(t * Math.PI) * 0.14,
    );

    // Taper smoothly at both ends and flare slightly wider near card impact (t ~ 0.65-0.88)
    const widthEnv = Math.sin(t * Math.PI) * (0.7 + 0.65 * t);
    const halfW = baseWidth * 0.5 * widthEnv;

    const vIdx = i * 2 * 3;
    outPositions[vIdx] = cx - perpX * halfW;
    outPositions[vIdx + 1] = cy + halfW * 0.18;
    outPositions[vIdx + 2] = cz - perpZ * halfW;

    outPositions[vIdx + 3] = cx + perpX * halfW;
    outPositions[vIdx + 4] = cy - halfW * 0.18;
    outPositions[vIdx + 5] = cz + perpZ * halfW;
  }
}

// ============================================================================
// FULL-BOARD BLIZZARD FREEZE (AoE) LAYOUT & SEQUENTIAL WAVE PROPAGATION MATH
// ============================================================================

export interface BlizzardZoneLayout {
  centerX: number;
  centerZ: number;
  width: number;
  depth: number;
  /** World-space origin of the Stage 01 volumetric vortex emitter (upper-left corner of zone) */
  vortexX: number;
  vortexZ: number;
}

/**
 * Resolves the 3D board bounding rectangle for a Full-Board Blizzard Freeze sweep
 * (enemy row, player row, or full board when both sides are frozen).
 */
export function resolveBlizzardZoneLayout(side: PlayerId | 'BOTH'): BlizzardZoneLayout {
  if (side === 'ai') {
    return {
      centerX: 0,
      centerZ: -1.45,
      width: 11.4,
      depth: 3.9,
      vortexX: -5.4,
      vortexZ: -2.9,
    };
  }
  if (side === 'player') {
    return {
      centerX: 0,
      centerZ: 1.45,
      width: 11.4,
      depth: 3.9,
      vortexX: -5.4,
      vortexZ: 0.2,
    };
  }
  return {
    centerX: 0,
    centerZ: 0,
    width: 11.8,
    depth: 7.2,
    vortexX: -5.6,
    vortexZ: -3.1,
  };
}

/**
 * Stage 03: Computes the normalized sweep time `t_offset` in [0.08, 0.88] at which the
 * diagonal Frost Wavefront Line crosses a given 3D card slot (sweeping left-to-right
 * with a subtle diagonal front tilt).
 */
export function computeSlotWaveTriggerTime(
  slotX: number,
  slotZ: number,
  layout: BlizzardZoneLayout,
): number {
  const u = THREE.MathUtils.clamp((slotX - (layout.centerX - layout.width * 0.5)) / layout.width, 0, 1);
  const v = THREE.MathUtils.clamp((slotZ - (layout.centerZ - layout.depth * 0.5)) / layout.depth, 0, 1);
  // Diagonal sweep projection: mostly left->right (0.82) with mild top->bottom slant (0.18)
  const diag = u * 0.82 + v * 0.18;
  return THREE.MathUtils.clamp(0.08 + diag * 0.78, 0.08, 0.88);
}

// ============================================================================
// STAGE 01-03 GLSL SHADERS: THREE.Points Snowflake & Ice Crystal Atlas
// ============================================================================

export const FREEZE_POINTS_VERTEX = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;
  attribute float aTile;
  attribute float aRot;
  attribute float aSticky;

  uniform float uPixelRatio;

  varying float vAlpha;
  varying float vTile;
  varying float vRot;
  varying float vSticky;

  void main() {
    vAlpha = aAlpha;
    vTile = aTile;
    vRot = aRot;
    vSticky = aSticky;

    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPos;
    float depth = max(1.0, -mvPos.z);
    gl_PointSize = clamp(aSize * uPixelRatio * (340.0 / depth), 0.0, 128.0);
  }
`;

export const FREEZE_POINTS_FRAGMENT = /* glsl */ `
  precision highp float;

  uniform sampler2D uAtlas;
  uniform float uIntensity;

  varying float vAlpha;
  varying float vTile;
  varying float vRot;
  varying float vSticky;

  void main() {
    if (vAlpha <= 0.01) discard;

    // Rotate gl_PointCoord around tile center
    vec2 centered = gl_PointCoord - 0.5;
    float c = cos(vRot);
    float s = sin(vRot);
    vec2 rotUv = vec2(centered.x * c - centered.y * s, centered.x * s + centered.y * c) + 0.5;
    if (rotUv.x < 0.02 || rotUv.x > 0.98 || rotUv.y < 0.02 || rotUv.y > 0.98) discard;

    // Select 1 of 4 quadrants in 2x2 snowflake-atlas.png with inset clamping to prevent tile bleed
    float tileIdx = floor(vTile + 0.5);
    float col = mod(tileIdx, 2.0);
    float row = floor(tileIdx * 0.5);
    vec2 innerUv = clamp(rotUv, 0.03, 0.97) * 0.5;
    // Flip row so tile 0/1 are top row, 2/3 are bottom row in WebGL texture coords
    vec2 atlasUv = vec2(col * 0.5 + innerUv.x, (1.0 - row) * 0.5 + innerUv.y);

    vec4 tex = texture2D(uAtlas, atlasUv);
    float alpha = tex.a * vAlpha * uIntensity;
    if (alpha <= 0.015) discard;

    // Sticky contact points flash slightly brighter glacial cyan-white as they anchor on the card
    vec3 flightTint = vec3(0.86, 0.96, 1.05);
    vec3 stickyTint = vec3(1.15, 1.42, 1.75);
    vec3 color = tex.rgb * mix(flightTint, stickyTint, vSticky) * mix(0.78, 1.15, uIntensity);

    gl_FragColor = vec4(color, clamp(alpha, 0.0, 0.98));
  }
`;

// ============================================================================
// STAGE 02 GLSL SHADERS: Airy Curved Blizzard Wind Leading Ribbons
// ============================================================================

export const WIND_RIBBON_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const WIND_RIBBON_FRAGMENT = /* glsl */ `
  precision highp float;

  uniform float uProgress;
  uniform float uIntensity;
  uniform float uPhase;

  varying vec2 vUv;

  void main() {
    // Traveling gust head sweeping along vUv.x (0 = emitter -> 1 = card surface)
    float head = mix(-0.12, 1.24, 1.0 - pow(1.0 - uProgress, 1.65));
    float distBehind = head - vUv.x;
    if (distBehind < -0.06 || distBehind > 0.68) discard;

    // Soft cross-ribbon profile: crisp wispy core + translucent misty edges
    float crossD = abs(vUv.y - 0.5) * 2.0;
    float coreLine = exp(-crossD * crossD * 14.0);
    float mistEdge = exp(-crossD * crossD * 3.4);

    // Subtle multi-strand airflow streaks along the ribbon
    float strand = 0.7 + 0.3 * sin(vUv.y * 18.84 + vUv.x * 9.0 - uProgress * 12.0 + uPhase);

    float headGlow = exp(-pow(distBehind / 0.11, 2.0));
    float tailFade = smoothstep(0.66, 0.0, distBehind) * step(-0.05, distBehind);
    float endTaper = smoothstep(0.0, 0.08, vUv.x) * (1.0 - smoothstep(0.86, 1.0, vUv.x));
    float timeEnv = smoothstep(0.0, 0.12, uProgress) * (1.0 - smoothstep(0.68, 1.0, uProgress));

    float energy = (headGlow * 0.85 + tailFade * 0.52) * strand * endTaper * timeEnv;
    float alpha = clamp((mistEdge * 0.46 + coreLine * 0.52) * energy, 0.0, 0.58) * uIntensity;
    if (alpha <= 0.01) discard;

    vec3 mistCol = vec3(0.42, 0.84, 1.05);
    vec3 coreCol = vec3(0.95, 0.99, 1.22);
    vec3 col = mix(mistCol, coreCol, clamp(coreLine * 0.72 + headGlow * 0.45, 0.0, 1.0));

    gl_FragColor = vec4(col, alpha);
  }
`;

// ============================================================================
// STAGE 04 GLSL SHADERS: Full-Plate (85-95%) 3D Card Frost & Ice Block Shader
// ============================================================================

export const CARD_FROST_SHELL_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  void main() {
    vUv = uv;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewDir = -mvPos.xyz;
    vNormalView = normalMatrix * normal;
    gl_Position = projectionMatrix * mvPos;
  }
`;

export const CARD_FROST_SHELL_FRAGMENT = /* glsl */ `
  precision highp float;

  uniform sampler2D uFrostMap;
  uniform sampler2D uFrostNormalMap;
  uniform float uTime;
  uniform float uProgress;
  uniform float uThaw;
  uniform float uIntensity;
  uniform int uSeedCount;
  uniform vec2 uSeeds[6];

  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  void main() {
    if (uProgress <= 0.002) discard;

    vec4 frostSample = texture2D(uFrostMap, vUv);
    // Luminance of frost-map.png drives crystalline ridge height and growth veins
    float frostHeight = dot(frostSample.rgb, vec3(0.299, 0.587, 0.114));

    // Unpack tangent-space normal map and combine with view-space surface normal
    vec3 mapN = texture2D(uFrostNormalMap, vUv).xyz * 2.0 - 1.0;
    vec3 N = normalize(vNormalView);
    vec3 V = normalize(vViewDir);
    // Construct stable tangent frame for horizontal card plate
    vec3 upRef = abs(N.y) < 0.95 ? vec3(0.0, 1.0, 0.0) : vec3(0.0, 0.0, 1.0);
    vec3 T = normalize(cross(upRef, N));
    vec3 B = cross(N, T);
    vec3 perturbedN = normalize(N + (T * mapN.x + B * mapN.y) * 0.72);

    // Compute perimeter edge proximity (all 4 card borders creep inward)
    vec2 borderDist = min(vUv, 1.0 - vUv);
    float minEdge = min(borderDist.x, borderDist.y);
    float edgeMask = 1.0 - smoothstep(0.0, 0.44, minEdge);

    // Corner crystal grip: triangular frost shards creeping inward from all 4 corners
    vec2 cornerDist = abs(vUv - 0.5) * 2.0;
    float cornerFactor = smoothstep(0.42, 0.98, (cornerDist.x + cornerDist.y) * 0.56);

    // Crisp procedural fracture cracks & hexagonal crystal facets (pure ALU, zero extra textures)
    vec2 centeredUv = vUv - 0.5;
    float ang = atan(centeredUv.y, centeredUv.x);
    float radial = length(centeredUv);
    float crackWaveA = abs(sin(ang * 6.0 + frostHeight * 4.2 + radial * 7.5));
    float crackWaveB = abs(sin(ang * 10.0 - frostHeight * 3.6 + (vUv.x - vUv.y) * 9.0));
    float sharpCracks = (1.0 - smoothstep(0.0, 0.085, crackWaveA)) * smoothstep(0.14, 0.48, radial)
                      + (1.0 - smoothstep(0.0, 0.06, crackWaveB)) * smoothstep(0.24, 0.56, radial) * 0.72;
    sharpCracks = clamp(sharpCracks, 0.0, 1.0);

    // High-contrast dendritic frost veins extracted from frost-map.webp
    float crystalVeins = smoothstep(0.26, 0.74, frostHeight);
    float sharpRidges = smoothstep(0.56, 0.90, frostHeight);

    // Compute Stage 03 Sticky Contact Seed proximity (ice blooms from snowflake impact points)
    float seedMask = 0.0;
    for (int i = 0; i < 6; i++) {
      if (i < uSeedCount) {
        float d = distance(vUv, uSeeds[i]);
        seedMask = max(seedMask, 1.0 - smoothstep(0.0, 0.62, d));
      }
    }

    // Combined organic growth field: edges + corner crystals + sticky impacts + dendritic frost veins
    float growthPotential = clamp(
      max(max(edgeMask * 0.90, cornerFactor * 0.92), seedMask * 0.95) * 0.62 + frostHeight * 0.58 + 0.14,
      0.0,
      1.0
    );
    float threshold = mix(1.08, 0.06, uProgress);
    float iceMask = smoothstep(threshold - 0.14, threshold + 0.10, growthPotential);

    // Subtle crystalline shimmer crest right along the advancing freeze front
    float frontBand = smoothstep(threshold - 0.16, threshold - 0.02, growthPotential) *
                      (1.0 - smoothstep(threshold - 0.02, threshold + 0.14, growthPotential)) *
                      step(0.01, uProgress) * (1.0 - smoothstep(0.88, 1.0, uProgress));

    // Thaw / Shatter dissolve: ice fractures along dark veins with bright cyan fracture flash
    float thawCut = uThaw * 1.15 - 0.08;
    float thawAlive = 1.0 - smoothstep(thawCut - 0.06, thawCut + 0.08, 1.0 - frostHeight);
    float shatterFlash = step(0.01, uThaw) *
                         smoothstep(thawCut - 0.10, thawCut, 1.0 - frostHeight) *
                         (1.0 - smoothstep(thawCut, thawCut + 0.10, 1.0 - frostHeight));
    float finalMask = iceMask * thawAlive;
    if (finalMask <= 0.015 && shatterFlash <= 0.02) discard;

    // View-space icy lighting (directional top-right key light + Fresnel rim + glacial specular)
    vec3 L = normalize(vec3(0.35, 0.85, 0.42));
    vec3 H = normalize(L + V);
    float ndotl = clamp(dot(perturbedN, L), 0.0, 1.0);
    float spec = pow(clamp(dot(perturbedN, H), 0.0, 1.0), 38.0);
    float fresnel = pow(1.0 - clamp(abs(dot(perturbedN, V)), 0.0, 1.0), 2.2);

    // Gentle moving crystalline glint while idle frozen
    float sweep = 0.5 + 0.5 * sin(vUv.x * 7.5 + vUv.y * 5.5 - uTime * 1.55);
    float glint = pow(sweep, 7.0) * (sharpRidges * 0.65 + sharpCracks * 0.55) * 0.55;

    // Two-tone beveled crystal frame: crisp outer glacial edge + deep arctic inner bevel
    float outerRim = 1.0 - smoothstep(0.0, 0.055, minEdge);
    float innerBevel = smoothstep(0.035, 0.075, minEdge) * (1.0 - smoothstep(0.075, 0.145, minEdge));
    float frameZone = clamp(outerRim + cornerFactor * 0.78 + edgeMask * 0.45, 0.0, 1.0);

    vec3 deepArctic = vec3(0.03, 0.17, 0.40);
    vec3 midIce = vec3(0.16, 0.62, 0.94);
    vec3 frostCrest = vec3(0.92, 0.98, 1.06);

    // High-contrast glacial shading: deep sapphire bevels & valleys vs razor-bright crystal veins/cracks
    vec3 baseCol = mix(deepArctic, midIce, clamp(crystalVeins * 0.78 + ndotl * 0.24, 0.0, 1.0));
    baseCol = mix(baseCol, deepArctic * 0.78, innerBevel * 0.65);
    baseCol = mix(
      baseCol,
      frostCrest,
      clamp(sharpRidges * 0.76 + sharpCracks * 0.72 + outerRim * 0.85 + cornerFactor * crystalVeins * 0.45, 0.0, 1.0)
    );

    // Controlled emissive so crystal lines & edges stay sharp without washing out the card center
    vec3 emissive = vec3(0.16, 0.64, 1.04) * (fresnel * 0.52 + outerRim * 0.36 + cornerFactor * 0.18) +
                    vec3(0.86, 0.97, 1.18) * (spec * 0.85 + glint + sharpCracks * 0.38 + frontBand * 0.85 + shatterFlash * 1.55);

    vec3 finalCol = (baseCol + emissive) * mix(0.76, 1.02, uIntensity);

    // Clearer center window (art stays legible) with opaque, crisp frost frame, corner shards & fracture veins
    float centerWindowAlpha = 0.18 + crystalVeins * 0.34 + sharpRidges * 0.24;
    float structuralAlpha = clamp(
      centerWindowAlpha + frameZone * 0.42 + sharpCracks * 0.42 + outerRim * 0.44 + fresnel * 0.14,
      0.0,
      0.95
    );
    float alpha = clamp(finalMask * structuralAlpha + shatterFlash * 0.78, 0.0, 0.95) * uIntensity;

    if (alpha <= 0.01) discard;
    gl_FragColor = vec4(finalCol, alpha);
  }
`;

// ============================================================================
// FULL-BOARD BLIZZARD GLSL SHADERS (Stage 01 Vortex + Stage 03/04 Wave & Global Frost)
// ============================================================================

export const BLIZZARD_VORTEX_FRAGMENT = /* glsl */ `
  precision highp float;

  uniform float uProgress;
  uniform float uTime;
  uniform float uIntensity;

  varying vec2 vUv;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;

    float angle = atan(p.y, p.x);
    // Logarithmic blizzard spiral arms spinning rapidly at the emitter origin
    float spiral1 = 0.5 + 0.5 * sin(angle * 4.0 - r * 8.5 + uTime * 7.5);
    float spiral2 = 0.5 + 0.5 * sin(angle * 6.0 - r * 12.0 + uTime * 10.0);
    float arms = smoothstep(0.28, 0.92, spiral1 * 0.65 + spiral2 * 0.35);

    float radialMask = smoothstep(1.0, 0.18, r) * smoothstep(0.02, 0.22, r);
    float eyeGlow = exp(-r * r * 6.5) * 0.75;
    float env = smoothstep(0.0, 0.15, uProgress) * (1.0 - smoothstep(0.55, 1.0, uProgress));

    float energy = (arms * radialMask * 0.95 + eyeGlow) * env;
    float alpha = clamp(energy * 0.72, 0.0, 0.72) * uIntensity;
    if (alpha <= 0.01) discard;

    vec3 col = mix(vec3(0.25, 0.72, 1.0), vec3(0.92, 0.98, 1.25), clamp(eyeGlow + arms * 0.5, 0.0, 1.0));
    gl_FragColor = vec4(col, alpha);
  }
`;

/**
 * Stage 02 Fog Bank + Stage 03 Glowing Frost Wavefront Line + Stage 04 Global Crystalline Ice Overlay.
 * Uses real `frost-map.png` + `frost-normal.png` tiled across the board zone.
 */
export const BLIZZARD_BOARD_FROST_FRAGMENT = /* glsl */ `
  precision highp float;

  uniform sampler2D uFrostMap;
  uniform sampler2D uFrostNormalMap;
  uniform float uWaveProgress;
  uniform float uFade;
  uniform float uTime;
  uniform float uIntensity;
  uniform vec2 uTileScale;

  varying vec2 vUv;

  void main() {
    if (uFade <= 0.005) discard;

    // Sample tiled real PNG frost crystal height & tangent-space normal maps
    vec2 tiledUv = fract(vUv * uTileScale);
    vec4 frostTex = texture2D(uFrostMap, tiledUv);
    float crystalH = dot(frostTex.rgb, vec3(0.299, 0.587, 0.114));
    vec3 mapN = texture2D(uFrostNormalMap, tiledUv).xyz * 2.0 - 1.0;

    // Diagonal sweep coordinate matching computeSlotWaveTriggerTime (left->right with mild slant)
    // Note: PlaneGeometry rotated -PI/2 has vUv.y = 1 at -Z (top) and 0 at +Z (bottom)
    float diagCoord = vUv.x * 0.82 + (1.0 - vUv.y) * 0.18;
    float jaggedEdge = (crystalH - 0.5) * 0.085 + sin(vUv.y * 22.0 + uTime * 3.0) * 0.014;
    float frontPos = mix(-0.12, 1.18, 1.0 - pow(1.0 - clamp(uWaveProgress, 0.0, 1.0), 1.45));
    float distBehind = (frontPos + jaggedEdge) - diagCoord;

    // Soft edge mask so the board frost blends naturally into the arena perimeter
    vec2 edgeD = min(vUv, 1.0 - vUv);
    float boardMask = smoothstep(0.0, 0.09, edgeD.x) * smoothstep(0.0, 0.12, edgeD.y);
    float outerRim = (1.0 - smoothstep(0.0, 0.12, min(edgeD.x, edgeD.y))) * boardMask;

    // Stage 02: Swirling cold fog bank rolling just ahead of the wavefront
    float fogAhead = exp(-pow((distBehind + 0.14) / 0.18, 2.0)) *
                     (0.55 + 0.45 * sin(vUv.x * 16.0 - uTime * 4.5 + sin(vUv.y * 12.0) * 1.5)) *
                     (1.0 - smoothstep(0.85, 1.0, uWaveProgress));

    // Stage 03: Electric-cyan/white Frost Wavefront Line sweeping sequentially across grid slots
    float waveCrest = exp(-pow(distBehind / 0.042, 2.0)) * (0.75 + 0.45 * crystalH) *
                      (1.0 - smoothstep(0.92, 1.0, uWaveProgress));
    float waveHalo = exp(-pow(distBehind / 0.11, 2.0)) * 0.45 *
                     (1.0 - smoothstep(0.92, 1.0, uWaveProgress));

    // Stage 04: Global Crystalline Ice Overlay behind the wavefront
    float frozenBehind = smoothstep(-0.02, 0.09, distBehind);
    vec3 N = normalize(vec3(mapN.x * 0.65, 1.0, mapN.y * 0.65));
    vec3 L = normalize(vec3(0.32, 0.88, 0.36));
    vec3 V = normalize(vec3(0.0, 0.85, 0.52));
    vec3 H = normalize(L + V);
    float spec = pow(clamp(dot(N, H), 0.0, 1.0), 28.0);
    float shimmer = pow(0.5 + 0.5 * sin(vUv.x * 14.0 + vUv.y * 9.0 - uTime * 2.2), 5.0) * crystalH * 0.35;

    // Dark contrast backing right under the bright frost crest so it pops on bright snow/marble boards
    float darkBack = exp(-pow((distBehind - 0.02) / 0.09, 2.0)) * 0.34 *
                     (1.0 - smoothstep(0.92, 1.0, uWaveProgress));

    vec3 deepGlacier = vec3(0.06, 0.32, 0.56);
    vec3 iceMid = vec3(0.36, 0.78, 0.98);
    vec3 iceBright = vec3(0.92, 0.98, 1.28);

    vec3 crustCol = mix(deepGlacier, iceMid, clamp(0.35 + crystalH * 0.65, 0.0, 1.0));
    crustCol = mix(crustCol, iceBright, clamp(smoothstep(0.58, 0.95, crystalH) * 0.7 + spec * 0.85 + shimmer + outerRim * 0.35, 0.0, 1.0));

    vec3 finalCol = crustCol * frozenBehind +
                    vec3(0.62, 0.88, 1.05) * fogAhead * 0.55 +
                    iceBright * (waveCrest * 1.45 + waveHalo * 0.55);
    finalCol = mix(vec3(0.04, 0.14, 0.28), finalCol, clamp(frozenBehind + waveCrest * 1.5 + fogAhead, 0.0, 1.0));

    float crustAlpha = frozenBehind * (0.28 + crystalH * 0.34 + outerRim * 0.25);
    float alpha = clamp(
      max(crustAlpha + waveCrest * 0.95 + waveHalo * 0.45 + fogAhead * 0.32, darkBack) * boardMask * uFade,
      0.0,
      0.86
    ) * uIntensity;

    if (alpha <= 0.01) discard;
    gl_FragColor = vec4(finalCol * mix(0.76, 1.04, uIntensity), alpha);
  }
`;
