import { describe, expect, it } from 'vitest';
import { getAllCards, getAllDecks, getCardDef } from '../engine';
import { decodeDeckCode, encodeDeckCode } from './deckCode';

const first = getAllDecks().find((deck) => deck.cardIds.length === 40)!;

describe('deck codes', () => {
  it('keeps the name, card order and repeated IDs without exposing saved deck ID', () => {
    const name = 'เด็คของกรีน 🃏';
    const code = encodeDeckCode(name, first.cardIds);
    expect(code).toMatch(/^ARCANE1:[A-Za-z0-9_-]+$/);
    expect(decodeDeckCode('  \n' + code + '\n', getCardDef)).toEqual({
      ok: true, name, cardIds: first.cardIds,
    });
  });

  it('round-trips every playable preset', () => {
    for (const deck of getAllDecks()) {
      expect(decodeDeckCode(encodeDeckCode(deck.name, deck.cardIds), getCardDef)).toEqual({
        ok: true, name: deck.name, cardIds: deck.cardIds,
      });
    }
  });

  it('rejects corrupt, unsupported and oversized codes', () => {
    for (const bad of ['', 'ARCANE1:!', 'ARCANE2:AAAA', 'ARCANE1:' + 'A'.repeat(6000), 'ARCANE1:W10']) {
      expect(decodeDeckCode(bad, getCardDef)).toEqual({ ok: false, reason: 'format' });
    }
  });

  it('rejects incomplete decks, unknown IDs, noncollectibles and excess legendary copies', () => {
    const legendary = getAllCards().find(c => c.rarity === 'LEGENDARY' && c.collectible && !c.retired)!;
    const token = getAllCards().find(c => !c.collectible)!;
    const draft = first.cardIds;
    for (const cards of [
      draft.slice(1), ['not-a-card', ...draft.slice(1)],
      [token.id, ...draft.slice(1)],
      [legendary.id, legendary.id, ...draft.slice(2)],
    ]) {
      expect(decodeDeckCode(encodeDeckCode('Test', cards), getCardDef, 'en')).toMatchObject({ ok: false, reason: 'rules' });
    }
  });
});
