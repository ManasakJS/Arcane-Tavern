import {describe,expect,it} from 'vitest';
import {getCardDef,getCollectibleCards} from '../cardRegistry';
import {getEffectiveCreatureStats} from '../positioning';
import {createCardPractice} from '../cardPractice';
import {resolveEffects,placeMinionInSlot,resolveDeaths,startTurn} from '../effects';
const letter='dec13-eden-033',bird='core-white-v2-018',butterfly='dec11-white-064',swarm='dec11-white-062',heal='dec11-white-063';
const setup=()=>{const s=createCardPractice('dec11-white-025',17)!;const p=s.players.player;p.board.fill(null);p.deck=[];p.hand=[];p.graveyard=[];p.hero.hp=10;return s;};
describe('White core V2 existing tokens and letters',()=>{
 it.each([0,1,2,3])('W18 draws up to two actual letters, fallback only for zero (%i letters)',n=>{
  const s=setup(),p=s.players.player;p.deck=[{cardId:'dec11-white-025',instanceId:'regular'},...Array.from({length:n},(_,i)=>({cardId:letter,instanceId:'original'+i}))];
  resolveEffects(s,'player',getCardDef(bird),'bird',undefined,[]);
  expect(p.hand.map(c=>c.instanceId)).toEqual(n?Array.from({length:Math.min(n,2)},(_,i)=>'original'+i):['regular']);
  expect(p.deck).toHaveLength(1+n-Math.max(1,Math.min(n,2)));
 });
 it.each([0,1,2])('W111 makes four real grave tokens and summons up to two using original ID with %i open slots',open=>{
  const s=setup(),p=s.players.player;for(let slot=0;slot<7-open;slot++)placeMinionInSlot(s,'player',getCardDef('dec11-white-025'),'s'+slot,slot);
  resolveEffects(s,'player',getCardDef(swarm),'dead',undefined,[],0,getCardDef(swarm).finalTrigger!);
  expect(p.graveyard.filter(c=>c.cardId===butterfly)).toHaveLength(4);
  const minions=p.board.filter(m=>m?.cardId===butterfly);
  expect(minions).toHaveLength(open);for(const m of minions)expect(m).toMatchObject({attack:1,health:1,keywords:['FLYING']});
  expect(getCollectibleCards().some(c=>c.id===butterfly)).toBe(false);
 });
 it('W52 and W99–101 use original generated-only zero-cost token IDs and alternate guardian bonuses',()=>{
  const s=setup();
  for(const n of [21,22,23,58]){let d=getCardDef('dec11-white-'+String(n).padStart(3,'0'));expect(d.collectible).toBe(false);expect(d.cost).toBe(0);}
  const center=placeMinionInSlot(s,'player',getCardDef('dec11-white-021'),'center',3),left=placeMinionInSlot(s,'player',getCardDef('dec11-white-022'),'left',0),right=placeMinionInSlot(s,'player',getCardDef('dec11-white-023'),'right',6);
  const a=placeMinionInSlot(s,'player',getCardDef('dec11-white-025'),'a',1),b=placeMinionInSlot(s,'player',getCardDef('dec11-white-025'),'b',2),c=placeMinionInSlot(s,'player',getCardDef('dec11-white-025'),'c',5);
  for(const m of [center,left,right])expect(m.keywords).toContain('WALL');
  const base=[a,b,c].map(m=>getEffectiveCreatureStats(s,m));s.activePlayer='ai';
  expect([a,b,c].map((m,i)=>{const x=getEffectiveCreatureStats(s,m);return [x.attack-base[i].attack,x.maxHealth-base[i].maxHealth];})).toEqual([[1,2],[0,3],[1,2]]);
 });
 it('W118 retrieves existing cathedral with only that instance discounted or creates one in deck',()=>{
  const s=setup(),p=s.players.player,d=getCardDef('core-white-v2-118'),field='dec11-white-028';
  p.deck=[{cardId:field,instanceId:'original'}];
  resolveEffects(s,'player',d,'elder',undefined,[]);
  expect(p.hand).toEqual([{cardId:field,instanceId:'original',coloredManaDiscount:{WHITE:2}}]);
  resolveEffects(s,'player',d,'elder2',undefined,[]);
  expect(p.hand).toHaveLength(1);expect(p.deck.map(c=>c.cardId)).toEqual([field]);expect(p.deck[0].coloredManaDiscount).toBeUndefined();
 });
 it('W83 rewards original priest token once after two owner turns, not an unrelated one',()=>{
  const s=setup(),p=s.players.player;const trial=getCardDef('core-white-v2-083'),priest=getCardDef('core-white-v2-098');
  p.maxManaPool.WHITE=10;p.manaPool.WHITE=10;
  resolveEffects(s,'player',trial,'trial',undefined,[]);const m=p.board.find(m=>m?.cardId===priest.id)!;
  expect(m).toMatchObject({attack:0,health:6,createdToken:true,coreWhitePriestDueTurn:s.turnNumber+4});expect(priest.collectible).toBe(false);
  const other=placeMinionInSlot(s,'player',priest,'unrelated',6);
  const start=s.turnNumber;s.turnNumber=start+2;startTurn(s,'player',[]);expect(p.maxManaPool.WHITE).toBe(10);
  s.turnNumber=start+4;startTurn(s,'player',[]);expect(s.players.player.maxManaPool.WHITE).toBe(11);
  expect(s.players.player.board.find(x=>x?.instanceId===m.instanceId)?.coreWhitePriestDueTurn).toBeUndefined();expect(other.coreWhitePriestDueTurn).toBeUndefined();
 });
 it('W117 permanently buffs other mono-white arrivals and existing creatures, not enemy or multicolor',()=>{
  const s=setup(),a=placeMinionInSlot(s,'player',getCardDef('dec11-white-025'),'earlier',0),b=placeMinionInSlot(s,'ai',getCardDef('dec11-white-025'),'enemy',0),red=placeMinionInSlot(s,'player',getCardDef('ex-multi-001'),'red',1);
  const health=[a.maxHealth,b.maxHealth,red.maxHealth];const d=getCardDef('core-white-v2-117'),c=placeMinionInSlot(s,'player',d,'council',2);
  resolveEffects(s,'player',d,c.instanceId,undefined,[]);
  expect([a.maxHealth,b.maxHealth,red.maxHealth,c.maxHealth]).toEqual([health[0]+2,health[1],health[2],5]);
  const late=placeMinionInSlot(s,'player',getCardDef('dec11-white-025'),'late',3);expect(late.maxHealth).toBe(health[0]+2);
  c.health=0;resolveDeaths(s,[]);expect(late.maxHealth).toBe(health[0]+2);
 });
 it('W130 spends only its own grave butterflies; board butterflies remain until death and may then be spent',()=>{
  const s=setup(),p=s.players.player,q=s.players.ai;
  const m=placeMinionInSlot(s,'player',getCardDef(swarm),'swarm',2);
  m.health=0;resolveDeaths(s,[]);
  const board=p.board.filter(x=>x?.cardId===butterfly);
  expect(board).toHaveLength(2);
  q.graveyard=[{cardId:butterfly,instanceId:'enemy'}];
  resolveEffects(s,'player',getCardDef(heal),'heal',undefined,[]);
  expect(p.hero.hp).toBe(18);
  expect(p.graveyard.some(c=>c.cardId===butterfly)).toBe(false);
  expect(q.graveyard.map(c=>c.cardId)).toEqual([butterfly]);
  expect(p.board.filter(x=>x?.cardId===butterfly)).toHaveLength(2);
  expect(s.permanentExileCount).toBe(4);
  for(const b of board)b!.health=0;
  resolveDeaths(s,[]);
  expect(p.graveyard.filter(c=>c.cardId===butterfly)).toHaveLength(2);
  resolveEffects(s,'player',getCardDef(heal),'heal2',undefined,[]);
  expect(p.hero.hp).toBe(22);expect(s.permanentExileCount).toBe(6);
 });
});
