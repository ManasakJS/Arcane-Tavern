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
    const win = (stage:number, runId = String(stage)) => ({
      runId,npcId:'episode-'+stage,stage,won:true,outcome:'WIN',endReason:'HP_ZERO',
      turnsPlayed:10,startedAt:100,endedAt:200,
    } as const);
    for (let stage = 1; stage < 10; stage++) await repo.recordVerifiedPveMatch('player-1', win(stage));
    const results = await Promise.all([
      repo.recordVerifiedPveMatch('player-1', win(10)),
      repo.recordVerifiedPveMatch('player-1', win(10, 'another-run')),
    ]);
    expect(results.map((r) => r?.goldAwarded).sort()).toEqual([0, 100]);
    expect(await repo.getProfile('player-1')).toMatchObject({ pveProgress: { gold: 150, clearedStages: 10 } });
    expect(await repo.getProfile('player-2')).toMatchObject({ pveProgress: { gold: 50, clearedStages: 0 } });
    expect(await repo.recordVerifiedPveMatch('missing', win(1))).toBeNull();
  });
});
