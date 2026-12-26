import { dispatchAction } from './reducer';
import { getBoardKeepChoiceCandidates } from './reducer';
import { evaluateMasterState } from './masterEvaluator';
import { MASTER_EVAL_MODEL, type MasterEvalModel } from './masterWeights';
import type {
  CardDefinition,
  CardEffect,
  GameAction,
  GameState,
  PlayerId,
  TargetRef,
} from './types';

/**
 * Effect types introduced in modern waves (Million Year, Manor V2, GBR V2, White Core V2,
 * Gray V2, Ember, Frost Wave, etc.) whose exact board/resource/delayed impact is best
 * evaluated directly through the deterministic game reducer on a fair masked state.
 */
const MODERN_OR_COMPLEX_EFFECTS = new Set<string>([
  'RED_EMBER',
  'BLACK_MANOR_V2',
  'MANOR_HOUSEKEEPER',
  'PROUD_MANOR_MAIDS',
  'RECYCLE_MANOR_MAID',
  'LAZY_MANOR_MAIDS',
  'MYR',
  'MILLION_YEAR',
  'GBR_BLUE',
  'GREEN_V2',
  'WHITE_CORE_PACT',
  'WHITE_CORE_SUPPORT',
  'WHITE_CORE_PRIVATE',
  'WHITE_CORE_RETRIBUTION',
  'W7_JUDGMENT',
  'W7_OATH',
  'W7_SIN',
  'W7_SECOND_DAWN',
  'W7_DAWN_BUFF',
  'W7_SHIELD_OF_PROMISE',
  'GRAY_TIME_WAVE',
  'GRAY_CORE',
  'GRAY_TEMPO',
  'FROST_WAVE',
  'ADD_GENERATED_CARD_TO_HAND',
  'ADD_GENERATED_CARD_TO_GRAVEYARD',
  'SCHEDULE_TURN_EFFECTS',
  'GAIN_GRAVEYARD_RESOURCE',
  'SALVAGE_NOW',
  'REMOVE_CREATURE_STATUS',
  'AFFECT_FILTERED_CREATURES',
  'SPORE_CAST',
  'SEASONAL_FRUIT',
  'ROUND_TWENTY',
  'SCHOOL_BLADE',
  'GREAT_BLADE_FUEL',
  'TAKE_NAMED_CARDS',
  'REFRESH_CHOICE',
  'BLUE_CAP',
  'BATCH_SEVENTEEN',
  'SHUFFLE_GENERATED_CARDS',
  'ADD_WILD_FOOD',
  'TRIGGER_WET_FREEZE_TARGET',
  'DRAW_MATCHING_DECK',
  'RANDOM_ENEMY_CREATURE_DAMAGE',
]);

export function hasModernOrComplexEffect(effects: readonly CardEffect[] | undefined): boolean {
  if (!effects || effects.length === 0) return false;
  for (const e of effects) {
    if (MODERN_OR_COMPLEX_EFFECTS.has(e.type)) return true;
  }
  return false;
}

export function cardHasModernOrComplexEffect(def: CardDefinition): boolean {
  return (
    hasModernOrComplexEffect(def.effects) ||
    hasModernOrComplexEffect(def.finalTrigger) ||
    hasModernOrComplexEffect(def.activatedAbility?.effects) ||
    hasModernOrComplexEffect(def.secondaryActivatedAbility?.effects)
  );
}

/**
 * Creates a strictly public-information masked copy of `state` for safe fair simulation.
 * Masks hidden opponent hand identities, opponent deck order, own deck order, and rngState
 * while preserving public counts, visible board/graveyard, and any revealed privateCards
 * inside `pendingBoardKeepChoice` when owned by `'ai'`.
 */
export function buildFairSimSnapshot(state: GameState): GameState {
  const ai = state.players.ai;
  const opp = state.players.player;
  // Deterministic public-only RNG seed so simulation never depends on live hidden rngState
  const seed =
    ((state.turnNumber * 2654435761) ^
      (state.roundNumber * 2246822519) ^
      (ai.hero.hp * 3266489917) ^
      (opp.hero.hp * 668265263) ^
      (ai.hand.length * 374761393) ^
      (opp.hand.length * 1442695041)) >>>
    0;

  return {
    ...state,
    rngState: seed || 1,
    players: {
      ai: {
        ...ai,
        deck: ai.deck.map((_, i) => ({
          cardId: 'squire_token',
          instanceId: `sim-ai-deck-${i}`,
        })),
        hand: ai.hand,
      },
      player: {
        ...opp,
        deck: opp.deck.map((_, i) => ({
          cardId: 'squire_token',
          instanceId: `sim-opp-deck-${i}`,
        })),
        hand: opp.hand.map((_, i) => ({
          cardId: 'squire_token',
          instanceId: `sim-opp-hand-${i}`,
        })),
      },
    },
  };
}

/**
 * Resolves ANY `pendingBoardKeepChoice` for `'ai'` by simulating candidate selections
 * through the actual deterministic reducer on a fair masked state snapshot and choosing
 * the option that maximizes `evaluateMasterState`.
 *
 * Works deck-agnostically across Million Year, Manor V2, White Core V2, Gray V2, GBR V2,
 * and future card sets without hardcoding individual choice IDs.
 */
export function resolveChoiceViaFairSim(
  state: GameState,
  model: MasterEvalModel = MASTER_EVAL_MODEL,
  maxOptions = 10,
): GameAction | null {
  const pending = state.pendingBoardKeepChoice;
  if (!pending || pending.playerId !== 'ai') return null;

  // Gather legal selectable IDs from the choice payload
  let candidateIds: string[] = [];
  if (pending.privateCards && pending.privateCards.length > 0) {
    candidateIds = pending.privateCards.map((c) => c.instanceId);
  } else if (pending.eligibleInstanceIds && pending.eligibleInstanceIds.length > 0) {
    candidateIds = [...pending.eligibleInstanceIds];
  } else {
    candidateIds = getBoardKeepChoiceCandidates(state, 'ai').map((m) => m.instanceId);
  }

  // If this choice selects from graveyard/hand/custom pools not present in privateCards,
  // eligibleInstanceIds, or board candidates (e.g. CORPSECRAFT), defer to ai.ts's specialized handler!
  if (candidateIds.length === 0) {
    return null;
  }

  const limit = Math.max(1, Math.min(pending.limit, candidateIds.length));
  const simBase = buildFairSimSnapshot(state);

  // Build candidate option sets:
  // - limit === 1: evaluate each individual option (up to maxOptions), plus [] if optional
  // - limit >= 2: evaluate individual options first to rank them, then compare top-limit vs subset combos
  const optionSets: string[][] = [];
  const seen = new Set<string>();
  const pushOpt = (ids: string[]) => {
    const key = ids.join('|');
    if (!seen.has(key)) {
      seen.add(key);
      optionSets.push(ids);
    }
  };

  if (limit === 1) {
    for (const id of candidateIds.slice(0, maxOptions)) {
      pushOpt([id]);
    }
    // Never prefer empty cancel ([]) over valid non-empty picks (prevents infinite activate -> cancel loops
    // on free abilities like corpsecraft). Only fall back to [] if no non-empty option is legal.
  } else {
    // Rank individual items by single-pick impact when possible, then test top-K & greedy prefixes
    const scoredSingles: Array<{ id: string; val: number }> = [];
    for (const id of candidateIds.slice(0, maxOptions)) {
      try {
        const after = dispatchAction(simBase, {
          type: 'RESOLVE_BOARD_KEEP_CHOICE',
          playerId: 'ai',
          instanceIds: [id],
        }).state;
        const val = after === simBase ? -1e6 : evaluateMasterState(after, model);
        scoredSingles.push({ id, val });
      } catch {
        scoredSingles.push({ id, val: -1e6 });
      }
    }
    scoredSingles.sort((a, b) => b.val - a.val);
    const rankedIds = scoredSingles.map((x) => x.id);
    if (rankedIds.length >= limit) {
      pushOpt(rankedIds.slice(0, limit));
    }
    if (rankedIds.length > limit) {
      // Also try swapping the last picked item for the next runner-up
      pushOpt([...rankedIds.slice(0, limit - 1), rankedIds[limit]]);
    }
    if (!pending.casterMustMaximize) {
      for (let k = Math.min(limit - 1, rankedIds.length); k >= 1; k -= 1) {
        pushOpt(rankedIds.slice(0, k));
      }
    } else if (rankedIds.length < limit) {
      pushOpt(candidateIds.slice(0, limit));
    }
  }

  let bestIds: string[] | null = null;
  let bestVal = -Infinity;

  for (const ids of optionSets) {
    try {
      const action: GameAction = {
        type: 'RESOLVE_BOARD_KEEP_CHOICE',
        playerId: 'ai',
        instanceIds: ids,
      };
      const res = dispatchAction(simBase, action);
      if (res.state === simBase) continue;
      const val = evaluateMasterState(res.state, model);
      if (val > bestVal) {
        bestVal = val;
        bestIds = ids;
      }
    } catch {
      /* ignore illegal subset */
    }
  }

  // If every board/eligible candidate was rejected by the reducer, this outcome uses a
  // specialized zone (e.g. graveyard in CORPSECRAFT) — return null so ai.ts's handler runs!
  if (bestIds === null) return null;
  return {
    type: 'RESOLVE_BOARD_KEEP_CHOICE',
    playerId: 'ai',
    instanceIds: bestIds,
  };
}

export interface FairSimEvalResult {
  delta: number;
  lethal: boolean;
  selfLethal: boolean;
  afterState: GameState;
}

/**
 * Simulates a single candidate AI action on a fair masked state snapshot through the real
 * game reducer and returns the true `evaluateMasterState` swing (auto-resolving up to 2
 * chained AI `pendingBoardKeepChoice` prompts so modal/choice cards are accurately valued).
 */
export function evaluateActionViaFairSim(
  maskedWorld: GameState,
  action: GameAction,
  baseEval: number,
  model: MasterEvalModel = MASTER_EVAL_MODEL,
): FairSimEvalResult | null {
  try {
    let res = dispatchAction(maskedWorld, action);
    if (res.state === maskedWorld) return null;
    let s = res.state;

    // Auto-resolve immediate AI-owned follow-up choices (e.g. Manor V2, White Core V2, MYR, Excalibur)
    for (let depth = 0; depth < 2 && s.phase === 'PLAYING' && s.pendingBoardKeepChoice?.playerId === 'ai'; depth += 1) {
      const choice = resolveChoiceViaFairSim(s, model, 6);
      if (!choice) break;
      const next = dispatchAction(s, choice);
      if (next.state === s) break;
      s = next.state;
    }

    if (s.winner === 'AI_WIN') {
      return { delta: 300, lethal: true, selfLethal: false, afterState: s };
    }
    if (s.winner === 'PLAYER_WIN') {
      return { delta: -300, lethal: false, selfLethal: true, afterState: s };
    }

    const afterEval = evaluateMasterState(s, model);
    return {
      delta: afterEval - baseEval,
      lethal: false,
      selfLethal: false,
      afterState: s,
    };
  } catch {
    return null;
  }
}

/**
 * Picks the highest-impact target for any targeted spell or activated ability by running
 * real reducer simulations across up to `maxTargets` candidate targets on a fair snapshot.
 */
export function pickBestTargetViaFairSim(
  maskedWorld: GameState,
  baseEval: number,
  buildAction: (target: TargetRef) => GameAction,
  validTargets: readonly TargetRef[],
  model: MasterEvalModel = MASTER_EVAL_MODEL,
  maxTargets = 8,
): { target: TargetRef; delta: number; lethal: boolean } | null {
  if (validTargets.length === 0) return null;

  // Prioritize diverse candidate targets: enemy hero, enemy minions, own minions, own hero
  const prioritized: TargetRef[] = [];
  const enemyHero = validTargets.find((t) => t.kind === 'HERO' && t.playerId === 'player');
  const ownHero = validTargets.find((t) => t.kind === 'HERO' && t.playerId === 'ai');
  const enemyMinionIds = new Set(
    maskedWorld.players.player.board.filter(Boolean).map((m) => m!.instanceId),
  );
  const enemyMinions = validTargets.filter(
    (t) => t.kind === 'MINION' && enemyMinionIds.has(t.instanceId),
  );
  const ownMinions = validTargets.filter(
    (t) => t.kind === 'MINION' && !enemyMinionIds.has(t.instanceId),
  );

  if (enemyHero) prioritized.push(enemyHero);
  for (const t of enemyMinions) prioritized.push(t);
  for (const t of ownMinions) prioritized.push(t);
  if (ownHero) prioritized.push(ownHero);
  for (const t of validTargets) {
    if (!prioritized.includes(t)) prioritized.push(t);
  }

  let best: { target: TargetRef; delta: number; lethal: boolean } | null = null;
  const cap = Math.min(maxTargets, prioritized.length);
  for (let i = 0; i < cap; i += 1) {
    const target = prioritized[i];
    const evalRes = evaluateActionViaFairSim(maskedWorld, buildAction(target), baseEval, model);
    if (!evalRes) continue;
    if (evalRes.lethal) {
      return { target, delta: evalRes.delta, lethal: true };
    }
    if (!best || evalRes.delta > best.delta) {
      best = { target, delta: evalRes.delta, lethal: false };
    }
  }
  return best;
}

/**
 * Helper checking whether `seat` has any active delayed/scheduled value counters so
 * simulation evaluation recognizes delayed payoffs (meteors, deliveries, jobs, pacts).
 */
export function countPublicDelayedValue(state: GameState, side: PlayerId): number {
  const p = state.players[side];
  let score = 0;
  score += (p.pendingMeteors?.length ?? 0) * 3.0;
  score += (p.myrJobs?.length ?? 0) * 2.4;
  score += (p.timeJobs?.length ?? 0) * 2.2;
  score += (p.grayV2SlotJobs?.length ?? 0) * 2.8;
  score += (p.grayV2Deliveries?.length ?? 0) * 2.2;
  score += (p.grayV2AfkJobs?.length ?? 0) * 2.5;
  score += (p.grayV2ClockJobs?.length ?? 0) * 1.6;
  score += (p.scheduledGrayCore?.length ?? 0) * 2.5;
  score += (p.scheduledGrayDragonClaws?.length ?? 0) * 2.8;
  score += (p.purpleBloodRain?.length ?? 0) * 2.6;
  score += (p.whiteZones?.length ?? 0) * 2.2;
  score += (p.returningKings?.length ?? 0) * 3.5;
  score += (p.coreWhitePacts?.length ?? 0) * 1.6;
  if (p.manorBloodContract) score += 2.2;
  score += ((p.gbrRedFlameUpgrade?1:0)+(p.gbrRedFlameBonus??0))*2.2;
  if (p.fertilizerUpgradedForMatch) score += 2.4;
  if ((p.gbrRedClosingFlames ?? 0) > 0) score += Math.min(8, (p.gbrRedClosingFlames ?? 0) * 1.2);
  if ((p.w7?.faith ?? 0) > 0) score += Math.min(6, (p.w7?.faith ?? 0) * 0.7);
  if ((p.manorEvangelineStatBonus ?? 0) > 0) score += Math.min(8, (p.manorEvangelineStatBonus ?? 0) * 1.2);
  if ((p.queenYellowCreatureBonus ?? 0) > 0) score += Math.min(8, (p.queenYellowCreatureBonus ?? 0) * 1.5);
  return score;
}
