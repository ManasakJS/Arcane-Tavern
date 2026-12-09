import type { MeshStandardMaterial } from 'three';
import type { ArenaBiome } from './FieldBiomeTerrain3D';
import { arenaSurfaceMaterial } from './arenaSurfaceMaterial';
type Margin = Exclude<ArenaBiome,'STONE'|'VOLCANO'>;

const surface:Record<Margin,readonly [number,number,number]> = {
 CITADEL:[.77,.78,.015], SANCTUARY:[.65,.64,.011], OCEAN:[.52,.65,.011],
 NECROPOLIS:[.87,.85,.021], FOREST:[.85,.93,.025], CHRONOS:[.59,.44,.010],
};

/** Fade micro relief with pixel footprint, sharing the volcano's material approach. */
export function fieldMarginMaterial(shader:Parameters<MeshStandardMaterial['onBeforeCompile']>[0],biome:Margin,high:boolean){
 const [rough,grain,height]=surface[biome];
 arenaSurfaceMaterial(shader,biome);
 shader.fragmentShader=shader.fragmentShader
 .replace('float weather=arenaNoise(vArenaSurface*5.6);',`
  float weather=arenaNoise(vArenaSurface*5.6);
  vec3 p=vArenaSurface;
  float footprint=length(fwidth(p));
  float edgegrain=arenaNoise(vec3(p.x*9.2+p.z*2.2,p.y*44.0+weather*4.5,p.z*10.7));
  float pore=${high ? 'smoothstep(.58,.80,arenaNoise(p*78.0))*(1.0-smoothstep(.008,.039,footprint))' : '0.0'};
  float fleck=smoothstep(.59,.82,grit)*(1.0-smoothstep(.02,.076,footprint));
  diffuseColor.rgb*=.81+${grain.toFixed(3)}*(edgegrain*.42-pore*.26+fleck*.22);
 `)
 .replace('roughnessFactor=clamp(roughnessFactor+(wear-.44)*.27,.22,1.0);',`
  roughnessFactor=clamp(${rough.toFixed(3)}+(weather-.52)*.38+pore*.17-fleck*.12,.29,1.0);
 `)
 .replace('float detailHeight=wear*arenaGrainProfile.z;',`
  float detailHeight=wear*${height.toFixed(4)}+edgegrain*.0065-pore*.006+fleck*.003;
 `);
}
