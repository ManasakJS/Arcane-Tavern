import { describe, expect, it } from 'vitest';
import {
  canPlayCard, computeNextAiAction, createEmptyManaPool, createMatch, dispatchAction, getCardDef,
  getCollectibleCards, hasPlayableInstant, placeMinionInSlot,
} from '@/engine';
import { projectStateForSeat, remapActionFromClient } from '../../../server/projection';
import type { PlayerId } from '../types';

function makeMatch() {
  const { state } = createMatch({ playerDeckId: 'red_deck', aiDeckId: 'red_deck', aiDifficulty: 'normal', seed: 413 });
  state.phase = 'PLAYING';
  state.activePlayer = 'player';
  state.turnStep = 'MAIN_1';
  for (const player of Object.values(state.players)) {
    player.hand = [];
    player.manaPool = createEmptyManaPool();
  }
  return state;
}

describe('live card payments', () => {
  it('opens Combat Tricks for a zero-cost Instant after ปรับขบวนฉุกเฉิน', () => {
    const state = makeMatch();
    placeMinionInSlot(state, 'player', getCardDef('glo-yel-001'), 'returnee', 0);
    placeMinionInSlot(state, 'ai', getCardDef('ember_goblin'), 'attacker', 3);
    state.players.player.hand = [
      { cardId: 'glo-clr-yel-02', instanceId: 'discount' },
      { cardId: 'glo-ctl-yel-07', instanceId: 'trick' },
    ];
    state.players.player.manaPool.YELLOW = 6;
    const after = dispatchAction(state, { type: 'PLAY_CARD', playerId: 'player', instanceId: 'discount',
      targets: [{ kind: 'MINION', instanceId: 'returnee' }] }).state;
    expect(after.players.player.manaPool.YELLOW).toBe(0);
    expect(after.players.player.hand.find(c => c.instanceId === 'trick')?.coloredManaDiscount).toEqual({ YELLOW: 2 });
    after.activePlayer = 'ai';
    after.turnStep = 'DECLARE_BLOCKERS';
    after.combat = { attackingPlayer: 'ai', defendingPlayer: 'player', attackers: ['attacker'],
      blockers: {}, blockedSnapshot: {}, priorityPlayer: 'ai', tricksPassedBy: [] };
    const opened = dispatchAction(after, { type: 'CONFIRM_BLOCKERS', playerId: 'player', assignments: {} }).state;
    expect(opened.turnStep).toBe('COMBAT_TRICKS');
    expect(opened.combat?.priorityPlayer).toBe('player');
    const paid = dispatchAction(opened, { type: 'PLAY_CARD', playerId: 'player', instanceId: 'trick' }).state;
    expect(paid.players.player.manaPool.YELLOW).toBe(0);
    expect(paid.players.player.hand.some(c => c.instanceId === 'trick')).toBe(false);
  });

  it('does not advertise an Instant when a mandatory choice blocks casting', () => {
    const state = makeMatch();
    state.players.player.hand = [{ cardId: 'glo-ctl-yel-07', instanceId: 'trick' }];
    state.players.player.manaPool.YELLOW = 3;
    state.turnStep = 'COMBAT_TRICKS';
    state.combat = { attackingPlayer: 'ai', defendingPlayer: 'player', attackers: [], blockers: {},
      blockedSnapshot: {}, priorityPlayer: 'player', tricksPassedBy: [] };
    state.pendingDrawHandChoice = { playerId: 'player', destination: 'FORGE_DRILL', sourceInstanceId: 'choice' };
    expect(canPlayCard(state, 'player', 'trick').valid).toBe(false);
    expect(hasPlayableInstant(state, 'player')).toBe(false);
  });

  it('uses the minimum for a preflight and rejects an explicit zero when X must be positive', () => {
    const state = makeMatch();
    state.players.player.hand = [{ cardId: 'blaze_x_invocation', instanceId: 'x' }];
    state.players.player.manaPool.RED = 3;
    placeMinionInSlot(state, 'ai', getCardDef('glo-grn-013'), 'target', 3);
    expect(canPlayCard(state, 'player', 'x').valid).toBe(true);
    expect(canPlayCard(state, 'player', 'x', 0).valid).toBe(false);
    expect(canPlayCard(state, 'player', 'x', 3).valid).toBe(true);
    expect(canPlayCard(state, 'player', 'x', 4).valid).toBe(false);
  });

  it.each<PlayerId>(['player', 'ai'])('charges only red for X on reflected PvP seat %s', (seat) => {
    const state = makeMatch();
    state.activePlayer = seat;
    state.players[seat].manaPool.RED = 3;
    state.players[seat].manaPool.BLUE = 9;
    state.players[seat].maxManaPool = { ...state.players[seat].manaPool };
    state.players[seat].hand = [{ cardId: 'blaze_x_invocation', instanceId: 'x' }];
    const other = seat === 'player' ? 'ai' : 'player';
    placeMinionInSlot(state, other, getCardDef('glo-grn-013'), 'target', 3);
    const view = projectStateForSeat(state, seat);
    expect(canPlayCard(view, 'player', 'x', 4).valid).toBe(false);
    const action = remapActionFromClient({ type: 'PLAY_CARD', playerId: 'player', instanceId: 'x',
      xValue: 3, target: { kind: 'MINION', instanceId: 'target' } }, seat);
    const paid = projectStateForSeat(dispatchAction(state, action).state, seat);
    expect(paid.players.player.manaPool).toMatchObject({ RED: 0, BLUE: 9 });
    expect(paid.players.player.tappedLands).toMatchObject({ RED: 3, BLUE: 0 });
    expect(paid.players.ai.board[3]!.health).toBe(view.players.ai.board[3]!.health - 3);
  });

  it('AI picks red instead of its primary blue to unlock a positive-X red spell', () => {
    const state = makeMatch();
    state.activePlayer = 'ai';
    state.turnStep = 'MANA_PICK';
    state.players.ai.deckColors = ['BLUE', 'RED'];
    state.players.ai.hand = [{ cardId: 'blaze_x_invocation', instanceId: 'x' }];
    placeMinionInSlot(state, 'player', getCardDef('glo-grn-013'), 'target', 3);
    expect(computeNextAiAction(state)).toEqual({ type: 'PICK_TURN_MANA', playerId: 'ai', color: 'RED' });
  });

  it('has no generic pip on existing single-color collectible cards of any type', () => {
    for (const card of getCollectibleCards().filter(c => c.colors.length === 1)) {
      const color = card.colors[0];
      expect(card.manaCost.generic, card.id).toBe(0);
      expect(card.manaCost.colored, card.id).toEqual(card.cost > 0 ? { [color]: card.cost } : {});
      if (card.manaCost.hasX) expect(card.manaCost.xColor, card.id).toBe(color);
    }
  });
});
