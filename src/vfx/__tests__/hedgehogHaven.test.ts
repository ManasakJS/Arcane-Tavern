import {describe,it,expect} from 'vitest';
import {createCardPractice} from '@/engine/cardPractice';
import {getCardDef} from '@/engine/cardRegistry';
import {placeMinionInSlot,applyStatus} from '@/engine/effects';
import {dispatchAction} from '@/engine/reducer';
import {HEDGEHOG_HAVEN,KING_HEDGEHOG} from '@/engine/greenV2';
import {projectStateForSeat,projectEventsForSeat} from '../../../server/projection';
import {getConditionTrackers} from '@/components/ConditionTracker';
import {havenResult,planHedgehogHaven,havenLacerations,drawHedgehogHaven,HAVEN_MS,HAVEN_REDUCED_MS} from '../hedgehogHaven';
import {spellMotionLifetime} from '../spellMotion';
import type {PlayerId} from '@/engine/types';
import type {GameEvent} from '@/engine/events';
const anchors={board:(s:PlayerId)=>({x:480,y:s==='player'?470:180,width:720}),hero:(s:PlayerId)=>({x:480,y:s==='player'?620:80}),slot:(s:PlayerId,i:number)=>({x:100+i*110,y:s==='player'?470:180})};
describe('Hedgehog Haven public resolution',()=>{
 it.each([true,false])('shows the real move/swap and only actual debuff, king=%s',hasKing=>{
  const s=createCardPractice(HEDGEHOG_HAVEN,22)!;for(const p of Object.values(s.players)){p.board.fill(null);p.hand=[];p.field=null;}
  s.players.player.hand=[{cardId:HEDGEHOG_HAVEN,instanceId:'cast'}];s.players.player.manaPool.GREEN=60;
  if(hasKing){const k=placeMinionInSlot(s,'player',getCardDef(KING_HEDGEHOG),'king',6);k.tapped=true;placeMinionInSlot(s,'player',getCardDef('dec13-green-002'),'swap',3);}
  const m=placeMinionInSlot(s,'ai',getCardDef('iron_golem'),'foe',2);m.attack=8;m.statuses.bleeding=2;m.statuses.bleedingDamage=[1,1];
  const zero=placeMinionInSlot(s,'ai',getCardDef('iron_golem'),'floor',4);zero.attack=1;zero.statuses.bleeding=3;zero.statuses.bleedingDamage=[1,1,1];
  const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'cast'});const result=havenResult(s,r.state,'player','cast',r.events)!;
  expect(result).toMatchObject({side:'player',king:hasKing?{from:6,to:3,swap:true}:null,penalties:[{slot:2,stacks:2,amount:2},{slot:4,stacks:3,amount:1}]});
  const cue=planHedgehogHaven(result,anchors)!;expect(cue.havenMark?.king?.to).toEqual(hasKing?anchors.slot('player',3):undefined);
  expect(spellMotionLifetime(cue,false)).toBe(HAVEN_MS);expect(spellMotionLifetime(cue,true)).toBe(HAVEN_REDUCED_MS);
  const mirrored=havenResult(projectStateForSeat(s,'ai'),projectStateForSeat(r.state,'ai'),'ai','cast',projectEventsForSeat(r.events,'ai'));
  expect(mirrored).toEqual({...result,side:'ai'});
  expect(getConditionTrackers(r.state).find(x=>x.cardId===HEDGEHOG_HAVEN)).toMatchObject({side:'player',remaining:1});
  const events:GameEvent[]=[];applyStatus(r.state,'player',{kind:'MINION',instanceId:'foe'},'bleeding',2,events,undefined,undefined,{damagePerStack:1});
  expect(havenLacerations(r.state,events).size).toBe(1);
  r.state.turnNumber++;expect(getConditionTrackers(r.state).some(x=>x.cardId===HEDGEHOG_HAVEN)).toBe(false);expect(havenLacerations(r.state,events).size).toBe(0);
 });
 it.each([[1280,720],[390,720],[720,390]] as const)('draws finite geometry at %sx%s',(w,h)=>{
  const labels:string[]=[];const ctx=new Proxy({}, {get:(_,k)=>{
   if(k==='canvas')return {width:w,height:h};if(k==='createRadialGradient')return ()=>({addColorStop(){}});if(k==='globalAlpha')return 1;
   return (...a:unknown[])=>{if(a.some(v=>typeof v==='number'&&!Number.isFinite(v)))throw Error('nonfinite');if(k==='fillText')labels.push(String(a[0]));};
  }}) as CanvasRenderingContext2D;
  for(const reduced of [true,false])for(const time of [0,200,600,1200,1800,2450,2900])drawHedgehogHaven(ctx,{x:w/2,y:h/2},w*.8,{king:{from:{x:w*.8,y:h*.7},to:{x:w*.5,y:h*.7},swap:true},penalties:[{at:{x:w*.5,y:h*.25},amount:2,stacks:2}]},time,w<560,reduced);
  expect(labels.some(x=>x.includes('-2 ATK'))).toBe(true);
 });
});
