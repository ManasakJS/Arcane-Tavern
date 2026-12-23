import {describe,it,expect} from 'vitest';
import {createCardPractice} from '@/engine/cardPractice';
import {getCardDef} from '@/engine/cardRegistry';
import {placeMinionInSlot} from '@/engine/effects';
import {dispatchAction} from '@/engine/reducer';
import {projectStateForSeat,projectEventsForSeat} from '../../../server/projection';
import type {PlayerId} from '@/engine/types';
import {TOFU_FAREWELL_ID,FAREWELL_MS,FAREWELL_REDUCED_MS,farewellResult,planTofuFarewell,drawTofuFarewell} from '../tofuFarewell';
import {planSpellShowcase} from '../spellShowcase';
import {spellMotionLifetime} from '../spellMotion';
import {EDEN_SPELL_IDS} from '../edenLegendaryNative';
const tofu='dec13-eden-001';
const fixture=()=>{const s=createCardPractice(TOFU_FAREWELL_ID,42)!;for(const p of Object.values(s.players)){p.board.fill(null);p.field=null;p.hand=[];p.deck=[];p.graveyard=[];p.phasedOut=[];p.hero.hp=10;p.hero.maxHp=40;delete p.edenTofuBanned;}s.players.player.hand=[{cardId:TOFU_FAREWELL_ID,instanceId:'cast'}];s.players.player.manaPool.WHITE=40;return s;};
const anchors={board:(s:PlayerId)=>({x:480,y:s==='player'?400:120,width:770}),hero:(s:PlayerId)=>({x:820,y:s==='player'?452:72}),slot:(s:PlayerId,i:number)=>({x:120+i*106,y:s==='player'?400:120}),target:()=>null};
describe('Farewell, Tofu',()=>{
 it('counts actual exiled hand, deck, both graves and field, keeping opponent cards private',()=>{
  const s=fixture(),p=s.players.player,q=s.players.ai;
  p.hand.push({cardId:tofu,instanceId:'hand'});p.deck=[{cardId:tofu,instanceId:'deck'}];p.graveyard=[{cardId:tofu,instanceId:'grave'}];
  q.graveyard=[{cardId:tofu,instanceId:'sent',graveyardOriginalOwnerId:'player'},{cardId:tofu,instanceId:'enemygrave'}];
  placeMinionInSlot(s,'player',getCardDef(tofu),'ours',1);placeMinionInSlot(s,'ai',getCardDef(tofu),'enemy',3);
  const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'cast'});const result=farewellResult(s,r.state,'player','cast',r.events)!;
  expect(result).toEqual({side:'player',count:5,maxGain:5,heal:5,boardSlots:[1],banned:true});
  expect(r.state.players.player.hero).toMatchObject({hp:15,maxHp:45});expect(r.state.players.ai.board[3]?.instanceId).toBe('enemy');
  expect(r.state.players.ai.graveyard).toHaveLength(1);
  const cast=r.events.find(e=>e.type==='SPELL_CAST'&&e.instanceId==='cast');if(cast?.type!=='SPELL_CAST')throw Error('missing cast');
  const [cue]=planSpellShowcase(getCardDef(TOFU_FAREWELL_ID),cast,{...anchors,farewellResult:result},r.events);
  expect(cue.farewellMark?.spirits.reduce((sum,m)=>sum+m.count,0)).toBe(5);
  expect(cue.farewellMark?.spirits[0]).toEqual({at:anchors.slot('player',1),count:1,publicBoard:true});
  expect(spellMotionLifetime(cue,false)).toBe(FAREWELL_MS);expect(spellMotionLifetime(cue,true)).toBe(FAREWELL_REDUCED_MS);
  const mirror=farewellResult(projectStateForSeat(s,'ai'),projectStateForSeat(r.state,'ai'),'ai','cast',projectEventsForSeat(r.events,'ai'));
  expect(mirror).toEqual({...result,side:'ai'});expect(EDEN_SPELL_IDS.has(TOFU_FAREWELL_ID)).toBe(false);
 });
 it('does not create spirits for zero or protected exiles and separates actual HP gain',()=>{
  const s=fixture();const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'cast'});
  expect(farewellResult(s,r.state,'player','cast',r.events)).toEqual({side:'player',count:0,maxGain:0,heal:0,boardSlots:[],banned:true});
  const s2=fixture(),abyss=placeMinionInSlot(s2,'player',getCardDef(tofu),'protected',0);abyss.diveState={level:'ABYSSAL'};
  const r2=dispatchAction(s2,{type:'PLAY_CARD',playerId:'player',instanceId:'cast'}),mark=farewellResult(s2,r2.state,'player','cast',r2.events)!;
  expect(r2.state.players.player.board[0]?.instanceId).toBe('protected');
  expect(mark.count).toBe(0);expect(mark.boardSlots).toEqual([]);expect(mark.maxGain).toBe(1);
 });
 it('groups large actual counts without losing or inventing spirits',()=>{
  const cue=planTofuFarewell({side:'player',count:42,maxGain:42,heal:31,boardSlots:[1,3],banned:true},anchors)!;
  expect(cue.farewellMark?.spirits.length).toBeLessThanOrEqual(11);
  expect(cue.farewellMark?.spirits.reduce((s,m)=>s+m.count,0)).toBe(42);
 });
 it.each([[1280,720],[390,720],[720,390]] as const)('finite motion at %sx%s',(w,h)=>{
  const labels:string[]=[];const c=new Proxy({}, {get:(_,k)=>{if(k==='canvas')return {width:w,height:h};if(k==='createRadialGradient'||k==='createLinearGradient')return ()=>({addColorStop(){}});if(k==='globalAlpha')return 1;return (...a:unknown[])=>{if(a.some(v=>typeof v==='number'&&!Number.isFinite(v)))throw Error('nonfinite');if(k==='fillText')labels.push(String(a[0]));};}}) as CanvasRenderingContext2D;
  for(const reduced of [true,false])for(const time of [0,220,500,650,900,1500,2100,2900,3760,4100])drawTofuFarewell(c,{x:w/2,y:h/2},w*.8,{count:3,maxGain:3,heal:2,banned:true,hero:{x:w*.8,y:h*.82},spirits:[{at:{x:w*.22,y:h*.75},count:3,publicBoard:false}]},time,w<560,reduced);
  expect(labels).toContain('+3 MAX HP');expect(labels).toContain('+2 HP');
 });
});
