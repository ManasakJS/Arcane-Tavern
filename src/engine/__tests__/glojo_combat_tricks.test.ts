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
  {id: 'trick', type: 'INSTANT', castWindow: 'COMBAT_TRICKS', targetRequirement: 'ENEMY_MINION',
    creatureTargetFilter: {declaredAttacker: true}, effects: [{type: 'REDUCE_ATTACK', amount: 2, duration: 'COMBAT'}]},
  {id: 'min-atk', type: 'INSTANT', targetRequirement: 'ENEMY_MINION',
    creatureTargetFilter: {declaredAttacker: true, minAttack: 3}, effects: [{type: 'REDUCE_ATTACK', amount: 2, duration: 'COMBAT'}]},
  {id: 'bleeding', type: 'INSTANT', castWindow: 'COMBAT_TRICKS', targetRequirement: 'ENEMY_MINION',
    creatureTargetFilter: {declaredAttacker: true}, effects: [
      {type: 'APPLY_STATUS', status: 'bleeding', amount: 1}, {type: 'REDUCE_ATTACK', amount: 1, duration: 'COMBAT'}]},
  {id: 'turn', type: 'INSTANT', targetRequirement: 'ENEMY_MINION',
    creatureTargetFilter: {requiredStatus: 'wet'}, effects: [{type: 'REDUCE_ATTACK', amount: 2, duration: 'TURN'}]},
  {id: 'damage-first', type: 'INSTANT', castWindow: 'COMBAT_TRICKS', targetRequirement: 'ENEMY_MINION',
    creatureTargetFilter: {declaredAttacker: true, requiredStatus: 'bleeding'}, effects: [
      {type: 'DAMAGE', amount: 2}, {type: 'REDUCE_ATTACK', amount: 1, duration: 'COMBAT'}]},
  {id: 'only-window', type: 'INSTANT', castWindow: 'COMBAT_TRICKS', targetRequirement: 'NONE', effects: []},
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


function combatScene(id: string, attack = 4): GameState {
  const s = scene(id);
  s.activePlayer = 'ai';
  s.turnStep = 'COMBAT_TRICKS';
  s.combat = {attackingPlayer: 'ai', defendingPlayer: 'player', attackers: ['attacker'],
    blockers: {}, blockedSnapshot: {}, priorityPlayer: 'player', tricksPassedBy: []};
  s.players.ai.board[0] = creature('attacker', 'ai', 0, {attack, baseAttack: attack, tapped: true});
  s.players.ai.board[1] = creature('bystander', 'ai', 1, {attack, baseAttack: attack, tapped: true});
  return s;
}

const power = (s: GameState) => getEffectiveCreatureStats(s, s.players.ai.board[0]!).attack;

describe('Combat Tricks restrictions and scoped attack reductions', () => {
  it('rejects Main casting even with no targeting restrictions; enforces combat priority', () => {
    const s = scene('only-window');
    expect(canPlayCard(s, 'player', 'spell').valid).toBe(false);
    expect(() => dispatchAction(s, {type: 'PLAY_CARD', playerId: 'player', instanceId: 'spell'})).toThrow(/priority/);
    const combat = combatScene('only-window');
    expect(canPlayCard(combat, 'player', 'spell').valid).toBe(true);
    combat.combat!.priorityPlayer = 'ai';
    expect(canPlayCard(combat, 'player', 'spell').valid).toBe(false);
  });

  it('only chooses an opposing declared attacker; a tapped bystander is not an attacker', () => {
    const s = combatScene('trick');
    expect(getValidTargetsForCard(s, 'player', 'spell')).toEqual([ref('attacker')]);
    expect(() => cast(s, ref('bystander'))).toThrow();
    expect(() => cast(s, {kind: 'HERO', playerId: 'ai'})).toThrow();
    const next = cast(s, ref('attacker')).state;
    expect(next.players.player.hero.hp).toBe(s.players.player.hero.hp - 2);
  });

  it('uses current attack for the >=3 eligibility after a prior combat reduction', () => {
    const s = combatScene('min-atk', 4);
    s.combat!.attackReductions = {attacker: 2};
    expect(canPlayCard(s, 'player', 'spell').valid).toBe(false);
    s.combat!.attackReductions.attacker = 1;
    expect(canPlayCard(s, 'player', 'spell').valid).toBe(true);
    const next = cast(s, ref('attacker')).state;
    expect(next.players.player.hero.hp).toBe(s.players.player.hero.hp - 1);
  });

  it('stacks through actual priority passes, floors attack at zero, and expires after real combat', () => {
    const s = combatScene('trick', 3);
    s.players.player.hand.push({instanceId: 'spell2', cardId: 'trick'},
      {instanceId: 'hold-priority', cardId: 'only-window'});
    const first = cast(s, ref('attacker')).state;
    expect(power(s)).toBe(3);
    expect(power(first)).toBe(1);
    const second = dispatchAction(first, {type: 'PLAY_CARD', playerId: 'player',
      instanceId: 'spell2', target: ref('attacker')}).state;
    expect(power(first)).toBe(1);
    expect(power(second)).toBe(0);
    expect(second.players.ai.board[0]!.attack).toBe(3);
    const hp = second.players.player.hero.hp;
    const settled = dispatchAction(second, {type: 'PASS_COMBAT_TRICKS', playerId: 'player'}).state;
    expect(settled.turnStep).toBe('MAIN_2');
    expect(settled.players.player.hero.hp).toBe(hp);
    expect(power(settled)).toBe(3);
  });

  it('applying Bleeding after declaring an attacker does not retrigger previous declaration', () => {
    const s = combatScene('bleeding');
    const next = cast(s, ref('attacker')).state;
    expect(next.players.ai.board[0]!.statuses.bleeding).toBe(1);
    expect(next.players.ai.board[0]!.health).toBe(s.players.ai.board[0]!.health);
    expect(next.players.player.hero.hp).toBe(s.players.player.hero.hp - 3);
  });

  it('reduces attack after damage only when the bleeding attacker survives', () => {
    const s = combatScene('damage-first');
    s.players.player.hand.push({instanceId: 'hold-priority', cardId: 'only-window'});
    s.players.ai.board[0]!.statuses.bleeding = 1;
    const survives = cast(s, ref('attacker')).state;
    expect(survives.players.ai.board[0]!.health).toBe(1);
    expect(power(survives)).toBe(3);
    s.players.ai.board[0]!.health = 2;
    const lethal = cast(s, ref('attacker')).state;
    expect(lethal.players.ai.board[0]).toBeNull();
    expect(lethal.combat?.attackReductions?.attacker).toBeUndefined();
  });

  it('Wet-only turn reduction survives combat, then expires after the actual end-turn action', () => {
    const s = combatScene('turn');
    expect(canPlayCard(s, 'player', 'spell').valid).toBe(false);
    s.players.ai.board[0]!.statuses.wet = 1;
    const settled = cast(s, ref('attacker')).state;
    expect(settled.turnStep).toBe('MAIN_2');
    expect(power(settled)).toBe(2);
    const ended = dispatchAction(settled, {type: 'END_TURN', playerId: 'ai'}).state;
    expect(power(ended)).toBe(4);
  });
});
