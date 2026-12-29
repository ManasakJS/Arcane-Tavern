import * as THREE from 'three';
import type { PlayerId } from '@/engine/types';
import type { VfxPreset } from '@/vfx/types';
import { ARENA_SURFACE_Y } from './arenaSlotCoords';

// ============================================================================
// BURN TEXTURE ASSET REGISTRY (public/vfx/burn/*.png)
// ============================================================================

const PUBLIC_BASE = (import.meta.env?.BASE_URL ?? '/').replace(/\/?$/, '/');

export const BURN_TEXTURE_PATHS = {
  flameAtlas: `${PUBLIC_BASE}vfx/burn/flame-atlas.webp`,
  charCracksMap: `${PUBLIC_BASE}vfx/burn/char-cracks-map.webp`,
  charCracksNormal: `${PUBLIC_BASE}vfx/burn/char-cracks-normal.webp`,
} as const;

export interface BurnTextureSet {
  flameAtlas: THREE.Texture;
  charCracksMap: THREE.Texture;
  charCracksNormal: THREE.Texture;
}

let cachedTextures: BurnTextureSet | null = null;
let textureRefCount = 0;

function createFallbackDataTexture(r: number, g: number, b: number, a: number): THREE.DataTexture {
  const data = new Uint8Array([r, g, b, a]);
  const tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Loads and shares the 3 real PNG textures for the 4-Stage Burn Pipeline.
 * Safe in headless/jsdom environments (falls back gracefully when Image/fetch unavailable).
 */
export function acquireBurnTextures(onLoaded?: () => void): BurnTextureSet {
  textureRefCount += 1;
  if (cachedTextures) return cachedTextures;

  const isBrowser = typeof window !== 'undefined' && typeof Image !== 'undefined';
  if (!isBrowser) {
    cachedTextures = {
      flameAtlas: createFallbackDataTexture(255, 160, 48, 255),
      charCracksMap: createFallbackDataTexture(110, 180, 128, 255),
      charCracksNormal: createFallbackDataTexture(128, 128, 255, 255),
    };
    return cachedTextures;
  }

  const loader = new THREE.TextureLoader();

  const flameAtlas = loader.load(BURN_TEXTURE_PATHS.flameAtlas, () => onLoaded?.());
  flameAtlas.colorSpace = THREE.SRGBColorSpace;
  flameAtlas.wrapS = THREE.ClampToEdgeWrapping;
  flameAtlas.wrapT = THREE.ClampToEdgeWrapping;
  flameAtlas.minFilter = THREE.LinearMipmapLinearFilter;
  flameAtlas.magFilter = THREE.LinearFilter;

  const charCracksMap = loader.load(BURN_TEXTURE_PATHS.charCracksMap, () => onLoaded?.());
  charCracksMap.colorSpace = THREE.NoColorSpace; // packed height/vein/dissolve data channels
  charCracksMap.wrapS = THREE.RepeatWrapping;
  charCracksMap.wrapT = THREE.RepeatWrapping;
  charCracksMap.minFilter = THREE.LinearMipmapLinearFilter;
  charCracksMap.magFilter = THREE.LinearFilter;

  const charCracksNormal = loader.load(BURN_TEXTURE_PATHS.charCracksNormal, () => onLoaded?.());
  charCracksNormal.colorSpace = THREE.NoColorSpace; // linear space required for normal maps
  charCracksNormal.wrapS = THREE.RepeatWrapping;
  charCracksNormal.wrapT = THREE.RepeatWrapping;
  charCracksNormal.minFilter = THREE.LinearMipmapLinearFilter;
  charCracksNormal.magFilter = THREE.LinearFilter;

  cachedTextures = { flameAtlas, charCracksMap, charCracksNormal };
  return cachedTextures;
}

export function releaseBurnTextures(): void {
  textureRefCount = Math.max(0, textureRefCount - 1);
  if (textureRefCount === 0 && cachedTextures) {
    cachedTextures.flameAtlas.dispose();
    cachedTextures.charCracksMap.dispose();
    cachedTextures.charCracksNormal.dispose();
    cachedTextures = null;
  }
}

// ============================================================================
// STAGE 03 -> STAGE 04 ZERO-ALLOC IGNITION CONTACT SEED BRIDGE
// ============================================================================

export const MAX_BURN_CONTACT_SEEDS = 6;

export interface CardBurnContactState {
  seeds: THREE.Vector2[];
  seedCount: number;
  lastImpactMs: number;
  flareMs: number;
  combustionMs: number;
}

const cardBurnContacts = new Map<string, CardBurnContactState>();

function ensureBurnContactState(instanceId: string, nowMs: number): CardBurnContactState {
  let state = cardBurnContacts.get(instanceId);
  if (!state) {
    state = {
      seeds: Array.from({ length: MAX_BURN_CONTACT_SEEDS }, () => new THREE.Vector2(0.5, 0.5)),
      seedCount: 0,
      lastImpactMs: nowMs,
      flareMs: -1e9,
      combustionMs: -1e9,
    };
    cardBurnContacts.set(instanceId, state);
  }
  return state;
}

export function getCardBurnContacts(instanceId: string): CardBurnContactState | undefined {
  return cardBurnContacts.get(instanceId);
}

export function recordCardBurnContact(instanceId: string, u: number, v: number, nowMs: number): void {
  const state = ensureBurnContactState(instanceId, nowMs);
  const clampedU = THREE.MathUtils.clamp(u, 0.04, 0.96);
  const clampedV = THREE.MathUtils.clamp(v, 0.04, 0.96);
  const slot =
    state.seedCount < MAX_BURN_CONTACT_SEEDS
      ? state.seedCount
      : state.seedCount % MAX_BURN_CONTACT_SEEDS;
  state.seeds[slot].set(clampedU, clampedV);
  state.seedCount = Math.min(MAX_BURN_CONTACT_SEEDS, state.seedCount + 1);
  state.lastImpactMs = nowMs;
}

export function triggerCardBurnFlare(instanceId: string, nowMs: number): void {
  const state = ensureBurnContactState(instanceId, nowMs);
  state.flareMs = nowMs;
}

export function triggerCardBurnCombustion(instanceId: string, nowMs: number): void {
  const state = ensureBurnContactState(instanceId, nowMs);
  state.combustionMs = nowMs;
}

export function clearCardBurnContacts(instanceId?: string): void {
  if (instanceId) {
    cardBurnContacts.delete(instanceId);
  } else {
    cardBurnContacts.clear();
  }
}

// ============================================================================
// STAGE 01 / 02 / 03 PURE MATH HELPERS (ZERO-ALLOC & UNIT-TESTABLE)
// ============================================================================

export interface BurnVec3Like {
  x: number;
  y: number;
  z: number;
}

export interface BurnCardCollisionResult {
  hit: boolean;
  u: number;
  v: number;
  localX: number;
  localZ: number;
}

export function resolveBurnParticleBudget(preset: VfxPreset, highFx: boolean): number {
  if (preset === 'minimal') return 0;
  if (preset === 'cinematic') return highFx ? 240 : 120;
  return highFx ? 165 : 85;
}

/**
 * Computes Stage 01 Ember Emitter origin slightly upstream & elevated so embers
 * sweep into the target card before curling upward with thermal buoyancy.
 */
export function resolveBurnEmitterOrigin(
  target: BurnVec3Like,
  source: BurnVec3Like | null,
  out: BurnVec3Like,
): BurnVec3Like {
  let dx = 0;
  let dz = 1;
  if (source) {
    dx = source.x - target.x;
    dz = source.z - target.z;
    const len = Math.hypot(dx, dz);
    if (len > 0.05) {
      dx /= len;
      dz /= len;
    } else {
      dx = -0.35;
      dz = target.z < 0 ? 0.85 : -0.85;
    }
  } else {
    dx = -0.35;
    dz = target.z < 0 ? 0.85 : -0.85;
  }

  out.x = target.x + dx * 1.15;
  out.y = Math.max(ARENA_SURFACE_Y + 0.25, target.y + 0.65);
  out.z = target.z + dz * 1.15;
  return out;
}

/**
 * Stage 02: Analytic 3D Thermal Buoyancy + Curl Turbulence force field.
 * Produces upward convection lift (+Y) combined with swirling heat eddies.
 */
export function sampleThermalBuoyancyCurl(
  x: number,
  y: number,
  z: number,
  time: number,
  out: BurnVec3Like,
): BurnVec3Like {
  const fx = x * 1.65 + time * 1.4;
  const fy = y * 2.1 - time * 2.8;
  const fz = z * 1.65 + time * 1.1;

  const swirlX = Math.sin(fy + fz * 0.9) * 1.35 + Math.cos(fz * 1.7 - time * 3.1) * 0.65;
  const swirlZ = Math.cos(fy - fx * 0.9) * 1.35 + Math.sin(fx * 1.7 + time * 2.7) * 0.65;
  const buoyancyY = 2.65 + Math.sin(fx * 1.2 + fz * 1.2 + time * 2.2) * 0.55;

  out.x = swirlX;
  out.y = buoyancyY;
  out.z = swirlZ;
  return out;
}

/**
 * Stage 03: Exact 3D Card OBB surface collision (supports tapped card Y-rotation).
 */
export function testCardBurnCollision(
  px: number,
  py: number,
  pz: number,
  cardCenterX: number,
  cardTopY: number,
  cardCenterZ: number,
  cardRotY: number,
  cardHalfW: number,
  cardHalfD: number,
): BurnCardCollisionResult {
  if (py > cardTopY + 0.12 || py < cardTopY - 0.18) {
    return { hit: false, u: 0.5, v: 0.5, localX: 0, localZ: 0 };
  }

  const dx = px - cardCenterX;
  const dz = pz - cardCenterZ;
  const cos = Math.cos(-cardRotY);
  const sin = Math.sin(-cardRotY);
  const localX = dx * cos - dz * sin;
  const localZ = dx * sin + dz * cos;

  const padW = cardHalfW * 1.04;
  const padD = cardHalfD * 1.04;
  if (Math.abs(localX) <= padW && Math.abs(localZ) <= padD) {
    const u = THREE.MathUtils.clamp(localX / (cardHalfW * 2) + 0.5, 0.02, 0.98);
    const v = THREE.MathUtils.clamp(0.5 - localZ / (cardHalfD * 2), 0.02, 0.98);
    return { hit: true, u, v, localX, localZ };
  }

  return { hit: false, u: 0.5, v: 0.5, localX, localZ };
}

// ============================================================================
// FULL-BOARD INFERNO BURN AoE LAYOUT & WAVE PROPAGATION
// ============================================================================

export interface InfernoZoneLayout {
  centerX: number;
  centerZ: number;
  width: number;
  depth: number;
  startX: number;
  endX: number;
  vortexX: number;
  vortexZ: number;
}

export function resolveInfernoZoneLayout(side: PlayerId | 'BOTH'): InfernoZoneLayout {
  const width = 9.4;
  const startX = -width * 0.5;
  const endX = width * 0.5;

  if (side === 'ai') {
    return {
      centerX: 0,
      centerZ: -1.18,
      width,
      depth: 2.35,
      startX,
      endX,
      vortexX: startX - 0.65,
      vortexZ: -1.42,
    };
  }
  if (side === 'player') {
    return {
      centerX: 0,
      centerZ: 1.18,
      width,
      depth: 2.35,
      startX,
      endX,
      vortexX: startX - 0.65,
      vortexZ: 1.42,
    };
  }
  return {
    centerX: 0,
    centerZ: 0,
    width,
    depth: 4.55,
    startX,
    endX,
    vortexX: startX - 0.85,
    vortexZ: -0.25,
  };
}

/**
 * Computes sequential left-to-right ignition trigger timestamp (seconds)
 * as the fiery shockwave front intersects each card slot.
 */
export function computeInfernoSlotTriggerTime(
  slotX: number,
  layout: InfernoZoneLayout,
  waveDuration: number,
): number {
  const span = Math.max(0.01, layout.endX - layout.startX);
  const norm = THREE.MathUtils.clamp((slotX - layout.startX) / span, 0, 1);
  return 0.14 + norm * waveDuration * 0.78;
}

// ============================================================================
// SWIRLING FLAME & ASH RIBBON GEOMETRY HELPER
// ============================================================================

export const FLAME_RIBBON_SEGMENTS = 24;
export const FLAME_RIBBON_VERTS = (FLAME_RIBBON_SEGMENTS + 1) * 2;

export function fillFlameRibbonPositions(
  positions: Float32Array,
  startX: number,
  startY: number,
  startZ: number,
  endX: number,
  endY: number,
  endZ: number,
  arcHeight: number,
  swayAmp: number,
  width: number,
  phase: number,
): void {
  const dx = endX - startX;
  const dz = endZ - startZ;
  const len = Math.max(0.001, Math.hypot(dx, dz));
  const perpX = -dz / len;
  const perpZ = dx / len;

  for (let i = 0; i <= FLAME_RIBBON_SEGMENTS; i += 1) {
    const t = i / FLAME_RIBBON_SEGMENTS;
    const bell = Math.sin(t * Math.PI);
    const sway = Math.sin(t * Math.PI * 2.4 + phase) * swayAmp * bell;
    const lift = Math.pow(t, 1.35) * arcHeight + Math.sin(t * Math.PI * 1.5 + phase) * 0.14 * bell;

    const cx = startX + dx * t + perpX * sway;
    const cy = startY + (endY - startY) * t + lift;
    const cz = startZ + dz * t + perpZ * sway;

    const halfW = width * (0.35 + 0.65 * bell);
    const base = i * 6;
    positions[base] = cx - perpX * halfW;
    positions[base + 1] = cy + halfW * 0.28;
    positions[base + 2] = cz - perpZ * halfW;

    positions[base + 3] = cx + perpX * halfW;
    positions[base + 4] = cy - halfW * 0.28;
    positions[base + 5] = cz + perpZ * halfW;
  }
}

// ============================================================================
// CUSTOM GLSL SHADERS
// ============================================================================

export const BURN_POINTS_VERTEX = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;
  attribute float aTile;
  attribute float aRot;

  varying float vAlpha;
  varying float vTile;
  varying float vRot;

  uniform float uPixelRatio;

  void main() {
    vAlpha = aAlpha;
    vTile = aTile;
    vRot = aRot;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPos;
    float distScale = 240.0 / max(-mvPos.z, 0.5);
    gl_PointSize = clamp(aSize * distScale * uPixelRatio, 0.0, 148.0);
  }
`;

export const BURN_POINTS_FRAGMENT = /* glsl */ `
  uniform sampler2D uAtlas;
  uniform float uIntensity;

  varying float vAlpha;
  varying float vTile;
  varying float vRot;

  void main() {
    if (vAlpha <= 0.004) discard;
    vec2 pc = gl_PointCoord - 0.5;
    float c = cos(vRot);
    float s = sin(vRot);
    vec2 rpc = vec2(pc.x * c - pc.y * s, pc.x * s + pc.y * c) + 0.5;
    if (rpc.x < 0.0 || rpc.x > 1.0 || rpc.y < 0.0 || rpc.y > 1.0) discard;

    float tileIdx = floor(vTile + 0.5);
    float col = mod(tileIdx, 2.0);
    float row = floor(tileIdx / 2.0);
    // Flip Y for WebGL texture coords (row 0 = top half)
    vec2 uv = vec2(col * 0.5 + rpc.x * 0.5, (1.0 - row) * 0.5 + (1.0 - rpc.y) * 0.5);

    vec4 tex = texture2D(uAtlas, uv);
    float alpha = tex.a * vAlpha;
    if (alpha <= 0.008) discard;

    // HDR boost on flames/sparks (tiles 0..2), softer dark smoke on tile 3
    float hdr = tileIdx > 2.5 ? 0.95 : (1.55 * uIntensity);
    gl_FragColor = vec4(tex.rgb * hdr, alpha);
  }
`;

export const FLAME_RIBBON_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const FLAME_RIBBON_FRAGMENT = /* glsl */ `
  uniform float uProgress;
  uniform float uTime;
  uniform float uIntensity;

  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  void main() {
    float head = uProgress * 1.32;
    float tail = max(0.0, head - 0.56);
    float along = smoothstep(tail, tail + 0.22, vUv.x) * (1.0 - smoothstep(head - 0.14, head, vUv.x));
    float edgeFade = smoothstep(0.0, 0.28, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
    float n = noise(vec2(vUv.x * 7.5 - uTime * 6.5, vUv.y * 4.5 + uTime * 2.2));
    float n2 = noise(vec2(vUv.x * 14.0 - uTime * 10.0, vUv.y * 8.0));
    float ribbon = along * edgeFade * (0.48 + 0.52 * n);
    float fadeOut = 1.0 - smoothstep(0.72, 1.0, uProgress);
    float alpha = ribbon * fadeOut * 0.78;
    if (alpha <= 0.01) discard;

    vec3 deepFlame = vec3(0.92, 0.18, 0.03);
    vec3 brightAmber = vec3(1.55, 0.62, 0.10);
    vec3 hotCore = vec3(2.2, 1.55, 0.72);
    vec3 col = mix(deepFlame, brightAmber, smoothstep(0.18, 0.65, n));
    col = mix(col, hotCore, smoothstep(0.62, 0.95, n2 * edgeFade));
    gl_FragColor = vec4(col * uIntensity, alpha);
  }
`;

/**
 * Stage 04: Card Burn & Char GLSL Shader.
 * - Stack-scaled charred borders, normal-mapped charcoal plates, glowing molten veins,
 *   flickering rim flames, and live ignition contact blooms while preserving center art & ATK/HP readability.
 * - Flare-up pulse on DoT tick (`uFlare`) and dramatic Edge Disintegration + Alpha Discard on Combustion/Death (`uCombustion`).
 */
export const CARD_BURN_SHELL_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vViewDir;

  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - worldPos.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

export const CARD_BURN_SHELL_FRAGMENT = /* glsl */ `
  uniform sampler2D uCharMap;
  uniform sampler2D uCharNormal;
  uniform float uTime;
  uniform float uBurnGrowth;      // 0..1 ignition creep
  uniform float uStackIntensity;  // 0.35..1.0 scaled by burn stacks
  uniform float uFlare;           // 0..1 DoT tick flare-up pulse
  uniform float uCombustion;      // 0..1 Edge Disintegration & detonation
  uniform float uExtinguish;      // 0..1 fade-out when burn clears
  uniform float uIntensity;       // WCAG brightness governor
  uniform vec2 uSeeds[${MAX_BURN_CONTACT_SEEDS}];
  uniform int uSeedCount;

  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vViewDir;

  void main() {
    if (uBurnGrowth <= 0.005 || uExtinguish >= 0.995) discard;

    vec2 tiledUv = vUv * vec2(1.45, 2.05);
    vec4 charSample = texture2D(uCharMap, tiledUv);
    float charHeight = charSample.r;
    float veinMask = charSample.g;
    float dissolveNoise = charSample.b;

    vec3 nTex = texture2D(uCharNormal, tiledUv).xyz * 2.0 - 1.0;
    vec3 N = normalize(vNormalWorld + vec3(nTex.x * 0.45, 0.0, nTex.y * 0.45));
    vec3 L = normalize(vec3(0.35, 0.85, 0.42));
    float ndl = max(dot(N, L), 0.25);

    // Distance from card edges (0 at border, 0.5 at center)
    float edgeDist = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));

    // Preserve bottom-left ATK & bottom-right HP badge readability during active Burn
    float atkBadgeDist = length((vUv - vec2(0.14, 0.12)) * vec2(1.15, 1.45));
    float hpBadgeDist = length((vUv - vec2(0.86, 0.12)) * vec2(1.15, 1.45));
    float badgeSafe = smoothstep(0.11, 0.22, min(atkBadgeDist, hpBadgeDist));
    // During full combustion, let fire consume even the corners briefly
    float readabilityMask = mix(badgeSafe, 1.0, uCombustion * 0.85);

    // Ignition contact seed blooms from Stage 03 particle impacts
    float seedInfluence = 0.0;
    for (int i = 0; i < ${MAX_BURN_CONTACT_SEEDS}; i++) {
      if (i >= uSeedCount) break;
      float d = distance(vUv, uSeeds[i]);
      seedInfluence = max(seedInfluence, smoothstep(0.28 * uBurnGrowth, 0.03, d));
    }

    // Stack-scaled border char creep (keeps center card artwork crisp)
    float borderReach = mix(0.14, 0.28, uStackIntensity) * uBurnGrowth + uCombustion * 0.34;
    float organicEdge = edgeDist - (dissolveNoise - 0.5) * 0.095;
    float borderMask = 1.0 - smoothstep(borderReach * 0.35, borderReach, organicEdge);

    float burnField = clamp(max(borderMask, seedInfluence * 0.72), 0.0, 1.0) * readabilityMask;

    // Procedural Edge Disintegration & Alpha Discard Threshold on Combustion / Death
    if (uCombustion > 0.02) {
      float eatThresh = uCombustion * 0.72;
      float outerBand = 1.0 - smoothstep(0.0, 0.22, edgeDist);
      float disintegrate = dissolveNoise * 0.78 + edgeDist * 1.15;
      if (disintegrate < eatThresh && outerBand > 0.15) {
        discard;
      }
    }

    // Animated flickering heat pulse
    float flicker = 0.78 + 0.22 * sin(uTime * 11.5 + vUv.x * 16.0 - vUv.y * 12.0);
    float risingWave = 0.5 + 0.5 * sin(vUv.y * 22.0 - uTime * 9.5 + dissolveNoise * 6.0);

    // Charred obsidian/ash crust color
    vec3 charBase = vec3(0.08, 0.05, 0.04) * (0.55 + 0.55 * charHeight) * ndl;

    // Glowing molten veins inside the charred border
    float moltenPulse = (0.72 + 0.28 * sin(uTime * 5.2 + dissolveNoise * 8.0)) * (1.0 + uFlare * 1.35 + uCombustion * 1.8);
    float activeVeins = veinMask * burnField * moltenPulse;
    vec3 veinCol = mix(vec3(1.15, 0.22, 0.03), vec3(2.35, 1.25, 0.32), smoothstep(0.25, 0.85, veinMask));

    // Incandescent inner burn front & flickering rim flames
    float burnFront = smoothstep(0.08, 0.42, burnField) * (1.0 - smoothstep(0.45, 0.92, burnField));
    float rimFlame = (1.0 - smoothstep(0.0, 0.075, edgeDist)) * (0.55 + 0.45 * risingWave) * uBurnGrowth * readabilityMask;
    vec3 flameCol = mix(vec3(1.45, 0.36, 0.05), vec3(2.45, 1.65, 0.65), risingWave * flicker);

    // Combine charred crust + glowing cracks + fiery rim
    vec3 finalCol = charBase;
    finalCol += veinCol * activeVeins * 1.45;
    finalCol += flameCol * (burnFront * (0.55 + uFlare * 0.9 + uCombustion * 1.4) + rimFlame * (0.85 + uStackIntensity * 0.65 + uFlare * 0.9));

    // Extinguish cool-down: embers dim into dark ash before fading
    finalCol *= (1.0 - uExtinguish * 0.65);

    float charAlpha = burnField * mix(0.58, 0.84, uStackIntensity);
    float glowAlpha = clamp(activeVeins * 0.72 + rimFlame * 0.85 + burnFront * (0.45 + uFlare * 0.4 + uCombustion * 0.55), 0.0, 0.96);
    float alpha = clamp(max(charAlpha, glowAlpha), 0.0, 0.95) * (1.0 - uExtinguish);
    if (alpha <= 0.01) discard;

    gl_FragColor = vec4(finalCol * uIntensity, alpha);
  }
`;

/**
 * Stage 01 Full-Board AoE: Volumetric Firestorm Vortex spiraling fiery funnel.
 */
export const INFERNO_VORTEX_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uProgress;
  uniform float uIntensity;

  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(234.34, 435.345));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;

    float ang = atan(p.y, p.x);
    float spiral = sin(ang * 4.0 + r * 9.5 - uTime * 9.5) * 0.5 + 0.5;
    float n = noise(vec2(ang * 2.5 + uTime * 3.0, r * 6.5 - uTime * 4.5));
    float ring = smoothstep(0.08, 0.42, r) * (1.0 - smoothstep(0.55, 1.0, r));
    float core = exp(-r * r * 5.5);

    float env = smoothstep(0.0, 0.14, uProgress) * (1.0 - smoothstep(0.62, 1.0, uProgress));
    float intensity = (ring * (0.38 + 0.62 * spiral * n) + core * 0.95) * env;
    if (intensity <= 0.015) discard;

    vec3 outerFire = vec3(1.05, 0.22, 0.03);
    vec3 midGold = vec3(1.95, 0.82, 0.14);
    vec3 whiteCore = vec3(2.55, 1.95, 1.05);
    vec3 col = mix(outerFire, midGold, smoothstep(0.15, 0.65, spiral * n + core));
    col = mix(col, whiteCore, core * 0.85);

    gl_FragColor = vec4(col * uIntensity, clamp(intensity * 0.92, 0.0, 0.95));
  }
`;

/**
 * Stage 03 Full-Board AoE: Fiery Shockwave Front sweeping left-to-right across card slots.
 */
export const INFERNO_WAVEFRONT_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uWaveX;      // 0..1 normalized progress across board width
  uniform float uFade;
  uniform float uIntensity;

  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 19.19);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  void main() {
    float n = noise(vec2(vUv.x * 10.0 - uTime * 4.5, vUv.y * 8.0 + uTime * 2.0));
    float curvedFront = uWaveX - (vUv.y - 0.5) * (vUv.y - 0.5) * 0.14 + (n - 0.5) * 0.065;
    float dist = vUv.x - curvedFront;

    // Bright thin leading edge + blazing trailing flame wake
    float leading = exp(-abs(dist) * 26.0);
    float trail = smoothstep(-0.24, 0.0, dist) * (1.0 - smoothstep(0.0, 0.04, dist)) * (0.45 + 0.55 * n);
    float yMask = smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.88, vUv.y);
    float alpha = clamp((leading * 1.15 + trail * 0.78) * yMask * uFade, 0.0, 0.96);
    if (alpha <= 0.01) discard;

    vec3 wakeCol = vec3(1.25, 0.28, 0.04);
    vec3 frontCol = vec3(2.45, 1.55, 0.52);
    vec3 col = mix(wakeCol, frontCol, clamp(leading * 1.1, 0.0, 1.0));
    gl_FragColor = vec4(col * uIntensity, alpha);
  }
`;

/**
 * Stage 04 Full-Board AoE: Global Surface Scorching & Molten Veins overlay.
 * Revealed progressively behind the sweeping shockwave, glows with HDR Bloom,
 * then cools from molten orange -> ember crimson -> dark ash and fades cleanly over ~1.7s.
 */
export const INFERNO_BOARD_SCORCH_FRAGMENT = /* glsl */ `
  uniform sampler2D uCharMap;
  uniform float uTime;
  uniform float uWaveX;      // 0..1 sweep reveal
  uniform float uCoolDown;   // 0 (fresh molten) -> 1 (cooled ash & faded)
  uniform float uIntensity;

  varying vec2 vUv;

  void main() {
    vec2 tiledUv = vUv * vec2(5.2, 2.6);
    vec4 charSample = texture2D(uCharMap, tiledUv);
    float charHeight = charSample.r;
    float veinMask = charSample.g;
    float dissolveNoise = charSample.b;

    // Soft organic reveal behind the sweeping wavefront
    float revealed = 1.0 - smoothstep(uWaveX - 0.12, uWaveX + 0.02, vUv.x + (dissolveNoise - 0.5) * 0.08);
    if (revealed <= 0.005) discard;

    // Soft vignette edges so the scorch blends seamlessly into the arena stone
    float edgeMask =
      smoothstep(0.0, 0.10, vUv.x) * smoothstep(1.0, 0.90, vUv.x) *
      smoothstep(0.0, 0.14, vUv.y) * smoothstep(1.0, 0.86, vUv.y);

    // Molten heat cools faster than the charred ash residue
    float heat = clamp(1.0 - uCoolDown * 1.38, 0.0, 1.0);
    float pulse = 0.82 + 0.18 * sin(uTime * 6.5 + dissolveNoise * 9.0);
    float molten = veinMask * heat * pulse;

    vec3 ashCol = vec3(0.07, 0.04, 0.03) * (0.65 + 0.5 * charHeight);
    vec3 emberRed = vec3(1.35, 0.24, 0.03);
    vec3 moltenGold = vec3(2.45, 1.28, 0.28);
    vec3 veinCol = mix(emberRed, moltenGold, smoothstep(0.28, 0.88, molten));

    vec3 col = ashCol + veinCol * molten * 1.65;

    float fadeOut = 1.0 - smoothstep(0.55, 1.0, uCoolDown);
    float baseAlpha = (0.44 * (0.4 + 0.6 * charHeight) + molten * 0.62) * revealed * edgeMask * fadeOut;
    if (baseAlpha <= 0.01) discard;

    gl_FragColor = vec4(col * uIntensity, clamp(baseAlpha, 0.0, 0.92));
  }
`;
