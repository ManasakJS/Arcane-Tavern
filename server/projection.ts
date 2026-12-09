import { cloneGameState } from '../src/engine/effects';
import type { GameEvent } from '../src/engine/events';
import type {
  GameAction,
  GameState,
  MatchClockState,
  MatchResult,
  PlayerId,
  PlayerState,
  TargetRef,
} from '../src/engine/types';
import { HIDDEN_CARD_ID } from './protocol';

/**
 * Mirrors a PlayerId between 'player' and 'ai'.
 */
export function flipPlayerId(id: PlayerId): PlayerId {
  return id === 'player' ? 'ai' : 'player';
}

/**
 * Mirrors MatchClockState for a given seat ('player' or 'ai').
 */
export function projectClockForSeat(
  clock: MatchClockState,
  seat: PlayerId,
): MatchClockState {
  if (seat === 'ai') {
    return {
      remainingMs: {
        player: clock.remainingMs.ai,
        ai: clock.remainingMs.player,
      },
      turnRemainingMs: clock.turnRemainingMs,
      activeClockPlayer: clock.activeClockPlayer
        ? flipPlayerId(clock.activeClockPlayer)
        : null,
    };
  }
  return {
    remainingMs: { ...clock.remainingMs },
    turnRemainingMs: clock.turnRemainingMs,
    activeClockPlayer: clock.activeClockPlayer,
  };
}

function flipWinner(winner: MatchResult): MatchResult {
  if (winner === 'PLAYER_WIN') return 'AI_WIN';
  if (winner === 'AI_WIN') return 'PLAYER_WIN';
  return winner;
}

function mirrorTarget(target: TargetRef | undefined, seat: PlayerId): TargetRef | undefined {
  if (!target) return undefined;
  if (target.kind === 'HERO') {
    return {
      kind: 'HERO',
      playerId: seat === 'ai' ? flipPlayerId(target.playerId) : target.playerId,
    };
  }
  return { ...target };
}

function rewritePlayerSeatIdentity(playerState: PlayerState, newId: PlayerId): void {
  playerState.id = newId;
  playerState.hero.playerId = newId;
  for (const minion of playerState.board) {
    if (minion) {
      minion.ownerId = newId;
    }
  }
  if (playerState.field) {
    playerState.field.ownerId = newId;
  }
  for (const phased of playerState.phasedOut) {
    phased.minion.ownerId = newId;
  }
}

/**
 * Projects authoritative GameState for a specific seat:
 * - Mirrors 'player' <-> 'ai' when seat === 'ai' so the recipient is always 'player'.
 * - Always redacts opponent ('ai') hand & deck cardIds to HIDDEN_CARD_ID.
 */
export function projectStateForSeat(state: GameState, seat: PlayerId): GameState {
  const projected = cloneGameState(state);

  if (seat === 'ai') {
    const seatA = projected.players.player;
    const seatB = projected.players.ai;
    projected.players.player = seatB;
    projected.players.ai = seatA;

    rewritePlayerSeatIdentity(projected.players.player, 'player');
    rewritePlayerSeatIdentity(projected.players.ai, 'ai');

    projected.activePlayer = flipPlayerId(projected.activePlayer);
    projected.firstPlayer = flipPlayerId(projected.firstPlayer);
    projected.winner = flipWinner(projected.winner);
    projected.lastFieldPlayedBy = projected.lastFieldPlayedBy
      ? flipPlayerId(projected.lastFieldPlayedBy)
      : null;
    projected.clock = projectClockForSeat(state.clock, 'ai');

    projected.stats = {
      turnsPlayed: projected.stats.turnsPlayed,
      cardsPlayed: {
        player: state.stats.cardsPlayed.ai,
        ai: state.stats.cardsPlayed.player,
      },
      damageDealt: {
        player: state.stats.damageDealt.ai,
        ai: state.stats.damageDealt.player,
      },
      minionsDestroyed: {
        player: state.stats.minionsDestroyed.ai,
        ai: state.stats.minionsDestroyed.player,
      },
    };

    if (projected.combat) {
      projected.combat.attackingPlayer = flipPlayerId(projected.combat.attackingPlayer);
      projected.combat.defendingPlayer = flipPlayerId(projected.combat.defendingPlayer);
      projected.combat.priorityPlayer = flipPlayerId(projected.combat.priorityPlayer);
      projected.combat.tricksPassedBy = projected.combat.tricksPassedBy.map(flipPlayerId);
    }
  }

  projected.players.ai.hand = projected.players.ai.hand.map((card) => ({
    instanceId: card.instanceId,
    cardId: HIDDEN_CARD_ID,
  }));
  projected.players.ai.deck = projected.players.ai.deck.map((card) => ({
    instanceId: card.instanceId,
    cardId: HIDDEN_CARD_ID,
  }));

  return projected;
}

function projectSingleEvent(event: GameEvent, seat: PlayerId): GameEvent {
  const mapPid = (id: PlayerId): PlayerId => (seat === 'ai' ? flipPlayerId(id) : id);

  switch (event.type) {
    case 'GAME_STARTED':
      if (seat === 'ai') {
        return {
          ...event,
          firstPlayer: flipPlayerId(event.firstPlayer),
          playerDeckId: event.aiDeckId,
          aiDeckId: event.playerDeckId,
          playerColor: event.aiColor,
          aiColor: event.playerColor,
          playerColors: [...event.aiColors],
          aiColors: [...event.playerColors],
        };
      }
      return {
        ...event,
        playerColors: [...event.playerColors],
        aiColors: [...event.aiColors],
      };

    case 'MULLIGAN_RESOLVED':
      return {
        ...event,
        playerId: mapPid(event.playerId),
        newInstanceIds: [...event.newInstanceIds],
      };

    case 'COIN_GRANTED':
      return {
        ...event,
        playerId: mapPid(event.playerId),
      };

    case 'TURN_STARTED':
      return {
        ...event,
        activePlayer: mapPid(event.activePlayer),
      };

    case 'PHASE_CHANGED':
      return {
        ...event,
        priorityPlayer: mapPid(event.priorityPlayer),
      };

    case 'TURN_MANA_PICKED':
      return {
        ...event,
        playerId: mapPid(event.playerId),
        manaPool: { ...event.manaPool },
        maxManaPool: { ...event.maxManaPool },
      };

    case 'MANA_UPDATED':
      return {
        ...event,
        playerId: mapPid(event.playerId),
        manaPool: { ...event.manaPool },
        maxManaPool: { ...event.maxManaPool },
        tappedLands: { ...event.tappedLands },
      };

    case 'CARD_DRAWN': {
      const projectedPlayerId = mapPid(event.playerId);
      return {
        ...event,
        playerId: projectedPlayerId,
        cardId: projectedPlayerId === 'ai' ? HIDDEN_CARD_ID : event.cardId,
      };
    }

    case 'CARD_BURNED':
      return {
        ...event,
        playerId: mapPid(event.playerId),
      };

    case 'FATIGUE_DAMAGE':
      return {
        ...event,
        playerId: mapPid(event.playerId),
      };

    case 'CARD_PLAYED':
      return {
        ...event,
        playerId: mapPid(event.playerId),
        ...(event.target !== undefined ? { target: mirrorTarget(event.target, seat) } : {}),
      };

    case 'MINION_SUMMONED':
      return {
        ...event,
        playerId: mapPid(event.playerId),
        keywords: [...event.keywords],
      };

    case 'FIELD_PLAYED':
      return {
        ...event,
        playerId: mapPid(event.playerId),
      };

    case 'ABILITY_ACTIVATED':
      return {
        ...event,
        playerId: mapPid(event.playerId),
        ...(event.target !== undefined ? { target: mirrorTarget(event.target, seat) } : {}),
      };

    case 'BATTLECRY_TRIGGERED':
      return {
        ...event,
        playerId: mapPid(event.playerId),
        ...(event.target !== undefined ? { target: mirrorTarget(event.target, seat) } : {}),
      };

    case 'FINAL_TRIGGER_FIRED':
      return {
        ...event,
        playerId: mapPid(event.playerId),
      };

    case 'SPELL_CAST':
      return {
        ...event,
        playerId: mapPid(event.playerId),
        ...(event.target !== undefined ? { target: mirrorTarget(event.target, seat) } : {}),
      };

    case 'ATTACKERS_CONFIRMED':
      return {
        ...event,
        attackingPlayer: mapPid(event.attackingPlayer),
        attackerInstanceIds: [...event.attackerInstanceIds],
      };

    case 'BLOCKERS_CONFIRMED': {
      const blockers: Record<string, string[]> = {};
      for (const [attId, blkIds] of Object.entries(event.blockers)) {
        blockers[attId] = [...blkIds];
      }
      return {
        ...event,
        defendingPlayer: mapPid(event.defendingPlayer),
        blockers,
      };
    }

    case 'CREATURE_TAPPED':
      return {
        ...event,
        ownerId: mapPid(event.ownerId),
      };

    case 'CREATURE_BOUNCED':
      return {
        ...event,
        ownerId: mapPid(event.ownerId),
      };

    case 'CREATURE_PHASED_OUT':
      return {
        ...event,
        ownerId: mapPid(event.ownerId),
      };

    case 'CREATURE_PHASED_IN':
      return {
        ...event,
        ownerId: mapPid(event.ownerId),
      };

    case 'COMBAT_STRIKE':
      return {
        ...event,
        target: mirrorTarget(event.target, seat)!,
      };

    case 'ATTACK_DECLARED':
      return {
        ...event,
        playerId: mapPid(event.playerId),
        target: mirrorTarget(event.target, seat)!,
      };

    case 'DAMAGE_DEALT':
      return {
        ...event,
        sourcePlayerId: mapPid(event.sourcePlayerId),
        target: mirrorTarget(event.target, seat)!,
      };

    case 'HEALING_DONE':
      return {
        ...event,
        sourcePlayerId: mapPid(event.sourcePlayerId),
        target: mirrorTarget(event.target, seat)!,
      };

    case 'ARMOR_GAINED':
      return {
        ...event,
        sourcePlayerId: mapPid(event.sourcePlayerId),
        target: mirrorTarget(event.target, seat)!,
      };

    case 'STATUS_APPLIED':
      return {
        ...event,
        sourcePlayerId: mapPid(event.sourcePlayerId),
        target: mirrorTarget(event.target, seat)!,
      };

    case 'STATUS_TRIGGERED':
      return {
        ...event,
        playerId: mapPid(event.playerId),
        target: mirrorTarget(event.target, seat)!,
      };

    case 'STATUS_EVOLVED':
      return {
        ...event,
        playerId: mapPid(event.playerId),
        target: mirrorTarget(event.target, seat)!,
      };

    case 'POISON_LETHAL':
      return {
        ...event,
        ownerId: mapPid(event.ownerId),
      };

    case 'COMBAT_WEAR_APPLIED':
      return {
        ...event,
        ownerId: mapPid(event.ownerId),
      };

    case 'TIME_OF_DAY_CHANGED':
      return { ...event };

    case 'GRAVEYARD_UPDATED':
      return {
        ...event,
        playerId: mapPid(event.playerId),
        ...(event.addedCardIds ? { addedCardIds: [...event.addedCardIds] } : {}),
        ...(event.removedCardIds ? { removedCardIds: [...event.removedCardIds] } : {}),
      };

    case 'RESOURCE_GAINED':
      return {
        ...event,
        playerId: mapPid(event.playerId),
      };

    case 'RESOURCE_USED':
      return {
        ...event,
        playerId: mapPid(event.playerId),
        ...(event.target !== undefined ? { target: mirrorTarget(event.target, seat) } : {}),
      };

    case 'CLOCK_UPDATED':
      return {
        ...event,
        ...projectClockForSeat(
          {
            remainingMs: event.remainingMs,
            turnRemainingMs: event.turnRemainingMs,
            activeClockPlayer: event.activeClockPlayer,
          },
          seat,
        ),
      };

    case 'MINION_BUFFED':
      return {
        ...event,
        playerId: mapPid(event.playerId),
        ...(event.grantedKeywords ? { grantedKeywords: [...event.grantedKeywords] } : {}),
      };

    case 'MINION_DIED':
      return {
        ...event,
        ownerId: mapPid(event.ownerId),
      };

    case 'END_OF_TURN_CLEANUP':
      return { ...event };

    case 'GAME_OVER':
      return {
        ...event,
        winner: seat === 'ai' ? (flipWinner(event.winner) as Exclude<MatchResult, null>) : event.winner,
      };
  }
}

/**
 * Projects authoritative GameEvent[] for a specific seat:
 * - Mirrors PlayerIds, Hero TargetRefs, winner, and GAME_STARTED metadata when seat === 'ai'.
 * - Redacts opponent's CARD_DRAWN.cardId to HIDDEN_CARD_ID while keeping public zone events visible.
 */
export function projectEventsForSeat(events: GameEvent[], seat: PlayerId): GameEvent[] {
  return events.map((event) => projectSingleEvent(event, seat));
}

/**
 * Remaps a client GameAction (sent from the client's local 'player' perspective)
 * into the authoritative seat ('player' or 'ai') and mirrors any HERO TargetRef.
 */
export function remapActionFromClient(action: GameAction, seat: PlayerId): GameAction {
  switch (action.type) {
    case 'PLAY_CARD':
      return {
        ...action,
        playerId: seat,
        ...(action.target !== undefined ? { target: mirrorTarget(action.target, seat) } : {}),
      };

    case 'ACTIVATE_ABILITY':
      return {
        ...action,
        playerId: seat,
        ...(action.target !== undefined ? { target: mirrorTarget(action.target, seat) } : {}),
      };

    case 'USE_GRAVEYARD_RESOURCE':
      return {
        ...action,
        playerId: seat,
        ...(action.target !== undefined ? { target: mirrorTarget(action.target, seat) } : {}),
      };

    case 'TICK_CLOCK':
      return { ...action };

    case 'CONFIRM_MULLIGAN':
      return {
        ...action,
        playerId: seat,
        replaceInstanceIds: [...action.replaceInstanceIds],
      };

    case 'CONFIRM_ATTACKERS':
      return {
        ...action,
        playerId: seat,
        ...(action.attackerInstanceIds !== undefined
          ? { attackerInstanceIds: [...action.attackerInstanceIds] }
          : {}),
      };

    case 'CONFIRM_BLOCKERS': {
      let assignments: Record<string, string[]> | undefined;
      if (action.assignments !== undefined) {
        assignments = {};
        for (const [attId, blkIds] of Object.entries(action.assignments)) {
          assignments[attId] = [...blkIds];
        }
      }
      return {
        ...action,
        playerId: seat,
        ...(assignments !== undefined ? { assignments } : {}),
      };
    }

    default:
      return {
        ...action,
        playerId: seat,
      };
  }
}
