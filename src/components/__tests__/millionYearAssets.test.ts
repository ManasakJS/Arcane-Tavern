import {describe,expect,it} from 'vitest';
import {getCardIllustrationUrl} from '../cardArtRegistry';
import {getLegendarySummon,getLegendarySummonArtwork} from '@/vfx/legendarySummon';
import cards from '../../data/million-year-campaign-cards.json';
const ids=cards.map(card=>card.id);
const creatures=cards.filter(card=>card.rarity==='LEGENDARY'&&card.type==='CREATURE').map(card=>card.id);
describe('Million Year complete art registration',()=>{
  it('registers all 62 independent full-frame illustrations, including generated-only cards',()=>{
    expect(ids).toHaveLength(62);
    const images=ids.map(id=>getCardIllustrationUrl(id));
    expect(images.every(Boolean)).toBe(true);expect(new Set(images).size).toBe(62);
  });
  it('all six Legendary creature sprites are independent art assets',()=>{
    expect(creatures).toHaveLength(6);
    const cutouts=creatures.map(id=>getLegendarySummonArtwork(id));
    expect(cutouts.every(Boolean)).toBe(true);expect(new Set(cutouts).size).toBe(6);
  });
  it.each(creatures)('%s Legendary uses an independent transparent cutout and full four-second dissolution',(id)=>{
    const cutout=getLegendarySummonArtwork(id);
    expect(cutout).toBeTruthy();expect(cutout).not.toBe(getCardIllustrationUrl(id));
    expect(getLegendarySummon(id)).toMatchObject({url:cutout,duration:4,greenDissolve:true});
  });
});
