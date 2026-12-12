const FEATURES = ['damage', 'board', 'manaReserve', 'safety'];
const GRID = [0, 0.5, -0.5, 1, -1];

function exactFields(value, keys) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Expected a structured replay record');
  }
  if (Object.keys(value).some(key => !keys.includes(key))) throw new Error('Unexpected field in replay dataset');
  if (keys.some(key => !Object.hasOwn(value, key))) throw new Error('Required replay field is missing');
}

function validate(data) {
  exactFields(data, ['version', 'matches']);
  if (data.version !== 1) throw new Error('Unsupported replay dataset version');
  if (!Array.isArray(data.matches) || data.matches.length < 4 || data.matches.length > 1000) {
    throw new Error('Dataset must contain at least 4 and at most 1000 matches');
  }
  for (const match of data.matches) {
    exactFields(match, ['decisions']);
    if (!Array.isArray(match.decisions) || !match.decisions.length || match.decisions.length > 100) {
      throw new Error('Each match needs between 1 and 100 decisions');
    }
    for (const row of match.decisions) {
      exactFields(row, ['candidates', 'preferredIndex']);
      if (!Array.isArray(row.candidates) || row.candidates.length < 2 || row.candidates.length > 20) {
        throw new Error('Each decision needs between 2 and 20 prevalidated legal candidates');
      }
      if (!Number.isInteger(row.preferredIndex) || row.preferredIndex < 0 || row.preferredIndex >= row.candidates.length) {
        throw new Error('preferredIndex must refer to a legal candidate position');
      }
      for (const candidate of row.candidates) {
        exactFields(candidate, ['baselineScore', ...FEATURES]);
        for (const feature of FEATURES) {
          if (!Number.isFinite(candidate[feature]) || Math.abs(candidate[feature]) > 1) {
            throw new Error(`${feature} must be a finite number between -1 and 1`);
          }
        }
        if (!Number.isFinite(candidate.baselineScore) || Math.abs(candidate.baselineScore) > 1000000) {
          throw new Error('baselineScore must be a finite planner score within ±1000000');
        }
      }
    }
  }
}

const ZERO = [0, 0, 0, 0];

function rank(row, weights) {
  let best = -Infinity;
  let selected = 0;
  for (let i = 0; i < row.candidates.length; i++) {
    const c = row.candidates[i];
    const dot = weights[0] * c.damage + weights[1] * c.board + weights[2] * c.manaReserve + weights[3] * c.safety;
    const score = c.baselineScore + 4 * Math.min(1, Math.max(-1, dot));
    if (score > best) {
      best = score;
      selected = i;
    }
  }
  return selected;
}

function evaluate(matches, weights) {
  let correct = 0;
  let decisions = 0;
  let macro = 0;
  for (const match of matches) {
    let perMatch = 0;
    for (const row of match.decisions) perMatch += Number(rank(row, weights) === row.preferredIndex);
    correct += perMatch;
    decisions += match.decisions.length;
    macro += perMatch / match.decisions.length;
  }
  return { correct, decisions, accuracy: correct / decisions, matchMeanAccuracy: macro / matches.length };
}

function summary(matches, weights) {
  const baseline = evaluate(matches, ZERO);
  const learned = evaluate(matches, weights);
  return {
    matches: matches.length,
    decisions: baseline.decisions,
    baselineCorrect: baseline.correct,
    learnedCorrect: learned.correct,
    baselineAccuracy: baseline.accuracy,
    learnedAccuracy: learned.accuracy,
    baselineMatchMeanAccuracy: baseline.matchMeanAccuracy,
    learnedMatchMeanAccuracy: learned.matchMeanAccuracy,
  };
}

/** Preference matching is not a win-rate prediction. Holdout never selects a profile. */
export function learnReplayProfile(dataset) {
  validate(dataset);
  const train = dataset.matches.filter((_, i) => i % 4 !== 3);
  const holdout = dataset.matches.filter((_, i) => i % 4 === 3);
  let best = ZERO;
  let bestCost = 0;
  let bestAccuracy = evaluate(train, best).matchMeanAccuracy;
  for (const damage of GRID) for (const board of GRID) for (const manaReserve of GRID) for (const safety of GRID) {
    const weights = [damage, board, manaReserve, safety];
    const accuracy = evaluate(train, weights).matchMeanAccuracy;
    const cost = weights.reduce((sum, weight) => sum + Math.abs(weight), 0);
    if (accuracy > bestAccuracy || (accuracy === bestAccuracy && cost < bestCost)) {
      best = weights;
      bestAccuracy = accuracy;
      bestCost = cost;
    }
  }
  return {
    profile: { version: 1, weights: Object.fromEntries(FEATURES.map((feature, i) => [feature, best[i]])) },
    report: { train: summary(train, best), holdout: summary(holdout, best) },
  };
}

