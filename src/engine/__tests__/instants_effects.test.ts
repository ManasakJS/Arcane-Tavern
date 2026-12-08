import { describe, expect, it } from 'vitest';
import {
  canPlayCard,
  createMatch,
  dispatchAction,
  MAX_HAND_SIZE,
  MAX_MANA_CAP,
  type GameState,
  type MinionInstance,
} from '@/engine';

function createPlayingState(): GameState {
  for (let seed = 1; seed < 200; seed++) {
    const created = createMatch({
      playerDeckId: 'green_deck',
      aiDeckId: 'blue_deck',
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

function makeCreature(overrides: Partial<MinionInstance> = {}): MinionInstance {
  return {
    instanceId: 'c_inst_1',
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

describe('MTG Instants, Combat Tricks Priority, Effects & 5 Color Legendaries', () => {
  it('auto-skips COMBAT_TRICKS when neither player has a playable Instant, and opens priority window when one does', () => {
    // Arrange
    const base = createPlayingState();
    const pAtt = makeCreature({ instanceId: 'p_att', ownerId: 'player', attack: 2, health: 3 });
    const aiBlk = makeCreature({ instanceId: 'ai_blk', ownerId: 'ai', attack: 2, health: 3 });

    // Case 1: No playable Instants -> skips COMBAT_TRICKS directly to MAIN_2
    let noTrickState: GameState = {
      ...base,
      players: {
        ...base.players,
        player: { ...base.players.player, mana: 0, hand: [], board: [pAtt] },
        ai: { ...base.players.ai, mana: 0, hand: [], board: [aiBlk] },
      },
    };
    noTrickState = dispatchAction(noTrickState, { type: 'ENTER_COMBAT', playerId: 'player' }).state;
    noTrickState = dispatchAction(noTrickState, {
      type: 'CONFIRM_ATTACKERS',
      playerId: 'player',
      attackerInstanceIds: ['p_att'],
    }).state;
    const afterNoTrick = dispatchAction(noTrickState, {
      type: 'CONFIRM_BLOCKERS',
      playerId: 'ai',
      assignments: { p_att: ['ai_blk'] },
    }).state;
    expect(afterNoTrick.turnStep).toBe('MAIN_2');

    // Case 2: Player holds Giant Growth (1 mana Instant) -> enters COMBAT_TRICKS with player priority,
    // while Sorceries/Creatures are NOT playable during COMBAT_TRICKS
    let trickState: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          mana: 5,
          hand: [
            { instanceId: 'gg_1', cardId: 'giant_growth' },
            { instanceId: 'fs_sorc', cardId: 'flame_sweep' },
          ],
          board: [{ ...pAtt }],
        },
        ai: { ...base.players.ai, mana: 0, hand: [], board: [{ ...aiBlk }] },
      },
    };
    trickState = dispatchAction(trickState, { type: 'ENTER_COMBAT', playerId: 'player' }).state;
    trickState = dispatchAction(trickState, {
      type: 'CONFIRM_ATTACKERS',
      playerId: 'player',
      attackerInstanceIds: ['p_att'],
    }).state;
    trickState = dispatchAction(trickState, {
      type: 'CONFIRM_BLOCKERS',
      playerId: 'ai',
      assignments: { p_att: ['ai_blk'] },
    }).state;

    expect(trickState.turnStep).toBe('COMBAT_TRICKS');
    expect(trickState.combat?.priorityPlayer).toBe('player');
    expect(canPlayCard(trickState, 'player', 'gg_1').valid).toBe(true);
    expect(canPlayCard(trickState, 'player', 'fs_sorc').valid).toBe(false);

    // Cast Giant Growth on p_att (+3/+3 -> 5/6) -> survives 2 dmg and kills 2/3 blocker!
    const afterGiantGrowth = dispatchAction(trickState, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'gg_1',
      target: { kind: 'MINION', instanceId: 'p_att' },
    }).state;

    expect(afterGiantGrowth.turnStep).toBe('MAIN_2');
    expect(afterGiantGrowth.players.ai.board).toHaveLength(0);
    expect(afterGiantGrowth.players.player.board[0]).toMatchObject({
      attack: 5,
      health: 4,
      maxHealth: 6,
    });
  });

  it('resolves lightning_bolt, murder_blade, frost_bind, valiant_stance, elven_scout, and unsummon_wave (incl. hand-full burn)', () => {
    // Arrange
    const base = createPlayingState();
    const friendly = makeCreature({ instanceId: 'f_1', ownerId: 'player', attack: 2, health: 2 });
    const enemy1 = makeCreature({ instanceId: 'e_1', ownerId: 'ai', attack: 4, health: 5 });
    const enemy2 = makeCreature({ instanceId: 'e_2', ownerId: 'ai', attack: 3, health: 4 });
    const fullAiHand = Array.from({ length: MAX_HAND_SIZE }, (_, idx) => ({
      instanceId: `ai_h_${idx}`,
      cardId: 'zephyr_hawk',
    }));

    let state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          mana: 10,
          maxMana: 8,
          board: [friendly],
          hand: [
            { instanceId: 'c_bolt', cardId: 'lightning_bolt' },
            { instanceId: 'c_frost', cardId: 'frost_bind' },
            { instanceId: 'c_valiant', cardId: 'valiant_stance' },
            { instanceId: 'c_scout', cardId: 'elven_scout' },
            { instanceId: 'c_unsummon', cardId: 'unsummon_wave' },
            { instanceId: 'c_murder', cardId: 'murder_blade' },
          ],
        },
        ai: {
          ...base.players.ai,
          hand: fullAiHand,
          board: [enemy1, enemy2],
        },
      },
    };

    // 1. Lightning Bolt (3 dmg to AI hero: 20 -> 17)
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'c_bolt',
      target: { kind: 'HERO', playerId: 'ai' },
    }).state;
    expect(state.players.ai.hero.hp).toBe(17);

    // 2. Frost Bind (tap e_1 + draw 1)
    const handBeforeFrost = state.players.player.hand.length;
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'c_frost',
      target: { kind: 'MINION', instanceId: 'e_1' },
    }).state;
    expect(state.players.ai.board.find((m) => m.instanceId === 'e_1')!.tapped).toBe(true);
    expect(state.players.player.hand).toHaveLength(handBeforeFrost); // -1 played +1 drawn

    // 3. Valiant Stance (+2/+3 + FIRST_STRIKE temp on f_1)
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'c_valiant',
      target: { kind: 'MINION', instanceId: 'f_1' },
    }).state;
    expect(state.players.player.board.find((m) => m.instanceId === 'f_1')).toMatchObject({
      attack: 4,
      health: 5,
      tempKeywords: ['FIRST_STRIKE'],
    });

    // 4. Elven Scout (cost 2, Gain Max Mana +1 & Mana +1, capped at 10)
    const manaBeforeScout = state.players.player.mana; // 10 - 1 - 2 - 2 = 5
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'c_scout',
    }).state;
    expect(state.players.player.maxMana).toBe(9);
    expect(state.players.player.mana).toBe(manaBeforeScout - 2 + 1);

    // 5. Unsummon Wave on e_1 while AI hand is 10 -> bounces & burns!
    const bounceRes = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'c_unsummon',
      target: { kind: 'MINION', instanceId: 'e_1' },
    });
    state = bounceRes.state;
    expect(state.players.ai.board.some((m) => m.instanceId === 'e_1')).toBe(false);
    expect(state.players.ai.hand).toHaveLength(MAX_HAND_SIZE);
    expect(bounceRes.events).toContainEqual(
      expect.objectContaining({ type: 'CREATURE_BOUNCED', instanceId: 'e_1', burned: true }),
    );

    // 6. Murder Blade destroys e_2 cleanly
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'c_murder',
      target: { kind: 'MINION', instanceId: 'e_2' },
    }).state;
    expect(state.players.ai.board).toHaveLength(0);
    expect(state.players.player.maxMana).toBeLessThanOrEqual(MAX_MANA_CAP);
  });

  it('resolves all 5 Color Legendaries (Aurelia, Leviathan, Malakor, Inferno Hellkite, Worldspine Behemoth)', () => {
    // Arrange
    const base = createPlayingState();
    const ally = makeCreature({ instanceId: 'ally', ownerId: 'player', attack: 2, health: 2 });
    const enemyA = makeCreature({ instanceId: 'ea', ownerId: 'ai', attack: 2, health: 2 });
    const enemyB = makeCreature({ instanceId: 'eb', ownerId: 'ai', attack: 4, health: 6, maxHealth: 6 });

    let state: GameState = {
      ...base,
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          mana: 10,
          maxMana: 8,
          board: [ally],
          hand: [{ instanceId: 'l_aurelia', cardId: 'archangel_aurelia' }],
        },
        ai: {
          ...base.players.ai,
          board: [enemyA, enemyB],
        },
      },
    };

    // 1. Archangel Aurelia (4/5 Flying/Vigilance/Lifelink, ETB: +1/+1 permanent all friendly)
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'l_aurelia',
    }).state;
    expect(state.players.player.board.find((m) => m.instanceId === 'ally')).toMatchObject({
      attack: 3,
      health: 3,
      tempAttackBonus: 0,
    });
    expect(state.players.player.board.find((m) => m.instanceId === 'l_aurelia')).toMatchObject({
      attack: 5,
      health: 6,
    });

    // 2. Leviathan Tempest (5/6 Flying, ETB: Tap all enemies + Draw 1)
    state = {
      ...state,
      players: {
        ...state.players,
        player: {
          ...state.players.player,
          mana: 10,
          hand: [{ instanceId: 'l_levi', cardId: 'leviathan_tempest' }],
        },
      },
    };
    const deckBeforeLevi = state.players.player.deck.length;
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'l_levi',
    }).state;
    expect(state.players.ai.board.every((m) => m.tapped)).toBe(true);
    expect(state.players.player.deck).toHaveLength(deckBeforeLevi - 1);

    // 3. Dreadlord Malakor (5/5 Flying/Lifelink, ETB: Destroy target enemy creature)
    state = {
      ...state,
      players: {
        ...state.players,
        player: {
          ...state.players.player,
          mana: 10,
          hand: [{ instanceId: 'l_malakor', cardId: 'dreadlord_malakor' }],
        },
      },
    };
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'l_malakor',
      target: { kind: 'MINION', instanceId: 'eb' },
    }).state;
    expect(state.players.ai.board.some((m) => m.instanceId === 'eb')).toBe(false);

    // 4. Inferno Hellkite (6/5 Flying/Haste, ETB: AoE 3 all enemies including hero)
    state = {
      ...state,
      players: {
        ...state.players,
        player: {
          ...state.players.player,
          mana: 10,
          hand: [{ instanceId: 'l_kite', cardId: 'inferno_hellkite' }],
        },
      },
    };
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'l_kite',
    }).state;
    expect(state.players.ai.board).toHaveLength(0);
    expect(state.players.ai.hero.hp).toBe(17);

    // 5. Worldspine Behemoth (7/7 Trample/Reach, ETB: +2/+2 temp all friendly + Gain Max Mana 1)
    state = {
      ...state,
      players: {
        ...state.players,
        player: {
          ...state.players.player,
          mana: 10,
          maxMana: 8,
          hand: [{ instanceId: 'l_behemoth', cardId: 'worldspine_behemoth' }],
        },
      },
    };
    state = dispatchAction(state, {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'l_behemoth',
    }).state;
    expect(state.players.player.maxMana).toBe(9);
    expect(state.players.player.board.find((m) => m.instanceId === 'l_behemoth')).toMatchObject({
      attack: 9,
      health: 9,
      tempAttackBonus: 2,
      tempHealthBonus: 2,
    });
  });
});
