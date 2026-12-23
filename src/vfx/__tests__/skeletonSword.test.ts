import {describe,it,expect} from 'vitest';
import {buildCardScenario} from '@/engine/cardPractice';
import {getCardDef} from '@/engine/cardRegistry';
import {placeMinionInSlot} from '@/engine/effects';
import {dispatchAction} from '@/engine/reducer';
import type {GameEvent} from '@/engine/events';
import type {PlayerId,TargetRef} from '@/engine/types';
import {projectEventsForSeat} from '../../../server/projection';
import {SKELETON_SWORD_ID,planSkeletonSword,drawSkeletonSword,SKELETON_SWORD_MS,SKELETON_SWORD_REDUCED_MS} from '../skeletonSword';
import {spellMotionLifetime} from '../spellMotion';
const marks=(e:GameEvent[])=>e.filter(x=>x.type==='SKELETON_SWORD_RESOLVED');
const other=(s:PlayerId):PlayerId=>s==='player'?'ai':'player';
const anchors={hero:(s:PlayerId)=>({x:480,y:s==='player'?620:75}),board:(s:PlayerId)=>({x:480,y:s==='player'?460:180,width:720}),graveyard:(s:PlayerId)=>({x:100,y:s==='player'?550:90}),target:(t:TargetRef)=>t.kind==='MINION'?{x:650,y:180}:null};
function fixture(side:PlayerId,armor=0){
 const s=buildCardScenario(getCardDef(SKELETON_SWORD_ID),42);s.activePlayer=side;s.clock.activeClockPlayer=side;s.turnStep='MAIN_1';
 for(const pid of ['player','ai'] as const){const p=s.players[pid];p.hand=[];p.field=null;p.board.fill(null);p.graveyard=[];p.hero.hp=40;p.manaPool.BLACK=p.maxManaPool.BLACK=40;p.deck=[];}
 s.players[side].hand=[{cardId:SKELETON_SWORD_ID,instanceId:'sword'}];
 s.players[side].graveyard=Array.from({length:4},(_,i)=>({cardId:'dec12-black-002',instanceId:'g'+i}));
 const target=placeMinionInSlot(s,other(side),getCardDef('dawn_squire'),'target',4);target.health=20;target.maxHealth=20;target.armor=armor;
 return s;
}
describe('Skeleton Sword confirmation cinematic',()=>{
 it.each(['player','ai'] as const)('only animates confirmed exile and actual damage for %s',side=>{
  const first=dispatchAction(fixture(side),{type:'PLAY_CARD',playerId:side,instanceId:'sword',target:{kind:'MINION',instanceId:'target'}});
  expect(marks(first.events)).toHaveLength(0);expect(first.state.pendingBoardKeepChoice?.outcome).toBe('SKELETON_SWORD_GRAVE');
  const r=dispatchAction(first.state,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:side,instanceIds:['g0','g1','g2']});
  const m=marks(r.events)[0]!;
  expect(m).toMatchObject({playerId:side,exiled:3,damage:3,armor:0,target:{kind:'MINION',instanceId:'target'}});
  expect(r.state.players[side].graveyard.map(x=>x.instanceId)).toEqual(expect.arrayContaining(['g3']));
  expect(r.state.players[other(side)].board[4]?.health).toBe(17);
  expect(r.events.indexOf(m)).toBeLessThan(r.events.findIndex(e=>e.type==='DAMAGE_DEALT'&&e.sourceCardId===SKELETON_SWORD_ID));
  const mirrored=marks(projectEventsForSeat(r.events,'ai'))[0]!;expect(mirrored).toEqual({...m,playerId:other(side)});
  const cue=planSkeletonSword(mirrored,anchors)!;expect(cue.swordMark).toMatchObject({exiled:3,damage:3,armor:0,target:{x:650,y:180}});
  expect(spellMotionLifetime(cue,false)).toBe(SKELETON_SWORD_MS);expect(spellMotionLifetime(cue,true)).toBe(SKELETON_SWORD_REDUCED_MS);
 });
 it('fully absorbed attack shows armor and zero HP damage',()=>{
  const first=dispatchAction(fixture('player',5),{type:'PLAY_CARD',playerId:'player',instanceId:'sword',target:{kind:'MINION',instanceId:'target'}});
  const r=dispatchAction(first.state,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['g0','g1']});
  expect(marks(r.events)[0]).toMatchObject({exiled:2,damage:0,armor:2});
 });
 it('rejects zero picks instead of showing a fake strike',()=>{
  const first=dispatchAction(fixture('player'),{type:'PLAY_CARD',playerId:'player',instanceId:'sword',target:{kind:'MINION',instanceId:'target'}});
  expect(()=>dispatchAction(first.state,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:[]})).toThrow();
 });
 it.each([[1280,720],[390,720],[720,390]])('draws finite geometry and real values %sx%s',(w,h)=>{
  const labels:string[]=[];const ctx=new Proxy({}, {get:(_o,k)=>{if(k==='canvas')return {width:w,height:h};if(k==='createRadialGradient'||k==='createLinearGradient')return ()=>({addColorStop(){}});return (...a:unknown[])=>{if(a.some(x=>typeof x==='number'&&!Number.isFinite(x)))throw Error('nonfinite geometry');if(k==='fillText')labels.push(String(a[0]));}}}) as CanvasRenderingContext2D;
  for(const reduced of [false,true])for(const ms of [0,120,350,650,1300,2200,2800,3400,4000])drawSkeletonSword(ctx,{x:w/2,y:h/2},w*.8,{grave:{x:w*.08,y:h*.88},target:{x:w*.72,y:h*.25},exiled:7,damage:5,armor:2},ms,w<560,reduced);
  expect(labels).toContain('SKELETON SWORD');expect(labels).toContain('7 SKELETONS EXILED');expect(labels).toContain('−5 HP');expect(labels).toContain('2 ARMOR');
 });
});
