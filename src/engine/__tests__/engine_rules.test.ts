import { describe, expect, it } from 'vitest';
import {
  canMinionAttack,
  canPlayCard,
  canUseHeroPower,
  checkHeroDeath,
  createMatch,
  dispatchAction,
  HERO_POWER_COST,
  MAX_BOARD_SIZE,
  MAX_MANA_CAP,
  type GameAction,
  type GameEvent,
  type GameState,
  type MinionInstance,
} from '@/engine';

function findPlayerFirstSeed(): number {
  for (let seed = 1; seed < 200; seed++) {
    const { state } = createMatch({
      playerDeckId: 'mage_starter',
      aiDeckId: 'warrior_starter',
      aiDifficulty: 'normal',
      seed,
    });
    if (state.firstPlayer === 'player') {
      return seed;
    }
  }
  throw new Error('Could not find seed where player goes first');
}

function createStartedMatch(seed = findPlayerFirstSeed()): GameState {
  const created = createMatch({
    playerDeckId: 'mage_starter',
    aiDeckId: 'warrior_starter',
    aiDifficulty: 'normal',
    seed,
  });
  const afterP = dispatchAction(created.state, {
    type: 'CONFIRM_MULLIGAN',
    playerId: 'player',
    replaceInstanceIds: [],
  }).state;
  return dispatchAction(afterP, {
    type: 'CONFIRM_MULLIGAN',
    playerId: 'ai',
    replaceInstanceIds: [],
  }).state;
}

function makeMinion(overrides: Partial<MinionInstance> = {}): MinionInstance {
  return {
    instanceId: 'm_test_1',
    cardId: 'shield_bearer',
    ownerId: 'player',
    attack: 2,
    health: 3,
    maxHealth: 3,
    baseAttack: 2,
    baseHealth: 3,
    keywords: [],
    canAttack: true,
    summoningSickness: false,
    attacksThisTurn: 0,
    ...overrides,
  };
}

describe('Core Engine Rules, Combat, Hero Power, Stats & Determinism', () => {
  it('scales mana 1->10 across turns, refills each turn, and clears tempMana at turn start', () => {
    // Arrange
    let state = createStartedMatch();
    expect(state.players.player.maxMana).toBe(1);
    expect(state.players.player.mana).toBe(1);

    // Give player some tempMana and spend mana to verify refill & clearing
    state = {
      ...state,
      players: {
        ...state.players,
        player: {
          ...state.players.player,
          mana: 0,
          tempMana: 2,
        },
      },
    };

    // Act & Assert across 12 player turns
    for (let expectedMax = 2; expectedMax <= 12; expectedMax++) {
      state = dispatchAction(state, { type: 'END_TURN', playerId: 'player' }).state;
      state = dispatchAction(state, { type: 'END_TURN', playerId: 'ai' }).state;

      const expectedCapped = Math.min(MAX_MANA_CAP, expectedMax);
      expect(state.players.player.maxMana).toBe(expectedCapped);
      expect(state.players.player.mana).toBe(expectedCapped);
      expect(state.players.player.tempMana).toBe(0);
    }
  });

  it('enforces the 7-minion board cap and prevents playing an 8th minion', () => {
    // Arrange
    const base = createStartedMatch();
    const sevenMinions: MinionInstance[] = Array.from({ length: MAX_BOARD_SIZE }, (_, idx) =>
      makeMinion({ instanceId: `m_${idx}` }),
    );
    const state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          mana: 10,
          maxMana: 10,
          hand: [{ instanceId: 'hand_minion', cardId: 'shield_bearer' }],
          board: sevenMinions,
        },
      },
    };

    // Act
    const check = canPlayCard(state, 'player', 'hand_minion');

    // Assert
    expect(check.valid).toBe(false);
    expect(check.reason).toBe('Board is full');
    expect(() =>
      dispatchAction(state, {
        type: 'PLAY_CARD',
        playerId: 'player',
        instanceId: 'hand_minion',
      }),
    ).toThrow(/Board is full/);
  });

  it('enforces summoning sickness, refreshes on next turn, and limits minions to 1 attack per turn', () => {
    // Arrange
    const base = createStartedMatch();
    const stateWithMinionInHand: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          mana: 5,
          maxMana: 5,
          hand: [{ instanceId: 'h_sentinel', cardId: 'iron_sentinel' }],
        },
      },
    };

    // Act 1: Summon non-Charge minion
    const summonedResult = dispatchAction(stateWithMinionInHand, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'h_sentinel',
    });

    // Assert 1: Cannot attack immediately due to summoning sickness
    const summonedMinion = summonedResult.state.players.player.board[0];
    expect(summonedMinion.summoningSickness).toBe(true);
    expect(summonedMinion.canAttack).toBe(false);
    expect(canMinionAttack(summonedResult.state, 'player', summonedMinion.instanceId).valid).toBe(
      false,
    );
    expect(() =>
      dispatchAction(summonedResult.state, {
        type: 'ATTACK',
        playerId: 'player',
        attackerInstanceId: summonedMinion.instanceId,
        target: { kind: 'HERO', playerId: 'ai' },
      }),
    ).toThrow(/summoning sickness/i);

    // Act 2: Pass AI turn -> Player next turn refreshes minion
    const afterPlayerEnd = dispatchAction(summonedResult.state, {
      type: 'END_TURN',
      playerId: 'player',
    }).state;
    const nextPlayerTurn = dispatchAction(afterPlayerEnd, {
      type: 'END_TURN',
      playerId: 'ai',
    }).state;

    // Assert 2: Can attack once, then cannot attack a second time same turn
    expect(canMinionAttack(nextPlayerTurn, 'player', summonedMinion.instanceId).valid).toBe(true);
    const afterAttack = dispatchAction(nextPlayerTurn, {
      type: 'ATTACK',
      playerId: 'player',
      attackerInstanceId: summonedMinion.instanceId,
      target: { kind: 'HERO', playerId: 'ai' },
    }).state;

    expect(afterAttack.players.ai.hero.hp).toBe(28);
    const postAttackMinion = afterAttack.players.player.board[0];
    expect(postAttackMinion.attacksThisTurn).toBe(1);
    expect(postAttackMinion.canAttack).toBe(false);
    expect(canMinionAttack(afterAttack, 'player', postAttackMinion.instanceId).valid).toBe(false);
  });

  it('allows Hero Power once per turn for 2 mana, deals 1 damage to any target, and tracks heroPowerUses', () => {
    // Arrange
    const base = createStartedMatch();
    const enemyOneHp = makeMinion({
      instanceId: 'enemy_1hp',
      ownerId: 'ai',
      attack: 2,
      health: 1,
      maxHealth: 1,
    });
    const state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          mana: 3,
          maxMana: 3,
        },
        ai: {
          ...base.players.ai,
          board: [enemyOneHp],
        },
      },
    };

    // Act
    const result = dispatchAction(state, {
      type: 'USE_HERO_POWER',
      playerId: 'player',
      target: { kind: 'MINION', instanceId: 'enemy_1hp' },
    });

    // Assert
    expect(result.state.players.player.mana).toBe(3 - HERO_POWER_COST);
    expect(result.state.players.player.hero.heroPowerUsed).toBe(true);
    expect(result.state.players.ai.board).toHaveLength(0);
    expect(result.state.stats.heroPowerUses.player).toBe(1);
    expect(result.state.stats.damageDealt.player).toBe(1);
    expect(result.state.stats.minionsDestroyed.player).toBe(1);
    expect(canUseHeroPower(result.state, 'player').valid).toBe(false);
    expect(result.events.map((e) => e.type)).toEqual([
      'HERO_POWER_USED',
      'MANA_UPDATED',
      'DAMAGE_DEALT',
      'MINION_DIED',
    ]);
  });

  it('handles Win, Loss, Draw (both heroes <= 0), and Concede cleanly', () => {
    // Arrange
    const base = createStartedMatch();

    // 1. Player Win via lethal spell
    const playerWinSetup: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          mana: 4,
          maxMana: 4,
          hand: [{ instanceId: 'fb_1', cardId: 'fireball' }],
        },
        ai: {
          ...base.players.ai,
          hero: { ...base.players.ai.hero, hp: 5 },
        },
      },
    };
    const playerWin = dispatchAction(playerWinSetup, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'fb_1',
      target: { kind: 'HERO', playerId: 'ai' },
    });
    expect(playerWin.state.phase).toBe('GAME_OVER');
    expect(playerWin.state.winner).toBe('PLAYER_WIN');
    expect(playerWin.state.endReason).toBe('HP_ZERO');

    // 2. AI Win via Player Concede
    const concedeResult = dispatchAction(base, {
      type: 'CONCEDE',
      playerId: 'player',
    });
    expect(concedeResult.state.phase).toBe('GAME_OVER');
    expect(concedeResult.state.winner).toBe('AI_WIN');
    expect(concedeResult.state.endReason).toBe('CONCEDE');
    expect(concedeResult.events).toContainEqual(
      expect.objectContaining({ type: 'GAME_OVER', winner: 'AI_WIN', reason: 'CONCEDE' }),
    );

    // 3. Draw when both heroes drop to <= 0 HP
    const bothZeroDraft: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          hero: { ...base.players.player.hero, hp: 0 },
        },
        ai: {
          ...base.players.ai,
          hero: { ...base.players.ai.hero, hp: -2 },
        },
      },
    };
    const drawEvents: GameEvent[] = [];
    checkHeroDeath(bothZeroDraft, drawEvents);
    expect(bothZeroDraft.phase).toBe('GAME_OVER');
    expect(bothZeroDraft.winner).toBe('DRAW');
    expect(bothZeroDraft.endReason).toBe('HP_ZERO');
    expect(drawEvents).toContainEqual(
      expect.objectContaining({ type: 'GAME_OVER', winner: 'DRAW', reason: 'HP_ZERO' }),
    );
  });

  it('tracks MatchStats accurately across turns, cards played, damage dealt, and minions destroyed', () => {
    // Arrange
    const base = createStartedMatch();
    const playerAttacker = makeMinion({
      instanceId: 'p_att',
      ownerId: 'player',
      attack: 3,
      health: 3,
    });
    const aiDefender = makeMinion({
      instanceId: 'ai_def',
      ownerId: 'ai',
      attack: 3,
      health: 2,
    });

    let state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          mana: 5,
          maxMana: 5,
          hand: [{ instanceId: 'spark_1', cardId: 'arcane_spark' }],
          board: [playerAttacker],
        },
        ai: {
          ...base.players.ai,
          board: [aiDefender],
        },
      },
    };

    // Act: Play spell (2 dmg to AI hero), trade minions (3v3 mutual lethal), use HP (1 dmg to AI hero), end turn
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'spark_1',
      target: { kind: 'HERO', playerId: 'ai' },
    }).state;

    state = dispatchAction(state, {
      type: 'ATTACK',
      playerId: 'player',
      attackerInstanceId: 'p_att',
      target: { kind: 'MINION', instanceId: 'ai_def' },
    }).state;

    state = dispatchAction(state, {
      type: 'USE_HERO_POWER',
      playerId: 'player',
      target: { kind: 'HERO', playerId: 'ai' },
    }).state;

    state = dispatchAction(state, { type: 'END_TURN', playerId: 'player' }).state;

    // Assert
    expect(state.stats).toEqual({
      turnsPlayed: 1,
      cardsPlayed: { player: 1, ai: 0 },
      damageDealt: { player: 2 + 3 + 1, ai: 3 },
      minionsDestroyed: { player: 1, ai: 1 },
      heroPowerUses: { player: 1, ai: 0 },
    });
  });

  it('is strictly deterministic and pure (identical seeds + actions yield identical state & event sequence without mutating input)', () => {
    // Arrange
    const seed = findPlayerFirstSeed();
    const runSequence = () => {
      const created = createMatch({
        playerDeckId: 'priest_starter',
        aiDeckId: 'warrior_starter',
        aiDifficulty: 'normal',
        seed,
      });
      const snapshotBefore = JSON.stringify(created.state);
      const events: GameEvent[] = [...created.events];
      let state = created.state;

      const actions: GameAction[] = [
        {
          type: 'CONFIRM_MULLIGAN',
          playerId: 'player',
          replaceInstanceIds: [state.players.player.hand[0].instanceId],
        },
        {
          type: 'CONFIRM_MULLIGAN',
          playerId: 'ai',
          replaceInstanceIds: [],
        },
        { type: 'END_TURN', playerId: 'player' },
        { type: 'END_TURN', playerId: 'ai' },
        { type: 'END_TURN', playerId: 'player' },
      ];

      for (const action of actions) {
        const res = dispatchAction(state, action);
        state = res.state;
        events.push(...res.events);
      }

      // Ensure initial state was never mutated
      expect(JSON.stringify(created.state)).toBe(snapshotBefore);

      return { state, events };
    };

    // Act
    const runA = runSequence();
    const runB = runSequence();

    // Assert
    expect(runA.state).toEqual(runB.state);
    expect(runA.events).toEqual(runB.events);
  });
});
