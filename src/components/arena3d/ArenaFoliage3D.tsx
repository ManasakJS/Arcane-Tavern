import type { MutableRefObject } from 'react';
import { resolveEffectiveBiomes, type ArenaBiome, type ArenaFxQuality } from './FieldBiomeTerrain3D';
import { StarterArenaBorder } from './StarterArenaDetails';
import { ArenaLandmark3D } from './ArenaLandmark3D';
import { ArenaBackdropSculpt3D } from './ArenaBackdropSculpt3D';
import { VolcanicOutcrop3D } from './VolcanicOutcrop3D';

const anchors=[
 {direction:-1,z:3.20,corner:true,rot:.37}, {direction:1,z:3.20,corner:true,rot:-.46},
 {direction:-1,z:1.67,corner:false,rot:.48}, {direction:1,z:1.67,corner:false,rot:-.36},
];
// Optical sizes, not uniform dimensions: a wide wave and a tall clock need different scales.
const staging:Record<ArenaBiome,{primary:number; support:number; margin:number}>={
 STONE:      {primary:1.02,support:.72,margin:.17},
 CITADEL:    {primary:1.12,support:.77,margin:.15},
 SANCTUARY:  {primary:1.00,support:.65,margin:.23},
 OCEAN:      {primary:1.07,support:.67,margin:.16},
 NECROPOLIS: {primary:1.13,support:.70,margin:.12},
 VOLCANO:    {primary:.99,support:.67,margin:.20},
 FOREST:     {primary:1.10,support:.72,margin:.15},
 CHRONOS:    {primary:1.19,support:.75,margin:.13},
};
interface Props {
 dayFactorRef: MutableRefObject<number>;
 playerBiome: ArenaBiome;
 aiBiome: ArenaBiome;
 fxQuality: ArenaFxQuality;
}
export function ArenaFoliage3D({playerBiome,aiBiome,fxQuality}:Props){
 const {topBiome,bottomBiome}=resolveEffectiveBiomes(playerBiome,aiBiome);
 const castShadow=fxQuality==='high';
 return <group>
   {([[-1,topBiome],[1,bottomBiome]] as const).map(([half,biome])=>{
    if (biome === 'STONE') return <StarterArenaBorder key={half} half={half}/>;
    const layout=staging[biome];
    return (
    <group key={half} name={`arena-sculpt-${biome.toLowerCase()}`}>
     <ArenaBackdropSculpt3D biome={biome} side={half}/>
     {anchors.map(({direction,z,corner,rot},i)=>{
      // Front props are closer to the camera; keep them smaller and farther out.
      const hero=corner&&half<0;
      const partner=direction===(half<0?1:-1);
      const size=(corner?layout.primary:layout.support)*(half<0?1:corner?.75:.83)*(partner?.91:1);
      const x=direction*((corner?5.80:5.95)+layout.margin+(half>0?.17:0));
      return <group key={i} name={hero?'arena-primary':'arena-support'} position={[x,-.17,z*half]}
       rotation={[0,rot+(partner?.11:0),0]} scale={size}>
       {biome==='VOLCANO'
        ? <VolcanicOutcrop3D seed={41+i*53+(half>0?107:0)} corner={corner} landmark={hero} castShadow={castShadow}/>
        : <ArenaLandmark3D biome={biome} satellite={!corner} castShadow={castShadow}/>}
      </group>;
     })}
    </group>);
   })}
 </group>;
}
