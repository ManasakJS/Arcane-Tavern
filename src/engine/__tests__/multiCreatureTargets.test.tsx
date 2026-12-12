import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MultiTargetPicker } from '@/components/MultiTargetPicker';
import { LocaleProvider } from '@/i18n/Locale';
import { useGameStore } from '@/store/useGameStore';
import {
  canPlayCard, computeNextAiAction, createEmptyManaPool, createEmptyStatuses, createMatch, dispatchAction,
  getEffectiveCreatureStats, getMultiCreatureSelections, type CardDefinition, type GameAction,
  type GameState, type MinionInstance, type PlayerId, type SelectedCreatureRef,
} from '@/engine';
import { projectEventsForSeat, remapActionFromClient } from '../../../server/projection';

const fixture = vi.hoisted(() => ({ patch: {} as Partial<CardDefinition> }));
vi.mock('../cardRegistry', async (importOriginal) => {
  const registry = await importOriginal<typeof import('../cardRegistry')>();
  const resolve = (id: string) => id === 'fixture-multi'
    ? { ...registry.getCardDef('flame_sweep'), id, manaCost: { colored: {}, generic: 1 }, ...fixture.patch }
    : registry.getCardDef(id);
  return { ...registry, getCardDef: resolve, findCardDef: (id: string) =>
    id === 'fixture-multi' ? resolve(id) : registry.findCardDef(id),
    getCardDefView: (id: string) => id === 'fixture-multi' ? resolve(id) : registry.getCardDefView(id),
    findCardDefView: (id: string) => id === 'fixture-multi' ? resolve(id) : registry.findCardDefView(id) };
});
vi.mock('@/audio/sfx', () => ({ sfx: { play: vi.fn() } }));

const minion = (id: string, ownerId: PlayerId, slotIndex: number, health = 4): MinionInstance => ({
  instanceId: id, ownerId, slotIndex, cardId: 'iron_golem', attack: 2, baseAttack: 2,
  health, baseHealth: 4, maxHealth: 4, armor: 0, keywords: [], tempKeywords: [], tempAttackBonus: 0,
  tempHealthBonus: 0, tapped: false, summoningSickness: false, activatedUsedThisTurn: false,
  statuses: { ...createEmptyStatuses(), bleeding: 1 },
});
function stateFor(caster: PlayerId = 'player'): GameState {
  const { state } = createMatch({ playerDeckId: 'red_deck', aiDeckId: 'blue_deck', aiDifficulty: 'normal', seed: 41 });
  state.phase = 'PLAYING';
  state.turnStep = 'MAIN_1';
  state.activePlayer = caster;
  const side = state.players[caster];
  side.hand = [{ cardId: 'fixture-multi', instanceId: 'spell' }];
  side.manaPool = { ...createEmptyManaPool(), RED: 5 };
  side.hero.hp = 10;
  const enemy = caster === 'player' ? 'ai' : 'player';
  state.players[enemy].board[0] = minion('first', enemy, 0, 2);
  state.players[enemy].board[1] = minion('second', enemy, 1);
  state.players[enemy].board[4] = minion('isolated', enemy, 4);
  return state;
}

const creature = (instanceId: string): SelectedCreatureRef => ({ kind: 'MINION', instanceId });
const cast = (targets: SelectedCreatureRef[], playerId: PlayerId = 'player'): GameAction =>
  ({ type: 'PLAY_CARD', playerId, instanceId: 'spell', targets });

describe('bounded GLOJO multi-creature play', () => {
  beforeEach(() => {
    fixture.patch = {
      type: 'SORCERY', targetRequirement: 'ENEMY_MINION',
      effects: [{ type: 'HEAL_HERO', amount: 2 }],
      multiCreatureTargets: {
        min: 1, max: 2, adjacent: true, effects: [{ type: 'APPLY_STATUS', status: 'wet', amount: 1 }],
      },
    };
  });

  it('validates distinct adjacent living enemy targets before charging and resolves one card event, one heal and two statuses', () => {
    const state = stateFor();
    for (const invalid of [
      [creature('first'), creature('first')], [creature('first'), creature('isolated')],
      [creature('missing')], [], [creature('first'), creature('second'), creature('isolated')],
    ]) {
      expect(() => dispatchAction(state, cast(invalid))).toThrow('Invalid creature selection');
      expect(state.players.player.hand).toHaveLength(1);
      expect(state.players.player.manaPool.RED).toBe(5);
    }
    expect(() => dispatchAction(state, { type: 'PLAY_CARD', playerId: 'player', instanceId: 'spell', target: creature('first') })).toThrow();
    const refs = [creature('first'), creature('second')];
    const { state: next, events } = dispatchAction(state, cast(refs));
    expect(next.players.player.hero.hp).toBe(12);
    expect(next.players.player.manaPool.RED).toBe(4);
    expect(next.players.ai.board[0]?.statuses.wet).toBe(1);
    expect(next.players.ai.board[1]?.statuses.wet).toBe(1);
    expect(next.players.ai.board[4]?.statuses.wet).toBe(0);
    expect(events.filter((e) => e.type === 'CARD_PLAYED')).toHaveLength(1);
    expect(projectEventsForSeat(events, 'ai').find((e) => e.type === 'SPELL_CAST')).toMatchObject({
      playerId: 'ai', targets: refs,
    });
  });

  it('rejects forged hero and absent minion references from the wire, and remaps seat B without treating public creature refs as seat-relative', () => {
    const refs = [creature('first'), creature('second')];
    const wireAction = cast(refs);
    expect(() => remapActionFromClient({ ...wireAction, targets: [{ kind: 'HERO', playerId: 'player' }] } as unknown as GameAction, 'ai')).toThrow();
    const state = stateFor('ai');
    expect(() => dispatchAction(state, remapActionFromClient(cast([creature('bad')]), 'ai'))).toThrow();
    expect(dispatchAction(state, remapActionFromClient(wireAction, 'ai')).state.players.player.board[0]?.statuses.wet).toBe(1);
  });

  it('permits explicit zero for up-to effects; exact pairs reject an empty or nonadjacent board', () => {
    const state = stateFor();
    state.players.ai.board[1] = null;
    fixture.patch.multiCreatureTargets!.min = 2;
    expect(canPlayCard(state, 'player', 'spell').valid).toBe(false);
    fixture.patch.multiCreatureTargets!.min = 0;
    expect(getMultiCreatureSelections(state, 'player', 'spell')).toContainEqual([]);
    expect(dispatchAction(state, cast([])).state.players.player.hero.hp).toBe(12);
  });

  it('recognizes the effective half-HP boundary and disallows selection during a false max-board condition', () => {
    const state = stateFor();
    fixture.patch.targetRequirement = 'FRIENDLY_MINION';
    fixture.patch.creatureTargetFilter = { atMostHalfHp: true };
    fixture.patch.multiCreatureTargets = {
      min: 0, max: 2, maxFriendlyBoardSize: 2, effects: [{ type: 'HEAL_TARGET', amount: 2 }],
    };
    state.players.player.board[0] = minion('half', 'player', 0, 2);
    state.players.player.board[1] = minion('above', 'player', 1, 3);
    expect(getMultiCreatureSelections(state, 'player', 'spell')).toEqual([[creature('half')], []]);
    state.players.player.board[2] = minion('third', 'player', 2, 1);
    expect(getMultiCreatureSelections(state, 'player', 'spell')).toEqual([[]]);
  });

  it('heals only for creatures that survive per-target damage', () => {
    const state = stateFor();
    fixture.patch.effects = [];
    fixture.patch.multiCreatureTargets!.effects = [
      { type: 'DAMAGE', amount: 3 }, { type: 'HEAL_HERO_IF_TARGET_SURVIVES', amount: 1 },
    ];
    const next = dispatchAction(state, cast([creature('first'), creature('second')])).state;
    expect(next.players.ai.board[0]).toBeNull();
    expect(next.players.ai.board[1]?.health).toBe(1);
    expect(next.players.player.hero.hp).toBe(11);
  });

  it('validates combat attacker counts and applies the one-target alternative exactly once', () => {
    const state = stateFor();
    fixture.patch.type = 'INSTANT';
    fixture.patch.castWindow = 'COMBAT_TRICKS';
    fixture.patch.minEnemyAttackers = 3;
    fixture.patch.creatureTargetFilter = { declaredAttacker: true };
    fixture.patch.effects = [];
    fixture.patch.multiCreatureTargets = {
      min: 0, max: 2, effects: [{ type: 'REDUCE_ATTACK', amount: 1, duration: 'COMBAT' }],
      singleEffects: [{ type: 'REDUCE_ATTACK', amount: 2, duration: 'COMBAT' }],
    };
    state.activePlayer = 'ai';
    state.turnStep = 'COMBAT_TRICKS';
    state.combat = {
      attackingPlayer: 'ai', defendingPlayer: 'player', priorityPlayer: 'player',
      attackers: ['first', 'second'], blockers: {}, blockedSnapshot: {}, tricksPassedBy: [],
    };
    expect(canPlayCard(state, 'player', 'spell').valid).toBe(false);
    state.combat!.attackers.push('isolated');
    state.turnStep = 'DECLARE_BLOCKERS';
    const confirmed = dispatchAction(state, { type: 'CONFIRM_BLOCKERS', playerId: 'player' }).state;
    expect(confirmed.turnStep).toBe('COMBAT_TRICKS');
    expect(confirmed.combat?.priorityPlayer).toBe('player');
    state.turnStep = 'COMBAT_TRICKS';
    state.players.ai.hand = [{ cardId: 'lightning_bolt', instanceId: 'other-spell' }];
    state.players.ai.manaPool.RED = 2;
    expect(canPlayCard(state, 'player', 'spell').valid).toBe(true);
    const next = dispatchAction(state, cast([creature('first')])).state;
    expect(getEffectiveCreatureStats(next, next.players.ai.board[0]!).attack).toBe(0);
    expect(getEffectiveCreatureStats(next, next.players.ai.board[1]!).attack).toBe(2);
  });

  it('uses a canonical legal group for bot casting', () => {
    const state = stateFor('ai');
    expect(computeNextAiAction(state)).toMatchObject({
      type: 'PLAY_CARD', targets: [creature('first'), creature('second')],
    });
  });

  it('opens the actual picker, disables conflicting slots, and submits the chosen group to the local reducer', () => {
    const saved = useGameStore.getState();
    localStorage.setItem('arcane-ui-language', 'en');
    const state = stateFor();
    useGameStore.setState({ gameState: state, isAnimating: false, gameMode: 'BOT' });
    try {
      useGameStore.getState().playCard('spell');
      expect(useGameStore.getState().gameState?.players.player.hand).toHaveLength(1);
      render(<LocaleProvider><MultiTargetPicker state={state} /></LocaleProvider>);
      expect(screen.getByRole('dialog').textContent).toContain('Use adjacent slots');
      const first = screen.getByRole('button', { name: /Enemy, Slot 1/ });
      const second = screen.getByRole('button', { name: /Enemy, Slot 2/ });
      const isolated = screen.getByRole('button', { name: /Enemy, Slot 5/ }) as HTMLButtonElement;
      fireEvent.click(first);
      expect(isolated.disabled).toBe(true);
      fireEvent.click(second);
      fireEvent.click(screen.getByRole('button', { name: 'Confirm and cast' }));
      expect(useGameStore.getState().gameState?.players.ai.board[1]?.statuses.wet).toBe(1);
    } finally {
      useGameStore.setState(saved);
      localStorage.clear();
    }
  });
  it('requires both sides before paying and checks non-token eligibility on the allied side only, even from seat B', () => {
    fixture.patch = {
      type: 'SORCERY', targetRequirement: 'ANY_MINION', effects: [],
      multiCreatureTargets: { min: 2, max: 2, effects: [{ type: 'BOUNCE_MINION' }],
        opposingPair: { friendlyFilter: { nonToken: true } },
      },
    };
    const state = stateFor('ai');
    state.players.ai.board[0] = minion('ally-token', 'ai', 0);
    state.players.ai.board[0]!.cardId = 'skeleton_token';
    expect(canPlayCard(state, 'ai', 'spell').valid).toBe(false);
    state.players.ai.board[1] = minion('ally', 'ai', 1);
    expect(canPlayCard(state, 'ai', 'spell').valid).toBe(true);
    state.players.player.board[0]!.cardId = 'skeleton_token';
    expect(() => dispatchAction(state, remapActionFromClient(cast([creature('first'), creature('second')]), 'ai'))).toThrow();
    expect(() => dispatchAction(state, remapActionFromClient(cast([creature('first'), creature('ally-token')]), 'ai'))).toThrow();
    expect(state.players.ai.manaPool.RED).toBe(5);
    const action = remapActionFromClient(cast([creature('first'), creature('ally')]), 'ai');
    const next = dispatchAction(state, action).state;
    expect(next.players.ai.hand.map((c) => c.instanceId)).toContain('ally');
    expect(next.players.player.hand.map((c) => c.instanceId)).toContain('first');
    expect(next.players.ai.board[0]?.instanceId).toBe('ally-token');
  });

  it('sacrifices only the specifically chosen ally before damaging the chosen opponent, regardless of click order', () => {
    fixture.patch = {
      type: 'SORCERY', targetRequirement: 'ANY_MINION', effects: [],
      multiCreatureTargets: { min: 2, max: 2, effects: [],
        opposingPair: { sacrificeFriendly: true, enemyEffects: [{ type: 'DAMAGE', amount: 3 }] },
      },
    };
    const state = stateFor();
    state.players.player.board[0] = minion('chosen', 'player', 0);
    state.players.player.board[1] = minion('keep', 'player', 1);
    const { state: next, events } = dispatchAction(state, cast([creature('second'), creature('chosen')]));
    expect(next.players.player.board[0]).toBeNull();
    expect(next.players.player.board[1]?.instanceId).toBe('keep');
    expect(next.players.ai.board[1]?.health).toBe(1);
    const sacrifice = events.findIndex((event) => event.type === 'MINION_DIED' && event.instanceId === 'chosen');
    const damage = events.findIndex((event) => event.type === 'DAMAGE_DEALT');
    expect(sacrifice).toBeGreaterThanOrEqual(0);
    expect(damage).toBeGreaterThan(sacrifice);
  });

  it('requires effective 4+ enemy ATK and rejects token sacrifice, then destroys even an armored target', () => {
    fixture.patch = {
      type: 'SORCERY', targetRequirement: 'ANY_MINION', effects: [],
      multiCreatureTargets: { min: 2, max: 2, effects: [], opposingPair: {
        sacrificeFriendly: true, friendlyFilter: { nonToken: true }, enemyFilter: { minAttack: 4 },
        enemyEffects: [{ type: 'DESTROY_MINION' }],
      } },
    };
    const state = stateFor();
    state.players.player.board[0] = minion('ally', 'player', 0);
    state.players.ai.board[1]!.attack = 4;
    state.players.ai.board[1]!.armor = 12;
    expect(() => dispatchAction(state, cast([creature('ally'), creature('first')]))).toThrow();
    const next = dispatchAction(state, cast([creature('ally'), creature('second')])).state;
    expect(next.players.player.board[0]).toBeNull();
    expect(next.players.ai.board[0]?.instanceId).toBe('first');
    expect(next.players.ai.board[1]).toBeNull();
  });

  it('snapshots both current ATKs and delivers simultaneous spell duel damage before either creature dies', () => {
    fixture.patch = {
      type: 'SORCERY', targetRequirement: 'ANY_MINION', effects: [],
      multiCreatureTargets: { min: 2, max: 2, effects: [], opposingPair: { duel: true } },
    };
    const state = stateFor();
    state.players.player.board[0] = minion('ally', 'player', 0, 2);
    state.players.player.board[0]!.keywords = ['LIFELINK', 'FIRST_STRIKE'];
    const resolved = dispatchAction(state, cast([creature('ally'), creature('first')]));
    expect(resolved.state.players.player.board[0]).toBeNull();
    expect(resolved.state.players.ai.board[0]).toBeNull();
    expect(resolved.state.players.player.hero.hp).toBe(state.players.player.hero.hp);
    const exchange = resolved.events.filter((event) => event.type === 'DAMAGE_DEALT' || event.type === 'MINION_DIED');
    expect(exchange.map((event) => event.type)).toEqual([
      'DAMAGE_DEALT', 'DAMAGE_DEALT', 'MINION_DIED', 'MINION_DIED',
    ]);
    expect(exchange.slice(0, 2)).toMatchObject([{ sourceCardId: 'fixture-multi' }, { sourceCardId: 'fixture-multi' }]);
  });

  it('explains the mixed pairing and disables a second enemy when the first enemy is picked', () => {
    fixture.patch = {
      type: 'SORCERY', targetRequirement: 'ANY_MINION', effects: [],
      multiCreatureTargets: { min: 2, max: 2, effects: [{ type: 'BOUNCE_MINION' }], opposingPair: {} },
    };
    const saved = useGameStore.getState();
    localStorage.setItem('arcane-ui-language', 'en');
    const state = stateFor();
    state.players.player.board[2] = minion('ally', 'player', 2);
    useGameStore.setState({ gameState: state, isAnimating: false, gameMode: 'BOT' });
    try {
      useGameStore.getState().playCard('spell');
      render(<LocaleProvider><MultiTargetPicker state={state} /></LocaleProvider>);
      expect(screen.getByRole('dialog').textContent).toContain('Choose one ally and one enemy');
      fireEvent.click(screen.getByRole('button', { name: /Enemy, Slot 2/ }));
      expect((screen.getByRole('button', { name: /Enemy, Slot 1/ }) as HTMLButtonElement).disabled).toBe(true);
      fireEvent.click(screen.getByRole('button', { name: /Ally, Slot 3/ }));
      fireEvent.click(screen.getByRole('button', { name: 'Confirm and cast' }));
      expect(useGameStore.getState().gameState?.players.ai.board[1]).toBeNull();
      expect(useGameStore.getState().gameState?.players.player.board[2]).toBeNull();
    } finally {
      useGameStore.setState(saved);
      localStorage.clear();
    }
  });

  it('allows Green to omit allied Armor but never omit or replace the mandatory enemy Bleeding recipient', () => {
    fixture.patch = {
      type: 'SORCERY', targetRequirement: 'ANY_MINION', effects: [],
      multiCreatureTargets: { min: 1, max: 2, effects: [], orderedRoles: {
        primary: { side: 'ENEMY', effects: [{ type: 'APPLY_STATUS', status: 'bleeding', amount: 1 }] },
        optional: { side: 'FRIENDLY', effects: [{ type: 'GAIN_ARMOR', target: 'TARGET', amount: 1 }] },
      } },
    };
    const state = stateFor();
    state.players.player.board[0] = minion('ally', 'player', 0);
    expect(() => dispatchAction(state, cast([]))).toThrow();
    expect(() => dispatchAction(state, cast([creature('ally')]))).toThrow();
    expect(() => dispatchAction(state, cast([creature('ally'), creature('first')]))).toThrow();
    expect(() => dispatchAction(state, cast([creature('first'), creature('second')]))).toThrow();
    const primaryOnly = dispatchAction(state, cast([creature('first')])).state;
    expect(primaryOnly.players.ai.board[0]?.statuses.bleeding).toBe(2);
    expect(primaryOnly.players.player.board[0]?.armor).toBe(0);
    const both = dispatchAction(state, cast([creature('first'), creature('ally')])).state;
    expect(both.players.ai.board[0]?.statuses.bleeding).toBe(2);
    expect(both.players.player.board[0]?.armor).toBe(1);
    state.players.player.board[0] = null;
    expect(canPlayCard(state, 'player', 'spell').valid).toBe(true);
  });

  function blueRoleFixture() {
    fixture.patch = {
      type: 'SORCERY', targetRequirement: 'ANY_MINION', effects: [],
      multiCreatureTargets: { min: 1, max: 2, effects: [], orderedRoles: {
        primary: { side: 'ENEMY', filter: { requiredStatus: 'wet' },
          effects: [{ type: 'APPLY_STATUS', status: 'freeze', amount: 1 }] },
        optional: { side: 'ENEMY', effects: [{ type: 'APPLY_STATUS', status: 'wet', amount: 1 }] },
      } },
    };
  }

  it('checks the Wet predicate before spending through the wire, preserves order and excludes repeated refs', () => {
    blueRoleFixture();
    const state = stateFor('ai');
    const dry = creature('first');
    const wet = creature('second');
    expect(canPlayCard(state, 'ai', 'spell').valid).toBe(false);
    state.players.player.board[1]!.statuses.wet = 1;
    expect(() => dispatchAction(state, remapActionFromClient(cast([dry, wet]), 'ai'))).toThrow();
    expect(() => dispatchAction(state, remapActionFromClient(cast([wet, wet]), 'ai'))).toThrow();
    expect(state.players.ai.manaPool.RED).toBe(5);
    expect(computeNextAiAction(state)).toMatchObject({ type: 'PLAY_CARD', targets: [wet, dry] });
    const action = remapActionFromClient(cast([wet, dry]), 'ai');
    const { state: resolved, events } = dispatchAction(state, action);
    expect(resolved.players.player.board[1]?.statuses.freeze).toBe(1);
    expect(resolved.players.player.board[0]?.statuses.freeze).toBe(0);
    expect(resolved.players.player.board[0]?.statuses.wet).toBe(1);
    const event = projectEventsForSeat(events, 'ai').find((entry) => entry.type === 'SPELL_CAST');
    expect(event).toMatchObject({ targets: [wet, dry] });
  });

  it('explains primary and optional roles in the picker, enables the dry enemy second, and submits in click-role order', () => {
    blueRoleFixture();
    const saved = useGameStore.getState();
    localStorage.setItem('arcane-ui-language', 'en');
    const state = stateFor();
    state.players.ai.board[1]!.statuses.wet = 1;
    useGameStore.setState({ gameState: state, isAnimating: false, gameMode: 'BOT' });
    try {
      useGameStore.getState().playCard('spell');
      render(<LocaleProvider><MultiTargetPicker state={state} /></LocaleProvider>);
      expect(screen.getByRole('dialog').textContent).toContain('Selecting: Primary target');
      const dry = screen.getByRole('button', { name: /Enemy, Slot 1/ }) as HTMLButtonElement;
      const wet = screen.getByRole('button', { name: /Enemy, Slot 2/ });
      expect(dry.disabled).toBe(true);
      fireEvent.click(wet);
      expect(screen.getByRole('dialog').textContent).toContain('Selecting: Optional secondary target');
      expect(dry.disabled).toBe(false);
      const confirm = screen.getByRole('button', { name: 'Confirm and cast' }) as HTMLButtonElement;
      expect(confirm.disabled).toBe(false);
      fireEvent.click(dry);
      expect(dry.textContent).toContain('Secondary');
      fireEvent.click(confirm);
      expect(useGameStore.getState().gameState?.players.ai.board[1]?.statuses.freeze).toBe(1);
      expect(useGameStore.getState().gameState?.players.ai.board[0]?.statuses.wet).toBe(1);
    } finally {
      useGameStore.setState(saved);
      localStorage.clear();
    }
  });

});
