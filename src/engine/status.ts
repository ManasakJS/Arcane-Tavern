import { findCardDef } from './cardRegistry';
import type { GameEvent } from './events';
import {
  BURN_TICK_INTERVAL_MS,
  type GameState,
  type HeroState,
  type Keyword,
  type MinionInstance,
  type PlayerId,
  type StatusEffects,
} from './types';

export type DamageableTarget =
  | Pick<HeroState, 'hp' | 'armor' | 'statuses'>
  | Pick<MinionInstance, 'health' | 'armor' | 'statuses' | 'timedArmor'>;

export type HealableTarget =
  | Pick<HeroState, 'hp' | 'maxHp' | 'statuses'>
  | Pick<MinionInstance, 'health' | 'maxHealth' | 'statuses'>;

export interface DamageResolutionResult {
  rawAmount: number;
  lacerationBonus: number;
  effectiveDamage: number;
  armorAbsorbed: number;
  hpDamage: number;
  remainingArmor: number;
  remainingHp: number;
}

export interface HealResolutionResult {
  rawAmount: number;
  lacerationPenalty: number;
  healedAmount: number;
  newHp: number;
}

export interface DayNightCrestBonus {
  attackBonus: number;
  healthBonus: number;
  grantKeywords: Keyword[];
  drainBonus: number;
  xDiscount: number;
}

export function createEmptyStatuses(): StatusEffects {
  return {
    poison: 0,
    bleeding: 0,
    laceration: 0,
    burn: 0,
    burnRemainingMs: 0,
    burnTickAccumMs: 0,
    wet: 0,
    freeze: 0,
    sleep: 0,
  };
}

function nextEventId(draft: GameState): string {
  const id = `e${draft.nextEventNum}`;
  draft.nextEventNum += 1;
  return id;
}

function isHeroDamageTarget(
  target: DamageableTarget,
): target is Pick<HeroState, 'hp' | 'armor' | 'statuses'> {
  return 'hp' in target;
}

function isHeroHealTarget(
  target: HealableTarget,
): target is Pick<HeroState, 'hp' | 'maxHp' | 'statuses'> {
  return 'hp' in target;
}

/** Consume armor expiring soonest first, then any permanent armor. */
export function consumeArmor(target: DamageableTarget, requested: number): number {
  const consumed = Math.min(Math.max(0, requested), target.armor);
  target.armor -= consumed;
  if (!isHeroDamageTarget(target) && target.timedArmor && consumed > 0) {
    let remaining = consumed;
    const layers = [...target.timedArmor].sort((a, b) => a.throughTurn - b.throughTurn);
    target.timedArmor = layers.flatMap((layer) => {
      const used = Math.min(layer.amount, remaining);
      remaining -= used;
      return layer.amount > used ? [{ ...layer, amount: layer.amount - used }] : [];
    });
    if (!target.timedArmor.length) delete target.timedArmor;
  }
  return consumed;
}

/**
 * Applies damage to a Hero or Minion taking Laceration amplification and Armor absorption into account.
 * When `opts.piercing` is true, Armor is bypassed completely (e.g. Poison / Bleeding / Laceration).
 */
export function applyDamageWithArmorAndLaceration(
  target: DamageableTarget,
  rawAmount: number,
  opts?: { piercing?: boolean },
): DamageResolutionResult {
  if (rawAmount <= 0) {
    const currentHp = isHeroDamageTarget(target) ? target.hp : target.health;
    return {
      rawAmount: 0,
      lacerationBonus: 0,
      effectiveDamage: 0,
      armorAbsorbed: 0,
      hpDamage: 0,
      remainingArmor: target.armor,
      remainingHp: currentHp,
    };
  }

  const lacerationBonus = Math.max(0, target.statuses.laceration);
  const effectiveDamage = rawAmount + lacerationBonus;
  const piercing = Boolean(opts?.piercing);

  let armorAbsorbed = 0;
  if (!piercing && target.armor > 0) {
    armorAbsorbed = consumeArmor(target, effectiveDamage);
  }

  const hpDamage = effectiveDamage - armorAbsorbed;
  if (isHeroDamageTarget(target)) {
    target.hp -= hpDamage;
    return {
      rawAmount,
      lacerationBonus,
      effectiveDamage,
      armorAbsorbed,
      hpDamage,
      remainingArmor: target.armor,
      remainingHp: target.hp,
    };
  }

  target.health -= hpDamage;
  return {
    rawAmount,
    lacerationBonus,
    effectiveDamage,
    armorAbsorbed,
    hpDamage,
    remainingArmor: target.armor,
    remainingHp: target.health,
  };
}

/**
 * Applies healing to a Hero (strictly capped at maxHp) or Minion (strictly capped at maxHealth),
 * reduced by active Laceration stacks. Only INCREASE_MAX_HP raises maxHp.
 */
export function applyHealingWithLaceration(
  target: HealableTarget,
  rawAmount: number,
): HealResolutionResult {
  if (rawAmount <= 0) {
    const currentHp = isHeroHealTarget(target) ? target.hp : target.health;
    return {
      rawAmount: 0,
      lacerationPenalty: 0,
      healedAmount: 0,
      newHp: currentHp,
    };
  }

  const lacerationPenalty = Math.min(rawAmount, Math.max(0, target.statuses.laceration));
  const effectiveHeal = Math.max(0, rawAmount - lacerationPenalty);

  if (isHeroHealTarget(target)) {
    const prevHp = target.hp;
    target.hp = Math.min(target.maxHp, target.hp + effectiveHeal);
    return {
      rawAmount,
      lacerationPenalty,
      healedAmount: Math.max(0, target.hp - prevHp),
      newHp: target.hp,
    };
  }

  const prevHealth = target.health;
  target.health = Math.min(target.maxHealth, target.health + effectiveHeal);
  return {
    rawAmount,
    lacerationPenalty,
    healedAmount: Math.max(0, target.health - prevHealth),
    newHp: target.health,
  };
}

/**
 * Triggers Bleeding piercing damage when a creature is confirmed as an attacker or blocker.
 */
export function resolveBleedingOnCombatAction(
  draft: GameState,
  minion: MinionInstance,
  events: GameEvent[],
): void {
  if (minion.statuses.bleeding <= 0) {
    return;
  }

  const res = applyDamageWithArmorAndLaceration(minion, minion.statuses.bleeding, {
    piercing: true,
  });

  events.push({
    id: nextEventId(draft),
    type: 'STATUS_TRIGGERED',
    playerId: minion.ownerId,
    target: { kind: 'MINION', instanceId: minion.instanceId },
    status: 'bleeding',
    amount: res.hpDamage,
    remainingHp: res.remainingHp,
  });
}

/**
 * Applies a creature's Combat Wear (e.g. -0/-1, -1/-0, -1/-1) after attacking or blocking,
 * The 1 HP floor prevents wear itself from killing a survivor; it cannot undo lethal damage.
 */
export function resolveCombatWear(
  draft: GameState,
  minion: MinionInstance,
  role: 'ATTACK' | 'BLOCK',
  events: GameEvent[],
): void {
  const wear = minion.combatWear;
  if (!wear || minion.health <= 0) {
    return;
  }

  const triggersBoth = wear.onAttack === undefined && wear.onBlock === undefined;
  const shouldTrigger =
    triggersBoth ||
    (role === 'ATTACK' && Boolean(wear.onAttack)) ||
    (role === 'BLOCK' && Boolean(wear.onBlock));

  if (!shouldTrigger) {
    return;
  }

  minion.attack = Math.max(0, minion.attack + wear.attackDelta);
  minion.health = Math.max(1, minion.health + wear.healthDelta);
  minion.maxHealth = Math.max(1, minion.maxHealth + wear.healthDelta);

  events.push({
    id: nextEventId(draft),
    type: 'COMBAT_WEAR_APPLIED',
    ownerId: minion.ownerId,
    instanceId: minion.instanceId,
    attackDelta: wear.attackDelta,
    healthDelta: wear.healthDelta,
    newAttack: minion.attack,
    newHealth: minion.health,
    newMaxHealth: minion.maxHealth,
  });
}

/**
 * Resolves end-of-turn Poison countdown for `playerId`:
 * - Creatures: decrement poison countdown by 1 (+ any opponent POISON_AMPLIFY Field aura);
 *   when countdown reaches 0, mark creature for immediate lethal destruction & emit POISON_LETHAL.
 * - Hero: deal 1 (+ poisonAmplify) piercing damage and decrement countdown.
 * Returns a Set of creature instanceIds killed by Poison Lethal.
 */
export function resolveEndOfTurnPoison(
  draft: GameState,
  playerId: PlayerId,
  events: GameEvent[],
): Set<string> {
  const player = draft.players[playerId];
  const opponentId: PlayerId = playerId === 'player' ? 'ai' : 'player';
  const opponent = draft.players[opponentId];
  const lethalIds = new Set<string>();

  let poisonAmplify = 0;
  if (opponent.field) {
    const def = findCardDef(opponent.field.cardId);
    if (def?.fieldAura?.kind === 'POISON_AMPLIFY') {
      poisonAmplify += def.fieldAura.amount;
    }
  }

  for (const minion of player.board) {
    if (!minion || minion.statuses.poison <= 0) continue;
    const step = 1 + poisonAmplify;
    minion.statuses.poison = Math.max(0, minion.statuses.poison - step);

    events.push({
      id: nextEventId(draft),
      type: 'STATUS_TRIGGERED',
      playerId,
      target: { kind: 'MINION', instanceId: minion.instanceId },
      status: 'poison',
      amount: step,
      remainingHp: minion.health,
    });

    if (minion.statuses.poison <= 0) {
      lethalIds.add(minion.instanceId);
      events.push({
        id: nextEventId(draft),
        type: 'POISON_LETHAL',
        ownerId: playerId,
        instanceId: minion.instanceId,
        cardId: minion.cardId,
      });
    }
  }

  if (player.hero.statuses.poison > 0) {
    const heroPoisonDmg = 1 + poisonAmplify;
    const res = applyDamageWithArmorAndLaceration(player.hero, heroPoisonDmg, {
      piercing: true,
    });
    player.hero.statuses.poison = Math.max(0, player.hero.statuses.poison - 1);
    events.push({
      id: nextEventId(draft),
      type: 'STATUS_TRIGGERED',
      playerId,
      target: { kind: 'HERO', playerId },
      status: 'poison',
      amount: res.hpDamage,
      remainingHp: res.remainingHp,
    });
  }

  return lethalIds;
}

/**
 * Resolves start-of-turn Laceration and Freeze/Wet triggers for `playerId`:
 * - Laceration: deals `laceration` piercing damage and clears `laceration = 0`.
 * - Freeze/Wet: if `freeze > 0`, deals `wet` damage, decrements `freeze`; on thaw (`freeze === 0`),
 *   deals `wet` damage again and decrements `wet` by 1.
 */
export function resolveStartOfTurnStatuses(
  draft: GameState,
  playerId: PlayerId,
  events: GameEvent[],
): void {
  const player = draft.players[playerId];
  const opponentId: PlayerId = playerId === 'player' ? 'ai' : 'player';

  const processTarget = (
    targetRef: { kind: 'HERO'; playerId: PlayerId } | { kind: 'MINION'; instanceId: string },
    target: DamageableTarget,
  ) => {
    if (target.statuses.laceration > 0) {
      const lacerationDmg = target.statuses.laceration;
      target.statuses.laceration = 0;
      const res = applyDamageWithArmorAndLaceration(target, lacerationDmg, {
        piercing: true,
      });
      draft.stats.damageDealt[opponentId] += res.hpDamage;
      events.push({
        id: nextEventId(draft),
        type: 'STATUS_TRIGGERED',
        playerId,
        target: targetRef,
        status: 'laceration',
        amount: res.hpDamage,
        remainingHp: res.remainingHp,
      });
    }

    if (target.statuses.freeze > 0) {
      if (target.statuses.wet > 0) {
        const res = applyDamageWithArmorAndLaceration(target, target.statuses.wet);
        draft.stats.damageDealt[opponentId] += res.hpDamage;
        events.push({
          id: nextEventId(draft),
          type: 'STATUS_TRIGGERED',
          playerId,
          target: targetRef,
          status: 'wet',
          amount: res.hpDamage,
          remainingHp: res.remainingHp,
        });
      }

      target.statuses.freeze -= 1;

      if (target.statuses.freeze === 0 && target.statuses.wet > 0) {
        const res = applyDamageWithArmorAndLaceration(target, target.statuses.wet);
        draft.stats.damageDealt[opponentId] += res.hpDamage;
        target.statuses.wet = Math.max(0, target.statuses.wet - 1);
        events.push({
          id: nextEventId(draft),
          type: 'STATUS_TRIGGERED',
          playerId,
          target: targetRef,
          status: 'wet',
          amount: res.hpDamage,
          remainingHp: res.remainingHp,
        });
      }
    }
  };

  for (const minion of player.board) {
    if (!minion) continue;
    processTarget({ kind: 'MINION', instanceId: minion.instanceId }, minion);
  }

  processTarget({ kind: 'HERO', playerId }, player.hero);
}

/**
 * Advances Burn real-time timers on `playerId`'s creatures and Hero by `deltaMs`.
 * Every 10,000ms deals Burn stack damage; expires when `burnRemainingMs <= 0`.
 */
export function resolveBurnTick(
  draft: GameState,
  playerId: PlayerId,
  deltaMs: number,
  events: GameEvent[],
): void {
  if (deltaMs <= 0) return;

  const player = draft.players[playerId];
  const opponentId: PlayerId = playerId === 'player' ? 'ai' : 'player';
  const opponent = draft.players[opponentId];

  let burnAmplify = 0;
  if (opponent.field) {
    const def = findCardDef(opponent.field.cardId);
    if (def?.fieldAura?.kind === 'BURN_AMPLIFY') {
      burnAmplify += def.fieldAura.amount;
    }
  }

  const tickTarget = (
    targetRef: { kind: 'HERO'; playerId: PlayerId } | { kind: 'MINION'; instanceId: string },
    target: DamageableTarget,
  ) => {
    if (target.statuses.burn <= 0 || target.statuses.burnRemainingMs <= 0) {
      return;
    }

    const effectiveMs = Math.min(deltaMs, target.statuses.burnRemainingMs);
    target.statuses.burnTickAccumMs += effectiveMs;
    target.statuses.burnRemainingMs -= effectiveMs;

    while (target.statuses.burnTickAccumMs >= BURN_TICK_INTERVAL_MS) {
      target.statuses.burnTickAccumMs -= BURN_TICK_INTERVAL_MS;
      const burnDmg = target.statuses.burn + burnAmplify;
      const res = applyDamageWithArmorAndLaceration(target, burnDmg);
      draft.stats.damageDealt[opponentId] += res.hpDamage;
      events.push({
        id: nextEventId(draft),
        type: 'STATUS_TRIGGERED',
        playerId,
        target: targetRef,
        status: 'burn',
        amount: res.hpDamage,
        remainingHp: res.remainingHp,
      });
    }

    if (target.statuses.burnRemainingMs <= 0) {
      target.statuses.burn = 0;
      target.statuses.burnRemainingMs = 0;
      target.statuses.burnTickAccumMs = 0;
    }
  };

  for (const minion of player.board) {
    if (!minion) continue;
    tickTarget({ kind: 'MINION', instanceId: minion.instanceId }, minion);
  }

  tickTarget({ kind: 'HERO', playerId }, player.hero);
}

/**
 * Returns the active Day/Night crest bonus for a creature based on `state.timeOfDay`.
 */
export function getDayNightCrestBonus(
  state: GameState,
  minion: MinionInstance,
): DayNightCrestBonus {
  const cardDef = findCardDef(minion.cardId);
  const timeOfDay = minion.heldTime && minion.heldTime.throughTurn >= state.turnNumber ? minion.heldTime.timeOfDay : state.timeOfDay;
  if (!cardDef) {
    return {
      attackBonus: 0,
      healthBonus: 0,
      grantKeywords: [],
      drainBonus: 0,
      xDiscount: 0,
    };
  }

  if (timeOfDay === 'DAY' && cardDef.dayBonus) {
    return {
      attackBonus: cardDef.dayBonus.attackBonus ?? 0,
      healthBonus: cardDef.dayBonus.healthBonus ?? 0,
      grantKeywords: [...(cardDef.dayBonus.grantKeywords ?? [])],
      drainBonus: 0,
      xDiscount: 0,
    };
  }

  if (timeOfDay === 'NIGHT' && cardDef.nightBonus) {
    return {
      attackBonus: cardDef.nightBonus.attackBonus ?? 0,
      healthBonus: cardDef.nightBonus.healthBonus ?? 0,
      grantKeywords: [...(cardDef.nightBonus.grantKeywords ?? [])],
      drainBonus: cardDef.nightBonus.drainBonus ?? 0,
      xDiscount: cardDef.nightBonus.xDiscount ?? 0,
    };
  }

  return {
    attackBonus: 0,
    healthBonus: 0,
    grantKeywords: [],
    drainBonus: 0,
    xDiscount: 0,
  };
}
