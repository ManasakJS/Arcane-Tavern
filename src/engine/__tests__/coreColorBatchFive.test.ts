import {describe,expect,it} from 'vitest';
import {createCardPractice} from '../cardPractice';
import {getCardDef} from '../cardRegistry';
import {dispatchAction} from '../reducer';
import {cleanupEndOfTurn,grantFirstFlankEntry,placeMinionInSlot} from '../effects';
import {canPlayCard,getValidAbilityTargets} from '../validation';
import {planSpellShowcase} from '@/vfx/spellShowcase';
import type {GameState,SelectedCreatureRef,TargetRef} from '../types';

const target=(instanceId:string)=>({kind:'MINION' as const,instanceId});
function setup(key:string) {
 const id='ccr-'+key,s=createCardPractice(id,87)!,p=s.players.player,foe=s.players.ai,inst=p.hand.find(c=>c.cardId===id)!;
 const cast=(options:{target?:TargetRef;targets?:SelectedCreatureRef[];slotIndex?:number}={})=>dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:inst.instanceId,...options});
 return {s,p,foe,id,inst,cast};
}
const ability=(id:string,instanceId:string,target?:TargetRef)=>({type:'ACTIVATE_ABILITY' as const,playerId:'player' as const,sourceKind:'MINION' as const,instanceId,abilityId:id,target});
const first=(s:GameState,side:'player'|'ai')=>s.players[side].board.find(m=>m!==null)!;
describe('Fifth Web card batch',()=>{
 it('archer taps once and shoots only an enemy with Flying',()=>{
  const {id,inst,cast}=setup('yellow-050'),r=cast().state;
  const m=r.players.player.board.find(m=>m?.instanceId===inst.instanceId)!;
  m.summoningSickness=false;
  const foe=first(r,'ai');
  foe.health=5;foe.maxHealth=5;foe.armor=0;
  const ground=r.players.ai.board.find(c=>c&&c!==foe)!;
  const info=getCardDef(id).activatedAbility!;
  expect(getValidAbilityTargets(r,'player',info)).toEqual([target(foe.instanceId)]);
  expect(()=>dispatchAction(r,ability(info.id,m.instanceId,target(ground.instanceId)))).toThrow();
  const q=dispatchAction(r,ability(info.id,m.instanceId,target(foe.instanceId))).state;
  expect(first(q,'ai').health).toBe(2);
  expect(q.players.player.board[m.slotIndex]).toMatchObject({tapped:true,activatedUsedThisTurn:true,combatWear:{attackDelta:0,healthDelta:-2}});
  expect(()=>dispatchAction(q,ability(info.id,m.instanceId,target(foe.instanceId)))).toThrow();
 });
 it('first flank entry gives a permanent keyword and +1 attack only once',()=>{
  const {p,cast,inst}=setup('yellow-053');p.board.fill(null);
  expect(cast({slotIndex:0}).state.players.player.board[0]).toMatchObject({attack:7,keywords:['FIRST_STRIKE']});
  const q=cast({slotIndex:2}).state,m=q.players.player.board[2]!;
  expect(m.attack).toBe(6);
  for(const slot of [6,2,0]){
   q.players.player.board[m.slotIndex]=null;m.slotIndex=slot;q.players.player.board[slot]=m;
   grantFirstFlankEntry(q,m,[]);
  }
  cleanupEndOfTurn(q,[],'player');
  expect(m).toMatchObject({instanceId:inst.instanceId,attack:7,keywords:['FIRST_STRIKE']});
 });
 it('reserves count prior own grave copies, not the spell being cast or foe copies',()=>{
  const {p,foe,id,cast}=setup('yellow-064');p.board.fill(null);
  p.graveyard=[{cardId:id,instanceId:'one'},{cardId:id,instanceId:'two'}];
  foe.graveyard=[{cardId:id,instanceId:'foe-copy'}];
  const own=cast().state.players.player;
  const soldiers=own.board.filter(c=>c?.cardId==='glo-tok-yel-soldier');
  expect(soldiers).toHaveLength(3);
  expect(soldiers.every(c=>c?.createdToken&&c.attack===2&&c.health===2&&c.combatWear)).toBe(true);
 });
 it('verdict rejects a ready nonattacker and Legendary, permits enemy attacker with combat priority',()=>{
  const {s,p,id,inst,cast}=setup('yellow-106');
  const main=first(s,'ai');expect(cast({target:target(main.instanceId)}).state.players.ai.board.some(m=>m?.instanceId===main.instanceId)).toBe(false);
  main.tapped=false;
  const leg=placeMinionInSlot(s,'ai',getCardDef('glo-yel-014'),'leg',2);leg.tapped=true;
  expect(()=>cast({target:target(main.instanceId)})).toThrow();
  expect(()=>cast({target:target(leg.instanceId)})).toThrow();
  expect(getCardDef(id).type).toBe('SORCERY');
  s.activePlayer='ai';s.turnStep='COMBAT_TRICKS';
  s.combat={attackingPlayer:'ai',defendingPlayer:'player',attackers:[main.instanceId],blockers:{},blockedSnapshot:{},priorityPlayer:'player',tricksPassedBy:[]};
  expect(canPlayCard(s,'player',inst.instanceId).valid).toBe(true);
  const q=cast({target:target(main.instanceId)}).state;
  expect(q.players.ai.board.some(m=>m?.instanceId===main.instanceId)).toBe(false);expect(q.players.ai.board[2]?.instanceId).toBe('leg');
  s.combat.priorityPlayer='ai';expect(canPlayCard(s,'player',inst.instanceId).valid).toBe(false);
  expect(p.manaPool.YELLOW-q.players.player.manaPool.YELLOW).toBe(6);
 });
 it('current draws only eligible blue-pip creatures without replacement or fatigue',()=>{
  const {p,cast}=setup('blue-046');
  p.deck=['ccr-blue-019','ccr-blue-024','ccr-blue-071','ccr-blue-043','glo-grn-001','ccr-blue-025'].map((cardId,i)=>({cardId,instanceId:'draw'+i}));
  const r=cast().state.players.player;
  expect(r.hand).toHaveLength(2);
  expect(new Set(r.hand.map(c=>c.instanceId)).size).toBe(2);
  expect(r.hand.every(c=>['draw0','draw1','draw2'].includes(c.instanceId))).toBe(true);
  p.deck=[];const empty=cast().state.players.player;
  expect(empty.fatigueCounter).toBe(p.fatigueCounter);
 });
 it('Arcane Disciple finds the first real low-cost spell in deck without drawing a creature or expensive spell',()=>{
  const {p,cast}=setup('blue-072');
  p.deck=['ccr-blue-019','ccr-blue-122','ccr-blue-045','ccr-yellow-026'].map((cardId,i)=>({cardId,instanceId:'pick'+i}));
  const q=cast().state.players.player;
  expect(q.hand.map(c=>c.instanceId)).toEqual(['pick2']);
  expect(q.deck.map(c=>c.instanceId)).toEqual(['pick0','pick1','pick3']);
 });
 it('Waterform pays two blue, does not tap, and swaps current stats only once',()=>{
  const {inst,cast}=setup('blue-073'),r=cast().state;
  const m=r.players.player.board.find(c=>c?.instanceId===inst.instanceId)!;m.health=4;
  const call=ability('waterform-swap',m.instanceId);
  const q=dispatchAction(r,call).state;
  expect(q.players.player.board[m.slotIndex]).toMatchObject({attack:4,health:2,maxHealth:2,tapped:false});
  expect(r.players.player.manaPool.BLUE-q.players.player.manaPool.BLUE).toBe(2);
  expect(()=>dispatchAction(q,call)).toThrow();
 });
 it('gravestone grants the promised stats and kills only the targeted ally at cleanup',()=>{
  const {s,p,cast}=setup('black-028'),m=first(s,'player'),other=p.board.find(x=>x&&x!==m)!;
  const q=cast({target:target(m.instanceId)}).state;
  expect(q.players.player.board[m.slotIndex]).toMatchObject({attack:m.attack+3,health:m.health+1});
  cleanupEndOfTurn(q,[],'player');
  expect(q.players.player.board.some(c=>c?.instanceId===m.instanceId)).toBe(false);
  expect(q.players.player.board[other.slotIndex]?.instanceId).toBe(other.instanceId);
 });
 it('mix-up samples 3–5 distinct collectible Common creatures, with no resource farming',()=>{
  const {p,cast,id}=setup('black-044');
  const q=cast().state.players.player;
  const newCards=q.graveyard.filter(c=>c.cardId!==id&&!p.graveyard.some(x=>x.instanceId===c.instanceId));
  expect(newCards.length).toBeGreaterThanOrEqual(3);expect(newCards.length).toBeLessThanOrEqual(5);
  expect(new Set(newCards.map(c=>c.cardId)).size).toBe(newCards.length);
  expect(newCards.every(c=>{const d=getCardDef(c.cardId);return d.type==='CREATURE'&&d.rarity==='COMMON'&&d.collectible&&!d.retired;})).toBe(true);
  expect(q.resources).toEqual({...p.resources,BLACK:p.resources.BLACK+1});
 });
 it('crematory validates two distinct friendly offerings and gains max mana exactly once',()=>{
  const {s,p,cast}=setup('black-075');
  const [a,b]=p.board.filter(m=>m!==null),e=first(s,'ai');
  expect(()=>cast({targets:[target(a.instanceId)]})).toThrow();
  expect(()=>cast({targets:[target(a.instanceId),target(a.instanceId)]})).toThrow();
  expect(()=>cast({targets:[target(a.instanceId),target(e.instanceId)]})).toThrow();
  const q=cast({targets:[target(a.instanceId),target(b.instanceId)]}).state;
  expect(q.players.player.board.some(c=>c?.instanceId===a.instanceId||c?.instanceId===b.instanceId)).toBe(false);
  expect(q.players.player.board.filter(c=>c?.cardId==='glo-tok-grn-mouse')).toHaveLength(2);
  expect(q.players.player.maxManaPool.BLACK).toBe(p.maxManaPool.BLACK+1);
  expect(first(q,'ai').instanceId).toBe(e.instanceId);
 });
 it.each(['yellow-064','yellow-106','blue-046','black-028','black-044','black-075'])('%s emits real cast feedback',key=>{
  const {s,id,p,cast}=setup(key), d=getCardDef(id);
  const {events}=key==='black-075'?cast({targets:p.board.filter(m=>m!==null).map(m=>target(m.instanceId))}):cast(
    d.targetRequirement==='ENEMY_MINION'?{target:target(first(s,'ai').instanceId)}:
    d.targetRequirement==='FRIENDLY_MINION'?{target:target(first(s,'player').instanceId)}:{});
  const ce=events.find(e=>e.type==='SPELL_CAST')!,at={x:330,y:470};
  expect(planSpellShowcase(d,ce,{hero:()=>at,board:()=>({...at,width:400}),target:()=>at,graveyard:()=>at,deck:()=>at},events).length).toBeGreaterThan(0);
 });
});
