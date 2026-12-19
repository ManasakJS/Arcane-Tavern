import {describe,expect,it} from 'vitest';
import {createCardPractice} from '../cardPractice';
import {getCardDef} from '../cardRegistry';
import {dispatchAction} from '../reducer';
import {drawCards,placeMinionInSlot,resolveDeaths,resolveEffects} from '../effects';
import {ageSeasonalFruit,advanceCanopyInfection,canopyFieldLimit,FRUIT_IDS} from '../batchEighteen';
import {nextInt} from '../rng';
import {canPlayCard} from '../validation';
import type {GameEvent} from '../events';
import type {CardInstance,FieldInstance,GameState,PlayerId} from '../types';

const card=(id:string,name=id):CardInstance=>({cardId:id,instanceId:name});
const unit=(s:GameState,side:PlayerId,slot:number)=>placeMinionInSlot(s,side,getCardDef('glo-grn-006'),side+slot,slot);
function setup(id:string){
 const s=createCardPractice(id,29)!;
 for(const p of Object.values(s.players)){p.board.fill(null);p.deck=[];p.graveyard=[];}
 const p=s.players.player;
 const i=p.hand.find(c=>c.cardId===id)!.instanceId;
 return {s,p,i,cast:(target?:string)=>dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:i,...(target&&{target:{kind:'MINION',instanceId:target}})})};
}

describe('Web 18: thistle, orchard and grave rites',()=>{
 it('shuffles four noncollectible thistle tokens and auto-casts them on draw',()=>{
  const {cast}=setup('ccr-green-086');
  const s=cast().state,p=s.players.player;
  expect(p.deck.map(c=>c.cardId)).toEqual(Array(4).fill('glo-ctl-grn-08'));
  const a=unit(s,'ai',0),b=unit(s,'ai',1),c=unit(s,'ai',3);
  unit(s,'ai',4).diveState={level:'ABYSSAL'};
  p.deck=[p.deck[0]!,card('glo-grn-006','ordinary')];
  const events:GameEvent[]=[];
  expect(drawCards(s,'player',1,events).map(c=>c.instanceId)).toEqual(['ordinary']);
  expect([a,b,c].map(m=>m.statuses.bleeding)).toEqual([1,1,0]);
  expect(events.some(e=>e.type==='SPELL_CAST'&&e.cardId==='glo-ctl-grn-08')).toBe(true);
  expect(getCardDef('glo-ctl-grn-08').collectible).toBe(false);
 });
 it('ages only fruit in deck; preserves identity through ripe and rotten',()=>{
  const {cast}=setup('ccr-green-123');
  const p=cast().state.players.player;
  expect(p.deck.map(c=>c.cardId)).toEqual(Array(6).fill(FRUIT_IDS[0]));
  const kept=p.deck.pop()!;const ids=p.deck.map(c=>c.instanceId);
  ageSeasonalFruit(p.deck);expect(p.deck.every(c=>c.cardId===FRUIT_IDS[0])).toBe(true);
  ageSeasonalFruit(p.deck);expect(p.deck.every(c=>c.cardId===FRUIT_IDS[1])).toBe(true);
  for(let i=0;i<4;i++)ageSeasonalFruit(p.deck);
  expect(p.deck.every(c=>c.cardId===FRUIT_IDS[2])).toBe(true);
  expect(p.deck.map(c=>c.instanceId)).toEqual(ids);
  expect(kept.cardId).toBe(FRUIT_IDS[0]);
 });
 it('ripe and rotten fruit apply HP effects and replace themselves on draw',()=>{
  const {s,p}=setup('ccr-green-123');p.hero.hp=20;p.hero.armor=9;
  p.deck=[card(FRUIT_IDS[1]),card('glo-grn-006','a'),card(FRUIT_IDS[2]),card('glo-grn-006','b')];
  expect(drawCards(s,'player',1,[]).map(c=>c.instanceId)).toEqual(['a']);
  expect(p.hero.hp).toBe(24);
  expect(drawCards(s,'player',1,[]).map(c=>c.instanceId)).toEqual(['b']);
  expect(p.hero).toMatchObject({hp:20,armor:9});
 });
 it('stage one fruit has all four seeded outcomes',()=>{
  const deltas=new Set();
  for(let seed=1;seed<1000 && deltas.size<4;seed+=11){
   const {s,p}=setup('ccr-green-123');p.hero.hp=20;s.rngState=seed;
   resolveEffects(s,'player',getCardDef(FRUIT_IDS[0]),'test',undefined,[]);
   deltas.add(p.hero.hp-20);
  }
  expect([...deltas].sort()).toEqual([-1,-2,1,2]);
 });
 it('uses the Rare 6-cost Hunt in place and makes five existing meat tokens',()=>{
  const {cast}=setup('dec13-green-006');
  expect(getCardDef('dec13-green-006')).toMatchObject({rarity:'RARE',cost:6});
  expect(cast().state.players.player.deck.map(c=>c.cardId)).toEqual(Array(5).fill('dec13-green-007'));
 });
 it('counts only a real friendly Spore death toward Field Infection and caps two upgrades',()=>{
  const {s,p}=setup('emerald_canopy_field');
  p.field={cardId:'emerald_canopy_field',instanceId:'canopy',ownerId:'player',biome:'FOREST',activatedUsedThisTurn:false,tapped:true,canopyInfection:14} as FieldInstance;
  p.fieldAbilityUsesThisTurn={canopy_thorns:2};
  const foe=unit(s,'ai',4);foe.statuses.spore=1;foe.health=0;
  resolveDeaths(s,[]);expect(p.field.canopyInfection).toBe(14);
  const own=unit(s,'player',4);own.statuses.spore=1;own.health=0;
  resolveDeaths(s,[]);expect(p.field.canopyInfection).toBe(15);
  expect(p.field.tapped).toBe(false);expect(canopyFieldLimit(p.field,2)).toBe(3);
  for(let i=0;i<25;i++)advanceCanopyInfection(p);
  expect(p.field.canopyInfection).toBe(30);
  expect(canopyFieldLimit(p.field,2)).toBe(4);
 });
 it('retains in-hand progress, applies one Bleeding damage and seeds 10% Spore on one target',()=>{
  const {s,p,i,cast}=setup('emerald_canopy_field');p.hand.find(c=>c.instanceId===i)!.infection=15;
  p.resources.GREEN=4;unit(s,'ai',2);
  const q=cast().state,f=q.players.player.field!;expect(f.canopyInfection).toBe(15);
  let seed=1;
  while(nextInt(nextInt(seed,1).nextState,100).value>=10) seed++;
  q.rngState=seed;
  const r=dispatchAction(q,{type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'FIELD',instanceId:f.instanceId,abilityId:'canopy_thorns'});
  expect(r.state.players.ai.board[2]!.statuses).toMatchObject({bleeding:1,bleedingDamage:[1],spore:1});
 });
 it('Soul Harvest 6 recasts the rare 2/2 as a 6/6 for printed mana, then exiles on death',()=>{
  const id='dec12-black-011',{s,p}=setup(id);
  p.graveyard=[{...card(id,'grave-soul'),soulHarvestSouls:6}];
  const result=dispatchAction(s,{type:'CAST_SOUL_HARVEST',playerId:'player',instanceId:'grave-soul',slotIndex:3}).state;
  const g=result.players.player;
  expect(g.manaPool.BLACK).toBe(p.manaPool.BLACK-3);
  expect(g.board[3]).toMatchObject({attack:6,maxHealth:6,soulHarvestSpent:true});
  g.board[3]!.health=0;resolveDeaths(result,[]);
  expect(g.graveyard.some(c=>c.instanceId==='grave-soul')).toBe(false);
 });
 it.each([[16,10,5],[17,11,0]])('Bloodstained Grin with %s HP checks the threshold after paying', (hp,after,permanent)=>{
   const {s,p,cast}=setup('dec13-purple-032');p.hero.hp=hp;p.hero.armor=9;
   const m=unit(s,'player',3);
   const q=cast(m.instanceId).state.players.player;
   expect(q.hero).toMatchObject({hp:after,armor:9});
   expect(q.board[3]).toMatchObject({attack:m.attack+5,tempAttackBonus:5-permanent});
   expect(q.board.filter(Boolean)).toHaveLength(1);
 });
 it('does not allow spending a lethal six HP as a cost',()=>{
   const {s,p,i}=setup('dec13-purple-032');p.hero.hp=6;unit(s,'player',3);
   expect(canPlayCard(s,'player',i).valid).toBe(false);
 });
});
