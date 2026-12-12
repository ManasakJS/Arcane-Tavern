import { describe, expect, it, vi } from 'vitest';
import {
  canPlayCard,
  createEmptyManaPool,
  createEmptyStatuses,
  createMatch,
  dispatchAction,
  getEffectiveCreatureStats,
  getValidTargetsForCard,
  type CardDefinition,
  type GameState,
  type MinionInstance,
  type TargetRef,
} from '@/engine';

type Fixture = Pick<CardDefinition, 'id' | 'targetRequirement' | 'creatureTargetFilter' | 'effects' | 'type' | 'castWindow'>;

const specs = vi.hoisted((): Fixture[] => [
  {id: 'owner-time', type: 'INSTANT', targetRequirement: 'ENEMY_MINION',
    effects: [{type: 'REDUCE_ATTACK', amount: 2, duration: 'NEXT_OWNER_TURN'}]},
  {id: 'center-only', type: 'SORCERY', targetRequirement: 'ENEMY_MINION',
    creatureTargetFilter: {center: true}, effects: [
      {type: 'REDUCE_ATTACK', amount: 3, nightAmount: 2, duration: 'NEXT_OWNER_TURN'}]},
  {id: 'all-enemies', type: 'SORCERY', targetRequirement: 'NONE',
    effects: [{type: 'REDUCE_ATTACK', amount: 2, duration: 'NEXT_OWNER_TURN', target: 'ALL_ENEMY_MINIONS', replaceSameCard: true},
      {type: 'HEAL_HERO', amount: 2}]},
]);

vi.mock('../cardRegistry', async (importOriginal) => {
  const registry = await importOriginal<typeof import('../cardRegistry')>();
  const getFixture = (id: string): CardDefinition | undefined => {
    const fixture = specs.find((c) => c.id === id);
    if (!fixture) return undefined;
    const color = 'GREEN';
    const cost = 1;
    return {
      ...fixture, name: id, nameEn: id, color, colors: [color], cost,
      manaCost: {colored: {[color]: 1}, generic: cost - 1},
      keywords: [], collectible: true, description: '', rarity: 'COMMON',
      art: {theme: 'nature', emblem: 'test', accentColor: '#000', bgGradient: '#000'},
    };
  };
  return {
    ...registry,
    getCardDef: (id: string) => getFixture(id) ?? registry.getCardDef(id),
    getCardDefView: (id: string) => getFixture(id) ?? registry.getCardDefView(id),
    findCardDefView: (id: string) => getFixture(id) ?? registry.findCardDefView(id),
    findCardDef: (id: string) => getFixture(id) ?? registry.findCardDef(id),
  };
});

const ref = (id: string): TargetRef => ({kind: 'MINION', instanceId: id});

function creature(id: string, ownerId: 'player' | 'ai', slotIndex: number,
  overrides: Partial<MinionInstance> = {}): MinionInstance {
  return {instanceId: id, cardId: 'iron_golem', ownerId, slotIndex,
    attack: 2, health: 3, maxHealth: 6, baseAttack: 2, baseHealth: 6, armor: 0, keywords: [],
    tempAttackBonus: 0, tempHealthBonus: 0, tempKeywords: [], statuses: createEmptyStatuses(),
    tapped: false, summoningSickness: false, activatedUsedThisTurn: false, ...overrides};
}

function scene(id: string): GameState {
  const {state} = createMatch({playerDeckId: 'green_deck', aiDeckId: 'green_deck',
    aiDifficulty: 'normal', seed: 42});
  state.phase = 'PLAYING';
  state.activePlayer = 'player';
  state.turnStep = 'MAIN_1';
  state.timeOfDay = 'DAY';
  state.players.player.hand = [{instanceId: 'spell', cardId: id}];
  state.players.player.manaPool = {...createEmptyManaPool(), GREEN: 10, RED: 10, WHITE: 10, BLACK: 10};
  state.players.ai.hand = [];
  return state;
}

function cast(state: GameState, target: TargetRef) {
  return dispatchAction(state, {type: 'PLAY_CARD', playerId: 'player', instanceId: 'spell', target});
}



const atk = (s: GameState, owner: 'player' | 'ai', slot = 0) =>
  getEffectiveCreatureStats(s, s.players[owner].board[slot]!).attack;

function end(s: GameState) {
  return dispatchAction({ ...s, turnStep: 'MAIN_2' }, { type: 'END_TURN', playerId: s.activePlayer }).state;
}

describe('until the end of the affected creature’s next turn', () => {
  it.each(['player', 'ai'] as const)('retains the reduction through the owner’s full upcoming turn (%s)', (owner) => {
    const s = scene('owner-time');
    const caster = owner === 'ai' ? 'player' : 'ai';
    s.activePlayer = caster;
    s.turnNumber = 4;
    s.players.ai.hand = [];
    s.players.player.hand = [];
    s.players[caster].hand = [{ instanceId: 'spell', cardId: 'owner-time' }];
    s.players[caster].manaPool = {...createEmptyManaPool(), GREEN: 10};
    s.players[owner].board[0] = creature('target', owner, 0, { attack: 5 });
    const next = dispatchAction(s, {type: 'PLAY_CARD', playerId: caster, instanceId: 'spell', target: ref('target')}).state;
    expect(atk(s, owner)).toBe(5);
    expect(atk(next, owner)).toBe(3);
    const duringOwnerTurn = end(next);
    expect(duringOwnerTurn.activePlayer).toBe(owner);
    expect(atk(duringOwnerTurn, owner)).toBe(3);
    const expired = end(duringOwnerTurn);
    expect(atk(expired, owner)).toBe(5);
    expect(expired.players[owner].board[0]!.timedAttackReductions).toBeUndefined();
  });

  it('does not expire on the cast turn when that is already the target owner’s turn; stacks and expires independently', () => {
    const s = scene('owner-time');
    s.turnNumber = 4;
    s.players.ai.board[0] = creature('target', 'ai', 0, { attack: 3, tapped: true });
    const first = cast(s, ref('target')).state;
    const ownerTurn = end(first);
    expect(ownerTurn.activePlayer).toBe('ai');
    expect(atk(ownerTurn, 'ai')).toBe(1);
    ownerTurn.turnStep = 'COMBAT_TRICKS';
    ownerTurn.combat = {attackingPlayer: 'ai', defendingPlayer: 'player', attackers: ['target'],
      blockers: {}, blockedSnapshot: {}, priorityPlayer: 'player', tricksPassedBy: []};
    ownerTurn.players.player.hand.push({instanceId: 'spell', cardId: 'owner-time'});
    const second = cast(ownerTurn, ref('target')).state;
    expect(atk(second, 'ai')).toBe(0);
    expect(atk(ownerTurn, 'ai')).toBe(1);
    const afterOldExpiry = end(second);
    expect(atk(afterOldExpiry, 'ai')).toBe(1);
    const nextOwnerTurn = end(afterOldExpiry);
    expect(nextOwnerTurn.activePlayer).toBe('ai');
    expect(atk(nextOwnerTurn, 'ai')).toBe(1);
    expect(atk(end(nextOwnerTurn), 'ai')).toBe(3);
  });

  it.each([['DAY', 2], ['NIGHT', 3]] as const)('locks the %s amount at cast and only selects Center', (timeOfDay, expected) => {
    const s = scene('center-only');
    s.timeOfDay = timeOfDay;
    s.players.ai.board[0] = creature('flank', 'ai', 0, {attack: 5});
    s.players.ai.board[3] = creature('center', 'ai', 3, {attack: 5});
    expect(canPlayCard(s, 'player', 'spell').valid).toBe(true);
    expect(getValidTargetsForCard(s, 'player', 'spell')).toEqual([ref('center')]);
    expect(() => cast(s, ref('flank'))).toThrow();
    const resolved = cast(s, ref('center')).state;
    resolved.timeOfDay = timeOfDay === 'DAY' ? 'NIGHT' : 'DAY';
    expect(atk(resolved, 'ai')).toBe(5);
    expect(atk(resolved, 'ai', 3)).toBe(expected);
  });

  it('reduces each present opposing creature and independently heals the friendly hero', () => {
    const s = scene('all-enemies');
    s.players.player.hero.hp -= 4;
    s.players.player.board[0] = creature('ally', 'player', 0, {attack: 5});
    s.players.ai.board[0] = creature('enemy1', 'ai', 0, {attack: 4});
    s.players.ai.board[4] = creature('enemy2', 'ai', 4, {attack: 5});
    const next = dispatchAction(s, {type: 'PLAY_CARD', playerId: 'player', instanceId: 'spell'}).state;
    expect(atk(next, 'ai')).toBe(2);
    expect(atk(next, 'ai', 4)).toBe(3);
    expect(atk(next, 'player')).toBe(5);
    expect(next.players.player.hero.hp).toBe(s.players.player.hero.hp + 2);
    next.players.ai.board[1] = creature('later', 'ai', 1, {attack: 5});
    expect(atk(next, 'ai', 1)).toBe(5);
    next.players.player.hand.push({instanceId: 'copy', cardId: 'all-enemies'});
    const recast = dispatchAction(next, {type: 'PLAY_CARD', playerId: 'player', instanceId: 'copy'}).state;
    expect(atk(recast, 'ai')).toBe(2);
    expect(atk(recast, 'ai', 4)).toBe(3);
    expect(atk(recast, 'ai', 1)).toBe(3);
  });
});
