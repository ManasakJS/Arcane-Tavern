import {
  allocEventId,
  applyDamage,
  checkHeroDeath,
  cloneGameState,
  findMinionOnBoard,
  healTarget,
  resolveDeaths,
  setCreatureTapped,
} from './effects';
import type { GameEvent } from './events';
import type { GameAction, GameState, MinionInstance, PlayerId, TargetRef } from './types';
import {
  canAttackCreature,
  canBlockAttacker,
  getOpponentId,
  hasKeyword,
  hasPlayableInstant,
} from './validation';

function hasAnyFirstStrikeInCombat(state: GameState): boolean {
  if (!state.combat) return false;
  const attackerBoard = state.players[state.combat.attackingPlayer].board;
  const defenderBoard = state.players[state.combat.defendingPlayer].board;

  for (const attId of state.combat.attackers) {
    const att = attackerBoard.find((m) => m.instanceId === attId);
    if (att && hasKeyword(att, 'FIRST_STRIKE')) return true;

    const blockerIds = state.combat.blockers[attId] ?? [];
    for (const blkId of blockerIds) {
      const blk = defenderBoard.find((m) => m.instanceId === blkId);
      if (blk && hasKeyword(blk, 'FIRST_STRIKE')) return true;
    }
  }
  return false;
}

function resolveStrikeStep(
  draft: GameState,
  step: 'FIRST_STRIKE' | 'REGULAR',
  dealtIds: Set<string>,
  events: GameEvent[],
): void {
  if (!draft.combat || draft.phase === 'GAME_OVER') return;

  const { attackingPlayer, defendingPlayer, attackers, blockers, blockedSnapshot } = draft.combat;
  const attBoard = draft.players[attackingPlayer].board;
  const defBoard = draft.players[defendingPlayer].board;

  // Snapshot surviving attackers and their surviving blockers before damage mutates anything
  const strikingAttackers: Array<{
    att: MinionInstance;
    power: number;
    survivingBlockers: MinionInstance[];
    wasBlocked: boolean;
  }> = [];

  const strikingBlockers: Array<{
    blk: MinionInstance;
    power: number;
    att: MinionInstance;
  }> = [];

  for (const attId of attackers) {
    const att = attBoard.find((m) => m.instanceId === attId);
    if (!att) continue;

    const blkIds = blockers[attId] ?? [];
    const survivingBlockers = blkIds
      .map((id) => defBoard.find((m) => m.instanceId === id))
      .filter((m): m is MinionInstance => m !== undefined);

    const attStrikesNow =
      !dealtIds.has(att.instanceId) &&
      (step === 'REGULAR' || hasKeyword(att, 'FIRST_STRIKE'));

    if (attStrikesNow) {
      strikingAttackers.push({
        att,
        power: att.attack,
        survivingBlockers,
        wasBlocked: Boolean(blockedSnapshot[attId]),
      });
    }

    for (const blk of survivingBlockers) {
      const blkStrikesNow =
        !dealtIds.has(blk.instanceId) &&
        (step === 'REGULAR' || hasKeyword(blk, 'FIRST_STRIKE'));
      if (blkStrikesNow) {
        strikingBlockers.push({ blk, power: blk.attack, att });
      }
    }
  }

  const deathtouchMarked = new Set<string>();
  const lifelinkGain: Record<PlayerId, number> = { player: 0, ai: 0 };

  // 1. Attackers deal combat damage
  for (const { att, power, survivingBlockers, wasBlocked } of strikingAttackers) {
    dealtIds.add(att.instanceId);
    if (power <= 0) continue;

    const hasDeathtouch = hasKeyword(att, 'DEATHTOUCH');
    const hasTrample = hasKeyword(att, 'TRAMPLE');
    const hasLifelink = hasKeyword(att, 'LIFELINK');

    if (!wasBlocked) {
      const heroTarget: TargetRef = { kind: 'HERO', playerId: defendingPlayer };
      events.push({
        id: allocEventId(draft),
        type: 'COMBAT_STRIKE',
        step,
        attackerInstanceId: att.instanceId,
        target: heroTarget,
        amount: power,
      });
      applyDamage(draft, attackingPlayer, att.instanceId, att.cardId, heroTarget, power, events);
      if (hasLifelink) {
        lifelinkGain[attackingPlayer] += power;
      }
      continue;
    }

    if (survivingBlockers.length === 0) {
      if (hasTrample) {
        const heroTarget: TargetRef = { kind: 'HERO', playerId: defendingPlayer };
        events.push({
          id: allocEventId(draft),
          type: 'COMBAT_STRIKE',
          step,
          attackerInstanceId: att.instanceId,
          target: heroTarget,
          amount: power,
          isTrampleOverflow: true,
        });
        applyDamage(
          draft,
          attackingPlayer,
          att.instanceId,
          att.cardId,
          heroTarget,
          power,
          events,
        );
        if (hasLifelink) {
          lifelinkGain[attackingPlayer] += power;
        }
      }
      continue;
    }

    let remaining = power;
    for (let i = 0; i < survivingBlockers.length; i++) {
      if (remaining <= 0) break;
      const blk = survivingBlockers[i];
      const lethal = hasDeathtouch ? 1 : Math.max(0, blk.health);
      const isLast = i === survivingBlockers.length - 1;
      const assigned = isLast && !hasTrample ? remaining : Math.min(remaining, lethal);

      if (assigned > 0) {
        const blkTarget: TargetRef = { kind: 'MINION', instanceId: blk.instanceId };
        events.push({
          id: allocEventId(draft),
          type: 'COMBAT_STRIKE',
          step,
          attackerInstanceId: att.instanceId,
          target: blkTarget,
          amount: assigned,
        });
        applyDamage(
          draft,
          attackingPlayer,
          att.instanceId,
          att.cardId,
          blkTarget,
          assigned,
          events,
        );
        if (hasDeathtouch) {
          deathtouchMarked.add(blk.instanceId);
        }
        if (hasLifelink) {
          lifelinkGain[attackingPlayer] += assigned;
        }
        remaining -= assigned;
      }
    }

    if (remaining > 0 && hasTrample) {
      const heroTarget: TargetRef = { kind: 'HERO', playerId: defendingPlayer };
      events.push({
        id: allocEventId(draft),
        type: 'COMBAT_STRIKE',
        step,
        attackerInstanceId: att.instanceId,
        target: heroTarget,
        amount: remaining,
        isTrampleOverflow: true,
      });
      applyDamage(
        draft,
        attackingPlayer,
        att.instanceId,
        att.cardId,
        heroTarget,
        remaining,
        events,
      );
      if (hasLifelink) {
        lifelinkGain[attackingPlayer] += remaining;
      }
    }
  }

  // 2. Blockers deal combat damage simultaneously
  for (const { blk, power, att } of strikingBlockers) {
    dealtIds.add(blk.instanceId);
    if (power <= 0) continue;

    const attTarget: TargetRef = { kind: 'MINION', instanceId: att.instanceId };
    events.push({
      id: allocEventId(draft),
      type: 'COMBAT_STRIKE',
      step,
      attackerInstanceId: blk.instanceId,
      target: attTarget,
      amount: power,
    });
    applyDamage(
      draft,
      defendingPlayer,
      blk.instanceId,
      blk.cardId,
      attTarget,
      power,
      events,
    );

    if (hasKeyword(blk, 'DEATHTOUCH')) {
      deathtouchMarked.add(att.instanceId);
    }
    if (hasKeyword(blk, 'LIFELINK')) {
      lifelinkGain[defendingPlayer] += power;
    }
  }

  // 3. Apply Lifelink healing before state-based death sweep
  for (const pid of ['player', 'ai'] as const) {
    if (lifelinkGain[pid] > 0) {
      healTarget(draft, pid, undefined, { kind: 'HERO', playerId: pid }, lifelinkGain[pid], events);
    }
  }

  resolveDeaths(draft, events, deathtouchMarked);
  checkHeroDeath(draft, events);
}

/**
 * Resolves MTG combat damage across First Strike and Regular Strike steps, then transitions to MAIN_2.
 */
export function resolveCombatDamage(draft: GameState, events: GameEvent[]): void {
  if (!draft.combat || draft.phase === 'GAME_OVER') return;

  const fromStep = draft.turnStep;
  const dealtIds = new Set<string>();

  if (hasAnyFirstStrikeInCombat(draft)) {
    resolveStrikeStep(draft, 'FIRST_STRIKE', dealtIds, events);
  }

  if (draft.phase === 'PLAYING') {
    resolveStrikeStep(draft, 'REGULAR', dealtIds, events);
  }

  if (draft.phase === 'PLAYING') {
    const activePlayer = draft.activePlayer;
    draft.combat = null;
    draft.turnStep = 'MAIN_2';
    events.push({
      id: allocEventId(draft),
      type: 'PHASE_CHANGED',
      turnNumber: draft.turnNumber,
      from: fromStep,
      to: 'MAIN_2',
      priorityPlayer: activePlayer,
    });
  }
}

/**
 * Advances Combat Tricks priority after an Instant is cast during COMBAT_TRICKS,
 * auto-skipping or resolving combat damage if neither player can cast further Instants.
 */
export function advanceCombatTricksAfterInstant(
  draft: GameState,
  casterId: PlayerId,
  events: GameEvent[],
): void {
  if (draft.phase !== 'PLAYING' || draft.turnStep !== 'COMBAT_TRICKS' || !draft.combat) {
    return;
  }

  const otherPlayer = getOpponentId(casterId);
  const otherCanCast = hasPlayableInstant(draft, otherPlayer);
  const casterCanCast = hasPlayableInstant(draft, casterId);

  draft.combat.tricksPassedBy = [];

  if (otherCanCast) {
    draft.combat.priorityPlayer = otherPlayer;
    events.push({
      id: allocEventId(draft),
      type: 'PHASE_CHANGED',
      turnNumber: draft.turnNumber,
      from: 'COMBAT_TRICKS',
      to: 'COMBAT_TRICKS',
      priorityPlayer: otherPlayer,
    });
    return;
  }

  if (casterCanCast) {
    draft.combat.tricksPassedBy = [otherPlayer];
    draft.combat.priorityPlayer = casterId;
    return;
  }

  resolveCombatDamage(draft, events);
}

export function handleEnterCombat(
  state: GameState,
  action: Extract<GameAction, { type: 'ENTER_COMBAT' }>,
): { state: GameState; events: GameEvent[] } {
  if (state.phase !== 'PLAYING') {
    throw new Error(`Cannot enter combat during phase "${state.phase}"`);
  }
  if (state.activePlayer !== action.playerId) {
    throw new Error(`Cannot enter combat on "${state.activePlayer}" turn`);
  }
  if (state.turnStep !== 'MAIN_1') {
    throw new Error(`Cannot enter combat from turnStep "${state.turnStep}"`);
  }

  const draft = cloneGameState(state);
  const events: GameEvent[] = [];
  const defendingPlayer = getOpponentId(action.playerId);

  draft.turnStep = 'DECLARE_ATTACKERS';
  draft.combat = {
    attackingPlayer: action.playerId,
    defendingPlayer,
    attackers: [],
    blockers: {},
    blockedSnapshot: {},
    priorityPlayer: action.playerId,
    tricksPassedBy: [],
  };

  events.push({
    id: allocEventId(draft),
    type: 'PHASE_CHANGED',
    turnNumber: draft.turnNumber,
    from: 'MAIN_1',
    to: 'DECLARE_ATTACKERS',
    priorityPlayer: action.playerId,
  });

  return { state: draft, events };
}

export function handleToggleAttacker(
  state: GameState,
  action: Extract<GameAction, { type: 'TOGGLE_ATTACKER' }>,
): { state: GameState; events: GameEvent[] } {
  if (state.phase !== 'PLAYING' || state.turnStep !== 'DECLARE_ATTACKERS' || !state.combat) {
    throw new Error('Can only toggle attackers during DECLARE_ATTACKERS step');
  }
  if (state.activePlayer !== action.playerId) {
    throw new Error('Not your turn to declare attackers');
  }

  const draft = cloneGameState(state);
  const existingIdx = draft.combat!.attackers.indexOf(action.instanceId);

  if (existingIdx !== -1) {
    draft.combat!.attackers.splice(existingIdx, 1);
    delete draft.combat!.blockers[action.instanceId];
  } else {
    const check = canAttackCreature(state, action.playerId, action.instanceId);
    if (!check.valid) {
      throw new Error(check.reason ?? 'Creature cannot attack');
    }
    draft.combat!.attackers.push(action.instanceId);
    draft.combat!.blockers[action.instanceId] = [];
  }

  return { state: draft, events: [] };
}

export function handleConfirmAttackers(
  state: GameState,
  action: Extract<GameAction, { type: 'CONFIRM_ATTACKERS' }>,
): { state: GameState; events: GameEvent[] } {
  if (state.phase !== 'PLAYING' || state.turnStep !== 'DECLARE_ATTACKERS' || !state.combat) {
    throw new Error('Can only confirm attackers during DECLARE_ATTACKERS step');
  }
  if (state.activePlayer !== action.playerId) {
    throw new Error('Not your turn to confirm attackers');
  }

  const rawIds = action.attackerInstanceIds ?? state.combat.attackers;
  const attackerIds: string[] = [];
  const seen = new Set<string>();

  for (const id of rawIds) {
    if (seen.has(id)) {
      throw new Error(`Duplicate attacker instanceId: "${id}"`);
    }
    const check = canAttackCreature(state, action.playerId, id);
    if (!check.valid) {
      throw new Error(check.reason ?? `Creature "${id}" cannot attack`);
    }
    seen.add(id);
    attackerIds.push(id);
  }

  const draft = cloneGameState(state);
  const events: GameEvent[] = [];

  events.push({
    id: allocEventId(draft),
    type: 'ATTACKERS_CONFIRMED',
    attackingPlayer: action.playerId,
    attackerInstanceIds: [...attackerIds],
  });

  if (attackerIds.length === 0) {
    draft.combat = null;
    draft.turnStep = 'MAIN_2';
    events.push({
      id: allocEventId(draft),
      type: 'PHASE_CHANGED',
      turnNumber: draft.turnNumber,
      from: 'DECLARE_ATTACKERS',
      to: 'MAIN_2',
      priorityPlayer: action.playerId,
    });
    return { state: draft, events };
  }

  const defendingPlayer = getOpponentId(action.playerId);
  draft.combat!.attackers = [...attackerIds];
  draft.combat!.blockers = {};

  for (const id of attackerIds) {
    draft.combat!.blockers[id] = [];
    const found = findMinionOnBoard(draft, id)!;
    if (!hasKeyword(found.minion, 'VIGILANCE')) {
      setCreatureTapped(draft, action.playerId, found.minion, true, events);
    }
  }

  draft.turnStep = 'DECLARE_BLOCKERS';
  draft.combat!.priorityPlayer = defendingPlayer;

  events.push({
    id: allocEventId(draft),
    type: 'PHASE_CHANGED',
    turnNumber: draft.turnNumber,
    from: 'DECLARE_ATTACKERS',
    to: 'DECLARE_BLOCKERS',
    priorityPlayer: defendingPlayer,
  });

  return { state: draft, events };
}

export function handleAssignBlocker(
  state: GameState,
  action: Extract<GameAction, { type: 'ASSIGN_BLOCKER' }>,
): { state: GameState; events: GameEvent[] } {
  if (state.phase !== 'PLAYING' || state.turnStep !== 'DECLARE_BLOCKERS' || !state.combat) {
    throw new Error('Can only assign blockers during DECLARE_BLOCKERS step');
  }
  if (state.combat.defendingPlayer !== action.playerId) {
    throw new Error('Only defending player can assign blockers');
  }

  const defender = state.players[action.playerId];
  const blocker = defender.board.find((m) => m.instanceId === action.blockerInstanceId);
  if (!blocker) {
    throw new Error(`Blocker "${action.blockerInstanceId}" not found on defending board`);
  }
  if (blocker.tapped) {
    throw new Error('Tapped creature cannot block');
  }

  if (action.attackerInstanceId !== null) {
    if (!state.combat.attackers.includes(action.attackerInstanceId)) {
      throw new Error(`Target "${action.attackerInstanceId}" is not an attacking creature`);
    }
    const attacker = state.players[state.combat.attackingPlayer].board.find(
      (m) => m.instanceId === action.attackerInstanceId,
    );
    if (!attacker || !canBlockAttacker(blocker, attacker)) {
      throw new Error('Blocker cannot legally block this attacker (Flying/Reach check)');
    }
  }

  const draft = cloneGameState(state);
  const combat = draft.combat!;

  // Remove blocker from any previous assignment
  for (const attId of Object.keys(combat.blockers)) {
    combat.blockers[attId] = combat.blockers[attId].filter(
      (id) => id !== action.blockerInstanceId,
    );
  }

  if (action.attackerInstanceId !== null) {
    if (!combat.blockers[action.attackerInstanceId]) {
      combat.blockers[action.attackerInstanceId] = [];
    }
    combat.blockers[action.attackerInstanceId].push(action.blockerInstanceId);
  }

  return { state: draft, events: [] };
}

export function handleConfirmBlockers(
  state: GameState,
  action: Extract<GameAction, { type: 'CONFIRM_BLOCKERS' }>,
): { state: GameState; events: GameEvent[] } {
  if (state.phase !== 'PLAYING' || state.turnStep !== 'DECLARE_BLOCKERS' || !state.combat) {
    throw new Error('Can only confirm blockers during DECLARE_BLOCKERS step');
  }
  if (state.combat.defendingPlayer !== action.playerId) {
    throw new Error('Only defending player can confirm blockers');
  }

  const draft = cloneGameState(state);
  const events: GameEvent[] = [];
  const combat = draft.combat!;
  const defendingPlayer = combat.defendingPlayer;
  const attackingPlayer = combat.attackingPlayer;

  if (action.assignments) {
    const seenBlockers = new Set<string>();
    const defBoard = draft.players[defendingPlayer].board;
    const attBoard = draft.players[attackingPlayer].board;

    const normalized: Record<string, string[]> = {};
    for (const attId of combat.attackers) {
      normalized[attId] = [];
    }

    for (const [attId, blockerIds] of Object.entries(action.assignments)) {
      if (!combat.attackers.includes(attId)) {
        throw new Error(`Invalid attackerInstanceId in blocker assignments: "${attId}"`);
      }
      const attacker = attBoard.find((m) => m.instanceId === attId);
      if (!attacker) {
        throw new Error(`Attacker "${attId}" not found on board`);
      }

      for (const blkId of blockerIds) {
        if (seenBlockers.has(blkId)) {
          throw new Error(`Blocker "${blkId}" assigned to multiple attackers`);
        }
        const blocker = defBoard.find((m) => m.instanceId === blkId);
        if (!blocker) {
          throw new Error(`Blocker "${blkId}" not found on defending board`);
        }
        if (!canBlockAttacker(blocker, attacker)) {
          throw new Error(`Blocker "${blkId}" cannot legally block "${attId}"`);
        }
        seenBlockers.add(blkId);
        normalized[attId].push(blkId);
      }
    }

    combat.blockers = normalized;
  }

  for (const attId of combat.attackers) {
    combat.blockedSnapshot[attId] = (combat.blockers[attId]?.length ?? 0) > 0;
  }

  const snapshotBlockers: Record<string, string[]> = {};
  for (const [attId, list] of Object.entries(combat.blockers)) {
    snapshotBlockers[attId] = [...list];
  }

  events.push({
    id: allocEventId(draft),
    type: 'BLOCKERS_CONFIRMED',
    defendingPlayer,
    blockers: snapshotBlockers,
  });

  const defHasTrick = hasPlayableInstant(draft, defendingPlayer);
  const attHasTrick = hasPlayableInstant(draft, attackingPlayer);

  if (!defHasTrick && !attHasTrick) {
    resolveCombatDamage(draft, events);
    return { state: draft, events };
  }

  draft.turnStep = 'COMBAT_TRICKS';
  combat.tricksPassedBy = defHasTrick ? [] : [defendingPlayer];
  combat.priorityPlayer = defHasTrick ? defendingPlayer : attackingPlayer;

  events.push({
    id: allocEventId(draft),
    type: 'PHASE_CHANGED',
    turnNumber: draft.turnNumber,
    from: 'DECLARE_BLOCKERS',
    to: 'COMBAT_TRICKS',
    priorityPlayer: combat.priorityPlayer,
  });

  return { state: draft, events };
}

export function handlePassCombatTricks(
  state: GameState,
  action: Extract<GameAction, { type: 'PASS_COMBAT_TRICKS' }>,
): { state: GameState; events: GameEvent[] } {
  if (state.phase !== 'PLAYING' || state.turnStep !== 'COMBAT_TRICKS' || !state.combat) {
    throw new Error('Can only pass combat tricks during COMBAT_TRICKS step');
  }
  if (state.combat.priorityPlayer !== action.playerId) {
    throw new Error(`It is "${state.combat.priorityPlayer}" priority, not "${action.playerId}"`);
  }

  const draft = cloneGameState(state);
  const events: GameEvent[] = [];
  const combat = draft.combat!;

  if (!combat.tricksPassedBy.includes(action.playerId)) {
    combat.tricksPassedBy.push(action.playerId);
  }

  const otherPlayer = getOpponentId(action.playerId);
  if (
    combat.tricksPassedBy.includes(otherPlayer) ||
    !hasPlayableInstant(draft, otherPlayer)
  ) {
    resolveCombatDamage(draft, events);
  } else {
    combat.priorityPlayer = otherPlayer;
    events.push({
      id: allocEventId(draft),
      type: 'PHASE_CHANGED',
      turnNumber: draft.turnNumber,
      from: 'COMBAT_TRICKS',
      to: 'COMBAT_TRICKS',
      priorityPlayer: otherPlayer,
    });
  }

  return { state: draft, events };
}
