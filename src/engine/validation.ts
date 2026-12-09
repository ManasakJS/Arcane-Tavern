import { getResourceMeta } from '../data/colors';
import { findCardDef, getCardDef } from './cardRegistry';
import { canAffordManaCost } from './mana';
import {
  getBoardMinions,
  getEffectiveCreatureStats,
  getFreeBoardSlots,
} from './positioning';
import {
  MAX_CREATURE_SLOTS,
  type CardDefinition,
  type CardEffect,
  type CardRarity,
  type GameState,
  type Keyword,
  type ManaColor,
  type MinionInstance,
  type PlayerId,
  type TargetRef,
  type TargetRequirement,
} from './types';

export interface PlayCardValidationResult {
  valid: boolean;
  reason?: string;
  requiresTarget: boolean;
}

export interface ActionValidationResult {
  valid: boolean;
  reason?: string;
}

export interface ResourceUpgradeModifiers {
  costDiscount: number;
  bonusAmount: number;
  maxUsesBonus: number;
}

const RARITY_RANK: Record<CardRarity, number> = {
  COMMON: 0,
  RARE: 1,
  EPIC: 2,
  LEGENDARY: 3,
};

/**
 * Returns the opposing player ID.
 */
export function getOpponentId(playerId: PlayerId): PlayerId {
  return playerId === 'player' ? 'ai' : 'player';
}

/**
 * Returns the effective X mana cost after any Night crest X-cost discount.
 */
export function getEffectiveXCost(
  state: Pick<GameState, 'timeOfDay'> | undefined,
  cardDef: CardDefinition,
  xValue: number,
): number {
  const baseX = Math.max(0, xValue);
  if (state?.timeOfDay === 'NIGHT' && cardDef.nightBonus?.xDiscount) {
    return Math.max(0, baseX - cardDef.nightBonus.xDiscount);
  }
  return baseX;
}

/**
 * Returns true if the creature currently has the specified keyword (base, temporary,
 * or positional/Day/Night/Low-HP aura when `state` is supplied).
 * Treats HASTE and CHARGE as equivalent.
 */
export function hasKeyword(
  minion: MinionInstance,
  keyword: Keyword,
  state?: GameState,
): boolean {
  const keywords = state
    ? getEffectiveCreatureStats(state, minion).keywords
    : [...minion.keywords, ...minion.tempKeywords];

  if (keyword === 'HASTE' || keyword === 'CHARGE') {
    return keywords.includes('HASTE') || keywords.includes('CHARGE');
  }
  return keywords.includes(keyword);
}

/**
 * Checks whether two TargetRef values refer to the same entity.
 */
export function isSameTarget(a: TargetRef, b: TargetRef): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === 'HERO' && b.kind === 'HERO') {
    return a.playerId === b.playerId;
  }
  if (a.kind === 'MINION' && b.kind === 'MINION') {
    return a.instanceId === b.instanceId;
  }
  return false;
}

/**
 * Checks whether a candidate target exists within a list of valid TargetRefs.
 */
export function isTargetInList(
  validTargets: readonly TargetRef[],
  target: TargetRef,
): boolean {
  return validTargets.some((candidate) => isSameTarget(candidate, target));
}

function findMinionByInstanceId(
  state: GameState,
  instanceId: string,
): MinionInstance | undefined {
  for (const pid of ['player', 'ai'] as const) {
    const found = state.players[pid].board.find((m) => m?.instanceId === instanceId);
    if (found) return found;
  }
  return undefined;
}

function checkDestroyCaps(
  state: GameState,
  effects: readonly CardEffect[],
  target: TargetRef,
): string | null {
  if (target.kind !== 'MINION') return null;

  const minion = findMinionByInstanceId(state, target.instanceId);
  if (!minion) return 'ไม่พบสิ่งมีชีวิตเป้าหมายบนสนาม';

  const targetDef = findCardDef(minion.cardId);
  const targetRarity: CardRarity = targetDef?.rarity ?? 'COMMON';
  const targetCost = targetDef?.cost ?? 0;

  for (const eff of effects) {
    if (eff.type !== 'DESTROY_MINION') continue;
    if (eff.maxRarity !== undefined && RARITY_RANK[targetRarity] > RARITY_RANK[eff.maxRarity]) {
      return `ไม่สามารถทำลายการ์ดระดับ ${targetRarity} ได้ (จำกัดสูงสุด ${eff.maxRarity})`;
    }
    if (eff.maxCost !== undefined && targetCost > eff.maxCost) {
      return `ไม่สามารถทำลายยูนิตค่าร่าย ${targetCost} ได้ (จำกัดค่าร่ายสูงสุด ${eff.maxCost})`;
    }
  }

  return null;
}

/**
 * Returns a human-readable Thai rejection reason if `target` cannot be targeted by
 * `reqOrCardDef` from `playerId`'s perspective, or `null` when the target is legal.
 */
export function getTargetRejectionReason(
  state: GameState,
  playerId: PlayerId,
  reqOrCardDef: TargetRequirement | CardDefinition,
  target: TargetRef,
): string | null {
  const req: TargetRequirement =
    typeof reqOrCardDef === 'string' ? reqOrCardDef : reqOrCardDef.targetRequirement;
  const cardDef: CardDefinition | undefined =
    typeof reqOrCardDef === 'string' ? undefined : reqOrCardDef;

  if (req === 'NONE') {
    return 'การ์ดนี้ไม่ต้องการเป้าหมาย';
  }

  if (target.kind === 'HERO') {
    if (req === 'ANY_MINION' || req === 'ENEMY_MINION' || req === 'FRIENDLY_MINION') {
      return 'เป้าหมายต้องเป็นสิ่งมีชีวิตบนสนามเท่านั้น';
    }
    if (req === 'ENEMY' && target.playerId === playerId) {
      return 'ไม่สามารถเลือกฮีโร่ฝ่ายตัวเองเป็นเป้าหมายได้';
    }
    return null;
  }

  const minion = findMinionByInstanceId(state, target.instanceId);
  if (!minion) {
    return 'ไม่พบสิ่งมีชีวิตเป้าหมายบนสนาม';
  }

  if ((req === 'ENEMY' || req === 'ENEMY_MINION') && minion.ownerId === playerId) {
    return 'ต้องเลือกสิ่งมีชีวิตฝ่ายศัตรูเท่านั้น';
  }
  if (req === 'FRIENDLY_MINION' && minion.ownerId !== playerId) {
    return 'ต้องเลือกสิ่งมีชีวิตฝ่ายตัวเองเท่านั้น';
  }

  if (cardDef) {
    const capReason = checkDestroyCaps(state, cardDef.effects, target);
    if (capReason) return capReason;
  }

  return null;
}

/**
 * Computes all valid targets for a given TargetRequirement from the perspective of sourcePlayerId.
 */
export function getValidTargetsForRequirement(
  state: GameState,
  sourcePlayerId: PlayerId,
  req: TargetRequirement,
): TargetRef[] {
  if (req === 'NONE') {
    return [];
  }

  const friendly = state.players[sourcePlayerId];
  const opponentId = getOpponentId(sourcePlayerId);
  const enemy = state.players[opponentId];

  const friendlyMinionRefs: TargetRef[] = getBoardMinions(friendly).map((m) => ({
    kind: 'MINION',
    instanceId: m.instanceId,
  }));
  const enemyMinionRefs: TargetRef[] = getBoardMinions(enemy).map((m) => ({
    kind: 'MINION',
    instanceId: m.instanceId,
  }));

  switch (req) {
    case 'ANY':
      return [
        { kind: 'HERO', playerId: opponentId },
        ...enemyMinionRefs,
        { kind: 'HERO', playerId: sourcePlayerId },
        ...friendlyMinionRefs,
      ];
    case 'ANY_MINION':
      return [...enemyMinionRefs, ...friendlyMinionRefs];
    case 'ENEMY':
      return [{ kind: 'HERO', playerId: opponentId }, ...enemyMinionRefs];
    case 'ENEMY_MINION':
      return enemyMinionRefs;
    case 'FRIENDLY_MINION':
      return friendlyMinionRefs;
  }
}

/**
 * Computes all valid targets for a card in the player's hand, enforcing Hard Removal
 * caps (`maxRarity` / `maxCost`) on `DESTROY_MINION`.
 */
export function getValidTargetsForCard(
  state: GameState,
  playerId: PlayerId,
  instanceId: string,
): TargetRef[] {
  const player = state.players[playerId];
  const card = player.hand.find((c) => c.instanceId === instanceId);
  if (!card) {
    return [];
  }
  const cardDef = getCardDef(card.cardId);
  const baseTargets = getValidTargetsForRequirement(
    state,
    playerId,
    cardDef.targetRequirement,
  );
  return baseTargets.filter(
    (t) => getTargetRejectionReason(state, playerId, cardDef, t) === null,
  );
}

/**
 * Validates whether a card in hand can currently be played:
 * - CREATURE, SORCERY, FIELD: controller's MAIN_1 or MAIN_2 only (never MANA_PICK).
 * - INSTANT: controller's MAIN_1 / MAIN_2 OR during COMBAT_TRICKS when player has priority.
 * - Targeted ETB creature with 0 valid targets is still playable as a vanilla body.
 * - FIELD cards replace any existing active Field slot (never blocked by full slot).
 * - Hard removal caps (`maxRarity`/`maxCost`) & Day/Night cooldown are enforced.
 */
export function canPlayCard(
  state: GameState,
  playerId: PlayerId,
  instanceId: string,
  xValue = 0,
  slotIndex?: number,
): PlayCardValidationResult {
  if (state.phase !== 'PLAYING') {
    return { valid: false, reason: 'Match is not in PLAYING phase', requiresTarget: false };
  }

  const player = state.players[playerId];
  const card = player.hand.find((c) => c.instanceId === instanceId);
  if (!card) {
    return { valid: false, reason: 'Card not found in hand', requiresTarget: false };
  }

  const cardDef = getCardDef(card.cardId);
  const validTargets = getValidTargetsForRequirement(
    state,
    playerId,
    cardDef.targetRequirement,
  ).filter((t) => getTargetRejectionReason(state, playerId, cardDef, t) === null);

  const requiresTarget =
    cardDef.targetRequirement === 'NONE'
      ? false
      : cardDef.type === 'CREATURE'
        ? validTargets.length > 0
        : true;

  const isControllerMainStep =
    state.activePlayer === playerId &&
    (state.turnStep === 'MAIN_1' || state.turnStep === 'MAIN_2');

  const isInstantPriorityWindow =
    cardDef.type === 'INSTANT' &&
    state.turnStep === 'COMBAT_TRICKS' &&
    state.combat !== null &&
    state.combat.priorityPlayer === playerId;

  if (!isControllerMainStep && !isInstantPriorityWindow) {
    return {
      valid: false,
      reason:
        cardDef.type === 'INSTANT'
          ? 'Cannot cast Instant without priority'
          : 'Creatures, Sorceries, and Fields can only be played in Main Phase',
      requiresTarget,
    };
  }

  if (!Number.isInteger(xValue) || xValue < 0) {
    return { valid: false, reason: 'Invalid X value', requiresTarget };
  }

  const effectiveX = getEffectiveXCost(state, cardDef, xValue);
  if (!canAffordManaCost(player.manaPool, cardDef.manaCost, effectiveX)) {
    return { valid: false, reason: 'Not enough mana', requiresTarget };
  }

  if (
    cardDef.type !== 'CREATURE' &&
    cardDef.effects.some((e) => e.type === 'SET_TIME_OF_DAY') &&
    state.dayNightShiftCooldownRounds > 0
  ) {
    return {
      valid: false,
      reason: `ยังไม่สามารถเปลี่ยนช่วงเวลากลางวัน/กลางคืนได้ (คูลดาวน์อีก ${state.dayNightShiftCooldownRounds} รอบ)`,
      requiresTarget,
    };
  }

  if (cardDef.type === 'CREATURE') {
    const freeSlots = getFreeBoardSlots(player);
    if (freeSlots.length === 0) {
      return { valid: false, reason: 'Board is full', requiresTarget };
    }
    if (slotIndex !== undefined) {
      if (
        !Number.isInteger(slotIndex) ||
        slotIndex < 0 ||
        slotIndex >= MAX_CREATURE_SLOTS
      ) {
        return { valid: false, reason: 'Invalid creature slot index', requiresTarget };
      }
      if (player.board[slotIndex] !== null) {
        return { valid: false, reason: 'Creature slot is already occupied', requiresTarget };
      }
    }
  }

  if (
    cardDef.type !== 'CREATURE' &&
    cardDef.targetRequirement !== 'NONE' &&
    validTargets.length === 0
  ) {
    return { valid: false, reason: 'No valid targets for spell', requiresTarget: true };
  }

  return { valid: true, requiresTarget };
}

/**
 * Validates whether a creature or Field card on the board can activate its ActivatedAbility.
 */
export function canActivateAbility(
  state: GameState,
  playerId: PlayerId,
  sourceKind: 'MINION' | 'FIELD',
  instanceId: string,
  abilityId: string,
  xValue = 0,
): PlayCardValidationResult {
  if (state.phase !== 'PLAYING') {
    return { valid: false, reason: 'Match is not in PLAYING phase', requiresTarget: false };
  }
  if (state.activePlayer !== playerId) {
    return { valid: false, reason: 'Not your turn', requiresTarget: false };
  }
  if (state.turnStep !== 'MAIN_1' && state.turnStep !== 'MAIN_2') {
    return {
      valid: false,
      reason: 'Abilities can only be activated during Main Phase',
      requiresTarget: false,
    };
  }

  const player = state.players[playerId];
  const minionSource =
    sourceKind === 'MINION'
      ? player.board.find((m) => m?.instanceId === instanceId) ?? undefined
      : undefined;
  const fieldSource =
    sourceKind === 'FIELD' && player.field?.instanceId === instanceId
      ? player.field
      : undefined;
  const source = minionSource ?? fieldSource;

  if (!source) {
    return { valid: false, reason: 'Ability source not found on board', requiresTarget: false };
  }

  const cardDef = findCardDef(source.cardId);
  const ability = cardDef?.activatedAbility;
  if (!cardDef || !ability || ability.id !== abilityId) {
    return { valid: false, reason: 'Activated ability not found on card', requiresTarget: false };
  }

  const validTargets = getValidTargetsForRequirement(
    state,
    playerId,
    ability.targetRequirement,
  ).filter((t) => checkDestroyCaps(state, ability.effects, t) === null);
  const requiresTarget = ability.targetRequirement !== 'NONE';

  if (minionSource && minionSource.statuses.freeze > 0) {
    return {
      valid: false,
      reason: 'สิ่งมีชีวิตถูกแช่แข็ง (Freeze) ไม่สามารถใช้ความสามารถได้',
      requiresTarget,
    };
  }

  if (ability.oncePerTurn && source.activatedUsedThisTurn) {
    return {
      valid: false,
      reason: 'Ability already activated this turn',
      requiresTarget,
    };
  }

  if (ability.tapSelf && source.tapped) {
    return { valid: false, reason: 'Source is tapped', requiresTarget };
  }

  if (
    minionSource &&
    ability.tapSelf &&
    minionSource.summoningSickness &&
    !hasKeyword(minionSource, 'HASTE', state)
  ) {
    return {
      valid: false,
      reason: 'Creature has summoning sickness',
      requiresTarget,
    };
  }

  if (
    ability.effects.some((e) => e.type === 'SET_TIME_OF_DAY') &&
    state.dayNightShiftCooldownRounds > 0
  ) {
    return {
      valid: false,
      reason: `ยังไม่สามารถเปลี่ยนช่วงเวลากลางวัน/กลางคืนได้ (คูลดาวน์อีก ${state.dayNightShiftCooldownRounds} รอบ)`,
      requiresTarget,
    };
  }

  if (!Number.isInteger(xValue) || xValue < 0) {
    return { valid: false, reason: 'Invalid X value', requiresTarget };
  }

  const effectiveX = getEffectiveXCost(state, cardDef, xValue);
  if (!canAffordManaCost(player.manaPool, ability.cost, effectiveX)) {
    return { valid: false, reason: 'Not enough mana', requiresTarget };
  }

  if (requiresTarget && validTargets.length === 0) {
    return { valid: false, reason: 'No valid targets for ability', requiresTarget };
  }

  return { valid: true, requiresTarget };
}

/**
 * Computes active `resourceUpgrade` bonuses from a player's board creatures and Field card.
 */
export function getResourceUpgradeModifiers(
  state: GameState,
  playerId: PlayerId,
  color: ManaColor,
): ResourceUpgradeModifiers {
  const player = state.players[playerId];
  let costDiscount = 0;
  let bonusAmount = 0;
  let maxUsesBonus = 0;

  for (const m of getBoardMinions(player)) {
    const def = findCardDef(m.cardId);
    if (def?.resourceUpgrade?.color === color) {
      costDiscount += def.resourceUpgrade.costDiscount ?? 0;
      bonusAmount += def.resourceUpgrade.bonusAmount ?? 0;
      maxUsesBonus += def.resourceUpgrade.maxUsesBonus ?? 0;
    }
  }

  if (player.field) {
    const fieldDef = findCardDef(player.field.cardId);
    if (fieldDef?.resourceUpgrade?.color === color) {
      costDiscount += fieldDef.resourceUpgrade.costDiscount ?? 0;
      bonusAmount += fieldDef.resourceUpgrade.bonusAmount ?? 0;
      maxUsesBonus += fieldDef.resourceUpgrade.maxUsesBonus ?? 0;
    }
  }

  return { costDiscount, bonusAmount, maxUsesBonus };
}

/**
 * Validates whether `playerId` can activate a Graveyard Resource of `color`.
 */
export function canUseGraveyardResource(
  state: GameState,
  playerId: PlayerId,
  color: ManaColor,
): PlayCardValidationResult & {
  effectiveCost: number;
  effectiveMaxUses: number;
  bonusAmount: number;
} {
  const meta = getResourceMeta(color);
  const mods = getResourceUpgradeModifiers(state, playerId, color);
  const effectiveCost = Math.max(1, meta.cost - mods.costDiscount);
  const effectiveMaxUses = meta.maxUsesPerTurn + mods.maxUsesBonus;
  const requiresTarget = meta.targetRequirement !== 'NONE';

  if (state.phase !== 'PLAYING') {
    return {
      valid: false,
      reason: 'Match is not in PLAYING phase',
      requiresTarget,
      effectiveCost,
      effectiveMaxUses,
      bonusAmount: mods.bonusAmount,
    };
  }
  if (state.activePlayer !== playerId) {
    return {
      valid: false,
      reason: 'Not your turn',
      requiresTarget,
      effectiveCost,
      effectiveMaxUses,
      bonusAmount: mods.bonusAmount,
    };
  }
  if (state.turnStep !== 'MAIN_1' && state.turnStep !== 'MAIN_2') {
    return {
      valid: false,
      reason: 'Resources can only be used during Main Phase',
      requiresTarget,
      effectiveCost,
      effectiveMaxUses,
      bonusAmount: mods.bonusAmount,
    };
  }

  const player = state.players[playerId];
  const uses = player.resourceUsesThisTurn[color] ?? 0;
  if (uses >= effectiveMaxUses) {
    return {
      valid: false,
      reason: `ใช้ทรัพยากร ${meta.name} ครบจำนวนต่อเทิร์นแล้ว`,
      requiresTarget,
      effectiveCost,
      effectiveMaxUses,
      bonusAmount: mods.bonusAmount,
    };
  }

  const available = player.resources[color] ?? 0;
  if (available < effectiveCost) {
    return {
      valid: false,
      reason: `ทรัพยากร ${meta.name} ไม่เพียงพอ (ต้องการ ${effectiveCost})`,
      requiresTarget,
      effectiveCost,
      effectiveMaxUses,
      bonusAmount: mods.bonusAmount,
    };
  }

  if (requiresTarget) {
    const validTargets = getValidTargetsForRequirement(
      state,
      playerId,
      meta.targetRequirement,
    );
    if (validTargets.length === 0) {
      return {
        valid: false,
        reason: 'ไม่มีเป้าหมายที่ถูกต้องสำหรับทรัพยากรนี้',
        requiresTarget,
        effectiveCost,
        effectiveMaxUses,
        bonusAmount: mods.bonusAmount,
      };
    }
  }

  return {
    valid: true,
    requiresTarget,
    effectiveCost,
    effectiveMaxUses,
    bonusAmount: mods.bonusAmount,
  };
}

/**
 * Returns true if the player has at least one playable INSTANT in hand right now.
 */
export function hasPlayableInstant(state: GameState, playerId: PlayerId): boolean {
  if (state.phase !== 'PLAYING') {
    return false;
  }

  const player = state.players[playerId];
  for (const card of player.hand) {
    const def = getCardDef(card.cardId);
    if (def.type !== 'INSTANT') continue;
    if (!canAffordManaCost(player.manaPool, def.manaCost, 0)) continue;
    if (def.targetRequirement !== 'NONE') {
      const targets = getValidTargetsForRequirement(
        state,
        playerId,
        def.targetRequirement,
      ).filter((t) => getTargetRejectionReason(state, playerId, def, t) === null);
      if (targets.length === 0) continue;
    }
    return true;
  }
  return false;
}

/**
 * Validates whether a creature on the active player's board can declare an attack
 * (during MAIN_1 to enter combat, or during DECLARE_ATTACKERS).
 */
export function canAttackCreature(
  state: GameState,
  playerId: PlayerId,
  instanceId: string,
): ActionValidationResult {
  if (state.phase !== 'PLAYING') {
    return { valid: false, reason: 'Match is not in PLAYING phase' };
  }
  if (state.activePlayer !== playerId) {
    return { valid: false, reason: 'Not your turn' };
  }
  if (state.turnStep !== 'MAIN_1' && state.turnStep !== 'DECLARE_ATTACKERS') {
    return { valid: false, reason: 'Can only attack during Main 1 or Declare Attackers step' };
  }

  const minion = getBoardMinions(state.players[playerId]).find(
    (m) => m.instanceId === instanceId,
  );
  if (!minion) {
    return { valid: false, reason: 'Creature not found on board' };
  }
  if (hasKeyword(minion, 'WALL', state)) {
    return {
      valid: false,
      reason: 'ยูนิตที่มีคีย์เวิร์ดกำแพง (Wall) ไม่สามารถโจมตีได้',
    };
  }
  if (minion.statuses.freeze > 0) {
    return {
      valid: false,
      reason: 'ยูนิตถูกแช่แข็ง (Freeze) ไม่สามารถโจมตีได้',
    };
  }
  if (minion.statuses.sleep > 0) {
    return {
      valid: false,
      reason: 'ยูนิตกำลังหลับ (Sleep) จากการเปลี่ยนกลางวัน/กลางคืน ไม่สามารถโจมตีได้',
    };
  }
  if (minion.tapped) {
    return { valid: false, reason: 'Tapped creature cannot attack' };
  }
  if (minion.summoningSickness && !hasKeyword(minion, 'HASTE', state)) {
    return { valid: false, reason: 'Creature has summoning sickness' };
  }

  return { valid: true };
}

/**
 * Returns true if `blocker` can legally block `attacker` under Flying/Reach/Tapped/Freeze rules.
 * Note: WALL and Sleep creatures CAN still block!
 */
export function canBlockAttacker(
  blocker: MinionInstance,
  attacker: MinionInstance,
  state?: GameState,
): boolean {
  if (blocker.tapped || blocker.statuses.freeze > 0) {
    return false;
  }
  if (hasKeyword(attacker, 'FLYING', state)) {
    return hasKeyword(blocker, 'FLYING', state) || hasKeyword(blocker, 'REACH', state);
  }
  return true;
}

/**
 * Returns all attackers in `state.combat.attackers` that `blockerInstanceId` can legally block.
 */
export function getValidBlockTargets(
  state: GameState,
  blockerInstanceId: string,
): TargetRef[] {
  if (state.phase !== 'PLAYING' || state.turnStep !== 'DECLARE_BLOCKERS' || !state.combat) {
    return [];
  }

  const defender = state.players[state.combat.defendingPlayer];
  const attackerPlayer = state.players[state.combat.attackingPlayer];
  const blocker = getBoardMinions(defender).find(
    (m) => m.instanceId === blockerInstanceId,
  );
  if (!blocker || blocker.tapped || blocker.statuses.freeze > 0) {
    return [];
  }

  const targets: TargetRef[] = [];
  for (const attackerId of state.combat.attackers) {
    const attacker = getBoardMinions(attackerPlayer).find(
      (m) => m.instanceId === attackerId,
    );
    if (attacker && canBlockAttacker(blocker, attacker, state)) {
      targets.push({ kind: 'MINION', instanceId: attacker.instanceId });
    }
  }
  return targets;
}
