import type { GameEvent } from '../src/engine/events';
import type { GameAction, GameState, ManaColor, MatchClockState, PlayerId } from '../src/engine/types';

export const HIDDEN_CARD_ID = 'hidden_card';

export interface OnlineDeckSubmission {
  deckId: string;
  deckName?: string;
  cardIds?: string[];
  colors?: ManaColor[];
}

export type ClientMessage =
  | { type: 'HELLO'; displayName: string; playerId?: string; idToken?: string }
  | { type: 'QUEUE_JOIN'; displayName: string; deck: OnlineDeckSubmission }
  | { type: 'QUEUE_LEAVE' }
  | { type: 'ROOM_CREATE'; displayName: string; deck: OnlineDeckSubmission }
  | { type: 'ROOM_JOIN'; roomCode: string; displayName: string; deck: OnlineDeckSubmission }
  | { type: 'RECONNECT'; sessionToken: string }
  | { type: 'ACTION'; action: GameAction }
  | { type: 'EMOTE'; text: string }
  | { type: 'REMATCH_REQUEST' }
  | { type: 'LEAVE_MATCH' }
  | { type: 'PING' };

export type ServerMessage =
  | { type: 'WELCOME'; clientId: string; onlineCount: number }
  | { type: 'LOBBY_STATS'; onlineCount: number; queueCount: number; activeMatches: number }
  | { type: 'QUEUE_STATUS'; inQueue: boolean; position: number; onlineCount: number }
  | { type: 'ROOM_CREATED'; roomCode: string; sessionToken: string }
  | {
      type: 'MATCH_START';
      matchId: string;
      roomCode?: string;
      sessionToken: string;
      seat: PlayerId;
      opponentName: string;
      state: GameState;
      events: GameEvent[];
      turnSecondsLeft: number;
      turnDurationSeconds: number;
    }
  | {
      type: 'STATE_UPDATE';
      matchId: string;
      state: GameState;
      events: GameEvent[];
      turnSecondsLeft: number;
      turnDurationSeconds: number;
    }
  | {
      type: 'TURN_TIMER_SYNC';
      turnSecondsLeft: number;
      turnDurationSeconds: number;
      clock: MatchClockState;
    }
  /** Private result sent only to the verified winning account. No hand identities. */
  | { type: 'PVP_REWARD'; matchId: string; amount: number; streak: number; timeBonus: number }
  | { type: 'MIDAS_PVP_GOLD'; matchId: string; amount: number }
  | { type: 'OPPONENT_DISCONNECTED'; graceSeconds: number }
  | { type: 'OPPONENT_RECONNECTED'; opponentName: string }
  | { type: 'EMOTE_RECEIVED'; from: 'opponent' | 'self'; text: string }
  | { type: 'REMATCH_STATE'; selfRequested: boolean; opponentRequested: boolean }
  | { type: 'MATCH_CLOSED'; reason: string }
  | { type: 'ERROR'; code: string; message: string }
  | { type: 'PONG' };
