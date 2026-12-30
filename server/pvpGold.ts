import { calculateMidasGoldAward } from '../src/engine/midasCampaignRules';
import { accountProgress } from './repositories/accountProgress';
import type { PlayerProfile } from './repositories/types';

export interface PvpMatch {
  settlementId: string;
  matchId: string;
  players: [string,string];
  winner: 0 | 1 | null;
  durationMs: number;
  earlyExit: boolean;
  midas?: readonly [{treasures:number;crates:number;castCrates?:number;castleDestroyed:boolean},{treasures:number;crates:number;castCrates?:number;castleDestroyed:boolean}];
}
export interface PvpAward { amount: number; streak: number; timeBonus: number }
export type PvpAwards = [PvpAward,PvpAward];

export function pvpAward(match: PvpMatch, seat: 0 | 1, previous = 0): PvpAward {
  const won = match.winner === seat;
  if (match.winner === null || match.earlyExit) {
    return {amount:0, timeBonus:0, streak:won ? previous : 0};
  }
  const minutes = Math.min(15, Math.max(0, match.durationMs / 60000));
  const timeBonus = Math.floor(minutes / (won ? 3 : 6));
  const streak = won ? previous + 1 : 0;
  const amount = Math.round(((won ? 5 : 2) + timeBonus) * (streak >= 5 ? 1.5 : 1));
  const midas=match.midas?.[seat];
  return {amount:midas?calculateMidasGoldAward(amount,midas.treasures,midas.crates,midas.castleDestroyed,midas.castCrates):amount, streak, timeBonus};
}

export function settleProfiles(match: PvpMatch, players: [PlayerProfile,PlayerProfile]) {
  const awards: PvpAwards = [pvpAward(match,0,players[0].pvpWinStreak),pvpAward(match,1,players[1].pvpWinStreak)];
  const updatedAt = Date.now();
  const changes = players.map((profile,i) => {
    const {pveProgress,starterGoldGranted} = accountProgress(profile);
    const gold = pveProgress.gold + awards[i].amount;
    if (!Number.isSafeInteger(gold) || !Number.isSafeInteger(awards[i].streak)) throw new Error('Invalid PvP balance');
    return {pveProgress:{...pveProgress,gold},starterGoldGranted,pvpWinStreak:awards[i].streak,updatedAt};
  });
  return {awards,changes};
}
