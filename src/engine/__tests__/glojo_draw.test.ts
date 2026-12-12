import { describe, expect, it } from 'vitest';
import { projectEventsForSeat, projectStateForSeat } from '../../../server/projection';
import {
  createMatch, dispatchAction, getCardDef, nextInt, resolveEffects,
  END_TURN_HAND_LIMIT, type CardEffect, type GameEvent, type GameState, type PlayerId,
} from '..';

function mainPhase(): GameState {
  const allCopies = Array.from({ length: 30 }, () => 'dawn_squire');
  const { state: initial } = createMatch({
    playerDeckId: 'yellow_deck', aiDeckId: 'yellow_deck',
    playerDeckCardIds: allCopies, aiDeckCardIds: allCopies, aiDifficulty: 'normal', seed: 42,
  });
  const one = dispatchAction(initial, { type: 'CONFIRM_MULLIGAN', playerId: 'player', replaceInstanceIds: [] });
  const two = dispatchAction(one.state, { type: 'CONFIRM_MULLIGAN', playerId: 'ai', replaceInstanceIds: [] });
  return dispatchAction(two.state, { type: 'PICK_TURN_MANA', playerId: two.state.activePlayer, color: 'YELLOW' }).state;
}

function resolve(state: GameState, owner: PlayerId, effect: CardEffect): GameEvent[] {
  const events: GameEvent[] = [];
  resolveEffects(state, owner, getCardDef('dawn_squire'), 'spell-in-test', undefined, events, 0, [effect]);
  return events;
}

function nextTurn(state: GameState) {
  const ready = state.turnStep === 'MANA_PICK'
    ? dispatchAction(state, { type: 'PICK_TURN_MANA', playerId: state.activePlayer, color: 'YELLOW' }).state
    : state;
  return dispatchAction(ready, { type: 'END_TURN', playerId: ready.activePlayer });
}

describe('GLOJO draws', () => {
  it('black draws and deals ordinary self damage rather than piercing armor', () => {
    const state = mainPhase();
    const owner = state.activePlayer;
    const player = state.players[owner];
    const hp = player.hero.hp;
    player.hero.armor = 1;
    const events: GameEvent[] = [];
    resolveEffects(state, owner, getCardDef('dawn_squire'), 'spell-in-test', undefined, events, 0, [
      { type: 'DRAW_CARDS', count: 3 },
      { type: 'SELF_DAMAGE', amount: 2 },
    ]);
    expect(events.map((e) => e.type)).toEqual(['CARD_DRAWN', 'CARD_DRAWN', 'CARD_DRAWN', 'DAMAGE_DEALT']);
    expect(player.hero.armor).toBe(0);
    expect(player.hero.hp).toBe(hp - 1);
    expect(state.stats.damageDealt[owner]).toBe(0);
  });

  it('red draws three, deterministically marks one of those draws, and makes its mark private online', () => {
    const state = mainPhase();
    const owner = state.activePlayer;
    const hand = state.players[owner].hand;
    const prior = hand.map((c) => c.instanceId);
    const selected = state.players[owner].deck[nextInt(state.rngState, 3).value].instanceId;
    const events = resolve(state, owner, { type: 'DRAW_CARDS_WITH_RED_EXPIRY', count: 3, turns: 3 });
    expect(hand).toHaveLength(prior.length + 3);
    expect(hand.filter((c) => c.expiresAtTurn !== undefined)).toEqual([
      { instanceId: selected, cardId: 'dawn_squire', expiresAtTurn: state.turnNumber + 3 },
    ]);
    const otherSeat = owner === 'ai' ? 'player' : 'ai';
    expect(projectStateForSeat(state, otherSeat).players.ai.hand.find((c) => c.instanceId === selected)).toEqual({
      instanceId: selected, cardId: 'hidden_card',
    });
    expect(projectStateForSeat(state, owner).players.player.hand.find((c) => c.instanceId === selected)?.expiresAtTurn)
      .toBe(state.turnNumber + 3);
    expect(projectEventsForSeat(events, otherSeat).filter((e) => e.type === 'CARD_DRAWN').map((e) => e.cardId))
      .toEqual(['hidden_card', 'hidden_card', 'hidden_card']);
  });

  it('red expires on the third global transition and awards exactly one red resource without a graveyard entry or public card ID', () => {
    const state = mainPhase();
    const owner = state.activePlayer;
    resolve(state, owner, { type: 'DRAW_CARDS_WITH_RED_EXPIRY', count: 3, turns: 3 });
    const original = state.players[owner].hand.find((c) => c.expiresAtTurn !== undefined)!;
    expect(original).toBeDefined();
    const t2 = nextTurn(state), t3 = nextTurn(t2.state), t4 = nextTurn(t3.state), t5 = nextTurn(t4.state);
    expect(t2.state.players[owner].hand).toContainEqual(original);
    expect(t3.state.players[owner].hand).toContainEqual(original);
    expect(t3.state.players[owner].resources.RED).toBe(0);
    expect(t4.state.players[owner].hand).not.toContainEqual(original);
    expect(t4.state.players[owner].graveyard).toEqual([]);
    expect(t4.state.players[owner].resources.RED).toBe(1);
    expect(t4.state.players[owner].resources.YELLOW).toBe(0);
    expect(t4.events.find((e) => e.type === 'RESOURCE_GAINED')).toMatchObject({
      type: 'RESOURCE_GAINED', playerId: owner, color: 'RED', amount: 1, newTotal: 1,
    });
    expect(t4.events.find((e) => e.type === 'RESOURCE_GAINED')).not.toHaveProperty('sourceCardId');
    expect(t5.state.players[owner].resources.RED).toBe(1);
    expect(state.players[owner].resources.RED).toBe(0);
  });

  it('red permanently disarms a played card, even when the same instance bounces back to hand', () => {
    const state = mainPhase();
    const owner = state.activePlayer;
    resolve(state, owner, { type: 'DRAW_CARDS_WITH_RED_EXPIRY', count: 3, turns: 3 });
    const marked = state.players[owner].hand.find((c) => c.expiresAtTurn !== undefined)!;
    const played = dispatchAction(state, { type: 'PLAY_CARD', playerId: owner, instanceId: marked.instanceId });
    expect(played.state.players[owner].board.some((m) => m?.instanceId === marked.instanceId)).toBe(true);
    played.state.players[owner].hand.push({ instanceId: 'test-wave', cardId: 'unsummon_wave' });
    played.state.players[owner].manaPool.BLUE = 1;
    played.state.players[owner].maxManaPool.BLUE = 1;
    const bounced = dispatchAction(played.state, {
      type: 'PLAY_CARD', playerId: owner, instanceId: 'test-wave',
      target: { kind: 'MINION', instanceId: marked.instanceId },
    });
    expect(bounced.state.players[owner].hand.find((c) => c.instanceId === marked.instanceId)).toEqual({
      instanceId: marked.instanceId, cardId: marked.cardId,
    });
    const reachedDeadline = nextTurn(nextTurn(nextTurn(bounced.state).state).state).state;
    expect(reachedDeadline.players[owner].resources.RED).toBe(0);
    expect(reachedDeadline.players[owner].hand.some((c) => c.instanceId === marked.instanceId)).toBe(true);
  });

  it('red marks one newly drawn card even above ten without changing older cards', () => {
    const state = mainPhase();
    const owner = state.activePlayer;
    state.players[owner].hand = Array.from({ length: END_TURN_HAND_LIMIT - 1 }, (_, i) => ({
      cardId: 'dawn_squire', instanceId: 'held-' + i,
    }));
    const next = state.players[owner].deck.slice(0, 3);
    const events = resolve(state, owner, { type: 'DRAW_CARDS_WITH_RED_EXPIRY', count: 3, turns: 3 });
    const marked = state.players[owner].hand.filter(c=>c.expiresAtTurn !== undefined);
    expect(marked).toHaveLength(1);
    expect(next.map(c=>c.instanceId)).toContain(marked[0].instanceId);
    expect(events.filter((e) => e.type === 'CARD_DRAWN')).toHaveLength(3);
    expect(state.players[owner].graveyard).toHaveLength(0);
    expect(state.players[owner].resources.RED).toBe(0);

    const secondEvents = resolve(state, owner, { type: 'DRAW_CARDS_WITH_RED_EXPIRY', count: 3, turns: 3 });
    expect(secondEvents.filter((e) => e.type === 'CARD_DRAWN')).toHaveLength(3);
    expect(state.players[owner].hand.filter((c) => c.expiresAtTurn !== undefined)).toHaveLength(2);
  });

  it('gray waits three global transitions even if the other side is active at the deadline', () => {
    const state = mainPhase();
    const owner = state.activePlayer;
    const events = resolve(state, owner, { type: 'SCHEDULE_DRAW_CARDS', count: 4, turns: 3 });
    expect(events.filter((e) => e.type === 'CARD_DRAWN')).toHaveLength(0);
    const t2 = nextTurn(state), t3 = nextTurn(t2.state), t4 = nextTurn(t3.state);
    expect(t2.events.filter((e) => e.type === 'CARD_DRAWN' && e.playerId === owner)).toHaveLength(0);
    expect(t3.events.filter((e) => e.type === 'CARD_DRAWN' && e.playerId === owner)).toHaveLength(1);
    expect(t4.state.activePlayer).not.toBe(owner);
    expect(t4.events.filter((e) => e.type === 'CARD_DRAWN' && e.playerId === owner)).toHaveLength(4);
    expect(nextTurn(t4.state).events.filter((e) => e.type === 'CARD_DRAWN' && e.playerId === owner)).toHaveLength(1);
  });
});
