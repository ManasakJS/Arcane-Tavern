import grayV2Retired from '../data/gray-v2-retired.json';
import grayV2Cards from '../data/gray-v2-cards.json';
import millionYearCampaign from '../data/million-year-campaign-cards.json';
import whiteCoreV2Retired from '../data/white-core-v2-retired.json';
import whiteCoreV2 from '../data/white-core-v2-cards.json';
import gbrV2Retired from '../data/gbr-v2-retired.json';
import gbrV2Green from '../data/gbr-v2-green-cards.json';
import gbrV2Blue from '../data/gbr-v2-blue-cards.json';
import gbrV2Red from '../data/gbr-v2-red-cards.json';
import blackManorV2 from '../data/black-manor-v2-cards.json';
import w7Campaign from '../data/w7-campaign-cards.json';
import w7CampaignRetired from '../data/w7-campaign-retired.json';
import coreColorBatchTwentyTwo from '../data/core-color-batch-twenty-two-cards.json';
import coreColorBatchTwentyOne from '../data/core-color-batch-twenty-one-cards.json';
import coreColorBatchTwenty from '../data/core-color-batch-twenty-cards.json';
import coreColorBatchNineteen from '../data/core-color-batch-nineteen-cards.json';
import coreColorBatchEighteen from '../data/core-color-batch-eighteen-cards.json';
import coreColorBatchSeventeen from '../data/core-color-batch-seventeen-cards.json';
import coreColorBatchSixteen from '../data/core-color-batch-sixteen-cards.json';
import coreColorBatchFifteen from '../data/core-color-batch-fifteen-cards.json';
import coreColorBatchFourteen from '../data/core-color-batch-fourteen-cards.json';
import coreColorBatchThirteen from '../data/core-color-batch-thirteen-cards.json';
import coreColorBatchTwelve from '../data/core-color-batch-twelve-cards.json';
import coreColorBatchEleven from '../data/core-color-batch-eleven-cards.json';
import coreColorBatchTenNew from '../data/core-color-batch-ten-cards.json';
import coreColorBatchNine from '../data/core-color-batch-nine-cards.json';
import coreColorBatchEight from '../data/core-color-batch-eight-cards.json';
import coreColorBatchSeven from '../data/core-color-batch-seven-cards.json';
import coreColorBatchSix from '../data/core-color-batch-six-cards.json';
import coreColorBatchFive from '../data/core-color-batch-five-cards.json';
import coreColorBatchFour from '../data/core-color-batch-four-cards.json';
import coreColorBatchThree from '../data/core-color-batch-three-cards.json';
import coreColorBatchTwo from '../data/core-color-batch-two-cards.json';
import coreColorTen from '../data/core-color-ten-cards.json';
import coreColorFollowup from '../data/core-color-followup-cards.json';
import coreColorSpells from '../data/core-color-spell-wave-cards.json';
import coreColorCreatures from '../data/core-color-creature-wave-cards.json';
import soulHarvestCards from '../data/core-color-soul-harvest-cards.json';
import grayTimeWaveCards from "../data/dec13-time-cards.json";
import redEmberCards from "../data/dec13-ember-cards.json";
import whiteEdenCards from "../data/dec13-eden-cards.json";
import frostWaveCards from "../data/dec13-frost-cards.json";
import greenDec13Retired from '../data/dec13-green-retired.json';
import blackManorV2Retired from '../data/black-manor-v2-retired.json';
import sheetDec20Retired from '../data/dec20-sheet-retired.json';
import greenDec13Cards from "../data/dec13-green-cards.json";
import midasCards from '../data/dec13-midas-cards.json';
import midasQueenCards from '../data/dec13-midas-queen-cards.json';
import midasSupportCards from '../data/dec13-midas-support-cards.json';
import { pveObjectiveCardDefs } from './pveObjectiveCatalog';
import grayBrideCards from '../data/dec12-gray-bride-cards.json';
import grayCoreCards from '../data/dec12-gray-core-cards.json';
import grayAdvancedCards from '../data/dec12-gray-advanced-cards.json';
import grayTrainCards from '../data/dec12-gray-train-cards.json';
import grayTempoCards from '../data/dec12-gray-tempo-cards.json';
import grayChaosCards from '../data/dec12-gray-chaos-cards.json';
import grayClockControlCards from '../data/dec12-gray-clock-control-cards.json';
import grayDragonCards from '../data/dec12-gray-dragon-cards.json';
import grayTimelineCards from '../data/dec12-gray-timeline-cards.json';
import grayDragonEyesCards from '../data/dec12-gray-dragon-eyes-cards.json';
import grayRetired from '../data/dec12-gray-retired.json';
import glojoBlackRetired from '../data/dec12-glojo-black-retired.json';
import glojoBlackWave from '../data/dec12-glojo-black-wave-cards.json';
import purpleManorWave from '../data/dec13-purple-manor-cards.json';
import purplePainWave from '../data/dec13-purple-pain-cards.json';
import confirmedDraft from '../data/dec12-glojo-staging-cards.json';
import dec11IceGiant from '../data/dec11-ice-giant-cards.json';
import blueReworkRetired from '../data/blue-rework-retired.json';
import blueReworkCards from '../data/blue-rework-cards.json';
import expansionCards from '../data/expansion-cards.json';
import redReworkCards from '../data/red-rework-cards.json';
import glojoCards from '../data/glojo-cards.json';
import whiteDraft from '../data/white-rework-cards.json';
import whiteRetired from "../data/white-rework-retired.json";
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
  const cost = raw.manaCost ?? { colored: {}, generic: Math.max(0, raw.cost ?? 0) };
  if (isManaColor(raw.color) && colors.length === 1) {
    const color = colors[0];
    const fixedCost = cost.generic + Object.values(cost.colored).reduce((sum, pips) => sum + pips, 0);
    return {
      colored: fixedCost > 0 ? { [color]: fixedCost } : {},
      generic: 0,
      ...(cost.hasX !== undefined ? { hasX: cost.hasX } : {}),
      ...(cost.hasX ? { xColor: color, minX: cost.minX ?? (cost.xColor ? 1 : 0), ...(cost.maxX!==undefined&&{maxX:cost.maxX}) } : {}),
    };
  }
  return { ...cost, colored: { ...cost.colored } };
}

function cloneEffect(effect: CardEffect): CardEffect {
  if (effect.type === 'DRAW_MATCHING_DECK') return {...effect,cardTypes:[...effect.cardTypes],...(effect.discount && {discount:{...effect.discount}})};
  if (effect.type === 'DRAW_CARDS' && effect.minMaxMana) return {...effect,minMaxMana:{...effect.minMaxMana}};
  if (effect.type === 'GAIN_RANDOM_SOURCE_KEYWORD') return {...effect,keywords:[...effect.keywords]};
  if (effect.type === 'SCHEDULE_TURN_EFFECTS') return {...effect,effects:effect.effects.map(cloneEffect)};
  if (effect.type === 'RANDOM_GENERATED_CARD') return {...effect,cardIds:[...effect.cardIds]};
  if (effect.type === 'RANDOM_GRAVE_RESOURCE') return {...effect,colors:[...effect.colors]};
  if (effect.type === 'DRAW_ONE_PER_CARD_TYPE') return {...effect,cardTypes:[...effect.cardTypes]};
  if (effect.type === 'DAMAGE'  && effect.adjacentIfStatus) return {...effect,adjacentIfStatus:{...effect.adjacentIfStatus}};
  if (effect.type === 'AFFECT_FILTERED_CREATURES') return { ...effect, filter: { ...effect.filter, ...(effect.filter.anyStatus ? { anyStatus:[...effect.filter.anyStatus] } : {}) }, action: { ...effect.action } };
  if (effect.type === 'DAMAGE' && effect.bonusIfTargetStatus) {
    return { ...effect, bonusIfTargetStatus: { ...effect.bonusIfTargetStatus } };
  }
  if ((effect.type === 'TEMP_BUFF_MINION' || effect.type === 'BUFF_ALL_FRIENDLY') && effect.grantKeywords) {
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
    ...(ability.targetFilter && {targetFilter:{...ability.targetFilter}}),
    ...(ability.paymentOptions && {paymentOptions:ability.paymentOptions.map(option=>({...option,effects:option.effects.map(cloneEffect)}))}),
    ...(ability.nightCost && {nightCost:{...ability.nightCost,colored:{...ability.nightCost.colored}}}),
    ...(ability.graveResourceCost && {graveResourceCost:{...ability.graveResourceCost}}),
    cost: {
      colored: { ...ability.cost.colored },
      generic: ability.cost.generic,
      ...(ability.cost.hasX !== undefined ? { hasX: ability.cost.hasX } : {}),
      ...(ability.cost.xColor!==undefined&&{xColor:ability.cost.xColor}),
      ...(ability.cost.minX!==undefined&&{minX:ability.cost.minX}),
      ...(ability.cost.maxX!==undefined&&{maxX:ability.cost.maxX}),
    },
    effects: ability.effects.map(cloneEffect),
  };
}

function cloneCreatureFilter(filter: CardDefinition['creatureTargetFilter']) {
  return filter && {
    ...filter,
    ...(filter.minStatusStacks && {minStatusStacks:{...filter.minStatusStacks}}),
    ...(filter.requiredAnyStatuses ? { requiredAnyStatuses: [...filter.requiredAnyStatuses] } : {}),
  };
}

function cloneCardDef(raw: RawCardDefinition): CardDefinition {
  const colors = deriveColors(raw);
  const manaCost = deriveManaCost(raw, colors);

  return {
    ...raw,
    ...(raw.maxManaX && {maxManaX:{...raw.maxManaX}}),
    ...(raw.requiresAvailableMana && {requiresAvailableMana:{...raw.requiresAvailableMana}}),
    colors,
    manaCost,
    keywords: [...raw.keywords],
    effects: raw.effects.map(cloneEffect),
    ...(raw.infectionEffects && {infectionEffects:raw.infectionEffects.map(cloneEffect)}),
    ...(raw.soulHarvestEffects && {soulHarvestEffects:raw.soulHarvestEffects.map(cloneEffect)}),
    ...(raw.w7CastModes&&{w7CastModes:raw.w7CastModes.map(mode=>({...mode,effects:mode.effects.map(cloneEffect)}))}),
    ...(raw.w7MiracleEffects && {w7MiracleEffects:raw.w7MiracleEffects.map(cloneEffect)}),
    ...(raw.graveResourceCost && { graveResourceCost: { ...raw.graveResourceCost } }),
    ...(raw.cleanseModes && { cleanseModes: raw.cleanseModes.map(mode => ({ ...mode })) }),
    ...(raw.creatureDeathReaction && { creatureDeathReaction: {
      ...raw.creatureDeathReaction,
      action: { ...raw.creatureDeathReaction.action },
    } }),
    ...(raw.namedFriendlyAura && { namedFriendlyAura: { ...raw.namedFriendlyAura } }),
    ...(raw.ownerTurnStartEffects && { ownerTurnStartEffects: raw.ownerTurnStartEffects.map(cloneEffect) }),
    ...(raw.ownerTurnEndEffects && { ownerTurnEndEffects: raw.ownerTurnEndEffects.map(cloneEffect) }),
    art: { ...raw.art },
    ...(raw.boardSlotPair ? { boardSlotPair: {
      ...raw.boardSlotPair,
      effects: raw.boardSlotPair.effects.map(cloneEffect) as typeof raw.boardSlotPair.effects,
    } } : {}),
    ...(raw.multiCreatureTargets ? {
      multiCreatureTargets: {
        ...raw.multiCreatureTargets,
        ...(raw.multiCreatureTargets.orderedRoles ? {
          orderedRoles: {
            primary: {
              ...raw.multiCreatureTargets.orderedRoles.primary,
              filter: cloneCreatureFilter(raw.multiCreatureTargets.orderedRoles.primary.filter),
              effects: raw.multiCreatureTargets.orderedRoles.primary.effects.map(cloneEffect) as typeof raw.multiCreatureTargets.effects,
            },
            optional: {
              ...raw.multiCreatureTargets.orderedRoles.optional,
              filter: cloneCreatureFilter(raw.multiCreatureTargets.orderedRoles.optional.filter),
              effects: raw.multiCreatureTargets.orderedRoles.optional.effects.map(cloneEffect) as typeof raw.multiCreatureTargets.effects,
            },
          },
        } : {}),
        ...(raw.multiCreatureTargets.opposingPair ? {
          opposingPair: {
            ...raw.multiCreatureTargets.opposingPair,
            friendlyFilter: cloneCreatureFilter(raw.multiCreatureTargets.opposingPair.friendlyFilter),
            enemyFilter: cloneCreatureFilter(raw.multiCreatureTargets.opposingPair.enemyFilter),
            friendlyEffects: raw.multiCreatureTargets.opposingPair.friendlyEffects?.map(cloneEffect) as typeof raw.multiCreatureTargets.effects | undefined,
            enemyEffects: raw.multiCreatureTargets.opposingPair.enemyEffects?.map(cloneEffect) as typeof raw.multiCreatureTargets.effects | undefined,
          },
        } : {}),
        // cloneEffect preserves the discriminant and scope of each entry.
        ...(raw.multiCreatureTargets.afterResolution ? { afterResolution: {...raw.multiCreatureTargets.afterResolution} } : {}),
      ...(raw.multiCreatureTargets.afterEffects ? { afterEffects: raw.multiCreatureTargets.afterEffects.map(cloneEffect) } : {}),
      effects: raw.multiCreatureTargets.effects.map(cloneEffect) as typeof raw.multiCreatureTargets.effects,
        ...(raw.multiCreatureTargets.singleEffects ? {
          singleEffects: raw.multiCreatureTargets.singleEffects.map(cloneEffect) as typeof raw.multiCreatureTargets.effects,
        } : {}),
      },
    } : {}),
    ...(raw.creatureTargetFilter ? { creatureTargetFilter: cloneCreatureFilter(raw.creatureTargetFilter) } : {}),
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
    ...(raw.secondaryActivatedAbility ? {secondaryActivatedAbility:cloneActivatedAbility(raw.secondaryActivatedAbility)} : {}),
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

const retiredIds = new Set([...blueReworkRetired,...whiteRetired,...glojoBlackRetired,...grayRetired,...greenDec13Retired,...sheetDec20Retired,...blackManorV2Retired,...gbrV2Retired,...w7CampaignRetired,...whiteCoreV2Retired,...grayV2Retired]);
for (const id of ['ex-blue-006','aqua_shifter','dec13-time-016','dec12-gray-032','dec12-gray-012','dec12-gray-031','dec12-gray-036']) retiredIds.delete(id);
const rawCardsList = [...cardsJson,...millionYearCampaign,...whiteCoreV2,...w7Campaign,...blackManorV2, ...glojoCards, ...expansionCards, ...redReworkCards, ...blueReworkCards, ...dec11IceGiant, ...whiteDraft, ...confirmedDraft, ...glojoBlackWave, ...purpleManorWave, ...purplePainWave, ...grayCoreCards, ...grayAdvancedCards, ...grayTrainCards, ...grayTempoCards, ...grayChaosCards, ...grayClockControlCards, ...grayDragonCards, ...grayTimelineCards, ...grayDragonEyesCards, ...grayBrideCards,...midasCards,...midasQueenCards,...midasSupportCards,...greenDec13Cards,...frostWaveCards,...whiteEdenCards,...redEmberCards,...grayTimeWaveCards,...soulHarvestCards,...coreColorCreatures,...coreColorSpells,...coreColorFollowup,...coreColorTen,...coreColorBatchTwo,...coreColorBatchThree,...coreColorBatchFour,...coreColorBatchFive,...coreColorBatchSix,...coreColorBatchSeven,...coreColorBatchEight,...coreColorBatchNine, ...coreColorBatchTenNew, ...coreColorBatchEleven, ...coreColorBatchTwelve, ...coreColorBatchThirteen, ...coreColorBatchFourteen, ...coreColorBatchFifteen, ...coreColorBatchSixteen, ...coreColorBatchSeventeen, ...coreColorBatchEighteen, ...coreColorBatchNineteen, ...coreColorBatchTwenty, ...coreColorBatchTwentyOne,...coreColorBatchTwentyTwo];
const gbrOverrides = [...gbrV2Green, ...gbrV2Blue, ...gbrV2Red,...grayV2Cards];
const gbrOverlayIds = new Set(gbrOverrides.map(card => card.id));
const allCardsList = [...rawCardsList.filter(card => !gbrOverlayIds.has(card.id)), ...gbrOverrides].map(card => cloneCardDef({ ...card, ...(retiredIds.has(card.id) && { retired:true }) } as RawCardDefinition));
const generatedEchoes: CardDefinition[] = [];
if (allCardsList.some(card => card.id === 'glo-grn-025')) {
  generatedEchoes.push(...allCardsList.filter(card => card.type === 'CREATURE' && !card.graveyardOnly).map(card => ({
    id:'glo-echo-'+card.id, name:card.name, nameEn:card.nameEn,
    type:'CREATURE' as const, rarity:card.rarity, color:card.color, colors:[...card.colors],
    cost:0,manaCost:{colored:{},generic:0}, attack:card.attack, health:card.health, baseArmor:0,
    effects:[], keywords:[], collectible:false, targetRequirement:'NONE' as const, art:card.art,
    description:'โทเคนสะท้อนกาล: คัดลอกชื่อและค่าสถานะพื้นฐาน แต่ไม่มีความสามารถ',
  })));
}
const allDecksList = (decksJson as RawDeckPreset[]).map(cloneDeckPreset);

const cardMap = new Map<string, CardDefinition>();
for (const card of [...allCardsList, ...generatedEchoes, ...pveObjectiveCardDefs]) {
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

// Hot engine paths only inspect definitions. Keep one lazy, deeply immutable
// copy per ID and leave the established clone-returning APIs unchanged.
const immutableCardViews = new Map<string,Readonly<CardDefinition>>();

function cloneAndFreeze<T>(value:T):T {
  if (Array.isArray(value)) return Object.freeze(value.map(cloneAndFreeze)) as T;
  if (value!==null && typeof value==='object') {
    return Object.freeze(Object.fromEntries(Object.entries(value).map(
      ([key,child])=>[key,cloneAndFreeze(child)],
    ))) as T;
  }
  return value;
}

export function findCardDefView(cardId:string):Readonly<CardDefinition>|undefined {
  const cached=immutableCardViews.get(cardId);
  if(cached)return cached;
  const definition=cardMap.get(cardId);
  if(!definition)return;
  // Normalize exactly like the public getCardDef, once rather than for every
  // score/target/aura lookup. A separate graph isolates legacy caller clones.
  const view=cloneAndFreeze(cloneCardDef(definition));
  immutableCardViews.set(cardId,view);
  return view;
}

export function getCardDefView(cardId:string):Readonly<CardDefinition> {
  const view=findCardDefView(cardId);
  if(!view)throw new Error(`Card definition not found: "${cardId}"`);
  return view;
}

/**
 * Returns all card definitions (including tokens).
 */
export function getAllCards(): CardDefinition[] {
  return allCardsList.map(cloneCardDef);
}

/**
 * Returns only collectible card definitions available for deckbuilding.
 */
export function getCollectibleCards(): CardDefinition[] {
  return allCardsList.filter((card) => card.collectible && !card.retired).map(cloneCardDef);
}

/** Campaign cards are deck-legal in every mode; general random pools still exclude them. */
export function isGeneralPoolCard(card: Pick<CardDefinition, 'collectible' | 'retired' | 'cardSet'>): boolean {
  return card.collectible && !card.retired && card.cardSet !== 'CAMPAIGN';
}

export function getRandomCollectibleCards(): CardDefinition[] {
  return allCardsList.filter(isGeneralPoolCard).map(cloneCardDef);
}

/**
 * Looks up a deck preset by ID and throws if it does not exist.
 */
export function getDeckPreset(deckId: string): DeckPreset {
  // The old Y/Gray starter shares its color pair with the Chronomech guild.
  // Resolve existing submissions without listing a duplicate preset in the lobby.
  const resolvedId = deckId === 'gray_chrono_deck' ? 'yg_chronomech' : deckId;
  const deck = deckMap.get(resolvedId);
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
