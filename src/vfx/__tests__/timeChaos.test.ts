import { describe, expect, it } from 'vitest';
import { dispatchAction, getCardDef, type GameEvent, type TargetRef } from '@/engine';
import { createCardPractice } from '@/engine/cardPractice';
import { projectEventsForSeat } from '../../../server/projection';
import { planSpellShowcase } from '../spellShowcase';
import { spellMotionLifetime } from '../spellMotion';
import { TIME_CHAOS_ID } from '../timeChaos';

const card=getCardDef(TIME_CHAOS_ID);
const target=(r:TargetRef)=>r.kind==='MINION'?{x:Number(r.instanceId.slice(1))*4,y:214}:null;
const graveyard=(s:'player'|'ai')=>({x:s==='ai'?714:76,y:382});
const anchors={board:(s:'player'|'ai')=>({x:410,y:s==='ai'?205:385,width:560}),
  hero:()=>null, target, graveyard};
describe('Great Temporal Chaos imagery',()=>{
  it.each([false,true])('mirrors only actual removals and does not mark eligible survivors (mirror %s)',mirror=>{
    const s=createCardPractice(card.id,17)!;
    const {state,events}=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:s.players.player.hand[0].instanceId});
    const batch=mirror?projectEventsForSeat(events,'ai'):events;
    const e=batch.find((e):e is Extract<GameEvent,{type:'SPELL_CAST'}>=>e.type==='SPELL_CAST')!;
    const marker=batch.find((e):e is Extract<GameEvent,{type:'TEMPORAL_CHAOS_RESOLVED'}>=>e.type==='TEMPORAL_CHAOS_RESOLVED')!;
    const left=batch.filter((e): e is Extract<GameEvent,{type:'CREATURE_LEFT_BOARD'}>=>e.type==='CREATURE_LEFT_BOARD'&&e.destination==='EXILE');
    expect(marker.waves[0]).toMatchObject([{zone:'BOARD',ownerId:mirror?'ai':'player'},{zone:'GRAVE',ownerId:mirror?'player':'ai'}]);
    expect(Object.keys(marker.waves[0][1]).sort()).toEqual(['ownerId','zone']);
    const [cue]=planSpellShowcase(card,e,anchors,batch);
    expect(cue).toMatchObject({cinematic:'timeChaos',at:{x:410,y:295},chaosWaves:marker.waves.length});
    expect(cue.chaosMarks?.filter(m=>!m.grave).map(m=>m.at)).toEqual(left.map(x=>target({kind:'MINION',instanceId:x.instanceId})));
    expect(cue.chaosMarks?.filter(m=>m.grave).every(m=>m.at.x===graveyard(mirror?'player':'ai').x)).toBe(true);
    expect(spellMotionLifetime(cue,true)).toBeGreaterThan(2000);
    expect(cue.grayResult?.length).toBeGreaterThan(0);
    expect(events.some(e=>e.type==='MINION_DIED'||e.type==='DAMAGE_DEALT')).toBe(false);
    expect(state.players.ai.board.filter(Boolean)).toEqual(s.players.ai.board.filter(Boolean));
  });
  it('no successful rolls means no target trails or extended impact',()=>{
    const cast={type:'SPELL_CAST',id:'e0',cardId:card.id,playerId:'ai',instanceId:'bride'} as const;
    const [cue]=planSpellShowcase(card,cast,anchors,[cast]);
    expect(cue.chaosWaves).toBe(0);
    expect(cue.chaosMarks).toEqual([]);
    expect(spellMotionLifetime(cue,false)).toBeGreaterThan(2000);
    expect(cue.grayResult?.[1]?.[1]).toContain('0 creatures');
  });
});
