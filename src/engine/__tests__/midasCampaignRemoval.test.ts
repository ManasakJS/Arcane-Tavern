import { describe, expect, it } from 'vitest';
import { findCardDef, getCardDef, getDeckPreset } from '../cardRegistry';
import { isDeckCardAvailable } from '../deckVisibility';
import { validateCustomDeck } from '../../storage/customDecks';
import { validateDeckSubmission } from '../../../server/deckValidator';
describe('Midas campaign physically removed cards',()=>{
 it('does not retain legacy card definitions in the catalog',()=>{
  for(const id of ['dec13-midas-009','dec13-midas-010','dec13-midas-014','dec13-midas-027','dec13-midas-008','dec13-midas-017','dec13-midas-019','dec13-midas-024','dec13-midas-018','dec13-midas-016','dec13-midas-053','dec13-midas-006','dec13-midas-015','dec13-midas-022','dec13-midas-021','ex-multi-017','dec13-midas-007','dec13-midas-011','dec13-midas-020','dec13-midas-047','dec13-midas-026','dec13-midas-005','dec13-midas-012','dec13-midas-002']){
   expect(findCardDef(id)).toBeUndefined();expect(isDeckCardAvailable(findCardDef(id))).toBe(false);
  }
 });
 it('flags unavailable slots rather than crashing a custom deck',()=>{
  const ids=[...getDeckPreset('yellow_deck').cardIds];ids[0]='dec13-midas-006';ids[1]='dec13-midas-017';
  expect(validateCustomDeck(ids,getCardDef).errors[0]).toContain('2');
  expect(()=>validateDeckSubmission({deckId:'custom',cardIds:ids})).toThrow(/2 card slots/);
 });
});
