import { describe, it, expect } from 'vitest';
import { getCardDef } from '../cardRegistry';
import { createMatch, dispatchAction } from '../reducer';
import { emitClockUpdated, placeMinionInSlot, returnPhasedCreatures, phaseCreature, putPhasedCreatureBack } from '../effects';
import { GRAY_V2_HEIR_ID, initializeGrayV2Heir, settleGrayV2HeirClock } from '../grayV2Heir';
import type { GameEvent } from '../events';
import { nextInt } from '../rng';

function seedFor(value:number){
  for(let seed=1;seed<1_000_000;seed++)if(nextInt(seed,2).value===value)return seed;
  throw Error('no seed');
}
const setup=()=>{
  const s=createMatch({playerDeckId:'gray_deck',aiDeckId:'red_deck',aiDifficulty:'hard',seed:123}).state;
  Object.assign(s,{phase:'PLAYING',turnStep:'MAIN_1',activePlayer:'player',turnNumber:8});
  s.players.player.board.fill(null);s.players.ai.board.fill(null);
  s.clock.remainingMs.player=120_000;s.clock.remainingMs.ai=120_000;
  const m=placeMinionInSlot(s,'player',getCardDef(GRAY_V2_HEIR_ID),'heir',3);
  initializeGrayV2Heir(s,m);
  return {s,m};
};
describe('Gray V2 Heir clock marker',()=>{
  it('records chess clock, no ETB phase, one roll per downward crossing, returns pristine 5/5',()=>{
    const {s,m}=setup(),e:GameEvent[]=[];
    expect(m.timeHeirAt).toBe(120_000);
    const clock=(ms:number)=>{s.clock.remainingMs.player=ms;settleGrayV2HeirClock(s,e);};
    s.rngState=seedFor(0);clock(120_000);clock(119_999);
    expect(s.players.player.board[3]).toBe(m);expect(e).toHaveLength(0);
    m.attack=13;m.health=2;m.maxHealth=9;m.armor=4;m.keywords.push('FLYING','HASTE');
    m.tempAttackBonus=2;m.statuses.burn=4;m.statuses.sleep=1;
    clock(130_000);expect(m.timeHeirArmed).toBe(true);
    s.rngState=seedFor(0);clock(119_999);
    expect(s.players.player.board[3]).toBe(null);
    expect(s.players.player.phasedOut[0]?.minion.timePhase).toBe('HEIR');
    const r=s.rngState;
    clock(119_998);clock(119_997);expect(s.rngState).toBe(r);
    s.activePlayer='ai';s.turnNumber++;returnPhasedCreatures(s,'player',e,'START');
    expect(s.players.player.phasedOut).toHaveLength(1);
    s.activePlayer='player';s.turnNumber++;clock(140_000);s.rngState=seedFor(0);clock(120_000);
    expect(s.players.player.phasedOut).toHaveLength(0);
    const returned=s.players.player.board[3]!;
    expect(returned).toMatchObject({instanceId:'heir',attack:5,health:5,maxHealth:5,armor:0,keywords:[],
      timeHeirAt:120_000,timeHeirArmed:false,tempAttackBonus:0,tempHealthBonus:0,statuses:{burn:0,sleep:0}});
    expect(e.filter(event=>event.type==='CREATURE_PHASED_OUT')).toHaveLength(1);
    expect(e.filter(event=>event.type==='CREATURE_PHASED_IN')).toHaveLength(1);
  });
  it('real clock update and reducer tick cross the marker in one action',()=>{
    const {s}=setup();s.clock.activeClockPlayer='player';s.clock.turnRemainingMs=15_000;
    s.clock.remainingMs.player=121_000;emitClockUpdated(s,[]);
    s.rngState=seedFor(0);
    const out=dispatchAction(s,{type:'TICK_CLOCK',deltaMs:1_001});
    expect(out.state.players.player.phasedOut.some(p=>p.minion.instanceId==='heir')).toBe(true);
    expect(out.events).toContainEqual(expect.objectContaining({type:'CREATURE_PHASED_OUT',instanceId:'heir'}));
    expect(out.state.clock.remainingMs.player).toBe(119_999);
  });
  it('a separate forced phase return also strips all prior buffs, keywords and phase rewards',()=>{
    const {s,m}=setup();const events:GameEvent[]=[];
    m.attack=17;m.maxHealth=20;m.health=12;m.keywords.push('REACH');m.statuses.burn=3;
    phaseCreature(s,m.instanceId,events,{turns:4,bonusAttack:7,bonusHealth:7,grantOnReturn:'HASTE'});
    const entry=s.players.player.phasedOut.shift()!;
    putPhasedCreatureBack(s,'player',entry,3,events);
    expect(s.players.player.board[3]).toBe(m);
    expect(m).toMatchObject({attack:5,health:5,maxHealth:5,keywords:[],statuses:{burn:0},timeHeirAt:120_000});
  });
  it('failed toss consumes the crossing and rolls only when clock crosses again',()=>{
    const {s,m}=setup(),e:GameEvent[]=[];
    s.clock.remainingMs.player=130_000;settleGrayV2HeirClock(s,e);
    s.rngState=seedFor(1);s.clock.remainingMs.player=120_000;settleGrayV2HeirClock(s,e);
    const r=s.rngState;settleGrayV2HeirClock(s,e);
    expect(s.rngState).toBe(r);expect(s.players.player.board[3]).toBe(m);expect(e).toHaveLength(0);
    s.clock.remainingMs.player=121_000;settleGrayV2HeirClock(s,e);
    s.rngState=seedFor(0);s.clock.remainingMs.player=120_000;settleGrayV2HeirClock(s,e);
    expect(s.players.player.phasedOut).toHaveLength(1);
  });
});
