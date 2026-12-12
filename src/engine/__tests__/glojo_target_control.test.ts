import { describe, expect, it, vi } from 'vitest';
import {
  canPlayCard,
  createEmptyManaPool,
  createEmptyStatuses,
  createMatch,
  dispatchAction,
  getCardDef,
  getTargetRejectionReason,
  getValidTargetsForCard,
  hasPlayableInstant,
  type CardDefinition,
  type CreatureTargetFilter,
  type CardEffect,
  type GameState,
  type MinionInstance,
  type TargetRef,
} from '@/engine';

type Fixture = Pick<CardDefinition, 'id' | 'targetRequirement' | 'creatureTargetFilter' | 'effects' | 'type'>;

const specs = vi.hoisted((): Fixture[] => [
  {id: 'glo-ctl-grn-02', type: 'SORCERY', targetRequirement: 'ENEMY_MINION',
    creatureTargetFilter: {requiredStatus: 'bleeding', maxCurrentHp: 3}, effects: [{type: 'DESTROY_MINION'}]},
  {id: 'glo-ctl-grn-05', type: 'INSTANT', targetRequirement: 'ENEMY_MINION',
    creatureTargetFilter: {requiredStatus: 'bleeding'}, effects: [{type: 'DAMAGE', amount: 1}]},
  {id: 'glo-ctl-grn-06', type: 'SORCERY', targetRequirement: 'FRIENDLY_MINION',
    creatureTargetFilter: {maxCurrentHp: 2},
    effects: [{type: 'BOUNCE_MINION'}, {type: 'HEAL_HERO', amount: 1}]},
  {id: 'glo-ctl-red-06', type: 'INSTANT', targetRequirement: 'ENEMY_MINION',
    creatureTargetFilter: {tapped: true},
    effects: [{type: 'DAMAGE', amount: 1, bonusIfTargetStatus: {status: 'burn', amount: 1}}]},
  {id: 'glo-ctl-red-09', type: 'INSTANT', targetRequirement: 'ENEMY_MINION',
    creatureTargetFilter: {declaredAttacker: true, noArmor: true}, effects: [{type: 'DAMAGE', amount: 3}]},
  {id: 'glo-ctl-wht-03', type: 'SORCERY', targetRequirement: 'FRIENDLY_MINION',
    creatureTargetFilter: {damaged: true}, effects: [{type: 'HEAL_TARGET', amount: 2, dayBonus: 1}]},
  {id: 'glo-ctl-wht-06', type: 'SORCERY', targetRequirement: 'FRIENDLY_MINION',
    creatureTargetFilter: {damaged: true}, effects: [{type: 'GAIN_ARMOR', target: 'TARGET', amount: 2}]},
  {id: 'glo-ctl-blk-01', type: 'INSTANT', targetRequirement: 'ENEMY_MINION',
    creatureTargetFilter: {maxCurrentHp: 2},
    effects: [{type: 'DESTROY_MINION'}, {type: 'SELF_DAMAGE', amount: 2}]},
  {id: 'glo-ctl-blk-12', type: 'SORCERY', targetRequirement: 'ENEMY_MINION',
    creatureTargetFilter: {maxCurrentHp: 4, noArmor: true},
    effects: [{type: 'DESTROY_MINION'}, {type: 'SELF_DAMAGE', amount: 2}]},
  {id: 'glo-ctl-blk-14', type: 'SORCERY', targetRequirement: 'ENEMY_MINION',
    creatureTargetFilter: {requiredStatus: 'poison'},
    effects: [{type: 'DESTROY_MINION'}, {type: 'SELF_DAMAGE', amount: 3}]},
]);

vi.mock('../cardRegistry', async (importOriginal) => {
  const registry = await importOriginal<typeof import('../cardRegistry')>();
  const getFixture = (id: string): CardDefinition | undefined => {
    const fixture = specs.find((c) => c.id === id);
    if (!fixture) return undefined;
    const color = id.includes('-grn-') ? 'GREEN' : id.includes('-red-') ? 'RED'
      : id.includes('-wht-') ? 'WHITE' : 'BLACK';
    const mana = new Map([['glo-ctl-grn-02', 4], ['glo-ctl-grn-05', 1], ['glo-ctl-grn-06', 2],
      ['glo-ctl-red-06', 2], ['glo-ctl-red-09', 3], ['glo-ctl-wht-03', 1],
      ['glo-ctl-wht-06', 2], ['glo-ctl-blk-01', 3], ['glo-ctl-blk-12', 4], ['glo-ctl-blk-14', 5]]);
    const cost = mana.get(id)!;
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

describe('Exact single-creature control targets and effects', () => {
  it.each([['glo-ctl-grn-02', true], ['glo-ctl-grn-05', false]])(
    '%s cannot select an unbleeding minion, hero or ally and checks HP where specified', (id, destroys) => {
      const s = scene(id);
      const bleeding = {...createEmptyStatuses(), bleeding: 1};
      s.players.ai.board[0] = creature('bleeding', 'ai', 0, {health: 3, statuses: bleeding});
      s.players.ai.board[1] = creature('healthy', 'ai', 1, {health: 4, statuses: bleeding});
      s.players.ai.board[2] = creature('unbleeding', 'ai', 2);
      s.players.player.board[0] = creature('ally', 'player', 0, {statuses: bleeding});
      expect(getValidTargetsForCard(s, 'player', 'spell')).toEqual(
        destroys ? [ref('bleeding')] : [ref('bleeding'), ref('healthy')],
      );
      expect(() => cast(s, ref('unbleeding'))).toThrow();
      expect(() => cast(s, ref('ally'))).toThrow();
      expect(() => cast(s, {kind: 'HERO', playerId: 'ai'})).toThrow();
      expect(s.players.player.hand).toHaveLength(1);
      const next = cast(s, ref('bleeding')).state;
      if (destroys) expect(next.players.ai.board[0]).toBeNull();
      else expect(next.players.ai.board[0]?.health).toBe(2);
    },
  );

  it('returns only a friendly minion at or below 2 HP, then heals its caster', () => {
    const s = scene('glo-ctl-grn-06');
    s.players.player.hero.hp = 25;
    s.players.player.board[0] = creature('low', 'player', 0, {health: 2});
    s.players.player.board[1] = creature('high', 'player', 1);
    s.players.ai.board[0] = creature('enemy', 'ai', 0, {health: 2});
    expect(getValidTargetsForCard(s, 'player', 'spell')).toEqual([ref('low')]);
    const next = cast(s, ref('low')).state;
    expect(next.players.player.board[0]).toBeNull();
    expect(next.players.player.hand).toEqual([{instanceId: 'low', cardId: 'iron_golem'}]);
    expect(next.players.player.hero.hp).toBe(26);
  });

  it('red tapped-only spell deals 1, or 2 against an already-burning target', () => {
    const s = scene('glo-ctl-red-06');
    s.players.ai.board[0] = creature('ready', 'ai', 0);
    expect(canPlayCard(s, 'player', 'spell').valid).toBe(false);
    s.players.ai.board[1] = creature('tapped', 'ai', 1, {tapped: true});
    s.players.ai.board[2] = creature('burning', 'ai', 2, {
      tapped: true, statuses: {...createEmptyStatuses(), burn: 1},
    });
    expect(getValidTargetsForCard(s, 'player', 'spell')).toEqual([ref('tapped'), ref('burning')]);
    expect(cast(s, ref('tapped')).state.players.ai.board[1]?.health).toBe(2);
    expect(cast(s, ref('burning')).state.players.ai.board[2]?.health).toBe(1);
  });

  it('red attacker-only instant needs real declaration and no armor; no valid attackers means no priority prompt', () => {
    const s = scene('glo-ctl-red-09');
    s.players.ai.board[0] = creature('attacker', 'ai', 0, {health: 5});
    s.players.ai.board[1] = creature('armored', 'ai', 1, {armor: 1});
    s.players.ai.board[2] = creature('tapped-but-not-attacking', 'ai', 2, {tapped: true});
    expect(hasPlayableInstant(s, 'player')).toBe(false);
    s.turnStep = 'COMBAT_TRICKS';
    s.activePlayer = 'ai';
    s.combat = {
      attackingPlayer: 'ai', defendingPlayer: 'player', priorityPlayer: 'player',
      attackers: ['attacker', 'armored'], blockers: {}, blockedSnapshot: {}, tricksPassedBy: [],
    };
    expect(hasPlayableInstant(s, 'player')).toBe(true);
    expect(getValidTargetsForCard(s, 'player', 'spell')).toEqual([ref('attacker')]);
    expect(() => cast(s, ref('armored'))).toThrow();
    const result = cast(s, ref('attacker'));
    expect(result.events.some((e) => e.type === 'DAMAGE_DEALT' &&
      e.sourceCardId === 'glo-ctl-red-09' && e.amount === 3)).toBe(true);
  });

  it.each([['glo-ctl-wht-03', 'DAY', 6, 0], ['glo-ctl-wht-03', 'NIGHT', 5, 0], ['glo-ctl-wht-06', 'DAY', 3, 2]] as const)(
    '%s applies only to an injured friend (%s)', (id, time, health, armor) => {
      const s = scene(id);
      s.timeOfDay = time;
      s.players.player.board[0] = creature('sore', 'player', 0);
      s.players.player.board[1] = creature('full', 'player', 1, {health: 6});
      expect(getValidTargetsForCard(s, 'player', 'spell')).toEqual([ref('sore')]);
      expect(() => cast(s, ref('full'))).toThrow();
      const next = cast(s, ref('sore')).state;
      expect(next.players.player.board[0]).toMatchObject({health, armor});
    },
  );

  it.each([['glo-ctl-blk-01', 2], ['glo-ctl-blk-12', 2], ['glo-ctl-blk-14', 3]])(
    '%s enforces its particular removal restriction and self-damage uses ordinary armor rules', (id, damage) => {
      const s = scene(id);
      s.players.player.hero.armor = 1;
      const legal = creature('legal', 'ai', 0, {
        health: id.endsWith('01') ? 2 : 4, statuses: {...createEmptyStatuses(), poison: 1},
      });
      const illegal = creature('illegal', 'ai', 1, {health: 5, armor: 1});
      s.players.ai.board[0] = legal;
      s.players.ai.board[1] = illegal;
      expect(getValidTargetsForCard(s, 'player', 'spell')).toEqual([ref('legal')]);
      expect(() => cast(s, ref('illegal'))).toThrow();
      const next = cast(s, ref('legal')).state;
      expect(next.players.ai.board[0]).toBeNull();
      expect(next.players.ai.board[1]).not.toBeNull();
      expect(next.players.player.hero.armor).toBe(0);
      expect(next.players.player.hero.hp).toBe(s.players.player.hero.hp - (damage - 1));
    },
  );

  it('validates against effective stats and combines predicates conjunctively', () => {
    const s = scene('glo-ctl-blk-12');
    // Standard Day bonus on Dawn Squire increases its effective attack.
    const m = creature('squire', 'ai', 0, {cardId: 'dawn_squire', attack: 1, health: 3});
    s.players.ai.board[0] = m;
    const target = ref('squire');
    const filter: CreatureTargetFilter = {minAttack: 2, maxCurrentHp: 3, noArmor: true};
    const effects: CardEffect[] = [{type: 'DESTROY_MINION'}];
    const def = {...getCardDef('glo-ctl-blk-12'), creatureTargetFilter: filter, effects};
    expect(getTargetRejectionReason(s, 'player', def, target)).toBeNull();
    s.timeOfDay = 'NIGHT';
    expect(getTargetRejectionReason(s, 'player', def, target)).not.toBeNull();
  });
});
