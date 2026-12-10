import type { MutableRefObject } from 'react';
import { resolveEffectiveBiomes, type ArenaBiome, type ArenaFxQuality } from './FieldBiomeTerrain3D';
import { StarterArenaBorder } from './StarterArenaDetails';
import { ArenaFieldMargin3D } from './ArenaFieldMargin3D';

interface Props {
 dayFactorRef: MutableRefObject<number>;
 playerBiome: ArenaBiome;
 aiBiome: ArenaBiome;
 fxQuality: ArenaFxQuality;
}
export function ArenaFoliage3D({playerBiome,aiBiome,fxQuality}:Props){
 const {topBiome,bottomBiome}=resolveEffectiveBiomes(playerBiome,aiBiome);
 return <group>
  {([[-1,topBiome],[1,bottomBiome]] as const).map(([side,biome])=>
   <group key={side} name={side < 0 ? 'field-decor-top' : 'field-decor-bottom'}>
     {biome==='STONE' ? <StarterArenaBorder half={side}/> :
       <ArenaFieldMargin3D biome={biome} side={side} high={fxQuality==='high'}/>}
   </group>)}
 </group>;
}
