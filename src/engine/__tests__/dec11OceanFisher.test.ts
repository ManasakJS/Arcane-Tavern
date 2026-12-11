import { describe, expect, it } from 'vitest';
import { canActivateAbility, createMatch, dispatchAction, getCardDef } from '..';
import { placeMinionInSlot, resolveDeaths } from '../effects';
import { nextInt } from '../rng';

const field='dec11-blue-025', fisher='dec11-blue-048', crab='dec11-blue-002';
function setup() {
  const state = createMatch({playerDeckId:'blue_deck',aiDeckId:'red_deck',aiDifficulty:'normal',seed:29}).state;
  state.phase='PLAYING'; state.turnStep='MAIN_1'; state.activePlayer='player';
  state.players.player.hand=[{cardId:field,instanceId:'field'}];
  state.players.player.manaPool.BLUE=6;
  state.players.player.maxManaPool.BLUE=6;
  return state;
}

describe('Arcane Archipelago', () => {
  it('costs five blue mana and increases the cap by one without granting current mana', () => {
    const s=setup();
    expect(getCardDef(field)).toMatchObject({rarity:'EPIC',type:'FIELD',cost:5,fieldBiome:'OCEAN'});
    const {state}=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'field'});
    expect(state.players.player.field).toMatchObject({cardId:field,biome:'OCEAN',tapped:false});
    expect(state.players.player.manaPool.BLUE).toBe(1);
    expect(state.players.player.maxManaPool.BLUE).toBe(7);
  });

  it('uses exactly three Water Drops and taps to apply Wet 3 to one enemy creature', () => {
    const {state}=dispatchAction(setup(),{type:'PLAY_CARD',playerId:'player',instanceId:'field'});
    placeMinionInSlot(state,'ai',getCardDef(crab),'enemy',1);
    placeMinionInSlot(state,'ai',getCardDef(crab),'other',2);
    placeMinionInSlot(state,'player',getCardDef(crab),'ally',1);
    const act={type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'FIELD',instanceId:'field',abilityId:field+'-tap'} as const;
    state.players.player.resources.BLUE=2;
    expect(canActivateAbility(state,'player','FIELD','field',act.abilityId).valid).toBe(false);
    state.players.player.resources.BLUE=5;
    expect(()=>dispatchAction(state,{...act,target:{kind:'MINION',instanceId:'ally'}})).toThrow();
    const applied=dispatchAction(state,{...act,target:{kind:'MINION',instanceId:'enemy'}}).state;
    expect(applied.players.player.resources.BLUE).toBe(2);
    expect(applied.players.player.manaPool.BLUE).toBe(1);
    expect(applied.players.player.field?.tapped).toBe(true);
    expect(applied.players.ai.board[1]?.statuses.wet).toBe(3);
    expect(applied.players.ai.board[2]?.statuses.wet).toBe(0);
    expect(canActivateAbility(applied,'player','FIELD','field',act.abilityId).valid).toBe(false);
  });
});

describe('Fisher', () => {
  it('resolves five deterministic RNG buckets into four common outcomes and one rare, exactly once', () => {
    const def=getCardDef(fisher);
    expect(def).toMatchObject({rarity:'COMMON',type:'CREATURE',cost:2,attack:1,health:3});
    const seeds=new Map<number,number>();
    for(let seed=1;seed<100_000 && seeds.size<5;seed++) seeds.set(nextInt(seed,5).value,seed);
    expect(seeds.size).toBe(5);
    for(const [bucket,seed] of seeds) {
      const s=setup();
      s.rngState=seed; s.players.player.hand=[];
      const body=placeMinionInSlot(s,'player',def,'fish-person',1);
      body.health=0;
      const events:Parameters<typeof resolveDeaths>[1]=[];
      resolveDeaths(s,events);
      expect(s.rngState).toBe(nextInt(seed,5).nextState);
      expect(s.players.player.hand.map(c=>c.cardId)).toEqual([bucket===4?'dec11-blue-050':'dec11-blue-049']);
      resolveDeaths(s,events);
      expect(s.players.player.hand).toHaveLength(1);
    }
  });
});
