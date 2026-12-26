import {describe,it,expect} from 'vitest';
import {buildCardScenario} from '@/engine/cardPractice';
import {getCardDef} from '@/engine/cardRegistry';
import {placeMinionInSlot,resolveEffects,startTurn,applyStatus} from '@/engine/effects';
import {dispatchAction} from '@/engine/reducer';
import {nextInt} from '@/engine/rng';
import type {GameEvent} from '@/engine/events';
import type {GameState,PlayerId,TargetRef} from '@/engine/types';
import {projectEventsForSeat,projectStateForSeat} from '../../../server/projection';
import {FROSTWATER_ID,planFrostwaterStrike,drawFrostwaterStorm,drawFrostwaterSword,frostwaterRemaining} from '../frostwaterSwords';
import {planSpellShowcase} from '../spellShowcase';
const opp=(s:PlayerId):PlayerId=>s==='player'?'ai':'player';
const markers=(es:GameEvent[])=>es.filter(e=>e.type==='FROSTWATER_SWORD_STRUCK');
function fixture(caster:PlayerId,seed=42){
 const s=buildCardScenario(getCardDef(FROSTWATER_ID),seed);s.activePlayer=caster;s.clock.activeClockPlayer=caster;s.turnStep='MAIN_1';
 for(const side of ['player','ai'] as const){const p=s.players[side];p.hand=[];p.board.fill(null);p.field=null;p.hero.hp=40;p.manaPool.BLUE=p.maxManaPool.BLUE=30;p.deck=Array.from({length:20},(_,i)=>({cardId:'dawn_squire',instanceId:side+'deck'+i}));}
 s.players[caster].hand=[{cardId:FROSTWATER_ID,instanceId:'storm',createdToken:true}];return s;
}
const anchors={board:(s:PlayerId)=>({x:480,y:s==='player'?480:200,width:720}),hero:(s:PlayerId)=>({x:480,y:s==='player'?620:75}),target:(t:TargetRef)=>t.kind==='HERO'?{x:480,y:t.playerId==='player'?620:75}:t.kind==='MINION'?{x:300,y:t.instanceId.startsWith('player')?480:200}:null};
describe('Frostwater Cataclysm authoritative sword marks',()=>{
 it.each(['player','ai'] as const)('retains exactly fourteen pre-status attacks on real targets for %s',caster=>{
  const s=fixture(caster);for(const side of ['player','ai'] as const)placeMinionInSlot(s,side,getCardDef('dawn_squire'),side+'-unit',3);
  const expected=structuredClone(s) as GameState;
  const r=dispatchAction(s,{type:'PLAY_CARD',playerId:caster,instanceId:'storm'});
  const hits=markers(r.events);expect(hits).toHaveLength(14);
  expect(hits.map(h=>h.index)).toEqual(Array.from({length:14},(_,i)=>i));
  expect(new Set(hits.map(h=>h.status)).size).toBe(1);
  for(const h of hits){
   const applied=r.events.find(e=>e.id===h.statusEventId);
   const expectedEvents:GameEvent[]=[];
   applyStatus(expected,caster,h.target,h.status,h.status==='wet'?2:1,expectedEvents);
   const success=expectedEvents.some(e=>e.type==='STATUS_APPLIED'&&e.status===h.status);
   if(success){
    expect(applied).toMatchObject({type:'STATUS_APPLIED',target:h.target,status:h.status,amount:h.status==='wet'?2:1});
    expect(r.events.indexOf(h)).toBeLessThan(r.events.indexOf(applied!));
   }else expect(h.statusEventId).toBeUndefined();
   const cues=planFrostwaterStrike(h,anchors);
   expect(cues.find(c=>c.cinematic==='frostwaterSword')).toMatchObject({at:anchors.target(h.target),from:{x:480,y:340}});
   expect(cues.filter(c=>c.cinematic==='frostwaterStorm')).toHaveLength(h.index===0?1:0);
  }
  expect(r.events.some(e=>e.type==='DAMAGE_DEALT')).toBe(false);
  expect(frostwaterRemaining(r.state)).toEqual([{side:caster,source:'storm',remaining:6}]);
  const mirror=markers(projectEventsForSeat(r.events,'ai'));
  expect(mirror).toEqual(hits.map(h=>({...h,playerId:opp(h.playerId),target:h.target.kind==='HERO'?{...h.target,playerId:opp(h.target.playerId)}:h.target})));
  expect(frostwaterRemaining(projectStateForSeat(r.state,'ai'))[0]?.side).toBe(opp(caster));
  const cast=r.events.find(e=>e.type==='SPELL_CAST'&&e.cardId===FROSTWATER_ID)!;
  if(cast.type==='SPELL_CAST')expect(planSpellShowcase(getCardDef(FROSTWATER_ID),cast,anchors,r.events)).toEqual([]);
 });
 it('preserves RNG selection and immunity; repeated Freeze links no STATUS_APPLIED',()=>{
  for(const seed of [1,2,3,4,5,6,7,8,9,10]){
   const s=fixture('player',seed);placeMinionInSlot(s,'ai',getCardDef('gbr-v2-blue-151'),'xing',3);
   const expected=structuredClone(s) as GameState;const before=nextInt(expected.rngState,2);expected.rngState=before.nextState;
   const status=before.value===0?'wet':'freeze';
   const targets:TargetRef[]=[{kind:'HERO',playerId:'player'},{kind:'HERO',playerId:'ai'},{kind:'MINION',instanceId:'xing'}];
   const want:TargetRef[]=[];const successes:boolean[]=[];for(let i=0;i<14;i++){const r=nextInt(expected.rngState,targets.length);expected.rngState=r.nextState;want.push(targets[r.value]!);const ev:GameEvent[]=[];applyStatus(expected,'player',targets[r.value]!,status,status==='wet'?2:1,ev);successes.push(ev.some(e=>e.type==='STATUS_APPLIED'&&e.status===status));}
   const es:GameEvent[]=[];resolveEffects(s,'player',getCardDef(FROSTWATER_ID),'storm',undefined,es);
   expect(markers(es).map(e=>e.target)).toEqual(want);
   expect(s.rngState).toBe(expected.rngState);
   expect(s.players.player.hero.statuses).toEqual(expected.players.player.hero.statuses);
   expect(s.players.ai.hero.statuses).toEqual(expected.players.ai.hero.statuses);
   expect(markers(es).map(m=>Boolean(m.statusEventId))).toEqual(successes);
   expect(markers(es).filter(m=>m.target.kind==='MINION').every(m=>m.statusEventId===undefined)).toBe(true);
  }
 });
 it('replays all six scheduled waves, then stops and clears the live tracker',()=>{
  const s=fixture('player');const es:GameEvent[]=[];resolveEffects(s,'player',getCardDef(FROSTWATER_ID),'storm',undefined,es);
  expect(markers(es)).toHaveLength(14);
  for(let n=1;n<=7;n++){s.turnNumber++;s.activePlayer=opp(s.activePlayer);const ev:GameEvent[]=[];startTurn(s,s.activePlayer,ev);
   expect(markers(ev)).toHaveLength(n<=6?14:0);
   expect(frostwaterRemaining(s)[0]?.remaining??0).toBe(Math.max(0,6-n));
  }
 });
 it.each([[1280,720],[390,720],[720,390]] as const)('draws finite generated sword geometry at %sx%s',(w,h)=>{
  const labels:string[]=[];const ctx=new Proxy({},{get:(_,k)=>{
   if(k==='canvas')return {width:w,height:h};
   if(k==='createRadialGradient'||k==='createLinearGradient')return ()=>({addColorStop(){}});
   return (...a:unknown[])=>{if(a.some(v=>typeof v==='number'&&!Number.isFinite(v)))throw Error('nonfinite');if(k==='fillText')labels.push(String(a[0]));};
  }}) as CanvasRenderingContext2D;
  for(const reduced of [false,true])for(const ms of [0,80,180,340,560,950,2000]){
   drawFrostwaterStorm(ctx,{x:w/2,y:h/2},w*.8,'freeze',ms,w<560,reduced);
   drawFrostwaterSword(ctx,{x:w/2,y:h*.25},{x:w/2,y:h/2},'wet',13,true,ms,w<560,reduced);
  }
  expect(labels.some(x=>x.includes('14/14'))).toBe(true);
 });
});
