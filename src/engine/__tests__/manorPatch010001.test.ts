import {describe,it,expect} from 'vitest';
import {createCardPractice} from '../cardPractice';
import {getCardDef} from '../cardRegistry';
import {dispatchAction} from '../reducer';
import {placeMinionInSlot} from '../effects';
import {canPlayCard,getValidTargetsForCard} from '../validation';

function fixture(id:string){
 const s=createCardPractice('ccr-black-042',42)!;
 const p=s.players.player,e=s.players.ai;
 p.board.fill(null);e.board.fill(null);p.hand=[{cardId:id,instanceId:'cast'}];p.graveyard=[];p.deck=[];
 p.manaPool.BLACK=20;p.maxManaPool.BLACK=20;p.hero.hp=20;e.hero.hp=40;
 return {s,p,e};
}
describe('Patch 0.10001 confirmed Manor spells',()=>{
 it('exiles up to three eligible humans and actually summons the same number with ETB',()=>{
   const {s,p}=fixture('manor-v2-038');
   p.graveyard=['glo-yel-001','glo-yel-001','glo-yel-001','glo-yel-001','ccr-black-018'].map((cardId,i)=>({cardId,instanceId:'g'+i}));
   const q=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'cast'}).state;
   expect(q.pendingBoardKeepChoice?.privateCards?.map(c=>c.instanceId)).toEqual(['g0','g1','g2','g3']);
   expect(q.pendingBoardKeepChoice?.limit).toBe(3);
   const r=dispatchAction(q,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['g0','g2']}).state;
   expect(r.players.player.board.filter(m=>m?.cardId==='manor-v2-025')).toHaveLength(2);
   expect(r.players.player.graveyard.map(c=>c.instanceId)).not.toContain('g0');
   expect(r.players.player.graveyard.map(c=>c.instanceId)).toContain('g4');
   expect(r.permanentExileCount).toBe(2);
   expect(r.players.player.manorEvangelineCostDelta).toBe(-4);
 });
 it.each([[4,6,3],[5,3,6]])('pays matching mana and blood %i, clears hero Mark', (x,damage,heal)=>{
   const {s,p,e}=fixture('manor-v2-010');
   p.manorBloodContract=true;p.hero.manorBloodContract=true;p.resources.BLACK=5;e.hero.statuses.bloodMark=3;
   const target={kind:'HERO',playerId:'ai'} as const;
   expect(getValidTargetsForCard(s,'player','cast')).toEqual([target]);
   const q=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'cast',xValue:x,target}).state;
   expect(q.players.player.manaPool.BLACK).toBe(20-x);
   expect(q.players.player.resources.BLACK).toBe(5-x);
   expect(q.players.ai.hero.hp).toBe(40-damage);
   expect(q.players.player.hero.hp).toBe(20+heal);
   expect(q.players.ai.hero.statuses.bloodMark).toBe(0);
 });
 it('rejects corpse resources without contract, invalid X and unmarked targets',()=>{
   const {s,p,e}=fixture('manor-v2-010');p.resources.BLACK=5;e.hero.statuses.bloodMark=2;
   expect(canPlayCard(s,'player','cast',4).valid).toBe(false);
   p.manorBloodContract=true;p.hero.manorBloodContract=true;
   expect(canPlayCard(s,'player','cast',6).valid).toBe(false);
   p.resources.BLACK=3;expect(canPlayCard(s,'player','cast',4).valid).toBe(false);
   expect(getValidTargetsForCard(s,'player','cast')).not.toContainEqual({kind:'HERO',playerId:'player'});
 });
 it('consumes marks even when damage is stopped by armor',()=>{
   const {s,p}=fixture('manor-v2-010');p.manorBloodContract=true;p.hero.manorBloodContract=true;p.resources.BLACK=5;
   const m=placeMinionInSlot(s,'ai',getCardDef('glo-yel-001'),'marked',0);m.statuses.bloodMark=2;m.armor=10;
   const q=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'cast',xValue:4,target:{kind:'MINION',instanceId:'marked'}}).state;
   expect(q.players.ai.board[0]?.statuses.bloodMark).toBe(0);
   expect(q.players.player.hero.hp).toBe(22);
 });
});
