import { findCardDef, getCardDef } from './cardRegistry';
import {
  MAX_HAND_SIZE,
  MAX_MANA_CAP,
  type AiDifficulty,
  type CardDefinition,
  type CardInstance,
  type GameAction,
  type GameState,
  type Keyword,
  type MinionInstance,
  type PlayerId,
  type TargetRef,
} from './types';
import {
  canAttackCreature,
  canBlockAttacker,
  canPlayCard,
  getValidTargetsForCard,
  hasKeyword,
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

function getCreatureValueScore(minion: MinionInstance): number {
  const def = findCardDef(minion.cardId);
  const cost = def?.cost ?? 2;
  let bonus = 0;
  if (hasKeyword(minion, 'FLYING')) bonus += 1.5;
  if (hasKeyword(minion, 'FIRST_STRIKE')) bonus += 1.5;
  if (hasKeyword(minion, 'DEATHTOUCH')) bonus += 2.0;
  if (hasKeyword(minion, 'LIFELINK')) bonus += 1.2;
  if (hasKeyword(minion, 'TRAMPLE')) bonus += 1.0;
  if (hasKeyword(minion, 'VIGILANCE')) bonus += 1.0;
  return minion.attack * 2.1 + minion.health * 0.9 + cost * 0.6 + bonus;
}

function selectBestFriendlyBuffTarget(
  board: readonly MinionInstance[],
  combatIds?: ReadonlySet<string>,
): MinionInstance | undefined {
  if (board.length === 0) return undefined;
  return [...board].sort((a, b) => {
    const inCombatA = combatIds?.has(a.instanceId) ? 5 : 0;
    const inCombatB = combatIds?.has(b.instanceId) ? 5 : 0;
    const flyA = hasKeyword(a, 'FLYING') ? 2 : 0;
    const flyB = hasKeyword(b, 'FLYING') ? 2 : 0;
    const scoreA = inCombatA + flyA + a.attack * 1.4 + a.health;
    const scoreB = inCombatB + flyB + b.attack * 1.4 + b.health;
    return scoreB - scoreA;
  })[0];
}

function isSpellPointlessInMain(state: GameState, def: CardDefinition): boolean {
  const ai = state.players.ai;
  const enemy = state.players.player;

  if (def.id === 'the_coin') {
    if (ai.mana >= MAX_MANA_CAP) return true;
    const nextMana = ai.mana + 1;
    return !ai.hand.some((c) => {
      if (c.cardId === 'the_coin') return false;
      const otherDef = getCardDef(c.cardId);
      return otherDef.cost === nextMana && !isSpellPointlessInMain(state, otherDef);
    });
  }

  for (const effect of def.effects) {
    if (effect.type === 'AOE_ENEMY_MINIONS' && enemy.board.length === 0) return true;
    if (effect.type === 'TAP_ALL_ENEMIES' && enemy.board.every((m) => m.tapped)) return true;
    if (effect.type === 'BUFF_ALL_FRIENDLY' && ai.board.length === 0) return true;
    if (effect.type === 'DRAW_CARDS' && def.type !== 'CREATURE') {
      if (ai.deck.length === 0 || ai.hand.length >= MAX_HAND_SIZE) return true;
    }
    if (effect.type === 'TAP_MINION' && def.type !== 'CREATURE') {
      if (enemy.board.every((m) => m.tapped)) return true;
    }
  }

  // Don't bounce or murder our own creatures!
  if (
    def.targetRequirement === 'ANY_MINION' &&
    def.effects.some((e) => e.type === 'BOUNCE_MINION' || e.type === 'DESTROY_MINION') &&
    enemy.board.length === 0
  ) {
    return true;
  }

  // Don't Giant Growth an enemy creature or on empty enemy-less board unless pushing damage
  if (def.id === 'giant_growth' && ai.board.length === 0) {
    return true;
  }

  return false;
}

function pickTargetForMainCard(
  state: GameState,
  cardInfo: PlayableCardInfo,
): TargetRef | undefined {
  if (!cardInfo.requiresTarget) return undefined;

  const validTargets = getValidTargetsForCard(state, 'ai', cardInfo.instance.instanceId);
  if (validTargets.length === 0) return undefined;

  const ai = state.players.ai;
  const enemy = state.players.player;

  if (cardInfo.def.targetRequirement === 'FRIENDLY_MINION') {
    const best = selectBestFriendlyBuffTarget(ai.board);
    return best ? { kind: 'MINION', instanceId: best.instanceId } : validTargets[0];
  }

  // Temp buff with ANY_MINION (e.g., giant_growth)
  if (cardInfo.def.effects.some((e) => e.type === 'TEMP_BUFF_MINION')) {
    const best = selectBestFriendlyBuffTarget(ai.board);
    return best ? { kind: 'MINION', instanceId: best.instanceId } : validTargets[0];
  }

  // Destroy / Bounce enemy minion
  if (cardInfo.def.effects.some((e) => e.type === 'DESTROY_MINION' || e.type === 'BOUNCE_MINION')) {
    const topEnemy = [...enemy.board].sort(
      (a, b) => getCreatureValueScore(b) - getCreatureValueScore(a),
    )[0];
    return topEnemy ? { kind: 'MINION', instanceId: topEnemy.instanceId } : validTargets[0];
  }

  // Tap enemy minion (prefer untapped highest-threat blocker/attacker)
  if (cardInfo.def.effects.some((e) => e.type === 'TAP_MINION')) {
    const untappedEnemy = enemy.board
      .filter((m) => !m.tapped)
      .sort((a, b) => getCreatureValueScore(b) - getCreatureValueScore(a))[0];
    const anyEnemy = [...enemy.board].sort(
      (a, b) => getCreatureValueScore(b) - getCreatureValueScore(a),
    )[0];
    const chosen = untappedEnemy ?? anyEnemy;
    return chosen ? { kind: 'MINION', instanceId: chosen.instanceId } : validTargets[0];
  }

  // Damage / Drain
  const dmgEffect = cardInfo.def.effects.find(
    (e) => e.type === 'DAMAGE' || e.type === 'DRAIN_TARGET',
  );
  const dmg =
    dmgEffect && (dmgEffect.type === 'DAMAGE' || dmgEffect.type === 'DRAIN_TARGET')
      ? dmgEffect.amount
      : 1;

  if (
    cardInfo.def.targetRequirement === 'ANY' &&
    enemy.hero.hp <= dmg
  ) {
    return { kind: 'HERO', playerId: 'player' };
  }

  const killableEnemy = enemy.board
    .filter((m) => m.health <= dmg)
    .sort((a, b) => getCreatureValueScore(b) - getCreatureValueScore(a))[0];

  if (killableEnemy) {
    return { kind: 'MINION', instanceId: killableEnemy.instanceId };
  }

  if (cardInfo.def.targetRequirement === 'ENEMY_MINION') {
    const topThreat = [...enemy.board].sort(
      (a, b) => getCreatureValueScore(b) - getCreatureValueScore(a),
    )[0];
    return topThreat ? { kind: 'MINION', instanceId: topThreat.instanceId } : validTargets[0];
  }

  if (
    cardInfo.def.targetRequirement === 'ANY' ||
    cardInfo.def.targetRequirement === 'ENEMY'
  ) {
    return { kind: 'HERO', playerId: 'player' };
  }

  return validTargets[0];
}

function selectAttackers(state: GameState, difficulty: AiDifficulty): string[] {
  const ai = state.players.ai;
  const enemy = state.players.player;
  const ready = ai.board.filter((m) => canAttackCreature(state, 'ai', m.instanceId).valid);
  if (ready.length === 0) return [];

  const untappedBlockers = enemy.board.filter((m) => !m.tapped);

  // Check unblockable damage for immediate lethal
  let guaranteedUnblockedDmg = 0;
  const unblockableIds: string[] = [];
  for (const att of ready) {
    const canBeBlocked = untappedBlockers.some((blk) => canBlockAttacker(blk, att));
    if (!canBeBlocked) {
      guaranteedUnblockedDmg += att.attack;
      unblockableIds.push(att.instanceId);
    }
  }
  if (guaranteedUnblockedDmg >= enemy.hero.hp) {
    return unblockableIds;
  }

  // Alpha strike if wide enough to guarantee lethal even if enemy blocks biggest attackers
  if (ready.length > untappedBlockers.length) {
    const sortedAttacks = [...ready].map((m) => m.attack).sort((a, b) => b - a);
    const worstCaseUnblocked = sortedAttacks
      .slice(untappedBlockers.length)
      .reduce((s, a) => s + a, 0);
    if (worstCaseUnblocked >= enemy.hero.hp) {
      return ready.map((m) => m.instanceId);
    }
  }

  if (difficulty === 'normal') {
    return ready
      .filter((att) => {
        const legalBlockers = untappedBlockers.filter((b) => canBlockAttacker(b, att));
        if (legalBlockers.length === 0) return true;
        if (hasKeyword(att, 'VIGILANCE')) return true;
        // Attack if no single blocker kills us for free
        return !legalBlockers.some(
          (b) => b.attack >= att.health && att.attack < b.health && !hasKeyword(att, 'DEATHTOUCH'),
        );
      })
      .map((m) => m.instanceId);
  }

  // Hard AI attacker evaluation
  const chosen: string[] = [];
  for (const att of ready) {
    const legalBlockers = untappedBlockers.filter((b) => canBlockAttacker(b, att));
    if (legalBlockers.length === 0) {
      chosen.push(att.instanceId);
      continue;
    }

    const attFs = hasKeyword(att, 'FIRST_STRIKE');
    const attDt = hasKeyword(att, 'DEATHTOUCH');
    const attVig = hasKeyword(att, 'VIGILANCE');

    let badBlockExists = false;
    for (const blk of legalBlockers) {
      const blkFs = hasKeyword(blk, 'FIRST_STRIKE');
      const blkDt = hasKeyword(blk, 'DEATHTOUCH');

      // Does att kill blk in First Strike before blk strikes back?
      if (attFs && !blkFs && (attDt || att.attack >= blk.health)) {
        continue;
      }

      // Does blk kill att before att strikes?
      if (blkFs && !attFs && (blkDt || blk.attack >= att.health)) {
        badBlockExists = true;
        break;
      }

      const blkKillsAtt = blkDt || blk.attack >= att.health;
      const attKillsBlk = attDt || att.attack >= blk.health;

      if (blkKillsAtt && !attKillsBlk) {
        badBlockExists = true;
        break;
      }

      if (blkKillsAtt && attKillsBlk) {
        // Mutual trade: avoid if our creature is noticeably more valuable unless we're ahead/wide
        if (getCreatureValueScore(att) > getCreatureValueScore(blk) + 2 && !attVig) {
          badBlockExists = true;
          break;
        }
      }
    }

    if (!badBlockExists || (ready.length >= untappedBlockers.length + 2 && att.attack >= 2)) {
      chosen.push(att.instanceId);
    }
  }

  return chosen;
}

function selectBlockers(state: GameState, difficulty: AiDifficulty): Record<string, string[]> {
  const assignments: Record<string, string[]> = {};
  if (!state.combat) return assignments;

  const ai = state.players.ai;
  const enemy = state.players.player;
  const attackers = state.combat.attackers
    .map((id) => enemy.board.find((m) => m.instanceId === id))
    .filter((m): m is MinionInstance => m !== undefined);

  for (const att of attackers) {
    assignments[att.instanceId] = [];
  }

  const availableBlockers = ai.board.filter((m) => !m.tapped);
  if (availableBlockers.length === 0 || attackers.length === 0) {
    return assignments;
  }

  const usedBlockers = new Set<string>();
  const blockedAttackers = new Set<string>();

  // Sort attackers by priority: Flying/Trample/Lifelink/high attack first
  const sortedAttackers = [...attackers].sort((a, b) => {
    const scoreA =
      a.attack * 2 +
      (hasKeyword(a, 'TRAMPLE') ? 3 : 0) +
      (hasKeyword(a, 'LIFELINK') ? 2 : 0) +
      (hasKeyword(a, 'FLYING') ? 1 : 0);
    const scoreB =
      b.attack * 2 +
      (hasKeyword(b, 'TRAMPLE') ? 3 : 0) +
      (hasKeyword(b, 'LIFELINK') ? 2 : 0) +
      (hasKeyword(b, 'FLYING') ? 1 : 0);
    return scoreB - scoreA;
  });

  // Pass 1: Profitable 1-on-1 kills / Deathtouch trades / safe stalls
  for (const att of sortedAttackers) {
    const attFs = hasKeyword(att, 'FIRST_STRIKE');
    const attDt = hasKeyword(att, 'DEATHTOUCH');

    let bestBlk: MinionInstance | null = null;
    let bestScore = 0;

    for (const blk of availableBlockers) {
      if (usedBlockers.has(blk.instanceId)) continue;
      if (!canBlockAttacker(blk, att)) continue;

      const blkFs = hasKeyword(blk, 'FIRST_STRIKE');
      const blkDt = hasKeyword(blk, 'DEATHTOUCH');

      const blkKillsFirst = blkFs && !attFs && (blkDt || blk.attack >= att.health);
      const attKillsFirst = attFs && !blkFs && (attDt || att.attack >= blk.health);
      const blkKillsAtt = !attKillsFirst && (blkDt || blk.attack >= att.health);
      const attKillsBlk = !blkKillsFirst && (attDt || att.attack >= blk.health);

      let score = 0;
      if (blkKillsAtt && !attKillsBlk) {
        // Free kill!
        score = 100 + getCreatureValueScore(att) * 2 - blk.attack;
      } else if (blkKillsAtt && attKillsBlk) {
        // Trade: great if Deathtouch or trading up
        const valDiff = getCreatureValueScore(att) - getCreatureValueScore(blk);
        if (valDiff >= 0 || (blkDt && att.attack >= 3)) {
          score = 50 + valDiff * 3;
        }
      } else if (!attKillsBlk && !hasKeyword(att, 'TRAMPLE') && att.attack >= 2) {
        // Safe stall block
        score = 20 + att.attack;
      }

      if (score > bestScore) {
        bestScore = score;
        bestBlk = blk;
      }
    }

    if (bestBlk) {
      assignments[att.instanceId].push(bestBlk.instanceId);
      usedBlockers.add(bestBlk.instanceId);
      blockedAttackers.add(att.instanceId);
    }
  }

  // Pass 2 (Hard AI): 2-creature Multi-Block to bring down huge threats
  if (difficulty === 'hard') {
    for (const att of sortedAttackers) {
      if (blockedAttackers.has(att.instanceId)) continue;
      if (att.attack < 4 && !hasKeyword(att, 'LIFELINK')) continue;

      const candidates = availableBlockers
        .filter((b) => !usedBlockers.has(b.instanceId) && canBlockAttacker(b, att))
        .sort((a, b) => a.attack - b.attack);

      if (candidates.length < 2) continue;

      for (let i = 0; i < candidates.length; i++) {
        let foundPair = false;
        for (let j = i + 1; j < candidates.length; j++) {
          const b1 = candidates[i];
          const b2 = candidates[j];
          const attFs = hasKeyword(att, 'FIRST_STRIKE');
          const attDt = hasKeyword(att, 'DEATHTOUCH');
          const b1Fs = hasKeyword(b1, 'FIRST_STRIKE');
          const b2Fs = hasKeyword(b2, 'FIRST_STRIKE');

          const attFsRem = attFs ? Math.max(0, att.attack - (attDt ? 1 : b1.health)) : 0;
          const b1DiesInFs = attFs && att.attack > 0 && (attDt || att.attack >= b1.health);
          const b2DiesInFs = attFs && attFsRem > 0 && (attDt || attFsRem >= b2.health);

          const b1Strikes = b1Fs || !b1DiesInFs;
          const b2Strikes = b2Fs || !b2DiesInFs;
          const b1LethalDt = b1Strikes && b1.attack > 0 && hasKeyword(b1, 'DEATHTOUCH');
          const b2LethalDt = b2Strikes && b2.attack > 0 && hasKeyword(b2, 'DEATHTOUCH');
          const combinedDmg = (b1Strikes ? b1.attack : 0) + (b2Strikes ? b2.attack : 0);

          if (b1LethalDt || b2LethalDt || combinedDmg >= att.health) {
            const attVal = getCreatureValueScore(att);
            const sacVal = getCreatureValueScore(b1);
            if (attVal >= sacVal) {
              assignments[att.instanceId].push(b1.instanceId, b2.instanceId);
              usedBlockers.add(b1.instanceId);
              usedBlockers.add(b2.instanceId);
              blockedAttackers.add(att.instanceId);
              foundPair = true;
              break;
            }
          }
        }
        if (foundPair) break;
      }
    }
  }

  // Pass 3: Prevent lethal damage by chump blocking remaining unblocked attackers
  const calcRemainingDamage = (): number => {
    let total = 0;
    for (const att of attackers) {
      const assignedIds = assignments[att.instanceId] ?? [];
      if (assignedIds.length === 0) {
        total += att.attack;
      } else if (hasKeyword(att, 'TRAMPLE')) {
        const totalBlkHp = assignedIds
          .map((id) => availableBlockers.find((b) => b.instanceId === id)?.health ?? 0)
          .reduce((s, h) => s + h, 0);
        const lethalNeeded = hasKeyword(att, 'DEATHTOUCH') ? assignedIds.length : totalBlkHp;
        total += Math.max(0, att.attack - lethalNeeded);
      }
    }
    return total;
  };

  while (calcRemainingDamage() >= ai.hero.hp) {
    const unblocked = sortedAttackers.filter((a) => !blockedAttackers.has(a.instanceId));
    if (unblocked.length === 0) break;

    let assignedAny = false;
    for (const att of unblocked) {
      const chump = availableBlockers
        .filter((b) => !usedBlockers.has(b.instanceId) && canBlockAttacker(b, att))
        .sort((a, b) => getCreatureValueScore(a) - getCreatureValueScore(b))[0];
      if (chump) {
        assignments[att.instanceId].push(chump.instanceId);
        usedBlockers.add(chump.instanceId);
        blockedAttackers.add(att.instanceId);
        assignedAny = true;
        break;
      }
    }
    if (!assignedAny) break;
  }

  return assignments;
}

function shouldCastBuffTrick(
  myCreature: MinionInstance,
  enemyCreature: MinionInstance,
  effect: { attack: number; health: number; grantKeywords?: Keyword[] },
): boolean {
  const myFs = hasKeyword(myCreature, 'FIRST_STRIKE');
  const myDt = hasKeyword(myCreature, 'DEATHTOUCH');
  const enemyFs = hasKeyword(enemyCreature, 'FIRST_STRIKE');
  const enemyDt = hasKeyword(enemyCreature, 'DEATHTOUCH');
  const grantsFs = effect.grantKeywords?.includes('FIRST_STRIKE') ?? false;

  const myKillsFirst =
    myFs && !enemyFs && ((myDt && myCreature.attack > 0) || myCreature.attack >= enemyCreature.health);
  const enemyKillsFirst =
    enemyFs && !myFs && ((enemyDt && enemyCreature.attack > 0) || enemyCreature.attack >= myCreature.health);
  const currentlyDies =
    !myKillsFirst && ((enemyDt && enemyCreature.attack > 0) || enemyCreature.attack >= myCreature.health);
  const currentlyKills =
    !enemyKillsFirst && ((myDt && myCreature.attack > 0) || myCreature.attack >= enemyCreature.health);

  const buffedAtk = myCreature.attack + effect.attack;
  const buffedHp = myCreature.health + effect.health;
  const buffedMyFs = grantsFs || myFs;

  const buffedMyKillsFirst =
    buffedMyFs && !enemyFs && ((myDt && buffedAtk > 0) || buffedAtk >= enemyCreature.health);
  const buffedEnemyKillsFirst =
    enemyFs && !buffedMyFs && ((enemyDt && enemyCreature.attack > 0) || enemyCreature.attack >= buffedHp);

  const nowSurvives =
    buffedMyKillsFirst || !((enemyDt && enemyCreature.attack > 0) || enemyCreature.attack >= buffedHp);
  const nowKills =
    !buffedEnemyKillsFirst && ((myDt && buffedAtk > 0) || buffedAtk >= enemyCreature.health);

  return (currentlyDies && nowSurvives) || (!currentlyKills && nowKills && nowSurvives);
}

function computeCombatTrickAction(state: GameState): GameAction {
  if (!state.combat) {
    return { type: 'PASS_COMBAT_TRICKS', playerId: 'ai' };
  }

  const ai = state.players.ai;
  const enemy = state.players.player;
  const combat = state.combat;
  const isAiAttacking = combat.attackingPlayer === 'ai';
  const playableInstants = getPlayableCards(state, 'ai').filter(
    (c) => c.def.type === 'INSTANT',
  );

  if (playableInstants.length === 0) {
    return { type: 'PASS_COMBAT_TRICKS', playerId: 'ai' };
  }

  // 1. Immediate lethal burn spell
  for (const card of playableInstants) {
    const dmgEffect = card.def.effects.find(
      (e) => e.type === 'DAMAGE' || e.type === 'DRAIN_TARGET',
    );
    if (
      dmgEffect &&
      (dmgEffect.type === 'DAMAGE' || dmgEffect.type === 'DRAIN_TARGET') &&
      card.def.targetRequirement === 'ANY' &&
      enemy.hero.hp <= dmgEffect.amount
    ) {
      return {
        type: 'PLAY_CARD',
        playerId: 'ai',
        instanceId: card.instance.instanceId,
        target: { kind: 'HERO', playerId: 'player' },
      };
    }
  }

  // 2. Buff tricks (giant_growth / valiant_stance) on blocked attackers or blocking defenders
  const buffTricks = playableInstants.filter((c) =>
    c.def.effects.some((e) => e.type === 'TEMP_BUFF_MINION'),
  );
  for (const trick of buffTricks) {
    const effect = trick.def.effects.find((e) => e.type === 'TEMP_BUFF_MINION');
    if (!effect || effect.type !== 'TEMP_BUFF_MINION') continue;

    for (const attId of combat.attackers) {
      const blkIds = combat.blockers[attId] ?? [];
      if (blkIds.length === 0) continue;

      if (isAiAttacking) {
        const aiAtt = ai.board.find((m) => m.instanceId === attId);
        const enemyBlk = enemy.board.find((m) => m.instanceId === blkIds[0]);
        if (!aiAtt || !enemyBlk) continue;

        if (shouldCastBuffTrick(aiAtt, enemyBlk, effect)) {
          return {
            type: 'PLAY_CARD',
            playerId: 'ai',
            instanceId: trick.instance.instanceId,
            target: { kind: 'MINION', instanceId: aiAtt.instanceId },
          };
        }
      } else {
        const enemyAtt = enemy.board.find((m) => m.instanceId === attId);
        const aiBlk = ai.board.find((m) => m.instanceId === blkIds[0]);
        if (!enemyAtt || !aiBlk) continue;

        if (shouldCastBuffTrick(aiBlk, enemyAtt, effect)) {
          return {
            type: 'PLAY_CARD',
            playerId: 'ai',
            instanceId: trick.instance.instanceId,
            target: { kind: 'MINION', instanceId: aiBlk.instanceId },
          };
        }
      }
    }
  }

  // 3. Removal Instants during combat (murder_blade / unsummon_wave / lightning_bolt / soul_drain)
  const combatEnemyMinions = isAiAttacking
    ? Object.values(combat.blockers)
        .flat()
        .map((id) => enemy.board.find((m) => m.instanceId === id))
        .filter((m): m is MinionInstance => m !== undefined)
    : combat.attackers
        .map((id) => enemy.board.find((m) => m.instanceId === id))
        .filter((m): m is MinionInstance => m !== undefined);

  if (combatEnemyMinions.length > 0) {
    const doesAttackerDieToBlocker = (att: MinionInstance, blk: MinionInstance): boolean => {
      const attKillsBlkFirst =
        hasKeyword(att, 'FIRST_STRIKE') &&
        !hasKeyword(blk, 'FIRST_STRIKE') &&
        ((hasKeyword(att, 'DEATHTOUCH') && att.attack > 0) || att.attack >= blk.health);
      if (attKillsBlkFirst) return false;
      return (hasKeyword(blk, 'DEATHTOUCH') && blk.attack > 0) || blk.attack >= att.health;
    };

    const removalTargets = isAiAttacking
      ? combatEnemyMinions.filter((blk) => {
          if (hasKeyword(blk, 'LIFELINK')) return true;
          const blockedAtt = combat.attackers
            .filter((attId) => (combat.blockers[attId] ?? []).includes(blk.instanceId))
            .map((attId) => ai.board.find((m) => m.instanceId === attId))
            .find((m): m is MinionInstance => m !== undefined);
          return (
            blockedAtt !== undefined &&
            (hasKeyword(blockedAtt, 'TRAMPLE') || doesAttackerDieToBlocker(blockedAtt, blk))
          );
        })
      : combatEnemyMinions;

    const topRemovalTarget = [...removalTargets].sort(
      (a, b) => getCreatureValueScore(b) - getCreatureValueScore(a),
    )[0];

    for (const card of playableInstants) {
      if (
        topRemovalTarget &&
        card.def.effects.some((e) => e.type === 'DESTROY_MINION' || e.type === 'BOUNCE_MINION')
      ) {
        return {
          type: 'PLAY_CARD',
          playerId: 'ai',
          instanceId: card.instance.instanceId,
          target: { kind: 'MINION', instanceId: topRemovalTarget.instanceId },
        };
      }

      const dmgEffect = card.def.effects.find(
        (e) => e.type === 'DAMAGE' || e.type === 'DRAIN_TARGET',
      );
      if (
        dmgEffect &&
        (dmgEffect.type === 'DAMAGE' || dmgEffect.type === 'DRAIN_TARGET')
      ) {
        const killable = combatEnemyMinions.find((m) => m.health <= dmgEffect.amount);
        if (killable) {
          return {
            type: 'PLAY_CARD',
            playerId: 'ai',
            instanceId: card.instance.instanceId,
            target: { kind: 'MINION', instanceId: killable.instanceId },
          };
        }
      }
    }
  }

  return { type: 'PASS_COMBAT_TRICKS', playerId: 'ai' };
}

function scoreMainPhaseCard(
  state: GameState,
  cardInfo: PlayableCardInfo,
  step: 'MAIN_1' | 'MAIN_2',
  difficulty: AiDifficulty,
  willEnterCombat: boolean,
): number {
  const def = cardInfo.def;
  const ai = state.players.ai;
  const enemy = state.players.player;

  if (isSpellPointlessInMain(state, def)) {
    return -10;
  }

  // In Hard AI MAIN_1 before combat, save non-setup Instants & vanilla creatures for tricks/MAIN_2
  if (difficulty === 'hard' && step === 'MAIN_1' && willEnterCombat) {
    if (def.type === 'INSTANT') {
      // Only cast frost_bind in MAIN_1 if tapping a blocker opens good attacks
      if (def.id === 'frost_bind' && enemy.board.some((m) => !m.tapped)) {
        return 12;
      }
      return -1;
    }
    if (
      def.type === 'CREATURE' &&
      !def.keywords.includes('HASTE') &&
      !def.keywords.includes('ETB')
    ) {
      return -1;
    }
  }

  if (def.id === 'the_coin') {
    return 18;
  }

  if (def.id === 'flame_sweep') {
    const kills = enemy.board.filter((m) => m.health <= 2).length;
    return kills * 8 + enemy.board.length * 3.5;
  }

  if (def.id === 'inferno_hellkite') {
    const kills = enemy.board.filter((m) => m.health <= 3).length;
    return 30 + kills * 5 + enemy.board.length * 2;
  }

  if (def.id === 'archangel_aurelia') {
    return 28 + ai.board.length * 4;
  }

  if (def.id === 'leviathan_tempest') {
    const untapped = enemy.board.filter((m) => !m.tapped).length;
    return 24 + untapped * 4;
  }

  if (def.id === 'dreadlord_malakor') {
    return 25 + (enemy.board.length > 0 ? 10 : 0);
  }

  if (def.id === 'worldspine_behemoth') {
    return 27 + ai.board.length * 3;
  }

  if (def.type === 'CREATURE') {
    let score = (def.attack ?? 0) * 2 + (def.health ?? 0) * 1.6 + def.cost * 1.5;
    if (def.keywords.includes('HASTE')) score += 4;
    if (def.keywords.includes('ETB')) score += 3;
    if (def.keywords.includes('FLYING')) score += 2.5;
    return score;
  }

  if (def.type === 'SORCERY') {
    if (def.id === 'radiant_smite') {
      const kill = enemy.board.some((m) => m.health <= 4);
      return kill ? 15 : 4;
    }
    return def.cost * 3;
  }

  // Remaining Instants in MAIN_2 (or MAIN_1 when not entering combat)
  if (def.id === 'lightning_bolt' || def.id === 'soul_drain') {
    const dmg = def.id === 'lightning_bolt' ? 3 : 2;
    if (enemy.hero.hp <= dmg || enemy.board.some((m) => m.health <= dmg)) {
      return 14;
    }
    return step === 'MAIN_2' && ai.mana <= 2 ? 7 : -1;
  }

  if (def.id === 'frost_bind' && enemy.board.some((m) => !m.tapped)) {
    return 10;
  }

  if ((def.id === 'murder_blade' || def.id === 'unsummon_wave') && enemy.board.length > 0) {
    return 11;
  }

  return -1;
}

/**
 * Computes the next legal GameAction for the AI whenever the AI has turn or combat priority,
 * or null if it is currently the human player's decision.
 */
export function computeNextAiAction(
  state: GameState,
  difficulty?: AiDifficulty,
): GameAction | null {
  if (state.phase !== 'PLAYING') {
    return null;
  }

  const effectiveDifficulty = difficulty ?? state.aiDifficulty;

  // Check if AI has priority in combat steps (can happen on Player's turn too!)
  if (state.turnStep === 'DECLARE_BLOCKERS' && state.combat?.defendingPlayer === 'ai') {
    const assignments = selectBlockers(state, effectiveDifficulty);
    return {
      type: 'CONFIRM_BLOCKERS',
      playerId: 'ai',
      assignments,
    };
  }

  if (state.turnStep === 'COMBAT_TRICKS' && state.combat?.priorityPlayer === 'ai') {
    return computeCombatTrickAction(state);
  }

  if (state.activePlayer !== 'ai') {
    return null;
  }

  if (state.turnStep === 'DECLARE_ATTACKERS') {
    const attackerInstanceIds = selectAttackers(state, effectiveDifficulty);
    return {
      type: 'CONFIRM_ATTACKERS',
      playerId: 'ai',
      attackerInstanceIds,
    };
  }

  if (state.turnStep === 'MAIN_1' || state.turnStep === 'MAIN_2') {
    const step = state.turnStep;
    const willEnterCombat =
      step === 'MAIN_1' && selectAttackers(state, effectiveDifficulty).length > 0;

    const playable = getPlayableCards(state, 'ai')
      .map((info) => ({
        info,
        score: scoreMainPhaseCard(state, info, step, effectiveDifficulty, willEnterCombat),
      }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score);

    if (playable.length > 0) {
      const chosen = playable[0].info;
      const target = pickTargetForMainCard(state, chosen);
      return {
        type: 'PLAY_CARD',
        playerId: 'ai',
        instanceId: chosen.instance.instanceId,
        target,
      };
    }

    if (step === 'MAIN_1' && selectAttackers(state, effectiveDifficulty).length > 0) {
      return {
        type: 'ENTER_COMBAT',
        playerId: 'ai',
      };
    }

    return {
      type: 'END_TURN',
      playerId: 'ai',
    };
  }

  // Guard fallback if somehow called in an unhandled state
  return null;
}
