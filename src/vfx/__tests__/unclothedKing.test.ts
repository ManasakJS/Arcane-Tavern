import{describe,it,expect}from 'vitest';
import{createCardPractice}from '@/engine/cardPractice';
import{getCardDef}from '@/engine/cardRegistry';
import{dispatchAction}from '@/engine/reducer';
import{resolveEffects,startTurn}from '@/engine/effects';
import type{GameEvent}from '@/engine/events';
import type{PlayerId}from '@/engine/types';
import{projectEventsForSeat}from '../../../server/projection';
import{UNCLOTHED_KING_ID,planUnclothedKing,drawUnclothedKing,kingDuration}from '../unclothedKing';
import{spellMotionLifetime}from '../spellMotion';
const marks=(es:readonly GameEvent[])=>es.filter((e):e is Extract<GameEvent,{type:'KING_MANA_RESOLVED'}>=>e.type==='KING_MANA_RESOLVED');
const a={board:(side:PlayerId)=>({x:480,y:side==='player'?450:190,width:700}),hero:(side:PlayerId)=>({x:480,y:side==='player'?495:50})};
describe('Unclothed King outcome-only mana VFX',()=>{
 it.each([20,38,40])('reports actual max at %i',max=>{
 const s=createCardPractice(UNCLOTHED_KING_ID,42)!;s.players.player.hand=[{cardId:UNCLOTHED_KING_ID,instanceId:'king'}];s.players.player.manaPool.YELLOW=max;s.players.player.maxManaPool.YELLOW=max;
 const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'king'});const e=marks(r.events)[0];expect(e).toMatchObject({playerId:'player',mode:'max',amount:Math.min(4,40-max)});
 expect(r.state.players.player.maxManaPool.YELLOW).toBe(Math.min(40,max+4));expect(r.state.players.player.scheduledBlueEffects?.some(x=>x.cardId===UNCLOTHED_KING_ID)).toBe(true);
 expect(marks(projectEventsForSeat(r.events,'ai'))[0]).toEqual({...e,playerId:'ai'});
 const cue=planUnclothedKing(e,a)!;expect(cue.kingMark?.amount).toBe(e.amount);expect(spellMotionLifetime(cue,false)).toBe(kingDuration('max',false));
 });
 it.each([0,38,40])('temporary mana actual capped +%i',pool=>{
 const s=createCardPractice(UNCLOTHED_KING_ID,42)!;s.players.player.manaPool.YELLOW=pool;
 const e:GameEvent[]=[];resolveEffects(s,'player',getCardDef(UNCLOTHED_KING_ID),'k',undefined,e,0,[{type:'MIDAS_TEMP_YELLOW',amount:4}]);
 expect(marks(e)).toEqual([expect.objectContaining({mode:'temporary',amount:Math.min(4,40-pool)})]);expect(s.players.player.manaPool.YELLOW).toBe(Math.min(40,pool+4));
 });
 it('next owner turn fires only after opponent and once',()=>{
 const s=createCardPractice(UNCLOTHED_KING_ID,42)!;s.players.player.hand=[{cardId:UNCLOTHED_KING_ID,instanceId:'king'}];s.players.player.manaPool.YELLOW=20;s.players.player.maxManaPool.YELLOW=20;
 const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'king'}),e:GameEvent[]=[];
 r.state.activePlayer='ai';r.state.turnNumber++;startTurn(r.state,'ai',e);expect(marks(e)).toHaveLength(0);
 r.state.activePlayer='player';r.state.turnNumber++;startTurn(r.state,'player',e);expect(marks(e)).toEqual([expect.objectContaining({mode:'temporary',playerId:'player'})]);expect(r.state.players.player.scheduledBlueEffects?.some(x=>x.cardId===UNCLOTHED_KING_ID)).toBeFalsy();
 });
 it.each([[960,540],[390,720]])('finite renderer at %i %i',(w,h)=>{
 const labels:string[]=[];const c=new Proxy({}, {get:(_,k)=>{if(k==='canvas')return{width:w,height:h};if(k==='createRadialGradient'||k==='createLinearGradient')return()=>({addColorStop(){}});if(k==='globalAlpha')return 1;return (...args:unknown[])=>{if(args.some(v=>typeof v==='number'&&!Number.isFinite(v)))throw Error('nonfinite');if(k==='fillText')labels.push(String(args[0]));};}}) as CanvasRenderingContext2D;
 for(const mode of ['max','temporary'] as const)for(const reduced of [true,false])for(const ms of [100,300,700,950,1500,2300,3200])drawUnclothedKing(c,{x:w/2,y:h/2},w*.85,{mode,amount:2,destination:{x:w/2,y:h*.86}},ms,w<560,reduced);
 expect(labels).toContain('+2 MAX YELLOW MANA');expect(labels).toContain('+2 TEMP YELLOW MANA');
 });
});
