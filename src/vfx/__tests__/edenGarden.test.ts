import {describe,it,expect} from 'vitest';
import {createCardPractice} from '@/engine/cardPractice';
import {getCardDef} from '@/engine/cardRegistry';
import {healTarget} from '@/engine/effects';
import {dispatchAction} from '@/engine/reducer';
import {projectStateForSeat,projectEventsForSeat} from '../../../server/projection';
import type {PlayerId,GameState} from '@/engine/types';
import type {GameEvent} from '@/engine/events';
import {GARDEN_ID,GARDEN_ENTER_MS,GARDEN_TAP_MS,GARDEN_REDUCED_MS,gardenBankDelta,updateGardenVisualReserve,gardenTapResult,planGardenEntry,planGardenTap,planGardenBank,drawEdenGarden} from '../edenGarden';
import {spellMotionLifetime} from '../spellMotion';
const anchors={board:(s:PlayerId)=>({x:480,y:s==='player'?400:120,width:770}),hero:(s:PlayerId)=>({x:825,y:s==='player'?420:68}),field:(_:string)=>({x:790,y:320})};
const fixture=(stored:number)=>{const s=createCardPractice(GARDEN_ID,42)!;for(const p of Object.values(s.players)){p.board.fill(null);p.field=null;p.hand=[];p.deck=[];p.hero.hp=10;p.hero.maxHp=40;}
 const p=s.players.player;p.resources.WHITE=4;p.manaPool.WHITE=40;p.field={cardId:GARDEN_ID,instanceId:'garden',ownerId:'player',tapped:false,activatedUsedThisTurn:false,biome:'SANCTUARY',edenGardenStoredHealing:stored};
 p.hand=[{cardId:'core-white-v2-028',instanceId:'white'}];return s;};
const activate=(s:GameState)=>dispatchAction(s,{type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'FIELD',instanceId:'garden',abilityId:getCardDef(GARDEN_ID).activatedAbility!.id});
describe('Garden of Eden V2 animation',()=>{
 it('entry anchors the new Field without fake reserve/HP',()=>{
  const s=fixture(0);s.players.player.field=null;s.players.player.hand=[{cardId:GARDEN_ID,instanceId:'new'}];
  const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'new'});
  const e=r.events.find(e=>e.type==='FIELD_PLAYED');if(e?.type!=='FIELD_PLAYED')throw Error('missing field event');
  const cue=planGardenEntry(e,anchors)!;expect(cue.gardenMark).toMatchObject({mode:'enter',before:0,after:0,heal:0,field:anchors.field('new')});expect(spellMotionLifetime(cue,false)).toBe(GARDEN_ENTER_MS);
 });
 it.each([0,10])('actual tap with %s reserve: no phantom heal, accurate effective discounts, opponent privacy',(stored)=>{
  const s=fixture(stored),r=activate(s),e=r.events.find(e=>e.type==='ABILITY_ACTIVATED');if(e?.type!=='ABILITY_ACTIVATED')throw Error('missing activation');
  const result=gardenTapResult(s,r.state,e,r.events)!;
  expect(result.before).toBe(stored);expect(result.heal).toBe(r.state.players.player.hero.hp-s.players.player.hero.hp);
  expect(result.after).toBe(r.state.players.player.field?.edenGardenStoredHealing??0);expect(result.discounts).toEqual([{instanceId:'white',amount:1}]);
  if(stored===0)expect(result.heal).toBe(0);else expect(result.heal).toBeGreaterThan(0);
  const events=projectEventsForSeat(r.events,'ai'),ee=events.find(x=>x.type==='ABILITY_ACTIVATED');if(ee?.type!=='ABILITY_ACTIVATED')throw Error('missing mirror');
  expect(gardenTapResult(projectStateForSeat(s,'ai'),projectStateForSeat(r.state,'ai'),ee,events)).toEqual({...result,side:'ai',discounts:[],privateHand:false});
  const cue=planGardenTap(e,{...anchors,gardenHand:marks=>marks.map(d=>({at:{x:480,y:490},amount:d.amount}))},result)!;
  expect(cue.gardenMark?.discounts()).toEqual([{at:{x:480,y:490},amount:1}]);expect(spellMotionLifetime(cue,false)).toBe(GARDEN_TAP_MS);expect(spellMotionLifetime(cue,true)).toBe(GARDEN_REDUCED_MS);
 });
 it('banks half actual healing up to 80; Garden self-release consumes only actual heal',()=>{
  const s=fixture(78),copy=fixture(78),events:GameEvent[]=[];
  healTarget(s,'player','other',{kind:'HERO',playerId:'player'},10,events);
  const hit=events.find(e=>e.type==='HEALING_DONE')!;
  const d=gardenBankDelta(copy,hit)!;expect(d).toMatchObject({before:78,after:80,gain:2});updateGardenVisualReserve(copy,hit);
  expect(copy.players.player.field?.edenGardenStoredHealing).toBe(s.players.player.field?.edenGardenStoredHealing);
  expect(gardenBankDelta(copy,hit)).toBeNull();
  const cue=planGardenBank(d,anchors.hero('player'),anchors.field('garden'));
  expect(cue?.gardenMark).toMatchObject({mode:'bank',before:78,after:80});
  const spend={...hit,sourceCardId:GARDEN_ID,amount:3} as GameEvent;expect(gardenBankDelta(copy,spend)).toBeNull();updateGardenVisualReserve(copy,spend);
  expect(copy.players.player.field?.edenGardenStoredHealing).toBe(77);
 });
 it.each([[1280,720],[390,720],[720,390]] as const)('finite entry, tap and bank, %sx%s',(w,h)=>{
  const labels:string[]=[];const ctx=new Proxy({}, {get:(_,k)=>{if(k==='canvas')return {width:w,height:h};if(k==='createRadialGradient'||k==='createLinearGradient')return ()=>({addColorStop(){}});if(k==='globalAlpha')return 1;return (...a:unknown[])=>{if(a.some(v=>typeof v==='number'&&!Number.isFinite(v)))throw Error('nonfinite');if(k==='fillText')labels.push(String(a[0]));};}}) as CanvasRenderingContext2D;
  for(const mode of ['enter','tap','bank'] as const)for(const reduced of [true,false])for(const ms of [0,220,560,620,1000,1800,2400,3100,3550])drawEdenGarden(ctx,{x:w/2,y:h/2},w*.8,{mode,field:{x:w*.8,y:h*.6},hero:{x:w*.8,y:h*.8},from:{x:w*.3,y:h*.52},before:mode==='bank'?10:12,after:mode==='bank'?13:10,heal:2,discounts:()=>[{at:{x:w*.5,y:h*.9},amount:2}]},ms,w<560,reduced);
  expect(labels).toContain('+2 HP');expect(labels).toContain('−2 WHITE');expect(labels).toContain('+3  GARDEN');
 });
});
