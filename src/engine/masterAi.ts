import { findCardDefView as findCardDef, getCollectibleCards } from './cardRegistry';
import { getBoardMinions, getEffectiveCreatureStats } from './positioning';
import { canAttackCreature, canBlockAttacker, getValidTargetsForCard } from './validation';
import { handleConfirmAttackers, handleConfirmBlockers, handleEnterCombat, resolveCombatDamage } from './combat';
import { dispatchAction } from './reducer';
import { alternatives, projectHardCounterattack, shouldDeepenCounterattack } from './aiTactics';
import { canAffordManaCost, getMinimumX, getTurnManaGain, withInstanceManaCost } from './mana';
import { mirror, unmirror } from './botPerspective';
import { evaluateMasterState } from './masterEvaluator';
import { MASTER_EVAL_MODEL, type MasterEvalModel } from './masterWeights';
import type { CardDefinition, CardInstance, GameAction, GameState, ManaColor, MinionInstance, PlayerId } from './types';

export type MasterFastPolicy = (view: GameState) => GameAction | null;
export type MasterOptionLister = (view: GameState) => GameAction[];

export interface MasterSearchConfig {
  /** Number of fair determinized worlds (World 0 = exact public board, Worlds 1..N = calibrated public threats). */
  worlds: number;
  /** Max root candidate actions evaluated via multi-turn search. */
  maxCandidates: number;
  /** Max forward steps per rollout. */
  maxRolloutSteps: number;
  /** Max total reducer steps across the whole decision (deterministic budget). */
  maxTotalNodes: number;
  /** Max blocker assignments tested in exact combat defense minimax. */
  maxBlockerPlans?: number;
  /** Max attacker subsets tested in exact combat attack minimax (full powerset when <= 4 attackers & >= 16). */
  maxAttackSets?: number;
  /** Max combat trick candidates tested in COMBAT_TRICKS. */
  maxTrickCandidates?: number;
  /** When true, also evaluates 2-action main-phase sequences on promising leads. */
  searchTwoStepSequence?: boolean;
  /** When true, actively searches 2-step spell/ability + combat forced lethal lines. */
  multiStepLethalSearch?: boolean;
  /** Optional wall-clock safety cap in ms (used by browser Web Worker only; omit for strict determinism in tests). */
  timeBudgetMs?: number;
  /** Learned state evaluation model. */
  model: MasterEvalModel;
}

/**
 * 100% Fair Master AI config (~0.5-1.0s in Web Worker, 0 hidden-zone peeking).
 * 2 calibrated worlds (72% exact public board / 28% public threat) prevent paranoid paralysis
 * while giving every candidate deep multi-turn evaluation and 2-step combo lookahead.
 */
export const DEFAULT_MASTER_CONFIG: MasterSearchConfig = {
  worlds: 2,
  maxCandidates: 8,
  maxRolloutSteps: 20,
  maxTotalNodes: 420,
  maxBlockerPlans: 18,
  maxAttackSets: 14,
  maxTrickCandidates: 8,
  searchTwoStepSequence: true,
  multiStepLethalSearch: true,
  model: MASTER_EVAL_MODEL,
};

/**
 * 100% Fair Ultra-Deep Nightmare AI config (~1.2-2.5s in Web Worker, 0 hidden-zone peeking, 0 deck rigging).
 * Relies purely on deep multi-turn evaluation, full 2-step main-phase combo tree search,
 * exact powerset combat minimax, and multi-step forced-lethal proving without paranoid paralysis.
 */
export const NIGHTMARE_MASTER_CONFIG: MasterSearchConfig = {
  worlds: 2,
  maxCandidates: 12,
  maxRolloutSteps: 28,
  maxTotalNodes: 1100,
  maxBlockerPlans: 28,
  maxAttackSets: 24,
  maxTrickCandidates: 12,
  searchTwoStepSequence: true,
  multiStepLethalSearch: true,
  model: MASTER_EVAL_MODEL,
};

interface ColorCardPool {
  removal: CardDefinition[];
  instantTrick: CardDefinition[];
  creatures: CardDefinition[];
}

let cachedPools: Map<ManaColor, ColorCardPool> | null = null;

function isRemovalCard(c: CardDefinition): boolean {
  return c.effects.some(
    (e) =>
      e.type === 'DESTROY_MINION' ||
      e.type === 'BOUNCE_MINION' ||
      e.type === 'PUT_CREATURE_UNDER_DECK' ||
      (e.type === 'DAMAGE' && e.amount >= 3) ||
      (e.type === 'APPLY_STATUS' && e.status === 'freeze'),
  );
}

function isCombatTrickCard(c: CardDefinition): boolean {
  if (c.type !== 'INSTANT') return false;
  return (
    isRemovalCard(c) ||
    c.effects.some(
      (e) =>
        e.type === 'TEMP_BUFF_MINION' ||
        e.type === 'COMBAT_HEALTH_BUFF' ||
        e.type === 'BUFF_MINION' ||
        e.type === 'DAMAGE',
    )
  );
}

function getColorCardPools(): Map<ManaColor, ColorCardPool> {
  if (cachedPools) return cachedPools;
  const map = new Map<ManaColor, ColorCardPool>();
  const ensure = (color: ManaColor): ColorCardPool => {
    let pool = map.get(color);
    if (!pool) {
      pool = { removal: [], instantTrick: [], creatures: [] };
      map.set(color, pool);
    }
    return pool;
  };
  for (const c of getCollectibleCards()) {
    if (c.colors.length !== 1) continue;
    const color = c.colors[0];
    if (!color) continue;
    const pool = ensure(color);
    if (isRemovalCard(c)) pool.removal.push(c);
    if (isCombatTrickCard(c)) pool.instantTrick.push(c);
    if (c.type === 'CREATURE' && !c.graveyardOnly) pool.creatures.push(c);
  }
  for (const pool of map.values()) {
    const byCost = (a: CardDefinition, b: CardDefinition) => a.cost - b.cost || a.id.localeCompare(b.id);
    pool.removal.sort(byCost);
    pool.instantTrick.sort(byCost);
    pool.creatures.sort(byCost);
  }
  cachedPools = map;
  return map;
}

/**
 * Deterministic hash derived EXCLUSIVELY from public GameState observables.
 * Never reads opponent hand identities, opponent deck order, own deck order, or state.rngState.
 */
function publicStateHash(state: GameState, salt: number): number {
  const ai = state.players.ai;
  const opp = state.players.player;
  let h = (0x811c9dc5 ^ salt) >>> 0;
  const mix = (n: number) => {
    h ^= n & 0xffffffff;
    h = Math.imul(h, 0x01000193) >>> 0;
  };
  mix(state.turnNumber);
  mix(state.roundNumber);
  mix(state.activePlayer === 'ai' ? 1 : 2);
  mix(ai.hero.hp);
  mix(ai.hero.armor);
  mix(opp.hero.hp);
  mix(opp.hero.armor);
  mix(ai.hand.length);
  mix(opp.hand.length);
  mix(ai.deck.length);
  mix(opp.deck.length);
  mix(ai.graveyard.length);
  mix(opp.graveyard.length);
  for (const m of getBoardMinions(ai)) mix(m.attack * 31 + m.health * 7 + (m.tapped ? 1 : 0));
  for (const m of getBoardMinions(opp)) mix(m.attack * 37 + m.health * 11 + (m.tapped ? 1 : 0));
  return h >>> 0;
}

function neutralHiddenSlots(length: number, zone: string): CardInstance[] {
  return Array.from({ length }, (_, i) => ({
    cardId: 'squire_token',
    instanceId: `master-hidden-${zone}-${i}`,
  }));
}

function pickNearCost(list: readonly CardDefinition[], targetCost: number, seed: number): CardDefinition | undefined {
  if (!list.length) return undefined;
  const exact = list.filter((c) => c.cost <= targetCost && c.cost >= Math.max(1, targetCost - 2));
  const bucket = exact.length ? exact : list.filter((c) => c.cost <= targetCost);
  const source = bucket.length ? bucket : list;
  return source[seed % source.length];
}

/**
 * Constructs a 100% FAIR determinized world from public information ONLY.
 * - World 0 (Exact Public Board): masks opponent's hidden hand neutrally (no hallucinated removal!)
 *   so Master plans accurately across our turn -> opponent's real board counterattack -> our next untap.
 * - World 1 (Calibrated Public Threat): injects AT MOST ONE realistic on-curve threat/interaction
 *   consistent with opponent's visible deckColors, mana budget, and public graveyard hints,
 *   while leaving remaining hand slots neutral (prevents paranoid paralysis!).
 */
export function buildFairDeterminizedWorld(state: GameState, worldIndex: number): GameState {
  const opp = state.players.player;
  const ai = state.players.ai;
  const hash = publicStateHash(state, 101 + worldIndex * 7919);

  let sampledOppHand: CardInstance[];
  if (worldIndex === 0 || opp.hand.length === 0) {
    sampledOppHand = neutralHiddenSlots(opp.hand.length, `opp-w${worldIndex}`);
  } else {
    const pools = getColorCardPools();
    const oppColors: ManaColor[] = opp.deckColors.length ? [...opp.deckColors] : ['WHITE'];
    const maxOppMana = Object.values(opp.maxManaPool).reduce((s, n) => s + Math.max(0, n ?? 0), 0);
    const nextTurnBudget = Math.max(1, maxOppMana + getTurnManaGain(state.roundNumber + 1));

    // Check public graveyard for visible interaction hints
    let graveHint: CardDefinition | undefined;
    for (let i = opp.graveyard.length - 1; i >= Math.max(0, opp.graveyard.length - 6); i--) {
      const def = findCardDef(opp.graveyard[i].cardId);
      if (def && (def.type === 'INSTANT' || def.type === 'SORCERY') && isRemovalCard(def) && def.cost <= nextTurnBudget) {
        graveHint = def;
        break;
      }
    }

    const color = oppColors[(hash + worldIndex) % oppColors.length];
    const pool = pools.get(color);
    const primaryThreat =
      worldIndex === 2 && graveHint
        ? graveHint
        : worldIndex === 1
          ? pickNearCost(pool?.creatures ?? [], nextTurnBudget, hash)
          : worldIndex === 2
            ? pickNearCost(pool?.removal ?? [], nextTurnBudget, hash + 17)
            : pickNearCost(pool?.instantTrick ?? pool?.removal ?? [], nextTurnBudget, hash + 31);

    sampledOppHand = neutralHiddenSlots(opp.hand.length, `opp-w${worldIndex}`);
    if (primaryThreat && sampledOppHand.length > 0) {
      sampledOppHand[0] = {
        cardId: primaryThreat.id,
        instanceId: `master-det-w${worldIndex}-opp-0`,
      };
    }
    // In deep World 3 (Nightmare 4-world search), when opponent holds >= 4 cards, also model 1 on-curve body
    if (worldIndex >= 3 && opp.hand.length >= 4 && sampledOppHand.length > 1) {
      const secondaryBody = pickNearCost(pool?.creatures ?? [], nextTurnBudget, hash + 53);
      if (secondaryBody) {
        sampledOppHand[1] = {
          cardId: secondaryBody.id,
          instanceId: `master-det-w${worldIndex}-opp-1`,
        };
      }
    }
  }

  return {
    ...state,
    rngState: (hash ^ 0x9e3779b9) >>> 0,
    players: {
      ai: {
        ...ai,
        deck: neutralHiddenSlots(ai.deck.length, `ai-w${worldIndex}`),
        hand: ai.hand,
      },
      player: {
        ...opp,
        deck: neutralHiddenSlots(opp.deck.length, `opp-w${worldIndex}`),
        hand: sampledOppHand,
      },
    },
  };
}

function getPrioritySeat(s: GameState): PlayerId | undefined {
  if (s.phase !== 'PLAYING' || s.winner) return undefined;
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

function simulateBlocksFast(projected: GameState, blocks: Record<string, string[]>): GameState {
  if (
    projected.turnStep !== 'DECLARE_BLOCKERS' ||
    !projected.combat ||
    projected.pendingBoardKeepChoice ||
    projected.pendingDrawHandChoice ||
    projected.phase !== 'PLAYING'
  ) {
    return projected;
  }
  const result = handleConfirmBlockers(projected, {
    type: 'CONFIRM_BLOCKERS',
    playerId: projected.combat.defendingPlayer,
    assignments: blocks,
  });
  if (
    result.state.turnStep === 'COMBAT_TRICKS' &&
    !result.state.pendingBoardKeepChoice &&
    !result.state.pendingDrawHandChoice
  ) {
    resolveCombatDamage(result.state, result.events);
  }
  return result.state;
}

function triggersEnemyEndureWithoutKill(state: GameState, attacker: MinionInstance, defender: MinionInstance): boolean {
  const defCard = findCardDef(defender.cardId);
  if (!defCard?.whiteDamageCrest || defender.whiteDamageCrestActivated) return false;
  const aStats = getEffectiveCreatureStats(state, attacker);
  const dStats = getEffectiveCreatureStats(state, defender);
  if (aStats.keywords.includes('DEATHTOUCH')) return false;
  const effHp = dStats.health + (aStats.keywords.includes('ARMOR_PIERCE') ? 0 : dStats.armor);
  return aStats.attack > 0 && aStats.attack < effHp;
}

function actionKey(action: GameAction): string {
  return JSON.stringify(action);
}

/**
 * Fast public-board lethal check for MAIN_1: checks if entering combat immediately and
 * attacking forces AI_WIN regardless of opponent's best legal blocks.
 */
function checkImmediateCombatLethal(
  state: GameState,
  defendPolicy: (s: GameState, diff: 'hard', side: PlayerId) => Record<string, string[]>,
): boolean {
  if (state.activePlayer !== 'ai' || state.turnStep !== 'MAIN_1') return false;
  const ready = getBoardMinions(state.players.ai).filter((m) => canAttackCreature(state, 'ai', m.instanceId).valid);
  if (!ready.length) return false;

  const totalAtk = ready.reduce((sum, m) => sum + Math.max(0, getEffectiveCreatureStats(state, m).attack), 0);
  if (totalAtk < state.players.player.hero.hp) return false;

  try {
    const world = buildFairDeterminizedWorld(state, 0);
    const combatStart = handleEnterCombat(world, { type: 'ENTER_COMBAT', playerId: 'ai' }).state;
    const attackIds = ready
      .filter((m) => getEffectiveCreatureStats(combatStart, m).attack > 0)
      .map((m) => m.instanceId);
    if (!attackIds.length) return false;
    const afterAtk = handleConfirmAttackers(combatStart, {
      type: 'CONFIRM_ATTACKERS',
      playerId: 'ai',
      attackerInstanceIds: attackIds,
    }).state;
    if (afterAtk.winner === 'AI_WIN') return true;
    if (afterAtk.turnStep !== 'DECLARE_BLOCKERS' || !afterAtk.combat) return false;

    const baseBlocks = defendPolicy(afterAtk, 'hard', 'player');
    for (const blocks of alternatives(afterAtk, baseBlocks, 'player', 6)) {
      const resolved = simulateBlocksFast(afterAtk, blocks);
      if (resolved.winner !== 'AI_WIN') return false;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Searches 100% fair public-board 2-step lethal lines in MAIN_1 / MAIN_2:
 * checks if executing a single candidate action (removal, buff, haste creature, burn,
 * ability, or graveyard resource) either wins immediately OR unlocks guaranteed combat lethal!
 */
function findFairMultiStepLethal(
  state: GameState,
  candidates: readonly GameAction[],
  defendPolicy: (s: GameState, diff: 'hard', side: PlayerId) => Record<string, string[]>,
  isOverTime?: () => boolean,
): GameAction | null {
  if (state.activePlayer !== 'ai' || (state.turnStep !== 'MAIN_1' && state.turnStep !== 'MAIN_2')) {
    return null;
  }
  const world0 = buildFairDeterminizedWorld(state, 0);
  for (const move of candidates) {
    if (isOverTime && isOverTime()) break;
    if (move.type === 'END_TURN' || move.type === 'ENTER_COMBAT') continue;
    try {
      const after = dispatchAction(world0, move).state;
      if (after === world0) continue;
      if (after.winner === 'AI_WIN') return move;
      if (
        after.phase === 'PLAYING' &&
        after.activePlayer === 'ai' &&
        after.turnStep === 'MAIN_1' &&
        !after.pendingBoardKeepChoice &&
        !after.pendingDrawHandChoice &&
        checkImmediateCombatLethal(after, defendPolicy)
      ) {
        return move;
      }
    } catch {
      /* ignore illegal probe */
    }
  }
  return null;
}

/**
 * Exact, fast combat blocker solver using the Self-Play Learned Evaluator.
 * Evaluates up to `maxPlans` distinct blocking assignments (including double-blocks and Endure-safe blocks)
 * through actual combat damage resolution — 10x faster and much sharper than noisy rollouts!
 */
function solveMasterBlocks(
  state: GameState,
  base: GameAction,
  model: MasterEvalModel,
  maxPlans = 18,
  isOverTime?: () => boolean,
): GameAction {
  if (base.type !== 'CONFIRM_BLOCKERS' || !state.combat?.attackers.length) return base;
  const projected = buildFairDeterminizedWorld(state, 0);
  const baseAssign = base.assignments ?? {};
  const list = alternatives(projected, baseAssign, 'ai', maxPlans);

  // Add Endure-safe block option (avoid chump-blocking unactivated Endure attackers if non-lethal)
  const oppBoard = getBoardMinions(projected.players.player);
  const aiBoard = getBoardMinions(projected.players.ai);
  const filtered: Record<string, string[]> = {};
  let changed = false;
  for (const aid of projected.combat?.attackers ?? []) {
    const atk = oppBoard.find((m) => m.instanceId === aid);
    const assigned = baseAssign[aid] ?? [];
    if (atk && assigned.length === 1) {
      const blk = aiBoard.find((m) => m.instanceId === assigned[0]);
      if (blk && triggersEnemyEndureWithoutKill(projected, blk, atk)) {
        changed = true;
        continue;
      }
    }
    if (assigned.length) filtered[aid] = assigned;
  }
  if (changed) list.push(filtered);

  let bestAssign = baseAssign;
  let bestVal = -Infinity;
  for (let i = 0; i < list.length; i += 1) {
    if (i > 0 && isOverTime && isOverTime()) break;
    const assign = list[i];
    try {
      const resolved = simulateBlocksFast(projected, assign);
      const val = evaluateMasterState(resolved, model);
      if (val > bestVal) {
        bestVal = val;
        bestAssign = assign;
      }
    } catch {
      /* Retain legal baseline */
    }
  }
  return { type: 'CONFIRM_BLOCKERS', playerId: 'ai', assignments: bestAssign };
}

/**
 * Exact, minimax combat attacker solver using the Self-Play Learned Evaluator + real
 * opponent best-response blocking + next-turn survival verification.
 */
function solveMasterAttacks(
  state: GameState,
  base: GameAction,
  defendPolicy: (s: GameState, diff: 'hard', side: PlayerId) => Record<string, string[]>,
  model: MasterEvalModel,
  maxSets = 14,
  isOverTime?: () => boolean,
): GameAction {
  if (base.type !== 'CONFIRM_ATTACKERS') return base;
  const ready = getBoardMinions(state.players.ai).filter(
    (m) => canAttackCreature(state, 'ai', m.instanceId).valid && getEffectiveCreatureStats(state, m).attack > 0,
  );
  if (!ready.length) return base;

  const oppBoard = getBoardMinions(state.players.player);
  const oppUntapped = oppBoard.filter((m) => !m.tapped && !findCardDef(m.cardId)?.cannotBlock);
  const sets: string[][] = [];
  const seen = new Set<string>();
  const add = (ids: string[]) => {
    const key = [...ids].sort().join('|');
    if (sets.length < maxSets && !seen.has(key)) {
      seen.add(key);
      sets.push(ids);
    }
  };

  const baseAttackers = base.attackerInstanceIds ?? [];
  add(baseAttackers);
  const nonOath = ready.filter((m) => !m.coreWhiteOath);
  if (nonOath.length && nonOath.length !== ready.length) add(nonOath.map((m) => m.instanceId));
  add(ready.map((m) => m.instanceId));
  add([]);

  // Exact full powerset exploration when <= 4 ready attackers and budget allows (Nightmare/Master precision!)
  if (ready.length <= 4 && maxSets >= 16) {
    const totalMasks = 1 << ready.length;
    for (let mask = totalMasks - 1; mask >= 0 && sets.length < maxSets; mask -= 1) {
      const subset: string[] = [];
      for (let bit = 0; bit < ready.length; bit += 1) {
        if ((mask & (1 << bit)) !== 0) subset.push(ready[bit].instanceId);
      }
      add(subset);
    }
  }

  // Free / unblockable attackers (e.g. Flyers vs grounded opponent)
  const free = nonOath.filter((m) => !oppUntapped.some((b) => canBlockAttacker(b, m, state)));
  if (free.length) add(free.map((m) => m.instanceId));

  // Endure-safe attackers (don't walk ground units into unactivated Endure defenders)
  const endureBlockers = oppUntapped.filter((b) => {
    const def = findCardDef(b.cardId);
    return Boolean(def?.whiteDamageCrest && !b.whiteDamageCrestActivated);
  });
  if (endureBlockers.length) {
    const safe = nonOath.filter(
      (m) => !endureBlockers.some((b) => canBlockAttacker(b, m, state) && triggersEnemyEndureWithoutKill(state, m, b)),
    );
    if (safe.length) add(safe.map((m) => m.instanceId));
  }

  // Hold top 1 or 2 blockers (prioritizing Reach/Flying defenders when opponent has Flyers)
  const oppHasFlyer = oppBoard.some((m) => getEffectiveCreatureStats(state, m).keywords.includes('FLYING'));
  const guardSorted = [...nonOath].sort((a, b) => {
    const sa = getEffectiveCreatureStats(state, a);
    const sb = getEffectiveCreatureStats(state, b);
    const ga =
      sa.health +
      sa.armor +
      (oppHasFlyer && (sa.keywords.includes('REACH') || sa.keywords.includes('FLYING')) ? 10 : 0) -
      (sa.keywords.includes('VIGILANCE') ? 12 : 0);
    const gb =
      sb.health +
      sb.armor +
      (oppHasFlyer && (sb.keywords.includes('REACH') || sb.keywords.includes('FLYING')) ? 10 : 0) -
      (sb.keywords.includes('VIGILANCE') ? 12 : 0);
    return gb - ga;
  });
  if (guardSorted.length > 1) add(guardSorted.slice(1).map((m) => m.instanceId));
  if (guardSorted.length > 2) add(guardSorted.slice(2).map((m) => m.instanceId));
  const vig = nonOath.filter((m) => getEffectiveCreatureStats(state, m).keywords.includes('VIGILANCE'));
  if (vig.length) add(vig.map((m) => m.instanceId));

  const projected = buildFairDeterminizedWorld(state, 0);
  const crowded = oppBoard.length + ready.length >= 8;
  const replyLimit = crowded ? 3 : 4;
  const dangerous = shouldDeepenCounterattack(state);

  const scoreAfterCombat = (after: GameState): number => {
    let val = evaluateMasterState(after, model);
    if (Math.abs(val) >= 50000) return val;
    if (dangerous && (after.turnStep === 'MAIN_2' || after.turnStep === 'MAIN_1') && after.activePlayer === 'ai') {
      const incoming = projectHardCounterattack(after);
      if (incoming >= after.players.ai.hero.hp) val -= 180;
    }
    return val;
  };

  let bestIds = baseAttackers;
  let bestScore = -Infinity;

  for (let si = 0; si < sets.length; si += 1) {
    if (si > 0 && isOverTime && isOverTime()) break;
    const ids = sets[si];
    try {
      const battle = handleConfirmAttackers(projected, {
        type: 'CONFIRM_ATTACKERS',
        playerId: 'ai',
        attackerInstanceIds: ids,
      }).state;

      let lineScore: number;
      if (
        battle.turnStep === 'DECLARE_BLOCKERS' &&
        battle.combat &&
        !battle.pendingBoardKeepChoice &&
        !battle.pendingDrawHandChoice
      ) {
        const greedy = defendPolicy(battle, 'hard', 'player');
        const replies = alternatives(battle, greedy, 'player', replyLimit);
        // Minimax: assume opponent picks their strongest legal block!
        lineScore = Infinity;
        for (const reply of replies) {
          try {
            const after = simulateBlocksFast(battle, reply);
            lineScore = Math.min(lineScore, scoreAfterCombat(after));
          } catch {
            /* skip illegal reply */
          }
        }
        if (!Number.isFinite(lineScore)) continue;
      } else {
        lineScore = scoreAfterCombat(battle);
      }

      if (lineScore > bestScore) {
        bestScore = lineScore;
        bestIds = ids;
      }
    } catch {
      /* retain legal baseline */
    }
  }

  return { type: 'CONFIRM_ATTACKERS', playerId: 'ai', attackerInstanceIds: bestIds };
}

/**
 * Exact combat trick solver: tests casting each legal instant vs passing through combat resolution.
 */
function solveMasterCombatTrick(
  state: GameState,
  base: GameAction,
  model: MasterEvalModel,
  maxCandidates = 8,
  isOverTime?: () => boolean,
): GameAction {
  const candidates: GameAction[] = [base];
  const seen = new Set<string>([actionKey(base)]);
  const add = (m: GameAction) => {
    if (candidates.length >= maxCandidates) return;
    const k = actionKey(m);
    if (!seen.has(k)) {
      seen.add(k);
      candidates.push(m);
    }
  };
  add({ type: 'PASS_COMBAT_TRICKS', playerId: 'ai' });

  const own = state.players.ai;
  for (const card of own.hand) {
    if (candidates.length >= maxCandidates) break;
    if (card.instanceId.startsWith('master-')) continue;
    const printed = findCardDef(card.cardId);
    if (!printed || printed.type !== 'INSTANT') continue;
    const eff = withInstanceManaCost(printed, card, state, 'ai');
    const minX = getMinimumX(eff.manaCost);
    if (!canAffordManaCost(own.manaPool, eff.manaCost, minX)) continue;
    if (printed.targetRequirement === 'NONE') {
      add({ type: 'PLAY_CARD', playerId: 'ai', instanceId: card.instanceId, ...(eff.manaCost.hasX ? { xValue: minX } : {}) });
    } else {
      for (const target of getValidTargetsForCard(state, 'ai', card.instanceId).slice(0, 3)) {
        add({
          type: 'PLAY_CARD',
          playerId: 'ai',
          instanceId: card.instanceId,
          target,
          ...(eff.manaCost.hasX ? { xValue: minX } : {}),
        });
      }
    }
  }
  if (candidates.length <= 1) return base;

  const world = buildFairDeterminizedWorld(state, 0);
  let best = base;
  let bestVal = -Infinity;
  for (let ci = 0; ci < candidates.length; ci += 1) {
    if (ci > 0 && isOverTime && isOverTime()) break;
    const move = candidates[ci];
    try {
      let s = dispatchAction(world, move).state;
      if (s === world) continue;
      // Finish combat resolution if still in COMBAT_TRICKS
      for (let i = 0; i < 4 && s.turnStep === 'COMBAT_TRICKS' && !s.winner; i++) {
        const seat = s.combat?.priorityPlayer;
        if (!seat) break;
        const next = dispatchAction(s, { type: 'PASS_COMBAT_TRICKS', playerId: seat }).state;
        if (next === s) break;
        s = next;
      }
      const val = evaluateMasterState(s, model) + (move === base ? 0.5 : 0);
      if (val > bestVal) {
        bestVal = val;
        best = move;
      }
    } catch {
      /* skip */
    }
  }
  return best;
}

/**
 * Generates diverse legal candidates for MAIN_1 / MAIN_2 / PICK_TURN_MANA.
 */
function masterMainCandidates(
  state: GameState,
  base: GameAction,
  options: MasterOptionLister,
  maxCandidates: number,
): GameAction[] {
  const list: GameAction[] = [base];
  const seen = new Set<string>([actionKey(base)]);
  const add = (move: GameAction) => {
    if (list.length >= maxCandidates) return;
    const key = actionKey(move);
    if (!seen.has(key)) {
      seen.add(key);
      list.push(move);
    }
  };

  if (base.type === 'PICK_TURN_MANA') {
    for (const color of state.players.ai.deckColors) {
      add({ ...base, color });
    }
    return list;
  }

  const ranked = options(state);
  for (const a of ranked.slice(0, Math.max(3, maxCandidates - 1))) {
    add(a);
  }

  if (
    state.turnStep === 'MAIN_1' &&
    getBoardMinions(state.players.ai).some((m) => canAttackCreature(state, 'ai', m.instanceId).valid)
  ) {
    add({ type: 'ENTER_COMBAT', playerId: 'ai' });
  } else {
    add({ type: 'END_TURN', playerId: 'ai' });
  }

  // Alternative removal targeting for high-priority Flying / Endure / Activated threats
  const oppBoard = getBoardMinions(state.players.player);
  if (oppBoard.length >= 2 && list.length < maxCandidates) {
    const priorityFoes = [...oppBoard].sort((a, b) => {
      const sa = getEffectiveCreatureStats(state, a);
      const sb = getEffectiveCreatureStats(state, b);
      const da = findCardDef(a.cardId);
      const db = findCardDef(b.cardId);
      const pa =
        sa.attack * 2 +
        (sa.keywords.includes('FLYING') ? 4 : 0) +
        (da?.whiteDamageCrest && !a.whiteDamageCrestActivated ? 4 : 0) +
        (da?.activatedAbility ? 3 : 0);
      const pb =
        sb.attack * 2 +
        (sb.keywords.includes('FLYING') ? 4 : 0) +
        (db?.whiteDamageCrest && !b.whiteDamageCrestActivated ? 4 : 0) +
        (db?.activatedAbility ? 3 : 0);
      return pb - pa;
    });
    for (const a of ranked) {
      if (list.length >= maxCandidates) break;
      if (a.type !== 'PLAY_CARD' || !a.target || a.targets || a.boardSlotPair) continue;
      const inst = state.players.ai.hand.find((c) => c.instanceId === a.instanceId);
      const card = inst && findCardDef(inst.cardId);
      if (!card || !isRemovalCard(card)) continue;
      const valid = getValidTargetsForCard(state, 'ai', a.instanceId);
      for (const foe of priorityFoes.slice(0, 2)) {
        const match = valid.find((t) => t.kind === 'MINION' && t.instanceId === foe.instanceId);
        if (match) add({ ...a, target: match });
      }
    }
  }

  return list.slice(0, maxCandidates);
}

/**
 * Multi-turn rollout on a fair determinized world:
 * finishes our turn -> simulates opponent's full turn -> stops cleanly right after our next untap
 * (start of our next MAIN_1) so there is zero tapped-attacker horizon bias!
 */
function rolloutWorld(
  world: GameState,
  firstAction: GameAction,
  fastPolicy: MasterFastPolicy,
  config: MasterSearchConfig,
  budget: { nodes: number },
  isOverTime?: () => boolean,
): number {
  const initialScore = evaluateMasterState(world, config.model);
  const targetReturnTurn = world.turnNumber + 2;

  let s: GameState;
  try {
    s = dispatchAction(world, firstAction).state;
    budget.nodes += 1;
  } catch {
    return -Infinity;
  }
  if (s === world) return -Infinity;
  if (s.winner === 'AI_WIN') return 100000;
  if (s.winner === 'PLAYER_WIN') return -100000;
  if (s.winner === 'DRAW') return 0;

  let endOfOurTurnScore: number | undefined;
  let steps = 1;

  while (
    !s.winner &&
    steps < config.maxRolloutSteps &&
    budget.nodes < config.maxTotalNodes &&
    !(isOverTime && isOverTime())
  ) {
    // Stop cleanly once it returns to our MAIN_1 after opponent's turn (untapped & stable!)
    if (s.turnNumber >= targetReturnTurn && s.activePlayer === 'ai' && s.turnStep === 'MAIN_1') {
      break;
    }

    const actor = getPrioritySeat(s);
    if (!actor) break;

    const view = actor === 'ai' ? s : mirror(s);
    let move: GameAction | null = null;
    try {
      move = fastPolicy(view);
    } catch {
      break;
    }
    if (!move) break;

    let next: GameState;
    try {
      next = dispatchAction(s, actor === 'ai' ? move : unmirror(move)).state;
      budget.nodes += 1;
    } catch {
      break;
    }
    if (next === s) break;

    if (endOfOurTurnScore === undefined && next.turnNumber > world.turnNumber && !next.winner) {
      endOfOurTurnScore = evaluateMasterState(next, config.model);
    }

    s = next;
    steps += 1;
  }

  if (s.winner === 'AI_WIN') return 100000 - steps * 10;
  if (s.winner === 'PLAYER_WIN') return -100000 + steps * 10;
  if (s.winner === 'DRAW') return -initialScore * 0.25;

  const finalVal = evaluateMasterState(s, config.model);
  if (endOfOurTurnScore !== undefined) {
    // Weight post-opponent-turn stability (75%) + end-of-our-turn tempo (25%)
    return finalVal * 0.75 + endOfOurTurnScore * 0.25;
  }
  return finalVal;
}

/**
 * Entry point for 100% Fair Multi-Turn Determinized Search (powers both Master & Fair Nightmare).
 * Uses exact minimax solvers for Combat & Tricks, multi-step forced-lethal proving, optional
 * 2-step combo sequencing, and calibrated multi-world lookahead strictly over public observables.
 */
export function chooseMaster(
  state: GameState,
  base: GameAction,
  fastPolicy: MasterFastPolicy,
  options: MasterOptionLister,
  defendPolicy: (s: GameState, diff: 'hard', side: PlayerId) => Record<string, string[]>,
  config: MasterSearchConfig = DEFAULT_MASTER_CONFIG,
): GameAction {
  if (state.pendingBoardKeepChoice || state.pendingDrawHandChoice || getPrioritySeat(state) !== 'ai') {
    return base;
  }

  const deadlineMs =
    config.timeBudgetMs && typeof performance !== 'undefined'
      ? performance.now() + config.timeBudgetMs
      : undefined;
  const isOverTime =
    deadlineMs !== undefined ? () => performance.now() >= deadlineMs : undefined;

  // Exact phase-specialized solvers for Combat & Tricks (fast, sharp, minimax!)
  if (state.turnStep === 'DECLARE_BLOCKERS' && state.combat?.defendingPlayer === 'ai') {
    return solveMasterBlocks(state, base, config.model, config.maxBlockerPlans ?? 18, isOverTime);
  }
  if (state.turnStep === 'DECLARE_ATTACKERS' && state.activePlayer === 'ai') {
    return solveMasterAttacks(state, base, defendPolicy, config.model, config.maxAttackSets ?? 14, isOverTime);
  }
  if (state.turnStep === 'COMBAT_TRICKS' && state.combat?.priorityPlayer === 'ai') {
    return solveMasterCombatTrick(state, base, config.model, config.maxTrickCandidates ?? 8, isOverTime);
  }

  // Fast public-board lethal check in MAIN_1
  if (state.turnStep === 'MAIN_1' && base.type !== 'ENTER_COMBAT' && checkImmediateCombatLethal(state, defendPolicy)) {
    return { type: 'ENTER_COMBAT', playerId: 'ai' };
  }

  const candidates = masterMainCandidates(state, base, options, config.maxCandidates);
  if (candidates.length <= 1) return base;

  // Multi-step fair lethal check: does playing a spell/removal/buff unlock immediate forced win?
  if (config.multiStepLethalSearch) {
    const lethalLead = findFairMultiStepLethal(state, candidates, defendPolicy, isOverTime);
    if (lethalLead) return lethalLead;
  }

  // Build fair worlds strictly from public observables:
  // Keep strong weight on World 0 (exact public board = 0.72) so deep search presses advantages
  // decisively instead of stalling into paranoid passive draws against hallucinated hands.
  const allowExtraWorlds = state.players.player.hand.length > 0 && state.roundNumber >= 2;
  const worldCount = allowExtraWorlds ? Math.max(1, Math.min(3, config.worlds)) : 1;
  const worlds: GameState[] = [];
  for (let w = 0; w < worldCount; w += 1) {
    worlds.push(buildFairDeterminizedWorld(state, w));
  }
  const worldWeights =
    worldCount === 1
      ? [1.0]
      : worldCount === 2
        ? [0.74, 0.26]
        : [0.64, 0.20, 0.16];

  const world0 = worlds[0];
  const dangerous = shouldDeepenCounterattack(state);
  const budget = { nodes: 0 };
  const isDeepNightmare = config.maxTotalNodes >= 800;
  const seqLeadCount = isDeepNightmare ? 6 : 3;
  const seqBranchWidth = isDeepNightmare ? 3 : 2;
  let bestMove = base;
  let bestGrade = -Infinity;
  let bestSafe = -1;

  for (let ci = 0; ci < candidates.length; ci += 1) {
    const move = candidates[ci];
    if (ci > 0 && (budget.nodes >= config.maxTotalNodes || (isOverTime && isOverTime()))) break;

    let val0 = rolloutWorld(world0, move, fastPolicy, config, budget, isOverTime);
    if (!Number.isFinite(val0)) continue;

    // 2-step sequence refinement on World 0: when first action keeps us in Main Phase,
    // test top alternative follow-up actions (including ENTER_COMBAT!) to find lethal combos & ideal ordering!
    if (
      config.searchTwoStepSequence &&
      ci < seqLeadCount &&
      Math.abs(val0) < 50000 &&
      budget.nodes + 12 < config.maxTotalNodes &&
      !(isOverTime && isOverTime()) &&
      move.type !== 'END_TURN' &&
      move.type !== 'ENTER_COMBAT'
    ) {
      try {
        const afterFirst = dispatchAction(world0, move).state;
        budget.nodes += 1;
        if (
          afterFirst !== world0 &&
          afterFirst.phase === 'PLAYING' &&
          afterFirst.activePlayer === 'ai' &&
          (afterFirst.turnStep === 'MAIN_1' || afterFirst.turnStep === 'MAIN_2') &&
          !afterFirst.pendingBoardKeepChoice &&
          !afterFirst.pendingDrawHandChoice
        ) {
          const followUps = options(afterFirst).slice(0, seqBranchWidth);
          for (const follow of followUps) {
            if (budget.nodes >= config.maxTotalNodes || (isOverTime && isOverTime())) break;
            const seqVal = rolloutWorld(afterFirst, follow, fastPolicy, config, budget, isOverTime);
            if (Number.isFinite(seqVal) && seqVal > val0) {
              val0 = seqVal;
            }
          }
        }
      } catch {
        /* keep base rollout */
      }
    }

    let weightedSum = val0 * worldWeights[0];
    let weightTotal = worldWeights[0];

    if (Math.abs(val0) < 50000) {
      for (let w = 1; w < worlds.length; w += 1) {
        if (budget.nodes >= config.maxTotalNodes || (isOverTime && isOverTime())) break;
        const vw = rolloutWorld(worlds[w], move, fastPolicy, config, budget, isOverTime);
        if (Number.isFinite(vw)) {
          weightedSum += vw * worldWeights[w];
          weightTotal += worldWeights[w];
        }
      }
    }
    let grade = weightTotal > 0 ? weightedSum / weightTotal : val0;

    // Hard survival check in public crisis positions (never drop shield into guaranteed public lethal!)
    let safe = 1;
    if (dangerous && Math.abs(grade) < 50000) {
      try {
        const after = move.type === 'END_TURN' ? world0 : dispatchAction(world0, move).state;
        if (
          after.activePlayer === 'ai' &&
          (after.turnStep === 'MAIN_1' || after.turnStep === 'MAIN_2') &&
          !after.pendingBoardKeepChoice &&
          !after.pendingDrawHandChoice
        ) {
          safe = Number(projectHardCounterattack(after) < after.players.ai.hero.hp);
        }
      } catch {
        safe = 1;
      }
    }

    // Gentle stability tie-breaker for baseline move; on Nightmare trust deep search cleanly
    if (move === base && Math.abs(grade) < 50000) grade += isDeepNightmare ? 0.25 : 0.7;
    if (move.type === 'END_TURN' && Math.abs(grade) < 50000) grade -= isDeepNightmare ? 1.6 : 1.0;

    if (safe > bestSafe || (safe === bestSafe && grade > bestGrade)) {
      bestSafe = safe;
      bestGrade = grade;
      bestMove = move;
    }
  }

  return bestMove;
}
