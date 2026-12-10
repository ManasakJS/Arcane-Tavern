import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { localeKey, LocaleProvider } from '@/i18n/Locale';
import { useAuthStore } from '@/store/useAuthStore';
import { useGameStore } from '@/store/useGameStore';
import { AuthModal } from '../AuthModal';

const originalAuthState = useAuthStore.getState();
const originalGameState = useGameStore.getState();

afterEach(() => {
  cleanup();
  localStorage.removeItem(localeKey);
  act(() => {
    useAuthStore.setState(originalAuthState, true);
    useGameStore.setState(originalGameState, true);
  });
});

describe('AuthModal', () => {
  it('renders Guest sign-in options, registration tab, and submits email sign-in', async () => {
    localStorage.setItem(localeKey, 'en');
    const signInEmail = vi.fn().mockResolvedValue(true);
    const signInGoogle = vi.fn().mockResolvedValue(true);

    act(() => {
      useAuthStore.setState({
        authModalOpen: true,
        status: 'GUEST',
        firebaseConfigured: true,
        user: null,
        profile: null,
        signInEmail,
        signInGoogle,
      });
    });

    render(
      <LocaleProvider>
        <AuthModal />
      </LocaleProvider>,
    );

    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByText('Sign In & Cloud Decks')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Continue with Google/i }));
    expect(signInGoogle).toHaveBeenCalledWith('en');

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'joe@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'secret123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Sign In with Email/i }));
    expect(signInEmail).toHaveBeenCalledWith('joe@example.com', 'secret123', 'en');

    fireEvent.click(screen.getByRole('button', { name: 'Create Account' }));
    expect(screen.getByLabelText('Display Name (optional)')).toBeTruthy();
  });

  it('renders authenticated profile stats, cloud deck count, and sign-out action', () => {
    localStorage.setItem(localeKey, 'en');
    const signOut = vi.fn().mockResolvedValue(undefined);
    const updateDisplayName = vi.fn().mockResolvedValue(true);

    act(() => {
      useGameStore.setState({ customDecks: [] });
      useAuthStore.setState({
        authModalOpen: true,
        status: 'AUTHENTICATED',
        firebaseConfigured: true,
        user: {
          uid: 'uid_joe',
          email: 'joe@example.com',
          displayName: 'Joe',
          photoURL: null,
          providerIds: ['google.com'],
        },
        profile: {
          id: 'uid_joe',
          displayName: 'Joe',
          mmr: 1125,
          wins: 7,
          losses: 2,
          draws: 1,
          createdAt: 1000,
          updatedAt: 2000,
        },
        maxCloudDecks: 20,
        syncStatus: 'SYNCED',
        signOut,
        updateDisplayName,
      });
    });

    render(
      <LocaleProvider>
        <AuthModal />
      </LocaleProvider>,
    );

    expect(screen.getByText('Duelist Account')).toBeTruthy();
    expect(screen.getByText('1125')).toBeTruthy();
    expect(screen.getByText('7')).toBeTruthy();
    expect(screen.getByText(/Cloud Custom Decks: 0 \/ 20/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Sign Out/i }));
    expect(signOut).toHaveBeenCalledTimes(1);
  });
});
