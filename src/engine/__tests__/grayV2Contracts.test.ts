import { describe, expect, it } from 'vitest';
import { createMatch, dispatchAction, computeNextAiAction } from '@/engine';
import { resolveMandatoryChoiceOnTimeout } from '../reducer';
import { GRAY_V2_CHRONOS, GRAY_V2_HOURGLASS, GRAY_V2_TREATY } from '../grayV2Contracts';
import { offerGrayModeChoice, pickGrayMode } from '../grayModeChoice';
import { projectEventsForSeat, projectStateForSeat } from '../../../server/projection';
import type { GameEvent } from '../events';
import type { GameState, PlayerId } from '../types';

function setup(caster:PlayerId='player') {
  const s=createMatch({playerDeckId:'gray_deck',aiDeckId:'red_deck',aiDifficulty:'hard',seed:20261224}).state;
  Object.assign(s,{phase:'PLAYING',turnStep:'MAIN_1',activePlayer:caster});
  s.clock.remainingMs={player:287_012,ai:402_000};
  s.players.player.hero.hp=21;s.players.player.hero.armor=7;
  s.players.ai.hero.hp=17;s.players.ai.hero.armor=3;
  s.players.player.manaPool.GRAY=40;s.players.player.maxManaPool.GRAY=40;
  s.players.ai.manaPool.GRAY=40;s.players.ai.maxManaPool.GRAY=40;
  s.players.player.hand=[];s.players.ai.hand=[];
  return s;
}
function cast(cardId:string,caster:PlayerId='player',s=setup(caster)) {
  s.players[caster].hand=[{instanceId:'contract-card',cardId}];
  return dispatchAction(s,{type:'PLAY_CARD',playerId:caster,instanceId:'contract-card'});
}
const choose=(s:GameState,playerId:PlayerId,mode:string)=>dispatchAction(s,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId,instanceIds:[mode]});

// Real reducer tests: revealed data, selection priority, token creation, and both effects.
describe('Gray V2 Chronos treaty and Cosmic Hourglass',()=>{
  it('treaty is the opponent’s choice; refusal puts only a generated Chronos in caster hand',()=>{
    const c=cast(GRAY_V2_TREATY),before=c.state;
    expect(before.pendingBoardKeepChoice).toMatchObject({casterId:'player',playerId:'ai',eligibleInstanceIds:['gray-treaty-self-clock','gray-treaty-enemy-clock','gray-treaty-refuse']});
    expect(()=>choose(before,'player','gray-treaty-refuse')).toThrow();
    expect(()=>choose(before,'ai','forged-mode')).toThrow();
    const r=choose(before,'ai','gray-treaty-refuse');
    expect(r.state.players.player.hand).toHaveLength(1);
    expect(r.state.players.player.hand[0]?.cardId).toBe(GRAY_V2_CHRONOS);
    expect(r.state.players.player.board.filter(x=>x?.cardId===GRAY_V2_CHRONOS)).toHaveLength(0);
    expect(r.state.players.ai.hand).toHaveLength(0);
    expect(r.state.clock.remainingMs).toEqual(before.clock.remainingMs);
    expect(r.events.find(e=>e.type==='GRAY_V2_CONTRACT_RESOLVED')).toMatchObject({playerId:'player',cardId:GRAY_V2_TREATY,choices:['gray-treaty-refuse']});
    expect(r.state.pendingBoardKeepChoice).toBeUndefined();
  });
  it('treaty benefits exact sides, and converts to 24 armor only when already at max HP',()=>{
    const first=choose(cast(GRAY_V2_TREATY).state,'ai','gray-treaty-self-clock').state;
    expect(first.players.ai.hero.hp).toBe(29);expect(first.clock.remainingMs.player).toBe(587_012);
    expect(first.players.player.hero.hp).toBe(21);expect(first.clock.remainingMs.ai).toBe(402_000);
    const injured=choose(cast(GRAY_V2_TREATY).state,'ai','gray-treaty-enemy-clock').state;
    expect(injured.players.player.hero).toMatchObject({hp:40,armor:7});expect(injured.clock.remainingMs.ai).toBe(702_000);
    const full=setup();full.players.player.hero.hp=full.players.player.hero.maxHp;
    const armored=choose(cast(GRAY_V2_TREATY,'player',full).state,'ai','gray-treaty-enemy-clock').state;
    expect(armored.players.player.hero).toMatchObject({hp:40,armor:31});expect(armored.clock.remainingMs.ai).toBe(702_000);
  });
  it('hourglass seals both legal ballots with no intermediate effect or result leak',()=>{
    const c=cast(GRAY_V2_HOURGLASS).state;
    expect(c.pendingBoardKeepChoice).toMatchObject({casterId:'player',playerId:'player'});
    expect(()=>choose(c,'ai','gray-hourglass-time')).toThrow();
    const life=choose(c,'player','gray-hourglass-life'),time=choose(c,'player','gray-hourglass-time');
    expect(life.state.pendingBoardKeepChoice).toMatchObject({playerId:'ai',casterKept:['gray-hourglass-life']});
    expect(life.state.players.player.hero.hp).toBe(21);expect(life.state.clock.remainingMs).toEqual(c.clock.remainingMs);
    expect(projectStateForSeat(life.state,'ai')).toEqual(projectStateForSeat(time.state,'ai'));
    expect(projectStateForSeat(life.state,'player').pendingBoardKeepChoice?.casterKept).toBeUndefined();
    expect(projectStateForSeat(life.state,'ai').pendingBoardKeepChoice?.grayV2ContractSnapshot).toBeUndefined();
    expect(projectEventsForSeat(life.events,'ai')).toEqual(projectEventsForSeat(time.events,'ai'));
    expect(life.events.some(e=>e.type==='GRAY_V2_CONTRACT_RESOLVED')).toBe(false);
    expect(computeNextAiAction(life.state,'hard')).toEqual(computeNextAiAction(time.state,'hard'));
    expect(pickGrayMode(life.state,GRAY_V2_HOURGLASS,'player','ai')).toEqual(pickGrayMode(time.state,GRAY_V2_HOURGLASS,'player','ai'));
    expect(()=>choose(life.state,'player','gray-hourglass-time')).toThrow();
  });
  it('hourglass computes half-loss before any cross-benefit; rounds down whole seconds and HP',()=>{
    const c=cast(GRAY_V2_HOURGLASS).state;
    // Life self cost = 143 seconds; AI time mode resets 900 seconds then receives +360.
    const first=choose(c,'player','gray-hourglass-life');
    const r=choose(first.state,'ai','gray-hourglass-time');
    expect(r.state.players.player.hero).toMatchObject({hp:40,armor:7});
    expect(r.state.players.ai.hero).toMatchObject({hp:9,armor:3});
    expect(r.state.clock.remainingMs).toEqual({player:144_012,ai:1_260_000});
    expect(r.state.pendingBoardKeepChoice).toBeUndefined();
    const event=r.events.find(e=>e.type==='GRAY_V2_CONTRACT_RESOLVED');
    expect(event).toMatchObject({playerId:'player',cardId:GRAY_V2_HOURGLASS,choices:['gray-hourglass-life','gray-hourglass-time']});
    expect(projectEventsForSeat(r.events,'ai').find(e=>e.type==='GRAY_V2_CONTRACT_RESOLVED')).toMatchObject({playerId:'ai',choices:['gray-hourglass-life','gray-hourglass-time']});
    // Two time modes must lose from 21 and 17, not from health increased by the other mode.
    const bothTime=choose(choose(c,'player','gray-hourglass-time').state,'ai','gray-hourglass-time').state;
    expect(bothTime.players.player.hero.hp).toBe(26);expect(bothTime.players.ai.hero.hp).toBe(24);
    expect(bothTime.clock.remainingMs).toEqual({player:900_000,ai:900_000});
    const bothLife=choose(choose(c,'player','gray-hourglass-life').state,'ai','gray-hourglass-life').state;
    expect(bothLife.players.player.hero.hp).toBe(40);expect(bothLife.players.ai.hero.hp).toBe(40);
    expect(bothLife.clock.remainingMs).toEqual({player:504_012,ai:561_000});
  });
  it('timeout defaults each player independently and casting from mirrored seat works',()=>{
    const c=cast(GRAY_V2_HOURGLASS,'ai').state;
    const one=resolveMandatoryChoiceOnTimeout(c);
    expect(one.state.pendingBoardKeepChoice?.playerId).toBe('player');
    expect(one.events.some(e=>e.type==='GRAY_V2_CONTRACT_RESOLVED')).toBe(false);
    const two=resolveMandatoryChoiceOnTimeout(one.state);
    expect(two.state.pendingBoardKeepChoice).toBeUndefined();
    expect(two.events.find(e=>e.type==='GRAY_V2_CONTRACT_RESOLVED')).toMatchObject({playerId:'ai',choices:['gray-hourglass-life','gray-hourglass-life']});
    expect(two.state.clock.remainingMs).toEqual({player:504_012,ai:561_000});
  });
  it('hourglass snapshots original half-cost without refunding real choice time',()=>{
    const s=setup();const e:GameEvent[]=[];
    offerGrayModeChoice(s,'player',GRAY_V2_HOURGLASS,'hourglass',e);
    const first=choose(s,'player','gray-hourglass-life').state;
    first.clock.remainingMs.player-=5_000;first.clock.remainingMs.ai-=4_000;
    const final=choose(first,'ai','gray-hourglass-life').state;
    expect(final.clock.remainingMs).toEqual({player:499_012,ai:557_000});
  });
});
