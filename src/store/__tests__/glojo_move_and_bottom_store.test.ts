import {describe, expect, it, vi} from 'vitest';
import {
  createMatch,
  createEmptyStatuses,
  createEmptyManaPool,
  type CardDefinition,
  type MinionInstance,
  type PlayerId,
} from '@/engine';
import {useGameStore} from '@/store/useGameStore';

vi.mock('@/engine/cardRegistry', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/engine/cardRegistry')>();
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
      ...(move ? (id === 'glo-ctl-gry-07' ? {creatureTargetFilter: {noArmor: true}} : {}) : {creatureTargetFilter: {maxCurrentHp: 2, requiredAnyStatuses: ['burn', 'poison', 'laceration']}}),
      effects: move ? [{type: 'MOVE_CREATURE_ADJACENT', armor: id === 'glo-ctl-gry-04' ? 1 : 0}] : [{type: 'PUT_CREATURE_UNDER_DECK'}],
      keywords: [], collectible: true, description: '', rarity: move ? 'COMMON' : 'RARE',
      art: {theme: 'nature', emblem: 'test', accentColor: '#000', bgGradient: '#000'},
    };
  };
  return {
    ...actual,
    getCardDef: (id: string) => fixture(id) ?? actual.getCardDef(id),
    getCardDefView: (id: string) => fixture(id) ?? actual.getCardDefView(id),
    findCardDefView: (id: string) => fixture(id) ?? actual.findCardDefView(id),
    findCardDef: (id: string) => fixture(id) ?? actual.findCardDef(id),
  };
});

const MOVE = 'glo-ctl-gry-04';
const ref = (instanceId: string) => ({kind: 'MINION', instanceId} as const);
const minion = (
  instanceId: string,
  ownerId: PlayerId,
  slotIndex: number,
  overrides: Partial<MinionInstance> = {}
): MinionInstance => ({
  instanceId, ownerId, slotIndex, cardId: 'aeon_chronomancer', attack: 4, health: 2, maxHealth: 6,
  baseAttack: 3, baseHealth: 6, armor: 2, keywords: ['ETB'], statuses: createEmptyStatuses(),
  tapped: true, summoningSickness: true, activatedUsedThisTurn: true,
  tempAttackBonus: 0, tempHealthBonus: 0, tempKeywords: [], ...overrides,
});

function scene(id: string, caster: PlayerId = 'player') {
  const {state} = createMatch({
    playerDeckId: 'green_deck',
    aiDeckId: 'green_deck',
    aiDifficulty: 'normal',
    seed: 1174,
  });
  state.phase = 'PLAYING';
  state.turnStep = 'MAIN_1';
  state.activePlayer = caster;
  state.players[caster].manaPool = {...createEmptyManaPool(), GRAY: 3, WHITE: 3, BLUE: 3, YELLOW: 3};
  state.players[caster].hand = [{instanceId: 'spell', cardId: id}];
  return state;
}

describe('GLOJO adjacent movement (store)', () => {
  it('the store offers enemy row slots and ignores occupancy of own row', () => {
    const state = scene('glo-ctl-blu-09');
    state.players.ai.board[3] = minion('enemy', 'ai', 3);
    state.players.player.board[4] = minion('ally', 'player', 4);
    useGameStore.setState({gameState: state, displayState: state, isAnimating: false, interaction: {mode: 'IDLE'}});
    useGameStore.getState().selectHandCard('spell');
    useGameStore.getState().commitTarget(ref('enemy'));
    expect(useGameStore.getState().interaction).toMatchObject({mode: 'SLOT_PICK', validSlots: [2, 4], moveDestinationOwner: 'ai'});
    useGameStore.getState().commitSlotPlacement(4);
    expect(useGameStore.getState().gameState?.players.ai.board[4]?.instanceId).toBe('enemy');
    expect(useGameStore.getState().gameState?.players.player.board[4]?.instanceId).toBe('ally');
  });

  it('supports target then slot in the real UI store without spending before the destination', () => {
    const state = scene(MOVE);
    state.players.player.board[3] = minion('token', 'player', 3, {cardId: 'squire_token'});
    useGameStore.setState({gameState: state, displayState: state, isAnimating: false, interaction: {mode: 'IDLE'}});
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
