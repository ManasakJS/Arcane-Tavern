import { getHeroClassDef } from '../data/heroes';
import { getCardDef, getDeckPreset } from './cardRegistry';
import {
  allocEventId,
  allocInstanceId,
  applyDamage,
  checkHeroDeath,
  cloneGameState,
  findMinionOnBoard,
  gainArmor,
  healTarget,
  resolveDeaths,
  resolveEffects,
  spendMana,
  startTurn,
} from './effects';
import { nextInt, shuffleWithRng } from './rng';
import type { GameEvent } from './events';
import {
  MAX_HAND_SIZE,
  STARTING_HERO_HP,
  type CardInstance,
  type GameAction,
  type GameState,
  type HeroClass,
  type MatchConfig,
  type MinionInstance,
  type PlayerId,
  type PlayerState,
} from './types';
import {
  canMinionAttack,
  canPlayCard,
  canUseHeroPower,
  getOpponentId,
  getValidAttackTargets,
  getValidTargetsForHeroPower,
  getValidTargetsForRequirement,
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
  heroClass: HeroClass,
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
      heroClass,
      hp: STARTING_HERO_HP,
      maxHp: STARTING_HERO_HP,
      armor: 0,
      heroPowerUsed: false,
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
 * Creates a new deterministic match from a MatchConfig, dealing Mulligan hands
 * (3 cards for firstPlayer, 4 cards for secondPlayer) and emitting GAME_STARTED.
 */
export function createMatch(config: MatchConfig): { state: GameState; events: GameEvent[] } {
  const playerDeckPreset = getDeckPreset(config.playerDeckId);
  const aiDeckPreset = getDeckPreset(config.aiDeckId);

  const playerHeroClass: HeroClass = config.playerHeroClass ?? playerDeckPreset.heroClass;
  const aiHeroClass: HeroClass = config.aiHeroClass ?? aiDeckPreset.heroClass;
  getHeroClassDef(playerHeroClass);
  getHeroClassDef(aiHeroClass);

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
    activePlayer: firstPlayer,
    firstPlayer,
    turnNumber: 0,
    winner: null,
    endReason: null,
    players: {
      player: createInitialPlayerState(
        'player',
        playerHeroClass,
        config.playerDeckId,
        builtPlayerDeck.deck,
        playerHandSize,
      ),
      ai: createInitialPlayerState(
        'ai',
        aiHeroClass,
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
      heroPowerUses: { player: 0, ai: 0 },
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
      playerHeroClass,
      aiHeroClass,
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

  if (cardDef.type === 'MINION') {
    const rawIdx =
      action.boardIndex !== undefined && Number.isFinite(action.boardIndex)
        ? Math.trunc(action.boardIndex)
        : player.board.length;
    const boardIndex = Math.max(0, Math.min(player.board.length, rawIdx));
    const hasCharge = cardDef.keywords.includes('CHARGE');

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
      canAttack: hasCharge,
      summoningSickness: !hasCharge,
      attacksThisTurn: 0,
    };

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

    const hasBattlecryEffects =
      cardDef.keywords.includes('BATTLECRY') && cardDef.effects.length > 0;
    const canResolveTargetedBattlecry =
      cardDef.targetRequirement === 'NONE' || (playCheck.requiresTarget && effectiveTarget !== undefined);

    if (hasBattlecryEffects && canResolveTargetedBattlecry) {
      events.push({
        id: allocEventId(draft),
        type: 'BATTLECRY_TRIGGERED',
        playerId: action.playerId,
        sourceInstanceId: minion.instanceId,
        cardId: cardDef.id,
        target: effectiveTarget,
      });

      resolveEffects(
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

    resolveEffects(
      draft,
      action.playerId,
      cardDef,
      playedCard.instanceId,
      effectiveTarget,
      events,
    );
  }

  resolveDeaths(draft, events);
  checkHeroDeath(draft, events);

  return { state: draft, events };
}

function handleAttack(
  state: GameState,
  action: Extract<GameAction, { type: 'ATTACK' }>,
): { state: GameState; events: GameEvent[] } {
  const attackCheck = canMinionAttack(state, action.playerId, action.attackerInstanceId);
  if (!attackCheck.valid) {
    throw new Error(attackCheck.reason ?? 'Illegal ATTACK action');
  }

  const validTargets = getValidAttackTargets(state, action.attackerInstanceId);
  if (!isTargetInList(validTargets, action.target)) {
    throw new Error('Invalid attack target (check Taunt or target ownership)');
  }

  const draft = cloneGameState(state);
  const events: GameEvent[] = [];

  const attackerFound = findMinionOnBoard(draft, action.attackerInstanceId)!;
  const attacker = attackerFound.minion;
  const attackerDamage = attacker.attack;

  events.push({
    id: allocEventId(draft),
    type: 'ATTACK_DECLARED',
    playerId: action.playerId,
    attackerInstanceId: attacker.instanceId,
    target: action.target,
  });

  if (action.target.kind === 'HERO') {
    applyDamage(
      draft,
      action.playerId,
      attacker.instanceId,
      attacker.cardId,
      action.target,
      attackerDamage,
      events,
    );
  } else {
    const defenderFound = findMinionOnBoard(draft, action.target.instanceId)!;
    const defender = defenderFound.minion;
    const defenderDamage = defender.attack;

    applyDamage(
      draft,
      action.playerId,
      attacker.instanceId,
      attacker.cardId,
      action.target,
      attackerDamage,
      events,
    );

    if (defenderDamage > 0) {
      applyDamage(
        draft,
        getOpponentId(action.playerId),
        defender.instanceId,
        defender.cardId,
        { kind: 'MINION', instanceId: attacker.instanceId },
        defenderDamage,
        events,
      );
    }
  }

  attacker.attacksThisTurn += 1;
  attacker.canAttack = false;

  resolveDeaths(draft, events);
  checkHeroDeath(draft, events);

  return { state: draft, events };
}

function handleUseHeroPower(
  state: GameState,
  action: Extract<GameAction, { type: 'USE_HERO_POWER' }>,
): { state: GameState; events: GameEvent[] } {
  const check = canUseHeroPower(state, action.playerId);
  if (!check.valid) {
    throw new Error(check.reason ?? 'Illegal USE_HERO_POWER action');
  }

  const heroClass = state.players[action.playerId].hero.heroClass;
  const heroPower = getHeroClassDef(heroClass).heroPower;
  const requiresTarget = heroPower.targetRequirement !== 'NONE';
  const validTargets = getValidTargetsForHeroPower(state, action.playerId);

  if (requiresTarget) {
    if (!action.target || !isTargetInList(validTargets, action.target)) {
      throw new Error('Invalid or missing Hero Power target');
    }
  }

  const draft = cloneGameState(state);
  const events: GameEvent[] = [];
  const player = draft.players[action.playerId];
  const effectiveTarget = requiresTarget ? action.target : undefined;

  player.hero.heroPowerUsed = true;
  draft.stats.heroPowerUses[action.playerId] += 1;

  events.push({
    id: allocEventId(draft),
    type: 'HERO_POWER_USED',
    playerId: action.playerId,
    heroClass,
    manaSpent: heroPower.cost,
    target: effectiveTarget,
  });

  spendMana(draft, action.playerId, heroPower.cost, events);

  switch (heroPower.effectType) {
    case 'DAMAGE':
      if (effectiveTarget) {
        applyDamage(
          draft,
          action.playerId,
          undefined,
          undefined,
          effectiveTarget,
          heroPower.amount,
          events,
        );
      }
      break;
    case 'ARMOR':
      gainArmor(draft, action.playerId, heroPower.amount, undefined, events);
      break;
    case 'HEAL':
      if (effectiveTarget) {
        healTarget(
          draft,
          action.playerId,
          undefined,
          effectiveTarget,
          heroPower.amount,
          events,
        );
      }
      break;
  }

  resolveDeaths(draft, events);
  checkHeroDeath(draft, events);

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
    throw new Error(`Cannot end turn: active player is "${state.activePlayer}", not "${action.playerId}"`);
  }

  const draft = cloneGameState(state);
  const events: GameEvent[] = [];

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
 * Pure, deterministic state transition function for all GameActions.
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
    case 'ATTACK':
      return handleAttack(state, action);
    case 'USE_HERO_POWER':
      return handleUseHeroPower(state, action);
    case 'END_TURN':
      return handleEndTurn(state, action);
    case 'CONCEDE':
      return handleConcede(state, action);
  }
}
