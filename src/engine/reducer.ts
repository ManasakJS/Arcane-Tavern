import { getColorDef } from '../data/colors';
import { getCardDef, getDeckPreset } from './cardRegistry';
import {
  advanceCombatTricksAfterInstant,
  handleAssignBlocker,
  handleConfirmAttackers,
  handleConfirmBlockers,
  handleEnterCombat,
  handlePassCombatTricks,
  handleToggleAttacker,
} from './combat';
import {
  allocEventId,
  allocInstanceId,
  checkHeroDeath,
  cleanupEndOfTurn,
  cloneGameState,
  resolveDeaths,
  resolveEffects,
  spendMana,
  startTurn,
} from './effects';
import type { GameEvent } from './events';
import { nextInt, shuffleWithRng } from './rng';
import {
  MAX_HAND_SIZE,
  STARTING_HERO_HP,
  type CardInstance,
  type GameAction,
  type GameState,
  type ManaColor,
  type MatchConfig,
  type MinionInstance,
  type PlayerId,
  type PlayerState,
} from './types';
import {
  canPlayCard,
  getOpponentId,
  getValidTargetsForRequirement,
  hasKeyword,
  isTargetInList,
} from './validation';

function buildInitialDeck(
  cardIds: readonly string[],
  nextInstanceNum: number,
  rngState: number,
): { deck: CardInstance[]; nextInstanceNum: number; nextRngState: number } {
  let num = nextInstanceNum;
  const instances: CardInstance[] = cardIds.map((cardId) => {
    getCardDef(cardId);
    const instance: CardInstance = {
      instanceId: `c${num}`,
      cardId,
    };
    num += 1;
    return instance;
  });

  const shuffled = shuffleWithRng(instances, rngState);
  return {
    deck: shuffled.items,
    nextInstanceNum: num,
    nextRngState: shuffled.nextState,
  };
}

function createInitialPlayerState(
  id: PlayerId,
  color: ManaColor,
  deckId: string,
  deck: CardInstance[],
  initialHandSize: number,
): PlayerState {
  const hand = deck.slice(0, initialHandSize);
  const remainingDeck = deck.slice(initialHandSize);

  return {
    id,
    hero: {
      playerId: id,
      color,
      hp: STARTING_HERO_HP,
      maxHp: STARTING_HERO_HP,
    },
    mana: 0,
    maxMana: 0,
    tempMana: 0,
    deck: remainingDeck,
    hand,
    board: [],
    fatigueCounter: 0,
    mulliganDone: false,
    deckId,
  };
}

/**
 * Creates a new deterministic MTG-style match from MatchConfig, dealing Mulligan hands
 * (3 cards for firstPlayer, 4 cards for secondPlayer) and emitting GAME_STARTED.
 */
export function createMatch(config: MatchConfig): { state: GameState; events: GameEvent[] } {
  const playerDeckPreset = getDeckPreset(config.playerDeckId);
  const aiDeckPreset = getDeckPreset(config.aiDeckId);

  const playerColor: ManaColor = config.playerColor ?? playerDeckPreset.color;
  const aiColor: ManaColor = config.aiColor ?? aiDeckPreset.color;
  getColorDef(playerColor);
  getColorDef(aiColor);

  const initialSeed = (config.seed ?? Date.now()) >>> 0;
  const coinFlip = nextInt(initialSeed, 2);
  const firstPlayer: PlayerId = coinFlip.value === 0 ? 'player' : 'ai';

  let nextInstanceNum = 1;
  let rngState = coinFlip.nextState;

  const builtPlayerDeck = buildInitialDeck(playerDeckPreset.cardIds, nextInstanceNum, rngState);
  nextInstanceNum = builtPlayerDeck.nextInstanceNum;
  rngState = builtPlayerDeck.nextRngState;

  const builtAiDeck = buildInitialDeck(aiDeckPreset.cardIds, nextInstanceNum, rngState);
  nextInstanceNum = builtAiDeck.nextInstanceNum;
  rngState = builtAiDeck.nextRngState;

  const playerHandSize = firstPlayer === 'player' ? 3 : 4;
  const aiHandSize = firstPlayer === 'ai' ? 3 : 4;

  const matchId = `match_${initialSeed.toString(36)}`;

  const state: GameState = {
    matchId,
    phase: 'MULLIGAN',
    turnStep: 'MAIN_1',
    combat: null,
    activePlayer: firstPlayer,
    firstPlayer,
    turnNumber: 0,
    winner: null,
    endReason: null,
    players: {
      player: createInitialPlayerState(
        'player',
        playerColor,
        config.playerDeckId,
        builtPlayerDeck.deck,
        playerHandSize,
      ),
      ai: createInitialPlayerState(
        'ai',
        aiColor,
        config.aiDeckId,
        builtAiDeck.deck,
        aiHandSize,
      ),
    },
    rngState,
    nextInstanceNum,
    nextEventNum: 2,
    stats: {
      turnsPlayed: 0,
      cardsPlayed: { player: 0, ai: 0 },
      damageDealt: { player: 0, ai: 0 },
      minionsDestroyed: { player: 0, ai: 0 },
    },
    aiDifficulty: config.aiDifficulty,
  };

  const events: GameEvent[] = [
    {
      id: 'e1',
      type: 'GAME_STARTED',
      matchId,
      firstPlayer,
      playerDeckId: config.playerDeckId,
      aiDeckId: config.aiDeckId,
      playerColor,
      aiColor,
      aiDifficulty: config.aiDifficulty,
    },
  ];

  return { state, events };
}

function handleConfirmMulligan(
  state: GameState,
  action: Extract<GameAction, { type: 'CONFIRM_MULLIGAN' }>,
): { state: GameState; events: GameEvent[] } {
  if (state.phase !== 'MULLIGAN') {
    throw new Error(`Cannot confirm mulligan during phase "${state.phase}"`);
  }

  const currentPlayer = state.players[action.playerId];
  if (currentPlayer.mulliganDone) {
    throw new Error(`Mulligan already confirmed for "${action.playerId}"`);
  }

  const seenIds = new Set<string>();
  const handIds = new Set(currentPlayer.hand.map((c) => c.instanceId));
  for (const id of action.replaceInstanceIds) {
    if (seenIds.has(id)) {
      throw new Error(`Duplicate mulligan card instanceId: "${id}"`);
    }
    if (!handIds.has(id)) {
      throw new Error(`Mulligan card instanceId "${id}" not found in "${action.playerId}" hand`);
    }
    seenIds.add(id);
  }

  const draft = cloneGameState(state);
  const events: GameEvent[] = [];
  const player = draft.players[action.playerId];

  const keptCards = player.hand.filter((c) => !seenIds.has(c.instanceId));
  const replacedCards = player.hand.filter((c) => seenIds.has(c.instanceId));

  const drawCount = Math.min(replacedCards.length, player.deck.length);
  const newCards = player.deck.splice(0, drawCount);

  if (replacedCards.length > 0) {
    player.deck.push(...replacedCards);
    const shuffled = shuffleWithRng(player.deck, draft.rngState);
    player.deck = shuffled.items;
    draft.rngState = shuffled.nextState;
  }

  player.hand = [...keptCards, ...newCards];
  player.mulliganDone = true;

  events.push({
    id: allocEventId(draft),
    type: 'MULLIGAN_RESOLVED',
    playerId: action.playerId,
    replacedCount: replacedCards.length,
    newInstanceIds: newCards.map((c) => c.instanceId),
  });

  if (draft.players.player.mulliganDone && draft.players.ai.mulliganDone) {
    const secondPlayerId = getOpponentId(draft.firstPlayer);
    const secondPlayer = draft.players[secondPlayerId];
    const coinInstanceId = allocInstanceId(draft);
    const burned = secondPlayer.hand.length >= MAX_HAND_SIZE;

    if (!burned) {
      secondPlayer.hand.push({
        instanceId: coinInstanceId,
        cardId: 'the_coin',
      });
    }

    events.push({
      id: allocEventId(draft),
      type: 'COIN_GRANTED',
      playerId: secondPlayerId,
      instanceId: coinInstanceId,
      burned,
    });

    draft.phase = 'PLAYING';
    draft.activePlayer = draft.firstPlayer;
    draft.turnNumber = 1;

    startTurn(draft, draft.firstPlayer, events);
  }

  return { state: draft, events };
}

function handlePlayCard(
  state: GameState,
  action: Extract<GameAction, { type: 'PLAY_CARD' }>,
): { state: GameState; events: GameEvent[] } {
  const playCheck = canPlayCard(state, action.playerId, action.instanceId);
  if (!playCheck.valid) {
    throw new Error(playCheck.reason ?? 'Illegal PLAY_CARD action');
  }

  const cardInHand = state.players[action.playerId].hand.find(
    (c) => c.instanceId === action.instanceId,
  )!;
  const cardDef = getCardDef(cardInHand.cardId);
  const validTargets = getValidTargetsForRequirement(
    state,
    action.playerId,
    cardDef.targetRequirement,
  );

  if (playCheck.requiresTarget) {
    if (!action.target || !isTargetInList(validTargets, action.target)) {
      throw new Error(`Invalid or missing target for card "${cardDef.id}"`);
    }
  }

  const draft = cloneGameState(state);
  const events: GameEvent[] = [];
  const player = draft.players[action.playerId];

  const handIndex = player.hand.findIndex((c) => c.instanceId === action.instanceId);
  const [playedCard] = player.hand.splice(handIndex, 1);

  const manaSpent = cardDef.cost;
  const effectiveTarget = playCheck.requiresTarget ? action.target : undefined;

  draft.stats.cardsPlayed[action.playerId] += 1;

  events.push({
    id: allocEventId(draft),
    type: 'CARD_PLAYED',
    playerId: action.playerId,
    instanceId: playedCard.instanceId,
    cardId: cardDef.id,
    manaSpent,
    target: effectiveTarget,
  });

  spendMana(draft, action.playerId, manaSpent, events);

  let destroyMarked: Set<string> | undefined;

  if (cardDef.type === 'CREATURE') {
    const rawIdx =
      action.boardIndex !== undefined && Number.isFinite(action.boardIndex)
        ? Math.trunc(action.boardIndex)
        : player.board.length;
    const boardIndex = Math.max(0, Math.min(player.board.length, rawIdx));

    const minion: MinionInstance = {
      instanceId: playedCard.instanceId,
      cardId: cardDef.id,
      ownerId: action.playerId,
      attack: cardDef.attack ?? 0,
      health: cardDef.health ?? 1,
      maxHealth: cardDef.health ?? 1,
      baseAttack: cardDef.attack ?? 0,
      baseHealth: cardDef.health ?? 1,
      keywords: [...cardDef.keywords],
      tempAttackBonus: 0,
      tempHealthBonus: 0,
      tempKeywords: [],
      tapped: false,
      summoningSickness: false,
    };
    minion.summoningSickness = !hasKeyword(minion, 'HASTE');

    player.board.splice(boardIndex, 0, minion);

    events.push({
      id: allocEventId(draft),
      type: 'MINION_SUMMONED',
      playerId: action.playerId,
      instanceId: minion.instanceId,
      cardId: minion.cardId,
      boardIndex,
      attack: minion.attack,
      health: minion.health,
      keywords: [...minion.keywords],
      isToken: false,
    });

    const hasEtbEffects = cardDef.keywords.includes('ETB') && cardDef.effects.length > 0;
    const canResolveTargetedEtb =
      cardDef.targetRequirement === 'NONE' ||
      (playCheck.requiresTarget && effectiveTarget !== undefined);

    if (hasEtbEffects && canResolveTargetedEtb) {
      events.push({
        id: allocEventId(draft),
        type: 'BATTLECRY_TRIGGERED',
        playerId: action.playerId,
        sourceInstanceId: minion.instanceId,
        cardId: cardDef.id,
        target: effectiveTarget,
      });

      destroyMarked = resolveEffects(
        draft,
        action.playerId,
        cardDef,
        minion.instanceId,
        effectiveTarget,
        events,
      );
    }
  } else {
    events.push({
      id: allocEventId(draft),
      type: 'SPELL_CAST',
      playerId: action.playerId,
      instanceId: playedCard.instanceId,
      cardId: cardDef.id,
      target: effectiveTarget,
    });

    destroyMarked = resolveEffects(
      draft,
      action.playerId,
      cardDef,
      playedCard.instanceId,
      effectiveTarget,
      events,
    );
  }

  resolveDeaths(draft, events, destroyMarked);
  checkHeroDeath(draft, events);

  if (draft.phase === 'PLAYING' && draft.turnStep === 'COMBAT_TRICKS') {
    advanceCombatTricksAfterInstant(draft, action.playerId, events);
  }

  return { state: draft, events };
}

function handleEndTurn(
  state: GameState,
  action: Extract<GameAction, { type: 'END_TURN' }>,
): { state: GameState; events: GameEvent[] } {
  if (state.phase !== 'PLAYING') {
    throw new Error(`Cannot end turn during phase "${state.phase}"`);
  }
  if (state.activePlayer !== action.playerId) {
    throw new Error(
      `Cannot end turn: active player is "${state.activePlayer}", not "${action.playerId}"`,
    );
  }
  if (state.turnStep !== 'MAIN_1' && state.turnStep !== 'MAIN_2') {
    throw new Error(`Cannot end turn during combat step "${state.turnStep}"`);
  }

  const draft = cloneGameState(state);
  const events: GameEvent[] = [];

  cleanupEndOfTurn(draft, events);

  draft.stats.turnsPlayed += 1;
  const nextPlayer = getOpponentId(action.playerId);
  draft.activePlayer = nextPlayer;
  draft.turnNumber += 1;

  startTurn(draft, nextPlayer, events);

  return { state: draft, events };
}

function handleConcede(
  state: GameState,
  action: Extract<GameAction, { type: 'CONCEDE' }>,
): { state: GameState; events: GameEvent[] } {
  if (state.phase === 'GAME_OVER') {
    throw new Error('Match is already over');
  }

  const draft = cloneGameState(state);
  const events: GameEvent[] = [];
  const opponentId = getOpponentId(action.playerId);
  const winner = opponentId === 'player' ? 'PLAYER_WIN' : 'AI_WIN';

  draft.winner = winner;
  draft.endReason = 'CONCEDE';
  draft.phase = 'GAME_OVER';
  draft.combat = null;

  events.push({
    id: allocEventId(draft),
    type: 'GAME_OVER',
    winner,
    reason: 'CONCEDE',
    turnNumber: draft.turnNumber,
  });

  return { state: draft, events };
}

/**
 * Pure, deterministic state transition function for all MTG GameActions.
 * Never mutates the input state; throws an explicit Error on illegal actions.
 */
export function dispatchAction(
  state: GameState,
  action: GameAction,
): { state: GameState; events: GameEvent[] } {
  switch (action.type) {
    case 'CONFIRM_MULLIGAN':
      return handleConfirmMulligan(state, action);
    case 'PLAY_CARD':
      return handlePlayCard(state, action);
    case 'ENTER_COMBAT':
      return handleEnterCombat(state, action);
    case 'TOGGLE_ATTACKER':
      return handleToggleAttacker(state, action);
    case 'CONFIRM_ATTACKERS':
      return handleConfirmAttackers(state, action);
    case 'ASSIGN_BLOCKER':
      return handleAssignBlocker(state, action);
    case 'CONFIRM_BLOCKERS':
      return handleConfirmBlockers(state, action);
    case 'PASS_COMBAT_TRICKS':
      return handlePassCombatTricks(state, action);
    case 'END_TURN':
      return handleEndTurn(state, action);
    case 'CONCEDE':
      return handleConcede(state, action);
  }
}
