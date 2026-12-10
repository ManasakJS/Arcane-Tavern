import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { ArenaBiome, ArenaFxQuality } from './FieldBiomeTerrain3D';
import { weatheredStone } from './arenaLandmarkGeometry';
import { StarterTreeSprites, type FoliageBiomeVariant } from './StarterTreeSprites';
import { ArenaVolcanicMargin3D } from './ArenaVolcanicMargin3D';
import { SkySanctuaryArchitecture3D } from './SkySanctuaryArchitecture3D';
import { SkySanctuary25DProps } from './SkySanctuary25DProps';

type Half = -1 | 1;
type XYZ = [number, number, number];
const flat: XYZ = [-Math.PI / 2, 0, 0];

function deterministic(seed: number): number {
  const x = Math.sin(seed * 93.31 + 17.42) * 42937.25;
  return x - Math.floor(x);
}

function addPart(
  list: THREE.BufferGeometry[],
  raw: THREE.BufferGeometry,
  colorHex: string,
  pos: XYZ,
  scale: XYZ = [1, 1, 1],
  rot: XYZ = [0, 0, 0],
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
  g.computeVertexNormals();

  const p = g.getAttribute('position');
  const cs = new Float32Array(p.count * 3);
  const tint = new THREE.Color(colorHex);
  for (let i = 0; i < p.count; i += 1) {
    const shade =
      0.82 +
      0.18 * deterministic(p.getX(i) * 3.3 + p.getY(i) * 5.1 + p.getZ(i) * 2.7);
    cs.set([tint.r * shade, tint.g * shade, tint.b * shade], i * 3);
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

function createSoftHaloTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
    g.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
    g.addColorStop(0.45, 'rgba(255, 255, 255, 0.34)');
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface BiomePropData {
  solid: THREE.BufferGeometry | null;
  emissive: THREE.BufferGeometry | null;
  halos: ReadonlyArray<{ x: number; y: number; z: number; size: number; color: string }>;
  gears: ReadonlyArray<{ x: number; y: number; z: number; scale: number; speed: number }>;
}

function buildBiomeProps(biome: Exclude<ArenaBiome, 'STONE'>, half: Half): BiomePropData {
  const solid: THREE.BufferGeometry[] = [];
  const emissive: THREE.BufferGeometry[] = [];
  const halos: Array<{ x: number; y: number; z: number; size: number; color: string }> = [];
  const gears: Array<{ x: number; y: number; z: number; scale: number; speed: number }> = [];

  if (biome === 'VOLCANO') {
    const outcrops: Array<{ x: number; z: number; s: number; seed: number }> = [
      { x: -6.35, z: 3.45 * half, s: 1.05, seed: 51 + half * 11 },
      { x: 6.32, z: 3.45 * half, s: 1.0, seed: 67 + half * 13 },
      { x: -6.58, z: 1.65 * half, s: 0.85, seed: 83 + half * 17 },
      { x: 6.50, z: 2.15 * half, s: 0.80, seed: 97 + half * 19 },
    ];
    for (const oc of outcrops) {
      const s = oc.s;
      addPart(
        solid,
        weatheredStone(oc.seed, false),
        '#2b1e23',
        [oc.x, -0.02, oc.z],
        [0.52 * s, 0.34 * s, 0.46 * s],
        [0.08, deterministic(oc.seed) * Math.PI, -0.06],
      );
      addPart(
        solid,
        weatheredStone(oc.seed + 7, false),
        '#463339',
        [oc.x + (oc.x < 0 ? -0.22 : 0.22) * s, 0.08, oc.z + 0.14 * half * s],
        [0.30 * s, 0.42 * s, 0.28 * s],
        [-0.14, deterministic(oc.seed + 3) * Math.PI, 0.1],
      );
      addPart(
        emissive,
        new RoundedBoxGeometry(0.46 * s, 0.032, 0.075 * s, 1, 0.008),
        '#ff6d24',
        [oc.x, -0.04, oc.z],
        [1, 1, 1],
        [0, deterministic(oc.seed + 9) * Math.PI, 0],
      );
      addPart(
        emissive,
        new THREE.OctahedronGeometry(0.065 * s),
        '#ffb333',
        [oc.x, 0.14 * s, oc.z],
        [0.7, 1.35, 0.7],
        [0.2, oc.seed, 0.1],
      );
      halos.push({ x: oc.x, y: -0.02, z: oc.z, size: 1.45 * s, color: '#ff5722' });
    }
  } else if (biome === 'FOREST') {
    const spots: Array<{ x: number; z: number; s: number; seed: number }> = [
      { x: -6.12, z: 3.48 * half, s: 1.0, seed: 111 + half * 7 },
      { x: 6.14, z: 3.48 * half, s: 0.96, seed: 131 + half * 9 },
      { x: -6.48, z: 1.45 * half, s: 0.85, seed: 151 + half * 13 },
    ];
    for (const sp of spots) {
      addPart(
        solid,
        weatheredStone(sp.seed, true),
        '#2e4028',
        [sp.x, -0.07, sp.z],
        [0.48 * sp.s, 0.18 * sp.s, 0.40 * sp.s],
        [0, deterministic(sp.seed) * Math.PI, 0],
      );
      for (let m = 0; m < 3; m += 1) {
        const mx = sp.x + (m - 1) * 0.22 * sp.s;
        const mz = sp.z + (m % 2 === 0 ? 0.16 : -0.14) * sp.s;
        const mh = (0.14 + m * 0.03) * sp.s;
        addPart(solid, new THREE.CylinderGeometry(0.02, 0.028, mh, 6), '#d6c3a5', [mx, mh * 0.5 - 0.06, mz]);
        addPart(
          emissive,
          new THREE.SphereGeometry(0.072 * sp.s, 8, 5),
          m % 2 === 0 ? '#a3e635' : '#34d399',
          [mx, mh - 0.04, mz],
          [1, 0.48, 1],
        );
      }
      halos.push({ x: sp.x, y: 0.05, z: sp.z, size: 1.25 * sp.s, color: '#34d399' });
    }
  } else if (biome === 'CITADEL') {
    const towers: Array<{ x: number; z: number; s: number }> = [
      { x: -6.08, z: 3.35 * half, s: 1.0 },
      { x: 6.08, z: 3.35 * half, s: 0.95 },
    ];
    for (const tw of towers) {
      addPart(solid, new RoundedBoxGeometry(0.56, 0.14, 0.52, 1, 0.03), '#8a6b42', [tw.x, -0.05, tw.z]);
      addPart(solid, new THREE.CylinderGeometry(0.16, 0.22, 0.44, 6), '#b89458', [tw.x, 0.20, tw.z]);
      addPart(solid, new THREE.CylinderGeometry(0.22, 0.17, 0.10, 6), '#d9a84e', [tw.x, 0.45, tw.z]);
      addPart(emissive, new THREE.OctahedronGeometry(0.11), '#ffbe4d', [tw.x, 0.58, tw.z], [0.75, 1.35, 0.75]);
      halos.push({ x: tw.x, y: 0.58, z: tw.z, size: 1.15, color: '#fbbf24' });
    }
  } else if (biome === 'SANCTUARY') {
    const shrines: Array<{ x: number; z: number }> = [
      { x: -6.08, z: 3.32 * half },
      { x: 6.08, z: 3.32 * half },
    ];
    for (const sh of shrines) {
      addPart(solid, new THREE.CylinderGeometry(0.32, 0.38, 0.12, 8), '#c8c2d6', [sh.x, -0.05, sh.z]);
      addPart(solid, new THREE.CylinderGeometry(0.11, 0.14, 0.42, 8), '#ebe6f5', [sh.x, 0.21, sh.z]);
      addPart(emissive, new THREE.TorusGeometry(0.24, 0.022, 6, 24), '#fde68a', [sh.x, 0.62, sh.z], [1, 1, 1], [0.18, 0.3, 0]);
      addPart(emissive, new THREE.OctahedronGeometry(0.095), '#fef9c3', [sh.x, 0.62, sh.z], [0.72, 1.45, 0.72]);
      halos.push({ x: sh.x, y: 0.60, z: sh.z, size: 1.22, color: '#fde68a' });
    }
  } else if (biome === 'NECROPOLIS') {
    const crypts: Array<{ x: number; z: number; seed: number }> = [
      { x: -6.12, z: 3.38 * half, seed: 211 + half },
      { x: 6.12, z: 3.38 * half, seed: 241 + half },
      { x: -6.48, z: 1.65 * half, seed: 271 + half },
    ];
    for (const cr of crypts) {
      addPart(solid, new RoundedBoxGeometry(0.50, 0.12, 0.44, 1, 0.02), '#2d243b', [cr.x, -0.06, cr.z]);
      addPart(
        solid,
        new RoundedBoxGeometry(0.24, 0.44, 0.13, 1, 0.025),
        '#473b5e',
        [cr.x, 0.20, cr.z],
        [1, 1, 1],
        [0.06, (cr.x < 0 ? 1 : -1) * 0.22, (cr.x < 0 ? 1 : -1) * 0.12],
      );
      addPart(
        emissive,
        new THREE.OctahedronGeometry(0.08),
        cr.seed % 2 === 0 ? '#c084fc' : '#34d399',
        [cr.x + (cr.x < 0 ? 0.16 : -0.16), 0.18, cr.z + 0.14],
        [0.7, 1.4, 0.7],
      );
      halos.push({
        x: cr.x,
        y: 0.18,
        z: cr.z,
        size: 1.25,
        color: cr.seed % 2 === 0 ? '#a855f7' : '#34d399',
      });
    }
  } else if (biome === 'CHRONOS') {
    const astrolabes: Array<{ x: number; z: number; s: number; speed: number }> = [
      { x: -6.18, z: 3.35 * half, s: 1.0, speed: 0.35 },
      { x: 6.18, z: 3.35 * half, s: 0.96, speed: -0.35 },
      { x: -6.54, z: 1.48 * half, s: 0.84, speed: 0.48 },
    ];
    for (const ast of astrolabes) {
      addPart(solid, new THREE.CylinderGeometry(0.38 * ast.s, 0.46 * ast.s, 0.14, 10), '#2d3b52', [ast.x, -0.05, ast.z]);
      addPart(solid, new THREE.CylinderGeometry(0.14 * ast.s, 0.20 * ast.s, 0.26, 8), '#465c7a', [ast.x, 0.13, ast.z]);
      addPart(emissive, new THREE.OctahedronGeometry(0.095 * ast.s), '#67e8f9', [ast.x, 0.38, ast.z], [0.75, 1.45, 0.75]);
      halos.push({ x: ast.x, y: 0.34, z: ast.z, size: 1.25 * ast.s, color: '#38bdf8' });
      gears.push({ x: ast.x, y: 0.24, z: ast.z, scale: ast.s, speed: ast.speed });
    }
  }

  return {
    solid: packBatch(solid),
    emissive: packBatch(emissive),
    halos,
    gears,
  };
}

function buildGearRingGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  addPart(parts, new THREE.TorusGeometry(0.32, 0.032, 6, 24), '#c9a65e', [0, 0, 0], [1, 1, 1], [-Math.PI / 2, 0, 0]);
  for (let i = 0; i < 8; i += 1) {
    const a = (i * Math.PI) / 4;
    addPart(
      parts,
      new RoundedBoxGeometry(0.08, 0.045, 0.10, 1, 0.01),
      '#dfb971',
      [Math.cos(a) * 0.34, 0, Math.sin(a) * 0.34],
      [1, 1, 1],
      [0, -a, 0],
    );
  }
  return packBatch(parts)!;
}

export interface BiomeEnvironmentPropsInput {
  biome: Exclude<ArenaBiome, 'STONE'>;
  half: Half;
  dayFactorRef: MutableRefObject<number>;
  fxQuality: ArenaFxQuality;
}

export function BiomeEnvironmentProps({
  biome,
  half,
  dayFactorRef,
  fxQuality,
}: BiomeEnvironmentPropsInput) {
  const propData = useMemo(() => buildBiomeProps(biome, half), [biome, half]);
  const gearGeo = useMemo(() => (biome === 'CHRONOS' ? buildGearRingGeometry() : null), [biome]);
  const haloTex = useMemo(createSoftHaloTexture, []);

  const solidMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const gearGroupRefs = useRef<Array<THREE.Group | null>>([]);
  const haloMatRefs = useRef<Array<THREE.MeshBasicMaterial | null>>([]);

  const tints = useMemo(
    () => ({
      day: new THREE.Color('#efe6da'),
      night: new THREE.Color('#6f85b8'),
    }),
    [],
  );

  useEffect(() => {
    return () => {
      propData.solid?.dispose();
      propData.emissive?.dispose();
    };
  }, [propData]);

  useEffect(() => {
    return () => {
      gearGeo?.dispose();
    };
  }, [gearGeo]);

  useEffect(() => {
    return () => {
      haloTex.dispose();
    };
  }, [haloTex]);

  useFrame(({ clock }, delta) => {
    const t = clock.getElapsedTime();
    const df = dayFactorRef.current;
    const allowMotion = fxQuality !== 'low';

    if (solidMatRef.current) {
      solidMatRef.current.color.lerpColors(tints.night, tints.day, df);
    }

    if (allowMotion && propData.gears.length > 0) {
      propData.gears.forEach((gear, idx) => {
        const g = gearGroupRefs.current[idx];
        if (g) g.rotation.y += delta * gear.speed;
      });
    }

    haloMatRefs.current.forEach((mat, idx) => {
      if (!mat) return;
      const pulse = allowMotion ? 0.85 + 0.15 * Math.sin(t * 2.4 + idx * 1.1) : 1;
      mat.opacity = (0.36 + (1 - df) * 0.24) * pulse;
    });
  });

  const foliageVariant: FoliageBiomeVariant | null =
    biome === 'OCEAN'
      ? 'STONE'
      : biome === 'VOLCANO' ||
          biome === 'FOREST' ||
          biome === 'CITADEL' ||
          biome === 'SANCTUARY' ||
          biome === 'NECROPOLIS'
        ? biome
        : null;

  const isSkyBiome = biome !== 'OCEAN' && biome !== 'VOLCANO';

  return (
    <group name={`arena-biome-environment-${biome.toLowerCase()}-${half}`}>
      {isSkyBiome && (
        <>
          <SkySanctuaryArchitecture3D
            half={half}
            dayFactorRef={dayFactorRef}
            fxQuality={fxQuality}
            biome={biome}
            compact
          />
          <SkySanctuary25DProps
            half={half}
            dayFactorRef={dayFactorRef}
            fxQuality={fxQuality}
            biome={biome}
            skyOnly
          />
        </>
      )}

      {foliageVariant && (
        <StarterTreeSprites
          half={half}
          dayFactorRef={dayFactorRef}
          fxQuality={fxQuality}
          variant={foliageVariant}
        />
      )}

      {biome === 'VOLCANO' && <ArenaVolcanicMargin3D side={half} high={fxQuality === 'high'} />}

      {propData.solid && (
        <mesh geometry={propData.solid} receiveShadow={fxQuality === 'high'} castShadow={fxQuality === 'high'}>
          <meshStandardMaterial
            ref={solidMatRef}
            vertexColors
            roughness={biome === 'SANCTUARY' || biome === 'CHRONOS' ? 0.65 : 0.88}
            metalness={biome === 'CHRONOS' || biome === 'CITADEL' ? 0.25 : 0.08}
          />
        </mesh>
      )}

      {propData.emissive && (
        <mesh geometry={propData.emissive}>
          <meshBasicMaterial vertexColors toneMapped={false} />
        </mesh>
      )}

      {gearGeo &&
        propData.gears.map((gear, idx) => (
          <group
            key={`gear-${idx}`}
            ref={(el) => {
              gearGroupRefs.current[idx] = el;
            }}
            position={[gear.x, gear.y, gear.z]}
            scale={gear.scale}
          >
            <mesh geometry={gearGeo}>
              <meshStandardMaterial vertexColors roughness={0.38} metalness={0.62} />
            </mesh>
          </group>
        ))}

      {propData.halos.map((h, idx) => (
        <mesh key={`halo-${idx}`} position={[h.x, h.y, h.z]} rotation={flat}>
          <planeGeometry args={[h.size, h.size]} />
          <meshBasicMaterial
            ref={(el) => {
              haloMatRefs.current[idx] = el;
            }}
            map={haloTex}
            color={h.color}
            transparent
            opacity={0.44}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            polygonOffset
            polygonOffsetFactor={-1}
          />
        </mesh>
      ))}
    </group>
  );
}
