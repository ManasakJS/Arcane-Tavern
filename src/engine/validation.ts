import { getHeroClassDef } from '../data/heroes';
import { getCardDef } from './cardRegistry';
import {
  MAX_BOARD_SIZE,
  type GameState,
  type PlayerId,
  type PlayerState,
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
 * Returns true if the given player controls at least one minion with TAUNT.
 */
export function hasTaunt(player: PlayerState): boolean {
  return player.board.some((minion) => minion.keywords.includes('TAUNT'));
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
export function isTargetInList(validTargets: readonly TargetRef[], target: TargetRef): boolean {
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

  const friendlyMinionRefs: TargetRef[] = friendly.board.map((m) => ({
    kind: 'MINION',
    instanceId: m.instanceId,
  }));
  const enemyMinionRefs: TargetRef[] = enemy.board.map((m) => ({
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
 * Computes all valid targets for the player's class Hero Power.
 */
export function getValidTargetsForHeroPower(state: GameState, playerId: PlayerId): TargetRef[] {
  const heroClass = state.players[playerId].hero.heroClass;
  const targetReq = getHeroClassDef(heroClass).heroPower.targetRequirement;
  return getValidTargetsForRequirement(state, playerId, targetReq);
}

/**
 * Computes all legal attack targets for an attacking minion, enforcing TAUNT.
 * If the enemy controls >= 1 TAUNT minion, ONLY enemy TAUNT minions are returned.
 */
export function getValidAttackTargets(state: GameState, attackerInstanceId: string): TargetRef[] {
  let ownerId: PlayerId | null = null;
  if (state.players.player.board.some((m) => m.instanceId === attackerInstanceId)) {
    ownerId = 'player';
  } else if (state.players.ai.board.some((m) => m.instanceId === attackerInstanceId)) {
    ownerId = 'ai';
  }

  if (!ownerId) {
    return [];
  }

  const attackCheck = canMinionAttack(state, ownerId, attackerInstanceId);
  if (!attackCheck.valid) {
    return [];
  }

  const opponentId = getOpponentId(ownerId);
  const opponent = state.players[opponentId];
  const tauntMinions = opponent.board.filter((m) => m.keywords.includes('TAUNT'));

  if (tauntMinions.length > 0) {
    return tauntMinions.map((m) => ({
      kind: 'MINION',
      instanceId: m.instanceId,
    }));
  }

  return [
    { kind: 'HERO', playerId: opponentId },
    ...opponent.board.map(
      (m): TargetRef => ({
        kind: 'MINION',
        instanceId: m.instanceId,
      }),
    ),
  ];
}

/**
 * Validates whether a card in hand can currently be played.
 * Enforces Hearthstone Battlecry rule: targeted Battlecry minions with 0 valid targets
 * are still playable as vanilla bodies (valid: true, requiresTarget: false).
 */
export function canPlayCard(
  state: GameState,
  playerId: PlayerId,
  instanceId: string,
): PlayCardValidationResult {
  if (state.phase !== 'PLAYING') {
    return { valid: false, reason: 'Match is not in PLAYING phase', requiresTarget: false };
  }
  if (state.activePlayer !== playerId) {
    return { valid: false, reason: 'Not your turn', requiresTarget: false };
  }

  const player = state.players[playerId];
  const card = player.hand.find((c) => c.instanceId === instanceId);
  if (!card) {
    return { valid: false, reason: 'Card not found in hand', requiresTarget: false };
  }

  const cardDef = getCardDef(card.cardId);
  const validTargets = getValidTargetsForRequirement(state, playerId, cardDef.targetRequirement);

  const requiresTarget =
    cardDef.targetRequirement === 'NONE'
      ? false
      : cardDef.type === 'MINION'
        ? validTargets.length > 0
        : true;

  if (player.mana < cardDef.cost) {
    return { valid: false, reason: 'Not enough mana', requiresTarget };
  }

  if (cardDef.type === 'MINION' && player.board.length >= MAX_BOARD_SIZE) {
    return { valid: false, reason: 'Board is full', requiresTarget };
  }

  if (cardDef.type === 'SPELL' && cardDef.targetRequirement !== 'NONE' && validTargets.length === 0) {
    return { valid: false, reason: 'No valid targets for spell', requiresTarget: true };
  }

  return { valid: true, requiresTarget };
}

/**
 * Validates whether a player can activate their Hero Power.
 */
export function canUseHeroPower(state: GameState, playerId: PlayerId): ActionValidationResult {
  if (state.phase !== 'PLAYING') {
    return { valid: false, reason: 'Match is not in PLAYING phase' };
  }
  if (state.activePlayer !== playerId) {
    return { valid: false, reason: 'Not your turn' };
  }

  const player = state.players[playerId];
  const heroPowerCost = getHeroClassDef(player.hero.heroClass).heroPower.cost;

  if (player.hero.heroPowerUsed) {
    return { valid: false, reason: 'Hero Power already used this turn' };
  }
  if (player.mana < heroPowerCost) {
    return { valid: false, reason: 'Not enough mana for Hero Power' };
  }

  return { valid: true };
}

/**
 * Validates whether a minion on the player's board can declare an attack.
 */
export function canMinionAttack(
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

  const player = state.players[playerId];
  const minion = player.board.find((m) => m.instanceId === instanceId);
  if (!minion) {
    return { valid: false, reason: 'Minion not found on board' };
  }
  if (minion.attack <= 0) {
    return { valid: false, reason: 'Minion has 0 attack' };
  }
  if (minion.summoningSickness) {
    return { valid: false, reason: 'Minion has summoning sickness' };
  }
  if (!minion.canAttack || minion.attacksThisTurn >= 1) {
    return { valid: false, reason: 'Minion cannot attack again this turn' };
  }

  return { valid: true };
}
