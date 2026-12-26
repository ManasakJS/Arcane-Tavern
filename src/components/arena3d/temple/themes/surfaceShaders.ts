import * as THREE from 'three';
import type {
  TempleMaterialPatch,
  TempleSurfaceOverlaySpec,
  TempleSurfaceOverlayTarget,
} from './types';

/**
 * Applies optional scalar & color overrides from a Theme Pack onto a MeshStandardMaterial.
 * Leaves untouched any property not specified in `patch`.
 */
export function applyMaterialPatch(
  material: THREE.MeshStandardMaterial,
  patch?: TempleMaterialPatch,
): void {
  if (!patch) return;
  if (patch.color !== undefined) material.color.set(patch.color);
  if (patch.roughness !== undefined) material.roughness = patch.roughness;
  if (patch.metalness !== undefined) material.metalness = patch.metalness;
  if (patch.emissive !== undefined) material.emissive.set(patch.emissive);
  if (patch.emissiveIntensity !== undefined) material.emissiveIntensity = patch.emissiveIntensity;
  if (patch.envMapIntensity !== undefined) material.envMapIntensity = patch.envMapIntensity;
  material.needsUpdate = true;
}

/**
 * Safely injects a GPU World-Normal Snow Cap / Frost Glaze shader hook into any
 * MeshStandardMaterial (including InstancedMesh & materials that already define `onBeforeCompile`,
 * such as courtyard flagstones or mortar vignette).
 *
 * - Zero extra draw calls or geometry duplication.
 * - On `'board'`, strictly preserves a clean high-contrast central card-reading zone while
 *   applying frost along the outer marble border and micro-glaze across the slab.
 */
export function applySurfaceOverlayToMaterial(
  material: THREE.MeshStandardMaterial,
  overlay: TempleSurfaceOverlaySpec | undefined,
  target: TempleSurfaceOverlayTarget,
): void {
  if (!overlay) return;

  const strength =
    target === 'board'
      ? overlay.boardFrostStrength
      : target === 'courtyard'
        ? overlay.courtyardStrength
        : overlay.strength;

  if (strength <= 0.001) return;

  const prevCompile = Object.prototype.hasOwnProperty.call(material, 'onBeforeCompile')
    ? material.onBeforeCompile
    : undefined;
  const prevCacheKey = Object.prototype.hasOwnProperty.call(material, 'customProgramCacheKey')
    ? material.customProgramCacheKey.bind(material)
    : undefined;
  // All targets & strengths execute identical GLSL driven purely by uniforms —
  // sharing one cache key avoids 3-4 redundant D3D11/ANGLE PBR shader compilations.
  const overlayKey = `temple-overlay-${overlay.kind}`;

  const snowColor = new THREE.Color(overlay.snowColor);
  const frostTint = new THREE.Color(overlay.frostTint);
  const isBoard = target === 'board' ? 1.0 : 0.0;
  const isCliff = target === 'cliff' ? 1.0 : 0.0;
  const minNormalY = overlay.minNormalY;
  const snowRoughness = overlay.snowRoughness;

  material.customProgramCacheKey = () => {
    const base = prevCacheKey ? prevCacheKey() : '';
    return base ? `${base}|${overlayKey}` : overlayKey;
  };

  material.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) {
      prevCompile.call(material, shader, renderer);
    }

    shader.uniforms.uThemeSnowColor = { value: snowColor };
    shader.uniforms.uThemeFrostTint = { value: frostTint };
    shader.uniforms.uThemeSnowMinY = { value: minNormalY };
    shader.uniforms.uThemeSnowStrength = { value: strength };
    shader.uniforms.uThemeSnowRoughness = { value: snowRoughness };
    shader.uniforms.uThemeIsBoard = { value: isBoard };
    shader.uniforms.uThemeIsCliff = { value: isCliff };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vThemeWorldPos;
varying vec3 vThemeWorldNormal;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
{
  vec4 themeLocalPos = vec4(transformed, 1.0);
  vec3 themeLocalNorm = objectNormal;
  #ifdef USE_INSTANCING
    themeLocalPos = instanceMatrix * themeLocalPos;
    themeLocalNorm = mat3(instanceMatrix) * themeLocalNorm;
  #endif
  vThemeWorldPos = (modelMatrix * themeLocalPos).xyz;
  vThemeWorldNormal = normalize(mat3(modelMatrix) * themeLocalNorm);
}`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec3 uThemeSnowColor;
uniform vec3 uThemeFrostTint;
uniform float uThemeSnowMinY;
uniform float uThemeSnowStrength;
uniform float uThemeSnowRoughness;
uniform float uThemeIsBoard;
uniform float uThemeIsCliff;
varying vec3 vThemeWorldPos;
varying vec3 vThemeWorldNormal;

float themeSnowNoise(vec2 p) {
  float a = sin(p.x * 1.9 + cos(p.y * 1.7));
  float b = cos(p.x * 4.3 - p.y * 3.8);
  return 0.5 + 0.32 * a + 0.18 * b;
}`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
{
  vec3 themeWN = normalize(vThemeWorldNormal);
  float themeDrift = themeSnowNoise(vThemeWorldPos.xz * 0.72 + vec2(vThemeWorldPos.y * 0.85, 0.0));
  float themeUpMask = smoothstep(uThemeSnowMinY, uThemeSnowMinY + 0.34, themeWN.y + (themeDrift - 0.5) * 0.24);
  float themeFrostMask = smoothstep(0.12, 0.72, themeWN.y + (themeDrift - 0.5) * 0.28);

  if (uThemeIsBoard > 0.5) {
    // Keep the playable center high-contrast for card art/text; frost gathers gently along the outer marble rim
    float edgeX = smoothstep(3.65, 5.15, abs(vThemeWorldPos.x));
    float edgeZ = smoothstep(2.45, 3.60, abs(vThemeWorldPos.z));
    float rimMask = clamp(max(edgeX, edgeZ) * (0.68 + 0.32 * themeDrift), 0.0, 1.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * mix(vec3(1.0), uThemeFrostTint, 0.45), uThemeSnowStrength * 0.55);
    diffuseColor.rgb = mix(diffuseColor.rgb, uThemeSnowColor, rimMask * uThemeSnowStrength);
  } else {
    float cliffWeight = mix(1.0, smoothstep(-1.45, 0.12, vThemeWorldPos.y), uThemeIsCliff);
    float snowFactor = clamp(themeUpMask * uThemeSnowStrength * cliffWeight, 0.0, 0.94);
    float frostFactor = clamp(themeFrostMask * uThemeSnowStrength * 0.38 * cliffWeight, 0.0, 0.55);
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb, uThemeFrostTint, 0.5), frostFactor);
    diffuseColor.rgb = mix(diffuseColor.rgb, uThemeSnowColor, snowFactor);
  }
}`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
{
  vec3 themeWNR = normalize(vThemeWorldNormal);
  float themeUpR = smoothstep(uThemeSnowMinY, uThemeSnowMinY + 0.34, themeWNR.y);
  float rMix = uThemeIsBoard > 0.5 ? uThemeSnowStrength * 0.25 : themeUpR * uThemeSnowStrength * 0.65;
  roughnessFactor = mix(roughnessFactor, uThemeSnowRoughness, clamp(rMix, 0.0, 0.85));
}`,
      );
  };

  material.userData.surfaceOverlayKind = overlay.kind;
  material.userData.surfaceOverlayTarget = target;
  material.needsUpdate = true;
}
