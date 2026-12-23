import {describe,it,expect} from 'vitest';
import {createCardPractice} from '@/engine/cardPractice';
import {getCardDef} from '@/engine/cardRegistry';
import {placeMinionInSlot} from '@/engine/effects';
import {dispatchAction} from '@/engine/reducer';
import {projectStateForSeat,projectEventsForSeat} from '../../../server/projection';
import {FOREST_WRATH_ID,forestWrathResult,planForestWrath,drawForestWrath,WRATH_MS,WRATH_REDUCED_MS} from '../forestWrath';
import {spellMotionLifetime} from '../spellMotion';
import {planSpellShowcase} from '../spellShowcase';
import type {PlayerId} from '@/engine/types';
const anchors={board:(s:PlayerId)=>({x:480,y:s==='player'?470:180,width:720}),hero:(s:PlayerId)=>({x:480,y:s==='player'?620:80}),slot:(s:PlayerId,i:number)=>({x:100+i*110,y:s==='player'?470:180}),target:()=>null};
describe('Forest Wrath',()=>{
 it.each([true,false])('real cast, actual status targets and Laceration=%s',evolves=>{
  const s=createCardPractice(FOREST_WRATH_ID,42)!;for(const p of Object.values(s.players)){p.board.fill(null);p.hand=[];p.field=null;}
  s.players.player.hand=[{cardId:FOREST_WRATH_ID,instanceId:'cast'}];s.players.player.manaPool.GREEN=60;
  placeMinionInSlot(s,'player',getCardDef('iron_golem'),'friendly',1);
  const foe=placeMinionInSlot(s,'ai',getCardDef('iron_golem'),'foe',2);
  if(evolves){foe.statuses.bleeding=3;foe.statuses.bleedingDamage=[1,1,1];}
  placeMinionInSlot(s,'ai',getCardDef('iron_golem'),'abyss',3).diveState={level:'ABYSSAL'};
  placeMinionInSlot(s,'ai',getCardDef('iron_golem'),'deep',5).diveState={level:'DEEP'};
  const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'cast'});
  const result=forestWrathResult(s,'player','cast',r.events)!;
  expect(result).toEqual({side:'player',hits:[{slot:2,stacks:evolves?0:1,laceration:evolves},{slot:5,stacks:1,laceration:false}]});
  expect(r.state.players.ai.board[5]?.statuses.bleedingDamage).toEqual([3]);
  const mirror=forestWrathResult(projectStateForSeat(s,'ai'),'ai','cast',projectEventsForSeat(r.events,'ai'));
  expect(mirror).toEqual({...result,side:'ai'});
  const cast=r.events.find(e=>e.type==='SPELL_CAST'&&e.instanceId==='cast');if(cast?.type!=='SPELL_CAST')throw Error('cast missing');
  const [cue]=planSpellShowcase(getCardDef(FOREST_WRATH_ID),cast,{...anchors,wrathResult:result},r.events);
  expect(cue?.wrathMark?.hits.map(h=>h.at)).toEqual([anchors.slot('ai',2),anchors.slot('ai',5)]);
  expect(spellMotionLifetime(cue!,false)).toBe(WRATH_MS);expect(spellMotionLifetime(cue!,true)).toBe(WRATH_REDUCED_MS);
 });
 it('empty outcomes show no hits and no unrelated status targets',()=>{
  const s=createCardPractice(FOREST_WRATH_ID,42)!;s.players.ai.board.fill(null);
  const events=[{id:'1',type:'SPELL_CAST',cardId:FOREST_WRATH_ID,instanceId:'cast',playerId:'player'}] as const;
  expect(forestWrathResult(s,'player','cast',events)).toEqual({side:'player',hits:[]});
  expect(forestWrathResult(s,'player','different',events)).toBeNull();
  expect(planForestWrath({side:'player',hits:[]},anchors)?.wrathMark?.hits).toEqual([]);
 });
 it.each([[1280,720],[390,720],[720,390]] as const)('finite motion at %sx%s',(w,h)=>{
  const labels:string[]=[];const ctx=new Proxy({}, {get:(_,k)=>{if(k==='canvas')return {width:w,height:h};if(k==='createRadialGradient')return ()=>({addColorStop(){}});if(k==='globalAlpha')return 1;return (...a:unknown[])=>{if(a.some(v=>typeof v==='number'&&!Number.isFinite(v)))throw Error('nonfinite');if(k==='fillText')labels.push(String(a[0]));};}}) as CanvasRenderingContext2D;
  for(const reduced of [true,false])for(const ms of [0,200,500,800,1200,1800,2450,3000])drawForestWrath(ctx,{x:w/2,y:h/2},w*.8,{hits:[{at:{x:w*.3,y:h*.25},stacks:1,laceration:false},{at:{x:w*.7,y:h*.25},stacks:0,laceration:true}]},ms,w<560,reduced);
  expect(labels).toContain('LACERATION');expect(labels).toContain('BLEEDING +1');
 });
});
