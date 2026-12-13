import { describe, expect, it } from 'vitest';
import { dispatchAction, getCardDef, type GameEvent, type TargetRef } from '@/engine';
import { createCardPractice } from '@/engine/cardPractice';
import { projectEventsForSeat } from '../../../server/projection';
import { ARCANE_SPHERE_ID } from '../arcaneSphere';
import { spellMotionLifetime } from '../spellMotion';
import { planSpellShowcase } from '../spellShowcase';

const card=getCardDef(ARCANE_SPHERE_ID);
const positions={
  board:(side:'player'|'ai')=>({x:500,y:side==='player'?410:220,width:640}),
  hero:()=>null,
  target:(t:TargetRef)=>t.kind==='MINION'?{x:Number(t.instanceId.slice(1))*4,y:300}:null,
};
describe('Arcane Sphere cinematic',()=>{
  it.each([false,true])('scales with actual mana paid and tracks both rows; mirror = %s', mirrored=>{
    const before=createCardPractice(ARCANE_SPHERE_ID,10)!;
    const instanceId=before.players.player.hand[0].instanceId;
    const result=dispatchAction(before,{type:'PLAY_CARD',playerId:'player',instanceId,xValue:20});
    const events=mirrored?projectEventsForSeat(result.events,'ai'):result.events;
    const cast=events.find((e):e is Extract<GameEvent,{type:'SPELL_CAST'}>=>e.type==='SPELL_CAST')!;
    const hits=events.filter((e):e is Extract<GameEvent,{type:'DAMAGE_DEALT'}>=>e.type==='DAMAGE_DEALT');
    expect(hits).toHaveLength(4);
    expect(hits.every(h=>h.target.kind==='MINION'&&h.amount===10)).toBe(true);
    expect(result.state.players.player.hero.hp).toBe(before.players.player.hero.hp);
    expect(result.state.players.ai.hero.hp).toBe(before.players.ai.hero.hp);
    const [cue]=planSpellShowcase(card,cast,positions,events);
    expect(cue).toMatchObject({cinematic:'arcaneSphere',at:{x:500,y:315},sphereMana:20,
      sphereHits:hits.map(h=>({at:positions.target(h.target),guarded:false}))});
    expect(spellMotionLifetime(cue,false)).toBe(1785);
    expect(spellMotionLifetime(cue,true)).toBe(390);
  });
  it('keeps the charge visual but no target markers when 1 mana deals no damage',()=>{
    const before=createCardPractice(ARCANE_SPHERE_ID,42)!;
    before.players.player.manaPool.BLUE=1;
    const result=dispatchAction(before,{type:'PLAY_CARD',playerId:'player',instanceId:before.players.player.hand[0].instanceId,xValue:1});
    const cast=result.events.find((e):e is Extract<GameEvent,{type:'SPELL_CAST'}>=>e.type==='SPELL_CAST')!;
    expect(planSpellShowcase(card,cast,positions,result.events)[0]).toMatchObject({sphereMana:1,sphereHits:[]});
  });
});
