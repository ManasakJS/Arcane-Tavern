import { PVE_CHAPTER_GOLD, PVE_STAGES_PER_CHAPTER, readPveProgress, type PveProgress } from '@/engine/pveProgress';

/** Offline campaign progress. Never import preview, PvP, or account balances here. */
export const LOCAL_PVE_PROGRESS_KEY = 'arcane_tavern_pve_local_v1';

function normalizeLocalProgress(data?: Partial<PveProgress> | null): PveProgress {
  const { clearedStages } = readPveProgress(data);
  const chaptersCleared = Math.floor(clearedStages / PVE_STAGES_PER_CHAPTER);
  // In this offline release, first Chapter clears are the only source of gold.
  const gold = PVE_CHAPTER_GOLD.slice(0, chaptersCleared).reduce((sum, value) => sum + value, 0);
  return { clearedStages, gold };
}

export function loadLocalPveProgress(): PveProgress {
  try {
    const raw = globalThis.localStorage.getItem(LOCAL_PVE_PROGRESS_KEY);
    const saved = raw ? JSON.parse(raw) : null;
    return normalizeLocalProgress(saved?.version === 1 ? saved.progress : null);
  } catch {
    return normalizeLocalProgress();
  }
}

export function saveLocalPveProgress(progress: PveProgress): void {
  try {
    const saved = loadLocalPveProgress();
    if (saved.clearedStages > progress.clearedStages) return;
    globalThis.localStorage.setItem(LOCAL_PVE_PROGRESS_KEY, JSON.stringify({
      version: 1,
      progress: normalizeLocalProgress(progress),
    }));
  } catch {
    // Continue in memory if browser storage is unavailable or read-only.
  }
}
