import {describe, expect, it, vi} from 'vitest';
import {createMatch, createEmptyStatuses, createEmptyManaPool, dispatchAction,
  computeNextAiAction, getValidTargetsForCard, type CardDefinition, type GameAction,
  type MinionInstance, type PlayerId} from '@/engine';
import {drawCards} from '../effects';
import {projectEventsForSeat, projectStateForSeat, remapActionFromClient} from '../../../server/projection';
import type {GameEvent} from '../events';
import {useGameStore} from '@/store/useGameStore';

vi.mock('../cardRegistry', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../cardRegistry')>();
  const fixture = (id: string): CardDefinition | undefined => {
    const ally = id === 'glo-ctl-gry-04' || id === 'glo-ctl-yel-03';
    const enemy = id === 'glo-ctl-blu-09' || id === 'glo-ctl-gry-07';
    const move = ally || enemy;
    if (!move && id !== 'glo-clr-wht-01') return undefined;
    const color = id.includes('-blu-') ? 'BLUE' : id.includes('-yel-') ? 'YELLOW' : move ? 'GRAY' : 'WHITE';
    const cost = ally ? 2 : 3;
    return {
      id, type: 'SORCERY', name: id, nameEn: id, color, colors: [color], cost,
      manaCost: {colored: {[color]: 1}, generic: cost - 1},
      targetRequirement: ally ? 'FRIENDLY_MINION' : 'ENEMY_MINION',
      ...(move ? (id==='glo-ctl-gry-07' ? {creatureTargetFilter:{noArmor:true}} : {}) : {creatureTargetFilter: {maxCurrentHp: 2, requiredAnyStatuses: ['burn', 'poison', 'laceration']}}),
      effects: move ? [{type: 'MOVE_CREATURE_ADJACENT', armor: id === 'glo-ctl-gry-04' ? 1 : 0}] : [{type: 'PUT_CREATURE_UNDER_DECK'}],
      keywords: [], collectible: true, description: '', rarity: move ? 'COMMON' : 'RARE',
      art: {theme: 'nature', emblem: 'test', accentColor: '#000', bgGradient: '#000'},
    };
  };
  return {...actual, getCardDef: (id: string) => fixture(id) ?? actual.getCardDef(id),
    findCardDef: (id: string) => fixture(id) ?? actual.findCardDef(id)};
});

const MOVE = 'glo-ctl-gry-04';
const BOTTOM = 'glo-clr-wht-01';
const ref = (instanceId: string) => ({kind: 'MINION', instanceId} as const);
const minion = (instanceId: string, ownerId: PlayerId, slotIndex: number,
  overrides: Partial<MinionInstance> = {}): MinionInstance => ({
  instanceId, ownerId, slotIndex, cardId: 'aeon_chronomancer', attack: 4, health: 2, maxHealth: 6,
  baseAttack: 3, baseHealth: 6, armor: 2, keywords: ['ETB'], statuses: createEmptyStatuses(),
  tapped: true, summoningSickness: true, activatedUsedThisTurn: true,
  tempAttackBonus: 0, tempHealthBonus: 0, tempKeywords: [], ...overrides,
});

function scene(id: string, caster: PlayerId = 'player') {
  const {state} = createMatch({playerDeckId: 'green_deck', aiDeckId: 'green_deck',
    aiDifficulty: 'normal', seed: 1174});
  state.phase = 'PLAYING';
  state.turnStep = 'MAIN_1';
  state.activePlayer = caster;
  state.players[caster].manaPool = {...createEmptyManaPool(), GRAY: 3, WHITE: 3, BLUE: 3, YELLOW: 3};
  state.players[caster].hand = [{instanceId: 'spell', cardId: id}];
  return state;
}

const action = (target: string, slotIndex?: number): GameAction => ({
  type: 'PLAY_CARD', playerId: 'player', instanceId: 'spell', target: ref(target),
  ...(slotIndex !== undefined ? {slotIndex} : {}),
});

describe('GLOJO adjacent movement', () => {
  it('requires legal target & destination before cost, retains exact instance/statuses and does not ETB', () => {
    const state = scene(MOVE);
    state.players.player.board[3] = minion('own', 'player', 3, {
      statuses: {...createEmptyStatuses(), bleeding: 1},
    });
    state.players.player.board[2] = minion('occupied', 'player', 2);
    state.players.ai.board[3] = minion('enemy', 'ai', 3);
    const before = JSON.stringify(state);
    for (const bad of [action('own'), action('own', 2), action('own', 1), action('enemy', 4), action('own', -1)]) {
      expect(() => dispatchAction(state, bad)).toThrow();
    }
    expect(JSON.stringify(state)).toBe(before);
    const result = dispatchAction(state, action('own', 4));
    expect(result.state.players.player.board[3]).toBeNull();
    expect(result.state.players.player.board[4]).toEqual({...state.players.player.board[3], slotIndex: 4, armor: 3});
    expect(result.events.filter(e => 'instanceId' in e && e.instanceId === 'own').map(e => e.type)).toEqual(['CREATURE_MOVED']);
    expect(result.events.map(e => e.type)).not.toContain('CARD_DRAWN');
  });

  it('accepts the right seat’s board indices over PvP and returns mirrored event ownership', () => {
    const state = scene(MOVE, 'ai');
    state.players.ai.board[0] = minion('own', 'ai', 0);
    const result = dispatchAction(state, remapActionFromClient(action('own', 1), 'ai'));
    expect(projectStateForSeat(result.state, 'ai').players.player.board[1]?.instanceId).toBe('own');
    expect(projectEventsForSeat(result.events, 'ai', result.state)).toContainEqual(
      expect.objectContaining({type: 'CREATURE_MOVED', fromSlot: 0, toSlot: 1, ownerId: 'player'}));
  });

  it('has the bot choose a legal destination and excludes isolated allies', () => {
    const state = scene(MOVE, 'ai');
    state.players.ai.board[0] = minion('isolated', 'ai', 0);
    state.players.ai.board[1] = minion('anchored', 'ai', 1);
    state.players.ai.board[2] = minion('hasty', 'ai', 2);
    expect(getValidTargetsForCard(state, 'ai', 'spell')).toEqual([ref('hasty')]);
    const best = computeNextAiAction(state);
    expect(best).toMatchObject({type: 'PLAY_CARD', target: ref('hasty'), slotIndex: 3});
    expect(dispatchAction(state, best!).state.players.ai.board[3]?.instanceId).toBe('hasty');
  });

  it.each([
    ['glo-ctl-blu-09', 'ai'], ['glo-ctl-gry-07', 'ai'], ['glo-ctl-yel-03', 'player'],
  ] as const)('moves %s only on the selected creature’s own side and grants no armor', (id, side) => {
    const state = scene(id);
    const other = side === 'player' ? 'ai' : 'player';
    state.players[side].board[3] = minion('moving', side, 3, {armor: 0});
    state.players[side].board[2] = minion('armored', side, 2);
    state.players[other].board[4] = minion('other-row', other, 4);
    if (id === 'glo-ctl-gry-07') expect(() => dispatchAction(state, action('armored', 1))).toThrow();
    expect(() => dispatchAction(state, action('other-row', 5))).toThrow();
    const result = dispatchAction(state, action('moving', 4));
    expect(result.state.players[side].board[4]).toMatchObject({instanceId: 'moving', armor: 0});
    expect(result.state.players[other].board[4]?.instanceId).toBe('other-row');
  });

  it('the store offers enemy row slots and ignores occupancy of own row', () => {
    const state = scene('glo-ctl-blu-09');
    state.players.ai.board[3] = minion('enemy', 'ai', 3);
    state.players.player.board[4] = minion('ally', 'player', 4);
    useGameStore.setState({gameState: state, displayState: state, isAnimating: false, interaction: {mode:'IDLE'}});
    useGameStore.getState().selectHandCard('spell');
    useGameStore.getState().commitTarget(ref('enemy'));
    expect(useGameStore.getState().interaction).toMatchObject({mode: 'SLOT_PICK', validSlots: [2,4], moveDestinationOwner: 'ai'});
    useGameStore.getState().commitSlotPlacement(4);
    expect(useGameStore.getState().gameState?.players.ai.board[4]?.instanceId).toBe('enemy');
    expect(useGameStore.getState().gameState?.players.player.board[4]?.instanceId).toBe('ally');
  });

  it('supports target then slot in the real UI store without spending before the destination', () => {
    const state = scene(MOVE);
    state.players.player.board[3] = minion('token', 'player', 3, {cardId: 'squire_token'});
    useGameStore.setState({gameState: state, displayState: state, isAnimating: false, interaction: {mode:'IDLE'}});
    useGameStore.getState().selectHandCard('spell');
    expect(useGameStore.getState().interaction.mode).toBe('CARD_TARGET');
    useGameStore.getState().commitTarget(ref('token'));
    expect(useGameStore.getState().gameState?.players.player.hand[0]?.instanceId).toBe('spell');
    expect(useGameStore.getState().interaction).toMatchObject({mode: 'SLOT_PICK', validSlots: [2, 4], moveDestinationOwner: 'player'});
    useGameStore.getState().commitSlotPlacement(0);
    expect(useGameStore.getState().interaction.mode).toBe('SLOT_PICK');
    useGameStore.getState().commitSlotPlacement(2);
    expect(useGameStore.getState().gameState?.players.player.board[2]?.instanceId).toBe('token');
  });
});

describe('GLOJO White deck-bottom removal', () => {
  it.each(['burn','poison','laceration'] as const)('accepts %s without graveyard or death triggers; future draw remains private', status => {
    const state = scene(BOTTOM);
    state.players.ai.deck = [{instanceId: 'top', cardId: 'iron_golem'}];
    state.players.ai.board[0] = minion('candidate', 'ai', 0, {cardId: 'chrono_warden_golem',
      statuses: {...createEmptyStatuses(), [status]: 1}});
    state.players.ai.board[1] = minion('large', 'ai', 1, {health: 3,
      statuses: {...createEmptyStatuses(), [status]: 1}});
    state.players.ai.board[2] = minion('wrong-status', 'ai', 2,
      {statuses: {...createEmptyStatuses(), bleeding: 1}});
    expect(getValidTargetsForCard(state, 'player', 'spell')).toEqual([ref('candidate')]);
    const {state: next, events} = dispatchAction(state, action('candidate'));
    expect(next.players.ai.board[0]).toBeNull();
    expect(next.players.ai.deck.map(c => c.instanceId)).toEqual(['top','candidate']);
    expect(next.players.ai.graveyard).toEqual(state.players.ai.graveyard);
    expect(next.players.ai.resources).toEqual(state.players.ai.resources);
    expect(events.map(e => e.type)).not.toContain('FINAL_TRIGGER_FIRED');
    expect(projectStateForSeat(next, 'player').players.ai.deck[1]).not.toMatchObject({instanceId: 'candidate'});
    const drawn: GameEvent[] = [];
    drawCards(next, 'ai', 2, drawn);
    expect(projectEventsForSeat(drawn, 'player', next)).not.toContainEqual(expect.objectContaining({instanceId: 'candidate'}));
  });

  it('dissipates rather than shuffling a token into its owner’s deck', () => {
    const state = scene(BOTTOM);
    state.players.ai.board[0] = minion('token', 'ai', 0, {cardId: 'squire_token',
      statuses: {...createEmptyStatuses(), burn: 1}});
    const result = dispatchAction(state, action('token'));
    expect(result.state.players.ai.deck).toEqual(state.players.ai.deck);
    expect(result.events).toContainEqual(expect.objectContaining({type: 'CREATURE_LEFT_BOARD', destination: 'DISSIPATED'}));
    expect(result.events.map(e => e.type)).not.toContain('MINION_DIED');
  });
});
