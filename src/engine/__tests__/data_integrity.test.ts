/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import cardsJson from '@/data/cards.json';
import decksJson from '@/data/decks.json';
import { getAllCards, getAllDecks, getAllHeroClasses, getCollectibleCards } from '@/engine';
import type { CardDefinition, DeckPreset } from '@/engine';

const engineSources = import.meta.glob(
  ['/src/engine/**/*.ts', '!/src/engine/__tests__/**'],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>;

const heroSources = import.meta.glob('/src/data/heroes.ts', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const EXPECTED_NON_COLLECTIBLE_IDS = ['the_coin', 'squire_token', 'wolf_pup_token'];
const EXPECTED_DECK_IDS = ['mage_starter', 'warrior_starter', 'priest_starter'];
const VALID_HERO_CLASSES = new Set(['MAGE', 'WARRIOR', 'PRIEST']);
const VALID_CARD_CLASSES = new Set(['NEUTRAL', 'MAGE', 'WARRIOR', 'PRIEST']);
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
const VALID_KEYWORDS = new Set(['TAUNT', 'CHARGE', 'BATTLECRY']);

describe('Data Integrity & Pure Engine Architecture', () => {
  it('verifies cards.json contains all 37 valid card definitions (34 collectible + 3 non-collectible)', () => {
    // Arrange
    const rawCards = cardsJson as CardDefinition[];
    const allCards = getAllCards();
    const collectible = getCollectibleCards();

    // Assert
    expect(rawCards).toHaveLength(37);
    expect(allCards).toHaveLength(37);
    expect(collectible).toHaveLength(34);

    const uniqueIds = new Set(allCards.map((c) => c.id));
    expect(uniqueIds.size).toBe(37);

    const nonCollectibleIds = allCards.filter((c) => !c.collectible).map((c) => c.id);
    expect(nonCollectibleIds.sort()).toEqual([...EXPECTED_NON_COLLECTIBLE_IDS].sort());

    const legendaries = allCards.filter((c) => c.rarity === 'LEGENDARY');
    expect(legendaries.map((c) => c.id).sort()).toEqual([
      'archmage_solaris',
      'iron_colossus',
      'seraphina_dawn',
    ]);

    for (const card of allCards) {
      expect(card.id.trim().length).toBeGreaterThan(0);
      expect(card.name.trim().length).toBeGreaterThan(0);
      expect(card.nameEn.trim().length).toBeGreaterThan(0);
      expect(card.description.trim().length).toBeGreaterThan(0);
      expect(VALID_CARD_CLASSES.has(card.cardClass)).toBe(true);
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

      if (card.type === 'MINION') {
        expect(typeof card.attack).toBe('number');
        expect(typeof card.health).toBe('number');
        expect(card.attack!).toBeGreaterThanOrEqual(0);
        expect(card.health!).toBeGreaterThanOrEqual(1);
      } else {
        expect(card.type).toBe('SPELL');
        expect(card.attack).toBeUndefined();
        expect(card.health).toBeUndefined();
        expect(card.effects.length).toBeGreaterThan(0);
      }

      for (const effect of card.effects) {
        switch (effect.type) {
          case 'DAMAGE':
          case 'HEAL_HERO':
          case 'HEAL_TARGET':
          case 'GAIN_ARMOR':
          case 'AOE_ENEMY_MINIONS':
          case 'AOE_ALL_ENEMIES':
          case 'GAIN_TEMP_MANA':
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
          case 'BUFF_ALL_FRIENDLY':
            expect(effect.attack).toBeGreaterThanOrEqual(0);
            expect(effect.health).toBeGreaterThanOrEqual(0);
            expect(effect.attack + effect.health).toBeGreaterThan(0);
            break;
        }
      }
    }
  });

  it('verifies decks.json has 3 class starter decks of 20 valid cards respecting class, copy limits, and 1-Legendary cap', () => {
    // Arrange
    const rawDecks = decksJson as DeckPreset[];
    const allDecks = getAllDecks();
    const allClasses = getAllHeroClasses();
    const cardById = new Map(getAllCards().map((c) => [c.id, c]));

    // Assert
    expect(rawDecks).toHaveLength(3);
    expect(allDecks).toHaveLength(3);
    expect(allClasses).toHaveLength(3);
    expect(allDecks.map((d) => d.id).sort()).toEqual([...EXPECTED_DECK_IDS].sort());

    for (const heroClassDef of allClasses) {
      expect(VALID_HERO_CLASSES.has(heroClassDef.id)).toBe(true);
      expect(allDecks.some((d) => d.id === heroClassDef.starterDeckId && d.heroClass === heroClassDef.id)).toBe(true);
    }

    for (const deck of allDecks) {
      expect(deck.name.trim().length).toBeGreaterThan(0);
      expect(deck.nameEn.trim().length).toBeGreaterThan(0);
      expect(deck.description.trim().length).toBeGreaterThan(0);
      expect(VALID_HERO_CLASSES.has(deck.heroClass)).toBe(true);
      expect(deck.cardIds).toHaveLength(20);

      const copyCounts = new Map<string, number>();
      for (const cardId of deck.cardIds) {
        const card = cardById.get(cardId);
        expect(card).toBeDefined();
        expect(card!.collectible).toBe(true);
        expect(card!.cardClass === 'NEUTRAL' || card!.cardClass === deck.heroClass).toBe(true);

        const nextCount = (copyCounts.get(cardId) ?? 0) + 1;
        copyCounts.set(cardId, nextCount);
        const maxCopies = card!.rarity === 'LEGENDARY' ? 1 : 2;
        expect(nextCount).toBeLessThanOrEqual(maxCopies);
      }
    }
  });

  it('enforces pure TypeScript architecture in src/engine/ and src/data/heroes.ts with zero UI/DOM/Canvas imports', () => {
    // Arrange
    const entries = [...Object.entries(engineSources), ...Object.entries(heroSources)];
    expect(entries.length).toBeGreaterThanOrEqual(9);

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
