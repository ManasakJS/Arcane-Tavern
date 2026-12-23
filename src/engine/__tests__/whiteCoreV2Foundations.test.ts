import { describe, expect, it } from 'vitest';
import { createCardPractice } from '../cardPractice';
import { getCardDef } from '../cardRegistry';
import { dispatchAction } from '../reducer';
import { placeMinionInSlot, resolveDeaths } from '../effects';
import { getEffectiveCreatureStats } from '../positioning';

const letter='dec13-eden-033';
const cast=(id:string, setup?:(s:NonNullable<ReturnType<typeof createCardPractice>>)=>void)=>{
 const s=createCardPractice(id,17)!; const p=s.players.player;
 p.board.fill(null);p.deck=[];p.graveyard=[];p.resources.WHITE=8;
 const instanceId=p.hand[0]!.instanceId;
 setup?.(s);
 const state=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId,slotIndex:2}).state;
 return state;
};
describe('White core V2, foundational creature and letter changes',()=>{
 it('W12 receives one Heaven Letter, not light resources, using the existing ID',()=>{
  const id='dec11-white-056';
  expect(getCardDef(id)).toMatchObject({cost:3,attack:1,health:2});
  const p=cast(id).players.player;
  expect(p.board[2]?.cardId).toBe(id);
  expect(p.hand.map(c=>c.cardId)).toEqual([letter]);
  expect(p.resources.WHITE).toBe(8);
 });
 it.each([['dec11-white-011',3,2,1,3,2],['dec13-eden-044',3,2,1,2,3]] as const)('applies printed and daytime stats to %s', (id,cost,atk,hp,dayAtk,dayHp)=>{
  const def=getCardDef(id),s=cast(id);const m=s.players.player.board[2]!;
  expect(def).toMatchObject({cost,attack:atk,health:hp});
  s.timeOfDay='NIGHT';expect(getEffectiveCreatureStats(s,m)).toMatchObject({attack:atk,maxHealth:hp});
  s.timeOfDay='DAY';expect(getEffectiveCreatureStats(s,m)).toMatchObject({attack:dayAtk,maxHealth:dayHp});
 });
 it('W27 is a Sorcery with permanent +0/+2 rather than +0/+4',()=>{
  const id='dec11-white-003',s=createCardPractice(id,17)!;const p=s.players.player;
  p.board.fill(null);const m=placeMinionInSlot(s,'player',getCardDef('dec11-white-025'),'sentinel',0);
  expect(getCardDef(id)).toMatchObject({type:'SORCERY'});
  const state=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:p.hand[0]!.instanceId,target:{kind:'MINION',instanceId:m.instanceId}}).state;
  expect(state.players.player.board[0]?.maxHealth).toBe(7);
 });
 it('W63 summons and shuffles two letters before drawing one',()=>{
  const id='dec13-eden-035';expect(getCardDef(id).cost).toBe(6);
  const p=cast(id).players.player;
  expect(p.hand.map(c=>c.cardId)).toEqual([letter]);
  expect(p.deck.map(c=>c.cardId)).toEqual([letter]);
 });
 it('W64 shuffles the two letters and draws once on death, not entry',()=>{
  const id='dec13-eden-036';expect(getCardDef(id).cost).toBe(7);
  const s=cast(id),p=s.players.player;
  expect(p.deck).toEqual([]);expect(p.hand).toEqual([]);
  p.board[2]!.health=0;resolveDeaths(s,[]);
  expect(p.hand.map(c=>c.cardId)).toEqual([letter]);
  expect(p.deck.map(c=>c.cardId)).toEqual([letter]);
 });
 it('W84 uses original mote and draws exactly two cards',()=>{
  const id='dec13-eden-038',s=createCardPractice(id,17)!;const p=s.players.player;
  p.board.fill(null);const m=placeMinionInSlot(s,'player',getCardDef('dec11-white-058'),'mote',0);
  p.deck=Array.from({length:4},(_,i)=>({cardId:'dec11-white-025',instanceId:'draw'+i}));
  expect(getCardDef(id).cost).toBe(3);
  const o=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:p.hand[0]!.instanceId,target:{kind:'MINION',instanceId:m.instanceId}}).state.players.player;
  expect(o.board[0]).toBeNull();expect(o.hand).toHaveLength(2);expect(o.deck).toHaveLength(2);
 });
});
