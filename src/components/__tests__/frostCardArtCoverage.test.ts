import {describe, expect, it} from 'vitest';
import {getCardIllustrationUrl} from '../cardArtRegistry';
import {getLegendarySummonArtwork} from '@/vfx/legendarySummon';
import {legendaryVoicePath} from '@/audio/legendaryVoicePaths';
import {FROST_ACADEMY_ID, QINGLING_ID, frostLegendaryCardClip, frostLegendaryDuration} from '@/vfx/frostLegendaryNative';

const ids = [
  ...Array.from({length:23},(_,i)=>`dec13-frost-${String(i+1).padStart(3,'0')}`),
  'dec12-blue-018','dec12-blue-019','dec12-blue-023','dec11-blue-008',
];

describe('Water and Frost expansion media',()=>{
  it('resolves unique artwork for the complete update, including tokens',()=>{
    const urls=ids.map(id=>getCardIllustrationUrl(id,{fitted:true}));
    for (let i=0;i<ids.length;i++) expect(urls[i],ids[i]).toMatch(new RegExp(ids[i]+'(?:\\.fitted)?\\.webp$'));
    expect(new Set(urls).size).toBe(ids.length);
  });
  it('uses a separate portrait and voice for the Legendary character, no speech for the Field',()=>{
    const portrait=getLegendarySummonArtwork(QINGLING_ID);
    expect(portrait).toContain('/legendary-art/');
    expect(portrait).not.toBe(getCardIllustrationUrl(QINGLING_ID));
    expect(legendaryVoicePath(QINGLING_ID)).toContain(`summon-${QINGLING_ID}.mp3`);
    expect(legendaryVoicePath(FROST_ACADEMY_ID)).toBeUndefined();
    expect(getLegendarySummonArtwork(FROST_ACADEMY_ID)).toContain('/legendary-art/');
    expect(getLegendarySummonArtwork(FROST_ACADEMY_ID)).not.toBe(getCardIllustrationUrl(FROST_ACADEMY_ID));
    expect(frostLegendaryDuration('academy-activate',0)).toBeGreaterThan(1000);
  });
  it.each([[QINGLING_ID,'qingling-arrival'],[FROST_ACADEMY_ID,'academy-arrival']] as const)(
    'maps %s to the authored %s clip',(id,clip)=>{
      expect(frostLegendaryCardClip(id)).toBe(clip);
      expect(frostLegendaryDuration(clip,0)).toBeGreaterThan(1000);
    },
  );
});
