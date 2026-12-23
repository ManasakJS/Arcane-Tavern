import {describe,it,expect} from 'vitest';
import {createCardPractice} from '@/engine/cardPractice';
import {getCardDef} from '@/engine/cardRegistry';
import {dispatchAction} from '@/engine/reducer';
import {projectStateForSeat,projectEventsForSeat} from '../../../server/projection';
import {NATURAL_SELECTION_ID,selectionResults,planNaturalSelection,drawNaturalSelection,NATURAL_SELECTION_MS,NATURAL_SELECTION_REDUCED_MS} from '../naturalSelection';
import {spellMotionLifetime} from '../spellMotion';
import type {PlayerId} from '@/engine/types';
const anchors={board:(s:PlayerId)=>({x:480,y:s==='player'?480:200,width:700}),hero:(s:PlayerId)=>({x:480,y:s==='player'?620:80}),draw:(s:PlayerId)=>({x:480,y:s==='player'?680:40})};
describe('Natural Selection real private hand generation',()=>{
 it.each([false,true])('shows the actual ten results and Infection only to their owner, enhanced=%s',enhanced=>{
  const s=createCardPractice(NATURAL_SELECTION_ID,42)!;s.players.player.manaPool.GREEN=60;
  s.players.player.hand=s.players.player.hand.slice(0,1);s.players.player.hand[0]!.infection=enhanced?20:0;
  const instanceId=s.players.player.hand[0]!.instanceId;
  const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId});
  const result=selectionResults(s,r.state,'player',instanceId,r.events);
  expect(result.tiers).toEqual(r.state.players.player.hand.map(c=>getCardDef(c.cardId).rarity));
  expect(result.enhanced).toBe(enhanced);expect(result.tiers).toHaveLength(10);
  if(enhanced)expect(result.tiers.every(r=>r==='RARE'||r==='EPIC')).toBe(true);
  const mirrored=selectionResults(projectStateForSeat(s,'ai'),projectStateForSeat(r.state,'ai'),'ai',instanceId,projectEventsForSeat(r.events,'ai'));
  expect(mirrored).toEqual({tiers:Array(10).fill('HIDDEN'),enhanced:false});
  const local=planNaturalSelection('player',anchors,result)[0]!;
  expect(local).toMatchObject({cinematic:'naturalSelection',at:{x:480,y:340},naturalSelection:{destination:{x:480,y:680},tiers:result.tiers}});
  expect(spellMotionLifetime(local,false)).toBe(NATURAL_SELECTION_MS);
  expect(spellMotionLifetime(local,true)).toBe(NATURAL_SELECTION_REDUCED_MS);
  expect(planNaturalSelection('ai',anchors,mirrored)[0]?.naturalSelection?.destination).toEqual({x:480,y:40});
 });
 it('does not fabricate ten cards if no public/local results are available',()=>{
  const s=createCardPractice(NATURAL_SELECTION_ID,42)!;
  expect(selectionResults(s,s,'player','missing',[])).toEqual({tiers:[],enhanced:false});
  expect(selectionResults(s,s,'ai','missing',[])).toEqual({tiers:[],enhanced:false});
 });
 it.each([[1280,720],[390,720],[720,390]] as const)('draws finite tree and seed geometry at %sx%s', (w,h)=>{
  const labels:string[]=[];const ctx=new Proxy({}, {get:(_,k)=>{
   if(k==='canvas')return {width:w,height:h};
   if(k==='createLinearGradient'||k==='createRadialGradient')return ()=>({addColorStop(){}});
   if(k==='globalAlpha')return 1;
   return (...a:unknown[])=>{if(a.some(v=>typeof v==='number'&&!Number.isFinite(v)))throw Error('nonfinite');if(k==='fillText')labels.push(String(a[0]));};
  }}) as CanvasRenderingContext2D;
  for(const reduced of [false,true])for(const t of [0,250,600,1150,1800,2400,2790])drawNaturalSelection(ctx,{x:w/2,y:h/2},w*.8,{destination:{x:w/2,y:h*.92},tiers:Array(10).fill('HIDDEN'),enhanced:false},t,w<560,reduced);
  expect(labels.some(x=>x.includes('10'))).toBe(true);
 });
});
