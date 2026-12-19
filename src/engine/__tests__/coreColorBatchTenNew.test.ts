import {describe,it,expect} from 'vitest';
import {createCardPractice} from '../cardPractice';
import {getCardDef,getCollectibleCards} from '../cardRegistry';
import {dispatchAction} from '../reducer';
import {canActivateAbility,canCastSoulHarvest} from '../validation';
import {resolveDeaths,placeMinionInSlot} from '../effects';
import {FROST_WATER_KNIFE,FROST_ICE_KNIFE,FROST_WATER_SWORD} from '../frostWave';
import type {GameState} from '../types';
const ent=(instanceId:string,cardId:string)=>({instanceId,cardId});
const giant='ccr-black-018',ugly='ccr-black-046',haunted='ccr-black-047',apprentice='ccr-black-093',skeleton='dec12-black-002';
const c=(s:GameState,id:string)=>s.players.player.board.filter(m=>m?.cardId===id).length;
function setup(key:string){
 const cardId='ccr-'+key,s=createCardPractice(cardId,917)!,p=s.players.player,e=s.players.ai,card=p.hand[0];
 const cast=(slotIndex?:number)=>dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:card.instanceId,...(slotIndex===undefined?{}:{slotIndex})});
 return {s,p,e,card,cardId,cast};
}
describe('Arcane Taverns round ten',()=>{
 it('Giant Skeleton Final Trigger adds exactly two physical cards to grave, not board',()=>{
  const {p,card,cast}=setup('black-018'),n=cast(3).state;
  const before=n.players.player.graveyard.filter(x=>x.cardId===skeleton).length;
  n.players.player.board[3]!.health=0;resolveDeaths(n,[]);
  expect(n.players.player.graveyard.filter(x=>x.cardId===skeleton)).toHaveLength(before+2);
  expect(n.players.player.graveyard.some(x=>x.instanceId===card.instanceId)).toBe(true);
  expect(n.players.player.board.filter(Boolean)).toHaveLength(p.board.filter(Boolean).length);
 });
 it.each([
  ['black-036',giant,1,giant,1,8],
  ['black-038',ugly,3,haunted,3,12],
  ['black-081',skeleton,6,giant,2,6],
 ] as const)('%s applies the right hand and Soul Harvest effects in separate casts',(key,initial,count,replay,again,needed)=>{
  const {p,card,cardId,cast}=setup(key);
  p.board.fill(null);
  const original=cast().state;
  expect(c(original,initial)).toBe(count);
  if(replay!==initial)expect(c(original,replay)).toBe(0);
  const entry=original.players.player.graveyard.find(x=>x.instanceId===card.instanceId)!;
  expect(entry.cardId).toBe(cardId);
  expect(canCastSoulHarvest(original,'player',entry.instanceId)).toBe(false);
  entry.soulHarvestSouls=needed-1;
  const dead=original.players.player.board.find(Boolean)!;
  dead.health=0;resolveDeaths(original,[]);
  expect(original.players.player.graveyard.find(x=>x.instanceId===entry.instanceId)?.soulHarvestSouls).toBe(needed);
  original.players.player.board.fill(null);original.players.player.manaPool.BLACK=5;
  if(key!=='black-036')expect(canCastSoulHarvest(original,'player',entry.instanceId)).toBe(false);
  original.players.player.manaPool.BLACK=10;
  const settled=dispatchAction(original,{type:'CAST_SOUL_HARVEST',playerId:'player',instanceId:entry.instanceId}).state;
  expect(c(settled,replay)).toBe(again);
  expect(settled.players.player.graveyard.some(x=>x.instanceId===entry.instanceId)).toBe(false);
  expect(settled.permanentExileCount).toBe((original.permanentExileCount??0)+1);
  expect(canCastSoulHarvest(settled,'player',entry.instanceId)).toBe(false);
 });
 it('both doll variants are generated-only, with distinct stats and art IDs',()=>{
  expect(getCardDef(ugly)).toMatchObject({attack:0,health:1,collectible:false});
  expect(getCardDef(haunted)).toMatchObject({attack:3,health:3,collectible:false});
  expect(getCollectibleCards().some(x=>[ugly,haunted,apprentice].includes(x.id))).toBe(false);
 });
 it('Leechmonger requires night and spare HP; valid use taps and pays HP through armor',()=>{
  const {p,card,cast}=setup('black-063');p.hero.hp=12;p.hero.armor=6;
  const n=cast(3).state,m=n.players.player.board[3]!,own=n.players.player;
  m.summoningSickness=false;n.timeOfDay='DAY';
  const legal=()=>canActivateAbility(n,'player','MINION',card.instanceId,'leech-market').valid;
  expect(legal()).toBe(false);
  n.timeOfDay='NIGHT';own.hero.hp=3;expect(legal()).toBe(false);
  own.hero.hp=12;expect(legal()).toBe(true);
  const out=dispatchAction(n,{type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'MINION',instanceId:card.instanceId,abilityId:'leech-market'}).state;
  expect(out.players.player.hero).toMatchObject({hp:9,armor:6});
  expect(out.players.player.board[3]?.tapped).toBe(true);
  expect(out.players.player.hand.map(x=>x.cardId)).toContain('ccr-black-062');
  expect(canActivateAbility(out,'player','MINION',card.instanceId,'leech-market').valid).toBe(false);
 });
 it('recruitment produces two apprentices; each receives its own death trigger once',()=>{
  const {p,cast}=setup('black-080');p.board.fill(null);
  const n=cast().state,raised=n.players.player.board.filter(Boolean);
  expect(c(n,apprentice)).toBe(2);
  raised[0]!.health=0;resolveDeaths(n,[]);
  expect(c(n,apprentice)).toBe(1);
  expect(c(n,skeleton)).toBe(1);
  raised[1]!.health=0;resolveDeaths(n,[]);
  expect(c(n,apprentice)).toBe(0);
  expect(c(n,skeleton)).toBe(2);
 });
 it.each(['player','ai'] as const)('Blade Rain can hit the %s board but never a hero',(side)=>{
  const {s,p,e,cast}=setup('blue-084');
  p.board.fill(null);e.board.fill(null);
  const only=placeMinionInSlot(s,side,getCardDef('dawn_squire'),'only',3);
  p.hand.splice(1,99,ent('water1',FROST_WATER_KNIFE),ent('frost1',FROST_ICE_KNIFE),ent('water2',FROST_WATER_KNIFE),ent('sword',FROST_WATER_SWORD));
  const n=cast().state;
  expect(n.players.player.hand.map(x=>x.instanceId)).toEqual(['sword']);
  expect(n.players.player.graveyard.filter(x=>['water1','water2','frost1'].includes(x.instanceId))).toHaveLength(3);
  expect(n.players[side].board[only.slotIndex]?.statuses).toMatchObject({wet:2,freeze:1});
  expect(n.players.player.hero.statuses.wet).toBe(0);
  expect(n.players.ai.hero.statuses.freeze).toBe(0);
 });
 it('Blade Rain pays with every named knife even on an empty battlefield',()=>{
  const {p,e,cast}=setup('blue-084');
  p.board.fill(null);e.board.fill(null);
  const {state:n,events}=cast();
  expect(n.players.player.hand.map(x=>x.cardId)).toEqual(['dawn_squire']);
  expect(events.filter(x=>x.type==='STATUS_APPLIED')).toHaveLength(0);
 });
});
