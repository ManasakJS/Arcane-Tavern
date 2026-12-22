import { describe, expect, it, vi } from 'vitest';
import { dispatchAction, getCardDef, type GameEvent, type TargetRef } from '@/engine';
import { buildLegacyCardScenario as createCardPractice } from '@/engine/__tests__/legacyCardScenario';
import { projectEventsForSeat } from '../../../server/projection';
import * as efk from '../effekseerSprites';
import { SIN_JUDGE_ID,SIN_JUDGE_MS,drawSinJudge } from '../sinJudge';
import { planSpellShowcase } from '../spellShowcase';
import { spellMotionLifetime } from '../spellMotion';

const card=getCardDef(SIN_JUDGE_ID);
const anchors={
  board:(p:'player'|'ai')=>({x:500,y:p==='player'?410:220,width:640}),
  hero:(p:'player'|'ai')=>({x:100,y:p==='player'?590:50}),
  target:(t:TargetRef)=>t.kind==='MINION'?{x:+t.instanceId.slice(1)*4,y:300}:null,
};
describe('Sin Judge verdict',()=>{
  it.each([false,true])('indicates only resolved victims and caster heal/backlash; mirror = %s', mirror=>{
    const before=createCardPractice(card.id,12)!;
    const result=dispatchAction(before,{type:'PLAY_CARD',playerId:'player',instanceId:before.players.player.hand[0].instanceId});
    const events=mirror?projectEventsForSeat(result.events,'ai'):result.events;
    const cast=events.find((e):e is Extract<GameEvent,{type:'SPELL_CAST'}>=>e.type==='SPELL_CAST')!;
    const deaths=events.filter((e):e is Extract<GameEvent,{type:'MINION_DIED'}>=>e.type==='MINION_DIED');
    expect(deaths).toHaveLength(4);
    expect(deaths.map(x=>getCardDef(x.cardId).rarity)).not.toContain('LEGENDARY');
    expect(result.state.players.player.board[3]?.instanceId).toBe(before.players.player.board[3]?.instanceId);
    expect(result.state.players.ai.board[3]?.instanceId).toBe(before.players.ai.board[3]?.instanceId);
    const [cue]=planSpellShowcase(card,cast,anchors,events);
    expect(cue).toMatchObject({cinematic:'sinJudge',at:{x:500,y:315},verdict:{hero:anchors.hero(cast.playerId),
      marks:deaths.map(d=>({at:anchors.target({kind:'MINION',instanceId:d.instanceId}),mercy:d.ownerId===cast.playerId})),heal:2,backlash:2}});
    expect(spellMotionLifetime(cue,false)).toBe(1770);
    expect(spellMotionLifetime(cue,true)).toBe(390);
  });
  it('uses the native overlays only for actual hero outcomes and suppresses them in reduced motion',()=>{
    const draw=vi.spyOn(efk,'drawEffekseerLayer').mockReturnValue(true);
    try{
      const noop=()=>{};
      const ctx={canvas:{clientWidth:1000,clientHeight:620},save:noop,restore:noop,beginPath:noop,
        moveTo:noop,lineTo:noop,ellipse:noop,closePath:noop,stroke:noop,quadraticCurveTo:noop,fillRect:noop} as unknown as CanvasRenderingContext2D;
      const hero={x:64,y:520},center={x:500,y:310},elapsed=.77*SIN_JUDGE_MS;
      drawSinJudge(ctx,center,510,{hero,marks:[],heal:2,backlash:2},elapsed,false,false);
      expect(draw.mock.calls.filter(c=>c[3]===hero.x).map(c=>c[1])).toEqual(['restore','shadow']);
      draw.mockClear();
      drawSinJudge(ctx,center,510,{hero,marks:[],heal:0,backlash:0},elapsed,false,false);
      expect(draw.mock.calls.some(c=>c[3]===hero.x)).toBe(false);
      draw.mockClear();
      drawSinJudge(ctx,center,510,{hero,marks:[],heal:2,backlash:2},195,true,false);
      expect(draw).not.toHaveBeenCalled();
    }finally{draw.mockRestore();}
  });
  it('shows the scales without inventing deaths or damage on a bare board',()=>{
    const [cue]=planSpellShowcase(card,{type:'SPELL_CAST',id:'cast',instanceId:'c1',cardId:card.id,playerId:'player'},anchors);
    expect(cue.verdict).toMatchObject({marks:[],heal:0,backlash:0});
  });
});
