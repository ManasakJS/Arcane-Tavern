import { describe, expect, it } from 'vitest';
import {
  createEmptyStatuses, createMatch, getCardDef, getTargetRejectionReason,
  getValidTargetsForRequirement, resolveEffects, type GameEvent, type MinionInstance,
} from '../index';

const ally={kind:'MINION',instanceId:'defense-ally'} as const;
const foe={kind:'MINION',instanceId:'defense-foe'} as const;
const ownHero={kind:'HERO',playerId:'player'} as const;
const enemyHero={kind:'HERO',playerId:'ai'} as const;

function fixture() {
 const {state}=createMatch({playerDeckId:'yellow_deck',aiDeckId:'black_deck',aiDifficulty:'normal'});
 function make(ownerId:'player'|'ai',instanceId:string):MinionInstance {
  return {instanceId,cardId:'dawn_squire',ownerId,slotIndex:0,attack:2,baseAttack:2,health:4,maxHealth:4,baseHealth:4,
    armor:4,keywords:[],tempAttackBonus:0,tempHealthBonus:0,tempKeywords:[],statuses:createEmptyStatuses(),
    tapped:false,summoningSickness:false,activatedUsedThisTurn:false};
 }
 state.players.player.board[0]=make('player',ally.instanceId);
 const enemy=make('ai',foe.instanceId);
 state.players.ai.board[0]=enemy;
 return {state,enemy,card:getCardDef('dawn_squire'),events:[] as GameEvent[]};
}
describe('exact GLOJO defense helpers',()=>{
 it('permits only the caster hero or allied creatures for an either-friendly target',()=>{
  const {state}=fixture();
  expect(getValidTargetsForRequirement(state,'player','FRIENDLY')).toEqual([ownHero,ally]);
  expect(getTargetRejectionReason(state,'player','FRIENDLY',ownHero)).toBeNull();
  expect(getTargetRejectionReason(state,'player','FRIENDLY',ally)).toBeNull();
  expect(getTargetRejectionReason(state,'player','FRIENDLY',enemyHero)).not.toBeNull();
  expect(getTargetRejectionReason(state,'player','FRIENDLY',foe)).not.toBeNull();
 });
 it('removes only armor, then applies following damage through remaining armor',()=>{
  const {state,enemy,card,events}=fixture();
  resolveEffects(state,'player',card,'removal',foe,events,0,[{type:'REMOVE_CREATURE_ARMOR',amount:3},{type:'DAMAGE',amount:2}]);
  expect(enemy.armor).toBe(0);
  expect(enemy.health).toBe(3);
  resolveEffects(state,'player',card,'removal',foe,events,0,[{type:'REMOVE_CREATURE_ARMOR',amount:2}]);
  expect(enemy.health).toBe(3);
  expect(events.filter(e=>e.type==='ARMOR_REMOVED')).toHaveLength(1);
 });
 it('hands out Green graveyard resource, not mana or graveyard cards',()=>{
  const {state,card,events}=fixture();
  const a=state.players.player;
  const prior=a.resources.GREEN;
  resolveEffects(state,'player',card,'resource',undefined,events,0,[{type:'GAIN_GRAVEYARD_RESOURCE',color:'GREEN',amount:2}]);
  expect(a.resources.GREEN).toBe(prior+2);
  expect(a.manaPool.GREEN).toBe(0);
  expect(a.graveyard).toHaveLength(0);
  expect(events.find(e=>e.type==='RESOURCE_GAINED')).toMatchObject({amount:2,color:'GREEN'});
 });
 it('requires Flank rather than relying on game art',()=>{
  const {state,card,enemy}=fixture();
  const spell={...card,targetRequirement:'ENEMY_MINION' as const, creatureTargetFilter:{flank:true as const}};
  expect(getTargetRejectionReason(state,'player',spell,foe)).toBeNull();
  state.players.ai.board[0]=null; state.players.ai.board[3]=enemy; enemy.slotIndex=3;
  expect(getTargetRejectionReason(state,'player',spell,foe)).not.toBeNull();
 });
});

describe('symmetric filtered sweep',()=>{
 it('hits allies and enemies under the attack cap without hitting either hero',()=>{
  const {state,enemy,card,events}=fixture();
  const friendly=state.players.player.board[0]!;
  enemy.armor=0; friendly.armor=0; friendly.attack=1; enemy.attack=3;
  const hp=[state.players.player.hero.hp,state.players.ai.hero.hp];
  resolveEffects(state,'player',card,'sweep',undefined,events,0,[{
    type:'AFFECT_FILTERED_CREATURES',scope:'BOTH',filter:{maxAttack:2},action:{kind:'DAMAGE',amount:2},
  }]);
  expect(friendly.health).toBe(2);
  expect(enemy.health).toBe(4);
  expect([state.players.player.hero.hp,state.players.ai.hero.hp]).toEqual(hp);
 });
 it('marks both poisoned creatures for death together, but does not include a non-poisoned creature',()=>{
  const {state,enemy,card,events}=fixture();
  const friendly=state.players.player.board[0]!;
  enemy.statuses.poison=2;
  friendly.statuses.poison=3;
  state.players.ai.board[3]={...enemy,instanceId:'healthy-enemy',slotIndex:3,statuses:createEmptyStatuses()};
  const dead=resolveEffects(state,'player',card,'sweep',undefined,events,0,[{
    type:'AFFECT_FILTERED_CREATURES',scope:'BOTH',filter:{status:'poison'},action:{kind:'DESTROY'},
  }]);
  expect([...dead].sort()).toEqual([foe.instanceId,ally.instanceId].sort());
 });
 it('applies poison both sides only within the current HP cap, and can affect only flank for damage',()=>{
  const {state,enemy,card,events}=fixture();
  const friendly=state.players.player.board[0]!;
  friendly.health=2;enemy.health=3;
  enemy.armor=0;friendly.armor=0;
  state.players.ai.board[0]=null;enemy.slotIndex=3;state.players.ai.board[3]=enemy;
  resolveEffects(state,'player',card,'sweep',undefined,events,0,[{
    type:'AFFECT_FILTERED_CREATURES',scope:'BOTH',filter:{maxCurrentHp:2},action:{kind:'STATUS',status:'poison',amount:1},
  },{
    type:'AFFECT_FILTERED_CREATURES',scope:'BOTH',filter:{flank:true},action:{kind:'DAMAGE',amount:1},
  }]);
  expect(friendly.statuses.poison).toBe(3);
  expect(enemy.statuses.poison).toBe(0);
  expect(friendly.health).toBe(1);
  expect(enemy.health).toBe(3);
 });
});
