import type { MutableRefObject } from 'react';
import { resolveEffectiveBiomes, type ArenaBiome, type ArenaFxQuality } from './FieldBiomeTerrain3D';
import { isChristmasStarterActive } from './christmasArenaConfig';
import { StarterArenaBorder } from './StarterArenaDetails';
import { BiomeEnvironmentProps } from './BiomeEnvironmentProps';

interface Props {
  dayFactorRef: MutableRefObject<number>;
  playerBiome: ArenaBiome;
  aiBiome: ArenaBiome;
  fxQuality: ArenaFxQuality;
}

export function ArenaFoliage3D({ dayFactorRef, playerBiome, aiBiome, fxQuality }: Props) {
  const { topBiome, bottomBiome } = resolveEffectiveBiomes(playerBiome, aiBiome);
  const christmasStarter = isChristmasStarterActive(topBiome, bottomBiome);
  return (
    <group>
      {([[-1, topBiome], [1, bottomBiome]] as const).map(([side, biome]) => (
        <group key={side} name={side < 0 ? 'field-decor-top' : 'field-decor-bottom'}>
          {biome === 'STONE' ? (
            christmasStarter ? null : (
              <StarterArenaBorder
                half={side}
                dayFactorRef={dayFactorRef}
                fxQuality={fxQuality}
              />
            )
          ) : (
            <BiomeEnvironmentProps
              biome={biome}
              half={side}
              dayFactorRef={dayFactorRef}
              fxQuality={fxQuality}
            />
          )}
        </group>
      ))}
    </group>
  );
}
