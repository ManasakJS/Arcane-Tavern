import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { bevelBlock, taperedCurve, weatheredStone } from './arenaLandmarkGeometry';
import type { ArenaBiome, ArenaFxQuality } from './FieldBiomeTerrain3D';

type Half = -1 | 1;
type XYZ = [number, number, number];
const flat: XYZ = [-Math.PI / 2, 0, 0];

function hashSeed(n: number): number {
  const v = Math.sin(n * 93.3149 + 19.73) * 42937.25;
  return v - Math.floor(v);
}

function addColoredPart(
  list: THREE.BufferGeometry[],
  raw: THREE.BufferGeometry,
  colorHex: string,
  pos: XYZ,
  scale: XYZ = [1, 1, 1],
  rot: XYZ = [0, 0, 0],
  aoMinY = -1.6,
  aoSpan = 2.0,
  clampMaxY?: number,
) {
  const g = raw.index ? raw.toNonIndexed() : raw;
  if (g !== raw) raw.dispose();
  g.deleteAttribute('uv');
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(...pos),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
    new THREE.Vector3(...scale),
  );
  g.applyMatrix4(m);

  const p = g.getAttribute('position');
  if (clampMaxY !== undefined) {
    for (let i = 0; i < p.count; i += 1) {
      if (p.getY(i) > clampMaxY) {
        p.setY(i, clampMaxY);
      }
    }
  }
  g.computeVertexNormals();

  const cs = new Float32Array(p.count * 3);
  const tint = new THREE.Color(colorHex);
  for (let i = 0; i < p.count; i += 1) {
    const py = p.getY(i);
    const ao = 0.62 + 0.38 * THREE.MathUtils.smoothstep(py, aoMinY, aoMinY + aoSpan);
    const grain = 0.87 + 0.13 * hashSeed(p.getX(i) * 3.1 + py * 5.3 + p.getZ(i) * 2.9);
    cs.set([tint.r * ao * grain, tint.g * ao * grain, tint.b * ao * grain], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(cs, 3));
  list.push(g);
}

function packBatch(parts: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (parts.length === 0) return null;
  const merged = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  return merged ?? null;
}

function createBrazierHaloTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
    g.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
    g.addColorStop(0.4, 'rgba(255, 255, 255, 0.38)');
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface TerraceStoneScheme {
  rockDark: string;
  rockMid: string;
  terraceMain: string;
  terraceLight: string;
  goldTrim: string;
  leafDark: string;
  leafLight: string;
}

const TERRACE_SCHEMES: Record<Exclude<ArenaBiome, 'OCEAN' | 'VOLCANO'>, TerraceStoneScheme> = {
  STONE: {
    rockDark: '#47424a',
    rockMid: '#686063',
    terraceMain: '#9c9282',
    terraceLight: '#cbc0ad',
    goldTrim: '#e0b768',
    leafDark: '#425b3e',
    leafLight: '#769666',
  },
  FOREST: {
    rockDark: '#354534',
    rockMid: '#4c6148',
    terraceMain: '#6e7e61',
    terraceLight: '#97a885',
    goldTrim: '#98c468',
    leafDark: '#264d2b',
    leafLight: '#5c9e58',
  },
  CITADEL: {
    rockDark: '#594836',
    rockMid: '#7d654b',
    terraceMain: '#b59469',
    terraceLight: '#dec295',
    goldTrim: '#f5bf56',
    leafDark: '#4f5a33',
    leafLight: '#8c9c56',
  },
  SANCTUARY: {
    rockDark: '#524e66',
    rockMid: '#75708f',
    terraceMain: '#aba5c2',
    terraceLight: '#dcd6eb',
    goldTrim: '#eed082',
    leafDark: '#4a5a63',
    leafLight: '#89a39b',
  },
  NECROPOLIS: {
    rockDark: '#2f273d',
    rockMid: '#463a59',
    terraceMain: '#615475',
    terraceLight: '#87789e',
    goldTrim: '#9d76cf',
    leafDark: '#352b47',
    leafLight: '#665380',
  },
  CHRONOS: {
    rockDark: '#303b4d',
    rockMid: '#495973',
    terraceMain: '#687b96',
    terraceLight: '#97abc4',
    goldTrim: '#d9b166',
    leafDark: '#2e4a52',
    leafLight: '#5a8e94',
  },
};

interface BuiltArchitecture {
  cliffGeo: THREE.BufferGeometry | null;
  terraceGeo: THREE.BufferGeometry | null;
  goldTrimGeo: THREE.BufferGeometry | null;
  brazierFlameGeo: THREE.BufferGeometry | null;
  terraceFloraGeo: THREE.BufferGeometry | null;
  floraBlossomGeo: THREE.BufferGeometry | null;
  shardsGeo: THREE.BufferGeometry | null;
  brazierPositions: ReadonlyArray<XYZ>;
}

function addBotanicalCluster(
  floraParts: THREE.BufferGeometry[],
  blossomParts: THREE.BufferGeometry[],
  scheme: TerraceStoneScheme,
  vinePoints: [number, number, number][],
  leafSpecs: ReadonlyArray<{ pos: XYZ; rot: XYZ; scale: XYZ }>,
  budOffsets: ReadonlyArray<XYZ>,
  vineRadius = 0.028,
) {
  addColoredPart(
    floraParts,
    taperedCurve(vinePoints, vineRadius, 'vine'),
    scheme.leafDark,
    [0, 0, 0],
    [1, 1, 1],
    [0, 0, 0],
    -0.45,
    0.55,
  );
  leafSpecs.forEach((leaf, idx) => {
    addColoredPart(
      floraParts,
      new THREE.IcosahedronGeometry(0.09, 0),
      idx % 2 === 0 ? scheme.leafLight : scheme.leafDark,
      leaf.pos,
      leaf.scale,
      leaf.rot,
      -0.45,
      0.55,
    );
  });
  budOffsets.forEach((bud, idx) => {
    addColoredPart(
      blossomParts,
      new THREE.OctahedronGeometry(0.044, 0),
      '#ffffff',
      bud,
      [0.85, 1.35, 0.85],
      [0.15 * (idx % 2 === 0 ? 1 : -1), idx * 0.7, 0.12],
      -0.4,
      0.55,
    );
  });
}

function buildSkyArchitecture(
  half: Half,
  biome: ArenaBiome,
  highDetail: boolean,
  compact: boolean,
): BuiltArchitecture {
  const scheme =
    biome !== 'OCEAN' && biome !== 'VOLCANO' ? TERRACE_SCHEMES[biome] : TERRACE_SCHEMES.STONE;

  const cliffParts: THREE.BufferGeometry[] = [];
  const terraceParts: THREE.BufferGeometry[] = [];
  const goldParts: THREE.BufferGeometry[] = [];
  const flameParts: THREE.BufferGeometry[] = [];
  const floraParts: THREE.BufferGeometry[] = [];
  const blossomParts: THREE.BufferGeometry[] = [];
  const shardParts: THREE.BufferGeometry[] = [];
  const brazierPositions: XYZ[] = [];

  // 1. Floating rocky cliff underside strictly beneath y <= -0.26 (zero chance of poking through tabletop)
  const cliffCols = highDetail ? 9 : 6;
  for (let i = 0; i < cliffCols; i += 1) {
    const t = i / (cliffCols - 1);
    const x = -5.5 + t * 11.0 + (hashSeed(i * 19 + half) - 0.5) * 0.20;
    const edgeTaper = 1.0 - Math.abs(t - 0.5) * 0.42;
    const zOuter = half * (3.85 * edgeTaper + 0.35);
    const seed = 310 + i * 23 + half * 41;
    const vScale = (0.38 + hashSeed(seed) * 0.24) * edgeTaper;

    addColoredPart(
      cliffParts,
      weatheredStone(seed, false),
      scheme.rockMid,
      [x, -0.78, zOuter * 0.92],
      [0.86, vScale, 0.72],
      [0.08 * half, hashSeed(seed + 3) * Math.PI, 0.05],
      -1.55,
      1.3,
      -0.26,
    );
    addColoredPart(
      cliffParts,
      weatheredStone(seed + 11, false),
      scheme.rockDark,
      [x * 0.88, -1.16, zOuter * 0.62],
      [0.68, vScale * 1.15, 0.58],
      [-0.10 * half, hashSeed(seed + 7) * Math.PI, -0.05],
      -1.65,
      1.3,
      -0.28,
    );
  }

  for (const sx of [-1, 1]) {
    for (let j = 0; j < 4; j += 1) {
      const seed = 620 + sx * 37 + half * 53 + j * 17;
      const cz = half * (0.78 + j * 0.96);
      const cx = sx * (5.65 + hashSeed(seed) * 0.35);
      addColoredPart(
        cliffParts,
        weatheredStone(seed, false),
        j % 2 === 0 ? scheme.rockDark : scheme.rockMid,
        [cx, -0.82 - hashSeed(seed + 2) * 0.22, cz],
        [0.58, 0.44, 0.56],
        [0.08, hashSeed(seed + 5) * Math.PI, sx * 0.1],
        -1.55,
        1.3,
        -0.26,
      );
    }
  }

  // 2. Carved architectural base relief along top/bottom skirt (z = half * 4.18..4.34)
  addColoredPart(
    terraceParts,
    new RoundedBoxGeometry(12.24, 0.14, 0.42, 1, 0.028),
    scheme.terraceMain,
    [0, -0.18, half * 4.18],
    [1, 1, 1],
    [0, 0, 0],
    -0.35,
    0.5,
  );
  addColoredPart(
    terraceParts,
    new RoundedBoxGeometry(12.48, 0.14, 0.38, 1, 0.025),
    scheme.rockMid,
    [0, -0.29, half * 4.30],
    [1, 1, 1],
    [0, 0, 0],
    -0.45,
    0.5,
  );
  // Two-tier antique-gold cornice molding bands
  addColoredPart(
    goldParts,
    new RoundedBoxGeometry(12.22, 0.024, 0.042, 1, 0.008),
    scheme.goldTrim,
    [0, -0.105, half * 4.37],
    [1, 1, 1],
    [0, 0, 0],
    -0.2,
    0.4,
  );
  addColoredPart(
    goldParts,
    new RoundedBoxGeometry(12.46, 0.022, 0.040, 1, 0.008),
    scheme.goldTrim,
    [0, -0.222, half * 4.47],
    [1, 1, 1],
    [0, 0, 0],
    -0.3,
    0.4,
  );

  // Spaced beveled pilaster buttresses & recessed panel bays along top/bottom
  const pilasterXs = compact ? [-5.2, -2.6, 0, 2.6, 5.2] : [-5.4, -3.6, -1.8, 0, 1.8, 3.6, 5.4];
  for (let i = 0; i < pilasterXs.length; i += 1) {
    const px = pilasterXs[i];
    addColoredPart(
      terraceParts,
      bevelBlock(),
      scheme.terraceLight,
      [px, -0.20, half * 4.40],
      [0.32, 0.28, 0.16],
      [0, 0, 0],
      -0.35,
      0.5,
    );
    addColoredPart(
      terraceParts,
      new RoundedBoxGeometry(0.36, 0.085, 0.15, 1, 0.016),
      scheme.rockDark,
      [px, -0.31, half * 4.44],
      [1, 1, 1],
      [0, 0, 0],
      -0.45,
      0.5,
    );
    addColoredPart(
      goldParts,
      new RoundedBoxGeometry(0.34, 0.026, 0.18, 1, 0.007),
      scheme.goldTrim,
      [px, -0.105, half * 4.40],
      [1, 1, 1],
      [0, 0, 0],
      -0.2,
      0.4,
    );

    if (i < pilasterXs.length - 1) {
      const nextPx = pilasterXs[i + 1];
      const midX = (px + nextPx) * 0.5;
      const bayWidth = Math.max(0.75, nextPx - px - 0.52);
      addColoredPart(
        terraceParts,
        new RoundedBoxGeometry(bayWidth, 0.085, 0.055, 1, 0.012),
        scheme.rockDark,
        [midX, -0.185, half * 4.375],
        [1, 1, 1],
        [0, 0, 0],
        -0.35,
        0.5,
      );
      addColoredPart(
        terraceParts,
        new RoundedBoxGeometry(bayWidth * 0.88, 0.068, 0.048, 1, 0.010),
        scheme.rockDark,
        [midX, -0.295, half * 4.465],
        [1, 1, 1],
        [0, 0, 0],
        -0.45,
        0.5,
      );
      if (!compact) {
        addColoredPart(
          goldParts,
          new RoundedBoxGeometry(0.14, 0.036, 0.032, 1, 0.008),
          scheme.goldTrim,
          [midX, -0.185, half * 4.398],
          [1, 1, 1],
          [0, 0, 0],
          -0.25,
          0.4,
        );
      }
    }
  }

  // Side stepped terrace skirts, pilasters, recessed bays & two-tier gold cornice
  // (keep right-side SunMoonDial pocket x in [5.75, 8.2], z in [-1.65, +1.65] completely clear)
  for (const sx of [-1, 1]) {
    const flankLength = sx < 0 ? 4.15 : 2.45;
    const flankCenterZ = sx < 0 ? half * 2.15 : half * 2.98;
    addColoredPart(
      terraceParts,
      new RoundedBoxGeometry(0.64, 0.14, flankLength, 1, 0.028),
      scheme.terraceMain,
      [sx * 6.08, -0.18, flankCenterZ],
      [1, 1, 1],
      [0, 0, 0],
      -0.35,
      0.5,
    );
    addColoredPart(
      terraceParts,
      new RoundedBoxGeometry(0.62, 0.14, flankLength + 0.08, 1, 0.025),
      scheme.rockMid,
      [sx * 6.16, -0.29, flankCenterZ + half * 0.03],
      [1, 1, 1],
      [0, 0, 0],
      -0.45,
      0.5,
    );
    addColoredPart(
      goldParts,
      new RoundedBoxGeometry(0.042, 0.024, flankLength, 1, 0.008),
      scheme.goldTrim,
      [sx * 6.38, -0.105, flankCenterZ],
      [1, 1, 1],
      [0, 0, 0],
      -0.2,
      0.4,
    );
    addColoredPart(
      goldParts,
      new RoundedBoxGeometry(0.040, 0.022, flankLength + 0.06, 1, 0.008),
      scheme.goldTrim,
      [sx * 6.46, -0.222, flankCenterZ + half * 0.03],
      [1, 1, 1],
      [0, 0, 0],
      -0.3,
      0.4,
    );

    // Flank pilasters & recessed panel bays (right flank strictly |z| >= 2.10)
    const flankPilasters = sx < 0 ? [0.65, 1.95, 3.25] : [2.10, 3.35];
    for (let i = 0; i < flankPilasters.length; i += 1) {
      const pz = half * flankPilasters[i];
      addColoredPart(
        terraceParts,
        bevelBlock(),
        scheme.terraceLight,
        [sx * 6.40, -0.20, pz],
        [0.16, 0.28, 0.30],
        [0, 0, 0],
        -0.35,
        0.5,
      );
      addColoredPart(
        terraceParts,
        new RoundedBoxGeometry(0.15, 0.085, 0.34, 1, 0.016),
        scheme.rockDark,
        [sx * 6.44, -0.31, pz],
        [1, 1, 1],
        [0, 0, 0],
        -0.45,
        0.5,
      );
      addColoredPart(
        goldParts,
        new RoundedBoxGeometry(0.18, 0.026, 0.32, 1, 0.007),
        scheme.goldTrim,
        [sx * 6.40, -0.105, pz],
        [1, 1, 1],
        [0, 0, 0],
        -0.2,
        0.4,
      );

      if (i < flankPilasters.length - 1) {
        const bz = half * ((flankPilasters[i] + flankPilasters[i + 1]) * 0.5);
        addColoredPart(
          terraceParts,
          new RoundedBoxGeometry(0.055, 0.085, 0.88, 1, 0.012),
          scheme.rockDark,
          [sx * 6.375, -0.185, bz],
          [1, 1, 1],
          [0, 0, 0],
          -0.35,
          0.5,
        );
      }
    }

    // 3. Outward octagonal corner pedestals at [±6.95, -0.04, half * 3.88] matching exposed corner shrines
    if (!compact) {
      const pedX = sx * 6.95;
      const pedZ = half * 3.88;
      // Supporting rocky crag beneath outward pedestal (clamped <= -0.26)
      addColoredPart(
        cliffParts,
        weatheredStone(810 + sx * 19 + half * 31, false),
        scheme.rockDark,
        [pedX, -0.52, pedZ],
        [0.86, 0.42, 0.86],
        [0.06 * half, sx * 0.5, 0.05],
        -1.35,
        1.1,
        -0.26,
      );
      addColoredPart(
        terraceParts,
        new THREE.CylinderGeometry(0.84, 0.96, 0.20, 8),
        scheme.rockMid,
        [pedX, -0.22, pedZ],
        [1, 1, 1],
        [0, Math.PI / 8, 0],
        -0.38,
        0.6,
      );
      addColoredPart(
        terraceParts,
        new THREE.CylinderGeometry(0.75, 0.82, 0.07, 8),
        scheme.terraceMain,
        [pedX, -0.10, pedZ],
        [1, 1, 1],
        [0, Math.PI / 8, 0],
        -0.3,
        0.6,
      );
      addColoredPart(
        terraceParts,
        new THREE.CylinderGeometry(0.67, 0.72, 0.14, 8),
        scheme.terraceLight,
        [pedX, -0.04, pedZ],
        [1, 1, 1],
        [0, Math.PI / 8, 0],
        -0.25,
        0.6,
      );
      addColoredPart(
        terraceParts,
        new THREE.CylinderGeometry(0.71, 0.67, 0.05, 8),
        scheme.terraceLight,
        [pedX, 0.045, pedZ],
        [1, 1, 1],
        [0, Math.PI / 8, 0],
        -0.2,
        0.5,
      );
      addColoredPart(
        goldParts,
        new THREE.TorusGeometry(0.74, 0.020, 6, 24),
        scheme.goldTrim,
        [pedX, -0.085, pedZ],
        [1, 1, 1],
        flat,
        -0.2,
        0.5,
      );
      addColoredPart(
        goldParts,
        new THREE.TorusGeometry(0.69, 0.024, 6, 24),
        scheme.goldTrim,
        [pedX, 0.065, pedZ],
        [1, 1, 1],
        flat,
        -0.2,
        0.5,
      );

      // 4. Clean corner sanctuary braziers seated on outer terrace corner plinths
      const brX = sx * 5.88;
      const brZ = half * 4.18;
      brazierPositions.push([brX, 0.28, brZ]);
      addColoredPart(
        terraceParts,
        new THREE.CylinderGeometry(0.14, 0.19, 0.22, 6),
        scheme.terraceMain,
        [brX, -0.02, brZ],
        [1, 1, 1],
        [0, 0, 0],
        -0.2,
        0.5,
      );
      addColoredPart(
        terraceParts,
        new THREE.CylinderGeometry(0.19, 0.11, 0.11, 6),
        scheme.terraceLight,
        [brX, 0.14, brZ],
        [1, 1, 1],
        [0, 0, 0],
        0,
        0.5,
      );
      addColoredPart(
        goldParts,
        new THREE.TorusGeometry(0.17, 0.020, 6, 12),
        scheme.goldTrim,
        [brX, 0.19, brZ],
        [1, 1, 1],
        flat,
        0,
        0.5,
      );
      addColoredPart(
        flameParts,
        new THREE.OctahedronGeometry(0.095, 0),
        '#ffffff',
        [brX, 0.28, brZ],
        [0.82, 1.45, 0.82],
        [0, sx * 0.4, 0],
        0.2,
        0.5,
      );
    }
  }

  // 5. 3D Botanical perimeter vines, sculpted leaf clusters & glowing buds
  const skirtFloraXs = compact ? [-5.25, 5.25] : [-4.55, -2.75, 2.75, 4.55];
  for (const fx of skirtFloraXs) {
    const dir = fx < 0 ? -1 : 1;
    const zEdge = half * 4.38;
    const zOut = half * 4.52;
    addBotanicalCluster(
      floraParts,
      blossomParts,
      scheme,
      [
        [fx - dir * 0.32, -0.10, zEdge],
        [fx, -0.18, zOut],
        [fx + dir * 0.34, -0.29, zOut + half * 0.04],
      ],
      highDetail
        ? [
            { pos: [fx - dir * 0.16, -0.13, zOut], rot: [0.35 * half, dir * 0.4, 0.2], scale: [1.35, 0.32, 0.72] },
            { pos: [fx + dir * 0.04, -0.19, zOut + half * 0.04], rot: [0.48 * half, -dir * 0.3, -0.15], scale: [1.25, 0.32, 0.68] },
            { pos: [fx + dir * 0.24, -0.26, zOut + half * 0.05], rot: [0.52 * half, dir * 0.5, 0.1], scale: [1.15, 0.30, 0.64] },
          ]
        : [
            { pos: [fx - dir * 0.10, -0.14, zOut], rot: [0.38 * half, dir * 0.4, 0.2], scale: [1.3, 0.32, 0.7] },
            { pos: [fx + dir * 0.18, -0.24, zOut + half * 0.04], rot: [0.5 * half, -dir * 0.3, -0.1], scale: [1.18, 0.30, 0.65] },
          ],
      compact
        ? [[fx + dir * 0.02, -0.15, zOut + half * 0.05]]
        : [
            [fx - dir * 0.08, -0.11, zOut + half * 0.04],
            [fx + dir * 0.20, -0.22, zOut + half * 0.07],
          ],
      compact ? 0.022 : 0.028,
    );
  }

  if (!compact) {
    // Corner-pedestal creeping vines & flank skirt details (strictly clear of SunMoonDial z in [-1.65, +1.65])
    for (const sx of [-1, 1]) {
      const cx = sx * 6.52;
      const cz = half * 4.22;
      addBotanicalCluster(
        floraParts,
        blossomParts,
        scheme,
        [
          [cx - sx * 0.25, -0.09, cz - half * 0.14],
          [cx + sx * 0.12, -0.16, cz + half * 0.10],
          [cx + sx * 0.44, -0.26, cz - half * 0.06],
        ],
        [
          { pos: [cx - sx * 0.05, -0.12, cz + half * 0.06], rot: [0.32 * half, sx * 0.5, 0.18], scale: [1.4, 0.34, 0.75] },
          { pos: [cx + sx * 0.26, -0.19, cz + half * 0.12], rot: [0.42 * half, -sx * 0.4, -0.2], scale: [1.28, 0.32, 0.72] },
          { pos: [cx + sx * 0.42, -0.24, cz - half * 0.02], rot: [0.28 * half, sx * 0.7, 0.15], scale: [1.15, 0.30, 0.68] },
        ],
        [
          [cx + sx * 0.04, -0.09, cz + half * 0.10],
          [cx + sx * 0.34, -0.18, cz + half * 0.04],
        ],
        0.028,
      );

      // Flank edge vines (left at |z| = 1.45 & 2.85; right ONLY at |z| = 2.85)
      const flankZs = sx < 0 ? [1.45, 2.85] : [2.85];
      for (const fzAbs of flankZs) {
        const fz = half * fzAbs;
        const fx = sx * 6.42;
        addBotanicalCluster(
          floraParts,
          blossomParts,
          scheme,
          [
            [fx, -0.11, fz - half * 0.28],
            [fx + sx * 0.06, -0.19, fz],
            [fx + sx * 0.04, -0.28, fz + half * 0.28],
          ],
          [
            { pos: [fx + sx * 0.06, -0.14, fz - half * 0.10], rot: [0.2, sx * 0.3, 0.4 * sx], scale: [0.74, 0.32, 1.25] },
            { pos: [fx + sx * 0.08, -0.23, fz + half * 0.14], rot: [-0.2, -sx * 0.3, 0.45 * sx], scale: [0.70, 0.30, 1.18] },
          ],
          [[fx + sx * 0.09, -0.16, fz + half * 0.04]],
          0.024,
        );
      }
    }
  }

  // 6. Orbiting floating rock shards outside outer corners (x = ±7.8..8.8, z = ±4.5..5.0)
  const shardIndices = compact ? [0, 1] : [0, 1, 2];
  for (const sx of [-1, 1]) {
    for (const k of shardIndices) {
      const seed = 910 + sx * 43 + half * 61 + k * 29;
      const sxPos = sx * (7.86 + k * 0.38 + hashSeed(seed) * 0.14);
      const szPos = half * (4.54 + (k % 2) * 0.32 + hashSeed(seed + 1) * 0.12);
      const syPos = -0.46 + (k === 1 ? 0.12 : -0.06 * k);
      addColoredPart(
        shardParts,
        weatheredStone(seed, false),
        k % 2 === 0 ? scheme.rockMid : scheme.terraceMain,
        [sxPos, syPos, szPos],
        [0.24 - k * 0.035, 0.34 - k * 0.045, 0.22 - k * 0.03],
        [0.18 * half, hashSeed(seed + 3) * Math.PI, sx * 0.22],
        -0.95,
        0.8,
        -0.26,
      );
    }
  }

  return {
    cliffGeo: packBatch(cliffParts),
    terraceGeo: packBatch(terraceParts),
    goldTrimGeo: packBatch(goldParts),
    brazierFlameGeo: packBatch(flameParts),
    terraceFloraGeo: packBatch(floraParts),
    floraBlossomGeo: packBatch(blossomParts),
    shardsGeo: packBatch(shardParts),
    brazierPositions,
  };
}

export interface SkySanctuaryArchitecture3DProps {
  half: Half;
  dayFactorRef: MutableRefObject<number>;
  fxQuality: ArenaFxQuality;
  biome: ArenaBiome;
  compact?: boolean;
}

export function SkySanctuaryArchitecture3D({
  half,
  dayFactorRef,
  fxQuality,
  biome,
  compact = false,
}: SkySanctuaryArchitecture3DProps) {
  const highDetail = fxQuality === 'high';

  const arch = useMemo(
    () => buildSkyArchitecture(half, biome, highDetail, compact),
    [half, biome, highDetail, compact],
  );
  const haloTex = useMemo(createBrazierHaloTexture, []);

  const cliffMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const terraceMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const trimMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const flameMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const floraMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const blossomMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const shardsMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const shardsGroupRef = useRef<THREE.Group>(null);
  const haloMatRefs = useRef<Array<THREE.MeshBasicMaterial | null>>([]);

  const colors = useMemo(
    () => ({
      stoneDay: new THREE.Color('#fff7eb'),
      stoneNight: new THREE.Color('#6b7fb3'),
      trimDay: new THREE.Color('#fff2cc'),
      trimNight: new THREE.Color('#748ac2'),
      flameDay: new THREE.Color('#ffcc4d'),
      flameNight: new THREE.Color('#b469ff'),
      haloDay: new THREE.Color('#ffb732'),
      haloNight: new THREE.Color('#9f5cff'),
      floraDay: new THREE.Color('#ffffff'),
      floraNight: new THREE.Color('#5a6f9e'),
      blossomDay: new THREE.Color('#fff2b8'),
      blossomNight: new THREE.Color('#c084fc'),
    }),
    [],
  );

  useEffect(() => {
    return () => {
      arch.cliffGeo?.dispose();
      arch.terraceGeo?.dispose();
      arch.goldTrimGeo?.dispose();
      arch.brazierFlameGeo?.dispose();
      arch.terraceFloraGeo?.dispose();
      arch.floraBlossomGeo?.dispose();
      arch.shardsGeo?.dispose();
    };
  }, [arch]);

  useEffect(() => {
    return () => {
      haloTex.dispose();
    };
  }, [haloTex]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const df = dayFactorRef.current;
    const allowMotion = fxQuality !== 'low';

    if (cliffMatRef.current) cliffMatRef.current.color.lerpColors(colors.stoneNight, colors.stoneDay, df);
    if (terraceMatRef.current) terraceMatRef.current.color.lerpColors(colors.stoneNight, colors.stoneDay, df);
    if (trimMatRef.current) trimMatRef.current.color.lerpColors(colors.trimNight, colors.trimDay, df);
    if (shardsMatRef.current) shardsMatRef.current.color.lerpColors(colors.stoneNight, colors.stoneDay, df);
    if (floraMatRef.current) floraMatRef.current.color.lerpColors(colors.floraNight, colors.floraDay, df);

    if (flameMatRef.current) {
      flameMatRef.current.color.lerpColors(colors.flameNight, colors.flameDay, df);
    }

    if (blossomMatRef.current) {
      blossomMatRef.current.color.lerpColors(colors.blossomNight, colors.blossomDay, df);
      if (allowMotion) {
        const pulse = 0.88 + 0.12 * Math.sin(t * 2.1 + half);
        blossomMatRef.current.color.multiplyScalar(pulse);
      }
    }

    if (shardsGroupRef.current) {
      if (allowMotion) {
        shardsGroupRef.current.position.y = Math.sin(t * 0.92 + half * 1.35) * 0.075;
        shardsGroupRef.current.rotation.y = Math.sin(t * 0.42 + half * 0.9) * 0.022;
      } else {
        shardsGroupRef.current.position.y = 0;
        shardsGroupRef.current.rotation.y = 0;
      }
    }

    haloMatRefs.current.forEach((mat, idx) => {
      if (!mat) return;
      const flicker = allowMotion ? 0.84 + 0.16 * Math.sin(t * 4.2 + idx * 1.7 + half) : 1;
      mat.color.lerpColors(colors.haloNight, colors.haloDay, df);
      mat.opacity = (0.45 + (1 - df) * 0.22) * flicker;
    });
  });

  return (
    <group name={`sky-sanctuary-architecture-${half}-${biome.toLowerCase()}`}>
      {arch.cliffGeo && (
        <mesh geometry={arch.cliffGeo} receiveShadow={highDetail}>
          <meshStandardMaterial ref={cliffMatRef} vertexColors roughness={0.94} metalness={0.04} />
        </mesh>
      )}

      {arch.terraceGeo && (
        <mesh geometry={arch.terraceGeo} receiveShadow={highDetail} castShadow={highDetail}>
          <meshStandardMaterial ref={terraceMatRef} vertexColors roughness={0.84} metalness={0.08} />
        </mesh>
      )}

      {arch.goldTrimGeo && (
        <mesh geometry={arch.goldTrimGeo}>
          <meshStandardMaterial ref={trimMatRef} vertexColors roughness={0.36} metalness={0.68} />
        </mesh>
      )}

      {arch.terraceFloraGeo && (
        <mesh geometry={arch.terraceFloraGeo} receiveShadow={highDetail}>
          <meshStandardMaterial ref={floraMatRef} vertexColors roughness={0.86} metalness={0.04} />
        </mesh>
      )}

      {arch.floraBlossomGeo && (
        <mesh geometry={arch.floraBlossomGeo}>
          <meshBasicMaterial ref={blossomMatRef} vertexColors toneMapped={false} />
        </mesh>
      )}

      {arch.shardsGeo && (
        <group ref={shardsGroupRef}>
          <mesh geometry={arch.shardsGeo} receiveShadow={highDetail}>
            <meshStandardMaterial ref={shardsMatRef} vertexColors roughness={0.92} metalness={0.05} />
          </mesh>
        </group>
      )}

      {arch.brazierFlameGeo && (
        <mesh geometry={arch.brazierFlameGeo}>
          <meshBasicMaterial ref={flameMatRef} vertexColors toneMapped={false} />
        </mesh>
      )}

      {arch.brazierPositions.map((pos, idx) => (
        <mesh key={`brazier-halo-${idx}`} position={[pos[0], pos[1] + 0.06, pos[2]]} rotation={flat}>
          <planeGeometry args={[1.1, 1.1]} />
          <meshBasicMaterial
            ref={(el) => {
              haloMatRefs.current[idx] = el;
            }}
            map={haloTex}
            color="#ffb732"
            transparent
            opacity={0.48}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
      ))}
    </group>
  );
}
