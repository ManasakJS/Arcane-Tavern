import * as THREE from 'three';
import { ARENA_SURFACE_Y } from '../arenaSlotCoords';
import type { TempleTextureBundle } from '../templeProceduralTextures';
import {
  mulberry32,
  TEMPLE_BRAZIER_CORNERS,
  type TempleResourceTracker,
  type TempleSharedMaterials,
} from './types';

const DAY_BRAZIER_COLOR = new THREE.Color('#FFA85C');
// Desaturated warm golden-amber flame so brushed gold corners gleam warm gold instead of clipping neon orange!
const NIGHT_BRAZIER_COLOR = new THREE.Color('#FF9F4A');

export interface BrazierPropsRig {
  group: THREE.Group;
  update: (dt: number, elapsedTime: number, dayFactor: number) => void;
}

/**
 * Module 4: 4 Corner Carved Stone Braziers with Dark Charred Charcoal Mounds,
 * Deep Glowing #FF4500 Ember Crevices, Layered Centered Flame Sprites, Rising Sparks,
 * Soft Translucent Smoke Wisps, and Flickering Warm Dynamic PointLights.
 */
export function buildBrazierProps(
  tracker: TempleResourceTracker,
  mats: TempleSharedMaterials,
  textures: TempleTextureBundle,
  highFx: boolean,
): BrazierPropsRig {
  const group = new THREE.Group();
  group.name = 'TempleCornerBraziers';

  const emberBedMaterials: THREE.MeshStandardMaterial[] = [];
  const brazierLights: THREE.PointLight[] = [];

  // 1. Reusable sculpted pedestal + fluted fire bowl prefab
  const pedPts = [
    new THREE.Vector2(0.34, 0.0),
    new THREE.Vector2(0.32, 0.10),
    new THREE.Vector2(0.22, 0.16),
    new THREE.Vector2(0.20, 0.40),
    new THREE.Vector2(0.28, 0.46),
    new THREE.Vector2(0.38, 0.66),
    new THREE.Vector2(0.36, 0.72),
    new THREE.Vector2(0.28, 0.68),
  ];
  const bowlGeo = tracker.geo(new THREE.LatheGeometry(pedPts, 20));
  const rimGeo = tracker.geo(new THREE.TorusGeometry(0.355, 0.032, 8, 20));

  const emberCoreGeo = tracker.geo(
    new THREE.SphereGeometry(0.24, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.48),
  );
  emberCoreGeo.scale(1, 0.34, 1);

  const coalGeo = tracker.geo(new THREE.DodecahedronGeometry(0.068, 0));
  const coalMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#1c1614'),
      emissive: new THREE.Color('#420e02'),
      emissiveIntensity: 0.45,
      roughness: 0.95,
      metalness: 0.05,
    }),
  );
  const rand = mulberry32(4141);

  for (const corner of TEMPLE_BRAZIER_CORNERS) {
    const bowlGrp = new THREE.Group();
    bowlGrp.name = corner.name;
    bowlGrp.position.set(corner.x, ARENA_SURFACE_Y - 0.03, corner.z);

    const bowl = new THREE.Mesh(bowlGeo, mats.ruinLimestone);
    bowl.castShadow = highFx;
    bowl.receiveShadow = highFx;
    bowlGrp.add(bowl);

    const rim = new THREE.Mesh(rimGeo, mats.antiqueBronze);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.715;
    bowlGrp.add(rim);

    const emberMat = tracker.mat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#3b0a00'),
        emissive: new THREE.Color('#ff4500'),
        emissiveIntensity: 1.85,
        roughness: 0.85,
        toneMapped: false,
      }),
    );
    emberBedMaterials.push(emberMat);

    const emberCore = new THREE.Mesh(emberCoreGeo, emberMat);
    emberCore.position.set(0, 0.65, 0);
    bowlGrp.add(emberCore);

    // 11 irregular dark charred coal chunks piled inside bowl so #FF4500 crevices peek through
    for (let c = 0; c < 11; c += 1) {
      const ang = (c / 11) * Math.PI * 2 + (rand() - 0.5) * 0.45;
      const rad = c < 3 ? 0.05 + rand() * 0.05 : 0.11 + rand() * 0.095;
      const chunk = new THREE.Mesh(coalGeo, coalMat);
      chunk.position.set(
        Math.cos(ang) * rad,
        0.695 + (c < 3 ? 0.04 : 0.01) + rand() * 0.02,
        Math.sin(ang) * rad,
      );
      chunk.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
      chunk.scale.set(0.85 + rand() * 0.55, 0.55 + rand() * 0.45, 0.85 + rand() * 0.55);
      bowlGrp.add(chunk);
    }

    if (highFx) {
      // Softened radius & height so warm golden firelight bathes corner pillars/brackets without neon-orange hotspot clipping
      const light = new THREE.PointLight(DAY_BRAZIER_COLOR, 1.05, 5.4, 2.15);
      light.position.set(0, 1.14, 0);
      bowlGrp.add(light);
      brazierLights.push(light);
    }

    group.add(bowlGrp);
  }

  // 2. Centered Flame Tongues (AdditiveBlending)
  const flameCount = highFx ? 96 : 40;
  const flamePos = new Float32Array(flameCount * 3);
  const flameAges = new Float32Array(flameCount);
  const flameSeeds = new Float32Array(flameCount);
  const fRand = mulberry32(6123);
  for (let i = 0; i < flameCount; i += 1) {
    flameAges[i] = fRand();
    flameSeeds[i] = fRand();
  }
  const flameGeo = tracker.geo(new THREE.BufferGeometry());
  const flamePosAttr = new THREE.BufferAttribute(flamePos, 3);
  flamePosAttr.setUsage(THREE.DynamicDrawUsage);
  flameGeo.setAttribute('position', flamePosAttr);
  const flameMat = tracker.mat(
    new THREE.PointsMaterial({
      map: textures.flameTongue,
      color: new THREE.Color('#ffb84d'),
      size: highFx ? 0.40 : 0.32,
      transparent: true,
      opacity: 0.90,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    }),
  );
  const flamePts = new THREE.Points(flameGeo, flameMat);
  flamePts.name = 'BrazierFlameParticles';
  flamePts.frustumCulled = false;
  flamePts.renderOrder = 16;
  group.add(flamePts);

  // 3. Rising Glowing Ember Sparks
  const sparkCount = highFx ? 56 : 24;
  const sparkPos = new Float32Array(sparkCount * 3);
  const sparkAges = new Float32Array(sparkCount);
  const sparkSeeds = new Float32Array(sparkCount);
  const spRand = mulberry32(6777);
  for (let i = 0; i < sparkCount; i += 1) {
    sparkAges[i] = spRand();
    sparkSeeds[i] = spRand();
  }
  const sparkGeo = tracker.geo(new THREE.BufferGeometry());
  const sparkPosAttr = new THREE.BufferAttribute(sparkPos, 3);
  sparkPosAttr.setUsage(THREE.DynamicDrawUsage);
  sparkGeo.setAttribute('position', sparkPosAttr);
  const sparkMat = tracker.mat(
    new THREE.PointsMaterial({
      map: textures.particleDot,
      color: new THREE.Color('#ffd36e'),
      size: highFx ? 0.11 : 0.09,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    }),
  );
  const sparkPts = new THREE.Points(sparkGeo, sparkMat);
  sparkPts.name = 'BrazierSparkParticles';
  sparkPts.frustumCulled = false;
  sparkPts.renderOrder = 17;
  group.add(sparkPts);

  // 4. Soft Translucent Rising Smoke Wisps
  const smokeCount = highFx ? 40 : 16;
  const smokePos = new Float32Array(smokeCount * 3);
  const smokeAges = new Float32Array(smokeCount);
  const smokeSeeds = new Float32Array(smokeCount);
  const smRand = mulberry32(7291);
  for (let i = 0; i < smokeCount; i += 1) {
    smokeAges[i] = smRand();
    smokeSeeds[i] = smRand();
  }
  const smokeGeo = tracker.geo(new THREE.BufferGeometry());
  const smokePosAttr = new THREE.BufferAttribute(smokePos, 3);
  smokePosAttr.setUsage(THREE.DynamicDrawUsage);
  smokeGeo.setAttribute('position', smokePosAttr);
  const smokeMat = tracker.mat(
    new THREE.PointsMaterial({
      map: textures.smokePuff,
      color: new THREE.Color('#d8cfc6'),
      size: highFx ? 0.56 : 0.44,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
    }),
  );
  const smokePts = new THREE.Points(smokeGeo, smokeMat);
  smokePts.name = 'BrazierSmokeParticles';
  smokePts.frustumCulled = false;
  smokePts.renderOrder = 15;
  group.add(smokePts);

  const update = (dt: number, elapsedTime: number, dayFactor: number) => {
    // Flicker ember crevices & dynamic point lights (subtle Day 1.05 <-> warm golden Night 2.25 without corner blowout)
    const baseInt = THREE.MathUtils.lerp(2.25, 1.05, dayFactor);
    const emberInt = THREE.MathUtils.lerp(2.1, 1.30, dayFactor);
    for (let i = 0; i < emberBedMaterials.length; i += 1) {
      const flicker =
        0.86 +
        0.09 * Math.sin(elapsedTime * 8.5 + i * 1.7) +
        0.06 * Math.sin(elapsedTime * 15.2 + i * 3.1);
      emberBedMaterials[i].emissiveIntensity = emberInt * flicker;
      const light = brazierLights[i];
      if (light) {
        light.color.lerpColors(NIGHT_BRAZIER_COLOR, DAY_BRAZIER_COLOR, dayFactor);
        light.intensity = baseInt * flicker;
      }
    }

    // Centered flames strictly inside each bowl (r <= 0.105 at base, narrowing toward tip)
    const perBrazierFlame = Math.max(1, Math.floor(flameCount / TEMPLE_BRAZIER_CORNERS.length));
    for (let i = 0; i < flameCount; i += 1) {
      const corner = TEMPLE_BRAZIER_CORNERS[Math.floor(i / perBrazierFlame) % TEMPLE_BRAZIER_CORNERS.length];
      let age = flameAges[i] + dt * (1.15 + flameSeeds[i] * 0.85);
      if (age >= 1) age -= 1;
      flameAges[i] = age;

      const s = flameSeeds[i];
      const ang = elapsedTime * 3.2 + s * Math.PI * 2;
      const rad = (0.025 + (1 - age) * 0.08) * (0.45 + 0.55 * s);
      flamePos[i * 3] = corner.x + Math.cos(ang) * rad;
      flamePos[i * 3 + 1] = ARENA_SURFACE_Y + 0.69 + age * 0.62;
      flamePos[i * 3 + 2] = corner.z + Math.sin(ang) * rad;
    }
    flamePosAttr.needsUpdate = true;

    // Rising glowing ember sparks
    const perBrazierSpark = Math.max(1, Math.floor(sparkCount / TEMPLE_BRAZIER_CORNERS.length));
    for (let i = 0; i < sparkCount; i += 1) {
      const corner = TEMPLE_BRAZIER_CORNERS[Math.floor(i / perBrazierSpark) % TEMPLE_BRAZIER_CORNERS.length];
      let age = sparkAges[i] + dt * (0.72 + sparkSeeds[i] * 0.65);
      if (age >= 1) age -= 1;
      sparkAges[i] = age;

      const s = sparkSeeds[i];
      const ang = elapsedTime * 4.5 + s * Math.PI * 2;
      const rad = 0.04 + age * 0.16 * s;
      sparkPos[i * 3] = corner.x + Math.cos(ang) * rad + age * 0.14;
      sparkPos[i * 3 + 1] = ARENA_SURFACE_Y + 0.72 + age * 1.15;
      sparkPos[i * 3 + 2] = corner.z + Math.sin(ang) * rad;
    }
    sparkPosAttr.needsUpdate = true;

    // Translucent warm-gray smoke wisps
    const perBrazierSmoke = Math.max(1, Math.floor(smokeCount / TEMPLE_BRAZIER_CORNERS.length));
    for (let i = 0; i < smokeCount; i += 1) {
      const corner = TEMPLE_BRAZIER_CORNERS[Math.floor(i / perBrazierSmoke) % TEMPLE_BRAZIER_CORNERS.length];
      let age = smokeAges[i] + dt * (0.38 + smokeSeeds[i] * 0.22);
      if (age >= 1) age -= 1;
      smokeAges[i] = age;

      const s = smokeSeeds[i];
      smokePos[i * 3] = corner.x + age * 0.28 + Math.sin(elapsedTime * 1.4 + s * 12) * 0.08;
      smokePos[i * 3 + 1] = ARENA_SURFACE_Y + 1.18 + age * 1.15;
      smokePos[i * 3 + 2] = corner.z + Math.cos(elapsedTime * 1.1 + s * 10) * 0.07;
    }
    smokePosAttr.needsUpdate = true;
  };

  return { group, update };
}
