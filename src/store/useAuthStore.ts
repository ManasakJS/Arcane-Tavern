import { create } from 'zustand';
import {
  getCurrentIdToken,
  isFirebaseConfigured,
  mapFirebaseAuthError,
  registerWithEmail,
  sendPasswordReset,
  signInWithEmail,
  signInWithGoogle,
  signOutFirebase,
  subscribeAuthState,
  type AuthUserSummary,
} from '@/auth/firebaseClient';
import type { DeckPreset } from '@/engine/types';
import {
  AccountApiError,
  deleteCloudDeck,
  fetchCloudDecks,
  fetchMyProfile,
  saveCloudDeck,
  syncLocalDecksToCloud,
  updateMyDisplayName,
  type ClientPlayerProfile,
} from '@/net/accountApi';
import { onlineClient } from '@/net/onlineClient';
import {
  loadCachedCloudDecks,
  loadCustomDecks,
  saveCachedCloudDecks,
} from '@/storage/customDecks';
import {
  registerGameStoreAuthHooks,
  useGameStore,
} from '@/store/useGameStore';

export type AuthStatus = 'IDLE' | 'LOADING' | 'AUTHENTICATED' | 'GUEST';
export type DeckSyncStatus = 'IDLE' | 'SYNCING' | 'SYNCED' | 'ERROR';

export interface AuthStoreState {
  status: AuthStatus;
  firebaseConfigured: boolean;
  user: AuthUserSummary | null;
  profile: ClientPlayerProfile | null;
  maxCloudDecks: number;
  syncStatus: DeckSyncStatus;
  syncNotice: string | null;
  error: string | null;
  busy: boolean;
  authModalOpen: boolean;

  initAuth: () => () => void;
  setAuthModalOpen: (open: boolean) => void;
  clearError: () => void;
  clearSyncNotice: () => void;
  signInGoogle: (locale?: 'th' | 'en') => Promise<boolean>;
  signInEmail: (email: string, password: string, locale?: 'th' | 'en') => Promise<boolean>;
  registerEmail: (
    email: string,
    password: string,
    displayName?: string,
    locale?: 'th' | 'en',
  ) => Promise<boolean>;
  sendResetEmail: (email: string, locale?: 'th' | 'en') => Promise<boolean>;
  signOut: () => Promise<void>;
  updateDisplayName: (displayName: string) => Promise<boolean>;
  refreshProfile: () => Promise<void>;
  refreshCloudDecksFromServer: () => Promise<void>;
}

let activeAuthUnsub: (() => void) | null = null;
let authListenerUsers = 0;
let activeHydrateGeneration = 0;

function syncDeckHooksRegistration(): void {
  registerGameStoreAuthHooks({
    persistCustomDeck: (deck) => {
      const authState = useAuthStore.getState();
      if (authState.status !== 'AUTHENTICATED' || !authState.user) {
        return false;
      }
      const uid = authState.user.uid;
      const currentDecks = useGameStore.getState().customDecks;
      const existingIdx = currentDecks.findIndex((d) => d.id === deck.id);
      const nextCache =
        existingIdx >= 0
          ? currentDecks.map((d, idx) => (idx === existingIdx ? deck : d))
          : [deck, ...currentDecks];
      saveCachedCloudDecks(uid, nextCache);

      void (async () => {
        useAuthStore.setState({ syncStatus: 'SYNCING', error: null });
        try {
          const token = await getCurrentIdToken();
          if (!token) throw new Error('Missing authentication token');
          const serverDecks = await saveCloudDeck(token, deck);
          if (useAuthStore.getState().user?.uid !== uid) return;
          saveCachedCloudDecks(uid, serverDecks);
          useGameStore.getState().setCustomDecks(serverDecks);
          useAuthStore.setState({ syncStatus: 'SYNCED' });
        } catch (err) {
          if (useAuthStore.getState().user?.uid !== uid) return;
          const message =
            err instanceof AccountApiError && err.code === 'DECK_LIMIT_REACHED'
              ? `Cloud deck limit reached (${useAuthStore.getState().maxCloudDecks} max)`
              : err instanceof Error
                ? err.message
                : 'Failed to save deck to cloud';
          useAuthStore.setState({ syncStatus: 'ERROR', error: message });
          await useAuthStore.getState().refreshCloudDecksFromServer();
        }
      })();

      return true;
    },

    removeCustomDeck: (deckId) => {
      const authState = useAuthStore.getState();
      if (authState.status !== 'AUTHENTICATED' || !authState.user) {
        return false;
      }
      const uid = authState.user.uid;
      const filtered = useGameStore
        .getState()
        .customDecks.filter((d) => d.id !== deckId);
      saveCachedCloudDecks(uid, filtered);

      void (async () => {
        useAuthStore.setState({ syncStatus: 'SYNCING', error: null });
        try {
          const token = await getCurrentIdToken();
          if (!token) throw new Error('Missing authentication token');
          const serverDecks = await deleteCloudDeck(token, deckId);
          if (useAuthStore.getState().user?.uid !== uid) return;
          saveCachedCloudDecks(uid, serverDecks);
          useGameStore.getState().setCustomDecks(serverDecks);
          useAuthStore.setState({ syncStatus: 'SYNCED' });
        } catch (err) {
          if (useAuthStore.getState().user?.uid !== uid) return;
          useAuthStore.setState({
            syncStatus: 'ERROR',
            error: err instanceof Error ? err.message : 'Failed to delete cloud deck',
          });
          await useAuthStore.getState().refreshCloudDecksFromServer();
        }
      })();

      return true;
    },

    onOnlineMatchEnded: () => {
      if (useAuthStore.getState().status === 'AUTHENTICATED') {
        void useAuthStore.getState().refreshProfile();
      }
    },
  });
}

async function hydrateSignedInUser(user: AuthUserSummary, generation: number): Promise<void> {
  onlineClient.setIdTokenProvider(() => getCurrentIdToken());

  const cachedDecks = loadCachedCloudDecks(user.uid);
  if (cachedDecks.length > 0) {
    useGameStore.getState().setCustomDecks(cachedDecks);
  }

  useAuthStore.setState({
    status: 'AUTHENTICATED',
    user,
    syncStatus: 'SYNCING',
    error: null,
  });

  try {
    const token = await getCurrentIdToken();
    if (!token || generation !== activeHydrateGeneration) return;

    const profile = await fetchMyProfile(token);
    if (generation !== activeHydrateGeneration) return;

    useAuthStore.setState({ profile });
    if (profile.displayName) {
      useGameStore.getState().setDisplayName(profile.displayName);
    }
    void onlineClient.refreshAuthHello();

    const localGuestDecks = loadCustomDecks();
    let cloudDecks: DeckPreset[];
    let syncNotice: string | null = null;
    let maxDecks = 20;

    if (localGuestDecks.length > 0) {
      const synced = await syncLocalDecksToCloud(token, localGuestDecks);
      if (generation !== activeHydrateGeneration) return;
      cloudDecks = synced.decks;
      maxDecks = synced.maxDecks;
      if (synced.importedCount > 0 && synced.skippedLimitCount > 0) {
        syncNotice = `Imported ${synced.importedCount} local deck(s); ${synced.skippedLimitCount} skipped (${maxDecks} max).`;
      } else if (synced.importedCount > 0) {
        syncNotice = `Synced ${synced.importedCount} local deck(s) to your Cloud account.`;
      }
    } else {
      const fetched = await fetchCloudDecks(token);
      if (generation !== activeHydrateGeneration) return;
      cloudDecks = fetched.decks;
      maxDecks = fetched.maxDecks;
    }

    saveCachedCloudDecks(user.uid, cloudDecks);
    useGameStore.getState().setCustomDecks(cloudDecks);
    useAuthStore.setState({
      maxCloudDecks: maxDecks,
      syncStatus: 'SYNCED',
      syncNotice,
    });
  } catch (err) {
    if (generation !== activeHydrateGeneration) return;
    useAuthStore.setState({
      syncStatus: 'ERROR',
      error: err instanceof Error ? err.message : 'Failed to sync account with server',
    });
  }
}

export const useAuthStore = create<AuthStoreState>((set, get) => ({
  status: isFirebaseConfigured() ? 'IDLE' : 'GUEST',
  firebaseConfigured: isFirebaseConfigured(),
  user: null,
  profile: null,
  maxCloudDecks: 20,
  syncStatus: 'IDLE',
  syncNotice: null,
  error: null,
  busy: false,
  authModalOpen: false,

  initAuth: () => {
    syncDeckHooksRegistration();
    authListenerUsers += 1;

    if (!isFirebaseConfigured()) {
      set({ status: 'GUEST', firebaseConfigured: false });
      return () => {
        authListenerUsers = Math.max(0, authListenerUsers - 1);
      };
    }

    if (!activeAuthUnsub) {
      set({ status: 'LOADING', firebaseConfigured: true });
      activeAuthUnsub = subscribeAuthState((user) => {
        const generation = ++activeHydrateGeneration;
        if (user) {
          void hydrateSignedInUser(user, generation);
        } else {
          onlineClient.setIdTokenProvider(null);
          useGameStore.getState().refreshCustomDecks();
          set({
            status: 'GUEST',
            user: null,
            profile: null,
            syncStatus: 'IDLE',
            syncNotice: null,
          });
          void onlineClient.refreshAuthHello();
        }
      });
    }

    return () => {
      authListenerUsers = Math.max(0, authListenerUsers - 1);
      if (authListenerUsers === 0 && activeAuthUnsub) {
        activeAuthUnsub();
        activeAuthUnsub = null;
      }
    };
  },

  setAuthModalOpen: (open) => set({ authModalOpen: open, error: null }),
  clearError: () => set({ error: null }),
  clearSyncNotice: () => set({ syncNotice: null }),

  signInGoogle: async (locale = 'th') => {
    set({ busy: true, error: null });
    try {
      await signInWithGoogle();
      set({ busy: false, authModalOpen: false });
      return true;
    } catch (err) {
      set({ busy: false, error: mapFirebaseAuthError(err, locale) });
      return false;
    }
  },

  signInEmail: async (email, password, locale = 'th') => {
    set({ busy: true, error: null });
    try {
      await signInWithEmail(email, password);
      set({ busy: false, authModalOpen: false });
      return true;
    } catch (err) {
      set({ busy: false, error: mapFirebaseAuthError(err, locale) });
      return false;
    }
  },

  registerEmail: async (email, password, displayName, locale = 'th') => {
    set({ busy: true, error: null });
    try {
      await registerWithEmail(email, password, displayName);
      set({ busy: false, authModalOpen: false });
      return true;
    } catch (err) {
      set({ busy: false, error: mapFirebaseAuthError(err, locale) });
      return false;
    }
  },

  sendResetEmail: async (email, locale = 'th') => {
    set({ busy: true, error: null });
    try {
      await sendPasswordReset(email);
      set({ busy: false });
      return true;
    } catch (err) {
      set({ busy: false, error: mapFirebaseAuthError(err, locale) });
      return false;
    }
  },

  signOut: async () => {
    set({ busy: true, error: null });
    try {
      await signOutFirebase();
      set({ busy: false });
    } catch (err) {
      set({
        busy: false,
        error: err instanceof Error ? err.message : 'Sign out failed',
      });
    }
  },

  updateDisplayName: async (displayName) => {
    const trimmed = displayName.trim().slice(0, 24);
    if (!trimmed) {
      set({ error: 'Display name is required' });
      return false;
    }
    set({ busy: true, error: null });
    try {
      const token = await getCurrentIdToken();
      if (!token) throw new Error('Not signed in');
      const profile = await updateMyDisplayName(token, trimmed);
      set({ busy: false, profile });
      useGameStore.getState().setDisplayName(profile.displayName);
      void onlineClient.refreshAuthHello();
      return true;
    } catch (err) {
      set({
        busy: false,
        error: err instanceof Error ? err.message : 'Failed to update display name',
      });
      return false;
    }
  },

  refreshProfile: async () => {
    if (get().status !== 'AUTHENTICATED') return;
    try {
      const token = await getCurrentIdToken();
      if (!token) return;
      const profile = await fetchMyProfile(token);
      if (get().status === 'AUTHENTICATED') {
        set({ profile });
      }
    } catch {
      // Ignore transient refresh failure
    }
  },

  refreshCloudDecksFromServer: async () => {
    const uid = get().user?.uid;
    if (!uid) return;
    try {
      const token = await getCurrentIdToken();
      if (!token) return;
      const { decks, maxDecks } = await fetchCloudDecks(token);
      if (get().user?.uid !== uid) return;
      saveCachedCloudDecks(uid, decks);
      useGameStore.getState().setCustomDecks(decks);
      set({ maxCloudDecks: maxDecks });
    } catch {
      // Ignore transient refresh failure
    }
  },
}));
