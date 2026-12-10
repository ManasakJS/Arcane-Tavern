import { useFieldFlowShader, type FlowUniforms } from './fieldFlowMaterial';
import { useEffect,useMemo } from 'react';
import type { ArenaBiome } from './FieldBiomeTerrain3D';
import { arenaSurfaceMaterial } from './arenaSurfaceMaterial';
import { sculptRim } from './arenaWorldGeometry';

export function ArenaSculptedRim3D({biome,side,shadow,flow}:{biome:ArenaBiome;side:number;shadow:boolean;flow?:FlowUniforms}){
 const {solid,inlays}=useMemo(()=>sculptRim(biome,side),[biome,side]);
 useEffect(()=>()=>{solid.dispose();inlays.dispose();},[solid,inlays]);
 return <>
  <mesh name="field-flow-surface" geometry={solid} receiveShadow={shadow}>
   <meshStandardMaterial vertexColors roughness={.73} metalness={biome==='CHRONOS'?.32:.12} onBeforeCompile={s=>{arenaSurfaceMaterial(s,biome);useFieldFlowShader(s,flow);}} customProgramCacheKey={()=>flow?"arena-flow-rim":"arena-rim"}/>
  </mesh>
  <mesh name="field-flow-surface" geometry={inlays}><meshBasicMaterial vertexColors toneMapped={false} transparent opacity={.66} onBeforeCompile={s=>useFieldFlowShader(s,flow)} customProgramCacheKey={()=>flow?"arena-flow-rim-ink":"arena-rim-ink"}/></mesh>
 </>;
}
