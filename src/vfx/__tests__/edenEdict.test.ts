import {describe,it,expect} from 'vitest';
import {createCardPractice} from '@/engine/cardPractice';
import {getCardDef,getAllCards} from '@/engine/cardRegistry';
import {dispatchAction} from '@/engine/reducer';
import {projectStateForSeat,projectEventsForSeat} from '../../../server/projection';
import {EDEN_EDICT_ID,EDICT_MS,EDICT_REDUCED_MS,edictResult,planEdenEdict,drawEdenEdict} from '../edenEdict';
import {planSpellShowcase} from '../spellShowcase';
import {spellMotionLifetime} from '../spellMotion';
import {EDEN_SPELL_IDS} from '../edenLegendaryNative';
import type {PlayerId} from '@/engine/types';
const fixture=()=>{const s=createCardPractice(EDEN_EDICT_ID,42)!;for(const p of Object.values(s.players)){p.board.fill(null);p.field=null;p.hand=[];p.deck=[];}
 const p=s.players.player;p.hero.hp=14;p.hero.maxHp=40;p.manaPool.WHITE=40;
 return s;};
const anchors={board:(s:PlayerId)=>({x:480,y:s==='player'?400:120,width:770}),hero:(s:PlayerId)=>({x:820,y:s==='player'?450:70}),draw:(s:PlayerId)=>({x:480,y:s==='player'?495:35}),target:()=>null};
describe('Edict from the Angels of Eden VFX',()=>{
 it('uses actual capped healing and effective discount only for owner-visible hand cards',()=>{
  const s=fixture(),p=s.players.player;
  const mixed=getAllCards().find(c=>c.collectible&&!c.retired&&c.colors.length>1&&(c.manaCost.colored.WHITE??0)>0)!;
  expect(mixed).toBeTruthy();
  p.hand=[{cardId:EDEN_EDICT_ID,instanceId:'cast'},{cardId:'core-white-v2-028',instanceId:'weak'},{cardId:'core-white-v2-157',instanceId:'strong'},{cardId:'dec13-frost-001',instanceId:'blue'},{cardId:mixed.id,instanceId:'mixed'}];
  const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'cast'});
  expect(r.state.players.player.hero.hp).toBe(40);
  const mark=edictResult(s,r.state,'player','cast',r.events)!;
  expect(mark.heal).toBe(26);expect(mark.privateHand).toBe(true);
  expect(mark.discounts).toContainEqual({instanceId:'weak',color:'WHITE',amount:1});
  expect(mark.discounts).toContainEqual({instanceId:'strong',color:'WHITE',amount:6});
  const m=mark.discounts.find(d=>d.instanceId==='mixed')!;expect(m.amount).toBeGreaterThan(0);expect(m.amount).toBeLessThanOrEqual(6);
  expect(mark.discounts.every(d=>!['cast','blue'].includes(d.instanceId))).toBe(true);
  const mirror=edictResult(projectStateForSeat(s,'ai'),projectStateForSeat(r.state,'ai'),'ai','cast',projectEventsForSeat(r.events,'ai'))!;
  expect(mirror).toEqual({side:'ai',heal:26,discounts:[],privateHand:false});
  const cast=r.events.find(e=>e.type==='SPELL_CAST'&&e.instanceId==='cast');if(cast?.type!=='SPELL_CAST')throw Error('missing cast');
  const [cue]=planSpellShowcase(getCardDef(EDEN_EDICT_ID),cast,{...anchors,edictResult:mark,edictHand:discounts=>discounts.map((d,i)=>({at:{x:400+i*80,y:500},color:d.color,amount:d.amount}))},r.events);
  expect(cue.edictMark?.discounts().length).toBe(mark.discounts.length);
  expect(cue.edictMark?.hero).toEqual(anchors.hero('player'));
  expect(spellMotionLifetime(cue,false)).toBe(EDICT_MS);expect(spellMotionLifetime(cue,true)).toBe(EDICT_REDUCED_MS);
  expect(EDEN_SPELL_IDS.has(EDEN_EDICT_ID)).toBe(false);
 });
 it('does not invent healing or private discounts on an unrelated or invalid cast',()=>{
  const s=fixture();s.players.player.hero.hp=15;s.players.player.hand=[{cardId:EDEN_EDICT_ID,instanceId:'cast'}];
  expect(()=>dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'cast'})).toThrow(/HP ต่ำกว่า 15/);
  expect(edictResult(s,s,'player','cast',[])).toBeNull();
  const no=planEdenEdict({side:'player',heal:0,discounts:[],privateHand:true},anchors);
  expect(no?.edictMark?.heal).toBe(0);expect(no?.edictMark?.discounts()).toEqual([]);
  const hidden=planEdenEdict({side:'ai',heal:7,discounts:[],privateHand:false},{...anchors,edictHand:()=>{throw Error('private lookup');}});
  expect(hidden?.edictMark?.discounts()).toEqual([]);
 });
 it.each([[1280,720],[390,720],[720,390]] as const)('finite motion at %sx%s',(w,h)=>{
  const labels:string[]=[];const ctx=new Proxy({}, {get:(_,k)=>{if(k==='canvas')return {width:w,height:h};if(k==='createRadialGradient'||k==='createLinearGradient')return ()=>({addColorStop(){}});if(k==='globalAlpha')return 1;return (...a:unknown[])=>{if(a.some(v=>typeof v==='number'&&!Number.isFinite(v)))throw Error('nonfinite');if(k==='fillText')labels.push(String(a[0]));};}}) as CanvasRenderingContext2D;
  for(const reduced of [true,false])for(const t of [0,200,500,620,900,1800,2300,2900,3500,4000])drawEdenEdict(ctx,{x:w/2,y:h/2},w*.8,{side:'player',heal:26,hero:{x:w*.78,y:h*.83},hand:{x:w/2,y:h*.92},privateHand:true,discounts:()=>[{at:{x:w*.5,y:h*.9},color:'WHITE',amount:4}]},t,w<560,reduced);
  expect(labels).toContain('+26 HP');
  expect(labels).toContain('−4');
 });
});
