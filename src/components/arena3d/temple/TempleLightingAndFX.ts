import * as THREE from 'three';
import { ARENA_SURFACE_Y } from '../arenaSlotCoords';
import type { TempleTextureBundle } from '../templeProceduralTextures';
import { mulberry32, type TempleResourceTracker } from './types';

// Exact Day/Night palettes synchronized to temple_vista_day.jpeg (sun upper-left)
// & temple_vista_night.jpeg (full moon upper-left)!
const DAY_FOG_COLOR = new THREE.Color('#D8A98C');
const NIGHT_FOG_COLOR = new THREE.Color('#101A33');
const DAY_SUN_COLOR = new THREE.Color('#fff5e4');
const NIGHT_MOON_COLOR = new THREE.Color('#9BC4FF');
const DAY_HEMI_SKY = new THREE.Color('#a3d5ff');
const DAY_HEMI_GROUND = new THREE.Color('#6e6255');
const NIGHT_HEMI_SKY = new THREE.Color('#243B6E');
const NIGHT_HEMI_GROUND = new THREE.Color('#0D111C');
const DAY_AMBIENT_COLOR = new THREE.Color('#fff7eb');
const NIGHT_AMBIENT_COLOR = new THREE.Color('#1d2b4f');
const DAY_DUST_COLOR = new THREE.Color('#ffe8b0');
const NIGHT_SPARK_GOLD = new THREE.Color('#ffaa44');
const NIGHT_MOON_MOTE_BLUE = new THREE.Color('#99ccff');

export interface TempleLightingAndFxRig {
  group: THREE.Group;
  fog: THREE.FogExp2;
  update: (
    dt: number,
    elapsedTime: number,
    dayFactor: number,
    gemMaterials: THREE.MeshStandardMaterial[],
    gemGlowMaterials: THREE.MeshBasicMaterial[],
    inlaidGoldMaterial: THREE.MeshStandardMaterial,
  ) => void;
}

/**
 * Module 6: Synchronized Day/Night Lighting, FogExp2, Diagonal Upper-Left God Rays,
 * Golden Sun Dust / Blowing Autumn Leaves (Day), and Blue/Gold Arcane Fireflies (Night).
 */
export function buildTempleLightingAndFX(
  tracker: TempleResourceTracker,
  textures: TempleTextureBundle,
  highFx: boolean,
  initialDayFactor: number,
): TempleLightingAndFxRig {
  const group = new THREE.Group();
  group.name = 'TempleLightingAndFX';

  const fog = new THREE.FogExp2(
    initialDayFactor > 0.5 ? DAY_FOG_COLOR.getHex() : NIGHT_FOG_COLOR.getHex(),
    THREE.MathUtils.lerp(0.018, 0.012, initialDayFactor),
  );

  // 1. Hemisphere Light (crisp sky-blue shadow fill vs warm cream ground bounce)
  const hemiLight = new THREE.HemisphereLight(DAY_HEMI_SKY, DAY_HEMI_GROUND, 0.72);
  group.add(hemiLight);

  // 1b. Subtle AmbientLight (0.18 Day) so shadows retain depth without flattening contrast
  const ambientLight = new THREE.AmbientLight(DAY_AMBIENT_COLOR, 0.18);
  group.add(ambientLight);

  // 2. Main Directional Light (elevated Y ~8.6 in Day so left archway shadows stay compact & sunlit)
  const mainLight = new THREE.DirectionalLight(DAY_SUN_COLOR, 3.4);
  mainLight.position.set(-13.8, 8.6, -5.8);
  mainLight.target.position.set(0, 0, 0);
  if (highFx) {
    mainLight.castShadow = true;
    mainLight.shadow.mapSize.set(2048, 2048);
    mainLight.shadow.camera.near = 1;
    mainLight.shadow.camera.far = 34;
    mainLight.shadow.camera.left = -10.5;
    mainLight.shadow.camera.right = 10.5;
    mainLight.shadow.camera.top = 9.0;
    mainLight.shadow.camera.bottom = -9.0;
    mainLight.shadow.bias = -0.00045;
    mainLight.shadow.normalBias = 0.022;
  }
  group.add(mainLight);
  group.add(mainLight.target);

  // 2b. Subtle Night-only cool silver-blue moonlight grazing fill so bottom-left & bottom-right
  // foreground fluted columns retain crisp rim definition instead of crushing to near-black at Night.
  const nightForeRimLight = new THREE.DirectionalLight(new THREE.Color('#9AC6FF'), 0);
  nightForeRimLight.position.set(6.5, 5.4, 11.5);
  nightForeRimLight.target.position.set(0, 0.8, 2.6);
  group.add(nightForeRimLight);
  group.add(nightForeRimLight.target);

  // 3. Subtle Diagonal Volumetric Sunbeams (God Rays) streaming through upper-left ruined portal
  const godRayMaterials: THREE.MeshBasicMaterial[] = [];
  const godRayMeshes: THREE.Mesh[] = [];
  if (highFx) {
    const rayGeo = tracker.geo(new THREE.PlaneGeometry(2.8, 12.2));
    const rayConfigs: Array<[number, number, number, number]> = [
      [-5.1, 3.2, -2.5, -0.52],
      [-3.0, 3.7, -2.8, -0.50],
      [-6.1, 2.6, -0.3, -0.54],
    ];
    for (const [rx, ry, rz, rotZ] of rayConfigs) {
      const mat = tracker.mat(
        new THREE.MeshBasicMaterial({
          map: textures.particleDot,
          color: new THREE.Color('#ffe0a4'),
          transparent: true,
          opacity: 0.08,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
        }),
      );
      godRayMaterials.push(mat);
      const mesh = new THREE.Mesh(rayGeo, mat);
      mesh.position.set(rx, ry, rz);
      mesh.rotation.set(0.18, 0.32, rotZ);
      mesh.renderOrder = 14;
      godRayMeshes.push(mesh);
      group.add(mesh);
    }
  }

  // 4. Lightweight Atmospheric Particles (1 THREE.Points, 64 highFx / 36 lowFx):
  //    Day -> soft golden dust (#ffe8b0, opacity ~0.40) | Night -> orange-gold sparks (#ffaa44) & moonlight blue motes (#99ccff)
  //    Strictly placed around outer perimeter & archways (center board kept 100% clear for card readability).
  const ambientCount = highFx ? 64 : 36;
  const ambientPos = new Float32Array(ambientCount * 3);
  const ambientCol = new Float32Array(ambientCount * 3);
  const ambientBase = new Float32Array(ambientCount * 3);
  const ambientSeeds = new Float32Array(ambientCount);
  const ambientPhases = new Float32Array(ambientCount);
  const aRand = mulberry32(8411);

  for (let i = 0; i < ambientCount; i += 1) {
    let x = (i % 2 === 0 ? -1 : 1) * (5.9 + aRand() * 2.3);
    let z = -4.2 + aRand() * 9.4;
    for (let attempt = 0; attempt < 32; attempt += 1) {
      const cx = (aRand() - 0.5) * 16.8;
      const cz = -4.4 + aRand() * 9.8;
      // Exclude center playable marble board + 0.55u drift buffer so particles stay strictly outside card text!
      if (Math.abs(cx) > 5.75 || cz < -4.05 || cz > 4.15) {
        x = cx;
        z = cz;
        break;
      }
    }
    const y = ARENA_SURFACE_Y + 0.45 + aRand() * 3.5;
    ambientBase[i * 3] = x;
    ambientBase[i * 3 + 1] = y;
    ambientBase[i * 3 + 2] = z;
    ambientPos[i * 3] = x;
    ambientPos[i * 3 + 1] = y;
    ambientPos[i * 3 + 2] = z;
    ambientSeeds[i] = aRand();
    ambientPhases[i] = aRand() * Math.PI * 2;
  }

  const ambientGeo = tracker.geo(new THREE.BufferGeometry());
  const ambientPosAttr = new THREE.BufferAttribute(ambientPos, 3);
  const ambientColAttr = new THREE.BufferAttribute(ambientCol, 3);
  const ambientPhaseAttr = new THREE.BufferAttribute(ambientPhases, 1);
  ambientPosAttr.setUsage(THREE.DynamicDrawUsage);
  ambientColAttr.setUsage(THREE.DynamicDrawUsage);
  ambientGeo.setAttribute('position', ambientPosAttr);
  ambientGeo.setAttribute('color', ambientColAttr);
  ambientGeo.setAttribute('aTwinklePhase', ambientPhaseAttr);

  const particleUniforms = {
    uTime: { value: 0 },
    uDayFactor: { value: initialDayFactor },
  };

  const ambientMat = tracker.mat(
    new THREE.PointsMaterial({
      map: textures.particleDot,
      vertexColors: true,
      size: highFx ? 0.145 : 0.125,
      transparent: true,
      opacity: THREE.MathUtils.lerp(0.82, 0.40, initialDayFactor),
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    }),
  );
  ambientMat.customProgramCacheKey = () => 'temple-atmospheric-twinkle-points';
  ambientMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = particleUniforms.uTime;
    shader.uniforms.uDayFactor = particleUniforms.uDayFactor;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute float aTwinklePhase;
varying float vTwinklePhase;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vTwinklePhase = aTwinklePhase;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uTime;
uniform float uDayFactor;
varying float vTwinklePhase;`,
      )
      .replace(
        '#include <opaque_fragment>',
        `float nightTwinkle = 0.52 + 0.48 * sin(uTime * 2.1 + vTwinklePhase);
diffuseColor.a *= mix(nightTwinkle, 1.0, uDayFactor);
#include <opaque_fragment>`,
      );
  };
  const ambientPts = new THREE.Points(ambientGeo, ambientMat);
  ambientPts.name = 'TempleAmbientParticles';
  ambientPts.frustumCulled = false;
  ambientPts.renderOrder = 13;
  group.add(ambientPts);

  // 5. Occasional Warm Golden Autumn Leaves drifting gently across the outer ruins (Day only)
  const leafCount = highFx ? 20 : 10;
  const leafPos = new Float32Array(leafCount * 3);
  const leafSeeds = new Float32Array(leafCount);
  const lRand = mulberry32(9511);
  for (let i = 0; i < leafCount; i += 1) {
    const outerRear = i % 3 === 0;
    const leftSide = i % 2 === 0;
    leafPos[i * 3] = outerRear ? (lRand() - 0.5) * 14.0 : (leftSide ? -1 : 1) * (5.6 + lRand() * 3.0);
    leafPos[i * 3 + 1] = ARENA_SURFACE_Y + 0.8 + lRand() * 3.8;
    leafPos[i * 3 + 2] = outerRear ? -4.2 + lRand() * 0.9 : -3.4 + lRand() * 8.2;
    leafSeeds[i] = lRand();
  }

  const leafGeo = tracker.geo(new THREE.BufferGeometry());
  const leafPosAttr = new THREE.BufferAttribute(leafPos, 3);
  leafPosAttr.setUsage(THREE.DynamicDrawUsage);
  leafGeo.setAttribute('position', leafPosAttr);

  const leafMat = tracker.mat(
    new THREE.PointsMaterial({
      map: textures.autumnLeaf,
      size: highFx ? 0.22 : 0.18,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    }),
  );
  const leafPts = new THREE.Points(leafGeo, leafMat);
  leafPts.name = 'TempleAutumnLeaves';
  leafPts.frustumCulled = false;
  leafPts.renderOrder = 14;
  group.add(leafPts);

  const tmpColor = new THREE.Color();
  let lastColorDayFactor = -1;

  const update = (
    dt: number,
    elapsedTime: number,
    dayFactor: number,
    gemMaterials: THREE.MeshStandardMaterial[],
    gemGlowMaterials: THREE.MeshBasicMaterial[],
    inlaidGoldMaterial: THREE.MeshStandardMaterial,
  ) => {
    // FogExp2
    fog.color.lerpColors(NIGHT_FOG_COLOR, DAY_FOG_COLOR, dayFactor);
    fog.density = THREE.MathUtils.lerp(0.018, 0.012, dayFactor);

    // DirectionalLight: elevated Day sun (#fff5e4, intensity 3.4, Y=8.6) <-> crisp Night moon (#9BC4FF)
    mainLight.color.lerpColors(NIGHT_MOON_COLOR, DAY_SUN_COLOR, dayFactor);
    mainLight.intensity = THREE.MathUtils.lerp(1.42, 3.4, dayFactor);
    mainLight.position.set(
      THREE.MathUtils.lerp(-11.8, -13.8, dayFactor),
      THREE.MathUtils.lerp(8.6, 8.6, dayFactor),
      THREE.MathUtils.lerp(-7.2, -5.8, dayFactor),
    );

    // HemisphereLight & AmbientLight: deeper Night atmosphere (-18% Night intensity so outer courtyard
    // & foreground soften darkly while center moonlight & boosted corner braziers hold strong contrast)
    hemiLight.color.lerpColors(NIGHT_HEMI_SKY, DAY_HEMI_SKY, dayFactor);
    hemiLight.groundColor.lerpColors(NIGHT_HEMI_GROUND, DAY_HEMI_GROUND, dayFactor);
    hemiLight.intensity = THREE.MathUtils.lerp(0.41, 0.72, dayFactor);
    ambientLight.color.lerpColors(NIGHT_AMBIENT_COLOR, DAY_AMBIENT_COLOR, dayFactor);
    ambientLight.intensity = THREE.MathUtils.lerp(0.115, 0.18, dayFactor);
    nightForeRimLight.intensity = THREE.MathUtils.lerp(0.42, 0.0, dayFactor);

    // Central Elemental Runes (emissiveIntensity: 0.7 Day <-> 1.8 Night) & Soft Inner Glow Halos
    const gemEmissive = THREE.MathUtils.lerp(1.8, 0.7, dayFactor);
    const haloOpacity = THREE.MathUtils.lerp(0.46, 0.22, dayFactor);
    for (let i = 0; i < gemMaterials.length; i += 1) {
      const pulse = 0.93 + 0.07 * Math.sin(elapsedTime * 2.1 + i * 1.1);
      gemMaterials[i].emissiveIntensity = gemEmissive * pulse;
      const halo = gemGlowMaterials[i];
      if (halo) {
        halo.opacity = haloOpacity * pulse;
      }
    }

    // Strictly controlled metallic astrolabe gleam (0.02 Day <-> 0.09 Night) — lets real specular catchlights shine without orange blowout
    inlaidGoldMaterial.emissiveIntensity = THREE.MathUtils.lerp(0.09, 0.02, dayFactor);

    // God Rays & Autumn Leaves (Day only — hide meshes completely at night to skip overdraw & draw calls)
    const showDayFx = dayFactor > 0.02;
    for (let i = 0; i < godRayMaterials.length; i += 1) {
      const shimmer = 0.85 + 0.15 * Math.sin(elapsedTime * 0.7 + i * 1.3);
      godRayMaterials[i].opacity = dayFactor * 0.06 * shimmer;
      if (godRayMeshes[i]) godRayMeshes[i].visible = showDayFx;
    }
    leafMat.opacity = dayFactor * 0.78;
    leafPts.visible = showDayFx;

    // Ambient Dust / Night Sparks & Moonlight Motes (zero per-frame color buffer upload when static!)
    particleUniforms.uTime.value = elapsedTime;
    particleUniforms.uDayFactor.value = dayFactor;
    const updateColors = Math.abs(dayFactor - lastColorDayFactor) > 0.0005;
    for (let i = 0; i < ambientCount; i += 1) {
      const s = ambientSeeds[i];
      ambientPos[i * 3] = ambientBase[i * 3] + Math.sin(elapsedTime * (0.30 + s * 0.25) + s * 20) * 0.48;
      ambientPos[i * 3 + 1] = ambientBase[i * 3 + 1] + Math.sin(elapsedTime * (0.38 + s * 0.32) + s * 14) * 0.30;
      ambientPos[i * 3 + 2] = ambientBase[i * 3 + 2] + Math.cos(elapsedTime * (0.26 + s * 0.22) + s * 17) * 0.40;

      if (updateColors) {
        const nightTarget = i % 2 === 0 ? NIGHT_SPARK_GOLD : NIGHT_MOON_MOTE_BLUE;
        tmpColor.lerpColors(nightTarget, DAY_DUST_COLOR, dayFactor);
        const boost = THREE.MathUtils.lerp(1.38, 0.96, dayFactor);
        ambientCol[i * 3] = tmpColor.r * boost;
        ambientCol[i * 3 + 1] = tmpColor.g * boost;
        ambientCol[i * 3 + 2] = tmpColor.b * boost;
      }
    }
    ambientPosAttr.needsUpdate = true;
    if (updateColors) {
      ambientColAttr.needsUpdate = true;
      lastColorDayFactor = dayFactor;
    }
    // Day: soft golden dust opacity ~0.40 (0.35-0.45) | Night: crisp additive sparks & moonlight motes
    ambientMat.opacity = THREE.MathUtils.lerp(0.82, 0.40, dayFactor);

    // Drifting autumn leaves kept along outer ruins & rear cliff (Day only, zero center board clutter)
    if (showDayFx) {
      for (let i = 0; i < leafCount; i += 1) {
        const s = leafSeeds[i];
        let x = leafPos[i * 3] + dt * (0.68 + s * 0.48);
        let y = leafPos[i * 3 + 1] - dt * (0.24 + s * 0.18) + Math.sin(elapsedTime * 2.2 + s * 15) * dt * 0.28;
        let z = leafPos[i * 3 + 2] + Math.cos(elapsedTime * 1.6 + s * 11) * dt * 0.22;
        if (x > 8.8 || y < ARENA_SURFACE_Y + 0.25) {
          const outerRear = i % 3 === 0;
          x = outerRear ? -7.8 - s * 1.2 : (i % 2 === 0 ? -8.6 + s * 2.2 : 5.6 + s * 2.2);
          y = ARENA_SURFACE_Y + 2.4 + s * 2.4;
          z = outerRear ? -4.15 + s * 0.75 : -3.2 + s * 7.6;
        }
        leafPos[i * 3] = x;
        leafPos[i * 3 + 1] = y;
        leafPos[i * 3 + 2] = z;
      }
      leafPosAttr.needsUpdate = true;
    }
  };

  return { group, fog, update };
}
