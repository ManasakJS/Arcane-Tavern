import {describe,expect,it} from 'vitest';
import {createCardPractice} from '../cardPractice';
import {getCardDef} from '../cardRegistry';
import {dispatchAction} from '../reducer';
import {resolveDeaths} from '../effects';
import {resolveCombatWear} from '../status';
import type {GameEvent} from '../events';

const ids=['ccr-yellow-009','ccr-green-023','ccr-blue-024','ccr-black-014'];
const getMatch=(id:string)=>{
 const state=createCardPractice(id,42)!;
 const p=state.players.player;
 p.board.fill(null);
 p.hero.armor=9;
 return {state, p, card:p.hand.find(c=>c.cardId===id)!};
};
describe('Four-color Web creature wave',()=>{
 it.each(ids)('%s pays printed mana and preserves a stable instance on entry',(id)=>{
  const {state,p,card}=getMatch(id);
  const def=getCardDef(id),color=def.colors[0];
  const out=dispatchAction(state,{type:'PLAY_CARD',playerId:'player',instanceId:card.instanceId,slotIndex:3});
  expect(out.state.players.player.manaPool[color]).toBe(p.manaPool[color]-def.cost);
  expect(out.state.players.player.board[3]).toMatchObject({instanceId:card.instanceId,attack:def.attack,health:def.health});
 });
 it('yellow wear subtracts health, but not attack, as a combat survivor',()=>{
  const {state,card}=getMatch(ids[0]);
  const {state:after}=dispatchAction(state,{type:'PLAY_CARD',playerId:'player',instanceId:card.instanceId,slotIndex:3});
  const m=after.players.player.board[3]!;
  const events:GameEvent[]=[];
  resolveCombatWear(after,m,'ATTACK',events);
  expect(m).toMatchObject({attack:3,health:3,maxHealth:3});
  expect(events).toContainEqual(expect.objectContaining({type:'COMBAT_WEAR_APPLIED',attackDelta:0,healthDelta:-1}));
 });
 it('green goat has no hidden cast effects or keywords',()=>{
  const {state,p,card}=getMatch(ids[1]);
  const out=dispatchAction(state,{type:'PLAY_CARD',playerId:'player',instanceId:card.instanceId,slotIndex:3});
  expect(out.state.players.player.board[3]?.keywords).toEqual([]);
  expect(out.state.players.player.hero.hp).toBe(p.hero.hp);
  expect(out.events.some(e=>e.type==='BATTLECRY_TRIGGERED')).toBe(false);
 });
 it('blue crab Wall adds maximum mana only on death, not immediately',()=>{
  const {state,p,card}=getMatch(ids[2]);
  const max=p.maxManaPool.BLUE;
  const {state:after}=dispatchAction(state,{type:'PLAY_CARD',playerId:'player',instanceId:card.instanceId,slotIndex:3});
  expect(after.players.player.board[3]?.keywords).toContain('WALL');
  expect(after.players.player.maxManaPool.BLUE).toBe(max);
  const events:GameEvent[]=[];
  resolveDeaths(after,events,new Set([card.instanceId]));
  expect(after.players.player.maxManaPool.BLUE).toBe(max+1);
  expect(events).toContainEqual(expect.objectContaining({type:'FINAL_TRIGGER_FIRED',cardId:ids[2]}));
 });
 it('black physician pays exactly 3 health through armor only when entering',()=>{
  const {state,p,card}=getMatch(ids[3]);
  const out=dispatchAction(state,{type:'PLAY_CARD',playerId:'player',instanceId:card.instanceId,slotIndex:3});
  expect(out.state.players.player.hero.hp).toBe(p.hero.hp-3);
  expect(out.state.players.player.hero.armor).toBe(9);
  expect(out.events).toContainEqual(expect.objectContaining({type:'BATTLECRY_TRIGGERED',cardId:ids[3]}));
 });
});
