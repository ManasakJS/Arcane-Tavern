import { getCardDef } from './cardRegistry';
import { getOpponentId } from './validation';
import type { GameEvent } from './events';
import {
  MAX_BOARD_SIZE,
  MAX_HAND_SIZE,
  MAX_MANA_CAP,
  type CardDefinition,
  type GameState,
  type MinionInstance,
  type PlayerId,
  type PlayerState,
  type TargetRef,
} from './types';

function clonePlayerState(player: PlayerState): PlayerState {
  return {
    ...player,
    hero: { ...player.hero },
    deck: player.deck.map((c) => ({ ...c })),
    hand: player.hand.map((c) => ({ ...c })),
    board: player.board.map((m) => ({
      ...m,
      keywords: [...m.keywords],
    })),
  };
}

/**
 * Returns a deep structural clone of GameState so transitions never mutate input state.
 */
export function cloneGameState(state: GameState): GameState {
  return {
    ...state,
    players: {
      player: clonePlayerState(state.players.player),
      ai: clonePlayerState(state.players.ai),
    },
    stats: {
      turnsPlayed: state.stats.turnsPlayed,
      cardsPlayed: { ...state.stats.cardsPlayed },
      damageDealt: { ...state.stats.damageDealt },
      minionsDestroyed: { ...state.stats.minionsDestroyed },
      heroPowerUses: { ...state.stats.heroPowerUses },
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
 * Finds a minion across both boards along with its owner.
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

/**
 * Draws `count` cards for `playerId`, handling overdraw burning and fatigue damage
 * (with armor absorbing fatigue damage before HP).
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
      const absorbed = Math.min(player.hero.armor, damage);
      player.hero.armor -= absorbed;
      const hpDamage = damage - absorbed;
      player.hero.hp -= hpDamage;

      events.push({
        id: allocEventId(draft),
        type: 'FATIGUE_DAMAGE',
        playerId,
        fatigueCount: player.fatigueCounter,
        amount: damage,
        remainingHp: player.hero.hp,
        armorAbsorbed: absorbed,
        remainingArmor: player.hero.armor,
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
 * Grants Armor to `playerId`'s hero and emits an ARMOR_GAINED event.
 */
export function gainArmor(
  draft: GameState,
  playerId: PlayerId,
  amount: number,
  sourceCardId: string | undefined,
  events: GameEvent[],
): void {
  if (amount <= 0) {
    return;
  }
  const hero = draft.players[playerId].hero;
  hero.armor += amount;

  events.push({
    id: allocEventId(draft),
    type: 'ARMOR_GAINED',
    playerId,
    amount,
    newArmor: hero.armor,
    sourceCardId,
  });
}

/**
 * Heals a Hero (capped at maxHp) or Minion (capped at maxHealth) and emits HEALING_DONE if > 0 HP restored.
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
    const prevHp = hero.hp;
    hero.hp = Math.min(hero.maxHp, hero.hp + amount);
    const healed = hero.hp - prevHp;
    if (healed > 0) {
      events.push({
        id: allocEventId(draft),
        type: 'HEALING_DONE',
        sourcePlayerId,
        sourceCardId,
        target,
        amount: healed,
        newHp: hero.hp,
      });
    }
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
 * Applies damage to a target hero (absorbed by Armor first) or minion and emits a DAMAGE_DEALT event.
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
    const absorbed = Math.min(hero.armor, amount);
    hero.armor -= absorbed;
    const hpDamage = amount - absorbed;
    hero.hp -= hpDamage;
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
      armorAbsorbed: absorbed,
      remainingArmor: hero.armor,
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

function buffMinion(
  draft: GameState,
  minion: MinionInstance,
  attackDelta: number,
  healthDelta: number,
  events: GameEvent[],
): void {
  minion.attack += attackDelta;
  minion.health += healthDelta;
  minion.maxHealth += healthDelta;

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
  });
}

/**
 * Resolves all CardEffect entries for a played card or Battlecry.
 */
export function resolveEffects(
  draft: GameState,
  sourcePlayerId: PlayerId,
  cardDef: CardDefinition,
  sourceInstanceId: string,
  target: TargetRef | undefined,
  events: GameEvent[],
): void {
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

      case 'GAIN_ARMOR': {
        gainArmor(draft, sourcePlayerId, effect.amount, cardDef.id, events);
        break;
      }

      case 'BUFF_MINION': {
        if (target && target.kind === 'MINION') {
          const found = findMinionOnBoard(draft, target.instanceId);
          if (found) {
            buffMinion(draft, found.minion, effect.attack, effect.health, events);
          }
        }
        break;
      }

      case 'BUFF_ALL_FRIENDLY': {
        for (const minion of player.board) {
          buffMinion(draft, minion, effect.attack, effect.health, events);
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
          const hasCharge = tokenDef.keywords.includes('CHARGE');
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
            canAttack: hasCharge,
            summoningSickness: !hasCharge,
            attacksThisTurn: 0,
          };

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
    }
  }
}

/**
 * Removes all minions with health <= 0 from both boards and emits MINION_DIED events.
 */
export function resolveDeaths(draft: GameState, events: GameEvent[]): void {
  for (const ownerId of ['player', 'ai'] as const) {
    const player = draft.players[ownerId];
    const opponentId = getOpponentId(ownerId);
    const survivors: MinionInstance[] = [];

    for (let idx = 0; idx < player.board.length; idx++) {
      const minion = player.board[idx];
      if (minion.health <= 0) {
        draft.stats.minionsDestroyed[opponentId] += 1;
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

  events.push({
    id: allocEventId(draft),
    type: 'GAME_OVER',
    winner,
    reason: 'HP_ZERO',
    turnNumber: draft.turnNumber,
  });
}

/**
 * Starts a turn for `playerId`: increments maxMana (up to 10), refills mana, clears tempMana,
 * resets Hero Power, refreshes minions, draws 1 card (or burns/fatigues), and checks hero death.
 *
 * Note on mana representation: `player.mana` is ALWAYS the single source of truth for
 * total spendable mana. Temporary mana (e.g. from The Coin) increments both `mana` (capped at
 * MAX_MANA_CAP) and `tempMana`, and both reset cleanly at the start of the player's next turn.
 */
export function startTurn(draft: GameState, playerId: PlayerId, events: GameEvent[]): void {
  const player = draft.players[playerId];
  player.maxMana = Math.min(MAX_MANA_CAP, player.maxMana + 1);
  player.tempMana = 0;
  player.mana = player.maxMana;
  player.hero.heroPowerUsed = false;

  for (const minion of player.board) {
    minion.summoningSickness = false;
    minion.canAttack = true;
    minion.attacksThisTurn = 0;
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
