import {describe,it,expect} from 'vitest';
import {buildCardScenario} from '@/engine/cardPractice';
import {getCardDef} from '@/engine/cardRegistry';
import {placeMinionInSlot} from '@/engine/effects';
import {dispatchAction} from '@/engine/reducer';
import type {GameEvent} from '@/engine/events';
import type {PlayerId} from '@/engine/types';
import {projectEventsForSeat} from '../../../server/projection';
import {SKELETON_ARMY_ID,planSkeletonArmy,drawSkeletonArmy,SKELETON_ARMY_MS,SKELETON_ARMY_REDUCED_MS} from '../skeletonArmy';
import {spellMotionLifetime} from '../spellMotion';
import {planSpellShowcase} from '../spellShowcase';
const marks=(e:GameEvent[])=>e.filter(x=>x.type==='SKELETON_ARMY_RESOLVED');
const other=(s:PlayerId):PlayerId=>s==='player'?'ai':'player';
const anchors={hero:(s:PlayerId)=>({x:480,y:s==='player'?620:75}),board:(s:PlayerId)=>({x:480,y:s==='player'?460:180,width:720}),slot:(s:PlayerId,i:number)=>({x:160+i*100,y:s==='player'?460:180}),graveyard:(s:PlayerId)=>({x:100,y:s==='player'?550:90}),target:()=>null};
function fixture(side:PlayerId,grave=3,occupied=1){
 const s=buildCardScenario(getCardDef(SKELETON_ARMY_ID),42);s.activePlayer=side;s.clock.activeClockPlayer=side;s.turnStep='MAIN_1';
 for(const pid of ['player','ai'] as const){const p=s.players[pid];p.hand=[];p.field=null;p.board.fill(null);p.graveyard=[];p.hero.hp=40;p.manaPool.BLACK=p.maxManaPool.BLACK=40;p.deck=Array.from({length:20},(_,i)=>({cardId:'dawn_squire',instanceId:pid+'deck'+i}));}
 const p=s.players[side];p.hand=[{cardId:SKELETON_ARMY_ID,instanceId:'army'}];
 p.graveyard=Array.from({length:grave},(_,i)=>({cardId:'dec12-black-002',instanceId:'buried'+i}));
 p.graveyard.push({cardId:'dawn_squire',instanceId:'othercorpse'});
 p.graveyard.push({cardId:'dec12-black-002',instanceId:'enemycorpse',graveyardOriginalOwnerId:other(side)});
 for(let i=0;i<occupied;i++)placeMinionInSlot(s,side,getCardDef(i===0?'dec12-black-002':'dawn_squire'),'unit'+i,i);
 return s;
}
describe('Skeleton Army authoritative cinematic',()=>{
 it.each(['player','ai'] as const)('shows only real grave returns and permanent buffs for %s',side=>{
  const r=dispatchAction(fixture(side),{type:'PLAY_CARD',playerId:side,instanceId:'army'});
  const m=marks(r.events)[0]!;expect(m).toMatchObject({playerId:side,instanceId:'army'});
  const summons=r.events.filter((e):e is Extract<GameEvent,{type:'MINION_SUMMONED'}>=>e.type==='MINION_SUMMONED'&&e.cardId==='dec12-black-002');
  expect(m.summons).toEqual(summons.map(e=>({slot:e.slotIndex})));expect(m.summons).toHaveLength(3);
  expect(m.buffs).toHaveLength(4);expect(m.buffs.every(b=>b.attack===4&&b.health===4)).toBe(true);
  expect(r.events.indexOf(m)).toBeLessThan(r.events.indexOf(summons[0]!));
  expect(r.state.players[side].graveyard.map(c=>c.instanceId)).toEqual(expect.arrayContaining(['othercorpse','enemycorpse']));
  const mirror=marks(projectEventsForSeat(r.events,'ai'))[0]!;expect(mirror).toEqual({...m,playerId:other(side)});
  const cue=planSkeletonArmy(mirror,anchors)!;expect(cue.armyMark?.summons).toEqual(m.summons.map(s=>anchors.slot(other(side),s.slot)));
  expect(spellMotionLifetime(cue,false)).toBe(SKELETON_ARMY_MS);expect(spellMotionLifetime(cue,true)).toBe(SKELETON_ARMY_REDUCED_MS);
  const cast=r.events.find(e=>e.type==='SPELL_CAST'&&e.cardId===SKELETON_ARMY_ID)!;
  if(cast.type==='SPELL_CAST')expect(planSpellShowcase(getCardDef(SKELETON_ARMY_ID),cast,anchors,r.events)).toEqual([]);
 });
 it('does not fake a return when there is no space, and does not fake stat-locked buffs',()=>{
  const s=fixture('player',5,7);s.players.player.board[0]!.edenStatsLocked=true;
  const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'army'}),m=marks(r.events)[0]!;
  expect(m.summons).toEqual([]);expect(m.buffs).toEqual([]);expect(r.state.players.player.graveyard.filter(c=>c.instanceId.startsWith('buried'))).toHaveLength(5);
 });
 it('buffs existing skeletons even without eligible grave cards',()=>{
  const r=dispatchAction(fixture('player',0),{type:'PLAY_CARD',playerId:'player',instanceId:'army'}),m=marks(r.events)[0]!;
  expect(m.summons).toHaveLength(0);expect(m.buffs).toEqual([{slot:0,attack:4,health:4}]);
 });
 it.each([[1280,720],[390,720],[720,390]])('keeps finite renderer geometry at %sx%s',(w,h)=>{
  const labels:string[]=[];const ctx=new Proxy({}, {get:(_o,k)=>{if(k==='canvas')return {width:w,height:h};if(k==='createRadialGradient'||k==='createLinearGradient')return ()=>({addColorStop(){}});return (...a:unknown[])=>{if(a.some(x=>typeof x==='number'&&!Number.isFinite(x)))throw Error('nonfinite geometry');if(k==='fillText')labels.push(String(a[0]));}}}) as CanvasRenderingContext2D;
  for(const reduced of [false,true])for(const ms of [0,300,650,1220,1900,2400,3300,4050])drawSkeletonArmy(ctx,{x:w/2,y:h/2},w*.8,{grave:{x:w*.10,y:h*.9},summons:[{x:w*.3,y:h*.75}],buffs:[{at:{x:w*.30,y:h*.75},attack:4,health:4}]},ms,w<560,reduced);
  expect(labels).toContain('SKELETON ARMY');expect(labels).toContain('+4/+4');
 });
});
