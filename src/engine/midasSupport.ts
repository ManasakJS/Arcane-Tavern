import { findCardDefView } from './cardRegistry';
import { getBoardMinions, getEffectiveCreatureStats, getFreeBoardSlots } from './positioning';
import type { GameState, MinionInstance, PlayerId } from './types';

export const MIDAS_SUPPORT_IDS = {
  redeploy: 'dec13-midas-038',
  skyShots: 'dec13-midas-046',
  villager: 'dec13-midas-050',
  farmer: 'dec13-midas-051',
  village: 'dec13-midas-052',
} as const;
export const MIDAS_REDEPLOY_SLOT = 'midas-slot-';

export function hasMidasRedeploySpace(state: GameState, owner: PlayerId): boolean {
  const side = state.players[owner];
  return getBoardMinions(side).length >= 2 && getFreeBoardSlots(side).length >= 1;
}

export function midasRedeployDestinations(state: GameState, owner: PlayerId): number[] {
  const pending = state.pendingBoardKeepChoice;
  if (pending?.outcome !== 'MIDAS_REDEPLOY_SLOT' || pending.playerId !== owner) return [];
  const side = state.players[owner];
  const free = getFreeBoardSlots(side);
  if (pending.midasSecondMove) return free;
  const firstSlot = side.board.findIndex(m => m?.instanceId === pending.midasMoveIds?.[0]);
  if (firstSlot<0) return [];
  return free.filter(slot => {
    // The next step must still have a legal destination after the first creature moves.
    const board = [...side.board];
    board[slot] = board[firstSlot];
    board[firstSlot] = null;
    return getFreeBoardSlots({ ...side, board }).length > 0;
  });
}

export function midasVillageCandidates(state: GameState, owner: PlayerId): MinionInstance[] {
  return getBoardMinions(state.players[owner]).filter(m => {
    const card = findCardDefView(m.cardId);
    return card?.type === 'CREATURE' && card.cost === 0;
  });
}

export function midasCombatDamageBonus(state: GameState, source: MinionInstance): number {
  const stats = getEffectiveCreatureStats(state, source);
  if (!stats.keywords.includes('WALL') || !stats.keywords.includes('REACH')) return 0;
  return getBoardMinions(state.players[source.ownerId]).reduce((bonus, ally) => {
    if (!findCardDefView(ally.cardId)?.midasWallReachCombatBonus || getEffectiveCreatureStats(state,ally).health <= 0) return bonus;
    return bonus + 2;
  },0);
}
