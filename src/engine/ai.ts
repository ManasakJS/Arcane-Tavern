import { findCardDef, getCardDef } from './cardRegistry';
import {
  canAffordManaCost,
  cloneManaPool,
  getMaxAffordableX,
  getTotalAvailableMana,
  getTurnManaGain,
  MANA_COLOR_ORDER,
} from './mana';
import {
  getActiveRelics,
  getBoardMinions,
  getEffectiveCreatureStats,
  getFreeBoardSlots,
  getFreeRelicSlots,
  isCenterSlot,
  isFlankSlot,
} from './positioning';
import {
  MAX_HAND_SIZE,
  MAX_MANA_PER_COLOR,
  type ActivatedAbility,
  type AiDifficulty,
  type CardDefinition,
  type CardEffect,
  type CardInstance,
  type GameAction,
  type GameState,
  type HeroState,
  type Keyword,
  type ManaColor,
  type ManaCost,
  type MinionInstance,
  type PlayerId,
  type RelicInstance,
  type TargetRef,
  type TargetRequirement,
} from './types';
import {
  canActivateAbility,
  canAttackCreature,
  canBlockAttacker,
  canPlayCard,
  getValidTargetsForCard,
  getValidTargetsForRequirement,
  hasKeyword,
  isTargetInList,
} from './validation';

/**
 * Selects cards to replace during the AI's Mulligan phase.
 * Replaces cards costing 4+ mana to smooth the early-game curve.
 */
export function computeAiMulligan(state: GameState, playerId: PlayerId = 'ai'): string[] {
  const player = state.players[playerId];
  return player.hand
    .filter((card) => getCardDef(card.cardId).cost >= 4)
    .map((card) => card.instanceId);
}

interface PlayableCardInfo {
  instance: CardInstance;
  def: CardDefinition;
  requiresTarget: boolean;
  xValue: number;
}

interface ActivatableAbilityInfo {
  sourceKind: 'MINION' | 'RELIC';
  instanceId: string;
  def: CardDefinition;
  ability: ActivatedAbility;
  requiresTarget: boolean;
  xValue: number;
}

function getMaxPayableX(
  state: GameState,
  playerId: PlayerId,
  def: CardDefinition,
  cost: ManaCost,
): number {
  if (!cost.hasX) return 0;
  const player = state.players[playerId];
  if (!canAffordManaCost(player.manaPool, cost, 0)) {
    return 0;
  }
  const baseMax = getMaxAffordableX(player.manaPool, cost);
  const discount = state.timeOfDay === 'NIGHT' ? (def.nightBonus?.xDiscount ?? 0) : 0;
  return baseMax + discount;
}

function getRawDamageToKill(
  targetHealth: number,
  targetArmor: number,
  targetLaceration: number,
): number {
  return Math.max(1, targetHealth + Math.max(0, targetArmor) - Math.max(0, targetLaceration));
}

function getEffectiveDamageDealt(
  rawDamage: number,
  targetArmor: number,
  targetLaceration: number,
): number {
  if (rawDamage <= 0) return 0;
  return Math.max(0, rawDamage + Math.max(0, targetLaceration) - Math.max(0, targetArmor));
}

function getEffectiveHeroSurvivability(hero: HeroState): number {
  return hero.hp + Math.max(0, hero.armor) - Math.max(0, hero.statuses.laceration);
}

function getBleedDamageOnCombat(minion: MinionInstance): number {
  if (minion.statuses.bleeding <= 0) return 0;
  return minion.statuses.bleeding + Math.max(0, minion.statuses.laceration);
}

function diesToBleedOnCombat(state: GameState, minion: MinionInstance): boolean {
  const bleed = getBleedDamageOnCombat(minion);
  if (bleed <= 0) return false;
  const eff = getEffectiveCreatureStats(state, minion);
  return minion.health - bleed <= 0 || eff.health - bleed <= 0;
}

function getCombatWearHealthDelta(minion: MinionInstance, role: 'ATTACK' | 'BLOCK'): number {
  const wear = minion.combatWear;
  if (!wear) return 0;
  const triggersBoth = wear.onAttack === undefined && wear.onBlock === undefined;
  const shouldTrigger =
    triggersBoth ||
    (role === 'ATTACK' && Boolean(wear.onAttack)) ||
    (role === 'BLOCK' && Boolean(wear.onBlock));
  return shouldTrigger ? wear.healthDelta : 0;
}

function getCreatureValueScore(state: GameState, minion: MinionInstance): number {
  const def = findCardDef(minion.cardId);
  const eff = getEffectiveCreatureStats(state, minion);
  const cost = def?.cost ?? 2;
  let bonus = 0;

  if (hasKeyword(minion, 'FLYING', state)) bonus += 1.5;
  if (hasKeyword(minion, 'FIRST_STRIKE', state)) bonus += 1.5;
  if (hasKeyword(minion, 'DEATHTOUCH', state)) bonus += 2.0;
  if (hasKeyword(minion, 'LIFELINK', state)) bonus += 1.2;
  if (hasKeyword(minion, 'TRAMPLE', state)) bonus += 1.0;
  if (hasKeyword(minion, 'VIGILANCE', state)) bonus += 1.0;

  if (def?.onDamageStatuses) {
    bonus += (def.onDamageStatuses.poison ?? 0) * 1.2;
    bonus += (def.onDamageStatuses.bleeding ?? 0) * 0.8;
    bonus += (def.onDamageStatuses.laceration ?? 0) * 0.9;
  }
  if (def?.positionRule?.kind === 'ADJACENT_AURA') {
    bonus += 1.5;
  }
  if (def?.activatedAbility) {
    bonus += 1.2;
  }

  const statusPenalty =
    minion.statuses.poison * 1.1 +
    minion.statuses.bleeding * 0.6 +
    minion.statuses.laceration * 0.7;

  return Math.max(
    0.5,
    eff.attack * 2.1 +
      eff.health * 0.9 +
      eff.armor * 0.7 +
      cost * 0.6 +
      bonus -
      statusPenalty,
  );
}

function pickTurnManaColor(state: GameState): ManaColor {
  const ai = state.players.ai;
  const gain = getTurnManaGain(state.roundNumber);
  let relicBonus = 0;
  for (const relic of getActiveRelics(ai)) {
    const def = findCardDef(relic.cardId);
    if (def?.relicAura?.kind === 'MANA_BONUS_ON_PICK') {
      relicBonus += def.relicAura.amount;
    }
  }
  const totalGain = gain + relicBonus;

  const candidateSet = new Set<ManaColor>(ai.deckColors);
  for (const card of ai.hand) {
    const def = getCardDef(card.cardId);
    for (const c of MANA_COLOR_ORDER) {
      if ((def.manaCost.colored[c] ?? 0) > 0) {
        candidateSet.add(c);
      }
    }
  }
  if (candidateSet.size === 0) {
    for (const c of MANA_COLOR_ORDER) {
      candidateSet.add(c);
    }
  }

  const allCandidates = [...candidateSet].filter(
    (c) => ai.maxManaPool[c] < MAX_MANA_PER_COLOR,
  );
  const candidates =
    allCandidates.length > 0
      ? allCandidates
      : [ai.deckColors[0] ?? ai.hero.color];

  let bestColor = candidates[0];
  let bestScore = -Infinity;

  const nextRoundGain = getTurnManaGain(state.roundNumber + 1) + relicBonus;
  const avgDeckMax =
    ai.deckColors.length > 0
      ? ai.deckColors.reduce((s, c) => s + ai.maxManaPool[c], 0) / ai.deckColors.length
      : 0;

  for (const color of candidates) {
    let score = ai.deckColors.includes(color) ? 5 : 0;
    if (color === ai.deckColors[0]) score += 0.5;

    const simPool = cloneManaPool(ai.manaPool);
    simPool[color] = Math.min(MAX_MANA_PER_COLOR, simPool[color] + totalGain);

    const nextPool = cloneManaPool(ai.maxManaPool);
    nextPool[color] = Math.min(MAX_MANA_PER_COLOR, nextPool[color] + totalGain);

    for (const card of ai.hand) {
      const def = getCardDef(card.cardId);
      const wasAffordable = canAffordManaCost(ai.manaPool, def.manaCost, 0);
      const nowAffordable = canAffordManaCost(simPool, def.manaCost, 0);

      if (!wasAffordable && nowAffordable) {
        let cardWeight = 25 + Math.max(0, 8 - def.cost) * 1.5;
        if (def.type === 'CREATURE' || def.type === 'RELIC') cardWeight += 6;
        if (def.effects.some((e) => e.type === 'GAIN_COLOR_MANA' || e.type === 'GAIN_MAX_MANA')) {
          cardWeight += 8;
        }
        score += cardWeight;
      } else if (!nowAffordable) {
        const reqPip = def.manaCost.colored[color] ?? 0;
        const currentPip = ai.manaPool[color];
        const pipGap = Math.max(0, reqPip - currentPip);
        if (pipGap > 0) {
          const totalNeeded =
            Object.values(def.manaCost.colored).reduce((s, n) => s + (n ?? 0), 0) +
            def.manaCost.generic;
          const totalHave = getTotalAvailableMana(ai.manaPool);
          const closeness = Math.max(1, 10 - Math.max(0, totalNeeded - totalHave));
          score += Math.min(totalGain, pipGap) * (4 + closeness * 0.5);
        }

        // Next-turn lookahead
        const futurePool = cloneManaPool(nextPool);
        for (const dc of ai.deckColors) {
          if (dc === color || ai.deckColors.length === 1) {
            futurePool[dc] = Math.min(MAX_MANA_PER_COLOR, futurePool[dc] + nextRoundGain);
            break;
          }
        }
        if (canAffordManaCost(futurePool, def.manaCost, 0)) {
          score += 5;
        }
      } else if (def.manaCost.hasX) {
        score += 3;
      }
    }

    // Balance multi-color mana base so dual-color guild decks unlock 2W+2U / 2B+2R etc.
    if (ai.deckColors.includes(color) && ai.deckColors.length > 1) {
      score += (avgDeckMax - ai.maxManaPool[color]) * 4;
    }

    if (score > bestScore) {
      bestScore = score;
      bestColor = color;
    }
  }

  return bestColor;
}

function chooseCreatureSlotIndex(state: GameState, def: CardDefinition): number {
  const ai = state.players.ai;
  const freeSlots = getFreeBoardSlots(ai);
  if (freeSlots.length === 0) return 0;

  const hasFlankInHand = ai.hand.some(
    (c) => getCardDef(c.cardId).positionRule?.kind === 'FLANK',
  );
  const hasCenterInHand = ai.hand.some(
    (c) => getCardDef(c.cardId).positionRule?.kind === 'CENTER',
  );

  let bestSlot = freeSlots[0];
  let bestScore = -Infinity;

  for (const slot of freeSlots) {
    let score = 0;

    if (def.positionRule?.kind === 'FLANK') {
      if (isFlankSlot(slot)) {
        score += 120;
      } else {
        score -= Math.min(slot, 6 - slot) * 4;
      }
    } else if (def.positionRule?.kind === 'CENTER') {
      if (isCenterSlot(slot)) {
        score += 120;
      } else {
        score -= Math.abs(slot - 3) * 4;
      }
    } else if (def.positionRule?.kind === 'ADJACENT_AURA') {
      const left = slot - 1 >= 0 ? ai.board[slot - 1] : null;
      const right = slot + 1 < ai.board.length ? ai.board[slot + 1] : null;
      if (left) score += 30 + getCreatureValueScore(state, left) * 0.5;
      if (right) score += 30 + getCreatureValueScore(state, right) * 0.5;
      if (def.effects.some((e) => e.type === 'SUMMON_TOKEN')) {
        if (slot + 1 < ai.board.length && ai.board[slot + 1] === null) {
          score += 22;
        }
        if (slot - 1 >= 0 && ai.board[slot - 1] === null) {
          score += 10;
        }
      }
    } else {
      // Reserve flank/center if holding a card that wants them
      if (hasFlankInHand && isFlankSlot(slot) && freeSlots.some((s) => !isFlankSlot(s))) {
        score -= 8;
      }
      if (hasCenterInHand && isCenterSlot(slot) && freeSlots.some((s) => !isCenterSlot(s))) {
        score -= 10;
      }
    }

    // Bonus for landing next to an existing friendly ADJACENT_AURA creature
    for (const neighborIdx of [slot - 1, slot + 1]) {
      if (neighborIdx < 0 || neighborIdx >= ai.board.length) continue;
      const neighbor = ai.board[neighborIdx];
      if (!neighbor) continue;
      const neighborDef = findCardDef(neighbor.cardId);
      if (neighborDef?.positionRule?.kind === 'ADJACENT_AURA') {
        score += 45;
      } else {
        // Mild grouping preference so future ADJACENT_AURA cards get double neighbors
        score += 3;
      }
    }

    score -= Math.abs(slot - 3) * 0.4;

    if (score > bestScore) {
      bestScore = score;
      bestSlot = slot;
    }
  }

  return bestSlot;
}

function chooseRelicSlotIndex(state: GameState): number {
  const free = getFreeRelicSlots(state.players.ai);
  return free[0] ?? 0;
}

function chooseOptimalPlayXValue(
  state: GameState,
  def: CardDefinition,
): number | null {
  const maxX = getMaxPayableX(state, 'ai', def, def.manaCost);
  if (!def.manaCost.hasX) return 0;

  const ai = state.players.ai;
  const enemy = state.players.player;

  if (def.id === 'mind_tide_x') {
    if (maxX < 1 || ai.deck.length === 0 || ai.hand.length >= MAX_HAND_SIZE) {
      return null;
    }
    const maxRoom = Math.max(1, MAX_HAND_SIZE - (ai.hand.length - 1));
    return Math.min(maxX, maxRoom, ai.deck.length);
  }

  if (def.id === 'blaze_x_invocation') {
    if (maxX < 1) return null;
    const lethalHeroRaw = getRawDamageToKill(
      enemy.hero.hp,
      enemy.hero.armor,
      enemy.hero.statuses.laceration,
    );
    const xForHeroLethal = Math.ceil(lethalHeroRaw / 2);
    if (xForHeroLethal <= maxX) {
      return Math.max(1, xForHeroLethal);
    }
    return maxX;
  }

  if (def.id === 'radiant_aegis_x') {
    // At X=0 it's just heal 2 for 1W; prefer X >= 1 unless emergency
    if (maxX === 0 && ai.hero.hp > 5) return null;
    return maxX;
  }

  return maxX >= 1 ? maxX : null;
}

function getPlayableCards(state: GameState, playerId: PlayerId): PlayableCardInfo[] {
  const player = state.players[playerId];
  const result: PlayableCardInfo[] = [];

  for (const instance of player.hand) {
    const def = getCardDef(instance.cardId);
    let xValue = 0;
    if (def.manaCost.hasX) {
      const chosenX = chooseOptimalPlayXValue(state, def);
      if (chosenX === null) continue;
      xValue = chosenX;
    }
    const check = canPlayCard(state, playerId, instance.instanceId, xValue);
    if (check.valid) {
      result.push({
        instance,
        def,
        requiresTarget: check.requiresTarget,
        xValue,
      });
    }
  }
  return result;
}

function getActivatableAbilities(
  state: GameState,
  playerId: PlayerId,
): ActivatableAbilityInfo[] {
  const player = state.players[playerId];
  const result: ActivatableAbilityInfo[] = [];

  const checkSource = (
    sourceKind: 'MINION' | 'RELIC',
    instance: MinionInstance | RelicInstance,
  ) => {
    const def = findCardDef(instance.cardId);
    const ability = def?.activatedAbility;
    if (!def || !ability) return;

    let xValue = 0;
    if (ability.cost.hasX) {
      const maxX = getMaxPayableX(state, playerId, def, ability.cost);
      if (maxX < 1) return;
      if (ability.id === 'aegis_ward') {
        // Prefer drawing cards with X >= 2 when possible
        if (maxX >= 2) {
          xValue = maxX % 2 === 1 && player.deck.length > 0 ? maxX : maxX;
        } else if (player.hero.hp <= 10 || getTotalAvailableMana(player) <= 3) {
          xValue = 1;
        } else {
          return;
        }
      } else {
        xValue = maxX;
      }
    }

    const check = canActivateAbility(
      state,
      playerId,
      sourceKind,
      instance.instanceId,
      ability.id,
      xValue,
    );
    if (check.valid) {
      result.push({
        sourceKind,
        instanceId: instance.instanceId,
        def,
        ability,
        requiresTarget: check.requiresTarget,
        xValue,
      });
    }
  };

  for (const m of getBoardMinions(player)) {
    checkSource('MINION', m);
  }
  for (const r of getActiveRelics(player)) {
    checkSource('RELIC', r);
  }

  return result;
}

function selectBestFriendlyBuffTarget(
  state: GameState,
  board: readonly MinionInstance[],
  combatIds?: ReadonlySet<string>,
): MinionInstance | undefined {
  if (board.length === 0) return undefined;
  return [...board].sort((a, b) => {
    const effA = getEffectiveCreatureStats(state, a);
    const effB = getEffectiveCreatureStats(state, b);
    const inCombatA = combatIds?.has(a.instanceId) ? 5 : 0;
    const inCombatB = combatIds?.has(b.instanceId) ? 5 : 0;
    const flyA = hasKeyword(a, 'FLYING', state) ? 2 : 0;
    const flyB = hasKeyword(b, 'FLYING', state) ? 2 : 0;
    const scoreA = inCombatA + flyA + effA.attack * 1.4 + effA.health;
    const scoreB = inCombatB + flyB + effB.attack * 1.4 + effB.health;
    return scoreB - scoreA;
  })[0];
}

function selectBestSacrificeTarget(
  state: GameState,
  board: readonly MinionInstance[],
  excludeInstanceId?: string,
): MinionInstance | undefined {
  const candidates = board.filter((m) => m.instanceId !== excludeInstanceId);
  const pool = candidates.length > 0 ? candidates : board;
  if (pool.length === 0) return undefined;

  return [...pool].sort((a, b) => {
    const dyingA = diesToBleedOnCombat(state, a) || a.statuses.poison >= a.health ? -50 : 0;
    const dyingB = diesToBleedOnCombat(state, b) || b.statuses.poison >= b.health ? -50 : 0;
    const scoreA = dyingA + getCreatureValueScore(state, a);
    const scoreB = dyingB + getCreatureValueScore(state, b);
    return scoreA - scoreB;
  })[0];
}

function hasReanimatableCreatureInGraveyard(
  state: GameState,
  maxCost?: number,
): boolean {
  const ai = state.players.ai;
  if (getFreeBoardSlots(ai).length === 0) return false;
  return ai.graveyard.some((entry) => {
    const def = findCardDef(entry.cardId);
    if (!def || def.type !== 'CREATURE') return false;
    return maxCost === undefined || def.cost <= maxCost;
  });
}

function isSpellPointlessInMain(state: GameState, def: CardDefinition): boolean {
  const ai = state.players.ai;
  const enemy = state.players.player;
  const aiBoard = getBoardMinions(ai);
  const enemyBoard = getBoardMinions(enemy);

  if (def.id === 'the_coin') {
    if (ai.manaPool[ai.deckColors[0] ?? ai.hero.color] >= MAX_MANA_PER_COLOR) {
      return true;
    }
    return !ai.hand.some((c) => {
      if (c.cardId === 'the_coin') return false;
      const otherDef = getCardDef(c.cardId);
      const simPool = cloneManaPool(ai.manaPool);
      const primary = ai.deckColors[0] ?? ai.hero.color;
      simPool[primary] = Math.min(MAX_MANA_PER_COLOR, simPool[primary] + 1);
      return (
        !canAffordManaCost(ai.manaPool, otherDef.manaCost, 0) &&
        canAffordManaCost(simPool, otherDef.manaCost, 0) &&
        !isSpellPointlessInMain(state, otherDef)
      );
    });
  }

  for (const effect of def.effects) {
    if (effect.type === 'AOE_ENEMY_MINIONS' && def.type !== 'CREATURE' && enemyBoard.length === 0) {
      return true;
    }
    if (effect.type === 'TAP_ALL_ENEMIES' && def.type !== 'CREATURE' && enemyBoard.every((m) => m.tapped)) {
      return true;
    }
    if (effect.type === 'BUFF_ALL_FRIENDLY' && def.type !== 'CREATURE' && aiBoard.length === 0) {
      return true;
    }
    if (effect.type === 'DRAW_CARDS' && def.type !== 'CREATURE') {
      if (ai.deck.length === 0 || ai.hand.length >= MAX_HAND_SIZE) return true;
    }
    if (effect.type === 'X_DRAW' && def.type !== 'CREATURE') {
      if (ai.deck.length === 0 || ai.hand.length >= MAX_HAND_SIZE) return true;
    }
    if (effect.type === 'TAP_MINION' && def.type !== 'CREATURE') {
      if (enemyBoard.every((m) => m.tapped)) return true;
    }
    if (effect.type === 'REANIMATE_CREATURE' && def.type !== 'CREATURE') {
      if (!hasReanimatableCreatureInGraveyard(state, effect.maxCost)) return true;
    }
  }

  // Don't bounce or murder our own creatures!
  if (
    def.targetRequirement === 'ANY_MINION' &&
    def.effects.some((e) => e.type === 'BOUNCE_MINION' || e.type === 'DESTROY_MINION') &&
    enemyBoard.length === 0
  ) {
    return true;
  }

  if (def.id === 'giant_growth' && aiBoard.length === 0) {
    return true;
  }

  // Don't sacrifice our only huge creature for blood_ritual unless we have fodder
  if (def.id === 'blood_ritual') {
    const fodder = selectBestSacrificeTarget(state, aiBoard);
    if (!fodder) return true;
    if (aiBoard.length === 1 && getCreatureValueScore(state, fodder) > 8) return true;
  }

  return false;
}

function pickTargetForEffects(
  state: GameState,
  req: TargetRequirement,
  effects: readonly CardEffect[],
  validTargets: readonly TargetRef[],
  xValue = 0,
  sourceMinionId?: string,
): TargetRef | undefined {
  if (validTargets.length === 0) return undefined;

  const ai = state.players.ai;
  const enemy = state.players.player;
  const aiBoard = getBoardMinions(ai);
  const enemyBoard = getBoardMinions(enemy);

  if (effects.some((e) => e.type === 'SACRIFICE_FRIENDLY_FOR')) {
    const sac = selectBestSacrificeTarget(state, aiBoard, sourceMinionId);
    if (sac) {
      const ref: TargetRef = { kind: 'MINION', instanceId: sac.instanceId };
      if (isTargetInList(validTargets, ref)) return ref;
    }
    return validTargets[0];
  }

  if (
    req === 'FRIENDLY_MINION' ||
    effects.some((e) => e.type === 'TEMP_BUFF_MINION' || e.type === 'BUFF_MINION')
  ) {
    const best = selectBestFriendlyBuffTarget(state, aiBoard);
    if (best) {
      const ref: TargetRef = { kind: 'MINION', instanceId: best.instanceId };
      if (isTargetInList(validTargets, ref)) return ref;
    }
    return validTargets[0];
  }

  if (effects.some((e) => e.type === 'DESTROY_MINION' || e.type === 'BOUNCE_MINION')) {
    const topEnemy = [...enemyBoard].sort(
      (a, b) => getCreatureValueScore(state, b) - getCreatureValueScore(state, a),
    )[0];
    if (topEnemy) {
      const ref: TargetRef = { kind: 'MINION', instanceId: topEnemy.instanceId };
      if (isTargetInList(validTargets, ref)) return ref;
    }
    return validTargets[0];
  }

  if (effects.some((e) => e.type === 'TAP_MINION')) {
    const untappedEnemy = enemyBoard
      .filter((m) => !m.tapped)
      .sort((a, b) => getCreatureValueScore(state, b) - getCreatureValueScore(state, a))[0];
    const anyEnemy = [...enemyBoard].sort(
      (a, b) => getCreatureValueScore(state, b) - getCreatureValueScore(state, a),
    )[0];
    const chosen = untappedEnemy ?? anyEnemy;
    if (chosen) {
      const ref: TargetRef = { kind: 'MINION', instanceId: chosen.instanceId };
      if (isTargetInList(validTargets, ref)) return ref;
    }
    return validTargets[0];
  }

  if (effects.some((e) => e.type === 'APPLY_STATUS')) {
    const statusEff = effects.find((e) => e.type === 'APPLY_STATUS');
    if (statusEff && statusEff.type === 'APPLY_STATUS') {
      if (req === 'ENEMY' && statusEff.status === 'poison') {
        // Prefer killing/pressuring high-armor enemy creature or poisoning enemy hero
        if (enemy.hero.statuses.poison >= 2 || enemyBoard.length === 0) {
          return { kind: 'HERO', playerId: 'player' };
        }
        const armoredOrTanky = [...enemyBoard].sort((a, b) => {
          const effA = getEffectiveCreatureStats(state, a);
          const effB = getEffectiveCreatureStats(state, b);
          return (effB.armor * 2 + effB.health) - (effA.armor * 2 + effA.health);
        })[0];
        if (armoredOrTanky && getCreatureValueScore(state, armoredOrTanky) >= 8) {
          return { kind: 'MINION', instanceId: armoredOrTanky.instanceId };
        }
        return { kind: 'HERO', playerId: 'player' };
      }
      const topEnemy = [...enemyBoard].sort(
        (a, b) => getCreatureValueScore(state, b) - getCreatureValueScore(state, a),
      )[0];
      if (topEnemy) {
        const ref: TargetRef = { kind: 'MINION', instanceId: topEnemy.instanceId };
        if (isTargetInList(validTargets, ref)) return ref;
      }
    }
  }

  // Damage / Drain (including X_DAMAGE)
  let rawDmg = 0;
  for (const e of effects) {
    if (e.type === 'DAMAGE' || e.type === 'DRAIN_TARGET') rawDmg += e.amount;
    if (e.type === 'X_DAMAGE') rawDmg += xValue * e.multiplier;
  }
  if (rawDmg <= 0) rawDmg = 1;

  if (
    (req === 'ANY' || req === 'ENEMY') &&
    getEffectiveDamageDealt(rawDmg, enemy.hero.armor, enemy.hero.statuses.laceration) >= enemy.hero.hp
  ) {
    return { kind: 'HERO', playerId: 'player' };
  }

  const killableEnemy = enemyBoard
    .filter((m) => {
      const eff = getEffectiveCreatureStats(state, m);
      return getEffectiveDamageDealt(rawDmg, eff.armor, m.statuses.laceration) >= eff.health;
    })
    .sort((a, b) => getCreatureValueScore(state, b) - getCreatureValueScore(state, a))[0];

  if (killableEnemy) {
    const ref: TargetRef = { kind: 'MINION', instanceId: killableEnemy.instanceId };
    if (isTargetInList(validTargets, ref)) return ref;
  }

  if (req === 'ENEMY_MINION') {
    const topThreat = [...enemyBoard].sort(
      (a, b) => getCreatureValueScore(state, b) - getCreatureValueScore(state, a),
    )[0];
    if (topThreat) {
      const ref: TargetRef = { kind: 'MINION', instanceId: topThreat.instanceId };
      if (isTargetInList(validTargets, ref)) return ref;
    }
    return validTargets[0];
  }

  if (req === 'ANY' || req === 'ENEMY') {
    return { kind: 'HERO', playerId: 'player' };
  }

  return validTargets[0];
}

function pickTargetForMainCard(
  state: GameState,
  cardInfo: PlayableCardInfo,
): TargetRef | undefined {
  if (!cardInfo.requiresTarget) return undefined;
  const validTargets = getValidTargetsForCard(state, 'ai', cardInfo.instance.instanceId);
  return pickTargetForEffects(
    state,
    cardInfo.def.targetRequirement,
    cardInfo.def.effects,
    validTargets,
    cardInfo.xValue,
  );
}

function selectAttackers(state: GameState, difficulty: AiDifficulty): string[] {
  const ai = state.players.ai;
  const enemy = state.players.player;
  const aiBoard = getBoardMinions(ai);
  const enemyBoard = getBoardMinions(enemy);

  const ready = aiBoard.filter(
    (m) =>
      canAttackCreature(state, 'ai', m.instanceId).valid &&
      !diesToBleedOnCombat(state, m),
  );
  if (ready.length === 0) return [];

  const untappedBlockers = enemyBoard.filter((m) => !m.tapped);
  const enemyEffectiveHp = getEffectiveHeroSurvivability(enemy.hero);

  // Check unblockable damage for immediate lethal
  let guaranteedUnblockedDmg = 0;
  const unblockableIds: string[] = [];
  for (const att of ready) {
    const effAtt = getEffectiveCreatureStats(state, att);
    const canBeBlocked = untappedBlockers.some((blk) => canBlockAttacker(blk, att, state));
    if (!canBeBlocked && effAtt.attack > 0) {
      guaranteedUnblockedDmg += effAtt.attack;
      unblockableIds.push(att.instanceId);
    }
  }
  if (guaranteedUnblockedDmg >= enemyEffectiveHp) {
    return unblockableIds;
  }

  // Alpha strike if wide enough to guarantee lethal even if enemy blocks biggest attackers
  if (ready.length > untappedBlockers.length) {
    const sortedAttacks = ready
      .map((m) => getEffectiveCreatureStats(state, m).attack)
      .sort((a, b) => b - a);
    const worstCaseUnblocked = sortedAttacks
      .slice(untappedBlockers.length)
      .reduce((s, a) => s + a, 0);
    if (worstCaseUnblocked >= enemyEffectiveHp) {
      return ready.map((m) => m.instanceId);
    }
  }

  if (difficulty === 'normal') {
    return ready
      .filter((att) => {
        const effAtt = getEffectiveCreatureStats(state, att);
        if (effAtt.attack <= 0) return false;
        const wearHp = getCombatWearHealthDelta(att, 'ATTACK');
        if (effAtt.health - getBleedDamageOnCombat(att) + wearHp <= 0) return false;

        const legalBlockers = untappedBlockers.filter((b) => canBlockAttacker(b, att, state));
        if (legalBlockers.length === 0) return true;
        if (hasKeyword(att, 'VIGILANCE', state)) return true;

        const attPostBleedHp = effAtt.health - getBleedDamageOnCombat(att);
        return !legalBlockers.some((b) => {
          if (diesToBleedOnCombat(state, b)) return false;
          const effB = getEffectiveCreatureStats(state, b);
          const dmgToAtt = getEffectiveDamageDealt(effB.attack, effAtt.armor, att.statuses.laceration);
          const dmgToBlk = getEffectiveDamageDealt(effAtt.attack, effB.armor, b.statuses.laceration);
          const attDies = dmgToAtt >= attPostBleedHp;
          const blkDies = hasKeyword(att, 'DEATHTOUCH', state)
            ? dmgToBlk > 0
            : dmgToBlk >= effB.health - getBleedDamageOnCombat(b);
          return attDies && !blkDies;
        });
      })
      .map((m) => m.instanceId);
  }

  // Hard AI attacker evaluation
  const chosen: string[] = [];
  for (const att of ready) {
    const effAtt = getEffectiveCreatureStats(state, att);
    if (effAtt.attack <= 0) continue;

    const attBleed = getBleedDamageOnCombat(att);
    const attWearHp = getCombatWearHealthDelta(att, 'ATTACK');
    const attPostBleedHp = effAtt.health - attBleed;

    // Avoid suiciding to combatWear unless it pushes lethal or has huge value
    if (attPostBleedHp + attWearHp <= 0) continue;

    const legalBlockers = untappedBlockers.filter((b) => canBlockAttacker(b, att, state));
    if (legalBlockers.length === 0) {
      chosen.push(att.instanceId);
      continue;
    }

    const attFs = hasKeyword(att, 'FIRST_STRIKE', state);
    const attDt = hasKeyword(att, 'DEATHTOUCH', state);
    const attVig = hasKeyword(att, 'VIGILANCE', state);

    let badBlockExists = false;
    for (const blk of legalBlockers) {
      // If blocker dies to its own Bleeding on block, it deals 0 combat damage!
      if (diesToBleedOnCombat(state, blk)) continue;

      const effBlk = getEffectiveCreatureStats(state, blk);
      const blkBleed = getBleedDamageOnCombat(blk);
      const blkPostBleedHp = effBlk.health - blkBleed;

      const blkFs = hasKeyword(blk, 'FIRST_STRIKE', state);
      const blkDt = hasKeyword(blk, 'DEATHTOUCH', state);

      const dmgAttToBlk = getEffectiveDamageDealt(effAtt.attack, effBlk.armor, blk.statuses.laceration);
      const dmgBlkToAtt = getEffectiveDamageDealt(effBlk.attack, effAtt.armor, att.statuses.laceration);

      const attKillsBlk = (attDt && dmgAttToBlk > 0) || dmgAttToBlk >= blkPostBleedHp;
      const blkKillsAtt =
        (blkDt && dmgBlkToAtt > 0) || dmgBlkToAtt - attWearHp >= attPostBleedHp;

      if (attFs && !blkFs && attKillsBlk) {
        continue;
      }

      if (blkFs && !attFs && blkKillsAtt) {
        badBlockExists = true;
        break;
      }

      if (blkKillsAtt && !attKillsBlk) {
        badBlockExists = true;
        break;
      }

      if (blkKillsAtt && attKillsBlk) {
        if (getCreatureValueScore(state, att) > getCreatureValueScore(state, blk) + 2 && !attVig) {
          badBlockExists = true;
          break;
        }
      }
    }

    if (!badBlockExists || (ready.length >= untappedBlockers.length + 2 && effAtt.attack >= 2)) {
      chosen.push(att.instanceId);
    }
  }

  return chosen;
}

function selectBlockers(state: GameState, difficulty: AiDifficulty): Record<string, string[]> {
  const assignments: Record<string, string[]> = {};
  if (!state.combat) return assignments;

  const ai = state.players.ai;
  const enemy = state.players.player;
  const aiBoard = getBoardMinions(ai);
  const enemyBoard = getBoardMinions(enemy);

  const attackers = state.combat.attackers
    .map((id) => enemyBoard.find((m) => m.instanceId === id))
    .filter((m): m is MinionInstance => m !== undefined);

  for (const att of attackers) {
    assignments[att.instanceId] = [];
  }

  const availableBlockers = aiBoard.filter((m) => !m.tapped);
  if (availableBlockers.length === 0 || attackers.length === 0) {
    return assignments;
  }

  const usedBlockers = new Set<string>();
  const blockedAttackers = new Set<string>();

  const sortedAttackers = [...attackers].sort((a, b) => {
    const effA = getEffectiveCreatureStats(state, a);
    const effB = getEffectiveCreatureStats(state, b);
    const defA = findCardDef(a.cardId);
    const defB = findCardDef(b.cardId);
    const statusA = defA?.onDamageStatuses ? 3 : 0;
    const statusB = defB?.onDamageStatuses ? 3 : 0;
    const scoreA =
      effA.attack * 2 +
      statusA +
      (hasKeyword(a, 'TRAMPLE', state) ? 3 : 0) +
      (hasKeyword(a, 'LIFELINK', state) ? 2 : 0) +
      (hasKeyword(a, 'FLYING', state) ? 1 : 0);
    const scoreB =
      effB.attack * 2 +
      statusB +
      (hasKeyword(b, 'TRAMPLE', state) ? 3 : 0) +
      (hasKeyword(b, 'LIFELINK', state) ? 2 : 0) +
      (hasKeyword(b, 'FLYING', state) ? 1 : 0);
    return scoreB - scoreA;
  });

  // Pass 1: Profitable 1-on-1 kills / Deathtouch trades / safe stalls
  for (const att of sortedAttackers) {
    const effAtt = getEffectiveCreatureStats(state, att);
    const attFs = hasKeyword(att, 'FIRST_STRIKE', state);
    const attDt = hasKeyword(att, 'DEATHTOUCH', state);

    let bestBlk: MinionInstance | null = null;
    let bestScore = 0;

    for (const blk of availableBlockers) {
      if (usedBlockers.has(blk.instanceId)) continue;
      if (!canBlockAttacker(blk, att, state)) continue;
      if (diesToBleedOnCombat(state, blk)) continue;

      const effBlk = getEffectiveCreatureStats(state, blk);
      const blkPostBleedHp = effBlk.health - getBleedDamageOnCombat(blk);
      const blkWearHp = getCombatWearHealthDelta(blk, 'BLOCK');

      const blkFs = hasKeyword(blk, 'FIRST_STRIKE', state);
      const blkDt = hasKeyword(blk, 'DEATHTOUCH', state);

      const dmgBlkToAtt = getEffectiveDamageDealt(effBlk.attack, effAtt.armor, att.statuses.laceration);
      const dmgAttToBlk = getEffectiveDamageDealt(effAtt.attack, effBlk.armor, blk.statuses.laceration);

      const blkCanKillAtt = (blkDt && dmgBlkToAtt > 0) || dmgBlkToAtt >= effAtt.health;
      const attCanKillBlk =
        (attDt && dmgAttToBlk > 0) || dmgAttToBlk - blkWearHp >= blkPostBleedHp;

      const blkKillsFirst = blkFs && !attFs && blkCanKillAtt;
      const attKillsFirst = attFs && !blkFs && attCanKillBlk;
      const blkKillsAtt = !attKillsFirst && blkCanKillAtt;
      const attKillsBlk = !blkKillsFirst && attCanKillBlk;

      let score = 0;
      if (blkKillsAtt && !attKillsBlk) {
        score = 100 + getCreatureValueScore(state, att) * 2 - effBlk.attack;
      } else if (blkKillsAtt && attKillsBlk) {
        const valDiff = getCreatureValueScore(state, att) - getCreatureValueScore(state, blk);
        if (valDiff >= 0 || (blkDt && effAtt.attack >= 3)) {
          score = 50 + valDiff * 3;
        }
      } else if (!attKillsBlk && !hasKeyword(att, 'TRAMPLE', state) && effAtt.attack >= 2) {
        score = 20 + effAtt.attack;
      }

      if (score > bestScore) {
        bestScore = score;
        bestBlk = blk;
      }
    }

    if (bestBlk) {
      assignments[att.instanceId].push(bestBlk.instanceId);
      usedBlockers.add(bestBlk.instanceId);
      blockedAttackers.add(att.instanceId);
    }
  }

  // Pass 2 (Hard AI): 2-creature Multi-Block to bring down huge threats
  if (difficulty === 'hard') {
    for (const att of sortedAttackers) {
      if (blockedAttackers.has(att.instanceId)) continue;
      const effAtt = getEffectiveCreatureStats(state, att);
      if (effAtt.attack < 4 && !hasKeyword(att, 'LIFELINK', state)) continue;

      const candidates = availableBlockers
        .filter(
          (b) =>
            !usedBlockers.has(b.instanceId) &&
            canBlockAttacker(b, att, state) &&
            !diesToBleedOnCombat(state, b),
        )
        .sort(
          (a, b) =>
            getEffectiveCreatureStats(state, a).attack -
            getEffectiveCreatureStats(state, b).attack,
        );

      if (candidates.length < 2) continue;

      for (let i = 0; i < candidates.length; i++) {
        let foundPair = false;
        for (let j = i + 1; j < candidates.length; j++) {
          const b1 = candidates[i];
          const b2 = candidates[j];
          const effB1 = getEffectiveCreatureStats(state, b1);
          const effB2 = getEffectiveCreatureStats(state, b2);

          const attFs = hasKeyword(att, 'FIRST_STRIKE', state);
          const attDt = hasKeyword(att, 'DEATHTOUCH', state);
          const b1Fs = hasKeyword(b1, 'FIRST_STRIKE', state);
          const b2Fs = hasKeyword(b2, 'FIRST_STRIKE', state);

          const b1PostBleedHp = effB1.health - getBleedDamageOnCombat(b1);
          const b2PostBleedHp = effB2.health - getBleedDamageOnCombat(b2);

          const b1LethalNeeded = attDt
            ? Math.max(1, effB1.armor + 1 - b1.statuses.laceration)
            : Math.max(0, b1PostBleedHp + effB1.armor - b1.statuses.laceration);
          const b2LethalNeeded = attDt
            ? Math.max(1, effB2.armor + 1 - b2.statuses.laceration)
            : Math.max(0, b2PostBleedHp + effB2.armor - b2.statuses.laceration);

          const attFsRem = attFs ? Math.max(0, effAtt.attack - b1LethalNeeded) : 0;
          const b1DiesInFs = attFs && effAtt.attack > 0 && effAtt.attack >= b1LethalNeeded;
          const b2DiesInFs = attFs && attFsRem > 0 && attFsRem >= b2LethalNeeded;

          const b1Strikes = b1Fs || !b1DiesInFs;
          const b2Strikes = b2Fs || !b2DiesInFs;
          const b1LethalDt =
            b1Strikes &&
            effB1.attack > 0 &&
            hasKeyword(b1, 'DEATHTOUCH', state) &&
            getEffectiveDamageDealt(effB1.attack, effAtt.armor, att.statuses.laceration) > 0;
          const b2LethalDt =
            b2Strikes &&
            effB2.attack > 0 &&
            hasKeyword(b2, 'DEATHTOUCH', state) &&
            getEffectiveDamageDealt(effB2.attack, effAtt.armor, att.statuses.laceration) > 0;

          const combinedRaw = (b1Strikes ? effB1.attack : 0) + (b2Strikes ? effB2.attack : 0);
          const combinedEffective =
            (b1Strikes ? getEffectiveDamageDealt(effB1.attack, effAtt.armor, att.statuses.laceration) : 0) +
            (b2Strikes ? getEffectiveDamageDealt(effB2.attack, effAtt.armor, att.statuses.laceration) : 0);

          if (b1LethalDt || b2LethalDt || (combinedRaw > 0 && combinedEffective >= effAtt.health)) {
            const attVal = getCreatureValueScore(state, att);
            const sacVal = getCreatureValueScore(state, b1);
            if (attVal >= sacVal) {
              assignments[att.instanceId].push(b1.instanceId, b2.instanceId);
              usedBlockers.add(b1.instanceId);
              usedBlockers.add(b2.instanceId);
              blockedAttackers.add(att.instanceId);
              foundPair = true;
              break;
            }
          }
        }
        if (foundPair) break;
      }
    }
  }

  // Pass 3: Prevent lethal damage (factoring in Hero Armor & Laceration) by chump blocking
  const calcRemainingHpDamage = (): number => {
    let armorLeft = Math.max(0, ai.hero.armor);
    let hpDmg = 0;

    const takeHeroStrike = (raw: number) => {
      if (raw <= 0) return;
      const eff = raw + Math.max(0, ai.hero.statuses.laceration);
      const absorbed = Math.min(armorLeft, eff);
      armorLeft -= absorbed;
      hpDmg += eff - absorbed;
    };

    for (const att of attackers) {
      const effAtt = getEffectiveCreatureStats(state, att);
      const assignedIds = assignments[att.instanceId] ?? [];
      if (assignedIds.length === 0) {
        takeHeroStrike(effAtt.attack);
      } else if (hasKeyword(att, 'TRAMPLE', state)) {
        const survivingAssigned = assignedIds
          .map((id) => availableBlockers.find((b) => b.instanceId === id))
          .filter((b): b is MinionInstance => b !== undefined && !diesToBleedOnCombat(state, b));
        const totalBlkLethal = survivingAssigned.reduce((sum, blk) => {
          const effB = getEffectiveCreatureStats(state, blk);
          const needed = hasKeyword(att, 'DEATHTOUCH', state)
            ? Math.max(1, effB.armor + 1 - blk.statuses.laceration)
            : Math.max(0, effB.health + effB.armor - blk.statuses.laceration);
          return sum + needed;
        }, 0);
        takeHeroStrike(Math.max(0, effAtt.attack - totalBlkLethal));
      }
    }
    return hpDmg;
  };

  while (calcRemainingHpDamage() >= ai.hero.hp) {
    const unblocked = sortedAttackers.filter((a) => !blockedAttackers.has(a.instanceId));
    if (unblocked.length === 0) break;

    let assignedAny = false;
    for (const att of unblocked) {
      const isTrample = hasKeyword(att, 'TRAMPLE', state);
      const chump = availableBlockers
        .filter((b) => {
          if (usedBlockers.has(b.instanceId) || !canBlockAttacker(b, att, state)) return false;
          // Dying to Bleed still stops non-Trample attackers via blockedSnapshot, but adds 0 soak vs Trample
          if (isTrample && diesToBleedOnCombat(state, b)) return false;
          return true;
        })
        .sort((a, b) => getCreatureValueScore(state, a) - getCreatureValueScore(state, b))[0];

      if (chump) {
        assignments[att.instanceId].push(chump.instanceId);
        usedBlockers.add(chump.instanceId);
        blockedAttackers.add(att.instanceId);
        assignedAny = true;
        break;
      }
    }
    if (!assignedAny) break;
  }

  return assignments;
}

function shouldCastBuffTrick(
  state: GameState,
  myCreature: MinionInstance,
  enemyCreature: MinionInstance,
  effect: { attack: number; health: number; grantKeywords?: Keyword[] },
  armorGrant = 0,
): boolean {
  const effMy = getEffectiveCreatureStats(state, myCreature);
  const effEnemy = getEffectiveCreatureStats(state, enemyCreature);

  const myFs = hasKeyword(myCreature, 'FIRST_STRIKE', state);
  const myDt = hasKeyword(myCreature, 'DEATHTOUCH', state);
  const enemyFs = hasKeyword(enemyCreature, 'FIRST_STRIKE', state);
  const enemyDt = hasKeyword(enemyCreature, 'DEATHTOUCH', state);
  const grantsFs = effect.grantKeywords?.includes('FIRST_STRIKE') ?? false;

  const dmgMyToEnemy = getEffectiveDamageDealt(effMy.attack, effEnemy.armor, enemyCreature.statuses.laceration);
  const dmgEnemyToMy = getEffectiveDamageDealt(effEnemy.attack, effMy.armor, myCreature.statuses.laceration);

  const myKillsBase = (myDt && dmgMyToEnemy > 0) || dmgMyToEnemy >= effEnemy.health;
  const enemyKillsBase = (enemyDt && dmgEnemyToMy > 0) || dmgEnemyToMy >= effMy.health;

  const myKillsFirst = myFs && !enemyFs && myKillsBase;
  const enemyKillsFirst = enemyFs && !myFs && enemyKillsBase;
  const currentlyDies = !myKillsFirst && enemyKillsBase;
  const currentlyKills = !enemyKillsFirst && myKillsBase;

  const buffedAtk = effMy.attack + effect.attack;
  const buffedHp = effMy.health + effect.health;
  const buffedArmor = effMy.armor + armorGrant;
  const buffedMyFs = grantsFs || myFs;

  const buffedDmgMyToEnemy = getEffectiveDamageDealt(buffedAtk, effEnemy.armor, enemyCreature.statuses.laceration);
  const buffedDmgEnemyToMy = getEffectiveDamageDealt(effEnemy.attack, buffedArmor, myCreature.statuses.laceration);

  const buffedMyKillsBase =
    (myDt && buffedDmgMyToEnemy > 0) || buffedDmgMyToEnemy >= effEnemy.health;
  const buffedEnemyKillsBase =
    (enemyDt && buffedDmgEnemyToMy > 0) || buffedDmgEnemyToMy >= buffedHp;

  const buffedMyKillsFirst = buffedMyFs && !enemyFs && buffedMyKillsBase;
  const buffedEnemyKillsFirst = enemyFs && !buffedMyFs && buffedEnemyKillsBase;

  const nowSurvives = buffedMyKillsFirst || !buffedEnemyKillsBase;
  const nowKills = !buffedEnemyKillsFirst && buffedMyKillsBase;

  return (currentlyDies && nowSurvives) || (!currentlyKills && nowKills && nowSurvives);
}

function computeCombatTrickAction(state: GameState): GameAction {
  if (!state.combat) {
    return { type: 'PASS_COMBAT_TRICKS', playerId: 'ai' };
  }

  const ai = state.players.ai;
  const enemy = state.players.player;
  const aiBoard = getBoardMinions(ai);
  const enemyBoard = getBoardMinions(enemy);
  const combat = state.combat;
  const isAiAttacking = combat.attackingPlayer === 'ai';
  const playableInstants = getPlayableCards(state, 'ai').filter(
    (c) => c.def.type === 'INSTANT',
  );

  if (playableInstants.length === 0) {
    return { type: 'PASS_COMBAT_TRICKS', playerId: 'ai' };
  }

  // 1. Immediate lethal burn spell (DAMAGE, DRAIN_TARGET, or X_DAMAGE)
  for (const card of playableInstants) {
    const dmgEffect = card.def.effects.find(
      (e) => e.type === 'DAMAGE' || e.type === 'DRAIN_TARGET' || e.type === 'X_DAMAGE',
    );
    if (!dmgEffect) continue;

    let rawAmount = 0;
    if (dmgEffect.type === 'DAMAGE' || dmgEffect.type === 'DRAIN_TARGET') {
      rawAmount = dmgEffect.amount;
    } else if (dmgEffect.type === 'X_DAMAGE') {
      rawAmount = card.xValue * dmgEffect.multiplier;
    }

    if (
      rawAmount > 0 &&
      (card.def.targetRequirement === 'ANY' || card.def.targetRequirement === 'ENEMY') &&
      getEffectiveDamageDealt(rawAmount, enemy.hero.armor, enemy.hero.statuses.laceration) >=
        enemy.hero.hp
    ) {
      const target: TargetRef = { kind: 'HERO', playerId: 'player' };
      const xVal =
        dmgEffect.type === 'X_DAMAGE'
          ? Math.max(
              1,
              Math.ceil(
                getRawDamageToKill(enemy.hero.hp, enemy.hero.armor, enemy.hero.statuses.laceration) /
                  dmgEffect.multiplier,
              ),
            )
          : 0;
      const finalX = Math.min(card.xValue, xVal);
      if (canPlayCard(state, 'ai', card.instance.instanceId, finalX).valid) {
        return {
          type: 'PLAY_CARD',
          playerId: 'ai',
          instanceId: card.instance.instanceId,
          target,
          ...(card.def.manaCost.hasX ? { xValue: finalX } : {}),
        };
      }
    }
  }

  // 2. Buff tricks (giant_growth / valiant_stance) on blocked attackers or blocking defenders
  const buffTricks = playableInstants.filter((c) =>
    c.def.effects.some((e) => e.type === 'TEMP_BUFF_MINION'),
  );
  for (const trick of buffTricks) {
    const effect = trick.def.effects.find((e) => e.type === 'TEMP_BUFF_MINION');
    if (!effect || effect.type !== 'TEMP_BUFF_MINION') continue;
    const armorEff = trick.def.effects.find((e) => e.type === 'GAIN_ARMOR');
    const armorGrant = armorEff && armorEff.type === 'GAIN_ARMOR' ? armorEff.amount : 0;

    for (const attId of combat.attackers) {
      const blkIds = combat.blockers[attId] ?? [];
      if (blkIds.length === 0) continue;

      if (isAiAttacking) {
        const aiAtt = aiBoard.find((m) => m.instanceId === attId);
        const enemyBlk = enemyBoard.find((m) => m.instanceId === blkIds[0]);
        if (!aiAtt || !enemyBlk) continue;

        if (shouldCastBuffTrick(state, aiAtt, enemyBlk, effect, armorGrant)) {
          return {
            type: 'PLAY_CARD',
            playerId: 'ai',
            instanceId: trick.instance.instanceId,
            target: { kind: 'MINION', instanceId: aiAtt.instanceId },
          };
        }
      } else {
        const enemyAtt = enemyBoard.find((m) => m.instanceId === attId);
        const aiBlk = aiBoard.find((m) => m.instanceId === blkIds[0]);
        if (!enemyAtt || !aiBlk) continue;

        if (shouldCastBuffTrick(state, aiBlk, enemyAtt, effect, armorGrant)) {
          return {
            type: 'PLAY_CARD',
            playerId: 'ai',
            instanceId: trick.instance.instanceId,
            target: { kind: 'MINION', instanceId: aiBlk.instanceId },
          };
        }
      }
    }
  }

  // 3. Removal / Damage / X-Damage Instants during combat
  const combatEnemyMinions = isAiAttacking
    ? Object.values(combat.blockers)
        .flat()
        .map((id) => enemyBoard.find((m) => m.instanceId === id))
        .filter((m): m is MinionInstance => m !== undefined)
    : combat.attackers
        .map((id) => enemyBoard.find((m) => m.instanceId === id))
        .filter((m): m is MinionInstance => m !== undefined);

  if (combatEnemyMinions.length > 0) {
    const doesAttackerDieToBlocker = (att: MinionInstance, blk: MinionInstance): boolean => {
      const effAtt = getEffectiveCreatureStats(state, att);
      const effBlk = getEffectiveCreatureStats(state, blk);
      const dmgAttToBlk = getEffectiveDamageDealt(effAtt.attack, effBlk.armor, blk.statuses.laceration);
      const dmgBlkToAtt = getEffectiveDamageDealt(effBlk.attack, effAtt.armor, att.statuses.laceration);

      const attKillsBlkFirst =
        hasKeyword(att, 'FIRST_STRIKE', state) &&
        !hasKeyword(blk, 'FIRST_STRIKE', state) &&
        ((hasKeyword(att, 'DEATHTOUCH', state) && dmgAttToBlk > 0) || dmgAttToBlk >= effBlk.health);
      if (attKillsBlkFirst) return false;
      return (hasKeyword(blk, 'DEATHTOUCH', state) && dmgBlkToAtt > 0) || dmgBlkToAtt >= effAtt.health;
    };

    const removalTargets = isAiAttacking
      ? combatEnemyMinions.filter((blk) => {
          if (hasKeyword(blk, 'LIFELINK', state)) return true;
          const blockedAtt = combat.attackers
            .filter((attId) => (combat.blockers[attId] ?? []).includes(blk.instanceId))
            .map((attId) => aiBoard.find((m) => m.instanceId === attId))
            .find((m): m is MinionInstance => m !== undefined);
          return (
            blockedAtt !== undefined &&
            (hasKeyword(blockedAtt, 'TRAMPLE', state) ||
              doesAttackerDieToBlocker(blockedAtt, blk))
          );
        })
      : combatEnemyMinions;

    const topRemovalTarget = [...removalTargets].sort(
      (a, b) => getCreatureValueScore(state, b) - getCreatureValueScore(state, a),
    )[0];

    for (const card of playableInstants) {
      if (
        topRemovalTarget &&
        card.def.effects.some((e) => e.type === 'DESTROY_MINION' || e.type === 'BOUNCE_MINION')
      ) {
        return {
          type: 'PLAY_CARD',
          playerId: 'ai',
          instanceId: card.instance.instanceId,
          target: { kind: 'MINION', instanceId: topRemovalTarget.instanceId },
        };
      }

      const dmgEffect = card.def.effects.find(
        (e) => e.type === 'DAMAGE' || e.type === 'DRAIN_TARGET' || e.type === 'X_DAMAGE',
      );
      if (dmgEffect) {
        const rawAvail =
          dmgEffect.type === 'X_DAMAGE'
            ? card.xValue * dmgEffect.multiplier
            : dmgEffect.type === 'DAMAGE' || dmgEffect.type === 'DRAIN_TARGET'
              ? dmgEffect.amount
              : 0;
        const killable = [...combatEnemyMinions]
          .filter((m) => {
            const eff = getEffectiveCreatureStats(state, m);
            return getEffectiveDamageDealt(rawAvail, eff.armor, m.statuses.laceration) >= eff.health;
          })
          .sort((a, b) => getCreatureValueScore(state, b) - getCreatureValueScore(state, a))[0];

        if (killable) {
          const eff = getEffectiveCreatureStats(state, killable);
          const xNeeded =
            dmgEffect.type === 'X_DAMAGE'
              ? Math.max(
                  1,
                  Math.min(
                    card.xValue,
                    Math.ceil(
                      getRawDamageToKill(eff.health, eff.armor, killable.statuses.laceration) /
                        dmgEffect.multiplier,
                    ),
                  ),
                )
              : undefined;
          return {
            type: 'PLAY_CARD',
            playerId: 'ai',
            instanceId: card.instance.instanceId,
            target: { kind: 'MINION', instanceId: killable.instanceId },
            ...(xNeeded !== undefined ? { xValue: xNeeded } : {}),
          };
        }
      }
    }
  }

  // 4. Emergency survival shield (radiant_aegis_x) when defending against lethal
  if (!isAiAttacking) {
    let incomingRaw = 0;
    for (const attId of combat.attackers) {
      const att = enemyBoard.find((m) => m.instanceId === attId);
      if (!att) continue;
      const effAtt = getEffectiveCreatureStats(state, att);
      const blkIds = combat.blockers[attId] ?? [];
      if (blkIds.length === 0) {
        incomingRaw += effAtt.attack;
      } else if (hasKeyword(att, 'TRAMPLE', state)) {
        const totalBlkHp = blkIds
          .map((id) => aiBoard.find((b) => b.instanceId === id))
          .filter((b): b is MinionInstance => b !== undefined)
          .reduce((s, b) => {
            const eb = getEffectiveCreatureStats(state, b);
            return s + Math.max(0, eb.health + eb.armor - b.statuses.laceration);
          }, 0);
        incomingRaw += Math.max(0, effAtt.attack - totalBlkHp);
      }
    }

    if (incomingRaw >= ai.hero.hp + ai.hero.armor) {
      const aegis = playableInstants.find((c) => c.def.id === 'radiant_aegis_x');
      if (aegis) {
        return {
          type: 'PLAY_CARD',
          playerId: 'ai',
          instanceId: aegis.instance.instanceId,
          xValue: aegis.xValue,
        };
      }
    }
  }

  return { type: 'PASS_COMBAT_TRICKS', playerId: 'ai' };
}

function scoreMainPhaseCard(
  state: GameState,
  cardInfo: PlayableCardInfo,
  step: 'MAIN_1' | 'MAIN_2',
  difficulty: AiDifficulty,
  willEnterCombat: boolean,
): number {
  const def = cardInfo.def;
  const ai = state.players.ai;
  const enemy = state.players.player;
  const aiBoard = getBoardMinions(ai);
  const enemyBoard = getBoardMinions(enemy);

  if (isSpellPointlessInMain(state, def)) {
    return -10;
  }

  // In Hard AI MAIN_1 before combat, save non-setup Instants & vanilla creatures for tricks/MAIN_2
  if (difficulty === 'hard' && step === 'MAIN_1' && willEnterCombat) {
    if (def.type === 'INSTANT') {
      if (def.id === 'frost_bind' && enemyBoard.some((m) => !m.tapped)) {
        return 12;
      }
      return -1;
    }
    if (
      def.type === 'CREATURE' &&
      !def.keywords.includes('HASTE') &&
      !def.keywords.includes('ETB')
    ) {
      return -1;
    }
  }

  if (def.id === 'the_coin') {
    return 18;
  }

  if (def.id === 'flame_sweep') {
    const kills = enemyBoard.filter((m) => {
      const eff = getEffectiveCreatureStats(state, m);
      return getEffectiveDamageDealt(2, eff.armor, m.statuses.laceration) >= eff.health;
    }).length;
    return kills * 8 + enemyBoard.length * 3.5;
  }

  if (def.id === 'meteor_cataclysm') {
    const kills = enemyBoard.filter((m) => {
      const eff = getEffectiveCreatureStats(state, m);
      return getEffectiveDamageDealt(4, eff.armor, m.statuses.laceration) >= eff.health;
    }).length;
    return kills * 7 + enemyBoard.length * 3 + 6;
  }

  if (def.id === 'inferno_hellkite') {
    const kills = enemyBoard.filter((m) => {
      const eff = getEffectiveCreatureStats(state, m);
      return getEffectiveDamageDealt(3, eff.armor, m.statuses.laceration) >= eff.health;
    }).length;
    return 30 + kills * 5 + enemyBoard.length * 2;
  }

  if (def.id === 'archangel_aurelia') {
    return 28 + aiBoard.length * 4;
  }

  if (def.id === 'leviathan_tempest') {
    const untapped = enemyBoard.filter((m) => !m.tapped).length;
    return 24 + untapped * 4;
  }

  if (def.id === 'dreadlord_malakor') {
    return 25 + (enemyBoard.length > 0 ? 10 : 0);
  }

  if (def.id === 'worldspine_behemoth') {
    return 27 + aiBoard.length * 3;
  }

  if (def.type === 'RELIC') {
    let score = 14 + def.cost * 2;
    if (def.relicAura?.kind === 'MANA_BONUS_ON_PICK') score += 8;
    if (def.relicAura?.kind === 'FRIENDLY_CREATURES_BUFF') score += 6 + aiBoard.length * 2;
    if (def.relicAura?.kind === 'END_OF_TURN_ARMOR' || def.relicAura?.kind === 'END_OF_TURN_DAMAGE') {
      score += 5;
    }
    if (
      def.effects.some(
        (e) =>
          e.type === 'SET_TIME_OF_DAY' &&
          e.timeOfDay !== state.timeOfDay,
      )
    ) {
      score += 3;
    }
    return score;
  }

  if (def.type === 'CREATURE') {
    let atk = def.attack ?? 0;
    let hp = def.health ?? 0;
    if (state.timeOfDay === 'DAY' && def.dayBonus) {
      atk += def.dayBonus.attackBonus ?? 0;
      hp += def.dayBonus.healthBonus ?? 0;
    }
    if (state.timeOfDay === 'NIGHT' && def.nightBonus) {
      atk += def.nightBonus.attackBonus ?? 0;
      hp += def.nightBonus.healthBonus ?? 0;
    }

    let score = atk * 2 + hp * 1.6 + def.cost * 1.5 + (def.baseArmor ?? 0) * 0.8;
    if (def.keywords.includes('HASTE')) score += 4;
    if (def.keywords.includes('ETB')) score += 3;
    if (def.keywords.includes('FLYING')) score += 2.5;
    if (def.onDamageStatuses) score += 2.5;
    if (def.positionRule) score += 2;
    if (
      def.effects.some((e) => e.type === 'REANIMATE_CREATURE') &&
      hasReanimatableCreatureInGraveyard(state, 4)
    ) {
      score += 7;
    }
    if (
      def.effects.some(
        (e) => e.type === 'SET_TIME_OF_DAY' && e.timeOfDay !== state.timeOfDay,
      )
    ) {
      score += 3;
    }
    return score;
  }

  if (def.type === 'SORCERY') {
    if (def.id === 'mind_tide_x') {
      return cardInfo.xValue >= 2 ? 16 + cardInfo.xValue * 2 : 9;
    }
    if (def.id === 'dark_resurrection') {
      return hasReanimatableCreatureInGraveyard(state) ? 20 : -1;
    }
    if (def.id === 'blood_ritual') {
      const fodder = selectBestSacrificeTarget(state, aiBoard);
      if (!fodder) return -1;
      return getCreatureValueScore(state, fodder) <= 6 ? 14 : 4;
    }
    if (def.id === 'radiant_smite') {
      const kill = enemyBoard.some((m) => {
        const eff = getEffectiveCreatureStats(state, m);
        return getEffectiveDamageDealt(4, eff.armor, m.statuses.laceration) >= eff.health;
      });
      return kill ? 15 : 4;
    }
    if (def.id === 'arcane_conduit' || def.id === 'wild_heart_infusion') {
      return 16;
    }
    return def.cost * 3 + 4;
  }

  // Remaining Instants in MAIN_2 (or MAIN_1 when not entering combat)
  const totalMana = getTotalAvailableMana(ai.manaPool);
  if (def.id === 'lightning_bolt' || def.id === 'soul_drain' || def.id === 'blaze_x_invocation') {
    const dmg =
      def.id === 'lightning_bolt'
        ? 3
        : def.id === 'soul_drain'
          ? 2
          : cardInfo.xValue * 2;
    const lethalHero =
      getEffectiveDamageDealt(dmg, enemy.hero.armor, enemy.hero.statuses.laceration) >= enemy.hero.hp;
    const killsCreature = enemyBoard.some((m) => {
      const eff = getEffectiveCreatureStats(state, m);
      return getEffectiveDamageDealt(dmg, eff.armor, m.statuses.laceration) >= eff.health;
    });
    if (lethalHero || killsCreature) {
      return 14;
    }
    return step === 'MAIN_2' && totalMana <= 2 ? 7 : -1;
  }

  if (def.id === 'frost_bind' && enemyBoard.some((m) => !m.tapped)) {
    return 10;
  }

  if ((def.id === 'murder_blade' || def.id === 'unsummon_wave') && enemyBoard.length > 0) {
    return 11;
  }

  if (def.id === 'toxic_spore_burst') {
    return step === 'MAIN_2' ? 9 : -1;
  }

  if (def.id === 'radiant_aegis_x') {
    return step === 'MAIN_2' && ai.hero.hp <= 15 && cardInfo.xValue >= 1 ? 10 : -1;
  }

  return -1;
}

function scoreActivatableAbility(
  state: GameState,
  info: ActivatableAbilityInfo,
  step: 'MAIN_1' | 'MAIN_2',
  willEnterCombat: boolean,
  attackerIdsSet: ReadonlySet<string>,
): { score: number; target?: TargetRef } {
  const ai = state.players.ai;
  const enemy = state.players.player;
  const aiBoard = getBoardMinions(ai);
  const enemyBoard = getBoardMinions(enemy);
  const validTargets = getValidTargetsForRequirement(state, 'ai', info.ability.targetRequirement);

  // Don't tap a creature in MAIN_1 if it wants to attack this turn
  if (
    step === 'MAIN_1' &&
    willEnterCombat &&
    info.sourceKind === 'MINION' &&
    info.ability.tapSelf &&
    attackerIdsSet.has(info.instanceId)
  ) {
    return { score: -1 };
  }

  if (info.ability.id === 'geode_spark' || info.ability.id === 'tide_channel') {
    // Only tap mana geode if we have a playable card or unaffordable card in hand we could cast with +1/+2 mana
    const simPool = cloneManaPool(ai.manaPool);
    const gainColor = info.ability.id === 'tide_channel' ? 'BLUE' : (ai.deckColors[0] ?? ai.hero.color);
    const cost = info.ability.cost;
    if (!canAffordManaCost(simPool, cost, 0)) return { score: -1 };
    const netGain = 1;
    simPool[gainColor] = Math.min(MAX_MANA_PER_COLOR, simPool[gainColor] + netGain);
    const helpsCard = ai.hand.some((c) => {
      const cDef = getCardDef(c.cardId);
      return (
        !canAffordManaCost(ai.manaPool, cDef.manaCost, 0) &&
        canAffordManaCost(simPool, cDef.manaCost, 0)
      );
    });
    const helpsX = ai.hand.some((c) => getCardDef(c.cardId).manaCost.hasX);
    if (!helpsCard && !helpsX) return { score: -1 };
    return { score: 17 };
  }

  if (info.ability.id === 'forge_spark') {
    if (getFreeBoardSlots(ai).length === 0) return { score: -1 };
    return { score: step === 'MAIN_1' ? 19 : 13 };
  }

  if (info.ability.id === 'crypt_raise') {
    if (!hasReanimatableCreatureInGraveyard(state, 3)) return { score: -1 };
    return { score: 16 };
  }

  if (info.ability.id === 'astral_surge') {
    if (info.xValue < 1) return { score: -1 };
    if (step === 'MAIN_1' && willEnterCombat && ai.hand.some((c) => getCardDef(c.cardId).type === 'INSTANT')) {
      return { score: -1 };
    }
    return { score: step === 'MAIN_2' ? 15 + info.xValue : 11 };
  }

  if (info.ability.id === 'aegis_ward') {
    if (info.xValue < 1) return { score: -1 };
    if (step === 'MAIN_1' && willEnterCombat) return { score: -1 };
    return { score: 14 + info.xValue };
  }

  if (info.ability.id === 'solar_blessing') {
    const target = pickTargetForEffects(
      state,
      info.ability.targetRequirement,
      info.ability.effects,
      validTargets,
      info.xValue,
    );
    return target ? { score: 12, target } : { score: -1 };
  }

  if (info.ability.id === 'chrono_freeze' || info.ability.id === 'crystal_lock') {
    const untapped = enemyBoard.filter((m) => !m.tapped);
    if (untapped.length === 0) return { score: -1 };
    const target = pickTargetForEffects(
      state,
      info.ability.targetRequirement,
      info.ability.effects,
      validTargets,
      info.xValue,
    );
    return target ? { score: step === 'MAIN_1' ? 15 : 11, target } : { score: -1 };
  }

  if (info.ability.id === 'totem_venom') {
    if (enemyBoard.length === 0) return { score: -1 };
    const target = pickTargetForEffects(
      state,
      info.ability.targetRequirement,
      info.ability.effects,
      validTargets,
      info.xValue,
    );
    return target ? { score: 13, target } : { score: -1 };
  }

  if (info.ability.id === 'harvest_pact') {
    const sac = selectBestSacrificeTarget(state, aiBoard, info.instanceId);
    if (!sac) return { score: -1 };
    if (
      sac.instanceId !== info.instanceId &&
      (getCreatureValueScore(state, sac) <= 5 || ai.hero.hp <= 12)
    ) {
      return { score: 12, target: { kind: 'MINION', instanceId: sac.instanceId } };
    }
    return { score: -1 };
  }

  if (info.ability.id === 'blood_pact_burn') {
    const sac = selectBestSacrificeTarget(state, aiBoard, info.instanceId);
    if (!sac) return { score: -1 };
    const lethalHero =
      getEffectiveDamageDealt(3, enemy.hero.armor, enemy.hero.statuses.laceration) >= enemy.hero.hp;
    const killsAny = enemyBoard.some((m) => {
      const eff = getEffectiveCreatureStats(state, m);
      return getEffectiveDamageDealt(3, eff.armor, m.statuses.laceration) >= eff.health;
    });
    if (lethalHero || (sac.instanceId !== info.instanceId && (killsAny || getCreatureValueScore(state, sac) <= 5))) {
      return { score: lethalHero ? 40 : 15, target: { kind: 'MINION', instanceId: sac.instanceId } };
    }
    return { score: -1 };
  }

  return { score: -1 };
}

/**
 * Computes the next legal GameAction for the AI whenever the AI has turn or combat priority,
 * or null if it is currently the human player's decision.
 */
export function computeNextAiAction(
  state: GameState,
  difficulty?: AiDifficulty,
): GameAction | null {
  if (state.phase !== 'PLAYING') {
    return null;
  }

  const effectiveDifficulty = difficulty ?? state.aiDifficulty;

  // Priority during defending DECLARE_BLOCKERS (can occur on Player's turn)
  if (state.turnStep === 'DECLARE_BLOCKERS' && state.combat?.defendingPlayer === 'ai') {
    const assignments = selectBlockers(state, effectiveDifficulty);
    return {
      type: 'CONFIRM_BLOCKERS',
      playerId: 'ai',
      assignments,
    };
  }

  // Priority during COMBAT_TRICKS
  if (state.turnStep === 'COMBAT_TRICKS' && state.combat?.priorityPlayer === 'ai') {
    return computeCombatTrickAction(state);
  }

  if (state.activePlayer !== 'ai') {
    return null;
  }

  if (state.turnStep === 'MANA_PICK') {
    const color = pickTurnManaColor(state);
    return {
      type: 'PICK_TURN_MANA',
      playerId: 'ai',
      color,
    };
  }

  if (state.turnStep === 'DECLARE_ATTACKERS') {
    const attackerInstanceIds = selectAttackers(state, effectiveDifficulty);
    return {
      type: 'CONFIRM_ATTACKERS',
      playerId: 'ai',
      attackerInstanceIds,
    };
  }

  if (state.turnStep === 'MAIN_1' || state.turnStep === 'MAIN_2') {
    const step = state.turnStep;
    const plannedAttackers = step === 'MAIN_1' ? selectAttackers(state, effectiveDifficulty) : [];
    const willEnterCombat = step === 'MAIN_1' && plannedAttackers.length > 0;
    const attackerSet = new Set(plannedAttackers);

    const cardCandidates = getPlayableCards(state, 'ai')
      .map((info) => ({
        kind: 'CARD' as const,
        info,
        score: scoreMainPhaseCard(state, info, step, effectiveDifficulty, willEnterCombat),
      }))
      .filter((entry) => entry.score > 0);

    const abilityCandidates = getActivatableAbilities(state, 'ai')
      .map((info) => {
        const evalResult = scoreActivatableAbility(
          state,
          info,
          step,
          willEnterCombat,
          attackerSet,
        );
        return {
          kind: 'ABILITY' as const,
          info,
          score: evalResult.score,
          target: evalResult.target,
        };
      })
      .filter((entry) => entry.score > 0);

    const combined = [...cardCandidates, ...abilityCandidates].sort((a, b) => b.score - a.score);

    for (const best of combined) {
      if (best.kind === 'CARD') {
        const chosen = best.info;
        const target = pickTargetForMainCard(state, chosen);
        if (chosen.requiresTarget && !target) continue;

        const slotIndex =
          chosen.def.type === 'CREATURE'
            ? chooseCreatureSlotIndex(state, chosen.def)
            : chosen.def.type === 'RELIC'
              ? chooseRelicSlotIndex(state)
              : undefined;

        const check = canPlayCard(
          state,
          'ai',
          chosen.instance.instanceId,
          chosen.xValue,
          slotIndex,
        );
        if (!check.valid) continue;

        return {
          type: 'PLAY_CARD',
          playerId: 'ai',
          instanceId: chosen.instance.instanceId,
          target,
          ...(slotIndex !== undefined ? { slotIndex } : {}),
          ...(chosen.def.manaCost.hasX ? { xValue: chosen.xValue } : {}),
        };
      }

      const abilityInfo = best.info;
      const check = canActivateAbility(
        state,
        'ai',
        abilityInfo.sourceKind,
        abilityInfo.instanceId,
        abilityInfo.ability.id,
        abilityInfo.xValue,
      );
      if (!check.valid) continue;
      if (abilityInfo.requiresTarget && !best.target) continue;

      return {
        type: 'ACTIVATE_ABILITY',
        playerId: 'ai',
        sourceKind: abilityInfo.sourceKind,
        instanceId: abilityInfo.instanceId,
        abilityId: abilityInfo.ability.id,
        ...(abilityInfo.ability.cost.hasX ? { xValue: abilityInfo.xValue } : {}),
        ...(best.target ? { target: best.target } : {}),
      };
    }

    if (step === 'MAIN_1' && selectAttackers(state, effectiveDifficulty).length > 0) {
      return {
        type: 'ENTER_COMBAT',
        playerId: 'ai',
      };
    }

    return {
      type: 'END_TURN',
      playerId: 'ai',
    };
  }

  return null;
}
