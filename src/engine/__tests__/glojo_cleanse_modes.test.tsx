import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CastModePicker } from '@/components/CastModePicker';
import { LocaleProvider } from '@/i18n/Locale';
import { useGameStore } from '@/store/useGameStore';
import { remapActionFromClient } from '../../../server/projection';
import mapping from '../../glojo/cleanse-modes.json';
import { computeNextAiAction } from '../ai';
import { createMatch, createEmptyStatuses, dispatchAction,
  type CardDefinition, type GameAction, type MinionInstance, type PlayerId } from '../index';

vi.mock('../cardRegistry', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../cardRegistry')>();
  const fixture = (id: string): CardDefinition | undefined => {
    const mode = mapping[id as keyof typeof mapping];
    if (!mode) return undefined;
    return { ...actual.getCardDef('iron_golem'), ...mode, id, effects: [],
      name: id, nameEn: id, keywords: [] } as CardDefinition;
  };
  return { ...actual, getCardDef: (id: string) => fixture(id) ?? actual.getCardDef(id),
    getCardDefView: (id: string) => fixture(id) ?? actual.getCardDefView(id),
    findCardDefView: (id: string) => fixture(id) ?? actual.findCardDefView(id),
    findCardDef: (id: string) => fixture(id) ?? actual.findCardDef(id) };
});

function setup(id: keyof typeof mapping, owner: PlayerId = 'player') {
  const { state } = createMatch({playerDeckId: 'yellow_deck', aiDeckId: 'black_deck', aiDifficulty: 'normal', seed: 9});
  state.phase = 'PLAYING'; state.turnStep = 'MAIN_2'; state.activePlayer = owner;
  state.players[owner].hand = [{instanceId: 'cleanser', cardId: id}];
  state.players[owner].manaPool.GRAY = 10;
  for (const side of ['player', 'ai'] as const) {
    const minion: MinionInstance = {
      instanceId: side + '-minion', cardId: 'iron_golem', ownerId: side, slotIndex: 0,
      attack: 2, health: 4, maxHealth: 4, baseAttack: 2, baseHealth: 4, armor: 0, keywords: [],
      tempAttackBonus: 0, tempHealthBonus: 0, tempKeywords: [],
      statuses: {...createEmptyStatuses(), wet: 4, freeze: 2, poison: 6, laceration: 4},
      tapped: false, summoningSickness: false, activatedUsedThisTurn: false,
    };
    state.players[side].board[0] = minion;
  }
  return state;
}

function cast(playerId: PlayerId, castMode?: string): Extract<GameAction, {type:'PLAY_CARD'}> {
  return {type: 'PLAY_CARD', playerId, instanceId: 'cleanser', castMode,
    target: {kind: 'MINION', instanceId: playerId + '-minion'}};
}

describe('GLOJO exclusive cleanse choices', () => {
  it.each([
    ['GLO-CTL-WHT-04', 'wet', {wet: 2, freeze: 2}],
    ['GLO-CTL-WHT-04', 'freeze', {wet: 4, freeze: 1}],
    ['GLO-CTL-WHT-07', 'poison', {poison: 0, laceration: 4}],
    ['GLO-CTL-WHT-07', 'laceration', {poison: 6, laceration: 0}],
  ] as const)('resolves exactly the %s, %s branch', (id, mode, statuses) => {
    const state = setup(id);
    const { state: result, events } = dispatchAction(state, cast('player', mode));
    expect(result.players.player.board[0]?.statuses).toMatchObject(statuses);
    expect(events.filter(event => event.type === 'STATUS_REMOVED')).toHaveLength(1);
    expect(result.players.player.hand).toHaveLength(0);
  });

  it('rejects missing/forged mode or enemy targeting before spending, and preserves mode after online seat remap', () => {
    const state = setup('GLO-CTL-WHT-04');
    for (const mode of [undefined, 'poison', 'wet,freeze']) {
      expect(() => dispatchAction(state, cast('player', mode))).toThrow(/cast mode/);
    }
    expect(() => dispatchAction(state, {...cast('player', 'wet'),
      target: {kind: 'MINION', instanceId: 'ai-minion'}})).toThrow();
    expect(state.players.player.hand).toHaveLength(1);
    expect(state.players.player.manaPool.GRAY).toBe(10);
    const local = {...cast('player', 'wet'), target: {kind:'MINION' as const, instanceId: 'ai-minion'}};
    const next = dispatchAction(setup('GLO-CTL-WHT-04', 'ai'), remapActionFromClient(local, 'ai')).state;
    expect(next.players.ai.board[0]?.statuses).toMatchObject({wet: 2, freeze: 2});
  });

  it('picks a beneficial mode with an eligible target as AI', () => {
    const state = setup('GLO-CTL-WHT-07', 'ai');
    const action = computeNextAiAction(state);
    expect(action).toMatchObject(cast('ai', 'poison'));
    expect(dispatchAction(state, action!).state.players.ai.board[0]?.statuses.poison).toBe(0);
  });

  it('can cancel without casting, then chooses one mode and commits only upon target selection', () => {
    const initialStore = useGameStore.getState();
    const state = setup('GLO-CTL-WHT-04');
    try {
      useGameStore.setState({ gameState: state, isAnimating: false });
      render(<LocaleProvider><CastModePicker state={state} /></LocaleProvider>);
      act(() => useGameStore.getState().selectHandCard('cleanser'));
      expect(screen.getByRole('dialog')).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: /Cancel|ยกเลิก/ }));
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(useGameStore.getState().gameState?.players.player.hand).toHaveLength(1);
      act(() => useGameStore.getState().selectHandCard('cleanser'));
      fireEvent.click(screen.getByRole('button', { name: /remove up to 2 wet|ลบเปียกสูงสุด 2/i }));
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(useGameStore.getState().interaction).toMatchObject({ mode: 'CARD_TARGET', pendingCastMode: 'wet' });
      expect(useGameStore.getState().gameState?.players.player.hand).toHaveLength(1);
      act(() => useGameStore.getState().commitTarget({ kind: 'MINION', instanceId: 'player-minion' }));
      expect(useGameStore.getState().gameState?.players.player.board[0]?.statuses).toMatchObject({wet: 2, freeze: 2});
    } finally {
      useGameStore.setState(initialStore);
    }
  });
});
