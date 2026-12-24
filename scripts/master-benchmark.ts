import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { performance } from 'node:perf_hooks';
import {
  computeAiMulligan,
  computeNextAiAction,
  createMatch,
  dispatchAction,
  getAllDecks,
  getCollectibleCards,
  type GameState,
  type MasterSearchConfig,
  type PlayerId,
} from '../src/engine';
import { mirror, unmirror } from '../src/engine/botPerspective';
import { deckPartition } from './bot-tournament/rules';

interface MatchPairSpec {
  id: string;
  deckA: string;
  deckB: string;
  deckAColor: string;
  deckBColor: string;
  deckACardIds?: string[];
  deckAColors?: GameState['players']['player']['deckColors'];
  seed: number;
}

interface SingleGameOutcome {
  masterSeat: PlayerId;
  masterDeck: string;
  masterColor: string;
  oppDeck: string;
  result: 'WIN' | 'LOSS' | 'DRAW' | 'BLOCKED';
  actions: number;
  masterMs: number[];
  hardMs: number[];
}

interface WorkerPayload {
  specs: MatchPairSpec[];
  searchConfig?: Partial<MasterSearchConfig>;
}

function getPriority(s: GameState): PlayerId | undefined {
  return (
    s.pendingBoardKeepChoice?.playerId ??
    s.pendingDrawHandChoice?.playerId ??
    (s.turnStep === 'DECLARE_BLOCKERS'
      ? s.combat?.defendingPlayer
      : s.turnStep === 'COMBAT_TRICKS'
        ? s.combat?.priorityPlayer
        : s.activePlayer)
  );
}

function runSingleGame(
  spec: MatchPairSpec,
  masterSeat: PlayerId,
  searchConfig?: Partial<MasterSearchConfig>,
): SingleGameOutcome {
  const playerIsMaster = masterSeat === 'player';
  const matchCfg = {
    playerDeckId: spec.deckA,
    aiDeckId: spec.deckB,
    ...(spec.deckACardIds ? { playerDeckCardIds: spec.deckACardIds, playerColors: spec.deckAColors } : {}),
    seed: spec.seed,
    aiDifficulty: 'hard' as const,
  };
  let state = createMatch(matchCfg).state;

  const masterMs: number[] = [];
  const hardMs: number[] = [];
  let actions = 0;

  try {
    for (const playerId of ['player', 'ai'] as const) {
      const diff = playerId === masterSeat ? 'master' : 'hard';
      state = dispatchAction(state, {
        type: 'CONFIRM_MULLIGAN',
        playerId,
        replaceInstanceIds: computeAiMulligan(state, playerId, diff),
      }).state;
    }

    while (state.phase === 'PLAYING' && actions < 1600) {
      const active = getPriority(state);
      if (!active) break;
      const view = active === 'ai' ? state : mirror(state);
      const isMaster = active === masterSeat;
      const t0 = performance.now();
      const choice = isMaster
        ? computeNextAiAction(view, 'master', undefined, searchConfig)
        : computeNextAiAction(view, 'hard');
      const dt = performance.now() - t0;
      if (isMaster) masterMs.push(dt);
      else hardMs.push(dt);
      if (!choice) break;

      const after = dispatchAction(state, active === 'ai' ? choice : unmirror(choice)).state;
      if (after === state) break;
      state = after;
      actions += 1;
    }
  } catch {
    // Blocked / errored match counted explicitly as BLOCKED
  }

  const result: SingleGameOutcome['result'] =
    state.winner === 'DRAW'
      ? 'DRAW'
      : !state.winner
        ? 'BLOCKED'
        : state.winner === (masterSeat === 'ai' ? 'AI_WIN' : 'PLAYER_WIN')
          ? 'WIN'
          : 'LOSS';

  return {
    masterSeat,
    masterDeck: playerIsMaster ? spec.deckA : spec.deckB,
    masterColor: playerIsMaster ? spec.deckAColor : spec.deckBColor,
    oppDeck: playerIsMaster ? spec.deckB : spec.deckA,
    result,
    actions,
    masterMs,
    hardMs,
  };
}

function runWorker(payload: WorkerPayload): SingleGameOutcome[] {
  const results: SingleGameOutcome[] = [];
  let done = 0;
  for (const spec of payload.specs) {
    // Paired seeded evaluation: Master plays BOTH seats on the exact same deal/seed!
    results.push(runSingleGame(spec, 'player', payload.searchConfig));
    results.push(runSingleGame(spec, 'ai', payload.searchConfig));
    done += 1;
    if (done % 4 === 0 || done === payload.specs.length) {
      const w = results.filter((r) => r.result === 'WIN').length;
      const l = results.filter((r) => r.result === 'LOSS').length;
      process.stderr.write(`[bench worker] pairs=${done}/${payload.specs.length} (${w}W-${l}L)\n`);
    }
  }
  return results;
}

function percentile(values: number[], p: number): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p))];
}

function binomialOneSided(wins: number, total: number): number {
  if (total === 0) return 1;
  // Normal approximation for large n, exact sum for n <= 200
  let p = 0;
  const logFact = (n: number) => {
    let s = 0;
    for (let i = 2; i <= n; i++) s += Math.log(i);
    return s;
  };
  const lfN = logFact(total);
  for (let k = wins; k <= total; k++) {
    p += Math.exp(lfN - logFact(k) - logFact(total - k) - total * Math.LN2);
  }
  return Math.min(1, p);
}

if (!isMainThread) {
  parentPort?.postMessage(runWorker(workerData as WorkerPayload));
} else {
  const args = process.argv.slice(2);
  let split: 'holdout' | 'all' | 'custom' = 'holdout';
  let seed = 20261212;
  let pairsPerDeck = 1;
  let mirrorMode = false;
  let shardIdx = 0;
  let shardTotal = 1;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--split' && args[i + 1]) split = args[++i] as 'holdout' | 'all' | 'custom';
    else if (args[i] === '--seed' && args[i + 1]) seed = Number(args[++i]);
    else if (args[i] === '--pairs-per-deck' && args[i + 1]) pairsPerDeck = Math.max(1, Number(args[++i]));
    else if (args[i] === '--mirror') mirrorMode = true;
    else if (args[i] === '--shard' && args[i + 1]) {
      const [a, b] = args[++i].split('/').map(Number);
      if (Number.isInteger(a) && Number.isInteger(b) && b > 0 && a >= 0 && a < b) {
        shardIdx = a;
        shardTotal = b;
      }
    }
  }

  const allDecks = getAllDecks();
  const { holdout } = deckPartition(allDecks, seed);
  const roster = split === 'holdout' ? holdout : allDecks;

  const specs: MatchPairSpec[] = [];
  if (split === 'custom') {
    // Test Green's custom 40-card Wings of Judgment deck (Master vs Hard, paired seats!)
    const collectible = getCollectibleCards();
    const wingsList: [string, number][] = [
      ['คำอธิษฐาน', 3],
      ['ผู้รับใช้สวรรค์', 3],
      ['เทวทูตถือตะเกียง', 2],
      ['พรฉับพลันแห่งวิหาร', 2],
      ['เทวทูตผู้คุ้มกัน', 4],
      ['พลธนูวิหารศักดิ์สิทธิ์', 4],
      ['กริฟฟินขององครักษ์ทูต', 3],
      ['ผู้พิทักษ์แห่งแสงรุ่งอรุณ', 2],
      ['เทวทูตรัศมีแห่งวิหารศักดิ์สิทธิ์', 3],
      ['อัศวินประจำวิหารศักดิ์สิทธิ์', 3],
      ['คำพิพากษาแห่งผู้บริสุทธิ์', 3],
      ['ผู้พิทักษ์ระฆังแห่งวิหารศักดิ์สิทธิ์', 2],
      ['ผู้พิทักษ์สภาแห่งวิหารศักดิ์สิทธิ์', 2],
      ['วันสิ้นสุดแห่งผู้รุกราน', 2],
      ['อาเรล ผู้พิทักษ์คำปฏิญาณ', 1],
      ['มหาเทวทูตออเรเลีย แห่งวิหารศักดิ์สิทธิ์', 1],
    ];
    const wingsIds = wingsList.flatMap(([name, qty]) => {
      const card = collectible.find((c) => c.name === name);
      if (!card) throw new Error(`Missing card: ${name}`);
      return Array(qty).fill(card.id);
    });
    const opponents = ['yellow_deck', 'variant_yellow_muster', 'red_deck', 'blue_deck', 'black_deck', 'green_deck', 'gray_deck', 'white_deck'];
    for (let i = 0; i < opponents.length; i++) {
      const opp = allDecks.find((d) => d.id === opponents[i]) ?? allDecks[i];
      specs.push({
        id: `custom-wings-${i}`,
        deckA: 'custom_wings_of_judgment',
        deckB: opp.id,
        deckAColor: 'CUSTOM_WHITE',
        deckBColor: opp.color,
        deckACardIds: wingsIds,
        deckAColors: ['WHITE'],
        seed: (seed + 9000 + i * 37) >>> 0,
      });
    }
  } else {
    // Every deck in the chosen roster plays `pairsPerDeck` paired matches (both seats = 2*pairsPerDeck games!)
    for (let r = 0; r < pairsPerDeck; r++) {
      for (let i = 0; i < roster.length; i++) {
        if (i % shardTotal !== shardIdx) continue;
        const a = roster[i];
        const b = mirrorMode ? a : roster[(i + 1 + r * 5) % roster.length];
        specs.push({
          id: `${split}${mirrorMode ? '-mirror' : ''}-r${r}-i${i}`,
          deckA: a.id,
          deckB: b.id,
          deckAColor: a.color,
          deckBColor: b.color,
          seed: (seed + 50000 + r * 1009 + i * 53) >>> 0,
        });
      }
    }
  }

  const workers = Math.max(1, Math.min(4, availableParallelism()));
  const jobs: WorkerPayload[] = Array.from({ length: workers }, (_, lane) => ({
    specs: specs.filter((_, idx) => idx % workers === lane),
  })).filter((j) => j.specs.length > 0);

  const tStart = performance.now();
  const outputs = await Promise.all(
    jobs.map(
      (job) =>
        new Promise<SingleGameOutcome[]>((resolvePromise, reject) => {
          const child = new Worker(new URL(import.meta.url), { workerData: job });
          let res: SingleGameOutcome[] | undefined;
          child.once('message', (m) => {
            res = m as SingleGameOutcome[];
          });
          child.once('error', reject);
          child.once('exit', (code) =>
            code === 0 && res ? resolvePromise(res) : reject(new Error(`Bench worker failed (${code})`)),
          );
        }),
    ),
  );
  const elapsedSec = (performance.now() - tStart) / 1000;
  const games = outputs.flat();

  let wins = 0;
  let losses = 0;
  let draws = 0;
  let blocked = 0;
  const masterLat: number[] = [];
  const hardLat: number[] = [];
  const byColor: Record<string, { wins: number; losses: number; draws: number; blocked: number }> = {};

  for (const g of games) {
    byColor[g.masterColor] ??= { wins: 0, losses: 0, draws: 0, blocked: 0 };
    if (g.result === 'WIN') {
      wins += 1;
      byColor[g.masterColor].wins += 1;
    } else if (g.result === 'LOSS') {
      losses += 1;
      byColor[g.masterColor].losses += 1;
    } else if (g.result === 'DRAW') {
      draws += 1;
      byColor[g.masterColor].draws += 1;
    } else {
      blocked += 1;
      byColor[g.masterColor].blocked += 1;
    }
    masterLat.push(...g.masterMs);
    hardLat.push(...g.hardMs);
  }

  // Paired pair-win statistics (2-0 = positive, 0-2 = negative, 1-1 = split)
  let pairPositive = 0;
  let pairNegative = 0;
  let pairSplit = 0;
  for (let i = 0; i < games.length; i += 2) {
    const a = games[i];
    const b = games[i + 1];
    if (!a || !b) continue;
    const score = (a.result === 'WIN' ? 1 : 0) + (b.result === 'WIN' ? 1 : 0);
    if (score === 2) pairPositive += 1;
    else if (score === 0 && a.result === 'LOSS' && b.result === 'LOSS') pairNegative += 1;
    else pairSplit += 1;
  }

  const decided = wins + losses;
  const winRate = decided > 0 ? (wins / decided) * 100 : 0;
  const masterMeanMs = masterLat.length ? masterLat.reduce((s, n) => s + n, 0) / masterLat.length : 0;
  const hardMeanMs = hardLat.length ? hardLat.reduce((s, n) => s + n, 0) / hardLat.length : 0;

  const byColorFormatted = Object.fromEntries(
    Object.entries(byColor)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([color, c]) => {
        const d = c.wins + c.losses;
        return [color, { ...c, winRatePct: d > 0 ? Number(((c.wins / d) * 100).toFixed(1)) : 0 }];
      }),
  );

  const holdoutIds = new Set(holdout.map((d) => d.id));
  const summarizeSlice = (slice: SingleGameOutcome[]) => {
    const w = slice.filter((g) => g.result === 'WIN').length;
    const l = slice.filter((g) => g.result === 'LOSS').length;
    const dr = slice.filter((g) => g.result === 'DRAW').length;
    const bl = slice.filter((g) => g.result === 'BLOCKED').length;
    const dec = w + l;
    return {
      games: slice.length,
      wins: w,
      losses: l,
      draws: dr,
      blocked: bl,
      winRatePct: dec > 0 ? Number(((w / dec) * 100).toFixed(2)) : 0,
      pOneSidedGames: Number(binomialOneSided(w, dec).toFixed(5)),
    };
  };

  const report = {
    split,
    mirror: mirrorMode,
    seed,
    decksCovered: split === 'custom' ? 9 : roster.length,
    pairs: specs.length,
    games: games.length,
    wins,
    losses,
    draws,
    blocked,
    winRatePct: Number(winRate.toFixed(2)),
    pairBreakdown: { sweep2_0: pairPositive, split1_1: pairSplit, swept0_2: pairNegative },
    pOneSidedPairs: Number(binomialOneSided(pairPositive, pairPositive + pairNegative).toFixed(5)),
    pOneSidedGames: Number(binomialOneSided(wins, decided).toFixed(5)),
    ...(split === 'all'
      ? {
          holdoutSubset: summarizeSlice(games.filter((g) => holdoutIds.has(g.masterDeck))),
          trainSubset: summarizeSlice(games.filter((g) => !holdoutIds.has(g.masterDeck))),
        }
      : {}),
    latencyMs: {
      masterMean: Number(masterMeanMs.toFixed(1)),
      masterP95: Number(percentile(masterLat, 0.95).toFixed(1)),
      hardMean: Number(hardMeanMs.toFixed(1)),
      hardP95: Number(percentile(hardLat, 0.95).toFixed(1)),
    },
    elapsedSec: Number(elapsedSec.toFixed(1)),
    byColor: byColorFormatted,
  };

  process.stdout.write(JSON.stringify(report, null, 2) + '\n');
}
