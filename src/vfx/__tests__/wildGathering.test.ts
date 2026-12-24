import {describe,it,expect} from 'vitest';
import {createCardPractice} from '@/engine/cardPractice';
import {getCardDef} from '@/engine/cardRegistry';
import {dispatchAction} from '@/engine/reducer';
import {projectEventsForSeat} from '../../../server/projection';
import {planSpellShowcase} from '../spellShowcase';
import {spellMotionLifetime} from '../spellMotion';
import {WILD_GATHERING_ID,WILD_GATHERING_MS,WILD_GATHERING_REDUCED_MS,gatheringTiers,drawWildGathering} from '../wildGathering';
import type {PlayerId} from '@/engine/types';
const anchors={board:(s:PlayerId)=>({x:480,y:s==='player'?480:180,width:700}),hero:(s:PlayerId)=>({x:480,y:s==='player'?620:80}),deck:(s:PlayerId)=>({x:850,y:s==='player'?550:100}),target:()=>null};
describe('Mount of the Wild Gathering',()=>{
 it('represents precisely the real shuffle count without revealing identities, then actual draw events follow',()=>{
  const s=createCardPractice(WILD_GATHERING_ID,42)!;
  const p=s.players.player;p.deck=[];p.hand=p.hand.filter(c=>c.cardId===WILD_GATHERING_ID);
  const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:p.hand[0]!.instanceId});
  const all=[...r.state.players.player.deck,...r.state.players.player.hand];
  expect(all).toHaveLength(12);
  expect(gatheringTiers().sort()).toEqual(all.map(c=>getCardDef(c.cardId).rarity).sort());
  expect(r.events.filter(e=>e.type==='CARD_DRAWN')).toHaveLength(3);
  const cast=r.events.find(e=>e.type==='SPELL_CAST')!;
  expect(cast.type).toBe('SPELL_CAST');
  const cue=planSpellShowcase(getCardDef(WILD_GATHERING_ID),cast,anchors,r.events)[0]!;
  expect(cue).toMatchObject({cinematic:'wildGathering',wildGathering:{tiers:gatheringTiers(),destination:anchors.deck('player')}});
  expect(spellMotionLifetime(cue,false)).toBe(WILD_GATHERING_MS);
  expect(spellMotionLifetime(cue,true)).toBe(WILD_GATHERING_REDUCED_MS);
  const projected=projectEventsForSeat(r.events,'ai'),mirror=projected.find(e=>e.type==='SPELL_CAST')!;
  const opp=planSpellShowcase(getCardDef(WILD_GATHERING_ID),mirror,anchors,projected)[0]!;
  expect(opp.wildGathering).toEqual({tiers:gatheringTiers(),destination:anchors.deck('ai')});
  expect(projected.filter(e=>e.type==='CARD_DRAWN').every(e=>e.cardId==='hidden_card')).toBe(true);
 });
 it.each([[1280,720],[390,720],[720,390]] as const)('renders finite geometry with all twelve shown at %sx%s',(w,h)=>{
  const labels:string[]=[];let transformations=0;const ctx=new Proxy({}, {get:(_,k)=>{
   if(k==='canvas')return {width:w,height:h};
   if(k==='createRadialGradient'||k==='createLinearGradient')return ()=>({addColorStop(){}});
   if(k==='globalAlpha')return 1;
   return (...a:unknown[])=>{if(a.some(v=>typeof v==='number'&&!Number.isFinite(v)))throw Error('nonfinite');if(k==='fillText')labels.push(String(a[0]));if(k==='translate'||k==='rotate'||k==='scale')transformations++;};
  }}) as CanvasRenderingContext2D;
  const mark={destination:{x:w*.88,y:h*.76},tiers:gatheringTiers()};
  for(const t of [0,180,480,900,1450,2100,2850,3200])drawWildGathering(ctx,{x:w/2,y:h/2},w*.8,mark,t,w<560,false);
  expect(labels.some(x=>x.includes('12/12'))).toBe(true);
  expect(transformations).toBeGreaterThan(0);
  transformations=0;labels.length=0;
  drawWildGathering(ctx,{x:w/2,y:h/2},w*.8,mark,340,w<560,true);
  expect(labels.some(x=>x.includes('12/12'))).toBe(true);
  expect(transformations).toBe(0);
 });
});
