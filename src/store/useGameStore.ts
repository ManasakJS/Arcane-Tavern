import { create } from 'zustand';
import {
  canAttackCreature,
  canPlayCard,
  computeAiMulligan,
  computeNextAiAction,
  createMatch,
  dispatchAction,
  findCardDef,
  getAllColors,
  getCardDef,
  getColorDef,
  getOpponentId,
  getValidBlockTargets,
  getValidTargetsForCard,
} from '@/engine';
import type {
  AiDifficulty,
  GameAction,
  GameEvent,
  GameState,
  ManaColor,
  MinionInstance,
  PlayerId,
  TargetRef,
} from '@/engine';
import { sfx } from '@/audio/sfx';
import {
  getBoardSideCenter,
  getTargetCenter,
  resolveCardVfxElement,
  vfxBus,
} from '@/vfx';
import type { FxQuality, VfxElement } from '@/vfx';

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
  kind: ActionLogKind;
}

export interface FloatingIndicator {
  id: string;
  target: TargetRef;
  amount: number;
  kind: 'damage' | 'heal';
}

export type InteractionState =
  | { mode: 'IDLE' }
  | {
      mode: 'CARD_TARGET';
      instanceId: string;
      cardId: string;
      validTargets: TargetRef[];
      origin: { x: number; y: number };
      pendingBoardIndex?: number;
      isPlacedPreview?: boolean;
    }
  | {
      mode: 'BLOCK_TARGET';
      blockerInstanceId: string;
      validTargets: TargetRef[];
      origin: { x: number; y: number };
    };

export interface GameSettings {
  muted: boolean;
  turnTimerEnabled: boolean;
  aiDifficulty: AiDifficulty;
  playerColor: ManaColor;
  aiColor: ManaColor | 'random';
  playerDeckId: string;
  aiDeckId: string;
  fxQuality: FxQuality;
}

export interface OpponentRevealState {
  id: string;
  cardId: string;
  manaSpent: number;
}

export interface BoardShakeState {
  id: string;
  intensity: 'light' | 'medium' | 'heavy';
}

export interface TurnBannerState {
  id: string;
  text: string;
  subtext: string;
  playerId: PlayerId;
}

export interface HoveredCardInfo {
  cardId: string;
  instanceId?: string;
  attack?: number;
  health?: number;
  maxHealth?: number;
}

export interface GameStoreState {
  screen: 'LOBBY' | 'GAME';
  gameState: GameState | null;
  displayState: GameState | null;
  isAnimating: boolean;
  activeEvent: GameEvent | null;
  attackingMinionId: string | null;
  attackTargetRef: TargetRef | null;
  damagedTargets: FloatingIndicator[];
  buffedMinionIds: string[];
  burnedCardAlert: { playerId: PlayerId; cardId: string; id: string } | null;
  aoePulseSide: PlayerId | 'ALL_ENEMIES' | null;
  boardShake: BoardShakeState | null;
  opponentRevealCard: OpponentRevealState | null;
  turnBanner: TurnBannerState | null;
  actionLog: ActionLogEntry[];
  interaction: InteractionState;
  pointerPos: { x: number; y: number };
  hoveredCard: HoveredCardInfo | null;
  settings: GameSettings;
  turnSecondsLeft: number;
  howToPlayOpen: boolean;

  updateSettings: (partial: Partial<GameSettings>) => void;
  setHowToPlayOpen: (open: boolean) => void;
  setHoveredCard: (card: HoveredCardInfo | null) => void;
  setPointerPos: (pos: { x: number; y: number }) => void;
  setInteractionOrigin: (origin: { x: number; y: number }) => void;
  setOpponentRevealPinned: (pinned: boolean) => void;
  startMatch: (options?: { instantAnimations?: boolean; seed?: number }) => void;
  confirmMulligan: (replaceInstanceIds: string[]) => void;
  selectHandCard: (instanceId: string, origin?: { x: number; y: number }) => void;
  playCardToBoard: (instanceId: string, boardIndex?: number, target?: TargetRef) => void;
  enterCombat: () => void;
  toggleAttacker: (attackerInstanceId: string) => void;
  attackWithAll: () => void;
  confirmAttackers: () => void;
  selectBlocker: (blockerInstanceId: string, origin?: { x: number; y: number }) => void;
  assignBlocker: (blockerInstanceId: string, attackerInstanceId: string | null) => void;
  confirmBlockers: () => void;
  passCombatTricks: () => void;
  commitTarget: (target: TargetRef) => void;
  cancelInteraction: () => void;
  endTurn: () => void;
  concede: () => void;
  rematch: () => void;
  returnToLobby: () => void;
  tickTurnTimer: () => void;
}

const DEFAULT_TURN_SECONDS = 60;
const MAX_LOG_ENTRIES = 120;
const AI_ACTION_DELAY_MS = 450;

let activeSessionId = 0;
let instantAnimationsMode = false;
let opponentRevealPinned = false;
let opponentRevealExpired = false;
let aoePulseSeq = 0;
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

export function isAiPriority(state: GameState): boolean {
  if (state.phase !== 'PLAYING') return false;
  if (state.turnStep === 'DECLARE_BLOCKERS') {
    return state.combat?.defendingPlayer === 'ai';
  }
  if (state.turnStep === 'COMBAT_TRICKS') {
    return state.combat?.priorityPlayer === 'ai';
  }
  return state.activePlayer === 'ai';
}

export function isPlayerPriority(state: GameState): boolean {
  if (state.phase !== 'PLAYING') return false;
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
    state.players.player.board.some((m) => m.instanceId === instanceId) ||
    state.players.ai.board.some((m) => m.instanceId === instanceId)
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

function actorLabel(playerId: PlayerId): string {
  return playerId === 'player' ? 'คุณ' : 'AI';
}

function findMinionOnAnyBoard(
  state: GameState | null,
  instanceId: string
): MinionInstance | undefined {
  if (!state) return undefined;
  return (
    state.players.player.board.find((m) => m.instanceId === instanceId) ??
    state.players.ai.board.find((m) => m.instanceId === instanceId)
  );
}

function findMinionName(state: GameState | null, instanceId: string): string {
  const found = findMinionOnAnyBoard(state, instanceId);
  if (found) {
    try {
      return getCardDef(found.cardId).name;
    } catch {
      return found.cardId;
    }
  }
  return 'ครีเจอร์';
}

function formatTargetLabel(state: GameState | null, target: TargetRef): string {
  if (target.kind === 'HERO') {
    return target.playerId === 'player' ? 'ผู้เล่น' : 'คู่ต่อสู้ (AI)';
  }
  return findMinionName(state, target.instanceId);
}

function safeCardName(cardId: string): { name: string; nameEn: string } {
  try {
    const def = getCardDef(cardId);
    return { name: def.name, nameEn: def.nameEn };
  } catch {
    return { name: cardId, nameEn: cardId };
  }
}

function buildLogEntries(
  events: GameEvent[],
  beforeState: GameState | null,
  afterState: GameState
): ActionLogEntry[] {
  const entries: ActionLogEntry[] = [];
  let currentTurn = afterState.turnNumber;

  for (const event of events) {
    switch (event.type) {
      case 'GAME_STARTED': {
        const pColor = getColorDef(event.playerColor).name;
        const aColor = getColorDef(event.aiColor).name;
        entries.push({
          id: `log_${event.id}`,
          turn: 0,
          playerId: event.firstPlayer,
          text: `เริ่มเกม [${pColor} vs ${aColor}] (${
            event.firstPlayer === 'player' ? 'คุณเล่นก่อน / First' : 'AI เล่นก่อน / AI First'
          })`,
          kind: 'system',
        });
        break;
      }
      case 'COIN_GRANTED': {
        entries.push({
          id: `log_${event.id}`,
          turn: currentTurn,
          playerId: event.playerId,
          text: event.burned
            ? `${actorLabel(event.playerId)} มือเต็ม เผา The Coin`
            : `${actorLabel(event.playerId)} ได้รับ The Coin`,
          kind: 'system',
        });
        break;
      }
      case 'TURN_STARTED': {
        currentTurn = event.turnNumber;
        entries.push({
          id: `log_${event.id}`,
          turn: event.turnNumber,
          playerId: event.activePlayer,
          text: `เทิร์น ${event.turnNumber}: ${
            event.activePlayer === 'player' ? 'เทิร์นของคุณ / Your Turn' : 'เทิร์นคู่ต่อสู้ / AI Turn'
          }`,
          kind: 'turn',
        });
        break;
      }
      case 'PHASE_CHANGED': {
        if (event.to === 'COMBAT_TRICKS' && event.from !== 'COMBAT_TRICKS') {
          entries.push({
            id: `log_${event.id}`,
            turn: event.turnNumber,
            playerId: event.priorityPlayer,
            text: `ช่วงร่าย Instant (${actorLabel(event.priorityPlayer)} ได้สิทธิ์)`,
            kind: 'combat',
          });
        }
        break;
      }
      case 'CARD_BURNED': {
        const card = safeCardName(event.cardId);
        entries.push({
          id: `log_${event.id}`,
          turn: currentTurn,
          playerId: event.playerId,
          text: `${actorLabel(event.playerId)} การ์ดล้นมือ! เผา ${card.name} (${card.nameEn})`,
          kind: 'system',
        });
        break;
      }
      case 'FATIGUE_DAMAGE': {
        entries.push({
          id: `log_${event.id}`,
          turn: currentTurn,
          playerId: event.playerId,
          text: `${actorLabel(event.playerId)} การ์ดหมด! โดน Fatigue -${event.amount} (เหลือ ${event.remainingHp} Life)`,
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
          text: `${actorLabel(event.playerId)} เล่น ${card.name} (${card.nameEn}) [${event.manaSpent} Mana]`,
          kind: 'card',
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
              ? `${actorLabel(event.attackingPlayer)} ประกาศโจมตีด้วยครีเจอร์ ${count} ตัว`
              : `${actorLabel(event.attackingPlayer)} ข้ามการโจมตี`,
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
              ? `${actorLabel(event.defendingPlayer)} ส่งครีเจอร์ ${totalBlockers} ตัวเข้าบล็อก`
              : `${actorLabel(event.defendingPlayer)} ไม่บล็อก (รับดาเมจเต็ม)`,
          kind: 'combat',
        });
        break;
      }
      case 'CREATURE_BOUNCED': {
        const card = safeCardName(event.cardId);
        entries.push({
          id: `log_${event.id}`,
          turn: currentTurn,
          playerId: event.ownerId,
          text: event.burned
            ? `${card.name} ถูกส่งกลับมือแต่มือเต็ม (เผาการ์ด)`
            : `${card.name} ถูกส่งกลับขึ้นมือ ${actorLabel(event.ownerId)}`,
          kind: 'card',
        });
        break;
      }
      case 'COMBAT_STRIKE': {
        const strikerOwner =
          findMinionOnAnyBoard(beforeState ?? afterState, event.attackerInstanceId)?.ownerId ??
          afterState.activePlayer;
        const attackerName = findMinionName(beforeState ?? afterState, event.attackerInstanceId);
        const targetLabel = formatTargetLabel(beforeState ?? afterState, event.target);
        const stepTag = event.step === 'FIRST_STRIKE' ? '[First Strike] ' : '';
        const trampleTag = event.isTrampleOverflow ? ' (Trample)' : '';
        entries.push({
          id: `log_${event.id}`,
          turn: currentTurn,
          playerId: strikerOwner,
          text: `${stepTag}${attackerName} โจมตี ${targetLabel} ${event.amount} ดาเมจ${trampleTag}`,
          kind: 'combat',
        });
        break;
      }
      case 'ATTACK_DECLARED': {
        const attackerName = findMinionName(beforeState ?? afterState, event.attackerInstanceId);
        const targetLabel = formatTargetLabel(beforeState ?? afterState, event.target);
        entries.push({
          id: `log_${event.id}`,
          turn: currentTurn,
          playerId: event.playerId,
          text: `${attackerName} โจมตี ${targetLabel}`,
          kind: 'combat',
        });
        break;
      }
      case 'DAMAGE_DEALT': {
        const targetLabel = formatTargetLabel(beforeState ?? afterState, event.target);
        entries.push({
          id: `log_${event.id}`,
          turn: currentTurn,
          playerId: event.sourcePlayerId,
          text: `${targetLabel} รับดาเมจ -${event.amount} (เหลือ ${event.remainingHp})`,
          kind: 'damage',
        });
        break;
      }
      case 'HEALING_DONE': {
        const targetLabel = formatTargetLabel(afterState, event.target);
        entries.push({
          id: `log_${event.id}`,
          turn: currentTurn,
          playerId: event.sourcePlayerId,
          text: `${targetLabel} ฟื้นฟู +${event.amount} Life (เป็น ${event.newHp})`,
          kind: 'heal',
        });
        break;
      }
      case 'MINION_BUFFED': {
        const minionName = findMinionName(afterState, event.targetInstanceId);
        const tempNote = event.temporary ? ' (จบเทิร์น)' : '';
        entries.push({
          id: `log_${event.id}`,
          turn: currentTurn,
          playerId: event.playerId,
          text: `${minionName} ได้รับบัฟ +${event.attackDelta}/+${event.healthDelta}${tempNote} (${event.newAttack}/${event.newHealth})`,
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
          text: `${card.name} (${actorLabel(event.ownerId)}) ถูกทำลาย`,
          kind: 'death',
        });
        break;
      }
      case 'END_OF_TURN_CLEANUP': {
        if (event.healedCount > 0 || event.clearedBuffCount > 0) {
          entries.push({
            id: `log_${event.id}`,
            turn: event.turnNumber,
            playerId: afterState.activePlayer,
            text: `จบเทิร์น: ครีเจอร์ฟื้นเลือดเต็ม (${event.healedCount}) / ล้างบัฟชั่วคราว (${event.clearedBuffCount})`,
            kind: 'system',
          });
        }
        break;
      }
      case 'GAME_OVER': {
        const winnerText =
          event.winner === 'PLAYER_WIN'
            ? 'คุณชนะ! / Victory'
            : event.winner === 'AI_WIN'
              ? 'พ่ายแพ้ / Defeat'
              : 'เสมอ / Draw';
        entries.push({
          id: `log_${event.id}`,
          turn: event.turnNumber,
          playerId: event.winner === 'AI_WIN' ? 'ai' : 'player',
          text: `จบเกม: ${winnerText}`,
          kind: 'system',
        });
        break;
      }
      default:
        break;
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

function clonePlayer(player: GameState['players'][PlayerId]): GameState['players'][PlayerId] {
  return {
    ...player,
    hero: { ...player.hero },
    deck: [...player.deck],
    hand: [...player.hand],
    board: player.board.map((m) => ({
      ...m,
      keywords: [...m.keywords],
      tempKeywords: [...m.tempKeywords],
    })),
  };
}

function cloneStateShallow(state: GameState): GameState {
  return {
    ...state,
    combat: cloneCombatState(state.combat),
    players: {
      player: clonePlayer(state.players.player),
      ai: clonePlayer(state.players.ai),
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
    case 'COIN_GRANTED': {
      if (!event.burned) {
        const p = next.players[event.playerId];
        if (!p.hand.some((c) => c.instanceId === event.instanceId)) {
          p.hand.push({ instanceId: event.instanceId, cardId: 'the_coin' });
        }
      }
      break;
    }
    case 'TURN_STARTED': {
      next.phase = 'PLAYING';
      next.activePlayer = event.activePlayer;
      next.turnNumber = event.turnNumber;
      next.turnStep = 'MAIN_1';
      next.combat = null;
      const activeP = next.players[event.activePlayer];
      activeP.board = activeP.board.map((m) => ({
        ...m,
        summoningSickness: false,
        tapped: false,
      }));
      if (event.turnNumber === 1) {
        next.players.player.hand = [...finalState.players.player.hand];
        next.players.player.deck = [...finalState.players.player.deck];
        next.players.ai.hand = [...finalState.players.ai.hand];
        next.players.ai.deck = [...finalState.players.ai.deck];
      }
      break;
    }
    case 'PHASE_CHANGED': {
      next.turnStep = event.to;
      if (event.to === 'MAIN_2' || event.to === 'MAIN_1') {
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
        (item) => item.instanceId === event.instanceId
      );
      if (m) {
        m.tapped = event.tapped;
      }
      break;
    }
    case 'CREATURE_BOUNCED': {
      const p = next.players[event.ownerId];
      p.board = p.board.filter((m) => m.instanceId !== event.instanceId);
      removeFromCombat(next.combat, event.instanceId);
      if (!event.burned && !p.hand.some((c) => c.instanceId === event.instanceId)) {
        p.hand.push({ instanceId: event.instanceId, cardId: event.cardId });
      }
      break;
    }
    case 'MANA_UPDATED': {
      const p = next.players[event.playerId];
      p.mana = event.mana;
      p.maxMana = event.maxMana;
      p.tempMana = event.tempMana;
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
    case 'CARD_BURNED': {
      const p = next.players[event.playerId];
      if (p.deck.length > 0) {
        p.deck = p.deck.slice(1);
      }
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
      if (!p.board.some((m) => m.instanceId === event.instanceId)) {
        const hasHaste =
          event.keywords.includes('HASTE') || event.keywords.includes('CHARGE');
        const summoned: MinionInstance = {
          instanceId: event.instanceId,
          cardId: event.cardId,
          ownerId: event.playerId,
          attack: event.attack,
          health: event.health,
          maxHealth: event.health,
          baseAttack: event.attack,
          baseHealth: event.health,
          keywords: [...event.keywords],
          tempAttackBonus: 0,
          tempHealthBonus: 0,
          tempKeywords: [],
          tapped: false,
          summoningSickness: !hasHaste,
        };
        const idx = Math.max(0, Math.min(event.boardIndex, p.board.length));
        p.board.splice(idx, 0, summoned);
      }
      break;
    }
    case 'DAMAGE_DEALT': {
      if (event.target.kind === 'HERO') {
        next.players[event.target.playerId].hero.hp = event.remainingHp;
      } else {
        const targetId = event.target.instanceId;
        const m = findMinionOnAnyBoard(next, targetId);
        if (m) {
          m.health = event.remainingHp;
        }
      }
      break;
    }
    case 'HEALING_DONE': {
      if (event.target.kind === 'HERO') {
        next.players[event.target.playerId].hero.hp = event.newHp;
      } else {
        const targetId = event.target.instanceId;
        const m = findMinionOnAnyBoard(next, targetId);
        if (m) {
          m.health = event.newHp;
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
      const p = next.players[event.ownerId];
      p.board = p.board.filter((m) => m.instanceId !== event.instanceId);
      removeFromCombat(next.combat, event.instanceId);
      break;
    }
    case 'END_OF_TURN_CLEANUP': {
      for (const pid of ['player', 'ai'] as const) {
        for (const m of next.players[pid].board) {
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
          m.health = m.maxHealth;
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

function getEventDurationMs(event: GameEvent): number {
  switch (event.type) {
    case 'COMBAT_STRIKE':
      return 210;
    case 'ATTACK_DECLARED':
      return 230;
    case 'DAMAGE_DEALT':
      return 200;
    case 'HEALING_DONE':
      return 200;
    case 'MINION_BUFFED':
      return 220;
    case 'MINION_SUMMONED':
      return 200;
    case 'SPELL_CAST':
      return 220;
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
      return 500;
    case 'CARD_BURNED':
      return 380;
    case 'FATIGUE_DAMAGE':
      return 300;
    case 'CARD_DRAWN':
      return 120;
    case 'COIN_GRANTED':
      return 220;
    case 'GAME_OVER':
      return 300;
    default:
      return 0;
  }
}

export const useGameStore = create<GameStoreState>((set, get) => {
  const cancelSession = () => {
    activeSessionId += 1;
    aoePulseSeq += 1;
    buffedMinionSeq.clear();
    opponentRevealPinned = false;
    opponentRevealExpired = false;
    clearAllPendingTimers();
    vfxBus.emit({ type: 'CLEAR_ALL' });
    set({
      isAnimating: false,
      activeEvent: null,
      attackingMinionId: null,
      attackTargetRef: null,
      damagedTargets: [],
      buffedMinionIds: [],
      burnedCardAlert: null,
      aoePulseSide: null,
      boardShake: null,
      opponentRevealCard: null,
      turnBanner: null,
      interaction: { mode: 'IDLE' },
    });
  };

  const triggerBoardShake = (
    eventId: string,
    intensity: 'light' | 'medium' | 'heavy',
    sessionId: number
  ): void => {
    const shakeId = `shake_${eventId}`;
    set({ boardShake: { id: shakeId, intensity } });
    scheduleTimeout(
      () => {
        set((state) =>
          state.boardShake?.id === shakeId ? { boardShake: null } : {}
        );
      },
      260,
      sessionId
    );
  };

  const pushFloatingIndicator = (
    indicator: FloatingIndicator,
    sessionId: number
  ) => {
    set((state) => ({
      damagedTargets: [...state.damagedTargets, indicator],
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
    const newLogs = buildLogEntries(events, beforeState, finalState);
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
      boardShake: null,
      opponentRevealCard: null,
      turnBanner: null,
      hoveredCard: pruneHoveredCard(state.hoveredCard, finalState),
      actionLog: appendLogEntries(state.actionLog, newLogs),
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

    const newLogs = buildLogEntries(events, beforeState, finalState);

    set((state) => ({
      gameState: finalState,
      isAnimating: true,
      actionLog: appendLogEntries(state.actionLog, newLogs),
    }));

    let visualState = get().displayState ?? beforeState;

    try {
      for (const event of events) {
        if (sessionId !== activeSessionId) return;

        const prevVisualState = visualState;
        const preTargetCenter =
          event.type === 'MINION_DIED' || event.type === 'CREATURE_BOUNCED'
            ? getTargetCenter({ kind: 'MINION', instanceId: event.instanceId })
            : null;

        visualState = applyVisualEventToDisplayState(visualState, event, finalState);

        set((state) => ({
          activeEvent: event,
          displayState: visualState,
          hoveredCard: pruneHoveredCard(state.hoveredCard, visualState),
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
                subtext: isPlayer ? 'Your Turn' : 'AI Turn',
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
          case 'COIN_GRANTED':
            sfx.play('coin');
            break;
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
            const summonedDef = findCardDef(event.cardId);
            if (summonedDef?.rarity === 'LEGENDARY') {
              sfx.play('legendary');
              const emitLegendaryVfx = () => {
                if (sessionId !== activeSessionId) return;
                const pos =
                  getTargetCenter({ kind: 'MINION', instanceId: event.instanceId }) ??
                  getBoardSideCenter(event.playerId);
                if (pos) {
                  vfxBus.emit({ type: 'BUFF_RING', at: pos, element: 'gold' });
                  vfxBus.emit({
                    type: 'IMPACT_BURST',
                    at: pos,
                    element: 'gold',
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
          case 'SPELL_CAST': {
            sfx.play('play_spell');
            const spellElement: VfxElement = resolveCardVfxElement(event.cardId);
            const casterCenter = getTargetCenter({ kind: 'HERO', playerId: event.playerId });

            if (event.target) {
              const targetCenter = getTargetCenter(event.target);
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
                } else {
                  vfxBus.emit({
                    type: 'PROJECTILE',
                    from: casterCenter,
                    to: targetCenter,
                    element: spellElement,
                    durationMs: 210,
                  });
                }
              }
            } else if (event.cardId === 'flame_sweep') {
              const targetSide = getOpponentId(event.playerId);
              const origin =
                casterCenter ??
                getBoardSideCenter(event.playerId) ?? {
                  x: typeof window !== 'undefined' ? window.innerWidth * 0.5 : 640,
                  y: event.playerId === 'player' ? 560 : 140,
                };
              vfxBus.emit({
                type: 'AOE_WAVE',
                origin,
                side: targetSide,
                element: 'fire',
              });
              for (const enemyMinion of prevVisualState.players[targetSide].board) {
                const mCenter = getTargetCenter({
                  kind: 'MINION',
                  instanceId: enemyMinion.instanceId,
                });
                if (mCenter) {
                  vfxBus.emit({
                    type: 'IMPACT_BURST',
                    at: mCenter,
                    element: 'fire',
                    intensity: 'medium',
                  });
                }
              }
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
            break;
          }
          case 'BATTLECRY_TRIGGERED': {
            const sourceCenter = getTargetCenter({
              kind: 'MINION',
              instanceId: event.sourceInstanceId,
            });
            const bcElement = resolveCardVfxElement(event.cardId);
            if (event.target) {
              const targetCenter = getTargetCenter(event.target);
              if (sourceCenter && targetCenter) {
                if (event.cardId === 'war_hornblower') {
                  vfxBus.emit({ type: 'BUFF_RING', at: targetCenter, element: 'gold' });
                } else {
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
            if (event.cardId === 'inferno_hellkite') {
              const origin =
                sourceCenter ??
                getBoardSideCenter(event.playerId) ?? {
                  x: typeof window !== 'undefined' ? window.innerWidth * 0.5 : 640,
                  y: event.playerId === 'player' ? 460 : 280,
                };
              vfxBus.emit({
                type: 'AOE_WAVE',
                origin,
                side: 'ALL_ENEMIES',
                element: 'fire',
              });
              triggerBoardShake(event.id, 'heavy', sessionId);
              const pulseSeq = ++aoePulseSeq;
              set({ aoePulseSide: 'ALL_ENEMIES' });
              scheduleTimeout(
                () => {
                  if (aoePulseSeq === pulseSeq) {
                    set({ aoePulseSide: null });
                  }
                },
                450,
                sessionId
              );
            } else if (event.cardId === 'leviathan_tempest') {
              const targetSide = getOpponentId(event.playerId);
              const origin =
                sourceCenter ??
                getBoardSideCenter(event.playerId) ?? {
                  x: typeof window !== 'undefined' ? window.innerWidth * 0.5 : 640,
                  y: event.playerId === 'player' ? 460 : 280,
                };
              vfxBus.emit({
                type: 'AOE_WAVE',
                origin,
                side: targetSide,
                element: 'frost',
              });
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
            sfx.play('attack');
            const attacker = findMinionOnAnyBoard(prevVisualState, event.attackerInstanceId);
            const card = attacker ? findCardDef(attacker.cardId) : undefined;
            const from = getTargetCenter({kind: 'MINION', instanceId: event.attackerInstanceId});
            const to = getTargetCenter(event.target);
            if (to) {
              const owner = attacker?.ownerId ?? ('playerId' in event ? event.playerId : undefined);
              vfxBus.emit({
                type: 'COLOR_STRIKE',
                color: card?.color ?? 'COLORLESS',
                damage: event.type === 'COMBAT_STRIKE' ? event.amount : (attacker?.attack ?? 1),
                from: from ?? {x: to.x, y: to.y + (owner === 'player' ? 45 : -45)},
                to,
              });
            }
            set({attackingMinionId: event.attackerInstanceId, attackTargetRef: event.target});
            break;
          }
          case 'DAMAGE_DEALT': {
            sfx.play('damage');
            const dmgAt = getTargetCenter(event.target);
            const dmgElement = resolveCardVfxElement(event.sourceCardId);
            const intensity: 'light' | 'medium' | 'heavy' =
              event.amount >= 5 ? 'heavy' : event.amount >= 3 ? 'medium' : 'light';
            if (dmgAt) {
              vfxBus.emit({
                type: 'IMPACT_BURST',
                at: dmgAt,
                element: dmgElement,
                intensity,
              });
            }
            triggerBoardShake(event.id, intensity, sessionId);
            pushFloatingIndicator(
              {
                id: `dmg_${event.id}`,
                target: event.target,
                amount: event.amount,
                kind: 'damage',
              },
              sessionId
            );
            break;
          }
          case 'HEALING_DONE': {
            sfx.play('heal');
            const healAt = getTargetCenter(event.target);
            if (healAt) {
              vfxBus.emit({
                type: 'HEAL_MOTES',
                at: healAt,
                count: Math.min(18, Math.max(8, event.amount * 3)),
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
          case 'MINION_BUFFED': {
            sfx.play('buff');
            const targetId = event.targetInstanceId;
            const buffAt = getTargetCenter({ kind: 'MINION', instanceId: targetId });
            if (buffAt) {
              vfxBus.emit({ type: 'BUFF_RING', at: buffAt, element: 'gold' });
            }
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
            break;
          }
          case 'GAME_OVER':
            sfx.play(event.winner === 'PLAYER_WIN' ? 'victory' : 'defeat');
            break;
          default:
            break;
        }

        const duration = getEventDurationMs(event);
        if (duration > 0) {
          const alive = await sleepForSession(duration, sessionId);
          if (!alive) return;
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
        }));
      }
    }
  };

  const buildSafeAiFallback = (state: GameState): GameAction => {
    switch (state.turnStep) {
      case 'DECLARE_BLOCKERS':
        return { type: 'CONFIRM_BLOCKERS', playerId: 'ai' };
      case 'COMBAT_TRICKS':
        return { type: 'PASS_COMBAT_TRICKS', playerId: 'ai' };
      case 'DECLARE_ATTACKERS':
        return { type: 'CONFIRM_ATTACKERS', playerId: 'ai' };
      default:
        return { type: 'END_TURN', playerId: 'ai' };
    }
  };

  const runAiTurnSync = (sessionId: number): void => {
    let current = get().gameState;
    let safety = 0;

    while (
      sessionId === activeSessionId &&
      current &&
      isAiPriority(current) &&
      safety < 60
    ) {
      safety += 1;
      const nextAction = computeNextAiAction(current, current.aiDifficulty);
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
      current = result.state;
      set((state) => ({
        gameState: current,
        displayState: current,
        isAnimating: false,
        hoveredCard: pruneHoveredCard(state.hoveredCard, current),
        actionLog: appendLogEntries(state.actionLog, addedLogs),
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
        current = fallbackResult.state;
        set((state) => ({
          gameState: current,
          displayState: current,
          isAnimating: false,
          hoveredCard: pruneHoveredCard(state.hoveredCard, current),
          actionLog: appendLogEntries(state.actionLog, addedLogs),
        }));
      } catch (fallbackErr) {
        console.error('[AI] Post-loop sync fallback failed:', fallbackErr);
      }
    }

    if (sessionId === activeSessionId && current && isPlayerPriority(current)) {
      set({ turnSecondsLeft: DEFAULT_TURN_SECONDS });
    }
  };

  const runAiTurn = async (sessionId: number): Promise<void> => {
    if (sessionId !== activeSessionId) return;

    if (instantAnimationsMode) {
      runAiTurnSync(sessionId);
      return;
    }

    let safety = 0;
    while (sessionId === activeSessionId && safety < 60) {
      safety += 1;
      const current = get().gameState;
      if (!current || !isAiPriority(current)) {
        break;
      }

      const alive = await sleepForSession(AI_ACTION_DELAY_MS, sessionId);
      if (!alive) return;

      const latest = get().gameState;
      if (!latest || !isAiPriority(latest)) {
        break;
      }

      const nextAction = computeNextAiAction(latest, latest.aiDifficulty);
      const actionToRun: GameAction = nextAction ?? buildSafeAiFallback(latest);

      let result: ReturnType<typeof dispatchAction>;
      try {
        result = dispatchAction(latest, actionToRun);
      } catch (err) {
        console.error('[AI] Action failed, falling back:', err);
        try {
          result = dispatchAction(latest, buildSafeAiFallback(latest));
        } catch (fallbackErr) {
          console.error('[AI] Fallback action failed:', fallbackErr);
          break;
        }
      }

      await runEventQueue(latest, result.state, result.events, sessionId);

      if (sessionId !== activeSessionId) return;

      if (isPlayerPriority(result.state)) {
        set({ turnSecondsLeft: DEFAULT_TURN_SECONDS });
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
        }
      } catch (fallbackErr) {
        console.error('[AI] Post-loop fallback failed:', fallbackErr);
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
      stepChanged &&
      (finalState.turnStep === 'DECLARE_BLOCKERS' ||
        finalState.turnStep === 'COMBAT_TRICKS' ||
        get().turnSecondsLeft <= 0);
    set({
      interaction: { mode: 'IDLE' },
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
      }
      return;
    }

    void runEventQueue(beforeState, finalState, events, sessionId).then(() => {
      if (sessionId !== activeSessionId) return;
      if (isAiPriority(finalState)) {
        void runAiTurn(sessionId);
      }
    });
  };

  const executePlayerAction = (action: GameAction): void => {
    const current = get().gameState;
    if (!current || get().isAnimating) return;

    const result = dispatchAction(current, action);
    commitPlayerTransition(current, result.state, result.events);
  };

  return {
    screen: 'LOBBY',
    gameState: null,
    displayState: null,
    isAnimating: false,
    activeEvent: null,
    attackingMinionId: null,
    attackTargetRef: null,
    damagedTargets: [],
    buffedMinionIds: [],
    burnedCardAlert: null,
    aoePulseSide: null,
    boardShake: null,
    opponentRevealCard: null,
    turnBanner: null,
    actionLog: [],
    interaction: { mode: 'IDLE' },
    pointerPos: { x: 0, y: 0 },
    hoveredCard: null,
    settings: {
      muted: false,
      turnTimerEnabled: false,
      aiDifficulty: 'normal',
      playerColor: 'RED',
      aiColor: 'random',
      playerDeckId: 'red_deck',
      aiDeckId: 'random',
      fxQuality: 'high',
    },
    turnSecondsLeft: DEFAULT_TURN_SECONDS,
    howToPlayOpen: false,

    updateSettings: (partial) => {
      if (partial.muted !== undefined) {
        sfx.setMuted(partial.muted);
      }
      set((state) => {
        const synced: Partial<GameSettings> = { ...partial };
        if (partial.playerColor && partial.playerDeckId === undefined) {
          synced.playerDeckId = getColorDef(partial.playerColor).starterDeckId;
        }
        if (partial.aiColor !== undefined && partial.aiDeckId === undefined) {
          synced.aiDeckId =
            partial.aiColor === 'random'
              ? 'random'
              : getColorDef(partial.aiColor).starterDeckId;
        }
        const nextSettings = { ...state.settings, ...synced };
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

    startMatch: (options) => {
      cancelSession();
      const sessionId = activeSessionId;
      instantAnimationsMode = Boolean(options?.instantAnimations);

      const { settings } = get();
      const playerColor = settings.playerColor;
      const playerDeckId = getColorDef(playerColor).starterDeckId;

      let resolvedAiColor: ManaColor;
      if (settings.aiColor === 'random') {
        const otherColors = getAllColors()
          .map((c) => c.id)
          .filter((id) => id !== playerColor);
        const idx =
          options?.seed !== undefined
            ? Math.abs(options.seed) % otherColors.length
            : Math.floor(Math.random() * otherColors.length);
        resolvedAiColor = otherColors[idx] ?? 'BLUE';
      } else {
        resolvedAiColor = settings.aiColor;
      }
      const aiDeckId = getColorDef(resolvedAiColor).starterDeckId;

      const { state, events } = createMatch({
        playerDeckId,
        aiDeckId,
        playerColor,
        aiColor: resolvedAiColor,
        aiDifficulty: settings.aiDifficulty,
        seed: options?.seed,
      });

      if (sessionId !== activeSessionId) return;

      set({
        screen: 'GAME',
        gameState: state,
        displayState: state,
        isAnimating: false,
        opponentRevealCard: null,
        actionLog: buildLogEntries(events, null, state),
        interaction: { mode: 'IDLE' },
        hoveredCard: null,
        turnSecondsLeft: DEFAULT_TURN_SECONDS,
      });
    },

    confirmMulligan: (replaceInstanceIds) => {
      const current = get().gameState;
      if (!current || current.phase !== 'MULLIGAN' || get().isAnimating) return;
      if (current.players.player.mulliganDone) return;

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
      });

      if (instantAnimationsMode) {
        commitInstantResult(current, finalState, combinedEvents);
        if (isAiPriority(finalState)) {
          runAiTurnSync(sessionId);
        }
        return;
      }

      void runEventQueue(current, finalState, combinedEvents, sessionId).then(() => {
        if (sessionId !== activeSessionId) return;
        if (isAiPriority(finalState)) {
          void runAiTurn(sessionId);
        }
      });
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

      if (check.requiresTarget) {
        const validTargets = getValidTargetsForCard(gameState, 'player', instanceId);
        if (validTargets.length > 0) {
          const cardDef = getCardDef(card.cardId);
          const isCreature = cardDef.type === 'CREATURE';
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
              pendingBoardIndex: isCreature
                ? gameState.players.player.board.length
                : undefined,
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

      const check = canPlayCard(gameState, 'player', instanceId);
      if (!check.valid) return;

      const card = gameState.players.player.hand.find(
        (c) => c.instanceId === instanceId
      );
      if (!card) return;

      if (check.requiresTarget) {
        const validTargets = getValidTargetsForCard(gameState, 'player', instanceId);
        if (target && isTargetInList(target, validTargets)) {
          executePlayerAction({
            type: 'PLAY_CARD',
            playerId: 'player',
            instanceId,
            boardIndex,
            target,
          });
          return;
        }

        if (validTargets.length > 0) {
          const cardDef = getCardDef(card.cardId);
          const isCreature = cardDef.type === 'CREATURE';
          sfx.play('click');
          set({
            hoveredCard: null,
            interaction: {
              mode: 'CARD_TARGET',
              instanceId,
              cardId: card.cardId,
              validTargets,
              origin: pointerPos,
              pendingBoardIndex: isCreature
                ? (boardIndex ?? gameState.players.player.board.length)
                : undefined,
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
      });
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
        .filter((m) => canAttackCreature(gameState, 'player', m.instanceId).valid)
        .map((m) => m.instanceId);

      if (gameState.turnStep === 'MAIN_1') {
        if (readyIds.length === 0) return;
        sfx.play('click');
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

    commitTarget: (target) => {
      const { gameState, isAnimating, interaction } = get();
      if (
        !gameState ||
        !isPlayerPriority(gameState) ||
        isAnimating ||
        interaction.mode === 'IDLE'
      ) {
        return;
      }

      if (!isTargetInList(target, interaction.validTargets)) {
        return;
      }

      switch (interaction.mode) {
        case 'CARD_TARGET':
          executePlayerAction({
            type: 'PLAY_CARD',
            playerId: 'player',
            instanceId: interaction.instanceId,
            boardIndex: interaction.pendingBoardIndex,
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

      cancelSession();
      const result = dispatchAction(current, {
        type: 'CONCEDE',
        playerId: 'player',
      });
      const logs = buildLogEntries(result.events, current, result.state);
      sfx.play('defeat');
      set((state) => ({
        gameState: result.state,
        displayState: result.state,
        isAnimating: false,
        hoveredCard: null,
        actionLog: appendLogEntries(state.actionLog, logs),
      }));
    },

    rematch: () => {
      get().startMatch({ instantAnimations: instantAnimationsMode });
    },

    returnToLobby: () => {
      cancelSession();
      set({
        screen: 'LOBBY',
        gameState: null,
        displayState: null,
        actionLog: [],
        hoveredCard: null,
        turnSecondsLeft: DEFAULT_TURN_SECONDS,
      });
    },

    tickTurnTimer: () => {
      const { gameState, settings, isAnimating, turnSecondsLeft } = get();
      if (!settings.turnTimerEnabled) return;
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
        switch (gameState.turnStep) {
          case 'DECLARE_ATTACKERS':
            get().confirmAttackers();
            break;
          case 'DECLARE_BLOCKERS':
            get().confirmBlockers();
            break;
          case 'COMBAT_TRICKS':
            get().passCombatTricks();
            break;
          default:
            get().endTurn();
            break;
        }
      }
    },
  };
});
