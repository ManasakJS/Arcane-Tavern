import {describe,it,expect} from 'vitest';
import {createCardPractice} from '@/engine/cardPractice';
import {getCardDef} from '@/engine/cardRegistry';
import {placeMinionInSlot,cleanupEndOfTurn} from '@/engine/effects';
import {dispatchAction} from '@/engine/reducer';
import {projectStateForSeat,projectEventsForSeat} from '../../../server/projection';
import {WILD_WRATH_ID,wildWrathResult,planWildWrath,drawWildWrath,WILD_WRATH_MS,WILD_WRATH_REDUCED_MS} from '../wildWrath';
import {spellMotionLifetime} from '../spellMotion';
import {planSpellShowcase} from '../spellShowcase';
import type {PlayerId} from '@/engine/types';
const anchors={board:(s:PlayerId)=>({x:480,y:s==='player'?470:180,width:720}),hero:(s:PlayerId)=>({x:480,y:s==='player'?620:80}),slot:(s:PlayerId,i:number)=>({x:100+i*110,y:s==='player'?470:180}),target:()=>null};
describe('Wild Wrath',()=>{
 it.each([true,false])('real cast with eligible creatures, exclusions, all seven=%s',all=>{
  const s=createCardPractice(WILD_WRATH_ID,42)!;for(const p of Object.values(s.players)){p.board.fill(null);p.hand=[];p.field=null;}
  s.players.player.hand=[{cardId:WILD_WRATH_ID,instanceId:'cast'}];s.players.player.manaPool.GREEN=60;
  for(let i=0;i<7;i++)placeMinionInSlot(s,'player',getCardDef('iron_golem'),'ally'+i,i);
  if(!all){s.players.player.board[2]!.diveState={level:'ABYSSAL'};s.players.player.board[3]!.edenStatsLocked=true;s.players.player.board[5]!.diveState={level:'DEEP'};}
  placeMinionInSlot(s,'ai',getCardDef('iron_golem'),'foe',0);
  const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'cast'}),result=wildWrathResult(s,'player','cast',r.events)!;
  const slots=all?[0,1,2,3,4,5,6]:[0,1,4,5,6];
  expect(result).toEqual({side:'player',buffs:slots.map(slot=>({slot,amount:3}))});
  for(let i=0;i<7;i++)expect(r.state.players.player.board[i]?.attack).toBe(s.players.player.board[i]!.attack+(slots.includes(i)?3:0));
  const mirrored=wildWrathResult(projectStateForSeat(s,'ai'),'ai','cast',projectEventsForSeat(r.events,'ai'));
  expect(mirrored).toEqual({...result,side:'ai'});
  const cast=r.events.find(e=>e.type==='SPELL_CAST'&&e.instanceId==='cast');if(cast?.type!=='SPELL_CAST')throw Error('cast missing');
  const [cue]=planSpellShowcase(getCardDef(WILD_WRATH_ID),cast,{...anchors,wildWrathResult:result},r.events);
  expect(cue?.wildWrathMark?.buffs.map(b=>b.at)).toEqual(slots.map(i=>anchors.slot('player',i)));
  expect(spellMotionLifetime(cue!,false)).toBe(WILD_WRATH_MS);expect(spellMotionLifetime(cue!,true)).toBe(WILD_WRATH_REDUCED_MS);
  cleanupEndOfTurn(r.state,[],'player');for(let i=0;i<7;i++)expect(r.state.players.player.board[i]?.attack).toBe(s.players.player.board[i]!.attack);
 });
 it('no recipients and unrelated subsequent casts do not invent buffs',()=>{
  const s=createCardPractice(WILD_WRATH_ID,42)!;s.players.player.board.fill(null);
  const events=[{id:'1',type:'SPELL_CAST',cardId:WILD_WRATH_ID,instanceId:'cast',playerId:'player'}] as const;
  expect(wildWrathResult(s,'player','cast',events)).toEqual({side:'player',buffs:[]});
  expect(wildWrathResult(s,'player','different',events)).toBeNull();expect(planWildWrath({side:'player',buffs:[]},anchors)?.wildWrathMark?.buffs).toEqual([]);
 });
 it.each([[1280,720],[390,720],[720,390]] as const)('finite motion at %sx%s',(w,h)=>{
  const labels:string[]=[];const ctx=new Proxy({}, {get:(_,k)=>{if(k==='canvas')return {width:w,height:h};if(k==='createRadialGradient'||k==='createLinearGradient')return ()=>({addColorStop(){}});if(k==='globalAlpha')return 1;return (...a:unknown[])=>{if(a.some(v=>typeof v==='number'&&!Number.isFinite(v)))throw Error('nonfinite');if(k==='fillText')labels.push(String(a[0]));};}}) as CanvasRenderingContext2D;
  for(const reduced of [true,false])for(const ms of [0,200,500,800,1200,1800,2450,2900,3400])drawWildWrath(ctx,{x:w/2,y:h/2},w*.8,{buffs:Array.from({length:7},(_,i)=>({at:{x:w*(.1+i*.13),y:h*.72},amount:3}))},ms,w<560,reduced);
  expect(labels).toContain('+3 ATK');
 });
});
