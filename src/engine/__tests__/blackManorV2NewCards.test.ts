import { describe,it,expect } from 'vitest';
import { getCardDef, getCollectibleCards } from '../cardRegistry';
import { createCardPractice } from '../cardPractice';
import { dispatchAction } from '../reducer';
import { applyDamage, placeMinionInSlot, resolveDeaths } from '../effects';
import { applyOnDamageStatuses } from '../combat';
import { getEffectiveCreatureStats } from '../positioning';
import { withInstanceManaCost } from '../mana';
import { canActivateAbility,canPlayCard } from '../validation';
import type { GameState,TargetRef } from '../types';
const id=(n:number)=>'black-v2-'+String(n).padStart(3,'0');
const sk='dec12-black-002';
const card=(n:number)=>getCardDef(id(n));
const setup=(n:number)=>{
 const s=createCardPractice(id(n),61)!;const p=s.players.player;
 p.board.fill(null);s.players.ai.board.fill(null);p.manaPool.BLACK=40;p.maxManaPool.BLACK=40;
 p.hand=[{cardId:id(n),instanceId:'cast'}];p.graveyard=[];
 const play=(target?:TargetRef)=>dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'cast',...(card(n).type==='CREATURE'?{slotIndex:3}:{}),...(target?{target}:{})}).state;
 return {s,p,play};
};
describe('Black V2 new cards',()=>{
 it('32 sacrifice ritual costs 3 by day and 2 at night; destroys the chosen ally and draws exactly 2',()=>{
   const {s,p,play}=setup(32);
   expect(getCollectibleCards().some(c=>c.id===id(32))).toBe(true);
   p.deck=[{cardId:sk,instanceId:'draw1'},{cardId:sk,instanceId:'draw2'},{cardId:sk,instanceId:'remain'}];
   const victim=placeMinionInSlot(s,'player',getCardDef(sk),'victim',0);
   s.timeOfDay='DAY';expect(withInstanceManaCost(card(32),p.hand[0],s,'player').cost).toBe(3);
   s.timeOfDay='NIGHT';expect(withInstanceManaCost(card(32),p.hand[0],s,'player').cost).toBe(2);
   const q=play({kind:'MINION',instanceId:victim.instanceId});
   expect(q.players.player.manaPool.BLACK).toBe(38);
   expect(q.players.player.graveyard.some(c=>c.instanceId==='victim')).toBe(true);
   expect(q.players.player.hand.map(c=>c.instanceId)).toEqual(['draw1','draw2']);
 });
 it('54 bone weaver creates exactly 2 Skeletons on death',()=>{
   const {s,p,play}=setup(54);
   const q=play();expect(q.players.player.board[3]).toMatchObject({attack:1,health:2});
   resolveDeaths(q,[],new Set(['cast']));
   expect(q.players.player.board.filter(m=>m?.cardId===sk)).toHaveLength(2);
   expect(p.board.filter(Boolean)).toHaveLength(0);
 });
 it('60 physician pays 8 HP and grants permanent +0/+6 to selected ally; self if only creature',()=>{
   const {s,p,play}=setup(60);p.hero.hp=8;expect(canPlayCard(s,'player','cast').valid).toBe(false);
   p.hero.hp=9;const self=play();expect(self.players.player.hero.hp).toBe(1);
   expect(getEffectiveCreatureStats(self,self.players.player.board[3]!)).toMatchObject({maxHealth:11});
   placeMinionInSlot(s,'player',getCardDef(sk),'recipient',0);
   const q=play({kind:'MINION',instanceId:'recipient'});
   expect(q.players.player.hero.hp).toBe(1);
   expect(getEffectiveCreatureStats(q,q.players.player.board[0]!)).toMatchObject({maxHealth:7});
   expect(getEffectiveCreatureStats(q,q.players.player.board[3]!)).toMatchObject({maxHealth:5});
 });
 it('102 skeleton artisan uses printed Corpsecraft 12 exactly 3 times and creates 2 Skeletons when dead',()=>{
   const {p,play}=setup(102);
   p.graveyard=Array.from({length:4},(_,i)=>({cardId:'dec12-black-033',instanceId:'fuel'+i}));
   let q=play();
   const activate=(s:GameState)=>dispatchAction(s,{type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'MINION',instanceId:'cast',abilityId:'corpsecraft'}).state;
   for(let i=0;i<3;i++){
    const pending=activate(q);expect(pending.pendingBoardKeepChoice?.graveCost).toBe(12);
    q=dispatchAction(pending,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['fuel'+i]}).state;
   }
   expect(q.players.player.board.filter(m=>m?.cardId==='ccr-black-018')).toHaveLength(3);
   expect(canActivateAbility(q,'player','MINION','cast','corpsecraft').valid).toBe(false);
   resolveDeaths(q,[],new Set(['cast']));
   expect(q.players.player.board.filter(m=>m?.cardId===sk)).toHaveLength(2);
 });
 it.each([[103,6,2,5,9,9,'FIRST_STRIKE'],[104,8,4,5,9,9,'TRAMPLE']] as const)('%i pays HP and gains low-health bonuses only below 15',(n,hp,atk,health,boostedAtk,boostedHp,keyword)=>{
   const {s,p,play}=setup(n);p.hero.hp=hp;expect(canPlayCard(s,'player','cast').valid).toBe(false);
   p.hero.hp=hp+14;const q=play();const m=q.players.player.board[3]!;
   expect(q.players.player.hero.hp).toBe(14);
   expect(getEffectiveCreatureStats(q,m)).toMatchObject({attack:boostedAtk,maxHealth:boostedHp,keywords:expect.arrayContaining([keyword])});
   q.players.player.hero.hp=15;expect(getEffectiveCreatureStats(q,m)).toMatchObject({attack:atk,maxHealth:health});
   expect(getEffectiveCreatureStats(q,m).keywords).not.toContain(keyword);
 });
 it('107 vampire beast adds two Blood Marks after damage to enemy HP; armor-only hit adds nothing',()=>{
   const {s,p,play}=setup(107);const q=play();const m=q.players.player.board[3]!;
   const target={kind:'HERO',playerId:'ai'} as const;
   q.players.ai.hero.armor=3;
   let hp=applyDamage(q,'player',m.instanceId,m.cardId,target,2,[]);
   applyOnDamageStatuses(q,'player',m,target,hp,[]);
   expect(q.players.ai.hero.statuses.bloodMark).toBe(0);
   hp=applyDamage(q,'player',m.instanceId,m.cardId,target,2,[]);
   applyOnDamageStatuses(q,'player',m,target,hp,[]);
   expect(q.players.ai.hero.statuses.bloodMark).toBe(2);
   expect(p.hero.hp).toBe(s.players.player.hero.hp);
 });
});
