import { getHeroClassDef } from '../data/heroes';
import { findCardDef, getCardDef } from './cardRegistry';
import { dispatchAction } from './reducer';
import {
  MAX_HAND_SIZE,
  MAX_MANA_CAP,
  type AiDifficulty,
  type CardDefinition,
  type CardInstance,
  type GameAction,
  type GameState,
  type MinionInstance,
  type PlayerId,
  type TargetRef,
} from './types';
import {
  canMinionAttack,
  canPlayCard,
  canUseHeroPower,
  getValidAttackTargets,
  getValidTargetsForCard,
  getValidTargetsForHeroPower,
} from './validation';

/**
 * Selects cards to replace during the AI's Mulligan phase.
 * Replaces any card costing 4 or more mana to smooth early-game curve.
 */
export function computeAiMulligan(state: GameState, playerId: PlayerId = 'ai'): string[] {
  const player = state.players[playerId];
  return player.hand
    .filter((card) => getCardDef(card.cardId).cost >= 4)
    .map((card) => card.instanceId);
}

interface PlayableCardInfo {
  instance: CardInstance;
  def: CardDefinition;
  requiresTarget: boolean;
}

function getPlayableCards(state: GameState, playerId: PlayerId): PlayableCardInfo[] {
  const player = state.players[playerId];
  const result: PlayableCardInfo[] = [];

  for (const instance of player.hand) {
    const check = canPlayCard(state, playerId, instance.instanceId);
    if (check.valid) {
      result.push({
        instance,
        def: getCardDef(instance.cardId),
        requiresTarget: check.requiresTarget,
      });
    }
  }
  return result;
}

function getEnemyMinionThreatScore(minion: MinionInstance): number {
  const def = findCardDef(minion.cardId);
  const cost = def?.cost ?? 2;
  const tauntBonus = minion.keywords.includes('TAUNT') ? 2.5 : 0;
  return minion.attack * 2.2 + minion.health * 0.8 + cost * 0.5 + tauntBonus;
}

function getReadyAttackers(state: GameState, playerId: PlayerId): MinionInstance[] {
  return state.players[playerId].board.filter(
    (m) => canMinionAttack(state, playerId, m.instanceId).valid,
  );
}

function selectBestFriendlyBuffTarget(board: readonly MinionInstance[]): MinionInstance | undefined {
  if (board.length === 0) return undefined;
  return [...board].sort((a, b) => {
    const readyBonusA = a.canAttack && !a.summoningSickness ? 4 : 0;
    const readyBonusB = b.canAttack && !b.summoningSickness ? 4 : 0;
    const tauntBonusA = a.keywords.includes('TAUNT') ? 1.5 : 0;
    const tauntBonusB = b.keywords.includes('TAUNT') ? 1.5 : 0;
    const scoreA = readyBonusA + tauntBonusA + a.attack * 1.5 + a.health;
    const scoreB = readyBonusB + tauntBonusB + b.attack * 1.5 + b.health;
    return scoreB - scoreA;
  })[0];
}

function selectBestFriendlyHealTarget(
  state: GameState,
  minMissingHp: number,
): TargetRef | undefined {
  const ai = state.players.ai;
  const damagedMinions = ai.board
    .filter((m) => m.maxHealth - m.health >= minMissingHp)
    .sort((a, b) => {
      const scoreA =
        (a.keywords.includes('TAUNT') ? 6 : 0) +
        a.attack * 2 +
        Math.min(2, a.maxHealth - a.health);
      const scoreB =
        (b.keywords.includes('TAUNT') ? 6 : 0) +
        b.attack * 2 +
        Math.min(2, b.maxHealth - b.health);
      return scoreB - scoreA;
    });

  if (damagedMinions.length > 0) {
    return { kind: 'MINION', instanceId: damagedMinions[0].instanceId };
  }

  if (ai.hero.maxHp - ai.hero.hp >= minMissingHp) {
    return { kind: 'HERO', playerId: 'ai' };
  }

  return undefined;
}

function isSpellPointless(state: GameState, playerId: PlayerId, def: CardDefinition): boolean {
  const ai = state.players[playerId];
  const enemy = state.players[playerId === 'ai' ? 'player' : 'ai'];

  if (def.id === 'the_coin') {
    if (ai.mana >= MAX_MANA_CAP) return true;
    const nextMana = ai.mana + 1;
    const unlocksCard = ai.hand.some((c) => {
      if (c.cardId === 'the_coin') return false;
      const otherDef = getCardDef(c.cardId);
      return otherDef.cost === nextMana && !isSpellPointless(state, playerId, otherDef);
    });
    const hpDef = getHeroClassDef(ai.hero.heroClass).heroPower;
    const unlocksHeroPower = !ai.hero.heroPowerUsed && ai.mana === hpDef.cost - 1;
    return !unlocksCard && !unlocksHeroPower;
  }

  for (const effect of def.effects) {
    if (effect.type === 'AOE_ENEMY_MINIONS' && enemy.board.length === 0) {
      return true;
    }
    if (effect.type === 'BUFF_ALL_FRIENDLY' && ai.board.length === 0) {
      return true;
    }
    if (effect.type === 'DRAW_CARDS' && def.type === 'SPELL') {
      if (ai.deck.length === 0 || ai.hand.length >= MAX_HAND_SIZE) {
        return true;
      }
    }
  }

  if (
    def.type === 'SPELL' &&
    def.effects.every((e) => e.type === 'HEAL_HERO') &&
    ai.hero.hp >= ai.hero.maxHp
  ) {
    return true;
  }

  // Holy Restoration heals 6 and draws 1: avoid wasting when nearly full HP
  if (def.id === 'holy_restoration' && ai.hero.hp >= ai.hero.maxHp - 2) {
    return true;
  }

  return false;
}

function pickClassHeroPowerAction(
  state: GameState,
  mode: 'normal' | 'hard_setup' | 'hard_leftover',
): GameAction | null {
  if (!canUseHeroPower(state, 'ai').valid) {
    return null;
  }

  const ai = state.players.ai;
  const enemy = state.players.player;
  const hpDef = getHeroClassDef(ai.hero.heroClass).heroPower;

  switch (hpDef.effectType) {
    case 'DAMAGE': {
      const oneHpEnemy = enemy.board
        .filter((m) => m.health === 1)
        .sort((a, b) => getEnemyMinionThreatScore(b) - getEnemyMinionThreatScore(a))[0];

      if (oneHpEnemy) {
        return {
          type: 'USE_HERO_POWER',
          playerId: 'ai',
          target: { kind: 'MINION', instanceId: oneHpEnemy.instanceId },
        };
      }

      if (mode === 'hard_setup') {
        return null;
      }

      return {
        type: 'USE_HERO_POWER',
        playerId: 'ai',
        target: { kind: 'HERO', playerId: 'player' },
      };
    }

    case 'ARMOR': {
      if (mode === 'hard_setup') {
        return null;
      }
      // Warrior Armor Up has targetRequirement: 'NONE' -> omit target
      return {
        type: 'USE_HERO_POWER',
        playerId: 'ai',
      };
    }

    case 'HEAL': {
      // Never heal full-HP targets! Prefer targets missing >= 2 HP (or >= 1 HP if spare mana)
      const bestTarget =
        selectBestFriendlyHealTarget(state, 2) ??
        (mode === 'hard_setup' ? undefined : selectBestFriendlyHealTarget(state, 1));

      if (!bestTarget) {
        return null;
      }

      return {
        type: 'USE_HERO_POWER',
        playerId: 'ai',
        target: bestTarget,
      };
    }
  }
}

// ---------------------------------------------------------------------------
// Normal AI
// ---------------------------------------------------------------------------

function pickNormalTargetForCard(
  state: GameState,
  cardInfo: PlayableCardInfo,
): TargetRef | undefined {
  if (!cardInfo.requiresTarget) return undefined;

  const validTargets = getValidTargetsForCard(state, 'ai', cardInfo.instance.instanceId);
  if (validTargets.length === 0) return undefined;

  const enemy = state.players.player;
  const ai = state.players.ai;

  if (cardInfo.def.targetRequirement === 'FRIENDLY_MINION') {
    const best = selectBestFriendlyBuffTarget(ai.board);
    return best ? { kind: 'MINION', instanceId: best.instanceId } : validTargets[0];
  }

  if (cardInfo.def.effects.some((e) => e.type === 'HEAL_TARGET')) {
    return (
      selectBestFriendlyHealTarget(state, 2) ??
      selectBestFriendlyHealTarget(state, 1) ?? { kind: 'HERO', playerId: 'ai' }
    );
  }

  // Damage effects
  const dmgEffect = cardInfo.def.effects.find((e) => e.type === 'DAMAGE');
  const dmg = dmgEffect && dmgEffect.type === 'DAMAGE' ? dmgEffect.amount : 1;

  const killableEnemy = enemy.board
    .filter((m) => m.health <= dmg)
    .sort((a, b) => getEnemyMinionThreatScore(b) - getEnemyMinionThreatScore(a))[0];

  if (killableEnemy) {
    return { kind: 'MINION', instanceId: killableEnemy.instanceId };
  }

  if (cardInfo.def.targetRequirement === 'ENEMY_MINION') {
    const topThreat = [...enemy.board].sort(
      (a, b) => getEnemyMinionThreatScore(b) - getEnemyMinionThreatScore(a),
    )[0];
    return topThreat ? { kind: 'MINION', instanceId: topThreat.instanceId } : validTargets[0];
  }

  return { kind: 'HERO', playerId: 'player' };
}

function computeNormalAiAction(state: GameState): GameAction {
  const playable = getPlayableCards(state, 'ai').filter(
    (c) => !isSpellPointless(state, 'ai', c.def),
  );

  // 1. Play highest-value affordable card (prefer higher mana cost, minions slightly over face spells)
  if (playable.length > 0) {
    const ranked = [...playable].sort((a, b) => {
      const scoreA = a.def.cost * 10 + (a.def.type === 'MINION' ? 3 : 0);
      const scoreB = b.def.cost * 10 + (b.def.type === 'MINION' ? 3 : 0);
      return scoreB - scoreA;
    });
    const chosen = ranked[0];
    const target = pickNormalTargetForCard(state, chosen);
    return {
      type: 'PLAY_CARD',
      playerId: 'ai',
      instanceId: chosen.instance.instanceId,
      target,
    };
  }

  // 2. Attack with ready minions (Taunt first, then favorable trade or face)
  const attackers = getReadyAttackers(state, 'ai');
  if (attackers.length > 0) {
    const attacker = attackers[0];
    const validTargets = getValidAttackTargets(state, attacker.instanceId);
    if (validTargets.length > 0) {
      const enemyBoard = state.players.player.board;
      const minionTargets = validTargets
        .filter((t): t is { kind: 'MINION'; instanceId: string } => t.kind === 'MINION')
        .map((t) => enemyBoard.find((m) => m.instanceId === t.instanceId)!)
        .filter(Boolean);

      const hasHeroTarget = validTargets.some((t) => t.kind === 'HERO');

      if (!hasHeroTarget && minionTargets.length > 0) {
        const killableTaunt = minionTargets
          .filter((m) => m.health <= attacker.attack)
          .sort((a, b) => b.attack - a.attack)[0];
        const targetMinion =
          killableTaunt ?? [...minionTargets].sort((a, b) => a.health - b.health)[0];
        return {
          type: 'ATTACK',
          playerId: 'ai',
          attackerInstanceId: attacker.instanceId,
          target: { kind: 'MINION', instanceId: targetMinion.instanceId },
        };
      }

      const freeKill = minionTargets
        .filter((m) => m.health <= attacker.attack && m.attack < attacker.health)
        .sort((a, b) => getEnemyMinionThreatScore(b) - getEnemyMinionThreatScore(a))[0];

      if (freeKill) {
        return {
          type: 'ATTACK',
          playerId: 'ai',
          attackerInstanceId: attacker.instanceId,
          target: { kind: 'MINION', instanceId: freeKill.instanceId },
        };
      }

      return {
        type: 'ATTACK',
        playerId: 'ai',
        attackerInstanceId: attacker.instanceId,
        target: { kind: 'HERO', playerId: 'player' },
      };
    }
  }

  // 3. Use Class Hero Power if affordable & beneficial
  const heroPowerAction = pickClassHeroPowerAction(state, 'normal');
  if (heroPowerAction) {
    return heroPowerAction;
  }

  return { type: 'END_TURN', playerId: 'ai' };
}

// ---------------------------------------------------------------------------
// Hard AI: Lethal Search + Smart Tactical Sequencing
// ---------------------------------------------------------------------------

function estimateMaxImmediateDamage(state: GameState): number {
  const ai = state.players.ai;
  const hpDef = getHeroClassDef(ai.hero.heroClass).heroPower;
  const readyAttackers = getReadyAttackers(state, 'ai');
  let damage = readyAttackers.reduce((sum, m) => sum + m.attack, 0);

  let extraMana = 0;
  let hasWarBanner = false;
  let hasIronColossus = false;
  let hasDivineBlessing = false;
  let battleSmithCount = 0;

  for (const card of ai.hand) {
    const def = getCardDef(card.cardId);
    if (def.id === 'the_coin') {
      extraMana += 1;
    } else if (def.id === 'war_banner') {
      hasWarBanner = true;
    } else if (def.id === 'iron_colossus') {
      hasIronColossus = true;
    } else if (def.id === 'divine_blessing') {
      hasDivineBlessing = true;
    } else if (def.id === 'battle_smith') {
      battleSmithCount += 1;
    }
  }

  const maxMana = Math.min(MAX_MANA_CAP, ai.mana + extraMana);
  let readyOrChargeCount = readyAttackers.length;

  for (const card of ai.hand) {
    const def = getCardDef(card.cardId);
    if (def.cost > maxMana) continue;

    if (def.type === 'MINION' && def.keywords.includes('CHARGE')) {
      damage += def.attack ?? 0;
      readyOrChargeCount += 1;
    }
    for (const effect of def.effects) {
      if (effect.type === 'DAMAGE') {
        damage += effect.amount;
      } else if (effect.type === 'AOE_ALL_ENEMIES') {
        damage += effect.amount;
      } else if (effect.type === 'AOE_ENEMY_MINIONS') {
        damage += effect.amount;
      }
    }
  }

  if (hasWarBanner && maxMana >= 3) {
    damage += readyOrChargeCount;
  }
  if (hasIronColossus && maxMana >= 7) {
    damage += readyOrChargeCount * 2;
  }
  if (hasDivineBlessing && maxMana >= 3 && readyOrChargeCount > 0) {
    damage += 2;
  }
  if (battleSmithCount > 0 && maxMana >= 2 && readyOrChargeCount > 0) {
    damage += battleSmithCount;
  }
  if (hpDef.effectType === 'DAMAGE' && !ai.hero.heroPowerUsed && maxMana >= hpDef.cost) {
    damage += hpDef.amount;
  }

  return damage;
}

function fingerprintState(state: GameState): string {
  const ai = state.players.ai;
  const enemy = state.players.player;
  const handSig = ai.hand.map((c) => c.cardId).sort().join(',');
  const aiBoardSig = ai.board
    .map((m) => `${m.cardId}:${m.attack}:${m.health}:${m.canAttack ? 1 : 0}:${m.summoningSickness ? 1 : 0}`)
    .join(';');
  const enemyBoardSig = enemy.board
    .map((m) => `${m.cardId}:${m.attack}:${m.health}:${m.keywords.includes('TAUNT') ? 'T' : ''}`)
    .join(';');
  return `${ai.mana}|${ai.hero.heroPowerUsed ? 1 : 0}|${enemy.hero.hp}|${enemy.hero.armor}|${handSig}|${aiBoardSig}|${enemyBoardSig}`;
}

function generateOffensiveCandidates(state: GameState): GameAction[] {
  const candidates: GameAction[] = [];
  const enemy = state.players.player;
  const ai = state.players.ai;
  const enemyTaunts = enemy.board.filter((m) => m.keywords.includes('TAUNT'));
  const hasTaunt = enemyTaunts.length > 0;
  const readyAttackers = getReadyAttackers(state, 'ai');
  const hpDef = getHeroClassDef(ai.hero.heroClass).heroPower;

  const playable = getPlayableCards(state, 'ai');
  const seenCardIds = new Set<string>();

  for (const cardInfo of playable) {
    const def = cardInfo.def;
    if (seenCardIds.has(def.id)) continue;
    seenCardIds.add(def.id);

    if (def.id === 'the_coin') {
      if (ai.mana < MAX_MANA_CAP) {
        candidates.push({
          type: 'PLAY_CARD',
          playerId: 'ai',
          instanceId: cardInfo.instance.instanceId,
        });
      }
      continue;
    }

    if ((def.id === 'war_banner' || def.id === 'iron_colossus') && ai.board.length > 0) {
      candidates.push({
        type: 'PLAY_CARD',
        playerId: 'ai',
        instanceId: cardInfo.instance.instanceId,
      });
      continue;
    }

    if (def.id === 'battle_smith' || def.id === 'divine_blessing') {
      const targetMinion = selectBestFriendlyBuffTarget(ai.board);
      if (targetMinion || def.type === 'MINION') {
        candidates.push({
          type: 'PLAY_CARD',
          playerId: 'ai',
          instanceId: cardInfo.instance.instanceId,
          target: targetMinion ? { kind: 'MINION', instanceId: targetMinion.instanceId } : undefined,
        });
      }
      continue;
    }

    if (def.type === 'MINION' && def.keywords.includes('CHARGE')) {
      candidates.push({
        type: 'PLAY_CARD',
        playerId: 'ai',
        instanceId: cardInfo.instance.instanceId,
      });
      continue;
    }

    if (def.effects.some((e) => e.type === 'AOE_ALL_ENEMIES')) {
      candidates.push({
        type: 'PLAY_CARD',
        playerId: 'ai',
        instanceId: cardInfo.instance.instanceId,
      });
      continue;
    }

    if (hasTaunt && def.effects.some((e) => e.type === 'AOE_ENEMY_MINIONS')) {
      candidates.push({
        type: 'PLAY_CARD',
        playerId: 'ai',
        instanceId: cardInfo.instance.instanceId,
      });
      continue;
    }

    if (def.effects.some((e) => e.type === 'DAMAGE')) {
      const validTargets = getValidTargetsForCard(state, 'ai', cardInfo.instance.instanceId);
      if (validTargets.some((t) => t.kind === 'HERO' && t.playerId === 'player')) {
        candidates.push({
          type: 'PLAY_CARD',
          playerId: 'ai',
          instanceId: cardInfo.instance.instanceId,
          target: { kind: 'HERO', playerId: 'player' },
        });
      }
      if (hasTaunt) {
        for (const taunt of enemyTaunts) {
          candidates.push({
            type: 'PLAY_CARD',
            playerId: 'ai',
            instanceId: cardInfo.instance.instanceId,
            target: { kind: 'MINION', instanceId: taunt.instanceId },
          });
        }
      }
    }
  }

  for (const attacker of readyAttackers) {
    const validTargets = getValidAttackTargets(state, attacker.instanceId);
    for (const target of validTargets) {
      candidates.push({
        type: 'ATTACK',
        playerId: 'ai',
        attackerInstanceId: attacker.instanceId,
        target,
      });
    }
  }

  if (hpDef.effectType === 'DAMAGE' && canUseHeroPower(state, 'ai').valid) {
    const validHpTargets = getValidTargetsForHeroPower(state, 'ai');
    if (validHpTargets.some((t) => t.kind === 'HERO' && t.playerId === 'player')) {
      candidates.push({
        type: 'USE_HERO_POWER',
        playerId: 'ai',
        target: { kind: 'HERO', playerId: 'player' },
      });
    }
    if (hasTaunt) {
      for (const taunt of enemyTaunts) {
        candidates.push({
          type: 'USE_HERO_POWER',
          playerId: 'ai',
          target: { kind: 'MINION', instanceId: taunt.instanceId },
        });
      }
    }
  }

  return candidates;
}

function findLethalAction(state: GameState): GameAction | null {
  const enemyEffectiveHp = state.players.player.hero.hp + state.players.player.hero.armor;
  if (enemyEffectiveHp <= 0) return null;
  if (estimateMaxImmediateDamage(state) < enemyEffectiveHp) {
    return null;
  }

  const visited = new Set<string>();
  let nodesVisited = 0;
  const MAX_NODES = 220;

  function dfs(current: GameState): GameAction | null {
    if (nodesVisited >= MAX_NODES) return null;
    nodesVisited += 1;

    const fp = fingerprintState(current);
    if (visited.has(fp)) return null;
    visited.add(fp);

    const actions = generateOffensiveCandidates(current);
    for (const action of actions) {
      const next = dispatchAction(current, action).state;
      if (next.phase === 'GAME_OVER' && next.winner === 'AI_WIN') {
        return action;
      }
      if (next.phase === 'PLAYING' && dfs(next) !== null) {
        return action;
      }
    }
    return null;
  }

  return dfs(state);
}

function scoreCardPlayHard(state: GameState, cardInfo: PlayableCardInfo): number {
  const ai = state.players.ai;
  const enemy = state.players.player;
  const def = cardInfo.def;
  const enemyBoardAttack = enemy.board.reduce((sum, m) => sum + m.attack, 0);
  const aiBoardCount = ai.board.length;
  const effectiveAiHp = ai.hero.hp + ai.hero.armor;

  // AoE & Legendaries
  if (def.id === 'arcane_tempest') {
    const kills = enemy.board.filter((m) => m.health <= 2).length;
    const hits = enemy.board.length;
    if (kills === 0 && hits < 2) return -10;
    return kills * 9 + hits * 4;
  }

  if (def.id === 'flame_wave') {
    const kills = enemy.board.filter((m) => m.health <= 4).length;
    const hits = enemy.board.length;
    if (kills === 0 && hits < 2) return -10;
    return kills * 10 + hits * 4.5;
  }

  if (def.id === 'inferno_dragon') {
    const kills = enemy.board.filter((m) => m.health <= 3).length;
    return 24 + kills * 5 + enemy.board.length * 2;
  }

  if (def.id === 'archmage_solaris') {
    const kills = enemy.board.filter((m) => m.health <= 4).length;
    return 26 + kills * 6 + enemy.board.length * 2.5;
  }

  if (def.id === 'iron_colossus') {
    return 24 + aiBoardCount * 5 + (effectiveAiHp <= 20 ? 6 : 2);
  }

  if (def.id === 'seraphina_dawn') {
    const kills = enemy.board.filter((m) => m.health <= 3).length;
    const healNeed = ai.hero.hp <= 22 ? 8 : 2;
    return 22 + kills * 4.5 + enemy.board.length * 2 + healNeed;
  }

  // Warrior armor & removal
  if (def.id === 'iron_bulwark') {
    const drawValue = ai.deck.length > 0 && ai.hand.length < MAX_HAND_SIZE ? 5 : 0;
    const armorUrgency = effectiveAiHp <= 18 ? 10 : 5;
    return armorUrgency + drawValue;
  }

  if (def.id === 'warlord_strike') {
    const bestKill = enemy.board
      .filter((m) => m.health <= 3)
      .sort((a, b) => getEnemyMinionThreatScore(b) - getEnemyMinionThreatScore(a))[0];
    if (bestKill) {
      return getEnemyMinionThreatScore(bestKill) * 2 + 6;
    }
    const topThreat = [...enemy.board].sort(
      (a, b) => getEnemyMinionThreatScore(b) - getEnemyMinionThreatScore(a),
    )[0];
    return topThreat ? getEnemyMinionThreatScore(topThreat) + 3 : -10;
  }

  // Buff spells
  if (def.id === 'war_banner') {
    if (aiBoardCount === 0) return -20;
    const readyCount = getReadyAttackers(state, 'ai').length;
    return aiBoardCount * 5 + readyCount * 3;
  }

  if (def.id === 'divine_blessing') {
    if (aiBoardCount === 0) return -20;
    const readyCount = getReadyAttackers(state, 'ai').length;
    return 11 + (readyCount > 0 ? 4 : 0);
  }

  // Card draw early when hand won't overdraw
  if (def.id === 'arcane_intellect') {
    if (ai.deck.length === 0 || ai.hand.length >= MAX_HAND_SIZE - 1) return -20;
    const emergency = enemyBoardAttack >= effectiveAiHp;
    return emergency ? 4 : 15;
  }

  // Heal
  if (def.id === 'holy_restoration') {
    if (ai.hero.hp >= ai.hero.maxHp - 1) return -20;
    const urgency = ai.hero.hp <= 18 ? 16 : ai.hero.hp <= 24 ? 8 : -5;
    return urgency + (ai.hand.length < MAX_HAND_SIZE ? 3 : 0);
  }

  // Targeted burn spells
  if (def.id === 'arcane_spark' || def.id === 'frost_bolt' || def.id === 'fireball') {
    const dmgEffect = def.effects.find((e) => e.type === 'DAMAGE');
    const dmg = dmgEffect && dmgEffect.type === 'DAMAGE' ? dmgEffect.amount : 0;
    const bestKill = enemy.board
      .filter((m) => m.health <= dmg)
      .sort((a, b) => getEnemyMinionThreatScore(b) - getEnemyMinionThreatScore(a))[0];

    if (bestKill) {
      const overkillPenalty = Math.max(0, dmg - bestKill.health) * 2.5;
      const tauntBonus = bestKill.keywords.includes('TAUNT') ? 5 : 0;
      return getEnemyMinionThreatScore(bestKill) * 2 + tauntBonus - overkillPenalty + 4;
    }

    if (enemy.hero.hp + enemy.hero.armor <= 12) return dmg * 3 + 4;
    if (ai.maxMana >= 7 && ai.hand.length >= 4) return dmg * 1.5;
    return -2;
  }

  // Minions
  if (def.type === 'MINION') {
    let score = (def.attack ?? 0) * 2.2 + (def.health ?? 0) * 1.8 + def.cost * 1.5;

    if (def.keywords.includes('TAUNT')) {
      score += enemyBoardAttack >= 5 || effectiveAiHp <= 18 ? 7 : 3;
    }

    if (def.id === 'pack_leader') score += 3.5;
    if (def.id === 'tavern_captain') score += 5.5;
    if (def.id === 'shield_maiden') score += effectiveAiHp <= 20 ? 6.5 : 3.5;
    if (def.id === 'archmage_scholar') {
      score += ai.hand.length <= MAX_HAND_SIZE - 2 && ai.deck.length >= 2 ? 7 : 1;
    }
    if (def.id === 'sun_guardian') {
      score += ai.hero.hp <= 20 ? 8 : 3;
    }
    if (def.id === 'village_healer') {
      score += ai.hero.hp <= 22 ? 4 : 0.5;
    }
    if (def.id === 'radiant_cleric') {
      const hasHealNeed = selectBestFriendlyHealTarget(state, 2) !== undefined;
      score += hasHealNeed ? 5 : 1.5;
    }
    if (def.id === 'battle_smith') {
      score += aiBoardCount > 0 ? 6 : 0;
    }
    if (def.id === 'flame_archer' || def.id === 'pyro_apprentice') {
      const hasPingKill = enemy.board.some((m) => m.health === 1);
      score += hasPingKill ? 8 : 2.5;
    }

    return score;
  }

  return def.cost;
}

function pickHardTargetForCard(
  state: GameState,
  cardInfo: PlayableCardInfo,
): TargetRef | undefined {
  if (!cardInfo.requiresTarget) return undefined;

  const validTargets = getValidTargetsForCard(state, 'ai', cardInfo.instance.instanceId);
  if (validTargets.length === 0) return undefined;

  const ai = state.players.ai;
  const enemy = state.players.player;

  if (cardInfo.def.targetRequirement === 'FRIENDLY_MINION') {
    const readyMinions = getReadyAttackers(state, 'ai');
    const atkBuff =
      cardInfo.def.effects.find((e) => e.type === 'BUFF_MINION')?.attack ?? 1;
    const hpBuff =
      cardInfo.def.effects.find((e) => e.type === 'BUFF_MINION')?.health ?? 1;

    for (const friendly of readyMinions) {
      const canTradeBetter = enemy.board.some(
        (e) =>
          e.health === friendly.attack + atkBuff ||
          (e.health <= friendly.attack + atkBuff &&
            friendly.health + hpBuff > e.attack &&
            friendly.health <= e.attack),
      );
      if (canTradeBetter) {
        return { kind: 'MINION', instanceId: friendly.instanceId };
      }
    }
    const best = selectBestFriendlyBuffTarget(ai.board);
    return best ? { kind: 'MINION', instanceId: best.instanceId } : validTargets[0];
  }

  if (cardInfo.def.effects.some((e) => e.type === 'HEAL_TARGET')) {
    return (
      selectBestFriendlyHealTarget(state, 2) ??
      selectBestFriendlyHealTarget(state, 1) ?? { kind: 'HERO', playerId: 'ai' }
    );
  }

  const dmgEffect = cardInfo.def.effects.find((e) => e.type === 'DAMAGE');
  const dmg = dmgEffect && dmgEffect.type === 'DAMAGE' ? dmgEffect.amount : 1;

  const killable = enemy.board
    .filter((m) => m.health <= dmg)
    .sort((a, b) => {
      const scoreA = getEnemyMinionThreatScore(a) - (dmg - a.health) * 1.5;
      const scoreB = getEnemyMinionThreatScore(b) - (dmg - b.health) * 1.5;
      return scoreB - scoreA;
    })[0];

  if (killable) {
    return { kind: 'MINION', instanceId: killable.instanceId };
  }

  const readyAttackers = getReadyAttackers(state, 'ai');
  const setupTarget = enemy.board
    .filter((m) =>
      readyAttackers.some(
        (att) => m.health > att.attack && m.health - dmg <= att.attack,
      ),
    )
    .sort((a, b) => getEnemyMinionThreatScore(b) - getEnemyMinionThreatScore(a))[0];

  if (setupTarget) {
    return { kind: 'MINION', instanceId: setupTarget.instanceId };
  }

  if (cardInfo.def.targetRequirement === 'ENEMY_MINION') {
    const topThreat = [...enemy.board].sort(
      (a, b) => getEnemyMinionThreatScore(b) - getEnemyMinionThreatScore(a),
    )[0];
    return topThreat ? { kind: 'MINION', instanceId: topThreat.instanceId } : validTargets[0];
  }

  return { kind: 'HERO', playerId: 'player' };
}

function chooseBestHardAttack(state: GameState): GameAction | null {
  const attackers = getReadyAttackers(state, 'ai');
  if (attackers.length === 0) return null;

  const enemy = state.players.player;
  const ai = state.players.ai;
  const enemyTaunts = enemy.board.filter((m) => m.keywords.includes('TAUNT'));

  // Case 1: Must clear Taunt minions
  if (enemyTaunts.length > 0) {
    let bestAction: GameAction | null = null;
    let bestScore = -Infinity;

    for (const attacker of attackers) {
      const validTargets = getValidAttackTargets(state, attacker.instanceId);
      for (const target of validTargets) {
        if (target.kind !== 'MINION') continue;
        const defender = enemy.board.find((m) => m.instanceId === target.instanceId);
        if (!defender) continue;

        const killsDefender = attacker.attack >= defender.health;
        const attackerSurvives = attacker.health > defender.attack;
        let score = 0;

        if (killsDefender && attackerSurvives) {
          score = 100 + defender.attack * 3 - attacker.attack;
        } else if (killsDefender) {
          score = 50 + getEnemyMinionThreatScore(defender) - (attacker.attack + attacker.health);
        } else {
          score = (attackerSurvives ? 25 : 5) + Math.min(attacker.attack, defender.health) * 2 - attacker.attack;
        }

        if (score > bestScore) {
          bestScore = score;
          bestAction = {
            type: 'ATTACK',
            playerId: 'ai',
            attackerInstanceId: attacker.instanceId,
            target,
          };
        }
      }
    }

    if (bestAction) return bestAction;
  }

  // Case 2: No Taunt — check favorable trades first
  let bestTrade: GameAction | null = null;
  let bestTradeScore = 0;
  const aiUnderPressure =
    ai.hero.hp + ai.hero.armor <= 15 ||
    enemy.board.reduce((s, m) => s + m.attack, 0) >= 8;

  for (const attacker of attackers) {
    for (const defender of enemy.board) {
      const killsDefender = attacker.attack >= defender.health;
      const attackerSurvives = attacker.health > defender.attack;
      if (!killsDefender) continue;

      if (attackerSurvives) {
        const overkill = attacker.attack - defender.health;
        const score = 30 + getEnemyMinionThreatScore(defender) * 2 - overkill * 0.5;
        if (score > bestTradeScore) {
          bestTradeScore = score;
          bestTrade = {
            type: 'ATTACK',
            playerId: 'ai',
            attackerInstanceId: attacker.instanceId,
            target: { kind: 'MINION', instanceId: defender.instanceId },
          };
        }
      } else {
        const defVal = getEnemyMinionThreatScore(defender);
        const attVal = attacker.attack * 2.1 + attacker.health * 0.8;
        if (defVal > attVal + 1.5 || (aiUnderPressure && defender.attack >= 3)) {
          const score = 10 + (defVal - attVal) + (aiUnderPressure ? 6 : 0);
          if (score > bestTradeScore) {
            bestTradeScore = score;
            bestTrade = {
              type: 'ATTACK',
              playerId: 'ai',
              attackerInstanceId: attacker.instanceId,
              target: { kind: 'MINION', instanceId: defender.instanceId },
            };
          }
        }
      }
    }
  }

  if (bestTrade) {
    return bestTrade;
  }

  // Case 3: Push remaining damage to enemy hero
  return {
    type: 'ATTACK',
    playerId: 'ai',
    attackerInstanceId: attackers[0].instanceId,
    target: { kind: 'HERO', playerId: 'player' },
  };
}

function computeHardAiAction(state: GameState): GameAction {
  // 1. Guaranteed Lethal Check
  const lethalAction = findLethalAction(state);
  if (lethalAction) {
    return lethalAction;
  }

  const ai = state.players.ai;

  // 2. Coin check: play The Coin early if +1 mana unlocks a high-value play
  const coinCard = ai.hand.find((c) => c.cardId === 'the_coin');
  if (coinCard && canPlayCard(state, 'ai', coinCard.instanceId).valid && ai.mana < MAX_MANA_CAP) {
    const nextMana = ai.mana + 1;
    const unlocksGoodCard = ai.hand.some((c) => {
      if (c.instanceId === coinCard.instanceId) return false;
      const def = getCardDef(c.cardId);
      return (
        def.cost === nextMana &&
        scoreCardPlayHard(state, { instance: c, def, requiresTarget: false }) >= 8
      );
    });
    if (unlocksGoodCard) {
      return {
        type: 'PLAY_CARD',
        playerId: 'ai',
        instanceId: coinCard.instanceId,
      };
    }
  }

  // 3. Setup Hero Power before attacks (Mage ping 1-HP enemy, Priest heal damaged minion/hero)
  const setupHeroPower = pickClassHeroPowerAction(state, 'hard_setup');
  if (setupHeroPower) {
    return setupHeroPower;
  }

  // 4. Play highest-scoring beneficial card
  const playable = getPlayableCards(state, 'ai').filter(
    (c) => c.def.id !== 'the_coin' && !isSpellPointless(state, 'ai', c.def),
  );

  if (playable.length > 0) {
    const scored = playable
      .map((info) => ({ info, score: scoreCardPlayHard(state, info) }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score);

    if (scored.length > 0) {
      const top = scored[0].info;
      const target = pickHardTargetForCard(state, top);
      return {
        type: 'PLAY_CARD',
        playerId: 'ai',
        instanceId: top.instance.instanceId,
        target,
      };
    }
  }

  // 5. Execute favorable minion trades / Taunt clearing / Face attacks
  const attackAction = chooseBestHardAttack(state);
  if (attackAction) {
    return attackAction;
  }

  // 6. Spend leftover mana on Class Hero Power (Mage fireblast / Warrior Armor Up / Priest Lesser Heal)
  const leftoverHeroPower = pickClassHeroPowerAction(state, 'hard_leftover');
  if (leftoverHeroPower) {
    return leftoverHeroPower;
  }

  return { type: 'END_TURN', playerId: 'ai' };
}

/**
 * Computes the next legal GameAction for the AI during its turn, or null if it is
 * not the AI's PLAYING turn.
 */
export function computeNextAiAction(
  state: GameState,
  difficulty?: AiDifficulty,
): GameAction | null {
  if (state.phase !== 'PLAYING' || state.activePlayer !== 'ai') {
    return null;
  }

  const effectiveDifficulty = difficulty ?? state.aiDifficulty;
  if (effectiveDifficulty === 'hard') {
    return computeHardAiAction(state);
  }
  return computeNormalAiAction(state);
}
