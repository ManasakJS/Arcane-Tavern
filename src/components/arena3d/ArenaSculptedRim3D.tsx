import { useEffect,useMemo } from 'react';
import type { ArenaBiome } from './FieldBiomeTerrain3D';
import { arenaSurfaceMaterial } from './arenaSurfaceMaterial';
import { sculptRim } from './arenaWorldGeometry';

export function ArenaSculptedRim3D({biome,side,shadow}:{biome:ArenaBiome;side:number;shadow:boolean}){
 const {solid,inlays}=useMemo(()=>sculptRim(biome,side),[biome,side]);
 useEffect(()=>()=>{solid.dispose();inlays.dispose();},[solid,inlays]);
 return <>
  <mesh geometry={solid} receiveShadow={shadow}>
   <meshStandardMaterial vertexColors roughness={.73} metalness={biome==='CHRONOS'?.32:.12} onBeforeCompile={s=>arenaSurfaceMaterial(s,biome)}/>
  </mesh>
  <mesh geometry={inlays}><meshBasicMaterial vertexColors toneMapped={false} transparent opacity={.66}/></mesh>
 </>;
}
