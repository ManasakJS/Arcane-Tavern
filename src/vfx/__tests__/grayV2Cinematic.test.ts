import {describe,it,expect} from 'vitest';
import {getAllCards,getCardDef} from '@/engine/cardRegistry';
import {createCardPractice} from '@/engine/cardPractice';
import {dispatchAction} from '@/engine/reducer';
import {planSpellShowcase} from '../spellShowcase';
import {GRAY_V2_CINEMATIC_IDS,GRAY_V2_CINEMATIC_MS,GRAY_V2_CINEMATIC_REDUCED_MS,planGrayV2ResolvedCinematic,drawGrayV2Cinematic} from '../grayV2Cinematic';
import {projectEventsForSeat} from '../../../server/projection';
import {resolveGrayV2TimelinePower} from '@/engine/grayV2Timeline';
import {TIME_CHAOS_ID} from '../timeChaos';
import {TIME_DUEL_ID} from '../timeDuel';
import {finishGrayAfkOwnerTurn} from '@/engine/grayClockControl';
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
 for(const compact of [false,true])for(const elapsed of [0,480,850,1400,2100,2650,3100])drawGrayV2Cinematic(ctx,cue,elapsed,compact,false);
 for(const elapsed of [0,80,200,380])drawGrayV2Cinematic(ctx,cue,elapsed,true,true);
 expect(calls).toBeGreaterThan(0);
}

describe('Gray legendary V2 motion coverage',()=>{
 it('covers every live Gray legendary sorcery, instant and altar and uses actual wheel/die outcomes',()=>{
   const active=getAllCards().filter(c=>!c.retired&&c.color==='GRAY'&&c.rarity==='LEGENDARY'&&(c.type==='SORCERY'||c.type==='INSTANT'||c.type==='ALTAR'));
   expect(active).toHaveLength(10); // Base 0c192c2 already has ten active spell/altar IDs.
   expect(active.every(c=>GRAY_V2_CINEMATIC_IDS.has(c.id)||[TIME_CHAOS_ID,TIME_DUEL_ID].includes(c.id))).toBe(true);
   const outcomes=new Set<number>();
   for(let seed=1;seed<=40&&outcomes.size<5;seed++){
     const state=createCardPractice('gray-v2-152',seed)!;state.players.player.manaPool.GRAY=100;
     const r=dispatchAction(state,{type:'PLAY_CARD',playerId:'player',instanceId:state.players.player.hand[0].instanceId});
     const roll=r.events.find(e=>e.type==='GRAY_V2_FATE_ROLLED');
     const cast=r.events.find((e):e is Extract<GameEvent,{type:'SPELL_CAST'}>=>e.type==='SPELL_CAST');
     expect(roll?.type).toBe('GRAY_V2_FATE_ROLLED');if(!roll||!cast)continue;
     if(roll.type!=='GRAY_V2_FATE_ROLLED')continue;
     if(outcomes.has(roll.outcome))continue;outcomes.add(roll.outcome);
     const cue=planSpellShowcase(getCardDef(cast.cardId),cast,anchors,r.events)[0];
     expect(cue.grayV2Mark).toMatchObject({mode:'fate',outcome:roll.outcome,pips:roll.pips});
     finiteRender(cue);
   }
   expect(outcomes.size).toBe(5);
 });
 it('animates field suspension, later return and private AFK reward count without exposing card identities',()=>{
   const s=createCardPractice('gray-v2-149',7)!;s.players.player.manaPool.GRAY=100;
   s.players.player.field={cardId:'gray-v2-125',instanceId:'field-anchor',ownerId:'player',biome:'CHRONOS',tapped:false,activatedUsedThisTurn:false};
   const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:s.players.player.hand[0].instanceId});
   const cast=r.events.find((e):e is Extract<GameEvent,{type:'SPELL_CAST'}>=>e.type==='SPELL_CAST')!;
   expect(r.events.find(e=>e.type==='GRAY_V2_OUTSIDE_FIELD_PHASED')).toMatchObject({instanceId:'field-anchor',playerId:'player'});
   const cue=planSpellShowcase(getCardDef(cast.cardId),cast,{...anchors,field:()=>({x:395,y:255})},r.events)[0];
   expect(cue.grayV2Mark?.routes).toContainEqual(expect.objectContaining({at:{x:395,y:255},kind:'exile'}));finiteRender(cue);
   const result:GameEvent={id:'return',type:'GRAY_V2_OUTSIDE_RETURNED',playerId:'player',cardId:'gray-v2-125',instanceId:'field-anchor'};
   expect(planGrayV2ResolvedCinematic(result,anchors,[result])[0].grayV2Mark?.mode).toBe('outsideReturn');
   const job=createCardPractice('gray-v2-142',4)!;job.players.player.manaPool.GRAY=100;
   const play=dispatchAction(job,{type:'PLAY_CARD',playerId:'player',instanceId:job.players.player.hand[0].instanceId});
   const marker=play.events.find(e=>e.type==='GRAY_V2_BRIDE_WORK_PROGRESS');
   expect(marker).toMatchObject({initial:true,received:0});expect(planGrayV2ResolvedCinematic(marker!,anchors,play.events)).toEqual([]);
   const steps:GameEvent[]=[];while(play.state.players.player.grayV2BrideAfkTurnsRemaining)finishGrayAfkOwnerTurn(play.state,'player',steps);
   const reward=steps[steps.length-1]!;expect(reward).toMatchObject({type:'GRAY_V2_BRIDE_WORK_PROGRESS',remaining:0,received:6,initial:false});
   const mirrored=projectEventsForSeat(steps,'ai');expect(mirrored[mirrored.length-1]).toMatchObject({playerId:'ai',received:6});
   expect(mirrored[mirrored.length-1]).not.toHaveProperty('cardId');
   finiteRender(planGrayV2ResolvedCinematic(reward,anchors,steps)[0]);
 });
});

describe('Gray result outro',()=>{
 it('preserves full readable outcome after motion even in reduced mode',()=>{
  const s=createCardPractice('gray-v2-154',1)!;s.players.player.manaPool.GRAY=40;s.clock.remainingMs.player=400000;
  const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:s.players.player.hand[0].instanceId,timeMode:'HEADS',xValue:30});
  const cast=r.events.find((e):e is Extract<GameEvent,{type:'SPELL_CAST'}>=>e.type==='SPELL_CAST')!;
  const cue=planSpellShowcase(getCardDef(cast.cardId),cast,anchors,r.events)[0];
  expect(cue.grayV2Mark?.summary).toHaveLength(2);
  expect(cue.grayV2Mark?.summary?.[1]?.[1]).toContain('30s');
  for(const reduced of [false,true]){
   const duration=spellMotionLifetime(cue,reduced),seen:string[]=[];
   const target={canvas:{clientWidth:460,clientHeight:820},globalAlpha:1};
   const ctx=new Proxy(target,{get(t,k){if(k in t)return Reflect.get(t,k);if(k==='createLinearGradient'||k==='createRadialGradient')return()=>({addColorStop(){}});return (...args:unknown[])=>{if(k==='fillText')seen.push(String(args[0]));};}}) as unknown as CanvasRenderingContext2D;
   drawGrayV2Cinematic(ctx,cue,duration-1000,true,reduced);
   expect(seen.some(x=>x.includes('30'))).toBe(true);
   const count=seen.length;drawGrayV2Cinematic(ctx,cue,duration,true,reduced);
   expect(seen).toHaveLength(count);
  }
 });
 it('has real per-roll jackpot counts in the public event and seven ordered summary lines',()=>{
  const s=createCardPractice('gray-v2-153',4)!;s.players.player.manaPool.GRAY=100;
  const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:s.players.player.hand[0].instanceId});
  const marker=r.events.find((e):e is Extract<GameEvent,{type:'GRAY_V2_JACKPOT_RESOLVED'}>=>e.type==='GRAY_V2_JACKPOT_RESOLVED')!;
  expect(marker.results?.map(x=>x.result)).toEqual(marker.order);
  expect(marker.results?.find(x=>x.result===7)?.count).toBe(77);
  expect(marker.results?.every(x=>x.count>=0)).toBe(true);
  const cast=r.events.find((e):e is Extract<GameEvent,{type:'SPELL_CAST'}>=>e.type==='SPELL_CAST')!;
  const cue=planSpellShowcase(getCardDef(cast.cardId),cast,anchors,r.events)[0];
  expect(cue.grayV2Mark?.summary).toHaveLength(7);
  expect(spellMotionLifetime(cue,false)).toBeGreaterThan(GRAY_V2_CINEMATIC_MS);
 });
});
