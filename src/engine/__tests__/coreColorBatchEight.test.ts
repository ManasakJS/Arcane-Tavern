import {describe,expect,it} from 'vitest';
import {createCardPractice} from '../cardPractice';
import {getCardDef,getCollectibleCards} from '../cardRegistry';
import {applyDamage,placeMinionInSlot,startTurn,tagEndTurnBloodMarks} from '../effects';
import {dispatchAction} from '../reducer';
import {canAttackCreature,canPlayCard,hasKeyword} from '../validation';
import {getEffectiveCreatureStats} from '../positioning';
import type {GameEvent} from '../events';
import type {GameState,PlayerId,SelectedCreatureRef,TargetRef} from '../types';
import {FROST_ICE_KNIFE,FROST_WATER_KNIFE} from '../frostWave';
const ref=(instanceId:string)=>({kind:'MINION' as const,instanceId});
const hero={kind:'HERO' as const,playerId:'ai' as const};
function setup(key:string){
 const id='ccr-'+key,s=createCardPractice(id,91)!,p=s.players.player,e=s.players.ai,inst=p.hand.find(c=>c.cardId===id)!;
 const cast=(options:{target?:TargetRef;targets?:SelectedCreatureRef[];slotIndex?:number}={})=>dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:inst.instanceId,...options});
 return {id,s,p,e,inst,cast};
}
const first=(s:GameState,side:PlayerId)=>s.players[side].board.find(m=>m!==null)!;
describe('Eighth web card batch',()=>{
 it('bat sleeps by day, flies at night, and drains all marks only when its own attack reaches enemy HP',()=>{
  const {cast,inst}=setup('black-019');
  const q=cast().state, p=q.players.player,e=q.players.ai;
  const m=p.board.find(c=>c?.instanceId===inst.instanceId)!;
  m.summoningSickness=false;
  q.timeOfDay='DAY';
  expect(canAttackCreature(q,'player',m.instanceId).valid).toBe(false);
  expect(hasKeyword(m,'FLYING',q)).toBe(false);
  q.timeOfDay='NIGHT';
  expect(hasKeyword(m,'FLYING',q)).toBe(true);
  q.combat={attackingPlayer:'player',defendingPlayer:'ai',attackers:[m.instanceId],blockers:{},blockedSnapshot:{},priorityPlayer:'player',tricksPassedBy:[]};
  p.hero.hp=17;e.hero.statuses.bloodMark=4;e.hero.armor=3;
  const ev:GameEvent[]=[];
  applyDamage(q,'player',m.instanceId,m.cardId,hero,2,ev,{combatAttack:true});
  expect(e.hero.statuses.bloodMark).toBe(4);
  expect(p.hero.hp).toBe(17);
  applyDamage(q,'player',m.instanceId,m.cardId,hero,2,ev,{combatAttack:true});
  expect(e.hero.statuses.bloodMark).toBe(0);
  expect(p.hero.hp).toBe(21);
  expect(ev.some(x=>x.type==='STATUS_REMOVED'&&x.status==='bloodMark'&&x.amount===4)).toBe(true);
  e.hero.statuses.bloodMark=5;
  applyDamage(q,'player','other','dawn_squire',hero,1,ev,{combatAttack:true});
  expect(e.hero.statuses.bloodMark).toBe(5);
  expect(p.hero.hp).toBe(21);
 });
 it('attendant marks only the enemy selected through ETB, vial adds four to hero with no damage',()=>{
  const {s,p,e,cast}=setup('black-022'),enemy=first(s,'ai');
  expect(()=>cast({target:ref(first(s,'player').instanceId)})).toThrow();
  const n=cast({target:ref(enemy.instanceId)}).state;
  expect(n.players.ai.board[enemy.slotIndex]?.statuses.bloodMark).toBe(1);
  expect(n.players.player.hero.hp).toBe(p.hero.hp);
  expect(n.players.ai.hero.hp).toBe(e.hero.hp);
  const vial=setup('black-034'),out=vial.cast().state;
  expect(out.players.ai.hero.statuses.bloodMark).toBe(4);
  expect(out.players.ai.hero.hp).toBe(vial.e.hero.hp);
 });
 it('leech marks exactly one enemy at owner turn end',()=>{
  const {cast,p}=setup('black-062'),q=cast().state;
  const events:GameEvent[]=[];
  tagEndTurnBloodMarks(q,'ai',events);
  expect(events).toHaveLength(0);
  tagEndTurnBloodMarks(q,'player',events);
  expect(events.filter(e=>e.type==='STATUS_APPLIED'&&e.status==='bloodMark')).toHaveLength(1);
  expect(q.players.player.resources.BLACK).toBe(p.resources.BLACK);
 });
 it('alchemist pays exactly four actual hero HP, activates below 15 but not at 15',()=>{
  const {p,cast,inst}=setup('black-061');p.hero.armor=9;
  const q=cast().state, own=q.players.player,m=own.board.find(c=>c?.instanceId===inst.instanceId)!;
  expect(own.hero).toMatchObject({hp:13,armor:9});
  expect(getEffectiveCreatureStats(q,m)).toMatchObject({attack:8,health:8});
  expect(hasKeyword(m,'UNTIRING',q)).toBe(true);
  own.hero.hp=15;
  expect(getEffectiveCreatureStats(q,m)).toMatchObject({attack:6,health:6});
  expect(hasKeyword(m,'UNTIRING',q)).toBe(false);
 });
 it.each([['blue-096',6,0,2,0],['blue-097',0,6,0,1],['blue-103',6,6,2,1]] as const)('%s requires exact family fuel and hits only enemy creatures',(key,water,ice,wet,freeze)=>{
  const {s,p,e,inst,cast}=setup(key);
  const [a,b]=e.board.filter(m=>m!==null);a.health=a.maxHealth=5;a.armor=0;
  if(key==='blue-103')a.statuses.freeze=1;
  const f=first(s,'player');
  const q=cast().state;
  expect(q.players.player.graveyard.filter(c=>c.cardId===FROST_WATER_KNIFE&&!p.graveyard.some(x=>x.instanceId===c.instanceId))).toHaveLength(water);
  expect(q.players.player.graveyard.filter(c=>c.cardId===FROST_ICE_KNIFE&&!p.graveyard.some(x=>x.instanceId===c.instanceId))).toHaveLength(ice);
  expect(q.players.ai.board[b.slotIndex]).toMatchObject({statuses:{wet,freeze}});
  if(key==='blue-103')expect(q.players.ai.board[a.slotIndex]).toMatchObject({health:3,statuses:{freeze:1,wet:2}});
  expect(q.players.ai.hero.hp).toBe(e.hero.hp);
  expect(q.players.player.board[f.slotIndex]?.statuses.wet).toBe(f.statuses.wet);
  const index=p.hand.findIndex(c=>c.cardId===(water?FROST_WATER_KNIFE:FROST_ICE_KNIFE));
  p.hand.splice(index,1);
  expect(canPlayCard(s,'player',inst.instanceId).valid).toBe(false);
 });
 it('great blades combine on hand to exactly one generated result',()=>{
  const {s,p,cast}=setup('black-034');
  p.hand.push({cardId:'ccr-blue-096',instanceId:'w'},{cardId:'ccr-blue-097',instanceId:'f'});
  const q=cast().state.players.player;
  expect(q.hand.map(c=>c.cardId)).toEqual(['ccr-blue-103']);
  expect(q.graveyard.some(c=>c.instanceId==='w'||c.instanceId==='f')).toBe(false);
  expect(getCollectibleCards().some(c=>c.id==='ccr-blue-103')).toBe(false);
  expect(s.players.player.hand.filter(c=>c.cardId.startsWith('ccr-blue-09'))).toHaveLength(2);
 });
 it('dew heals its one valid combat survivor on three successive global starts only',()=>{
  const {s,p,cast}=setup('green-041');
  p.board.fill(null);
  const a=placeMinionInSlot(s,'player',getCardDef('dawn_squire'),'t',0);a.health=2;a.maxHealth=8;a.survivedCombatHpDamage=true;
  const b=placeMinionInSlot(s,'player',getCardDef('dawn_squire'),'b',1);b.health=2;b.maxHealth=8;
  const q=cast().state;
  for(let i=0;i<4;i++){
   const side=i%2?'player':'ai';q.activePlayer=side;q.turnNumber++;
   startTurn(q,side,[]);
   expect(q.players.player.board[0]?.health).toBe(2+Math.min(i+1,3));
   expect(q.players.player.board[1]?.health).toBe(2);
  }
 });
 it('joined line buffs all chosen, but bonus armor only for at least two consecutive slots',()=>{
  const {s,p,cast}=setup('yellow-105');p.board.fill(null);
  const a=placeMinionInSlot(s,'player',getCardDef('dawn_squire'),'a',0);
  const b=placeMinionInSlot(s,'player',getCardDef('dawn_squire'),'b',1);
  const c=placeMinionInSlot(s,'player',getCardDef('dawn_squire'),'c',4);
  const contiguous=cast({targets:[ref(a.instanceId),ref(b.instanceId)]}).state.players.player;
  expect(contiguous.board[0]).toMatchObject({attack:a.attack+1,health:a.health+2,armor:2});
  expect(contiguous.board[1]?.armor).toBe(2);
  const dispersed=cast({targets:[ref(b.instanceId),ref(c.instanceId)]}).state.players.player;
  expect(dispersed.board[1]).toMatchObject({attack:b.attack+1,health:b.health+2,armor:0});
  expect(dispersed.board[4]?.armor).toBe(0);
 });
});
