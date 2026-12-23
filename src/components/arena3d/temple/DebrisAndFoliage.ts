import * as THREE from 'three';
import { ARENA_SURFACE_Y } from '../arenaSlotCoords';
import {
  TEMPLE_REAR_CLIFF_Z,
  TEMPLE_SAFE_HALF_DEPTH,
  TEMPLE_SAFE_HALF_WIDTH,
} from '../abandonedTempleConfig';
import type { TempleTextureBundle } from '../templeProceduralTextures';
import { createFlutedShaftGeometry } from './ClassicalRuins';
import { mulberry32, type TempleResourceTracker, type TempleSharedMaterials } from './types';

// Bright sunlit tint multipliers (instanceColor multiplies the already olive-painted leaf texture -> avoids double-darkening!)
const IVY_LEAF_SHADES = [
  new THREE.Color('#c2d69f'),
  new THREE.Color('#d4e4ae'),
  new THREE.Color('#b6cc92'),
  new THREE.Color('#ddeab8'),
];

function buildOrnamentalFriezeSlab(
  tracker: TempleResourceTracker,
  x: number,
  z: number,
  rotY: number,
  stoneMat: THREE.MeshStandardMaterial,
  highFx: boolean,
): THREE.Group {
  const grp = new THREE.Group();
  grp.position.set(x, ARENA_SURFACE_Y + 0.14, z);
  grp.rotation.y = rotY;

  const body = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(1.38, 0.30, 0.52)), stoneMat);
  body.castShadow = highFx;
  body.receiveShadow = highFx;
  grp.add(body);

  const trimGeo = tracker.geo(new THREE.BoxGeometry(1.44, 0.06, 0.58));
  for (const ty of [-0.12, 0.12]) {
    const t = new THREE.Mesh(trimGeo, stoneMat);
    t.position.y = ty;
    grp.add(t);
  }

  const rosetteGeo = tracker.geo(new THREE.TorusGeometry(0.075, 0.024, 6, 12));
  for (let i = 0; i < 4; i += 1) {
    const ros = new THREE.Mesh(rosetteGeo, stoneMat);
    ros.position.set(-0.45 + i * 0.30, 0, 0.265);
    grp.add(ros);
  }

  return grp;
}

/**
 * Module 5: Clean Weathered Limestone Classical Debris, Sunlit Olive Hanging Ivy,
 * Slender Trailing Vine Tendrils, Creeping Roots, and Crevice Moss Tufts.
 * Contains ZERO dark spiky rubble artifacts!
 */
export function buildDebrisAndFoliage(
  tracker: TempleResourceTracker,
  mats: TempleSharedMaterials,
  textures: TempleTextureBundle,
  highFx: boolean,
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'TempleDebrisAndFoliage';

  const rand = mulberry32(99123);
  const dummy = new THREE.Object3D();
  const stoneMat = mats.ruinLimestone;

  const aoMat = tracker.mat(
    new THREE.MeshBasicMaterial({
      map: textures.contactAoDisc,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    }),
  );
  const aoGeo = tracker.geo(new THREE.PlaneGeometry(1, 1));
  const addAo = (x: number, z: number, sx: number, sz: number, rotY: number) => {
    const m = new THREE.Mesh(aoGeo, aoMat);
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = rotY;
    m.scale.set(sx, sz, 1);
    m.position.set(x, ARENA_SURFACE_Y + 0.003, z);
    m.renderOrder = 1;
    group.add(m);
  };

  // 1. 3 Carved Relief Stone Frieze Slabs resting at natural angles in foreground left/right
  const friezeSpecs: Array<[number, number, number]> = [
    [-4.35, 4.42, 0.34],
    [4.42, 4.38, -0.38],
    [-5.68, 3.85, 0.92],
  ];
  for (const [fx, fz, rotY] of friezeSpecs) {
    group.add(buildOrnamentalFriezeSlab(tracker, fx, fz, rotY, stoneMat, highFx));
    addAo(fx, fz, 1.82, 0.94, rotY);
  }

  // 2. 4 Snapped Pale Fluted Column Drums (unified weathered limestone matching upright columns!)
  const fallenDrums: Array<[number, number, number, number]> = [
    [-5.18, -3.55, 0.44, 1.15],
    [5.18, -3.52, -0.52, 1.05],
    [-5.88, 3.32, 0.92, 0.85],
    [6.15, 3.05, -1.08, 0.92],
  ];
  for (let i = 0; i < fallenDrums.length; i += 1) {
    const [dx, dz, rotY, len] = fallenDrums[i];
    const drumGeo = createFlutedShaftGeometry(tracker, 0.29, len, true, 12.1 + i * 2.3, highFx);
    const drum = new THREE.Mesh(drumGeo, stoneMat);
    drum.position.set(dx, ARENA_SURFACE_Y + 0.19, dz);
    drum.rotation.set(Math.PI / 2, 0, rotY);
    drum.castShadow = highFx;
    drum.receiveShadow = highFx;
    group.add(drum);
    addAo(dx, dz, len + 0.38, 0.84, rotY);
  }

  // 3. Clean Beveled Limestone Debris Blocks scattered around outer corners (strictly outside board!)
  const debrisCount = highFx ? 28 : 14;
  const slabShape = new THREE.Shape();
  slabShape.moveTo(-0.20, -0.13);
  slabShape.lineTo(0.22, -0.11);
  slabShape.lineTo(0.18, 0.14);
  slabShape.lineTo(-0.18, 0.13);
  slabShape.closePath();
  const slabGeo = tracker.geo(
    new THREE.ExtrudeGeometry(slabShape, {
      depth: 0.13,
      bevelEnabled: true,
      bevelThickness: 0.022,
      bevelSize: 0.022,
      bevelSegments: 1,
    }),
  );
  const debrisMesh = new THREE.InstancedMesh(slabGeo, stoneMat, debrisCount);
  debrisMesh.name = 'TempleDebrisInstanced';
  let placed = 0;
  let guard = 0;
  while (placed < debrisCount && guard < 360) {
    guard += 1;
    const x = (rand() - 0.5) * 14.0;
    const z = TEMPLE_REAR_CLIFF_Z + 0.18 + rand() * 8.4;
    if (Math.abs(x) < TEMPLE_SAFE_HALF_WIDTH && Math.abs(z) < TEMPLE_SAFE_HALF_DEPTH) continue;
    // Keep away from far edge cliffs so slabs stay cleanly grounded on the courtyard
    if (Math.abs(x) > 7.1 && z < 0.2) continue;
    dummy.position.set(x, ARENA_SURFACE_Y - 0.01, z);
    dummy.rotation.set(-Math.PI / 2 + (rand() - 0.5) * 0.2, rand() * Math.PI * 2, (rand() - 0.5) * 0.18);
    dummy.scale.set(0.62 + rand() * 0.95, 0.62 + rand() * 0.95, 0.52 + rand() * 0.78);
    dummy.updateMatrix();
    debrisMesh.setMatrixAt(placed, dummy.matrix);
    placed += 1;
  }
  debrisMesh.count = placed;
  debrisMesh.instanceMatrix.needsUpdate = true;
  group.add(debrisMesh);

  // 4. Slim, Natural Olive-Green Hanging Ivy Clusters hugging closely along arch piers & column shafts
  // (No bulky floating dark silhouettes in Night mode!)
  const ivyGeo = tracker.geo(new THREE.PlaneGeometry(0.36, 0.44));
  const ivyMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      map: textures.ivyLeafCluster,
      roughness: 0.68,
      metalness: 0.02,
      emissive: new THREE.Color('#1f2f16'),
      emissiveIntensity: 0.14,
      alphaTest: 0.38,
      side: THREE.DoubleSide,
    }),
  );

  interface IvySpot {
    x: number;
    y: number;
    z: number;
    rx: number;
    ry: number;
    rz: number;
    scale: number;
  }
  const ivySpots: IvySpot[] = [];

  // Hug closely against arch piers (x=+-6.64) and rear twin columns (x=+-6.06 / +-4.92)
  const drapeLines: Array<{ x: number; z: number; topY: number; drop: number; count: number; faceY: number }> = [
    { x: -6.64, z: -1.32, topY: 3.48, drop: 1.95, count: 7, faceY: Math.PI * 0.48 },
    { x: -6.64, z: 0.88, topY: 3.42, drop: 1.75, count: 6, faceY: Math.PI * 0.52 },
    { x: 6.64, z: -1.28, topY: 3.46, drop: 1.90, count: 7, faceY: -Math.PI * 0.48 },
    { x: 6.64, z: 0.88, topY: 3.40, drop: 1.70, count: 6, faceY: -Math.PI * 0.52 },
    { x: -6.02, z: -3.52, topY: 3.68, drop: 2.05, count: 7, faceY: 0.20 },
    { x: -4.92, z: -3.86, topY: 3.52, drop: 1.65, count: 5, faceY: 0.14 },
    { x: 6.02, z: -3.52, topY: 3.50, drop: 1.85, count: 6, faceY: -0.20 },
    { x: 4.92, z: -3.86, topY: 3.24, drop: 1.45, count: 5, faceY: -0.14 },
  ];

  for (const d of drapeLines) {
    const n = highFx ? d.count : Math.ceil(d.count * 0.55);
    for (let i = 0; i < n; i += 1) {
      const t = i / Math.max(1, n - 1);
      ivySpots.push({
        x: d.x + (rand() - 0.5) * 0.16,
        y: ARENA_SURFACE_Y + d.topY - t * d.drop,
        z: d.z + (rand() - 0.5) * 0.18,
        rx: (rand() - 0.5) * 0.18,
        ry: d.faceY + (rand() - 0.5) * 0.42,
        rz: (rand() - 0.5) * 0.18,
        scale: 0.46 + (1 - t * 0.48) * 0.34 + rand() * 0.16,
      });
    }
  }

  // Flat creeping corner ivy hugging outer corners & rear cliff seams
  const cornerCreep: Array<[number, number]> = [
    [-5.45, 3.68], [5.45, 3.68], [-5.45, -3.58], [5.45, -3.58],
    [-3.25, -3.76], [3.25, -3.76],
  ];
  for (const [cx, cz] of cornerCreep) {
    const count = highFx ? 3 : 2;
    for (let c = 0; c < count; c += 1) {
      ivySpots.push({
        x: cx + (rand() - 0.5) * 0.65,
        y: ARENA_SURFACE_Y + 0.022,
        z: cz + (rand() - 0.5) * 0.58,
        rx: -Math.PI / 2,
        ry: 0,
        rz: rand() * Math.PI * 2,
        scale: 0.58 + rand() * 0.36,
      });
    }
  }

  const ivyMesh = new THREE.InstancedMesh(ivyGeo, ivyMat, ivySpots.length);
  ivyMesh.name = 'TempleHangingIvyInstanced';
  for (let i = 0; i < ivySpots.length; i += 1) {
    const ip = ivySpots[i];
    dummy.position.set(ip.x, ip.y, ip.z);
    dummy.rotation.set(ip.rx, ip.ry, ip.rz);
    dummy.scale.setScalar(ip.scale);
    dummy.updateMatrix();
    ivyMesh.setMatrixAt(i, dummy.matrix);
    ivyMesh.setColorAt(i, IVY_LEAF_SHADES[i % IVY_LEAF_SHADES.length]);
  }
  ivyMesh.instanceMatrix.needsUpdate = true;
  if (ivyMesh.instanceColor) ivyMesh.instanceColor.needsUpdate = true;
  group.add(ivyMesh);

  // 5. Slim Natural Cascading Vine Strands hugging arch cornices & twin-column portals
  const tendrilGeo = tracker.geo(new THREE.PlaneGeometry(0.28, 1.18));
  const tendrilMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      map: textures.ivyTendril,
      roughness: 0.68,
      metalness: 0.02,
      emissive: new THREE.Color('#1f2f16'),
      emissiveIntensity: 0.14,
      alphaTest: 0.34,
      side: THREE.DoubleSide,
    }),
  );
  const tendrilSpots: Array<[number, number, number, number]> = [
    [-6.62, 2.96, -1.18, Math.PI * 0.48],
    [-6.62, 2.86, 0.74, Math.PI * 0.52],
    [-6.60, 3.10, -0.22, Math.PI * 0.50],
    [6.62, 2.94, -1.14, -Math.PI * 0.48],
    [6.62, 2.84, 0.78, -Math.PI * 0.52],
    [6.60, 3.06, -0.18, -Math.PI * 0.50],
    [-5.82, 3.12, -3.56, 0.22],
    [-5.02, 3.04, -3.76, 0.14],
    [5.82, 3.04, -3.56, -0.22],
    [5.02, 2.86, -3.76, -0.14],
  ];
  const tendrilMesh = new THREE.InstancedMesh(tendrilGeo, tendrilMat, tendrilSpots.length);
  tendrilMesh.name = 'TempleVineTendrilsInstanced';
  for (let i = 0; i < tendrilSpots.length; i += 1) {
    const [tx, ty, tz, ry] = tendrilSpots[i];
    dummy.position.set(tx, ARENA_SURFACE_Y + ty, tz);
    dummy.rotation.set(0, ry, (rand() - 0.5) * 0.10);
    dummy.scale.setScalar(0.82 + rand() * 0.28);
    dummy.updateMatrix();
    tendrilMesh.setMatrixAt(i, dummy.matrix);
    tendrilMesh.setColorAt(i, IVY_LEAF_SHADES[(i + 1) % IVY_LEAF_SHADES.length]);
  }
  tendrilMesh.instanceMatrix.needsUpdate = true;
  if (tendrilMesh.instanceColor) tendrilMesh.instanceColor.needsUpdate = true;
  group.add(tendrilMesh);

  // 6. Floor-Hugging Mossy Creeping Roots (pressed strictly flat at ARENA_SURFACE_Y + 0.008, muted #4A4234 + moss accents!)
  const rootMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#4A4234'),
      roughness: 0.94,
      metalness: 0.02,
    }),
  );
  const flatY = ARENA_SURFACE_Y + 0.008;
  const rootCurves: THREE.Vector3[][] = [
    [
      new THREE.Vector3(-5.82, flatY, 4.02),
      new THREE.Vector3(-5.45, flatY + 0.003, 3.82),
      new THREE.Vector3(-5.05, flatY + 0.006, 3.68),
      new THREE.Vector3(-4.58, flatY + 0.002, 3.62),
      new THREE.Vector3(-4.15, flatY, 3.66),
    ],
    [
      new THREE.Vector3(-5.58, flatY, 3.85),
      new THREE.Vector3(-5.26, flatY + 0.004, 3.56),
      new THREE.Vector3(-5.18, flatY + 0.002, 3.18),
      new THREE.Vector3(-5.02, flatY, 2.86),
    ],
    [
      new THREE.Vector3(5.68, flatY, 3.96),
      new THREE.Vector3(5.32, flatY + 0.004, 3.74),
      new THREE.Vector3(4.92, flatY + 0.002, 3.64),
    ],
  ];
  for (const pts of rootCurves) {
    const curve = new THREE.CatmullRomCurve3(pts);
    const tGeo = tracker.geo(new THREE.TubeGeometry(curve, 20, 0.015, 6, false));
    // Flatten tube vertically so roots hug the limestone floor like natural ground-creeping vines
    tGeo.scale(1, 0.55, 1);
    const rootMesh = new THREE.Mesh(tGeo, rootMat);
    rootMesh.position.y = flatY * 0.45;
    group.add(rootMesh);
  }

  // Tuck tiny sunlit green moss clusters right along the creeping roots
  const rootMossGeo = tracker.geo(new THREE.PlaneGeometry(0.32, 0.32));
  const rootMossSpots: Array<[number, number]> = [
    [-5.48, 3.82], [-5.08, 3.68], [-4.62, 3.63], [-5.24, 3.35], [5.32, 3.74],
  ];
  for (const [rx, rz] of rootMossSpots) {
    const rm = new THREE.Mesh(rootMossGeo, ivyMat);
    rm.rotation.set(-Math.PI / 2, 0, rand() * Math.PI * 2);
    rm.position.set(rx, ARENA_SURFACE_Y + 0.016, rz);
    group.add(rm);
  }

  // 7. Grounding Olive Moss & Grass Tufts tucked tightly around pillar bases, fallen drums, slabs & cliff rim stones
  const tuftGeo = tracker.geo(new THREE.PlaneGeometry(0.38, 0.24));
  const tuftMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      map: textures.mossTuft,
      roughness: 0.85,
      metalness: 0.02,
      emissive: new THREE.Color('#131b0e'),
      emissiveIntensity: 0.08,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
    }),
  );
  const tuftSpots: Array<[number, number]> = [
    // Around foreground carved frieze slabs & fallen column drums
    [-4.35, 4.42], [-4.85, 4.18], [-3.78, 4.30], [-5.88, 3.42], [-6.68, 3.85], [-6.95, 4.25],
    [4.42, 4.38], [4.95, 4.18], [3.82, 4.28], [6.15, 3.15], [6.68, 3.85], [6.95, 4.25],
    // Around side arches, braziers & outer cliff masonry rim
    [-6.65, -1.45], [-6.65, 0.95], [-7.55, -2.15], [-8.05, -0.65], [-8.65, 1.05], [-9.25, 2.75],
    [6.65, -1.45], [6.65, 0.95], [7.55, -2.15], [8.05, -0.65], [8.65, 1.05], [9.25, 2.75],
    // Around rear portals, fallen rear drums & balustrades
    [-5.45, -3.62], [-4.95, -3.95], [-3.65, -3.78], [-2.42, -3.88],
    [5.45, -3.62], [4.95, -3.95], [3.65, -3.78], [2.48, -3.88],
  ];
  const tuftMesh = new THREE.InstancedMesh(tuftGeo, tuftMat, tuftSpots.length * 2);
  tuftMesh.name = 'TempleMossTuftsInstanced';
  let ti = 0;
  for (const [tx, tz] of tuftSpots) {
    for (let k = 0; k < 2; k += 1) {
      dummy.position.set(tx + (rand() - 0.5) * 0.32, ARENA_SURFACE_Y + 0.10, tz + (rand() - 0.5) * 0.32);
      dummy.rotation.set(0, rand() * Math.PI, 0);
      dummy.scale.setScalar(0.74 + rand() * 0.50);
      dummy.updateMatrix();
      tuftMesh.setMatrixAt(ti, dummy.matrix);
      tuftMesh.setColorAt(ti, IVY_LEAF_SHADES[ti % IVY_LEAF_SHADES.length]);
      ti += 1;
    }
  }
  tuftMesh.instanceMatrix.needsUpdate = true;
  if (tuftMesh.instanceColor) tuftMesh.instanceColor.needsUpdate = true;
  group.add(tuftMesh);

  return group;
}
