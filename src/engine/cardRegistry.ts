import cardsJson from '../data/cards.json';
import decksJson from '../data/decks.json';
import type {
  ActivatedAbility,
  CardDefinition,
  CardEffect,
  DeckPreset,
  ManaColor,
  ManaCost,
} from './types';

type RawCardDefinition = Omit<CardDefinition, 'manaCost' | 'colors'> & {
  manaCost?: ManaCost;
  colors?: ManaColor[];
};

type RawDeckPreset = Omit<DeckPreset, 'colors'> & {
  colors?: ManaColor[];
};

function isManaColor(color: string): color is ManaColor {
  return (
    color === 'YELLOW' ||
    color === 'WHITE' ||
    color === 'BLUE' ||
    color === 'BLACK' ||
    color === 'RED' ||
    color === 'GREEN' ||
    color === 'GRAY'
  );
}

function deriveColors(raw: RawCardDefinition): ManaColor[] {
  if (raw.colors && raw.colors.length > 0) {
    return [...raw.colors];
  }
  if (raw.manaCost?.colored) {
    const keys = (Object.keys(raw.manaCost.colored) as ManaColor[]).filter(
      (k) => (raw.manaCost?.colored[k] ?? 0) > 0,
    );
    if (keys.length > 0) return keys;
  }
  if (isManaColor(raw.color)) {
    return [raw.color];
  }
  return [];
}

function deriveManaCost(raw: RawCardDefinition, colors: ManaColor[]): ManaCost {
  if (raw.manaCost) {
    return {
      colored: { ...raw.manaCost.colored },
      generic: raw.manaCost.generic,
      ...(raw.manaCost.hasX !== undefined ? { hasX: raw.manaCost.hasX } : {}),
    };
  }
  const cost = Math.max(0, raw.cost ?? 0);
  if (colors.length === 1 && cost > 0) {
    return {
      colored: { [colors[0]]: 1 },
      generic: cost - 1,
    };
  }
  return {
    colored: {},
    generic: cost,
  };
}

function cloneEffect(effect: CardEffect): CardEffect {
  if (effect.type === 'TEMP_BUFF_MINION' && effect.grantKeywords) {
    return { ...effect, grantKeywords: [...effect.grantKeywords] };
  }
  if (effect.type === 'SACRIFICE_FRIENDLY_FOR') {
    return {
      ...effect,
      bonusEffects: effect.bonusEffects.map(cloneEffect),
    };
  }
  return { ...effect };
}

function cloneActivatedAbility(ability: ActivatedAbility): ActivatedAbility {
  return {
    ...ability,
    cost: {
      colored: { ...ability.cost.colored },
      generic: ability.cost.generic,
      ...(ability.cost.hasX !== undefined ? { hasX: ability.cost.hasX } : {}),
    },
    effects: ability.effects.map(cloneEffect),
  };
}

function cloneCardDef(raw: RawCardDefinition): CardDefinition {
  const colors = deriveColors(raw);
  const manaCost = deriveManaCost(raw, colors);

  return {
    ...raw,
    colors,
    manaCost,
    keywords: [...raw.keywords],
    effects: raw.effects.map(cloneEffect),
    art: { ...raw.art },
    ...(raw.combatWear ? { combatWear: { ...raw.combatWear } } : {}),
    ...(raw.onDamageStatuses
      ? { onDamageStatuses: { ...raw.onDamageStatuses } }
      : {}),
    ...(raw.positionRule
      ? {
          positionRule: {
            ...raw.positionRule,
            ...(raw.positionRule.grantKeywords
              ? { grantKeywords: [...raw.positionRule.grantKeywords] }
              : {}),
          },
        }
      : {}),
    ...(raw.dayBonus
      ? {
          dayBonus: {
            ...raw.dayBonus,
            ...(raw.dayBonus.grantKeywords
              ? { grantKeywords: [...raw.dayBonus.grantKeywords] }
              : {}),
          },
        }
      : {}),
    ...(raw.nightBonus
      ? {
          nightBonus: {
            ...raw.nightBonus,
            ...(raw.nightBonus.grantKeywords
              ? { grantKeywords: [...raw.nightBonus.grantKeywords] }
              : {}),
          },
        }
      : {}),
    ...(raw.activatedAbility
      ? { activatedAbility: cloneActivatedAbility(raw.activatedAbility) }
      : {}),
    ...(raw.fieldBiome !== undefined ? { fieldBiome: raw.fieldBiome } : {}),
    ...(raw.fieldAura ? { fieldAura: { ...raw.fieldAura } } : {}),
    ...(raw.finalTrigger
      ? { finalTrigger: raw.finalTrigger.map(cloneEffect) }
      : {}),
    ...(raw.selfClockCostMs !== undefined
      ? { selfClockCostMs: raw.selfClockCostMs }
      : {}),
    ...(raw.lowHpBonus
      ? {
          lowHpBonus: {
            ...raw.lowHpBonus,
            ...(raw.lowHpBonus.grantKeywords
              ? { grantKeywords: [...raw.lowHpBonus.grantKeywords] }
              : {}),
          },
        }
      : {}),
    ...(raw.resourceUpgrade
      ? { resourceUpgrade: { ...raw.resourceUpgrade } }
      : {}),
  };
}

function cloneDeckPreset(raw: RawDeckPreset): DeckPreset {
  const colors: ManaColor[] =
    raw.colors && raw.colors.length > 0
      ? [...raw.colors]
      : isManaColor(raw.color)
        ? [raw.color]
        : ['YELLOW'];

  return {
    ...raw,
    colors,
    cardIds: [...raw.cardIds],
  };
}

const allCardsList = (cardsJson as RawCardDefinition[]).map(cloneCardDef);
const allDecksList = (decksJson as RawDeckPreset[]).map(cloneDeckPreset);

const cardMap = new Map<string, CardDefinition>();
for (const card of allCardsList) {
  cardMap.set(card.id, card);
}

const deckMap = new Map<string, DeckPreset>();
for (const deck of allDecksList) {
  deckMap.set(deck.id, deck);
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
