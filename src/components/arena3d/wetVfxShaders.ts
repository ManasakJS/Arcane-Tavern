import * as THREE from 'three';
import type { VfxPreset } from '@/vfx/types';
import { ARENA_SURFACE_Y } from './arenaSlotCoords';
import { testCardSurfaceCollision, type Vec3Like } from './freezeVfxShaders';

export { testCardSurfaceCollision };

// ============================================================================
// WET TEXTURE ASSET REGISTRY (public/vfx/wet/*.png)
// ============================================================================

const PUBLIC_BASE = (import.meta.env?.BASE_URL ?? '/').replace(/\/?$/, '/');

export const WET_TEXTURE_PATHS = {
  waterAtlas: `${PUBLIC_BASE}vfx/wet/water-atlas.webp`,
  wetBeadsMap: `${PUBLIC_BASE}vfx/wet/wet-beads-map.webp`,
  wetBeadsNormal: `${PUBLIC_BASE}vfx/wet/wet-beads-normal.webp`,
} as const;

export interface WetTextureSet {
  waterAtlas: THREE.Texture;
  wetBeadsMap: THREE.Texture;
  wetBeadsNormal: THREE.Texture;
}

let cachedWetTextures: WetTextureSet | null = null;
let wetTextureRefCount = 0;

function createFallbackDataTexture(r: number, g: number, b: number, a: number): THREE.DataTexture {
  const data = new Uint8Array([r, g, b, a]);
  const tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Loads and shares the 3 real PNG textures for the 4-Stage Wet VFX Pipeline.
 * Safe in headless/jsdom environments (falls back cleanly when Image unavailable).
 */
export function acquireWetTextures(onLoaded?: () => void): WetTextureSet {
  wetTextureRefCount += 1;
  if (cachedWetTextures) return cachedWetTextures;

  const isBrowser = typeof window !== 'undefined' && typeof Image !== 'undefined';
  if (!isBrowser) {
    cachedWetTextures = {
      waterAtlas: createFallbackDataTexture(220, 245, 255, 255),
      wetBeadsMap: createFallbackDataTexture(160, 200, 220, 255),
      wetBeadsNormal: createFallbackDataTexture(128, 128, 255, 255),
    };
    return cachedWetTextures;
  }

  const loader = new THREE.TextureLoader();

  const waterAtlas = loader.load(WET_TEXTURE_PATHS.waterAtlas, () => onLoaded?.());
  waterAtlas.colorSpace = THREE.SRGBColorSpace;
  waterAtlas.wrapS = THREE.ClampToEdgeWrapping;
  waterAtlas.wrapT = THREE.ClampToEdgeWrapping;
  waterAtlas.minFilter = THREE.LinearMipmapLinearFilter;
  waterAtlas.magFilter = THREE.LinearFilter;

  const wetBeadsMap = loader.load(WET_TEXTURE_PATHS.wetBeadsMap, () => onLoaded?.());
  wetBeadsMap.colorSpace = THREE.SRGBColorSpace;
  wetBeadsMap.wrapS = THREE.RepeatWrapping;
  wetBeadsMap.wrapT = THREE.RepeatWrapping;
  wetBeadsMap.minFilter = THREE.LinearMipmapLinearFilter;
  wetBeadsMap.magFilter = THREE.LinearFilter;

  const wetBeadsNormal = loader.load(WET_TEXTURE_PATHS.wetBeadsNormal, () => onLoaded?.());
  // Linear color space is mandatory for tangent-space normal maps
  wetBeadsNormal.colorSpace = THREE.NoColorSpace;
  wetBeadsNormal.wrapS = THREE.RepeatWrapping;
  wetBeadsNormal.wrapT = THREE.RepeatWrapping;
  wetBeadsNormal.minFilter = THREE.LinearMipmapLinearFilter;
  wetBeadsNormal.magFilter = THREE.LinearFilter;

  cachedWetTextures = { waterAtlas, wetBeadsMap, wetBeadsNormal };
  return cachedWetTextures;
}

export function releaseWetTextures(): void {
  wetTextureRefCount = Math.max(0, wetTextureRefCount - 1);
  if (wetTextureRefCount === 0 && cachedWetTextures) {
    cachedWetTextures.waterAtlas.dispose();
    cachedWetTextures.wetBeadsMap.dispose();
    cachedWetTextures.wetBeadsNormal.dispose();
    cachedWetTextures = null;
  }
}

// ============================================================================
// STAGE 03 -> STAGE 04 ZERO-ALLOC RIPPLE IMPACT BRIDGE
// ============================================================================

export const MAX_WET_RIPPLE_SEEDS = 6;

export interface CardWetRippleState {
  /** (u, v, impactTimeSec) for up to 6 concentric ripples propagating simultaneously */
  ripples: THREE.Vector3[];
  nextSlot: number;
  lastImpactSec: number;
}

const cardWetRipples = new Map<string, CardWetRippleState>();

export function getCardWetRipples(instanceId: string): CardWetRippleState | undefined {
  return cardWetRipples.get(instanceId);
}

/**
 * Records a Stage 03 droplet impact point (UV + clock timestamp) so Stage 04
 * propagates crisp concentric water ripples outward across the card surface.
 */
export function recordCardWetRipple(
  instanceId: string,
  u: number,
  v: number,
  timeSec: number,
): void {
  let state = cardWetRipples.get(instanceId);
  if (!state) {
    state = {
      ripples: Array.from({ length: MAX_WET_RIPPLE_SEEDS }, () => new THREE.Vector3(0.5, 0.5, -10)),
      nextSlot: 0,
      lastImpactSec: timeSec,
    };
    cardWetRipples.set(instanceId, state);
  }
  const idx = state.nextSlot % MAX_WET_RIPPLE_SEEDS;
  state.nextSlot = (state.nextSlot + 1) % MAX_WET_RIPPLE_SEEDS;
  state.ripples[idx].set(
    THREE.MathUtils.clamp(u, 0.06, 0.94),
    THREE.MathUtils.clamp(v, 0.06, 0.94),
    timeSec,
  );
  state.lastImpactSec = timeSec;
}

export function clearCardWetRipples(instanceId?: string): void {
  if (instanceId) {
    cardWetRipples.delete(instanceId);
  } else {
    cardWetRipples.clear();
  }
}

// ============================================================================
// STAGE 01 / 02 PURE KINEMATIC HELPERS (ZERO-ALLOC & UNIT-TESTABLE)
// ============================================================================

export const WET_GRAVITY = 9.8;

export function resolveWetParticleBudget(preset: VfxPreset, highFx: boolean): number {
  if (preset === 'minimal') return 0;
  if (preset === 'cinematic') return highFx ? 160 : 80;
  return highFx ? 110 : 56;
}

/**
 * Stage 01: Anchors the splash emitter right above and slightly upstream of the target card
 * so parabolic water arcs rain cleanly down onto the card surface.
 */
export function resolveWetEmitterOrigin(
  source3D: { x: number; z: number } | null,
  target3D: { x: number; z: number },
): Vec3Like {
  if (source3D) {
    const dx = source3D.x - target3D.x;
    const dz = source3D.z - target3D.z;
    const dist = Math.hypot(dx, dz);
    if (dist >= 0.3) {
      const offset = Math.min(dist, 0.95);
      return {
        x: target3D.x + (dx / dist) * offset,
        y: ARENA_SURFACE_Y + 1.25,
        z: target3D.z + (dz / dist) * offset,
      };
    }
  }
  return {
    x: target3D.x - 0.55,
    y: ARENA_SURFACE_Y + 1.35,
    z: target3D.z - 0.35,
  };
}

/**
 * Stage 02: Computes exact parabolic launch velocity (vx, vy, vz) under downward gravity `g`
 * so a droplet launched from `origin` lands on `aim` after `flightTimeSec`.
 */
export function computeParabolicArcVelocity(
  origin: Vec3Like,
  aim: Vec3Like,
  flightTimeSec: number,
  gravity = WET_GRAVITY,
  out: Vec3Like = { x: 0, y: 0, z: 0 },
): Vec3Like {
  const t = Math.max(0.12, flightTimeSec);
  out.x = (aim.x - origin.x) / t;
  out.z = (aim.z - origin.z) / t;
  out.y = (aim.y - origin.y + 0.5 * gravity * t * t) / t;
  return out;
}

// ============================================================================
// STAGE 01-03 GLSL SHADERS: THREE.Points Water Splash, Droplet & Mist Atlas
// ============================================================================

export const WET_POINTS_VERTEX = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;
  attribute float aTile;
  attribute float aRot;
  attribute float aSplash;

  uniform float uPixelRatio;

  varying float vAlpha;
  varying float vTile;
  varying float vRot;
  varying float vSplash;

  void main() {
    vAlpha = aAlpha;
    vTile = aTile;
    vRot = aRot;
    vSplash = aSplash;

    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPos;
    float depth = max(1.0, -mvPos.z);
    gl_PointSize = clamp(aSize * uPixelRatio * (330.0 / depth), 0.0, 120.0);
  }
`;

export const WET_POINTS_FRAGMENT = /* glsl */ `
  precision highp float;

  uniform sampler2D uAtlas;
  uniform float uIntensity;

  varying float vAlpha;
  varying float vTile;
  varying float vRot;
  varying float vSplash;

  void main() {
    if (vAlpha <= 0.01) discard;

    vec2 centered = gl_PointCoord - 0.5;
    float c = cos(vRot);
    float s = sin(vRot);
    vec2 rotUv = vec2(centered.x * c - centered.y * s, centered.x * s + centered.y * c) + 0.5;
    if (rotUv.x < 0.02 || rotUv.x > 0.98 || rotUv.y < 0.02 || rotUv.y > 0.98) discard;

    float tileIdx = floor(vTile + 0.5);
    float col = mod(tileIdx, 2.0);
    float row = floor(tileIdx * 0.5);
    vec2 innerUv = clamp(rotUv, 0.03, 0.97) * 0.5;
    vec2 atlasUv = vec2(col * 0.5 + innerUv.x, (1.0 - row) * 0.5 + innerUv.y);

    vec4 tex = texture2D(uAtlas, atlasUv);
    float alpha = tex.a * vAlpha * uIntensity;
    if (alpha <= 0.015) discard;

    vec3 dropTint = vec3(0.84, 0.97, 1.08);
    vec3 splashTint = vec3(1.08, 1.28, 1.45);
    vec3 color = tex.rgb * mix(dropTint, splashTint, vSplash) * mix(0.78, 1.12, uIntensity);

    gl_FragColor = vec4(color, clamp(alpha, 0.0, 0.96));
  }
`;

// ============================================================================
// STAGE 04 GLSL SHADERS: Glossy Wetness, Concentric Ripples, Beads & Dripping Streaks
// ============================================================================

export const CARD_WET_SHELL_VERTEX = /* glsl */ `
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

export const CARD_WET_SHELL_FRAGMENT = /* glsl */ `
  precision highp float;

  uniform sampler2D uBeadsMap;
  uniform sampler2D uBeadsNormalMap;
  uniform float uTime;
  uniform float uWetness;
  uniform float uIntensity;
  uniform vec3 uRipples[6];

  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  void main() {
    if (uWetness <= 0.005) discard;

    // Static glossy water beads on the card surface
    vec2 beadUv = vUv * vec2(1.15, 1.45);
    float staticBeads = dot(texture2D(uBeadsMap, beadUv).rgb, vec3(0.299, 0.587, 0.114));
    vec3 beadN = texture2D(uBeadsNormalMap, beadUv).xyz * 2.0 - 1.0;

    // Animated dripping water streaks slowly sliding downward (along -vUv.y toward bottom edge)
    vec2 dripUv = vec2(vUv.x * 1.6, vUv.y * 1.1 + uTime * 0.18);
    float dripMask = dot(texture2D(uBeadsMap, dripUv).rgb, vec3(0.299, 0.587, 0.114));
    vec3 dripN = texture2D(uBeadsNormalMap, dripUv).xyz * 2.0 - 1.0;

    // Stage 03 -> Stage 04 Concentric Ripple Propagation from up to 6 droplet impact points
    float rippleRing = 0.0;
    vec2 rippleGrad = vec2(0.0);
    for (int i = 0; i < 6; i++) {
      vec3 rp = uRipples[i];
      float age = uTime - rp.z;
      if (age >= 0.0 && age < 0.72) {
        vec2 dVec = vUv - rp.xy;
        float dist = length(dVec);
        float p = age / 0.72;
        float r1 = mix(0.02, 0.44, 1.0 - pow(1.0 - p, 1.8));
        float r2 = mix(0.01, 0.30, clamp((p - 0.15) / 0.85, 0.0, 1.0));
        float env = smoothstep(0.0, 0.06, p) * (1.0 - smoothstep(0.45, 1.0, p));
        float w1 = exp(-pow((dist - r1) / 0.026, 2.0)) * env;
        float w2 = step(0.15, p) * exp(-pow((dist - r2) / 0.022, 2.0)) * env * 0.65;
        float wave = w1 + w2;
        rippleRing += wave;
        if (dist > 0.001) {
          rippleGrad += (dVec / dist) * wave * 1.4;
        }
      }
    }

    // Perturb view-space normal with water beads, dripping streaks, and live concentric ripples
    vec3 N = normalize(vNormalView);
    vec3 V = normalize(vViewDir);
    vec3 upRef = abs(N.y) < 0.95 ? vec3(0.0, 1.0, 0.0) : vec3(0.0, 0.0, 1.0);
    vec3 T = normalize(cross(upRef, N));
    vec3 B = cross(N, T);
    vec2 combinedN = beadN.xy * 0.68 + dripN.xy * 0.35 + rippleGrad;
    vec3 perturbedN = normalize(N + (T * combinedN.x + B * combinedN.y));

    // Glossy wet low-roughness lighting: crisp specular highlight + diagonal sheen sweep + Fresnel rim
    vec3 L = normalize(vec3(0.38, 0.86, 0.36));
    vec3 H = normalize(L + V);
    float specBroad = pow(clamp(dot(perturbedN, H), 0.0, 1.0), 24.0);
    float specSharp = pow(clamp(dot(perturbedN, H), 0.0, 1.0), 96.0);
    float fresnel = pow(1.0 - clamp(abs(dot(perturbedN, V)), 0.0, 1.0), 2.4);

    // Subtle moving wet diagonal gloss band across the damp card face
    float sheenBand = exp(-pow(((vUv.x * 0.72 + vUv.y * 0.68) - (0.5 + 0.38 * sin(uTime * 0.95))) / 0.16, 2.0));

    // Pooled water meniscus along the 4 edges (especially bottom drip rim)
    vec2 borderD = min(vUv, 1.0 - vUv);
    float edgeRim = 1.0 - smoothstep(0.0, 0.09, min(borderD.x, borderD.y));
    float bottomPool = (1.0 - smoothstep(0.0, 0.14, vUv.y)) * (0.5 + 0.5 * sin(vUv.x * 24.0 + uTime * 2.2));

    // Darkened wet tint (simulates wetAlbedo darkening on damp cardboard) + luminous aqua highlights
    vec3 darkWetTint = vec3(0.03, 0.14, 0.24);
    vec3 aquaSheen = vec3(0.24, 0.78, 0.98);
    vec3 specWhite = vec3(0.92, 0.99, 1.18);

    float beadPeak = smoothstep(0.46, 0.88, max(staticBeads, dripMask * 0.78));
    vec3 col = mix(darkWetTint, aquaSheen, clamp(0.28 + beadPeak * 0.42 + edgeRim * 0.38 + sheenBand * 0.35, 0.0, 1.0));
    col += specWhite * (specSharp * 1.15 + specBroad * 0.38 + rippleRing * 0.95 + bottomPool * 0.28);
    col += aquaSheen * (fresnel * 0.55 + rippleRing * 0.65);

    // Translucent glossy film so card artwork remains recognizable beneath the wet sheen & water beads
    float alpha = clamp(
      (0.18 + beadPeak * 0.34 + specSharp * 0.55 + sheenBand * 0.18 + edgeRim * 0.32 + bottomPool * 0.24 + rippleRing * 0.68) * uWetness,
      0.0,
      0.86
    ) * uIntensity;

    if (alpha <= 0.01) discard;
    gl_FragColor = vec4(col * mix(0.76, 1.04, uIntensity), alpha);
  }
`;

// ============================================================================
// FULL-BOARD WET AoE (DELUGE) GLSL SHADERS (Stages 01-04)
// ============================================================================

/**
 * Stage 01: Volumetric swirling storm / rain cloud boundary hovering above the entry zone.
 */
export const DELUGE_CLOUD_FRAGMENT = /* glsl */ `
  precision highp float;

  uniform float uProgress;
  uniform float uTime;
  uniform float uIntensity;

  varying vec2 vUv;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p * vec2(0.85, 1.15));
    if (r > 1.0) discard;

    // Billowing multi-octave procedural storm cloud puffs
    float n1 = 0.5 + 0.5 * sin(p.x * 5.2 + uTime * 1.8) * cos(p.y * 4.6 - uTime * 1.4);
    float n2 = 0.5 + 0.5 * sin(p.x * 11.0 - p.y * 7.0 + uTime * 3.1);
    float puffs = smoothstep(0.22, 0.88, n1 * 0.65 + n2 * 0.35);

    float radial = smoothstep(1.0, 0.25, r);
    float env = smoothstep(0.0, 0.16, uProgress) * (1.0 - smoothstep(0.58, 1.0, uProgress));
    float alpha = clamp(radial * (0.35 + puffs * 0.55) * env * 0.68, 0.0, 0.64) * uIntensity;
    if (alpha <= 0.01) discard;

    vec3 stormDark = vec3(0.08, 0.16, 0.26);
    vec3 mistLight = vec3(0.45, 0.72, 0.88);
    vec3 col = mix(stormDark, mistLight, clamp(puffs * 0.75 + (1.0 - r) * 0.25, 0.0, 1.0));
    gl_FragColor = vec4(col, alpha);
  }
`;

/**
 * Stage 02: 3D Curling Full-Board Tidal Wave Front (arched mesh sweeping across the board).
 */
export const DELUGE_TIDAL_WAVE_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uProgress;
  varying vec2 vUv;
  varying float vCrest;

  void main() {
    vUv = uv;
    vec3 pos = position;
    // Arch the plane along vUv.y (0 = leading base, 0.65 = curling crest peak, 1 = trailing tail)
    float arch = sin(vUv.y * 3.14159265);
    float curl = pow(arch, 1.4) * 0.92;
    float chop = sin(vUv.x * 18.0 + uTime * 9.0) * 0.09 * arch;
    // Slight forward lean at the top crest like a breaking ocean wave
    pos.y += curl + chop;
    pos.z += sin(vUv.y * 3.14159265) * 0.26;
    vCrest = smoothstep(0.35, 0.82, arch);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

export const DELUGE_TIDAL_WAVE_FRAGMENT = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform float uProgress;
  uniform float uIntensity;

  varying vec2 vUv;
  varying float vCrest;

  void main() {
    float edgeX = smoothstep(0.0, 0.12, vUv.x) * (1.0 - smoothstep(0.88, 1.0, vUv.x));
    float edgeY = smoothstep(0.0, 0.15, vUv.y) * (1.0 - smoothstep(0.82, 1.0, vUv.y));
    float timeEnv = smoothstep(0.0, 0.12, uProgress) * (1.0 - smoothstep(0.74, 1.0, uProgress));

    // Frothy turbulent seafoam streaks racing along the breaking wave crest
    float foamNoise = 0.5 + 0.5 * sin(vUv.x * 28.0 + uTime * 7.5 + sin(vUv.y * 14.0) * 1.8) *
                      cos(vUv.y * 16.0 - uTime * 8.5);
    float foam = smoothstep(0.42, 0.88, foamNoise * 0.65 + vCrest * 0.65);

    vec3 deepWater = vec3(0.04, 0.32, 0.54);
    vec3 aquaBody = vec3(0.16, 0.72, 0.95);
    vec3 foamWhite = vec3(0.92, 0.99, 1.24);

    vec3 col = mix(deepWater, aquaBody, clamp(0.35 + vCrest * 0.65, 0.0, 1.0));
    col = mix(col, foamWhite, clamp(foam * 0.82, 0.0, 1.0));

    float alpha = clamp((0.36 + vCrest * 0.44 + foam * 0.32) * edgeX * edgeY * timeEnv, 0.0, 0.84) * uIntensity;
    if (alpha <= 0.01) discard;
    gl_FragColor = vec4(col * mix(0.76, 1.05, uIntensity), alpha);
  }
`;

/**
 * Stage 03-04: Global Board Wetness Shader — sweeping fluid boundary, darkened wet albedo,
 * specular pooling & normal-mapped water sheen across the board zone.
 */
export const DELUGE_BOARD_WET_FRAGMENT = /* glsl */ `
  precision highp float;

  uniform sampler2D uBeadsMap;
  uniform sampler2D uBeadsNormalMap;
  uniform float uWaveProgress;
  uniform float uFade;
  uniform float uTime;
  uniform float uIntensity;
  uniform vec2 uTileScale;

  varying vec2 vUv;

  void main() {
    if (uFade <= 0.005) discard;

    vec2 tiledUv = fract(vUv * uTileScale);
    float beadsH = dot(texture2D(uBeadsMap, tiledUv).rgb, vec3(0.299, 0.587, 0.114));
    vec3 mapN = texture2D(uBeadsNormalMap, tiledUv).xyz * 2.0 - 1.0;

    // Diagonal sweep matching computeSlotWaveTriggerTime (left -> right with mild top->bottom slant)
    float diagCoord = vUv.x * 0.82 + (1.0 - vUv.y) * 0.18;
    float waveRipple = sin(vUv.y * 20.0 + uTime * 5.0) * 0.018 + (beadsH - 0.5) * 0.04;
    float frontPos = mix(-0.10, 1.18, 1.0 - pow(1.0 - clamp(uWaveProgress, 0.0, 1.0), 1.45));
    float distBehind = (frontPos + waveRipple) - diagCoord;

    vec2 edgeD = min(vUv, 1.0 - vUv);
    float boardMask = smoothstep(0.0, 0.08, edgeD.x) * smoothstep(0.0, 0.11, edgeD.y);

    // Leading frothy white-aqua fluid boundary right under the 3D tidal wave
    float waveFoam = exp(-pow(distBehind / 0.048, 2.0)) * (0.7 + 0.45 * beadsH) *
                     (1.0 - smoothstep(0.90, 1.0, uWaveProgress));
    float darkBack = exp(-pow((distBehind - 0.025) / 0.095, 2.0)) * 0.36 *
                     (1.0 - smoothstep(0.90, 1.0, uWaveProgress));

    // Stage 04: Global darkened wet surface + dynamic specular pooling behind the wave
    float wetBehind = smoothstep(-0.02, 0.10, distBehind);
    vec3 N = normalize(vec3(mapN.x * 0.55, 1.0, mapN.y * 0.55));
    vec3 L = normalize(vec3(0.36, 0.88, 0.34));
    vec3 V = normalize(vec3(0.0, 0.85, 0.52));
    vec3 H = normalize(L + V);
    float spec = pow(clamp(dot(N, H), 0.0, 1.0), 42.0);
    float poolSheen = exp(-pow(((vUv.x * 0.65 + vUv.y * 0.55) - (0.5 + 0.35 * sin(uTime * 1.4))) / 0.22, 2.0));

    vec3 darkWetSurface = vec3(0.03, 0.15, 0.26);
    vec3 aquaPool = vec3(0.18, 0.72, 0.96);
    vec3 foamWhite = vec3(0.92, 0.99, 1.24);

    vec3 wetCol = mix(darkWetSurface, aquaPool, clamp(0.24 + beadsH * 0.36 + poolSheen * 0.42, 0.0, 1.0));
    wetCol += foamWhite * (spec * 0.85 + poolSheen * 0.22);

    vec3 finalCol = wetCol * wetBehind + foamWhite * waveFoam * 1.35;
    finalCol = mix(vec3(0.02, 0.10, 0.20), finalCol, clamp(wetBehind + waveFoam * 1.4, 0.0, 1.0));

    float wetAlpha = wetBehind * (0.28 + beadsH * 0.22 + spec * 0.38 + poolSheen * 0.16);
    float alpha = clamp(max(wetAlpha + waveFoam * 0.88, darkBack) * boardMask * uFade, 0.0, 0.82) * uIntensity;
    if (alpha <= 0.01) discard;

    gl_FragColor = vec4(finalCol * mix(0.76, 1.04, uIntensity), alpha);
  }
`;
