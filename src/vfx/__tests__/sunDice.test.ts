import {describe,expect,it} from 'vitest';
import {createCardPractice} from '@/engine/cardPractice';
import {getCardDef} from '@/engine/cardRegistry';
import {resolveEffects,placeMinionInSlot} from '@/engine/effects';
import {nextInt} from '@/engine/rng';
import type {GameEvent} from '@/engine/events';
import {sunDiceFrontFace,sunDicePips,drawSunDice,planSunDiceRoll,SUN_DICE_MS,SUN_DICE_LAND_MS,SUN_DICE_REDUCED_MS,type DieFace} from '../sunDice';
import {planSpellShowcase} from '../spellShowcase';
import {spellMotionLifetime} from '../spellMotion';
import {projectEventsForSeat} from '../../../server/projection';

const id='gbr-v2-red-135';
describe('Sun Dice authoritative cinematic roll',()=>{
  it.each([1,2,3,4,5,6])('publishes exactly the real face %i before resolving effects, for both PvP seats',face=>{
    const s=createCardPractice(id,17)!;
    const seeds=Array.from({length:200},(_,i)=>i);
    s.rngState=seeds.find(seed=>nextInt(seed,6).value+1===face)!;
    for(const side of ['player','ai'] as const){
      const p=s.players[side]; p.board.fill(null);
      p.deck=[{instanceId:side+'deck',cardId:'dawn_squire'}];
      p.hand=[{instanceId:side+'hand',cardId:'dawn_squire'}];
      p.hero.hp=30;p.hero.armor=0;s.clock.remainingMs[side]=360000;
      const m=placeMinionInSlot(s,side,getCardDef('dawn_squire'),side+'minion',0);
      m.health=m.maxHealth=12;m.attack=2;
    }
    const events:GameEvent[]=[];
    resolveEffects(s,'player',getCardDef(id),'dice',undefined,events);
    expect(events[0]).toMatchObject({type:'SUN_DICE_ROLLED',playerId:'player',cardId:id,instanceId:'dice',face});
    expect(events.filter(e=>e.type==='SUN_DICE_ROLLED')).toHaveLength(1);
    expect(projectEventsForSeat(events,'ai')[0]).toMatchObject({type:'SUN_DICE_ROLLED',playerId:'ai',face});
    const marker=events[0];
    if(marker.type!=='SUN_DICE_ROLLED')throw Error('Missing die result');
    const cue=planSunDiceRoll(marker,{x:400,y:500},{x:400,y:200},580);
    expect(cue).toMatchObject({cinematic:'sunDice',sunDiceFace:face,at:{x:400,y:350}});
    const cast={type:'SPELL_CAST' as const,id:'cast',instanceId:'dice',cardId:id,playerId:'player' as const};
    const anchors={board:(side:'player'|'ai')=>({x:400,y:side==='player'?500:200,width:580}),hero:()=>null,target:()=>null};
    expect(planSpellShowcase(getCardDef(id),cast,anchors)).toEqual([]);
    expect(planSpellShowcase(getCardDef(id),cast,anchors,[cast,...events])[0].sunDiceFace).toBe(face);
    expect(spellMotionLifetime(cue,false)).toBe(SUN_DICE_MS);
    expect(spellMotionLifetime(cue,true)).toBe(SUN_DICE_REDUCED_MS);
    expect(sunDicePips(face as DieFace)).toHaveLength(face);
    expect(sunDiceFrontFace(face as DieFace,SUN_DICE_LAND_MS)).toBe(face);

    for(const side of ['player','ai'] as const){
      const p=s.players[side];
      switch(face){
        case 1:expect(p.deck).toHaveLength(0);break;
        case 2:expect(p.hand[0].gbrRedExpiryTurn).toBe(s.turnNumber+4);break;
        case 3:expect(s.clock.remainingMs[side]).toBe(180000);break;
        case 4:expect(p.board[0]?.health).toBe(8);break;
        case 5:expect(p.board[0]?.attack).toBe(7);break;
        case 6:expect(p.hero.hp).toBe(24);break;
      }
    }
  });
  it('renders every face with finite coordinates on compact and desktop canvases, including reduced motion',()=>{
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
      for(const face of [1,2,3,4,5,6] as const)for(const age of [0,180,600,1100,1400,1800,2350]){
        drawSunDice(ctx,{x:w/2,y:h/2},w*.8,face,age,compact,false);
        drawSunDice(ctx,{x:w/2,y:h/2},w*.8,face,age,compact,true);
      }
      expect(draws).toBeGreaterThan(0);
    }
  });

});
