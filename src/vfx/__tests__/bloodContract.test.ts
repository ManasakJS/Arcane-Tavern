import {describe,it,expect} from 'vitest';
import {createMatch,dispatchAction} from '@/engine/reducer';
import {buildCardScenario} from '@/engine/cardPractice';
import {getCardDef} from '@/engine/cardRegistry';
import {placeMinionInSlot} from '@/engine/effects';
import {recordManorBloodLoss,BLOOD_CONTRACT} from '@/engine/manorBloodContract';
import type {GameEvent} from '@/engine/events';
import type {PlayerId,TargetRef} from '@/engine/types';
import {projectStateForSeat,projectEventsForSeat} from '../../../server/projection';
import {contractOpeningOwners,contractMarkAmount,planContractGain,planContractUse,drawContractOpening,drawContractPulse} from '../bloodContract';
const anchors={hero:(s:PlayerId)=>({x:400,y:s==='player'?550:65}),target:(t:TargetRef)=>t.kind==='HERO'?{x:400,y:t.playerId==='player'?550:65}:{x:300,y:180}};
describe('Blood contract animated actual public contract and resource events',()=>{
 it('uses contract flags only, removes actual starting card, mirrors both seats; not a spell cast',()=>{
  const r=createMatch({playerDeckId:'black_deck',aiDeckId:'green_deck',aiDifficulty:'normal',seed:8,playerDeckCardIds:[BLOOD_CONTRACT,...Array(39).fill('ccr-black-042')]});
  expect(contractOpeningOwners(r.state)).toEqual(['player']);
  expect(contractOpeningOwners(projectStateForSeat(r.state,'ai'))).toEqual(['ai']);
  expect(r.events.some(e=>e.type==='SPELL_CAST'&&e.cardId===BLOOD_CONTRACT)).toBe(false);
  expect([...r.state.players.player.hand,...r.state.players.player.deck].some(c=>c.cardId===BLOOD_CONTRACT)).toBe(false);
  expect(r.state.players.player.resources.BLACK).toBe(0);
  r.state.phase='PLAYING';expect(contractOpeningOwners(r.state)).toEqual([]);
  expect(contractOpeningOwners(r.state,BLOOD_CONTRACT)).toEqual(['player']);
 });
 it('both contract holders are included without relying on private card data',()=>{
  const r=createMatch({playerDeckId:'black_deck',aiDeckId:'black_deck',aiDifficulty:'normal',seed:8,playerDeckCardIds:[BLOOD_CONTRACT,...Array(39).fill('ccr-black-042')],aiDeckCardIds:[BLOOD_CONTRACT,...Array(39).fill('ccr-black-042')]});
  expect(contractOpeningOwners(r.state)).toEqual(['player','ai']);
 });
 it('shows only actual gains from contract, including cap',()=>{
  const s=buildCardScenario(getCardDef(BLOOD_CONTRACT),42);s.players.player.manorBloodContract=true;s.players.player.resources.BLACK=0;
  const es:GameEvent[]=[];recordManorBloodLoss(s,'player',8,es);recordManorBloodLoss(s,'player',4,es);
  const e=es.find(x=>x.type==='RESOURCE_GAINED');if(e?.type!=='RESOURCE_GAINED')throw Error('missing gain');
  expect(es).toHaveLength(1);expect(planContractGain(e,anchors)?.contractMark).toMatchObject({amount:4,mode:'gain'});
  const mirrored=projectEventsForSeat(es,'ai')[0]!;if(mirrored.type!=='RESOURCE_GAINED')throw Error('mirror lost event');
  expect(planContractGain(mirrored,anchors)?.contractMark?.from).toEqual(anchors.hero('ai'));
  expect(planContractGain({...e,sourceCardId:'other'},anchors)).toBeNull();
 });
 it('uses actual applied Blood Mark from resource use and not generic Black resource',()=>{
  const s=buildCardScenario(getCardDef(BLOOD_CONTRACT),42);s.activePlayer='player';s.turnStep='MAIN_1';s.players.player.manorBloodContract=true;s.players.player.resources.BLACK=4;s.players.ai.board.fill(null);
  placeMinionInSlot(s,'ai',getCardDef('dawn_squire'),'foe',3);
  const r=dispatchAction(s,{type:'USE_GRAVEYARD_RESOURCE',playerId:'player',color:'BLACK',target:{kind:'MINION',instanceId:'foe'}});
  const e=r.events.find(x=>x.type==='RESOURCE_USED');if(e?.type!=='RESOURCE_USED')throw Error('missing resource');
  const actual=contractMarkAmount(e,s,r.events);expect(actual).toBe(1);expect(planContractUse(e,anchors,actual!)?.contractMark).toMatchObject({mode:'mark',amount:2,applied:1});
  expect(contractMarkAmount(e,s,[e])).toBe(0);
  s.players.player.manorBloodContract=undefined;expect(contractMarkAmount(e,s,r.events)).toBeNull();
 });
 it.each([[1280,720],[390,720],[720,390]])('renders opening and pulse finite at %sx%s',(w,h)=>{
  const labels:string[]=[];const ctx=new Proxy({}, {get:(_o,k)=>{if(k==='canvas')return {width:w,height:h};if(k==='createRadialGradient'||k==='createLinearGradient')return ()=>({addColorStop(){}});return (...a:unknown[])=>{if(a.some(x=>typeof x==='number'&&!Number.isFinite(x)))throw Error('nonfinite geometry');if(k==='fillText')labels.push(String(a[0]));}}}) as CanvasRenderingContext2D;
  for(const reduced of [true,false])for(const ms of [0,100,350,650,1300,2200,3200,4000])drawContractOpening(ctx,w,h,['player'],ms,reduced);
  for(const reduced of [true,false])for(const ms of [0,140,350,650]){drawContractPulse(ctx,{mode:'gain',from:{x:w*.5,y:h*.8},to:{x:w*.5,y:h*.8},amount:2,applied:0},ms,w<560,reduced);drawContractPulse(ctx,{mode:'mark',from:{x:w*.5,y:h*.8},to:{x:w*.7,y:h*.2},amount:2,applied:1},ms,w<560,reduced);}
  expect(labels).toContain('BLOOD CONTRACT');expect(labels).toContain('CORPSES → BLOOD');expect(labels).toContain('+2 BLOOD');expect(labels).toContain('BLOOD MARK +1');
 });
});
