import {describe,expect,it} from 'vitest';
import {createCardPractice} from '../cardPractice';
import {getCardDef} from '../cardRegistry';
import {drawCards,placeMinionInSlot,resolveDeaths} from '../effects';
import {dispatchAction} from '../reducer';
import {getBoardSlotPairOptions,canPlayCard} from '../validation';
import type {BoardSlotPair,TargetRef,SelectedCreatureRef} from '../types';
import type {GameEvent} from '../events';
import {remapActionFromClient} from '../../../server/projection';
const ref=(instanceId:string)=>({kind:'MINION' as const,instanceId});
function prep(key:string){
 const id='ccr-'+key,s=createCardPractice(id,83)!,p=s.players.player,e=s.players.ai,inst=p.hand.find(c=>c.cardId===id)!;
 const cast=(options:{target?:TargetRef;targets?:SelectedCreatureRef[];boardSlotPair?:BoardSlotPair;slotIndex?:number}={})=>dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:inst.instanceId,...options});
 return {id,s,p,e,inst,cast};
}
describe('Seventh web card batch',()=>{
 it('captain untaps up to two tapped allies and no enemies',()=>{
  const {s,p,e,cast}=prep('yellow-057'),[a,b]=p.board.filter(c=>c!==null);
  expect(()=>cast({targets:[ref(e.board.find(c=>c!==null)!.instanceId)]})).toThrow();
  const q=cast({targets:[ref(a.instanceId),ref(b.instanceId)]}).state;
  expect(q.players.player.board[a.slotIndex]?.tapped).toBe(false);
  expect(q.players.player.board[b.slotIndex]?.tapped).toBe(false);
  expect(cast({targets:[]}).state.players.player.board[a.slotIndex]?.tapped).toBe(true);
  expect(s.players.player.board[a.slotIndex]?.tapped).toBe(true);
 });
 it('counterstroke strengthens only the declared blocker and expires at combat end',()=>{
  const {p,e,cast,s}=prep('yellow-074');
  const [defender,other]=p.board.filter(c=>c!==null);
  const attacker=e.board.find(c=>c!==null)!;
  defender.health=defender.maxHealth=12;defender.attack=1;
  attacker.health=attacker.maxHealth=12;attacker.armor=0;attacker.attack=1;
  const out=cast();
  expect(out.events.some(event=>event.type==='MINION_BUFFED'&&event.targetInstanceId===defender.instanceId&&event.attackDelta===2)).toBe(true);
  expect(out.events.some(event=>event.type==='MINION_BUFFED'&&event.targetInstanceId===other.instanceId)).toBe(false);
  expect(out.state.combat).toBeNull();
  expect(out.state.players.player.board[defender.slotIndex]?.attack).toBe(1);
  expect(out.state.players.player.board[defender.slotIndex]?.counterstrokeAttack).toBeUndefined();
  s.turnStep='MAIN_1';s.activePlayer='player';
  expect(()=>cast()).toThrow();
 });
 it('field harvest counts green costs across both boards once per 3 deaths',()=>{
  const {p,cast}=prep('green-074');
  const r=cast().state;
  expect(r.players.player.field?.cardId).toBe('ccr-green-074');
  const events:GameEvent[]=[];
  r.players.player.board.fill(null);r.players.ai.board.fill(null);
  for(let n=0;n<4;n++){
   const side=n%2===0?'player':'ai';
   const m=placeMinionInSlot(r,side,getCardDef('glo-grn-001'),'green'+n,0,{isToken:true});
   resolveDeaths(r,events,new Set([m.instanceId]));
   expect(r.players.player.field?.harvestGreenDeathRemainder).toBe((n+1)%3);
   expect(events.filter(e=>e.type==='RESOURCE_GAINED'&&e.sourceCardId==='ccr-green-074').length).toBe(Math.floor((n+1)/3));
  }
  expect(r.players.player.hand.length).toBe(p.hand.length);
 });
 it('declares cost 0–12 privately; moves one existing matching card to third',()=>{
  const {s,p,inst,id,cast}=prep('green-078');
  expect(getBoardSlotPairOptions('player',getCardDef(id).boardSlotPair!,s).map(x=>x.startIndex)).toEqual(Array.from({length:13},(_,i)=>i));
  p.deck=['dawn_squire','ccr-blue-025','glo-yel-014','ccr-green-147','glo-yel-014'].map((cardId,i)=>({cardId,instanceId:'d'+i}));
  const q=cast({boardSlotPair:{side:'player',startIndex:12,mode:'DECK_COST'}}).state.players.player;
  expect(q.deck[2].cardId).toBe('glo-yel-014');
  expect(q.deck.map(c=>c.instanceId).sort()).toEqual(p.deck.map(c=>c.instanceId).sort());
  expect(remapActionFromClient({type:'PLAY_CARD',playerId:'player',instanceId:inst.instanceId,boardSlotPair:{side:'player',startIndex:12,mode:'DECK_COST'}},'ai')).toMatchObject({playerId:'ai',boardSlotPair:{side:'ai',startIndex:12,mode:'DECK_COST'}});
  expect(()=>cast({boardSlotPair:{side:'ai',startIndex:12,mode:'DECK_COST'}})).toThrow();
  expect(()=>cast({boardSlotPair:{side:'player',startIndex:13,mode:'DECK_COST'}})).toThrow();
  expect(cast({boardSlotPair:{side:'player',startIndex:11,mode:'DECK_COST'}}).state.players.player.deck).toEqual(p.deck);
 });
 it('triggers only target Wet and Freeze using the real tick, leaving other statuses intact',()=>{
  const {e,cast}=prep('blue-035'),[m,b]=e.board.filter(c=>c!==null);
  m.statuses.poison=3;m.armor=0;
  b.statuses.wet=2;b.statuses.freeze=1;
  const q=cast({target:ref(m.instanceId)}).state.players.ai.board;
  expect(q[m.slotIndex]).toMatchObject({health:4,statuses:{wet:0,freeze:0,poison:3}});
  expect(q[b.slotIndex]).toMatchObject({statuses:{wet:2,freeze:1}});
 });
 it('GBR B40 raises only the Blue mana cap, while B128 tome gains max mana and seeds F-grade token',()=>{
  const ordinary=prep('blue-040'),tome=prep('blue-128');
  const q=ordinary.cast().state.players.player;
  expect(q.maxManaPool).toEqual(ordinary.p.maxManaPool);
  expect(q.blueManaCapBonus).toBe((ordinary.p.blueManaCapBonus??0)+1);
  const n=tome.cast().state.players.player;
  expect(n.maxManaPool.BLUE).toBe(tome.p.maxManaPool.BLUE+4);
  expect(n.deck.filter(c=>c.cardId==='ccr-blue-141')).toHaveLength(1);
  expect(getCardDef('ccr-blue-141').collectible).toBe(false);
 });
 it('hook moves the same rival creature, lowers max HP, then triggers status without ETB',()=>{
  const {e,cast}=prep('blue-098'),m=e.board.find(c=>c!==null)!;m.armor=0;
  const dest=e.board.findIndex(c=>c===null);
  const q=cast({target:ref(m.instanceId),slotIndex:dest});
  expect(q.state.players.ai.board[m.slotIndex]).toBeNull();
  expect(q.state.players.ai.board[dest]).toMatchObject({instanceId:m.instanceId,maxHealth:6,health:2,statuses:{wet:0,freeze:0}});
  expect(q.events.some(e=>e.type==='BATTLECRY_TRIGGERED')).toBe(false);
 });
 it('F-grade penalty triggers on draw, no extra draw, sends token to grave when full',()=>{
  for(const full of [false,true]){
   const {s,p}=prep('blue-141');
   if(full)for(let i=0;i<7;i++)placeMinionInSlot(s,'player',getCardDef('dawn_squire'),'full'+i,i);
   p.deck=[{cardId:'ccr-blue-141',instanceId:'q'},{cardId:'dawn_squire',instanceId:'next'}];
   const max=p.maxManaPool.BLUE, before=p.hand.length;
   drawCards(s,'player',1,[]);
   expect(p.maxManaPool.BLUE).toBe(max-8);
   expect(p.hand).toHaveLength(before);
   expect(p.deck[0].instanceId).toBe('next');
   expect(full?p.graveyard.some(c=>c.instanceId==='q'):p.board.some(c=>c?.instanceId==='q'&&c.createdToken)).toBe(true);
  }
 });
 it('bury uses a real private selector, accepts only a hand creature, then generates exactly three bodies',()=>{
  const {s,p,cast,inst}=prep('black-041');
  const chosen=p.hand.find(c=>c.cardId==='dawn_squire')!;
  const fake={cardId:'ccr-blue-045',instanceId:'never'};
  p.hand.push(fake);
  const q=cast().state;
  expect(q.pendingDrawHandChoice?.destination).toBe('BURY_CREATURE');
  const settle=(instanceId:string)=>dispatchAction(q,{type:'RESOLVE_DRAW_HAND_CHOICE',playerId:'player',instanceId});
  expect(()=>settle(fake.instanceId)).toThrow();
  const r=settle(chosen.instanceId).state.players.player;
  expect(r.graveyard.some(c=>c.instanceId===chosen.instanceId)).toBe(true);
  expect(r.graveyard.filter(c=>c.cardId==='dec12-black-002'&&!p.graveyard.some(a=>a.instanceId===c.instanceId))).toHaveLength(3);
  p.hand=p.hand.filter(c=>c.instanceId!==chosen.instanceId);
  expect(canPlayCard(s,'player',inst.instanceId).valid).toBe(false);
 });
});
