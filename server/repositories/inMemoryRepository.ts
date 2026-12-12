import { applyVerifiedPveVictory, readPveProgress, type PveWinResult } from '../../src/engine/pveProgress';
import {
  DeckLimitError,
  MAX_CUSTOM_DECKS_PER_USER,
  type DeckSyncResult,
  type IDeckRepository,
  type IMatchRepository,
  type IPlayerRepository,
  type MatchAggregateStats,
  type MatchOutcome,
  type MatchSummary,
  type PlayerProfile,
  type StoredCustomDeck,
} from './types';

const DEFAULT_MMR = 1000;
const DEFAULT_WIN_DELTA = 25;
const DEFAULT_LOSS_DELTA = -25;

export class InMemoryPlayerRepository implements IPlayerRepository {
  private readonly profiles = new Map<string, PlayerProfile>();

  async upsertGuest(playerId: string, displayName: string): Promise<PlayerProfile> {
    const now = Date.now();
    const existing = this.profiles.get(playerId);
    const sanitizedName = displayName.trim().slice(0, 24) || 'Guest';

    if (existing) {
      const updated: PlayerProfile = {
        ...existing,
        displayName: sanitizedName,
        updatedAt: now,
      };
      this.profiles.set(playerId, updated);
      return { ...updated };
    }

    const created: PlayerProfile = {
      id: playerId,
      displayName: sanitizedName,
      mmr: DEFAULT_MMR,
      wins: 0,
      losses: 0,
      draws: 0,
      pveProgress: readPveProgress(),
      createdAt: now,
      updatedAt: now,
    };
    this.profiles.set(playerId, created);
    return { ...created };
  }

  async getProfile(playerId: string): Promise<PlayerProfile | null> {
    const profile = this.profiles.get(playerId);
    return profile ? { ...profile, pveProgress: readPveProgress(profile.pveProgress) } : null;
  }

  async recordVerifiedPveWin(playerId: string, stage: number): Promise<PveWinResult | null> {
    const profile = this.profiles.get(playerId);
    if (!profile) return null;
    const result = applyVerifiedPveVictory(profile.pveProgress, stage);
    if (result.advanced) this.profiles.set(playerId, { ...profile, pveProgress: { ...result.progress }, updatedAt: Date.now() });
    return result;
  }

  async recordMatchResult(
    playerId: string,
    outcome: MatchOutcome,
    mmrDelta?: number,
  ): Promise<PlayerProfile | null> {
    const existing = this.profiles.get(playerId);
    if (!existing) {
      return null;
    }

    const delta =
      mmrDelta ??
      (outcome === 'WIN' ? DEFAULT_WIN_DELTA : outcome === 'LOSS' ? DEFAULT_LOSS_DELTA : 0);

    const updated: PlayerProfile = {
      ...existing,
      wins: existing.wins + (outcome === 'WIN' ? 1 : 0),
      losses: existing.losses + (outcome === 'LOSS' ? 1 : 0),
      draws: existing.draws + (outcome === 'DRAW' ? 1 : 0),
      mmr: Math.max(0, existing.mmr + delta),
      updatedAt: Date.now(),
    };
    this.profiles.set(playerId, updated);
    return { ...updated };
  }
}

export class InMemoryMatchRepository implements IMatchRepository {
  private readonly matches: MatchSummary[] = [];

  async saveMatchSummary(summary: MatchSummary): Promise<void> {
    this.matches.push({ ...summary });
  }

  async getRecentMatches(limit = 20): Promise<MatchSummary[]> {
    if (limit <= 0) {
      return [];
    }
    const start = Math.max(0, this.matches.length - limit);
    return this.matches
      .slice(start)
      .reverse()
      .map((m) => ({ ...m }));
  }

  async getStats(): Promise<MatchAggregateStats> {
    let totalTurns = 0;
    let playerAWins = 0;
    let playerBWins = 0;
    let draws = 0;
    let concedes = 0;

    for (const match of this.matches) {
      totalTurns += match.turnsPlayed;
      if (match.winnerSeat === 'player') {
        playerAWins += 1;
      } else if (match.winnerSeat === 'ai') {
        playerBWins += 1;
      } else {
        draws += 1;
      }
      if (match.endReason === 'CONCEDE') {
        concedes += 1;
      }
    }

    const totalMatches = this.matches.length;
    return {
      totalMatches,
      totalTurns,
      averageTurns: totalMatches > 0 ? Number((totalTurns / totalMatches).toFixed(2)) : 0,
      playerAWins,
      playerBWins,
      draws,
      concedes,
    };
  }
}

function cloneDeck(deck: StoredCustomDeck): StoredCustomDeck {
  return {
    ...deck,
    colors: [...deck.colors],
    cardIds: [...deck.cardIds],
    isCustom: true,
  };
}

function sortDecks(decks: Iterable<StoredCustomDeck>): StoredCustomDeck[] {
  return Array.from(decks, cloneDeck).sort(
    (a, b) => b.updatedAt - a.updatedAt || a.id.localeCompare(b.id),
  );
}

export class InMemoryDeckRepository implements IDeckRepository {
  private readonly store = new Map<string, Map<string, StoredCustomDeck>>();

  private getUserMap(uid: string): Map<string, StoredCustomDeck> {
    let map = this.store.get(uid);
    if (!map) {
      map = new Map<string, StoredCustomDeck>();
      this.store.set(uid, map);
    }
    return map;
  }

  async listDecks(uid: string): Promise<StoredCustomDeck[]> {
    const map = this.store.get(uid);
    if (!map) return [];
    return sortDecks(map.values());
  }

  async saveDeck(uid: string, deck: StoredCustomDeck): Promise<StoredCustomDeck[]> {
    const map = this.getUserMap(uid);
    if (!map.has(deck.id) && map.size >= MAX_CUSTOM_DECKS_PER_USER) {
      throw new DeckLimitError(MAX_CUSTOM_DECKS_PER_USER);
    }
    map.set(deck.id, cloneDeck(deck));
    return sortDecks(map.values());
  }

  async deleteDeck(uid: string, deckId: string): Promise<StoredCustomDeck[]> {
    const map = this.store.get(uid);
    if (!map) return [];
    map.delete(deckId);
    return sortDecks(map.values());
  }

  async syncDecks(uid: string, localDecks: StoredCustomDeck[]): Promise<DeckSyncResult> {
    const map = this.getUserMap(uid);
    let importedCount = 0;
    let skippedLimitCount = 0;

    for (const deck of localDecks) {
      if (map.has(deck.id)) {
        continue;
      }
      if (map.size >= MAX_CUSTOM_DECKS_PER_USER) {
        skippedLimitCount += 1;
        continue;
      }
      map.set(deck.id, cloneDeck(deck));
      importedCount += 1;
    }

    return {
      decks: sortDecks(map.values()),
      importedCount,
      skippedLimitCount,
    };
  }
}
