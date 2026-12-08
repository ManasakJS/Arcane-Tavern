import type { EndReason, PlayerId } from '../../src/engine/types';

export interface PlayerProfile {
  id: string;
  displayName: string;
  mmr: number;
  wins: number;
  losses: number;
  draws: number;
  createdAt: number;
  updatedAt: number;
}

export type MatchOutcome = 'WIN' | 'LOSS' | 'DRAW';

export interface IPlayerRepository {
  upsertGuest(playerId: string, displayName: string): Promise<PlayerProfile>;
  getProfile(playerId: string): Promise<PlayerProfile | null>;
  recordMatchResult(
    playerId: string,
    outcome: MatchOutcome,
    mmrDelta?: number,
  ): Promise<PlayerProfile | null>;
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
