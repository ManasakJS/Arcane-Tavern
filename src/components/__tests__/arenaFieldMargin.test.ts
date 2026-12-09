import { describe, expect, it } from 'vitest';
import { sculptFieldMargin } from '../arena3d/arenaWorldGeometry';
import { resolveEffectiveBiomes } from '../arena3d/FieldBiomeTerrain3D';

const fields=['CITADEL','SANCTUARY','OCEAN','NECROPOLIS','FOREST','CHRONOS'] as const;
describe('low-relief Field dressing',()=>{
  it.each(fields)('%s keeps both halves outside the playable space at each 3D quality',biome=>{
    for (const half of [-1,1] as const) for (const high of [true,false]) {
      const {stone,accents}=sculptFieldMargin(biome,half,high);
      try {
        for(const geo of [stone,accents]){
          geo.computeBoundingBox();
          const p=geo.getAttribute('position'), c=geo.getAttribute('color');
          expect(geo.boundingBox!.max.y).toBeLessThan(.6);
          expect(p.count).toBeLessThan(high ? 90000 : 80000);
          expect(c.count).toEqual(p.count);
          for(let i=0;i<p.count;i++){
            const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
            if (!Number.isFinite(x+y+z) || z*half<=0 || (Math.abs(x)<5.13 && Math.abs(z)<3.58))
              throw new Error(`Invalid dressing in ${biome} ${half}: ${x},${y},${z}`);
          }
        }
      } finally { stone.dispose(); accents.dispose(); }
    }
  });
  it('retains the chosen biomes for shared and mixed Field cards',()=>{
    expect(resolveEffectiveBiomes('OCEAN','STONE')).toMatchObject({topBiome:'OCEAN',bottomBiome:'OCEAN',hasRift:false});
    expect(resolveEffectiveBiomes('FOREST','VOLCANO')).toMatchObject({topBiome:'VOLCANO',bottomBiome:'FOREST',hasRift:true});
  });
});
