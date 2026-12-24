import{describe,it,expect}from 'vitest';
import{createCardPractice}from '@/engine/cardPractice';
import{getCardDef}from '@/engine/cardRegistry';
import{placeMinionInSlot}from '@/engine/effects';
import{dispatchAction}from '@/engine/reducer';
import type{PlayerId}from '@/engine/types';
import type{GameEvent}from '@/engine/events';
import{projectEventsForSeat}from '../../../server/projection';
import{MIDAS_CASTLE_ID,planMidasCastleEntry,planMidasCastleRoll,drawMidasCastle,castleDuration}from '../midasCastle';
import{spellMotionLifetime}from '../spellMotion';
const a={hero:(s:PlayerId)=>({x:480,y:s==='player'?515:25}),board:(s:PlayerId)=>({x:480,y:s==='player'?420:130,width:720}),field:()=>({x:870,y:400}),slot:(s:PlayerId,i:number)=>({x:100+i*110,y:s==='player'?420:130})};
function act(n:number,big:number,small:number,seed=42){
 const s=createCardPractice(MIDAS_CASTLE_ID,seed)!;for(const p of Object.values(s.players)){p.board.fill(null);p.field=null;p.hand=[];}const p=s.players.player;
 p.manaPool.YELLOW=40;p.maxManaPool.YELLOW=40;p.hand=[{cardId:MIDAS_CASTLE_ID,instanceId:'castle'},...Array.from({length:big},(_,i)=>({cardId:'dec13-midas-010',instanceId:'big'+i})),...Array.from({length:small},(_,i)=>({cardId:'dec13-midas-009',instanceId:'small'+i}))];
 for(let i=0;i<n;i++)placeMinionInSlot(s,'player',getCardDef('iron_golem'),'old'+i,i);
 const play=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'castle'});const e=play.events.find(e=>e.type==='FIELD_PLAYED');if(e?.type!=='FIELD_PLAYED')throw Error('field not played');
 expect(planMidasCastleEntry(e,a)?.castleMark?.mode).toBe('enter');const tap=dispatchAction(play.state,{type:'ACTIVATE_ABILITY',sourceKind:'FIELD',playerId:'player',instanceId:'castle',abilityId:'midas-castle-miners'});expect(tap.state.pendingDrawHandChoice?.destination).toBe('MIDAS_CASTLE');expect(tap.events.some(e=>e.type==='MIDAS_CASTLE_RESOLVED')).toBe(false);
 const ids=tap.state.players.player.hand.map(c=>c.instanceId);const r=dispatchAction(tap.state,{type:'RESOLVE_DRAW_HAND_CHOICE',playerId:'player',instanceId:ids[0],instanceIds:ids});const mark=r.events.find((x):x is Extract<GameEvent,{type:'MIDAS_CASTLE_RESOLVED'}>=>x.type==='MIDAS_CASTLE_RESOLVED')!;return{r,mark};
}
describe('Midas Golden Castle Field',()=>{
 it.each([0,5,7])('100 percent success with %i occupied',n=>{
  const{r,mark}=act(n,2,0);expect(mark).toMatchObject({small:0,large:2,odds:100,success:true,slots:Array.from({length:Math.min(4,7-n)},(_,i)=>n+i)});
  expect(r.state.players.player.hand).toHaveLength(0);expect(r.events.filter(e=>e.type==='MINION_SUMMONED'&&e.cardId==='dec13-midas-014')).toHaveLength(Math.min(4,7-n));
  const mirrored=projectEventsForSeat(r.events,'ai').find((e):e is Extract<GameEvent,{type:'MIDAS_CASTLE_RESOLVED'}>=>e.type==='MIDAS_CASTLE_RESOLVED')!;expect(mirrored).toEqual({...mark,playerId:'ai'});const cue=planMidasCastleRoll(mirrored,a)!;expect(cue.castleMark?.slots).toEqual(mark.slots.map(i=>a.slot('ai',i)));expect(spellMotionLifetime(cue,false)).toBe(castleDuration('roll',false));
 });
 it('10 percent roll may fail with no phantom summons; count paid ores',()=>{
  const attempts=Array.from({length:20},(_,i)=>act(0,0,1,i+1));const fail=attempts.find(x=>!x.mark.success)!;expect(fail.mark).toMatchObject({small:1,large:0,odds:10,success:false,slots:[]});
  expect(fail.r.events.filter(x=>x.type==='MINION_SUMMONED')).toHaveLength(0);expect(fail.r.state.players.player.hand).toHaveLength(0);
 });
 it.each([[960,540],[390,720]])('finite renderer %i %i',(w,h)=>{
  const labels:string[]=[];const c=new Proxy({}, {get:(_,k)=>{if(k==='canvas')return{width:w,height:h};if(k==='createRadialGradient'||k==='createLinearGradient')return()=>({addColorStop(){}});if(k==='globalAlpha')return 1;return (...args:unknown[])=>{if(args.some(v=>typeof v==='number'&&!Number.isFinite(v)))throw Error('nonfinite');if(k==='fillText')labels.push(String(args[0]));};}}) as CanvasRenderingContext2D;
  for(const reduced of [true,false])for(const success of [true,false])for(const t of [200,450,1000,2300,3200,4200])drawMidasCastle(c,{x:w/2,y:h/2},w*.85,{mode:'roll',field:{x:w*.92,y:h*.80},small:2,large:1,odds:70,success,slots:success?[{x:w*.5,y:h*.74}]:[]},t,w<560,reduced);
  expect(labels).toContain('70% CHANCE · SUCCESS');expect(labels).toContain('70% CHANCE · FAILED');expect(labels).toContain('0 MINERS SUMMONED');
 });
});
