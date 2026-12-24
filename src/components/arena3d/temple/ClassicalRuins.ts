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

function buildBalustradeSection(
  tracker: TempleResourceTracker,
  x: number,
  z: number,
  length: number,
  rotY: number,
  stoneMat: THREE.MeshStandardMaterial,
  highFx: boolean,
): THREE.Group {
  const grp = new THREE.Group();
  grp.position.set(x, ARENA_SURFACE_Y - 0.05, z);
  grp.rotation.y = rotY;

  const base = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(length, 0.16, 0.32)), stoneMat);
  base.position.y = 0.08;
  base.receiveShadow = highFx;
  grp.add(base);

  const rail = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(length + 0.08, 0.12, 0.38)), stoneMat);
  rail.position.y = 0.72;
  rail.castShadow = highFx;
  grp.add(rail);

  const balPts = [
    new THREE.Vector2(0.085, 0.0),
    new THREE.Vector2(0.055, 0.10),
    new THREE.Vector2(0.088, 0.26),
    new THREE.Vector2(0.048, 0.44),
    new THREE.Vector2(0.078, 0.54),
  ];
  const balGeo = tracker.geo(new THREE.LatheGeometry(balPts, 12));
  const count = Math.max(2, Math.floor(length / 0.36));
  for (let i = 0; i < count; i += 1) {
    const t = count === 1 ? 0 : i / (count - 1) - 0.5;
    const b = new THREE.Mesh(balGeo, stoneMat);
    b.position.set(t * (length - 0.24), 0.16, 0);
    b.castShadow = highFx;
    grp.add(b);
  }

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

  // 6. Classical Turned Stone Balustrades (center rear gap open & side rails cleanly clear of corner braziers!)
  group.add(buildBalustradeSection(tracker, -3.65, -3.96, 1.65, 0, stoneMat, highFx));
  group.add(buildBalustradeSection(tracker, 3.65, -3.96, 1.65, 0, stoneMat, highFx));
  group.add(buildBalustradeSection(tracker, -6.28, -2.18, 1.14, Math.PI / 2, stoneMat, highFx));
  group.add(buildBalustradeSection(tracker, 6.28, -2.18, 1.14, Math.PI / 2, stoneMat, highFx));
  group.add(buildBalustradeSection(tracker, -6.28, 1.12, 1.04, Math.PI / 2, stoneMat, highFx));
  group.add(buildBalustradeSection(tracker, 6.28, 1.12, 1.04, Math.PI / 2, stoneMat, highFx));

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
