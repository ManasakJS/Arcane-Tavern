import { describe, expect, it } from 'vitest';
import { dispatchAction, getCardDef, type GameEvent, type TargetRef } from '@/engine';
import { createCardPractice } from '@/engine/cardPractice';
import { projectEventsForSeat } from '../../../server/projection';
import { HYDRA_ONSLAUGHT_ID } from '../hydraOnslaught';
import { planSpellShowcase } from '../spellShowcase';
import { spellMotionLifetime } from '../spellMotion';

const target = (ref: TargetRef) => ref.kind === 'HERO'
  ? { x: 500, y: ref.playerId === 'ai' ? 40 : 700 }
  : { x: ref.kind === 'MINION' ? 30 + Number(ref.instanceId.slice(1)) * 4 : 200, y: 230 };
const graveyard = (side: 'player'|'ai') => ({x:65, y:side === 'player' ? 600 : 70});
const anchors = {graveyard, target, board:()=>null, hero:()=>null};
const card = getCardDef(HYDRA_ONSLAUGHT_ID);

describe('Hydra Onslaught Blender strikes', () => {
  it.each([false, true])('tracks reducer hit order in each seat; mirrored = %s', (mirrored) => {
    const state = createCardPractice(card.id, 4)!;
    const spell = state.players.player.hand[0];
    const pending = dispatchAction(state, { type:'PLAY_CARD', playerId:'player', instanceId:spell.instanceId });
    expect(pending.events.some(e=>e.type==='SPELL_CAST')).toBe(false);
    const result=dispatchAction(pending.state,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',
      instanceIds:pending.state.pendingBoardKeepChoice?.eligibleInstanceIds??[]});
    const events = mirrored ? projectEventsForSeat(result.events, 'ai') : result.events;
    const cast = events.find((e):e is Extract<GameEvent,{type:'SPELL_CAST'}> => e.type==='SPELL_CAST')!;
    const hits = events.filter((e):e is Extract<GameEvent,{type:'DAMAGE_DEALT'}> => e.type==='DAMAGE_DEALT');
    expect(hits.map(h=>h.target.kind)).toEqual(['MINION','MINION']);
    expect(result.state.players.ai.hero.hp).toBe(state.players.ai.hero.hp);
    const [cue] = planSpellShowcase(card, cast, anchors, events);
    expect(cue).toMatchObject({ cinematic:'hydraOnslaught', at:graveyard(cast.playerId),
      hydraStrikes:hits.map(h=>({at:target(h.target),guarded:false})) });
    expect(spellMotionLifetime(cue,false)).toBe(1470);
    expect(spellMotionLifetime(cue,true)).toBe(390);
    expect(result.state.players.ai.graveyard.slice(0, state.players.ai.graveyard.length))
      .toEqual(state.players.ai.graveyard);
  });

  it('does not invent targets at empty grave and retains real guarded hits only from this cast', () => {
    const cast = {id:'a',type:'SPELL_CAST',cardId:card.id,instanceId:'own',playerId:'player'} as const;
    const hit = {id:'b',type:'DAMAGE_DEALT',target:{kind:'MINION',instanceId:'c2'},sourceCardId:card.id,
      sourceInstanceId:'own',sourcePlayerId:'player',amount:0,armorAbsorbed:1,remainingHp:20} as const;
    expect(planSpellShowcase(card,cast,anchors,[cast])[0]?.hydraStrikes).toEqual([]);
    expect(planSpellShowcase(card,cast,anchors,[cast,{...hit,id:'foreign',sourceInstanceId:'other'},hit])[0]?.hydraStrikes)
      .toEqual([{at:target(hit.target),guarded:true}]);
  });
});
