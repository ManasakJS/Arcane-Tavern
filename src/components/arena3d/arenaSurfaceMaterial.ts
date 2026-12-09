import type { MeshStandardMaterial } from 'three';
import type { ArenaBiome } from './FieldBiomeTerrain3D';

const profiles: Record<ArenaBiome, readonly [number,number,number]> = {
  STONE: [.26,.37,.024], CITADEL: [.18,.54,.012], SANCTUARY: [.13,.30,.010],
  OCEAN: [.11,.19,.008], FOREST: [.25,.29,.020], NECROPOLIS: [.22,.40,.020],
  VOLCANO: [.36,.55,.029], CHRONOS: [.09,.16,.007],
};

const grain = `
varying vec3 vArenaSurface;
uniform vec3 arenaGrainProfile;
float arenaHash(vec3 p) {
  p = fract(p * .3183099 + vec3(.11,.71,.37));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float arenaNoise(vec3 p) {
  vec3 i=floor(p), f=fract(p);
  f=f*f*(3.0-2.0*f);
  return mix(
    mix(mix(arenaHash(i),arenaHash(i+vec3(1,0,0)),f.x),mix(arenaHash(i+vec3(0,1,0)),arenaHash(i+vec3(1,1,0)),f.x),f.y),
    mix(mix(arenaHash(i+vec3(0,0,1)),arenaHash(i+vec3(1,0,1)),f.x),mix(arenaHash(i+vec3(0,1,1)),arenaHash(i+vec3(1,1,1)),f.x),f.y),f.z);
}
`;

// One object-space grain pass per solid batch. Unlike a flat overlay, its subtle
// height gradient follows the real contours under both day and night lights.
export function arenaSurfaceMaterial(shader: Parameters<MeshStandardMaterial['onBeforeCompile']>[0], biome: ArenaBiome) {
  const profile=profiles[biome];
  shader.uniforms.arenaGrainProfile={value:[...profile]};
  shader.vertexShader=shader.vertexShader
    .replace('#include <common>','#include <common>\nvarying vec3 vArenaSurface;')
    .replace('#include <begin_vertex>','#include <begin_vertex>\n vArenaSurface=position;');
  shader.fragmentShader=shader.fragmentShader
    .replace('#include <common>','#include <common>\n'+grain)
    .replace('#include <color_fragment>',`
      #include <color_fragment>
      float ledge=arenaNoise(vArenaSurface*vec3(3.8,20.5,3.2));
      float grit=arenaNoise(vArenaSurface*33.0);
      float weather=arenaNoise(vArenaSurface*5.6);
      float wear=mix(weather,ledge,arenaGrainProfile.y)*.73+grit*.27;
      diffuseColor.rgb*=.93+(wear-.40)*arenaGrainProfile.x*2.1;
    `)
    .replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor+(wear-.44)*.27,.22,1.0);
    `)
    .replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      vec3 edgeDx=dFdx(-vViewPosition), edgeDy=dFdy(-vViewPosition);
      vec3 rx=cross(edgeDy,normal), ry=cross(normal,edgeDx);
      float det=dot(edgeDx,rx)*faceDirection;
      float detailHeight=wear*arenaGrainProfile.z;
      vec3 grad=sign(det)*(dFdx(detailHeight)*rx+dFdy(detailHeight)*ry);
      normal=normalize(max(abs(det),1e-5)*normal-grad);
    `);
}
