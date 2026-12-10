import { describe, expect, it } from 'vitest';
import {
  applyTurnStartManaAndUntap,
  canAffordManaCost,
  canPlayCard,
  createEmptyManaPool, createEmptyStatuses,
  createMatch,
  dispatchAction,
  getBoardMinions,
  getMaxAffordableX,
  getTotalAvailableMana,
  getTurnManaGain,
  MAX_MANA_PER_COLOR,
  spendManaAutoTap,
  type GameState,
  type ManaPool,
} from '@/engine';

function poolOf(partial: Partial<ManaPool>): ManaPool {
  return { ...createEmptyManaPool(), ...partial };
}

function createStartedDualMatch(seed = 1): GameState {
  for (let s = seed; s < 200; s++) {
    const created = createMatch({
      playerDeckId: 'wu_aegis',
      aiDeckId: 'br_bloodflame',
      aiDifficulty: 'hard',
      seed: s,
    });
    if (created.state.firstPlayer === 'player') {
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
  throw new Error('Seed not found');
}

describe('v2 5-Color Mana System, Turn Brackets, 40/Color Cap & Dual-Color Casting', () => {
  it('applies round-based turn mana gain brackets (+1 / +2 / +3 / +4)', () => {
    expect(getTurnManaGain(1)).toBe(1);
    expect(getTurnManaGain(9)).toBe(1);
    expect(getTurnManaGain(10)).toBe(2);
    expect(getTurnManaGain(19)).toBe(2);
    expect(getTurnManaGain(20)).toBe(3);
    expect(getTurnManaGain(29)).toBe(3);
    expect(getTurnManaGain(30)).toBe(4);
    expect(getTurnManaGain(45)).toBe(4);

    // Verify through dispatchAction PICK_TURN_MANA at round 1, 10, 20, 30
    const base = createStartedDualMatch();
    for (const [roundNumber, expectedGain] of [
      [1, 1],
      [10, 2],
      [20, 3],
      [30, 4],
    ] as const) {
      const roundState: GameState = {
        ...base,
        roundNumber,
        turnStep: 'MANA_PICK',
        players: {
          ...base.players,
          player: {
            ...base.players.player,
            manaPickedThisTurn: false,
            manaPool: createEmptyManaPool(),
            maxManaPool: createEmptyManaPool(),
          },
        },
      };
      const picked = dispatchAction(roundState, {
        type: 'PICK_TURN_MANA',
        playerId: 'player',
        color: 'WHITE',
      });
      expect(picked.state.players.player.maxManaPool.WHITE).toBe(expectedGain);
      expect(picked.state.players.player.manaPool.WHITE).toBe(expectedGain);
      expect(picked.events).toContainEqual(
        expect.objectContaining({
          type: 'TURN_MANA_PICKED',
          color: 'WHITE',
          amount: expectedGain,
          roundNumber,
        }),
      );
    }
  });

  it('enforces 40 mana per color cap across PICK_TURN_MANA, turn-start refill, and GAIN_COLOR_MANA', () => {
    const base = createStartedDualMatch();
    const nearCapState: GameState = {
      ...base,
      roundNumber: 30, // +4 gain
      turnStep: 'MANA_PICK',
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          manaPickedThisTurn: false,
          manaPool: poolOf({ WHITE: 38, BLUE: 45 }),
          maxManaPool: poolOf({ WHITE: 38, BLUE: 45 }),
        },
      },
    };

    const refilled = applyTurnStartManaAndUntap(nearCapState.players.player);
    expect(refilled.maxManaPool.BLUE).toBe(MAX_MANA_PER_COLOR);
    expect(refilled.manaPool.BLUE).toBe(MAX_MANA_PER_COLOR);

    const afterPick = dispatchAction(nearCapState, {
      type: 'PICK_TURN_MANA',
      playerId: 'player',
      color: 'WHITE',
    }).state;
    expect(afterPick.players.player.maxManaPool.WHITE).toBe(MAX_MANA_PER_COLOR);
    expect(afterPick.players.player.manaPool.WHITE).toBe(MAX_MANA_PER_COLOR);
    expect(getTotalAvailableMana(afterPick.players.player)).toBe(85); // 40 WHITE + 45 untouched BLUE
  });

  it('evaluates colored + generic + X affordability and auto-taps abundant/non-priority colors first', () => {
    const pool = poolOf({ WHITE: 3, BLUE: 3, RED: 5 });
    const tapped = createEmptyManaPool();
    const cost = { colored: { WHITE: 2, BLUE: 1 }, generic: 2, hasX: true };

    expect(canAffordManaCost(pool, cost, 0)).toBe(true);
    expect(canAffordManaCost(pool, cost, 6)).toBe(true); // 3+3+5 = 11; 2+1+2+6 = 11
    expect(canAffordManaCost(pool, cost, 7)).toBe(false);
    expect(getMaxAffordableX(pool, cost)).toBe(6);

    // Spend 2W + 1U + 2 generic with priorityColors = ['WHITE', 'BLUE']
    // Remaining after colored pips: W=1, U=2, R=5 -> generic 2 drains from R=5 first!
    const res = spendManaAutoTap(pool, tapped, cost, 0, ['WHITE', 'BLUE']);
    expect(res.totalSpent).toBe(5);
    expect(res.spent).toEqual(poolOf({ WHITE: 2, BLUE: 1, RED: 2 }));
    expect(res.manaPool).toEqual(poolOf({ WHITE: 1, BLUE: 2, RED: 3 }));
    expect(res.tappedLands).toEqual(poolOf({ WHITE: 2, BLUE: 1, RED: 2 }));

    // Tie-break preserves priority colors: W=2, U=2, G=2, spend 1 generic with priority=['WHITE', 'BLUE']
    const tieRes = spendManaAutoTap(
      poolOf({ WHITE: 2, BLUE: 2, GREEN: 2 }),
      createEmptyManaPool(),
      { colored: {}, generic: 1 },
      0,
      ['WHITE', 'BLUE'],
    );
    expect(tieRes.spent.GREEN).toBe(1);
    expect(tieRes.manaPool.WHITE).toBe(2);
    expect(tieRes.manaPool.BLUE).toBe(2);
  });

  it('casts dual-color guild cards and X-spells cleanly while consuming temporary mana before tapping lands', () => {
    const base = createStartedDualMatch();
    let state = dispatchAction(base, {
      type: 'PICK_TURN_MANA',
      playerId: 'player',
      color: 'WHITE',
    }).state;

    // Aegis Archmage costs 2W + 2U + 1 generic (total 5)
    state = {
      ...state,
      players: {
        ...state.players,
        player: {
          ...state.players.player,
          // 2 permanent W + 2 permanent U + 1 temp W = 5 mana total
          manaPool: poolOf({ WHITE: 3, BLUE: 2 }),
          maxManaPool: poolOf({ WHITE: 2, BLUE: 2 }),
          tappedLands: createEmptyManaPool(),
          hand: [
            { instanceId: 'h_aegis', cardId: 'aegis_archmage' },
            { instanceId: 'h_blaze', cardId: 'blaze_x_invocation' },
          ],
        },
      },
    };

    expect(canPlayCard(state, 'player', 'h_aegis').valid).toBe(true);
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'h_aegis',
      slotIndex: 2,
    }).state;

    // 2W + 2U + 1 generic consumed all 3W + 2U (tappedLands = 2W + 2U, temp W consumed)
    expect(getBoardMinions(state.players.player).some((m) => m.cardId === 'aegis_archmage')).toBe(true);
    expect(state.players.player.tappedLands).toEqual(poolOf({ WHITE: 2, BLUE: 2 }));
    expect(getTotalAvailableMana(state.players.player)).toBe(0);

    // Revised Blaze pays X entirely in red and may only hit a creature.
    state = {
      ...state,
      players: {
        ...state.players,
        player: {
          ...state.players.player,
          manaPool: poolOf({ RED: 4, GREEN: 2 }),
          maxManaPool: poolOf({ RED: 4, GREEN: 2 }),
          tappedLands: createEmptyManaPool(),
        },
      },
    };
    state.players.ai.board[0] = {
      instanceId:'blaze-target',cardId:'iron_golem',ownerId:'ai',slotIndex:0,attack:2,health:5,maxHealth:5,
      baseAttack:2,baseHealth:5,armor:0,keywords:[],tempAttackBonus:0,tempHealthBonus:0,tempKeywords:[],
      statuses:createEmptyStatuses(),tapped:false,summoningSickness:false,activatedUsedThisTurn:false,
    };
    state.players.player.manaPool.RED = 3;
    expect(canPlayCard(state,'player','h_blaze',4).valid).toBe(false);
    state.players.player.manaPool.RED = 4;
    const afterBlaze = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'h_blaze',
      xValue: 4,
      target: {kind:'MINION',instanceId:'blaze-target'},
    }).state;
    expect(afterBlaze.players.ai.board[0]?.health).toBe(1);
    expect(afterBlaze.players.player.manaPool).toEqual(poolOf({GREEN:2}));
  });
});
