import {randomInt} from 'node:crypto';
import type {GameState, PlayerId} from '../src/engine/types';

const TREASURES = new Set(['032','033','034','035'].map(id=>'dec13-midas-'+id));
const MIN_COMPLETED_TURNS = 4;
export const MAX_MIDAS_PVP_GOLD = 40;

type Seat = {playerId:string; authenticated:boolean};

/** Percentiles are independent per distinct treasure; zero still counts as a resolved roll. */
export function rollMidasTreasure(percentile: number): number {
  if (percentile < 45) return 0;
  if (percentile < 70) return 2;
  if (percentile < 88) return 5;
  if (percentile < 98) return 10;
  return 25;
}

/** Called only by the server RoomManager, never with projected/client state. */
export function getMidasPvpGold(
  state: GameState,
  seats: Readonly<Record<PlayerId,Seat>>,
  roll = () => randomInt(100),
): {winnerUid:string; amount:number} | undefined {
  if (state.phase !== 'GAME_OVER' || state.endReason !== 'HP_ZERO' || state.pveObjective ||
      !seats.player.authenticated || !seats.ai.authenticated || seats.player.playerId === seats.ai.playerId ||
      state.stats.turnsPlayed < MIN_COMPLETED_TURNS || !state.stats.cardsPlayed.player || !state.stats.cardsPlayed.ai) {
    return;
  }
  const winner = state.winner === 'PLAYER_WIN' ? 'player' : state.winner === 'AI_WIN' ? 'ai' : undefined;
  if (!winner) return;
  const held = new Set(state.players[winner].hand.map(c=>c.cardId).filter(id=>TREASURES.has(id)));
  if (!held.size) return;
  let sum = 0;
  for (const _treasure of held) sum += rollMidasTreasure(roll());
  return {winnerUid:seats[winner].playerId,amount:Math.min(MAX_MIDAS_PVP_GOLD,sum)};
}
