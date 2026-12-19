import { describe, expect, it } from 'vitest';
import {
  computeAiMulligan,
  computeNextAiAction,
  createEmptyManaPool,
  createEmptyStatuses,
  createMatch,
  dispatchAction,
  getBoardMinions,
  getAllDecks,
  MAX_CREATURE_SLOTS,
  type AiDifficulty,
  type GameAction,
  type GameState,
  type ManaPool,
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
 * Mirrors GameState (including board slots, relics, and active combat state) so `player` sits in the `ai` slot,
 * letting `computeNextAiAction` drive both seats in full MTG v2 AI-vs-AI simulations.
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
    pendingDrawHandChoice: state.pendingDrawHandChoice && {
      ...state.pendingDrawHandChoice,
      playerId: swapPlayerId(state.pendingDrawHandChoice.playerId),
    },
    pendingBoardKeepChoice: state.pendingBoardKeepChoice && {
      ...state.pendingBoardKeepChoice,
      playerId: swapPlayerId(state.pendingBoardKeepChoice.playerId),
      casterId: swapPlayerId(state.pendingBoardKeepChoice.casterId),
    },
    players: {
      player: {
        ...state.players.ai,
        id: 'player',
        hero: { ...state.players.ai.hero, playerId: 'player' },
        board: state.players.ai.board.map((m) => (m ? { ...m, ownerId: 'player' } : null)),
        field: state.players.ai.field ? { ...state.players.ai.field, ownerId: 'player' } : null,
      },
      ai: {
        ...state.players.player,
        id: 'ai',
        hero: { ...state.players.player.hero, playerId: 'ai' },
        board: state.players.player.board.map((m) => (m ? { ...m, ownerId: 'ai' } : null)),
        field: state.players.player.field ? { ...state.players.player.field, ownerId: 'ai' } : null,
      },
    },
  };
}

function unmirrorAction(action: GameAction): GameAction {
  switch (action.type) {
    case 'PICK_TURN_MANA':
    case 'CAST_SOUL_HARVEST':
    case 'CAST_SALVAGE':
    case 'RECOVER_SALVAGE':
    case 'SET_DIVE':
    case 'RESOLVE_BOARD_KEEP_CHOICE':
    case 'RESOLVE_DRAW_HAND_CHOICE':
      return { ...action, playerId: 'player' };
    case 'PLAY_CARD':
      return {
        ...action,
        playerId: 'player',
        target: action.target ? swapTarget(action.target) : undefined,
        boardSlotPair: action.boardSlotPair ? {
          ...action.boardSlotPair,
          side: action.boardSlotPair.side === 'BOTH' ? 'BOTH' : swapPlayerId(action.boardSlotPair.side),
        } : undefined,
      };
    case 'ACTIVATE_ABILITY':
      return {
        ...action,
        playerId: 'player',
        target: action.target ? swapTarget(action.target) : undefined,
      };
    case 'USE_GRAVEYARD_RESOURCE':
      return {
        ...action,
        playerId: 'player',
        target: action.target ? swapTarget(action.target) : undefined,
      };
    case 'TICK_CLOCK':
      return action;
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
    slotIndex: 0,
    attack: 2,
    health: 3,
    maxHealth: 3,
    baseAttack: 2,
    baseHealth: 3,
    armor: 0,
    keywords: [],
    tempAttackBonus: 0,
    tempHealthBonus: 0,
    tempKeywords: [],
    statuses: createEmptyStatuses(),
    tapped: false,
    summoningSickness: false,
    activatedUsedThisTurn: false,
    ...overrides,
  };
}

function makeBoard(creatures: MinionInstance[]): (MinionInstance | null)[] {
  const board: (MinionInstance | null)[] = Array.from({ length: MAX_CREATURE_SLOTS }, () => null);
  creatures.forEach((c, idx) => {
    const slot = c.slotIndex >= 0 && c.slotIndex < MAX_CREATURE_SLOTS ? c.slotIndex : idx;
    board[slot] = { ...c, slotIndex: slot };
  });
  return board;
}

function poolOf(partial: Partial<ManaPool>): ManaPool {
  return { ...createEmptyManaPool(), ...partial };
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
      const s2 = dispatchAction(s1, {
        type: 'CONFIRM_MULLIGAN',
        playerId: 'ai',
        replaceInstanceIds: [],
      }).state;
      return dispatchAction(s2, {
        type: 'PICK_TURN_MANA',
        playerId: 'ai',
        color: 'RED',
      }).state;
    }
  }
  throw new Error('Could not find ai-first seed');
}

describe('MTG v2 Heuristic AI (Normal & Hard, Mono & Dual-Color Guilds)', () => {
  it('varies between similarly scored legal cards without becoming nondeterministic', () => {
    const initial = createCleanAiTurnState('normal');
    const ai = initial.players.ai;
    ai.hand = [
      { instanceId: 'option-a', cardId: 'abyssal_martyr' },
      { instanceId: 'option-b', cardId: 'venom_viper' },
    ];
    ai.manaPool = poolOf({ BLACK: 5 });
    const options = new Set<string>();
    for (let rngState = 0; rngState < 32; rngState++) {
      const state = { ...initial, rngState };
      const choice = computeNextAiAction(state);
      expect(choice).toEqual(computeNextAiAction(state));
      expect(choice?.type).toBe('PLAY_CARD');
      if (choice?.type === 'PLAY_CARD') {
        options.add(choice.instanceId);
        const next = dispatchAction(state, choice).state;
        expect(next.players.ai.hand.some((card) => card.instanceId === choice.instanceId)).toBe(false);
      }
    }
    expect(options).toEqual(new Set(['option-a', 'option-b']));
  });

  it('varies lethal combat spells without losing the lethal play', () => {
    const initial = createCleanAiTurnState('hard');
    const state: GameState = {
      ...initial,
      turnStep: 'COMBAT_TRICKS',
      combat: {
        attackingPlayer: 'ai', defendingPlayer: 'player', attackers: [], blockers: {},
        blockedSnapshot: {}, priorityPlayer: 'ai', tricksPassedBy: [],
      },
      players: {
        player: { ...initial.players.player, hero: { ...initial.players.player.hero, hp: 1 } },
        ai: { ...initial.players.ai, manaPool: poolOf({ RED: 4 }), hand: [
          { instanceId: 'bolt', cardId: 'lightning_bolt' },
          { instanceId: 'ignition', cardId: 'searing_ignition' },
        ] },
      },
    };
    const used = new Set<string>();
    for (let rngState = 0; rngState < 16; rngState++) {
      const match = { ...state, rngState };
      const action = computeNextAiAction(match);
      expect(action).toMatchObject({ type: 'PLAY_CARD', target: { kind: 'HERO', playerId: 'player' } });
      if (action?.type === 'PLAY_CARD') {
        used.add(action.instanceId);
        expect(dispatchAction(match, action).state.winner).toBe('AI_WIN');
      }
    }
    expect(used).toEqual(new Set(['bolt', 'ignition']));
  });

  it('completes full AI-vs-AI games across all 76 current presets', () => {
    const allDeckIds = getAllDecks().map((deck) => deck.id);
    const matchups: Array<{ pDeck: string; aiDeck: string; diff: AiDifficulty; seed: number }> = [];

    let seed = 201;
    for (let i = 0; i < allDeckIds.length; i++) {
      matchups.push({
        pDeck: allDeckIds[i],
        aiDeck: allDeckIds[(i + 5) % allDeckIds.length],
        diff: i % 2 === 0 ? 'hard' : 'normal',
        seed: seed++,
      });
    }
    expect(matchups).toHaveLength(76);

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
      const MAX_STEPS = 2000;
      while (state.phase === 'PLAYING' && steps < MAX_STEPS) {
        steps += 1;
        const direct = computeNextAiAction(state, diff);
        let action: GameAction;
        if (direct) {
          action = direct;
        } else {
          const mirrored = mirrorStateForPlayerAi(state);
          const playerChosen = computeNextAiAction(mirrored, diff);
          expect(playerChosen, `No action returned for player priority at ${pDeck} vs ${aiDeck} seed=${mSeed}`).not.toBeNull();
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
  }, 60000);

  it('picks optimal turn mana color during MANA_PICK to unlock dual-color cards in hand', () => {
    // Arrange: AI in MANA_PICK holding Aegis Archmage (2W+2U+1) with 2W + 1U already in pool
    const base = createCleanAiTurnState('hard');
    const manaPickState: GameState = {
      ...base,
      turnStep: 'MANA_PICK',
      roundNumber: 4,
      players: {
        ...base.players,
        ai: {
          ...base.players.ai,
          deckColors: ['WHITE', 'BLUE'],
          manaPickedThisTurn: false,
          manaPool: poolOf({ WHITE: 2, BLUE: 1 }),
          maxManaPool: poolOf({ WHITE: 2, BLUE: 1 }),
          hand: [{ instanceId: 'h_archmage', cardId: 'aegis_archmage' }],
        },
      },
    };

    // Act
    const action = computeNextAiAction(manaPickState, 'hard');

    // Assert: Picks BLUE so 2W+2U+1 becomes immediately playable (2+2+1 = 5)!
    expect(action).toEqual({
      type: 'PICK_TURN_MANA',
      playerId: 'ai',
      color: 'BLUE',
    });
    expect(() => dispatchAction(manaPickState, action!)).not.toThrow();
  });

  it('places Flank, Center, and Adjacent Aura creatures into optimal board slots', () => {
    // 1. Flank creature -> slot 0 or 6
    const base = createCleanAiTurnState('hard');
    const flankState: GameState = {
      ...base,
      players: {
        ...base.players,
        ai: {
          ...base.players.ai,
          manaPool: poolOf({ RED: 4 }),
          maxManaPool: poolOf({ RED: 4 }),
          hand: [{ instanceId: 'h_raider', cardId: 'cinder_raider' }],
        },
      },
    };
    const flankAction = computeNextAiAction(flankState, 'hard');
    expect(flankAction?.type).toBe('PLAY_CARD');
    if (flankAction?.type === 'PLAY_CARD') {
      expect([0, 6]).toContain(flankAction.slotIndex);
    }

    // 2. Center creature (sanctum_armorer is YELLOW) -> slot 3
    const centerState: GameState = {
      ...base,
      players: {
        ...base.players,
        ai: {
          ...base.players.ai,
          manaPool: poolOf({ YELLOW: 4 }),
          maxManaPool: poolOf({ YELLOW: 4 }),
          hand: [{ instanceId: 'h_armorer', cardId: 'sanctum_armorer' }],
        },
      },
    };
    const centerAction = computeNextAiAction(centerState, 'hard');
    expect(centerAction?.type).toBe('PLAY_CARD');
    if (centerAction?.type === 'PLAY_CARD') {
      expect(centerAction.slotIndex).toBe(3);
    }

    // 3. Adjacent Aura (Timber Wolf Alpha) with ally at slot 2 -> places at slot 1 or 3 (preferring 3 when slot 4 is free for wolf pup token)
    const allyAt2 = makeCreature({ instanceId: 'ally_2', ownerId: 'ai', slotIndex: 2, attack: 3, health: 4 });
    const auraState: GameState = {
      ...base,
      players: {
        ...base.players,
        ai: {
          ...base.players.ai,
          manaPool: poolOf({ GREEN: 5 }),
          maxManaPool: poolOf({ GREEN: 5 }),
          board: makeBoard([allyAt2]),
          hand: [{ instanceId: 'h_wolf', cardId: 'timber_wolf_alpha' }],
        },
      },
    };
    const auraAction = computeNextAiAction(auraState, 'hard');
    expect(auraAction?.type).toBe('PLAY_CARD');
    if (auraAction?.type === 'PLAY_CARD') {
      expect([1, 3]).toContain(auraAction.slotIndex);
    }
  });

  it('activates X abilities (Astral Scholar) and avoids suicidal Bleeding attacks', () => {
    // 1. Astral Scholar X-ability in MAIN_2
    const base = createCleanAiTurnState('hard');
    const scholar = makeCreature({
      instanceId: 'ai_scholar',
      cardId: 'astral_scholar',
      ownerId: 'ai',
      slotIndex: 2,
      attack: 2,
      health: 3,
      maxHealth: 3,
      tapped: true,
    });
    const abilityState: GameState = {
      ...base,
      turnStep: 'MAIN_2',
      players: {
        ...base.players,
        ai: {
          ...base.players.ai,
          manaPool: poolOf({ BLUE: 4 }),
          maxManaPool: poolOf({ BLUE: 4 }),
          board: makeBoard([scholar]),
          hand: [],
        },
      },
    };
    const actAction = computeNextAiAction(abilityState, 'hard');
    expect(actAction).toEqual({
      type: 'ACTIVATE_ABILITY',
      playerId: 'ai',
      sourceKind: 'MINION',
      instanceId: 'ai_scholar',
      abilityId: 'astral_surge',
      xValue: 3,
    });
    const afterAct = dispatchAction(abilityState, actAction!).state;
    expect(afterAct.players.ai.board[2]).toMatchObject({ attack: 5, health: 6 });

    // 2. Suicidal Bleeding attacker is NOT declared in DECLARE_ATTACKERS
    const bleedAtt = makeCreature({
      instanceId: 'ai_bleed',
      ownerId: 'ai',
      slotIndex: 0,
      attack: 4,
      health: 2,
      maxHealth: 2,
      statuses: { ...createEmptyStatuses(), bleeding: 2 },
    });
    const declareState: GameState = {
      ...base,
      turnStep: 'DECLARE_ATTACKERS',
      combat: {
        attackingPlayer: 'ai',
        defendingPlayer: 'player',
        attackers: [],
        blockers: {},
        blockedSnapshot: {},
        priorityPlayer: 'ai',
        tricksPassedBy: [],
      },
      players: {
        ...base.players,
        ai: {
          ...base.players.ai,
          board: makeBoard([bleedAtt]),
        },
      },
    };
    const atkAction = computeNextAiAction(declareState, 'hard');
    expect(atkAction).toEqual({
      type: 'CONFIRM_ATTACKERS',
      playerId: 'ai',
      attackerInstanceIds: [],
    });
  });

  it('AI assigns legal blockers obeying FLYING/REACH and supports multi-blocking dangerous attackers', () => {
    const base = createCleanAiTurnState('hard');
    const pFlyer = makeCreature({
      instanceId: 'p_fly',
      ownerId: 'player',
      slotIndex: 0,
      attack: 3,
      health: 3,
      keywords: ['FLYING'],
    });
    const pBig = makeCreature({
      instanceId: 'p_big',
      ownerId: 'player',
      slotIndex: 1,
      attack: 5,
      health: 5,
      maxHealth: 5,
      keywords: [],
    });
    const aiGround = makeCreature({ instanceId: 'ai_g', ownerId: 'ai', slotIndex: 0, attack: 2, health: 2 });
    const aiReach = makeCreature({
      instanceId: 'ai_reach',
      ownerId: 'ai',
      slotIndex: 1,
      attack: 2,
      health: 3,
      keywords: ['REACH'],
    });
    const aiMid = makeCreature({ instanceId: 'ai_mid', ownerId: 'ai', slotIndex: 2, attack: 3, health: 3 });

    let state: GameState = {
      ...base,
      activePlayer: 'player',
      players: {
        ...base.players,
        player: { ...base.players.player, board: makeBoard([pFlyer, pBig]) },
        ai: {
          ...base.players.ai,
          hero: { ...base.players.ai.hero, hp: 6 },
          board: makeBoard([aiGround, aiReach, aiMid]),
        },
      },
    };

    state = dispatchAction(state, { type: 'ENTER_COMBAT', playerId: 'player' }).state;
    state = dispatchAction(state, {
      type: 'CONFIRM_ATTACKERS',
      playerId: 'player',
      attackerInstanceIds: ['p_fly', 'p_big'],
    }).state;

    const action = computeNextAiAction(state, 'hard');
    expect(action?.type).toBe('CONFIRM_BLOCKERS');
    if (action && action.type === 'CONFIRM_BLOCKERS') {
      const assignedToFlyer = action.assignments?.p_fly ?? [];
      expect(assignedToFlyer).not.toContain('ai_g');
      expect(() => dispatchAction(state, action)).not.toThrow();
    }
  });

  it('does not crash or loop infinitely on empty hand, empty board, or full board', () => {
    const base = createCleanAiTurnState('normal');
    const fullBoard = makeBoard(
      Array.from({ length: MAX_CREATURE_SLOTS }, (_, idx) =>
        makeCreature({
          instanceId: `full_${idx}`,
          ownerId: 'ai',
          slotIndex: idx,
          tapped: true,
          summoningSickness: false,
        }),
      ),
    );
    const fullBoardState: GameState = {
      ...base,
      players: {
        ...base.players,
        ai: {
          ...base.players.ai,
          manaPool: poolOf({ RED: 1 }),
          maxManaPool: poolOf({ RED: 1 }),
          board: fullBoard,
          hand: [{ instanceId: 'h_gob', cardId: 'ember_goblin' }],
        },
      },
    };

    const endNormal = computeNextAiAction(fullBoardState, 'normal');
    const endHard = computeNextAiAction(fullBoardState, 'hard');

    expect(endNormal).toEqual({ type: 'END_TURN', playerId: 'ai' });
    expect(endHard).toEqual({ type: 'END_TURN', playerId: 'ai' });
  });

  it('does not waste buff tricks during COMBAT_TRICKS on already-winning blockers or First Strikers, and avoids double-buffing', () => {
    const base = createCleanAiTurnState('hard');
    const pAtt = makeCreature({ instanceId: 'p_att', ownerId: 'player', slotIndex: 0, attack: 2, health: 2, maxHealth: 2 });
    const aiWinBlk = makeCreature({ instanceId: 'ai_blk', ownerId: 'ai', slotIndex: 0, attack: 4, health: 4, maxHealth: 4 });
    const winningBlockerState: GameState = {
      ...base,
      activePlayer: 'player',
      turnStep: 'COMBAT_TRICKS',
      players: {
        ...base.players,
        player: { ...base.players.player, hand: [], board: makeBoard([pAtt]) },
        ai: {
          ...base.players.ai,
          manaPool: poolOf({ GREEN: 4, BLUE: 4 }),
          maxManaPool: poolOf({ GREEN: 4, BLUE: 4 }),
          hand: [{ instanceId: 'gg_1', cardId: 'giant_growth' }],
          board: makeBoard([aiWinBlk]),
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

    expect(computeNextAiAction(winningBlockerState, 'hard')).toEqual({
      type: 'PASS_COMBAT_TRICKS',
      playerId: 'ai',
    });

    const aiFsDef = makeCreature({
      instanceId: 'ai_fs',
      ownerId: 'ai',
      slotIndex: 0,
      attack: 3,
      health: 2,
      maxHealth: 2,
      keywords: ['FIRST_STRIKE'],
    });
    const pBig = makeCreature({ instanceId: 'p_big', ownerId: 'player', slotIndex: 0, attack: 4, health: 3, maxHealth: 3 });
    const fsDefendState: GameState = {
      ...winningBlockerState,
      players: {
        ...winningBlockerState.players,
        player: { ...winningBlockerState.players.player, board: makeBoard([pBig]) },
        ai: { ...winningBlockerState.players.ai, board: makeBoard([aiFsDef]) },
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

    expect(computeNextAiAction(fsDefendState, 'hard')).toEqual({
      type: 'PASS_COMBAT_TRICKS',
      playerId: 'ai',
    });
    expect(computeNextAiAction(fsAttackState, 'hard')).toEqual({
      type: 'PASS_COMBAT_TRICKS',
      playerId: 'ai',
    });

    const aiSmallBlk = makeCreature({ instanceId: 'ai_small', ownerId: 'ai', slotIndex: 0, attack: 2, health: 2, maxHealth: 2 });
    const pThree = makeCreature({ instanceId: 'p_three', ownerId: 'player', slotIndex: 0, attack: 3, health: 3, maxHealth: 3 });
    const doubleBuffState: GameState = {
      ...winningBlockerState,
      players: {
        ...winningBlockerState.players,
        player: { ...winningBlockerState.players.player, board: makeBoard([pThree]) },
        ai: {
          ...winningBlockerState.players.ai,
          manaPool: poolOf({ GREEN: 4 }),
          maxManaPool: poolOf({ GREEN: 4 }),
          hand: [
            { instanceId: 'gg_1', cardId: 'giant_growth' },
            { instanceId: 'gg_2', cardId: 'giant_growth' },
          ],
          board: makeBoard([aiSmallBlk]),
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

    const firstTrick = computeNextAiAction(doubleBuffState, 'hard');
    expect(firstTrick).toEqual({
      type: 'PLAY_CARD',
      playerId: 'ai',
      instanceId: expect.stringMatching(/^gg_[12]$/),
      target: { kind: 'MINION', instanceId: 'ai_small' },
    });
    const afterFirst = dispatchAction(doubleBuffState, firstTrick!).state;
    expect(computeNextAiAction(afterFirst, 'hard')).toEqual({
      type: 'PASS_COMBAT_TRICKS',
      playerId: 'ai',
    });

    const aiAttackerPlain = makeCreature({
      instanceId: 'ai_att_plain',
      ownerId: 'ai',
      slotIndex: 0,
      attack: 5,
      health: 5,
      maxHealth: 5,
    });
    const aiAttackerTrample = makeCreature({
      instanceId: 'ai_att_trample',
      ownerId: 'ai',
      slotIndex: 0,
      attack: 5,
      health: 5,
      maxHealth: 5,
      keywords: ['TRAMPLE'],
    });
    const pSmallBlk = makeCreature({
      instanceId: 'p_blk',
      ownerId: 'player',
      slotIndex: 0,
      attack: 3,
      health: 2,
      maxHealth: 2,
    });
    const attackBouncePlainState: GameState = {
      ...winningBlockerState,
      activePlayer: 'ai',
      players: {
        ...winningBlockerState.players,
        player: { ...winningBlockerState.players.player, board: makeBoard([pSmallBlk]) },
        ai: {
          ...winningBlockerState.players.ai,
          manaPool: poolOf({ BLUE: 4 }),
          maxManaPool: poolOf({ BLUE: 4 }),
          hand: [{ instanceId: 'uns_1', cardId: 'unsummon_wave' }],
          board: makeBoard([aiAttackerPlain]),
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
        ai: { ...attackBouncePlainState.players.ai, board: makeBoard([aiAttackerTrample]) },
      },
      combat: {
        ...attackBouncePlainState.combat!,
        attackers: ['ai_att_trample'],
        blockers: { ai_att_trample: ['p_blk'] },
        blockedSnapshot: { ai_att_trample: true },
      },
    };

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
    const base = createCleanAiTurnState('hard');
    const pFsAtt = makeCreature({
      instanceId: 'p_fs_5_5',
      ownerId: 'player',
      slotIndex: 0,
      attack: 5,
      health: 5,
      maxHealth: 5,
      keywords: ['FIRST_STRIKE'],
    });
    const aiB1 = makeCreature({ instanceId: 'ai_b1', ownerId: 'ai', slotIndex: 0, attack: 3, health: 3, maxHealth: 3 });
    const aiB2 = makeCreature({ instanceId: 'ai_b2', ownerId: 'ai', slotIndex: 1, attack: 3, health: 2, maxHealth: 2 });

    let lethalFsState: GameState = {
      ...base,
      activePlayer: 'player',
      players: {
        ...base.players,
        player: { ...base.players.player, hand: [], board: makeBoard([pFsAtt]) },
        ai: { ...base.players.ai, hand: [], hero: { ...base.players.ai.hero, hp: 30 }, board: makeBoard([aiB1, aiB2]) },
      },
    };
    lethalFsState = dispatchAction(lethalFsState, { type: 'ENTER_COMBAT', playerId: 'player' }).state;
    lethalFsState = dispatchAction(lethalFsState, {
      type: 'CONFIRM_ATTACKERS',
      playerId: 'player',
      attackerInstanceIds: ['p_fs_5_5'],
    }).state;

    const noBlockAction = computeNextAiAction(lethalFsState, 'hard');
    expect(noBlockAction?.type).toBe('CONFIRM_BLOCKERS');
    if (noBlockAction && noBlockAction.type === 'CONFIRM_BLOCKERS') {
      expect(noBlockAction.assignments?.p_fs_5_5 ?? []).toEqual([]);
    }

    const aiSac = makeCreature({ instanceId: 'ai_sac', ownerId: 'ai', slotIndex: 0, attack: 2, health: 3, maxHealth: 3 });
    const aiFinisher = makeCreature({ instanceId: 'ai_fin', ownerId: 'ai', slotIndex: 1, attack: 5, health: 3, maxHealth: 3 });
    let winningMultiBlockState: GameState = {
      ...base,
      activePlayer: 'player',
      players: {
        ...base.players,
        player: { ...base.players.player, hand: [], board: makeBoard([pFsAtt]) },
        ai: {
          ...base.players.ai,
          hand: [],
          hero: { ...base.players.ai.hero, hp: 30 },
          board: makeBoard([aiSac, aiFinisher]),
        },
      },
    };
    winningMultiBlockState = dispatchAction(winningMultiBlockState, { type: 'ENTER_COMBAT', playerId: 'player' }).state;
    winningMultiBlockState = dispatchAction(winningMultiBlockState, {
      type: 'CONFIRM_ATTACKERS',
      playerId: 'player',
      attackerInstanceIds: ['p_fs_5_5'],
    }).state;

    const multiBlockAction = computeNextAiAction(winningMultiBlockState, 'hard');
    expect(multiBlockAction?.type).toBe('CONFIRM_BLOCKERS');
    if (multiBlockAction && multiBlockAction.type === 'CONFIRM_BLOCKERS') {
      expect(multiBlockAction.assignments?.p_fs_5_5).toEqual(['ai_sac', 'ai_fin']);
      const resolved = dispatchAction(winningMultiBlockState, multiBlockAction).state;
      expect(getBoardMinions(resolved.players.player)).toHaveLength(0);
      expect(getBoardMinions(resolved.players.ai).map((m) => m.instanceId)).toEqual(['ai_fin']);
      expect(getBoardMinions(resolved.players.ai)[0].health).toBe(1);
    }
  });

  it('plays glo-clr-gry-01 during COMBAT_TRICKS to phase out a qualifying enemy attacker with an activated ability', () => {
    const base = createCleanAiTurnState('hard');
    const activatedAttacker = makeCreature({
      instanceId: 'p_scholar_att',
      cardId: 'astral_scholar',
      ownerId: 'player',
      slotIndex: 1,
      attack: 4,
      health: 5,
      maxHealth: 5,
    });
    const vanillaAttacker = makeCreature({
      instanceId: 'p_vanilla_att',
      cardId: 'iron_golem',
      ownerId: 'player',
      slotIndex: 2,
      attack: 4,
      health: 5,
      maxHealth: 5,
    });

    const trickState: GameState = {
      ...base,
      activePlayer: 'player',
      turnStep: 'COMBAT_TRICKS',
      players: {
        ...base.players,
        player: { ...base.players.player, board: makeBoard([activatedAttacker, vanillaAttacker]) },
        ai: {
          ...base.players.ai,
          manaPool: poolOf({ GRAY: 4 }),
          maxManaPool: poolOf({ GRAY: 4 }),
          hand: [{ instanceId: 'h_gry_01', cardId: 'glo-clr-gry-01' }],
          board: makeBoard([]),
        },
      },
      combat: {
        attackingPlayer: 'player',
        defendingPlayer: 'ai',
        attackers: ['p_scholar_att', 'p_vanilla_att'],
        blockers: { p_scholar_att: [], p_vanilla_att: [] },
        blockedSnapshot: { p_scholar_att: false, p_vanilla_att: false },
        priorityPlayer: 'ai',
        tricksPassedBy: [],
      },
    };

    const action = computeNextAiAction(trickState, 'hard');
    expect(action).toEqual({
      type: 'PLAY_CARD',
      playerId: 'ai',
      instanceId: 'h_gry_01',
      target: { kind: 'MINION', instanceId: 'p_scholar_att' },
    });
    const after = dispatchAction(trickState, action!).state;
    expect(after.players.player.board[1]).toBeNull();
    expect(after.players.player.phasedOut.some((p) => p.minion.instanceId === 'p_scholar_att')).toBe(true);

    const vanillaOnlyState: GameState = {
      ...trickState,
      players: {
        ...trickState.players,
        player: { ...trickState.players.player, board: makeBoard([vanillaAttacker]) },
      },
      combat: {
        ...trickState.combat!,
        attackers: ['p_vanilla_att'],
        blockers: { p_vanilla_att: [] },
        blockedSnapshot: { p_vanilla_att: false },
      },
    };
    expect(computeNextAiAction(vanillaOnlyState, 'hard')).toEqual({
      type: 'PASS_COMBAT_TRICKS',
      playerId: 'ai',
    });
  });

  it('scores ownerOrdersBelowDeckMinAttack targets in scoreBoardSlotPair so AI plays glo-clr-wht-02 on qualifying enemy pairs', () => {
    const base = createCleanAiTurnState('hard');
    const threatA = makeCreature({ instanceId: 'p_a', ownerId: 'player', slotIndex: 2, attack: 4, health: 4, maxHealth: 4 });
    const threatB = makeCreature({ instanceId: 'p_b', ownerId: 'player', slotIndex: 3, attack: 5, health: 5, maxHealth: 5 });
    const weak = makeCreature({ instanceId: 'p_weak', ownerId: 'player', slotIndex: 5, attack: 2, health: 4, maxHealth: 4 });

    const castState: GameState = {
      ...base,
      turnStep: 'MAIN_1',
      players: {
        ...base.players,
        player: { ...base.players.player, board: makeBoard([threatA, threatB, weak]) },
        ai: {
          ...base.players.ai,
          manaPool: poolOf({ WHITE: 6 }),
          maxManaPool: poolOf({ WHITE: 6 }),
          hand: [{ instanceId: 'h_wht_02', cardId: 'glo-clr-wht-02' }],
          board: makeBoard([]),
        },
      },
    };

    const action = computeNextAiAction(castState, 'hard');
    expect(action).toEqual({
      type: 'PLAY_CARD',
      playerId: 'ai',
      instanceId: 'h_wht_02',
      boardSlotPair: { side: 'player', startIndex: 2 },
    });
    const after = dispatchAction(castState, action!).state;
    expect(after.pendingBoardKeepChoice).toMatchObject({
      casterId: 'ai',
      playerId: 'player',
      outcome: 'BOTTOM_ORDER',
      eligibleInstanceIds: ['p_a', 'p_b'],
    });

    const noQualifyingState: GameState = {
      ...castState,
      players: {
        ...castState.players,
        player: { ...castState.players.player, board: makeBoard([weak]) },
      },
    };
    const skipAction = computeNextAiAction(noQualifyingState, 'hard');
    expect(skipAction?.type).not.toBe('PLAY_CARD');
  });
});
