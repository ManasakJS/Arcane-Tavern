import * as THREE from 'three';
import type { CardColor, PlayerId } from '@/engine/types';
import type { Point, VfxElement } from '@/vfx/types';
import { ARENA_SURFACE_Y } from './arenaSlotCoords';

export interface StrikePalette {
  core: string;
  mid: string;
  outer: string;
  decal: string;
}

export const ELEMENT_PALETTES: Record<VfxElement, StrikePalette> = {
  fire:      { core: '#fff4d6', mid: '#ff7b29', outer: '#e62e1a', decal: '#3b1008' },
  frost:     { core: '#f0fdff', mid: '#5ee7ff', outer: '#1d7ef2', decal: '#0e3c6b' },
  lightning: { core: '#ffffff', mid: '#7ce8ff', outer: '#6d5cff', decal: '#1d225c' },
  arcane:    { core: '#f5e8ff', mid: '#c06bff', outer: '#5b42f3', decal: '#24144a' },
  holy:      { core: '#ffffff', mid: '#ffe680', outer: '#f5a623', decal: '#5c4212' },
  divine:    { core: '#ffffff', mid: '#fff0a6', outer: '#ffbe3b', decal: '#5e4614' },
  nature:    { core: '#eafff0', mid: '#4ade80', outer: '#15803d', decal: '#0e3b1f' },
  shadow:    { core: '#f7d6ff', mid: '#c026d3', outer: '#581c87', decal: '#1d072e' },
  gold:      { core: '#fffbeb', mid: '#facc15', outer: '#d97706', decal: '#4a2d08' },
  iron:      { core: '#f8fafc', mid: '#94a3b8', outer: '#475569', decal: '#1e293b' },
  temporal:  { core: '#ecfeff', mid: '#38bdf8', outer: '#6366f1', decal: '#162447' },
};

export function resolveStrikePaletteFromColor(color: CardColor): StrikePalette {
  switch (color) {
    case 'RED': return ELEMENT_PALETTES.fire;
    case 'BLUE': return ELEMENT_PALETTES.frost;
    case 'GREEN': return ELEMENT_PALETTES.nature;
    case 'WHITE': return ELEMENT_PALETTES.holy;
    case 'BLACK': return ELEMENT_PALETTES.shadow;
    case 'YELLOW': return ELEMENT_PALETTES.gold;
    case 'GRAY': return ELEMENT_PALETTES.temporal;
    case 'MULTI': return ELEMENT_PALETTES.arcane;
    default: return ELEMENT_PALETTES.iron;
  }
}

export function resolveStrikePaletteFromElement(element: VfxElement): StrikePalette {
  return ELEMENT_PALETTES[element] ?? ELEMENT_PALETTES.arcane;
}

/**
 * Infuses buff palettes with unmistakable warm radiant gold so buffs never read
 * as hostile fire/shadow damage, while keeping a subtle hint of the deck's element.
 */
export function resolveBuffPalette(element: VfxElement): StrikePalette {
  const base = ELEMENT_PALETTES[element] ?? ELEMENT_PALETTES.gold;
  const goldMid = new THREE.Color('#ffd84d');
  const goldOuter = new THREE.Color('#d97706');
  const elemMid = new THREE.Color(base.mid);
  const elemOuter = new THREE.Color(base.outer);
  // Keep 62% radiant gold + 38% elemental flavor for instant "BUFF!" readability
  const midHex = `#${goldMid.clone().lerp(elemMid, 0.38).getHexString()}`;
  const outerHex = `#${goldOuter.clone().lerp(elemOuter, 0.35).getHexString()}`;
  return {
    core: '#fffbe6',
    mid: midHex,
    outer: outerHex,
    decal: '#4a3208',
  };
}

export function resolveHealPalette(): StrikePalette {
  return {
    core: '#f0fff6',
    mid: '#34d399',
    outer: '#059669',
    decal: '#064e3b',
  };
}

export function resolveDamageTier(damage: number): { scale: number; heavy: boolean; lightBoost: number } {
  if (damage >= 6) return { scale: 1.42, heavy: true, lightBoost: 1.45 };
  if (damage >= 3) return { scale: 1.12, heavy: false, lightBoost: 1.0 };
  return { scale: 0.84, heavy: false, lightBoost: 0.72 };
}

export type ProjectileStyle = 'meteor' | 'ice_lance' | 'void_orb' | 'solar_spear' | 'arcane_bolt';

export function resolveProjectileStyle(element: VfxElement): ProjectileStyle {
  switch (element) {
    case 'fire':
      return 'meteor';
    case 'frost':
      return 'ice_lance';
    case 'shadow':
      return 'void_orb';
    case 'holy':
    case 'divine':
    case 'gold':
      return 'solar_spear';
    default:
      return 'arcane_bolt';
  }
}

/** 0 = Cooling Magma/Charcoal, 1 = Glacial Rime Cracks, 2 = Shadow Void Rift, 3 = Arcane/Generic Fracture */
export function resolveScarMode(element: VfxElement): number {
  switch (element) {
    case 'fire':
      return 0;
    case 'frost':
      return 1;
    case 'shadow':
      return 2;
    default:
      return 3;
  }
}

/**
 * Staggers simultaneous combo bursts by 45ms per queued effect (capped at 225ms)
 * so AoE / multi-trigger chains cascade crisply instead of blinding whiteout.
 */
export function computeComboStaggerDelay(burstIndex: number): number {
  if (burstIndex <= 0) return 0;
  return Math.min(0.225, burstIndex * 0.045);
}

/**
 * Softly attenuates additive glow / pointLight energy when many effects overlap
 * so cards and ATK/HP numbers stay crisp and readable during massive combos.
 */
export function computeCrowdOpacityScale(activeCount: number): number {
  if (activeCount <= 2) return 1.0;
  if (activeCount === 3) return 0.9;
  if (activeCount === 4) return 0.8;
  return 0.72;
}

export interface RecentStrikeRecord {
  x: number;
  y: number;
  ts: number;
}

/**
 * Records a screen-space COLOR_STRIKE point so a follow-up IMPACT_BURST from
 * DAMAGE_DEALT (~210ms later at the same target) can be deduplicated.
 */
export function recordRecentStrike(
  records: RecentStrikeRecord[],
  at: Point,
  nowMs: number,
  maxEntries = 10,
): void {
  records.push({ x: at.x, y: at.y, ts: nowMs });
  if (records.length > maxEntries) {
    records.splice(0, records.length - maxEntries);
  }
}

/**
 * Returns true if an IMPACT_BURST lands within `radiusPx` (default 40px) and
 * `windowMs` (default 520ms) of a recent COLOR_STRIKE.
 */
export function isRecentStrikeDuplicate(
  records: readonly RecentStrikeRecord[],
  at: Point,
  nowMs: number,
  radiusPx = 40,
  windowMs = 520,
): boolean {
  const r2 = radiusPx * radiusPx;
  for (let i = records.length - 1; i >= 0; i -= 1) {
    const rec = records[i];
    if (nowMs - rec.ts > windowMs) continue;
    const dx = rec.x - at.x;
    const dy = rec.y - at.y;
    if (dx * dx + dy * dy <= r2) return true;
  }
  return false;
}

/**
 * Capped lingering ground scar durations (R3): heavy <= 1.4s, light/normal <= 0.9s.
 */
export function resolveScarDuration(highFx: boolean, damageScore: number): number {
  return highFx && damageScore >= 5 ? 1.4 : 0.9;
}

export interface AoeWaveLayout {
  centerX: number;
  centerZ: number;
  width: number;
  depth: number;
  /** +1 sweeps toward +z (player side), -1 sweeps toward -z (ai side) */
  directionZ: number;
}

export function resolveAoeWaveLayout(
  side: PlayerId | 'ALL_ENEMIES',
  origin3D: { x: number; z: number } | null,
): AoeWaveLayout {
  if (side === 'ai') {
    return { centerX: 0, centerZ: -1.45, width: 11.4, depth: 4.4, directionZ: -1 };
  }
  if (side === 'player') {
    return { centerX: 0, centerZ: 1.45, width: 11.4, depth: 4.4, directionZ: 1 };
  }
  // ALL_ENEMIES: sweep outward across the upper half or from origin
  const dirZ = origin3D && origin3D.z < -0.5 ? 1 : -1;
  return { centerX: 0, centerZ: dirZ * 1.15, width: 11.8, depth: 5.2, directionZ: dirZ };
}

export type AuraKind =
  | 'heal'
  | 'buff'
  | 'reanimate'
  | 'burn'
  | 'shatter'
  | 'shield'
  | 'frost_rime'
  | 'water_ripple';

export interface AuraProfile {
  duration: number;
  ringScale: number;
  pillarHeight: number;
  hasPillar: boolean;
  hasDome: boolean;
  reverseSpin: boolean;
}

export function resolveAuraProfile(kind: AuraKind): AuraProfile {
  switch (kind) {
    case 'heal':
      return { duration: 0.88, ringScale: 1.05, pillarHeight: 1.55, hasPillar: true, hasDome: false, reverseSpin: false };
    case 'buff':
      return { duration: 0.85, ringScale: 1.16, pillarHeight: 1.75, hasPillar: true, hasDome: false, reverseSpin: false };
    case 'reanimate':
      return { duration: 1.0, ringScale: 1.28, pillarHeight: 2.15, hasPillar: true, hasDome: false, reverseSpin: true };
    case 'burn':
      return { duration: 0.92, ringScale: 1.02, pillarHeight: 1.25, hasPillar: true, hasDome: false, reverseSpin: false };
    case 'shatter':
      return { duration: 0.92, ringScale: 1.18, pillarHeight: 0, hasPillar: false, hasDome: false, reverseSpin: false };
    case 'shield':
      return { duration: 0.88, ringScale: 1.12, pillarHeight: 0, hasPillar: false, hasDome: true, reverseSpin: false };
    case 'frost_rime':
      return { duration: 1.1, ringScale: 1.32, pillarHeight: 0, hasPillar: false, hasDome: false, reverseSpin: false };
    case 'water_ripple':
      return { duration: 0.78, ringScale: 1.16, pillarHeight: 0, hasPillar: false, hasDome: false, reverseSpin: false };
  }
}

/**
 * Generates deterministic-count 3D line segment pairs for a jagged lightning bolt
 * plus side branches between two 3D ground points, arching slightly above the board.
 * Writes directly into a pre-allocated Float32Array (zero per-frame heap alloc).
 * Returns the number of vertices written (always even).
 */
export function fillLightningSegments(
  outPositions: Float32Array,
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
  branches: number,
  seed: number,
): number {
  const maxVerts = Math.floor(outPositions.length / 3);
  const trunkSteps = 10;
  const dx = toX - fromX;
  const dz = toZ - fromZ;
  const dist = Math.hypot(dx, dz);
  const perpX = dist > 0.001 ? -dz / dist : 1;
  const perpZ = dist > 0.001 ? dx / dist : 0;
  const jitterAmp = Math.min(0.75, Math.max(0.22, dist * 0.14));
  const arcPeak = Math.min(1.55, 0.55 + dist * 0.16);

  const hash = (n: number): number => {
    const x = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453;
    return x - Math.floor(x);
  };

  let cursor = 0;
  const pushSegment = (
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
  ) => {
    if (cursor + 2 > maxVerts) return;
    const o = cursor * 3;
    outPositions[o] = ax;
    outPositions[o + 1] = ay;
    outPositions[o + 2] = az;
    outPositions[o + 3] = bx;
    outPositions[o + 4] = by;
    outPositions[o + 5] = bz;
    cursor += 2;
  };

  // Pre-compute trunk joints in local scalars (no array allocation needed beyond tiny stack values)
  let prevX = fromX;
  let prevY = ARENA_SURFACE_Y + 0.34;
  let prevZ = fromZ;

  const clampedBranches = Math.max(0, Math.min(4, Math.floor(branches)));

  for (let i = 1; i <= trunkSteps; i += 1) {
    const t = i / trunkSteps;
    const env = Math.sin(t * Math.PI);
    const lateral = i === trunkSteps ? 0 : (hash(i * 3.1) * 2 - 1) * jitterAmp * env;
    const vertJit = i === trunkSteps ? 0 : (hash(i * 7.3) * 2 - 1) * 0.24 * env;
    const curX = fromX + dx * t + perpX * lateral;
    const curY = ARENA_SURFACE_Y + 0.26 + env * arcPeak + vertJit;
    const curZ = fromZ + dz * t + perpZ * lateral;

    pushSegment(prevX, prevY, prevZ, curX, curY, curZ);

    // Emit crackling side branch from selected mid-trunk joints
    if (clampedBranches > 0 && i >= 2 && i <= trunkSteps - 2 && (i % 2 === 0)) {
      const branchIdx = Math.floor(i / 2) - 1;
      if (branchIdx < clampedBranches) {
        const sideSign = branchIdx % 2 === 0 ? 1 : -1;
        const bLen = (0.45 + hash(i * 11.7) * 0.55) * Math.min(1.4, Math.max(0.6, dist * 0.22));
        const midX = curX + (perpX * sideSign * 0.65 + (dx / Math.max(0.1, dist)) * 0.35) * bLen * 0.55;
        const midY = Math.max(ARENA_SURFACE_Y + 0.16, curY * 0.72 + (hash(i * 19.3) - 0.5) * 0.25);
        const midZ = curZ + (perpZ * sideSign * 0.65 + (dz / Math.max(0.1, dist)) * 0.35) * bLen * 0.55;

        const endX = midX + (perpX * sideSign * 0.8 + (hash(i * 23.1) - 0.5) * 0.4) * bLen * 0.55;
        const endY = Math.max(ARENA_SURFACE_Y + 0.08, midY - 0.28);
        const endZ = midZ + (perpZ * sideSign * 0.8 + (hash(i * 29.9) - 0.5) * 0.4) * bLen * 0.55;

        pushSegment(curX, curY, curZ, midX, midY, midZ);
        pushSegment(midX, midY, midZ, endX, endY, endZ);
      }
    }

    prevX = curX;
    prevY = curY;
    prevZ = curZ;
  }

  return cursor;
}

const GROUND_PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(ARENA_SURFACE_Y + 0.02));
const TMP_RAYCASTER = new THREE.Raycaster();
const TMP_NDC = new THREE.Vector2();
const TMP_HIT = new THREE.Vector3();

export function screenToArenaGround(
  point: Point,
  camera: THREE.Camera,
  canvasRect: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>,
): { x: number; z: number } | null {
  if (canvasRect.width <= 0 || canvasRect.height <= 0) return null;
  const nx = ((point.x - canvasRect.left) / canvasRect.width) * 2 - 1;
  const ny = -(((point.y - canvasRect.top) / canvasRect.height) * 2 - 1);
  TMP_NDC.set(nx, ny);
  TMP_RAYCASTER.setFromCamera(TMP_NDC, camera);
  const hit = TMP_RAYCASTER.ray.intersectPlane(GROUND_PLANE, TMP_HIT);
  if (!hit || !Number.isFinite(hit.x) || !Number.isFinite(hit.z)) return null;
  return {
    x: THREE.MathUtils.clamp(hit.x, -6.2, 6.2),
    z: THREE.MathUtils.clamp(hit.z, -4.4, 4.4),
  };
}

// ============================================================================
// GLSL SHADERS (Stylized-AAA: Dark Contrast Backing + Selective HDR Bloom)
// ============================================================================

export const COMBAT_QUAD_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const SHOCKWAVE_FRAGMENT = /* glsl */ `
  uniform float uProgress;
  uniform float uHeavy;
  uniform float uIntensity;
  uniform vec3 uCoreColor;
  uniform vec3 uOuterColor;
  varying vec2 vUv;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;

    float angle = atan(p.y, p.x);
    // Sharp 8-point jagged starburst fracture profile so DAMAGE reads unmistakably violent/angular
    float spikes = 0.08 * sin(angle * 8.0) + 0.045 * cos(angle * 16.0);
    float easeOut = 1.0 - pow(1.0 - uProgress, 2.8);
    float ringRadius = mix(0.10, 0.90, easeOut) + spikes * (1.0 - uProgress * 0.45);
    float thickness = mix(0.11, 0.032, uProgress);
    float ring1 = exp(-pow((r - ringRadius) / thickness, 2.0));

    // Secondary delayed fractured shockwave ring on heavy hits (damage >= 6)
    float p2 = clamp((uProgress - 0.14) / 0.86, 0.0, 1.0);
    float ring2Radius = mix(0.06, 0.78, 1.0 - pow(1.0 - p2, 2.2)) - spikes * 0.6;
    float ring2 = uHeavy * step(0.14, uProgress) * exp(-pow((r - ring2Radius) / 0.06, 2.0)) * 0.82;

    // Sharp diagonal X-impact flash right at the strike center
    vec2 rotP = vec2(p.x + p.y, p.x - p.y) * 0.7071;
    float xArm1 = exp(-abs(rotP.y) * 14.0) * exp(-abs(rotP.x) * 2.6);
    float xArm2 = exp(-abs(rotP.x) * 14.0) * exp(-abs(rotP.y) * 2.6);
    float xFlash = (xArm1 + xArm2) * pow(1.0 - uProgress, 2.6) * 1.45;

    float fade = pow(1.0 - uProgress, 1.2);
    float coreEnergy = (ring1 + ring2 + xFlash) * fade;
    // Deep crimson-charcoal impact backing behind the jagged ring so DAMAGE pops sharply on snow/marble
    float halo = exp(-pow((r - ringRadius) / (thickness * 2.3), 2.0)) * fade * 0.62;
    vec3 impactDark = mix(uOuterColor * 0.32, vec3(0.18, 0.03, 0.03), 0.45);
    vec3 impactBright = mix(uOuterColor, uCoreColor, clamp(ring1 * 0.55 + xFlash, 0.0, 1.0)) * (1.5 + uHeavy * 0.5) * mix(0.74, 1.0, uIntensity);
    vec3 col = mix(impactDark, impactBright, clamp(coreEnergy * 1.35, 0.0, 1.0));
    float alpha = clamp(max(coreEnergy * 1.18, halo), 0.0, 0.96) * uIntensity;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

// Lingering Battlefield Scar Decal (3.5s on heavy hits):
// uScarMode: 0 = Magma cooling to charcoal, 1 = Glacial Rime cracks, 2 = Shadow Void rift, 3 = Arcane fracture
export const DECAL_FRAGMENT = /* glsl */ `
  uniform float uAge;
  uniform float uScarMode;
  uniform vec3 uDecalColor;
  uniform vec3 uGlowColor;
  varying vec2 vUv;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;

    float angle = atan(p.y, p.x);
    float fadeIn = smoothstep(0.0, 0.05, uAge);
    float fadeOut = 1.0 - smoothstep(0.58, 1.0, uAge);

    if (uScarMode < 0.5) {
      // 0: MAGMA -> COOLING EMBER -> CHARCOAL SCAR
      float rays = 0.5 + 0.5 * sin(angle * 7.0 + sin(angle * 3.0) * 1.8);
      float crack = smoothstep(0.46, 0.90, rays) * (1.0 - smoothstep(0.14, 0.95, r));
      float charPit = exp(-r * r * 3.6);
      float cooling = 1.0 - smoothstep(0.08, 0.72, uAge);
      vec3 charcoal = vec3(0.09, 0.04, 0.03);
      vec3 molten = mix(vec3(1.2, 0.32, 0.05), vec3(1.85, 0.92, 0.35), cooling);
      vec3 col = mix(charcoal, molten, clamp(crack * cooling * 1.25, 0.0, 1.0));
      float alpha = (charPit * 0.58 + crack * 0.55) * fadeIn * fadeOut;
      gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.80));
    } else if (uScarMode < 1.5) {
      // 1: GLACIAL RIME FROST CRACKS
      float star6 = pow(abs(cos(angle * 3.0)), 4.0);
      float rime = star6 * (1.0 - smoothstep(0.18, 0.96, r));
      float centerIce = exp(-r * r * 4.2);
      float frostFade = 1.0 - smoothstep(0.25, 0.95, uAge);
      vec3 col = mix(vec3(0.05, 0.25, 0.48), vec3(0.75, 0.96, 1.15), clamp(rime * frostFade + centerIce * 0.45, 0.0, 1.0));
      float alpha = (centerIce * 0.48 + rime * 0.58) * fadeIn * fadeOut;
      gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.78));
    } else if (uScarMode < 2.5) {
      // 2: SHADOW VOID RIFT
      float rift = smoothstep(0.52, 0.92, 0.5 + 0.5 * sin(angle * 5.0 - r * 4.5)) * (1.0 - smoothstep(0.12, 0.94, r));
      float voidCore = exp(-r * r * 4.8);
      float pulse = 0.75 + 0.25 * sin(uAge * 14.0);
      vec3 col = mix(vec3(0.06, 0.01, 0.12), uGlowColor * 1.45 * pulse, clamp(rift * (1.0 - uAge * 0.65), 0.0, 1.0));
      float alpha = (voidCore * 0.66 + rift * 0.52) * fadeIn * fadeOut;
      gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.82));
    } else {
      // 3: ARCANE / GENERIC IMPACT FRACTURE
      float rays = 0.55 + 0.45 * sin(angle * 7.0 + sin(angle * 3.0) * 1.5);
      float cracks = smoothstep(0.34, 0.86, rays) * (1.0 - smoothstep(0.18, 0.96, r));
      float centerChar = exp(-r * r * 4.5);
      float emberFade = 1.0 - smoothstep(0.06, 0.50, uAge);
      vec3 col = mix(uDecalColor, uGlowColor * 1.35, emberFade * cracks * 0.85);
      float alpha = (centerChar * 0.52 + cracks * 0.46) * fadeIn * fadeOut;
      gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.74));
    }
  }
`;

export const SLASH_FRAGMENT = /* glsl */ `
  uniform float uProgress;
  uniform float uIntensity;
  uniform vec3 uCoreColor;
  uniform vec3 uMidColor;
  varying vec2 vUv;

  void main() {
    float sweepHead = min(1.0, uProgress * 2.35);
    float sweepTail = max(0.0, uProgress * 1.65 - 0.48);
    float along = smoothstep(sweepTail, sweepTail + 0.22, vUv.x) * (1.0 - smoothstep(sweepHead - 0.06, sweepHead + 0.02, vUv.x));

    float arcArch = sin(vUv.x * 3.14159265);
    float crossDist = abs(vUv.y - 0.5) / max(0.15, arcArch * 0.48);
    float blade = exp(-crossDist * crossDist * 5.2);
    float hotCore = exp(-crossDist * crossDist * 18.0);

    float fade = 1.0 - smoothstep(0.58, 1.0, uProgress);
    float alpha = clamp(along * blade * fade * 1.35, 0.0, 0.98) * uIntensity;
    if (alpha < 0.01) discard;

    vec3 col = mix(uMidColor * 1.35, uCoreColor * 1.85, hotCore) * mix(0.75, 1.0, uIntensity);
    gl_FragColor = vec4(col, alpha);
  }
`;

// Sweeping curved 3D AoE elemental wave across a battlefield half
export const AOE_WAVE_FRAGMENT = /* glsl */ `
  uniform float uProgress;
  uniform float uDirection;
  uniform float uIntensity;
  uniform vec3 uCoreColor;
  uniform vec3 uMidColor;
  uniform vec3 uOuterColor;
  varying vec2 vUv;

  void main() {
    // Flip sweep axis based on uDirection (-1 sweeps 0->1 toward AI, +1 sweeps 1->0 toward Player)
    float sweepAxis = uDirection < 0.0 ? vUv.y : (1.0 - vUv.y);
    float xNorm = (vUv.x - 0.5) * 2.0;

    // Slight parabolic bow so the wave crest leads at the center
    float bow = (1.0 - xNorm * xNorm) * 0.16;
    float head = mix(-0.08, 1.14, 1.0 - pow(1.0 - uProgress, 1.85)) + bow;
    float distBehind = head - sweepAxis;

    if (distBehind < -0.14 || distBehind > 0.58) discard;

    // Procedural energy ripples along the wave crest
    float ripple = 0.5 + 0.5 * sin(vUv.x * 26.0 + uProgress * 12.0) * cos(sweepAxis * 18.0 - uProgress * 9.0);
    float crest = exp(-pow(distBehind / 0.075, 2.0));
    float wake = smoothstep(0.52, 0.0, distBehind) * step(0.0, distBehind) * (0.48 + 0.36 * ripple);
    // Dark contrast backing right beneath the bright crest so it reads crisply on bright snow/marble
    float darkBacking = exp(-pow((distBehind - 0.03) / 0.15, 2.0)) * 0.52;

    float edgeFadeX = 1.0 - smoothstep(0.76, 1.0, abs(xNorm));
    float timeFade = smoothstep(0.0, 0.08, uProgress) * (1.0 - smoothstep(0.68, 1.0, uProgress));

    float brightEnergy = (crest * 1.35 + wake * 0.65) * edgeFadeX * timeFade;
    float alpha = clamp(max(brightEnergy, darkBacking * edgeFadeX * timeFade), 0.0, 0.92) * uIntensity;
    if (alpha < 0.01) discard;

    vec3 brightCol = mix(uOuterColor * 1.25, mix(uMidColor * 1.45, uCoreColor * 1.95, crest), clamp(crest * 0.8 + wake * 0.4, 0.0, 1.0)) * mix(0.74, 1.0, uIntensity);
    vec3 col = mix(uOuterColor * 0.35, brightCol, clamp(brightEnergy * 1.45, 0.0, 1.0));
    gl_FragColor = vec4(col, alpha);
  }
`;

// Mode-aware floor aura: 0 = Radiant Buff Halo, 1 = Healing Cross, 2 = Rune Ring, 3 = Rime Frost 6-Point Star, 4 = Water Ripple
export const SUPPORT_RING_FRAGMENT = /* glsl */ `
  uniform float uProgress;
  uniform float uReverse;
  uniform float uMode;
  uniform float uIntensity;
  uniform vec3 uCoreColor;
  uniform vec3 uMidColor;
  uniform vec3 uOuterColor;
  varying vec2 vUv;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;

    float angle = atan(p.y, p.x);
    float dir = uReverse > 0.5 ? -1.0 : 1.0;

    float swell = 1.0 - pow(1.0 - min(1.0, uProgress * 1.45), 2.0);
    float outerR = mix(0.42, 0.84, swell);
    float innerR = outerR * 0.68;

    float fadeIn = smoothstep(0.0, 0.14, uProgress);
    float fadeOut = 1.0 - smoothstep(0.55, 1.0, uProgress);
    float env = fadeIn * fadeOut;

    float pattern = 0.0;
    if (uMode < 0.5) {
      // BUFF (0): Soft radiant golden bloom + gentle 6-petal starlight crest (no jagged spikes!)
      float softRing = exp(-pow((r - outerR) / 0.085, 2.0));
      float innerHalo = exp(-pow((r - innerR) / 0.065, 2.0)) * 0.72;
      float petals = (0.5 + 0.5 * cos(angle * 6.0 + uProgress * 3.0)) * exp(-r * r * 3.2) * 0.65;
      pattern = softRing * 1.05 + innerHalo + petals;
    } else if (uMode < 1.5) {
      // HEAL (1): Soft emerald aura + unmistakable luminous 4-point healing cross (+) at center
      float softRing = exp(-pow((r - outerR) / 0.09, 2.0)) * 0.9;
      float crossH = exp(-abs(p.y) * 10.5) * smoothstep(0.56, 0.12, abs(p.x));
      float crossV = exp(-abs(p.x) * 10.5) * smoothstep(0.56, 0.12, abs(p.y));
      float healCross = max(crossH, crossV) * 1.15;
      pattern = softRing + healCross;
    } else if (uMode < 2.5) {
      // RUNE / FATE (2): Counter-rotating arcane ticks
      float runeTicksOuter = 0.62 + 0.38 * sin(angle * 12.0 + uProgress * 6.5 * dir);
      float runeTicksInner = 0.58 + 0.42 * sin(angle * 8.0 - uProgress * 8.5 * dir);
      pattern = exp(-pow((r - outerR) / 0.055, 2.0)) * runeTicksOuter * 1.2 + exp(-pow((r - innerR) / 0.042, 2.0)) * runeTicksInner * 0.9;
    } else if (uMode < 3.5) {
      // FROST RIME (3): Crisp 6-point crystalline snowflake star + frosted glacial ice rim
      float star6 = pow(abs(cos(angle * 3.0)), 6.0);
      float frostBranches = star6 * (1.0 - smoothstep(0.24, 0.96, r)) * 1.15;
      float hexPerimeter = exp(-pow((r - (0.78 + 0.06 * cos(angle * 6.0))) / 0.06, 2.0)) * 0.95;
      float rimeSheet = (1.0 - smoothstep(0.15, 0.88, r)) * (0.28 + 0.22 * cos(angle * 12.0));
      pattern = frostBranches + hexPerimeter + rimeSheet;
    } else {
      // WATER RIPPLE (4): Concentric expanding liquid wave rings
      float w1 = exp(-pow((r - mix(0.12, 0.94, uProgress)) / 0.055, 2.0));
      float p2 = clamp((uProgress - 0.18) / 0.82, 0.0, 1.0);
      float w2 = step(0.18, uProgress) * exp(-pow((r - mix(0.08, 0.78, p2)) / 0.048, 2.0)) * 0.78;
      pattern = w1 * 1.15 + w2;
    }

    float darkHalo = exp(-pow((r - outerR) / 0.15, 2.0)) * 0.42;
    float energy = pattern * env;
    float alpha = clamp(max(energy, darkHalo * env), 0.0, 0.92) * uIntensity;
    if (alpha < 0.01) discard;

    vec3 glowCol = mix(uOuterColor * 1.15, mix(uMidColor * 1.45, uCoreColor * 1.85, clamp(pattern * 0.75, 0.0, 1.0)), clamp(energy * 1.1, 0.0, 1.0)) * mix(0.75, 1.0, uIntensity);
    vec3 col = mix(uOuterColor * 0.36, glowCol, clamp(energy * 1.5, 0.0, 1.0));
    gl_FragColor = vec4(col, alpha);
  }
`;

// Vertical translucent ascension column with unmistakable upward-scrolling chevrons (▲) on Buffs!
export const PILLAR_FRAGMENT = /* glsl */ `
  uniform float uProgress;
  uniform float uReverse;
  uniform float uChevrons;
  uniform float uIntensity;
  uniform vec3 uCoreColor;
  uniform vec3 uMidColor;
  varying vec2 vUv;

  void main() {
    float dir = uReverse > 0.5 ? -1.0 : 1.0;
    float verticalFade = smoothstep(0.0, 0.16, vUv.y) * (1.0 - smoothstep(0.52, 1.0, vUv.y));
    float streak1 = 0.5 + 0.5 * sin(vUv.x * 37.699 + uProgress * 6.0 * dir);
    float streak2 = 0.5 + 0.5 * sin(vUv.x * 18.849 - vUv.y * 8.0 - uProgress * 10.0 * dir);
    float ribbons = smoothstep(0.35, 0.92, streak1 * 0.6 + streak2 * 0.4);

    // Repeating upward-pointing chevrons (▲) scrolling upward along the cylinder
    float colU = fract(vUv.x * 4.0) - 0.5;
    float rowV = fract(vUv.y * 3.2 - uProgress * 3.4);
    float chevronLine = abs(rowV - (0.62 - abs(colU) * 1.05));
    float chevron = uChevrons * smoothstep(0.11, 0.025, chevronLine) * smoothstep(0.46, 0.30, abs(colU));

    float fadeIn = smoothstep(0.0, 0.12, uProgress);
    float fadeOut = 1.0 - smoothstep(0.50, 1.0, uProgress);
    float alpha = verticalFade * (0.22 + ribbons * 0.45 + chevron * 0.85) * fadeIn * fadeOut * uIntensity;
    if (alpha < 0.01) discard;

    vec3 col = mix(uMidColor * 1.35, uCoreColor * 1.95, clamp(ribbons * 0.55 + chevron * 0.95, 0.0, 1.0)) * mix(0.75, 1.0, uIntensity);
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.86));
  }
`;

// Faceted crystalline barrier dome with Fresnel rim + hex grid for ARMOR_SHIELD
export const SHIELD_DOME_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  void main() {
    vUv = uv;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewPos = -mvPos.xyz;
    vNormalView = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mvPos;
  }
`;

export const SHIELD_DOME_FRAGMENT = /* glsl */ `
  uniform float uProgress;
  uniform float uIntensity;
  uniform vec3 uCoreColor;
  uniform vec3 uMidColor;
  uniform vec3 uOuterColor;
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewPos;

  void main() {
    vec3 N = normalize(vNormalView);
    vec3 V = normalize(vViewPos);
    float ndotv = abs(dot(N, V));
    float fresnel = pow(1.0 - clamp(ndotv, 0.0, 1.0), 2.1);

    // Sweeping scanline & crystalline diamond lattice
    float lattice = abs(sin(vUv.x * 31.4159) * sin(vUv.y * 18.8495));
    float gridLine = smoothstep(0.76, 0.96, 1.0 - lattice);
    float scan = exp(-pow((vUv.y - uProgress * 1.25) / 0.14, 2.0));

    float fadeIn = smoothstep(0.0, 0.10, uProgress);
    float fadeOut = 1.0 - smoothstep(0.58, 1.0, uProgress);
    float env = fadeIn * fadeOut;

    float energy = (fresnel * 1.15 + gridLine * 0.55 + scan * 0.85) * env;
    float baseTint = 0.24 * env;
    float alpha = clamp(max(energy, baseTint), 0.0, 0.90) * uIntensity;
    if (alpha < 0.01) discard;

    vec3 col = mix(uOuterColor * 0.65, mix(uMidColor * 1.4, uCoreColor * 1.9, clamp(fresnel + scan, 0.0, 1.0)), clamp(energy * 1.25, 0.0, 1.0)) * mix(0.75, 1.0, uIntensity);
    gl_FragColor = vec4(col, alpha);
  }
`;
