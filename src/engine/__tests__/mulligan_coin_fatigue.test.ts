import { describe, expect, it } from 'vitest';
import {
  createEmptyManaPool,
  createMatch,
  DECK_SIZE,
  dispatchAction,
  getOpponentId,
  getTotalAvailableMana,
  MAX_HAND_SIZE,
  MAX_MANA_PER_COLOR,
  STARTING_HERO_HP,
  type GameState,
  type ManaPool,
} from '@/engine';

function findSeedWithFirstPlayer(targetFirst: 'player' | 'ai'): number {
  for (let seed = 1; seed < 200; seed++) {
    const { state } = createMatch({
      playerDeckId: 'red_deck',
      aiDeckId: 'blue_deck',
      aiDifficulty: 'normal',
      seed,
    });
    if (state.firstPlayer === targetFirst) {
      return seed;
    }
  }
  throw new Error(`Could not find seed for firstPlayer=${targetFirst}`);
}

function startPlayingMatch(seed = findSeedWithFirstPlayer('player')): GameState {
  const created = createMatch({
    playerDeckId: 'red_deck',
    aiDeckId: 'green_deck',
    aiDifficulty: 'normal',
    seed,
  });
  const afterP1 = dispatchAction(created.state, {
    type: 'CONFIRM_MULLIGAN',
    playerId: 'player',
    replaceInstanceIds: [],
  }).state;
  return dispatchAction(afterP1, {
    type: 'CONFIRM_MULLIGAN',
    playerId: 'ai',
    replaceInstanceIds: [],
  }).state;
}

function poolOf(partial: Partial<ManaPool>): ManaPool {
  return { ...createEmptyManaPool(), ...partial };
}

describe('Mulligan, 30 Starting Life, MANA_PICK, The Coin, Hand Burn & Fatigue', () => {
  it('starts both players at 30 Life and coin flip assigns firstPlayer deterministically', () => {
    // Arrange
    const playerSeed = findSeedWithFirstPlayer('player');
    const aiSeed = findSeedWithFirstPlayer('ai');

    // Act
    const pMatch = createMatch({
      playerDeckId: 'red_deck',
      aiDeckId: 'blue_deck',
      aiDifficulty: 'normal',
      seed: playerSeed,
    });
    const aiMatch = createMatch({
      playerDeckId: 'red_deck',
      aiDeckId: 'blue_deck',
      aiDifficulty: 'normal',
      seed: aiSeed,
    });

    // Assert
    expect(STARTING_HERO_HP).toBe(30);
    expect(pMatch.state.players.player.hero.hp).toBe(30);
    expect(pMatch.state.players.ai.hero.hp).toBe(30);
    expect(pMatch.state.players.player.hero.armor).toBe(0);
    expect(pMatch.state.players.ai.hero.armor).toBe(0);
    expect(pMatch.state.firstPlayer).toBe('player');
    expect(pMatch.state.activePlayer).toBe('player');
    expect(aiMatch.state.firstPlayer).toBe('ai');
    expect(aiMatch.state.activePlayer).toBe('ai');
    expect(pMatch.events[0]).toMatchObject({
      type: 'GAME_STARTED',
      firstPlayer: 'player',
      playerColor: 'RED',
      aiColor: 'BLUE',
      playerColors: ['RED'],
      aiColors: ['BLUE'],
    });
  });

  it('deals 3 mulligan cards to firstPlayer and 4 mulligan cards to secondPlayer from 30-card decks', () => {
    // Arrange
    const seed = findSeedWithFirstPlayer('player');

    // Act
    const { state } = createMatch({
      playerDeckId: 'white_deck',
      aiDeckId: 'black_deck',
      aiDifficulty: 'normal',
      seed,
    });

    // Assert
    expect(DECK_SIZE).toBe(30);
    expect(state.phase).toBe('MULLIGAN');
    expect(state.players.player.hand).toHaveLength(3);
    expect(state.players.player.deck).toHaveLength(27);
    expect(state.players.ai.hand).toHaveLength(4);
    expect(state.players.ai.deck).toHaveLength(26);
  });

  it('replaces selected mulligan cards and reshuffles replaced cards back into the deck', () => {
    // Arrange
    const seed = findSeedWithFirstPlayer('player');
    const { state } = createMatch({
      playerDeckId: 'white_deck',
      aiDeckId: 'black_deck',
      aiDifficulty: 'normal',
      seed,
    });
    const toReplace = state.players.player.hand.slice(0, 2).map((c) => c.instanceId);
    const keptId = state.players.player.hand[2].instanceId;

    // Act
    const result = dispatchAction(state, {
      type: 'CONFIRM_MULLIGAN',
      playerId: 'player',
      replaceInstanceIds: toReplace,
    });

    // Assert
    const pState = result.state.players.player;
    expect(pState.mulliganDone).toBe(true);
    expect(pState.hand).toHaveLength(3);
    expect(pState.deck).toHaveLength(27);
    expect(pState.hand.some((c) => c.instanceId === keptId)).toBe(true);
    for (const oldId of toReplace) {
      expect(pState.hand.some((c) => c.instanceId === oldId)).toBe(false);
      expect(pState.deck.some((c) => c.instanceId === oldId)).toBe(true);
    }
    expect(result.events).toHaveLength(1);
    expect(result.events[0]).toMatchObject({
      type: 'MULLIGAN_RESOLVED',
      playerId: 'player',
      replacedCount: 2,
    });
  });

  it('grants The Coin to secondPlayer, starts Turn 1 in MANA_PICK, and enters MAIN_1 after PICK_TURN_MANA', () => {
    // Arrange
    const seed = findSeedWithFirstPlayer('player');
    const created = createMatch({
      playerDeckId: 'red_deck',
      aiDeckId: 'blue_deck',
      aiDifficulty: 'normal',
      seed,
    });

    // Act
    const afterPlayer = dispatchAction(created.state, {
      type: 'CONFIRM_MULLIGAN',
      playerId: 'player',
      replaceInstanceIds: [],
    });
    const afterBoth = dispatchAction(afterPlayer.state, {
      type: 'CONFIRM_MULLIGAN',
      playerId: 'ai',
      replaceInstanceIds: [],
    });

    // Assert Turn 1 starts in MANA_PICK with 1 drawn card
    const s = afterBoth.state;
    expect(s.phase).toBe('PLAYING');
    expect(s.turnStep).toBe('MANA_PICK');
    expect(s.turnNumber).toBe(1);
    expect(s.activePlayer).toBe('player');
    expect(getTotalAvailableMana(s.players.player.manaPool)).toBe(0);
    expect(s.players.player.hand).toHaveLength(4);
    expect(s.players.player.deck).toHaveLength(26);

    const secondPlayerId = getOpponentId(s.firstPlayer);
    expect(secondPlayerId).toBe('ai');
    expect(s.players.ai.hand).toHaveLength(5);
    expect(s.players.ai.hand.some((c) => c.cardId === 'the_coin')).toBe(true);

    // Pick RED mana -> transitions to MAIN_1 with 1/1 RED mana
    const afterPick = dispatchAction(s, {
      type: 'PICK_TURN_MANA',
      playerId: 'player',
      color: 'RED',
    });
    expect(afterPick.state.turnStep).toBe('MAIN_1');
    expect(afterPick.state.players.player.manaPool.RED).toBe(1);
    expect(afterPick.state.players.player.maxManaPool.RED).toBe(1);
    expect(afterPick.state.players.player.manaPickedThisTurn).toBe(true);
  });

  it('plays The Coin for +1 temp primary mana normally and caps manaPool at 40 per color', () => {
    // Arrange
    const aiFirstSeed = findSeedWithFirstPlayer('ai');
    let state = startPlayingMatch(aiFirstSeed);
    state = dispatchAction(state, {
      type: 'PICK_TURN_MANA',
      playerId: 'ai',
      color: 'GREEN',
    }).state;
    state = dispatchAction(state, { type: 'END_TURN', playerId: 'ai' }).state;
    state = dispatchAction(state, {
      type: 'PICK_TURN_MANA',
      playerId: 'player',
      color: 'RED',
    }).state;

    const coinInstance = state.players.player.hand.find((c) => c.cardId === 'the_coin')!;
    expect(coinInstance).toBeDefined();

    // Act 1: Play The Coin at 1/1 RED mana
    const afterCoin = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: coinInstance.instanceId,
    });

    // Assert 1 (the_coin is non-collectible so it does not enter graveyard)
    expect(afterCoin.state.players.player.manaPool.RED).toBe(2);
    expect(afterCoin.state.players.player.maxManaPool.RED).toBe(1);
    expect(afterCoin.state.players.player.graveyard).toHaveLength(0);

    // Act 2: Cap at 40 mana per color
    const fortyManaState: GameState = {
      ...state,
      players: {
        ...state.players,
        player: {
          ...state.players.player,
          manaPool: poolOf({ RED: MAX_MANA_PER_COLOR }),
          maxManaPool: poolOf({ RED: MAX_MANA_PER_COLOR }),
        },
      },
    };
    const atCap = dispatchAction(fortyManaState, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: coinInstance.instanceId,
    });

    // Assert 2
    expect(atCap.state.players.player.manaPool.RED).toBe(MAX_MANA_PER_COLOR);
  });

  it('deals escalating fatigue damage (1, 2, 3...) when drawing from an empty deck and ends game on lethal fatigue', () => {
    // Arrange
    let base = startPlayingMatch();
    base = dispatchAction(base, {
      type: 'PICK_TURN_MANA',
      playerId: 'player',
      color: 'RED',
    }).state;

    const emptyDeckState: GameState = {
      ...base,
      activePlayer: 'ai',
      turnStep: 'MAIN_1',
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          deck: [],
          hand: [],
          fatigueCounter: 0,
          hero: { ...base.players.player.hero, hp: 6 },
        },
      },
    };

    // Act & Assert
    const f1 = dispatchAction(emptyDeckState, { type: 'END_TURN', playerId: 'ai' });
    expect(f1.state.players.player.fatigueCounter).toBe(1);
    expect(f1.state.players.player.hero.hp).toBe(5);

    const pPicked1 = dispatchAction(f1.state, {
      type: 'PICK_TURN_MANA',
      playerId: 'player',
      color: 'RED',
    }).state;
    const afterP1 = dispatchAction(pPicked1, { type: 'END_TURN', playerId: 'player' }).state;
    const aiPicked1 = dispatchAction(afterP1, {
      type: 'PICK_TURN_MANA',
      playerId: 'ai',
      color: 'GREEN',
    }).state;
    const f2 = dispatchAction(aiPicked1, { type: 'END_TURN', playerId: 'ai' });
    expect(f2.state.players.player.fatigueCounter).toBe(2);
    expect(f2.state.players.player.hero.hp).toBe(3);

    const pPicked2 = dispatchAction(f2.state, {
      type: 'PICK_TURN_MANA',
      playerId: 'player',
      color: 'RED',
    }).state;
    const afterP2 = dispatchAction(pPicked2, { type: 'END_TURN', playerId: 'player' }).state;
    const aiPicked2 = dispatchAction(afterP2, {
      type: 'PICK_TURN_MANA',
      playerId: 'ai',
      color: 'GREEN',
    }).state;
    const f3 = dispatchAction(aiPicked2, { type: 'END_TURN', playerId: 'ai' });
    expect(f3.state.players.player.fatigueCounter).toBe(3);
    expect(f3.state.players.player.hero.hp).toBe(0);
    expect(f3.state.phase).toBe('GAME_OVER');
    expect(f3.state.winner).toBe('AI_WIN');
  });

  it('burns drawn card into graveyard when hand size is already 10', () => {
    // Arrange
    let base = startPlayingMatch();
    base = dispatchAction(base, {
      type: 'PICK_TURN_MANA',
      playerId: 'player',
      color: 'RED',
    }).state;

    const player = base.players.player;
    const fullHand = Array.from({ length: MAX_HAND_SIZE }, (_, idx) => ({
      instanceId: `full_${idx}`,
      cardId: 'ember_goblin',
    }));
    const topDeckCard = player.deck[0];
    const initialDeckLen = player.deck.length;

    const fullHandState: GameState = {
      ...base,
      activePlayer: 'ai',
      turnStep: 'MAIN_1',
      players: {
        ...base.players,
        player: {
          ...player,
          hand: fullHand,
        },
      },
    };

    // Act
    const result = dispatchAction(fullHandState, { type: 'END_TURN', playerId: 'ai' });

    // Assert
    expect(result.state.players.player.hand).toHaveLength(MAX_HAND_SIZE);
    expect(
      result.state.players.player.hand.some((c) => c.instanceId === topDeckCard.instanceId),
    ).toBe(false);
    expect(result.state.players.player.deck).toHaveLength(initialDeckLen - 1);
    expect(
      result.state.players.player.graveyard.some((c) => c.instanceId === topDeckCard.instanceId),
    ).toBe(true);
    expect(result.events).toContainEqual(
      expect.objectContaining({
        type: 'CARD_BURNED',
        playerId: 'player',
        instanceId: topDeckCard.instanceId,
        cardId: topDeckCard.cardId,
        reason: 'HAND_FULL',
      }),
    );
  });
});
