import { findCardDefView as findCardDef } from './cardRegistry';
import { forecastScore } from './aiTactics';
import { getBoardMinions, getEffectiveCreatureStats } from './positioning';
import { isFrozen, type GameState, type PlayerId } from './types';
import { MASTER_EVAL_MODEL, MASTER_FEATURE_NAMES, type MasterEvalModel } from './masterWeights';

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

interface SideSummary {
  count: number;
  attack: number;
  healthArmor: number;
  flyingAttack: number;
  flyingCount: number;
  reachCount: number;
  canBlockAirCount: number;
  keywordScore: number;
  abilityScore: number;
  oathScore: number;
  badStatus: number;
  lifelinkPower: number;
}

function summarizeSide(state: GameState, side: PlayerId): SideSummary {
  const player = state.players[side];
  const minions = getBoardMinions(player);
  let attack = 0;
  let healthArmor = 0;
  let flyingAttack = 0;
  let flyingCount = 0;
  let reachCount = 0;
  let canBlockAirCount = 0;
  let keywordScore = 0;
  let abilityScore = 0;
  let oathScore = 0;
  let badStatus = player.hero.statuses.poison * 0.9 + player.hero.statuses.burn * 1.1 + player.hero.statuses.bleeding * 0.6;
  let lifelinkPower = 0;

  for (const m of minions) {
    const stats = getEffectiveCreatureStats(state, m);
    const def = findCardDef(m.cardId);
    const atk = Math.max(0, stats.attack);
    const hp = Math.max(0, stats.health);
    const arm = Math.max(0, stats.armor);
    const frozen = isFrozen(m.statuses);
    const wall = stats.keywords.includes('WALL');
    const flying = stats.keywords.includes('FLYING');
    const reach = stats.keywords.includes('REACH');
    const cannotBlock = Boolean(def?.cannotBlock);

    attack += atk;
    healthArmor += hp + arm * 0.85;

    if (flying) {
      flyingCount += 1;
      if (!wall) flyingAttack += atk;
    }
    if (reach) reachCount += 1;
    if (!m.tapped && !frozen && !cannotBlock && (flying || reach)) {
      canBlockAirCount += 1;
    }

    if (stats.keywords.includes('VIGILANCE')) keywordScore += 1.0;
    if (stats.keywords.includes('LIFELINK')) {
      keywordScore += 0.9;
      lifelinkPower += atk;
    }
    if (stats.keywords.includes('FIRST_STRIKE')) keywordScore += 0.85;
    if (stats.keywords.includes('DEATHTOUCH')) keywordScore += 1.1;
    if (stats.keywords.includes('TRAMPLE') && atk >= 3) keywordScore += 0.65;
    if (stats.keywords.includes('ARMOR_PIERCE')) keywordScore += 0.55;
    if (stats.keywords.includes('UNTIRING')) keywordScore += 0.7;
    if (wall) keywordScore += 0.35;
    if (m.tapped) keywordScore -= 0.12;

    if (def?.activatedAbility) abilityScore += 1.25;
    if (def?.secondaryActivatedAbility) abilityScore += 0.6;
    if (def?.finalTrigger?.length) abilityScore += 0.9;
    // Unactivated Endure (whiteDamageCrest) adds value when creature can survive a hit
    if (def?.whiteDamageCrest && !m.whiteDamageCrestActivated && hp >= 2) {
      abilityScore += def.whiteDamageCrest === 'FLYING' || def.whiteDamageCrest === 'REACH_TO_FLYING' ? 1.15 : 0.55;
    }
    if (def?.fieldAura || def?.positionRule) abilityScore += 0.6;

    if (m.coreWhiteOath) {
      oathScore += Math.max(0.3, (4 - m.coreWhiteOath.remaining) * 0.65);
    }
    if ((m.coreWhiteOathHealing ?? 0) > 0) {
      oathScore += Math.min(3, (m.coreWhiteOathHealing ?? 0) * 0.5);
    }
    if ((m.w7Sin ?? 0) > 0) {
      badStatus += (m.w7Sin ?? 0) * 0.6;
    }

    if (frozen) badStatus += 1.5;
    badStatus +=
      m.statuses.poison * 0.45 +
      m.statuses.burn * 0.55 +
      m.statuses.bleeding * 0.4 +
      m.statuses.wet * 0.25 +
      (m.statuses.vulnerable > 0 || m.statuses.innateVulnerable ? 0.8 : 0) +
      m.statuses.laceration * 0.35;
  }

  for (const pact of player.coreWhitePacts ?? []) {
    if (pact.kind === 'VIRTUE_HEAL' || pact.kind === 'VIRTUE_DRAW' || pact.kind === 'VIRTUE_DAMAGE') {
      oathScore += 0.7;
    } else {
      oathScore += 0.35;
    }
  }

  return {
    count: minions.length,
    attack,
    healthArmor,
    flyingAttack,
    flyingCount,
    reachCount,
    canBlockAirCount,
    keywordScore,
    abilityScore,
    oathScore,
    badStatus,
    lifelinkPower,
  };
}

/**
 * Estimates public next-turn damage danger for `defender` from `attacker`'s board.
 * Strictly uses public board state (no hidden cards).
 */
export function estimatePublicIncomingDamage(state: GameState, attackerSide: PlayerId, defenderSide: PlayerId): number {
  const atkBoard = getBoardMinions(state.players[attackerSide]);
  const defPlayer = state.players[defenderSide];
  const defBoard = getBoardMinions(defPlayer);

  const covers: { id: string; hp: number; armor: number; air: boolean }[] = [];
  for (const m of defBoard) {
    const def = findCardDef(m.cardId);
    if (m.tapped || isFrozen(m.statuses) || def?.cannotBlock) continue;
    if ((m.cannotFightThroughTurn ?? -1) >= state.turnNumber + 1) continue;
    const s = getEffectiveCreatureStats(state, m);
    covers.push({
      id: m.instanceId,
      hp: Math.max(0, s.health),
      armor: Math.max(0, s.armor),
      air: s.keywords.includes('FLYING') || s.keywords.includes('REACH'),
    });
  }
  covers.sort((a, b) => Number(a.air) - Number(b.air) || (b.hp + b.armor) - (a.hp + a.armor));

  const threats: { atk: number; flying: boolean; trample: boolean; pierce: boolean }[] = [];
  for (const m of atkBoard) {
    if (isFrozen(m.statuses) || (m.cannotFightThroughTurn ?? -1) >= state.turnNumber + 1) continue;
    const s = getEffectiveCreatureStats(state, m);
    if (s.attack <= 0 || s.keywords.includes('WALL')) continue;
    threats.push({
      atk: s.attack,
      flying: s.keywords.includes('FLYING'),
      trample: s.keywords.includes('TRAMPLE'),
      pierce: s.keywords.includes('ARMOR_PIERCE'),
    });
  }
  threats.sort((a, b) => Number(b.flying) - Number(a.flying) || b.atk - a.atk);

  const used = new Set<string>();
  let regular = 0;
  let piercing = 0;
  for (const t of threats) {
    const cover = covers.find((c) => !used.has(c.id) && (!t.flying || c.air));
    if (!cover) {
      const dmg = t.atk + defPlayer.hero.statuses.laceration;
      if (t.pierce) piercing += dmg;
      else regular += dmg;
      continue;
    }
    used.add(cover.id);
    if (t.trample) {
      const spill = Math.max(0, t.atk - cover.hp - (t.pierce ? 0 : cover.armor));
      if (spill > 0) {
        if (t.pierce) piercing += spill;
        else regular += spill;
      }
    }
  }
  const dot = defPlayer.hero.statuses.poison + defPlayer.hero.statuses.burn;
  return piercing + Math.max(0, regular - defPlayer.hero.armor) + dot;
}

function sumManaPool(pool: Record<string, number>): number {
  let total = 0;
  for (const v of Object.values(pool)) total += Math.max(0, v ?? 0);
  return total;
}

/**
 * Extracts 28 normalized, deck-agnostic, unconfounded features from the AI's perspective.
 * Strictly uses ONLY public information (never reads hidden opponent hand/deck or own deck).
 */
export function extractMasterFeatures(state: GameState): number[] {
  const ai = state.players.ai;
  const opp = state.players.player;

  const sAi = summarizeSide(state, 'ai');
  const sOpp = summarizeSide(state, 'player');

  // Normalized tactical anchor from engine's proven board/HP exchange evaluator
  const rawTactical = forecastScore(state, false);
  const tacticalCoreDiff = clamp(rawTactical / 50, -2.0, 2.0);

  const heroHpDiff = clamp((ai.hero.hp - opp.hero.hp) / 40, -1.5, 1.5);
  const heroArmorDiff = clamp((Math.min(24, ai.hero.armor) - Math.min(24, opp.hero.armor)) / 24, -1, 1);
  const heroMaxHpDiff = clamp((ai.hero.maxHp - opp.hero.maxHp) / 20, -1, 1);

  const ownLow = ai.hero.hp < 16 ? (16 - Math.max(0, ai.hero.hp)) / 16 : 0;
  const oppLow = opp.hero.hp < 16 ? (16 - Math.max(0, opp.hero.hp)) / 16 : 0;
  const lowHpDangerOwn = -(ownLow * ownLow);
  const lowHpPressureOpp = oppLow * oppLow;

  const boardCountDiff = clamp((sAi.count - sOpp.count) / 7, -1, 1);
  const boardAttackDiff = clamp((sAi.attack - sOpp.attack) / 25, -1.5, 1.5);
  const boardHealthDiff = clamp((sAi.healthArmor - sOpp.healthArmor) / 30, -1.5, 1.5);

  const flyingAttackDiff = clamp((sAi.flyingAttack - sOpp.flyingAttack) / 15, -1.5, 1.5);
  const ownUnansweredAir =
    sAi.flyingCount > sOpp.canBlockAirCount
      ? sAi.flyingAttack * ((sAi.flyingCount - sOpp.canBlockAirCount) / Math.max(1, sAi.flyingCount))
      : 0;
  const oppUnansweredAir =
    sOpp.flyingCount > sAi.canBlockAirCount
      ? sOpp.flyingAttack * ((sOpp.flyingCount - sAi.canBlockAirCount) / Math.max(1, sOpp.flyingCount))
      : 0;
  const unansweredAirDiff = clamp((ownUnansweredAir - oppUnansweredAir) / 12, -1.5, 1.5);
  const reachDefenseDiff = clamp((sAi.reachCount - sOpp.reachCount) / 4, -1, 1);

  const combatKeywordsDiff = clamp((sAi.keywordScore - sOpp.keywordScore) / 12, -1.5, 1.5);
  const abilityAndTriggerDiff = clamp((sAi.abilityScore - sOpp.abilityScore) / 10, -1.5, 1.5);
  const oathAndPactDiff = clamp((sAi.oathScore - sOpp.oathScore) / 5, -1.5, 1.5);
  const statusHarmDiff = clamp((sOpp.badStatus - sAi.badStatus) / 12, -1.5, 1.5);

  // Hand count ONLY — never reads hidden identities
  const handCountDiff = clamp((Math.min(9, ai.hand.length) - Math.min(9, opp.hand.length)) / 8, -1, 1);
  const maxManaDiff = clamp((sumManaPool(ai.maxManaPool) - sumManaPool(opp.maxManaPool)) / 15, -1.5, 1.5);
  const availableManaDiff = clamp((sumManaPool(ai.manaPool) - sumManaPool(opp.manaPool)) / 10, -1, 1);
  const graveyardUtilityDiff = clamp((Math.min(15, ai.graveyard.length) - Math.min(15, opp.graveyard.length)) / 15, -1, 1);

  // Imminent fatigue ONLY when a deck actually reaches <= 5 cards (never penalizes Blue/Black draw/mill!)
  const ownFatigue = ai.deck.length <= 5 ? (6 - ai.deck.length) / 6 : 0;
  const oppFatigue = opp.deck.length <= 5 ? (6 - opp.deck.length) / 6 : 0;
  const imminentFatigueDiff = oppFatigue - ownFatigue;

  const incomingToAi = estimatePublicIncomingDamage(state, 'player', 'ai');
  const incomingToOpp = estimatePublicIncomingDamage(state, 'ai', 'player');
  const ownHpAfter = ai.hero.hp - incomingToAi;
  const retaliationRaw =
    ownHpAfter <= 0
      ? 2.0 + clamp((-ownHpAfter) / 20, 0, 0.5)
      : clamp(incomingToAi / Math.max(10, ai.hero.hp), 0, 1.5);
  const retaliationDanger = -retaliationRaw;

  const ownLethalRatio = clamp(incomingToOpp / Math.max(1, opp.hero.hp), 0, 1.5);
  const oppLethalRatio = clamp(incomingToAi / Math.max(1, ai.hero.hp), 0, 1.5);
  const lethalClockDiff = clamp(ownLethalRatio - oppLethalRatio, -1.5, 1.5);

  const lifelinkSwing = clamp((sAi.lifelinkPower - sOpp.lifelinkPower) / 10, -1.5, 1.5);
  const fieldPresenceDiff = (ai.field ? 1 : 0) - (opp.field ? 1 : 0);
  const phasedOutDiff = clamp((ai.phasedOut.length - opp.phasedOut.length) / 3, -1, 1);

  const turnScale = clamp(state.roundNumber / 12, 0.1, 1.25);
  const lateGameBoardScale = clamp(turnScale * (boardAttackDiff * 0.6 + boardHealthDiff * 0.4), -1.5, 1.5);
  const tempoConversion = clamp(boardAttackDiff * (opp.hero.hp <= 20 ? 1.35 : 0.65), -1.5, 1.5);

  return [
    tacticalCoreDiff,
    heroHpDiff,
    heroArmorDiff,
    heroMaxHpDiff,
    lowHpDangerOwn,
    lowHpPressureOpp,
    boardCountDiff,
    boardAttackDiff,
    boardHealthDiff,
    flyingAttackDiff,
    unansweredAirDiff,
    reachDefenseDiff,
    combatKeywordsDiff,
    abilityAndTriggerDiff,
    oathAndPactDiff,
    statusHarmDiff,
    handCountDiff,
    maxManaDiff,
    availableManaDiff,
    graveyardUtilityDiff,
    imminentFatigueDiff,
    retaliationDanger,
    lethalClockDiff,
    lifelinkSwing,
    fieldPresenceDiff,
    phasedOutDiff,
    lateGameBoardScale,
    tempoConversion,
  ];
}

export const MASTER_FEATURE_COUNT = MASTER_FEATURE_NAMES.length;

function countModernSideBonus(state: GameState, side: PlayerId): number {
  const p = state.players[side];
  let bonus = 0;

  // Spendable graveyard resources accumulated by modern sets
  let resTotal = 0;
  for (const v of Object.values(p.resources)) {
    resTotal += Math.max(0, v ?? 0);
  }
  bonus += Math.min(10, resTotal * 0.85);

  // Delayed/scheduled payoffs & persistent match upgrades (strictly public state)
  bonus += (p.pendingMeteors?.length ?? 0) * 3.2;
  bonus += (p.myrJobs?.length ?? 0) * 2.5;
  bonus += (p.timeJobs?.length ?? 0) * 2.2;
  bonus += (p.grayV2SlotJobs?.length ?? 0) * 2.8;
  bonus += (p.grayV2Deliveries?.length ?? 0) * 2.2;
  bonus += (p.grayV2AfkJobs?.length ?? 0) * 2.5;
  bonus += (p.scheduledGrayCore?.length ?? 0) * 2.5;
  bonus += (p.scheduledGrayDragonClaws?.length ?? 0) * 2.8;
  bonus += (p.purpleBloodRain?.length ?? 0) * 2.6;
  bonus += (p.whiteZones?.length ?? 0) * 2.2;
  bonus += (p.returningKings?.length ?? 0) * 3.8;
  if (p.manorBloodContract) bonus += 2.2;
  bonus += ((p.gbrRedFlameUpgrade?1:0)+(p.gbrRedFlameBonus??0))*2.2;
  if (p.fertilizerUpgradedForMatch) bonus += 2.5;
  if ((p.gbrRedClosingFlames ?? 0) > 0) bonus += Math.min(8, (p.gbrRedClosingFlames ?? 0) * 1.2);
  if ((p.w7?.faith ?? 0) > 0) bonus += Math.min(7, (p.w7?.faith ?? 0) * 0.75);
  if ((p.manorEvangelineStatBonus ?? 0) > 0) bonus += Math.min(8, (p.manorEvangelineStatBonus ?? 0) * 1.2);
  if ((p.queenYellowCreatureBonus ?? 0) > 0) bonus += Math.min(8, (p.queenYellowCreatureBonus ?? 0) * 1.5);
  if (p.field) {
    bonus += Math.min(6, (p.field.gbrBlueReserve ?? 0) * 0.8 + (p.field.heroicPoints ?? 0) * 0.6);
  }

  // Minion-level modern counters (eggs, blood marks, wards, blue banks, soul stacks)
  for (const m of getBoardMinions(p)) {
    if (m.myrEgg) bonus += 2.2;
    if (m.whiteWard && m.whiteWard.throughTurn >= state.turnNumber) bonus += 1.6;
    if ((m.whiteDomeCharges ?? 0) > 0) bonus += (m.whiteDomeCharges ?? 0) * 1.4;
    if ((m.gbrBlueBank ?? 0) > 0) bonus += Math.min(4, (m.gbrBlueBank ?? 0) * 0.7);
    if ((m.souls ?? 0) > 0) bonus += Math.min(5, (m.souls ?? 0) * 0.8);
    if (m.timeDragonAwake) bonus += 4.0;
    if ((m.statuses.bloodMark ?? 0) > 0) {
      // Blood mark on a creature is harmful to its owner
      bonus -= Math.min(4.5, (m.statuses.bloodMark ?? 0) * 1.2);
    }
  }

  return bonus;
}

/**
 * Evaluates a GameState from the AI's perspective combining exact terminal checks,
 * tactical stability, modern public state bonuses, and the Self-Play learned 28-feature model.
 */
export function evaluateMasterState(
  state: GameState,
  model: MasterEvalModel = MASTER_EVAL_MODEL,
): number {
  if (state.winner === 'AI_WIN') return 100000;
  if (state.winner === 'PLAYER_WIN') return -100000;
  if (state.winner === 'DRAW') return 0;

  const features = extractMasterFeatures(state);
  const weights = model.weights;
  let logit = model.bias;
  const len = Math.min(features.length, weights.length);
  for (let i = 0; i < len; i++) {
    logit += features[i] * weights[i];
  }
  const modernDiff = clamp(
    countModernSideBonus(state, 'ai') - countModernSideBonus(state, 'player'),
    -35,
    35,
  );
  // Blend learned logit with bounded tactical precision & modern state counters
  return logit * 24 + clamp(forecastScore(state, false), -200, 200) * 0.35 + modernDiff * 0.85;
}

/**
 * Computes win probability P(AI_WIN | state) in (0, 1) from the learned model.
 */
export function predictMasterWinProb(
  state: GameState,
  model: MasterEvalModel = MASTER_EVAL_MODEL,
): number {
  if (state.winner === 'AI_WIN') return 1;
  if (state.winner === 'PLAYER_WIN') return 0;
  if (state.winner === 'DRAW') return 0.5;
  const features = extractMasterFeatures(state);
  const weights = model.weights;
  let logit = model.bias;
  const len = Math.min(features.length, weights.length);
  for (let i = 0; i < len; i++) logit += features[i] * weights[i];
  if (logit >= 30) return 1;
  if (logit <= -30) return 0;
  return 1 / (1 + Math.exp(-logit));
}
