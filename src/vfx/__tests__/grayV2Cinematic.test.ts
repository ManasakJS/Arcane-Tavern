import {describe,it,expect} from 'vitest';
import {getCardDef} from '@/engine/cardRegistry';
import {createCardPractice} from '@/engine/cardPractice';
import {dispatchAction} from '@/engine/reducer';
import {planSpellShowcase} from '../spellShowcase';
import {GRAY_V2_CINEMATIC_IDS,GRAY_V2_CINEMATIC_MS,GRAY_V2_CINEMATIC_REDUCED_MS,planGrayV2ResolvedCinematic,drawGrayV2Cinematic} from '../grayV2Cinematic';
import {projectEventsForSeat} from '../../../server/projection';
import {resolveGrayV2TimelinePower} from '@/engine/grayV2Timeline';
import {spellMotionLifetime} from '../spellMotion';
import type {GameEvent} from '@/engine/events';
const anchors={hero:()=>({x:200,y:200}),board:(side:'player'|'ai')=>({x:250,y:side==='player'?380:120,width:600}),target:()=>({x:150,y:130})};
describe('Gray V2 resolved cinematics',()=>{
 it('uses actual wager result, does not fabricate a result before resolution',()=>{
  const s=createCardPractice('gray-v2-154',1)!;s.players.player.manaPool.GRAY=40;s.clock.remainingMs.player=400000;
  const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:s.players.player.hand[0].instanceId,timeMode:'HEADS',xValue:30});
  const cast=r.events.find((e):e is Extract<GameEvent,{type:'SPELL_CAST'}>=>e.type==='SPELL_CAST')!;
  const resolved=r.events.find(e=>e.type==='GRAY_V2_WAGER_ROLLED')!;
  expect(resolved.type).toBe('GRAY_V2_WAGER_ROLLED');if(resolved.type!=='GRAY_V2_WAGER_ROLLED')throw Error('no wager');
  expect(planSpellShowcase(getCardDef(cast.cardId),cast,anchors,[cast])).toEqual([]);
  const cue=planSpellShowcase(getCardDef(cast.cardId),cast,anchors,r.events)[0];
  expect(cue.grayV2Mark).toMatchObject({mode:'wager',head:resolved.result==='HEADS',seconds:30,won:resolved.guess===resolved.result});
  expect(spellMotionLifetime(cue,false)).toBe(GRAY_V2_CINEMATIC_MS);expect(spellMotionLifetime(cue,true)).toBe(GRAY_V2_CINEMATIC_REDUCED_MS);
 });
 it('covers each new legendary and slot machine, including generated spells',()=>{
  expect([...GRAY_V2_CINEMATIC_IDS].sort()).toEqual([...['126','141','142','149','152','153','154','155','156'].map(n=>'gray-v2-'+n),'dec12-gray-032'].sort());
  for(const n of [141,142,149,155]){
   const cardId='gray-v2-'+n,cast={type:'SPELL_CAST',id:'cast',playerId:'player',instanceId:'instance',cardId} as const;
   expect(planSpellShowcase(getCardDef(cardId),cast,anchors,[cast])[0]).toMatchObject({cinematic:'grayV2'});
  }
 });
 it('renders sealed outcomes only after both options; real effects and both PvP perspectives are shown',()=>{
  for(const cardId of ['dec12-gray-032','gray-v2-156']){
   const s=createCardPractice(cardId,1)!;s.players.player.manaPool.GRAY=40;s.players.player.hero.hp=21;s.players.ai.hero.hp=17;
   const c=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:s.players.player.hand[0].instanceId});
   const cast=c.events.find((e):e is Extract<GameEvent,{type:'SPELL_CAST'}>=>e.type==='SPELL_CAST')!;
   expect(planSpellShowcase(getCardDef(cardId),cast,anchors,c.events)).toEqual([]);
   const select=(state:typeof s,mode:string)=>dispatchAction(state,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:state.pendingBoardKeepChoice!.playerId,instanceIds:[mode]});
   let r=cardId==='gray-v2-156'?select(c.state,'gray-hourglass-life'):select(c.state,'gray-treaty-enemy-clock');
   if(cardId==='gray-v2-156'){expect(r.events.some(e=>e.type==='GRAY_V2_CONTRACT_RESOLVED')).toBe(false);r=select(r.state,'gray-hourglass-time');}
   for(const mirror of [false,true]){
    const batch=mirror?projectEventsForSeat(r.events,'ai'):r.events,event=batch.find(e=>e.type==='GRAY_V2_CONTRACT_RESOLVED')!;
    const cue=planGrayV2ResolvedCinematic(event,anchors,batch)[0];expect(cue.grayV2Mark?.mode).toBe(cardId==='gray-v2-156'?'hourglass':'treaty');
    expect(cue.grayV2Mark?.grants?.map(g=>g.seat)).toEqual(mirror?['ai','player']:['player','ai']);
    finiteRender(cue);
   }
  }
 });
 it('renders every actual timeline threshold power with real event counts',()=>{
   for(const [stage,power] of (['ROAR','JESTER','IDLE','GIANTS'] as const).entries()){
     const s=createCardPractice('gray-v2-155',7)!;
     const marker:GameEvent={id:'timeline',type:'GRAY_V2_TIMELINE_TRIGGER',playerId:'player',power,stage};
     const batch:GameEvent[]=[marker];resolveGrayV2TimelinePower(s,'player',power,stage,batch);
     for(const mirrored of [false,true]){
      const events=mirrored?projectEventsForSeat(batch,'ai'):batch;
      const cue=planGrayV2ResolvedCinematic(events[0],anchors,events)[0];
      expect(cue.grayV2Mark).toMatchObject({mode:'timeline',stage,power,actualCount:expect.any(Number)});
      finiteRender(cue);
     }
   }
 });
});

function finiteRender(cue:ReturnType<typeof planGrayV2ResolvedCinematic>[number]){
 let calls=0;const target={canvas:{clientWidth:460,clientHeight:820},globalAlpha:1};
 const ctx=new Proxy(target,{get(t,k){if(k in t)return Reflect.get(t,k);if(k==='createLinearGradient'||k==='createRadialGradient')return()=>({addColorStop(){}});return (...args:unknown[])=>{if(args.some(v=>typeof v==='number'&&!Number.isFinite(v)))throw Error('nonfinite canvas coordinate');if(k==='drawImage'||k==='stroke'||k==='fill')calls++;};}}) as unknown as CanvasRenderingContext2D;
 for(const compact of [false,true])for(const elapsed of [0,480,850,1400,2100,2650])drawGrayV2Cinematic(ctx,cue,elapsed,compact,false);
 for(const elapsed of [0,80,200,380])drawGrayV2Cinematic(ctx,cue,elapsed,true,true);
 expect(calls).toBeGreaterThan(0);
}
