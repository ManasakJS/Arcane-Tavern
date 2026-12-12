import { describe, expect, it } from 'vitest';
import { projectEventsForSeat, projectStateForSeat } from '../../../server/projection';
import { createMatch, dispatchAction, getCardDef, END_TURN_HAND_LIMIT, resolveEffects, type CardEffect, type GameEvent, type GameState } from '..';
import { getHandBurnSeconds } from '../handBurn';

function game(): GameState {
  const cards = Array.from({ length: 40 }, () => 'dawn_squire');
  const { state } = createMatch({ playerDeckId: 'yellow_deck', aiDeckId: 'yellow_deck',
    playerDeckCardIds: cards, aiDeckCardIds: cards, aiDifficulty: 'normal', seed: 42 });
  state.phase = 'PLAYING';
  state.activePlayer = 'player';
  state.turnStep = 'MAIN_1';
  state.clock.activeClockPlayer = 'player';
  state.clock.turnRemainingMs = 200_000;
  state.players.player.hand = [{ instanceId: 'prior', cardId: 'dawn_squire' }];
  return state;
}

function effect(state: GameState, override: CardEffect) {
  const events: GameEvent[] = [];
  resolveEffects(state, 'player', getCardDef('dawn_squire'), 'spell-test', undefined, events, 0, [override]);
  return events;
}

const tick = (state: GameState, deltaMs: number) => dispatchAction(state, { type: 'TICK_CLOCK', deltaMs });

describe('Red hand burn', () => {
  it('marks only one new draw, pauses on the other turn, and grants Flame only once on private exile', () => {
    const state = game();
    const drawn = effect(state, { type: 'DRAW_AND_MARK_BORROWED_EMBER', count: 3 }).filter(e => e.type === 'CARD_DRAWN');
    expect(drawn).toHaveLength(3);
    const marked = state.players.player.hand.filter(c => c.borrowedEmberExpiresAtMs);
    expect(marked).toHaveLength(1);
    expect(drawn.some(e => e.instanceId === marked[0].instanceId)).toBe(true);
    expect(getHandBurnSeconds(state, 'player', marked[0])).toBe(90);
    let next = tick(state, 49_500).state;
    next.activePlayer = 'ai'; // Owner may temporarily have trick priority on the opponent's turn.
    next = tick(next, 90_000).state;
    expect(getHandBurnSeconds(next, 'player', marked[0])).toBe(41);
    const hidden = projectStateForSeat(next, 'ai').players.ai.hand;
    expect(hidden.every(c => c.cardId === 'hidden_card' && !c.borrowedEmberExpiresAtMs)).toBe(true);
    next.activePlayer = 'player';
    next.clock.activeClockPlayer = 'ai'; // Opponent's trick priority still counts for the actual turn owner.
    next = tick(next, 40_499).state;
    expect(next.players.player.hand).toHaveLength(4);
    const expired = tick(next, 1);
    expect(expired.state.players.player.hand).toHaveLength(3);
    expect(expired.state.players.player.graveyard).toHaveLength(0);
    expect(expired.state.players.player.resources.RED).toBe(1);
    expect(projectEventsForSeat(expired.events, 'ai')).toContainEqual(expect.objectContaining({
      type: 'HAND_BURN_EXPIRED', playerId: 'ai', count: 1,
    }));
    expect(JSON.stringify(projectEventsForSeat(expired.events, 'ai'))).not.toContain(marked[0].instanceId);
    expect(tick(expired.state, 1).state.players.player.resources.RED).toBe(1);
  });

  it('marks one freshly drawn card above ten, not an earlier hand card', () => {
    const state = game();
    state.players.player.hand = Array.from({ length: END_TURN_HAND_LIMIT - 1 }, (_, i) => ({
      instanceId: 'held-' + i, cardId: 'dawn_squire',
    }));
    const events = effect(state, { type: 'DRAW_AND_MARK_BORROWED_EMBER', count: 3 });
    const drawn = events.filter(e => e.type === 'CARD_DRAWN');
    expect(drawn).toHaveLength(3);
    expect(events.filter(e => e.type === 'CARD_BURNED')).toHaveLength(0);
    const marked = state.players.player.hand.filter(c => c.borrowedEmberExpiresAtMs);
    expect(marked).toHaveLength(1);
    expect(drawn.map(c=>c.instanceId)).toContain(marked[0].instanceId);
  });

  it('Drill accepts only own hand creatures and never awards Flame on expiration', () => {
    const state = game();
    state.players.player.hand.push({ instanceId: 'spell', cardId: 'glo-dr-04' });
    effect(state, { type: 'TRAIN_MARKED_HAND_CREATURE' });
    const choose = (instanceId: string) => dispatchAction(state, { type: 'RESOLVE_DRAW_HAND_CHOICE', playerId: 'player', instanceId });
    expect(() => choose('spell')).toThrow(/Creature/);
    const result = choose('prior');
    expect(result.state.players.player.hand[0]).toMatchObject({
      handAttackBonus: 2, handHealthPenalty: 1, forgeDrillExpiresAtMs: 90_000,
    });
    const expired = tick(result.state, 90_000);
    expect(expired.state.players.player.hand.map(c => c.instanceId)).toEqual(['spell']);
    expect(expired.state.players.player.resources.RED).toBe(0);
  });

  it('applies the permanent attack bonus and starting health penalty when entering before expiry', () => {
    const state = game();
    const player = state.players.player;
    player.manaPool.WHITE = 10;
    player.manaPool.YELLOW = 10;
    effect(state, { type: 'TRAIN_MARKED_HAND_CREATURE' });
    const { state: trained } = dispatchAction(state, { type: 'RESOLVE_DRAW_HAND_CHOICE', playerId: 'player', instanceId: 'prior' });
    const played = dispatchAction(trained, { type: 'PLAY_CARD', playerId: 'player', instanceId: 'prior', slotIndex: 1 });
    expect(played.state.players.player.hand).toHaveLength(0);
    const def = getCardDef('dawn_squire');
    const unit = played.state.players.player.board[1];
    expect(unit?.attack).toBe(def.attack! + 2);
    expect(unit?.health).toBe(def.health! - 1);
  });
});
