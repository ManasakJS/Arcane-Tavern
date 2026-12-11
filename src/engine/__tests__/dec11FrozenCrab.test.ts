import { describe, expect, it } from 'vitest';
import {
  applyDamage, applyStatus, canAttackCreature, canBlockAttacker, cloneGameState,
  createMatch, getCardDef, isFrozen, placeMinionInSlot, resolveEffects,
  resolveStatusEndOfTurn, type GameEvent,
} from '../index';
import { projectEventsForSeat, projectStateForSeat } from '../../../server/projection';

const crabId = 'dec11-blue-062';
const target = { kind: 'MINION', instanceId: 'crab' } as const;
function setup() {
  const { state } = createMatch({ playerDeckId: 'blue_deck', aiDeckId: 'red_deck', aiDifficulty: 'normal', seed: 62 });
  const events: GameEvent[] = [];
  state.phase = 'PLAYING';
  state.turnStep = 'MAIN_1';
  state.activePlayer = 'player';
  const crab = placeMinionInSlot(state, 'player', getCardDef(crabId), 'crab', 0, undefined, events);
  crab.summoningSickness = false;
  const attacker = placeMinionInSlot(state, 'ai', getCardDef('iron_golem'), 'golem', 0);
  return { state, events, crab, attacker };
}

describe('Frozen Giant Crab (blue row 62)', () => {
  it('is a rare 3/6 blue 4 and its innate lock survives turns, cleanup, cloning, and PvP mirroring', () => {
    const { state, events, crab, attacker } = setup();
    expect(getCardDef(crabId)).toMatchObject({
      name: 'ปูยักษ์แช่แข็ง', attack: 3, health: 6, rarity: 'RARE',
      manaCost: { colored: { BLUE: 4 }, generic: 0 },
    });
    expect(canAttackCreature(state, 'player', 'crab').valid).toBe(false);
    expect(canBlockAttacker(crab, attacker, state)).toBe(false);
    applyStatus(state, 'ai', target, 'freeze', 1, events);
    resolveStatusEndOfTurn(state, 'player', events);
    expect(crab.statuses.freeze).toBe(0);
    applyStatus(state, 'ai', target, 'freeze', 1, events);
    resolveEffects(state, 'player', getCardDef(crabId), crab.instanceId, target, events, 0, [
      { type: 'REMOVE_CREATURE_STATUS', status: 'freeze', amount: 'ALL' },
    ]);
    expect(crab.statuses.freeze).toBe(0);
    expect(crab.statuses.innateFreeze).toBe(true);
    expect(cloneGameState(state).players.player.board[0]?.statuses.innateFreeze).toBe(true);
    expect(projectStateForSeat(state, 'ai').players.ai.board[0]?.statuses.innateFreeze).toBe(true);
  });

  it('requires positive HP loss from a card with printed red mana', () => {
    const { state, events, crab, attacker } = setup();
    crab.armor = 1;
    expect(applyDamage(state, 'ai', undefined, 'lightning_bolt', target, 1, events)).toBe(0);
    expect(applyDamage(state, 'ai', undefined, undefined, target, 1, events)).toBe(1);
    expect(applyDamage(state, 'ai', undefined, 'iron_golem', target, 1, events)).toBe(1);
    expect(isFrozen(crab.statuses)).toBe(true);
    expect(applyDamage(state, 'ai', undefined, 'lightning_bolt', target, 1, events)).toBe(1);
    expect(isFrozen(crab.statuses)).toBe(false);
    expect(canAttackCreature(state, 'player', 'crab').valid).toBe(true);
    expect(canBlockAttacker(crab, attacker, state)).toBe(true);
    expect(projectEventsForSeat(events, 'ai', state)).toContainEqual(expect.objectContaining({
      type: 'STATUS_REMOVED', status: 'freeze', innateFreeze: true, sourcePlayerId: 'player',
    }));
    applyStatus(state, 'ai', target, 'burn', 1, events);
    expect(crab.statuses.burn).toBe(1);
  });

  it('recognizes the printed red X symbol as red cost', () => {
    const { state, events, crab } = setup();
    applyDamage(state, 'ai', undefined, 'blaze_x_invocation', target, 1, events);
    expect(isFrozen(crab.statuses)).toBe(false);
  });

  it('consumes the entire first Burn attempt without Combustion but preserves ordinary Freeze', () => {
    const { state, events, crab } = setup();
    applyStatus(state, 'ai', target, 'freeze', 2, events);
    const hp = crab.health;
    applyStatus(state, 'ai', target, 'burn', 4, events);
    expect(crab.statuses.innateFreeze).toBeUndefined();
    expect(crab.statuses.freeze).toBe(2);
    expect(crab.statuses.burn).toBe(0);
    expect(crab.health).toBe(hp);
    expect(events.some(event => event.type === 'STATUS_EVOLVED')).toBe(false);
    applyStatus(state, 'ai', target, 'burn', 1, events);
    expect(crab.statuses.burn).toBe(1);
  });
});
