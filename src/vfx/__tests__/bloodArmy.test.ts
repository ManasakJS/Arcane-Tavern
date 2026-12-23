import {describe,it,expect} from 'vitest';
import {buildCardScenario} from '@/engine/cardPractice';
import {getCardDef} from '@/engine/cardRegistry';
import {placeMinionInSlot} from '@/engine/effects';
import {dispatchAction} from '@/engine/reducer';
import type {GameEvent} from '@/engine/events';
import type {PlayerId} from '@/engine/types';
import {projectEventsForSeat} from '../../../server/projection';
import {BLOOD_ARMY_ID,planBloodArmy,drawBloodArmy,BLOOD_ARMY_MS,BLOOD_ARMY_REDUCED_MS} from '../bloodArmy';
import {planSpellShowcase} from '../spellShowcase';
import {spellMotionLifetime} from '../spellMotion';
const marks=(e:GameEvent[])=>e.filter(x=>x.type==='BLOOD_ARMY_RESOLVED');
const other=(s:PlayerId):PlayerId=>s==='player'?'ai':'player';
const anchors={hero:(s:PlayerId)=>({x:480,y:s==='player'?620:75}),board:(s:PlayerId)=>({x:480,y:s==='player'?460:180,width:720}),slot:(s:PlayerId,i:number)=>({x:160+i*100,y:s==='player'?460:180}),target:()=>null};
function fixture(side:PlayerId,occupied=0,hp=40){
 const s=buildCardScenario(getCardDef(BLOOD_ARMY_ID),42);s.activePlayer=side;s.clock.activeClockPlayer=side;s.turnStep='MAIN_1';
 for(const pid of ['player','ai'] as const){const p=s.players[pid];p.hand=[];p.field=null;p.board.fill(null);p.graveyard=[];p.hero.hp=40;p.manaPool.BLACK=p.maxManaPool.BLACK=40;p.deck=[];}
 const p=s.players[side];p.hero.hp=hp;p.hand=[{cardId:BLOOD_ARMY_ID,instanceId:'blood'}];
 for(let i=0;i<occupied;i++)placeMinionInSlot(s,side,getCardDef('dawn_squire'),'unit'+i,i);return s;
}
describe('Blood Army actual summons and HP payment',()=>{
 it.each([['player',0],['player',4],['player',6],['ai',3]] as const)('marks only actual slots and health for %s occupied=%i',(side,occupied)=>{
  const r=dispatchAction(fixture(side,occupied),{type:'PLAY_CARD',playerId:side,instanceId:'blood'});
  const m=marks(r.events)[0]!;expect(m).toMatchObject({playerId:side,hpPaid:14,refund:occupied*2});
  const summons=r.events.filter((e):e is Extract<GameEvent,{type:'MINION_SUMMONED'}>=>e.type==='MINION_SUMMONED'&&e.cardId==='black-v2-158');
  expect(m.summons).toEqual(summons.map(e=>({slot:e.slotIndex,attack:e.attack,health:e.health})));
  expect(m.summons).toHaveLength(7-occupied);expect(r.state.players[side].hero.hp).toBe(40-14+occupied*2);
  expect(r.events.indexOf(m)).toBeLessThan(r.events.indexOf(summons[0]!));
  const mirror=marks(projectEventsForSeat(r.events,'ai'))[0]!;expect(mirror).toEqual({...m,playerId:other(side)});
  const cue=planBloodArmy(mirror,anchors)!;expect(cue.bloodArmyMark?.summons).toEqual(m.summons.map(s=>({...s,at:anchors.slot(other(side),s.slot)})).map(({slot,...s})=>s));
  expect(spellMotionLifetime(cue,false)).toBe(BLOOD_ARMY_MS);expect(spellMotionLifetime(cue,true)).toBe(BLOOD_ARMY_REDUCED_MS);
  const cast=r.events.find(e=>e.type==='SPELL_CAST'&&e.cardId===BLOOD_ARMY_ID)!;if(cast.type==='SPELL_CAST')expect(planSpellShowcase(getCardDef(BLOOD_ARMY_ID),cast,anchors,r.events)).toEqual([]);
 });
 it.each([[7,40],[0,14]])('rejects invalid full board or insufficient health',(occupied,hp)=>{
  const s=fixture('player',occupied,hp);expect(()=>dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'blood'})).toThrow();expect(s.players.player.hero.hp).toBe(hp);
 });
 it.each([[1280,720],[390,720],[720,390]])('draws finite geometry and real outcome labels at %sx%s',(w,h)=>{
  const labels:string[]=[];const ctx=new Proxy({}, {get:(_o,k)=>{if(k==='canvas')return {width:w,height:h};if(k==='createRadialGradient'||k==='createLinearGradient')return ()=>({addColorStop(){}});return (...a:unknown[])=>{if(a.some(x=>typeof x==='number'&&!Number.isFinite(x)))throw Error('nonfinite geometry');if(k==='fillText')labels.push(String(a[0]));}}}) as CanvasRenderingContext2D;
  for(const reduced of [true,false])for(const ms of [0,120,350,650,1300,2200,3200,4100])drawBloodArmy(ctx,{x:w/2,y:h/2},w*.8,{hero:{x:w/2,y:h*.9},hpPaid:14,refund:10,summons:[{at:{x:w*.25,y:h*.75},attack:2,health:2},{at:{x:w*.5,y:h*.75},attack:2,health:2}]},ms,w<560,reduced);
  expect(labels).toContain('BLOOD VAMPIRE ARMY');expect(labels).toContain('2 BLOOD AVATARS SUMMONED');expect(labels).toContain('−14 HP');expect(labels).toContain('+10 HP REFUND');
 });
});
