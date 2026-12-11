import { describe, expect, it } from 'vitest';
import {
  createMatch, createEmptyManaPool, dispatchAction, getCardDef,
  placeMinionInSlot, resolveBleedingOnCombatAction, resolveDeaths,
  type GameState, type PlayerId,
} from '@/engine';

function setup() {
  const { state } = createMatch({ playerDeckId:'green_deck', aiDeckId:'black_deck', seed:42, aiDifficulty:'normal' });
  state.phase = 'PLAYING';
  state.activePlayer = 'player';
  state.turnStep = 'MAIN_1';
  state.players.player.manaPool = { ...createEmptyManaPool(), GREEN: 24 };
  state.players.player.hero.hp = 20;
  state.players.player.resources.GREEN = 0;
  return state;
}
function cast(state: GameState, cardId: string) {
  state.players.player.hand = [{instanceId:'spell', cardId}];
  return dispatchAction(state, { type:'PLAY_CARD', playerId:'player', instanceId:'spell' });
}
function put(state: GameState, side: PlayerId, slot: number, cardId = 'iron_golem') {
  const minion = placeMinionInSlot(state, side, getCardDef(cardId), `${side}-${slot}`, slot);
  minion.armor = 0;
  minion.summoningSickness = false;
  return minion;
}

describe('December green update', () => {
  it('locks King Hedgehog’s quills to one third of ATK at application', () => {
    const state = setup();
    const hedgehog = put(state,'player',3,'dec11-grn-king-hedgehog');
    hedgehog.attack = 10;
    put(state,'ai',0).health = 24;
    const {state: applied} = dispatchAction(state,{
      type:'ACTIVATE_ABILITY', playerId:'player', sourceKind:'MINION', instanceId:hedgehog.instanceId, abilityId:'quill-burst',
    });
    const enemy = applied.players.ai.board[0]!;
    expect(enemy).toMatchObject({health:24,statuses:{bleeding:2,bleedingDamage:[3,3]}});
    expect(applied.players.ai.hero.statuses.bleedingDamage).toEqual([3,3]);
    applied.players.player.board[3]!.attack = 21;
    resolveBleedingOnCombatAction(applied,enemy,[]);
    expect(enemy.health).toBe(18);
  });

  it('awards Forest Reclaim only when its bleeding kills an enemy, not when cast', () => {
    const state = setup();
    put(state, 'ai', 0).health = 4;
    put(state, 'ai', 1).health = 7;
    const { state: applied } = cast(state, 'glo-ctl-grn-15');
    const startingFertilizer = applied.players.player.resources.GREEN;
    expect(applied.players.ai.board[0]!.statuses.bleedingDamage).toEqual([2, 2]);
    resolveBleedingOnCombatAction(applied, applied.players.ai.board[0]!, []);
    resolveBleedingOnCombatAction(applied, applied.players.ai.board[1]!, []);
    expect(applied.players.ai.board.map(m => m?.health).slice(0,2)).toEqual([0, 3]);
    expect(applied.players.player.resources.GREEN).toBe(startingFertilizer + 2);
    expect(applied.players.player.hero.hp).toBe(21);
  });

  it('doubles and consumes existing bleeding on both boards; only applies new stacks to unbled creatures', () => {
    const state = setup();
    for (const side of ['player','ai'] as const) {
      put(state, side, 0).statuses.bleeding = 1;
      const bled = state.players[side].board[0]!;
      bled.health = 9;
      bled.statuses.bleedingDamage = [2];
      put(state, side, 1);
    }
    const { state: after } = cast(state, 'glo-clr-grn-03');
    for (const side of ['player','ai'] as const) {
      expect(after.players[side].board[0]!.health).toBe(5);
      expect(after.players[side].board[0]!.statuses.bleeding).toBe(0);
      expect(after.players[side].board[1]!.statuses.bleedingDamage).toEqual([1,1,1]);
    }
  });

  it('chains Nestguard death to two Twinheads and their deaths create four one-headed entries', () => {
    const state = setup();
    put(state, 'player', 0, 'dec11-grn-nestguard-hydra').health = 0;
    resolveDeaths(state, []);
    const twins = state.players.player.board.filter(m => m?.cardId === 'dec11-grn-twinhead-hydra');
    expect(twins).toHaveLength(2);
    for (const twin of twins) twin!.health = 0;
    resolveDeaths(state, []);
    expect(state.players.player.graveyard.filter(c => c.cardId === 'dec11-grn-hydra-one-head')).toHaveLength(4);
  });

  it('exiles only available non-Hydras, oldest first, and generates one grave entry per actual exile', () => {
    const state = setup();
    state.players.player.graveyard = [
      { instanceId:'old-food', cardId:'iron_golem' },
      { instanceId:'first-hydra', cardId:'dec11-grn-hydra-one-head' },
      { instanceId:'new-food', cardId:'iron_golem' },
    ];
    state.players.ai.graveyard = [{ instanceId:'enemy-food', cardId:'iron_golem' }];
    const { state: first } = cast(state, 'dec11-grn-hydra-carrion-feast');
    expect(first.players.player.graveyard.some(entry => entry.instanceId === 'old-food')).toBe(false);
    expect(first.players.player.graveyard.some(entry => entry.instanceId === 'new-food')).toBe(true);
    expect(first.players.player.graveyard.filter(entry => entry.cardId === 'dec11-grn-hydra-one-head')).toHaveLength(2);
    first.players.player.manaPool.GREEN = 24;
    const { state: second } = cast(first, 'dec11-grn-hydra-carrion-feast');
    expect(second.players.player.graveyard.some(entry => entry.instanceId === 'new-food')).toBe(false);
    expect(second.players.player.graveyard.filter(entry => entry.cardId === 'dec11-grn-hydra-one-head')).toHaveLength(3);
    expect(second.players.ai.graveyard).toEqual(state.players.ai.graveyard);
  });

  it('opens Sanctuary with four 1/1s and spends exactly four Fertilizer to trigger Ravenous ETB', () => {
    const { state } = cast(setup(), 'dec11-grn-hydra-sanctuary');
    expect(state.players.player.board.filter(m => m?.cardId === 'dec11-grn-hydra-one-head')).toHaveLength(4);
    state.players.player.resources.GREEN = 5;
    const { state: after } = dispatchAction(state, {
      type:'ACTIVATE_ABILITY', playerId:'player', sourceKind:'FIELD', abilityId:'summon-ravenous-hydra',
      instanceId: state.players.player.field!.instanceId,
    });
    expect(after.players.player.resources.GREEN).toBe(1);
    expect(after.players.player.board.some(m => m?.cardId === 'dec11-grn-ravenous-hydra')).toBe(true);
    expect(after.players.ai.hero.hp).toBe(state.players.ai.hero.hp - 3);
  });
});
