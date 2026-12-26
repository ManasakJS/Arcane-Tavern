import {describe,it,expect} from 'vitest';
import {createCardPractice} from '../cardPractice';
import {getCardDef,getCollectibleCards} from '../cardRegistry';
import {canPlayCard} from '../validation';
import {dispatchAction,resolveMandatoryChoiceOnTimeout} from '../reducer';
import {applyStatus,bounceCreature,exileCreature,resolveDeaths,startTurn,placeMinionInSlot,drawCards} from '../effects';
import {nextInt} from '../rng';
import type {GameState,PlayerId} from '../types';
const entry=(instanceId:string,cardId:string)=>({instanceId,cardId});
const ref=(instanceId:string)=>({kind:'MINION' as const,instanceId});
const oldest=(s:GameState,p:PlayerId)=>s.players[p].board.find(Boolean)!;
function arrangement(key:string){
 const id='ccr-'+key,s=createCardPractice(id,11)!,p=s.players.player,e=s.players.ai;
 const instance=p.hand.find(c=>c.cardId===id)!;
 const cast=(charge=0)=>{
  instance.infection=charge;
  return dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:instance.instanceId}).state;
 };
 return {id,s,p,e,instance,cast};
}
describe('Arcane web round eleven',()=>{
 it('only the Spored creature owner gains one stack on each eligible hand card; not decks, unmarked or exiled',()=>{
  const {s,p,e}=arrangement('green-081');
  p.hand=[entry('A','ccr-green-081'),entry('B','ccr-green-084'),entry('plain','dawn_squire')];
  e.hand=[entry('E','ccr-green-081')];
  p.deck=[entry('D','ccr-green-081')];p.board.fill(null);
  const a=placeMinionInSlot(s,'player',getCardDef('dawn_squire'),'spored',0);
  const b=placeMinionInSlot(s,'player',getCardDef('dawn_squire'),'exiled',1);
  const d=placeMinionInSlot(s,'player',getCardDef('dawn_squire'),'unmarked',2);
  applyStatus(s,'ai',ref(a.instanceId),'spore',1,[]);applyStatus(s,'player',ref(b.instanceId),'spore',1,[]);
  exileCreature(s,b.instanceId,[]);a.health=0;d.health=0;resolveDeaths(s,[]);
  expect(p.hand.map(c=>c.infection??0)).toEqual([1,1,0]);
  expect(e.hand[0].infection??0).toBe(0);
  expect(p.deck[0].infection??0).toBe(0);
 });
 it('Infection persists through the hand-to-deck round trip but is cleared in grave',()=>{
  const {s,instance}=arrangement('green-081');
  instance.infection=3;
  s.pendingDrawHandChoice={playerId:'player',destination:'BOTTOM',sourceInstanceId:'qa'};
  const n=dispatchAction(s,{type:'RESOLVE_DRAW_HAND_CHOICE',playerId:'player',instanceId:instance.instanceId}).state;
  expect(n.players.player.deck[n.players.player.deck.length-1]?.infection).toBe(3);
  drawCards(n,'player',1,[],'BOTTOM');
  expect(n.players.player.hand.find(c=>c.instanceId===instance.instanceId)?.infection).toBe(3);
  const played=dispatchAction(n,{type:'PLAY_CARD',playerId:'player',instanceId:instance.instanceId}).state;
  expect(played.players.player.graveyard.find(c=>c.instanceId===instance.instanceId)?.infection).toBeUndefined();
 });
 it('puts six hydras in grave below the threshold and adds two 3/3 hydras on a ready cast',()=>{
  const {p,cast}=arrangement('green-081');p.board.fill(null);p.graveyard=[];
  for(const charge of [5,6]){
    const out=cast(charge).players.player;
    expect(out.graveyard.filter(c=>c.cardId==='dec11-grn-hydra-one-head')).toHaveLength(6);
    expect(out.board.filter(c=>c?.cardId==='glo-tok-grn-hydra-3')).toHaveLength(charge===6?2:0);
    expect(out.graveyard.some(c=>c.infection!==undefined)).toBe(false);
  }
 });
 it('Withering Spores affects the opposing board only and strengthens at exactly 2',()=>{
  const {s,cast}=arrangement('green-084');
  const a=oldest(s,'player'),b=oldest(s,'ai');b.attack=8;b.health=b.maxHealth=7;
  const out=cast();
  expect(out.players.ai.board[b.slotIndex]).toMatchObject({attack:6,health:7,statuses:{spore:1}});
  const out2=cast(2);
  expect(out2.players.ai.board[b.slotIndex]).toMatchObject({attack:4,health:5,statuses:{spore:1}});
  expect(out2.players.player.board[a.slotIndex]?.statuses.spore).toBe(0);
 });
 it('Heart pays for actual marked deaths including when the enemy dies; an unrelated spore does not pay',()=>{
  const {s,cast}=arrangement('green-113');const a=oldest(s,'player'),b=oldest(s,'ai');
  const out=cast(8),p=out.players.player;
  expect(Object.keys(p.resources).filter(c=>c!=='GREEN').reduce((n,c)=>n+p.resources[c as keyof typeof p.resources],0)).toBe(8*6+2);
  const first=out.players.ai.board[b.slotIndex]!;first.health=0;
  const own=p.board[a.slotIndex]!;
  applyStatus(out,'ai',ref(own.instanceId),'spore',1,[]);
  own.health=0;const events:import('../events').GameEvent[]=[];resolveDeaths(out,events);
  expect(events.filter(e=>e.type==='RESOURCE_GAINED'&&e.sourceCardId==='ccr-green-113'&&e.color==='GREEN')).toHaveLength(1);
 });
 it('Forest Crystal grants temporary +3 only on its owner’s next start; ready +2 Max immediately',()=>{
  const {cast}=arrangement('green-114');
  const out=cast(8);let p=out.players.player;
  expect(p.maxManaPool.GREEN).toBe(22);
  expect(p.edenTemporaryMana?.GREEN??0).toBe(0);
  out.turnNumber++;out.activePlayer='ai';startTurn(out,'ai',[]);
  expect(out.players.player.edenTemporaryMana?.GREEN??0).toBe(0);
  out.turnNumber++;out.activePlayer='player';startTurn(out,'player',[]);
  p=out.players.player;
  expect(p.edenTemporaryMana?.GREEN).toBe(3);
  expect(p.scheduledBlueEffects).toHaveLength(0);
 });
 it('Spore Bloom marks both sides, bleeding is 2+2 only when ready, and exactly one sapling grows per marked grave death',()=>{
  const {s,cast}=arrangement('green-117');const a=oldest(s,'player'),b=oldest(s,'ai');
  const out=cast(10),p=out.players.player,foe=out.players.ai;
  expect(p.board[a.slotIndex]?.statuses).toMatchObject({spore:1,bleedingDamage:[2,2]});
  expect(foe.board[b.slotIndex]?.statuses).toMatchObject({spore:1,bleedingDamage:[2,2]});
  // Bouncing disarms the mark; only the actual enemy death earns a Sapling.
  bounceCreature(out,a.instanceId,[]);foe.board[b.slotIndex]!.health=0;resolveDeaths(out,[]);
  expect(p.board.filter(c=>c?.cardId==='ccr-green-129')).toHaveLength(1);
  expect(getCardDef('ccr-green-129')).toMatchObject({attack:1,health:2,collectible:false});
  expect(getCollectibleCards().some(c=>c.id==='ccr-green-129')).toBe(false);
 });
 it('Carrion exiles eight exact mono-green creatures and distributes eight independent Infection rolls among eligible cards, capped',()=>{
  const {s,p,instance,cast}=arrangement('green-118');
  p.graveyard=[...Array.from({length:8},(_,i)=>entry('edible-'+i,'ccr-green-023')),entry('wrong','dawn_squire')];
  const out=cast(),choose=(ids:string[])=>dispatchAction(out,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:ids}).state;
  const selected=p.graveyard.slice(0,8).map(c=>c.instanceId);
  expect(()=>choose([...selected.slice(0,7),'wrong'])).toThrow();
  expect(()=>choose(selected.slice(0,7))).toThrow();
  const candidates=out.players.player.hand.filter(c=>getCardDef(c.cardId).infectionThreshold);
  expect(candidates.map(c=>c.cardId)).toEqual(['ccr-green-081','ccr-green-084']);
  for(let i=0;i<candidates.length;i++){
   out.rngState=Array.from({length:100},(_,n)=>n*1234567+1).find(n=>nextInt(n,candidates.length).value===i)!;
   const after=choose(selected).players.player;
   expect(after.graveyard.filter(c=>c.instanceId.startsWith('edible'))).toHaveLength(0);
   expect(after.graveyard.some(c=>c.instanceId==='wrong')).toBe(true);
   const amount=candidates.map(candidate=>after.hand.find(c=>c.instanceId===candidate.instanceId)?.infection??0);
   expect(amount.reduce((a,b)=>a+b,0)).toBe(Math.min(8,candidates.reduce((a,c)=>a+(getCardDef(c.cardId).infectionThreshold??0),0)));
   for(let j=0;j<candidates.length;j++)expect(amount[j]).toBeLessThanOrEqual(getCardDef(candidates[j]!.cardId).infectionThreshold!);
   expect(amount.filter(n=>n>0).length).toBeGreaterThan(1);
  }
  p.graveyard.splice(0,1);
  expect(canPlayCard(s,'player',instance.instanceId).valid).toBe(false);
 });
 it('Into the Deep has exactly two exclusive modes: reliable, successful and failed risk',()=>{
  const {p,cast}=arrangement('blue-038');const base=p.maxManaPool.BLUE;
  const out=cast(),choose=(mode:string)=>dispatchAction(out,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:[mode]}).state.players.player;
  expect(()=>choose('fake')).toThrow();
  expect(resolveMandatoryChoiceOnTimeout(out).state.players.player.maxManaPool.BLUE).toBe(base+1);
  const seed=(win:boolean)=>Array.from({length:1000},(_,i)=>i*61+59).find(n=>(nextInt(n,100).value<5)===win)!;
  out.rngState=seed(false);expect(choose('ocean-risk').maxManaPool.BLUE).toBe(base);
  out.rngState=seed(true);const result=choose('ocean-risk');
  expect(result.maxManaPool.BLUE).toBe(base+1);
  expect(result.hand).toHaveLength(2);
  expect(result.hand.every(c=>getCardDef(c.cardId).rarity==='RARE'&&getCardDef(c.cardId).color==='WHITE')).toBe(true);
 });
 it('Seabed mills the maximum legal 3 without exceeding total two, preserving the order of unpicked cards',()=>{
  const {p,cast}=arrangement('blue-044');
  p.graveyard=[];
  p.deck=[entry('one-a','ccr-yellow-026'),entry('too-much','ccr-blue-135'),entry('zero','dec12-black-002'),entry('one-b','ccr-yellow-028'),entry('two','ccr-green-023')];
  const out=cast().players.player;
  const milled=out.graveyard.filter(x=>x.instanceId!=='too-much'&&p.deck.some(c=>c.instanceId===x.instanceId));
  expect(milled).toHaveLength(3);
  expect(milled.reduce((n,c)=>n+getCardDef(c.cardId).cost,0)).toBeLessThanOrEqual(2);
  expect(out.deck.map(c=>c.instanceId)).toEqual(p.deck.filter(c=>!milled.some(x=>x.instanceId===c.instanceId)).map(c=>c.instanceId));
 });
 it('Rainstorm ticks immediately and exactly six additional global starts, clears Burn on both creature boards and not heroes',()=>{
  const {s,cast}=arrangement('blue-135');const a=oldest(s,'player'),b=oldest(s,'ai');
  applyStatus(s,'ai',ref(a.instanceId),'burn',2,[]);applyStatus(s,'ai',ref(b.instanceId),'burn',2,[]);
  applyStatus(s,'ai',{kind:'HERO',playerId:'ai'},'burn',1,[]);
  const out=cast();
  expect(out.players.player.board[a.slotIndex]?.statuses).toMatchObject({burn:0,wet:1});
  expect(out.players.ai.board[b.slotIndex]?.statuses).toMatchObject({burn:0,wet:1});
  expect(out.players.ai.hero.statuses.burn).toBe(1);
  for(let i=1;i<=7;i++){
    const owner=i%2?'ai':'player';out.activePlayer=owner;out.turnNumber++;
    const events:import('../events').GameEvent[]=[];startTurn(out,owner,events);
    expect(events.filter(x=>x.type==='STATUS_APPLIED'&&x.status==='wet').length>0).toBe(i<=6);
  }
 });
});
