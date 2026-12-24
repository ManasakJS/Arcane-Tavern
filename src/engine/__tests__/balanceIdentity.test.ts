import { describe, expect, it } from 'vitest';
import { createEmptyManaPool, createMatch, dispatchAction, getAllCards, getAllDecks, getCardDef } from '@/engine';
import { placeMinionInSlot } from '@/engine/effects';
import { getEffectiveCreatureStats } from '@/engine/positioning';
import { validateDeckSubmission } from '../../../server/deckValidator';

const cheapFlying = (color: string) => getAllCards().filter(c =>
  c.collectible && !c.retired && c.color === color && c.type === 'CREATURE' && c.cost <= 3 && c.keywords.includes('FLYING'));

describe('three-color balance pass', () => {
  it('makes White the early flying color and gives Blue a grounded water identity', () => {
    expect(cheapFlying('WHITE').map(c=>c.id)).toEqual(expect.arrayContaining(['dec11-white-011','dec11-white-012']));
    expect(cheapFlying('BLUE').length).toBeLessThanOrEqual(cheapFlying('WHITE').length);
    expect(getCardDef('wind_drake').onDamageStatuses).toEqual({ wet: 1 });
    expect(getCardDef('cloud_seer').effects).toEqual([{ type: 'DRAW_CARDS', count: 1 }]);
  });
  it('preserves all 76 playable 40-card presets', () => {
    expect(getAllDecks()).toHaveLength(76);
    for (const d of getAllDecks()) {
      expect(validateDeckSubmission({ deckId: d.id, cardIds: d.cardIds }).cardIds).toHaveLength(40);
    }
  });
  it('gives slow presets neutral anti-air without taking away their engines', () => {
    const watcher = getCardDef('ex-neutral-012');
    expect(watcher).toMatchObject({ cost: 2, attack: 1, health: 3, color: 'COLORLESS', keywords: ['REACH'] });
    const decks = new Map(getAllDecks().map(deck => [deck.id, deck.cardIds]));
    expect(decks.get('black_deck')).toContain('dec12-black-020');
    expect(decks.get('gray_deck')).toContain('gray-v2-016');
    expect(decks.get('gray_deck')).toContain('ex-neutral-012');
    expect(decks.get('pair_black_gray')).toContain('gray-v2-089');
    expect(decks.get('pair_black_gray')?.some(id=>getCardDef(id).keywords.includes('REACH'))).toBe(true);
    expect(decks.get('pair_blue_red')).toContain('dec11-blue-015');
    expect(decks.get('pair_blue_red')?.filter(id => id === 'ex-neutral-010')).toHaveLength(3);
  });

  it('keeps Flying and Haste identities while opening opportunities to respond', () => {
    expect(getCardDef('sky_griffin')).toMatchObject({ health: 2, keywords: ['FLYING'] });
    expect(getCardDef('dawn_chorister').effects).toContainEqual({ type: 'HEAL_HERO', amount: 1 });
    expect(getCardDef('spark_striker')).toMatchObject({ attack: 1, keywords: ['HASTE', 'FIRST_STRIKE'] });
    expect(getCardDef('fire_elemental')).toMatchObject({ cost: 5, manaCost: { colored: { RED: 5 } } });
    expect(getCardDef('ex-red-005').finalTrigger).toContainEqual({ type: 'SUMMON_TOKEN', tokenCardId: 'smoldering_spark_token', count: 1 });
    expect(getCardDef('ex-gray-017').keywords).toContain('REACH');
  });

  it('counts four global turns for White attack debuffs and refreshes instead of stacking', () => {
    const { state } = createMatch({ playerDeckId: 'white_deck', aiDeckId: 'red_deck', seed: 17, aiDifficulty: 'hard' });
    state.phase = 'PLAYING';
    state.turnStep = 'MAIN_1';
    state.activePlayer = 'player';
    state.turnNumber = 8;
    state.players.player.hand = ['first', 'second'].map(instanceId => ({ cardId: 'ex-white-011', instanceId }));
    state.players.player.manaPool = { ...createEmptyManaPool(), WHITE: 10 };
    placeMinionInSlot(state, 'ai', getCardDef('iron_golem'), 'enemy', 0);
    const cast = (current: typeof state, instanceId: string) => dispatchAction(current, {
      type: 'PLAY_CARD', playerId: 'player', instanceId, target: { kind: 'MINION', instanceId: 'enemy' },
    }).state;
    const attackAt = (current: typeof state, turnNumber: number) => {
      const minion = current.players.ai.board[0];
      if (!minion) throw new Error('Expected Iron Golem to stay on the board');
      return getEffectiveCreatureStats({
        ...current, turnNumber, activePlayer: turnNumber % 2 === 0 ? 'player' : 'ai',
      }, minion).attack;
    };

    const first = cast(state, 'first');
    expect([8, 9, 10, 11, 12].map(turn => attackAt(first, turn))).toEqual([0, 0, 0, 0, 2]);
    const refreshed = cast({ ...first, turnNumber: 10 }, 'second');
    expect(refreshed.players.ai.board[0]?.timedAttackReductions).toHaveLength(1);
    expect([10, 11, 12, 13, 14].map(turn => attackAt(refreshed, turn))).toEqual([0, 0, 0, 0, 2]);
    expect(getCardDef('glo-ctl-wht-08').effects).toContainEqual(expect.objectContaining({
      type: 'REDUCE_ATTACK', duration: 'COMBAT',
    }));
  });

  it('summons a ready Berserker but not an immediately attacking Spark, without changing the old token', () => {
    const { state } = createMatch({ playerDeckId: 'red_deck', aiDeckId: 'white_deck', seed: 41, aiDifficulty: 'hard' });
    state.phase = 'PLAYING'; state.turnStep = 'MAIN_1'; state.activePlayer = 'player';
    state.players.player.hand = [{cardId:'magma_berserker',instanceId:'test-berserker'}];
    state.players.player.manaPool = {...createEmptyManaPool(),RED:3};
    const next = dispatchAction(state,{type:'PLAY_CARD',playerId:'player',instanceId:'test-berserker',slotIndex:3}).state;
    expect(next.players.player.board[3]?.summoningSickness).toBe(false);
    const spark = next.players.player.board.find(m => m?.cardId === 'smoldering_spark_token');
    expect(spark).toMatchObject({ attack: 2, health: 1, summoningSickness: true, keywords: [] });
    expect(getCardDef('ember_spark_token').keywords).toContain('HASTE');
  });
});
