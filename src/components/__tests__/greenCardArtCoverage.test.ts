import { describe,expect,it } from 'vitest';
import cards from '@/data/dec13-green-cards.json';
import { getCardIllustrationUrl } from '../cardArtRegistry';
import { getLegendarySummonArtwork } from '@/vfx/legendarySummon';

describe('Green Dec 13 art coverage',()=>{
 it('maps all 25 new definitions, including both tokens and the alternate form, to unique primary art',()=>{
   expect(cards).toHaveLength(25);
   const urls=cards.map(c=>getCardIllustrationUrl(c.id,{fitted:true}));
   for (const [i,url] of urls.entries()) expect(url,cards[i].id).toMatch(new RegExp(cards[i].id+'\\.webp$'));
   expect(new Set(urls).size).toBe(cards.length);
 });
 it('does not reuse card artwork as the Legendary cutouts',()=>{
   for(const id of ['dec13-green-001','dec13-green-015','dec13-green-016']){
     expect(getLegendarySummonArtwork(id)).toContain('/legendary-art/');
     expect(getLegendarySummonArtwork(id)).not.toEqual(getCardIllustrationUrl(id));
   }
 });
});
