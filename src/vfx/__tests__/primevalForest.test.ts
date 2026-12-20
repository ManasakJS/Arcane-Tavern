import { describe, expect, it } from 'vitest';
import { dispatchAction, getCardDef, type GameEvent, type TargetRef } from '@/engine';
import { buildLegacyCardScenario as createCardPractice } from '@/engine/__tests__/legacyCardScenario';
import { projectEventsForSeat } from '../../../server/projection';
import { PRIMEVAL_FOREST_ID } from '../primevalForest';
import { planSpellShowcase } from '../spellShowcase';
import { spellMotionLifetime } from '../spellMotion';

const card=getCardDef(PRIMEVAL_FOREST_ID);
const anchors={
  board:(s:'player'|'ai')=>({x:490,y:s==='player'?412:220,width:620}),
  hero:()=>null,
  target:(t:TargetRef)=>t.kind==='MINION'?{x:Number(t.instanceId.slice(1))*4,y:212}:null,
};
describe('Primeval Forest Blender bloom',()=>{
  it.each([false,true])('marks each actual status outcome once across both rows; mirror = %s',mirrored=>{
    const state=createCardPractice(card.id,5)!;
    const result=dispatchAction(state,{type:'PLAY_CARD',playerId:'player',instanceId:state.players.player.hand[0].instanceId});
    const events=mirrored?projectEventsForSeat(result.events,'ai'):result.events;
    const cast=events.find((e):e is Extract<GameEvent,{type:'SPELL_CAST'}>=>e.type==='SPELL_CAST')!;
    const outcomes=events.filter((e):e is Extract<GameEvent,{type:'STATUS_APPLIED'|'STATUS_TRIGGERED'}>=>
      (e.type==='STATUS_APPLIED'||e.type==='STATUS_TRIGGERED')&&e.status==='bleeding');
    expect(outcomes.map(e=>[e.type,e.amount])).toEqual([
      ['STATUS_TRIGGERED',2],['STATUS_APPLIED',3],['STATUS_TRIGGERED',2],['STATUS_APPLIED',3],
    ]);
    const [cue]=planSpellShowcase(card,cast,anchors,events);
    expect(cue).toMatchObject({cinematic:'primevalForest',at:{x:490,y:316},
      primevalMarks:outcomes.map(e=>({at:anchors.target(e.target),result:e.type==='STATUS_APPLIED'?'grown':'triggered'}))});
    expect(spellMotionLifetime(cue,false)).toBe(1910);
    expect(spellMotionLifetime(cue,true)).toBe(390);
    expect(result.state.players.player.hero.hp).toBe(state.players.player.hero.hp);
    expect(result.state.players.ai.hero.hp).toBe(state.players.ai.hero.hp);
  });
  it('does not show an impact for a prevented trigger or a hero event',()=>{
    const cast={type:'SPELL_CAST',id:'cast',instanceId:'spell',cardId:card.id,playerId:'player'} as const;
    const prevented={type:'STATUS_TRIGGERED',id:'a',playerId:'ai',target:{kind:'MINION',instanceId:'c5'},status:'bleeding',amount:0,remainingHp:9} as const;
    const hero={...prevented,id:'b',target:{kind:'HERO',playerId:'ai'}} as const;
    expect(planSpellShowcase(card,cast,anchors,[cast,prevented,hero])[0]?.primevalMarks)
      .toEqual([{at:{x:20,y:212},result:'warded'}]);
  });
});
