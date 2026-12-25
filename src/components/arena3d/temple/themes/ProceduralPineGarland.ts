import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ARENA_SURFACE_Y } from '../../arenaSlotCoords';
import { mulberry32, type TempleResourceTracker } from '../types';

export interface ProceduralPineGarlandsOptions {
  highFx?: boolean;
  compactGpu?: boolean;
  initialDayFactor?: number;
  tracker?: TempleResourceTracker;
}

export interface ProceduralPineGarlandsRig {
  group: THREE.Group;
  update: (elapsedTime: number, dayFactor: number) => void;
}

interface ColumnGarlandSpec {
  name: string;
  x: number;
  z: number;
  baseY: number;
  height: number;
  radius: number;
  turns: number;
  dirSign: 1 | -1;
}

interface ArchwayGarlandSpec {
  name: string;
  /** World X of the inward-facing stone surface of the side archway. */
  faceX: number;
  /** Center Z of the side archway. */
  centerZ: number;
  /** World Y of the arch spring line. */
  springY: number;
  /** Arch garland centerline radius along the stone voussoirs. */
  archRadius: number;
  /** Outward offset sign (+1 faces +X for left arch, -1 faces -X for right arch). */
  inwardSign: 1 | -1;
}

/**
 * Exact pillar & archway garland anchors matching ClassicalRuins.ts & TempleArchway.ts.
 * Strictly NO overhead center beam and NO red bows so the central aurora vista & opponent HUD stay 100% open.
 */
export const WINTER_COLUMN_GARLAND_SPECS: readonly ColumnGarlandSpec[] = [
  {
    name: 'garland_col_rear_left_outer',
    x: -6.18,
    z: -3.72,
    baseY: ARENA_SURFACE_Y - 0.06,
    height: 3.62,
    radius: 0.34,
    turns: 2.75,
    dirSign: 1,
  },
  {
    name: 'garland_col_rear_left_inner',
    x: -4.92,
    z: -4.08,
    baseY: ARENA_SURFACE_Y - 0.06,
    height: 3.52,
    radius: 0.32,
    turns: 2.65,
    dirSign: -1,
  },
  {
    name: 'garland_col_rear_right_outer',
    x: 6.18,
    z: -3.72,
    baseY: ARENA_SURFACE_Y - 0.06,
    height: 3.45,
    radius: 0.34,
    turns: 2.7,
    dirSign: -1,
  },
  {
    name: 'garland_col_rear_right_inner',
    x: 4.92,
    z: -4.08,
    baseY: ARENA_SURFACE_Y - 0.06,
    height: 3.35,
    radius: 0.32,
    turns: 2.55,
    dirSign: 1,
  },
];

export const WINTER_ARCHWAY_GARLAND_SPECS: readonly ArchwayGarlandSpec[] = [
  {
    name: 'garland_arch_left',
    faceX: -6.62,
    centerZ: -0.25,
    springY: ARENA_SURFACE_Y - 0.06 + 2.04,
    archRadius: 1.03,
    inwardSign: 1,
  },
  {
    name: 'garland_arch_right',
    faceX: 6.62,
    centerZ: -0.25,
    springY: ARENA_SURFACE_Y - 0.06 + 2.04,
    archRadius: 1.03,
    inwardSign: -1,
  },
];

const GARLAND_PINE_DARK = new THREE.Color('#163d26');
const GARLAND_PINE_MID = new THREE.Color('#1d4c30');
const GARLAND_PINE_LIGHT = new THREE.Color('#235737');

function createNeedleTuftGeometry(color: THREE.Color): THREE.BufferGeometry {
  // Compact 5-sided diamond-cone sprig giving lush, bristled pine-garland texture
  const geo = new THREE.ConeGeometry(0.052, 0.145, 5);
  geo.rotateX(Math.PI * 0.5);
  const nonIdx = geo.toNonIndexed();
  geo.dispose();
  if (nonIdx.attributes.uv) nonIdx.deleteAttribute('uv');
  const count = nonIdx.attributes.position.count;
  const cols = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    cols[i * 3] = color.r;
    cols[i * 3 + 1] = color.g;
    cols[i * 3 + 2] = color.b;
  }
  nonIdx.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  nonIdx.computeVertexNormals();
  return nonIdx;
}

function createColumnSpiralCurve(spec: ColumnGarlandSpec): THREE.CatmullRomCurve3 {
  const pts: THREE.Vector3[] = [];
  const steps = 32;
  const yStart = spec.baseY + 0.62;
  const yEnd = spec.baseY + spec.height - 0.38;
  const wrapR = spec.radius + 0.048;

  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const ang = spec.dirSign * t * Math.PI * 2 * spec.turns + 0.4;
    const y = THREE.MathUtils.lerp(yStart, yEnd, t);
    pts.push(new THREE.Vector3(spec.x + Math.cos(ang) * wrapR, y, spec.z + Math.sin(ang) * wrapR));
  }
  return new THREE.CatmullRomCurve3(pts);
}

function createArchwayGarlandCurve(spec: ArchwayGarlandSpec): THREE.CatmullRomCurve3 {
  const pts: THREE.Vector3[] = [];
  // Short graceful vertical drop on front pier -> smooth arch sweep -> short vertical drop on rear pier
  const dropLen = 0.34;
  pts.push(new THREE.Vector3(spec.faceX, spec.springY - dropLen, spec.centerZ + spec.archRadius));
  pts.push(
    new THREE.Vector3(
      spec.faceX + spec.inwardSign * 0.02,
      spec.springY - dropLen * 0.4,
      spec.centerZ + spec.archRadius,
    ),
  );

  const arcSteps = 18;
  for (let i = 0; i <= arcSteps; i += 1) {
    const t = i / arcSteps;
    const ang = t * Math.PI; // 0 (front) -> PI/2 (keystone) -> PI (rear)
    // Gentle organic swag ripple along the stone arch voussoirs
    const swagR = spec.archRadius + Math.sin(t * Math.PI * 3) * 0.022;
    const y = spec.springY + Math.sin(ang) * swagR;
    const z = spec.centerZ + Math.cos(ang) * swagR;
    const x = spec.faceX + spec.inwardSign * (0.03 + Math.sin(ang) * 0.02);
    pts.push(new THREE.Vector3(x, y, z));
  }

  pts.push(
    new THREE.Vector3(
      spec.faceX + spec.inwardSign * 0.02,
      spec.springY - dropLen * 0.4,
      spec.centerZ - spec.archRadius,
    ),
  );
  pts.push(new THREE.Vector3(spec.faceX, spec.springY - dropLen, spec.centerZ - spec.archRadius));
  return new THREE.CatmullRomCurve3(pts);
}

function attachGarlandTwinkleShader(
  material: THREE.MeshStandardMaterial,
  uniforms: { uTime: { value: number }; uDayFactor: { value: number } },
): void {
  material.customProgramCacheKey = () => 'winter-garland-warm-lights';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uGarlandTime = uniforms.uTime;
    shader.uniforms.uGarlandDayFactor = uniforms.uDayFactor;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute float aTwinklePhase;
varying float vGarlandPhase;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vGarlandPhase = aTwinklePhase;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uGarlandTime;
uniform float uGarlandDayFactor;
varying float vGarlandPhase;`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
{
  float twinkle = 0.72 + 0.28 * sin(uGarlandTime * 2.7 + vGarlandPhase);
  totalEmissiveRadiance *= mix(twinkle, 0.88 + 0.12 * twinkle, uGarlandDayFactor);
}`,
      );
  };
}

/**
 * Builds procedural dark-pine garlands spiraling around the 4 tall rear marble columns
 * and draping along the left & right side archways (strictly NO red bows, NO center beam),
 * accented with InstancedMesh warm-white fairy lights (#ffdf9e) that glow vividly at Night.
 */
export function buildProceduralPineGarlands(
  options: ProceduralPineGarlandsOptions = {},
): ProceduralPineGarlandsRig {
  const highFx = options.highFx ?? true;
  const compactGpu = options.compactGpu ?? false;
  const initialDayFactor = options.initialDayFactor ?? 1;
  const tracker = options.tracker;
  const rand = mulberry32(20261225);

  const group = new THREE.Group();
  group.name = 'TempleWinterGarlands';

  const foliageParts: THREE.BufferGeometry[] = [];
  const snowParts: THREE.BufferGeometry[] = [];
  const lightPositions: THREE.Vector3[] = [];

  const tmpColor = new THREE.Color();
  const mat4 = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const scaleV = new THREE.Vector3();
  const upVec = new THREE.Vector3(0, 1, 0);
  const tang = new THREE.Vector3();
  const radial = new THREE.Vector3();
  const side = new THREE.Vector3();
  const samplePt = new THREE.Vector3();

  const populateCurve = (
    curve: THREE.CatmullRomCurve3,
    tuftRings: number,
    tuftsPerRing: number,
    lightCount: number,
    outwardHint?: THREE.Vector3,
    columnCenterXZ?: [number, number],
  ) => {
    // Thin inner core rope so garland stays solid from every viewing angle
    const coreTube = new THREE.TubeGeometry(curve, Math.max(18, Math.floor(tuftRings * 0.8)), 0.036, 5, false);
    const nonIdxCore = coreTube.toNonIndexed();
    coreTube.dispose();
    if (nonIdxCore.attributes.uv) nonIdxCore.deleteAttribute('uv');
    const cCount = nonIdxCore.attributes.position.count;
    const cArr = new Float32Array(cCount * 3);
    for (let i = 0; i < cCount; i += 1) {
      cArr[i * 3] = GARLAND_PINE_DARK.r * 0.8;
      cArr[i * 3 + 1] = GARLAND_PINE_DARK.g * 0.8;
      cArr[i * 3 + 2] = GARLAND_PINE_DARK.b * 0.8;
    }
    nonIdxCore.setAttribute('color', new THREE.BufferAttribute(cArr, 3));
    nonIdxCore.computeVertexNormals();
    foliageParts.push(nonIdxCore);

    // Dense bristled pine needle sprigs radiating along the garland curve
    for (let ri = 0; ri < tuftRings; ri += 1) {
      const t = (ri + 0.5) / tuftRings;
      curve.getPointAt(t, samplePt);
      curve.getTangentAt(t, tang).normalize();

      if (columnCenterXZ) {
        radial.set(samplePt.x - columnCenterXZ[0], 0, samplePt.z - columnCenterXZ[1]).normalize();
      } else if (outwardHint) {
        radial.copy(outwardHint).normalize();
      } else {
        radial.set(0, 1, 0);
      }
      side.crossVectors(tang, radial).normalize();

      for (let ti = 0; ti < tuftsPerRing; ti += 1) {
        const ringAng = (ti / tuftsPerRing) * Math.PI * 2 + ri * 0.72 + (rand() - 0.5) * 0.35;
        const dir = radial
          .clone()
          .multiplyScalar(Math.cos(ringAng) * 0.75 + 0.25)
          .addScaledVector(side, Math.sin(ringAng) * 0.85)
          .addScaledVector(tang, 0.35 + rand() * 0.25)
          .normalize();

        tmpColor.copy(GARLAND_PINE_DARK).lerp(GARLAND_PINE_MID, rand() * 0.7).lerp(GARLAND_PINE_LIGHT, rand() * 0.45);
        const sprig = createNeedleTuftGeometry(tmpColor);
        quat.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
        scaleV.set(0.85 + rand() * 0.35, 0.85 + rand() * 0.35, 0.85 + rand() * 0.40);
        mat4.compose(samplePt, quat, scaleV);
        sprig.applyMatrix4(mat4);
        foliageParts.push(sprig);

        // Light frost-snow dusting strictly on upward-facing sprigs
        if (dir.y > 0.35 && rand() < 0.42) {
          const snowDot = new THREE.OctahedronGeometry(0.032, 0);
          const snowNonIdx = snowDot.index ? snowDot.toNonIndexed() : snowDot.clone();
          snowDot.dispose();
          if (snowNonIdx.attributes.uv) snowNonIdx.deleteAttribute('uv');
          euler.set(rand() * Math.PI, rand() * Math.PI, 0);
          quat.setFromEuler(euler);
          const snowPos = samplePt.clone().addScaledVector(dir, 0.055).addScaledVector(upVec, 0.018);
          mat4.compose(snowPos, quat, scaleV.set(1.15, 0.52, 1.15));
          snowNonIdx.applyMatrix4(mat4);
          snowNonIdx.computeVertexNormals();
          snowParts.push(snowNonIdx);
        }
      }
    }

    // Evenly spaced warm-white fairy light bulbs tucked cleanly on the outer face of the garland
    for (let li = 0; li < lightCount; li += 1) {
      const t = (li + 0.5) / lightCount;
      curve.getPointAt(t, samplePt);
      if (columnCenterXZ) {
        radial.set(samplePt.x - columnCenterXZ[0], 0, samplePt.z - columnCenterXZ[1]).normalize();
      } else if (outwardHint) {
        radial.copy(outwardHint).normalize();
      } else {
        radial.set(0, 1, 0);
      }
      const bulbPos = samplePt
        .clone()
        .addScaledVector(radial, 0.068)
        .add(new THREE.Vector3(0, (rand() - 0.5) * 0.035, 0));
      lightPositions.push(bulbPos);
    }
  };

  // 1. Rear Marble Column Spiral Garlands (4 tall rear columns)
  for (const col of WINTER_COLUMN_GARLAND_SPECS) {
    const curve = createColumnSpiralCurve(col);
    populateCurve(
      curve,
      highFx ? 44 : 24,
      highFx ? 4 : 3,
      highFx ? 20 : 11,
      undefined,
      [col.x, col.z],
    );
  }

  // 2. Left & Right Side Archway Draped Garlands
  for (const arch of WINTER_ARCHWAY_GARLAND_SPECS) {
    const curve = createArchwayGarlandCurve(arch);
    populateCurve(
      curve,
      highFx ? 38 : 22,
      highFx ? 4 : 3,
      highFx ? 20 : 12,
      new THREE.Vector3(arch.inwardSign, 0.15, 0),
    );
  }

  // Merge all pine garlands into 1 single foliage draw call + 1 frosted snow draw call
  const foliageGeo = mergeGeometries(foliageParts, false)!;
  foliageParts.forEach((g) => g.dispose());
  const foliageMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    vertexColors: true,
    roughness: 0.86,
    metalness: 0.0,
    emissive: new THREE.Color(0x000000),
    emissiveIntensity: 0,
    flatShading: true,
  });

  if (tracker) {
    tracker.geo(foliageGeo);
    tracker.mat(foliageMat);
  }

  const foliageMesh = new THREE.Mesh(foliageGeo, foliageMat);
  foliageMesh.name = 'TempleGarlandFoliage';
  foliageMesh.castShadow = highFx && !compactGpu;
  foliageMesh.receiveShadow = true;
  group.add(foliageMesh);

  if (snowParts.length > 0) {
    const snowGeo = mergeGeometries(snowParts, false)!;
    snowParts.forEach((g) => g.dispose());
    const snowMat = new THREE.MeshStandardMaterial({
      color: '#e8f1f8',
      roughness: 0.90,
      metalness: 0.0,
      flatShading: true,
    });
    if (tracker) {
      tracker.geo(snowGeo);
      tracker.mat(snowMat);
    }
    const snowMesh = new THREE.Mesh(snowGeo, snowMat);
    snowMesh.name = 'TempleGarlandSnow';
    snowMesh.castShadow = false;
    snowMesh.receiveShadow = true;
    group.add(snowMesh);
  }

  // Single InstancedMesh for ALL warm-white fairy lights (#ffdf9e) along every column & archway garland
  const lightGeo = new THREE.SphereGeometry(0.023, 6, 6);
  const lightUniforms = {
    uTime: { value: 0 },
    uDayFactor: { value: initialDayFactor },
  };
  const lightMat = new THREE.MeshStandardMaterial({
    color: '#fff2cf',
    emissive: new THREE.Color('#ffdf9e'),
    emissiveIntensity: THREE.MathUtils.lerp(2.65, 0.45, initialDayFactor),
    roughness: 0.25,
    metalness: 0.05,
    toneMapped: false,
  });
  attachGarlandTwinkleShader(lightMat, lightUniforms);

  const lightInst = new THREE.InstancedMesh(lightGeo, lightMat, Math.max(1, lightPositions.length));
  lightInst.name = 'TempleGarlandLights';
  lightInst.castShadow = false;
  lightInst.receiveShadow = false;

  const dummy = new THREE.Object3D();
  const phases = new Float32Array(Math.max(1, lightPositions.length));
  for (let i = 0; i < lightPositions.length; i += 1) {
    dummy.position.copy(lightPositions[i]);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(0.88 + rand() * 0.28);
    dummy.updateMatrix();
    lightInst.setMatrixAt(i, dummy.matrix);
    phases[i] = rand() * Math.PI * 2;
  }
  lightGeo.setAttribute('aTwinklePhase', new THREE.InstancedBufferAttribute(phases, 1));
  lightInst.instanceMatrix.needsUpdate = true;

  if (tracker) {
    tracker.geo(lightGeo);
    tracker.mat(lightMat);
  }
  group.add(lightInst);

  const update = (elapsedTime: number, dayFactor: number) => {
    const df = Math.max(0, Math.min(1, dayFactor));
    lightUniforms.uTime.value = elapsedTime;
    lightUniforms.uDayFactor.value = df;
    lightMat.emissiveIntensity = THREE.MathUtils.lerp(2.65, 0.45, df);
  };

  return { group, update };
}
