import * as THREE from 'three';
import { ARENA_HALF_DEPTH, ARENA_HALF_WIDTH, ARENA_SURFACE_Y } from '../arenaSlotCoords';
import type { TempleTextureBundle } from '../templeProceduralTextures';
import {
  fbm1D,
  TEMPLE_RUIN_PLACEMENTS,
  type TempleResourceTracker,
  type TempleSharedMaterials,
} from './types';
import {
  createTemplePillar,
  createTemplePillarMaterials,
  type TemplePillarMaterials,
} from './TemplePillar';
import { createTempleArchway, type ArchwayRuinSide } from './TempleArchway';
import {
  createSharedBalusterGeometry,
  createTempleBalustrade,
  type BalustradeIvySide,
} from './TempleBalustrade';
import { createIvyMaterials, type IvyMaterials } from './IvyVineBuilder';

/**
 * Shared 16-flute concave Greek/Roman column shaft geometry generator (with entasis swell
 * and optional organic jagged snapped break at the top). Reused for fallen drums in DebrisAndFoliage!
 */
export function createFlutedShaftGeometry(
  tracker: TempleResourceTracker,
  radius: number,
  height: number,
  jaggedTop: boolean,
  seed: number,
  highFx: boolean,
): THREE.BufferGeometry {
  const radialSegs = highFx ? 48 : 32;
  const heightSegs = jaggedTop ? 8 : 4;
  const geo = tracker.geo(
    new THREE.CylinderGeometry(radius * 0.90, radius, height, radialSegs, heightSegs),
  );
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const flutes = 16;
  const tiltCos = Math.cos(seed);
  const tiltSin = Math.sin(seed);
  const maxBreakAmp = Math.min(height * 0.28, 0.36);

  for (let i = 0; i < pos.count; i += 1) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const r = Math.hypot(vx, vz);
    const yNorm = (vy + height * 0.5) / height;

    let fx = vx;
    let fz = vz;
    if (r > 0.01) {
      const ang = Math.atan2(vz, vx);
      const groove = Math.pow(Math.abs(Math.sin(ang * flutes * 0.5)), 0.72);
      const entasis = 1.0 + Math.sin(yNorm * Math.PI) * 0.028;
      const fluteScale = entasis * (1.0 - 0.075 * groove);
      fx = vx * fluteScale;
      fz = vz * fluteScale;
      pos.setX(i, fx);
      pos.setZ(i, fz);
    }

    if (jaggedTop && yNorm > 0.82) {
      const topFactor = (yNorm - 0.82) / 0.18;
      // Continuous planar fracture surface across BOTH center pole and rim -> zero pie-slice spike!
      const nx = fx / Math.max(0.05, radius);
      const nz = fz / Math.max(0.05, radius);
      const slantedPlane = (nx * tiltCos + nz * tiltSin) * 0.52;
      const chipUndulation =
        Math.sin(nx * 3.4 + seed) * Math.cos(nz * 3.1 - seed) * 0.18 +
        (r > 0.01 ? (fbm1D(Math.atan2(vz, vx) * 2.0, seed) - 0.5) * 0.24 * Math.min(1, r / radius) : 0);
      pos.setY(i, vy + (slantedPlane + chipUndulation) * topFactor * maxBreakAmp);

      // Re-project clean planar stone UVs across top fracture cap so texture never pinches radially
      if (yNorm > 0.995) {
        uv.setXY(i, 0.5 + fx / (radius * 2.4), 0.5 + fz / (radius * 2.4));
      }
    }
  }

  geo.computeVertexNormals();
  return geo;
}

function buildFlutedColumn(
  tracker: TempleResourceTracker,
  x: number,
  z: number,
  height: number,
  radius: number,
  pillarMats: TemplePillarMaterials,
  brokenTop: boolean,
  seed: number,
  highFx: boolean,
): THREE.Group {
  const grp = createTemplePillar({
    height,
    radius,
    isBroken: brokenTop,
    seed,
    highFx,
    materials: pillarMats,
    tracker,
  });
  grp.position.set(x, ARENA_SURFACE_Y - 0.06, z);
  return grp;
}

function buildTempleArchwayPlacement(
  tracker: TempleResourceTracker,
  x: number,
  z: number,
  facingInwardSign: 1 | -1,
  ruinSide: ArchwayRuinSide,
  seed: number,
  pillarMats: TemplePillarMaterials,
  ivyMats: IvyMaterials,
  highFx: boolean,
): THREE.Group {
  const grp = createTempleArchway({
    ruinSide,
    seed,
    highFx,
    materials: pillarMats,
    ivyMaterials: ivyMats,
    tracker,
  });
  grp.position.set(x, ARENA_SURFACE_Y - 0.06, z);
  // Rotate so local +Z (front face with 3D ivy & sun crests) faces inward toward the center arena
  grp.rotation.y = facingInwardSign > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
  return grp;
}

function buildTempleBalustradePlacement(
  tracker: TempleResourceTracker,
  x: number,
  z: number,
  length: number,
  rotY: number,
  balusterCount: number,
  seed: number,
  ruinLevel: number,
  includeIvy: boolean,
  ivySide: BalustradeIvySide,
  balusterGeo: THREE.BufferGeometry,
  pillarMats: TemplePillarMaterials,
  ivyMats: IvyMaterials,
  highFx: boolean,
  name: string,
): THREE.Group {
  const grp = createTempleBalustrade({
    length,
    balusterCount,
    seed,
    ruinLevel,
    includeIvy,
    ivySide,
    highFx,
    sharedBalusterGeo: balusterGeo,
    materials: pillarMats,
    ivyMaterials: ivyMats,
    tracker,
    name,
  });
  // Sit flush on the courtyard floor surface (ARENA_SURFACE_Y - 0.01) without floating or sinking
  grp.position.set(x, ARENA_SURFACE_Y - 0.015, z);
  grp.rotation.y = rotY;
  return grp;
}

/**
 * Module 3: Sculpted Classical Ruins (Twin-Column Portals, Curved Side Arches,
 * Turned Stone Balustrades with Open Center Rear Gap, & Soft Grounding Contact AO).
 */
export function buildClassicalRuins(
  tracker: TempleResourceTracker,
  mats: TempleSharedMaterials,
  textures: TempleTextureBundle,
  highFx: boolean,
  sharedPillarMats?: TemplePillarMaterials,
  sharedIvyMats?: IvyMaterials,
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'TempleClassicalRuins';
  const stoneMat = mats.ruinLimestone;
  const pillarMats = sharedPillarMats ?? createTemplePillarMaterials(highFx, tracker);
  const ivyMats = sharedIvyMats ?? createIvyMaterials(tracker);

  // 1. Rear-Left Twin-Column Ruined Portal (fluted columns + broken stepped stone lintel)
  group.add(buildFlutedColumn(tracker, -6.18, -3.72, 3.62, 0.34, pillarMats, false, 1.2, highFx));
  group.add(buildFlutedColumn(tracker, -4.92, -4.08, 3.52, 0.32, pillarMats, false, 2.4, highFx));

  const leftLintel = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(2.18, 0.38, 0.74)), stoneMat);
  leftLintel.position.set(-5.55, ARENA_SURFACE_Y + 3.72, -3.90);
  leftLintel.rotation.y = 0.27;
  leftLintel.castShadow = highFx;
  group.add(leftLintel);

  const leftCrown = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(1.18, 0.24, 0.62)), stoneMat);
  leftCrown.position.set(-5.88, ARENA_SURFACE_Y + 4.02, -3.82);
  leftCrown.rotation.y = 0.27;
  leftCrown.castShadow = highFx;
  group.add(leftCrown);

  // 2. Rear-Right Twin-Column Ruined Portal
  group.add(buildFlutedColumn(tracker, 6.18, -3.72, 3.45, 0.34, pillarMats, false, 3.7, highFx));
  group.add(buildFlutedColumn(tracker, 4.92, -4.08, 3.35, 0.32, pillarMats, true, 4.9, highFx));

  const rightLintel = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(1.74, 0.36, 0.70)), stoneMat);
  rightLintel.position.set(5.72, ARENA_SURFACE_Y + 3.55, -3.86);
  rightLintel.rotation.y = -0.27;
  rightLintel.castShadow = highFx;
  group.add(rightLintel);

  // 3. Snapped fluted column stumps framing the open central cliff overlook
  group.add(buildFlutedColumn(tracker, -2.42, -4.02, 1.48, 0.27, pillarMats, true, 6.1, highFx));
  group.add(buildFlutedColumn(tracker, 2.48, -4.02, 0.88, 0.27, pillarMats, true, 7.3, highFx));

  // 4. Far Left & Right Procedural Ruined Temple Archways (shared pillar & ivy materials, asymmetric ruinSide & seeds)
  group.add(buildTempleArchwayPlacement(tracker, -6.92, -0.25, 1, 'right', 11.3, pillarMats, ivyMats, highFx));
  group.add(buildTempleArchwayPlacement(tracker, 6.92, -0.25, -1, 'left', 23.7, pillarMats, ivyMats, highFx));

  // 5. Foreground Corner Snapped Fluted Columns
  group.add(buildFlutedColumn(tracker, -6.82, 3.92, 1.82, 0.42, pillarMats, true, 8.5, highFx));
  group.add(buildFlutedColumn(tracker, 6.82, 3.92, 1.55, 0.42, pillarMats, true, 9.7, highFx));

  // 6. Procedural Classical Turned Stone Balustrades (shared LatheGeometry, shared Limestone/Gold/Ivy, center gap open)
  const sharedBalusterGeo = createSharedBalusterGeometry(highFx, tracker);
  group.add(
    buildTempleBalustradePlacement(
      tracker, -3.65, -3.96, 1.72, 0, 5, 19.4, 0.35, true, 'left',
      sharedBalusterGeo, pillarMats, ivyMats, highFx, 'TempleBalustrade_rear_left',
    ),
  );
  group.add(
    buildTempleBalustradePlacement(
      tracker, 3.65, -3.96, 1.72, 0, 5, 37.8, 0.48, true, 'right',
      sharedBalusterGeo, pillarMats, ivyMats, highFx, 'TempleBalustrade_rear_right',
    ),
  );
  group.add(
    buildTempleBalustradePlacement(
      tracker, -6.28, -2.18, 1.14, Math.PI / 2, 3, 51.2, 0.30, false, 'left',
      sharedBalusterGeo, pillarMats, ivyMats, highFx, 'TempleBalustrade_side_left_rear',
    ),
  );
  group.add(
    buildTempleBalustradePlacement(
      tracker, 6.28, -2.18, 1.14, -Math.PI / 2, 3, 64.6, 0.30, false, 'right',
      sharedBalusterGeo, pillarMats, ivyMats, highFx, 'TempleBalustrade_side_right_rear',
    ),
  );
  group.add(
    buildTempleBalustradePlacement(
      tracker, -6.28, 1.12, 1.04, Math.PI / 2, 3, 78.1, 0.25, false, 'left',
      sharedBalusterGeo, pillarMats, ivyMats, highFx, 'TempleBalustrade_side_left_front',
    ),
  );
  group.add(
    buildTempleBalustradePlacement(
      tracker, 6.28, 1.12, 1.04, -Math.PI / 2, 3, 91.5, 0.25, false, 'right',
      sharedBalusterGeo, pillarMats, ivyMats, highFx, 'TempleBalustrade_side_right_front',
    ),
  );

  // 7. Grounding Contact AO shadow decals under bronze border, pillars, arches & braziers
  const aoMat = tracker.mat(
    new THREE.MeshBasicMaterial({
      map: textures.contactAoDisc,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    }),
  );
  const aoGeo = tracker.geo(new THREE.PlaneGeometry(1, 1));
  for (const item of TEMPLE_RUIN_PLACEMENTS) {
    const m = new THREE.Mesh(aoGeo, aoMat);
    m.rotation.x = -Math.PI / 2;
    m.scale.set(item.radius * 3.5, item.radius * 3.5, 1);
    m.position.set(item.x, ARENA_SURFACE_Y + 0.003, item.z);
    m.renderOrder = 1;
    group.add(m);
  }

  const stripMat = tracker.mat(
    new THREE.MeshBasicMaterial({
      color: '#1b1510',
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    }),
  );
  const hStripGeo = tracker.geo(new THREE.PlaneGeometry(ARENA_HALF_WIDTH * 2 + 0.72, 0.32));
  const vStripGeo = tracker.geo(new THREE.PlaneGeometry(0.32, ARENA_HALF_DEPTH * 2 + 0.72));
  for (const sz of [-1, 1]) {
    const m = new THREE.Mesh(hStripGeo, stripMat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(0, ARENA_SURFACE_Y + 0.002, sz * (ARENA_HALF_DEPTH + 0.22));
    group.add(m);
  }
  for (const sx of [-1, 1]) {
    const m = new THREE.Mesh(vStripGeo, stripMat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(sx * (ARENA_HALF_WIDTH + 0.22), ARENA_SURFACE_Y + 0.002, 0);
    group.add(m);
  }

  return group;
}
