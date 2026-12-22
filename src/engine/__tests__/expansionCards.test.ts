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
import whiteEdenCards from '@/data/dec13-eden-cards.json';
import frostWaveCards from '@/data/dec13-frost-cards.json';
import blackManorV2 from '@/data/black-manor-v2-cards.json';
import blackManorV2Retired from '@/data/black-manor-v2-retired.json';
import sheetDec20Retired from '@/data/dec20-sheet-retired.json';
import greenDec13Retired from '@/data/dec13-green-retired.json';
import greenDec13Cards from '@/data/dec13-green-cards.json';
import purplePainWave from '@/data/dec13-purple-pain-cards.json';
import purpleManorWave from '@/data/dec13-purple-manor-cards.json';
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
import rawDecks from '@/data/decks.json';
import glojoBlackRetired from "@/data/dec12-glojo-black-retired.json";
import glojoBlackWave from "@/data/dec12-glojo-black-wave-cards.json";
import glojoStaging from '../../data/dec12-glojo-staging-cards.json';
import whiteCards from '@/data/white-rework-cards.json';
import whiteRetired from '@/data/white-rework-retired.json';
import iceGiant from '../../data/dec11-ice-giant-cards.json';
import blueReworkCards from '../../data/blue-rework-cards.json';
import blueReworkRetired from '../../data/blue-rework-retired.json';
import redReworkCards from '@/data/red-rework-cards.json';
import { describe, expect, it } from 'vitest';
import base from '@/data/cards.json';
import glojo from '@/data/glojo-cards.json';
import expansion from '@/data/expansion-cards.json';
import {
  canPlayCard, createEmptyManaPool, createEmptyStatuses, createMatch, dispatchAction,
  getAdjacentMoveSlots, getAllCards, getAllDecks, getBoardSlotPairOptions, getCardDef, getCollectibleCards,
  getFreeBoardSlots, getMultiCreatureSelections, getValidTargetsForCard, isCenterSlot,
  MAX_CREATURE_SLOTS, type CardDefinition, type GameAction, type GameState, type MinionInstance, type PlayerId,
} from '@/engine';
import { validateDeckSubmission } from '../../../server/deckValidator';

const setOf = (list: string[]) => new Set(list);
const normalized = (s: string) => s.trim().normalize('NFC').toLowerCase();
const rarities = ['COMMON', 'RARE', 'EPIC', 'LEGENDARY'];
const seats: PlayerId[] = ['player', 'ai'];
const group = (card: CardDefinition) => card.colors.slice().sort().join('+');

function makeFixture(card: CardDefinition, attackingPlayer: PlayerId, armored = false): GameState {
  const {state} = createMatch({ playerDeckId: 'red_deck', aiDeckId: 'blue_deck', aiDifficulty: 'normal', seed: 261 });
  const defendingPlayer = attackingPlayer === 'player' ? 'ai' : 'player';
  state.phase = 'PLAYING';
  state.timeOfDay = card.effects.some(effect => ('onlyAt' in effect) && effect.onlyAt === 'NIGHT') ? 'NIGHT' : 'DAY';
  state.activePlayer = card.castWindow ? attackingPlayer : 'player';
  state.turnStep = card.castWindow ? 'COMBAT_TRICKS' : 'MAIN_1';
  state.turnNumber = 8;
  state.roundNumber = 4;
  state.clock.remainingMs = { player: 150_000, ai: 210_000 };
  for (const seat of seats) {
    const side = state.players[seat];
    side.hero.hp = 24;
    if (card.graveResourceCost) side.resources[card.graveResourceCost.color] = card.graveResourceCost.amount;
    side.manaPool = createEmptyManaPool();
    for (const color of Object.keys(side.manaPool) as Array<keyof typeof side.manaPool>) {
      side.manaPool[color] = 12;
    }
    const board = Array<MinionInstance | null>(MAX_CREATURE_SLOTS).fill(null);
    for (const slotIndex of [0, 1, Math.floor(MAX_CREATURE_SLOTS / 2), MAX_CREATURE_SLOTS - 1]) {
      const hp = slotIndex === 1 ? 4 : 2;
      board[slotIndex] = {
        instanceId: `${seat}-fixture-${slotIndex}`,
        cardId: slotIndex === 1 ? 'glo-gry-005' : 'ember_goblin',
        ownerId: seat, slotIndex, attack: 6, health: hp, maxHealth: 8, baseAttack: 6, baseHealth: 8,
        armor: armored ? 2 : 0, keywords: ['FLYING', 'REACH', 'WALL'], tempAttackBonus: 0, tempHealthBonus: 0,
        tempKeywords: [], statuses: {...createEmptyStatuses(), burn: 1, bleeding: 1, wet: 1, freeze: 1, poison: 1},
        tapped: true, summoningSickness: false, activatedUsedThisTurn: false,
      };
    }
    side.board = board;
  }
  if (card.castWindow) {
    const attackers = state.players[attackingPlayer].board.flatMap(m => m ? [m.instanceId] : []);
    const blockers = state.players[defendingPlayer].board.flatMap(m => m ? [m.instanceId] : []);
    state.combat = {
      attackingPlayer, defendingPlayer, attackers,
      blockers: Object.fromEntries(attackers.map((attacker, i) => [attacker, [blockers[i]]])),
      blockedSnapshot: Object.fromEntries(attackers.map(attacker => [attacker, true])),
      priorityPlayer: 'player', tricksPassedBy: [],
    };
  }
  state.players.player.hand = [{instanceId: 'cast-expansion', cardId: card.id}];
  if(card.effects.some(e=>e.type==='TRAIN_MARKED_HAND_CREATURE')) state.players.player.hand.push({instanceId:'trainable',cardId:'ember_goblin'});
  return state;
}

function play(card: CardDefinition, state: GameState) {
  const instanceId = state.players.player.hand[0].instanceId;
  const free = getFreeBoardSlots(state.players.player);
  let slotIndex = card.type === 'CREATURE' ? free[0] : undefined;
  // Test the center-only trigger with the intended positioning.
  if (card.etbCenterOnly) {
    const center = Math.floor(MAX_CREATURE_SLOTS / 2);
    state.players.player.board[center] = null;
    slotIndex = center;
    expect(isCenterSlot(slotIndex)).toBe(true);
  }
  if (card.boardSlotPair?.scope==='TAPPED_FIELD') state.players.player.field={cardId:'dec13-frost-002',instanceId:'audit-tapped-field',ownerId:'player',biome:'STONE',tapped:true,activatedUsedThisTurn:false};
  const check = canPlayCard(state, 'player', instanceId);
  if (!check.valid) throw Error(check.reason ?? 'Unplayable fixture');
  const targets = card.multiCreatureTargets ? getMultiCreatureSelections(state, 'player', instanceId)[0] : undefined;
  const targetPool = check.requiresTarget && !targets ? getValidTargetsForCard(state, 'player', instanceId) : [];
  const target = card.effects.some(e => e.type === 'MOVE_CREATURE_ADJACENT')
    ? targetPool.find(t => getAdjacentMoveSlots(state, t).length > 0)
    : targetPool[0];
  if (card.effects.some(e => e.type === 'MOVE_CREATURE_ADJACENT') && target) {
    slotIndex = getAdjacentMoveSlots(state, target)[0];
  }
  // A targeted Creature may legally enter without firing its secondary effect.
  // For this test require a proper target so it exercises the actual effect too.
  if (card.targetRequirement !== 'NONE' && !target && !targets) {
    throw Error('No legal target in test setup');
  }
  const action: GameAction = {
    type: 'PLAY_CARD', playerId: 'player', instanceId, slotIndex, target, targets,
    ...(card.cleanseModes?.[0] ? {castMode: card.cleanseModes[0].status} : {}),
    ...(card.boardSlotPair ? {boardSlotPair: getBoardSlotPairOptions('player', card.boardSlotPair, state)[0]} : {}),
  };
  return dispatchAction(state, action);
}

describe('Expansion catalog and balance constraints', () => {
  it('preserves the base catalog and every preset and matches the requested tiers', () => {
    const cards = getCollectibleCards();
    const authored = [...base, ...glojo, ...expansion, ...redReworkCards, ...blueReworkCards, ...iceGiant, ...whiteCards, ...glojoStaging, ...glojoBlackWave, ...purpleManorWave,...purplePainWave, ...grayCore, ...grayAdvanced, ...grayTrain,...grayTempo,...grayChaos,...grayClockControl,...grayDragon,...grayTimeline,...grayDragonEyes,...grayBride,...midasCards,...midasQueen,...midasSupport,...greenDec13Cards,...frostWaveCards,...whiteEdenCards,...w7Campaign,...blackManorV2,...redEmberCards,...grayTimeWaveCards,...soulHarvestCards,...coreColorCreatures,...coreColorSpells,...coreColorFollowup,...coreColorTen,...coreColorBatchTwo,...coreColorBatchThree,...coreColorBatchFour,...coreColorBatchFive,...coreColorBatchSix,...coreColorBatchSeven,...coreColorBatchEight, ...coreColorBatchNine, ...coreColorBatchTenNew, ...coreColorBatchEleven, ...coreColorBatchTwelve, ...coreColorBatchThirteen, ...coreColorBatchFourteen, ...coreColorBatchFifteen, ...coreColorBatchSixteen, ...coreColorBatchSeventeen, ...coreColorBatchEighteen, ...coreColorBatchNineteen, ...coreColorBatchTwenty, ...coreColorBatchTwentyOne,...coreColorBatchTwentyTwo];
    const retired = new Set([...blueReworkRetired,...whiteRetired,...glojoBlackRetired,...grayRetired,...greenDec13Retired,...sheetDec20Retired,...blackManorV2Retired]);
    expect(getAllCards()).toHaveLength(authored.length);
    expect(cards).toHaveLength(authored.filter(c => c.collectible && !('retired' in c && c.retired) && !retired.has(c.id)).length);
    expect(expansion).toHaveLength(216);
    expect(setOf(getAllCards().map(c => c.id)).size).toBe(authored.length);
    expect(getAllDecks()).toHaveLength(rawDecks.length);
    // The original tier baselines predate this batch; compare them against the
    // still-readable definitions, then verify the current catalog drops the exact batch.
    const sheetIds = new Set([...sheetDec20Retired,...blackManorV2Retired]);
    const legacyTierBaseline = [...cards, ...getAllCards().filter(c => c.collectible && sheetIds.has(c.id) && !glojoBlackRetired.includes(c.id) && !grayRetired.includes(c.id) && !greenDec13Retired.includes(c.id) && !whiteRetired.includes(c.id) && !blueReworkRetired.includes(c.id))];
    const split = (color: string) => rarities.map(rarity => legacyTierBaseline.filter(c => c.color === color && c.rarity === rarity).length);
    for (const color of ['BLACK','GRAY']) expect(split(color)).toEqual([20,24,13,6].map((n,i)=>n+[...blackManorV2,...glojoStaging,...glojoBlackWave,...purpleManorWave,...purplePainWave,...grayCore,...grayAdvanced,...grayTrain,...grayTempo,...grayChaos,...grayClockControl,...grayDragon,...grayTimeline,...grayDragonEyes,...grayBride,...midasCards,...midasQueen,...midasSupport,...frostWaveCards,...grayTimeWaveCards,...soulHarvestCards,...coreColorCreatures,...coreColorSpells,...coreColorFollowup,...coreColorTen,...coreColorBatchTwo,...coreColorBatchThree,...coreColorBatchFour,...coreColorBatchFive,...coreColorBatchSix,...coreColorBatchSeven,...coreColorBatchEight, ...coreColorBatchNine, ...coreColorBatchTenNew, ...coreColorBatchEleven, ...coreColorBatchTwelve, ...coreColorBatchThirteen, ...coreColorBatchFourteen, ...coreColorBatchFifteen, ...coreColorBatchSixteen, ...coreColorBatchSeventeen, ...coreColorBatchEighteen, ...coreColorBatchNineteen, ...coreColorBatchTwenty, ...coreColorBatchTwentyOne,...coreColorBatchTwentyTwo].filter(c=>c.color===color&&c.collectible&&c.rarity===rarities[i]&&!('retired' in c&&c.retired)).length-authored.filter(c=>c.color===color&&c.rarity===rarities[i]&&c.collectible&&(glojoBlackRetired.includes(c.id)||grayRetired.includes(c.id))).length));
    expect(split('WHITE')).toEqual([20,24,13,6].map((n,i)=>
      n + [...whiteCards,...whiteEdenCards,...w7Campaign].filter(c=>c.collectible&&c.rarity===rarities[i]).length -
        whiteRetired.filter(id=>getCardDef(id).color==='WHITE'&&getCardDef(id).rarity===rarities[i]).length));
    expect(split('BLUE')).toEqual([20,24,13,6].map((n,i) =>
      n + [...blueReworkCards, ...iceGiant, ...glojoStaging,...frostWaveCards,...coreColorCreatures,...coreColorSpells,...coreColorFollowup,...coreColorTen,...coreColorBatchTwo,...coreColorBatchThree,...coreColorBatchFour,...coreColorBatchFive,...coreColorBatchSix,...coreColorBatchSeven,...coreColorBatchEight, ...coreColorBatchNine, ...coreColorBatchTenNew, ...coreColorBatchEleven, ...coreColorBatchTwelve, ...coreColorBatchThirteen, ...coreColorBatchFourteen, ...coreColorBatchFifteen, ...coreColorBatchSixteen, ...coreColorBatchSeventeen, ...coreColorBatchEighteen, ...coreColorBatchNineteen, ...coreColorBatchTwenty, ...coreColorBatchTwentyOne,...coreColorBatchTwentyTwo].filter(c=>c.color==='BLUE' && c.collectible && c.rarity===rarities[i]).length -
      blueReworkRetired.filter(id=>getCardDef(id).color==='BLUE' && getCardDef(id).rarity===rarities[i]).length));
    expect(split('RED')).toEqual([15,19,8,4].map((n,i)=>n + [...redReworkCards,...redEmberCards].filter(c=>c.collectible && c.rarity===rarities[i]).length));
    expect(split('YELLOW')).toEqual([15,19,19,4].map((n,i)=>n+[...midasCards,...midasQueen,...midasSupport,...coreColorCreatures,...coreColorSpells,...coreColorFollowup,...coreColorTen,...coreColorBatchTwo,...coreColorBatchThree,...coreColorBatchFour,...coreColorBatchFive,...coreColorBatchSix,...coreColorBatchSeven,...coreColorBatchEight, ...coreColorBatchNine, ...coreColorBatchTenNew, ...coreColorBatchEleven, ...coreColorBatchTwelve, ...coreColorBatchThirteen, ...coreColorBatchFourteen, ...coreColorBatchFifteen, ...coreColorBatchSixteen, ...coreColorBatchSeventeen, ...coreColorBatchEighteen, ...coreColorBatchNineteen, ...coreColorBatchTwenty, ...coreColorBatchTwentyOne,...coreColorBatchTwentyTwo].filter(c=>c.color==='YELLOW'&&c.collectible&&c.rarity===rarities[i]).length)); // No Retreat is newly Legendary.
    expect(split('GREEN')).toEqual([17,31,17,7].map((n,i)=>n+[...greenDec13Cards,...coreColorCreatures,...coreColorSpells,...coreColorFollowup,...coreColorTen,...coreColorBatchTwo,...coreColorBatchThree,...coreColorBatchFour,...coreColorBatchFive,...coreColorBatchSix,...coreColorBatchSeven,...coreColorBatchEight, ...coreColorBatchNine, ...coreColorBatchTenNew, ...coreColorBatchEleven, ...coreColorBatchTwelve, ...coreColorBatchThirteen, ...coreColorBatchFourteen, ...coreColorBatchFifteen, ...coreColorBatchSixteen, ...coreColorBatchSeventeen, ...coreColorBatchEighteen, ...coreColorBatchNineteen, ...coreColorBatchTwenty, ...coreColorBatchTwentyOne,...coreColorBatchTwentyTwo].filter(c=>c.color==='GREEN'&&c.collectible&&c.rarity===rarities[i]).length-greenDec13Retired.filter(id=>{const c=getCardDef(id);return c.collectible&&c.color==='GREEN'&&c.rarity===rarities[i]}).length)); // Emerald Canopy Field moves from Rare to Epic.
    expect(split('MULTI')).toEqual([11,14,6,3].map((n,i)=>n - [...blueReworkRetired,...grayRetired,...greenDec13Retired].filter(id=>getCardDef(id).color==='MULTI' && getCardDef(id).rarity===rarities[i]).length));
    expect(split('COLORLESS')).toEqual([13,15,8,4].map((n,i)=>n+[...midasCards,...midasQueen,...midasSupport].filter(c=>c.color==='COLORLESS'&&c.collectible&&c.rarity===rarities[i]).length));
    const fullColorPairs = setOf(getAllCards().filter(c=>c.color==='MULTI' && c.collectible).map(group));
    expect(fullColorPairs.size).toBe(21);
    const retainedRetirements = new Set([...blueReworkRetired,...grayRetired,...sheetDec20Retired,...blackManorV2Retired]);
    expect(setOf(cards.filter(c => c.color === 'MULTI').map(group)).size).toBe(
      setOf(getAllCards().filter(c=>c.color==='MULTI' && c.collectible && !c.retired && !retainedRetirements.has(c.id)).map(group)).size);
    for (const attr of ['name', 'nameEn'] as const) {
      const initial = setOf([...base, ...glojo].map(c => normalized(c[attr])));
      for (const card of expansion) {
        expect(initial.has(normalized(card[attr])), card.id + ' duplicate ' + attr).toBe(false);
        initial.add(normalized(card[attr]));
      }
    }
  });

  it('validates expansion cards through the actual online 40-card deck path', () => {
    const cards = expansion.map(c => getCardDef(c.id)).filter(c => !c.retired);
    for (let i = 0; i < cards.length; i += 40) {
      const ids = [...cards.slice(i, i + 40), ...cards.slice(0, Math.max(0, 40 - (cards.length - i)))].map(c => c.id);
      expect(validateDeckSubmission({ deckId: 'qa-expansion', cardIds: ids }).cardIds).toEqual(ids);
    }
  });

  it('keeps neutral cards payable with any mana and avoids color-exclusive advantages', () => {
    for (const raw of expansion.filter(c => c.color === 'COLORLESS')) {
      const card = getCardDef(raw.id);
      expect(card.manaCost).toEqual({ generic: card.cost, colored: {} });
      expect(card.colors).toEqual([]);
      expect(card.effects.some(e => ['GAIN_COLOR_MANA','GAIN_MAX_MANA','DESTROY_MINION','AOE_ALL_ENEMIES','HEAL_HERO','DRAIN_TARGET','SUMMON_TOKEN'].includes(e.type))).toBe(false);
      if (card.type === 'CREATURE') expect((card.attack ?? 0) + (card.health ?? 0) + (card.baseArmor ?? 0)).toBeLessThanOrEqual(card.cost * 2);
      expect(card.keywords.some(k => ['HASTE','DEATHTOUCH','LIFELINK','ARMOR_PIERCE'].includes(k))).toBe(false);
    }
  });
});

describe.each(expansion.map(c => [c.id, c.nameEn] as const))('%s %s', (id) => {
  it('casts legally, obeys mana/timing gates, and executes targeted entry effects', () => {
    const card = getCardDef(id);
    expect(card.descriptionEn?.trim()).toBeTruthy();
    expect(card.collectible).toBe(true);
    const invalid = makeFixture(card, 'ai');
    invalid.players.player.manaPool = createEmptyManaPool();
    expect(canPlayCard(invalid, 'player', 'cast-expansion').valid).toBe(false);
    const pipTotal = Object.values(card.manaCost.colored).reduce((a,b) => a + (b ?? 0), 0);
    expect(pipTotal + card.manaCost.generic).toBe(card.cost);
    if (card.color === 'MULTI') {
      expect(card.colors).toHaveLength(2);
      for (const color of card.colors) expect(card.manaCost.colored[color]).toBeGreaterThanOrEqual(1);
    }
    if (card.castWindow) {
      const wrongPhase = makeFixture(card, 'ai');
      wrongPhase.activePlayer = 'player';
      wrongPhase.turnStep = 'MAIN_1';
      expect(canPlayCard(wrongPhase, 'player', 'cast-expansion').valid).toBe(false);
    }
    const errors: string[] = [];
    for (const attacker of seats) {
      for (const armor of [true, false]) {
        try {
          const result = play(card, makeFixture(card, attacker, armor));
          expect(result.events.some(e => e.type === 'CARD_PLAYED' && e.cardId === id)).toBe(true);
          expect(result.state.players.player.hand.some(c => c.instanceId === 'cast-expansion')).toBe(false);
          if (card.type === 'CREATURE') {
            // One entry effect temporarily phases itself out; placement is still emitted.
            if (card.keywords.includes('ETB') && card.effects.length) {
              expect(result.events.some(e => e.type === 'BATTLECRY_TRIGGERED' && e.cardId === id)).toBe(true);
            }
          }
          return;
        } catch (error) {
          errors.push(error instanceof Error ? error.message : String(error));
        }
      }
    }
    throw new Error(errors.join('; '));
  });
});
