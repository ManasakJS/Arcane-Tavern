import tofuCampaignCards from '../data/tofu-campaign-cards.json';
import midasCampaignCards from '../data/midas-campaign-cards.json';
import patch010003Retired from '../data/patch010003-retired.json';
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
import grayTimeWaveCards from '../data/dec13-time-cards.json';
import redEmberCards from '../data/dec13-ember-cards.json';
import whiteEdenCards from '../data/dec13-eden-cards.json';
import frostWaveCards from '../data/dec13-frost-cards.json';
import greenDec13Retired from '../data/dec13-green-retired.json';
import blackManorV2Retired from '../data/black-manor-v2-retired.json';
import sheetDec20Retired from '../data/dec20-sheet-retired.json';
import greenDec13Cards from '../data/dec13-green-cards.json';
import midasCards from '../data/dec13-midas-cards.json';
import midasQueenCards from '../data/dec13-midas-queen-cards.json';
import midasSupportCards from '../data/dec13-midas-support-cards.json';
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
import whiteRetired from '../data/white-rework-retired.json';
import cardsJson from '../data/cards.json';
import decksJson from '../data/decks.json';
import type { CardDefinition, DeckPreset, ManaColor, ManaCost } from './types';

export type RawCardDefinition = Omit<CardDefinition, 'manaCost' | 'colors'> & {
  manaCost?: ManaCost;
  colors?: ManaColor[];
};

export type RawDeckPreset = Omit<DeckPreset, 'colors'> & {
  colors?: ManaColor[];
};

export interface CardCatalogPayload {
  cards: RawCardDefinition[];
  decks: RawDeckPreset[];
}

const retiredIds = new Set([
  ...blueReworkRetired,
  ...whiteRetired,
  ...glojoBlackRetired,
  ...grayRetired,
  ...greenDec13Retired,
  ...sheetDec20Retired,
  ...blackManorV2Retired,
  ...gbrV2Retired,
  ...w7CampaignRetired,
  ...whiteCoreV2Retired,
  ...grayV2Retired,
  ...patch010003Retired,
]);
for (const id of [
  'ex-blue-006',
  'aqua_shifter',
  'dec13-time-016',
  'dec12-gray-032',
  'dec12-gray-012',
  'dec12-gray-031',
  'dec12-gray-036',
]) {
  retiredIds.delete(id);
}

const rawCardsList = [
  ...cardsJson,
  ...millionYearCampaign,
  ...whiteCoreV2,
  ...w7Campaign,
  ...blackManorV2,
  ...glojoCards,
  ...expansionCards,
  ...redReworkCards,
  ...blueReworkCards,
  ...dec11IceGiant,
  ...whiteDraft,
  ...confirmedDraft,
  ...glojoBlackWave,
  ...purpleManorWave,
  ...purplePainWave,
  ...grayCoreCards,
  ...grayAdvancedCards,
  ...grayTrainCards,
  ...grayTempoCards,
  ...grayChaosCards,
  ...grayClockControlCards,
  ...grayDragonCards,
  ...grayTimelineCards,
  ...grayDragonEyesCards,
  ...grayBrideCards,
  ...midasCards,
  ...midasQueenCards,
  ...midasSupportCards,
  ...greenDec13Cards,
  ...frostWaveCards,
  ...whiteEdenCards,
  ...redEmberCards,
  ...grayTimeWaveCards,
  ...soulHarvestCards,
  ...coreColorCreatures,
  ...coreColorSpells,
  ...coreColorFollowup,
  ...coreColorTen,
  ...coreColorBatchTwo,
  ...coreColorBatchThree,
  ...coreColorBatchFour,
  ...coreColorBatchFive,
  ...coreColorBatchSix,
  ...coreColorBatchSeven,
  ...coreColorBatchEight,
  ...coreColorBatchNine,
  ...coreColorBatchTenNew,
  ...coreColorBatchEleven,
  ...coreColorBatchTwelve,
  ...coreColorBatchThirteen,
  ...coreColorBatchFourteen,
  ...coreColorBatchFifteen,
  ...coreColorBatchSixteen,
  ...coreColorBatchSeventeen,
  ...coreColorBatchEighteen,
  ...coreColorBatchNineteen,
  ...coreColorBatchTwenty,
  ...coreColorBatchTwentyOne,
  ...coreColorBatchTwentyTwo,
];
const gbrOverrides = [...gbrV2Green, ...gbrV2Blue, ...gbrV2Red, ...grayV2Cards, ...midasCampaignCards, ...tofuCampaignCards];
const gbrOverlayIds = new Set(gbrOverrides.map((card) => card.id));

const DEFAULT_CARD_CATALOG: CardCatalogPayload = {
  cards: [
    ...rawCardsList.filter((card) => !gbrOverlayIds.has(card.id)),
    ...gbrOverrides,
  ].map((card) => ({
    ...card,
    ...(retiredIds.has(card.id) && { retired: true }),
  })) as RawCardDefinition[],
  decks: decksJson as RawDeckPreset[],
};

export const NEEDS_CATALOG_HYDRATION = false;

export function getInitialCardCatalog(): CardCatalogPayload | null {
  return DEFAULT_CARD_CATALOG;
}

export function getHydratedCardCatalog(): CardCatalogPayload | null {
  return DEFAULT_CARD_CATALOG;
}

export function hydrateCardCatalog(_payload: CardCatalogPayload): void {
  // Synchronous Node / Server / Test source is already populated at import time.
}

export function registerCatalogHydrator(_fn: (payload: CardCatalogPayload) => void): void {
  // No-op for synchronous source.
}
