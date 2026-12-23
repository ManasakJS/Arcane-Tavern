import {describe,it,expect} from 'vitest';
import expected from './whiteCoreV2SheetAudit.json';
import retiredIds from '../../data/white-core-v2-retired.json';
import {getAllCards,getAllDecks,getCardDef,getCollectibleCards} from '..';
import {isCollectionCardVisible,isDeckCardAvailable} from '../deckVisibility';
import {maxCopiesPerCard} from '../deckRules';
import pve from '../../data/pve-npc-decks.json';
import {getLegendarySummon} from '../../vfx/legendarySummon';
describe('White V2 exact sheet roster and retirement',()=>{
 it('has the 96 main and 10 token rows exactly once, with no retired ID reinstated',()=>{
  expect(expected).toHaveLength(106);expect(expected.filter(c=>c.collectible)).toHaveLength(96);
  expect(new Set(expected.map(c=>c.id)).size).toBe(106);
  for(const row of expected){
   const c=getCardDef(row.id);expect(c,row.row).toMatchObject({cost:row.mana,type:row.type,rarity:row.rarity,collectible:row.collectible});
   expect(c.retired,row.row).not.toBe(true);
   if(row.stats&&/^\d+\/\d+$/.test(row.stats)){const [attack,health]=row.stats.split('/').map(Number);expect(c).toMatchObject({attack,health});}
  }
  expect(getCollectibleCards().filter(c=>c.id.startsWith('w7-white-'))).toHaveLength(0);
  expect(retiredIds).toHaveLength(38);
  for(const id of retiredIds){const c=getCardDef(id);expect(c.retired,id).toBe(true);expect(isDeckCardAvailable(c)).toBe(false);expect(isCollectionCardVisible(c)).toBe(false);}
  expect(isCollectionCardVisible(getCardDef('core-white-v2-spirit-form'))).toBe(false);
 });
 it('every preset and NPC has 40 legal cards within copy caps, with active key cards',()=>{
  for(const d of [...getAllDecks(),...pve]){
   expect(d.cardIds,d.id).toHaveLength(40);
   const counts=new Map<string,number>();
   for(const id of d.cardIds){const c=getCardDef(id);expect(isDeckCardAvailable(c),d.id+' '+id).toBe(true);counts.set(id,(counts.get(id)??0)+1);expect(counts.get(id)).toBeLessThanOrEqual(maxCopiesPerCard(c.rarity));}
  }
  expect(getAllCards().filter(c=>retiredIds.includes(c.id))).toHaveLength(38);
 });
 it.each(['core-white-v2-146','core-white-v2-152'])('loads independent legendary art with four-second dissolve (%s)',id=>{
  expect(getLegendarySummon(id)).toMatchObject({duration:4,greenDissolve:true,url:expect.any(String)});
 });
});
