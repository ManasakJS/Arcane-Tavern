import {describe,expect,it} from 'vitest';
import {createCardPractice} from '@/engine/cardPractice';
import {getCardDef} from '@/engine/cardRegistry';
import {placeMinionInSlot,buffCreature} from '@/engine/effects';
import {dispatchAction} from '@/engine/reducer';
import {gbrRedCombatAllowed} from '@/engine/redGbr';
import {projectEventsForSeat} from '../../../server/projection';
import type {GameEvent} from '@/engine/events';
import type {GameState,PlayerId} from '@/engine/types';
import {planSpellShowcase} from '../spellShowcase';
import {spellMotionLifetime} from '../spellMotion';
import {drawSolarWall,drawSolarWallHit,planSolarWallPenalty,solarWallActive,SOLAR_WALL_ID,SOLAR_WALL_MS,SOLAR_WALL_REDUCED_MS,SOLAR_WALL_HIT_MS} from '../solarWall';

function setup(caster:PlayerId){
  const s=createCardPractice(SOLAR_WALL_ID,42)!;
  s.activePlayer=caster;s.clock.activeClockPlayer=caster;
  for(const side of ['player','ai'] as const){
    const p=s.players[side];p.board.fill(null);p.hand=[];p.field=null;p.hero.hp=40;
    p.manaPool.RED=p.maxManaPool.RED=30;
  }
  s.players[caster].hand=[{cardId:SOLAR_WALL_ID,instanceId:'wall'}];
  return s;
}
function add(s:GameState,side:PlayerId,slot:number,hp:number){
  const m=placeMinionInSlot(s,side,getCardDef('iron_golem'),side+'-'+slot,slot);
  m.health=m.maxHealth=hp;m.attack=9;m.armor=0;m.tapped=false;m.summoningSickness=false;
  return m;
}
const anchors={board:(side:PlayerId)=>({x:500,y:side==='player'?530:210,width:760}),hero:()=>null,target:()=>null};
describe('Solar Wall cinematic follows real state',()=>{
  it.each(['player','ai'] as const)('casts one centered wall in either PvP seat (%s), not immediate damage',caster=>{
    const s=setup(caster);add(s,'player',0,12);add(s,'ai',0,12);
    const r=dispatchAction(s,{type:'PLAY_CARD',playerId:caster,instanceId:'wall'});
    const cast=r.events.find(e=>e.type==='SPELL_CAST'&&e.cardId===SOLAR_WALL_ID);
    if(cast?.type!=='SPELL_CAST')throw Error('Missing spell cast');
    expect(r.state.gbrRedSolarWallUntil).toBe(s.turnNumber+2);
    expect(r.state.players.player.board[0]?.health).toBe(12);
    expect(r.state.players.ai.board[0]?.health).toBe(12);
    expect(r.events.some(e=>e.type==='DAMAGE_DEALT'||e.type==='MINION_BUFFED')).toBe(false);
    const cue=planSpellShowcase(getCardDef(SOLAR_WALL_ID),cast,anchors,r.events);
    expect(cue).toHaveLength(1);expect(cue[0]).toMatchObject({cinematic:'solarWall',at:{x:500,y:370},width:760,cardId:SOLAR_WALL_ID});
    expect(cue[0].impact).toBeUndefined();
    expect(spellMotionLifetime(cue[0],false)).toBe(SOLAR_WALL_MS);
    expect(spellMotionLifetime(cue[0],true)).toBe(SOLAR_WALL_REDUCED_MS);
    for(let i=0;i<3;i++)expect(solarWallActive({...r.state,turnNumber:s.turnNumber+i})).toBe(true);
    expect(solarWallActive({...r.state,turnNumber:s.turnNumber+3})).toBe(false);
    expect(solarWallActive({...r.state,phase:'GAME_OVER'})).toBe(false);
  });
  it.each(['player','ai'] as const)('tags actual attacker and blocker penalties for %s and mirrors them',side=>{
    const s=dispatchAction(setup(side),{type:'PLAY_CARD',playerId:side,instanceId:'wall'}).state;
    const foe=side==='player'?'ai':'player';
    s.turnStep='DECLARE_ATTACKERS';s.clock.activeClockPlayer=side;
    const strong=add(s,side,0,20),weak=add(s,side,1,4);
    const block=add(s,foe,0,20),weakBlock=add(s,foe,1,4);
    s.combat={attackingPlayer:side,defendingPlayer:foe,attackers:[],blockers:{},blockedSnapshot:{},priorityPlayer:side,tricksPassedBy:[]};
    const a=dispatchAction(s,{type:'CONFIRM_ATTACKERS',playerId:side,attackerInstanceIds:[strong.instanceId,weak.instanceId]});
    expect(a.events).toContainEqual(expect.objectContaining({type:'MINION_BUFFED',playerId:side,targetInstanceId:strong.instanceId,attackDelta:-4,healthDelta:-4,solarWall:{canceled:false}}));
    expect(a.events).toContainEqual(expect.objectContaining({type:'MINION_BUFFED',targetInstanceId:weak.instanceId,attackDelta:-4,healthDelta:-3,newHealth:1,solarWall:{canceled:true}}));
    expect(a.state.players[side].board[1]?.tapped).toBe(false);
    expect(a.state.combat?.attackers).not.toContain(weak.instanceId);
    const b=dispatchAction(a.state,{type:'CONFIRM_BLOCKERS',playerId:foe,assignments:{[strong.instanceId]:[block.instanceId,weakBlock.instanceId]}});
    expect(b.events).toContainEqual(expect.objectContaining({type:'MINION_BUFFED',playerId:foe,targetInstanceId:block.instanceId,healthDelta:-4,solarWall:{canceled:false}}));
    expect(b.events).toContainEqual(expect.objectContaining({type:'MINION_BUFFED',playerId:foe,targetInstanceId:weakBlock.instanceId,healthDelta:-3,newHealth:1,solarWall:{canceled:true}}));
    const mirrored=projectEventsForSeat(b.events,'ai');
    expect(mirrored).toContainEqual(expect.objectContaining({type:'MINION_BUFFED',playerId:foe==='ai'?'player':'ai',targetInstanceId:weakBlock.instanceId,solarWall:{canceled:true}}));
    const event=b.events.find(e=>e.type==='MINION_BUFFED'&&e.targetInstanceId===weakBlock.instanceId);
    if(event?.type!=='MINION_BUFFED'||!event.solarWall)throw Error('Missing real penalty');
    const cue=planSolarWallPenalty({x:420,y:300},{attackDelta:event.attackDelta,healthDelta:event.healthDelta,canceled:event.solarWall.canceled},{x:500,y:370});
    expect(cue).toMatchObject({cinematic:'solarWallHit',solarWallPenalty:{attackDelta:-4,healthDelta:-3,canceled:true}});
    expect(spellMotionLifetime(cue,false)).toBe(SOLAR_WALL_HIT_MS);
  });
  it('never tags unrelated stat changes; expires exactly at the end of the third turn',()=>{
    const s=dispatchAction(setup('player'),{type:'PLAY_CARD',playerId:'player',instanceId:'wall'}).state;
    const m=add(s,'ai',0,20),events:GameEvent[]=[];
    buffCreature(s,m,-4,-4,false,undefined,events);
    expect(events[0]).not.toHaveProperty('solarWall');
    s.turnNumber=s.gbrRedSolarWallUntil!+1;
    expect(gbrRedCombatAllowed(s,m,events)).toBe(true);
    expect(events).toHaveLength(1);
    expect(m.health).toBe(16);
  });
  it.each([[1280,720,false],[390,720,true],[720,390,true]] as const)('renders finite geometry and localized text at %sx%s', (w,h,compact)=>{
    const labels:string[]=[];let calls=0;
    const ctx=new Proxy({}, {get:(_target,k)=>{
      if(k==='canvas')return {clientWidth:w,clientHeight:h};
      if(k==='createRadialGradient'||k==='createLinearGradient')return ()=>({addColorStop(){}});
      return (...args:unknown[])=>{
        if(args.some(v=>typeof v==='number'&&!Number.isFinite(v)))throw Error('Nonfinite canvas geometry');
        if(k==='fill'||k==='stroke')calls++;
        if(k==='fillText')labels.push(String(args[0]));
      };
    }}) as CanvasRenderingContext2D;
    for(const t of [0,200,635,1000,1800,2600]){
      drawSolarWall(ctx,{x:w/2,y:h/2},w*.84,t,compact,false);
      drawSolarWall(ctx,{x:w/2,y:h/2},w*.84,t,compact,true);
    }
    drawSolarWallHit(ctx,{x:w/2,y:h/2},{x:w/2,y:h*.4},{attackDelta:-4,healthDelta:-3,canceled:true},400,compact,false);
    expect(calls).toBeGreaterThan(10);
    expect(labels.some(l=>l.includes('−4/−4'))).toBe(true);
    expect(labels).toContain('-4/-3');
  });
});
