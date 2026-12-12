import { describe, expect, it, vi } from 'vitest';
import mapping from '../../glojo/creature-triggers.json';
import { handleConfirmAttackers, resolveCombatDamage } from '../combat';
import { getEffectiveCreatureStats } from '../positioning';
import { cleanupEndOfTurn, cloneGameState, resolveDeaths, startTurn } from '../effects';
import { createMatch, createEmptyStatuses, dispatchAction } from '../index';
import type { CardDefinition, MinionInstance, PlayerId } from '../types';
import type { GameEvent } from '../events';

vi.mock('../cardRegistry', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../cardRegistry')>();
  const fixture = (id: string): CardDefinition | undefined => {
    const card = mapping.cards[id as keyof typeof mapping.cards];
    const token = mapping.tokens[id as keyof typeof mapping.tokens];
    if (!card && !token) return undefined;
    return { ...actual.getCardDef('iron_golem'), id, ...(card ?? token) } as CardDefinition;
  };
  return {
    ...actual,
    getCardDef: (id: string) => fixture(id) ?? actual.getCardDef(id),
    getCardDefView: (id: string) => fixture(id) ?? actual.getCardDefView(id),
    findCardDefView: (id: string) => fixture(id) ?? actual.findCardDefView(id),
    findCardDef: (id: string) => fixture(id) ?? actual.findCardDef(id),
  };
});

function scene() {
  const { state } = createMatch({
    playerDeckId: 'green_deck', aiDeckId: 'green_deck', aiDifficulty: 'normal', seed: 105,
  });
  state.phase = 'PLAYING';
  state.activePlayer = 'player';
  state.turnStep = 'MAIN_1';
  return state;
}

function place(
  state: ReturnType<typeof scene>, ownerId: PlayerId, slotIndex: number,
  id = 'iron_golem', attack = 2, health = 2,
): MinionInstance {
  return state.players[ownerId].board[slotIndex] = {
    cardId: id, instanceId: ownerId + slotIndex, ownerId, slotIndex,
    attack, health, maxHealth: Math.max(health, 1), baseAttack: attack, baseHealth: health,
    armor: 0, keywords: [], statuses: createEmptyStatuses(), tapped: false,
    summoningSickness: false, activatedUsedThisTurn: false,
    tempAttackBonus: 0, tempHealthBonus: 0, tempKeywords: [],
  };
}

describe('GLOJO creature reactions', () => {
  it('awards individual Hyenas for combat deaths only and once per global turn', () => {
    const state = scene();
    const events: GameEvent[] = [];
    const first = place(state, 'player', 0, 'GLO-GRN-017');
    const second = place(state, 'player', 1, 'GLO-GRN-017');
    place(state, 'ai', 0, 'iron_golem', 0, 0);
    resolveDeaths(state, events); // Noncombat destruction, even with a combat window open.
    expect(first.attack).toBe(2);
    const attacker = place(state, 'player', 2, 'iron_golem', 5, 5);
    const blocker = place(state, 'ai', 0, 'iron_golem', 1, 1);
    state.combat = {
      attackingPlayer: 'player', defendingPlayer: 'ai', attackers: [attacker.instanceId],
      blockers: { [attacker.instanceId]: [blocker.instanceId] },
      blockedSnapshot: { [attacker.instanceId]: true }, priorityPlayer: 'player', tricksPassedBy: [],
    };
    resolveCombatDamage(state, events);
    expect(state.players.ai.board[0]).toBeNull();
    expect([first.attack, second.attack]).toEqual([3, 3]);
    place(state, 'ai', 0, 'iron_golem', 0, 0);
    resolveDeaths(state, events, undefined, 'COMBAT');
    expect([first.attack, second.attack]).toEqual([3, 3]);
    state.turnNumber++;
    place(state, 'ai', 0, 'iron_golem', 0, 0);
    resolveDeaths(state, events, undefined, 'COMBAT');
    expect([first.attack, second.attack]).toEqual([4, 4]);
  });

  it('caps Bear reactions across separate batches and does not let simultaneous death save a Bear', () => {
    const state = scene();
    const events: GameEvent[] = [];
    const bear = place(state, 'player', 0, 'GLO-GRN-020', 5, 5);
    const deadBear = place(state, 'player', 1, 'GLO-GRN-020', 5, 0);
    for (const slot of [2, 3, 4, 5]) place(state, 'player', slot, 'iron_golem', 0, 0);
    resolveDeaths(state, events);
    expect([bear.attack, bear.health, bear.maxHealth]).toEqual([8, 8, 8]);
    expect(deadBear.lastDeathReaction).toBeUndefined();
    place(state, 'player', 1, 'iron_golem', 0, 0);
    const next = cloneGameState(state);
    next.turnNumber++;
    resolveDeaths(next, events);
    expect(next.players.player.board[0]?.attack).toBe(9);
    expect(bear.lastDeathReaction?.count).toBe(3);
  });

  it('summons one soldier and does not chain replacement if that token dies again the same turn', () => {
    const state = scene();
    const events: GameEvent[] = [];
    place(state, 'player', 0, 'GLO-YEL-021');
    place(state, 'player', 1, 'iron_golem', 0, 0);
    place(state, 'player', 2, 'iron_golem', 0, 0);
    resolveDeaths(state, events);
    const soldiers = state.players.player.board.filter(piece => piece?.cardId === 'glo_yellow_soldier_token');
    expect(soldiers).toHaveLength(1);
    expect(soldiers[0]).toMatchObject({ attack: 2, health: 2 });
    soldiers[0]!.health = 0;
    resolveDeaths(state, events);
    expect(state.players.player.board.filter(Boolean)).toHaveLength(1);
    expect(state.players.player.graveyard.some(card => card.cardId === 'glo_yellow_soldier_token')).toBe(true);
  });

  it('awards owner-start Emperor buffs to both source and teammates only until end of turn', () => {
    const state = scene();
    const events: GameEvent[] = [];
    place(state, 'player', 0, 'GLO-YEL-023', 10, 12);
    place(state, 'player', 1);
    place(state, 'ai', 0);
    startTurn(state, 'ai', events);
    expect(state.players.player.board[0]?.attack).toBe(10);
    startTurn(state, 'player', events);
    expect(state.players.player.board[0]?.attack).toBe(11);
    expect(state.players.player.board[1]?.attack).toBe(3);
    expect(state.players.ai.board[0]?.attack).toBe(2);
    cleanupEndOfTurn(state, events, 'player');
    expect(state.players.player.board[0]?.attack).toBe(10);
    expect(state.players.player.board[1]?.attack).toBe(2);
  });
});

describe('GLOJO attack and exact-card aura', () => {
  it('permanently buffs each ally at ETB and summons only on confirmed attacks', () => {
    const state = scene();
    place(state, 'player', 0);
    state.players.player.hand = [{ instanceId: 'mammoth', cardId: 'GLO-GRN-022' }];
    state.players.player.manaPool.GRAY = 10;
    const played = dispatchAction(state, {
      type: 'PLAY_CARD', playerId: 'player', instanceId: 'mammoth', slotIndex: 1,
    }).state;
    expect(played.players.player.board[0]).toMatchObject({ attack: 3, health: 3, maxHealth: 3 });
    expect(played.players.player.board.filter(Boolean)).toHaveLength(2);
    const mammoth = played.players.player.board.find(creature => creature?.cardId === 'GLO-GRN-022');
    expect(mammoth).toBeTruthy();
    mammoth!.summoningSickness = false;
    played.turnStep = 'DECLARE_ATTACKERS';
    played.combat = {
      attackingPlayer: 'player', defendingPlayer: 'ai', attackers: [mammoth!.instanceId],
      blockers: {}, blockedSnapshot: {}, priorityPlayer: 'player', tricksPassedBy: [],
    };
    const confirm = () => handleConfirmAttackers(played, { type: 'CONFIRM_ATTACKERS', playerId: 'player' });
    const result = confirm();
    const tokens = result.state.players.player.board.filter(piece => piece?.cardId === 'glo_green_beast_token');
    expect(tokens).toHaveLength(1);
    expect(tokens[0]).toMatchObject({ attack: 2, health: 2, summoningSickness: true });
    expect(result.state.combat?.attackers).not.toContain(tokens[0]!.instanceId);
    for (const [slot, minion] of played.players.player.board.entries()) {
      if (!minion) place(played, 'player', slot);
    }
    expect(confirm().state.players.player.board.some(piece => piece?.cardId === 'glo_green_beast_token')).toBe(false);
  });

  it('buffs the exact allied Wolf ID only, with no self or enemy buff and no permanent mutation', () => {
    const state = scene();
    const wolf = place(state, 'player', 0, 'glo-grn-003');
    const alpha = place(state, 'player', 6, 'GLO-GRN-019');
    const enemy = place(state, 'ai', 0, 'glo-grn-003');
    expect(getEffectiveCreatureStats(state, wolf)).toMatchObject({ attack: 3, health: 3 });
    expect(getEffectiveCreatureStats(state, alpha)).toMatchObject({ attack: 2, health: 2 });
    expect(getEffectiveCreatureStats(state, enemy)).toMatchObject({ attack: 2, health: 2 });
    state.players.player.board[6] = null;
    expect(getEffectiveCreatureStats(state, wolf)).toMatchObject({ attack: 2, health: 2 });
  });
});
