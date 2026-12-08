import { describe, expect, it } from 'vitest';
import {
  applyDamageWithArmorAndLaceration,
  applyHealingWithLaceration,
  createEmptyManaPool,
  createEmptyStatuses,
  createMatch,
  dispatchAction,
  getBoardMinions,
  getEffectiveCreatureStats,
  MAX_CREATURE_SLOTS,
  type GameState,
  type ManaPool,
  type MinionInstance,
} from '@/engine';

function createPlayingState(): GameState {
  for (let seed = 1; seed < 200; seed++) {
    const created = createMatch({
      playerDeckId: 'white_deck',
      aiDeckId: 'black_deck',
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
    instanceId: 'm_1',
    cardId: 'iron_golem',
    ownerId: 'player',
    slotIndex: 0,
    attack: 3,
    health: 4,
    maxHealth: 4,
    baseAttack: 3,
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

describe('v2 Status Effects (Poison/Bleeding/Laceration), Armor, Combat Wear & Day/Night Cycle', () => {
  it('absorbs non-piercing damage with Hero & Creature Armor before reducing HP', () => {
    const base = createPlayingState();
    const armoredTarget = makeCreature({
      instanceId: 'ai_arm',
      ownerId: 'ai',
      slotIndex: 0,
      attack: 2,
      health: 4,
      maxHealth: 4,
      armor: 2,
    });

    let state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          manaPool: poolOf({ RED: 6 }),
          maxManaPool: poolOf({ RED: 6 }),
          hand: [
            { instanceId: 'b1', cardId: 'lightning_bolt' },
            { instanceId: 'b2', cardId: 'lightning_bolt' },
          ],
        },
        ai: {
          ...base.players.ai,
          hero: { ...base.players.ai.hero, hp: 30, armor: 5 },
          board: makeBoard([armoredTarget]),
        },
      },
    };

    // Bolt 1 (3 dmg) on AI Hero (30 HP, 5 Armor) -> 0 HP lost, Armor 5 -> 2
    const r1 = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'b1',
      target: { kind: 'HERO', playerId: 'ai' },
    });
    state = r1.state;
    expect(state.players.ai.hero.hp).toBe(30);
    expect(state.players.ai.hero.armor).toBe(2);
    expect(r1.events).toContainEqual(
      expect.objectContaining({ type: 'DAMAGE_DEALT', amount: 0, armorAbsorbed: 3 }),
    );

    // Bolt 2 (3 dmg) on armored creature (4 HP, 2 Armor) -> 2 absorbed, 1 HP lost (4 -> 3)
    const r2 = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'b2',
      target: { kind: 'MINION', instanceId: 'ai_arm' },
    });
    expect(r2.state.players.ai.board[0]).toMatchObject({ health: 3, armor: 0 });
  });

  it('triggers Poison at end of owner turn piercing Armor, and ends game if Hero dies to Poison', () => {
    const base = createPlayingState();
    const poisonedMinion = makeCreature({
      instanceId: 'p_pois',
      ownerId: 'player',
      slotIndex: 0,
      health: 3,
      maxHealth: 3,
      armor: 5,
      statuses: { poison: 3, bleeding: 0, laceration: 0 },
    });

    const state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          hero: {
            ...base.players.player.hero,
            hp: 2,
            armor: 10,
            statuses: { poison: 2, bleeding: 0, laceration: 0 },
          },
          board: makeBoard([poisonedMinion]),
        },
      },
    };

    const ended = dispatchAction(state, { type: 'END_TURN', playerId: 'player' });
    expect(getBoardMinions(ended.state.players.player)).toHaveLength(0);
    expect(ended.state.players.player.hero.hp).toBe(0);
    expect(ended.state.players.player.hero.armor).toBe(10); // Armor bypassed!
    expect(ended.state.phase).toBe('GAME_OVER');
    expect(ended.state.winner).toBe('AI_WIN');
  });

  it('triggers Bleeding piercing damage on attack & block confirmation', () => {
    const base = createPlayingState();
    const bleedAtt = makeCreature({
      instanceId: 'p_bleed_att',
      ownerId: 'player',
      slotIndex: 0,
      attack: 4,
      health: 5,
      maxHealth: 5,
      armor: 4,
      statuses: { poison: 0, bleeding: 2, laceration: 0 },
    });
    const lethalBleedBlk = makeCreature({
      instanceId: 'ai_bleed_blk',
      ownerId: 'ai',
      slotIndex: 0,
      attack: 3,
      health: 2,
      maxHealth: 2,
      statuses: { poison: 0, bleeding: 2, laceration: 0 },
    });

    let state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: { ...base.players.player, board: makeBoard([bleedAtt]) },
        ai: { ...base.players.ai, board: makeBoard([lethalBleedBlk]) },
      },
    };

    state = dispatchAction(state, { type: 'ENTER_COMBAT', playerId: 'player' }).state;
    state = dispatchAction(state, {
      type: 'CONFIRM_ATTACKERS',
      playerId: 'player',
      attackerInstanceIds: ['p_bleed_att'],
    }).state;

    // Attacker took 2 piercing bleed damage on confirm (5 -> 3), armor untouched (4)
    expect(state.players.player.board[0]).toMatchObject({ health: 3, armor: 4 });

    // Blocker with 2 HP and 2 Bleeding dies on CONFIRM_BLOCKERS before dealing combat damage,
    // while blockedSnapshot stops non-Trample attacker from hitting AI hero
    const afterBlk = dispatchAction(state, {
      type: 'CONFIRM_BLOCKERS',
      playerId: 'ai',
      assignments: { p_bleed_att: ['ai_bleed_blk'] },
    }).state;
    expect(getBoardMinions(afterBlk.players.ai)).toHaveLength(0);
    expect(afterBlk.players.player.board[0]!.health).toBe(3); // Blocker died before striking
    expect(afterBlk.players.ai.hero.hp).toBe(30); // Still counted as blocked
  });

  it('applies Laceration damage amplification and healing reduction', () => {
    const target = {
      hp: 10,
      maxHp: 15,
      armor: 1,
      statuses: { poison: 0, bleeding: 0, laceration: 2 },
    };

    // 3 raw damage + 2 laceration = 5 effective, minus 1 armor = 4 HP damage (10 -> 6)
    const dmgRes = applyDamageWithArmorAndLaceration(target, 3);
    expect(dmgRes.lacerationBonus).toBe(2);
    expect(dmgRes.effectiveDamage).toBe(5);
    expect(dmgRes.armorAbsorbed).toBe(1);
    expect(dmgRes.hpDamage).toBe(4);
    expect(target.hp).toBe(6);

    // 4 raw healing - 2 laceration penalty = 2 effective heal (6 -> 8)
    const healRes = applyHealingWithLaceration(target, 4);
    expect(healRes.lacerationPenalty).toBe(2);
    expect(healRes.healedAmount).toBe(2);
    expect(target.hp).toBe(8);
  });

  it('applies White Combat Wear-down on Attack and Block', () => {
    const base = createPlayingState();
    const sunblade = makeCreature({
      instanceId: 'p_sun',
      cardId: 'sunblade_knight',
      ownerId: 'player',
      slotIndex: 0,
      attack: 4,
      health: 3,
      maxHealth: 3,
      keywords: ['FIRST_STRIKE', 'VIGILANCE'],
      combatWear: { attackDelta: 0, healthDelta: -1, onAttack: true, onBlock: false },
    });
    const guard = makeCreature({
      instanceId: 'ai_guard',
      cardId: 'aegis_bastion_guard',
      ownerId: 'ai',
      slotIndex: 0,
      attack: 3,
      health: 5,
      maxHealth: 5,
      armor: 1,
      combatWear: { attackDelta: -1, healthDelta: -1, onAttack: true, onBlock: true },
    });

    let state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: { ...base.players.player, board: makeBoard([sunblade]) },
        ai: { ...base.players.ai, board: makeBoard([guard]) },
      },
    };

    state = dispatchAction(state, { type: 'ENTER_COMBAT', playerId: 'player' }).state;
    state = dispatchAction(state, {
      type: 'CONFIRM_ATTACKERS',
      playerId: 'player',
      attackerInstanceIds: ['p_sun'],
    }).state;
    const combatRes = dispatchAction(state, {
      type: 'CONFIRM_BLOCKERS',
      playerId: 'ai',
      assignments: { p_sun: ['ai_guard'] },
    });
    const afterCombat = combatRes.state;

    // Sunblade (4 First Strike) hits Guard (5 HP, 1 Armor -> 0 Armor, 2 HP), then Guard strikes for 3 (kills Sunblade)
    // and Guard takes -1/-1 wear -> Guard becomes 2 attack, 1 HP, 4 maxHealth!
    const survivingGuard = getBoardMinions(afterCombat.players.ai)[0];
    expect(survivingGuard.attack).toBe(2);
    expect(survivingGuard.maxHealth).toBe(4);
    expect(combatRes.events).toContainEqual(
      expect.objectContaining({
        type: 'COMBAT_WEAR_APPLIED',
        instanceId: 'ai_guard',
        attackDelta: -1,
        healthDelta: -1,
      }),
    );
  });

  it('cycles DAY -> NIGHT every 2 full rounds and applies Daybreak/Nightfall bonuses & SET_TIME_OF_DAY', () => {
    const base = createPlayingState();
    const dawnSquire = makeCreature({
      instanceId: 'p_dawn',
      cardId: 'dawn_squire',
      ownerId: 'player',
      slotIndex: 0,
      attack: 1,
      health: 3,
      maxHealth: 3,
      keywords: ['LIFELINK'],
    });
    const spellweaver = makeCreature({
      instanceId: 'ai_moon',
      cardId: 'moonfall_spellweaver',
      ownerId: 'ai',
      slotIndex: 0,
      attack: 3,
      health: 4,
      maxHealth: 4,
      keywords: ['FLYING', 'ETB'],
    });

    let state: GameState = {
      ...base,
      timeOfDay: 'DAY',
      dayNightRoundsElapsed: 0,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          manaPool: poolOf({ BLACK: 3, WHITE: 3 }),
          maxManaPool: poolOf({ BLACK: 3, WHITE: 3 }),
          board: makeBoard([dawnSquire]),
          hand: [{ instanceId: 'h_crypt', cardId: 'moonlit_crypt' }],
        },
        ai: {
          ...base.players.ai,
          board: makeBoard([spellweaver]),
        },
      },
    };

    // During DAY: Dawn Squire gets +1 attack (1 -> 2), Moonfall Spellweaver gets 0 bonus (3/4)
    expect(getEffectiveCreatureStats(state, dawnSquire).attack).toBe(2);
    expect(getEffectiveCreatureStats(state, spellweaver)).toMatchObject({ attack: 3, health: 4 });

    // Round 1 ends (Player end -> AI pick + AI end) -> dayNightRoundsElapsed = 1, still DAY
    state = dispatchAction(state, { type: 'END_TURN', playerId: 'player' }).state;
    state = dispatchAction(state, { type: 'PICK_TURN_MANA', playerId: 'ai', color: 'BLACK' }).state;
    state = dispatchAction(state, { type: 'END_TURN', playerId: 'ai' }).state;
    expect(state.timeOfDay).toBe('DAY');
    expect(state.dayNightRoundsElapsed).toBe(1);

    // Round 2 ends -> auto-flips DAY -> NIGHT!
    state = dispatchAction(state, { type: 'PICK_TURN_MANA', playerId: 'player', color: 'WHITE' }).state;
    state = dispatchAction(state, { type: 'END_TURN', playerId: 'player' }).state;
    state = dispatchAction(state, { type: 'PICK_TURN_MANA', playerId: 'ai', color: 'BLACK' }).state;
    const flipRes = dispatchAction(state, { type: 'END_TURN', playerId: 'ai' });
    state = flipRes.state;

    expect(state.timeOfDay).toBe('NIGHT');
    expect(flipRes.events).toContainEqual(
      expect.objectContaining({
        type: 'TIME_OF_DAY_CHANGED',
        from: 'DAY',
        to: 'NIGHT',
        reason: 'AUTO_CYCLE',
      }),
    );

    // During NIGHT: Dawn Squire loses +1 attack (1), Moonfall Spellweaver gains +1/+1 (4/5)!
    expect(getEffectiveCreatureStats(state, state.players.player.board[0]!).attack).toBe(1);
    expect(getEffectiveCreatureStats(state, state.players.ai.board[0]!)).toMatchObject({
      attack: 4,
      health: 5,
    });

    // Card effect SET_TIME_OF_DAY: play Solar Sanctuary -> flips NIGHT -> DAY immediately
    state = dispatchAction(state, { type: 'PICK_TURN_MANA', playerId: 'player', color: 'WHITE' }).state;
    state = {
      ...state,
      players: {
        ...state.players,
        player: {
          ...state.players.player,
          manaPool: poolOf({ WHITE: 4 }),
          hand: [{ instanceId: 'h_solar', cardId: 'solar_sanctuary' }],
        },
      },
    };
    const solarRes = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'h_solar',
      slotIndex: 0,
    });
    expect(solarRes.state.timeOfDay).toBe('DAY');
    expect(solarRes.state.dayNightRoundsElapsed).toBe(0);
    expect(solarRes.events).toContainEqual(
      expect.objectContaining({
        type: 'TIME_OF_DAY_CHANGED',
        from: 'NIGHT',
        to: 'DAY',
        reason: 'CARD_EFFECT',
      }),
    );
  });
});
