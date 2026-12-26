import {describe,expect,it} from 'vitest';
import {getAllCards,getCardDef} from '../cardRegistry';
import {createCardPractice} from '../cardPractice';
import {dispatchAction} from '../reducer';
import {computeNextAiAction} from '../ai';
import {applyDamage,applyStatus,placeMinionInSlot,resolveEffects} from '../effects';
import {gbrRedId as id,gbrRedStartTurn,gbrRedSync,gbrRedNight} from '../redGbr';
import type {GameEvent} from '../events';
import type {GameState,PlayerId} from '../types';
import {getBurnStacks} from '../status';
const blank=()=>{const s=createCardPractice(id(13),384)!;for(const p of Object.values(s.players)){p.board.fill(null);p.hand=[];p.graveyard=[];}return s;};
const board=(s:GameState,side:PlayerId,n:number,slot:number,key:string)=>placeMinionInSlot(s,side,getCardDef(id(n)),key,slot,{isToken:false});
const run=(s:GameState,n:number,e:GameEvent[]=[])=>resolveEffects(s,'player',getCardDef(id(n)),'src',undefined,e);
describe('GBR v2 red',()=>{
 it(' registers 96 collectible and five generated cards with stable IDs',()=>{
  const cards=getAllCards().filter(c=>c.id.startsWith('gbr-v2-red-'));
  expect(cards).toHaveLength(101);
  expect(cards.filter(c=>c.collectible)).toHaveLength(96);
  expect(cards.every(c=>c.color==='RED'&&c.colors.length===1&&c.manaCost.generic===0&&c.cost===(c.manaCost.colored.RED??0))).toBe(true);
  expect(new Set(cards.map(c=>c.id)).size).toBe(101);
 });
 it('Burn immunity does not create a phantom stack',()=>{
  const s=blank();const m=board(s,'ai',13,0,'immune');applyStatus(s,'player',{kind:'MINION',instanceId:'immune'},'burn',3,[]);
  expect(m.statuses.burn).toBe(0);
 });
 it('pays HP-only Overheat on R73 and refuses the Flame payment',()=>{
  const s=blank(),p=s.players.player;
  p.hand=[{cardId:id(73),instanceId:'spell'}];p.graveyard=Array.from({length:4},(_,i)=>({cardId:id(13),instanceId:'grave'+i}));p.resources.RED=4;p.maxManaPool.RED=p.manaPool.RED=40;
  expect(()=>dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'spell',overheat:'FLAME'})).toThrow();
  p.hero.hp=5;p.hero.armor=7;
  const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'spell',overheat:true});
  expect(r.state.players.player.hero.hp).toBe(1);
  expect(r.state.players.player.hero.armor).toBe(7);
  expect(r.state.players.player.resources.RED).toBeGreaterThanOrEqual(10);
 });
 it('AI never offers illegal Flame-only alternatives for R73 or Overheat on a Soul Harvest replay',()=>{
  const s=blank(),p=s.players.ai;
  s.activePlayer='ai';s.clock.activeClockPlayer='ai';s.turnStep='MAIN_1';
  p.hand=[{cardId:id(73),instanceId:'ai-payment'}];
  p.graveyard=Array.from({length:4},(_,i)=>({cardId:id(13),instanceId:'ai-grave-'+i}));
  p.maxManaPool.RED=p.manaPool.RED=40;p.resources.RED=20;p.hero.hp=35;
  const a=computeNextAiAction(s,'normal')!;
  expect(a).toMatchObject({type:'PLAY_CARD',instanceId:'ai-payment',overheat:true});
  expect(()=>dispatchAction(s,a)).not.toThrow();
  p.hand=[{cardId:id(71),instanceId:'ai-harvest',soulHarvestSpent:true}];
  for(let i=0;i<3;i++)board(s,'player',22,i,'ai-target-'+i);
  const b=computeNextAiAction(s,'normal')!;
  expect(b).toMatchObject({type:'PLAY_CARD',instanceId:'ai-harvest'});
  expect(b).not.toHaveProperty('overheat');
  expect(()=>dispatchAction(s,b)).not.toThrow();
 });
 it('Afterburn triggers once at the next owner turn',()=>{
  const s=blank(),m=board(s,'player',14,3,'afterburn'),e:GameEvent[]=[];
  const a=m.attack,h=m.health;s.turnNumber+=2;
  gbrRedStartTurn(s,'player',e);expect(m.attack).toBe(a+2);expect(m.health).toBe(h+1);
  s.turnNumber+=2;gbrRedStartTurn(s,'player',e);expect(m.attack).toBe(a+2);expect(m.health).toBe(h+1);
 });
 it('new permanent position buff is not awarded repeatedly',()=>{
  const s=blank(),m=board(s,'player',59,3,'center');const a=m.attack,h=m.health;
  gbrRedSync(s,[]);gbrRedSync(s,[]);expect(m.attack).toBe(a);expect(m.health).toBe(h);
 });
 it('Solar Field redirects hero Burn and cools below the explosion threshold',()=>{
  const s=blank();s.players.player.field={cardId:id(136),instanceId:'field',ownerId:'player',biome:'VOLCANO',tapped:false,activatedUsedThisTurn:false};
  applyStatus(s,'ai',{kind:'HERO',playerId:'player'},'burn',9,[]);
  expect(s.players.player.hero.statuses.burn).toBe(0);
  expect(s.players.player.field.gbrRedStoredBurn).toBe(9);gbrRedStartTurn(s,'player',[]);
  expect(s.players.player.field.gbrRedStoredBurn).toBe(8);
 });
 it('solar Burn survives ordinary combustion and vanishes at night',()=>{
  const s=blank();const m=board(s,'ai',124,3,'titan');run(s,131);
  expect(getBurnStacks(m.statuses,'player').filter(st=>st.gbrSolarLock)).toHaveLength(1);
  applyStatus(s,'player',{kind:'MINION',instanceId:'titan'},'burn',4,[]);
  expect(getBurnStacks(m.statuses,'player').filter(st=>st.gbrSolarLock)).toHaveLength(1);
  s.timeOfDay='NIGHT';gbrRedNight(s,[]);expect(getBurnStacks(m.statuses,'player').filter(st=>st.gbrSolarLock)).toHaveLength(0);
 });
 it('Legendary R124 is immune to opposing mono-red damage and gains armor only on own hero HP lost',()=>{
  const s=blank(),m=board(s,'player',124,3,'titan'),h=m.health;const armor=s.players.player.hero.armor;
  applyDamage(s,'ai','test',id(13),{kind:'MINION',instanceId:'titan'},4,[]);expect(m.health).toBe(h);
  applyDamage(s,'player','titan',id(124),{kind:'HERO',playerId:'ai'},2,[]);
  expect(s.players.player.hero.armor).toBe(armor);
  s.players.player.hero.armor=0;
  applyDamage(s,'ai','enemy','glo-yel-001',{kind:'HERO',playerId:'player'},2,[]);
  expect(s.players.player.hero.armor).toBe(2);
 });
});
