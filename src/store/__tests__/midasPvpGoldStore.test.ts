import {afterEach,describe,expect,it,vi} from 'vitest';
import {createMatch} from '@/engine';
import {onlineClient} from '@/net/onlineClient';
import {registerGameStoreAuthHooks,useGameStore} from '@/store/useGameStore';

const original=useGameStore.getState();
afterEach(()=>{
  registerGameStoreAuthHooks(null);
  useGameStore.setState(original,true);
});

function matchStart(state=createMatch({playerDeckId:'yellow_deck',aiDeckId:'yellow_deck',aiDifficulty:'normal'}).state) {
  return {type:'MATCH_START' as const,matchId:'server-match',sessionToken:'session',seat:'player' as const,
    opponentName:'Other Human',state,events:[],turnSecondsLeft:10,turnDurationSeconds:30};
}

describe('private Midas PvP reward notice',()=>{
  it('stores the award after a current online win, refreshes once, and clears it on a different match',()=>{
    const refresh=vi.fn();
    registerGameStoreAuthHooks({onOnlineMatchEnded:refresh});
    const start=matchStart();
    start.state.phase='GAME_OVER';
    start.state.winner='PLAYER_WIN';
    onlineClient.emitForTest(start);
    onlineClient.emitForTest({type:'MIDAS_PVP_GOLD',matchId:'different-match',amount:10});
    expect(useGameStore.getState().online.midasPvpGold).toBeUndefined();
    const award={type:'MIDAS_PVP_GOLD' as const,matchId:start.matchId,amount:25};
    onlineClient.emitForTest(award);
    onlineClient.emitForTest(award);
    expect(useGameStore.getState().online.midasPvpGold).toBe(25);
    expect(refresh).toHaveBeenCalledTimes(1);
    onlineClient.emitForTest(start);
    expect(useGameStore.getState().online.midasPvpGold).toBe(25);
    onlineClient.emitForTest({...matchStart(),matchId:'rematch'});
    expect(useGameStore.getState().online.midasPvpGold).toBeUndefined();
  });
  it('accepts a zero roll without refreshing account gold, but ignores loss/local notices',()=>{
    const refresh=vi.fn();
    registerGameStoreAuthHooks({onOnlineMatchEnded:refresh});
    const start=matchStart();
    start.state.phase='GAME_OVER';
    start.state.winner='AI_WIN';
    onlineClient.emitForTest(start);
    const award={type:'MIDAS_PVP_GOLD' as const,matchId:start.matchId,amount:0};
    onlineClient.emitForTest(award);
    expect(useGameStore.getState().online.midasPvpGold).toBeUndefined();
    start.state.winner='PLAYER_WIN';
    onlineClient.emitForTest(start);
    onlineClient.emitForTest(award);
    expect(useGameStore.getState().online.midasPvpGold).toBe(0);
    expect(refresh).not.toHaveBeenCalled();
  });
});
