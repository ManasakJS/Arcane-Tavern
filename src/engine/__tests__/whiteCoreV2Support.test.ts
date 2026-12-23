import {describe,expect,it} from 'vitest';
import {getCardDef} from '../cardRegistry';
import {createCardPractice} from '../cardPractice';
import {resolveEffects,placeMinionInSlot,applyDamage} from '../effects';
import {getEffectiveCreatureStats} from '../positioning';
import {dispatchAction} from '../reducer';
import {canActivateAbility} from '../validation';
import type {TargetRef} from '../types';
const id=(n:number)=>'core-white-v2-'+String(n).padStart(3,'0');
const fixture=()=>{const s=createCardPractice('dec11-white-025',17)!;for(const p of Object.values(s.players)){p.board.fill(null);p.deck=[];p.graveyard=[];p.hand=[];p.hero.hp=20;}return s;};
const use=(s:ReturnType<typeof fixture>,n:number,target?:TargetRef)=>resolveEffects(s,'player',getCardDef(id(n)),'core',target,[]);
describe('White core V2 support cards',()=>{
 it('W43 heals all heroes and creatures on both sides',()=>{
  const s=fixture(),a=placeMinionInSlot(s,'player',getCardDef('dec11-white-025'),'a',0),b=placeMinionInSlot(s,'ai',getCardDef('dec11-white-025'),'b',0);
  a.health=b.health=1;use(s,43);
  expect([a.health,b.health,s.players.player.hero.hp,s.players.ai.hero.hp]).toEqual([3,3,22,22]);
 });
 it('W45 summons three original 1/1 motes',()=>{
  const s=fixture();use(s,45);
  expect(s.players.player.board.filter(m=>m?.cardId==='dec11-white-058')).toHaveLength(3);
 });
 it('W47 shuffles two different chapter cards, never draws them immediately',()=>{
  const s=fixture();use(s,47);
  const p=s.players.player,ids=p.deck.map(c=>c.cardId);
  expect(ids).toHaveLength(2);expect(new Set(ids).size).toBe(2);expect(p.hand).toHaveLength(0);
  for(const i of ids)expect([48,49,50,51].map(id)).toContain(i);
 });
 it.each([[49,3],[50,6],[51,9]] as const)('W%i heals %i with previous chapters present; duplicates do not scale', (n,amount)=>{
  const s=fixture(),p=s.players.player;p.graveyard=[48,48,49,49,50].map((x,i)=>({cardId:id(x),instanceId:'c'+i}));
  use(s,n,{kind:'HERO',playerId:'ai'});
  expect(s.players.ai.hero.hp).toBe(20+amount);
 });
 it('W91 heals 3 without a white field, 5 with one, never enemy',()=>{
  const s=fixture(),p=s.players.player;
  const a=placeMinionInSlot(s,'player',getCardDef('dec11-white-025'),'a',0),b=placeMinionInSlot(s,'ai',getCardDef('dec11-white-025'),'b',0);
  a.health=b.health=1;use(s,91);expect([a.health,b.health]).toEqual([4,1]);
  a.health=1;p.field={cardId:'dec11-white-028',instanceId:'f',ownerId:'player',biome:'SANCTUARY',tapped:false,activatedUsedThisTurn:false};
  a.maxHealth=8;use(s,91);expect(a.health).toBe(6);
 });
 it('W95 applies one Vulnerable to enemy only and doubles incoming damage',()=>{
  const s=fixture(),m=placeMinionInSlot(s,'ai',getCardDef('dec11-white-025'),'foe',0);
  use(s,95,{kind:'MINION',instanceId:m.instanceId});expect(m.statuses.vulnerable).toBe(1);
  applyDamage(s,'player','source',id(95),{kind:'MINION',instanceId:m.instanceId},1,[]);
  expect(m.health).toBe(3);
 });
 it('W20 shieldbearer switches to Wall by day and Flying -2 HP at night',()=>{
  const s=fixture(),m=placeMinionInSlot(s,'player',getCardDef('dec13-eden-043'),'shield',0);
  s.timeOfDay='DAY';let x=getEffectiveCreatureStats(s,m);expect(x).toMatchObject({attack:3,maxHealth:5});expect(x.keywords).toContain('WALL');expect(x.keywords).not.toContain('FLYING');
  s.timeOfDay='NIGHT';x=getEffectiveCreatureStats(s,m);expect(x).toMatchObject({attack:3,maxHealth:3});expect(x.keywords).toContain('FLYING');expect(x.keywords).not.toContain('WALL');
 });
 it('W62 only activates by paying 2 White and tapping, without ETB cleanse',()=>{
  const s=fixture(),p=s.players.player,a=placeMinionInSlot(s,'player',getCardDef('dec11-white-019'),'angel',0);a.summoningSickness=false;p.manaPool.WHITE=5;
  const def=getCardDef(a.cardId);p.hero.statuses.poison=2;p.hero.statuses.bleeding=1;p.hero.statuses.spore=1;
  const ab=def.activatedAbility!;
  expect(def.effects).toHaveLength(0);expect(ab.cost.colored.WHITE).toBe(2);
  const r=dispatchAction(s,{type:'ACTIVATE_ABILITY',sourceKind:'MINION',playerId:'player',instanceId:a.instanceId,abilityId:ab.id,target:{kind:'HERO',playerId:'player'}}).state.players.player;
  expect(r.manaPool.WHITE).toBe(3);expect(r.board[0]?.tapped).toBe(true);expect(r.hero.hp).toBe(22);
  expect(r.hero.statuses).toMatchObject({poison:0,bleeding:0,spore:0});
 });
 it('W67 gets Flying during day and loses it at night',()=>{
  const s=fixture(),m=placeMinionInSlot(s,'player',getCardDef('dec13-eden-042'),'guard',0);
  s.timeOfDay='DAY';expect(getEffectiveCreatureStats(s,m).keywords).toContain('FLYING');
  s.timeOfDay='NIGHT';expect(getEffectiveCreatureStats(s,m).keywords).not.toContain('FLYING');
 });
 it('W68 activates once without tap and reduces ATK through enemy turn',()=>{
  const s=fixture(),m=placeMinionInSlot(s,'player',getCardDef('dec11-white-047'),'bell',0),foe=placeMinionInSlot(s,'ai',getCardDef('dec11-white-055'),'foe',0);m.summoningSickness=false;
  const ab=getCardDef(m.cardId).activatedAbility!,t=s.turnNumber;const o=dispatchAction(s,{type:'ACTIVATE_ABILITY',sourceKind:'MINION',playerId:'player',instanceId:m.instanceId,abilityId:ab.id,target:{kind:'MINION',instanceId:foe.instanceId}}).state;
  expect(o.players.player.board[0]?.tapped).toBe(false);expect(canActivateAbility(o,'player','MINION',m.instanceId,ab.id).valid).toBe(false);
  expect(o.players.ai.board[0]?.timedAttackReductions).toContainEqual(expect.objectContaining({amount:3,throughTurn:t+1}));
 });
});
