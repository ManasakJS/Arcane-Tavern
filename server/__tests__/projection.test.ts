// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { createMatch } from '../../src/engine/reducer';
import type { GameEvent } from '../../src/engine/events';
import type { GameAction } from '../../src/engine/types';
import {
  flipPlayerId,
  projectEventsForSeat,
  projectStateForSeat,
  remapActionFromClient,
} from '../projection';
import { HIDDEN_CARD_ID } from '../protocol';

describe('server/projection', () => {
  it('flips player IDs symmetrically', () => {
    expect(flipPlayerId('player')).toBe('ai');
    expect(flipPlayerId('ai')).toBe('player');
  });

  it('redacts opponent hand and deck for seat "player" without mutating source state', () => {
    // Arrange
    const { state } = createMatch({
      playerDeckId: 'white_deck',
      aiDeckId: 'red_deck',
      aiDifficulty: 'hard',
      seed: 12345,
    });
    const originalAiHandFirst = state.players.ai.hand[0].cardId;

    // Act
    const projected = projectStateForSeat(state, 'player');

    // Assert
    expect(projected.players.player.hand.every((c) => c.cardId !== HIDDEN_CARD_ID)).toBe(true);
    expect(projected.players.ai.hand).toHaveLength(state.players.ai.hand.length);
    expect(projected.players.ai.hand.every((c) => c.cardId === HIDDEN_CARD_ID)).toBe(true);
    expect(projected.players.ai.deck).toHaveLength(state.players.ai.deck.length);
    expect(projected.players.ai.deck.every((c) => c.cardId === HIDDEN_CARD_ID)).toBe(true);
    expect(state.players.ai.hand[0].cardId).toBe(originalAiHandFirst);
  });

  it('mirrors state for seat "ai" across players, board/relics, combat, winner, and stats while redacting opponent hand/deck', () => {
    // Arrange
    const { state } = createMatch({
      playerDeckId: 'white_deck',
      aiDeckId: 'blue_deck',
      aiDifficulty: 'hard',
      seed: 777,
    });
    state.firstPlayer = 'ai';
    state.activePlayer = 'ai';
    state.winner = 'AI_WIN';
    state.stats = {
      turnsPlayed: 6,
      cardsPlayed: { player: 4, ai: 9 },
      damageDealt: { player: 12, ai: 30 },
      minionsDestroyed: { player: 3, ai: 1 },
    };
    state.players.ai.board[0] = {
      instanceId: 'm_ai_1',
      cardId: 'zephyr_hawk',
      ownerId: 'ai',
      slotIndex: 0,
      attack: 2,
      health: 2,
      maxHealth: 2,
      baseAttack: 2,
      baseHealth: 2,
      armor: 0,
      keywords: ['FLYING'],
      tempAttackBonus: 0,
      tempHealthBonus: 0,
      tempKeywords: [],
      statuses: { poison: 0, bleeding: 0, laceration: 0 },
      tapped: false,
      summoningSickness: false,
      activatedUsedThisTurn: false,
    };
    state.players.player.relics[0] = {
      instanceId: 'r_p_1',
      cardId: 'solar_sanctuary',
      ownerId: 'player',
      slotIndex: 0,
      tapped: false,
      activatedUsedThisTurn: false,
    };
    state.combat = {
      attackingPlayer: 'ai',
      defendingPlayer: 'player',
      attackers: ['m_ai_1'],
      blockers: { m_ai_1: [] },
      blockedSnapshot: { m_ai_1: false },
      priorityPlayer: 'player',
      tricksPassedBy: ['player'],
    };

    // Act
    const projected = projectStateForSeat(state, 'ai');

    // Assert
    expect(projected.firstPlayer).toBe('player');
    expect(projected.activePlayer).toBe('player');
    expect(projected.winner).toBe('PLAYER_WIN');
    expect(projected.players.player.id).toBe('player');
    expect(projected.players.player.hero.playerId).toBe('player');
    expect(projected.players.player.deckId).toBe('blue_deck');
    expect(projected.players.ai.id).toBe('ai');
    expect(projected.players.ai.hero.playerId).toBe('ai');
    expect(projected.players.ai.deckId).toBe('white_deck');

    expect(projected.players.player.board[0]?.ownerId).toBe('player');
    expect(projected.players.ai.relics[0]?.ownerId).toBe('ai');

    expect(projected.stats.cardsPlayed).toEqual({ player: 9, ai: 4 });
    expect(projected.stats.damageDealt).toEqual({ player: 30, ai: 12 });
    expect(projected.stats.minionsDestroyed).toEqual({ player: 1, ai: 3 });

    expect(projected.combat).toEqual({
      attackingPlayer: 'player',
      defendingPlayer: 'ai',
      attackers: ['m_ai_1'],
      blockers: { m_ai_1: [] },
      blockedSnapshot: { m_ai_1: false },
      priorityPlayer: 'ai',
      tricksPassedBy: ['ai'],
    });

    expect(projected.players.player.hand.every((c) => c.cardId !== HIDDEN_CARD_ID)).toBe(true);
    expect(projected.players.ai.hand.every((c) => c.cardId === HIDDEN_CARD_ID)).toBe(true);
    expect(projected.players.ai.deck.every((c) => c.cardId === HIDDEN_CARD_ID)).toBe(true);
  });

  it('mirrors events and redacts only opponent CARD_DRAWN while preserving public zone events', () => {
    // Arrange
    const events: GameEvent[] = [
      {
        id: 'e1',
        type: 'GAME_STARTED',
        matchId: 'm1',
        firstPlayer: 'ai',
        playerDeckId: 'white_deck',
        aiDeckId: 'black_deck',
        playerColor: 'WHITE',
        aiColor: 'BLACK',
        playerColors: ['WHITE'],
        aiColors: ['BLACK'],
        aiDifficulty: 'hard',
      },
      {
        id: 'e2',
        type: 'CARD_DRAWN',
        playerId: 'player',
        instanceId: 'c1',
        cardId: 'dawn_squire',
        handCount: 4,
        deckRemaining: 26,
      },
      {
        id: 'e3',
        type: 'CARD_DRAWN',
        playerId: 'ai',
        instanceId: 'c2',
        cardId: 'venom_viper',
        handCount: 5,
        deckRemaining: 25,
      },
      {
        id: 'e4',
        type: 'CARD_PLAYED',
        playerId: 'player',
        instanceId: 'c3',
        cardId: 'radiant_smite',
        manaSpent: 2,
        target: { kind: 'HERO', playerId: 'ai' },
      },
      {
        id: 'e5',
        type: 'GAME_OVER',
        winner: 'AI_WIN',
        reason: 'HP_ZERO',
        turnNumber: 8,
      },
    ];

    // Act
    const forPlayer = projectEventsForSeat(events, 'player');
    const forAi = projectEventsForSeat(events, 'ai');

    // Assert: Seat A ('player')
    expect(forPlayer[1]).toMatchObject({ type: 'CARD_DRAWN', playerId: 'player', cardId: 'dawn_squire' });
    expect(forPlayer[2]).toMatchObject({ type: 'CARD_DRAWN', playerId: 'ai', cardId: HIDDEN_CARD_ID });
    expect(forPlayer[3]).toMatchObject({
      type: 'CARD_PLAYED',
      playerId: 'player',
      cardId: 'radiant_smite',
      target: { kind: 'HERO', playerId: 'ai' },
    });

    // Assert: Seat B ('ai')
    expect(forAi[0]).toMatchObject({
      type: 'GAME_STARTED',
      firstPlayer: 'player',
      playerDeckId: 'black_deck',
      aiDeckId: 'white_deck',
      playerColor: 'BLACK',
      aiColor: 'WHITE',
      playerColors: ['BLACK'],
      aiColors: ['WHITE'],
    });
    expect(forAi[1]).toMatchObject({ type: 'CARD_DRAWN', playerId: 'ai', cardId: HIDDEN_CARD_ID });
    expect(forAi[2]).toMatchObject({ type: 'CARD_DRAWN', playerId: 'player', cardId: 'venom_viper' });
    expect(forAi[3]).toMatchObject({
      type: 'CARD_PLAYED',
      playerId: 'ai',
      cardId: 'radiant_smite',
      target: { kind: 'HERO', playerId: 'player' },
    });
    expect(forAi[4]).toMatchObject({ type: 'GAME_OVER', winner: 'PLAYER_WIN' });
  });

  it('remaps client GameAction playerId and HERO target from client perspective to authoritative seat', () => {
    // Arrange
    const playAction: GameAction = {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'c10',
      target: { kind: 'HERO', playerId: 'ai' },
    };
    const abilityAction: GameAction = {
      type: 'ACTIVATE_ABILITY',
      playerId: 'player',
      sourceKind: 'MINION',
      instanceId: 'm1',
      abilityId: 'ping',
      target: { kind: 'HERO', playerId: 'player' },
    };

    // Act
    const remappedForPlayer = remapActionFromClient(playAction, 'player');
    const remappedPlayForAi = remapActionFromClient(playAction, 'ai');
    const remappedAbilityForAi = remapActionFromClient(abilityAction, 'ai');

    // Assert
    expect(remappedForPlayer).toEqual({
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'c10',
      target: { kind: 'HERO', playerId: 'ai' },
    });
    expect(remappedPlayForAi).toEqual({
      type: 'PLAY_CARD',
      playerId: 'ai',
      instanceId: 'c10',
      target: { kind: 'HERO', playerId: 'player' },
    });
    expect(remappedAbilityForAi).toEqual({
      type: 'ACTIVATE_ABILITY',
      playerId: 'ai',
      sourceKind: 'MINION',
      instanceId: 'm1',
      abilityId: 'ping',
      target: { kind: 'HERO', playerId: 'ai' },
    });
  });
});
