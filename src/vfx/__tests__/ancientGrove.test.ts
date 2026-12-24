import {describe,it,expect} from 'vitest';
import {createCardPractice} from '@/engine/cardPractice';
import {dispatchAction} from '@/engine/reducer';
import {PANSA_GROVE,GIANT_PANSA,PANSA_STOP} from '@/engine/pansaGrove';
import {projectStateForSeat,projectEventsForSeat} from '../../../server/projection';
import {groveSummonEvents,planAncientGrove,drawAncientGrove,GROVE_MS,GROVE_REDUCED_MS} from '../ancientGrove';
import {spellMotionLifetime} from '../spellMotion';
import type {PlayerId} from '@/engine/types';
const anchors={board:(s:PlayerId)=>({x:480,y:s==='player'?470:180,width:720}),hero:(s:PlayerId)=>({x:480,y:s==='player'?620:80}),graveyard:(s:PlayerId)=>({x:850,y:s==='player'?520:100}),resource:(s:PlayerId)=>({x:220,y:s==='player'?580:90}),slot:(s:PlayerId,i:number)=>({x:100+i*110,y:s==='player'?470:180})};
describe('Ancient Grove actual summons',()=>{
 it('animates just the four real new Pansa instances, payment mode and amount, including mirror projection',()=>{
  const s=createCardPractice(PANSA_GROVE,89)!;for(const p of Object.values(s.players)){p.board.fill(null);p.deck=[];p.graveyard=[];p.hand=[];p.field=null;}
  const p=s.players.player;p.hand=[{cardId:PANSA_GROVE,instanceId:'cast'}];p.resources.GREEN=12;p.hero.hp=60;p.hero.maxHp=60;p.graveyard=Array.from({length:48},(_,i)=>({cardId:'glo-grn-006',instanceId:'grave'+i}));
  const cast=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'cast'});
  const pay=(q:typeof s,...id:string[])=>dispatchAction(q,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:id});
  const res=pay(cast.state,'pansa-resource'),life=pay(res.state,'pansa-life'),ex=pay(life.state,'pansa-exile'),done=pay(ex.state,...Array.from({length:48},(_,i)=>'grave'+i));
  const steps=[{before:s,result:cast,kind:'free',cost:0,ordinal:1},{before:cast.state,result:res,kind:'resource',cost:12,ordinal:2},{before:res.state,result:life,kind:'life',cost:24,ordinal:3},{before:ex.state,result:done,kind:'exile',cost:48,ordinal:4}];
  for(const {before,result,kind,cost,ordinal} of steps){
   const event=result.events.find(e=>e.type==='MINION_SUMMONED'&&e.cardId===GIANT_PANSA)!;if(event.type!=='MINION_SUMMONED')throw Error('Expected Pansa summon');const m=groveSummonEvents(before,result.events);
   expect(m.size).toBe(1);expect(m.get(event.id)).toMatchObject({side:'player',kind,cost,ordinal,slot:event.slotIndex});
   const projected=groveSummonEvents(projectStateForSeat(before,'ai'),projectEventsForSeat(result.events,'ai'));expect(projected.get(event.id)).toMatchObject({side:'ai',kind,cost,ordinal,slot:event.slotIndex});
   const cue=planAncientGrove(m.get(event.id)!,anchors)!;
   expect(cue.groveMark?.destination).toEqual(anchors.slot('player',event.slotIndex));expect(spellMotionLifetime(cue,false)).toBe(GROVE_MS);expect(spellMotionLifetime(cue,true)).toBe(GROVE_REDUCED_MS);
  }
  expect(groveSummonEvents(life.state,ex.events).size).toBe(0);
  expect(groveSummonEvents(cast.state,pay(cast.state,PANSA_STOP).events).size).toBe(0);
  expect(groveSummonEvents(s,[...cast.events,...res.events,...life.events,...ex.events,...done.events]).size).toBe(4);
  expect(groveSummonEvents(s,res.events).size).toBe(0);
 });
 it.each([[1280,720],[390,720],[720,390]] as const)('uses finite geometry at %sx%s',(w,h)=>{
  const labels:string[]=[];const ctx=new Proxy({}, {get:(_,k)=>{
   if(k==='canvas')return {width:w,height:h};if(k==='createRadialGradient')return ()=>({addColorStop(){}});if(k==='globalAlpha')return 1;
   return (...a:unknown[])=>{if(a.some(v=>typeof v==='number'&&!Number.isFinite(v)))throw Error('nonfinite');if(k==='fillText')labels.push(String(a[0]));};
  }}) as CanvasRenderingContext2D;
  for(const reduced of [true,false])for(const time of [0,200,600,1200,1800,2450,2900])drawAncientGrove(ctx,{x:w/2,y:h/2},w*.8,{side:'player',kind:'exile',cost:48,ordinal:4,slot:3,origin:{x:w*.9,y:h*.85},destination:{x:w/2,y:h*.68}},time,w<560,reduced);
  expect(labels.some(x=>x.includes('48'))).toBe(true);
 });
 it.each(['free','resource','life','exile'] as const)('animates living roots, portal and payment paths for %s; keeps reduced motion lightweight',kind=>{
  function calls(reduced:boolean){
   const paths:Record<string,number>={};const labels:string[]=[];
   const ctx=new Proxy({}, {get:(_,key)=>{
    if(key==='canvas')return {width:960,height:540};if(key==='globalAlpha')return 1;if(key==='createRadialGradient')return ()=>({addColorStop(){}});
    return (...a:unknown[])=>{const k=String(key);paths[k]=(paths[k]??0)+1;if(a.some(v=>typeof v==='number'&&!Number.isFinite(v)))throw Error('nonfinite');if(k==='fillText')labels.push(String(a[0]));};
   }}) as CanvasRenderingContext2D;
   const mark={side:'player' as const,kind,cost:kind==='free'?0:12,ordinal:kind==='free'?1:2,slot:3,origin:{x:820,y:460},destination:{x:480,y:400}};
   for(const elapsed of reduced?[150,300,450]:[400,950,1650,2100,2650,2780])drawAncientGrove(ctx,{x:480,y:260},680,mark,elapsed,false,reduced);
   return {paths,labels};
  }
  const full=calls(false),quiet=calls(true);
  expect(full.paths.lineTo).toBeGreaterThan(100);
  expect(full.paths.quadraticCurveTo).toBeGreaterThan(30);
  expect(quiet.paths.lineTo??0).toBe(0);
  expect(quiet.paths.quadraticCurveTo??0).toBe(0);
  expect(full.labels.some(v=>v.includes('GIANT PANSA'))).toBe(true);expect(quiet.labels.some(v=>v.includes('GIANT PANSA'))).toBe(true);
 });

});
