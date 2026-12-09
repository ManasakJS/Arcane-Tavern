import {useEffect,useMemo} from 'react';
import {sculptBackdrop} from './arenaWorldGeometry';
import {arenaSurfaceMaterial} from './arenaSurfaceMaterial';
import type {ArenaBiome} from './FieldBiomeTerrain3D';

export function ArenaBackdropSculpt3D({biome,side}:{biome:ArenaBiome;side:number}){
 const {surface,sparks}=useMemo(()=>sculptBackdrop(biome,side),[biome,side]);
 useEffect(()=>()=>{surface.dispose();sparks?.dispose();},[surface,sparks]);
 return <group name={`arena-backdrop-${biome.toLowerCase()}`}>
  <mesh geometry={surface}>
   <meshStandardMaterial vertexColors roughness={.85} metalness={biome==='CHRONOS'?.23:.04} onBeforeCompile={s=>arenaSurfaceMaterial(s,biome)}/>
  </mesh>
  {sparks&&<mesh geometry={sparks}><meshBasicMaterial vertexColors transparent opacity={.67} toneMapped={false}/></mesh>}
 </group>;
}
