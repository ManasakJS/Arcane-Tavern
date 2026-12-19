import {describe,it,expect} from 'vitest';
import {createCardPractice} from '../cardPractice';
import {dispatchAction,canCastSoulHarvest,getCardDef,canPlayCard} from '..';
import {placeMinionInSlot,resolveDeaths,gainResource,addCardToGraveyard,resolveEffects} from '../effects';
import {awardForestReclaimLethal} from '../status';
import {PANSA_GROVE,PANSA_PLANTER,PANSA_SEED,GIANT_PANSA,PANSA_STOP,pansaPrice} from '../pansaGrove';
import {resolveMandatoryChoiceOnTimeout} from '../reducer';
import type {GameState} from '../types';
import type {GameEvent} from '../events';
const card=(cardId:string,instanceId=cardId)=>({cardId,instanceId});
const play=(s:GameState,slotIndex?:number)=>dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'cast',slotIndex}).state;
const pick=(s:GameState,...instanceIds:string[])=>dispatchAction(s,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds}).state;
const fromGrave=(s:GameState,instanceId:string,slotIndex?:number)=>dispatchAction(s,{type:'CAST_SOUL_HARVEST',playerId:'player',instanceId,slotIndex}).state;
function setup(id:string){
 const s=createCardPractice(id,89)!;
 for(const p of Object.values(s.players)){p.board.fill(null);p.deck=[];p.graveyard=[];p.hand=[];p.field=null;}
 const p=s.players.player;p.hand=[card(id,'cast')];
 return {s,p};
}

describe('Web batch 21: seeds, Giant Pansa and Ancient Grove',()=>{
 it('Planter ETB creates three physical seeds with zero progress and no extra resource',()=>{
   const {s,p}=setup(PANSA_PLANTER);p.resources.GREEN=9;
   const q=play(s,3),owner=q.players.player;
   expect(owner.board[3]).toMatchObject({attack:6,maxHealth:6});
   expect(owner.graveyard.map(c=>c.cardId)).toEqual(Array(3).fill(PANSA_SEED));
   expect(new Set(owner.graveyard.map(c=>c.instanceId)).size).toBe(3);
   expect(owner.graveyard.every(c=>c.pansaGrowth===undefined)).toBe(true);
   expect(owner.resources.GREEN).toBe(9);
 });
 it('Only new own Green resource gains grow seeds; exactly 8 changes their identity but preserves each instance',()=>{
   const {s,p}=setup(PANSA_PLANTER);p.resources.GREEN=22;
   const q=play(s,3),owner=q.players.player;
   const source=getCardDef(PANSA_PLANTER),events:GameEvent[]=[];
   const before=owner.graveyard.map(c=>c.instanceId);
   gainResource(q,'player','BLACK',50,source.id,events);
   gainResource(q,'ai','GREEN',50,source.id,events);
   expect(owner.graveyard.every(c=>c.pansaGrowth===undefined)).toBe(true);
   resolveEffects(q,'player',source,'resource-spell',undefined,events,0,[{type:'GAIN_GRAVEYARD_RESOURCE',color:'GREEN',amount:5}]);
   awardForestReclaimLethal(q,'player',events);
   expect(owner.graveyard.map(c=>c.pansaGrowth)).toEqual([7,7,7]);
   gainResource(q,'player','GREEN',1,source.id,events);
   expect(owner.graveyard.map(c=>c.cardId)).toEqual(Array(3).fill(GIANT_PANSA));
   expect(owner.graveyard.map(c=>c.instanceId)).toEqual(before);
   expect(events.some(e=>e.type==='GRAVEYARD_UPDATED'&&e.addedCardIds?.length===3)).toBe(true);
 });
 it('A later seed has its own counters and a wrong-owner seed does not use your resource gain',()=>{
   const {s,p}=setup(PANSA_PLANTER);
   p.graveyard=[{...card(PANSA_SEED,'old'),pansaGrowth:7},{...card(PANSA_SEED,'stolen'),graveyardOriginalOwnerId:'ai'}];
   addCardToGraveyard(s,'player',card(PANSA_SEED,'new'),[],false);
   addCardToGraveyard(s,'player',card('glo-grn-006','natural'),[],true);
   expect(p.graveyard.slice(0,3).map(c=>[c.cardId,c.pansaGrowth])).toEqual([[GIANT_PANSA,undefined],[PANSA_SEED,undefined],[PANSA_SEED,1]]);
 });
 it('Giant Pansa is cast from its own grave for 12 Green, keeps its actual ID and normal return to grave on death',()=>{
   const {s,p}=setup(PANSA_PLANTER);
   p.graveyard=[card(PANSA_SEED,'seed'),card(GIANT_PANSA,'grown')];p.manaPool.GREEN=11;
   expect(canCastSoulHarvest(s,'player','seed')).toBe(false);
   expect(canCastSoulHarvest(s,'player','grown')).toBe(false);
   p.manaPool.GREEN=12;
   expect(()=>fromGrave(s,'grown',8)).toThrow();
   const q=fromGrave(s,'grown',3),g=q.players.player;
   expect(g.manaPool.GREEN).toBe(0);
   expect(g.board[3]).toMatchObject({instanceId:'grown',attack:6,maxHealth:12,keywords:['WALL','REACH']});
   expect(g.board[3]!.soulHarvestSpent).toBeUndefined();
   resolveDeaths(q,[],new Set(['grown']));
   expect(g.graveyard.some(c=>c.instanceId==='grown')).toBe(true);
 });
 it('Seed is display-only and not playable from hand or eligible to cast from grave',()=>{
   const {s,p}=setup(PANSA_SEED);p.graveyard.push(card(PANSA_SEED,'seed'));
   expect(canPlayCard(s,'player','cast').valid).toBe(false);
   expect(canCastSoulHarvest(s,'player','seed')).toBe(false);
 });
 it('Ancient Grove can stop after its free summon or first payment; safe timeout selects Stop',()=>{
   const {s,p}=setup(PANSA_GROVE);p.resources.GREEN=12;
   const q=play(s),g=q.players.player;
   expect(g.board.filter(c=>c?.cardId===GIANT_PANSA)).toHaveLength(1);
   expect(g.resources.GREEN).toBe(15);
   expect(q.pendingBoardKeepChoice?.eligibleInstanceIds?.[0]).toBe(PANSA_STOP);
   const stopped=resolveMandatoryChoiceOnTimeout(q).state;
   expect(stopped.pendingBoardKeepChoice).toBeUndefined();
   expect(stopped.players.player.resources.GREEN).toBe(15);
   const extra=pick(q,'pansa-resource');
   expect(extra.players.player.board.filter(c=>c?.cardId===GIANT_PANSA)).toHaveLength(2);
   expect(extra.players.player.resources.GREEN).toBe(3);
   expect(extra.pendingBoardKeepChoice?.eligibleInstanceIds).not.toContain('pansa-resource');
 });
 it('Ancient Grove bills exactly 12,24,48 once per mode and never pays last HP or unavailable slots',()=>{
   const {s,p}=setup(PANSA_GROVE);p.resources.GREEN=12;p.hero.hp=60;p.hero.maxHp=60;
   p.graveyard=Array.from({length:48},(_,i)=>card('glo-grn-006','grave'+i));
   const q=play(s);
   expect(pansaPrice(q.pendingBoardKeepChoice?.pansaMask)).toBe(12);
   const r=pick(q,'pansa-resource');
   expect(pansaPrice(r.pendingBoardKeepChoice?.pansaMask)).toBe(24);
   expect(()=>pick(r,'pansa-resource')).toThrow();
   const t=pick(r,'pansa-life');expect(t.players.player.hero.hp).toBe(36);
   const e=pick(t,'pansa-exile');
   expect(e.pendingBoardKeepChoice).toMatchObject({outcome:'PANSA_EXILE',limit:48});
   expect(()=>pick(e,...Array.from({length:47},(_,i)=>'grave'+i))).toThrow();
   const final=pick(e,...Array.from({length:48},(_,i)=>'grave'+i));
   expect(final.pendingBoardKeepChoice).toBeUndefined();
   expect(final.players.player.board.filter(c=>c?.cardId===GIANT_PANSA)).toHaveLength(4);
   expect(final.players.player.graveyard.filter(c=>c.instanceId.startsWith('grave'))).toHaveLength(0);
   expect(final.permanentExileCount).toBe(48);
   const lock=setup(PANSA_GROVE);lock.p.resources.GREEN=0;lock.p.hero.hp=12;
   for(const slot of [0,1,2,3,4,5])placeMinionInSlot(lock.s,'player',getCardDef('glo-grn-006'),'lock'+slot,slot);
   const cap=play(lock.s);expect(cap.players.player.board.filter(Boolean)).toHaveLength(7);
   expect(cap.pendingBoardKeepChoice).toBeUndefined();
 });
 it('Second payment doubles HP requirement and does not let the hero pay themselves to zero',()=>{
   const {s,p}=setup(PANSA_GROVE);p.resources.GREEN=36;p.hero.hp=24;
   const q=pick(play(s),'pansa-resource');
   expect(q.pendingBoardKeepChoice).toBeUndefined();
   expect(q.players.player.hero.hp).toBe(24);
 });
});
