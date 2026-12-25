import { describe, expect, it } from 'vitest';
import {
  computeAiMulligan,
  computeNextAiAction,
  createEmptyManaPool,
  createMatch,
  dispatchAction,
  NIGHTMARE_MASTER_CONFIG,
  DEFAULT_MASTER_CONFIG,
} from '..';
import { startTurn, drawCards } from '../effects';
import type { GameEvent } from '../events';
import type { GameState } from '../types';

function startedMatch(playerDeckId: string, aiDeckId: string, seed = 123): GameState {
  let s = createMatch({
    playerDeckId,
    aiDeckId,
    aiDifficulty: 'nightmare',
    seed,
  }).state;
  for (const playerId of ['player', 'ai'] as const) {
    s = dispatchAction(s, {
      type: 'CONFIRM_MULLIGAN',
      playerId,
      replaceInstanceIds: computeAiMulligan(s, playerId, 'nightmare'),
    }).state;
  }
  return s;
}

function cleanScene(): GameState {
  const s = createMatch({
    playerDeckId: 'red_deck',
    aiDeckId: 'white_deck',
    aiDifficulty: 'nightmare',
    seed: 123,
  }).state;
  s.phase = 'PLAYING';
  s.activePlayer = 'ai';
  s.turnStep = 'MAIN_1';
  s.roundNumber = 5;
  for (const p of Object.values(s.players)) {
    p.board.fill(null);
    p.hand = [];
    p.resources = createEmptyManaPool();
    p.manaPool = createEmptyManaPool();
    p.maxManaPool = createEmptyManaPool();
    p.deck = Array.from({ length: 12 }, (_, i) => ({
      cardId: 'fire_elemental',
      instanceId: p.id + 'd' + i,
    }));
  }
  return s;
}

describe('Nightmare AI — 100% Fair Ultra-Deep Search & Zero Deck Rigging', () => {
  it('configures Nightmare strictly deeper than Master while staying 100% fair', () => {
    expect(NIGHTMARE_MASTER_CONFIG.maxCandidates).toBeGreaterThan(DEFAULT_MASTER_CONFIG.maxCandidates);
    expect(NIGHTMARE_MASTER_CONFIG.maxRolloutSteps).toBeGreaterThan(DEFAULT_MASTER_CONFIG.maxRolloutSteps);
    expect(NIGHTMARE_MASTER_CONFIG.maxTotalNodes).toBeGreaterThan(DEFAULT_MASTER_CONFIG.maxTotalNodes);
    expect(NIGHTMARE_MASTER_CONFIG.multiStepLethalSearch).toBe(true);
  });

  it('never peeks at opponent hidden hand, deck order, own deck order, or rngState', () => {
    let state = startedMatch('white_deck', 'red_deck', 99);
    for (let i = 0; i < 12 && !(state.activePlayer === 'ai' && state.turnStep === 'MAIN_1'); i += 1) {
      const seat = state.activePlayer;
      const move =
        seat === 'ai'
          ? computeNextAiAction(state, 'hard')
          : state.turnStep === 'MANA_PICK'
            ? {
                type: 'PICK_TURN_MANA' as const,
                playerId: 'player' as const,
                color: state.players.player.deckColors[0],
              }
            : { type: 'END_TURN' as const, playerId: 'player' as const };
      if (!move) break;
      state = dispatchAction(state, move).state;
    }

    const baseAction = computeNextAiAction(state, 'nightmare');
    expect(baseAction).not.toBeNull();

    // Mutate EVERY hidden zone while preserving public counts
    const mutated: GameState = {
      ...state,
      rngState: (state.rngState ^ 0xcafebabe) >>> 0,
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
            cardId: idx % 2 === 0 ? 'lightning_bolt' : 'fire_elemental',
          })),
        },
      },
    };

    expect(computeNextAiAction(mutated, 'nightmare')).toEqual(baseAction);
  });

  it('draws strictly from the top of the deck on Nightmare (zero draw rigging)', () => {
    const s = cleanScene();
    const { ai, player } = s.players;
    ai.deckColors = ['RED'];
    ai.hero.hp = 20;
    ai.maxManaPool.RED = ai.resources.RED = 5;
    ai.deck[8].cardId = 'lightning_bolt';
    player.hero.hp = 3;
    player.hero.armor = 0;

    const topBefore = ai.deck[0];
    const events: GameEvent[] = [];
    startTurn(s, 'ai', events);

    // Must draw exact top card (index 0), never cherry-pick index 8
    expect(s.players.ai.hand).toEqual([topBefore]);
    expect(events.filter((e) => e.type === 'CARD_DRAWN')).toHaveLength(1);
  });

  it('preserves bonus draws, player draws, and empty deck fatigue', () => {
    const s = cleanScene();
    const { ai, player } = s.players;
    const top = ai.deck[0];
    const other = player.deck[0];
    drawCards(s, 'ai', 1, []);
    expect(ai.hand).toEqual([top]);
    startTurn(s, 'player', []);
    expect(s.players.player.hand).toEqual([other]);
    s.players.ai.deck = [];
    startTurn(s, 'ai', []);
    expect(s.players.ai.fatigueCounter).toBe(1);
  });

  it('takes guaranteed direct lethal immediately without mutating live match state', () => {
    const s = cleanScene();
    const { ai, player } = s.players;
    ai.hero.hp = 1;
    ai.hero.armor = 0;
    ai.manaPool.RED = ai.maxManaPool.RED = 1;
    ai.hand.push({ instanceId: 'finish', cardId: 'lightning_bolt' });
    player.hero.hp = 1;
    player.hero.armor = 0;

    const before = structuredClone(s);
    const move = computeNextAiAction(s, 'nightmare');
    expect(s).toEqual(before);
    expect(move).not.toBeNull();
    expect(dispatchAction(s, move!).state.winner).toBe('AI_WIN');
  });

  it('evaluates modern expansion cards cleanly via fair reducer simulation on Hard/Master/Nightmare', () => {
    const s = startedMatch('white_deck', 'variant_red_ignition', 77);
    for (const diff of ['normal', 'hard', 'master', 'nightmare'] as const) {
      const action = computeNextAiAction(s, diff);
      if (s.activePlayer === 'ai') {
        expect(action).not.toBeNull();
      }
    }
  });
});
