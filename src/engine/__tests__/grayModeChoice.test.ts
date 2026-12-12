import {describe,expect,it} from 'vitest';
import {computeNextAiAction,createMatch,dispatchAction,type PlayerId} from '@/engine';
import {GRAY_RESET,GRAY_TREATY,GRAY_VESPER} from '../grayModeChoice';
import {projectStateForSeat} from '../../../server/projection';

function cast(cardId:string) {
  const s=createMatch({playerDeckId:'gray_deck',aiDeckId:'red_deck',aiDifficulty:'hard',seed:20261212}).state;
  Object.assign(s,{phase:'PLAYING',turnStep:'MAIN_1',activePlayer:'player'});
  s.clock.remainingMs={player:287_012,ai:402_000};
  s.players.player.hero.hp=21;
  s.players.player.hero.armor=7;
  s.players.ai.hero.hp=17;
  s.players.player.manaPool.GRAY=20;s.players.player.maxManaPool.GRAY=22;
  s.players.player.hand=[{instanceId:'gray-choice-cast',cardId}];
  return dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'gray-choice-cast',slotIndex:3});
}
const decide=(s:ReturnType<typeof cast>, playerId:PlayerId,mode:string)=>
  dispatchAction(s.state,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId,instanceIds:[mode]}).state;

describe('Gray choices',()=>{
  it('resets the caster to 40 without spending any armor and rounds down whole seconds',()=>{
    const s=cast(GRAY_RESET);
    expect(s.state.pendingBoardKeepChoice?.playerId).toBe('player');
    const life=decide(s,'player','gray-life');
    expect(life.players.player.hero).toMatchObject({hp:40,armor:7});
    expect(life.clock.remainingMs.player).toBe(144_012);
    expect(life.players.ai.hero.hp).toBe(17);
    const timer=decide(s,'player','gray-time');
    expect(timer.players.player.hero).toMatchObject({hp:11,armor:7});
    expect(timer.clock.remainingMs.player).toBe(900_000);
  });
  it('prompts Vesper on ETB and applies exactly one chosen package',()=>{
    const s=cast(GRAY_VESPER);
    expect(s.state.players.player.board[3]?.cardId).toBe(GRAY_VESPER);
    expect(s.events.some(e=>e.type==='BATTLECRY_TRIGGERED'&&e.cardId===GRAY_VESPER)).toBe(true);
    expect(()=>dispatchAction(s.state,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['gray-12','gray-300']})).toThrow();
    const after=decide(s,'player','gray-balanced');
    expect(after.players.player.maxManaPool.GRAY).toBe(28);
    expect(after.players.player.manaPool.GRAY).toBe(8);
    expect(after.clock.remainingMs.player).toBe(437_012);
    expect(after.pendingBoardKeepChoice).toBeUndefined();
  });
  it('gives the treaty to the opposite chooser, mirrors for PvP and lets the bot pick a legal mode',()=>{
    const s=cast(GRAY_TREATY);
    expect(s.state.pendingBoardKeepChoice).toMatchObject({casterId:'player',playerId:'ai'});
    expect(projectStateForSeat(s.state,'ai').pendingBoardKeepChoice).toMatchObject({casterId:'ai',playerId:'player'});
    expect(()=>decide(s,'player','gray-treaty-self-clock')).toThrow();
    expect(()=>decide(s,'ai','forged-choice')).toThrow();
    const forCaster=decide(s,'ai','gray-treaty-self-clock');
    expect(forCaster.players.ai.hero.hp).toBe(29);
    expect(forCaster.clock.remainingMs.player).toBe(587_012);
    const own=decide(s,'ai','gray-treaty-enemy-clock');
    expect(own.players.player.hero.hp).toBe(40);
    expect(own.clock.remainingMs.ai).toBe(702_000);
    expect(computeNextAiAction(s.state,'hard')).toMatchObject({type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai'});
  });
});
