import {describe,expect,it} from 'vitest';
import {getAllCards} from '@/engine/cardRegistry';
import {getCardIllustrationUrl} from '../cardArtRegistry';
import {getLegendarySummonArtwork,getLegendarySummon} from '@/vfx/legendarySummon';
describe('GBR v2 release artwork',()=>{
 it('registers unique face illustrations for all 116 new cards and independent summon cutouts for 5 creatures',()=>{
  const cards=getAllCards().filter(c=>c.id.startsWith('gbr-v2-'));
  expect(cards).toHaveLength(116);
  const images=cards.map(c=>getCardIllustrationUrl(c.id,{fitted:true}));
  expect(images.every(Boolean)).toBe(true);
  expect(new Set(images).size).toBe(116);
  const legends=cards.filter(c=>c.rarity==='LEGENDARY'&&c.type==='CREATURE');
  expect(legends).toHaveLength(5);
  for(const c of legends){
   expect(getLegendarySummonArtwork(c.id),c.id).toBeTruthy();
   expect(getLegendarySummonArtwork(c.id),c.id).not.toBe(getCardIllustrationUrl(c.id));
   expect(getLegendarySummon(c.id)?.url,c.id).toBeTruthy();
   expect(getLegendarySummon(c.id)?.duration,c.id).toBe(4);
   expect(getLegendarySummon(c.id)?.greenDissolve,c.id).toBe(true);
  }
 });
});
