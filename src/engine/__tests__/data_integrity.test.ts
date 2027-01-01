import tofuCampaign from '@/data/tofu-campaign-cards.json';
import millionYearCampaign from '@/data/million-year-campaign-cards.json';
import grayV2Cards from '@/data/gray-v2-cards.json';
import grayV2Retired from '@/data/gray-v2-retired.json';
import patch010003Retired from '@/data/patch010003-retired.json';
import whiteCoreV2 from '@/data/white-core-v2-cards.json';
import whiteCoreV2Retired from '@/data/white-core-v2-retired.json';
import gbrV2Green from '@/data/gbr-v2-green-cards.json';
import gbrV2Blue from '@/data/gbr-v2-blue-cards.json';
import gbrV2Red from '@/data/gbr-v2-red-cards.json';
import gbrV2Retired from '@/data/gbr-v2-retired.json';
import coreColorBatchTwentyTwo from '@/data/core-color-batch-twenty-two-cards.json';
import coreColorBatchTwentyOne from '@/data/core-color-batch-twenty-one-cards.json';
import coreColorBatchTwenty from '@/data/core-color-batch-twenty-cards.json';
import coreColorBatchNineteen from '@/data/core-color-batch-nineteen-cards.json';
import coreColorBatchEighteen from '@/data/core-color-batch-eighteen-cards.json';
import coreColorBatchSeventeen from '@/data/core-color-batch-seventeen-cards.json';
import coreColorBatchSixteen from '@/data/core-color-batch-sixteen-cards.json';
import coreColorBatchFifteen from '@/data/core-color-batch-fifteen-cards.json';
import coreColorBatchFourteen from '@/data/core-color-batch-fourteen-cards.json';
import coreColorBatchThirteen from '@/data/core-color-batch-thirteen-cards.json';
import coreColorBatchTwelve from '@/data/core-color-batch-twelve-cards.json';
import coreColorBatchEleven from '@/data/core-color-batch-eleven-cards.json';
import coreColorBatchTenNew from '@/data/core-color-batch-ten-cards.json';
import coreColorBatchNine from '@/data/core-color-batch-nine-cards.json';
import coreColorBatchEight from '@/data/core-color-batch-eight-cards.json';
import coreColorBatchSeven from '@/data/core-color-batch-seven-cards.json';
import coreColorBatchSix from '@/data/core-color-batch-six-cards.json';
import coreColorBatchFive from '@/data/core-color-batch-five-cards.json';
import coreColorBatchFour from '@/data/core-color-batch-four-cards.json';
import coreColorBatchThree from '@/data/core-color-batch-three-cards.json';
import coreColorBatchTwo from '@/data/core-color-batch-two-cards.json';
import coreColorTen from '@/data/core-color-ten-cards.json';
import coreColorFollowup from '@/data/core-color-followup-cards.json';
import coreColorSpells from '@/data/core-color-spell-wave-cards.json';
import coreColorCreatures from '@/data/core-color-creature-wave-cards.json';
import soulHarvestCards from '@/data/core-color-soul-harvest-cards.json';
import grayTimeWaveCards from '@/data/dec13-time-cards.json';
import redEmberCards from '@/data/dec13-ember-cards.json';
import w7Campaign from '@/data/w7-campaign-cards.json';
import w7CampaignRetired from '@/data/w7-campaign-retired.json';
import blackManorV2 from '@/data/black-manor-v2-cards.json';
import whiteEdenCards from '@/data/dec13-eden-cards.json';
import frostWaveCards from '@/data/dec13-frost-cards.json';
import greenDec13Retired from '@/data/dec13-green-retired.json';
import blackManorV2Retired from '@/data/black-manor-v2-retired.json';
import sheetDec20Retired from '@/data/dec20-sheet-retired.json';
import greenDec13Cards from '@/data/dec13-green-cards.json';
import purplePainWave from '@/data/dec13-purple-pain-cards.json';
import purpleManorWave from '@/data/dec13-purple-manor-cards.json';
import midasCampaign from '@/data/midas-campaign-cards.json';
import {isMidasDeckSizeLegal} from '../midasCampaignRules';
import midasCards from '@/data/dec13-midas-cards.json';
import midasQueen from '@/data/dec13-midas-queen-cards.json';
import midasSupport from '@/data/dec13-midas-support-cards.json';
import grayCore from '@/data/dec12-gray-core-cards.json';
import grayAdvanced from '@/data/dec12-gray-advanced-cards.json';
import grayTrain from '@/data/dec12-gray-train-cards.json';
import grayTempo from '@/data/dec12-gray-tempo-cards.json';
import grayChaos from '@/data/dec12-gray-chaos-cards.json';
import grayClockControl from '@/data/dec12-gray-clock-control-cards.json';
import grayDragon from '@/data/dec12-gray-dragon-cards.json';
import grayTimeline from '@/data/dec12-gray-timeline-cards.json';
import grayDragonEyes from '@/data/dec12-gray-dragon-eyes-cards.json';
import grayBride from '@/data/dec12-gray-bride-cards.json';
import grayRetired from '@/data/dec12-gray-retired.json';
import glojoBlackRetired from "@/data/dec12-glojo-black-retired.json";
import glojoBlackWave from "@/data/dec12-glojo-black-wave-cards.json";
import glojoStaging from '@/data/dec12-glojo-staging-cards.json';
import whiteCards from '@/data/white-rework-cards.json';
import whiteRetired from '@/data/white-rework-retired.json';
import blueRetired from '@/data/blue-rework-retired.json';
import iceGiant from '@/data/dec11-ice-giant-cards.json';
import blueCards from '@/data/blue-rework-cards.json';
import redReworkCards from '@/data/red-rework-cards.json';
import expansionCards from '@/data/expansion-cards.json';
import glojoCards from '../../data/glojo-cards.json';
/// <reference types="vite/client" />
import { maxCopiesPerCard } from '../deckRules';
import { describe, expect, it } from 'vitest';
import cardsJson from '@/data/cards.json';
import decksJson from '@/data/decks.json';
import { validateCustomDeck } from '@/storage/customDecks';
import {
  getAllCards,
  getAllColors,
  getAllDecks,
  getCardDef,
  getCollectibleCards,
  getDeckPreset,
  GUILD_PAIRS,
  RESOURCE_META,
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
  'squire_token',
  'wolf_pup_token',
  'skeleton_token',
  'ember_spark_token',
  'smoldering_spark_token',
  'obsidian_titan',
];

const EXPECTED_DECK_IDS = [
  'yellow_deck',
  'white_deck',
  'blue_deck',
  'black_deck',
  'red_deck',
  'green_deck',
  'gray_deck',
  'yw_bastion',
  'wu_aegis',
  'ub_abyss',
  'br_bloodflame',
  'rg_wildfire',
  'gw_sunfang',
  'yg_chronomech',
  'gg_primordial',
];

const VALID_MANA_COLORS = new Set<string>([
  'YELLOW',
  'WHITE',
  'BLUE',
  'BLACK',
  'RED',
  'GREEN',
  'GRAY',
]);
const VALID_CARD_COLORS = new Set<string>([
  'YELLOW',
  'WHITE',
  'BLUE',
  'BLACK',
  'RED',
  'GREEN',
  'GRAY',
  'COLORLESS',
  'MULTI',
]);
const VALID_CARD_TYPES = new Set<string>(['CREATURE', 'INSTANT', 'SORCERY', 'FIELD', 'ALTAR']);
const VALID_RARITIES = new Set<string>(['COMMON', 'RARE', 'EPIC', 'LEGENDARY']);
const VALID_ART_THEMES = new Set<string>([
  'fire',
  'frost',
  'arcane',
  'nature',
  'iron',
  'holy',
  'shadow',
  'gold',
  'divine',
  'temporal',
]);
const VALID_TARGET_REQS = new Set<string>([
  'NONE',
  'ANY',
  'ANY_MINION',
  'ENEMY',
  'ENEMY_MINION',
  'FRIENDLY_MINION',
  'FRIENDLY',
]);
const VALID_KEYWORDS = new Set<string>([
  'PREDATOR',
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
  'WALL',
  'HEALING',
  'FINAL_TRIGGER',
  'TITAN',
  'UNTIRING',
  'UNTAPPABLE',
  'ARMOR_PIERCE',
  'INFLICT_BLEED',
  'INFLICT_POISON',
  'COMBO',
]);
const VALID_POSITION_RULES = new Set<string>(['FLANK', 'CENTER', 'ADJACENT_AURA']);
const VALID_FIELD_BIOMES = new Set<string>([
  'STONE',
  'OCEAN',
  'VOLCANO',
  'FOREST',
  'CITADEL',
  'SANCTUARY',
  'NECROPOLIS',
  'CHRONOS',
]);
const VALID_FIELD_AURAS = new Set<string>([
  'FRIENDLY_CREATURES_BUFF',
  'FRIENDLY_HYDRA_TRAMPLE',
  'MANA_BONUS_ON_PICK',
  'END_OF_TURN_ARMOR',
  'END_OF_TURN_DAMAGE',
  'NIGHT_DRAIN_BONUS',
  'POISON_AMPLIFY',
  'BURN_AMPLIFY',
  'HEALING_BONUS',
]);
const VALID_STATUS_KINDS = new Set<string>([
  'bloodMark',
  'weakened',
  'vulnerable',
  'poison',
  'bleeding',
  'laceration',
  'burn',
  'wet',
  'freeze',
  'sleep',
]);

function validateEffectList(effects: readonly CardEffect[], uniqueIds: ReadonlySet<string>, targetRestricted = false): void {
  for (const effect of effects) {
    switch (effect.type) {
      case 'DAMAGE':
        expect(effect.amount).toBeGreaterThan(0);
        if (effect.bonusIfTargetStatus) {
          expect(VALID_STATUS_KINDS.has(effect.bonusIfTargetStatus.status)).toBe(true);
          expect(effect.bonusIfTargetStatus.amount).toBeGreaterThan(0);
        }
        break;
      case 'HEAL_TARGET':
        expect(effect.amount).toBeGreaterThan(0);
        if (effect.dayBonus !== undefined) expect(effect.dayBonus).toBeGreaterThan(0);
        break;
      case 'HEAL_HERO':
      case 'DRAIN_TARGET':
      case 'AOE_ENEMY_MINIONS':
      case 'AOE_ALL_ENEMIES':
      case 'GAIN_TEMP_MANA':
      case 'GAIN_MAX_MANA':
      case 'INCREASE_MAX_HP':
      case 'PAY_HP':
      case 'SELF_DAMAGE':
        expect(effect.amount).toBeGreaterThan(0);
        break;
      case 'STEAL_NON_LEGENDARY_GRAVE_CARDS':
      case 'DRAW_CARDS':
      case 'SUMMON_TOKEN':
        expect(effect.count).toBeGreaterThan(0);
        if (effect.type === 'SUMMON_TOKEN') {
          expect(uniqueIds.has(effect.tokenCardId)).toBe(true);
        }
        break;
      case 'TIMED_KEYWORD':
        expect(VALID_KEYWORDS.has(effect.keyword)).toBe(true);
        break;
      case 'ARMOR_HERO_IF_TARGET_KEYWORD':
        expect(VALID_KEYWORDS.has(effect.keyword)).toBe(true);
        expect(effect.amount).toBeGreaterThan(0);
        break;
      case 'TIMED_CREATURE_ARMOR':
      case 'COMBAT_HEALTH_BUFF':
        expect(effect.amount).toBeGreaterThan(0);
        break;
      case 'REDUCE_ATTACK':
        expect(Number.isInteger(effect.amount)).toBe(true);
        expect(effect.amount).toBeGreaterThan(0);
        expect(['COMBAT', 'TURN', 'NEXT_OWNER_TURN', 'UNTIL_CASTER_START', 'FOUR_TURNS']).toContain(effect.duration);
        if (effect.nightAmount !== undefined) {
          expect(Number.isInteger(effect.nightAmount)).toBe(true);
          expect(effect.nightAmount).toBeGreaterThan(0);
        }
        break;
      case 'BUFF_MINION':
      case 'TEMP_BUFF_MINION':
      case 'BUFF_ALL_FRIENDLY':
        expect(effect.attack).toBeGreaterThanOrEqual(0);
        expect(effect.health).toBeGreaterThanOrEqual(0);
        expect(effect.attack + effect.health + ('grantKeywords' in effect ? (effect.grantKeywords?.length ?? 0) : 0)).toBeGreaterThan(0);
        break;
      case 'GAIN_ARMOR':
        expect(effect.amount).toBeGreaterThan(0);
        expect(['SELF_HERO', 'OPPONENT_HERO', 'TARGET', 'BOTH_HEROES']).toContain(effect.target);
        break;
      case 'APPLY_STATUS':
        expect(VALID_STATUS_KINDS.has(effect.status)).toBe(true);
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
      case 'DESTROY_MINION':
        expect(
          effect.maxRarity !== undefined || effect.maxCost !== undefined || targetRestricted,
          'DESTROY_MINION must enforce a cost, rarity, state, or sacrifice restriction',
        ).toBe(true);
        if (effect.maxRarity !== undefined) {
          expect(VALID_RARITIES.has(effect.maxRarity)).toBe(true);
        }
        if (effect.maxCost !== undefined) {
          expect(effect.maxCost).toBeGreaterThan(0);
        }
        break;
      case 'MANA_CONVERSION':
        expect(
          effect.color === 'ANY' || effect.color === 'PRIMARY' || VALID_MANA_COLORS.has(effect.color),
        ).toBe(true);
        expect(effect.maxSacrifice).toBeGreaterThan(0);
        expect(effect.damagePerMana).toBeGreaterThan(0);
        break;
      case 'SPEND_CLOCK_BUFF':
        expect(effect.seconds).toBeGreaterThan(0);
        expect(effect.attack + effect.health).toBeGreaterThan(0);
        break;
      case 'PHASE_OUT_RETURN':
        expect(effect.turns).toBeGreaterThan(0);
        break;
      case 'GAIN_CLOCK_TIME':
        expect(effect.seconds).toBeGreaterThan(0);
        break;
      case 'TIME_FOR_MANA':
        expect(effect.seconds).toBeGreaterThan(0);
        expect(effect.manaAmount).toBeGreaterThan(0);
        if (effect.color !== undefined) {
          expect(effect.color === 'PRIMARY' || VALID_MANA_COLORS.has(effect.color)).toBe(true);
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
      case 'SWAP_ATK_HP':
        break;
    }
  }
}

describe('Data Integrity & Pure MTG v3 7-Color Engine Architecture', () => {
  it('verifies cards.json contains valid v3 7-color definitions, 0 RELICs, >=7 FIELDs, rarity keyword caps & DESTROY_MINION limits', () => {
    // Arrange
    const rawCards = cardsJson as CardDefinition[];
    const allCards = getAllCards();
    const collectible = getCollectibleCards();

    // Assert
    expect(rawCards).toHaveLength(122);
    const legacyAuthored = [...rawCards, ...glojoCards, ...expansionCards, ...redReworkCards, ...blueCards, ...iceGiant, ...whiteCards, ...glojoStaging, ...glojoBlackWave, ...purpleManorWave,...purplePainWave, ...grayCore, ...grayAdvanced, ...grayTrain,...grayTempo,...grayChaos,...grayClockControl,...grayDragon,...grayTimeline,...grayDragonEyes,...grayBride,...midasCards,...midasQueen,...midasSupport,...greenDec13Cards,...frostWaveCards,...whiteEdenCards,...w7Campaign,...blackManorV2,...redEmberCards,...grayTimeWaveCards,...soulHarvestCards,...coreColorCreatures,...coreColorSpells,...coreColorFollowup,...coreColorTen,...coreColorBatchTwo,...coreColorBatchThree,...coreColorBatchFour,...coreColorBatchFive,...coreColorBatchSix,...coreColorBatchSeven,...coreColorBatchEight, ...coreColorBatchNine, ...coreColorBatchTenNew, ...coreColorBatchEleven, ...coreColorBatchTwelve, ...coreColorBatchThirteen, ...coreColorBatchFourteen, ...coreColorBatchFifteen, ...coreColorBatchSixteen, ...coreColorBatchSeventeen, ...coreColorBatchEighteen, ...coreColorBatchNineteen, ...coreColorBatchTwenty, ...coreColorBatchTwentyOne,...coreColorBatchTwentyTwo,...whiteCoreV2];
    const overrides = [...gbrV2Green,...gbrV2Blue,...gbrV2Red,...grayV2Cards];
    expect(legacyAuthored).toHaveLength(1430); // Physical removals through the Tofu campaign
    expect(overrides).toHaveLength(424); // GBR 320 + Gray V2 104 definitions.
    expect(new Set(overrides.map(c=>c.id)).size).toBe(overrides.length);
    const authored = [...new Map([...legacyAuthored,...overrides,...millionYearCampaign,...midasCampaign,...tofuCampaign].map(c=>[c.id,c])).values()];
    expect(millionYearCampaign).toHaveLength(62);
    expect(millionYearCampaign.filter(c=>c.collectible)).toHaveLength(48);
    expect(authored).toHaveLength(1802); // Tofu adds 68 IDs and removes 15.
    expect(midasCampaign).toHaveLength(61);
    expect(midasCampaign.filter(c=>c.collectible)).toHaveLength(48);
    const retired = new Set([...blueRetired,...whiteRetired,...glojoBlackRetired,...grayRetired,...greenDec13Retired,...sheetDec20Retired,...blackManorV2Retired,...gbrV2Retired,...w7CampaignRetired,...whiteCoreV2Retired,...grayV2Retired,...patch010003Retired]);
    // Explicitly reinstated Blue cards remain active despite older historical retirement lists.
    for(const id of ['ex-blue-006','aqua_shifter','dec13-time-016','dec12-gray-032','dec12-gray-012','dec12-gray-031','dec12-gray-036'])retired.delete(id);
    expect(retired.size).toBe(614+19);
    expect(allCards).toHaveLength(authored.length);
    const expectedActive=authored.filter(c=>c.collectible && !('retired' in c && c.retired) && !retired.has(c.id));
    expect(expectedActive).toHaveLength(934);
    expect(collectible.map(c=>c.id).sort()).toEqual(expectedActive.map(c=>c.id).sort());
    expect(allCards.filter(c=>c.retired).map(c=>c.id).sort()).toEqual(authored.filter(c=>('retired' in c&&c.retired)||retired.has(c.id)).map(c=>c.id).sort());

    const uniqueIds = new Set(allCards.map((c) => c.id));
    expect(uniqueIds.size).toBe(authored.length);

    const nonCollectibleIds = allCards.filter((c) => !c.collectible).map((c) => c.id);
    expect(nonCollectibleIds.sort()).toEqual(authored.filter(c=>!c.collectible).map(c=>c.id).sort());
    expect(nonCollectibleIds).toEqual(expect.arrayContaining(EXPECTED_NON_COLLECTIBLE_IDS));

    const relics = allCards.filter((c) => (c.type as string) === 'RELIC');
    expect(relics).toHaveLength(0);

    const fields = allCards.filter((c) => c.type === 'FIELD');
    expect(fields.length).toBeGreaterThanOrEqual(7);

    const epics = allCards.filter((c) => c.rarity === 'EPIC');
    expect(epics.length).toBeGreaterThanOrEqual(4);

    const legendaries = allCards.filter((c) => c.rarity === 'LEGENDARY');
    expect(legendaries.length).toBeGreaterThanOrEqual(7);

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

      // Keyword rarity gates
      if (card.keywords.includes('DEATHTOUCH')) {
        expect(card.rarity, `${card.id} DEATHTOUCH must be LEGENDARY only`).toBe('LEGENDARY');
      }
      if (card.keywords.includes('LIFELINK') && card.id !== 'dec12-black-007') {
        expect(['EPIC', 'LEGENDARY'], `${card.id} LIFELINK must be EPIC or LEGENDARY`).toContain(
          card.rarity,
        );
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
      if (card.creatureTargetFilter) {
        const {maxCurrentHp, minAttack, requiredStatus, minStatusStacks, blockedAttacker, damaged, noArmor, tapped, tappedOrAttacking, declaredAttacker, declaredBlocker, center, flank, atMostHalfHp, adjacentFriendly, hasActivatedAbility, nonToken, requiredKeyword, requiredAnyStatuses, maxPrintedCost, exactPrintedCost, allowHero, requiredManaColor, notLegendary, requiredCardId, requiredNameIncludes, requiredTribe, requiredRarity, allowedRarities, atMostOpposingHighestAttack,lowestAttackOnSide,damagedEnemyHeroLastTurn, ...extra} =
          card.creatureTargetFilter;
        expect(allowHero ? ['ANY','ENEMY','FRIENDLY'] : ['ANY_MINION', 'ENEMY_MINION', 'FRIENDLY_MINION']).toContain(card.targetRequirement);
        if (allowHero !== undefined) expect(allowHero).toBe(true);
        if (tappedOrAttacking !== undefined) expect(tappedOrAttacking).toBe(true);
        if (requiredManaColor) expect(Object.keys(card.manaCost.colored)).toContain(requiredManaColor);
        if (requiredCardId) expect(uniqueIds.has(requiredCardId)).toBe(true);
        if (requiredNameIncludes) expect(requiredNameIncludes.trim()).not.toBe('');
        if (requiredTribe) expect(['ANIMAL','DINOSAUR']).toContain(requiredTribe);
        if (requiredRarity) expect(VALID_RARITIES.has(requiredRarity)).toBe(true);
        if(allowedRarities){expect(allowedRarities.length).toBeGreaterThan(0);for(const r of allowedRarities)expect(VALID_RARITIES.has(r)).toBe(true);}
        for(const flag of [atMostOpposingHighestAttack,lowestAttackOnSide,damagedEnemyHeroLastTurn])if(flag!==undefined)expect(flag).toBe(true);
        expect(Object.keys(extra)).toHaveLength(0);
        expect(Object.keys(card.creatureTargetFilter).length).toBeGreaterThan(0);
        if (maxCurrentHp !== undefined) {
          expect(Number.isInteger(maxCurrentHp)).toBe(true);
          expect(maxCurrentHp).toBeGreaterThanOrEqual(1);
        }
        if (minAttack !== undefined) {
          expect(Number.isInteger(minAttack)).toBe(true);
          expect(minAttack).toBeGreaterThanOrEqual(1);
        }
        if (requiredStatus !== undefined) expect(VALID_STATUS_KINDS.has(requiredStatus)).toBe(true);
        if (exactPrintedCost !== undefined) expect(Number.isInteger(exactPrintedCost) && exactPrintedCost >= 0).toBe(true);
        if (minStatusStacks) {
          expect(VALID_STATUS_KINDS.has(minStatusStacks.status)).toBe(true);
          expect(Number.isInteger(minStatusStacks.amount)).toBe(true);
          expect(minStatusStacks.amount).toBeGreaterThan(0);
        }
        for (const flag of [blockedAttacker, damaged, noArmor, tapped, declaredAttacker, declaredBlocker, center, flank, atMostHalfHp, adjacentFriendly, hasActivatedAbility, nonToken, notLegendary]) {
          if (flag !== undefined) expect(flag).toBe(true);
        }
      }
      expect(VALID_ART_THEMES.has(card.art.theme)).toBe(true);
      expect(card.art.emblem.trim().length).toBeGreaterThan(0);
      expect(card.art.accentColor.trim().length).toBeGreaterThan(0);
      expect(card.art.bgGradient.trim().length).toBeGreaterThan(0);

      for (const kw of card.keywords) {
        expect(VALID_KEYWORDS.has(kw)).toBe(true);
      }

      if(card.graveyardOnly) {
        expect(card.collectible).toBe(false);
        expect(card.attack).toBeUndefined();
        expect(card.health).toBeUndefined();
        expect(card.cost).toBe(0);
      } else if (card.type === 'CREATURE') {
        expect(typeof card.attack).toBe('number');
        expect(typeof card.health).toBe('number');
        expect(card.attack!).toBeGreaterThanOrEqual(0);
        expect(card.health!,card.id).toBeGreaterThanOrEqual(card.id==='midas-campaign-aux-31'&&!card.collectible?0:1);
      } else {
        expect(card.attack).toBeUndefined();
        expect(card.health).toBeUndefined();
        expect(
          (['midas-campaign-004','midas-campaign-011','midas-campaign-016','dec13-midas-037'].includes(card.id)&&card.type==='ALTAR')||(['midas-campaign-aux-70','midas-campaign-aux-72'].includes(card.id)&&!card.collectible&&card.type==='SORCERY')||([10,26,27,31,57,60,85].includes(card.tofuCampaignRow??0)&&card.type==='ALTAR')||([35,36,37,38,64,65,66,67,68].includes(card.tofuCampaignRow??0)&&card.food&&card.type==='SORCERY')||(card.id==='gray-v2-155'&&card.type==='ALTAR'&&card.startOfGameContract&&card.cost===0)||(card.id==='ccr-blue-141'&&card.type==='ALTAR'&&!card.collectible&&card.cost===0)||(card.id==='gray-v2-thanks'&&!card.collectible&&card.cost===40&&card.effects.length===0)||card.effects.length > 0 || Boolean(card.w7CastModes?.some(mode=>mode.effects.length>0)) || Boolean(card.multiCreatureTargets || card.boardSlotPair || card.cleanseModes) ||
            Boolean(card.fieldAura) ||
            Boolean(card.activatedAbility) ||
            Boolean(card.resourceUpgrade) || Boolean(card.harvestGreenDeaths) || (['manor-v2-009','million-year-004'].includes(card.id)&&card.startOfGameContract===true&&card.cardSet==='CAMPAIGN'),
        ).toBe(true);
      }

      if (card.type === 'FIELD') {
        expect(card.fieldBiome).toBeDefined();
        expect(VALID_FIELD_BIOMES.has(card.fieldBiome!)).toBe(true);
      }

      if (card.positionRule) {
        expect(VALID_POSITION_RULES.has(card.positionRule.kind)).toBe(true);
        expect(card.positionRule.description.trim().length).toBeGreaterThan(0);
      }

      if (card.fieldAura) {
        expect(VALID_FIELD_AURAS.has(card.fieldAura.kind)).toBe(true);
        expect(card.fieldAura.amount).toBeGreaterThan(0);
        expect(card.fieldAura.description.trim().length).toBeGreaterThan(0);
      }

      if (card.activatedAbility) {
        expect(card.activatedAbility.id.trim().length).toBeGreaterThan(0);
        expect(card.activatedAbility.name.trim().length).toBeGreaterThan(0);
        expect(VALID_TARGET_REQS.has(card.activatedAbility.targetRequirement)).toBe(true);
        const { paymentOptions, effects } = card.activatedAbility;
        if (paymentOptions) {
          expect(card.activatedAbility.targetRequirement).toBe('NONE');
          expect(effects).toHaveLength(0);
          expect(paymentOptions.length).toBeGreaterThan(1);
          expect(new Set(paymentOptions.map(option=>option.mode)).size).toBe(paymentOptions.length);
          for (const option of paymentOptions) {
            expect(option.amount).toBeGreaterThan(0);
            expect(option.effects.length).toBeGreaterThan(0);
            validateEffectList(option.effects,uniqueIds);
          }
        } else {
          expect(effects.length).toBeGreaterThan(0);
          validateEffectList(effects,uniqueIds);
        }
      }

      if (card.finalTrigger) {
        expect(card.finalTrigger.length).toBeGreaterThan(0);
        validateEffectList(card.finalTrigger, uniqueIds);
      }

      // Target requirement consistency with effects
      const targetedEffectTypes = new Set([
        'GRANT_FRONT_DAMAGE_FINAL', 'MIDAS_REACH_VOLLEY',
        'WHITE_TREAT_BURN', 'WHITE_GRANT_KEYWORD', 'WHITE_BOTTOM_CREATURE_HEAL', 'WHITE_OATH_WARD', 'WHITE_RESTORE_CREATURE',
        'DAMAGE',
        'MARK_GRAVE_RESOURCE_DENIAL',
        'TRIGGER_WET_FREEZE_TARGET', 'UNTAP_MINION', 'REDUCE_TARGET_HEALTH',
        'SCHEDULE_ECHO_CREATURE',
        'HOLD_CREATURE_TIME',
        'COMBAT_ARMOR_WITH_ZERO_ATTACK',
        'REDUCE_ATTACK',
        'COMBAT_HEALTH_BUFF',
        'TIMED_CREATURE_ARMOR',
        'ARMOR_HERO_IF_TARGET_KEYWORD',
        'BUFF_CENTER_HP',
        'HERO_ARMOR_OR_WALL_HP',
        'FORBID_COMBAT',
        'DAMAGE_IF_TARGET_SURVIVES',
        'REMOVE_CREATURE_STATUS',
        'REMOVE_CREATURE_ARMOR',
        'APPLY_STATUS_BY_TARGET_STATE',
        'TIMED_KEYWORD',
        'HEAL_TARGET',
        'DRAIN_TARGET',
        'BUFF_MINION',
        'GRAVE_OFFERING',
        'GRANT_PERMANENT_BLEED_BUFF',
        'TEMP_BUFF_MINION',
        'TAP_MINION',
        'BOUNCE_MINION',
        'MOVE_CREATURE_ADJACENT',
        'PUT_CREATURE_UNDER_DECK',
        'DESTROY_MINION',
        'APPLY_STATUS',
        'GRANT_POISON',
        'X_DAMAGE',
        'SACRIFICE_FRIENDLY_FOR',
        'SWAP_ATK_HP',
        'WET_OR_DAMAGE',
        'MANA_CONVERSION',
        'SPEND_CLOCK_BUFF',
        'PHASE_OUT_RETURN',
        'PHASE_TARGET_UNTIL_OWNER_TURN',
        'MARK_DARK_CHAINS',
        'W7_TEARS','W7_LAST_MOMENT','W7_PREVENT_DAMAGE','W7_SHIELD_OF_PROMISE','W7_OATH','W7_SIN','W7_JUDGMENT',
      ]);
      const hasTargetedEffect = card.effects.some(e=>e.type==='TOFU_CAMPAIGN'&&[16,25,33,34,51,53,61,81,87,88].includes(e.row)) || card.effects.some(e=>e.type==='MIDAS_CAMPAIGN'&&[27,25,41,42,43,44,47].includes(e.card)) || card.effects.some(e=>e.type==='MYR'&&[10,11,23,39,40,110].includes(e.num)) || card.effects.some(e=>e.type==='MILLION_YEAR'&&['PACHYCEPHALOSAURUS_ETB','ALLOSAURUS_CLASH','DEVOUR_MARK'].includes(e.mode)) || card.effects.some(e=>e.type==='GRAY_V2'&&['CLOCK_COMPARE','VOID_TICKET','ALARM','CAT_SCENT','FUTURE_EXILE','DICE_ARMOR'].includes(e.action)) || card.effects.some(e=>(e.type==='WHITE_CORE_SUPPORT'&&e.mode==='CHAPTER_HEAL')||(e.type==='WHITE_CORE_PACT'&&e.kind==='BUFF_ENEMY')||(e.type==='WHITE_CORE_RETRIBUTION'&&e.mode!=='ATTACKERS')||e.type==='WHITE_CORE_ATTACK_SENTENCE') || card.effects.some(e=>e.type==='BLACK_MANOR_V2'&&['SOUL_MANA','GUARD_RITUAL','SKELETON_SWORD','MANOR_VAL_ARMOR','MANOR_EVA_DRESS','MANOR_EVEN_REMOVAL','MANOR_GUEST_WAIT','MANOR_NO_GUESTS','MANOR_CLOSE_GATES','MANOR_ORDER'].includes(e.mode)) || Boolean(card.w7CastModes?.some(m=>m.effects.some(e=>targetedEffectTypes.has(e.type)))) || (['w7-white-034','w7-white-037','w7-white-039'].includes(card.id)&&card.effects.some(e=>e.type==='W7_RING')) || card.effects.some(e=>e.type==='GREEN_V2'&&e.mode==='REMOVE_FLYING') || card.effects.some(e=>e.type==='BATCH_TWENTY_TWO'&&e.mode==='APE_BLOW') || card.effects.some(e=>e.type==='RED_EMBER'&&['KNIGHT','SALAMANDER','FORGE_ENTER','INQUISITOR','RUPTURE','LAST_BREATH','PACT','GBR_66_BASE','GBR_81_BASE','GBR_103_BASE','GBR_104_DESTROY_FIELD'].includes(e.action)) || card.effects.some(e=>e.type==='WHITE_EDEN'&&['RETURN_TOFU','SWAP_TOFU','BURNT_DEBUFF'].includes(e.action)) || card.effects.some(e=>e.type==='FROST_WAVE'&&['DUAL_EDGE','KNIFE'].includes(e.action)) || card.id==='dec13-midas-003' || card.effects.some(e=>e.type==='MIDAS'&&e.action==='HORSE') ||
        card.effects.some(e=>e.type==='RECYCLE_MANOR_MAID' && !e.allowHand) ||
        card.effects.some(e=>e.type==='GRAY_CORE' && ['PHASE','REMOVE_FIRST_STRIKE','EXILE_TARGET','TIMED_HEALTH'].includes(e.action)) ||
        Boolean(card.multiCreatureTargets || card.cleanseModes) || card.effects.some(e=>e.type==='PURPLE_SIDE'&&['FIRE_SKELETONS','PAIN_SPELL','BLOODY_GRIN'].includes(e.action)) || card.effects.some((e) => targetedEffectTypes.has(e.type)) ||
        card.effects.some((e) => e.type === 'GAIN_ARMOR' && e.target === 'TARGET');
      if (card.targetRequirement !== 'NONE') {
        expect(hasTargetedEffect || card.effects.some(e => e.type === 'SCHOOL_BLADE' || e.type === 'HAUNTED_PASSAGE' || (e.type==='BATCH_SEVENTEEN'&&e.mode==='BREED') || e.type === 'SHUFFLE_CREATURE_ECHOES' || (e.type === 'RANDOM_BLOOD_VIAL' && !e.alwaysSelf)), card.id).toBe(true);
      }

      const restricted = (filter?: CardDefinition['creatureTargetFilter']) =>
        !!filter && (filter.maxCurrentHp !== undefined || !!filter.requiredStatus);
      validateEffectList(card.effects, uniqueIds, restricted(card.creatureTargetFilter));
      const multi=card.multiCreatureTargets;
      if(multi) {
        validateEffectList(multi.effects, uniqueIds, restricted(card.creatureTargetFilter) ||
          (card.targetRequirement === 'FRIENDLY_MINION' && multi.afterResolution?.type === 'GAIN_SCRAP_PER_DESTROYED'));
        if(multi.opposingPair?.enemyEffects) validateEffectList(multi.opposingPair.enemyEffects, uniqueIds,
          restricted(multi.opposingPair.enemyFilter) || !!multi.opposingPair.sacrificeFriendly);
      }
    }
  });

  it('ships all canonical mono and pair combos and all announced variants', () => {
    // Arrange
    const rawDecks = decksJson as DeckPreset[];
    const allDecks = getAllDecks();
    const allColors = getAllColors();
    const cardById = new Map(getAllCards().map((c) => [c.id, c]));

    // Assert
    expect(rawDecks).toHaveLength(76);
    expect(allDecks).toHaveLength(rawDecks.length);
    expect(allColors).toHaveLength(7);
    expect(GUILD_PAIRS).toHaveLength(8);
    expect(Object.keys(RESOURCE_META).sort()).toEqual([...VALID_MANA_COLORS].sort());
    expect(new Set(allDecks.map((d) => d.id)).size).toBe(rawDecks.length);
    expect(allDecks.map((d) => d.id)).toEqual(expect.arrayContaining(EXPECTED_DECK_IDS));
    expect(allDecks.filter((deck) => deck.colors.length === 1)).toHaveLength(35);
    const colors = [...VALID_MANA_COLORS];
    const expectedPairs = colors.flatMap((first, index) =>
      colors.slice(index + 1).map((second) => [first, second].sort().join('+')));
    const pairDecks = allDecks.filter((deck) => deck.colors.length === 2);
    expect(pairDecks).toHaveLength(41);
    expect(pairDecks.filter((deck) => !deck.id.startsWith('variant_'))
      .map((deck) => [...deck.colors].sort().join('+')).sort()).toEqual(expectedPairs.sort());
    expect(allDecks.filter((deck) => deck.id.startsWith('variant_'))).toHaveLength(48);
    expect(new Set(allDecks.flatMap(deck => deck.cardIds)).size).toBeGreaterThanOrEqual(340);
    expect(pairDecks.every((deck) => deck.color === 'MULTI')).toBe(true);
    expect(getDeckPreset('gray_chrono_deck')).toEqual(getDeckPreset('yg_chronomech'));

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
      expect(isMidasDeckSizeLegal(deck.cardIds),deck.id).toBe(true);
      expect(new Set(deck.cardIds).size, deck.id+' distinct card IDs').toBeGreaterThanOrEqual(20);

      const allowedColors = new Set<ManaColor>(deck.colors);
      expect(deck.cardIds.some((id) => id.startsWith('glo-') || id.startsWith('ex-') || id.startsWith('dec12-gray-') || id.startsWith('manor-v2-') || id.startsWith('black-v2-') || id.startsWith('gbr-v2-') || id.startsWith('core-white-v2-') || id.startsWith('gray-v2-') || id.startsWith('midas-campaign-') || id.startsWith('tofu-campaign-')), deck.id).toBe(true);
      for (const color of deck.colors) {
        const copies = deck.cardIds.filter((id) => cardById.get(id)?.color === color).length;
        expect(copies, `${deck.id}: meaningful ${color} presence`).toBeGreaterThanOrEqual(8);
      }
      const copyCounts = new Map<string, number>();
      for (const cardId of deck.cardIds) {
        const card = cardById.get(cardId);
        expect(card).toBeDefined();
        expect(card!.collectible).toBe(true);
        expect(card!.retired, deck.id + ': ' + cardId).not.toBe(true);
        expect(card!.colors.every((col) => allowedColors.has(col))).toBe(true);
        for (const [color, pips] of Object.entries(card!.manaCost.colored)) {
          if (pips > 0) expect(allowedColors.has(color as ManaColor), `${deck.id}: ${cardId}`).toBe(true);
        }

        const nextCount = (copyCounts.get(cardId) ?? 0) + 1;
        copyCounts.set(cardId, nextCount);
        const maxCopies = maxCopiesPerCard(card!.rarity);
        expect(nextCount).toBeLessThanOrEqual(maxCopies);
      }
    }
  });

  it('enforces pure TypeScript architecture in src/engine/ and src/data/colors.ts with zero UI/DOM/Date.now/Math.random/setInterval', () => {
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
      /\bDate\.now\b/,
      /\bMath\.random\b/,
      /\bsetInterval\b/,
    ];

    // Act & Assert
    for (const [filePath, source] of entries) {
      expect(filePath).not.toContain('__tests__');
      expect(source, `Forbidden UI/state/VFX import in ${filePath}`).not.toMatch(
        forbiddenImportPattern,
      );
      for (const pattern of forbiddenGlobals) {
        expect(source, `Forbidden DOM/Canvas/storage/non-deterministic global ${pattern} in ${filePath}`).not.toMatch(
          pattern,
        );
      }
    }
  });

  it('registers glo-ctl-gry-08 as a real INSTANT card in the unmocked registry', () => {
    const def = getCardDef('glo-ctl-gry-08');
    expect(def.type).toBe('INSTANT');
    expect(def.targetRequirement).toBe('FRIENDLY_MINION');
    expect(def.effects).toContainEqual({ type: 'PHASE_TARGET_UNTIL_OWNER_TURN' });
  });

  it.each([
    ['Common', 'glo-yel-001', 4],
    ['Rare', 'glo-ctl-yel-01', 3],
    ['Epic', 'glo-yel-011', 2],
    ['Legendary', 'dec12-black-033', 1],
  ] as const)('enforces the %s copy cap in client validateCustomDeck', (_rarity, cardId, limit) => {
    const others = getDeckPreset('white_deck').cardIds.filter((id) => id !== cardId);
    const withCopies = (count: number) => [
      ...Array<string>(count).fill(cardId),
      ...others.slice(0, 40 - count),
    ];
    expect(validateCustomDeck(withCopies(limit), getCardDef).valid).toBe(true);
    expect(validateCustomDeck(withCopies(limit + 1), getCardDef).errors)
      .toContainEqual(expect.stringContaining(`สูงสุด ${limit} ใบ`));
  });
});
