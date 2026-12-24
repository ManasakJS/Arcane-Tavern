import{describe,it,expect}from 'vitest';
import{getCardDef}from '@/engine/cardRegistry';
import{placeMinionInSlot}from '@/engine/effects';
import{createMatch,dispatchAction}from '@/engine/reducer';
import type{GameEvent}from '@/engine/events';import type{PlayerId}from '@/engine/types';
import{projectEventsForSeat}from '../../../server/projection';
import{EXCALIBUR_ID,planExcalibur,drawExcalibur,EXCALIBUR_MS,EXCALIBUR_REDUCED_MS}from '../excalibur';
import{planSpellShowcase}from '../spellShowcase';import{spellMotionLifetime}from '../spellMotion';
const a={hero:(s:PlayerId)=>({x:480,y:s==='player'?515:25}),board:(s:PlayerId)=>({x:480,y:s==='player'?420:130,width:720}),slot:(s:PlayerId,i:number)=>({x:100+i*110,y:s==='player'?420:130}),target:()=>null};
describe('Excalibur only animates after choice, actual deaths, no Final Trigger',()=>{
 it.each(['excalibur-wave','legendary'])('chooses %s',choice=>{
 const s=createMatch({playerDeckId:'yellow_deck',aiDeckId:'yellow_deck',aiDifficulty:'normal',seed:19}).state;
 Object.assign(s,{phase:'PLAYING',turnStep:'MAIN_1',turnNumber:3,activePlayer:'player',firstPlayer:'player',timeOfDay:'NIGHT'});for(const p of Object.values(s.players)){p.hand=[];p.board.fill(null);p.manaPool.YELLOW=40;p.maxManaPool.YELLOW=40;}
 s.players.player.hand=[{cardId:EXCALIBUR_ID,instanceId:'sword'}];
 placeMinionInSlot(s,'ai',getCardDef('glo-yel-010'),'unitA',0);placeMinionInSlot(s,'ai',getCardDef('glo-yel-010'),'unitB',4);placeMinionInSlot(s,'ai',getCardDef('dec13-midas-036'),'legendary',2);placeMinionInSlot(s,'player',getCardDef('glo-yel-010'),'ally',2);
 const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'sword'});expect(r.state.pendingBoardKeepChoice?.outcome).toBe('EXCALIBUR_CHOICE');expect(r.events.some(e=>e.type==='EXCALIBUR_RESOLVED')).toBe(false);
 const cast=r.events.find(e=>e.type==='SPELL_CAST'&&e.cardId===EXCALIBUR_ID);if(cast?.type!=='SPELL_CAST')throw Error('no cast');expect(planSpellShowcase(getCardDef(EXCALIBUR_ID),cast,a,r.events)).toEqual([]);
 const result=dispatchAction(r.state,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:[choice]});
 const e=result.events.find((e):e is Extract<GameEvent,{type:'EXCALIBUR_RESOLVED'}>=>e.type==='EXCALIBUR_RESOLVED')!;
 const slots=choice==='legendary'?[2]:[0,4];expect(e).toMatchObject({destroyed:slots,mode:choice==='legendary'?'legendary':'wave'});
 expect(result.events.some(e=>e.type==='FINAL_TRIGGER_FIRED')).toBe(false);expect(result.state.players.player.board[2]?.instanceId).toBe('ally');
 const projected=projectEventsForSeat(result.events,'ai').find((x):x is Extract<GameEvent,{type:'EXCALIBUR_RESOLVED'}>=>x.type==='EXCALIBUR_RESOLVED')!;expect(projected).toEqual({...e,playerId:'ai'});
 const cue=planExcalibur(projected,a)!;expect(cue.excaliburMark?.targets).toEqual(slots.map(i=>a.slot('player',i)));expect(spellMotionLifetime(cue,false)).toBe(EXCALIBUR_MS);expect(spellMotionLifetime(cue,true)).toBe(EXCALIBUR_REDUCED_MS);
 });
 it.each([[960,540],[390,720]])('finite renderer %ix%i',(w,h)=>{
 const labels:string[]=[];const c=new Proxy({}, {get:(_,k)=>{if(k==='canvas')return{width:w,height:h};if(k==='createRadialGradient'||k==='createLinearGradient')return()=>({addColorStop(){}});if(k==='globalAlpha')return 1;return (...args:unknown[])=>{if(args.some(v=>typeof v==='number'&&!Number.isFinite(v)))throw Error('nonfinite');if(k==='fillText')labels.push(String(args[0]));};}}) as CanvasRenderingContext2D;
 for(const mode of ['wave','legendary'] as const)for(const reduced of [true,false])for(const t of [100,350,750,1200,1500,2100,2900,3500,4200])drawExcalibur(c,{x:w/2,y:h/2},w*.8,{mode,targets:[{x:w*.6,y:h*.26}],direction:-1,count:1},t,w<560,reduced);
 expect(labels).toContain('FINAL TRIGGER SUPPRESSED');expect(labels).toContain('LEGENDARY DESTROYED');expect(labels).toContain('DESTROYED');
 });
});
