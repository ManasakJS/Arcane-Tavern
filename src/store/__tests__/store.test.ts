// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createEmptyManaPool,
  createEmptyStatuses,
  createMatch,
  getAllDecks,
  MAX_CREATURE_SLOTS,
  STARTING_HERO_HP,
  type DeckPreset,
  type GameState,
  type MinionInstance,
} from '@/engine';
import { sfx } from '@/audio/sfx';
import { computeViewportMode } from '@/hooks/useViewportMode';
import {
  getSavedSessionToken,
  HIDDEN_CARD_ID,
  onlineClient,
  saveSessionToken,
} from '@/net/onlineClient';
import { CUSTOM_DECKS_STORAGE_KEY } from '@/storage/customDecks';
import { useGameStore } from '@/store/useGameStore';

function makeEmptyBoard(): (MinionInstance | null)[] {
  return Array.from({ length: MAX_CREATURE_SLOTS }, () => null);
}

function makeMinion(
  overrides: Partial<MinionInstance> & {
    instanceId: string;
    cardId: string;
    ownerId: 'player' | 'ai';
    slotIndex: number;
  }
): MinionInstance {
  return {
    attack: 2,
    health: 3,
    maxHealth: 3,
    baseAttack: 2,
    baseHealth: 3,
    armor: 0,
    keywords: [],
    tempAttackBonus: 0,
    tempHealthBonus: 0,
    tempKeywords: [],
    statuses: createEmptyStatuses(),
    tapped: false,
    summoningSickness: false,
    activatedUsedThisTurn: false,
    ...overrides,
  };
}

function findSeedWithFirstPlayer(target: 'player' | 'ai'): number {
  for (let seed = 1; seed < 300; seed++) {
    const { state } = createMatch({
      playerDeckId: 'red_deck',
      aiDeckId: 'blue_deck',
      playerColor: 'RED',
      aiColor: 'BLUE',
      aiDifficulty: 'normal',
      seed,
    });
    if (state.firstPlayer === target) {
      return seed;
    }
  }
  throw new Error(`No seed found for firstPlayer=${target}`);
}

function findSeedWithRedFiendAndIncineration(): number {
  for (let seed = 1; seed < 800; seed++) {
    const { state } = createMatch({
      playerDeckId: 'red_deck',
      aiDeckId: 'blue_deck',
      playerColor: 'RED',
      aiColor: 'BLUE',
      aiDifficulty: 'normal',
      seed,
    });
    if (state.firstPlayer === 'player') {
      const hasFiend = state.players.player.hand.some((c) => c.cardId === 'gbr-v2-red-013');
      const hasIncineration = state.players.player.hand.some((c) => c.cardId === 'gbr-v2-red-034');
      if (hasFiend && hasIncineration && state.players.player.hand.some(c=>c.cardId!=='gbr-v2-red-013'&&c.cardId!=='gbr-v2-red-034')) {
        return seed;
      }
    }
  }
  throw new Error('Could not find deterministic red_deck seed with Furnace Fiend + Absolute Incineration');
}

function installMemoryStorage(prop: 'localStorage' | 'sessionStorage'): void {
  const data = new Map<string, string>();
  const storage: Storage = {
    get length() {
      return data.size;
    },
    clear() {
      data.clear();
    },
    getItem(key: string) {
      return data.has(key) ? data.get(key)! : null;
    },
    key(index: number) {
      return Array.from(data.keys())[index] ?? null;
    },
    removeItem(key: string) {
      data.delete(key);
    },
    setItem(key: string, value: string) {
      data.set(key, String(value));
    },
  };
  Object.defineProperty(window, prop, {
    value: storage,
    configurable: true,
    writable: true,
  });
}

describe('Zustand MTG v2 GameStore Integration', () => {
  beforeEach(() => {
    installMemoryStorage('localStorage');
    installMemoryStorage('sessionStorage');
    window.localStorage.removeItem(CUSTOM_DECKS_STORAGE_KEY);
    saveSessionToken(null);
    const store = useGameStore.getState();
    store.refreshCustomDecks();
    store.returnToLobby();
    store.clearOnlineError();
    store.updateSettings({
      muted: true,
      turnTimerEnabled: false,
      aiDifficulty: 'normal',
      playerColor: 'RED',
      aiColor: 'BLUE',
      fxQuality: 'high',
      vfxPreset: 'balanced',
      reduceFlashes: false,
      reduceShake: false,
      autoPickPrimaryMana: false,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('shuffles both fixed decks again on rematch without changing their contents', () => {
    let seed = 31;
    vi.spyOn(globalThis.crypto, 'getRandomValues').mockImplementation((out) => {
      if (out instanceof Uint32Array) out[0] = seed++;
      return out;
    });
    const store = useGameStore.getState();
    store.updateSettings({ playerDeckId: 'red_deck', aiDeckId: 'blue_deck' });
    const view = () => {
      const match = useGameStore.getState().gameState!;
      const cards = (p: 'player' | 'ai') =>
        [...match.players[p].hand, ...match.players[p].deck].map((card) => card.cardId);
      return { id: match.matchId, player: cards('player'), ai: cards('ai') };
    };

    store.startMatch({ instantAnimations: true });
    const first = view();
    store.rematch();
    const second = view();
    expect(second.id).not.toBe(first.id);
    for (const seat of ['player', 'ai'] as const) {
      expect(second[seat]).not.toEqual(first[seat]);
      expect([...second[seat]].sort()).toEqual([...first[seat]].sort());
    }

    store.startMatch({ instantAnimations: true, seed: 42 });
    const fixed = view();
    store.startMatch({ instantAnimations: true, seed: 42 });
    expect(view()).toEqual(fixed);
    expect(seed).toBe(33); // seeded games bypass fresh entropy
  });

  it('draws random opponents from all eligible mono and two-color presets', () => {
    const store = useGameStore.getState();
    store.updateSettings({ playerDeckId: 'red_deck', aiDeckId: 'random' });
    const expected = getAllDecks().filter((deck) => !(deck.colors ?? [deck.color]).includes('RED'));
    const seen = new Set<string>();
    for (let seed = 0; seed < expected.length * 16 && seen.size < expected.length; seed++) {
      store.startMatch({ instantAnimations: true, seed });
      const opponent = useGameStore.getState().gameState!.players.ai;
      seen.add(opponent.deckId);
    }
    expect(seen).toEqual(new Set(expected.map((deck) => deck.id)));
    expect(expected.filter((deck) => deck.colors?.length === 2 && !deck.id.startsWith('variant_'))).toHaveLength(15);
  });

  it('walks active GBR Red 40-HP flow: MANA_PICK -> pickTurnMana -> slot playCard -> combat -> AI turn -> instant -> concede -> rematch -> lobby', () => {
    const seed = findSeedWithRedFiendAndIncineration();

    // 1. Lobby -> startMatch
    useGameStore.getState().startMatch({ instantAnimations: true, seed });
    let s = useGameStore.getState();
    expect(s.screen).toBe('GAME');
    expect(s.gameState?.phase).toBe('MULLIGAN');
    expect(s.gameState?.players.player.hero.color).toBe('RED');
    expect(s.gameState?.players.ai.hero.color).toBe('BLUE');
    expect(s.gameState?.players.player.hero.hp).toBe(STARTING_HERO_HP);
    expect(s.gameState?.players.player.board).toHaveLength(MAX_CREATURE_SLOTS);
    expect(s.gameState?.players.player.field).toBeNull();
    expect(s.actionLog.length).toBeGreaterThanOrEqual(1);

    // 2. confirmMulligan -> Turn 1 starts in MANA_PICK
    const thirdCard = s.gameState!.players.player.hand.find(
      (c) => c.cardId !== 'gbr-v2-red-013' && c.cardId !== 'gbr-v2-red-034'
    )!;
    useGameStore.getState().confirmMulligan([thirdCard.instanceId]);
    s = useGameStore.getState();
    expect(s.gameState?.phase).toBe('PLAYING');
    expect(s.gameState?.turnStep).toBe('MANA_PICK');
    expect(s.gameState?.activePlayer).toBe('player');

    // 3. Pick Turn Mana (RED) -> MAIN_1
    useGameStore.getState().pickTurnMana('RED');
    s = useGameStore.getState();
    expect(s.gameState?.turnStep).toBe('MAIN_1');
    expect(s.gameState?.players.player.manaPool.RED).toBe(1);
    expect(s.gameState?.players.player.maxManaPool.RED).toBe(1);

    // 4. Play Furnace Fiend into slotIndex 0 (Flank!)
    const goblin = s.gameState!.players.player.hand.find((c) => c.cardId === 'gbr-v2-red-013')!;
    useGameStore.getState().playCard(goblin.instanceId, { slotIndex: 0 });
    s = useGameStore.getState();
    expect(s.gameState!.players.player.board[0]?.instanceId).toBe(goblin.instanceId);

    // 5. The new 1-mana creature has normal summoning sickness: no attack on entry.
    useGameStore.getState().enterCombat();
    expect(useGameStore.getState().gameState!.turnStep).toBe('DECLARE_ATTACKERS');

    useGameStore.getState().toggleAttacker(goblin.instanceId);
    expect(useGameStore.getState().gameState!.combat?.attackers).toEqual([]);

    useGameStore.getState().confirmAttackers();
    s = useGameStore.getState();
    expect(s.gameState!.turnStep).toBe('MAIN_2');
    expect(s.gameState!.players.ai.hero.hp).toBe(STARTING_HERO_HP);

    // 6. End Turn -> AI plays Turn 2 -> returns to Player Turn 3 MANA_PICK -> pickTurnMana('RED')
    useGameStore.getState().endTurn();
    s = useGameStore.getState();
    expect(s.gameState!.activePlayer).toBe('player');
    expect(s.gameState!.turnStep).toBe('MANA_PICK');
    useGameStore.getState().pickTurnMana('RED');
    s = useGameStore.getState();
    expect(s.gameState!.turnStep).toBe('MAIN_1');
    expect(s.gameState!.players.player.maxManaPool.RED).toBe(2);

    // 7. Cast targeted Sorcery Absolute Incineration via selectHandCard + commitTarget
    const hpBeforeSpell = s.gameState!.players.ai.hero.hp;
    const ignition = s.gameState!.players.player.hand.find((c) => c.cardId === 'gbr-v2-red-034')!;
    useGameStore.getState().selectHandCard(ignition.instanceId, { x: 200, y: 500 });
    const cardInt = useGameStore.getState().interaction;
    expect(cardInt.mode).toBe('CARD_TARGET');
    if (cardInt.mode === 'CARD_TARGET') {
      expect(cardInt.isPlacedPreview).toBe(false);
      useGameStore.getState().commitTarget({ kind: 'HERO', playerId: 'ai' });
    }
    expect(useGameStore.getState().interaction.mode).toBe('IDLE');
    expect(useGameStore.getState().gameState!.players.ai.hero.hp).toBe(hpBeforeSpell - 3);
    expect(useGameStore.getState().recapLog).toContainEqual(expect.objectContaining({
      kind: 'damage', side: 'player', heroSide: 'ai', cardId: 'gbr-v2-red-034', amount: 3,
    }));

    // The cheapest collectible Red Instant now costs 4; use a legal later-combat
    // snapshot with a real Red creature, an opposing blocker, and printed mana.
    const beforeTrick = useGameStore.getState().gameState!;
    const trick = [...beforeTrick.players.player.hand, ...beforeTrick.players.player.deck].find(c=>c.cardId==='gbr-v2-red-078')!;
    expect(trick).toBeDefined();
    const redBoard=makeEmptyBoard(), enemyBoard=makeEmptyBoard();
    redBoard[0]=makeMinion({instanceId:'gbr-fiend-combat',cardId:'gbr-v2-red-013',ownerId:'player',slotIndex:0,attack:3,health:5,maxHealth:5,tapped:true});
    enemyBoard[0]=makeMinion({instanceId:'gbr-wall-block',cardId:'gbr-v2-blue-017',ownerId:'ai',slotIndex:0,attack:6,health:5,maxHealth:5});
    const combatFixture:GameState={...beforeTrick,turnStep:'COMBAT_TRICKS',activePlayer:'player',
      combat:{attackingPlayer:'player',defendingPlayer:'ai',attackers:['gbr-fiend-combat'],blockers:{'gbr-fiend-combat':['gbr-wall-block']},blockedSnapshot:{'gbr-fiend-combat':true},priorityPlayer:'player',tricksPassedBy:[]},
      players:{...beforeTrick.players,player:{...beforeTrick.players.player,board:redBoard,
        hand:[trick],deck:beforeTrick.players.player.deck.filter(c=>c.instanceId!==trick.instanceId),
        manaPool:{...createEmptyManaPool(),RED:4},maxManaPool:{...createEmptyManaPool(),RED:4}},
        ai:{...beforeTrick.players.ai,board:enemyBoard,hand:[],manaPool:createEmptyManaPool()}}};
    useGameStore.setState({gameState:combatFixture,displayState:combatFixture});
    useGameStore.getState().playCard(trick.instanceId);
    const afterTrick=useGameStore.getState().gameState!;
    expect(afterTrick.players.player.manaPool.RED).toBe(0);
    expect(afterTrick.players.player.graveyard.some(c=>c.instanceId===trick.instanceId)).toBe(true);

    // 8. Concede -> Rematch -> Return to Lobby
    useGameStore.getState().concede();
    expect(useGameStore.getState().gameState?.phase).toBe('GAME_OVER');
    expect(useGameStore.getState().gameState?.winner).toBe('AI_WIN');

    useGameStore.getState().rematch();
    expect(useGameStore.getState().screen).toBe('GAME');
    expect(useGameStore.getState().gameState?.phase).toBe('MULLIGAN');
    expect(useGameStore.getState().recapLog).toEqual([]);

    useGameStore.getState().returnToLobby();
    expect(useGameStore.getState().screen).toBe('LOBBY');
    expect(useGameStore.getState().gameState).toBeNull();
  });

  it('syncs deck/color settings, persists customDecks, and supports autoPickPrimaryMana & 0s timer auto-actions', () => {
    // 1. Starter color sync + guild deck selection
    useGameStore.getState().updateSettings({
      muted: true,
      turnTimerEnabled: true,
      aiDifficulty: 'hard',
      playerColor: 'GREEN',
      aiColor: 'WHITE',
    });

    expect(useGameStore.getState().settings).toEqual({
      muted: true,
      bgmMuted: false,
      sfxVolume: 0.8,
      bgmVolume: 0.45,
      turnTimerEnabled: true,
      aiDifficulty: 'hard',
      playerColor: 'GREEN',
      aiColor: 'WHITE',
      playerDeckId: 'green_deck',
      aiDeckId: 'white_deck',
      fxQuality: 'high',
      vfxPreset: 'balanced',
      reduceFlashes: false,
      reduceShake: false,
      autoPickPrimaryMana: false,
    });

    // Dual-color guild deck selection syncs primary color
    useGameStore.getState().updateSettings({ playerDeckId: 'wu_aegis' });
    expect(useGameStore.getState().settings.playerColor).toBe('WHITE');

    // 2. Custom deck CRUD + getDeckList
    const baseWhiteDeck = useGameStore.getState().getDeckList().find((d) => d.id === 'white_deck')!;
    const customDeck: DeckPreset = {
      ...baseWhiteDeck,
      id: 'custom_test_1',
      name: 'Custom Sun',
      nameEn: 'Custom Sun',
      isCustom: true,
    };
    useGameStore.getState().saveCustomDeck(customDeck);
    expect(useGameStore.getState().customDecks).toHaveLength(1);
    expect(useGameStore.getState().getDeckList().some((d) => d.id === 'custom_test_1')).toBe(true);

    useGameStore.getState().updateSettings({
      playerDeckId: 'custom_test_1',
      autoPickPrimaryMana: true,
      fxQuality: 'low',
    });
    expect(useGameStore.getState().settings.fxQuality).toBe('low');

    // 3. autoPickPrimaryMana auto-advances MANA_PICK -> MAIN_1 on mulligan and after AI turn
    const seed = findSeedWithFirstPlayer('player');
    useGameStore.getState().startMatch({ instantAnimations: true, seed });
    useGameStore.getState().confirmMulligan([]);
    expect(useGameStore.getState().gameState?.turnStep).toBe('MAIN_1');
    expect(useGameStore.getState().gameState?.players.player.manaPickedThisTurn).toBe(true);

    // Tick down 60s -> hits 0 -> ends turn -> AI plays -> Player Turn 3 auto-picks mana -> MAIN_1
    for (let i = 0; i < 60; i++) {
      useGameStore.getState().tickTurnTimer();
    }
    const afterTimeout = useGameStore.getState();
    expect(afterTimeout.gameState!.turnNumber).toBe(3);
    expect(afterTimeout.gameState!.activePlayer).toBe('player');
    expect(afterTimeout.gameState!.turnStep).toBe('MAIN_1');
    expect(afterTimeout.turnSecondsLeft).toBe(60);

    // Deleting active custom deck falls back cleanly to starter deck
    useGameStore.getState().deleteCustomDeck('custom_test_1');
    expect(useGameStore.getState().customDecks).toHaveLength(0);
    expect(useGameStore.getState().settings.playerDeckId).toBe('white_deck');
  });

  it('handles player DECLARE_BLOCKERS with 7-slot boards (selectBlocker -> BLOCK_TARGET -> assignBlocker -> confirmBlockers)', () => {
    const seed = findSeedWithFirstPlayer('player');
    useGameStore.getState().startMatch({ instantAnimations: true, seed });
    useGameStore.getState().confirmMulligan([]);

    const base = useGameStore.getState().gameState!;
    const pBoard = makeEmptyBoard();
    const aiBoard = makeEmptyBoard();
    pBoard[2] = makeMinion({
      instanceId: 'p_blk',
      cardId: 'iron_golem',
      ownerId: 'player',
      slotIndex: 2,
      attack: 2,
      health: 3,
      maxHealth: 3,
    });
    aiBoard[2] = makeMinion({
      instanceId: 'ai_att',
      cardId: 'iron_golem',
      ownerId: 'ai',
      slotIndex: 2,
      attack: 3,
      health: 2,
      maxHealth: 2,
      tapped: true,
    });

    const blockingState: GameState = {
      ...base,
      activePlayer: 'ai',
      turnStep: 'DECLARE_BLOCKERS',
      combat: {
        attackingPlayer: 'ai',
        defendingPlayer: 'player',
        attackers: ['ai_att'],
        blockers: { ai_att: [] },
        blockedSnapshot: {},
        priorityPlayer: 'player',
        tricksPassedBy: [],
      },
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          manaPool: createEmptyManaPool(),
          hand: [],
          board: pBoard,
        },
        ai: {
          ...base.players.ai,
          manaPool: createEmptyManaPool(),
          hand: [],
          board: aiBoard,
        },
      },
    };
    useGameStore.setState({ gameState: blockingState, displayState: blockingState });

    useGameStore.getState().selectBlocker('p_blk', { x: 300, y: 400 });
    const blockInt = useGameStore.getState().interaction;
    expect(blockInt.mode).toBe('BLOCK_TARGET');
    if (blockInt.mode === 'BLOCK_TARGET') {
      expect(blockInt.validTargets).toEqual([{ kind: 'MINION', instanceId: 'ai_att' }]);
      useGameStore.getState().commitTarget({ kind: 'MINION', instanceId: 'ai_att' });
    }
    expect(useGameStore.getState().gameState!.combat?.blockers.ai_att).toEqual(['p_blk']);

    useGameStore.getState().assignBlocker('p_blk', null);
    expect(useGameStore.getState().gameState!.combat?.blockers.ai_att).toEqual([]);
    useGameStore.getState().assignBlocker('p_blk', 'ai_att');
    expect(useGameStore.getState().gameState!.combat?.blockers.ai_att).toEqual(['p_blk']);

    useGameStore.getState().confirmBlockers();
    const afterBlock = useGameStore.getState().gameState!;
    expect(afterBlock.players.player.hero.hp).toBe(STARTING_HERO_HP);
    expect(afterBlock.players.player.board.filter(Boolean)).toHaveLength(0);
    expect(afterBlock.players.ai.board.filter(Boolean)).toHaveLength(0);
  });

  it('supports Place-First ETB preview (war_hornblower) with slotIndex, cancel returning card, and commitTarget', () => {
    const seed = findSeedWithFirstPlayer('player');
    useGameStore.getState().startMatch({ instantAnimations: true, seed });
    useGameStore.getState().confirmMulligan([]);

    const current = useGameStore.getState().gameState!;
    const board = makeEmptyBoard();
    board[0] = makeMinion({
      instanceId: 'pos_m0',
      cardId: 'iron_golem',
      ownerId: 'player',
      slotIndex: 0,
    });
    board[2] = makeMinion({
      instanceId: 'pos_m2',
      cardId: 'iron_golem',
      ownerId: 'player',
      slotIndex: 2,
    });

    const pool = { ...createEmptyManaPool(), RED: 6 };
    const seededState: GameState = {
      ...current,
      turnStep: 'MAIN_1',
      players: {
        ...current.players,
        player: {
          ...current.players.player,
          manaPickedThisTurn: true,
          manaPool: pool,
          maxManaPool: { ...pool },
          hand: [{ instanceId: 'c_horn', cardId: 'war_hornblower' }],
          board,
        },
      },
    };
    useGameStore.setState({ gameState: seededState, displayState: seededState });

    // Play War Hornblower into slot 1 -> Place-First preview -> cancel restores cleanly
    useGameStore.getState().playCardToBoard('c_horn', 1);
    const preview = useGameStore.getState().interaction;
    expect(preview.mode).toBe('CARD_TARGET');
    if (preview.mode === 'CARD_TARGET') {
      expect(preview.isPlacedPreview).toBe(true);
      expect(preview.pendingSlotIndex).toBe(1);
    }

    useGameStore.getState().cancelInteraction();
    expect(useGameStore.getState().interaction.mode).toBe('IDLE');
    expect(useGameStore.getState().gameState!.players.player.manaPool.RED).toBe(6);
    expect(
      useGameStore.getState().gameState!.players.player.hand.some((c) => c.instanceId === 'c_horn')
    ).toBe(true);

    // Re-place at slot 1 and commitTarget onto pos_m0 -> +1/+1 buff + slot 1 placement
    useGameStore.getState().playCardToBoard('c_horn', 1);
    useGameStore.getState().commitTarget({ kind: 'MINION', instanceId: 'pos_m0' });
    const afterCommit = useGameStore.getState().gameState!;
    expect(afterCommit.players.player.board[0]?.instanceId).toBe('pos_m0');
    expect(afterCommit.players.player.board[1]?.instanceId).toBe('c_horn');
    expect(afterCommit.players.player.board[2]?.instanceId).toBe('pos_m2');
    expect(afterCommit.players.player.board[0]).toMatchObject({ attack: 3, health: 4 });
  });

  it('supports xPicker, activateAbility (MINION & FIELD), Field replacement, useGraveyardResource, tickClock, graveyard modal, and emotes', () => {
    vi.useFakeTimers();
    const seed = findSeedWithFirstPlayer('player');
    useGameStore.getState().startMatch({ instantAnimations: true, seed });
    useGameStore.getState().confirmMulligan([]);

    const current = useGameStore.getState().gameState!;
    const board = makeEmptyBoard();
    board[3] = makeMinion({
      instanceId: 'archmage_1',
      cardId: 'aegis_archmage',
      ownerId: 'player',
      slotIndex: 3,
      attack: 4,
      health: 6,
      maxHealth: 6,
    });
    const pool = { ...createEmptyManaPool(), YELLOW: 9, WHITE: 6, BLUE: 6 };
    const seeded: GameState = {
      ...current,
      turnStep: 'MAIN_1',
      players: {
        ...current.players,
        player: {
          ...current.players.player,
          hero: { ...current.players.player.hero, hp: 26, maxHp: STARTING_HERO_HP },
          manaPickedThisTurn: true,
          manaPool: pool,
          maxManaPool: { ...pool },
          hand: [
            { instanceId: 'c_aegis_x', cardId: 'radiant_aegis_x' },
            { instanceId: 'c_citadel', cardId: 'golden_citadel_field' },
          ],
          board,
          field: null,
          graveyard: [{ instanceId: 'gy_1', cardId: 'dawn_squire' }],
          resources: { ...createEmptyManaPool(), YELLOW: 6, RED: 4 },
        },
      },
    };
    useGameStore.setState({ gameState: seeded, displayState: seeded });

    // 1. X card via playCard -> opens xPicker -> confirmXPicker(2) (heals 26 -> 28, +4 Armor)
    useGameStore.getState().playCard('c_aegis_x');
    const xp = useGameStore.getState().xPicker;
    expect(xp).not.toBeNull();
    expect(xp?.mode).toBe('PLAY_CARD');
    expect(xp?.maxX).toBe(5); // 6 WHITE mana - 1 WHITE required
    useGameStore.getState().confirmXPicker(2);
    expect(useGameStore.getState().xPicker).toBeNull();
    expect(useGameStore.getState().gameState!.players.player.hero.armor).toBe(4);
    expect(useGameStore.getState().gameState!.players.player.hero.hp).toBe(28);

    // 2. Field placement: Citadel buffs an allied creature on entry without giving hero armor.
    useGameStore.getState().playCard('c_citadel');
    expect(useGameStore.getState().gameState!.players.player.field?.cardId).toBe('golden_citadel_field');
    expect(useGameStore.getState().gameState!.players.player.hero.armor).toBe(4);
    expect(useGameStore.getState().gameState!.players.player.board[3]?.maxHealth).toBe(8);

    // 3. Activate X ability on creature (aegis_archmage -> aegis_ward)
    useGameStore.getState().activateAbility('MINION', 'archmage_1', 'aegis_ward', { x: 400, y: 400 });
    expect(useGameStore.getState().pointerPos).toEqual({ x: 400, y: 400 });
    expect(useGameStore.getState().xPicker?.mode).toBe('ACTIVATE_ABILITY');
    useGameStore.getState().confirmXPicker(1);
    expect(useGameStore.getState().gameState!.players.player.board[3]?.activatedUsedThisTurn).toBe(true);

    // 3b. Citadel ability spends 4 Scrap and grants 6 Hero armor without targeting.
    const armorBeforeCitadel = useGameStore.getState().gameState!.players.player.hero.armor;
    useGameStore.getState().activateAbility('FIELD', 'c_citadel', 'citadel_ward', { x: 80, y: 500 });
    expect(useGameStore.getState().interaction.mode).toBe('IDLE');
    expect(useGameStore.getState().gameState!.players.player.hero.armor).toBe(armorBeforeCitadel+6);
    expect(useGameStore.getState().gameState!.players.player.resources.YELLOW).toBe(2);
    expect(useGameStore.getState().gameState!.players.player.field?.tapped).toBe(true);

    // 3c. Graveyard Resource usage (non-targeted YELLOW Scrap +2 armor; targeted RED Flame -> RESOURCE_TARGET -> commitTarget)
    const armorBeforeScrap = useGameStore.getState().gameState!.players.player.hero.armor;
    useGameStore.getState().useGraveyardResource('YELLOW');
    expect(useGameStore.getState().gameState!.players.player.hero.armor).toBe(armorBeforeScrap + 2);
    expect(useGameStore.getState().gameState!.players.player.resources.YELLOW).toBe(0);

    useGameStore.getState().useGraveyardResource('RED', { origin: { x: 50, y: 300 } });
    const baseFlame = useGameStore.getState().interaction;
    expect(baseFlame.mode).toBe('RESOURCE_TARGET');
    if (baseFlame.mode === 'RESOURCE_TARGET') {
      expect(baseFlame.validTargets).toContainEqual({ kind: 'MINION', instanceId: 'archmage_1' });
      expect(baseFlame.validTargets).toContainEqual({ kind: 'HERO', playerId: 'ai' });
      expect(baseFlame.validTargets).not.toContainEqual({ kind: 'HERO', playerId: 'player' });
    }
    const archmageBeforeFlame = useGameStore.getState().gameState!.players.player.board[3]!;
    useGameStore.getState().commitTarget({ kind: 'MINION', instanceId: 'archmage_1' });
    expect(useGameStore.getState().gameState!.players.player.board[3]!.health).toBe(archmageBeforeFlame.health - 1);

    const afterBaseFlame = structuredClone(useGameStore.getState().gameState!);
    afterBaseFlame.players.player.flameUpgradedForMatch = true;
    useGameStore.setState({ gameState: afterBaseFlame, displayState: afterBaseFlame });
    useGameStore.getState().useGraveyardResource('RED');
    const upgradedFlame = useGameStore.getState().interaction;
    expect(upgradedFlame.mode).toBe('RESOURCE_TARGET');
    if (upgradedFlame.mode === 'RESOURCE_TARGET') {
      expect(upgradedFlame.validTargets).toContainEqual({ kind: 'HERO', playerId: 'ai' });
      expect(upgradedFlame.validTargets).not.toContainEqual({ kind: 'HERO', playerId: 'player' });
    }
    const aiHpBeforeFlame = useGameStore.getState().gameState!.players.ai.hero.hp;
    useGameStore.getState().commitTarget({ kind: 'HERO', playerId: 'ai' });
    expect(useGameStore.getState().interaction.mode).toBe('IDLE');
    expect(useGameStore.getState().gameState!.players.ai.hero.hp).toBe(aiHpBeforeFlame);
    expect(useGameStore.getState().gameState!.players.ai.hero.statuses.burn).toBe(1);

    // 3d. Chess clock tickClock updates activeClockPlayer remainingMs
    const clockBefore = useGameStore.getState().gameState!.clock.remainingMs.player;
    useGameStore.getState().tickClock(500);
    expect(useGameStore.getState().gameState!.clock.remainingMs.player).toBe(clockBefore - 500);

    // 4. Graveyard modal & Emotes
    useGameStore.getState().openGraveyard('player');
    expect(useGameStore.getState().graveyardModalPlayer).toBe('player');
    useGameStore.getState().closeGraveyard();
    expect(useGameStore.getState().graveyardModalPlayer).toBeNull();

    useGameStore.getState().sendEmote('สวัสดี!');
    expect(useGameStore.getState().activeEmotes.player?.text).toBe('สวัสดี!');
    vi.advanceTimersByTime(800);
    expect(useGameStore.getState().activeEmotes.ai?.text).toBe('Nice!');
    vi.advanceTimersByTime(3000);
    expect(useGameStore.getState().activeEmotes.player).toBeNull();
    expect(useGameStore.getState().activeEmotes.ai).toBeNull();
  });

  it('resets turnSecondsLeft on combat transitions & 0s MANA_PICK, and guards sfx v2 cues on suspended/closed AudioContext', () => {
    const seed = findSeedWithFirstPlayer('player');
    useGameStore.getState().startMatch({ instantAnimations: true, seed });
    useGameStore.getState().confirmMulligan([]);

    const base = useGameStore.getState().gameState!;
    const pBoard = makeEmptyBoard();
    const aiBoard = makeEmptyBoard();
    pBoard[0] = makeMinion({
      instanceId: 'p_blk_timer',
      cardId: 'iron_golem',
      ownerId: 'player',
      slotIndex: 0,
    });
    aiBoard[0] = makeMinion({
      instanceId: 'ai_att_timer',
      cardId: 'iron_golem',
      ownerId: 'ai',
      slotIndex: 0,
      tapped: true,
    });

    const blockingWithTrick: GameState = {
      ...base,
      activePlayer: 'ai',
      turnStep: 'DECLARE_BLOCKERS',
      combat: {
        attackingPlayer: 'ai',
        defendingPlayer: 'player',
        attackers: ['ai_att_timer'],
        blockers: { ai_att_timer: [] },
        blockedSnapshot: {},
        priorityPlayer: 'player',
        tricksPassedBy: [],
      },
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          manaPool: { ...createEmptyManaPool(), RED: 1 },
          maxManaPool: { ...createEmptyManaPool(), RED: 1 },
          hand: [{ instanceId: 'p_bolt_timer', cardId: 'lightning_bolt' }],
          board: pBoard,
        },
        ai: {
          ...base.players.ai,
          manaPool: createEmptyManaPool(),
          hand: [],
          board: aiBoard,
        },
      },
    };
    useGameStore.setState({
      gameState: blockingWithTrick,
      displayState: blockingWithTrick,
      turnSecondsLeft: 7,
      pointerPos: { x: 10, y: 20 },
    });

    useGameStore.getState().selectBlocker('p_blk_timer', { x: 333, y: 444 });
    expect(useGameStore.getState().pointerPos).toEqual({ x: 333, y: 444 });
    useGameStore.getState().cancelInteraction();

    useGameStore.getState().confirmBlockers();
    expect(useGameStore.getState().gameState?.turnStep).toBe('COMBAT_TRICKS');
    expect(useGameStore.getState().turnSecondsLeft).toBe(60);

    useGameStore.getState().selectHandCard('p_bolt_timer', { x: 222, y: 555 });
    expect(useGameStore.getState().interaction.mode).toBe('CARD_TARGET');
    expect(useGameStore.getState().pointerPos).toEqual({ x: 222, y: 555 });
    useGameStore.getState().cancelInteraction();

    // Test 0s during MANA_PICK auto-picks mana and advances to MAIN_1
    const manaPickState: GameState = {
      ...base,
      activePlayer: 'player',
      turnStep: 'MANA_PICK',
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          manaPickedThisTurn: false,
        },
      },
    };
    useGameStore.getState().updateSettings({ turnTimerEnabled: true });
    useGameStore.setState({
      gameState: manaPickState,
      displayState: manaPickState,
      turnSecondsLeft: 1,
    });
    useGameStore.getState().tickTurnTimer();
    expect(useGameStore.getState().gameState?.turnStep).toBe('MAIN_1');
    expect(useGameStore.getState().gameState?.players.player.manaPickedThisTurn).toBe(true);

    // Verify sfx v2 cues safely guard suspended/closed AudioContext
    const resumeSpy = vi.fn().mockResolvedValue(undefined);
    const mockCtx = {
      state: 'suspended' as AudioContextState,
      resume: resumeSpy,
      currentTime: 0,
      sampleRate: 44100,
    };
    class MockAudioContext {
      state = mockCtx.state;
      resume = mockCtx.resume;
      currentTime = 0;
      sampleRate = 44100;
    }
    vi.stubGlobal('AudioContext', MockAudioContext);
    sfx.setMuted(false);
    expect(() => {
      sfx.play('armor');
      sfx.play('poison');
      sfx.play('bleed');
      sfx.play('reanimate');
      sfx.play('day_shift');
      sfx.play('night_shift');
      sfx.play('land_tap');
      sfx.play('emote');
    }).not.toThrow();
    expect(resumeSpy).toHaveBeenCalled();
    sfx.setMuted(true);
  });

  it('handles ONLINE MATCH_START, STATE_UPDATE with hidden_card CARD_DRAWN, inspectedCard, and server action routing without local AI', async () => {
    vi.useFakeTimers();
    const sendSpy = vi.spyOn(onlineClient, 'send').mockReturnValue(true);

    // Arrange a projected online match state (opponent hand/deck redacted to HIDDEN_CARD_ID)
    const { state: baseState, events: baseEvents } = createMatch({
      playerDeckId: 'red_deck',
      aiDeckId: 'blue_deck',
      playerColor: 'RED',
      aiColor: 'BLUE',
      aiDifficulty: 'normal',
      seed: 42,
    });
    const projectedStart: GameState = {
      ...baseState,
      players: {
        ...baseState.players,
        ai: {
          ...baseState.players.ai,
          hand: baseState.players.ai.hand.map((c) => ({
            instanceId: c.instanceId,
            cardId: HIDDEN_CARD_ID,
          })),
          deck: baseState.players.ai.deck.map((c) => ({
            instanceId: c.instanceId,
            cardId: HIDDEN_CARD_ID,
          })),
        },
      },
    };

    // 1. MATCH_START transitions into ONLINE game and stores sessionToken
    onlineClient.emitForTest({
      type: 'MATCH_START',
      matchId: projectedStart.matchId,
      roomCode: 'AB12CD',
      sessionToken: 'tok_online_123',
      seat: 'player',
      opponentName: 'TavernRival',
      state: projectedStart,
      events: baseEvents,
      turnSecondsLeft: 30,
      turnDurationSeconds: 30,
    });

    await vi.runAllTimersAsync();

    let s = useGameStore.getState();
    expect(s.gameMode).toBe('ONLINE');
    expect(s.screen).toBe('GAME');
    expect(s.online.matchmakingStatus).toBe('IN_MATCH');
    expect(s.online.roomCode).toBe('AB12CD');
    expect(s.online.opponentName).toBe('TavernRival');
    expect(s.online.opponentConnected).toBe(true);
    expect(s.turnSecondsLeft).toBe(30);
    expect(getSavedSessionToken()).toBe('tok_online_123');

    // 2. Confirm Mulligan in ONLINE mode sends ACTION instead of running local AI
    useGameStore.getState().confirmMulligan([]);
    expect(sendSpy).toHaveBeenCalledWith({
      type: 'ACTION',
      action: {
        type: 'CONFIRM_MULLIGAN',
        playerId: 'player',
        replaceInstanceIds: [],
      },
    });
    expect(useGameStore.getState().gameState?.phase).toBe('MULLIGAN');

    // 3. inspectedCard tracks & clears cleanly
    const firstHandCard = projectedStart.players.player.hand[0]!;
    useGameStore.getState().setInspectedCard({
      source: 'HAND',
      instanceId: firstHandCard.instanceId,
      cardId: firstHandCard.cardId,
      ownerId: 'player',
    });
    expect(useGameStore.getState().inspectedCard?.instanceId).toBe(firstHandCard.instanceId);

    // 4. STATE_UPDATE with HIDDEN_CARD_ID CARD_DRAWN safely updates displayState and logs without calling getCardDef
    const drawnInstanceId = 'opp_draw_hidden_1';
    const afterDrawState: GameState = {
      ...projectedStart,
      phase: 'PLAYING',
      activePlayer: 'player',
      turnStep: 'MANA_PICK',
      turnNumber: 1,
      players: {
        ...projectedStart.players,
        ai: {
          ...projectedStart.players.ai,
          hand: [
            ...projectedStart.players.ai.hand,
            { instanceId: drawnInstanceId, cardId: HIDDEN_CARD_ID },
          ],
          deck: projectedStart.players.ai.deck.slice(0, -1),
        },
      },
    };

    expect(() => {
      onlineClient.emitForTest({
        type: 'STATE_UPDATE',
        matchId: projectedStart.matchId,
        state: afterDrawState,
        events: [
          {
            id: 'ev_hidden_draw_1',
            type: 'CARD_DRAWN',
            playerId: 'ai',
            instanceId: drawnInstanceId,
            cardId: HIDDEN_CARD_ID,
            handCount: afterDrawState.players.ai.hand.length,
            deckRemaining: afterDrawState.players.ai.deck.length,
          },
        ],
        turnSecondsLeft: 60,
        turnDurationSeconds: 60,
      });
    }).not.toThrow();

    await vi.runAllTimersAsync();

    s = useGameStore.getState();
    expect(s.displayState?.players.ai.hand.some((c) => c.instanceId === drawnInstanceId)).toBe(true);
    expect(s.actionLog.some((entry) => entry.text === 'คู่ต่อสู้ จั่วการ์ด 1 ใบ')).toBe(true);
    expect(s.turnSecondsLeft).toBe(60);

    // 5. tickTurnTimer in ONLINE mode only decrements turnSecondsLeft visually (never auto-submits timeout actions)
    sendSpy.mockClear();
    useGameStore.setState({ turnSecondsLeft: 1 });
    useGameStore.getState().tickTurnTimer();
    expect(useGameStore.getState().turnSecondsLeft).toBe(0);
    expect(sendSpy).not.toHaveBeenCalled();

    // 6. pickTurnMana in ONLINE mode sends ACTION to server
    useGameStore.getState().pickTurnMana('RED');
    expect(sendSpy).toHaveBeenCalledWith({
      type: 'ACTION',
      action: {
        type: 'PICK_TURN_MANA',
        playerId: 'player',
        color: 'RED',
      },
    });
  });

  it('handles ONLINE EMOTE_RECEIVED, OPPONENT_DISCONNECTED countdown, OPPONENT_RECONNECTED, REMATCH_STATE, and MATCH_CLOSED', () => {
    vi.useFakeTimers();
    const sendSpy = vi.spyOn(onlineClient, 'send').mockReturnValue(true);

    const { state: baseState } = createMatch({
      playerDeckId: 'red_deck',
      aiDeckId: 'blue_deck',
      playerColor: 'RED',
      aiColor: 'BLUE',
      aiDifficulty: 'normal',
      seed: 12,
    });

    onlineClient.emitForTest({
      type: 'MATCH_START',
      matchId: baseState.matchId,
      sessionToken: 'tok_online_emote',
      seat: 'player',
      opponentName: 'RivalTwo',
      state: { ...baseState, phase: 'PLAYING' },
      events: [],
      turnSecondsLeft: 60,
      turnDurationSeconds: 60,
    });

    // sendEmote routes through onlineClient
    useGameStore.getState().sendEmote('สวัสดี!');
    expect(sendSpy).toHaveBeenCalledWith({ type: 'EMOTE', text: 'สวัสดี!' });

    // EMOTE_RECEIVED routes 'opponent' -> 'ai' bubble and 'self' -> 'player' bubble
    onlineClient.emitForTest({
      type: 'EMOTE_RECEIVED',
      from: 'opponent',
      text: 'Well played!',
    });
    expect(useGameStore.getState().activeEmotes.ai?.text).toBe('Well played!');

    onlineClient.emitForTest({
      type: 'EMOTE_RECEIVED',
      from: 'self',
      text: 'สวัสดี!',
    });
    expect(useGameStore.getState().activeEmotes.player?.text).toBe('สวัสดี!');

    // OPPONENT_DISCONNECTED starts 1s countdown; OPPONENT_RECONNECTED clears it
    onlineClient.emitForTest({
      type: 'OPPONENT_DISCONNECTED',
      graceSeconds: 60,
    });
    expect(useGameStore.getState().online.opponentConnected).toBe(false);
    expect(useGameStore.getState().online.reconnectCountdown).toBe(60);

    vi.advanceTimersByTime(3000);
    expect(useGameStore.getState().online.reconnectCountdown).toBe(57);

    onlineClient.emitForTest({
      type: 'OPPONENT_RECONNECTED',
      opponentName: 'RivalTwo',
    });
    expect(useGameStore.getState().online.opponentConnected).toBe(true);
    expect(useGameStore.getState().online.reconnectCountdown).toBeNull();

    // REMATCH_STATE updates both flags
    onlineClient.emitForTest({
      type: 'REMATCH_STATE',
      selfRequested: true,
      opponentRequested: false,
    });
    expect(useGameStore.getState().online.rematchRequestedBySelf).toBe(true);
    expect(useGameStore.getState().online.rematchRequestedByOpponent).toBe(false);

    // MATCH_CLOSED returns to LOBBY and clears sessionToken
    onlineClient.emitForTest({
      type: 'MATCH_CLOSED',
      reason: 'LEFT_MATCH',
    });
    expect(useGameStore.getState().screen).toBe('LOBBY');
    expect(useGameStore.getState().gameMode).toBe('BOT');
    expect(useGameStore.getState().online.matchmakingStatus).toBe('IDLE');
    expect(getSavedSessionToken()).toBeNull();
  });

  it('computes ViewportMode breakpoints accurately for mobile portrait, compact landscape, tablet, and desktop', () => {
    expect(computeViewportMode(390, 844, true)).toEqual({
      width: 390,
      height: 844,
      isTouch: true,
      isMobile: true,
      isTablet: false,
      isPortrait: true,
      isCompactLandscape: false,
      isDesktop: false,
    });

    expect(computeViewportMode(844, 390, true)).toEqual({
      width: 844,
      height: 390,
      isTouch: true,
      isMobile: true,
      isTablet: false,
      isPortrait: false,
      isCompactLandscape: true,
      isDesktop: false,
    });

    expect(computeViewportMode(1024, 768, true)).toEqual({
      width: 1024,
      height: 768,
      isTouch: true,
      isMobile: false,
      isTablet: true,
      isPortrait: false,
      isCompactLandscape: false,
      isDesktop: false,
    });

    expect(computeViewportMode(1440, 900, false)).toEqual({
      width: 1440,
      height: 900,
      isTouch: false,
      isMobile: false,
      isTablet: false,
      isPortrait: false,
      isCompactLandscape: false,
      isDesktop: true,
    });
  });
});
