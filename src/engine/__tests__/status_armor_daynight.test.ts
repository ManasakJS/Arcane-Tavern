import { describe, expect, it } from 'vitest';
import {
  applyDamageWithArmorAndLaceration,
  applyHealingWithLaceration,
  canAttackCreature,
  canBlockAttacker,
  canPlayCard,
  createEmptyManaPool,
  createEmptyStatuses,
  createMatch,
  DAY_NIGHT_CYCLE_TURNS,
  DAY_NIGHT_SHIFT_COOLDOWN_ROUNDS,
  dispatchAction,
  getBoardMinions,
  getEffectiveCreatureStats,
  getCardDef,
  placeMinionInSlot,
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

describe('v3 Status Effects (Poison 3-turn / Bleeding->Laceration / Armor / Combat Wear floor>=1 / 10-turn Day-Night)', () => {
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

    const r2 = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'b2',
      target: { kind: 'MINION', instanceId: 'ai_arm' },
    });
    expect(r2.state.players.ai.board[0]).toMatchObject({ health: 3, armor: 0 });
  });

  it('triggers Poison 3-turn countdown on creatures (piercing Armor with POISON_LETHAL at 0) and kills Hero via piercing Poison', () => {
    const base = createPlayingState();
    const poisonedMinion = makeCreature({
      instanceId: 'p_pois',
      ownerId: 'player',
      slotIndex: 0,
      health: 8,
      maxHealth: 8,
      armor: 5,
      statuses: { ...createEmptyStatuses(), poison: 3 },
    });

    let state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          hero: {
            ...base.players.player.hero,
            hp: 1,
            armor: 10,
            statuses: { ...createEmptyStatuses(), poison: 1 },
          },
          board: makeBoard([poisonedMinion]),
        },
      },
    };

    // Hero with 1 HP and 1 Poison dies at EOT piercing 10 Armor!
    const heroDeadRes = dispatchAction(state, { type: 'END_TURN', playerId: 'player' });
    expect(heroDeadRes.state.players.player.hero.hp).toBe(0);
    expect(heroDeadRes.state.players.player.hero.armor).toBe(10);
    expect(heroDeadRes.state.phase).toBe('GAME_OVER');
    expect(heroDeadRes.state.winner).toBe('AI_WIN');

    // Now test 3-turn Poison countdown on creature while Hero survives
    state = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          board: makeBoard([{ ...poisonedMinion, statuses: { ...createEmptyStatuses(), poison: 3 } }]),
        },
      },
    };

    // Turn 1 EOT: countdown 3 -> 2 (survives)
    state = dispatchAction(state, { type: 'END_TURN', playerId: 'player' }).state;
    expect(state.players.player.board[0]?.statuses.poison).toBe(2);

    // AI turn -> Player Turn 2 EOT: countdown 2 -> 1 (survives)
    state = dispatchAction(state, { type: 'PICK_TURN_MANA', playerId: 'ai', color: 'BLACK' }).state;
    state = dispatchAction(state, { type: 'END_TURN', playerId: 'ai' }).state;
    state = dispatchAction(state, { type: 'PICK_TURN_MANA', playerId: 'player', color: 'WHITE' }).state;
    state = dispatchAction(state, { type: 'END_TURN', playerId: 'player' }).state;
    expect(state.players.player.board[0]?.statuses.poison).toBe(1);

    // AI turn -> Player Turn 3 EOT: countdown 1 -> 0 -> POISON_LETHAL kills creature piercing Armor!
    state = dispatchAction(state, { type: 'PICK_TURN_MANA', playerId: 'ai', color: 'BLACK' }).state;
    state = dispatchAction(state, { type: 'END_TURN', playerId: 'ai' }).state;
    state = dispatchAction(state, { type: 'PICK_TURN_MANA', playerId: 'player', color: 'WHITE' }).state;
    const lethalRes = dispatchAction(state, { type: 'END_TURN', playerId: 'player' });

    expect(getBoardMinions(lethalRes.state.players.player)).toHaveLength(0);
    expect(lethalRes.events).toContainEqual(
      expect.objectContaining({
        type: 'POISON_LETHAL',
        instanceId: 'p_pois',
      }),
    );
  });

  it('triggers Bleeding piercing damage on attack/block and evolves 4 Bleeding -> Laceration', () => {
    const base = createPlayingState();
    const bleedAtt = makeCreature({
      instanceId: 'p_bleed_att',
      ownerId: 'player',
      slotIndex: 0,
      attack: 4,
      health: 5,
      maxHealth: 5,
      armor: 4,
      statuses: { ...createEmptyStatuses(), bleeding: 2 },
    });
    const lethalBleedBlk = makeCreature({
      instanceId: 'ai_bleed_blk',
      ownerId: 'ai',
      slotIndex: 0,
      attack: 3,
      health: 2,
      maxHealth: 2,
      statuses: { ...createEmptyStatuses(), bleeding: 2 },
    });

    let state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          manaPool: poolOf({ GREEN: 5 }),
          maxManaPool: poolOf({ GREEN: 5 }),
          board: makeBoard([bleedAtt]),
        },
        ai: { ...base.players.ai, board: makeBoard([lethalBleedBlk]) },
      },
    };

    state = dispatchAction(state, { type: 'ENTER_COMBAT', playerId: 'player' }).state;
    state = dispatchAction(state, {
      type: 'CONFIRM_ATTACKERS',
      playerId: 'player',
      attackerInstanceIds: ['p_bleed_att'],
    }).state;
    expect(state.players.player.board[0]).toMatchObject({ health: 3, armor: 4 });

    const afterBlk = dispatchAction(state, {
      type: 'CONFIRM_BLOCKERS',
      playerId: 'ai',
      assignments: { p_bleed_att: ['ai_bleed_blk'] },
    }).state;
    expect(getBoardMinions(afterBlk.players.ai)).toHaveLength(0);
    expect(afterBlk.players.player.board[0]!.health).toBe(3);
    expect(afterBlk.players.ai.hero.hp).toBe(40);

    // Bleeding >= 4 triggers immediate Laceration via thorn_lacerator or on-damage/status application
    const targetHeroState: GameState = {
      ...base,
      players: {
        ...base.players,
        ai: {
          ...base.players.ai,
          hero: {
            ...base.players.ai.hero,
            statuses: { ...createEmptyStatuses(), bleeding: 3 },
          },
        },
        player: {
          ...base.players.player,
          board: makeBoard([
            makeCreature({
              instanceId: 'p_wyvern',
              cardId: 'skywing_wyvern', // onDamageStatuses: { bleeding: 1 }
              ownerId: 'player',
              slotIndex: 0,
              attack: 2,
              health: 3,
              keywords: ['FLYING'],
            }),
          ]),
        },
      },
    };
    let sEvolve = dispatchAction(targetHeroState, { type: 'ENTER_COMBAT', playerId: 'player' }).state;
    sEvolve = dispatchAction(sEvolve, {
      type: 'CONFIRM_ATTACKERS',
      playerId: 'player',
      attackerInstanceIds: ['p_wyvern'],
    }).state;
    const evolved = dispatchAction(sEvolve, {
      type: 'CONFIRM_BLOCKERS',
      playerId: 'ai',
      assignments: {},
    });
    expect(evolved.state.players.ai.hero.statuses.bleeding).toBe(0);
    expect(evolved.state.players.ai.hero.statuses.laceration).toBe(0)
    expect(evolved.state.players.ai.hero.hp).toBe(34);
    expect(evolved.events).toContainEqual(
      expect.objectContaining({
        type: 'STATUS_EVOLVED',
        fromStatus: 'bleeding',
        toStatus: 'laceration',
        stacks: 4,
        damage: 4,
      }),
    );
  });

  it('applies Laceration damage amplification and healing reduction', () => {
    const target = {
      hp: 10,
      maxHp: 15,
      armor: 1,
      statuses: { ...createEmptyStatuses(), laceration: 2 },
    };

    const dmgRes = applyDamageWithArmorAndLaceration(target, 3);
    expect(dmgRes.lacerationBonus).toBe(2);
    expect(dmgRes.effectiveDamage).toBe(5);
    expect(dmgRes.armorAbsorbed).toBe(1);
    expect(dmgRes.hpDamage).toBe(4);
    expect(target.hp).toBe(6);

    const healRes = applyHealingWithLaceration(target, 4);
    expect(healRes.lacerationPenalty).toBe(2);
    expect(healRes.healedAmount).toBe(2);
    expect(target.hp).toBe(8);
  });

  it.each(['attacking', 'blocking'] as const)(
    'removes the Militia Recruit after lethal combat damage while %s',
    (role) => {
      const state = createPlayingState();
      const recruitOwner = role === 'attacking' ? 'player' : 'ai';
      const foeOwner = recruitOwner === 'player' ? 'ai' : 'player';
      const recruit = placeMinionInSlot(state, recruitOwner, getCardDef('glo-yel-001'), 'recruit', 0);
      const foe = placeMinionInSlot(state, foeOwner, getCardDef('iron_golem'), 'foe', 0);
      recruit.summoningSickness = false;
      foe.summoningSickness = false;
      foe.attack = recruit.health; // Exactly lethal, not overkill.
      const attacker = recruitOwner === 'player' ? recruit.instanceId : foe.instanceId;
      const blocker = recruitOwner === 'player' ? foe.instanceId : recruit.instanceId;
      const started = dispatchAction(state, { type: 'ENTER_COMBAT', playerId: 'player' }).state;
      const attacking = dispatchAction(started, {
        type: 'CONFIRM_ATTACKERS', playerId: 'player', attackerInstanceIds: [attacker],
      }).state;
      const result = dispatchAction(attacking, {
        type: 'CONFIRM_BLOCKERS', playerId: 'ai', assignments: { [attacker]: [blocker] },
      });

      const damage = result.events.findIndex(event => event.type === 'DAMAGE_DEALT' &&
        event.target.kind === 'MINION' && event.target.instanceId === recruit.instanceId && event.remainingHp === 0);
      const death = result.events.findIndex(event => event.type === 'MINION_DIED' &&
        event.instanceId === recruit.instanceId);
      expect(damage).toBeGreaterThanOrEqual(0);
      expect(death).toBeGreaterThan(damage);
      expect(result.state.players[recruitOwner].board[0]).toBeNull();
      expect(result.state.players[recruitOwner].graveyard).toContainEqual({
        cardId: 'glo-yel-001', instanceId: recruit.instanceId,
      });
      expect(result.events).not.toContainEqual(expect.objectContaining({
        type: 'COMBAT_WEAR_APPLIED', instanceId: recruit.instanceId,
      }));
    },
  );

  it('kills Militia Recruit via POISON_LETHAL on END_TURN and sends it to graveyard without clamping to 1 HP', () => {
    const state = createPlayingState();
    const recruit = placeMinionInSlot(state, 'player', getCardDef('glo-yel-001'), 'recruit_poison', 0);
    recruit.statuses = { ...createEmptyStatuses(), poison: 1 };

    const result = dispatchAction(state, { type: 'END_TURN', playerId: 'player' });

    expect(result.events).toContainEqual(
      expect.objectContaining({ type: 'POISON_LETHAL', instanceId: recruit.instanceId }),
    );
    expect(result.events).toContainEqual(
      expect.objectContaining({ type: 'MINION_DIED', instanceId: recruit.instanceId }),
    );
    expect(result.state.players.player.board[0]).toBeNull();
    expect(result.state.players.player.graveyard).toContainEqual({
      cardId: 'glo-yel-001',
      instanceId: recruit.instanceId,
    });
  });

  it('moves Militia Recruit killed by blocker finalTrigger during resolveDeaths to graveyard without COMBAT_WEAR_APPLIED', () => {
    const state = createPlayingState();
    const recruit = placeMinionInSlot(state, 'player', getCardDef('glo-yel-001'), 'recruit_dr', 0);
    const martyr = placeMinionInSlot(state, 'ai', getCardDef('abyssal_martyr'), 'martyr', 0);
    recruit.summoningSickness = false;
    martyr.summoningSickness = false;

    const started = dispatchAction(state, { type: 'ENTER_COMBAT', playerId: 'player' }).state;
    const attacking = dispatchAction(started, {
      type: 'CONFIRM_ATTACKERS',
      playerId: 'player',
      attackerInstanceIds: [recruit.instanceId],
    }).state;
    const result = dispatchAction(attacking, {
      type: 'CONFIRM_BLOCKERS',
      playerId: 'ai',
      assignments: { [recruit.instanceId]: [martyr.instanceId] },
    });

    expect(result.events).toContainEqual(
      expect.objectContaining({ type: 'FINAL_TRIGGER_FIRED', sourceInstanceId: martyr.instanceId }),
    );
    expect(result.events).toContainEqual(
      expect.objectContaining({ type: 'MINION_DIED', instanceId: recruit.instanceId }),
    );
    expect(result.events).not.toContainEqual(
      expect.objectContaining({ type: 'COMBAT_WEAR_APPLIED', instanceId: recruit.instanceId }),
    );
    expect(result.state.players.player.board[0]).toBeNull();
    expect(result.state.players.player.graveyard).toContainEqual({
      cardId: 'glo-yel-001',
      instanceId: recruit.instanceId,
    });
  });

  it('assigns at least 1 raw damage to a 1 HP blocker with Laceration on TRAMPLE and overflows the rest to hero', () => {
    const base = createPlayingState();
    const attacker = makeCreature({
      instanceId: 'p_trample',
      ownerId: 'player',
      slotIndex: 0,
      attack: 4,
      health: 4,
      maxHealth: 4,
      keywords: ['TRAMPLE'],
    });
    const state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: { ...base.players.player, board: makeBoard([attacker]) },
      },
    };
    const recruit = placeMinionInSlot(state, 'ai', getCardDef('glo-yel-001'), 'ai_recruit_lac', 0);
    recruit.health = 1;
    recruit.statuses = { ...createEmptyStatuses(), laceration: 1 };

    const started = dispatchAction(state, { type: 'ENTER_COMBAT', playerId: 'player' }).state;
    const attacking = dispatchAction(started, {
      type: 'CONFIRM_ATTACKERS',
      playerId: 'player',
      attackerInstanceIds: ['p_trample'],
    }).state;
    const result = dispatchAction(attacking, {
      type: 'CONFIRM_BLOCKERS',
      playerId: 'ai',
      assignments: { p_trample: [recruit.instanceId] },
    });

    expect(result.events).toContainEqual(
      expect.objectContaining({
        type: 'COMBAT_STRIKE',
        attackerInstanceId: 'p_trample',
        target: { kind: 'MINION', instanceId: recruit.instanceId },
        amount: 1,
      }),
    );
    expect(result.events).toContainEqual(
      expect.objectContaining({
        type: 'COMBAT_STRIKE',
        attackerInstanceId: 'p_trample',
        target: { kind: 'HERO', playerId: 'ai' },
        amount: 3,
        isTrampleOverflow: true,
      }),
    );
    expect(result.events).toContainEqual(
      expect.objectContaining({ type: 'MINION_DIED', instanceId: recruit.instanceId }),
    );
    expect(result.state.players.ai.board[0]).toBeNull();
    expect(result.state.players.ai.graveyard).toContainEqual({
      cardId: 'glo-yel-001',
      instanceId: recruit.instanceId,
    });
    expect(result.state.players.ai.hero.hp).toBe(37);
  });

  it('assigns at least 1 raw damage to a 1 HP lacerated first blocker in multi-block so both blockers die', () => {
    const base = createPlayingState();
    const attacker = makeCreature({
      instanceId: 'p_att_multi',
      ownerId: 'player',
      slotIndex: 0,
      attack: 3,
      health: 3,
      maxHealth: 3,
    });
    const blk1 = makeCreature({
      instanceId: 'ai_blk1',
      ownerId: 'ai',
      slotIndex: 0,
      attack: 1,
      health: 1,
      maxHealth: 1,
      statuses: { ...createEmptyStatuses(), laceration: 2 },
    });
    const blk2 = makeCreature({
      instanceId: 'ai_blk2',
      ownerId: 'ai',
      slotIndex: 1,
      attack: 2,
      health: 2,
      maxHealth: 2,
    });
    const state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: { ...base.players.player, board: makeBoard([attacker]) },
        ai: { ...base.players.ai, board: makeBoard([blk1, blk2]) },
      },
    };

    const started = dispatchAction(state, { type: 'ENTER_COMBAT', playerId: 'player' }).state;
    const attacking = dispatchAction(started, {
      type: 'CONFIRM_ATTACKERS',
      playerId: 'player',
      attackerInstanceIds: ['p_att_multi'],
    }).state;
    const result = dispatchAction(attacking, {
      type: 'CONFIRM_BLOCKERS',
      playerId: 'ai',
      assignments: { p_att_multi: ['ai_blk1', 'ai_blk2'] },
    });

    expect(result.events).toContainEqual(
      expect.objectContaining({
        type: 'COMBAT_STRIKE',
        attackerInstanceId: 'p_att_multi',
        target: { kind: 'MINION', instanceId: 'ai_blk1' },
        amount: 1,
      }),
    );
    expect(result.events).toContainEqual(
      expect.objectContaining({
        type: 'COMBAT_STRIKE',
        attackerInstanceId: 'p_att_multi',
        target: { kind: 'MINION', instanceId: 'ai_blk2' },
        amount: 2,
      }),
    );
    expect(result.events).toContainEqual(
      expect.objectContaining({ type: 'MINION_DIED', instanceId: 'ai_blk1' }),
    );
    expect(result.events).toContainEqual(
      expect.objectContaining({ type: 'MINION_DIED', instanceId: 'ai_blk2' }),
    );
    expect(getBoardMinions(result.state.players.ai)).toHaveLength(0);
  });

  it('applies White/Yellow Combat Wear-down on Attack and Block with strict HP floor >= 1', () => {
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

    const survivingGuard = getBoardMinions(combatRes.state.players.ai)[0];
    expect(survivingGuard.attack).toBe(2);
    expect(survivingGuard.health).toBe(1); // Floor >= 1 (never killed by combat wear!)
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

  it('cycles DAY <-> NIGHT every 10 turns applying Sleep (UNTIRING resists; Sleep cannot attack/can block) + 2-round SET_TIME_OF_DAY cooldown', () => {
    expect(DAY_NIGHT_CYCLE_TURNS).toBe(10);
    expect(DAY_NIGHT_SHIFT_COOLDOWN_ROUNDS).toBe(2);

    const base = createPlayingState();
    const dawnSquire = makeCreature({
      instanceId: 'p_dawn',
      cardId: 'dawn_squire',
      ownerId: 'player',
      slotIndex: 0,
      attack: 1,
      health: 3,
      maxHealth: 3,
    });
    const untiringSentinel = makeCreature({
      instanceId: 'p_untiring',
      cardId: 'sunlit_sentinel',
      ownerId: 'player',
      slotIndex: 1,
      attack: 0,
      health: 5,
      maxHealth: 5,
      keywords: ['WALL', 'UNTIRING', 'HEALING'],
    });
    const spellweaver = makeCreature({
      instanceId: 'ai_moon',
      cardId: 'moonfall_spellweaver',
      ownerId: 'ai',
      slotIndex: 0,
      attack: 3,
      health: 5,
      maxHealth: 5,
      keywords: ['FLYING', 'ETB'],
    });

    let state: GameState = {
      ...base,
      timeOfDay: 'DAY',
      dayNightTurnsElapsed: 1,
      dayNightShiftCooldownRounds: 0,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          board: makeBoard([dawnSquire, untiringSentinel]),
        },
        ai: {
          ...base.players.ai,
          board: makeBoard([spellweaver]),
        },
      },
    };

    // During DAY: Dawn Squire gets +1 attack (1 -> 2), Moonfall Spellweaver gets 0 night bonus (3/5)
    expect(getEffectiveCreatureStats(state, dawnSquire).attack).toBe(2);
    expect(getEffectiveCreatureStats(state, spellweaver)).toMatchObject({ attack: 3, health: 5 });

    // Advance 9 more turn starts -> reaches 10 turns -> auto-flips DAY -> NIGHT and applies Sleep!
    let flipEvents: ReturnType<typeof dispatchAction>['events'] = [];
    for (let i = 0; i < 9; i++) {
      const actor = state.activePlayer;
      if (state.turnStep === 'MANA_PICK') {
        state = dispatchAction(state, {
          type: 'PICK_TURN_MANA',
          playerId: actor,
          color: actor === 'player' ? 'WHITE' : 'BLACK',
        }).state;
      }
      const res = dispatchAction(state, { type: 'END_TURN', playerId: actor });
      state = res.state;
      if (i === 8) {
        flipEvents = res.events;
      }
    }

    expect(state.timeOfDay).toBe('NIGHT');
    expect(state.dayNightTurnsElapsed).toBe(0);
    expect(flipEvents).toContainEqual(
      expect.objectContaining({
        type: 'TIME_OF_DAY_CHANGED',
        from: 'DAY',
        to: 'NIGHT',
        reason: 'AUTO_CYCLE',
      }),
    );

    // Sleep applied to Dawn Squire & Spellweaver, bypassed by UNTIRING Sunlit Sentinel!
    const sleepingSquire = state.players.player.board[0]!;
    const awakeSentinel = state.players.player.board[1]!;
    const sleepingWeaver = state.players.ai.board[0]!;
    expect(sleepingSquire.statuses.sleep).toBe(1);
    expect(awakeSentinel.statuses.sleep).toBe(0);
    expect(sleepingWeaver.statuses.sleep).toBe(1);

    // Sleeping creature CANNOT attack, CAN still block!
    const activeNow = state.activePlayer;
    if (state.turnStep === 'MANA_PICK') {
      state = dispatchAction(state, {
        type: 'PICK_TURN_MANA',
        playerId: activeNow,
        color: activeNow === 'player' ? 'WHITE' : 'BLACK',
      }).state;
    }
    if (activeNow === 'ai') {
      expect(canAttackCreature(state, 'ai', 'ai_moon').valid).toBe(false);
      // Sleeping squire cannot attack, while sleeping moonfall_spellweaver (FLYING) CAN still block!
      expect(canBlockAttacker(sleepingWeaver, sleepingSquire, state)).toBe(true);
      state = dispatchAction(state, { type: 'END_TURN', playerId: 'ai' }).state;
      // After AI's EOT, AI's sleep clears!
      expect(state.players.ai.board[0]!.statuses.sleep).toBe(0);
      state = dispatchAction(state, {
        type: 'PICK_TURN_MANA',
        playerId: 'player',
        color: 'WHITE',
      }).state;
    }
    expect(canAttackCreature(state, 'player', 'p_dawn').valid).toBe(false);
    // Sleeping squire CAN block a non-flying attacker (e.g. a ground creature)
    expect(
      canBlockAttacker(
        sleepingSquire,
        makeCreature({ instanceId: 'ai_ground', ownerId: 'ai', keywords: [] }),
        state,
      ),
    ).toBe(true);

    // SET_TIME_OF_DAY via celestial_sanctuary_field flips NIGHT -> DAY & sets 2-round cooldown
    state = {
      ...state,
      players: {
        ...state.players,
        player: {
          ...state.players.player,
          manaPool: poolOf({ WHITE: 5, BLACK: 5 }),
          maxManaPool: poolOf({ WHITE: 5, BLACK: 5 }),
          hand: [
            { instanceId: 'f_cit', cardId: 'celestial_sanctuary_field' },
            { instanceId: 'f_necro', cardId: 'midnight_necropolis_field' },
          ],
        },
      },
    };
    const shiftRes = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'f_cit',
    });
    expect(shiftRes.state.timeOfDay).toBe('DAY');
    expect(shiftRes.state.dayNightShiftCooldownRounds).toBe(2);
    expect(shiftRes.events).toContainEqual(
      expect.objectContaining({
        type: 'TIME_OF_DAY_CHANGED',
        from: 'NIGHT',
        to: 'DAY',
        reason: 'CARD_EFFECT',
      }),
    );

    // Cooldown prevents immediate second SET_TIME_OF_DAY card
    const blockedShift = canPlayCard(shiftRes.state, 'player', 'f_necro');
    expect(blockedShift.valid).toBe(false);
    expect(blockedShift.reason).toContain('คูลดาวน์');
  });
});
