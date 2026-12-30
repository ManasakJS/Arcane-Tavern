import{describe,it,expect}from 'vitest';
import{getCardDef}from '@/engine/cardRegistry';
import{placeMinionInSlot,resolveDeaths}from '@/engine/effects';
import{createMatch}from '@/engine/reducer';
import type{GameEvent}from '@/engine/events';
import{EXCALIBUR_ID,drawExcalibur}from '../excalibur';
describe('Excalibur campaign aura',()=>{
 it('places the sword in an altar from Queen Final Trigger and never plays the obsolete destruction cue',()=>{
   const s=createMatch({playerDeckId:'yellow_deck',aiDeckId:'yellow_deck',aiDifficulty:'normal',seed:19}).state;
   s.phase='PLAYING';
   const q=placeMinionInSlot(s,'player',getCardDef('dec13-midas-036'),'queen',0);
   placeMinionInSlot(s,'ai',getCardDef('glo-yel-010'),'enemy',0);
   const events:GameEvent[]=[];resolveDeaths(s,events,new Set([q.instanceId]));
   expect(s.players.player.altars?.some(a=>a?.cardId===EXCALIBUR_ID)).toBe(true);
   expect(s.pendingBoardKeepChoice).toBeUndefined();
   expect(s.players.ai.board[0]?.instanceId).toBe('enemy');
   expect(events.some(e=>e.type==='EXCALIBUR_RESOLVED')).toBe(false);
 });
 it.each([[960,540],[390,720]])('finite renderer %ix%i',(w,h)=>{
 const labels:string[]=[];const c=new Proxy({}, {get:(_,k)=>{if(k==='canvas')return{width:w,height:h};if(k==='createRadialGradient'||k==='createLinearGradient')return()=>({addColorStop(){}});if(k==='globalAlpha')return 1;return (...args:unknown[])=>{if(args.some(v=>typeof v==='number'&&!Number.isFinite(v)))throw Error('nonfinite');if(k==='fillText')labels.push(String(args[0]));};}}) as CanvasRenderingContext2D;
 for(const mode of ['wave','legendary'] as const)for(const reduced of [true,false])for(const t of [100,350,750,1200,1500,2100,2900,3500,4200])drawExcalibur(c,{x:w/2,y:h/2},w*.8,{mode,targets:[{x:w*.6,y:h*.26}],direction:-1,count:1},t,w<560,reduced);
 expect(labels).toContain('FINAL TRIGGER SUPPRESSED');expect(labels).toContain('LEGENDARY DESTROYED');expect(labels).toContain('DESTROYED');
 });
});
