import { findCardDef, getCardDef } from './cardRegistry';
import type { GameEvent } from './events';
import {
  applyTurnStartManaAndUntap,
  cloneManaPool,
  getTotalAvailableMana,
  MANA_COLOR_ORDER,
  spendManaAutoTap,
} from './mana';
import {
  getActiveRelics,
  getBoardMinions,
  getEffectiveCreatureStats,
  getFreeBoardSlots,
} from './positioning';
import {
  applyDamageWithArmorAndLaceration,
  applyHealingWithLaceration,
  createEmptyStatuses,
} from './status';
import {
  MAX_HAND_SIZE,
  MAX_MANA_PER_COLOR,
  type CardDefinition,
  type CardEffect,
  type CardInstance,
  type CombatState,
  type GameState,
  type Keyword,
  type ManaColor,
  type ManaCost,
  type MinionInstance,
  type PlayerId,
  type PlayerState,
  type RelicInstance,
  type TargetRef,
} from './types';
import { getOpponentId, hasKeyword } from './validation';

function clonePlayerState(player: PlayerState): PlayerState {
  return {
    ...player,
    hero: {
      ...player.hero,
      colors: [...player.hero.colors],
      statuses: { ...player.hero.statuses },
    },
    manaPool: cloneManaPool(player.manaPool),
    maxManaPool: cloneManaPool(player.maxManaPool),
    tappedLands: cloneManaPool(player.tappedLands),
    deck: player.deck.map((c) => ({ ...c })),
    hand: player.hand.map((c) => ({ ...c })),
    graveyard: player.graveyard.map((c) => ({ ...c })),
    deckColors: [...player.deckColors],
    board: player.board.map((m) =>
      m
        ? {
            ...m,
            keywords: [...m.keywords],
            tempKeywords: [...m.tempKeywords],
            statuses: { ...m.statuses },
            combatWear: m.combatWear ? { ...m.combatWear } : undefined,
          }
        : null,
    ),
    relics: player.relics.map((r) => (r ? { ...r } : null)),
  };
}

function cloneCombatState(combat: CombatState | null): CombatState | null {
  if (!combat) return null;
  const blockers: Record<string, string[]> = {};
  for (const [attId, list] of Object.entries(combat.blockers)) {
    blockers[attId] = [...list];
  }
  return {
    ...combat,
    attackers: [...combat.attackers],
    blockers,
    blockedSnapshot: { ...combat.blockedSnapshot },
    tricksPassedBy: [...combat.tricksPassedBy],
  };
}

/**
 * Returns a deep structural clone of GameState so transitions never mutate input state.
 */
export function cloneGameState(state: GameState): GameState {
  return {
    ...state,
    combat: cloneCombatState(state.combat),
    players: {
      player: clonePlayerState(state.players.player),
      ai: clonePlayerState(state.players.ai),
    },
    stats: {
      turnsPlayed: state.stats.turnsPlayed,
      cardsPlayed: { ...state.stats.cardsPlayed },
      damageDealt: { ...state.stats.damageDealt },
      minionsDestroyed: { ...state.stats.minionsDestroyed },
    },
  };
}

/**
 * Allocates the next sequential event ID on a cloned draft state.
 */
export function allocEventId(draft: GameState): string {
  const id = `e${draft.nextEventNum}`;
  draft.nextEventNum += 1;
  return id;
}

/**
 * Allocates the next sequential card/minion instance ID on a cloned draft state.
 */
export function allocInstanceId(draft: GameState): string {
  const id = `c${draft.nextInstanceNum}`;
  draft.nextInstanceNum += 1;
  return id;
}

/**
 * Emits a standardized MANA_UPDATED event reflecting both v2 pools and total scalar mana.
 */
export function emitManaUpdated(
  draft: GameState,
  playerId: PlayerId,
  events: GameEvent[],
): void {
  const player = draft.players[playerId];
  const mana = getTotalAvailableMana(player.manaPool);
  const maxMana = getTotalAvailableMana(player.maxManaPool);
  let tempMana = 0;
  for (const color of MANA_COLOR_ORDER) {
    const untapped = Math.max(0, player.maxManaPool[color] - player.tappedLands[color]);
    tempMana += Math.max(0, player.manaPool[color] - untapped);
  }

  events.push({
    id: allocEventId(draft),
    type: 'MANA_UPDATED',
    playerId,
    manaPool: cloneManaPool(player.manaPool),
    maxManaPool: cloneManaPool(player.maxManaPool),
    tappedLands: cloneManaPool(player.tappedLands),
    mana,
    maxMana,
    tempMana,
  });
}

/**
 * Spends a ManaCost (+ optional effectiveX) using auto-tap, updating manaPool & tappedLands
 * while consuming temporary mana before tapping lands. Returns total mana spent.
 */
export function spendPlayerMana(
  draft: GameState,
  playerId: PlayerId,
  cost: ManaCost,
  effectiveX: number,
  events: GameEvent[],
): number {
  const player = draft.players[playerId];
  const prevPool = cloneManaPool(player.manaPool);
  const prevTapped = cloneManaPool(player.tappedLands);

  const result = spendManaAutoTap(
    player.manaPool,
    player.tappedLands,
    cost,
    effectiveX,
    player.deckColors,
  );

  player.manaPool = result.manaPool;
  for (const color of MANA_COLOR_ORDER) {
    const prevTemp = Math.max(
      0,
      prevPool[color] - Math.max(0, player.maxManaPool[color] - prevTapped[color]),
    );
    const spentFromColor = prevPool[color] - result.manaPool[color];
    const landSpent = Math.max(0, spentFromColor - prevTemp);
    player.tappedLands[color] = Math.min(
      player.maxManaPool[color],
      prevTapped[color] + landSpent,
    );
  }

  emitManaUpdated(draft, playerId, events);
  return result.totalSpent;
}

/**
 * Finds a creature across both boards along with its owner and slot index.
 */
export function findMinionOnBoard(
  draft: GameState,
  instanceId: string,
): { ownerId: PlayerId; minion: MinionInstance; index: number } | undefined {
  for (const ownerId of ['player', 'ai'] as const) {
    const board = draft.players[ownerId].board;
    for (let i = 0; i < board.length; i++) {
      const minion = board[i];
      if (minion && minion.instanceId === instanceId) {
        return { ownerId, minion, index: i };
      }
    }
  }
  return undefined;
}

/**
 * Finds a relic across both players' relic zones along with its owner and slot index.
 */
export function findRelicOnBoard(
  draft: GameState,
  instanceId: string,
): { ownerId: PlayerId; relic: RelicInstance; index: number } | undefined {
  for (const ownerId of ['player', 'ai'] as const) {
    const relics = draft.players[ownerId].relics;
    for (let i = 0; i < relics.length; i++) {
      const relic = relics[i];
      if (relic && relic.instanceId === instanceId) {
        return { ownerId, relic, index: i };
      }
    }
  }
  return undefined;
}

function removeCreatureFromCombatTracking(draft: GameState, instanceId: string): void {
  if (!draft.combat) return;
  draft.combat.attackers = draft.combat.attackers.filter((id) => id !== instanceId);
  delete draft.combat.blockers[instanceId];
  for (const attId of Object.keys(draft.combat.blockers)) {
    draft.combat.blockers[attId] = draft.combat.blockers[attId].filter(
      (id) => id !== instanceId,
    );
  }
}

/**
 * Appends a card to `ownerId`'s graveyard and emits GRAVEYARD_UPDATED.
 */
export function addCardToGraveyard(
  draft: GameState,
  ownerId: PlayerId,
  card: CardInstance,
  events: GameEvent[],
): void {
  const player = draft.players[ownerId];
  player.graveyard.push({
    instanceId: card.instanceId,
    cardId: card.cardId,
  });
  events.push({
    id: allocEventId(draft),
    type: 'GRAVEYARD_UPDATED',
    playerId: ownerId,
    count: player.graveyard.length,
    addedCardIds: [card.cardId],
  });
}

/**
 * Draws `count` cards for `playerId`, handling overdraw burning (into graveyard) and fatigue damage.
 */
export function drawCards(
  draft: GameState,
  playerId: PlayerId,
  count: number,
  events: GameEvent[],
): void {
  const player = draft.players[playerId];

  for (let i = 0; i < count; i++) {
    if (player.deck.length === 0) {
      player.fatigueCounter += 1;
      const damage = player.fatigueCounter;
      player.hero.hp -= damage;

      events.push({
        id: allocEventId(draft),
        type: 'FATIGUE_DAMAGE',
        playerId,
        fatigueCount: player.fatigueCounter,
        amount: damage,
        remainingHp: player.hero.hp,
      });
      continue;
    }

    const drawn = player.deck.shift()!;
    if (player.hand.length >= MAX_HAND_SIZE) {
      events.push({
        id: allocEventId(draft),
        type: 'CARD_BURNED',
        playerId,
        instanceId: drawn.instanceId,
        cardId: drawn.cardId,
        reason: 'HAND_FULL',
      });
      const def = findCardDef(drawn.cardId);
      if (def?.collectible) {
        addCardToGraveyard(draft, playerId, drawn, events);
      }
    } else {
      player.hand.push(drawn);
      events.push({
        id: allocEventId(draft),
        type: 'CARD_DRAWN',
        playerId,
        instanceId: drawn.instanceId,
        cardId: drawn.cardId,
        handCount: player.hand.length,
        deckRemaining: player.deck.length,
      });
    }
  }
}

/**
 * Heals a Hero (uncapped above maxHp) or Creature (capped at maxHealth),
 * factoring in Laceration healing reduction.
 */
export function healTarget(
  draft: GameState,
  sourcePlayerId: PlayerId,
  sourceCardId: string | undefined,
  target: TargetRef,
  amount: number,
  events: GameEvent[],
): void {
  if (amount <= 0) {
    return;
  }

  if (target.kind === 'HERO') {
    const hero = draft.players[target.playerId].hero;
    const res = applyHealingWithLaceration(hero, amount);
    if (res.healedAmount > 0) {
      events.push({
        id: allocEventId(draft),
        type: 'HEALING_DONE',
        sourcePlayerId,
        sourceCardId,
        target,
        amount: res.healedAmount,
        newHp: res.newHp,
      });
    }
    return;
  }

  const found = findMinionOnBoard(draft, target.instanceId);
  if (!found) {
    return;
  }
  const res = applyHealingWithLaceration(found.minion, amount);
  if (res.healedAmount > 0) {
    events.push({
      id: allocEventId(draft),
      type: 'HEALING_DONE',
      sourcePlayerId,
      sourceCardId,
      target,
      amount: res.healedAmount,
      newHp: res.newHp,
    });
  }
}

/**
 * Applies damage to a target hero or creature (handling Armor & Laceration) and emits DAMAGE_DEALT.
 */
export function applyDamage(
  draft: GameState,
  sourcePlayerId: PlayerId,
  sourceInstanceId: string | undefined,
  sourceCardId: string | undefined,
  target: TargetRef,
  amount: number,
  events: GameEvent[],
  opts?: { piercing?: boolean },
): number {
  if (amount <= 0) {
    return 0;
  }

  if (target.kind === 'HERO') {
    const hero = draft.players[target.playerId].hero;
    const res = applyDamageWithArmorAndLaceration(hero, amount, opts);
    draft.stats.damageDealt[sourcePlayerId] += res.hpDamage;

    events.push({
      id: allocEventId(draft),
      type: 'DAMAGE_DEALT',
      sourcePlayerId,
      sourceInstanceId,
      sourceCardId,
      target,
      amount: res.hpDamage,
      armorAbsorbed: res.armorAbsorbed > 0 ? res.armorAbsorbed : undefined,
      piercing: opts?.piercing || undefined,
      remainingHp: res.remainingHp,
    });
    return res.hpDamage;
  }

  const found = findMinionOnBoard(draft, target.instanceId);
  if (!found) {
    return 0;
  }

  const res = applyDamageWithArmorAndLaceration(found.minion, amount, opts);
  draft.stats.damageDealt[sourcePlayerId] += res.hpDamage;

  events.push({
    id: allocEventId(draft),
    type: 'DAMAGE_DEALT',
    sourcePlayerId,
    sourceInstanceId,
    sourceCardId,
    target,
    amount: res.hpDamage,
    armorAbsorbed: res.armorAbsorbed > 0 ? res.armorAbsorbed : undefined,
    piercing: opts?.piercing || undefined,
    remainingHp: res.remainingHp,
  });
  return res.hpDamage;
}

/**
 * Grants Armor to a Hero or Minion and emits ARMOR_GAINED.
 */
export function gainArmor(
  draft: GameState,
  sourcePlayerId: PlayerId,
  target: TargetRef,
  amount: number,
  events: GameEvent[],
): void {
  if (amount <= 0) {
    return;
  }

  if (target.kind === 'HERO') {
    const hero = draft.players[target.playerId].hero;
    hero.armor += amount;
    events.push({
      id: allocEventId(draft),
      type: 'ARMOR_GAINED',
      sourcePlayerId,
      target,
      amount,
      newArmor: hero.armor,
    });
    return;
  }

  const found = findMinionOnBoard(draft, target.instanceId);
  if (!found) {
    return;
  }
  found.minion.armor += amount;
  events.push({
    id: allocEventId(draft),
    type: 'ARMOR_GAINED',
    sourcePlayerId,
    target,
    amount,
    newArmor: found.minion.armor,
  });
}

/**
 * Applies Poison, Bleeding, or Laceration status stacks to a Hero or Minion.
 */
export function applyStatus(
  draft: GameState,
  sourcePlayerId: PlayerId,
  target: TargetRef,
  status: 'poison' | 'bleeding' | 'laceration',
  amount: number,
  events: GameEvent[],
): void {
  if (amount <= 0) {
    return;
  }

  if (target.kind === 'HERO') {
    const hero = draft.players[target.playerId].hero;
    hero.statuses[status] += amount;
    events.push({
      id: allocEventId(draft),
      type: 'STATUS_APPLIED',
      sourcePlayerId,
      target,
      status,
      amount,
      totalStacks: hero.statuses[status],
    });
    return;
  }

  const found = findMinionOnBoard(draft, target.instanceId);
  if (!found) {
    return;
  }
  found.minion.statuses[status] += amount;
  events.push({
    id: allocEventId(draft),
    type: 'STATUS_APPLIED',
    sourcePlayerId,
    target,
    status,
    amount,
    totalStacks: found.minion.statuses[status],
  });
}

/**
 * Sets a creature's tapped state and emits CREATURE_TAPPED if it changed.
 */
export function setCreatureTapped(
  draft: GameState,
  ownerId: PlayerId,
  minion: MinionInstance,
  tapped: boolean,
  events: GameEvent[],
): void {
  if (minion.tapped === tapped) {
    return;
  }
  minion.tapped = tapped;
  events.push({
    id: allocEventId(draft),
    type: 'CREATURE_TAPPED',
    ownerId,
    instanceId: minion.instanceId,
    tapped,
  });
}

/**
 * Returns a creature from its board slot to its owner's hand (or burns it if hand is full).
 */
export function bounceCreature(
  draft: GameState,
  targetInstanceId: string,
  events: GameEvent[],
): void {
  const found = findMinionOnBoard(draft, targetInstanceId);
  if (!found) {
    return;
  }

  const { ownerId, minion, index } = found;
  const owner = draft.players[ownerId];
  owner.board[index] = null;
  removeCreatureFromCombatTracking(draft, minion.instanceId);

  const burned = owner.hand.length >= MAX_HAND_SIZE;
  if (!burned) {
    owner.hand.push({
      instanceId: minion.instanceId,
      cardId: minion.cardId,
    });
  }

  events.push({
    id: allocEventId(draft),
    type: 'CREATURE_BOUNCED',
    ownerId,
    instanceId: minion.instanceId,
    cardId: minion.cardId,
    burned,
  });
}

function buffCreature(
  draft: GameState,
  minion: MinionInstance,
  attackDelta: number,
  healthDelta: number,
  temporary: boolean,
  grantKeywords: Keyword[] | undefined,
  events: GameEvent[],
): void {
  minion.attack += attackDelta;
  minion.health += healthDelta;
  minion.maxHealth += healthDelta;

  if (temporary) {
    minion.tempAttackBonus += attackDelta;
    minion.tempHealthBonus += healthDelta;
  }

  const grantedKeywords: Keyword[] = [];
  if (grantKeywords) {
    for (const kw of grantKeywords) {
      if (!minion.keywords.includes(kw) && !minion.tempKeywords.includes(kw)) {
        minion.tempKeywords.push(kw);
        grantedKeywords.push(kw);
      }
    }
  }

  events.push({
    id: allocEventId(draft),
    type: 'MINION_BUFFED',
    playerId: minion.ownerId,
    targetInstanceId: minion.instanceId,
    attackDelta,
    healthDelta,
    newAttack: minion.attack,
    newHealth: minion.health,
    newMaxHealth: minion.maxHealth,
    grantedKeywords: grantedKeywords.length > 0 ? grantedKeywords : undefined,
    temporary: temporary || undefined,
  });
}

/**
 * Picks the best free slot near `preferredSlot` (or first free slot).
 */
export function chooseFreeBoardSlot(
  player: PlayerState,
  preferredSlot?: number,
): number | undefined {
  const free = getFreeBoardSlots(player);
  if (free.length === 0) return undefined;
  if (preferredSlot !== undefined && free.includes(preferredSlot)) {
    return preferredSlot;
  }
  if (preferredSlot !== undefined) {
    // Prefer nearest free slot to the right, then closest overall
    const sorted = [...free].sort((a, b) => {
      const da = Math.abs(a - preferredSlot);
      const db = Math.abs(b - preferredSlot);
      if (da !== db) return da - db;
      return a - b;
    });
    return sorted[0];
  }
  return free[0];
}

/**
 * Instantiates and places a MinionInstance into a specific board slot.
 */
export function placeMinionInSlot(
  draft: GameState,
  ownerId: PlayerId,
  cardDef: CardDefinition,
  instanceId: string,
  slotIndex: number,
  opts?: {
    bonusAttack?: number;
    bonusHealth?: number;
    isToken?: boolean;
  },
  events?: GameEvent[],
): MinionInstance {
  const player = draft.players[ownerId];
  const atk = Math.max(0, (cardDef.attack ?? 0) + (opts?.bonusAttack ?? 0));
  const hp = Math.max(1, (cardDef.health ?? 1) + (opts?.bonusHealth ?? 0));
  const dayArmor =
    draft.timeOfDay === 'DAY' ? (cardDef.dayBonus?.armorOnEnter ?? 0) : 0;

  const minion: MinionInstance = {
    instanceId,
    cardId: cardDef.id,
    ownerId,
    slotIndex,
    attack: atk,
    health: hp,
    maxHealth: hp,
    baseAttack: cardDef.attack ?? 0,
    baseHealth: cardDef.health ?? 1,
    armor: (cardDef.baseArmor ?? 0) + dayArmor,
    keywords: [...cardDef.keywords],
    tempAttackBonus: 0,
    tempHealthBonus: 0,
    tempKeywords: [],
    statuses: createEmptyStatuses(),
    tapped: false,
    summoningSickness: false,
    activatedUsedThisTurn: false,
    ...(cardDef.combatWear ? { combatWear: { ...cardDef.combatWear } } : {}),
  };

  player.board[slotIndex] = minion;
  minion.summoningSickness = !hasKeyword(minion, 'HASTE', draft);

  if (events) {
    events.push({
      id: allocEventId(draft),
      type: 'MINION_SUMMONED',
      playerId: ownerId,
      instanceId: minion.instanceId,
      cardId: minion.cardId,
      boardIndex: slotIndex,
      slotIndex,
      attack: minion.attack,
      health: minion.health,
      keywords: [...minion.keywords],
      isToken: Boolean(opts?.isToken),
    });
  }

  return minion;
}

export function getNightDrainBonus(draft: GameState, playerId: PlayerId, cardDef?: CardDefinition): number {
  if (draft.timeOfDay !== 'NIGHT') return 0;
  let bonus = cardDef?.nightBonus?.drainBonus ?? 0;
  for (const relic of getActiveRelics(draft.players[playerId])) {
    const relicDef = findCardDef(relic.cardId);
    if (relicDef?.relicAura?.kind === 'NIGHT_DRAIN_BONUS') {
      bonus += relicDef.relicAura.amount;
    }
  }
  return bonus;
}

/**
 * Resolves a list of CardEffects (either from cardDef.effects, an activated ability, or bonusEffects).
 */
export function resolveEffects(
  draft: GameState,
  sourcePlayerId: PlayerId,
  cardDef: CardDefinition,
  sourceInstanceId: string,
  target: TargetRef | undefined,
  events: GameEvent[],
  xValue = 0,
  effectsOverride?: readonly CardEffect[],
): Set<string> {
  const destroyMarked = new Set<string>();
  const player = draft.players[sourcePlayerId];
  const opponentId = getOpponentId(sourcePlayerId);
  const enemy = draft.players[opponentId];
  const effectsList = effectsOverride ?? cardDef.effects;

  for (const effect of effectsList) {
    switch (effect.type) {
      case 'DAMAGE': {
        if (target) {
          applyDamage(
            draft,
            sourcePlayerId,
            sourceInstanceId,
            cardDef.id,
            target,
            effect.amount,
            events,
          );
        }
        break;
      }

      case 'HEAL_HERO': {
        healTarget(
          draft,
          sourcePlayerId,
          cardDef.id,
          { kind: 'HERO', playerId: sourcePlayerId },
          effect.amount,
          events,
        );
        break;
      }

      case 'HEAL_TARGET': {
        if (target) {
          healTarget(draft, sourcePlayerId, cardDef.id, target, effect.amount, events);
        }
        break;
      }

      case 'DRAIN_TARGET': {
        if (target) {
          applyDamage(
            draft,
            sourcePlayerId,
            sourceInstanceId,
            cardDef.id,
            target,
            effect.amount,
            events,
          );
        }
        const drainHeal = effect.amount + getNightDrainBonus(draft, sourcePlayerId, cardDef);
        healTarget(
          draft,
          sourcePlayerId,
          cardDef.id,
          { kind: 'HERO', playerId: sourcePlayerId },
          drainHeal,
          events,
        );
        break;
      }

      case 'BUFF_MINION': {
        if (target && target.kind === 'MINION') {
          const found = findMinionOnBoard(draft, target.instanceId);
          if (found) {
            buffCreature(
              draft,
              found.minion,
              effect.attack,
              effect.health,
              false,
              undefined,
              events,
            );
          }
        }
        break;
      }

      case 'TEMP_BUFF_MINION': {
        if (target && target.kind === 'MINION') {
          const found = findMinionOnBoard(draft, target.instanceId);
          if (found) {
            buffCreature(
              draft,
              found.minion,
              effect.attack,
              effect.health,
              true,
              effect.grantKeywords,
              events,
            );
          }
        }
        break;
      }

      case 'BUFF_ALL_FRIENDLY': {
        const temporary = Boolean(effect.temporary);
        for (const minion of getBoardMinions(player)) {
          buffCreature(
            draft,
            minion,
            effect.attack,
            effect.health,
            temporary,
            undefined,
            events,
          );
        }
        break;
      }

      case 'DRAW_CARDS': {
        drawCards(draft, sourcePlayerId, effect.count, events);
        break;
      }

      case 'SUMMON_TOKEN': {
        const tokenDef = getCardDef(effect.tokenCardId);
        const summoner = findMinionOnBoard(draft, sourceInstanceId);
        let preferredSlot =
          summoner && summoner.ownerId === sourcePlayerId ? summoner.index + 1 : undefined;

        for (let i = 0; i < effect.count; i++) {
          const slot = chooseFreeBoardSlot(player, preferredSlot);
          if (slot === undefined) {
            break;
          }
          const tokenId = allocInstanceId(draft);
          placeMinionInSlot(
            draft,
            sourcePlayerId,
            tokenDef,
            tokenId,
            slot,
            { isToken: true },
            events,
          );
          preferredSlot = slot + 1;
        }
        break;
      }

      case 'AOE_ENEMY_MINIONS': {
        const targets = getBoardMinions(enemy);
        for (const enemyMinion of targets) {
          applyDamage(
            draft,
            sourcePlayerId,
            sourceInstanceId,
            cardDef.id,
            { kind: 'MINION', instanceId: enemyMinion.instanceId },
            effect.amount,
            events,
          );
        }
        break;
      }

      case 'AOE_ALL_ENEMIES': {
        applyDamage(
          draft,
          sourcePlayerId,
          sourceInstanceId,
          cardDef.id,
          { kind: 'HERO', playerId: opponentId },
          effect.amount,
          events,
        );
        const targets = getBoardMinions(enemy);
        for (const enemyMinion of targets) {
          applyDamage(
            draft,
            sourcePlayerId,
            sourceInstanceId,
            cardDef.id,
            { kind: 'MINION', instanceId: enemyMinion.instanceId },
            effect.amount,
            events,
          );
        }
        break;
      }

      case 'GAIN_TEMP_MANA': {
        const primaryColor: ManaColor = player.deckColors[0] ?? player.hero.color;
        player.manaPool[primaryColor] = Math.min(
          MAX_MANA_PER_COLOR,
          player.manaPool[primaryColor] + effect.amount,
        );
        emitManaUpdated(draft, sourcePlayerId, events);
        break;
      }

      case 'GAIN_MAX_MANA': {
        const primaryColor: ManaColor = player.deckColors[0] ?? player.hero.color;
        player.maxManaPool[primaryColor] = Math.min(
          MAX_MANA_PER_COLOR,
          player.maxManaPool[primaryColor] + effect.amount,
        );
        player.manaPool[primaryColor] = Math.min(
          MAX_MANA_PER_COLOR,
          player.manaPool[primaryColor] + effect.amount,
        );
        emitManaUpdated(draft, sourcePlayerId, events);
        break;
      }

      case 'TAP_MINION': {
        if (target && target.kind === 'MINION') {
          const found = findMinionOnBoard(draft, target.instanceId);
          if (found) {
            setCreatureTapped(draft, found.ownerId, found.minion, true, events);
          }
        }
        break;
      }

      case 'TAP_ALL_ENEMIES': {
        for (const enemyMinion of getBoardMinions(enemy)) {
          setCreatureTapped(draft, opponentId, enemyMinion, true, events);
        }
        break;
      }

      case 'BOUNCE_MINION': {
        if (target && target.kind === 'MINION') {
          bounceCreature(draft, target.instanceId, events);
        }
        break;
      }

      case 'DESTROY_MINION': {
        if (target && target.kind === 'MINION') {
          destroyMarked.add(target.instanceId);
        }
        break;
      }

      case 'GAIN_ARMOR': {
        const armorTarget: TargetRef | undefined =
          effect.target === 'SELF_HERO'
            ? { kind: 'HERO', playerId: sourcePlayerId }
            : target;
        if (armorTarget) {
          gainArmor(draft, sourcePlayerId, armorTarget, effect.amount, events);
        }
        break;
      }

      case 'APPLY_STATUS': {
        if (target) {
          applyStatus(
            draft,
            sourcePlayerId,
            target,
            effect.status,
            effect.amount,
            events,
          );
        }
        break;
      }

      case 'GAIN_COLOR_MANA': {
        const targetColor: ManaColor =
          effect.color === 'PRIMARY'
            ? (player.deckColors[0] ?? player.hero.color)
            : effect.color;
        player.manaPool[targetColor] = Math.min(
          MAX_MANA_PER_COLOR,
          player.manaPool[targetColor] + effect.amount,
        );
        if (effect.permanent) {
          player.maxManaPool[targetColor] = Math.min(
            MAX_MANA_PER_COLOR,
            player.maxManaPool[targetColor] + effect.amount,
          );
        }
        emitManaUpdated(draft, sourcePlayerId, events);
        break;
      }

      case 'X_BUFF_SELF': {
        if (xValue > 0) {
          const found = findMinionOnBoard(draft, sourceInstanceId);
          if (found) {
            buffCreature(
              draft,
              found.minion,
              xValue * effect.attackPerX,
              xValue * effect.healthPerX,
              Boolean(effect.temporary),
              undefined,
              events,
            );
          }
        }
        break;
      }

      case 'X_DAMAGE': {
        if (target && xValue > 0) {
          applyDamage(
            draft,
            sourcePlayerId,
            sourceInstanceId,
            cardDef.id,
            target,
            xValue * effect.multiplier,
            events,
          );
        }
        break;
      }

      case 'X_GAIN_ARMOR': {
        if (xValue > 0) {
          gainArmor(
            draft,
            sourcePlayerId,
            { kind: 'HERO', playerId: sourcePlayerId },
            xValue * effect.multiplier,
            events,
          );
        }
        break;
      }

      case 'X_DRAW': {
        const divisor = Math.max(1, effect.divisor ?? 1);
        const count = Math.floor(Math.max(0, xValue) / divisor);
        if (count > 0) {
          drawCards(draft, sourcePlayerId, count, events);
        }
        break;
      }

      case 'REANIMATE_CREATURE': {
        const slot = chooseFreeBoardSlot(player);
        if (slot === undefined) {
          break;
        }
        let bestIdx = -1;
        let bestCost = -1;
        for (let i = 0; i < player.graveyard.length; i++) {
          const entry = player.graveyard[i];
          const def = findCardDef(entry.cardId);
          if (!def || def.type !== 'CREATURE') continue;
          if (effect.maxCost !== undefined && def.cost > effect.maxCost) continue;
          if (def.cost >= bestCost) {
            bestCost = def.cost;
            bestIdx = i;
          }
        }
        if (bestIdx === -1) {
          break;
        }
        const [reanimatedCard] = player.graveyard.splice(bestIdx, 1);
        events.push({
          id: allocEventId(draft),
          type: 'GRAVEYARD_UPDATED',
          playerId: sourcePlayerId,
          count: player.graveyard.length,
          removedCardIds: [reanimatedCard.cardId],
        });

        const reanimatedDef = getCardDef(reanimatedCard.cardId);
        const minion = placeMinionInSlot(
          draft,
          sourcePlayerId,
          reanimatedDef,
          reanimatedCard.instanceId,
          slot,
          {
            bonusAttack: effect.bonusAttack,
            bonusHealth: effect.bonusHealth,
            isToken: false,
          },
          events,
        );

        events.push({
          id: allocEventId(draft),
          type: 'CREATURE_REANIMATED',
          playerId: sourcePlayerId,
          instanceId: minion.instanceId,
          cardId: minion.cardId,
          slotIndex: slot,
          attack: minion.attack,
          health: minion.health,
        });

        if (
          reanimatedDef.keywords.includes('ETB') &&
          reanimatedDef.targetRequirement === 'NONE' &&
          reanimatedDef.effects.length > 0
        ) {
          events.push({
            id: allocEventId(draft),
            type: 'BATTLECRY_TRIGGERED',
            playerId: sourcePlayerId,
            sourceInstanceId: minion.instanceId,
            cardId: reanimatedDef.id,
          });
          const nestedDestroyed = resolveEffects(
            draft,
            sourcePlayerId,
            reanimatedDef,
            minion.instanceId,
            undefined,
            events,
            0,
          );
          for (const id of nestedDestroyed) {
            destroyMarked.add(id);
          }
        }
        break;
      }

      case 'SACRIFICE_FRIENDLY_FOR': {
        let sacrificed:
          | { ownerId: PlayerId; minion: MinionInstance; index: number }
          | undefined;

        if (target && target.kind === 'MINION') {
          const found = findMinionOnBoard(draft, target.instanceId);
          if (found && found.ownerId === sourcePlayerId) {
            sacrificed = found;
          }
        }
        if (!sacrificed) {
          const selfFound = findMinionOnBoard(draft, sourceInstanceId);
          if (selfFound && selfFound.ownerId === sourcePlayerId) {
            sacrificed = selfFound;
          }
        }
        if (!sacrificed) {
          const friendly = getBoardMinions(player).sort((a, b) => a.attack - b.attack);
          if (friendly.length > 0) {
            sacrificed = findMinionOnBoard(draft, friendly[0].instanceId);
          }
        }

        if (sacrificed) {
          const { minion, index } = sacrificed;
          player.board[index] = null;
          removeCreatureFromCombatTracking(draft, minion.instanceId);
          events.push({
            id: allocEventId(draft),
            type: 'MINION_DIED',
            ownerId: sourcePlayerId,
            instanceId: minion.instanceId,
            cardId: minion.cardId,
            boardIndex: index,
            slotIndex: index,
          });
          const def = findCardDef(minion.cardId);
          if (def?.collectible) {
            addCardToGraveyard(
              draft,
              sourcePlayerId,
              { instanceId: minion.instanceId, cardId: minion.cardId },
              events,
            );
          }

          const bonusDestroy = resolveEffects(
            draft,
            sourcePlayerId,
            cardDef,
            sourceInstanceId,
            target,
            events,
            xValue,
            effect.bonusEffects,
          );
          for (const id of bonusDestroy) {
            destroyMarked.add(id);
          }
        }
        break;
      }

      case 'SET_TIME_OF_DAY': {
        if (draft.timeOfDay !== effect.timeOfDay) {
          const prev = draft.timeOfDay;
          draft.timeOfDay = effect.timeOfDay;
          draft.dayNightRoundsElapsed = 0;
          events.push({
            id: allocEventId(draft),
            type: 'TIME_OF_DAY_CHANGED',
            from: prev,
            to: effect.timeOfDay,
            roundNumber: draft.roundNumber,
            reason: 'CARD_EFFECT',
          });
        }
        break;
      }

      case 'INCREASE_MAX_HP': {
        if (effect.amount > 0) {
          player.hero.maxHp += effect.amount;
          player.hero.hp += effect.amount;
          events.push({
            id: allocEventId(draft),
            type: 'HEALING_DONE',
            sourcePlayerId,
            sourceCardId: cardDef.id,
            target: { kind: 'HERO', playerId: sourcePlayerId },
            amount: effect.amount,
            newHp: player.hero.hp,
          });
        }
        break;
      }
    }
  }

  return destroyMarked;
}

/**
 * Removes all creatures with effective health <= 0 or marked for lethal destruction
 * from both boards (iterating until aura cascade deaths stabilize), moves dead collectible
 * creatures to owner's graveyard, cleans combat tracking, and emits MINION_DIED events.
 */
export function resolveDeaths(
  draft: GameState,
  events: GameEvent[],
  markedForDeath?: ReadonlySet<string>,
): void {
  let anyDied = true;

  while (anyDied) {
    anyDied = false;

    for (const ownerId of ['player', 'ai'] as const) {
      const player = draft.players[ownerId];
      const opponentId = getOpponentId(ownerId);

      for (let slotIndex = 0; slotIndex < player.board.length; slotIndex++) {
        const minion = player.board[slotIndex];
        if (!minion) continue;

        const effective = getEffectiveCreatureStats(draft, minion);
        if (
          minion.health <= 0 ||
          effective.health <= 0 ||
          markedForDeath?.has(minion.instanceId)
        ) {
          anyDied = true;
          player.board[slotIndex] = null;
          draft.stats.minionsDestroyed[opponentId] += 1;
          removeCreatureFromCombatTracking(draft, minion.instanceId);

          events.push({
            id: allocEventId(draft),
            type: 'MINION_DIED',
            ownerId,
            instanceId: minion.instanceId,
            cardId: minion.cardId,
            boardIndex: slotIndex,
            slotIndex,
          });

          const def = findCardDef(minion.cardId);
          if (def?.collectible) {
            addCardToGraveyard(
              draft,
              ownerId,
              { instanceId: minion.instanceId, cardId: minion.cardId },
              events,
            );
          }
        }
      }
    }
  }
}

/**
 * Checks whether either hero has dropped to <= 0 HP and transitions the match to GAME_OVER.
 */
export function checkHeroDeath(draft: GameState, events: GameEvent[]): void {
  if (draft.phase === 'GAME_OVER') {
    return;
  }

  const playerDead = draft.players.player.hero.hp <= 0;
  const aiDead = draft.players.ai.hero.hp <= 0;

  if (!playerDead && !aiDead) {
    return;
  }

  const winner =
    playerDead && aiDead ? 'DRAW' : aiDead ? 'PLAYER_WIN' : 'AI_WIN';

  draft.winner = winner;
  draft.endReason = 'HP_ZERO';
  draft.phase = 'GAME_OVER';
  draft.combat = null;

  events.push({
    id: allocEventId(draft),
    type: 'GAME_OVER',
    winner,
    reason: 'HP_ZERO',
    turnNumber: draft.turnNumber,
  });
}

/**
 * Triggers END_OF_TURN_ARMOR and END_OF_TURN_DAMAGE Relics belonging to `playerId`.
 */
export function triggerEndOfTurnRelics(
  draft: GameState,
  playerId: PlayerId,
  events: GameEvent[],
): void {
  const player = draft.players[playerId];
  const opponentId = getOpponentId(playerId);

  for (const relic of getActiveRelics(player)) {
    const def = findCardDef(relic.cardId);
    const aura = def?.relicAura;
    if (!aura) continue;

    if (aura.kind === 'END_OF_TURN_ARMOR' && aura.amount > 0) {
      gainArmor(
        draft,
        playerId,
        { kind: 'HERO', playerId },
        aura.amount,
        events,
      );
    } else if (aura.kind === 'END_OF_TURN_DAMAGE' && aura.amount > 0) {
      applyDamage(
        draft,
        playerId,
        relic.instanceId,
        relic.cardId,
        { kind: 'HERO', playerId: opponentId },
        aura.amount,
        events,
      );
    }
  }
}

/**
 * Clears all temporary end-of-turn buffs/keywords and heals all surviving creatures on both
 * boards back to full maxHealth (MTG cleanup step).
 */
export function cleanupEndOfTurn(draft: GameState, events: GameEvent[]): void {
  let healedCount = 0;
  let clearedBuffCount = 0;

  for (const ownerId of ['player', 'ai'] as const) {
    for (const minion of getBoardMinions(draft.players[ownerId])) {
      if (
        minion.tempAttackBonus !== 0 ||
        minion.tempHealthBonus !== 0 ||
        minion.tempKeywords.length > 0
      ) {
        clearedBuffCount += 1;
        minion.attack = Math.max(0, minion.attack - minion.tempAttackBonus);
        minion.maxHealth = Math.max(1, minion.maxHealth - minion.tempHealthBonus);
        minion.tempAttackBonus = 0;
        minion.tempHealthBonus = 0;
        minion.tempKeywords = [];
      }

      if (minion.health < minion.maxHealth) {
        healedCount += 1;
      }
      minion.health = minion.maxHealth;
    }
  }

  events.push({
    id: allocEventId(draft),
    type: 'END_OF_TURN_CLEANUP',
    turnNumber: draft.turnNumber,
    healedCount,
    clearedBuffCount,
  });
}

/**
 * Starts a turn for `playerId`: sets turnStep = 'MANA_PICK', clears combat,
 * untaps creatures/relics/lands, refills manaPool from maxManaPool, draws 1 card,
 * and checks hero death.
 */
export function startTurn(
  draft: GameState,
  playerId: PlayerId,
  events: GameEvent[],
): void {
  const prevBoard = draft.players[playerId].board;
  const previouslyTappedIds = new Set(
    prevBoard
      .filter((m): m is MinionInstance => m !== null && m.tapped)
      .map((m) => m.instanceId),
  );

  draft.turnStep = 'MANA_PICK';
  draft.combat = null;

  const updatedPlayer = applyTurnStartManaAndUntap(draft.players[playerId]);
  draft.players[playerId] = updatedPlayer;

  for (const minion of getBoardMinions(updatedPlayer)) {
    if (previouslyTappedIds.has(minion.instanceId)) {
      events.push({
        id: allocEventId(draft),
        type: 'CREATURE_TAPPED',
        ownerId: playerId,
        instanceId: minion.instanceId,
        tapped: false,
      });
    }
  }

  events.push({
    id: allocEventId(draft),
    type: 'TURN_STARTED',
    turnNumber: draft.turnNumber,
    roundNumber: draft.roundNumber,
    activePlayer: playerId,
    timeOfDay: draft.timeOfDay,
  });

  emitManaUpdated(draft, playerId, events);
  drawCards(draft, playerId, 1, events);
  checkHeroDeath(draft, events);
}
