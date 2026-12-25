import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ARENA_SURFACE_Y } from '../../arenaSlotCoords';
import { mulberry32, type TempleResourceTracker } from '../types';

export interface SnowDriftSpec {
  key: string;
  x: number;
  z: number;
  radiusX: number;
  radiusZ: number;
  height: number;
  rotY: number;
}

export interface ForegroundSnowDriftsRig {
  mesh: THREE.Mesh;
  update: (dayFactor: number) => void;
}

const DAY_DRIFT_COLOR = new THREE.Color('#d8e6f2');
const NIGHT_DRIFT_COLOR = new THREE.Color('#cfe0f4');

/**
 * Refined low-profile snow drifts (~35-40% flatter & slimmer than initial pass) tucked tightly
 * around the broken front columns, bottom-right fallen frieze beam, outer gold border corners,
 * and far-flank edges — keeping the center foreground flagstones (|x| < 4.2) wide open.
 */
export const WINTER_FOREGROUND_SNOW_DRIFTS: readonly SnowDriftSpec[] = [
  // 1. Slim wind-swept snow wisps strictly at the outer bottom corners of the gold border frame
  { key: 'drift_border_corner_l1', x: -5.36, z: 4.00, radiusX: 0.72, radiusZ: 0.34, height: 0.068, rotY: 0.16 },
  { key: 'drift_border_corner_l2', x: -4.58, z: 4.02, radiusX: 0.56, radiusZ: 0.24, height: 0.042, rotY: -0.10 },
  { key: 'drift_border_corner_r1', x: 5.36, z: 4.00, radiusX: 0.74, radiusZ: 0.35, height: 0.070, rotY: -0.17 },
  { key: 'drift_border_corner_r2', x: 4.60, z: 4.02, radiusX: 0.54, radiusZ: 0.24, height: 0.042, rotY: 0.11 },

  // 2. Hugged tightly around Front-Left Broken Column (-6.82, 3.92), Fallen Drum (-6.46, 3.38) & Cornice (-4.38, 4.54)
  { key: 'drift_col_front_left_base', x: -6.88, z: 3.94, radiusX: 0.92, radiusZ: 0.84, height: 0.112, rotY: 0.28 },
  { key: 'drift_drum_front_left', x: -6.36, z: 3.26, radiusX: 0.76, radiusZ: 0.62, height: 0.086, rotY: -0.34 },
  { key: 'drift_cornice_left', x: -4.46, z: 4.58, radiusX: 0.64, radiusZ: 0.42, height: 0.052, rotY: 0.20 },

  // 3. Hugged tightly around Front-Right Broken Column (6.82, 3.92) & Fallen Frieze Beam (5.02, 4.72)
  { key: 'drift_col_front_right_base', x: 6.90, z: 3.93, radiusX: 0.94, radiusZ: 0.85, height: 0.115, rotY: -0.24 },
  { key: 'drift_frieze_right_outer', x: 5.14, z: 4.82, radiusX: 0.96, radiusZ: 0.54, height: 0.082, rotY: -0.18 },
  { key: 'drift_frieze_right_corner', x: 5.88, z: 4.46, radiusX: 0.68, radiusZ: 0.44, height: 0.064, rotY: 0.15 },

  // 4. Far Outer Left & Right Courtyard Edges (kept far outside |x| >= 6.8 so center stone stays open)
  { key: 'drift_edge_left_mid', x: -7.95, z: 5.05, radiusX: 1.55, radiusZ: 1.12, height: 0.102, rotY: 0.14 },
  { key: 'drift_edge_left_fore', x: -7.55, z: 6.38, radiusX: 1.72, radiusZ: 1.24, height: 0.092, rotY: -0.12 },
  { key: 'drift_edge_right_mid', x: 7.98, z: 5.02, radiusX: 1.58, radiusZ: 1.14, height: 0.105, rotY: -0.15 },
  { key: 'drift_edge_right_fore', x: 7.58, z: 6.36, radiusX: 1.72, radiusZ: 1.24, height: 0.092, rotY: 0.12 },
];

/**
 * Builds a single organic low-profile snow drift from a subdivided plane with
 * higher-frequency angular + spatial vertex noise so perimeter edges break up into
 * jagged, wind-carved natural snow tongues rather than smooth ovals.
 */
function createSnowDriftMoundGeometry(
  spec: SnowDriftSpec,
  seed: number,
  segments: number,
): THREE.BufferGeometry {
  const rand = mulberry32(seed);
  const pA = rand() * Math.PI * 2;
  const pB = rand() * Math.PI * 2;
  const pC = rand() * Math.PI * 2;
  const pD = rand() * Math.PI * 2;

  const geo = new THREE.PlaneGeometry(spec.radiusX * 2, spec.radiusZ * 2, segments, segments);
  geo.rotateX(-Math.PI * 0.5);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const lx = pos.getX(i);
    const lz = pos.getZ(i);
    const nx = lx / Math.max(spec.radiusX, 0.01);
    const nz = lz / Math.max(spec.radiusZ, 0.01);
    const ang = Math.atan2(nz, nx);

    // Multi-frequency jagged edge modulation + spatial wind-carved turbulence
    const angularNoise =
      0.13 * Math.sin(ang * 2.0 + pA) +
      0.10 * Math.cos(ang * 3.0 + pB) +
      0.075 * Math.sin(ang * 5.0 + pC) +
      0.055 * Math.cos(ang * 7.0 + pD) +
      0.032 * Math.sin(ang * 11.0 + pA + pC);
    const spatialNoise =
      0.065 * Math.sin(lx * 4.8 + lz * 3.9 + pB) +
      0.045 * Math.cos(lx * 8.1 - lz * 6.7 + pD);
    const rimFactor = Math.max(0.55, 1.0 + angularNoise + spatialNoise);
    const rNorm = Math.hypot(nx, nz) / rimFactor;

    if (rNorm >= 1.0) {
      // Sink cleanly below courtyard flagstones with zero floating rim
      pos.setY(i, -0.024);
    } else {
      // Flatter, wind-swept profile with subtle high-frequency snow-crest grain
      const dome = Math.pow(Math.cos(rNorm * Math.PI * 0.5), 1.9);
      const surfaceRipple =
        0.18 * Math.sin(lx * 3.8 + lz * 2.6 + pA) +
        0.12 * Math.cos(lx * 7.2 - lz * 5.9 + pC) +
        0.06 * Math.sin((lx - lz) * 11.5 + pD);
      const y = -0.018 + (spec.height + 0.018) * dome * (1.0 + surfaceRipple * (1.0 - rNorm * 0.55));
      pos.setY(i, y);
    }
  }

  geo.rotateY(spec.rotY);
  geo.translate(spec.x, ARENA_SURFACE_Y - 0.012, spec.z);
  const nonIdx = geo.index ? geo.toNonIndexed() : geo;
  if (nonIdx !== geo) geo.dispose();
  if (nonIdx.attributes.uv) nonIdx.deleteAttribute('uv');
  nonIdx.computeVertexNormals();
  return nonIdx;
}

/**
 * Builds all merged Foreground Snow Drifts in a single draw call (`castShadow = false`,
 * `receiveShadow = true`) using softened Day snow albedo `#d8e6f2` (`roughness: 0.94`,
 * `metalness: 0`) so drifts blend naturally with the courtyard flagstones without glare.
 */
export function buildForegroundSnowDrifts(
  highFx: boolean,
  initialDayFactor = 1,
  tracker?: TempleResourceTracker,
): ForegroundSnowDriftsRig {
  const segs = highFx ? 18 : 11;
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < WINTER_FOREGROUND_SNOW_DRIFTS.length; i += 1) {
    parts.push(createSnowDriftMoundGeometry(WINTER_FOREGROUND_SNOW_DRIFTS[i], 3031 + i * 97, segs));
  }

  const mergedGeo = mergeGeometries(parts, false)!;
  parts.forEach((p) => p.dispose());

  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color().lerpColors(NIGHT_DRIFT_COLOR, DAY_DRIFT_COLOR, initialDayFactor),
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.34,
  });

  if (tracker) {
    tracker.geo(mergedGeo);
    tracker.mat(mat);
  }

  const mesh = new THREE.Mesh(mergedGeo, mat);
  mesh.name = 'TempleForegroundSnowDrifts';
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.renderOrder = 3;

  const update = (dayFactor: number) => {
    const df = Math.max(0, Math.min(1, dayFactor));
    mat.color.lerpColors(NIGHT_DRIFT_COLOR, DAY_DRIFT_COLOR, df);
  };

  return { mesh, update };
}
