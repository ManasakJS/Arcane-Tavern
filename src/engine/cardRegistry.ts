import cardsJson from '../data/cards.json';
import decksJson from '../data/decks.json';
import type { CardDefinition, DeckPreset } from './types';

const allCardsList = cardsJson as CardDefinition[];
const allDecksList = decksJson as DeckPreset[];

const cardMap = new Map<string, CardDefinition>();
for (const card of allCardsList) {
  cardMap.set(card.id, card);
}

const deckMap = new Map<string, DeckPreset>();
for (const deck of allDecksList) {
  deckMap.set(deck.id, deck);
}

function cloneCardDef(card: CardDefinition): CardDefinition {
  return {
    ...card,
    keywords: [...card.keywords],
    effects: card.effects.map((effect) =>
      effect.type === 'TEMP_BUFF_MINION' && effect.grantKeywords
        ? { ...effect, grantKeywords: [...effect.grantKeywords] }
        : { ...effect },
    ),
    art: { ...card.art },
  };
}

function cloneDeckPreset(deck: DeckPreset): DeckPreset {
  return {
    ...deck,
    cardIds: [...deck.cardIds],
  };
}

/**
 * Looks up a card definition by ID and throws if it does not exist.
 */
export function getCardDef(cardId: string): CardDefinition {
  const card = cardMap.get(cardId);
  if (!card) {
    throw new Error(`Card definition not found: "${cardId}"`);
  }
  return cloneCardDef(card);
}

/**
 * Looks up a card definition by ID, returning undefined if not found.
 */
export function findCardDef(cardId: string): CardDefinition | undefined {
  const card = cardMap.get(cardId);
  return card ? cloneCardDef(card) : undefined;
}

/**
 * Returns all card definitions (including tokens and The Coin).
 */
export function getAllCards(): CardDefinition[] {
  return allCardsList.map(cloneCardDef);
}

/**
 * Returns only collectible card definitions available for deckbuilding.
 */
export function getCollectibleCards(): CardDefinition[] {
  return allCardsList.filter((card) => card.collectible).map(cloneCardDef);
}

/**
 * Looks up a deck preset by ID and throws if it does not exist.
 */
export function getDeckPreset(deckId: string): DeckPreset {
  const deck = deckMap.get(deckId);
  if (!deck) {
    throw new Error(`Deck preset not found: "${deckId}"`);
  }
  return cloneDeckPreset(deck);
}

/**
 * Returns all predefined deck presets.
 */
export function getAllDecks(): DeckPreset[] {
  return allDecksList.map(cloneDeckPreset);
}
