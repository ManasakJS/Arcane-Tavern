import type {
  IMatchRepository,
  IPlayerRepository,
  MatchAggregateStats,
  MatchOutcome,
  MatchSummary,
  PlayerProfile,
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
      createdAt: now,
      updatedAt: now,
    };
    this.profiles.set(playerId, created);
    return { ...created };
  }

  async getProfile(playerId: string): Promise<PlayerProfile | null> {
    const profile = this.profiles.get(playerId);
    return profile ? { ...profile } : null;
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
