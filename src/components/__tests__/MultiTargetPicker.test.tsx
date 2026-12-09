import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMatch, getCardDef, placeMinionInSlot, type GameState } from '@/engine';
import { LocaleProvider } from '@/i18n/Locale';
import { useGameStore } from '@/store/useGameStore';
import { MultiTargetPicker } from '../MultiTargetPicker';

const originalState = useGameStore.getState();

afterEach(() => {
  cleanup();
  act(() => useGameStore.setState(originalState, true));
});

function createMultiTargetTestState(cardId: string): { state: GameState; instanceId: string } {
  const { state } = createMatch({
    playerDeckId: 'black_deck',
    aiDeckId: 'white_deck',
    aiDifficulty: 'normal',
    seed: 42,
  });
  state.phase = 'PLAYING';
  state.activePlayer = 'player';
  state.turnStep = 'MAIN_1';
  state.players.player.manaPool.BLACK = 6;
  state.players.player.manaPool.GREEN = 6;
  state.players.player.manaPool.WHITE = 6;
  state.players.player.manaPool.YELLOW = 6;

  const instanceId = 'test_multi_spell';
  state.players.player.hand = [{ instanceId, cardId }];
  placeMinionInSlot(state, 'player', getCardDef('squire_token'), 'ally_0', 0);
  placeMinionInSlot(state, 'player', getCardDef('squire_token'), 'ally_1', 1);
  placeMinionInSlot(state, 'ai', getCardDef('dawn_squire'), 'enemy_2', 2);
  placeMinionInSlot(state, 'ai', getCardDef('dawn_squire'), 'enemy_3', 3);

  return { state, instanceId };
}

describe('MultiTargetPicker 2.5D side-separated selection', () => {
  it('separates Enemy (top) and Ally (bottom) zones with a divider and 2.5D floating cards', () => {
    const { state, instanceId } = createMultiTargetTestState('glo-ctl-blk-08');
    const playCard = vi.fn();

    act(() => {
      useGameStore.setState({
        gameMode: 'BOT',
        isAnimating: false,
        playCard,
        multiTargetPicker: { instanceId, cardId: 'glo-ctl-blk-08' },
      });
    });

    const { container } = render(
      <LocaleProvider>
        <MultiTargetPicker state={state} />
      </LocaleProvider>,
    );

    const zonesWrap = container.querySelector('.mtp-zones')!;
    expect(zonesWrap).toBeTruthy();

    const enemyZone = screen.getByRole('region', { name: 'ฝั่งศัตรู' });
    const allyZone = screen.getByRole('region', { name: 'ฝั่งเรา' });
    expect(enemyZone.getAttribute('data-target-side')).toBe('ai');
    expect(allyZone.getAttribute('data-target-side')).toBe('player');
    expect(enemyZone.classList.contains('mtp-zone--enemy')).toBe(true);
    expect(allyZone.classList.contains('mtp-zone--ally')).toBe(true);

    // Enemy zone is rendered above the divider, and Ally zone below it
    const children = Array.from(zonesWrap.children);
    expect(children[0]).toBe(enemyZone);
    expect(children[1].classList.contains('mtp-divider')).toBe(true);
    expect(children[2]).toBe(allyZone);

    // Painted 2.5D floating cards inside each side zone
    const enemyButtons = within(enemyZone).getAllByRole('button');
    const allyButtons = within(allyZone).getAllByRole('button');
    expect(enemyButtons).toHaveLength(2);
    expect(allyButtons).toHaveLength(2);
    expect(enemyButtons[0].classList.contains('mtp-card-btn')).toBe(true);
    expect(allyButtons[0].classList.contains('mtp-card-btn')).toBe(true);

    // Select one ally and one enemy -> confirm enables and casts with both targets
    const confirmBtn = screen.getByRole('button', { name: 'ร่ายโดยไม่เลือกเป้าหมาย' }) as HTMLButtonElement;
    expect(confirmBtn.disabled).toBe(true);

    fireEvent.click(allyButtons[0]);
    fireEvent.click(enemyButtons[0]);

    expect(allyButtons[0].getAttribute('aria-pressed')).toBe('true');
    expect(enemyButtons[0].getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('เลือกแล้ว 2/2')).toBeTruthy();

    const castBtn = screen.getByRole('button', { name: 'ยืนยันและร่าย' }) as HTMLButtonElement;
    expect(castBtn.disabled).toBe(false);
    fireEvent.click(castBtn);

    expect(playCard).toHaveBeenCalledWith(instanceId, {
      targets: [
        { kind: 'MINION', instanceId: 'ally_0' },
        { kind: 'MINION', instanceId: 'enemy_2' },
      ],
      xValue: undefined,
      slotIndex: undefined,
    });
  });

  it('renders only the applicable side zone without a divider for single-side multi-target cards', () => {
    const { state, instanceId } = createMultiTargetTestState('glo-grn-027');

    act(() => {
      useGameStore.setState({
        gameMode: 'BOT',
        isAnimating: false,
        multiTargetPicker: { instanceId, cardId: 'glo-grn-027' },
      });
    });

    const { container } = render(
      <LocaleProvider>
        <MultiTargetPicker state={state} />
      </LocaleProvider>,
    );

    expect(screen.queryByRole('region', { name: 'ฝั่งศัตรู' })).toBeNull();
    expect(screen.getByRole('region', { name: 'ฝั่งเรา' })).toBeTruthy();
    expect(container.querySelector('.mtp-divider')).toBeNull();
  });
});
