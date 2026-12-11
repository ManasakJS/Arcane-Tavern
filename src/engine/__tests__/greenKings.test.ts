import { describe, expect, it } from 'vitest';
import {
  createEmptyManaPool, createMatch, dispatchAction, getCardDef, getEffectiveCreatureStats,
  placeMinionInSlot, resolveDeaths, type GameEvent,
} from '@/engine';

const king = 'glo-grn-023';
const monkey = 'glo-grn-015';

function castOnBoard(cardId: string) {
  const { state } = createMatch({ playerDeckId: 'green_deck', aiDeckId: 'red_deck', aiDifficulty: 'normal', seed: 23 });
  state.phase = 'PLAYING';
  state.turnStep = 'MAIN_1';
  state.activePlayer = 'player';
  const manaPool = { ...createEmptyManaPool(), GREEN: 12 };
  state.players.player.maxManaPool = { ...manaPool };
  state.players.player.manaPool = { ...manaPool };
  state.players.player.hand = [{ cardId, instanceId: 'king' }];
  const golem = getCardDef('iron_golem');
  placeMinionInSlot(state, 'player', golem, 'ally', 0);
  placeMinionInSlot(state, 'ai', golem, 'enemy', 1);
  const result = dispatchAction(state, { type: 'PLAY_CARD', playerId: 'player', instanceId: 'king', slotIndex: 3 });
  expect(result.state.players.player.board[3]?.cardId).toBe(cardId);
  return { state: result.state, golem };
}

describe('Green kings', () => {
  it('keeps Beast King Haste, Armor Pierce and temporary ETB, but summons nothing when an ally dies', () => {
    const { state, golem } = castOnBoard(king);
    const ally = state.players.player.board[0]!;
    const foe = state.players.ai.board[1]!;
    expect(getEffectiveCreatureStats(state, ally)).toMatchObject({ attack: golem.attack! + 2, maxHealth: golem.health! + 2 });
    expect(getEffectiveCreatureStats(state, foe)).toMatchObject({ attack: golem.attack, maxHealth: golem.health });
    expect(getCardDef(king).keywords).toEqual(expect.arrayContaining(['HASTE', 'ARMOR_PIERCE', 'ETB']));
    expect(getCardDef(king).effects).toEqual([{ type: 'BUFF_ALL_FRIENDLY', attack: 2, health: 2, temporary: true }]);
    expect(getCardDef(king).description).not.toContain('โทเคน');
    ally.health = 0;
    const events: GameEvent[] = [];
    resolveDeaths(state, events);
    expect(state.players.player.board[0]).toBeNull();
    expect(state.players.player.board.some(m => m?.cardId === 'glo-tok-grn-beast')).toBe(false);
    expect(events.some(e => e.type === 'MINION_SUMMONED')).toBe(false);
  });

  it('gives Monkey King Armor Pierce and Laceration, and applies +3/+0 to allies only', () => {
    const { state, golem } = castOnBoard(monkey);
    expect(getCardDef(monkey)).toMatchObject({
      attack: 12, health: 12, onDamageStatuses: { laceration: 1 },
    });
    expect(getCardDef(monkey).keywords).toEqual(expect.arrayContaining(['ARMOR_PIERCE', 'ETB']));
    const ally = state.players.player.board[0]!;
    const foe = state.players.ai.board[1]!;
    expect(getEffectiveCreatureStats(state, ally)).toMatchObject({ attack: golem.attack! + 3, maxHealth: golem.health });
    expect(getEffectiveCreatureStats(state, foe)).toMatchObject({ attack: golem.attack, maxHealth: golem.health });
  });
});
