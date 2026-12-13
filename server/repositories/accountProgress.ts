import {MAX_MIDAS_PVP_GOLD} from '../midasPvpGold';
import { applyVerifiedPveVictory, readPveProgress, type PveProgress } from '../../src/engine/pveProgress';
import type { MidasPvpGoldCredit, PlayerProfile, StoredPveMatch, VerifiedPveMatch } from './types';

export const STARTING_GOLD = 50;

// Only the account repository can issue this grant. A spent balance of zero stays zero.
export function accountProgress(profile?: Pick<PlayerProfile, 'pveProgress' | 'starterGoldGranted'>) {
  const progress = readPveProgress(profile?.pveProgress);
  const gold = progress.gold + (profile?.starterGoldGranted ? 0 : STARTING_GOLD);
  if (!Number.isSafeInteger(gold)) throw new Error('Invalid account balance');
  return { pveProgress: { ...progress, gold }, starterGoldGranted: true };
}

export function settleVerifiedMatch(progress: PveProgress, match: VerifiedPveMatch) {
  return {
    ...(match.won
      ? applyVerifiedPveVictory(progress, match.stage)
      : {progress, advanced: false, goldAwarded: 0}),
    won: match.won,
  };
}

export function pveReceipt(progress: PveProgress, log: StoredPveMatch) {
  return {progress, won:log.won, advanced:log.advanced, goldAwarded:log.goldAwarded};
}

export function validMidasPvpGoldCredit(reward: MidasPvpGoldCredit): boolean {
  return Number.isSafeInteger(reward.amount) && reward.amount > 0 && reward.amount <= MAX_MIDAS_PVP_GOLD;
}
