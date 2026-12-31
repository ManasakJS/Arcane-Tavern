import {describe,it,expect} from 'vitest';
import {findCardDef,getAllDecks,getCollectibleCards,getCardDef} from '../cardRegistry';
import {validateDeckSubmission} from '../../../server/deckValidator';
import {validateCustomDeck} from '../../storage/customDecks';
import {maxCopiesPerCard} from '../deckRules';
import npcs from '../../data/pve-npc-decks.json';
import {FROST_COMBO_RECIPES} from '../comboRecipeData';
const removed=['dec12-blue-023','dec13-midas-025','red-rework-crab-claw','dec13-frost-002','dec13-frost-022','red-rework-muscular-lava-crab'];
describe('Patch 0.10005 cleanup',()=>{
 it('removes retired definitions and recipes, not just UI visibility',()=>{
  for(const id of removed){expect(findCardDef(id),id).toBeUndefined();expect(getCollectibleCards().some(c=>c.id===id),id).toBe(false);}
  expect(FROST_COMBO_RECIPES.flat().some(id=>removed.includes(id))).toBe(false);
 });
 it('keeps all preset and NPC decks valid, without retired cards' ,()=>{
  for(const d of npcs)expect(d.cardIds.some(id=>removed.includes(id)),d.id).toBe(false);
  for(const d of [...getAllDecks(),...npcs]){
   expect(d.cardIds,d.id).toHaveLength(d.id==='variant_yellow_muster'?50:40);const counts=new Map<string,number>();
   for(const id of d.cardIds){const c=getCardDef(id);expect(c.retired,id).not.toBe(true);expect(c.collectible,id).toBe(true);counts.set(id,(counts.get(id)??0)+1);expect(counts.get(id),d.id+':'+id).toBeLessThanOrEqual(maxCopiesPerCard(c.rarity));}
  }
 });
 it('warns old custom decks to replace unavailable slots before playing',()=>{
  const deck=getAllDecks()[0];const cardIds=[removed[0],...deck.cardIds.slice(1)];
  expect(validateCustomDeck(cardIds,getCardDef,'th').errors[0]).toContain('เปลี่ยนการ์ดที่ไม่สามารถใช้ได้ 1 ช่องก่อนเล่น');
  expect(()=>validateDeckSubmission({deckId:'custom',cardIds})).toThrow(/Replace unavailable slots/);
 });
});
