import { getColorDef, getResourceMeta } from '../data/colors';
import { findCardDef, getCardDef, getDeckPreset } from './cardRegistry';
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
  addCardToGraveyard,
  allocEventId,
  allocInstanceId,
  applyDamage,
  buffCreature,
  checkClockExpiration,
  checkHeroDeath,
  chooseFreeBoardSlot,
  cleanupEndOfTurn,
  cloneGameState,
  drawCards,
  emitClockUpdated,
  emitManaUpdated,
  gainArmor,
  healTarget,
  placeMinionInSlot,
  resolveDeaths,
  resolveEffects,
  setCreatureTapped,
  spendPlayerMana,
  startTurn,
  syncActiveClockPlayer,
  triggerEndOfTurnFields,
} from './effects';
import type { GameEvent } from './events';
import { cloneManaPool, createEmptyManaPool, getTurnManaGain } from './mana';
import { nextInt, shuffleWithRng } from './rng';
import {
  createEmptyStatuses,
  resolveBurnTick,
  resolveEndOfTurnPoison,
} from './status';
import {
  MATCH_CLOCK_MS,
  MAX_CREATURE_SLOTS,
  MAX_HAND_SIZE,
  MAX_MANA_PER_COLOR,
  STARTING_HERO_HP,
  TURN_GUIDELINE_MS,
  type CardInstance,
  type FieldInstance,
  type GameAction,
  type GameState,
  type ManaColor,
  type MatchConfig,
  type PlayerId,
  type PlayerState,
} from './types';
import {
  canActivateAbility,
  canPlayCard,
  canUseGraveyardResource,
  getEffectiveXCost,
  getOpponentId,
  getTargetRejectionReason,
  getValidTargetsForRequirement,
  isTargetInList,
} from './validation';

function hashConfigSeed(config: MatchConfig): number {
  const raw = `${config.playerDeckId}|${config.aiDeckId}|${config.aiDifficulty}`;
  let h = 2166136261;
  for (let i = 0; i < raw.length; i++) {
    h ^= raw.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) || 1337;
}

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
  colors: ManaColor[],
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
      colors: [...colors],
      hp: STARTING_HERO_HP,
      maxHp: STARTING_HERO_HP,
      armor: 0,
      statuses: createEmptyStatuses(),
    },
    manaPool: createEmptyManaPool(),
    maxManaPool: createEmptyManaPool(),
    tappedLands: createEmptyManaPool(),
    manaPickedThisTurn: false,
    deck: remainingDeck,
    hand,
    board: Array.from({ length: MAX_CREATURE_SLOTS }, () => null),
    field: null,
    graveyard: [],
    resources: createEmptyManaPool(),
    resourceUsesThisTurn: createEmptyManaPool(),
    phasedOut: [],
    timeExtensionsUsed: 0,
    deckColors: [...colors],
    fatigueCounter: 0,
    mulliganDone: false,
    deckId,
  };
}

function resolveDeckColors(
  explicitColors: readonly ManaColor[] | undefined,
  explicitColor: ManaColor | undefined,
  presetColors: readonly ManaColor[] | undefined,
  presetColor: string,
): { primary: ManaColor; colors: ManaColor[] } {
  const rawColors =
    explicitColors && explicitColors.length > 0
      ? [...explicitColors]
      : explicitColor
        ? [explicitColor]
        : presetColors && presetColors.length > 0
          ? [...presetColors]
          : presetColor !== 'MULTI' && presetColor !== 'COLORLESS'
            ? [presetColor as ManaColor]
            : ['YELLOW' as ManaColor];

  const uniqueColors: ManaColor[] = [];
  for (const c of rawColors) {
    if (!uniqueColors.includes(c)) uniqueColors.push(c);
  }
  const primary = explicitColor ?? uniqueColors[0] ?? 'YELLOW';
  getColorDef(primary);
  for (const c of uniqueColors) {
    getColorDef(c);
  }
  return { primary, colors: uniqueColors };
}

/**
 * Creates a new deterministic v3 match from MatchConfig, dealing Mulligan hands
 * (3 cards for firstPlayer, 4 cards for secondPlayer) and emitting GAME_STARTED.
 */
export function createMatch(config: MatchConfig): { state: GameState; events: GameEvent[] } {
  const playerDeckPreset =
    config.playerDeckCardIds && config.playerDeckCardIds.length > 0
      ? undefined
      : getDeckPreset(config.playerDeckId);
  const aiDeckPreset =
    config.aiDeckCardIds && config.aiDeckCardIds.length > 0
      ? undefined
      : getDeckPreset(config.aiDeckId);

  const playerCardIds = config.playerDeckCardIds ?? playerDeckPreset!.cardIds;
  const aiCardIds = config.aiDeckCardIds ?? aiDeckPreset!.cardIds;

  const resolvedPlayerColors = resolveDeckColors(
    config.playerColors,
    config.playerColor,
    playerDeckPreset?.colors,
    playerDeckPreset?.color ?? 'YELLOW',
  );
  const resolvedAiColors = resolveDeckColors(
    config.aiColors,
    config.aiColor,
    aiDeckPreset?.colors,
    aiDeckPreset?.color ?? 'RED',
  );

  const initialSeed = (config.seed ?? hashConfigSeed(config)) >>> 0;
  const coinFlip = nextInt(initialSeed, 2);
  const firstPlayer: PlayerId = coinFlip.value === 0 ? 'player' : 'ai';

  let nextInstanceNum = 1;
  let rngState = coinFlip.nextState;

  const builtPlayerDeck = buildInitialDeck(playerCardIds, nextInstanceNum, rngState);
  nextInstanceNum = builtPlayerDeck.nextInstanceNum;
  rngState = builtPlayerDeck.nextRngState;

  const builtAiDeck = buildInitialDeck(aiCardIds, nextInstanceNum, rngState);
  nextInstanceNum = builtAiDeck.nextInstanceNum;
  rngState = builtAiDeck.nextRngState;

  const playerHandSize = firstPlayer === 'player' ? 3 : 4;
  const aiHandSize = firstPlayer === 'ai' ? 3 : 4;

  const matchId = `match_${initialSeed.toString(36)}`;

  const state: GameState = {
    matchId,
    phase: 'MULLIGAN',
    turnStep: 'MANA_PICK',
    combat: null,
    activePlayer: firstPlayer,
    firstPlayer,
    turnNumber: 0,
    roundNumber: 1,
    timeOfDay: 'DAY',
    dayNightTurnsElapsed: 0,
    dayNightShiftCooldownRounds: 0,
    lastFieldPlayedBy: null,
    clock: {
      remainingMs: {
        player: MATCH_CLOCK_MS,
        ai: MATCH_CLOCK_MS,
      },
      turnRemainingMs: TURN_GUIDELINE_MS,
      activeClockPlayer: null,
    },
    winner: null,
    endReason: null,
    players: {
      player: createInitialPlayerState(
        'player',
        resolvedPlayerColors.primary,
        resolvedPlayerColors.colors,
        config.playerDeckId,
        builtPlayerDeck.deck,
        playerHandSize,
      ),
      ai: createInitialPlayerState(
        'ai',
        resolvedAiColors.primary,
        resolvedAiColors.colors,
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
      playerColor: resolvedPlayerColors.primary,
      aiColor: resolvedAiColors.primary,
      playerColors: [...resolvedPlayerColors.colors],
      aiColors: [...resolvedAiColors.colors],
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
    draft.roundNumber = 1;

    startTurn(draft, draft.firstPlayer, events);
  }

  return { state: draft, events };
}

function handlePickTurnMana(
  state: GameState,
  action: Extract<GameAction, { type: 'PICK_TURN_MANA' }>,
): { state: GameState; events: GameEvent[] } {
  if (state.phase !== 'PLAYING') {
    throw new Error(`Cannot pick mana during phase "${state.phase}"`);
  }
  if (state.activePlayer !== action.playerId) {
    throw new Error(`Cannot pick mana on "${state.activePlayer}" turn`);
  }
  if (state.turnStep !== 'MANA_PICK') {
    throw new Error(`Cannot pick mana during turnStep "${state.turnStep}"`);
  }
  if (state.players[action.playerId].manaPickedThisTurn) {
    throw new Error('Turn mana already picked this turn');
  }

  getColorDef(action.color);

  const draft = cloneGameState(state);
  const events: GameEvent[] = [];
  const player = draft.players[action.playerId];

  const baseGain = getTurnManaGain(draft.roundNumber);
  let fieldBonus = 0;
  if (player.field) {
    const def = findCardDef(player.field.cardId);
    const aura = def?.fieldAura;
    if (
      aura?.kind === 'MANA_BONUS_ON_PICK' &&
      (!aura.targetColor || aura.targetColor === action.color)
    ) {
      fieldBonus += aura.amount;
    }
  }

  player.maxManaPool[action.color] = Math.min(
    MAX_MANA_PER_COLOR,
    player.maxManaPool[action.color] + baseGain,
  );
  player.manaPool[action.color] = Math.min(
    MAX_MANA_PER_COLOR,
    player.manaPool[action.color] + baseGain + fieldBonus,
  );
  player.manaPickedThisTurn = true;
  draft.turnStep = 'MAIN_1';
  syncActiveClockPlayer(draft);

  events.push({
    id: allocEventId(draft),
    type: 'TURN_MANA_PICKED',
    playerId: action.playerId,
    color: action.color,
    amount: baseGain + fieldBonus,
    roundNumber: draft.roundNumber,
    manaPool: cloneManaPool(player.manaPool),
    maxManaPool: cloneManaPool(player.maxManaPool),
  });

  emitManaUpdated(draft, action.playerId, events);

  events.push({
    id: allocEventId(draft),
    type: 'PHASE_CHANGED',
    turnNumber: draft.turnNumber,
    from: 'MANA_PICK',
    to: 'MAIN_1',
    priorityPlayer: action.playerId,
  });

  return { state: draft, events };
}

function handlePlayCard(
  state: GameState,
  action: Extract<GameAction, { type: 'PLAY_CARD' }>,
): { state: GameState; events: GameEvent[] } {
  const xValue = action.xValue ?? 0;
  const requestedSlot = action.slotIndex ?? action.boardIndex;

  const playCheck = canPlayCard(
    state,
    action.playerId,
    action.instanceId,
    xValue,
    requestedSlot,
  );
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
  ).filter((t) => getTargetRejectionReason(state, action.playerId, cardDef, t) === null);

  if (playCheck.requiresTarget) {
    if (!action.target || !isTargetInList(validTargets, action.target)) {
      const rejection = action.target
        ? getTargetRejectionReason(state, action.playerId, cardDef, action.target)
        : null;
      throw new Error(rejection ?? `Invalid or missing target for card "${cardDef.id}"`);
    }
  }

  const draft = cloneGameState(state);
  const events: GameEvent[] = [];
  const player = draft.players[action.playerId];

  const handIndex = player.hand.findIndex((c) => c.instanceId === action.instanceId);
  const [playedCard] = player.hand.splice(handIndex, 1);

  const effectiveXCost = getEffectiveXCost(draft, cardDef, xValue);
  const effectiveTarget = playCheck.requiresTarget ? action.target : undefined;

  draft.stats.cardsPlayed[action.playerId] += 1;

  const manaSpent = spendPlayerMana(
    draft,
    action.playerId,
    cardDef.manaCost,
    effectiveXCost,
    events,
  );

  if (cardDef.selfClockCostMs && cardDef.selfClockCostMs > 0) {
    draft.clock.remainingMs[action.playerId] = Math.max(
      0,
      draft.clock.remainingMs[action.playerId] - cardDef.selfClockCostMs,
    );
    emitClockUpdated(draft, events);
  }

  events.push({
    id: allocEventId(draft),
    type: 'CARD_PLAYED',
    playerId: action.playerId,
    instanceId: playedCard.instanceId,
    cardId: cardDef.id,
    manaSpent,
    target: effectiveTarget,
  });

  let destroyMarked: Set<string> | undefined;

  if (cardDef.type === 'CREATURE') {
    const slotIndex = chooseFreeBoardSlot(player, requestedSlot)!;
    const minion = placeMinionInSlot(
      draft,
      action.playerId,
      cardDef,
      playedCard.instanceId,
      slotIndex,
      { isToken: false },
      events,
    );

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
        xValue,
      );
    }
  } else if (cardDef.type === 'FIELD') {
    const oldField = player.field;
    if (oldField) {
      const oldDef = findCardDef(oldField.cardId);
      if (oldDef?.collectible) {
        addCardToGraveyard(
          draft,
          action.playerId,
          { instanceId: oldField.instanceId, cardId: oldField.cardId },
          events,
        );
      }
    }

    const field: FieldInstance = {
      instanceId: playedCard.instanceId,
      cardId: cardDef.id,
      ownerId: action.playerId,
      biome: cardDef.fieldBiome ?? 'STONE',
      tapped: false,
      activatedUsedThisTurn: false,
    };
    player.field = field;
    draft.lastFieldPlayedBy = action.playerId;

    events.push({
      id: allocEventId(draft),
      type: 'FIELD_PLAYED',
      playerId: action.playerId,
      instanceId: field.instanceId,
      cardId: field.cardId,
      biome: field.biome,
      ...(oldField ? { replacedCardId: oldField.cardId } : {}),
    });

    if (cardDef.effects.length > 0) {
      destroyMarked = resolveEffects(
        draft,
        action.playerId,
        cardDef,
        field.instanceId,
        effectiveTarget,
        events,
        xValue,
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
      xValue,
    );

    if (cardDef.collectible) {
      addCardToGraveyard(draft, action.playerId, playedCard, events);
    }
  }

  resolveDeaths(draft, events, destroyMarked);
  checkHeroDeath(draft, events);
  checkClockExpiration(draft, events);

  if (draft.phase === 'PLAYING' && draft.turnStep === 'COMBAT_TRICKS') {
    advanceCombatTricksAfterInstant(draft, action.playerId, events);
  }

  return { state: draft, events };
}

function handleActivateAbility(
  state: GameState,
  action: Extract<GameAction, { type: 'ACTIVATE_ABILITY' }>,
): { state: GameState; events: GameEvent[] } {
  const xValue = action.xValue ?? 0;
  const check = canActivateAbility(
    state,
    action.playerId,
    action.sourceKind,
    action.instanceId,
    action.abilityId,
    xValue,
  );
  if (!check.valid) {
    throw new Error(check.reason ?? 'Illegal ACTIVATE_ABILITY action');
  }

  const player = state.players[action.playerId];
  const source =
    action.sourceKind === 'MINION'
      ? player.board.find((m) => m?.instanceId === action.instanceId)!
      : player.field!;

  const cardDef = getCardDef(source.cardId);
  const ability = cardDef.activatedAbility!;
  const validTargets = getValidTargetsForRequirement(
    state,
    action.playerId,
    ability.targetRequirement,
  );

  if (check.requiresTarget) {
    if (!action.target || !isTargetInList(validTargets, action.target)) {
      throw new Error(`Invalid or missing target for ability "${ability.id}"`);
    }
  }

  const draft = cloneGameState(state);
  const events: GameEvent[] = [];
  const draftPlayer = draft.players[action.playerId];
  const draftMinion =
    action.sourceKind === 'MINION'
      ? draftPlayer.board.find((m) => m?.instanceId === action.instanceId)!
      : undefined;
  const draftField =
    action.sourceKind === 'FIELD' ? draftPlayer.field! : undefined;
  const draftSource = (draftMinion ?? draftField)!;

  const effectiveXCost = getEffectiveXCost(draft, cardDef, xValue);
  spendPlayerMana(draft, action.playerId, ability.cost, effectiveXCost, events);

  if (ability.tapSelf) {
    if (draftMinion) {
      setCreatureTapped(draft, action.playerId, draftMinion, true, events);
    } else if (draftField) {
      draftField.tapped = true;
    }
  }
  if (ability.oncePerTurn) {
    draftSource.activatedUsedThisTurn = true;
  }

  const effectiveTarget = check.requiresTarget ? action.target : undefined;

  events.push({
    id: allocEventId(draft),
    type: 'ABILITY_ACTIVATED',
    playerId: action.playerId,
    sourceKind: action.sourceKind,
    instanceId: draftSource.instanceId,
    cardId: draftSource.cardId,
    abilityId: ability.id,
    xValue: ability.cost.hasX ? xValue : undefined,
    target: effectiveTarget,
  });

  const destroyMarked = resolveEffects(
    draft,
    action.playerId,
    cardDef,
    draftSource.instanceId,
    effectiveTarget,
    events,
    xValue,
    ability.effects,
  );

  resolveDeaths(draft, events, destroyMarked);
  checkHeroDeath(draft, events);
  checkClockExpiration(draft, events);

  return { state: draft, events };
}

function handleUseGraveyardResource(
  state: GameState,
  action: Extract<GameAction, { type: 'USE_GRAVEYARD_RESOURCE' }>,
): { state: GameState; events: GameEvent[] } {
  const check = canUseGraveyardResource(state, action.playerId, action.color);
  if (!check.valid) {
    throw new Error(check.reason ?? 'Cannot use graveyard resource');
  }

  const meta = getResourceMeta(action.color);
  const validTargets = getValidTargetsForRequirement(
    state,
    action.playerId,
    meta.targetRequirement,
  );

  if (check.requiresTarget) {
    if (!action.target || !isTargetInList(validTargets, action.target)) {
      throw new Error(`Invalid or missing target for resource "${meta.id}"`);
    }
  }

  const draft = cloneGameState(state);
  const events: GameEvent[] = [];
  const player = draft.players[action.playerId];
  const effectiveTarget = check.requiresTarget ? action.target : undefined;

  player.resources[action.color] -= check.effectiveCost;
  player.resourceUsesThisTurn[action.color] =
    (player.resourceUsesThisTurn[action.color] ?? 0) + 1;

  events.push({
    id: allocEventId(draft),
    type: 'RESOURCE_USED',
    playerId: action.playerId,
    color: action.color,
    costPaid: check.effectiveCost,
    remaining: player.resources[action.color],
    usesThisTurn: player.resourceUsesThisTurn[action.color],
    target: effectiveTarget,
  });

  switch (action.color) {
    case 'YELLOW': {
      gainArmor(
        draft,
        action.playerId,
        { kind: 'HERO', playerId: action.playerId },
        2 + check.bonusAmount,
        events,
      );
      break;
    }
    case 'GREEN': {
      if (effectiveTarget && effectiveTarget.kind === 'MINION') {
        const targetMinion = player.board.find(
          (m) => m?.instanceId === effectiveTarget.instanceId,
        );
        if (targetMinion) {
          buffCreature(
            draft,
            targetMinion,
            1 + check.bonusAmount,
            0,
            false,
            undefined,
            events,
          );
        }
      }
      break;
    }
    case 'BLUE': {
      if (effectiveTarget && effectiveTarget.kind === 'MINION') {
        const targetMinion = player.board.find(
          (m) => m?.instanceId === effectiveTarget.instanceId,
        );
        if (targetMinion) {
          buffCreature(
            draft,
            targetMinion,
            0,
            1 + check.bonusAmount,
            false,
            undefined,
            events,
          );
        }
      }
      break;
    }
    case 'RED': {
      if (effectiveTarget) {
        applyDamage(
          draft,
          action.playerId,
          undefined,
          undefined,
          effectiveTarget,
          1 + check.bonusAmount,
          events,
        );
      }
      break;
    }
    case 'BLACK': {
      drawCards(draft, action.playerId, 1, events);
      applyDamage(
        draft,
        action.playerId,
        undefined,
        undefined,
        { kind: 'HERO', playerId: action.playerId },
        2,
        events,
      );
      break;
    }
    case 'WHITE': {
      healTarget(
        draft,
        action.playerId,
        undefined,
        { kind: 'HERO', playerId: action.playerId },
        2 + check.bonusAmount,
        events,
      );
      break;
    }
    case 'GRAY': {
      const addedMs = (10 + check.bonusAmount * 5) * 1000;
      draft.clock.remainingMs[action.playerId] += addedMs;
      emitClockUpdated(draft, events);
      break;
    }
  }

  resolveDeaths(draft, events);
  checkHeroDeath(draft, events);

  return { state: draft, events };
}

function handleTickClock(
  state: GameState,
  action: Extract<GameAction, { type: 'TICK_CLOCK' }>,
): { state: GameState; events: GameEvent[] } {
  if (
    state.phase !== 'PLAYING' ||
    !state.clock.activeClockPlayer ||
    !Number.isFinite(action.deltaMs) ||
    action.deltaMs <= 0
  ) {
    return { state: cloneGameState(state), events: [] };
  }

  const draft = cloneGameState(state);
  const events: GameEvent[] = [];
  const clockPlayer = draft.clock.activeClockPlayer!;

  draft.clock.remainingMs[clockPlayer] = Math.max(
    0,
    draft.clock.remainingMs[clockPlayer] - action.deltaMs,
  );
  draft.clock.turnRemainingMs = Math.max(0, draft.clock.turnRemainingMs - action.deltaMs);

  // Real-time Burn tick on activeClockPlayer's creatures and Hero
  resolveBurnTick(draft, clockPlayer, action.deltaMs, events);
  resolveDeaths(draft, events);
  checkHeroDeath(draft, events);

  if ((draft as GameState).phase === 'GAME_OVER') {
    return { state: draft, events };
  }

  checkClockExpiration(draft, events);
  if ((draft as GameState).phase === 'GAME_OVER') {
    return { state: draft, events };
  }

  emitClockUpdated(draft, events);

  if (draft.clock.turnRemainingMs <= 0) {
    draft.clock.turnRemainingMs = TURN_GUIDELINE_MS;
    let advanced: { state: GameState; events: GameEvent[] };

    switch (draft.turnStep) {
      case 'MANA_PICK': {
        const active = draft.players[draft.activePlayer];
        const fallbackColor = active.deckColors[0] ?? active.hero.color;
        advanced = handlePickTurnMana(draft, {
          type: 'PICK_TURN_MANA',
          playerId: draft.activePlayer,
          color: fallbackColor,
        });
        break;
      }
      case 'MAIN_1':
      case 'MAIN_2': {
        advanced = handleEndTurn(draft, {
          type: 'END_TURN',
          playerId: draft.activePlayer,
        });
        break;
      }
      case 'DECLARE_ATTACKERS': {
        advanced = handleConfirmAttackers(draft, {
          type: 'CONFIRM_ATTACKERS',
          playerId: draft.activePlayer,
          attackerInstanceIds: [],
        });
        break;
      }
      case 'DECLARE_BLOCKERS': {
        advanced = handleConfirmBlockers(draft, {
          type: 'CONFIRM_BLOCKERS',
          playerId: draft.combat!.defendingPlayer,
          assignments: {},
        });
        break;
      }
      case 'COMBAT_TRICKS': {
        advanced = handlePassCombatTricks(draft, {
          type: 'PASS_COMBAT_TRICKS',
          playerId: draft.combat!.priorityPlayer,
        });
        break;
      }
    }

    advanced.state.clock.turnRemainingMs = TURN_GUIDELINE_MS;
    syncActiveClockPlayer(advanced.state);
    return {
      state: advanced.state,
      events: [...events, ...advanced.events],
    };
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
    throw new Error(`Cannot end turn during step "${state.turnStep}"`);
  }

  const draft = cloneGameState(state);
  const events: GameEvent[] = [];

  // 1. Poison countdown & End-of-Turn Field triggers for active player
  const poisonLethalIds = resolveEndOfTurnPoison(draft, action.playerId, events);
  triggerEndOfTurnFields(draft, action.playerId, events);
  resolveDeaths(draft, events, poisonLethalIds);
  checkHeroDeath(draft, events);

  if (draft.phase === 'GAME_OVER') {
    return { state: draft, events };
  }

  // 2. Cleanup temp buffs & clear Sleep on active player's creatures (NO auto-heal!)
  cleanupEndOfTurn(draft, events, action.playerId);

  // 3. Advance turn/round & Day/Night cooldown
  draft.stats.turnsPlayed += 1;
  const nextPlayer = getOpponentId(action.playerId);

  if (action.playerId !== draft.firstPlayer && draft.dayNightShiftCooldownRounds > 0) {
    draft.dayNightShiftCooldownRounds -= 1;
  }

  draft.activePlayer = nextPlayer;
  draft.turnNumber += 1;
  if (nextPlayer === draft.firstPlayer) {
    draft.roundNumber += 1;
  }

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
  draft.clock.activeClockPlayer = null;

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
 * Pure, deterministic state transition function for all v3 GameActions.
 * Never mutates the input state; throws an explicit Error on illegal actions.
 */
export function dispatchAction(
  state: GameState,
  action: GameAction,
): { state: GameState; events: GameEvent[] } {
  switch (action.type) {
    case 'CONFIRM_MULLIGAN':
      return handleConfirmMulligan(state, action);
    case 'PICK_TURN_MANA':
      return handlePickTurnMana(state, action);
    case 'PLAY_CARD':
      return handlePlayCard(state, action);
    case 'ACTIVATE_ABILITY':
      return handleActivateAbility(state, action);
    case 'USE_GRAVEYARD_RESOURCE':
      return handleUseGraveyardResource(state, action);
    case 'TICK_CLOCK':
      return handleTickClock(state, action);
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
