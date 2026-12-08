// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createEmptyManaPool,
  createEmptyStatuses,
  createMatch,
  MAX_CREATURE_SLOTS,
  MAX_RELIC_SLOTS,
  STARTING_HERO_HP,
  type DeckPreset,
  type GameState,
  type MinionInstance,
} from '@/engine';
import { sfx } from '@/audio/sfx';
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

function findSeedWithRedEmberAndBolt(): number {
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
      const hasGoblin = state.players.player.hand.some((c) => c.cardId === 'ember_goblin');
      const hasBolt = state.players.player.hand.some((c) => c.cardId === 'lightning_bolt');
      if (hasGoblin && hasBolt) {
        return seed;
      }
    }
  }
  throw new Error('Could not find deterministic red_deck seed with ember_goblin + lightning_bolt');
}

function installMemoryLocalStorage(): void {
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
  Object.defineProperty(window, 'localStorage', {
    value: storage,
    configurable: true,
    writable: true,
  });
}

describe('Zustand MTG v2 GameStore Integration', () => {
  beforeEach(() => {
    installMemoryLocalStorage();
    window.localStorage.removeItem(CUSTOM_DECKS_STORAGE_KEY);
    const store = useGameStore.getState();
    store.refreshCustomDecks();
    store.returnToLobby();
    store.updateSettings({
      muted: true,
      turnTimerEnabled: false,
      aiDifficulty: 'normal',
      playerColor: 'RED',
      aiColor: 'BLUE',
      fxQuality: 'high',
      autoPickPrimaryMana: false,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('walks v2 30-HP flow: MANA_PICK -> pickTurnMana -> slot playCard -> combat -> AI turn -> instant -> concede -> rematch -> lobby', () => {
    const seed = findSeedWithRedEmberAndBolt();

    // 1. Lobby -> startMatch
    useGameStore.getState().startMatch({ instantAnimations: true, seed });
    let s = useGameStore.getState();
    expect(s.screen).toBe('GAME');
    expect(s.gameState?.phase).toBe('MULLIGAN');
    expect(s.gameState?.players.player.hero.color).toBe('RED');
    expect(s.gameState?.players.ai.hero.color).toBe('BLUE');
    expect(s.gameState?.players.player.hero.hp).toBe(STARTING_HERO_HP);
    expect(s.gameState?.players.player.board).toHaveLength(MAX_CREATURE_SLOTS);
    expect(s.gameState?.players.player.relics).toHaveLength(MAX_RELIC_SLOTS);
    expect(s.actionLog.length).toBeGreaterThanOrEqual(1);

    // 2. confirmMulligan -> Turn 1 starts in MANA_PICK
    const thirdCard = s.gameState!.players.player.hand.find(
      (c) => c.cardId !== 'ember_goblin' && c.cardId !== 'lightning_bolt'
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

    // 4. Play Haste Ember Goblin into slotIndex 0 (Flank!)
    const goblin = s.gameState!.players.player.hand.find((c) => c.cardId === 'ember_goblin')!;
    useGameStore.getState().playCard(goblin.instanceId, { slotIndex: 0 });
    s = useGameStore.getState();
    expect(s.gameState!.players.player.board[0]?.instanceId).toBe(goblin.instanceId);

    // 5. Enter Combat -> toggleAttacker -> confirmAttackers -> MAIN_2
    useGameStore.getState().enterCombat();
    expect(useGameStore.getState().gameState!.turnStep).toBe('DECLARE_ATTACKERS');

    useGameStore.getState().toggleAttacker(goblin.instanceId);
    expect(useGameStore.getState().gameState!.combat?.attackers).toEqual([goblin.instanceId]);

    useGameStore.getState().confirmAttackers();
    s = useGameStore.getState();
    expect(s.gameState!.turnStep).toBe('MAIN_2');
    expect(s.gameState!.players.ai.hero.hp).toBeLessThan(STARTING_HERO_HP);
    const hpAfterSwing = s.gameState!.players.ai.hero.hp;

    // 6. End Turn -> AI plays Turn 2 -> returns to Player Turn 3 MANA_PICK -> pickTurnMana('RED')
    useGameStore.getState().endTurn();
    s = useGameStore.getState();
    expect(s.gameState!.activePlayer).toBe('player');
    expect(s.gameState!.turnStep).toBe('MANA_PICK');
    useGameStore.getState().pickTurnMana('RED');
    s = useGameStore.getState();
    expect(s.gameState!.turnStep).toBe('MAIN_1');
    expect(s.gameState!.players.player.maxManaPool.RED).toBe(2);

    // 7. Cast targeted Instant Lightning Bolt via selectHandCard + commitTarget
    const bolt = s.gameState!.players.player.hand.find((c) => c.cardId === 'lightning_bolt')!;
    useGameStore.getState().selectHandCard(bolt.instanceId, { x: 200, y: 500 });
    const cardInt = useGameStore.getState().interaction;
    expect(cardInt.mode).toBe('CARD_TARGET');
    if (cardInt.mode === 'CARD_TARGET') {
      expect(cardInt.isPlacedPreview).toBe(false);
      useGameStore.getState().commitTarget({ kind: 'HERO', playerId: 'ai' });
    }
    expect(useGameStore.getState().interaction.mode).toBe('IDLE');
    expect(useGameStore.getState().gameState!.players.ai.hero.hp).toBe(hpAfterSwing - 3);

    // 8. Concede -> Rematch -> Return to Lobby
    useGameStore.getState().concede();
    expect(useGameStore.getState().gameState?.phase).toBe('GAME_OVER');
    expect(useGameStore.getState().gameState?.winner).toBe('AI_WIN');

    useGameStore.getState().rematch();
    expect(useGameStore.getState().screen).toBe('GAME');
    expect(useGameStore.getState().gameState?.phase).toBe('MULLIGAN');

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
      turnTimerEnabled: true,
      aiDifficulty: 'hard',
      playerColor: 'GREEN',
      aiColor: 'WHITE',
      playerDeckId: 'green_deck',
      aiDeckId: 'white_deck',
      fxQuality: 'high',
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

  it('supports xPicker, activateAbility (X & non-X), startSlotPlacement/commitSlotPlacement, graveyard modal, and emotes', () => {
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
    const relics = Array.from({ length: MAX_RELIC_SLOTS }, () => null);
    const pool = { ...createEmptyManaPool(), WHITE: 6, BLUE: 6 };
    const seeded: GameState = {
      ...current,
      turnStep: 'MAIN_1',
      players: {
        ...current.players,
        player: {
          ...current.players.player,
          manaPickedThisTurn: true,
          manaPool: pool,
          maxManaPool: { ...pool },
          hand: [
            { instanceId: 'c_aegis_x', cardId: 'radiant_aegis_x' },
            { instanceId: 'c_sanctuary', cardId: 'solar_sanctuary' },
          ],
          board,
          relics,
          graveyard: [{ instanceId: 'gy_1', cardId: 'dawn_squire' }],
        },
      },
    };
    useGameStore.setState({ gameState: seeded, displayState: seeded });

    // 1. X card via playCard -> opens xPicker -> confirmXPicker(2)
    useGameStore.getState().playCard('c_aegis_x');
    const xp = useGameStore.getState().xPicker;
    expect(xp).not.toBeNull();
    expect(xp?.mode).toBe('PLAY_CARD');
    expect(xp?.maxX).toBe(11); // 12 total mana - 1 WHITE required = 11 max X
    useGameStore.getState().confirmXPicker(2);
    expect(useGameStore.getState().xPicker).toBeNull();
    expect(useGameStore.getState().gameState!.players.player.hero.armor).toBe(4);
    expect(useGameStore.getState().gameState!.players.player.hero.hp).toBe(STARTING_HERO_HP + 2);

    // 2. Relic placement via startSlotPlacement -> commitSlotPlacement(1)
    useGameStore.getState().startSlotPlacement('c_sanctuary', { x: 100, y: 600 });
    expect(useGameStore.getState().interaction.mode).toBe('SLOT_PICK');
    useGameStore.getState().commitSlotPlacement(1);
    expect(useGameStore.getState().gameState!.players.player.relics[1]?.cardId).toBe('solar_sanctuary');
    expect(useGameStore.getState().gameState!.players.player.hero.armor).toBe(6);

    // 3. Activate X ability on creature (aegis_archmage -> aegis_ward)
    useGameStore.getState().activateAbility('MINION', 'archmage_1', 'aegis_ward', { x: 400, y: 400 });
    expect(useGameStore.getState().pointerPos).toEqual({ x: 400, y: 400 });
    expect(useGameStore.getState().xPicker?.mode).toBe('ACTIVATE_ABILITY');
    useGameStore.getState().confirmXPicker(1);
    expect(useGameStore.getState().gameState!.players.player.board[3]?.activatedUsedThisTurn).toBe(true);

    // 3b. Activate targeted ability on relic (solar_sanctuary -> solar_blessing -> ABILITY_TARGET -> commitTarget)
    useGameStore.getState().activateAbility('RELIC', 'c_sanctuary', 'solar_blessing', { x: 80, y: 500 });
    expect(useGameStore.getState().interaction.mode).toBe('ABILITY_TARGET');
    useGameStore.getState().commitTarget({ kind: 'MINION', instanceId: 'archmage_1' });
    expect(useGameStore.getState().interaction.mode).toBe('IDLE');
    expect(useGameStore.getState().gameState!.players.player.board[3]?.armor).toBe(2);
    expect(useGameStore.getState().gameState!.players.player.relics[1]?.tapped).toBe(true);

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
});
