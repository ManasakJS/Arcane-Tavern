// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { placeMinionInSlot, resolveEffects } from '../../src/engine/effects';
import { getCardDef, getDeckPreset } from '../../src/engine/cardRegistry';
import { validateCustomDeck } from '../../src/storage/customDecks';
import { MATCH_CLOCK_MS } from '../../src/engine/types';
import { validateDeckSubmission } from '../deckValidator';
import type { ClientMessage, ServerMessage } from '../protocol';
import { HIDDEN_CARD_ID } from '../protocol';
import { InMemoryMatchRepository, InMemoryPlayerRepository } from '../repositories/inMemoryRepository';
import { RoomManager, type ClientConnection } from '../roomManager';

class MockSocket implements ClientConnection {
  readonly sent: ServerMessage[] = [];
  readyState = 1;

  send(data: string): void {
    this.sent.push(JSON.parse(data) as ServerMessage);
  }

  messagesOfType<T extends ServerMessage['type']>(
    type: T,
  ): Extract<ServerMessage, { type: T }>[] {
    return this.sent.filter((m): m is Extract<ServerMessage, { type: T }> => m.type === type);
  }

  lastOfType<T extends ServerMessage['type']>(
    type: T,
  ): Extract<ServerMessage, { type: T }> | undefined {
    const list = this.messagesOfType(type);
    return list[list.length - 1];
  }
}

describe('server/deckValidator & server/roomManager', () => {
  const managers: RoomManager[] = [];

  function createTestManager(
    overrides: ConstructorParameters<typeof RoomManager>[0] = {},
  ): RoomManager {
    const manager = new RoomManager({
      turnSeconds: 60,
      shortTurnSeconds: 30,
      reconnectGraceMs: 60_000,
      idleRoomTimeoutMs: 15 * 60_000,
      seedFn: () => 42,
      ...overrides,
    });
    managers.push(manager);
    return manager;
  }

  afterEach(() => {
    for (const m of managers.splice(0)) {
      m.dispose();
    }
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  describe('deckValidator', () => {
    it('validates preset decks and custom 30-card decks while rejecting illegal submissions', () => {
      // Arrange
      const presetCards = getDeckPreset('white_deck').cardIds;

      // Act & Assert: valid preset
      const presetResult = validateDeckSubmission({ deckId: 'white_deck' });
      expect(presetResult.cardIds).toHaveLength(30);
      expect(presetResult.colors).toEqual(['WHITE']);

      // Act & Assert: valid custom 30-card deck
      const customResult = validateDeckSubmission({
        deckId: 'custom_white',
        deckName: 'My White',
        cardIds: presetCards,
      });
      expect(customResult.cardIds).toHaveLength(30);
      expect(customResult.colors).toEqual(['WHITE']);

      // Act & Assert: wrong length
      expect(() =>
        validateDeckSubmission({ deckId: 'bad_len', cardIds: presetCards.slice(0, 29) }),
      ).toThrow(/30/);

      // Act & Assert: non-collectible card
      const withToken = ['squire_token', ...presetCards.slice(1)];
      expect(() =>
        validateDeckSubmission({ deckId: 'bad_collectible', cardIds: withToken }),
      ).toThrow(/not collectible/i);
      expect(() =>
        validateDeckSubmission({deckId:'retired_coin',cardIds:['the_coin',...presetCards.slice(1)]}),
      ).toThrow(/Unknown card ID/i);

      // Act & Assert: >1 legendary
      const withTwoLegendaries = ['archangel_aurelia', 'archangel_aurelia', ...presetCards.slice(2)];
      expect(() =>
        validateDeckSubmission({ deckId: 'bad_leg', cardIds: withTwoLegendaries }),
      ).toThrow(/Legendary/i);

    });

    it.each([
      ['Common', 'dawn_squire', 4],
      ['Rare', 'valiant_stance', 3],
      ['Epic', 'ironclad_templar', 2],
      ['Legendary', 'aegis_paladin_marshal', 1],
    ] as const)('enforces the %s copy cap on both client and PvP', (_rarity, cardId, limit) => {
      const others = getDeckPreset('white_deck').cardIds.filter((id) => id !== cardId);
      const withCopies = (count: number) => [
        ...Array<string>(count).fill(cardId),
        ...others.slice(0, 30 - count),
      ];
      expect(validateDeckSubmission({ deckId: 'at_limit', cardIds: withCopies(limit) }).cardIds).toHaveLength(30);
      expect(validateCustomDeck(withCopies(limit), getCardDef).valid).toBe(true);
      expect(() => validateDeckSubmission({ deckId: 'over_limit', cardIds: withCopies(limit + 1) }))
        .toThrow(new RegExp(limit === 1 ? '1 copy' : `${limit} copies`, 'i'));
      expect(validateCustomDeck(withCopies(limit + 1), getCardDef).errors)
        .toContainEqual(expect.stringContaining(`สูงสุด ${limit} ใบ`));
    });

    it('supports all 7 ManaColors (including YELLOW & GRAY), EPIC rarity (max 2), and FIELD cards', () => {
      // Arrange: real v3 presets & cards from cards.json / decks.json
      const yellowPreset = validateDeckSubmission({ deckId: 'yellow_deck' });
      const grayPreset = validateDeckSubmission({ deckId: 'gray_deck' });
      expect(yellowPreset.cardIds).toHaveLength(30);
      expect(yellowPreset.colors).toEqual(['YELLOW']);
      expect(grayPreset.cardIds).toHaveLength(30);
      expect(grayPreset.colors).toEqual(['GRAY']);

      const presetCards = getDeckPreset('white_deck').cardIds.filter(
        (id) => id !== 'ironclad_templar' && id !== 'chronos_observatory_field',
      );
      const validV3Cards = [
        'ironclad_templar',
        'ironclad_templar',
        'chronos_observatory_field',
        'chronos_observatory_field',
        ...presetCards.slice(0, 26),
      ];

      // Act
      const validResult = validateDeckSubmission({
        deckId: 'custom_yg_v3',
        deckName: 'Chrono Bastion',
        cardIds: validV3Cards,
      });

      // Assert
      expect(validResult.cardIds).toHaveLength(30);
      expect(validResult.colors).toEqual(expect.arrayContaining(['YELLOW', 'GRAY', 'WHITE']));

      // Reject >2 EPIC copies
      const threeEpics = [
        'ironclad_templar',
        'ironclad_templar',
        'ironclad_templar',
        ...presetCards.slice(0, 27),
      ];
      expect(() =>
        validateDeckSubmission({ deckId: 'bad_epic_copies', cardIds: threeEpics }),
      ).toThrow(/2 copies/i);

      // Accept explicit 7-color submission and reject invalid color
      const sevenColorResult = validateDeckSubmission({
        deckId: 'seven_color_custom',
        cardIds: validV3Cards,
        colors: ['YELLOW', 'WHITE', 'BLUE', 'BLACK', 'RED', 'GREEN', 'GRAY'],
      });
      expect(sevenColorResult.colors).toHaveLength(7);

      expect(() =>
        validateDeckSubmission({
          deckId: 'bad_color',
          cardIds: validV3Cards,
          colors: ['PURPLE' as never],
        }),
      ).toThrow(/Invalid mana color/i);
    });
  });

  describe('Quick Match & Private Rooms', () => {
    it('matches two players in FIFO queue, mirrors Seat B state, and enforces Fog-of-War', () => {
      // Arrange
      const manager = createTestManager();
      const s1 = new MockSocket();
      const s2 = new MockSocket();
      const c1 = manager.registerConnection(s1);
      const c2 = manager.registerConnection(s2);

      // Act
      manager.handleMessage(c1, {
        type: 'QUEUE_JOIN',
        displayName: 'Alice',
        deck: { deckId: 'white_deck' },
      });
      expect(s1.lastOfType('QUEUE_STATUS')).toMatchObject({ inQueue: true, position: 1 });

      manager.handleMessage(c2, {
        type: 'QUEUE_JOIN',
        displayName: 'Bob',
        deck: { deckId: 'red_deck' },
      });

      // Assert
      const start1 = s1.lastOfType('MATCH_START');
      const start2 = s2.lastOfType('MATCH_START');
      expect(start1).toBeDefined();
      expect(start2).toBeDefined();
      expect(start1!.seat).toBe('player');
      expect(start1!.opponentName).toBe('Bob');
      expect(start2!.seat).toBe('ai');
      expect(start2!.opponentName).toBe('Alice');
      expect(start1!.state.players.ai.hand.every((c) => c.cardId === HIDDEN_CARD_ID)).toBe(true);
      expect(start2!.state.players.ai.hand.every((c) => c.cardId === HIDDEN_CARD_ID)).toBe(true);
      expect(start1!.state.players.player.hand.every((c) => c.cardId !== HIDDEN_CARD_ID)).toBe(true);
      expect(start2!.state.players.player.hand.every((c) => c.cardId !== HIDDEN_CARD_ID)).toBe(true);
    });

    it('creates and joins private rooms with 6-char codes and handles invalid/idle rooms', () => {
      // Arrange
      vi.useFakeTimers();
      const manager = createTestManager({ idleRoomTimeoutMs: 5_000 });
      const s1 = new MockSocket();
      const s2 = new MockSocket();
      const c1 = manager.registerConnection(s1);
      const c2 = manager.registerConnection(s2);

      // Act: create room
      manager.handleMessage(c1, {
        type: 'ROOM_CREATE',
        displayName: 'Host',
        deck: { deckId: 'blue_deck' },
      });
      const created = s1.lastOfType('ROOM_CREATED');
      expect(created?.roomCode).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);

      // Act: bad code
      manager.handleMessage(c2, {
        type: 'ROOM_JOIN',
        roomCode: 'ZZZZZZ',
        displayName: 'Guest',
        deck: { deckId: 'green_deck' },
      });
      expect(s2.lastOfType('ERROR')?.code).toBe('ROOM_NOT_FOUND');

      // Act: valid join
      manager.handleMessage(c2, {
        type: 'ROOM_JOIN',
        roomCode: created!.roomCode,
        displayName: 'Guest',
        deck: { deckId: 'green_deck' },
      });
      expect(s1.lastOfType('MATCH_START')?.roomCode).toBe(created!.roomCode);
      expect(s2.lastOfType('MATCH_START')?.roomCode).toBe(created!.roomCode);

      // Idle timeout on a separate waiting room
      const s3 = new MockSocket();
      const c3 = manager.registerConnection(s3);
      manager.handleMessage(c3, {
        type: 'ROOM_CREATE',
        displayName: 'LonelyHost',
        deck: { deckId: 'black_deck' },
      });
      vi.advanceTimersByTime(5_000);
      expect(s3.lastOfType('MATCH_CLOSED')?.reason).toBe('ROOM_IDLE_TIMEOUT');
    });
  });

  describe('Authoritative Actions & Turn Timers', () => {
    it('enforces turn priority, executes valid actions, and auto-resolves turn timeouts', () => {
      // Arrange
      vi.useFakeTimers();
      const manager = createTestManager({ turnSeconds: 60, shortTurnSeconds: 30 });
      const s1 = new MockSocket();
      const s2 = new MockSocket();
      const c1 = manager.registerConnection(s1);
      const c2 = manager.registerConnection(s2);

      manager.handleMessage(c1, {
        type: 'QUEUE_JOIN',
        displayName: 'P1',
        deck: { deckId: 'white_deck' },
      });
      manager.handleMessage(c2, {
        type: 'QUEUE_JOIN',
        displayName: 'P2',
        deck: { deckId: 'red_deck' },
      });

      // Act: P1 confirms mulligan, P2 times out at 30s -> transitions to PLAYING (MANA_PICK)
      manager.handleMessage(c1, {
        type: 'ACTION',
        action: { type: 'CONFIRM_MULLIGAN', playerId: 'player', replaceInstanceIds: [] },
      });
      vi.advanceTimersByTime(30_000);

      const p1Update = s1.lastOfType('STATE_UPDATE');
      const p2Update = s2.lastOfType('STATE_UPDATE');
      expect(p1Update?.state.phase).toBe('PLAYING');
      expect(p2Update?.state.phase).toBe('PLAYING');
      expect(p1Update?.state.turnStep).toBe('MANA_PICK');

      const p1IsActive = p1Update!.state.activePlayer === 'player';
      const activeSock = p1IsActive ? s1 : s2;
      const activeCid = p1IsActive ? c1 : c2;
      const inactiveSock = p1IsActive ? s2 : s1;
      const inactiveCid = p1IsActive ? c2 : c1;

      // Act: inactive player tries to pick mana -> rejected
      manager.handleMessage(inactiveCid, {
        type: 'ACTION',
        action: { type: 'PICK_TURN_MANA', playerId: 'player', color: 'RED' },
      });
      expect(inactiveSock.lastOfType('ERROR')?.code).toBe('NOT_YOUR_TURN');

      // Act: active player lets 60s MANA_PICK timer expire -> auto-picks primary mana and advances to MAIN_1
      vi.advanceTimersByTime(60_000);
      const afterManaTimeout = activeSock.lastOfType('STATE_UPDATE');
      expect(afterManaTimeout?.state.turnStep).toBe('MAIN_1');
      expect(afterManaTimeout?.state.players.player.manaPickedThisTurn).toBe(true);

      // Act: active player lets 60s MAIN_1 timer expire -> auto END_TURN to opponent
      vi.advanceTimersByTime(60_000);
      const afterEndTurnTimeout = inactiveSock.lastOfType('STATE_UPDATE');
      expect(afterEndTurnTimeout?.state.activePlayer).toBe('player');
      expect(afterEndTurnTimeout?.state.turnStep).toBe('MANA_PICK');
      expect(activeCid).toBeDefined();
    });

    it('retires both board choices in order through timeout and reconnect without leaking keepers', () => {
      vi.useFakeTimers();
      const manager = createTestManager({turnSeconds:2,shortTurnSeconds:2});
      const sockets = [new MockSocket(),new MockSocket()];
      const clients = sockets.map(socket => manager.registerConnection(socket));
      for (const [i,id] of clients.entries()) {
        manager.handleMessage(id,{type:'QUEUE_JOIN',displayName:'Dual '+i,deck:{deckId:'white_deck'}});
      }
      for (const id of clients) {
        manager.handleMessage(id,{type:'ACTION',action:{type:'CONFIRM_MULLIGAN',playerId:'player',replaceInstanceIds:[]}});
      }
      const match = manager['matches'].get(sockets[0].lastOfType('MATCH_START')!.matchId)!;
      const actor=match.state.activePlayer;
      const who=actor==='player'?0:1;
      const other=1-who;
      manager.handleMessage(clients[who],{type:'ACTION',action:{type:'PICK_TURN_MANA',playerId:'player',color:'WHITE'}});
      for (const side of ['player','ai'] as const) {
        for(let i=0;i<3;i++) placeMinionInSlot(match.state,side,getCardDef('squire_token'),side+i,i);
      }
      resolveEffects(match.state,actor,getCardDef('dawn_squire'),'dual-source',undefined,[],0,
        [{type:'BOTH_CHOOSE_SURVIVORS',limit:2,outcome:'DESTROY'}]);
      const originalTurn = match.state.turnNumber;

      manager.handleMessage(clients[other],{type:'ACTION',action:{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:[]}});
      expect(sockets[other].lastOfType('ERROR')?.code).toBe('NOT_YOUR_TURN');
      vi.advanceTimersByTime(2000);
      const waiting=sockets[other].lastOfType('STATE_UPDATE')!;
      expect(waiting.state.pendingBoardKeepChoice?.playerId).toBe('player');
      expect(waiting.state.pendingBoardKeepChoice?.casterKept).toBeUndefined();
      expect(waiting.state.players.ai.board.filter(Boolean)).toHaveLength(3);
      expect(waiting.state.players.player.board.filter(Boolean)).toHaveLength(3);

      const sessionToken=sockets[other].lastOfType('MATCH_START')!.sessionToken;
      manager.unregisterConnection(clients[other]);
      const reconnected=new MockSocket();
      const cid=manager.registerConnection(reconnected);
      manager.handleMessage(cid,{type:'RECONNECT',sessionToken});
      expect(reconnected.lastOfType('MATCH_START')?.state.pendingBoardKeepChoice?.playerId).toBe('player');
      expect(reconnected.lastOfType('MATCH_START')?.state.pendingBoardKeepChoice?.casterKept).toBeUndefined();

      vi.advanceTimersByTime(2000);
      const done=reconnected.lastOfType('STATE_UPDATE')!;
      expect(done.state.pendingBoardKeepChoice).toBeUndefined();
      expect(done.state.turnNumber).toBe(originalTurn);
      expect(done.state.players.player.board.filter(Boolean)).toHaveLength(2);
      expect(done.state.players.ai.board.filter(Boolean)).toHaveLength(2);
    });

    it('preserves a private post-draw choice on reconnect and resolves it before the authoritative timeout', () => {
      vi.useFakeTimers();
      const manager = createTestManager({ turnSeconds: 2, shortTurnSeconds: 2 });
      const sockets = [new MockSocket(), new MockSocket()];
      const clients = sockets.map((socket) => manager.registerConnection(socket));
      for (const [i, id] of clients.entries()) {
        manager.handleMessage(id, { type: 'QUEUE_JOIN', displayName: 'Player ' + i, deck: { deckId: 'white_deck' } });
      }
      for (const id of clients) {
        manager.handleMessage(id, {
          type: 'ACTION',
          action: { type: 'CONFIRM_MULLIGAN', playerId: 'player', replaceInstanceIds: [] },
        });
      }
      const start = sockets[0].lastOfType('MATCH_START')!;
      const match = manager['matches'].get(start.matchId)!;
      const actor = match.state.activePlayer;
      const who = actor === 'player' ? 0 : 1;
      const other = 1 - who;
      manager.handleMessage(clients[who], {
        type: 'ACTION', action: { type: 'PICK_TURN_MANA', playerId: 'player', color: 'WHITE' },
      });

      // Scope the transport fixture to the engine-produced pending choice;
      // card definitions are owned by the release's separate registration step.
      resolveEffects(match.state, actor, getCardDef('dawn_squire'), 'spell-choice', undefined, [], 0, [
        { type: 'DRAW_THEN_CHOOSE_HAND_CARD', count: 3, destination: 'BOTTOM' },
      ]);
      const chosen = match.state.players[actor].hand[0];
      const originalTurn = match.state.turnNumber;
      const sessionToken = sockets[who].lastOfType('MATCH_START')!.sessionToken;
      manager.unregisterConnection(clients[who]);
      const reconnectSocket = new MockSocket();
      const reconnected = manager.registerConnection(reconnectSocket);
      manager.handleMessage(reconnected, { type: 'RECONNECT', sessionToken });
      const afterReconnect = reconnectSocket.lastOfType('MATCH_START')!;
      expect(afterReconnect.state.pendingDrawHandChoice?.playerId).toBe('player');
      expect(afterReconnect.state.players.player.hand[0]).toEqual(chosen);

      manager.handleMessage(clients[other], {
        type: 'ACTION',
        action: { type: 'RESOLVE_DRAW_HAND_CHOICE', playerId: 'player', instanceId: chosen.instanceId },
      });
      expect(sockets[other].lastOfType('ERROR')?.code).toBe('NOT_YOUR_TURN');
      manager.handleMessage(reconnected, {
        type: 'ACTION', action: { type: 'END_TURN', playerId: 'player' },
      });
      expect(reconnectSocket.lastOfType('ERROR')?.code).toBe('ILLEGAL_ACTION');

      vi.advanceTimersByTime(2_000);
      const actorUpdate = reconnectSocket.lastOfType('STATE_UPDATE')!;
      const opponentUpdate = sockets[other].lastOfType('STATE_UPDATE')!;
      expect(actorUpdate.state.turnNumber).toBe(originalTurn + 1);
      expect(actorUpdate.state.pendingDrawHandChoice).toBeUndefined();
      const ownerDeck = actorUpdate.state.players.player.deck;
      expect(ownerDeck[ownerDeck.length - 1]).toEqual(chosen);
      const hiddenDeck = opponentUpdate.state.players.ai.deck;
      expect(hiddenDeck[hiddenDeck.length - 1].cardId).toBe(HIDDEN_CARD_ID);
      expect(hiddenDeck[hiddenDeck.length - 1].instanceId).not.toBe(chosen.instanceId);
      expect(opponentUpdate.state.players.ai.hand.every((card) => card.instanceId.startsWith('fog-1-hand-'))).toBe(true);
      const choiceEvent = opponentUpdate.events.find((event) => event.type === 'DRAW_HAND_CHOICE_RESOLVED');
      expect(choiceEvent).toMatchObject({ playerId: 'ai', destination: 'BOTTOM' });
      expect(choiceEvent).not.toHaveProperty('cardId');
      expect(choiceEvent).not.toHaveProperty('instanceId');
    });

    it('ticks authoritative TICK_CLOCK, syncs TURN_TIMER_SYNC with state.clock, rejects client TICK_CLOCK, and ends match on CLOCK_EXPIRED', async () => {
      // Arrange
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-12-09T10:00:00Z'));
      const playerRepo = new InMemoryPlayerRepository();
      const matchRepo = new InMemoryMatchRepository();
      const manager = createTestManager({
        turnSeconds: 90,
        shortTurnSeconds: 30,
        clockTickMs: 1_000,
        turnSyncIntervalMs: 10_000,
        playerRepo,
        matchRepo,
      });

      const s1 = new MockSocket();
      const s2 = new MockSocket();
      const c1 = manager.registerConnection(s1);
      const c2 = manager.registerConnection(s2);

      manager.handleMessage(c1, { type: 'HELLO', displayName: 'Alice', playerId: 'alice_clock' });
      manager.handleMessage(c2, { type: 'HELLO', displayName: 'Bob', playerId: 'bob_clock' });
      manager.handleMessage(c1, { type: 'QUEUE_JOIN', displayName: 'Alice', deck: { deckId: 'white_deck' } });
      manager.handleMessage(c2, { type: 'QUEUE_JOIN', displayName: 'Bob', deck: { deckId: 'red_deck' } });

      // Transition out of MULLIGAN into PLAYING
      manager.handleMessage(c1, {
        type: 'ACTION',
        action: { type: 'CONFIRM_MULLIGAN', playerId: 'player', replaceInstanceIds: [] },
      });
      manager.handleMessage(c2, {
        type: 'ACTION',
        action: { type: 'CONFIRM_MULLIGAN', playerId: 'player', replaceInstanceIds: [] },
      });

      const startUpdate1 = s1.lastOfType('STATE_UPDATE')!;
      const p1Starts = startUpdate1.state.activePlayer === 'player';
      const activeSock = p1Starts ? s1 : s2;
      const activeCid = p1Starts ? c1 : c2;
      const inactiveSock = p1Starts ? s2 : s1;

      // Reject client-sent TICK_CLOCK
      manager.handleMessage(activeCid, {
        type: 'ACTION',
        action: { type: 'TICK_CLOCK', deltaMs: 500_000 },
      });
      expect(activeSock.lastOfType('ERROR')?.message).toMatch(/server-authoritative/i);

      // Act 1: Advance 10s -> TURN_TIMER_SYNC aligns turnSecondsLeft & projected clock
      vi.advanceTimersByTime(10_000);
      const activeSync = activeSock.lastOfType('TURN_TIMER_SYNC');
      const inactiveSync = inactiveSock.lastOfType('TURN_TIMER_SYNC');
      expect(activeSync).toBeDefined();
      expect(activeSync!.turnSecondsLeft).toBe(80);
      expect(activeSync!.clock).toEqual({
        remainingMs: { player: MATCH_CLOCK_MS - 10_000, ai: MATCH_CLOCK_MS },
        turnRemainingMs: 80_000,
        activeClockPlayer: 'player',
      });
      expect(inactiveSync!.clock).toEqual({
        remainingMs: { player: MATCH_CLOCK_MS, ai: MATCH_CLOCK_MS - 10_000 },
        turnRemainingMs: 80_000,
        activeClockPlayer: 'ai',
      });

      // Act 2: Let turns keep auto-advancing until the first player's 900_000ms clock expires
      // (Each player consumes ~90s per turn; after ~1,800s total, a player's 900s clock reaches 0)
      for (let i = 0; i < 185; i++) {
        vi.advanceTimersByTime(10_000);
        if (s1.lastOfType('STATE_UPDATE')?.state.phase === 'GAME_OVER') {
          break;
        }
      }

      const finalS1 = s1.lastOfType('STATE_UPDATE')!;
      const finalS2 = s2.lastOfType('STATE_UPDATE')!;
      expect(finalS1.state.phase).toBe('GAME_OVER');
      expect(finalS1.state.endReason).toBe('CLOCK_EXPIRED');
      expect(finalS2.state.phase).toBe('GAME_OVER');
      expect(finalS2.state.endReason).toBe('CLOCK_EXPIRED');
      expect(finalS1.state.winner).toBe(finalS2.state.winner === 'PLAYER_WIN' ? 'AI_WIN' : 'PLAYER_WIN');
      expect(finalS1.events.some((e) => e.type === 'GAME_OVER' && e.reason === 'CLOCK_EXPIRED')).toBe(true);

      await Promise.resolve();
      const stats = await matchRepo.getStats();
      expect(stats.totalMatches).toBe(1);
    });
  });

  describe('Reconnect, Grace Expiry, Emotes, Rematch & Persistence', () => {
    it('supports RECONNECT with sessionToken, cancels grace timer, and concedes on grace expiry', async () => {
      // Arrange
      vi.useFakeTimers();
      const playerRepo = new InMemoryPlayerRepository();
      const matchRepo = new InMemoryMatchRepository();
      const manager = createTestManager({ reconnectGraceMs: 60_000, playerRepo, matchRepo });

      const s1 = new MockSocket();
      const s2 = new MockSocket();
      const c1 = manager.registerConnection(s1);
      const c2 = manager.registerConnection(s2);

      manager.handleMessage(c1, {
        type: 'HELLO',
        displayName: 'Alice',
        playerId: 'alice_id',
      });
      manager.handleMessage(c2, {
        type: 'HELLO',
        displayName: 'Bob',
        playerId: 'bob_id',
      });

      manager.handleMessage(c1, {
        type: 'QUEUE_JOIN',
        displayName: 'Alice',
        deck: { deckId: 'white_deck' },
      });
      manager.handleMessage(c2, {
        type: 'QUEUE_JOIN',
        displayName: 'Bob',
        deck: { deckId: 'red_deck' },
      });

      const bobToken = s2.lastOfType('MATCH_START')!.sessionToken;

      // Act 1: Bob disconnects -> Alice notified
      manager.unregisterConnection(c2);
      expect(s1.lastOfType('OPPONENT_DISCONNECTED')).toEqual({
        type: 'OPPONENT_DISCONNECTED',
        graceSeconds: 60,
      });

      // Act 2: Bob reconnects before 60s -> receives MATCH_START(events: []) & Alice notified
      vi.advanceTimersByTime(15_000);
      const s2Reconnected = new MockSocket();
      const c2New = manager.registerConnection(s2Reconnected);
      manager.handleMessage(c2New, { type: 'RECONNECT', sessionToken: bobToken });

      const reStart = s2Reconnected.lastOfType('MATCH_START');
      expect(reStart).toBeDefined();
      expect(reStart!.events).toEqual([]);
      expect(reStart!.seat).toBe('ai');
      expect(s1.lastOfType('OPPONENT_RECONNECTED')).toEqual({
        type: 'OPPONENT_RECONNECTED',
        opponentName: 'Bob',
      });

      // Advance past original 60s mark to verify grace timer was cancelled
      vi.advanceTimersByTime(60_000);
      expect(s1.lastOfType('STATE_UPDATE')?.state.phase ?? 'MULLIGAN').not.toBe('GAME_OVER');

      // Act 3: Bob disconnects again and grace expires -> Alice wins by CONCEDE
      manager.unregisterConnection(c2New);
      vi.advanceTimersByTime(60_000);

      const gameOverUpdate = s1.lastOfType('STATE_UPDATE');
      expect(gameOverUpdate?.state.phase).toBe('GAME_OVER');
      expect(gameOverUpdate?.state.winner).toBe('PLAYER_WIN');
      expect(gameOverUpdate?.state.endReason).toBe('CONCEDE');

      // Verify repository saved summary & player records
      await Promise.resolve();
      const stats = await matchRepo.getStats();
      expect(stats.totalMatches).toBe(1);
      expect(stats.concedes).toBe(1);
      const aliceProfile = await playerRepo.getProfile('alice_id');
      const bobProfile = await playerRepo.getProfile('bob_id');
      expect(aliceProfile?.wins).toBe(1);
      expect(bobProfile?.losses).toBe(1);
    });

    it('rate-limits emotes, sanitizes length <= 40, and restarts match when both request rematch', () => {
      // Arrange
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-12-08T12:00:00Z'));
      const manager = createTestManager();
      const s1 = new MockSocket();
      const s2 = new MockSocket();
      const c1 = manager.registerConnection(s1);
      const c2 = manager.registerConnection(s2);

      manager.handleMessage(c1, {
        type: 'QUEUE_JOIN',
        displayName: 'Alice',
        deck: { deckId: 'white_deck' },
      });
      manager.handleMessage(c2, {
        type: 'QUEUE_JOIN',
        displayName: 'Bob',
        deck: { deckId: 'red_deck' },
      });

      // Act: Emote sanitization + rate limit
      const longEmote = 'Hello <script> world! ' + 'x'.repeat(50);
      manager.handleMessage(c1, { type: 'EMOTE', text: longEmote });
      const emoteSelf = s1.lastOfType('EMOTE_RECEIVED');
      const emoteOpp = s2.lastOfType('EMOTE_RECEIVED');
      expect(emoteSelf?.from).toBe('self');
      expect(emoteOpp?.from).toBe('opponent');
      expect(emoteOpp?.text.length).toBeLessThanOrEqual(40);
      expect(emoteOpp?.text).not.toContain('<');

      // Rapid second emote within 1200ms -> rate limited
      manager.handleMessage(c1, { type: 'EMOTE', text: 'Second!' });
      expect(s1.lastOfType('ERROR')?.code).toBe('RATE_LIMITED');

      vi.advanceTimersByTime(1200);
      manager.handleMessage(c1, { type: 'EMOTE', text: 'Allowed now!' } as ClientMessage);
      expect(s2.lastOfType('EMOTE_RECEIVED')?.text).toBe('Allowed now!');

      // Act: P2 concedes, then both request rematch
      manager.handleMessage(c2, {
        type: 'ACTION',
        action: { type: 'CONCEDE', playerId: 'player' },
      });
      expect(s1.lastOfType('STATE_UPDATE')?.state.phase).toBe('GAME_OVER');

      manager.handleMessage(c1, { type: 'REMATCH_REQUEST' });
      expect(s1.lastOfType('REMATCH_STATE')).toEqual({
        type: 'REMATCH_STATE',
        selfRequested: true,
        opponentRequested: false,
      });
      expect(s2.lastOfType('REMATCH_STATE')).toEqual({
        type: 'REMATCH_STATE',
        selfRequested: false,
        opponentRequested: true,
      });

      manager.handleMessage(c2, { type: 'REMATCH_REQUEST' });
      expect(s1.messagesOfType('MATCH_START')).toHaveLength(2);
      expect(s2.messagesOfType('MATCH_START')).toHaveLength(2);
    });
  });
});
