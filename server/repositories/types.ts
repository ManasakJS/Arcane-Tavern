import type { PveProgress, PveWinResult } from '../../src/engine/pveProgress';
import type { EndReason, ManaColor, PlayerId } from '../../src/engine/types';

export const MAX_CUSTOM_DECKS_PER_USER = 20;

export interface PlayerProfile {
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

export type MatchOutcome = 'WIN' | 'LOSS' | 'DRAW';

export interface IPlayerRepository {
  upsertGuest(playerId: string, displayName: string): Promise<PlayerProfile>;
  getProfile(playerId: string): Promise<PlayerProfile | null>;
  recordVerifiedPveWin(playerId: string, stage: number): Promise<PveWinResult | null>;
  recordMatchResult(
    playerId: string,
    outcome: MatchOutcome,
    mmrDelta?: number,
  ): Promise<PlayerProfile | null>;
}

export interface StoredCustomDeck {
  id: string;
  name: string;
  nameEn: string;
  description: string;
  descriptionEn: string;
  color: ManaColor | 'COLORLESS' | 'MULTI';
  colors: ManaColor[];
  cardIds: string[];
  isCustom: true;
  updatedAt: number;
}

export interface DeckSyncResult {
  decks: StoredCustomDeck[];
  importedCount: number;
  skippedLimitCount: number;
}

export class DeckLimitError extends Error {
  readonly code = 'DECK_LIMIT_REACHED';

  constructor(limit = MAX_CUSTOM_DECKS_PER_USER) {
    super(`Custom deck limit reached (${limit} decks max)`);
    this.name = 'DeckLimitError';
  }
}

export interface IDeckRepository {
  listDecks(uid: string): Promise<StoredCustomDeck[]>;
  saveDeck(uid: string, deck: StoredCustomDeck): Promise<StoredCustomDeck[]>;
  deleteDeck(uid: string, deckId: string): Promise<StoredCustomDeck[]>;
  syncDecks(uid: string, localDecks: StoredCustomDeck[]): Promise<DeckSyncResult>;
}

export interface MatchSummary {
  matchId: string;
  roomCode?: string;
  playerAId: string;
  playerAName: string;
  playerADeckId: string;
  playerBId: string;
  playerBName: string;
  playerBDeckId: string;
  winnerSeat: PlayerId | 'DRAW';
  endReason: EndReason;
  turnsPlayed: number;
  startedAt: number;
  endedAt: number;
}

export interface MatchAggregateStats {
  totalMatches: number;
  totalTurns: number;
  averageTurns: number;
  playerAWins: number;
  playerBWins: number;
  draws: number;
  concedes: number;
}

export interface IMatchRepository {
  saveMatchSummary(summary: MatchSummary): Promise<void>;
  getRecentMatches(limit?: number): Promise<MatchSummary[]>;
  getStats(): Promise<MatchAggregateStats>;
}
