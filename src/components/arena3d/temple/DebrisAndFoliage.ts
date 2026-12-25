import * as THREE from 'three';
import { ARENA_SURFACE_Y } from '../arenaSlotCoords';
import type { TempleTextureBundle } from '../templeProceduralTextures';
import { createTemplePillarMaterials, type TemplePillarMaterials } from './TemplePillar';
import { createIvyMaterials, type IvyMaterials } from './IvyVineBuilder';
import { createTempleRuinsKit } from './TempleRuinsKit';
import { mulberry32, type TempleResourceTracker, type TempleSharedMaterials } from './types';
import type { TempleMaterialsThemeSpec } from './themes/types';
import { applyMaterialPatch } from './themes/surfaceShaders';

// Bright sunlit tint multipliers (instanceColor multiplies the already olive-painted leaf texture -> avoids double-darkening!)
const IVY_LEAF_SHADES = [
  new THREE.Color('#c2d69f'),
  new THREE.Color('#d4e4ae'),
  new THREE.Color('#b6cc92'),
  new THREE.Color('#ddeab8'),
];

/**
 * Module 5: Procedural Foreground Temple Ruins Kit (Fallen Fluted Column Drum,
 * 3-Medallion Frieze Beam, Low Cornice Fragment, Angular Rubble, Sand Grounding Decals),
 * Rear Twin-Column Hanging Ivy, Trailing Vine Tendrils, and Flat Creeping Roots.
 */
export function buildDebrisAndFoliage(
  tracker: TempleResourceTracker,
  _mats: TempleSharedMaterials,
  textures: TempleTextureBundle,
  highFx: boolean,
  sharedPillarMats?: TemplePillarMaterials,
  sharedIvyMats?: IvyMaterials,
  materialsSpec?: TempleMaterialsThemeSpec,
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'TempleDebrisAndFoliage';

  const rand = mulberry32(99123);
  const dummy = new THREE.Object3D();
  const pillarMats = sharedPillarMats ?? createTemplePillarMaterials(highFx, tracker);
  const ivyMats = sharedIvyMats ?? createIvyMaterials(tracker);

  // 1-3. Procedural Foreground Ruins Kit (replaces legacy fallen drums, bottom edge slab,
  //      hard-edged circular frieze beams, scattered flat debris blocks & dark AO discs)
  const ruinsKit = createTempleRuinsKit({
    seed: 409,
    highFx,
    materials: pillarMats,
    ivyMaterials: ivyMats,
    tracker,
  });
  group.add(ruinsKit);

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
  applyMaterialPatch(ivyMat, materialsSpec?.hangingIvy);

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

  // Hug closely against rear twin columns (x=+-6.02 / +-4.92); archways now own dedicated 3D vines in TempleArchway.ts
  const drapeLines: Array<{ x: number; z: number; topY: number; drop: number; count: number; faceY: number }> = [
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

  // Rear cliff corner creeping ivy only (foreground corners & frieze slabs kept clean of spiky grass!)
  const cornerCreep: Array<[number, number]> = [
    [-5.45, -3.58], [5.45, -3.58],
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

  // Note: Legacy foreground rootMossSpots & TempleMossTuftsInstanced removed; flat olive moss patches live in TempleCourtyardFloor.ts.

  return group;
}
