import * as THREE from 'three';
import { ARENA_HALF_DEPTH, ARENA_HALF_WIDTH, ARENA_SURFACE_Y } from '../arenaSlotCoords';
import type { TempleTextureBundle } from '../templeProceduralTextures';
import {
  fbm1D,
  TEMPLE_RUIN_PLACEMENTS,
  type TempleResourceTracker,
  type TempleSharedMaterials,
} from './types';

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
  stoneMat: THREE.MeshStandardMaterial,
  brokenTop: boolean,
  seed: number,
  highFx: boolean,
): THREE.Group {
  const grp = new THREE.Group();
  grp.position.set(x, ARENA_SURFACE_Y - 0.06, z);

  // Stepped 2-tier plinth base
  const p1 = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(radius * 2.7, 0.16, radius * 2.7)), stoneMat);
  p1.position.y = 0.08;
  p1.castShadow = highFx;
  p1.receiveShadow = highFx;
  grp.add(p1);

  const p2 = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(radius * 2.38, 0.12, radius * 2.38)), stoneMat);
  p2.position.y = 0.22;
  p2.castShadow = highFx;
  p2.receiveShadow = highFx;
  grp.add(p2);

  // Molded Attic Base (lower torus -> concave scotia -> upper torus)
  const atticPts = [
    new THREE.Vector2(radius * 1.24, 0.0),
    new THREE.Vector2(radius * 1.28, 0.05),
    new THREE.Vector2(radius * 1.18, 0.10),
    new THREE.Vector2(radius * 1.04, 0.16),
    new THREE.Vector2(radius * 1.14, 0.22),
    new THREE.Vector2(radius * 1.02, 0.27),
  ];
  const attic = new THREE.Mesh(tracker.geo(new THREE.LatheGeometry(atticPts, 24)), stoneMat);
  attic.position.y = 0.28;
  attic.castShadow = highFx;
  attic.receiveShadow = highFx;
  grp.add(attic);

  // 16-flute shaft
  const shaftBaseY = 0.55;
  const shaftH = Math.max(0.48, height - shaftBaseY - (brokenTop ? 0 : 0.34));
  const shaft = new THREE.Mesh(
    createFlutedShaftGeometry(tracker, radius, shaftH, brokenTop, seed, highFx),
    stoneMat,
  );
  shaft.position.y = shaftBaseY + shaftH * 0.5;
  shaft.castShadow = highFx;
  shaft.receiveShadow = highFx;
  grp.add(shaft);

  if (!brokenTop) {
    const capY = shaftBaseY + shaftH;
    const echPts = [
      new THREE.Vector2(radius * 0.90, 0.0),
      new THREE.Vector2(radius * 0.98, 0.04),
      new THREE.Vector2(radius * 1.16, 0.14),
      new THREE.Vector2(radius * 1.26, 0.20),
    ];
    const echinus = new THREE.Mesh(tracker.geo(new THREE.LatheGeometry(echPts, 24)), stoneMat);
    echinus.position.y = capY;
    echinus.castShadow = highFx;
    grp.add(echinus);

    const scrollGeo = tracker.geo(new THREE.CylinderGeometry(radius * 0.23, radius * 0.23, radius * 2.24, 12));
    for (const sz of [-1, 1]) {
      const sc = new THREE.Mesh(scrollGeo, stoneMat);
      sc.rotation.z = Math.PI / 2;
      sc.position.set(0, capY + 0.16, sz * radius * 0.90);
      sc.castShadow = highFx;
      grp.add(sc);
    }

    const abacus = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(radius * 2.6, 0.16, radius * 2.6)), stoneMat);
    abacus.position.y = capY + 0.28;
    abacus.castShadow = highFx;
    grp.add(abacus);
  }

  return grp;
}

function buildCurvedStoneArchway(
  tracker: TempleResourceTracker,
  x: number,
  z: number,
  flipX: number,
  stoneMat: THREE.MeshStandardMaterial,
  highFx: boolean,
): THREE.Group {
  const grp = new THREE.Group();
  grp.position.set(x, ARENA_SURFACE_Y - 0.06, z);
  grp.rotation.y = flipX > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;

  const halfW = 1.44;
  const archTopY = 3.52;
  const openR = 1.02;
  const springY = 2.0;

  const wallShape = new THREE.Shape();
  wallShape.moveTo(-halfW, 0);
  wallShape.lineTo(-openR, 0);
  wallShape.lineTo(-openR, springY);
  wallShape.absarc(0, springY, openR, Math.PI, 0, true);
  wallShape.lineTo(openR, 0);
  wallShape.lineTo(halfW, 0);
  wallShape.lineTo(halfW, archTopY);
  wallShape.lineTo(halfW * 0.42, archTopY);
  wallShape.lineTo(halfW * 0.36, archTopY + 0.24);
  wallShape.lineTo(-halfW * 0.28, archTopY + 0.24);
  wallShape.lineTo(-halfW * 0.34, archTopY - 0.04);
  wallShape.lineTo(-halfW, archTopY - 0.08);
  wallShape.closePath();

  const wallGeo = tracker.geo(
    new THREE.ExtrudeGeometry(wallShape, {
      depth: 0.46,
      bevelEnabled: true,
      bevelThickness: 0.032,
      bevelSize: 0.028,
      bevelSegments: 3,
      curveSegments: 28,
    }),
  );
  wallGeo.translate(0, 0, -0.23);
  // Scale ExtrudeGeometry world-unit UVs into crisp ashlar masonry stone courses on the arch piers
  const wUv = wallGeo.attributes.uv;
  for (let i = 0; i < wUv.count; i += 1) {
    wUv.setXY(i, wUv.getX(i) * 0.42, wUv.getY(i) * 0.34);
  }
  const wall = new THREE.Mesh(wallGeo, stoneMat);
  wall.castShadow = highFx;
  wall.receiveShadow = highFx;
  grp.add(wall);

  // Molded pier bases, weathered horizontal stone-course ashlar bands, corner quoins & impost capitals
  const baseGeo = tracker.geo(new THREE.BoxGeometry(0.60, 0.24, 0.66));
  const bandGeo = tracker.geo(new THREE.BoxGeometry(0.50, 0.065, 0.56));
  const quoinGeo = tracker.geo(new THREE.BoxGeometry(0.47, 0.26, 0.53));
  const impostGeo = tracker.geo(new THREE.BoxGeometry(0.64, 0.16, 0.70));
  for (const sx of [-1, 1]) {
    const px = sx * (openR + (halfW - openR) * 0.5);
    const b = new THREE.Mesh(baseGeo, stoneMat);
    b.position.set(px, 0.12, 0);
    b.castShadow = highFx;
    b.receiveShadow = highFx;
    grp.add(b);

    // Subtle stepped ashlar stone course relief & horizontal reveal bands up each pier
    for (const cy of [0.58, 1.06, 1.54]) {
      const courseBand = new THREE.Mesh(bandGeo, stoneMat);
      courseBand.position.set(px, cy, 0);
      courseBand.receiveShadow = highFx;
      grp.add(courseBand);
    }
    for (const [qy, qOff] of [
      [0.36, 0.02],
      [0.82, -0.02],
      [1.30, 0.02],
      [1.76, -0.015],
    ]) {
      const quoin = new THREE.Mesh(quoinGeo, stoneMat);
      quoin.position.set(px + sx * qOff, qy, 0);
      quoin.receiveShadow = highFx;
      grp.add(quoin);
    }

    const imp = new THREE.Mesh(impostGeo, stoneMat);
    imp.position.set(px, springY, 0);
    imp.castShadow = highFx;
    grp.add(imp);
  }

  // Curved protruding archivolt molding + carved Keystone
  const archivoltShape = new THREE.Shape();
  archivoltShape.absarc(0, springY, openR + 0.18, 0, Math.PI, false);
  archivoltShape.absarc(0, springY, openR - 0.02, Math.PI, 0, true);
  archivoltShape.closePath();
  const archivoltGeo = tracker.geo(
    new THREE.ExtrudeGeometry(archivoltShape, {
      depth: 0.56,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 2,
      curveSegments: 28,
    }),
  );
  archivoltGeo.translate(0, 0, -0.28);
  const archivolt = new THREE.Mesh(archivoltGeo, stoneMat);
  archivolt.castShadow = highFx;
  grp.add(archivolt);

  const keyGeo = tracker.geo(new THREE.CylinderGeometry(0.19, 0.12, 0.34, 4));
  keyGeo.rotateY(Math.PI / 4);
  const keystone = new THREE.Mesh(keyGeo, stoneMat);
  keystone.position.set(0, springY + openR + 0.10, 0);
  keystone.scale.set(1.0, 1.0, 2.0);
  keystone.castShadow = highFx;
  grp.add(keystone);

  const cornice = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(halfW * 2 + 0.24, 0.16, 0.70)), stoneMat);
  cornice.position.set(0, archTopY + 0.04, 0);
  cornice.castShadow = highFx;
  grp.add(cornice);

  const upperBlock = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(1.12, 0.26, 0.54)), stoneMat);
  upperBlock.position.set(0.20, archTopY + 0.24, 0);
  upperBlock.castShadow = highFx;
  grp.add(upperBlock);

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
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'TempleClassicalRuins';
  const stoneMat = mats.ruinLimestone;

  // 1. Rear-Left Twin-Column Ruined Portal (fluted columns + broken stepped stone lintel)
  group.add(buildFlutedColumn(tracker, -6.18, -3.72, 3.62, 0.34, stoneMat, false, 1.2, highFx));
  group.add(buildFlutedColumn(tracker, -4.92, -4.08, 3.52, 0.32, stoneMat, false, 2.4, highFx));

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
  group.add(buildFlutedColumn(tracker, 6.18, -3.72, 3.45, 0.34, stoneMat, false, 3.7, highFx));
  group.add(buildFlutedColumn(tracker, 4.92, -4.08, 3.35, 0.32, stoneMat, true, 4.9, highFx));

  const rightLintel = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(1.74, 0.36, 0.70)), stoneMat);
  rightLintel.position.set(5.72, ARENA_SURFACE_Y + 3.55, -3.86);
  rightLintel.rotation.y = -0.27;
  rightLintel.castShadow = highFx;
  group.add(rightLintel);

  // 3. Snapped fluted column stumps framing the open central cliff overlook
  group.add(buildFlutedColumn(tracker, -2.42, -4.02, 1.48, 0.27, stoneMat, true, 6.1, highFx));
  group.add(buildFlutedColumn(tracker, 2.48, -4.02, 0.88, 0.27, stoneMat, true, 7.3, highFx));

  // 4. Far Left & Right Sculpted Curved Stone Archways
  group.add(buildCurvedStoneArchway(tracker, -6.92, -0.25, -1, stoneMat, highFx));
  group.add(buildCurvedStoneArchway(tracker, 6.92, -0.25, 1, stoneMat, highFx));

  // 5. Foreground Corner Snapped Fluted Columns
  group.add(buildFlutedColumn(tracker, -6.82, 3.92, 1.82, 0.42, stoneMat, true, 8.5, highFx));
  group.add(buildFlutedColumn(tracker, 6.82, 3.92, 1.55, 0.42, stoneMat, true, 9.7, highFx));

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
