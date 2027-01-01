import { MAX_CREATURE_SLOTS } from '../src/engine/types';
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
      ...(clock.ownerTurnElapsedMs && {
        ownerTurnElapsedMs: { player: clock.ownerTurnElapsedMs.ai, ai: clock.ownerTurnElapsedMs.player },
      }),
      turnRemainingMs: clock.turnRemainingMs,
      activeClockPlayer: clock.activeClockPlayer
        ? flipPlayerId(clock.activeClockPlayer)
        : null,
    };
  }
  return {
    remainingMs: { ...clock.remainingMs },
    ...(clock.ownerTurnElapsedMs && { ownerTurnElapsedMs: { ...clock.ownerTurnElapsedMs } }),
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
  if (playerState.id !== newId) {
    if(playerState.myrJobs)playerState.myrJobs=playerState.myrJobs.map(j=>({...j,...(j.side&&{side:flipPlayerId(j.side)})}));
    if (playerState.scheduledGrayCore) playerState.scheduledGrayCore = playerState.scheduledGrayCore.map(entry=>({...entry,observedOwner:flipPlayerId(entry.observedOwner)}));
    const holders = [playerState.hero, ...playerState.board, ...playerState.phasedOut.map(p => p.minion)];
    for (const m of [...playerState.board, ...playerState.phasedOut.map(p=>p.minion)]) {
      if(m?.millionYearDevourMarks)m.millionYearDevourMarks=m.millionYearDevourMarks.map(mark=>({...mark,casterId:flipPlayerId(mark.casterId)}));
      if(m?.myrHurt)m.myrHurt={player:m.myrHurt.ai,ai:m.myrHurt.player};
      if (m?.darkChainsCasters) m.darkChainsCasters=m.darkChainsCasters.map(flipPlayerId);
      if (m?.sporeHeartOwners) m.sporeHeartOwners=m.sporeHeartOwners.map(flipPlayerId);
      if (m?.sporeBloomOwners) m.sporeBloomOwners=m.sporeBloomOwners.map(flipPlayerId);
    }
    for (const holder of holders) if (holder?.statuses.burnStacks) {
      holder.statuses.burnStacks = holder.statuses.burnStacks.map(stack =>
        ({...stack, sourcePlayerId:flipPlayerId(stack.sourcePlayerId)}));
    }
  }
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

function hiddenSlotId(epoch: number, zone: 'hand' | 'deck', index: number): string {
  return `fog-${epoch}-${zone}-${index}`;
}

/**
 * Projects authoritative GameState for a specific seat:
 * - Mirrors 'player' <-> 'ai' when seat === 'ai' so the recipient is always 'player'.
 * - Always redacts opponent ('ai') hand & deck cardIds to HIDDEN_CARD_ID.
 */
export function projectStateForSeat(state: GameState, seat: PlayerId): GameState {
  const projected = cloneGameState(state);
  // PvP actions are resolved on the server. Give neither seat the next hidden roll.
  projected.rngState = 0;

  for (const aura of projected.searingCenterAuras ?? []) {
    if (seat === 'ai') aura.sourcePlayerId = flipPlayerId(aura.sourcePlayerId);
    aura.seenInstanceIds = [];
  }

  if(seat==='ai') {
    for(const p of Object.values(projected.players))if(p.grayV2OutsideFields)p.grayV2OutsideFields=p.grayV2OutsideFields.map(f=>({...f,ownerId:flipPlayerId(f.ownerId)}));
    if(projected.whiteCovenants) projected.whiteCovenants=projected.whiteCovenants.map(c=>({...c,caster:flipPlayerId(c.caster)}));
    for(const p of Object.values(projected.players)) if(p.whiteZones)
      p.whiteZones=p.whiteZones.map(z=>({...z,caster:flipPlayerId(z.caster)}));
  }
  if(projected.salvageChests)projected.salvageChests=projected.salvageChests.map(c=>{
    const mine=c.ownerId===seat;
    const {source,initial,...publicChest}=c;
    return {...publicChest,initial,...(mine&&{source}),ownerId:seat==='ai'?flipPlayerId(c.ownerId):c.ownerId};
  });
  if(projected.pendingDrawHandChoice?.playerId!==seat&&projected.pendingDrawHandChoice)delete projected.pendingDrawHandChoice.eligibleInstanceIds;
  delete projected.myrQueue;
  // Ritual hand instance IDs are private even though progress and the altar are public.
  for(const [owner,p] of Object.entries(projected.players) as [PlayerId,PlayerState][]){
    for(const a of p.altars??[]){
      if(!a)continue;
      if(owner!==seat)delete a.gbrRedDrawIds;
      if(a.gbrRedSide!==undefined && seat==='ai')a.gbrRedSide=flipPlayerId(a.gbrRedSide);
      if(a.gbrRedCommand){
        const visible:typeof a.gbrRedCommand={};
        for(const side of ['player','ai'] as const){
          const entry=a.gbrRedCommand[side];
          if(entry)visible[seat==='ai'?flipPlayerId(side):side]={...entry,ids:side===seat?[...entry.ids]:[]};
        }
        a.gbrRedCommand=visible;
      }
    }
  }
  const pendingBoard = projected.pendingBoardKeepChoice;
  if(pendingBoard?.myr){
    if(pendingBoard.playerId!==seat){
      delete pendingBoard.myr;
      delete pendingBoard.eligibleInstanceIds;
    }else pendingBoard.myr={...pendingBoard.myr,owner:'player'};
  }
  if (pendingBoard) {
    delete pendingBoard.casterKept;
    delete pendingBoard.grayV2ContractSnapshot;
    if(pendingBoard.outcome==='GRAY_V2_TIMELINE_SETUP'&&pendingBoard.playerId!==seat)delete pendingBoard.eligibleInstanceIds;
    if(pendingBoard.casterCardId==='gbr-v2-red-134')delete pendingBoard.damage;
    if(pendingBoard.playerId!==seat)delete pendingBoard.privateCards;
    delete pendingBoard.midasPaidCard;
    delete pendingBoard.midasSpentMana;
    delete pendingBoard.midasCrownPaid;
    if (seat === 'ai') {
      pendingBoard.playerId = flipPlayerId(pendingBoard.playerId);
      pendingBoard.casterId = flipPlayerId(pendingBoard.casterId);
    }
  }

  if(seat==='ai'&&projected.w7QueuedChoices)projected.w7QueuedChoices=projected.w7QueuedChoices.map(c=>({...c,playerId:flipPlayerId(c.playerId),casterId:flipPlayerId(c.casterId)}));
  if (seat === 'ai') {
    const seatA = projected.players.player;
    const seatB = projected.players.ai;
    projected.players.player = seatB;
    projected.players.ai = seatA;

    rewritePlayerSeatIdentity(projected.players.player, 'player');
    rewritePlayerSeatIdentity(projected.players.ai, 'ai');

    if (projected.pendingDrawHandChoice) {
      projected.pendingDrawHandChoice.playerId = flipPlayerId(projected.pendingDrawHandChoice.playerId);
    }

    if(projected.gbrRedSolarOwner!==undefined)projected.gbrRedSolarOwner=flipPlayerId(projected.gbrRedSolarOwner);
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

  // Unrevealed rolls are not visible to either PvP client until they fire.
  for (const player of Object.values(projected.players)) {
    delete player.tofuCookJob;
    delete player.tofuRestedIds;
    delete player.tofuAwardedIds;
    delete player.tofuPendingPan;
    delete player.timeJobs;
    delete player.scheduledGrayManaTurns;
    delete player.scheduledGrayDragonClaws;
    delete player.exiledCards;
    delete player.grayV2BouquetHeld;
    for(const card of [...player.hand,...player.deck]){delete card.hiddenDeckBloodMarks;delete card.myrHatch;}
    for(const m of [...player.board,...player.phasedOut.map(entry=>entry.minion)])if(m)delete m.myrHatch;
    if(seat==='ai')for(const m of [...player.board,...player.phasedOut.map(entry=>entry.minion)])
      if(m?.graveClaimedBy)m.graveClaimedBy=flipPlayerId(m.graveClaimedBy);
    for (const card of player.graveyard) {
      const isOwnVisibleGrave = player === projected.players.player;
      if (!isOwnVisibleGrave || (card.graveyardOriginalOwnerId !== undefined && card.graveyardOriginalOwnerId !== seat)) {
        delete card.soulHarvestSouls;
      }
      delete card.graveyardOriginalOwnerId;
    }
    for (const entry of player.phasedOut) {
      if (entry.grayTempoSecret) delete entry.grayTempoDueTurn;
    }
  }
  const hiddenOpponent = projected.players.ai;
  delete hiddenOpponent.tofuCookReport;
  delete hiddenOpponent.grayV2Timeline;
  delete hiddenOpponent.grayV2Boxes;delete hiddenOpponent.grayV2OrderGroups;
  if(hiddenOpponent.grayV2Deliveries)hiddenOpponent.grayV2Deliveries=hiddenOpponent.grayV2Deliveries.map((j,i)=>({...j,card:{cardId:HIDDEN_CARD_ID,instanceId:"hidden-delivery-"+i}}));
  if(hiddenOpponent.grayV2Luggage)hiddenOpponent.grayV2Luggage=hiddenOpponent.grayV2Luggage.map((j,i)=>({dueTurn:j.dueTurn,card:{cardId:HIDDEN_CARD_ID,instanceId:"hidden-luggage-"+i}}));delete hiddenOpponent.timeJobs;delete hiddenOpponent.timeBellTarget;delete hiddenOpponent.timeManaSpent;
  delete hiddenOpponent.midasCrownGrants;
  const hiddenEpoch = hiddenOpponent.hiddenZoneEpoch;
  delete hiddenOpponent.midasQueenCostBands;
  delete hiddenOpponent.midasGoldHandIds;
  hiddenOpponent.hand = hiddenOpponent.hand.map((card, i) => ({
    instanceId: hiddenEpoch === undefined ? card.instanceId : hiddenSlotId(hiddenEpoch, 'hand', i),
    cardId: HIDDEN_CARD_ID,
  }));
  hiddenOpponent.deck = hiddenOpponent.deck.map((card, i) => ({
    instanceId: hiddenEpoch === undefined ? card.instanceId : hiddenSlotId(hiddenEpoch, 'deck', i),
    cardId: HIDDEN_CARD_ID,
  }));

  return projected;
}

function projectSingleEvent(event: GameEvent, seat: PlayerId, opponentHiddenEpoch?: number): GameEvent {
  const mapPid = (id: PlayerId): PlayerId => (seat === 'ai' ? flipPlayerId(id) : id);

  switch (event.type) {
    case 'MILLION_YEAR_RESOLVED': {
      const projected={...event,playerId:mapPid(event.playerId)};
      if(event.playerId!==seat)delete projected.affected;
      return projected;
    }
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

    case 'TIME_DRAGON_AWAKENED':return {...event,playerId:mapPid(event.playerId)};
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
        instanceId: projectedPlayerId === 'ai' && opponentHiddenEpoch !== undefined
          ? hiddenSlotId(opponentHiddenEpoch, 'hand', Math.max(0, event.handCount - 1))
          : event.instanceId,
      };
    }

    case 'DRAW_HAND_CHOICE_RESOLVED':
    case 'HAND_BURN_EXPIRED':
    case 'CARD_BURNED':
      return {
        ...event,
        playerId: mapPid(event.playerId),
      };

    case 'HERO_HP_RESET':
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
        ...(event.targets !== undefined ? { targets: event.targets.map((target) => mirrorTarget(target, seat)!) } : {}),
      };

    case 'MINION_SUMMONED':
      return {
        ...event,
        playerId: mapPid(event.playerId),
        keywords: [...event.keywords],
      };

    case 'FIELD_UNTAPPED': return {...event,ownerId:mapPid(event.ownerId)};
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
        ...(event.targets !== undefined ? { targets: event.targets.map((target) => mirrorTarget(target, seat)!) } : {}),
      };

    case 'LEDGER_RESOLVED':
      return {...event,playerId:mapPid(event.playerId),armor:event.armor.map(a=>({...a,side:mapPid(a.side)}))};
    case 'ARMORY_RETURN_RESOLVED':
      return {...event,playerId:mapPid(event.playerId),ownerId:mapPid(event.ownerId)};
    case 'GRAY_V2_OUTSIDE_FIELD_PHASED':
    case 'GRAY_V2_BOUQUET_RESOLVED':
    case 'GRAY_V2_BRIDE_WORK_PROGRESS':
    case 'GRAY_V2_OUTSIDE_RETURNED':
    case 'GRAY_V2_MALL_ROLLED':
    case 'GRAY_V2_JACKPOT_RESOLVED':
    case 'GRAY_V2_FATE_ROLLED':
    case 'GRAY_V2_TIMELINE_TRIGGER':
    case 'GRAY_V2_CONTRACT_RESOLVED':
    case 'GRAY_V2_WAGER_ROLLED':
    case 'GRAY_V2_SLOTS_ROLLED':
    case 'GRAY_V2_LUCK_ROLLED':
    case 'GRAY_V2_AFK_COMPLETED':
    case 'FRIED_RICE_RESOLVED':
    case 'MONUMENT_VFX':
    case 'MIDAS_CASTLE_RESOLVED':
    case 'EXCALIBUR_RESOLVED':
    case 'ROYAL_MOBILIZATION_RESOLVED':
    case 'IMPERIAL_COMMAND_RESOLVED':
    case 'KING_MANA_RESOLVED':
    case 'METEOR_IMPACT':
    case 'SCHEDULED_SPELL_IMPACT':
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
        ...(event.targets !== undefined ? { targets: event.targets.map((target) => mirrorTarget(target, seat)!) } : {}),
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

    case 'CREATURE_MOVED':
    case 'CREATURE_LEFT_BOARD':
    case 'CREATURE_BOUNCED':
      return {
        ...event,
        ownerId: mapPid(event.ownerId),
      };

    case 'FROSTWATER_SWORD_STRUCK':
      return {...event,playerId:mapPid(event.playerId),target:mirrorTarget(event.target,seat)!};
    case 'INFERNAL_PILLAR_ERUPTED':
      return {...event,playerId:mapPid(event.playerId),ownerId:mapPid(event.ownerId)};
    case 'FATE_SUN_RESOLVED':
      return {...event,playerId:mapPid(event.playerId),guesses:seat==='ai'?{player:event.guesses.ai,ai:event.guesses.player}:{...event.guesses}};
    case 'RESTLESS_DEAD_RESOLVED':
    case 'BLOOD_ARMY_RESOLVED':
      return {...event,playerId:mapPid(event.playerId)};
    case 'SKELETON_SWORD_RESOLVED':
      return {...event,playerId:mapPid(event.playerId),target:mirrorTarget(event.target,seat)!};
    case 'VAMPIRE_MANOR_RESOLVED':
    case 'NECROPOLIS_ZONE_TRANSFER':
    case 'SKELETON_ARMY_RESOLVED':
    case 'MADNESS_INFUSION_RESOLVED':
    case 'SUN_DICE_ROLLED':
    case 'COSMIC_CLOCK_RESET_RESOLVED':
      return {...event,playerId:mapPid(event.playerId)};

    case 'EXILE_TIMELINE_RESTORED':
      return seat==='player'?event:{...event,returned:{player:event.returned.ai,ai:event.returned.player}};

    case 'TEMPORAL_CHAOS_RESOLVED':
      return {...event,waves:event.waves.map(wave=>wave.map(target=>({...target,ownerId:mapPid(target.ownerId)})))};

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
    case 'ARMOR_REMOVED':
      return {
        ...event,
        sourcePlayerId: mapPid(event.sourcePlayerId),
        target: mirrorTarget(event.target, seat)!,
      };

    case 'STATUS_APPLIED':
    case 'STATUS_REMOVED':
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
            ownerTurnElapsedMs: event.ownerTurnElapsedMs,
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
export function projectEventsForSeat(events: GameEvent[], seat: PlayerId, authoritativeState?: GameState): GameEvent[] {
  const opponentHiddenEpoch = authoritativeState?.players[flipPlayerId(seat)].hiddenZoneEpoch;
  return events.map((event) => projectSingleEvent(event, seat, opponentHiddenEpoch));
}

/**
 * Remaps a client GameAction (sent from the client's local 'player' perspective)
 * into the authoritative seat ('player' or 'ai') and mirrors any HERO TargetRef.
 */
export function remapActionFromClient(action: GameAction, seat: PlayerId): GameAction {
  switch (action.type) {
    case 'RESOLVE_BOARD_KEEP_CHOICE':
      return {...action, playerId: seat};

    case 'PLAY_CARD':
      if (action.boardSlotPair !== undefined &&
        (!action.boardSlotPair || !['player', 'ai', 'BOTH'].includes(action.boardSlotPair.side) ||
          !Number.isInteger(action.boardSlotPair.startIndex) ||
          action.boardSlotPair.startIndex < 0 ||
          (action.boardSlotPair.mode !== undefined && action.boardSlotPair.mode !== 'DECK_COST') ||
          (action.boardSlotPair.mode === 'DECK_COST'
            ? action.boardSlotPair.startIndex > 12 || action.boardSlotPair.side !== 'player'
            : action.boardSlotPair.startIndex >= MAX_CREATURE_SLOTS))) {
        throw new Error('Invalid board-slot pair payload');
      }
      // A multi-creature client payload cannot contain hero or private-zone refs.
      if (action.targets !== undefined && (!Array.isArray(action.targets) ||
          action.targets.length > MAX_CREATURE_SLOTS || action.targets.some((target) =>
            !target || target.kind !== 'MINION' || typeof target.instanceId !== 'string'))) {
        throw new Error('Invalid creature selection payload');
      }
      return {
        ...action,
        playerId: seat,
        ...(action.target !== undefined ? { target: mirrorTarget(action.target, seat) } : {}),
        ...(action.boardSlotPair ? { boardSlotPair: {
          side: seat === 'ai' && action.boardSlotPair.side !== 'BOTH'
            ? flipPlayerId(action.boardSlotPair.side) : action.boardSlotPair.side,
          startIndex: action.boardSlotPair.startIndex,
          ...(action.boardSlotPair.mode ? { mode:action.boardSlotPair.mode } : {}),
        } } : {}),
        ...(action.targets !== undefined ? { targets: action.targets.map(({ instanceId }) => ({
          kind: 'MINION' as const, instanceId,
        })) } : {}),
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
