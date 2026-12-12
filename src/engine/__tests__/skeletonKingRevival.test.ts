import {describe,expect,it} from 'vitest';
import {getCardDef} from '../cardRegistry';
import {applyDamage, buffCreature, placeMinionInSlot, resolveDeaths} from '../effects';
import {getEffectiveCreatureStats} from '../positioning';
import {createMatch} from '../reducer';
import {resolveStatusEndOfTurn} from '../status';
import type {GameEvent} from '../events';

const KING='dec12-black-032';
function setup() {
 const state=createMatch({playerDeckId:'black_deck',aiDeckId:'blue_deck',aiDifficulty:'normal',seed:42}).state;
 state.players.player.board.fill(null);
 state.players.player.graveyard=[];
 state.players.player.resources.BLACK=0;
 const king=placeMinionInSlot(state,'player',getCardDef(KING),'our-king',3);
 const events:GameEvent[]=[];
 const hit=(instanceId:string,amount:number)=>applyDamage(state,'ai',undefined,undefined,{kind:'MINION',instanceId},amount,events);
 return {state,king,events,hit};
}
function stats(state: ReturnType<typeof setup>['state']) {
 const king=state.players.player.board[3];
 return king && getEffectiveCreatureStats(state,king);
}
describe('Skeleton King rebirth uses stats immediately before dying',()=>{
 it('uses pre-lethal HP from current damage, not printed 12 or overkill HP',()=>{
  const {state,king,events,hit}=setup();
  hit(king.instanceId,5);hit(king.instanceId,20);hit(king.instanceId,8);
  resolveDeaths(state,events);
  expect(state.players.player.board[3]?.cardId).toBe(KING);
  expect(stats(state)).toMatchObject({attack:8,health:3,maxHealth:12});
  expect(events.filter(e=>e.type==='FINAL_TRIGGER_FIRED')).toHaveLength(1);
  expect(state.players.player.graveyard).toEqual([]);
  expect(state.players.player.resources.BLACK).toBe(0);
 });
 it.each([[12,4,false],[3,8,false],[4,8,true],[12,3,false]])('honors the exact threshold at %s/%s', (attack,hp,revives)=>{
  const {state,king,events,hit}=setup();
  king.attack=attack;king.health=hp;
  hit(king.instanceId,20);resolveDeaths(state,events);
  if(revives)expect(stats(state)).toMatchObject({attack:0,health:4});
  else {
   expect(state.players.player.board[3]).toBeNull();
   expect(state.players.player.graveyard).toContainEqual(expect.objectContaining({cardId:KING}));
   expect(events.filter(e=>e.type==='FINAL_TRIGGER_FIRED')).toHaveLength(0);
  }
 });
 it('applies the same rule to destruction without HP damage; a second rebirth uses the weakened values',()=>{
  const {state,king,events}=setup();
  king.attack=11;king.health=10;
  resolveDeaths(state,events,new Set([king.instanceId]));
  expect(stats(state)).toMatchObject({attack:7,health:6});
  resolveDeaths(state,events,new Set([state.players.player.board[3]!.instanceId]));
  expect(stats(state)).toMatchObject({attack:3,health:2});
  resolveDeaths(state,events,new Set([state.players.player.board[3]!.instanceId]));
  expect(state.players.player.board[3]).toBeNull();
  expect(events.filter(e=>e.type==='FINAL_TRIGGER_FIRED')).toHaveLength(2);
 });
 it('uses the damage snapshot when Frozen and Wet trigger at end turn',()=>{
  const {state,king,events}=setup();
  king.health=9;king.statuses.freeze=1;king.statuses.wet=5;king.statuses.weakened=1;
  resolveStatusEndOfTurn(state,'player',events);resolveDeaths(state,events);
  expect(stats(state)).toMatchObject({attack:2,health:5,maxHealth:12});
  expect(events).toContainEqual(expect.objectContaining({type:'STATUS_TRIGGERED',status:'wet',amount:10}));
 });
 it('takes the values that preceded lethal stat loss',()=>{
  const {state,king,events}=setup();
  king.attack=13;king.health=8;
  buffCreature(state,king,-12,-9,false,undefined,events);
  resolveDeaths(state,events);
  expect(stats(state)).toMatchObject({attack:9,health:4,maxHealth:12});
 });
});
