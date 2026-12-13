// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createEmptyManaPool, type GameState } from '@/engine';
import { loadLocalPveProgress, LOCAL_PVE_PROGRESS_KEY, saveLocalPveProgress } from '@/storage/localPveProgress';
import { registerGameStoreAuthHooks, useGameStore } from '@/store/useGameStore';

const clean = { clearedStages: 0, gold: 0 };
function reset() {
  const store = useGameStore.getState();
  if (store.pveActiveNpcId) store.returnToPveCampaign();
  store.returnToLobby();
  useGameStore.setState({ pveProgress: clean, pveLastNpcId: null, customDecks: [] });
  window.localStorage.removeItem(LOCAL_PVE_PROGRESS_KEY);
  window.localStorage.removeItem('arcane-pve-demo-20261212');
}
function prepareLethal() {
  const current = useGameStore.getState().gameState!;
  const pool = { ...createEmptyManaPool(), RED: 5 };
  // Seed a repeatable one-point lethal state, then play a genuine card through
  // the store action and game reducer to exercise the actual settlement.
  const seeded: GameState = {
    ...current,
    phase: 'PLAYING',
    turnStep: 'MAIN_1',
    activePlayer: 'player',
    players: {
      ...current.players,
      player: {
        ...current.players.player,
        mulliganDone: true,
        manaPickedThisTurn: true,
        manaPool: pool,
        maxManaPool: { ...pool },
        hand: [{ instanceId: 'fixture-ignition', cardId: 'searing_ignition' }],
      },
      ai: {
        ...current.players.ai,
        mulliganDone: true,
        hero: { ...current.players.ai.hero, hp: 1, armor: 0 },
      },
    },
  };
  useGameStore.setState({gameState: seeded, displayState: seeded});
  useGameStore.getState().playCard('fixture-ignition', { target: {kind: 'HERO', playerId: 'ai'} });
}

describe('PvE campaign local store', () => {
  beforeEach(reset);
  afterEach(reset);

  it('starts the actual first NPC and rejects locked episodes, preview progress, and invalid decks', () => {
    window.localStorage.setItem('arcane-pve-demo-20261212', '70');
    const store = useGameStore.getState();
    store.openPveCampaign();
    expect(useGameStore.getState().screen).toBe('PVE');
    expect(store.startPveMatch('white-02','red_deck')).toBe(false);
    expect(store.startPveMatch('fake-01','red_deck')).toBe(false);
    expect(store.startPveMatch('white-01','fake-deck')).toBe(false);
    const red = store.getDeckList().find(deck => deck.id === 'red_deck')!;
    useGameStore.setState({ customDecks: [{ ...red, id: 'custom_illegal', cardIds: Array(40).fill('searing_ignition') }] });
    expect(store.startPveMatch('white-01','custom_illegal')).toBe(false);
    expect(store.startPveMatch('white-01','red_deck',{ seed:1, instantAnimations:true })).toBe(true);
    const game = useGameStore.getState().gameState!;
    expect(game.players.ai.hero).toMatchObject({hp:25,maxHp:25});
    expect(game.players.player.hero).toMatchObject({hp:40,maxHp:40});
    expect(game.players.ai.deckId).toBe('pve-white-01');
    expect(game.players.ai.deck.length + game.players.ai.hand.length).toBe(40);
    expect(store.startPveMatch('white-01','red_deck')).toBe(false);
  });

  it('keeps concession free and retry/exit on the campaign route', () => {
    const store = useGameStore.getState();
    store.openPveCampaign();
    store.startPveMatch('white-01','red_deck',{ seed:1, instantAnimations:true });
    store.concede();
    expect(useGameStore.getState().pveLastResult).toEqual({ npcId:'white-01', won:false, advanced:false, goldAwarded:0 });
    expect(loadLocalPveProgress()).toEqual(clean);
    expect(store.startPveMatch('white-01','red_deck')).toBe(false);
    store.rematch();
    expect(useGameStore.getState().screen).toBe('PVE');
    expect(useGameStore.getState().gameState).toBeNull();
    expect(useGameStore.getState().pveActiveNpcId).toBeNull();
    expect(useGameStore.getState().pveLastResult?.won).toBe(false);
    expect(useGameStore.getState().pveLastNpcId).toBe('white-01');
    store.returnToLobby();
    expect(useGameStore.getState().screen).toBe('LOBBY');
  });

  it('credits a boss once, saves progression, and grants no additional gold on replay', () => {
    saveLocalPveProgress({clearedStages:49, gold:700});
    const store = useGameStore.getState();
    store.openPveCampaign();
    expect(useGameStore.getState().pveProgress).toEqual({clearedStages:49,gold:700});
    expect(store.startPveMatch('red-10','red_deck',{seed:11,instantAnimations:true})).toBe(true);
    expect(useGameStore.getState().gameState?.players.ai.hero.hp).toBe(100);
    prepareLethal();
    expect(useGameStore.getState().gameState?.winner).toBe('PLAYER_WIN');
    expect(useGameStore.getState().pveLastResult).toEqual({ npcId:'red-10', won:true, advanced:true, goldAwarded:300 });
    expect(loadLocalPveProgress()).toEqual({clearedStages:50,gold:1000});
    store.returnToPveCampaign();
    expect(useGameStore.getState().pveLastResult).toMatchObject({npcId:'red-10', goldAwarded:300});
    expect(store.startPveMatch('red-10','red_deck',{seed:12,instantAnimations:true})).toBe(true);
    prepareLethal();
    expect(useGameStore.getState().pveLastResult).toEqual({ npcId:'red-10', won:true, advanced:false, goldAwarded:0 });
    expect(loadLocalPveProgress()).toEqual({clearedStages:50,gold:1000});
  });

  it('does not unlock the next Episode for a duel win with an unfinished quest', () => {
    const store=useGameStore.getState();
    store.openPveCampaign();
    expect(store.startPveMatch('white-01','red_deck',{seed:24,instantAnimations:true})).toBe(true);
    prepareLethal();
    expect(useGameStore.getState().gameState?.winner).toBe('PLAYER_WIN');
    expect(useGameStore.getState().pveLastResult).toMatchObject({npcId:'white-01',won:false,advanced:false,goldAwarded:0});
    expect(loadLocalPveProgress()).toEqual(clean);
    store.returnToPveCampaign();
    expect(store.startPveMatch('white-02','red_deck')).toBe(false);
  });

  it('does not settle an ordinary bot win into campaign progress', () => {
    const store = useGameStore.getState();
    store.updateSettings({playerDeckId:'red_deck', aiDeckId:'white_deck'});
    store.startMatch({seed:1, instantAnimations:true});
    prepareLethal();
    expect(useGameStore.getState().gameState?.winner).toBe('PLAYER_WIN');
    expect(useGameStore.getState().pveLastResult).toBeNull();
    expect(loadLocalPveProgress()).toEqual(clean);
  });

  it('does not trust stale or malformed saves for offline balances', () => {
    window.localStorage.setItem(LOCAL_PVE_PROGRESS_KEY, JSON.stringify({ version: 99, progress: {clearedStages: 70, gold: 999999} }));
    expect(loadLocalPveProgress()).toEqual(clean);
    saveLocalPveProgress({ clearedStages:20,gold:999999 });
    saveLocalPveProgress({ clearedStages:10,gold:999999 });
    expect(loadLocalPveProgress()).toEqual({clearedStages:20,gold:250});
  });
});

it('separates guest progress and cloud saves, including retries and account switches', async () => {
  reset();
  const game = useGameStore.getState;
  saveLocalPveProgress({clearedStages:20,gold:250});
  let attempts = 0;
  registerGameStoreAuthHooks({onPveFinish: async (uid,id,moves) => {
    expect(uid).toBe('a');
    expect(id).toBe('ticket');
    expect(moves.length).toBeGreaterThan(0);
    if (++attempts === 1) throw new Error('offline');
    return {progress:{gold:50,clearedStages:3},goldAwarded:0,advanced:true,won:true};
  }});
  try {
    game().setPveAccount('a',{clearedStages:2,gold:50});
    game().openPveCampaign();
    expect(game().pveProgress).toEqual({clearedStages:2,gold:50});
    expect(game().startPveMatch('white-03','red_deck')).toBe(false);
    expect(game().startPveMatch('white-03','red_deck',{instantAnimations:true,ticket:{runId:'ticket',seed:419,colors:['RED']}})).toBe(true);
    prepareLethal();
    await Promise.resolve();
    expect(game().pveSaveError).toBe(true);
    expect(game().pveProgress.clearedStages).toBe(2);
    game().retryPveSave();
    await Promise.resolve();
    expect(game().pveProgress.clearedStages).toBe(3);
    game().setPveAccount('b',{clearedStages:0,gold:50});
    expect(game().pveProgress).toEqual({clearedStages:0,gold:50});
    game().setPveAccount(null);
    expect(game().pveProgress).toEqual({clearedStages:20,gold:250});
  } finally {
    registerGameStoreAuthHooks(null);
    game().setPveAccount(null);
    reset();
  }
});
