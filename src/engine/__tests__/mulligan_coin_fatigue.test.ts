import { describe, expect, it } from 'vitest';
import {
  createMatch,
  dispatchAction,
  getOpponentId,
  MAX_HAND_SIZE,
  MAX_MANA_CAP,
  STARTING_HERO_HP,
  type GameState,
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

describe('Mulligan, 20 Starting Life, The Coin, Hand Burn & Fatigue', () => {
  it('starts both players at 20 Life and coin flip assigns firstPlayer deterministically', () => {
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
    expect(STARTING_HERO_HP).toBe(20);
    expect(pMatch.state.players.player.hero.hp).toBe(20);
    expect(pMatch.state.players.ai.hero.hp).toBe(20);
    expect(pMatch.state.firstPlayer).toBe('player');
    expect(pMatch.state.activePlayer).toBe('player');
    expect(aiMatch.state.firstPlayer).toBe('ai');
    expect(aiMatch.state.activePlayer).toBe('ai');
    expect(pMatch.events[0]).toMatchObject({
      type: 'GAME_STARTED',
      firstPlayer: 'player',
      playerColor: 'RED',
      aiColor: 'BLUE',
    });
  });

  it('deals 3 mulligan cards to firstPlayer and 4 mulligan cards to secondPlayer', () => {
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
    expect(state.phase).toBe('MULLIGAN');
    expect(state.players.player.hand).toHaveLength(3);
    expect(state.players.player.deck).toHaveLength(17);
    expect(state.players.ai.hand).toHaveLength(4);
    expect(state.players.ai.deck).toHaveLength(16);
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
    expect(pState.deck).toHaveLength(17);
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

  it('grants The Coin to secondPlayer and starts Turn 1 in MAIN_1 with 1/1 mana and 1 drawn card', () => {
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

    // Assert
    const s = afterBoth.state;
    expect(s.phase).toBe('PLAYING');
    expect(s.turnStep).toBe('MAIN_1');
    expect(s.turnNumber).toBe(1);
    expect(s.activePlayer).toBe('player');
    expect(s.players.player.mana).toBe(1);
    expect(s.players.player.maxMana).toBe(1);
    expect(s.players.player.hand).toHaveLength(4);
    expect(s.players.player.deck).toHaveLength(16);

    const secondPlayerId = getOpponentId(s.firstPlayer);
    expect(secondPlayerId).toBe('ai');
    expect(s.players.ai.hand).toHaveLength(5);
    expect(s.players.ai.hand.some((c) => c.cardId === 'the_coin')).toBe(true);
  });

  it('plays The Coin for +1 tempMana normally and caps spendable mana at 10', () => {
    // Arrange
    const aiFirstSeed = findSeedWithFirstPlayer('ai');
    let state = startPlayingMatch(aiFirstSeed);
    state = dispatchAction(state, { type: 'END_TURN', playerId: 'ai' }).state;

    const coinInstance = state.players.player.hand.find((c) => c.cardId === 'the_coin')!;
    expect(coinInstance).toBeDefined();

    // Act 1: Play The Coin at 1/1 mana
    const afterCoin = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: coinInstance.instanceId,
    });

    // Assert 1
    expect(afterCoin.state.players.player.mana).toBe(2);
    expect(afterCoin.state.players.player.maxMana).toBe(1);
    expect(afterCoin.state.players.player.tempMana).toBe(1);

    // Act 2: Cap at 10 mana
    const tenManaState: GameState = {
      ...state,
      players: {
        ...state.players,
        player: {
          ...state.players.player,
          mana: MAX_MANA_CAP,
          maxMana: MAX_MANA_CAP,
          tempMana: 0,
        },
      },
    };
    const atCap = dispatchAction(tenManaState, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: coinInstance.instanceId,
    });

    // Assert 2
    expect(atCap.state.players.player.mana).toBe(MAX_MANA_CAP);
    expect(atCap.state.players.player.tempMana).toBe(0);
  });

  it('deals escalating fatigue damage (1, 2, 3...) when drawing from an empty deck and ends game on lethal fatigue', () => {
    // Arrange
    const base = startPlayingMatch();
    const emptyDeckState: GameState = {
      ...base,
      activePlayer: 'ai',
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

    const afterP1 = dispatchAction(f1.state, { type: 'END_TURN', playerId: 'player' }).state;
    const f2 = dispatchAction(afterP1, { type: 'END_TURN', playerId: 'ai' });
    expect(f2.state.players.player.fatigueCounter).toBe(2);
    expect(f2.state.players.player.hero.hp).toBe(3);

    const afterP2 = dispatchAction(f2.state, { type: 'END_TURN', playerId: 'player' }).state;
    const f3 = dispatchAction(afterP2, { type: 'END_TURN', playerId: 'ai' });
    expect(f3.state.players.player.fatigueCounter).toBe(3);
    expect(f3.state.players.player.hero.hp).toBe(0);
    expect(f3.state.phase).toBe('GAME_OVER');
    expect(f3.state.winner).toBe('AI_WIN');
  });

  it('burns drawn card without adding it to hand when hand size is already 10', () => {
    // Arrange
    const base = startPlayingMatch();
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
