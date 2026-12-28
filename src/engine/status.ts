import {gbrRedCommandLethal,gbrRedAfterDamage} from './redGbr';
import {recordManorBloodLoss} from './manorBloodContract';
import {healTarget,gainNaturalW7Faith,redirectW7Damage,settleWhiteCovenants,recordCoreWhiteEnemyHeroDamage} from './effects';
import {advancePansaSeeds} from './pansaGrove';
import {emberPactPrevents,emberPactPrice} from './redEmber';
import {bankEdenHealing} from './whiteEden';
import {nextInt as midasRoll} from './rng';
import {getActiveCombatWear, isQueenDamageReduced} from './midasQueen';
import { awakenWhiteDamageCrest, getWhiteZone, preventsWhiteCreatureDamage, storeWhiteHealing, whiteRemielMultiplier } from './whiteTime';
import { findCardDef } from './cardRegistry';
import type { GameEvent } from './events';
import {
  BURN_TICK_INTERVAL_MS,
  BURN_TARGET_TURN_INTERVAL_MS,
  BURN_MAX_TICKS,
  WET_OWNER_TURNS,
  type BurnStack,
  isFrozen,
  type TargetRef,
  type GameState,
  type HeroState,
  type Keyword,
  type MinionInstance,
  type PlayerId,
  type StatusEffects,
} from './types';

export type DamageableTarget =
  | Pick<HeroState, 'hp' | 'armor' | 'statuses'>
  | (Pick<MinionInstance, 'health' | 'armor' | 'statuses' | 'timedArmor' | 'w7PreventDamage' | 'w7LastMomentHeal' | 'w7DamageWard'> & Partial<Pick<MinionInstance,'cardId'|'tapped'>>);

export type HealableTarget =
  | Pick<HeroState, 'hp' | 'maxHp' | 'statuses'>
  | Pick<MinionInstance, 'health' | 'maxHealth' | 'statuses'>;

export interface DamageResolutionResult {
  rawAmount: number;
  lacerationBonus: number;
  effectiveDamage: number;
  armorAbsorbed: number;
  moltenArmorAbsorbed?:number;
  hpDamage: number;
  remainingArmor: number;
  remainingHp: number;
  w7SavedHeal?: number;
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
    vulnerable: 0,
    weakened: 0,
    bloodMark: 0,
    spore: 0,
    moltenArmor: 0,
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
  opts?: { piercing?: boolean; halve?: boolean; cap?:number },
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
  const hedgeMultiplier=!isHeroDamageTarget(target)&&target.cardId==='dec11-grn-king-hedgehog'&&target.tapped?2:1;
  const amplified = hedgeMultiplier * (rawAmount + lacerationBonus) *
    (!isHeroDamageTarget(target) && (target.statuses.vulnerable > 0 || target.statuses.innateVulnerable) ? 2 : 1);
  let effectiveDamage = Math.min(opts?.cap??Infinity,opts?.halve ? Math.floor(amplified / 2) : amplified);
  // W7 protection is one incoming damage event, not permanent armor.
  if (!isHeroDamageTarget(target) && target.w7PreventDamage && effectiveDamage > 0) {
    effectiveDamage = Math.max(0, effectiveDamage - target.w7PreventDamage);
    delete target.w7PreventDamage;
  }
  if(!isHeroDamageTarget(target)&&target.w7DamageWard&&effectiveDamage>0){
    const absorbed=Math.min(effectiveDamage,target.w7DamageWard);
    effectiveDamage-=absorbed;target.w7DamageWard-=absorbed;if(target.w7DamageWard<=0)delete target.w7DamageWard;
  }
  const piercing = Boolean(opts?.piercing);

  let armorAbsorbed = 0;
  if (!piercing && target.armor > 0) {
    armorAbsorbed = consumeArmor(target, effectiveDamage);
  }

  let moltenArmorAbsorbed=0;
  if (!piercing && (target.statuses.moltenArmor??0)>0) {
    const molten = Math.min(target.statuses.moltenArmor!, effectiveDamage-armorAbsorbed);
    target.statuses.moltenArmor! -= molten;
    armorAbsorbed += molten;
    moltenArmorAbsorbed=molten;
  }
  let hpDamage = effectiveDamage - armorAbsorbed;
  if (isHeroDamageTarget(target)) {
    target.hp -= hpDamage;
    return {
      rawAmount,
      lacerationBonus,
      effectiveDamage,
      armorAbsorbed,
      ...(moltenArmorAbsorbed&&{moltenArmorAbsorbed}),
      hpDamage,
      remainingArmor: target.armor,
      remainingHp: target.hp,
    };
  }

  let w7SavedHeal:number|undefined;
  if(target.health>0&&hpDamage>=target.health&&target.w7LastMomentHeal!==undefined){
    hpDamage=target.health-1;
    w7SavedHeal=target.w7LastMomentHeal;
    delete target.w7LastMomentHeal;
  }
  target.health -= hpDamage;
  return {
    ...(w7SavedHeal!==undefined&&{w7SavedHeal}),
    rawAmount,
    lacerationBonus,
    effectiveDamage,
    armorAbsorbed,
    ...(moltenArmorAbsorbed&&{moltenArmorAbsorbed}),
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

export function getBleedingDamage(statuses: StatusEffects): number[] {
  return statuses.bleedingDamage ?? Array.from({ length: statuses.bleeding }, () => 1);
}

export function getWetTurns(statuses: StatusEffects): number[] {
  return statuses.wetTurns ?? Array.from({ length: statuses.wet }, () => WET_OWNER_TURNS);
}

export function getBurnStacks(statuses: StatusEffects, source: PlayerId): BurnStack[] {
  return statuses.burnStacks ?? Array.from({ length: statuses.burn }, () => ({
    sourcePlayerId: source,
    ticksLeft: statuses.burnRemainingMs > 0
      ? Math.min(BURN_MAX_TICKS, Math.max(1, Math.round((statuses.burnRemainingMs + statuses.burnTickAccumMs) / BURN_TICK_INTERVAL_MS)))
      : BURN_MAX_TICKS,
    ownElapsedMs: 0,
    // Legacy HUD progress is normalized to a 10-second interval; its fallback source is the target's opponent.
    opposingElapsedMs: Math.min(BURN_TARGET_TURN_INTERVAL_MS - 1,
      statuses.burnTickAccumMs * BURN_TARGET_TURN_INTERVAL_MS / BURN_TICK_INTERVAL_MS),
  }));
}

export function setBurnStacks(statuses: StatusEffects, stacks: BurnStack[], owner: PlayerId): void {
  statuses.burnStacks = stacks;
  statuses.burn = stacks.length;
  // Existing HUD fields are a summary, not the clock used to resolve ticks.
  const scale = BURN_TICK_INTERVAL_MS / BURN_TARGET_TURN_INTERVAL_MS;
  const progress = (s: BurnStack) => s.sourcePlayerId === owner
    ? Math.max(s.ownElapsedMs * scale, s.opposingElapsedMs)
    : Math.max(s.ownElapsedMs, s.opposingElapsedMs * scale);
  statuses.burnRemainingMs = Math.max(0, ...stacks.map(s =>
    s.ticksLeft * BURN_TICK_INTERVAL_MS - (s.permanent ? 0 : progress(s))));
  statuses.burnTickAccumMs = Math.max(0, ...stacks.map(progress));
}

function other(playerId: PlayerId): PlayerId {
  return playerId === 'player' ? 'ai' : 'player';
}

function dealStatusDamage(
  draft: GameState, owner: PlayerId, target: DamageableTarget, ref: TargetRef,
  status: 'bleeding' | 'laceration' | 'wet' | 'burn', damage: number, events: GameEvent[],
  source = other(owner),
): void {
  if(ref.kind==='HERO'&&status==='burn'&&(target.statuses.moltenArmor??0)>0)return;
  const minion=ref.kind==='MINION'
    ?draft.players[owner].board.find(m=>m?.instanceId===ref.instanceId) : undefined;
  const evangeline=minion?.cardId==='dec13-purple-001';
  const blocked=minion && (preventsWhiteCreatureDamage(draft,minion)||(evangeline&&status==='burn'));

  if(!blocked&&minion)damage=redirectW7Damage(draft,minion,source,undefined,undefined,damage,events,status==='bleeding'||status==='laceration');
  const previousHp=ref.kind==='HERO'?draft.players[owner].hero.hp:0;
  const res = applyDamageWithArmorAndLaceration(target, blocked?0:damage, {
    piercing: status === 'bleeding' || status === 'laceration',
    halve: minion ? isQueenDamageReduced(minion) : false,
  });
  const prevented=minion&&res.hpDamage>0?emberPactPrevents(draft,minion):0;
  if(prevented&&minion){res.hpDamage=Math.max(0,res.hpDamage-prevented);res.remainingHp=1;}
  if(ref.kind==='HERO'){recordManorBloodLoss(draft,owner,Math.min(Math.max(0,previousHp),res.hpDamage),events);recordCoreWhiteEnemyHeroDamage(draft,source,owner,res.hpDamage,events);}
  if (minion) {
    awakenWhiteDamageCrest(draft,minion,res.hpDamage);
  }
  if (source !== owner) {
    draft.stats.damageDealt[source] += res.hpDamage;
    if(res.hpDamage+res.armorAbsorbed>0)settleWhiteCovenants(draft,source,events);
  }
  if(res.moltenArmorAbsorbed)events.push({id:nextEventId(draft),type:'STATUS_REMOVED',sourcePlayerId:source,target:ref,status:'moltenArmor',amount:res.moltenArmorAbsorbed,totalStacks:target.statuses.moltenArmor??0});
  events.push({
    id: nextEventId(draft), type: 'STATUS_TRIGGERED', playerId: owner,
    target: ref, status, amount: res.hpDamage, remainingHp: res.remainingHp,
  });
  if(minion)gbrRedAfterDamage(draft,undefined,minion,ref,res.hpDamage,events,res.hpDamage+res.armorAbsorbed);
  if(prevented&&minion)emberPactPrice(draft,minion,events);
  if(res.w7SavedHeal&&minion)healTarget(draft,owner,'w7-white-007',ref,res.w7SavedHeal,events);
}

/** Scale actual hero healing, not HP reset or max-HP gain. */
export function heroHealingForTurn(draft:GameState,receiver:PlayerId,amount:number):number {
  return (draft.players[receiver].purplePainHealThroughTurn??-1)>=draft.turnNumber ? amount*2 : amount;
}

/** Award once when a creature dies to a batch containing Forest Reclaims Bleeding. */
export function awardForestReclaimLethal(draft: GameState, source: PlayerId, events: GameEvent[]): void {
  const player = draft.players[source];
  const sourceCardId = 'glo-ctl-grn-15';
  player.resources.GREEN += 2;
  events.push({
    id: nextEventId(draft), type: 'RESOURCE_GAINED', playerId: source,
    color: 'GREEN', amount: 2, newTotal: player.resources.GREEN, sourceCardId,
  });
  advancePansaSeeds(draft,source,2,events);
  const field = player.field ? findCardDef(player.field.cardId)?.fieldAura : undefined;
  const amount=whiteRemielMultiplier(draft,source,'HEAL')+(field?.kind==='HEALING_BONUS'?field.amount:0);
  const result = applyHealingWithLaceration(player.hero,heroHealingForTurn(draft,source,amount));
  storeWhiteHealing(draft,result.healedAmount);
  player.coreWhiteFriendlyHeal=(player.coreWhiteFriendlyHeal??0)+result.healedAmount;
  bankEdenHealing(draft,source,sourceCardId,result.healedAmount);
  if (result.healedAmount > 0) {
    events.push({
      id: nextEventId(draft), type: 'HEALING_DONE', sourcePlayerId: source, sourceCardId,
      target: {kind:'HERO',playerId:source}, amount:result.healedAmount,newHp:result.newHp,
    });
    gainNaturalW7Faith(draft,source,'HEAL',true,events);
  }
}

export function consumeBleeding(
  draft: GameState, owner: PlayerId, target: DamageableTarget, ref: TargetRef,
  events: GameEvent[], multiplier = 1, source = other(owner),
): void {
  if (target.statuses.bleeding <= 0) return;
  const damage = getBleedingDamage(target.statuses).reduce((sum, value) => sum + value, 0) * multiplier;
  const eligible = 'health' in target && target.health > 0 && target.statuses.bleedingForestReclaim?.some(Boolean);
  target.statuses.bleeding = 0;
  target.statuses.bleedingDamage = [];
  delete target.statuses.bleedingForestReclaim;
  dealStatusDamage(draft, owner, target, ref, 'bleeding', damage, events, source);
  if (eligible && 'health' in target && target.health <= 0) {
    awardForestReclaimLethal(draft, other(owner), events);
  }
}

export function resolveBleedingOnCombatAction(
  draft: GameState, minion: MinionInstance, events: GameEvent[],
): void {
  consumeBleeding(draft, minion.ownerId, minion, {kind:'MINION',instanceId:minion.instanceId}, events);
}

/** Run one Wet/Freeze tick without advancing unrelated status clocks. */
/** Chance to apply ordinary Freeze to a creature, including resistance level 0. */
export function creatureFreezeChance(statuses: Pick<StatusEffects,'frostResistance'>): number {
  const level = Math.max(0, Math.min(4, Math.floor(statuses.frostResistance ?? 0)));
  return [75, 50, 25, 12, 5][level]!;
}
export function addFrostResistance(statuses:StatusEffects):void {
  statuses.frostResistance=Math.min(4,(statuses.frostResistance??0)+1);
}
export function resolveWetFreezeTick(draft:GameState,owner:PlayerId,target:DamageableTarget,ref:TargetRef,events:GameEvent[]):void {
  const s=target.statuses;
  if (s.freeze > 0) {
    if (!s.freezeHasTriggered) {
      s.freezeHasTriggered = true;
      if (s.wet > 0) {
        const damage = s.wet * 2;
        s.wet = 0;
        s.wetTurns = [];
        dealStatusDamage(draft, owner, target, ref, 'wet', damage, events);
      }
    }
    s.freeze--;
    if (s.freeze === 0) {s.freezeHasTriggered = false;if('health' in target&&target.health>0&&!isFrozen(s))addFrostResistance(s);}
  }
  if (s.wet > 0) {
    s.wetTurns = getWetTurns(s).map(turns => turns - 1).filter(turns => turns > 0);
    s.wet = s.wetTurns.length;
  }
}

export function resolveStatusEndOfTurn(draft: GameState, owner: PlayerId, events: GameEvent[]): void {
  const { hero, board, phasedOut } = draft.players[owner];
  const advanceBurnImmunity = (s: StatusEffects) => {
    if (s.burnImmunityOwnerTurns === 1) delete s.burnImmunityOwnerTurns;
    else if (s.burnImmunityOwnerTurns && s.burnImmunityOwnerTurns > 1) s.burnImmunityOwnerTurns--;
  };
  const resolve = (target: DamageableTarget, ref: TargetRef) => {
    const s = target.statuses;
    advanceBurnImmunity(s);
    resolveWetFreezeTick(draft,owner,target,ref,events);
    if (s.vulnerable > 0) s.vulnerable--;
    if (s.weakened > 0) s.weakened--;
  };
  const heroRef = { kind: 'HERO', playerId: owner } as const;
  consumeBleeding(draft, owner, hero, heroRef, events);
  resolve(hero, heroRef);
  for (const minion of board) if (minion) {
    resolve(minion, {kind:'MINION',instanceId:minion.instanceId});
    if (minion.poisonGrantOwnerTurns === 1) delete minion.poisonGrantOwnerTurns;
    else if (minion.poisonGrantOwnerTurns) minion.poisonGrantOwnerTurns--;
  }
  for (const { minion } of phasedOut) advanceBurnImmunity(minion.statuses);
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
  const wear = getActiveCombatWear(draft,minion);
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

  if(minion.cardId==='dec13-midas-020'){
    const roll=midasRoll(draft.rngState,2);
    draft.rngState=roll.nextState;
    if(roll.value!==0)return;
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
    if (!minion || minion.statuses.poison <= 0 || findCardDef(minion.cardId)?.poisonImmune) continue;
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
    const previousHp=player.hero.hp;
    const res = applyDamageWithArmorAndLaceration(player.hero, heroPoisonDmg, {
      piercing: true,
    });
    recordManorBloodLoss(draft,playerId,Math.min(Math.max(0,previousHp),res.hpDamage),events);
    if(res.hpDamage>0){settleWhiteCovenants(draft,opponentId,events);recordCoreWhiteEnemyHeroDamage(draft,opponentId,playerId,res.hpDamage,events);}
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

/** Legacy explicit Laceration effects on cards retain their normal turn-start trigger.
 * Bleeding's four-stack conversion resolves separately, immediately. */
export function resolveStartOfTurnStatuses(
  draft: GameState, playerId: PlayerId, events: GameEvent[],
): void {
  const player = draft.players[playerId];
  const processTarget = (ref: TargetRef, target: DamageableTarget) => {
    const damage = target.statuses.laceration;
    if (damage <= 0) return;
    target.statuses.laceration = 0;
    dealStatusDamage(draft, playerId, target, ref, 'laceration', damage, events);
  };
  for (const minion of player.board) if (minion) {
    processTarget({kind:'MINION',instanceId:minion.instanceId}, minion);
  }
  processTarget({kind:'HERO',playerId},player.hero);
}

/** Daylight Burn has an independent source. Never overwrite ordinary Burn or its clocks. */
export function syncValerianSunlightBurn(draft:GameState,events?:GameEvent[],one?:MinionInstance):void {
  const candidates=one?[one]:[...draft.players.player.board,...draft.players.ai.board];
  for(const minion of candidates) {
    if(!minion||!['dec12-black-086','manor-v2-005'].includes(minion.cardId))continue;
    const {statuses,ownerId,instanceId}=minion;
    const stacks=getBurnStacks(statuses,other(ownerId));
    const sunCount=stacks.filter(stack=>stack.sunlight).length;
    if(sunCount){
      setBurnStacks(statuses,stacks.filter(stack=>!stack.sunlight),ownerId);
      if(events)events.push({id:nextEventId(draft),type:'STATUS_REMOVED',sourcePlayerId:ownerId,target:{kind:'MINION',instanceId},status:'burn',amount:sunCount,totalStacks:statuses.burn});
    }
  }
}

/** Timed stacks have three shared ticks. Permanent stacks use the same damage
 * cadence without expiring; both preserve independent partial turn clocks. */
export function resolveBurnTick(
  draft: GameState, activeTurn: PlayerId, deltaMs: number, events: GameEvent[],
): void {
  if (deltaMs <= 0) return;
  syncValerianSunlightBurn(draft,events);
  for (const owner of ['player','ai'] as const) {
    const tickTarget = (ref: TargetRef, target: DamageableTarget) => {
      if (target.statuses.burn <= 0) return;
      let elapsed = deltaMs;
      let stacks = getBurnStacks(target.statuses, other(owner)).map(stack => ({...stack}));
      // Step to the next actual tick so independently applied stacks stay in chronological order.
      const clock = (stack: BurnStack) => stack.sourcePlayerId === activeTurn
        ? 'ownElapsedMs' : 'opposingElapsedMs';
      const interval = activeTurn === owner ? BURN_TARGET_TURN_INTERVAL_MS : BURN_TICK_INTERVAL_MS;
      while (elapsed > 0 && stacks.length) {
        const advance = Math.min(elapsed, ...stacks.map(s => interval - s[clock(s)]));
        elapsed -= advance;
        const due = new Map<PlayerId, number>();
        const commandDue=new Set<PlayerId>();
        for (const stack of stacks) {
          const key = clock(stack);
          stack[key] += advance;
          if (stack[key] < interval) continue;
          stack[key] -= interval;
          if (!stack.permanent) stack.ticksLeft--;
          if(stack.gbrRedCommandBurn)commandDue.add(stack.sourcePlayerId);
          due.set(stack.sourcePlayerId, (due.get(stack.sourcePlayerId) ?? 0) + 1);
        }
        stacks = stacks.filter(s => s.ticksLeft > 0);
        for (const [source, damage] of due) {
          const field = draft.players[source].field;
          const aura = field ? findCardDef(field.cardId)?.fieldAura : undefined;
          const bonus = aura?.kind === 'BURN_AMPLIFY' ? aura.amount : 0;
          const dying=ref.kind==='MINION'?draft.players[owner].board.find(m=>m?.instanceId===ref.instanceId):undefined;
          const alive=dying&&dying.health>0;
          dealStatusDamage(draft, owner, target, ref, 'burn', damage + bonus, events, source);
          if(alive&&dying&&dying.health<=0&&commandDue.has(source))gbrRedCommandLethal(draft,events);
        }
      }
      setBurnStacks(target.statuses, stacks, owner);
    };
    const {hero, board} = draft.players[owner];
    for (const minion of board) if (minion) tickTarget({kind:'MINION',instanceId:minion.instanceId},minion);
    tickTarget({kind:'HERO',playerId:owner},hero);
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

  const seesLantern = timeOfDay === 'NIGHT' && state.players[minion.ownerId].board
    .some((neighbor, slot) => !!neighbor && Math.abs(slot-minion.slotIndex) === 1 &&
      findCardDef(neighbor.cardId)?.whiteLightAdjacentAtNight === true);
  if ((timeOfDay === 'DAY' || seesLantern || getWhiteZone(state,minion,'DAYLIGHT')) && cardDef.dayBonus) {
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
