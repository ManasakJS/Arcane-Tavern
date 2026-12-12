import { describe, expect, it } from 'vitest';
import { createEmptyManaPool, createMatch, dispatchAction, getCardDef, END_TURN_HAND_LIMIT, placeMinionInSlot } from '@/engine';
import { nextInt } from '../rng';

const chefId = 'red-rework-flaming-chef';
const campId = 'red-rework-camping-flame';
const rawId = 'red-rework-raw-meat';
const perfectId = 'red-rework-perfect-meat';
const tastyId = 'red-rework-delicious-meat';
const boarId = 'glo-tok-grn-boar-meat';

function match() {
  const { state } = createMatch({ playerDeckId: 'red_deck', aiDeckId: 'black_deck', aiDifficulty: 'normal', seed: 51 });
  state.phase = 'PLAYING';
  state.activePlayer = 'player';
  state.turnStep = 'MAIN_1';
  state.players.player.manaPool = { ...createEmptyManaPool(), RED: 15 };
  state.players.player.hero.hp = 22;
  state.players.player.hand = [];
  return state;
}

function withChef(outcome: number) {
  const state = match();
  const chef = placeMinionInSlot(state, 'player', getCardDef(chefId), 'chef-instance', 0)!;
  chef.summoningSickness = false;
  chef.attack = 8;
  const seed = Array.from({ length: 100 }, (_, i) => i).find(i => nextInt(i, 3).value === outcome);
  if (seed === undefined) throw new Error('No seed found');
  state.rngState = seed;
  return state;
}

const cook = (state: ReturnType<typeof match>) => dispatchAction(state, {
  type: 'ACTIVATE_ABILITY', playerId: 'player', sourceKind: 'MINION',
  instanceId: 'chef-instance', abilityId: 'cook-meat',
});

describe('Flaming Chef and Camping Flame', () => {
  it.each([[0, rawId], [1, perfectId]] as const)('uses seeded roll %i to generate a noncollectible meal', (outcome, cardId) => {
    const state = withChef(outcome);
    const expected = nextInt(state.rngState, 3).nextState;
    const result = cook(state);
    expect(result.state.rngState).toBe(expected);
    const owner = result.state.players.player;
    expect(owner.hand.map(c => c.cardId)).toEqual([cardId]);
    expect(owner.hero.hp).toBe(22);
    expect(owner.board[0]?.tapped).toBe(true);
    expect(getCardDef(cardId).collectible).toBe(false);
    expect(state.players.player.hand).toHaveLength(0);
    expect(() => cook(result.state)).toThrow(/tapped/i);
  });

  it('burnt result damages its own hero with current attack before the tap event', () => {
    const state = withChef(2);
    const result = cook(state);
    const damageIndex = result.events.findIndex(e => e.type === 'DAMAGE_DEALT');
    expect(damageIndex).toBeGreaterThanOrEqual(0);
    expect(damageIndex).toBeLessThan(result.events.findIndex(e => e.type === 'CREATURE_TAPPED'));
    expect(result.events[damageIndex]).toMatchObject({
      type: 'DAMAGE_DEALT', sourceCardId: chefId, sourceInstanceId: 'chef-instance',
      target: { kind: 'HERO', playerId: 'player' }, amount: 8,
    });
    expect(result.state.players.player.hero.hp).toBe(14);
    expect(result.state.players.player.hand).toHaveLength(0);
  });

  it('generates food even with ten held, without putting it into the graveyard', () => {
    const state = withChef(0);
    state.players.player.hand = Array.from({ length: END_TURN_HAND_LIMIT }, (_, i) => ({ instanceId: 'h' + i, cardId: boarId }));
    const result = cook(state);
    expect(result.state.players.player.hand.slice(0, END_TURN_HAND_LIMIT)).toEqual(state.players.player.hand);
    expect(result.state.players.player.hand).toHaveLength(END_TURN_HAND_LIMIT+1);
    expect(result.state.players.player.graveyard).toEqual(state.players.player.graveyard);
  });

  it('only transforms matching own-hand Sorceries, in place, preserving instance identity', () => {
    const state = match();
    const beforeDeck = state.players.player.deck = [{ instanceId: 'deck-meat', cardId: boarId }];
    const beforeEnemyHand = state.players.ai.hand = [{ instanceId: 'enemy-meat', cardId: rawId }];
    state.players.player.hand = [
      { instanceId: 'camp', cardId: campId },
      { instanceId: 'first-meat', cardId: rawId, expiresAtTurn: 999 },
      { instanceId: 'non-meat', cardId: 'lightning_bolt' },
      { instanceId: 'second-meat', cardId: boarId },
    ];
    const result = dispatchAction(state, { type: 'PLAY_CARD', playerId: 'player', instanceId: 'camp' });
    expect(result.state.players.player.hand).toEqual([
      { instanceId: 'first-meat', cardId: tastyId, expiresAtTurn: 999 },
      { instanceId: 'non-meat', cardId: 'lightning_bolt' },
      { instanceId: 'second-meat', cardId: tastyId },
    ]);
    expect(result.state.players.player.deck).toEqual(beforeDeck);
    expect(result.state.players.ai.hand).toEqual(beforeEnemyHand);
    const next = dispatchAction(result.state, {
      type: 'PLAY_CARD', playerId: 'player', instanceId: 'first-meat', target: { kind: 'HERO', playerId: 'player' },
    });
    expect(next.state.players.player.hero.hp).toBe(28);
  });

  it.each([[rawId, 19], [perfectId, 27]] as const)('has the right effect when playing %s', (cardId, hp) => {
    const state = match();
    state.players.player.hand = [{ instanceId: 'meal', cardId }];
    const result = dispatchAction(state, { type: 'PLAY_CARD', playerId: 'player', instanceId: 'meal' });
    expect(result.state.players.player.hero.hp).toBe(hp);
  });
});
