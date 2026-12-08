import { describe, expect, it } from 'vitest';
import {
  canAttackCreature,
  canBlockAttacker,
  createMatch,
  dispatchAction,
  getValidBlockTargets,
  type GameState,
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
      const started = dispatchAction(s1, {
        type: 'CONFIRM_MULLIGAN',
        playerId: 'ai',
        replaceInstanceIds: [],
      }).state;
      return {
        ...started,
        players: {
          player: { ...started.players.player, hand: [] },
          ai: { ...started.players.ai, hand: [] },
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

describe('MTG Combat Rules & Keywords', () => {
  it('taps attackers on confirmation except VIGILANCE creatures, which stay untapped', () => {
    // Arrange
    const base = createPlayingState();
    const normalAttacker = makeCreature({ instanceId: 'p_norm', ownerId: 'player', attack: 2, health: 3 });
    const vigAttacker = makeCreature({
      instanceId: 'p_vig',
      cardId: 'sunblade_knight',
      ownerId: 'player',
      attack: 3,
      health: 2,
      keywords: ['FIRST_STRIKE', 'VIGILANCE'],
    });
    const state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: { ...base.players.player, board: [normalAttacker, vigAttacker] },
      },
    };

    // Act
    let next = dispatchAction(state, { type: 'ENTER_COMBAT', playerId: 'player' }).state;
    next = dispatchAction(next, { type: 'TOGGLE_ATTACKER', playerId: 'player', instanceId: 'p_norm' }).state;
    next = dispatchAction(next, { type: 'TOGGLE_ATTACKER', playerId: 'player', instanceId: 'p_vig' }).state;
    const confirmed = dispatchAction(next, { type: 'CONFIRM_ATTACKERS', playerId: 'player' });

    // Assert
    const pNorm = confirmed.state.players.player.board.find((m) => m.instanceId === 'p_norm')!;
    const pVig = confirmed.state.players.player.board.find((m) => m.instanceId === 'p_vig')!;
    expect(pNorm.tapped).toBe(true);
    expect(pVig.tapped).toBe(false);
    expect(confirmed.state.turnStep).toBe('DECLARE_BLOCKERS');
  });

  it('supports Multi-Block ordered lethal damage assignment (6/6 attacker vs 3/3 + 3/4 blockers)', () => {
    // Arrange
    const base = createPlayingState();
    const bigAttacker = makeCreature({
      instanceId: 'att_6_6',
      ownerId: 'player',
      attack: 6,
      health: 6,
      maxHealth: 6,
    });
    const blk1 = makeCreature({ instanceId: 'blk_1', ownerId: 'ai', attack: 3, health: 3, maxHealth: 3 });
    const blk2 = makeCreature({ instanceId: 'blk_2', ownerId: 'ai', attack: 3, health: 4, maxHealth: 4 });

    let state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: { ...base.players.player, board: [bigAttacker] },
        ai: { ...base.players.ai, board: [blk1, blk2] },
      },
    };

    // Act: blk1 ordered first (3 lethal), remaining 3 hits blk2 (4 HP -> survives at 1 HP); 3+3=6 kills attacker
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

    // Assert: att_6_6 died, blk_1 died, blk_2 survived with 1 HP, AI life untouched (20)
    expect(resolved.players.player.board).toHaveLength(0);
    expect(resolved.players.ai.board.map((m) => m.instanceId)).toEqual(['blk_2']);
    expect(resolved.players.ai.board[0].health).toBe(1);
    expect(resolved.players.ai.hero.hp).toBe(20);
  });

  it('enforces FLYING / REACH blocker legality (ground cannot block Flying; Flying or Reach can)', () => {
    // Arrange
    const base = createPlayingState();
    const flyer = makeCreature({
      instanceId: 'att_fly',
      ownerId: 'player',
      attack: 2,
      health: 2,
      keywords: ['FLYING'],
    });
    const groundBlk = makeCreature({ instanceId: 'blk_ground', ownerId: 'ai', keywords: [] });
    const reachBlk = makeCreature({ instanceId: 'blk_reach', ownerId: 'ai', keywords: ['REACH'] });
    const flyBlk = makeCreature({ instanceId: 'blk_fly', ownerId: 'ai', keywords: ['FLYING'] });

    let state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: { ...base.players.player, board: [flyer] },
        ai: { ...base.players.ai, board: [groundBlk, reachBlk, flyBlk] },
      },
    };

    expect(canBlockAttacker(groundBlk, flyer)).toBe(false);
    expect(canBlockAttacker(reachBlk, flyer)).toBe(true);
    expect(canBlockAttacker(flyBlk, flyer)).toBe(true);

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
      attack: 3,
      health: 2,
      maxHealth: 2,
      keywords: ['FIRST_STRIKE'],
    });
    const blocker = makeCreature({
      instanceId: 'ai_5_3',
      ownerId: 'ai',
      attack: 5,
      health: 3,
      maxHealth: 3,
      keywords: [],
    });

    let state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: { ...base.players.player, board: [firstStriker] },
        ai: { ...base.players.ai, board: [blocker] },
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
    expect(resolved.players.ai.board).toHaveLength(0);
    expect(resolved.players.player.board).toHaveLength(1);
    expect(resolved.players.player.board[0].health).toBe(2);
  });

  it('resolves TRAMPLE overflow (including when blocker bounced in tricks) while non-Trample blocked deals 0 to player', () => {
    // Arrange: 5/3 Trample and 5/3 non-Trample each blocked by a 1/2, with 2 Unsummon Waves in hand
    const base = createPlayingState();
    const trampler = makeCreature({
      instanceId: 'p_trample',
      ownerId: 'player',
      attack: 5,
      health: 3,
      maxHealth: 3,
      keywords: ['TRAMPLE'],
    });
    const normalAtt = makeCreature({
      instanceId: 'p_normal',
      ownerId: 'player',
      attack: 5,
      health: 3,
      maxHealth: 3,
      keywords: [],
    });
    const blkA = makeCreature({ instanceId: 'blk_a', ownerId: 'ai', attack: 1, health: 2, maxHealth: 2 });
    const blkB = makeCreature({ instanceId: 'blk_b', ownerId: 'ai', attack: 1, health: 2, maxHealth: 2 });

    let state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          mana: 5,
          hand: [
            { instanceId: 'uns_1', cardId: 'unsummon_wave' },
            { instanceId: 'uns_2', cardId: 'unsummon_wave' },
          ],
          board: [trampler, normalAtt],
        },
        ai: { ...base.players.ai, board: [blkA, blkB] },
      },
    };

    // Act: Both attacked, both blocked -> during COMBAT_TRICKS, bounce both blockers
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

    // Bounce blk_a (blocking p_trample) -> exercises wasBlocked && survivingBlockers.length === 0 && hasTrample
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'uns_1',
      target: { kind: 'MINION', instanceId: 'blk_a' },
    }).state;
    expect(state.turnStep).toBe('COMBAT_TRICKS');

    // Bounce blk_b (blocking non-Trample p_normal) -> p_normal was blocked so deals 0 to hero; combat resolves
    const afterBounce = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'uns_2',
      target: { kind: 'MINION', instanceId: 'blk_b' },
    });

    // Assert: p_trample deals all 5 as Trample overflow (20 -> 15); p_normal deals 0
    expect(afterBounce.state.turnStep).toBe('MAIN_2');
    expect(afterBounce.state.players.ai.board).toHaveLength(0);
    expect(afterBounce.state.players.ai.hero.hp).toBe(15);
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
      attack: 5,
      health: 4,
      maxHealth: 4,
      keywords: ['TRAMPLE', 'DEATHTOUCH'],
    });
    const blk1 = makeCreature({ instanceId: 'blk_1', ownerId: 'ai', attack: 2, health: 8, maxHealth: 8 });
    const blk2 = makeCreature({ instanceId: 'blk_2', ownerId: 'ai', attack: 1, health: 6, maxHealth: 6 });

    let state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: { ...base.players.player, board: [trampleDt] },
        ai: { ...base.players.ai, board: [blk1, blk2] },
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

    // Assert: 1 Deathtouch damage kills each blocker (1+1=2), remaining 3 tramples to AI hero (20 -> 17)
    expect(resolved.state.players.ai.board).toHaveLength(0);
    expect(resolved.state.players.ai.hero.hp).toBe(17);
    expect(resolved.state.players.player.board[0].health).toBe(1);
    expect(resolved.events).toContainEqual(
      expect.objectContaining({
        type: 'COMBAT_STRIKE',
        attackerInstanceId: 'p_td',
        amount: 3,
        isTrampleOverflow: true,
      }),
    );
  });

  it('resolves LIFELINK uncapped above 20 Life, DEATHTOUCH 1-damage lethal, and HASTE immediate attack', () => {
    // Arrange
    const base = createPlayingState();
    const hasteCard = { instanceId: 'h_gob', cardId: 'ember_goblin' }; // 2/1 HASTE
    const lifelinker = makeCreature({
      instanceId: 'p_ll',
      ownerId: 'player',
      attack: 4,
      health: 3,
      keywords: ['LIFELINK'],
    });
    const deathtoucher = makeCreature({
      instanceId: 'p_dt',
      ownerId: 'player',
      attack: 1,
      health: 1,
      maxHealth: 1,
      keywords: ['DEATHTOUCH'],
    });
    const bigBlocker = makeCreature({
      instanceId: 'ai_8_8',
      ownerId: 'ai',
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
          mana: 5,
          hand: [hasteCard],
          board: [lifelinker, deathtoucher],
        },
        ai: { ...base.players.ai, board: [bigBlocker] },
      },
    };

    // Act 1: Summon Haste creature -> can attack immediately
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'h_gob',
    }).state;
    expect(canAttackCreature(state, 'player', 'h_gob').valid).toBe(true);

    // Act 2: Attack with all 3; AI blocks 1/1 Deathtouch with 2/8 -> 8-HP blocker dies from 1 Deathtouch damage;
    // Lifelinker + Haste hit face (4 + 2 = 6 dmg), Lifelink heals player 20 -> 24 (uncapped!)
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
    expect(resolved.players.ai.board).toHaveLength(0);
    expect(resolved.players.player.hero.hp).toBe(24);
    expect(resolved.players.ai.hero.hp).toBe(14);
  });

  it('heals damaged creatures to maxHealth and clears temp buffs/keywords at End of Turn', () => {
    // Arrange
    const base = createPlayingState();
    const creature = makeCreature({
      instanceId: 'p_c',
      ownerId: 'player',
      attack: 2,
      health: 1, // damaged from 3
      maxHealth: 3,
      baseAttack: 2,
      baseHealth: 3,
    });

    let state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          mana: 5,
          hand: [{ instanceId: 'vs_1', cardId: 'valiant_stance' }], // +2/+3 + FIRST_STRIKE temp
          board: [creature],
        },
      },
    };

    // Act: Apply Valiant Stance (+2/+3 + FIRST_STRIKE until end of turn), then END_TURN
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
      tempAttackBonus: 2,
      tempHealthBonus: 3,
      tempKeywords: ['FIRST_STRIKE'],
    });

    const afterEnd = dispatchAction(state, { type: 'END_TURN', playerId: 'player' });

    // Assert: Temp buffs & temp keywords cleared, and creature healed to base maxHealth 3!
    expect(afterEnd.state.players.player.board[0]).toMatchObject({
      attack: 2,
      health: 3,
      maxHealth: 3,
      tempAttackBonus: 0,
      tempHealthBonus: 0,
      tempKeywords: [],
    });
    expect(afterEnd.events).toContainEqual(
      expect.objectContaining({ type: 'END_OF_TURN_CLEANUP', clearedBuffCount: 1 }),
    );
  });
});
