import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { weatheredStone } from './arenaLandmarkGeometry';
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
}

const TERRACE_SCHEMES: Record<Exclude<ArenaBiome, 'OCEAN' | 'VOLCANO'>, TerraceStoneScheme> = {
  STONE: {
    rockDark: '#47424a',
    rockMid: '#686063',
    terraceMain: '#9c9282',
    terraceLight: '#cbc0ad',
    goldTrim: '#e0b768',
  },
  FOREST: {
    rockDark: '#354534',
    rockMid: '#4c6148',
    terraceMain: '#6e7e61',
    terraceLight: '#97a885',
    goldTrim: '#98c468',
  },
  CITADEL: {
    rockDark: '#594836',
    rockMid: '#7d654b',
    terraceMain: '#b59469',
    terraceLight: '#dec295',
    goldTrim: '#f5bf56',
  },
  SANCTUARY: {
    rockDark: '#524e66',
    rockMid: '#75708f',
    terraceMain: '#aba5c2',
    terraceLight: '#dcd6eb',
    goldTrim: '#eed082',
  },
  NECROPOLIS: {
    rockDark: '#2f273d',
    rockMid: '#463a59',
    terraceMain: '#615475',
    terraceLight: '#87789e',
    goldTrim: '#9d76cf',
  },
  CHRONOS: {
    rockDark: '#303b4d',
    rockMid: '#495973',
    terraceMain: '#687b96',
    terraceLight: '#97abc4',
    goldTrim: '#d9b166',
  },
};

interface BuiltArchitecture {
  cliffGeo: THREE.BufferGeometry | null;
  terraceGeo: THREE.BufferGeometry | null;
  goldTrimGeo: THREE.BufferGeometry | null;
  brazierFlameGeo: THREE.BufferGeometry | null;
  brazierPositions: ReadonlyArray<XYZ>;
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

  // 2. Clean continuous stepped island stone skirt directly under tabletop outer bevel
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
  addColoredPart(
    goldParts,
    new RoundedBoxGeometry(12.16, 0.022, 0.036, 1, 0.008),
    scheme.goldTrim,
    [0, -0.105, half * 4.35],
    [1, 1, 1],
    [0, 0, 0],
    -0.2,
    0.4,
  );

  // Side stepped terrace skirts (keep right-side SunMoonDial pocket x>5.75, |z|<1.65 completely clear)
  for (const sx of [-1, 1]) {
    if (sx < 0) {
      addColoredPart(
        terraceParts,
        new RoundedBoxGeometry(0.64, 0.14, 4.15, 1, 0.028),
        scheme.terraceMain,
        [sx * 6.08, -0.18, half * 2.15],
        [1, 1, 1],
        [0, 0, 0],
        -0.35,
        0.5,
      );
    } else {
      addColoredPart(
        terraceParts,
        new RoundedBoxGeometry(0.64, 0.14, 2.45, 1, 0.028),
        scheme.terraceMain,
        [sx * 6.08, -0.18, half * 2.98],
        [1, 1, 1],
        [0, 0, 0],
        -0.35,
        0.5,
      );
    }

    // 3. Solid grounded corner pedestals for the 2.5D corner shrines (when !compact) & flanking low pillars
    if (!compact) {
      const pedX = sx * 6.46;
      const pedZ = half * 3.55;
      addColoredPart(
        terraceParts,
        new THREE.CylinderGeometry(0.74, 0.84, 0.18, 8),
        scheme.rockMid,
        [pedX, -0.20, pedZ],
        [1, 1, 1],
        [0, Math.PI / 8, 0],
        -0.35,
        0.6,
      );
      addColoredPart(
        terraceParts,
        new THREE.CylinderGeometry(0.64, 0.72, 0.14, 8),
        scheme.terraceLight,
        [pedX, -0.05, pedZ],
        [1, 1, 1],
        [0, Math.PI / 8, 0],
        -0.25,
        0.6,
      );
      addColoredPart(
        goldParts,
        new THREE.TorusGeometry(0.66, 0.022, 6, 24),
        scheme.goldTrim,
        [pedX, 0.02, pedZ],
        [1, 1, 1],
        [-Math.PI / 2, 0, 0],
        -0.2,
        0.5,
      );

      // 4. Clean corner sanctuary braziers seated on outer front/back plinth corners
      const brX = sx * 6.02;
      const brZ = half * 4.02;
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
        [-Math.PI / 2, 0, 0],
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

  return {
    cliffGeo: packBatch(cliffParts),
    terraceGeo: packBatch(terraceParts),
    goldTrimGeo: packBatch(goldParts),
    brazierFlameGeo: packBatch(flameParts),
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
    }),
    [],
  );

  useEffect(() => {
    return () => {
      arch.cliffGeo?.dispose();
      arch.terraceGeo?.dispose();
      arch.goldTrimGeo?.dispose();
      arch.brazierFlameGeo?.dispose();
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

    if (flameMatRef.current) {
      flameMatRef.current.color.lerpColors(colors.flameNight, colors.flameDay, df);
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
