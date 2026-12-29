import {describe,it,expect} from 'vitest';
import {createCardPractice} from '../cardPractice';
import {dispatchAction,canPlayCard,getCardDef,canActivateAbility} from '..';
import {placeMinionInSlot,resolveDeaths,gainArmor,cleanupEndOfTurn} from '../effects';
import {HEROIC_MONUMENT,ANIMAL_GRAVE,FOREST_WRATH,WILD_WRATH,isMonoYellow,weightedYellow} from '../batchTwenty';
import {withInstanceManaCost} from '../mana';
import {projectStateForSeat} from '../../../server/projection';
import type {GameState,PlayerId} from '../types';

const card=(cardId:string,instanceId=cardId)=>({cardId,instanceId});
const creature=(s:GameState,side:PlayerId,slot:number,id='glo-grn-006')=>placeMinionInSlot(s,side,getCardDef(id),side+slot,slot);
const play=(s:GameState,instanceId='cast',slotIndex?:number)=>dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId,slotIndex}).state;
const pick=(s:GameState,...instanceIds:string[])=>dispatchAction(s,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds}).state;
function setup(id:string){
 const s=createCardPractice(id,41)!;
 for(const p of Object.values(s.players)){p.board.fill(null);p.deck=[];p.graveyard=[];p.hand=[];p.field=null;}
 const p=s.players.player;p.hand=[card(id,'cast')];
 return {s,p};
}
function field(points:number){
 const {s}=setup(HEROIC_MONUMENT);const q=play(s),p=q.players.player;
 p.field!.heroicPoints=points;
 return {q,p,choose:(state:GameState)=>dispatchAction(state,{type:'ACTIVATE_ABILITY',sourceKind:'FIELD',playerId:'player',abilityId:'monument-heroism',instanceId:p.field!.instanceId}).state};
}

describe('Web batch 20: Citadel monuments and ancient woodland',()=>{
 it('mobilizes eligible non-Legendary mono-Yellow units and permanently buffs all on board per missing slot',()=>{
  const {s}=setup('ccr-yellow-126');
  const old=[0,1,2,3,4].map(slot=>creature(s,'player',slot));
  const q=play(s),p=q.players.player;
  expect(p.board.filter(Boolean)).toHaveLength(7);
  for(const [slot,m] of old.entries()){
   const after=p.board[slot]!;
   expect(after.maxHealth-m.maxHealth+after.attack-m.attack).toBe(5);
  }
  for(const m of p.board.slice(5)){
   const def=getCardDef(m!.cardId);
   expect(isMonoYellow(def)).toBe(true);expect(def.rarity).not.toBe('LEGENDARY');
   expect(m!.attack-def.attack!+m!.maxHealth-def.health!).toBe(5);
  }
 });
 it('maps royal and monument rolls to exact rarity brackets',()=>{
  expect([0,69,70,89,90,99].map(n=>weightedYellow(n))).toEqual(['COMMON','COMMON','RARE','RARE','EPIC','EPIC']);
  expect([0,79,80,94,95,99].map(n=>weightedYellow(n,true))).toEqual(['COMMON','COMMON','RARE','RARE','EPIC','EPIC']);
 });
 it('Imperial Command draws 3, discounts Yellow pips in order and an off-color card still uses its turn in line',()=>{
   const {s,p}=setup('ccr-yellow-128');
   p.deck=[card('ccr-yellow-010','yellow1'),card('glo-grn-006','green'),card('ccr-yellow-045','yellow2')];
   let q=play(s);expect(q.players.player.imperialDiscounts).toEqual([4,3,2]);
   expect(q.players.player.hand.map(c=>c.instanceId)).toEqual(['yellow1','green','yellow2']);
   let prev=q.players.player.manaPool.YELLOW;
   q=play(q,'yellow1',2);
   expect(q.players.player.manaPool.YELLOW).toBe(prev-Math.max(0,getCardDef('ccr-yellow-010').cost-4));
   q=play(q,'green',3);expect(q.players.player.imperialDiscounts).toEqual([2]);
   prev=q.players.player.manaPool.YELLOW;
   q=play(q,'yellow2',4);
   expect(q.players.player.manaPool.YELLOW).toBe(prev-Math.max(0,getCardDef('ccr-yellow-045').cost-2));
   expect(q.players.player.imperialDiscounts).toEqual([]);
 });
 it('Monument accrues based on own actual deaths, and doubles one positive hero armor gain only',()=>{
  const {q,p,choose}=field(1);const own=creature(q,'player',2),enemy=creature(q,'ai',2);
  resolveDeaths(q,[],new Set([own.instanceId,enemy.instanceId]));
  expect(p.field!.heroicPoints).toBe(2);
  const pending=choose(q);expect(pending.pendingBoardKeepChoice?.eligibleInstanceIds).toEqual(['monument-double']);
  expect(()=>pick(pending,'monument-reward')).toThrow();
  const done=pick(pending,'monument-double'),d=done.players.player;
  expect(d.field!.heroicPoints).toBe(0);
  expect(canActivateAbility(done,'player','FIELD',d.field!.instanceId,'monument-heroism').valid).toBe(false);
  const before=d.hero.armor;
  gainArmor(done,'player',{kind:'HERO',playerId:'player'},3,[]);
  gainArmor(done,'player',{kind:'HERO',playerId:'player'},2,[]);
  expect(d.hero.armor).toBe(before+8);
 });
 it('Monument discounts two identified cards in hand with an effective total floor of one and no opponent disclosure',()=>{
  const {q,p,choose}=field(4);
  p.hand=[card('ccr-yellow-010','a'),card('ccr-yellow-045','b'),card('glo-grn-006','no')];
  const set=pick(choose(q),'monument-discount');
  expect(set.pendingBoardKeepChoice?.privateCards?.map(c=>c.instanceId)).toEqual(['a','b']);
  expect(projectStateForSeat(set,'ai').pendingBoardKeepChoice?.privateCards).toBeUndefined();
  expect(()=>pick(set,'b','no')).toThrow();
  const done=pick(set,'a','b'),d=done.players.player;
  expect(d.field!.heroicPoints).toBe(0);
  for(const c of d.hand.slice(0,2)){
   const base=getCardDef(c.cardId);
   expect(withInstanceManaCost(base,c,done,'player').cost).toBe(Math.max(1,base.cost-2));
  }
 });
 it('Monument buff expires and its reward gives armor and one eligible card',()=>{
  const {q,choose}=field(8);const m=creature(q,'player',3);
  const temp=pick(choose(q),'monument-buff');
  expect(temp.players.player.board[3]!.attack).toBe(m.attack+2);
  cleanupEndOfTurn(temp,[],'player');
  expect(temp.players.player.board[3]!.attack).toBe(m.attack);
  const reward=pick(choose(q),'monument-reward');
  expect(reward.players.player.hero.armor-q.players.player.hero.armor).toBe(12);
  const gained=getCardDef(reward.players.player.hand[0]!.cardId);
  expect(isMonoYellow(gained)).toBe(true);expect(gained.rarity).not.toBe('LEGENDARY');
 });
 it.each([[8,[FOREST_WRATH]],[16,[WILD_WRATH]],[24,[FOREST_WRATH,WILD_WRATH]]] as const)
 ('Barrow requires exactly %s real Green creatures for its chosen reward', (n,gains)=>{
   const {s,p}=setup(ANIMAL_GRAVE);
   expect(canPlayCard(s,'player','cast').valid).toBe(false);
   p.graveyard=[card('dec12-black-002','off-color'),...Array.from({length:24},(_,i)=>card('ccr-green-023','green'+i))];
   const pending=play(s);
   expect(()=>pick(pending,...Array.from({length:n-1},(_,i)=>'green'+i))).toThrow();
   expect(()=>pick(pending,'off-color',...Array.from({length:n-1},(_,i)=>'green'+i))).toThrow();
   const d=pick(pending,...Array.from({length:n},(_,i)=>'green'+i)).players.player;
   expect(d.hand.map(c=>c.cardId)).toEqual(gains);
   expect(d.graveyard.filter(c=>c.cardId==='ccr-green-023')).toHaveLength(24-n);
 });
 it('Wrath tokens apply exactly 3-damage Bleeding or temporary +3 attack',()=>{
   const {s}=setup(ANIMAL_GRAVE);
   s.players.player.hand=[card(FOREST_WRATH,'forest'),card(WILD_WRATH,'wild')];
   const own=creature(s,'player',2);
   creature(s,'ai',2);creature(s,'ai',3).diveState={level:'ABYSSAL'};
   let q=play(s,'forest');expect(q.players.ai.board[2]!.statuses.bleedingDamage).toEqual([3]);
   expect(q.players.ai.board[3]!.statuses.bleeding).toBe(0);
   q=play(q,'wild');expect(q.players.player.board[2]!.attack).toBe(own.attack+3);
   cleanupEndOfTurn(q,[],'player');expect(q.players.player.board[2]!.attack).toBe(own.attack);
 });
});
