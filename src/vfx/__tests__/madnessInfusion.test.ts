import {describe,it,expect} from 'vitest';
import {buildCardScenario} from '@/engine/cardPractice';
import {getCardDef} from '@/engine/cardRegistry';
import {placeMinionInSlot,resolveEffects,startTurn} from '@/engine/effects';
import {dispatchAction} from '@/engine/reducer';
import type {GameEvent} from '@/engine/events';
import type {PlayerId} from '@/engine/types';
import {projectEventsForSeat} from '../../../server/projection';
import {MADNESS_ID,planMadness,drawMadness,madnessDuration} from '../madnessInfusion';
import {planSpellShowcase} from '../spellShowcase';
import {spellMotionLifetime} from '../spellMotion';
const marks=(e:GameEvent[])=>e.filter(x=>x.type==='MADNESS_INFUSION_RESOLVED');
const other=(s:PlayerId):PlayerId=>s==='player'?'ai':'player';
function fixture(side:PlayerId,n=3,hp=40){
 const s=buildCardScenario(getCardDef(MADNESS_ID),42);s.activePlayer=side;s.clock.activeClockPlayer=side;s.turnStep='MAIN_1';
 for(const pid of ['player','ai'] as const){const p=s.players[pid];p.hand=[];p.field=null;p.board.fill(null);p.hero.hp=40;p.manaPool.BLACK=p.maxManaPool.BLACK=40;p.deck=Array.from({length:20},(_,i)=>({cardId:'dawn_squire',instanceId:pid+'deck'+i}));}
 s.players[side].hero.hp=hp;s.players[side].hand=[{cardId:MADNESS_ID,instanceId:'infuse'}];
 for(let i=0;i<n;i++)placeMinionInSlot(s,side,getCardDef('dawn_squire'),'unit'+i,i);
 return s;
}
const anchors={board:(s:PlayerId)=>({x:480,y:s==='player'?460:180,width:720}),hero:(s:PlayerId)=>({x:480,y:s==='player'?620:75}),slot:(s:PlayerId,i:number)=>({x:160+i*100,y:s==='player'?460:180}),target:()=>null};
describe('Madness Infusion authoritative stage presentation',()=>{
 it.each(['player','ai'] as const)('matches actual HP payments, distinct targets and all three owner stages (%s)',side=>{
  const r=dispatchAction(fixture(side),{type:'PLAY_CARD',playerId:side,instanceId:'infuse'});
  const s=r.state;let ev=r.events;
  for(let stage=1;stage<=3;stage++){
   const ms=marks(ev);expect(ms).toHaveLength(1);const m=ms[0]!;
   expect(m).toMatchObject({playerId:side,stage,hpPaid:stage*2,outcome:'paid',instanceId:'infuse'});
   expect(m.buffs).toHaveLength(stage);expect(new Set(m.buffs.map(x=>x.slot)).size).toBe(stage);
   expect(m.buffs.every(x=>x.amount===stage*2)).toBe(true);
   const buffs=ev.filter(e=>e.type==='MINION_BUFFED');expect(buffs).toHaveLength(stage);
   expect(ev.indexOf(m)).toBeLessThan(ev.indexOf(buffs[0]!));
   const projected=marks(projectEventsForSeat(ev,'ai'))[0]!;expect(projected).toEqual({...m,playerId:other(side)});
   const cue=planMadness(projected,anchors)!;expect(cue.madnessMark?.buffs).toEqual(m.buffs.map(b=>({at:anchors.slot(other(side),b.slot),amount:b.amount})));
   expect(spellMotionLifetime(cue,false)).toBe(madnessDuration('paid',false));
   const cast=ev.find(e=>e.type==='SPELL_CAST'&&e.cardId===MADNESS_ID);
   if(cast?.type==='SPELL_CAST')expect(planSpellShowcase(getCardDef(MADNESS_ID),cast,anchors,ev)).toEqual([]);
   if(stage<3){s.turnNumber++;s.activePlayer=other(side);let e:GameEvent[]=[];startTurn(s,other(side),e);expect(marks(e)).toHaveLength(0);s.turnNumber++;s.activePlayer=side;ev=[];startTurn(s,side,ev);}
  }
  expect(s.players[side].hero.hp).toBe(28);expect(s.players[side].blackMadnessInfusions??[]).toEqual([]);
 });
 it('empty board skips payment, but keeps scheduled stage under existing rules',()=>{
  const s=fixture('player',0);const es:GameEvent[]=[];resolveEffects(s,'player',getCardDef(MADNESS_ID),'infuse',undefined,es);
  expect(marks(es)[0]).toMatchObject({outcome:'empty',stage:1,hpPaid:0,buffs:[]});expect(s.players.player.hero.hp).toBe(40);expect(s.players.player.blackMadnessInfusions).toEqual([{sourceId:'infuse',stage:2}]);
 });
 it('insufficient HP ends and never shows a payment or a buff',()=>{
  const s=fixture('player',3,2);const es:GameEvent[]=[];resolveEffects(s,'player',getCardDef(MADNESS_ID),'infuse',undefined,es);
  expect(marks(es)[0]).toMatchObject({outcome:'ended',hpPaid:0,buffs:[]});expect(s.players.player.hero.hp).toBe(2);expect(s.players.player.blackMadnessInfusions??[]).toEqual([]);
 });
 it('stat-locked creature never gets a fake buff marker',()=>{
  const s=fixture('player',1);s.players.player.board[0]!.edenStatsLocked=true;
  const es:GameEvent[]=[];resolveEffects(s,'player',getCardDef(MADNESS_ID),'infuse',undefined,es);
  expect(marks(es)[0]).toMatchObject({outcome:'paid',hpPaid:2,buffs:[]});expect(es.some(e=>e.type==='MINION_BUFFED')).toBe(false);
 });
 it.each([[1280,720],[390,720],[720,390]])('renders finite geometry and stage labels at %sx%s',(w,h)=>{
  const labels:string[]=[];const ctx=new Proxy({}, {get:(_o,k)=>{if(k==='canvas')return {width:w,height:h};if(k==='createRadialGradient'||k==='createLinearGradient')return ()=>({addColorStop(){}});return (...a:unknown[])=>{if(a.some(x=>typeof x==='number'&&!Number.isFinite(x)))throw Error('nonfinite geometry');if(k==='fillText')labels.push(String(a[0]));}}}) as CanvasRenderingContext2D;
  for(const reduced of [false,true])for(const ms of [0,100,330,720,1300,2120,3100,3900])drawMadness(ctx,{x:w/2,y:h/2},w*.75,{stage:3,hpPaid:6,outcome:'paid',hero:{x:w/2,y:h*.90},buffs:[{at:{x:w*.25,y:h*.75},amount:6}]},ms,w<560,reduced);
  expect(labels).toContain('MADNESS INFUSION · 3/3');expect(labels).toContain('+6 ATK');expect(labels).toContain('−6 HP');
 });
});
