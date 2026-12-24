import { randomInt, randomUUID } from 'node:crypto';
import { getMidasPvpGold } from './midasPvpGold';
import { computeAiMulligan, computeNextAiAction } from '../src/engine/ai';
import { getAllDecks, getCardDefView, isGeneralPoolCard } from '../src/engine/cardRegistry';
import { createCardPractice } from '../src/engine/cardPractice';
import { createPveNpcMatch, PVE_NPC_MATCHES } from '../src/engine/pveNpcMatches';
import { createMatch, dispatchAction, endTurnOnTimeout, resolveMandatoryChoiceOnTimeout } from '../src/engine/reducer';
import { activeLesson, advanceGuide, lessons, startGuide, type Guide } from '../src/tutorial/guidedMatch';
import type { GameEvent } from '../src/engine/events';
import {
  TURN_GUIDELINE_MS,
  type AiDifficulty,
  type GameAction,
  type GameState,
  type PlayerId,
} from '../src/engine/types';
import { validateDeckSubmission, type ValidatedDeck } from './deckValidator';
import { computeProjectedPlayOptions } from './playOptions';
import {
  projectClockForSeat,
  projectEventsForSeat,
  projectStateForSeat,
  remapActionFromClient,
} from './projection';
import type { AuthVerifier } from './firebaseAdmin';
import type { ClientMessage, ServerMessage } from './protocol';
import {
  InMemoryMatchRepository,
  InMemoryPlayerRepository,
} from './repositories/inMemoryRepository';
import type { IMatchRepository, IPlayerRepository } from './repositories/types';

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_CODE_LENGTH = 6;
const EMOTE_RATE_LIMIT_MS = 1200;
const MAX_EMOTE_LENGTH = 40;
const MAX_NAME_LENGTH = 24;

export interface ClientConnection {
  send(data: string): void;
  close?(code?: number, reason?: string): void;
  readyState?: number;
}

export interface RoomManagerConfig {
  turnSeconds?: number;
  shortTurnSeconds?: number;
  clockTickMs?: number;
  turnSyncIntervalMs?: number;
  reconnectGraceMs?: number;
  idleRoomTimeoutMs?: number;
  playerRepo?: IPlayerRepository;
  matchRepo?: IMatchRepository;
  authVerifier?: AuthVerifier;
  requireAuthForStats?: boolean;
  rankedOnly?: boolean;
  seedFn?: () => number;
  midasGoldRollFn?: () => number;
}

type LobbyEntryMessage = Extract<ClientMessage, {type:'QUEUE_JOIN' | 'ROOM_CREATE' | 'ROOM_JOIN' | 'BOT_MATCH_START' | 'PVE_MATCH_START' | 'CARD_PRACTICE_START' | 'TUTORIAL_START' | 'RECONNECT'}>;

interface ClientSession {
  clientId: string;
  conn: ClientConnection;
  authGeneration?: number;
  authVerificationPending?: boolean;
  pendingLobbyEntry?: LobbyEntryMessage;
  displayName: string;
  playerId: string;
  authenticated: boolean;
  roomCode?: string;
  matchId?: string;
  seat?: PlayerId;
}

interface MatchParticipant {
  clientId: string;
  playerId: string;
  authenticated: boolean;
  displayName: string;
  deck: ValidatedDeck;
  sessionToken: string;
}

interface PrivateRoom {
  roomCode: string;
  host: MatchParticipant;
  status: 'WAITING' | 'IN_MATCH';
  idleTimer: ReturnType<typeof setTimeout> | null;
  matchId?: string;
}

interface SeatRuntime {
  seat: PlayerId;
  clientId: string | null;
  playerId: string;
  authenticated: boolean;
  displayName: string;
  deck: ValidatedDeck;
  sessionToken: string;
  connected: boolean;
  graceTimer: ReturnType<typeof setTimeout> | null;
  rematchRequested: boolean;
  lastEmoteAt: number;
}

interface MatchSession {
  matchId: string;
  midasSettlementId: string;
  roomCode?: string;
  isBotMatch?: boolean;
  botTurnTimerDisabled?: boolean;
  pveNpcId?: string;
  practiceCardId?: string;
  tutorialGuide?: Guide;
  aiDifficulty?: AiDifficulty;
  botTimer?: ReturnType<typeof setTimeout> | null;
  state: GameState;
  seats: Record<PlayerId, SeatRuntime>;
  startedAt: number;
  summarySaved: boolean;
  turnDurationSeconds: number;
  turnDeadlineMs: number;
  lastClockTickMs: number;
  turnTimer: ReturnType<typeof setTimeout> | null;
  turnSyncInterval: ReturnType<typeof setInterval> | null;
  clockTickInterval: ReturnType<typeof setInterval> | null;
}

function sanitizeDisplayName(name: string | undefined): string {
  if (typeof name !== 'string') return 'Guest';
  const cleaned = name.replace(/[\u0000-\u001F\u007F<>]/g, '').trim();
  return cleaned.slice(0, MAX_NAME_LENGTH) || 'Guest';
}

function sanitizeEmote(text: string): string {
  return text
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_EMOTE_LENGTH);
}

function getActingSeat(state: GameState): PlayerId {
  if (state.pendingBoardKeepChoice) return state.pendingBoardKeepChoice.playerId;
  if (state.pendingDrawHandChoice) return state.pendingDrawHandChoice.playerId;
  if (state.turnStep === 'DECLARE_BLOCKERS' && state.combat) {
    return state.combat.defendingPlayer;
  }
  if (state.turnStep === 'COMBAT_TRICKS' && state.combat) {
    return state.combat.priorityPlayer;
  }
  return state.activePlayer;
}

function canSeatExecuteAction(
  state: GameState,
  seat: PlayerId,
  action: GameAction,
): { allowed: boolean; reason?: string } {
  if (state.phase === 'GAME_OVER') {
    return { allowed: false, reason: 'Match is already over' };
  }

  if (action.type === 'TICK_CLOCK') {
    return { allowed: false, reason: 'TICK_CLOCK is server-authoritative' };
  }

  if (action.type === 'CONCEDE') {
    return { allowed: true };
  }

  if (state.phase === 'MULLIGAN') {
    if (action.type !== 'CONFIRM_MULLIGAN') {
      return { allowed: false, reason: 'Only CONFIRM_MULLIGAN is allowed during Mulligan' };
    }
    if (state.players[seat].mulliganDone) {
      return { allowed: false, reason: 'Mulligan already confirmed' };
    }
    return { allowed: true };
  }

  const actingSeat = getActingSeat(state);
  if (actingSeat !== seat) {
    return { allowed: false, reason: 'It is not your turn or priority' };
  }

  return { allowed: true };
}

export class RoomManager {
  private readonly turnSeconds: number;
  private readonly shortTurnSeconds: number;
  private readonly clockTickMs: number;
  private readonly turnSyncIntervalMs: number;
  private readonly reconnectGraceMs: number;
  private readonly idleRoomTimeoutMs: number;
  private readonly playerRepo: IPlayerRepository;
  private readonly matchRepo: IMatchRepository;
  private readonly authVerifier?: AuthVerifier;
  private readonly requireAuthForStats: boolean;
  private readonly rankedOnly: boolean;
  private readonly seedFn: () => number;
  private readonly midasGoldRollFn?: () => number;

  private readonly clients = new Map<string, ClientSession>();
  private readonly queue: MatchParticipant[] = [];
  private readonly rooms = new Map<string, PrivateRoom>();
  private readonly matches = new Map<string, MatchSession>();
  private readonly sessionTokens = new Map<string, { matchId: string; seat: PlayerId }>();

  private clientSeq = 0;
  private matchSeq = 0;
  private disposed = false;

  constructor(config: RoomManagerConfig = {}) {
    this.turnSeconds = config.turnSeconds ?? Math.round(TURN_GUIDELINE_MS / 1000);
    this.shortTurnSeconds = config.shortTurnSeconds ?? 30;
    this.clockTickMs = Math.max(50, config.clockTickMs ?? 1_000);
    this.turnSyncIntervalMs = Math.max(250, config.turnSyncIntervalMs ?? 10_000);
    this.reconnectGraceMs = config.reconnectGraceMs ?? 60_000;
    this.idleRoomTimeoutMs = config.idleRoomTimeoutMs ?? 15 * 60_000;
    this.playerRepo = config.playerRepo ?? new InMemoryPlayerRepository();
    this.matchRepo = config.matchRepo ?? new InMemoryMatchRepository();
    this.authVerifier = config.authVerifier;
    this.rankedOnly = Boolean(config.rankedOnly);
    this.requireAuthForStats = this.rankedOnly || (config.requireAuthForStats ?? Boolean(config.authVerifier));
    this.seedFn = config.seedFn ?? (() => randomInt(1, 0x7fffffff));
    this.midasGoldRollFn = config.midasGoldRollFn;
  }

  getLobbyStats(): { onlineCount: number; queueCount: number; activeMatches: number } {
    let activeMatches = 0;
    for (const match of this.matches.values()) {
      if (match.state.phase !== 'GAME_OVER') {
        activeMatches += 1;
      }
    }
    return {
      onlineCount: this.clients.size,
      queueCount: this.queue.length,
      activeMatches,
    };
  }

  getMatchRepository(): IMatchRepository {
    return this.matchRepo;
  }

  getPlayerRepository(): IPlayerRepository {
    return this.playerRepo;
  }

  registerConnection(conn: ClientConnection, preferredId?: string): string {
    if (this.disposed) {
      throw new Error('RoomManager has been disposed');
    }

    const clientId = preferredId ?? `client_${++this.clientSeq}_${randomUUID().slice(0, 8)}`;
    const session: ClientSession = {
      clientId,
      conn,
      displayName: 'Guest',
      playerId: clientId,
      authenticated: false,
    };
    this.clients.set(clientId, session);

    this.sendToClient(clientId, {
      type: 'WELCOME',
      clientId,
      onlineCount: this.clients.size,
    });
    this.broadcastLobbyStats();

    return clientId;
  }

  unregisterConnection(clientId: string): void {
    const client = this.clients.get(clientId);
    if (!client) return;

    this.clients.delete(clientId);
    this.removeFromQueue(clientId);

    if (client.roomCode) {
      const room = this.rooms.get(client.roomCode);
      if (room && room.status === 'WAITING' && room.host.clientId === clientId) {
        this.closeWaitingRoom(room);
      }
    }

    if (client.matchId && client.seat) {
      const match = this.matches.get(client.matchId);
      if (match) {
        if (match.isBotMatch && match.state.phase === 'GAME_OVER') {
          this.cleanupMatch(match);
        } else {
          const seatInfo = match.seats[client.seat];
          if (seatInfo.clientId === clientId) {
            seatInfo.clientId = null;
            seatInfo.connected = false;
            if (match.isBotMatch && match.botTimer) {
              clearTimeout(match.botTimer);
              match.botTimer = null;
            }

            if (match.state.phase !== 'GAME_OVER') {
              this.startDisconnectGrace(match, seatInfo);
            } else if (!match.seats.player.connected && !match.seats.ai.connected) {
              this.cleanupMatch(match);
            }
          }
        }
      }
    }

    this.broadcastLobbyStats();
  }

  handleMessage(clientId: string, raw: string | ClientMessage): void {
    if (this.disposed) return;
    const client = this.clients.get(clientId);
    if (!client) return;

    let msg: ClientMessage;
    if (typeof raw === 'string') {
      try {
        msg = JSON.parse(raw) as ClientMessage;
      } catch {
        this.sendError(clientId, 'INVALID_JSON', 'Invalid JSON message');
        return;
      }
    } else {
      msg = raw;
    }

    if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') {
      this.sendError(clientId, 'INVALID_MESSAGE', 'Message must be an object with a type');
      return;
    }

    if (client.authVerificationPending &&
        (msg.type === 'QUEUE_JOIN' || msg.type === 'ROOM_CREATE' || msg.type === 'ROOM_JOIN' || msg.type === 'BOT_MATCH_START' || msg.type === 'PVE_MATCH_START' || msg.type === 'CARD_PRACTICE_START' || msg.type === 'TUTORIAL_START' || (this.rankedOnly && msg.type === 'RECONNECT'))) {
      // Freeze the verified match seats only after this client's authentication finishes.
      client.pendingLobbyEntry = msg;
      return;
    }
    if (msg.type === 'QUEUE_LEAVE' || msg.type === 'LEAVE_MATCH') delete client.pendingLobbyEntry;

    if (this.rankedOnly && msg.type !== 'PING' && msg.type !== 'HELLO') {
      if (!client.authenticated) {
        this.sendError(clientId, 'AUTH_REQUIRED', 'Sign in to play ranked PvP.');
        return;
      }
      if (msg.type === 'BOT_MATCH_START' || msg.type === 'PVE_MATCH_START' ||
          msg.type === 'CARD_PRACTICE_START' || msg.type === 'TUTORIAL_START' ||
          msg.type === 'ROOM_CREATE' || msg.type === 'ROOM_JOIN') {
        this.sendError(clientId, 'RANKED_ONLY', 'This server handles ranked matchmaking only.');
        return;
      }
    }

    switch (msg.type) {
      case 'PING':
        this.sendToClient(clientId, { type: 'PONG' });
        return;

      case 'HELLO':
        this.handleHello(client, msg);
        return;

      case 'BOT_MATCH_START':
        this.handleBotMatchStart(client, msg);
        return;

      case 'PVE_MATCH_START':
        this.handlePveMatchStart(client, msg);
        return;

      case 'CARD_PRACTICE_START':
        this.handleCardPracticeStart(client, msg);
        return;

      case 'TUTORIAL_START':
        this.handleTutorialStart(client, msg);
        return;

      case 'TUTORIAL_ADVANCE':
        this.handleTutorialAdvance(client, msg);
        return;

      case 'QUERY_PLAY_OPTIONS':
        this.handleQueryPlayOptions(client, msg);
        return;

      case 'QUEUE_JOIN':
        this.handleQueueJoin(client, msg);
        return;

      case 'QUEUE_LEAVE':
        this.handleQueueLeave(client);
        return;

      case 'ROOM_CREATE':
        this.handleRoomCreate(client, msg);
        return;

      case 'ROOM_JOIN':
        this.handleRoomJoin(client, msg);
        return;

      case 'RECONNECT':
        this.handleReconnect(client, msg);
        return;

      case 'ACTION':
        this.handleGameAction(client, msg);
        return;

      case 'EMOTE':
        this.handleEmote(client, msg);
        return;

      case 'REMATCH_REQUEST':
        this.handleRematchRequest(client);
        return;

      case 'LEAVE_MATCH':
        this.handleLeaveMatch(client);
        return;

      default:
        this.sendError(clientId, 'UNKNOWN_MESSAGE', 'Unsupported message type');
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    for (const room of this.rooms.values()) {
      if (room.idleTimer) {
        clearTimeout(room.idleTimer);
        room.idleTimer = null;
      }
    }
    this.rooms.clear();

    for (const match of this.matches.values()) {
      this.clearMatchTimers(match);
    }
    this.matches.clear();
    this.sessionTokens.clear();
    this.queue.length = 0;
    this.clients.clear();
  }

  private handleHello(
    client: ClientSession,
    msg: Extract<ClientMessage, { type: 'HELLO' }>,
  ): void {
    if (this.rankedOnly && (client.authenticated || client.authVerificationPending)) return;
    client.displayName = sanitizeDisplayName(msg.displayName);
    const idToken = typeof msg.idToken === 'string' ? msg.idToken.trim() : '';
    const generation = (client.authGeneration ?? 0) + 1;
    client.authGeneration = generation;
    client.authVerificationPending = Boolean(idToken && this.authVerifier);

    if (idToken && this.authVerifier) {
      void this.authVerifier
        .verifyIdToken(idToken)
        .then((verified) => {
          if (this.disposed) return;
          const activeClient = this.clients.get(client.clientId);
          if (activeClient?.authGeneration !== generation) return;
          if (!verified) {
            activeClient.authenticated = false;
            activeClient.playerId = activeClient.clientId;
            this.sendError(
              activeClient.clientId,
              'AUTH_INVALID',
              this.rankedOnly ? 'Sign in again to play ranked PvP.' : 'Invalid auth token; continuing as guest',
            );
            this.flushPendingLobbyEntry(activeClient);
            return;
          }
          activeClient.playerId = verified.uid;
          activeClient.authenticated = true;
          for (const participant of this.queue) {
            if (participant.clientId === activeClient.clientId) {
              participant.playerId = verified.uid;
              participant.authenticated = true;
            }
          }
          void this.playerRepo.upsertGuest(verified.uid, activeClient.displayName).catch(() => {});
          this.flushPendingLobbyEntry(activeClient);
        })
        .catch(() => {
          if (this.disposed) return;
          const activeClient = this.clients.get(client.clientId);
          if (activeClient?.authGeneration !== generation) return;
          activeClient.authenticated = false;
          activeClient.playerId = activeClient.clientId;
          this.flushPendingLobbyEntry(activeClient);
        });
    } else if (!this.requireAuthForStats) {
      if (typeof msg.playerId === 'string' && msg.playerId.trim()) {
        client.playerId = msg.playerId.trim().slice(0, 64);
      }
      void this.playerRepo.upsertGuest(client.playerId, client.displayName).catch(() => {});
    } else {
      client.authenticated = false;
      client.playerId = client.clientId;
    }

    if (!client.authVerificationPending) this.flushPendingLobbyEntry(client);
    this.sendToClient(client.clientId, {
      type: 'LOBBY_STATS',
      ...this.getLobbyStats(),
    });
  }

  private flushPendingLobbyEntry(client: ClientSession): void {
    client.authVerificationPending = false;
    const entry = client.pendingLobbyEntry;
    delete client.pendingLobbyEntry;
    if (entry) this.handleMessage(client.clientId,entry);
  }

  private ensureAvailableForLobby(client: ClientSession): boolean {
    if (client.matchId) {
      const existing = this.matches.get(client.matchId);
      if (existing && existing.state.phase !== 'GAME_OVER') {
        this.sendError(client.clientId, 'ALREADY_IN_MATCH', 'You are already in an active match');
        return false;
      }
      this.detachClientFromFinishedMatch(client);
    }
    return true;
  }

  private detachClientFromFinishedMatch(client: ClientSession): void {
    if (!client.matchId || !client.seat) return;
    const match = this.matches.get(client.matchId);
    if (match) {
      const seatInfo = match.seats[client.seat];
      if (seatInfo.clientId === client.clientId) {
        seatInfo.clientId = null;
        seatInfo.connected = false;
      }
      if (!match.seats.player.connected && !match.seats.ai.connected) {
        this.cleanupMatch(match);
      }
    }
    client.matchId = undefined;
    client.seat = undefined;
    client.roomCode = undefined;
  }

  private handleQueueJoin(
    client: ClientSession,
    msg: Extract<ClientMessage, { type: 'QUEUE_JOIN' }>,
  ): void {
    if (!this.ensureAvailableForLobby(client)) return;
    if (this.rankedOnly && (
      this.queue.some(p => p.playerId === client.playerId && p.clientId !== client.clientId) ||
      [...this.matches.values()].some(match => match.state.phase !== 'GAME_OVER' &&
        Object.values(match.seats).some(seat => seat.playerId === client.playerId))
    )) {
      this.sendError(client.clientId, 'ALREADY_IN_MATCH', 'This account is already playing or searching.');
      return;
    }

    let validatedDeck: ValidatedDeck;
    try {
      validatedDeck = validateDeckSubmission(msg.deck);
      if (this.rankedOnly && validatedDeck.cardIds.some(id => !isGeneralPoolCard(getCardDefView(id))))
        throw new Error('Campaign cards are available in playtest decks, not Ranked yet.');
    } catch (err) {
      this.sendError(
        client.clientId,
        'INVALID_DECK',
        err instanceof Error ? err.message : 'Invalid deck submission',
      );
      return;
    }

    client.displayName = sanitizeDisplayName(msg.displayName || client.displayName);
    if (!this.requireAuthForStats || client.authenticated) {
      void this.playerRepo.upsertGuest(client.playerId, client.displayName).catch(() => {});
    }

    this.cancelPendingLobbyEntries(client);

    const participant: MatchParticipant = {
      clientId: client.clientId,
      playerId: client.playerId,
      authenticated: client.authenticated,
      displayName: client.displayName,
      deck: validatedDeck,
      sessionToken: randomUUID(),
    };
    this.queue.push(participant);

    if (this.queue.length >= 2) {
      const first = this.queue.shift()!;
      const second = this.queue.shift()!;
      this.startMatch(first, second);
      this.notifyQueuePositions();
    } else {
      this.sendToClient(client.clientId, {
        type: 'QUEUE_STATUS',
        inQueue: true,
        position: this.queue.length,
        onlineCount: this.clients.size,
      });
    }

    this.broadcastLobbyStats();
  }

  private handleQueueLeave(client: ClientSession): void {
    this.removeFromQueue(client.clientId);
    this.sendToClient(client.clientId, {
      type: 'QUEUE_STATUS',
      inQueue: false,
      position: 0,
      onlineCount: this.clients.size,
    });
    this.notifyQueuePositions();
    this.broadcastLobbyStats();
  }

  private handleRoomCreate(
    client: ClientSession,
    msg: Extract<ClientMessage, { type: 'ROOM_CREATE' }>,
  ): void {
    if (!this.ensureAvailableForLobby(client)) return;

    let validatedDeck: ValidatedDeck;
    try {
      validatedDeck = validateDeckSubmission(msg.deck);
    } catch (err) {
      this.sendError(
        client.clientId,
        'INVALID_DECK',
        err instanceof Error ? err.message : 'Invalid deck submission',
      );
      return;
    }

    client.displayName = sanitizeDisplayName(msg.displayName || client.displayName);
    if (!this.requireAuthForStats || client.authenticated) {
      void this.playerRepo.upsertGuest(client.playerId, client.displayName).catch(() => {});
    }

    this.cancelPendingLobbyEntries(client);

    const roomCode = this.generateUniqueRoomCode();
    const sessionToken = randomUUID();
    const host: MatchParticipant = {
      clientId: client.clientId,
      playerId: client.playerId,
      authenticated: client.authenticated,
      displayName: client.displayName,
      deck: validatedDeck,
      sessionToken,
    };

    const room: PrivateRoom = {
      roomCode,
      host,
      status: 'WAITING',
      idleTimer: setTimeout(() => {
        this.handleIdleRoomTimeout(roomCode);
      }, this.idleRoomTimeoutMs),
    };

    this.rooms.set(roomCode, room);
    client.roomCode = roomCode;

    this.sendToClient(client.clientId, {
      type: 'ROOM_CREATED',
      roomCode,
      sessionToken,
    });
    this.broadcastLobbyStats();
  }

  private handleRoomJoin(
    client: ClientSession,
    msg: Extract<ClientMessage, { type: 'ROOM_JOIN' }>,
  ): void {
    if (!this.ensureAvailableForLobby(client)) return;

    const roomCode = typeof msg.roomCode === 'string' ? msg.roomCode.trim().toUpperCase() : '';
    const room = this.rooms.get(roomCode);
    if (!room) {
      this.sendError(client.clientId, 'ROOM_NOT_FOUND', `Room "${roomCode}" not found`);
      return;
    }
    if (room.status !== 'WAITING') {
      this.sendError(client.clientId, 'ROOM_FULL', `Room "${roomCode}" is already in a match`);
      return;
    }
    if (room.host.clientId === client.clientId) {
      this.sendError(client.clientId, 'CANNOT_JOIN_OWN_ROOM', 'Cannot join your own room');
      return;
    }

    let validatedDeck: ValidatedDeck;
    try {
      validatedDeck = validateDeckSubmission(msg.deck);
    } catch (err) {
      this.sendError(
        client.clientId,
        'INVALID_DECK',
        err instanceof Error ? err.message : 'Invalid deck submission',
      );
      return;
    }

    client.displayName = sanitizeDisplayName(msg.displayName || client.displayName);
    if (!this.requireAuthForStats || client.authenticated) {
      void this.playerRepo.upsertGuest(client.playerId, client.displayName).catch(() => {});
    }

    this.cancelPendingLobbyEntries(client);

    if (room.idleTimer) {
      clearTimeout(room.idleTimer);
      room.idleTimer = null;
    }
    room.status = 'IN_MATCH';
    client.roomCode = roomCode;

    const guest: MatchParticipant = {
      clientId: client.clientId,
      playerId: client.playerId,
      authenticated: client.authenticated,
      displayName: client.displayName,
      deck: validatedDeck,
      sessionToken: randomUUID(),
    };

    const match = this.startMatch(room.host, guest, roomCode);
    room.matchId = match.matchId;
    this.broadcastLobbyStats();
  }

  private handleReconnect(
    client: ClientSession,
    msg: Extract<ClientMessage, { type: 'RECONNECT' }>,
  ): void {
    const token = typeof msg.sessionToken === 'string' ? msg.sessionToken.trim() : '';
    if (!token) {
      this.sendError(client.clientId, 'INVALID_SESSION', 'Session token is required');
      return;
    }

    const tokenRef = this.sessionTokens.get(token);
    if (!tokenRef) {
      this.sendError(client.clientId, 'INVALID_SESSION', 'Session expired or not found');
      return;
    }

    const match = this.matches.get(tokenRef.matchId);
    if (!match) {
      this.sessionTokens.delete(token);
      this.sendError(client.clientId, 'MATCH_NOT_FOUND', 'Match no longer exists');
      return;
    }

    if (client.matchId && client.matchId !== match.matchId) {
      const currentMatch = this.matches.get(client.matchId);
      if (currentMatch && currentMatch.state.phase !== 'GAME_OVER') {
        this.sendError(client.clientId, 'ALREADY_IN_MATCH', 'Already connected to another match');
        return;
      }
      this.detachClientFromFinishedMatch(client);
    }

    const seat = tokenRef.seat;
    const seatInfo = match.seats[seat];
    if (this.rankedOnly && (!seatInfo.authenticated || client.playerId !== seatInfo.playerId)) {
      this.sendError(client.clientId, 'INVALID_SESSION', 'Session expired or not found');
      return;
    }
    this.cancelPendingLobbyEntries(client);
    const opponentSeat: PlayerId = seat === 'player' ? 'ai' : 'player';
    const opponentInfo = match.seats[opponentSeat];

    if (seatInfo.graceTimer) {
      clearTimeout(seatInfo.graceTimer);
      seatInfo.graceTimer = null;
    }

    this.syncMatchClock(match);

    if (seatInfo.clientId && seatInfo.clientId !== client.clientId) {
      const prevClient = this.clients.get(seatInfo.clientId);
      if (prevClient) {
        prevClient.matchId = undefined;
        prevClient.seat = undefined;
        prevClient.roomCode = undefined;
      }
    }

    const wasDisconnected = !seatInfo.connected;
    seatInfo.clientId = client.clientId;
    seatInfo.connected = true;

    client.matchId = match.matchId;
    client.seat = seat;
    client.roomCode = match.roomCode;
    client.displayName = seatInfo.displayName;
    client.playerId = seatInfo.playerId;
    client.authenticated = seatInfo.authenticated;

    this.sendToClient(client.clientId, {
      type: 'MATCH_START',
      matchId: match.matchId,
      ...(match.roomCode ? { roomCode: match.roomCode } : {}),
      sessionToken: seatInfo.sessionToken,
      seat,
      opponentName: opponentInfo.displayName,
      state: projectStateForSeat(match.state, seat),
      events: [],
      turnSecondsLeft: this.getTurnSecondsLeft(match),
      turnDurationSeconds: match.turnDurationSeconds,
    });
    this.sendToClient(client.clientId, {
      type: 'PLAY_OPTIONS_RESULT',
      requestId: 'reconnect',
      options: computeProjectedPlayOptions(match.state, seat),
    });

    if (match.state.phase !== 'GAME_OVER') {
      if (wasDisconnected && opponentInfo.connected && opponentInfo.clientId) {
        this.sendToClient(opponentInfo.clientId, {
          type: 'OPPONENT_RECONNECTED',
          opponentName: seatInfo.displayName,
        });
      }
      if (match.isBotMatch) {
        this.scheduleBotStepIfNeeded(match);
      }
    } else if (seatInfo.rematchRequested || opponentInfo.rematchRequested) {
      this.sendToClient(client.clientId, {
        type: 'REMATCH_STATE',
        selfRequested: seatInfo.rematchRequested,
        opponentRequested: opponentInfo.rematchRequested,
      });
    }
  }

  private handleGameAction(
    client: ClientSession,
    msg: Extract<ClientMessage, { type: 'ACTION' }>,
  ): void {
    if (!client.matchId || !client.seat) {
      this.sendError(client.clientId, 'NOT_IN_MATCH', 'You are not in an active match');
      return;
    }

    const match = this.matches.get(client.matchId);
    if (!match) {
      this.sendError(client.clientId, 'MATCH_NOT_FOUND', 'Match not found');
      return;
    }

    if (!msg.action || typeof msg.action !== 'object' || typeof msg.action.type !== 'string') {
      this.sendError(client.clientId, 'INVALID_ACTION', 'Invalid action payload');
      return;
    }

    this.syncMatchClock(match);

    const authCheck = canSeatExecuteAction(match.state, client.seat, msg.action);
    if (!authCheck.allowed) {
      this.sendError(
        client.clientId,
        'NOT_YOUR_TURN',
        authCheck.reason ?? 'Action not allowed right now',
      );
      return;
    }

    let result: { state: GameState; events: GameEvent[] };
    try {
      const serverAction = remapActionFromClient(msg.action, client.seat);
      result = dispatchAction(match.state, serverAction);
    } catch (err) {
      this.sendError(
        client.clientId,
        'ILLEGAL_ACTION',
        err instanceof Error ? err.message : 'Illegal action',
      );
      return;
    }

    this.applyMatchTransition(match, result.state, result.events);
  }

  private handleEmote(
    client: ClientSession,
    msg: Extract<ClientMessage, { type: 'EMOTE' }>,
  ): void {
    if (!client.matchId || !client.seat) {
      this.sendError(client.clientId, 'NOT_IN_MATCH', 'You are not in a match');
      return;
    }

    const match = this.matches.get(client.matchId);
    if (!match) return;

    const seatInfo = match.seats[client.seat];
    const now = Date.now();
    if (now - seatInfo.lastEmoteAt < EMOTE_RATE_LIMIT_MS) {
      this.sendError(client.clientId, 'RATE_LIMITED', 'Emotes are rate-limited');
      return;
    }

    const text = typeof msg.text === 'string' ? sanitizeEmote(msg.text) : '';
    if (!text) return;

    seatInfo.lastEmoteAt = now;
    this.sendToClient(client.clientId, {
      type: 'EMOTE_RECEIVED',
      from: 'self',
      text,
    });

    const opponentSeat: PlayerId = client.seat === 'player' ? 'ai' : 'player';
    const opponentInfo = match.seats[opponentSeat];
    if (opponentInfo.connected && opponentInfo.clientId) {
      this.sendToClient(opponentInfo.clientId, {
        type: 'EMOTE_RECEIVED',
        from: 'opponent',
        text,
      });
    }
  }

  private handleRematchRequest(client: ClientSession): void {
    if (!client.matchId || !client.seat) {
      this.sendError(client.clientId, 'NOT_IN_MATCH', 'You are not in a match');
      return;
    }

    const match = this.matches.get(client.matchId);
    if (!match) return;

    if (match.state.phase !== 'GAME_OVER') {
      this.sendError(client.clientId, 'MATCH_NOT_OVER', 'Rematch is only available after match ends');
      return;
    }

    const seatInfo = match.seats[client.seat];
    const opponentSeat: PlayerId = client.seat === 'player' ? 'ai' : 'player';
    const opponentInfo = match.seats[opponentSeat];

    seatInfo.rematchRequested = true;

    if (seatInfo.connected && seatInfo.clientId) {
      this.sendToClient(seatInfo.clientId, {
        type: 'REMATCH_STATE',
        selfRequested: true,
        opponentRequested: opponentInfo.rematchRequested,
      });
    }
    if (opponentInfo.connected && opponentInfo.clientId) {
      this.sendToClient(opponentInfo.clientId, {
        type: 'REMATCH_STATE',
        selfRequested: opponentInfo.rematchRequested,
        opponentRequested: true,
      });
    }

    if (match.tutorialGuide) {
      const displayName = match.seats.player.displayName;
      const clientId = client.clientId;
      const playerId = match.seats.player.playerId;
      const authenticated = match.seats.player.authenticated;
      this.cleanupMatch(match, false);
      const fakeClient = this.clients.get(clientId);
      if (fakeClient) {
        fakeClient.playerId = playerId;
        fakeClient.authenticated = authenticated;
        this.handleTutorialStart(fakeClient, { type: 'TUTORIAL_START', displayName });
      }
      this.broadcastLobbyStats();
      return;
    }

    if (match.isBotMatch) {
      const playerDeck = match.seats.player.deck;
      const aiDeck = match.seats.ai.deck;
      const aiDifficulty = match.aiDifficulty ?? 'hard';
      const pveNpcId = match.pveNpcId;
      const practiceCardId = match.practiceCardId;
      const displayName = match.seats.player.displayName;
      const clientId = client.clientId;
      const playerId = match.seats.player.playerId;
      const authenticated = match.seats.player.authenticated;
      this.cleanupMatch(match, false);
      if (pveNpcId) {
        const fakeClient = this.clients.get(clientId);
        if (fakeClient) {
          fakeClient.playerId = playerId;
          fakeClient.authenticated = authenticated;
          this.handlePveMatchStart(fakeClient, {
            type: 'PVE_MATCH_START',
            displayName,
            npcId: pveNpcId,
            deck: { deckId: playerDeck.deckId, deckName: playerDeck.deckName, cardIds: playerDeck.cardIds, colors: playerDeck.colors },
          });
        }
      } else if (practiceCardId) {
        const fakeClient = this.clients.get(clientId);
        if (fakeClient) {
          fakeClient.playerId = playerId;
          fakeClient.authenticated = authenticated;
          this.handleCardPracticeStart(fakeClient, { type: 'CARD_PRACTICE_START', displayName, cardId: practiceCardId });
        }
      } else {
        this.startBotSession(
          { clientId, playerId, authenticated, displayName, deck: playerDeck, sessionToken: randomUUID() },
          aiDeck,
          aiDifficulty,
        );
      }
      this.broadcastLobbyStats();
      return;
    }

    if (
      seatInfo.rematchRequested &&
      opponentInfo.rematchRequested &&
      match.seats.player.connected &&
      match.seats.ai.connected &&
      match.seats.player.clientId &&
      match.seats.ai.clientId
    ) {
      const p1: MatchParticipant = {
        clientId: match.seats.player.clientId,
        playerId: match.seats.player.playerId,
        authenticated: match.seats.player.authenticated,
        displayName: match.seats.player.displayName,
        deck: match.seats.player.deck,
        sessionToken: randomUUID(),
      };
      const p2: MatchParticipant = {
        clientId: match.seats.ai.clientId,
        playerId: match.seats.ai.playerId,
        authenticated: match.seats.ai.authenticated,
        displayName: match.seats.ai.displayName,
        deck: match.seats.ai.deck,
        sessionToken: randomUUID(),
      };
      const roomCode = match.roomCode;

      this.cleanupMatch(match, false);
      const nextMatch = this.startMatch(p1, p2, roomCode);
      if (roomCode) {
        const room = this.rooms.get(roomCode);
        if (room) {
          room.matchId = nextMatch.matchId;
        }
      }
      this.broadcastLobbyStats();
    }
  }

  private handleLeaveMatch(client: ClientSession): void {
    if (!client.matchId || !client.seat) {
      this.sendError(client.clientId, 'NOT_IN_MATCH', 'You are not in a match');
      return;
    }

    const match = this.matches.get(client.matchId);
    const seat = client.seat;

    if (match) {
      if (match.isBotMatch) {
        this.cleanupMatch(match);
        client.matchId = undefined;
        client.seat = undefined;
        client.roomCode = undefined;
        this.sendToClient(client.clientId, {
          type: 'MATCH_CLOSED',
          reason: 'LEFT_MATCH',
        });
        this.broadcastLobbyStats();
        return;
      }

      if (match.state.phase !== 'GAME_OVER') {
        try {
          const result = dispatchAction(match.state, {
            type: 'CONCEDE',
            playerId: seat,
          });
          this.applyMatchTransition(match, result.state, result.events);
        } catch {
          // Ignore if already ended
        }
      }

      const seatInfo = match.seats[seat];
      if (seatInfo.graceTimer) {
        clearTimeout(seatInfo.graceTimer);
        seatInfo.graceTimer = null;
      }
      this.sessionTokens.delete(seatInfo.sessionToken);
      seatInfo.connected = false;
      seatInfo.clientId = null;
      seatInfo.rematchRequested = false;

      const opponentSeat: PlayerId = seat === 'player' ? 'ai' : 'player';
      const opponentInfo = match.seats[opponentSeat];
      if (opponentInfo.connected && opponentInfo.clientId && opponentInfo.rematchRequested) {
        opponentInfo.rematchRequested = false;
        this.sendToClient(opponentInfo.clientId, {
          type: 'REMATCH_STATE',
          selfRequested: false,
          opponentRequested: false,
        });
      }

      if (!opponentInfo.connected) {
        this.cleanupMatch(match);
      }
    }

    client.matchId = undefined;
    client.seat = undefined;
    client.roomCode = undefined;

    this.sendToClient(client.clientId, {
      type: 'MATCH_CLOSED',
      reason: 'LEFT_MATCH',
    });
    this.broadcastLobbyStats();
  }

  private startMatch(
    p1: MatchParticipant,
    p2: MatchParticipant,
    roomCode?: string,
  ): MatchSession {
    const { state, events } = createMatch({
      playerDeckId: p1.deck.deckId,
      aiDeckId: p2.deck.deckId,
      playerDeckCardIds: p1.deck.cardIds,
      aiDeckCardIds: p2.deck.cardIds,
      playerColors: p1.deck.colors,
      aiColors: p2.deck.colors,
      aiDifficulty: 'hard',
      seed: this.seedFn(),
    });

    const matchId = this.matches.has(state.matchId)
      ? `${state.matchId}_${++this.matchSeq}`
      : state.matchId;

    const seats: Record<PlayerId, SeatRuntime> = {
      player: {
        seat: 'player',
        clientId: p1.clientId,
        playerId: p1.playerId,
        authenticated: p1.authenticated,
        displayName: p1.displayName,
        deck: p1.deck,
        sessionToken: p1.sessionToken,
        connected: true,
        graceTimer: null,
        rematchRequested: false,
        lastEmoteAt: 0,
      },
      ai: {
        seat: 'ai',
        clientId: p2.clientId,
        playerId: p2.playerId,
        authenticated: p2.authenticated,
        displayName: p2.displayName,
        deck: p2.deck,
        sessionToken: p2.sessionToken,
        connected: true,
        graceTimer: null,
        rematchRequested: false,
        lastEmoteAt: 0,
      },
    };

    const now = Date.now();
    const match: MatchSession = {
      matchId,
      midasSettlementId: randomUUID(),
      roomCode,
      state,
      seats,
      startedAt: now,
      summarySaved: false,
      turnDurationSeconds: this.shortTurnSeconds,
      turnDeadlineMs: now + this.shortTurnSeconds * 1000,
      lastClockTickMs: now,
      turnTimer: null,
      turnSyncInterval: null,
      clockTickInterval: null,
    };

    this.matches.set(matchId, match);
    this.sessionTokens.set(p1.sessionToken, { matchId, seat: 'player' });
    this.sessionTokens.set(p2.sessionToken, { matchId, seat: 'ai' });

    const c1 = this.clients.get(p1.clientId);
    if (c1) {
      c1.matchId = matchId;
      c1.seat = 'player';
      c1.roomCode = roomCode;
    }
    const c2 = this.clients.get(p2.clientId);
    if (c2) {
      c2.matchId = matchId;
      c2.seat = 'ai';
      c2.roomCode = roomCode;
    }

    this.resetTurnTimer(match);

    this.sendToClient(p1.clientId, {
      type: 'MATCH_START',
      matchId,
      ...(roomCode ? { roomCode } : {}),
      sessionToken: p1.sessionToken,
      seat: 'player',
      opponentName: p2.displayName,
      state: projectStateForSeat(state, 'player'),
      events: projectEventsForSeat(events, 'player', state),
      turnSecondsLeft: this.getTurnSecondsLeft(match),
      turnDurationSeconds: match.turnDurationSeconds,
    });
    this.sendToClient(p1.clientId, {
      type: 'PLAY_OPTIONS_RESULT',
      requestId: 'auto',
      options: computeProjectedPlayOptions(state, 'player'),
    });

    this.sendToClient(p2.clientId, {
      type: 'MATCH_START',
      matchId,
      ...(roomCode ? { roomCode } : {}),
      sessionToken: p2.sessionToken,
      seat: 'ai',
      opponentName: p1.displayName,
      state: projectStateForSeat(state, 'ai'),
      events: projectEventsForSeat(events, 'ai', state),
      turnSecondsLeft: this.getTurnSecondsLeft(match),
      turnDurationSeconds: match.turnDurationSeconds,
    });
    this.sendToClient(p2.clientId, {
      type: 'PLAY_OPTIONS_RESULT',
      requestId: 'auto',
      options: computeProjectedPlayOptions(state, 'ai'),
    });

    return match;
  }

  private handleBotMatchStart(
    client: ClientSession,
    msg: Extract<ClientMessage, { type: 'BOT_MATCH_START' }>,
  ): void {
    if (!this.ensureAvailableForLobby(client)) return;
    this.cancelPendingLobbyEntries(client);

    const displayName = sanitizeDisplayName(msg.displayName || client.displayName);
    client.displayName = displayName;

    let playerDeck: ValidatedDeck;
    try {
      playerDeck = validateDeckSubmission(
        msg.deck && typeof msg.deck === 'object' && msg.deck.deckId
          ? msg.deck
          : { deckId: 'white_deck' },
      );
    } catch (err) {
      this.sendError(client.clientId, 'INVALID_DECK', err instanceof Error ? err.message : 'Invalid player deck');
      return;
    }

    let aiDeckId = typeof msg.aiDeckId === 'string' ? msg.aiDeckId.trim() : '';
    if (!aiDeckId || aiDeckId === 'random') {
      const presets = getAllDecks().filter((p) => p.id !== playerDeck.deckId);
      const pool = presets.length > 0 ? presets : getAllDecks();
      aiDeckId = pool[randomInt(0, pool.length)]?.id ?? 'red_deck';
    }

    let aiDeck: ValidatedDeck;
    try {
      aiDeck = validateDeckSubmission({ deckId: aiDeckId });
    } catch {
      aiDeck = validateDeckSubmission({ deckId: 'red_deck' });
    }

    const difficulty: AiDifficulty =
      msg.aiDifficulty === 'normal'
        ? 'normal'
        : msg.aiDifficulty === 'master'
          ? 'master'
          : 'hard';
    const turnTimerEnabled = msg.turnTimerEnabled !== false;
    this.startBotSession(
      {
        clientId: client.clientId,
        playerId: client.playerId,
        authenticated: client.authenticated,
        displayName,
        deck: playerDeck,
        sessionToken: randomUUID(),
      },
      aiDeck,
      difficulty,
      turnTimerEnabled,
    );
    this.broadcastLobbyStats();
  }

  private handlePveMatchStart(
    client: ClientSession,
    msg: Extract<ClientMessage, { type: 'PVE_MATCH_START' }>,
  ): void {
    if (!this.ensureAvailableForLobby(client)) return;
    this.cancelPendingLobbyEntries(client);

    const npcId = typeof msg.npcId === 'string' ? msg.npcId.trim() : '';
    const npc = PVE_NPC_MATCHES.find((x) => x.id === npcId);
    if (!npc) {
      this.sendError(client.clientId, 'INVALID_PVE_STAGE', `Unknown PvE stage "${npcId}"`);
      return;
    }

    const displayName = sanitizeDisplayName(msg.displayName || client.displayName);
    client.displayName = displayName;

    let playerDeck: ValidatedDeck;
    try {
      playerDeck = validateDeckSubmission(
        msg.deck && typeof msg.deck === 'object' && msg.deck.deckId
          ? msg.deck
          : { deckId: 'white_deck' },
      );
    } catch (err) {
      this.sendError(client.clientId, 'INVALID_DECK', err instanceof Error ? err.message : 'Invalid player deck');
      return;
    }

    const created = createPveNpcMatch(npc.id, {
      playerDeckId: playerDeck.deckId,
      playerDeckCardIds: playerDeck.cardIds,
      playerColors: playerDeck.colors,
      playerColor: playerDeck.colors[0],
      seed: this.seedFn(),
    });
    if (!created) {
      this.sendError(client.clientId, 'INVALID_PVE_STAGE', `Failed to initialize PvE stage "${npcId}"`);
      return;
    }

    const aiReplace = computeAiMulligan(created.state, 'ai', npc.difficulty);
    const mulliganApplied = dispatchAction(created.state, {
      type: 'CONFIRM_MULLIGAN',
      playerId: 'ai',
      replaceInstanceIds: aiReplace,
    });

    const aiDeck: ValidatedDeck = {
      deckId: `pve-${npc.id}`,
      deckName: npc.npc,
      cardIds: [...npc.cardIds],
      colors: [...npc.colors],
    };

    this.launchSinglePlayerSession(
      {
        clientId: client.clientId,
        playerId: client.playerId,
        authenticated: client.authenticated,
        displayName,
        deck: playerDeck,
        sessionToken: randomUUID(),
      },
      mulliganApplied.state,
      [...created.events, ...mulliganApplied.events],
      aiDeck,
      `${npc.npc} (PvE)`,
      npc.difficulty,
      { isBotMatch: true, pveNpcId: npc.id },
    );
    this.broadcastLobbyStats();
  }

  private handleCardPracticeStart(
    client: ClientSession,
    msg: Extract<ClientMessage, { type: 'CARD_PRACTICE_START' }>,
  ): void {
    if (!this.ensureAvailableForLobby(client)) return;
    this.cancelPendingLobbyEntries(client);

    const cardId = typeof msg.cardId === 'string' ? msg.cardId.trim() : '';
    const state = createCardPractice(cardId, this.seedFn());
    if (!state) {
      this.sendError(client.clientId, 'INVALID_CARD', `Cannot start practice for card "${cardId}"`);
      return;
    }

    const displayName = sanitizeDisplayName(msg.displayName || client.displayName);
    client.displayName = displayName;

    const playerDeck: ValidatedDeck = {
      deckId: state.players.player.deckId || 'practice',
      deckName: 'Card Practice',
      cardIds: state.players.player.deck.map((c) => c.cardId),
      colors: state.players.player.deckColors,
    };
    const aiDeck: ValidatedDeck = {
      deckId: state.players.ai.deckId || 'practice-ai',
      deckName: 'Practice Target Dummy',
      cardIds: state.players.ai.deck.map((c) => c.cardId),
      colors: state.players.ai.deckColors,
    };

    this.launchSinglePlayerSession(
      {
        clientId: client.clientId,
        playerId: client.playerId,
        authenticated: client.authenticated,
        displayName,
        deck: playerDeck,
        sessionToken: randomUUID(),
      },
      state,
      [],
      aiDeck,
      'สนามฝึกการ์ด (AI)',
      'normal',
      { isBotMatch: true, practiceCardId: cardId },
    );
    this.broadcastLobbyStats();
  }

  private handleTutorialStart(
    client: ClientSession,
    msg: Extract<ClientMessage, { type: 'TUTORIAL_START' }>,
  ): void {
    if (!this.ensureAvailableForLobby(client)) return;
    this.cancelPendingLobbyEntries(client);

    const displayName = sanitizeDisplayName(msg.displayName || client.displayName);
    client.displayName = displayName;

    const guide = startGuide();
    const playerDeck: ValidatedDeck = {
      deckId: 'tutorial-player',
      deckName: 'Tutorial Deck',
      cardIds: guide.state.players.player.deck.map((c) => c.cardId),
      colors: guide.state.players.player.deckColors,
    };
    const aiDeck: ValidatedDeck = {
      deckId: 'tutorial-ai',
      deckName: 'Instructor',
      cardIds: guide.state.players.ai.deck.map((c) => c.cardId),
      colors: guide.state.players.ai.deckColors,
    };

    this.launchSinglePlayerSession(
      {
        clientId: client.clientId,
        playerId: client.playerId,
        authenticated: client.authenticated,
        displayName,
        deck: playerDeck,
        sessionToken: randomUUID(),
      },
      guide.state,
      [],
      aiDeck,
      'ครูฝึกหอคอย (Tutorial)',
      'normal',
      { isBotMatch: false, tutorialGuide: guide },
    );
    this.emitTutorialStep(client.clientId, guide);
    this.broadcastLobbyStats();
  }

  private handleTutorialAdvance(
    client: ClientSession,
    msg: Extract<ClientMessage, { type: 'TUTORIAL_ADVANCE' }>,
  ): void {
    if (!client.matchId) {
      this.sendError(client.clientId, 'NOT_IN_MATCH', 'You are not in an active match');
      return;
    }
    const match = this.matches.get(client.matchId);
    if (!match || !match.tutorialGuide) {
      this.sendError(client.clientId, 'NOT_TUTORIAL', 'Active match is not a Guided Tutorial');
      return;
    }

    const lessonId = typeof msg.lessonId === 'string' ? msg.lessonId.trim() : '';
    const nextGuide = advanceGuide(match.tutorialGuide, lessonId);
    match.tutorialGuide = nextGuide;
    match.state = nextGuide.state;

    this.sendToClient(client.clientId, {
      type: 'STATE_UPDATE',
      matchId: match.matchId,
      state: projectStateForSeat(match.state, 'player'),
      events: [],
      turnSecondsLeft: 999,
      turnDurationSeconds: 999,
    });
    this.sendToClient(client.clientId, {
      type: 'PLAY_OPTIONS_RESULT',
      requestId: 'tutorial',
      options: computeProjectedPlayOptions(match.state, 'player'),
    });
    this.emitTutorialStep(client.clientId, nextGuide);
  }

  private emitTutorialStep(clientId: string, guide: Guide): void {
    const cur = activeLesson(guide);
    if (!cur) {
      this.sendToClient(clientId, {
        type: 'TUTORIAL_STEP',
        stepIndex: lessons.length,
        totalSteps: lessons.length,
        lessonId: 'complete',
        control: 'command',
        title: 'จบบทฝึกสมบูรณ์!',
        titleEn: 'Tutorial Complete!',
        detail: 'คุณผ่านครบทุกขั้นตอนพื้นฐานของ Arcane Tavern แล้ว พร้อมลงสนามจริง!',
        detailEn: 'You have completed all core Arcane Tavern drills and are ready for battle!',
        buttonLabel: 'กลับหน้าหลัก',
        buttonLabelEn: 'Return to Lobby',
        completed: true,
      });
      return;
    }

    this.sendToClient(clientId, {
      type: 'TUTORIAL_STEP',
      stepIndex: guide.index,
      totalSteps: lessons.length,
      lessonId: cur.id,
      control: cur.control,
      title: cur.title[0],
      titleEn: cur.title[1],
      detail: cur.detail[0],
      detailEn: cur.detail[1],
      ...(cur.button ? { buttonLabel: cur.button[0], buttonLabelEn: cur.button[1] } : {}),
      completed: false,
    });
  }

  private launchSinglePlayerSession(
    human: MatchParticipant,
    state: GameState,
    events: GameEvent[],
    aiDeck: ValidatedDeck,
    aiDisplayName: string,
    difficulty: AiDifficulty,
    flags: { isBotMatch: boolean; pveNpcId?: string; practiceCardId?: string; tutorialGuide?: Guide },
  ): MatchSession {
    const matchId = this.matches.has(state.matchId)
      ? `${state.matchId}_${++this.matchSeq}`
      : state.matchId;

    const aiToken = randomUUID();
    const seats: Record<PlayerId, SeatRuntime> = {
      player: {
        seat: 'player',
        clientId: human.clientId,
        playerId: human.playerId,
        authenticated: human.authenticated,
        displayName: human.displayName,
        deck: human.deck,
        sessionToken: human.sessionToken,
        connected: true,
        graceTimer: null,
        rematchRequested: false,
        lastEmoteAt: 0,
      },
      ai: {
        seat: 'ai',
        clientId: null,
        playerId: `bot_${aiDeck.deckId}`,
        authenticated: false,
        displayName: aiDisplayName,
        deck: aiDeck,
        sessionToken: aiToken,
        connected: true,
        graceTimer: null,
        rematchRequested: false,
        lastEmoteAt: 0,
      },
    };

    const now = Date.now();
    const match: MatchSession = {
      matchId,
      midasSettlementId: randomUUID(),
      isBotMatch: flags.isBotMatch,
      ...(flags.pveNpcId ? { pveNpcId: flags.pveNpcId } : {}),
      ...(flags.practiceCardId ? { practiceCardId: flags.practiceCardId } : {}),
      ...(flags.tutorialGuide ? { tutorialGuide: flags.tutorialGuide } : {}),
      aiDifficulty: difficulty,
      botTimer: null,
      state,
      seats,
      startedAt: now,
      summarySaved: false,
      turnDurationSeconds: this.shortTurnSeconds,
      turnDeadlineMs: now + this.shortTurnSeconds * 1000,
      lastClockTickMs: now,
      turnTimer: null,
      turnSyncInterval: null,
      clockTickInterval: null,
    };

    this.matches.set(matchId, match);
    this.sessionTokens.set(human.sessionToken, { matchId, seat: 'player' });

    const client = this.clients.get(human.clientId);
    if (client) {
      client.matchId = matchId;
      client.seat = 'player';
      client.roomCode = undefined;
    }

    this.resetTurnTimer(match);
    this.sendToClient(human.clientId, {
      type: 'MATCH_START',
      matchId,
      sessionToken: human.sessionToken,
      seat: 'player',
      opponentName: seats.ai.displayName,
      state: projectStateForSeat(state, 'player'),
      events: projectEventsForSeat(events, 'player', state),
      turnSecondsLeft: this.getTurnSecondsLeft(match),
      turnDurationSeconds: match.turnDurationSeconds,
    });
    this.sendToClient(human.clientId, {
      type: 'PLAY_OPTIONS_RESULT',
      requestId: 'auto',
      options: computeProjectedPlayOptions(state, 'player'),
    });

    return match;
  }

  private startBotSession(
    human: MatchParticipant,
    aiDeck: ValidatedDeck,
    difficulty: AiDifficulty,
    turnTimerEnabled = true,
  ): MatchSession {
    const created = createMatch({
      playerDeckId: human.deck.deckId,
      aiDeckId: aiDeck.deckId,
      playerDeckCardIds: human.deck.cardIds,
      aiDeckCardIds: aiDeck.cardIds,
      playerColors: human.deck.colors,
      aiColors: aiDeck.colors,
      aiDifficulty: difficulty,
      seed: this.seedFn(),
    });

    const aiReplace = computeAiMulligan(created.state, 'ai', difficulty);
    const mulliganApplied = dispatchAction(created.state, {
      type: 'CONFIRM_MULLIGAN',
      playerId: 'ai',
      replaceInstanceIds: aiReplace,
    });

    const state = mulliganApplied.state;
    const events = [...created.events, ...mulliganApplied.events];
    const matchId = this.matches.has(state.matchId)
      ? `${state.matchId}_${++this.matchSeq}`
      : state.matchId;

    const aiToken = randomUUID();
    const seats: Record<PlayerId, SeatRuntime> = {
      player: {
        seat: 'player',
        clientId: human.clientId,
        playerId: human.playerId,
        authenticated: human.authenticated,
        displayName: human.displayName,
        deck: human.deck,
        sessionToken: human.sessionToken,
        connected: true,
        graceTimer: null,
        rematchRequested: false,
        lastEmoteAt: 0,
      },
      ai: {
        seat: 'ai',
        clientId: null,
        playerId: `bot_${aiDeck.deckId}`,
        authenticated: false,
        displayName: `${aiDeck.deckName} (AI)`,
        deck: aiDeck,
        sessionToken: aiToken,
        connected: true,
        graceTimer: null,
        rematchRequested: false,
        lastEmoteAt: 0,
      },
    };

    const now = Date.now();
    const match: MatchSession = {
      matchId,
      midasSettlementId: randomUUID(),
      isBotMatch: true,
      ...(turnTimerEnabled ? {} : { botTurnTimerDisabled: true }),
      aiDifficulty: difficulty,
      botTimer: null,
      state,
      seats,
      startedAt: now,
      summarySaved: false,
      turnDurationSeconds: this.shortTurnSeconds,
      turnDeadlineMs: now + this.shortTurnSeconds * 1000,
      lastClockTickMs: now,
      turnTimer: null,
      turnSyncInterval: null,
      clockTickInterval: null,
    };

    this.matches.set(matchId, match);
    this.sessionTokens.set(human.sessionToken, { matchId, seat: 'player' });

    const client = this.clients.get(human.clientId);
    if (client) {
      client.matchId = matchId;
      client.seat = 'player';
      client.roomCode = undefined;
    }

    this.resetTurnTimer(match);
    this.sendToClient(human.clientId, {
      type: 'MATCH_START',
      matchId,
      sessionToken: human.sessionToken,
      seat: 'player',
      opponentName: seats.ai.displayName,
      state: projectStateForSeat(state, 'player'),
      events: projectEventsForSeat(events, 'player', state),
      turnSecondsLeft: this.getTurnSecondsLeft(match),
      turnDurationSeconds: match.turnDurationSeconds,
    });
    this.sendToClient(human.clientId, {
      type: 'PLAY_OPTIONS_RESULT',
      requestId: 'auto',
      options: computeProjectedPlayOptions(state, 'player'),
    });

    return match;
  }

  private handleQueryPlayOptions(
    client: ClientSession,
    msg: Extract<ClientMessage, { type: 'QUERY_PLAY_OPTIONS' }>,
  ): void {
    if (!client.matchId || !client.seat) {
      this.sendError(client.clientId, 'NOT_IN_MATCH', 'You are not in an active match');
      return;
    }
    const match = this.matches.get(client.matchId);
    if (!match) {
      this.sendError(client.clientId, 'MATCH_NOT_FOUND', 'Match not found');
      return;
    }
    this.sendToClient(client.clientId, {
      type: 'PLAY_OPTIONS_RESULT',
      requestId: typeof msg.requestId === 'string' && msg.requestId ? msg.requestId : 'auto',
      options: computeProjectedPlayOptions(match.state, client.seat),
    });
  }

  private scheduleBotStepIfNeeded(match: MatchSession): void {
    if (match.botTimer) {
      clearTimeout(match.botTimer);
      match.botTimer = null;
    }
    if (
      this.disposed ||
      !match.isBotMatch ||
      match.state.phase !== 'PLAYING' ||
      getActingSeat(match.state) !== 'ai'
    ) {
      return;
    }
    match.botTimer = setTimeout(() => {
      this.runNextBotStep(match.matchId);
    }, 380);
  }

  private runNextBotStep(matchId: string): void {
    if (this.disposed) return;
    const match = this.matches.get(matchId);
    if (
      !match ||
      !match.isBotMatch ||
      match.state.phase !== 'PLAYING' ||
      getActingSeat(match.state) !== 'ai'
    ) {
      return;
    }
    match.botTimer = null;

    this.syncMatchClock(match);
    if (match.state.phase !== 'PLAYING' || getActingSeat(match.state) !== 'ai') return;

    let action = computeNextAiAction(match.state, match.aiDifficulty ?? 'hard');
    if (!action) {
      const settled = resolveMandatoryChoiceOnTimeout(match.state);
      if (settled.state !== match.state) {
        this.applyMatchTransition(match, settled.state, settled.events);
        return;
      }
      switch (match.state.turnStep) {
        case 'MANA_PICK': {
          const aiPlayer = match.state.players.ai;
          action = { type: 'PICK_TURN_MANA', playerId: 'ai', color: aiPlayer.deckColors[0] ?? aiPlayer.hero.color };
          break;
        }
        case 'DECLARE_ATTACKERS':
          action = { type: 'CONFIRM_ATTACKERS', playerId: 'ai', attackerInstanceIds: [] };
          break;
        case 'DECLARE_BLOCKERS':
          action = { type: 'CONFIRM_BLOCKERS', playerId: 'ai', assignments: {} };
          break;
        case 'COMBAT_TRICKS':
          action = { type: 'PASS_COMBAT_TRICKS', playerId: 'ai' };
          break;
        default:
          action = { type: 'END_TURN', playerId: 'ai' };
          break;
      }
    }

    try {
      const res = dispatchAction(match.state, action);
      this.applyMatchTransition(match, res.state, res.events);
    } catch {
      try {
        const res = dispatchAction(match.state, { type: 'END_TURN', playerId: 'ai' });
        this.applyMatchTransition(match, res.state, res.events);
      } catch {
        // Ignore if match transitioned concurrently
      }
    }
  }

  private applyMatchTransition(
    match: MatchSession,
    nextState: GameState,
    events: GameEvent[],
  ): void {
    const prevState = match.state;
    const prevPriority = prevState.pendingBoardKeepChoice?.playerId ?? prevState.pendingDrawHandChoice?.playerId ?? prevState.combat?.priorityPlayer ?? null;
    const nextPriority = nextState.pendingBoardKeepChoice?.playerId ?? nextState.pendingDrawHandChoice?.playerId ?? nextState.combat?.priorityPlayer ?? null;

    match.state = nextState;
    match.lastClockTickMs = Date.now();

    if (match.botTimer) {
      clearTimeout(match.botTimer);
      match.botTimer = null;
    }

    if (nextState.phase === 'GAME_OVER') {
      this.clearMatchTimers(match);
      this.recordMatchCompletion(match);
    } else {
      if (nextState.phase === 'PLAYING') {
        this.ensureClockTickInterval(match);
      }

      const shouldResetTimer =
        prevState.phase !== nextState.phase ||
        prevState.turnNumber !== nextState.turnNumber ||
        prevState.activePlayer !== nextState.activePlayer ||
        prevState.turnStep !== nextState.turnStep ||
        prevPriority !== nextPriority;

      if (shouldResetTimer) {
        this.resetTurnTimer(match);
      } else if (nextState.phase==='PLAYING' && prevState.clock.turnRemainingMs<nextState.clock.turnRemainingMs &&
        events.some(event=>event.type==='SPELL_CAST'&&event.cardId==='dec12-gray-023')) {
        // Card-granted time extends the existing authoritative deadline rather
        // than resetting it to the normal turn cap or restoring used seconds.
        const extension=nextState.clock.turnRemainingMs-prevState.clock.turnRemainingMs;
        this.resetTurnTimer(match,{
          leftMs:Math.max(0,match.turnDeadlineMs-Date.now())+extension,
          duration:match.turnDurationSeconds+extension/1000,
        });
      }
    }

    const turnSecondsLeft = this.getTurnSecondsLeft(match);
    for (const seat of ['player', 'ai'] as const) {
      const seatInfo = match.seats[seat];
      if (seatInfo.connected && seatInfo.clientId) {
        this.sendToClient(seatInfo.clientId, {
          type: 'STATE_UPDATE',
          matchId: match.matchId,
          state: projectStateForSeat(nextState, seat),
          events: projectEventsForSeat(events, seat, nextState),
          turnSecondsLeft,
          turnDurationSeconds: match.turnDurationSeconds,
        });
        this.sendToClient(seatInfo.clientId, {
          type: 'PLAY_OPTIONS_RESULT',
          requestId: 'auto',
          options: computeProjectedPlayOptions(nextState, seat),
        });
      }
    }

    if (nextState.phase === 'GAME_OVER') {
      this.broadcastLobbyStats();
    } else {
      this.scheduleBotStepIfNeeded(match);
    }
  }

  private ensureClockTickInterval(match: MatchSession): void {
    if (match.clockTickInterval || match.state.phase !== 'PLAYING') return;

    match.lastClockTickMs = Date.now();
    match.clockTickInterval = setInterval(() => {
      if (this.disposed || match.state.phase !== 'PLAYING') {
        if (match.clockTickInterval) {
          clearInterval(match.clockTickInterval);
          match.clockTickInterval = null;
        }
        return;
      }
      this.syncMatchClock(match);
    }, this.clockTickMs);
  }

  private syncMatchClock(match: MatchSession): boolean {
    if (
      this.disposed ||
      match.state.phase !== 'PLAYING' ||
      !match.state.clock.activeClockPlayer
    ) {
      match.lastClockTickMs = Date.now();
      return false;
    }

    const now = Date.now();
    const deltaMs = now - match.lastClockTickMs;
    if (deltaMs <= 0) {
      return false;
    }
    match.lastClockTickMs = now;

    const result = dispatchAction(match.state, {
      type: 'TICK_CLOCK',
      deltaMs,
    });

    const hasGameplayEvents = result.events.some((event) => event.type !== 'CLOCK_UPDATED');
    const choiceHandoff = match.state.pendingBoardKeepChoice?.playerId !== result.state.pendingBoardKeepChoice?.playerId;
    if (result.state.phase === 'GAME_OVER' || hasGameplayEvents || choiceHandoff) {
      this.applyMatchTransition(match, result.state, result.events);
      return true;
    }

    match.state = result.state;
    return false;
  }

  private resetTurnTimer(match: MatchSession, override?: { leftMs:number; duration:number }): void {
    if (match.turnTimer) {
      clearTimeout(match.turnTimer);
      match.turnTimer = null;
    }
    if (match.turnSyncInterval) {
      clearInterval(match.turnSyncInterval);
      match.turnSyncInterval = null;
    }

    if (match.state.phase === 'GAME_OVER' || match.tutorialGuide || (match.isBotMatch && match.botTurnTimerDisabled)) return;

    const durationSeconds=override?.duration??
      (match.state.phase === 'MULLIGAN' || match.state.turnStep === 'COMBAT_TRICKS'
        ? this.shortTurnSeconds
        : this.turnSeconds);

    const baseTimeoutMs=Math.max(10,Math.round(override?.leftMs??durationSeconds*1000));
    const effectiveTimeoutMs =
      match.state.phase === 'PLAYING' && match.state.turnStep !== 'COMBAT_TRICKS'
        ? Math.min(baseTimeoutMs, Math.max(10, match.state.clock.turnRemainingMs))
        : baseTimeoutMs;

    match.turnDurationSeconds = durationSeconds;
    match.turnDeadlineMs = Date.now() + effectiveTimeoutMs;

    match.turnTimer = setTimeout(() => {
      this.handleTurnTimeout(match.matchId);
    }, effectiveTimeoutMs);

    if (durationSeconds >= 10 || this.turnSyncIntervalMs < effectiveTimeoutMs) {
      match.turnSyncInterval = setInterval(() => {
        if (this.disposed || match.state.phase === 'GAME_OVER') {
          if (match.turnSyncInterval) {
            clearInterval(match.turnSyncInterval);
            match.turnSyncInterval = null;
          }
          return;
        }
        if (this.syncMatchClock(match)) {
          return;
        }
        const left = this.getTurnSecondsLeft(match);
        for (const seat of ['player', 'ai'] as const) {
          const seatInfo = match.seats[seat];
          if (seatInfo.connected && seatInfo.clientId) {
            this.sendToClient(seatInfo.clientId, {
              type: 'TURN_TIMER_SYNC',
              turnSecondsLeft: left,
              turnDurationSeconds: match.turnDurationSeconds,
              clock: projectClockForSeat(match.state.clock, seat),
            });
          }
        }
      }, this.turnSyncIntervalMs);
    }
  }

  private handleTurnTimeout(matchId: string): void {
    if (this.disposed) return;
    const match = this.matches.get(matchId);
    if (!match || match.state.phase === 'GAME_OVER') return;

    match.turnTimer = null;

    if (this.syncMatchClock(match)) {
      return;
    }

    if (match.state.phase === 'MULLIGAN') {
      let currentState = match.state;
      const combinedEvents: GameEvent[] = [];

      for (const seat of ['player', 'ai'] as const) {
        if (!currentState.players[seat].mulliganDone) {
          const res = dispatchAction(currentState, {
            type: 'CONFIRM_MULLIGAN',
            playerId: seat,
            replaceInstanceIds: [],
          });
          currentState = res.state;
          combinedEvents.push(...res.events);
        }
      }

      if (combinedEvents.length > 0) {
        this.applyMatchTransition(match, currentState, combinedEvents);
      }
      return;
    }

    const actingSeat = getActingSeat(match.state);
    const settled = resolveMandatoryChoiceOnTimeout(match.state);
    const settledState = settled.state;
    if (settledState.phase === 'GAME_OVER' || getActingSeat(settledState) !== actingSeat) {
      this.applyMatchTransition(match, settledState, settled.events);
      return;
    }
    let timeoutAction: GameAction;

    switch (settledState.turnStep) {
      case 'MANA_PICK': {
        const activePlayer = settledState.players[actingSeat];
        timeoutAction = {
          type: 'PICK_TURN_MANA',
          playerId: actingSeat,
          color: activePlayer.deckColors[0] ?? activePlayer.hero.color,
        };
        break;
      }
      case 'DECLARE_ATTACKERS':
        timeoutAction = {
          type: 'CONFIRM_ATTACKERS',
          playerId: actingSeat,
          attackerInstanceIds: [],
        };
        break;
      case 'DECLARE_BLOCKERS':
        timeoutAction = {
          type: 'CONFIRM_BLOCKERS',
          playerId: actingSeat,
          assignments: {},
        };
        break;
      case 'COMBAT_TRICKS':
        timeoutAction = {
          type: 'PASS_COMBAT_TRICKS',
          playerId: actingSeat,
        };
        break;
      case 'MAIN_1':
      case 'MAIN_2':
        timeoutAction = {
          type: 'END_TURN',
          playerId: actingSeat,
        };
        break;
    }

    try {
      const result = timeoutAction.type === 'END_TURN'
        ? endTurnOnTimeout(settledState, actingSeat)
        : dispatchAction(settledState, timeoutAction);
      this.applyMatchTransition(match, result.state, [...settled.events, ...result.events]);
    } catch {
      // Fallback safely if state transitioned concurrently
    }
  }

  private startDisconnectGrace(match: MatchSession, seatInfo: SeatRuntime): void {
    if (seatInfo.graceTimer) {
      clearTimeout(seatInfo.graceTimer);
    }

    seatInfo.graceTimer = setTimeout(() => {
      this.handleGraceExpired(match.matchId, seatInfo.seat);
    }, this.reconnectGraceMs);

    const opponentSeat: PlayerId = seatInfo.seat === 'player' ? 'ai' : 'player';
    const opponentInfo = match.seats[opponentSeat];
    if (opponentInfo.connected && opponentInfo.clientId) {
      this.sendToClient(opponentInfo.clientId, {
        type: 'OPPONENT_DISCONNECTED',
        graceSeconds: Math.max(1, Math.ceil(this.reconnectGraceMs / 1000)),
      });
    }
  }

  private handleGraceExpired(matchId: string, seat: PlayerId): void {
    if (this.disposed) return;
    const match = this.matches.get(matchId);
    if (!match) return;

    const seatInfo = match.seats[seat];
    seatInfo.graceTimer = null;

    if (seatInfo.connected || match.state.phase === 'GAME_OVER') {
      return;
    }

    if (match.isBotMatch) {
      this.cleanupMatch(match);
      this.broadcastLobbyStats();
      return;
    }

    try {
      const result = dispatchAction(match.state, {
        type: 'CONCEDE',
        playerId: seat,
      });
      this.applyMatchTransition(match, result.state, result.events);
    } catch {
      // Ignore if already ended
    }

    if (!match.seats.player.connected && !match.seats.ai.connected) {
      this.cleanupMatch(match);
    }
  }

  private recordMatchCompletion(match: MatchSession): void {
    if (match.summarySaved) return;
    match.summarySaved = true;
    if (match.isBotMatch || match.tutorialGuide) return;

    const winnerSeat: PlayerId | 'DRAW' =
      match.state.winner === 'PLAYER_WIN'
        ? 'player'
        : match.state.winner === 'AI_WIN'
          ? 'ai'
          : 'DRAW';

    const endReason = match.state.endReason ?? 'HP_ZERO';

    void this.matchRepo
      .saveMatchSummary({
        matchId: match.matchId,
        ...(match.roomCode ? { roomCode: match.roomCode } : {}),
        playerAId: match.seats.player.playerId,
        playerAName: match.seats.player.displayName,
        playerADeckId: match.seats.player.deck.deckId,
        playerBId: match.seats.ai.playerId,
        playerBName: match.seats.ai.displayName,
        playerBDeckId: match.seats.ai.deck.deckId,
        winnerSeat,
        endReason,
        turnsPlayed: match.state.stats.turnsPlayed,
        startedAt: match.startedAt,
        endedAt: Date.now(),
      })
      .catch(() => {});

    const seats = [match.seats.player,match.seats.ai] as const;
    if (seats.every(s => s.authenticated) && seats[0].playerId !== seats[1].playerId) {
      const durationMs = Math.max(0, Date.now() - match.startedAt);
      const earlyExit = endReason !== 'HP_ZERO' && (match.state.stats.turnsPlayed < 4 || durationMs < 120000);
      void this.playerRepo.settlePvp({
        settlementId:match.midasSettlementId,matchId:match.matchId,
        players:[seats[0].playerId,seats[1].playerId],
        winner:winnerSeat === 'DRAW' ? null : winnerSeat === 'player' ? 0 : 1,
        durationMs,earlyExit,
      }).then(awards => {
        if (!awards) return;
        seats.forEach((seat,i) => {
          const client = seat.clientId && this.clients.get(seat.clientId);
          if (client && client.authenticated && client.playerId === seat.playerId && client.matchId === match.matchId && seat.connected) {
            this.sendToClient(client.clientId,{type:'PVP_REWARD',matchId:match.matchId,...awards[i]});
          }
        });
      }).catch(() => console.error('[pvp] Could not settle match gold'));
    }

    // Quick matches and private rooms use the same reward gate, independently of MMR.
    const midas = getMidasPvpGold(match.state,match.seats,this.midasGoldRollFn);
    if (midas && winnerSeat !== 'DRAW') {
      const winner = match.seats[winnerSeat];
      // Let STATE_UPDATE arrive before the private reward notification and never delay game over.
      void Promise.resolve().then(async () => {
        if (midas.amount > 0) {
          const credited = await this.playerRepo.creditMidasPvpGold(midas.winnerUid,{
            settlementId:match.midasSettlementId,matchId:match.matchId,amount:midas.amount,
          });
          if (!credited) return;
        }
        const client = winner.clientId ? this.clients.get(winner.clientId) : undefined;
        if (client?.authenticated && client.playerId === midas.winnerUid && client.matchId === match.matchId && winner.connected) {
          this.sendToClient(client.clientId,{type:'MIDAS_PVP_GOLD',matchId:match.matchId,amount:midas.amount});
        }
      }).catch(() => {
        console.error('[midas-gold] Could not settle PvP reward.');
      });
    }

    // Private Rooms never alter Win/Loss/MMR (prevents boosting with friends).
    if (match.roomCode) {
      return;
    }

    const canRecordSeat = (seat: SeatRuntime): boolean =>
      !this.requireAuthForStats || seat.authenticated;

    if (winnerSeat === 'DRAW') {
      if (canRecordSeat(match.seats.player)) {
        void this.playerRepo.recordMatchResult(match.seats.player.playerId, 'DRAW').catch(() => {});
      }
      if (canRecordSeat(match.seats.ai)) {
        void this.playerRepo.recordMatchResult(match.seats.ai.playerId, 'DRAW').catch(() => {});
      }
    } else {
      const loserSeat: PlayerId = winnerSeat === 'player' ? 'ai' : 'player';
      if (canRecordSeat(match.seats[winnerSeat])) {
        void this.playerRepo
          .recordMatchResult(match.seats[winnerSeat].playerId, 'WIN')
          .catch(() => {});
      }
      if (canRecordSeat(match.seats[loserSeat])) {
        void this.playerRepo
          .recordMatchResult(match.seats[loserSeat].playerId, 'LOSS')
          .catch(() => {});
      }
    }
  }

  private clearMatchTimers(match: MatchSession): void {
    if (match.botTimer) {
      clearTimeout(match.botTimer);
      match.botTimer = null;
    }
    if (match.turnTimer) {
      clearTimeout(match.turnTimer);
      match.turnTimer = null;
    }
    if (match.turnSyncInterval) {
      clearInterval(match.turnSyncInterval);
      match.turnSyncInterval = null;
    }
    if (match.clockTickInterval) {
      clearInterval(match.clockTickInterval);
      match.clockTickInterval = null;
    }
    for (const seat of ['player', 'ai'] as const) {
      if (match.seats[seat].graceTimer) {
        clearTimeout(match.seats[seat].graceTimer!);
        match.seats[seat].graceTimer = null;
      }
    }
  }

  private cleanupMatch(match: MatchSession, deleteRoom = true): void {
    this.clearMatchTimers(match);
    this.sessionTokens.delete(match.seats.player.sessionToken);
    this.sessionTokens.delete(match.seats.ai.sessionToken);
    this.matches.delete(match.matchId);
    if (deleteRoom && match.roomCode) {
      const room = this.rooms.get(match.roomCode);
      if (room) {
        if (room.idleTimer) {
          clearTimeout(room.idleTimer);
          room.idleTimer = null;
        }
        this.rooms.delete(match.roomCode);
      }
    }
  }

  private handleIdleRoomTimeout(roomCode: string): void {
    if (this.disposed) return;
    const room = this.rooms.get(roomCode);
    if (!room || room.status !== 'WAITING') return;

    this.rooms.delete(roomCode);
    const hostClient = this.clients.get(room.host.clientId);
    if (hostClient) {
      if (hostClient.roomCode === roomCode) {
        hostClient.roomCode = undefined;
      }
      this.sendToClient(hostClient.clientId, {
        type: 'MATCH_CLOSED',
        reason: 'ROOM_IDLE_TIMEOUT',
      });
    }
    this.broadcastLobbyStats();
  }

  private closeWaitingRoom(room: PrivateRoom): void {
    if (room.idleTimer) {
      clearTimeout(room.idleTimer);
      room.idleTimer = null;
    }
    this.rooms.delete(room.roomCode);
  }

  private cancelPendingLobbyEntries(client: ClientSession): void {
    this.removeFromQueue(client.clientId);
    if (client.roomCode) {
      const room = this.rooms.get(client.roomCode);
      if (room && room.status === 'WAITING' && room.host.clientId === client.clientId) {
        this.closeWaitingRoom(room);
      }
      client.roomCode = undefined;
    }
  }

  private removeFromQueue(clientId: string): void {
    const idx = this.queue.findIndex((entry) => entry.clientId === clientId);
    if (idx !== -1) {
      this.queue.splice(idx, 1);
    }
  }

  private notifyQueuePositions(): void {
    const onlineCount = this.clients.size;
    for (let i = 0; i < this.queue.length; i += 1) {
      this.sendToClient(this.queue[i].clientId, {
        type: 'QUEUE_STATUS',
        inQueue: true,
        position: i + 1,
        onlineCount,
      });
    }
  }

  private generateUniqueRoomCode(): string {
    for (let attempt = 0; attempt < 32; attempt += 1) {
      let code = '';
      for (let i = 0; i < ROOM_CODE_LENGTH; i += 1) {
        code += ROOM_CODE_ALPHABET[randomInt(0, ROOM_CODE_ALPHABET.length)];
      }
      if (!this.rooms.has(code)) {
        return code;
      }
    }
    throw new Error('Failed to generate unique room code');
  }

  private getTurnSecondsLeft(match: MatchSession): number {
    if (match.state.phase === 'GAME_OVER') return 0;
    const deadlineLeftMs = Math.max(0, match.turnDeadlineMs - Date.now());
    const effectiveLeftMs =
      match.state.phase === 'PLAYING'
        ? Math.min(deadlineLeftMs, Math.max(0, match.state.clock.turnRemainingMs))
        : deadlineLeftMs;
    return Math.max(0, Math.ceil(effectiveLeftMs / 1000));
  }

  private broadcastLobbyStats(): void {
    const msg: ServerMessage = {
      type: 'LOBBY_STATS',
      ...this.getLobbyStats(),
    };
    for (const clientId of this.clients.keys()) {
      this.sendToClient(clientId, msg);
    }
  }

  private sendError(clientId: string, code: string, message: string): void {
    this.sendToClient(clientId, {
      type: 'ERROR',
      code,
      message,
    });
  }

  private sendToClient(clientId: string, message: ServerMessage): void {
    const client = this.clients.get(clientId);
    if (!client) return;
    if (client.conn.readyState !== undefined && client.conn.readyState !== 1) {
      return;
    }
    try {
      client.conn.send(JSON.stringify(message));
    } catch {
      // Ignore send errors on closing sockets
    }
  }
}
