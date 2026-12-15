// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { computeProjectedPlayOptions } from '../playOptions';
import { EXCALIBUR_WAVE } from '../../src/engine/midasQueen';
import { createMatch } from '../../src/engine/reducer';
import { createEmptyStatuses } from '../../src/engine/status';
import type { MinionInstance } from '../../src/engine/types';

function makeTestMinion(
  instanceId: string,
  cardId: string,
  ownerId: 'player' | 'ai',
  slotIndex: number,
  attack = 4,
  health = 5,
): MinionInstance {
  return {
    instanceId,
    cardId,
    ownerId,
    slotIndex,
    baseAttack: attack,
    baseHealth: health,
    attack,
    health,
    maxHealth: health,
    armor: 0,
    keywords: [],
    tempKeywords: [],
    tempAttackBonus: 0,
    tempHealthBonus: 0,
    statuses: createEmptyStatuses(),
    tapped: false,
    summoningSickness: false,
    activatedUsedThisTurn: false,
  };
}

describe('computeProjectedPlayOptions choice specs', () => {
  it('projects EXCALIBUR_CHOICE with EXCALIBUR_WAVE modeOption and enemy Legendary candidates only for acting seat', () => {
    const { state } = createMatch({
      playerDeckId: 'white_deck',
      aiDeckId: 'white_deck',
      aiDifficulty: 'hard',
      seed: 101,
    });
    state.phase = 'PLAYING';
    state.turnStep = 'MAIN_1';
    state.activePlayer = 'player';

    const enemyLegendary = makeTestMinion('ai-leg-1', 'archangel_aurelia', 'ai', 2, 5, 6);
    const enemyCommon = makeTestMinion('ai-com-1', 'dawn_squire', 'ai', 0, 1, 2);
    state.players.ai.board[2] = enemyLegendary;
    state.players.ai.board[0] = enemyCommon;

    state.pendingBoardKeepChoice = {
      casterId: 'player',
      playerId: 'player',
      sourceInstanceId: 'excalibur-cast-1',
      limit: 1,
      outcome: 'EXCALIBUR_CHOICE',
      casterMustMaximize: true,
    };

    const playerOpts = computeProjectedPlayOptions(state, 'player');
    expect(playerOpts.actingSeat).toBe('player');
    expect(playerOpts.boardKeepChoice).toBeDefined();
    expect(playerOpts.boardKeepChoice!.outcome).toBe('EXCALIBUR_CHOICE');
    expect(playerOpts.boardKeepChoice!.singleSelect).toBe(true);
    expect(playerOpts.boardKeepChoice!.modeOptions.map((m) => m.id)).toContain(EXCALIBUR_WAVE);
    expect(playerOpts.boardKeepChoice!.cardCandidates.map((c) => c.instanceId)).toEqual(['ai-leg-1']);

    const aiOpts = computeProjectedPlayOptions(state, 'ai');
    expect(aiOpts.boardKeepChoice).toBeUndefined();
  });

  it('projects HOUSEKEEPER_BOTTOM top 3 own deck cards only for acting seat (Fog-of-War)', () => {
    const { state } = createMatch({
      playerDeckId: 'white_deck',
      aiDeckId: 'red_deck',
      aiDifficulty: 'hard',
      seed: 202,
    });
    state.phase = 'PLAYING';
    state.turnStep = 'MAIN_1';
    state.activePlayer = 'player';
    state.pendingDrawHandChoice = {
      playerId: 'player',
      destination: 'HOUSEKEEPER_BOTTOM',
      sourceInstanceId: 'hk-1',
    };

    const expectedTop3 = state.players.player.deck.slice(0, 3).map((c) => c.instanceId);
    const playerOpts = computeProjectedPlayOptions(state, 'player');
    expect(playerOpts.drawHandChoice).toBeDefined();
    expect(playerOpts.drawHandChoice!.destination).toBe('HOUSEKEEPER_BOTTOM');
    expect(playerOpts.drawHandChoice!.min).toBe(1);
    expect(playerOpts.drawHandChoice!.max).toBe(1);
    expect(playerOpts.drawHandChoice!.multiSelect).toBe(false);
    expect(playerOpts.drawHandChoice!.cardCandidates.map((c) => c.instanceId)).toEqual(expectedTop3);

    const aiOpts = computeProjectedPlayOptions(state, 'ai');
    expect(aiOpts.drawHandChoice).toBeUndefined();
  });

  it('projects WHITE_BOUNDARY_SLOT with 7 white-slot-0..6 options', () => {
    const { state } = createMatch({
      playerDeckId: 'white_deck',
      aiDeckId: 'red_deck',
      aiDifficulty: 'normal',
      seed: 303,
    });
    state.phase = 'PLAYING';
    state.turnStep = 'MAIN_1';
    state.activePlayer = 'player';
    state.players.player.board[3] = makeTestMinion('ply-c', 'dawn_squire', 'player', 3, 1, 2);
    state.pendingBoardKeepChoice = {
      casterId: 'player',
      playerId: 'player',
      sourceInstanceId: 'white-bound-1',
      limit: 1,
      outcome: 'WHITE_BOUNDARY_SLOT',
      casterMustMaximize: true,
    };

    const opts = computeProjectedPlayOptions(state, 'player');
    expect(opts.boardKeepChoice).toBeDefined();
    expect(opts.boardKeepChoice!.slotOptions).toHaveLength(7);
    expect(opts.boardKeepChoice!.slotOptions.map((s) => s.id)).toEqual([
      'white-slot-0',
      'white-slot-1',
      'white-slot-2',
      'white-slot-3',
      'white-slot-4',
      'white-slot-5',
      'white-slot-6',
    ]);
    expect(opts.boardKeepChoice!.slotOptions[3].occupantCardId).toBe('dawn_squire');
  });

  it('projects END_TURN_DISCARD with exact excess count and multiSelect=true', () => {
    const { state } = createMatch({
      playerDeckId: 'white_deck',
      aiDeckId: 'red_deck',
      aiDifficulty: 'normal',
      seed: 404,
    });
    state.phase = 'PLAYING';
    state.turnStep = 'MAIN_2';
    state.activePlayer = 'player';
    while (state.players.player.hand.length < 12 && state.players.player.deck.length > 0) {
      state.players.player.hand.push(state.players.player.deck.shift()!);
    }
    state.pendingDrawHandChoice = {
      playerId: 'player',
      destination: 'END_TURN_DISCARD',
      sourceInstanceId: 'end-turn',
    };

    const opts = computeProjectedPlayOptions(state, 'player');
    expect(opts.drawHandChoice).toBeDefined();
    expect(opts.drawHandChoice!.destination).toBe('END_TURN_DISCARD');
    expect(opts.drawHandChoice!.min).toBe(2);
    expect(opts.drawHandChoice!.max).toBe(2);
    expect(opts.drawHandChoice!.multiSelect).toBe(true);
    expect(opts.drawHandChoice!.cardCandidates.length).toBeGreaterThanOrEqual(12);
  });
});
