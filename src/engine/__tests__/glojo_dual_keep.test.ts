import {describe, expect, it, vi} from 'vitest';
import {createMatch, createEmptyStatuses, createEmptyManaPool, dispatchAction,
  computeNextAiAction, resolveMandatoryChoiceOnTimeout, type CardDefinition,
  type GameState, type MinionInstance, type PlayerId, MAX_HAND_SIZE} from '@/engine';
import {projectStateForSeat, remapActionFromClient} from '../../../server/projection';

vi.mock('../cardRegistry', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../cardRegistry')>();
  const fixture = (id: string): CardDefinition | undefined => {
    const black = id === 'glo-ctl-blk-02';
    const gray = id === 'glo-clr-gry-03';
    if (!black && !gray && id !== 'glo-clr-yel-03') return undefined;
    const color = black ? 'BLACK' : gray ? 'GRAY' : 'YELLOW';
    const cost = black ? 6 : gray ? 8 : 7;
    return {id, name:id, nameEn:id, type:'SORCERY', color, colors:[color], cost,
      targetRequirement:'NONE', manaCost:{colored:{[color]:1},generic:cost-1}, rarity:black?'EPIC':'LEGENDARY',
      effects:[black ? {type:'BOTH_CHOOSE_SURVIVORS', limit:2, outcome:'DESTROY'}
        : gray ? {type:'BOTH_CHOOSE_SURVIVORS', limit:2, outcome:'PHASE', opponentMustMaximize:true, casterMustMaximize:true}
        : {type:'BOTH_CHOOSE_SURVIVORS', limit:3, outcome:'BOUNCE', opponentMustMaximize:true}],
      description:'', keywords:[], collectible:true,
      art:{theme:'nature', emblem:'test', accentColor:'#000', bgGradient:'#000'}};
  };
  return {...actual, getCardDef:(id:string) => fixture(id) ?? actual.getCardDef(id),
    findCardDef:(id:string) => fixture(id) ?? actual.findCardDef(id)};
});

function minion(id:string, ownerId:PlayerId, slotIndex:number):MinionInstance {
  return {instanceId:id, cardId:slotIndex===1?'chrono_warden_golem':'squire_token', ownerId, slotIndex,
    attack:slotIndex+2, health:5, maxHealth:5, baseAttack:2,baseHealth:5, armor:1, keywords:[],
    tapped:false,summoningSickness:false,activatedUsedThisTurn:false, tempAttackBonus:0,
    tempHealthBonus:0,tempKeywords:[],statuses:createEmptyStatuses()};
}

function scene(id:string,caster:PlayerId='player') {
  const {state} = createMatch({playerDeckId:'green_deck',aiDeckId:'green_deck', aiDifficulty:'normal',seed:42});
  state.activePlayer=caster;
  state.clock.activeClockPlayer=caster;
  state.phase='PLAYING'; state.turnStep='MAIN_1';
  for(const side of ['player','ai'] as const){
    state.players[side].hand=[];
    state.players[side].board = state.players[side].board.map((_,i) => i<4?minion(side+i,side,i):null);
  }
  state.players[caster].hand=[{instanceId:'spell',cardId:id}];
  state.players[caster].manaPool={...createEmptyManaPool(), BLACK:10,YELLOW:10,GRAY:10};
  return dispatchAction(state,{type:'PLAY_CARD',playerId:caster,instanceId:'spell'});
}

const keep=(s:GameState, playerId:PlayerId, ...instanceIds:string[]) =>
  dispatchAction(s,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId,instanceIds});

describe('dual-owner keep selection', () => {
  it.each(['player','ai'] as const)('caster %s chooses first privately, then one death batch resolves both sides', caster => {
    const other = caster==='player'?'ai':'player';
    const {state,events}=scene('glo-ctl-blk-02',caster);
    expect(events.some(e=>e.type==='MINION_DIED')).toBe(false);
    expect(state.clock.activeClockPlayer).toBe(caster);
    expect(() => keep(state,other)).toThrow();
    expect(() => keep(state,caster,other+'0')).toThrow();
    expect(() => keep(state,caster,caster+'0',caster+'0')).toThrow();
    expect(() => keep(state,caster,caster+'0',caster+'2',caster+'3')).toThrow();
    expect(() => dispatchAction(state,{type:'END_TURN',playerId:caster})).toThrow();
    const handoff=keep(state,caster,caster+'0');
    expect(handoff.events).toEqual([]);
    expect(handoff.state.players.player.board).toEqual(state.players.player.board);
    expect(handoff.state.players.ai.board).toEqual(state.players.ai.board);
    expect(handoff.state.clock.activeClockPlayer).toBe(other);
    for (const seat of ['player','ai'] as const) {
      const projected=projectStateForSeat(handoff.state,seat).pendingBoardKeepChoice;
      expect(projected?.casterKept).toBeUndefined();
      expect(projected?.playerId).toBe(seat===other?'player':'ai');
    }
    const {state:done,events:results}=dispatchAction(handoff.state,remapActionFromClient({
      type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:[other+'3'],
    },other));
    expect(done.pendingBoardKeepChoice).toBeUndefined();
    expect(done.clock.activeClockPlayer).toBe(caster);
    expect(done.players[caster].board.filter(Boolean).map(m=>m!.instanceId)).toEqual([caster+'0']);
    expect(done.players[other].board.filter(Boolean).map(m=>m!.instanceId)).toEqual([other+'3']);
    const lastDeath=results.map(e=>e.type).lastIndexOf('MINION_DIED');
    expect(results.filter(e=>e.type==='MINION_DIED')).toHaveLength(6);
    expect(results.findIndex(e=>e.type==='FINAL_TRIGGER_FIRED')).toBeGreaterThan(lastDeath);
  });

  it('Yellow opponent keeps exactly maximum; owner may keep fewer; normal full-hand bounce does not cause death', () => {
    const {state}=scene('glo-clr-yel-03');
    state.players.player.hand=Array.from({length:MAX_HAND_SIZE},(_,i)=>({instanceId:'full'+i,cardId:'iron_golem'}));
    const first=keep(state,'player');
    expect(() => keep(first.state,'ai','ai0','ai1')).toThrow();
    const next=keep(first.state,'ai','ai0','ai1','ai2');
    expect(next.state.players.player.board.every(m=>!m)).toBe(true);
    expect(next.state.players.player.hand).toHaveLength(MAX_HAND_SIZE);
    expect(next.state.players.ai.hand).toEqual([{instanceId:'ai3',cardId:'squire_token'}]);
    expect(next.events.filter(e=>e.type==='CREATURE_BOUNCED')).toHaveLength(5);
    expect(next.events.some(e=>e.type==='MINION_DIED'||e.type==='FINAL_TRIGGER_FIRED')).toBe(false);
  });

  it('Gray requires both owners to keep the maximum and phases the rest until each owner starts', () => {
    const {state}=scene('glo-clr-gry-03');
    expect(() => keep(state,'player','player0')).toThrow();
    const first=keep(state,'player','player0','player1');
    expect(() => keep(first.state,'ai','ai0')).toThrow();
    const phase=keep(first.state,'ai','ai0','ai1');
    expect(phase.events.filter(e=>e.type==='CREATURE_PHASED_OUT')).toHaveLength(4);
    expect(phase.events.some(e=>e.type==='MINION_DIED')).toBe(false);
    expect(phase.state.players.player.phasedOut).toHaveLength(2);
    expect(phase.state.players.ai.phasedOut).toHaveLength(2);
    phase.state.turnStep='MAIN_2';
    const next=dispatchAction(phase.state,{type:'END_TURN',playerId:'player'});
    expect(next.state.players.player.phasedOut).toHaveLength(2);
    expect(next.state.players.ai.phasedOut).toHaveLength(0);
    expect(next.state.players.ai.board[2]?.instanceId).toBe('ai2');
  });

  it('timeout resolves one seat at a time, advances to bot/next choice and cannot bypass final application', () => {
    const {state}=scene('glo-ctl-blk-02');
    state.clock.turnRemainingMs=5;
    const one=dispatchAction(state,{type:'TICK_CLOCK',deltaMs:5});
    expect(one.state.pendingBoardKeepChoice).toMatchObject({playerId:'ai',casterKept:['player0','player1']});
    expect(one.state.activePlayer).toBe('player');
    expect(one.state.clock.turnRemainingMs).toBeGreaterThan(5);
    const ai=computeNextAiAction(one.state);
    expect(ai).toMatchObject({type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai'});
    const two=resolveMandatoryChoiceOnTimeout(one.state);
    expect(two.state.pendingBoardKeepChoice).toBeUndefined();
    expect(two.state.players.player.board.filter(Boolean)).toHaveLength(2);
    expect(two.state.players.ai.board.filter(Boolean)).toHaveLength(2);
    expect(two.state.activePlayer).toBe('player');
    expect(two.state.turnStep).toBe('MAIN_1');
  });

  it('clears choices when conceding or exhausting the match clock', () => {
    const {state}=scene('glo-ctl-blk-02');
    const concede=dispatchAction(state,{type:'CONCEDE',playerId:'ai'});
    expect(concede.state.pendingBoardKeepChoice).toBeUndefined();
    state.clock.remainingMs.player=2;
    const expired=dispatchAction(state,{type:'TICK_CLOCK',deltaMs:3});
    expect(expired.state.pendingBoardKeepChoice).toBeUndefined();
    expect(expired.state.phase).toBe('GAME_OVER');
  });
});
