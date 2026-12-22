import { describe, expect, it } from 'vitest';
import { createCardPractice } from '../cardPractice';
import { dispatchAction } from '../reducer';

describe('collection card practice', () => {
  it('sets up on the player turn and plays the real Meteor against one chosen hero', () => {
    const setup = createCardPractice('gbr-v2-red-130', 77)!;
    const instance = setup.players.player.hand[0];
    expect(setup.turnStep).toBe('MAIN_1');
    expect(setup.players.ai.board.filter(Boolean)).toHaveLength(2);
    const result = dispatchAction(setup, {
      type: 'PLAY_CARD', playerId: 'player', instanceId: instance.instanceId,
      target: { kind: 'HERO', playerId: 'ai' },
    });
    expect(result.events.some(e => e.type === 'SPELL_CAST' && e.cardId === 'gbr-v2-red-130')).toBe(true);
    expect(result.state.players.ai.hero.hp).toBe(setup.players.ai.hero.hp - 12);
    expect(result.state.players.player.manaPool.RED).toBe(0);
    const reset = createCardPractice('gbr-v2-red-130', 77)!;
    expect(reset).toEqual(setup);
    expect(createCardPractice('red-rework-meteor',77)).toBeNull();
    expect(reset.players.ai.hero.hp).toBe(40);
  });

  it('accepts a visible generated creature without saving a deck, and rejects unknown ids', () => {
    const game = createCardPractice('squire_token', 91)!;
    const result = dispatchAction(game, {
      type: 'PLAY_CARD', playerId: 'player', instanceId: game.players.player.hand[0].instanceId, slotIndex: 3,
    });
    expect(result.state.players.player.board[3]?.cardId).toBe('squire_token');
    expect(createCardPractice('no-such-card')).toBeNull();
  });
});
