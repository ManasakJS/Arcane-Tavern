import type { GameEvent } from '../src/engine/events';
import type {
  AiDifficulty,
  BoardSlotPair,
  GameAction,
  GameState,
  Keyword,
  ManaColor,
  MatchClockState,
  PlayerId,
  SelectedCreatureRef,
  TargetRef,
} from '../src/engine/types';

export const HIDDEN_CARD_ID = 'hidden_card';

export interface OnlineDeckSubmission {
  deckId: string;
  deckName?: string;
  cardIds?: string[];
  colors?: ManaColor[];
}

export interface ProjectedEffectiveStats {
  attack: number;
  health: number;
  armor: number;
  keywords: Keyword[];
}

export interface ProjectedPlayableHandItem {
  instanceId: string;
  valid: boolean;
  reason?: string;
  effectiveCost?: number;
  requiresTarget: boolean;
  validTargets: TargetRef[];
  freeSlots: number[];
  castModes?: Array<{ status: string; amount: number | 'ALL' }>;
  hasX?: boolean;
  minX?: number;
  maxX?: number;
  multiTargetMin?: number;
  multiTargetMax?: number;
  multiTargetGroups?: SelectedCreatureRef[][];
  boardSlotPairs?: BoardSlotPair[];
  emberOverheatCost?: number;
  emberOverheatCanPayHp?: boolean;
  emberOverheatCanPayFlame?: boolean;
  emberGraveFuel?: Array<{ instanceId: string; cardId: string }>;
  timeCastMode?: 'WATCHER' | 'COIN' | 'TRAVEL' | 'PLEDGE';
  timeCastMin?: number;
  timeCastMax?: number;
  frostAvatarOptions?: number[];
  moveTargetSlots?: Record<string, number[]>;
  isFrostSwap?: boolean;
  xMustUseAll?: boolean;
  multiTargetAllowEmpty?: boolean;
  multiTargetOrdered?: boolean;
  multiTargetGroupsTruncated?: boolean;
  emberGraveFuelMinRequired?: number;
}

export interface ProjectedAbilityPaymentOption {
  mode: string;
  labelTh: string;
  labelEn: string;
  valid: boolean;
}

export interface ProjectedLeviathanOption {
  bit: number;
  cardId: string;
  nameTh: string;
  nameEn: string;
}

export interface ProjectedAureliaCrestOption {
  bit: number;
  isRestore: boolean;
  labelTh: string;
  labelEn: string;
  valid: boolean;
}

export interface ProjectedPlayableAbility {
  sourceKind: 'MINION' | 'FIELD';
  instanceId: string;
  abilityId: string;
  name: string;
  description: string;
  valid: boolean;
  requiresTarget: boolean;
  validTargets: TargetRef[];
  paymentModes?: string[];
  paymentOptions?: ProjectedAbilityPaymentOption[];
  hasX?: boolean;
  minX?: number;
  maxX?: number;
  emberCommandOptions?: Array<{ value: number; label: string; valid: boolean }>;
  leviathanOptions?: ProjectedLeviathanOption[];
  aureliaOptions?: ProjectedAureliaCrestOption[];
  aureliaValidMasks?: number[];
}

export interface ProjectedUsableResource {
  color: ManaColor;
  valid: boolean;
  requiresTarget: boolean;
  validTargets: TargetRef[];
  cost: number;
  usesLeft: number;
}

export interface ProjectedChoiceModeOption {
  id: string;
  labelTh: string;
  labelEn: string;
}

export interface ProjectedChoiceSlotOption {
  id: string;
  slotIndex: number;
  selectable: boolean;
  occupantCardId?: string;
  occupantName?: string;
}

export interface ProjectedChoiceCardItem {
  instanceId: string;
  cardId: string;
  slotIndex?: number;
  attack?: number;
  health?: number;
  maxHealth?: number;
  armor?: number;
  tag?: string;
}

export interface ProjectedBoardKeepChoiceSpec {
  sourceInstanceId: string;
  outcome: string;
  titleTh: string;
  titleEn: string;
  descriptionTh: string;
  descriptionEn: string;
  min: number;
  max: number;
  singleSelect: boolean;
  orderedSelection: boolean;
  midasSecondMove?: boolean;
  modeOptions: ProjectedChoiceModeOption[];
  slotOptions: ProjectedChoiceSlotOption[];
  cardCandidates: ProjectedChoiceCardItem[];
}

export interface ProjectedDrawHandChoiceSpec {
  sourceInstanceId: string;
  destination: string;
  titleTh: string;
  titleEn: string;
  descriptionTh: string;
  descriptionEn: string;
  min: number;
  max: number;
  multiSelect: boolean;
  cardCandidates: ProjectedChoiceCardItem[];
}

export interface ProjectedPlayOptions {
  actingSeat: PlayerId;
  playableHand: ProjectedPlayableHandItem[];
  playableAbilities: ProjectedPlayableAbility[];
  usableResources: ProjectedUsableResource[];
  attackableMinionIds: string[];
  blockOptions: Record<string, string[]>;
  manaPickColors: ManaColor[];
  hasPlayableInstant: boolean;
  effectiveBoardStats: Record<string, ProjectedEffectiveStats>;
  boardKeepChoice?: ProjectedBoardKeepChoiceSpec;
  drawHandChoice?: ProjectedDrawHandChoiceSpec;
}

export type ClientMessage =
  | { type: 'HELLO'; displayName: string; playerId?: string; idToken?: string }
  | {
      type: 'BOT_MATCH_START';
      displayName: string;
      deck: OnlineDeckSubmission;
      aiDeckId?: string;
      aiDifficulty?: AiDifficulty;
      turnTimerEnabled?: boolean;
    }
  | { type: 'PVE_MATCH_START'; displayName: string; npcId: string; deck: OnlineDeckSubmission }
  | { type: 'CARD_PRACTICE_START'; displayName: string; cardId: string }
  | { type: 'TUTORIAL_START'; displayName: string }
  | { type: 'TUTORIAL_ADVANCE'; lessonId: string }
  | { type: 'QUERY_PLAY_OPTIONS'; requestId: string }
  | { type: 'QUEUE_JOIN'; displayName: string; deck: OnlineDeckSubmission }
  | { type: 'QUEUE_LEAVE' }
  | { type: 'ROOM_CREATE'; displayName: string; deck: OnlineDeckSubmission }
  | { type: 'ROOM_JOIN'; roomCode: string; displayName: string; deck: OnlineDeckSubmission }
  | { type: 'RECONNECT'; sessionToken: string }
  | { type: 'ACTION'; action: GameAction }
  | { type: 'EMOTE'; text: string }
  | { type: 'REMATCH_REQUEST' }
  | { type: 'LEAVE_MATCH' }
  | { type: 'PING' };

export type ServerMessage =
  | { type: 'WELCOME'; clientId: string; onlineCount: number }
  | { type: 'LOBBY_STATS'; onlineCount: number; queueCount: number; activeMatches: number }
  | { type: 'QUEUE_STATUS'; inQueue: boolean; position: number; onlineCount: number }
  | { type: 'ROOM_CREATED'; roomCode: string; sessionToken: string }
  | {
      type: 'MATCH_START';
      matchId: string;
      roomCode?: string;
      sessionToken: string;
      seat: PlayerId;
      opponentName: string;
      state: GameState;
      events: GameEvent[];
      turnSecondsLeft: number;
      turnDurationSeconds: number;
    }
  | {
      type: 'STATE_UPDATE';
      matchId: string;
      state: GameState;
      events: GameEvent[];
      turnSecondsLeft: number;
      turnDurationSeconds: number;
    }
  | {
      type: 'TURN_TIMER_SYNC';
      turnSecondsLeft: number;
      turnDurationSeconds: number;
      clock: MatchClockState;
    }
  /** Private result sent only to the verified winning account. No hand identities. */
  | { type: 'PVP_REWARD'; matchId: string; amount: number; streak: number; timeBonus: number }
  | { type: 'MIDAS_PVP_GOLD'; matchId: string; amount: number }
  | { type: 'OPPONENT_DISCONNECTED'; graceSeconds: number }
  | { type: 'OPPONENT_RECONNECTED'; opponentName: string }
  | { type: 'EMOTE_RECEIVED'; from: 'opponent' | 'self'; text: string }
  | { type: 'REMATCH_STATE'; selfRequested: boolean; opponentRequested: boolean }
  | { type: 'MATCH_CLOSED'; reason: string }
  | { type: 'PLAY_OPTIONS_RESULT'; requestId: string; options: ProjectedPlayOptions }
  | {
      type: 'TUTORIAL_STEP';
      stepIndex: number;
      totalSteps: number;
      lessonId: string;
      control: string;
      title: string;
      titleEn: string;
      detail: string;
      detailEn: string;
      buttonLabel?: string;
      buttonLabelEn?: string;
      completed: boolean;
    }
  | { type: 'ERROR'; code: string; message: string }
  | { type: 'PONG' };
