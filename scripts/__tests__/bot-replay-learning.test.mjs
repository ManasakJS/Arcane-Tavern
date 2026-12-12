import { describe, expect, it } from 'vitest';
import { learnReplayProfile } from '../bot-replay-learning.mjs';

const candidate = (safety, baselineScore) => ({ damage: 0, board: 0, manaReserve: 0, safety, baselineScore });
const decision = (prefer = 1) => ({ candidates: [candidate(-1, 10), candidate(1, 11)], preferredIndex: prefer });
const dataset = (holdoutPreference = 0) => ({
  version: 1,
  matches: Array.from({ length: 8 }, (_, i) => ({
    decisions: [decision(i % 4 === 3 ? holdoutPreference : 0), decision(i % 4 === 3 ? holdoutPreference : 0)],
  })),
});

describe('offline replay learning', () => {
  it('trains deterministically and evaluates held-out whole matches against the ordinary planner', () => {
    const result = learnReplayProfile(dataset());
    expect(result).toEqual(learnReplayProfile(dataset()));
    expect(result.profile.version).toBe(1);
    expect(result.profile.weights.safety).toBeLessThan(0);
    expect(Object.values(result.profile.weights).every(value => Math.abs(value) <= 1)).toBe(true);
    expect(result.report.train).toMatchObject({ matches: 6, decisions: 12 });
    expect(result.report.holdout).toMatchObject({ matches: 2, decisions: 4, baselineCorrect: 0, learnedCorrect: 4 });
  });

  it('does not learn from held-out matches', () => {
    const normal = learnReplayProfile(dataset());
    const changedHoldout = learnReplayProfile(dataset(1));
    expect(changedHoldout.profile).toEqual(normal.profile);
    expect(changedHoldout.report.holdout).toMatchObject({ baselineCorrect: 4, learnedCorrect: 0 });
  });

  it.each(['playerName', 'userId', 'opponentHand', 'deckOrder', 'seed', 'timestamp'])('rejects unauthorized field %s without logging its value', field => {
    const input = dataset();
    input.matches[0].decisions[0].candidates[0][field] = 'do-not-log-me';
    expect(() => learnReplayProfile(input)).toThrow(/Unexpected field/);
    expect(() => learnReplayProfile(input)).not.toThrow(/do-not-log-me/);
  });

  it('rejects malformed features/preferences and does not train on a single match', () => {
    const input = dataset();
    input.matches[0].decisions[0].candidates[0].manaReserve = Infinity;
    expect(() => learnReplayProfile(input)).toThrow(/manaReserve/);
    const invalid = dataset();
    invalid.matches[0].decisions[0].preferredIndex = 2;
    expect(() => learnReplayProfile(invalid)).toThrow(/preferredIndex/);
    expect(() => learnReplayProfile({ version: 1, matches: [dataset().matches[0]] })).toThrow(/at least 4/);
  });

  it('keeps zero weights when training offers no evidence of improvement', () => {
    const input = dataset(1);
    for (const match of input.matches) for (const row of match.decisions) row.preferredIndex = 1;
    expect(learnReplayProfile(input).profile.weights).toEqual({damage:0, board:0, manaReserve:0, safety:0});
  });
});
