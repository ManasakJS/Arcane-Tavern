import { isMidasDeckSizeLegal, isMidasPackageCard } from '../src/engine/midasCampaignRules';
import { hiddenLegacyCardIds } from '../src/engine/deckVisibility';
import { maxCopiesPerCard } from '../src/engine/deckRules';
import { findCardDef, getDeckPreset } from '../src/engine/cardRegistry';
import { MANA_COLOR_ORDER } from '../src/engine/mana';
import {
  DECK_SIZE,
  type ManaColor,
} from '../src/engine/types';
import type { OnlineDeckSubmission } from './protocol';
import type { StoredCustomDeck } from './repositories/types';

const VALID_MANA_COLORS = new Set<ManaColor>(MANA_COLOR_ORDER);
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
 * Validates either a preset deckId or a custom 40-card deck submission against cards.json / decks.json.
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
    if (!isMidasDeckSizeLegal(submission.cardIds)) {
      if (submission.cardIds.some(isMidasPackageCard)) throw new Error("Midas deck requires all three package cards exactly once and 40–50 total cards.");
      throw new Error(
        `Custom deck must contain exactly ${DECK_SIZE} cards (received ${submission.cardIds.length})`,
      );
    }

    const counts = new Map<string, number>();
    const derivedColors: ManaColor[] = [];
    const retiredCount = submission.cardIds.filter(id => typeof id === 'string' && (!findCardDef(id) || findCardDef(id)?.retired || hiddenLegacyCardIds.has(id))).length;
    if (retiredCount) throw new Error(`${retiredCount} card slot${retiredCount === 1 ? " has" : "s have"} been retired. Replace unavailable slots before playing.`);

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
      const maxCopies = maxCopiesPerCard(cardDef.rarity);
      if (nextCount > maxCopies) {
        if (cardDef.rarity === 'LEGENDARY') {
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
  if (!isMidasDeckSizeLegal(preset.cardIds)) {
    throw new Error(`Preset deck "${deckId}" has invalid size ${preset.cardIds.length}`);
  }
  const unavailable = preset.cardIds.filter(id => { const card = findCardDef(id); return !card || card.retired || !card.collectible; }).length;
  if (unavailable) throw new Error(`Replace ${unavailable} unavailable card slots before playing.`);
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

const VALID_DECK_ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;

function sanitizeDeckText(value: unknown, maxLen: number, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const cleaned = value.replace(/[\u0000-\u001F\u007F<>]/g, '').trim();
  return cleaned.slice(0, maxLen) || fallback;
}

/**
 * Validates and normalizes an untrusted custom deck payload for authoritative persistence.
 */
export function validateCustomDeckPayload(
  raw: unknown,
  expectedDeckId?: string,
): StoredCustomDeck {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Deck payload must be an object');
  }
  const obj = raw as Record<string, unknown>;
  const rawId = typeof obj.id === 'string' ? obj.id.trim() : '';
  const deckId = expectedDeckId !== undefined ? expectedDeckId.trim() : rawId;

  if (!VALID_DECK_ID_RE.test(deckId)) {
    throw new Error('Deck ID must be 1-64 characters of letters, numbers, "_" or "-"');
  }
  if (expectedDeckId !== undefined && rawId && rawId !== deckId) {
    throw new Error('Deck ID in body does not match URL');
  }
  if (!Array.isArray(obj.cardIds)) {
    throw new Error('Custom deck cardIds must be an array');
  }

  const name = sanitizeDeckText(obj.name, 40, 'Custom Deck');
  const nameEn = sanitizeDeckText(obj.nameEn, 40, name);
  const description = sanitizeDeckText(obj.description, 160, '');
  const descriptionEn = sanitizeDeckText(obj.descriptionEn, 160, description);

  const validated = validateDeckSubmission({
    deckId,
    deckName: name,
    cardIds: obj.cardIds as string[],
    ...(obj.colors !== undefined ? { colors: obj.colors as ManaColor[] } : {}),
  });

  const color: StoredCustomDeck['color'] =
    validated.colors.length > 1
      ? 'MULTI'
      : (validated.colors[0] ?? 'COLORLESS');

  return {
    id: deckId,
    name,
    nameEn,
    description,
    descriptionEn,
    color,
    colors: validated.colors,
    cardIds: validated.cardIds,
    isCustom: true,
    updatedAt: Date.now(),
  };
}
