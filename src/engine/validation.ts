import { findCardDef, getCardDef } from './cardRegistry';
import { canAffordManaCost } from './mana';
import {
  getBoardMinions,
  getEffectiveCreatureStats,
  getFreeBoardSlots,
  getFreeRelicSlots,
} from './positioning';
import {
  MAX_CREATURE_SLOTS,
  MAX_RELIC_SLOTS,
  type CardDefinition,
  type GameState,
  type Keyword,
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
 * or positional/Day/Night aura when `state` is supplied).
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
 * Computes all valid targets for a card in the player's hand.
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
  return getValidTargetsForRequirement(state, playerId, cardDef.targetRequirement);
}

/**
 * Validates whether a card in hand can currently be played, respecting MTG v2 timing & slot rules:
 * - CREATURE, SORCERY, RELIC: controller's MAIN_1 or MAIN_2 only (never MANA_PICK).
 * - INSTANT: controller's MAIN_1 / MAIN_2 OR during COMBAT_TRICKS when player has priority.
 * - Targeted ETB creature with 0 valid targets is still playable as a vanilla body.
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
  );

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
          : 'Creatures, Sorceries, and Relics can only be played in Main Phase',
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

  if (cardDef.type === 'RELIC') {
    const freeRelicSlots = getFreeRelicSlots(player);
    if (freeRelicSlots.length === 0) {
      return { valid: false, reason: 'Relic slots are full', requiresTarget };
    }
    if (slotIndex !== undefined) {
      if (
        !Number.isInteger(slotIndex) ||
        slotIndex < 0 ||
        slotIndex >= MAX_RELIC_SLOTS
      ) {
        return { valid: false, reason: 'Invalid relic slot index', requiresTarget };
      }
      if (player.relics[slotIndex] !== null) {
        return { valid: false, reason: 'Relic slot is already occupied', requiresTarget };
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
 * Validates whether a creature or relic on the board can activate its ActivatedAbility.
 */
export function canActivateAbility(
  state: GameState,
  playerId: PlayerId,
  sourceKind: 'MINION' | 'RELIC',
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
  const relicSource =
    sourceKind === 'RELIC'
      ? player.relics.find((r) => r?.instanceId === instanceId) ?? undefined
      : undefined;
  const source = minionSource ?? relicSource;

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
  );
  const requiresTarget = ability.targetRequirement !== 'NONE';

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
      const targets = getValidTargetsForRequirement(state, playerId, def.targetRequirement);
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
  if (minion.tapped) {
    return { valid: false, reason: 'Tapped creature cannot attack' };
  }
  if (minion.summoningSickness && !hasKeyword(minion, 'HASTE', state)) {
    return { valid: false, reason: 'Creature has summoning sickness' };
  }

  return { valid: true };
}

/**
 * Returns true if `blocker` can legally block `attacker` under MTG Flying/Reach/Tapped rules.
 */
export function canBlockAttacker(
  blocker: MinionInstance,
  attacker: MinionInstance,
  state?: GameState,
): boolean {
  if (blocker.tapped) {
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
  if (!blocker || blocker.tapped) {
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
