import { settleTofuCampaign,settleTofuChoice,tofuChoiceValid,tofuDefaultChoice,noteTofuDiscard } from './tofuCampaign';
import { TOFU_POT_ID,changeTofuPoints } from './tofuCampaignRules';
import {checkpointQueenBands} from './midasQueenCost';
import { midasCampaignSpellCast, mergeMidasGold, settleMidasCampaignPick, crownTransform, applyMidasStrikeAura } from './midasCampaign';
import { isMidasDeck, MIDAS_MINE_ID } from './midasCampaignRules';
import {initAmber,announceAmberStart,noteAmber,chooseMyr,nextMyrChoice,myrEnd,advanceEggs,eggId,rollNewMyrEgg} from './millionYearCampaign';
import {MILLION_YEAR_AMBER_FEAST,millionYearAmberLimit} from './millionYear';
import {offerGrayV2TimelineSetup,settleGrayV2TimelineSetup,clearGrayV2AutoTurn} from './grayV2Timeline';
import {noteGrayV2Activity,finishGrayV2Afk,settleGrayV2Choice,resumeGrayV2OwlDraw,grayV2OnPlay} from './grayV2';
import {isWhiteCoreModeChoice,isWhiteCorePrivateChoice} from './whiteCoreChoices';
import {blueReserve, GBR_TOWER} from './gbrBlue';
import {gbrRedId,gbrRedPlayed,gbrRedDiscard,gbrRedSync,isGbrRedHandChoice,settleGbrRedHandChoice} from './redGbr';
import {BLOOD_CONTRACT} from './manorBloodContract';
import {placeAltar,settleAltars,gainNaturalW7Faith,triggerW7MiracleSpend,startW7Oath,settleW7Oaths,settleCoreWhiteOaths,settleCoreWhitePacts,breakCoreWhitePacts,declareCoreWhiteWatchedAction,settleWhiteCorePrivate,settleWhiteCoreMode,promoteW7Choice,w7GraveChoices,w7ReturnCreature} from './effects';
import { createW7State, isW7Card, spendW7Faith } from './w7Mechanics';
import {isBatchTwentyTwoHand,isBlackV2PrivateChoice,blackV2ChoiceDefault,resolveBatchTwentyTwoChoice,blackV2SpiritAttackers,blackV2SoulCards} from './batchTwentyTwo';
import {abyssalStrikeTargets,boneGrave,offerAbyssalStrike,settleNightHounds,stableBuryFloor} from './batchSeventeen';
import {canUseLeviathanMask} from './glojoConfirmed';
import {castSalvage,recoverChest,setDive,settleDivePressure} from './salvage';
import {manaCapFor,canAffordManaCost} from './mana';
import {fifteenGraveCandidates,isFifteenRend,settleRending} from './batchFifteen';
import {deckOrderCards,isDeckOrder,orderKind,scoutCards,scoutModes} from './refreshChoices';
import {CITADEL_SLOT_PREFIX,HEAVY_SHIELD,citadelSealSlots,citadelReserves} from './citadelOrders';
import {GIANT_PANSA,resolvePansaPayment} from './pansaGrove';
import {FOREST_WRATH,WILD_WRATH,monumentDiscountCards} from './batchTwenty';
import {CARRION_RAT,GRAVE_SKELETON,PUPPETEER,SPIRIT_POT,harvestCastLimit,blackNecropolisCost} from './batchNineteen';
import {CANOPY_ID,canopyFieldLimit} from './batchEighteen';
import {addInfection} from './sporeCycle';
import { batchNineGraveCards, batchNineHandCards, healthSwapCandidates, isBatchNineGrave, isBatchNineHand, printedCost } from './batchNineChoices';
import { canCastSoulHarvest } from './validation';
import {timeAct,timeCastModeOkay,timeId,timeNoteAction,timeTick,timeTurnEnd} from './grayTimeWave';
import {EMBER_ECLIPSE,EMBER_EMPEROR,emberAbilityFlame,emberDaybreak,emberFieldLeaves,emberFirstCast,emberId,emberLoseHP,emberOverheatEffects} from './redEmber';
import {recordPermanentExile} from './grayTimeline';
import {combineFrostHand,enterFrostAcademy,leaveFrostAcademy,settleFrostStoneTurn,FROST_QINGLING,FROST_AVATAR_RITUAL,FROST_COMBO_PARTS,getFrostAbilityCost} from './frostWave';
import { ONE_HEADED_HYDRA, syncHydraQueenForms,hasHydraQueenAura,hydraAuraCandidates,settleHydraEggs } from './greenHydraQueen';
import {edenBlocksCard,edenHandBounds,edenHandCandidates,isEdenHandChoice,settleEdenHandChoice,validEdenHandChoice} from './whiteEden';
import {MANA_COLOR_ORDER,instanceManaCost} from './mana';
import {triggerMidasTurnEnd, tradeMidasCard, isMidasHandChoice, validMidasHandChoice, autoMidasHandChoice, settleMidasHandChoice, midasCommandCandidates, resolveMidasCommand, midasPlayableMana, pruneMidasCrown} from './midas';
import { EXCALIBUR_WAVE } from './midasQueen';
import {finishMidasRaidTurn,markMidasRaidKill} from './midasRaid';
import { MIDAS_REDEPLOY_SLOT, midasRedeployDestinations, midasVillageCandidates } from './midasSupport';
import { advancePveObjective } from './pveObjectives';
import {chooseEndTurnDiscards, endTurnDiscardCount, validEndTurnDiscardChoice} from './endTurnHandLimit';
import {grayDragonEyeCandidates,grayDragonEyesBounds,validGrayDragonEyesChoice} from './grayDragonEyes';
import {applyGrayModeChoice} from './grayModeChoice';
import { noteGrayBrideTurnActivity, resolveGrayBrideEndTurn } from './grayBride';
import {finishGrayAfkOwnerTurn,isGrayAfk} from './grayClockControl';
import { GRAY_SLOT_PREFIX, grayFreeReturnSlots, offerGrayPhaseSlotChoice, spendGrayCardTime } from './grayCore';
import { putPhasedCreatureBack } from './effects';
import {EVANGELINE,EVANGELINE_DAY,syncEvangelineForms} from './purpleEvangeline';
import {combineLeviathanHand,ERESA_DAY,ERESA_NIGHT,LEVIATHAN_ID,LEVIATHAN_PIECES,syncEresaForms} from './glojoConfirmed';
import {setWhiteZone} from './whiteTime';
import {resolveDarkChainsEndTurn,resolveWhiteEndTurn,triggerOwnerTurnEndCreatureEffects} from './effects';
import { getColorDef, getResourceMeta } from '../data/colors';
import { findCardDef, getCardDef, getDeckPreset } from './cardRegistry';
import {
  advanceCombatTricksAfterInstant,
  applyOnDamageStatuses,
  handleAssignBlocker,
  handleConfirmAttackers,
  handleConfirmBlockers,
  handleEnterCombat,
  handlePassCombatTricks,
  handleToggleAttacker,
} from './combat';
import {
  addCardToGraveyard,
  allocEventId,
  allocInstanceId,
  applyDamage,
  applySearingCenter,
  grantFirstFlankEntry,
  applyStatus,
  buffCreature,
  bounceCreature,
  isNonLegendaryBounceCandidate,
  checkClockExpiration,
  checkHeroDeath,
  chooseFreeBoardSlot,
  cleanupEndOfTurn,
  cloneGameState,
  drawCards,
  emitClockUpdated,
  emitManaUpdated,
  exileCreature,
  gainResource,
  findMinionOnBoard,
  gainArmor,
  healTarget,
  placeMinionInSlot,
  phaseCreature,
  resolveDeaths,
  finalTriggerPriority,
  resolveEffects,
  resolveHydraGraveDamage,
  returnPhasedCreatures,
  setCreatureTapped,
  spendPlayerMana,
  spendSupplementalResource,
  startTurn,
  syncActiveClockPlayer,
  triggerEndOfTurnFields,
  tagEndTurnBloodMarks,
  transferGraveCards,
} from './effects';
import type { GameEvent } from './events';
import { advanceHandBurnClock, applyHandBurnMark, canChooseForgeDrill } from './handBurn';
import { chooseTitanLockSlot, getBoardMinions, getEffectiveCreatureStats, isBoardSlotOpen, isCenterSlot } from './positioning';
import { cloneManaPool, createEmptyManaPool, getMinimumX, getTurnManaGain, withInstanceManaCost } from './mana';
import { nextInt, shuffleWithRng } from './rng';
import {
  createEmptyStatuses,
  resolveBurnTick, syncValerianSunlightBurn,
  resolveEndOfTurnPoison,
  resolveStatusEndOfTurn,
} from './status';
import {
  MATCH_CLOCK_MS,
  MAX_CREATURE_SLOTS,
  STARTING_HERO_HP,
  TURN_GUIDELINE_MS,
  type CardInstance,
  type CardEffect,
  type FieldInstance,
  type GameAction,
  type GameState,
  type ManaColor,
  type OrderedCreatureSelection,
  type MatchConfig,
  type PlayerId,
  type PlayerState,
  type TargetRef,
} from './types';
import {
  canActivateAbility,
  canPlayCard,
  hasKeyword,
  canUseGraveyardResource,
  waterDropAppliesWet,
  getEffectiveXCost,
  getOpponentId,
  getTargetRejectionReason,
  getAdjacentMoveSlots,
  getValidTargetsForRequirement,
  getValidAbilityTargets,
  getValidGraveyardResourceTargets,
  flameAppliesBurn,
  isTargetInList,
  isValidMultiCreatureSelection,
  getBoardSlotPairOptions,
  getBoardSlotPairTargets,
} from './validation';

function hashConfigSeed(config: MatchConfig): number {
  const raw = `${config.playerDeckId}|${config.aiDeckId}|${config.aiDifficulty}`;
  let h = 2166136261;
  for (let i = 0; i < raw.length; i++) {
    h ^= raw.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) || 1337;
}

function buildInitialDeck(
  cardIds: readonly string[],
  nextInstanceNum: number,
  rngState: number,
): { deck: CardInstance[]; nextInstanceNum: number; nextRngState: number } {
  let num = nextInstanceNum;
  const instances: CardInstance[] = cardIds.map((cardId) => {
    getCardDef(cardId);
    const instance: CardInstance = {
      instanceId: `c${num}`,
      cardId,
    };
    num += 1;
    return instance;
  });

  const shuffled = shuffleWithRng(instances, rngState);
  return {
    deck: stableBuryFloor(shuffled.items),
    nextInstanceNum: num,
    nextRngState: shuffled.nextState,
  };
}

function createInitialPlayerState(
  id: PlayerId,
  color: ManaColor,
  colors: ManaColor[],
  deckId: string,
  deck: CardInstance[],
  initialHandSize: number,
): PlayerState {
  const contract=deck.some(c=>c.cardId===BLOOD_CONTRACT&&findCardDef(c.cardId)?.startOfGameContract);
  const timeline=deck.find(c=>c.cardId==='gray-v2-155');
  const campaign=isMidasDeck(deck.map(c=>c.cardId));
  const goldMine=campaign?deck.find(c=>c.cardId===MIDAS_MINE_ID):undefined;
  const tofuPot=deck.find(c=>c.cardId===TOFU_POT_ID);
  const drawDeck=deck.filter(c=>c.instanceId!==tofuPot?.instanceId&&c.instanceId!==goldMine?.instanceId&&c.cardId!=='gray-v2-155'&&!(c.cardId===BLOOD_CONTRACT&&findCardDef(c.cardId)?.startOfGameContract));
  const hand = drawDeck.slice(0, initialHandSize);
  const remainingDeck = drawDeck.slice(initialHandSize);

  return {
    id,
    hero: {
      playerId: id,
      ...(contract?{manorBloodContract:true as const}:{}),
      color,
      colors: [...colors],
      hp: campaign?50:STARTING_HERO_HP,
      maxHp: campaign?50:STARTING_HERO_HP,
      armor: 0,
      statuses: createEmptyStatuses(),
    },
    manaPool: createEmptyManaPool(),
    maxManaPool: createEmptyManaPool(),
    tappedLands: createEmptyManaPool(),
    manaPickedThisTurn: false,
    ...(deck.some(card => isW7Card(card.cardId)) ? { w7: createW7State() } : {}),
    ...(contract?{manorBloodContract:true as const}:{}),
    ...(timeline?{grayV2Timeline:{powers:[],fired:0}}:{}),
    ...(campaign?{midasCampaignDeck:true as const,midasRebel:0,midasYellowManaPaid:0}:{}),
    deck: remainingDeck,
    hand,
    board: Array.from({ length: MAX_CREATURE_SLOTS }, () => null),
    field: null,
    altars:[...[timeline,goldMine,tofuPot].filter((c):c is CardInstance=>!!c),null,null,null].slice(0,3),
    ...(tofuPot&&{tofuRestPoints:0}),
    graveyard: [],
    resources: createEmptyManaPool(),
    resourceUsesThisTurn: createEmptyManaPool(),
    phasedOut: [],
    timeExtensionsUsed: 0,
    deckColors: [...colors],
    fatigueCounter: 0,
    mulliganDone: false,
    deckId,
  };
}

function resolveDeckColors(
  explicitColors: readonly ManaColor[] | undefined,
  explicitColor: ManaColor | undefined,
  presetColors: readonly ManaColor[] | undefined,
  presetColor: string,
): { primary: ManaColor; colors: ManaColor[] } {
  const rawColors =
    explicitColors && explicitColors.length > 0
      ? [...explicitColors]
      : explicitColor
        ? [explicitColor]
        : presetColors && presetColors.length > 0
          ? [...presetColors]
          : presetColor !== 'MULTI' && presetColor !== 'COLORLESS'
            ? [presetColor as ManaColor]
            : ['YELLOW' as ManaColor];

  const uniqueColors: ManaColor[] = [];
  for (const c of rawColors) {
    if (!uniqueColors.includes(c)) uniqueColors.push(c);
  }
  const primary = explicitColor ?? uniqueColors[0] ?? 'YELLOW';
  getColorDef(primary);
  for (const c of uniqueColors) {
    getColorDef(c);
  }
  return { primary, colors: uniqueColors };
}

/**
 * Creates a new deterministic v3 match from MatchConfig, dealing Mulligan hands
 * (3 cards for firstPlayer, 4 cards for secondPlayer) and emitting GAME_STARTED.
 */
export function createMatch(config: MatchConfig): { state: GameState; events: GameEvent[] } {
  const playerDeckPreset =
    config.playerDeckCardIds && config.playerDeckCardIds.length > 0
      ? undefined
      : getDeckPreset(config.playerDeckId);
  const aiDeckPreset =
    config.aiDeckCardIds && config.aiDeckCardIds.length > 0
      ? undefined
      : getDeckPreset(config.aiDeckId);

  const playerCardIds = config.playerDeckCardIds ?? playerDeckPreset!.cardIds;
  const aiCardIds = config.aiDeckCardIds ?? aiDeckPreset!.cardIds;

  const resolvedPlayerColors = resolveDeckColors(
    config.playerColors,
    config.playerColor,
    playerDeckPreset?.colors,
    playerDeckPreset?.color ?? 'YELLOW',
  );
  const resolvedAiColors = resolveDeckColors(
    config.aiColors,
    config.aiColor,
    aiDeckPreset?.colors,
    aiDeckPreset?.color ?? 'RED',
  );

  const initialSeed = (config.seed ?? hashConfigSeed(config)) >>> 0;
  const coinFlip = nextInt(initialSeed, 2);
  const firstPlayer: PlayerId = coinFlip.value === 0 ? 'player' : 'ai';

  let nextInstanceNum = 1;
  let rngState = coinFlip.nextState;

  const builtPlayerDeck = buildInitialDeck(playerCardIds, nextInstanceNum, rngState);
  nextInstanceNum = builtPlayerDeck.nextInstanceNum;
  rngState = builtPlayerDeck.nextRngState;

  const builtAiDeck = buildInitialDeck(aiCardIds, nextInstanceNum, rngState);
  nextInstanceNum = builtAiDeck.nextInstanceNum;
  rngState = builtAiDeck.nextRngState;

  const playerHandSize = firstPlayer === 'player' ? 3 : 4;
  const aiHandSize = firstPlayer === 'ai' ? 3 : 4;

  const matchId = `match_${initialSeed.toString(36)}`;

  const state: GameState = {
    matchId,
    phase: 'MULLIGAN',
    turnStep: 'MANA_PICK',
    combat: null,
    activePlayer: firstPlayer,
    firstPlayer,
    turnNumber: 0,
    roundNumber: 1,
    timeOfDay: 'DAY',
    dayNightTurnsElapsed: 0,
    dayNightShiftCooldownRounds: 0,
    lastFieldPlayedBy: null,
    clock: {
      remainingMs: {
        player: MATCH_CLOCK_MS,
        ai: MATCH_CLOCK_MS,
      },
      turnRemainingMs: TURN_GUIDELINE_MS,
      activeClockPlayer: null,
    },
    winner: null,
    endReason: null,
    players: {
      player: createInitialPlayerState(
        'player',
        resolvedPlayerColors.primary,
        resolvedPlayerColors.colors,
        config.playerDeckId,
        builtPlayerDeck.deck,
        playerHandSize,
      ),
      ai: createInitialPlayerState(
        'ai',
        resolvedAiColors.primary,
        resolvedAiColors.colors,
        config.aiDeckId,
        builtAiDeck.deck,
        aiHandSize,
      ),
    },
    rngState,
    nextInstanceNum,
    nextEventNum: 2,
    stats: {
      turnsPlayed: 0,
      cardsPlayed: { player: 0, ai: 0 },
      damageDealt: { player: 0, ai: 0 },
      minionsDestroyed: { player: 0, ai: 0 },
    },
    aiDifficulty: config.aiDifficulty,
  };

  const events: GameEvent[] = [
    {
      id: 'e1',
      type: 'GAME_STARTED',
      matchId,
      firstPlayer,
      playerDeckId: config.playerDeckId,
      aiDeckId: config.aiDeckId,
      playerColor: resolvedPlayerColors.primary,
      aiColor: resolvedAiColors.primary,
      playerColors: [...resolvedPlayerColors.colors],
      aiColors: [...resolvedAiColors.colors],
      aiDifficulty: config.aiDifficulty,
    },
  ];

  initAmber(state);
  return { state, events };
}

function handleConfirmMulligan(
  state: GameState,
  action: Extract<GameAction, { type: 'CONFIRM_MULLIGAN' }>,
): { state: GameState; events: GameEvent[] } {
  if (state.phase !== 'MULLIGAN') {
    throw new Error(`Cannot confirm mulligan during phase "${state.phase}"`);
  }

  const currentPlayer = state.players[action.playerId];
  if (currentPlayer.mulliganDone) {
    throw new Error(`Mulligan already confirmed for "${action.playerId}"`);
  }

  const seenIds = new Set<string>();
  const handIds = new Set(currentPlayer.hand.map((c) => c.instanceId));
  for (const id of action.replaceInstanceIds) {
    if (seenIds.has(id)) {
      throw new Error(`Duplicate mulligan card instanceId: "${id}"`);
    }
    if (!handIds.has(id)) {
      throw new Error(`Mulligan card instanceId "${id}" not found in "${action.playerId}" hand`);
    }
    seenIds.add(id);
  }

  const draft = cloneGameState(state);
  const events: GameEvent[] = [];
  const player = draft.players[action.playerId];

  const keptCards = player.hand.filter((c) => !seenIds.has(c.instanceId));
  const replacedCards = player.hand.filter((c) => seenIds.has(c.instanceId));

  const drawCount = Math.min(replacedCards.length, player.deck.length);
  const newCards = player.deck.splice(0, drawCount);

  if (replacedCards.length > 0) {
    player.deck.push(...replacedCards);
    const shuffled = shuffleWithRng(player.deck, draft.rngState);
    player.deck = stableBuryFloor(shuffled.items);
    draft.rngState = shuffled.nextState;
  }

  player.hand = [...keptCards, ...newCards];
  player.mulliganDone = true;

  events.push({
    id: allocEventId(draft),
    type: 'MULLIGAN_RESOLVED',
    playerId: action.playerId,
    replacedCount: replacedCards.length,
    newInstanceIds: newCards.map((c) => c.instanceId),
  });

  if (draft.players.player.mulliganDone && draft.players.ai.mulliganDone) {
    draft.phase = 'PLAYING';
    draft.activePlayer = draft.firstPlayer;
    draft.turnNumber = 1;
    draft.roundNumber = 1;

    announceAmberStart(draft,events);
    startTurn(draft, draft.firstPlayer, events);
    offerGrayV2TimelineSetup(draft);
    syncActiveClockPlayer(draft);
  }

  return { state: draft, events };
}

function handlePickTurnMana(
  state: GameState,
  action: Extract<GameAction, { type: 'PICK_TURN_MANA' }>,
): { state: GameState; events: GameEvent[] } {
  if (state.phase !== 'PLAYING') {
    throw new Error(`Cannot pick mana during phase "${state.phase}"`);
  }
  if (state.activePlayer !== action.playerId) {
    throw new Error(`Cannot pick mana on "${state.activePlayer}" turn`);
  }
  if (state.turnStep !== 'MANA_PICK') {
    throw new Error(`Cannot pick mana during turnStep "${state.turnStep}"`);
  }
  if (state.players[action.playerId].manaPickedThisTurn) {
    throw new Error('Turn mana already picked this turn');
  }

  getColorDef(action.color);

  const draft = cloneGameState(state);
  const events: GameEvent[] = [];
  const player = draft.players[action.playerId];

  const baseGain = getTurnManaGain(draft.roundNumber);
  let fieldBonus = 0;
  if (player.field) {
    const def = findCardDef(player.field.cardId);
    const aura = def?.fieldAura;
    if (
      aura?.kind === 'MANA_BONUS_ON_PICK' &&
      (!aura.targetColor || aura.targetColor === action.color)
    ) {
      fieldBonus += aura.amount;
    }
  }

  player.maxManaPool[action.color] = Math.min(
    manaCapFor(player,action.color),
    player.maxManaPool[action.color] + baseGain,
  );
  const unclampedPool=player.manaPool[action.color]+baseGain+fieldBonus;
  player.manaPool[action.color]=Math.min(manaCapFor(player,action.color),unclampedPool);
  if(action.color==='GRAY'&&player.grayCoinManaThisTurn){
    const remaining=Math.max(0,player.grayCoinManaThisTurn-(unclampedPool-player.manaPool.GRAY));
    if(remaining)player.grayCoinManaThisTurn=remaining;
    else delete player.grayCoinManaThisTurn;
  }
  player.manaPickedThisTurn = true;
  draft.turnStep = 'MAIN_1';
  syncActiveClockPlayer(draft);

  events.push({
    id: allocEventId(draft),
    type: 'TURN_MANA_PICKED',
    playerId: action.playerId,
    color: action.color,
    amount: baseGain + fieldBonus,
    roundNumber: draft.roundNumber,
    manaPool: cloneManaPool(player.manaPool),
    maxManaPool: cloneManaPool(player.maxManaPool),
  });

  emitManaUpdated(draft, action.playerId, events);

  events.push({
    id: allocEventId(draft),
    type: 'PHASE_CHANGED',
    turnNumber: draft.turnNumber,
    from: 'MANA_PICK',
    to: 'MAIN_1',
    priorityPlayer: action.playerId,
  });

  return { state: draft, events };
}

function handlePlayCard(
  state: GameState,
  action: Extract<GameAction, { type: 'PLAY_CARD' }>,
): { state: GameState; events: GameEvent[] } {
  const pendingCard = state.players[action.playerId].hand.find(c => c.instanceId === action.instanceId);
  const fullColor = pendingCard ? findCardDef(pendingCard.cardId)?.xMustUseAllOf : undefined;
  const xValue = fullColor ? Math.min(40,midasPlayableMana(state.players[action.playerId],action.instanceId)[fullColor]) : action.xValue ?? 0;
  const requestedSlot = action.slotIndex ?? action.boardIndex;

  const playCheck = canPlayCard(
    state,
    action.playerId,
    action.instanceId,
    xValue,
    requestedSlot,
    action.emberGraveIds??[],
  );
  if (!playCheck.valid) {
    throw new Error(playCheck.reason ?? 'Illegal PLAY_CARD action');
  }

  const cardInHand = state.players[action.playerId].hand.find(
    (c) => c.instanceId === action.instanceId,
  )!;
  const baseCardDef=getCardDef(cardInHand.cardId);
  if(!timeCastModeOkay(baseCardDef,action.timeMode,xValue))throw new Error('ตัวเลือกการเดิมพันกาลเวลาไม่ถูกต้อง');
  const overheat=action.overheat, overheatCost=baseCardDef.emberOverheat??0;
  if(overheat&&(cardInHand.soulHarvestSpent||(baseCardDef.id===gbrRedId(73)&&overheat==='FLAME')))throw new Error('Invalid Overheat payment');
  const caster=state.players[action.playerId];
  if(overheat!==undefined&&typeof overheat!=='boolean'&&overheat!=='FLAME')throw new Error('Invalid Overheat choice');
  if(overheat&&(!overheatCost||(overheat==='FLAME'?caster.resources.RED<overheatCost:caster.hero.hp<=overheatCost)))
    throw new Error(overheat==='FLAME'?'Cannot pay Overheat Flame':'Cannot pay Overheat HP');
  const pricedDef = withInstanceManaCost(baseCardDef, cardInHand, state, action.playerId,action.emberGraveIds?.length??0);
  const harvestEffects = cardInHand.soulHarvestSpent ? baseCardDef.soulHarvestEffects : undefined;
  const infectionEffects=baseCardDef.infectionThreshold&&(cardInHand.infection??0)>=baseCardDef.infectionThreshold
    ? baseCardDef.infectionEffects : undefined;
  const alternateEffects=harvestEffects??infectionEffects;
  const cardDef = alternateEffects ? {...pricedDef, effects:alternateEffects} : pricedDef;
  const cleanseMode = cardDef.cleanseModes?.find((mode) => mode.status === action.castMode);
  const miracle = action.castMode === 'w7-miracle';
  const preferredMode=cardDef.id===MILLION_YEAR_AMBER_FEAST ? 'million-amber-'+millionYearAmberLimit(caster) : cardDef.w7CastModes?.[0]?.id;
  const w7Mode=cardDef.w7CastModes?.find(mode=>mode.id===(action.castMode??preferredMode));
  if(cardDef.id===MILLION_YEAR_AMBER_FEAST&&(!w7Mode||w7Mode.effects.some(e=>e.type==='MILLION_YEAR_AMBER_CONSUME'&&e.count>millionYearAmberLimit(caster))))throw new Error('Invalid Amber quantity');
  if (cardDef.w7MiracleCost !== undefined) {
    if (action.castMode !== undefined && action.castMode !== 'w7-basic' && !miracle)
      throw new Error('Invalid Miracle mode');
    if (miracle && (!caster.w7 || caster.w7.faith < cardDef.w7MiracleCost))
      throw new Error('Insufficient Faith');
  } else if (cardDef.w7OathCast) {
    if(action.castMode!==undefined&&action.castMode!=='w7-basic'&&action.castMode!=='w7-oath') throw new Error('Invalid Oath choice');
  } else if(cardDef.w7CastModes) {
    if(!w7Mode)throw new Error('Invalid Judgment mode');
    if(w7Mode.minSinBefore>0&&(action.target?.kind!=='MINION'||(findMinionOnBoard(state,action.target.instanceId)?.minion.w7Sin??0)<w7Mode.minSinBefore))throw new Error('Insufficient Sin');
  } else if (cardDef.salvageSpell) {
    if(action.castMode!==undefined&&action.castMode!=='salvage-now')throw new Error('Invalid Salvage cast mode');
  } else if (cardDef.cleanseModes ? !cleanseMode : action.castMode !== undefined) {
    throw new Error('Invalid or missing cast mode for card "' + cardDef.id + '"');
  }
  if(baseCardDef.id.startsWith('gbr-v2-red-')&&action.castMode==='red-destroy-field'&&!caster.field)throw new Error('Requires friendly Field');
  if(baseCardDef.id.startsWith('gbr-v2-red-')&&action.castMode==='red-buff'&&action.target?.kind!=='MINION')throw new Error('Buff requires a creature');
  const validTargets = getValidTargetsForRequirement(
    state,
    action.playerId,
    cardDef.targetRequirement,
  ).filter((t) => getTargetRejectionReason(state, action.playerId, cardDef, t) === null);

  if (cardDef.boardSlotPair) {
    const pair = action.boardSlotPair;
    if (!pair || action.target !== undefined || action.targets !== undefined || requestedSlot !== undefined ||
        !getBoardSlotPairOptions(action.playerId, cardDef.boardSlotPair, state).some(
          (legal) => pair.side === legal.side && pair.startIndex === legal.startIndex && pair.mode === legal.mode,
        )) throw new Error('Choose a legal pair of board slots');
  } else if (action.boardSlotPair !== undefined) {
    throw new Error('Card does not accept a board-slot selection');
  }

  if (cardDef.multiCreatureTargets) {
    if(cardDef.id==="w7-white-029"&&((caster.w7?.faith??0)<2*(action.targets?.length??0)||(action.targets??[]).some(t=>(findMinionOnBoard(state,t.instanceId)?.minion.w7Sin??0)<2)))throw new Error("Insufficient Sin or Faith");
    if (action.target !== undefined ||
        !isValidMultiCreatureSelection(state, action.playerId, action.instanceId, cardDef.id===EMBER_EMPEROR?action.targets??[]:action.targets)) {
      throw new Error('Invalid creature selection for card "' + cardDef.id + '"');
    }
  } else if (action.targets !== undefined) {
    throw new Error('Card does not accept a creature selection');
  } else if (playCheck.requiresTarget) {
    if (!action.target || !isTargetInList(validTargets, action.target)) {
      const rejection = action.target
        ? getTargetRejectionReason(state, action.playerId, cardDef, action.target)
        : null;
      throw new Error(rejection ?? `Invalid or missing target for card "${cardDef.id}"`);
    }
  }

  if(cardDef.id==="w7-white-037"&&(action.target?.kind!=="MINION"||!["w7-white-033","w7-white-035","w7-white-038","w7-white-040"].includes(findMinionOnBoard(state,action.target.instanceId)?.minion.cardId??"")))throw new Error("Choose a creature with Chime");
  const minX = getMinimumX(cardDef.manaCost);
  if (xValue < minX) throw new Error(`Choose an X of at least ${minX}`);

  if (cardDef.effects.some(e => e.type === 'MOVE_CREATURE_ADJACENT') &&
      (!action.target || requestedSlot === undefined ||
        !getAdjacentMoveSlots(state, action.target, cardDef).includes(requestedSlot))) {
    throw new Error('Choose a legal empty slot for the selected creature');
  }

  const draft = cloneGameState(state);
  const events: GameEvent[] = [];
  const player = draft.players[action.playerId];
  if(isW7Card(cardDef.id)&&!player.w7)player.w7=createW7State();

  const handIndex = player.hand.findIndex((c) => c.instanceId === action.instanceId);
  const [playedCard] = player.hand.splice(handIndex, 1);
  gbrRedPlayed(draft,action.playerId,playedCard);
  if (miracle) { player.w7 = spendW7Faith(player.w7!, cardDef.w7MiracleCost!); triggerW7MiracleSpend(draft,action.playerId,cardDef.w7MiracleCost!,events); }
  if(action.emberGraveIds?.length){
    const fuel=new Set(action.emberGraveIds),burned=player.graveyard.filter(c=>fuel.has(c.instanceId));
    for(const c of burned)recordPermanentExile(draft,action.playerId,c);
    player.graveyard=player.graveyard.filter(c=>!fuel.has(c.instanceId));
    events.push({id:allocEventId(draft),type:'GRAVEYARD_UPDATED',playerId:action.playerId,count:player.graveyard.length,removedCardIds:burned.map(c=>c.cardId)});
  }
  if(overheat==='FLAME')spendSupplementalResource(draft,action.playerId,'RED',overheatCost,events);
  else if(overheat)emberLoseHP(draft,action.playerId,overheatCost,events);
  const spellDiscount=(baseCardDef.type==='INSTANT'||baseCardDef.type==='SORCERY')&&baseCardDef.colors.includes('RED')&&
    cardDef.cost<instanceManaCost(baseCardDef,cardInHand,state,action.playerId).cost;
  emberFirstCast(draft,action.playerId,baseCardDef,spellDiscount,events);
  // Supplemental spell costs do not consume a use of the resource bar action.
  let supplementalPaid = 0;
  if(cardDef.id==='manor-v2-010'){
    supplementalPaid=xValue;
    spendSupplementalResource(draft,action.playerId,'BLACK',xValue,events);
  }else if (cardDef.graveResourceCost) {
    const {color, amount: minimum, spendUpTo,spendMultipleOf} = cardDef.graveResourceCost;
    supplementalPaid = Math.min(spendUpTo ?? minimum, player.resources[color]);
    if(spendMultipleOf)supplementalPaid=Math.floor(supplementalPaid/spendMultipleOf)*spendMultipleOf;
    spendSupplementalResource(draft,action.playerId,color,supplementalPaid,events);
  }

  const effectiveXCost = getEffectiveXCost(draft, cardDef, xValue);
  const effectiveTargets = cardDef.boardSlotPair && action.boardSlotPair
    ? getBoardSlotPairTargets(state, action.boardSlotPair, cardDef.boardSlotPair)
    : cardDef.multiCreatureTargets ? (action.targets??(cardDef.id===EMBER_EMPEROR?[]:undefined))?.map((ref) => ({ ...ref })) : undefined;
  const effectiveTarget:TargetRef|undefined = playCheck.requiresTarget ? action.target : cardDef.selfTargetWhenNoFriendly&&cardDef.type==='CREATURE'?{kind:'MINION',instanceId:cardInHand.instanceId}:undefined;
  const chosenPair = cardDef.multiCreatureTargets?.opposingPair && effectiveTargets
    ? {
      friendly: effectiveTargets.find((ref) => findMinionOnBoard(draft, ref.instanceId)?.ownerId === action.playerId)!,
      enemy: effectiveTargets.find((ref) => findMinionOnBoard(draft, ref.instanceId)?.ownerId === getOpponentId(action.playerId))!,
    }
    : undefined;
  const targetEvent = {
    target: effectiveTarget ?? effectiveTargets?.[0],
    ...(effectiveTargets ? { targets: effectiveTargets } : {}),
  };
  const originalHandIds=new Set(player.hand.map(c=>c.instanceId));
  const doubled = playedCard.edenDoubleThroughTurn===draft.turnNumber && cardDef.type!=='CREATURE';
  const primaryEffects = (doubled?[...cardDef.effects,...cardDef.effects]:cardDef.effects).flatMap((effect): CardEffect[] => {
    if(effect.type==='BUFF_ALL_FRIENDLY_PER_SUPPLEMENTAL_COST'){const bonus=Math.floor(supplementalPaid/effect.units);return bonus?[{type:'BUFF_ALL_FRIENDLY',attack:bonus,health:bonus,temporary:true}]:[];}
    if(baseCardDef.id===gbrRedId(71)&&overheat&&effect.type==='AOE_ENEMY_MINIONS')return [{...effect,amount:3}];
    if (effect.type !== 'HEAL_HERO_PER_SUPPLEMENTAL_COST') return [effect];
    const heal = Math.floor(supplementalPaid / effect.units);
    return heal > 0 ? [{type:'HEAL_HERO',amount:heal}] : [];
  });
  if (miracle) primaryEffects.push(...(cardDef.w7MiracleEffects ?? []));
  if(w7Mode)primaryEffects.push(...w7Mode.effects);
  const resolvePlayedEffects = (sourceInstanceId: string): Set<string> => {

    const timeEffect=cardDef.effects.find(e=>e.type==='GRAY_TIME_WAVE');
    if(timeEffect?.type==='GRAY_TIME_WAVE'){
      timeAct(draft,action.playerId,cardDef,sourceInstanceId,events,timeEffect.action,xValue,action.timeMode,playedCard);
      if(doubled)timeAct(draft,action.playerId,cardDef,sourceInstanceId,events,timeEffect.action,xValue,action.timeMode,playedCard);
      return new Set();
    }
    if(cardDef.id===EMBER_EMPEROR){
      const sacrifices=new Set((effectiveTargets??[]).map(t=>t.instanceId));
      resolveDeaths(draft,events,sacrifices);
      return resolveEffects(draft,action.playerId,cardDef,sourceInstanceId,undefined,events,sacrifices.size);
    }
    if(cardDef.id===emberId(17)&&chosenPair){
      const m=findMinionOnBoard(draft,chosenPair.friendly.instanceId)?.minion;
      if(!m)return new Set();
      const atk=getEffectiveCreatureStats(draft,m).attack;
      resolveDeaths(draft,events,new Set([m.instanceId]));
      return resolveEffects(draft,action.playerId,cardDef,sourceInstanceId,chosenPair.enemy,events,atk);
    }
    const destroyed = resolveEffects(
      draft, action.playerId, cardDef, sourceInstanceId, effectiveTarget, events, xValue, cleanseMode
        ? [...primaryEffects, { type: 'REMOVE_CREATURE_STATUS', ...cleanseMode }]
        : primaryEffects, action.boardSlotPair?.startIndex??requestedSlot,undefined,undefined,
      action.boardSlotPair?.side==='BOTH'?undefined:action.boardSlotPair?.side,
    );
    const orderThreshold = cardDef.boardSlotPair?.ownerOrdersBelowDeckMinAttack;
    if (orderThreshold !== undefined) {
      const eligible = (effectiveTargets ?? []).filter(ref => {
        const minion = findMinionOnBoard(draft, ref.instanceId)?.minion;
        return minion && getEffectiveCreatureStats(draft, minion).attack >= orderThreshold;
      });
      if (eligible.length < 2) {
        if (eligible[0]) resolveEffects(draft, action.playerId, cardDef, sourceInstanceId, eligible[0], events, xValue, [{type:'PUT_CREATURE_UNDER_DECK'}]);
      } else {
        const owner = getOpponentId(action.playerId);
        draft.pendingBoardKeepChoice = {casterId:action.playerId, playerId:owner, sourceInstanceId,
          casterCardId:cardDef.id, limit:eligible.length, outcome:'BOTTOM_ORDER', opponentMustMaximize:true,
          eligibleInstanceIds:eligible.map(ref=>ref.instanceId)};
        draft.clock.turnRemainingMs = TURN_GUIDELINE_MS;
        syncActiveClockPlayer(draft);
      }
      return destroyed;
    }
    const multi = cardDef.multiCreatureTargets;
    if (multi?.opposingPair && chosenPair) {
      const pair = multi.opposingPair;
      const { friendly, enemy } = chosenPair;
      if (multi.damageEnemyFromHalfFriendlyHp) {
        const ally = findMinionOnBoard(draft,friendly.instanceId)?.minion;
        const amount = ally ? Math.floor(getEffectiveCreatureStats(draft,ally).health/2) : 0;
        if (amount > 0) applyDamage(draft,action.playerId,sourceInstanceId,cardDef.id,enemy,amount,events);
        return destroyed;
      }
      if (pair.duel) {
        const friend = findMinionOnBoard(draft, friendly.instanceId);
        const foe = findMinionOnBoard(draft, enemy.instanceId);
        if (!friend || !foe) return destroyed;
        const friendlyAttack = getEffectiveCreatureStats(draft, friend.minion).attack;
        const enemyAttack = getEffectiveCreatureStats(draft, foe.minion).attack;
        // Snapshot both attacks and apply both before cleaning up. These are spell
        // damage events, not declared attacks, and invoke no combat-only triggers.
        applyDamage(draft, action.playerId, sourceInstanceId, cardDef.id, enemy, friendlyAttack, events);
        applyDamage(draft, action.playerId, sourceInstanceId, cardDef.id, friendly, enemyAttack, events);
        return destroyed;
      }

      if (pair.sacrificeFriendly) {
        if (!findMinionOnBoard(draft, friendly.instanceId)) return destroyed;
        resolveDeaths(draft, events, new Set([friendly.instanceId]));
      }

      for (const [ref, effects] of [[friendly, pair.friendlyEffects], [enemy, pair.enemyEffects]] as const) {
        if (!effects || !findMinionOnBoard(draft, ref.instanceId)) continue;
        const sideDeaths = resolveEffects(draft, action.playerId, cardDef, sourceInstanceId, ref, events, xValue, effects);
        sideDeaths.forEach((id) => destroyed.add(id));
      }
    }
    const actionEventStart = events.length;
    if (multi?.coordinatedClash && effectiveTargets) {
      const combatants = effectiveTargets.flatMap(ref => {
        const minion=findMinionOnBoard(draft,ref.instanceId)?.minion;
        return minion ? [{minion,ref}] : [];
      });
      const defender = combatants.find(({minion})=>minion.ownerId!==action.playerId);
      const attackers = combatants.filter(({minion})=>minion.ownerId===action.playerId);
      if (!defender || !attackers.length) return destroyed;
      const retaliation=getEffectiveCreatureStats(draft,defender.minion).attack;
      for (const {minion,ref} of attackers) {
        const bonus = defender.minion.tapped ? findCardDef(minion.cardId)?.attackBuffAgainstTapped ?? 0 : 0;
        if (bonus) buffCreature(draft,minion,bonus,0,true,undefined,events);
        const attack=getEffectiveCreatureStats(draft,minion).attack;
        const dealt=applyDamage(draft,action.playerId,minion.instanceId,minion.cardId,defender.ref,attack,events,
          {piercing:hasKeyword(minion,'ARMOR_PIERCE',draft)});
        applyOnDamageStatuses(draft,action.playerId,minion,defender.ref,dealt,events);
        const taken=applyDamage(draft,defender.minion.ownerId,defender.minion.instanceId,defender.minion.cardId,ref,retaliation,events,
          {piercing:hasKeyword(defender.minion,'ARMOR_PIERCE',draft)});
        applyOnDamageStatuses(draft,defender.minion.ownerId,defender.minion,ref,taken,events);
      }
      resolveDeaths(draft,events);
      if (!findMinionOnBoard(draft,defender.minion.instanceId)) {
        for (const {minion} of attackers) {
          const survivor=findMinionOnBoard(draft,minion.instanceId)?.minion;
          if (survivor) buffCreature(draft,survivor,1,1,false,undefined,events);
        }
      }
      return destroyed;
    }
    if(cardDef.id==='million-year-014'&&effectiveTargets?.length===2){
      const first=findMinionOnBoard(draft,effectiveTargets[0].instanceId)?.minion;
      const second=findMinionOnBoard(draft,effectiveTargets[1].instanceId)?.minion;
      if(!first||!second)return destroyed;
      const a=getEffectiveCreatureStats(draft,first).attack,b=getEffectiveCreatureStats(draft,second).attack;
      const victims=a===b?[first,second]:[a<b?first:second];
      const start=events.length;
      resolveDeaths(draft,events,new Set(victims.map(m=>m.instanceId)));
      const died=new Set(events.slice(start).flatMap(e=>e.type==='MINION_DIED'?[e.instanceId]:[]));
      const total= victims.filter(m=>died.has(m.instanceId)).reduce((sum,m)=>sum+(findCardDef(m.cardId)?.cost??0),0);
      const count=Math.floor(total/4);
      if(count){
        const cards=Array.from({length:count},()=>({cardId:'million-year-token-ancient-dino-meat',instanceId:allocInstanceId(draft),createdToken:true as const}));
        const shuffled=shuffleWithRng([...player.deck,...cards],draft.rngState);
        draft.rngState=shuffled.nextState;player.deck=shuffled.items;
        player.hiddenZoneEpoch=(player.hiddenZoneEpoch??0)+1;
      }
      return destroyed;
    }
    if (multi?.sacrificeFirstForHalfBaseStats && effectiveTargets?.length === 2) {
      const [sacrificeRef, beneficiaryRef] = effectiveTargets;
      const tribute = findMinionOnBoard(draft, sacrificeRef.instanceId)?.minion;
      if (!tribute) return destroyed;
      const attack = Math.floor(tribute.baseAttack / 2);
      const health = Math.floor(tribute.baseHealth / 2);
      resolveDeaths(draft, events, new Set([tribute.instanceId]));
      const beneficiary = findMinionOnBoard(draft, beneficiaryRef.instanceId)?.minion;
      if (beneficiary) buffCreature(draft, beneficiary, attack, health, false, undefined, events);
      return destroyed;
    }
    if(cardDef.id==='w7-white-017'&&effectiveTargets?.length===2){
      const [ward,protector]=effectiveTargets;
      const protectedMinion=findMinionOnBoard(draft,ward.instanceId)?.minion;
      if(protectedMinion)protectedMinion.w7Burden={protectorId:protector.instanceId,remaining:5};
      return destroyed;
    }
    if (multi?.orderedRoles && effectiveTargets) {
      const [primary, optional] = effectiveTargets as OrderedCreatureSelection;
      const assignments = [[primary, multi.orderedRoles.primary], [optional, multi.orderedRoles.optional]] as const;
      for (const [ref, role] of assignments) {
        if (!ref) continue;
        const effects = resolveEffects(draft, action.playerId, cardDef, sourceInstanceId, ref, events, xValue, role.effects);
        effects.forEach((id) => destroyed.add(id));
      }
      return destroyed;
    }
    if (multi?.sacrificeAllSelected && effectiveTargets) {
      resolveDeaths(draft, events, new Set(effectiveTargets.map(ref=>ref.instanceId)));
    }
    const eachEffects = cardDef.boardSlotPair?.effects ?? (effectiveTargets?.length === 1 ? multi?.singleEffects ?? multi?.effects : multi?.effects);
    for (const target of eachEffects?.length ? effectiveTargets ?? [] : []) {
      const selectedDeaths = resolveEffects(
        draft, action.playerId, cardDef, sourceInstanceId, target, events, xValue,
        eachEffects,
      );
      selectedDeaths.forEach((id) => destroyed.add(id));
    }
    if(multi?.adjacentBonusArmor && (effectiveTargets?.length??0)>=2){
      const group=effectiveTargets!.flatMap(ref=>{
        const found=findMinionOnBoard(draft,ref.instanceId);
        return found?.ownerId===action.playerId?[found.minion]:[];
      }).sort((a,b)=>a.slotIndex-b.slotIndex);
      if(group.length===effectiveTargets!.length&&group.every((m,i)=>!i||m.slotIndex===group[i-1].slotIndex+1))
        for(const m of group)gainArmor(draft,action.playerId,{kind:'MINION',instanceId:m.instanceId},multi.adjacentBonusArmor,events);
    }
    const followup=multi?.afterResolution;
    if (followup && effectiveTargets) {
      const picked = new Set(effectiveTargets.map(ref=>ref.instanceId));
      if (followup.type === 'SELF_DAMAGE_PER_DESTROYED' || followup.type === 'GAIN_SCRAP_PER_DESTROYED') {
        resolveDeaths(draft,events,destroyed);
        destroyed.clear();
        const defeated=events.slice(actionEventStart).filter(event=>event.type==='MINION_DIED' && picked.has(event.instanceId)).length;
        if (defeated && followup.type === 'SELF_DAMAGE_PER_DESTROYED') applyDamage(draft,action.playerId,sourceInstanceId,cardDef.id,
          {kind:'HERO',playerId:action.playerId},defeated*followup.amount,events);
        else if (defeated) resolveEffects(draft,action.playerId,cardDef,sourceInstanceId,undefined,events,0,
          [{type:'GAIN_GRAVEYARD_RESOURCE',color:'YELLOW',amount:defeated*followup.amount}]);
      } else {
        const returned=events.slice(actionEventStart).filter(
          (event):event is Extract<GameEvent,{type:'CREATURE_BOUNCED'}> =>
            event.type==='CREATURE_BOUNCED' && !event.burned && picked.has(event.instanceId),
        );
        if (followup.type === 'GAIN_ARMOR_PER_RETURNED' && returned.length) {
          gainArmor(draft,action.playerId,{kind:'HERO',playerId:action.playerId},returned.length*followup.amount,events);
        }
        if (followup.type === 'DISCOUNT_EXISTING_HAND_PER_RETURNED' && returned.length) {
          for (const instance of player.hand) {
            if (!originalHandIds.has(instance.instanceId) ||
                !(getCardDef(instance.cardId).manaCost.colored[followup.color] ?? 0)) continue;
            instance.coloredManaDiscount={...instance.coloredManaDiscount,
              [followup.color]:(instance.coloredManaDiscount?.[followup.color]??0)+returned.length*followup.amount};
          }
        }
        if (followup.type === 'OWNER_DRAWS_IF_RETURNED') {
          for(const owner of ['player','ai'] as const) {
            if(returned.filter(event=>event.ownerId===owner).length>=followup.minReturned) drawCards(draft,owner,followup.count,events);
          }
        }
      }
    }
    if (multi?.afterEffects?.length) {
      const after = resolveEffects(draft, action.playerId, cardDef, sourceInstanceId, undefined, events, xValue, multi.afterEffects);
      after.forEach(id=>destroyed.add(id));
    }
    return destroyed;
  };

  if(cardDef.tofuCampaignRow===8&&!changeTofuPoints(player,-60))throw new Error('Insufficient resting tofu points');
  draft.stats.cardsPlayed[action.playerId] += 1;
  if(draft.activePlayer===action.playerId)player.timeCasts=(player.timeCasts??0)+1;

  const reserve=blueReserve(draft,action.playerId,cardDef);
  if(reserve&&player.field){
    const x=cardDef.maxManaX||cardDef.graveyardCardX||cardDef.id===FROST_AVATAR_RITUAL?0:effectiveXCost;
    const pool=midasPlayableMana(player,playedCard.instanceId);
    let taken=0;
    while(taken<reserve&&!canAffordManaCost({...pool,BLUE:pool.BLUE+taken},cardDef.manaCost,x))taken++;
    if(taken){player.field.gbrBlueReserve=reserve-taken;player.manaPool.BLUE+=taken;}
  }
  const manaBeforeMidasCargo = {...player.manaPool};
  const crownsBefore=player.midasCrownGrants??[];
  const manaSpent = spendPlayerMana(
    draft,
    action.playerId,
    cardDef.manaCost,
    cardDef.maxManaX || cardDef.graveyardCardX || cardDef.id===FROST_AVATAR_RITUAL ? 0 : effectiveXCost,
    events,
    playedCard.instanceId,
  );

  if((manaBeforeMidasCargo.YELLOW-player.manaPool.YELLOW)>0)player.midasYellowManaPaid=(player.midasYellowManaPaid??0)+(manaBeforeMidasCargo.YELLOW-player.manaPool.YELLOW);
  if(player.imperialDiscounts?.length)player.imperialDiscounts=player.imperialDiscounts.slice(1);
  if (cardDef.selfClockCostMs && cardDef.selfClockCostMs > 0) {
    spendGrayCardTime(draft,action.playerId,cardDef.selfClockCostMs,events,true);
  }

  events.push({
    id: allocEventId(draft),
    type: 'CARD_PLAYED',
    playerId: action.playerId,
    instanceId: playedCard.instanceId,
    cardId: cardDef.id,
    manaSpent,
    ...targetEvent,
  });

  let destroyMarked: Set<string> | undefined;

  if (cardDef.type === 'CREATURE') {
    const titan = cardDef.keywords.includes('TITAN');
    const slotIndex = titan ? (requestedSlot ?? chooseFreeBoardSlot(player) ??
      player.board.findIndex((_, i) => isBoardSlotOpen(player, i) && chooseTitanLockSlot(player, i) !== undefined)) :
      chooseFreeBoardSlot(player, requestedSlot)!;
    const overwritten = titan && !edenBlocksCard(draft,action.playerId,cardDef.id) ? player.board[slotIndex] : undefined;
    if (overwritten) {
      const death = new Set([overwritten.instanceId]);
      player.titanReservedSlot = slotIndex;
      resolveDeaths(draft,events,death,undefined,death);
      delete player.titanReservedSlot;
    }
    const minion = placeMinionInSlot(
      draft,
      action.playerId,
      cardDef.id === ERESA_DAY && draft.timeOfDay === 'NIGHT' ? getCardDef(ERESA_NIGHT)
        : cardDef.id===EVANGELINE && draft.timeOfDay==='DAY' ? getCardDef(EVANGELINE_DAY) : cardDef,
      playedCard.instanceId,
      slotIndex,
      { bonusAttack: playedCard.handAttackBonus, bonusHealth:playedCard.handHealthBonus, isToken:!cardDef.collectible||playedCard.createdToken===true, startingHealthPenalty: playedCard.handHealthPenalty, midasCoatingCost:playedCard.midasCoatingCost, coloredManaDiscount: playedCard.coloredManaDiscount, fixedManaPip:playedCard.fixedManaPip,coreWhiteGenericCost:playedCard.coreWhiteGenericCost, soulHarvestSpent:playedCard.soulHarvestSpent,myrEgg:playedCard.myrEgg,myrHatch:playedCard.myrHatch },
      events,
    );

    if(playedCard.hiddenDeckBloodMarks&&player.board[slotIndex]===minion)
      applyStatus(draft,getOpponentId(action.playerId),{kind:'MINION',instanceId:minion.instanceId},'bloodMark',playedCard.hiddenDeckBloodMarks,events);
    if(playedCard.diveBonusUsed)minion.diveBonusUsed=true;
    if (playedCard.activatedUseCount !== undefined) minion.activatedUseCount = playedCard.activatedUseCount;
    if(playedCard.grayV2LuckWins!==undefined)minion.grayV2LuckWins=playedCard.grayV2LuckWins;
    if(playedCard.grayV2LuckFailures!==undefined)minion.grayV2LuckFailures=playedCard.grayV2LuckFailures;
    if(playedCard.grayV2CatScent)minion.grayV2CatScent=true;
    if(playedCard.grayV2AfkUses!==undefined)minion.grayV2AfkUses=playedCard.grayV2AfkUses;
    if(playedCard.grayV2BrideMask!==undefined)minion.grayV2BrideMask=playedCard.grayV2BrideMask;
    if(playedCard.gbrXinglingMask!==undefined)minion.gbrXinglingMask=playedCard.gbrXinglingMask;
    if(playedCard.gbrXinglingUsedTurn!==undefined)minion.gbrXinglingUsedTurn=playedCard.gbrXinglingUsedTurn;

    const hasEtbEffects = (cardDef.keywords.includes('ETB') || harvestEffects !== undefined) &&
      (cardDef.effects.length > 0 || cardDef.multiCreatureTargets !== undefined || (cardDef.w7OathCast!==undefined&&action.castMode==="w7-oath"));
    const canResolveTargetedEtb =
      cardDef.targetRequirement === 'NONE' ||
      (cardDef.selfTargetWhenNoFriendly&&effectiveTarget!==undefined) ||
      (playCheck.requiresTarget && (effectiveTarget !== undefined || effectiveTargets !== undefined));

    if (!edenBlocksCard(draft,action.playerId,cardDef.id) && hasEtbEffects && canResolveTargetedEtb && (!cardDef.etbCenterOnly || isCenterSlot(slotIndex))) {
      events.push({
        id: allocEventId(draft),
        type: 'BATTLECRY_TRIGGERED',
        playerId: action.playerId,
        sourceInstanceId: minion.instanceId,
        cardId: cardDef.id,
        ...targetEvent,
      });

      if(cardDef.w7OathCast&&action.castMode==='w7-oath'&&player.board[slotIndex]===minion)
        startW7Oath(draft,minion,cardDef.w7OathCast.kind,cardDef.w7OathCast.reward);
      destroyMarked = resolvePlayedEffects(minion.instanceId);
    }
  } else if (cardDef.type === 'ALTAR') {
    if(cardDef.id==='dec13-midas-034'){
      const mine=player.altars?.findIndex(a=>a?.cardId===MIDAS_MINE_ID)??-1;
      if(mine<0)throw new Error('Midas Crown requires Gold Mine');
      const old=player.altars![mine]!;
      player.altars![mine]=playedCard;addCardToGraveyard(draft,action.playerId,old,events,true);delete player.midasRebel;
    }else if (!placeAltar(player,playedCard,(cardDef.id==='ccr-yellow-035'||[60,85].includes(cardDef.tofuCampaignRow??0))?{remaining:3}:undefined)) throw new Error('Altar is full');
    events.push({id:allocEventId(draft),type:'SPELL_CAST',playerId:action.playerId,
      instanceId:playedCard.instanceId,cardId:cardDef.id,...targetEvent});
    destroyMarked=resolvePlayedEffects(playedCard.instanceId);
  } else if (cardDef.type === 'FIELD') {
    const oldField = player.field;
    if (oldField) {
      leaveFrostAcademy(draft,action.playerId,oldField,events);
      player.field=null;
      emberFieldLeaves(draft,action.playerId,oldField,events);
      const oldDef = findCardDef(oldField.cardId);
      if (oldDef) {
        addCardToGraveyard(
          draft,
          action.playerId,
          { instanceId: oldField.instanceId, cardId: oldField.cardId },
          events,
          oldDef.collectible,
        );
      }
    }

    const field: FieldInstance = {
      instanceId: playedCard.instanceId,
      cardId: cardDef.id,
      ownerId: action.playerId,
      biome: cardDef.fieldBiome ?? 'STONE',
      ...(cardDef.id === CANOPY_ID && {canopyInfection:playedCard.infection ?? 0}),
      tapped: false,
      activatedUsedThisTurn: false,
    };
    player.field = field;
    delete player.myrDiscount;

    enterFrostAcademy(draft,action.playerId,events);
    draft.lastFieldPlayedBy = action.playerId;

    events.push({
      id: allocEventId(draft),
      type: 'FIELD_PLAYED',
      playerId: action.playerId,
      instanceId: field.instanceId,
      cardId: field.cardId,
      biome: field.biome,
      ...(oldField ? { replacedCardId: oldField.cardId } : {}),
    });

    if (cardDef.effects.length > 0 || cardDef.multiCreatureTargets) {
      destroyMarked = resolvePlayedEffects(field.instanceId);
    }
  } else {
    if (!cardDef.effects.some(e=>e.type==='HYDRA_GRAVE_DAMAGE')) events.push({
      id: allocEventId(draft),
      type: 'SPELL_CAST',
      playerId: action.playerId,
      instanceId: playedCard.instanceId,
      cardId: cardDef.id,
      ...targetEvent,
    });

    if(cardDef.id!=='dec13-midas-019')destroyMarked = resolvePlayedEffects(playedCard.instanceId);

    if (playedCard.soulHarvestSpent) {
      recordPermanentExile(draft, action.playerId, playedCard);
    } else if(cardDef.id==='dec13-midas-024'){
      tradeMidasCard(draft,action.playerId,playedCard);
    }else if((cardDef.id==='dec13-midas-022'||cardDef.id==='dec13-midas-023')&&draft.pendingBoardKeepChoice){
      draft.pendingBoardKeepChoice.midasPaidCard=playedCard;
      draft.pendingBoardKeepChoice.midasSpentMana=Object.fromEntries(
        MANA_COLOR_ORDER.map(color=>[color,manaBeforeMidasCargo[color]-player.manaPool[color]]));
      draft.pendingBoardKeepChoice.midasCrownPaid=crownsBefore.map(grant=>({
        ...grant,remaining:grant.remaining-(player.midasCrownGrants?.find(g=>g.id===grant.id)?.remaining??0),
      })).filter(grant=>grant.remaining>0);
    }else if(cardDef.id===timeId(1)||cardDef.id===timeId(13)){
      // Time wave owns phase and grave lifecycle for the same physical spell.
    }else if(cardDef.id===EMBER_ECLIPSE){
      draft.permanentExileCount=(draft.permanentExileCount??0)+1;
    }else if (cardDef.storeBlueManaOnFirstCast && !playedCard.storedBlueMana) {
      player.hand.splice(handIndex,0,{...playedCard,storedBlueMana:true});
    } else {
      const {storedBlueMana: _stored, ...discarded} = playedCard;
      addCardToGraveyard(draft, action.playerId, cardDef.id===SPIRIT_POT && !discarded.soulHarvestRecasts
        ? {...discarded,potBuriedWithoutCast:false} : discarded, events, cardDef.collectible);
      if(cardDef.id==='dec13-midas-019')destroyMarked=resolvePlayedEffects(playedCard.instanceId);
    }
  }

  midasCampaignSpellCast(draft,action.playerId,cardDef,events,playedCard.instanceId);
  if(action.overheat)emberOverheatEffects(draft,action.playerId,cardDef,playedCard.instanceId,events,effectiveTarget);
  resolveDeaths(draft, events, destroyMarked);
  checkHeroDeath(draft, events);
  checkClockExpiration(draft, events);

  if (draft.phase === 'PLAYING' && draft.turnStep === 'COMBAT_TRICKS' && !draft.pendingDrawHandChoice && !draft.pendingBoardKeepChoice) {
    advanceCombatTricksAfterInstant(draft, action.playerId, events);
  }

  return { state: draft, events };
}

/** Use the ordinary cast pipeline for timing, costs, and the chosen slot. */
function handleCastSoulHarvest(
  state: GameState, action: Extract<GameAction, { type:'CAST_SOUL_HARVEST' }>,
): {state:GameState; events:GameEvent[]} {
  const slot = action.slotIndex;
  if (!canCastSoulHarvest(state, action.playerId, action.instanceId, slot)) {
    throw new Error('Soul Harvest cannot be cast from this zone, timing, or cost');
  }
  const owner = state.players[action.playerId];
  const index = owner.graveyard.findIndex(card => card.instanceId === action.instanceId);
  const card = owner.graveyard[index]!;
  const draft = cloneGameState(state);
  const player = draft.players[action.playerId];
  const def=getCardDef(card.cardId);
  if(def.corpsecraftRecast){
    draft.pendingBoardKeepChoice={playerId:action.playerId,casterId:action.playerId,sourceInstanceId:card.instanceId,
      casterCardId:card.cardId,outcome:'CORPSE_RECAST',limit:fifteenGraveCandidates(draft,action.playerId,'CORPSE_RECAST',card.instanceId).length,
      graveCost:def.corpsecraftRecast};
    syncActiveClockPlayer(draft);
    return {state:draft,events:[]};
  }
  player.graveyard.splice(index, 1);
  if(def.id===GIANT_PANSA){
    player.hand.push({cardId:card.cardId,instanceId:card.instanceId,createdToken:true,
      ...(card.coloredManaDiscount&&{coloredManaDiscount:card.coloredManaDiscount})});
    const removed:GameEvent={id:allocEventId(draft),type:'GRAVEYARD_UPDATED',playerId:action.playerId,
      count:player.graveyard.length,removedCardIds:[card.cardId]};
    const out=handlePlayCard(draft,{type:'PLAY_CARD',playerId:action.playerId,instanceId:card.instanceId,slotIndex:slot});
    return {state:out.state,events:[removed,...out.events]};
  }
  const recasts=(card.soulHarvestRecasts??0)+1;
  const cleanCard: CardInstance = { instanceId:card.instanceId, cardId:card.cardId,
    ...(recasts>=harvestCastLimit(card.cardId) ? {soulHarvestSpent:true} : {soulHarvestRecasts:recasts}),
    ...(card.potBuriedWithoutCast && {potBuriedWithoutCast:true}),
    ...(card.createdToken && {createdToken:true}) };
  const removed: GameEvent = {id:allocEventId(draft),type:'GRAVEYARD_UPDATED',playerId:action.playerId,
    count:player.graveyard.length,removedCardIds:[card.cardId]};
  if(def.soulHarvestEffectOnly){
    const events:GameEvent[]=[removed];
    recordPermanentExile(draft,action.playerId,cleanCard,false);
    events.push({id:allocEventId(draft),type:'SPELL_CAST',playerId:action.playerId,instanceId:card.instanceId,cardId:card.cardId});
    const lethal=resolveEffects(draft,action.playerId,def,card.instanceId,undefined,events,0,def.soulHarvestEffects??[]);
    resolveDeaths(draft,events,lethal);checkHeroDeath(draft,events);
    return {state:draft,events};
  }
  if(def.id===PUPPETEER){
    const events:GameEvent[]=[removed];
    spendSupplementalResource(draft,action.playerId,'BLACK',3,events);
    recordPermanentExile(draft,action.playerId,cleanCard);
    events.push({id:allocEventId(draft),type:'SPELL_CAST',playerId:action.playerId,instanceId:card.instanceId,cardId:card.cardId});
    resolveEffects(draft,action.playerId,def,card.instanceId,undefined,events,0,
      [{type:'SUMMON_TOKEN',tokenCardId:GRAVE_SKELETON,count:1}]);
    return {state:draft,events};
  }
  player.hand.push(cleanCard);
  const result = handlePlayCard(draft,{type:'PLAY_CARD',playerId:action.playerId,instanceId:action.instanceId,slotIndex:slot});
  return {state:result.state, events:[removed,...result.events]};
}

function handleActivateAbility(
  state: GameState,
  action: Extract<GameAction, { type: 'ACTIVATE_ABILITY' }>,
): { state: GameState; events: GameEvent[] } {
  const xValue = action.xValue ?? 0;
  const check = canActivateAbility(
    state,
    action.playerId,
    action.sourceKind,
    action.instanceId,
    action.abilityId,
    xValue,
    action.paymentMode,
  );
  if (!check.valid) {
    throw new Error(check.reason ?? 'Illegal ACTIVATE_ABILITY action');
  }

  const player = state.players[action.playerId];
  const source =
    action.sourceKind === 'MINION'
      ? player.board.find((m) => m?.instanceId === action.instanceId)!
      : player.field!;

  const cardDef = getCardDef(source.cardId);
  const ability = [cardDef.activatedAbility,cardDef.secondaryActivatedAbility].find(a=>a?.id===action.abilityId)!;
  if(cardDef.id===GBR_TOWER&&xValue<1)throw new Error('Choose at least 1 Blue mana');
  if(cardDef.id==='w7-white-030'&&(!Number.isInteger(xValue)||xValue<1||xValue>3||action.target?.kind!=='MINION'||(findMinionOnBoard(state,action.target.instanceId)?.minion.w7Sin??0)<xValue))throw new Error('Invalid Judgment tier');
  if(cardDef.id===EMBER_EMPEROR&&xValue===0)throw new Error('Choose an Imperial Command');
  if(cardDef.id===LEVIATHAN_ID&&!canUseLeviathanMask(xValue,action.sourceKind==='MINION'?source as import('./types').MinionInstance:undefined))throw new Error('Choose the correct number of Leviathan spells for your depth');
  if (cardDef.whiteAurelia && xValue<1) throw new Error('Choose at least one crest to swap');
  const paymentOption = ability.paymentOptions?.find(option=>option.mode===action.paymentMode);
  if (ability.paymentOptions && (!paymentOption || action.xValue !== undefined || action.target !== undefined)) {
    throw new Error('Choose exactly one activation payment option');
  }
  const validTargets = getValidAbilityTargets(state,action.playerId,ability,action.instanceId);

  if (check.requiresTarget) {
    if (!action.target || !isTargetInList(validTargets, action.target)) {
      throw new Error(`Invalid or missing target for ability "${ability.id}"`);
    }
  }

  const draft = cloneGameState(state);
  const events: GameEvent[] = [];
  if(ability.corpsecraft) {
    draft.pendingBoardKeepChoice={casterId:action.playerId,playerId:action.playerId,sourceInstanceId:action.instanceId,
      casterCardId:cardDef.id,outcome:'CORPSECRAFT',graveCost:ability.corpsecraft,corpsecraftAbilityId:ability.id,
      limit:batchNineGraveCards(draft,action.playerId,'CORPSECRAFT').length};
    syncActiveClockPlayer(draft);
    return {state:draft,events};
  }
  const draftPlayer = draft.players[action.playerId];
  const draftMinion =
    action.sourceKind === 'MINION'
      ? draftPlayer.board.find((m) => m?.instanceId === action.instanceId)!
      : undefined;
  const draftField =
    action.sourceKind === 'FIELD' ? draftPlayer.field! : undefined;
  const draftSource = (draftMinion ?? draftField)!;

  const effectiveXCost = cardDef.id===GBR_TOWER?xValue:getEffectiveXCost(draft, cardDef, cardDef.id===LEVIATHAN_ID?0:xValue);
  if (paymentOption?.mode === 'MAX_MANA') {
    resolveEffects(draft,action.playerId,cardDef,draftSource.instanceId,undefined,events,0,
      [{type:'MODIFY_COLOR_MAX_MANA',color:paymentOption.color,amount:-paymentOption.amount}]);
  } else if (paymentOption) {
    spendPlayerMana(draft,action.playerId,{colored:{[paymentOption.color]:paymentOption.amount},generic:0},0,events);
  } else {
    spendPlayerMana(draft, action.playerId, getFrostAbilityCost(ability,draftSource) || (draft.timeOfDay === 'NIGHT' && ability.nightCost) || ability.cost, effectiveXCost, events);
  }
  const hpBeforeAbilityPayment=draftPlayer.hero.hp;
  if (ability.heroHpCost) emberLoseHP(draft,action.playerId,ability.heroHpCost,events);
  const abilityHpPaid=hpBeforeAbilityPayment-draftPlayer.hero.hp;
  if (draftField && ability.ownerTurnCooldown) draftField.ownerTurnAbilityCooldown = ability.ownerTurnCooldown;
  if (ability.usesPerInstance !== undefined||cardDef.id==='black-v2-125') draftSource.activatedUseCount = (draftSource.activatedUseCount ?? 0)+1;
  if (cardDef.id==='dec12-black-033')draftPlayer.doomActivations=(draftPlayer.doomActivations??0)+1;
  if (ability.graveResourceCost) spendSupplementalResource(draft,action.playerId,ability.graveResourceCost.color,cardDef.id==='black-v2-125'?blackNecropolisCost(source.activatedUseCount):emberAbilityFlame(draft,action.playerId,cardDef.id,ability.graveResourceCost.amount),events);

  // Cooking must resolve its burnt-menu mishap before the chef taps.
  const cooking = ability.tapSelf && draftMinion && ability.effects[0]?.type === 'COOK_RANDOM_MEAT'
    ? ability.effects[0]
    : undefined;
  if (cooking) {
    resolveEffects(draft, action.playerId, cardDef, draftSource.instanceId, undefined, events, 0, [cooking]);
  }

  let tapAfterActivation=ability.tapSelf;
  if(cardDef.whiteAurelia&&draftMinion){
    tapAfterActivation=((draftMinion.whiteAureliaMask??0)&xValue)!==0;
    if(!tapAfterActivation)draftMinion.edenAureliaSurrenderTurn=draft.turnNumber;
  }
  if (draftField && ability.fieldUsesPerTurn!==undefined) {
    const used=(draftPlayer.fieldAbilityUsesThisTurn?.[ability.id]??0)+1;
    draftPlayer.fieldAbilityUsesThisTurn={...draftPlayer.fieldAbilityUsesThisTurn,[ability.id]:used};
    tapAfterActivation=ability.tapSelf && used>=canopyFieldLimit(draftField,ability.fieldUsesPerTurn);
  }
  if (tapAfterActivation) {
    if (draftMinion&&declareCoreWhiteWatchedAction(draft,action.playerId,draftMinion.instanceId,events)){
      resolveDeaths(draft,events);checkHeroDeath(draft,events);
      if(draft.phase==='GAME_OVER'||!findMinionOnBoard(draft,draftMinion.instanceId))return {state:draft,events};
    }
    if (draftMinion) {
      setCreatureTapped(draft, action.playerId, draftMinion, true, events);
    } else if (draftField) {
      draftField.tapped = true;
    }
  }
  if ((cardDef.id===FROST_QINGLING||cardDef.id==='aqua_shifter')&&draftMinion) {
    draftMinion.frostAbilityUses=(draftMinion.frostAbilityTurn===draft.turnNumber?(draftMinion.frostAbilityUses??0):0)+1;
    draftMinion.frostAbilityTurn=draft.turnNumber;
  }
  if (ability.oncePerTurn) {
    draftSource.activatedUsedThisTurn = true;
  }

  if(cardDef.id===LEVIATHAN_ID&&draftMinion?.diveState)draftMinion.leviathanDiveUsed=true;
  const effectiveTarget = check.requiresTarget ? action.target : undefined;

  events.push({
    id: allocEventId(draft),
    type: 'ABILITY_ACTIVATED',
    playerId: action.playerId,
    sourceKind: action.sourceKind,
    instanceId: draftSource.instanceId,
    cardId: draftSource.cardId,
    abilityId: ability.id,
    xValue: ability.cost.hasX ? xValue : undefined,
    target: effectiveTarget,
  });

  if(action.sourceKind==='MINION'){const command=findMinionOnBoard(draft,draftSource.instanceId)?.minion;if(command)command.grayV2CommandTurn=draft.turnNumber;}
  const manorMarker:Extract<GameEvent,{type:'VAMPIRE_MANOR_RESOLVED'}>|undefined=
    action.sourceKind==='FIELD'&&cardDef.id==='dec12-black-051'&&(ability.id==='manor-valerian'||ability.id==='manor-evangeline')
      ?{id:allocEventId(draft),type:'VAMPIRE_MANOR_RESOLVED',playerId:action.playerId,cardId:cardDef.id,
         instanceId:draftSource.instanceId,choice:ability.id==='manor-valerian'?'valerian':'evangeline',
         hpPaid:abilityHpPaid,summonSlots:[],rewardCount:0}:undefined;
  if(manorMarker)events.push(manorMarker);
  const beforeManorEffects=events.length;
  const destroyMarked = resolveEffects(
    draft,
    action.playerId,
    cardDef,
    draftSource.instanceId,
    effectiveTarget,
    events,
    xValue,
    paymentOption?.effects ?? (cooking ? ability.effects.slice(1) : ability.effects),
  );

  if(manorMarker){
    const token=manorMarker.choice==='valerian'?'manor-v2-058':'manor-v2-059';
    manorMarker.summonSlots=events.slice(beforeManorEffects)
      .flatMap(e=>e.type==='MINION_SUMMONED'&&e.playerId===action.playerId&&e.cardId===token?[e.slotIndex]:[]);
  }

  resolveDeaths(draft, events, destroyMarked);
  checkHeroDeath(draft, events);
  checkClockExpiration(draft, events);

  return { state: draft, events };
}

function handleUseGraveyardResource(
  state: GameState,
  action: Extract<GameAction, { type: 'USE_GRAVEYARD_RESOURCE' }>,
): { state: GameState; events: GameEvent[] } {
  const check = canUseGraveyardResource(state, action.playerId, action.color);
  if (!check.valid) {
    throw new Error(check.reason ?? 'Cannot use graveyard resource');
  }

  const meta = getResourceMeta(action.color);
  const validTargets = getValidGraveyardResourceTargets(state, action.playerId, action.color);

  if (check.requiresTarget) {
    if (!action.target || !isTargetInList(validTargets, action.target)) {
      throw new Error(`Invalid or missing target for resource "${meta.id}"`);
    }
  }

  const draft = cloneGameState(state);
  const events: GameEvent[] = [];
  const player = draft.players[action.playerId];
  const effectiveTarget = check.requiresTarget ? action.target : undefined;

  player.resources[action.color] -= check.effectiveCost;
  if(action.color==='GREEN')noteAmber(draft,action.playerId,check.effectiveCost,events);
  if (action.color === 'RED' && effectiveTarget?.kind === 'HERO') player.flameHeroTargetedThisTurn = true;
  player.resourceUsesThisTurn[action.color] =
    (player.resourceUsesThisTurn[action.color] ?? 0) + 1;

  events.push({
    id: allocEventId(draft),
    type: 'RESOURCE_USED',
    playerId: action.playerId,
    color: action.color,
    costPaid: check.effectiveCost,
    remaining: player.resources[action.color],
    usesThisTurn: player.resourceUsesThisTurn[action.color],
    target: effectiveTarget,
  });

  if(action.color==='WHITE'&&check.effectiveCost>0)breakCoreWhitePacts(draft,action.playerId,'LIGHT',events);
  switch (action.color) {
    case 'YELLOW': {
      gainArmor(
        draft,
        action.playerId,
        { kind: 'HERO', playerId: action.playerId },
        2 + check.bonusAmount,
        events,
      );
      break;
    }
    case 'GREEN': {
      if (hasHydraQueenAura(draft,action.playerId)) {
        const slot=chooseFreeBoardSlot(player);
        if(slot!==undefined) placeMinionInSlot(draft,action.playerId,getCardDef(ONE_HEADED_HYDRA),
          allocInstanceId(draft),slot,{isToken:true},events);
        else{const candidates=hydraAuraCandidates(draft,action.playerId);if(candidates.length){const roll=nextInt(draft.rngState,candidates.length);draft.rngState=roll.nextState;buffCreature(draft,candidates[roll.value]!,1,1,false,undefined,events);}}
        break;
      }
      if (effectiveTarget && effectiveTarget.kind === 'MINION') {
        const targetMinion = player.board.find(
          (m) => m?.instanceId === effectiveTarget.instanceId,
        );
        if (targetMinion) {
          buffCreature(
            draft,
            targetMinion,
            1 + check.bonusAmount,
            0,
            false,
            undefined,
            events,
          );
        }
      }
      break;
    }
    case 'BLUE': {
      if (waterDropAppliesWet(draft,action.playerId) && effectiveTarget?.kind === 'MINION') {
        applyStatus(draft,action.playerId,effectiveTarget,'wet',1,events);
        break;
      }
      if (effectiveTarget && effectiveTarget.kind === 'MINION') {
        const targetMinion = player.board.find(
          (m) => m?.instanceId === effectiveTarget.instanceId,
        );
        if (targetMinion) {
          buffCreature(
            draft,
            targetMinion,
            0,
            1 + check.bonusAmount,
            false,
            undefined,
            events,
          );
        }
      }
      break;
    }
    case 'RED': {
      if (effectiveTarget && flameAppliesBurn(draft, action.playerId)) {
        applyStatus(draft, action.playerId, effectiveTarget, 'burn', 1, events);
      } else if (effectiveTarget) {
        applyDamage(
          draft,
          action.playerId,
          undefined,
          undefined,
          effectiveTarget,
          1 + check.bonusAmount + (effectiveTarget.kind==='MINION'?getBoardMinions(player).filter(m=>m.cardId===gbrRedId(92)&&!m.myrSeal&&m.health>0).length:0),
          events,
        );
      }
      break;
    }
    case 'BLACK': {
      if(player.manorBloodContract){if(effectiveTarget)applyStatus(draft,action.playerId,effectiveTarget,'bloodMark',1,events);break;}
      drawCards(draft, action.playerId, 1, events,0,"RESOURCE");
      applyDamage(
        draft,
        action.playerId,
        undefined,
        undefined,
        { kind: 'HERO', playerId: action.playerId },
        2,
        events,
      );
      break;
    }
    case 'WHITE': {
      healTarget(
        draft,
        action.playerId,
        undefined,
        { kind: 'HERO', playerId: action.playerId },
        2 + check.bonusAmount,
        events,
      );
      break;
    }
    case 'GRAY': {
      const addedMs = (10 + check.bonusAmount * 5) * 1000;
      draft.clock.remainingMs[action.playerId] += addedMs;
      emitClockUpdated(draft, events);
      break;
    }
  }

  resolveDeaths(draft, events);
  checkHeroDeath(draft, events);

  return { state: draft, events };
}

function handleTickClock(
  state: GameState,
  action: Extract<GameAction, { type: 'TICK_CLOCK' }>,
): { state: GameState; events: GameEvent[] } {
  if (
    state.phase !== 'PLAYING' ||
    !state.clock.activeClockPlayer ||
    !Number.isFinite(action.deltaMs) ||
    action.deltaMs <= 0
  ) {
    return { state: cloneGameState(state), events: [] };
  }

  let draft = cloneGameState(state);
  const events: GameEvent[] = [];
  const clockPlayer = draft.clock.activeClockPlayer!;

  draft.clock.remainingMs[clockPlayer] = Math.max(
    0,
    draft.clock.remainingMs[clockPlayer] - action.deltaMs,
  );
  draft.clock.turnRemainingMs = Math.max(0, draft.clock.turnRemainingMs - action.deltaMs);

  const { expired, flame } = advanceHandBurnClock(draft, action.deltaMs);
  timeTick(draft,draft.activePlayer,events);
  if (expired) {
    // Never reveal which hidden card was removed, even to the player receiving the public event.
    const ownerId = draft.activePlayer;
    events.push({ id: allocEventId(draft), type: 'HAND_BURN_EXPIRED', playerId: ownerId, count: expired });
    if (flame) {
      const newTotal = draft.players[ownerId].resources.RED += flame;
      events.push({ id: allocEventId(draft), type: 'RESOURCE_GAINED', playerId: ownerId, color: 'RED', amount: flame, newTotal });
    }
  }

  // Real-time Burn on both boards; use the actual turn, not temporary combat priority.
  if (!draft.pendingBoardKeepChoice) {
    resolveBurnTick(draft, draft.activePlayer, action.deltaMs, events);
    resolveDeaths(draft, events);
    checkHeroDeath(draft, events);
  }

  if ((draft as GameState).phase === 'GAME_OVER') {
    return { state: draft, events };
  }

  checkClockExpiration(draft, events);
  if ((draft as GameState).phase === 'GAME_OVER') {
    return { state: draft, events };
  }

  emitClockUpdated(draft, events);

  // A timed hand mark can remove the last excess card while the chooser is open.
  if (draft.pendingDrawHandChoice?.destination === 'END_TURN_DISCARD' &&
      endTurnDiscardCount(draft, draft.pendingDrawHandChoice.playerId) === 0) {
    const settled = resolveDrawHandChoiceOnTimeout(draft);
    return {state:settled.state, events:[...events, ...settled.events]};
  }

  if (draft.clock.turnRemainingMs <= 0) {
    const settled = resolveMandatoryChoiceCoreOnTimeout(draft);
    draft = settled.state;
    events.push(...settled.events);
    resumeGrayV2OwlDraw(draft,events);
    if (draft.pendingBoardKeepChoice?.outcome==='GRAY_V2_OWL'||draft.pendingBoardKeepChoice?.outcome==='GRAY_PHASE_SLOT'||draft.pendingBoardKeepChoice?.outcome==='W7_BUFF'||draft.pendingBoardKeepChoice?.outcome==='W7_RETURN') {
      draft.clock.turnRemainingMs=TURN_GUIDELINE_MS;
      emitClockUpdated(draft,events);
      return {state:draft,events};
    }
    if (draft.phase !== 'PLAYING' || draft.clock.activeClockPlayer !== clockPlayer) {
      return { state: draft, events };
    }
    draft.clock.turnRemainingMs = TURN_GUIDELINE_MS;
    let advanced: { state: GameState; events: GameEvent[] };

    switch (draft.turnStep) {
      case 'MANA_PICK': {
        const active = draft.players[draft.activePlayer];
        const fallbackColor = active.deckColors[0] ?? active.hero.color;
        advanced = handlePickTurnMana(draft, {
          type: 'PICK_TURN_MANA',
          playerId: draft.activePlayer,
          color: fallbackColor,
        });
        break;
      }
      case 'MAIN_1':
      case 'MAIN_2': {
        advanced = handleEndTurn(draft, {
          type: 'END_TURN',
          playerId: draft.activePlayer,
        }, false);
        break;
      }
      case 'DECLARE_ATTACKERS': {
        advanced = handleConfirmAttackers(draft, {
          type: 'CONFIRM_ATTACKERS',
          playerId: draft.activePlayer,
          attackerInstanceIds: [],
        });
        break;
      }
      case 'DECLARE_BLOCKERS': {
        advanced = handleConfirmBlockers(draft, {
          type: 'CONFIRM_BLOCKERS',
          playerId: draft.combat!.defendingPlayer,
          assignments: {},
        });
        break;
      }
      case 'COMBAT_TRICKS': {
        advanced = handlePassCombatTricks(draft, {
          type: 'PASS_COMBAT_TRICKS',
          playerId: draft.combat!.priorityPlayer,
        });
        break;
      }
    }

    advanced.state.clock.turnRemainingMs = TURN_GUIDELINE_MS;
    syncActiveClockPlayer(advanced.state);
    return {
      state: advanced.state,
      events: [...events, ...advanced.events],
    };
  }

  return { state: draft, events };
}

function handleEndTurn(
  state: GameState,
  action: Extract<GameAction, { type: 'END_TURN' }>,
  manuallyEnded = true,
): { state: GameState; events: GameEvent[] } {
  if (state.phase !== 'PLAYING') {
    throw new Error(`Cannot end turn during phase "${state.phase}"`);
  }
  if (state.activePlayer !== action.playerId) {
    throw new Error(
      `Cannot end turn: active player is "${state.activePlayer}", not "${action.playerId}"`,
    );
  }
  if (state.turnStep !== 'MAIN_1' && state.turnStep !== 'MAIN_2') {
    throw new Error(`Cannot end turn during step "${state.turnStep}"`);
  }

  const draft = cloneGameState(state);
  const events: GameEvent[] = [];

  finishGrayV2Afk(draft,action.playerId,manuallyEnded,events);
  resolveGrayBrideEndTurn(draft,action.playerId,events);
  if(draft.winner)return {state:draft,events};

  // 1. Poison countdown & End-of-Turn Field triggers for active player
  resolveWhiteEndTurn(draft,events);
  resolveDarkChainsEndTurn(draft,action.playerId,events);
  const poisonLethalIds = resolveEndOfTurnPoison(draft, action.playerId, events);
  resolveStatusEndOfTurn(draft, action.playerId, events);
  triggerEndOfTurnFields(draft, action.playerId, events);
  tagEndTurnBloodMarks(draft,action.playerId,events);
  triggerOwnerTurnEndCreatureEffects(draft,action.playerId,events,poisonLethalIds);
  triggerMidasTurnEnd(draft,action.playerId,events);
  settleFrostStoneTurn(draft,action.playerId,events);
  resolveDeaths(draft, events, poisonLethalIds);
  checkHeroDeath(draft, events);

  if (draft.phase === 'GAME_OVER') {
    return { state: draft, events };
  }

  timeTurnEnd(draft,action.playerId,manuallyEnded,events);
  checkClockExpiration(draft,events);
  if((draft as GameState).phase==='GAME_OVER')return {state:draft,events};
  // 2. Cleanup temp buffs & clear Sleep on active player's creatures (NO auto-heal!)
  myrEnd(draft,action.playerId,events);
  cleanupEndOfTurn(draft, events, action.playerId);
  for(const m of getBoardMinions(draft.players[action.playerId]))if(m.cardId===timeId(5))m.statuses.sleep=1;
  returnPhasedCreatures(draft, action.playerId, events, 'END');
  resolveDeaths(draft, events);
  checkHeroDeath(draft, events);
  if ((draft as GameState).phase === 'GAME_OVER') return { state: draft, events };

  finishGrayAfkOwnerTurn(draft, action.playerId, events);

  if (endTurnDiscardCount(draft, action.playerId) > 0) {
    draft.pendingDrawHandChoice = {
      destination: 'END_TURN_DISCARD',
      playerId: action.playerId,
      sourceInstanceId: `end-turn-${draft.turnNumber}`,
    };
    syncActiveClockPlayer(draft);
    if (manuallyEnded) return {state:draft, events};
    const settled = resolveDrawHandChoiceOnTimeout(draft);
    return {state:settled.state, events:[...events, ...settled.events]};
  }

  finishTurnTransition(draft, action.playerId, events);
  return {state:draft, events};
}

/** Timeout paths bypass the manual End Turn effects and cannot wait for a discard click. */
export function endTurnOnTimeout(state: GameState, playerId: PlayerId) {
  return advancePveObjective(state,handleEndTurn(state,{type:'END_TURN',playerId},false));
}

/** Cleanup occurred before an excess-hand choice; resume without running it twice. */
function finishTurnTransition(draft: GameState, endingPlayer: PlayerId, events: GameEvent[]): void {
  clearGrayV2AutoTurn(draft,endingPlayer);
  settleW7Oaths(draft,endingPlayer,events);
  settleCoreWhiteOaths(draft,endingPlayer,events);
  settleCoreWhitePacts(draft,endingPlayer,events);
  const player = draft.players[endingPlayer];
  if (player.w7) gainNaturalW7Faith(draft,endingPlayer,'PEACEFUL_END',player.w7.attackedTurn !== draft.turnNumber,events);
  for (const seat of Object.values(draft.players)) {
    for (const minion of [...seat.board, ...seat.phasedOut.map(entry => entry.minion)]) {
      if (minion) { delete minion.w7PreventDamage; delete minion.w7LastMomentHeal; delete minion.w7DamageWard; delete minion.w7Burden; }
    }
  }
  finishMidasRaidTurn(draft,endingPlayer);
  draft.stats.turnsPlayed += 1;
  const nextPlayer = getOpponentId(endingPlayer);

  if (endingPlayer !== draft.firstPlayer && draft.dayNightShiftCooldownRounds > 0) {
    draft.dayNightShiftCooldownRounds -= 1;
  }

  draft.activePlayer = nextPlayer;
  draft.turnNumber += 1;
  if (nextPlayer === draft.firstPlayer) {
    draft.roundNumber += 1;
  }

  startTurn(draft, nextPlayer, events);
}

export function getBoardKeepChoiceCandidates(state: GameState, playerId: PlayerId) {
  const pending = state.pendingBoardKeepChoice;
  if(pending?.outcome==='MIDAS_COMMAND'&&pending.playerId===playerId)return midasCommandCandidates(state,playerId);
  if (pending?.playerId !== playerId) return [];
  if(pending.outcome==='GRAY_V2_TARGET')return getBoardMinions(state.players[getOpponentId(playerId)]).filter(m=>pending.eligibleInstanceIds?.includes(m.instanceId));
  if(pending.outcome==='MANOR_MARK_THREE')return getBoardMinions(state.players[getOpponentId(playerId)]).filter(m=>pending.eligibleInstanceIds?.includes(m.instanceId)&&!m.diveState&&m.health>0);
  if(pending.outcome==='SPIRIT_BLIND_ATTACKERS')return blackV2SpiritAttackers(state,playerId);
  if(pending.outcome==='ABYSSAL_STRIKE')return abyssalStrikeTargets(state,playerId);
  if(pending.outcome==='GRAVE_MARK')return getBoardMinions(state.players[getOpponentId(playerId)]);
  if (pending.outcome === 'SWAP_TWO_HEALTH') return healthSwapCandidates(state);
  if (pending.outcome==='CITADEL_RESERVE')return citadelReserves(state,playerId);
  if (pending.outcome === 'EXCALIBUR_CHOICE') {
    return getBoardMinions(state.players[getOpponentId(pending.casterId)])
      .filter(minion => findCardDef(minion.cardId)?.rarity === 'LEGENDARY');
  }
  const board = getBoardMinions(state.players[playerId]);
  if (pending.outcome === 'MIDAS_VILLAGE_EXILE') return midasVillageCandidates(state, pending.casterId);
  if (pending.eligibleInstanceIds) return board.filter(m => pending.eligibleInstanceIds!.includes(m.instanceId));
  if (pending.outcome === 'BOTTOM_SELECTED') return board.filter(m => getEffectiveCreatureStats(state,m).attack >= 4);
  if (pending.outcome === 'BOUNCE_NONLEGENDARY') return board.filter(isNonLegendaryBounceCandidate);
  if (pending.outcome === 'BOUNCE_HIGHEST') {
    const nonTokens = board.filter(m => findCardDef(m.cardId)?.collectible);
    const best = Math.max(...nonTokens.map(m => getEffectiveCreatureStats(state,m).attack));
    return nonTokens.filter(m => getEffectiveCreatureStats(state,m).attack === best);
  }
  return board;
}

export function getW7GraveChoiceCandidates(state:GameState,playerId:PlayerId) {
 const p=state.pendingBoardKeepChoice;
 if(p?.outcome!=='W7_RETURN'||p.playerId!==playerId)return [];
 return w7GraveChoices(state,playerId,p.graveCost??0).filter(c=>p.eligibleInstanceIds?.includes(c.instanceId));
}
export function getHydraGraveChoiceCandidates(state: GameState, playerId: PlayerId) {
  const pending=state.pendingBoardKeepChoice;
  if (pending?.outcome!=='HYDRA_GRAVE'||pending.playerId!==playerId) return [];
  const eligible=new Set(pending.eligibleInstanceIds);
  return state.players[playerId].graveyard.filter(card=>eligible.has(card.instanceId));
}

function getBoardKeepChoiceEligibleIds(state:GameState,playerId:PlayerId) {
  const mode=state.pendingBoardKeepChoice;
  if(mode?.playerId===playerId) {
    if(mode.outcome==="GRAY_V2_TIMELINE_SETUP"||mode.outcome==="GRAY_V2_SLOT")return [...(mode.eligibleInstanceIds??[])];
    if((mode.outcome==="GRAY_V2_GRAVE"||mode.outcome==="GRAY_V2_OWL"||mode.outcome==="GRAY_V2_PICK"||mode.outcome==="GRAY_V2_ORDER"))return (mode.privateCards??[]).map(c=>c.instanceId);
    if(isWhiteCoreModeChoice(mode.outcome))return [...(mode.eligibleInstanceIds??[])];
    if(isWhiteCorePrivateChoice(mode.outcome)||isBatchTwentyTwoHand(mode.outcome)||isGbrRedHandChoice(mode.outcome))return (mode.privateCards??[]).map(c=>c.instanceId);
    if(mode.outcome==='LEECH_BREED_MODE'||mode.outcome==='PANSA_MODE')return [...(mode.eligibleInstanceIds??[])];
    if(mode.outcome==='SCOUT_MODE')return [...scoutModes];
    if(mode.outcome==='SCOUT_RESULT')return [];
    if(isDeckOrder(mode.outcome))return deckOrderCards(mode.privateCards??[],mode.outcome).map(c=>c.instanceId);
  }
  if(mode?.outcome==='CITADEL_LOCK'&&mode.playerId===playerId)return citadelSealSlots(state,playerId).map(s=>CITADEL_SLOT_PREFIX+s);
  if(mode && isBatchNineGrave(mode.outcome) && mode.playerId===playerId)
    return batchNineGraveCards(state,playerId,mode.outcome).map(c=>c.instanceId);
  if(mode?.outcome==='W7_RETURN'&&mode.playerId===playerId)return getW7GraveChoiceCandidates(state,playerId).map(c=>c.instanceId);
  if(state.pendingBoardKeepChoice?.outcome==='HYDRA_GRAVE')
    return getHydraGraveChoiceCandidates(state,playerId).map(card=>card.instanceId);
  if (state.pendingBoardKeepChoice?.outcome === 'EXCALIBUR_CHOICE' && state.pendingBoardKeepChoice.playerId === playerId) {
    const legendary = getBoardKeepChoiceCandidates(state,playerId).map(c=>c.instanceId);
    const hasNonLegendary = getBoardMinions(state.players[getOpponentId(playerId)]).some(
      minion => findCardDef(minion.cardId)?.rarity !== 'LEGENDARY');
    // A timeout picks a viable option instead of defaulting to an empty board wipe.
    return hasNonLegendary ? [EXCALIBUR_WAVE, ...legendary] : [...legendary, EXCALIBUR_WAVE];
  }
  if(state.pendingBoardKeepChoice?.outcome==='MIDAS_REDEPLOY_SLOT' && state.pendingBoardKeepChoice.playerId===playerId)
    return midasRedeployDestinations(state,playerId).map(i=>MIDAS_REDEPLOY_SLOT+i);
  if(state.pendingBoardKeepChoice?.outcome==='GRAY_MODE_CHOICE' && state.pendingBoardKeepChoice.playerId===playerId)
    return [...(state.pendingBoardKeepChoice.eligibleInstanceIds??[])];
  if(state.pendingBoardKeepChoice?.outcome==='GRAY_PHASE_SLOT' && state.pendingBoardKeepChoice.playerId===playerId)
    return grayFreeReturnSlots(state,playerId).map(i=>GRAY_SLOT_PREFIX+i);
  if(state.pendingBoardKeepChoice?.outcome==='WHITE_BOUNDARY_SLOT' && state.pendingBoardKeepChoice.playerId===playerId)
    return Array.from({length:MAX_CREATURE_SLOTS},(_,i)=>'white-slot-'+i);
  return getBoardKeepChoiceCandidates(state,playerId).map(c=>c.instanceId);
}

export function getBoardKeepChoiceBounds(state: GameState, playerId: PlayerId) {
  const pending = state.pendingBoardKeepChoice;
  if (pending?.playerId !== playerId) return {min: 0, max: 0};
  const max = Math.min(pending.limit, getBoardKeepChoiceEligibleIds(state,playerId).length);
  const mustMaximize = playerId === pending.casterId ? pending.casterMustMaximize : pending.opponentMustMaximize;
  return {min: mustMaximize ? max : (pending.outcome==='BONE_BANK'||pending.outcome==='SKELETON_SWORD_GRAVE'||pending.outcome==='GBR_RED_VALKARIAN_HAND'||pending.midasPick==='GUARD_GOLD')?Math.min(1,max):0, max};
}

function handleResolveBoardKeepChoice(
  state: GameState,
  action: Extract<GameAction, { type: 'RESOLVE_BOARD_KEEP_CHOICE' }>,
): {state: GameState; events: GameEvent[]} {
  const pending = state.pendingBoardKeepChoice;
  if (!pending || pending.playerId !== action.playerId || state.phase !== 'PLAYING') {
    throw new Error('No board choice for this player');
  }
  const {min, max} = getBoardKeepChoiceBounds(state, action.playerId);
  const choices = action.instanceIds;
  if (!Array.isArray(choices) || choices.length < min || choices.length > max ||
      new Set(choices).size !== choices.length ||
      choices.some(id => !getBoardKeepChoiceEligibleIds(state,action.playerId).includes(id))) {
    throw new Error(pending.outcome==='HYDRA_GRAVE' ? 'Choose distinct Hydra cards from your own graveyard' :
      'Choose the allowed number of distinct creatures on your own board');
  }
  const draft = cloneGameState(state);
  const events: GameEvent[] = [];
  if(pending.outcome==='GRAY_V2_TIMELINE_SETUP'){settleGrayV2TimelineSetup(draft,action.playerId,choices,events);syncActiveClockPlayer(draft);emitClockUpdated(draft,events);return {state:draft,events};}
  if(pending.tofuPick){if(!tofuChoiceValid(state,action.playerId,pending,choices))throw new Error('Invalid cooking or tofu selection');settleTofuChoice(draft,action.playerId,pending,choices,events);resolveDeaths(draft,events);checkHeroDeath(draft,events);syncActiveClockPlayer(draft);return {state:draft,events};}
  if(pending.midasPick){settleMidasCampaignPick(draft,action.playerId,pending,choices,events);resolveDeaths(draft,events);checkHeroDeath(draft,events);syncActiveClockPlayer(draft);return {state:draft,events};}
  if(pending.outcome==='GRAY_V2_SLOT'||pending.outcome==='GRAY_V2_GRAVE'||pending.outcome==='GRAY_V2_OWL'||pending.outcome==='GRAY_V2_PICK'||pending.outcome==='GRAY_V2_ORDER'||pending.outcome==='GRAY_V2_TARGET'){settleGrayV2Choice(draft,action.playerId,choices,events);resumeGrayV2OwlDraw(draft,events);if(pending.casterCardId==="gray-v2-089"&&draft.turnStep==="COMBAT_TRICKS")advanceCombatTricksAfterInstant(draft,pending.casterId,events);syncActiveClockPlayer(draft);return {state:draft,events};}
  if(isWhiteCoreModeChoice(pending.outcome)){settleWhiteCoreMode(draft,action.playerId,choices[0]??'',events);resolveDeaths(draft,events);checkHeroDeath(draft,events);return {state:draft,events};}
  if(isWhiteCorePrivateChoice(pending.outcome)){settleWhiteCorePrivate(draft,action.playerId,choices[0],events);resolveDeaths(draft,events);checkHeroDeath(draft,events);return {state:draft,events};}
  if(isGbrRedHandChoice(pending.outcome)){settleGbrRedHandChoice(draft,action.playerId,choices,events);resolveDeaths(draft,events);checkHeroDeath(draft,events);syncActiveClockPlayer(draft);return {state:draft,events};}
  if(pending.outcome==='W7_BUFF'||pending.outcome==='W7_RETURN'){
    delete draft.pendingBoardKeepChoice;
    if(pending.outcome==='W7_RETURN'){
      if(choices[0])w7ReturnCreature(draft,action.playerId,choices[0],pending.graveCost??0,events);
    }else for(const id of choices){
      const m=findMinionOnBoard(draft,id)?.minion;
      if(m&&m.ownerId===action.playerId&&!m.diveState&&m.health>0){buffCreature(draft,m,1,1,false,undefined,events);if(pending.w7Untap)setCreatureTapped(draft,action.playerId,m,false,events);}
    }
    resolveDeaths(draft,events);checkHeroDeath(draft,events);
    promoteW7Choice(draft);
    if(draft.phase==='PLAYING'&&!draft.pendingBoardKeepChoice&&!draft.pendingDrawHandChoice&&draft.turnStep==='COMBAT_TRICKS')advanceCombatTricksAfterInstant(draft,pending.casterId,events);
    syncActiveClockPlayer(draft);emitClockUpdated(draft,events);
    return {state:draft,events};
  }
  if(pending.outcome==='SPIRIT_BLIND_ATTACKERS'){
    if(choices.length!==2)throw new Error('Choose two distinct attackers');
    draft.pendingBoardKeepChoice={...pending,outcome:'SPIRIT_BLIND_GRAVE',blackV2AttackerIds:[...choices],privateCards:blackV2SoulCards(draft,action.playerId).map(c=>({...c}))};
    syncActiveClockPlayer(draft);return {state:draft,events};
  }
  if(isBatchTwentyTwoHand(pending.outcome)||pending.outcome==='LEECH_BREED_MODE'){
    resolveBatchTwentyTwoChoice(draft,action.playerId,choices,events);
    if(pending.outcome==='SPIRIT_BLIND_GRAVE'&&draft.turnStep==='COMBAT_TRICKS')advanceCombatTricksAfterInstant(draft,pending.casterId,events);
    checkHeroDeath(draft,events);
    syncActiveClockPlayer(draft);
    return {state:draft,events};
  }
  if(pending.outcome==='PANSA_MODE'||pending.outcome==='PANSA_EXILE'){
    resolvePansaPayment(draft,action.playerId,choices,events);
    syncActiveClockPlayer(draft);
    return {state:draft,events};
  }
  if(pending.outcome==='SCOUT_MODE'||pending.outcome==='SCOUT_RESULT'){
    delete draft.pendingBoardKeepChoice;
    if(pending.outcome==='SCOUT_MODE')draft.pendingBoardKeepChoice={...pending,outcome:'SCOUT_RESULT',limit:0,
      casterMustMaximize:undefined,privateCards:scoutCards(draft,action.playerId,choices[0]===scoutModes[0]?'LOW':'HIGH')};
    syncActiveClockPlayer(draft);
    return {state:draft,events};
  }
  if(pending.outcome==='HEROIC_DISCOUNT'){
    const valid=monumentDiscountCards(draft,action.playerId);
    if(choices.length!==2 || choices.some(id=>!valid.some(c=>c.instanceId===id)))throw new Error('Choose two eligible Yellow cards in hand');
    const discounts:number[]=[];for(const c of valid)if(choices.includes(c.instanceId)){const def=findCardDef(c.cardId)!;const old=withInstanceManaCost(def,c,draft,action.playerId).manaCost.colored.YELLOW??0;c.monumentYellowDiscount=2;const next=withInstanceManaCost(def,c,draft,action.playerId).manaCost.colored.YELLOW??0;discounts.push(Math.max(0,old-next));}
    events.push({id:allocEventId(draft),type:'MONUMENT_VFX',playerId:action.playerId,instanceId:pending.sourceInstanceId,mode:'discount',points:draft.players[action.playerId].field?.heroicPoints??0,cost:4,discounts});
    delete draft.pendingBoardKeepChoice;syncActiveClockPlayer(draft);
    return {state:draft,events};
  }
  if(isDeckOrder(pending.outcome)){
    const p=draft.players[action.playerId];
    const selected=p.deck.filter(c=>choices.includes(c.instanceId));
    if(pending.outcome==='DECK_SPLIT'&&new Set(selected.map(orderKind)).size!==selected.length)
      throw new Error('Choose up to one Creature and one spell');
    p.deck=p.deck.filter(c=>!choices.includes(c.instanceId));
    for(const c of selected){
      if(edenBlocksCard(draft,action.playerId,c.cardId)){recordPermanentExile(draft,action.playerId,c);continue;}
      p.hand.push(c);
      events.push({type:'CARD_DRAWN',id:allocEventId(draft),playerId:action.playerId,instanceId:c.instanceId,cardId:c.cardId,handCount:p.hand.length,deckRemaining:p.deck.length});
    }
    const shuffled=shuffleWithRng(p.deck,draft.rngState);
    p.deck=shuffled.items;draft.rngState=shuffled.nextState;
    p.hiddenZoneEpoch=(p.hiddenZoneEpoch??0)+1;
    delete draft.pendingBoardKeepChoice;
    syncActiveClockPlayer(draft);
    return {state:draft,events};
  }
  if(pending.outcome==='MANOR_MARK_THREE'){
    delete draft.pendingBoardKeepChoice;
    for(const id of choices){
      if(pending.casterCardId==='ccr-black-022')events.push({id:allocEventId(draft),type:'BATTLECRY_TRIGGERED',playerId:action.playerId,sourceInstanceId:pending.sourceInstanceId,cardId:pending.casterCardId,target:{kind:'MINION',instanceId:id}});
      applyStatus(draft,action.playerId,{kind:'MINION',instanceId:id},'bloodMark',1,events);
    }
    promoteW7Choice(draft);
    if(!draft.pendingBoardKeepChoice&&draft.turnStep==='COMBAT_TRICKS')advanceCombatTricksAfterInstant(draft,pending.casterId,events);
    syncActiveClockPlayer(draft);return {state:draft,events};
  }
  if(pending.outcome==='GRAVE_MARK'){
    const m=findMinionOnBoard(draft,choices[0]!);
    if(m)m.minion.graveClaimedBy=action.playerId;
    delete draft.pendingBoardKeepChoice;
    syncActiveClockPlayer(draft);
    return {state:draft,events};
  }
  if(pending.outcome==='NATURE'){
    const p=draft.players[action.playerId];
    const c=batchNineGraveCards(draft,action.playerId,'NATURE').find(c=>c.instanceId===choices[0]);
    delete draft.pendingBoardKeepChoice;
    const slot=chooseFreeBoardSlot(p);
    if(c&&slot!==undefined){
      const def=getCardDef(c.cardId);
      spendPlayerMana(draft,action.playerId,def.manaCost,0,events);
      p.graveyard=p.graveyard.filter(card=>card.instanceId!==c.instanceId);
      events.push({id:allocEventId(draft),type:'GRAVEYARD_UPDATED',playerId:action.playerId,count:p.graveyard.length,removedCardIds:[c.cardId]});
      const returned=placeMinionInSlot(draft,action.playerId,def,c.instanceId,slot,{isToken:c.createdToken,soulHarvestSpent:true},events);
      returned.natureFinalLife=true;
      resolveDeaths(draft,events);
      checkHeroDeath(draft,events);
    }
    syncActiveClockPlayer(draft);
    return {state:draft,events};
  }
  if(pending.outcome==='ABYSSAL_STRIKE'){
    delete draft.pendingBoardKeepChoice;
    if(choices[0])applyDamage(draft,action.playerId,pending.sourceInstanceId,pending.casterCardId,
      {kind:'MINION',instanceId:choices[0]},3,events);
    resolveDeaths(draft,events);
    checkHeroDeath(draft,events);
    offerAbyssalStrike(draft);
    syncActiveClockPlayer(draft);
    return {state:draft,events};
  }
  if(pending.outcome==='BONE_ARMOR'){
    delete draft.pendingBoardKeepChoice;
    const p=draft.players[action.playerId],cards=boneGrave(draft,action.playerId).filter(c=>choices.includes(c.instanceId));
    if(cards.length){
      p.graveyard=p.graveyard.filter(c=>!choices.includes(c.instanceId));
      for(const c of cards)recordPermanentExile(draft,action.playerId,c);
      events.push({id:allocEventId(draft),type:'GRAVEYARD_UPDATED',playerId:action.playerId,count:p.graveyard.length,removedCardIds:cards.map(c=>c.cardId)});
      gainArmor(draft,action.playerId,{kind:'HERO',playerId:action.playerId},cards.length,events);
    }
    syncActiveClockPlayer(draft);
    return {state:draft,events};
  }
  if(isFifteenRend(pending.outcome)||pending.outcome==='CORPSE_RECAST'){
    const p=draft.players[action.playerId];
    const removed=fifteenGraveCandidates(draft,action.playerId,pending.outcome,pending.sourceInstanceId)
      .filter(c=>choices.includes(c.instanceId));
    if(pending.outcome==='REND_TWIN'&&removed.length!==14)throw new Error('Choose exactly fourteen Water or Frost Knives from your graveyard');
    delete draft.pendingBoardKeepChoice;
    if(removed.length){
      const recast=pending.outcome==='CORPSE_RECAST';
      if(recast&&(!canCastSoulHarvest(draft,action.playerId,pending.sourceInstanceId)||
        removed.reduce((n,c)=>n+printedCost(c),0)<(pending.graveCost??8)))throw new Error('Corpsecraft needs eight printed mana');
      p.graveyard=p.graveyard.filter(c=>!choices.includes(c.instanceId));
      for(const c of removed)recordPermanentExile(draft,action.playerId,c);
      events.push({id:allocEventId(draft),type:'GRAVEYARD_UPDATED',playerId:action.playerId,count:p.graveyard.length,removedCardIds:removed.map(c=>c.cardId)});
      if(recast){
        const i=p.graveyard.findIndex(c=>c.instanceId===pending.sourceInstanceId);
        const [card]=p.graveyard.splice(i,1);
        p.hand.push(card!);
        events.push({id:allocEventId(draft),type:'GRAVEYARD_UPDATED',playerId:action.playerId,count:p.graveyard.length,removedCardIds:[card!.cardId]});
        const result=handlePlayCard(draft,{type:'PLAY_CARD',playerId:action.playerId,instanceId:card!.instanceId});
        return {state:result.state,events:[...events,...result.events]};
      }
      settleRending(draft,action.playerId,pending.casterCardId!,pending.sourceInstanceId,pending.outcome,removed.length,events);
      checkHeroDeath(draft,events);
    }
    if(draft.phase==='PLAYING'&&draft.turnStep==='COMBAT_TRICKS')advanceCombatTricksAfterInstant(draft,action.playerId,events);
    syncActiveClockPlayer(draft);
    return {state:draft,events};
  }
  if(isBatchNineGrave(pending.outcome)) {
    if(pending.outcome==='ANIMAL_GRAVE' && ![8,16,24].includes(choices.length))throw new Error('Choose exactly 8, 16, or 24 Green creature cards');
    const p=draft.players[action.playerId];
    const removed=batchNineGraveCards(draft,action.playerId,pending.outcome).filter(c=>choices.includes(c.instanceId));
    delete draft.pendingBoardKeepChoice;
    if(removed.length) {
      const id=pending.casterCardId!;
      const sourceMinion=p.board.find(m=>m?.instanceId===pending.sourceInstanceId);
      const sourceField=p.field?.instanceId===pending.sourceInstanceId?p.field:undefined;
      const source=sourceMinion??sourceField;
      const sourceDef=source?findCardDef(source.cardId):undefined;
      const craftAbility=[sourceDef?.activatedAbility,sourceDef?.secondaryActivatedAbility].find(a=>a?.id===(pending.corpsecraftAbilityId??sourceDef?.activatedAbility?.id));
      if(pending.outcome==='CORPSECRAFT') {
        const ability=craftAbility,kind=sourceField?'FIELD':'MINION';
        if(!source || !ability?.corpsecraft || !canActivateAbility(draft,action.playerId,kind,source.instanceId,ability.id).valid ||
          removed.reduce((n,c)=>n+printedCost(c),0)<ability.corpsecraft)
          throw new Error('Corpsecraft requires a living source, free slot and enough printed mana cost');
        if(ability.graveResourceCost)spendSupplementalResource(draft,action.playerId,
          ability.graveResourceCost.color,ability.graveResourceCost.amount,events);
        if(ability.usesPerInstance!==undefined)source.activatedUseCount=(source.activatedUseCount??0)+1;
        if(ability.oncePerTurn)source.activatedUsedThisTurn=true;
        if(ability.id==='manor-eva-craft'&&sourceMinion){sourceMinion.manorDayCraftCount=(sourceMinion.manorDayCraftTurn===draft.turnNumber?(sourceMinion.manorDayCraftCount??0):0)+1;sourceMinion.manorDayCraftTurn=draft.turnNumber;}
        if(sourceField&&ability.fieldUsesPerTurn!==undefined)p.fieldAbilityUsesThisTurn={...p.fieldAbilityUsesThisTurn,[ability.id]:(p.fieldAbilityUsesThisTurn?.[ability.id]??0)+1};
        events.push({id:allocEventId(draft),type:'ABILITY_ACTIVATED',playerId:action.playerId,sourceKind:kind,
          instanceId:source.instanceId,cardId:source.cardId,abilityId:ability.id});
      }
      if(pending.outcome==='GOLEM'&&(p.hero.hp<=4||removed.reduce((n,c)=>n+printedCost(c),0)<4||chooseFreeBoardSlot(p)===undefined))
        throw new Error('Choose grave cards totaling four printed mana; an empty slot is required');
      p.graveyard=p.graveyard.filter(c=>!choices.includes(c.instanceId));
      for(const c of removed)recordPermanentExile(draft,action.playerId,c,pending.outcome!=='CORPSECRAFT');
      events.push({id:allocEventId(draft),type:'GRAVEYARD_UPDATED',playerId:action.playerId,count:p.graveyard.length,
        removedCardIds:removed.map(c=>c.cardId)});
      if(pending.outcome==='CORPSECRAFT'){
        const def=getCardDef(id);
        resolveEffects(draft,action.playerId,def,pending.sourceInstanceId,undefined,events,0,craftAbility!.effects);
      }else if(pending.outcome==='ANIMAL_GRAVE'){
        if(removed.length===8||removed.length===24)p.hand.push({cardId:FOREST_WRATH,instanceId:allocInstanceId(draft),createdToken:true});
        if(removed.length===16||removed.length===24)p.hand.push({cardId:WILD_WRATH,instanceId:allocInstanceId(draft),createdToken:true});
      }else if(pending.outcome==='CARRION_RAT'){
        resolveEffects(draft,action.playerId,getCardDef(CARRION_RAT),pending.sourceInstanceId,undefined,events,0,
          [{type:'ADD_GENERATED_CARD_TO_GRAVEYARD',cardId:GRAVE_SKELETON,count:3}]);
      }else if(pending.outcome==='GOLEM'){
        resolveEffects(draft,action.playerId,getCardDef(id),pending.sourceInstanceId,undefined,events,0,
          [{type:'SUMMON_TOKEN',tokenCardId:'dec12-black-043',count:1,resolveEntryEffects:true}]);
        resolveDeaths(draft,events);
        checkHeroDeath(draft,events);
      }else if(pending.outcome==='INFECTION_GRAVE'){for(let i=0;i<8;i++){const candidates=p.hand.filter(c=>(findCardDef(c.cardId)?.infectionThreshold??0)>(c.infection??0));if(!candidates.length)break;const roll=nextInt(draft.rngState,candidates.length);draft.rngState=roll.nextState;addInfection([candidates[roll.value]!],1);}}
      else if(pending.outcome==='CITADEL_TRIBUTE'){
        const armor=removed.reduce((sum,c)=>sum+printedCost(c),0);
        if(armor>0)gainArmor(draft,action.playerId,{kind:'HERO',playerId:action.playerId},armor,events);
      }
      else gainResource(draft,action.playerId,'BLACK',removed.length+(removed.length===3?1:0),id,events);
    }
    syncActiveClockPlayer(draft);
    return {state:draft,events};
  }
  if(pending.outcome==='CITADEL_FORT'||pending.outcome==='CITADEL_RESERVE'||pending.outcome==='CITADEL_LOCK'){
    const side=action.playerId,owner=draft.players[side];
    delete draft.pendingBoardKeepChoice;
    if(pending.outcome==='CITADEL_LOCK'){
      const enemy=draft.players[getOpponentId(side)];
      const expires=draft.turnNumber+(draft.activePlayer===side?1:0);
      const locks={...enemy.slotLockedThroughTurn};
      for(const id of choices)locks[Number(id.slice(CITADEL_SLOT_PREFIX.length))]=expires;
      if(choices.length)enemy.slotLockedThroughTurn=locks;
    }else if(pending.outcome==='CITADEL_FORT'){
      const cost=choices.length*2;
      if(cost>owner.resources.YELLOW)throw new Error('Not enough Scrap for the chosen reinforcements');
      if(cost)spendSupplementalResource(draft,side,'YELLOW',cost,events);
      for(const id of choices){
        const m=owner.board.find(c=>c?.instanceId===id);
        if(m)buffCreature(draft,m,1,1,false,undefined,events);
      }
    }else{
      if(choices.length!==2)throw new Error('Choose two tapped friendly creatures');
      for(const id of choices)bounceCreature(draft,id,events);
      const def=getCardDef(pending.casterCardId!);
      resolveEffects(draft,side,def,pending.sourceInstanceId,undefined,events,0,
        [{type:'SUMMON_TOKEN',tokenCardId:HEAVY_SHIELD,count:2}]);
    }
    resolveDeaths(draft,events);
    checkHeroDeath(draft,events);
    if(draft.phase==='PLAYING'&&!draft.pendingBoardKeepChoice&&!draft.pendingDrawHandChoice&&draft.turnStep==='COMBAT_TRICKS')
      advanceCombatTricksAfterInstant(draft,pending.casterId,events);
    syncActiveClockPlayer(draft);
    return {state:draft,events};
  }
  if(pending.outcome==='SWAP_TWO_HEALTH'){
    delete draft.pendingBoardKeepChoice;
    const [a,b]=choices.map(id=>findMinionOnBoard(draft,id)?.minion);
    if(a&&b){
      const delta=b.health-a.health;
      for(const [m,h] of [[a,delta],[b,-delta]] as const){
        m.health+=h;
        m.maxHealth=Math.max(m.health,m.maxHealth+h);
        events.push({id:allocEventId(draft),type:'MINION_BUFFED',playerId:m.ownerId,targetInstanceId:m.instanceId,
          attackDelta:0,healthDelta:h,newAttack:m.attack,newHealth:m.health,newMaxHealth:m.maxHealth});
      }
    }
    syncActiveClockPlayer(draft);
    return {state:draft,events};
  }
  if(pending.outcome==='HYDRA_GRAVE'){
    delete draft.pendingBoardKeepChoice;
    draft.clock.turnRemainingMs=TURN_GUIDELINE_MS;
    const def=findCardDef(pending.casterCardId??'');
    if (def) resolveHydraGraveDamage(draft,action.playerId,pending.sourceInstanceId,def,choices,events);
    resolveDeaths(draft,events);
    checkHeroDeath(draft,events);
    syncActiveClockPlayer(draft);
    offerGrayPhaseSlotChoice(draft,events);
    return {state:draft,events};
  }
  if(pending.outcome==='MIDAS_COMMAND'){
    delete draft.pendingBoardKeepChoice;
    resolveMidasCommand(draft,action.playerId,pending.sourceInstanceId,choices,events);
    syncActiveClockPlayer(draft);
    return {state:draft,events};
  }
  if (pending.outcome === 'EXCALIBUR_CHOICE') {
    delete draft.pendingBoardKeepChoice;
    const opponents = getBoardMinions(draft.players[getOpponentId(pending.casterId)]);
    const chosen = choices[0];
    const marked = new Set(opponents.filter(minion => chosen === EXCALIBUR_WAVE
      ? findCardDef(minion.cardId)?.rarity !== 'LEGENDARY'
      : minion.instanceId === chosen && findCardDef(minion.cardId)?.rarity === 'LEGENDARY')
      .map(minion => minion.instanceId));
    events.push({type:'SCHEDULED_SPELL_IMPACT',id:allocEventId(draft),cardId:'dec13-midas-037',playerId:pending.casterId});
    for(const minion of opponents)if(marked.has(minion.instanceId))
      markMidasRaidKill(draft,pending.casterId,'dec13-midas-037',minion);
    const beforeExcaliburDeaths=events.length;resolveDeaths(draft,events,marked,undefined,marked);
    const destroyed=events.slice(beforeExcaliburDeaths).flatMap(e=>e.type==='MINION_DIED'&&marked.has(e.instanceId)&&e.ownerId!==pending.casterId?[e.slotIndex]:[]);
    events.push({id:allocEventId(draft),type:'EXCALIBUR_RESOLVED',playerId:pending.casterId,cardId:'dec13-midas-037',mode:chosen===EXCALIBUR_WAVE?'wave':'legendary',destroyed});
    checkHeroDeath(draft,events);
    if (draft.phase === 'PLAYING' && !draft.pendingBoardKeepChoice && !draft.pendingDrawHandChoice &&
        draft.turnStep === 'COMBAT_TRICKS') advanceCombatTricksAfterInstant(draft,pending.casterId,events);
    syncActiveClockPlayer(draft);
    return {state:draft,events};
  }
  if (pending.outcome==='MIDAS_REDEPLOY_PAIR') {
    if (choices.length !== 2) throw new Error('Choose exactly two friendly creatures');
    draft.pendingBoardKeepChoice={...pending,outcome:'MIDAS_REDEPLOY_SLOT',limit:1,
      midasMoveIds:[choices[0],choices[1]]};
    if (!midasRedeployDestinations(draft,action.playerId).length) {
      draft.pendingBoardKeepChoice.midasMoveIds=[choices[1],choices[0]];
    }
    draft.clock.turnRemainingMs=TURN_GUIDELINE_MS;
    syncActiveClockPlayer(draft);
    emitClockUpdated(draft,events);
    return {state:draft,events};
  }
  if (pending.outcome==='MIDAS_REDEPLOY_SLOT') {
    const owner=action.playerId;
    const selected=pending.midasMoveIds?.[pending.midasSecondMove?1:0];
    const found=selected ? findMinionOnBoard(draft,selected) : undefined;
    const slot=Number(choices[0]?.slice(MIDAS_REDEPLOY_SLOT.length));
    delete draft.pendingBoardKeepChoice;
    if (found && found.ownerId===owner && Number.isInteger(slot)) {
      draft.players[owner].board[found.index]=null;
      draft.players[owner].board[slot]=found.minion;
      found.minion.slotIndex=slot;
      events.push({id:allocEventId(draft),type:'CREATURE_MOVED',ownerId:owner,instanceId:found.minion.instanceId,
        cardId:found.minion.cardId,fromSlot:found.index,toSlot:slot});
      applySearingCenter(draft,found.minion,events);
      grantFirstFlankEntry(draft,found.minion,events);
      if (!pending.midasSecondMove) draft.pendingBoardKeepChoice={...pending,midasSecondMove:true};
    }
    draft.clock.turnRemainingMs=TURN_GUIDELINE_MS;
    syncActiveClockPlayer(draft);
    emitClockUpdated(draft,events);
    if (!draft.pendingBoardKeepChoice) {
      resolveDeaths(draft,events);
      checkHeroDeath(draft,events);
      if (draft.phase==='PLAYING' && draft.turnStep==='COMBAT_TRICKS') {
        advanceCombatTricksAfterInstant(draft,pending.casterId,events);
      }
    }
    return {state:draft,events};
  }
  if (pending.outcome==='MIDAS_VILLAGE_EXILE') {
    if (choices.length!==2) throw new Error('Choose exactly two friendly zero-cost creatures');
    delete draft.pendingBoardKeepChoice;
    for (const chosen of choices) exileCreature(draft,chosen,events);
    const def=findCardDef(pending.casterCardId??'');
    if (def) resolveEffects(draft,action.playerId,def,pending.sourceInstanceId,undefined,events,0,
      [{type:'MODIFY_COLOR_MAX_MANA',color:'YELLOW',amount:1}]);
    draft.clock.turnRemainingMs=TURN_GUIDELINE_MS;
    syncActiveClockPlayer(draft);
    emitClockUpdated(draft,events);
    return {state:draft,events};
  }
  if(pending.outcome==='GRAY_MODE_CHOICE'){
    delete draft.pendingBoardKeepChoice;
    if(pending.myr)chooseMyr(draft,pending.myr,choices[0]??'',events);
    else applyGrayModeChoice(draft,pending.casterId,pending.casterCardId,choices[0]??'',events,pending.sourceInstanceId,pending);
    if(pending.casterCardId?.startsWith('gbr-v2-red-')||pending.casterCardId==='gray-v2-125'||pending.casterCardId==='gray-v2-081'){resolveDeaths(draft,events);checkHeroDeath(draft,events);}
    if(pending.casterCardId==='ccr-blue-138'||pending.casterCardId==='dec13-frost-020'||pending.casterCardId==='black-v2-126')checkHeroDeath(draft,events);
    if(!draft.pendingBoardKeepChoice&&draft.turnStep==='COMBAT_TRICKS')advanceCombatTricksAfterInstant(draft,pending.casterId,events);
    syncActiveClockPlayer(draft);
    emitClockUpdated(draft,events);
    return {state:draft,events};
  }
  if(pending.outcome==='GRAY_PHASE_SLOT'){
    delete draft.pendingBoardKeepChoice;
    const entries=draft.players[action.playerId].phasedOut;
    const index=entries.findIndex(entry=>entry.minion.instanceId===pending.sourceInstanceId&&entry.chooseGraySlot);
    const slot=Number(choices[0]?.slice(GRAY_SLOT_PREFIX.length));
    if(index>=0&&grayFreeReturnSlots(draft,action.playerId).includes(slot)){
      const [entry]=entries.splice(index,1);
      putPhasedCreatureBack(draft,action.playerId,entry,slot,events);
    }
    syncActiveClockPlayer(draft);
    offerGrayPhaseSlotChoice(draft,events);
    return {state:draft,events};
  }
  if (pending.outcome==='WHITE_BOUNDARY_SLOT') {
    delete draft.pendingBoardKeepChoice;
    draft.clock.turnRemainingMs=TURN_GUIDELINE_MS;
    const slot=Number(choices[0]?.slice('white-slot-'.length));
    setWhiteZone(draft,action.playerId,slot,'BOUNDARY',pending.casterId,pending.casterCardId??'dec11-white-042',draft.turnNumber+2);
    syncActiveClockPlayer(draft);
    return {state:draft,events};
  }
  if(pending.outcome==='ERESA_HP_BUFF'){
    delete draft.pendingBoardKeepChoice;
    const chosen=choices[0]&&findMinionOnBoard(draft,choices[0]);
    if(chosen && chosen.ownerId===action.playerId)buffCreature(draft,chosen.minion,0,4,false,undefined,events);
    syncActiveClockPlayer(draft);
    offerGrayPhaseSlotChoice(draft,events);
    return {state:draft,events};
  }
  if (pending.outcome === 'EXILE_SELECTED_DRAW') {
    delete draft.pendingBoardKeepChoice;
    draft.clock.turnRemainingMs = TURN_GUIDELINE_MS;
    const selected = choices.map(id => findMinionOnBoard(draft, id)).filter(found => found !== undefined);
    if (selected.length) {
      const attackAtTrigger=new Map(selected.map(({minion})=>[minion.instanceId,getEffectiveCreatureStats(draft,minion).attack]));
      for (const { minion } of selected) exileCreature(draft, minion.instanceId, events);
      gainResource(draft, pending.casterId, 'RED', 6, pending.casterCardId ?? 'red-rework-mobile-forge', events);
      // Reserve same-slot transformations before other Final Triggers can summon there.
      for (const { minion } of selected) {
        const def = findCardDef(minion.cardId);
        const replacement = def?.deathTransformCardId && findCardDef(def.deathTransformCardId);
        if (replacement) placeMinionInSlot(draft, pending.casterId, replacement, allocInstanceId(draft), minion.slotIndex, undefined, events);
      }
      const marked = new Set<string>();
      const triggerOrder=[...selected].sort((a,b)=>finalTriggerPriority(a.minion.cardId)-finalTriggerPriority(b.minion.cardId));
      for (const { minion } of triggerOrder) {
        const def = findCardDef(minion.cardId);
        if (!def || (!def.finalTrigger?.length && !def.deathTransformCardId && !minion.grantedFrontDamageFinal)) continue;
        events.push({ id: allocEventId(draft), type: 'FINAL_TRIGGER_FIRED',
          playerId: pending.casterId, sourceInstanceId: minion.instanceId, cardId: minion.cardId });
        const opposite = draft.players[getOpponentId(pending.casterId)].board[minion.slotIndex];
        if (minion.grantedFrontDamageFinal && opposite) {
          applyDamage(draft, pending.casterId, minion.instanceId, minion.cardId,
            { kind: 'MINION', instanceId: opposite.instanceId }, minion.grantedFrontDamageFinal, events);
        }
        for (const id of resolveEffects(draft, pending.casterId, def, minion.instanceId, undefined, events, 0, def.finalTrigger ?? [],undefined,attackAtTrigger.get(minion.instanceId),minion.whiteDomeCharges)) marked.add(id);
      }
      resolveDeaths(draft, events, marked);
      checkHeroDeath(draft, events);
      if (!draft.winner) drawCards(draft, pending.casterId, 3, events);
    }
    checkHeroDeath(draft, events);
    syncActiveClockPlayer(draft);
    return {state: draft, events};
  }
  if (action.playerId === pending.casterId) {
    draft.pendingBoardKeepChoice = {...pending, casterKept: [...choices], playerId: getOpponentId(pending.casterId)};
    draft.clock.turnRemainingMs = TURN_GUIDELINE_MS;
    syncActiveClockPlayer(draft);
    if ((pending.outcome === 'BOTTOM_SELECTED' || pending.outcome === 'BOUNCE_HIGHEST' || pending.outcome === 'BOUNCE_NONLEGENDARY') &&
        getBoardKeepChoiceCandidates(draft, draft.pendingBoardKeepChoice.playerId).length === 0) {
      return handleResolveBoardKeepChoice(draft, {type:'RESOLVE_BOARD_KEEP_CHOICE',
        playerId:draft.pendingBoardKeepChoice.playerId,instanceIds:[]});
    }
    return {state: draft, events};
  }
  if (pending.outcome !== 'BOTTOM_ORDER' && !pending.casterKept) throw new Error('The caster has not chosen');
  delete draft.pendingBoardKeepChoice;
  draft.clock.turnRemainingMs = TURN_GUIDELINE_MS;
  const chosen = [...(pending.casterKept ?? []), ...choices];
  const keepers = new Set(chosen);
  const remaining = Object.values(draft.players).flatMap(player =>
    player.board.flatMap(m => m && !keepers.has(m.instanceId) ? [m.instanceId] : []));
  if (pending.outcome === 'BOTTOM_ORDER' || pending.outcome === 'BOTTOM_SELECTED') {
    const def = findCardDef(pending.casterCardId ?? '');
    if (def) for (const id of chosen) resolveEffects(draft,pending.casterId,def,pending.sourceInstanceId,
      {kind:'MINION',instanceId:id},events,0,[{type:'PUT_CREATURE_UNDER_DECK'}]);
    resolveDeaths(draft,events);
  } else if (pending.outcome === 'BOUNCE_HIGHEST' || pending.outcome === 'BOUNCE_NONLEGENDARY') {
    for (const id of chosen) bounceCreature(draft,id,events);
    resolveDeaths(draft,events);
  } else if (pending.outcome==='WHITE_REDUCE_UNSELECTED') {
    const def=findCardDef(pending.casterCardId??'dec11-white-037');
    if(def) for(const id of remaining) resolveEffects(draft,pending.casterId,def,pending.sourceInstanceId,
      {kind:'MINION',instanceId:id},events,0,[{type:'REDUCE_ATTACK',amount:pending.damage??4,duration:'TURN'}]);
  } else if (pending.outcome === 'DAMAGE_UNSELECTED') {
    for (const id of remaining) applyDamage(draft,pending.casterId,pending.sourceInstanceId,pending.casterCardId,
      {kind:'MINION',instanceId:id},pending.damage ?? 0,events);
    resolveDeaths(draft,events);
  } else if (pending.outcome === 'DESTROY') {
    for(const id of remaining){
      const found=findMinionOnBoard(draft,id);
      if(found)markMidasRaidKill(draft,pending.casterId,pending.casterCardId,found.minion);
    }
    resolveDeaths(draft, events, new Set(remaining));
  } else if (pending.outcome === 'PHASE') {
    for (const id of remaining) phaseCreature(draft, id, events, {retryIfBoardFull:true,sourceSpellId:pending.casterCardId});
    resolveDeaths(draft, events);
  } else {
    // Both choices are locked before touching either board; normal bounce has no reactions.
    for (const id of remaining) bounceCreature(draft, id, events);
    resolveDeaths(draft, events);
  }
  checkHeroDeath(draft, events);
  syncActiveClockPlayer(draft);
  return {state: draft, events};
}

export function resolveMandatoryChoiceOnTimeout(state:GameState): {state:GameState;events:GameEvent[]} {
  return advancePveObjective(state,resolveMandatoryChoiceCoreOnTimeout(state));
}

function resolveMandatoryChoiceCoreOnTimeout(state: GameState): {state: GameState; events: GameEvent[]} {
  const pending = state.pendingBoardKeepChoice;
  if (pending) {
    const {max} = getBoardKeepChoiceBounds(state, pending.playerId);
    const ids = pending.tofuPick?tofuDefaultChoice(state,pending.playerId,pending):pending.casterCardId==='gray-v2-124'?['gray-gacha-stop']:isBlackV2PrivateChoice(pending.outcome)?blackV2ChoiceDefault(state):pending.outcome==='W7_RETURN'||pending.outcome==='BONE_ARMOR' || (isDeckOrder(pending.outcome)&&pending.outcome!=='GRAVE_OFFERING'&&pending.outcome!=='HEROIC_DISCOUNT') || pending.outcome==='REND_WATER' || pending.outcome==='REND_FROST' || pending.outcome==='CORPSE_RECAST' || pending.outcome==='GOLEM'||pending.outcome==='NATURE'||pending.outcome === 'EXILE_SELECTED_DRAW' || pending.outcome === 'HYDRA_GRAVE' || pending.outcome === 'CORPSECRAFT' || pending.outcome==='CITADEL_FORT' || pending.outcome==='CITADEL_TRIBUTE'
      ? [] : getBoardKeepChoiceEligibleIds(state,pending.playerId).slice(0,max);
    return handleResolveBoardKeepChoice(state, {type: 'RESOLVE_BOARD_KEEP_CHOICE',
      playerId: pending.playerId, instanceIds: ids});
  }
  return resolveDrawHandChoiceOnTimeout(state);
}

function handleResolveDrawHandChoice(
  state: GameState,
  action: Extract<GameAction, { type: 'RESOLVE_DRAW_HAND_CHOICE' }>,
): { state: GameState; events: GameEvent[] } {
  const pending = state.pendingDrawHandChoice;
  if (state.phase !== 'PLAYING' || !pending || pending.playerId !== action.playerId) {
    throw new Error('No draw hand choice for this player');
  }

  if (pending.destination === 'END_TURN_DISCARD') {
    const selected = action.instanceIds;
    if (!validEndTurnDiscardChoice(state, action.playerId, selected)) {
      throw new Error('Choose exactly the excess cards from your own hand');
    }
    const draft = cloneGameState(state);
    const player = draft.players[action.playerId];
    const ids = new Set(selected);
    const events: GameEvent[] = [];
    for (const card of player.hand) {
      if (!ids.has(card.instanceId)) continue;
      const def = findCardDef(card.cardId);
      if (def) addCardToGraveyard(draft, action.playerId, card, events, def.collectible);
      gbrRedDiscard(draft,action.playerId,card,events);noteTofuDiscard(draft,action.playerId,card,events);
    }
    player.hand = player.hand.filter(card => !ids.has(card.instanceId));
    if (ids.size > 0) player.hiddenZoneEpoch = (player.hiddenZoneEpoch ?? 0) + 1;
    delete draft.pendingDrawHandChoice;
    if (selected.length > 0) {
      events.push({
        id: allocEventId(draft), type:'DRAW_HAND_CHOICE_RESOLVED', playerId:action.playerId,
        destination:pending.destination, discardedCount:selected.length,
      });
    }
    finishTurnTransition(draft, action.playerId, events);
    return {state:draft, events};
  }

  if(isEdenHandChoice(pending.destination)){
    if(!validEdenHandChoice(state,action.playerId,pending.destination,action.instanceIds))throw new Error('Invalid Eden hand choice');
    const draft=cloneGameState(state),events:GameEvent[]=[];
    settleEdenHandChoice(draft,action.playerId,pending.destination,action.instanceIds,events);
    return {state:draft,events};
  }
  if(isMidasHandChoice(pending.destination)){
    if(!validMidasHandChoice(state,action.playerId,action.instanceIds))throw new Error('Invalid Midas payment selection');
    const draft=cloneGameState(state);
    const events:GameEvent[]=[];
    settleMidasHandChoice(draft,action.playerId,action.instanceIds!,events);
    return {state:draft,events};
  }
  if (pending.destination === 'GRAY_DRAGON_EYES') {
    if (!validGrayDragonEyesChoice(state,action.playerId,action.instanceIds)) throw new Error('Choose the allowed number of distinct cards from the top ten');
    const draft=cloneGameState(state);
    const player=draft.players[action.playerId];
    const ids=new Set(action.instanceIds);
    const chosen=player.deck.filter(card=>ids.has(card.instanceId));
    player.deck=player.deck.filter(card=>!ids.has(card.instanceId));
    player.hand.push(...chosen);
    player.hiddenZoneEpoch=(player.hiddenZoneEpoch??0)+1;
    delete draft.pendingDrawHandChoice;
    syncActiveClockPlayer(draft);
    // Reveal neither candidates nor chosen card IDs in the shared game log.
    return {state:draft,events:[{id:allocEventId(draft),type:'DRAW_HAND_CHOICE_RESOLVED',
      playerId:action.playerId,destination:pending.destination}]};
  }
  if (action.instanceIds !== undefined) throw new Error('This choice accepts one card');
  if (pending.destination==='HOUSEKEEPER_BOTTOM') {
    const draft=cloneGameState(state);
    const player=draft.players[action.playerId];
    const top=player.deck.slice(0,3);
    const discarded=top.find(c=>c.instanceId===action.instanceId);
    if (!discarded || top.length!==3) throw new Error('Choose a card from the top three');
    const kept=top.filter(c=>c.instanceId!==discarded.instanceId)
      .sort((a,b)=>getCardDef(a.cardId).cost-getCardDef(b.cardId).cost);
    player.deck.splice(0,3,...kept);
    player.deck.push(discarded);
    player.hiddenZoneEpoch=(player.hiddenZoneEpoch??0)+1;
    delete draft.pendingDrawHandChoice;
    const events:GameEvent[]=[{id:allocEventId(draft),type:'DRAW_HAND_CHOICE_RESOLVED',
      playerId:action.playerId,destination:pending.destination}];
    if (draft.turnStep==='COMBAT_TRICKS') advanceCombatTricksAfterInstant(draft,action.playerId,events);
    syncActiveClockPlayer(draft);
    return {state:draft,events};
  }

  const selectedIdx = state.players[action.playerId].hand.findIndex(
    (card) => card.instanceId === action.instanceId,
  );
  if (selectedIdx < 0) throw new Error('Choose a card in your current hand');

  const draft = cloneGameState(state);
  const events: GameEvent[] = [];
  const player = draft.players[action.playerId];
  const selected = player.hand[selectedIdx];
  if(pending.eligibleInstanceIds&&!pending.eligibleInstanceIds.includes(selected.instanceId))throw new Error('Choose one of the cards drawn by this spell');
  if(isBatchNineHand(pending.destination)){
    const side=action.playerId;
    if(!batchNineHandCards(draft,side,pending.destination).some(c=>c.instanceId===selected.instanceId))
      throw new Error('Choose an eligible card in your own hand');
    delete draft.pendingDrawHandChoice;
    if(pending.destination==='BURY_SOUL'){
      player.hand.splice(selectedIdx,1);
      addCardToGraveyard(draft,side,selected,events,false);
      const other=draft.players[getOpponentId(side)];
      const pool=[...other.graveyard],picked:CardInstance[]=[];
      for(let i=0;i<3&&pool.length;i++){
        const roll=nextInt(draft.rngState,pool.length);
        draft.rngState=roll.nextState;
        picked.push(pool.splice(roll.value,1)[0]!);
      }
      transferGraveCards(draft,other.id,side,picked,events);
    }else{
      const current=Math.max(0,(getCardDef(selected.cardId).manaCost.colored.BLUE??0)-(selected.coloredManaDiscount?.BLUE??0));
      selected.coloredManaDiscount={...selected.coloredManaDiscount,BLUE:(selected.coloredManaDiscount?.BLUE??0)+Math.min(3,current)};
      const pool=player.hand.filter(c=>c!==selected);
      if(pool.length){
        const roll=nextInt(draft.rngState,pool.length);
        draft.rngState=roll.nextState;
        const taxed=pool[roll.value]!;
        taxed.coloredManaDiscount={...taxed.coloredManaDiscount,BLUE:(taxed.coloredManaDiscount?.BLUE??0)-3};
      }
    }
    syncActiveClockPlayer(draft);
    return {state:draft,events};
  }
  if (pending.destination==='BURY_CREATURE' && findCardDef(selected.cardId)?.type!=='CREATURE')
    throw new Error('Choose a Creature in your current hand to bury');
  if (pending.destination === 'FORGE_DRILL' && !canChooseForgeDrill(selected)) {
    throw new Error('Choose a Creature in your current hand');
  }
  delete draft.pendingDrawHandChoice;
  if (pending.destination === 'FORGE_DRILL') {
    applyHandBurnMark(draft, action.playerId, selected, 'DRILL');
  } else {
    player.hand.splice(selectedIdx, 1);
  }

  if (pending.destination === 'BOTTOM') {
    // Keep this physical instance (and any global Red deadline) at the very bottom.
    player.deck.push(selected);
    player.hiddenZoneEpoch = (player.hiddenZoneEpoch ?? 0) + 1;
  } else if (pending.destination === 'BURY_CREATURE') {
    addCardToGraveyard(draft,action.playerId,selected,events,getCardDef(selected.cardId).collectible);
    for(let i=0;i<3;i++)addCardToGraveyard(draft,action.playerId,
      {cardId:'dec12-black-002',instanceId:allocInstanceId(draft)},events,false);
  } else if (pending.destination === 'DISCARD') {
    // Normal discard is public; noncollectible cards do not pay resources.
    const def = findCardDef(selected.cardId);
    if (def) addCardToGraveyard(draft, action.playerId, selected, events, def.collectible);
    gbrRedDiscard(draft,action.playerId,selected,events);noteTofuDiscard(draft,action.playerId,selected,events);
  }

  // The identity of a Green choice is not announced in the event stream.
  events.push({
    id: allocEventId(draft),
    type: 'DRAW_HAND_CHOICE_RESOLVED',
    playerId: action.playerId,
    destination: pending.destination,
  });

  if (draft.turnStep === 'COMBAT_TRICKS') {
    advanceCombatTricksAfterInstant(draft, action.playerId, events);
  }
  syncActiveClockPlayer(draft);
  return { state: draft, events };
}

/** Complete a mandatory choice before allowing any clock-driven turn advance. */
export function resolveDrawHandChoiceOnTimeout(
  state: GameState,
): { state: GameState; events: GameEvent[] } {
  const pending = state.pendingDrawHandChoice;
  if (!pending) return { state, events: [] };

  if (pending.destination === 'END_TURN_DISCARD') {
    const ids = chooseEndTurnDiscards(state, pending.playerId);
    return handleResolveDrawHandChoice(state, {
      type:'RESOLVE_DRAW_HAND_CHOICE', playerId:pending.playerId, instanceId:ids[0] ?? '', instanceIds:ids,
    });
  }

  if (pending.destination === 'GRAY_DRAGON_EYES') {
    const ids=grayDragonEyeCandidates(state,pending.playerId)
      .slice(0,grayDragonEyesBounds(state.players[pending.playerId])).map(card=>card.instanceId);
    return handleResolveDrawHandChoice(state,{type:'RESOLVE_DRAW_HAND_CHOICE',playerId:pending.playerId,
      instanceId:ids[0]??'',instanceIds:ids});
  }

  if(isEdenHandChoice(pending.destination)){
    const ids=edenHandCandidates(state,pending.playerId,pending.destination).slice(0,edenHandBounds(state,pending.playerId,pending.destination).min).map(c=>c.instanceId);
    return handleResolveDrawHandChoice(state,{type:'RESOLVE_DRAW_HAND_CHOICE',playerId:pending.playerId,instanceId:ids[0]??'',instanceIds:ids});
  }
  if(isMidasHandChoice(pending.destination)){
    const ids=autoMidasHandChoice(state,pending.playerId);
    return handleResolveDrawHandChoice(state,{type:'RESOLVE_DRAW_HAND_CHOICE',playerId:pending.playerId,instanceId:ids[0]??'',instanceIds:ids});
  }
  const fallback = isBatchNineHand(pending.destination)?batchNineHandCards(state,pending.playerId,pending.destination)[0]:pending.destination==='HOUSEKEEPER_BOTTOM' ? state.players[pending.playerId].deck[2] : state.players[pending.playerId].hand.find(card =>
    (!pending.eligibleInstanceIds||pending.eligibleInstanceIds.includes(card.instanceId)) &&
    (pending.destination !== 'FORGE_DRILL' || canChooseForgeDrill(card)) &&
    (pending.destination !== 'BURY_CREATURE' || findCardDef(card.cardId)?.type==='CREATURE'));
  if (!fallback) {
    // Defensive recovery for a stale or externally constructed state.
    const recovered = cloneGameState(state);
    delete recovered.pendingDrawHandChoice;
    syncActiveClockPlayer(recovered);
    return { state: recovered, events: [] };
  }
  return handleResolveDrawHandChoice(state, {
    type: 'RESOLVE_DRAW_HAND_CHOICE',
    playerId: pending.playerId,
    instanceId: fallback.instanceId,
  });
}

function handleConcede(
  state: GameState,
  action: Extract<GameAction, { type: 'CONCEDE' }>,
): { state: GameState; events: GameEvent[] } {
  if (state.phase === 'GAME_OVER') {
    throw new Error('Match is already over');
  }

  const draft = cloneGameState(state);
  const events: GameEvent[] = [];
  const opponentId = getOpponentId(action.playerId);
  const winner = opponentId === 'player' ? 'PLAYER_WIN' : 'AI_WIN';

  draft.winner = winner;
  draft.endReason = 'CONCEDE';
  draft.phase = 'GAME_OVER';
  delete draft.pendingDrawHandChoice;
  delete draft.pendingBoardKeepChoice;
  draft.combat = null;
  draft.clock.activeClockPlayer = null;

  events.push({
    id: allocEventId(draft),
    type: 'GAME_OVER',
    winner,
    reason: 'CONCEDE',
    turnNumber: draft.turnNumber,
  });

  return { state: draft, events };
}

/**
 * Pure, deterministic state transition function for all v3 GameActions.
 * Never mutates the input state; throws an explicit Error on illegal actions.
 */
function dispatchCoreAction(
  state: GameState,
  action: GameAction,
): { state: GameState; events: GameEvent[] } {
  if (
    state.pendingDrawHandChoice &&
    action.type !== 'RESOLVE_DRAW_HAND_CHOICE' &&
    action.type !== 'TICK_CLOCK' &&
    action.type !== 'CONCEDE'
  ) {
    throw new Error('Choose a card from your hand before continuing');
  }

  if (state.pendingBoardKeepChoice && action.type !== 'RESOLVE_BOARD_KEEP_CHOICE' &&
      action.type !== 'TICK_CLOCK' && action.type !== 'CONCEDE') {
    throw new Error('Both players must finish the board choice first');
  }

  switch (action.type) {
    case 'CAST_SALVAGE':
    case 'RECOVER_SALVAGE':
    case 'SET_DIVE': {
      const draft=cloneGameState(state),events:GameEvent[]=[];
      if(action.type==='CAST_SALVAGE')castSalvage(draft,action.playerId,action.instanceId,action.slot,action.amount,events);
      else if(action.type==='RECOVER_SALVAGE')recoverChest(draft,action.playerId,action.chestId,action.instanceIds,events);
      else setDive(draft,action.playerId,action.instanceId,action.level,action.targetInstanceId,events);
      checkHeroDeath(draft,events);
      return {state:draft,events};
    }
    case 'RESOLVE_BOARD_KEEP_CHOICE':
      return handleResolveBoardKeepChoice(state, action);
    case 'RESOLVE_DRAW_HAND_CHOICE':
      return handleResolveDrawHandChoice(state, action);
    case 'CONFIRM_MULLIGAN':
      return handleConfirmMulligan(state, action);
    case 'PICK_TURN_MANA':
      return handlePickTurnMana(state, action);
    case 'PLAY_CARD':
      return handlePlayCard(state, action);
    case 'CAST_SOUL_HARVEST':
      return handleCastSoulHarvest(state, action);
    case 'ACTIVATE_ABILITY':
      return handleActivateAbility(state, action);
    case 'USE_GRAVEYARD_RESOURCE':
      return handleUseGraveyardResource(state, action);
    case 'TICK_CLOCK':
      return handleTickClock(state, action);
    case 'ENTER_COMBAT':
      return handleEnterCombat(state, action);
    case 'TOGGLE_ATTACKER':
      return handleToggleAttacker(state, action);
    case 'CONFIRM_ATTACKERS':
      return handleConfirmAttackers(state, action);
    case 'ASSIGN_BLOCKER':
      return handleAssignBlocker(state, action);
    case 'CONFIRM_BLOCKERS':
      return handleConfirmBlockers(state, action);
    case 'PASS_COMBAT_TRICKS':
      return handlePassCombatTricks(state, action);
    case 'END_TURN':
      return handleEndTurn(state, action);
    case 'CONCEDE':
      return handleConcede(state, action);
  }
}

const LEVIATHAN_HAND_IDS: ReadonlySet<string>=new Set(LEVIATHAN_PIECES);

/** Sandbox hook. Run after the action, without emitting hidden hand identity events. */
export function dispatchAction(state:GameState,action:GameAction):{state:GameState;events:GameEvent[]} {
  if (state.phase === 'PLAYING' && action.type !== 'TICK_CLOCK' &&
      action.type !== 'CONCEDE' && action.type !== 'END_TURN' &&
      !(action.type === 'RESOLVE_DRAW_HAND_CHOICE' && state.pendingDrawHandChoice?.destination === 'END_TURN_DISCARD') &&
      isGrayAfk(state, action.playerId)) {
    throw new Error('AFK: only ending your turn is allowed');
  }
  const out=dispatchCoreAction(state,action);
  if(out.state!==state){promoteW7Choice(out.state);nextMyrChoice(out.state);resumeGrayV2OwlDraw(out.state,out.events);if(out.state.phase==='PLAYING'&&!out.state.pendingBoardKeepChoice&&!out.state.pendingDrawHandChoice){offerGrayV2TimelineSetup(out.state);syncActiveClockPlayer(out.state);}}
  if(out.state!==state)for(const seat of Object.values(out.state.players))for(const phased of seat.phasedOut){delete phased.minion.w7Oath;delete phased.minion.coreWhiteOath;delete phased.minion.coreWhitePriestDueTurn;}
  if(out.state!==state&&out.state.phase==='PLAYING'){
    if(out.events.some(e=>e.type==='TIME_OF_DAY_CHANGED'&&e.to==='NIGHT'))settleNightHounds(out.state,out.events);
    offerAbyssalStrike(out.state);
  }
  if(out.state!==state&&out.state.phase==='PLAYING'&&out.state.players.player.board.concat(out.state.players.ai.board).some(m=>m?.diveState?.target)){
    settleDivePressure(out.state,out.events);checkHeroDeath(out.state,out.events);
  }
  timeNoteAction(state,out.state,action,out.events);
  if(out.state!==state)checkClockExpiration(out.state,out.events);
  if(out.state!==state){emberDaybreak(out.state,state.timeOfDay,out.events);if(out.state.phase==='PLAYING')gbrRedSync(out.state,out.events);}
  if(out.state!==state){settleTofuCampaign(out.state,out.events);settleAltars(out.state,out.events);}
  noteGrayBrideTurnActivity(state,out.state,action,out.events);
  noteGrayV2Activity(state,out.state,action,out.events);
  grayV2OnPlay(state,out.state,action,out.events);
  // An AFK seat cannot hold up a mandatory prompt or force the opponent to wait through combat.
  while (out.state.phase === 'PLAYING') {
    const current = out.state;
    const choiceOwner = current.pendingBoardKeepChoice?.playerId ?? current.pendingDrawHandChoice?.playerId;
    let next: typeof out | undefined;
    if (choiceOwner) {
      // Cleanup discard is part of ending a turn, including an AFK turn.
      if (current.pendingDrawHandChoice?.destination === 'END_TURN_DISCARD' || !isGrayAfk(current, choiceOwner)) break;
      next = resolveMandatoryChoiceCoreOnTimeout(current);
    } else if (current.turnStep === 'DECLARE_BLOCKERS' && current.combat && isGrayAfk(current, current.combat.defendingPlayer)) {
      next = handleConfirmBlockers(current, {type:'CONFIRM_BLOCKERS',playerId:current.combat.defendingPlayer,assignments:{}});
    } else if (current.turnStep === 'COMBAT_TRICKS' && current.combat && isGrayAfk(current, current.combat.priorityPlayer)) {
      next = handlePassCombatTricks(current, {type:'PASS_COMBAT_TRICKS',playerId:current.combat.priorityPlayer});
    }
    if (!next || next.state === current) break;
    out.state = next.state;
    out.events.push(...next.events);
  }
  if(out.state!==state){
    pruneMidasCrown(out.state,action.type==='PLAY_CARD'?action.instanceId:undefined);
    for(const side of ['player','ai'] as const){
      const p=out.state.players[side];
      if(p.altars?.some(a=>a?.cardId==='dec13-midas-034'))crownTransform(out.state,side);
      mergeMidasGold(out.state,side,out.events);
      checkpointQueenBands(p);
      for(const c of [...p.hand,...p.deck])if(c.cardId===eggId&&(c.handAttackBonus??0)>0){
        c.myrEgg??=rollNewMyrEgg(out.state);const total=(c.myrEgg.attackBuffRemainder??0)+(c.handAttackBonus??0);c.handAttackBonus=0;c.myrEgg.attackBuffRemainder=total%2;
        if(Math.floor(total/2)>0)advanceEggs(out.state,side,out.events,Math.floor(total/2),undefined,false,c.instanceId);
      }
      if(out.state.phase==='PLAYING')applyMidasStrikeAura(out.state,side,out.events);
    }
  }
  if(out.state===state||out.state.phase!=='PLAYING') return advancePveObjective(state,out);
  const draft=out.state;
  const bleedingProcs=out.events.filter(event=>event.type==='STATUS_TRIGGERED'&&event.status==='bleeding').length;
  const cleaner=bleedingProcs>0 ? findCardDef('dec12-black-045') : undefined;
  if(cleaner) for(const owner of ['player','ai'] as const) {
    const player=draft.players[owner];
    for(let i=0;i<bleedingProcs;i++) {
      const slot=chooseFreeBoardSlot(player);
      const index=player.deck.findIndex(card=>card.cardId===cleaner.id);
      if(slot===undefined||slot<0||index<0)break;
      const card=player.deck.splice(index,1)[0]!;
      player.hiddenZoneEpoch=(player.hiddenZoneEpoch??0)+1;
      placeMinionInSlot(draft,owner,cleaner,card.instanceId,slot,
        {bonusAttack:card.handAttackBonus,bonusHealth:card.handHealthBonus,coloredManaDiscount:card.coloredManaDiscount},out.events);
    }
  }
  for(const owner of ['player','ai'] as const) {
    const p=draft.players[owner];
    if(!draft.pendingDrawHandChoice && p.hand.length>=2 && p.hand.some(c=>FROST_COMBO_PARTS.has(c.cardId)))combineFrostHand(draft,owner);
    if(!draft.pendingDrawHandChoice && p.hand.length>=4 && p.hand.some(c=>LEVIATHAN_HAND_IDS.has(c.cardId))) {
      p.hand=combineLeviathanHand(p.hand,()=>allocInstanceId(draft));
    }
  }
  syncValerianSunlightBurn(draft,out.events);
  const eresaChanged=syncEresaForms(draft);
  const hydraQueenChanged=syncHydraQueenForms(draft);
  const hydraEggChanged=out.state!==state&&settleHydraEggs(draft);
  if(syncEvangelineForms(draft)||eresaChanged||hydraQueenChanged||hydraEggChanged){resolveDeaths(draft,out.events);checkHeroDeath(draft,out.events);}
  return advancePveObjective(state,out);
}
