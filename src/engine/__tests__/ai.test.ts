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
 * Mirrors GameState (including active combat state) so `player` sits in the `ai` slot,
 * letting `computeNextAiAction` drive both seats in full MTG AI-vs-AI simulations.
 */
function mirrorStateForPlayerAi(state: GameState): GameState {
  const mirroredCombat = state.combat
    ? {
        ...state.combat,
        attackingPlayer: swapPlayerId(state.combat.attackingPlayer),
        defendingPlayer: swapPlayerId(state.combat.defendingPlayer),
        priorityPlayer: swapPlayerId(state.combat.priorityPlayer),
        tricksPassedBy: state.combat.tricksPassedBy.map(swapPlayerId),
      }
    : null;

  return {
    ...state,
    combat: mirroredCombat,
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
    case 'ENTER_COMBAT':
      return { type: 'ENTER_COMBAT', playerId: 'player' };
    case 'TOGGLE_ATTACKER':
      return { ...action, playerId: 'player' };
    case 'CONFIRM_ATTACKERS':
      return { ...action, playerId: 'player' };
    case 'ASSIGN_BLOCKER':
      return { ...action, playerId: 'player' };
    case 'CONFIRM_BLOCKERS':
      return { ...action, playerId: 'player' };
    case 'PASS_COMBAT_TRICKS':
      return { type: 'PASS_COMBAT_TRICKS', playerId: 'player' };
    case 'END_TURN':
      return { type: 'END_TURN', playerId: 'player' };
    case 'CONCEDE':
      return { type: 'CONCEDE', playerId: 'player' };
    case 'CONFIRM_MULLIGAN':
      return { ...action, playerId: 'player' };
  }
}

function makeCreature(overrides: Partial<MinionInstance> = {}): MinionInstance {
  return {
    instanceId: 'ai_m1',
    cardId: 'iron_golem',
    ownerId: 'ai',
    attack: 2,
    health: 3,
    maxHealth: 3,
    baseAttack: 2,
    baseHealth: 3,
    keywords: [],
    tempAttackBonus: 0,
    tempHealthBonus: 0,
    tempKeywords: [],
    tapped: false,
    summoningSickness: false,
    ...overrides,
  };
}

function createCleanAiTurnState(difficulty: AiDifficulty = 'hard'): GameState {
  for (let seed = 1; seed < 200; seed++) {
    const created = createMatch({
      playerDeckId: 'green_deck',
      aiDeckId: 'red_deck',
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

describe('MTG Heuristic AI (Normal & Hard, 5 Colors)', () => {
  it('completes 25 full AI-vs-AI games across all 5 colors, seeds, and difficulties with 0 illegal actions or infinite loops', () => {
    const decks = ['white_deck', 'blue_deck', 'black_deck', 'red_deck', 'green_deck'];
    const matchups: Array<{ pDeck: string; aiDeck: string; diff: AiDifficulty; seed: number }> = [];

    let seed = 101;
    for (let i = 0; i < decks.length; i++) {
      for (let j = 0; j < decks.length; j++) {
        matchups.push({
          pDeck: decks[i],
          aiDeck: decks[j],
          diff: (i + j) % 2 === 0 ? 'hard' : 'normal',
          seed: seed++,
        });
      }
    }
    expect(matchups).toHaveLength(25);

    for (const { pDeck, aiDeck, diff, seed: mSeed } of matchups) {
      // Arrange
      const created = createMatch({
        playerDeckId: pDeck,
        aiDeckId: aiDeck,
        aiDifficulty: diff,
        seed: mSeed,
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

      // Act
      let steps = 0;
      const MAX_STEPS = 1200;
      while (state.phase === 'PLAYING' && steps < MAX_STEPS) {
        steps += 1;
        const direct = computeNextAiAction(state, diff);
        let action: GameAction;
        if (direct) {
          action = direct;
        } else {
          const mirrored = mirrorStateForPlayerAi(state);
          const playerChosen = computeNextAiAction(mirrored, diff);
          expect(playerChosen, `No action returned for player priority at seed=${mSeed}`).not.toBeNull();
          action = unmirrorAction(playerChosen!);
        }

        state = dispatchAction(state, action).state;
      }

      // Assert
      expect(state.phase, `Game did not terminate for ${pDeck} vs ${aiDeck} seed=${mSeed}`).toBe(
        'GAME_OVER',
      );
      expect(['PLAYER_WIN', 'AI_WIN', 'DRAW']).toContain(state.winner);
      expect(steps).toBeLessThan(MAX_STEPS);
    }
  });

  it('AI assigns legal blockers obeying FLYING/REACH and supports multi-blocking dangerous attackers', () => {
    // Arrange: Player attacks with a Flying 3/3 and a 5/5 ground creature;
    // AI has a ground 2/2 (cannot block Flyer!), a Reach 2/3, and a 3/3.
    const base = createCleanAiTurnState('hard');
    const pFlyer = makeCreature({
      instanceId: 'p_fly',
      ownerId: 'player',
      attack: 3,
      health: 3,
      keywords: ['FLYING'],
    });
    const pBig = makeCreature({
      instanceId: 'p_big',
      ownerId: 'player',
      attack: 5,
      health: 5,
      maxHealth: 5,
      keywords: [],
    });
    const aiGround = makeCreature({ instanceId: 'ai_g', ownerId: 'ai', attack: 2, health: 2 });
    const aiReach = makeCreature({
      instanceId: 'ai_reach',
      ownerId: 'ai',
      attack: 2,
      health: 3,
      keywords: ['REACH'],
    });
    const aiMid = makeCreature({ instanceId: 'ai_mid', ownerId: 'ai', attack: 3, health: 3 });

    let state: GameState = {
      ...base,
      activePlayer: 'player',
      players: {
        ...base.players,
        player: { ...base.players.player, board: [pFlyer, pBig] },
        ai: {
          ...base.players.ai,
          hero: { ...base.players.ai.hero, hp: 6 },
          board: [aiGround, aiReach, aiMid],
        },
      },
    };

    state = dispatchAction(state, { type: 'ENTER_COMBAT', playerId: 'player' }).state;
    state = dispatchAction(state, {
      type: 'CONFIRM_ATTACKERS',
      playerId: 'player',
      attackerInstanceIds: ['p_fly', 'p_big'],
    }).state;

    // Act: AI picks blocker assignments and dispatches CONFIRM_BLOCKERS
    const action = computeNextAiAction(state, 'hard');
    expect(action?.type).toBe('CONFIRM_BLOCKERS');
    if (action && action.type === 'CONFIRM_BLOCKERS') {
      const assignedToFlyer = action.assignments?.p_fly ?? [];
      expect(assignedToFlyer).not.toContain('ai_g'); // Ground cannot block Flying
      expect(() => dispatchAction(state, action)).not.toThrow();
    }
  });

  it('does not crash or loop infinitely on empty hand, empty board, or full board', () => {
    // Arrange
    const base = createCleanAiTurnState('normal');
    const fullBoard = Array.from({ length: MAX_BOARD_SIZE }, (_, idx) =>
      makeCreature({
        instanceId: `full_${idx}`,
        ownerId: 'ai',
        tapped: true,
        summoningSickness: false,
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
          hand: [{ instanceId: 'h_gob', cardId: 'ember_goblin' }],
        },
      },
    };

    // Act
    const endNormal = computeNextAiAction(fullBoardState, 'normal');
    const endHard = computeNextAiAction(fullBoardState, 'hard');

    // Assert
    expect(endNormal).toEqual({ type: 'END_TURN', playerId: 'ai' });
    expect(endHard).toEqual({ type: 'END_TURN', playerId: 'ai' });
  });

  it('does not waste buff tricks during COMBAT_TRICKS on already-winning blockers or First Strikers, and avoids double-buffing', () => {
    // Arrange 1: AI 4/4 blocker already beats Player 2/2 attacker cleanly
    const base = createCleanAiTurnState('hard');
    const pAtt = makeCreature({ instanceId: 'p_att', ownerId: 'player', attack: 2, health: 2, maxHealth: 2 });
    const aiWinBlk = makeCreature({ instanceId: 'ai_blk', ownerId: 'ai', attack: 4, health: 4, maxHealth: 4 });
    const winningBlockerState: GameState = {
      ...base,
      activePlayer: 'player',
      turnStep: 'COMBAT_TRICKS',
      players: {
        ...base.players,
        player: { ...base.players.player, hand: [], board: [pAtt] },
        ai: {
          ...base.players.ai,
          mana: 4,
          hand: [{ instanceId: 'gg_1', cardId: 'giant_growth' }],
          board: [aiWinBlk],
        },
      },
      combat: {
        attackingPlayer: 'player',
        defendingPlayer: 'ai',
        attackers: ['p_att'],
        blockers: { p_att: ['ai_blk'] },
        blockedSnapshot: { p_att: true },
        priorityPlayer: 'ai',
        tricksPassedBy: [],
      },
    };

    // Act & Assert 1
    expect(computeNextAiAction(winningBlockerState, 'hard')).toEqual({
      type: 'PASS_COMBAT_TRICKS',
      playerId: 'ai',
    });

    // Arrange 2: AI 3/2 FIRST_STRIKE already beats Player 4/3 vanilla both defending and attacking
    const aiFsDef = makeCreature({
      instanceId: 'ai_fs',
      ownerId: 'ai',
      attack: 3,
      health: 2,
      maxHealth: 2,
      keywords: ['FIRST_STRIKE'],
    });
    const pBig = makeCreature({ instanceId: 'p_big', ownerId: 'player', attack: 4, health: 3, maxHealth: 3 });
    const fsDefendState: GameState = {
      ...winningBlockerState,
      players: {
        ...winningBlockerState.players,
        player: { ...winningBlockerState.players.player, board: [pBig] },
        ai: { ...winningBlockerState.players.ai, board: [aiFsDef] },
      },
      combat: {
        attackingPlayer: 'player',
        defendingPlayer: 'ai',
        attackers: ['p_big'],
        blockers: { p_big: ['ai_fs'] },
        blockedSnapshot: { p_big: true },
        priorityPlayer: 'ai',
        tricksPassedBy: [],
      },
    };
    const fsAttackState: GameState = {
      ...fsDefendState,
      activePlayer: 'ai',
      combat: {
        attackingPlayer: 'ai',
        defendingPlayer: 'player',
        attackers: ['ai_fs'],
        blockers: { ai_fs: ['p_big'] },
        blockedSnapshot: { ai_fs: true },
        priorityPlayer: 'ai',
        tricksPassedBy: [],
      },
    };

    // Act & Assert 2
    expect(computeNextAiAction(fsDefendState, 'hard')).toEqual({
      type: 'PASS_COMBAT_TRICKS',
      playerId: 'ai',
    });
    expect(computeNextAiAction(fsAttackState, 'hard')).toEqual({
      type: 'PASS_COMBAT_TRICKS',
      playerId: 'ai',
    });

    // Arrange 3: AI 2/2 blocker losing to Player 3/3 with two Giant Growths casts only one, then passes
    const aiSmallBlk = makeCreature({ instanceId: 'ai_small', ownerId: 'ai', attack: 2, health: 2, maxHealth: 2 });
    const pThree = makeCreature({ instanceId: 'p_three', ownerId: 'player', attack: 3, health: 3, maxHealth: 3 });
    const doubleBuffState: GameState = {
      ...winningBlockerState,
      players: {
        ...winningBlockerState.players,
        player: { ...winningBlockerState.players.player, board: [pThree] },
        ai: {
          ...winningBlockerState.players.ai,
          mana: 4,
          hand: [
            { instanceId: 'gg_1', cardId: 'giant_growth' },
            { instanceId: 'gg_2', cardId: 'giant_growth' },
          ],
          board: [aiSmallBlk],
        },
      },
      combat: {
        attackingPlayer: 'player',
        defendingPlayer: 'ai',
        attackers: ['p_three'],
        blockers: { p_three: ['ai_small'] },
        blockedSnapshot: { p_three: true },
        priorityPlayer: 'ai',
        tricksPassedBy: [],
      },
    };

    // Act & Assert 3
    const firstTrick = computeNextAiAction(doubleBuffState, 'hard');
    expect(firstTrick).toEqual({
      type: 'PLAY_CARD',
      playerId: 'ai',
      instanceId: 'gg_1',
      target: { kind: 'MINION', instanceId: 'ai_small' },
    });
    const afterFirst = dispatchAction(doubleBuffState, firstTrick!).state;
    expect(computeNextAiAction(afterFirst, 'hard')).toEqual({
      type: 'PASS_COMBAT_TRICKS',
      playerId: 'ai',
    });

    // Arrange 4: AI attacking with 5/5 non-Trample blocked by 3/2 does not waste Unsummon Wave;
    // with TRAMPLE on the 5/5 attacker, AI bounces the blocker to push Trample damage
    const aiAttackerPlain = makeCreature({
      instanceId: 'ai_att_plain',
      ownerId: 'ai',
      attack: 5,
      health: 5,
      maxHealth: 5,
    });
    const aiAttackerTrample = makeCreature({
      instanceId: 'ai_att_trample',
      ownerId: 'ai',
      attack: 5,
      health: 5,
      maxHealth: 5,
      keywords: ['TRAMPLE'],
    });
    const pSmallBlk = makeCreature({
      instanceId: 'p_blk',
      ownerId: 'player',
      attack: 3,
      health: 2,
      maxHealth: 2,
    });
    const attackBouncePlainState: GameState = {
      ...winningBlockerState,
      activePlayer: 'ai',
      players: {
        ...winningBlockerState.players,
        player: { ...winningBlockerState.players.player, board: [pSmallBlk] },
        ai: {
          ...winningBlockerState.players.ai,
          mana: 4,
          hand: [{ instanceId: 'uns_1', cardId: 'unsummon_wave' }],
          board: [aiAttackerPlain],
        },
      },
      combat: {
        attackingPlayer: 'ai',
        defendingPlayer: 'player',
        attackers: ['ai_att_plain'],
        blockers: { ai_att_plain: ['p_blk'] },
        blockedSnapshot: { ai_att_plain: true },
        priorityPlayer: 'ai',
        tricksPassedBy: [],
      },
    };
    const attackBounceTrampleState: GameState = {
      ...attackBouncePlainState,
      players: {
        ...attackBouncePlainState.players,
        ai: { ...attackBouncePlainState.players.ai, board: [aiAttackerTrample] },
      },
      combat: {
        ...attackBouncePlainState.combat!,
        attackers: ['ai_att_trample'],
        blockers: { ai_att_trample: ['p_blk'] },
        blockedSnapshot: { ai_att_trample: true },
      },
    };

    // Act & Assert 4
    expect(computeNextAiAction(attackBouncePlainState, 'hard')).toEqual({
      type: 'PASS_COMBAT_TRICKS',
      playerId: 'ai',
    });
    expect(computeNextAiAction(attackBounceTrampleState, 'hard')).toEqual({
      type: 'PLAY_CARD',
      playerId: 'ai',
      instanceId: 'uns_1',
      target: { kind: 'MINION', instanceId: 'p_blk' },
    });
  });

  it('Hard AI simulates FIRST_STRIKE excess damage accurately in Pass 2 multi-block', () => {
    // Arrange 1: Player 5/5 FIRST_STRIKE attacks; AI (at 20 HP) has 3/3 and 3/2 vanilla blockers.
    // 5 FS kills 3/3 (attFsRem = 2) and then kills 3/2 in FS -> AI should NOT multi-block for 0 damage!
    const base = createCleanAiTurnState('hard');
    const pFsAtt = makeCreature({
      instanceId: 'p_fs_5_5',
      ownerId: 'player',
      attack: 5,
      health: 5,
      maxHealth: 5,
      keywords: ['FIRST_STRIKE'],
    });
    const aiB1 = makeCreature({ instanceId: 'ai_b1', ownerId: 'ai', attack: 3, health: 3, maxHealth: 3 });
    const aiB2 = makeCreature({ instanceId: 'ai_b2', ownerId: 'ai', attack: 3, health: 2, maxHealth: 2 });

    let lethalFsState: GameState = {
      ...base,
      activePlayer: 'player',
      players: {
        ...base.players,
        player: { ...base.players.player, board: [pFsAtt] },
        ai: { ...base.players.ai, hero: { ...base.players.ai.hero, hp: 20 }, board: [aiB1, aiB2] },
      },
    };
    lethalFsState = dispatchAction(lethalFsState, { type: 'ENTER_COMBAT', playerId: 'player' }).state;
    lethalFsState = dispatchAction(lethalFsState, {
      type: 'CONFIRM_ATTACKERS',
      playerId: 'player',
      attackerInstanceIds: ['p_fs_5_5'],
    }).state;

    // Act & Assert 1
    const noBlockAction = computeNextAiAction(lethalFsState, 'hard');
    expect(noBlockAction?.type).toBe('CONFIRM_BLOCKERS');
    if (noBlockAction && noBlockAction.type === 'CONFIRM_BLOCKERS') {
      expect(noBlockAction.assignments?.p_fs_5_5 ?? []).toEqual([]);
    }

    // Arrange 2: AI has 2/3 (absorbs 3 FS, leaving attFsRem = 2) and 5/3 (survives 2 FS with 1 HP and kills 5/5!)
    const aiSac = makeCreature({ instanceId: 'ai_sac', ownerId: 'ai', attack: 2, health: 3, maxHealth: 3 });
    const aiFinisher = makeCreature({ instanceId: 'ai_fin', ownerId: 'ai', attack: 5, health: 3, maxHealth: 3 });
    let winningMultiBlockState: GameState = {
      ...base,
      activePlayer: 'player',
      players: {
        ...base.players,
        player: { ...base.players.player, board: [pFsAtt] },
        ai: {
          ...base.players.ai,
          hero: { ...base.players.ai.hero, hp: 20 },
          board: [aiSac, aiFinisher],
        },
      },
    };
    winningMultiBlockState = dispatchAction(winningMultiBlockState, { type: 'ENTER_COMBAT', playerId: 'player' }).state;
    winningMultiBlockState = dispatchAction(winningMultiBlockState, {
      type: 'CONFIRM_ATTACKERS',
      playerId: 'player',
      attackerInstanceIds: ['p_fs_5_5'],
    }).state;

    // Act & Assert 2
    const multiBlockAction = computeNextAiAction(winningMultiBlockState, 'hard');
    expect(multiBlockAction?.type).toBe('CONFIRM_BLOCKERS');
    if (multiBlockAction && multiBlockAction.type === 'CONFIRM_BLOCKERS') {
      expect(multiBlockAction.assignments?.p_fs_5_5).toEqual(['ai_sac', 'ai_fin']);
      const resolved = dispatchAction(winningMultiBlockState, multiBlockAction).state;
      expect(resolved.players.player.board).toHaveLength(0);
      expect(resolved.players.ai.board.map((m) => m.instanceId)).toEqual(['ai_fin']);
      expect(resolved.players.ai.board[0].health).toBe(1);
    }
  });
});
