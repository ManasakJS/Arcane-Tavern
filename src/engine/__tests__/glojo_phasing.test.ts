import { describe, expect, it, vi } from 'vitest';
import { createMatch, dispatchAction, createEmptyManaPool, createEmptyStatuses,
  type CardDefinition, type MinionInstance, type PlayerId, END_TURN_HAND_LIMIT } from '@/engine';
import { cleanupEndOfTurn, startTurn } from '../effects';
import type { GameEvent } from '../events';

vi.mock('../cardRegistry', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../cardRegistry')>();
  const fixture = (id: string): CardDefinition | undefined => {
    const untilEnd = id === 'glo-ctl-gry-13';
    const enemy = untilEnd || id === 'glo-ctl-gry-01';
    if (!enemy && id !== 'glo-ctl-gry-08') return undefined;
    return {
      id, type: enemy ? 'SORCERY' : 'INSTANT', name: id, nameEn: id, color: 'GRAY',
      colors: ['GRAY'], cost: 3, manaCost: {colored: {GRAY: 1}, generic: 2},
      targetRequirement: enemy ? 'ENEMY_MINION' : 'FRIENDLY_MINION',
      ...(untilEnd ? {creatureTargetFilter: {minAttack: 4}} : {}),
      effects: [{type: 'PHASE_TARGET_UNTIL_OWNER_TURN', ...(untilEnd ? {returnAt: 'END'} : {})}],
      keywords: [], collectible: true, description: '', rarity: 'RARE',
      art: {theme: 'nature', emblem: 'test', accentColor: '#000', bgGradient: '#000'},
    };
  };
  return {
    ...actual,
    getCardDef: (id: string) => fixture(id) ?? actual.getCardDef(id),
    getCardDefView: (id: string) => fixture(id) ?? actual.getCardDefView(id),
    findCardDefView: (id: string) => fixture(id) ?? actual.findCardDefView(id),
    findCardDef: (id: string) => fixture(id) ?? actual.findCardDef(id),
  };
});

const opposite = (p: PlayerId): PlayerId => p === 'player' ? 'ai' : 'player';

function minion(instanceId: string, ownerId: PlayerId, slotIndex: number,
  cardId = 'iron_golem'): MinionInstance {
  return {
    instanceId, ownerId, slotIndex, cardId, attack: 4, health: 3, maxHealth: 6,
    baseAttack: 4, baseHealth: 6, armor: 2, keywords: [], statuses: createEmptyStatuses(),
    tapped: true, summoningSickness: false, activatedUsedThisTurn: false,
    tempAttackBonus: 0, tempHealthBonus: 0, tempKeywords: [],
  };
}

function scene(caster: PlayerId, card: string) {
  const {state} = createMatch({playerDeckId: 'green_deck', aiDeckId: 'green_deck',
    aiDifficulty: 'normal', seed: 817});
  state.activePlayer = caster;
  state.turnStep = 'MAIN_1';
  state.phase = 'PLAYING';
  state.players[caster].hand = [{instanceId: 'spell', cardId: card}];
  state.players[caster].manaPool = {...createEmptyManaPool(), GRAY: 10};
  return state;
}

const cast = (state: ReturnType<typeof scene>, caster: PlayerId, target: string) =>
  dispatchAction(state, {type: 'PLAY_CARD', playerId: caster, instanceId: 'spell',
    target: {kind: 'MINION', instanceId: target}});

describe('GLOJO owner-turn phasing', () => {
  it.each([
    ['player', 'glo-ctl-gry-01', true], ['ai', 'glo-ctl-gry-01', true],
    ['player', 'glo-ctl-gry-08', false], ['ai', 'glo-ctl-gry-08', false],
  ] as const)('returns original %s target only at its owner turn (%s)', (caster, card, enemy) => {
    const owner = enemy ? opposite(caster) : caster;
    const state = scene(caster, card);
    state.players[owner].board[3] = minion('subject', owner, 3, 'aeon_chronomancer');
    state.players[opposite(owner)].board[3] = minion('wrong-side', opposite(owner), 3);
    expect(() => cast(state, caster, 'wrong-side')).toThrow();
    const result = cast(state, caster, 'subject');
    expect(result.state.players[owner].board[3]).toBeNull();
    expect(result.events.map(e => e.type)).toContain('CREATURE_PHASED_OUT');
    expect(result.state.players[owner].phasedOut[0]?.minion.instanceId).toBe('subject');
    expect(cast(JSON.parse(JSON.stringify(state)), caster, 'subject')).toEqual(result);
    const events: GameEvent[] = [];
    startTurn(result.state, opposite(owner), events);
    expect(result.state.players[owner].board[3]).toBeNull();
    expect(events.some(e => e.type === 'CREATURE_PHASED_IN')).toBe(false);
    events.length = 0;
    startTurn(result.state, owner, events);
    expect(result.state.players[owner].board[3]).toMatchObject({
      instanceId: 'subject', cardId: 'aeon_chronomancer', ownerId: owner,
      slotIndex: 3, attack: 4, health: 3, maxHealth: 6, armor: 2, tapped: false,
    });
    expect(events.filter(e => 'instanceId' in e && e.instanceId === 'subject').map(e => e.type))
      .toEqual(['CREATURE_PHASED_IN']);
    expect(result.state.players[owner].phasedOut).toHaveLength(0);
  });

  it.each(['player','ai'] as const)('keeps the creature out through the whole next owner turn, for caster %s', caster => {
    const owner = opposite(caster);
    const initial = scene(caster, 'glo-ctl-gry-13');
    initial.players[owner].board[1] = minion('subject', owner, 1, 'aeon_chronomancer');
    initial.players[owner].board[2] = {...minion('too-weak', owner, 2), attack: 3};
    expect(() => cast(initial, caster, 'too-weak')).toThrow();
    let {state} = cast(initial, caster, 'subject');
    const end = (playerId: PlayerId) => {
      state.turnStep = 'MAIN_2';
      const result = dispatchAction(state, {type: 'END_TURN', playerId});
      state = result.state;
      return result.events;
    };
    expect(end(caster).some(e => e.type === 'CREATURE_PHASED_IN')).toBe(false);
    expect(state.activePlayer).toBe(owner);
    expect(state.players[owner].board[1]).toBeNull();
    const events = end(owner);
    expect(state.players[owner].board[1]).toMatchObject({instanceId: 'subject', armor: 2, health: 3});
    expect(events.some(e => e.type === 'CREATURE_PHASED_IN')).toBe(true);
    expect(events.some(e => e.type === 'CARD_DRAWN' && e.playerId === owner)).toBe(false);
    expect(events.findIndex(e => e.type === 'CREATURE_PHASED_IN')).toBeLessThan(events.findIndex(e => e.type === 'TURN_STARTED'));
  });

  it('retries a blocked end-of-turn return at a later owner end, not an owner start', () => {
    const original = scene('player', 'glo-ctl-gry-13');
    original.players.ai.board[3] = minion('token', 'ai', 3, 'squire_token');
    let {state} = cast(original, 'player', 'token');
    state.players.ai.board = state.players.ai.board.map((_, slot) => minion(`fill${slot}`, 'ai', slot));
    const end = (playerId: PlayerId) => {
      state.turnStep = 'MAIN_2';
      state = dispatchAction(state, {type: 'END_TURN', playerId}).state;
    };
    end('player'); end('ai');
    expect(state.players.ai.phasedOut[0]?.turnsRemaining).toBe(0);
    state.players.ai.board[3] = null;
    end('player');
    expect(state.players.ai.board[3]).toBeNull();
    end('ai');
    expect(state.players.ai.board[3]).toMatchObject({instanceId: 'token'});
  });

  it('phases a declared blocker during combat without turning the attack into an unblocked hit', () => {
    const state = scene('player', 'glo-ctl-gry-08');
    state.activePlayer = 'ai';
    state.turnStep = 'COMBAT_TRICKS';
    state.players.ai.hand = [];
    state.players.ai.board[0] = minion('attacker', 'ai', 0);
    state.players.player.board[0] = minion('blocker', 'player', 0);
    state.combat = {
      attackingPlayer: 'ai', defendingPlayer: 'player', attackers: ['attacker'],
      blockers: {attacker: ['blocker']}, blockedSnapshot: {attacker: true},
      priorityPlayer: 'player', tricksPassedBy: [],
    };
    const next = cast(state, 'player', 'blocker').state;
    expect(next.turnStep).toBe('MAIN_2');
    expect(next.players.player.board[0]).toBeNull();
    expect(next.players.player.hero.hp).toBe(state.players.player.hero.hp);
    expect(next.players.ai.board[0]?.health).toBe(state.players.ai.board[0]?.health);
  });

  it('keeps a token when board and hand are full, then returns it to closest slot with lower index winning ties', () => {
    const original = scene('player', 'glo-ctl-gry-08');
    original.players.player.board[3] = minion('token', 'player', 3, 'squire_token');
    const {state} = cast(original, 'player', 'token');
    const owner = state.players.player;
    owner.board = owner.board.map((_, slot) => minion(`fill${slot}`, 'player', slot));
    owner.hand = Array.from({length: END_TURN_HAND_LIMIT}, (_, i) => ({instanceId: `hand${i}`, cardId: 'iron_golem'}));
    Object.assign(owner.phasedOut[0].minion, {attack: 9, tempAttackBonus: 5});
    cleanupEndOfTurn(state, [], 'player');
    const firstEvents: GameEvent[] = [];
    startTurn(state, 'player', firstEvents);
    expect(state.players.player.phasedOut[0]).toMatchObject({turnsRemaining: 0, minion: {instanceId: 'token'}});
    expect(firstEvents.some(e => e.type === 'CREATURE_PHASED_IN')).toBe(false);
    const replay = JSON.parse(JSON.stringify(state)) as typeof state;
    const finish = (match: typeof state) => {
      match.players.player.board[2] = match.players.player.board[4] = null;
      const events: GameEvent[] = [];
      startTurn(match, 'ai', events);
      expect(match.players.player.board[2]).toBeNull();
      startTurn(match, 'player', events);
      expect(match.players.player.board[2]).toMatchObject({instanceId: 'token', cardId: 'squire_token', attack: 4, tempAttackBonus: 0});
      expect(match.players.player.phasedOut).toHaveLength(0);
      expect(match.players.player.hand.some(c => c.instanceId === 'token')).toBe(false);
      return events;
    };
    expect(finish(state)).toEqual(finish(replay));
    expect(state).toEqual(replay);
  });
});
