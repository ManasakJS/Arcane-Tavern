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

  it('Carrion Feast exiles only chosen allied Hydras and hits all opposing creatures once for X', () => {
    const state = setup();
    state.players.player.graveyard = [
      {instanceId:'stay',cardId:'glo-grn-014'},
      {instanceId:'a',cardId:'dec11-grn-hydra-one-head'},
      {instanceId:'nonhydra',cardId:'iron_golem'},
      {instanceId:'b',cardId:'dec13-green-012'},
    ];
    state.players.ai.graveyard=[{instanceId:'enemy-hydra',cardId:'glo-grn-014'}];
    const enemy1=put(state,'ai',0), enemy2=put(state,'ai',1), ally=put(state,'player',0);
    const {state:pending,events:preEvents} = cast(state, 'dec11-grn-hydra-carrion-feast');
    expect(pending.pendingBoardKeepChoice).toMatchObject({outcome:'HYDRA_GRAVE',limit:3});
    expect(preEvents.some(e=>e.type==='SPELL_CAST')).toBe(false);
    const choose=(instanceIds:string[])=>dispatchAction(pending,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds});
    for(const bad of [['spell'],['a','a'],['enemy-hydra'],['nonhydra']]) expect(()=>choose(bad)).toThrow();
    const {state:result,events}=choose(['a','b']);
    expect(result.players.player.graveyard.map(c=>c.instanceId)).toEqual(['stay','nonhydra','spell']);
    expect(result.players.ai.graveyard).toEqual(state.players.ai.graveyard);
    expect(result.players.player.board[0]!.health).toBe(ally.health);
    expect(result.players.ai.board[0]!.health).toBe(enemy1.health-2);
    expect(result.players.ai.board[1]!.health).toBe(enemy2.health-2);
    expect(result.players.ai.hero.hp).toBe(state.players.ai.hero.hp);
    expect(events.filter(e=>e.type==='DAMAGE_DEALT')).toEqual([
      expect.objectContaining({target:{kind:'MINION',instanceId:enemy1.instanceId},amount:2}),
      expect.objectContaining({target:{kind:'MINION',instanceId:enemy2.instanceId},amount:2}),
    ]);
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
