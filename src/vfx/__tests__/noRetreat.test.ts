import {describe,it,expect} from 'vitest';
import {createCardPractice} from '@/engine/cardPractice';
import {getCardDef} from '@/engine/cardRegistry';
import {placeMinionInSlot,cleanupEndOfTurn} from '@/engine/effects';
import {dispatchAction} from '@/engine/reducer';
import {projectStateForSeat,projectEventsForSeat} from '../../../server/projection';
import {NO_RETREAT_ID,noRetreatResult,planNoRetreat,drawNoRetreat,NO_RETREAT_MS,NO_RETREAT_REDUCED_MS} from '../noRetreat';
import {spellMotionLifetime} from '../spellMotion';
import {planSpellShowcase} from '../spellShowcase';
import type {PlayerId} from '@/engine/types';
const a={board:(s:PlayerId)=>({x:480,y:s==='player'?470:180,width:720}),hero:(s:PlayerId)=>({x:480,y:s==='player'?620:80}),slot:(s:PlayerId,i:number)=>({x:100+i*110,y:s==='player'?470:180}),target:()=>null};
describe('Order: No Retreat outcome-driven VFX',()=>{
 it.each([true,false])('only actual permanent buffs all=%s',all=>{
  const s=createCardPractice(NO_RETREAT_ID,42)!;for(const p of Object.values(s.players)){p.board.fill(null);p.hand=[];p.field=null;}
  s.players.player.hand=[{cardId:NO_RETREAT_ID,instanceId:'cast'}];s.players.player.manaPool.YELLOW=60;
  for(let i=0;i<7;i++)placeMinionInSlot(s,'player',getCardDef('iron_golem'),'ally'+i,i);
  if(!all){s.players.player.board[2]!.diveState={level:'ABYSSAL'};s.players.player.board[3]!.edenStatsLocked=true;}
  placeMinionInSlot(s,'ai',getCardDef('iron_golem'),'foe',0);
  const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'cast'}),res=noRetreatResult(s,'player','cast',r.events)!;
  const slots=all?[0,1,2,3,4,5,6]:[0,1,4,5,6];
  expect(res).toEqual({side:'player',buffs:slots.map(slot=>({slot,attack:4,health:4}))});
  expect(noRetreatResult(projectStateForSeat(s,'ai'),'ai','cast',projectEventsForSeat(r.events,'ai'))).toEqual({...res,side:'ai'});
  const cast=r.events.find(e=>e.type==='SPELL_CAST'&&e.instanceId==='cast');if(cast?.type!=='SPELL_CAST')throw Error('cast missing');
  const [cue]=planSpellShowcase(getCardDef(NO_RETREAT_ID),cast,{...a,noRetreatResult:res},r.events);
  expect(cue.noRetreatMark?.buffs.map(b=>b.at)).toEqual(slots.map(i=>a.slot('player',i)));
  expect(spellMotionLifetime(cue,false)).toBe(NO_RETREAT_MS);expect(spellMotionLifetime(cue,true)).toBe(NO_RETREAT_REDUCED_MS);
  cleanupEndOfTurn(r.state,[],'player');for(let i=0;i<7;i++){expect(r.state.players.player.board[i]?.attack).toBe(s.players.player.board[i]!.attack+(slots.includes(i)?4:0));expect(r.state.players.player.board[i]?.maxHealth).toBe(s.players.player.board[i]!.maxHealth+(slots.includes(i)?4:0));}
  expect(r.state.players.ai.board[0]?.attack).toBe(s.players.ai.board[0]?.attack);
 });
 it('empty target row never fabricates buffs',()=>{
  const s=createCardPractice(NO_RETREAT_ID,42)!;s.players.player.board.fill(null);
  expect(noRetreatResult(s,'player','cast',[{id:'1',type:'SPELL_CAST',cardId:NO_RETREAT_ID,instanceId:'cast',playerId:'player'}])).toEqual({side:'player',buffs:[]});
  expect(planNoRetreat({side:'player',buffs:[]},a)?.noRetreatMark?.buffs).toEqual([]);
 });
 it.each([[960,540],[390,720],[720,390]])('motion finite %i x %i',(w,h)=>{
  const labels:string[]=[];const c=new Proxy({}, {get:(_,k)=>{if(k==='canvas')return{width:w,height:h};if(k==='createRadialGradient'||k==='createLinearGradient')return()=>({addColorStop(){}});if(k==='globalAlpha')return 1;return (...args:unknown[])=>{if(args.some(v=>typeof v==='number'&&!Number.isFinite(v)))throw Error('nonfinite');if(k==='fillText')labels.push(String(args[0]));};}}) as CanvasRenderingContext2D;
  for(const reduced of [true,false])for(const ms of [0,250,570,950,1600,2300,2650,3000,3500,4000])drawNoRetreat(c,{x:w/2,y:h/2},w*.85,{direction:1,buffs:Array.from({length:7},(_,i)=>({at:{x:w*(.1+i*.13),y:h*.76},attack:4,health:4}))},ms,w<560,reduced);
  expect(labels).toContain('+4/+4');expect(labels).toContain('7 CREATURES EMPOWERED');
 });
});
