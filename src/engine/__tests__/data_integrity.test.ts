/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import cardsJson from '@/data/cards.json';
import decksJson from '@/data/decks.json';
import {
  DECK_SIZE,
  getAllCards,
  getAllColors,
  getAllDecks,
  getCollectibleCards,
  GUILD_PAIRS,
  LAND_INFO,
  type CardDefinition,
  type CardEffect,
  type DeckPreset,
  type ManaColor,
} from '@/engine';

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
  'skeleton_token',
  'ember_spark_token',
  'obsidian_titan',
];

const EXPECTED_DECK_IDS = [
  'white_deck',
  'blue_deck',
  'black_deck',
  'red_deck',
  'green_deck',
  'wu_aegis',
  'ub_abyss',
  'br_bloodflame',
  'rg_wildfire',
  'gw_sunfang',
];

const VALID_MANA_COLORS = new Set<string>(['WHITE', 'BLUE', 'BLACK', 'RED', 'GREEN']);
const VALID_CARD_COLORS = new Set<string>([
  'WHITE',
  'BLUE',
  'BLACK',
  'RED',
  'GREEN',
  'COLORLESS',
  'MULTI',
]);
const VALID_CARD_TYPES = new Set<string>(['CREATURE', 'INSTANT', 'SORCERY', 'RELIC']);
const VALID_RARITIES = new Set<string>(['COMMON', 'RARE', 'LEGENDARY']);
const VALID_ART_THEMES = new Set<string>([
  'fire',
  'frost',
  'arcane',
  'nature',
  'iron',
  'holy',
  'shadow',
  'gold',
]);
const VALID_TARGET_REQS = new Set<string>([
  'NONE',
  'ANY',
  'ANY_MINION',
  'ENEMY',
  'ENEMY_MINION',
  'FRIENDLY_MINION',
]);
const VALID_KEYWORDS = new Set<string>([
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
const VALID_POSITION_RULES = new Set<string>(['FLANK', 'CENTER', 'ADJACENT_AURA']);
const VALID_RELIC_AURAS = new Set<string>([
  'FRIENDLY_CREATURES_BUFF',
  'MANA_BONUS_ON_PICK',
  'END_OF_TURN_ARMOR',
  'END_OF_TURN_DAMAGE',
  'NIGHT_DRAIN_BONUS',
  'POISON_AMPLIFY',
]);

function validateEffectList(effects: readonly CardEffect[], uniqueIds: ReadonlySet<string>): void {
  for (const effect of effects) {
    switch (effect.type) {
      case 'DAMAGE':
      case 'HEAL_HERO':
      case 'HEAL_TARGET':
      case 'DRAIN_TARGET':
      case 'AOE_ENEMY_MINIONS':
      case 'AOE_ALL_ENEMIES':
      case 'GAIN_TEMP_MANA':
      case 'GAIN_MAX_MANA':
      case 'INCREASE_MAX_HP':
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
      case 'GAIN_ARMOR':
        expect(effect.amount).toBeGreaterThan(0);
        expect(['SELF_HERO', 'TARGET']).toContain(effect.target);
        break;
      case 'APPLY_STATUS':
        expect(['poison', 'bleeding', 'laceration']).toContain(effect.status);
        expect(effect.amount).toBeGreaterThan(0);
        break;
      case 'GAIN_COLOR_MANA':
        expect(effect.color === 'PRIMARY' || VALID_MANA_COLORS.has(effect.color)).toBe(true);
        expect(effect.amount).toBeGreaterThan(0);
        break;
      case 'X_BUFF_SELF':
        expect(effect.attackPerX + effect.healthPerX).toBeGreaterThan(0);
        break;
      case 'X_DAMAGE':
      case 'X_GAIN_ARMOR':
        expect(effect.multiplier).toBeGreaterThan(0);
        break;
      case 'X_DRAW':
        if (effect.divisor !== undefined) {
          expect(effect.divisor).toBeGreaterThan(0);
        }
        break;
      case 'REANIMATE_CREATURE':
        if (effect.maxCost !== undefined) {
          expect(effect.maxCost).toBeGreaterThan(0);
        }
        break;
      case 'SACRIFICE_FRIENDLY_FOR':
        expect(effect.bonusEffects.length).toBeGreaterThan(0);
        validateEffectList(effect.bonusEffects, uniqueIds);
        break;
      case 'SET_TIME_OF_DAY':
        expect(['DAY', 'NIGHT']).toContain(effect.timeOfDay);
        break;
      case 'TAP_MINION':
      case 'TAP_ALL_ENEMIES':
      case 'BOUNCE_MINION':
      case 'DESTROY_MINION':
        break;
    }
  }
}

describe('Data Integrity & Pure MTG v2 Engine Architecture', () => {
  it('verifies cards.json contains all 82 valid v2 card definitions (76 collectible + 6 non-collectible) with zero "มินเนียน"', () => {
    // Arrange
    const rawCards = cardsJson as CardDefinition[];
    const allCards = getAllCards();
    const collectible = getCollectibleCards();

    // Assert
    expect(rawCards).toHaveLength(82);
    expect(allCards).toHaveLength(82);
    expect(collectible).toHaveLength(76);

    const uniqueIds = new Set(allCards.map((c) => c.id));
    expect(uniqueIds.size).toBe(82);

    const nonCollectibleIds = allCards.filter((c) => !c.collectible).map((c) => c.id);
    expect(nonCollectibleIds.sort()).toEqual([...EXPECTED_NON_COLLECTIBLE_IDS].sort());

    const legendaries = allCards.filter((c) => c.rarity === 'LEGENDARY');
    expect(legendaries.length).toBeGreaterThanOrEqual(5);

    for (const card of allCards) {
      expect(card.id.trim().length).toBeGreaterThan(0);
      expect(card.name.trim().length).toBeGreaterThan(0);
      expect(card.nameEn.trim().length).toBeGreaterThan(0);
      expect(card.description.trim().length).toBeGreaterThan(0);
      expect(JSON.stringify(card)).not.toContain('มินเนียน');

      expect(VALID_CARD_COLORS.has(card.color)).toBe(true);
      expect(VALID_CARD_TYPES.has(card.type)).toBe(true);
      if (card.rarity !== undefined) {
        expect(VALID_RARITIES.has(card.rarity)).toBe(true);
      }

      // manaCost & colors validation
      expect(card.manaCost).toBeDefined();
      expect(Number.isInteger(card.manaCost.generic)).toBe(true);
      expect(card.manaCost.generic).toBeGreaterThanOrEqual(0);
      let coloredTotal = 0;
      for (const [col, amt] of Object.entries(card.manaCost.colored)) {
        expect(VALID_MANA_COLORS.has(col)).toBe(true);
        expect(Number.isInteger(amt)).toBe(true);
        expect(amt!).toBeGreaterThanOrEqual(0);
        coloredTotal += amt ?? 0;
      }
      expect(coloredTotal + card.manaCost.generic).toBe(card.cost);
      expect(Array.isArray(card.colors)).toBe(true);
      for (const col of card.colors) {
        expect(VALID_MANA_COLORS.has(col)).toBe(true);
      }
      if (card.color === 'COLORLESS') {
        expect(card.colors).toHaveLength(0);
      } else if (card.color === 'MULTI') {
        expect(card.colors.length).toBeGreaterThanOrEqual(2);
      } else {
        expect(card.colors).toEqual([card.color]);
      }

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
        expect(
          card.effects.length > 0 || Boolean(card.relicAura) || Boolean(card.activatedAbility),
        ).toBe(true);
      }

      if (card.positionRule) {
        expect(VALID_POSITION_RULES.has(card.positionRule.kind)).toBe(true);
        expect(card.positionRule.description.trim().length).toBeGreaterThan(0);
      }

      if (card.relicAura) {
        expect(VALID_RELIC_AURAS.has(card.relicAura.kind)).toBe(true);
        expect(card.relicAura.amount).toBeGreaterThan(0);
        expect(card.relicAura.description.trim().length).toBeGreaterThan(0);
      }

      if (card.activatedAbility) {
        expect(card.activatedAbility.id.trim().length).toBeGreaterThan(0);
        expect(card.activatedAbility.name.trim().length).toBeGreaterThan(0);
        expect(VALID_TARGET_REQS.has(card.activatedAbility.targetRequirement)).toBe(true);
        expect(card.activatedAbility.effects.length).toBeGreaterThan(0);
        validateEffectList(card.activatedAbility.effects, uniqueIds);
      }

      // Target requirement consistency with effects
      const targetedEffectTypes = new Set([
        'DAMAGE',
        'HEAL_TARGET',
        'DRAIN_TARGET',
        'BUFF_MINION',
        'TEMP_BUFF_MINION',
        'TAP_MINION',
        'BOUNCE_MINION',
        'DESTROY_MINION',
        'APPLY_STATUS',
        'X_DAMAGE',
        'SACRIFICE_FRIENDLY_FOR',
      ]);
      const hasTargetedEffect =
        card.effects.some((e) => targetedEffectTypes.has(e.type)) ||
        card.effects.some((e) => e.type === 'GAIN_ARMOR' && e.target === 'TARGET');
      if (card.targetRequirement !== 'NONE') {
        expect(hasTargetedEffect).toBe(true);
      }

      validateEffectList(card.effects, uniqueIds);
    }
  });

  it('verifies decks.json has 10 30-card decks (5 mono-color + 5 dual-color guilds) respecting color identity and copy limits', () => {
    // Arrange
    const rawDecks = decksJson as DeckPreset[];
    const allDecks = getAllDecks();
    const allColors = getAllColors();
    const cardById = new Map(getAllCards().map((c) => [c.id, c]));

    // Assert
    expect(rawDecks).toHaveLength(10);
    expect(allDecks).toHaveLength(10);
    expect(allColors).toHaveLength(5);
    expect(GUILD_PAIRS).toHaveLength(5);
    expect(Object.keys(LAND_INFO).sort()).toEqual([...VALID_MANA_COLORS].sort());
    expect(allDecks.map((d) => d.id).sort()).toEqual([...EXPECTED_DECK_IDS].sort());

    for (const colorDef of allColors) {
      expect(VALID_MANA_COLORS.has(colorDef.id)).toBe(true);
      expect(
        allDecks.some((d) => d.id === colorDef.starterDeckId && d.color === colorDef.id),
      ).toBe(true);
    }

    for (const guild of GUILD_PAIRS) {
      const deck = allDecks.find((d) => d.id === guild.id);
      expect(deck).toBeDefined();
      expect(deck!.color).toBe('MULTI');
      expect(deck!.colors).toEqual(guild.colors);
      expect(deck!.cardIds).toContain(guild.signatureCardId);
    }

    for (const deck of allDecks) {
      expect(deck.name.trim().length).toBeGreaterThan(0);
      expect(deck.nameEn.trim().length).toBeGreaterThan(0);
      expect(deck.description.trim().length).toBeGreaterThan(0);
      expect(deck.colors.length).toBeGreaterThanOrEqual(1);
      for (const c of deck.colors) {
        expect(VALID_MANA_COLORS.has(c)).toBe(true);
      }
      expect(deck.cardIds).toHaveLength(DECK_SIZE);

      const allowedColors = new Set<ManaColor>(deck.colors);
      const copyCounts = new Map<string, number>();
      for (const cardId of deck.cardIds) {
        const card = cardById.get(cardId);
        expect(card).toBeDefined();
        expect(card!.collectible).toBe(true);
        expect(card!.colors.every((col) => allowedColors.has(col))).toBe(true);

        const nextCount = (copyCounts.get(cardId) ?? 0) + 1;
        copyCounts.set(cardId, nextCount);
        const maxCopies = card!.rarity === 'LEGENDARY' ? 1 : 2;
        expect(nextCount).toBeLessThanOrEqual(maxCopies);
      }
    }
  });

  it('enforces pure TypeScript architecture in src/engine/ and src/data/colors.ts with zero UI/DOM/Canvas/storage imports', () => {
    // Arrange
    const entries = [...Object.entries(engineSources), ...Object.entries(colorSources)];
    expect(entries.length).toBeGreaterThanOrEqual(13);

    const forbiddenImportPattern =
      /(?:from\s+['"](?:react|react-dom|framer-motion|zustand|@\/vfx[^'"]*)(?:\/[^'"]*)?['"]|require\(\s*['"](?:react|react-dom|framer-motion|zustand)['"]\s*\))/;
    const forbiddenGlobals = [
      /\bwindow\./,
      /\bdocument\./,
      /\blocalStorage\b/,
      /\bsessionStorage\b/,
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
        expect(source, `Forbidden DOM/Canvas/storage global ${pattern} in ${filePath}`).not.toMatch(
          pattern,
        );
      }
    }
  });
});
