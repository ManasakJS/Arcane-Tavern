import { describe, expect, it } from 'vitest';
import {
  BURN_COMBUSTION_DAMAGE,
  applyStatus,
  BURN_DURATION_MS,
  BURN_TARGET_TURN_INTERVAL_MS,
  createEmptyManaPool,
  createEmptyStatuses,
  createMatch,
  dispatchAction,
  getBoardMinions,
  MATCH_CLOCK_MS,
  MAX_CREATURE_SLOTS,
  MAX_TIME_EXTENSIONS_PER_MATCH,
  TURN_GUIDELINE_MS,
  type GameState,
  type ManaPool,
  type MinionInstance,
} from '@/engine';

function createPlayingState(playerDeckId = 'gray_deck', aiDeckId = 'red_deck'): GameState {
  for (let seed = 1; seed < 300; seed++) {
    const created = createMatch({
      playerDeckId,
      aiDeckId,
      aiDifficulty: 'normal',
      seed,
    });
    if (created.state.firstPlayer === 'player') {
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
      return {
        ...s2,
        players: {
          player: { ...s2.players.player, hand: [] },
          ai: { ...s2.players.ai, hand: [] },
        },
      };
    }
  }
  throw new Error('Seed not found');
}

function makeCreature(overrides: Partial<MinionInstance> = {}): MinionInstance {
  return {
    instanceId: 'm_1',
    cardId: 'iron_golem',
    ownerId: 'player',
    slotIndex: 0,
    attack: 2,
    health: 4,
    maxHealth: 4,
    baseAttack: 2,
    baseHealth: 4,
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

describe('v3 Chess Clock (15:00 / 1:30), Real-Time Burn & Gray Time Mechanics', () => {
  it('initializes 15:00 clocks, switches activeClockPlayer on Block/Combat Tricks priority, and ends match on 0ms CLOCK_EXPIRED', () => {
    // Arrange
    let state = createPlayingState();
    expect(state.clock.remainingMs.player).toBe(MATCH_CLOCK_MS);
    expect(state.clock.remainingMs.ai).toBe(MATCH_CLOCK_MS);
    expect(state.clock.turnRemainingMs).toBe(TURN_GUIDELINE_MS);
    expect(state.clock.activeClockPlayer).toBe('player');

    // Tick 5000ms during player's MANA_PICK
    state = dispatchAction(state, { type: 'TICK_CLOCK', deltaMs: 5_000 }).state;
    expect(state.clock.remainingMs.player).toBe(MATCH_CLOCK_MS - 5_000);
    expect(state.clock.remainingMs.ai).toBe(MATCH_CLOCK_MS);
    expect(state.clock.turnRemainingMs).toBe(TURN_GUIDELINE_MS - 5_000);

    // Pick mana -> MAIN_1, set up attacker & defender + Instant in AI hand to enter COMBAT_TRICKS
    state = dispatchAction(state, { type: 'PICK_TURN_MANA', playerId: 'player', color: 'GRAY' }).state;
    state = {
      ...state,
      players: {
        ...state.players,
        player: {
          ...state.players.player,
          manaPool: poolOf({ GRAY: 2, RED: 2 }),
          maxManaPool: poolOf({ GRAY: 2, RED: 2 }),
          hand: [{ instanceId: 'p_bolt', cardId: 'lightning_bolt' }],
          board: makeBoard([makeCreature({ instanceId: 'p_att', ownerId: 'player', slotIndex: 0 })]),
        },
        ai: {
          ...state.players.ai,
          manaPool: poolOf({ RED: 2 }),
          maxManaPool: poolOf({ RED: 2 }),
          hand: [{ instanceId: 'ai_bolt', cardId: 'lightning_bolt' }],
          board: makeBoard([makeCreature({ instanceId: 'ai_blk', ownerId: 'ai', slotIndex: 0 })]),
        },
      },
    };

    state = dispatchAction(state, { type: 'ENTER_COMBAT', playerId: 'player' }).state;
    state = dispatchAction(state, {
      type: 'CONFIRM_ATTACKERS',
      playerId: 'player',
      attackerInstanceIds: ['p_att'],
    }).state;

    // DECLARE_BLOCKERS -> activeClockPlayer switches to defendingPlayer ('ai')
    expect(state.turnStep).toBe('DECLARE_BLOCKERS');
    expect(state.clock.activeClockPlayer).toBe('ai');

    state = dispatchAction(state, { type: 'TICK_CLOCK', deltaMs: 3_000 }).state;
    expect(state.clock.remainingMs.ai).toBe(MATCH_CLOCK_MS - 3_000);

    // Confirm blockers -> COMBAT_TRICKS gives defendingPlayer ('ai') priority first when both hold Instants
    state = dispatchAction(state, {
      type: 'CONFIRM_BLOCKERS',
      playerId: 'ai',
      assignments: { p_att: ['ai_blk'] },
    }).state;
    expect(state.turnStep).toBe('COMBAT_TRICKS');
    expect(state.combat?.priorityPlayer).toBe('ai');
    expect(state.clock.activeClockPlayer).toBe('ai');

    // AI passes tricks -> priority & activeClockPlayer switch to 'player' (who has lightning_bolt)
    state = dispatchAction(state, { type: 'PASS_COMBAT_TRICKS', playerId: 'ai' }).state;
    expect(state.combat?.priorityPlayer).toBe('player');
    expect(state.clock.activeClockPlayer).toBe('player');

    // Draining player's remaining clock to 0ms ends match with CLOCK_EXPIRED -> AI_WIN
    const expiredRes = dispatchAction(state, {
      type: 'TICK_CLOCK',
      deltaMs: state.clock.remainingMs.player,
    });
    expect(expiredRes.state.phase).toBe('GAME_OVER');
    expect(expiredRes.state.endReason).toBe('CLOCK_EXPIRED');
    expect(expiredRes.state.winner).toBe('AI_WIN');
    expect(expiredRes.events).toContainEqual(
      expect.objectContaining({
        type: 'GAME_OVER',
        reason: 'CLOCK_EXPIRED',
        winner: 'AI_WIN',
      }),
    );
  });

  it('auto-passes 1:30 turn guideline timer cleanly on MANA_PICK and MAIN_1', () => {
    // Arrange
    let state = createPlayingState();
    expect(state.turnStep).toBe('MANA_PICK');

    // Tick full 90,000ms during MANA_PICK -> auto-picks fallback mana and advances to MAIN_1
    state = dispatchAction(state, { type: 'TICK_CLOCK', deltaMs: TURN_GUIDELINE_MS }).state;
    expect(state.turnStep).toBe('MAIN_1');
    expect(state.players.player.manaPickedThisTurn).toBe(true);
    expect(state.clock.turnRemainingMs).toBe(TURN_GUIDELINE_MS);

    // Tick another 90,000ms during MAIN_1 -> auto-ends turn -> AI's turn starts in MANA_PICK
    state = dispatchAction(state, { type: 'TICK_CLOCK', deltaMs: TURN_GUIDELINE_MS }).state;
    expect(state.activePlayer).toBe('ai');
    expect(state.turnStep).toBe('MANA_PICK');
    expect(state.clock.activeClockPlayer).toBe('ai');
  });

  it('resolves Burn 10s real-time ticks, 30s expiry, Burn Amplify Field, selfClockCostMs, and 3-stack Combustion (+3 dmg)', () => {
    // Arrange
    let state = createPlayingState('red_deck', 'blue_deck');
    state = dispatchAction(state, { type: 'PICK_TURN_MANA', playerId: 'player', color: 'RED' }).state;

    const aiTarget = makeCreature({
      instanceId: 'ai_burn_target',
      ownerId: 'ai',
      slotIndex: 0,
      attack: 2,
      health: 10,
      maxHealth: 10,
    });
    state = {
      ...state,
      players: {
        ...state.players,
        player: {
          ...state.players.player,
          manaPool: poolOf({ RED: 10 }),
          maxManaPool: poolOf({ RED: 10 }),
          hand: [
            { instanceId: 'c_ignition_1', cardId: 'searing_ignition' }, // 2 dmg + burn 1 + selfClockCostMs 5000
            { instanceId: 'c_ignition_2', cardId: 'searing_ignition' },
            { instanceId: 'c_ignition_3', cardId: 'searing_ignition' },
          ],
        },
        ai: {
          ...state.players.ai,
          board: makeBoard([aiTarget]),
        },
      },
    };

    // Cast Searing Ignition #1 -> deducts 5,000ms from player clock, deals 2 dmg (10 -> 8), applies burn=1 (30s)
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'c_ignition_1',
      target: { kind: 'MINION', instanceId: 'ai_burn_target' },
    }).state;
    expect(state.clock.remainingMs.player).toBe(MATCH_CLOCK_MS - 5_000);
    expect(state.players.ai.board[0]!.health).toBe(8);
    expect(state.players.ai.board[0]!.statuses.burn).toBe(1);
    expect(state.players.ai.board[0]!.statuses.burnRemainingMs).toBe(BURN_DURATION_MS);

    // End turn -> AI turn (activeClockPlayer = 'ai') -> Burn ticks in real time on AI creature!
    state = dispatchAction(state, { type: 'END_TURN', playerId: 'player' }).state;
    expect(state.clock.activeClockPlayer).toBe('ai');

    // 15s on the affected side -> 1 burn damage (8 -> 7)
    state = dispatchAction(state, { type: 'TICK_CLOCK', deltaMs: BURN_TARGET_TURN_INTERVAL_MS }).state;
    expect(state.players.ai.board[0]!.health).toBe(7);
    expect(state.players.ai.board[0]!.statuses.burnRemainingMs).toBe(20_000);

    // Remaining 30s on the affected side -> 2 more burn ticks (7 -> 5) and Burn expires (burn = 0)!
    state = dispatchAction(state, { type: 'TICK_CLOCK', deltaMs: 30_000 }).state;
    expect(state.players.ai.board[0]!.health).toBe(5);
    expect(state.players.ai.board[0]!.statuses.burn).toBe(0);
    expect(state.players.ai.board[0]!.statuses.burnRemainingMs).toBe(0);

    // Advance back to player's MAIN_1 to test 4-stack Burn Combustion (up to 14 damage)
    state = dispatchAction(state, { type: 'PICK_TURN_MANA', playerId: 'ai', color: 'BLUE' }).state;
    state = dispatchAction(state, { type: 'END_TURN', playerId: 'ai' }).state;
    state = dispatchAction(state, { type: 'PICK_TURN_MANA', playerId: 'player', color: 'RED' }).state;

    // Put fresh target with 30 HP and one Burn, then cast Hellfire Eruption for 4 damage and 3 more stacks.
    state = {
      ...state,
      players: {
        ...state.players,
        player: {
          ...state.players.player,
          manaPool: poolOf({ RED: 10 }),
          hand: [{ instanceId: 'c_hellfire', cardId: 'hellfire_eruption' }],
        },
        ai: {
          ...state.players.ai,
          board: makeBoard([
            makeCreature({
              instanceId: 'ai_combust',
              ownerId: 'ai',
              slotIndex: 0,
              health: 30,
              maxHealth: 30,
            }),
          ]),
        },
      },
    };
    applyStatus(state, 'player', {kind:'MINION',instanceId:'ai_combust'}, 'burn', 1, []);
    const combustRes = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'c_hellfire',
      target: { kind: 'MINION', instanceId: 'ai_combust' },
    });

    expect(combustRes.events).toContainEqual(
      expect.objectContaining({
        type: 'STATUS_EVOLVED',
        fromStatus: 'burn',
        toStatus: 'combustion',
        stacks: 4,
        damage: BURN_COMBUSTION_DAMAGE,
      }),
    );
    const targetAfterCombust = getBoardMinions(combustRes.state.players.ai)[0];
    expect(targetAfterCombust.health).toBe(30 - 4 - BURN_COMBUSTION_DAMAGE);
    expect(targetAfterCombust.statuses.burn).toBe(0);
  });

  it('resolves Gray SPEND_CLOCK_BUFF, PHASE_OUT_RETURN, TIME_FOR_MANA, and GAIN_CLOCK_TIME non-loop cap (MAX_TIME_EXTENSIONS_PER_MATCH)', () => {
    // Arrange
    let state = createPlayingState('gray_deck', 'blue_deck');
    state = dispatchAction(state, { type: 'PICK_TURN_MANA', playerId: 'player', color: 'GRAY' }).state;

    const drake = makeCreature({
      instanceId: 'p_drake',
      cardId: 'paradox_drake',
      ownerId: 'player',
      slotIndex: 2,
      attack: 3,
      health: 3,
      maxHealth: 3,
    });
    state = {
      ...state,
      players: {
        ...state.players,
        player: {
          ...state.players.player,
          manaPool: poolOf({ GRAY: 15 }),
          maxManaPool: poolOf({ GRAY: 15 }),
          board: makeBoard([drake]),
          hand: [
            { instanceId: 'c_invest', cardId: 'time_investment' }, // SPEND_CLOCK_BUFF 30s -> +3/+3
            { instanceId: 'c_accel', cardId: 'mana_acceleration_ritual' }, // TIME_FOR_MANA 30s -> +2 GRAY
            { instanceId: 'c_ext_1', cardId: 'time_extension_edict' }, // +60s (#1)
            { instanceId: 'c_ext_2', cardId: 'time_extension_edict' }, // +60s (#2)
            { instanceId: 'c_ext_3', cardId: 'time_extension_edict' }, // +60s (#3)
            { instanceId: 'c_ext_4', cardId: 'time_extension_edict' }, // capped (#4 -> +0s!)
          ],
        },
      },
    };

    // 1. SPEND_CLOCK_BUFF (-30s, +3/+3 -> 6/6)
    const clock0 = state.clock.remainingMs.player;
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'c_invest',
      target: { kind: 'MINION', instanceId: 'p_drake' },
    }).state;
    expect(state.clock.remainingMs.player).toBe(clock0 - 30_000);
    expect(state.players.player.board[2]).toMatchObject({ attack: 6, health: 6 });

    // 2. TIME_FOR_MANA (-30s, +2 permanent GRAY mana)
    const grayMaxBefore = state.players.player.maxManaPool.GRAY;
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'c_accel',
    }).state;
    expect(state.clock.remainingMs.player).toBe(clock0 - 60_000);
    expect(state.players.player.maxManaPool.GRAY).toBe(grayMaxBefore + 2);

    // 3. GAIN_CLOCK_TIME cap: first 3 extensions add +60s each; 4th is ignored!
    expect(MAX_TIME_EXTENSIONS_PER_MATCH).toBe(3);
    for (const id of ['c_ext_1', 'c_ext_2', 'c_ext_3']) {
      const before = state.clock.remainingMs.player;
      state = dispatchAction(state, {
        type: 'PLAY_CARD',
        playerId: 'player',
        instanceId: id,
      }).state;
      expect(state.clock.remainingMs.player).toBe(before + 60_000);
    }
    expect(state.players.player.timeExtensionsUsed).toBe(3);

    const beforeFourth = state.clock.remainingMs.player;
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'c_ext_4',
    }).state;
    expect(state.clock.remainingMs.player).toBe(beforeFourth);
    expect(state.players.player.timeExtensionsUsed).toBe(3);

    // 4. PHASE_OUT_RETURN via paradox_drake ability -> leaves board -> returns at player's next turn with +1/+1
    const phaseRes = dispatchAction(state, {
      type: 'ACTIVATE_ABILITY',
      playerId: 'player',
      sourceKind: 'MINION',
      instanceId: 'p_drake',
      abilityId: 'drake_blink',
    });
    state = phaseRes.state;
    expect(state.players.player.board[2]).toBeNull();
    expect(state.players.player.phasedOut).toHaveLength(1);
    expect(phaseRes.events).toContainEqual(
      expect.objectContaining({ type: 'CREATURE_PHASED_OUT', instanceId: 'p_drake', turns: 1 }),
    );

    // End player turn -> AI turn -> Player next turn starts -> p_drake phases back in at slot 2 as 7/7!
    state = dispatchAction(state, { type: 'END_TURN', playerId: 'player' }).state;
    state = dispatchAction(state, { type: 'PICK_TURN_MANA', playerId: 'ai', color: 'BLUE' }).state;
    const returnRes = dispatchAction(state, { type: 'END_TURN', playerId: 'ai' });
    state = returnRes.state;

    expect(state.players.player.phasedOut).toHaveLength(0);
    expect(state.players.player.board[2]).toMatchObject({
      instanceId: 'p_drake',
      attack: 7,
      health: 7,
      summoningSickness: false,
    });
    expect(returnRes.events).toContainEqual(
      expect.objectContaining({
        type: 'CREATURE_PHASED_IN',
        instanceId: 'p_drake',
        slotIndex: 2,
        attack: 7,
        health: 7,
      }),
    );
  });
});
