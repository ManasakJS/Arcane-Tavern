import {describe, expect, it} from 'vitest';
import {bounceCreature, cloneGameState, createMatch, getCardDef, placeMinionInSlot, resolveEffects,
  returnPhasedCreatures, phaseCreature, setBurnStacks, startTurn, type GameEvent} from '@/engine';
import {projectStateForSeat} from '../../../server/projection';

const make = () => createMatch({playerDeckId:'red_deck', aiDeckId:'gray_deck', aiDifficulty:'normal', seed:22}).state;
const creature = getCardDef('iron_golem');

describe('Searing Center', () => {
  it('burns both center occupants once per aura and new entrants through the next overall turn', () => {
    const state = make();
    const events: GameEvent[] = [];
    state.turnNumber = 8;
    const left = placeMinionInSlot(state,'player',creature,'left',3);
    const right = placeMinionInSlot(state,'ai',creature,'right',3);
    const flank = placeMinionInSlot(state,'ai',creature,'flank',2);
    resolveEffects(state,'player',getCardDef('red-rework-searing-center'),'source',undefined,events);
    for (const center of [left,right]) {
      expect(center.statuses.burnStacks).toEqual([expect.objectContaining({sourcePlayerId:'player',permanent:true})]);
    }
    expect(flank.statuses.burn).toBe(0);
    expect(projectStateForSeat(state,'ai').searingCenterAuras).toEqual([{sourcePlayerId:'ai',throughTurn:9,seenInstanceIds:[]}]);
    const cloned = cloneGameState(state);
    cloned.searingCenterAuras![0].seenInstanceIds.push('unrelated');
    expect(state.searingCenterAuras![0].seenInstanceIds).not.toContain('unrelated');

    setBurnStacks(left.statuses,[],'player');
    phaseCreature(state,'left',events,{returnAt:'END'});
    returnPhasedCreatures(state,'player',events,'END');
    expect(state.players.player.board[3]?.statuses.burn).toBe(0);
    state.turnNumber = 9;
    bounceCreature(state,'right',events);
    const newcomer = placeMinionInSlot(state,'ai',creature,'new',3);
    expect(newcomer.statuses.burnStacks).toEqual([expect.objectContaining({sourcePlayerId:'player',permanent:true})]);
    state.turnNumber = 10;
    startTurn(state,'player',events);
    expect(state.searingCenterAuras).toBeUndefined();
    expect(newcomer.statuses.burn).toBe(1);
    bounceCreature(state,'left',events);
    expect(placeMinionInSlot(state,'player',creature,'late',3).statuses.burn).toBe(0);
  });

  it('applies when moving onto an active center, and does not duplicate upon moving back', () => {
    const state = make();
    const events: GameEvent[] = [];
    const m = placeMinionInSlot(state,'player',creature,'mover',2);
    const spell = getCardDef('red-rework-searing-center');
    resolveEffects(state,'player',spell,'source',undefined,events);
    for (const slot of [3, 2, 3]) {
      resolveEffects(state,'player',spell,'move',{kind:'MINION',instanceId:'mover'},events,
        0,[{type:'MOVE_CREATURE_ADJACENT',armor:0}],slot);
      expect(m.slotIndex).toBe(slot);
      expect(m.statuses.burn).toBe(1);
    }
  });
  it('adds one permanent stack per overlapping aura, and respects Burn immunity', () => {
    const state = make();
    const events: GameEvent[] = [];
    const immune = placeMinionInSlot(state,'player',getCardDef('red-rework-flame-eater'),'immune',3);
    const target = placeMinionInSlot(state,'ai',creature,'target',3);
    const spell = getCardDef('red-rework-searing-center');
    resolveEffects(state,'player',spell,'source1',undefined,events);
    resolveEffects(state,'ai',spell,'source2',undefined,events);
    expect(immune.statuses.burn).toBe(0);
    expect(target.statuses.burnStacks?.map(s=>[s.sourcePlayerId,s.permanent])).toEqual([
      ['player',true], ['ai',true],
    ]);
  });

});
