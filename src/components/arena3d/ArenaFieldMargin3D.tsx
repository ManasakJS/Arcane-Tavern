import { useEffect,useMemo } from 'react';
import type { ArenaBiome } from './FieldBiomeTerrain3D';
import { sculptFieldMargin } from './arenaWorldGeometry';
import { fieldMarginMaterial } from './fieldMarginMaterial';
import { ArenaVolcanicMargin3D } from './ArenaVolcanicMargin3D';

type Margin = Exclude<ArenaBiome,'STONE'|'VOLCANO'>;
function ThemedMargin({biome,side,high}: {biome:Margin;side:-1|1;high:boolean}) {
 const {stone,accents,glow}=useMemo(()=>sculptFieldMargin(biome,side,high),[biome,side,high]);
 useEffect(()=>()=>{stone.dispose();accents.dispose();},[stone,accents]);
 return <group name={`arena-low-relief-${biome.toLowerCase()}`}>
  <mesh geometry={stone} receiveShadow={high}>
   <meshStandardMaterial vertexColors emissive={glow} emissiveIntensity={.045}
    metalness={biome==='CHRONOS'?.24:.08}
    customProgramCacheKey={()=>`field-margin-${biome}-${high}`} onBeforeCompile={shader=>fieldMarginMaterial(shader,biome,high)} />
  </mesh>
  <mesh geometry={accents}><meshBasicMaterial vertexColors toneMapped={false} transparent opacity={.72}/></mesh>
  {high && <pointLight color={glow} intensity={1.45} distance={2.75} decay={2} position={[-side*5.90,.34,side*4.68]}/>}
 </group>;
}

export function ArenaFieldMargin3D({biome,side,high}: {biome:Exclude<ArenaBiome,'STONE'>;side:-1|1;high:boolean}) {
 return biome==='VOLCANO' ? <ArenaVolcanicMargin3D side={side} high={high}/> :
  <ThemedMargin biome={biome} side={side} high={high}/>;
}
