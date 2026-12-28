import {planRedLiteSpell,redLiteTier} from '@/vfx/redLite';
import {JURASSIC_ID,planMillionYearEntry,planMillionYearResult,millionYearDuration} from '@/vfx/millionYearVfx';
import { grayV2ActingSeat,isGrayV2AutoTurn } from '@/engine/grayV2Timeline';
import {GRAY_V2_CINEMATIC_IDS,GRAY_V2_CINEMATIC_REDUCED_MS} from '@/vfx/grayV2Cinematic';
import{MONUMENT_ID,monumentDuration,planMonumentEntry,planMonumentResult}from '@/vfx/heroicMonument';
import {MIDAS_CASTLE_ID,castleDuration,planMidasCastleEntry,planMidasCastleRoll} from '@/vfx/midasCastle';
import {EXCALIBUR_ID,EXCALIBUR_MS,EXCALIBUR_REDUCED_MS,planExcalibur} from '@/vfx/excalibur';
import {ROYAL_MOBILIZATION_ID,MOBILIZE_MS,MOBILIZE_REDUCED_MS} from '@/vfx/royalMobilization';
import {IMPERIAL_COMMAND_ID,IMPERIAL_MS,IMPERIAL_REDUCED_MS} from '@/vfx/imperialCommand';
import {UNCLOTHED_KING_ID,kingDuration,planUnclothedKing} from '@/vfx/unclothedKing';
import {NO_RETREAT_ID,NO_RETREAT_MS,NO_RETREAT_REDUCED_MS,noRetreatResult} from '@/vfx/noRetreat';
import {contractMarkAmount,planContractGain,planContractUse} from '@/vfx/bloodContract';
import {RESTLESS_DEAD_ID,RESTLESS_DEAD_MS,RESTLESS_DEAD_REDUCED_MS,planRestlessDead} from '@/vfx/restlessDead';
import {BLOOD_ARMY_ID,BLOOD_ARMY_MS,BLOOD_ARMY_REDUCED_MS,planBloodArmy} from '@/vfx/bloodArmy';
import {SKELETON_SWORD_ID,SKELETON_SWORD_MS,SKELETON_SWORD_REDUCED_MS,planSkeletonSword} from '@/vfx/skeletonSword';
import {VAMPIRE_MANOR_ID,manorDuration,planManorEntry,planManorResult} from '@/vfx/vampireManor';
import {NECROPOLIS_ID,necropolisDuration,planNecropolisEntry,planNecropolisTransfer} from '@/vfx/forgottenNecropolis';
import {SKELETON_ARMY_ID,SKELETON_ARMY_MS,SKELETON_ARMY_REDUCED_MS,planSkeletonArmy} from '@/vfx/skeletonArmy';
import {MADNESS_ID,madnessDuration,planMadness} from '@/vfx/madnessInfusion';
import {GARDEN_ID,GARDEN_ENTER_MS,GARDEN_TAP_MS,GARDEN_REDUCED_MS,gardenBankDelta,gardenTapResult,planGardenEntry,planGardenTap,planGardenBank,updateGardenVisualReserve} from '@/vfx/edenGarden';
import {TOFU_FAREWELL_ID,FAREWELL_MS,FAREWELL_REDUCED_MS,farewellResult} from '@/vfx/tofuFarewell';
import {EDEN_EDICT_ID,EDICT_MS,EDICT_REDUCED_MS,edictResult} from '@/vfx/edenEdict';
import {CATHEDRAL_JUDGMENT_ID,JUDGMENT_INTRO_MS,JUDGMENT_REDUCED_MS,judgmentLedger,isJudgmentHit,planJudgmentShot} from '@/vfx/cathedralJudgment';
import {WILD_WRATH_ID,WILD_WRATH_MS,WILD_WRATH_REDUCED_MS,wildWrathResult} from '@/vfx/wildWrath';
import {FOREST_WRATH_ID,WRATH_MS,WRATH_REDUCED_MS,forestWrathResult} from '@/vfx/forestWrath';
import { isDeckCardAvailable } from '@/engine/deckVisibility';
import {w7MichaelChoiceNeeded} from "@/engine/w7Mechanics";
import { canCastSoulHarvest } from '@/engine/validation';
import {nextTimeCastPicker,TIME_DRAGON,type TimeChoice} from '@/components/grayTimeIds';
import {getEmberSpiritFuel} from '@/engine/redEmber';
import {isEdenHandChoice,validEdenHandChoice} from '@/engine/whiteEden';
import {FROST_AVATAR_RITUAL,getFrostAvatarOptions} from '@/engine/frostWave';
import {validMidasHandChoice} from '@/engine/midas';
import { isAiPriority, chooseAutoPrimaryManaColor, buildSafeAiFallback,computeAutoSeatAction, type PveMove, type PveTicket } from '@/engine/pveActions';
import {validEndTurnDiscardChoice} from '@/engine/endTurnHandLimit';
import {validGrayDragonEyesChoice} from '@/engine/grayDragonEyes';
import { VAMPIRE_MANOR_MAID_ID } from '@/vfx/legendarySummon';
import {
  cancelActiveCutscene,
  actualCreatureFormCinematic,
  collectCreatureFormCinematics,
  creatureCinematicIdForEvent,
  hasPlayedGrokCreatureInBatch,
  markCutscenePlayedForEvent,
  playCardCutscene,
  shouldPlayCardCutscene,
  wasCutscenePlayedForEvent,
} from '@/vfx/cardCutscenes';
import { localBotReplay } from '../storage/localBotReplay';
import type { BotReplayProfile } from '../engine/botReplayProfile';
import { createCardPractice } from '@/engine/cardPractice';
import { createPveNpcMatch, PVE_NPC_MATCHES } from '@/engine/pveNpcMatches';
import { applyVerifiedPveVictory, PVE_STAGES_PER_CHAPTER, type PveProgress } from '@/engine/pveProgress';
import { loadLocalPveProgress, saveLocalPveProgress } from '@/storage/localPveProgress';
import { appendRecap, type RecapEntry } from './matchRecap';
import { DECK_SIZE } from '@/engine/types';
import { computeAiActionAsync, prewarmAiWorker, terminateAiWorker } from '@/workers/aiWorkerClient';
import { markMatchBootStart, releaseIdleVfxMemory } from '@/components/arena3d/arenaBootPerf';
import { readViewportMode } from '@/hooks/useViewportMode';
import { create } from 'zustand';
import {
  BURN_DURATION_MS,
  canActivateAbility,
  canAttackCreature,
  canPlayCard,
  canUseGraveyardResource,
  chooseFreeBoardSlot,
  cloneManaPool,
  computeAiMulligan,
  createEmptyManaPool,
  createEmptyStatuses,
  createMatch,
  dispatchAction as reduceAction,
  endTurnOnTimeout as reduceTimeout,
  resolveMandatoryChoiceOnTimeout as reduceChoice,
  findCardDef,
  getAllDecks,
  getCardDef,
  getColorDef,
  getFreeBoardSlots,
  getAdjacentMoveSlots,
  getMaxAffordableX,
  withInstanceManaCost,
  getOpponentId,
  getResourceMeta,
  getValidBlockTargets,
  getValidTargetsForCard,
  isValidMultiCreatureSelection,
  getBoardSlotPairOptions,
  getValidAbilityTargets,
  getValidGraveyardResourceTargets,
  nextInt,
} from '@/engine';
import type {
  AiDifficulty,
  CardDefinition,
  DeckPreset,
  FieldInstance,
  GameAction,
  GameEvent,
  GameState,
  ManaColor,
  ManaCost,
  MinionInstance,
  PlayerId,
  PlayerState,
  StatusKind,
  SelectedCreatureRef,
  BoardSlotPair,
  TargetRef,
} from '@/engine';
import {
  validateCustomDeck,
  deleteCustomDeck as deleteCustomDeckFromStorage,
  loadCustomDecks,
  saveCustomDeck as saveCustomDeckToStorage,
} from '@/storage/customDecks';
import { loadAudioSettings, saveAudioSettings } from '@/storage/audioSettings';
import { audioBus } from '@/audio/audioBus';
import { bgm } from '@/audio/bgm';
import { sfx } from '@/audio/sfx';
import {
  getSavedDisplayName,
  getSavedSessionToken,
  HIDDEN_CARD_ID,
  onlineClient,
  saveSessionToken,
  rankedPvpEnabled,
  isRankedServerReady,
  type ConnectionStatus,
  type OnlineDeckSubmission,
  type ServerMessage,
} from '@/net/onlineClient';
import {
  getBoardSideCenter,
  getGraveyardCenter,
  getDeckCenter,
  getMatchClockCenter,
  getFieldCenter,
  getLandCenter,
  getSlotCenter,
  getTargetCenter,
  reactToCardHit,
  reactToHeroHit,
  resolveCardVfxElement,
  vfxBus,
  vfxClock,
} from '@/vfx';
import { LEDGER_ID, LEDGER_ARMOR_MS, ledgerResolvedEvents } from '@/vfx/sevenCities';
import { TIME_DUEL_ID,TIME_DUEL_IMPACT_MS } from '@/vfx/timeDuel';
import { COSMIC_RESET_ID, planCosmicReset } from '@/vfx/cosmicReset';
import { TIME_FIELD_ID, isTimeFieldPhase, planTimeFieldImpact } from '@/vfx/timeField';
import { FOREST_RECLAIM_ID, FOREST_RECLAIM_IMPACT_MS } from '@/vfx/forestReclaim';
import { PRIMEVAL_FOREST_ID, PRIMEVAL_FOREST_IMPACT_MS } from '@/vfx/primevalForest';
import { SIN_JUDGE_ID, SIN_JUDGE_VERDICT_MS } from '@/vfx/sinJudge';
import { ARCANE_CODEX_ID, codexHandCardPoint, getNewCodexHandIds } from '@/vfx/arcaneCodex';
import { planResolvedSpellImpact, planSpellShowcase } from '@/vfx/spellShowcase';
import {allowLegendaryAnimation, isLegendaryTokenSummon, legendaryAnimationDelay} from '@/vfx/legendaryAnimationPolicy';
import {planGrayV2ResolvedCinematic} from '@/vfx/grayV2Cinematic';
import { HYDRA_GOD_SANCTUARY, planGreenSpell } from '@/vfx/greenSpellFx';
import { ARCANE_SPHERE_ID, ARCANE_SPHERE_IMPACT_MS } from '@/vfx/arcaneSphere';
import {HEDGEHOG_HAVEN_ID,HAVEN_MS,HAVEN_REDUCED_MS,havenResult,havenLacerations} from '@/vfx/hedgehogHaven';
import {ANCIENT_GROVE_ID,GROVE_MS,GROVE_REDUCED_MS,groveSummonEvents,planAncientGrove} from '@/vfx/ancientGrove';
import {ANIMAL_BARROW_ID,BARROW_MS,BARROW_REDUCED_MS,barrowResolutionEvents,planAnimalBarrow} from '@/vfx/animalBarrow';
import {WILD_GATHERING_ID,WILD_GATHERING_MS,WILD_GATHERING_REDUCED_MS} from '@/vfx/wildGathering';
import {NATURAL_SELECTION_ID,NATURAL_SELECTION_MS,NATURAL_SELECTION_REDUCED_MS,selectionResults} from '@/vfx/naturalSelection';
import {FROSTWATER_ID,FROSTWATER_FIRST_MS,FROSTWATER_FLIGHT_MS,planFrostwaterStrike} from '@/vfx/frostwaterSwords';
import {HELL_SUN_ID,HELL_SUN_MS,HELL_SUN_REDUCED_MS} from '@/vfx/hellSun';
import {INFERNAL_PILLARS_ID,INFERNAL_PILLAR_RISE_MS,planInfernalPillar} from '@/vfx/infernalPillars';
import {SOLAR_WALL_ID,SOLAR_WALL_MS,SOLAR_WALL_REDUCED_MS,planSolarWallPenalty} from '@/vfx/solarWall';
import { FATE_SUN_ID,FATE_SUN_MS,FATE_SUN_REDUCED_MS,FATE_SUN_LAND_MS,planFateSun,fateFaceLabel,fateGuessResults } from '@/vfx/fateOfSun';
import { SUN_DICE_ID, SUN_DICE_MS, SUN_DICE_REDUCED_MS, SUN_DICE_LAND_MS, planSunDiceRoll, sunDiceOutcome } from '@/vfx/sunDice';
import { DOOM_EXILE_VISUAL_MS, DOOM_SPELL_ID } from '@/vfx/doomBlackHole';
import { PURPLE_BLACK_HOLE_EXILE_VISUAL_MS } from '@/vfx/purpleBlackHole';
import { PURPLE_BLACK_HOLE } from '@/vfx/purpleManorCinematics';
import { GRAY_CLAW_ID, planGrayClawImpact } from '@/vfx/grayTimeSpellFx';
import type { FxQuality, Point, VfxElement, VfxPreset } from '@/vfx';

export type ActionLogKind =
  | 'turn'
  | 'card'
  | 'combat'
  | 'damage'
  | 'heal'
  | 'buff'
  | 'death'
  | 'system';

export interface ActionLogEntry {
  id: string;
  turn: number;
  playerId: PlayerId;
  text: string;
  textEn?: string;
  kind: ActionLogKind;
  previewCardId?: string;
  recap?: RecapEntry;
}

export interface FloatingIndicator {
  id: string;
  target: TargetRef;
  amount: number;
  kind: 'damage' | 'heal' | 'armor' | 'guard';
}

export type InteractionState =
  | { mode: 'IDLE' }
  | {
      mode: 'CARD_TARGET';
      instanceId: string;
      cardId: string;
      validTargets: TargetRef[];
      origin: Point;
      pendingBoardIndex?: number;
      pendingSlotIndex?: number;
      pendingXValue?: number;
      pendingCastMode?: string;
      pendingOverheat?: boolean|'FLAME';
      pendingEmberGraveIds?: string[];
      isPlacedPreview?: boolean;
    }
  | {
      mode: 'SLOT_PICK';
      instanceId: string;
      cardId: string;
      slotKind: 'CREATURE';
      moveDestinationOwner?: PlayerId;
      validSlots: number[];
      blockedSlot?: number;
      origin: Point;
      pendingXValue?: number;
      pendingTarget?: TargetRef;
    }
  | {
      mode: 'ABILITY_TARGET';
      sourceKind: 'MINION' | 'FIELD';
      instanceId: string;
      cardId: string;
      abilityId: string;
      validTargets: TargetRef[];
      origin: Point;
      pendingXValue?: number;
    }
  | {
      mode: 'RESOURCE_TARGET';
      color: ManaColor;
      validTargets: TargetRef[];
      origin: Point;
    }
  | {
      mode: 'BLOCK_TARGET';
      blockerInstanceId: string;
      validTargets: TargetRef[];
      origin: Point;
    };

export interface XPickerState {
  mode: 'PLAY_CARD' | 'ACTIVATE_ABILITY' | 'ABILITY_PAYMENT';
  cardId: string;
  instanceId: string;
  sourceKind?: 'MINION' | 'FIELD';
  abilityId?: string;
  maxX: number;
  slotIndex?: number;
  target?: TargetRef;
}

export interface EmoteBanner {
  id: number;
  text: string;
}

const FX_QUALITY_STORAGE_KEY = 'arcane-tcg-fx-quality';
const VFX_PRESET_STORAGE_KEY = 'arcane-tcg-vfx-preset';
const REDUCE_FLASHES_STORAGE_KEY = 'arcane-tcg-reduce-flashes';
const REDUCE_SHAKE_STORAGE_KEY = 'arcane-tcg-reduce-shake';
const DISABLE_LEGENDARY_STORAGE_KEY = 'arcane-tcg-disable-legendary-animations';
const ARENA_CAMERA_ANGLE_STORAGE_KEY = 'arcane-tcg-arena-camera-angle';

export type ArenaCameraAngle = 'cinematic' | 'balanced' | 'tactical';

export const DEFAULT_ARENA_CAMERA_ANGLE: ArenaCameraAngle = 'balanced';

function loadArenaCameraAngle(): ArenaCameraAngle {
  try {
    const raw =
      typeof window === 'undefined'
        ? null
        : window.localStorage.getItem(ARENA_CAMERA_ANGLE_STORAGE_KEY);
    if (raw === 'cinematic' || raw === 'balanced' || raw === 'tactical') return raw;
  } catch {
    // Fallback to default balanced angle when storage is restricted.
  }
  return DEFAULT_ARENA_CAMERA_ANGLE;
}

function saveArenaCameraAngle(angle: ArenaCameraAngle): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(ARENA_CAMERA_ANGLE_STORAGE_KEY, angle);
    }
  } catch {
    // Session-only preference when storage is unavailable.
  }
}

function loadFxQuality(): FxQuality {
  try {
    const preference = typeof window === 'undefined' ? null : window.localStorage.getItem(FX_QUALITY_STORAGE_KEY);
    if (preference === 'low' || preference === 'high') return preference;
  } catch {
    // Browsers that restrict storage can still use the current session's FX control.
  }
  const viewport = readViewportMode();
  return viewport.isMobile && viewport.isTouch ? 'low' : 'high';
}

function saveFxQuality(preference: FxQuality): void {
  try {
    if (typeof window !== 'undefined') window.localStorage.setItem(FX_QUALITY_STORAGE_KEY, preference);
  } catch {
    // The setting remains active for the current session.
  }
}

function loadVfxPreset(): VfxPreset {
  try {
    const raw = typeof window === 'undefined' ? null : window.localStorage.getItem(VFX_PRESET_STORAGE_KEY);
    if (raw === 'minimal' || raw === 'balanced' || raw === 'cinematic') return raw;
  } catch {
    // Fallback to balanced
  }
  return 'balanced';
}

function saveVfxPreset(preset: VfxPreset): void {
  try {
    if (typeof window !== 'undefined') window.localStorage.setItem(VFX_PRESET_STORAGE_KEY, preset);
  } catch {
    // Session only
  }
}

function loadBoolPref(key: string): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

function saveBoolPref(key: string, val: boolean): void {
  try {
    if (typeof window !== 'undefined') window.localStorage.setItem(key, val ? '1' : '0');
  } catch {
    // Session only
  }
}

export interface GameSettings {
  muted: boolean;
  bgmMuted: boolean;
  sfxVolume: number;
  bgmVolume: number;
  turnTimerEnabled: boolean;
  aiDifficulty: AiDifficulty;
  playerColor: ManaColor;
  aiColor: ManaColor | 'random';
  playerDeckId: string;
  aiDeckId: string;
  fxQuality: FxQuality;
  vfxPreset: VfxPreset;
  arenaCameraAngle: ArenaCameraAngle;
  reduceFlashes: boolean;
  reduceShake: boolean;
  disableLegendaryAnimations?: boolean;
  autoPickPrimaryMana: boolean;
}

export interface OpponentRevealState {
  id: string;
  cardId: string;
  manaSpent: number;
}

export interface TurnBannerState {
  id: string;
  text: string;
  subtext: string;
  playerId: PlayerId;
}

export interface HoveredCardInfo {
  cardId: string;
  /** Place battlefield previews on the opposite side of the viewport. */
  previewSide?: 'left' | 'right';
  instanceId?: string;
  attack?: number;
  health?: number;
  maxHealth?: number;
}

export type GameMode = 'BOT' | 'ONLINE';

export interface InspectedCardInfo {
  source: 'HAND' | 'BOARD' | 'FIELD' | 'ALTAR' | 'GRAVEYARD';
  instanceId: string;
  cardId: string;
  ownerId: PlayerId;
}

export interface OnlineState {
  connectionStatus: ConnectionStatus;
  matchId?: string;
  pvpReward?: { amount:number; streak:number; timeBonus:number };
  midasPvpGold?: number;
  displayName: string;
  onlineCount: number;
  queueCount: number;
  activeMatches: number;
  matchmakingStatus: 'IDLE' | 'QUEUING' | 'WAITING_ROOM' | 'IN_MATCH';
  roomJoinPending?: boolean;
  roomCode: string | null;
  opponentName: string | null;
  opponentConnected: boolean;
  reconnectCountdown: number | null;
  rematchRequestedBySelf: boolean;
  rematchRequestedByOpponent: boolean;
  error: string | null;
}

export interface GameStoreAuthHooks {
  persistCustomDeck?: (deck: DeckPreset) => boolean;
  removeCustomDeck?: (deckId: string) => boolean;
  onOnlineMatchEnded?: () => void;
  onPveFinish?: (uid: string, runId: string, moves: PveMove[]) => Promise<import('@/engine/pveProgress').PveMatchResult>;
}

let authHooks: GameStoreAuthHooks | null = null;

export function registerGameStoreAuthHooks(hooks: GameStoreAuthHooks | null): void {
  authHooks = hooks;
}

export interface PveLocalMatchResult {
  npcId: string;
  won: boolean;
  advanced: boolean;
  goldAwarded: number;
}

type CastCardOptions = { castMode?: string; boardSlotPair?: BoardSlotPair; target?: TargetRef; targets?: SelectedCreatureRef[]; slotIndex?: number; xValue?: number; overheat?: boolean|'FLAME'; emberGraveIds?: string[]; timeMode?:TimeChoice };
export type EmberChoice =
  | {kind:'OVERHEAT'|'GRAVE'; cardId:string;instanceId:string;opts:CastCardOptions}
  | {kind:'COMMAND';cardId:string;instanceId:string;abilityId:string};
export interface GameStoreState {
  screen: 'LOBBY' | 'PVE' | 'GAME';
  pveProgress: PveProgress;
  pveAccountId: string | null;
  pveSaving: boolean;
  pveSaveError: boolean;
  setPveAccount: (uid: string | null, progress?: PveProgress) => void;
  retryPveSave: () => void;
  dismissPveSave: () => void;
  pveActiveNpcId: string | null;
  pveLastNpcId: string | null;
  pveLastResult: PveLocalMatchResult | null;
  openPveCampaign: () => void;
  returnToPveCampaign: () => void;
  startPveMatch: (npcId: string, playerDeckId?: string, options?: { seed?: number; instantAnimations?: boolean; ticket?: PveTicket }) => boolean;
  practiceCardId: string | null;
  practiceReturnCardId: string | null;
  startCardPractice: (cardId: string) => void;
  dismissPracticeReturn: () => void;
  gameMode: GameMode;
  online: OnlineState;
  inspectedCard: InspectedCardInfo | null;
  gameState: GameState | null;
  displayState: GameState | null;
  isAnimating: boolean;
  aiThinking: boolean;
  activeEvent: GameEvent | null;
  attackingMinionId: string | null;
  attackTargetRef: TargetRef | null;
  damagedTargets: FloatingIndicator[];
  buffedMinionIds: string[];
  burnedCardAlert: { playerId: PlayerId; cardId: string; id: string } | null;
  aoePulseSide: PlayerId | 'ALL_ENEMIES' | null;
  lethalClimaxPending: boolean;
  opponentRevealCard: OpponentRevealState | null;
  turnBanner: TurnBannerState | null;
  actionLog: ActionLogEntry[];
  recapLog: RecapEntry[];
  interaction: InteractionState;
  xPicker: XPickerState | null;
  emberChoice: EmberChoice | null;
  timeCastPicker:{cardId:string;instanceId:string;mode:'COIN'|'WATCHER'|'PLEDGE'|'TRAVEL'|'WAGER'}|null;
  cancelTimeCastPicker:()=>void;
  castModePicker: { cardId: string; instanceId: string; slotIndex?:number } | null;
  multiTargetPicker: { cardId: string; instanceId: string; xValue?: number; slotIndex?: number } | null;
  pointerPos: Point;
  hoveredCard: HoveredCardInfo | null;
  settings: GameSettings;
  customDecks: DeckPreset[];
  graveyardModalPlayer: PlayerId | null;
  activeEmotes: Record<PlayerId, EmoteBanner | null>;
  turnSecondsLeft: number;
  howToPlayOpen: boolean;

  setDisplayName: (name: string) => void;
  connectOnline: () => void;
  disconnectOnline: () => void;
  tryAutoReconnectOnline: () => void;
  joinQuickMatch: () => void;
  leaveQuickMatch: () => void;
  createPrivateRoom: () => void;
  joinPrivateRoom: (roomCode: string) => void;
  requestRematch: () => void;
  leaveOnlineMatch: () => void;
  clearOnlineError: () => void;
  setInspectedCard: (info: InspectedCardInfo | null) => void;

  updateSettings: (partial: Partial<GameSettings>) => void;
  setCustomDecks: (decks: DeckPreset[]) => void;
  refreshCustomDecks: () => void;
  saveCustomDeck: (deck: DeckPreset) => void;
  deleteCustomDeck: (deckId: string) => void;
  getDeckList: () => DeckPreset[];
  setHowToPlayOpen: (open: boolean) => void;
  setHoveredCard: (card: HoveredCardInfo | null) => void;
  setPointerPos: (pos: Point) => void;
  setInteractionOrigin: (origin: Point) => void;
  setOpponentRevealPinned: (pinned: boolean) => void;
  startMatch: (options?: { instantAnimations?: boolean; seed?: number }) => void;
  confirmMulligan: (replaceInstanceIds: string[]) => void;
  pickTurnMana: (color: ManaColor) => void;
  runSalvage:(action:Extract<GameAction,{type:'CAST_SALVAGE'|'RECOVER_SALVAGE'|'SET_DIVE'}>)=>void;
  selectHandCard: (instanceId: string, origin?: Point) => void;
  resolveDrawHandChoice: (instanceId: string | string[]) => void;
  resolveBoardKeepChoice: (instanceIds: string[]) => void;
  playCard: (
    instanceId: string,
    opts?: CastCardOptions
  ) => void;
  cancelEmberChoice: () => void;
  confirmEmberChoice: (value:boolean|'FLAME'|string[]|number) => void;
  cancelCastModePicker: () => void;
  cancelMultiTargetPicker: () => void;
  playCardToBoard: (instanceId: string, boardIndex?: number, target?: TargetRef) => void;
  startSlotPlacement: (instanceId: string, origin?: Point, blockedSlot?: number) => void;
  commitSlotPlacement: (slotIndex: number) => void;
  openXPicker: (picker: XPickerState) => void;
  confirmXPicker: (xValue: number) => void;
  cancelXPicker: () => void;
  activateAbility: (
    sourceKind: 'MINION' | 'FIELD',
    instanceId: string,
    abilityId: string,
    origin?: Point
  ) => void;
  useGraveyardResource: (
    color: ManaColor,
    opts?: { target?: TargetRef; origin?: Point }
  ) => void;
  tickClock: (deltaMs: number) => void;
  enterCombat: () => void;
  toggleAttacker: (attackerInstanceId: string) => void;
  attackWithAll: () => void;
  confirmAttackers: () => void;
  selectBlocker: (blockerInstanceId: string, origin?: Point) => void;
  assignBlocker: (blockerInstanceId: string, attackerInstanceId: string | null) => void;
  confirmBlockers: () => void;
  passCombatTricks: () => void;
  commitTarget: (target: TargetRef, slotIndex?: number) => void;
  cancelInteraction: () => void;
  openGraveyard: (playerId: PlayerId) => void;
  closeGraveyard: () => void;
  castSoulHarvest: (instanceId: string) => void;
  sendEmote: (text: string) => void;
  endTurn: () => void;
  concede: () => void;
  rematch: () => void;
  returnToLobby: () => void;
  tickTurnTimer: () => void;
}

const DEFAULT_TURN_SECONDS = 60;
const MAX_LOG_ENTRIES = 120;
const AI_ACTION_DELAY_MS = 450;
const EMOTE_DURATION_MS = 2600;

let activeSessionId = 0;
let activeAiSessionId: number | null = null;
const clockTickOrigin = new WeakMap<GameState, GameState>();
const gameplayOriginOf = (state: GameState): GameState => clockTickOrigin.get(state) ?? state;
let instantAnimationsMode = false;
let opponentRevealPinned = false;
let opponentRevealExpired = false;
let aoePulseSeq = 0;
let emoteSeq = 0;
const buffedMinionSeq = new Map<string, number>();
const pendingTimers = new Set<ReturnType<typeof setTimeout>>();

function scheduleTimeout(
  fn: () => void,
  delayMs: number,
  sessionId: number
): ReturnType<typeof setTimeout> {
  const timer = setTimeout(() => {
    pendingTimers.delete(timer);
    if (sessionId !== activeSessionId) return;
    fn();
  }, delayMs);
  pendingTimers.add(timer);
  return timer;
}

function sleepForSession(delayMs: number, sessionId: number): Promise<boolean> {
  if (delayMs <= 0 || instantAnimationsMode) {
    return Promise.resolve(sessionId === activeSessionId);
  }
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pendingTimers.delete(timer);
      resolve(sessionId === activeSessionId);
    }, delayMs);
    pendingTimers.add(timer);
  });
}

function clearAllPendingTimers(): void {
  for (const timer of pendingTimers) {
    clearTimeout(timer);
  }
  pendingTimers.clear();
}

export { isAiPriority } from '@/engine/pveActions';
export function isPlayerPriority(state: GameState): boolean {
  if (state.phase !== 'PLAYING' || isGrayV2AutoTurn(state,'player')) return false;
  if (state.pendingBoardKeepChoice) return state.pendingBoardKeepChoice.playerId === 'player';
  if (state.pendingDrawHandChoice) return state.pendingDrawHandChoice.playerId === 'player';
  if (state.turnStep === 'DECLARE_BLOCKERS') {
    return state.combat?.defendingPlayer === 'player';
  }
  if (state.turnStep === 'COMBAT_TRICKS') {
    return state.combat?.priorityPlayer === 'player';
  }
  return state.activePlayer === 'player';
}

function isInstanceVisibleOnTable(state: GameState, instanceId: string): boolean {
  return (
    state.players.player.hand.some((c) => c.instanceId === instanceId) ||
    state.players.player.board.some((m) => m !== null && m.instanceId === instanceId) ||
    state.players.ai.board.some((m) => m !== null && m.instanceId === instanceId) ||
    state.players.player.field?.instanceId === instanceId ||
    state.players.ai.field?.instanceId === instanceId ||
    Boolean(Object.values(state.players).some(p=>p.altars?.some(a=>a?.instanceId===instanceId)))
  );
}

function pruneHoveredCard(
  hoveredCard: HoveredCardInfo | null,
  displayState: GameState | null
): HoveredCardInfo | null {
  if (!hoveredCard || !displayState) return null;
  if (displayState.phase === 'GAME_OVER') return null;
  if (!hoveredCard.instanceId) return hoveredCard;
  return isInstanceVisibleOnTable(displayState, hoveredCard.instanceId)
    ? hoveredCard
    : null;
}

function pruneInspectedCard(
  inspectedCard: InspectedCardInfo | null,
  displayState: GameState | null
): InspectedCardInfo | null {
  if (!inspectedCard || !displayState) return null;
  if (displayState.phase === 'GAME_OVER') return null;
  if(inspectedCard.source==='GRAVEYARD')return displayState.players[inspectedCard.ownerId].graveyard.some(c=>c.instanceId===inspectedCard.instanceId)?inspectedCard:null;
  return isInstanceVisibleOnTable(displayState, inspectedCard.instanceId)
    ? inspectedCard
    : null;
}

function isSameTarget(a: TargetRef, b: TargetRef): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === 'HERO' && b.kind === 'HERO') {
    return a.playerId === b.playerId;
  }
  if (a.kind === 'MINION' && b.kind === 'MINION') {
    return a.instanceId === b.instanceId;
  }
  return false;
}

function isTargetInList(target: TargetRef, list: TargetRef[]): boolean {
  return list.some((candidate) => isSameTarget(candidate, target));
}

function actorLabel(playerId: PlayerId, isOnline = false, en = false): string {
  if (en) return playerId === 'player' ? 'You' : isOnline ? 'Opponent' : 'AI';
  if (playerId === 'player') return 'คุณ';
  return isOnline ? 'คู่ต่อสู้' : 'AI';
}

function findMinionOnAnyBoard(
  state: GameState | null,
  instanceId: string
): MinionInstance | undefined {
  if (!state) return undefined;
  return (
    state.players.player.board.find(
      (m): m is MinionInstance => m !== null && m.instanceId === instanceId
    ) ??
    state.players.ai.board.find(
      (m): m is MinionInstance => m !== null && m.instanceId === instanceId
    )
  );
}

function findFieldOnAnyBoard(
  state: GameState | null,
  instanceId: string
): FieldInstance | undefined {
  if (!state) return undefined;
  if (state.players.player.field?.instanceId === instanceId) {
    return state.players.player.field;
  }
  if (state.players.ai.field?.instanceId === instanceId) {
    return state.players.ai.field;
  }
  return undefined;
}

function findMinionName(state: GameState | null, instanceId: string, en = false): string {
  const found = findMinionOnAnyBoard(state, instanceId);
  if (found) {
    if (found.cardId === HIDDEN_CARD_ID) return en ? 'Hidden Card' : 'การ์ดลับ';
    const def = findCardDef(found.cardId);
    return (en ? def?.nameEn : def?.name) ?? found.cardId;
  }
  return en ? 'Creature' : 'ครีเจอร์';
}

function formatTargetLabel(
  state: GameState | null,
  target: TargetRef,
  isOnline = false,
  en = false,
): string {
  if (en && target.kind === 'HERO') return target.playerId === 'player' ? 'Your hero' : isOnline ? 'Opponent’s hero' : 'AI hero';
  if (target.kind === 'HERO') {
    return target.playerId === 'player'
      ? 'ผู้เล่น'
      : isOnline
        ? 'คู่ต่อสู้'
        : 'คู่ต่อสู้ (AI)';
  }
  return findMinionName(state, target.instanceId, en);
}

function safeCardName(cardId: string): { name: string; nameEn: string } {
  if (cardId === HIDDEN_CARD_ID) {
    return { name: 'การ์ดลับ', nameEn: 'Hidden Card' };
  }
  const def = findCardDef(cardId);
  if (def) {
    return { name: def.name, nameEn: def.nameEn };
  }
  return { name: cardId, nameEn: cardId };
}

function formatStatusLabel(status: StatusKind, en = false): string {
  if(status==='moltenArmor')return en?'Molten Armor':'เกราะหลอมเหลว (Molten Armor)';
  if(status==='spore')return en?'Spore':'สปอร์ (Spore)';
  if(status==='bloodMark')return en?'Blood Mark':'ตราโลหิต (Blood Mark)';
  if (en) return status[0].toUpperCase() + status.slice(1);
  switch (status) {
    case 'poison':
      return 'พิษ (Poison)';
    case 'bleeding':
      return 'เลือดไหล (Bleeding)';
    case 'laceration':
      return 'ฉีกขาด (Laceration)';
    case 'burn':
      return 'เผาไหม้ (Burn)';
    case 'wet':
      return 'เปียกน้ำ (Wet)';
    case 'freeze':
      return 'แช่แข็ง (Freeze)';
    case 'vulnerable': return 'เปราะบาง (Vulnerable)';
    case 'weakened': return 'อ่อนกำลัง (Weakened)';
    case 'sleep':
      return 'หลับ (Sleep)';
  }
}

function computeMaxXForCost(
  state: GameState,
  playerId: PlayerId,
  cardDef: CardDefinition,
  cost: ManaCost
): number {
  const player = state.players[playerId];
  if (cardDef.id===FROST_AVATAR_RITUAL) return Math.max(0,...getFrostAvatarOptions(state,playerId));
  if (cardDef.graveyardCardX) return player.graveyard.filter(c=>c.cardId===cardDef.graveyardCardX).length;
  if (cardDef.maxManaX) return Math.min(cardDef.maxManaX.cap,player.maxManaPool[cardDef.maxManaX.color]);
  const reserve=state.activePlayer!==playerId&&cardDef.type==='INSTANT'&&player.field?.cardId==='gbr-v2-blue-087'?(player.field.gbrBlueReserve??0):0;
  const baseMax = getMaxAffordableX({...player.manaPool,BLUE:player.manaPool.BLUE+reserve}, cost);
  if(cardDef.id==='manor-v2-010')return Math.min(baseMax,player.resources.BLACK);
  if(cardDef.id==='gbr-v2-blue-087')return Math.min(baseMax,10-(player.field?.gbrBlueReserve??0));
  const discount =
    state.timeOfDay === 'NIGHT' ? Math.max(0, cardDef.nightBonus?.xDiscount ?? 0) : 0;
  return baseMax + discount;
}

function resolveDeckPrimaryColor(deck: DeckPreset | undefined, fallback: ManaColor): ManaColor {
  if (!deck) return fallback;
  if (deck.colors.length > 0) return deck.colors[0];
  if (deck.color !== 'MULTI' && deck.color !== 'COLORLESS') {
    return deck.color;
  }
  return fallback;
}

function buildOnlineDeckSubmission(
  settings: GameSettings,
  decks: DeckPreset[]
): OnlineDeckSubmission {
  const fallbackId = getColorDef(settings.playerColor).starterDeckId;
  const deck =
    decks.find((d) => d.id === settings.playerDeckId) ??
    decks.find((d) => d.id === fallbackId) ??
    decks[0];
  if (!deck) {
    return { deckId: fallbackId };
  }
  if (deck.isCustom) {
    return {
      deckId: deck.id,
      deckName: deck.nameEn || deck.name,
      cardIds: [...deck.cardIds],
      colors: [...deck.colors],
    };
  }
  return {
    deckId: deck.id,
    deckName: deck.nameEn || deck.name,
  };
}

function createInitialOnlineState(): OnlineState {
  return {
    connectionStatus: onlineClient.getStatus(),
    displayName: getSavedDisplayName() ?? 'Guest',
    onlineCount: 0,
    queueCount: 0,
    activeMatches: 0,
    matchmakingStatus: 'IDLE',
    roomCode: null,
    opponentName: null,
    opponentConnected: false,
    reconnectCountdown: null,
    rematchRequestedBySelf: false,
    rematchRequestedByOpponent: false,
    error: null,
  };
}

// Resolve only explicitly public card actions. Never infer a card identity from hand/deck state.
function getLogPreviewCardId(event: GameEvent, before: GameState | null, after: GameState): string | undefined {
  const onBoard = (instanceId: string) =>
    (before && findMinionOnAnyBoard(before, instanceId)?.cardId) ||
    findMinionOnAnyBoard(after, instanceId)?.cardId;
  let id: string | undefined;
  switch (event.type) {
    case 'INFERNAL_PILLAR_ERUPTED':
    case 'FATE_SUN_RESOLVED':
    case 'SUN_DICE_ROLLED':
    case 'CARD_PLAYED':
    case 'FIELD_PLAYED':
    case 'ABILITY_ACTIVATED':
    case 'FINAL_TRIGGER_FIRED':
    case 'POISON_LETHAL':
    case 'CREATURE_PHASED_OUT':
    case 'CREATURE_PHASED_IN':
    case 'CREATURE_MOVED':
    case 'CREATURE_LEFT_BOARD':
    case 'CREATURE_BOUNCED':
    case 'MINION_SUMMONED':
    case 'MINION_DIED':
      id = event.cardId;
      break;
    case 'RESOURCE_GAINED':
      id = event.sourceCardId;
      break;
    case 'COMBAT_STRIKE':
    case 'ATTACK_DECLARED':
      id = onBoard(event.attackerInstanceId);
      break;
    case 'MINION_BUFFED':
      id = onBoard(event.targetInstanceId);
      break;
    case 'COMBAT_WEAR_APPLIED':
      id = onBoard(event.instanceId);
      break;
    default:
      return undefined;
  }
  return id && id !== HIDDEN_CARD_ID && findCardDef(id) ? id : undefined;
}

export function buildLogEntries(
  events: GameEvent[],
  beforeState: GameState | null,
  afterState: GameState,
  isOnline = false
): ActionLogEntry[] {
  const thai = buildLogLanguage(events, beforeState, afterState, isOnline, false);
  const english = buildLogLanguage(events, beforeState, afterState, isOnline, true);
  const recap = new Map<string, RecapEntry>();
  let turn = beforeState?.turnNumber ?? afterState.turnNumber;
  const publicCards = new Set<string>();
  for (const visible of [beforeState, afterState]) {
    if (!visible) continue;
    for (const side of ['player', 'ai'] as const) {
      for (const card of visible.players[side].board) if (card) publicCards.add(card.cardId);
      const field = visible.players[side].field;
      if (field) publicCards.add(field.cardId);
    }
  }
  for (const event of events) {
    if (event.type === 'CARD_PLAYED' || event.type === 'ABILITY_ACTIVATED' || event.type === 'FIELD_PLAYED'
      || event.type === 'FINAL_TRIGGER_FIRED' || event.type === 'MINION_SUMMONED' || event.type === 'SPELL_CAST') {
      publicCards.add(event.cardId);
    }
  }
  const known = (id: string | undefined) => id && id !== HIDDEN_CARD_ID && findCardDef(id) ? id : undefined;
  for (const event of events) {
    if (event.type === 'TURN_STARTED') turn = event.turnNumber;
    const id = `log_${event.id}`;
    if (event.type === 'DAMAGE_DEALT' || event.type === 'HEALING_DONE') {
      if (event.amount <= 0) continue;
      const source = event.sourceCardId;
      const cardId = source && publicCards.has(source) ? known(source) : undefined;
      const heroSide = event.target.kind === 'HERO' ? event.target.playerId : undefined;
      // Hero self-costs can be a turning point but do not earn damage credit.
      const targetOwner = event.target.kind === 'HERO' ? event.target.playerId :
        findMinionOnAnyBoard(beforeState ?? afterState, event.target.instanceId)?.ownerId ??
        findMinionOnAnyBoard(afterState, event.target.instanceId)?.ownerId;
      const attributed = event.type === 'DAMAGE_DEALT' && targetOwner === event.sourcePlayerId ? undefined : cardId;
      const amount = event.type === 'DAMAGE_DEALT'
        ? Math.max(0, event.amount + Math.min(0, event.remainingHp)) : event.amount;
      if (amount > 0) recap.set(id, { id, turn, kind: event.type === 'DAMAGE_DEALT' ? 'damage' : 'heal',
        side: event.sourcePlayerId, amount, heroSide, cardId: attributed });
    } else if (event.type === 'MINION_DIED' || event.type === 'CREATURE_BOUNCED' || event.type === 'CREATURE_LEFT_BOARD') {
      recap.set(id, { id, turn, kind: 'removal', side: event.ownerId, amount: 1, cardId: known(event.cardId) });
    } else if (event.type === 'FATIGUE_DAMAGE' || (event.type === 'STATUS_TRIGGERED' && event.target.kind === 'HERO')) {
      const heroSide = event.type === 'FATIGUE_DAMAGE' ? event.playerId : event.target.kind === 'HERO' ? event.target.playerId : undefined;
      const amount = Math.max(0, event.amount + Math.min(0, event.remainingHp));
      if (heroSide && amount > 0) recap.set(id, { id, turn, kind: 'damage', side: event.playerId, heroSide, amount });
    }
  }
  return thai.map((entry, index) => ({
    ...entry, textEn: english[index]?.text, ...(recap.has(entry.id) ? { recap: recap.get(entry.id) } : {}),
  }));
}

function buildLogLanguage(
  events: GameEvent[],
  beforeState: GameState | null,
  afterState: GameState,
  isOnline: boolean,
  en: boolean,
): ActionLogEntry[] {
  const entries: ActionLogEntry[] = [];
  let currentTurn = afterState.turnNumber;

  for (const event of events) {
    const entryCount = entries.length;
    switch (event.type) {
      case 'FATE_SUN_RESOLVED': {
        const guesses=fateGuessResults(event).map(g=>{
          const who=actorLabel(g.side,isOnline,en),target=actorLabel(g.target,isOnline,en);
          return en?`${who}: ${fateFaceLabel(g.guess,true)} (${g.correct?'correct':'wrong'}), 9 damage to ${target}'s creatures`
            :`${who}ทาย${fateFaceLabel(g.guess)} (${g.correct?'ถูก':'ผิด'}) ทำ 9 ดาเมจแก่ครีเชอร์ฝั่ง${target}`;
        }).join(' • ');
        entries.push({id:`log_${event.id}`,turn:currentTurn,playerId:event.playerId,kind:'system',
          text:(en?`Fate of the Sun: ${fateFaceLabel(event.result,true)} — `:`โชคชะตาของดวงตะวันออก${fateFaceLabel(event.result)} — `)+guesses});
        break;
      }
      case 'SUN_DICE_ROLLED':
        entries.push({id:`log_${event.id}`,turn:currentTurn,playerId:event.playerId,kind:'system',
          text:en?`Sun Dice rolled ${event.face} — ${sunDiceOutcome(event.face,true)}`:`ลูกเต๋าดวงอาทิตย์ออก ${event.face} — ${sunDiceOutcome(event.face)}`});
        break;

      case 'GAME_STARTED': {
        const pColors = (event.playerColors.length > 0 ? event.playerColors : [event.playerColor])
          .map((c) => (en ? getColorDef(c).nameEn : getColorDef(c).name))
          .join('/');
        const aColors = (event.aiColors.length > 0 ? event.aiColors : [event.aiColor])
          .map((c) => (en ? getColorDef(c).nameEn : getColorDef(c).name))
          .join('/');
        entries.push({
          id: `log_${event.id}`,
          turn: 0,
          playerId: event.firstPlayer,
          text: (en ? `Match started [${pColors} vs ${aColors}] (${event.firstPlayer === 'player' ? 'You go first' : isOnline ? 'Opponent goes first' : 'AI goes first'})` : `เริ่มเกม [${pColors} vs ${aColors}] (${
            event.firstPlayer === 'player'
              ? 'คุณเล่นก่อน / First'
              : isOnline
                ? 'คู่ต่อสู้เล่นก่อน / Opponent First'
                : 'AI เล่นก่อน / AI First'
          })`),
          kind: 'system',
        });
        break;
      }
      case 'TURN_STARTED': {
        currentTurn = event.turnNumber;
        const todLabel = event.timeOfDay === 'DAY' ? (en ? "☀️ Day" : '☀️ กลางวัน') : (en ? "🌙 Night" : '🌙 กลางคืน');
        entries.push({
          id: `log_${event.id}`,
          turn: event.turnNumber,
          playerId: event.activePlayer,
          text: (en ? `Turn ${event.turnNumber} (${todLabel}): ${event.activePlayer === 'player' ? 'Your Turn' : isOnline ? 'Opponent Turn' : 'AI Turn'}` : `เทิร์น ${event.turnNumber} (${todLabel}): ${
            event.activePlayer === 'player'
              ? 'เทิร์นของคุณ / Your Turn'
              : isOnline
                ? 'เทิร์นคู่ต่อสู้ / Opponent Turn'
                : 'เทิร์นคู่ต่อสู้ / AI Turn'
          }`),
          kind: 'turn',
        });
        break;
      }
      case 'TURN_MANA_PICKED': {
        const color = getColorDef(event.color);
        const colorName = en ? color.nameEn : color.name;
        entries.push({
          id: `log_${event.id}`,
          turn: currentTurn,
          playerId: event.playerId,
          text: (en ? `${actorLabel(event.playerId, isOnline, en)} chose ${colorName} (+${event.amount} Mana)` : `${actorLabel(event.playerId, isOnline, en)} เลือกสีมานา ${colorName} (+${event.amount} Mana)`),
          kind: 'system',
        });
        break;
      }
      case 'PHASE_CHANGED': {
        if (event.to === 'COMBAT_TRICKS' && event.from !== 'COMBAT_TRICKS') {
          entries.push({
            id: `log_${event.id}`,
            turn: event.turnNumber,
            playerId: event.priorityPlayer,
            text: (en ? `Instant window (${actorLabel(event.priorityPlayer, isOnline, en)} has priority)` : `ช่วงร่าย Instant (${actorLabel(event.priorityPlayer, isOnline, en)} ได้สิทธิ์)`),
            kind: 'combat',
          });
        }
        break;
      }
      case 'CARD_DRAWN': {
        if (event.cardId === HIDDEN_CARD_ID || !findCardDef(event.cardId)) {
          entries.push({
            id: `log_${event.id}`,
            turn: currentTurn,
            playerId: event.playerId,
            text: (en ? `${event.playerId === 'ai' ? 'Opponent' : actorLabel(event.playerId, isOnline, en)} drew a card` : `${event.playerId === 'ai' ? 'คู่ต่อสู้' : actorLabel(event.playerId, isOnline, en)} จั่วการ์ด 1 ใบ`),
            kind: 'card',
          });
        } else if (event.playerId === 'ai') {
          entries.push({
            id: `log_${event.id}`,
            turn: currentTurn,
            playerId: event.playerId,
            text: (en ? `${actorLabel(event.playerId, isOnline, en)} drew a card` : `${actorLabel(event.playerId, isOnline, en)} จั่วการ์ด 1 ใบ`),
            kind: 'card',
          });
        } else {
          const card = safeCardName(event.cardId);
          entries.push({
            id: `log_${event.id}`,
            turn: currentTurn,
            playerId: event.playerId,
            text: (en ? `${actorLabel(event.playerId, isOnline, en)} drew ${card.nameEn}` : `${actorLabel(event.playerId, isOnline, en)} จั่ว ${card.name}`),
            kind: 'card',
          });
        }
        break;
      }
      case 'DRAW_HAND_CHOICE_RESOLVED': {
        const actor = actorLabel(event.playerId, isOnline, en);
        entries.push({
          id: `log_${event.id}`,
          turn: currentTurn,
          playerId: event.playerId,
          text: event.destination === 'FORGE_DRILL'
            ? (en ? `${actor} trained a Creature in hand` : `${actor} ฝึกครีเชอร์บนมือ 1 ใบ`)
            : event.destination === 'GRAY_DRAGON_EYES'
              ? (en ? `${actor} chose cards with Eyes of the Time Dragon` : `${actor} เลือกการ์ดด้วยดวงตามังกรเวลา`)
            : event.destination === 'HOUSEKEEPER_BOTTOM'
              ? (en ? `${actor} rearranged the top of their deck` : `${actor} จัดการ์ดบนเด็คใหม่`)
            : event.destination === 'BOTTOM'
              ? (en ? `${actor} put a card on the bottom of their deck` : `${actor} วางการ์ด 1 ใบใต้เด็ค`)
            : event.destination === 'END_TURN_DISCARD'
              ? (en ? `${actor} discarded ${event.discardedCount ?? 0} cards at end of turn`
                    : `${actor} ทิ้งการ์ด ${event.discardedCount ?? 0} ใบเมื่อจบเทิร์น`)
              : (en ? `${actor} discarded a card` : `${actor} ทิ้งการ์ด 1 ใบ`),
          kind: 'card',
        });
        break;
      }
      case 'CARD_BURNED': {
        if (event.cardId === HIDDEN_CARD_ID || !findCardDef(event.cardId)) {
          entries.push({
            id: `log_${event.id}`,
            turn: currentTurn,
            playerId: event.playerId,
            text: (en ? `${actorLabel(event.playerId, isOnline, en)} burned a card (hand full)` : `${actorLabel(event.playerId, isOnline, en)} การ์ดล้นมือ! เผาการ์ด 1 ใบ`),
            kind: 'system',
          });
        } else {
          const card = safeCardName(event.cardId);
          entries.push({
            id: `log_${event.id}`,
            turn: currentTurn,
            playerId: event.playerId,
            text: (en ? `${actorLabel(event.playerId, isOnline, en)} burned ${card.nameEn} (hand full)` : `${actorLabel(event.playerId, isOnline, en)} การ์ดล้นมือ! เผา ${card.name} (${card.nameEn})`),
            kind: 'system',
          });
        }
        break;
      }
      case 'FATIGUE_DAMAGE': {
        entries.push({
          id: `log_${event.id}`,
          turn: currentTurn,
          playerId: event.playerId,
          text: (en ? `${actorLabel(event.playerId, isOnline, en)} took ${event.amount} Fatigue damage (${event.remainingHp} Life left)` : `${actorLabel(event.playerId, isOnline, en)} การ์ดหมด! โดน Fatigue -${event.amount} (เหลือ ${event.remainingHp} Life)`),
          kind: 'damage',
        });
        break;
      }
      case 'CARD_PLAYED': {
        const card = safeCardName(event.cardId);
        entries.push({
          id: `log_${event.id}`,
          turn: currentTurn,
          playerId: event.playerId,
          text: (en ? `${actorLabel(event.playerId, isOnline, en)} played ${card.nameEn} [${event.manaSpent} Mana]` : `${actorLabel(event.playerId, isOnline, en)} เล่น ${card.name} (${card.nameEn}) [${event.manaSpent} Mana]`),
          kind: 'card',
        });
        break;
      }
      case 'MINION_SUMMONED': {
        if (event.isToken) {
          const card = safeCardName(event.cardId);
          entries.push({
            id: `log_${event.id}`,
            turn: currentTurn,
            playerId: event.playerId,
            text: (en ? `${actorLabel(event.playerId, isOnline, en)} summoned ${card.nameEn}` : `${actorLabel(event.playerId, isOnline, en)} เรียก ${card.name} ลงสนาม`),
            kind: 'card',
          });
        }
        break;
      }
      case 'FIELD_PLAYED': {
        const card = safeCardName(event.cardId);
        const replacedNote = event.replacedCardId
          ? (en ? ` (replacing ${safeCardName(event.replacedCardId).nameEn})` : ` (แทน ${safeCardName(event.replacedCardId).name})`)
          : '';
        entries.push({
          id: `log_${event.id}`,
          turn: currentTurn,
          playerId: event.playerId,
          text: (en ? `${actorLabel(event.playerId, isOnline, en)} played the Field ${card.nameEn}${replacedNote}` : `${actorLabel(event.playerId, isOnline, en)} เปิดใช้ Field ${card.name}${replacedNote}`),
          kind: 'card',
        });
        break;
      }
      case 'ABILITY_ACTIVATED': {
        const card = safeCardName(event.cardId);
        const xNote = event.xValue !== undefined ? ` [X=${event.xValue}]` : '';
        entries.push({
          id: `log_${event.id}`,
          turn: currentTurn,
          playerId: event.playerId,
          text: (en ? `${actorLabel(event.playerId, isOnline, en)} activated ${card.nameEn}${xNote}` : `${actorLabel(event.playerId, isOnline, en)} ใช้สกิลของ ${card.name}${xNote}`),
          kind: 'card',
        });
        break;
      }
      case 'FINAL_TRIGGER_FIRED': {
        const card = safeCardName(event.cardId);
        entries.push({
          id: `log_${event.id}`,
          turn: currentTurn,
          playerId: event.playerId,
          text: (en ? `${card.nameEn} activated its Final Trigger!` : `${card.name} ทำงาน Final Trigger!`),
          kind: 'system',
        });
        break;
      }
      case 'CREATURE_PHASED_OUT': {
        const card = safeCardName(event.cardId);
        entries.push({
          id: `log_${event.id}`,
          turn: currentTurn,
          playerId: event.ownerId,
          text: event.turns === 0 ? (en ? `${card.nameEn} phased out (random return)` : `${card.name} เฟสหายตัวออกจากสนาม (สุ่มเวลากลับ)`) :
            (en ? `${card.nameEn} phased out (${event.turns} turns)` : `${card.name} เฟสหายตัวออกจากสนาม (${event.turns} เทิร์น)`),
          kind: 'system',
        });
        break;
      }
      case 'CREATURE_PHASED_IN': {
        const card = safeCardName(event.cardId);
        entries.push({
          id: `log_${event.id}`,
          turn: currentTurn,
          playerId: event.ownerId,
          text: event.bounced
            ? (en ? `${card.nameEn} phased back to hand (battlefield full)` : `${card.name} กลับจากเฟส (สนามเต็ม → ขึ้นมือ)`)
            : (en ? `${card.nameEn} phased back onto the battlefield (${event.attack}/${event.health})` : `${card.name} กลับจากเฟสเข้าสู่สนาม (${event.attack}/${event.health})`),
          kind: 'buff',
        });
        break;
      }
      case 'TIME_DRAGON_AWAKENED': {
        entries.push({id:`log_${event.id}`,turn:currentTurn,playerId:event.playerId,text:en?'The Ancient Dragon awakened.':'มังกรโบราณตื่นขึ้น',kind:'card'});
        break;
      }
      case 'TIME_OF_DAY_CHANGED': {
        entries.push({
          id: `log_${event.id}`,
          turn: currentTurn,
          playerId: afterState.activePlayer,
          text:
            event.to === 'NIGHT'
              ? (en ? "🌙 Nightfall" : '🌙 เข้าสู่ช่วงกลางคืน (Nightfall)')
              : (en ? "☀️ Daybreak" : '☀️ เข้าสู่ช่วงกลางวัน (Daybreak)'),
          kind: 'system',
        });
        break;
      }
      case 'ATTACKERS_CONFIRMED': {
        const count = event.attackerInstanceIds.length;
        entries.push({
          id: `log_${event.id}`,
          turn: currentTurn,
          playerId: event.attackingPlayer,
          text:
            count > 0
              ? (en ? `${actorLabel(event.attackingPlayer, isOnline, en)} attacked with ${count} creature(s)` : `${actorLabel(event.attackingPlayer, isOnline, en)} ประกาศโจมตีด้วยครีเจอร์ ${count} ตัว`)
              : (en ? `${actorLabel(event.attackingPlayer, isOnline, en)} skipped attacking` : `${actorLabel(event.attackingPlayer, isOnline, en)} ข้ามการโจมตี`),
          kind: 'combat',
        });
        break;
      }
      case 'BLOCKERS_CONFIRMED': {
        const totalBlockers = Object.values(event.blockers).reduce(
          (sum, list) => sum + list.length,
          0
        );
        entries.push({
          id: `log_${event.id}`,
          turn: currentTurn,
          playerId: event.defendingPlayer,
          text:
            totalBlockers > 0
              ? (en ? `${actorLabel(event.defendingPlayer, isOnline, en)} assigned ${totalBlockers} blocker(s)` : `${actorLabel(event.defendingPlayer, isOnline, en)} ส่งครีเจอร์ ${totalBlockers} ตัวเข้าบล็อก`)
              : (en ? `${actorLabel(event.defendingPlayer, isOnline, en)} did not block` : `${actorLabel(event.defendingPlayer, isOnline, en)} ไม่บล็อก (รับดาเมจเต็ม)`),
          kind: 'combat',
        });
        break;
      }
      case 'CREATURE_MOVED':
      case 'CREATURE_LEFT_BOARD': {
        const card = safeCardName(event.cardId);
        const text = event.type === 'CREATURE_MOVED'
          ? (en ? `${card.nameEn} moved from slot ${event.fromSlot + 1} to ${event.toSlot + 1}`
            : `${card.name} ย้ายจากช่อง ${event.fromSlot + 1} ไปช่อง ${event.toSlot + 1}`)
          : event.destination === 'DECK_BOTTOM'
            ? (en ? `${card.nameEn} returned to the bottom of its owner's deck` : `${card.name} ถูกส่งไปใต้เด็คเจ้าของ`)
            : event.destination === 'DECK_SHUFFLE'
              ? (en ? `${card.nameEn} was shuffled into its owner's deck` : `${card.name} ถูกสับกลับเข้าเด็คเจ้าของ`)
            : event.destination === 'EXILE'
              ? (en ? `${card.nameEn} was exiled` : `${card.name} ถูกนำออกจากเกม`)
              : event.destination === 'GRAVEYARD'
                ? (en ? `${card.nameEn} was sent to its owner's graveyard` : `${card.name} ถูกส่งลงสุสานเจ้าของ`)
                : (en ? `${card.nameEn} dissipated` : `${card.name} สลายไป`);
        entries.push({id: `log_${event.id}`, turn: currentTurn, playerId: event.ownerId,
          text, kind: 'card'});
        break;
      }
      case 'CREATURE_BOUNCED': {
        const card = safeCardName(event.cardId);
        entries.push({
          id: `log_${event.id}`,
          turn: currentTurn,
          playerId: event.ownerId,
          text: event.burned
            ? (en ? `${card.nameEn} was burned because the owner’s hand was full` : `${card.name} ถูกส่งกลับมือแต่มือเต็ม (เผาการ์ด)`)
            : (en ? `${card.nameEn} returned to ${actorLabel(event.ownerId, isOnline, en)} (hand)` : `${card.name} ถูกส่งกลับขึ้นมือ ${actorLabel(event.ownerId, isOnline, en)}`),
          kind: 'card',
        });
        break;
      }
      case 'COMBAT_STRIKE': {
        const strikerOwner =
          findMinionOnAnyBoard(beforeState ?? afterState, event.attackerInstanceId)?.ownerId ??
          afterState.activePlayer;
        const attackerName = findMinionName(beforeState ?? afterState, event.attackerInstanceId, en);
        const targetLabel = formatTargetLabel(beforeState ?? afterState, event.target, isOnline, en);
        const stepTag = event.step === 'FIRST_STRIKE' ? '[First Strike] ' : '';
        const trampleTag = event.isTrampleOverflow ? ' (Trample)' : '';
        entries.push({
          id: `log_${event.id}`,
          turn: currentTurn,
          playerId: strikerOwner,
          text: (en ? `${stepTag}${attackerName} hit ${targetLabel} for ${event.amount} damage${trampleTag}` : `${stepTag}${attackerName} โจมตี ${targetLabel} ${event.amount} ดาเมจ${trampleTag}`),
          kind: 'combat',
        });
        break;
      }
      case 'ATTACK_DECLARED': {
        const attackerName = findMinionName(beforeState ?? afterState, event.attackerInstanceId, en);
        const targetLabel = formatTargetLabel(beforeState ?? afterState, event.target, isOnline, en);
        entries.push({
          id: `log_${event.id}`,
          turn: currentTurn,
          playerId: event.playerId,
          text: (en ? `${attackerName} attacked ${targetLabel}` : `${attackerName} โจมตี ${targetLabel}`),
          kind: 'combat',
        });
        break;
      }
      case 'DAMAGE_DEALT': {
        const targetLabel = formatTargetLabel(beforeState ?? afterState, event.target, isOnline, en);
        const armorNote = event.armorAbsorbed ? (en ? ` (Armor absorbed ${event.armorAbsorbed})` : ` (เกราะกัน ${event.armorAbsorbed})`) : '';
        entries.push({
          id: `log_${event.id}`,
          turn: currentTurn,
          playerId: event.sourcePlayerId,
          text: (en ? `${targetLabel} took ${event.amount} damage${armorNote} (${event.remainingHp} HP left)` : `${targetLabel} รับดาเมจ -${event.amount}${armorNote} (เหลือ ${event.remainingHp})`),
          kind: 'damage',
        });
        break;
      }
      case 'HEALING_DONE': {
        const targetLabel = formatTargetLabel(afterState, event.target, isOnline, en);
        entries.push({
          id: `log_${event.id}`,
          turn: currentTurn,
          playerId: event.sourcePlayerId,
          text: (en ? `${targetLabel} recovered ${event.amount} Life (now ${event.newHp})` : `${targetLabel} ฟื้นฟู +${event.amount} Life (เป็น ${event.newHp})`),
          kind: 'heal',
        });
        break;
      }
      case 'ARMOR_GAINED': {
        const targetLabel = formatTargetLabel(afterState, event.target, isOnline, en);
        entries.push({
          id: `log_${event.id}`,
          turn: currentTurn,
          playerId: event.sourcePlayerId,
          text: (en ? `${targetLabel} gained ${event.amount} Armor (${event.newArmor} total)` : `${targetLabel} ได้รับเกราะ +${event.amount} (รวม ${event.newArmor})`),
          kind: 'buff',
        });
        break;
      }
      case 'ARMOR_REMOVED': {
        const targetLabel = formatTargetLabel(afterState, event.target, isOnline, en);
        entries.push({
          id: `log_${event.id}`, turn: currentTurn, playerId: event.sourcePlayerId,
          text: en
            ? `${targetLabel} lost ${event.amount} Armor (${event.newArmor} left)`
            : `${targetLabel} เสียเกราะ ${event.amount} (เหลือ ${event.newArmor})`,
          kind: 'damage',
        });
        break;
      }
      case 'STATUS_APPLIED': {
        const targetLabel = formatTargetLabel(afterState, event.target, isOnline, en);
        entries.push({
          id: `log_${event.id}`,
          turn: currentTurn,
          playerId: event.sourcePlayerId,
          text: (en ? `${targetLabel} gained ${formatStatusLabel(event.status, en)} +${event.amount} (${event.totalStacks} stacks)` : `${targetLabel} ติดสถานะ ${formatStatusLabel(event.status)} +${event.amount} (สะสม ${event.totalStacks})`),
          kind: 'damage',
        });
        break;
      }
      case 'STATUS_REMOVED': {
        const targetLabel = formatTargetLabel(afterState, event.target, isOnline, en);
        entries.push({
          id: `log_${event.id}`, turn: currentTurn, playerId: event.sourcePlayerId,
          text: en
            ? `${targetLabel}: removed ${event.amount} ${formatStatusLabel(event.status, en)}`
            : `${targetLabel}: ลบสถานะ ${formatStatusLabel(event.status)} ${event.amount} สแต็ก`,
          kind: 'buff',
        });
        break;
      }
      case 'STATUS_TRIGGERED': {
        const targetLabel = formatTargetLabel(beforeState ?? afterState, event.target, isOnline, en);
        entries.push({
          id: `log_${event.id}`,
          turn: currentTurn,
          playerId: event.playerId,
          text: (en ? `${targetLabel} took ${event.amount} ${formatStatusLabel(event.status, en)} damage (${event.remainingHp} HP left)` : `${targetLabel} โดนสถานะ ${formatStatusLabel(event.status)} -${event.amount} (เหลือ ${event.remainingHp})`),
          kind: 'damage',
        });
        break;
      }
      case 'STATUS_EVOLVED': {
        const targetLabel = formatTargetLabel(beforeState ?? afterState, event.target, isOnline, en);
        const evoLabel =
          event.toStatus === 'combustion' ? (en ? "Combustion" : 'ระเบิดเพลิง (Combustion)') : (en ? "Laceration" : 'ฉีกขาด (Laceration)');
        const dmgNote = event.damage ? (en ? ` — ${event.damage} damage` : ` -${event.damage} ดาเมจ`) : '';
        entries.push({
          id: `log_${event.id}`,
          turn: currentTurn,
          playerId: event.playerId,
          text: (en ? `${targetLabel}: Status evolved into ${evoLabel}${dmgNote}` : `${targetLabel} สถานะวิวัฒนาการเป็น ${evoLabel}${dmgNote}`),
          kind: 'damage',
        });
        break;
      }
      case 'POISON_LETHAL': {
        const card = safeCardName(event.cardId);
        entries.push({
          id: `log_${event.id}`,
          turn: currentTurn,
          playerId: event.ownerId,
          text: (en ? `${card.nameEn} died from Poison!` : `${card.name} เสียชีวิตจากพิษครบกำหนด (Poison Lethal)!`),
          kind: 'death',
        });
        break;
      }
      case 'RESOURCE_GAINED': {
        const meta = getResourceMeta(event.color);
        entries.push({
          id: `log_${event.id}`,
          turn: currentTurn,
          playerId: event.playerId,
          text: (en ? `${actorLabel(event.playerId, isOnline, en)} gained ${event.amount} ${meta.nameEn} (${event.newTotal} total)` : `${actorLabel(event.playerId, isOnline, en)} ได้รับ ${meta.name} +${event.amount} (รวม ${event.newTotal})`),
          kind: 'buff',
        });
        break;
      }
      case 'RESOURCE_USED': {
        const meta = getResourceMeta(event.color);
        entries.push({
          id: `log_${event.id}`,
          turn: currentTurn,
          playerId: event.playerId,
          text: event.removedByOpponent
            ? (en ? `${actorLabel(event.playerId, isOnline, en)} lost ${event.costPaid} ${meta.nameEn}` : `${actorLabel(event.playerId, isOnline, en)} เสียทรัพยากร ${meta.name} (${event.costPaid})`)
            : (en ? `${actorLabel(event.playerId, isOnline, en)} spent ${event.costPaid} ${meta.nameEn}` : `${actorLabel(event.playerId, isOnline, en)} ใช้ทรัพยากร ${meta.name} (${event.costPaid})`),
          kind: 'card',
        });
        break;
      }
      case 'COMBAT_WEAR_APPLIED': {
        const minionName = findMinionName(beforeState ?? afterState, event.instanceId, en);
        entries.push({
          id: `log_${event.id}`,
          turn: currentTurn,
          playerId: event.ownerId,
          text: (en ? `${minionName}: Combat Wear (${event.attackDelta}/${event.healthDelta} → ${event.newAttack}/${event.newHealth})` : `${minionName} สึกหรอจากการต่อสู้ (${event.attackDelta}/${event.healthDelta} → ${event.newAttack}/${event.newHealth})`),
          kind: 'system',
        });
        break;
      }
      case 'MINION_BUFFED': {
        const minionName = findMinionName(afterState, event.targetInstanceId, en);
        const tempNote = event.temporary ? (en ? " (until end of turn)" : ' (จบเทิร์น)') : '';
        if(event.solarWall){
          entries.push({id:`log_${event.id}`,turn:currentTurn,playerId:event.playerId,kind:'system',
            text:en?`Solar Wall: ${minionName} ${event.attackDelta}/${event.healthDelta}${event.solarWall.canceled?' · canceled and untapped':''}`:`กำแพงแสงดวงตะวัน: ${minionName} ${event.attackDelta}/${event.healthDelta}${event.solarWall.canceled?' · ยกเลิกและ Untap':''}`});
          break;
        }
        entries.push({
          id: `log_${event.id}`,
          turn: currentTurn,
          playerId: event.playerId,
          text: (en ? `${minionName} got +${event.attackDelta}/+${event.healthDelta}${tempNote} (${event.newAttack}/${event.newHealth})` : `${minionName} ได้รับบัฟ +${event.attackDelta}/+${event.healthDelta}${tempNote} (${event.newAttack}/${event.newHealth})`),
          kind: 'buff',
        });
        break;
      }
      case 'MINION_DIED': {
        const card = safeCardName(event.cardId);
        entries.push({
          id: `log_${event.id}`,
          turn: currentTurn,
          playerId: event.ownerId,
          text: (en ? `${card.nameEn} (${actorLabel(event.ownerId, isOnline, en)}) was destroyed` : `${card.name} (${actorLabel(event.ownerId, isOnline, en)}) ถูกทำลาย`),
          kind: 'death',
        });
        break;
      }
      case 'END_OF_TURN_CLEANUP': {
        if (event.clearedBuffCount > 0) {
          entries.push({
            id: `log_${event.id}`,
            turn: event.turnNumber,
            playerId: afterState.activePlayer,
            text: (en ? `End of turn: Removed temporary buffs (${event.clearedBuffCount})` : `จบเทิร์น: ล้างบัฟชั่วคราว (${event.clearedBuffCount})`),
            kind: 'system',
          });
        }
        break;
      }
      case 'GAME_OVER': {
        const winnerText =
          event.winner === 'PLAYER_WIN'
            ? (en ? "Victory" : 'คุณชนะ! / Victory')
            : event.winner === 'AI_WIN'
              ? (en ? "Defeat" : 'พ่ายแพ้ / Defeat')
              : (en ? "Draw" : 'เสมอ / Draw');
        const reasonNote =
          event.reason === 'CLOCK_EXPIRED'
            ? (en ? " (time expired)" : ' (หมดเวลาการแข่งขัน)')
            : event.reason === 'CONCEDE'
              ? (en ? " (conceded)" : ' (ยอมแพ้)')
              : '';
        entries.push({
          id: `log_${event.id}`,
          turn: event.turnNumber,
          playerId: event.winner === 'AI_WIN' ? 'ai' : 'player',
          text: (en ? `Match ended: ${winnerText}${reasonNote}` : `จบเกม: ${winnerText}${reasonNote}`),
          kind: 'system',
        });
        break;
      }
      default:
        break;
    }
    if (entries.length > entryCount) {
      const previewCardId = getLogPreviewCardId(event, beforeState, afterState);
      if (previewCardId) entries[entryCount].previewCardId = previewCardId;
    }
  }

  return entries;
}

function appendLogEntries(
  existing: ActionLogEntry[],
  added: ActionLogEntry[]
): ActionLogEntry[] {
  if (added.length === 0) return existing;
  const combined = [...existing, ...added];
  if (combined.length > MAX_LOG_ENTRIES) {
    return combined.slice(combined.length - MAX_LOG_ENTRIES);
  }
  return combined;
}

function cloneCombatState(combat: GameState['combat']): GameState['combat'] {
  if (!combat) return null;
  const blockersCopy: Record<string, string[]> = {};
  for (const [attId, list] of Object.entries(combat.blockers)) {
    blockersCopy[attId] = [...list];
  }
  return {
    ...combat,
    attackers: [...combat.attackers],
    blockers: blockersCopy,
    blockedSnapshot: { ...combat.blockedSnapshot },
    tricksPassedBy: [...combat.tricksPassedBy],
  };
}

function cloneMinion(m: MinionInstance): MinionInstance {
  return {
    ...m,
    keywords: [...m.keywords],
    tempKeywords: [...m.tempKeywords],
    statuses: { ...m.statuses },
    ...(m.combatWear ? { combatWear: { ...m.combatWear } } : {}),
  };
}

function clonePlayer(player: PlayerState): PlayerState {
  return {
    ...player,
    hero: {
      ...player.hero,
      colors: [...player.hero.colors],
      statuses: { ...player.hero.statuses },
    },
    manaPool: cloneManaPool(player.manaPool),
    maxManaPool: cloneManaPool(player.maxManaPool),
    tappedLands: cloneManaPool(player.tappedLands),
    resources: cloneManaPool(player.resources),
    resourceUsesThisTurn: cloneManaPool(player.resourceUsesThisTurn),
    phasedOut: player.phasedOut.map((p) => ({
      ...p,
      minion: cloneMinion(p.minion),
    })),
    deck: player.deck.map((c) => ({ ...c })),
    hand: player.hand.map((c) => ({ ...c })),
    graveyard: player.graveyard.map((c) => ({ ...c })),
    deckColors: [...player.deckColors],
    board: player.board.map((m) => (m ? cloneMinion(m) : null)),
    field: player.field ? { ...player.field } : null,
    ...(player.altars&&{altars:player.altars.map(a=>a?{...a}:null)}),
  };
}

function cloneStateShallow(state: GameState): GameState {
  return {
    ...state,
    combat: cloneCombatState(state.combat),
    clock: {
      remainingMs: { ...state.clock.remainingMs },
      ...(state.clock.ownerTurnElapsedMs && { ownerTurnElapsedMs: { ...state.clock.ownerTurnElapsedMs } }),
      turnRemainingMs: state.clock.turnRemainingMs,
      activeClockPlayer: state.clock.activeClockPlayer,
    },
    players: {
      player: clonePlayer(state.players.player),
      ai: clonePlayer(state.players.ai),
    },
    stats: {
      turnsPlayed: state.stats.turnsPlayed,
      cardsPlayed: { ...state.stats.cardsPlayed },
      damageDealt: { ...state.stats.damageDealt },
      minionsDestroyed: { ...state.stats.minionsDestroyed },
    },
  };
}

function removeFromCombat(combat: GameState['combat'], instanceId: string): void {
  if (!combat) return;
  combat.attackers = combat.attackers.filter((id) => id !== instanceId);
  delete combat.blockers[instanceId];
  delete combat.blockedSnapshot[instanceId];
  for (const attId of Object.keys(combat.blockers)) {
    combat.blockers[attId] = combat.blockers[attId].filter((id) => id !== instanceId);
  }
}

function applyVisualEventToDisplayState(
  current: GameState,
  event: GameEvent,
  finalState: GameState
): GameState {
  const next = cloneStateShallow(current);

  switch (event.type) {
    case 'MULLIGAN_RESOLVED': {
      next.players[event.playerId].mulliganDone = true;
      break;
    }
    case 'TURN_STARTED': {
      next.phase = 'PLAYING';
      next.activePlayer = event.activePlayer;
      next.turnNumber = event.turnNumber;
      next.roundNumber = event.roundNumber;
      next.timeOfDay = event.timeOfDay;
      if (event.dayNightTurnsElapsed !== undefined) {
        next.dayNightTurnsElapsed = event.dayNightTurnsElapsed;
      }
      next.turnStep = 'MANA_PICK';
      next.combat = null;

      const activeP = next.players[event.activePlayer];
      activeP.manaPickedThisTurn = false;
      activeP.tappedLands = createEmptyManaPool();
      activeP.manaPool = cloneManaPool(activeP.maxManaPool);
      activeP.resourceUsesThisTurn = createEmptyManaPool();
      activeP.board = activeP.board.map((m) =>
        m
          ? {
              ...m,
              summoningSickness: false,
              tapped: false,
              activatedUsedThisTurn: false,
            }
          : null
      );
      if (activeP.field) {
        activeP.field = {
          ...activeP.field,
          tapped: false,
          activatedUsedThisTurn: false,
        };
      }

      if (event.turnNumber === 1) {
        next.players.player.hand = finalState.players.player.hand.map((c) => ({ ...c }));
        next.players.player.deck = finalState.players.player.deck.map((c) => ({ ...c }));
        next.players.ai.hand = finalState.players.ai.hand.map((c) => ({ ...c }));
        next.players.ai.deck = finalState.players.ai.deck.map((c) => ({ ...c }));
      }
      break;
    }
    case 'TURN_MANA_PICKED': {
      const p = next.players[event.playerId];
      p.manaPickedThisTurn = true;
      p.manaPool = cloneManaPool(event.manaPool);
      p.maxManaPool = cloneManaPool(event.maxManaPool);
      break;
    }
    case 'PHASE_CHANGED': {
      next.turnStep = event.to;
      if (event.to === 'MAIN_2' || event.to === 'MAIN_1' || event.to === 'MANA_PICK') {
        next.combat = null;
      } else if (event.to === 'DECLARE_ATTACKERS') {
        next.combat =
          finalState.combat && finalState.turnStep === 'DECLARE_ATTACKERS'
            ? cloneCombatState(finalState.combat)
            : {
                attackingPlayer: next.activePlayer,
                defendingPlayer: getOpponentId(next.activePlayer),
                attackers: [],
                blockers: {},
                blockedSnapshot: {},
                priorityPlayer: event.priorityPlayer,
                tricksPassedBy: [],
              };
      } else if (next.combat) {
        next.combat.priorityPlayer = event.priorityPlayer;
      } else if (finalState.combat) {
        next.combat = cloneCombatState(finalState.combat);
        if (next.combat) {
          next.combat.priorityPlayer = event.priorityPlayer;
        }
      }
      break;
    }
    case 'ATTACKERS_CONFIRMED': {
      if (next.combat) {
        next.combat.attackers = [...event.attackerInstanceIds];
        const nextBlockers: Record<string, string[]> = {};
        for (const id of event.attackerInstanceIds) {
          nextBlockers[id] = next.combat.blockers[id] ? [...next.combat.blockers[id]] : [];
        }
        next.combat.blockers = nextBlockers;
      }
      break;
    }
    case 'BLOCKERS_CONFIRMED': {
      if (next.combat) {
        const copy: Record<string, string[]> = {};
        for (const [attId, list] of Object.entries(event.blockers)) {
          copy[attId] = [...list];
          next.combat.blockedSnapshot[attId] = list.length > 0;
        }
        next.combat.blockers = copy;
      }
      break;
    }
    case 'CREATURE_TAPPED': {
      const m = next.players[event.ownerId].board.find(
        (item): item is MinionInstance => item !== null && item.instanceId === event.instanceId
      );
      if (m) {
        m.tapped = event.tapped;
      }
      break;
    }
    case 'CREATURE_MOVED': {
      const board = next.players[event.ownerId].board;
      const minion = board[event.fromSlot];
      if (minion?.instanceId === event.instanceId && board[event.toSlot] === null) {
        board[event.fromSlot] = null;
        board[event.toSlot] = {...minion, slotIndex: event.toSlot};
      }
      break;
    }
    case 'CREATURE_LEFT_BOARD': {
      const player = next.players[event.ownerId];
      const slot = player.board.findIndex(m => m?.instanceId === event.instanceId);
      if (slot >= 0) player.board[slot] = null;
      removeFromCombat(next.combat, event.instanceId);
      // The authoritative state updates the deck, including the opponent's masked IDs.
      break;
    }
    case 'CREATURE_BOUNCED': {
      const p = next.players[event.ownerId];
      for (let i = 0; i < p.board.length; i++) {
        if (p.board[i]?.instanceId === event.instanceId) {
          p.board[i] = null;
        }
      }
      removeFromCombat(next.combat, event.instanceId);
      if (!event.burned && !p.hand.some((c) => c.instanceId === event.instanceId)) {
        p.hand.push({ instanceId: event.instanceId, cardId: event.cardId });
      }
      break;
    }
    case 'MANA_UPDATED': {
      const p = next.players[event.playerId];
      p.manaPool = cloneManaPool(event.manaPool);
      p.maxManaPool = cloneManaPool(event.maxManaPool);
      p.tappedLands = cloneManaPool(event.tappedLands);
      break;
    }
    case 'CARD_DRAWN': {
      const p = next.players[event.playerId];
      if (!p.hand.some((c) => c.instanceId === event.instanceId)) {
        p.hand.push({ instanceId: event.instanceId, cardId: event.cardId });
      }
      p.deck = p.deck.slice(0, event.deckRemaining);
      break;
    }
    case 'HAND_BURN_EXPIRED': {
      const p = next.players[event.playerId];
      p.hand = finalState.players[event.playerId].hand.map(card => ({ ...card }));
      p.deck = finalState.players[event.playerId].deck.map(card => ({ ...card }));
      break;
    }
    case 'CARD_BURNED': {
      const p = next.players[event.playerId];
      if (p.deck.length > 0) {
        p.deck = p.deck.slice(1);
      }
      break;
    }
    case 'COSMIC_CLOCK_RESET_RESOLVED': {
      const hero=next.players[event.playerId].hero;
      hero.hp=event.hp;hero.maxHp=event.maxHp;
      next.clock.remainingMs[event.playerId]=event.clockMs;
      break;
    }
    case 'HERO_HP_RESET': {
      const hero = next.players[event.playerId].hero;
      hero.hp = event.hp;
      hero.maxHp = event.maxHp;
      break;
    }
    case 'FATIGUE_DAMAGE': {
      const p = next.players[event.playerId];
      p.fatigueCounter = event.fatigueCount;
      p.hero.hp = event.remainingHp;
      break;
    }
    case 'CARD_PLAYED': {
      const p = next.players[event.playerId];
      p.hand = p.hand.filter((c) => c.instanceId !== event.instanceId);
      break;
    }
    case 'MINION_SUMMONED': {
      const p = next.players[event.playerId];
      if (!p.board.some((m) => m !== null && m.instanceId === event.instanceId)) {
        const cardDef = findCardDef(event.cardId);
        const hasHaste =
          event.keywords.includes('HASTE') || event.keywords.includes('CHARGE');
        const slotIdx = Math.max(
          0,
          Math.min(event.slotIndex ?? event.boardIndex, p.board.length - 1)
        );
        const summoned: MinionInstance = {
          ...(event.souls!==undefined&&{souls:event.souls,royalReturns:event.royalReturns}),
          instanceId: event.instanceId,
          cardId: event.cardId,
          ownerId: event.playerId,
          slotIndex: slotIdx,
          attack: event.attack,
          health: event.health,
          maxHealth: event.health,
          baseAttack: cardDef?.attack ?? event.attack,
          baseHealth: cardDef?.health ?? event.health,
          armor: cardDef?.baseArmor ?? 0,
          keywords: [...event.keywords],
          tempAttackBonus: 0,
          tempHealthBonus: 0,
          tempKeywords: [],
          statuses: { ...createEmptyStatuses(), ...(cardDef?.startsWithInnateFreeze && { innateFreeze: true }) },
          tapped: false,
          summoningSickness: !hasHaste,
          activatedUsedThisTurn: false,
          ...(cardDef?.combatWear ? { combatWear: { ...cardDef.combatWear } } : {}),
        };
        p.board[slotIdx] = summoned;
      }
      break;
    }
    case 'FIELD_PLAYED': {
      const p = next.players[event.playerId];
      p.field = {
        instanceId: event.instanceId,
        cardId: event.cardId,
        ownerId: event.playerId,
        biome: event.biome,
        tapped: false,
        activatedUsedThisTurn: false,
      };
      next.lastFieldPlayedBy = event.playerId;
      break;
    }
    case 'FIELD_UNTAPPED': {
      const field=next.players[event.ownerId].field;
      if(field?.instanceId===event.instanceId)field.tapped=false;
      break;
    }
    case 'ABILITY_ACTIVATED': {
      const p = next.players[event.playerId];
      const abilityDef = findCardDef(event.cardId)?.activatedAbility;
      if (event.sourceKind === 'MINION') {
        const m = p.board.find(
          (item): item is MinionInstance => item !== null && item.instanceId === event.instanceId
        );
        if (m) {
          if(event.abilityId==='royal-command')m.souls=Math.max(0,(m.souls??0)-2);
          m.activatedUsedThisTurn = true;
          if (abilityDef?.tapSelf) {
            m.tapped = true;
          }
        }
      } else if (p.field && p.field.instanceId === event.instanceId) {
        p.field.activatedUsedThisTurn = true;
        if (abilityDef?.tapSelf) {
          p.field.tapped = true;
        }
      }
      break;
    }
    case 'CREATURE_PHASED_OUT': {
      const p = next.players[event.ownerId];
      for (let i = 0; i < p.board.length; i++) {
        const m = p.board[i];
        if (m && m.instanceId === event.instanceId) {
          p.board[i] = null;
          p.phasedOut.push({
            minion: m,
            turnsRemaining: event.turns,
            bonusAttack: 0,
            bonusHealth: 0,
          });
        }
      }
      removeFromCombat(next.combat, event.instanceId);
      break;
    }
    case 'CREATURE_PHASED_IN': {
      const p = next.players[event.ownerId];
      const idx = p.phasedOut.findIndex((entry) => entry.minion.instanceId === event.instanceId);
      const removed = idx >= 0 ? p.phasedOut.splice(idx, 1)[0] : undefined;
      if (event.bounced) {
        if (!p.hand.some((c) => c.instanceId === event.instanceId)) {
          p.hand.push({ instanceId: event.instanceId, cardId: event.cardId });
        }
      } else {
        const finalBoardMinion = finalState.players[event.ownerId].board.find(
          (m) => m !== null && m.instanceId === event.instanceId
        );
        const slotIdx = Math.max(0, Math.min(event.slotIndex, p.board.length - 1));
        if (finalBoardMinion) {
          p.board[slotIdx] = cloneMinion(finalBoardMinion);
        } else if (removed) {
          p.board[slotIdx] = {
            ...removed.minion,
            slotIndex: slotIdx,
            attack: event.attack,
            health: event.health,
          };
        }
      }
      break;
    }
    case 'DAMAGE_DEALT': {
      if (event.target.kind === 'HERO') {
        const hero = next.players[event.target.playerId].hero;
        hero.hp = event.remainingHp;
        if(event.moltenArmorAbsorbed)hero.statuses.moltenArmor=Math.max(0,(hero.statuses.moltenArmor??0)-event.moltenArmorAbsorbed);
        if (event.armorAbsorbed) {
          hero.armor = Math.max(0, hero.armor - (event.armorAbsorbed-(event.moltenArmorAbsorbed??0)));
        }
      } else {
        const m = findMinionOnAnyBoard(next, event.target.instanceId);
        if (m) {
          m.health = event.remainingHp;
          if(event.moltenArmorAbsorbed)m.statuses.moltenArmor=Math.max(0,(m.statuses.moltenArmor??0)-event.moltenArmorAbsorbed);
          if (event.armorAbsorbed) {
            m.armor = Math.max(0, m.armor - (event.armorAbsorbed-(event.moltenArmorAbsorbed??0)));
          }
        }
      }
      break;
    }
    case 'HEALING_DONE': {
      updateGardenVisualReserve(next,event);
      if (event.target.kind === 'HERO') {
        next.players[event.target.playerId].hero.hp = event.newHp;
      } else {
        const m = findMinionOnAnyBoard(next, event.target.instanceId);
        if (m) {
          m.health = event.newHp;
        }
      }
      break;
    }
    case 'ARMOR_GAINED': {
      if (event.target.kind === 'HERO') {
        next.players[event.target.playerId].hero.armor = event.newArmor;
      } else {
        const m = findMinionOnAnyBoard(next, event.target.instanceId);
        if (m) {
          m.armor = event.newArmor;
        }
      }
      break;
    }
    case 'STATUS_APPLIED': {
      if (event.target.kind === 'HERO') {
        const statuses = next.players[event.target.playerId].hero.statuses;
        statuses[event.status] = event.totalStacks;
        if (event.status === 'burn') {
          statuses.burnRemainingMs = BURN_DURATION_MS;
          statuses.burnTickAccumMs = 0;
        }
      } else {
        const m = findMinionOnAnyBoard(next, event.target.instanceId);
        if (m) {
          m.statuses[event.status] = event.totalStacks;
          if (event.status === 'burn') {
            m.statuses.burnRemainingMs = BURN_DURATION_MS;
            m.statuses.burnTickAccumMs = 0;
          }
        }
      }
      break;
    }
    case 'TIME_DRAGON_AWAKENED': {
      const m = findMinionOnAnyBoard(next, event.instanceId);
      if (m) { m.timeDragonAwake = true; m.statuses.sleep = 0; }
      break;
    }
    case 'STATUS_REMOVED': {
      if(event.status==='moltenArmor'||event.status==='bloodMark'){
        const target=event.target.kind==='HERO'?next.players[event.target.playerId].hero:findMinionOnAnyBoard(next,event.target.instanceId);
        if(target)target.statuses[event.status]=event.totalStacks;
      }
      if (event.innateFreeze && event.target.kind === 'MINION') {
        const minion = findMinionOnAnyBoard(next, event.target.instanceId);
        if (minion) delete minion.statuses.innateFreeze;
      }
      break;
    }
    case 'STATUS_TRIGGERED': {
      const target = event.target.kind === 'HERO' ? next.players[event.target.playerId].hero
        : findMinionOnAnyBoard(next, event.target.instanceId);
      if (target) {
        if ('hp' in target) target.hp = event.remainingHp;
        else target.health = event.remainingHp;
        if (event.status === 'bleeding') {
          target.statuses.bleeding = 0;
          target.statuses.bleedingDamage = [];
        }
        if (event.status === 'wet') {
          target.statuses.wet = 0;
          target.statuses.wetTurns = [];
        }
      }
      break;
    }
    case 'STATUS_EVOLVED': {
      const targetStatuses =
        event.target.kind === 'HERO'
          ? next.players[event.target.playerId].hero.statuses
          : findMinionOnAnyBoard(next, event.target.instanceId)?.statuses;
      if (targetStatuses) {
        if (event.toStatus === 'laceration') {
          targetStatuses.bleeding = 0;
          targetStatuses.laceration = event.totalStacks;
        } else if (event.toStatus === 'combustion') {
          targetStatuses.burn = 0;
          targetStatuses.burnRemainingMs = 0;
          targetStatuses.burnTickAccumMs = 0;
        }
      }
      break;
    }
    case 'COMBAT_WEAR_APPLIED': {
      const m = next.players[event.ownerId].board.find(
        (item): item is MinionInstance => item !== null && item.instanceId === event.instanceId
      );
      if (m) {
        m.attack = event.newAttack;
        m.health = event.newHealth;
        m.maxHealth = event.newMaxHealth;
      }
      break;
    }
    case 'TIME_OF_DAY_CHANGED': {
      next.timeOfDay = event.to;
      next.dayNightTurnsElapsed = 0;
      next.dayNightShiftCooldownRounds = finalState.dayNightShiftCooldownRounds;
      break;
    }
    case 'RESOURCE_GAINED': {
      next.players[event.playerId].resources[event.color] = event.newTotal;
      break;
    }
    case 'RESOURCE_USED': {
      const p = next.players[event.playerId];
      p.resources[event.color] = event.remaining;
      p.resourceUsesThisTurn[event.color] = event.usesThisTurn;
      break;
    }
    case 'CLOCK_UPDATED': {
      next.clock = {
        remainingMs: { ...event.remainingMs },
        ...(event.ownerTurnElapsedMs && { ownerTurnElapsedMs: { ...event.ownerTurnElapsedMs } }),
        turnRemainingMs: event.turnRemainingMs,
        activeClockPlayer: event.activeClockPlayer,
      };
      break;
    }
    case 'GRAVEYARD_UPDATED': {
      const p = next.players[event.playerId];
      if (finalState.players[event.playerId].graveyard.length === event.count) {
        p.graveyard = finalState.players[event.playerId].graveyard.map((c) => ({ ...c }));
      } else {
        if (event.addedCardIds) {
          for (const cardId of event.addedCardIds) {
            p.graveyard.push({
              instanceId: `gy_${event.id}_${p.graveyard.length}`,
              cardId,
            });
          }
        }
        if (event.removedCardIds) {
          for (const cardId of event.removedCardIds) {
            const idx = p.graveyard.findIndex((c) => c.cardId === cardId);
            if (idx >= 0) {
              p.graveyard.splice(idx, 1);
            }
          }
        }
      }
      break;
    }
    case 'MINION_BUFFED': {
      const m = findMinionOnAnyBoard(next, event.targetInstanceId);
      if (m) {
        m.attack = event.newAttack;
        m.health = event.newHealth;
        m.maxHealth = event.newMaxHealth;
        if (event.temporary) {
          m.tempAttackBonus += event.attackDelta;
          m.tempHealthBonus += event.healthDelta;
        }
        if (event.grantedKeywords) {
          for (const kw of event.grantedKeywords) {
            if (!m.keywords.includes(kw) && !m.tempKeywords.includes(kw)) {
              m.tempKeywords.push(kw);
            }
          }
        }
      }
      break;
    }
    case 'MINION_DIED': {
      if(event.harvestedBy)for(const side of Object.values(next.players))for(const m of side.board){
        if(m&&event.harvestedBy.includes(m.instanceId))m.souls=Math.min(6,(m.souls??0)+1);
      }
      const p = next.players[event.ownerId];
      for (let i = 0; i < p.board.length; i++) {
        if (p.board[i]?.instanceId === event.instanceId) {
          p.board[i] = null;
        }
      }
      removeFromCombat(next.combat, event.instanceId);
      break;
    }
    case 'END_OF_TURN_CLEANUP': {
      for (const pid of ['player', 'ai'] as const) {
        for (const m of next.players[pid].board) {
          if (!m) continue;
          if (
            m.tempAttackBonus !== 0 ||
            m.tempHealthBonus !== 0 ||
            m.tempKeywords.length > 0
          ) {
            m.attack = Math.max(0, m.attack - m.tempAttackBonus);
            m.maxHealth = Math.max(1, m.maxHealth - m.tempHealthBonus);
            m.tempAttackBonus = 0;
            m.tempHealthBonus = 0;
            m.tempKeywords = [];
          }
          m.health = Math.min(m.health, m.maxHealth);
          m.statuses.sleep = 0;
        }
      }
      break;
    }
    case 'GAME_OVER': {
      next.phase = 'GAME_OVER';
      next.winner = event.winner;
      next.endReason = event.reason;
      next.combat = null;
      break;
    }
    default:
      break;
  }

  return next;
}

import {STARS_ID,flightMs} from '@/vfx/sevenFallingStars';

function getEventDurationMs(event: GameEvent): number {
  switch (event.type) {
    case 'KING_MANA_RESOLVED':
      if(typeof document==='undefined'||document.hidden)return 0;
      return kingDuration(event.mode,!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    case 'MILLION_YEAR_RESOLVED':
      if(typeof document==='undefined'||document.hidden||event.mode==='threshold'||event.mode==='start')return 0;
      return millionYearDuration(!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    case 'MONUMENT_VFX':
      if(event.mode==='point'||event.mode==='double'||typeof document==='undefined'||document.hidden)return 0;
      return monumentDuration(event.mode,!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    case 'MIDAS_CASTLE_RESOLVED':
      if(typeof document==='undefined'||document.hidden)return 0;
      return castleDuration('roll',!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    case 'RESTLESS_DEAD_RESOLVED':
      if(typeof document==='undefined'||document.hidden)return 0;
      return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?RESTLESS_DEAD_REDUCED_MS:RESTLESS_DEAD_MS;
    case 'BLOOD_ARMY_RESOLVED':
      if(typeof document==='undefined'||document.hidden)return 0;
      return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?BLOOD_ARMY_REDUCED_MS:BLOOD_ARMY_MS;
    case 'SKELETON_SWORD_RESOLVED':
      if(typeof document==='undefined'||document.hidden)return 0;
      return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?SKELETON_SWORD_REDUCED_MS:SKELETON_SWORD_MS;
    case 'VAMPIRE_MANOR_RESOLVED':
      if(typeof document==='undefined'||document.hidden)return 0;
      return manorDuration(event.choice,!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    case 'NECROPOLIS_ZONE_TRANSFER':
      if(typeof document==='undefined'||document.hidden||event.count===0)return 0;
      return event.mode==='recycle'?necropolisDuration(event.mode,!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches):0;
    case 'SKELETON_ARMY_RESOLVED':
      if(typeof document==='undefined'||document.hidden)return 0;
      return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?SKELETON_ARMY_REDUCED_MS:SKELETON_ARMY_MS;
    case 'MADNESS_INFUSION_RESOLVED':
      if(typeof document==='undefined'||document.hidden)return 0;
      return madnessDuration(event.outcome,!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    case 'FROSTWATER_SWORD_STRUCK':
      if(typeof document==='undefined'||document.hidden||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return 0;
      return event.index===0?FROSTWATER_FIRST_MS:FROSTWATER_FLIGHT_MS;
    case 'INFERNAL_PILLAR_ERUPTED':
      if(typeof document==='undefined'||document.hidden||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return 0;
      return INFERNAL_PILLAR_RISE_MS;
    case 'FATE_SUN_RESOLVED':
      if(typeof document==='undefined'||document.hidden)return 0;
      return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?FATE_SUN_REDUCED_MS:FATE_SUN_MS;
    case 'SUN_DICE_ROLLED':
      if(typeof document==='undefined'||document.hidden)return 0;
      return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?SUN_DICE_REDUCED_MS:SUN_DICE_MS;

    case 'COMBAT_STRIKE':
      return 210;
    case 'ATTACK_DECLARED':
      return 230;
    case 'DAMAGE_DEALT':
      return 200;
    case 'HEALING_DONE':
      return 200;
    case 'ARMOR_GAINED':
      return 150;
    case 'STATUS_APPLIED':
      return 140;
    case 'STATUS_TRIGGERED':
      return 180;
    case 'COMBAT_WEAR_APPLIED':
      return 100;
    case 'MINION_BUFFED':
      return 220;
    case 'MINION_SUMMONED':
      return 200;
    case 'FIELD_PLAYED':
      if(event.cardId===JURASSIC_ID){if(typeof document==='undefined'||document.hidden)return 0;return millionYearDuration(!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);}
      if(event.cardId===MONUMENT_ID){if(typeof document==='undefined'||document.hidden)return 0;return monumentDuration('enter',!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);}
      if(event.cardId===MIDAS_CASTLE_ID){if(typeof document==='undefined'||document.hidden)return 0;return castleDuration('enter',!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);}
      if(event.cardId===VAMPIRE_MANOR_ID){if(typeof document==='undefined'||document.hidden)return 0;return manorDuration('enter',!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);}
      if(event.cardId===NECROPOLIS_ID){if(typeof document==='undefined'||document.hidden)return 0;return necropolisDuration('enter',!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);}
      if(event.cardId===GARDEN_ID){if(typeof document==='undefined'||document.hidden)return 0;return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?GARDEN_REDUCED_MS:GARDEN_ENTER_MS;}
      return 240;
    case 'ABILITY_ACTIVATED':
      if(event.cardId===GARDEN_ID){if(typeof document==='undefined'||document.hidden)return 0;return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?GARDEN_REDUCED_MS:GARDEN_TAP_MS;}
      return 200;
    case 'FINAL_TRIGGER_FIRED':
      return 240;
    case 'CREATURE_PHASED_OUT':
    case 'CREATURE_PHASED_IN':
      return 220;
    case 'RESOURCE_USED':
      return 190;
    case 'STATUS_EVOLVED':
    case 'POISON_LETHAL':
      return 220;
    case 'TIME_OF_DAY_CHANGED':
      return 380;
    case 'TURN_MANA_PICKED':
      return 120;
    case 'METEOR_IMPACT':
      return 450;
    case 'SCHEDULED_SPELL_IMPACT':
      if(event.cardId===EXCALIBUR_ID){if(typeof document==='undefined'||document.hidden)return 0;return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?EXCALIBUR_REDUCED_MS:EXCALIBUR_MS;}
      return event.cardId === GRAY_CLAW_ID ? 240 : 0;
    case 'SPELL_CAST':
      if(GRAY_V2_CINEMATIC_IDS.has(event.cardId)){if(typeof document==='undefined'||document.hidden)return 0;return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?GRAY_V2_CINEMATIC_REDUCED_MS:2100;}
      if(event.cardId===TOFU_FAREWELL_ID){if(typeof document==='undefined'||document.hidden)return 0;return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?FAREWELL_REDUCED_MS:FAREWELL_MS;}
      if(event.cardId===EDEN_EDICT_ID){if(typeof document==='undefined'||document.hidden)return 0;return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?EDICT_REDUCED_MS:EDICT_MS;}
      if(event.cardId===CATHEDRAL_JUDGMENT_ID){if(typeof document==='undefined'||document.hidden)return 0;return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?JUDGMENT_REDUCED_MS:JUDGMENT_INTRO_MS;}
      if(event.cardId===ROYAL_MOBILIZATION_ID){if(typeof document==='undefined'||document.hidden)return 0;return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?MOBILIZE_REDUCED_MS:MOBILIZE_MS;}
      if(event.cardId===IMPERIAL_COMMAND_ID){if(typeof document==='undefined'||document.hidden)return 0;return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?IMPERIAL_REDUCED_MS:IMPERIAL_MS;}
      if(event.cardId===NO_RETREAT_ID){if(typeof document==='undefined'||document.hidden)return 0;return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?NO_RETREAT_REDUCED_MS:NO_RETREAT_MS;}
      if(event.cardId===WILD_WRATH_ID){if(typeof document==='undefined'||document.hidden)return 0;return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?WILD_WRATH_REDUCED_MS:WILD_WRATH_MS;}
      if(event.cardId===FOREST_WRATH_ID){if(typeof document==='undefined'||document.hidden)return 0;return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?WRATH_REDUCED_MS:WRATH_MS;}
      if(event.cardId===HEDGEHOG_HAVEN_ID){if(typeof document==='undefined'||document.hidden)return 0;return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?HAVEN_REDUCED_MS:HAVEN_MS;}
      if(event.cardId===WILD_GATHERING_ID){if(typeof document==='undefined'||document.hidden)return 0;return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?WILD_GATHERING_REDUCED_MS:WILD_GATHERING_MS;}
      if(event.cardId===NATURAL_SELECTION_ID){if(typeof document==='undefined'||document.hidden)return 0;return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?NATURAL_SELECTION_REDUCED_MS:NATURAL_SELECTION_MS;}
      if(event.cardId===HELL_SUN_ID){if(typeof document==='undefined'||document.hidden)return 0;return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?HELL_SUN_REDUCED_MS:HELL_SUN_MS;}
      if(event.cardId===SOLAR_WALL_ID){if(typeof document==='undefined'||document.hidden)return 0;return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?SOLAR_WALL_REDUCED_MS:SOLAR_WALL_MS;}
      if (typeof window !== 'undefined' && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
        if(event.cardId===PURPLE_BLACK_HOLE) return PURPLE_BLACK_HOLE_EXILE_VISUAL_MS;
        if(event.cardId===ARCANE_SPHERE_ID) return ARCANE_SPHERE_IMPACT_MS;
        if(event.cardId===LEDGER_ID)return LEDGER_ARMOR_MS;
        if(event.cardId===TIME_DUEL_ID)return TIME_DUEL_IMPACT_MS;
        if(event.cardId===FOREST_RECLAIM_ID) return FOREST_RECLAIM_IMPACT_MS;
        if(event.cardId===PRIMEVAL_FOREST_ID) return PRIMEVAL_FOREST_IMPACT_MS;
        if(event.cardId===SIN_JUDGE_ID) return SIN_JUDGE_VERDICT_MS;
      }
      return event.cardId === DOOM_SPELL_ID ? DOOM_EXILE_VISUAL_MS : 220;
    case 'BATTLECRY_TRIGGERED':
      return event.cardId === 'inferno_hellkite' ||
        event.cardId === 'leviathan_tempest'
        ? 220
        : 0;
    case 'CREATURE_BOUNCED':
      return 220;
    case 'CREATURE_TAPPED':
      return 90;
    case 'BLOCKERS_CONFIRMED':
      return 220;
    case 'MINION_DIED':
      return 220;
    case 'TURN_STARTED':
      return 460;
    case 'CARD_BURNED':
      return 380;
    case 'FATIGUE_DAMAGE':
      return 300;
    case 'CARD_DRAWN':
      return 110;
    case 'GAME_OVER':
      return 300;
    default:
      return 0;
  }
}

const AOE_SPELL_IDS = new Set([
  'flame_sweep',
  'volcanic_burst',
  'meteor_cataclysm',
  'toxic_spore_burst',
  'wild_heart_infusion',
]);

export const useGameStore = create<GameStoreState>((set, get) => {
  const initialAudio = loadAudioSettings();
  audioBus.applySettings(initialAudio);
  bgm.syncSettings(initialAudio);

  const canUseLocalBotReplay=()=>get().gameMode==='BOT' && !get().practiceCardId && !get().pveActiveNpcId;
  type AccountRun = {uid:string; runId:string; matchId:string; npcId:string; moves:PveMove[]};
  let run: AccountRun | undefined;
  let pending: AccountRun | undefined;
  const logMove = (state:GameState, move:PveMove) => {
    if (run && run.matchId === state.matchId && get().pveActiveNpcId === run.npcId) run.moves.push(move);
  };
  const dispatchAction: typeof reduceAction = (state, action) => {
    const result = reduceAction(state, action);
    logMove(state, action.type !== 'TICK_CLOCK' && action.type !== 'CONCEDE' && (action.playerId === 'ai'||isGrayV2AutoTurn(state,action.playerId)) ? 'bot' : action);
    return result;
  };
  const endTurnOnTimeout: typeof reduceTimeout = (...args) => {
    const result = reduceTimeout(...args);
    logMove(args[0], 'timeout-end');
    return result;
  };
  const resolveMandatoryChoiceOnTimeout: typeof reduceChoice = (...args) => {
    const result = reduceChoice(...args);
    logMove(args[0], 'timeout-choice');
    return result;
  };
  const saveAccountMatch = async () => {
    const entry = pending;
    if (!entry || get().pveSaving || entry.uid !== get().pveAccountId) return;
    set({pveSaving:true,pveSaveError:false});
    try {
      const result = await authHooks?.onPveFinish?.(entry.uid, entry.runId, entry.moves);
      if (!result) throw new Error('Unavailable');
      if (pending !== entry || entry.uid !== get().pveAccountId) return;
      pending = undefined;
      set({pveSaving:false,pveProgress:result.progress,
        pveLastResult:{npcId:entry.npcId,won:result.won,advanced:result.advanced,goldAwarded:result.goldAwarded}});
    } catch {
      if (pending === entry) set({pveSaving:false,pveSaveError:true});
    }
  };

  const freshestPveProgress = (current: PveProgress): PveProgress => {
    if (get().pveAccountId) return current;
    const saved = loadLocalPveProgress();
    return saved.clearedStages > current.clearedStages ? saved : current;
  };

  // Only reducer-produced game-over transitions reach here; no public 'mark won' action.
  const settleLocalPve = (finalState: GameState, events: GameEvent[]): void => {
    const current = get();
    const npcId = current.pveActiveNpcId;
    if (!npcId || current.pveLastResult || current.gameMode !== 'BOT' ||
        current.gameState?.matchId !== finalState.matchId || finalState.players.ai.deckId !== 'pve-' + npcId ||
        finalState.phase !== 'GAME_OVER' ||
        !events.some(event => event.type === 'GAME_OVER' && event.winner === finalState.winner && event.reason === finalState.endReason)) return;
    const npc = PVE_NPC_MATCHES.find(match => match.id === npcId);
    if (!npc) return;
    const won = finalState.winner === 'PLAYER_WIN' && finalState.endReason !== 'CONCEDE' && finalState.pveObjective?.status === 'WON';
    if (run || current.pveAccountId) {
      const finished = run;
      run = undefined;
      if (finished && current.pveAccountId === finished.uid && finished.matchId === finalState.matchId) {
        pending = finished;
        void saveAccountMatch();
      }
      set({pveLastResult:{npcId,won,advanced:false,goldAwarded:0}});
      return;
    }
    const progress = freshestPveProgress(current.pveProgress);
    const stage = (npc.chapter - 1) * PVE_STAGES_PER_CHAPTER + npc.stage;
    const result = won
      ? applyVerifiedPveVictory(progress, stage)
      : { progress, advanced: false, goldAwarded: 0 };
    if (result.advanced) saveLocalPveProgress(result.progress);
    set({
      pveProgress: result.progress,
      pveLastResult: { npcId, won, advanced: result.advanced, goldAwarded: result.goldAwarded },
    });
  };
  let replayProfileMatchId:string|undefined;
  let replayProfile:BotReplayProfile|undefined;
  function matchReplayProfile(state:GameState) {
    if(!canUseLocalBotReplay() || !localBotReplay.enabled())return;
    if(replayProfileMatchId!==state.matchId){
      replayProfileMatchId=state.matchId;replayProfile=localBotReplay.profile();
    }
    return replayProfile;
  }
  function finishLocalReplay(state:GameState) {
    if(canUseLocalBotReplay())localBotReplay.finish(state);
  }

  const cancelSession = () => {
    localBotReplay.discard();
    replayProfileMatchId=undefined;
    replayProfile=undefined;
    activeSessionId += 1;
    sfx.stopLegendaryVoices();
    cancelActiveCutscene();
    activeAiSessionId = null;
    aoePulseSeq += 1;
    buffedMinionSeq.clear();
    opponentRevealPinned = false;
    opponentRevealExpired = false;
    clearAllPendingTimers();
    vfxClock.reset();
    vfxBus.emit({ type: 'CLEAR_ALL' });
    set({
      isAnimating: false,
      aiThinking: false,
      activeEvent: null,
      attackingMinionId: null,
      attackTargetRef: null,
      damagedTargets: [],
      buffedMinionIds: [],
      burnedCardAlert: null,
      aoePulseSide: null,
      lethalClimaxPending: false,
      opponentRevealCard: null,
      turnBanner: null,
      xPicker: null,
      timeCastPicker:null,
      emberChoice: null,
      castModePicker: null,
      multiTargetPicker: null,
      inspectedCard: null,
      graveyardModalPlayer: null,
      activeEmotes: { player: null, ai: null },
      interaction: { mode: 'IDLE' },
    });
  };

  const triggerEmote = (
    playerId: PlayerId,
    text: string,
    sessionId: number,
    playSound = true
  ): void => {
    const id = ++emoteSeq;
    if (playSound) {
      sfx.play('emote');
    }
    set((state) => ({
      activeEmotes: {
        ...state.activeEmotes,
        [playerId]: { id, text },
      },
    }));
    scheduleTimeout(
      () => {
        set((state) => {
          if (state.activeEmotes[playerId]?.id !== id) return {};
          return {
            activeEmotes: {
              ...state.activeEmotes,
              [playerId]: null,
            },
          };
        });
      },
      EMOTE_DURATION_MS,
      sessionId
    );
  };

  const pushFloatingIndicator = (
    indicator: FloatingIndicator,
    sessionId: number
  ) => {
    set((state) => ({
      damagedTargets: [
        ...state.damagedTargets.filter((item) => !(
          indicator.kind === 'guard' && item.kind === 'guard' &&
          (indicator.target.kind === 'MINION' && item.target.kind === 'MINION'
            ? indicator.target.instanceId === item.target.instanceId
            : indicator.target.kind === 'HERO' && item.target.kind === 'HERO' &&
              indicator.target.playerId === item.target.playerId)
        )),
        indicator,
      ],
    }));
    scheduleTimeout(
      () => {
        set((state) => ({
          damagedTargets: state.damagedTargets.filter((item) => item.id !== indicator.id),
        }));
      },
      680,
      sessionId
    );
  };

  const commitInstantResult = (
    beforeState: GameState,
    finalState: GameState,
    events: GameEvent[]
  ): void => {
    settleLocalPve(finalState, events);
    finishLocalReplay(finalState);
    const newLogs = buildLogEntries(
      events,
      beforeState,
      finalState,
      get().gameMode === 'ONLINE'
    );
    aoePulseSeq += 1;
    buffedMinionSeq.clear();
    opponentRevealPinned = false;
    opponentRevealExpired = false;
    set((state) => ({
      gameState: finalState,
      displayState: finalState,
      isAnimating: false,
      activeEvent: null,
      attackingMinionId: null,
      attackTargetRef: null,
      damagedTargets: [],
      buffedMinionIds: [],
      burnedCardAlert: null,
      aoePulseSide: null,
      lethalClimaxPending: false,
      opponentRevealCard: null,
      turnBanner: null,
      hoveredCard: pruneHoveredCard(state.hoveredCard, finalState),
      inspectedCard: pruneInspectedCard(state.inspectedCard, finalState),
      actionLog: appendLogEntries(state.actionLog, newLogs),
      recapLog: appendRecap(state.recapLog, newLogs),
    }));
  };

  const runEventQueue = async (
    beforeState: GameState,
    finalState: GameState,
    events: GameEvent[],
    sessionId: number
  ): Promise<void> => {
    if (sessionId !== activeSessionId) return;

    if (instantAnimationsMode) {
      commitInstantResult(beforeState, finalState, events);
      return;
    }

    const isOnline = get().gameMode === 'ONLINE';
    settleLocalPve(finalState, events);
    finishLocalReplay(finalState);
    const newLogs = buildLogEntries(events, beforeState, finalState, isOnline);

    set((state) => ({
      ...(isOnline ? {} : { gameState: finalState }),
      isAnimating: true,
      actionLog: appendLogEntries(state.actionLog, newLogs),
      recapLog: appendRecap(state.recapLog, newLogs),
    }));

    let visualState = get().displayState ?? beforeState;
    let starIndex=0,judgmentIndex=0;
    const judgmentHits=events.filter(isJudgmentHit).length;
    const barrowMarks=barrowResolutionEvents(beforeState,events);
    const groveMarks=groveSummonEvents(beforeState,events);
    const havenHits=havenLacerations(beforeState,events);
    const restlessSources=new Set(events.flatMap(e=>e.type==='RESTLESS_DEAD_RESOLVED'?[e.instanceId]:[]));
    const bloodArmySources=new Set(events.flatMap(e=>e.type==='BLOOD_ARMY_RESOLVED'?[e.instanceId]:[]));
    const armySources=new Set(events.flatMap(e=>e.type==='SKELETON_ARMY_RESOLVED'?[e.instanceId]:[]));
    const madnessSources=new Set(events.flatMap(e=>e.type==='MADNESS_INFUSION_RESOLVED'?[e.instanceId]:[]));
    const frostwaterSources=new Set(events.flatMap(e=>e.type==='FROSTWATER_SWORD_STRUCK'?[e.instanceId]:[]));
    const frostwaterStatusIds=new Set(events.flatMap(e=>e.type==='FROSTWATER_SWORD_STRUCK'&&e.statusEventId?[e.statusEventId]:[]));
    const pillarSources=new Set(events.flatMap(e=>e.type==='INFERNAL_PILLAR_ERUPTED'?[e.instanceId]:[]));
    const fieldPhases=events.filter(isTimeFieldPhase);
    const ledgerArmor = new Map<string, boolean>();
    for (const cast of events) if (cast.type==='SPELL_CAST' && cast.cardId===LEDGER_ID) {
      const {armor}=ledgerResolvedEvents(cast,events);
      armor.forEach((mark,i)=>ledgerArmor.set(mark.id,i===0 && armor.length===2 &&
        events[events.findIndex(e=>e.id===mark.id)+1]?.id===armor[1].id));
    }

    // Polished 4-stage 3D status pipelines (currently 'freeze' & 'wet') own their own launch/impact visuals —
    // suppress overlapping legacy PROJECTILE (and BLUE resource IMPACT_BURST) targeting the same unit in this batch.
    const POLISHED_STATUS_VFX = new Set<StatusKind>(['freeze', 'wet', 'burn']);
    const targetKeyOf = (ref: TargetRef): string =>
      ref.kind === 'HERO' ? `HERO:${ref.playerId}` : `MINION:${ref.instanceId}`;
    const polishedStatusTargetKeys = new Set<string>();
    for (const ev of events) {
      if (ev.type === 'STATUS_APPLIED' && POLISHED_STATUS_VFX.has(ev.status)) {
        polishedStatusTargetKeys.add(targetKeyOf(ev.target));
      }
    }

    // Detect AoE Freeze (>= 3 minions frozen in one action) -> upgrade to unified 4-Stage Full-Board Blizzard Freeze!
    const batchFreezeEvents = events.filter(
      (e): e is Extract<GameEvent, { type: 'STATUS_APPLIED' }> =>
        e.type === 'STATUS_APPLIED' && e.status === 'freeze' && e.target.kind === 'MINION' && !frostwaterStatusIds.has(e.id),
    );
    const batchFreezeEventIds = new Set<string>();
    const batchFreezeTargetIds: string[] = [];
    let blizzardSide: PlayerId | 'BOTH' = 'ai';
    let blizzardEmitted = false;
    if (batchFreezeEvents.length >= 3) {
      let hitsAi = false;
      let hitsPlayer = false;
      for (const fe of batchFreezeEvents) {
        batchFreezeEventIds.add(fe.id);
        if (fe.target.kind === 'MINION') {
          batchFreezeTargetIds.push(fe.target.instanceId);
          const m =
            findMinionOnAnyBoard(beforeState, fe.target.instanceId) ??
            findMinionOnAnyBoard(finalState, fe.target.instanceId);
          if (m?.ownerId === 'ai') hitsAi = true;
          else if (m?.ownerId === 'player') hitsPlayer = true;
        }
      }
      blizzardSide = hitsAi && hitsPlayer ? 'BOTH' : hitsPlayer ? 'player' : 'ai';
    }

    // Detect AoE Wet (>= 3 minions soaked in one action) -> upgrade to unified 4-Stage Full-Board Wet Deluge!
    const batchWetEvents = events.filter(
      (e): e is Extract<GameEvent, { type: 'STATUS_APPLIED' }> =>
        e.type === 'STATUS_APPLIED' && e.status === 'wet' && e.target.kind === 'MINION' && !frostwaterStatusIds.has(e.id),
    );
    const batchWetEventIds = new Set<string>();
    const batchWetTargetIds: string[] = [];
    let delugeSide: PlayerId | 'BOTH' = 'ai';
    let delugeEmitted = false;
    if (batchWetEvents.length >= 3) {
      let hitsAi = false;
      let hitsPlayer = false;
      for (const we of batchWetEvents) {
        batchWetEventIds.add(we.id);
        if (we.target.kind === 'MINION') {
          batchWetTargetIds.push(we.target.instanceId);
          const m =
            findMinionOnAnyBoard(beforeState, we.target.instanceId) ??
            findMinionOnAnyBoard(finalState, we.target.instanceId);
          if (m?.ownerId === 'ai') hitsAi = true;
          else if (m?.ownerId === 'player') hitsPlayer = true;
        }
      }
      delugeSide = hitsAi && hitsPlayer ? 'BOTH' : hitsPlayer ? 'player' : 'ai';
    }

    // Detect AoE Burn (>= 3 minions burned in one action) -> upgrade to unified 4-Stage Full-Board Inferno Burn!
    const batchBurnEvents = events.filter(
      (e): e is Extract<GameEvent, { type: 'STATUS_APPLIED' }> =>
        e.type === 'STATUS_APPLIED' && e.status === 'burn' && e.target.kind === 'MINION',
    );
    const batchBurnEventIds = new Set<string>();
    const batchBurnTargetIds: string[] = [];
    let infernoSide: PlayerId | 'BOTH' = 'ai';
    let infernoEmitted = false;
    const hasInfernoBurnInBatch = batchBurnEvents.length >= 3;
    if (hasInfernoBurnInBatch) {
      let hitsAi = false;
      let hitsPlayer = false;
      for (const be of batchBurnEvents) {
        batchBurnEventIds.add(be.id);
        if (be.target.kind === 'MINION') {
          batchBurnTargetIds.push(be.target.instanceId);
          const m =
            findMinionOnAnyBoard(beforeState, be.target.instanceId) ??
            findMinionOnAnyBoard(finalState, be.target.instanceId);
          if (m?.ownerId === 'ai') hitsAi = true;
          else if (m?.ownerId === 'player') hitsPlayer = true;
        }
      }
      infernoSide = hitsAi && hitsPlayer ? 'BOTH' : hitsPlayer ? 'player' : 'ai';
    }

    const playedCreatureCutscenes = new Set<string>();
    const priorChoice=beforeState.pendingBoardKeepChoice;
    const choiceCard=priorChoice?.casterCardId?findCardDef(priorChoice.casterCardId):undefined;
    const redChoice=priorChoice&&choiceCard&&redLiteTier(choiceCard)&&
      finalState.pendingBoardKeepChoice?.sourceInstanceId!==priorChoice.sourceInstanceId&&
      !events.some(e=>e.type==='SPELL_CAST'&&e.instanceId===priorChoice.sourceInstanceId)
      ?{priorChoice,choiceCard}:undefined;
    try {
      if(redChoice&&events.length){
        const mark=redChoice.priorChoice;
        const cues=planRedLiteSpell(redChoice.choiceCard,{
          id:'red-resolution-'+events[0].id,type:'SPELL_CAST',playerId:mark.casterId,
          cardId:redChoice.choiceCard.id,instanceId:mark.sourceInstanceId,
        },{
          hero:side=>getTargetCenter({kind:'HERO',playerId:side}),
          target:getTargetCenter,slot:(side,i)=>getSlotCenter(side,i,'CREATURE'),
          board:side=>{const p=getBoardSideCenter(side);return p?{...p,width:410}:null;},
          draw:side=>{const r=document.querySelector(side==='player'?'[data-player-hand]':'[data-opponent-hand]')?.getBoundingClientRect();return r&&r.width>0&&r.height>0?{x:r.left+r.width/2,y:r.top+r.height*.4}:null;},
          graveyard:getGraveyardCenter,
        },events,true);
        if(cues?.length)vfxBus.emit({type:'SPELL_SHOWCASE',cues});
      }
      for (const event of events) {
        if (sessionId !== activeSessionId) return;

        let starFlight=false,barrowDuration=0;
        const allowLegendary=(cardId:string)=>allowLegendaryAnimation(get().settings.disableLegendaryAnimations,cardId);
        const grove=groveMarks.get(event.id);
        if(grove&&typeof document!=='undefined'&&!document.hidden){
          const cue=planAncientGrove(grove,{hero:side=>getTargetCenter({kind:'HERO',playerId:side}),graveyard:getGraveyardCenter,slot:(side,index)=>getSlotCenter(side,index,'CREATURE'),
            board:side=>{const a=getSlotCenter(side,0,'CREATURE'),b=getSlotCenter(side,6,'CREATURE');if(a&&b)return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,width:Math.abs(a.x-b.x)*7/6};const p=getBoardSideCenter(side);return p?{...p,width:410}:null;},
            resource:side=>{if(side==='player'){const r=document.querySelector('[data-resource-color=GREEN]')?.getBoundingClientRect();if(r&&r.width>0&&r.height>0)return {x:r.left+r.width/2,y:r.top+r.height/2};}return getGraveyardCenter(side)??getTargetCenter({kind:'HERO',playerId:side});}});
          if(cue){vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});if(allowLegendary(ANCIENT_GROVE_ID)){const reduced=Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);if(!reduced){sfx.play('tap');scheduleTimeout(()=>{sfx.play('block');vfxClock.addBoardTrauma(.18);},2620,sessionId);}if(!await sleepForSession(reduced?GROVE_REDUCED_MS:GROVE_MS,sessionId))return;}}
        }
        const barrow=barrowMarks.get(event.id);
        if(barrow&&typeof document!=='undefined'&&!document.hidden){
          const cue=planAnimalBarrow(barrow,{hero:side=>getTargetCenter({kind:'HERO',playerId:side}),graveyard:getGraveyardCenter,
            board:side=>{const a=getSlotCenter(side,0,'CREATURE'),b=getSlotCenter(side,6,'CREATURE');if(a&&b)return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,width:Math.abs(a.x-b.x)*7/6};const p=getBoardSideCenter(side);return p?{...p,width:410}:null;},
            draw:side=>{const r=document.querySelector(side==='player'?'[data-player-hand]':'[data-opponent-hand]')?.getBoundingClientRect();return r&&r.width>0&&r.height>0?{x:r.left+r.width/2,y:r.top+r.height*.4}:null;}});
          if(cue){vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});if(allowLegendary(ANIMAL_BARROW_ID)){const reduced=Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);barrowDuration=reduced?BARROW_REDUCED_MS:BARROW_MS;if(!reduced){sfx.play('tap');scheduleTimeout(()=>sfx.play('draw'),2040,sessionId);}}}
        }
        if(event.type==='SPELL_CAST'&&event.cardId===STARS_ID)starIndex=0;
        if(event.type==='DAMAGE_DEALT'&&event.sourceCardId===STARS_ID&&allowLegendary(STARS_ID)&&!instantAnimationsMode&&
            typeof document!=='undefined'&&!document.hidden&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
          const at=getTargetCenter(event.target);
          const index=starIndex++%7;
          if(at){
            vfxBus.emit({type:'FALLING_STAR',at,index});
            if(!await sleepForSession(flightMs(index),sessionId))return;
            starFlight=true;
          }
        }
        if(isJudgmentHit(event)&&allowLegendary(CATHEDRAL_JUDGMENT_ID)&&typeof document!=='undefined'&&!document.hidden&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
          const own=getBoardSideCenter('player'),foe=getBoardSideCenter('ai'),origin=own&&foe?{x:(own.x+foe.x)/2,y:(own.y+foe.y)/2}:{x:window.innerWidth/2,y:window.innerHeight/2};
          const cue=planJudgmentShot(event,getTargetCenter(event.target),origin,judgmentHits,judgmentIndex++);
          if(cue?.judgmentShot){vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});if(!await sleepForSession(cue.judgmentShot.flight,sessionId))return;starFlight=true;}
        }
        const prevVisualState = visualState;
        if(event===fieldPhases[0]){
          // Read positions before removing any creature from the displayed board.
          const cue=planTimeFieldImpact(fieldPhases,{
            target:getTargetCenter,
            board:side=>{
              const a=getSlotCenter(side,0,'CREATURE'), b=getSlotCenter(side,6,'CREATURE');
              if(a&&b)return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,width:Math.abs(a.x-b.x)*7/6};
              const p=getBoardSideCenter(side);
              return p?{...p,width:410}:null;
            },
          });
          if(cue)vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});
        }
        const preTargetCenter =
          event.type === 'MINION_DIED' || event.type === 'CREATURE_BOUNCED'
            ? getTargetCenter({ kind: 'MINION', instanceId: event.instanceId })
            : null;

        // Fullscreen Legendary video cutscene (when registered & enabled):
        // Awaits completion/skip before committing the summon & ETB damage/status VFX to the board.
        if ((event.type === 'MINION_SUMMONED' || event.type === 'TIME_DRAGON_AWAKENED') && !isLegendaryTokenSummon(event)) {
          const baseCinematicId = creatureCinematicIdForEvent(event)!;
          const cinematicId = event.type==='MINION_SUMMONED'
            ? actualCreatureFormCinematic(event.cardId,findMinionOnAnyBoard(finalState,event.instanceId)?.cardId) ?? baseCinematicId
            : baseCinematicId;
          const reducedMotion =
            typeof window !== 'undefined' &&
            Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
          const documentHidden = typeof document !== 'undefined' && document.hidden;
          if (hasPlayedGrokCreatureInBatch(cinematicId, playedCreatureCutscenes)) {
            markCutscenePlayedForEvent(event.id);
          } else if (
            shouldPlayCardCutscene(cinematicId, {
              vfxPreset: get().settings.vfxPreset,
              disableLegendaryAnimations:get().settings.disableLegendaryAnimations,
              reducedMotion,
              instantMode: instantAnimationsMode,
              documentHidden,
            })
          ) {
            const cutsceneRes = await playCardCutscene({
              cardId: cinematicId,
              playerId: event.playerId,
              instanceId: event.instanceId,
            });
            if (sessionId !== activeSessionId) return;
            if (cutsceneRes.status !== 'fallback') {
              playedCreatureCutscenes.add(cinematicId);
              markCutscenePlayedForEvent(event.id);
            }
          }
        }

        visualState = applyVisualEventToDisplayState(visualState, event, finalState);

        set((state) => ({
          activeEvent: event,
          displayState: visualState,
          hoveredCard: pruneHoveredCard(state.hoveredCard, visualState),
          inspectedCard: pruneInspectedCard(state.inspectedCard, visualState),
        }));

        switch (event.type) {
          case 'TURN_STARTED': {
            sfx.play('turn_start');
            const bannerId = `banner_${event.id}`;
            const isPlayer = event.activePlayer === 'player';
            set({
              turnBanner: {
                id: bannerId,
                text: isPlayer ? 'เทิร์นของคุณ' : 'เทิร์นคู่ต่อสู้',
                subtext: isPlayer
                  ? 'Your Turn'
                  : get().gameMode === 'ONLINE'
                    ? 'Opponent Turn'
                    : 'AI Turn',
                playerId: event.activePlayer,
              },
            });
            scheduleTimeout(
              () => {
                set((state) =>
                  state.turnBanner?.id === bannerId ? { turnBanner: null } : {}
                );
              },
              1050,
              sessionId
            );
            break;
          }
          case 'TURN_MANA_PICKED': {
            sfx.play('land_tap');
            const landCenter =
              getLandCenter(event.color, event.playerId) ??
              getBoardSideCenter(event.playerId);
            if (landCenter) {
              vfxBus.emit({
                type: 'LAND_TAP_SHIMMER',
                at: landCenter,
                color: event.color,
              });
            }
            break;
          }
          case 'TIME_DRAGON_AWAKENED':
            sfx.play('play_spell','GRAY',TIME_DRAGON,'cast');
            break;
          case 'TIME_OF_DAY_CHANGED': {
            sfx.play(event.to === 'DAY' ? 'day_shift' : 'night_shift');
            vfxBus.emit({ type: 'DAY_NIGHT_SHIFT', to: event.to });
            break;
          }
          case 'CARD_DRAWN':
            sfx.play('draw');
            break;
          case 'CARD_BURNED': {
            sfx.play('damage');
            const burnCenter =
              getBoardSideCenter(event.playerId) ?? {
                x: typeof window !== 'undefined' ? window.innerWidth * 0.5 : 640,
                y: event.playerId === 'player' ? 540 : 140,
              };
            vfxBus.emit({ type: 'CARD_BURN', at: burnCenter });
            const alertId = `burn_${event.id}`;
            set({
              burnedCardAlert: {
                id: alertId,
                playerId: event.playerId,
                cardId: event.cardId,
              },
            });
            scheduleTimeout(
              () => {
                set((state) =>
                  state.burnedCardAlert?.id === alertId ? { burnedCardAlert: null } : {}
                );
              },
              1600,
              sessionId
            );
            break;
          }
          case 'FATIGUE_DAMAGE': {
            sfx.play('damage');
            const fatigueAt = getTargetCenter({ kind: 'HERO', playerId: event.playerId });
            if (fatigueAt) {
              vfxBus.emit({
                type: 'IMPACT_BURST',
                at: fatigueAt,
                element: 'shadow',
                intensity: event.amount >= 5 ? 'heavy' : event.amount >= 3 ? 'medium' : 'light',
              });
            }
            pushFloatingIndicator(
              {
                id: `dmg_${event.id}`,
                target: { kind: 'HERO', playerId: event.playerId },
                amount: event.amount,
                kind: 'damage',
              },
              sessionId
            );
            break;
          }
          case 'CARD_PLAYED': {
            // A5: Subtle mana-spend wisps from mana tray to played card/board (<= 300ms, 2D only)
            if (event.manaSpent > 0) {
              const playedDef = findCardDef(event.cardId);
              const manaColor: ManaColor =
                playedDef && playedDef.color !== 'COLORLESS' && playedDef.color !== 'MULTI'
                  ? playedDef.color
                  : prevVisualState.players[event.playerId].hero.color;
              const manaOrigin = getLandCenter(manaColor, event.playerId);
              const dest = getBoardSideCenter(event.playerId);
              if (manaOrigin && dest) {
                vfxBus.emit({
                  type: 'MANA_SPEND',
                  from: manaOrigin,
                  to: dest,
                  color: manaColor,
                });
              }
            }
            if (event.playerId === 'ai') {
              const revealId = event.id;
              opponentRevealExpired = false;
              set({
                opponentRevealCard: {
                  id: revealId,
                  cardId: event.cardId,
                  manaSpent: event.manaSpent,
                },
              });
              scheduleTimeout(
                () => {
                  if (get().opponentRevealCard?.id !== revealId) return;
                  opponentRevealExpired = true;
                  if (!opponentRevealPinned) {
                    set({ opponentRevealCard: null });
                  }
                },
                1400,
                sessionId
              );
            }
            break;
          }
          case 'MINION_SUMMONED': {
            sfx.play('play_minion');
            const element = event.cardId === VAMPIRE_MANOR_MAID_ID ? 'shadow' : 'gold';
            const summonedDef = findCardDef(event.cardId);
            if (!isLegendaryTokenSummon(event) && (summonedDef?.rarity === 'LEGENDARY' || event.cardId === VAMPIRE_MANOR_MAID_ID)) {
              if (!wasCutscenePlayedForEvent(event.id)) {
                sfx.playLegendarySummon(event.cardId);
              }
              const emitLegendaryVfx = () => {
                if (sessionId !== activeSessionId) return;
                const pos =
                  getTargetCenter({ kind: 'MINION', instanceId: event.instanceId }) ??
                  getSlotCenter(event.playerId, event.slotIndex, 'CREATURE') ??
                  getBoardSideCenter(event.playerId);
                if (pos) {
                  vfxBus.emit({ type: 'BUFF_RING', at: pos, element, isLegendary: true });
                  vfxBus.emit({
                    type: 'IMPACT_BURST',
                    at: pos,
                    element,
                    intensity: 'medium',
                  });
                }
              };
              if (typeof requestAnimationFrame !== 'undefined') {
                requestAnimationFrame(emitLegendaryVfx);
              } else {
                emitLegendaryVfx();
              }
            }
            break;
          }
          case 'FIELD_PLAYED': {
            sfx.play('field_play');
            if(event.cardId===JURASSIC_ID){const cue=planMillionYearEntry(event,{board:side=>{const at=getBoardSideCenter(side);return {x:at?.x??window.innerWidth/2,y:at?.y??window.innerHeight*(side==='player'?.72:.28),width:Math.min(window.innerWidth*.78,720)};},hero:side=>getTargetCenter({kind:'HERO',playerId:side}),field:id=>getFieldCenter(id)??getSlotCenter(event.playerId,0,'FIELD'),graveyard:getGraveyardCenter,deck:getDeckCenter,draw:side=>{const box=document.querySelector(side==='player'?'[data-player-hand]':'[data-opponent-hand]')?.getBoundingClientRect();return box&&box.width>0?{x:box.left+box.width/2,y:box.top+box.height*.4}:null;}});if(cue)vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});break;}
            if(event.cardId===MONUMENT_ID){const cue=planMonumentEntry(event,{board:side=>{const at=getBoardSideCenter(side);return at?{...at,width:Math.min(window.innerWidth*.78,720)}:null;},hero:side=>getTargetCenter({kind:'HERO',playerId:side}),field:id=>getFieldCenter(id)??getSlotCenter(event.playerId,0,'FIELD')});if(cue)vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});break;}
            if(event.cardId===MIDAS_CASTLE_ID){const cue=planMidasCastleEntry(event,{board:side=>{const at=getBoardSideCenter(side);return at?{...at,width:Math.min(window.innerWidth*.78,720)}:null;},hero:side=>getTargetCenter({kind:'HERO',playerId:side}),field:id=>getFieldCenter(id)??getSlotCenter(event.playerId,0,'FIELD')});if(cue)vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});break;}
            if(event.cardId===VAMPIRE_MANOR_ID){
              const cue=planManorEntry(event,{board:side=>{const at=getBoardSideCenter(side);return at?{...at,width:Math.min(window.innerWidth*.78,720)}:null;},hero:side=>getTargetCenter({kind:'HERO',playerId:side}),field:id=>getFieldCenter(id)??getSlotCenter(event.playerId,0,'FIELD')});
              if(cue)vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});break;
            }
            if(event.cardId===NECROPOLIS_ID){
              const cue=planNecropolisEntry(event,{board:side=>{const at=getBoardSideCenter(side);return at?{...at,width:Math.min(window.innerWidth*.78,720)}:null;},hero:side=>getTargetCenter({kind:'HERO',playerId:side}),field:id=>getFieldCenter(id)??getSlotCenter(event.playerId,0,'FIELD')});
              if(cue)vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});break;
            }
            if(event.cardId===GARDEN_ID){
              const cue=planGardenEntry(event,{board:side=>{const p=getBoardSideCenter(side);return p?{...p,width:Math.min(window.innerWidth*.78,720)}:null;},hero:side=>getTargetCenter({kind:'HERO',playerId:side}),field:id=>getFieldCenter(id)??getSlotCenter(event.playerId,0,'FIELD')});
              if(cue)vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});break;
            }
            if(event.cardId===HYDRA_GOD_SANCTUARY){
              const cues=planGreenSpell(event,{
                hero:side=>getTargetCenter({kind:'HERO',playerId:side}),
                board:side=>{const p=getBoardSideCenter(side);return p?{...p,width:380}:null;},
                target:getTargetCenter,
                slot:(side,index)=>getSlotCenter(side,index,'CREATURE'),
                field:getFieldCenter,
              },events);
              if(cues?.length)vfxBus.emit({type:'SPELL_SHOWCASE',cues});
            }
            break;
          }
          case 'ABILITY_ACTIVATED': {
            if(event.cardId===MONUMENT_ID&&event.sourceKind==='FIELD'){sfx.play('tap');break;}
            if(event.cardId===MIDAS_CASTLE_ID&&event.sourceKind==='FIELD'){sfx.play('tap');break;}
            if(event.cardId===VAMPIRE_MANOR_ID&&event.sourceKind==='FIELD'){sfx.play('tap');break;}
            if(event.cardId===NECROPOLIS_ID&&event.sourceKind==='FIELD'){sfx.play('tap');break;}
            if(event.cardId===GARDEN_ID&&event.sourceKind==='FIELD'){
              sfx.play('tap');const result=gardenTapResult(prevVisualState,finalState,event,events);
              const cue=result&&planGardenTap(event,{board:side=>{const p=getBoardSideCenter(side);return p?{...p,width:Math.min(window.innerWidth*.78,720)}:null;},hero:side=>getTargetCenter({kind:'HERO',playerId:side}),field:id=>getFieldCenter(id)??getSlotCenter(event.playerId,0,'FIELD'),gardenHand:marks=>marks.flatMap(mark=>{const at=codexHandCardPoint(mark.instanceId);return at?[{at,amount:mark.amount}]:[];})},result);
              if(cue)vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});break;
            }
            if(event.cardId===TIME_DRAGON){sfx.play('tap');break;}
            const abCard = findCardDef(event.cardId);
            sfx.play('play_spell', abCard?.color);
            const abElement = resolveCardVfxElement(event.cardId);
            const from =
              event.sourceKind === 'FIELD'
                ? (getFieldCenter(event.instanceId) ?? getBoardSideCenter(event.playerId))
                : (getTargetCenter({ kind: 'MINION', instanceId: event.instanceId }) ??
                  getBoardSideCenter(event.playerId));
            const to = event.target ? getTargetCenter(event.target) : null;
            const skipLegacyProj = Boolean(event.target && polishedStatusTargetKeys.has(targetKeyOf(event.target)));
            if (from && to && !skipLegacyProj) {
              vfxBus.emit({
                type: 'PROJECTILE',
                from,
                to,
                element: abElement,
                durationMs: 190,
              });
            } else if (from && !skipLegacyProj) {
              vfxBus.emit({ type: 'BUFF_RING', at: from, element: abElement });
            }
            break;
          }
          case 'FINAL_TRIGGER_FIRED': {
            sfx.play('final_trigger', undefined, event.cardId, 'final');
            const pos =
              getTargetCenter({ kind: 'MINION', instanceId: event.sourceInstanceId }) ??
              getBoardSideCenter(event.playerId);
            if (pos) {
              vfxBus.emit({
                type: 'REANIMATE_RISE',
                at: pos,
                element: resolveCardVfxElement(event.cardId),
              });
            }
            break;
          }
          case 'CREATURE_PHASED_OUT':
          case 'CREATURE_PHASED_IN': {
            if(isTimeFieldPhase(event)&&event!==fieldPhases[0])break;
            sfx.play('phase_out');
            if(isTimeFieldPhase(event))break;
            const pos =
              getTargetCenter({ kind: 'MINION', instanceId: event.instanceId }) ??
              getBoardSideCenter(event.ownerId);
            if (pos) {
              vfxBus.emit({ type: 'BUFF_RING', at: pos, element: 'temporal' });
            }
            break;
          }
          case 'RESOURCE_GAINED': {
            const cue=planContractGain(event,{hero:side=>getTargetCenter({kind:'HERO',playerId:side}),target:getTargetCenter});
            if(cue)vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});break;
          }
          case 'RESOURCE_USED': {
            sfx.play('resource_use');
            const contractApplied=contractMarkAmount(event,prevVisualState,events);
            if(contractApplied!==null){
              const cue=planContractUse(event,{hero:side=>getTargetCenter({kind:'HERO',playerId:side}),target:getTargetCenter},contractApplied);
              if(cue)vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});break;
            }
            const heroPos = getTargetCenter({ kind: 'HERO', playerId: event.playerId });
            const to = event.target ? getTargetCenter(event.target) : heroPos;
            if (to) {
              if (event.removedByOpponent) {
                vfxBus.emit({ type: 'IMPACT_BURST', at: to, element: 'shadow', intensity: 'light' });
              } else if (event.color === 'RED') {
                // Flame resource deals hostile damage / burn — emit fire projectile + impact burst, never BUFF_RING
                if (heroPos) {
                  vfxBus.emit({ type: 'PROJECTILE', from: heroPos, to, element: 'fire', durationMs: 240 });
                }
                vfxBus.emit({ type: 'IMPACT_BURST', at: to, element: 'fire', intensity: 'medium' });
              } else if (event.color === 'BLUE') {
                const oppId: PlayerId = event.playerId === 'player' ? 'ai' : 'player';
                const boardState = get().displayState ?? get().gameState;
                const targetMinionId = event.target?.kind === 'MINION' ? event.target.instanceId : null;
                const isEnemyTarget =
                  event.target?.kind === 'HERO'
                    ? event.target.playerId === oppId
                    : targetMinionId !== null
                      ? Boolean(boardState?.players[oppId].board.some((m) => m?.instanceId === targetMinionId))
                      : false;
                if (isEnemyTarget) {
                  const hasPolishedStatus = Boolean(
                    event.target && polishedStatusTargetKeys.has(targetKeyOf(event.target)),
                  );
                  if (!hasPolishedStatus) {
                    if (heroPos) {
                      vfxBus.emit({ type: 'PROJECTILE', from: heroPos, to, element: 'frost', durationMs: 240 });
                    }
                    vfxBus.emit({ type: 'IMPACT_BURST', at: to, element: 'frost', intensity: 'light' });
                  }
                } else if (!event.target) {
                  vfxBus.emit({ type: 'BUFF_RING', at: to, element: 'frost' });
                }
                // Friendly minion BLUE buff emits BUFF_RING via BUFF_APPLIED (avoids double ring)
              } else if (event.color === 'BLACK') {
                vfxBus.emit({ type: 'REANIMATE_RISE', at: to, element: 'shadow' });
              } else if (event.color === 'GRAY') {
                vfxBus.emit({ type: 'BUFF_RING', at: to, element: 'temporal' });
              } else if (event.color === 'GREEN' && !event.target) {
                vfxBus.emit({ type: 'BUFF_RING', at: to, element: 'nature' });
              }
              // YELLOW (armor), WHITE (heal), and targeted GREEN (buff) emit their dedicated ARMOR_SHIELD / HEAL_MOTES / BUFF_RING events
            }
            break;
          }
          case 'COSMIC_CLOCK_RESET_RESOLVED': {
            sfx.play('play_spell','GRAY',COSMIC_RESET_ID,'cast');
            const cue=planCosmicReset(event,{hero:side=>getTargetCenter({kind:'HERO',playerId:side}),
              clock:getMatchClockCenter,board:getBoardSideCenter});
            if(cue)vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});
            break;
          }
          case 'SCHEDULED_SPELL_IMPACT': {
            if(event.cardId===EXCALIBUR_ID){const result=events.find((e):e is Extract<GameEvent,{type:'EXCALIBUR_RESOLVED'}>=>e.type==='EXCALIBUR_RESOLVED'&&e.playerId===event.playerId);if(result){const cue=planExcalibur(result,{hero:side=>getTargetCenter({kind:'HERO',playerId:side}),slot:(side,i)=>getSlotCenter(side,i,'CREATURE'),board:side=>{const p=getBoardSideCenter(side);return p?{...p,width:Math.min(window.innerWidth*.67,580)}:null;}});if(cue)vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});}break;}
            if (event.cardId !== GRAY_CLAW_ID) break;
            const cue = planGrayClawImpact(event, {
              hero: (side) => getTargetCenter({ kind: 'HERO', playerId: side }),
              board: (side) => {
                const first = getSlotCenter(side, 0, 'CREATURE');
                const last = getSlotCenter(side, 6, 'CREATURE');
                if (first && last && Math.abs(first.x - last.x) > 24) {
                  return { x: (first.x + last.x) / 2, y: (first.y + last.y) / 2,
                    width: Math.abs(last.x - first.x) * 7 / 6 };
                }
                const row = getBoardSideCenter(side);
                return row ? { ...row, width: Math.min(window.innerWidth * .67, 580) } : null;
              },
            });
            if (cue) vfxBus.emit({ type: 'SPELL_SHOWCASE', cues: [cue] });
            break;
          }
          case 'KING_MANA_RESOLVED': {
            if(typeof document==='undefined'||document.hidden)break;
            const cue=planUnclothedKing(event,{hero:side=>getTargetCenter({kind:'HERO',playerId:side}),board:side=>{const p=getBoardSideCenter(side);return p?{...p,width:Math.min(window.innerWidth*.67,580)}:null;}});
            if(cue)vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});
            break;
          }
          case 'MILLION_YEAR_RESOLVED': {
            if(typeof document==='undefined'||document.hidden)break;
            const cue=planMillionYearResult(event,{board:side=>{const at=getBoardSideCenter(side);return {x:at?.x??window.innerWidth/2,y:at?.y??window.innerHeight*(side==='player'?.72:.28),width:Math.min(window.innerWidth*.78,720)};},hero:side=>getTargetCenter({kind:'HERO',playerId:side}),field:id=>getFieldCenter(id)??getSlotCenter(event.playerId,0,'FIELD'),graveyard:getGraveyardCenter,deck:getDeckCenter,draw:side=>{const box=document.querySelector(side==='player'?'[data-player-hand]':'[data-opponent-hand]')?.getBoundingClientRect();return box&&box.width>0?{x:box.left+box.width/2,y:box.top+box.height*.4}:null;}});if(cue)vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});break;
          }
          case 'MONUMENT_VFX': {
            if(typeof document==='undefined'||document.hidden)break;
            const cue=planMonumentResult(event,{board:side=>{const at=getBoardSideCenter(side);return at?{...at,width:Math.min(window.innerWidth*.78,720)}:null;},hero:side=>getTargetCenter({kind:'HERO',playerId:side}),field:id=>getFieldCenter(id)??getSlotCenter(event.playerId,0,'FIELD'),slot:(side,i)=>getSlotCenter(side,i,'CREATURE'),draw:side=>{const box=document.querySelector(side==='player'?'[data-player-hand]':'[data-opponent-hand]')?.getBoundingClientRect();return box&&box.width>0?{x:box.left+box.width/2,y:box.top+box.height*.4}:null;}});if(cue)vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});break;
          }
          case 'MIDAS_CASTLE_RESOLVED': {
            if(typeof document==='undefined'||document.hidden)break;
            const cue=planMidasCastleRoll(event,{board:side=>{const at=getBoardSideCenter(side);return at?{...at,width:Math.min(window.innerWidth*.78,720)}:null;},hero:side=>getTargetCenter({kind:'HERO',playerId:side}),field:id=>getFieldCenter(id)??getSlotCenter(event.playerId,0,'FIELD'),slot:(side,i)=>getSlotCenter(side,i,'CREATURE')});if(cue)vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});break;
          }
          case 'RESTLESS_DEAD_RESOLVED': {
            if(typeof document==='undefined'||document.hidden)break;
            const cue=planRestlessDead(event,{hero:side=>getTargetCenter({kind:'HERO',playerId:side}),slot:(side,i)=>getSlotCenter(side,i,'CREATURE'),graveyard:getGraveyardCenter,
              board:side=>{const at=getBoardSideCenter(side);return at?{...at,width:Math.min(window.innerWidth*.8,760)}:null;}});
            if(cue)vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});
            break;
          }
          case 'BLOOD_ARMY_RESOLVED': {
            if(typeof document==='undefined'||document.hidden)break;
            const cue=planBloodArmy(event,{hero:side=>getTargetCenter({kind:'HERO',playerId:side}),slot:(side,i)=>getSlotCenter(side,i,'CREATURE'),
              board:side=>{const at=getBoardSideCenter(side);return at?{...at,width:Math.min(window.innerWidth*.8,760)}:null;}});
            if(cue)vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});
            break;
          }
          case 'SKELETON_SWORD_RESOLVED': {
            if(typeof document==='undefined'||document.hidden)break;
            const cue=planSkeletonSword(event,{hero:side=>getTargetCenter({kind:'HERO',playerId:side}),target:getTargetCenter,
              board:side=>{const at=getBoardSideCenter(side);return at?{...at,width:Math.min(window.innerWidth*.8,760)}:null;},graveyard:getGraveyardCenter});
            if(cue)vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});
            if(!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){sfx.play('tap');scheduleTimeout(()=>{sfx.play('block');vfxClock.addBoardTrauma(.20);},3250,sessionId);}
            break;
          }
          case 'VAMPIRE_MANOR_RESOLVED': {
            if(typeof document==='undefined'||document.hidden)break;
            const cue=planManorResult(event,{
              hero:side=>getTargetCenter({kind:'HERO',playerId:side}),slot:(side,i)=>getSlotCenter(side,i,'CREATURE'),
              board:side=>{const at=getBoardSideCenter(side);return at?{...at,width:Math.min(window.innerWidth*.78,720)}:null;},
              field:id=>getFieldCenter(id)??getSlotCenter(event.playerId,0,'FIELD'),
              draw:side=>{const box=document.querySelector(side==='player'?'[data-player-hand]':'[data-opponent-hand]')?.getBoundingClientRect();return box&&box.width>0?{x:box.left+box.width/2,y:box.top+box.height*.4}:null;},
            });
            if(cue)vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});
            break;
          }
          case 'NECROPOLIS_ZONE_TRANSFER': {
            if(typeof document==='undefined'||document.hidden||event.count===0)break;
            const cue=planNecropolisTransfer(event,{
              hero:side=>getTargetCenter({kind:'HERO',playerId:side}),
              board:side=>{const at=getBoardSideCenter(side);return at?{...at,width:Math.min(window.innerWidth*.78,720)}:null;},
              field:id=>getFieldCenter(id)??getSlotCenter(event.playerId,0,'FIELD'),graveyard:getGraveyardCenter,deck:getDeckCenter,
              draw:side=>{const box=document.querySelector(side==='player'?'[data-player-hand]':'[data-opponent-hand]')?.getBoundingClientRect();return box&&box.width>0?{x:box.left+box.width/2,y:box.top+box.height*.4}:null;},
            });
            if(cue)vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});
            break;
          }
          case 'SKELETON_ARMY_RESOLVED': {
            if(typeof document==='undefined'||document.hidden)break;
            const cue=planSkeletonArmy(event,{
              hero:side=>getTargetCenter({kind:'HERO',playerId:side}),
              slot:(side,i)=>getSlotCenter(side,i,'CREATURE'),
              graveyard:getGraveyardCenter,
              board:side=>{const at=getBoardSideCenter(side);return at?{...at,width:Math.min(window.innerWidth*.8,760)}:null;},
            });
            if(cue)vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});
            if(event.summons.length&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
              sfx.play('tap');scheduleTimeout(()=>{sfx.play('block');vfxClock.addBoardTrauma(.18);},1700,sessionId);
            }
            break;
          }
          case 'MADNESS_INFUSION_RESOLVED': {
            if(typeof document==='undefined'||document.hidden)break;
            const cue=planMadness(event,{
              hero:side=>getTargetCenter({kind:'HERO',playerId:side}),
              slot:(side,i)=>getSlotCenter(side,i,'CREATURE'),
              board:side=>{const at=getBoardSideCenter(side);return at?{...at,width:Math.min(window.innerWidth*.8,760)}:null;},
            });
            if(cue)vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});
            if(event.outcome==='paid'&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
              sfx.play('tap');scheduleTimeout(()=>{sfx.play('block');vfxClock.addBoardTrauma(.13);},2600,sessionId);
            }
            break;
          }
          case 'FROSTWATER_SWORD_STRUCK': {
            if(typeof document==='undefined'||document.hidden)break;
            const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
            const cues=planFrostwaterStrike(event,{
              hero:side=>getTargetCenter({kind:'HERO',playerId:side}),target:getTargetCenter,
              board:side=>{const p=getBoardSideCenter(side);return p?{...p,width:Math.min(window.innerWidth*.8,760)}:null;},
            },events).filter(c=>!reduced||c.cinematic==='frostwaterStorm');
            if(cues.length)vfxBus.emit({type:'SPELL_SHOWCASE',cues});
            if(!reduced&&[0,4,8,13].includes(event.index)){sfx.play(event.status==='freeze'?'freeze':'tap');vfxClock.addBoardTrauma(event.index===13?.20:.10);}
            break;
          }
          case 'INFERNAL_PILLAR_ERUPTED': {
            const cue=planInfernalPillar(event,{
              slot:(side,index)=>getSlotCenter(side,index,'CREATURE'),
              board:side=>{const at=getBoardSideCenter(side);return at?{...at,width:Math.min(window.innerWidth*.80,720)}:null;},
            });
            if(cue)vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});
            // Existing DAMAGE_DEALT events own real damage numbers and hit effects.
            // Empty slots have a pillar but no fake damage popup.
            if(!document.hidden&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches&&[0,7].includes(event.index)){
              sfx.play('block');vfxClock.addBoardTrauma(.18);
            }
            break;
          }
          case 'FATE_SUN_RESOLVED': {
            const own=getBoardSideCenter(event.playerId),opponent=getBoardSideCenter(event.playerId==='player'?'ai':'player');
            const a=getSlotCenter(event.playerId,0,'CREATURE'),b=getSlotCenter(event.playerId,6,'CREATURE');
            const width=a&&b&&Math.abs(a.x-b.x)>24?Math.abs(a.x-b.x)*7/6:Math.min(window.innerWidth*.86,820);
            const center={x:window.innerWidth/2,y:window.innerHeight/2};
            vfxBus.emit({type:'SPELL_SHOWCASE',cues:[planFateSun(event,own??center,opponent??center,width)]});
            if(typeof document!=='undefined'&&!document.hidden&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
              sfx.play('tap');
              scheduleTimeout(()=>sfx.play('tap'),470,sessionId);
              scheduleTimeout(()=>sfx.play('tap'),820,sessionId);
              scheduleTimeout(()=>{sfx.play('block');vfxClock.addBoardTrauma(.28);},FATE_SUN_LAND_MS,sessionId);
            }
            break;
          }
          case 'SUN_DICE_ROLLED': {
            const own=getBoardSideCenter(event.playerId);
            const opponent=getBoardSideCenter(event.playerId==='player'?'ai':'player');
            const a=getSlotCenter(event.playerId,0,'CREATURE'),b=getSlotCenter(event.playerId,6,'CREATURE');
            const width=a&&b&&Math.abs(a.x-b.x)>24?Math.abs(a.x-b.x)*7/6:Math.min(window.innerWidth*.86,820);
            const center={x:window.innerWidth/2,y:window.innerHeight/2};
            const cue=planSunDiceRoll(event,own??center,opponent??center,width);
            vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});
            if(typeof document!=='undefined'&&!document.hidden&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
              sfx.play('tap');
              for(const delay of [320,660,990])scheduleTimeout(()=>sfx.play('tap'),delay,sessionId);
              scheduleTimeout(()=>{sfx.play('block');vfxClock.addBoardTrauma(.24);},SUN_DICE_LAND_MS,sessionId);
            }
            break;
          }
          case 'GRAY_V2_CONTRACT_RESOLVED':
          case 'GRAY_V2_OUTSIDE_RETURNED':
          case 'GRAY_V2_BRIDE_WORK_PROGRESS':
          case 'GRAY_V2_TIMELINE_TRIGGER': {
            const cues=planGrayV2ResolvedCinematic(event,{
              hero:side=>getTargetCenter({kind:'HERO',playerId:side}),
              target:getTargetCenter,slot:(side,index)=>getSlotCenter(side,index,'CREATURE'),
              board:side=>{const first=getSlotCenter(side,0,'CREATURE'),last=getSlotCenter(side,6,'CREATURE');
                if(first&&last&&Math.abs(first.x-last.x)>24)return {x:(first.x+last.x)/2,y:(first.y+last.y)/2,width:Math.abs(first.x-last.x)*7/6};
                const at=getBoardSideCenter(side);return at?{...at,width:Math.min(window.innerWidth*.67,580)}:null;},
              deck:getDeckCenter,field:getFieldCenter,graveyard:getGraveyardCenter,
              draw:side=>{const r=document.querySelector(side==='player'?'[data-player-hand]':'[data-opponent-hand]')?.getBoundingClientRect();return r&&r.width>0?{x:r.left+r.width/2,y:r.top+r.height*.4}:null;}
            },events);
            if(cues.length)vfxBus.emit({type:'SPELL_SHOWCASE',cues});
            break;
          }
          case 'SPELL_CAST': {
            const spellCard = findCardDef(event.cardId);
            if(event.cardId===ANCIENT_GROVE_ID&&groveMarks.size){sfx.play('play_spell',spellCard?.color,event.cardId,'cast');break;}
            if(event.cardId===RESTLESS_DEAD_ID&&restlessSources.has(event.instanceId)){sfx.play('play_spell',spellCard?.color,event.cardId,'cast');break;}
            if(event.cardId===BLOOD_ARMY_ID&&bloodArmySources.has(event.instanceId)){sfx.play('play_spell',spellCard?.color,event.cardId,'cast');break;}
            if(event.cardId===UNCLOTHED_KING_ID){sfx.play('play_spell',spellCard?.color,event.cardId,'cast');break;}
            if(event.cardId===SKELETON_SWORD_ID){sfx.play('play_spell',spellCard?.color,event.cardId,'cast');break;}
            if(event.cardId===SKELETON_ARMY_ID&&armySources.has(event.instanceId)){sfx.play('play_spell',spellCard?.color,event.cardId,'cast');break;}
            if(event.cardId===MADNESS_ID&&madnessSources.has(event.instanceId)){sfx.play('play_spell',spellCard?.color,event.cardId,'cast');break;}
            if(event.cardId===SUN_DICE_ID||event.cardId===FATE_SUN_ID||(event.cardId===INFERNAL_PILLARS_ID&&pillarSources.has(event.instanceId))||(event.cardId===FROSTWATER_ID&&frostwaterSources.has(event.instanceId))){sfx.play('play_spell',spellCard?.color,event.cardId,'cast');break;}

            if(event.cardId===COSMIC_RESET_ID||event.cardId==='dec12-gray-032'||event.cardId==='gray-v2-156')break;
            if(event.cardId===STARS_ID){sfx.play('play_spell',spellCard?.color,event.cardId,'cast');break;}
            if(event.cardId===TIME_FIELD_ID){sfx.play('play_spell',spellCard?.color,event.cardId,'cast');break;}
            const newLocalCodices = event.cardId===ARCANE_CODEX_ID && event.playerId==='player'
              ? getNewCodexHandIds(beforeState,finalState) : [];
            sfx.play('play_spell', spellCard?.color, event.cardId, 'cast');
            const spellCues = spellCard ? planSpellShowcase(spellCard, event, {
              hero: (side) => getTargetCenter({ kind: 'HERO', playerId: side }),
              target: getTargetCenter,
              slot:(side,index)=>getSlotCenter(side,index,'CREATURE'),
              field: getFieldCenter,
              graveyard: getGraveyardCenter,
              deck:getDeckCenter,
              resource:(side,color)=>{if(side==='player'){const box=document.querySelector('[data-resource-color='+color+']')?.getBoundingClientRect();if(box&&box.width>0&&box.height>0)return {x:box.left+box.width/2,y:box.top+box.height/2};}return getTargetCenter({kind:'HERO',playerId:side});},
              draw:(side,localId)=>{
                if(side==='player' && localId){const p=codexHandCardPoint(localId);if(p)return p;}
                const r=document.querySelector(side==='player'?'[data-player-hand]':'[data-opponent-hand]')?.getBoundingClientRect();
                return r&&r.width>0&&r.height>0?{x:r.left+r.width/2,y:r.top+r.height*.4}:null;
              },
              farewellResult:event.cardId===TOFU_FAREWELL_ID?farewellResult(prevVisualState,finalState,event.playerId,event.instanceId,events)??undefined:undefined,
              edictResult:event.cardId===EDEN_EDICT_ID?edictResult(beforeState,finalState,event.playerId,event.instanceId,events)??undefined:undefined,
              edictHand:marks=>marks.flatMap(mark=>{const at=codexHandCardPoint(mark.instanceId);return at?[{at,color:mark.color,amount:mark.amount}]:[];}),
              judgmentLedger:event.cardId===CATHEDRAL_JUDGMENT_ID?judgmentLedger(beforeState,event.playerId):undefined,
              noRetreatResult:event.cardId===NO_RETREAT_ID?noRetreatResult(prevVisualState,event.playerId,event.instanceId,events)??undefined:undefined,
              wildWrathResult:event.cardId===WILD_WRATH_ID?wildWrathResult(prevVisualState,event.playerId,event.instanceId,events)??undefined:undefined,
              wrathResult:event.cardId===FOREST_WRATH_ID?forestWrathResult(beforeState,event.playerId,event.instanceId,events)??undefined:undefined,
              havenResult:event.cardId===HEDGEHOG_HAVEN_ID?havenResult(beforeState,finalState,event.playerId,event.instanceId,events)??undefined:undefined,
              naturalSelection:event.cardId===NATURAL_SELECTION_ID?selectionResults(beforeState,finalState,event.playerId,event.instanceId,events):undefined,
              codexHand: newLocalCodices.length ? () => newLocalCodices.flatMap(({instanceId,tier})=>{
                const at=codexHandCardPoint(instanceId);
                return at ? [{at,tier}] : [];
              }) : undefined,
              owner: (ref) => ref.kind === 'HERO' ? ref.playerId
                : ref.kind === 'MINION' ? findMinionOnAnyBoard(prevVisualState, ref.instanceId)?.ownerId : undefined,
              flanks: (side) => {
                const first = getSlotCenter(side, 0, 'CREATURE');
                const last = getSlotCenter(side, 6, 'CREATURE');
                const width = first && last ? Math.min(128, Math.max(60, Math.abs(first.x - last.x) / 6)) : 85;
                return [first, last].flatMap(at => at ? [{ ...at, width }] : []);
              },
              board: (side) => {
                const first = getSlotCenter(side, 0, 'CREATURE');
                const last = getSlotCenter(side, 6, 'CREATURE');
                if (first && last && Math.abs(first.x - last.x) > 24) {
                  const dx = Math.abs(first.x - last.x);
                  return { x: (first.x + last.x) / 2, y: (first.y + last.y) / 2, width: dx * 7 / 6 };
                }
                const row = getBoardSideCenter(side);
                return row ? { ...row, width: Math.min(window.innerWidth * .67, 580) } : null;
              },
            }, events) : [];
            if (spellCues.length) {
              vfxBus.emit({ type: 'SPELL_SHOWCASE', cues: spellCues });
              break;
            }
            const spellElement: VfxElement = resolveCardVfxElement(event.cardId);
            const casterCenter = getTargetCenter({ kind: 'HERO', playerId: event.playerId });

            if (event.targets?.length || event.target) {
              for (const target of event.targets ?? (event.target ? [event.target] : [])) {
                const targetCenter = getTargetCenter(target);
                if (casterCenter && targetCenter) {
                  if (event.cardId === 'lightning_bolt') {
                    vfxBus.emit({
                      type: 'LIGHTNING_BOLT',
                      from: casterCenter,
                      to: targetCenter,
                      branches: 3,
                    });
                  } else if (
                    event.cardId === 'valiant_stance' ||
                    event.cardId === 'giant_growth'
                  ) {
                    vfxBus.emit({
                      type: 'BUFF_RING',
                      at: targetCenter,
                      element: spellElement,
                    });
                  } else if (!polishedStatusTargetKeys.has(targetKeyOf(target))) {
                    vfxBus.emit({
                      type: 'PROJECTILE',
                      from: casterCenter,
                      to: targetCenter,
                      element: spellElement,
                      durationMs: 210,
                    });
                  }
                }
              }
            } else if (AOE_SPELL_IDS.has(event.cardId)) {
              const isFriendlyBuffAoe = event.cardId === 'wild_heart_infusion';
              const targetSide = isFriendlyBuffAoe
                ? event.playerId
                : getOpponentId(event.playerId);
              const hasAtmosphere = event.cardId === 'flame_sweep';
              const origin =
                casterCenter ??
                getBoardSideCenter(event.playerId) ?? {
                  x: typeof window !== 'undefined' ? window.innerWidth * 0.5 : 640,
                  y: event.playerId === 'player' ? 560 : 140,
                };
              if (!(hasInfernoBurnInBatch && spellElement === 'fire')) {
                vfxBus.emit({
                  type: 'AOE_WAVE',
                  origin,
                  side: targetSide,
                  element: spellElement,
                  hasAtmosphere,
                });
              }
              // R4: Only emit per-minion BUFF_RING here for friendly AoE buffs; hostile AoEs emit IMPACT_BURST on DAMAGE_DEALT (eliminates double AoE impact bursts)
              if (isFriendlyBuffAoe) {
                for (const boardMinion of prevVisualState.players[targetSide].board) {
                  if (!boardMinion) continue;
                  const mCenter = getTargetCenter({
                    kind: 'MINION',
                    instanceId: boardMinion.instanceId,
                  });
                  if (mCenter) {
                    vfxBus.emit({
                      type: 'BUFF_RING',
                      at: mCenter,
                      element: spellElement,
                    });
                  }
                }
              }
              // R4: Skip redundant DOM aoePulseSide gradient when AtmosphereFx already paints the full-lane sweep
              if (!hasAtmosphere) {
                const pulseSeq = ++aoePulseSeq;
                set({ aoePulseSide: targetSide });
                scheduleTimeout(
                  () => {
                    if (aoePulseSeq === pulseSeq) {
                      set({ aoePulseSide: null });
                    }
                  },
                  420,
                  sessionId
                );
              }
            } else {
              // A6: Non-showcase, non-targeted spell origin glint (250ms)
              const handEl =
                typeof document !== 'undefined'
                  ? document.querySelector(event.playerId === 'player' ? '[data-player-hand]' : '[data-opponent-hand]')
                  : null;
              const handRect = handEl?.getBoundingClientRect();
              const origin =
                handRect && handRect.width > 0 && handRect.height > 0
                  ? { x: handRect.left + handRect.width * 0.5, y: handRect.top + handRect.height * 0.35 }
                  : casterCenter ?? getBoardSideCenter(event.playerId);
              if (origin) {
                vfxBus.emit({ type: 'SPELL_ORIGIN', at: origin, element: spellElement });
              }
            }
            break;
          }
          case 'BATTLECRY_TRIGGERED': {
            const sourceCenter = getTargetCenter({
              kind: 'MINION',
              instanceId: event.sourceInstanceId,
            });
            const bcElement = resolveCardVfxElement(event.cardId);
            if (event.cardId === 'ccr-black-014' && sourceCenter) {
              const hero = getTargetCenter({kind:'HERO',playerId:event.playerId});
              if (hero) vfxBus.emit({type:'PROJECTILE',from:sourceCenter,to:hero,element:'shadow',durationMs:260});
            }
            if (event.cardId === 'core-refresh-blk-020' && sourceCenter) {
              const grave = getGraveyardCenter(event.playerId);
              if (grave) vfxBus.emit({type:'PROJECTILE',from:grave,to:sourceCenter,element:'shadow',durationMs:360});
              vfxBus.emit({type:'BUFF_RING',at:sourceCenter,element:'shadow'});
            }
            if (event.target) {
              const targetCenter = getTargetCenter(event.target);
              if (sourceCenter && targetCenter) {
                if (event.cardId === 'war_hornblower') {
                  vfxBus.emit({ type: 'BUFF_RING', at: targetCenter, element: 'gold' });
                } else if (!polishedStatusTargetKeys.has(targetKeyOf(event.target))) {
                  vfxBus.emit({
                    type: 'PROJECTILE',
                    from: sourceCenter,
                    to: targetCenter,
                    element: bcElement,
                    durationMs: 190,
                  });
                }
              }
            }
            if (event.cardId === 'inferno_hellkite' && !hasInfernoBurnInBatch) {
              const origin =
                sourceCenter ??
                getBoardSideCenter(event.playerId) ?? {
                  x: typeof window !== 'undefined' ? window.innerWidth * 0.5 : 640,
                  y: event.playerId === 'player' ? 460 : 280,
                };
              // R4: AtmosphereFx handles 'inferno' lane sweep; pass hasAtmosphere=true and skip redundant DOM pulse
              vfxBus.emit({
                type: 'AOE_WAVE',
                origin,
                side: 'ALL_ENEMIES',
                element: 'fire',
                hasAtmosphere: true,
              });
            } else if (event.cardId === 'leviathan_tempest') {
              const targetSide = getOpponentId(event.playerId);
              const origin =
                sourceCenter ??
                getBoardSideCenter(event.playerId) ?? {
                  x: typeof window !== 'undefined' ? window.innerWidth * 0.5 : 640,
                  y: event.playerId === 'player' ? 460 : 280,
                };
              // R4: AtmosphereFx handles 'frost' lane sweep; pass hasAtmosphere=true and skip redundant DOM pulse
              vfxBus.emit({
                type: 'AOE_WAVE',
                origin,
                side: targetSide,
                element: 'frost',
                hasAtmosphere: true,
              });
            }
            break;
          }
          case 'BLOCKERS_CONFIRMED': {
            const hasAny = Object.values(event.blockers).some((list) => list.length > 0);
            if (hasAny) {
              sfx.play('block');
            }
            break;
          }
          case 'CREATURE_TAPPED': {
            sfx.play('tap');
            break;
          }
          case 'CREATURE_BOUNCED': {
            sfx.play('draw');
            if (preTargetCenter) {
              vfxBus.emit({ type: 'BUFF_RING', at: preTargetCenter, element: 'frost' });
            }
            break;
          }
          case 'COMBAT_STRIKE':
          case 'ATTACK_DECLARED': {
            const attacker = findMinionOnAnyBoard(prevVisualState, event.attackerInstanceId);
            const card = attacker ? findCardDef(attacker.cardId) : undefined;
            sfx.play('attack', card?.color);
            const from = getTargetCenter({ kind: 'MINION', instanceId: event.attackerInstanceId });
            const to = getTargetCenter(event.target);
            if (to) {
              const owner = attacker?.ownerId ?? ('playerId' in event ? event.playerId : undefined);
              vfxBus.emit({
                type: 'COLOR_STRIKE',
                color: card?.color ?? 'COLORLESS',
                damage: event.type === 'COMBAT_STRIKE' ? event.amount : (attacker?.attack ?? 1),
                from: from ?? { x: to.x, y: to.y + (owner === 'player' ? 45 : -45) },
                to,
              });
            }
            // Only the declared blocker gets the shield flash; the retaliation is a normal hit.
            if (
              event.type === 'COMBAT_STRIKE' &&
              event.target.kind === 'MINION' &&
              prevVisualState.combat?.blockers[event.attackerInstanceId]?.includes(event.target.instanceId)
            ) {
              pushFloatingIndicator({
                id: `guard_${event.id}`, target: event.target, amount: 0, kind: 'guard',
              }, sessionId);
            }
            set({ attackingMinionId: event.attackerInstanceId, attackTargetRef: event.target });
            break;
          }
          case 'DAMAGE_DEALT': {
            const fullyAbsorbed = event.amount === 0 && (event.armorAbsorbed ?? 0) > 0;
            const prefs = get().settings;
            const reducedMotion = typeof window !== 'undefined' &&
              window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
            if (fullyAbsorbed) {
              sfx.play('block');
              pushFloatingIndicator({
                id: `guard_armor_${event.id}`, target: event.target,
                amount: event.armorAbsorbed ?? 0, kind: 'guard',
              }, sessionId);
              break;
            }
            if (event.amount <= 0) break;
            sfx.play('damage');
            const dmgAt = getTargetCenter(event.target);
            const dmgElement = resolveCardVfxElement(event.sourceCardId);
            const intensity: 'light' | 'medium' | 'heavy' =
              event.amount >= 6 && prefs.fxQuality === 'high' && !reducedMotion
                ? 'heavy' : event.amount >= 3 && !reducedMotion ? 'medium' : 'light';
            if (dmgAt) {
              vfxBus.emit({ type: 'IMPACT_BURST', at: dmgAt, element: dmgElement, intensity });
              const resolvedImpact = event.sourceCardId===SKELETON_SWORD_ID&&events.some(e=>e.type==='SKELETON_SWORD_RESOLVED'&&e.instanceId===event.sourceInstanceId)?undefined:event.sourceCardId===INFERNAL_PILLARS_ID&&event.sourceInstanceId&&pillarSources.has(event.sourceInstanceId)?undefined:planResolvedSpellImpact(event, dmgAt);
              if (resolvedImpact && !(resolvedImpact.redLite && (redChoice?.priorChoice.sourceInstanceId===event.sourceInstanceId || events.some(e=>e.type==='SPELL_CAST'&&e.cardId===event.sourceCardId&&e.instanceId===event.sourceInstanceId)))) vfxBus.emit({ type: 'SPELL_SHOWCASE', cues: [resolvedImpact] });
            }
            if (event.target.kind === 'MINION') {
              reactToCardHit(event.target, prefs.fxQuality === 'low' ? 2 : event.amount);
            }
            if (event.target.kind === 'HERO') {
              // A3 + A2: Tactile hero recoil + crimson rim + trauma shake scaled by damage
              reactToHeroHit(event.target, event.amount);
              vfxClock.addBoardTrauma(
                event.amount >= 5 ? 0.44 : event.amount >= 3 ? 0.24 : 0.14,
              );
            }
            // A1 + A2: Visual-only micro hit-stop (70ms) and trauma shake on heavy hits (damage >= 5)
            if (event.amount >= 5) {
              vfxClock.triggerHitStop(70, 0.05);
              if (event.target.kind !== 'HERO') {
                vfxClock.addBoardTrauma(0.32);
              }
            }
            pushFloatingIndicator({
              id: `dmg_${event.id}`, target: event.target, amount: event.amount, kind: 'damage',
            }, sessionId);
            if (
              get().gameMode === 'BOT' &&
              event.target.kind === 'HERO' &&
              event.target.playerId === 'ai' &&
              event.amount >= 6
            ) {
              triggerEmote('ai', 'Nice!', sessionId, false);
            }
            break;
          }
          case 'HEALING_DONE': {
            sfx.play('heal');
            const healAt = getTargetCenter(event.target);
            const charge=gardenBankDelta(prevVisualState,event);
            const gardenCue=charge&&planGardenBank(charge,healAt,getFieldCenter(charge.fieldId)??getSlotCenter(charge.side,0,'FIELD'));
            if(gardenCue)vfxBus.emit({type:'SPELL_SHOWCASE',cues:[gardenCue]});
            if (healAt) {
              if(event.sourceCardId===FOREST_RECLAIM_ID) vfxBus.emit({type:'BUFF_RING',at:healAt,element:'nature'});
              vfxBus.emit({
                type: 'HEAL_MOTES',
                at: healAt,
                count: Math.min(18, Math.max(8, event.amount * 3)),
                amount: event.amount,
              });
            }
            pushFloatingIndicator(
              {
                id: `heal_${event.id}`,
                target: event.target,
                amount: event.amount,
                kind: 'heal',
              },
              sessionId
            );
            break;
          }
          case 'ARMOR_GAINED': {
            if (!ledgerArmor.has(event.id) || !ledgerArmor.get(event.id)) sfx.play('armor');
            const armorAt = ledgerArmor.has(event.id) ? null : getTargetCenter(event.target);
            if (armorAt) {
              vfxBus.emit({
                type: 'ARMOR_SHIELD',
                at: armorAt,
                amount: event.amount,
              });
            }
            pushFloatingIndicator(
              {
                id: `armor_${event.id}`,
                target: event.target,
                amount: event.amount,
                kind: 'armor',
              },
              sessionId
            );
            break;
          }
          case 'STATUS_APPLIED': {
            if(frostwaterStatusIds.has(event.id)&&allowLegendary(FROSTWATER_ID))break; // The sword owns its exact impact only when enabled.
            if (event.status === 'freeze' && batchFreezeEventIds.has(event.id)) {
              if (!blizzardEmitted) {
                blizzardEmitted = true;
                sfx.play('freeze');
                vfxBus.emit({
                  type: 'BLIZZARD_FREEZE',
                  side: blizzardSide,
                  targetIds: batchFreezeTargetIds,
                });
                vfxClock.addBoardTrauma(0.28);
              }
              break;
            }
            if (event.status === 'wet' && batchWetEventIds.has(event.id)) {
              if (!delugeEmitted) {
                delugeEmitted = true;
                sfx.play('freeze');
                vfxBus.emit({
                  type: 'DELUGE_WET',
                  side: delugeSide,
                  targetIds: batchWetTargetIds,
                });
                vfxClock.addBoardTrauma(0.26);
              }
              break;
            }
            if (event.status === 'burn' && batchBurnEventIds.has(event.id)) {
              if (!infernoEmitted) {
                infernoEmitted = true;
                sfx.play('burn');
                vfxBus.emit({
                  type: 'INFERNO_BURN',
                  side: infernoSide,
                  targetIds: batchBurnTargetIds,
                });
                vfxClock.addBoardTrauma(0.30);
              }
              break;
            }
            sfx.play(
              event.status === 'poison'
                ? 'poison'
                : event.status === 'burn'
                ? 'burn'
                : event.status === 'freeze'
                ? 'freeze'
                : 'bleed'
            );
            const statusAt = getTargetCenter(event.target);
            if (statusAt) {
              const statusSourceAt =
                (event.sourceInstanceId
                  ? getTargetCenter({ kind: 'MINION', instanceId: event.sourceInstanceId })
                  : null) ??
                getTargetCenter({ kind: 'HERO', playerId: event.sourcePlayerId }) ??
                undefined;
              vfxBus.emit({
                type: 'STATUS_PROC',
                at: statusAt,
                status: event.status,
                sourceAt: statusSourceAt,
                targetId: event.target.kind === 'MINION' ? event.target.instanceId : undefined,
              });
            }
            break;
          }
          case 'STATUS_TRIGGERED': {
            sfx.play(
              event.status === 'poison'
                ? 'poison'
                : event.status === 'burn'
                ? 'burn'
                : event.status === 'freeze'
                ? 'freeze'
                : 'bleed'
            );
            const procAt = getTargetCenter(event.target);
            if (procAt) {
              vfxBus.emit({
                type: 'STATUS_PROC',
                at: procAt,
                status: event.status,
                targetId: event.target.kind === 'MINION' ? event.target.instanceId : undefined,
                isTick: true,
              });
            }
            if (event.amount > 0) {
              pushFloatingIndicator(
                {
                  id: `status_${event.id}`,
                  target: event.target,
                  amount: event.amount,
                  kind: 'damage',
                },
                sessionId
              );
            }
            break;
          }
          case 'STATUS_EVOLVED': {
            sfx.play(event.toStatus === 'combustion' ? 'burn' : 'bleed');
            const evoAt = getTargetCenter(event.target);
            if(evoAt&&havenHits.has(event.id))vfxBus.emit({type:'SPELL_SHOWCASE',cues:[{cardId:HEDGEHOG_HAVEN_ID,cinematic:'havenLaceration',kind:'ritual',motif:'vine',at:evoAt,delay:0,seed:150,scale:1,glow:'#c14d52',accent:'#f3b391',core:'#ffe4af'}]});
            if (evoAt) {
              if (event.toStatus === 'combustion') {
                vfxBus.emit({
                  type: 'BURN_COMBUSTION',
                  at: evoAt,
                  targetId: event.target.kind === 'MINION' ? event.target.instanceId : undefined,
                });
                vfxClock.addBoardTrauma(0.32);
              } else {
                vfxBus.emit({
                  type: 'IMPACT_BURST',
                  at: evoAt,
                  element: 'shadow',
                  intensity: 'heavy',
                });
              }
            }
            // DAMAGE_DEALT drives the single damage number (after armor and modifiers).
            break;
          }
          case 'POISON_LETHAL': {
            sfx.play('poison');
            sfx.play('death');
            const lethalAt = getTargetCenter({ kind: 'MINION', instanceId: event.instanceId });
            if (lethalAt) {
              vfxBus.emit({ type: 'DEATH_SHATTER', at: lethalAt, element: 'nature' });
            }
            break;
          }
          case 'COMBAT_WEAR_APPLIED': {
            const wearAt = getTargetCenter({ kind: 'MINION', instanceId: event.instanceId });
            if (wearAt) {
              vfxBus.emit({
                type: 'IMPACT_BURST',
                at: wearAt,
                element: 'iron',
                intensity: 'light',
              });
            }
            break;
          }
          case 'MINION_BUFFED': {
            sfx.play(event.solarWall?'block':'buff');
            const targetId = event.targetInstanceId;
            const buffAt = getTargetCenter({ kind: 'MINION', instanceId: targetId });
            const buffAmount = Math.max(0, event.attackDelta ?? 0) + Math.max(0, event.healthDelta ?? 0);
            if (buffAt&&event.solarWall) {
              const own=getSlotCenter('player',3,'CREATURE')??getBoardSideCenter('player'),foe=getSlotCenter('ai',3,'CREATURE')??getBoardSideCenter('ai');
              const center=own&&foe?{x:buffAt.x,y:(own.y+foe.y)/2}:undefined;
              vfxBus.emit({type:'SPELL_SHOWCASE',cues:[planSolarWallPenalty(buffAt,{attackDelta:event.attackDelta,healthDelta:event.healthDelta,canceled:event.solarWall.canceled},center)]});
            } else if (buffAt) {
              vfxBus.emit({ type: 'BUFF_RING', at: buffAt, element: 'gold', amount: buffAmount });
            }
            // The wall is a debuff, not the ordinary green buff flash.
            if(event.solarWall)break;
            const buffSeq = (buffedMinionSeq.get(targetId) ?? 0) + 1;
            buffedMinionSeq.set(targetId, buffSeq);
            set((state) => ({
              buffedMinionIds: state.buffedMinionIds.includes(targetId)
                ? state.buffedMinionIds
                : [...state.buffedMinionIds, targetId],
            }));
            scheduleTimeout(
              () => {
                if (buffedMinionSeq.get(targetId) !== buffSeq) return;
                buffedMinionSeq.delete(targetId);
                set((state) => ({
                  buffedMinionIds: state.buffedMinionIds.filter((id) => id !== targetId),
                }));
              },
              520,
              sessionId
            );
            break;
          }
          case 'MINION_DIED': {
            sfx.play('death');
            if (preTargetCenter) {
              vfxBus.emit({
                type: 'DEATH_SHATTER',
                at: preTargetCenter,
                element: resolveCardVfxElement(event.cardId),
              });
            }
            // A1 + A2: Subtle impact weight on creature destruction
            vfxClock.triggerHitStop(55, 0.08);
            vfxClock.addBoardTrauma(0.2);
            break;
          }
          case 'GAME_OVER': {
            sfx.play(event.winner === 'PLAYER_WIN' ? 'victory' : 'defeat');
            const prefs = get().settings;
            const reduced =
              typeof window !== 'undefined' &&
              Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
            const runClimax =
              !get().pveActiveNpcId &&
              prefs.vfxPreset !== 'minimal' &&
              !reduced &&
              typeof document !== 'undefined';
            if (runClimax) {
              const loserSide: PlayerId = event.winner === 'PLAYER_WIN' ? 'ai' : 'player';
              const heroAt =
                getTargetCenter({ kind: 'HERO', playerId: loserSide }) ??
                getBoardSideCenter(loserSide);
              if (heroAt) {
                vfxClock.triggerSlowMo(600, 0.4);
                vfxClock.addBoardTrauma(0.5);
                vfxBus.emit({ type: 'LETHAL_CLIMAX', at: heroAt, winner: event.winner });
                set({ lethalClimaxPending: true });
                scheduleTimeout(
                  () => {
                    set({ lethalClimaxPending: false });
                  },
                  950,
                  sessionId,
                );
              }
            }
            if (get().gameMode === 'BOT' && !get().pveActiveNpcId) {
              triggerEmote('ai', 'Good Game!', sessionId, false);
            } else if (get().gameMode === 'ONLINE' && authHooks?.onOnlineMatchEnded) {
              window.setTimeout(() => {
                authHooks?.onOnlineMatchEnded?.();
              }, 800);
            }
            break;
          }
          default:
            break;
        }

        const skipDelay=frostwaterStatusIds.has(event.id)||event.type==='GAME_OVER'&&get().pveActiveNpcId ||
          isTimeFieldPhase(event)&&event!==fieldPhases[fieldPhases.length-1] || ledgerArmor.get(event.id)===true;
        const duration = barrowDuration || (skipDelay ? 0 : starFlight ? 45 : legendaryAnimationDelay(get().settings.disableLegendaryAnimations,event,getEventDurationMs(event)));
        if (duration > 0) {
          const alive = await sleepForSession(duration, sessionId);
          if (!alive) return;
        }
      }
      // Form changes are authoritative in the before/after state even when the engine
      // has no separate transform event. Only real same-instance registered pairs qualify.
      if (finalState.phase==='PLAYING') {
        const onBoard=(s:GameState)=>Object.values(s.players).flatMap(p=>p.board.filter((m):m is MinionInstance=>!!m));
        for(const form of collectCreatureFormCinematics(onBoard(beforeState),onBoard(finalState))) {
          if(playedCreatureCutscenes.has(form.cardId) || !shouldPlayCardCutscene(form.cardId, {
            vfxPreset:get().settings.vfxPreset,
            disableLegendaryAnimations:get().settings.disableLegendaryAnimations,
            reducedMotion:typeof window!=='undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches),
            documentHidden:typeof document!=='undefined' && document.hidden,
            instantMode:instantAnimationsMode,
          })) continue;
          const result=await playCardCutscene({cardId:form.cardId,playerId:form.ownerId,instanceId:form.instanceId});
          if(sessionId!==activeSessionId)return;
          if(result.status!=='fallback')playedCreatureCutscenes.add(form.cardId);
        }
      }
    } finally {
      if (sessionId === activeSessionId) {
        set((state) => ({
          displayState: finalState,
          isAnimating: false,
          activeEvent: null,
          attackingMinionId: null,
          attackTargetRef: null,
          hoveredCard: pruneHoveredCard(state.hoveredCard, finalState),
          inspectedCard: pruneInspectedCard(state.inspectedCard, finalState),
        }));
      }
    }
  };

  const maybeAutoPickPlayerManaSync = (sessionId: number): void => {
    if (sessionId !== activeSessionId) return;
    const { settings, gameState } = get();
    if (!settings.autoPickPrimaryMana || !gameState) return;
    if (
      gameState.phase === 'PLAYING' &&
      gameState.activePlayer === 'player' &&
      gameState.turnStep === 'MANA_PICK' &&
      !gameState.players.player.manaPickedThisTurn
    ) {
      const color = chooseAutoPrimaryManaColor(gameState, 'player');
      const result = dispatchAction(gameState, {
        type: 'PICK_TURN_MANA',
        playerId: 'player',
        color,
      });
      commitInstantResult(gameState, result.state, result.events);
    }
  };

  const maybeScheduleAutoPickPlayerMana = (sessionId: number): void => {
    if (sessionId !== activeSessionId) return;
    const { settings, gameState } = get();
    if (!settings.autoPickPrimaryMana || !gameState) return;
    if (
      gameState.phase === 'PLAYING' &&
      gameState.activePlayer === 'player' &&
      gameState.turnStep === 'MANA_PICK' &&
      !gameState.players.player.manaPickedThisTurn
    ) {
      if (instantAnimationsMode) {
        maybeAutoPickPlayerManaSync(sessionId);
        return;
      }
      scheduleTimeout(
        () => {
          const latest = get().gameState;
          if (
            !latest ||
            !get().settings.autoPickPrimaryMana ||
            get().isAnimating ||
            latest.phase !== 'PLAYING' ||
            latest.activePlayer !== 'player' ||
            latest.turnStep !== 'MANA_PICK' ||
            latest.players.player.manaPickedThisTurn
          ) {
            return;
          }
          get().pickTurnMana(chooseAutoPrimaryManaColor(latest, 'player'));
        },
        180,
        sessionId
      );
    }
  };

  const runAiTurnSync = (sessionId: number): void => {
    if(get().gameMode==='ONLINE')return;
    let current = get().gameState;
    let safety = 0;

    while (
      sessionId === activeSessionId &&
      current &&
      isAiPriority(current) &&
      safety < 60
    ) {
      safety += 1;
      const nextAction = computeAutoSeatAction(current,grayV2ActingSeat(current),current.aiDifficulty,matchReplayProfile(current));
      const actionToRun: GameAction = nextAction ?? buildSafeAiFallback(current);

      let result: ReturnType<typeof dispatchAction>;
      try {
        result = dispatchAction(current, actionToRun);
      } catch (err) {
        console.error('[AI] Sync action failed, falling back:', err);
        try {
          result = dispatchAction(current, buildSafeAiFallback(current));
        } catch (fallbackErr) {
          console.error('[AI] Sync fallback action failed:', fallbackErr);
          break;
        }
      }

      const addedLogs = buildLogEntries(result.events, current, result.state);
      settleLocalPve(result.state, result.events);
      current = result.state;
      set((state) => ({
        gameState: current,
        displayState: current,
        isAnimating: false,
        hoveredCard: pruneHoveredCard(state.hoveredCard, current),
        actionLog: appendLogEntries(state.actionLog, addedLogs),
        recapLog: appendRecap(state.recapLog, addedLogs),
      }));
    }

    if (sessionId === activeSessionId && current && isAiPriority(current)) {
      try {
        const fallbackResult = dispatchAction(current, buildSafeAiFallback(current));
        const addedLogs = buildLogEntries(
          fallbackResult.events,
          current,
          fallbackResult.state
        );
        settleLocalPve(fallbackResult.state, fallbackResult.events);
        current = fallbackResult.state;
        set((state) => ({
          gameState: current,
          displayState: current,
          isAnimating: false,
          hoveredCard: pruneHoveredCard(state.hoveredCard, current),
          actionLog: appendLogEntries(state.actionLog, addedLogs),
          recapLog: appendRecap(state.recapLog, addedLogs),
        }));
      } catch (fallbackErr) {
        console.error('[AI] Post-loop sync fallback failed:', fallbackErr);
      }
    }

    if (sessionId === activeSessionId && current && isPlayerPriority(current)) {
      set({ turnSecondsLeft: DEFAULT_TURN_SECONDS });
      maybeAutoPickPlayerManaSync(sessionId);
    }
  };

  const runAiTurn = async (sessionId: number): Promise<void> => {
    if (sessionId !== activeSessionId || get().gameMode==='ONLINE') return;

    if (instantAnimationsMode) {
      runAiTurnSync(sessionId);
      return;
    }

    if (activeAiSessionId === sessionId) return;
    activeAiSessionId = sessionId;

    try {
      let safety = 0;
      while (sessionId === activeSessionId && safety < 60) {
        const current = get().gameState;
        if (!current || !isAiPriority(current)) {
          break;
        }

        const alive = await sleepForSession(AI_ACTION_DELAY_MS, sessionId);
        if (!alive) return;

        while (sessionId === activeSessionId && get().isAnimating) {
          const stillAlive = await sleepForSession(50, sessionId);
          if (!stillAlive) return;
        }

        safety += 1;
        const latest = get().gameState;
        if (!latest || !isAiPriority(latest)) {
          break;
        }

        const latestOrigin = gameplayOriginOf(latest);
        const actingSeat = grayV2ActingSeat(latest);
        let thinkingTimer: ReturnType<typeof setTimeout> | null = null;
        let nextAction: GameAction | null = null;
        try {
          if (actingSeat === 'ai' && (latest.aiDifficulty === 'master' || latest.aiDifficulty === 'nightmare')) {
            thinkingTimer = setTimeout(() => {
              if (sessionId === activeSessionId) set({ aiThinking: true });
            }, 400);
          }
          nextAction =
            actingSeat === 'ai'
              ? await computeAiActionAsync(latest, latest.aiDifficulty, matchReplayProfile(latest))
              : computeAutoSeatAction(latest, actingSeat, latest.aiDifficulty, matchReplayProfile(latest));
        } finally {
          if (thinkingTimer !== null) clearTimeout(thinkingTimer);
          if (get().aiThinking) set({ aiThinking: false });
        }
        if (sessionId !== activeSessionId) return;
        const currentAfterThink = get().gameState;
        if (!currentAfterThink || currentAfterThink.phase !== 'PLAYING' || !isAiPriority(currentAfterThink)) {
          break;
        }
        // Pure clock ticks (tickClock every 250ms) advance only the clock/burn timers and share
        // the same gameplay origin, so we MUST continue dispatching against currentAfterThink.
        // If a real gameplay event (e.g. burn death or timeout) occurred during thinking,
        // re-evaluate against the fresh state instead of applying a stale action or stalling.
        if (gameplayOriginOf(currentAfterThink) !== latestOrigin || get().isAnimating) {
          continue;
        }
        const actionToRun: GameAction = nextAction ?? buildSafeAiFallback(currentAfterThink);

        let result: ReturnType<typeof dispatchAction>;
        try {
          result = dispatchAction(currentAfterThink, actionToRun);
          if (result.state === currentAfterThink && result.events.length === 0) {
            result = dispatchAction(currentAfterThink, buildSafeAiFallback(currentAfterThink));
          }
        } catch (err) {
          console.error('[AI] Action failed, falling back:', err);
          try {
            result = dispatchAction(currentAfterThink, buildSafeAiFallback(currentAfterThink));
          } catch (fallbackErr) {
            console.error('[AI] Fallback action failed:', fallbackErr);
            break;
          }
        }

        await runEventQueue(currentAfterThink, result.state, result.events, sessionId);

        if (sessionId !== activeSessionId) return;

        if (isPlayerPriority(result.state)) {
          set({ turnSecondsLeft: DEFAULT_TURN_SECONDS });
          maybeScheduleAutoPickPlayerMana(sessionId);
          break;
        }

        if (result.state.phase === 'GAME_OVER' || !isAiPriority(result.state)) {
          break;
        }
      }

      const current = get().gameState;
      if (sessionId === activeSessionId && current && isAiPriority(current)) {
        try {
          const fallbackResult = dispatchAction(current, buildSafeAiFallback(current));
          await runEventQueue(
            current,
            fallbackResult.state,
            fallbackResult.events,
            sessionId
          );
          if (sessionId !== activeSessionId) return;
          if (isPlayerPriority(fallbackResult.state)) {
            set({ turnSecondsLeft: DEFAULT_TURN_SECONDS });
            maybeScheduleAutoPickPlayerMana(sessionId);
          }
        } catch (fallbackErr) {
          console.error('[AI] Post-loop fallback failed:', fallbackErr);
        }
      }
    } finally {
      if (activeAiSessionId === sessionId) {
        activeAiSessionId = null;
      }
    }
  };

  const commitPlayerTransition = (
    beforeState: GameState,
    finalState: GameState,
    events: GameEvent[]
  ): void => {
    const sessionId = activeSessionId;
    const stepChanged = beforeState.turnStep !== finalState.turnStep;
    const shouldResetTimer =
      isPlayerPriority(finalState) &&
      (beforeState.pendingBoardKeepChoice?.playerId !== finalState.pendingBoardKeepChoice?.playerId ||
      (stepChanged &&
      (finalState.turnStep === 'MANA_PICK' ||
        finalState.turnStep === 'DECLARE_BLOCKERS' ||
        finalState.turnStep === 'COMBAT_TRICKS' ||
        get().turnSecondsLeft <= 0)));
    set({
      interaction: { mode: 'IDLE' },
      xPicker: null,
      timeCastPicker:null,
      emberChoice: null,
      castModePicker: null,
      multiTargetPicker: null,
      hoveredCard: null,
      ...(shouldResetTimer ? { turnSecondsLeft: DEFAULT_TURN_SECONDS } : {}),
    });

    if (events.length === 0 && !isAiPriority(finalState)) {
      set({
        gameState: finalState,
        displayState: finalState,
        isAnimating: false,
      });
      return;
    }

    if (instantAnimationsMode) {
      commitInstantResult(beforeState, finalState, events);
      if (isAiPriority(finalState)) {
        runAiTurnSync(sessionId);
      } else {
        maybeAutoPickPlayerManaSync(sessionId);
      }
      return;
    }

    void runEventQueue(beforeState, finalState, events, sessionId).then(() => {
      if (sessionId !== activeSessionId) return;
      if (isAiPriority(finalState)) {
        void runAiTurn(sessionId);
      } else {
        maybeScheduleAutoPickPlayerMana(sessionId);
      }
    });
  };

  const executePlayerAction = (action: GameAction): void => {
    const current = get().gameState;
    if (!current || get().isAnimating || (isGrayV2AutoTurn(current,'player')&&action.type!=='CONCEDE')) return;
    if (current.pendingBoardKeepChoice && action.type !== 'RESOLVE_BOARD_KEEP_CHOICE' && action.type !== 'CONCEDE') return;
    if (current.pendingDrawHandChoice && action.type !== 'RESOLVE_DRAW_HAND_CHOICE' && action.type !== 'CONCEDE') return;

    if (get().gameMode === 'ONLINE') {
      set({
        interaction: { mode: 'IDLE' },
        xPicker: null,
        timeCastPicker:null,
        emberChoice: null,
        castModePicker: null,
        multiTargetPicker: null,
        hoveredCard: null,
      });
      onlineClient.send({ type: 'ACTION', action });
      return;
    }

    const result = dispatchAction(current, action);
    if(result.state!==current&&canUseLocalBotReplay())localBotReplay.record(current,action);
    commitPlayerTransition(current, result.state, result.events);
  };

  let opponentDisconnectTimer: ReturnType<typeof setInterval> | null = null;
  let rankedQueueAttempt = 0;
  let onlineEventChain: Promise<void> = Promise.resolve();
  let onlineListenersWired = false;

  const stopOpponentDisconnectTimer = (): void => {
    if (opponentDisconnectTimer !== null) {
      clearInterval(opponentDisconnectTimer);
      opponentDisconnectTimer = null;
    }
  };

  const startOpponentDisconnectTimer = (graceSeconds: number): void => {
    stopOpponentDisconnectTimer();
    let remaining = Math.max(0, Math.floor(graceSeconds));
    set((state) => ({
      online: {
        ...state.online,
        opponentConnected: false,
        reconnectCountdown: remaining,
      },
    }));
    if (remaining <= 0) return;

    opponentDisconnectTimer = setInterval(() => {
      remaining = Math.max(0, remaining - 1);
      set((state) => {
        if (state.gameMode !== 'ONLINE' || state.online.opponentConnected) {
          return {};
        }
        return {
          online: {
            ...state.online,
            reconnectCountdown: remaining,
          },
        };
      });
      if (remaining <= 0) {
        stopOpponentDisconnectTimer();
      }
    }, 1000);
  };

  const handleServerMessage = (msg: ServerMessage): void => {
    switch (msg.type) {
      case 'WELCOME':
        set((state) => ({
          online: {
            ...state.online,
            onlineCount: msg.onlineCount,
          },
        }));
        break;

      case 'LOBBY_STATS':
        set((state) => ({
          online: {
            ...state.online,
            onlineCount: msg.onlineCount,
            queueCount: msg.queueCount,
            activeMatches: msg.activeMatches,
          },
        }));
        break;

      case 'QUEUE_STATUS':
        set((state) => ({
          online: {
            ...state.online,
            onlineCount: msg.onlineCount,
            matchmakingStatus: msg.inQueue
              ? 'QUEUING'
              : state.online.matchmakingStatus === 'QUEUING'
                ? 'IDLE'
                : state.online.matchmakingStatus,
          },
        }));
        break;

      case 'ROOM_CREATED':
        set((state) => ({
          online: {
            ...state.online,
            matchmakingStatus: 'WAITING_ROOM',
            roomCode: msg.roomCode,
            error: null,
          },
        }));
        break;

      case 'MATCH_START': {
        stopOpponentDisconnectTimer();
        cancelSession();
        onlineEventChain = Promise.resolve();
        if (import.meta.env.VITE_SPARK !== '1') saveSessionToken(msg.sessionToken);
        const sessionId = activeSessionId;
        const prevMatchId = get().online.matchId;
        const isSameMatchReconnect =
          prevMatchId === msg.matchId && msg.events.length === 0;
        if (!isSameMatchReconnect) markMatchBootStart(msg.matchId);

        set((state) => ({
          gameMode: 'ONLINE',
          screen: 'GAME',
          pveActiveNpcId: null,
          pveLastResult: null,
          practiceCardId: null,
          practiceReturnCardId: null,
          gameState: msg.state,
          displayState: msg.state,
          isAnimating: false,
          opponentRevealCard: null,
          actionLog: isSameMatchReconnect ? state.actionLog : [],
          recapLog: isSameMatchReconnect ? state.recapLog : [],
          interaction: { mode: 'IDLE' },
          xPicker: null,
          timeCastPicker:null,
          emberChoice: null,
          castModePicker: null,
          multiTargetPicker: null,
          inspectedCard: null,
          graveyardModalPlayer: null,
          activeEmotes: { player: null, ai: null },
          hoveredCard: null,
          turnSecondsLeft: msg.turnSecondsLeft,
          online: {
            ...state.online,
            matchmakingStatus: 'IN_MATCH',
            matchId: msg.matchId,
            pvpReward: isSameMatchReconnect ? state.online.pvpReward : undefined,
            midasPvpGold: isSameMatchReconnect ? state.online.midasPvpGold : undefined,
            roomJoinPending: false,
            roomCode: msg.roomCode ?? state.online.roomCode,
            opponentName: msg.opponentName,
            opponentConnected: true,
            reconnectCountdown: null,
            rematchRequestedBySelf: false,
            rematchRequestedByOpponent: false,
            error: null,
          },
        }));

        if (msg.events.length > 0) {
          if (instantAnimationsMode) {
            commitInstantResult(msg.state, msg.state, msg.events);
          } else {
            onlineEventChain = onlineEventChain.then(() => {
              if (sessionId !== activeSessionId) return;
              return runEventQueue(msg.state, msg.state, msg.events, sessionId);
            });
          }
        }
        break;
      }

      case 'STATE_UPDATE': {
        if (get().gameMode !== 'ONLINE') break;
        const beforeState = get().gameState ?? msg.state;
        const sessionId = activeSessionId;

        set((state) => ({
          gameState: msg.state,
          interaction: { mode: 'IDLE' },
          xPicker: null,
          timeCastPicker:null,
          emberChoice: null,
          castModePicker: null,
          multiTargetPicker: null,
          hoveredCard: pruneHoveredCard(state.hoveredCard, msg.state),
          inspectedCard: pruneInspectedCard(state.inspectedCard, msg.state),
          turnSecondsLeft: msg.turnSecondsLeft,
        }));

        if (instantAnimationsMode) {
          if (msg.events.length === 0) {
            set({
              displayState: msg.state,
              isAnimating: false,
            });
          } else {
            commitInstantResult(beforeState, msg.state, msg.events);
          }
        } else if (msg.events.length === 0) {
          onlineEventChain = onlineEventChain.then(() => {
            if (sessionId !== activeSessionId) return;
            set((state) => ({
              displayState: msg.state,
              isAnimating: false,
              hoveredCard: pruneHoveredCard(state.hoveredCard, msg.state),
              inspectedCard: pruneInspectedCard(state.inspectedCard, msg.state),
            }));
          });
        } else {
          onlineEventChain = onlineEventChain.then(() => {
            if (sessionId !== activeSessionId) return;
            const latestBefore = get().displayState ?? beforeState;
            return runEventQueue(latestBefore, msg.state, msg.events, sessionId);
          });
        }
        break;
      }

      case 'PVP_REWARD': {
        const {gameMode,online,gameState} = get();
        if (gameMode !== 'ONLINE' || online.matchId !== msg.matchId || online.pvpReward ||
            gameState?.phase !== 'GAME_OVER' || ![msg.amount,msg.streak,msg.timeBonus].every(v => Number.isSafeInteger(v) && v >= 0)) break;
        set({online:{...online,pvpReward:{amount:msg.amount,streak:msg.streak,timeBonus:msg.timeBonus}}});
        authHooks?.onOnlineMatchEnded?.();
        break;
      }

      case 'MIDAS_PVP_GOLD': {
        const {gameMode,online,gameState} = get();
        if (gameMode !== 'ONLINE' || online.matchId !== msg.matchId ||
            gameState?.phase !== 'GAME_OVER' || gameState.winner !== 'PLAYER_WIN' ||
            !Number.isSafeInteger(msg.amount) || msg.amount < 0 || msg.amount > 40 || online.midasPvpGold !== undefined) break;
        set({online:{...online,midasPvpGold:msg.amount}});
        // An earlier game-over refresh may have completed before Firestore settled the award.
        if (msg.amount > 0) authHooks?.onOnlineMatchEnded?.();
        break;
      }

      case 'TURN_TIMER_SYNC':
        if (get().gameMode === 'ONLINE') {
          const elapsed = msg.clock?.ownerTurnElapsedMs;
          const update = (state: GameState | null) => state && elapsed
            ? { ...state, clock: { ...state.clock, ownerTurnElapsedMs: { ...elapsed } } }
            : state;
          set((state) => ({
            turnSecondsLeft: msg.turnSecondsLeft,
            gameState: update(state.gameState),
            displayState: update(state.displayState),
          }));
        }
        break;

      case 'OPPONENT_DISCONNECTED':
        if (get().gameMode === 'ONLINE') {
          startOpponentDisconnectTimer(msg.graceSeconds);
        }
        break;

      case 'OPPONENT_RECONNECTED':
        stopOpponentDisconnectTimer();
        if (get().gameMode === 'ONLINE') {
          set((state) => ({
            online: {
              ...state.online,
              opponentConnected: true,
              reconnectCountdown: null,
              opponentName: msg.opponentName,
            },
          }));
        }
        break;

      case 'EMOTE_RECEIVED':
        if (get().gameMode === 'ONLINE') {
          const speaker: PlayerId = msg.from === 'opponent' ? 'ai' : 'player';
          triggerEmote(speaker, msg.text, activeSessionId, true);
        }
        break;

      case 'REMATCH_STATE':
        set((state) => ({
          online: {
            ...state.online,
            rematchRequestedBySelf: msg.selfRequested,
            rematchRequestedByOpponent: msg.opponentRequested,
          },
        }));
        break;

      case 'MATCH_CLOSED': {
        stopOpponentDisconnectTimer();
        saveSessionToken(null);
        const wasOnlineGame =
          get().gameMode === 'ONLINE' && get().screen === 'GAME';
        if (wasOnlineGame) {
          cancelSession();
        }
        set((state) => ({
          ...(wasOnlineGame
            ? {
                gameMode: 'BOT' as const,
                screen: 'LOBBY' as const,
                gameState: null,
                displayState: null,
                actionLog: [],
                recapLog: [],
                hoveredCard: null,
                inspectedCard: null,
                xPicker: null,
                timeCastPicker:null,
                emberChoice: null,
                castModePicker: null,
                multiTargetPicker: null,
                graveyardModalPlayer: null,
                activeEmotes: { player: null, ai: null },
                turnSecondsLeft: DEFAULT_TURN_SECONDS,
              }
            : {}),
          online: {
            ...state.online,
            matchmakingStatus: 'IDLE',
            roomCode: null,
            opponentName: null,
            opponentConnected: false,
            reconnectCountdown: null,
            rematchRequestedBySelf: false,
            rematchRequestedByOpponent: false,
            error:
              msg.reason === 'ROOM_IDLE_TIMEOUT'
                ? 'ห้องถูกปิดเนื่องจากไม่มีผู้เข้าร่วมภายในเวลาที่กำหนด'
                : state.online.error,
          },
        }));
        break;
      }

      case 'ERROR': {
        if (msg.code === 'INVALID_DECK' || msg.code === 'ROOM_NOT_FOUND' ||
            msg.code === 'ROOM_FULL' || msg.code === 'CANNOT_JOIN_OWN_ROOM') {
          sfx.play('invalid');
        }
        if (msg.code === 'INVALID_SESSION' || msg.code === 'MATCH_NOT_FOUND') {
          saveSessionToken(null);
        }
        set((state) => {
          const resetLobbyWait =
            state.online.matchmakingStatus !== 'IN_MATCH' &&
            (msg.code === 'INVALID_DECK' ||
              msg.code === 'ROOM_NOT_FOUND' ||
              msg.code === 'ROOM_FULL' ||
              msg.code === 'CANNOT_JOIN_OWN_ROOM' ||
              msg.code === 'ALREADY_IN_MATCH' ||
              msg.code === 'AUTH_REQUIRED' || msg.code === 'AUTH_INVALID' || msg.code === 'RANKED_ONLY' ||
              msg.code === 'INVALID_SESSION' ||
              msg.code === 'MATCH_NOT_FOUND');
          return {
            online: {
              ...state.online,
              matchmakingStatus: resetLobbyWait
                ? 'IDLE'
                : state.online.matchmakingStatus,
              roomJoinPending: resetLobbyWait ? false : state.online.roomJoinPending,
              error: msg.message,
            },
          };
        });
        break;
      }

      case 'PONG':
        break;
    }
  };

  const wireOnlineListeners = (): void => {
    if (onlineListenersWired) return;
    onlineListenersWired = true;
    onlineClient.onStatusChange((connectionStatus) => {
      set((state) => ({
        online: {
          ...state.online,
          connectionStatus,
          roomJoinPending: connectionStatus === 'DISCONNECTED' ? false : state.online.roomJoinPending,
        },
      }));
    });
    onlineClient.subscribe((msg) => {
      handleServerMessage(msg);
    });
  };

  wireOnlineListeners();

  const initialVfxPreset = loadVfxPreset();
  const initialReduceFlashes = loadBoolPref(REDUCE_FLASHES_STORAGE_KEY);
  const initialReduceShake = loadBoolPref(REDUCE_SHAKE_STORAGE_KEY);
  vfxClock.setPreferences({
    preset: initialVfxPreset,
    reduceFlashes: initialReduceFlashes,
    reduceShake: initialReduceShake,
  });

  return {
    screen: 'LOBBY',
    pveProgress: loadLocalPveProgress(),
    pveAccountId:null,
    pveSaving:false,
    pveSaveError:false,
    retryPveSave: () => { void saveAccountMatch(); },
    dismissPveSave: () => {
      if (!get().pveSaving) { pending = undefined; set({pveSaveError:false,pveLastResult:null}); }
    },
    setPveAccount: (uid, progress) => {
      const current = get();
      if (uid !== current.pveAccountId) {
        if (current.pveActiveNpcId) current.returnToPveCampaign();
        run = pending = undefined;
        set({pveAccountId:uid,pveSaving:false,pveSaveError:false,pveLastResult:null,pveLastNpcId:null,
          pveProgress:uid ? progress ?? {clearedStages:0,gold:0} : loadLocalPveProgress()});
      } else if (uid && progress && progress.clearedStages >= current.pveProgress.clearedStages) {
        set({pveProgress:progress});
      }
    },
    pveActiveNpcId: null,
    pveLastNpcId: null,
    pveLastResult: null,
    practiceCardId: null,
    practiceReturnCardId: null,
    gameMode: 'BOT',
    online: createInitialOnlineState(),
    inspectedCard: null,
    gameState: null,
    displayState: null,
    isAnimating: false,
    aiThinking: false,
    activeEvent: null,
    attackingMinionId: null,
    attackTargetRef: null,
    damagedTargets: [],
    buffedMinionIds: [],
    burnedCardAlert: null,
    aoePulseSide: null,
    lethalClimaxPending: false,
    opponentRevealCard: null,
    turnBanner: null,
    actionLog: [],
    recapLog: [],
    interaction: { mode: 'IDLE' },
    xPicker: null,
    timeCastPicker:null,
    emberChoice: null,
    castModePicker: null,
    multiTargetPicker: null,
    pointerPos: { x: 0, y: 0 },
    hoveredCard: null,
    settings: {
      muted: initialAudio.muted,
      bgmMuted: initialAudio.bgmMuted,
      sfxVolume: initialAudio.sfxVolume,
      bgmVolume: initialAudio.bgmVolume,
      turnTimerEnabled: false,
      aiDifficulty: 'normal',
      playerColor: 'RED',
      aiColor: 'random',
      playerDeckId: 'red_deck',
      aiDeckId: 'random',
      fxQuality: loadFxQuality(),
      vfxPreset: initialVfxPreset,
      arenaCameraAngle: loadArenaCameraAngle(),
      reduceFlashes: initialReduceFlashes,
      reduceShake: initialReduceShake,
      disableLegendaryAnimations: loadBoolPref(DISABLE_LEGENDARY_STORAGE_KEY),
      autoPickPrimaryMana: false,
    },
    customDecks: loadCustomDecks(),
    graveyardModalPlayer: null,
    activeEmotes: { player: null, ai: null },
    turnSecondsLeft: DEFAULT_TURN_SECONDS,
    howToPlayOpen: false,

    setDisplayName: (name) => {
      const cleaned = name.slice(0, 24);
      onlineClient.setDisplayName(cleaned);
      set((state) => ({
        online: {
          ...state.online,
          displayName: cleaned,
        },
      }));
    },

    connectOnline: () => {
      wireOnlineListeners();
      const name = get().online.displayName.trim() || 'Guest';
      if (import.meta.env.VITE_SPARK === '1' && get().online.matchmakingStatus === 'IDLE') onlineClient.connect(name, 'peer');
      else onlineClient.connect(name);
    },

    disconnectOnline: () => {
      ++rankedQueueAttempt;
      stopOpponentDisconnectTimer();
      onlineClient.disconnect();
      set((state) => ({
        online: {
          ...state.online,
          connectionStatus: 'DISCONNECTED',
          matchmakingStatus: 'IDLE',
          roomJoinPending: false,
          roomCode: null,
          error: null,
        },
      }));
    },

    tryAutoReconnectOnline: () => {
      wireOnlineListeners();
      if (import.meta.env.VITE_SPARK === '1') return;
      const token = getSavedSessionToken();
      if (!token) return;
      const name =
        get().online.displayName.trim() || getSavedDisplayName() || 'Guest';
      onlineClient.connect(name);
    },

    joinQuickMatch: async () => {
      wireOnlineListeners();
      const { online, settings, getDeckList } = get();
      if (online.roomJoinPending || online.matchmakingStatus !== 'IDLE') return;
      const spark = import.meta.env.VITE_SPARK === '1';
      if (spark && !rankedPvpEnabled) return;
      const attempt = ++rankedQueueAttempt;
      const displayName = online.displayName.trim() || 'Guest';
      const deck = buildOnlineDeckSubmission(settings, getDeckList());
      set((state) => ({
        online: {
          ...state.online,
          matchmakingStatus: 'QUEUING',
          roomCode: null,
          error: null,
        },
      }));
      if (spark) {
        const ready = await isRankedServerReady();
        if (attempt !== rankedQueueAttempt || get().online.matchmakingStatus !== 'QUEUING') return;
        if (!ready) {
          set(state => ({online: {...state.online, matchmakingStatus: 'IDLE', error: 'PvP รับทองยังไม่พร้อม ลองเล่นห้องเพื่อนก่อนได้'}}));;
          return;
        }
        onlineClient.connect(displayName, 'ranked');
      } else if (onlineClient.getStatus() === 'DISCONNECTED') {
        onlineClient.connect(displayName);
      }
      onlineClient.send({
        type: 'QUEUE_JOIN',
        displayName,
        deck,
      });
    },

    leaveQuickMatch: () => {
      ++rankedQueueAttempt;
      onlineClient.send({ type: 'QUEUE_LEAVE' });
      if (onlineClient.isRankedConnection()) onlineClient.disconnect();
      set((state) => ({
        online: {
          ...state.online,
          matchmakingStatus: 'IDLE',
        },
      }));
    },

    createPrivateRoom: () => {
      wireOnlineListeners();
      if (import.meta.env.VITE_SPARK === '1') onlineClient.connect(get().online.displayName, 'peer');
      const { online, settings, getDeckList } = get();
      if (online.roomJoinPending) return;
      const displayName = online.displayName.trim() || 'Guest';
      if (onlineClient.getStatus() === 'DISCONNECTED') {
        onlineClient.connect(displayName);
      }
      const deck = buildOnlineDeckSubmission(settings, getDeckList());
      set((state) => ({
        online: {
          ...state.online,
          matchmakingStatus: 'WAITING_ROOM',
          error: null,
        },
      }));
      onlineClient.send({
        type: 'ROOM_CREATE',
        displayName,
        deck,
      });
    },

    joinPrivateRoom: (roomCode) => {
      wireOnlineListeners();
      const normalized = roomCode.trim().toUpperCase();
      if (!normalized) {
        sfx.play('invalid');
        set((state) => ({
          online: {
            ...state.online,
            error: 'กรุณากรอกรหัสห้อง',
          },
        }));
        return;
      }
      const { online, settings, getDeckList } = get();
      if (online.matchmakingStatus !== 'IDLE' || online.roomJoinPending) return;
      if (import.meta.env.VITE_SPARK === '1') onlineClient.connect(online.displayName, 'peer');
      const displayName = online.displayName.trim() || 'Guest';
      if (onlineClient.getStatus() === 'DISCONNECTED') {
        onlineClient.connect(displayName);
      }
      const deck = buildOnlineDeckSubmission(settings, getDeckList());
      set((state) => ({
        online: {
          ...state.online,
          roomJoinPending: true,
          error: null,
        },
      }));
      const sent = onlineClient.send({
        type: 'ROOM_JOIN',
        roomCode: normalized,
        displayName,
        deck,
      });
      if (!sent) set((state) => ({
        online: { ...state.online, roomJoinPending: false, error: 'ยังไม่เชื่อมต่อ' },
      }));
    },

    requestRematch: () => {
      if (get().gameMode !== 'ONLINE') return;
      onlineClient.send({ type: 'REMATCH_REQUEST' });
    },

    leaveOnlineMatch: () => {
      ++rankedQueueAttempt;
      stopOpponentDisconnectTimer();
      saveSessionToken(null);
      const status = get().online.matchmakingStatus;
      if (onlineClient.getStatus() === 'CONNECTED') {
        if (status === 'QUEUING') {
          onlineClient.send({ type: 'QUEUE_LEAVE' });
        } else if (status === 'IN_MATCH' || status === 'WAITING_ROOM') {
          onlineClient.send({ type: 'LEAVE_MATCH' });
        }
      }
      cancelSession();
      releaseIdleVfxMemory();
      set((state) => ({
        gameMode: 'BOT',
        screen: 'LOBBY',
        gameState: null,
        displayState: null,
        actionLog: [],
        recapLog: [],
        hoveredCard: null,
        inspectedCard: null,
        xPicker: null,
        timeCastPicker:null,
        emberChoice: null,
        castModePicker: null,
        multiTargetPicker: null,
        graveyardModalPlayer: null,
        activeEmotes: { player: null, ai: null },
        turnSecondsLeft: DEFAULT_TURN_SECONDS,
        online: {
          ...state.online,
          matchmakingStatus: 'IDLE',
          roomJoinPending: false,
          roomCode: null,
          opponentName: null,
          opponentConnected: false,
          reconnectCountdown: null,
          rematchRequestedBySelf: false,
          rematchRequestedByOpponent: false,
          error: null,
        },
      }));
    },

    clearOnlineError: () => {
      set((state) => ({
        online: {
          ...state.online,
          error: null,
        },
      }));
    },

    setInspectedCard: (info) => {
      set({ inspectedCard: info });
    },

    getDeckList: () => [...getAllDecks(), ...get().customDecks],

    setCustomDecks: (decks) => {
      set({ customDecks: decks });
    },

    refreshCustomDecks: () => {
      set({ customDecks: loadCustomDecks() });
    },

    saveCustomDeck: (deck) => {
      if (authHooks?.persistCustomDeck?.(deck)) {
        set((state) => {
          const normalized: DeckPreset = {
            ...deck,
            cardIds: [...deck.cardIds],
            colors: [...deck.colors],
            isCustom: true,
          };
          const index = state.customDecks.findIndex((d) => d.id === normalized.id);
          const updated =
            index >= 0
              ? state.customDecks.map((d, idx) => (idx === index ? normalized : d))
              : [normalized, ...state.customDecks];
          return { customDecks: updated };
        });
        return;
      }
      const updated = saveCustomDeckToStorage(deck);
      set({ customDecks: updated });
    },

    deleteCustomDeck: (deckId) => {
      const handledByCloud = authHooks?.removeCustomDeck?.(deckId) ?? false;
      const updated = handledByCloud
        ? get().customDecks.filter((d) => d.id !== deckId)
        : deleteCustomDeckFromStorage(deckId);
      set((state) => {
        const nextSettings = { ...state.settings };
        if (nextSettings.playerDeckId === deckId) {
          nextSettings.playerDeckId = getColorDef(nextSettings.playerColor).starterDeckId;
        }
        if (nextSettings.aiDeckId === deckId) {
          nextSettings.aiDeckId =
            nextSettings.aiColor === 'random'
              ? 'random'
              : getColorDef(nextSettings.aiColor).starterDeckId;
        }
        return {
          customDecks: updated,
          settings: nextSettings,
        };
      });
    },

    updateSettings: (partial) => {
      if(partial.disableLegendaryAnimations)cancelActiveCutscene();
      set((state) => {
        const allDecks = [...getAllDecks(), ...state.customDecks];
        const synced: Partial<GameSettings> = { ...partial };

        if (partial.playerDeckId !== undefined && partial.playerColor === undefined) {
          const deck = allDecks.find((d) => d.id === partial.playerDeckId);
          if (deck) {
            synced.playerColor = resolveDeckPrimaryColor(deck, state.settings.playerColor);
          }
        } else if (partial.playerColor && partial.playerDeckId === undefined) {
          synced.playerDeckId = getColorDef(partial.playerColor).starterDeckId;
        }

        if (partial.aiDeckId !== undefined && partial.aiColor === undefined) {
          if (partial.aiDeckId === 'random') {
            synced.aiColor = 'random';
          } else {
            const deck = allDecks.find((d) => d.id === partial.aiDeckId);
            if (deck) {
              synced.aiColor = resolveDeckPrimaryColor(deck, 'BLUE');
            }
          }
        } else if (partial.aiColor !== undefined && partial.aiDeckId === undefined) {
          synced.aiDeckId =
            partial.aiColor === 'random'
              ? 'random'
              : getColorDef(partial.aiColor).starterDeckId;
        }

        const nextSettings = { ...state.settings, ...synced };
        if (partial.fxQuality !== undefined) saveFxQuality(partial.fxQuality);
        if (partial.vfxPreset !== undefined) saveVfxPreset(partial.vfxPreset);
        if (partial.arenaCameraAngle !== undefined) {
          saveArenaCameraAngle(partial.arenaCameraAngle);
        }
        if (partial.reduceFlashes !== undefined) {
          saveBoolPref(REDUCE_FLASHES_STORAGE_KEY, partial.reduceFlashes);
        }
        if (partial.reduceShake !== undefined) {
          saveBoolPref(REDUCE_SHAKE_STORAGE_KEY, partial.reduceShake);
        }
        if(partial.disableLegendaryAnimations!==undefined)saveBoolPref(DISABLE_LEGENDARY_STORAGE_KEY,partial.disableLegendaryAnimations);
        if (
          partial.vfxPreset !== undefined ||
          partial.reduceFlashes !== undefined ||
          partial.reduceShake !== undefined
        ) {
          vfxClock.setPreferences({
            preset: nextSettings.vfxPreset,
            reduceFlashes: nextSettings.reduceFlashes,
            reduceShake: nextSettings.reduceShake,
          });
        }
        if (
          partial.muted !== undefined ||
          partial.bgmMuted !== undefined ||
          partial.sfxVolume !== undefined ||
          partial.bgmVolume !== undefined
        ) {
          const audioSnapshot = {
            muted: nextSettings.muted,
            bgmMuted: nextSettings.bgmMuted,
            sfxVolume: nextSettings.sfxVolume,
            bgmVolume: nextSettings.bgmVolume,
          };
          sfx.setMuted(audioSnapshot.muted);
          audioBus.applySettings(audioSnapshot);
          bgm.syncSettings(audioSnapshot);
          saveAudioSettings(audioSnapshot);
        }
        const shouldResetTimer =
          partial.turnTimerEnabled === true && state.turnSecondsLeft <= 0;
        return {
          settings: nextSettings,
          turnSecondsLeft: shouldResetTimer
            ? DEFAULT_TURN_SECONDS
            : state.turnSecondsLeft,
        };
      });
    },

    setHowToPlayOpen: (open) => {
      set({ howToPlayOpen: open });
    },

    setHoveredCard: (card) => {
      set({ hoveredCard: card });
    },

    setPointerPos: (pos) => {
      set({ pointerPos: pos });
    },

    setInteractionOrigin: (origin) => {
      set((state) => {
        if (state.interaction.mode === 'IDLE') return {};
        return {
          interaction: {
            ...state.interaction,
            origin,
          },
        };
      });
    },

    setOpponentRevealPinned: (pinned) => {
      opponentRevealPinned = pinned;
      if (!pinned && opponentRevealExpired) {
        set({ opponentRevealCard: null });
      }
    },

    dismissPracticeReturn: () => set({ practiceReturnCardId: null }),

    openPveCampaign: () => {
      const current = get();
      if (current.screen !== 'LOBBY' || current.gameMode === 'ONLINE' ||
          current.online.matchmakingStatus !== 'IDLE' || current.online.roomJoinPending) return;
      set({ screen: 'PVE', pveProgress: freshestPveProgress(current.pveProgress), pveLastResult: null });
    },

    returnToPveCampaign: () => {
      const current = get();
      if (!current.pveActiveNpcId || current.gameMode !== 'BOT') return;
      cancelSession();
      releaseIdleVfxMemory();
      set({
        screen: 'PVE',
        gameState: null,
        displayState: null,
        pveActiveNpcId: null,
        actionLog: [],
        recapLog: [],
        hoveredCard: null,
        turnSecondsLeft: DEFAULT_TURN_SECONDS,
      });
    },

    startPveMatch: (npcId, playerDeckId, options) => {
      if (pending || Boolean(get().pveAccountId) !== Boolean(options?.ticket)) return false;
      const current = get();
      if (current.screen !== 'PVE' || current.gameMode === 'ONLINE' ||
          current.online.matchmakingStatus !== 'IDLE' || current.online.roomJoinPending) return false;
      const npc = PVE_NPC_MATCHES.find(match => match.id === npcId);
      const progress = freshestPveProgress(current.pveProgress);
      if (!npc || (npc.chapter - 1) * PVE_STAGES_PER_CHAPTER + npc.stage > progress.clearedStages + 1) return false;
      const preferredId = playerDeckId ?? current.settings.playerDeckId;
      const decks = current.getDeckList();
      const playerDeck = decks.find(deck => deck.id === preferredId) ??
        (!playerDeckId ? decks.find(deck => deck.id === getColorDef(current.settings.playerColor).starterDeckId) : undefined);
      if (!playerDeck || !validateCustomDeck(playerDeck.cardIds, getCardDef).valid) return false;

      const seed = options?.ticket?.seed ?? options?.seed ?? (globalThis.crypto?.getRandomValues
        ? globalThis.crypto.getRandomValues(new Uint32Array(1))[0]
        : Math.floor(Math.random() * 0x100000000));
      const match = createPveNpcMatch(npcId, {
        playerDeckId: playerDeck.id,
        playerDeckCardIds: playerDeck.cardIds,
        playerColor: options?.ticket?.colors[0] ?? resolveDeckPrimaryColor(playerDeck, current.settings.playerColor),
        playerColors: options?.ticket?.colors ?? playerDeck.colors,
        seed,
      });
      if (!match) return false;

      stopOpponentDisconnectTimer();
      cancelSession();
      run = options?.ticket && current.pveAccountId
        ? { uid:current.pveAccountId, runId:options.ticket.runId, matchId:match.state.matchId,npcId,moves:[] }
        : undefined;
      instantAnimationsMode = Boolean(options?.instantAnimations);
      if (match.state.aiDifficulty === 'master' || match.state.aiDifficulty === 'nightmare') {
        if (!instantAnimationsMode) prewarmAiWorker();
      } else {
        terminateAiWorker();
      }
      markMatchBootStart(match.state.matchId);
      set({
        gameMode: 'BOT',
        screen: 'GAME',
        pveProgress: progress,
        pveActiveNpcId: npcId,
        pveLastNpcId: npcId,
        pveLastResult: null,
        practiceCardId: null,
        practiceReturnCardId: null,
        gameState: match.state,
        displayState: match.state,
        actionLog: buildLogEntries(match.events, null, match.state, false),
        recapLog: [],
        hoveredCard: null,
        turnSecondsLeft: DEFAULT_TURN_SECONDS,
      });
      return true;
    },

    startCardPractice: (cardId) => {
      const current = get();
      if (current.online.matchmakingStatus !== 'IDLE' || current.online.roomJoinPending ||
          (current.screen === 'GAME' && current.practiceCardId !== cardId)) return;
      const seed = Math.floor(Math.random() * 0x100000000);
      const state = createCardPractice(cardId, seed);
      if (!state) return;
      stopOpponentDisconnectTimer();
      cancelSession();
      instantAnimationsMode = false;
      markMatchBootStart(state.matchId);
      set({
        gameMode: 'BOT',
        screen: 'GAME',
        practiceCardId: cardId,
        practiceReturnCardId: null,
        pveActiveNpcId: null,
        pveLastResult: null,
        gameState: state,
        displayState: state,
        actionLog: [],
        recapLog: [],
        hoveredCard: null,
        turnSecondsLeft: DEFAULT_TURN_SECONDS,
      });
    },

    startMatch: (options) => {
      stopOpponentDisconnectTimer();
      cancelSession();
      const sessionId = activeSessionId;
      instantAnimationsMode = Boolean(options?.instantAnimations);

      const { settings, getDeckList } = get();
      const allDecks = getDeckList();
      const canPlayDeck = (deck: DeckPreset) => deck.cardIds.length === DECK_SIZE && deck.cardIds.every(id => isDeckCardAvailable(getCardDef(id)));
      if (allDecks.some(deck => [settings.playerDeckId, settings.aiDeckId].includes(deck.id) && !canPlayDeck(deck))) return;
      const decks = allDecks.filter(canPlayDeck);
      if (!decks.length) return;
      // The pure engine is reproducible for a provided seed; ordinary Bot matches
      // (including rematches) need fresh entropy rather than its deterministic default.
      const matchSeed = options?.seed ?? (
        globalThis.crypto?.getRandomValues
          ? globalThis.crypto.getRandomValues(new Uint32Array(1))[0]
          : Math.floor(Math.random() * 0x100000000)
      );

      const fallbackPlayerDeckId = getColorDef(settings.playerColor).starterDeckId;
      const playerDeck =
        decks.find((d) => d.id === settings.playerDeckId) ??
        decks.find((d) => d.id === fallbackPlayerDeckId) ??
        decks[0];
      const playerColor = resolveDeckPrimaryColor(playerDeck, settings.playerColor);

      let aiDeck: DeckPreset | undefined;
      let resolvedAiColor: ManaColor;

      if (settings.aiDeckId !== 'random') {
        aiDeck = decks.find((d) => d.id === settings.aiDeckId);
      }

      if (!aiDeck && settings.aiColor !== 'random') {
        const aiStarterId = getColorDef(settings.aiColor).starterDeckId;
        aiDeck = decks.find((d) => d.id === aiStarterId);
      }

      if (!aiDeck) {
        const opponents = getAllDecks();
        const differentColor = opponents.filter((deck) => !deck.colors.includes(playerColor));
        const eligible = differentColor.length > 0 ? differentColor : opponents;
        // Use a separate seeded stream for opponent selection, not the opening coin flip.
        aiDeck = eligible[nextInt(matchSeed ^ 0x9e3779b9, eligible.length).value];
        resolvedAiColor = resolveDeckPrimaryColor(aiDeck, 'BLUE');
      } else {
        resolvedAiColor =
          settings.aiColor !== 'random'
            ? settings.aiColor
            : resolveDeckPrimaryColor(aiDeck, 'BLUE');
      }

      if (settings.aiDifficulty === 'master' || settings.aiDifficulty === 'nightmare') {
        if (!instantAnimationsMode) prewarmAiWorker();
      } else {
        terminateAiWorker();
      }
      const { state, events } = createMatch({
        playerDeckId: playerDeck.id,
        aiDeckId: aiDeck.id,
        playerDeckCardIds: playerDeck.cardIds,
        aiDeckCardIds: aiDeck.cardIds,
        playerColor,
        aiColor: resolvedAiColor,
        playerColors: playerDeck.colors,
        aiColors: aiDeck.colors,
        aiDifficulty: settings.aiDifficulty,
        seed: matchSeed,
      });

      if (sessionId !== activeSessionId) return;
      markMatchBootStart(state.matchId);

      set((prev) => ({
        gameMode: 'BOT',
        screen: 'GAME',
        practiceCardId: null,
        practiceReturnCardId: null,
        pveActiveNpcId: null,
        pveLastResult: null,
        gameState: state,
        displayState: state,
        isAnimating: false,
        opponentRevealCard: null,
        actionLog: buildLogEntries(events, null, state, false),
        recapLog: [],
        interaction: { mode: 'IDLE' },
        xPicker: null,
        timeCastPicker:null,
        emberChoice: null,
        castModePicker: null,
        multiTargetPicker: null,
        inspectedCard: null,
        graveyardModalPlayer: null,
        activeEmotes: { player: null, ai: null },
        hoveredCard: null,
        turnSecondsLeft: DEFAULT_TURN_SECONDS,
        online: {
          ...prev.online,
          matchmakingStatus: 'IDLE',
          roomCode: null,
          opponentName: null,
          opponentConnected: false,
          reconnectCountdown: null,
          rematchRequestedBySelf: false,
          rematchRequestedByOpponent: false,
        },
      }));
    },

    confirmMulligan: (replaceInstanceIds) => {
      const current = get().gameState;
      if (!current || current.phase !== 'MULLIGAN' || get().isAnimating) return;
      if (current.players.player.mulliganDone) return;

      if (get().gameMode === 'ONLINE') {
        set({
          interaction: { mode: 'IDLE' },
          xPicker: null,
          timeCastPicker:null,
          emberChoice: null,
          castModePicker: null,
          multiTargetPicker: null,
        });
        onlineClient.send({
          type: 'ACTION',
          action: {
            type: 'CONFIRM_MULLIGAN',
            playerId: 'player',
            replaceInstanceIds,
          },
        });
        return;
      }

      const sessionId = activeSessionId;
      const afterPlayer = dispatchAction(current, {
        type: 'CONFIRM_MULLIGAN',
        playerId: 'player',
        replaceInstanceIds,
      });

      let finalState = afterPlayer.state;
      let combinedEvents = [...afterPlayer.events];

      if (!afterPlayer.state.players.ai.mulliganDone) {
        const aiReplaceIds = computeAiMulligan(afterPlayer.state, 'ai');
        const afterAi = dispatchAction(afterPlayer.state, {
          type: 'CONFIRM_MULLIGAN',
          playerId: 'ai',
          replaceInstanceIds: aiReplaceIds,
        });
        finalState = afterAi.state;
        combinedEvents = [...combinedEvents, ...afterAi.events];
      }

      set({
        turnSecondsLeft: DEFAULT_TURN_SECONDS,
        interaction: { mode: 'IDLE' },
        xPicker: null,
        timeCastPicker:null,
        emberChoice: null,
        castModePicker: null,
        multiTargetPicker: null,
      });

      if (instantAnimationsMode) {
        commitInstantResult(current, finalState, combinedEvents);
        if (isAiPriority(finalState)) {
          runAiTurnSync(sessionId);
        } else {
          maybeAutoPickPlayerManaSync(sessionId);
        }
        return;
      }

      void runEventQueue(current, finalState, combinedEvents, sessionId).then(() => {
        if (sessionId !== activeSessionId) return;
        if (isAiPriority(finalState)) {
          void runAiTurn(sessionId);
        } else {
          maybeScheduleAutoPickPlayerMana(sessionId);
        }
      });
    },

    pickTurnMana: (color) => {
      const { gameState, isAnimating } = get();
      if (
        !gameState ||
        gameState.phase !== 'PLAYING' ||
        gameState.activePlayer !== 'player' ||
        gameState.turnStep !== 'MANA_PICK' ||
        gameState.players.player.manaPickedThisTurn ||
        isAnimating
      ) {
        return;
      }

      executePlayerAction({
        type: 'PICK_TURN_MANA',
        playerId: 'player',
        color,
      });
    },

    runSalvage: (action) => {
      if(get().isAnimating)return;
      set({castModePicker:null,interaction:{mode:'IDLE'}});
      executePlayerAction(action);
    },
    playCard: (instanceId, opts) => {
      const { gameState, isAnimating, pointerPos } = get();
      if (!gameState || !isPlayerPriority(gameState) || isAnimating) {
        return;
      }

      const requestedX = opts?.xValue;
      const check = canPlayCard(
        gameState,
        'player',
        instanceId,
        requestedX,
        opts?.slotIndex,
        opts?.emberGraveIds,
      );
      if (!check.valid) return;

      const card = gameState.players.player.hand.find(
        (c) => c.instanceId === instanceId
      );
      if (!card) return;

      const cardDef = withInstanceManaCost(getCardDef(card.cardId), card, gameState, 'player');

      const timeChoice=nextTimeCastPicker(cardDef.id,card.timeReturnX!==undefined);
      if(timeChoice&&((timeChoice==='COIN'||timeChoice==='WAGER'||timeChoice==='WATCHER')&&opts?.timeMode===undefined||
        timeChoice!=='WATCHER'&&opts?.xValue===undefined)){
        set({hoveredCard:null,inspectedCard:null,interaction:{mode:'IDLE'},timeCastPicker:{cardId:cardDef.id,instanceId,mode:timeChoice}});
        return;
      }
      if(timeChoice)set({timeCastPicker:null});

      if (cardDef.emberOverheat && !card.soulHarvestSpent && opts?.overheat === undefined && (gameState.players.player.hero.hp > cardDef.emberOverheat || (cardDef.id!=='gbr-v2-red-073' && gameState.players.player.resources.RED >= cardDef.emberOverheat))) {
        set({hoveredCard:null,inspectedCard:null,interaction:{mode:'IDLE'},
          emberChoice:{kind:'OVERHEAT',instanceId,cardId:cardDef.id,opts:opts??{}}});
        return;
      }
      if (cardDef.id==='dec13-ember-011' && opts?.emberGraveIds===undefined && getEmberSpiritFuel(gameState,'player').length) {
        set({hoveredCard:null,inspectedCard:null,interaction:{mode:'IDLE'},
          emberChoice:{kind:'GRAVE',instanceId,cardId:cardDef.id,opts:opts??{}}});
        return;
      }
      if (cardDef.manaCost.hasX && opts?.xValue === undefined && card.timeReturnX===undefined) {
        const maxX = cardDef.xMustUseAllOf ? Math.min(40,gameState.players.player.manaPool[cardDef.xMustUseAllOf]) : computeMaxXForCost(gameState, 'player', cardDef, cardDef.manaCost);
        sfx.play('click');
        set({
          hoveredCard: null,
          interaction: { mode: 'IDLE' },
          xPicker: {
            mode: 'PLAY_CARD',
            cardId: cardDef.id,
            instanceId,
            maxX,
            slotIndex: opts?.slotIndex,
            target: opts?.target,
          },
        });
        return;
      }

      if(w7MichaelChoiceNeeded(gameState,'player',cardDef)&&opts?.xValue===undefined){
        set({hoveredCard:null,inspectedCard:null,interaction:{mode:'IDLE'},xPicker:{mode:'PLAY_CARD',cardId:cardDef.id,instanceId,maxX:3,slotIndex:opts?.slotIndex,target:opts?.target}});return;
      }
      if (cardDef.w7MiracleCost !== undefined && !opts?.castMode &&
          (gameState.players.player.w7?.faith ?? 0) >= cardDef.w7MiracleCost) {
        set({ hoveredCard:null, inspectedCard:null, interaction:{mode:'IDLE'},
          castModePicker:{cardId:cardDef.id,instanceId,slotIndex:opts?.slotIndex} });
        return;
      }
      if (cardDef.w7MiracleCost !== undefined) set({castModePicker:null});
      if (cardDef.w7OathCast && !opts?.castMode) {
        set({hoveredCard:null,inspectedCard:null,interaction:{mode:'IDLE'},castModePicker:{cardId:cardDef.id,instanceId,slotIndex:opts?.slotIndex}});
        return;
      }
      if(cardDef.w7OathCast)set({castModePicker:null});

      if(cardDef.w7CastModes&&!opts?.castMode){set({hoveredCard:null,inspectedCard:null,interaction:{mode:'IDLE'},castModePicker:{cardId:cardDef.id,instanceId,slotIndex:opts?.slotIndex}});return;}
      if(cardDef.w7CastModes)set({castModePicker:null});
      if ((cardDef.cleanseModes||cardDef.salvageSpell) && !opts?.castMode) {
        set({ hoveredCard: null, inspectedCard: null, interaction: { mode: 'IDLE' },
          castModePicker: { cardId: cardDef.id, instanceId } });
        return;
      }
      if (cardDef.salvageSpell) {
        if(opts?.castMode!=='salvage-now')return;
        set({castModePicker:null});
      }
      if (cardDef.cleanseModes) {
        if (!cardDef.cleanseModes.some(mode => mode.status === opts?.castMode)) return;
        set({ castModePicker: null });
      }
      if (cardDef.boardSlotPair) {
        if (!opts?.boardSlotPair) {
          set({
            hoveredCard: null, inspectedCard: null, interaction: { mode: 'IDLE' },
            multiTargetPicker: { cardId: cardDef.id, instanceId, xValue: opts?.xValue },
          });
        } else if (getBoardSlotPairOptions('player', cardDef.boardSlotPair, gameState).some(
          (legal) => legal.side === opts.boardSlotPair?.side && legal.startIndex === opts.boardSlotPair.startIndex && legal.mode === opts.boardSlotPair.mode,
        )) {
          set({ multiTargetPicker: null });
          executePlayerAction({
            type: 'PLAY_CARD', playerId: 'player', instanceId, boardSlotPair: opts.boardSlotPair, xValue: opts.xValue,
          });
        }
        return;
      }

      if (cardDef.multiCreatureTargets) {
        if (opts?.targets === undefined) {
          set({
            hoveredCard: null,
            inspectedCard: null,
            interaction: { mode: 'IDLE' },
            multiTargetPicker: { cardId: cardDef.id, instanceId, xValue: opts?.xValue, slotIndex: opts?.slotIndex },
          });
        } else if (isValidMultiCreatureSelection(gameState, 'player', instanceId, opts.targets)) {
          set({ multiTargetPicker: null });
          executePlayerAction({
            type: 'PLAY_CARD', playerId: 'player', instanceId, targets: opts.targets,
            slotIndex: opts.slotIndex, xValue: opts.xValue,
          });
        }
        return;
      }

      if (check.requiresTarget) {
        const sinNeed=cardDef.w7CastModes?.find(m=>m.id===opts?.castMode)?.minSinBefore??0;
        const validTargets = getValidTargetsForCard(gameState, 'player', instanceId).filter(t=>!sinNeed||(t.kind==='MINION'&&(findMinionOnAnyBoard(gameState,t.instanceId)?.w7Sin??0)>=sinNeed));
        if (opts?.target && isTargetInList(opts.target, validTargets)) {
          if (cardDef.effects.some(e => e.type === 'MOVE_CREATURE_ADJACENT')) {
            const validSlots = getAdjacentMoveSlots(gameState, opts.target, cardDef);
            if (opts.slotIndex === undefined) {
              const owner = opts.target.kind === 'MINION'
                ? findMinionOnAnyBoard(gameState, opts.target.instanceId)?.ownerId : undefined;
              if (!owner || !validSlots.length) return;
              set({hoveredCard: null, interaction: {mode: 'SLOT_PICK', slotKind: 'CREATURE',
                moveDestinationOwner: owner, validSlots, instanceId, cardId: card.cardId, origin: pointerPos,
                pendingTarget: opts.target, pendingXValue: opts.xValue}});
              return;
            }
            if (!validSlots.includes(opts.slotIndex)) return;
          }
          executePlayerAction({
            type: 'PLAY_CARD',
            playerId: 'player',
            instanceId,
            slotIndex: opts.slotIndex,
            boardIndex: opts.slotIndex,
            xValue: opts.xValue,
            castMode: opts.castMode,
            overheat:opts.overheat,emberGraveIds:opts.emberGraveIds,
            target: opts.target,
          });
          return;
        }

        if (validTargets.length > 0) {
          const isCreature = cardDef.type === 'CREATURE';
          const fallbackSlot = isCreature
            ? chooseFreeBoardSlot(gameState.players.player, opts?.slotIndex)
            : undefined;
          sfx.play('click');
          set({
            hoveredCard: null,
            xPicker: null,
            timeCastPicker:null,
            emberChoice: null,
            castModePicker: null,
            multiTargetPicker: null,
            interaction: {
              mode: 'CARD_TARGET',
              instanceId,
              cardId: card.cardId,
              validTargets,
              origin: pointerPos,
              pendingBoardIndex: opts?.slotIndex ?? fallbackSlot,
              pendingSlotIndex: opts?.slotIndex,
              pendingXValue: opts?.xValue,
              pendingCastMode: opts?.castMode,
              pendingOverheat:opts?.overheat,pendingEmberGraveIds:opts?.emberGraveIds,
              isPlacedPreview: isCreature,
            },
          });
          return;
        }
      }

      executePlayerAction({
        type: 'PLAY_CARD',
        playerId: 'player',
        instanceId,
        slotIndex: opts?.slotIndex,
        boardIndex: opts?.slotIndex,
        xValue: opts?.xValue,
        castMode:opts?.castMode,
        overheat:opts?.overheat,emberGraveIds:opts?.emberGraveIds,timeMode:opts?.timeMode,
      });
    },
    cancelTimeCastPicker:()=>set({timeCastPicker:null}),
    cancelEmberChoice: () => set({emberChoice:null}),
    confirmEmberChoice: (value) => {
      const {emberChoice:choice,gameState,isAnimating}=get();
      if(!choice||!gameState||isAnimating||!isPlayerPriority(gameState))return;
      if(choice.kind==='COMMAND'){
        if(typeof value!=='number'||!Number.isInteger(value)||value<1||value>3||
          !canActivateAbility(gameState,'player','MINION',choice.instanceId,choice.abilityId,value).valid)return;
        set({emberChoice:null});
        executePlayerAction({type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'MINION',
          instanceId:choice.instanceId,abilityId:choice.abilityId,xValue:value});
        return;
      }
      if(choice.kind==='OVERHEAT'&&(typeof value==='boolean'||value==='FLAME')){
        const cost=getCardDef(choice.cardId).emberOverheat??0;
        const player=gameState.players.player;
        if(value&&(!cost||player.hand.find(c=>c.instanceId===choice.instanceId)?.soulHarvestSpent||(value==='FLAME'?(choice.cardId==='gbr-v2-red-073'||player.resources.RED<cost):player.hero.hp<=cost)))return;
        set({emberChoice:null});
        get().playCard(choice.instanceId,{...choice.opts,overheat:value});
      }else if(choice.kind==='GRAVE'&&Array.isArray(value)){
        if(new Set(value).size!==value.length||value.length>5||
          !canPlayCard(gameState,'player',choice.instanceId,choice.opts.xValue,choice.opts.slotIndex,value).valid)return;
        set({emberChoice:null});
        get().playCard(choice.instanceId,{...choice.opts,emberGraveIds:value});
      }
    },

    cancelCastModePicker: () => set({ castModePicker: null }),
    cancelMultiTargetPicker: () => set({ multiTargetPicker: null }),

    resolveBoardKeepChoice: (instanceIds) => {
      const {gameState, isAnimating} = get();
      if (isAnimating || gameState?.pendingBoardKeepChoice?.playerId !== 'player') return;
      executePlayerAction({type: 'RESOLVE_BOARD_KEEP_CHOICE', playerId: 'player', instanceIds});
    },

    resolveDrawHandChoice: (instanceId) => {
      const { gameState, isAnimating } = get();
      if (Array.isArray(instanceId)) {
        if (!gameState || isAnimating ||
          !(validEndTurnDiscardChoice(gameState, 'player', instanceId) ||
            validGrayDragonEyesChoice(gameState, 'player', instanceId) || validMidasHandChoice(gameState,'player',instanceId) ||
            !!gameState.pendingDrawHandChoice&&isEdenHandChoice(gameState.pendingDrawHandChoice.destination)&&validEdenHandChoice(gameState,'player',gameState.pendingDrawHandChoice.destination,instanceId))) return;
        sfx.play('click');
        executePlayerAction({type:'RESOLVE_DRAW_HAND_CHOICE',playerId:'player',
          instanceId:instanceId[0]??'',instanceIds:instanceId});
        return;
      }
      if (
        !gameState ||
        gameState.phase !== 'PLAYING' ||
        isAnimating ||
        gameState.pendingDrawHandChoice?.playerId !== 'player' ||
        !(gameState.pendingDrawHandChoice.destination==='HOUSEKEEPER_BOTTOM'
          ? gameState.players.player.deck.slice(0,3)
          : gameState.players.player.hand).some((card) => card.instanceId === instanceId)
      ) return;

      sfx.play('click');
      executePlayerAction({ type: 'RESOLVE_DRAW_HAND_CHOICE', playerId: 'player', instanceId });
    },

    selectHandCard: (instanceId, origin) => {
      const { gameState, isAnimating, pointerPos } = get();
      if (!gameState || !isPlayerPriority(gameState) || isAnimating) {
        return;
      }

      const check = canPlayCard(gameState, 'player', instanceId);
      if (!check.valid) return;

      const card = gameState.players.player.hand.find(
        (c) => c.instanceId === instanceId
      );
      if (!card) return;

      const cardDef = withInstanceManaCost(getCardDef(card.cardId), card, gameState, 'player');
      if (nextTimeCastPicker(cardDef.id,card.timeReturnX!==undefined)||card.timeReturnX!==undefined||cardDef.emberOverheat || cardDef.id==='dec13-ember-011' || cardDef.multiCreatureTargets || cardDef.w7CastModes || cardDef.cleanseModes || cardDef.salvageSpell || cardDef.boardSlotPair) return get().playCard(instanceId);

      if (cardDef.manaCost.hasX) {
        const maxX = cardDef.xMustUseAllOf ? Math.min(40,gameState.players.player.manaPool[cardDef.xMustUseAllOf]) : computeMaxXForCost(gameState, 'player', cardDef, cardDef.manaCost);
        sfx.play('click');
        set({
          hoveredCard: null,
          ...(origin ? { pointerPos: origin } : {}),
          interaction: { mode: 'IDLE' },
          xPicker: {
            mode: 'PLAY_CARD',
            cardId: cardDef.id,
            instanceId,
            maxX,
          },
        });
        return;
      }

      if (check.requiresTarget) {
        const validTargets = getValidTargetsForCard(gameState, 'player', instanceId);
        if (validTargets.length > 0) {
          const isCreature = cardDef.type === 'CREATURE';
          const freeSlot = isCreature
            ? chooseFreeBoardSlot(gameState.players.player)
            : undefined;
          sfx.play('click');
          set({
            hoveredCard: null,
            ...(origin ? { pointerPos: origin } : {}),
            interaction: {
              mode: 'CARD_TARGET',
              instanceId,
              cardId: card.cardId,
              validTargets,
              origin: origin ?? pointerPos,
              isPlacedPreview: isCreature,
              pendingBoardIndex: freeSlot,
            },
          });
          return;
        }
      }

      executePlayerAction({
        type: 'PLAY_CARD',
        playerId: 'player',
        instanceId,
      });
    },

    playCardToBoard: (instanceId, boardIndex, target) => {
      const { gameState, isAnimating, pointerPos } = get();
      if (!gameState || !isPlayerPriority(gameState) || isAnimating) {
        return;
      }

      const check = canPlayCard(gameState, 'player', instanceId, undefined, boardIndex);
      if (!check.valid) return;

      const card = gameState.players.player.hand.find(
        (c) => c.instanceId === instanceId
      );
      if (!card) return;

      const cardDef = withInstanceManaCost(getCardDef(card.cardId), card, gameState, 'player');
      if (nextTimeCastPicker(cardDef.id,card.timeReturnX!==undefined)||card.timeReturnX!==undefined||cardDef.emberOverheat || cardDef.id==='dec13-ember-011' || cardDef.multiCreatureTargets || cardDef.w7CastModes || cardDef.cleanseModes || cardDef.salvageSpell || cardDef.boardSlotPair) return get().playCard(instanceId, { slotIndex: boardIndex,target });
      if (cardDef.manaCost.hasX) {
        const maxX = cardDef.xMustUseAllOf ? Math.min(40,gameState.players.player.manaPool[cardDef.xMustUseAllOf]) : computeMaxXForCost(gameState, 'player', cardDef, cardDef.manaCost);
        sfx.play('click');
        set({
          hoveredCard: null,
          interaction: { mode: 'IDLE' },
          xPicker: {
            mode: 'PLAY_CARD',
            cardId: cardDef.id,
            instanceId,
            maxX,
            slotIndex: boardIndex,
            target,
          },
        });
        return;
      }

      if (check.requiresTarget) {
        const validTargets = getValidTargetsForCard(gameState, 'player', instanceId);
        if (target && isTargetInList(target, validTargets)) {
          executePlayerAction({
            type: 'PLAY_CARD',
            playerId: 'player',
            instanceId,
            boardIndex,
            slotIndex: boardIndex,
            target,
          });
          return;
        }

        if (validTargets.length > 0) {
          const isCreature = cardDef.type === 'CREATURE';
          const fallbackSlot = isCreature
            ? chooseFreeBoardSlot(gameState.players.player, boardIndex)
            : undefined;
          sfx.play('click');
          set({
            hoveredCard: null,
            interaction: {
              mode: 'CARD_TARGET',
              instanceId,
              cardId: card.cardId,
              validTargets,
              origin: pointerPos,
              pendingBoardIndex: boardIndex ?? fallbackSlot,
              pendingSlotIndex: boardIndex,
              isPlacedPreview: isCreature,
            },
          });
          return;
        }
      }

      executePlayerAction({
        type: 'PLAY_CARD',
        playerId: 'player',
        instanceId,
        boardIndex,
        slotIndex: boardIndex,
      });
    },

    startSlotPlacement: (instanceId, origin, blockedSlot) => {
      const { gameState, isAnimating, pointerPos } = get();
      if (!gameState || !isPlayerPriority(gameState) || isAnimating) return;

      const check = canPlayCard(gameState, 'player', instanceId);
      if (!check.valid) return;

      const card = gameState.players.player.hand.find(
        (c) => c.instanceId === instanceId
      );
      if (!card) return;

      const cardDef = getCardDef(card.cardId);
      if (cardDef.type !== 'CREATURE') {
        get().selectHandCard(instanceId, origin);
        return;
      }

      const validSlots = Array.from({length:gameState.players.player.board.length}, (_, i) => i)
        .filter(i => canPlayCard(gameState,'player',instanceId,undefined,i).valid);
      if (validSlots.length === 0) return;

      sfx.play('click');
      set({
        hoveredCard: null,
        ...(origin ? { pointerPos: origin } : {}),
        interaction: {
          mode: 'SLOT_PICK',
          instanceId,
          cardId: cardDef.id,
          slotKind: 'CREATURE',
          validSlots,
          blockedSlot,
          origin: origin ?? pointerPos,
        },
      });
    },

    commitSlotPlacement: (slotIndex) => {
      const { gameState, isAnimating, interaction } = get();
      if (!gameState || !isPlayerPriority(gameState) || isAnimating) return;

      if (interaction.mode === 'SLOT_PICK') {
        if (!interaction.validSlots.includes(slotIndex)) return;
        get().playCard(interaction.instanceId, {
          slotIndex,
          xValue: interaction.pendingXValue,
          target: interaction.pendingTarget,
        });
        return;
      }

      if (interaction.mode === 'CARD_TARGET') {
        const freeSlots = getFreeBoardSlots(gameState.players.player);
        if (!freeSlots.includes(slotIndex)) return;
        set({
          interaction: {
            ...interaction,
            pendingSlotIndex: slotIndex,
            pendingBoardIndex: slotIndex,
          },
        });
      }
    },

    openXPicker: (picker) => {
      set({
        hoveredCard: null,
        xPicker: picker,
      });
    },

    confirmXPicker: (xValue) => {
      const { xPicker, gameState, isAnimating, pointerPos } = get();
      if (!xPicker || !gameState || isAnimating || !isPlayerPriority(gameState)) {
        return;
      }

      const clampedX = Math.max(0, Math.min(xPicker.maxX, Math.floor(xValue)));
      set({ xPicker: null });

      if (xPicker.mode === 'ABILITY_PAYMENT' && xPicker.sourceKind && xPicker.abilityId) {
        const paymentMode = getCardDef(xPicker.cardId).activatedAbility?.paymentOptions?.[xValue]?.mode;
        if (!paymentMode || !canActivateAbility(gameState,'player',xPicker.sourceKind,xPicker.instanceId,xPicker.abilityId,0,paymentMode).valid) return;
        sfx.play('click');
        executePlayerAction({type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:xPicker.sourceKind,
          instanceId:xPicker.instanceId,abilityId:xPicker.abilityId,paymentMode});
        return;
      }

      if (xPicker.mode === 'PLAY_CARD') {
        const check = canPlayCard(
          gameState,
          'player',
          xPicker.instanceId,
          clampedX,
          xPicker.slotIndex
        );
        if (!check.valid) return;

        const cardDef = getCardDef(xPicker.cardId);
        if (cardDef.multiCreatureTargets || cardDef.cleanseModes || cardDef.salvageSpell || cardDef.boardSlotPair) return get().playCard(xPicker.instanceId, {
          slotIndex: xPicker.slotIndex, xValue: clampedX,
        });
        if (check.requiresTarget) {
          const validTargets = getValidTargetsForCard(
            gameState,
            'player',
            xPicker.instanceId
          );
          if (xPicker.target && isTargetInList(xPicker.target, validTargets)) {
            executePlayerAction({
              type: 'PLAY_CARD',
              playerId: 'player',
              instanceId: xPicker.instanceId,
              slotIndex: xPicker.slotIndex,
              boardIndex: xPicker.slotIndex,
              xValue: clampedX,
              target: xPicker.target,
            });
            return;
          }
          if (validTargets.length > 0) {
            const isCreature = cardDef.type === 'CREATURE';
            const fallbackSlot = isCreature
              ? chooseFreeBoardSlot(gameState.players.player, xPicker.slotIndex)
              : undefined;
            sfx.play('click');
            set({
              interaction: {
                mode: 'CARD_TARGET',
                instanceId: xPicker.instanceId,
                cardId: xPicker.cardId,
                validTargets,
                origin: pointerPos,
                pendingBoardIndex: xPicker.slotIndex ?? fallbackSlot,
                pendingSlotIndex: xPicker.slotIndex,
                pendingXValue: clampedX,
                isPlacedPreview: isCreature,
              },
            });
            return;
          }
        }

        executePlayerAction({
          type: 'PLAY_CARD',
          playerId: 'player',
          instanceId: xPicker.instanceId,
          slotIndex: xPicker.slotIndex,
          boardIndex: xPicker.slotIndex,
          xValue: clampedX,
        });
        return;
      }

      if (xPicker.mode === 'ACTIVATE_ABILITY' && xPicker.sourceKind && xPicker.abilityId) {
        const check = canActivateAbility(
          gameState,
          'player',
          xPicker.sourceKind,
          xPicker.instanceId,
          xPicker.abilityId,
          clampedX
        );
        if (!check.valid) return;

        const cardDef = getCardDef(xPicker.cardId);
        const ability = cardDef.activatedAbility;
        if (!ability) return;

        if (check.requiresTarget) {
          const validTargets = getValidAbilityTargets(gameState, 'player', ability, xPicker.instanceId).filter(t=>cardDef.id!=='w7-white-030'||(t.kind==='MINION'&&(findMinionOnAnyBoard(gameState,t.instanceId)?.w7Sin??0)>=clampedX));
          if (xPicker.target && isTargetInList(xPicker.target, validTargets)) {
            executePlayerAction({
              type: 'ACTIVATE_ABILITY',
              playerId: 'player',
              sourceKind: xPicker.sourceKind,
              instanceId: xPicker.instanceId,
              abilityId: xPicker.abilityId,
              xValue: clampedX,
              target: xPicker.target,
            });
            return;
          }
          if (validTargets.length > 0) {
            sfx.play('click');
            set({
              interaction: {
                mode: 'ABILITY_TARGET',
                sourceKind: xPicker.sourceKind,
                instanceId: xPicker.instanceId,
                cardId: xPicker.cardId,
                abilityId: xPicker.abilityId,
                validTargets,
                origin: pointerPos,
                pendingXValue: clampedX,
              },
            });
            return;
          }
        }

        executePlayerAction({
          type: 'ACTIVATE_ABILITY',
          playerId: 'player',
          sourceKind: xPicker.sourceKind,
          instanceId: xPicker.instanceId,
          abilityId: xPicker.abilityId,
          xValue: clampedX,
        });
      }
    },

    cancelXPicker: () => {
      set({ xPicker: null });
    },

    activateAbility: (sourceKind, instanceId, abilityId, origin) => {
      const { gameState, isAnimating, pointerPos } = get();
      if (!gameState || !isPlayerPriority(gameState) || isAnimating) {
        return;
      }

      const check = canActivateAbility(
        gameState,
        'player',
        sourceKind,
        instanceId,
        abilityId,
        0
      );
      if (!check.valid) return;

      const source =
        sourceKind === 'MINION'
          ? findMinionOnAnyBoard(gameState, instanceId)
          : findFieldOnAnyBoard(gameState, instanceId);
      if (!source) return;

      const cardDef = getCardDef(source.cardId);
      const ability = [cardDef.activatedAbility,cardDef.secondaryActivatedAbility].find(a=>a?.id===abilityId);
      if (!ability) return;

      if (cardDef.id==='dec13-ember-014') {
        set({hoveredCard:null,inspectedCard:null,interaction:{mode:'IDLE'},
          emberChoice:{kind:'COMMAND',cardId:cardDef.id,instanceId,abilityId}});
        return;
      }
      if (cardDef.whiteAurelia || cardDef.id==='dec11-blue-038'||cardDef.id==='w7-white-030'||w7MichaelChoiceNeeded(gameState,'player',cardDef,true)) {
        sfx.play('click');
        set({hoveredCard:null,interaction:{mode:'IDLE'},xPicker:{mode:'ACTIVATE_ABILITY',cardId:cardDef.id,instanceId,sourceKind,abilityId,maxX:cardDef.id==="w7-white-030"||cardDef.id==="w7-white-032"?3:cardDef.whiteAurelia?7:15}});
        return;
      }
      if (ability.paymentOptions) {
        sfx.play('click');
        set({hoveredCard:null,interaction:{mode:'IDLE'},xPicker:{mode:'ABILITY_PAYMENT',cardId:cardDef.id,
          instanceId,sourceKind,abilityId,maxX:ability.paymentOptions.length-1}});
        return;
      }

      if (ability.cost.hasX) {
        const affordableX = computeMaxXForCost(gameState, 'player', cardDef, ability.cost);
        const maxX = cardDef.id === 'gbr-v2-blue-087' ? Math.min(affordableX, 10 - (gameState.players.player.field?.gbrBlueReserve ?? 0)) : affordableX;
        sfx.play('click');
        set({
          hoveredCard: null,
          ...(origin ? { pointerPos: origin } : {}),
          interaction: { mode: 'IDLE' },
          xPicker: {
            mode: 'ACTIVATE_ABILITY',
            cardId: cardDef.id,
            instanceId,
            sourceKind,
            abilityId,
            maxX,
          },
        });
        return;
      }

      if (check.requiresTarget) {
        const validTargets = getValidAbilityTargets(gameState, 'player', ability, instanceId);
        if (validTargets.length > 0) {
          sfx.play('click');
          set({
            hoveredCard: null,
            ...(origin ? { pointerPos: origin } : {}),
            interaction: {
              mode: 'ABILITY_TARGET',
              sourceKind,
              instanceId,
              cardId: cardDef.id,
              abilityId,
              validTargets,
              origin: origin ?? pointerPos,
            },
          });
          return;
        }
      }

      sfx.play('click');
      executePlayerAction({
        type: 'ACTIVATE_ABILITY',
        playerId: 'player',
        sourceKind,
        instanceId,
        abilityId,
      });
    },

    useGraveyardResource: (color, opts) => {
      const { gameState, isAnimating, pointerPos } = get();
      if (!gameState || !isPlayerPriority(gameState) || isAnimating) {
        return;
      }

      const check = canUseGraveyardResource(gameState, 'player', color);
      if (!check.valid) return;

      if (check.requiresTarget) {
        const validTargets = getValidGraveyardResourceTargets(gameState, 'player', color);
        if (opts?.target && isTargetInList(opts.target, validTargets)) {
          sfx.play('click');
          executePlayerAction({
            type: 'USE_GRAVEYARD_RESOURCE',
            playerId: 'player',
            color,
            target: opts.target,
          });
          return;
        }
        if (validTargets.length > 0) {
          sfx.play('click');
          set({
            hoveredCard: null,
            ...(opts?.origin ? { pointerPos: opts.origin } : {}),
            interaction: {
              mode: 'RESOURCE_TARGET',
              color,
              validTargets,
              origin: opts?.origin ?? pointerPos,
            },
          });
        }
        return;
      }

      sfx.play('click');
      executePlayerAction({
        type: 'USE_GRAVEYARD_RESOURCE',
        playerId: 'player',
        color,
      });
    },

    tickClock: (deltaMs) => {
      const { gameMode, gameState, isAnimating } = get();
      if (gameMode === 'ONLINE' || !gameState || gameState.phase !== 'PLAYING' || isAnimating) {
        return;
      }
      if (!Number.isFinite(deltaMs) || deltaMs <= 0) return;

      const result = dispatchAction(gameState, { type: 'TICK_CLOCK', deltaMs });
      const onlyClockUpdate =
        gameState.pendingBoardKeepChoice?.playerId === result.state.pendingBoardKeepChoice?.playerId &&
        result.events.length <= 1 &&
        result.events.every((e) => e.type === 'CLOCK_UPDATED');

      if (onlyClockUpdate) {
        clockTickOrigin.set(result.state, gameplayOriginOf(gameState));
        set((state) => ({
          gameState: result.state,
          displayState: state.displayState
            ? {
                ...state.displayState,
                clock: {
                  remainingMs: { ...result.state.clock.remainingMs },
                  ...(result.state.clock.ownerTurnElapsedMs && {
                    ownerTurnElapsedMs: { ...result.state.clock.ownerTurnElapsedMs },
                  }),
                  turnRemainingMs: result.state.clock.turnRemainingMs,
                  activeClockPlayer: result.state.clock.activeClockPlayer,
                },
                players: {
                  player: {
                    ...state.displayState.players.player,
                    hero: {
                      ...state.displayState.players.player.hero,
                      statuses: { ...result.state.players.player.hero.statuses },
                    },
                    board: state.displayState.players.player.board.map((m, idx) =>
                      m && result.state.players.player.board[idx]
                        ? { ...m, statuses: { ...result.state.players.player.board[idx]!.statuses } }
                        : m
                    ),
                  },
                  ai: {
                    ...state.displayState.players.ai,
                    hero: {
                      ...state.displayState.players.ai.hero,
                      statuses: { ...result.state.players.ai.hero.statuses },
                    },
                    board: state.displayState.players.ai.board.map((m, idx) =>
                      m && result.state.players.ai.board[idx]
                        ? { ...m, statuses: { ...result.state.players.ai.board[idx]!.statuses } }
                        : m
                    ),
                  },
                },
              }
            : result.state,
        }));
        return;
      }

      commitPlayerTransition(gameState, result.state, result.events);
    },

    enterCombat: () => {
      const { gameState, isAnimating } = get();
      if (
        !gameState ||
        gameState.phase !== 'PLAYING' ||
        gameState.activePlayer !== 'player' ||
        gameState.turnStep !== 'MAIN_1' ||
        isAnimating
      ) {
        return;
      }

      sfx.play('click');
      executePlayerAction({
        type: 'ENTER_COMBAT',
        playerId: 'player',
      });
    },

    toggleAttacker: (attackerInstanceId) => {
      const { gameState, isAnimating } = get();
      if (
        !gameState ||
        gameState.phase !== 'PLAYING' ||
        gameState.activePlayer !== 'player' ||
        gameState.turnStep !== 'DECLARE_ATTACKERS' ||
        isAnimating
      ) {
        return;
      }

      const check = canAttackCreature(gameState, 'player', attackerInstanceId);
      if (!check.valid) return;

      sfx.play('click');
      executePlayerAction({
        type: 'TOGGLE_ATTACKER',
        playerId: 'player',
        instanceId: attackerInstanceId,
      });
    },

    attackWithAll: () => {
      const { gameState, isAnimating } = get();
      if (
        !gameState ||
        gameState.phase !== 'PLAYING' ||
        gameState.activePlayer !== 'player' ||
        isAnimating
      ) {
        return;
      }

      const readyIds = gameState.players.player.board
        .filter(
          (m): m is MinionInstance =>
            m !== null && canAttackCreature(gameState, 'player', m.instanceId).valid
        )
        .map((m) => m.instanceId);

      if (gameState.turnStep === 'MAIN_1') {
        if (readyIds.length === 0) return;
        sfx.play('click');
        if (get().gameMode === 'ONLINE') {
          onlineClient.send({
            type: 'ACTION',
            action: { type: 'ENTER_COMBAT', playerId: 'player' },
          });
          onlineClient.send({
            type: 'ACTION',
            action: {
              type: 'CONFIRM_ATTACKERS',
              playerId: 'player',
              attackerInstanceIds: readyIds,
            },
          });
          return;
        }
        const entered = dispatchAction(gameState, {
          type: 'ENTER_COMBAT',
          playerId: 'player',
        });
        const confirmed = dispatchAction(entered.state, {
          type: 'CONFIRM_ATTACKERS',
          playerId: 'player',
          attackerInstanceIds: readyIds,
        });
        commitPlayerTransition(gameState, confirmed.state, [
          ...entered.events,
          ...confirmed.events,
        ]);
        return;
      }

      if (gameState.turnStep === 'DECLARE_ATTACKERS') {
        sfx.play('click');
        executePlayerAction({
          type: 'CONFIRM_ATTACKERS',
          playerId: 'player',
          attackerInstanceIds: readyIds,
        });
      }
    },

    confirmAttackers: () => {
      const { gameState, isAnimating } = get();
      if (
        !gameState ||
        gameState.phase !== 'PLAYING' ||
        gameState.activePlayer !== 'player' ||
        gameState.turnStep !== 'DECLARE_ATTACKERS' ||
        isAnimating
      ) {
        return;
      }

      sfx.play('click');
      executePlayerAction({
        type: 'CONFIRM_ATTACKERS',
        playerId: 'player',
      });
    },

    selectBlocker: (blockerInstanceId, origin) => {
      const { gameState, isAnimating, pointerPos } = get();
      if (
        !gameState ||
        gameState.phase !== 'PLAYING' ||
        gameState.turnStep !== 'DECLARE_BLOCKERS' ||
        gameState.combat?.defendingPlayer !== 'player' ||
        isAnimating
      ) {
        return;
      }

      const validTargets = getValidBlockTargets(gameState, blockerInstanceId);
      if (validTargets.length === 0) return;

      sfx.play('click');
      set({
        hoveredCard: null,
        ...(origin ? { pointerPos: origin } : {}),
        interaction: {
          mode: 'BLOCK_TARGET',
          blockerInstanceId,
          validTargets,
          origin: origin ?? pointerPos,
        },
      });
    },

    assignBlocker: (blockerInstanceId, attackerInstanceId) => {
      const { gameState, isAnimating } = get();
      if (
        !gameState ||
        gameState.phase !== 'PLAYING' ||
        gameState.turnStep !== 'DECLARE_BLOCKERS' ||
        gameState.combat?.defendingPlayer !== 'player' ||
        isAnimating
      ) {
        return;
      }

      sfx.play('click');
      executePlayerAction({
        type: 'ASSIGN_BLOCKER',
        playerId: 'player',
        blockerInstanceId,
        attackerInstanceId,
      });
    },

    confirmBlockers: () => {
      const { gameState, isAnimating } = get();
      if (
        !gameState ||
        gameState.phase !== 'PLAYING' ||
        gameState.turnStep !== 'DECLARE_BLOCKERS' ||
        gameState.combat?.defendingPlayer !== 'player' ||
        isAnimating
      ) {
        return;
      }

      sfx.play('click');
      executePlayerAction({
        type: 'CONFIRM_BLOCKERS',
        playerId: 'player',
      });
    },

    passCombatTricks: () => {
      const { gameState, isAnimating } = get();
      if (
        !gameState ||
        gameState.phase !== 'PLAYING' ||
        gameState.turnStep !== 'COMBAT_TRICKS' ||
        gameState.combat?.priorityPlayer !== 'player' ||
        isAnimating
      ) {
        return;
      }

      sfx.play('click');
      executePlayerAction({
        type: 'PASS_COMBAT_TRICKS',
        playerId: 'player',
      });
    },

    commitTarget: (target, slotIndex) => {
      const { gameState, isAnimating, interaction } = get();
      if (
        !gameState ||
        !isPlayerPriority(gameState) ||
        isAnimating ||
        interaction.mode === 'IDLE' ||
        interaction.mode === 'SLOT_PICK'
      ) {
        return;
      }

      if (!isTargetInList(target, interaction.validTargets)) {
        return;
      }

      switch (interaction.mode) {
        case 'CARD_TARGET': {
          if (findCardDef(interaction.cardId)?.effects.some(e => e.type === 'MOVE_CREATURE_ADJACENT')) {
            get().playCard(interaction.instanceId, {target, xValue: interaction.pendingXValue});
            break;
          }
          const resolvedSlot =
            slotIndex ?? interaction.pendingSlotIndex ?? interaction.pendingBoardIndex;
          executePlayerAction({
            type: 'PLAY_CARD',
            playerId: 'player',
            instanceId: interaction.instanceId,
            boardIndex: resolvedSlot,
            slotIndex: resolvedSlot,
            xValue: interaction.pendingXValue,
            castMode:interaction.pendingCastMode,
            overheat:interaction.pendingOverheat,emberGraveIds:interaction.pendingEmberGraveIds,
            target,
          });
          break;
        }
        case 'ABILITY_TARGET':
          executePlayerAction({
            type: 'ACTIVATE_ABILITY',
            playerId: 'player',
            sourceKind: interaction.sourceKind,
            instanceId: interaction.instanceId,
            abilityId: interaction.abilityId,
            xValue: interaction.pendingXValue,
            target,
          });
          break;
        case 'RESOURCE_TARGET':
          executePlayerAction({
            type: 'USE_GRAVEYARD_RESOURCE',
            playerId: 'player',
            color: interaction.color,
            target,
          });
          break;
        case 'BLOCK_TARGET':
          if (target.kind === 'MINION') {
            executePlayerAction({
              type: 'ASSIGN_BLOCKER',
              playerId: 'player',
              blockerInstanceId: interaction.blockerInstanceId,
              attackerInstanceId: target.instanceId,
            });
          }
          break;
      }
    },

    cancelInteraction: () => {
      set({ interaction: { mode: 'IDLE' } });
    },

    openGraveyard: (playerId) => {
      set({ graveyardModalPlayer: playerId });
    },

    castSoulHarvest: (instanceId) => {
      const { gameState, isAnimating } = get();
      if (!gameState || isAnimating || !canCastSoulHarvest(gameState, 'player', instanceId)) return;
      sfx.play('click');
      executePlayerAction({type:'CAST_SOUL_HARVEST', playerId:'player', instanceId});
      set({graveyardModalPlayer:null});
    },

    closeGraveyard: () => {
      set({ graveyardModalPlayer: null });
    },

    sendEmote: (text) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      if (get().gameMode === 'ONLINE') {
        onlineClient.send({ type: 'EMOTE', text: trimmed });
        return;
      }
      const sessionId = activeSessionId;
      triggerEmote('player', trimmed, sessionId, true);

      const { gameState } = get();
      if (gameState && gameState.phase === 'PLAYING') {
        const reply =
          trimmed.toLowerCase().includes('good game') || trimmed.includes('เยี่ยม')
            ? 'Good Game!'
            : 'Nice!';
        scheduleTimeout(
          () => {
            if (get().screen !== 'GAME') return;
            triggerEmote('ai', reply, sessionId, false);
          },
          700,
          sessionId
        );
      }
    },

    endTurn: () => {
      const { gameState, isAnimating } = get();
      if (
        !gameState ||
        gameState.phase !== 'PLAYING' ||
        gameState.activePlayer !== 'player' ||
        (gameState.turnStep !== 'MAIN_1' && gameState.turnStep !== 'MAIN_2') ||
        isAnimating
      ) {
        return;
      }

      sfx.play('click');
      executePlayerAction({
        type: 'END_TURN',
        playerId: 'player',
      });
    },

    concede: () => {
      const current = get().gameState;
      if (!current || current.phase === 'GAME_OVER') return;

      if (get().gameMode === 'ONLINE') {
        set({
          interaction: { mode: 'IDLE' },
          xPicker: null,
          timeCastPicker:null,
          emberChoice: null,
          castModePicker: null,
          multiTargetPicker: null,
          hoveredCard: null,
        });
        onlineClient.send({
          type: 'ACTION',
          action: { type: 'CONCEDE', playerId: 'player' },
        });
        return;
      }

      cancelSession();
      const result = dispatchAction(current, {
        type: 'CONCEDE',
        playerId: 'player',
      });
      const logs = buildLogEntries(result.events, current, result.state, false);
      settleLocalPve(result.state, result.events);
      sfx.play('defeat');
      set((state) => ({
        gameState: result.state,
        displayState: result.state,
        isAnimating: false,
        hoveredCard: null,
        actionLog: appendLogEntries(state.actionLog, logs),
        recapLog: appendRecap(state.recapLog, logs),
      }));
    },

    rematch: () => {
      if (get().gameMode === 'ONLINE') {
        get().requestRematch();
        return;
      }
      const { practiceCardId: practice, pveActiveNpcId } = get();
      if (pveActiveNpcId) {
        // A retry must reopen the Episode dialogue before changing into a match.
        get().returnToPveCampaign();
        return;
      }
      if (practice) get().startCardPractice(practice);
      else get().startMatch({ instantAnimations: instantAnimationsMode });
    },

    returnToLobby: () => {
      if (get().gameMode === 'ONLINE') {
        get().leaveOnlineMatch();
        return;
      }
      if (get().pveActiveNpcId) {
        get().returnToPveCampaign();
        return;
      }
      const practice = get().practiceCardId;
      terminateAiWorker();
      cancelSession();
      releaseIdleVfxMemory();
      set({
        screen: 'LOBBY',
        pveLastResult: null,
        practiceCardId: null,
        practiceReturnCardId: practice,
        gameState: null,
        displayState: null,
        actionLog: [],
        recapLog: [],
        hoveredCard: null,
        inspectedCard: null,
        xPicker: null,
        timeCastPicker:null,
        emberChoice: null,
        castModePicker: null,
        multiTargetPicker: null,
        graveyardModalPlayer: null,
        activeEmotes: { player: null, ai: null },
        turnSecondsLeft: DEFAULT_TURN_SECONDS,
      });
    },

    tickTurnTimer: () => {
      const { gameMode, gameState, settings, isAnimating, turnSecondsLeft } = get();
      if (gameMode === 'ONLINE') {
        if (!gameState || gameState.phase === 'GAME_OVER' || isAnimating) return;
        const nextSeconds = Math.max(0, turnSecondsLeft - 1);
        set({ turnSecondsLeft: nextSeconds });
        if (isPlayerPriority(gameState) && nextSeconds > 0 && nextSeconds <= 15) {
          sfx.play('rope_tick');
        }
        return;
      }

      if (get().practiceCardId || !settings.turnTimerEnabled) return;
      if (!gameState || !isPlayerPriority(gameState)) {
        return;
      }
      if (isAnimating) return;

      const nextSeconds = Math.max(0, turnSecondsLeft - 1);
      set({ turnSecondsLeft: nextSeconds });

      if (nextSeconds > 0 && nextSeconds <= 15) {
        sfx.play('rope_tick');
      }
      if (nextSeconds === 0) {
        if (gameState.pendingDrawHandChoice || gameState.pendingBoardKeepChoice) {
          const resolved = resolveMandatoryChoiceOnTimeout(gameState);
          if (
            resolved.state.phase !== 'PLAYING' ||
            !isPlayerPriority(resolved.state) ||
            resolved.state.pendingDrawHandChoice ||
            resolved.state.pendingBoardKeepChoice
          ) {
            commitPlayerTransition(gameState, resolved.state, resolved.events);
            return;
          }

          let timeoutAction: GameAction;
          switch (resolved.state.turnStep) {
            case 'MANA_PICK':
              timeoutAction = {
                type: 'PICK_TURN_MANA',
                playerId: 'player',
                color: chooseAutoPrimaryManaColor(resolved.state, 'player'),
              };
              break;
            case 'DECLARE_ATTACKERS':
              timeoutAction = { type: 'CONFIRM_ATTACKERS', playerId: 'player' };
              break;
            case 'DECLARE_BLOCKERS':
              timeoutAction = { type: 'CONFIRM_BLOCKERS', playerId: 'player' };
              break;
            case 'COMBAT_TRICKS':
              timeoutAction = { type: 'PASS_COMBAT_TRICKS', playerId: 'player' };
              break;
            default:
              timeoutAction = { type: 'END_TURN', playerId: 'player' };
              break;
          }
          const advanced = timeoutAction.type === 'END_TURN'
            ? endTurnOnTimeout(resolved.state, 'player')
            : dispatchAction(resolved.state, timeoutAction);
          commitPlayerTransition(gameState, advanced.state, [...resolved.events, ...advanced.events]);
          return;
        }
        switch (gameState.turnStep) {
          case 'MANA_PICK':
            get().pickTurnMana(chooseAutoPrimaryManaColor(gameState, 'player'));
            break;
          case 'DECLARE_ATTACKERS':
            get().confirmAttackers();
            break;
          case 'DECLARE_BLOCKERS':
            get().confirmBlockers();
            break;
          case 'COMBAT_TRICKS':
            get().passCombatTricks();
            break;
          default: {
            const advanced = endTurnOnTimeout(gameState, 'player');
            commitPlayerTransition(gameState, advanced.state, advanced.events);
            break;
          }
        }
      }
    },
  };
});
