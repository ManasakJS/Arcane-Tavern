import data from '@/data/black-manor-v2-cards.json';
import {describe,expect,it} from 'vitest';
import {getCardIllustrationUrl} from '../cardArtRegistry';
import {getLegendarySummon,getLegendarySummonArtwork} from '@/vfx/legendarySummon';
import {getCardDef} from '@/engine/cardRegistry';
describe('Black V2 new art',()=>{
  const ids=['black-v2-skeleton-titan',...[32,54,60,102,103,104,105,106,107,116,122,123,131,132,133,134,158,121,125,129,130,135,151,152,155,156,157,118,126,127,128,79].map(n=>'black-v2-'+String(n).padStart(3,'0'))];
  it('has a distinct edge-to-edge illustration per definition',()=>{
    const urls=ids.map(id=>{
      expect(getCardDef(id).id).toBe(id);
      const url=getCardIllustrationUrl(id,{fitted:true});
      expect(url,id).toMatch(new RegExp(id+'(?:\\.fitted)?\\.webp$'));
      return url;
    });
    expect(new Set(urls).size).toBe(ids.length);
  });
  it('has distinct full-frame art for the finished Manor artwork batch',()=>{
    const ids=data.filter(c=>c.id.startsWith('manor-v2-')).map(c=>c.id);
    const urls=ids.map(id=>{expect(getCardDef(id).id).toBe(id);const url=getCardIllustrationUrl(id,{fitted:true});expect(url).toContain(id);return url;});
    expect(new Set(urls).size).toBe(ids.length);
  });
  it('has independent transparent royal human form summon art',()=>{
    const id='manor-v2-005';expect(getLegendarySummonArtwork(id)).toContain('/legendary-art/');
    expect(getLegendarySummonArtwork(id)).not.toEqual(getCardIllustrationUrl(id,{fitted:true}));
    expect(getLegendarySummon(id)?.duration).toBe(4);expect(getLegendarySummon(id)?.greenDissolve).toBe(true);
  });
  it('uses independent transparent summon artwork for the Legendary blood avatar',()=>{
    const id='black-v2-158';
    expect(getLegendarySummonArtwork(id)).toContain('/legendary-art/');
    expect(getLegendarySummonArtwork(id)).not.toEqual(getCardIllustrationUrl(id,{fitted:true}));
    expect(getLegendarySummon(id)?.duration).toBe(4);
    expect(getLegendarySummon(id)?.greenDissolve).toBe(true);
  });

});
