import {describe,it,expect} from 'vitest';
import {findCardDef,getAllCards,type GameEvent} from '@/engine';
import {planRedLiteSpell,redLiteTier,redLiteFrame,redLiteLifetime,planRedLiteDeferredImpact} from '../redLite';
import {planSpellShowcase} from '../spellShowcase';
import type {SpellAnchors} from '../spellShowcase';
const anchors:SpellAnchors={
 hero:side=>({x:100,y:side==='player'?400:50}),
 board:side=>({x:100,y:side==='player'?350:100,width:400}),
 target:t=>t.kind==='MINION'?{x:t.instanceId==='a'?200:300,y:210}:{x:100,y:t.playerId==='player'?400:50},
 slot:(side,index)=>({x:index*40+40,y:side==='player'?300:150}),
 draw:()=>({x:130,y:430}),
};
type Cast=Extract<GameEvent,{type:'SPELL_CAST'}>;
const cast=(num:number,playerId:'player'|'ai'='player'):Cast=>({id:'cast',type:'SPELL_CAST',playerId,instanceId:'source',cardId:'gbr-v2-red-'+String(num).padStart(3,'0')});
const hit=(event:Cast,instanceId:string,id='hit'):Extract<GameEvent,{type:'DAMAGE_DEALT'}>=>({id,type:'DAMAGE_DEALT',sourcePlayerId:event.playerId,sourceCardId:event.cardId,sourceInstanceId:event.instanceId,target:{kind:'MINION',instanceId},amount:3,remainingHp:2});
const plan=(event:Cast,events:GameEvent[]=[])=>planSpellShowcase(findCardDef(event.cardId)!,event,anchors,[event,...events]);
describe('lower rarity Red Grok spells',()=>{
 it('covers exactly all active red lower spells, including generated tokens, and never Legendary',()=>{
  const cards=getAllCards().filter(c=>!c.retired&&redLiteTier(c));
  expect(cards).toHaveLength(55);
  expect(cards.filter(c=>c.collectible)).toHaveLength(51);
  for(const card of cards){
   const event={...cast(1),cardId:card.id};
   const cues=planSpellShowcase(card,event,anchors,[event]);
   expect(cues.length).toBeGreaterThan(0);
   expect(cues.every(c=>c.redLite?.tier===card.rarity)).toBe(true);
  }
  expect(redLiteTier(findCardDef('gbr-v2-red-130')!)).toBeUndefined();
  expect(redLiteTier(findCardDef('gbr-v2-blue-130')!)).toBeUndefined();
 });
 it('flies to only actual targets, on the correct side including opponent cast',()=>{
  const e=cast(35,'ai'),cues=plan(e,[hit(e,'a'),hit(e,'b','two'),hit(e,'b','duplicate')]);
  expect(cues).toHaveLength(2);
  expect(cues.map(c=>c.at)).toEqual([{x:200,y:210},{x:300,y:210}]);
  expect(cues.every(c=>c.redLite?.kind==='impact'&&c.from?.y===100)).toBe(true);
 });
 it('shows one portal per actually summoned slot, not an unfilled or blocked slot',()=>{
  const e=cast(42);
  const summon:Extract<GameEvent,{type:'MINION_SUMMONED'}>={id:'summon',type:'MINION_SUMMONED',playerId:'player',instanceId:'a',cardId:'gbr-v2-red-013',boardIndex:1,slotIndex:1,attack:3,health:1,keywords:[],isToken:true};
  expect(plan(e,[summon,{...summon,id:'second',slotIndex:3,boardIndex:3}]).map(c=>c.redLite?.kind)).toEqual(['summon','summon']);
  expect(plan(e).map(c=>c.redLite?.kind)).toEqual(['ritual']);
 });
 it('does not pre-empt choice or delayed hit, renders real later impact only',()=>{
  const pending=cast(108);
  expect(plan(pending).map(c=>c.redLite?.kind)).toEqual(['ritual']);
  const meteor=cast(106);
  expect(planRedLiteDeferredImpact(hit(meteor,'a'),{x:0,y:0})?.redLite?.kind).toEqual('meteor');
  expect(planRedLiteDeferredImpact({...hit(meteor,'a'),amount:0},{x:0,y:0})).toBeUndefined();
  expect(planRedLiteDeferredImpact(hit(cast(132),'a'),{x:0,y:0})).toBeUndefined();
 });
 it('red pressure rewards only after actual resolution; no reward for no result',()=>{
  const e=cast(82),card=findCardDef(e.cardId)!;
  const re:GameEvent={id:'reward',type:'RESOURCE_GAINED',sourceCardId:e.cardId,playerId:'player',amount:1,newTotal:1,color:'RED'};
  expect(plan(e).map(c=>c.redLite?.kind)).toEqual(['ritual']);
  expect(planRedLiteSpell(card,e,anchors,[re],true)?.map(c=>c.redLite?.kind)).toEqual(['mana']);
  expect(planRedLiteSpell(card,e,anchors,[],true)).toEqual([]);
 });
 it('rarities scale up modestly and end cleanly while motion advances',()=>{
  const c={tier:'COMMON',kind:'impact'} as const,r={...c,tier:'RARE'} as const,e={...c,tier:'EPIC'} as const;
  expect(redLiteLifetime(c)).toBeLessThan(redLiteLifetime(r));
  expect(redLiteLifetime(r)).toBeLessThan(redLiteLifetime(e));
  expect(redLiteFrame(e,100,true)).toBeNull();
  expect(redLiteFrame(e,500,true)?.index).toBeLessThan(redLiteFrame(e,1000,true)!.index);
  expect(redLiteFrame(e,1199,true)!.alpha).toBeLessThan(.01);
  expect(redLiteFrame(e,1200,true)).toBeNull();
 });
});
