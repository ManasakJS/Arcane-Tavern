import{describe,it,expect}from 'vitest';
import{createCardPractice}from '@/engine/cardPractice';
import{getCardDef}from '@/engine/cardRegistry';
import{dispatchAction}from '@/engine/reducer';
import type{GameEvent}from '@/engine/events';
import type{PlayerId}from '@/engine/types';
import{projectEventsForSeat}from '../../../server/projection';
import{IMPERIAL_COMMAND_ID,planImperialCommand,drawImperialCommand,IMPERIAL_MS,IMPERIAL_REDUCED_MS}from '../imperialCommand';
import{planSpellShowcase}from '../spellShowcase';
import{spellMotionLifetime}from '../spellMotion';
const a={hero:(s:PlayerId)=>({x:480,y:s==='player'?515:25}),board:(s:PlayerId)=>({x:480,y:s==='player'?420:130,width:720}),deck:(s:PlayerId)=>({x:80,y:s==='player'?480:60}),draw:(s:PlayerId)=>({x:480,y:s==='player'?520:20}),target:()=>null};
describe('Imperial command exact draws and ordered discounts',()=>{
 it.each([0,1,3])('actually draws %i',n=>{
 const s=createCardPractice(IMPERIAL_COMMAND_ID,42)!;s.players.player.hand=[{cardId:IMPERIAL_COMMAND_ID,instanceId:'decree'}];s.players.player.deck=Array.from({length:n},(_,i)=>({cardId:'ccr-yellow-010',instanceId:'secret'+i}));s.players.player.manaPool.YELLOW=40;
 const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'decree'});const e=r.events.find((e):e is Extract<GameEvent,{type:'IMPERIAL_COMMAND_RESOLVED'}>=>e.type==='IMPERIAL_COMMAND_RESOLVED')!;
 expect(e).toMatchObject({drawn:n,discounts:[4,3,2]});expect(r.state.players.player.imperialDiscounts).toEqual([4,3,2]);expect(r.state.players.player.hand.length).toBe(n);
 const projected=projectEventsForSeat(r.events,'ai');const mirror=projected.find((e):e is Extract<GameEvent,{type:'IMPERIAL_COMMAND_RESOLVED'}>=>e.type==='IMPERIAL_COMMAND_RESOLVED')!;
 expect(mirror).toEqual({...e,playerId:'ai'});expect(JSON.stringify(mirror)).not.toContain('secret');
 const cast=r.events.find(e=>e.type==='SPELL_CAST'&&e.cardId===IMPERIAL_COMMAND_ID);if(cast?.type!=='SPELL_CAST')throw Error('no cast');
 const [cue]=planSpellShowcase(getCardDef(IMPERIAL_COMMAND_ID),cast,a,r.events);expect(cue.imperialMark).toEqual(planImperialCommand(e,a)?.imperialMark);expect(cue.imperialMark?.count).toBe(n);expect(spellMotionLifetime(cue,false)).toBe(IMPERIAL_MS);expect(spellMotionLifetime(cue,true)).toBe(IMPERIAL_REDUCED_MS);
 expect(planSpellShowcase(getCardDef(IMPERIAL_COMMAND_ID),cast,a,[])).toEqual([]);
 });
 it.each([[960,540],[390,720]])('finite renderer %i/%i',(w,h)=>{
 const labels:string[]=[];const c=new Proxy({}, {get:(_,k)=>{if(k==='canvas')return{width:w,height:h};if(k==='createRadialGradient'||k==='createLinearGradient')return()=>({addColorStop(){}});if(k==='globalAlpha')return 1;return (...args:unknown[])=>{if(args.some(v=>typeof v==='number'&&!Number.isFinite(v)))throw Error('nonfinite');if(k==='fillText')labels.push(String(args[0]));};}}) as CanvasRenderingContext2D;
 for(const reduced of [true,false])for(const t of [100,350,750,1200,2100,2900,3500])drawImperialCommand(c,{x:w/2,y:h/2},w*.8,{count:2,discounts:[4,3,2],deck:{x:40,y:h*.8},hand:{x:w/2,y:h*.93}},t,w<560,reduced);
 expect(labels).toContain('2 DRAWN · NEXT 3 PLAYS');expect(labels).toContain('−4');expect(labels).toContain('−3');expect(labels).toContain('−2');
 });
});
