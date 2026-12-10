import { describe, expect, it } from 'vitest';
import {
  canAttackCreature,
  canBlockAttacker,
  canPlayCard,
  createEmptyManaPool,
  createEmptyStatuses,
  createMatch,
  dispatchAction,
  getBoardMinions,
  getCardDef,
  getEffectiveCreatureStats,
  getTargetRejectionReason,
  MAX_CREATURE_SLOTS,
  STARTING_HERO_HP,
  type GameState,
  type ManaPool,
  type MinionInstance,
} from '@/engine';

function createPlayingState(playerDeckId = 'white_deck', aiDeckId = 'black_deck'): GameState {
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

describe('v3 7-Color Mechanics, Keywords, Removal Caps & Target Rejection Reasons', () => {
  it('enforces WALL blocks-only (cannot attack, can block) and FLANK-only VIGILANCE (0 & 6 only)', () => {
    const base = createPlayingState();
    const wall = makeCreature({
      instanceId: 'p_wall',
      cardId: 'citadel_shieldbearer',
      ownerId: 'player',
      slotIndex: 0,
      attack: 0,
      health: 5,
      maxHealth: 5,
      keywords: ['WALL'],
    });
    const vigFlank = makeCreature({
      instanceId: 'p_vig0',
      cardId: 'sunblade_knight',
      ownerId: 'player',
      slotIndex: 6,
      attack: 3,
      health: 3,
      keywords: ['FIRST_STRIKE', 'VIGILANCE'],
    });
    const vigMid = makeCreature({
      instanceId: 'p_vig2',
      cardId: 'sunblade_knight',
      ownerId: 'player',
      slotIndex: 2,
      attack: 3,
      health: 3,
      keywords: ['FIRST_STRIKE', 'VIGILANCE'],
    });
    const enemyAtt = makeCreature({
      instanceId: 'ai_att',
      ownerId: 'ai',
      slotIndex: 0,
      attack: 3,
      health: 3,
    });

    const state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: { ...base.players.player, board: makeBoard([wall, vigFlank, vigMid]) },
        ai: { ...base.players.ai, board: makeBoard([enemyAtt]) },
      },
    };

    const wallAtk = canAttackCreature(state, 'player', 'p_wall');
    expect(wallAtk.valid).toBe(false);
    expect(wallAtk.reason).toContain('Wall');
    expect(canBlockAttacker(wall, enemyAtt, state)).toBe(true);

    expect(getEffectiveCreatureStats(state, vigFlank).keywords).toContain('VIGILANCE');
    expect(getEffectiveCreatureStats(state, vigMid).keywords).not.toContain('VIGILANCE');
  });

  it('caps HEALING / HEAL_HERO / HEAL_TARGET at maxHP while INCREASE_MAX_HP raises maxHp + hp', () => {
    let state = createPlayingState('white_deck', 'black_deck');
    const woundedAlly = makeCreature({
      instanceId: 'p_wounded',
      ownerId: 'player',
      slotIndex: 2,
      attack: 2,
      health: 2,
      maxHealth: 4,
    });
    state = {
      ...state,
      players: {
        ...state.players,
        player: {
          ...state.players.player,
          hero: { ...state.players.player.hero, hp: STARTING_HERO_HP - 1, maxHp: STARTING_HERO_HP },
          manaPool: poolOf({ WHITE: 10 }),
          maxManaPool: poolOf({ WHITE: 10 }),
          board: makeBoard([woundedAlly]),
          hand: [
            { instanceId: 'h_chor', cardId: 'dawn_chorister' }, // HEAL_HERO(2) -> 39->40 (capped at 40!)
            { instanceId: 'h_cleric', cardId: 'radiant_cleric' }, // HEAL_TARGET(3) on 2/4 woundedAlly -> 4/4 (capped at 4!)
            { instanceId: 'h_vital', cardId: 'blessing_of_vitality' }, // INCREASE_MAX_HP(6) + HEAL_HERO(4) -> 46/46!
          ],
        },
      },
    };

    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'h_chor',
      slotIndex: 0,
    }).state;
    expect(state.players.player.hero).toMatchObject({ hp: 40, maxHp: 40 });

    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'h_cleric',
      slotIndex: 1,
      target: { kind: 'MINION', instanceId: 'p_wounded' },
    }).state;
    expect(state.players.player.board[2]).toMatchObject({ health: 4, maxHealth: 4 });

    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'h_vital',
    }).state;
    expect(state.players.player.hero).toMatchObject({ hp: 46, maxHp: 46 });
  });

  it('fires FINAL_TRIGGER on death (including cascade deaths)', () => {
    let state = createPlayingState('black_deck', 'red_deck');
    const martyr = makeCreature({
      instanceId: 'p_martyr',
      cardId: 'abyssal_martyr', // FINAL_TRIGGER: AOE_ENEMY_MINIONS(1)
      ownerId: 'player',
      slotIndex: 0,
      attack: 2,
      health: 1,
      maxHealth: 1,
      keywords: ['FINAL_TRIGGER'],
    });
    const enemyMartyr = makeCreature({
      instanceId: 'ai_1hp',
      cardId: 'abyssal_martyr',
      ownerId: 'ai',
      slotIndex: 0,
      attack: 2,
      health: 1,
      maxHealth: 1,
      keywords: ['FINAL_TRIGGER'],
    });

    state = {
      ...state,
      players: {
        ...state.players,
        player: {
          ...state.players.player,
          manaPool: poolOf({ RED: 2 }),
          board: makeBoard([martyr]),
        },
        ai: {
          ...state.players.ai,
          manaPool: poolOf({ RED: 2 }),
          hand: [{ instanceId: 'ai_bolt', cardId: 'lightning_bolt' }],
          board: makeBoard([enemyMartyr]),
        },
      },
    };

    state = dispatchAction(state, { type: 'END_TURN', playerId: 'player' }).state;
    state = dispatchAction(state, { type: 'PICK_TURN_MANA', playerId: 'ai', color: 'RED' }).state;
    const res = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'ai',
      instanceId: 'ai_bolt',
      target: { kind: 'MINION', instanceId: 'p_martyr' },
    });

    // p_martyr dies -> FINAL_TRIGGER_FIRED kills ai_1hp -> ai_1hp FINAL_TRIGGER_FIRED also fires!
    expect(getBoardMinions(res.state.players.player)).toHaveLength(0);
    expect(getBoardMinions(res.state.players.ai)).toHaveLength(0);
    const ftEvents = res.events.filter((e) => e.type === 'FINAL_TRIGGER_FIRED');
    expect(ftEvents).toHaveLength(2);
  });

  it('resolves Blue WET + FREEZE end-of-owner-turn damage & thaw, SWAP_ATK_HP, and capped MANA_CONVERSION', () => {
    let state = createPlayingState('blue_deck', 'green_deck');
    const frozenWet = makeCreature({
      instanceId: 'ai_wet_frozen',
      ownerId: 'ai',
      slotIndex: 0,
      attack: 2,
      health: 7,
      maxHealth: 7,
      statuses: { ...createEmptyStatuses(), wet: 2, freeze: 1 },
    });
    const shifter = makeCreature({
      instanceId: 'p_shifter',
      cardId: 'aqua_shifter', // ability: SWAP_ATK_HP (cost 1 BLUE)
      ownerId: 'player',
      slotIndex: 0,
      attack: 2,
      health: 5,
      maxHealth: 5,
    });

    state = {
      ...state,
      players: {
        ...state.players,
        player: {
          ...state.players.player,
          manaPool: poolOf({ BLUE: 6 }),
          maxManaPool: poolOf({ BLUE: 6 }), // 6 BLUE max; arcane_mana_blast sacrifices max 4!
          board: makeBoard([shifter]),
          hand: [{ instanceId: 'c_blast', cardId: 'arcane_mana_blast' }], // maxSacrifice: 4, damagePerMana: 2 -> 8 dmg
        },
        ai: {
          ...state.players.ai,
          board: makeBoard([frozenWet]),
        },
      },
    };

    // 1. SWAP_ATK_HP on p_shifter (2/5 -> 5/2)
    state = dispatchAction(state, {
      type: 'ACTIVATE_ABILITY',
      playerId: 'player',
      sourceKind: 'MINION',
      instanceId: 'p_shifter',
      abilityId: 'aqua_swap',
      target: { kind: 'MINION', instanceId: 'p_shifter' },
    }).state;
    expect(state.players.player.board[0]).toMatchObject({ attack: 5, health: 2, maxHealth: 2 });

    // 2. MANA_CONVERSION: costs 4 BLUE to cast, leaving 6 max BLUE -> sacrifices capped 4 BLUE -> deals 4*2 = 8 dmg to AI hero!
    const aiHpBefore = state.players.ai.hero.hp;
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'c_blast',
      target: { kind: 'HERO', playerId: 'ai' },
    }).state;
    expect(state.players.player.maxManaPool.BLUE).toBe(2); // 6 - 4 = 2!
    expect(state.players.ai.hero.hp).toBe(aiHpBefore - 8);

    state = dispatchAction(state, { type: 'END_TURN', playerId: 'player' }).state;
    expect(state.players.ai.board[0]!.statuses.freeze).toBe(1);
    expect(state.players.ai.board[0]!.health).toBe(7);
    state = dispatchAction(state, { type: 'PICK_TURN_MANA', playerId: 'ai', color: 'BLACK' }).state;
    state = dispatchAction(state, { type: 'END_TURN', playerId: 'ai' }).state;
    const thawed = state.players.ai.board[0]!;
    expect(thawed.health).toBe(3);
    expect(thawed.statuses.freeze).toBe(0);
    expect(thawed.statuses.wet).toBe(0);
  });

  it('resolves Black PAY_HP + lowHpBonus, Hard Removal rarity/cost limits, and getTargetRejectionReason', () => {
    let state = createPlayingState('black_deck', 'gray_deck');
    const berserker = makeCreature({
      instanceId: 'p_berserk',
      cardId: 'blood_pact_berserker', // lowHpBonus threshold 15: +2 ATK, FIRST_STRIKE
      ownerId: 'player',
      slotIndex: 0,
      attack: 4,
      health: 4,
      maxHealth: 4,
    });
    const epicEnemy = makeCreature({
      instanceId: 'ai_epic',
      cardId: 'ironclad_templar', // cost 5, EPIC
      ownerId: 'ai',
      slotIndex: 0,
      attack: 4,
      health: 6,
      maxHealth: 6,
    });
    const legendEnemy = makeCreature({
      instanceId: 'ai_legend',
      cardId: 'timeless_dragon', // cost 7, LEGENDARY
      ownerId: 'ai',
      slotIndex: 1,
      attack: 6,
      health: 7,
      maxHealth: 7,
    });
    const cheapEnemy = makeCreature({
      instanceId: 'ai_common',
      cardId: 'iron_golem', // cost 2, COMMON
      ownerId: 'ai',
      slotIndex: 2,
      attack: 2,
      health: 3,
      maxHealth: 3,
    });

    state = {
      ...state,
      players: {
        ...state.players,
        player: {
          ...state.players.player,
          hero: { ...state.players.player.hero, hp: 17, maxHp: 30 },
          manaPool: poolOf({ BLACK: 10 }),
          maxManaPool: poolOf({ BLACK: 10 }),
          board: makeBoard([berserker]),
          hand: [
            { instanceId: 'h_berserk', cardId: 'blood_pact_berserker' }, // ETB PAY_HP 3 -> 17 -> 14 (<= 15!)
            { instanceId: 'h_murder', cardId: 'murder_blade' }, // maxRarity RARE, maxCost 4
            { instanceId: 'h_verdict', cardId: 'abyssal_verdict' }, // maxRarity EPIC, maxCost 8
          ],
        },
        ai: {
          ...state.players.ai,
          board: makeBoard([epicEnemy, legendEnemy, cheapEnemy]),
        },
      },
    };

    // Before PAY_HP (hp=17 > 15): no lowHpBonus
    expect(getEffectiveCreatureStats(state, berserker)).toMatchObject({ attack: 4 });
    expect(getEffectiveCreatureStats(state, berserker).keywords).not.toContain('FIRST_STRIKE');

    // Play Blood Pact Berserker -> PAY_HP 3 (17 -> 14 <= 15) -> activates lowHpBonus (+2 ATK + FIRST_STRIKE)!
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'h_berserk',
      slotIndex: 1,
    }).state;
    expect(state.players.player.hero.hp).toBe(14);
    expect(getEffectiveCreatureStats(state, state.players.player.board[0]!)).toMatchObject({
      attack: 6,
    });
    expect(getEffectiveCreatureStats(state, state.players.player.board[0]!).keywords).toContain(
      'FIRST_STRIKE',
    );

    // Hard Removal checks & getTargetRejectionReason
    const murderDef = getCardDef('murder_blade'); // ANY_MINION, maxRarity RARE, maxCost 4
    const verdictDef = getCardDef('abyssal_verdict'); // ENEMY_MINION, maxRarity EPIC, maxCost 8
    const malakorDef = getCardDef('dreadlord_malakor'); // ENEMY_MINION, maxRarity EPIC, maxCost 6

    expect(
      getTargetRejectionReason(state, 'player', murderDef, { kind: 'HERO', playerId: 'ai' }),
    ).toContain('สิ่งมีชีวิต');
    expect(
      getTargetRejectionReason(state, 'player', malakorDef, { kind: 'MINION', instanceId: 'p_berserk' }),
    ).toContain('ศัตรู');
    expect(
      getTargetRejectionReason(state, 'player', murderDef, { kind: 'MINION', instanceId: 'ai_epic' }),
    ).toContain('EPIC');
    expect(
      getTargetRejectionReason(state, 'player', murderDef, { kind: 'MINION', instanceId: 'ai_common' }),
    ).toBeNull();

    expect(
      getTargetRejectionReason(state, 'player', verdictDef, { kind: 'MINION', instanceId: 'ai_legend' }),
    ).toContain('LEGENDARY');
    expect(
      getTargetRejectionReason(state, 'player', verdictDef, { kind: 'MINION', instanceId: 'ai_epic' }),
    ).toBeNull();

    // Casting murder_blade on ai_epic throws; casting abyssal_verdict on ai_epic succeeds!
    expect(() =>
      dispatchAction(state, {
        type: 'PLAY_CARD',
        playerId: 'player',
        instanceId: 'h_murder',
        target: { kind: 'MINION', instanceId: 'ai_epic' },
      }),
    ).toThrow(/EPIC/);

    expect(canPlayCard(state, 'player', 'h_verdict').valid).toBe(true);
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'h_verdict',
      target: { kind: 'MINION', instanceId: 'ai_epic' },
    }).state;
    expect(getBoardMinions(state.players.ai).some((m) => m.instanceId === 'ai_epic')).toBe(false);
  });
});
