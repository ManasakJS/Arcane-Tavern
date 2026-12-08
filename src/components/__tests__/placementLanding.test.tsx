import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMatch } from '@/engine';
import { useGameStore } from '@/store/useGameStore';
import { Battlefield } from '../Battlefield';
import { PlacementLanding } from '../PlacementLanding';
import { RelicZone } from '../RelicZone';

const original = useGameStore.getState();
afterEach(() => act(() => useGameStore.setState(original, true)));

const newMatch = () => createMatch({
  playerDeckId: 'red_deck', aiDeckId: 'blue_deck', aiDifficulty: 'normal', seed: 22,
}).state;

describe('Tabletop placement', () => {
  it('keeps a committed rune through the subsequent event, then removes it without hiding the card', () => {
    const { container, rerender } = render(<PlacementLanding animate><button>Card</button></PlacementLanding>);
    const rune = container.querySelector('.tavern-placement-rune')!;
    expect(rune.getAttribute('aria-hidden')).toBe('true');
    expect(rune.parentElement?.classList.contains('tavern-placement-plane')).toBe(true);
    expect(rune.parentElement?.nextElementSibling?.classList.contains('tavern-placement-landing')).toBe(true);
    rerender(<PlacementLanding animate={false}><button>Card</button></PlacementLanding>);
    expect(container.querySelector('.tavern-placement-rune')).toBe(rune);
    fireEvent.animationEnd(rune.querySelector('.tavern-placement-rune-trace')!);
    expect(container.querySelector('.tavern-placement-rune')).toBe(rune);
    fireEvent.animationEnd(rune);
    expect(container.querySelector('.tavern-placement-rune')).toBeNull();
    expect(screen.getByRole('button', { name: 'Card' })).toBeTruthy();
  });

  it('uses the simpler two-stroke mark in low FX mode', () => {
    act(() => useGameStore.setState({ settings: { ...original.settings, fxQuality: 'low' } }));
    const { container } = render(<PlacementLanding animate><button>Card</button></PlacementLanding>);
    expect(container.querySelector('.tavern-placement-rune')).not.toBeNull();
    expect(container.querySelector('.tavern-placement-glint')).toBeNull();
  });

  it('marks only legal creature and relic choices without changing placement callbacks', () => {
    const commit = vi.fn();
    const gameState = newMatch();
    act(() => useGameStore.setState({
      interaction: {
        mode: 'SLOT_PICK', instanceId: 'in-hand', cardId: 'ember_goblin',
        slotKind: 'CREATURE', validSlots: [1], origin: { x: 0, y: 0 },
      },
      commitSlotPlacement: commit,
    }));
    const { container } = render(<Battlefield gameState={gameState} isDraggingCard={false} />);
    expect(container.querySelectorAll('.tavern-placement-available')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'วางครีเจอร์ลงช่องที่ 2' }));
    expect(commit).toHaveBeenCalledWith(1);

    const pickRelic = vi.fn();
    const relics = render(<RelicZone playerId="player" gameState={gameState} relics={[]} isHumanPriority validSlotPicks={[2]} onPickRelicSlot={pickRelic} />);
    expect(relics.container.querySelectorAll('.tavern-placement-available')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'ติดตั้ง Relic ช่องที่ 3' }));
    expect(pickRelic).toHaveBeenCalledWith(2);
  });
});
