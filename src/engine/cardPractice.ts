import { findCardDef, getAllDecks, getCardDef } from './cardRegistry';
import { placeMinionInSlot } from './effects';
import { createMatch } from './reducer';
import { MANA_COLOR_ORDER } from './mana';
import type { GameState } from './types';

/** Build a disposable local fixture, then use the regular reducer for every play. */
export function createCardPractice(cardId: string, seed?: number): GameState | null {
  const card = findCardDef(cardId);
  if (!card || card.retired) return null;
  const colors = card.colors.length ? card.colors : ['GRAY'] as const;
  const decks = getAllDecks();
  const home = decks.find(d => d.colors.includes(colors[0])) ?? decks[0];
  const visitor = decks.find(d => !d.colors.includes(colors[0])) ?? decks[0];
  const { state } = createMatch({
    playerDeckId: home.id, aiDeckId: visitor.id,
    playerDeckCardIds: home.cardIds, aiDeckCardIds: visitor.cardIds,
    playerColor: colors[0], playerColors: [...colors],
    aiDifficulty: 'normal', seed,
  });
  Object.assign(state, { phase: 'PLAYING', turnStep: 'MAIN_1', turnNumber: 1, firstPlayer: 'player', activePlayer: 'player' });
  state.clock.activeClockPlayer = 'player';
  const player = state.players.player;
  player.hand = [{ instanceId: `c${state.nextInstanceNum++}`, cardId }];
  player.manaPickedThisTurn = true;
  for (const color of MANA_COLOR_ORDER) {
    player.maxManaPool[color] = player.manaPool[color] = 20;
    player.resources[color] = 8;
  }
  for (const color of state.players.ai.deckColors) {
    state.players.ai.maxManaPool[color] = state.players.ai.manaPool[color] = 5;
  }
  player.graveyard.push(...player.deck.splice(0, 3));
  state.players.ai.graveyard.push(...state.players.ai.deck.splice(0, 3));
  // Both sides have legal creature targets, with the center/front pair still open.
  const target = getCardDef('glo-grn-016');
  for (const side of ['player', 'ai'] as const) {
    state.players[side].mulliganDone = true;
    for (const slot of [0, 6]) {
      placeMinionInSlot(state, side, target, `c${state.nextInstanceNum++}`, slot, { isToken: true });
    }
  }
  return state;
}
