import {describe,it,expect} from 'vitest';
import {createCardPractice} from '@/engine/cardPractice';
import {dispatchAction} from '@/engine/reducer';
import {ANIMAL_GRAVE,FOREST_WRATH,WILD_WRATH} from '@/engine/batchTwenty';
import {projectStateForSeat,projectEventsForSeat} from '../../../server/projection';
import {barrowResolutionEvents,planAnimalBarrow,drawAnimalBarrow,BARROW_MS,BARROW_REDUCED_MS} from '../animalBarrow';
import {spellMotionLifetime} from '../spellMotion';
import type {PlayerId} from '@/engine/types';
const anchors={board:(s:PlayerId)=>({x:480,y:s==='player'?460:180,width:700}),hero:(s:PlayerId)=>({x:480,y:s==='player'?620:80}),graveyard:(s:PlayerId)=>({x:840,y:s==='player'?520:100}),draw:(s:PlayerId)=>({x:480,y:s==='player'?660:40})};
describe('Barrow of the Beasts resolved cinematic',()=>{
 it.each([[8,[FOREST_WRATH]],[16,[WILD_WRATH]],[24,[FOREST_WRATH,WILD_WRATH]]] as const)('renders only the real %s exiled creatures and rewarded spells', (count,rewards)=>{
  const s=createCardPractice(ANIMAL_GRAVE,41)!;const p=s.players.player;
  p.hand=[{cardId:ANIMAL_GRAVE,instanceId:'cast'}];p.graveyard=Array.from({length:24},(_,i)=>({cardId:'ccr-green-023',instanceId:'g'+i}));
  const cast=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'cast'});
  expect(barrowResolutionEvents(s,cast.events).size).toBe(0);
  const resolved=dispatchAction(cast.state,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:Array.from({length:count},(_,i)=>'g'+i)});
  expect(resolved.state.players.player.hand.map(c=>c.cardId)).toEqual(rewards);
  const marks=barrowResolutionEvents(cast.state,resolved.events);
  expect([...marks.values()]).toEqual([{side:'player',count,rewards}]);
  expect([...barrowResolutionEvents(s,[...cast.events,...resolved.events]).values()]).toEqual([{side:'player',count,rewards}]);
  const mirror=barrowResolutionEvents(projectStateForSeat(cast.state,'ai'),projectEventsForSeat(resolved.events,'ai'));
  expect([...mirror.values()]).toEqual([{side:'ai',count,rewards}]);
  const cue=planAnimalBarrow([...marks.values()][0]!,anchors);
  expect(cue?.barrowMark?.origin).toEqual(anchors.graveyard('player'));
  expect(cue?.barrowMark?.destination).toEqual(anchors.draw('player'));
  expect(spellMotionLifetime(cue!,false)).toBe(BARROW_MS);expect(spellMotionLifetime(cue!,true)).toBe(BARROW_REDUCED_MS);
  expect(planAnimalBarrow([...mirror.values()][0]!,anchors)?.barrowMark?.destination).toEqual(anchors.draw('ai'));
  expect(barrowResolutionEvents(s,resolved.events).size).toBe(0);
 });
 it.each([[1280,720],[390,720],[720,390]] as const)('renders all choices and finite geometry at %sx%s',(w,h)=>{
  const labels:string[]=[];const ctx=new Proxy({}, {get:(_,k)=>{
   if(k==='canvas')return {width:w,height:h};
   if(k==='createRadialGradient')return ()=>({addColorStop(){}});
   if(k==='globalAlpha')return 1;
   return (...a:unknown[])=>{if(a.some(v=>typeof v==='number'&&!Number.isFinite(v)))throw Error('nonfinite');if(k==='fillText')labels.push(String(a[0]));};
  }}) as CanvasRenderingContext2D;
  for(const reduced of [true,false])for(const t of [0,150,450,900,1500,2000,2850,3150])drawAnimalBarrow(ctx,{x:w/2,y:h/2},w*.8,{side:'player',count:24,rewards:[FOREST_WRATH,WILD_WRATH],origin:{x:w*.85,y:h*.8},destination:{x:w/2,y:h*.93}},t,w<560,reduced);
  expect(labels.some(x=>x.includes('24/24'))).toBe(true);
 });
});
