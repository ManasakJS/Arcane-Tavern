import { describe, expect, it } from 'vitest';
import retired from '../../data/dec20-sheet-retired.json';
import pve from '../../data/pve-npc-decks.json';
import botPlans from '../../data/bot-preset-plans.json';
import { getAllCards, getAllDecks, getCardDef, getCollectibleCards } from '../cardRegistry';
import { maxCopiesPerCard } from '../deckRules';
import { createPveNpcMatch } from '../pveNpcMatches';
import { createCardPractice } from '../cardPractice';
import { validateDeckSubmission } from '../../../server/deckValidator';

describe('Dec 20 web sheet retirement', () => {
  it('keeps old definitions readable but hides all retained Dec 20 retirement entries from the collection and pack catalogs', () => {
    expect(new Set(retired).size).toBe(157);
    const collection = new Set(getAllCards().filter(card => !card.retired).map(card => card.id));
    const packs = new Set(getCollectibleCards().map(card => card.id));
    expect(retired.filter(id => getCardDef(id).collectible)).toHaveLength(144);
    for (const id of retired) {
      expect(getCardDef(id).retired, id).toBe(true);
      expect(collection.has(id), id).toBe(false);
      expect(packs.has(id), id).toBe(false);
      expect(createCardPractice(id, 41), id).toBeNull();
    }
  });

  it('leaves every preset and NPC roster playable without any of the retired cards', () => {
    const blocked = new Set(retired);
    expect(getCardDef('dec12-black-038').retired).not.toBe(true);
    for (const deck of [...getAllDecks(), ...pve]) {
      expect(deck.cardIds.length, deck.id).toBe(40);
      const counts = new Map<string, number>();
      for (const id of deck.cardIds) {
        expect(blocked.has(id), deck.id + ': ' + id).toBe(false);
        counts.set(id, (counts.get(id) ?? 0) + 1);
      }
      for (const [id,count] of counts) expect(count, deck.id + ': ' + id).toBeLessThanOrEqual(maxCopiesPerCard(getCardDef(id).rarity));
    }
    for (const deck of getAllDecks()) {
      const plan = (botPlans as Record<string,{keyCards:string[]}>)[deck.id];
      expect(plan.keyCards.every(id => deck.cardIds.includes(id)), deck.id).toBe(true);
    }
    for (const deck of pve) expect(deck.keyCards.some(id => blocked.has(id)), deck.id).toBe(false);
  });

  it('starts all PvE stages with the updated decks and original NPC health', () => {
    const player = getAllDecks()[0];
    for (const npc of pve) {
      const match = createPveNpcMatch(npc.id, { playerDeckId: player.id, playerDeckCardIds: player.cardIds, playerColors: player.colors, seed: 41 });
      expect(match?.state.players.ai.hero.maxHp, npc.id).toBe(npc.hp);
      expect(match?.state.pveNpcStage, npc.id).toBe(npc.stage);
    }
  });

  it('rejects a legacy custom deck for new play without deleting its card definitions', () => {
    const deck = getAllDecks()[0];
    expect(() => validateDeckSubmission({ deckId: deck.id, cardIds: [retired[0], ...deck.cardIds.slice(1)] })).toThrow(/has been retired/);
  });
});
