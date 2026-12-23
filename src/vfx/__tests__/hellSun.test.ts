import {describe,expect,it} from 'vitest';
import {createCardPractice} from '@/engine/cardPractice';
import {getCardDef} from '@/engine/cardRegistry';
import {placeMinionInSlot} from '@/engine/effects';
import {dispatchAction} from '@/engine/reducer';
import {gbrRedNight,gbrRedStartTurn} from '@/engine/redGbr';
import {getBurnStacks} from '@/engine/status';
import type {PlayerId} from '@/engine/types';
import {projectEventsForSeat,projectStateForSeat} from '../../../server/projection';
import {drawHellSun,hellSunActive,HELL_SUN_ID,HELL_SUN_MS,HELL_SUN_REDUCED_MS} from '../hellSun';
import {planSpellShowcase} from '../spellShowcase';
import {spellMotionLifetime} from '../spellMotion';
const opposite=(side:PlayerId):PlayerId=>side==='player'?'ai':'player';
const anchors={board:(side:PlayerId)=>({x:480,y:side==='player'?480:200,width:750}),hero:()=>null,target:()=>null};
describe('Sunlight of Hell cinematic follows real game state',()=>{
 it.each(['player','ai'] as const)('casts from either seat, both rows and submerged creatures receive real locked Burn (%s)',caster=>{
  const s=createCardPractice(HELL_SUN_ID,42)!;
  s.activePlayer=caster;s.clock.activeClockPlayer=caster;s.turnStep='MAIN_1';s.timeOfDay='NIGHT';
  for(const side of ['player','ai'] as const){
   const p=s.players[side];p.board.fill(null);p.hand=[];p.field=null;p.hero.hp=40;p.maxManaPool.RED=p.manaPool.RED=30;
   const normal=placeMinionInSlot(s,side,getCardDef('dawn_squire'),side+'-normal',2);normal.health=normal.maxHealth=10;
   const deep=placeMinionInSlot(s,side,getCardDef('dawn_squire'),side+'-deep',4);deep.health=deep.maxHealth=10;deep.diveState={level:'DEEP'};
  }
  s.players[caster].hand=[{cardId:HELL_SUN_ID,instanceId:'hellsun'}];
  expect(hellSunActive(s)).toBe(false);
  const r=dispatchAction(s,{type:'PLAY_CARD',playerId:caster,instanceId:'hellsun'});
  expect(r.state.timeOfDay).toBe('DAY');expect(r.state.gbrRedSolarOwner).toBe(caster);
  expect(hellSunActive(r.state)).toBe(true);
  expect(hellSunActive(projectStateForSeat(r.state,'ai'))).toBe(true);
  const count=(side:PlayerId,i:number)=>getBurnStacks(r.state.players[side].board[i]!.statuses,opposite(side)).filter(b=>b.gbrSolarLock).length;
  for(const side of ['player','ai'] as const)for(const i of [2,4]){expect(count(side,i)).toBe(1);expect(r.state.players[side].board[i]?.health).toBe(10);}
  expect(r.events.filter(e=>e.type==='STATUS_APPLIED'&&e.status==='burn')).toHaveLength(4);
  expect(r.events.some(e=>e.type==='DAMAGE_DEALT')).toBe(false);
  for(const side of ['player','ai'] as const)expect(r.state.players[side].hero.hp).toBe(40);
  for(const events of [r.events,projectEventsForSeat(r.events,'ai')]){
   const cast=events.find(e=>e.type==='SPELL_CAST'&&e.cardId===HELL_SUN_ID);
   if(cast?.type!=='SPELL_CAST')throw Error('Missing cast');
   const cues=planSpellShowcase(getCardDef(HELL_SUN_ID),cast,anchors,events);
   expect(cues).toHaveLength(1);expect(cues[0]).toMatchObject({cinematic:'hellSun',at:{x:480,y:340}});
   expect(cues[0].hellSunRows).toEqual([anchors.board(cast.playerId),anchors.board(opposite(cast.playerId))]);
   expect(cues[0].impact).toBeUndefined();
   expect(spellMotionLifetime(cues[0],false)).toBe(HELL_SUN_MS);expect(spellMotionLifetime(cues[0],true)).toBe(HELL_SUN_REDUCED_MS);
  }
  gbrRedStartTurn(r.state,caster,[]);
  expect(count(caster,2)).toBe(2);expect(count(caster,4)).toBe(2);expect(count(opposite(caster),2)).toBe(1);
  r.state.timeOfDay='NIGHT';gbrRedNight(r.state,[]);
  expect(hellSunActive(r.state)).toBe(false);
  for(const side of ['player','ai'] as const)for(const i of [2,4])expect(count(side,i)).toBe(0);
 });
 it('does not turn the dial into hell sun just for an ordinary daytime or finished match',()=>{
  expect(hellSunActive({phase:'PLAYING',timeOfDay:'DAY'})).toBe(false);
  expect(hellSunActive({phase:'GAME_OVER',timeOfDay:'DAY',gbrRedSolarOwner:'player'})).toBe(false);
 });
 it.each([[1280,720,false],[390,720,true],[720,390,true]] as const)('renders both rows and finite localized geometry at %sx%s',(w,h,compact)=>{
  const labels:string[]=[];
  const ctx=new Proxy({}, {get:(_o,k)=>{
   if(k==='canvas')return {width:w,height:h};
   if(k==='createLinearGradient'||k==='createRadialGradient')return ()=>({addColorStop(){}});
   return (...args:unknown[])=>{if(args.some(x=>typeof x==='number'&&!Number.isFinite(x)))throw Error('nonfinite geometry');if(k==='fillText')labels.push(String(args[0]));};
  }}) as CanvasRenderingContext2D;
  for(const reduced of [false,true])for(const ms of [0,200,720,900,1800,2639])drawHellSun(ctx,{x:w/2,y:h/2},w*.8,[{x:w/2,y:h*.3,width:w*.8},{x:w/2,y:h*.7,width:w*.8}],ms,compact,reduced);
  expect(labels).toContain('แสงตะวันแห่งนรก');expect(labels.some(t=>t.includes('Burn'))).toBe(true);
 });
});
