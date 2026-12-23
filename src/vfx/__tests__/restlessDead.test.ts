import {describe,it,expect} from 'vitest';
import {buildCardScenario} from '@/engine/cardPractice';
import {getCardDef} from '@/engine/cardRegistry';
import {placeMinionInSlot,resolveEffects} from '@/engine/effects';
import {dispatchAction} from '@/engine/reducer';
import type {GameEvent} from '@/engine/events';
import type {PlayerId} from '@/engine/types';
import {projectEventsForSeat} from '../../../server/projection';
import {RESTLESS_DEAD_ID,planRestlessDead,drawRestlessDead,RESTLESS_DEAD_MS,RESTLESS_DEAD_REDUCED_MS} from '../restlessDead';
import {planSpellShowcase} from '../spellShowcase';
import {spellMotionLifetime} from '../spellMotion';
const marks=(e:GameEvent[])=>e.filter(x=>x.type==='RESTLESS_DEAD_RESOLVED');
const other=(s:PlayerId):PlayerId=>s==='player'?'ai':'player';
const anchors={hero:(s:PlayerId)=>({x:480,y:s==='player'?620:75}),board:(s:PlayerId)=>({x:480,y:s==='player'?460:180,width:720}),slot:(s:PlayerId,i:number)=>({x:160+i*100,y:s==='player'?460:180}),graveyard:(s:PlayerId)=>({x:100,y:s==='player'?550:90}),target:()=>null};
function fixture(side:PlayerId,occupied=0,eligible=7){
 const s=buildCardScenario(getCardDef(RESTLESS_DEAD_ID),42);s.activePlayer=side;s.clock.activeClockPlayer=side;s.turnStep='MAIN_1';
 for(const pid of ['player','ai'] as const){const p=s.players[pid];p.hand=[];p.field=null;p.board.fill(null);p.graveyard=[];p.hero.hp=40;p.manaPool.BLACK=p.maxManaPool.BLACK=40;p.deck=[];}
 const p=s.players[side];p.hand=[{cardId:RESTLESS_DEAD_ID,instanceId:'restless'}];
 p.graveyard=Array.from({length:eligible},(_,i)=>({cardId:'black-v2-054',instanceId:'g'+i}));
 p.graveyard.push({cardId:'black-v2-054',instanceId:'token',createdToken:true},{cardId:'black-v2-054',instanceId:'enemy',graveyardOriginalOwnerId:other(side)},{cardId:'dec12-black-036',instanceId:'spell'});
 for(let i=0;i<occupied;i++)placeMinionInSlot(s,side,getCardDef('dawn_squire'),'unit'+i,i);return s;
}
describe('Restless Dead distinguishes returned creatures from overflow buffs',()=>{
 it.each([['player',0],['player',4],['ai',5]] as const)('shows real return and buffs %s occupied=%i',(side,occ)=>{
  const r=dispatchAction(fixture(side,occ),{type:'PLAY_CARD',playerId:side,instanceId:'restless'});
  const m=marks(r.events)[0]!;expect(m).toMatchObject({playerId:side,overflow:occ});
  const summons=r.events.filter((e):e is Extract<GameEvent,{type:'MINION_SUMMONED'}>=>e.type==='MINION_SUMMONED'&&e.cardId==='black-v2-054');
  expect(m.returned).toEqual(summons.map(e=>({slot:e.slotIndex,attack:e.attack,health:e.health})));expect(m.returned).toHaveLength(7-occ);
  expect(r.state.players[side].graveyard.map(x=>x.instanceId)).toEqual(expect.arrayContaining(['token','enemy','spell']));
  expect(r.state.players[side].graveyard.filter(x=>x.instanceId.startsWith('g'))).toHaveLength(occ);
  const buffEvents=r.events.filter((e):e is Extract<GameEvent,{type:'MINION_BUFFED'}>=>e.type==='MINION_BUFFED');
  expect(m.buffs).toHaveLength(buffEvents.length);expect(m.buffs.every(b=>m.returned.some(x=>x.slot===b.slot))).toBe(true);
  const mirror=marks(projectEventsForSeat(r.events,'ai'))[0]!;expect(mirror).toEqual({...m,playerId:other(side)});
  const cue=planRestlessDead(mirror,anchors)!;expect(cue.restlessMark?.returned).toEqual(m.returned.map(s=>({at:anchors.slot(other(side),s.slot),attack:s.attack,health:s.health})));
  expect(spellMotionLifetime(cue,false)).toBe(RESTLESS_DEAD_MS);expect(spellMotionLifetime(cue,true)).toBe(RESTLESS_DEAD_REDUCED_MS);
  const cast=r.events.find(e=>e.type==='SPELL_CAST'&&e.cardId===RESTLESS_DEAD_ID)!;if(cast.type==='SPELL_CAST')expect(planSpellShowcase(getCardDef(RESTLESS_DEAD_ID),cast,anchors,r.events)).toEqual([]);
 });
 it('full board leaves all selected in grave and applies no phantom buff',()=>{
  const s=fixture('player',7);const e:GameEvent[]=[];resolveEffects(s,'player',getCardDef(RESTLESS_DEAD_ID),'restless',undefined,e);
  expect(marks(e)[0]).toMatchObject({returned:[],overflow:7,buffs:[]});expect(s.players.player.graveyard.filter(x=>x.instanceId.startsWith('g'))).toHaveLength(7);
 });
 it.each([[1280,720],[390,720],[720,390]])('keeps finite rendering and actual labels at %sx%s',(w,h)=>{
  const labels:string[]=[];const ctx=new Proxy({}, {get:(_o,k)=>{if(k==='canvas')return {width:w,height:h};if(k==='createRadialGradient'||k==='createLinearGradient')return ()=>({addColorStop(){}});return (...a:unknown[])=>{if(a.some(x=>typeof x==='number'&&!Number.isFinite(x)))throw Error('nonfinite geometry');if(k==='fillText')labels.push(String(a[0]));}}}) as CanvasRenderingContext2D;
  for(const reduced of [false,true])for(const ms of [0,90,350,650,1400,2300,3500,4250])drawRestlessDead(ctx,{x:w/2,y:h/2},w*.8,{grave:{x:w*.08,y:h*.9},returned:[{at:{x:w*.3,y:h*.75},attack:2,health:3}],overflow:6,buffs:[{at:{x:w*.3,y:h*.75},attack:6,health:12}]},ms,w<560,reduced);
  expect(labels).toContain('RETURN OF THE RESTLESS DEAD');expect(labels).toContain('1 RETURNED · 6 REMAIN IN GRAVE');expect(labels).toContain('+6/+12');
 });
});
