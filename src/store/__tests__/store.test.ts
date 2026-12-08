import { beforeEach, describe, expect, it } from 'vitest';
import { createMatch } from '@/engine';
import { useGameStore } from '@/store/useGameStore';

function findSeedWithFirstPlayer(target: 'player' | 'ai'): number {
  for (let seed = 1; seed < 200; seed++) {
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
  for (let seed = 1; seed < 500; seed++) {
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

describe('Zustand MTG GameStore Integration', () => {
  beforeEach(() => {
    const store = useGameStore.getState();
    store.returnToLobby();
    store.updateSettings({
      muted: true,
      turnTimerEnabled: false,
      aiDifficulty: 'normal',
      playerColor: 'RED',
      aiColor: 'BLUE',
      fxQuality: 'high',
    });
  });

  it('walks 5-color settings sync and full MAIN_1 -> DECLARE_ATTACKERS -> DECLARE_BLOCKERS -> MAIN_2 -> END_TURN -> concede -> rematch -> returnToLobby flow', () => {
    const seed = findSeedWithRedEmberAndBolt();

    // 1. Lobby -> startMatch
    useGameStore.getState().startMatch({ instantAnimations: true, seed });
    let s = useGameStore.getState();
    expect(s.screen).toBe('GAME');
    expect(s.gameState?.phase).toBe('MULLIGAN');
    expect(s.gameState?.players.player.hero.color).toBe('RED');
    expect(s.gameState?.players.ai.hero.color).toBe('BLUE');
    expect(s.gameState?.players.player.hero.hp).toBe(20);
    expect(s.actionLog.length).toBeGreaterThanOrEqual(1);

    // 2. confirmMulligan -> MAIN_1 Turn 1
    const thirdCard = s.gameState!.players.player.hand.find(
      (c) => c.cardId !== 'ember_goblin' && c.cardId !== 'lightning_bolt',
    )!;
    useGameStore.getState().confirmMulligan([thirdCard.instanceId]);
    s = useGameStore.getState();
    expect(s.gameState?.phase).toBe('PLAYING');
    expect(s.gameState?.turnStep).toBe('MAIN_1');
    expect(s.gameState?.activePlayer).toBe('player');

    // 3. Play Haste Ember Goblin (2/1) in MAIN_1
    const goblin = s.gameState!.players.player.hand.find((c) => c.cardId === 'ember_goblin')!;
    useGameStore.getState().playCardToBoard(goblin.instanceId, 0);
    expect(useGameStore.getState().gameState!.players.player.board).toHaveLength(1);

    // 4. Enter Combat -> toggleAttacker -> confirmAttackers -> AI blocks/resolves -> MAIN_2
    useGameStore.getState().enterCombat();
    expect(useGameStore.getState().gameState!.turnStep).toBe('DECLARE_ATTACKERS');

    useGameStore.getState().toggleAttacker(goblin.instanceId);
    expect(useGameStore.getState().gameState!.combat?.attackers).toEqual([goblin.instanceId]);

    useGameStore.getState().confirmAttackers();
    s = useGameStore.getState();
    expect(s.gameState!.turnStep).toBe('MAIN_2');
    expect(s.gameState!.players.ai.hero.hp).toBe(18);

    // 5. End Turn -> AI plays Turn 2 -> returns to Player Turn 3 MAIN_1
    useGameStore.getState().endTurn();
    s = useGameStore.getState();
    expect(s.gameState!.activePlayer).toBe('player');
    expect(s.gameState!.turnStep).toBe('MAIN_1');
    expect(s.gameState!.players.player.maxMana).toBe(2);

    // 6. Cast targeted Instant Lightning Bolt via selectHandCard + commitTarget
    const bolt = s.gameState!.players.player.hand.find((c) => c.cardId === 'lightning_bolt')!;
    useGameStore.getState().selectHandCard(bolt.instanceId, { x: 200, y: 500 });
    const cardInt = useGameStore.getState().interaction;
    expect(cardInt.mode).toBe('CARD_TARGET');
    if (cardInt.mode === 'CARD_TARGET') {
      expect(cardInt.isPlacedPreview).toBe(false);
      useGameStore.getState().commitTarget({ kind: 'HERO', playerId: 'ai' });
    }
    expect(useGameStore.getState().interaction.mode).toBe('IDLE');
    expect(useGameStore.getState().gameState!.players.ai.hero.hp).toBe(15);

    // 7. Concede -> Rematch -> Return to Lobby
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

  it('auto-syncs playerColor/aiColor starter decks, toggles fxQuality, and auto-advances on tickTurnTimer 0s', () => {
    // Arrange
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
    });

    useGameStore.getState().updateSettings({ fxQuality: 'low' });
    expect(useGameStore.getState().settings.fxQuality).toBe('low');

    const seed = findSeedWithFirstPlayer('player');
    useGameStore.getState().startMatch({ instantAnimations: true, seed });
    useGameStore.getState().confirmMulligan([]);

    // Act: Tick down 60 seconds -> hits 0 -> triggers endTurn -> AI plays and returns to Player Turn 3
    for (let i = 0; i < 60; i++) {
      useGameStore.getState().tickTurnTimer();
    }

    // Assert
    const afterTimeout = useGameStore.getState();
    expect(afterTimeout.gameState!.turnNumber).toBe(3);
    expect(afterTimeout.gameState!.activePlayer).toBe('player');
    expect(afterTimeout.turnSecondsLeft).toBe(60);
  });

  it('handles player DECLARE_BLOCKERS (selectBlocker -> BLOCK_TARGET -> assignBlocker -> confirmBlockers)', () => {
    // Arrange
    const seed = findSeedWithFirstPlayer('player');
    useGameStore.getState().startMatch({ instantAnimations: true, seed });
    useGameStore.getState().confirmMulligan([]);

    const base = useGameStore.getState().gameState!;
    const pBlocker = {
      instanceId: 'p_blk',
      cardId: 'iron_golem',
      ownerId: 'player' as const,
      attack: 2,
      health: 3,
      maxHealth: 3,
      baseAttack: 2,
      baseHealth: 3,
      keywords: [],
      tempAttackBonus: 0,
      tempHealthBonus: 0,
      tempKeywords: [],
      tapped: false,
      summoningSickness: false,
    };
    const aiAttacker = {
      ...pBlocker,
      instanceId: 'ai_att',
      ownerId: 'ai' as const,
      attack: 3,
      health: 2,
      maxHealth: 2,
      tapped: true,
    };

    const blockingState = {
      ...base,
      activePlayer: 'ai' as const,
      turnStep: 'DECLARE_BLOCKERS' as const,
      combat: {
        attackingPlayer: 'ai' as const,
        defendingPlayer: 'player' as const,
        attackers: ['ai_att'],
        blockers: { ai_att: [] },
        blockedSnapshot: {},
        priorityPlayer: 'player' as const,
        tricksPassedBy: [],
      },
      players: {
        ...base.players,
        player: { ...base.players.player, mana: 0, hand: [], board: [pBlocker] },
        ai: { ...base.players.ai, mana: 0, hand: [], board: [aiAttacker] },
      },
    };
    useGameStore.setState({ gameState: blockingState, displayState: blockingState });

    // Act 1: selectBlocker -> enters BLOCK_TARGET
    useGameStore.getState().selectBlocker('p_blk', { x: 300, y: 400 });
    const blockInt = useGameStore.getState().interaction;
    expect(blockInt.mode).toBe('BLOCK_TARGET');
    if (blockInt.mode === 'BLOCK_TARGET') {
      expect(blockInt.validTargets).toEqual([{ kind: 'MINION', instanceId: 'ai_att' }]);
      useGameStore.getState().commitTarget({ kind: 'MINION', instanceId: 'ai_att' });
    }
    expect(useGameStore.getState().gameState!.combat?.blockers.ai_att).toEqual(['p_blk']);

    // Unassign and re-assign via assignBlocker
    useGameStore.getState().assignBlocker('p_blk', null);
    expect(useGameStore.getState().gameState!.combat?.blockers.ai_att).toEqual([]);
    useGameStore.getState().assignBlocker('p_blk', 'ai_att');
    expect(useGameStore.getState().gameState!.combat?.blockers.ai_att).toEqual(['p_blk']);

    // Confirm blockers -> mutual kill (2v2 / 3v3) -> AI finishes MAIN_2 -> Player Turn
    useGameStore.getState().confirmBlockers();
    const afterBlock = useGameStore.getState().gameState!;
    expect(afterBlock.players.player.hero.hp).toBe(20);
    expect(afterBlock.players.player.board).toHaveLength(0);
    expect(afterBlock.players.ai.board).toHaveLength(0);
  });

  it('supports Place-First ETB preview (war_hornblower) with cancel returning card at 0 mana spent and commit placing at pendingBoardIndex, plus opponentRevealCard', () => {
    // Arrange
    const seed = findSeedWithFirstPlayer('player');
    useGameStore.getState().startMatch({ instantAnimations: true, seed });
    useGameStore.getState().confirmMulligan([]);

    const current = useGameStore.getState().gameState!;
    const m0 = {
      instanceId: 'pos_m0',
      cardId: 'iron_golem',
      ownerId: 'player' as const,
      attack: 2,
      health: 3,
      maxHealth: 3,
      baseAttack: 2,
      baseHealth: 3,
      keywords: [],
      tempAttackBonus: 0,
      tempHealthBonus: 0,
      tempKeywords: [],
      tapped: false,
      summoningSickness: false,
    };
    const m2 = { ...m0, instanceId: 'pos_m2' };
    const hornCard = { instanceId: 'c_horn', cardId: 'war_hornblower' };

    const seededState = {
      ...current,
      players: {
        ...current.players,
        player: {
          ...current.players.player,
          mana: 6,
          maxMana: 6,
          hand: [hornCard],
          board: [m0, m2],
        },
      },
    };
    useGameStore.setState({ gameState: seededState, displayState: seededState });

    // Act 1: Play War Hornblower at boardIndex 1 -> enters Place-First preview -> cancelInteraction restores cleanly
    useGameStore.getState().playCardToBoard('c_horn', 1);
    const preview = useGameStore.getState().interaction;
    expect(preview.mode).toBe('CARD_TARGET');
    if (preview.mode === 'CARD_TARGET') {
      expect(preview.isPlacedPreview).toBe(true);
      expect(preview.pendingBoardIndex).toBe(1);
    }

    useGameStore.getState().cancelInteraction();
    expect(useGameStore.getState().interaction.mode).toBe('IDLE');
    expect(useGameStore.getState().gameState!.players.player.mana).toBe(6);
    expect(
      useGameStore.getState().gameState!.players.player.hand.some((c) => c.instanceId === 'c_horn'),
    ).toBe(true);

    // Act 2: Re-place at boardIndex 1 and commitTarget onto pos_m0 -> +1/+1 buff + board[1] placement
    useGameStore.getState().playCardToBoard('c_horn', 1);
    useGameStore.getState().commitTarget({ kind: 'MINION', instanceId: 'pos_m0' });
    const afterCommit = useGameStore.getState().gameState!;
    expect(afterCommit.players.player.board.map((m) => m.instanceId)).toEqual([
      'pos_m0',
      'c_horn',
      'pos_m2',
    ]);
    expect(afterCommit.players.player.board[0]).toMatchObject({ attack: 3, health: 4 });

    // Act 3: opponentRevealCard & setOpponentRevealPinned & clear on concede
    useGameStore.setState({
      opponentRevealCard: { id: 'rev_1', cardId: 'lightning_bolt', manaSpent: 1 },
    });
    useGameStore.getState().setOpponentRevealPinned(true);
    expect(useGameStore.getState().opponentRevealCard?.cardId).toBe('lightning_bolt');
    useGameStore.getState().setOpponentRevealPinned(false);

    useGameStore.getState().concede();
    expect(useGameStore.getState().opponentRevealCard).toBeNull();
  });

  it('resets turnSecondsLeft on combat response transitions and when 0s entering a new step, and syncs pointerPos on target selection', () => {
    // Arrange 1: Player in DECLARE_BLOCKERS with a playable instant (lightning_bolt) and low timer (7s)
    const seed = findSeedWithFirstPlayer('player');
    useGameStore.getState().startMatch({ instantAnimations: true, seed });
    useGameStore.getState().confirmMulligan([]);

    const base = useGameStore.getState().gameState!;
    const pBlocker = {
      instanceId: 'p_blk_timer',
      cardId: 'iron_golem',
      ownerId: 'player' as const,
      attack: 2,
      health: 3,
      maxHealth: 3,
      baseAttack: 2,
      baseHealth: 3,
      keywords: [],
      tempAttackBonus: 0,
      tempHealthBonus: 0,
      tempKeywords: [],
      tapped: false,
      summoningSickness: false,
    };
    const aiAttacker = {
      ...pBlocker,
      instanceId: 'ai_att_timer',
      ownerId: 'ai' as const,
      tapped: true,
    };
    const blockingWithTrick = {
      ...base,
      activePlayer: 'ai' as const,
      turnStep: 'DECLARE_BLOCKERS' as const,
      combat: {
        attackingPlayer: 'ai' as const,
        defendingPlayer: 'player' as const,
        attackers: ['ai_att_timer'],
        blockers: { ai_att_timer: [] },
        blockedSnapshot: {},
        priorityPlayer: 'player' as const,
        tricksPassedBy: [],
      },
      players: {
        ...base.players,
        player: {
          ...base.players.player,
          mana: 1,
          maxMana: 1,
          hand: [{ instanceId: 'p_bolt_timer', cardId: 'lightning_bolt' }],
          board: [pBlocker],
        },
        ai: {
          ...base.players.ai,
          mana: 0,
          hand: [],
          board: [aiAttacker],
        },
      },
    };
    useGameStore.setState({
      gameState: blockingWithTrick,
      displayState: blockingWithTrick,
      turnSecondsLeft: 7,
      pointerPos: { x: 10, y: 20 },
    });

    // Act 1: selectBlocker sets pointerPos to origin
    useGameStore.getState().selectBlocker('p_blk_timer', { x: 333, y: 444 });
    expect(useGameStore.getState().pointerPos).toEqual({ x: 333, y: 444 });
    useGameStore.getState().cancelInteraction();

    // Act 2: confirmBlockers enters COMBAT_TRICKS with player priority -> resets turnSecondsLeft to 60
    useGameStore.getState().confirmBlockers();
    expect(useGameStore.getState().gameState?.turnStep).toBe('COMBAT_TRICKS');
    expect(useGameStore.getState().gameState?.combat?.priorityPlayer).toBe('player');
    expect(useGameStore.getState().turnSecondsLeft).toBe(60);

    // Act 3: selectHandCard sets pointerPos to origin when entering CARD_TARGET
    useGameStore.getState().selectHandCard('p_bolt_timer', { x: 222, y: 555 });
    expect(useGameStore.getState().interaction.mode).toBe('CARD_TARGET');
    expect(useGameStore.getState().pointerPos).toEqual({ x: 222, y: 555 });
    useGameStore.getState().cancelInteraction();

    // Act 4: When DECLARE_ATTACKERS timer hits 0 and auto-confirms into MAIN_2, turnSecondsLeft resets to 60
    const declareAttackersState = {
      ...base,
      activePlayer: 'player' as const,
      turnStep: 'DECLARE_ATTACKERS' as const,
      combat: {
        attackingPlayer: 'player' as const,
        defendingPlayer: 'ai' as const,
        attackers: [],
        blockers: {},
        blockedSnapshot: {},
        priorityPlayer: 'player' as const,
        tricksPassedBy: [],
      },
    };
    useGameStore.getState().updateSettings({ turnTimerEnabled: true });
    useGameStore.setState({
      gameState: declareAttackersState,
      displayState: declareAttackersState,
      turnSecondsLeft: 1,
    });
    useGameStore.getState().tickTurnTimer();
    expect(useGameStore.getState().gameState?.turnStep).toBe('MAIN_2');
    expect(useGameStore.getState().turnSecondsLeft).toBe(60);
  });
});
