import { describe, expect, it } from 'vitest';
import {
  createMatch,
  dispatchAction,
  getValidTargetsForHeroPower,
  HERO_POWER_COST,
  type GameState,
  type HeroClass,
  type MinionInstance,
} from '@/engine';

function createClassPlayingState(
  playerHeroClass: HeroClass,
  aiHeroClass: HeroClass = 'MAGE',
): GameState {
  const deckByClass: Record<HeroClass, string> = {
    MAGE: 'mage_starter',
    WARRIOR: 'warrior_starter',
    PRIEST: 'priest_starter',
  };

  for (let seed = 1; seed < 200; seed++) {
    const created = createMatch({
      playerDeckId: deckByClass[playerHeroClass],
      aiDeckId: deckByClass[aiHeroClass],
      playerHeroClass,
      aiHeroClass,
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
  throw new Error(`No player-first seed found for ${playerHeroClass}`);
}

function makeMinion(overrides: Partial<MinionInstance> = {}): MinionInstance {
  return {
    instanceId: 'm_cls_1',
    cardId: 'shield_bearer',
    ownerId: 'player',
    attack: 2,
    health: 4,
    maxHealth: 4,
    baseAttack: 2,
    baseHealth: 4,
    keywords: [],
    canAttack: true,
    summoningSickness: false,
    attacksThisTurn: 0,
    ...overrides,
  };
}

describe('Hero Classes, Hero Powers, Armor & Class Legendaries', () => {
  it('Mage Hero Power deals 1 damage to enemy hero, enemy minion, or friendly minion and requires a valid target', () => {
    // Arrange
    const base = createClassPlayingState('MAGE', 'WARRIOR');
    const friendlyMinion = makeMinion({ instanceId: 'f_m1', ownerId: 'player', health: 3 });
    const enemyMinion = makeMinion({ instanceId: 'e_m1', ownerId: 'ai', health: 1 });
    const state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          mana: 4,
          maxMana: 4,
          board: [friendlyMinion],
        },
        ai: {
          ...base.players.ai,
          board: [enemyMinion],
        },
      },
    };

    // Assert missing target throws
    expect(() =>
      dispatchAction(state, { type: 'USE_HERO_POWER', playerId: 'player' }),
    ).toThrow(/target/i);

    // Act 1: Ping enemy 1-HP minion
    const pingEnemy = dispatchAction(state, {
      type: 'USE_HERO_POWER',
      playerId: 'player',
      target: { kind: 'MINION', instanceId: 'e_m1' },
    });
    expect(pingEnemy.state.players.ai.board).toHaveLength(0);
    expect(pingEnemy.state.players.player.mana).toBe(4 - HERO_POWER_COST);
    expect(pingEnemy.events).toContainEqual(
      expect.objectContaining({
        type: 'HERO_POWER_USED',
        heroClass: 'MAGE',
        target: { kind: 'MINION', instanceId: 'e_m1' },
      }),
    );

    // Act 2: Ping friendly minion
    const pingFriendly = dispatchAction(state, {
      type: 'USE_HERO_POWER',
      playerId: 'player',
      target: { kind: 'MINION', instanceId: 'f_m1' },
    });
    expect(pingFriendly.state.players.player.board[0].health).toBe(2);

    // Act 3: Ping enemy hero
    const pingHero = dispatchAction(state, {
      type: 'USE_HERO_POWER',
      playerId: 'player',
      target: { kind: 'HERO', playerId: 'ai' },
    });
    expect(pingHero.state.players.ai.hero.hp).toBe(29);
  });

  it('Warrior Hero Power grants +2 Armor targetlessly and stacks across turns', () => {
    // Arrange
    const base = createClassPlayingState('WARRIOR', 'MAGE');
    let state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: { ...base.players.player, mana: 2, maxMana: 2 },
      },
    };

    // Assert getValidTargetsForHeroPower returns [] because targetRequirement is NONE
    expect(getValidTargetsForHeroPower(state, 'player')).toEqual([]);

    // Act 1: Turn 1 Armor Up
    const turn1Res = dispatchAction(state, {
      type: 'USE_HERO_POWER',
      playerId: 'player',
    });
    expect(turn1Res.state.players.player.hero.armor).toBe(2);
    expect(turn1Res.state.players.player.mana).toBe(0);
    expect(turn1Res.events).toContainEqual(
      expect.objectContaining({ type: 'HERO_POWER_USED', heroClass: 'WARRIOR', target: undefined }),
    );
    expect(turn1Res.events).toContainEqual(
      expect.objectContaining({ type: 'ARMOR_GAINED', playerId: 'player', amount: 2, newArmor: 2 }),
    );

    // Act 2: Pass AI turn -> Turn 2 Armor Up stacks to 4
    state = dispatchAction(turn1Res.state, { type: 'END_TURN', playerId: 'player' }).state;
    state = dispatchAction(state, { type: 'END_TURN', playerId: 'ai' }).state;
    const turn2Res = dispatchAction(state, {
      type: 'USE_HERO_POWER',
      playerId: 'player',
    });
    expect(turn2Res.state.players.player.hero.armor).toBe(4);
  });

  it('Priest Hero Power heals 2 HP on damaged hero or minion capped at maxHp / maxHealth', () => {
    // Arrange
    const base = createClassPlayingState('PRIEST', 'MAGE');
    const damagedMinion = makeMinion({
      instanceId: 'p_dmg',
      ownerId: 'player',
      health: 3,
      maxHealth: 4,
    });
    const state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          mana: 4,
          maxMana: 4,
          hero: { ...base.players.player.hero, hp: 29, maxHp: 30 },
          board: [damagedMinion],
        },
      },
    };

    // Assert missing target throws
    expect(() =>
      dispatchAction(state, { type: 'USE_HERO_POWER', playerId: 'player' }),
    ).toThrow(/target/i);

    // Act 1: Heal damaged minion (3/4 -> capped at 4/4, +1 healed)
    const healMinion = dispatchAction(state, {
      type: 'USE_HERO_POWER',
      playerId: 'player',
      target: { kind: 'MINION', instanceId: 'p_dmg' },
    });
    expect(healMinion.state.players.player.board[0].health).toBe(4);
    expect(healMinion.events).toContainEqual(
      expect.objectContaining({
        type: 'HEALING_DONE',
        target: { kind: 'MINION', instanceId: 'p_dmg' },
        amount: 1,
        newHp: 4,
      }),
    );

    // Act 2: Heal damaged hero (29/30 -> capped at 30/30, +1 healed)
    const healHero = dispatchAction(state, {
      type: 'USE_HERO_POWER',
      playerId: 'player',
      target: { kind: 'HERO', playerId: 'player' },
    });
    expect(healHero.state.players.player.hero.hp).toBe(30);
    expect(healHero.events).toContainEqual(
      expect.objectContaining({
        type: 'HEALING_DONE',
        target: { kind: 'HERO', playerId: 'player' },
        amount: 1,
        newHp: 30,
      }),
    );
  });

  it('absorbs hero combat/spell damage and fatigue damage with Armor before HP', () => {
    // Arrange
    const base = createClassPlayingState('WARRIOR', 'MAGE');

    // 1. Full absorption (armor: 5, dmg: 3 -> armor: 2, hp: 30)
    const fullAbsorbState: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          mana: 10,
          hand: [{ instanceId: 'sp_1', cardId: 'frost_bolt' }],
        },
        ai: {
          ...base.players.ai,
          hero: { ...base.players.ai.hero, hp: 30, armor: 5 },
        },
      },
    };
    const res1 = dispatchAction(fullAbsorbState, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'sp_1',
      target: { kind: 'HERO', playerId: 'ai' },
    });
    expect(res1.state.players.ai.hero.armor).toBe(2);
    expect(res1.state.players.ai.hero.hp).toBe(30);
    expect(res1.events).toContainEqual(
      expect.objectContaining({
        type: 'DAMAGE_DEALT',
        amount: 3,
        armorAbsorbed: 3,
        remainingArmor: 2,
        remainingHp: 30,
      }),
    );

    // 2. Exact depletion (armor: 3, dmg: 3 -> armor: 0, hp: 30)
    const exactState: GameState = {
      ...fullAbsorbState,
      players: {
        ...fullAbsorbState.players,
        ai: {
          ...fullAbsorbState.players.ai,
          hero: { ...fullAbsorbState.players.ai.hero, hp: 30, armor: 3 },
        },
      },
    };
    const res2 = dispatchAction(exactState, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'sp_1',
      target: { kind: 'HERO', playerId: 'ai' },
    });
    expect(res2.state.players.ai.hero.armor).toBe(0);
    expect(res2.state.players.ai.hero.hp).toBe(30);

    // 3. Overflow damage (armor: 2, dmg: 5 -> armor: 0, hp: 27)
    const overflowState: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          mana: 10,
          hand: [{ instanceId: 'fb_1', cardId: 'fireball' }],
        },
        ai: {
          ...base.players.ai,
          hero: { ...base.players.ai.hero, hp: 30, armor: 2 },
        },
      },
    };
    const res3 = dispatchAction(overflowState, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'fb_1',
      target: { kind: 'HERO', playerId: 'ai' },
    });
    expect(res3.state.players.ai.hero.armor).toBe(0);
    expect(res3.state.players.ai.hero.hp).toBe(27);
    expect(res3.events).toContainEqual(
      expect.objectContaining({
        type: 'DAMAGE_DEALT',
        amount: 5,
        armorAbsorbed: 2,
        remainingArmor: 0,
        remainingHp: 27,
      }),
    );

    // 4. Fatigue hits Armor before HP
    const fatigueState: GameState = {
      ...base,
      activePlayer: 'ai',
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          deck: [],
          hand: [],
          fatigueCounter: 1,
          hero: { ...base.players.player.hero, hp: 30, armor: 1 },
        },
      },
    };
    // Fatigue #2 deals 2 damage: 1 absorbed by armor, 1 hits HP -> armor 0, hp 29
    const fatRes = dispatchAction(fatigueState, { type: 'END_TURN', playerId: 'ai' });
    expect(fatRes.state.players.player.hero.armor).toBe(0);
    expect(fatRes.state.players.player.hero.hp).toBe(29);
    expect(fatRes.events).toContainEqual(
      expect.objectContaining({
        type: 'FATIGUE_DAMAGE',
        amount: 2,
        armorAbsorbed: 1,
        remainingArmor: 0,
        remainingHp: 29,
      }),
    );
  });

  it('resolves all 3 Class Legendaries and 6 new Class signature cards accurately', () => {
    // Arrange
    const base = createClassPlayingState('MAGE', 'WARRIOR');
    const ally = makeMinion({ instanceId: 'ally_1', ownerId: 'player', attack: 2, health: 2, maxHealth: 4 });
    const enemy1 = makeMinion({ instanceId: 'en_1', ownerId: 'ai', attack: 2, health: 3, maxHealth: 3 });
    const enemy2 = makeMinion({ instanceId: 'en_2', ownerId: 'ai', attack: 4, health: 5, maxHealth: 5 });

    // 1. Mage: pyro_apprentice (2 Mana 2/3, 1 dmg ANY) + archmage_solaris (7 Mana 6/6, AoE 4 all enemies + Draw 1)
    let mageState: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          mana: 10,
          maxMana: 10,
          hand: [
            { instanceId: 'c_pyro', cardId: 'pyro_apprentice' },
            { instanceId: 'c_solaris', cardId: 'archmage_solaris' },
          ],
        },
        ai: {
          ...base.players.ai,
          board: [enemy1, enemy2],
        },
      },
    };
    const startDeck = mageState.players.player.deck.length;

    mageState = dispatchAction(mageState, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'c_pyro',
      target: { kind: 'MINION', instanceId: 'en_2' },
    }).state;
    expect(mageState.players.ai.board.find((m) => m.instanceId === 'en_2')!.health).toBe(4);

    mageState = dispatchAction(mageState, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'c_solaris',
    }).state;
    expect(mageState.players.ai.board).toHaveLength(0);
    expect(mageState.players.ai.hero.hp).toBe(26);
    expect(mageState.players.player.deck).toHaveLength(startDeck - 1);
    expect(mageState.players.player.hand).toHaveLength(1);

    // 2. Warrior: warlord_strike (3 dmg enemy minion + 2 Armor), iron_bulwark (5 Armor + Draw 1),
    // shield_maiden (3/4 Taunt + 3 Armor), iron_colossus (6/7 Taunt + 6 Armor + +2/+2 all friendly)
    let warriorState: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          mana: 10,
          maxMana: 10,
          board: [{ ...ally }],
          hand: [
            { instanceId: 'c_ws', cardId: 'warlord_strike' },
            { instanceId: 'c_ib', cardId: 'iron_bulwark' },
            { instanceId: 'c_sm', cardId: 'shield_maiden' },
          ],
        },
        ai: {
          ...base.players.ai,
          board: [{ ...enemy1 }],
        },
      },
    };
    const wDeck = warriorState.players.player.deck.length;

    warriorState = dispatchAction(warriorState, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'c_ws',
      target: { kind: 'MINION', instanceId: 'en_1' },
    }).state;
    expect(warriorState.players.ai.board).toHaveLength(0);
    expect(warriorState.players.player.hero.armor).toBe(2);

    warriorState = dispatchAction(warriorState, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'c_ib',
    }).state;
    expect(warriorState.players.player.hero.armor).toBe(7);
    expect(warriorState.players.player.deck).toHaveLength(wDeck - 1);

    warriorState = dispatchAction(warriorState, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'c_sm',
    }).state;
    expect(warriorState.players.player.hero.armor).toBe(10);

    warriorState = {
      ...warriorState,
      players: {
        ...warriorState.players,
        player: {
          ...warriorState.players.player,
          mana: 10,
          hand: [{ instanceId: 'c_ic', cardId: 'iron_colossus' }],
        },
      },
    };
    warriorState = dispatchAction(warriorState, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'c_ic',
    }).state;
    expect(warriorState.players.player.hero.armor).toBe(16);
    expect(warriorState.players.player.board.find((m) => m.instanceId === 'ally_1')).toMatchObject({
      attack: 4,
      health: 4,
    });
    expect(warriorState.players.player.board.find((m) => m.instanceId === 'c_sm')).toMatchObject({
      attack: 5,
      health: 6,
    });
    expect(warriorState.players.player.board.find((m) => m.instanceId === 'c_ic')).toMatchObject({
      attack: 8,
      health: 9,
      keywords: ['TAUNT', 'BATTLECRY'],
    });

    // 3. Priest: radiant_cleric (2/3 Heal 2 ANY), divine_blessing (+2/+3 friendly), seraphina_dawn (5/7 Taunt, Heal 6 + AoE 3 enemy minions)
    let priestState: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          mana: 10,
          maxMana: 10,
          hero: { ...base.players.player.hero, hp: 20, maxHp: 30 },
          board: [{ ...ally }], // 2/2 out of 4 maxHealth
          hand: [
            { instanceId: 'c_rc', cardId: 'radiant_cleric' },
            { instanceId: 'c_db', cardId: 'divine_blessing' },
          ],
        },
        ai: {
          ...base.players.ai,
          board: [{ ...enemy1 }, { ...enemy2 }], // 3 HP and 5 HP
        },
      },
    };

    priestState = dispatchAction(priestState, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'c_rc',
      target: { kind: 'MINION', instanceId: 'ally_1' },
    }).state;
    expect(priestState.players.player.board.find((m) => m.instanceId === 'ally_1')!.health).toBe(4);

    priestState = dispatchAction(priestState, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'c_db',
      target: { kind: 'MINION', instanceId: 'ally_1' },
    }).state;
    expect(priestState.players.player.board.find((m) => m.instanceId === 'ally_1')).toMatchObject({
      attack: 4,
      health: 7,
      maxHealth: 7,
    });

    priestState = {
      ...priestState,
      players: {
        ...priestState.players,
        player: {
          ...priestState.players.player,
          mana: 10,
          hand: [{ instanceId: 'c_sd', cardId: 'seraphina_dawn' }],
        },
      },
    };
    priestState = dispatchAction(priestState, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'c_sd',
    }).state;
    expect(priestState.players.player.hero.hp).toBe(26);
    expect(priestState.players.ai.board).toHaveLength(1);
    expect(priestState.players.ai.board[0].health).toBe(2);
    expect(priestState.players.ai.hero.hp).toBe(30);
  });
});
