import { describe,expect,it } from 'vitest';
import { buildLegacyCardScenario as createCardPractice } from './legacyCardScenario';
import { dispatchAction, getCardDef, getCollectibleCards, getEffectiveCreatureStats } from '..';
import { drawCards, placeMinionInSlot } from '../effects';
import type { GameEvent } from "../events";
const id=(n:number)=>'dec13-green-'+String(n).padStart(3,'0');
describe('Dec 13 green wave',()=>{
 it('moves piercing to flank and replaces Haste on Rhino and Leopard',()=>{
  expect(getCardDef('glo-grn-011')).toMatchObject({keywords:['TRAMPLE'],positionRule:{kind:'FLANK',grantKeywords:['ARMOR_PIERCE']}});
  expect(getCardDef('glo-grn-011').onDamageStatuses).toBeUndefined();
  expect(getCardDef('glo-grn-006')).toMatchObject({keywords:[],onDamageStatuses:{bleeding:1}});
  expect(getCardDef('glo-grn-013')).toMatchObject({keywords:['HASTE'],attack:5,health:5});
 });
 it('adds the unambiguous creatures and spell with printed stats',()=>{
  expect(getCardDef(id(2))).toMatchObject({cost:3,rarity:'COMMON',attack:3,health:1,keywords:['FLYING']});
  expect(getCardDef(id(10))).toMatchObject({keywords:['REACH'],positionRule:{kind:'FLANK',grantKeywords:['VIGILANCE']}});
  expect(getCardDef(id(11)).finalTrigger).toEqual([{type:'DRAW_CARDS',count:1}]);
  expect(getCardDef(id(18))).toMatchObject({cost:6,attack:2,health:8,keywords:['REACH']});
  expect(getCardDef(id(20))).toMatchObject({type:'SORCERY',targetRequirement:'ANY_MINION',effects:[{type:'DAMAGE',amount:3}]});
  expect(getCardDef(id(24)).nightBonus?.attackBonus).toBe(1);
 });
 it('increases maximum green mana without refilling current mana',()=>{
  const s=createCardPractice(id(3),123)!;
  s.players.player.board.fill(null);
  const p=s.players.player;
  p.maxManaPool.GREEN=10;p.manaPool.GREEN=10;
  const a=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:p.hand[0]!.instanceId,slotIndex:2});
  expect(a.state.players.player.maxManaPool.GREEN).toBe(11);
  expect(a.state.players.player.manaPool.GREEN).toBe(7);
 });
 it('Turtle draws only a Field and permanently buffs only its friendly Walls',()=>{
  const s=createCardPractice(id(1),123)!;
  for(const p of Object.values(s.players)) p.board.fill(null);
  const p=s.players.player;
  p.maxManaPool.GREEN=15;p.manaPool.GREEN=15;
  p.deck=[{cardId:id(2),instanceId:'deck-bee'},{cardId:'emerald_canopy_field',instanceId:'field'}];
  placeMinionInSlot(s,'player',getCardDef(id(25)),'wall-friend',0);
  placeMinionInSlot(s,'player',getCardDef(id(2)),'non-wall-friend',1);
  placeMinionInSlot(s,'ai',getCardDef(id(25)),'wall-enemy',0);
  const a=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:p.hand[0]!.instanceId,slotIndex:2}).state;
  expect(a.players.player.hand.map(c=>c.instanceId)).toEqual(['field']);
  expect(a.players.player.deck.map(c=>c.instanceId)).toEqual(['deck-bee']);
  expect(a.players.player.board.slice(0,3).map(c=>c?.maxHealth)).toEqual([11,1,18]);
  expect(a.players.ai.board[0]?.maxHealth).toBe(7);
  expect(a.players.player.maxManaPool.GREEN).toBe(17);
 });
 it('buffs only friendly creature cards already in hand',()=>{
  const s=createCardPractice(id(25),123)!;
  s.players.player.board.fill(null);
  const p=s.players.player;
  p.hand.push({cardId:id(2),instanceId:'bee'},{cardId:id(20),instanceId:'spell'});
  const a=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:p.hand[0]!.instanceId,slotIndex:2});
  expect(a.state.players.player.hand.find(c=>c.instanceId==='bee')).toMatchObject({handAttackBonus:1,handHealthBonus:1});
  expect(a.state.players.player.hand.find(c=>c.instanceId==='spell')?.handHealthBonus).toBeUndefined();
 });
 it('removes the common Gorilla only, not the Epic one',()=>{
  const collectible=new Set(getCollectibleCards().map(c=>c.id));
  expect(getCardDef('glo-pdf-tok-silverback').retired).toBe(true);
  expect(collectible.has('glo-grn-013')).toBe(true);
  expect(getCardDef('epoch_raptor').retired).toBe(true);
 });
 it('boosts wolves by name and does not buff enemies',()=>{
  const s=createCardPractice(id(23),123)!;
  for (const p of Object.values(s.players)) p.board.fill(null);
  const silver=placeMinionInSlot(s,'player',getCardDef(id(23)),'silver',1);
  const wolf=placeMinionInSlot(s,'player',getCardDef('glo-grn-003'),'wolf',2);
  const foe=placeMinionInSlot(s,'ai',getCardDef('glo-grn-003'),'foe',2);
  expect(getEffectiveCreatureStats(s,silver).attack).toBe(silver.attack+1);
  expect(getEffectiveCreatureStats(s,wolf).health).toBe(wolf.health+1);
  expect(getEffectiveCreatureStats(s,foe).attack).toBe(foe.attack);
 });
 it('gives Trample to its own Hydras and fills at most the available slots',()=>{
  const s=createCardPractice(id(12),123)!;
  for(const p of Object.values(s.players))p.board.fill(null);
  const egg=getCardDef('dec11-grn-hydra-egg');
  const foe=placeMinionInSlot(s,'ai',egg,'foe-egg',2);
  for(let i=0;i<2;i++)placeMinionInSlot(s,'player',getCardDef(id(2)),'bee-'+i,i);
  const p=s.players.player;
  const a=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:p.hand[0]!.instanceId}).state;
  const hydras=a.players.player.board.filter(m=>m?.cardId==='dec11-grn-hydra-one-head');
  expect(hydras).toHaveLength(Math.min(4,p.board.length-2));
  expect(getEffectiveCreatureStats(a,hydras[0]!).keywords).toContain('TRAMPLE');
  expect(getEffectiveCreatureStats(a,foe).keywords).not.toContain('TRAMPLE');
 });
 it('only discounts the three newly generated Tigers, including a Tiger drawn immediately',()=>{
  const s=createCardPractice(id(8),123)!;
  const p=s.players.player;
  p.deck=[{cardId:'glo-grn-010',instanceId:'original'}];
  const a=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:p.hand[0]!.instanceId}).state.players.player;
  const tigers=[...a.deck,...a.hand].filter(x=>x.cardId==='glo-grn-010');
  expect(tigers).toHaveLength(4);
  expect(tigers.find(x=>x.instanceId==='original')?.coloredManaDiscount).toBeUndefined();
  expect(tigers.filter(x=>x.coloredManaDiscount?.GREEN===3)).toHaveLength(3);
 });
});

describe('Confirmed green draw and summon rules',()=>{
 it('automatically casts every drawn Meat, then draws the next non-Meat card',()=>{
  const s=createCardPractice(id(8),123)!;
  const p=s.players.player;
  p.deck=[{cardId:id(7),instanceId:'meat-1'},{cardId:id(7),instanceId:'meat-2'},{cardId:id(2),instanceId:'bee'}];
  p.graveyard=[];
  p.hero.hp=10;
  const events:GameEvent[]=[];
  expect(drawCards(s,'player',1,events).map(x=>x.instanceId)).toEqual(['bee']);
  expect(events.filter(e=>e.type==='SPELL_CAST').map(e=>e.cardId)).toEqual([id(7),id(7)]);
  expect(p.graveyard.map(x=>x.instanceId)).toEqual(['meat-1','meat-2']);
  expect(p.hero.hp).toBeGreaterThanOrEqual(12);
  expect(p.hero.hp).toBeLessThanOrEqual(14);
  expect(p.fatigueCounter).toBe(0);
 });
 it('continues from the top after auto-casting a specifically drawn token, without granting resources',()=>{
  const s=createCardPractice(id(8),123)!;
  const p=s.players.player;
  p.deck=[{cardId:id(2),instanceId:'top'},{cardId:id(7),instanceId:'selected-meat'},{cardId:id(7),instanceId:'more-meat'}];
  p.hero.hp=39;
  const assets={...p.resources};
  const events:GameEvent[]=[];
  expect(drawCards(s,'player',2,events,1).map(x=>x.instanceId)).toEqual(['top']);
  expect(events.filter(e=>e.type==='SPELL_CAST').map(e=>e.cardId)).toEqual([id(7),id(7)]);
  expect(events.filter(e=>e.type==='FATIGUE_DAMAGE')).toHaveLength(1);
  expect(p.resources).toEqual(assets);
  expect(p.hero.hp).toBe(39);
 });
 it('only fills available slots with Epic then Rare, skips ETBs and cannot summon from other colors',()=>{
  const s=createCardPractice(id(9),123)!;
  const p=s.players.player;
  p.board.fill(null);
  for(let i=0;i<p.board.length-2;i++)placeMinionInSlot(s,'player',getCardDef(id(2)),'occupant-'+i,i);
  const out=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:p.hand[0]!.instanceId});
  expect(out.state.players.player.board.slice(-2).map(m=>getCardDef(m!.cardId).rarity)).toEqual(['EPIC','RARE']);
  for (const m of out.state.players.player.board.slice(-2)) {
   expect(getCardDef(m!.cardId)).toMatchObject({color:'GREEN',type:'CREATURE',collectible:true});
   expect(getCardDef(m!.cardId).cost).toBeLessThanOrEqual(8);
  }
  expect(out.events.some(e=>e.type==='MANA_UPDATED' && e.playerId==='ai')).toBe(false);
 });
});

describe('Green Mushroom and Web',()=>{
 it('grants the Poison keyword while poisoning only the chosen friendly creature',()=>{
  const s=createCardPractice(id(5),123)!;
  const p=s.players.player;
  p.board.fill(null);
  s.players.ai.board.fill(null);
  placeMinionInSlot(s,'player',getCardDef(id(11)),'chosen',1);
  placeMinionInSlot(s,'player',getCardDef(id(11)),'other',2);
  placeMinionInSlot(s,'ai',getCardDef(id(11)),'enemy',1);
  const result=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:p.hand[0]!.instanceId,target:{kind:'MINION',instanceId:'chosen'}});
  expect(result.events).toContainEqual(expect.objectContaining({type:'STATUS_APPLIED',status:'poison',amount:1,target:{kind:'MINION',instanceId:'chosen'}}));
  const out=result.state;
  expect(out.players.player.board[1]).toMatchObject({statuses:{poison:3}});
  expect(out.players.player.board[1]!.keywords).toContain('INFLICT_POISON');
  expect(out.players.player.board[2]!.statuses.poison).toBe(0);
  expect(out.players.ai.board[1]!.statuses.poison).toBe(0);
 });
 it('grounds a selected enemy creature for this turn and the next, then restores Flying',()=>{
  const s=createCardPractice(id(22),123)!;
  const p=s.players.player;
  s.players.ai.board.fill(null);
  placeMinionInSlot(s,'ai',getCardDef(id(2)),'bird',1);
  placeMinionInSlot(s,'ai',getCardDef(id(2)),'other',2);
  const grounded=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:p.hand[0]!.instanceId,target:{kind:'MINION',instanceId:'bird'}}).state;
  const first=grounded.players.ai.board[1]!, second=grounded.players.ai.board[2]!;
  expect(getEffectiveCreatureStats(grounded,first).keywords).not.toContain('FLYING');
  expect(getEffectiveCreatureStats(grounded,second).keywords).toContain('FLYING');
  const next={...grounded,turnNumber:grounded.turnNumber+1};
  expect(getEffectiveCreatureStats(next,first).keywords).not.toContain('FLYING');
  expect(getEffectiveCreatureStats({...next,turnNumber:next.turnNumber+1},first).keywords).toContain('FLYING');
 });
});
