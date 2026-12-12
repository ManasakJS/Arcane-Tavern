export const PVE_STAGES_PER_CHAPTER = 10;
export const PVE_CHAPTER_GOLD = [100, 150, 200, 250, 300, 350, 400] as const;
const MAX_STAGE = PVE_STAGES_PER_CHAPTER * PVE_CHAPTER_GOLD.length;

export interface PveProgress {
  readonly clearedStages: number;
  readonly gold: number;
}

export interface PveWinResult {
  readonly progress: PveProgress;
  readonly advanced: boolean;
  readonly goldAwarded: number;
}

export function readPveProgress(data?: Partial<PveProgress> | null): PveProgress {
  const validValue = (value = 0) => Number.isSafeInteger(value) && value >= 0 ? value : 0;
  return { clearedStages: Math.min(MAX_STAGE, validValue(data?.clearedStages)), gold: validValue(data?.gold) };
}

// Called by the authoritative PvE match resolver. Never grant from a client-supplied result.
export function applyVerifiedPveVictory(data: Partial<PveProgress> | null | undefined, stage: number): PveWinResult {
  const progress = readPveProgress(data);
  if (!Number.isInteger(stage) || stage > MAX_STAGE || stage !== progress.clearedStages + 1) {
    return { progress, advanced: false, goldAwarded: 0 };
  }
  const reward = stage % PVE_STAGES_PER_CHAPTER === 0
    ? PVE_CHAPTER_GOLD[stage / PVE_STAGES_PER_CHAPTER - 1] ?? 0 : 0;
  if (!Number.isSafeInteger(progress.gold + reward)) {
    return { progress, advanced: false, goldAwarded: 0 };
  }
  return { progress: { clearedStages: stage, gold: progress.gold + reward }, advanced: true, goldAwarded: reward };
}
