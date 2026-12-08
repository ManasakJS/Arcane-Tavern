import { describe, expect, it } from 'vitest';
import {
  canPlayCard,
  createMatch,
  dispatchAction,
  getValidAttackTargets,
  MAX_BOARD_SIZE,
  type GameState,
  type MinionInstance,
} from '@/engine';

function createPlayingState(): GameState {
  for (let seed = 1; seed < 200; seed++) {
    const created = createMatch({
      playerDeckId: 'warrior_starter',
      aiDeckId: 'mage_starter',
      aiDifficulty: 'normal',
      seed,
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

function makeMinion(overrides: Partial<MinionInstance> = {}): MinionInstance {
  return {
    instanceId: 'm_1',
    cardId: 'shield_bearer',
    ownerId: 'player',
    attack: 3,
    health: 3,
    maxHealth: 3,
    baseAttack: 3,
    baseHealth: 3,
    keywords: [],
    canAttack: true,
    summoningSickness: false,
    attacksThisTurn: 0,
    ...overrides,
  };
}

describe('Keywords (TAUNT, CHARGE, BATTLECRY) & Spell Effects', () => {
  it('enforces TAUNT strictly against enemy Hero and non-Taunt minions until Taunt is cleared', () => {
    // Arrange
    const base = createPlayingState();
    const attacker = makeMinion({ instanceId: 'att_1', ownerId: 'player', attack: 3, health: 4 });
    const aiTaunt = makeMinion({
      instanceId: 'ai_taunt',
      cardId: 'shield_bearer',
      ownerId: 'ai',
      attack: 1,
      health: 3,
      keywords: ['TAUNT'],
    });
    const aiNonTaunt = makeMinion({
      instanceId: 'ai_nontaunt',
      cardId: 'ember_imp',
      ownerId: 'ai',
      attack: 2,
      health: 1,
      keywords: ['CHARGE'],
    });

    const state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: { ...base.players.player, board: [attacker] },
        ai: { ...base.players.ai, board: [aiNonTaunt, aiTaunt] },
      },
    };

    // Act
    const validTargets = getValidAttackTargets(state, 'att_1');

    // Assert: Only Taunt minion is legal
    expect(validTargets).toEqual([{ kind: 'MINION', instanceId: 'ai_taunt' }]);
    expect(() =>
      dispatchAction(state, {
        type: 'ATTACK',
        playerId: 'player',
        attackerInstanceId: 'att_1',
        target: { kind: 'HERO', playerId: 'ai' },
      }),
    ).toThrow(/Taunt/i);
    expect(() =>
      dispatchAction(state, {
        type: 'ATTACK',
        playerId: 'player',
        attackerInstanceId: 'att_1',
        target: { kind: 'MINION', instanceId: 'ai_nontaunt' },
      }),
    ).toThrow(/Taunt/i);

    // Act 2: Kill the Taunt minion
    const afterKillingTaunt = dispatchAction(state, {
      type: 'ATTACK',
      playerId: 'player',
      attackerInstanceId: 'att_1',
      target: { kind: 'MINION', instanceId: 'ai_taunt' },
    }).state;

    // Refresh attacker for verification of post-Taunt targets
    const refreshedState: GameState = {
      ...afterKillingTaunt,
      players: {
        ...afterKillingTaunt.players,
        player: {
          ...afterKillingTaunt.players.player,
          board: afterKillingTaunt.players.player.board.map((m) => ({
            ...m,
            canAttack: true,
            attacksThisTurn: 0,
          })),
        },
      },
    };

    // Assert 2: Now both AI hero and non-Taunt minion are targetable
    const postTauntTargets = getValidAttackTargets(refreshedState, 'att_1');
    expect(postTauntTargets).toEqual([
      { kind: 'HERO', playerId: 'ai' },
      { kind: 'MINION', instanceId: 'ai_nontaunt' },
    ]);
  });

  it('allows CHARGE minions (ember_imp, swift_raider, crimson_charger, storm_lancer) to attack immediately on summon', () => {
    // Arrange
    const chargeCards = [
      { cardId: 'ember_imp', expectedDmg: 2 },
      { cardId: 'swift_raider', expectedDmg: 3 },
      { cardId: 'crimson_charger', expectedDmg: 3 },
      { cardId: 'storm_lancer', expectedDmg: 5 },
    ];

    for (const { cardId, expectedDmg } of chargeCards) {
      const base = createPlayingState();
      const state: GameState = {
        ...base,
        players: {
          ...base.players,
          player: {
            ...base.players.player,
            mana: 10,
            maxMana: 10,
            hand: [{ instanceId: `h_${cardId}`, cardId }],
          },
        },
      };

      // Act
      const afterPlay = dispatchAction(state, {
        type: 'PLAY_CARD',
        playerId: 'player',
        instanceId: `h_${cardId}`,
      }).state;

      const summoned = afterPlay.players.player.board[0];
      expect(summoned.canAttack).toBe(true);
      expect(summoned.summoningSickness).toBe(false);

      const afterAttack = dispatchAction(afterPlay, {
        type: 'ATTACK',
        playerId: 'player',
        attackerInstanceId: summoned.instanceId,
        target: { kind: 'HERO', playerId: 'ai' },
      }).state;

      // Assert
      expect(afterAttack.players.ai.hero.hp).toBe(30 - expectedDmg);
    }
  });

  it('resolves targeted Battlecry when target provided and allows battle_smith as vanilla 2/2 when no friendly minions exist', () => {
    // Arrange 1: Empty friendly board + battle_smith
    const base = createPlayingState();
    const emptyBoardState: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          mana: 10,
          maxMana: 10,
          board: [],
          hand: [{ instanceId: 'bs_empty', cardId: 'battle_smith' }],
        },
      },
    };

    // Act 1
    const check = canPlayCard(emptyBoardState, 'player', 'bs_empty');
    expect(check).toEqual({ valid: true, requiresTarget: false });

    const playedVanilla = dispatchAction(emptyBoardState, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'bs_empty',
    });

    // Assert 1
    expect(playedVanilla.state.players.player.board).toHaveLength(1);
    expect(playedVanilla.state.players.player.board[0]).toMatchObject({
      cardId: 'battle_smith',
      attack: 2,
      health: 2,
    });
    expect(playedVanilla.events.some((e) => e.type === 'BATTLECRY_TRIGGERED')).toBe(false);

    // Arrange 2: Friendly minion on board + battle_smith, and flame_archer targeting enemy minion
    const friendly = makeMinion({ instanceId: 'f_1', ownerId: 'player', attack: 1, health: 3 });
    const enemyTarget = makeMinion({ instanceId: 'e_1', ownerId: 'ai', attack: 2, health: 1 });
    const boardState: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          mana: 10,
          maxMana: 10,
          board: [friendly],
          hand: [
            { instanceId: 'bs_buff', cardId: 'battle_smith' },
            { instanceId: 'fa_ping', cardId: 'flame_archer' },
          ],
        },
        ai: {
          ...base.players.ai,
          board: [enemyTarget],
        },
      },
    };

    // Act 2
    const afterSmith = dispatchAction(boardState, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'bs_buff',
      target: { kind: 'MINION', instanceId: 'f_1' },
    });
    const afterArcher = dispatchAction(afterSmith.state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'fa_ping',
      target: { kind: 'MINION', instanceId: 'e_1' },
    });

    // Assert 2
    const buffed = afterSmith.state.players.player.board.find((m) => m.instanceId === 'f_1')!;
    expect(buffed.attack).toBe(2);
    expect(buffed.health).toBe(4);
    expect(buffed.maxHealth).toBe(4);
    expect(afterArcher.state.players.ai.board).toHaveLength(0);
    expect(afterArcher.events.some((e) => e.type === 'BATTLECRY_TRIGGERED')).toBe(true);
  });

  it('resolves targeted damage spells (arcane_spark, frost_bolt, fireball) on both Heroes and Minions', () => {
    // Arrange
    const base = createPlayingState();
    const enemyMinion = makeMinion({
      instanceId: 'em_big',
      ownerId: 'ai',
      attack: 4,
      health: 6,
      maxHealth: 6,
    });
    let state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          mana: 10,
          maxMana: 10,
          hand: [
            { instanceId: 'sp_1', cardId: 'arcane_spark' },
            { instanceId: 'fb_2', cardId: 'frost_bolt' },
            { instanceId: 'fire_3', cardId: 'fireball' },
          ],
        },
        ai: {
          ...base.players.ai,
          board: [enemyMinion],
        },
      },
    };

    // Act: Arcane Spark (2) + Frost Bolt (3) onto 6-HP minion -> leaves 1 HP; Fireball (5) onto AI Hero
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'sp_1',
      target: { kind: 'MINION', instanceId: 'em_big' },
    }).state;
    expect(state.players.ai.board[0].health).toBe(4);

    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'fb_2',
      target: { kind: 'MINION', instanceId: 'em_big' },
    }).state;
    expect(state.players.ai.board[0].health).toBe(1);

    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'fire_3',
      target: { kind: 'HERO', playerId: 'ai' },
    }).state;

    // Assert
    expect(state.players.ai.hero.hp).toBe(25);
  });

  it('respects MAX_BOARD_SIZE 7 when summoning tokens (pack_leader, tavern_captain)', () => {
    // Arrange: 5 minions on board -> playing tavern_captain (summons 2 squires) summons tavern_captain + 1 squire = 7
    const base = createPlayingState();
    const fiveMinions = Array.from({ length: 5 }, (_, idx) =>
      makeMinion({ instanceId: `m_${idx}`, ownerId: 'player' }),
    );
    const state5: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          mana: 10,
          maxMana: 10,
          board: fiveMinions,
          hand: [{ instanceId: 'tc_1', cardId: 'tavern_captain' }],
        },
      },
    };

    // Act 1
    const res5 = dispatchAction(state5, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'tc_1',
    });

    // Assert 1
    expect(res5.state.players.player.board).toHaveLength(MAX_BOARD_SIZE);
    expect(
      res5.state.players.player.board.filter((m) => m.cardId === 'squire_token'),
    ).toHaveLength(1);

    // Arrange 2: 6 minions on board -> playing pack_leader fills slot 7 with 0 tokens summoned
    const sixMinions = Array.from({ length: 6 }, (_, idx) =>
      makeMinion({ instanceId: `m6_${idx}`, ownerId: 'player' }),
    );
    const state6: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          mana: 10,
          maxMana: 10,
          board: sixMinions,
          hand: [{ instanceId: 'pl_1', cardId: 'pack_leader' }],
        },
      },
    };

    // Act 2
    const res6 = dispatchAction(state6, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'pl_1',
    });

    // Assert 2
    expect(res6.state.players.player.board).toHaveLength(MAX_BOARD_SIZE);
    expect(
      res6.state.players.player.board.filter((m) => m.cardId === 'wolf_pup_token'),
    ).toHaveLength(0);
  });

  it('caps hero healing at 30 maxHp (village_healer, sun_guardian, holy_restoration) and holy_restoration draws 1', () => {
    // Arrange
    const base = createPlayingState();
    const state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          mana: 10,
          maxMana: 10,
          hero: { ...base.players.player.hero, hp: 23, maxHp: 30 },
          hand: [
            { instanceId: 'vh_1', cardId: 'village_healer' }, // +2 -> 25
            { instanceId: 'sg_1', cardId: 'sun_guardian' }, // +3 -> 28
            { instanceId: 'hr_1', cardId: 'holy_restoration' }, // +6 -> capped at 30 (+2 healed) + draw 1
          ],
        },
      },
    };
    const initialDeckLen = state.players.player.deck.length;

    // Act
    const afterVh = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'vh_1',
    });
    expect(afterVh.state.players.player.hero.hp).toBe(25);

    const afterSg = dispatchAction(afterVh.state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'sg_1',
    });
    expect(afterSg.state.players.player.hero.hp).toBe(28);

    const beforeHr: GameState = {
      ...afterSg.state,
      players: {
        ...afterSg.state.players,
        player: {
          ...afterSg.state.players.player,
          mana: 10,
        },
      },
    };
    const afterHr = dispatchAction(beforeHr, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'hr_1',
    });

    // Assert
    expect(afterHr.state.players.player.hero.hp).toBe(30);
    expect(afterHr.state.players.player.deck).toHaveLength(initialDeckLen - 1);
    expect(afterHr.state.players.player.hand).toHaveLength(1);
    expect(afterHr.events).toContainEqual(
      expect.objectContaining({ type: 'HEALING_DONE', amount: 2, newHp: 30 }),
    );
  });

  it('resolves buffs (war_banner), draw (arcane_intellect, archmage_scholar), and AoE (arcane_tempest, flame_wave, inferno_dragon)', () => {
    // Arrange
    const base = createPlayingState();
    const f1 = makeMinion({ instanceId: 'f1', ownerId: 'player', attack: 1, health: 2, maxHealth: 2 });
    const f2 = makeMinion({ instanceId: 'f2', ownerId: 'player', attack: 2, health: 3, maxHealth: 3 });

    const eLow = makeMinion({ instanceId: 'e_low', ownerId: 'ai', attack: 2, health: 2 });
    const eMid = makeMinion({ instanceId: 'e_mid', ownerId: 'ai', attack: 3, health: 6, maxHealth: 6 });
    const eHigh = makeMinion({ instanceId: 'e_high', ownerId: 'ai', attack: 5, health: 9, maxHealth: 9 });

    let state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          mana: 10,
          maxMana: 10,
          board: [f1, f2],
          hand: [
            { instanceId: 'wb', cardId: 'war_banner' },
            { instanceId: 'ai_draw', cardId: 'arcane_intellect' },
            { instanceId: 'as_draw', cardId: 'archmage_scholar' },
          ],
        },
        ai: {
          ...base.players.ai,
          board: [eLow, eMid, eHigh],
        },
      },
    };
    const startDeckLen = state.players.player.deck.length;

    // Act 1: War Banner (+1/+1 to all friendly) + Arcane Intellect (+2 draw) + Archmage Scholar (+2 draw)
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'wb',
    }).state;
    expect(state.players.player.board[0]).toMatchObject({ attack: 2, health: 3, maxHealth: 3 });
    expect(state.players.player.board[1]).toMatchObject({ attack: 3, health: 4, maxHealth: 4 });

    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'ai_draw',
    }).state;
    expect(state.players.player.deck).toHaveLength(startDeckLen - 2);

    state = {
      ...state,
      players: {
        ...state.players,
        player: { ...state.players.player, mana: 10 },
      },
    };
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'as_draw',
    }).state;
    expect(state.players.player.deck).toHaveLength(startDeckLen - 4);
    expect(state.players.player.board).toHaveLength(3);

    // Act 2: Arcane Tempest (2 dmg enemy minions) -> kills e_low (2 HP), e_mid -> 4 HP, e_high -> 7 HP
    state = {
      ...state,
      players: {
        ...state.players,
        player: {
          ...state.players.player,
          mana: 10,
          hand: [
            { instanceId: 'at', cardId: 'arcane_tempest' },
            { instanceId: 'fw', cardId: 'flame_wave' },
          ],
        },
      },
    };
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'at',
    }).state;
    expect(state.players.ai.board.map((m) => m.instanceId)).toEqual(['e_mid', 'e_high']);
    expect(state.players.ai.board[0].health).toBe(4);
    expect(state.players.ai.board[1].health).toBe(7);

    // Act 3: Flame Wave (4 dmg enemy minions) -> kills e_mid (4 HP), e_high -> 3 HP
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'fw',
    }).state;
    expect(state.players.ai.board.map((m) => m.instanceId)).toEqual(['e_high']);
    expect(state.players.ai.board[0].health).toBe(3);

    // Act 4: Inferno Dragon (3 dmg ALL enemies including hero) -> kills e_high (3 HP) & AI hero 30 -> 27
    state = {
      ...state,
      players: {
        ...state.players,
        player: {
          ...state.players.player,
          mana: 10,
          hand: [{ instanceId: 'idrag', cardId: 'inferno_dragon' }],
        },
      },
    };
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'idrag',
    }).state;
    expect(state.players.ai.board).toHaveLength(0);
    expect(state.players.ai.hero.hp).toBe(27);
    expect(state.players.player.hero.hp).toBe(30);
  });
});
