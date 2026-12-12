import { describe, expect, it, vi } from 'vitest';
import {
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
  {id: 'ground', type: 'SORCERY', targetRequirement: 'ENEMY_MINION',
    creatureTargetFilter: {requiredKeyword: 'FLYING'},
    effects: [{type: 'TIMED_KEYWORD', keyword: 'FLYING', operation: 'REMOVE', duration: 'NEXT_OWNER_TURN'},
      {type: 'DAMAGE', amount: 1}]},
  {id: 'reach', type: 'SORCERY', targetRequirement: 'FRIENDLY_MINION',
    effects: [{type: 'TIMED_KEYWORD', keyword: 'REACH', operation: 'GRANT', duration: 'UNTIL_CASTER_TURN'}]},
  {id: 'center-armor', type: 'SORCERY', targetRequirement: 'FRIENDLY_MINION',
    creatureTargetFilter: {center: true},
    effects: [{type: 'TIMED_CREATURE_ARMOR', amount: 3, duration: 'UNTIL_CASTER_TURN'}]},
  {id: 'instant-armor', type: 'INSTANT', targetRequirement: 'FRIENDLY_MINION',
    effects: [{type: 'TIMED_CREATURE_ARMOR', amount: 2, duration: 'TURN'}]},
  {id: 'delayed-armor', type: 'SORCERY', targetRequirement: 'FRIENDLY_MINION',
    effects: [{type: 'TIMED_CREATURE_ARMOR', amount: 3, duration: 'UNTIL_CASTER_TURN', atCasterTurnEnd: true}]},
  {id: 'blocker-buff', type: 'INSTANT', castWindow: 'COMBAT_TRICKS', targetRequirement: 'FRIENDLY_MINION',
    creatureTargetFilter: {declaredBlocker: true}, effects: [{type: 'COMBAT_HEALTH_BUFF', amount: 3}]},
  {id: 'flank-buff', type: 'INSTANT', castWindow: 'COMBAT_TRICKS', targetRequirement: 'FRIENDLY_MINION',
    effects: [{type: 'COMBAT_HEALTH_BUFF', amount: 2, flankHeal: 1}]},
  {id: 'sky-trick', type: 'INSTANT', castWindow: 'COMBAT_TRICKS', targetRequirement: 'ENEMY_MINION',
    creatureTargetFilter: {declaredAttacker: true}, effects: [{type: 'REDUCE_ATTACK', amount: 2, duration: 'COMBAT'},
      {type: 'ARMOR_HERO_IF_TARGET_KEYWORD', keyword: 'FLYING', amount: 1}]},
  {id: 'ping', type: 'INSTANT', targetRequirement: 'ENEMY_MINION', effects: [{type: 'DAMAGE', amount: 2}]},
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




function end(s: GameState) {
  return dispatchAction({ ...s, turnStep: 'MAIN_2' }, { type: 'END_TURN', playerId: s.activePlayer }).state;
}
const ally = (s: GameState, slot = 0) => s.players.player.board[slot]!;
const enemy = (s: GameState) => s.players.ai.board[0]!;
const effective = (s: GameState, m: MinionInstance) => getEffectiveCreatureStats(s, m);

describe('Timed armor, combat HP, and keyword control', () => {
  it('removes only effective Flying until after the enemy’s next turn and does not remove printed Flying', () => {
    const s = scene('ground');
    s.players.ai.board[0] = creature('target', 'ai', 0, {keywords: ['FLYING']});
    s.players.ai.board[1] = creature('grounded', 'ai', 1);
    expect(getValidTargetsForCard(s,'player','spell')).toEqual([ref('target')]);
    const next = cast(s, ref('target')).state;
    expect(enemy(next).health).toBe(2);
    expect(enemy(next).keywords).toContain('FLYING');
    const enemyTurn = end(next);
    expect(effective(enemyTurn,enemy(enemyTurn)).keywords).not.toContain('FLYING');
    const expired = end(enemyTurn);
    expect(effective(expired,enemy(expired)).keywords).toContain('FLYING');
  });

  it('grants Reach through the enemy turn and removes it at the caster’s next turn start', () => {
    const s = scene('reach');
    s.players.player.board[0] = creature('target', 'player', 0);
    const enemyTurn = end(cast(s, ref('target')).state);
    expect(effective(enemyTurn,ally(enemyTurn)).keywords).toContain('REACH');
    const expired = end(enemyTurn);
    expect(effective(expired,ally(expired)).keywords).not.toContain('REACH');
  });

  it('consumes temporary armor first and expires only the unspent amount, preserving permanent armor', () => {
    const s = scene('center-armor');
    s.players.player.board[0] = creature('wrong', 'player', 0);
    s.players.player.board[3] = creature('target', 'player', 3, {armor: 2});
    expect(getValidTargetsForCard(s,'player','spell')).toEqual([ref('target')]);
    const now = cast(s, ref('target')).state;
    expect(ally(now, 3).armor).toBe(5);
    const enemyTurn = end(now);
    expect(ally(enemyTurn, 3).armor).toBe(5);
    enemyTurn.turnStep = 'MAIN_1';
    enemyTurn.players.ai.hand.push({instanceId:'ping',cardId:'ping'});
    enemyTurn.players.ai.manaPool.GREEN = 10;
    const damaged = dispatchAction(enemyTurn,{type:'PLAY_CARD', playerId:'ai', instanceId:'ping', target:ref('target')}).state;
    expect(ally(damaged, 3).armor).toBe(3);
    expect(ally(damaged, 3).health).toBe(3);
    expect(ally(now, 3).timedArmor?.[0]?.amount).toBe(3);
    expect(ally(end(damaged), 3).armor).toBe(2);
  });

  it('contrasts immediate current-turn armor and delayed next-turn armor', () => {
    for (const id of ['instant-armor','delayed-armor']) {
      const s = scene(id);
      s.players.player.board[0] = creature('target', 'player', 0, {armor: 1});
      const now = cast(s,ref('target')).state;
      expect(ally(now).armor).toBe(id === 'instant-armor' ? 3 : 1);
      const enemyTurn = end(now);
      expect(ally(enemyTurn).armor).toBe(id === 'instant-armor' ? 1 : 4);
      expect(ally(end(enemyTurn)).armor).toBe(1);
    }
  });

  it.each([false,true])('grants hero armor against an effective Flying attacker: %s', (flying) => {
    const s = scene('sky-trick');
    s.activePlayer = 'ai';
    s.turnStep = 'COMBAT_TRICKS';
    s.combat = {attackingPlayer:'ai', defendingPlayer:'player', attackers:['attacker'], blockers:{},
      blockedSnapshot:{}, priorityPlayer:'player', tricksPassedBy:[]};
    s.players.ai.board[0] = creature('attacker','ai',0,{attack:2,keywords:flying ? ['FLYING'] : []});
    const result = cast(s,ref('attacker'));
    expect(result.state.players.player.hero.armor).toBe(flying ? 1 : 0);
  });

  it.each([['blocker-buff',3,false],['flank-buff',2,true]] as const)(
    '%s applies during the strike without lifting ATK, then caps HP to the restored maximum',
    (id, buff, heals) => {
      const s = scene(id);
      s.activePlayer = 'ai';
      s.turnStep = 'COMBAT_TRICKS';
      s.combat = {attackingPlayer:'ai', defendingPlayer:'player', attackers:['attacker'], blockers:{attacker:['target']},
        blockedSnapshot:{attacker:true}, priorityPlayer:'player', tricksPassedBy:[]};
      s.players.player.board[0] = creature('target','player',0,{health:4,maxHealth:6});
      s.players.player.board[1] = creature('bystander','player',1);
      s.players.ai.board[0] = creature('attacker','ai',0,{attack:6,health:6});
      if (!heals) expect(getValidTargetsForCard(s,'player','spell')).toEqual([ref('target')]);
      const result = cast(s,ref('target'));
      expect(result.state.turnStep).toBe('MAIN_2');
      expect(ally(result.state).maxHealth).toBe(6);
      expect(ally(result.state).health).toBe(4 + buff + Number(heals) - 6);
      expect(enemy(result.state).health).toBe(4);
    },
  );
});
