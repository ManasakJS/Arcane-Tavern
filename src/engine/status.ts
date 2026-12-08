import { findCardDef } from './cardRegistry';
import type { GameEvent } from './events';
import type {
  GameState,
  HeroState,
  Keyword,
  MinionInstance,
  PlayerId,
  StatusEffects,
} from './types';

export type DamageableTarget =
  | Pick<HeroState, 'hp' | 'armor' | 'statuses'>
  | Pick<MinionInstance, 'health' | 'armor' | 'statuses'>;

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
  return { poison: 0, bleeding: 0, laceration: 0 };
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

/**
 * Applies damage to a Hero or Minion taking Laceration amplification and Armor absorption into account.
 * When `opts.piercing` is true, Armor is bypassed completely (e.g. Poison / Bleeding).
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
    armorAbsorbed = Math.min(target.armor, effectiveDamage);
    target.armor -= armorAbsorbed;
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
 * Applies healing to a Hero (uncapped) or Minion (capped at maxHealth),
 * reduced by active Laceration stacks.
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
    target.hp += effectiveHeal;
    return {
      rawAmount,
      lacerationPenalty,
      healedAmount: effectiveHeal,
      newHp: target.hp,
    };
  }

  const prevHealth = target.health;
  target.health = Math.min(target.maxHealth, target.health + effectiveHeal);
  return {
    rawAmount,
    lacerationPenalty,
    healedAmount: target.health - prevHealth,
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
 * Applies a creature's Combat Wear (e.g. -0/-1, -1/-0, -1/-1) after attacking or blocking.
 */
export function resolveCombatWear(
  draft: GameState,
  minion: MinionInstance,
  role: 'ATTACK' | 'BLOCK',
  events: GameEvent[],
): void {
  const wear = minion.combatWear;
  if (!wear) {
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
  minion.health += wear.healthDelta;
  minion.maxHealth = Math.max(0, minion.maxHealth + wear.healthDelta);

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
 * Applies end-of-turn Poison piercing damage (ignores Armor, amplified by Laceration
 * and any opponent POISON_AMPLIFY Relics) to the active player's surviving creatures and Hero.
 */
export function resolveEndOfTurnPoison(
  draft: GameState,
  playerId: PlayerId,
  events: GameEvent[],
): void {
  const player = draft.players[playerId];
  const opponentId: PlayerId = playerId === 'player' ? 'ai' : 'player';
  const opponent = draft.players[opponentId];

  let poisonAmplify = 0;
  for (const relic of opponent.relics) {
    if (!relic) continue;
    const def = findCardDef(relic.cardId);
    if (def?.relicAura?.kind === 'POISON_AMPLIFY') {
      poisonAmplify += def.relicAura.amount;
    }
  }

  for (const minion of player.board) {
    if (!minion || minion.statuses.poison <= 0) continue;
    const rawPoison = minion.statuses.poison + poisonAmplify;
    const res = applyDamageWithArmorAndLaceration(minion, rawPoison, { piercing: true });
    events.push({
      id: nextEventId(draft),
      type: 'STATUS_TRIGGERED',
      playerId,
      target: { kind: 'MINION', instanceId: minion.instanceId },
      status: 'poison',
      amount: res.hpDamage,
      remainingHp: res.remainingHp,
    });
  }

  if (player.hero.statuses.poison > 0) {
    const rawPoison = player.hero.statuses.poison + poisonAmplify;
    const res = applyDamageWithArmorAndLaceration(player.hero, rawPoison, { piercing: true });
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
}

/**
 * Returns the active Day/Night crest bonus for a creature based on `state.timeOfDay`.
 */
export function getDayNightCrestBonus(
  state: GameState,
  minion: MinionInstance,
): DayNightCrestBonus {
  const cardDef = findCardDef(minion.cardId);
  if (!cardDef) {
    return {
      attackBonus: 0,
      healthBonus: 0,
      grantKeywords: [],
      drainBonus: 0,
      xDiscount: 0,
    };
  }

  if (state.timeOfDay === 'DAY' && cardDef.dayBonus) {
    return {
      attackBonus: cardDef.dayBonus.attackBonus ?? 0,
      healthBonus: cardDef.dayBonus.healthBonus ?? 0,
      grantKeywords: [...(cardDef.dayBonus.grantKeywords ?? [])],
      drainBonus: 0,
      xDiscount: 0,
    };
  }

  if (state.timeOfDay === 'NIGHT' && cardDef.nightBonus) {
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
