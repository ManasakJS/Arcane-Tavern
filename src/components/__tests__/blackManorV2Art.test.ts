import {describe,expect,it} from 'vitest';
import {getCardIllustrationUrl} from '../cardArtRegistry';
import {getCardDef} from '@/engine/cardRegistry';
describe('Black V2 new art',()=>{
  const ids=['black-v2-skeleton-titan',...[32,54,60,102,103,104,107].map(n=>'black-v2-'+String(n).padStart(3,'0'))];
  it('has a distinct edge-to-edge illustration per definition',()=>{
    const urls=ids.map(id=>{
      expect(getCardDef(id).id).toBe(id);
      const url=getCardIllustrationUrl(id,{fitted:true});
      expect(url,id).toMatch(new RegExp(id+'(?:\\.fitted)?\\.webp$'));
      return url;
    });
    expect(new Set(urls).size).toBe(ids.length);
  });
});
