import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { LocaleProvider, localeKey } from '@/i18n/Locale';
import { DeckDoorProvider } from '../DeckDoorTransition';
import { LobbyScreen } from '../LobbyScreen';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.removeItem(localeKey);
});
const door = () => document.querySelector('[data-deck-door]');
function mount(reducedMotion = false) {
  vi.stubGlobal('matchMedia', vi.fn((query: string) => ({
    matches: reducedMotion && query.includes('prefers-reduced-motion'),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })));
  vi.stubGlobal('scrollTo', vi.fn());
  localStorage.setItem(localeKey, 'th');
  render(<LocaleProvider><DeckDoorProvider><LobbyScreen /></DeckDoorProvider></LocaleProvider>);
}

it('reveals the deck page behind two doors, clears the overlay, and does not replay on the current page', () => {
  mount();
  const decks = screen.getByRole('button', { name: 'เด็ค' });
  fireEvent.click(decks);
  expect(screen.queryByRole('heading', { name: 'คลังเด็ค' })).toBeNull();
  expect(door()?.getAttribute('data-phase')).toBe('covering');
  const stage = door()?.querySelector('.deck-door-stage');
  expect(stage?.querySelectorAll('.deck-door-leaf')).toHaveLength(2);
  fireEvent.animationEnd(stage!);
  expect(door()?.getAttribute('data-phase')).toBe('opening');
  expect(screen.getByRole('heading', { name: 'คลังเด็ค' })).toBe(document.activeElement);
  expect(door()?.querySelectorAll('.deck-door-leaf')).toHaveLength(2);
  expect(door()?.getAttribute('aria-hidden')).toBe('true');
  fireEvent.animationEnd(door()!.querySelector('.deck-door-leaf--left')!);
  expect(door()).toBeNull();
  fireEvent.click(decks);
  expect(door()).toBeNull();
});

it('opens deck selection directly when reduced motion is enabled', () => {
  mount(true);
  fireEvent.click(screen.getByRole('button', { name: 'เด็ค' }));
  expect(screen.getByRole('heading', { name: 'คลังเด็ค' })).toBeTruthy();
  expect(door()).toBeNull();
});

it('clears the decorative overlay when navigating away before the animation ends', () => {
  mount();
  fireEvent.click(screen.getByRole('button', { name: 'เด็ค' }));
  expect(door()).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'เล่น' }));
  expect(door()).toBeNull();
});
