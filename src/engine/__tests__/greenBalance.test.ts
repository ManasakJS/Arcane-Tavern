import { describe, expect, it } from 'vitest';
import { createEmptyManaPool, createMatch, dispatchAction, getCardDef } from '@/engine';

describe('green creature balance', () => {
  it('opens early counterplay without removing Reach or Poison', () => {
    expect(getCardDef('canopy_archer')).toMatchObject({
      attack: 1, health: 3, keywords: ['REACH'], cost: 2, onDamageStatuses: { poison: 1 },
    });
    expect(getCardDef('venomfang_stalker')).toMatchObject({
      attack: 2, health: 2, cost: 2, onDamageStatuses: { poison: 1, bleeding: 1 },
    });
  });

  it('plays a 3/3 lion for five green mana and retains both 2/2 cubs', () => {
    const { state } = createMatch({ playerDeckId: 'green_deck', aiDeckId: 'blue_deck', seed: 57, aiDifficulty: 'normal' });
    state.phase = 'PLAYING';
    state.turnStep = 'MAIN_1';
    state.activePlayer = 'player';
    state.players.player.hand = [{ instanceId: 'lion', cardId: 'glo-grn-009' }];
    state.players.player.manaPool = { ...createEmptyManaPool(), GREEN: 5 };

    const next = dispatchAction(state, {
      type: 'PLAY_CARD', playerId: 'player', instanceId: 'lion', slotIndex: 3,
    }).state;
    expect(next.players.player.manaPool.GREEN).toBe(0);
    expect(next.players.player.board[3]).toMatchObject({ instanceId: 'lion', attack: 3, health: 3 });
    const cubs = next.players.player.board.filter(minion => minion?.cardId === 'glo-tok-grn-lion-cub');
    expect(cubs).toHaveLength(2);
    for (const cub of cubs) expect(cub).toMatchObject({ attack: 2, health: 2 });
  });
});
