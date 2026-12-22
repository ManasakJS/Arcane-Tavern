// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HIDDEN_CARD_ID, type ServerMessage } from '../protocol';
import { computeProjectedPlayOptions } from '../playOptions';
import { RoomManager, type ClientConnection } from '../roomManager';
import { getDeckPreset } from '../../src/engine/cardRegistry';
import { createMatch } from '../../src/engine/reducer';
import { createEmptyStatuses } from '../../src/engine/status';

class TestSocket implements ClientConnection {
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

describe('server bot match & projected play options', () => {
  const managers: RoomManager[] = [];

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    for (const m of managers.splice(0)) {
      m.dispose();
    }
    vi.useRealTimers();
  });

  it('starts a real engine bot match, respects Fog-of-War, returns QUERY_PLAY_OPTIONS, and drives AI turns', () => {
    const rm = new RoomManager({
      turnSeconds: 60,
      shortTurnSeconds: 30,
      seedFn: () => 777,
    });
    managers.push(rm);

    const sock = new TestSocket();
    const cid = rm.registerConnection(sock);
    rm.handleMessage(cid, { type: 'HELLO', displayName: 'JoeUnity' });
    rm.handleMessage(cid, {
      type: 'BOT_MATCH_START',
      displayName: 'JoeUnity',
      deck: { deckId: 'white_deck' },
      aiDeckId: 'red_deck',
      aiDifficulty: 'hard',
    });

    const matchStart = sock.lastOfType('MATCH_START');
    expect(matchStart).toBeDefined();
    expect(matchStart!.state.phase).toBe('MULLIGAN');
    expect(matchStart!.state.players.ai.mulliganDone).toBe(true);
    expect(matchStart!.state.players.player.mulliganDone).toBe(false);
    expect(matchStart!.state.players.ai.hand.every((c) => c.cardId === HIDDEN_CARD_ID)).toBe(true);
    expect(matchStart!.state.players.player.hand.every((c) => c.cardId !== HIDDEN_CARD_ID)).toBe(true);

    rm.handleMessage(cid, {
      type: 'ACTION',
      action: { type: 'CONFIRM_MULLIGAN', playerId: 'player', replaceInstanceIds: [] },
    });

    const afterMulligan = sock.lastOfType('STATE_UPDATE');
    expect(afterMulligan).toBeDefined();
    expect(afterMulligan!.state.phase).toBe('PLAYING');

    const advanceUntilPlayerManaPick = () => {
      for (let i = 0; i < 24; i += 1) {
        const cur = sock.lastOfType('STATE_UPDATE')!.state;
        if (cur.activePlayer === 'player' && cur.turnStep === 'MANA_PICK') return cur;
        if (cur.turnStep === 'DECLARE_BLOCKERS' && cur.combat?.defendingPlayer === 'player') {
          rm.handleMessage(cid, {
            type: 'ACTION',
            action: { type: 'CONFIRM_BLOCKERS', playerId: 'player', assignments: {} },
          });
        } else if (cur.turnStep === 'COMBAT_TRICKS' && cur.combat?.priorityPlayer === 'player') {
          rm.handleMessage(cid, {
            type: 'ACTION',
            action: { type: 'PASS_COMBAT_TRICKS', playerId: 'player' },
          });
        } else {
          vi.advanceTimersByTime(450);
        }
      }
      return sock.lastOfType('STATE_UPDATE')!.state;
    };

    const playerTurnStart = advanceUntilPlayerManaPick();
    expect(playerTurnStart.activePlayer).toBe('player');
    expect(playerTurnStart.turnStep).toBe('MANA_PICK');

    rm.handleMessage(cid, { type: 'QUERY_PLAY_OPTIONS', requestId: 'q1' });
    const opts = sock.messagesOfType('PLAY_OPTIONS_RESULT').find((m) => m.requestId === 'q1');
    expect(opts).toBeDefined();
    expect(opts!.options.actingSeat).toBe('player');
    expect(opts!.options.manaPickColors.length).toBe(7);

    rm.handleMessage(cid, {
      type: 'ACTION',
      action: { type: 'PICK_TURN_MANA', playerId: 'player', color: 'WHITE' },
    });

    const afterMana = sock.lastOfType('STATE_UPDATE')!;
    expect(afterMana.state.turnStep).toBe('MAIN_1');
    expect(afterMana.state.players.player.manaPool.WHITE).toBeGreaterThanOrEqual(1);

    const turnBeforeEnd = afterMana.state.turnNumber;
    rm.handleMessage(cid, {
      type: 'ACTION',
      action: { type: 'END_TURN', playerId: 'player' },
    });

    const latestState = advanceUntilPlayerManaPick();
    expect(latestState.players.ai.hand.every((c) => c.cardId === HIDDEN_CARD_ID)).toBe(true);
    expect(latestState.turnNumber).toBeGreaterThan(turnBeforeEnd);
    expect(latestState.activePlayer).toBe('player');
  });

  it('supports instant rematch and clean cleanup on bot matches without polluting PvP stats', async () => {
    const rm = new RoomManager({ seedFn: () => 99 });
    managers.push(rm);

    const sock = new TestSocket();
    const cid = rm.registerConnection(sock);
    rm.handleMessage(cid, { type: 'HELLO', displayName: 'JoeUnity' });
    rm.handleMessage(cid, {
      type: 'BOT_MATCH_START',
      displayName: 'JoeUnity',
      deck: { deckId: 'yellow_deck' },
      aiDeckId: 'blue_deck',
      aiDifficulty: 'normal',
    });

    rm.handleMessage(cid, { type: 'ACTION', action: { type: 'CONCEDE', playerId: 'player' } });
    const ended = sock.lastOfType('STATE_UPDATE');
    expect(ended!.state.phase).toBe('GAME_OVER');
    expect(ended!.state.winner).toBe('AI_WIN');

    expect((await rm.getMatchRepository().getRecentMatches()).length).toBe(0);

    rm.handleMessage(cid, { type: 'REMATCH_REQUEST' });
    expect(sock.messagesOfType('MATCH_START').length).toBe(2);

    rm.handleMessage(cid, { type: 'LEAVE_MATCH' });
    expect(sock.lastOfType('MATCH_CLOSED')?.reason).toBe('LEFT_MATCH');
    expect(rm.getLobbyStats().activeMatches).toBe(0);
  });

  it('exposes Ember Overheat, Ember Spirit grave fuel, Ember Emperor commands, and Time Cast modes in playOptions', () => {
    const { state } = createMatch({
      seed: 1234,
      playerDeckId: 'white_deck',
      aiDeckId: 'red_deck',
      aiDifficulty: 'hard',
    });
    state.phase = 'PLAYING';
    state.activePlayer = 'player';
    state.turnStep = 'MAIN_1';
    state.turnNumber = 4;
    state.players.player.manaPickedThisTurn = true;
    state.players.player.manaPool.RED = 12;
    state.players.player.manaPool.GRAY = 12;
    state.players.player.maxManaPool.RED = 12;
    state.players.player.maxManaPool.GRAY = 7;
    state.players.player.resources.RED = 6;
    state.players.player.hero.hp = 10;

    state.players.player.hand = [
      { instanceId: 'h_overheat', cardId: 'dec13-ember-015' }, // Overheat 3 Sorcery
      { instanceId: 'h_spirit', cardId: 'dec13-ember-011' },   // Ember Spirit
      { instanceId: 'h_coin', cardId: 'dec13-time-002' },      // Time Coin
      { instanceId: 'h_watcher', cardId: 'dec13-time-012' },   // Time Watcher
      { instanceId: 'h_pledge', cardId: 'dec13-time-010' },    // Time Pledge
      { instanceId: 'h_travel', cardId: 'dec13-time-013' },    // Time Traveler
      { instanceId: 'h_travel_ret', cardId: 'dec13-time-013', timeReturnX: 3 },
    ];
    state.players.player.graveyard = [
      { instanceId: 'g_red_creature', cardId: 'dec13-ember-006' }, // collectible non-token red creature
      { instanceId: 'g_red_spell', cardId: 'dec13-ember-015' },    // spell -> excluded from Ember Spirit fuel
    ];
    state.players.player.board[3] = {
      instanceId: 'b_emperor',
      cardId: 'dec13-ember-014',
      ownerId: 'player',
      slotIndex: 3,
      attack: 16,
      health: 12,
      maxHealth: 12,
      baseAttack: 16,
      baseHealth: 12,
      armor: 4,
      keywords: [],
      statuses: createEmptyStatuses(),
      tapped: false,
      summoningSickness: false,
      activatedUsedThisTurn: false,
      enteredBoardAtTurn: 2,
      tempAttackBonus: 0,
      tempHealthBonus: 0,
      tempKeywords: [],
    };

    const opts = computeProjectedPlayOptions(state, 'player');
    const byId = new Map(opts.playableHand.map((x) => [x.instanceId, x]));

    expect(byId.get('h_overheat')?.emberOverheatCost).toBe(3);
    expect(byId.get('h_overheat')?.emberOverheatCanPayHp).toBe(true);
    expect(byId.get('h_overheat')?.emberOverheatCanPayFlame).toBe(true);

    expect(byId.get('h_spirit')?.emberGraveFuel?.map((f) => f.instanceId)).toEqual(['g_red_creature']);

    expect(byId.get('h_coin')?.timeCastMode).toBe('COIN');
    expect(byId.get('h_coin')?.timeCastMin).toBe(1);
    expect(byId.get('h_coin')?.timeCastMax).toBe(10);

    expect(byId.get('h_watcher')?.timeCastMode).toBe('WATCHER');
    expect(byId.get('h_pledge')?.timeCastMode).toBe('PLEDGE');
    expect(byId.get('h_pledge')?.timeCastMin).toBe(5);
    expect(byId.get('h_pledge')?.timeCastMax).toBe(10);

    expect(byId.get('h_travel')?.timeCastMode).toBe('TRAVEL');
    expect(byId.get('h_travel')?.timeCastMax).toBe(7);
    expect(byId.get('h_travel_ret')?.timeCastMode).toBeUndefined();

    const empAbility = opts.playableAbilities.find((a) => a.instanceId === 'b_emperor');
    expect(empAbility).toBeDefined();
    expect(empAbility!.valid).toBe(true);
    expect(empAbility!.emberCommandOptions?.length).toBe(3);
    expect(empAbility!.emberCommandOptions?.every((c) => c.valid)).toBe(true);
  });

  it('accepts custom 40-card OnlineDeckSubmission in BOT_MATCH_START and rejects invalid custom decks', () => {
    const rm = new RoomManager({ seedFn: () => 515 });
    managers.push(rm);

    const sock = new TestSocket();
    const cid = rm.registerConnection(sock);
    rm.handleMessage(cid, { type: 'HELLO', displayName: 'DeckBuilderUnity' });

    const preset = getDeckPreset('white_deck');
    rm.handleMessage(cid, {
      type: 'BOT_MATCH_START',
      displayName: 'DeckBuilderUnity',
      deck: {
        deckId: 'custom_unity_test',
        deckName: 'Unity Custom 40',
        cardIds: [...preset.cardIds],
        colors: ['WHITE'],
      },
      aiDeckId: 'red_deck',
      aiDifficulty: 'normal',
    });

    const started = sock.lastOfType('MATCH_START');
    expect(started).toBeDefined();
    expect(started!.state.phase).toBe('MULLIGAN');

    rm.handleMessage(cid, { type: 'LEAVE_MATCH' });

    rm.handleMessage(cid, {
      type: 'BOT_MATCH_START',
      displayName: 'DeckBuilderUnity',
      deck: {
        deckId: 'custom_invalid',
        deckName: 'Bad Deck',
        cardIds: ['dawn_squire', 'dawn_squire'],
        colors: ['WHITE'],
      },
      aiDeckId: 'red_deck',
      aiDifficulty: 'normal',
    });

    const err = sock.lastOfType('ERROR');
    expect(err).toBeDefined();
    expect(err!.code).toBe('INVALID_DECK');
  });

  it('supports PVE_MATCH_START, CARD_PRACTICE_START, and TUTORIAL_START / TUTORIAL_ADVANCE', () => {
    const rm = new RoomManager({ seedFn: () => 888 });
    managers.push(rm);

    const sock = new TestSocket();
    const cid = rm.registerConnection(sock);
    rm.handleMessage(cid, { type: 'HELLO', displayName: 'UnityWaveC' });

    // 1. PvE Stage Start (white-01)
    rm.handleMessage(cid, {
      type: 'PVE_MATCH_START',
      displayName: 'UnityWaveC',
      npcId: 'white-01',
      deck: { deckId: 'white_deck' },
    });
    const pveStart = sock.lastOfType('MATCH_START');
    expect(pveStart).toBeDefined();
    expect(pveStart!.state.pveObjective?.id).toBe('white-01');
    expect(pveStart!.state.pveObjective?.status).toBe('ACTIVE');
    rm.handleMessage(cid, { type: 'LEAVE_MATCH' });

    // 2. Retired card rejection and live Card Practice Start.
    rm.handleMessage(cid, {type:'CARD_PRACTICE_START',displayName:'UnityWaveC',cardId:'dec13-ember-015'});
    expect(sock.lastOfType('ERROR')?.code).toBe('INVALID_CARD');
    rm.handleMessage(cid, {
      type: 'CARD_PRACTICE_START',
      displayName: 'UnityWaveC',
      cardId: 'gbr-v2-red-071',
    });
    const pracStart = sock.lastOfType('MATCH_START');
    expect(pracStart).toBeDefined();
    expect(pracStart!.state.phase).toBe('PLAYING');
    expect(pracStart!.state.turnStep).toBe('MAIN_1');
    expect(pracStart!.state.players.player.hand.some((c) => c.cardId === 'gbr-v2-red-071')).toBe(true);
    expect(pracStart!.state.players.player.manaPool.RED).toBeGreaterThanOrEqual(20);
    rm.handleMessage(cid, { type: 'LEAVE_MATCH' });

    // 3. Guided Tutorial Start & Advance
    rm.handleMessage(cid, { type: 'TUTORIAL_START', displayName: 'UnityWaveC' });
    const tutStep0 = sock.lastOfType('TUTORIAL_STEP');
    expect(tutStep0).toBeDefined();
    expect(tutStep0!.stepIndex).toBe(0);
    expect(tutStep0!.lessonId).toBe('mulligan');
    expect(tutStep0!.completed).toBe(false);

    rm.handleMessage(cid, { type: 'TUTORIAL_ADVANCE', lessonId: 'mulligan' });
    const tutStep1 = sock.lastOfType('TUTORIAL_STEP');
    expect(tutStep1!.stepIndex).toBe(1);
    expect(tutStep1!.lessonId).toBe('confirm-hand');
  });

  it('respects turnTimerEnabled=false for BOT_MATCH_START without creating an active turn timer', () => {
    const rm = new RoomManager({ seedFn: () => 999, shortTurnSeconds: 1, turnSeconds: 1 });
    managers.push(rm);

    const sock = new TestSocket();
    const cid = rm.registerConnection(sock);
    rm.handleMessage(cid, { type: 'HELLO', displayName: 'NoTimerBot' });
    rm.handleMessage(cid, {
      type: 'BOT_MATCH_START',
      displayName: 'NoTimerBot',
      deck: { deckId: 'white_deck' },
      aiDeckId: 'red_deck',
      aiDifficulty: 'normal',
      turnTimerEnabled: false,
    });

    const startMsg = sock.lastOfType('MATCH_START');
    expect(startMsg).toBeDefined();
    expect(startMsg!.state.phase).toBe('MULLIGAN');
    const internalMatch = (rm as unknown as { matches: Map<string, { turnTimer: unknown; botTurnTimerDisabled?: boolean }> })
      .matches.get(startMsg!.matchId);
    expect(internalMatch?.botTurnTimerDisabled).toBe(true);
    expect(internalMatch?.turnTimer).toBeNull();
  });

  it('preserves active bot match across transient disconnect, restores via RECONNECT with PLAY_OPTIONS_RESULT, and cleans up after grace expiry', () => {
    vi.useFakeTimers();
    try {
      const rm = new RoomManager({ seedFn: () => 777, reconnectGraceMs: 5_000 });
      managers.push(rm);

      const sock1 = new TestSocket();
      const cid1 = rm.registerConnection(sock1);
      rm.handleMessage(cid1, { type: 'HELLO', displayName: 'ReconnectUser' });
      rm.handleMessage(cid1, {
        type: 'BOT_MATCH_START',
        displayName: 'ReconnectUser',
        deck: { deckId: 'white_deck' },
        aiDeckId: 'red_deck',
        aiDifficulty: 'normal',
      });

      const startMsg = sock1.lastOfType('MATCH_START')!;
      expect(startMsg.sessionToken).toBeTruthy();

      // Transient disconnect
      rm.unregisterConnection(cid1);
      expect(rm.getLobbyStats().activeMatches).toBe(1);

      // Reconnect before grace expires
      const sock2 = new TestSocket();
      const cid2 = rm.registerConnection(sock2);
      rm.handleMessage(cid2, { type: 'HELLO', displayName: 'ReconnectUser' });
      rm.handleMessage(cid2, { type: 'RECONNECT', sessionToken: startMsg.sessionToken });

      const reStart = sock2.lastOfType('MATCH_START');
      const reOpts = sock2.lastOfType('PLAY_OPTIONS_RESULT');
      expect(reStart?.matchId).toBe(startMsg.matchId);
      expect(reOpts?.requestId).toBe('reconnect');

      // Disconnect again and let grace expire -> cleans up bot match without PvP stats
      rm.unregisterConnection(cid2);
      vi.advanceTimersByTime(5_500);
      expect(rm.getLobbyStats().activeMatches).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});
