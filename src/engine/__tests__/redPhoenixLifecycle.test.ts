import {describe, expect, it} from 'vitest';
import {
  bounceCreature,
  canBlockAttacker,
  cloneGameState,
  createMatch,
  getCardDef,
  placeMinionInSlot,
  resolveBurnTick,
  resolveDeaths,
  type GameEvent,
  type PlayerId,
} from '@/engine';
import {projectEventsForSeat, projectStateForSeat} from '../../../server/projection';

const phoenixId = 'red-rework-phoenix';
const eggId = 'red-rework-phoenix-egg';
const make = () => createMatch({playerDeckId:'red_deck', aiDeckId:'gray_deck', aiDifficulty:'normal', seed:21}).state;

describe('red Phoenix lifecycle', () => {
  it('replaces a killed Phoenix in the same slot, even on a full board, without graveyard resources', () => {
    const state = make(), events: GameEvent[] = [];
    const player = state.players.player;
    const phoenixCard = getCardDef(phoenixId);
    expect(phoenixCard).toMatchObject({cost:18, attack:9, health:1, rarity:'LEGENDARY', manaCost:{colored:{RED:18},generic:0}});
    expect(phoenixCard.keywords).toEqual(expect.arrayContaining(['FLYING','HASTE']));
    for (let slot=0; slot<player.board.length; slot++) {
      placeMinionInSlot(state, 'player', slot===3 ? phoenixCard : getCardDef('iron_golem'), 'piece-'+slot, slot);
    }
    resolveDeaths(state, events, new Set(['piece-3']));
    const egg = player.board[3]!;
    const attacker = placeMinionInSlot(state, 'ai', getCardDef('iron_golem'), 'attacker', 3);
    expect(egg).toMatchObject({cardId:eggId, attack:0, health:9, slotIndex:3, statuses:{burn:3}});
    expect(egg.instanceId).not.toBe('piece-3');
    expect(canBlockAttacker(egg, attacker, state)).toBe(false);
    expect(player.resources.RED).toBe(0);
    expect(player.graveyard).toHaveLength(0);
    expect(events.map(e => e.type)).toEqual(['MINION_DIED','FINAL_TRIGGER_FIRED','MINION_SUMMONED','STATUS_APPLIED']);
    expect(events[2]).toMatchObject({cardId:eggId, isToken:true});
  });

  it('ticks three damage at a time, hatches on lethal, and can repeat', () => {
    const state = make(), events: GameEvent[] = [];
    const owner: PlayerId = 'ai';
    placeMinionInSlot(state, owner, getCardDef(phoenixId), 'phoenix', 5).health = 0;
    resolveDeaths(state, events);
    const egg = state.players.ai.board[5]!;
    const mirrored = projectStateForSeat(state, 'ai').players.player.board[5]!;
    expect(mirrored.statuses.burnStacks?.[0]).toMatchObject({sourcePlayerId:'player',permanent:true});
    const projected = projectEventsForSeat(events, 'ai', state);
    expect(projected.find(e => e.type==='MINION_SUMMONED')).toMatchObject({playerId:'player',cardId:eggId,slotIndex:5});
    resolveBurnTick(state, owner, 15_000, events);
    expect(egg.health).toBe(6);
    expect(egg.statuses.burn).toBe(3);
    const replay = cloneGameState(state);
    for (const target of [state,replay]) {
      const nextEvents: GameEvent[] = [];
      for (let t=0; t<2; t++) {
        resolveBurnTick(target,'player',10_000,nextEvents);
        resolveDeaths(target,nextEvents);
      }
      const phoenix=target.players.ai.board[5]!;
      expect(phoenix).toMatchObject({cardId:phoenixId,attack:9,health:1,slotIndex:5,statuses:{burn:0}});
      expect(phoenix.keywords).toContain('FLYING');
      expect(phoenix.instanceId).not.toBe(egg.instanceId);
      expect(target.players.ai.graveyard).toHaveLength(0);
      expect(target.players.ai.resources.RED).toBe(0);
      resolveDeaths(target,nextEvents,new Set([phoenix.instanceId]));
      expect(target.players.ai.board[5]?.cardId).toBe(eggId);
    }
    expect(state).toEqual(replay);
  });

  it('does not replace a Phoenix that went back to hand instead of dying', () => {
    const state=make(), events: GameEvent[]=[];
    placeMinionInSlot(state, 'player', getCardDef(phoenixId), 'phoenix', 2);
    bounceCreature(state,'phoenix',events);
    resolveDeaths(state,events);
    expect(state.players.player.board[2]).toBeNull();
    expect(state.players.player.hand.find(card=>card.instanceId==='phoenix')).toMatchObject({cardId:phoenixId});
    expect(events.some(e=>e.type==='MINION_DIED'||e.type==='MINION_SUMMONED')).toBe(false);
  });
});
