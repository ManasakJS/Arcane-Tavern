import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  computeAiMulligan,
  computeNextAiAction,
  createMatch,
  dispatchAction,
  extractMasterFeatures,
  getAllDecks,
  MASTER_EVAL_MODEL,
  MASTER_FEATURE_NAMES,
  type GameState,
  type MasterEvalModel,
  type MasterSearchConfig,
  type PlayerId,
} from '../src/engine';
import { mirror, unmirror } from '../src/engine/botPerspective';
import { deckPartition } from './bot-tournament/rules';

interface TrainingSample {
  features: number[];
  label: number; // 1 = seat won, 0 = seat lost
  weight: number;
}

interface WorkerJob {
  pairs: { deckA: string; deckB: string; seed: number; mode: 'hard_vs_hard' | 'master_vs_hard' | 'master_vs_master' }[];
  model: MasterEvalModel;
  searchConfig: Partial<MasterSearchConfig>;
}

interface WorkerResult {
  samples: TrainingSample[];
  completedGames: number;
  blockedGames: number;
  draws: number;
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

function playAndCollect(
  deckA: string,
  deckB: string,
  seed: number,
  mode: 'hard_vs_hard' | 'master_vs_hard' | 'master_vs_master',
  model: MasterEvalModel,
  searchConfig: Partial<MasterSearchConfig>,
): { samples: TrainingSample[]; winner: GameState['winner'] } {
  let state = createMatch({
    playerDeckId: deckA,
    aiDeckId: deckB,
    seed,
    aiDifficulty: 'hard',
  }).state;

  const pDiff = mode === 'master_vs_master' ? 'master' : 'hard';
  const aDiff = mode === 'hard_vs_hard' ? 'hard' : 'master';

  for (const playerId of ['player', 'ai'] as const) {
    const diff = playerId === 'player' ? pDiff : aDiff;
    state = dispatchAction(state, {
      type: 'CONFIRM_MULLIGAN',
      playerId,
      replaceInstanceIds: computeAiMulligan(state, playerId, diff),
    }).state;
  }

  const rawSnapshots: { features: number[]; seat: PlayerId; turn: number }[] = [];
  let lastRecordedTurn = -1;
  let actions = 0;

  try {
    while (state.phase === 'PLAYING' && actions < 1200) {
      const active = getPriority(state);
      if (!active) break;

      // Record symmetric state features once per turn at MAIN_1 / MAIN_2 for BOTH seats
      if ((state.turnStep === 'MAIN_1' || state.turnStep === 'MAIN_2') && state.turnNumber !== lastRecordedTurn && state.turnNumber >= 2) {
        lastRecordedTurn = state.turnNumber;
        rawSnapshots.push({ features: extractMasterFeatures(state), seat: 'ai', turn: state.turnNumber });
        rawSnapshots.push({ features: extractMasterFeatures(mirror(state)), seat: 'player', turn: state.turnNumber });
      }

      const view = active === 'ai' ? state : mirror(state);
      const diff = active === 'ai' ? aDiff : pDiff;
      const choice =
        diff === 'master'
          ? computeNextAiAction(view, 'master', undefined, { ...searchConfig, model })
          : computeNextAiAction(view, 'hard');
      if (!choice) break;

      const after = dispatchAction(state, active === 'ai' ? choice : unmirror(choice)).state;
      if (after === state) break;
      state = after;
      actions += 1;
    }
  } catch {
    return { samples: [], winner: null };
  }

  if (state.winner !== 'AI_WIN' && state.winner !== 'PLAYER_WIN') {
    return { samples: [], winner: state.winner };
  }

  const totalTurns = Math.max(1, state.turnNumber);
  const samples: TrainingSample[] = rawSnapshots.map((snap) => {
    const won =
      (snap.seat === 'ai' && state.winner === 'AI_WIN') ||
      (snap.seat === 'player' && state.winner === 'PLAYER_WIN');
    // TD-style temporal proximity weighting: later states have sharper win/loss signal,
    // early states still contribute ramp/curve/tempo learning.
    const progress = snap.turn / totalTurns;
    const weight = 0.25 + 0.75 * progress * progress;
    return { features: snap.features, label: won ? 1 : 0, weight };
  });

  return { samples, winner: state.winner };
}

function runWorker(job: WorkerJob): WorkerResult {
  const samples: TrainingSample[] = [];
  let completedGames = 0;
  let blockedGames = 0;
  let draws = 0;

  for (const item of job.pairs) {
    const res = playAndCollect(item.deckA, item.deckB, item.seed, item.mode, job.model, job.searchConfig);
    if (res.winner === 'AI_WIN' || res.winner === 'PLAYER_WIN') {
      completedGames += 1;
      samples.push(...res.samples);
    } else if (res.winner === 'DRAW') {
      draws += 1;
    } else {
      blockedGames += 1;
    }
  }

  return { samples, completedGames, blockedGames, draws };
}

function sigmoid(z: number): number {
  if (z >= 30) return 1 - 1e-13;
  if (z <= -30) return 1e-13;
  return 1 / (1 + Math.exp(-z));
}

function evaluateDataset(samples: readonly TrainingSample[], weights: readonly number[]) {
  let lossSum = 0;
  let weightSum = 0;
  let correct = 0;
  for (const s of samples) {
    let z = 0;
    for (let i = 0; i < weights.length; i++) z += weights[i] * s.features[i];
    const p = sigmoid(z);
    const loss = -(s.label * Math.log(p) + (1 - s.label) * Math.log(1 - p));
    lossSum += loss * s.weight;
    weightSum += s.weight;
    if ((p >= 0.5 ? 1 : 0) === s.label) correct += 1;
  }
  return {
    logLoss: weightSum > 0 ? lossSum / weightSum : 0.693,
    accuracy: samples.length > 0 ? correct / samples.length : 0.5,
  };
}

/**
 * Fits symmetric L2-regularized logistic regression (zero bias for guaranteed seat symmetry)
 * using full-batch Adam + cosine learning rate decay, starting from domain prior.
 */
function fitLogisticWeights(
  trainSamples: readonly TrainingSample[],
  valSamples: readonly TrainingSample[],
  prior: readonly number[],
  lambda: number,
  epochs = 260,
): { weights: number[]; trainLoss: number; valLoss: number; valAcc: number } {
  const dim = prior.length;
  const w = [...prior];
  const m = new Array(dim).fill(0);
  const v = new Array(dim).fill(0);
  const totalWeight = trainSamples.reduce((s, x) => s + x.weight, 0) || 1;

  let bestW = [...w];
  let bestValLoss = evaluateDataset(valSamples, w).logLoss;

  for (let epoch = 1; epoch <= epochs; epoch++) {
    const grad = new Array(dim).fill(0);
    for (const s of trainSamples) {
      let z = 0;
      for (let i = 0; i < dim; i++) z += w[i] * s.features[i];
      const err = (sigmoid(z) - s.label) * s.weight;
      for (let i = 0; i < dim; i++) grad[i] += err * s.features[i];
    }

    const lr = 0.06 * (0.1 + 0.9 * 0.5 * (1 + Math.cos((Math.PI * epoch) / epochs)));
    const beta1 = 0.9;
    const beta2 = 0.999;
    const eps = 1e-8;

    const unconstrainedIdx = MASTER_FEATURE_NAMES.indexOf('graveyardUtilityDiff');
    for (let i = 0; i < dim; i++) {
      // L2 shrinkage towards gentle prior regularization (keeps rare features well-behaved)
      const g = grad[i] / totalWeight + lambda * (w[i] - prior[i] * 0.15);
      m[i] = beta1 * m[i] + (1 - beta1) * g;
      v[i] = beta2 * v[i] + (1 - beta2) * g * g;
      const mHat = m[i] / (1 - Math.pow(beta1, epoch));
      const vHat = v[i] / (1 - Math.pow(beta2, epoch));
      w[i] -= (lr * mHat) / (Math.sqrt(vHat) + eps);
      // Projected non-negative constraint on all strictly positive-oriented features prevents
      // observational confounding (e.g. Reach or Retaliation Danger flipping negative).
      const minW = i === unconstrainedIdx ? -0.5 : 0;
      w[i] = Math.max(minW, Math.min(4.5, w[i]));
    }

    if (epoch % 10 === 0 || epoch === epochs) {
      const val = evaluateDataset(valSamples, w);
      if (val.logLoss < bestValLoss) {
        bestValLoss = val.logLoss;
        bestW = [...w];
      }
    }
  }

  const finalTrain = evaluateDataset(trainSamples, bestW);
  const finalVal = evaluateDataset(valSamples, bestW);
  return { weights: bestW, trainLoss: finalTrain.logLoss, valLoss: finalVal.logLoss, valAcc: finalVal.accuracy };
}

function runParallel(jobs: WorkerJob[]): Promise<WorkerResult[]> {
  return Promise.all(
    jobs.map(
      (job) =>
        new Promise<WorkerResult>((resolvePromise, reject) => {
          const child = new Worker(new URL(import.meta.url), { workerData: job });
          let out: WorkerResult | undefined;
          child.once('message', (msg) => {
            out = msg as WorkerResult;
          });
          child.once('error', reject);
          child.once('exit', (code) =>
            code === 0 && out ? resolvePromise(out) : reject(new Error(`Self-play worker failed (code=${code})`)),
          );
        }),
    ),
  );
}

function formatWeightsFile(model: MasterEvalModel): string {
  const lines = model.weights.map((w, i) => `    ${w.toFixed(4)},  // ${MASTER_FEATURE_NAMES[i]}`).join('\n');
  return `/**
 * Generalized Self-Play Learned Evaluator Weights for Master AI.
 * All 28 features are deck-agnostic and derived strictly from public GameState
 * (works across all 76 preset decks and any custom 40-card deck).
 */

export const MASTER_FEATURE_NAMES = [
${MASTER_FEATURE_NAMES.map((n) => `  '${n}',`).join('\n')}
] as const;

export type MasterFeatureName = (typeof MASTER_FEATURE_NAMES)[number];
export type MasterWeightVector = readonly number[];

export interface MasterEvalModel {
  readonly version: number;
  readonly trainedOn: string;
  readonly trainingGames: number;
  readonly trainingSamples: number;
  readonly holdoutLogLoss: number;
  readonly bias: number;
  readonly weights: MasterWeightVector;
}

/**
 * Self-Play trained weights generated by scripts/master-selfplay-train.ts
 * across the 50-deck Train partition (26 Holdout decks strictly unseen during training).
 */
export const MASTER_EVAL_MODEL: MasterEvalModel = {
  version: ${model.version},
  trainedOn: '${model.trainedOn}',
  trainingGames: ${model.trainingGames},
  trainingSamples: ${model.trainingSamples},
  holdoutLogLoss: ${model.holdoutLogLoss.toFixed(5)},
  bias: ${model.bias.toFixed(4)},
  weights: [
${lines}
  ],
};
`;
}

if (!isMainThread) {
  parentPort?.postMessage(runWorker(workerData as WorkerJob));
} else {
  const args = process.argv.slice(2);
  let seed = 20261212;
  let gen0Games = 100; // across all 50 train decks
  let gen1Games = 60;  // on-policy Master self-play across all 50 train decks
  let writeWeights = false;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--seed' && args[i + 1]) seed = Number(args[++i]);
    else if (args[i] === '--gen0' && args[i + 1]) gen0Games = Number(args[++i]);
    else if (args[i] === '--gen1' && args[i + 1]) gen1Games = Number(args[++i]);
    else if (args[i] === '--write') writeWeights = true;
  }

  const workers = Math.max(1, Math.min(4, availableParallelism()));
  const { train, holdout } = deckPartition(getAllDecks(), seed);
  process.stderr.write(
    `[Master Self-Play] workers=${workers} trainDecks=${train.length} holdoutDecks=${holdout.length} gen0=${gen0Games} gen1=${gen1Games}\n`,
  );

  // Build balanced matchups covering ALL 50 train decks (50% mirror matches to remove deck-tier confounding + 50% cross-deck)
  const buildSchedule = (
    count: number,
    mode: 'hard_vs_hard' | 'master_vs_hard' | 'master_vs_master',
    salt: number,
  ) => {
    const list: WorkerJob['pairs'] = [];
    for (let i = 0; i < count; i++) {
      const a = train[i % train.length].id;
      const isMirror = i % 2 === 0;
      const offset = 1 + ((i * 7 + Math.floor(i / train.length) * 13) % (train.length - 1));
      const b = isMirror ? a : train[(i + offset) % train.length].id;
      list.push({ deckA: a, deckB: b, seed: (seed + salt + i * 97) >>> 0, mode });
    }
    return list;
  };

  const splitJobs = (
    pairs: WorkerJob['pairs'],
    model: MasterEvalModel,
    searchConfig: Partial<MasterSearchConfig>,
  ): WorkerJob[] =>
    Array.from({ length: workers }, (_, lane) => ({
      pairs: pairs.filter((_, idx) => idx % workers === lane),
      model,
      searchConfig,
    })).filter((j) => j.pairs.length > 0);

  // Generation 0: broad cross-deck Hard vs Hard across all 50 Train decks (fast, unbiased state coverage)
  const gen0Pairs = buildSchedule(gen0Games, 'hard_vs_hard', 1000);
  const fastTrainConfig: Partial<MasterSearchConfig> = { worlds: 2, maxCandidates: 5, maxRolloutSteps: 14, maxTotalNodes: 90 };
  const gen0Res = await runParallel(splitJobs(gen0Pairs, MASTER_EVAL_MODEL, fastTrainConfig));
  const gen0Samples = gen0Res.flatMap((r) => r.samples);
  const gen0Completed = gen0Res.reduce((s, r) => s + r.completedGames, 0);
  const gen0Blocked = gen0Res.reduce((s, r) => s + r.blockedGames, 0);
  process.stderr.write(
    `[Gen 0] completed=${gen0Completed}/${gen0Pairs.length} blocked=${gen0Blocked} samples=${gen0Samples.length}\n`,
  );

  // Split 80/20 inside Train samples for hyperparameter validation (Holdout decks remain 100% untouched!)
  const splitSamples = (all: TrainingSample[]) => ({
    tr: all.filter((_, idx) => idx % 5 !== 4),
    va: all.filter((_, idx) => idx % 5 === 4),
  });

  const s0 = splitSamples(gen0Samples);
  const fitGen1 = fitLogisticWeights(s0.tr, s0.va, MASTER_EVAL_MODEL.weights, 0.008);
  const gen1Model: MasterEvalModel = {
    ...MASTER_EVAL_MODEL,
    version: 2,
    trainedOn: `selfplay-gen1-50train-seed${seed}`,
    trainingGames: gen0Completed,
    trainingSamples: gen0Samples.length,
    holdoutLogLoss: fitGen1.valLoss,
    weights: fitGen1.weights,
  };
  process.stderr.write(
    `[Gen 1 Fit] trainLoss=${fitGen1.trainLoss.toFixed(4)} valLoss=${fitGen1.valLoss.toFixed(4)} valAcc=${(fitGen1.valAcc * 100).toFixed(1)}%\n`,
  );

  // Generation 1: On-policy Self-Play (Master-Gen1 vs Hard and Master-Gen1 vs Master-Gen1 across all 50 train decks)
  let allSamples = [...gen0Samples];
  let totalCompleted = gen0Completed;
  let totalBlocked = gen0Blocked;

  if (gen1Games > 0) {
    const gen1Pairs = [
      ...buildSchedule(Math.floor(gen1Games * 0.5), 'master_vs_hard', 20000),
      ...buildSchedule(gen1Games - Math.floor(gen1Games * 0.5), 'master_vs_master', 40000),
    ];
    const gen1Res = await runParallel(splitJobs(gen1Pairs, gen1Model, fastTrainConfig));
    const gen1Samples = gen1Res.flatMap((r) => r.samples);
    const g1Comp = gen1Res.reduce((s, r) => s + r.completedGames, 0);
    const g1Blk = gen1Res.reduce((s, r) => s + r.blockedGames, 0);
    totalCompleted += g1Comp;
    totalBlocked += g1Blk;
    // Emphasize on-policy Gen 1 samples slightly (1.25x weight)
    for (const sample of gen1Samples) allSamples.push({ ...sample, weight: sample.weight * 1.25 });
    process.stderr.write(
      `[Gen 1 Self-Play] completed=${g1Comp}/${gen1Pairs.length} blocked=${g1Blk} newSamples=${gen1Samples.length}\n`,
    );
  }

  // Sweep L2 regularization on internal validation split
  const combined = splitSamples(allSamples);
  const priorMetrics = evaluateDataset(combined.va, MASTER_EVAL_MODEL.weights);
  let bestFit = fitLogisticWeights(combined.tr, combined.va, MASTER_EVAL_MODEL.weights, 0.005);
  let bestLambda = 0.005;
  for (const lambda of [0.002, 0.01, 0.025, 0.05]) {
    const candidate = fitLogisticWeights(combined.tr, combined.va, MASTER_EVAL_MODEL.weights, lambda);
    if (candidate.valLoss < bestFit.valLoss) {
      bestFit = candidate;
      bestLambda = lambda;
    }
  }

  const finalModel: MasterEvalModel = {
    version: 2,
    trainedOn: `selfplay-gen2-50train-seed${seed}`,
    trainingGames: totalCompleted,
    trainingSamples: allSamples.length,
    holdoutLogLoss: bestFit.valLoss,
    bias: 0,
    weights: bestFit.weights,
  };

  if (writeWeights) {
    const targetPath = resolve('src/engine/masterWeights.ts');
    writeFileSync(targetPath, formatWeightsFile(finalModel), 'utf8');
    process.stderr.write(`[Wrote] ${targetPath}\n`);
  }

  const summary = {
    seed,
    trainDecks: train.length,
    holdoutDecksUntouched: holdout.length,
    totalCompletedGames: totalCompleted,
    totalBlockedGames: totalBlocked,
    totalSamples: allSamples.length,
    bestLambda,
    priorValLogLoss: Number(priorMetrics.logLoss.toFixed(5)),
    priorValAcc: Number((priorMetrics.accuracy * 100).toFixed(2)),
    learnedTrainLogLoss: Number(bestFit.trainLoss.toFixed(5)),
    learnedValLogLoss: Number(bestFit.valLoss.toFixed(5)),
    learnedValAcc: Number((bestFit.valAcc * 100).toFixed(2)),
    topWeights: MASTER_FEATURE_NAMES.map((name, i) => ({ name, weight: Number(bestFit.weights[i].toFixed(4)) }))
      .sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight))
      .slice(0, 12),
  };
  process.stdout.write(JSON.stringify(summary, null, 2) + '\n');
}
