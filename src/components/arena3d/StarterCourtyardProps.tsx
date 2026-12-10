import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { weatheredStone } from './arenaLandmarkGeometry';

type Half = -1 | 1;
const rock = (n: number) => {
  const v = Math.sin(n * 93.31 + 8.42) * 42937.25;
  return v - Math.floor(v);
};
const flat: [number, number, number] = [-Math.PI / 2, 0, 0];

const TEMPLE_STONES = ['#5c5045', '#4c4239', '#3c342e', '#67594c'] as const;

function buildCourtyard(half: Half) {
  const stone: T.BufferGeometry[] = [], bronze: T.BufferGeometry[] = [], amber: T.BufferGeometry[] = [];
  const lanterns: [number, number][] = [];

  const put = (list: T.BufferGeometry[], mesh: T.BufferGeometry, x: number, y: number, z: number, turn = 0, color?: string) => {
    const g = mesh.index ? mesh.toNonIndexed() : mesh;
    if (g !== mesh) mesh.dispose();
    g.deleteAttribute('uv');
    g.rotateY(turn).translate(x, y, z);
    g.computeVertexNormals();
    if (color) {
      const tint = new T.Color(color);
      const pos = g.getAttribute('position');
      const cs = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        const py = pos.getY(i);
        const ao = 0.72 + 0.28 * T.MathUtils.smoothstep(py, -0.14, 0.22);
        const p = 0.86 + 0.14 * rock(2 * pos.getX(i) + 11 * py + 5 * pos.getZ(i));
        cs.set([tint.r * p * ao, tint.g * p * ao, tint.b * p * ao], i * 3);
      }
      g.setAttribute('color', new T.BufferAttribute(cs, 3));
    }
    list.push(g);
  };

  const block = (w: number, h: number, d: number) =>
    new RoundedBoxGeometry(w, h, d, 1, Math.min(w, h, d) * 0.22);

  const pickStone = (seed: number) => TEMPLE_STONES[Math.floor(rock(seed) * TEMPLE_STONES.length)];

  const flagstone = (x: number, z: number, w: number, h: number, d: number, seed: number, color: string = pickStone(seed)) => {
    const g = weatheredStone(seed, false);
    g.scale(w, h, d);
    put(stone, g, x, -0.115 + h * 0.45, z, rock(seed) * 0.55 - 0.275, color);
  };

  // Top & bottom low chiseled apron step-stones grounding the raised tabletop into the courtyard floor
  for (let i = 0; i < 14; i += 1) {
    const t = i / 13;
    const fx = -5.7 + t * 11.4 + (rock(i * 13 + half) - 0.5) * 0.18;
    const fz = half * (4.16 + rock(i * 7 + 50 * half) * 0.46);
    const seed = 400 + half * 43 + i * 7;
    flagstone(fx, fz, 0.24 + rock(seed) * 0.20, 0.042 + rock(seed + 1) * 0.038, 0.18 + rock(seed + 2) * 0.12, seed);
    if (i % 3 === 0) {
      flagstone(
        fx + (rock(seed + 9) - 0.5) * 0.3,
        fz + half * 0.26,
        0.12 + rock(seed + 4) * 0.10,
        0.036 + rock(seed + 5) * 0.028,
        0.11 + rock(seed + 6) * 0.08,
        seed + 17,
        '#38402b',
      );
    }
  }

  for (const side of [-1, 1]) {
    const n = 71 + 32 * side + 113 * half;
    const x = side * 6.02;
    const z = half * (side === half ? (half > 0 ? 2.92 : 2.18) : 1.62);
    lanterns.push([x, z]);

    // Continuous outer temple stone outcrops & mossy boulders flanking left/right sides (leaving SunMoonDial clear)
    for (let i = 0; i < 11; i += 1) {
      const seed = n + i * 11;
      const bz = half * (0.45 + (i / 10) * 3.85);
      const isRightDialClearZone = side > 0 && Math.abs(bz) < 1.35;
      const bx = side * (5.84 + rock(seed + 3) * (isRightDialClearZone ? 0.35 : 0.96));
      const height = isRightDialClearZone
        ? 0.045 + rock(seed + 5) * 0.04
        : 0.09 + rock(seed + 5) * 0.22;
      const w = 0.18 + rock(seed + 7) * 0.24;
      const d = 0.16 + rock(seed + 9) * 0.24;
      const color = i % 4 === 0 ? '#38402b' : pickStone(seed);
      flagstone(bx, bz, w, height, d, seed, color);
    }

    // Corner cluster boulders behind the foliage for stepped 3D framing
    const cornerZ = half * 3.82;
    for (let j = 0; j < 6; j += 1) {
      const seed = n + 200 + j * 13;
      const cx = side * (5.45 + j * 0.28 + (rock(seed) - 0.5) * 0.18);
      const cz = cornerZ + half * (0.12 + rock(seed + 4) * 0.42);
      const ch = 0.11 + rock(seed + 6) * 0.18;
      flagstone(cx, cz, 0.20 + rock(seed + 2) * 0.18, ch, 0.18 + rock(seed + 8) * 0.16, seed, j === 2 ? '#38402b' : pickStone(seed));
    }

    // Slim dark-stone plinth + antique bronze lantern nestled beside the perimeter rocks
    const b = (w: number, h: number, d: number, y: number, color: string) =>
      put(stone, block(w, h, d), x, y, z, side * 0.14, color);
    b(0.42, 0.09, 0.38, -0.072, '#4c4239');
    b(0.32, 0.08, 0.29, 0.006, '#3c342e');
    put(stone, new T.CylinderGeometry(0.105, 0.148, 0.32, 6), x, 0.194, z, side * 0.14, '#5c5045');
    b(0.28, 0.065, 0.25, 0.38, '#67594c');
    put(bronze, new T.CylinderGeometry(0.122, 0.136, 0.032, 6), x, 0.428, z, side * 0.14);
    for (let j = 0; j < 6; j += 1) {
      const a = (j * Math.PI) / 3 + side * 0.14;
      put(bronze, block(0.016, 0.175, 0.017), x + Math.cos(a) * 0.102, 0.522, z + Math.sin(a) * 0.102, a);
    }
    put(amber, new T.OctahedronGeometry(0.078).scale(0.7, 1.15, 0.7), x, 0.52, z, side * 0.14);
    put(bronze, new T.CylinderGeometry(0.022, 0.138, 0.082, 6), x, 0.64, z, side * 0.14);
    put(bronze, new T.SphereGeometry(0.024, 8, 5), x, 0.692, z);
  }

  const batch = (parts: T.BufferGeometry[]) => {
    const out = mergeGeometries(parts)!;
    parts.forEach((g) => g.dispose());
    return out;
  };
  return { stone: batch(stone), bronze: batch(bronze), amber: batch(amber), lanterns };
}

function haloTexture() {
  const cvs = document.createElement('canvas');
  cvs.width = cvs.height = 64;
  const ctx = cvs.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 1, 32, 32, 31);
    grad.addColorStop(0, 'rgba(255,184,101,0.9)');
    grad.addColorStop(0.38, 'rgba(249,151,66,0.44)');
    grad.addColorStop(1, 'rgba(238,110,45,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new T.CanvasTexture(cvs);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

export function StarterCourtyardProps({
  half,
  dayFactorRef,
}: {
  half: Half;
  dayFactorRef?: MutableRefObject<number>;
}) {
  const props = useMemo(() => buildCourtyard(half), [half]);
  const halo = useMemo(haloTexture, []);
  const stoneMatRef = useRef<T.MeshStandardMaterial>(null);
  const spriteMatRefs = useRef<Array<T.SpriteMaterial | null>>([]);
  const groundHaloRefs = useRef<Array<T.MeshBasicMaterial | null>>([]);

  const tints = useMemo(
    () => ({
      day: new T.Color('#e8ddd0'),
      night: new T.Color('#6b80b3'),
    }),
    [],
  );

  useEffect(() => () => { props.stone.dispose(); props.bronze.dispose(); props.amber.dispose(); }, [props]);
  useEffect(() => () => halo.dispose(), [halo]);

  useFrame(() => {
    const df = dayFactorRef?.current ?? 1;
    if (stoneMatRef.current) {
      stoneMatRef.current.color.lerpColors(tints.night, tints.day, df);
    }
    const nightBoost = 1 - df;
    const groundOpacity = 0.42 + 0.28 * nightBoost;
    const spriteOpacity = 0.48 + 0.24 * nightBoost;
    spriteMatRefs.current.forEach((mat) => {
      if (mat) mat.opacity = spriteOpacity;
    });
    groundHaloRefs.current.forEach((mat) => {
      if (mat) mat.opacity = groundOpacity;
    });
  });

  return (
    <group name={`starter-courtyard-props-${half}`}>
      <mesh geometry={props.stone} receiveShadow>
        <meshStandardMaterial ref={stoneMatRef} vertexColors roughness={0.92} />
      </mesh>
      <mesh geometry={props.bronze}>
        <meshStandardMaterial color="#967a4e" metalness={0.52} roughness={0.52} />
      </mesh>
      <mesh geometry={props.amber}>
        <meshBasicMaterial color="#ffd6a0" toneMapped={false} />
      </mesh>
      {props.lanterns.map(([x, z], idx) => (
        <group key={x}>
          <sprite position={[x, 0.52, z]} scale={[0.46, 0.46, 1]}>
            <spriteMaterial
              ref={(el) => {
                spriteMatRefs.current[idx] = el;
              }}
              map={halo}
              transparent
              depthWrite={false}
              opacity={0.54}
              blending={T.AdditiveBlending}
            />
          </sprite>
          <mesh position={[x, -0.072, z]} rotation={flat}>
            <planeGeometry args={[1.24, 1.14]} />
            <meshBasicMaterial
              ref={(el) => {
                groundHaloRefs.current[idx] = el;
              }}
              map={halo}
              transparent
              depthWrite={false}
              opacity={0.48}
              blending={T.AdditiveBlending}
              polygonOffset
              polygonOffsetFactor={-1}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}
