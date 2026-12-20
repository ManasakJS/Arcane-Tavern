import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { OnlineLobbyModal } from '../OnlineLobbyModal';
import { LocaleProvider } from '@/i18n/Locale';
import { useGameStore } from '@/store/useGameStore';
import { useAuthStore } from '@/store/useAuthStore';

vi.mock('@/net/rankedConfig', () => ({ spark: true, rankedPvpEnabled: true }));
const oldGame = useGameStore.getState();
const oldAuth = useAuthStore.getState();
afterEach(() => {
  cleanup();
  useGameStore.setState(oldGame, true);
  useAuthStore.setState(oldAuth, true);
});
it('starts a ranked search from the main online screen without showing a room-code input', () => {
  const joinQuickMatch = vi.fn();
  const leaveQuickMatch = vi.fn();
  const setAuthModalOpen = vi.fn();
  useGameStore.setState({ joinQuickMatch, leaveQuickMatch, connectOnline: vi.fn() });
  useAuthStore.setState({ status: 'AUTHENTICATED', setAuthModalOpen });
  render(<LocaleProvider><OnlineLobbyModal open onClose={() => {}} /></LocaleProvider>);
  expect(screen.getByRole('tab', { selected: true }).textContent).toMatch(/PvP รับทอง|Ranked PvP/i);
  expect(screen.queryByRole('button', { name: /เข้าร่วมห้อง|join room/i })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /ค้นหาคู่ต่อสู้|find opponent/i }));
  expect(joinQuickMatch).toHaveBeenCalledTimes(1);
  expect(setAuthModalOpen).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('tab', { name: /Private Room|เล่นกับเพื่อน/i }));
  expect(screen.getByRole('button', { name: /เข้าร่วมห้อง|join room/i })).toBeTruthy();
});
