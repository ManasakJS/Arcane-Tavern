import { describe, expect, it } from 'vitest';
import { getCardDef,dispatchAction,type GameEvent,type TargetRef } from '@/engine';
import { buildCardScenario,createCardPractice } from '@/engine/cardPractice';
import { projectEventsForSeat } from '../../../server/projection';
import { planSpellShowcase } from '../spellShowcase';
import { spellMotionLifetime } from '../spellMotion';
import { TIME_FIELD_ID, isTimeFieldPhase, planTimeFieldImpact } from '../timeField';

const card=getCardDef(TIME_FIELD_ID);
const target=(ref:TargetRef)=>ref.kind==='MINION'?{x:Number(ref.instanceId.slice(1))*5,y:255}:null;
const anchors={target,hero:()=>null,board:(s:'player'|'ai')=>({x:400,y:s==='player'?420:210,width:570})};
describe('Out of Time Battlefield',()=>{
  it.each([false,true])('opens only on both choices, keeps chosen cards unmarked and preserves return (mirror %s)',mirror=>{
    expect(createCardPractice(card.id,12)).toBeNull(); // retired; historical replay rendering remains supported
    const state=buildCardScenario(card,12);
    const played=dispatchAction(state,{type:'PLAY_CARD',playerId:'player',instanceId:state.players.player.hand[0].instanceId});
    const cast=played.events.find((e):e is Extract<GameEvent,{type:'SPELL_CAST'}>=>e.type==='SPELL_CAST')!;
    expect(planSpellShowcase(card,cast,anchors,played.events)).toEqual([]);
    const keep=(s:'player'|'ai')=>state.players[s].board.flatMap(m=>m?[m.instanceId]:[]).slice(0,2);
    const first=dispatchAction(played.state,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:keep('player')});
    expect(planTimeFieldImpact(first.events,anchors)).toBeUndefined();
    const last=dispatchAction(first.state,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:keep('ai')});
    const batch=mirror?projectEventsForSeat(last.events,'ai'):last.events;
    const phases=batch.filter(isTimeFieldPhase);
    expect(phases).toHaveLength(4);
    expect(phases.every(e=>![...keep('player'),...keep('ai')].includes(e.instanceId))).toBe(true);
    const cue=planTimeFieldImpact(batch,anchors)!;
    expect(cue).toMatchObject({cinematic:'timeField',at:{x:400,y:315},
      timeMarks:phases.map(e=>target({kind:'MINION',instanceId:e.instanceId}))});
    expect(spellMotionLifetime(cue,true)).toBe(390);
    expect(last.state.players.player.phasedOut).toHaveLength(2);
    expect(last.state.players.ai.phasedOut).toHaveLength(2);
    last.state.turnStep='MAIN_2';
    const next=dispatchAction(last.state,{type:'END_TURN',playerId:'player'});
    expect(next.events.filter(e=>e.type==='CREATURE_PHASED_IN')).toHaveLength(2);
    expect(next.events.some(e=>e.type==='BATTLECRY_TRIGGERED'||e.type==='MINION_SUMMONED')).toBe(false);
    expect(planTimeFieldImpact(next.events,anchors)).toBeUndefined();
  });
  it('ignores every unrelated phase-out',()=>{
    expect(planTimeFieldImpact([{type:'CREATURE_PHASED_OUT',id:'x',ownerId:'ai',instanceId:'c1',cardId:'ember_goblin',turns:1}],anchors)).toBeUndefined();
  });
});
