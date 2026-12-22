import { describe,it,expect } from 'vitest';
import { getCardDef } from '../cardRegistry';
import { createCardPractice } from '../cardPractice';
import { dispatchAction } from '../reducer';
import { applyDamage, placeMinionInSlot, resolveDeaths, resolveEffects, startTurn, cleanupEndOfTurn, triggerOwnerTurnEndCreatureEffects } from '../effects';
import { getEffectiveCreatureStats } from '../positioning';
import { canActivateAbility, canCastSoulHarvest, getTargetRejectionReason } from '../validation';
import type { GameState,PlayerId,TargetRef } from '../types';
const def=(n:number)=>getCardDef('black-v2-'+String(n).padStart(3,'0'));
const sk='dec12-black-002';
const setup=(n:number)=>{
 const d=def(n),s=createCardPractice(d.id,51)!;const p=s.players.player;
 p.board.fill(null);s.players.ai.board.fill(null);p.manaPool.BLACK=40;p.maxManaPool.BLACK=40;p.hand=[{cardId:d.id,instanceId:'cast'}];p.graveyard=[];
 return {s,p,d,play:(target?:TargetRef)=>dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'cast',...(d.type==='CREATURE'?{slotIndex:3}:{}),...(target?{target}:{})}).state};
};
const place=(s:GameState,side:PlayerId,id:string,slot:number,instanceId:string=id)=>placeMinionInSlot(s,side,getCardDef(id),instanceId,slot);
const ref=(id:string)=>({kind:'MINION' as const,instanceId:id});
describe('Black V2 vampire and token cards',()=>{
 it('105 harms all enemy creatures on ETB, drains marks on attacks even during day, and marks all on death',()=>{
   const {s,p,d,play}=setup(105);p.hero.hp=20;s.timeOfDay='DAY';
   const a=place(s,'ai','glo-grn-013',1,'a'),b=place(s,'ai','glo-grn-023',2,'b');a.health=a.maxHealth=7;b.health=b.maxHealth=7;a.armor=b.armor=0;
   const q=play();expect(q.players.ai.board[1]?.health).toBe(6);expect(q.players.ai.board[2]?.health).toBe(6);
   const m=q.players.player.board[3]!;
   expect(getEffectiveCreatureStats(q,m).keywords).not.toContain('FLYING');
   q.combat={attackingPlayer:'player',defendingPlayer:'ai',attackers:[m.instanceId],blockers:{},blockedSnapshot:{},priorityPlayer:'player',tricksPassedBy:[]};
   q.players.ai.board[1]!.statuses.bloodMark=3;q.players.ai.board[1]!.armor=2;
   applyDamage(q,'player',m.instanceId,d.id,ref('a'),2,[],{combatAttack:true});
   expect(q.players.ai.board[1]!.statuses.bloodMark).toBe(3);
   applyDamage(q,'player',m.instanceId,d.id,ref('a'),1,[],{combatAttack:true});
   expect(q.players.ai.board[1]!.statuses.bloodMark).toBe(0);expect(q.players.player.hero.hp).toBe(23);
   q.timeOfDay='NIGHT';expect(getEffectiveCreatureStats(q,m).keywords).toContain('FLYING');
   resolveDeaths(q,[],new Set([m.instanceId]));expect(q.players.ai.board[1]?.statuses.bloodMark).toBe(1);expect(q.players.ai.board[2]?.statuses.bloodMark).toBe(1);
 });
 it('105 sunlight damages self once at owner turn start and not at night',()=>{
   const {s,d,p,play}=setup(105);const q=play();q.timeOfDay='DAY';const m=q.players.player.board[3]!;
   m.armor=0;resolveEffects(q,'player',d,m.instanceId,undefined,[],0,d.ownerTurnStartEffects);expect(m.health).toBe(5);
   q.timeOfDay='NIGHT';resolveEffects(q,'player',d,m.instanceId,undefined,[],0,d.ownerTurnStartEffects);expect(m.health).toBe(5);
   expect(p.board[3]).toBeNull();
 });
 it('106 destroys only a chosen friendly non-Legendary and splits actual HP among surviving vampires at night',()=>{
   const {s,p,play}=setup(106);p.hero.hp=25;
   const victim=place(s,'player','glo-grn-013',0,'victim');victim.health=5;
   const other=place(s,'player',def(105).id,1,'vampire');other.health=2;
   const q=play(),m=q.players.player.board[3]!;m.health=2;m.summoningSickness=false;
   q.timeOfDay='DAY';expect(canActivateAbility(q,'player','MINION',m.instanceId,'vampire-feast').valid).toBe(false);
   q.timeOfDay='NIGHT';const r=dispatchAction(q,{type:'ACTIVATE_ABILITY',sourceKind:'MINION',playerId:'player',instanceId:m.instanceId,abilityId:'vampire-feast',target:ref('victim')}).state;
   expect(r.players.player.board[0]).toBeNull();expect(r.players.player.hero.hp).toBe(25);
   expect(r.players.player.board[1]).toMatchObject({health:5,maxHealth:7});
   expect(r.players.player.board[3]).toMatchObject({health:5,maxHealth:8,tapped:true});
 });
 it('116 targets Epic in day, Rare or Epic by night and grants only next owner-turn temporary mana',()=>{
   const {s,p,d,play}=setup(116);
   place(s,'player','ccr-black-058',0,'rare');place(s,'player','dec12-black-027',1,'epic');
   s.timeOfDay='DAY';expect(getTargetRejectionReason(s,'player',d,ref('rare'))).not.toBeNull();expect(getTargetRejectionReason(s,'player',d,ref('epic'))).toBeNull();
   s.timeOfDay='NIGHT';expect(getTargetRejectionReason(s,'player',d,ref('rare'))).toBeNull();
   const q=play(ref('rare'));expect(q.players.player.manaPool.BLACK).toBe(36);expect(q.players.player.board[0]).toBeNull();
   q.players.player.manaPool.BLACK=0;q.players.player.maxManaPool.BLACK=5;
   q.activePlayer='ai';startTurn(q,'ai',[]);expect(q.players.player.blackManaNextTurn).toBe(3);
   q.activePlayer='player';startTurn(q,'player',[]);expect(q.players.player.edenTemporaryMana?.BLACK).toBe(3);expect(q.players.player.blackManaNextTurn??0).toBe(0);
   const before=q.players.player.manaPool.BLACK;cleanupEndOfTurn(q,[],'player');expect(q.players.player.manaPool.BLACK).toBe(before-3);
   expect(p.manaPool.BLACK).toBe(40);
 });
 it('122 places four zombies on the opponent first then fills any shortage on the caster',()=>{
   const {s,play}=setup(122);
   for(let i=0;i<5;i++)place(s,'ai',sk,i,'enemy'+i);
   const q=play();
   expect(q.players.ai.board.filter(m=>m?.cardId===def(131).id)).toHaveLength(2);
   expect(q.players.player.board.filter(m=>m?.cardId===def(131).id)).toHaveLength(2);
 });
 it('123 summons exactly four seeded vampire pets when space allows',()=>{
   const {play}=setup(123);const a=play(),b=play();
   const ids=a.players.player.board.filter(Boolean).map(m=>m!.cardId);
   expect(ids).toEqual(b.players.player.board.filter(Boolean).map(m=>m!.cardId));
   expect(ids).toHaveLength(4);
   expect(ids.every(id=>['ccr-black-062','ccr-black-019','ex-black-004',def(107).id,def(132).id,def(133).id].includes(id))).toBe(true);
 });
 it('133 summons three red leeches on death; token stats & collectibility are correct',()=>{
   const {s,p}=setup(123);const m=place(s,'player',def(133).id,0,'swarm');resolveDeaths(s,[],new Set([m.instanceId]));
   expect(p.board.filter(m=>m?.cardId===def(134).id)).toHaveLength(3);
   for(const [n,atk,hp] of [[131,4,1],[132,3,3],[133,3,3],[134,1,1],[158,2,2]])expect(def(n)).toMatchObject({collectible:false,cost:0,attack:atk,health:hp});
 });
 it('158 heals the hero by current effective ATK when it dies, without repeated drain',()=>{
   const {s,p}=setup(123);p.hero.hp=15;
   const m=place(s,'player',def(158).id,0,'blood-form');m.attack=6;
   resolveDeaths(s,[],new Set([m.instanceId]));expect(p.hero.hp).toBe(21);
 });
 it('132 pays 2 HP at its own end turn only, skips when payment would be lethal',()=>{
   const {s,p}=setup(123);p.hero.hp=5;p.hero.armor=9;
   place(s,'player',def(132).id,0,'experiment');
   triggerOwnerTurnEndCreatureEffects(s,'ai',[],new Set());
   expect(p.hero.hp).toBe(5);
   triggerOwnerTurnEndCreatureEffects(s,'player',[],new Set());
   expect(p.hero.hp).toBe(3);expect(p.hero.armor).toBe(9);
   p.hero.hp=2;triggerOwnerTurnEndCreatureEffects(s,'player',[],new Set());expect(p.hero.hp).toBe(2);
 });
 it('120 summons up to four Skeletons, distributes missing-summon buffs, and never draws',()=>{
   const {s,p}=setup(123);const id='dec12-black-022';
   p.hand=[{cardId:id,instanceId:'spell'}];p.deck=[{cardId:sk,instanceId:'draw'}];
   for(let i=0;i<6;i++)place(s,'player',sk,i,'ally'+i);
   const q=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'spell',target:ref('ally0')}).state;
   expect(q.players.player.manaPool.BLACK).toBe(34);expect(q.players.player.board.filter(Boolean)).toHaveLength(7);
   expect(q.players.player.hand).toHaveLength(0);expect(q.players.player.deck).toHaveLength(1);
   const total=q.players.player.board.reduce((sum,m)=>sum+(m?getEffectiveCreatureStats(q,m).attack:0),0);
   expect(total).toBe(9);
 });
 it('101 has no Lifelink and its Soul Harvest 12 resolves four Skeletons from grave without recasting the Lady',()=>{
   const {s,p}=setup(123);const id='dec12-black-027';const d=getCardDef(id);
   expect(d.keywords).not.toContain('LIFELINK');
   p.graveyard=[{cardId:id,instanceId:'lady-grave',soulHarvestSouls:11}];
   expect(canCastSoulHarvest(s,'player','lady-grave')).toBe(false);
   p.graveyard[0].soulHarvestSouls=12;
   const q=dispatchAction(s,{type:'CAST_SOUL_HARVEST',playerId:'player',instanceId:'lady-grave'}).state;
   expect(q.players.player.board.filter(m=>m?.cardId===sk)).toHaveLength(4);
   expect(q.players.player.board.some(m=>m?.cardId===id)).toBe(false);
   expect(q.players.player.graveyard.some(c=>c.instanceId==='lady-grave')).toBe(false);
   expect(q.players.player.manaPool.BLACK).toBe(40);
 });

});
