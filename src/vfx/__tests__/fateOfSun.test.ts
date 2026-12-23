import {describe,expect,it} from 'vitest';
import {createCardPractice} from '@/engine/cardPractice';
import {getCardDef} from '@/engine/cardRegistry';
import {placeMinionInSlot} from '@/engine/effects';
import {dispatchAction} from '@/engine/reducer';
import {nextInt} from '@/engine/rng';
import {projectEventsForSeat,projectStateForSeat} from '../../../server/projection';
import {drawFateSun,planFateSun,visibleFateFace,fateGuessResults,FATE_SUN_MS,FATE_SUN_LAND_MS,FATE_SUN_REDUCED_MS} from '../fateOfSun';
import {planSpellShowcase} from '../spellShowcase';
import {spellMotionLifetime} from '../spellMotion';
import type {PlayerId} from '@/engine/types';

const id='gbr-v2-red-134';
const choices=['heads','tails'] as const;
const sides=['player','ai'] as const;
const opposite=(s:PlayerId):PlayerId=>s==='player'?'ai':'player';
const cases=sides.flatMap(caster=>choices.flatMap(first=>choices.flatMap(second=>choices.map(result=>({caster,first,second,result})))));

describe('Fate of the Sun authoritative coin flip',()=>{
  it.each(cases)('reveals both locked guesses $caster $first / $second, result $result, before damage',({caster,first,second,result})=>{
    let s=createCardPractice(id,17)!;
    const foe=opposite(caster);
    s.activePlayer=caster;s.clock.activeClockPlayer=caster;
    for(const side of sides){
      const p=s.players[side];p.board.fill(null);
      p.hand=side===caster?[{cardId:id,instanceId:'coin'}]:[];
      p.manaPool.RED=p.maxManaPool.RED=30;
      const m=placeMinionInSlot(s,side,getCardDef('dawn_squire'),side+'-m',0);
      m.health=m.maxHealth=30;m.armor=0;
    }
    let r=dispatchAction(s,{type:'PLAY_CARD',playerId:caster,instanceId:'coin'});
    expect(r.state.pendingBoardKeepChoice?.playerId).toBe(caster);
    expect(r.events.some(e=>e.type==='FATE_SUN_RESOLVED')).toBe(false);
    r=dispatchAction(r.state,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:caster,instanceIds:['gbr-'+first]});
    expect(r.state.pendingBoardKeepChoice?.playerId).toBe(foe);
    expect(r.events.some(e=>e.type==='FATE_SUN_RESOLVED'||e.type==='DAMAGE_DEALT')).toBe(false);
    for(const seat of sides)expect(projectStateForSeat(r.state,seat).pendingBoardKeepChoice?.damage).toBeUndefined();
    const seed=Array.from({length:30},(_,i)=>i).find(i=>nextInt(i,2).value===(result==='heads'?0:1))!;
    r.state.rngState=seed;
    r=dispatchAction(r.state,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:foe,instanceIds:['gbr-'+second]});
    const revealed=r.events.find(e=>e.type==='FATE_SUN_RESOLVED');
    expect(revealed).toMatchObject({playerId:caster,instanceId:'coin',cardId:id,result,guesses:{[caster]:first,[foe]:second}});
    expect(r.events.filter(e=>e.type==='FATE_SUN_RESOLVED')).toHaveLength(1);
    expect(r.events.indexOf(revealed!)).toBeLessThan(r.events.findIndex(e=>e.type==='DAMAGE_DEALT'));
    if(revealed?.type!=='FATE_SUN_RESOLVED')throw Error('Missing real coin result');
    const cue=planFateSun(revealed,{x:400,y:500},{x:400,y:200},580);
    expect(cue).toMatchObject({cinematic:'fateSun',fateCoin:{result,guesses:revealed.guesses},at:{x:400,y:350}});
    const cast={type:'SPELL_CAST' as const,id:'cast',instanceId:'coin',cardId:id,playerId:caster};
    const anchors={board:(side:PlayerId)=>({x:400,y:side==='player'?500:200,width:580}),hero:()=>null,target:()=>null};
    expect(planSpellShowcase(getCardDef(id),cast,anchors)).toEqual([]);
    expect(planSpellShowcase(getCardDef(id),cast,anchors,r.events)[0].fateCoin).toEqual(cue.fateCoin);
    expect(spellMotionLifetime(cue,false)).toBe(FATE_SUN_MS);
    expect(spellMotionLifetime(cue,true)).toBe(FATE_SUN_REDUCED_MS);
    expect(visibleFateFace(result,FATE_SUN_LAND_MS)).toBe(result);

    const mirror=projectEventsForSeat(r.events,'ai').find(e=>e.type==='FATE_SUN_RESOLVED');
    expect(mirror).toMatchObject({playerId:foe,result,guesses:{player:caster==='ai'?first:second,ai:caster==='player'?first:second}});
    const targets=[first===result?foe:caster,second===result?caster:foe];
    for(const side of sides)expect(r.state.players[side].board[0]?.health).toBe(30-targets.filter(x=>x===side).length*9);
    expect(fateGuessResults(revealed).find(g=>g.side===caster)?.target).toBe(targets[0]);
    expect(fateGuessResults(revealed).find(g=>g.side===foe)?.target).toBe(targets[1]);

  });
  it('renders each possible outcome at desktop and compact sizes without invalid geometry',()=>{
    for(const [w,h,compact] of [[1280,720,false],[390,720,true]] as const){
      let draws=0;
      const ctx=new Proxy({}, {get:(_target,k)=>{
        if(k==='canvas')return {clientWidth:w,clientHeight:h};
        if(k==='createRadialGradient'||k==='createLinearGradient')return ()=>({addColorStop(){}});
        return (...args:unknown[])=>{
          if(args.some(v=>typeof v==='number'&&!Number.isFinite(v)))throw Error('Nonfinite canvas geometry');
          if(k==='fill'||k==='stroke')draws++;
        };
      }}) as CanvasRenderingContext2D;
      for(const result of choices)for(const player of choices)for(const ai of choices)for(const elapsed of [0,200,700,1400,1700,2700]){
        drawFateSun(ctx,{x:w/2,y:h/2},w*.8,{result,guesses:{player,ai}},elapsed,compact,false);
        drawFateSun(ctx,{x:w/2,y:h/2},w*.8,{result,guesses:{player,ai}},elapsed,compact,true);
      }
      expect(draws).toBeGreaterThan(0);
    }
  });

});
