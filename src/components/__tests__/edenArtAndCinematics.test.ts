import {describe, expect, it} from 'vitest';
import {getCardIllustrationUrl} from '../cardArtRegistry';
import {getLegendarySummonArtwork,getLegendarySummon} from '@/vfx/legendarySummon';
import {EDEN_CREATURE_IDS,EDEN_GARDEN_ID,EDEN_SPELL_IDS,edenLegendaryCardClip,edenLegendaryDuration} from '@/vfx/edenLegendaryNative';

const revised=['dec11-white-051','dec11-white-052','dec11-white-041','dec11-white-043'];
const added=Array.from({length:44},(_,i)=>`dec13-eden-${String(i+1).padStart(3,'0')}`);

describe('Eden card art and Legendary presentation',()=>{
  it('maps all 48 new and reworked card entries to different illustrations',()=>{
    const ids=[...revised,...added];
    const illustrations=ids.map(id=>getCardIllustrationUrl(id,{fitted:true}));
    illustrations.forEach((url,i)=>expect(url,ids[i]).toMatch(new RegExp(ids[i]+'(?:\\.fitted)?\\.webp$')));
    expect(new Set(illustrations).size).toBe(48);
  });
  it.each([...EDEN_CREATURE_IDS])('uses distinct transparent summon art and full dissolve for %s',id=>{
    const summon=getLegendarySummon(id);
    expect(summon?.greenDissolve).toBe(true);
    expect(getLegendarySummonArtwork(id)).toContain('/legendary-art/');
    expect(getLegendarySummonArtwork(id)).not.toEqual(getCardIllustrationUrl(id,{fitted:true}));
  });
  it.each([...EDEN_CREATURE_IDS,...EDEN_SPELL_IDS,EDEN_GARDEN_ID])('has an authored sequence for %s',id=>{
    expect(edenLegendaryCardClip(id)).toBe(id);
    expect(edenLegendaryDuration(id,0)).toBeGreaterThan(1000);
  });
});
