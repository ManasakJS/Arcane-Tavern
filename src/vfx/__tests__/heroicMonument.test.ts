import{describe,it,expect}from 'vitest';
import{createCardPractice}from '@/engine/cardPractice';
import{getCardDef}from '@/engine/cardRegistry';
import{placeMinionInSlot,resolveDeaths,gainArmor,cleanupEndOfTurn}from '@/engine/effects';
import{dispatchAction}from '@/engine/reducer';
import type{GameEvent}from '@/engine/events';import type{GameState,PlayerId}from '@/engine/types';
import{projectEventsForSeat}from '../../../server/projection';
import{MONUMENT_ID,planMonumentEntry,planMonumentResult,drawHeroicMonument,monumentDuration,type MonumentMark}from '../heroicMonument';
import{spellMotionLifetime}from '../spellMotion';
const a={hero:(s:PlayerId)=>({x:480,y:s==='player'?515:25}),board:(s:PlayerId)=>({x:480,y:s==='player'?420:130,width:720}),field:()=>({x:870,y:400}),slot:(s:PlayerId,i:number)=>({x:100+i*110,y:s==='player'?420:130}),draw:(s:PlayerId)=>({x:480,y:s==='player'?520:15})};
const marks=(es:readonly GameEvent[])=>es.filter((e):e is Extract<GameEvent,{type:'MONUMENT_VFX'}>=>e.type==='MONUMENT_VFX');
const pick=(s:GameState,...ids:string[])=>dispatchAction(s,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:ids});
function field(points:number){const s=createCardPractice(MONUMENT_ID,41)!;for(const p of Object.values(s.players)){p.board.fill(null);p.deck=[];p.graveyard=[];p.hand=[];p.field=null;}
 s.players.player.hand=[{cardId:MONUMENT_ID,instanceId:'hero'}];const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'hero'});const e=r.events.find(e=>e.type==='FIELD_PLAYED');if(e?.type!=='FIELD_PLAYED')throw Error('field missing');
 expect(planMonumentEntry(e,a)?.monumentMark?.mode).toBe('enter');r.state.players.player.field!.heroicPoints=points;return r.state;
}
function activate(s:GameState){const r=dispatchAction(s,{type:'ACTIVATE_ABILITY',sourceKind:'FIELD',playerId:'player',abilityId:'monument-heroism',instanceId:'hero'});expect(marks(r.events)).toHaveLength(0);return r.state;}
describe('Heroic Monument public outcomes',()=>{
 it('only actual allied death adds Heroism, including mirror',()=>{
  const s=field(1);const x=placeMinionInSlot(s,'player',getCardDef('iron_golem'),'own',2),y=placeMinionInSlot(s,'ai',getCardDef('iron_golem'),'enemy',3);const e:GameEvent[]=[];resolveDeaths(s,e,new Set([x.instanceId,y.instanceId]));expect(marks(e)).toEqual([expect.objectContaining({playerId:'player',mode:'point',points:2,sourceSlot:2})]);
  const mirror=marks(projectEventsForSeat(e,'ai'))[0]!;expect(mirror.playerId).toBe('ai');expect(planMonumentResult(mirror,a)?.monumentMark?.source).toEqual(a.slot('ai',2));
 });
 it('2 points arms next armor and reports actual consumption only once',()=>{
  const s=field(2),r=pick(activate(s),'monument-double'),e=marks(r.events)[0]!;
  expect(e).toMatchObject({mode:'arm',cost:2,points:0});expect(r.state.players.player.doubleNextHeroArmor).toBe(true);
  const after:GameEvent[]=[];gainArmor(r.state,'player',{kind:'HERO',playerId:'player'},3,after);gainArmor(r.state,'player',{kind:'HERO',playerId:'player'},2,after);expect(marks(after)).toEqual([expect.objectContaining({mode:'double',armor:6})]);
 });
 it('4 points waits until selected cards, hides private identities, actual discounts',()=>{
  const s=field(4);s.players.player.hand=[{cardId:'ccr-yellow-010',instanceId:'privateA'},{cardId:'ccr-yellow-045',instanceId:'privateB'}];
  const chosen=pick(activate(s),'monument-discount');expect(marks(chosen.events)).toHaveLength(0);expect(chosen.state.pendingBoardKeepChoice?.outcome).toBe('HEROIC_DISCOUNT');
  const final=pick(chosen.state,'privateA','privateB'),e=marks(final.events)[0]!;expect(e).toMatchObject({mode:'discount',cost:4,points:0,discounts:[1,1]});expect(JSON.stringify(projectEventsForSeat(final.events,'ai').filter(e=>e.type==='MONUMENT_VFX'))).not.toMatch(/privateA|privateB/);
 });
 it('6 points displays temporary buff only on actual eligible slots',()=>{
  const s=field(6);const own=placeMinionInSlot(s,'player',getCardDef('iron_golem'),'own',1);const excluded=placeMinionInSlot(s,'player',getCardDef('iron_golem'),'locked',3);excluded.edenStatsLocked=true;
  const r=pick(activate(s),'monument-buff'),e=marks(r.events)[0]!;expect(e).toMatchObject({mode:'buff',cost:6,points:0,buffs:[{slot:1,attack:2,health:2}]});const cue=planMonumentResult(e,a)!;expect(cue.monumentMark?.buffs[0]?.at).toEqual(a.slot('player',1));expect(spellMotionLifetime(cue,false)).toBe(monumentDuration('buff',false));cleanupEndOfTurn(r.state,[],'player');expect(r.state.players.player.board[1]?.attack).toBe(own.attack);
 });
 it('8 points reports actual armor and random card number',()=>{
  const s=field(8),r=pick(activate(s),'monument-reward'),e=marks(r.events).find(e=>e.mode==='reward')!;expect(e).toMatchObject({mode:'reward',cost:8,points:0,armor:12,cardCount:1});expect(r.state.players.player.hand).toHaveLength(1);
  const t=field(8);t.players.player.doubleNextHeroArmor=true;const r2=pick(activate(t),'monument-reward');expect(marks(r2.events).find(e=>e.mode==='reward')?.armor).toBe(24);
 });
 it.each([[960,540],[390,720]])('finite for all seven modes %i x %i',(w,h)=>{
  const labels:string[]=[];const c=new Proxy({}, {get:(_,k)=>{if(k==='canvas')return{width:w,height:h};if(k==='createRadialGradient'||k==='createLinearGradient')return()=>({addColorStop(){}});if(k==='globalAlpha')return 1;return (...args:unknown[])=>{if(args.some(v=>typeof v==='number'&&!Number.isFinite(v)))throw Error('nonfinite');if(k==='fillText')labels.push(String(args[0]));};}}) as CanvasRenderingContext2D;
  for(const mode of ['enter','point','arm','discount','buff','reward','double'] as MonumentMark['mode'][])for(const reduced of [true,false])for(const t of [200,450,750,1500,2400,3200,3850])drawHeroicMonument(c,{x:w/2,y:h/2},w*.85,{mode,field:{x:w*.9,y:h*.74},hero:{x:w*.5,y:h*.92},hand:{x:w*.5,y:h*.96},source:{x:w*.2,y:h*.74},points:2,cost:4,buffs:[{at:{x:w*.5,y:h*.74},attack:2,health:2}],discounts:[1,2],armor:12,cardCount:1},t,w<560,reduced);
  expect(labels).toContain('NEXT ARMOR GAIN ×2');expect(labels).toContain('2 CARDS DISCOUNTED');expect(labels).toContain('1 CREATURES TEMPORARILY BUFFED');expect(labels).toContain('+12 ARMOR · 1 CARD');expect(labels).toContain('+1 HEROISM · 2');
 });
});
