import { getCardDef } from './cardRegistry';
import type { GameEvent } from './events';
import {
  MAX_BOARD_SIZE,
  MAX_HAND_SIZE,
  MAX_MANA_CAP,
  type CardDefinition,
  type CombatState,
  type GameState,
  type Keyword,
  type MinionInstance,
  type PlayerId,
  type PlayerState,
  type TargetRef,
} from './types';
import { getOpponentId, hasKeyword } from './validation';

function clonePlayerState(player: PlayerState): PlayerState {
  return {
    ...player,
    hero: { ...player.hero },
    deck: player.deck.map((c) => ({ ...c })),
    hand: player.hand.map((c) => ({ ...c })),
    board: player.board.map((m) => ({
      ...m,
      keywords: [...m.keywords],
      tempKeywords: [...m.tempKeywords],
    })),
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
 * Spends mana from the player's current available mana pool (`player.mana` is the single
 * source of truth for spendable mana; temporary mana is consumed first when tracking `tempMana`).
 */
export function spendMana(
  draft: GameState,
  playerId: PlayerId,
  amount: number,
  events: GameEvent[],
): void {
  const player = draft.players[playerId];
  const tempUsed = Math.min(player.tempMana, amount);
  player.tempMana -= tempUsed;
  player.mana -= amount;

  events.push({
    id: allocEventId(draft),
    type: 'MANA_UPDATED',
    playerId,
    mana: player.mana,
    maxMana: player.maxMana,
    tempMana: player.tempMana,
  });
}

/**
 * Finds a creature across both boards along with its owner and board index.
 */
export function findMinionOnBoard(
  draft: GameState,
  instanceId: string,
): { ownerId: PlayerId; minion: MinionInstance; index: number } | undefined {
  for (const ownerId of ['player', 'ai'] as const) {
    const board = draft.players[ownerId].board;
    const index = board.findIndex((m) => m.instanceId === instanceId);
    if (index !== -1) {
      return { ownerId, minion: board[index], index };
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
 * Draws `count` cards for `playerId`, handling overdraw burning and fatigue damage.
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
 * Heals a Hero (uncapped above 20 in MTG!) or Creature (capped at maxHealth).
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
    hero.hp += amount;
    events.push({
      id: allocEventId(draft),
      type: 'HEALING_DONE',
      sourcePlayerId,
      sourceCardId,
      target,
      amount,
      newHp: hero.hp,
    });
    return;
  }

  const found = findMinionOnBoard(draft, target.instanceId);
  if (!found) {
    return;
  }
  const prevHp = found.minion.health;
  found.minion.health = Math.min(found.minion.maxHealth, found.minion.health + amount);
  const healed = found.minion.health - prevHp;
  if (healed > 0) {
    events.push({
      id: allocEventId(draft),
      type: 'HEALING_DONE',
      sourcePlayerId,
      sourceCardId,
      target,
      amount: healed,
      newHp: found.minion.health,
    });
  }
}

/**
 * Applies damage to a target hero or creature and emits a DAMAGE_DEALT event.
 */
export function applyDamage(
  draft: GameState,
  sourcePlayerId: PlayerId,
  sourceInstanceId: string | undefined,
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
    hero.hp -= amount;
    draft.stats.damageDealt[sourcePlayerId] += amount;

    events.push({
      id: allocEventId(draft),
      type: 'DAMAGE_DEALT',
      sourcePlayerId,
      sourceInstanceId,
      sourceCardId,
      target,
      amount,
      remainingHp: hero.hp,
    });
    return;
  }

  const found = findMinionOnBoard(draft, target.instanceId);
  if (!found) {
    return;
  }

  found.minion.health -= amount;
  draft.stats.damageDealt[sourcePlayerId] += amount;

  events.push({
    id: allocEventId(draft),
    type: 'DAMAGE_DEALT',
    sourcePlayerId,
    sourceInstanceId,
    sourceCardId,
    target,
    amount,
    remainingHp: found.minion.health,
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
 * Returns a creature from the battlefield to its owner's hand (or burns it if hand is full).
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
  owner.board.splice(index, 1);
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
 * Resolves all CardEffect entries for a played card or ETB trigger.
 */
export function resolveEffects(
  draft: GameState,
  sourcePlayerId: PlayerId,
  cardDef: CardDefinition,
  sourceInstanceId: string,
  target: TargetRef | undefined,
  events: GameEvent[],
): Set<string> {
  const destroyMarked = new Set<string>();
  const player = draft.players[sourcePlayerId];
  const opponentId = getOpponentId(sourcePlayerId);
  const enemy = draft.players[opponentId];

  for (const effect of cardDef.effects) {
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
        for (const minion of player.board) {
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
        const summonerIdx = player.board.findIndex((m) => m.instanceId === sourceInstanceId);
        let insertIdx = summonerIdx !== -1 ? summonerIdx + 1 : player.board.length;

        for (let i = 0; i < effect.count; i++) {
          if (player.board.length >= MAX_BOARD_SIZE) {
            break;
          }
          const tokenId = allocInstanceId(draft);
          const tokenMinion: MinionInstance = {
            instanceId: tokenId,
            cardId: tokenDef.id,
            ownerId: sourcePlayerId,
            attack: tokenDef.attack ?? 0,
            health: tokenDef.health ?? 1,
            maxHealth: tokenDef.health ?? 1,
            baseAttack: tokenDef.attack ?? 0,
            baseHealth: tokenDef.health ?? 1,
            keywords: [...tokenDef.keywords],
            tempAttackBonus: 0,
            tempHealthBonus: 0,
            tempKeywords: [],
            tapped: false,
            summoningSickness: false,
          };
          tokenMinion.summoningSickness = !hasKeyword(tokenMinion, 'HASTE');

          const actualIndex = Math.min(insertIdx, player.board.length);
          player.board.splice(actualIndex, 0, tokenMinion);
          insertIdx = actualIndex + 1;

          events.push({
            id: allocEventId(draft),
            type: 'MINION_SUMMONED',
            playerId: sourcePlayerId,
            instanceId: tokenMinion.instanceId,
            cardId: tokenMinion.cardId,
            boardIndex: actualIndex,
            attack: tokenMinion.attack,
            health: tokenMinion.health,
            keywords: [...tokenMinion.keywords],
            isToken: true,
          });
        }
        break;
      }

      case 'AOE_ENEMY_MINIONS': {
        const targets = [...enemy.board];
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
        const targets = [...enemy.board];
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
        const newMana = Math.min(MAX_MANA_CAP, player.mana + effect.amount);
        const gained = Math.max(0, newMana - player.mana);
        player.mana = newMana;
        player.tempMana += gained;

        events.push({
          id: allocEventId(draft),
          type: 'MANA_UPDATED',
          playerId: sourcePlayerId,
          mana: player.mana,
          maxMana: player.maxMana,
          tempMana: player.tempMana,
        });
        break;
      }

      case 'GAIN_MAX_MANA': {
        player.maxMana = Math.min(MAX_MANA_CAP, player.maxMana + effect.amount);
        player.mana = Math.min(MAX_MANA_CAP, player.mana + effect.amount);

        events.push({
          id: allocEventId(draft),
          type: 'MANA_UPDATED',
          playerId: sourcePlayerId,
          mana: player.mana,
          maxMana: player.maxMana,
          tempMana: player.tempMana,
        });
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
        for (const enemyMinion of enemy.board) {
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
    }
  }

  return destroyMarked;
}

/**
 * Removes all creatures with health <= 0 or marked for lethal destruction (Deathtouch / Destroy)
 * from both boards, cleans combat tracking, and emits MINION_DIED events.
 */
export function resolveDeaths(
  draft: GameState,
  events: GameEvent[],
  markedForDeath?: ReadonlySet<string>,
): void {
  for (const ownerId of ['player', 'ai'] as const) {
    const player = draft.players[ownerId];
    const opponentId = getOpponentId(ownerId);
    const survivors: MinionInstance[] = [];

    for (let idx = 0; idx < player.board.length; idx++) {
      const minion = player.board[idx];
      if (minion.health <= 0 || markedForDeath?.has(minion.instanceId)) {
        draft.stats.minionsDestroyed[opponentId] += 1;
        removeCreatureFromCombatTracking(draft, minion.instanceId);
        events.push({
          id: allocEventId(draft),
          type: 'MINION_DIED',
          ownerId,
          instanceId: minion.instanceId,
          cardId: minion.cardId,
          boardIndex: idx,
        });
      } else {
        survivors.push(minion);
      }
    }

    player.board = survivors;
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
 * Clears all temporary end-of-turn buffs/keywords and heals all surviving creatures on both
 * boards back to full maxHealth (MTG cleanup step).
 */
export function cleanupEndOfTurn(draft: GameState, events: GameEvent[]): void {
  let healedCount = 0;
  let clearedBuffCount = 0;

  for (const ownerId of ['player', 'ai'] as const) {
    for (const minion of draft.players[ownerId].board) {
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
 * Starts a turn for `playerId`: sets turnStep = 'MAIN_1', clears combat, untaps creatures,
 * clears summoning sickness, increments maxMana (up to 10), refills mana, clears tempMana,
 * draws 1 card (or burns/fatigues), and checks hero death.
 */
export function startTurn(draft: GameState, playerId: PlayerId, events: GameEvent[]): void {
  const player = draft.players[playerId];
  draft.turnStep = 'MAIN_1';
  draft.combat = null;

  player.maxMana = Math.min(MAX_MANA_CAP, player.maxMana + 1);
  player.tempMana = 0;
  player.mana = player.maxMana;

  for (const minion of player.board) {
    minion.summoningSickness = false;
    setCreatureTapped(draft, playerId, minion, false, events);
  }

  events.push({
    id: allocEventId(draft),
    type: 'TURN_STARTED',
    turnNumber: draft.turnNumber,
    activePlayer: playerId,
  });

  events.push({
    id: allocEventId(draft),
    type: 'MANA_UPDATED',
    playerId,
    mana: player.mana,
    maxMana: player.maxMana,
    tempMana: player.tempMana,
  });

  drawCards(draft, playerId, 1, events);
  checkHeroDeath(draft, events);
}
