import {describe,it,expect} from 'vitest';
import {createCardPractice} from '../cardPractice';
import {getCardDef} from '../cardRegistry';
import {applyDamage,placeMinionInSlot,resolveEffects,resolveDeaths,declareCoreWhiteAttack,settleCoreWhiteOaths,settleCoreWhitePacts,settleAltars,buffCreature,placeAltar} from '../effects';
import {getEffectiveCreatureStats} from '../positioning';
import {surfaceDive,enterDive} from '../salvage';
import {gbrRedSolarBurn,gbrRedNight} from '../redGbr';
import {getBurnStacks} from '../status';
import {canBlockAttacker} from '../validation';
import {advanceEggs,eggId} from '../millionYearCampaign';
import {nextInt} from '../rng';
import type {GameEvent} from '../events';
const blank=()=>{const s=createCardPractice('gbr-v2-red-034',53)!;for(const p of Object.values(s.players)){p.board.fill(null);p.hand=[];p.deck=[];p.graveyard=[];p.field=null;p.altars=[null,null,null];p.hero.hp=20;}return s;};
const ref=(m:{instanceId:string})=>({kind:'MINION' as const,instanceId:m.instanceId});
describe('Patch 0.10002 confirmed mechanics',()=>{
 it('hatching resolves ETB once and Raptor buff event advances at most one step',()=>{
  const s=blank(),egg=placeMinionInSlot(s,'player',getCardDef(eggId),'egg',0);
  egg.myrEgg={initialTurns:4,remainingTurns:1};egg.myrHatch='million-year-018';
  const events:GameEvent[]=[];
  advanceEggs(s,'player',events);advanceEggs(s,'player',events);
  expect(events.filter(e=>e.type==='BATTLECRY_TRIGGERED'&&e.sourceInstanceId==='egg')).toHaveLength(1);
  expect(s.players.player.deck).toHaveLength(3);
  const r=placeMinionInSlot(s,'player',getCardDef('million-year-token-raptor-egg'),'r',1);
  buffCreature(s,r,5,1,false,undefined,events);
  expect(r.attack).toBe(0);expect(r.millionYearRaptorEggTurns).toBe(1);
  buffCreature(s,r,5,0,false,undefined,events);
  expect(r.cardId).toBe('million-year-035');expect(r.millionYearRaptorEggTurns).toBeUndefined();
 });
 it('Oath gives +4/+4 and Vigilance if one succeeds, not if another breaks',()=>{
  for(const broken of [false,true]){
   const s=blank(),p=s.players.player,def=getCardDef('core-white-v2-126');
   const a=placeMinionInSlot(s,'player',getCardDef('gbr-v2-red-126'),'a',0);
   const b=placeMinionInSlot(s,'player',getCardDef('gbr-v2-red-126'),'b',1);
   placeAltar(p,{cardId:def.id,instanceId:'oath'});
   resolveEffects(s,'player',def,'oath',ref(a),[],0,[{type:'WHITE_CORE_OATH'}]);
   resolveEffects(s,'player',def,'oath',ref(b),[],0,[{type:'WHITE_CORE_OATH'}]);
   if(broken)declareCoreWhiteAttack(s,'player',['b'],[]);else p.board[1]=null;
   const max=a.maxHealth;
   for(let i=0;i<2;i++){s.turnNumber+=2;settleCoreWhiteOaths(s,'player',[]);}
   expect(a.maxHealth).toBe(max+4);
   expect(a.keywords.includes('VIGILANCE')).toBe(!broken);
   settleAltars(s,[]);expect(p.altars![0]).toBeNull();
  }
 });
 it('Mercy recovers hero six and buffs two, and Spare protects only matching blocking combat',()=>{
  const s=blank(),p=s.players.player;
  const m=placeMinionInSlot(s,'player',getCardDef('gbr-v2-red-126'),'a',0);
  const n=placeMinionInSlot(s,'player',getCardDef('gbr-v2-red-126'),'b',1);
  const enemy=placeMinionInSlot(s,'ai',getCardDef('gbr-v2-red-126'),'enemy',0);
  resolveEffects(s,'player',getCardDef('core-white-v2-138'),'mercy',undefined,[]);
  const hp=p.hero.hp,old=[m.attack,n.attack];
  s.turnNumber+=2;settleCoreWhitePacts(s,'player',[]);
  expect(p.hero.hp).toBe(hp+6);expect([m.attack,n.attack]).toEqual(old.map(v=>v+2));
  resolveEffects(s,'player',getCardDef('core-white-v2-137'),'spare',ref(enemy),[]);
  expect(canBlockAttacker(m,enemy,s)).toBe(false);
  s.combat={attackingPlayer:'player',defendingPlayer:'ai',attackers:['a'],blockers:{a:['enemy']},blockedSnapshot:{},priorityPlayer:'player',tricksPassedBy:[]};
  const h=enemy.health;
  applyDamage(s,'player','a',m.cardId,ref(enemy),3,[],{combatAttack:true});
  expect(enemy.health).toBe(h);
  applyDamage(s,'player','spell','gbr-v2-red-034',ref(enemy),1,[]);
  expect(enemy.health).toBe(h-1);
 });
 it('Octopus floor protects Legendary from pressure but not actual lethal damage',()=>{
  const s=blank(),a=placeMinionInSlot(s,'player',getCardDef('ccr-blue-074'),'octo',0);
  const e=placeMinionInSlot(s,'ai',getCardDef('gbr-v2-red-126'),'enemy',0);e.health=2;
  enterDive(s,a,{level:'DEEP',target:e.instanceId},[]);
  expect(getEffectiveCreatureStats(s,e).health).toBe(1);
  applyDamage(s,'player','spell','gbr-v2-red-034',ref(e),1,[]);
  resolveDeaths(s,[]);expect(s.players.ai.board[0]).toBeNull();
 });
 it('Salvage diver avoids ordinary Abyssal death and applies only 10% chance; ray chooses distinct targets',()=>{
  const s=blank(),d=placeMinionInSlot(s,'player',getCardDef('ccr-blue-114'),'diver',0);
  d.diveState={level:'ABYSSAL',chestId:'recovered',credit:0};
  for(let seed=0;seed<1000;seed++){const r=nextInt(seed,100);if(r.value>=10&&nextInt(r.nextState,100).value<80){s.rngState=seed;break;}}
  surfaceDive(s,d,[],true);expect(s.players.player.board[0]).toBe(d);expect(s.players.player.hand).toHaveLength(0);
  const ray=placeMinionInSlot(s,'player',getCardDef('ccr-blue-023'),'ray',1);
  ray.diveState={level:'DEEP'};
  for(let i=0;i<3;i++)placeMinionInSlot(s,'ai',getCardDef('gbr-v2-red-126'),'e'+i,i);
  const events:GameEvent[]=[];surfaceDive(s,ray,events,false);
  const applied=events.filter(e=>e.type==='STATUS_APPLIED'&&e.status==='freeze');expect(applied.length).toBeLessThanOrEqual(2);
  expect(new Set(applied.map(e=>'target'in e&&JSON.stringify(e.target))).size).toBe(applied.length);
 });
 it('Hell Sun locked Burn persists underwater and only clears when night starts',()=>{
  const s=blank(),d=placeMinionInSlot(s,'player',getCardDef('ccr-blue-114'),'diver',0);
  s.timeOfDay='DAY';s.gbrRedSolarOwner='ai';
  gbrRedSolarBurn(s,d,[]);expect(d.statuses.burn).toBe(1);
  enterDive(s,d,{level:'ABYSSAL'},[]);
  expect(getBurnStacks(d.statuses,'ai').every(stack=>stack.gbrSolarLock)).toBe(true);
  expect(d.statuses.burn).toBe(1);
  s.timeOfDay='NIGHT';gbrRedNight(s,[]);expect(d.statuses.burn).toBe(0);
 });
 it('Necropolis counts real deaths and scales printed-zero stats without stacking',()=>{
  const s=blank(),p=s.players.player;
  p.field={cardId:'black-v2-156',instanceId:'field',ownerId:'player',biome:'STONE',tapped:false,activatedUsedThisTurn:false};
  const a=placeMinionInSlot(s,'player',getCardDef(eggId),'zero1',0),b=placeMinionInSlot(s,'player',getCardDef(eggId),'zero2',1);
  expect(getEffectiveCreatureStats(s,a).health).toBe(4);expect(getEffectiveCreatureStats(s,a).attack).toBe(2);
  p.deck=[{cardId:'gbr-v2-red-126',instanceId:'first'},{cardId:'gbr-v2-red-126',instanceId:'second'}];
  a.health=b.health=-10;resolveDeaths(s,[]);
  expect(p.field.forgottenDeaths).toBe(2);expect(p.graveyard.some(c=>c.instanceId==='first')).toBe(true);
  expect(p.hand.some(c=>c.instanceId==='second')).toBe(true);
 });
});
