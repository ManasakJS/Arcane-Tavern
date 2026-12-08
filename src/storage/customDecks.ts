import { DECK_SIZE, type CardDefinition, type DeckPreset, type ManaColor } from '../engine/types';

export const CUSTOM_DECKS_STORAGE_KEY = 'arcane_tavern_custom_decks_v2';
export const REQUIRED_CUSTOM_DECK_SIZE = DECK_SIZE;

const CANONICAL_COLOR_ORDER: readonly ManaColor[] = [
  'WHITE',
  'BLUE',
  'BLACK',
  'RED',
  'GREEN',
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

/**
 * Derives canonical WUBRG ManaColor list from a collection of card definitions.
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
 * Validates a custom deck list against v2 deckbuilding rules:
 * - Exactly 30 cards
 * - Every card exists and is collectible
 * - Max 1 copy per LEGENDARY, max 2 copies per non-LEGENDARY
 * - Derives canonical color identity array
 */
export function validateCustomDeck(
  cardIds: readonly string[],
  getCardDef: (cardId: string) => CardDefinition,
): CustomDeckValidationResult {
  const errors: string[] = [];
  const counts = new Map<string, number>();
  const reportedOverLimit = new Set<string>();
  const colorSet = new Set<ManaColor>();

  if (cardIds.length !== REQUIRED_CUSTOM_DECK_SIZE) {
    errors.push(
      `เด็คต้องมีการ์ดครบ ${REQUIRED_CUSTOM_DECK_SIZE} ใบ (ปัจจุบันมี ${cardIds.length} ใบ)`,
    );
  }

  for (const cardId of cardIds) {
    let def: CardDefinition | undefined;
    try {
      def = getCardDef(cardId);
    } catch {
      def = undefined;
    }

    if (!def) {
      errors.push(`ไม่พบข้อมูลการ์ดรหัส "${cardId}"`);
      continue;
    }

    if (!def.collectible) {
      errors.push(`การ์ด "${def.name}" (${cardId}) เป็นการ์ดพิเศษที่ไม่สามารถใส่ในเด็คได้`);
    }

    const nextCount = (counts.get(cardId) ?? 0) + 1;
    counts.set(cardId, nextCount);

    const maxCopies = def.rarity === 'LEGENDARY' ? 1 : 2;
    if (nextCount > maxCopies && !reportedOverLimit.has(cardId)) {
      reportedOverLimit.add(cardId);
      errors.push(
        def.rarity === 'LEGENDARY'
          ? `การ์ดระดับ Legendary "${def.name}" ใส่ได้สูงสุด 1 ใบ`
          : `การ์ด "${def.name}" ใส่ได้สูงสุด 2 ใบ`,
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

  const colors = CANONICAL_COLOR_ORDER.filter((c) => colorSet.has(c));

  return {
    valid: errors.length === 0,
    errors,
    colors,
  };
}

/**
 * Loads all user-created custom decks from localStorage.
 */
export function loadCustomDecks(): DeckPreset[] {
  const storage = getStorage();
  if (!storage) return [];

  try {
    const raw = storage.getItem(CUSTOM_DECKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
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
        const rawColors = Array.isArray(deck.colors)
          ? deck.colors.filter((c): c is ManaColor => CANONICAL_COLOR_ORDER.includes(c))
          : [];
        const fallbackColor =
          deck.color !== 'COLORLESS' &&
          deck.color !== 'MULTI' &&
          CANONICAL_COLOR_ORDER.includes(deck.color)
            ? [deck.color]
            : [];
        return {
          ...deck,
          cardIds: [...deck.cardIds],
          colors: rawColors.length > 0 ? rawColors : fallbackColor,
          isCustom: true,
        };
      });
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
