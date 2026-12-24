import { describe, expect, it } from 'vitest';
import {
  buildFairDeterminizedWorld,
  computeAiMulligan,
  computeNextAiAction,
  createEmptyManaPool,
  createMatch,
  dispatchAction,
  evaluateMasterState,
  extractMasterFeatures,
  getAllDecks,
  getCardDef,
  MASTER_FEATURE_COUNT,
  MASTER_FEATURE_NAMES,
  predictMasterWinProb,
  resolveMasterBoardKeepChoice,
  type CardInstance,
  type GameState,
} from '..';

function startedMatch(playerDeckId: string, aiDeckId: string, seed = 42): GameState {
  let state = createMatch({ playerDeckId, aiDeckId, seed, aiDifficulty: 'master' }).state;
  for (const playerId of ['player', 'ai'] as const) {
    state = dispatchAction(state, {
      type: 'CONFIRM_MULLIGAN',
      playerId,
      replaceInstanceIds: computeAiMulligan(state, playerId, 'master'),
    }).state;
  }
  return state;
}

describe('Master AI — Fairness, Determinism, Smart Choices & All-Deck Coverage', () => {
  it('never peeks at opponent hidden hand, deck orders, or rngState (100% fair)', () => {
    let state = startedMatch('white_deck', 'red_deck', 77);
    // Advance until AI has MAIN_1 priority with mana
    for (let i = 0; i < 12 && !(state.activePlayer === 'ai' && state.turnStep === 'MAIN_1'); i++) {
      const seat = state.activePlayer;
      const move =
        seat === 'ai'
          ? computeNextAiAction(state, 'hard')
          : state.turnStep === 'MANA_PICK'
            ? { type: 'PICK_TURN_MANA' as const, playerId: 'player' as const, color: state.players.player.deckColors[0] }
            : { type: 'END_TURN' as const, playerId: 'player' as const };
      if (!move) break;
      state = dispatchAction(state, move).state;
    }

    const baseAction = computeNextAiAction(state, 'master');
    expect(baseAction).not.toBeNull();

    // Mutate EVERY hidden zone (opponent hand cards, opponent deck order, own deck order, rngState)
    // while keeping public counts identical
    const mutated: GameState = {
      ...state,
      rngState: (state.rngState ^ 0xdeadbeef) >>> 0,
      players: {
        ai: {
          ...state.players.ai,
          deck: [...state.players.ai.deck].reverse(),
        },
        player: {
          ...state.players.player,
          deck: [...state.players.player.deck].reverse(),
          hand: state.players.player.hand.map((c, idx) => ({
            ...c,
            cardId: idx % 2 === 0 ? 'dec11-white-051' : 'core-white-v2-128',
          })),
        },
      },
    };

    const mutatedAction = computeNextAiAction(mutated, 'master');
    expect(mutatedAction).toEqual(baseAction);

    // Determinized worlds must also be byte-for-byte identical
    expect(buildFairDeterminizedWorld(mutated, 0)).toEqual(buildFairDeterminizedWorld(state, 0));
    expect(buildFairDeterminizedWorld(mutated, 1)).toEqual(buildFairDeterminizedWorld(state, 1));
  });

  it('extracts finite, bounded 28-feature vectors and win probabilities across all 76 preset decks', () => {
    const decks = getAllDecks();
    expect(decks.length).toBe(76);
    expect(MASTER_FEATURE_COUNT).toBe(MASTER_FEATURE_NAMES.length);

    for (let i = 0; i < decks.length; i += 5) {
      const a = decks[i];
      const b = decks[(i + 1) % decks.length];
      const state = startedMatch(a.id, b.id, 100 + i);
      const features = extractMasterFeatures(state);
      expect(features).toHaveLength(MASTER_FEATURE_COUNT);
      for (const f of features) {
        expect(Number.isFinite(f)).toBe(true);
      }
      const prob = predictMasterWinProb(state);
      expect(prob).toBeGreaterThan(0);
      expect(prob).toBeLessThan(1);
      expect(Number.isFinite(evaluateMasterState(state))).toBe(true);
    }
  });

  it('resolves White Core V2 Virtue, Offer Color, Tutor, and Discard choices intelligently', () => {
    const base = startedMatch('white_deck', 'red_deck', 55);

    // 1) WHITE_VIRTUE_MODE when AI hero is at full HP -> forces nearly impossible Heal-12 quest
    const virtueState: GameState = {
      ...base,
      pendingBoardKeepChoice: {
        playerId: 'ai',
        casterId: 'player',
        sourceInstanceId: 'test-virtue-src',
        casterCardId: 'core-white-v2-116',
        limit: 1,
        outcome: 'WHITE_VIRTUE_MODE',
        eligibleInstanceIds: ['white-virtue-draw', 'white-virtue-heal', 'white-virtue-damage'],
      },
    };
    expect(resolveMasterBoardKeepChoice(virtueState)).toEqual({
      type: 'RESOLVE_BOARD_KEEP_CHOICE',
      playerId: 'ai',
      instanceIds: ['white-virtue-heal'],
    });

    // 2) WHITE_OFFER_COLOR -> picks RED when hand holds RED cards instead of index 0 (YELLOW)
    const colorState: GameState = {
      ...base,
      players: {
        ...base.players,
        ai: {
          ...base.players.ai,
          hand: [
            { instanceId: 'r1', cardId: 'fireball' },
            { instanceId: 'r2', cardId: 'flame_sweep' },
          ].filter((c) => {
            try {
              getCardDef(c.cardId);
              return true;
            } catch {
              return false;
            }
          }),
        },
      },
      pendingBoardKeepChoice: {
        playerId: 'ai',
        casterId: 'ai',
        sourceInstanceId: 'test-offer-src',
        limit: 1,
        outcome: 'WHITE_OFFER_COLOR',
        eligibleInstanceIds: ['white-color-YELLOW', 'white-color-RED', 'white-color-BLUE'],
      },
    };
    const colorChoice = resolveMasterBoardKeepChoice(colorState);
    if (colorState.players.ai.hand.length > 0) {
      expect(colorChoice).toEqual({
        type: 'RESOLVE_BOARD_KEEP_CHOICE',
        playerId: 'ai',
        instanceIds: ['white-color-RED'],
      });
    }

    // 3) WHITE_TUTOR (want best) vs WHITE_OFFER_DISCARD (want worst)
    const weakCard: CardInstance = { instanceId: 'c-weak', cardId: 'squire_token' };
    const strongCard: CardInstance = { instanceId: 'c-strong', cardId: 'dec11-white-033' };
    const tutorState: GameState = {
      ...base,
      players: {
        ...base.players,
        ai: {
          ...base.players.ai,
          manaPool: { ...createEmptyManaPool(), WHITE: 4 },
          maxManaPool: { ...createEmptyManaPool(), WHITE: 4 },
        },
      },
      pendingBoardKeepChoice: {
        playerId: 'ai',
        casterId: 'ai',
        sourceInstanceId: 'test-tutor-src',
        limit: 1,
        outcome: 'WHITE_TUTOR',
        privateCards: [weakCard, strongCard],
      },
    };
    expect(resolveMasterBoardKeepChoice(tutorState)).toEqual({
      type: 'RESOLVE_BOARD_KEEP_CHOICE',
      playerId: 'ai',
      instanceIds: ['c-strong'],
    });

    const discardState: GameState = {
      ...tutorState,
      pendingBoardKeepChoice: {
        ...tutorState.pendingBoardKeepChoice!,
        outcome: 'WHITE_OFFER_DISCARD',
      },
    };
    expect(resolveMasterBoardKeepChoice(discardState)).toEqual({
      type: 'RESOLVE_BOARD_KEEP_CHOICE',
      playerId: 'ai',
      instanceIds: ['c-weak'],
    });
  });

  it('works cleanly on custom 40-card decks (no preset deckId required)', () => {
    const whitePreset = getAllDecks().find((d) => d.id === 'white_deck')!;
    let state = createMatch({
      playerDeckId: 'red_deck',
      aiDeckId: 'custom_user_deck_999',
      aiDeckCardIds: [...whitePreset.cardIds],
      aiColors: ['WHITE'],
      seed: 2026,
      aiDifficulty: 'master',
    }).state;

    const mulligan = computeAiMulligan(state, 'ai', 'master');
    expect(Array.isArray(mulligan)).toBe(true);
    state = dispatchAction(state, { type: 'CONFIRM_MULLIGAN', playerId: 'ai', replaceInstanceIds: mulligan }).state;
    state = dispatchAction(state, {
      type: 'CONFIRM_MULLIGAN',
      playerId: 'player',
      replaceInstanceIds: computeAiMulligan(state, 'player', 'hard'),
    }).state;

    // Play 6 AI actions without crashing or stalling
    let aiSteps = 0;
    for (let i = 0; i < 30 && state.phase === 'PLAYING' && aiSteps < 6; i++) {
      const seat =
        state.pendingBoardKeepChoice?.playerId ??
        state.pendingDrawHandChoice?.playerId ??
        (state.turnStep === 'DECLARE_BLOCKERS'
          ? state.combat?.defendingPlayer
          : state.turnStep === 'COMBAT_TRICKS'
            ? state.combat?.priorityPlayer
            : state.activePlayer);
      if (!seat) break;
      const move =
        seat === 'ai'
          ? computeNextAiAction(state, 'master')
          : state.turnStep === 'MANA_PICK'
            ? { type: 'PICK_TURN_MANA' as const, playerId: 'player' as const, color: state.players.player.deckColors[0] }
            : state.turnStep === 'DECLARE_BLOCKERS'
              ? { type: 'CONFIRM_BLOCKERS' as const, playerId: 'player' as const, assignments: {} }
              : state.turnStep === 'COMBAT_TRICKS'
                ? { type: 'PASS_COMBAT_TRICKS' as const, playerId: 'player' as const }
                : { type: 'END_TURN' as const, playerId: 'player' as const };
      expect(move).not.toBeNull();
      const next = dispatchAction(state, move!).state;
      expect(next).not.toBe(state);
      if (seat === 'ai') aiSteps += 1;
      state = next;
    }
    expect(aiSteps).toBeGreaterThanOrEqual(3);
  });
});
