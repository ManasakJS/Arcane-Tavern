import type {
  AiDifficulty,
  EndReason,
  Keyword,
  ManaColor,
  MatchResult,
  PlayerId,
  TargetRef,
  TurnStep,
} from './types';

export type GameEvent =
  | {
      id: string;
      type: 'GAME_STARTED';
      matchId: string;
      firstPlayer: PlayerId;
      playerDeckId: string;
      aiDeckId: string;
      playerColor: ManaColor;
      aiColor: ManaColor;
      aiDifficulty: AiDifficulty;
    }
  | {
      id: string;
      type: 'MULLIGAN_RESOLVED';
      playerId: PlayerId;
      replacedCount: number;
      newInstanceIds: string[];
    }
  | {
      id: string;
      type: 'COIN_GRANTED';
      playerId: PlayerId;
      instanceId: string;
      burned: boolean;
    }
  | {
      id: string;
      type: 'TURN_STARTED';
      turnNumber: number;
      activePlayer: PlayerId;
    }
  | {
      id: string;
      type: 'PHASE_CHANGED';
      turnNumber: number;
      from: TurnStep;
      to: TurnStep;
      priorityPlayer: PlayerId;
    }
  | {
      id: string;
      type: 'MANA_UPDATED';
      playerId: PlayerId;
      mana: number;
      maxMana: number;
      tempMana: number;
    }
  | {
      id: string;
      type: 'CARD_DRAWN';
      playerId: PlayerId;
      instanceId: string;
      cardId: string;
      handCount: number;
      deckRemaining: number;
    }
  | {
      id: string;
      type: 'CARD_BURNED';
      playerId: PlayerId;
      instanceId: string;
      cardId: string;
      reason: 'HAND_FULL';
    }
  | {
      id: string;
      type: 'FATIGUE_DAMAGE';
      playerId: PlayerId;
      fatigueCount: number;
      amount: number;
      remainingHp: number;
    }
  | {
      id: string;
      type: 'CARD_PLAYED';
      playerId: PlayerId;
      instanceId: string;
      cardId: string;
      manaSpent: number;
      target?: TargetRef;
    }
  | {
      id: string;
      type: 'MINION_SUMMONED';
      playerId: PlayerId;
      instanceId: string;
      cardId: string;
      boardIndex: number;
      attack: number;
      health: number;
      keywords: Keyword[];
      isToken: boolean;
    }
  | {
      id: string;
      type: 'BATTLECRY_TRIGGERED';
      playerId: PlayerId;
      sourceInstanceId: string;
      cardId: string;
      target?: TargetRef;
    }
  | {
      id: string;
      type: 'SPELL_CAST';
      playerId: PlayerId;
      instanceId: string;
      cardId: string;
      target?: TargetRef;
    }
  | {
      id: string;
      type: 'ATTACKERS_CONFIRMED';
      attackingPlayer: PlayerId;
      attackerInstanceIds: string[];
    }
  | {
      id: string;
      type: 'BLOCKERS_CONFIRMED';
      defendingPlayer: PlayerId;
      blockers: Record<string, string[]>;
    }
  | {
      id: string;
      type: 'CREATURE_TAPPED';
      ownerId: PlayerId;
      instanceId: string;
      tapped: boolean;
    }
  | {
      id: string;
      type: 'CREATURE_BOUNCED';
      ownerId: PlayerId;
      instanceId: string;
      cardId: string;
      burned: boolean;
    }
  | {
      id: string;
      type: 'COMBAT_STRIKE';
      step: 'FIRST_STRIKE' | 'REGULAR';
      attackerInstanceId: string;
      target: TargetRef;
      amount: number;
      isTrampleOverflow?: boolean;
    }
  | {
      id: string;
      type: 'ATTACK_DECLARED';
      playerId: PlayerId;
      attackerInstanceId: string;
      target: TargetRef;
    }
  | {
      id: string;
      type: 'DAMAGE_DEALT';
      sourcePlayerId: PlayerId;
      sourceInstanceId?: string;
      sourceCardId?: string;
      target: TargetRef;
      amount: number;
      remainingHp: number;
    }
  | {
      id: string;
      type: 'HEALING_DONE';
      sourcePlayerId: PlayerId;
      sourceCardId?: string;
      target: TargetRef;
      amount: number;
      newHp: number;
    }
  | {
      id: string;
      type: 'MINION_BUFFED';
      playerId: PlayerId;
      targetInstanceId: string;
      attackDelta: number;
      healthDelta: number;
      newAttack: number;
      newHealth: number;
      newMaxHealth: number;
      grantedKeywords?: Keyword[];
      temporary?: boolean;
    }
  | {
      id: string;
      type: 'MINION_DIED';
      ownerId: PlayerId;
      instanceId: string;
      cardId: string;
      boardIndex: number;
    }
  | {
      id: string;
      type: 'END_OF_TURN_CLEANUP';
      turnNumber: number;
      healedCount: number;
      clearedBuffCount: number;
    }
  | {
      id: string;
      type: 'GAME_OVER';
      winner: Exclude<MatchResult, null>;
      reason: EndReason;
      turnNumber: number;
    };

export type GameEventType = GameEvent['type'];
