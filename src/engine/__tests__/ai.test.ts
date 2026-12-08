import { describe, expect, it } from 'vitest';
import {
  computeAiMulligan,
  computeNextAiAction,
  createMatch,
  dispatchAction,
  MAX_BOARD_SIZE,
  type AiDifficulty,
  type GameAction,
  type GameState,
  type MinionInstance,
  type PlayerId,
  type TargetRef,
} from '@/engine';

function swapPlayerId(id: PlayerId): PlayerId {
  return id === 'player' ? 'ai' : 'player';
}

function swapTarget(target: TargetRef): TargetRef {
  return target.kind === 'HERO'
    ? { kind: 'HERO', playerId: swapPlayerId(target.playerId) }
    : target;
}

/**
 * Mirrors GameState so `player` sits in the `ai` slot, letting `computeNextAiAction`
 * drive both seats in full AI-vs-AI simulations.
 */
function mirrorStateForPlayerAi(state: GameState): GameState {
  return {
    ...state,
    activePlayer: swapPlayerId(state.activePlayer),
    firstPlayer: swapPlayerId(state.firstPlayer),
    players: {
      player: {
        ...state.players.ai,
        id: 'player',
        hero: { ...state.players.ai.hero, playerId: 'player' },
        board: state.players.ai.board.map((m) => ({ ...m, ownerId: 'player' })),
      },
      ai: {
        ...state.players.player,
        id: 'ai',
        hero: { ...state.players.player.hero, playerId: 'ai' },
        board: state.players.player.board.map((m) => ({ ...m, ownerId: 'ai' })),
      },
    },
  };
}

function unmirrorAction(action: GameAction): GameAction {
  switch (action.type) {
    case 'PLAY_CARD':
      return {
        ...action,
        playerId: 'player',
        target: action.target ? swapTarget(action.target) : undefined,
      };
    case 'ATTACK':
      return {
        ...action,
        playerId: 'player',
        target: swapTarget(action.target),
      };
    case 'USE_HERO_POWER':
      return {
        ...action,
        playerId: 'player',
        target: action.target ? swapTarget(action.target) : undefined,
      };
    case 'END_TURN':
      return { type: 'END_TURN', playerId: 'player' };
    case 'CONCEDE':
      return { type: 'CONCEDE', playerId: 'player' };
    case 'CONFIRM_MULLIGAN':
      return { ...action, playerId: 'player' };
  }
}

function makeMinion(overrides: Partial<MinionInstance> = {}): MinionInstance {
  return {
    instanceId: 'ai_m1',
    cardId: 'shield_bearer',
    ownerId: 'ai',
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

function createCleanAiTurnState(difficulty: AiDifficulty = 'hard'): GameState {
  for (let seed = 1; seed < 200; seed++) {
    const created = createMatch({
      playerDeckId: 'warrior_starter',
      aiDeckId: 'mage_starter',
      aiDifficulty: difficulty,
      seed,
    });
    if (created.state.firstPlayer === 'ai') {
      const s1 = dispatchAction(created.state, {
        type: 'CONFIRM_MULLIGAN',
        playerId: 'player',
        replaceInstanceIds: [],
      }).state;
      return dispatchAction(s1, {
        type: 'CONFIRM_MULLIGAN',
        playerId: 'ai',
        replaceInstanceIds: [],
      }).state;
    }
  }
  throw new Error('Could not find ai-first seed');
}

describe('Heuristic AI (Normal & Hard)', () => {
  it('completes 24 full AI-vs-AI games across all 3 Hero Classes, seeds, and difficulties with 0 illegal actions or infinite loops', () => {
    const matchups: Array<{
      pDeck: string;
      aiDeck: string;
      diff: AiDifficulty;
      seed: number;
    }> = [
      { pDeck: 'mage_starter', aiDeck: 'warrior_starter', diff: 'normal', seed: 101 },
      { pDeck: 'warrior_starter', aiDeck: 'priest_starter', diff: 'normal', seed: 102 },
      { pDeck: 'priest_starter', aiDeck: 'mage_starter', diff: 'normal', seed: 103 },
      { pDeck: 'mage_starter', aiDeck: 'mage_starter', diff: 'normal', seed: 104 },
      { pDeck: 'warrior_starter', aiDeck: 'warrior_starter', diff: 'normal', seed: 105 },
      { pDeck: 'priest_starter', aiDeck: 'priest_starter', diff: 'normal', seed: 106 },
      { pDeck: 'mage_starter', aiDeck: 'warrior_starter', diff: 'hard', seed: 201 },
      { pDeck: 'warrior_starter', aiDeck: 'priest_starter', diff: 'hard', seed: 202 },
      { pDeck: 'priest_starter', aiDeck: 'mage_starter', diff: 'hard', seed: 203 },
      { pDeck: 'mage_starter', aiDeck: 'mage_starter', diff: 'hard', seed: 204 },
      { pDeck: 'warrior_starter', aiDeck: 'warrior_starter', diff: 'hard', seed: 205 },
      { pDeck: 'priest_starter', aiDeck: 'priest_starter', diff: 'hard', seed: 206 },
      { pDeck: 'mage_starter', aiDeck: 'priest_starter', diff: 'normal', seed: 301 },
      { pDeck: 'priest_starter', aiDeck: 'warrior_starter', diff: 'normal', seed: 302 },
      { pDeck: 'warrior_starter', aiDeck: 'mage_starter', diff: 'normal', seed: 303 },
      { pDeck: 'mage_starter', aiDeck: 'priest_starter', diff: 'hard', seed: 304 },
      { pDeck: 'priest_starter', aiDeck: 'warrior_starter', diff: 'hard', seed: 305 },
      { pDeck: 'warrior_starter', aiDeck: 'mage_starter', diff: 'hard', seed: 306 },
      { pDeck: 'mage_starter', aiDeck: 'warrior_starter', diff: 'hard', seed: 401 },
      { pDeck: 'warrior_starter', aiDeck: 'mage_starter', diff: 'hard', seed: 402 },
      { pDeck: 'priest_starter', aiDeck: 'warrior_starter', diff: 'hard', seed: 403 },
      { pDeck: 'mage_starter', aiDeck: 'priest_starter', diff: 'normal', seed: 404 },
      { pDeck: 'warrior_starter', aiDeck: 'priest_starter', diff: 'hard', seed: 405 },
      { pDeck: 'priest_starter', aiDeck: 'mage_starter', diff: 'hard', seed: 406 },
    ];

    for (const { pDeck, aiDeck, diff, seed } of matchups) {
      // Arrange
      const created = createMatch({
        playerDeckId: pDeck,
        aiDeckId: aiDeck,
        aiDifficulty: diff,
        seed,
      });

      const pReplace = computeAiMulligan(created.state, 'player');
      let state = dispatchAction(created.state, {
        type: 'CONFIRM_MULLIGAN',
        playerId: 'player',
        replaceInstanceIds: pReplace,
      }).state;

      const aiReplace = computeAiMulligan(state, 'ai');
      state = dispatchAction(state, {
        type: 'CONFIRM_MULLIGAN',
        playerId: 'ai',
        replaceInstanceIds: aiReplace,
      }).state;

      // Act: Drive complete match with a strict step limit
      let steps = 0;
      const MAX_STEPS = 800;
      while (state.phase === 'PLAYING' && steps < MAX_STEPS) {
        steps += 1;
        let action: GameAction;
        if (state.activePlayer === 'ai') {
          action = computeNextAiAction(state, diff) ?? { type: 'END_TURN', playerId: 'ai' };
        } else {
          const mirrored = mirrorStateForPlayerAi(state);
          const aiChosen = computeNextAiAction(mirrored, diff) ?? {
            type: 'END_TURN',
            playerId: 'ai',
          };
          action = unmirrorAction(aiChosen);
        }

        state = dispatchAction(state, action).state;
      }

      // Assert
      expect(state.phase, `Game did not terminate for seed=${seed}`).toBe('GAME_OVER');
      expect(['PLAYER_WIN', 'AI_WIN', 'DRAW']).toContain(state.winner);
      expect(steps).toBeLessThan(MAX_STEPS);
    }
  });

  it('Hard AI finds and executes multi-step Lethal through Taunt using Charge, burn spells, and Hero Power', () => {
    // Arrange: Player hero at 9 HP behind a 2-HP Taunt.
    // AI has: 1 ready 3/2 minion, 7 mana, Fireball (4 mana, 5 dmg), Swift Raider (2 mana, 3/1 Charge),
    // and Hero Power available (2 mana, 1 dmg).
    // Clear Taunt with 3/2 (or Frost/Fireball? Wait: 3/2 hits 2-HP Taunt -> Taunt dies;
    // then Fireball (5 dmg) + Swift Raider (3 dmg) = 8? Wait: 4+2=6 mana -> +1 HP? No, 4+2+2=8 mana.
    // Give AI 8 mana: 3/2 clears 2-HP Taunt -> Fireball (4 mana, 5 dmg to face) -> Swift Raider (2 mana, 3 dmg face) -> Hero Power (2 mana, 1 dmg face) = 9 lethal!
    const base = createCleanAiTurnState('hard');
    const aiAttacker = makeMinion({
      instanceId: 'ai_att',
      ownerId: 'ai',
      attack: 3,
      health: 3,
    });
    const playerTaunt = makeMinion({
      instanceId: 'p_taunt',
      cardId: 'iron_sentinel',
      ownerId: 'player',
      attack: 2,
      health: 2,
      keywords: ['TAUNT'],
    });

    let state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          hero: { ...base.players.player.hero, hp: 9 },
          board: [playerTaunt],
        },
        ai: {
          ...base.players.ai,
          mana: 8,
          maxMana: 8,
          board: [aiAttacker],
          hand: [
            { instanceId: 'ai_fb', cardId: 'fireball' },
            { instanceId: 'ai_sr', cardId: 'swift_raider' },
          ],
        },
      },
    };

    // Act: Execute Hard AI actions for this turn
    let guard = 0;
    while (state.phase === 'PLAYING' && state.activePlayer === 'ai' && guard < 15) {
      guard += 1;
      const action = computeNextAiAction(state, 'hard');
      if (!action || action.type === 'END_TURN') break;
      state = dispatchAction(state, action).state;
    }

    // Assert: AI found lethal on this exact turn
    expect(state.phase).toBe('GAME_OVER');
    expect(state.winner).toBe('AI_WIN');
  });

  it('AI respects TAUNT and does not crash on empty hand, empty board, or full board', () => {
    // Arrange 1: AI has empty hand + ready attacker vs player Taunt
    const base = createCleanAiTurnState('normal');
    const aiMinion = makeMinion({ instanceId: 'ai_m', ownerId: 'ai', attack: 4, health: 4 });
    const playerTaunt = makeMinion({
      instanceId: 'p_taunt',
      cardId: 'stone_golem',
      ownerId: 'player',
      attack: 2,
      health: 5,
      keywords: ['TAUNT'],
    });

    const tauntState: GameState = {
      ...base,
      players: {
        ...base.players,
        player: { ...base.players.player, board: [playerTaunt] },
        ai: { ...base.players.ai, mana: 0, maxMana: 1, hand: [], board: [aiMinion] },
      },
    };

    // Act 1
    const action1 = computeNextAiAction(tauntState, 'normal');
    const hardAction1 = computeNextAiAction(tauntState, 'hard');

    // Assert 1: Both difficulties attack the Taunt minion
    expect(action1).toEqual({
      type: 'ATTACK',
      playerId: 'ai',
      attackerInstanceId: 'ai_m',
      target: { kind: 'MINION', instanceId: 'p_taunt' },
    });
    expect(hardAction1).toEqual({
      type: 'ATTACK',
      playerId: 'ai',
      attackerInstanceId: 'ai_m',
      target: { kind: 'MINION', instanceId: 'p_taunt' },
    });

    // Arrange 2: Full board (7 minions, all exhausted) + minion-only hand -> must cleanly END_TURN
    const fullBoard = Array.from({ length: MAX_BOARD_SIZE }, (_, idx) =>
      makeMinion({
        instanceId: `full_${idx}`,
        ownerId: 'ai',
        canAttack: false,
        attacksThisTurn: 1,
      }),
    );
    const fullBoardState: GameState = {
      ...base,
      players: {
        ...base.players,
        ai: {
          ...base.players.ai,
          mana: 1,
          maxMana: 1,
          board: fullBoard,
          hand: [{ instanceId: 'h_imp', cardId: 'ember_imp' }],
          hero: { ...base.players.ai.hero, heroPowerUsed: true },
        },
      },
    };

    // Act 2
    const endNormal = computeNextAiAction(fullBoardState, 'normal');
    const endHard = computeNextAiAction(fullBoardState, 'hard');

    // Assert 2
    expect(endNormal).toEqual({ type: 'END_TURN', playerId: 'ai' });
    expect(endHard).toEqual({ type: 'END_TURN', playerId: 'ai' });
  });
});
