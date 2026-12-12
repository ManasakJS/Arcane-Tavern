import {describe,expect,it} from 'vitest';
import {getCardDef} from '../cardRegistry';
import {exileCreature,phaseCreature,placeMinionInSlot,startTurn} from '../effects';
import {createMatch,dispatchAction} from '../reducer';
import type {GameState,PlayerId} from '../types';

const trainId=(n:number)=>'dec12-gray-'+n.toString().padStart(3,'0');
function fixture():GameState {
  const s=createMatch({playerDeckId:'gray_deck',aiDeckId:'red_deck',aiDifficulty:'hard',seed:473}).state;
  Object.assign(s,{phase:'PLAYING',turnStep:'MAIN_1',activePlayer:'player',turnNumber:6});
  s.players.player.hand=[{instanceId:'call-train',cardId:trainId(36)}];
  s.players.player.manaPool.GRAY=12;
  return s;
}
function summon(s:GameState) {
  return dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'call-train'});
}
function next(s:GameState,number:number) {
  const side=(number%2===0?'player':'ai') as PlayerId;
  const events:Parameters<typeof startTurn>[2]=[];
  s.turnNumber=number;s.activePlayer=side;
  startTurn(s,side,events);
  s.turnStep='MAIN_1';
  return events;
}
const lane=(s:GameState)=>s.players.player.board.map(m=>m?.cardId);

describe('Gray temporal railway',()=>{
  it('summons all seven parts into exactly their printed 1-indexed slots',()=>{
    const result=summon(fixture());
    expect(lane(result.state)).toEqual([37,38,38,39,38,38,40].map(trainId));
    expect(result.events.filter(e=>e.type==='MINION_SUMMONED').every(e=>e.type==='MINION_SUMMONED'&&e.isToken)).toBe(true);
    expect(result.state.players.player.board.every(m=>m?.grayTrainDueTurn===18)).toBe(true);
  });

  it('does not overwrite occupied or Center-locked slots and never reroutes a part',()=>{
    const s=fixture();
    const ally=placeMinionInSlot(s,'player',getCardDef('squire_token'),'occupant',1);
    s.players.player.centerLockedThroughTurn=10;
    const {state}=summon(s);
    expect(state.players.player.board[1]?.instanceId).toBe(ally.instanceId);
    expect(lane(state)).toEqual([trainId(37),'squire_token',trainId(38),undefined,trainId(38),trainId(38),trainId(40)]);
  });

  it('advances across both players, with no midpoint trigger, then replaces in place at global boundary 12',()=>{
    const {state}=summon(fixture());
    const old=state.players.player.board.map(m=>m?.instanceId);
    for(let turn=7;turn<18;turn++){
      const events=next(state,turn);
      expect(events.some(e=>e.type==='MINION_SUMMONED')).toBe(false);
      expect(lane(state)).toEqual([37,38,38,39,38,38,40].map(trainId));
    }
    const events=next(state,18);
    expect(lane(state)).toEqual([41,42,42,43,42,42,44].map(trainId));
    expect(state.players.player.board.every((m,slot)=>m?.instanceId!==old[slot]&&m?.slotIndex===slot)).toBe(true);
    expect(events.filter(e=>e.type==='CREATURE_LEFT_BOARD'&&e.destination==='EXILE')).toHaveLength(7);
    expect(state.players.player.graveyard.some(c=>old.includes(c.instanceId))).toBe(false);
    expect(state.players.player.board[0]).toMatchObject({attack:13,health:1,keywords:['HASTE'],summoningSickness:false});
  });

  it('does not resurrect lost pieces or grant a due date to a replacement giant',()=>{
    const {state}=summon(fixture());
    exileCreature(state,state.players.player.board[0]!.instanceId,[]);
    for(let t=7;t<=18;t++)next(state,t);
    expect(state.players.player.board[0]).toBeNull();
    expect(state.players.player.board[1]?.grayTrainDueTurn).toBeUndefined();
    expect(next(state,19).some(e=>e.type==='MINION_SUMMONED')).toBe(false);
  });

  it('keeps the original due date if moved or briefly phased and only evolves a part actually on the board',()=>{
    const {state}=summon(fixture());
    next(state,17);
    const head=state.players.player.board[0]!;
    phaseCreature(state,head.instanceId,[],{turns:2,retryIfBoardFull:true});
    expect(state.players.player.phasedOut[0]?.minion.grayTrainDueTurn).toBe(18);
    next(state,18);
    expect(state.players.player.board[0]).toBeNull();
    next(state,19);
    expect(state.players.player.board[0]).toBeNull();
    next(state,20);
    expect(state.players.player.board[0]?.cardId).toBe(trainId(41));
  });
  it('defers a Center transformation while its same slot is unavailable rather than losing or moving the part',()=>{
    const {state}=summon(fixture());
    state.players.player.centerLockedThroughTurn=18;
    next(state,18);
    expect(state.players.player.board[3]?.cardId).toBe(trainId(39));
    next(state,19);
    expect(state.players.player.board[3]?.cardId).toBe(trainId(43));
  });
});
