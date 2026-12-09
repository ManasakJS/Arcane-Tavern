import type { MeshStandardMaterial } from 'three';
import { arenaSurfaceMaterial } from './arenaSurfaceMaterial';

/** Object-space basalt relief; noise fades before it becomes a screen pixel. */
export function volcanicMarginMaterial(
  shader: Parameters<MeshStandardMaterial['onBeforeCompile']>[0],
  detailed: boolean,
) {
  arenaSurfaceMaterial(shader, 'VOLCANO');
  shader.fragmentShader = shader.fragmentShader
    .replace('float weather=arenaNoise(vArenaSurface*5.6);', `
      float weather=arenaNoise(vArenaSurface*5.6);
      vec3 p = vArenaSurface;
      float foot = length(fwidth(p));
      float materialMask = weather * .67 + ledge * .33;
      float poreMask = ${detailed ? '1.0-smoothstep(.008,.037,foot)' : '0.0'};
      float poreNoise = ${detailed ? 'arenaNoise(p*84.0)' : '0.5'};
      float pits = smoothstep(.61,.77,poreNoise) * poreMask;
      float mineral = grit;
      float grainWeight = (1.0-smoothstep(.018,.073,foot));
      float chips = smoothstep(.56,.82,mineral) * grainWeight;
      float strata = arenaNoise(vec3(p.x*8.0 + p.z*3.3, p.y*53.0 + weather*3.1, p.z*8.4));
      float glass = smoothstep(.58,.73,materialMask) * (1.0 - pits);
      diffuseColor.rgb *= mix(vec3(.80,.82,.87),vec3(1.11,1.03,.92),materialMask);
      diffuseColor.rgb *= .89 + strata*.24 - pits*.21 + chips*.22;
      diffuseColor.rgb += vec3(.031,.033,.037)*chips; 
    `)
    .replace('roughnessFactor=clamp(roughnessFactor+(wear-.44)*.27,.22,1.0);', `
      roughnessFactor=clamp(mix(.87,.31,glass)+(wear-.44)*.20+pits*.16,.25,.97);
    `)
    .replace('float detailHeight=wear*arenaGrainProfile.z;', `
      float detailHeight=wear*.015 + strata*.007 + chips*.003 - pits*.004;
    `);
}
