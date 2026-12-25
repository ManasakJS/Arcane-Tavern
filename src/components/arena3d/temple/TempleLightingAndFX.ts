import * as THREE from 'three';
import { ARENA_SURFACE_Y } from '../arenaSlotCoords';
import type { TempleTextureBundle } from '../templeProceduralTextures';
import { mulberry32, type TempleResourceTracker } from './types';
import type { TempleLightingThemeSpec, TempleParticlesThemeSpec } from './themes/types';

function createSnowflakeTexture(tracker: TempleResourceTracker): THREE.Texture {
  if (
    typeof document === 'undefined' ||
    (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent))
  ) {
    const tex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tracker.tex(tex);
  }
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size * 0.5;
    const grad = ctx.createRadialGradient(half, half, 1, half, half, half * 0.9);
    grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
    grad.addColorStop(0.38, 'rgba(236, 248, 255, 0.92)');
    grad.addColorStop(0.72, 'rgba(205, 232, 255, 0.35)');
    grad.addColorStop(1.0, 'rgba(205, 232, 255, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tracker.tex(tex);
}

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
  lightingSpec?: TempleLightingThemeSpec,
  particlesSpec?: TempleParticlesThemeSpec,
  cinematic = highFx,
): TempleLightingAndFxRig {
  const group = new THREE.Group();
  group.name = 'TempleLightingAndFX';

  const dayFogColor = lightingSpec ? new THREE.Color(lightingSpec.dayFogColor) : DAY_FOG_COLOR;
  const nightFogColor = lightingSpec ? new THREE.Color(lightingSpec.nightFogColor) : NIGHT_FOG_COLOR;
  const dayFogDensity = lightingSpec?.dayFogDensity ?? 0.012;
  const nightFogDensity = lightingSpec?.nightFogDensity ?? 0.018;
  const daySunColor = lightingSpec ? new THREE.Color(lightingSpec.daySunColor) : DAY_SUN_COLOR;
  const nightMoonColor = lightingSpec ? new THREE.Color(lightingSpec.nightMoonColor) : NIGHT_MOON_COLOR;
  const daySunIntensity = lightingSpec?.daySunIntensity ?? 3.4;
  const nightMoonIntensity = lightingSpec?.nightMoonIntensity ?? 1.42;
  const dayHemiSky = lightingSpec ? new THREE.Color(lightingSpec.dayHemiSky) : DAY_HEMI_SKY;
  const dayHemiGround = lightingSpec ? new THREE.Color(lightingSpec.dayHemiGround) : DAY_HEMI_GROUND;
  const nightHemiSky = lightingSpec ? new THREE.Color(lightingSpec.nightHemiSky) : NIGHT_HEMI_SKY;
  const nightHemiGround = lightingSpec ? new THREE.Color(lightingSpec.nightHemiGround) : NIGHT_HEMI_GROUND;
  const dayHemiIntensity = lightingSpec?.dayHemiIntensity ?? 0.72;
  const nightHemiIntensity = lightingSpec?.nightHemiIntensity ?? 0.41;
  const dayAmbientColor = lightingSpec ? new THREE.Color(lightingSpec.dayAmbientColor) : DAY_AMBIENT_COLOR;
  const nightAmbientColor = lightingSpec ? new THREE.Color(lightingSpec.nightAmbientColor) : NIGHT_AMBIENT_COLOR;
  const dayAmbientIntensity = lightingSpec?.dayAmbientIntensity ?? 0.18;
  const nightAmbientIntensity = lightingSpec?.nightAmbientIntensity ?? 0.115;
  const nightForeRimColor = lightingSpec ? new THREE.Color(lightingSpec.nightForeRimColor) : new THREE.Color('#9AC6FF');
  const nightForeRimIntensity = lightingSpec?.nightForeRimIntensity ?? 0.42;
  const godRayColor = lightingSpec ? new THREE.Color(lightingSpec.godRayColor) : new THREE.Color('#ffe0a4');
  const godRayOpacity = lightingSpec?.godRayOpacity ?? 0.06;
  const showGodRays = lightingSpec?.showGodRays ?? true;

  const ambientDayColor = particlesSpec ? new THREE.Color(particlesSpec.ambientDayColor) : DAY_DUST_COLOR;
  const ambientNightColorA = particlesSpec ? new THREE.Color(particlesSpec.ambientNightColorA) : NIGHT_SPARK_GOLD;
  const ambientNightColorB = particlesSpec ? new THREE.Color(particlesSpec.ambientNightColorB) : NIGHT_MOON_MOTE_BLUE;
  const ambientDayOpacity = particlesSpec?.ambientDayOpacity ?? 0.40;
  const ambientNightOpacity = particlesSpec?.ambientNightOpacity ?? 0.82;
  const ambientSizeScale = particlesSpec?.ambientSizeScale ?? 1.0;

  const fallingMode = particlesSpec?.fallingMode ?? 'autumn_leaves';
  const fallingDayOnly = particlesSpec?.fallingDayOnly ?? true;
  const fallingColorDay = particlesSpec?.fallingColorDay ? new THREE.Color(particlesSpec.fallingColorDay) : new THREE.Color('#ffffff');
  const fallingColorNight = particlesSpec?.fallingColorNight ? new THREE.Color(particlesSpec.fallingColorNight) : new THREE.Color('#cfe8ff');
  const fallingSpeed = particlesSpec?.fallingSpeed ?? 1.0;

  const fog = new THREE.FogExp2(
    initialDayFactor > 0.5 ? dayFogColor.getHex() : nightFogColor.getHex(),
    THREE.MathUtils.lerp(nightFogDensity, dayFogDensity, initialDayFactor),
  );

  // 1. Hemisphere Light (crisp sky-blue shadow fill vs warm cream ground bounce)
  const hemiLight = new THREE.HemisphereLight(dayHemiSky, dayHemiGround, dayHemiIntensity);
  group.add(hemiLight);

  // 1b. Subtle AmbientLight so shadows retain depth without flattening contrast
  const ambientLight = new THREE.AmbientLight(dayAmbientColor, dayAmbientIntensity);
  group.add(ambientLight);

  // 2. Main Directional Light (elevated Y ~8.6 in Day so left archway shadows stay compact & sunlit)
  const mainLight = new THREE.DirectionalLight(daySunColor, daySunIntensity);
  mainLight.position.set(-13.8, 8.6, -5.8);
  mainLight.target.position.set(0, 0, 0);
  if (highFx) {
    // Option A shadow tiering: 1024px in Balanced (~4x fewer shadow texels), full 2048px in Cinematic
    const shadowSize = cinematic ? 2048 : 1024;
    mainLight.castShadow = true;
    mainLight.shadow.mapSize.set(shadowSize, shadowSize);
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

  // 2b. Subtle Night-only cool silver-blue moonlight grazing fill so foreground columns keep rim definition
  const nightForeRimLight = new THREE.DirectionalLight(nightForeRimColor, 0);
  nightForeRimLight.position.set(6.5, 5.4, 11.5);
  nightForeRimLight.target.position.set(0, 0.8, 2.6);
  group.add(nightForeRimLight);
  group.add(nightForeRimLight.target);

  // 3. Subtle Diagonal Volumetric Sunbeams (God Rays) streaming through upper-left ruined portal
  const godRayMaterials: THREE.MeshBasicMaterial[] = [];
  const godRayMeshes: THREE.Mesh[] = [];
  if (highFx && showGodRays) {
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
          color: godRayColor.clone(),
          transparent: true,
          opacity: godRayOpacity,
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
    ambientPos[i * 3] = x;
    ambientPos[i * 3 + 1] = y;
    ambientPos[i * 3 + 2] = z;
    ambientSeeds[i] = aRand();
    ambientPhases[i] = aRand() * Math.PI * 2;
  }

  const ambientGeo = tracker.geo(new THREE.BufferGeometry());
  const ambientPosAttr = new THREE.BufferAttribute(ambientPos, 3);
  const ambientColAttr = new THREE.BufferAttribute(ambientCol, 3);
  const ambientSeedAttr = new THREE.BufferAttribute(ambientSeeds, 1);
  const ambientPhaseAttr = new THREE.BufferAttribute(ambientPhases, 1);
  // Position & seed buffers are 100% static: drift + twinkle run entirely in the GPU vertex/fragment shader
  ambientColAttr.setUsage(THREE.DynamicDrawUsage);
  ambientGeo.setAttribute('position', ambientPosAttr);
  ambientGeo.setAttribute('color', ambientColAttr);
  ambientGeo.setAttribute('aSeed', ambientSeedAttr);
  ambientGeo.setAttribute('aTwinklePhase', ambientPhaseAttr);

  const particleUniforms = {
    uTime: { value: 0 },
    uDayFactor: { value: initialDayFactor },
  };

  const ambientMat = tracker.mat(
    new THREE.PointsMaterial({
      map: textures.particleDot,
      vertexColors: true,
      size: (highFx ? 0.145 : 0.125) * ambientSizeScale,
      transparent: true,
      opacity: THREE.MathUtils.lerp(ambientNightOpacity, ambientDayOpacity, initialDayFactor),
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
uniform float uTime;
attribute float aSeed;
attribute float aTwinklePhase;
varying float vTwinklePhase;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vTwinklePhase = aTwinklePhase;
transformed.x += sin(uTime * (0.30 + aSeed * 0.25) + aSeed * 20.0) * 0.48;
transformed.y += sin(uTime * (0.38 + aSeed * 0.32) + aSeed * 14.0) * 0.30;
transformed.z += cos(uTime * (0.26 + aSeed * 0.22) + aSeed * 17.0) * 0.40;`,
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
  ambientPts.userData.gpuParticleUniforms = particleUniforms;
  ambientPts.frustumCulled = false;
  ambientPts.renderOrder = 13;
  group.add(ambientPts);

  // 5. Seasonal Falling Elements (Default: Warm Golden Autumn Leaves Day-only | Winter: Multi-Depth Gentle Snowfall Day & Night)
  const leafCount =
    fallingMode === 'none'
      ? 0
      : highFx
        ? (particlesSpec?.fallingCountHigh ?? (fallingMode === 'snowfall' ? 420 : 20))
        : (particlesSpec?.fallingCountLow ?? (fallingMode === 'snowfall' ? 220 : 10));
  const leafPos = new Float32Array(leafCount * 3);
  const leafSeeds = new Float32Array(leafCount);
  const flakeSizes = new Float32Array(leafCount);
  const lRand = mulberry32(fallingMode === 'snowfall' ? 12257 : 9511);

  for (let i = 0; i < leafCount; i += 1) {
    if (fallingMode === 'snowfall') {
      // Multi-depth snow volume covering foreground, midground flanks, and deep alpine backdrop
      const depthBand = i % 10;
      let sx: number;
      let sz: number;
      if (depthBand < 4) {
        // Flanks & archway corridors (dense framing around the board edges)
        sx = (i % 2 === 0 ? -1 : 1) * (4.6 + lRand() * 6.4);
        sz = -5.6 + lRand() * 13.8;
      } else if (depthBand < 7) {
        // Deep scenic backdrop behind the rear balustrade & columns
        sx = (lRand() - 0.5) * 21.0;
        sz = -9.6 + lRand() * 5.6;
      } else {
        // Soft foreground & gentle high-altitude veil across the arena
        sx = (lRand() - 0.5) * 18.5;
        sz = -2.2 + lRand() * 10.8;
      }
      leafPos[i * 3] = sx;
      leafPos[i * 3 + 1] = ARENA_SURFACE_Y + 0.15 + lRand() * 8.4;
      leafPos[i * 3 + 2] = sz;
      // Mix small crisp snow dust (0.65x) and medium soft floating flakes (1.40x)
      flakeSizes[i] = 0.65 + Math.pow(lRand(), 1.35) * 0.78;
    } else {
      const outerRear = i % 3 === 0;
      const leftSide = i % 2 === 0;
      leafPos[i * 3] = outerRear ? (lRand() - 0.5) * 14.0 : (leftSide ? -1 : 1) * (5.6 + lRand() * 3.0);
      leafPos[i * 3 + 1] = ARENA_SURFACE_Y + 0.8 + lRand() * 3.8;
      leafPos[i * 3 + 2] = outerRear ? -4.2 + lRand() * 0.9 : -3.4 + lRand() * 8.2;
      flakeSizes[i] = 1.0;
    }
    leafSeeds[i] = lRand();
  }

  let leafPosAttr: THREE.BufferAttribute | null = null;
  let leafMat: THREE.PointsMaterial | null = null;
  let leafPts: THREE.Points | null = null;
  const snowUniforms = {
    uSnowTime: { value: 0 },
    uSnowSpeed: { value: fallingSpeed },
    uMinY: { value: ARENA_SURFACE_Y + 0.05 },
    uSpanY: { value: 8.5 },
  };

  if (leafCount > 0) {
    const leafGeo = tracker.geo(new THREE.BufferGeometry());
    leafPosAttr = new THREE.BufferAttribute(leafPos, 3);
    const isSnow = fallingMode === 'snowfall';
    if (!isSnow) {
      leafPosAttr.setUsage(THREE.DynamicDrawUsage);
    }
    leafGeo.setAttribute('position', leafPosAttr);

    const fallingTex = isSnow ? createSnowflakeTexture(tracker) : textures.autumnLeaf;
    leafMat = tracker.mat(
      new THREE.PointsMaterial({
        map: fallingTex,
        color: isSnow
          ? new THREE.Color().lerpColors(fallingColorNight, fallingColorDay, initialDayFactor)
          : new THREE.Color('#ffffff'),
        size: highFx
          ? (particlesSpec?.fallingSizeHigh ?? (isSnow ? 0.145 : 0.22))
          : (particlesSpec?.fallingSizeLow ?? (isSnow ? 0.13 : 0.18)),
        transparent: true,
        opacity: isSnow ? THREE.MathUtils.lerp(0.64, 0.58, initialDayFactor) : 0.78,
        depthWrite: false,
      }),
    );
    if (isSnow) {
      leafGeo.setAttribute('aFlakeSize', new THREE.BufferAttribute(flakeSizes, 1));
      leafGeo.setAttribute('aSnowSeed', new THREE.BufferAttribute(leafSeeds, 1));
      leafMat.customProgramCacheKey = () => 'temple-snowfall-gpu-motion';
      leafMat.onBeforeCompile = (shader) => {
        shader.uniforms.uSnowTime = snowUniforms.uSnowTime;
        shader.uniforms.uSnowSpeed = snowUniforms.uSnowSpeed;
        shader.uniforms.uMinY = snowUniforms.uMinY;
        shader.uniforms.uSpanY = snowUniforms.uSpanY;
        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            `#include <common>
uniform float uSnowTime;
uniform float uSnowSpeed;
uniform float uMinY;
uniform float uSpanY;
attribute float aFlakeSize;
attribute float aSnowSeed;`,
          )
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
{
  float fallSpeed = (0.48 + aSnowSeed * 0.42) * uSnowSpeed;
  float yRel = transformed.y - uMinY;
  transformed.y = uMinY + mod(mod(yRel - uSnowTime * fallSpeed, uSpanY) + uSpanY, uSpanY);
  float driftFreq = 0.65 + aSnowSeed * 0.55;
  transformed.x += sin(uSnowTime * driftFreq + aSnowSeed * 23.0) * 0.65;
  transformed.z += cos(uSnowTime * (0.52 + aSnowSeed * 0.38) + aSnowSeed * 17.0) * 0.42;
}`,
          )
          .replace(
            'gl_PointSize = size;',
            'gl_PointSize = size * aFlakeSize;',
          );
      };
    }
    leafPts = new THREE.Points(leafGeo, leafMat);
    leafPts.name = isSnow ? 'TempleSnowfall' : 'TempleAutumnLeaves';
    if (isSnow) {
      leafPts.userData.gpuSnowUniforms = snowUniforms;
    }
    leafPts.frustumCulled = false;
    leafPts.renderOrder = 14;
    group.add(leafPts);
  }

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
    fog.color.lerpColors(nightFogColor, dayFogColor, dayFactor);
    fog.density = THREE.MathUtils.lerp(nightFogDensity, dayFogDensity, dayFactor);

    // DirectionalLight
    mainLight.color.lerpColors(nightMoonColor, daySunColor, dayFactor);
    mainLight.intensity = THREE.MathUtils.lerp(nightMoonIntensity, daySunIntensity, dayFactor);
    mainLight.position.set(
      THREE.MathUtils.lerp(-11.8, -13.8, dayFactor),
      THREE.MathUtils.lerp(8.6, 8.6, dayFactor),
      THREE.MathUtils.lerp(-7.2, -5.8, dayFactor),
    );

    // HemisphereLight & AmbientLight
    hemiLight.color.lerpColors(nightHemiSky, dayHemiSky, dayFactor);
    hemiLight.groundColor.lerpColors(nightHemiGround, dayHemiGround, dayFactor);
    hemiLight.intensity = THREE.MathUtils.lerp(nightHemiIntensity, dayHemiIntensity, dayFactor);
    ambientLight.color.lerpColors(nightAmbientColor, dayAmbientColor, dayFactor);
    ambientLight.intensity = THREE.MathUtils.lerp(nightAmbientIntensity, dayAmbientIntensity, dayFactor);
    nightForeRimLight.intensity = THREE.MathUtils.lerp(nightForeRimIntensity, 0.0, dayFactor);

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

    // Strictly controlled metallic astrolabe gleam (0.02 Day <-> 0.09 Night)
    inlaidGoldMaterial.emissiveIntensity = THREE.MathUtils.lerp(0.09, 0.02, dayFactor);

    // God Rays (Day only — hide completely at night to skip overdraw & draw calls)
    const showDayFx = dayFactor > 0.02;
    for (let i = 0; i < godRayMaterials.length; i += 1) {
      const shimmer = 0.85 + 0.15 * Math.sin(elapsedTime * 0.7 + i * 1.3);
      godRayMaterials[i].opacity = dayFactor * godRayOpacity * shimmer;
      if (godRayMeshes[i]) godRayMeshes[i].visible = showDayFx;
    }

    // Ambient Dust / Night Sparks & Moonlight Motes (100% GPU drift/twinkle — zero per-frame buffer upload!)
    particleUniforms.uTime.value = elapsedTime;
    particleUniforms.uDayFactor.value = dayFactor;
    const updateColors = Math.abs(dayFactor - lastColorDayFactor) > 0.0005;
    if (updateColors) {
      for (let i = 0; i < ambientCount; i += 1) {
        const nightTarget = i % 2 === 0 ? ambientNightColorA : ambientNightColorB;
        tmpColor.lerpColors(nightTarget, ambientDayColor, dayFactor);
        const boost = THREE.MathUtils.lerp(1.38, 0.96, dayFactor);
        ambientCol[i * 3] = tmpColor.r * boost;
        ambientCol[i * 3 + 1] = tmpColor.g * boost;
        ambientCol[i * 3 + 2] = tmpColor.b * boost;
      }
      ambientColAttr.needsUpdate = true;
      lastColorDayFactor = dayFactor;
    }
    ambientMat.opacity = THREE.MathUtils.lerp(ambientNightOpacity, ambientDayOpacity, dayFactor);

    // Falling Elements (Snowfall runs 100% on GPU vertex shader — zero CPU loop or GPU upload at 60Hz!)
    if (leafPts && leafMat && leafPosAttr) {
      const showFalling = !fallingDayOnly || showDayFx;
      leafPts.visible = showFalling;
      if (fallingMode === 'snowfall') {
        // Soft non-intrusive opacity (0.58 Day <-> 0.64 Night) so card text & UI remain razor sharp
        leafMat.opacity = THREE.MathUtils.lerp(0.64, 0.58, dayFactor);
        leafMat.color.lerpColors(fallingColorNight, fallingColorDay, dayFactor);
        if (showFalling) {
          snowUniforms.uSnowTime.value = elapsedTime;
        }
      } else {
        leafMat.opacity = dayFactor * 0.78;
        if (showFalling) {
          for (let i = 0; i < leafCount; i += 1) {
            const s = leafSeeds[i];
            let x = leafPos[i * 3] + dt * (0.68 + s * 0.48) * fallingSpeed;
            let y = leafPos[i * 3 + 1] - dt * (0.24 + s * 0.18) * fallingSpeed + Math.sin(elapsedTime * 2.2 + s * 15) * dt * 0.28;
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
      }
    }
  };

  return { group, fog, update };
}
