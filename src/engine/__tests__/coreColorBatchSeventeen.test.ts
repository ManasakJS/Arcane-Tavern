import {describe,it,expect} from 'vitest';
import {getCardDef} from '../cardRegistry';
import {createCardPractice} from '../cardPractice';
import {dispatchAction,createMatch} from '../reducer';
import {drawCards,placeMinionInSlot,startTurn} from '../effects';
import {canBlockAttacker} from '../validation';
import {resolveCombatDamage} from '../combat';
import {stableBuryFloor,TREASURE_FLOOR} from '../batchSeventeen';
import {LEVIATHAN_PIECES,LEVIATHAN_COMBO} from '../glojoConfirmed';
import {nextInt} from '../rng';
import {isAnimalCard} from '../predator';
import type {GameState,PlayerId} from '../types';
const instance=(cardId:string,instanceId:string)=>({cardId,instanceId});
const place=(s:GameState,side:PlayerId,slot:number,card='glo-yel-001')=>{
 const m=placeMinionInSlot(s,side,getCardDef(card),side+'-'+slot,slot);m.summoningSickness=false;return m;
};
const setup=(id:string)=>{
 const s=createCardPractice(id,29)!,p=s.players.player,e=s.players.ai;p.board.fill(null);e.board.fill(null);
 const c=p.hand.find(c=>c.cardId===id)!;
 return {s,p,e,c,cast:(target?:string,slotIndex?:number)=>dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:c.instanceId,...(target&&{target:{kind:'MINION',instanceId:target}}),slotIndex})};
};
const pick=(s:GameState,ids:string[])=>dispatchAction(s,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:ids});
describe('Deeper ocean, rare woods and grave rites',()=>{
 it('buries real deck copies and takes only a real Treasure copy on a 1% replacement',()=>{
  expect(stableBuryFloor([instance(TREASURE_FLOOR,'t'),instance('glo-yel-001','a')]).map(c=>c.instanceId)).toEqual(['a','t']);
  const deck=[TREASURE_FLOOR,...Array(39).fill('glo-yel-001')];
  const {state}=createMatch({playerDeckId:'test-player',aiDeckId:'test-ai',aiDifficulty:'normal',playerDeckCardIds:deck,aiDeckCardIds:deck,seed:19});
  expect(state.players.player.deck.slice(-1)[0]?.cardId).toBe(TREASURE_FLOOR);
  expect(state.players.ai.deck.slice(-1)[0]?.cardId).toBe(TREASURE_FLOOR);
  const {s,p,cast}=setup(TREASURE_FLOOR);
  p.deck=[instance('glo-grn-001','first'),instance(TREASURE_FLOOR,'bottom')];
  let seed=1;while(nextInt(seed,100).value!==0)seed++;
  s.rngState=seed;expect(drawCards(s,'player',1,[])[0]?.instanceId).toBe('bottom');
  expect(p.deck[0]?.instanceId).toBe('first');
  expect(cast().state.players.player.manaPool.BLUE).toBe(p.manaPool.BLUE+1);
 });
 it('Treasure surfacing uses 15% from deck without generating duplicates or consuming top draw',()=>{
  const {s,p}=setup('ccr-blue-026');const m=place(s,'player',2,'ccr-blue-026');
  m.diveState={level:'ABYSSAL'};
  p.deck=[instance('glo-yel-001','preserved'),instance(TREASURE_FLOOR,'buried')];
  let seed=1;while(nextInt(seed,100).value>=15)seed++;
  s.rngState=seed;
  const r=dispatchAction(s,{type:'SET_DIVE',playerId:'player',instanceId:m.instanceId});
  expect(r.state.players.player.hand.some(c=>c.instanceId==='buried')).toBe(true);
  expect(r.state.players.player.deck[0]?.instanceId).toBe('preserved');
  expect(r.state.players.player.deck.some(c=>c.instanceId==='buried')).toBe(false);
 });
 it('Horror surfaces, pays three health permanently, and hits only a selected surface foe',()=>{
  const {s}=setup('ccr-blue-075');const h=place(s,'player',2,'ccr-blue-075');h.diveState={level:'ABYSSAL'};
  const foe=place(s,'ai',3,'ccr-green-101');const hiding=place(s,'ai',4);hiding.diveState={level:'DEEP'};
  const r=dispatchAction(s,{type:'SET_DIVE',playerId:'player',instanceId:h.instanceId});
  expect(r.state.players.player.board[2]).toMatchObject({health:6,maxHealth:6,tapped:true});
  expect(r.state.pendingBoardKeepChoice?.outcome).toBe('ABYSSAL_STRIKE');
  expect(()=>pick(r.state,[hiding.instanceId])).toThrow();
  expect(pick(r.state,[foe.instanceId]).state.players.ai.board[3]?.health).toBe(foe.health-3);
 });
 it('Flying Fish can block only a Flying attacker from Abyssal and surfaces after assigned combat',()=>{
  const {s,c}=setup('ccr-blue-115');
  const q=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:c.instanceId,slotIndex:2}).state;
  const fish=q.players.player.board[2]!;fish.summoningSickness=false;
  const foe=place(q,'ai',3);foe.health=foe.maxHealth=10;
  expect(fish.diveState?.level).toBe('ABYSSAL');expect(canBlockAttacker(fish,foe,q)).toBe(false);
  foe.keywords.push('FLYING');
  expect(canBlockAttacker(fish,foe,q)).toBe(true);
  q.activePlayer='ai';q.turnStep='COMBAT_TRICKS';
  q.combat={attackingPlayer:'ai',defendingPlayer:'player',priorityPlayer:'ai',attackers:[foe.instanceId],
   blockers:{[foe.instanceId]:[fish.instanceId]},blockedSnapshot:{[foe.instanceId]:true},tricksPassedBy:[]};
  resolveCombatDamage(q,[]);
  expect(q.players.player.board[2]?.diveState).toBeUndefined();
  expect(q.players.player.board[2]?.tapped).toBe(true);
 });
 it('Leviathan charges 8 / 4 / 0 and requires 1 / 2 / 4 distinct spells at corresponding depth',()=>{
  const base='dec11-blue-038';
  for(const [level,mask,cost,count] of [[undefined,1,8,1],['DEEP',3,4,2],['ABYSSAL',15,0,4]] as const){
   const {s,p}=setup(base);p.hand=[];const m=place(s,'player',3,base);
   if(level)m.diveState={level};
   const a={type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'MINION',instanceId:m.instanceId,abilityId:getCardDef(base).activatedAbility!.id} as const;
   expect(()=>dispatchAction(s,{...a,xValue:level?1:3})).toThrow();
   const q=dispatchAction(s,{...a,xValue:mask}).state;
   expect(q.players.player.manaPool.BLUE).toBe(p.manaPool.BLUE-cost);
   expect(q.players.player.hand.map(c=>c.cardId)).toEqual(count===4?[LEVIATHAN_COMBO]:LEVIATHAN_PIECES.slice(0,count));
  }
 });
 it('Knife master gives two or freely casts at most two existing Frost Knives',()=>{
  const {s,p}=setup('dec13-frost-020');
  const m=place(s,'player',3,'dec13-frost-020');place(s,'ai',3);
  p.hand=[];
  const a={type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'MINION',instanceId:m.instanceId,abilityId:'frost-master-tap'} as const;
  const q=dispatchAction(s,a).state;
  expect(pick(q,['frost-master-draw']).state.players.player.hand.map(c=>c.cardId)).toEqual(['dec13-frost-021','dec13-frost-021']);
  s.players.player.hand=Array.from({length:3},(_,i)=>instance('dec13-frost-021','frost'+i));
  const r=pick(dispatchAction(s,a).state,['frost-master-cast']);
  expect(r.events.filter(e=>e.type==='SPELL_CAST'&&e.cardId==='dec13-frost-021')).toHaveLength(2);
  expect(r.state.players.player.hand).toHaveLength(1);
 });
 it('Beast Roar filters to animals and Infection includes Commons and adds permanent stats',()=>{
  const {c,cast}=setup('ccr-green-116');c.infection=8;
  const q=cast().state;
  const bodies=q.players.player.board.filter(m=>m!==null);
  expect(bodies).toHaveLength(6);
  for(const m of bodies){
   const d=getCardDef(m.cardId);
   expect(isAnimalCard(m.cardId)).toBe(true);
   expect(['COMMON','EPIC']).toContain(d.rarity);
   expect(m.attack).toBe((d.attack??0)+1);
   expect(m.tempAttackBonus).toBe(0);
  }
 });
 it('Breeding season at Infection ten shuffles three creatures of the chosen rarity and rejects outsiders',()=>{
  const {s,p,c,cast}=setup('ccr-green-124');p.deck=[];c.infection=10;
  const legal=place(s,'player',2,'glo-grn-007'),illegal=place(s,'player',3,'glo-yel-001');
  expect(()=>cast(illegal.instanceId)).toThrow();
  const q=cast(legal.instanceId).state;
  expect(q.players.player.deck).toHaveLength(3);
  expect(q.players.player.deck.every(c=>getCardDef(c.cardId).rarity==='RARE'&&getCardDef(c.cardId).colors.join()==='GREEN')).toBe(true);
 });
 it('scent does not summon during the current day; the next actual Night transition summons two',()=>{
  const {s,cast}=setup('ccr-black-039');s.timeOfDay='DAY';
  const q=cast().state;
  expect(q.players.player.board.filter(Boolean)).toHaveLength(0);
  const user=q.players.player;user.hand=[instance('dec13-purple-025','darken')];
  const r=dispatchAction(q,{type:'PLAY_CARD',playerId:'player',instanceId:'darken'}).state;
  expect(r.players.player.board.filter(m=>m?.cardId==='ex-black-004')).toHaveLength(2);
  startTurn(r,'player',[]);
  expect(r.players.player.board.filter(m=>m?.cardId==='ex-black-004')).toHaveLength(2);
 });
 it('Crimson Chainburst repeatedly pays through armor while sparing the caster from lethal payment',()=>{
  const {s,p,cast}=setup('ccr-black-073');p.hero.hp=4;
  const foe=place(s,'ai',3);foe.health=foe.maxHealth=10;foe.armor=1;
  const r=cast().state;
  expect(r.players.player.hero.hp).toBe(1);
  expect(r.players.ai.board[3]).toMatchObject({health:8,armor:0});
 });
 it('Bone Armor exiles only exact chosen Grave Skeletons, not unrelated bone creatures',()=>{
  const {p,cast}=setup('dec12-black-006');
  p.graveyard=[instance('dec12-black-002','eligible'),instance('ccr-black-092','not-eligible')];
  const q=cast().state;
  expect(()=>pick(q,['not-eligible'])).toThrow();
  const r=pick(q,['eligible']).state;
  expect(r.players.player.hero.armor).toBe(q.players.player.hero.armor+1);
  expect(r.players.player.graveyard.some(c=>c.instanceId==='eligible')).toBe(false);
 });
});
