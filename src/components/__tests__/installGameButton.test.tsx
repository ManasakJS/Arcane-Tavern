import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { LocaleProvider, localeKey } from '@/i18n/Locale';
import { InstallGameButton } from '../InstallGameButton';

function mount() {
  localStorage.setItem(localeKey, 'th');
  render(<LocaleProvider><InstallGameButton /></LocaleProvider>);
}

afterEach(() => {
  cleanup();
  localStorage.removeItem(localeKey);
});

it('only shows the button when the browser can prompt, and consumes each offer once', () => {
  mount();
  expect(screen.queryByRole('button')).toBeNull();
  const prompt = vi.fn().mockResolvedValue(undefined);
  const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt });
  act(() => { window.dispatchEvent(event); });
  expect(event.defaultPrevented).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: /ติดตั้งเกม/ }));
  expect(prompt).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('button')).toBeNull();
});

it('removes the button when Chrome installs through its own menu', () => {
  mount();
  act(() => { window.dispatchEvent(Object.assign(new Event('beforeinstallprompt'), { prompt: vi.fn() })); });
  expect(screen.getByRole('button', { name: /ติดตั้งเกม/ })).toBeTruthy();
  act(() => { window.dispatchEvent(new Event('appinstalled')); });
  expect(screen.queryByRole('button')).toBeNull();
});
