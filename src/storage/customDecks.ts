import { isMidasDeckSizeLegal, isMidasPackageCard, isMidasDeck } from '../engine/midasCampaignRules';
import { hiddenLegacyCardIds } from '../engine/deckVisibility';
import { maxCopiesPerCard } from '../engine/deckRules';
import { findCardDef } from '../engine/cardRegistry';
import { DECK_SIZE, type CardDefinition, type DeckPreset, type ManaColor } from '../engine/types';

export const CUSTOM_DECKS_STORAGE_KEY = 'arcane_tavern_custom_decks_v3';
const LEGACY_CUSTOM_DECKS_STORAGE_KEY_V2 = 'arcane_tavern_custom_decks_v2';
const CLOUD_DECKS_CACHE_PREFIX = 'arcane_tavern_cloud_decks_v1_';
export const REQUIRED_CUSTOM_DECK_SIZE = DECK_SIZE;

const CANONICAL_COLOR_ORDER: readonly ManaColor[] = [
  'YELLOW',
  'WHITE',
  'BLUE',
  'BLACK',
  'RED',
  'GREEN',
  'GRAY',
];

export interface CustomDeckValidationResult {
  valid: boolean;
  errors: string[];
  colors: ManaColor[];
}

function getStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

function isCanonicalColor(color: string): color is ManaColor {
  return (CANONICAL_COLOR_ORDER as readonly string[]).includes(color);
}

function sanitizeCardIds(
  cardIds: readonly unknown[],
  lookupCard: (cardId: string) => CardDefinition | undefined,
): string[] {
  const sanitized: string[] = [];
  for (const id of cardIds) {
    if (typeof id !== 'string') continue;
    const def = lookupCard(id);
    if (id.length>0&&id.length<=120&&(!def || def.collectible || def.retired || hiddenLegacyCardIds.has(id))) {
      sanitized.push(id);
    }
  }
  return sanitized;
}

/**
 * Derives canonical 7-color ManaColor list from a collection of card definitions.
 */
export function deriveDeckColors(
  cardIds: readonly string[],
  getCardDef: (cardId: string) => CardDefinition,
): ManaColor[] {
  const found = new Set<ManaColor>();
  for (const cardId of cardIds) {
    try {
      const def = getCardDef(cardId);
      if (Array.isArray(def.colors) && def.colors.length > 0) {
        for (const c of def.colors) {
          if (CANONICAL_COLOR_ORDER.includes(c)) {
            found.add(c);
          }
        }
      } else if (
        def.color !== 'COLORLESS' &&
        def.color !== 'MULTI' &&
        CANONICAL_COLOR_ORDER.includes(def.color)
      ) {
        found.add(def.color);
      }
    } catch {
      // Ignore unknown cards during color derivation; validateCustomDeck reports them.
    }
  }
  return CANONICAL_COLOR_ORDER.filter((c) => found.has(c));
}

/**
 * Validates a custom deck list against v3 deckbuilding rules:
 * - Exactly 40 cards (supports CREATURE, INSTANT, SORCERY, and FIELD)
 * - Every card exists and is collectible
 * - Max copies of each card by rarity: Common 4, Rare 3, Epic 2, Legendary 1
 * - Derives canonical 7-color identity array
 */
export function validateCustomDeck(
  cardIds: readonly string[],
  getCardDef: (cardId: string) => CardDefinition,
  language: 'th' | 'en' = 'th',
): CustomDeckValidationResult {
  const errors: string[] = [];
  const counts = new Map<string, number>();
  const reportedOverLimit = new Set<string>();
  const colorSet = new Set<ManaColor>();
  let unavailableSlots = 0;

  if (!isMidasDeckSizeLegal(cardIds)) {
    const midas = cardIds.some(isMidasPackageCard);
    errors.push(midas
      ? !isMidasDeck(cardIds)
        ? language === 'en' ? 'Midas requires King, Castle and Gold Mine exactly once.' : 'เด็คไมดาสต้องมีราชา ปราสาท และเหมืองครบอย่างละ 1 ใบ'
        : language === 'en' ? 'Midas deck must contain 40–50 cards.' : 'เด็คไมดาสต้องมี 40–50 ใบ'
      : language === 'en'
        ? `Deck must contain exactly ${REQUIRED_CUSTOM_DECK_SIZE} cards (currently ${cardIds.length}).`
        : `เด็คต้องมีการ์ดครบ ${REQUIRED_CUSTOM_DECK_SIZE} ใบ (ปัจจุบันมี ${cardIds.length} ใบ)`);
  }

  for (const cardId of cardIds) {
    let def: CardDefinition | undefined;
    try {
      def = getCardDef(cardId);
    } catch {
      def = undefined;
    }

    if (!def) {
      unavailableSlots++;
      continue;
    }

    if (def.retired || hiddenLegacyCardIds.has(def.id)) {
      unavailableSlots++;
      continue;
    }
    if (!def.collectible) {
      errors.push(language === 'en'
        ? `"${def.nameEn}" is not collectible and cannot be included in a deck.`
        : `การ์ด "${def.name}" (${cardId}) เป็นการ์ดพิเศษที่ไม่สามารถใส่ในเด็คได้`);
    }

    const nextCount = (counts.get(cardId) ?? 0) + 1;
    counts.set(cardId, nextCount);

    const maxCopies = maxCopiesPerCard(def.rarity);
    if (nextCount > maxCopies && !reportedOverLimit.has(cardId)) {
      reportedOverLimit.add(cardId);
      errors.push(
        language === 'en'
          ? `"${def.nameEn}" can have at most ${maxCopies} ${maxCopies === 1 ? 'copy' : 'copies'} per deck.`
          : `การ์ด "${def.name}" ใส่ได้สูงสุด ${maxCopies} ใบ`,
      );
    }

    if (Array.isArray(def.colors) && def.colors.length > 0) {
      for (const c of def.colors) {
        if (CANONICAL_COLOR_ORDER.includes(c)) {
          colorSet.add(c);
        }
      }
    } else if (
      def.color !== 'COLORLESS' &&
      def.color !== 'MULTI' &&
      CANONICAL_COLOR_ORDER.includes(def.color)
    ) {
      colorSet.add(def.color);
    }
  }

  if (unavailableSlots > 0) errors.unshift(language === 'en'
    ? `Replace ${unavailableSlots} unavailable card slots before playing.`
    : `เปลี่ยนการ์ดที่ไม่สามารถใช้ได้ ${unavailableSlots} ช่องก่อนเล่น`);
  const colors = CANONICAL_COLOR_ORDER.filter((c) => colorSet.has(c));

  return {
    valid: errors.length === 0,
    errors,
    colors,
  };
}

function normalizeStoredDecks(
  parsed: unknown,
  lookupCard: (cardId: string) => CardDefinition | undefined,
): DeckPreset[] {
  if (!Array.isArray(parsed)) return [];

  return parsed
    .filter(
      (item): item is DeckPreset =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as DeckPreset).id === 'string' &&
        typeof (item as DeckPreset).name === 'string' &&
        Array.isArray((item as DeckPreset).cardIds),
    )
    .map((deck) => {
      const validCardIds = sanitizeCardIds(deck.cardIds, lookupCard);
      const derivedColors = deriveDeckColors(validCardIds, (id) => {
        const def = lookupCard(id);
        if (!def) throw new Error(`Unknown card ${id}`);
        return def;
      });
      const rawColors = Array.isArray(deck.colors)
        ? deck.colors.filter((c): c is ManaColor => isCanonicalColor(c))
        : [];
      const fallbackColor =
        deck.color !== 'COLORLESS' &&
        deck.color !== 'MULTI' &&
        isCanonicalColor(deck.color)
          ? [deck.color]
          : [];
      const colors =
        derivedColors.length > 0
          ? derivedColors
          : rawColors.length > 0
            ? rawColors
            : fallbackColor;

      return {
        ...deck,
        color: colors.length > 1 ? 'MULTI' : (colors[0] ?? deck.color ?? 'COLORLESS'),
        cardIds: validCardIds,
        colors,
        isCustom: true,
      };
    });
}

/**
 * Loads all user-created custom decks from localStorage (v3 key),
 * safely migrating legacy v2 decks, retaining unavailable references for the repair notice.
 */
export function loadCustomDecks(
  lookupCard: (cardId: string) => CardDefinition | undefined = findCardDef,
): DeckPreset[] {
  const storage = getStorage();
  if (!storage) return [];

  try {
    const rawV3 = storage.getItem(CUSTOM_DECKS_STORAGE_KEY);
    if (rawV3) {
      const parsed: unknown = JSON.parse(rawV3);
      return normalizeStoredDecks(parsed, lookupCard);
    }

    const rawV2 = storage.getItem(LEGACY_CUSTOM_DECKS_STORAGE_KEY_V2);
    if (!rawV2) return [];

    const parsedV2: unknown = JSON.parse(rawV2);
    const migrated = normalizeStoredDecks(parsedV2, lookupCard);
    storage.setItem(CUSTOM_DECKS_STORAGE_KEY, JSON.stringify(migrated));
    return migrated;
  } catch {
    return [];
  }
}

/**
 * Saves (creates or updates by id) a custom deck in localStorage and returns the updated list.
 */
export function saveCustomDeck(deck: DeckPreset): DeckPreset[] {
  const existing = loadCustomDecks();
  const normalized: DeckPreset = {
    ...deck,
    cardIds: [...deck.cardIds],
    isCustom: true,
  } as DeckPreset;

  const index = existing.findIndex((d) => d.id === normalized.id);
  const updated =
    index >= 0
      ? existing.map((d, idx) => (idx === index ? normalized : d))
      : [...existing, normalized];

  const storage = getStorage();
  if (storage) {
    storage.setItem(CUSTOM_DECKS_STORAGE_KEY, JSON.stringify(updated));
  }
  return updated;
}

/**
 * Deletes a custom deck by id from localStorage and returns the updated list.
 */
export function deleteCustomDeck(deckId: string): DeckPreset[] {
  const updated = loadCustomDecks().filter((d) => d.id !== deckId);
  const storage = getStorage();
  if (storage) {
    storage.setItem(CUSTOM_DECKS_STORAGE_KEY, JSON.stringify(updated));
  }
  return updated;
}

/**
 * Loads cached cloud custom decks for a specific signed-in user uid.
 */
export function loadCachedCloudDecks(
  uid: string,
  lookupCard: (cardId: string) => CardDefinition | undefined = findCardDef,
): DeckPreset[] {
  const storage = getStorage();
  if (!storage || !uid.trim()) return [];
  try {
    const raw = storage.getItem(`${CLOUD_DECKS_CACHE_PREFIX}${uid.trim()}`);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return normalizeStoredDecks(parsed, lookupCard);
  } catch {
    return [];
  }
}

/**
 * Caches cloud custom decks locally per user uid for fast offline/Bot read-through.
 */
export function saveCachedCloudDecks(uid: string, decks: readonly DeckPreset[]): void {
  const storage = getStorage();
  if (!storage || !uid.trim()) return;
  try {
    storage.setItem(`${CLOUD_DECKS_CACHE_PREFIX}${uid.trim()}`, JSON.stringify(decks));
  } catch {
    // Ignore storage quota errors
  }
}
