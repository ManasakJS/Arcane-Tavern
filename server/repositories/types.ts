import type { PveProgress, PveMatchResult } from '../../src/engine/pveProgress';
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
  pvpWinStreak?: number;
  starterGoldGranted?: boolean;
  createdAt: number;
  updatedAt: number;
}

export type MatchOutcome = 'WIN' | 'LOSS' | 'DRAW';

export interface PveRun {
  runId: string;
  npcId: string;
  stage: number;
  deck: import('../deckValidator').ValidatedDeck;
  seed: number;
  started: number;
}

export interface VerifiedPveMatch {
  runId: string;
  npcId: string;
  stage: number;
  won: boolean;
  outcome: MatchOutcome;
  endReason: EndReason;
  turnsPlayed: number;
  startedAt: number;
  endedAt: number;
}

export type StoredPveMatch = VerifiedPveMatch & Pick<PveMatchResult, 'advanced' | 'goldAwarded'>;

export interface MidasPvpGoldCredit {
  /** Global server-issued UUID, not the seeded in-game id. */
  settlementId: string;
  matchId: string;
  amount: number;
}

export interface IPlayerRepository {
  upsertGuest(playerId: string, displayName: string): Promise<PlayerProfile>;
  getProfile(playerId: string): Promise<PlayerProfile | null>;
  choosePveEnding(playerId: string, ending: NonNullable<PveProgress['ending']>): Promise<PveProgress | null>;
  savePveRun(playerId: string, run: PveRun): Promise<void>;
  loadPveRun(playerId: string): Promise<PveRun | null>;
  recordVerifiedPveMatch(playerId: string, match: VerifiedPveMatch): Promise<PveMatchResult | null>;
  getVerifiedPveMatch(playerId: string, runId: string): Promise<PveMatchResult | null>;
  settlePvp(input: import('../pvpGold').PvpMatch): Promise<import('../pvpGold').PvpAwards | null>;
  creditMidasPvpGold(playerId: string, reward: MidasPvpGoldCredit): Promise<boolean>;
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
