import {describe,expect,it} from 'vitest';
import {getCardDef} from '../cardRegistry';
import {buildLegacyCardScenario} from './legacyCardScenario';
import {resolveEffects,placeMinionInSlot,applyStatus,startTurn,settleAltars} from '../effects';
import {withInstanceManaCost} from '../mana';
import {dispatchAction} from '../reducer';
import {getEndTurnHandLimit} from '../endTurnHandLimit';
import {getFrostAbilityCost,FROST_WATER_KNIFE as W,FROST_ICE_KNIFE as I} from '../frostWave';
import {nextInt} from '../rng';
import type {GameEvent} from '../events';
import type {PlayerId,TargetRef} from '../types';
const fixture=(seed=143)=>{
  const s=buildLegacyCardScenario('ccr-blue-036',seed)!;
  for(const side of ['player','ai'] as const){
    const p=s.players[side];p.board.fill(null);p.hand=[];p.graveyard=[];p.field=null;p.altars=[null,null,null];
    p.hero.hp=999;p.hero.maxHp=999;p.manaPool.BLUE=p.maxManaPool.BLUE=40;
  }
  return s;
};
const hand=(id:string,n:number)=>Array.from({length:n},(_,i)=>({cardId:id,instanceId:id+'-'+i,createdToken:true as const}));
const count=(cards:readonly {cardId:string}[],id:string)=>cards.filter(c=>c.cardId===id).length;
describe('Blue patch 0.10003',()=>{
 it.each(['player','ai'] as const)('knife tempest casts at most three of each, doubles actual water application, grave once (%s)',side=>{
  const s=fixture(),p=s.players[side],opposite:PlayerId=side==='player'?'ai':'player';
  const m=placeMinionInSlot(s,opposite,getCardDef('dawn_squire'),'enemy',3);m.health=m.maxHealth=999;
  p.hand=[...hand(W,5),...hand(I,5)];const e:GameEvent[]=[];
  resolveEffects(s,side,getCardDef('gbr-v2-blue-102'),'tempest',undefined,e);
  expect(e.filter(x=>x.type==='SPELL_CAST'&&x.cardId===W)).toHaveLength(3);
  expect(e.filter(x=>x.type==='SPELL_CAST'&&x.cardId===I)).toHaveLength(3);
  const firstWater=e.findIndex(x=>x.type==='SPELL_CAST'&&x.cardId===W);
  const firstIce=e.findIndex(x=>x.type==='SPELL_CAST'&&x.cardId===I);
  expect(e.slice(firstWater,firstIce).filter(x=>x.type==='STATUS_APPLIED'&&x.status==='wet')).toHaveLength(6);
  expect(count(p.graveyard,W)).toBe(3);expect(count(p.graveyard,I)).toBe(3);
  expect(count(p.hand,W)).toBe(2);expect(count(p.hand,I)).toBe(2);
 });
 it('one knife family alone is never autocast',()=>{
  const s=fixture();s.players.player.hand=hand(W,4);const e:GameEvent[]=[];
  placeMinionInSlot(s,'ai',getCardDef('dawn_squire'),'e',2);
  resolveEffects(s,'player',getCardDef('gbr-v2-blue-102'),'combo',undefined,e);
  expect(e.filter(x=>x.type==='SPELL_CAST')).toHaveLength(0);
  expect(count(s.players.player.hand,W)).toBe(4);
 });
 it('Tide rewards only the creatures that actually die during the blade barrage, never autocasts the rewards',()=>{
  const s=fixture(42); const p=s.players.player;
  const m=placeMinionInSlot(s,'ai',getCardDef('dawn_squire'),'victim',3);m.health=m.maxHealth=1;m.statuses.freeze=1;
  const e:GameEvent[]=[];
  resolveEffects(s,'player',getCardDef('ccr-blue-139'),'tide',undefined,e);
  const dead=e.filter(x=>x.type==='MINION_DIED'&&x.ownerId==='ai').length;
  expect(dead).toBe(1);
  expect(count(p.hand,W)).toBe(2);expect(count(p.hand,I)).toBe(2);
  expect(e.filter(x=>x.type==='SPELL_CAST'&&(x.cardId===W||x.cardId===I))).toHaveLength(18);
 });
 it('school discounts only its owner’s knives in hand; mana and independent reward caps stay finite',()=>{
  const s=fixture(),p=s.players.player;
  p.hand=[...hand(W,1),...hand(I,1)];
  const [w,i]=p.hand;
  p.field={instanceId:'school',cardId:'gbr-v2-blue-162',ownerId:'player',biome:'OCEAN',tapped:false,activatedUsedThisTurn:false,activatedUseCount:99};
  expect(withInstanceManaCost(getCardDef(W),w,s,'player').cost).toBe(0);
  expect(withInstanceManaCost(getCardDef(I),i,s,'player').cost).toBe(3);
  expect(withInstanceManaCost(getCardDef(W),w,s,'ai').cost).toBe(1);
  expect(getEndTurnHandLimit(s,'player')).toBe(24);
  const school=getCardDef(p.field.cardId),ab=school.activatedAbility!;
  expect(getFrostAbilityCost(ab,p.field)?.colored.BLUE).toBe(24);
  p.hand=[];
  resolveEffects(s,'player',school,'school',undefined,[],0,ab.effects);
  expect(count(p.hand,W)).toBe(15);expect(count(p.hand,I)).toBe(8);
  p.field=null;expect(withInstanceManaCost(getCardDef(W),p.hand.find(c=>c.cardId===W),s,'player').cost).toBe(1);
 });
 it('cataclysm applies ordinary resistance with a 50% minimum and keeps hard immunity',()=>{
  const s=fixture();const m=placeMinionInSlot(s,'ai',getCardDef('dawn_squire'),'resistant',3);
  const t:TargetRef={kind:'MINION',instanceId:m.instanceId};
  m.statuses.frostResistance=4;
  const seed=Array.from({length:1000},(_,i)=>i+1).find(i=>{const r=nextInt(i,100);return r.value>=5&&r.value<50;})!;
  s.rngState=seed;applyStatus(s,'player',t,'freeze',1,[]);expect(m.statuses.freeze).toBe(0);
  s.rngState=seed;applyStatus(s,'player',t,'freeze',1,[],undefined,undefined,undefined,undefined,50);expect(m.statuses.freeze).toBe(1);
  const x=placeMinionInSlot(s,'ai',getCardDef('gbr-v2-blue-151'),'immune',4);
  applyStatus(s,'player',{kind:'MINION',instanceId:x.instanceId},'freeze',1,[],undefined,undefined,undefined,undefined,50);
  expect(x.statuses.freeze).toBe(0);
 });
 it('cataclysm occupies one altar until exactly three later global turn starts',()=>{
  const s=fixture();const p=s.players.player;p.hand=[{cardId:'gbr-v2-blue-153',instanceId:'storm'}];
  const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'storm'}),q=r.state;
  expect(r.events.filter(x=>x.type==='FROSTWATER_SWORD_STRUCK')).toHaveLength(14);
  expect(q.players.player.altars?.[0]?.remaining).toBe(3);
  for(let j=1;j<=3;j++){
    q.turnNumber++;q.activePlayer=q.activePlayer==='player'?'ai':'player';const e:GameEvent[]=[];
    startTurn(q,q.activePlayer,e);settleAltars(q,e);
    expect(e.filter(x=>x.type==='FROSTWATER_SWORD_STRUCK')).toHaveLength(14);
    expect(q.players.player.altars?.[0]?.remaining??0).toBe(3-j);
  }
  expect(q.players.player.altars?.[0]).toBeNull();
  expect(q.players.player.graveyard.filter(x=>x.instanceId==='storm')).toHaveLength(1);
 });
});
