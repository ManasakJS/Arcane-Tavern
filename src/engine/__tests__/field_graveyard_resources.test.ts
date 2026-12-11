import { describe, expect, it } from 'vitest';
import {
  canUseGraveyardResource,
  createEmptyManaPool,
  createEmptyStatuses,
  createMatch,
  dispatchAction,
  getResourceMeta,
  MAX_CREATURE_SLOTS,
  type GameState,
  type ManaColor,
  type ManaPool,
  type MinionInstance,
} from '@/engine';

function createPlayingState(playerDeckId = 'yellow_deck', aiDeckId = 'black_deck'): GameState {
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
      const picked = dispatchAction(s2, {
        type: 'PICK_TURN_MANA',
        playerId: 'player',
        color: created.state.players.player.hero.color,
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

describe('v3 1-Slot Field System, Graveyard-to-Resource Conversion & All 7 Resource Abilities', () => {
  it('enforces 1-slot Field replacement (old Field -> graveyard -> +1 resource) and applies all Field auras', () => {
    let state = createPlayingState('white_deck', 'green_deck');
    state = {
      ...state,
      players: {
        ...state.players,
        player: {
          ...state.players.player,
          hero: { ...state.players.player.hero, hp: 20, maxHp: 30 },
          manaPool: poolOf({ WHITE: 5, RED: 5, GREEN: 5, BLACK: 5 }),
          maxManaPool: poolOf({ WHITE: 5, RED: 5, GREEN: 5, BLACK: 5 }),
          hand: [
            { instanceId: 'f_sanc', cardId: 'celestial_sanctuary_field' }, // HEALING_BONUS +2
            { instanceId: 'f_heal', cardId: 'divine_intervention_heal' }, // HEAL_TARGET 5 (+2 aura = 7) + 2 armor
            { instanceId: 'f_cald', cardId: 'volcanic_caldera_field' }, // replaces Sanctuary -> +1 WHITE Light resource!
          ],
        },
        ai: {
          ...state.players.ai,
          board: makeBoard([
            makeCreature({
              instanceId: 'ai_poisoned',
              ownerId: 'ai',
              slotIndex: 0,
              health: 6,
              maxHealth: 6,
              statuses: { ...createEmptyStatuses(), poison: 3 },
            }),
          ]),
        },
      },
    };

    // 1. Play Celestial Sanctuary Field (+3 ETB heal -> 20+3+1=24 with HEALING_BONUS +1!)
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'f_sanc',
    }).state;
    expect(state.players.player.field?.cardId).toBe('celestial_sanctuary_field');
    expect(state.players.player.hero.hp).toBe(24);

    // 2. Replace with Volcanic Caldera -> Sanctuary goes to graveyard & grants +1 WHITE resource!
    const replaceRes = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'f_cald',
    });
    state = replaceRes.state;
    expect(state.players.player.field?.cardId).toBe('volcanic_caldera_field');
    expect(state.players.player.graveyard.some((c) => c.cardId === 'celestial_sanctuary_field')).toBe(
      true,
    );
    expect(state.players.player.resources.WHITE).toBe(1);
    expect(state.players.ai.board[0]!.health).toBe(5); // Caldera ETB AoE 1
    expect(replaceRes.events).toContainEqual(
      expect.objectContaining({
        type: 'RESOURCE_GAINED',
        color: 'WHITE',
        amount: 1,
        sourceCardId: 'celestial_sanctuary_field',
      }),
    );
  });

  it('converts dead/cast cards into Graveyard Resources by mono, multi majority, 50-50 deterministic tiebreak, and colorless fallback', () => {
    const base = createPlayingState('yellow_deck', 'black_deck');

    // 1. Mono-color spell (lightning_bolt -> RED), Multi skewed (aegis_paladin_marshal: 2Y+1W -> YELLOW),
    //    Colorless (iron_golem -> player hero YELLOW), Non-collectible token (skeleton_token -> no payout)
    let state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          manaPool: poolOf({ RED: 4 }),
          maxManaPool: poolOf({ RED: 4 }),
          hand: [{ instanceId: 'c_bolt', cardId: 'lightning_bolt' }],
          board: makeBoard([
            makeCreature({
              instanceId: 'c_marshal',
              cardId: 'aegis_paladin_marshal', // 2Y + 1W -> majority YELLOW
              ownerId: 'player',
              slotIndex: 0,
              health: 1,
            }),
            makeCreature({
              instanceId: 'c_golem',
              cardId: 'iron_golem', // colorless -> hero color YELLOW
              ownerId: 'player',
              slotIndex: 1,
              health: 1,
            }),
            makeCreature({
              instanceId: 'c_tok',
              cardId: 'skeleton_token', // non-collectible -> 0 resource
              ownerId: 'player',
              slotIndex: 2,
              health: 1,
            }),
          ]),
        },
        ai: {
          ...base.players.ai,
          manaPool: poolOf({ RED: 6 }),
          maxManaPool: poolOf({ RED: 6 }),
          hand: [{ instanceId: 'ai_sweep', cardId: 'flame_sweep' }], // 3 dmg AOE
        },
      },
    };

    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'c_bolt',
      target: { kind: 'HERO', playerId: 'ai' },
    }).state;
    expect(state.players.player.resources.RED).toBe(1);

    state = dispatchAction(state, { type: 'END_TURN', playerId: 'player' }).state;
    state = dispatchAction(state, { type: 'PICK_TURN_MANA', playerId: 'ai', color: 'BLACK' }).state;
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'ai',
      instanceId: 'ai_sweep',
    }).state;

    // Marshal (+1 YELLOW) + Iron Golem (+1 YELLOW fallback) died; token did NOT grant any resource!
    expect(state.players.player.resources.YELLOW).toBe(2);
    expect(state.players.player.resources.WHITE).toBe(0);
    expect(state.players.player.resources.BLACK).toBe(0);
    expect(state.players.player.graveyard).toContainEqual(expect.objectContaining({cardId:'skeleton_token'}));

    // 2. 50-50 pip tiebreak (chronomech_scout: 1 YELLOW + 1 GRAY) deterministically hits both colors across seeds
    const tieResults = new Set<ManaColor>();
    for (let seed = 1; seed <= 40; seed++) {
      let s = createPlayingState('yellow_deck', 'red_deck');
      s = {
        ...s,
        rngState: seed * 1013 + 7,
        players: {
          ...s.players,
          player: {
            ...s.players.player,
            board: makeBoard([
              makeCreature({
                instanceId: 'p_scout',
                cardId: 'chronomech_scout', // 1Y + 1GRAY tie!
                ownerId: 'player',
                slotIndex: 0,
                health: 1,
              }),
            ]),
          },
          ai: {
            ...s.players.ai,
            manaPool: poolOf({ RED: 5 }),
            hand: [{ instanceId: 'ai_bolt', cardId: 'lightning_bolt' }],
          },
        },
      };
      s = dispatchAction(s, { type: 'END_TURN', playerId: 'player' }).state;
      s = dispatchAction(s, { type: 'PICK_TURN_MANA', playerId: 'ai', color: 'RED' }).state;
      s = dispatchAction(s, {
        type: 'PLAY_CARD',
        playerId: 'ai',
        instanceId: 'ai_bolt',
        target: { kind: 'MINION', instanceId: 'p_scout' },
      }).state;
      if (s.players.player.resources.YELLOW === 1) tieResults.add('YELLOW');
      if (s.players.player.resources.GRAY === 1) tieResults.add('GRAY');
    }
    expect(tieResults).toEqual(new Set(['YELLOW', 'GRAY']));
  });

  it('executes all 7 Graveyard Resource abilities, enforces per-turn caps, and applies resourceUpgrade modifiers', () => {
    const base = createPlayingState('yellow_deck', 'black_deck');
    const ally = makeCreature({
      instanceId: 'p_ally',
      ownerId: 'player',
      slotIndex: 0,
      attack: 2,
      health: 3,
      maxHealth: 3,
    });

    let state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          hero: { ...base.players.player.hero, hp: 20, maxHp: 30 },
          board: makeBoard([ally]),
          resources: {
            YELLOW: 4, // cost 2, max 1/turn -> +2 armor
            GREEN: 2, // cost 1, max 2/turn -> +1 ATK each
            BLUE: 2, // cost 1, max 2/turn -> +1 HP/+1 MaxHP each
            RED: 6, // cost 2, max 2/turn -> 1 damage to a creature
            BLACK: 4, // cost 2, max 1/turn -> draw 1, -2 self HP
            WHITE: 4, // cost 2, max 1/turn -> +2 hero HP
            GRAY: 4, // cost 2, max 1/turn -> +10s clock
          },
        },
      },
    };

    // 1. YELLOW (Scrap): +2 armor, max 1/turn
    state = dispatchAction(state, { type: 'USE_GRAVEYARD_RESOURCE', playerId: 'player', color: 'YELLOW' }).state;
    expect(state.players.player.hero.armor).toBe(2);
    expect(canUseGraveyardResource(state, 'player', 'YELLOW').valid).toBe(false);

    // 2. GREEN (Fertilizer): +1 ATK twice (max 2/turn), 3rd blocked
    state = dispatchAction(state, {
      type: 'USE_GRAVEYARD_RESOURCE',
      playerId: 'player',
      color: 'GREEN',
      target: { kind: 'MINION', instanceId: 'p_ally' },
    }).state;
    state = dispatchAction(state, {
      type: 'USE_GRAVEYARD_RESOURCE',
      playerId: 'player',
      color: 'GREEN',
      target: { kind: 'MINION', instanceId: 'p_ally' },
    }).state;
    expect(state.players.player.board[0]!.attack).toBe(4);
    expect(canUseGraveyardResource(state, 'player', 'GREEN').valid).toBe(false);

    // 3. BLUE (Water Drop): +1/+1 HP/MaxHP twice (max 2/turn)
    state = dispatchAction(state, {
      type: 'USE_GRAVEYARD_RESOURCE',
      playerId: 'player',
      color: 'BLUE',
      target: { kind: 'MINION', instanceId: 'p_ally' },
    }).state;
    state = dispatchAction(state, {
      type: 'USE_GRAVEYARD_RESOURCE',
      playerId: 'player',
      color: 'BLUE',
      target: { kind: 'MINION', instanceId: 'p_ally' },
    }).state;
    expect(state.players.player.board[0]).toMatchObject({ health: 5, maxHealth: 5 });
    expect(canUseGraveyardResource(state, 'player', 'BLUE').valid).toBe(false);

    // 4. RED (Flame): 1 damage to a creature, twice per turn.
    for (let i = 0; i < 2; i++) {
      state = dispatchAction(state, {
        type: 'USE_GRAVEYARD_RESOURCE', playerId: 'player', color: 'RED',
        target: { kind: 'MINION', instanceId: 'p_ally' },
      }).state;
    }
    expect(state.players.player.board[0]?.health).toBe(3);
    expect(state.players.player.resources.RED).toBe(4);
    expect(canUseGraveyardResource(state, 'player', 'RED').valid).toBe(false);

    // 5. BLACK (Corpse): draw 1, self -2 HP (20 -> 18) — armor 2 absorbs 2 dmg first (armor 2 -> 0, hp 20),
    //    or with 0 armor reduces hp directly. Verify armor absorption then second test or run BLACK before YELLOW:
    const hand0 = state.players.player.hand.length;
    state = dispatchAction(state, { type: 'USE_GRAVEYARD_RESOURCE', playerId: 'player', color: 'BLACK' }).state;
    expect(state.players.player.hand).toHaveLength(hand0 + 1);
    expect(state.players.player.hero.armor).toBe(0);
    expect(state.players.player.hero.hp).toBe(20);
    expect(canUseGraveyardResource(state, 'player', 'BLACK').valid).toBe(false);

    // 6. WHITE (Light): +2 hero HP (still capped at <= maxHp; damage first via RED flame on self or start at 18)
    state = {
      ...state,
      players: {
        ...state.players,
        player: { ...state.players.player, hero: { ...state.players.player.hero, hp: 18 } },
      },
    };
    state = dispatchAction(state, { type: 'USE_GRAVEYARD_RESOURCE', playerId: 'player', color: 'WHITE' }).state;
    expect(state.players.player.hero.hp).toBe(20);
    expect(canUseGraveyardResource(state, 'player', 'WHITE').valid).toBe(false);

    // 7. GRAY (Time): +10,000ms clock time
    const clk0 = state.clock.remainingMs.player;
    state = dispatchAction(state, { type: 'USE_GRAVEYARD_RESOURCE', playerId: 'player', color: 'GRAY' }).state;
    expect(state.clock.remainingMs.player).toBe(clk0 + 10_000);
    expect(canUseGraveyardResource(state, 'player', 'GRAY').valid).toBe(false);

    // Verify resourceUpgrade modifiers (e.g. scrap_forgemaster +2 bonusAmount, hourglass_acolyte costDiscount: 1, chronos_observatory_field +2 bonusAmount)
    let upgradedState: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          board: makeBoard([
            makeCreature({ instanceId: 'u_scrap', cardId: 'scrap_forgemaster', ownerId: 'player', slotIndex: 0 }),
            makeCreature({ instanceId: 'u_hour', cardId: 'hourglass_acolyte', ownerId: 'player', slotIndex: 1 }),
          ]),
          field: {
            instanceId: 'u_obs',
            cardId: 'chronos_observatory_field',
            ownerId: 'player',
            biome: 'CHRONOS',
            tapped: false,
            activatedUsedThisTurn: false,
          },
          resources: { ...createEmptyManaPool(), YELLOW: 2, GRAY: 1 },
        },
      },
    };
    const yellowMod = canUseGraveyardResource(upgradedState, 'player', 'YELLOW');
    expect(yellowMod.bonusAmount).toBe(2);
    expect(yellowMod.effectiveCost).toBe(getResourceMeta('YELLOW').cost);

    const grayMod = canUseGraveyardResource(upgradedState, 'player', 'GRAY');
    expect(grayMod.effectiveCost).toBe(1); // 2 - 1 discount = 1!
    expect(grayMod.bonusAmount).toBe(2); // +2 * 5s = +10s extra (total +20s)!

    const clkBeforeUp = upgradedState.clock.remainingMs.player;
    upgradedState = dispatchAction(upgradedState, { type: 'USE_GRAVEYARD_RESOURCE', playerId: 'player', color: 'YELLOW' }).state;
    upgradedState = dispatchAction(upgradedState, { type: 'USE_GRAVEYARD_RESOURCE', playerId: 'player', color: 'GRAY' }).state;
    expect(upgradedState.players.player.hero.armor).toBe(4); // 2 + 2
    expect(upgradedState.clock.remainingMs.player).toBe(clkBeforeUp + 20_000);
  });
});

describe('Syrren’s match-scoped Flame upgrade', () => {
  const enemyHero = { kind: 'HERO', playerId: 'ai' } as const;
  const ownHero = { kind: 'HERO', playerId: 'player' } as const;
  const creature = { kind: 'MINION', instanceId: 'training-dummy' } as const;
  const shoot = (state: GameState, target: typeof enemyHero | typeof ownHero | typeof creature) =>
    dispatchAction(state, { type: 'USE_GRAVEYARD_RESOURCE', playerId: 'player', color: 'RED', target }).state;

  it('base hero cap is one; permanent upgraded Flame applies burn three times across any legal targets', () => {
    let state = createPlayingState('red_deck', 'black_deck');
    state.players.player.resources.RED = 14;
    state.players.player.manaPool.RED = 12;
    state.players.player.hand.push({ instanceId: 'syrren', cardId: 'ex-red-029' });
    state.players.ai.board[0] = makeCreature({
      instanceId: creature.instanceId, ownerId: 'ai', health: 6, maxHealth: 6, baseHealth: 6, armor: 0,
    });
    const initialLife = state.players.ai.hero.hp;
    state = shoot(state, enemyHero);
    expect(() => shoot(state, enemyHero)).toThrow(/Invalid or missing target/);
    expect(state.players.player.resources.RED).toBe(13);
    state = shoot(state, creature);
    expect(canUseGraveyardResource(state, 'player', 'RED').valid).toBe(false);

    state = dispatchAction(state, {
      type: 'PLAY_CARD', playerId: 'player', instanceId: 'syrren', slotIndex: 0,
    }).state;
    expect(state.players.player.flameUpgradedForMatch).toBe(true);
    expect(state.players.ai.flameUpgradedForMatch).toBeUndefined();
    expect(() => shoot(state, ownHero)).toThrow(/Invalid or missing target/);
    expect(state.players.player.resources.RED).toBe(12);
    state = shoot(state, enemyHero);
    state.players.player.board[0] = null; // Removing the source cannot undo a resolved match upgrade.
    expect(state.players.ai.hero.hp).toBe(initialLife - 1);
    expect(state.players.ai.hero.statuses.burn).toBe(1);
    expect(() => shoot(state, enemyHero)).toThrow();
    expect(state.players.player.resources.RED).toBe(11);

    for (const playerId of ['player', 'ai'] as const) {
      state = dispatchAction(state, { type: 'END_TURN', playerId }).state;
      const opponent = playerId === 'ai' ? 'player' : 'ai';
      state = dispatchAction(state, {
        type: 'PICK_TURN_MANA', playerId: opponent, color: playerId === 'ai' ? 'RED' : 'BLACK',
      }).state;
    }
    expect(state.activePlayer).toBe('player');
    expect(state.players.player.resourceUsesThisTurn.RED).toBe(0);
    for (let i = 0; i < 3; i++) state = shoot(state, enemyHero);
    expect(state.players.ai.hero.statuses.burn).toBe(0); // Fourth stack triggers Combustion.
    expect(() => shoot(state, enemyHero)).toThrow();
    expect(createPlayingState('red_deck', 'black_deck').players.player.flameUpgradedForMatch).toBeUndefined();
  });
});
