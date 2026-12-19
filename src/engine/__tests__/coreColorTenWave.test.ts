import {describe,expect,it} from 'vitest';
import {createCardPractice} from '../cardPractice';
import {getCardDef} from '../cardRegistry';
import {dispatchAction} from '../reducer';
import {canActivateAbility,canPlayCard} from '../validation';
import {cleanupEndOfTurn,spendPlayerMana,startTurn,bounceCreature} from '../effects';
import {planSpellShowcase} from '@/vfx/spellShowcase';
import type {GameEvent} from '../events';
import type {GameState,TargetRef} from '../types';

const id = (s:string)=>'ccr-'+s;
const ids=['yellow-026','yellow-030','yellow-033','green-024','green-031','green-032','green-036','green-037','green-038','blue-019'].map(id);
const target=(instanceId:string):TargetRef=>({kind:'MINION',instanceId});
function base(cardId:string) {
 const s=createCardPractice(cardId,42)!;
 const p=s.players.player;
 const c=p.hand.find(c=>c.cardId===cardId)!;
 const f=p.board.find(m=>m!==null)!;
 const enemy=s.players.ai.board.find(m=>m!==null)!;
 const a={type:'PLAY_CARD',playerId:'player',instanceId:c.instanceId} as const;
 return {s,p,c,f,enemy,cast:(t?:TargetRef)=>dispatchAction(s,{...a,target:t})};
}
describe('Ten-card Web core-set slice',()=>{
 it('Quick Guard is restricted to an Instant priority window and gives only the hero 3 armor',()=>{
  const {s,p,c,cast}=base(id('yellow-026'));
  const legal=s.turnStep; s.turnStep='MAIN_1';
  expect(canPlayCard(s,'player',c.instanceId).valid).toBe(false);
  s.turnStep=legal;s.combat!.priorityPlayer='ai';
  expect(canPlayCard(s,'player',c.instanceId).valid).toBe(false);
  s.combat!.priorityPlayer='player';
  const res=cast();
  expect(res.state.players.player.hero.armor).toBe(p.hero.armor+3);
  expect(res.state.players.player.manaPool.YELLOW).toBe(p.manaPool.YELLOW-1);
  expect(res.state.players.ai.hero.armor).toBe(s.players.ai.hero.armor);
 });
 it('Bow grants Reach only to a friendly creature and preserves it after end turn',()=>{
  const {s,f,enemy,c,cast}=base(id('yellow-030'));
  expect(()=>cast(target(enemy.instanceId))).toThrow();
  const res=cast(target(f.instanceId));
  const next=dispatchAction(res.state,{type:'END_TURN',playerId:'player'}).state;
  expect(next.players.player.board[f.slotIndex]?.keywords).toContain('REACH');
  expect(next.players.player.board[f.slotIndex]?.tempKeywords).not.toContain('REACH');
  expect(res.state.players.player.manaPool.YELLOW).toBe(s.players.player.manaPool.YELLOW-1);
  expect(c.cardId).toBe(id('yellow-030'));
 });
 it('Banner permanently increases each allied creature only',()=>{
  const {s,p,cast}=base(id('yellow-033'));
  const res=cast();const n=dispatchAction(res.state,{type:'END_TURN',playerId:'player'}).state;
  for(const m of p.board.filter(m=>m!==null))expect(n.players.player.board[m.slotIndex]).toMatchObject({attack:m.attack+1,maxHealth:m.maxHealth+1,tempAttackBonus:0,tempHealthBonus:0});
  for(const m of s.players.ai.board.filter(m=>m!==null))expect(n.players.ai.board[m.slotIndex]).toMatchObject({attack:m.attack,maxHealth:m.maxHealth});
  expect(res.state.players.player.manaPool.YELLOW).toBe(p.manaPool.YELLOW-3);
 });
 it('Wild Gaur enters as 3/4 with no hidden ability and costs four green',()=>{
  const {p,c,cast}=base(id('green-024'));
  const r=cast(),own=r.state.players.player;
  expect(own.manaPool.GREEN).toBe(p.manaPool.GREEN-4);
  expect(own.board.find(m=>m?.instanceId===c.instanceId)).toMatchObject({attack:3,health:4,keywords:[]});
  expect(r.events.some(e=>e.type==='BATTLECRY_TRIGGERED')).toBe(false);
 });
 it.each([['green-031',0,2,1],['green-032',1,1,2]])('%s applies exact temporary gains and expires',(row,a,h,cost)=>{
  const {f,p,cast}=base(id(row));
  const r=cast(target(f.instanceId));
  expect(r.state.players.player.board[f.slotIndex]).toMatchObject({attack:f.attack+a,maxHealth:f.maxHealth+h,tempAttackBonus:a,tempHealthBonus:h});
  expect(r.state.players.player.manaPool.GREEN).toBe(p.manaPool.GREEN-cost);
  const end=dispatchAction(r.state,{type:'END_TURN',playerId:'player'});
  expect(end.state.players.player.board[f.slotIndex]).toMatchObject({attack:f.attack,maxHealth:f.maxHealth});
 });
 it('land harvest gains 2 Fertilizer without adding or spending mana',()=>{
  const {p,cast}=base(id('green-036'));
  const out=cast(),x=out.state.players.player;
  const grants=out.events.flatMap(e=>e.type==='RESOURCE_GAINED'&&e.color==='GREEN'?[e.amount]:[]);
  // The authored +2 is separate from the normal +1 resource when a spell enters the graveyard.
  expect(grants).toEqual([2,1]);
  expect(x.resources.GREEN).toBe(p.resources.GREEN+3);
  expect(x.manaPool).toEqual(p.manaPool);
 });
 it('enchanted fruit spends two mana, and increases only maximum green mana by one',()=>{
  const {p,cast}=base(id('green-037'));
  const x=cast().state.players.player;
  expect(x.maxManaPool.GREEN).toBe(p.maxManaPool.GREEN+1);
  expect(x.manaPool.GREEN).toBe(p.manaPool.GREEN-2);
 });
 it('natural fruit caps at max and removes only unused restored green mana at turn end',()=>{
  const {p,cast}=base(id('green-038'));
  p.manaPool.GREEN=p.maxManaPool.GREEN-1;
  const r=cast(), x=r.state.players.player;
  expect(x.manaPool.GREEN).toBe(p.maxManaPool.GREEN);
  expect(x.edenTemporaryMana?.GREEN).toBe(1);
  expect(x.maxManaPool.GREEN).toBe(p.maxManaPool.GREEN);
  const spent:GameEvent[]=[];
  spendPlayerMana(r.state,'player',{colored:{GREEN:1},generic:0},0,spent);
  const remaining=x.manaPool.GREEN;
  cleanupEndOfTurn(r.state,spent,'player');
  expect(x.manaPool.GREEN).toBe(remaining);
  expect(x.edenTemporaryMana).toBeUndefined();
  const untouched=cast().state, a=untouched.players.player;
  cleanupEndOfTurn(untouched,[],'player');
  expect(a.manaPool.GREEN).toBe(p.manaPool.GREEN);
 });
 it('Harbor Fisher draws for two water resources, once per turn and three times per instance',()=>{
  const {c,cast}=base(id('blue-019'));let s=cast().state;
  const b={type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'MINION',instanceId:c.instanceId,abilityId:'harbor-fishing'} as const;
  const play=(g:GameState)=>dispatchAction(g,b);
  const can=(g:GameState)=>canActivateAbility(g,'player','MINION',c.instanceId,b.abilityId);
  const events:GameEvent[]=[];
  for(let j=0;j<3;j++) {
   const p=s.players.player; const water=p.resources.BLUE, hand=p.hand.length;
   expect(can(s).valid).toBe(true);
   const out=play(s),x=out.state.players.player;
   expect(x.resources.BLUE).toBe(water-2);
   expect(x.hand).toHaveLength(hand+1);
   expect(x.board.find(m=>m?.instanceId===c.instanceId)?.activatedUseCount).toBe(j+1);
   expect(can(out.state).valid).toBe(false);
   s=out.state; s.turnNumber++;
   startTurn(s,'player',events);
   s=dispatchAction(s,{type:'PICK_TURN_MANA',playerId:'player',color:'BLUE'}).state;
  }
  expect(can(s).reason).toContain('per-card limit');
  bounceCreature(s,c.instanceId,events);
  expect(s.players.player.hand.find(m=>m.instanceId===c.instanceId)?.activatedUseCount).toBe(3);
  s=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:c.instanceId}).state;
  expect(can(s).valid).toBe(false);
 });
 it.each(ids.filter(i=>getCardDef(i).type!=='CREATURE'))('%s has a cast cue from real gameplay events',(cardId)=>{
  const {f,cast}=base(cardId);
  const r=cast(getCardDef(cardId).targetRequirement==='FRIENDLY_MINION'?target(f.instanceId):undefined);
  const castEvent=r.events.find(e=>e.type==='SPELL_CAST')!;
  expect(!!castEvent).toBe(true);
  const at={x:250,y:600};
  const cues=planSpellShowcase(getCardDef(cardId),castEvent,{hero:()=>at,board:()=>({...at,width:510}),target:()=>at},r.events);
  expect(cues.length).toBeGreaterThan(0);
 });
});
