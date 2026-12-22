import { addFieldFlowShaders, useFieldFlowShader, type FlowUniforms } from './fieldFlowMaterial';
import { createPainterlyTexture, PAINTERLY_ARENA_URLS } from './painterlyAssets';
import { CHRISTMAS_ARENA_THEME, CHRISTMAS_REAR_CLIFF_Z } from './christmasArenaConfig';
import { StarterArenaInlay } from './StarterArenaDetails';
import type { ManaColor } from '@/engine/types';
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { arenaSurfaceMaterial } from './arenaSurfaceMaterial';
import { sculptDeck } from './arenaWorldGeometry';
import { ArenaSculptedRim3D } from './ArenaSculptedRim3D';

export type ArenaBiome =
  | 'STONE'
  | 'OCEAN'
  | 'VOLCANO'
  | 'FOREST'
  | 'CITADEL'
  | 'SANCTUARY'
  | 'NECROPOLIS'
  | 'CHRONOS';

export type ArenaTimeOfDay = 'DAY' | 'NIGHT';
export type ArenaFxQuality = 'high' | 'medium' | 'low';

export interface EffectiveBiomes {
  topBiome: ArenaBiome;
  bottomBiome: ArenaBiome;
  hasRift: boolean;
}

/**
 * Resolves the effective top (z < 0, AI) and bottom (z > 0, Player) biomes.
 * - If both sides are STONE: both halves are STONE.
 * - If only one side has a non-STONE biome: that single active Field controls the full arena.
 * - If both sides have different non-STONE biomes: split-biome with an Arcane Rift along z = 0.
 */
export function resolveEffectiveBiomes(
  playerBiome: ArenaBiome,
  aiBiome: ArenaBiome,
): EffectiveBiomes {
  if (playerBiome === 'STONE' && aiBiome === 'STONE') {
    return { topBiome: 'STONE', bottomBiome: 'STONE', hasRift: false };
  }
  if (playerBiome !== 'STONE' && aiBiome === 'STONE') {
    return { topBiome: playerBiome, bottomBiome: playerBiome, hasRift: false };
  }
  if (aiBiome !== 'STONE' && playerBiome === 'STONE') {
    return { topBiome: aiBiome, bottomBiome: aiBiome, hasRift: false };
  }
  return {
    topBiome: aiBiome,
    bottomBiome: playerBiome,
    hasRift: aiBiome !== playerBiome,
  };
}

export type FieldHalves = { top: boolean; bottom: boolean };

export function changedFieldHalves(
  oldPlayer: ArenaBiome, oldAi: ArenaBiome,
  nextPlayer: ArenaBiome, nextAi: ArenaBiome,
): FieldHalves {
  const before = resolveEffectiveBiomes(oldPlayer, oldAi);
  const after = resolveEffectiveBiomes(nextPlayer, nextAi);
  return { top: before.topBiome !== after.topBiome, bottom: before.bottomBiome !== after.bottomBiome };
}

export interface BiomePalette {
  surfaceDay: string;
  surfaceNight: string;
  surroundDay: string;
  surroundNight: string;
  trimDay: string;
  trimNight: string;
  runeDay: string;
  runeNight: string;
  roughness: number;
  metalness: number;
}

export const BIOME_PALETTES: Record<ArenaBiome, BiomePalette> = {
  STONE: {
    surfaceDay: '#fffaf0',
    surfaceNight: '#c8d6f0',
    surroundDay: '#efe3c8',
    surroundNight: '#34446b',
    trimDay: '#d9b56c',
    trimNight: '#849bc9',
    runeDay: '#f59e0b',
    runeNight: '#60a5fa',
    roughness: 0.90,
    metalness: 0.04,
  },
  OCEAN: {
    surfaceDay: '#eaf4f6',
    surfaceNight: '#cadff2',
    surroundDay: '#074e6c',
    surroundNight: '#041d33',
    trimDay: '#5eead4',
    trimNight: '#38bdf8',
    runeDay: '#2dd4bf',
    runeNight: '#38bdf8',
    roughness: 0.76,
    metalness: 0.12,
  },
  VOLCANO: {
    surfaceDay: '#f5e4d6',
    surfaceNight: '#d4c6dc',
    surroundDay: '#1a0c0a',
    surroundNight: '#120709',
    trimDay: '#ea580c',
    trimNight: '#f97316',
    runeDay: '#fb923c',
    runeNight: '#ef4444',
    roughness: 0.82,
    metalness: 0.12,
  },
  FOREST: {
    surfaceDay: '#eef4e6',
    surfaceNight: '#cbe2db',
    surroundDay: '#5c7a49',
    surroundNight: '#1f453c',
    trimDay: '#84cc16',
    trimNight: '#34d399',
    runeDay: '#a3e635',
    runeNight: '#2dd4bf',
    roughness: 0.82,
    metalness: 0.08,
  },
  CITADEL: {
    surfaceDay: '#faf0dc',
    surfaceNight: '#d6d4e8',
    surroundDay: '#c9a468',
    surroundNight: '#4c4866',
    trimDay: '#fbbf24',
    trimNight: '#94a3b8',
    runeDay: '#fde047',
    runeNight: '#93c5fd',
    roughness: 0.76,
    metalness: 0.14,
  },
  SANCTUARY: {
    surfaceDay: '#fbf7ff',
    surfaceNight: '#dce3fa',
    surroundDay: '#e4dcef',
    surroundNight: '#54628c',
    trimDay: '#facc15',
    trimNight: '#c4b5fd',
    runeDay: '#fef08a',
    runeNight: '#e0e7ff',
    roughness: 0.72,
    metalness: 0.14,
  },
  NECROPOLIS: {
    surfaceDay: '#e3daf0',
    surfaceNight: '#c3c4e6',
    surroundDay: '#524269',
    surroundNight: '#22193b',
    trimDay: '#9333ea',
    trimNight: '#a855f7',
    runeDay: '#c084fc',
    runeNight: '#34d399',
    roughness: 0.82,
    metalness: 0.12,
  },
  CHRONOS: {
    surfaceDay: '#e6eef5',
    surfaceNight: '#c7d9f2',
    surroundDay: '#667c96',
    surroundNight: '#253759',
    trimDay: '#d97706',
    trimNight: '#60a5fa',
    runeDay: '#fbbf24',
    runeNight: '#38bdf8',
    roughness: 0.74,
    metalness: 0.18,
  },
};

// Dedicated Hand-Painted Sunlit Temple Courtyard Shader (STONE primary arena only)
const SUNLIT_COURTYARD_VERTEX_SHADER = `
  varying vec3 vWorldPos;

  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SUNLIT_COURTYARD_FRAGMENT_SHADER = `
  uniform sampler2D uCourtyardDay;
  uniform sampler2D uCourtyardNight;
  uniform float uTime;
  uniform float uDayFactor;
  uniform float uOpenSkyAlpha;
  uniform float uChristmasTheme;
  uniform float uRearCliffZ;
  varying vec3 vWorldPos;

  float courtHash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float courtNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = courtHash(i);
    float b = courtHash(i + vec2(1.0, 0.0));
    float c = courtHash(i + vec2(0.0, 1.0));
    float d = courtHash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  void main() {
    vec2 xz = vWorldPos.xz;
    vec2 tileUv = xz * 0.145 + vec2(0.5);
    vec3 dayStone = texture2D(uCourtyardDay, tileUv).rgb;
    vec3 nightStone = texture2D(uCourtyardNight, tileUv).rgb;
    vec3 moonlitCourt = mix(dayStone * vec3(0.36, 0.44, 0.62), nightStone * vec3(0.76, 0.82, 0.94), 0.40);
    vec3 stoneCol = mix(moonlitCourt, dayStone, uDayFactor);

    // Subtle warm golden lantern ground-bounce pools along temple flanks at night
    float nightVis = 1.0 - uDayFactor;
    if (nightVis > 0.01) {
      float leftLantern = exp(-dot(xz - vec2(-6.4, -1.8), xz - vec2(-6.4, -1.8)) * 0.11);
      float rightLantern = exp(-dot(xz - vec2(6.4, 1.2), xz - vec2(6.4, 1.2)) * 0.11);
      stoneCol += vec3(0.98, 0.68, 0.30) * (leftLantern + rightLantern) * 0.24 * nightVis;
    }

    // Gentle dappled morning column/foliage shade along lower-left courtyard stones
    float dappleN = courtNoise(xz * 0.58 + vec2(0.3, -0.2));
    float leftShadeZone = smoothstep(0.0, -7.8, xz.x) * smoothstep(-3.0, 4.5, xz.y);
    float dappleShadow = leftShadeZone * (0.14 + 0.14 * dappleN);
    stoneCol *= mix(vec3(1.0), vec3(0.84, 0.80, 0.72), dappleShadow * uDayFactor);

    // Warm golden morning light (Day) & crisp silvery-blue moonlight (Night) sweeping from upper-right sky
    float sunBeam = smoothstep(-5.5, 11.5, xz.x * 0.62 - xz.y * 0.50);
    vec3 beamTint = mix(vec3(0.54, 0.72, 1.0), vec3(1.0, 0.92, 0.70), uDayFactor);
    stoneCol += beamTint * sunBeam * mix(0.18, 0.30, uDayFactor);

    // Subtle olive-moss warmth around outer board plinth seam
    vec2 boardEdge = abs(xz) - vec2(5.78, 4.08);
    float edgeDist = length(max(boardEdge, 0.0)) + min(max(boardEdge.x, boardEdge.y), 0.0);
    float seamAO = 1.0 - smoothstep(0.0, 0.65, edgeDist);
    stoneCol *= mix(1.0, 0.84, seamAO * 0.45);

    // LoR-style flowing sanctuary river, wet carved stone bank lip, and lush olive-green mossy seams (dioramaSurround only)
    float isDiorama = 1.0 - step(0.5, uOpenSkyAlpha);
    if (isDiorama > 0.5) {
      float absX = abs(xz.x);
      float zRiver = sin(xz.x * 0.42) * 0.45 + 0.15;
      float riverHalfW = 1.0;
      float dZ = abs(xz.y - zRiver) - riverHalfW;
      float dX = 5.98 - absX;
      float channelSdf = max(dZ, dX);

      float waterMask = 1.0 - smoothstep(-0.04, 0.02, channelSdf);
      float depthFactor = smoothstep(0.0, -0.78, channelSdf);

      // Wet carved stone bank lip right along the river channel
      float wetLip = (1.0 - smoothstep(0.02, 0.26, max(channelSdf, 0.0))) * smoothstep(-0.04, 0.02, channelSdf);
      vec3 wetTint = mix(vec3(0.45, 0.52, 0.66), vec3(0.58, 0.56, 0.50), uDayFactor);
      stoneCol = mix(stoneCol, stoneCol * wetTint, wetLip * 0.65);

      // Lush olive-green mossy grass strips bordering riverbanks & outer courtyard seams
      float mossN = courtNoise(xz * 2.2 + vec2(1.7, -0.9));
      float riverBankMoss = smoothstep(0.08, 0.22, channelSdf) *
        (1.0 - smoothstep(0.32, 0.72, channelSdf + (mossN - 0.5) * 0.28));
      float outerSideMoss = smoothstep(5.95, 6.25, absX) *
        (1.0 - smoothstep(6.55, 7.35, absX + (mossN - 0.5) * 0.45));
      float foregroundSeamMoss = smoothstep(4.25, 4.55, xz.y) *
        (1.0 - smoothstep(4.85, 5.75, xz.y + (mossN - 0.5) * 0.45)) *
        (1.0 - smoothstep(6.2, 7.6, absX));
      float outerCourtyardMask = max(smoothstep(5.95, 6.35, absX), smoothstep(4.25, 4.65, xz.y));
      float mossTufts = outerCourtyardMask * smoothstep(0.62, 0.84, courtNoise(xz * 1.45 + vec2(-2.1, 1.3)));
      float totalMoss = clamp(
        max(max(riverBankMoss, outerSideMoss * 0.85), max(foregroundSeamMoss * 0.9, mossTufts * 0.75)),
        0.0,
        1.0
      ) * (1.0 - waterMask);

      float mossDetail = courtNoise(xz * 3.6);
      vec3 dayMoss = mix(vec3(0.28, 0.43, 0.18), vec3(0.48, 0.63, 0.26), mossDetail);
      vec3 nightMoss = mix(vec3(0.07, 0.17, 0.14), vec3(0.13, 0.28, 0.22), mossDetail);
      vec3 daySnowBank = mix(vec3(0.86, 0.93, 0.99), vec3(0.98, 0.99, 1.0), mossDetail);
      vec3 nightSnowBank = mix(vec3(0.36, 0.48, 0.68), vec3(0.54, 0.68, 0.88), mossDetail);
      vec3 bankColor = mix(
        mix(nightMoss, dayMoss, uDayFactor),
        mix(nightSnowBank, daySnowBank, uDayFactor),
        uChristmasTheme
      );
      stoneCol = mix(stoneCol, bankColor, totalMoss * 0.88);

      // Stylized LoR flowing turquoise/azure water + ripples + sparkles + foam edges
      vec3 deepCol = mix(vec3(0.051, 0.169, 0.322), vec3(0.133, 0.486, 0.616), uDayFactor);
      vec3 shallowCol = mix(vec3(0.122, 0.337, 0.549), vec3(0.286, 0.714, 0.839), uDayFactor);
      if (uChristmasTheme > 0.5) {
        // Frozen glacial ice canal in Christmas theme
        deepCol = mix(vec3(0.14, 0.34, 0.58), vec3(0.42, 0.78, 0.94), uDayFactor);
        shallowCol = mix(vec3(0.34, 0.56, 0.80), vec3(0.76, 0.94, 1.0), uDayFactor);
      }
      vec3 riverCol = mix(shallowCol, deepCol, depthFactor);

      float rippleA = courtNoise(vec2(xz.x * 1.4 - uTime * 0.65, (xz.y - zRiver) * 3.6 + sin(xz.x * 1.8) * 0.3));
      float rippleB = courtNoise(vec2(xz.x * 2.7 - uTime * 1.05 + 3.1, (xz.y - zRiver) * 5.2 - uTime * 0.18));
      float currentStreaks = smoothstep(0.56, 0.86, rippleA * 0.6 + rippleB * 0.4);
      vec3 rippleTint = mix(vec3(0.36, 0.66, 0.94), vec3(0.68, 0.95, 1.0), uDayFactor);
      riverCol = mix(riverCol, rippleTint, currentStreaks * 0.34);

      float spN = courtNoise(vec2(xz.x * 6.5 - uTime * 1.1, xz.y * 6.5 + uTime * 0.45));
      float spTwinkle = 0.5 + 0.5 * sin(uTime * 3.4 + xz.x * 5.0 + xz.y * 7.0);
      float sparkle = smoothstep(0.84, 0.96, spN) * spTwinkle;
      vec3 sparkleCol = mix(vec3(0.62, 0.84, 1.0), vec3(1.0, 0.98, 0.88), uDayFactor);
      riverCol += sparkleCol * sparkle * mix(0.28, 0.55, uDayFactor) * (0.4 + 0.6 * depthFactor);

      float foamWobble = (courtNoise(vec2(xz.x * 3.8 - uTime * 0.5, xz.y * 3.8)) - 0.5) * 0.09;
      float bankFoam = (1.0 - smoothstep(0.0, 0.18, abs(channelSdf + 0.06 + foamWobble))) * step(channelSdf, 0.03);
      float foamBreakup = smoothstep(0.28, 0.72, courtNoise(vec2(xz.x * 5.2 - uTime * 0.8, xz.y * 4.5)));
      vec3 foamCol = mix(vec3(0.58, 0.76, 0.95), vec3(0.96, 0.99, 1.0), uDayFactor);
      riverCol = mix(riverCol, foamCol, bankFoam * (0.55 + 0.45 * foamBreakup) * 0.85);

      stoneCol = mix(stoneCol, riverCol, waterMask);

      // Soft snow blanket over outer courtyard stones in Christmas theme
      if (uChristmasTheme > 0.5) {
        float snowDrift = courtNoise(xz * 0.75 + vec2(0.8, -0.4));
        float snowSparkle = smoothstep(0.82, 0.97, courtNoise(xz * 5.8 + vec2(uTime * 0.08, 0.0)));
        vec3 daySnowCol = mix(vec3(0.85, 0.92, 0.98), vec3(0.97, 0.99, 1.0), snowDrift);
        vec3 nightSnowCol = mix(vec3(0.28, 0.40, 0.60), vec3(0.48, 0.62, 0.84), snowDrift);
        vec3 snowCol = mix(nightSnowCol, daySnowCol, uDayFactor) + vec3(0.22, 0.26, 0.32) * snowSparkle * mix(0.45, 0.85, uDayFactor);
        float snowCoverage = clamp(0.66 + 0.24 * snowDrift, 0.0, 0.92) * (1.0 - waterMask);
        stoneCol = mix(stoneCol, snowCol, snowCoverage);
      }
    }

    // Carve upper courtyard into a wide panoramic cliff peninsula to showcase the Christmas vista
    if (uChristmasTheme > 0.5 && isDiorama > 0.5) {
      float flankSweep = smoothstep(6.15, 9.85, abs(xz.x)) * 2.65;
      float cliffWave = sin(xz.x * 0.75) * 0.10 + (courtNoise(xz * 1.45) - 0.5) * 0.14;
      float cliffZ = uRearCliffZ + flankSweep + cliffWave;
      float carveMask = smoothstep(cliffZ + 0.16, cliffZ - 0.22, xz.y);
      if (carveMask > 0.99) {
        discard;
      }
      // Frosty snow rim highlight right along the carved edge
      float rimHighlight = smoothstep(cliffZ + 0.55, cliffZ + 0.06, xz.y) * (1.0 - carveMask);
      vec3 rimSnow = mix(vec3(0.56, 0.72, 0.94), vec3(0.98, 0.995, 1.0), uDayFactor);
      stoneCol = mix(stoneCol, rimSnow, rimHighlight * 0.72);
      gl_FragColor = vec4(stoneCol, 1.0 - carveMask);
      return;
    }

    // Open-air horizon transition: in diorama mode open ONLY upper-right vista & far top horizon so ultrawide lower flanks stay solid
    float rightVista = mix(
      smoothstep(7.25, 9.65, xz.x),
      smoothstep(7.8, 10.6, xz.x) * (1.0 - smoothstep(-0.6, 2.2, xz.y)),
      isDiorama
    );
    float topOpen = smoothstep(mix(-4.85, -5.15, isDiorama), mix(-7.25, -7.8, isDiorama), xz.y);
    float farBottomMist = smoothstep(6.2, 10.8, xz.y) * step(0.5, uOpenSkyAlpha);
    float openSky = clamp(max(max(rightVista, topOpen), farBottomMist * 0.85), 0.0, 1.0);

    vec3 dayMistLow = vec3(0.95, 0.91, 0.81);
    vec3 dayMistHigh = vec3(1.00, 0.96, 0.84);
    vec3 dayHorizon = mix(dayMistLow, dayMistHigh, clamp(sunBeam + 0.25, 0.0, 1.0));
    float cloudDrift = courtNoise(xz * 0.16 + vec2(uTime * 0.025, -uTime * 0.01));
    dayHorizon = mix(dayHorizon, vec3(1.0, 0.98, 0.92), smoothstep(0.48, 0.86, cloudDrift) * 0.55);

    vec3 nightSkyLow = vec3(0.05, 0.08, 0.19);
    vec3 nightSkyHigh = vec3(0.11, 0.17, 0.36);
    vec3 nightHorizon = mix(nightSkyLow, nightSkyHigh, clamp(sunBeam + 0.15, 0.0, 1.0));
    float nightWeight = 1.0 - uDayFactor;
    if (nightWeight > 0.02) {
      vec2 starCell = floor(xz * 2.1);
      vec2 starLocal = fract(xz * 2.1) - 0.5;
      float sr = courtHash(starCell);
      if (sr > 0.92) {
        float tw = 0.55 + 0.45 * sin(uTime * 1.9 + sr * 37.0);
        nightHorizon += vec3(0.76, 0.86, 1.0) * smoothstep(0.14, 0.01, length(starLocal)) * tw * nightWeight * 0.8;
      }
    }

    vec3 horizonCol = mix(nightHorizon, dayHorizon, uDayFactor);
    vec3 col = mix(stoneCol, horizonCol, openSky);
    float outAlpha = mix(1.0, 1.0 - openSky, 1.0 - uOpenSkyAlpha);

    gl_FragColor = vec4(col, outAlpha);
  }
`;

export type SkyBiome = Exclude<ArenaBiome, 'OCEAN' | 'VOLCANO'>;

interface SkyPaletteColors {
  skyDeep: string;
  skyHorizon: string;
  cloudLit: string;
  cloudShadow: string;
  accentGlow: string;
}

export const BIOME_SKY_PALETTES: Record<
  SkyBiome,
  { day: SkyPaletteColors; night: SkyPaletteColors }
> = {
  STONE: {
    day: {
      skyDeep: '#3c84e8',
      skyHorizon: '#8bc9ff',
      cloudLit: '#ffffff',
      cloudShadow: '#a6d2ff',
      accentGlow: '#ffe8ad',
    },
    night: {
      skyDeep: '#060d26',
      skyHorizon: '#162961',
      cloudLit: '#94aff0',
      cloudShadow: '#1c2a5e',
      accentGlow: '#9b7bff',
    },
  },
  FOREST: {
    day: {
      skyDeep: '#246e60',
      skyHorizon: '#a4e3c3',
      cloudLit: '#f4fae8',
      cloudShadow: '#72b095',
      accentGlow: '#bef264',
    },
    night: {
      skyDeep: '#041a18',
      skyHorizon: '#0d3832',
      cloudLit: '#4fd9b8',
      cloudShadow: '#11302e',
      accentGlow: '#34d399',
    },
  },
  CITADEL: {
    day: {
      skyDeep: '#4a74bd',
      skyHorizon: '#f5d89a',
      cloudLit: '#fff5db',
      cloudShadow: '#b09a7a',
      accentGlow: '#fbbf24',
    },
    night: {
      skyDeep: '#090e24',
      skyHorizon: '#21264a',
      cloudLit: '#8492bf',
      cloudShadow: '#1d223d',
      accentGlow: '#93c5fd',
    },
  },
  SANCTUARY: {
    day: {
      skyDeep: '#4f8ee0',
      skyHorizon: '#e6e2ff',
      cloudLit: '#ffffff',
      cloudShadow: '#b8bce3',
      accentGlow: '#fef08a',
    },
    night: {
      skyDeep: '#09102c',
      skyHorizon: '#262b63',
      cloudLit: '#c4c8ff',
      cloudShadow: '#2a3063',
      accentGlow: '#ddd6fe',
    },
  },
  NECROPOLIS: {
    day: {
      skyDeep: '#2c2046',
      skyHorizon: '#785da0',
      cloudLit: '#c9b5e6',
      cloudShadow: '#3c2d5c',
      accentGlow: '#c084fc',
    },
    night: {
      skyDeep: '#070312',
      skyHorizon: '#1f113d',
      cloudLit: '#8b5cf6',
      cloudShadow: '#1a1033',
      accentGlow: '#34d399',
    },
  },
  CHRONOS: {
    day: {
      skyDeep: '#2a5a8a',
      skyHorizon: '#9ecae6',
      cloudLit: '#f2f5fa',
      cloudShadow: '#7792b5',
      accentGlow: '#fbbf24',
    },
    night: {
      skyDeep: '#040c1f',
      skyHorizon: '#12274f',
      cloudLit: '#72b6f5',
      cloudShadow: '#15284c',
      accentGlow: '#38bdf8',
    },
  },
};

// Custom GLSL Drifting Celestial Sky & Light Cloud Shader (STONE + 5 Sky Field Biomes)
const SKY_CLOUD_VERTEX_SHADER = `
  varying vec3 vWorldPos;

  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_CLOUD_FRAGMENT_SHADER = `
  uniform float uTime;
  uniform float uDayFactor;
  uniform vec3 uSkyDeep;
  uniform vec3 uSkyHorizon;
  uniform vec3 uCloudLit;
  uniform vec3 uCloudShadow;
  uniform vec3 uAccentGlow;
  varying vec3 vWorldPos;

  float skyHash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float skyNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = skyHash(i);
    float b = skyHash(i + vec2(1.0, 0.0));
    float c = skyHash(i + vec2(0.0, 1.0));
    float d = skyHash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float skyFbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * skyNoise(p);
      p *= 2.04;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 xz = vWorldPos.xz;
    float horzMix = clamp((-xz.y * 0.05) + 0.50 + abs(xz.x) * 0.015, 0.0, 1.0);
    vec3 skyCol = mix(uSkyDeep, uSkyHorizon, horzMix);

    // Subtle starry astral sparkle in night sky gaps
    float nightWeight = 1.0 - uDayFactor;
    if (nightWeight > 0.02) {
      vec2 starGrid = xz * 2.2;
      vec2 cell = floor(starGrid);
      vec2 f = fract(starGrid) - 0.5;
      float r = skyHash(cell);
      if (r > 0.92) {
        float twinkle = 0.55 + 0.45 * sin(uTime * 2.0 + r * 41.0);
        float d = length(f);
        float star = smoothstep(0.15, 0.015, d) * twinkle;
        skyCol += mix(vec3(0.78, 0.88, 1.0), uAccentGlow, 0.35) * star * nightWeight * 0.85;
      }
    }

    // Light serene high-altitude wisps drifting gently across clear sky
    vec2 windSlow = vec2(uTime * 0.045, uTime * 0.010);
    float mist = skyFbm(xz * 0.12 + windSlow);
    float cloudDensity = skyFbm(xz * 0.19 + vec2(mist * 0.65) + windSlow * 1.4);

    float cloudAlpha = smoothstep(0.50, 0.82, cloudDensity) * 0.38;
    float cloudShade = smoothstep(0.45, 0.85, cloudDensity);
    vec3 cloudBody = mix(uCloudShadow, uCloudLit, cloudShade);

    // Top-right warm solar / celestial wash (gently tamed in SunMoonDial zone during Day)
    vec2 dialBox = abs(xz - vec2(6.975, 0.0)) - vec2(1.225, 1.65);
    float dialDist = length(max(dialBox, 0.0)) + min(max(dialBox.x, dialBox.y), 0.0);
    float dialClear = 1.0 - smoothstep(-0.35, 1.35, dialDist);

    cloudAlpha *= mix(1.0, 0.20, dialClear);

    float beam = smoothstep(-3.0, 15.0, xz.x * 0.65 - xz.y * 0.52);
    skyCol += uAccentGlow * beam * mix(0.12, 0.22, uDayFactor) * mix(1.0, 0.52, dialClear * uDayFactor);

    vec3 col = mix(skyCol, cloudBody, cloudAlpha);

    // Symmetric ambient shadow beneath the full 11.4 x 8.08 tabletop (zero z=0 seam)
    vec2 islandBox = abs(xz) - vec2(5.95, 4.18);
    float islandDist = length(max(islandBox, 0.0)) + min(max(islandBox.x, islandBox.y), 0.0);
    float underShadow = 1.0 - smoothstep(-1.2, 2.4, islandDist);
    col = mix(col, uSkyDeep * 0.48, underShadow * 0.42);

    gl_FragColor = vec4(col, 1.0);
  }
`;

// Custom GLSL Ocean Water Shader
const OCEAN_VERTEX_SHADER = `
  uniform float uTime;
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying float vWaveHeight;

  void main() {
    vUv = uv;
    vec3 pos = position;
    vec4 worldBase = modelMatrix * vec4(pos, 1.0);
    float w1 = sin(worldBase.x * 0.72 + uTime * 1.45) * cos(worldBase.z * 0.65 + uTime * 1.1);
    float w2 = sin((worldBase.x + worldBase.z) * 1.25 - uTime * 1.9) * 0.45;
    float w3 = cos(worldBase.x * 2.1 - worldBase.z * 1.7 + uTime * 2.4) * 0.22;
    float wave = (w1 + w2 + w3) * 0.085;
    pos.z += wave; // PlaneGeometry is rotated -PI/2 on X, so local Z is world Y
    vWaveHeight = wave;
    vec4 wp = modelMatrix * vec4(pos, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const OCEAN_FRAGMENT_SHADER = `
  uniform float uTime;
  uniform float uDayFactor;
  uniform float uZSign;
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying float vWaveHeight;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  void main() {
    vec2 p = vWorldPos.xz;
    // Rippling water normal approximation
    float nx = cos(p.x * 1.6 + uTime * 1.7) * 0.16 + sin(p.y * 2.3 - uTime * 1.4) * 0.1;
    float nz = sin(p.y * 1.8 + uTime * 1.5) * 0.16 + cos(p.x * 2.1 + uTime * 1.9) * 0.1;
    vec3 N = normalize(vec3(nx, 1.0, nz));
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(vec3(9.0, 12.0, 4.0));

    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), mix(42.0, 68.0, uDayFactor));

    // Caustic shimmer
    float c1 = noise(p * 1.35 + vec2(uTime * 0.25, -uTime * 0.2));
    float c2 = noise(p * 2.4 - vec2(uTime * 0.3, uTime * 0.18));
    float caustic = smoothstep(0.55, 0.92, c1 * 0.55 + c2 * 0.45);

    vec3 dayDeep = vec3(0.02, 0.23, 0.38);
    vec3 dayShallow = vec3(0.05, 0.58, 0.62);
    vec3 nightDeep = vec3(0.02, 0.06, 0.18);
    vec3 nightShallow = vec3(0.06, 0.24, 0.42);

    vec3 baseWater = mix(
      mix(nightDeep, nightShallow, clamp(vWaveHeight * 5.0 + 0.5, 0.0, 1.0)),
      mix(dayDeep, dayShallow, clamp(vWaveHeight * 5.0 + 0.5, 0.0, 1.0)),
      uDayFactor
    );

    // Foam around unified 11.4 x 4.04 stone platform footprint
    vec2 platBox = abs(p - vec2(0.0, 2.02 * uZSign)) - vec2(5.78, 2.04);
    float platDist = length(max(platBox, 0.0)) + min(max(platBox.x, platBox.y), 0.0);
    float platFoam = smoothstep(0.32, 0.02, abs(platDist - 0.16 - sin(uTime * 1.8) * 0.05)) * 0.65;

    vec3 specColor = mix(vec3(0.45, 0.85, 1.0), vec3(1.0, 0.88, 0.62), uDayFactor);
    vec3 foamColor = mix(vec3(0.45, 0.78, 0.95), vec3(0.88, 0.97, 1.0), uDayFactor);

    vec3 col = baseWater;
    col += caustic * mix(vec3(0.04, 0.16, 0.28), vec3(0.08, 0.28, 0.30), uDayFactor);
    col = mix(col, specColor, fresnel * 0.28);
    col += specColor * spec * mix(0.65, 1.05, uDayFactor);
    col = mix(col, foamColor, clamp(platFoam * 0.72, 0.0, 0.85));

    // Distance fade at outer edge
    float edgeFade = smoothstep(14.5, 9.5, length(p * vec2(0.65, 1.0)));
    col *= mix(0.45, 1.0, edgeFade);

    gl_FragColor = vec4(col, 1.0);
  }
`;

// Custom GLSL Magma Shader (VOLCANO)
const MAGMA_VERTEX_SHADER = `
  uniform float uTime;
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    float rim = smoothstep(4.8, 6.4, abs(wp.x)) + smoothstep(3.6, 5.6, abs(wp.z));
    wp.y += rim * (0.045*sin(wp.x*3.2 + wp.z*2.6 + uTime*.49)
      + 0.024*cos(wp.x*6.0 - wp.z*4.4 + uTime*.37));
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const MAGMA_FRAGMENT_SHADER = `
  uniform float uTime;
  uniform float uDayFactor;
  varying vec3 vWorldPos;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p *= 2.05;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 p = vWorldPos.xz * 0.55;
    float flow = fbm(p + vec2(uTime * 0.08, -uTime * 0.06));
    float cracks = abs(fbm(p * 1.9 + vec2(flow * 1.4)) - 0.5);
    float vein = 1.0 - smoothstep(0.012, 0.079, cracks);
    float emberPulse = 0.8 + 0.2 * sin(uTime * 2.4 + flow * 6.0);

    vec3 obsidian = mix(vec3(0.06, 0.04, 0.06), vec3(0.13, 0.09, 0.09), uDayFactor);
    vec3 magmaCore = vec3(1.0, 0.72, 0.16);
    vec3 magmaEdge = vec3(0.92, 0.22, 0.04);
    vec3 lava = mix(magmaEdge, magmaCore, smoothstep(0.04, 0.0, cracks)) * emberPulse;

    vec3 col = mix(obsidian, lava * mix(0.65, 1.03, uDayFactor), vein);
    // Subtle outer vignette
    float vig = smoothstep(14.0, 7.5, length(vWorldPos.xz * vec2(0.65, 1.0)));
    col *= mix(0.45, 1.0, vig);

    gl_FragColor = vec4(col, 1.0);
  }
`;

// Arcane Rift Seam along z = 0 when two distinct non-STONE biomes clash
const RIFT_VERTEX_SHADER = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const RIFT_FRAGMENT_SHADER = `
  uniform float uTime;
  uniform vec3 uTopColor;
  uniform vec3 uBottomColor;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  void main() {
    float wave = (noise(vec2(vUv.x * 16.0 - uTime * 1.4, uTime * 0.7)) - 0.5) * 0.22;
    float dist = abs((vUv.y - 0.5) + wave);
    float core = smoothstep(0.14, 0.0, dist);
    float aura = smoothstep(0.48, 0.0, dist);
    float edgeFade = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);

    vec3 sideTint = mix(uBottomColor, uTopColor, smoothstep(0.35, 0.65, vUv.y));
    vec3 col = mix(sideTint, vec3(0.95, 0.98, 1.0), core * 0.85);
    float alpha = (aura * 0.65 + core * 0.95) * edgeFade;
    gl_FragColor = vec4(col, alpha);
  }
`;

interface BiomeHalfProps {
  flow?: FlowUniforms;
  side: 'top' | 'bottom';
  biome: ArenaBiome;
  dayFactorRef: React.MutableRefObject<number>;
  fxQuality: ArenaFxQuality;
  transparentSurround?: boolean;
  dioramaSurround?: boolean;
}

const BiomeHalfTerrain: React.FC<BiomeHalfProps> = ({
  side,
  flow,
  biome,
  dayFactorRef,
  fxQuality,
  transparentSurround = false,
  dioramaSurround = false,
}) => {
  const zSign = side === 'top' ? -1 : 1;
  const palette = BIOME_PALETTES[biome];

  const slabMatRef = useRef<THREE.MeshStandardMaterial>(null);

  const skyPalette = useMemo(
    () =>
      biome !== 'OCEAN' && biome !== 'VOLCANO'
        ? BIOME_SKY_PALETTES[biome]
        : BIOME_SKY_PALETTES.STONE,
    [biome],
  );

  const dayColors = useMemo(
    () => ({
      surfaceDay: new THREE.Color(palette.surfaceDay),
      surfaceNight: new THREE.Color(palette.surfaceNight),
      topDay: new THREE.Color(palette.runeDay),
      topNight: new THREE.Color(palette.runeNight),
      skyDeepDay: new THREE.Color(skyPalette.day.skyDeep),
      skyDeepNight: new THREE.Color(skyPalette.night.skyDeep),
      skyHorizonDay: new THREE.Color(skyPalette.day.skyHorizon),
      skyHorizonNight: new THREE.Color(skyPalette.night.skyHorizon),
      cloudLitDay: new THREE.Color(skyPalette.day.cloudLit),
      cloudLitNight: new THREE.Color(skyPalette.night.cloudLit),
      cloudShadowDay: new THREE.Color(skyPalette.day.cloudShadow),
      cloudShadowNight: new THREE.Color(skyPalette.night.cloudShadow),
      accentGlowDay: new THREE.Color(skyPalette.day.accentGlow),
      accentGlowNight: new THREE.Color(skyPalette.night.accentGlow),
    }),
    [palette, skyPalette],
  );

  const isStarter = biome === 'STONE';
  const isOcean = biome === 'OCEAN';
  const isVolcano = biome === 'VOLCANO';

  // STONE uses the new hand-painted sunlit cream travertine tabletop; other 7 biomes remain unchanged
  const stonePair = useMemo(
    () => ({
      day: createPainterlyTexture(
        isStarter ? PAINTERLY_ARENA_URLS.sunlitTabletopDay : PAINTERLY_ARENA_URLS.stoneDay,
        { anisotropy: 8 },
      ),
      night: createPainterlyTexture(
        isStarter ? PAINTERLY_ARENA_URLS.sunlitTabletopNight : PAINTERLY_ARENA_URLS.stoneNight,
        { anisotropy: 8 },
      ),
    }),
    [isStarter],
  );

  const courtyardPair = useMemo(() => {
    if (!isStarter || dioramaSurround) return null;
    const day = createPainterlyTexture(PAINTERLY_ARENA_URLS.sunlitCourtyardDay, { anisotropy: 4 });
    const night = createPainterlyTexture(PAINTERLY_ARENA_URLS.sunlitCourtyardNight, { anisotropy: 4 });
    day.wrapS = day.wrapT = THREE.MirroredRepeatWrapping;
    night.wrapS = night.wrapT = THREE.MirroredRepeatWrapping;
    return { day, night };
  }, [isStarter, dioramaSurround]);

  const deckGeometry = useMemo(() => sculptDeck(biome), [biome]);
  useEffect(() => () => { deckGeometry.dispose(); }, [deckGeometry]);

  useEffect(() => {
    return () => {
      stonePair.day.dispose();
      stonePair.night.dispose();
    };
  }, [stonePair]);

  useEffect(() => {
    return () => {
      courtyardPair?.day.dispose();
      courtyardPair?.night.dispose();
    };
  }, [courtyardPair]);

  const stoneMixUniforms = useMemo(
    () => ({
      uNightStoneMap: { value: stonePair.night },
      uDayFactor: { value: dayFactorRef.current },
      uStoneHalfOffset: { value: side === 'top' ? 1.0 : 0.5 },
      uTime: { value: 0 },
      uIsStarter: { value: isStarter ? 1.0 : 0.0 },
      uChristmasTheme: { value: CHRISTMAS_ARENA_THEME ? 1.0 : 0.0 },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isStarter, stonePair, side],
  );

  const courtyardShaderMat = useMemo(() => {
    if (!isStarter || !courtyardPair) return null;
    return new THREE.ShaderMaterial({
      ...(() => {
        if (!flow) {
          return {
            vertexShader: SUNLIT_COURTYARD_VERTEX_SHADER,
            fragmentShader: SUNLIT_COURTYARD_FRAGMENT_SHADER,
          };
        }
        const built = addFieldFlowShaders(
          SUNLIT_COURTYARD_VERTEX_SHADER,
          SUNLIT_COURTYARD_FRAGMENT_SHADER,
        );
        return { vertexShader: built.vertex, fragmentShader: built.fragment };
      })(),
      transparent: dioramaSurround,
      depthWrite: true,
      uniforms: {
        ...flow,
        uCourtyardDay: { value: courtyardPair.day },
        uCourtyardNight: { value: courtyardPair.night },
        uTime: { value: 0 },
        uDayFactor: { value: dayFactorRef.current },
        uOpenSkyAlpha: { value: dioramaSurround ? 0.0 : 1.0 },
        uChristmasTheme: { value: 0.0 },
        uRearCliffZ: { value: CHRISTMAS_REAR_CLIFF_Z },
      },
    });
  }, [isStarter, courtyardPair, dayFactorRef, flow, dioramaSurround]);

  useEffect(() => {
    return () => {
      courtyardShaderMat?.dispose();
    };
  }, [courtyardShaderMat]);

  const skyCloudShaderMat = useMemo(() => {
    if (isStarter || isOcean || isVolcano) return null;
    const df0 = dayFactorRef.current;
    return new THREE.ShaderMaterial({
      ...(() => {
        if (!flow) {
          return { vertexShader: SKY_CLOUD_VERTEX_SHADER, fragmentShader: SKY_CLOUD_FRAGMENT_SHADER };
        }
        const built = addFieldFlowShaders(SKY_CLOUD_VERTEX_SHADER, SKY_CLOUD_FRAGMENT_SHADER);
        return { vertexShader: built.vertex, fragmentShader: built.fragment };
      })(),
      uniforms: {
        ...flow,
        uTime: { value: 0 },
        uDayFactor: { value: df0 },
        uSkyDeep: {
          value: new THREE.Color().lerpColors(dayColors.skyDeepNight, dayColors.skyDeepDay, df0),
        },
        uSkyHorizon: {
          value: new THREE.Color().lerpColors(dayColors.skyHorizonNight, dayColors.skyHorizonDay, df0),
        },
        uCloudLit: {
          value: new THREE.Color().lerpColors(dayColors.cloudLitNight, dayColors.cloudLitDay, df0),
        },
        uCloudShadow: {
          value: new THREE.Color().lerpColors(dayColors.cloudShadowNight, dayColors.cloudShadowDay, df0),
        },
        uAccentGlow: {
          value: new THREE.Color().lerpColors(dayColors.accentGlowNight, dayColors.accentGlowDay, df0),
        },
      },
    });
  }, [isOcean, isVolcano, dayFactorRef, flow, dayColors]);

  useEffect(() => {
    return () => {
      skyCloudShaderMat?.dispose();
    };
  }, [skyCloudShaderMat]);

  const oceanShaderMat = useMemo(() => {
    if (biome !== 'OCEAN') return null;
    return new THREE.ShaderMaterial({
      ...(() => {
        if (!flow) return { vertexShader: OCEAN_VERTEX_SHADER, fragmentShader: OCEAN_FRAGMENT_SHADER };
        const built = addFieldFlowShaders(OCEAN_VERTEX_SHADER, OCEAN_FRAGMENT_SHADER);
        return { vertexShader: built.vertex, fragmentShader: built.fragment };
      })(),
      uniforms: {
        ...flow,
        uTime: { value: 0 },
        uDayFactor: { value: dayFactorRef.current },
        uZSign: { value: zSign },
      },
    });
  }, [biome, zSign, dayFactorRef, flow]);

  const magmaShaderMat = useMemo(() => {
    if (biome !== 'VOLCANO') return null;
    return new THREE.ShaderMaterial({
      ...(() => {
        if (!flow) return { vertexShader: MAGMA_VERTEX_SHADER, fragmentShader: MAGMA_FRAGMENT_SHADER };
        const built = addFieldFlowShaders(MAGMA_VERTEX_SHADER, MAGMA_FRAGMENT_SHADER);
        return { vertexShader: built.vertex, fragmentShader: built.fragment };
      })(),
      uniforms: {
        ...flow,
        uTime: { value: 0 },
        uDayFactor: { value: dayFactorRef.current },
      },
    });
  }, [biome, dayFactorRef, flow]);

  useEffect(() => {
    return () => {
      oceanShaderMat?.dispose();
    };
  }, [oceanShaderMat]);

  useEffect(() => {
    return () => {
      magmaShaderMat?.dispose();
    };
  }, [magmaShaderMat]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const df = dayFactorRef.current;

    if (oceanShaderMat) {
      oceanShaderMat.uniforms.uTime.value = t;
      oceanShaderMat.uniforms.uDayFactor.value = df;
    }
    if (magmaShaderMat) {
      magmaShaderMat.uniforms.uTime.value = t;
      magmaShaderMat.uniforms.uDayFactor.value = df;
    }
    if (courtyardShaderMat) {
      courtyardShaderMat.uniforms.uTime.value = t;
      courtyardShaderMat.uniforms.uDayFactor.value = df;
    }
    if (slabMatRef.current) {
      slabMatRef.current.color.lerpColors(dayColors.surfaceNight, dayColors.surfaceDay, df);
    }
    stoneMixUniforms.uDayFactor.value = df;
    stoneMixUniforms.uTime.value = t;
    if (skyCloudShaderMat) {
      skyCloudShaderMat.uniforms.uTime.value = t;
      skyCloudShaderMat.uniforms.uDayFactor.value = df;
      skyCloudShaderMat.uniforms.uSkyDeep.value.lerpColors(
        dayColors.skyDeepNight,
        dayColors.skyDeepDay,
        df,
      );
      skyCloudShaderMat.uniforms.uSkyHorizon.value.lerpColors(
        dayColors.skyHorizonNight,
        dayColors.skyHorizonDay,
        df,
      );
      skyCloudShaderMat.uniforms.uCloudLit.value.lerpColors(
        dayColors.cloudLitNight,
        dayColors.cloudLitDay,
        df,
      );
      skyCloudShaderMat.uniforms.uCloudShadow.value.lerpColors(
        dayColors.cloudShadowNight,
        dayColors.cloudShadowDay,
        df,
      );
      skyCloudShaderMat.uniforms.uAccentGlow.value.lerpColors(
        dayColors.accentGlowNight,
        dayColors.accentGlowDay,
        df,
      );
    }
  });

  const waterSegments = fxQuality === 'high' ? 64 : 36;
  const cloudSegments = fxQuality === 'high' ? 48 : 28;

  return (
    <group>
      {/* Outer half surround plane: Sunlit Temple Courtyard (non-diorama split/transition) / Ocean / Magma / Sky Clouds */}
      {isStarter && !transparentSurround && !dioramaSurround && courtyardShaderMat ? (
        <mesh
          name="field-flow-surface"
          key={`surround-temple-${side}`}
          position={[0, -0.14, 8.98 * zSign]}
          rotation={[-Math.PI / 2, 0, 0]}
          material={courtyardShaderMat}
          receiveShadow={fxQuality === 'high'}
        >
          <planeGeometry args={[48, 18, 36, 18]} />
        </mesh>
      ) : isStarter && (transparentSurround || dioramaSurround) ? null : isOcean && oceanShaderMat ? (
        <mesh
          name="field-flow-surface"
          key={`surround-ocean-${side}`}
          position={[0, -0.24, 6.5 * zSign]}
          rotation={[-Math.PI / 2, 0, 0]}
          material={oceanShaderMat}
          receiveShadow={fxQuality === 'high'}
        >
          <planeGeometry args={[32, 13, waterSegments, Math.round(waterSegments / 2)]} />
        </mesh>
      ) : isVolcano && magmaShaderMat ? (
        <mesh
          name="field-flow-surface"
          key={`surround-volcano-${side}`}
          position={[0, -0.2, 6.5 * zSign]}
          rotation={[-Math.PI / 2, 0, 0]}
          material={magmaShaderMat}
          receiveShadow={fxQuality === 'high'}
        >
          <planeGeometry args={[32, 13, waterSegments, Math.round(waterSegments / 2)]} />
        </mesh>
      ) : (
        skyCloudShaderMat && (
          <mesh
            name="field-flow-surface"
            key={`surround-sky-${side}-${biome}`}
            position={[0, -1.55, 9.0 * zSign]}
            rotation={[-Math.PI / 2, 0, 0]}
            material={skyCloudShaderMat}
          >
            <planeGeometry args={[44, 18, cloudSegments, Math.round(cloudSegments / 2)]} />
          </mesh>
        )
      )}

      {/* Unified sculpted stone tabletop preserves exact 3D slot/card alignment across all 8 biomes. */}
      <group key={`platform-${side}-${biome}`}>
        <group position={[0, -0.09, 2.02 * zSign]}>
          <mesh name="field-flow-surface" geometry={deckGeometry} castShadow={fxQuality === 'high'} receiveShadow={fxQuality === 'high'}>
            <meshStandardMaterial
              ref={slabMatRef}
              map={stonePair.day}
              color={palette.surfaceDay}
              roughness={palette.roughness}
              metalness={palette.metalness}
              bumpMap={stonePair.day}
              bumpScale={0.012}
              onBeforeCompile={shader => {
                arenaSurfaceMaterial(shader, 'STONE');
                Object.assign(shader.uniforms, stoneMixUniforms);
                shader.vertexShader = shader.vertexShader
                  .replace('#include <common>', '#include <common>\nvarying vec2 vArenaXZ;')
                  .replace(
                    '#include <begin_vertex>',
                    '#include <begin_vertex>\nvArenaXZ = (modelMatrix * vec4(transformed, 1.0)).xz;',
                  );
                shader.fragmentShader = shader.fragmentShader
                  .replace(
                    '#include <common>',
                    '#include <common>\nvarying vec2 vArenaXZ;\nuniform sampler2D uNightStoneMap;\nuniform float uDayFactor;\nuniform float uStoneHalfOffset;\nuniform float uTime;\nuniform float uIsStarter;\nuniform float uChristmasTheme;',
                  )
                  .replace(
                    '#include <map_fragment>',
                    `#ifdef USE_MAP
                      vec2 stoneUv = vec2(vMapUv.x, clamp(uStoneHalfOffset - vMapUv.y * 0.5, 0.002, 0.998));
                      vec4 dayStoneTexel = texture2D(map, stoneUv);
                      vec4 nightStoneTexel = texture2D(uNightStoneMap, stoneUv);
                      if (uIsStarter > 0.5) {
                        vec4 moonlitTile = vec4(
                          mix(dayStoneTexel.rgb * vec3(0.40, 0.49, 0.68), nightStoneTexel.rgb * vec3(0.68, 0.76, 0.90), 0.30),
                          1.0
                        );
                        diffuseColor *= mix(moonlitTile, dayStoneTexel, uDayFactor);
                      } else {
                        diffuseColor *= mix(nightStoneTexel, dayStoneTexel, uDayFactor);
                      }
                      if (uIsStarter > 0.5) {
                        if (uChristmasTheme > 0.5) {
                          // Cool winter slate / frosted silver-blue stone tabletop with light snow dusting
                          float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
                          vec3 coolDayStone = mix(vec3(lum) * vec3(0.84, 0.93, 1.04), diffuseColor.rgb * vec3(0.76, 0.88, 1.02), 0.24);
                          vec3 coolNightStone = mix(vec3(lum) * vec3(0.58, 0.72, 0.96), diffuseColor.rgb * vec3(0.64, 0.76, 0.98), 0.25);
                          diffuseColor.rgb = mix(coolNightStone, coolDayStone, uDayFactor);

                          // Soft procedural snow dusting (heavier around outer edges & corners, light & clean over card slots)
                          float n1 = sin(vArenaXZ.x * 1.45 + sin(vArenaXZ.y * 1.35)) * 0.5 + 0.5;
                          float n2 = cos(vArenaXZ.x * 3.1 - vArenaXZ.y * 2.7) * 0.5 + 0.5;
                          float snowPatch = smoothstep(0.48, 0.88, n1 * 0.65 + n2 * 0.35);
                          float rimX = smoothstep(3.9, 5.55, abs(vArenaXZ.x));
                          float rimZ = smoothstep(2.75, 3.92, abs(vArenaXZ.y));
                          float cornerSnow = smoothstep(4.9, 6.5, length(vArenaXZ));
                          float edgeSnow = clamp(max(max(rimX * 0.75, rimZ * 0.75), cornerSnow * 0.85), 0.0, 1.0);
                          float centerClear = smoothstep(1.35, 2.55, length(vArenaXZ));
                          float totalSnow = clamp((edgeSnow * (0.42 + 0.45 * snowPatch) + snowPatch * 0.18) * centerClear, 0.0, 0.74);

                          vec3 snowDustCol = mix(vec3(0.68, 0.82, 0.98), vec3(0.96, 0.99, 1.0), uDayFactor);
                          diffuseColor.rgb = mix(diffuseColor.rgb, snowDustCol, totalSnow);

                          // Subtle frosty winter sky tint (kept soft to prevent upper-right glare)
                          float winterLift = smoothstep(0.6, 5.4, vArenaXZ.x) * smoothstep(2.2, -3.6, vArenaXZ.y);
                          diffuseColor.rgb += vec3(0.74, 0.90, 1.0) * (winterLift * mix(0.08, 0.025, uDayFactor));
                        } else {
                          // Left temple column & gently swaying tree-canopy gobo shadow crossing onto the stone slab
                          float leftSpan = 1.0 - smoothstep(-5.6, -1.75, vArenaXZ.x);
                          float diagShadow = smoothstep(-2.4, 3.2, -vArenaXZ.x - vArenaXZ.y * 0.42);
                          float leafWaveA = sin(vArenaXZ.x * 2.3 + vArenaXZ.y * 1.9 + uTime * 0.85);
                          float leafWaveB = cos(vArenaXZ.y * 2.7 - vArenaXZ.x * 1.4 - uTime * 0.65);
                          float dappled = smoothstep(-0.35, 0.72, leafWaveA * 0.55 + leafWaveB * 0.45);
                          float goboMask = clamp(leftSpan * (0.48 + 0.52 * diagShadow) * (0.45 + 0.55 * dappled), 0.0, 1.0);
                          vec3 goboTint = mix(vec3(0.70, 0.76, 0.94), vec3(0.76, 0.72, 0.80), uDayFactor);
                          diffuseColor.rgb *= mix(vec3(1.0), goboTint, goboMask * 0.48);

                          // Dramatic diagonal sunlight (Day) & silvery moonlight (Night) wash from upper-right opening
                          float sunLift = smoothstep(0.6, 5.4, vArenaXZ.x) * smoothstep(2.2, -3.6, vArenaXZ.y);
                          vec3 dayShaftTint = vec3(1.0, 0.92, 0.72);
                          vec3 nightShaftTint = vec3(0.56, 0.74, 1.0);
                          diffuseColor.rgb += dayShaftTint * (sunLift * 0.22 * uDayFactor);
                          diffuseColor.rgb += nightShaftTint * (sunLift * 0.24 * (1.0 - uDayFactor));
                        }
                      }
                    #endif`,
                  );
                useFieldFlowShader(shader, flow);
              }}
              customProgramCacheKey={() =>
                flow
                  ? `arena-flow-stone-${isStarter ? 'temple' : 'std'}${CHRISTMAS_ARENA_THEME ? '-xmas' : ''}`
                  : `arena-stone-${isStarter ? 'temple' : 'std'}${CHRISTMAS_ARENA_THEME ? '-xmas' : ''}`
              }
            />
          </mesh>
          <ArenaSculptedRim3D
            flow={flow}
            biome={biome}
            side={zSign}
            shadow={fxQuality === 'high'}
            dayFactorRef={dayFactorRef}
          />
        </group>
      </group>
    </group>
  );
};

export function shouldUseTransparentStarterSurround(opts: {
  topBiome: ArenaBiome;
  bottomBiome: ArenaBiome;
  flow?: FlowUniforms;
  transparentBackdrop?: boolean;
  hideInlay?: boolean;
  includedHalves?: FieldHalves;
}): boolean {
  const isFlowActive = Boolean(opts.flow && opts.flow.uFieldFlowSide.value !== 0);
  const allowedByBackdrop = opts.transparentBackdrop ?? true;
  return (
    allowedByBackdrop &&
    !isFlowActive &&
    opts.topBiome === 'STONE' &&
    opts.bottomBiome === 'STONE' &&
    !opts.hideInlay &&
    opts.includedHalves?.top !== false &&
    opts.includedHalves?.bottom !== false
  );
}

interface FieldBiomeTerrain3DProps {
  flow?: FlowUniforms;
  hideInlay?: boolean;
  transparentBackdrop?: boolean;
  dioramaSurround?: boolean;
  includedHalves?: FieldHalves;
  flowHalves?: FieldHalves;
  dayFactorRef: React.MutableRefObject<number>;
  playerBiome: ArenaBiome;
  aiBiome: ArenaBiome;
  fxQuality: ArenaFxQuality;
  turnsUntilShift: number;
  turnNumber?: number;
  activeManaColors?: readonly ManaColor[];
}

export const FieldBiomeTerrain3D: React.FC<FieldBiomeTerrain3DProps> = ({
  flow,
  hideInlay = false,
  transparentBackdrop = false,
  dioramaSurround = false,
  includedHalves,
  flowHalves,
  dayFactorRef,
  playerBiome,
  aiBiome,
  fxQuality,
  turnsUntilShift: _turnsUntilShift,
  turnNumber,
  activeManaColors = [],
}) => {
  const { topBiome, bottomBiome, hasRift } = useMemo(
    () => resolveEffectiveBiomes(playerBiome, aiBiome),
    [playerBiome, aiBiome],
  );

  const topPalette = BIOME_PALETTES[topBiome];
  const bottomPalette = BIOME_PALETTES[bottomBiome];

  const riftMat = useMemo(() => {
    if (!hasRift) return null;
    return new THREE.ShaderMaterial({
      vertexShader: RIFT_VERTEX_SHADER,
      fragmentShader: RIFT_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uTopColor: { value: new THREE.Color(topPalette.runeDay) },
        uBottomColor: { value: new THREE.Color(bottomPalette.runeDay) },
      },
    });
  }, [hasRift, topPalette.runeDay, bottomPalette.runeDay]);

  useEffect(() => {
    return () => {
      riftMat?.dispose();
    };
  }, [riftMat]);

  const riftColors = useMemo(
    () => ({
      topDay: new THREE.Color(topPalette.runeDay),
      topNight: new THREE.Color(topPalette.runeNight),
      botDay: new THREE.Color(bottomPalette.runeDay),
      botNight: new THREE.Color(bottomPalette.runeNight),
    }),
    [topPalette, bottomPalette],
  );

  const isPureStarter = shouldUseTransparentStarterSurround({
    topBiome,
    bottomBiome,
    flow,
    transparentBackdrop,
    hideInlay,
    includedHalves,
  });
  const useDioramaSurround = Boolean(dioramaSurround && isPureStarter);

  const unifiedCourtyardPair = useMemo(() => {
    if (!useDioramaSurround || hideInlay) return null;
    const day = createPainterlyTexture(PAINTERLY_ARENA_URLS.sunlitCourtyardDay, { anisotropy: 4 });
    const night = createPainterlyTexture(PAINTERLY_ARENA_URLS.sunlitCourtyardNight, { anisotropy: 4 });
    day.wrapS = day.wrapT = THREE.MirroredRepeatWrapping;
    night.wrapS = night.wrapT = THREE.MirroredRepeatWrapping;
    return { day, night };
  }, [useDioramaSurround, hideInlay]);

  const unifiedCourtyardMat = useMemo(() => {
    if (!unifiedCourtyardPair) return null;
    return new THREE.ShaderMaterial({
      vertexShader: SUNLIT_COURTYARD_VERTEX_SHADER,
      fragmentShader: SUNLIT_COURTYARD_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: true,
      uniforms: {
        uCourtyardDay: { value: unifiedCourtyardPair.day },
        uCourtyardNight: { value: unifiedCourtyardPair.night },
        uTime: { value: 0 },
        uDayFactor: { value: dayFactorRef.current },
        uOpenSkyAlpha: { value: 0.0 },
        uChristmasTheme: { value: CHRISTMAS_ARENA_THEME ? 1.0 : 0.0 },
        uRearCliffZ: { value: CHRISTMAS_REAR_CLIFF_Z },
      },
    });
  }, [unifiedCourtyardPair, dayFactorRef]);

  useEffect(() => {
    return () => {
      unifiedCourtyardMat?.dispose();
      unifiedCourtyardPair?.day.dispose();
      unifiedCourtyardPair?.night.dispose();
    };
  }, [unifiedCourtyardMat, unifiedCourtyardPair]);

  const tabletopShadowMat = useMemo(() => {
    if (!isPureStarter) return null;
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        uniform float uDayFactor;
        void main() {
          vec2 p = abs(vUv - 0.5) * 2.0;
          float rx = max(p.x - 0.72, 0.0) / 0.28;
          float ry = max(p.y - 0.68, 0.0) / 0.32;
          float dist = length(vec2(rx, ry));
          float coreContact = (1.0 - smoothstep(0.0, 0.55, dist)) * mix(0.56, 0.44, uDayFactor);
          float outerAo = (1.0 - smoothstep(0.15, 1.0, dist)) * mix(0.32, 0.24, uDayFactor);
          float alpha = clamp(coreContact + outerAo * 0.5, 0.0, 0.72);
          vec3 tint = mix(vec3(0.03, 0.05, 0.14), vec3(0.16, 0.10, 0.05), uDayFactor);
          gl_FragColor = vec4(tint, alpha);
        }
      `,
      uniforms: {
        uDayFactor: { value: dayFactorRef.current },
      },
    });
  }, [isPureStarter, dayFactorRef]);

  useEffect(() => {
    return () => {
      tabletopShadowMat?.dispose();
    };
  }, [tabletopShadowMat]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const df = dayFactorRef.current;

    if (tabletopShadowMat) {
      tabletopShadowMat.uniforms.uDayFactor.value = df;
    }

    if (unifiedCourtyardMat) {
      unifiedCourtyardMat.uniforms.uTime.value = t;
      unifiedCourtyardMat.uniforms.uDayFactor.value = df;
    }

    if (riftMat) {
      riftMat.uniforms.uTime.value = t;
      riftMat.uniforms.uTopColor.value.lerpColors(riftColors.topNight, riftColors.topDay, df);
      riftMat.uniforms.uBottomColor.value.lerpColors(
        riftColors.botNight,
        riftColors.botDay,
        df,
      );
    }
  });

  return (
    <group>
      {!hideInlay && isPureStarter && !useDioramaSurround && tabletopShadowMat && (
        <mesh
          name="starter-tabletop-ground-shadow"
          position={[0, -0.16, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          material={tabletopShadowMat}
        >
          <planeGeometry args={[13.4, 9.6]} />
        </mesh>
      )}

      {!hideInlay && useDioramaSurround && unifiedCourtyardMat && (
        <mesh
          name="starter-diorama-courtyard"
          position={[0, -0.14, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          renderOrder={1}
          material={unifiedCourtyardMat}
          receiveShadow={fxQuality === 'high'}
        >
          <planeGeometry args={[56, 40, 44, 30]} />
        </mesh>
      )}

      {!hideInlay && useDioramaSurround && (
        <mesh
          name="starter-diorama-shadow-catcher"
          position={[0, -0.135, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          renderOrder={2}
          receiveShadow
        >
          <planeGeometry args={[36, 26]} />
          <shadowMaterial transparent depthWrite={false} opacity={0.26} />
        </mesh>
      )}

      {includedHalves?.top !== false && (
        <BiomeHalfTerrain
          flow={flowHalves?.top !== false ? flow : undefined}
          side="top"
          biome={topBiome}
          dayFactorRef={dayFactorRef}
          fxQuality={fxQuality}
          transparentSurround={isPureStarter && !useDioramaSurround}
          dioramaSurround={useDioramaSurround}
        />
      )}

      {includedHalves?.bottom !== false && (
        <BiomeHalfTerrain
          flow={flowHalves?.bottom !== false ? flow : undefined}
          side="bottom"
          biome={bottomBiome}
          dayFactorRef={dayFactorRef}
          fxQuality={fxQuality}
          transparentSurround={isPureStarter && !useDioramaSurround}
          dioramaSurround={useDioramaSurround}
        />
      )}

      {/* Keep the unified painterly Astrolabe with 7 reactive mana gems across all 8 biomes */}
      {!hideInlay && (
        <StarterArenaInlay
          dayFactorRef={dayFactorRef}
          fxQuality={fxQuality}
          activeManaColors={activeManaColors}
          turnNumber={turnNumber}
        />
      )}

      {/* Split-Biome Animated Arcane Rift Energy Seam along z = 0 */}
      {!hideInlay && hasRift && riftMat && (
        <mesh position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]} material={riftMat}>
          <planeGeometry args={[24, 0.72]} />
        </mesh>
      )}
    </group>
  );
};
