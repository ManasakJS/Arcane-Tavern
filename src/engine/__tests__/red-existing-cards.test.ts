import { describe, expect, it } from 'vitest';
import {
  canPlayCard, createEmptyManaPool, createMatch, dispatchAction, getBoardMinions,
  getCardDef, getValidTargetsForCard, placeMinionInSlot, type GameState, type PlayerId,
} from '../index';
import { resolveDeaths } from '../effects';

function scenario(cardId: string): GameState {
  const { state } = createMatch({playerDeckId:'red_deck',aiDeckId:'black_deck',aiDifficulty:'normal',seed:741});
  state.phase = 'PLAYING';
  state.activePlayer = 'player';
  state.turnStep = 'MAIN_1';
  state.players.player.hand = [{ instanceId:'revision-cast',cardId }];
  state.players.player.manaPool = {...createEmptyManaPool(),RED:25};
  return state;
}
const minion = (instanceId:string) => ({kind:'MINION' as const,instanceId});
const play = (state:GameState, args: Partial<Extract<Parameters<typeof dispatchAction>[1],{type:'PLAY_CARD'}>> = {}) =>
  dispatchAction(state,{type:'PLAY_CARD',playerId:'player',instanceId:'revision-cast',...args});
function sturdy(state:GameState, owner:PlayerId, slot:number, id:string) {
  return placeMinionInSlot(state,owner,{...getCardDef('iron_golem'),health:20,baseArmor:0},id,slot)!;
}

describe('Confirmed red card revisions — existing data', () => {
  it('requires both red mana and one Flame for Wingcatch Spark, and requires an enemy Flyer', () => {
    const s = scenario('ex-red-007');
    sturdy(s, 'ai', 0, 'grounded');
    sturdy(s, 'ai', 1, 'flying').keywords = ['FLYING'];
    expect(getValidTargetsForCard(s,'player','revision-cast')).toEqual([minion('flying')]);
    expect(canPlayCard(s,'player','revision-cast').valid).toBe(false);
    s.players.player.resources.RED = 1;
    const {state:next,events}=play(s,{target:minion('flying')});
    expect(events).toContainEqual(expect.objectContaining({type:'RESOURCE_USED',playerId:'player',color:'RED',costPaid:1,remaining:0}));
    expect(next.players.player.resources.RED).toBe(1); // The spell itself becomes 1 Flame in the graveyard.
    expect(next.players.ai.board[1]?.health).toBe(17);
  });

  it('deals Volcanic Burst only to a creature and upgrades it to Rare', () => {
    const s = scenario('volcanic_burst');
    sturdy(s,'ai',3,'target');
    expect(getValidTargetsForCard(s,'player','revision-cast')).toEqual([minion('target')]);
    expect(play(s,{target:minion('target')}).state.players.ai.board[3]?.health).toBe(15);
    expect(getCardDef('volcanic_burst').rarity).toBe('RARE');
  });

  it('only hits two distinct random enemy creatures with Interdicting Ember', () => {
    const s = scenario('glo-ctl-red-01');
    for(let i=0;i<4;i++) sturdy(s,'ai',i,'foe'+i);
    sturdy(s,'player',0,'ally');
    const n=play(s).state;
    expect(getBoardMinions(n.players.ai).map(m=>m.health).sort()).toEqual([18,18,20,20]);
    expect(n.players.player.board[0]?.health).toBe(20);
  });

  it('can only play Through the Furnace Mouth on a declared allied attacker in Combat Tricks', () => {
    const s = scenario('ex-red-025');
    sturdy(s,'player',1,'attacking');
    sturdy(s,'player',2,'ally');
    sturdy(s,'ai',1,'enemy');
    expect(canPlayCard(s,'player','revision-cast').valid).toBe(false);
    s.turnStep='COMBAT_TRICKS';
    s.combat={attackingPlayer:'player',defendingPlayer:'ai',priorityPlayer:'player',
      attackers:['attacking'],blockers:{attacking:['enemy']},blockedSnapshot:{attacking:true},tricksPassedBy:[]};
    expect(getValidTargetsForCard(s,'player','revision-cast')).toEqual([minion('attacking')]);
    expect(play(s,{target:minion('attacking')}).events).toContainEqual(expect.objectContaining({type:'CARD_PLAYED',cardId:'ex-red-025'}));
    expect(getCardDef('ex-red-025')).toMatchObject({type:'INSTANT',cost:4,rarity:'EPIC',
      effects:[{type:'TEMP_BUFF_MINION',attack:3,health:0,grantKeywords:['TRAMPLE']}]});
  });

  it('marks the attacker blocked by the chosen allied blocker with Shield-Seam Flare', () => {
    const s = scenario('ex-red-015');
    s.activePlayer='ai';
    s.turnStep='COMBAT_TRICKS';
    sturdy(s,'player',1,'blocker');
    sturdy(s,'player',2,'ally');
    sturdy(s,'ai',1,'blocked');
    sturdy(s,'ai',2,'unblocked');
    s.combat={attackingPlayer:'ai',defendingPlayer:'player',priorityPlayer:'player',
      attackers:['blocked','unblocked'],blockers:{blocked:['blocker']},blockedSnapshot:{blocked:true},tricksPassedBy:[]};
    expect(getValidTargetsForCard(s,'player','revision-cast')).toEqual([minion('blocker')]);
    const n=play(s,{target:minion('blocker')}).state;
    expect(n.players.ai.board[1]?.statuses.burn).toBe(1);
    expect(n.players.ai.board[2]?.statuses.burn).toBe(0);
    expect(n.players.player.board[1]?.statuses.burn).toBe(0);
  });

  it('affects both rows and not heroes with the reworked Meteor and only flanks with Twin Flankfire', () => {
    for(const [id,amt,center] of [['meteor_cataclysm',10,10],['glo-ctl-red-11',3,0]] as const) {
      const s=scenario(id);
      const {player,ai}=s.players;
      for(const side of ['player','ai'] as const) for(const pos of [0,3,6]) sturdy(s,side,pos,side+pos);
      const n=play(s).state;
      for(const side of ['player','ai'] as const) {
        expect([0,3,6].map(pos=>n.players[side].board[pos]?.health)).toEqual([20-amt,20-center,20-amt]);
      }
      expect(n.players.player.hero.hp).toBe(player.hero.hp);
      expect(n.players.ai.hero.hp).toBe(ai.hero.hp);
    }
  });

  it('summons the revised ram with Haste and two Burn stacks on itself', () => {
    const next=play(scenario('ex-red-014'),{slotIndex:1}).state.players.player.board[1];
    expect(next).toMatchObject({attack:4,health:3,summoningSickness:false,statuses:{burn:2}});
  });

  it('fills only currently free allied slots with Haste Sparks when Varak dies', () => {
    const s=scenario('ex-red-028');
    const varak=placeMinionInSlot(s,'player',getCardDef('ex-red-028'),'varak',3)!;
    sturdy(s,'player',1,'kept');
    sturdy(s,'ai',0,'enemy');
    expect(varak.keywords).toEqual(expect.arrayContaining(['HASTE','TRAMPLE','ARMOR_PIERCE']));
    expect(varak.attack).toBe(15);
    resolveDeaths(s,[],new Set(['varak']));
    expect(getBoardMinions(s.players.player)).toHaveLength(7);
    expect(s.players.player.board[1]?.instanceId).toBe('kept');
    expect(s.players.ai.board[0]?.instanceId).toBe('enemy');
    const sparks=getBoardMinions(s.players.player).filter(c=>c.instanceId!=='kept');
    expect(sparks).toHaveLength(6);
    for(const m of sparks) expect(m).toMatchObject({cardId:'ember_spark_token',attack:2,health:1,keywords:['HASTE'],summoningSickness:false});
  });
});
