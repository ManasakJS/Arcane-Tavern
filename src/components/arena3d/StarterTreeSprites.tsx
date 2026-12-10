import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createPainterlyTexture, PAINTERLY_ARENA_URLS } from './painterlyAssets';
import { weatheredStone } from './arenaLandmarkGeometry';
import type { ArenaFxQuality } from './FieldBiomeTerrain3D';

const flat: [number, number, number] = [-Math.PI / 2, 0, 0];

type FoliageKind = 'DAY_CORNER' | 'NIGHT_BLOSSOM' | 'NIGHT_TREE';
export type FoliageBiomeVariant =
  | 'STONE'
  | 'VOLCANO'
  | 'FOREST'
  | 'CITADEL'
  | 'SANCTUARY'
  | 'NECROPOLIS';

interface VariantConfig {
  scaleMul: number;
  dayTint: string;
  nightTint: string;
  dayEmissive: string;
  nightEmissive: string;
  dayEmissiveBoost: number;
  nightEmissiveBoost: number;
  moundColor: string;
  budColors: readonly [string, string];
  budEmissive: string;
  alwaysShowBuds: boolean;
  auraTint: string;
  scorchedFlicker: boolean;
  activeNightInDay?: boolean;
}

const VARIANT_CONFIGS: Record<FoliageBiomeVariant, VariantConfig> = {
  STONE: {
    scaleMul: 1.0,
    dayTint: '#ffffff',
    nightTint: '#ffffff',
    dayEmissive: '#d9b574',
    nightEmissive: '#a78bfa',
    dayEmissiveBoost: 0.16,
    nightEmissiveBoost: 0.52,
    moundColor: '#262e1e',
    budColors: ['#c4b5fd', '#e0aaff'],
    budEmissive: '#a78bfa',
    alwaysShowBuds: false,
    auraTint: '#c4a5ff',
    scorchedFlicker: false,
  },
  VOLCANO: {
    scaleMul: 0.94,
    dayTint: '#362320',
    nightTint: '#2c1c1c',
    dayEmissive: '#ff4d12',
    nightEmissive: '#ff4d12',
    dayEmissiveBoost: 0.54,
    nightEmissiveBoost: 0.66,
    moundColor: '#241b1a',
    budColors: ['#ff8c2b', '#ff3d00'],
    budEmissive: '#ff5722',
    alwaysShowBuds: true,
    auraTint: '#ff5a1f',
    scorchedFlicker: true,
    activeNightInDay: false,
  },
  FOREST: {
    scaleMul: 1.12,
    dayTint: '#a6f092',
    nightTint: '#4ee6b8',
    dayEmissive: '#84cc16',
    nightEmissive: '#34d399',
    dayEmissiveBoost: 0.24,
    nightEmissiveBoost: 0.48,
    moundColor: '#1f331b',
    budColors: ['#bef264', '#34d399'],
    budEmissive: '#34d399',
    alwaysShowBuds: true,
    auraTint: '#34d399',
    scorchedFlicker: false,
  },
  CITADEL: {
    scaleMul: 0.84,
    dayTint: '#e8c882',
    nightTint: '#8c94b8',
    dayEmissive: '#d9a44e',
    nightEmissive: '#60a5fa',
    dayEmissiveBoost: 0.16,
    nightEmissiveBoost: 0.30,
    moundColor: '#3a3022',
    budColors: ['#fde68a', '#f59e0b'],
    budEmissive: '#fbbf24',
    alwaysShowBuds: false,
    auraTint: '#fbbf24',
    scorchedFlicker: false,
  },
  SANCTUARY: {
    scaleMul: 0.96,
    dayTint: '#fff4dc',
    nightTint: '#cad7ff',
    dayEmissive: '#fde68a',
    nightEmissive: '#c4b5fd',
    dayEmissiveBoost: 0.26,
    nightEmissiveBoost: 0.44,
    moundColor: '#413d4f',
    budColors: ['#fef3c7', '#e0e7ff'],
    budEmissive: '#fde68a',
    alwaysShowBuds: true,
    auraTint: '#fde68a',
    scorchedFlicker: false,
  },
  NECROPOLIS: {
    scaleMul: 0.96,
    dayTint: '#4c3a63',
    nightTint: '#30244a',
    dayEmissive: '#a855f7',
    nightEmissive: '#34d399',
    dayEmissiveBoost: 0.32,
    nightEmissiveBoost: 0.56,
    moundColor: '#221c2e',
    budColors: ['#c084fc', '#34d399'],
    budEmissive: '#a855f7',
    alwaysShowBuds: true,
    auraTint: '#a855f7',
    scorchedFlicker: false,
  },
};

interface CanopyLayerSpec {
  dx: number;
  dy: number;
  dz: number;
  width: number;
  height: number;
  yaw: number;
  tiltX: number;
  shade: string;
  flip?: boolean;
}

interface GrovePlacement {
  id: string;
  kind: FoliageKind;
  x: number;
  z: number;
  scale: number;
  yaw: number;
  phase: number;
  flip?: boolean;
  layers: readonly CanopyLayerSpec[];
}

// Plush 5-layer convex-domed shrub cushions tilted toward the elevated camera — zero bare sticks.
const LUSH_SHRUB_LAYERS: readonly CanopyLayerSpec[] = [
  { dx: -0.18, dy: 0.24, dz: -0.20, width: 1.48, height: 1.18, yaw: -0.44, tiltX: -0.60, shade: '#8a94a8', flip: true },
  { dx: -0.24, dy: 0.34, dz: 0.08, width: 1.38, height: 1.12, yaw: -0.26, tiltX: -0.66, shade: '#d4dae6' },
  { dx: 0.0, dy: 0.38, dz: 0.0, width: 1.56, height: 1.26, yaw: 0.05, tiltX: -0.68, shade: '#ffffff' },
  { dx: 0.22, dy: 0.30, dz: 0.14, width: 1.32, height: 1.08, yaw: 0.46, tiltX: -0.72, shade: '#eef2f9', flip: true },
  { dx: 0.04, dy: 0.56, dz: 0.06, width: 1.18, height: 0.98, yaw: -0.14, tiltX: -0.78, shade: '#ffffff' },
];

const COMPACT_ACCENT_LAYERS: readonly CanopyLayerSpec[] = [
  { dx: -0.12, dy: 0.20, dz: -0.14, width: 1.28, height: 1.04, yaw: -0.38, tiltX: -0.62, shade: '#99a2b8', flip: true },
  { dx: 0.0, dy: 0.30, dz: 0.02, width: 1.40, height: 1.14, yaw: 0.08, tiltX: -0.68, shade: '#ffffff' },
  { dx: 0.18, dy: 0.24, dz: 0.12, width: 1.18, height: 0.96, yaw: 0.44, tiltX: -0.72, shade: '#edf2ff', flip: true },
  { dx: -0.02, dy: 0.44, dz: 0.06, width: 1.02, height: 0.86, yaw: -0.16, tiltX: -0.78, shade: '#ffffff' },
];

// Matching edge-hugging Day & Night botanical borders around the tabletop, keeping SunMoonDial (x>5.7, z∈[-1.45,1.55]) clear.
const GROVE_PLACEMENTS: Record<-1 | 1, readonly GrovePlacement[]> = {
  [-1]: [
    { id: 'tl-day-1', kind: 'DAY_CORNER', x: -6.18, z: -3.52, scale: 1.24, yaw: 0.32, phase: 0.4, layers: LUSH_SHRUB_LAYERS },
    { id: 'tl-day-2', kind: 'DAY_CORNER', x: -6.34, z: -2.15, scale: 1.06, yaw: 0.22, phase: 1.3, flip: true, layers: COMPACT_ACCENT_LAYERS },
    { id: 'tr-day-1', kind: 'DAY_CORNER', x: 6.22, z: -3.50, scale: 1.18, yaw: -0.34, phase: 2.1, flip: true, layers: LUSH_SHRUB_LAYERS },
    { id: 'tr-day-2', kind: 'DAY_CORNER', x: 6.36, z: -2.35, scale: 1.02, yaw: -0.24, phase: 2.9, layers: COMPACT_ACCENT_LAYERS },

    { id: 'tl-night-shrub', kind: 'NIGHT_TREE', x: -6.22, z: -3.54, scale: 1.26, yaw: 0.30, phase: 0.7, layers: LUSH_SHRUB_LAYERS },
    { id: 'tl-night-blossom-1', kind: 'NIGHT_BLOSSOM', x: -5.88, z: -3.22, scale: 0.96, yaw: 0.24, phase: 1.8, flip: true, layers: COMPACT_ACCENT_LAYERS },
    { id: 'tl-night-blossom-2', kind: 'NIGHT_BLOSSOM', x: -6.34, z: -2.15, scale: 1.02, yaw: 0.18, phase: 2.4, layers: COMPACT_ACCENT_LAYERS },
    { id: 'tr-night-shrub', kind: 'NIGHT_TREE', x: 6.26, z: -3.52, scale: 1.20, yaw: -0.32, phase: 3.1, flip: true, layers: LUSH_SHRUB_LAYERS },
    { id: 'tr-night-blossom-1', kind: 'NIGHT_BLOSSOM', x: 5.94, z: -3.20, scale: 0.92, yaw: -0.22, phase: 0.9, layers: COMPACT_ACCENT_LAYERS },
    { id: 'tr-night-blossom-2', kind: 'NIGHT_BLOSSOM', x: 6.36, z: -2.35, scale: 0.96, yaw: -0.18, phase: 1.5, flip: true, layers: COMPACT_ACCENT_LAYERS },
  ],
  [1]: [
    { id: 'ml-day-1', kind: 'DAY_CORNER', x: -6.36, z: 0.85, scale: 1.04, yaw: 0.24, phase: 0.9, flip: true, layers: COMPACT_ACCENT_LAYERS },
    { id: 'll-day-2', kind: 'DAY_CORNER', x: -6.28, z: 2.40, scale: 1.18, yaw: 0.28, phase: 1.6, layers: LUSH_SHRUB_LAYERS },
    { id: 'bl-day-3', kind: 'DAY_CORNER', x: -5.85, z: 3.58, scale: 1.32, yaw: 0.38, phase: 0.7, flip: true, layers: LUSH_SHRUB_LAYERS },
    { id: 'lr-day-1', kind: 'DAY_CORNER', x: 6.34, z: 2.48, scale: 1.12, yaw: -0.26, phase: 2.2, flip: true, layers: COMPACT_ACCENT_LAYERS },
    { id: 'br-day-2', kind: 'DAY_CORNER', x: 5.88, z: 3.60, scale: 1.26, yaw: -0.36, phase: 1.9, layers: LUSH_SHRUB_LAYERS },

    { id: 'ml-night-shrub', kind: 'NIGHT_TREE', x: -6.36, z: 0.85, scale: 1.06, yaw: 0.22, phase: 2.1, flip: true, layers: COMPACT_ACCENT_LAYERS },
    { id: 'll-night-shrub', kind: 'NIGHT_TREE', x: -6.32, z: 2.40, scale: 1.18, yaw: 0.28, phase: 1.2, layers: LUSH_SHRUB_LAYERS },
    { id: 'll-night-blossom', kind: 'NIGHT_BLOSSOM', x: -6.08, z: 2.74, scale: 1.04, yaw: 0.24, phase: 2.9, flip: true, layers: COMPACT_ACCENT_LAYERS },
    { id: 'bl-night-blossom', kind: 'NIGHT_BLOSSOM', x: -5.82, z: 3.62, scale: 1.32, yaw: 0.36, phase: 1.4, layers: LUSH_SHRUB_LAYERS },
    { id: 'lr-night-shrub', kind: 'NIGHT_TREE', x: 6.36, z: 2.48, scale: 1.14, yaw: -0.28, phase: 0.3, layers: COMPACT_ACCENT_LAYERS },
    { id: 'lr-night-blossom', kind: 'NIGHT_BLOSSOM', x: 6.14, z: 2.86, scale: 0.96, yaw: -0.20, phase: 3.6, flip: true, layers: COMPACT_ACCENT_LAYERS },
    { id: 'br-night-blossom', kind: 'NIGHT_BLOSSOM', x: 5.86, z: 3.62, scale: 1.24, yaw: -0.34, phase: 2.5, flip: true, layers: LUSH_SHRUB_LAYERS },
  ],
};

function pseudoRand(seed: number): number {
  const x = Math.sin(seed * 93.31 + 17.42) * 42937.25;
  return x - Math.floor(x);
}

function createDomedCanopyGeometry(): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(1, 1, 4, 4);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const r2 = Math.min(1, 4 * (x * x + y * y));
    pos.setZ(i, (1 - r2) * 0.16);
  }
  geo.computeVertexNormals();
  return geo;
}

function pushVertexColoredPart(
  list: THREE.BufferGeometry[],
  raw: THREE.BufferGeometry,
  tx: number,
  ty: number,
  tz: number,
  colorHex: string,
  aoBaseY = -0.09,
  aoSpan = 0.75,
) {
  const g = raw.index ? raw.toNonIndexed() : raw;
  if (g !== raw) raw.dispose();
  g.deleteAttribute('uv');
  g.translate(tx, ty, tz);
  g.computeVertexNormals();

  const pos = g.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  const tint = new THREE.Color(colorHex);
  for (let i = 0; i < pos.count; i += 1) {
    const py = pos.getY(i);
    const ao = 0.65 + 0.35 * THREE.MathUtils.smoothstep(py, aoBaseY, aoBaseY + aoSpan);
    const grain = 0.88 + 0.12 * pseudoRand(pos.getX(i) * 3.1 + py * 5.7 + pos.getZ(i) * 2.9);
    colors.set([tint.r * ao * grain, tint.g * ao * grain, tint.b * ao * grain], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  list.push(g);
}

function buildFoliageMoundsAndBuds(half: -1 | 1, config: VariantConfig) {
  const moundParts: THREE.BufferGeometry[] = [];
  const budParts: THREE.BufferGeometry[] = [];

  const anchorRoots: Array<{ x: number; z: number; scale: number; isBlossom: boolean; seed: number }> =
    half < 0
      ? [
          { x: -6.18, z: -3.52, scale: 1.15, isBlossom: true, seed: 11 },
          { x: -6.34, z: -2.15, scale: 0.96, isBlossom: true, seed: 23 },
          { x: 6.22, z: -3.50, scale: 1.10, isBlossom: true, seed: 37 },
          { x: 6.36, z: -2.35, scale: 0.92, isBlossom: true, seed: 47 },
        ]
      : [
          { x: -6.36, z: 0.85, scale: 0.94, isBlossom: config.alwaysShowBuds, seed: 59 },
          { x: -6.28, z: 2.40, scale: 1.08, isBlossom: true, seed: 71 },
          { x: -5.85, z: 3.58, scale: 1.20, isBlossom: true, seed: 83 },
          { x: 6.34, z: 2.48, scale: 1.02, isBlossom: true, seed: 97 },
          { x: 5.88, z: 3.60, scale: 1.14, isBlossom: true, seed: 127 },
        ];

  for (const anchor of anchorRoots) {
    const s = anchor.scale * config.scaleMul;
    const mound = weatheredStone(anchor.seed, true).scale(0.62 * s, 0.095 * s, 0.52 * s);
    mound.rotateY(pseudoRand(anchor.seed + 2) * Math.PI);
    pushVertexColoredPart(moundParts, mound, anchor.x, -0.095, anchor.z, config.moundColor, -0.14, 0.20);

    if (anchor.isBlossom) {
      for (let i = 0; i < 6; i += 1) {
        const sn = anchor.seed + i * 19;
        const bx = anchor.x + (pseudoRand(sn) - 0.5) * 0.54 * s;
        const by = 0.18 + pseudoRand(sn + 3) * 0.24 * s;
        const bz = anchor.z + (pseudoRand(sn + 7) - 0.5) * 0.50 * s;
        const bud = new THREE.IcosahedronGeometry(0.032 + pseudoRand(sn + 11) * 0.022, 0).scale(1.15, 0.82, 1.15);
        bud.rotateY(pseudoRand(sn + 13) * Math.PI);
        pushVertexColoredPart(
          budParts,
          bud,
          bx,
          by,
          bz,
          i % 2 === 0 ? config.budColors[0] : config.budColors[1],
          0.12,
          0.42,
        );
      }
    }
  }

  const pack = (parts: THREE.BufferGeometry[]) => {
    if (parts.length === 0) return null;
    const merged = mergeGeometries(parts);
    parts.forEach((p) => p.dispose());
    return merged ?? null;
  };

  return {
    mounds: pack(moundParts),
    buds: pack(budParts),
  };
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const paint = canvas.getContext('2d');
  if (paint) {
    const gradient = paint.createRadialGradient(32, 32, 1, 32, 32, 31);
    gradient.addColorStop(0, 'rgba(8, 10, 16, 0.80)');
    gradient.addColorStop(0.45, 'rgba(8, 10, 16, 0.42)');
    gradient.addColorStop(1, 'rgba(8, 10, 16, 0)');
    paint.fillStyle = gradient;
    paint.fillRect(0, 0, 64, 64);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function createBlossomAuraTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
    g.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
    g.addColorStop(0.45, 'rgba(255, 255, 255, 0.30)');
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface StarterTreeSpritesProps {
  half: -1 | 1;
  dayFactorRef?: MutableRefObject<number>;
  fxQuality?: ArenaFxQuality;
  variant?: FoliageBiomeVariant;
}

export function StarterTreeSprites({
  half,
  dayFactorRef,
  fxQuality = 'high',
  variant = 'STONE',
}: StarterTreeSpritesProps) {
  const config = VARIANT_CONFIGS[variant];

  const textures = useMemo(
    () => ({
      DAY_CORNER: createPainterlyTexture(PAINTERLY_ARENA_URLS.foliageDayCorner, { anisotropy: 4 }),
      NIGHT_BLOSSOM: createPainterlyTexture(PAINTERLY_ARENA_URLS.foliageNightBlossom, { anisotropy: 4 }),
      NIGHT_TREE: createPainterlyTexture(PAINTERLY_ARENA_URLS.foliageNightTree, { anisotropy: 4 }),
    }),
    [],
  );
  const shadowTex = useMemo(createContactShadowTexture, []);
  const blossomAuraTex = useMemo(createBlossomAuraTexture, []);
  const domedGeo = useMemo(createDomedCanopyGeometry, []);
  const staticMeshes = useMemo(() => buildFoliageMoundsAndBuds(half, config), [half, config]);

  const moundMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const budsGroupRef = useRef<THREE.Group>(null);
  const budsMatRef = useRef<THREE.MeshStandardMaterial>(null);

  const groveGroupRefs = useRef<Array<THREE.Group | null>>([]);
  const swayGroupRefs = useRef<Array<THREE.Group | null>>([]);
  const layerMatRefs = useRef<Array<Array<THREE.MeshStandardMaterial | null>>>([]);
  const auraRefs = useRef<Array<THREE.MeshBasicMaterial | null>>([]);

  const tints = useMemo(
    () => ({
      moundDay: new THREE.Color('#c8c1ad'),
      moundNight: new THREE.Color('#5a6b94'),
      dayVariantTint: new THREE.Color(config.dayTint),
      nightVariantTint: new THREE.Color(config.nightTint),
      dayEmissive: new THREE.Color(config.dayEmissive),
      nightEmissive: new THREE.Color(config.nightEmissive),
      layerBase: new THREE.Color(),
    }),
    [config],
  );

  useEffect(() => {
    return () => {
      textures.DAY_CORNER.dispose();
      textures.NIGHT_BLOSSOM.dispose();
      textures.NIGHT_TREE.dispose();
      shadowTex.dispose();
      blossomAuraTex.dispose();
      domedGeo.dispose();
      staticMeshes.mounds?.dispose();
      staticMeshes.buds?.dispose();
    };
  }, [textures, shadowTex, blossomAuraTex, domedGeo, staticMeshes]);

  const placements = GROVE_PLACEMENTS[half];

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const df = dayFactorRef?.current ?? 1;
    const nightWeight = 1 - df;
    const allowMotion = fxQuality !== 'low';

    const dayAlpha = THREE.MathUtils.smoothstep(df, 0.08, 0.72);
    const nightAlpha = THREE.MathUtils.smoothstep(nightWeight, 0.08, 0.72);

    if (moundMatRef.current) {
      moundMatRef.current.color.lerpColors(tints.moundNight, tints.moundDay, df);
    }

    if (budsGroupRef.current && budsMatRef.current) {
      const budAlpha = config.alwaysShowBuds ? 0.92 : nightAlpha;
      budsGroupRef.current.visible = budAlpha > 0.02;
      budsMatRef.current.opacity = budAlpha;
      const budPulse = allowMotion
        ? config.scorchedFlicker
          ? 0.78 + 0.28 * Math.sin(t * 4.4 + half) * Math.cos(t * 2.9 + half)
          : 0.88 + 0.14 * Math.sin(t * 2.1 + half)
        : 1;
      budsMatRef.current.emissiveIntensity =
        (config.alwaysShowBuds ? 0.85 : 0.3 + 0.85 * nightAlpha) * budPulse;
    }

    placements.forEach((grove, idx) => {
      const group = groveGroupRefs.current[idx];
      const swayGroup = swayGroupRefs.current[idx];
      const mats = layerMatRefs.current[idx];
      const aura = auraRefs.current[idx];

      const isDayGrove = grove.kind === 'DAY_CORNER';
      const activeAlpha = isDayGrove ? dayAlpha : nightAlpha;

      if (group) {
        group.visible = activeAlpha > 0.02;
      }

      if (mats) {
        const pulse = allowMotion
          ? config.scorchedFlicker
            ? 0.76 + 0.28 * Math.sin(t * 4.1 + grove.phase)
            : 0.9 + 0.1 * Math.sin(t * 1.4 + grove.phase)
          : 1;
        grove.layers.forEach((layer, lIdx) => {
          const mat = mats[lIdx];
          if (!mat) return;
          mat.opacity = activeAlpha;
          if (isDayGrove) {
            mat.emissive.copy(tints.dayEmissive);
            mat.emissiveIntensity = config.dayEmissiveBoost * dayAlpha * pulse;
            tints.layerBase.set(layer.shade).multiply(tints.dayVariantTint);
          } else {
            mat.emissive.copy(tints.nightEmissive);
            const mul = grove.kind === 'NIGHT_BLOSSOM' ? 1.0 : 0.65;
            mat.emissiveIntensity = config.nightEmissiveBoost * nightAlpha * pulse * mul;
            tints.layerBase.set(layer.shade).multiply(tints.nightVariantTint);
          }
          mat.color.copy(tints.layerBase);
        });
      }

      if (aura) {
        const pulse = allowMotion ? 0.86 + 0.14 * Math.sin(t * 1.6 + grove.phase) : 1;
        const auraVis = config.scorchedFlicker ? Math.max(0.55, activeAlpha) : nightAlpha;
        aura.opacity = auraVis * 0.42 * pulse;
      }

      if (swayGroup && allowMotion) {
        const speed = config.scorchedFlicker ? 1.45 : 1.02;
        swayGroup.rotation.z = Math.sin(t * speed + grove.phase) * 0.020;
        swayGroup.rotation.x = Math.cos(t * (speed * 0.8) + grove.phase) * 0.010;
      } else if (swayGroup) {
        swayGroup.rotation.z = 0;
        swayGroup.rotation.x = 0;
      }
    });
  });

  return (
    <group name={`starter-photographic-trees-${half}-${variant.toLowerCase()}`}>
      {staticMeshes.mounds && (
        <mesh geometry={staticMeshes.mounds} receiveShadow>
          <meshStandardMaterial ref={moundMatRef} vertexColors roughness={0.95} />
        </mesh>
      )}

      {staticMeshes.buds && (
        <group ref={budsGroupRef}>
          <mesh geometry={staticMeshes.buds}>
            <meshStandardMaterial
              ref={budsMatRef}
              vertexColors
              emissive={config.budEmissive}
              emissiveIntensity={0.85}
              roughness={0.42}
              transparent
              opacity={0}
            />
          </mesh>
        </group>
      )}

      {placements.map((grove, idx) => (
        <group
          key={grove.id}
          ref={(el) => {
            groveGroupRefs.current[idx] = el;
          }}
          position={[grove.x, -0.06, grove.z]}
        >
          <mesh rotation={flat} position={[0.04, 0.01, 0.05]}>
            <planeGeometry args={[1.62 * grove.scale * config.scaleMul, 1.05 * grove.scale * config.scaleMul]} />
            <meshBasicMaterial map={shadowTex} transparent depthWrite={false} opacity={0.72} />
          </mesh>

          <group rotation-y={grove.yaw} scale={grove.scale * config.scaleMul}>
            <group
              ref={(el) => {
                swayGroupRefs.current[idx] = el;
              }}
              scale-x={grove.flip ? -1 : 1}
            >
              {grove.layers.map((layer, lIdx) => (
                <mesh
                  key={`${grove.id}-layer-${lIdx}`}
                  geometry={domedGeo}
                  position={[layer.dx, layer.dy, layer.dz]}
                  rotation={[layer.tiltX, layer.yaw, 0]}
                  scale={[layer.width * (layer.flip ? -1 : 1), layer.height, 1]}
                  name="starter-tree-portrait"
                >
                  <meshStandardMaterial
                    ref={(el) => {
                      if (!layerMatRefs.current[idx]) {
                        layerMatRefs.current[idx] = [];
                      }
                      layerMatRefs.current[idx][lIdx] = el;
                    }}
                    map={textures[grove.kind]}
                    emissiveMap={textures[grove.kind]}
                    emissive={grove.kind === 'DAY_CORNER' ? config.dayEmissive : config.nightEmissive}
                    emissiveIntensity={grove.kind === 'DAY_CORNER' ? config.dayEmissiveBoost : config.nightEmissiveBoost}
                    roughness={0.90}
                    transparent
                    alphaTest={0.14}
                    side={THREE.DoubleSide}
                  />
                </mesh>
              ))}

              {(grove.kind === 'NIGHT_BLOSSOM' || config.scorchedFlicker) && (
                <mesh position={[0, 0.42, -0.04]} rotation={[-0.58, 0, 0]}>
                  <planeGeometry args={[1.95, 1.55]} />
                  <meshBasicMaterial
                    ref={(el) => {
                      auraRefs.current[idx] = el;
                    }}
                    map={blossomAuraTex}
                    color={config.auraTint}
                    transparent
                    opacity={0}
                    depthWrite={false}
                    blending={THREE.AdditiveBlending}
                  />
                </mesh>
              )}
            </group>
          </group>
        </group>
      ))}
    </group>
  );
}
