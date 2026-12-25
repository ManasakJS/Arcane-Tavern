import {describe,it,expect} from 'vitest';
import {createCardPractice} from '@/engine/cardPractice';
import {createMatch,dispatchAction} from '@/engine/reducer';
import {emitClockUpdated,gainResource} from '@/engine/effects';
import type {GameEvent} from '@/engine/events';
import type {PlayerId} from '@/engine/types';
import {projectEventsForSeat} from '../../../server/projection';
import {planMillionYearEntry,planMillionYearResult,millionYearSummary,drawMillionYear,millionYearDuration,JURASSIC_ID,AMBER_ID,type MillionYearMark} from '../millionYearVfx';
import {spellMotionLifetime} from '../spellMotion';
const marks=(e:GameEvent[])=>e.filter((v):v is Extract<GameEvent,{type:'MILLION_YEAR_RESOLVED'}>=>v.type==='MILLION_YEAR_RESOLVED');
const a={hero:(s:PlayerId)=>({x:480,y:s==='player'?510:30}),board:(s:PlayerId)=>({x:480,y:s==='player'?420:130,width:720}),deck:()=>({x:800,y:420}),graveyard:()=>({x:120,y:420}),field:()=>({x:850,y:420}),draw:(s:PlayerId)=>({x:480,y:s==='player'?530:10})};
function field(seed=30){const s=createCardPractice(JURASSIC_ID,seed)!;const p=s.players.player;p.hand=[{cardId:JURASSIC_ID,instanceId:'jurassic'}];p.board.fill(null);p.deck=[];p.graveyard=[];p.field=null;const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'jurassic'});const e=r.events.find(e=>e.type==='FIELD_PLAYED');if(e?.type!=='FIELD_PLAYED')throw Error('field not played');expect(planMillionYearEntry(e,a)?.millionYearMark?.mode).toBe('enter');return r.state;}
function tap(s:ReturnType<typeof field>){return dispatchAction(s,{type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'FIELD',instanceId:'jurassic',abilityId:'myr-FIELD'});}
describe('Million Year authoritative cinematic outcomes',()=>{
 it('actual game start announces only after both players finish mulligan, without a fake SpellCast',()=>{
 const cards=[AMBER_ID,...Array(39).fill('million-year-041')];const other=Array(40).fill('million-year-041');const m=createMatch({playerDeckId:'p',aiDeckId:'a',playerDeckCardIds:cards,aiDeckCardIds:other,seed:4,aiDifficulty:'normal'});
 expect(m.state.players.player.myrAmber).toBeTruthy();
 const x=dispatchAction(m.state,{type:'CONFIRM_MULLIGAN',playerId:'player',replaceInstanceIds:[]});expect(marks(x.events)).toHaveLength(0);
 const y=dispatchAction(x.state,{type:'CONFIRM_MULLIGAN',playerId:'ai',replaceInstanceIds:[]});expect(marks(y.events)).toMatchObject([{playerId:'player',cardId:AMBER_ID,mode:'start'}]);expect(y.events.some(e=>e.type==='SPELL_CAST')).toBe(false);
 expect(planMillionYearResult(marks(y.events)[0],a)?.millionYearMark?.mode).toBe('start');
 });
 it('clock and resource thresholds show exactly four shuffled cards with no private identities',()=>{
 const s=createCardPractice(AMBER_ID,30)!;s.players.player.deck=[];const events:GameEvent[]=[];s.clock.remainingMs.player-=125000;emitClockUpdated(s,events);gainResource(s,'player','GREEN',21,'test',events);expect(marks(events).map(e=>e.cards)).toEqual([2,2]);expect(s.players.player.deck).toHaveLength(4);expect(JSON.stringify(marks(projectEventsForSeat(events,'ai')))).not.toContain('million-year-042');
 });
 it('actual Ancient Amber bonus casts emit only actual egg or draw/buff outcomes',()=>{
 for(const [cardId,mode] of [['million-year-042','amber-eggs'],['million-year-043','amber-buff']] as const){
 const s=createCardPractice(AMBER_ID,30)!;s.players.player.hand=[{cardId,instanceId:'bonus'},{cardId:'million-year-034',instanceId:'private-hand'}];s.players.player.deck=[{cardId:'million-year-034',instanceId:'private-draw'}];s.players.player.manaPool.GREEN=s.players.player.manaPool.GRAY=20;
 const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'bonus'});const e=marks(r.events).find(e=>e.mode===mode)!;expect(e).toMatchObject({mode,cards:1,affected:mode==='amber-eggs'?1:2});expect(JSON.stringify(marks(projectEventsForSeat(r.events,'ai')))).not.toContain('private-');
 }
 });
 it('real field Tap pays time, adds one egg and shows actual accelerated count without leaking to rival',()=>{
 const s=field();s.players.player.resources.GREEN=0;s.players.player.graveyard=[];s.clock.remainingMs.player=200000;const r=tap(s);const e=marks(r.events)[0];expect(e).toMatchObject({mode:'field-time',cards:1,time:45,affected:1});expect(r.state.clock.remainingMs.player).toBe(155000);expect(marks(projectEventsForSeat(r.events,'ai'))[0]).not.toHaveProperty('affected');const cue=planMillionYearResult(e,a)!;expect(spellMotionLifetime(cue,false)).toBe(millionYearDuration(false));
 });
 it('real field resource branch counts only actual boosted cards',()=>{
 const s=field();s.clock.remainingMs.player=30000;s.players.player.resources.GREEN=6;s.players.player.hand=[{cardId:'million-year-034',instanceId:'private-creature'}];const r=tap(s);expect(marks(r.events)[0]).toMatchObject({mode:'field-hand',green:6,affected:1});expect(r.state.players.player.hand[0]).toMatchObject({handAttackBonus:1,handHealthBonus:1});expect(marks(projectEventsForSeat(r.events,'ai'))[0]).not.toHaveProperty('affected');
 });
 it('roll branches report actual die; six waits for real selection and does not reveal choice',()=>{
 let six=false;const seen=new Set<number>();for(let seed=1;seed<150&&seen.size<6;seed++){const s=field(seed);s.clock.remainingMs.player=30000;s.players.player.resources.GREEN=0;s.players.player.graveyard=Array.from({length:4},(_,i)=>({cardId:'million-year-041',instanceId:'grave'+i}));const r=tap(s),e=marks(r.events)[0];expect(e.mode).toBe('field-roll');expect(e.amber).toBe(4);seen.add(e.roll!);if(e.roll===6){expect(e).toMatchObject({cards:0,waitingChoice:true});const choice=r.state.pendingBoardKeepChoice!.myr!.options[0];const picked=dispatchAction(r.state,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:[choice]});expect(marks(picked.events)[0]).toMatchObject({mode:'field-choice',cards:1});expect(JSON.stringify(marks(projectEventsForSeat(picked.events,'ai')))).not.toContain(choice);six=true;}else expect(e.cards).toBe(1);}
 expect(six).toBe(true);expect(seen.size).toBe(6);
 });
 it('every outcome renders finite frames and readable result on desktop and mobile, including reduced motion',()=>{
 const modes:MillionYearMark['mode'][]=['enter','start','threshold','amber-eggs','amber-buff','field-time','field-hand','field-roll','field-choice'];
 for(const [w,h] of [[960,540],[390,720]]){const labels:string[]=[];const c=new Proxy({}, {get:(_,k)=>{if(k==='canvas')return{width:w,height:h};if(k==='createRadialGradient')return()=>({addColorStop(){}});if(k==='globalAlpha')return 1;return (...args:unknown[])=>{if(args.some(v=>typeof v==='number'&&!Number.isFinite(v)))throw Error('nonfinite');if(k==='fillText')labels.push(String(args[0]));};}}) as CanvasRenderingContext2D;
 for(const mode of modes){const p={x:w*.5,y:h*.5};const mark:MillionYearMark={mode,field:p,hero:p,deck:p,hand:p,graveyard:p,cards:2,affected:3,roll:6,waitingChoice:true,time:45,green:6,amber:4};for(const reduced of [true,false])for(const t of [300,900,1500,2100,3200,4100])drawMillionYear(c,p,w*.85,mark,t,w<500,reduced);for(const line of millionYearSummary(mark))expect(labels).toContain(line);}
 }
 });
});
