import { describe, expect, it } from 'vitest';
import { projectStateForSeat } from '../../../server/projection';
import { computeNextAiAction } from '../ai';
import { drawCards, placeMinionInSlot } from '../effects';
import { getCardDef } from '../cardRegistry';
import { createMatch, dispatchAction, endTurnOnTimeout, resolveMandatoryChoiceOnTimeout } from '../reducer';
import type { GameEvent } from '../events';
import type { PlayerId } from '../types';

const setup = (number: number, owner: PlayerId = 'player') => {
  const state=createMatch({playerDeckId:'gray_deck',aiDeckId:'gray_deck',aiDifficulty:'hard',seed:4835}).state;
  Object.assign(state,{activePlayer:owner,phase:'PLAYING',turnStep:'MAIN_1'});
  state.clock.activeClockPlayer=owner;
  state.players[owner].hand=Array.from({length:number},(_,i)=>({instanceId:'hand-'+i,cardId:'dawn_squire'}));
  return state;
};
const end=(state:ReturnType<typeof setup>,playerId=state.activePlayer)=>dispatchAction(state,{type:'END_TURN',playerId});
const choose=(playerId:PlayerId, instanceIds:string[])=>({type:'RESOLVE_DRAW_HAND_CHOICE' as const,playerId,instanceIds,instanceId:instanceIds[0]??''});

describe('end-of-turn hand-size choice',()=>{
  it('allows every draw without burning or losing a card at ten',()=>{
    const state=setup(10), events:GameEvent[]=[];
    const top=state.players.player.deck.slice(0,4);
    expect(drawCards(state,'player',4,events)).toEqual(top);
    expect(state.players.player.hand.slice(-4)).toEqual(top);
    expect(events.filter(event=>event.type==='CARD_DRAWN')).toHaveLength(4);
    expect(state.players.player.graveyard).toHaveLength(0);
  });

  it('never prompts at ten, and does not force the other side to discard',()=>{
    const state=setup(10), enemy=setup(12).players.player.hand;
    state.players.ai.hand=enemy.map(card=>({...card,instanceId:'enemy-'+card.instanceId}));
    const result=end(state);
    expect(result.state.activePlayer).toBe('ai');
    expect(result.state.pendingDrawHandChoice).toBeUndefined();
    expect(result.state.players.ai.hand.length).toBeGreaterThanOrEqual(12);
  });

  it('pauses for distinct owned instance IDs, preserves hand ordering and exposes the public graveyard after choice',()=>{
    const state=setup(13), ending=end(state);
    expect(ending.state.pendingDrawHandChoice).toMatchObject({destination:'END_TURN_DISCARD',playerId:'player'});
    expect(ending.state.turnNumber).toBe(state.turnNumber);
    expect(ending.state.stats.turnsPlayed).toBe(state.stats.turnsPlayed);
    expect(ending.state.players.player.hand).toHaveLength(13);
    expect(()=>end(ending.state)).toThrow();
    expect(()=>dispatchAction(ending.state,choose('ai',['hand-0','hand-1','hand-2']))).toThrow();
    expect(()=>dispatchAction(ending.state,choose('player',['hand-0','hand-0','hand-2']))).toThrow();
    expect(()=>dispatchAction(ending.state,choose('player',['hand-0','hand-1']))).toThrow();
    expect(()=>dispatchAction(ending.state,choose('player',['hand-0','hand-1','unknown']))).toThrow();
    const chosen=['hand-8','hand-1','hand-11'];
    const resolved=dispatchAction(ending.state,choose('player',chosen));
    expect(resolved.state.players.player.hand.map(c=>c.instanceId)).toEqual(
      state.players.player.hand.map(c=>c.instanceId).filter(id=>!chosen.includes(id)));
    expect(resolved.state.players.player.graveyard.map(c=>c.instanceId).sort()).toEqual([...chosen].sort());
    expect(resolved.state.players.player.resources.YELLOW).toBe(3);
    expect(resolved.state.turnNumber).toBe(state.turnNumber+1);
    expect(resolved.state.stats.turnsPlayed).toBe(state.stats.turnsPlayed+1);
    expect(resolved.state.pendingDrawHandChoice).toBeUndefined();
    expect(()=>dispatchAction(resolved.state,choose('player',chosen))).toThrow();
  });

  it('counts draws from a poisoned creature’s Final Trigger before opening cleanup, and does not repeat the trigger',()=>{
    const state=setup(10);
    const dead=placeMinionInSlot(state,'player',getCardDef('ex-multi-012'),'poisoned',0,{},[]);
    if (!dead) throw new Error('expected a creature in the poison fixture');
    dead.statuses.poison=1;
    const out=end(state);
    expect(out.state.players.player.hand).toHaveLength(11);
    expect(out.state.pendingDrawHandChoice?.destination).toBe('END_TURN_DISCARD');
    expect(out.events.filter(e=>e.type==='FINAL_TRIGGER_FIRED')).toHaveLength(1);
    expect(out.events.filter(e=>e.type==='CARD_DRAWN' && e.playerId==='player')).toHaveLength(1);
    const resumed=dispatchAction(out.state,choose('player',['hand-1']));
    expect(resumed.state.players.player.hand).toHaveLength(10);
    expect(resumed.events.some(e=>e.type==='FINAL_TRIGGER_FIRED')).toBe(false);
    expect(resumed.events.filter(e=>e.type==='TURN_STARTED')).toHaveLength(1);
  });

  it('never auto-discards a human’s manual choice early, even in an AFK turn, but auto-finishes a timed-out turn',()=>{
    const state=setup(12);
    state.players.player.grayAfkOwnerTurnsRemaining=3;
    const pending=end(state);
    expect(pending.state.pendingDrawHandChoice?.destination).toBe('END_TURN_DISCARD');
    const waiting=dispatchAction(pending.state,{type:'TICK_CLOCK',deltaMs:1});
    expect(waiting.state.players.player.hand).toHaveLength(12);
    expect(waiting.state.turnNumber).toBe(state.turnNumber);
    const manual=dispatchAction(waiting.state,choose('player',['hand-0','hand-1']));
    expect(manual.state.players.player.hand).toHaveLength(10);
    const automatic=endTurnOnTimeout(state,'player');
    expect(automatic.state.players.player.hand).toHaveLength(10);
    expect(automatic.state.pendingDrawHandChoice).toBeUndefined();
    expect(automatic.state.turnNumber).toBe(state.turnNumber+1);
  });

  it('projects only the choice owner, and lets a host timeout or a bot finish without also consuming the next turn',()=>{
    const ending=end(setup(12,'ai')).state;
    expect(projectStateForSeat(ending,'ai').pendingDrawHandChoice?.playerId).toBe('player');
    const other=projectStateForSeat(ending,'player');
    expect(other.pendingDrawHandChoice?.playerId).toBe('ai');
    expect(other.players.ai.hand.every(card=>card.cardId==='hidden_card')).toBe(true);
    expect(JSON.stringify(other.pendingDrawHandChoice)).not.toContain('hand-0');
    const bot=computeNextAiAction(ending)!;
    expect(bot).toMatchObject({type:'RESOLVE_DRAW_HAND_CHOICE',playerId:'ai'});
    for (const result of [
      dispatchAction(ending,bot),
      resolveMandatoryChoiceOnTimeout(ending),
      dispatchAction({...ending,clock:{...ending.clock,turnRemainingMs:1}},{type:'TICK_CLOCK',deltaMs:2}),
    ]) {
      expect(result.state.players.ai.hand).toHaveLength(10);
      expect(result.state.activePlayer).toBe('player');
      expect(result.state.turnNumber).toBe(ending.turnNumber+1);
      expect(result.events.filter(e=>e.type==='TURN_STARTED')).toHaveLength(1);
    }
  });
});
