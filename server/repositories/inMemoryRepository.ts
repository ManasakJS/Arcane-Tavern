import {settleProfiles, type PvpMatch} from '../pvpGold';
import { accountProgress, pveReceipt, settleVerifiedMatch, validMidasPvpGoldCredit } from './accountProgress';
import { MAX_STAGE, type PveProgress, type PveMatchResult } from '../../src/engine/pveProgress';
import {
  DeckLimitError,
  MAX_CUSTOM_DECKS_PER_USER,
  type DeckSyncResult,
  type IDeckRepository,
  type IMatchRepository,
  type IPlayerRepository,
  type MatchAggregateStats,
  type MatchOutcome,
  type MidasPvpGoldCredit,
  type MatchSummary,
  type PlayerProfile,
  type StoredCustomDeck,
  type StoredPveMatch,
  type PveRun,
  type VerifiedPveMatch,
} from './types';

const DEFAULT_MMR = 1000;
const DEFAULT_WIN_DELTA = 25;
const DEFAULT_LOSS_DELTA = -25;

export class InMemoryPlayerRepository implements IPlayerRepository {
  private readonly profiles = new Map<string, PlayerProfile>();
  private readonly midasPvpGoldReceipts = new Set<string>();
  private readonly pveMatches = new Map<string, StoredPveMatch>();

  async upsertGuest(playerId: string, displayName: string): Promise<PlayerProfile> {
    const now = Date.now();
    const existing = this.profiles.get(playerId);
    const sanitizedName = displayName.trim().slice(0, 24) || 'Guest';

    if (existing) {
      const updated: PlayerProfile = {
        ...existing,
        ...accountProgress(existing),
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
      ...accountProgress(),
      createdAt: now,
      updatedAt: now,
    };
    this.profiles.set(playerId, created);
    return { ...created };
  }

  async getProfile(playerId: string): Promise<PlayerProfile | null> {
    const profile = this.profiles.get(playerId);
    return profile ? { ...profile, ...accountProgress(profile) } : null;
  }

  async choosePveEnding(playerId: string, ending: NonNullable<PveProgress['ending']>) {
    const profile = this.profiles.get(playerId);
    const progress = profile?.pveProgress;
    if (!profile || !progress || progress.clearedStages !== MAX_STAGE) return null;
    const pveProgress = { ...progress, ending: progress.ending ?? ending };
    this.profiles.set(playerId, { ...profile, pveProgress, updatedAt: Date.now() });
    return { ...pveProgress };
  }

  private readonly activeRuns = new Map<string, PveRun>();

  async savePveRun(playerId: string, run: PveRun) {
    this.activeRuns.delete(playerId);
    this.activeRuns.set(playerId,run);
    if (this.activeRuns.size > 2048) this.activeRuns.delete(this.activeRuns.keys().next().value!);
  }

  async loadPveRun(playerId: string) {
    return this.activeRuns.get(playerId) ?? null;
  }

  async recordVerifiedPveMatch(playerId: string, match: VerifiedPveMatch): Promise<PveMatchResult | null> {
    const profile = this.profiles.get(playerId);
    if (!profile) return null;
    const key = JSON.stringify([playerId, match.runId]);
    const {pveProgress} = accountProgress(profile);
    const prior = this.pveMatches.get(key);
    if (prior) return pveReceipt(pveProgress, prior);
    const result = settleVerifiedMatch(pveProgress, match);
    if (result.advanced) this.profiles.set(playerId, { ...profile, pveProgress: { ...result.progress }, updatedAt: Date.now() });
    this.pveMatches.set(key, {...match, advanced:result.advanced, goldAwarded:result.goldAwarded});
    if (this.pveMatches.size > 2048) this.pveMatches.delete(this.pveMatches.keys().next().value!);
    return result;
  }

  async getVerifiedPveMatch(playerId: string, runId: string): Promise<PveMatchResult | null> {
    const profile = this.profiles.get(playerId);
    const log = this.pveMatches.get(JSON.stringify([playerId,runId]));
    return profile && log ? pveReceipt(accountProgress(profile).pveProgress,log) : null;
  }

  private readonly pvpReceipts = new Set<string>();

  async settlePvp(match: PvpMatch) {
    const [a,b] = match.players;
    if (a === b || this.pvpReceipts.has(match.settlementId)) return null;
    const first = this.profiles.get(a), second = this.profiles.get(b);
    if (!first || !second) return null;
    const {changes,awards} = settleProfiles(match,[first,second]);
    this.profiles.set(a,{...first,...changes[0]});
    this.profiles.set(b,{...second,...changes[1]});
    this.pvpReceipts.add(match.settlementId);
    return awards;
  }

  async creditMidasPvpGold(playerId: string, reward: MidasPvpGoldCredit): Promise<boolean> {
    if (!validMidasPvpGoldCredit(reward) || this.midasPvpGoldReceipts.has(reward.settlementId)) return false;
    const profile = this.profiles.get(playerId);
    if (!profile) return false;
    const {pveProgress,starterGoldGranted} = accountProgress(profile);
    const gold = pveProgress.gold + reward.amount;
    if (!Number.isSafeInteger(gold)) return false;
    this.profiles.set(playerId,{...profile,starterGoldGranted,pveProgress:{...pveProgress,gold},updatedAt:Date.now()});
    this.midasPvpGoldReceipts.add(reward.settlementId);
    return true;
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
