import {describe,it,expect} from 'vitest';
import {createCardPractice} from '../cardPractice';
import {getCardDef,getCollectibleCards} from '../cardRegistry';
import {dispatchAction} from '../reducer';
import {applyDamage,placeMinionInSlot,startTurn} from '../effects';
import {applyOnDamageStatuses} from '../combat';
import {canPlayCard} from '../validation';
import {getMaxAffordableX,withInstanceManaCost} from '../mana';
import type {GameState,PlayerId} from '../types';
import type {GameEvent} from '../events';
const ref=(instanceId:string)=>({kind:'MINION' as const,instanceId});
const setup=(id:string)=>{const s=createCardPractice(id,31)!;return {s,p:s.players.player,e:s.players.ai,card:s.players.player.hand[0]};};
const cast=(s:GameState,instanceId:string,target?:string,xValue?:number)=>dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId,
 ...(target?{target:ref(target)}:{}),...(xValue!==undefined?{xValue}:{})});
const hit=(s:GameState,side:PlayerId,id:string,amount:number,events:GameEvent[]=[])=>applyDamage(s,side,undefined,undefined,ref(id),amount,events);
const fresh=(s:GameState,side:PlayerId,id:string,slotIndex:number)=>placeMinionInSlot(s,side,getCardDef(id),side+'-'+slotIndex,slotIndex);
describe('Arcane Web round twelve',()=>{
 it.each([['ccr-blue-033',2,0],['ccr-blue-034',0,1],['ccr-blue-059',2,1]] as const)('%s only adds status on combat HP contact and does not affect overflow',(id,wet,freeze)=>{
  const {s,p,e,card}=setup(id);p.board.fill(null);e.board.fill(null);
  const a=fresh(s,'player','dawn_squire',0),b=fresh(s,'ai','dawn_squire',1);
  expect(()=>cast(s,card.instanceId,b.instanceId)).toThrow();
  const q=cast(s,card.instanceId,a.instanceId).state,active=q.players.player.board[0]!,enemy=q.players.ai.board[1]!;
  applyOnDamageStatuses(q,'player',active,ref(b.instanceId),0,[]);
  expect(enemy.statuses).toMatchObject({wet:0,freeze:0});
  applyOnDamageStatuses(q,'player',active,ref(b.instanceId),1,[],true);
  expect(enemy.statuses).toMatchObject({wet:0,freeze:0});
  applyOnDamageStatuses(q,'player',active,ref(b.instanceId),1,[]);
  expect(enemy.statuses).toMatchObject({wet,freeze});
 });
 it('the two school spells combine into one generated card; established blade families stay separate',()=>{
  const {s,p,card}=setup('ccr-green-110');
  p.hand.push({cardId:'ccr-blue-033',instanceId:'w'},{cardId:'ccr-blue-034',instanceId:'i'},{cardId:'ccr-blue-096',instanceId:'g'});
  const q=cast(s,card.instanceId).state;
  expect(q.players.player.hand.map(c=>c.cardId)).toEqual(['ccr-blue-059','ccr-blue-096']);
  expect(getCollectibleCards().some(c=>c.id==='ccr-blue-059')).toBe(false);
  expect(q.players.player.graveyard.some(c=>c.instanceId==='w'||c.instanceId==='i')).toBe(false);
 });
 it('Water Reserve spends exact Blue X with a cap at 20 and a count of only the caster’s turns',()=>{
  const {s,p,card}=setup('ccr-blue-047');p.manaPool.BLUE=40;p.hero.hp=20;
  expect(canPlayCard(s,'player',card.instanceId,21).valid).toBe(false);
  expect(getMaxAffordableX(p.manaPool,getCardDef(card.cardId).manaCost)).toBe(20);
  const q=cast(s,card.instanceId,undefined,5).state;const use=q.players.player;
  expect(use.manaPool.BLUE).toBe(35);
  expect(use.waterRations).toEqual([{turns:2,heal:2}]);
  for(const side of ['ai','player','ai'] as const){
   q.turnNumber++;q.activePlayer=side;startTurn(q,side,[]);
   expect(q.players.player.hand.some(c=>c.cardId==='ccr-blue-058')).toBe(false);
  }
  q.turnNumber++;q.activePlayer='player';startTurn(q,'player',[]);
  const owner=q.players.player, token=owner.hand.find(c=>c.cardId==='ccr-blue-058')!;
  expect(withInstanceManaCost(getCardDef(token.cardId),token).descriptionEn).toContain('2 HP');
  expect(token.reservedWaterHeal).toBe(2);
  q.turnStep='MAIN_1';
  const out=cast(q,token.instanceId).state;
  expect(out.players.player.hero.hp).toBe(22);
  expect(getCollectibleCards().some(c=>c.id===token.cardId)).toBe(false);
 });
 it('Predator ignores armor-only hits and enemy hero hits and fires once across an AoE turn',()=>{
  const {s,p,e}=setup('ccr-green-099');p.board.fill(null);e.board.fill(null);
  const bear=fresh(s,'player','ccr-green-099',1),b=fresh(s,'ai','dawn_squire',0),c=fresh(s,'ai','dawn_squire',1);
  b.health=b.maxHealth=15;b.armor=1;c.health=c.maxHealth=15;
  const events:GameEvent[]=[];hit(s,'player',b.instanceId,1,events);
  applyDamage(s,'player',undefined,undefined,{kind:'HERO',playerId:'ai'},1,events);
  expect(bear.predatorUses??0).toBe(0);
  hit(s,'player',b.instanceId,1,events);hit(s,'player',c.instanceId,1,events);
  expect(bear.predatorUses).toBe(1);
  for(let i=0;i<4;i++){s.turnNumber++;hit(s,'player',b.instanceId,1,events);}
  expect(bear.predatorUses).toBe(3);
  expect(bear.keywords.filter(k=>k!=='PREDATOR')).toHaveLength(3);
  expect(new Set(bear.keywords).size).toBe(4);
 });
 it('Wolf buffs Beasts only and Wasp gains real existing Stingers until four triggers',()=>{
  const {s,p,e}=setup('ccr-green-101');p.board.fill(null);e.board.fill(null);
  const wolf=fresh(s,'player','ccr-green-101',0),wasp=fresh(s,'player','ccr-green-102',1),enemy=fresh(s,'ai','dawn_squire',0);
  enemy.health=enemy.maxHealth=20;
  p.hand=[{cardId:'ccr-green-023',instanceId:'goat'},{cardId:'dawn_squire',instanceId:'human'},{cardId:'dec12-black-003',instanceId:'zombie'}];
  for(let i=0;i<5;i++){s.turnNumber++;hit(s,'player',enemy.instanceId,1);}
  expect(wolf.predatorUses).toBe(2);
  expect(wasp.predatorUses).toBe(4);
  expect(p.hand[0]).toMatchObject({handAttackBonus:2,handHealthBonus:2});
  expect(p.hand[1].handAttackBonus??0).toBe(0);
  expect(p.hand[2].handAttackBonus??0).toBe(0);
  expect(p.hand.filter(c=>c.cardId==='dec13-green-020')).toHaveLength(4);
 });
 it('Blood Frenzy grants one permanent buff per creature; reworked Stampeding Pack forces an available trigger without replacing natural turn checks',()=>{
  const {s,p,e,card}=setup('ccr-green-110');p.board.fill(null);e.board.fill(null);
  const bear=fresh(s,'player','ccr-green-099',1),plain=fresh(s,'player','dawn_squire',2),enemy=fresh(s,'ai','dawn_squire',0);
  enemy.health=enemy.maxHealth=20;
  p.hand.push({cardId:'glo-grn-028',instanceId:'force-1'},{cardId:'glo-grn-028',instanceId:'force-2'});
  const first=cast(s,card.instanceId).state;
  expect(first.players.player.board[2]?.predatorFrenzy).toBe('READY');
  const forced=cast(first,'force-1').state;
  expect(forced.players.player.board[2]).toMatchObject({predatorFrenzy:'SPENT',attack:plain.attack+2,health:plain.health+2});
  expect(forced.players.player.board[1]?.predatorUses).toBe(1);
  expect(forced.players.player.board.filter(Boolean)).toHaveLength(2);
  hit(forced,'player',enemy.instanceId,1);
  expect(forced.players.player.board[1]?.predatorUses).toBe(2);
  hit(forced,'player',enemy.instanceId,1);
  expect(forced.players.player.board[1]?.predatorUses).toBe(2);
  expect(cast(forced,'force-2').state.players.player.board[1]?.predatorUses).toBe(3);
  expect(bear.predatorUses).toBeUndefined();
 });
});
