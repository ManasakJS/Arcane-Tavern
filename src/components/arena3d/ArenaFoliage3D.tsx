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
   biome==='STONE' ? <StarterArenaBorder key={side} half={side}/> :
   <ArenaFieldMargin3D key={side} biome={biome} side={side} high={fxQuality==='high'}/>)}
 </group>;
}
