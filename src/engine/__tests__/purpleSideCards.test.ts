import {describe,expect,it} from 'vitest';
import {createMatch,dispatchAction,getCardDef} from '..';
import {applyDamage,cleanupEndOfTurn,placeMinionInSlot} from '../effects';
const id=(n:number)=>'dec13-purple-'+String(n).padStart(3,'0');
function game(){
 const {state}=createMatch({playerDeckId:'variant_black_manor',aiDeckId:'green_deck',aiDifficulty:'normal',seed:74});
 Object.assign(state,{phase:'PLAYING',activePlayer:'player',turnStep:'MAIN_1'});
 Object.assign(state.players.player,{hand:[]});
 state.players.player.manaPool.BLACK=40;
 return state;
}
function play(s:ReturnType<typeof game>,n:number,extra:object={}){
 s.players.player.hand.push({cardId:id(n),instanceId:'cast'+n});
 return dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'cast'+n,...extra}).state;
}
const target={kind:'MINION',instanceId:'target'} as const;
describe('Dec 13 Purple side cards',()=>{
 it.each([15,16,30])('uses pre-cast HP %i for piercing payment and damage',hp=>{
  const s=game();s.players.player.hero.hp=hp;s.players.player.hero.armor=12;
  const m=placeMinionInSlot(s,'ai',getCardDef(id(23)),'target',0);m.health=12;m.maxHealth=12;
  const r=play(s,28,{target});
  expect(r.players.player.hero).toMatchObject({hp:hp-5,armor:12});
  expect(r.players.ai.board[0]?.health).toBe(12-(hp===15?7:5));
 });
 it('caps doctor at three genuine allied-card payments and ignores halving',()=>{
  const s=game();s.players.player.hero.hp=15;
  placeMinionInSlot(s,'player',getCardDef(id(23)),'doctor',0);
  const r=play(s,31);
  expect(r.players.player.hero.hp).toBe(7);
  expect(r.players.player.board[0]?.purplePainBuffs??0).toBe(0);
  for(let i=0;i<4;i++)applyDamage(r,'player','source',id(28),{kind:'HERO',playerId:'player'},1,[],{piercing:true});
  expect(r.players.player.board[0]?.purplePainBuffs).toBe(3);
 });
 it('turns daylight into temporary Night and restores the previous phase',()=>{
  const s=game();s.timeOfDay='DAY';
  const r=play(s,25);expect(r.timeOfDay).toBe('NIGHT');
  cleanupEndOfTurn(r,[],'player');expect(r.timeOfDay).toBe('DAY');
 });
 it('grin pays six HP and can keep the +5/+5 after cleanup without killing its target',()=>{
  const s=game();s.players.player.hero.hp=16;
  const m=placeMinionInSlot(s,'player',getCardDef(id(23)),'target',0);
  const r=play(s,32,{target});
  expect(r.players.player.hero.hp).toBe(10);
  expect(r.players.player.board.filter(Boolean)).toHaveLength(1);
  cleanupEndOfTurn(r,[],'player');
  expect(r.players.player.board[0]).toMatchObject({attack:m.attack+5,maxHealth:m.maxHealth+5});
 });
 it('blood seller pays piercing HP and generates an eligible bottle',()=>{
  const s=game();s.players.player.hero.armor=10;
  const seller=placeMinionInSlot(s,'player',getCardDef(id(19)),'seller',0);
  seller.summoningSickness=false;
  const r=dispatchAction(s,{type:'ACTIVATE_ABILITY',sourceKind:'MINION',playerId:'player',instanceId:'seller',abilityId:'purple-blood-vial'}).state;
  expect(r.players.player.hero).toMatchObject({hp:36,armor:10});
  expect(['dec12-black-065','dec12-black-067','dec12-black-069']).toContain(r.players.player.hand[0]?.cardId);
 });
 it('blood transfuser permanently buffs its chosen ally and pierces its own hero',()=>{
  const s=game();s.players.player.hero.armor=10;
  const m=placeMinionInSlot(s,'player',getCardDef('dawn_squire'),'target',0);
  const r=play(s,33,{target,slotIndex:1});
  expect(r.players.player.hero).toMatchObject({hp:32,armor:10});
  expect(r.players.player.board[0]?.maxHealth).toBe(m.maxHealth+10);
  cleanupEndOfTurn(r,[],'player');
  expect(r.players.player.board[0]?.maxHealth).toBe(m.maxHealth+10);
 });
 it('bone volley spends only eight mana and exiles the requested skeleton count',()=>{
  const s=game();s.players.player.manaPool.BLACK=8;
  const m=placeMinionInSlot(s,'ai',getCardDef(id(23)),'target',0);
  s.players.player.graveyard=Array.from({length:7},(_,i)=>({cardId:'dec12-black-002',instanceId:'bone'+i}));
  const r=play(s,15,{target,xValue:6});
  expect(r.players.player.manaPool.BLACK).toBe(0);
  expect(r.players.player.exiledCards?.filter(c=>c.cardId==='dec12-black-002')).toHaveLength(6);
  expect(r.players.ai.board[0]?.health).toBe(m.health-2);
 });
});
