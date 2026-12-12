import { describe, expect, it } from 'vitest';
import { projectEventsForSeat, projectStateForSeat } from '../../../server/projection';
import { HIDDEN_CARD_ID } from '../../../server/protocol';
import { computeNextAiAction } from '../ai';
import { grayDragonEyeCandidates } from '../grayDragonEyes';
import { createMatch, dispatchAction, resolveMandatoryChoiceOnTimeout } from '../reducer';
import { END_TURN_HAND_LIMIT, type PlayerId } from '../types';

const id = 'dec12-gray-050';
const fixture = (owner:PlayerId='player', count=13, reserve=3) => {
  const state=createMatch({playerDeckId:'gray_deck',aiDeckId:'gray_deck',aiDifficulty:'hard',seed:4835}).state;
  Object.assign(state,{activePlayer:owner,phase:'PLAYING',turnStep:'MAIN_1'});
  const p=state.players[owner];
  p.manaPool.GRAY=9;
  p.deck=Array.from({length:count},(_,i)=>({instanceId:'deck-'+i,cardId:i%2?'dec12-gray-002':'dec12-gray-013'}));
  p.hand=[{instanceId:'eyes',cardId:id},...Array.from({length:END_TURN_HAND_LIMIT-reserve},(_,i)=>({instanceId:'hand-'+i,cardId:'dec12-gray-002'}))];
  const result=dispatchAction(state,{type:'PLAY_CARD',instanceId:'eyes',playerId:owner});
  return {before:state,...result};
};
const choose = (playerId:PlayerId, instanceIds:string[]) => ({
  type:'RESOLVE_DRAW_HAND_CHOICE' as const, playerId, instanceId:instanceIds[0]??'', instanceIds,
});

describe('Eyes of the Time Dragon (Gray 050)',()=>{
  it('spends 8, binds the mandatory choice, rejects duplicates and out-of-prefix IDs, preserves all nonchosen order',()=>{
    const {before,state}=fixture();
    expect(state.players.player.manaPool.GRAY).toBe(1);
    expect(grayDragonEyeCandidates(state,'player')).toEqual(before.players.player.deck.slice(0,10));
    expect(grayDragonEyeCandidates(state,'ai')).toEqual([]);
    expect(()=>dispatchAction(state,{type:'END_TURN',playerId:'player'})).toThrow();
    expect(()=>dispatchAction(state,choose('player',['deck-0','deck-1']))).toThrow();
    expect(()=>dispatchAction(state,choose('player',['deck-0','deck-1','deck-10']))).toThrow();
    expect(()=>dispatchAction(state,choose('player',['deck-0','deck-1','deck-1']))).toThrow();
    expect(()=>dispatchAction(state,choose('ai',['deck-0','deck-1','deck-2']))).toThrow();
    const out=dispatchAction(state,choose('player',['deck-9','deck-3','deck-1']));
    expect(out.state.players.player.deck.map(card=>card.instanceId)).toEqual(
      ['deck-0','deck-2','deck-4','deck-5','deck-6','deck-7','deck-8','deck-10','deck-11','deck-12']);
    expect(out.state.players.player.hand.slice(-3).map(x=>x.instanceId)).toEqual(['deck-1','deck-3','deck-9']);
    expect(out.state.pendingDrawHandChoice).toBeUndefined();
    expect(out.state.turnNumber).toBe(state.turnNumber);
    expect(out.events).toEqual([expect.objectContaining({type:'DRAW_HAND_CHOICE_RESOLVED',destination:'GRAY_DRAGON_EYES'})]);
    expect(JSON.stringify(out.events)).not.toMatch(/deck-[0-9]/);
    expect(state.players.player.deck).toHaveLength(13);
  });

  it('caps at available deck count, ignores old hand capacity, and resolves on timeout',()=>{
    for(const [n,space,chosen] of [[2,3,2],[11,1,3],[0,3,0]] as const) {
      const {state}=fixture('player',n,space);
      const start=state.players.player.hand.length;
      const out=resolveMandatoryChoiceOnTimeout(state);
      expect(out.state.pendingDrawHandChoice).toBeUndefined();
      expect(out.state.players.player.hand.length).toBe(start+chosen);
      expect(out.state.players.player.deck.length).toBe(n-chosen);
      expect(out.state.players.player.fatigueCounter).toBe(state.players.player.fatigueCounter);
      expect(out.state.activePlayer).toBe('player');
    }
  });

  it('bot picks only from its own prefix; PvP opponent cannot inspect candidates/choices and RNG remains private',()=>{
    const {state}=fixture('ai');
    const own=projectStateForSeat(state,'ai'),opp=projectStateForSeat(state,'player');
    expect(grayDragonEyeCandidates(own,'player')).toHaveLength(10);
    expect(grayDragonEyeCandidates(opp,'player')).toHaveLength(0);
    expect(opp.players.ai.deck.every(card=>card.cardId===HIDDEN_CARD_ID)).toBe(true);
    expect(opp.rngState).toBe(0);
    const action=computeNextAiAction(state)!;
    expect(action).toMatchObject({playerId:'ai',type:'RESOLVE_DRAW_HAND_CHOICE'});
    const out=dispatchAction(state,action);
    expect(out.state.players.ai.hand).toHaveLength(END_TURN_HAND_LIMIT);
    expect(JSON.stringify(projectEventsForSeat(out.events,'player'))).not.toMatch(/dec12-gray|deck-[0-9]/);
    expect(projectStateForSeat(out.state,'player').players.ai.hand.every(card=>card.cardId===HIDDEN_CARD_ID)).toBe(true);
  });
});
