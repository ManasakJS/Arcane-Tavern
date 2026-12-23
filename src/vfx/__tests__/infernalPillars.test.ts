import {describe,expect,it} from 'vitest';
import {createCardPractice} from '@/engine/cardPractice';
import {getCardDef} from '@/engine/cardRegistry';
import {placeMinionInSlot} from '@/engine/effects';
import {dispatchAction} from '@/engine/reducer';
import type {GameEvent} from '@/engine/events';
import type {PlayerId} from '@/engine/types';
import {projectEventsForSeat} from '../../../server/projection';
import {drawInfernalPillar,planInfernalPillar,INFERNAL_PILLARS_ID,INFERNAL_PILLAR_MS,INFERNAL_PILLAR_REDUCED_MS} from '../infernalPillars';
import {planSpellShowcase,planResolvedSpellImpact} from '../spellShowcase';
import {spellMotionLifetime} from '../spellMotion';
const opposite=(side:PlayerId):PlayerId=>side==='player'?'ai':'player';
const anchors={slot:(side:PlayerId,i:number)=>({x:100+i*85,y:side==='player'?480:200}),board:(side:PlayerId)=>({x:355,y:side==='player'?480:200,width:595}),hero:()=>null,target:()=>null};
function setup(caster:PlayerId,filled:boolean){
 const s=createCardPractice(INFERNAL_PILLARS_ID,42)!;
 s.activePlayer=caster;s.clock.activeClockPlayer=caster;s.turnStep='MAIN_1';
 for(const side of ['player','ai'] as const){
  const p=s.players[side];p.board.fill(null);p.hand=[];p.field=null;p.hero.hp=40;p.maxManaPool.RED=p.manaPool.RED=30;
  if(filled)for(let i=0;i<7;i++){
    const m=placeMinionInSlot(s,side,getCardDef('dawn_squire'),side+'-'+i,i);
    m.health=m.maxHealth=m.baseHealth=30;m.armor=0;
  }
 }
 s.players[caster].hand=[{cardId:INFERNAL_PILLARS_ID,instanceId:'inferno'}];
 return s;
}
describe('Fourteen Infernal Pillars authoritative choreography',()=>{
 it.each([['player','red-own'],['player','red-enemy'],['ai','red-own'],['ai','red-enemy']] as const)('matches damage order and projection for %s / %s',(caster,castMode)=>{
  const first=castMode==='red-own'?caster:opposite(caster),second=opposite(first);
  const r=dispatchAction(setup(caster,true),{type:'PLAY_CARD',playerId:caster,instanceId:'inferno',castMode});
  const marks=r.events.filter(e=>e.type==='INFERNAL_PILLAR_ERUPTED');
  expect(marks).toHaveLength(14);
  expect(marks.map(e=>e.slotIndex)).toEqual([3,2,4,1,5,0,6,0,6,1,5,2,4,3]);
  expect(marks.map(e=>e.power)).toEqual([12,6,6,3,3,1,1,12,12,6,6,3,3,1]);
  expect(marks.map(e=>e.ownerId)).toEqual([...Array(7).fill(first),...Array(7).fill(second)]);
  expect(marks.map(e=>e.index)).toEqual(Array.from({length:14},(_,i)=>i));
  expect(marks.every(e=>e.playerId===caster&&e.instanceId==='inferno')).toBe(true);
  const hits=r.events.filter((e):e is Extract<GameEvent,{type:'DAMAGE_DEALT'}>=>e.type==='DAMAGE_DEALT'&&e.sourceCardId===INFERNAL_PILLARS_ID);
  expect(hits).toHaveLength(14);
  for(let i=0;i<14;i++){
   const m=marks[i]!,h=hits[i]!;
   expect(h.target).toEqual({kind:'MINION',instanceId:m.ownerId+'-'+m.slotIndex});
   expect(h.amount).toBe(m.power);
   expect(r.events.indexOf(m)).toBeLessThan(r.events.indexOf(h));
   expect(r.state.players[m.ownerId].board[m.slotIndex]?.health).toBe(30-m.power);
  }
  for(const side of ['player','ai'] as const)expect(r.state.players[side].hero.hp).toBe(40);
  const mirrored=projectEventsForSeat(r.events,'ai').filter(e=>e.type==='INFERNAL_PILLAR_ERUPTED');
  expect(mirrored).toEqual(marks.map(e=>({...e,playerId:opposite(e.playerId),ownerId:opposite(e.ownerId)})));
  const cast=r.events.find(e=>e.type==='SPELL_CAST'&&e.cardId===INFERNAL_PILLARS_ID);
  if(cast?.type!=='SPELL_CAST')throw Error('missing cast');
  expect(planSpellShowcase(getCardDef(INFERNAL_PILLARS_ID),cast,anchors,r.events)).toEqual([]);
  for(const event of [...marks,...mirrored]){
    const cue=planInfernalPillar(event,anchors)!;
    expect(cue.at).toEqual(anchors.slot(event.ownerId,event.slotIndex));
    expect(cue.pillarMark).toEqual({index:event.index,power:event.power});
    expect(spellMotionLifetime(cue,false)).toBe(INFERNAL_PILLAR_MS);
    expect(spellMotionLifetime(cue,true)).toBe(INFERNAL_PILLAR_REDUCED_MS);
  }
 });
 it('erupts in all 14 empty slots with no fake damage',()=>{
  const r=dispatchAction(setup('player',false),{type:'PLAY_CARD',playerId:'player',instanceId:'inferno',castMode:'red-enemy'});
  expect(r.events.filter(e=>e.type==='INFERNAL_PILLAR_ERUPTED')).toHaveLength(14);
  expect(r.events.some(e=>e.type==='DAMAGE_DEALT'&&e.sourceCardId===INFERNAL_PILLARS_ID)).toBe(false);
 });
 it('keeps the legacy damage cue for an old backend during rollout',()=>{
  const cue=planResolvedSpellImpact({type:'DAMAGE_DEALT',id:'legacy',sourcePlayerId:'player',sourceCardId:INFERNAL_PILLARS_ID,target:{kind:'MINION',instanceId:'creature'},amount:3,remainingHp:8},{x:1,y:2});
  expect(cue?.impact).toBe('sweep');
 });
 it.each([[1280,720,false],[390,720,true],[720,390,true]] as const)('draws finite slot-local graphics at %sx%s', (w,h,compact)=>{
  const labels:string[]=[];
  const ctx=new Proxy({}, {get:(_obj,k)=>{
   if(k==='canvas')return {width:w,height:h};
   if(k==='createLinearGradient'||k==='createRadialGradient')return ()=>({addColorStop(){}});
   return (...args:unknown[])=>{if(args.some(x=>typeof x==='number'&&!Number.isFinite(x)))throw Error('nonfinite geometry');if(k==='fillText')labels.push(String(args[0]));}
  }}) as CanvasRenderingContext2D;
  for(const reduced of [false,true])for(const t of [0,40,120,280,600,919])drawInfernalPillar(ctx,{x:w/2,y:h*.23},w/9,{index:13,power:12},t,compact,reduced);
  expect(labels).toContain('14/14');
 });
});
