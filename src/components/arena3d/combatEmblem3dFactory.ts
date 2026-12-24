import * as THREE from 'three';
import type { StatusKind } from '@/engine/types';
import type { VfxCommand, VfxElement, VfxPreset } from '@/vfx/types';

export type EmblemKind =
  | 'aegis_shield'
  | 'warblade'
  | 'empower_crest'
  | 'heal_cross'
  | 'ice_cage'
  | 'water_splash'
  | 'ember_crown'
  | 'venom_sigil'
  | 'moon_sigil'
  | 'necro_seal';

/**
 * R2 Gating: 3D foreground emblems are reserved for high-signal moments so
 * routine +1/+1 buffs or small heals don't quadruple-stack iconography.
 */
export function shouldSpawnCombatEmblem(
  cmd: VfxCommand,
  preset: VfxPreset = 'balanced',
): boolean {
  if (preset === 'minimal') return false;
  switch (cmd.type) {
    case 'COLOR_STRIKE':
      return cmd.damage >= 5;
    case 'ARMOR_SHIELD':
      return preset === 'cinematic' ? true : (cmd.amount ?? 1) >= 3;
    case 'BUFF_RING':
      return preset === 'cinematic'
        ? true
        : Boolean(cmd.isLegendary) || (cmd.amount ?? 0) >= 3;
    case 'HEAL_MOTES':
      return preset === 'cinematic' ? true : (cmd.amount ?? 0) >= 3;
    case 'STATUS_PROC':
      // Single-target freeze, wet, and burn are owned by dedicated 4-Stage 3D pipelines
      if (cmd.status === 'freeze' || cmd.status === 'wet' || cmd.status === 'burn') return false;
      return preset === 'cinematic';
    case 'REANIMATE_RISE':
      return true;
    default:
      return false;
  }
}

export interface EmblemPalette {
  metal: number;
  trim: number;
  core: number;
  glow: number;
}

export const EMBLEM_PALETTES: Record<EmblemKind, EmblemPalette> = {
  aegis_shield:  { metal: 0xcbd5e1, trim: 0xf5b942, core: 0x38bdf8, glow: 0x7dd3fc },
  warblade:      { metal: 0xe2e8f0, trim: 0xf59e0b, core: 0xff6b35, glow: 0xffd166 },
  empower_crest: { metal: 0xffd84d, trim: 0xfff3b0, core: 0xffffff, glow: 0xf59e0b },
  heal_cross:    { metal: 0x34d399, trim: 0xfde68a, core: 0xecfdf5, glow: 0x10b981 },
  ice_cage:      { metal: 0x38bdf8, trim: 0xe0f2fe, core: 0x0c4a6e, glow: 0x0284c7 },
  water_splash:  { metal: 0x22d3ee, trim: 0xcffafe, core: 0x0e7490, glow: 0x06b6d4 },
  ember_crown:   { metal: 0xfb923c, trim: 0xfef08a, core: 0xfff7ed, glow: 0xdc2626 },
  venom_sigil:   { metal: 0x4ade80, trim: 0xa3e635, core: 0xecfdf5, glow: 0x15803d },
  moon_sigil:    { metal: 0xc4b5fd, trim: 0xfde68a, core: 0xf5f3ff, glow: 0x6366f1 },
  necro_seal:    { metal: 0x8b7e99, trim: 0x2a183b, core: 0xe879f9, glow: 0xa855f7 },
};

export function resolveEmblemKindForStatus(status: StatusKind): EmblemKind {
  switch (status) {
    case 'freeze':
      return 'ice_cage';
    case 'wet':
      return 'water_splash';
    case 'burn':
    case 'bleeding':
    case 'laceration':
    case 'bloodMark':
      return 'ember_crown';
    case 'poison':
    case 'spore':
      return 'venom_sigil';
    case 'sleep':
    case 'weakened':
      return 'moon_sigil';
    default:
      return 'necro_seal';
  }
}

export function resolveBladeCoreColor(element: VfxElement): number {
  switch (element) {
    case 'fire': return 0xff5a1f;
    case 'frost': return 0x38bdf8;
    case 'lightning': return 0x818cf8;
    case 'nature': return 0x22c55e;
    case 'holy':
    case 'divine':
    case 'gold': return 0xfacc15;
    case 'shadow': return 0xc026d3;
    case 'temporal': return 0x60a5fa;
    case 'iron': return 0xcbd5e1;
    default: return 0xa855f7;
  }
}

export interface EmblemVisualRig {
  root: THREE.Group;
  orbitRing?: THREE.Mesh;
  coreMesh?: THREE.Mesh;
  /** Optional splash droplets group for water_splash burst animation */
  splashGroup?: THREE.Group;
  /** Optional perimeter crystal spires group for ice_cage eruption animation */
  spiresGroup?: THREE.Group;
  materials: THREE.Material[];
  shaderMaterials?: THREE.ShaderMaterial[];
}

export interface EmblemGeometryLibrary {
  shieldBody: THREE.ExtrudeGeometry;
  shieldCore: THREE.OctahedronGeometry;
  shieldRing: THREE.TorusGeometry;
  bladeMesh: THREE.ExtrudeGeometry;
  bladeGuard: THREE.BoxGeometry;
  bladeGrip: THREE.CylinderGeometry;
  chevronBig: THREE.ExtrudeGeometry;
  chevronSmall: THREE.ExtrudeGeometry;
  haloRing: THREE.TorusGeometry;
  crossBody: THREE.ExtrudeGeometry;
  iceShard: THREE.ConeGeometry;
  iceCrystal: THREE.CylinderGeometry;
  iceSnowflakeArm: THREE.BoxGeometry;
  waterDrop: THREE.LatheGeometry;
  waterBead: THREE.SphereGeometry;
  thinRippleRing: THREE.TorusGeometry;
  moonBody: THREE.ExtrudeGeometry;
  hexSeal: THREE.TorusGeometry;
  skullBody: THREE.ExtrudeGeometry;
  skullSocket: THREE.SphereGeometry;
  skullEye: THREE.SphereGeometry;
  skullNose: THREE.ConeGeometry;
  skullToothGap: THREE.BoxGeometry;
  dispose: () => void;
}

function createKiteShieldShape(): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(0, 0.72);
  s.quadraticCurveTo(0.38, 0.66, 0.56, 0.48);
  s.quadraticCurveTo(0.56, -0.14, 0, -0.74);
  s.quadraticCurveTo(-0.56, -0.14, -0.56, 0.48);
  s.quadraticCurveTo(-0.38, 0.66, 0, 0.72);
  return s;
}

function createBladeShape(): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(0, 1.02);
  s.lineTo(0.14, 0.72);
  s.lineTo(0.11, -0.42);
  s.lineTo(-0.11, -0.42);
  s.lineTo(-0.14, 0.72);
  s.closePath();
  return s;
}

function createChevronShape(scale: number): THREE.Shape {
  const s = new THREE.Shape();
  const w = 0.58 * scale;
  const h = 0.34 * scale;
  const t = 0.14 * scale;
  s.moveTo(0, h);
  s.lineTo(w, -h * 0.45);
  s.lineTo(w - t * 1.15, -h * 0.45 - t * 0.85);
  s.lineTo(0, h - t * 1.45);
  s.lineTo(-(w - t * 1.15), -h * 0.45 - t * 0.85);
  s.lineTo(-w, -h * 0.45);
  s.closePath();
  return s;
}

function createCrossShape(): THREE.Shape {
  const s = new THREE.Shape();
  const a = 0.17;
  const b = 0.54;
  s.moveTo(-a, b);
  s.lineTo(a, b);
  s.lineTo(a, a);
  s.lineTo(b, a);
  s.lineTo(b, -a);
  s.lineTo(a, -a);
  s.lineTo(a, -b);
  s.lineTo(-a, -b);
  s.lineTo(-a, -a);
  s.lineTo(-b, -a);
  s.lineTo(-b, a);
  s.lineTo(-a, a);
  s.closePath();
  return s;
}

function createCrescentShape(): THREE.Shape {
  const s = new THREE.Shape();
  s.absarc(0, 0, 0.52, Math.PI * 0.28, Math.PI * 1.72, false);
  s.absarc(0.18, 0, 0.40, Math.PI * 1.62, Math.PI * 0.38, true);
  s.closePath();
  return s;
}

function createSkullShape(): THREE.Shape {
  // Stylized carved fantasy skull silhouette: rounded cranium, prominent cheekbones, tapered jaw
  const s = new THREE.Shape();
  s.moveTo(0, 0.58);
  s.bezierCurveTo(0.42, 0.58, 0.52, 0.28, 0.46, 0.02);
  // Right cheekbone flare
  s.quadraticCurveTo(0.50, -0.14, 0.34, -0.24);
  // Right jaw taper
  s.lineTo(0.24, -0.48);
  s.quadraticCurveTo(0.12, -0.56, 0, -0.56);
  // Left jaw taper (mirrored)
  s.quadraticCurveTo(-0.12, -0.56, -0.24, -0.48);
  s.lineTo(-0.34, -0.24);
  // Left cheekbone flare
  s.quadraticCurveTo(-0.50, -0.14, -0.46, 0.02);
  s.bezierCurveTo(-0.52, 0.28, -0.42, 0.58, 0, 0.58);
  s.closePath();
  return s;
}

function createWaterDropletGeometry(): THREE.LatheGeometry {
  // Smooth glossy teardrop profile for 3D Wet status droplet
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.001, -0.34),
    new THREE.Vector2(0.18, -0.31),
    new THREE.Vector2(0.28, -0.18),
    new THREE.Vector2(0.26, -0.02),
    new THREE.Vector2(0.17, 0.16),
    new THREE.Vector2(0.08, 0.34),
    new THREE.Vector2(0.001, 0.48),
  ];
  return new THREE.LatheGeometry(pts, 18);
}

const CRYSTAL_VERTEX = /* glsl */ `
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  varying vec3 vLocalPos;
  void main() {
    vLocalPos = position;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewPos = -mvPos.xyz;
    vNormalView = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mvPos;
  }
`;

// Translucent Glacial Fresnel Crystal Shader: deep sapphire base -> icy cyan -> bright frost rim
const GLACIAL_CRYSTAL_FRAGMENT = /* glsl */ `
  uniform float uOpacity;
  uniform float uShimmer;
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  varying vec3 vLocalPos;

  void main() {
    vec3 N = normalize(vNormalView);
    vec3 V = normalize(vViewPos);
    vec3 L = normalize(vec3(0.45, 0.72, 0.65));
    vec3 H = normalize(L + V);

    float ndotv = abs(dot(N, V));
    float fresnel = pow(1.0 - clamp(ndotv, 0.0, 1.0), 2.15);
    float spec = pow(max(dot(N, H), 0.0), 36.0);
    float heightT = clamp(vLocalPos.y + 0.5, 0.0, 1.0);

    // Deep sapphire core at base so ice pops cleanly against bright white snow boards
    vec3 deepIce = vec3(0.04, 0.27, 0.52);
    vec3 midCyan = vec3(0.16, 0.68, 0.94);
    vec3 frostRim = vec3(0.88, 0.98, 1.0);

    float shimmerBand = 0.5 + 0.5 * sin(vLocalPos.y * 14.0 - uShimmer * 9.0 + vLocalPos.x * 6.0);
    vec3 col = mix(deepIce, midCyan, heightT * 0.75 + shimmerBand * 0.18);
    col = mix(col, frostRim * 1.35, clamp(fresnel * 0.92 + spec * 0.95, 0.0, 1.0));

    // Glass-like translucency: clearer in center, crisp solid frost along beveled edges
    float alpha = clamp(0.38 + fresnel * 0.56 + spec * 0.35, 0.0, 0.94) * uOpacity;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

// Glossy Liquid Water Fresnel Shader for Wet droplet & splash beads
const LIQUID_WATER_FRAGMENT = /* glsl */ `
  uniform float uOpacity;
  uniform float uShimmer;
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  varying vec3 vLocalPos;

  void main() {
    vec3 N = normalize(vNormalView);
    vec3 V = normalize(vViewPos);
    vec3 L = normalize(vec3(0.35, 0.80, 0.72));
    vec3 H = normalize(L + V);

    float ndotv = abs(dot(N, V));
    float fresnel = pow(1.0 - clamp(ndotv, 0.0, 1.0), 2.4);
    float spec = pow(max(dot(N, H), 0.0), 54.0);

    vec3 deepAqua = vec3(0.03, 0.36, 0.58);
    vec3 brightTurq = vec3(0.14, 0.78, 0.94);
    vec3 highlight = vec3(0.92, 1.0, 1.0);

    float caustic = 0.5 + 0.5 * sin(vLocalPos.y * 10.0 + uShimmer * 12.0);
    vec3 col = mix(deepAqua, brightTurq, 0.45 + caustic * 0.35);
    col = mix(col, highlight * 1.4, clamp(fresnel * 0.8 + spec * 1.15, 0.0, 1.0));

    float alpha = clamp(0.46 + fresnel * 0.48 + spec * 0.4, 0.0, 0.95) * uOpacity;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

export function createEmblemGeometryLibrary(): EmblemGeometryLibrary {
  const extrudeOpts: THREE.ExtrudeGeometryOptions = {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.045,
    bevelSize: 0.04,
    bevelSegments: 3,
    curveSegments: 16,
  };

  const shieldBody = new THREE.ExtrudeGeometry(createKiteShieldShape(), extrudeOpts);
  shieldBody.center();

  const shieldCore = new THREE.OctahedronGeometry(0.24, 0);
  shieldCore.scale(0.82, 1.25, 0.65);

  const shieldRing = new THREE.TorusGeometry(0.84, 0.036, 12, 36);

  const bladeMesh = new THREE.ExtrudeGeometry(createBladeShape(), {
    depth: 0.06,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.025,
    bevelSegments: 2,
  });
  bladeMesh.center();

  const bladeGuard = new THREE.BoxGeometry(0.62, 0.11, 0.14);
  const bladeGrip = new THREE.CylinderGeometry(0.055, 0.065, 0.36, 10);

  const chevronBig = new THREE.ExtrudeGeometry(createChevronShape(1.0), {
    depth: 0.09,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.025,
    bevelSegments: 2,
  });
  chevronBig.center();

  const chevronSmall = new THREE.ExtrudeGeometry(createChevronShape(0.74), {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  chevronSmall.center();

  const haloRing = new THREE.TorusGeometry(0.72, 0.032, 10, 32);

  const crossBody = new THREE.ExtrudeGeometry(createCrossShape(), extrudeOpts);
  crossBody.center();

  const iceShard = new THREE.ConeGeometry(0.18, 0.88, 5);
  // 6-sided faceted crystal spire tapering to a sharp glacial prism point
  const iceCrystal = new THREE.CylinderGeometry(0.015, 0.14, 0.92, 6, 1);
  iceCrystal.translate(0, 0.36, 0);
  const iceSnowflakeArm = new THREE.BoxGeometry(0.036, 1.18, 0.024);
  const waterDrop = createWaterDropletGeometry();
  const waterBead = new THREE.SphereGeometry(0.085, 10, 10);
  const thinRippleRing = new THREE.TorusGeometry(0.74, 0.018, 8, 36);
  const moonBody = new THREE.ExtrudeGeometry(createCrescentShape(), extrudeOpts);
  moonBody.center();

  const hexSeal = new THREE.TorusGeometry(0.68, 0.048, 8, 6);

  const skullBody = new THREE.ExtrudeGeometry(createSkullShape(), {
    depth: 0.18,
    bevelEnabled: true,
    bevelThickness: 0.065,
    bevelSize: 0.045,
    bevelSegments: 3,
    curveSegments: 16,
  });
  skullBody.center();
  const skullSocket = new THREE.SphereGeometry(0.135, 12, 10);
  skullSocket.scale(1.08, 0.92, 0.38);
  const skullEye = new THREE.SphereGeometry(0.075, 10, 10);
  skullEye.scale(1.12, 0.85, 0.65);
  const skullNose = new THREE.ConeGeometry(0.068, 0.14, 3);
  const skullToothGap = new THREE.BoxGeometry(0.032, 0.15, 0.08);

  return {
    shieldBody,
    shieldCore,
    shieldRing,
    bladeMesh,
    bladeGuard,
    bladeGrip,
    chevronBig,
    chevronSmall,
    haloRing,
    crossBody,
    iceShard,
    iceCrystal,
    iceSnowflakeArm,
    waterDrop,
    waterBead,
    thinRippleRing,
    moonBody,
    hexSeal,
    skullBody,
    skullSocket,
    skullEye,
    skullNose,
    skullToothGap,
    dispose() {
      shieldBody.dispose();
      shieldCore.dispose();
      shieldRing.dispose();
      bladeMesh.dispose();
      bladeGuard.dispose();
      bladeGrip.dispose();
      chevronBig.dispose();
      chevronSmall.dispose();
      haloRing.dispose();
      crossBody.dispose();
      iceShard.dispose();
      iceCrystal.dispose();
      iceSnowflakeArm.dispose();
      waterDrop.dispose();
      waterBead.dispose();
      thinRippleRing.dispose();
      moonBody.dispose();
      hexSeal.dispose();
      skullBody.dispose();
      skullSocket.dispose();
      skullEye.dispose();
      skullNose.dispose();
      skullToothGap.dispose();
    },
  };
}

/**
 * Builds a sculpted PBR 3D emblem rig for a given EmblemKind using shared geometries.
 * Each rig owns its lightweight cloned materials so opacity/emissive can animate per instance.
 */
export function buildEmblemRig(
  kind: EmblemKind,
  lib: EmblemGeometryLibrary,
  accentColorOverride?: number,
): EmblemVisualRig {
  const pal = EMBLEM_PALETTES[kind];
  const coreHex = accentColorOverride ?? pal.core;
  const glowHex = accentColorOverride ?? pal.glow;

  const metalMat = new THREE.MeshStandardMaterial({
    color: pal.metal,
    metalness: 0.78,
    roughness: 0.22,
    emissive: glowHex,
    emissiveIntensity: 0.18,
    transparent: true,
    opacity: 1,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: pal.trim,
    metalness: 0.85,
    roughness: 0.18,
    emissive: pal.trim,
    emissiveIntensity: 0.25,
    transparent: true,
    opacity: 1,
  });
  const coreMat = new THREE.MeshStandardMaterial({
    color: coreHex,
    metalness: 0.15,
    roughness: 0.12,
    emissive: coreHex,
    emissiveIntensity: 1.15,
    transparent: true,
    opacity: 0.96,
  });

  const root = new THREE.Group();
  let orbitRing: THREE.Mesh | undefined;
  let coreMesh: THREE.Mesh | undefined;
  let splashGroup: THREE.Group | undefined;
  let spiresGroup: THREE.Group | undefined;
  const extraMaterials: THREE.Material[] = [];
  const shaderMaterials: THREE.ShaderMaterial[] = [];

  switch (kind) {
    case 'aegis_shield': {
      // Sculpted beveled steel-gold kite shield + sapphire crystal core + orbiting barrier ring
      const rim = new THREE.Mesh(lib.shieldBody, trimMat);
      rim.scale.set(1.09, 1.07, 0.85);
      const face = new THREE.Mesh(lib.shieldBody, metalMat);
      face.position.z = 0.03;
      coreMesh = new THREE.Mesh(lib.shieldCore, coreMat);
      coreMesh.position.set(0, 0.06, 0.14);
      orbitRing = new THREE.Mesh(lib.shieldRing, coreMat);
      orbitRing.rotation.x = Math.PI * 0.36;
      root.add(rim, face, coreMesh, orbitRing);
      break;
    }
    case 'warblade': {
      // Forged greatsword with glowing blade core, golden crossguard & grip
      const blade = new THREE.Mesh(lib.bladeMesh, metalMat);
      blade.position.y = 0.28;
      coreMesh = new THREE.Mesh(lib.bladeMesh, coreMat);
      coreMesh.scale.set(0.45, 0.86, 1.35);
      coreMesh.position.set(0, 0.28, 0.02);
      const guard = new THREE.Mesh(lib.bladeGuard, trimMat);
      guard.position.y = -0.34;
      const grip = new THREE.Mesh(lib.bladeGrip, trimMat);
      grip.position.y = -0.56;
      root.add(blade, coreMesh, guard, grip);
      break;
    }
    case 'empower_crest': {
      // Twin golden ascending 3D chevrons + radiant halo ring
      const topChev = new THREE.Mesh(lib.chevronBig, metalMat);
      topChev.position.y = 0.24;
      const botChev = new THREE.Mesh(lib.chevronSmall, trimMat);
      botChev.position.y = -0.18;
      orbitRing = new THREE.Mesh(lib.haloRing, coreMat);
      orbitRing.rotation.x = Math.PI * 0.42;
      orbitRing.position.y = -0.1;
      root.add(topChev, botChev, orbitRing);
      break;
    }
    case 'heal_cross': {
      // Beveled emerald-gold healing cross + orbiting golden ring
      const backTrim = new THREE.Mesh(lib.crossBody, trimMat);
      backTrim.scale.set(1.1, 1.1, 0.82);
      coreMesh = new THREE.Mesh(lib.crossBody, metalMat);
      coreMesh.position.z = 0.03;
      orbitRing = new THREE.Mesh(lib.haloRing, trimMat);
      orbitRing.rotation.x = Math.PI * 0.35;
      root.add(backTrim, coreMesh, orbitRing);
      break;
    }
    case 'ice_cage': {
      // Translucent GLSL Glacial Crystal Spires framing the card edges (leaves center card art readable!)
      const iceMat = new THREE.ShaderMaterial({
        vertexShader: CRYSTAL_VERTEX,
        fragmentShader: GLACIAL_CRYSTAL_FRAGMENT,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: {
          uOpacity: { value: 1 },
          uShimmer: { value: 0 },
        },
      });
      shaderMaterials.push(iceMat);
      extraMaterials.push(iceMat);

      spiresGroup = new THREE.Group();
      // 8 sculpted perimeter crystal spires angling inward from left, right, and bottom corners
      const spireSpecs: Array<[number, number, number, number, number, number]> = [
        // [x, y, z, rotZ, scaleX, scaleY]
        [-0.78, -0.42, 0.06, -0.34, 1.05, 1.12],
        [-0.86,  0.04, 0.02, -0.78, 0.82, 0.85],
        [-0.54, -0.64, 0.10, -0.14, 0.78, 0.74],
        [ 0.78, -0.42, 0.06,  0.34, 1.05, 1.12],
        [ 0.86,  0.04, 0.02,  0.78, 0.82, 0.85],
        [ 0.54, -0.64, 0.10,  0.14, 0.78, 0.74],
        [-0.64,  0.58, 0.04, -2.35, 0.70, 0.68],
        [ 0.64,  0.58, 0.04,  2.35, 0.70, 0.68],
      ];
      spireSpecs.forEach(([x, y, z, rz, sx, sy]) => {
        const spire = new THREE.Mesh(lib.iceCrystal, iceMat);
        spire.position.set(x, y, z);
        spire.rotation.set(0.12, 0, rz);
        spire.scale.set(sx, sy, sx);
        spiresGroup!.add(spire);
      });

      // Delicate translucent frost rim + faint 6-point snowflake filigree behind edges
      orbitRing = new THREE.Mesh(lib.thinRippleRing, iceMat);
      orbitRing.scale.setScalar(1.18);
      for (let k = 0; k < 3; k += 1) {
        const arm = new THREE.Mesh(lib.iceSnowflakeArm, iceMat);
        arm.rotation.z = (k * Math.PI) / 3;
        arm.scale.set(0.7, 1.35, 0.7);
        orbitRing.add(arm);
      }
      root.add(spiresGroup, orbitRing);
      break;
    }
    case 'water_splash': {
      // Glossy 3D Translucent Liquid Water Droplet + radial splash beads + thin ripple ring
      const waterMat = new THREE.ShaderMaterial({
        vertexShader: CRYSTAL_VERTEX,
        fragmentShader: LIQUID_WATER_FRAGMENT,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: {
          uOpacity: { value: 1 },
          uShimmer: { value: 0 },
        },
      });
      shaderMaterials.push(waterMat);
      extraMaterials.push(waterMat);

      coreMesh = new THREE.Mesh(lib.waterDrop, waterMat);
      coreMesh.scale.setScalar(1.08);

      splashGroup = new THREE.Group();
      for (let i = 0; i < 6; i += 1) {
        const ang = (i / 6) * Math.PI * 2;
        const bead = new THREE.Mesh(lib.waterBead, waterMat);
        bead.position.set(Math.cos(ang) * 0.42, Math.sin(ang) * 0.32, 0.08);
        bead.scale.set(0.85, 1.15, 0.85);
        splashGroup.add(bead);
      }

      orbitRing = new THREE.Mesh(lib.thinRippleRing, waterMat);
      orbitRing.rotation.x = Math.PI * 0.38;
      root.add(coreMesh, splashGroup, orbitRing);
      break;
    }
    case 'ember_crown': {
      // Jagged flame spikes radiating around a molten core
      coreMesh = new THREE.Mesh(lib.shieldCore, coreMat);
      coreMesh.scale.set(1.15, 1.35, 0.85);
      for (let i = 0; i < 5; i += 1) {
        const ang = ((i - 2) / 2.2) * 0.95;
        const spike = new THREE.Mesh(lib.iceShard, i % 2 === 0 ? metalMat : trimMat);
        spike.position.set(Math.sin(ang) * 0.44, Math.cos(ang) * 0.22, 0);
        spike.rotation.z = -ang;
        spike.scale.set(0.65, 0.72, 0.65);
        root.add(spike);
      }
      root.add(coreMesh);
      break;
    }
    case 'venom_sigil': {
      orbitRing = new THREE.Mesh(lib.hexSeal, metalMat);
      coreMesh = new THREE.Mesh(lib.shieldCore, coreMat);
      coreMesh.scale.set(0.95, 1.25, 0.75);
      root.add(orbitRing, coreMesh);
      break;
    }
    case 'moon_sigil': {
      coreMesh = new THREE.Mesh(lib.moonBody, metalMat);
      const star = new THREE.Mesh(lib.shieldCore, trimMat);
      star.scale.setScalar(0.45);
      star.position.set(0.32, 0.26, 0.08);
      orbitRing = new THREE.Mesh(lib.haloRing, coreMat);
      orbitRing.scale.setScalar(0.88);
      orbitRing.rotation.x = Math.PI * 0.42;
      root.add(coreMesh, star, orbitRing);
      break;
    }
    case 'necro_seal': {
      // Sculpted Carved Obsidian-Bone 3D Skull + Deep Eye Sockets + Glowing Elemental Eyes + Thin Soul Ring
      const boneMat = new THREE.MeshStandardMaterial({
        color: 0xd6cfe0,
        metalness: 0.35,
        roughness: 0.34,
        emissive: 0x3b185f,
        emissiveIntensity: 0.22,
        transparent: true,
        opacity: 1,
      });
      const cavityMat = new THREE.MeshStandardMaterial({
        color: 0x12061e,
        metalness: 0.15,
        roughness: 0.85,
        transparent: true,
        opacity: 1,
      });
      extraMaterials.push(boneMat, cavityMat);

      const skull = new THREE.Mesh(lib.skullBody, boneMat);
      root.add(skull);

      // Deep dark eye sockets + menacing glowing elemental eye orbs
      const leftSocket = new THREE.Mesh(lib.skullSocket, cavityMat);
      leftSocket.position.set(-0.19, 0.07, 0.125);
      leftSocket.rotation.z = 0.14;
      const rightSocket = new THREE.Mesh(lib.skullSocket, cavityMat);
      rightSocket.position.set(0.19, 0.07, 0.125);
      rightSocket.rotation.z = -0.14;

      const leftEye = new THREE.Mesh(lib.skullEye, coreMat);
      leftEye.position.set(-0.185, 0.07, 0.155);
      leftEye.rotation.z = 0.18;
      const rightEye = new THREE.Mesh(lib.skullEye, coreMat);
      rightEye.position.set(0.185, 0.07, 0.155);
      rightEye.rotation.z = -0.18;

      // Inverted dark nasal cavity
      const nose = new THREE.Mesh(lib.skullNose, cavityMat);
      nose.position.set(0, -0.12, 0.145);
      nose.scale.set(1, 1, 0.45);

      // 3 carved jaw tooth grooves
      for (const tx of [-0.11, 0, 0.11]) {
        const gap = new THREE.Mesh(lib.skullToothGap, cavityMat);
        gap.position.set(tx, -0.44, 0.13);
        root.add(gap);
      }

      // Delicate orbiting soul ring behind the skull
      orbitRing = new THREE.Mesh(lib.thinRippleRing, coreMat);
      orbitRing.scale.setScalar(1.08);
      orbitRing.position.z = -0.06;
      orbitRing.rotation.x = Math.PI * 0.24;

      coreMesh = leftEye;
      root.add(leftSocket, rightSocket, leftEye, rightEye, nose, orbitRing);
      break;
    }
  }

  return {
    root,
    orbitRing,
    coreMesh,
    splashGroup,
    spiresGroup,
    materials: [metalMat, trimMat, coreMat, ...extraMaterials],
    shaderMaterials,
  };
}
