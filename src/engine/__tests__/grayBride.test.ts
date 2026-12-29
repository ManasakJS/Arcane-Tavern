import { describe, expect, it } from 'vitest';
import { getCardDef } from '../cardRegistry';
import { placeMinionInSlot } from '../effects';
import { resolveGrayBrideEndTurn } from '../grayBride';
import { advanceGrayTempo } from '../grayTempo';
import { createMatch, dispatchAction, endTurnOnTimeout } from '../reducer';
import { nextInt } from '../rng';
import type { GameEvent } from '../events';
import type { GameState, PlayerId } from '../types';

const BRIDE='dec12-gray-058', CHAOS='dec12-gray-059', BOUQUET='gray-v2-141', WORK='gray-v2-142';
function seedForModes(wanted:number[]):number {
  for(let seed=1;seed<1_000_000;seed++){
    const a=nextInt(seed,4);
    if(a.value+2!==wanted.length)continue;
    const pool=[1,2,3,4,5,6,7]; let cursor=a.nextState;
    const modes=wanted.map(()=>{const r=nextInt(cursor,pool.length);cursor=r.nextState;return pool.splice(r.value,1)[0];});
    if(modes.every((n,i)=>n===wanted[i]))return seed;
  }
  throw new Error('No reproducible seed');
}
const add=(s:GameState,owner:PlayerId,id:string,slot:number,card='dawn_squire') => {
  const m=placeMinionInSlot(s,owner,getCardDef(card),id,slot);
  m.summoningSickness=false;
  return m;
};
function setup(modes:number[], place=true) {
  const s=createMatch({playerDeckId:'gray_deck',aiDeckId:'blue_deck',aiDifficulty:'normal',seed:42}).state;
  Object.assign(s,{phase:'PLAYING',turnStep:'MAIN_1',activePlayer:'player',turnNumber:8});
  for(const p of Object.values(s.players)){
    delete p.grayV2Timeline;p.altars=[null,null,null];p.board.fill(null);p.hand=[];p.graveyard=[];p.manaPool.GRAY=35;p.manaPool.WHITE=20;p.resources.GRAY=20;
    p.deck=Array.from({length:6},(_,i)=>({instanceId:p.id+'-d'+i,cardId:'dawn_squire'}));
  }
  if(place)add(s,'player','bride',3,BRIDE);
  s.rngState=seedForModes(modes);
  return s;
}
const end=(s:GameState,playerId:PlayerId='player') =>dispatchAction(s,{type:'END_TURN',playerId});
function trigger(s:GameState):GameEvent[]{
  const e:GameEvent[]=[];s.players.player.grayV2LastOwnTurnWasAfk=true;
  resolveGrayBrideEndTurn(s,'player',e);return e;
}

describe('Gray V2 AFK Bride',()=>{
  it('gains 30s and seeded distinct +0/+4 and permanent Flying; actual random attack damages enemy',()=>{
    const s=setup([1,3]), a=add(s,'player','ally',1), b=add(s,'ai','enemy',1);
    // The ally is the only valid attacker; the Bride cannot attack while asleep.
    s.players.player.board[3]!.statuses.sleep=1;
    a.attack=6;
    const priorClock=s.clock.remainingMs.player, priorHp=s.players.ai.hero.hp;
    const out=trigger(s);
    expect(getCardDef(BRIDE)).toMatchObject({attack:0,health:6,rarity:'LEGENDARY',collectible:true,manaCost:{colored:{GRAY:4},generic:0}});
    expect(s.clock.remainingMs.player).toBe(priorClock+30_000);
    const p=s.players.player;
    // Dawn Squire has real Combat Wear (-1 HP on attack), proving combat was not fake damage.
    expect(p.board[1]?.maxHealth).toBe(a.baseHealth+4-1);
    expect(p.board[3]?.maxHealth).toBe(10);
    expect(p.board[1]?.keywords).toContain('FLYING');
    expect(p.board[1]?.keywords).not.toContain('HASTE');
    expect(s.players.ai.board[1]?.maxHealth).toBe(b.maxHealth);
    expect(s.players.ai.board[1]?.keywords).not.toContain('FLYING');
    expect(out).toContainEqual(expect.objectContaining({type:'ATTACKERS_CONFIRMED',attackerInstanceIds:['ally']}));
    expect(s.players.ai.hero.hp).toBeLessThan(priorHp);
  });
  it('phases 1–4 other allies, never enemies; return uses both sides global turn boundaries',()=>{
    const s=setup([2,7]);
    for(const i of [0,1,2,4,5]) add(s,'player','ally'+i,i);
    add(s,'ai','enemy',1);
    const out=trigger(s), p=s.players.player;
    const phases=out.filter(e=>e.type==='CREATURE_PHASED_OUT');
    expect(phases.length).toBeGreaterThanOrEqual(1);expect(phases.length).toBeLessThanOrEqual(4);
    expect(new Set(phases.map(e=>e.instanceId)).size).toBe(phases.length);
    expect(phases.every(e=>e.ownerId==='player'&&e.instanceId!=='bride'&&e.turns>=1&&e.turns<=4)).toBe(true);
    expect(p.phasedOut.every(e=>e.grayTempoDueTurn===s.turnNumber+e.turnsRemaining)).toBe(true);
    expect(s.players.ai.board[1]?.instanceId).toBe('enemy');
    expect(p.graveyard).toHaveLength(0);
    for(let t=1;t<=4;t++){
      const expected=p.phasedOut.filter(e=>e.grayTempoDueTurn===8+t).map(e=>e.minion.instanceId);
      s.turnNumber=8+t;s.activePlayer=t%2?'ai':'player';
      const e:GameEvent[]=[];advanceGrayTempo(s,e);
      for(const instanceId of expected)expect(e).toContainEqual(expect.objectContaining({type:'CREATURE_PHASED_IN',instanceId}));
    }
    expect(p.phasedOut).toHaveLength(0);
    expect(p.hand).toContainEqual(expect.objectContaining({cardId:WORK,createdToken:true}));
  });
  it('per tap grants both 3–4 HP and armor; already-tapped allies cannot generate a reward',()=>{
    const s=setup([4,7]);add(s,'player','ally',1);add(s,'player','already',2).tapped=true;
    s.players.player.hero.hp=10;const hp=s.players.player.hero.hp, armor=s.players.player.hero.armor;
    trigger(s);
    expect(s.players.player.board[1]?.tapped).toBe(true);expect(s.players.player.board[3]?.tapped).toBe(true);
    const healed=s.players.player.hero.hp-hp, armored=s.players.player.hero.armor-armor;
    expect(healed).toBeGreaterThanOrEqual(6);expect(healed).toBeLessThanOrEqual(8);expect(armored).toBe(healed);
  });
  it('modifies bounced hand card permanently; Bouquet free-cast does not consume original Chaos card or mana',()=>{
    const s=setup([5,6]);add(s,'player','ally',2);add(s,'ai','enemy',2);
    s.players.player.hand=[{instanceId:'actual-chaos',cardId:CHAOS}];
    const b=s.players.player.board[3]!;b.attack=5;b.maxHealth=10;b.health=3;b.tempAttackBonus=1;
    const out=trigger(s),p=s.players.player;
    expect(p.hand).toContainEqual(expect.objectContaining({instanceId:'bride',cardId:BRIDE,handAttackBonus:8,handHealthBonus:8}));
    expect(p.hand.some(c=>c.instanceId==='actual-chaos')).toBe(true);
    expect(p.manaPool.GRAY).toBe(35);
    expect(out).toContainEqual(expect.objectContaining({type:'SPELL_CAST',playerId:'player',cardId:BOUQUET}));
    expect(out.some(e=>e.type==='SPELL_CAST'&&e.cardId===CHAOS)).toBe(false);
    expect(out.filter(e=>e.type==='CREATURE_LEFT_BOARD'&&e.destination==='EXILE')).toHaveLength(2);
  });
  it('idle manual and guideline timeout qualify, played card does not',()=>{
    for(const mode of ['manual','timeout','active-timeout'] as const){
      const s=setup([1,7]),clock=s.clock.remainingMs.player;
      s.players.player.hand=[{instanceId:'spell',cardId:'gray-v2-031'}];
      let state=s;
      if(mode==='active-timeout') state=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'spell'}).state;
      const out=mode==='manual'?end(state):endTurnOnTimeout(state,'player');
      const qualifies=mode!=='active-timeout';
      expect(out.state.players.player.board[3]?.maxHealth).toBe(qualifies?10:6);
      expect(out.state.players.player.hand.some(c=>c.cardId===WORK)).toBe(qualifies);
      expect(out.state.clock.remainingMs.player>=clock+30_000).toBe(qualifies);
    }
  });
  it('only watches active owner and does not reward the turn that played Bride',()=>{
    const s=setup([1,7],false);s.players.player.hand=[{instanceId:'new-bride',cardId:BRIDE}];
    const played=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'new-bride',slotIndex:3});
    expect(end(played.state).state.players.player.board[3]?.health).toBe(6);
    const enemyEnd=end({...played.state,activePlayer:'ai'},'ai');
    expect(enemyEnd.state.players.player.board[3]?.maxHealth).toBe(6);
  });
});
