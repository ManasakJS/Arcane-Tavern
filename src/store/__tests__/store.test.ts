import { beforeEach, describe, expect, it } from 'vitest';
import { createMatch } from '@/engine';
import { useGameStore } from '@/store/useGameStore';

function findSeedWithFirstPlayer(target: 'player' | 'ai'): number {
  for (let seed = 1; seed < 200; seed++) {
    const { state } = createMatch({
      playerDeckId: 'mage_starter',
      aiDeckId: 'warrior_starter',
      playerHeroClass: 'MAGE',
      aiHeroClass: 'WARRIOR',
      aiDifficulty: 'normal',
      seed,
    });
    if (state.firstPlayer === target) {
      return seed;
    }
  }
  throw new Error(`No seed found for firstPlayer=${target}`);
}

function findSeedWithMageLowCostAction(): number {
  for (let seed = 1; seed < 500; seed++) {
    const { state } = createMatch({
      playerDeckId: 'mage_starter',
      aiDeckId: 'warrior_starter',
      playerHeroClass: 'MAGE',
      aiHeroClass: 'WARRIOR',
      aiDifficulty: 'normal',
      seed,
    });
    if (state.firstPlayer === 'player') {
      const hasShieldBearer = state.players.player.hand.some((c) => c.cardId === 'shield_bearer');
      const hasSpark = state.players.player.hand.some((c) => c.cardId === 'arcane_spark');
      if (hasShieldBearer && hasSpark) {
        return seed;
      }
    }
  }
  throw new Error('Could not find deterministic mage_starter seed with shield_bearer + arcane_spark');
}

describe('Zustand GameStore Integration', () => {
  beforeEach(() => {
    const store = useGameStore.getState();
    store.returnToLobby();
    store.updateSettings({
      muted: true,
      turnTimerEnabled: false,
      aiDifficulty: 'normal',
      playerHeroClass: 'MAGE',
      aiHeroClass: 'WARRIOR',
      fxQuality: 'high',
    });
  });

  it('walks full Lobby -> startMatch -> confirmMulligan -> play/attack/heroPower/cancel -> endTurn -> concede -> rematch -> returnToLobby flow', () => {
    const playerFirstSeed = findSeedWithMageLowCostAction();

    // 1. Lobby -> startMatch
    useGameStore.getState().startMatch({ instantAnimations: true, seed: playerFirstSeed });
    let s = useGameStore.getState();
    expect(s.screen).toBe('GAME');
    expect(s.gameState?.phase).toBe('MULLIGAN');
    expect(s.gameState?.players.player.hero.heroClass).toBe('MAGE');
    expect(s.gameState?.players.ai.hero.heroClass).toBe('WARRIOR');
    expect(s.actionLog.length).toBeGreaterThanOrEqual(1);

    // 2. confirmMulligan (keep shield_bearer + arcane_spark, replace the 3rd card)
    const thirdCard = s.gameState!.players.player.hand.find(
      (c) => c.cardId !== 'shield_bearer' && c.cardId !== 'arcane_spark',
    )!;
    useGameStore.getState().confirmMulligan([thirdCard.instanceId]);
    s = useGameStore.getState();
    expect(s.gameState?.phase).toBe('PLAYING');
    expect(s.gameState?.activePlayer).toBe('player');
    expect(s.gameState?.turnNumber).toBe(1);
    expect(s.actionLog.some((e) => e.kind === 'turn')).toBe(true);

    // 3. Play shield_bearer Turn 1 so it can attack on Turn 3
    const shieldCard = s.gameState!.players.player.hand.find((c) => c.cardId === 'shield_bearer')!;
    useGameStore.getState().playCardToBoard(shieldCard.instanceId, 0);
    expect(useGameStore.getState().gameState!.players.player.board).toHaveLength(1);

    // Advance to Player Turn 5 (3 mana -> enough for Hero Power 2 + arcane_spark 1)
    useGameStore.getState().endTurn();
    useGameStore.getState().endTurn();
    s = useGameStore.getState();
    expect(s.gameState?.activePlayer).toBe('player');
    expect(s.gameState?.players.player.maxMana).toBe(3);

    // 4. Test Mage Hero Power targeting interaction + cancelInteraction + commitTarget
    useGameStore.getState().selectHeroPower({ x: 100, y: 100 });
    s = useGameStore.getState();
    expect(s.interaction.mode).toBe('HERO_POWER_TARGET');

    useGameStore.getState().cancelInteraction();
    expect(useGameStore.getState().interaction.mode).toBe('IDLE');

    useGameStore.getState().selectHeroPower({ x: 100, y: 100 });
    const aiTotalHpBefore =
      useGameStore.getState().gameState!.players.ai.hero.hp +
      useGameStore.getState().gameState!.players.ai.hero.armor;
    useGameStore.getState().commitTarget({ kind: 'HERO', playerId: 'ai' });
    s = useGameStore.getState();
    expect(s.interaction.mode).toBe('IDLE');
    expect(s.gameState!.players.ai.hero.hp + s.gameState!.players.ai.hero.armor).toBe(
      aiTotalHpBefore - 1,
    );
    expect(s.gameState!.players.player.hero.heroPowerUsed).toBe(true);

    // 5. Play arcane_spark via selectHandCard + commitTarget (costs 1)
    const sparkCard = s.gameState!.players.player.hand.find((c) => c.cardId === 'arcane_spark')!;
    useGameStore.getState().selectHandCard(sparkCard.instanceId, { x: 200, y: 500 });
    const cardInteraction = useGameStore.getState().interaction;
    expect(cardInteraction.mode).toBe('CARD_TARGET');
    if (cardInteraction.mode === 'CARD_TARGET') {
      expect(cardInteraction.isPlacedPreview).toBe(false);
      useGameStore.getState().commitTarget({ kind: 'HERO', playerId: 'ai' });
    }
    expect(useGameStore.getState().interaction.mode).toBe('IDLE');
    expect(useGameStore.getState().gameState!.stats.cardsPlayed.player).toBe(2);

    // 6. Select ready minion attacker (if alive) or verify selectAttacker flow
    const readyMinion = useGameStore
      .getState()
      .gameState!.players.player.board.find((m) => m.canAttack && !m.summoningSickness);
    if (readyMinion) {
      const dmgBeforeAttack = useGameStore.getState().gameState!.stats.damageDealt.player;
      useGameStore.getState().selectAttacker(readyMinion.instanceId, { x: 400, y: 400 });
      const attInteraction = useGameStore.getState().interaction;
      expect(attInteraction.mode).toBe('ATTACK_TARGET');
      if (attInteraction.mode === 'ATTACK_TARGET') {
        useGameStore.getState().commitTarget(attInteraction.validTargets[0]);
      }
      expect(useGameStore.getState().interaction.mode).toBe('IDLE');
      expect(useGameStore.getState().gameState!.stats.damageDealt.player).toBe(
        dmgBeforeAttack + readyMinion.attack,
      );
    }

    // 7. Concede -> GAME_OVER
    useGameStore.getState().concede();
    s = useGameStore.getState();
    expect(s.gameState?.phase).toBe('GAME_OVER');
    expect(s.gameState?.winner).toBe('AI_WIN');
    expect(s.gameState?.endReason).toBe('CONCEDE');

    // 8. Rematch -> resets to MULLIGAN
    useGameStore.getState().rematch();
    s = useGameStore.getState();
    expect(s.screen).toBe('GAME');
    expect(s.gameState?.phase).toBe('MULLIGAN');

    // 9. Return to Lobby
    useGameStore.getState().returnToLobby();
    s = useGameStore.getState();
    expect(s.screen).toBe('LOBBY');
    expect(s.gameState).toBeNull();
    expect(s.displayState).toBeNull();
    expect(s.actionLog).toEqual([]);
  });

  it('updates settings cleanly (auto-syncing class starter decks & fxQuality) and auto-ends turn at 0s', () => {
    // Arrange
    const playerFirstSeed = findSeedWithFirstPlayer('player');
    useGameStore.getState().updateSettings({
      muted: true,
      turnTimerEnabled: true,
      aiDifficulty: 'hard',
      playerHeroClass: 'PRIEST',
      aiHeroClass: 'MAGE',
    });

    const settings = useGameStore.getState().settings;
    expect(settings).toEqual({
      muted: true,
      turnTimerEnabled: true,
      aiDifficulty: 'hard',
      playerHeroClass: 'PRIEST',
      aiHeroClass: 'MAGE',
      playerDeckId: 'priest_starter',
      aiDeckId: 'mage_starter',
      fxQuality: 'high',
    });

    useGameStore.getState().updateSettings({ fxQuality: 'low' });
    expect(useGameStore.getState().settings.fxQuality).toBe('low');

    useGameStore.getState().startMatch({ instantAnimations: true, seed: playerFirstSeed });
    useGameStore.getState().confirmMulligan([]);

    const turnBefore = useGameStore.getState().gameState!.turnNumber;
    expect(turnBefore).toBe(1);
    expect(useGameStore.getState().turnSecondsLeft).toBe(60);

    // Act: Tick down 59 seconds (still player's turn 1)
    for (let i = 0; i < 59; i++) {
      useGameStore.getState().tickTurnTimer();
    }
    expect(useGameStore.getState().turnSecondsLeft).toBe(1);
    expect(useGameStore.getState().gameState!.turnNumber).toBe(1);

    // Tick 60th second -> hits 0 -> triggers endTurn() -> AI plays and returns to Player Turn 3
    useGameStore.getState().tickTurnTimer();

    // Assert
    const afterTimeout = useGameStore.getState();
    expect(afterTimeout.gameState!.turnNumber).toBe(3);
    expect(afterTimeout.gameState!.activePlayer).toBe('player');
    expect(afterTimeout.turnSecondsLeft).toBe(60);
  });

  it('syncs WARRIOR starter deck and executes Warrior Hero Power immediately without targeting mode', () => {
    // Arrange
    useGameStore.getState().updateSettings({ playerHeroClass: 'WARRIOR', aiHeroClass: 'PRIEST' });
    expect(useGameStore.getState().settings.playerDeckId).toBe('warrior_starter');
    expect(useGameStore.getState().settings.aiDeckId).toBe('priest_starter');

    let warriorSeed = 1;
    for (let seed = 1; seed < 200; seed++) {
      const { state } = createMatch({
        playerDeckId: 'warrior_starter',
        aiDeckId: 'priest_starter',
        playerHeroClass: 'WARRIOR',
        aiHeroClass: 'PRIEST',
        aiDifficulty: 'normal',
        seed,
      });
      if (state.firstPlayer === 'player') {
        warriorSeed = seed;
        break;
      }
    }

    useGameStore.getState().startMatch({ instantAnimations: true, seed: warriorSeed });
    useGameStore.getState().confirmMulligan([]);
    useGameStore.getState().endTurn(); // Advance to Player Turn 3 (2 mana)

    // Act: Click Warrior Hero Power
    useGameStore.getState().selectHeroPower({ x: 120, y: 120 });

    // Assert: No targeting mode entered; +2 Armor granted immediately
    const s = useGameStore.getState();
    expect(s.interaction.mode).toBe('IDLE');
    expect(s.gameState!.players.player.hero.armor).toBe(2);
    expect(s.gameState!.players.player.hero.heroPowerUsed).toBe(true);
    expect(s.gameState!.players.player.mana).toBe(0);
  });

  it('handles AI-first seed cleanly by executing AI Turn 1 immediately after mulligan', () => {
    // Arrange
    const aiFirstSeed = findSeedWithFirstPlayer('ai');
    useGameStore.getState().startMatch({ instantAnimations: true, seed: aiFirstSeed });

    // Act
    useGameStore.getState().confirmMulligan([]);

    // Assert: AI finishes Turn 1 and hands Turn 2 to player
    const s = useGameStore.getState();
    expect(s.gameState?.phase).toBe('PLAYING');
    expect(s.gameState?.activePlayer).toBe('player');
    expect(s.gameState?.turnNumber).toBe(2);
    expect(s.gameState?.players.player.hand.some((c) => c.cardId === 'the_coin')).toBe(true);
  });

  it('clears hoveredCard on targeting mode entry and when a hovered card leaves the table', () => {
    // Arrange
    const playerFirstSeed = findSeedWithMageLowCostAction();
    useGameStore.getState().startMatch({ instantAnimations: true, seed: playerFirstSeed });
    useGameStore.getState().confirmMulligan([]);
    useGameStore.getState().endTurn(); // Player Turn 3 (2 mana)

    const spark = useGameStore
      .getState()
      .gameState!.players.player.hand.find((c) => c.cardId === 'arcane_spark')!;

    // Act 1: Hover card, then enter Hero Power targeting mode -> hoveredCard clears
    useGameStore.getState().setHoveredCard({ cardId: spark.cardId, instanceId: spark.instanceId });
    expect(useGameStore.getState().hoveredCard).not.toBeNull();
    useGameStore.getState().selectHeroPower({ x: 10, y: 10 });
    expect(useGameStore.getState().hoveredCard).toBeNull();
    useGameStore.getState().cancelInteraction();

    // Act 2: Hover card, play it directly via playCardToBoard -> hoveredCard prunes on state update
    useGameStore.getState().setHoveredCard({ cardId: spark.cardId, instanceId: spark.instanceId });
    useGameStore.getState().playCardToBoard(spark.instanceId, undefined, { kind: 'HERO', playerId: 'ai' });
    expect(useGameStore.getState().hoveredCard).toBeNull();
  });

  it('supports Place-First Battlecry preview (cancel returns card to hand with 0 mana spent, commit places at pendingBoardIndex) and clears boardShake/opponentRevealCard', () => {
    // Arrange: Warrior starter seed with Battle Smith
    useGameStore.getState().updateSettings({ playerHeroClass: 'WARRIOR', aiHeroClass: 'MAGE' });
    let targetSeed = -1;
    for (let seed = 1; seed < 500; seed++) {
      const { state } = createMatch({
        playerDeckId: 'warrior_starter',
        aiDeckId: 'mage_starter',
        playerHeroClass: 'WARRIOR',
        aiHeroClass: 'MAGE',
        aiDifficulty: 'normal',
        seed,
      });
      if (
        state.firstPlayer === 'player' &&
        state.players.player.hand.some((c) => c.cardId === 'battle_smith')
      ) {
        targetSeed = seed;
        break;
      }
    }
    expect(targetSeed).toBeGreaterThan(0);

    useGameStore.getState().startMatch({ instantAnimations: true, seed: targetSeed });
    const initialHand = useGameStore.getState().gameState!.players.player.hand;
    const smithCard = initialHand.find((c) => c.cardId === 'battle_smith')!;
    const replaceIds = initialHand
      .filter((c) => c.instanceId !== smithCard.instanceId)
      .map((c) => c.instanceId);
    useGameStore.getState().confirmMulligan(replaceIds);
    useGameStore.getState().endTurn(); // Turn 3 -> 2 mana

    const current = useGameStore.getState().gameState!;
    const m0 = {
      instanceId: 'pos_m0',
      cardId: 'shield_bearer',
      ownerId: 'player' as const,
      attack: 1,
      health: 3,
      maxHealth: 3,
      baseAttack: 1,
      baseHealth: 3,
      keywords: ['TAUNT' as const],
      canAttack: true,
      summoningSickness: false,
      attacksThisTurn: 0,
    };
    const m2 = { ...m0, instanceId: 'pos_m2' };
    const seededState = {
      ...current,
      players: {
        ...current.players,
        player: {
          ...current.players.player,
          mana: 5,
          maxMana: 5,
          board: [m0, m2],
        },
      },
    };
    useGameStore.setState({ gameState: seededState, displayState: seededState });

    // Act 1: Place-First Battlecry preview at boardIndex 1 -> cancelInteraction returns card untouched
    useGameStore.getState().playCardToBoard(smithCard.instanceId, 1);
    const previewInteraction = useGameStore.getState().interaction;
    expect(previewInteraction.mode).toBe('CARD_TARGET');
    if (previewInteraction.mode === 'CARD_TARGET') {
      expect(previewInteraction.isPlacedPreview).toBe(true);
      expect(previewInteraction.pendingBoardIndex).toBe(1);
    }

    useGameStore.getState().cancelInteraction();
    expect(useGameStore.getState().interaction.mode).toBe('IDLE');
    expect(useGameStore.getState().gameState!.players.player.mana).toBe(5);
    expect(
      useGameStore
        .getState()
        .gameState!.players.player.hand.some((c) => c.instanceId === smithCard.instanceId),
    ).toBe(true);

    // Act 2: Re-place at boardIndex 1 and commitTarget onto pos_m0
    useGameStore.getState().playCardToBoard(smithCard.instanceId, 1);
    useGameStore.getState().commitTarget({ kind: 'MINION', instanceId: 'pos_m0' });
    const afterCommit = useGameStore.getState().gameState!;
    expect(afterCommit.players.player.board.map((m) => m.instanceId)).toEqual([
      'pos_m0',
      smithCard.instanceId,
      'pos_m2',
    ]);
    expect(afterCommit.players.player.board[0]).toMatchObject({ attack: 2, health: 4 });

    // Act 3: Test opponentRevealCard + setOpponentRevealPinned + boardShake clearing on concede/returnToLobby
    useGameStore.setState({
      opponentRevealCard: { id: 'rev_1', cardId: 'fireball', manaSpent: 4 },
      boardShake: { id: 'shake_concede', intensity: 'heavy' },
    });
    useGameStore.getState().setOpponentRevealPinned(true);
    expect(useGameStore.getState().opponentRevealCard).toEqual({
      id: 'rev_1',
      cardId: 'fireball',
      manaSpent: 4,
    });
    useGameStore.getState().setOpponentRevealPinned(false);

    useGameStore.getState().concede();
    expect(useGameStore.getState().boardShake).toBeNull();
    expect(useGameStore.getState().opponentRevealCard).toBeNull();

    useGameStore.setState({ boardShake: { id: 'shake_lobby', intensity: 'medium' } });
    useGameStore.getState().returnToLobby();
    expect(useGameStore.getState().boardShake).toBeNull();
  });
});
