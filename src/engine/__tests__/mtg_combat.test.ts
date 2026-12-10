import { describe, expect, it } from 'vitest';
import {
  canAttackCreature,
  canBlockAttacker,
  createEmptyManaPool,
  createEmptyStatuses,
  createMatch,
  dispatchAction,
  getBoardMinions,
  getValidBlockTargets,
  MAX_CREATURE_SLOTS,
  STARTING_HERO_HP,
  type GameState,
  type ManaPool,
  type MinionInstance,
} from '@/engine';

function createPlayingState(): GameState {
  for (let seed = 1; seed < 200; seed++) {
    const created = createMatch({
      playerDeckId: 'white_deck',
      aiDeckId: 'green_deck',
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
      const picked = dispatchAction(s2, {
        type: 'PICK_TURN_MANA',
        playerId: 'player',
        color: 'WHITE',
      }).state;
      return {
        ...picked,
        players: {
          player: { ...picked.players.player, hand: [] },
          ai: { ...picked.players.ai, hand: [] },
        },
      };
    }
  }
  throw new Error('Seed not found');
}

function makeCreature(overrides: Partial<MinionInstance> = {}): MinionInstance {
  return {
    instanceId: 'c_1',
    cardId: 'iron_golem',
    ownerId: 'player',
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

describe('MTG v2 Combat Rules & Keywords', () => {
  it('taps attackers on confirmation except VIGILANCE creatures on FLANK slots (0/6), which stay untapped', () => {
    // Arrange
    const base = createPlayingState();
    const normalAttacker = makeCreature({
      instanceId: 'p_norm',
      ownerId: 'player',
      slotIndex: 1,
      attack: 2,
      health: 3,
    });
    const vigFlankAttacker = makeCreature({
      instanceId: 'p_vig_flank',
      cardId: 'sunblade_knight',
      ownerId: 'player',
      slotIndex: 0,
      attack: 4,
      health: 3,
      keywords: ['FIRST_STRIKE', 'VIGILANCE'],
    });
    const vigCenterAttacker = makeCreature({
      instanceId: 'p_vig_center',
      cardId: 'sunblade_knight',
      ownerId: 'player',
      slotIndex: 3,
      attack: 4,
      health: 3,
      keywords: ['FIRST_STRIKE', 'VIGILANCE'],
    });
    const state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: { ...base.players.player, board: makeBoard([normalAttacker, vigFlankAttacker, vigCenterAttacker]) },
      },
    };

    // Act
    let next = dispatchAction(state, { type: 'ENTER_COMBAT', playerId: 'player' }).state;
    next = dispatchAction(next, { type: 'TOGGLE_ATTACKER', playerId: 'player', instanceId: 'p_norm' }).state;
    next = dispatchAction(next, { type: 'TOGGLE_ATTACKER', playerId: 'player', instanceId: 'p_vig_flank' }).state;
    next = dispatchAction(next, { type: 'TOGGLE_ATTACKER', playerId: 'player', instanceId: 'p_vig_center' }).state;
    const confirmed = dispatchAction(next, { type: 'CONFIRM_ATTACKERS', playerId: 'player' });

    // Assert: FLANK VIGILANCE stays untapped; non-flank VIGILANCE & normal attackers tap
    const pNorm = getBoardMinions(confirmed.state.players.player).find((m) => m.instanceId === 'p_norm')!;
    const pVigFlank = getBoardMinions(confirmed.state.players.player).find((m) => m.instanceId === 'p_vig_flank')!;
    const pVigCenter = getBoardMinions(confirmed.state.players.player).find((m) => m.instanceId === 'p_vig_center')!;
    expect(pNorm.tapped).toBe(true);
    expect(pVigFlank.tapped).toBe(false);
    expect(pVigCenter.tapped).toBe(true);
    expect(confirmed.state.turnStep).toBe('DECLARE_BLOCKERS');
  });

  it('supports Multi-Block ordered lethal damage assignment (6/6 attacker vs 3/3 + 3/4 blockers)', () => {
    // Arrange
    const base = createPlayingState();
    const bigAttacker = makeCreature({
      instanceId: 'att_6_6',
      ownerId: 'player',
      slotIndex: 0,
      attack: 6,
      health: 6,
      maxHealth: 6,
    });
    const blk1 = makeCreature({ instanceId: 'blk_1', ownerId: 'ai', slotIndex: 0, attack: 3, health: 3, maxHealth: 3 });
    const blk2 = makeCreature({ instanceId: 'blk_2', ownerId: 'ai', slotIndex: 1, attack: 3, health: 4, maxHealth: 4 });

    let state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: { ...base.players.player, board: makeBoard([bigAttacker]) },
        ai: { ...base.players.ai, board: makeBoard([blk1, blk2]) },
      },
    };

    // Act
    state = dispatchAction(state, { type: 'ENTER_COMBAT', playerId: 'player' }).state;
    state = dispatchAction(state, {
      type: 'CONFIRM_ATTACKERS',
      playerId: 'player',
      attackerInstanceIds: ['att_6_6'],
    }).state;
    const resolved = dispatchAction(state, {
      type: 'CONFIRM_BLOCKERS',
      playerId: 'ai',
      assignments: { att_6_6: ['blk_1', 'blk_2'] },
    }).state;

    // Assert: att_6_6 died (into graveyard), blk_1 died, blk_2 survived with 1 HP, AI life untouched (30)
    expect(getBoardMinions(resolved.players.player)).toHaveLength(0);
    expect(getBoardMinions(resolved.players.ai).map((m) => m.instanceId)).toEqual(['blk_2']);
    expect(getBoardMinions(resolved.players.ai)[0].health).toBe(1);
    expect(resolved.players.ai.hero.hp).toBe(STARTING_HERO_HP);
    expect(resolved.players.player.graveyard.map((c) => c.instanceId)).toContain('att_6_6');
    expect(resolved.players.ai.graveyard.map((c) => c.instanceId)).toContain('blk_1');
  });

  it('enforces FLYING / REACH blocker legality (ground cannot block Flying; Flying or Reach can)', () => {
    // Arrange
    const base = createPlayingState();
    const flyer = makeCreature({
      instanceId: 'att_fly',
      ownerId: 'player',
      slotIndex: 0,
      attack: 2,
      health: 2,
      keywords: ['FLYING'],
    });
    const groundBlk = makeCreature({ instanceId: 'blk_ground', ownerId: 'ai', slotIndex: 0, keywords: [] });
    const reachBlk = makeCreature({ instanceId: 'blk_reach', ownerId: 'ai', slotIndex: 1, keywords: ['REACH'] });
    const flyBlk = makeCreature({ instanceId: 'blk_fly', ownerId: 'ai', slotIndex: 2, keywords: ['FLYING'] });

    let state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: { ...base.players.player, board: makeBoard([flyer]) },
        ai: { ...base.players.ai, board: makeBoard([groundBlk, reachBlk, flyBlk]) },
      },
    };

    expect(canBlockAttacker(groundBlk, flyer, state)).toBe(false);
    expect(canBlockAttacker(reachBlk, flyer, state)).toBe(true);
    expect(canBlockAttacker(flyBlk, flyer, state)).toBe(true);

    state = dispatchAction(state, { type: 'ENTER_COMBAT', playerId: 'player' }).state;
    state = dispatchAction(state, {
      type: 'CONFIRM_ATTACKERS',
      playerId: 'player',
      attackerInstanceIds: ['att_fly'],
    }).state;

    // Assert getValidBlockTargets & illegal ASSIGN_BLOCKER throws
    expect(getValidBlockTargets(state, 'blk_ground')).toEqual([]);
    expect(getValidBlockTargets(state, 'blk_reach')).toEqual([{ kind: 'MINION', instanceId: 'att_fly' }]);
    expect(getValidBlockTargets(state, 'blk_fly')).toEqual([{ kind: 'MINION', instanceId: 'att_fly' }]);

    expect(() =>
      dispatchAction(state, {
        type: 'ASSIGN_BLOCKER',
        playerId: 'ai',
        blockerInstanceId: 'blk_ground',
        attackerInstanceId: 'att_fly',
      }),
    ).toThrow(/Flying/i);
  });

  it('resolves FIRST_STRIKE before regular damage, preventing counter-damage from slain creatures', () => {
    // Arrange: 3/2 First Strike attacks and gets blocked by 5/3 vanilla
    const base = createPlayingState();
    const firstStriker = makeCreature({
      instanceId: 'p_fs',
      ownerId: 'player',
      slotIndex: 0,
      attack: 3,
      health: 2,
      maxHealth: 2,
      keywords: ['FIRST_STRIKE'],
    });
    const blocker = makeCreature({
      instanceId: 'ai_5_3',
      ownerId: 'ai',
      slotIndex: 0,
      attack: 5,
      health: 3,
      maxHealth: 3,
      keywords: [],
    });

    let state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: { ...base.players.player, board: makeBoard([firstStriker]) },
        ai: { ...base.players.ai, board: makeBoard([blocker]) },
      },
    };

    // Act
    state = dispatchAction(state, { type: 'ENTER_COMBAT', playerId: 'player' }).state;
    state = dispatchAction(state, {
      type: 'CONFIRM_ATTACKERS',
      playerId: 'player',
      attackerInstanceIds: ['p_fs'],
    }).state;
    const resolved = dispatchAction(state, {
      type: 'CONFIRM_BLOCKERS',
      playerId: 'ai',
      assignments: { p_fs: ['ai_5_3'] },
    }).state;

    // Assert: Blocker died in First Strike step and dealt 0 damage back to p_fs
    expect(getBoardMinions(resolved.players.ai)).toHaveLength(0);
    expect(getBoardMinions(resolved.players.player)).toHaveLength(1);
    expect(getBoardMinions(resolved.players.player)[0].health).toBe(2);
  });

  it('resolves TRAMPLE overflow (including when blocker bounced in tricks) while non-Trample blocked deals 0 to player', () => {
    // Arrange: 5/3 Trample and 5/3 non-Trample each blocked by a 1/2, with 2 Unsummon Waves in hand
    const base = createPlayingState();
    const trampler = makeCreature({
      instanceId: 'p_trample',
      ownerId: 'player',
      slotIndex: 0,
      attack: 5,
      health: 3,
      maxHealth: 3,
      keywords: ['TRAMPLE'],
    });
    const normalAtt = makeCreature({
      instanceId: 'p_normal',
      ownerId: 'player',
      slotIndex: 1,
      attack: 5,
      health: 3,
      maxHealth: 3,
      keywords: [],
    });
    const blkA = makeCreature({ instanceId: 'blk_a', ownerId: 'ai', slotIndex: 0, attack: 1, health: 2, maxHealth: 2 });
    const blkB = makeCreature({ instanceId: 'blk_b', ownerId: 'ai', slotIndex: 1, attack: 1, health: 2, maxHealth: 2 });

    let state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          manaPool: poolOf({ BLUE: 5 }),
          maxManaPool: poolOf({ BLUE: 5 }),
          hand: [
            { instanceId: 'uns_1', cardId: 'unsummon_wave' },
            { instanceId: 'uns_2', cardId: 'unsummon_wave' },
          ],
          board: makeBoard([trampler, normalAtt]),
        },
        ai: { ...base.players.ai, board: makeBoard([blkA, blkB]) },
      },
    };

    // Act
    state = dispatchAction(state, { type: 'ENTER_COMBAT', playerId: 'player' }).state;
    state = dispatchAction(state, {
      type: 'CONFIRM_ATTACKERS',
      playerId: 'player',
      attackerInstanceIds: ['p_trample', 'p_normal'],
    }).state;
    state = dispatchAction(state, {
      type: 'CONFIRM_BLOCKERS',
      playerId: 'ai',
      assignments: { p_trample: ['blk_a'], p_normal: ['blk_b'] },
    }).state;
    expect(state.turnStep).toBe('COMBAT_TRICKS');

    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'uns_1',
      target: { kind: 'MINION', instanceId: 'blk_a' },
    }).state;
    expect(state.turnStep).toBe('COMBAT_TRICKS');

    const afterBounce = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'uns_2',
      target: { kind: 'MINION', instanceId: 'blk_b' },
    });

    // Assert: p_trample deals all 5 as Trample overflow (30 -> 25); p_normal deals 0
    expect(afterBounce.state.turnStep).toBe('MAIN_2');
    expect(getBoardMinions(afterBounce.state.players.ai)).toHaveLength(0);
    expect(afterBounce.state.players.ai.hero.hp).toBe(35);
    expect(afterBounce.events).toContainEqual(
      expect.objectContaining({
        type: 'COMBAT_STRIKE',
        attackerInstanceId: 'p_trample',
        amount: 5,
        isTrampleOverflow: true,
      }),
    );
  });

  it('resolves TRAMPLE + DEATHTOUCH by assigning 1 lethal damage per blocker and trampling the rest to hero', () => {
    // Arrange: 5/4 Trample+Deathtouch blocked by 2/8 and 1/6
    const base = createPlayingState();
    const trampleDt = makeCreature({
      instanceId: 'p_td',
      ownerId: 'player',
      slotIndex: 0,
      attack: 5,
      health: 4,
      maxHealth: 4,
      keywords: ['TRAMPLE', 'DEATHTOUCH'],
    });
    const blk1 = makeCreature({ instanceId: 'blk_1', ownerId: 'ai', slotIndex: 0, attack: 2, health: 8, maxHealth: 8 });
    const blk2 = makeCreature({ instanceId: 'blk_2', ownerId: 'ai', slotIndex: 1, attack: 1, health: 6, maxHealth: 6 });

    let state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: { ...base.players.player, board: makeBoard([trampleDt]) },
        ai: { ...base.players.ai, board: makeBoard([blk1, blk2]) },
      },
    };

    // Act
    state = dispatchAction(state, { type: 'ENTER_COMBAT', playerId: 'player' }).state;
    state = dispatchAction(state, {
      type: 'CONFIRM_ATTACKERS',
      playerId: 'player',
      attackerInstanceIds: ['p_td'],
    }).state;
    const resolved = dispatchAction(state, {
      type: 'CONFIRM_BLOCKERS',
      playerId: 'ai',
      assignments: { p_td: ['blk_1', 'blk_2'] },
    });

    // Assert: 1 Deathtouch damage kills each blocker (1+1=2), remaining 3 tramples to AI hero (40 -> 37)
    expect(getBoardMinions(resolved.state.players.ai)).toHaveLength(0);
    expect(resolved.state.players.ai.hero.hp).toBe(37);
    expect(getBoardMinions(resolved.state.players.player)[0].health).toBe(1);
    expect(resolved.events).toContainEqual(
      expect.objectContaining({
        type: 'COMBAT_STRIKE',
        attackerInstanceId: 'p_td',
        amount: 3,
        isTrampleOverflow: true,
      }),
    );
  });

  it('resolves LIFELINK capped at maxHp (40), DEATHTOUCH 1-damage lethal, and HASTE immediate attack', () => {
    // Arrange
    const base = createPlayingState();
    const hasteCard = { instanceId: 'h_gob', cardId: 'ember_goblin' }; // 1/1 HASTE (+1 Flank on slot 0/6)
    const lifelinker = makeCreature({
      instanceId: 'p_ll',
      ownerId: 'player',
      slotIndex: 1,
      attack: 4,
      health: 3,
      keywords: ['LIFELINK'],
    });
    const deathtoucher = makeCreature({
      instanceId: 'p_dt',
      ownerId: 'player',
      slotIndex: 2,
      attack: 1,
      health: 1,
      maxHealth: 1,
      keywords: ['DEATHTOUCH'],
    });
    const bigBlocker = makeCreature({
      instanceId: 'ai_8_8',
      ownerId: 'ai',
      slotIndex: 0,
      attack: 2,
      health: 8,
      maxHealth: 8,
    });

    let state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          hero: { ...base.players.player.hero, hp: STARTING_HERO_HP - 2, maxHp: STARTING_HERO_HP },
          manaPool: poolOf({ RED: 5 }),
          maxManaPool: poolOf({ RED: 5 }),
          hand: [hasteCard],
          board: makeBoard([lifelinker, deathtoucher]),
        },
        ai: { ...base.players.ai, board: makeBoard([bigBlocker]) },
      },
    };

    // Act 1: Summon Haste creature into non-flank slot 3 (so attack = 1) -> can attack immediately
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'h_gob',
      slotIndex: 3,
    }).state;
    expect(canAttackCreature(state, 'player', 'h_gob').valid).toBe(true);

    // Act 2: Attack with all 3; AI blocks 1/1 Deathtouch with 2/8 -> 8-HP blocker dies;
    // Lifelinker + Haste hit face (4 + 1 = 5 dmg), Lifelink heals player 38 -> 40 (strictly capped at maxHp!)
    state = dispatchAction(state, { type: 'ENTER_COMBAT', playerId: 'player' }).state;
    state = dispatchAction(state, {
      type: 'CONFIRM_ATTACKERS',
      playerId: 'player',
      attackerInstanceIds: ['p_ll', 'p_dt', 'h_gob'],
    }).state;
    const resolved = dispatchAction(state, {
      type: 'CONFIRM_BLOCKERS',
      playerId: 'ai',
      assignments: { p_dt: ['ai_8_8'] },
    }).state;

    // Assert
    expect(getBoardMinions(resolved.players.ai)).toHaveLength(0);
    expect(resolved.players.player.hero.hp).toBe(STARTING_HERO_HP);
    expect(resolved.players.ai.hero.hp).toBe(35);
  });

  it('persists creature damage at End of Turn (no auto-heal) while clearing temp buffs/keywords and clamping <= maxHealth', () => {
    // Arrange
    const base = createPlayingState();
    const buffedCreature = makeCreature({
      instanceId: 'p_c',
      ownerId: 'player',
      slotIndex: 0,
      attack: 2,
      health: 1,
      maxHealth: 3,
      baseAttack: 2,
      baseHealth: 3,
    });
    const damagedCreature = makeCreature({
      instanceId: 'p_dmg',
      ownerId: 'player',
      slotIndex: 1,
      attack: 2,
      health: 1,
      maxHealth: 4,
      baseAttack: 2,
      baseHealth: 4,
    });

    let state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          manaPool: poolOf({ YELLOW: 5 }),
          maxManaPool: poolOf({ YELLOW: 5 }),
          hand: [{ instanceId: 'vs_1', cardId: 'valiant_stance' }], // +2/+3 + FIRST_STRIKE + 1 Armor
          board: makeBoard([buffedCreature, damagedCreature]),
        },
      },
    };

    // Act
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'vs_1',
      target: { kind: 'MINION', instanceId: 'p_c' },
    }).state;
    expect(state.players.player.board[0]).toMatchObject({
      attack: 4,
      health: 4,
      maxHealth: 6,
      armor: 1,
      tempAttackBonus: 2,
      tempHealthBonus: 3,
      tempKeywords: ['FIRST_STRIKE'],
    });

    const afterEnd = dispatchAction(state, { type: 'END_TURN', playerId: 'player' });

    // Assert: Temp buffs & temp keywords cleared, p_c health clamped to maxHealth (3),
    // and p_dmg stays damaged at 1/4 (no EOT auto-heal!)
    expect(afterEnd.state.players.player.board[0]).toMatchObject({
      attack: 2,
      health: 3,
      maxHealth: 3,
      tempAttackBonus: 0,
      tempHealthBonus: 0,
      tempKeywords: [],
    });
    expect(afterEnd.state.players.player.board[1]).toMatchObject({
      health: 1,
      maxHealth: 4,
    });
    expect(afterEnd.events).toContainEqual(
      expect.objectContaining({ type: 'END_OF_TURN_CLEANUP', healedCount: 0, clearedBuffCount: 1 }),
    );
  });
});
