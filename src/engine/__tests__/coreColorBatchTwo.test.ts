import {describe,expect,it} from 'vitest';
import {createCardPractice} from '../cardPractice';
import {getCardDef} from '../cardRegistry';
import {dispatchAction} from '../reducer';
import {placeMinionInSlot} from '../effects';
import {resolveCombatWear} from '../status';
import type {TargetRef} from '../types';
import type {GameEvent} from '../events';
import {planSpellShowcase} from '@/vfx/spellShowcase';

const suffix=['yellow-032','yellow-045','yellow-046','yellow-077','green-033','green-034','blue-045','blue-082','black-030','black-035'];
const id=(k:string)=>'ccr-'+k;
const minion=(instanceId:string):TargetRef=>({kind:'MINION',instanceId});
function fixture(k:string){
 const card=id(k),s=createCardPractice(card,42)!;
 const p=s.players.player,inst=p.hand.find(c=>c.cardId===card)!;
 const cast=(t?:TargetRef)=>dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:inst.instanceId,target:t});
 return {card,s,p,inst,cast};
}
describe('Second ten-card Web batch',()=>{
 it('flank interception rejects center and gives +2/+2 permanently at a flank',()=>{
  const {s,cast,p}=fixture('yellow-032');p.board.fill(null);
  const flank=placeMinionInSlot(s,'player',getCardDef('dawn_squire'),'flank',0);
  const center=placeMinionInSlot(s,'player',getCardDef('dawn_squire'),'center',3);
  expect(()=>cast(minion(center.instanceId))).toThrow();
  const out=cast(minion(flank.instanceId));
  const end=dispatchAction(out.state,{type:'END_TURN',playerId:'player'}).state;
  expect(end.players.player.board[0]).toMatchObject({attack:flank.attack+2,maxHealth:flank.maxHealth+2});
  expect(end.players.player.board[3]).toMatchObject({attack:center.attack,maxHealth:center.maxHealth});
 });
 it.each([['yellow-045','FIRST_STRIKE'],['yellow-046','VIGILANCE']])('%s has the correct keyword and loses one attack from Wear',(row,key)=>{
  const {p,inst,cast}=fixture(row);const out=cast(),own=out.state.players.player;
  const unit=own.board.find(m=>m?.instanceId===inst.instanceId)!;
  expect(unit).toMatchObject({attack:3,health:2,combatWear:{attackDelta:-1,healthDelta:0}});
  expect(unit.keywords).toContain(key);
  expect(own.manaPool.YELLOW).toBe(p.manaPool.YELLOW-2);
  const events:GameEvent[]=[];
  resolveCombatWear(out.state,unit,'ATTACK',events);
  expect(unit.attack).toBe(2);
  expect(unit.health).toBe(2);
  expect(events.some(e=>e.type==='COMBAT_WEAR_APPLIED')).toBe(true);
 });
 it('gold crate grants one maximum yellow mana but does not refill it',()=>{
  const {p,cast}=fixture('yellow-077');
  const own=cast().state.players.player;
  expect(own.maxManaPool.YELLOW).toBe(p.maxManaPool.YELLOW+1);
  expect(own.manaPool.YELLOW).toBe(p.manaPool.YELLOW-3);
 });
 it('frenzied pack only gives friendly creatures one temporary attack',()=>{
  const {s,p,cast}=fixture('green-033');const out=cast();
  const end=dispatchAction(out.state,{type:'END_TURN',playerId:'player'}).state;
  for(const m of p.board.filter(m=>m!==null)){
   expect(out.state.players.player.board[m.slotIndex]).toMatchObject({attack:m.attack+1,health:m.health});
   expect(end.players.player.board[m.slotIndex]).toMatchObject({attack:m.attack,health:m.health});
  }
  for(const m of s.players.ai.board.filter(m=>m!==null))expect(out.state.players.ai.board[m.slotIndex]?.attack).toBe(m.attack);
 });
 it('vine snare destroys only an enemy with printed cost at most two',()=>{
  const {s,cast}=fixture('green-034');s.players.ai.board.fill(null);
  const cheap=placeMinionInSlot(s,'ai',getCardDef(id('yellow-045')),'cheap',0);
  const costly=placeMinionInSlot(s,'ai',getCardDef(id('green-024')),'costly',3);
  expect(()=>cast(minion(costly.instanceId))).toThrow();
  const out=cast(minion(cheap.instanceId));
  expect(out.state.players.ai.board[0]).toBeNull();
  expect(out.state.players.ai.board[3]?.instanceId).toBe(costly.instanceId);
  expect(out.events.some(e=>e.type==='MINION_DIED'&&e.instanceId===cheap.instanceId)).toBe(true);
 });
 it.each([[14,1],[15,2],[16,2]])('great wave with max Blue %s draws exactly %s',(max,count)=>{
  const {p,cast}=fixture('blue-045');p.maxManaPool.BLUE=max;p.manaPool.BLUE=8;
  const out=cast();
  expect(out.events.filter(e=>e.type==='CARD_DRAWN')).toHaveLength(count);
  expect(out.state.players.player.manaPool.BLUE).toBe(5);
 });
 it('shatter removes Freeze then deals four damage without selecting a nonfrozen foe',()=>{
  const {s,cast}=fixture('blue-082');s.players.ai.board.fill(null);
  const a=placeMinionInSlot(s,'ai',getCardDef(id('green-024')),'cold',0);a.statuses.freeze=1;a.health=a.maxHealth=7;a.armor=0;
  const b=placeMinionInSlot(s,'ai',getCardDef(id('green-024')),'warm',3);
  expect(()=>cast(minion(b.instanceId))).toThrow();
  const out=cast(minion(a.instanceId));
  expect(out.state.players.ai.board[0]).toMatchObject({health:3,statuses:{freeze:0}});
  expect(out.state.players.ai.board[3]?.health).toBe(b.health);
  const remove=out.events.findIndex(e=>e.type==='STATUS_REMOVED'&&e.status==='freeze');
  const hit=out.events.findIndex(e=>e.type==='DAMAGE_DEALT'&&e.target.kind==='MINION'&&e.target.instanceId===a.instanceId&&e.amount===4);
  expect(remove).toBeGreaterThanOrEqual(0);expect(hit).toBeGreaterThan(remove);
 });
 it('soul offering pays four actual hp and separately grants four cast resources',()=>{
  const {p,cast}=fixture('black-030');p.hero.armor=9;
  const r=cast();
  expect(r.state.players.player.hero).toMatchObject({hp:p.hero.hp-4,armor:9});
  expect(r.events.flatMap(e=>e.type==='RESOURCE_GAINED'&&e.color==='BLACK'?[e.amount]:[])).toEqual([4,1]);
 });
 it('skeleton coffins summon twice on initial cast and again with eight Souls; the spell stays exiled',()=>{
  const {p,inst,cast}=fixture('black-035');p.board.fill(null);
  const first=cast().state;
  const grave=first.players.player.graveyard.find(c=>c.instanceId===inst.instanceId)!;
  const count=(board:typeof p.board)=>board.filter(c=>c?.cardId==='dec12-black-002').length;
  expect(count(first.players.player.board)).toBe(2);
  const harvest={type:'CAST_SOUL_HARVEST',playerId:'player',instanceId:inst.instanceId} as const;
  grave.soulHarvestSouls=7;expect(()=>dispatchAction(first,harvest)).toThrow();
  grave.soulHarvestSouls=8;
  const r=dispatchAction(first,harvest);
  expect(count(r.state.players.player.board)).toBe(4);
  expect(r.state.players.player.graveyard.some(c=>c.instanceId===inst.instanceId)).toBe(false);
  expect(r.state.permanentExileCount).toBe(1);
 });
 it.each(suffix.filter(k=>!['yellow-045','yellow-046'].includes(k)))('%s routes a cue from its real gameplay cast',(k)=>{
  const {card,s,cast}=fixture(k),d=getCardDef(card);
  let t:TargetRef|undefined;
  if(k==='yellow-032'){
   s.players.player.board[0]=null;
   t=minion(placeMinionInSlot(s,'player',getCardDef('dawn_squire'),'vfx-flank',0).instanceId);
  }else if(k==='green-034'||k==='blue-082'){
   s.players.ai.board[0]=null;
   const unit=placeMinionInSlot(s,'ai',getCardDef('dawn_squire'),'vfx-foe',0);
   if(k==='blue-082'){unit.statuses.freeze=1;}
   t=minion(unit.instanceId);
  }
  const r=cast(t);const event=r.events.find(e=>e.type==='SPELL_CAST')!;
  expect(!!event).toBe(true);
  const p={x:150,y:300};
  expect(planSpellShowcase(d,event,{hero:()=>p,deck:()=>p,draw:()=>p,target:()=>p,board:()=>({...p,width:300})},r.events).length).toBeGreaterThan(0);
 });
});
