import { findCardDef, getDeckPreset } from '../src/engine/cardRegistry';
import { MANA_COLOR_ORDER } from '../src/engine/mana';
import {
  DECK_SIZE,
  type CardRarity,
  type ManaColor,
} from '../src/engine/types';
import type { OnlineDeckSubmission } from './protocol';

const VALID_MANA_COLORS = new Set<ManaColor>(MANA_COLOR_ORDER);
const RARITY_MAX_COPIES: Record<CardRarity, number> = {
  COMMON: 2,
  RARE: 2,
  EPIC: 2,
  LEGENDARY: 1,
};

export interface ValidatedDeck {
  deckId: string;
  deckName: string;
  cardIds: string[];
  colors: ManaColor[];
}

function isManaColor(value: string): value is ManaColor {
  return VALID_MANA_COLORS.has(value as ManaColor);
}

function dedupeColors(colors: readonly ManaColor[]): ManaColor[] {
  const unique: ManaColor[] = [];
  for (const color of colors) {
    if (!unique.includes(color)) {
      unique.push(color);
    }
  }
  return unique;
}

/**
 * Validates either a preset deckId or a custom 30-card deck submission against cards.json / decks.json.
 * Throws a descriptive Error if the deck violates any deckbuilding rule.
 */
export function validateDeckSubmission(submission: OnlineDeckSubmission): ValidatedDeck {
  if (!submission || typeof submission !== 'object') {
    throw new Error('Deck submission is required');
  }

  const deckId = typeof submission.deckId === 'string' ? submission.deckId.trim() : '';
  if (!deckId) {
    throw new Error('Deck ID is required');
  }

  if (submission.cardIds !== undefined) {
    if (!Array.isArray(submission.cardIds)) {
      throw new Error('Custom deck cardIds must be an array');
    }
    if (submission.cardIds.length !== DECK_SIZE) {
      throw new Error(
        `Custom deck must contain exactly ${DECK_SIZE} cards (received ${submission.cardIds.length})`,
      );
    }

    const counts = new Map<string, number>();
    const derivedColors: ManaColor[] = [];

    for (const rawId of submission.cardIds) {
      if (typeof rawId !== 'string' || !rawId.trim()) {
        throw new Error('Custom deck contains an invalid card ID');
      }
      const cardDef = findCardDef(rawId);
      if (!cardDef) {
        throw new Error(`Unknown card ID in deck: "${rawId}"`);
      }
      if (!cardDef.collectible) {
        throw new Error(`Card "${rawId}" is not collectible and cannot be included in a deck`);
      }

      const nextCount = (counts.get(rawId) ?? 0) + 1;
      const rarity: CardRarity = cardDef.rarity ?? 'COMMON';
      const maxCopies = RARITY_MAX_COPIES[rarity] ?? 2;
      if (nextCount > maxCopies) {
        if (rarity === 'LEGENDARY') {
          throw new Error(`Legendary card "${rawId}" cannot exceed 1 copy per deck`);
        }
        throw new Error(`Card "${rawId}" cannot exceed ${maxCopies} copies per deck`);
      }
      counts.set(rawId, nextCount);

      let addedColor = false;
      for (const color of cardDef.colors) {
        if (isManaColor(color)) {
          addedColor = true;
          if (!derivedColors.includes(color)) {
            derivedColors.push(color);
          }
        }
      }
      if (!addedColor && isManaColor(cardDef.color) && !derivedColors.includes(cardDef.color)) {
        derivedColors.push(cardDef.color);
      }
    }

    let colors: ManaColor[];
    if (submission.colors !== undefined) {
      if (!Array.isArray(submission.colors)) {
        throw new Error('Deck colors must be an array');
      }
      for (const color of submission.colors) {
        if (typeof color !== 'string' || !isManaColor(color)) {
          throw new Error(`Invalid mana color in deck submission: "${String(color)}"`);
        }
      }
      const explicitColors = dedupeColors(submission.colors);
      colors = explicitColors.length > 0 ? explicitColors : derivedColors.length > 0 ? derivedColors : ['WHITE'];
    } else {
      colors = derivedColors.length > 0 ? derivedColors : ['WHITE'];
    }

    const deckName =
      typeof submission.deckName === 'string' && submission.deckName.trim()
        ? submission.deckName.trim().slice(0, 40)
        : 'Custom Deck';

    return {
      deckId,
      deckName,
      cardIds: [...submission.cardIds],
      colors,
    };
  }

  const preset = getDeckPreset(deckId);
  if (preset.cardIds.length !== DECK_SIZE) {
    throw new Error(`Preset deck "${deckId}" has invalid size ${preset.cardIds.length}`);
  }
  const presetColors = dedupeColors(preset.colors.filter(isManaColor));

  return {
    deckId: preset.id,
    deckName:
      typeof submission.deckName === 'string' && submission.deckName.trim()
        ? submission.deckName.trim().slice(0, 40)
        : preset.nameEn,
    cardIds: [...preset.cardIds],
    colors: presetColors.length > 0 ? presetColors : ['WHITE'],
  };
}
