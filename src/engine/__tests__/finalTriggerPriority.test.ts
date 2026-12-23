import {describe,it,expect} from 'vitest';
import {getCardDef} from '../cardRegistry';
import {buildCardScenario} from '../cardPractice';
import {placeMinionInSlot,resolveDeaths,resolveEffects} from '../effects';
import type {GameEvent} from '../events';
import type {GameState,PlayerId} from '../types';
const fresh=()=>{
 const s=buildCardScenario(getCardDef('black-v2-054'),42);
 for(const p of Object.values(s.players)){p.board.fill(null);p.field=null;p.hero.hp=p.hero.maxHp=100;p.hero.armor=0;}
 return s;
};
const put=(s:GameState,side:PlayerId,id:string,instance:string,slot:number,hp:number)=>{
 const m=placeMinionInSlot(s,side,getCardDef(id),instance,slot);
 m.health=m.maxHealth=hp;m.armor=0;return m;
};
describe('Final Trigger priority',()=>{
 it.each(['player','ai'] as const)('clears simultaneous deaths then summons before damage regardless of seat (%s)',side=>{
  const s=fresh(),events:GameEvent[]=[];
  const enemy=side==='player'?'ai':'player';
  put(s,side,'abyssal_martyr','damage',0,0);
  put(s,enemy,'black-v2-054','summoner',0,0);
  resolveDeaths(s,events);
  const triggers=events.filter(e=>e.type==='FINAL_TRIGGER_FIRED');
  expect(triggers.slice(0,2).map(e=>e.sourceInstanceId)).toEqual(['summoner','damage']);
  const summon=events.findIndex(e=>e.type==='MINION_SUMMONED'&&e.playerId===enemy);
  expect(summon).toBeGreaterThan(events.findIndex(e=>e.type==='MINION_DIED'&&e.instanceId==='damage'));
  expect(events.findIndex(e=>e.type==='DAMAGE_DEALT'&&e.sourceInstanceId==='damage')).toBeGreaterThan(summon);
 });
 it('allows an actual damaging Final Trigger to pause for nested summons and resume',()=>{
  const s=fresh(),events:GameEvent[]=[];
  put(s,'player','gbr-v2-red-125','volley',0,0);
  put(s,'ai','black-v2-054','summoner',0,1);
  resolveDeaths(s,events);
  const hits=events.filter(e=>e.type==='DAMAGE_DEALT'&&e.sourceInstanceId==='volley');
  expect(hits).toHaveLength(11);
  const summonIndex=events.findIndex(e=>e.type==='MINION_SUMMONED'&&e.playerId==='ai');
  expect(summonIndex).toBeGreaterThan(events.indexOf(hits[0]!));
  expect(summonIndex).toBeLessThan(events.indexOf(hits[hits.length-1]!));
  expect(events.filter(e=>e.type==='FINAL_TRIGGER_FIRED'&&e.sourceInstanceId==='summoner')).toHaveLength(1);
 });
 it('lets death summons enter the random target pool between each of 20 independent one-damage hits',()=>{
  const s=fresh(),events:GameEvent[]=[];
  put(s,'ai','black-v2-054','summoner',0,1);
  const spell=getCardDef('red-rework-lava-eruption');
  resolveEffects(s,'player',spell,'twenty',undefined,events,0,[{type:'RANDOM_SPLIT_DAMAGE_BOTH_SIDES',count:20}]);
  resolveDeaths(s,events);
  const hit=(e:GameEvent)=>e.type==='DAMAGE_DEALT'&&e.sourceInstanceId==='twenty';
  const hits=events.filter(hit);
  expect(hits).toHaveLength(20);
  expect(hits.every(e=>e.type==='DAMAGE_DEALT'&&e.amount===1)).toBe(true);
  const summons=events.filter((e): e is Extract<GameEvent,{type:'MINION_SUMMONED'}>=>e.type==='MINION_SUMMONED'&&e.playerId==='ai');
  expect(summons).toHaveLength(2);
  const first=events.indexOf(summons[0]!);
  expect(events.slice(0,first).some(hit)).toBe(true);
  expect(events.slice(first+1).some(e=>e.type==='DAMAGE_DEALT'&&e.target.kind==='MINION'&&summons.some(t=>t.instanceId===(e.target.kind==='MINION'?e.target.instanceId:undefined)))).toBe(true);
  expect(events.slice(first+1).filter(hit).length).toBeGreaterThan(0);
 });
});
