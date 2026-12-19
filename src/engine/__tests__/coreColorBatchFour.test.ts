import {describe,expect,it} from 'vitest';
import {createCardPractice} from '../cardPractice';
import {getCardDef} from '../cardRegistry';
import {dispatchAction} from '../reducer';
import {cleanupEndOfTurn,placeMinionInSlot,startTurn} from '../effects';
import {planSpellShowcase} from '@/vfx/spellShowcase';
import type {GameEvent} from '../events';
import type {GameState,PlayerId,TargetRef} from '../types';

function play(s:GameState,id:string,target?:TargetRef){
 const inst=s.players.player.hand.find(c=>c.cardId===id)!;
 return dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:inst.instanceId,target});
}
const setup=(key:string)=>{
 const id='ccr-'+key,s=createCardPractice(id,42)!;
 return {id,s,p:s.players.player,foe:s.players.ai,cast:(target?:TargetRef)=>play(s,id,target)};
};
function begin(s:GameState,side:PlayerId) {
 s.activePlayer=side;s.turnNumber++;
 const events:GameEvent[]=[];
 startTurn(s,side,events);
 return events;
}
const ske='dec12-black-002';
describe('Fourth ten-card Web batch',()=>{
 it('supplies immediately and exactly three future own starts',()=>{
  const {p,cast,id}=setup('yellow-035');const {state,events}=cast();
  expect(state.players.player.resources.YELLOW-p.resources.YELLOW).toBe(3);
  const amount=(all:GameEvent[])=>all.reduce((n,e)=>n+(e.type==='RESOURCE_GAINED'&&e.sourceCardId===id&&e.amount===2?e.amount:0),0);
  expect(amount(events)).toBe(2);
  for (let i=0;i<4;i++){
   expect(amount(begin(state,'ai'))).toBe(0);
   expect(amount(begin(state,'player'))).toBe(i<3?2:0);
  }
 });
 it('hospital counts allies full after healing, never counts enemy creatures',()=>{
  const {s,p,foe,cast}=setup('yellow-102');
  p.board.fill(null);foe.board.fill(null);
  [10,6,2].forEach((hp,i)=>{
   const m=placeMinionInSlot(s,'player',getCardDef('dawn_squire'),'hospital-'+i,i);m.health=hp;m.maxHealth=10;
  });
  const enemy=placeMinionInSlot(s,'ai',getCardDef('dawn_squire'),'hospital-enemy',0);enemy.health=2;enemy.maxHealth=10;
  const {state}=cast();
  expect(state.players.player.board.slice(0,3).map(m=>m?.health)).toEqual([10,10,7]);
  expect(state.players.player.hero.armor-p.hero.armor).toBe(6);
  expect(state.players.ai.board[0]?.health).toBe(2);
 });
 it('calls actual 0/2 hare tokens and does not overfill',()=>{
  const {s,p,cast}=setup('green-042');p.board.fill(null);
  const result=cast().state.players.player.board.filter(m=>m?.cardId==='glo-grn-001');
  expect(result).toHaveLength(2);
  result.forEach(m=>expect(m).toMatchObject({attack:0,health:2,createdToken:true}));
  for(let i=0;i<6;i++)placeMinionInSlot(s,'player',getCardDef('dawn_squire'),'fill-'+i,i);
  expect(cast().state.players.player.board.filter(m=>m?.cardId==='glo-grn-001')).toHaveLength(1);
 });
 it('shuffles a real generation per copy of Forest Signal in own grave, not opposing grave',()=>{
  const {p,foe,cast}=setup('green-043');
  p.graveyard=[{cardId:'ccr-green-039',instanceId:'g1'},{cardId:'ccr-green-039',instanceId:'g2'}];
  foe.graveyard=[{cardId:'ccr-green-039',instanceId:'g3'}];
  const state=cast().state.players.player;
  const newOnes=state.deck.filter(c=>!p.deck.some(d=>d.instanceId===c.instanceId));
  expect(newOnes).toHaveLength(3);
  expect(newOnes.every(c=>['glo-pdf-tok-fruit','glo-tok-grn-boar-meat','dec13-green-007','red-rework-raw-meat'].includes(c.cardId))).toBe(true);
  expect(state.hiddenZoneEpoch).toBe((p.hiddenZoneEpoch??0)+1);
 });
 it('Natureheart refreshes without stacking and its temporary mana expires',()=>{
  const {p,cast,id}=setup('green-076');
  p.hand.push({cardId:id,instanceId:'repeat'});
  const s=play(cast().state,id).state;
  expect(s.players.player.scheduledBlueEffects).toHaveLength(1);
  for(let i=0;i<4;i++){
   begin(s,'ai');expect(s.players.player.edenTemporaryMana?.GREEN??0).toBe(0);
   begin(s,'player');
   const owner=s.players.player,old=owner.manaPool.GREEN;
   expect(owner.edenTemporaryMana?.GREEN??0).toBe(i<3?1:0);
   cleanupEndOfTurn(s,[],'player');
   expect(owner.manaPool.GREEN).toBe(old-(i<3?1:0));
  }
 });
 it('disciple moves the exact dancer, or yields nothing if none in deck',()=>{
  const {p,cast}=setup('blue-071');
  const dancer=p.deck.find(c=>c.cardId==='dec13-frost-014')!;
  const q=cast().state.players.player;
  expect(q.hand).toContainEqual(dancer);expect(q.deck).not.toContainEqual(dancer);
  p.deck=p.deck.filter(c=>c.cardId!=='dec13-frost-014');
  expect(cast().state.players.player.hand.some(c=>c.cardId==='dec13-frost-014')).toBe(false);
 });
 it('Icebound Blade accepts only allies and gains stats permanently despite the Freeze',()=>{
  const {p,foe,cast}=setup('blue-122');
  const f=p.board.find(m=>m!==null)!, e=foe.board.find(m=>m!==null)!;
  expect(()=>cast({kind:'MINION',instanceId:e.instanceId})).toThrow();
  const r=cast({kind:'MINION',instanceId:f.instanceId}).state;
  expect(r.players.player.board[f.slotIndex]).toMatchObject({attack:f.attack+4,health:f.health+4,maxHealth:f.maxHealth+4,statuses:{freeze:1}});
 });
 it.each([['blue-124','dec11-blue-046',10,'water'],['blue-125','dec13-frost-021',5,'frost']] as const)('%s makes its true blades, hits both boards and has matching visuals',(key,token,count,motif)=>{
  const {s,p,foe,cast,id}=setup(key);
  for(const m of [...p.board,...foe.board])if(m){m.health=5;m.maxHealth=5;m.armor=0;}
  const {state,events}=cast();
  expect(state.players.player.hand.filter(c=>c.cardId===token)).toHaveLength(count);
  for(const side of ['player','ai'] as const){
   expect(state.players[side].hero.hp).toBe(s.players[side].hero.hp);
   expect(state.players[side].board.filter(Boolean).every(m=>m?.health===4)).toBe(true);
  }
  const ce=events.find(e=>e.type==='SPELL_CAST')!;
  const cues=planSpellShowcase(getCardDef(id),ce,{hero:()=>null,target:()=>null,board:side=>({x:500,y:side==='player'?500:200,width:400})},events);
  expect(cues.map(c=>c.motif)).toEqual([motif,motif]);
 });
 it.each(['yellow-035','yellow-102','green-042','green-043','green-076','blue-122','black-082'])('%s has cast feedback at a usable anchor',key=>{
  const {id,p,cast}=setup(key), def=getCardDef(id);
  const target=def.targetRequirement==='FRIENDLY_MINION'?{kind:'MINION' as const,instanceId:p.board.find(Boolean)!.instanceId}:undefined;
  const {events}=cast(target), ce=events.find(e=>e.type==='SPELL_CAST')!;
  const at={x:380,y:400};
  const cues=planSpellShowcase(def,ce,{hero:()=>at,board:()=>({...at,width:420}),deck:()=>at,target:()=>at},events);
  expect(cues.length).toBeGreaterThan(0);
 });
 it('festival summons immediately and each of the next three owner turns',()=>{
  const {p,cast}=setup('black-082');p.board.fill(null);
  const {state}=cast();
  const n=()=>state.players.player.board.filter(m=>m?.cardId===ske).length;
  expect(n()).toBe(1);
  for(let i=0;i<4;i++){begin(state,'ai');expect(n()).toBe(Math.min(4,i+1));begin(state,'player');expect(n()).toBe(Math.min(4,i+2));}
 });
 it('festival buffs only a real friendly skeleton when all slots are taken; no skeleton means no buff',()=>{
  const {s,p,cast}=setup('black-082');p.board.fill(null);
  for(let i=0;i<7;i++)placeMinionInSlot(s,'player',getCardDef('dawn_squire'),'fill-'+i,i);
  expect(cast().state.players.player.board.map(m=>m?.attack)).toEqual(p.board.map(m=>m?.attack));
  p.board[3]=null;
  const skeleton=placeMinionInSlot(s,'player',getCardDef(ske),'ske1',3);
  expect(cast().state.players.player.board[3]).toMatchObject({instanceId:'ske1',attack:skeleton.attack+1,health:skeleton.health+1});
 });
});
