import {describe, expect, it} from 'vitest';
import {computeNextAiAction, createMatch, dispatchAction, getCardDef,
  getBoardKeepChoiceCandidates, placeMinionInSlot, resolveMandatoryChoiceOnTimeout, type PlayerId} from '@/engine';
import {projectStateForSeat} from '../../../server/projection';

function setup(owner: PlayerId = 'player') {
  const state = createMatch({playerDeckId:'red_deck', aiDeckId:'gray_deck', aiDifficulty:'normal', seed:22}).state;
  state.phase = 'PLAYING';
  state.turnStep = 'MAIN_1';
  state.activePlayer = owner;
  state.clock.activeClockPlayer = owner;
  state.players[owner].hand = [];
  const forge = placeMinionInSlot(state, owner, getCardDef('red-rework-mobile-forge'), 'forge', 0);
  forge.summoningSickness = false;
  placeMinionInSlot(state,owner,getCardDef('red-rework-phoenix'),'phoenix',1);
  for (let i=2;i<6;i++) placeMinionInSlot(state,owner,getCardDef('iron_golem'),`piece${i}`,i);
  placeMinionInSlot(state,owner==='player'?'ai':'player',getCardDef('iron_golem'),'opponent',1);
  return dispatchAction(state,{type:'ACTIVATE_ABILITY', playerId:owner, sourceKind:'MINION', instanceId:'forge', abilityId:'mobile-forge'});
}

describe('Mobile Forge', () => {
  it('exiles up to four, pays 6 Flame, fires Final Triggers without death payouts, and draws three', () => {
    const {state} = setup();
    expect(state.pendingBoardKeepChoice).toMatchObject({playerId:'player',limit:4,outcome:'EXILE_SELECTED_DRAW'});
    expect(state.players.player.board[0]?.tapped).toBe(true);
    const expectedCards = state.players.player.deck.slice(0,3);
    for (const instanceIds of [['opponent'],['phoenix','phoenix'],['forge','phoenix','piece2','piece3','piece4']]) {
      expect(() => dispatchAction(state,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds})).toThrow();
    }
    expect(() => dispatchAction(state,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:[]})).toThrow();
    const done = dispatchAction(state,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['forge','phoenix','piece2','piece3']});
    expect(done.state.pendingBoardKeepChoice).toBeUndefined();
    expect(done.state.players.player.hand).toEqual(expectedCards);
    expect(done.state.players.player.board[0]).toBeNull();
    expect(done.state.players.player.board[1]?.cardId).toBe('red-rework-phoenix-egg');
    expect(done.state.players.player.board.slice(2,4)).toEqual([null,null]);
    expect(done.state.players.player.board[4]).not.toBeNull();
    expect(done.state.players.ai.board[1]?.instanceId).toBe('opponent');
    expect(done.state.players.player.resources.RED).toBe(state.players.player.resources.RED + 6);
    expect(done.state.players.player.graveyard).toEqual(state.players.player.graveyard);
    expect(done.events.slice(0,4)).toEqual(['forge','phoenix','piece2','piece3'].map(instanceId=>
      expect.objectContaining({type:'CREATURE_LEFT_BOARD',destination:'EXILE',instanceId})));
    expect(done.events.some(e=> e.type==='MINION_DIED')).toBe(false);
    expect(done.events.filter(e=> e.type==='FINAL_TRIGGER_FIRED')).toEqual([expect.objectContaining({sourceInstanceId:'phoenix'})]);
  });

  it('bot picks valueless replacement, timeout skips, and PvP mirrors the picker', () => {
    const {state} = setup('ai');
    const projected = projectStateForSeat(state,'ai');
    expect(projected.pendingBoardKeepChoice?.playerId).toBe('player');
    expect(getBoardKeepChoiceCandidates(projected,'player')).toHaveLength(6);
    const action = computeNextAiAction(state);
    expect(action).toEqual({type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:['phoenix']});
    const done = dispatchAction(state,action!);
    expect(done.state.players.ai.board[1]?.cardId).toBe('red-rework-phoenix-egg');
    expect(done.state.players.ai.hand).toHaveLength(3);
    expect(resolveMandatoryChoiceOnTimeout(state)?.state.players.ai.hand).toHaveLength(0);
  });
});
