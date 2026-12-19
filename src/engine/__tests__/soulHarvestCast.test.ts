import { describe, expect, it } from 'vitest';
import { getCardDef } from '../cardRegistry';
import { createMatch, dispatchAction } from '../reducer';
import { placeMinionInSlot, resolveDeaths } from '../effects';
import type { GameEvent } from '../events';

const action = {type:'CAST_SOUL_HARVEST',playerId:'player',instanceId:'in-grave'} as const;
function setup(cardId='core-refresh-blk-020') {
 const s=createMatch({playerDeckId:'black_deck',aiDeckId:'blue_deck',aiDifficulty:'normal',seed:42}).state;
 s.phase='PLAYING';s.turnStep='MAIN_1';s.activePlayer='player';
 const p=s.players.player;
 p.board.fill(null);
 p.graveyard=[{instanceId:'in-grave',cardId,soulHarvestSouls:2}];
 p.manaPool.BLACK=3;
 return {s,p};
}
describe('Soul Harvest cast via reducer',()=>{
 it('uses the same creature instance and triggers its Harvest effect only on recast',()=>{
  const {s,p}=setup();
  const {state}=dispatchAction(s,{...action,slotIndex:3});
  const q=state.players.player;
  expect(p.graveyard).toHaveLength(1);
  expect(q.graveyard).toHaveLength(0);
  expect(q.manaPool.BLACK).toBe(0);
  expect(q.board[3]).toMatchObject({instanceId:'in-grave',soulHarvestSpent:true});
  expect(q.board.filter(c=>c?.cardId==='dec12-black-002')).toHaveLength(1);
  const events:GameEvent[]=[];
  resolveDeaths(state,events,new Set(['in-grave']));
  expect(q.graveyard.some(c=>c.instanceId==='in-grave')).toBe(false);
  expect(state.permanentExileCount).toBe(1);
 });
 it('resolves a spell once, spends mana, and exiles instead of returning it to grave',()=>{
  const {s,p}=setup('core-refresh-blk-077');
  const {state,events}=dispatchAction(s,action);
  const q=state.players.player;
  expect(q.hand).toHaveLength(p.hand.length+1);
  expect(q.manaPool.BLACK).toBe(1);
  expect(q.graveyard).toHaveLength(0);
  expect(state.permanentExileCount).toBe(1);
  expect(events.filter(e=>e.type==='SPELL_CAST')).toHaveLength(1);
 });
 it('rejects a wrong owner, insufficient Souls, insufficient mana, or an occupied slot without spending',()=>{
  const {s,p}=setup();const c=p.graveyard[0];
  c.graveyardOriginalOwnerId='ai';expect(()=>dispatchAction(s,action)).toThrow();
  delete c.graveyardOriginalOwnerId;
  c.soulHarvestSouls=1;expect(()=>dispatchAction(s,action)).toThrow();
  c.soulHarvestSouls=2;
  p.manaPool.BLACK=2;expect(()=>dispatchAction(s,action)).toThrow();
  p.manaPool.BLACK=3;
  placeMinionInSlot(s,'player',getCardDef('fire_elemental'),'slot-owner',3);
  expect(()=>dispatchAction(s,{...action,slotIndex:3})).toThrow();
  expect(p.graveyard).toEqual([c]);expect(p.manaPool.BLACK).toBe(3);
 });
});
