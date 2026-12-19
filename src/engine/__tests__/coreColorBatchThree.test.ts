import {describe,expect,it} from 'vitest';
import {createCardPractice} from '../cardPractice';
import {getCardDef} from '../cardRegistry';
import {dispatchAction} from '../reducer';
import {cleanupEndOfTurn,placeMinionInSlot,startTurn} from '../effects';
import type {GameEvent} from '../events';
import type {GameState,PlayerId,TargetRef} from '../types';
import {planSpellShowcase} from '@/vfx/spellShowcase';

const id=(k:string)=>'ccr-'+k;
const minion=(instanceId:string):TargetRef=>({kind:'MINION',instanceId});
function setup(k:string){
 const card=id(k), s=createCardPractice(card,42)!,p=s.players.player, foe=s.players.ai;
 const inst=p.hand.find(c=>c.cardId===card)!;
 const cast=(target?:TargetRef,castMode?:string)=>dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:inst.instanceId,target,castMode});
 return {card,s,p,foe,inst,cast};
}
function begin(s:GameState,side:PlayerId){
 s.activePlayer=side;
 s.turnNumber+=1;
 const events:GameEvent[]=[];
 startTurn(s,side,events);
 return events;
}
describe('Third ten-card Web batch',()=>{
 it.each(['poison','bleeding'] as const)('first aid heals exactly two and removes only the selected %s',which=>{
  const {s,p,cast,foe}=setup('yellow-027'),f=p.board.find(m=>m!==null)!;
  const enemy=foe.board.find(m=>m!==null)!;
  f.maxHealth=8;f.health=3;f.statuses.poison=2;f.statuses.bleeding=2;
  expect(()=>cast(minion(enemy.instanceId),which)).toThrow();
  const r=cast(minion(f.instanceId),which), x=r.state.players.player.board[f.slotIndex]!;
  expect(x.health).toBe(5);
  expect(x.statuses[which]).toBe(0);
  expect(x.statuses[which==='poison'?'bleeding':'poison']).toBe(2);
  expect(r.state.players.player.manaPool.YELLOW).toBe(s.players.player.manaPool.YELLOW-1);
 });
 it('field medics enter as a 2/3 with Wear and create the exact first-aid crate',()=>{
  const {p,inst,cast}=setup('yellow-059');
  const r=cast(),own=r.state.players.player;
  expect(own.board.find(m=>m?.instanceId===inst.instanceId)).toMatchObject({attack:2,health:3,combatWear:{attackDelta:0,healthDelta:-1}});
  expect(own.hand.filter(c=>c.cardId===id('yellow-027'))).toHaveLength(1);
  expect(own.manaPool.YELLOW).toBe(p.manaPool.YELLOW-3);
 });
 it('covering volley hits all enemy creatures once without hitting allied creatures or a hero',()=>{
  const {s,p,foe,cast}=setup('yellow-075');
  for(const m of foe.board.filter(m=>m!==null)){m.health=m.maxHealth=4;m.armor=0;}
  const r=cast(),hits=r.events.flatMap(e=>e.type==='DAMAGE_DEALT'?[e]:[]);
  expect(hits).toHaveLength(foe.board.filter(Boolean).length);
  expect(hits.every(e=>e.amount===1&&e.target.kind==='MINION'&&foe.board.some(m=>m?.instanceId===(e.target as {instanceId:string}).instanceId))).toBe(true);
  expect(r.state.players.player.hero.hp).toBe(p.hero.hp);
  expect(r.state.players.ai.hero.hp).toBe(s.players.ai.hero.hp);
 });
 it('retreat returns the same friendly card to hand and will not target an enemy',()=>{
  const {p,foe,cast}=setup('yellow-076');
  const friend=p.board.find(m=>m!==null)!;
  expect(()=>cast(minion(foe.board.find(m=>m!==null)!.instanceId))).toThrow();
  const r=cast(minion(friend.instanceId)),own=r.state.players.player;
  expect(own.board[friend.slotIndex]).toBeNull();
  expect(own.hand.some(c=>c.instanceId===friend.instanceId)).toBe(true);
  expect(own.graveyard.some(c=>c.instanceId===friend.instanceId)).toBe(false);
 });
 it('taproot increases max permanently but its bonus current mana waits until the next owner turn and expires',()=>{
  const {p,cast}=setup('green-075');
  const r=cast(),own=r.state.players.player;
  expect(own.maxManaPool.GREEN).toBe(p.maxManaPool.GREEN+1);
  expect(own.manaPool.GREEN).toBe(p.manaPool.GREEN-3);
  begin(r.state,'ai');
  expect(own.edenTemporaryMana?.GREEN??0).toBe(0);
  begin(r.state,'player');
  const owner=r.state.players.player;
  expect(owner.edenTemporaryMana?.GREEN).toBe(1);
  const old=owner.manaPool.GREEN;
  cleanupEndOfTurn(r.state,[],'player');
  expect(owner.manaPool.GREEN).toBe(old-1);
  expect(owner.edenTemporaryMana).toBeUndefined();
 });
 it('monsoon heals on exactly four owner starts, not on either immediate cast or opponent starts',()=>{
  const {p,cast}=setup('green-079');p.hero.hp=20;
  const {state}=cast();expect(state.players.player.hero.hp).toBe(20);
  for(let i=0;i<5;i++){
   const hp=state.players.player.hero.hp;
   expect(begin(state,'ai').some(e=>e.type==='HEALING_DONE')).toBe(false);
   expect(state.players.player.hero.hp).toBe(hp);
   const events=begin(state,'player');
   expect(state.players.player.hero.hp).toBe(hp+(i<4?2:0));
   expect(events.filter(e=>e.type==='HEALING_DONE')).toHaveLength(i<4?1:0);
  }
 });
 it('nest summons three real 0/2 Hydra Eggs and does not duplicate their definition',()=>{
  const {p,cast}=setup('green-080');p.board.fill(null);
  const r=cast(),eggs=r.state.players.player.board.filter(c=>c?.cardId==='dec11-grn-hydra-egg');
  expect(eggs).toHaveLength(3);
  expect(eggs.every(e=>e?.attack===0&&e?.health===2)).toBe(true);
 });
 it('arrows hit exactly two different frozen foes and exclude unfrozen foes',()=>{
  const {s,foe,cast,card}=setup('blue-083');foe.board.fill(null);
  const ids=['a','b','c','warm'];
  ids.forEach((name,i)=>{const m=placeMinionInSlot(s,'ai',getCardDef('dawn_squire'),name,i);m.health=m.maxHealth=6;m.armor=0;if(i<3)m.statuses.freeze=1;});
  const r=cast();
  const hits=r.events.flatMap(e=>e.type==='DAMAGE_DEALT'&&e.sourceCardId===card&&e.target.kind==='MINION'?[e.target.instanceId]:[]);
  expect(hits).toHaveLength(2);expect(new Set(hits).size).toBe(2);expect(hits).not.toContain('warm');
  expect(r.state.players.ai.board[3]?.health).toBe(6);
  const ce=r.events.find(e=>e.type==='SPELL_CAST')!;
  const marks=ids.map((instanceId,i)=>({instanceId,at:{x:300+i*120,y:180}}));
  const from={x:600,y:510};
  const cues=planSpellShowcase(getCardDef(card),ce,{hero:()=>from,board:()=>null,
   target:t=>t.kind==='MINION'?marks.find(m=>m.instanceId===t.instanceId)?.at??null:null},r.events);
  expect(cues.map(c=>c.at)).toEqual(hits.map(instanceId=>marks.find(m=>m.instanceId===instanceId)!.at));
  expect(cues.every(c=>c.kind==='bolt'&&c.motif==='frost')).toBe(true);

 });
 it('cargo ship is 2/15 and pays its tap for exactly three resources of one other color',()=>{
  const {inst,cast}=setup('blue-113');const out=cast(),s=out.state;
  const m=s.players.player.board.find(c=>c?.instanceId===inst.instanceId)!;
  expect(m).toMatchObject({attack:2,health:15});
  m.summoningSickness=false;
  const ability={type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'MINION',instanceId:inst.instanceId,abilityId:'far-seas-cargo'} as const;
  const r=dispatchAction(s,ability);
  const gains=r.events.flatMap(e=>e.type==='RESOURCE_GAINED'?[[e.color,e.amount]]:[]);
  expect(gains).toHaveLength(1);expect(gains[0][0]).not.toBe('BLUE');expect(gains[0][1]).toBe(3);
  expect(r.state.players.player.board.find(c=>c?.instanceId===inst.instanceId)?.tapped).toBe(true);
  expect(()=>dispatchAction(r.state,ability)).toThrow();
 });
 it('fatal feint pays six HP through armor, rejects cost six or greater, and can destroy a legal printed cost target',()=>{
  const {s,p,foe,cast}=setup('black-072');foe.board.fill(null);p.hero.armor=10;
  const low=placeMinionInSlot(s,'ai',getCardDef(id('blue-025')),'low',0);
  const high=placeMinionInSlot(s,'ai',getCardDef(id('blue-113')),'high',1);
  expect(()=>cast(minion(high.instanceId))).toThrow();
  const r=cast(minion(low.instanceId));
  expect(r.state.players.player.hero).toMatchObject({hp:p.hero.hp-6,armor:10});
  expect(r.state.players.ai.board[0]).toBeNull();
  expect(r.state.players.ai.board[1]?.instanceId).toBe(high.instanceId);
 });
 it.each(['yellow-027','yellow-075','yellow-076','green-075','green-079','green-080','blue-083','black-072'])('%s produces a cue from a real spell event',k=>{
  const {card,p,foe,cast}=setup(k);
  const d=getCardDef(card);
  const t=d.targetRequirement==='FRIENDLY_MINION'?minion(p.board.find(m=>m!==null)!.instanceId):
     d.targetRequirement==='ANY_MINION'?minion(foe.board.find(m=>m!==null)!.instanceId):undefined;
  const r=cast(t,k==='yellow-027'?'poison':undefined);
  const ce=r.events.find(e=>e.type==='SPELL_CAST')!;
  const at={x:440,y:380};
  expect(planSpellShowcase(d,ce,{hero:()=>at,deck:()=>at,draw:()=>at,target:()=>at,board:()=>({...at,width:420})},r.events).length).toBeGreaterThan(0);
 });
});
