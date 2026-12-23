import {describe,expect,it} from 'vitest';
import {getCardIllustrationUrl} from '../cardArtRegistry';
import {getLegendarySummon,getLegendarySummonArtwork} from '@/vfx/legendarySummon';
import {getAllCards,getCollectibleCards,getRandomCollectibleCards} from '@/engine/cardRegistry';
const ids=Array.from({length:40},(_,i)=>'w7-white-'+String(i+1).padStart(3,'0'));
describe('W7 campaign registry and presentation',()=>{
  it('retains exactly 40 retired Campaign definitions and art, excludes them from active pools',()=>{
    const cards=getAllCards().filter(c=>c.id.startsWith('w7-white-'));
    expect(cards.map(c=>c.id).sort()).toEqual(ids);
    expect(cards.every(c=>c.cardSet==='CAMPAIGN'&&c.retired)).toBe(true);
    expect(getCollectibleCards().some(c=>c.id.startsWith('w7-white-'))).toBe(false);
    expect(getRandomCollectibleCards().some(c=>c.id.startsWith('w7-white-'))).toBe(false);
  });
  it('uses forty distinct dedicated full-bleed illustrations',()=>{
    const images=ids.map(id=>getCardIllustrationUrl(id,{fitted:true}));
    images.forEach((url,i)=>expect(url,ids[i]).toMatch(new RegExp(ids[i]+'(?:\\.fitted)?\\.webp$')));
    expect(new Set(images).size).toBe(40);
  });
  it.each([ids[9],ids[19],ids[29],ids[39]])('has an independent borderless summon art and four second dissolve: %s',id=>{
    expect(getLegendarySummonArtwork(id)).toContain('/legendary-art/');
    expect(getLegendarySummonArtwork(id)).not.toEqual(getCardIllustrationUrl(id,{fitted:true}));
    expect(getLegendarySummon(id)?.duration).toBe(4);
    expect(getLegendarySummon(id)?.greenDissolve).toBe(true);
  });
});
