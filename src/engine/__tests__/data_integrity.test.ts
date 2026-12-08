/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import cardsJson from '@/data/cards.json';
import decksJson from '@/data/decks.json';
import { getAllCards, getAllColors, getAllDecks, getCollectibleCards } from '@/engine';
import type { CardDefinition, DeckPreset } from '@/engine';

const engineSources = import.meta.glob(
  ['/src/engine/**/*.ts', '!/src/engine/__tests__/**'],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>;

const colorSources = import.meta.glob('/src/data/colors.ts', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const EXPECTED_NON_COLLECTIBLE_IDS = [
  'the_coin',
  'squire_token',
  'wolf_pup_token',
  'obsidian_titan',
];
const EXPECTED_DECK_IDS = [
  'white_deck',
  'blue_deck',
  'black_deck',
  'red_deck',
  'green_deck',
];
const VALID_MANA_COLORS = new Set(['WHITE', 'BLUE', 'BLACK', 'RED', 'GREEN']);
const VALID_CARD_COLORS = new Set(['WHITE', 'BLUE', 'BLACK', 'RED', 'GREEN', 'COLORLESS']);
const VALID_CARD_TYPES = new Set(['CREATURE', 'INSTANT', 'SORCERY']);
const VALID_RARITIES = new Set(['COMMON', 'RARE', 'LEGENDARY']);
const VALID_ART_THEMES = new Set([
  'fire',
  'frost',
  'arcane',
  'nature',
  'iron',
  'holy',
  'shadow',
  'gold',
]);
const VALID_TARGET_REQS = new Set([
  'NONE',
  'ANY',
  'ANY_MINION',
  'ENEMY',
  'ENEMY_MINION',
  'FRIENDLY_MINION',
]);
const VALID_KEYWORDS = new Set([
  'HASTE',
  'FLYING',
  'REACH',
  'TRAMPLE',
  'FIRST_STRIKE',
  'VIGILANCE',
  'LIFELINK',
  'DEATHTOUCH',
  'ETB',
  'CHARGE',
]);

describe('Data Integrity & Pure MTG Engine Architecture', () => {
  it('verifies cards.json contains all 43 valid card definitions (39 collectible + 4 non-collectible)', () => {
    // Arrange
    const rawCards = cardsJson as CardDefinition[];
    const allCards = getAllCards();
    const collectible = getCollectibleCards();

    // Assert
    expect(rawCards).toHaveLength(43);
    expect(allCards).toHaveLength(43);
    expect(collectible).toHaveLength(39);

    const uniqueIds = new Set(allCards.map((c) => c.id));
    expect(uniqueIds.size).toBe(43);

    const nonCollectibleIds = allCards.filter((c) => !c.collectible).map((c) => c.id);
    expect(nonCollectibleIds.sort()).toEqual([...EXPECTED_NON_COLLECTIBLE_IDS].sort());

    const legendaries = allCards.filter((c) => c.rarity === 'LEGENDARY');
    expect(legendaries.map((c) => c.id).sort()).toEqual([
      'archangel_aurelia',
      'dreadlord_malakor',
      'inferno_hellkite',
      'leviathan_tempest',
      'worldspine_behemoth',
    ]);

    for (const card of allCards) {
      expect(card.id.trim().length).toBeGreaterThan(0);
      expect(card.name.trim().length).toBeGreaterThan(0);
      expect(card.nameEn.trim().length).toBeGreaterThan(0);
      expect(card.description.trim().length).toBeGreaterThan(0);
      expect(VALID_CARD_COLORS.has(card.color)).toBe(true);
      expect(VALID_CARD_TYPES.has(card.type)).toBe(true);
      if (card.rarity !== undefined) {
        expect(VALID_RARITIES.has(card.rarity)).toBe(true);
      }
      expect(Number.isInteger(card.cost)).toBe(true);
      expect(card.cost).toBeGreaterThanOrEqual(0);
      expect(card.cost).toBeLessThanOrEqual(10);
      expect(VALID_TARGET_REQS.has(card.targetRequirement)).toBe(true);
      expect(VALID_ART_THEMES.has(card.art.theme)).toBe(true);
      expect(card.art.emblem.trim().length).toBeGreaterThan(0);
      expect(card.art.accentColor.trim().length).toBeGreaterThan(0);
      expect(card.art.bgGradient.trim().length).toBeGreaterThan(0);

      for (const kw of card.keywords) {
        expect(VALID_KEYWORDS.has(kw)).toBe(true);
      }

      if (card.type === 'CREATURE') {
        expect(typeof card.attack).toBe('number');
        expect(typeof card.health).toBe('number');
        expect(card.attack!).toBeGreaterThanOrEqual(0);
        expect(card.health!).toBeGreaterThanOrEqual(1);
      } else {
        expect(card.attack).toBeUndefined();
        expect(card.health).toBeUndefined();
        expect(card.effects.length).toBeGreaterThan(0);
      }

      for (const effect of card.effects) {
        switch (effect.type) {
          case 'DAMAGE':
          case 'HEAL_HERO':
          case 'HEAL_TARGET':
          case 'DRAIN_TARGET':
          case 'AOE_ENEMY_MINIONS':
          case 'AOE_ALL_ENEMIES':
          case 'GAIN_TEMP_MANA':
          case 'GAIN_MAX_MANA':
            expect(effect.amount).toBeGreaterThan(0);
            break;
          case 'DRAW_CARDS':
          case 'SUMMON_TOKEN':
            expect(effect.count).toBeGreaterThan(0);
            if (effect.type === 'SUMMON_TOKEN') {
              expect(uniqueIds.has(effect.tokenCardId)).toBe(true);
            }
            break;
          case 'BUFF_MINION':
          case 'TEMP_BUFF_MINION':
          case 'BUFF_ALL_FRIENDLY':
            expect(effect.attack).toBeGreaterThanOrEqual(0);
            expect(effect.health).toBeGreaterThanOrEqual(0);
            expect(effect.attack + effect.health).toBeGreaterThan(0);
            break;
          case 'TAP_MINION':
          case 'TAP_ALL_ENEMIES':
          case 'BOUNCE_MINION':
          case 'DESTROY_MINION':
            break;
        }
      }
    }
  });

  it('verifies decks.json has 5 color starter decks of 20 valid cards respecting color, copy limits, and 1-Legendary cap', () => {
    // Arrange
    const rawDecks = decksJson as DeckPreset[];
    const allDecks = getAllDecks();
    const allColors = getAllColors();
    const cardById = new Map(getAllCards().map((c) => [c.id, c]));

    // Assert
    expect(rawDecks).toHaveLength(5);
    expect(allDecks).toHaveLength(5);
    expect(allColors).toHaveLength(5);
    expect(allDecks.map((d) => d.id).sort()).toEqual([...EXPECTED_DECK_IDS].sort());

    for (const colorDef of allColors) {
      expect(VALID_MANA_COLORS.has(colorDef.id)).toBe(true);
      expect(
        allDecks.some((d) => d.id === colorDef.starterDeckId && d.color === colorDef.id),
      ).toBe(true);
    }

    for (const deck of allDecks) {
      expect(deck.name.trim().length).toBeGreaterThan(0);
      expect(deck.nameEn.trim().length).toBeGreaterThan(0);
      expect(deck.description.trim().length).toBeGreaterThan(0);
      expect(VALID_MANA_COLORS.has(deck.color)).toBe(true);
      expect(deck.cardIds).toHaveLength(20);

      const copyCounts = new Map<string, number>();
      for (const cardId of deck.cardIds) {
        const card = cardById.get(cardId);
        expect(card).toBeDefined();
        expect(card!.collectible).toBe(true);
        expect(card!.color === 'COLORLESS' || card!.color === deck.color).toBe(true);

        const nextCount = (copyCounts.get(cardId) ?? 0) + 1;
        copyCounts.set(cardId, nextCount);
        const maxCopies = card!.rarity === 'LEGENDARY' ? 1 : 2;
        expect(nextCount).toBeLessThanOrEqual(maxCopies);
      }
    }
  });

  it('enforces pure TypeScript architecture in src/engine/ and src/data/colors.ts with zero UI/DOM/Canvas imports', () => {
    // Arrange
    const entries = [...Object.entries(engineSources), ...Object.entries(colorSources)];
    expect(entries.length).toBeGreaterThanOrEqual(10);

    const forbiddenImportPattern =
      /(?:from\s+['"](?:react|react-dom|framer-motion|zustand|@\/vfx[^'"]*)(?:\/[^'"]*)?['"]|require\(\s*['"](?:react|react-dom|framer-motion|zustand)['"]\s*\))/;
    const forbiddenGlobals = [
      /\bwindow\./,
      /\bdocument\./,
      /\blocalStorage\b/,
      /\bHTMLCanvasElement\b/,
      /\bCanvasRenderingContext2D\b/,
    ];

    // Act & Assert
    for (const [filePath, source] of entries) {
      expect(filePath).not.toContain('__tests__');
      expect(source, `Forbidden UI/state/VFX import in ${filePath}`).not.toMatch(
        forbiddenImportPattern,
      );
      for (const pattern of forbiddenGlobals) {
        expect(source, `Forbidden DOM/Canvas global ${pattern} in ${filePath}`).not.toMatch(
          pattern,
        );
      }
    }
  });
});
