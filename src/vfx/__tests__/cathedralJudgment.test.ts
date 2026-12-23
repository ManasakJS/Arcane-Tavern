import {describe,it,expect} from 'vitest';
import {createCardPractice} from '@/engine/cardPractice';
import {getCardDef} from '@/engine/cardRegistry';
import {placeMinionInSlot} from '@/engine/effects';
import {dispatchAction} from '@/engine/reducer';
import {projectEventsForSeat,projectStateForSeat} from '../../../server/projection';
import type {GameEvent} from '@/engine/events';
import type {PlayerId} from '@/engine/types';
import {CATHEDRAL_JUDGMENT_ID,JUDGMENT_INTRO_MS,JUDGMENT_REDUCED_MS,judgmentFlight,judgmentLedger,isJudgmentHit,planCathedralJudgment,planJudgmentShot,drawCathedralJudgment,drawJudgmentShot} from '../cathedralJudgment';
import {planSpellShowcase} from '../spellShowcase';
import {spellMotionLifetime} from '../spellMotion';
const anchors={board:(side:PlayerId)=>({x:480,y:side==='player'?430:110,width:760}),hero:(_:PlayerId)=>null,target:()=>null};
const fixture=()=>{const s=createCardPractice(CATHEDRAL_JUDGMENT_ID,42)!;for(const p of Object.values(s.players)){p.board.fill(null);p.hand=[];p.field=null;p.deck=[];p.graveyard=[];}
 s.players.player.hand=[{cardId:CATHEDRAL_JUDGMENT_ID,instanceId:'cast'}];s.players.player.manaPool.WHITE=60;
 return s;};
describe('Purging Sins of the Sacred Cathedral',()=>{
 it('uses real damage/healing totals, per-side packets, armor and lethal stopping',()=>{
  const s=fixture(),p=s.players.player,q=s.players.ai;
  p.coreWhiteCardDamage=9;p.coreWhiteFriendlyHeal=4;q.coreWhiteCardDamage=12;q.coreWhiteFriendlyHeal=3;
  const a=placeMinionInSlot(s,'player',getCardDef('iron_golem'),'ally',1),b=placeMinionInSlot(s,'ai',getCardDef('iron_golem'),'foe',4);
  a.health=a.maxHealth=10;b.health=b.maxHealth=3;a.armor=1;b.armor=0;
  const excluded=placeMinionInSlot(s,'ai',getCardDef('iron_golem'),'dive',3);excluded.diveState={level:'ABYSSAL'};
  const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'cast'});
  const ledger=judgmentLedger(s,'player');expect(ledger).toEqual([{side:'player',damage:9,healed:4,net:5},{side:'ai',damage:12,healed:3,net:9}]);
  const hits=r.events.filter(isJudgmentHit);expect(hits.filter(e=>e.sourcePlayerId==='player')).toHaveLength(5);expect(hits.filter(e=>e.sourcePlayerId==='ai')).toHaveLength(3);
  expect(hits[0].armorAbsorbed).toBe(1);expect(hits[0].amount).toBe(0);expect(r.state.players.player.board[1]?.health).toBe(6);expect(r.state.players.ai.board[4]).toBeNull();
  expect(hits.every(e=>e.target.kind==='MINION'&&['ally','foe'].includes(e.target.instanceId))).toBe(true);
  const cast=r.events.find(e=>e.type==='SPELL_CAST');if(cast?.type!=='SPELL_CAST')throw Error('missing cast');
  const [cue]=planSpellShowcase(getCardDef(CATHEDRAL_JUDGMENT_ID),cast,{...anchors,judgmentLedger:ledger},r.events);
  expect(cue?.judgmentMark?.rows.map(x=>x.net)).toEqual([5,9]);expect(spellMotionLifetime(cue!,false)).toBe(JUDGMENT_INTRO_MS);expect(spellMotionLifetime(cue!,true)).toBe(JUDGMENT_REDUCED_MS);
  const mirrored=projectStateForSeat(s,'ai');expect(judgmentLedger(mirrored,'ai').map(x=>x.side)).toEqual(['ai','player']);
  const mirrors=projectEventsForSeat(r.events,'ai').filter(isJudgmentHit);expect(mirrors.map(e=>e.sourcePlayerId)).toEqual(hits.map(e=>e.sourcePlayerId==='ai'?'player':'ai'));
  expect(mirrors.map(e=>e.target)).toEqual(hits.map(e=>e.target));
 });
 it('zero net, empty or excluded targets and unrelated final triggers create no fake shots',()=>{
  const s=fixture();s.players.player.coreWhiteCardDamage=3;s.players.player.coreWhiteFriendlyHeal=10;s.players.ai.coreWhiteCardDamage=70;s.players.ai.coreWhiteFriendlyHeal=0;
  const m=placeMinionInSlot(s,'ai',getCardDef('iron_golem'),'deep',6);m.diveState={level:'DEEP'};
  const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'cast'});expect(r.events.filter(isJudgmentHit)).toEqual([]);
  expect(judgmentLedger(s,'player').map(x=>x.net)).toEqual([0,70]);expect(planCathedralJudgment('player',anchors,judgmentLedger(s,'player'))?.judgmentMark?.rows).toHaveLength(2);
  const other:GameEvent={id:'other',type:'DAMAGE_DEALT',sourcePlayerId:'player',sourceCardId:'other',target:{kind:'MINION',instanceId:'deep'},amount:1,remainingHp:1};
  expect(planJudgmentShot(other,{x:30,y:20},{x:50,y:90},10,0)).toBeNull();
  const exact={...other,sourceCardId:CATHEDRAL_JUDGMENT_ID};
  expect(planJudgmentShot(exact,null,{x:50,y:90},10,0)).toBeNull();
  expect(planJudgmentShot({...exact,amount:0},{x:30,y:20},{x:50,y:90},10,0)).toBeNull();
  const cue=planJudgmentShot(exact,{x:30,y:20},{x:50,y:90},10,0);
  expect(cue?.judgmentShot?.amount).toBe(1);expect(cue?.at).toEqual({x:30,y:20});
  expect(judgmentFlight(1)).toBe(390);expect(judgmentFlight(100)).toBe(105);
 });
 it('targets creatures created by a nested Final Trigger in the actual packet order',()=>{
  const s=fixture();s.players.player.coreWhiteCardDamage=0;s.players.player.coreWhiteFriendlyHeal=0;s.players.ai.coreWhiteCardDamage=20;s.players.ai.coreWhiteFriendlyHeal=0;
  const m=placeMinionInSlot(s,'ai',getCardDef('black-v2-054'),'summoner',0);m.health=m.maxHealth=1;m.armor=0;
  const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'cast'}),events=r.events;
  const summon=events.findIndex(e=>e.type==='MINION_SUMMONED'&&e.playerId==='ai');
  expect(summon).toBeGreaterThan(events.findIndex(isJudgmentHit));
  const summoned=events.slice(summon).flatMap(e=>e.type==='MINION_SUMMONED'?[e.instanceId]:[]);
  expect(events.slice(summon+1).some(e=>isJudgmentHit(e)&&e.target.kind==='MINION'&&summoned.includes(e.target.instanceId))).toBe(true);
 });
 it.each([[1280,720],[390,720],[720,390]] as const)('renders finite intro and actual packet at %sx%s',(w,h)=>{
  const labels:string[]=[];const ctx=new Proxy({}, {get:(_,k)=>{if(k==='canvas')return {width:w,height:h};if(k==='createRadialGradient'||k==='createLinearGradient')return ()=>({addColorStop(){}});if(k==='globalAlpha')return 1;return (...a:unknown[])=>{if(a.some(v=>typeof v==='number'&&!Number.isFinite(v)))throw Error('nonfinite');if(k==='fillText')labels.push(String(a[0]));};}}) as CanvasRenderingContext2D;
  const at={x:w/2,y:h/2};const rows=[{side:'player' as const,damage:19,healed:4,net:15,at:{x:w/2,y:h*.8}},{side:'ai' as const,damage:5,healed:8,net:0,at:{x:w/2,y:h*.2}}];
  for(const reduced of [true,false])for(const t of [0,100,250,500,900,1600,2100,2800,3150])drawCathedralJudgment(ctx,at,w*.8,{rows},t,w<560,reduced);
  for(const t of [0,110,239,240,360,599])drawJudgmentShot(ctx,at,{x:w*.8,y:h*.75},{flight:240,ordinal:0,amount:1,armor:0},t,w<560,false);
  expect(labels).toContain('YOU  •  19 − 4 = 15');
 });
});
