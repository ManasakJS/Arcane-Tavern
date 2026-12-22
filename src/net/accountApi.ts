import { rankedPvpEnabled, rankedOrigin } from './rankedConfig';
import type { PveTicket, PveMove } from '@/engine/pveActions';
import type { PveProgress, PveMatchResult } from '@/engine/pveProgress';
import type { DeckPreset } from '@/engine/types';

export interface ClientPlayerProfile {
  id: string;
  displayName: string;
  mmr: number;
  wins: number;
  losses: number;
  draws: number;
  pveProgress?: PveProgress;
  createdAt: number;
  updatedAt: number;
}

export interface SyncDecksResponse {
  decks: DeckPreset[];
  importedCount: number;
  skippedLimitCount: number;
  maxDecks: number;
}

export class AccountApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | undefined,
    message: string,
  ) {
    super(message);
    this.name = 'AccountApiError';
  }
}

export async function authorizedJson<T>(
  path: string,
  token: string,
  init: RequestInit = {},
): Promise<T> {
  let url = path;
  if (import.meta.env.VITE_SPARK === '1') {
    // Only the account's own profile is exposed by the ranked service.
    if (!rankedPvpEnabled || path !== '/api/me' || (init.method ?? 'GET') !== 'GET') {
      throw new AccountApiError(501, 'SPARK_LOCAL', 'Cloud account features are unavailable in this web playtest.');
    }
    url = rankedOrigin + path;
  }
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (init.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, {
    ...init,
    headers,
  });

  let data: Record<string, unknown> = {};
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    // Non-JSON response fallback
  }

  if (!res.ok || data.ok === false) {
    const message =
      typeof data.error === 'string' && data.error
        ? data.error
        : `Request failed (${res.status})`;
    const code = typeof data.code === 'string' ? data.code : undefined;
    throw new AccountApiError(res.status, code, message);
  }

  return data as unknown as T;
}

export async function fetchMyProfile(token: string): Promise<ClientPlayerProfile> {
  const res = await authorizedJson<{ profile: ClientPlayerProfile }>('/api/me', token, {
    method: 'GET',
  });
  return res.profile;
}

export async function updateMyDisplayName(
  token: string,
  displayName: string,
): Promise<ClientPlayerProfile> {
  const res = await authorizedJson<{ profile: ClientPlayerProfile }>('/api/me', token, {
    method: 'PATCH',
    body: JSON.stringify({ displayName }),
  });
  return res.profile;
}

export async function fetchCloudDecks(
  token: string,
): Promise<{ decks: DeckPreset[]; maxDecks: number }> {
  const res = await authorizedJson<{ decks: DeckPreset[]; maxDecks: number }>(
    '/api/decks',
    token,
    { method: 'GET' },
  );
  return {
    decks: res.decks,
    maxDecks: res.maxDecks ?? 20,
  };
}

export async function saveCloudDeck(
  token: string,
  deck: DeckPreset,
): Promise<DeckPreset[]> {
  const res = await authorizedJson<{ decks: DeckPreset[] }>(
    `/api/decks/${encodeURIComponent(deck.id)}`,
    token,
    {
      method: 'PUT',
      body: JSON.stringify(deck),
    },
  );
  return res.decks;
}

export async function deleteCloudDeck(
  token: string,
  deckId: string,
): Promise<DeckPreset[]> {
  const res = await authorizedJson<{ decks: DeckPreset[] }>(
    `/api/decks/${encodeURIComponent(deckId)}`,
    token,
    { method: 'DELETE' },
  );
  return res.decks;
}

export async function syncLocalDecksToCloud(
  token: string,
  decks: DeckPreset[],
): Promise<SyncDecksResponse> {
  return authorizedJson<SyncDecksResponse>('/api/decks/sync', token, {
    method: 'POST',
    body: JSON.stringify({ decks }),
  });
}

export async function startCloudPve(token: string, npcId: string, deck: DeckPreset) {
  return authorizedJson<PveTicket & {progress: PveProgress}>('/api/pve/start', token, {
    method: 'POST', body: JSON.stringify({npcId, deck: {deckId:deck.id, cardIds:deck.cardIds, colors:deck.colors}})
  });
}

export async function finishCloudPve(token: string, runId: string, moves: PveMove[]) {
  return authorizedJson<PveMatchResult>('/api/pve/finish', token, {
    method:'POST', body:JSON.stringify({runId,moves})
  });
}

export async function saveCloudEnding(token: string, ending: NonNullable<PveProgress['ending']>) {
  return authorizedJson<{progress:PveProgress}>('/api/pve/ending', token, {
    method:'POST', body:JSON.stringify({ending})
  });
}
