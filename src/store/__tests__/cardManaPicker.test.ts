import { describe, expect, it } from 'vitest';
import { createEmptyManaPool, createMatch, getCardDef, placeMinionInSlot } from '@/engine';
import { useGameStore } from '@/store/useGameStore';

function setup(id: string) {
  const { state } = createMatch({ playerDeckId: 'red_deck', aiDeckId: 'red_deck',
    aiDifficulty: 'normal', seed: 25 });
  state.phase = 'PLAYING';
  state.activePlayer = 'player';
  state.turnStep = 'MAIN_1';
  state.players.player.hand = [{ cardId: id, instanceId: 'spell' }];
  state.players.player.manaPool = { ...createEmptyManaPool(), RED: 3, BLUE: 7, WHITE: 2 };
  state.players.player.maxManaPool = { ...state.players.player.manaPool };
  placeMinionInSlot(state, 'ai', getCardDef('glo-grn-013'), 'target', 3);
  useGameStore.setState({gameState: state, displayState: state, isAnimating: false,
    interaction: {mode: 'IDLE'}, xPicker: null});
  return state;
}

describe('client X payment flow', () => {
  it('uses the discounted instance price when the player opens the picker', () => {
    const state = setup('radiant_aegis_x');
    state.players.player.hand[0].coloredManaDiscount = {WHITE: 1};
    useGameStore.getState().selectHandCard('spell');
    expect(useGameStore.getState().xPicker?.maxX).toBe(2);
  });

  it('offers a target after choosing X and consumes only the chosen red mana on cast', () => {
    setup('blaze_x_invocation');
    useGameStore.getState().playCard('spell');
    expect(useGameStore.getState().xPicker?.maxX).toBe(3);
    useGameStore.getState().confirmXPicker(3);
    expect(useGameStore.getState().interaction).toMatchObject({mode: 'CARD_TARGET', pendingXValue: 3});
    expect(useGameStore.getState().gameState?.players.player.manaPool.RED).toBe(3);
    useGameStore.getState().commitTarget({ kind: 'MINION', instanceId: 'target' });
    expect(useGameStore.getState().gameState?.players.player.manaPool).toMatchObject({RED: 0, BLUE: 7});
  });
});
