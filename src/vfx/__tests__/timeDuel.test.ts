import { describe,expect,it } from 'vitest';
import { dispatchAction,getCardDef,type PlayerId } from '@/engine';
import { createCardPractice } from '@/engine/cardPractice';
import { projectEventsForSeat } from '../../../server/projection';
import { planSpellShowcase } from '../spellShowcase';
import { spellMotionLifetime } from '../spellMotion';
import { TIME_DUEL_ID } from '../timeDuel';

const card=getCardDef(TIME_DUEL_ID);
const hero=(s:PlayerId)=>({x:40,y:s==='player'?510:90});
const deck=(s:PlayerId)=>({x:770,y:s==='player'?430:190});
const anchors={hero,deck,board:(s:PlayerId)=>({x:400,y:s==='player'?420:210,width:570}),target:()=>null};
describe('Battle Beyond Time visual outcome',()=>{
  it.each([false,true])('both real hero resets and only public returned counts (mirrored=%s)',mirror=>{
    const state=createCardPractice(card.id,8)!;
    state.players.ai.exiledCards=[];
    const result=dispatchAction(state,{type:'PLAY_CARD',playerId:'player',instanceId:state.players.player.hand[0].instanceId});
    const events=mirror?projectEventsForSeat(result.events,'ai'):result.events;
    const cue=planSpellShowcase(card,events.find(e=>e.type==='SPELL_CAST')!,anchors,events)[0];
    expect(cue).toMatchObject({cinematic:'timeDuel',at:{x:400,y:315},duelHeroMarks:mirror?[hero('ai'),hero('player')]:[hero('player'),hero('ai')],
      duelDeckMarks:[{at:deck(mirror?'ai':'player'),count:2}]});
    const restored=events.find(e=>e.type==='EXILE_TIMELINE_RESTORED')!;
    expect(Object.keys(restored).sort()).toEqual(['id','returned','type']);
    expect(spellMotionLifetime(cue,true)).toBeGreaterThan(2000);
    expect(cue.grayResult?.length).toBeGreaterThan(0);
    expect(result.state.players.player.hero.hp).toBe(40);
    expect(result.state.players.ai.hero.hp).toBe(40);
    expect(result.state.players.player.hand).toHaveLength(8);
    expect(result.state.players.ai.hand).toHaveLength(8);
    expect(result.state.players.player.board).toEqual(state.players.player.board);
    expect(events.some(e=>e.type==='DAMAGE_DEALT'||e.type==='HEALING_DONE')).toBe(false);
  });
  it('does not draw a returning-card trail without eligible exiles',()=>{
    const state=createCardPractice(card.id,8)!;
    state.players.ai.exiledCards=[];state.players.player.exiledCards=[];
    const {events}=dispatchAction(state,{type:'PLAY_CARD',playerId:'player',instanceId:state.players.player.hand[0].instanceId});
    const cue=planSpellShowcase(card,events.find(e=>e.type==='SPELL_CAST')!,anchors,events)[0];
    expect(cue.duelDeckMarks).toEqual([]);
  });
});
