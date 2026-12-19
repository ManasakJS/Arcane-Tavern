import {describe,expect,it} from 'vitest';
import {createCardPractice} from '../cardPractice';
import {getCardDef,getCollectibleCards} from '../cardRegistry';
import {dispatchAction} from '../reducer';
import {getBoardSlotPairOptions,canPlayCard} from '../validation';
import {instanceManaCost} from '../mana';
import {planSpellShowcase} from '@/vfx/spellShowcase';
import type {BoardSlotPair,CardInstance} from '../types';
const F='dec13-frost-021',W='dec11-blue-046';
const card=(cardId:string,instanceId:string):CardInstance=>({cardId,instanceId});
const setup=(k:string)=>{
 const id='ccr-'+k,s=createCardPractice(id,45)!,p=s.players.player,foe=s.players.ai,inst=p.hand.find(c=>c.cardId===id)!;
 const cast=(boardSlotPair?:BoardSlotPair)=>dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:inst.instanceId,boardSlotPair});
 return {id,s,p,foe,inst,cast};
};
describe('Sixth web card batch',()=>{
 it('only tapped Fields are selectable and only that Field untaps, preserving hard once-per-turn limits',()=>{
  const {s,p,foe,inst,cast,id}=setup('yellow-078'),def=getCardDef(id);
  p.field!.activatedUsedThisTurn=true;
  foe.field={...p.field!,ownerId:'ai',instanceId:'other-field',tapped:false};
  expect(getBoardSlotPairOptions('player',def.boardSlotPair!,s)).toEqual([{side:'player',startIndex:0}]);
  expect(()=>cast({side:'ai',startIndex:0})).toThrow();
  expect(()=>cast({side:'player',startIndex:1})).toThrow();
  foe.field.tapped=true;
  const {state,events}=cast({side:'ai',startIndex:0});
  expect(state.players.ai.field).toMatchObject({tapped:false,activatedUsedThisTurn:true});
  expect(state.players.player.field?.tapped).toBe(true);
  const untap=events.find(e=>e.type==='FIELD_UNTAPPED');
  expect(untap).toMatchObject({ownerId:'ai',instanceId:'other-field'});
  const ce=events.find(e=>e.type==='SPELL_CAST')!;
  expect(planSpellShowcase(def,ce,{hero:()=>null,target:()=>null,board:()=>null,field:()=>({x:112,y:138})},events)[0]?.at).toEqual({x:112,y:138});
  p.field!.tapped=false;foe.field.tapped=false;
  expect(canPlayCard(s,'player',inst.instanceId).valid).toBe(false);
 });
 it('muster draws only printed cost 0 or 1 creatures, permanently discounts yellow only',()=>{
  const {p,cast}=setup('yellow-111');
  p.deck=[card('ccr-yellow-077','spell'),card('ccr-blue-019','blue'),...Array.from({length:5},(_,i)=>card('dawn_squire','dawn'+i))];
  const q=cast().state.players.player;
  expect(q.hand.map(c=>c.instanceId)).toEqual(['blue','dawn0','dawn1','dawn2']);
  expect(instanceManaCost(getCardDef('ccr-blue-019'),q.hand[0]).cost).toBe(1);
  expect(q.hand.slice(1).every(c=>instanceManaCost(getCardDef(c.cardId),c).cost===0&&c.coloredManaDiscount?.YELLOW===1)).toBe(true);
  expect(q.deck.map(c=>c.instanceId)).toEqual(['spell','dawn3','dawn4']);
 });
 it('nature makes two real wild Food cards',()=>{
  const q=setup('green-040').cast().state.players.player;
  expect(q.hand).toHaveLength(2);
  expect(q.hand.every(c=>['glo-pdf-tok-fruit','glo-tok-grn-boar-meat','dec13-green-007','red-rework-raw-meat'].includes(c.cardId))).toBe(true);
 });
 it('gathering makes four per rarity of true mono-green and actually draws three',()=>{
  const {p,cast}=setup('green-147');p.deck=[];
  const q=cast().state.players.player, whole=[...q.deck,...q.hand,...q.graveyard.filter(c=>!p.graveyard.some(x=>x.instanceId===c.instanceId) && c.cardId!=='ccr-green-147')];
  expect(q.hand).toHaveLength(3);
  expect(whole).toHaveLength(12);
  for(const rarity of ['COMMON','RARE','EPIC'])expect(whole.filter(c=>getCardDef(c.cardId).rarity===rarity)).toHaveLength(4);
  expect(new Set(whole.map(c=>c.cardId)).size).toBe(12);
  expect(whole.every(c=>{const d=getCardDef(c.cardId);return d.color==='GREEN'&&d.type==='CREATURE'&&d.manaCost.generic===0&&Object.keys(d.manaCost.colored).join(',')==='GREEN';})).toBe(true);
 });
 it('current reduces exactly two distinct Blue-payable hand cards',()=>{
  const {p,cast}=setup('blue-041');
  p.hand.push(card('dawn_squire','untouched'),{...card('ccr-blue-019','free'),coloredManaDiscount:{BLUE:1}});
  const q=cast().state.players.player;
  expect(q.hand.filter(c=>c.instanceId!=='free'&&c.coloredManaDiscount?.BLUE===1)).toHaveLength(2);
  expect(q.hand.find(c=>c.instanceId==='untouched')?.coloredManaDiscount).toBeUndefined();
  expect(q.hand.find(c=>c.instanceId==='free')?.coloredManaDiscount?.BLUE).toBe(1);
 });
 it.each([['blue-049',F,1],['blue-050',W,1],['blue-056',F,2],['blue-056',W,2]] as const)('%s creates the correct active knife id',(key,token,count)=>{
  const {cast}=setup(key);
  expect(cast().state.players.player.hand.filter(c=>c.cardId===token)).toHaveLength(count);
 });
 it('the actual match reducer combines the two stances in hand without discarding or adding grave resources',()=>{
  const {p,foe,cast}=setup('blue-041');
  p.hand.push(card('ccr-blue-049','player-f'),card('ccr-blue-050','player-w'));
  foe.hand.push(card('ccr-blue-049','foe-f'));
  const r=cast().state;
  expect(r.players.player.hand.filter(c=>c.cardId==='ccr-blue-056')).toHaveLength(1);
  expect(r.players.player.hand.some(c=>['player-f','player-w'].includes(c.instanceId))).toBe(false);
  expect(r.players.player.graveyard.some(c=>['player-f','player-w'].includes(c.instanceId))).toBe(false);
  expect(r.players.ai.hand.some(c=>c.instanceId==='foe-f')).toBe(true);
  expect(getCollectibleCards().some(c=>c.id==='ccr-blue-056')).toBe(false);
 });
 it('return pulls existing same instances with individual caps and does not take the rival grave',()=>{
  const {p,foe,cast}=setup('blue-095');
  p.graveyard=[...Array.from({length:4},(_,i)=>card(W,'water'+i)),card(F,'ice0')];
  foe.graveyard=[card(F,'enemy')];
  const q=cast().state;
  expect(q.players.player.hand.map(c=>c.instanceId)).toEqual(['water0','water1','water2','ice0']);
  expect(q.players.player.graveyard.some(c=>c.instanceId==='water3')).toBe(true);
  expect(q.players.ai.graveyard).toContainEqual(card(F,'enemy'));
 });
 it('tax applies to each existing own grave creature, not spells or rival cards, and actually changes cost',()=>{
  const {p,foe,cast}=setup('black-087');
  p.graveyard=[card('dawn_squire','a'),card('dawn_squire','b'),card('ccr-blue-045','spell')];
  foe.graveyard=[card('dawn_squire','enemy')];
  const q=cast().state;
  for(const id of ['a','b'])expect(instanceManaCost(getCardDef('dawn_squire'),q.players.player.graveyard.find(c=>c.instanceId===id)).manaCost.colored).toEqual({YELLOW:1,BLACK:1});
  expect(q.players.player.graveyard.find(c=>c.instanceId==='spell')?.coloredManaDiscount).toBeUndefined();
  expect(q.players.ai.graveyard[0].coloredManaDiscount).toBeUndefined();
 });
});
