import { describe, expect, it } from 'vitest';
import { applyVerifiedPveVictory, PVE_CHAPTER_GOLD, readPveProgress } from '../pveProgress';
import { InMemoryPlayerRepository } from '../../../server/repositories/inMemoryRepository';

describe('PvE chapter gold', () => {
  it('starts older profiles at zero and denies invalid or out-of-order wins', () => {
    expect(readPveProgress(undefined)).toEqual({ clearedStages: 0, gold: 0 });
    for (const stage of [0, 1.5, 2, 10, 71, NaN]) {
      expect(applyVerifiedPveVictory(undefined, stage)).toMatchObject({ advanced: false, goldAwarded: 0 });
    }
  });
  it('rewards each chapter once, and exactly 1750 across the seven chapters', () => {
    let state = readPveProgress(undefined);
    for (let stage = 1; stage <= 70; stage++) {
      const result = applyVerifiedPveVictory(state, stage);
      expect(result.advanced).toBe(true);
      expect(result.goldAwarded).toBe(stage % 10 ? 0 : PVE_CHAPTER_GOLD[stage / 10 - 1]);
      state = result.progress;
      expect(applyVerifiedPveVictory(state, stage)).toEqual({
        advanced: false, goldAwarded: 0, progress: state,
      });
    }
    expect(state).toEqual({ clearedStages: 70, gold: 1750 });
  });
  it('records wins for one account only, including concurrent duplicate Chapter wins', async () => {
    const repo = new InMemoryPlayerRepository();
    await repo.upsertGuest('player-1', 'One');
    await repo.upsertGuest('player-2', 'Two');
    for (let stage = 1; stage < 10; stage++) await repo.recordVerifiedPveWin('player-1', stage);
    const results = await Promise.all([
      repo.recordVerifiedPveWin('player-1', 10),
      repo.recordVerifiedPveWin('player-1', 10),
    ]);
    expect(results.map((r) => r?.goldAwarded).sort()).toEqual([0, 100]);
    expect(await repo.getProfile('player-1')).toMatchObject({ pveProgress: { gold: 100, clearedStages: 10 } });
    expect(await repo.getProfile('player-2')).toMatchObject({ pveProgress: { gold: 0, clearedStages: 0 } });
    expect(await repo.recordVerifiedPveWin('missing', 1)).toBeNull();
  });
});
