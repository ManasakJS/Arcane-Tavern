import { create } from 'zustand';
import {
  canMinionAttack,
  canPlayCard,
  canUseHeroPower,
  computeAiMulligan,
  computeNextAiAction,
  createMatch,
  dispatchAction,
  findCardDef,
  getAllHeroClasses,
  getCardDef,
  getHeroClassDef,
  getOpponentId,
  getValidAttackTargets,
  getValidTargetsForCard,
  getValidTargetsForHeroPower,
} from '@/engine';
import type {
  AiDifficulty,
  GameAction,
  GameEvent,
  GameState,
  HeroClass,
  MinionInstance,
  PlayerId,
  TargetRef,
} from '@/engine';
import { sfx } from '@/audio/sfx';
import {
  getBoardSideCenter,
  getHeroPowerCenter,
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
  kind: 'damage' | 'heal' | 'armor';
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
      mode: 'ATTACK_TARGET';
      attackerInstanceId: string;
      validTargets: TargetRef[];
      origin: { x: number; y: number };
    }
  | {
      mode: 'HERO_POWER_TARGET';
      validTargets: TargetRef[];
      origin: { x: number; y: number };
    };

export interface GameSettings {
  muted: boolean;
  turnTimerEnabled: boolean;
  aiDifficulty: AiDifficulty;
  playerHeroClass: HeroClass;
  aiHeroClass: HeroClass | 'random';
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
  selectAttacker: (attackerInstanceId: string, origin?: { x: number; y: number }) => void;
  selectHeroPower: (origin?: { x: number; y: number }) => void;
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

function findMinionName(state: GameState | null, instanceId: string): string {
  if (!state) return 'มินเนียน';
  for (const pid of ['player', 'ai'] as const) {
    const found = state.players[pid].board.find((m) => m.instanceId === instanceId);
    if (found) {
      try {
        return getCardDef(found.cardId).name;
      } catch {
        return found.cardId;
      }
    }
  }
  return 'มินเนียน';
}

function formatTargetLabel(state: GameState | null, target: TargetRef): string {
  if (target.kind === 'HERO') {
    return target.playerId === 'player' ? 'ฮีโร่ของคุณ' : 'ฮีโร่ AI';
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
        entries.push({
          id: `log_${event.id}`,
          turn: 0,
          playerId: event.firstPlayer,
          text: `เริ่มเกม (${event.firstPlayer === 'player' ? 'คุณเล่นก่อน / First' : 'AI เล่นก่อน / AI First'})`,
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
        const absorbed = event.armorAbsorbed ?? 0;
        const armorNote = absorbed > 0 ? ` (ดูดซับเกราะ ${absorbed})` : '';
        entries.push({
          id: `log_${event.id}`,
          turn: currentTurn,
          playerId: event.playerId,
          text: `${actorLabel(event.playerId)} การ์ดหมด! โดน Fatigue -${event.amount}${armorNote} (เหลือ ${event.remainingHp} HP)`,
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
      case 'HERO_POWER_USED': {
        const hpName = getHeroClassDef(event.heroClass).heroPower.name;
        const targetLabel = event.target
          ? ` ใส่ ${formatTargetLabel(beforeState ?? afterState, event.target)}`
          : '';
        entries.push({
          id: `log_${event.id}`,
          turn: currentTurn,
          playerId: event.playerId,
          text: `${actorLabel(event.playerId)} ใช้ ${hpName}${targetLabel}`,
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
        const absorbed = event.armorAbsorbed ?? 0;
        const armorText =
          absorbed > 0
            ? ` (เกราะดูดซับ ${absorbed}, เหลือ ${event.remainingArmor ?? 0} เกราะ)`
            : '';
        entries.push({
          id: `log_${event.id}`,
          turn: currentTurn,
          playerId: event.sourcePlayerId,
          text: `${targetLabel} รับดาเมจ -${event.amount} (เหลือ ${event.remainingHp} HP)${armorText}`,
          kind: 'damage',
        });
        break;
      }
      case 'ARMOR_GAINED': {
        entries.push({
          id: `log_${event.id}`,
          turn: currentTurn,
          playerId: event.playerId,
          text: `${actorLabel(event.playerId)} ได้รับเกราะ +${event.amount} (รวม ${event.newArmor})`,
          kind: 'buff',
        });
        break;
      }
      case 'HEALING_DONE': {
        const targetLabel = formatTargetLabel(afterState, event.target);
        entries.push({
          id: `log_${event.id}`,
          turn: currentTurn,
          playerId: event.sourcePlayerId,
          text: `${targetLabel} ฟื้นฟู +${event.amount} HP (เป็น ${event.newHp} HP)`,
          kind: 'heal',
        });
        break;
      }
      case 'MINION_BUFFED': {
        const minionName = findMinionName(afterState, event.targetInstanceId);
        entries.push({
          id: `log_${event.id}`,
          turn: currentTurn,
          playerId: event.playerId,
          text: `${minionName} ได้รับบัฟ +${event.attackDelta}/+${event.healthDelta} (${event.newAttack}/${event.newHealth})`,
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

function clonePlayer(player: GameState['players'][PlayerId]): GameState['players'][PlayerId] {
  return {
    ...player,
    hero: { ...player.hero },
    deck: [...player.deck],
    hand: [...player.hand],
    board: player.board.map((m) => ({ ...m, keywords: [...m.keywords] })),
  };
}

function cloneStateShallow(state: GameState): GameState {
  return {
    ...state,
    players: {
      player: clonePlayer(state.players.player),
      ai: clonePlayer(state.players.ai),
    },
  };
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
      const activeP = next.players[event.activePlayer];
      activeP.hero.heroPowerUsed = false;
      activeP.board = activeP.board.map((m) => ({
        ...m,
        canAttack: true,
        summoningSickness: false,
        attacksThisTurn: 0,
      }));
      // Sync post-mulligan hands cleanly on Turn 1 start so replaced cards match final state
      if (event.turnNumber === 1) {
        next.players.player.hand = [...finalState.players.player.hand];
        next.players.player.deck = [...finalState.players.player.deck];
        next.players.ai.hand = [...finalState.players.ai.hand];
        next.players.ai.deck = [...finalState.players.ai.deck];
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
      if (typeof event.remainingArmor === 'number') {
        p.hero.armor = event.remainingArmor;
      }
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
        const finalMinion = finalState.players[event.playerId].board.find(
          (m) => m.instanceId === event.instanceId
        );
        const hasCharge = event.keywords.includes('CHARGE');
        const summoned: MinionInstance = finalMinion
          ? { ...finalMinion, keywords: [...finalMinion.keywords] }
          : {
              instanceId: event.instanceId,
              cardId: event.cardId,
              ownerId: event.playerId,
              attack: event.attack,
              health: event.health,
              maxHealth: event.health,
              baseAttack: event.attack,
              baseHealth: event.health,
              keywords: [...event.keywords],
              canAttack: hasCharge,
              summoningSickness: !hasCharge,
              attacksThisTurn: 0,
            };
        const idx = Math.max(0, Math.min(event.boardIndex, p.board.length));
        p.board.splice(idx, 0, summoned);
      }
      break;
    }
    case 'HERO_POWER_USED': {
      next.players[event.playerId].hero.heroPowerUsed = true;
      break;
    }
    case 'DAMAGE_DEALT': {
      if (event.target.kind === 'HERO') {
        const hero = next.players[event.target.playerId].hero;
        hero.hp = event.remainingHp;
        if (typeof event.remainingArmor === 'number') {
          hero.armor = event.remainingArmor;
        }
      } else {
        for (const pid of ['player', 'ai'] as const) {
          const targetId = event.target.instanceId;
          const m = next.players[pid].board.find((item) => item.instanceId === targetId);
          if (m) {
            m.health = event.remainingHp;
          }
        }
      }
      break;
    }
    case 'ARMOR_GAINED': {
      next.players[event.playerId].hero.armor = event.newArmor;
      break;
    }
    case 'HEALING_DONE': {
      if (event.target.kind === 'HERO') {
        next.players[event.target.playerId].hero.hp = event.newHp;
      } else {
        for (const pid of ['player', 'ai'] as const) {
          const targetId = event.target.instanceId;
          const m = next.players[pid].board.find((item) => item.instanceId === targetId);
          if (m) {
            m.health = event.newHp;
          }
        }
      }
      break;
    }
    case 'MINION_BUFFED': {
      for (const pid of ['player', 'ai'] as const) {
        const m = next.players[pid].board.find(
          (item) => item.instanceId === event.targetInstanceId
        );
        if (m) {
          m.attack = event.newAttack;
          m.health = event.newHealth;
          m.maxHealth = event.newMaxHealth;
        }
      }
      break;
    }
    case 'MINION_DIED': {
      const p = next.players[event.ownerId];
      p.board = p.board.filter((m) => m.instanceId !== event.instanceId);
      break;
    }
    case 'GAME_OVER': {
      next.phase = 'GAME_OVER';
      next.winner = event.winner;
      next.endReason = event.reason;
      break;
    }
    default:
      break;
  }

  return next;
}

function getEventDurationMs(event: GameEvent): number {
  switch (event.type) {
    case 'ATTACK_DECLARED':
      return 230;
    case 'DAMAGE_DEALT':
      return 220;
    case 'HEALING_DONE':
      return 220;
    case 'MINION_BUFFED':
      return 220;
    case 'MINION_SUMMONED':
      return 200;
    case 'SPELL_CAST':
      return 220;
    case 'BATTLECRY_TRIGGERED':
      return event.cardId === 'inferno_dragon' ? 200 : 0;
    case 'MINION_DIED':
      return 220;
    case 'TURN_STARTED':
      return 520;
    case 'CARD_BURNED':
      return 380;
    case 'FATIGUE_DAMAGE':
      return 300;
    case 'CARD_DRAWN':
      return 120;
    case 'COIN_GRANTED':
      return 220;
    case 'HERO_POWER_USED':
      return 160;
    case 'GAME_OVER':
      return 300;
    default:
      return 0;
  }
}

export const useGameStore = create<GameStoreState>((set, get) => {
  const cancelSession = () => {
    activeSessionId += 1;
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
        const preDiedAt =
          event.type === 'MINION_DIED'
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
            if ((event.armorAbsorbed ?? 0) > 0) {
              sfx.play('armor');
              if (fatigueAt) {
                vfxBus.emit({ type: 'BUFF_RING', at: fatigueAt, element: 'iron' });
              }
            }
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
                if (event.cardId === 'arcane_spark') {
                  vfxBus.emit({
                    type: 'LIGHTNING_BOLT',
                    from: casterCenter,
                    to: targetCenter,
                    branches: 3,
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
            } else if (event.cardId === 'arcane_tempest' || event.cardId === 'flame_wave') {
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
                element: spellElement,
              });
              for (const enemyMinion of prevVisualState.players[targetSide].board) {
                const mCenter = getTargetCenter({
                  kind: 'MINION',
                  instanceId: enemyMinion.instanceId,
                });
                if (mCenter) {
                  if (event.cardId === 'arcane_tempest') {
                    vfxBus.emit({
                      type: 'LIGHTNING_BOLT',
                      from: origin,
                      to: mCenter,
                      branches: 2,
                    });
                  }
                  vfxBus.emit({
                    type: 'IMPACT_BURST',
                    at: mCenter,
                    element: spellElement,
                    intensity: 'medium',
                  });
                }
              }
              set({ aoePulseSide: targetSide });
              scheduleTimeout(
                () => {
                  set({ aoePulseSide: null });
                },
                420,
                sessionId
              );
            } else if (event.cardId === 'war_banner') {
              for (const friendlyMinion of prevVisualState.players[event.playerId].board) {
                const mCenter = getTargetCenter({
                  kind: 'MINION',
                  instanceId: friendlyMinion.instanceId,
                });
                if (mCenter) {
                  vfxBus.emit({ type: 'BUFF_RING', at: mCenter, element: 'gold' });
                }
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
            if (event.target) {
              const targetCenter = getTargetCenter(event.target);
              if (sourceCenter && targetCenter) {
                if (event.cardId === 'battle_smith') {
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
            if (
              event.cardId === 'inferno_dragon' ||
              event.cardId === 'archmage_solaris'
            ) {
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
              set({ aoePulseSide: 'ALL_ENEMIES' });
              scheduleTimeout(
                () => {
                  set({ aoePulseSide: null });
                },
                450,
                sessionId
              );
            } else if (event.cardId === 'seraphina_dawn') {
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
                element: 'holy',
              });
              triggerBoardShake(event.id, 'medium', sessionId);
              set({ aoePulseSide: targetSide });
              scheduleTimeout(
                () => {
                  set({ aoePulseSide: null });
                },
                420,
                sessionId
              );
            }
            break;
          }
          case 'HERO_POWER_USED': {
            const from =
              getHeroPowerCenter(event.playerId) ??
              getTargetCenter({ kind: 'HERO', playerId: event.playerId });
            const to = event.target ? getTargetCenter(event.target) : null;

            if (event.heroClass === 'MAGE' && event.target) {
              if (from && to) {
                vfxBus.emit({
                  type: 'PROJECTILE',
                  from,
                  to,
                  element: 'fire',
                  durationMs: 200,
                });
              }
              if (to) {
                vfxBus.emit({
                  type: 'IMPACT_BURST',
                  at: to,
                  element: 'fire',
                  intensity: 'light',
                });
              }
            } else if (event.heroClass === 'WARRIOR') {
              const heroAt = getTargetCenter({ kind: 'HERO', playerId: event.playerId });
              if (heroAt) {
                vfxBus.emit({ type: 'BUFF_RING', at: heroAt, element: 'iron' });
              }
            } else if (event.heroClass === 'PRIEST' && to) {
              vfxBus.emit({ type: 'HEAL_MOTES', at: to, count: 12 });
            } else if (event.target && to) {
              const hpElement = getHeroClassDef(event.heroClass).heroPower.vfxElement;
              if (from) {
                vfxBus.emit({ type: 'LIGHTNING_BOLT', from, to, branches: 2 });
              }
              vfxBus.emit({
                type: 'IMPACT_BURST',
                at: to,
                element: hpElement,
                intensity: 'light',
              });
            }
            break;
          }
          case 'ATTACK_DECLARED': {
            sfx.play('attack');
            const attacker = prevVisualState.players[event.playerId].board.find(
              (m) => m.instanceId === event.attackerInstanceId
            );
            const from = getTargetCenter({
              kind: 'MINION',
              instanceId: event.attackerInstanceId,
            });
            const to = getTargetCenter(event.target);
            const attackerEl = resolveCardVfxElement(attacker?.cardId);
            if (from && to) {
              const angleRad = Math.atan2(to.y - from.y, to.x - from.x);
              const isLightning =
                Boolean(attacker?.keywords.includes('CHARGE')) ||
                attackerEl === 'lightning';
              if (isLightning) {
                vfxBus.emit({ type: 'LIGHTNING_BOLT', from, to, branches: 2 });
              }
              vfxBus.emit({
                type: 'SLASH_ARC',
                at: to,
                angleRad,
                element: attackerEl,
              });
            } else if (to) {
              vfxBus.emit({
                type: 'SLASH_ARC',
                at: to,
                angleRad: event.playerId === 'player' ? -Math.PI / 4 : Math.PI / 4,
                element: attackerEl,
              });
            }
            set({
              attackingMinionId: event.attackerInstanceId,
              attackTargetRef: event.target,
            });
            break;
          }
          case 'DAMAGE_DEALT': {
            sfx.play('damage');
            const dmgAt = getTargetCenter(event.target);
            const dmgElement = resolveCardVfxElement(event.sourceCardId);
            const intensity: 'light' | 'medium' | 'heavy' =
              event.amount >= 5 ? 'heavy' : event.amount >= 3 ? 'medium' : 'light';
            if ((event.armorAbsorbed ?? 0) > 0) {
              sfx.play('armor');
              if (dmgAt) {
                vfxBus.emit({ type: 'BUFF_RING', at: dmgAt, element: 'iron' });
              }
            }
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
          case 'ARMOR_GAINED': {
            sfx.play('armor');
            const armorAt = getTargetCenter({ kind: 'HERO', playerId: event.playerId });
            if (armorAt) {
              vfxBus.emit({ type: 'BUFF_RING', at: armorAt, element: 'iron' });
            }
            pushFloatingIndicator(
              {
                id: `armor_${event.id}`,
                target: { kind: 'HERO', playerId: event.playerId },
                amount: event.amount,
                kind: 'armor',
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
            set((state) => ({
              buffedMinionIds: state.buffedMinionIds.includes(targetId)
                ? state.buffedMinionIds
                : [...state.buffedMinionIds, targetId],
            }));
            scheduleTimeout(
              () => {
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
            if (preDiedAt) {
              vfxBus.emit({
                type: 'DEATH_SHATTER',
                at: preDiedAt,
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
          aoePulseSide: null,
          hoveredCard: pruneHoveredCard(state.hoveredCard, finalState),
        }));
      }
    }
  };

  const runAiTurnSync = (sessionId: number): void => {
    let current = get().gameState;
    let safety = 0;

    while (
      sessionId === activeSessionId &&
      current &&
      current.phase === 'PLAYING' &&
      current.activePlayer === 'ai' &&
      safety < 50
    ) {
      safety += 1;
      const nextAction = computeNextAiAction(current, current.aiDifficulty);
      const actionToRun: GameAction = nextAction ?? {
        type: 'END_TURN',
        playerId: 'ai',
      };

      const result = dispatchAction(current, actionToRun);
      const addedLogs = buildLogEntries(result.events, current, result.state);
      current = result.state;
      set((state) => ({
        gameState: current,
        displayState: current,
        isAnimating: false,
        hoveredCard: pruneHoveredCard(state.hoveredCard, current),
        actionLog: appendLogEntries(state.actionLog, addedLogs),
      }));

      if (actionToRun.type === 'END_TURN') {
        break;
      }
    }

    if (
      sessionId === activeSessionId &&
      current &&
      current.phase === 'PLAYING' &&
      current.activePlayer === 'player'
    ) {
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
    while (sessionId === activeSessionId && safety < 50) {
      safety += 1;
      const current = get().gameState;
      if (!current || current.phase !== 'PLAYING' || current.activePlayer !== 'ai') {
        break;
      }

      const alive = await sleepForSession(AI_ACTION_DELAY_MS, sessionId);
      if (!alive) return;

      const latest = get().gameState;
      if (!latest || latest.phase !== 'PLAYING' || latest.activePlayer !== 'ai') {
        break;
      }

      const nextAction = computeNextAiAction(latest, latest.aiDifficulty);
      const actionToRun: GameAction = nextAction ?? {
        type: 'END_TURN',
        playerId: 'ai',
      };

      const result = dispatchAction(latest, actionToRun);
      await runEventQueue(latest, result.state, result.events, sessionId);

      if (sessionId !== activeSessionId) return;

      if (
        result.state.phase === 'PLAYING' &&
        result.state.activePlayer === 'player'
      ) {
        set({ turnSecondsLeft: DEFAULT_TURN_SECONDS });
        break;
      }

      if (result.state.phase === 'GAME_OVER' || actionToRun.type === 'END_TURN') {
        break;
      }
    }
  };

  const executePlayerAction = (action: GameAction): void => {
    const current = get().gameState;
    if (!current || get().isAnimating) return;

    const sessionId = activeSessionId;
    const result = dispatchAction(current, action);
    set({ interaction: { mode: 'IDLE' }, hoveredCard: null });

    if (instantAnimationsMode) {
      commitInstantResult(current, result.state, result.events);
      if (
        result.state.phase === 'PLAYING' &&
        result.state.activePlayer === 'ai'
      ) {
        runAiTurnSync(sessionId);
      }
      return;
    }

    void runEventQueue(current, result.state, result.events, sessionId).then(() => {
      if (sessionId !== activeSessionId) return;
      if (
        result.state.phase === 'PLAYING' &&
        result.state.activePlayer === 'ai'
      ) {
        void runAiTurn(sessionId);
      }
    });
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
      playerHeroClass: 'MAGE',
      aiHeroClass: 'random',
      playerDeckId: 'mage_starter',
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
        if (partial.playerHeroClass && partial.playerDeckId === undefined) {
          synced.playerDeckId = getHeroClassDef(partial.playerHeroClass).starterDeckId;
        }
        if (partial.aiHeroClass !== undefined && partial.aiDeckId === undefined) {
          synced.aiDeckId =
            partial.aiHeroClass === 'random'
              ? 'random'
              : getHeroClassDef(partial.aiHeroClass).starterDeckId;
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
      const playerHeroClass = settings.playerHeroClass;
      const playerDeckId = getHeroClassDef(playerHeroClass).starterDeckId;

      let resolvedAiHeroClass: HeroClass;
      if (settings.aiHeroClass === 'random') {
        const otherClasses = getAllHeroClasses()
          .map((c) => c.id)
          .filter((id) => id !== playerHeroClass);
        const idx =
          options?.seed !== undefined
            ? Math.abs(options.seed) % otherClasses.length
            : Math.floor(Math.random() * otherClasses.length);
        resolvedAiHeroClass = otherClasses[idx] ?? 'WARRIOR';
      } else {
        resolvedAiHeroClass = settings.aiHeroClass;
      }
      const aiDeckId = getHeroClassDef(resolvedAiHeroClass).starterDeckId;

      const { state, events } = createMatch({
        playerDeckId,
        aiDeckId,
        playerHeroClass,
        aiHeroClass: resolvedAiHeroClass,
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
        if (
          finalState.phase === 'PLAYING' &&
          finalState.activePlayer === 'ai'
        ) {
          runAiTurnSync(sessionId);
        }
        return;
      }

      void runEventQueue(current, finalState, combinedEvents, sessionId).then(() => {
        if (sessionId !== activeSessionId) return;
        if (
          finalState.phase === 'PLAYING' &&
          finalState.activePlayer === 'ai'
        ) {
          void runAiTurn(sessionId);
        }
      });
    },

    selectHandCard: (instanceId, origin) => {
      const { gameState, isAnimating, pointerPos } = get();
      if (
        !gameState ||
        gameState.phase !== 'PLAYING' ||
        gameState.activePlayer !== 'player' ||
        isAnimating
      ) {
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
          const isMinion = cardDef.type === 'MINION';
          sfx.play('click');
          set({
            hoveredCard: null,
            interaction: {
              mode: 'CARD_TARGET',
              instanceId,
              cardId: card.cardId,
              validTargets,
              origin: origin ?? pointerPos,
              isPlacedPreview: isMinion,
              pendingBoardIndex: isMinion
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
      if (
        !gameState ||
        gameState.phase !== 'PLAYING' ||
        gameState.activePlayer !== 'player' ||
        isAnimating
      ) {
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
          const isMinion = cardDef.type === 'MINION';
          sfx.play('click');
          set({
            hoveredCard: null,
            interaction: {
              mode: 'CARD_TARGET',
              instanceId,
              cardId: card.cardId,
              validTargets,
              origin: pointerPos,
              pendingBoardIndex: isMinion
                ? (boardIndex ?? gameState.players.player.board.length)
                : undefined,
              isPlacedPreview: isMinion,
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

    selectAttacker: (attackerInstanceId, origin) => {
      const { gameState, isAnimating, pointerPos } = get();
      if (
        !gameState ||
        gameState.phase !== 'PLAYING' ||
        gameState.activePlayer !== 'player' ||
        isAnimating
      ) {
        return;
      }

      const check = canMinionAttack(gameState, 'player', attackerInstanceId);
      if (!check.valid) return;

      const validTargets = getValidAttackTargets(gameState, attackerInstanceId);
      if (validTargets.length === 0) return;

      sfx.play('click');
      set({
        hoveredCard: null,
        interaction: {
          mode: 'ATTACK_TARGET',
          attackerInstanceId,
          validTargets,
          origin: origin ?? pointerPos,
        },
      });
    },

    selectHeroPower: (origin) => {
      const { gameState, isAnimating, pointerPos } = get();
      if (
        !gameState ||
        gameState.phase !== 'PLAYING' ||
        gameState.activePlayer !== 'player' ||
        isAnimating
      ) {
        return;
      }

      const check = canUseHeroPower(gameState, 'player');
      if (!check.valid) return;

      const hpDef = getHeroClassDef(gameState.players.player.hero.heroClass).heroPower;
      if (hpDef.targetRequirement === 'NONE') {
        sfx.play('click');
        executePlayerAction({
          type: 'USE_HERO_POWER',
          playerId: 'player',
        });
        return;
      }

      const validTargets = getValidTargetsForHeroPower(gameState, 'player');
      if (validTargets.length === 0) return;

      sfx.play('click');
      set({
        hoveredCard: null,
        interaction: {
          mode: 'HERO_POWER_TARGET',
          validTargets,
          origin: origin ?? pointerPos,
        },
      });
    },

    commitTarget: (target) => {
      const { gameState, isAnimating, interaction } = get();
      if (
        !gameState ||
        gameState.phase !== 'PLAYING' ||
        gameState.activePlayer !== 'player' ||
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
        case 'ATTACK_TARGET':
          executePlayerAction({
            type: 'ATTACK',
            playerId: 'player',
            attackerInstanceId: interaction.attackerInstanceId,
            target,
          });
          break;
        case 'HERO_POWER_TARGET':
          executePlayerAction({
            type: 'USE_HERO_POWER',
            playerId: 'player',
            target,
          });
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
      if (!gameState || gameState.phase !== 'PLAYING' || gameState.activePlayer !== 'player') {
        return;
      }
      if (isAnimating) return;

      const nextSeconds = Math.max(0, turnSecondsLeft - 1);
      set({ turnSecondsLeft: nextSeconds });

      if (nextSeconds > 0 && nextSeconds <= 15) {
        sfx.play('rope_tick');
      }
      if (nextSeconds === 0) {
        get().endTurn();
      }
    },
  };
});
