import{describe,it,expect}from 'vitest';
import{createCardPractice}from '@/engine/cardPractice';
import{getCardDef}from '@/engine/cardRegistry';
import{placeMinionInSlot}from '@/engine/effects';
import{dispatchAction}from '@/engine/reducer';
import type{GameEvent}from '@/engine/events';
import type{PlayerId}from '@/engine/types';
import{projectEventsForSeat}from '../../../server/projection';
import{ROYAL_MOBILIZATION_ID,planMobilize,drawMobilize,MOBILIZE_MS,MOBILIZE_REDUCED_MS}from '../royalMobilization';
import{planSpellShowcase}from '../spellShowcase';
import{spellMotionLifetime}from '../spellMotion';
const a={hero:(s:PlayerId)=>({x:480,y:s==='player'?515:25}),board:(s:PlayerId)=>({x:480,y:s==='player'?420:130,width:720}),slot:(s:PlayerId,i:number)=>({x:100+i*110,y:s==='player'?420:130}),target:()=>null};
describe('Royal mobilization shows actual slots and overflow buffs',()=>{
 it.each([0,4,7])('occupied %i',n=>{
 const s=createCardPractice(ROYAL_MOBILIZATION_ID,42)!;s.players.player.hand=[{cardId:ROYAL_MOBILIZATION_ID,instanceId:'army'}];s.players.player.manaPool.YELLOW=40;
 for(const p of Object.values(s.players)){p.board.fill(null);p.field=null;}
 for(let i=0;i<n;i++)placeMinionInSlot(s,'player',getCardDef('iron_golem'),'old'+i,i);
 if(n===7)s.players.player.board[2]!.edenStatsLocked=true;
 const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'army'});const e=r.events.find((e):e is Extract<GameEvent,{type:'ROYAL_MOBILIZATION_RESOLVED'}>=>e.type==='ROYAL_MOBILIZATION_RESOLVED')!;
 expect(e.summons).toEqual(Array.from({length:7-n},(_,i)=>n+i));expect(e.missed).toBe(n);
 expect(e.buffs).toHaveLength(n===0?0:n===7?6:7);expect(e.buffs.every(b=>b.attack+b.health===n)).toBe(true);
 if(n===7)expect(new Set(e.buffs.map(b=>b.attack)).size).toBeGreaterThan(1);
 const mirror=projectEventsForSeat(r.events,'ai').find((x):x is Extract<GameEvent,{type:'ROYAL_MOBILIZATION_RESOLVED'}>=>x.type==='ROYAL_MOBILIZATION_RESOLVED')!;expect(mirror).toEqual({...e,playerId:'ai'});
 const cast=r.events.find(e=>e.type==='SPELL_CAST'&&e.cardId===ROYAL_MOBILIZATION_ID);if(cast?.type!=='SPELL_CAST')throw Error('no cast');
 const [cue]=planSpellShowcase(getCardDef(ROYAL_MOBILIZATION_ID),cast,a,r.events);expect(cue.mobilizeMark).toEqual(planMobilize(e,a)?.mobilizeMark);expect(spellMotionLifetime(cue,false)).toBe(MOBILIZE_MS);expect(spellMotionLifetime(cue,true)).toBe(MOBILIZE_REDUCED_MS);
 expect(planSpellShowcase(getCardDef(ROYAL_MOBILIZATION_ID),cast,a,[])).toEqual([]);
 });
 it.each([[960,540],[390,720]])('finite renderer %ix%i',(w,h)=>{
 const labels:string[]=[];const c=new Proxy({}, {get:(_,k)=>{if(k==='canvas')return{width:w,height:h};if(k==='createRadialGradient'||k==='createLinearGradient')return()=>({addColorStop(){}});if(k==='globalAlpha')return 1;return (...args:unknown[])=>{if(args.some(v=>typeof v==='number'&&!Number.isFinite(v)))throw Error('nonfinite');if(k==='fillText')labels.push(String(args[0]));};}}) as CanvasRenderingContext2D;
 for(const reduced of [true,false])for(const t of [100,350,750,1200,2100,2900,3500,4200])drawMobilize(c,{x:w/2,y:h/2},w*.8,{summons:[{x:w*.6,y:h*.72}],missed:6,buffs:[{at:{x:w*.4,y:h*.72},attack:6,health:6}]},t,w<560,reduced);
 expect(labels).toContain('1 SUMMONED · 6 UNPLACED');expect(labels).toContain('+6/+6');
 });
});
