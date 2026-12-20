import { describe, expect, it } from 'vitest';
import { dispatchAction, getCardDef, type GameEvent, type TargetRef } from '@/engine';
import { buildLegacyCardScenario as createCardPractice } from '@/engine/__tests__/legacyCardScenario';
import { projectEventsForSeat } from '../../../server/projection';
import { FOREST_RECLAIM_ID } from '../forestReclaim';
import { planSpellShowcase } from '../spellShowcase';
import { spellMotionLifetime } from '../spellMotion';

const card=getCardDef(FOREST_RECLAIM_ID);
const cast={type:'SPELL_CAST',id:'cast',instanceId:'spell',cardId:card.id,playerId:'player'} as const;

describe('Forest Reclaim briar effect',()=>{
  it.each([false,true])('only marks real enemy Bleeding applications (mirrored: %s)',mirror=>{
    const state=createCardPractice(card.id,9)!;
    state.players.player.hero.hp-=5;
    const result=dispatchAction(state,{type:'PLAY_CARD',playerId:'player',instanceId:state.players.player.hand[0].instanceId});
    const events=mirror?projectEventsForSeat(result.events,'ai'):result.events;
    const played=events.find((e):e is Extract<GameEvent,{type:'SPELL_CAST'}>=>e.type==='SPELL_CAST')!;
    const [own,foe]=mirror?['ai','player'] as const:['player','ai'] as const;
    const itIsEnemy=(t:TargetRef)=>t.kind==='MINION'&&state.players.ai.board.some(m=>m?.instanceId===t.instanceId);
    const target=(t:TargetRef)=>t.kind==='MINION'?{x:Number(t.instanceId.slice(1))*4,y:240}:null;
    const [cue]=planSpellShowcase(card,played,{
      target,hero:()=>null,board:s=>({x:440,y:s===foe?240:410,width:530}),
      owner:t=>itIsEnemy(t)?foe:own,
    },events);
    expect(cue).toMatchObject({cinematic:'forestReclaim',at:{x:440,y:240},forestMarks:state.players.ai.board
      .filter(m=>m!==null).map(m=>target({kind:'MINION',instanceId:m.instanceId}))});
    expect(spellMotionLifetime(cue,false)).toBe(1790);
    expect(spellMotionLifetime(cue,true)).toBe(390);
    expect(events.some(e=>e.type==='HEALING_DONE'&&e.sourceCardId===card.id)).toBe(false);
    expect(result.state.players.player.hero.hp).toBe(state.players.player.hero.hp);
  });
  it('uses only a brief untargeted glimmer on an empty row and ignores friendly/hero events',()=>{
    const e={type:'STATUS_APPLIED',id:'1',sourcePlayerId:'player',status:'bleeding',amount:2,totalStacks:2} as const;
    const [cue]=planSpellShowcase(card,cast,{
      board:()=>({x:400,y:200,width:450}),hero:()=>null,target:()=>({x:22,y:44}),owner:()=> 'player',
    },[cast,{...e,target:{kind:'MINION',instanceId:'c3'}},{...e,id:'2',target:{kind:'HERO',playerId:'ai'}}]);
    expect(cue.forestMarks).toEqual([]);
    expect(spellMotionLifetime(cue,false)).toBe(390);
  });
});
