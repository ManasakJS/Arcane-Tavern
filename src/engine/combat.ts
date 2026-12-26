import {myrBlocks} from './millionYearCampaign';
import {spendGrayCardTime} from './grayCore';
import {grayV2OnAttack} from './grayV2';
import {gbrRedCombatAllowed} from './redGbr';
import { gainNaturalW7Faith,declareW7Attack,declareCoreWhiteAttack,declareCoreWhiteBlock,settleCoreWhiteAttackSentence } from './effects';
import {FLYING_FISH} from './batchSeventeen';
import {surfaceDive} from './salvage';
import {freezeFromStingray} from './salvage';
import {emberBurnExtra,emberEndCombat} from './redEmber';
import {markMidasRaidKill} from './midasRaid';
import {midasCombatDamageBonus} from './midasSupport';
import { isFrozen } from './types';
import { findCardDef } from './cardRegistry';
import {
  allocEventId,
  applyDamage,
  drainBloodMarks,
  applyStatus,
  buffCreature,
  exileCreature,
  checkHeroDeath,
  checkClockExpiration,
  cloneGameState,
  emitClockUpdated,
  findMinionOnBoard,
  getNightDrainBonus,
  healTarget,
  resolveDeaths,
  resolveEffects,
  setCreatureTapped,
  syncActiveClockPlayer,
} from './effects';
import type { GameEvent } from './events';
import { getBoardMinions, getEffectiveCreatureStats } from './positioning';
import { resolveBleedingOnCombatAction, resolveCombatWear } from './status';
import {
  TURN_GUIDELINE_MS,
  type GameAction,
  type GameState,
  type MinionInstance,
  type PlayerId,
  type StatusKind,
  type TargetRef,
} from './types';
import {
  canAttackCreature,
  canBlockAttacker,
  getOpponentId,
  hasKeyword,
  hasPlayableInstant,
} from './validation';

const ON_DAMAGE_STATUS_KEYS: readonly StatusKind[] = [
  'poison',
  'bleeding',
  'laceration',
  'burn',
  'wet',
  'freeze',
  'sleep',
  'vulnerable',
  'weakened',
  'bloodMark',
];

function hasAnyFirstStrikeInCombat(state: GameState): boolean {
  if (!state.combat) return false;
  const attackerBoard = getBoardMinions(state.players[state.combat.attackingPlayer]);
  const defenderBoard = getBoardMinions(state.players[state.combat.defendingPlayer]);

  for (const attId of state.combat.attackers) {
    const att = attackerBoard.find((m) => m.instanceId === attId);
    if (att && hasKeyword(att, 'FIRST_STRIKE', state)) return true;

    const blockerIds = state.combat.blockers[attId] ?? [];
    for (const blkId of blockerIds) {
      const blk = defenderBoard.find((m) => m.instanceId === blkId);
      if (blk && hasKeyword(blk, 'FIRST_STRIKE', state)) return true;
    }
  }
  return false;
}

export function applyOnDamageStatuses(
  draft: GameState,
  sourcePlayerId: PlayerId,
  sourceMinion: MinionInstance,
  target: TargetRef,
  hpDamageDealt: number,
  events: GameEvent[],
  overflow = false,
): void {
  if (hpDamageDealt <= 0 || sourceMinion.myrSeal) return;
  const def = findCardDef(sourceMinion.cardId);
  const statuses = def?.onDamageStatuses;
  const extraBleed = hasKeyword(sourceMinion, 'INFLICT_BLEED', draft) ? 1 : 0;
  const before=events.length;

  for (const key of ON_DAMAGE_STATUS_KEYS) {
    if (overflow && key === 'bleeding') continue;
    const grantedPoison = key === 'poison' && hasKeyword(sourceMinion,'INFLICT_POISON',draft) ? 1 : 0;
    const recipient = key === 'poison' && def?.poisonOnFlyingDamage && target.kind === 'MINION'
      ? findMinionOnBoard(draft,target.instanceId)?.minion : undefined;
    const flyingPoison = recipient && hasKeyword(recipient,'FLYING',draft) ? def?.poisonOnFlyingDamage ?? 0 : 0;
    const twin = sourceMinion.frostDualEdgeTurn===draft.turnNumber && (key==="wet" || key==="freeze") ? (sourceMinion.frostDualEdgeStacks??1) : 0;
    const amt = Math.max(statuses?.[key] ?? 0, grantedPoison, flyingPoison) + twin + (key === 'bleeding' ? extraBleed : 0);
    if (amt && amt > 0) {
      applyStatus(draft, sourcePlayerId, target, key, amt, events, hpDamageDealt);
    }
  }
  if(!overflow){
    if(sourceMinion.schoolBladeWater)applyStatus(draft,sourcePlayerId,target,'wet',2,events);
    if(sourceMinion.schoolBladeIce)applyStatus(draft,sourcePlayerId,target,'freeze',1,events);
  }
  if(def)emberBurnExtra(draft,sourcePlayerId,def.id,events,before);
}

/**
 * Card-triggered creature clash, matching the existing coordinated-clash rule:
 * snapshot both attacks, exchange creature damage/keywords, then resolve all
 * deaths before the next clash. It is not a new declaration/combat phase and
 * does not consume taps, pass priority, or damage a hero through overflow.
 */
export function resolveEffectClash(draft:GameState,attacker:MinionInstance,defender:MinionInstance,events:GameEvent[]):{defenderKilled:boolean} {
  if(attacker.instanceId===defender.instanceId||attacker.diveState||defender.diveState||
      !findMinionOnBoard(draft,attacker.instanceId)||!findMinionOnBoard(draft,defender.instanceId)||
      getEffectiveCreatureStats(draft,attacker).health<=0||getEffectiveCreatureStats(draft,defender).health<=0)return {defenderKilled:false};
  const a=getEffectiveCreatureStats(draft,attacker).attack;
  const d=getEffectiveCreatureStats(draft,defender).attack;
  const start=events.length;
  const target:TargetRef={kind:'MINION',instanceId:defender.instanceId};
  const self:TargetRef={kind:'MINION',instanceId:attacker.instanceId};
  const struck=applyDamage(draft,attacker.ownerId,attacker.instanceId,attacker.cardId,target,a,events,{piercing:hasKeyword(attacker,'ARMOR_PIERCE',draft)});
  applyOnDamageStatuses(draft,attacker.ownerId,attacker,target,struck,events);
  const retaliation=applyDamage(draft,defender.ownerId,defender.instanceId,defender.cardId,self,d,events,{piercing:hasKeyword(defender,'ARMOR_PIERCE',draft)});
  applyOnDamageStatuses(draft,defender.ownerId,defender,self,retaliation,events);
  resolveDeaths(draft,events);
  checkHeroDeath(draft,events);
  return {defenderKilled:struck>0&&events.slice(start).some(e=>e.type==='MINION_DIED'&&e.instanceId===defender.instanceId)};
}

function applyAttackDamage(
  draft:GameState, owner:PlayerId, source:MinionInstance,
  target:TargetRef, amount:number, events:GameEvent[], piercing:boolean,
  recordRedirectedDamage:(dealt:number)=>void,
): number {
  if (target.kind === 'HERO' && draft.combat) {
    const used = draft.combat.heroRedirectUsedIds ??= [];
    for (const guardian of getBoardMinions(draft.players[target.playerId])) {
      const quota = findCardDef(guardian.cardId)?.interceptHeroAttack ?? 0;
      if (guardian.myrSeal || quota <= 0 || amount <= 0 || used.includes(guardian.instanceId) || getEffectiveCreatureStats(draft,guardian).health <= 0) continue;
      const redirected = Math.min(quota,amount);
      used.push(guardian.instanceId);
      amount -= redirected;
      recordRedirectedDamage(applyDamage(draft,owner,source.instanceId,source.cardId,{kind:'MINION',instanceId:guardian.instanceId},
        redirected,events,{piercing,combatAttack:true}));
    }
  }
  return applyDamage(draft,owner,source.instanceId,source.cardId,target,amount,events,{piercing,combatAttack:true});
}

function resolveStrikeStep(
  draft: GameState,
  step: 'FIRST_STRIKE' | 'REGULAR',
  dealtIds: Set<string>,
  events: GameEvent[],
): void {
  if (!draft.combat || draft.phase === 'GAME_OVER') return;

  const { attackingPlayer, defendingPlayer, attackers, blockers, blockedSnapshot } = draft.combat;
  const attBoard = getBoardMinions(draft.players[attackingPlayer]);
  const defBoard = getBoardMinions(draft.players[defendingPlayer]);

  const strikingAttackers: Array<{
    att: MinionInstance;
    power: number;
    survivingBlockers: MinionInstance[];
    wasBlocked: boolean;
  }> = [];

  const combatAttackCap=Math.min(draft.players.player.combatAttackCap ?? Infinity,draft.players.ai.combatAttackCap ?? Infinity);
  const strikingBlockers: Array<{
    blk: MinionInstance;
    power: number;
    att: MinionInstance;
  }> = [];

  for (const attId of attackers) {
    const att = attBoard.find((m) => m.instanceId === attId);
    if (!att) continue;

    const blkIds = blockers[attId] ?? [];
    const survivingBlockers = blkIds
      .map((id) => defBoard.find((m) => m.instanceId === id))
      .filter((m): m is MinionInstance => m !== undefined && !isFrozen(m.statuses));

    const attStrikesNow =
      !isFrozen(att.statuses) && !dealtIds.has(att.instanceId) &&
      (step === 'REGULAR' || hasKeyword(att, 'FIRST_STRIKE', draft));

    if (attStrikesNow) {
      const effAtt = getEffectiveCreatureStats(draft, att);
      strikingAttackers.push({
        att,
        power: Math.min(effAtt.attack + midasCombatDamageBonus(draft,att),combatAttackCap),
        survivingBlockers,
        wasBlocked: Boolean(blockedSnapshot[attId]),
      });
    }

    for (const blk of survivingBlockers) {
      const blkStrikesNow =
        !dealtIds.has(blk.instanceId) &&
        (step === 'REGULAR' || hasKeyword(blk, 'FIRST_STRIKE', draft));
      if (blkStrikesNow) {
        const effBlk = getEffectiveCreatureStats(draft, blk);
        strikingBlockers.push({ blk, power: Math.min(effBlk.attack + midasCombatDamageBonus(draft,blk),combatAttackCap), att });
      }
    }
  }

  const deathtouchMarked = new Set<string>();
  const lifelinkGain: Record<PlayerId, number> = { player: 0, ai: 0 };

  const healingDamage = new Map<MinionInstance,number>();
  const recordHealing=(source:MinionInstance,dealt:number)=>{
    if (dealt>0 && hasKeyword(source,'HEALING',draft))
      healingDamage.set(source,(healingDamage.get(source)??0)+dealt);
  };

  // 1. Attackers deal combat damage
  for (const { att, power, survivingBlockers, wasBlocked } of strikingAttackers) {
    dealtIds.add(att.instanceId);
    if (power <= 0) continue;

    const hasDeathtouch = hasKeyword(att, 'DEATHTOUCH', draft);
    const hasTrample = hasKeyword(att, 'TRAMPLE', draft);
    const hasLifelink = hasKeyword(att, 'LIFELINK', draft);
    const pierces = hasKeyword(att, 'ARMOR_PIERCE', draft);
    let attackerDealtAnyHpDamage = false;

    if (!wasBlocked) {
      const heroTarget: TargetRef = { kind: 'HERO', playerId: defendingPlayer };
      events.push({
        id: allocEventId(draft),
        type: 'COMBAT_STRIKE',
        step,
        attackerInstanceId: att.instanceId,
        target: heroTarget,
        amount: power,
      });
      const dealt = applyAttackDamage(draft, attackingPlayer, att, heroTarget, power, events, pierces, d=>recordHealing(att,d));
      recordHealing(att,dealt);
      if (dealt > 0) {
        attackerDealtAnyHpDamage = true;
        applyOnDamageStatuses(draft, attackingPlayer, att, heroTarget, dealt, events);
      }
      if (hasLifelink) {
        lifelinkGain[attackingPlayer] += dealt;
      }
    } else if (survivingBlockers.length === 0) {
      if (hasTrample) {
        const heroTarget: TargetRef = { kind: 'HERO', playerId: defendingPlayer };
        events.push({
          id: allocEventId(draft),
          type: 'COMBAT_STRIKE',
          step,
          attackerInstanceId: att.instanceId,
          target: heroTarget,
          amount: power,
          isTrampleOverflow: true,
        });
        const dealt = applyAttackDamage(draft, attackingPlayer, att, heroTarget, power, events, pierces, d=>recordHealing(att,d));
        recordHealing(att,dealt);
        if (dealt > 0) {
          attackerDealtAnyHpDamage = true;
          applyOnDamageStatuses(draft, attackingPlayer, att, heroTarget, dealt, events, true);
        }
        if (hasLifelink) {
          lifelinkGain[attackingPlayer] += dealt;
        }
      }
    } else {
      let remaining = power;
      for (let i = 0; i < survivingBlockers.length; i++) {
        if (remaining <= 0) break;
        const blk = survivingBlockers[i];
        const effBlk = getEffectiveCreatureStats(draft, blk);
        const blockingArmor = pierces ? 0 : effBlk.armor;
        const multiplier = blk.statuses.vulnerable > 0 || blk.statuses.innateVulnerable ? 2 : 1;
        const rawLethalNeeded = effBlk.health <= 0 ? 0 : Math.max(1,
          Math.ceil(((hasDeathtouch ? 1 : effBlk.health) + blockingArmor) / multiplier) - blk.statuses.laceration);
        const isLast = i === survivingBlockers.length - 1;
        const assigned = isLast && !hasTrample ? remaining : Math.min(remaining, rawLethalNeeded);

        if (assigned > 0) {
          const blkTarget: TargetRef = { kind: 'MINION', instanceId: blk.instanceId };
          events.push({
            id: allocEventId(draft),
            type: 'COMBAT_STRIKE',
            step,
            attackerInstanceId: att.instanceId,
            target: blkTarget,
            amount: assigned,
          });
          const reflect=(draft.players[defendingPlayer].whiteReflectionThroughTurn??-1)===draft.turnNumber;
          const recipient:TargetRef=reflect?{kind:'HERO',playerId:defendingPlayer}:blkTarget;
          const dealt = applyDamage(
            draft,
            attackingPlayer,
            att.instanceId,
            att.cardId,
            recipient,
            assigned,
            events,
            { piercing: reflect?false:pierces, combatAttack:true },
          );
          if(reflect && !draft.combat!.whiteReflectedIds?.includes(att.instanceId)) {
            (draft.combat!.whiteReflectedIds??=[]).push(att.instanceId);
            applyDamage(draft,defendingPlayer,blk.instanceId,'dec11-white-039',{kind:'MINION',instanceId:att.instanceId},power,events,{nonCard:true});
          }
          recordHealing(att,dealt);
          if (dealt > 0) {
            attackerDealtAnyHpDamage = true;
            if (hasDeathtouch && !reflect) {
              markMidasRaidKill(draft,attackingPlayer,att.cardId,blk);
              deathtouchMarked.add(blk.instanceId);
            }
            applyOnDamageStatuses(draft, attackingPlayer, att, recipient, dealt, events);
          }
          if (hasLifelink) {
            lifelinkGain[attackingPlayer] += dealt;
          }
          remaining -= assigned;
        }
      }

      if (remaining > 0 && hasTrample) {
        const heroTarget: TargetRef = { kind: 'HERO', playerId: defendingPlayer };
        events.push({
          id: allocEventId(draft),
          type: 'COMBAT_STRIKE',
          step,
          attackerInstanceId: att.instanceId,
          target: heroTarget,
          amount: remaining,
          isTrampleOverflow: true,
        });
        const dealt = applyAttackDamage(draft, attackingPlayer, att, heroTarget, remaining, events, pierces, d=>recordHealing(att,d));
        recordHealing(att,dealt);
        if (dealt > 0) {
          attackerDealtAnyHpDamage = true;
          applyOnDamageStatuses(draft, attackingPlayer, att, heroTarget, dealt, events, true);
        }
        if (hasLifelink) {
          lifelinkGain[attackingPlayer] += dealt;
        }
      }
    }

    if (hasLifelink && attackerDealtAnyHpDamage) {
      lifelinkGain[attackingPlayer] += getNightDrainBonus(
        draft,
        attackingPlayer,
        findCardDef(att.cardId),
      );
    }
  }

  // 2. Blockers deal combat damage simultaneously
  for (const { blk, power, att } of strikingBlockers) {
    dealtIds.add(blk.instanceId);
    if (power <= 0) continue;

    const attTarget: TargetRef = { kind: 'MINION', instanceId: att.instanceId };
    const blockerHadLifelink = hasKeyword(blk, 'LIFELINK', draft);
    events.push({
      id: allocEventId(draft),
      type: 'COMBAT_STRIKE',
      step,
      attackerInstanceId: blk.instanceId,
      target: attTarget,
      amount: power,
    });
    const dealt = applyDamage(
      draft,
      defendingPlayer,
      blk.instanceId,
      blk.cardId,
      attTarget,
      power,
      events,
      { piercing: hasKeyword(blk, 'ARMOR_PIERCE', draft), nonCard:true },
    );

    recordHealing(blk,dealt);
    if (dealt > 0) {
      if(att.health>0)att.survivedCombatHpDamage=true;
      if (hasKeyword(blk, 'DEATHTOUCH', draft)) {
        markMidasRaidKill(draft,defendingPlayer,blk.cardId,att);
        deathtouchMarked.add(att.instanceId);
      }
      applyOnDamageStatuses(draft, defendingPlayer, blk, attTarget, dealt, events);
      freezeFromStingray(draft,blk,att,dealt,events);
      if (blockerHadLifelink) {
        lifelinkGain[defendingPlayer] +=
          dealt + getNightDrainBonus(draft, defendingPlayer, findCardDef(blk.cardId));
      }
    }
  }

  // 3. Apply Lifelink healing before state-based death sweep
  for (const pid of ['player', 'ai'] as const) {
    if (lifelinkGain[pid] > 0) {
      healTarget(draft, pid, undefined, { kind: 'HERO', playerId: pid }, lifelinkGain[pid], events);
    }
  }

  // Healing is self-only. Lethal damage or Deathtouch cannot be healed back from death.
  for (const [minion,dealt] of healingDamage) {
    if (dealt<2 || deathtouchMarked.has(minion.instanceId) ||
        !findMinionOnBoard(draft,minion.instanceId) || getEffectiveCreatureStats(draft,minion).health<=0) continue;
    healTarget(draft,minion.ownerId,minion.cardId,{kind:'MINION',instanceId:minion.instanceId},Math.floor(dealt/2),events);
  }

  // Castle miners leave the game when their assigned block is complete, before death resources.
  for(const {blk} of strikingBlockers) if(blk.cardId==='dec13-midas-014'){
    const defender=findMinionOnBoard(draft,blk.instanceId)?.minion;
    if(defender)resolveCombatWear(draft,defender,'BLOCK',events);
    exileCreature(draft,blk.instanceId,events);
  }
  // 4. Resolve state-based deaths before applying Combat Wear to survivors
  resolveDeaths(draft, events, deathtouchMarked, 'COMBAT');

  // 5. Apply Combat Wear only to creatures that survived combat and remain on board
  for (const { att } of strikingAttackers) {
    const survivor = findMinionOnBoard(draft, att.instanceId)?.minion;
    if (survivor) {
      resolveCombatWear(draft, survivor, 'ATTACK', events);
    }
  }
  for (const { blk } of strikingBlockers) {
    const survivor = findMinionOnBoard(draft, blk.instanceId)?.minion;
    if (survivor) {
      resolveCombatWear(draft, survivor, 'BLOCK', events);
    }
  }

  checkHeroDeath(draft, events);
}

/**
 * Resolves combat damage across First Strike and Regular Strike steps, then transitions to MAIN_2.
 */
export function resolveCombatDamage(draft: GameState, events: GameEvent[]): void {
  if (!draft.combat || draft.phase === 'GAME_OVER') return;

  const fromStep = draft.turnStep;
  const spiritBlockers=new Set(Object.values(draft.combat.blockers).flat().filter(id=>findMinionOnBoard(draft,id)?.minion.coreWhiteSpiritOriginalId));
  const dealtIds = new Set<string>();

  if (hasAnyFirstStrikeInCombat(draft)) {
    resolveStrikeStep(draft, 'FIRST_STRIKE', dealtIds, events);
  }

  if (draft.phase === 'PLAYING') {
    resolveStrikeStep(draft, 'REGULAR', dealtIds, events);
  }

  if (draft.phase === 'PLAYING') {
    if(draft.combat)settleCoreWhiteAttackSentence(draft,draft.combat.attackingPlayer,events);
    emberEndCombat(draft,events);
    resolveDeaths(draft,events,spiritBlockers);
    checkHeroDeath(draft,events);
  }
  if (draft.phase === 'PLAYING') {
    const activePlayer = draft.activePlayer;
    const blockingFish=new Set(Object.values(draft.combat?.blockers??{}).flat());
    for(const f of getBoardMinions(draft.players[draft.combat?.defendingPlayer??getOpponentId(activePlayer)]))
      if(f.cardId===FLYING_FISH&&f.diveState?.level==='ABYSSAL'&&blockingFish.has(f.instanceId))surfaceDive(draft,f,events,true);
    for (const m of getBoardMinions(draft.players[draft.combat?.defendingPlayer??getOpponentId(activePlayer)])) {
      if (m.cardId==='w7-white-003' && blockingFish.has(m.instanceId) && m.health>0)
        healTarget(draft,m.ownerId,m.cardId,{kind:'MINION',instanceId:m.instanceId},1,events);
    }
    for (const player of Object.values(draft.players)) {
      for (const minion of [...getBoardMinions(player), ...player.phasedOut.map((entry) => entry.minion)]) {
        if (minion.timedArmor?.some(layer => layer.expiresAfterCombat)) {
          const expired = minion.timedArmor.reduce((amount, layer) => amount + (layer.expiresAfterCombat ? layer.amount : 0), 0);
          minion.armor = Math.max(0, minion.armor - expired);
          const remaining = minion.timedArmor.filter(layer => !layer.expiresAfterCombat);
          if (remaining.length) minion.timedArmor = remaining;
          else delete minion.timedArmor;
        }
        if (minion.counterstrokeAttack !== undefined) {
          minion.attack=Math.max(0,minion.attack-minion.counterstrokeAttack);
          minion.tempAttackBonus-=minion.counterstrokeAttack;
          delete minion.counterstrokeAttack;
        }
        if (!minion.combatHealthBonus) continue;
        minion.maxHealth = Math.max(1, minion.maxHealth - minion.combatHealthBonus);
        minion.health = Math.min(minion.health, minion.maxHealth);
        delete minion.combatHealthBonus;
      }
    }
    const defender = draft.players[draft.combat?.defendingPlayer ?? getOpponentId(activePlayer)];
    if (defender.w7 && defender.board.some(m => m && m.health > 0 && blockingFish.has(m.instanceId))) {
      gainNaturalW7Faith(draft,defender.id,'BLOCK_SURVIVED',true,events);
    }
    draft.combat = null;
    draft.turnStep = 'MAIN_2';
    draft.clock.turnRemainingMs = TURN_GUIDELINE_MS;
    syncActiveClockPlayer(draft);
    events.push({
      id: allocEventId(draft),
      type: 'PHASE_CHANGED',
      turnNumber: draft.turnNumber,
      from: fromStep,
      to: 'MAIN_2',
      priorityPlayer: activePlayer,
    });
    emitClockUpdated(draft, events);
  }
}

/**
 * Advances Combat Tricks priority after an Instant is cast during COMBAT_TRICKS,
 * auto-skipping or resolving combat damage if neither player can cast further Instants.
 */
export function advanceCombatTricksAfterInstant(
  draft: GameState,
  casterId: PlayerId,
  events: GameEvent[],
): void {
  if (draft.phase !== 'PLAYING' || draft.turnStep !== 'COMBAT_TRICKS' || !draft.combat) {
    return;
  }

  const otherPlayer = getOpponentId(casterId);
  const otherCanCast = hasPlayableInstant(draft, otherPlayer);
  const casterCanCast = hasPlayableInstant(draft, casterId);

  draft.combat.tricksPassedBy = [];

  if (otherCanCast) {
    draft.combat.priorityPlayer = otherPlayer;
    draft.clock.turnRemainingMs = TURN_GUIDELINE_MS;
    syncActiveClockPlayer(draft);
    events.push({
      id: allocEventId(draft),
      type: 'PHASE_CHANGED',
      turnNumber: draft.turnNumber,
      from: 'COMBAT_TRICKS',
      to: 'COMBAT_TRICKS',
      priorityPlayer: otherPlayer,
    });
    emitClockUpdated(draft, events);
    return;
  }

  if (casterCanCast) {
    draft.combat.tricksPassedBy = [otherPlayer];
    draft.combat.priorityPlayer = casterId;
    syncActiveClockPlayer(draft);
    return;
  }

  resolveCombatDamage(draft, events);
}

export function handleEnterCombat(
  state: GameState,
  action: Extract<GameAction, { type: 'ENTER_COMBAT' }>,
): { state: GameState; events: GameEvent[] } {
  if (state.phase !== 'PLAYING') {
    throw new Error(`Cannot enter combat during phase "${state.phase}"`);
  }
  if (state.activePlayer !== action.playerId) {
    throw new Error(`Cannot enter combat on "${state.activePlayer}" turn`);
  }
  if (state.turnStep !== 'MAIN_1') {
    throw new Error(`Cannot enter combat from turnStep "${state.turnStep}"`);
  }

  const draft = cloneGameState(state);
  const events: GameEvent[] = [];
  const defendingPlayer = getOpponentId(action.playerId);

  draft.turnStep = 'DECLARE_ATTACKERS';
  draft.combat = {
    attackingPlayer: action.playerId,
    defendingPlayer,
    attackers: [],
    blockers: {},
    blockedSnapshot: {},
    priorityPlayer: action.playerId,
    tricksPassedBy: [],
  };
  syncActiveClockPlayer(draft);

  events.push({
    id: allocEventId(draft),
    type: 'PHASE_CHANGED',
    turnNumber: draft.turnNumber,
    from: 'MAIN_1',
    to: 'DECLARE_ATTACKERS',
    priorityPlayer: action.playerId,
  });

  return { state: draft, events };
}

export function handleToggleAttacker(
  state: GameState,
  action: Extract<GameAction, { type: 'TOGGLE_ATTACKER' }>,
): { state: GameState; events: GameEvent[] } {
  if (state.phase !== 'PLAYING' || state.turnStep !== 'DECLARE_ATTACKERS' || !state.combat) {
    throw new Error('Can only toggle attackers during DECLARE_ATTACKERS step');
  }
  if (state.activePlayer !== action.playerId) {
    throw new Error('Not your turn to declare attackers');
  }

  const draft = cloneGameState(state);
  const existingIdx = draft.combat!.attackers.indexOf(action.instanceId);

  if (existingIdx !== -1) {
    draft.combat!.attackers.splice(existingIdx, 1);
    delete draft.combat!.blockers[action.instanceId];
  } else {
    const check = canAttackCreature(state, action.playerId, action.instanceId);
    if (!check.valid) {
      throw new Error(check.reason ?? 'Creature cannot attack');
    }
    draft.combat!.attackers.push(action.instanceId);
    draft.combat!.blockers[action.instanceId] = [];
  }

  return { state: draft, events: [] };
}

export function handleConfirmAttackers(
  state: GameState,
  action: Extract<GameAction, { type: 'CONFIRM_ATTACKERS' }>,
): { state: GameState; events: GameEvent[] } {
  if (state.phase !== 'PLAYING' || state.turnStep !== 'DECLARE_ATTACKERS' || !state.combat) {
    throw new Error('Can only confirm attackers during DECLARE_ATTACKERS step');
  }
  if (state.activePlayer !== action.playerId) {
    throw new Error('Not your turn to confirm attackers');
  }

  const rawIds = action.attackerInstanceIds ?? state.combat.attackers;
  const attackerIds: string[] = [];
  const seen = new Set<string>();

  for (const id of rawIds) {
    if (seen.has(id)) {
      throw new Error(`Duplicate attacker instanceId: "${id}"`);
    }
    const check = canAttackCreature(state, action.playerId, id);
    if (!check.valid) {
      throw new Error(check.reason ?? `Creature "${id}" cannot attack`);
    }
    seen.add(id);
    attackerIds.push(id);
  }

  const draft = cloneGameState(state);
  const events: GameEvent[] = [];

  draft.players[action.playerId].coreWhiteLastAttackers={turn:draft.turnNumber,ids:[...attackerIds]};
  for(const id of attackerIds){const m=findMinionOnBoard(draft,id)?.minion;if(m)m.grayV2CommandTurn=draft.turnNumber;}
  grayV2OnAttack(draft,action.playerId,attackerIds,events);
  for(let i=attackerIds.length-1;i>=0;i--)if(!findMinionOnBoard(draft,attackerIds[i]!))attackerIds.splice(i,1);
  if(declareCoreWhiteAttack(draft,action.playerId,attackerIds,events)){
    resolveDeaths(draft,events);checkHeroDeath(draft,events);
    if(draft.phase==='GAME_OVER')return {state:draft,events};
  }
  for(let i=attackerIds.length-1;i>=0;i--){const m=findMinionOnBoard(draft,attackerIds[i]!)?.minion;if(!m||!gbrRedCombatAllowed(draft,m,events))attackerIds.splice(i,1);}
  const foe=draft.players[action.playerId==='player'?'ai':'player'];
  for(const m of getBoardMinions(draft.players[action.playerId]))if(m.cardId==='dec13-ember-005'){
    m.emberWolfAttack=attackerIds.includes(m.instanceId)&&foe.hero.statuses.burn>0;
  }
  const w7Owner = draft.players[action.playerId];
  if (w7Owner.w7 && attackerIds.length > 0)
    w7Owner.w7 = { ...w7Owner.w7, attackedTurn: draft.turnNumber };
  declareW7Attack(draft,action.playerId,attackerIds,events);
  events.push({
    id: allocEventId(draft),
    type: 'ATTACKERS_CONFIRMED',
    attackingPlayer: action.playerId,
    attackerInstanceIds: [...attackerIds],
  });

  if (attackerIds.length === 0) {
    draft.combat = null;
    draft.turnStep = 'MAIN_2';
    draft.clock.turnRemainingMs = TURN_GUIDELINE_MS;
    syncActiveClockPlayer(draft);
    events.push({
      id: allocEventId(draft),
      type: 'PHASE_CHANGED',
      turnNumber: draft.turnNumber,
      from: 'DECLARE_ATTACKERS',
      to: 'MAIN_2',
      priorityPlayer: action.playerId,
    });
    emitClockUpdated(draft, events);
    return { state: draft, events };
  }

  const attackingSide = getBoardMinions(draft.players[action.playerId]);
  const hasTappedEnemy = getBoardMinions(draft.players[getOpponentId(action.playerId)]).some(minion => minion.tapped);
  for (const source of attackingSide) {
    const definition = findCardDef(source.cardId);
    const group = definition?.groupAttackBuff;
    if (group && attackerIds.length >= group.minimum) {
      for (const attacker of attackingSide.filter(minion => attackerIds.includes(minion.instanceId))) {
        buffCreature(draft, attacker, group.attack, group.health, true, undefined, events);
      }
    }
    const self = definition?.attackBuffIfEnemyTapped;
    if (self && hasTappedEnemy && attackerIds.includes(source.instanceId)) {
      buffCreature(draft, source, self.attack, self.health, true, undefined, events);
    }
  }
  // Confirming the attackers, not toggling one or dealing damage, is the
  // attack event. Resolve summons before declaration-related bleeding.
  for (const id of attackerIds) {
    const attacker = findMinionOnBoard(draft, id)?.minion;
    const def = attacker ? findCardDef(attacker.cardId) : undefined;
    if (!def?.onAttackSummonTokenCardId) continue;
    resolveEffects(draft, action.playerId, def, id, undefined, events, 0, [{
      type: 'SUMMON_TOKEN', tokenCardId: def.onAttackSummonTokenCardId, count: 1,
    }]);
  }

  for (const id of attackerIds) {
    const found = findMinionOnBoard(draft, id);
    if (!found) continue;
    if (!hasKeyword(found.minion, 'VIGILANCE', draft)) {
      setCreatureTapped(draft, action.playerId, found.minion, true, events, true);
    }
    resolveBleedingOnCombatAction(draft, found.minion, events);
  }

  resolveDeaths(draft, events);
  checkHeroDeath(draft, events);

  if (draft.phase === 'GAME_OVER') {
    return { state: draft, events };
  }

  const survivingAttackers = attackerIds.filter(
    (id) => findMinionOnBoard(draft, id) !== undefined,
  );

  if (survivingAttackers.length === 0) {
    settleCoreWhiteAttackSentence(draft,action.playerId,events);
    draft.combat = null;
    draft.turnStep = 'MAIN_2';
    draft.clock.turnRemainingMs = TURN_GUIDELINE_MS;
    syncActiveClockPlayer(draft);
    events.push({
      id: allocEventId(draft),
      type: 'PHASE_CHANGED',
      turnNumber: draft.turnNumber,
      from: 'DECLARE_ATTACKERS',
      to: 'MAIN_2',
      priorityPlayer: action.playerId,
    });
    emitClockUpdated(draft, events);
    return { state: draft, events };
  }

  const defendingPlayer = getOpponentId(action.playerId);
  draft.combat!.attackers = [...survivingAttackers];
  draft.combat!.blockers = {};
  for (const id of survivingAttackers) {
    draft.combat!.blockers[id] = [];
  }

  draft.turnStep = 'DECLARE_BLOCKERS';
  draft.combat!.priorityPlayer = defendingPlayer;
  draft.clock.turnRemainingMs = TURN_GUIDELINE_MS;
  syncActiveClockPlayer(draft);

  events.push({
    id: allocEventId(draft),
    type: 'PHASE_CHANGED',
    turnNumber: draft.turnNumber,
    from: 'DECLARE_ATTACKERS',
    to: 'DECLARE_BLOCKERS',
    priorityPlayer: defendingPlayer,
  });
  emitClockUpdated(draft, events);

  return { state: draft, events };
}

export function handleAssignBlocker(
  state: GameState,
  action: Extract<GameAction, { type: 'ASSIGN_BLOCKER' }>,
): { state: GameState; events: GameEvent[] } {
  if (state.phase !== 'PLAYING' || state.turnStep !== 'DECLARE_BLOCKERS' || !state.combat) {
    throw new Error('Can only assign blockers during DECLARE_BLOCKERS step');
  }
  if (state.combat.defendingPlayer !== action.playerId) {
    throw new Error('Only defending player can assign blockers');
  }

  const defenderBoard = getBoardMinions(state.players[action.playerId]);
  const blocker = defenderBoard.find((m) => m.instanceId === action.blockerInstanceId);
  if (!blocker) {
    throw new Error(`Blocker "${action.blockerInstanceId}" not found on defending board`);
  }
  if (blocker.tapped) {
    throw new Error('Tapped creature cannot block');
  }
  if (isFrozen(blocker.statuses)) {
    throw new Error('Frozen creature cannot block');
  }

  if (action.attackerInstanceId != null) {
    if (!state.combat.attackers.includes(action.attackerInstanceId)) {
      throw new Error(`Target "${action.attackerInstanceId}" is not an attacking creature`);
    }
    const attacker = getBoardMinions(
      state.players[state.combat.attackingPlayer],
    ).find((m) => m.instanceId === action.attackerInstanceId);
    if (!attacker || !canBlockAttacker(blocker, attacker, state)) {
      throw new Error('Blocker cannot legally block this attacker (Flying/Reach/Freeze check)');
    }
  }

  const draft = cloneGameState(state);
  const combat = draft.combat!;

  const attackerId = action.attackerInstanceId;
  if (attackerId != null && hasKeyword(blocker,'TITAN',state)) {
    const assigned = (combat.blockers[attackerId] ?? []).includes(blocker.instanceId);
    if (assigned) {
      combat.blockers[attackerId] = combat.blockers[attackerId].filter(id => id !== blocker.instanceId);
    } else {
      if (Object.values(combat.blockers).filter(ids => ids.includes(blocker.instanceId)).length >= 2)
        throw new Error('Titan can block up to two attackers');
      (combat.blockers[attackerId] ??= []).push(blocker.instanceId);
    }
    return {state:draft,events:[]};
  }

  for (const attId of Object.keys(combat.blockers)) {
    combat.blockers[attId] = combat.blockers[attId].filter(
      (id) => id !== action.blockerInstanceId,
    );
  }

  if (action.attackerInstanceId != null) {
    if (!combat.blockers[action.attackerInstanceId]) {
      combat.blockers[action.attackerInstanceId] = [];
    }
    combat.blockers[action.attackerInstanceId].push(action.blockerInstanceId);
  }

  return { state: draft, events: [] };
}

export function handleConfirmBlockers(
  state: GameState,
  action: Extract<GameAction, { type: 'CONFIRM_BLOCKERS' }>,
): { state: GameState; events: GameEvent[] } {
  if (state.phase !== 'PLAYING' || state.turnStep !== 'DECLARE_BLOCKERS' || !state.combat) {
    throw new Error('Can only confirm blockers during DECLARE_BLOCKERS step');
  }
  if (state.combat.defendingPlayer !== action.playerId) {
    throw new Error('Only defending player can confirm blockers');
  }

  const draft = cloneGameState(state);
  const events: GameEvent[] = [];
  const combat = draft.combat!;
  const defendingPlayer = combat.defendingPlayer;
  const attackingPlayer = combat.attackingPlayer;

  if (action.assignments) {
    const seenBlockers = new Map<string,number>();
    const defBoard = getBoardMinions(draft.players[defendingPlayer]);
    const attBoard = getBoardMinions(draft.players[attackingPlayer]);

    const normalized: Record<string, string[]> = {};
    for (const attId of combat.attackers) {
      normalized[attId] = [];
    }

    for (const [attId, blockerIds] of Object.entries(action.assignments)) {
      if (!combat.attackers.includes(attId)) {
        throw new Error(`Invalid attackerInstanceId in blocker assignments: "${attId}"`);
      }
      const attacker = attBoard.find((m) => m.instanceId === attId);
      if (!attacker) {
        throw new Error(`Attacker "${attId}" not found on board`);
      }

      for (const blkId of blockerIds) {
        const blocker = defBoard.find((m) => m.instanceId === blkId);
        if (!blocker) {
          throw new Error(`Blocker "${blkId}" not found on defending board`);
        }
        if (!canBlockAttacker(blocker, attacker, draft)) {
          throw new Error(`Blocker "${blkId}" cannot legally block "${attId}"`);
        }
        const limit = hasKeyword(blocker,'TITAN',draft) ? 2 : 1;
        const prior = seenBlockers.get(blkId) ?? 0;
        if (prior >= limit || normalized[attId].includes(blkId))
          throw new Error(limit === 2 ? 'Titan can block up to two distinct attackers' : `Blocker "${blkId}" assigned to multiple attackers`);
        seenBlockers.set(blkId,prior+1);
        normalized[attId].push(blkId);
      }
    }

    combat.blockers = normalized;
  }

  if(declareCoreWhiteBlock(draft,defendingPlayer,Object.values(combat.blockers).flat(),events)){
    resolveDeaths(draft,events);checkHeroDeath(draft,events);
    if(draft.phase==='GAME_OVER')return {state:draft,events};
    for(const [id,ids] of Object.entries(combat.blockers))combat.blockers[id]=ids.filter(i=>!!findMinionOnBoard(draft,i));
  }
  myrBlocks(draft,combat.blockers,events);
  const rejected=new Set<string>(),seenConfirmed=new Set<string>();
  for(const ids of Object.values(combat.blockers))for(const id of ids)if(!seenConfirmed.has(id)){seenConfirmed.add(id);const m=findMinionOnBoard(draft,id)?.minion;if(m&&!gbrRedCombatAllowed(draft,m,events))rejected.add(id);}
  for(const [id,ids] of Object.entries(combat.blockers))combat.blockers[id]=ids.filter(i=>!rejected.has(i));
  for (const attId of combat.attackers) {
    const attacker = findMinionOnBoard(draft,attId)?.minion;
    const bonus = attacker ? findCardDef(attacker.cardId)?.attackBuffAgainstTapped : undefined;
    if (attacker && bonus && (combat.blockers[attId] ?? []).some(id=>findMinionOnBoard(draft,id)?.minion.tapped)) {
      buffCreature(draft,attacker,bonus,0,true,undefined,events);
    }
    combat.blockedSnapshot[attId] = (combat.blockers[attId]?.length ?? 0) > 0;
  }

  const snapshotBlockers: Record<string, string[]> = {};
  for (const [attId, list] of Object.entries(combat.blockers)) {
    snapshotBlockers[attId] = [...list];
  }

  events.push({
    id: allocEventId(draft),
    type: 'BLOCKERS_CONFIRMED',
    defendingPlayer,
    blockers: snapshotBlockers,
  });

  // Blood Drain resolves when a legal block is confirmed, even without HP damage.
  for(const [attId,ids] of Object.entries(combat.blockers)){
    const attacker=findMinionOnBoard(draft,attId)?.minion;
    if(!attacker)continue;
    for(const blockerId of ids)drainBloodMarks(draft,defendingPlayer,blockerId,{kind:'MINION',instanceId:attId},attacker.statuses,1,events);
  }

  // Trigger Bleeding on every declared blocker
  const assignedBlockerIds = new Set<string>();
  for (const list of Object.values(combat.blockers)) {
    for (const blkId of list) {
      assignedBlockerIds.add(blkId);
    }
  }
  for(const id of assignedBlockerIds){
    const blocker=findMinionOnBoard(draft,id)?.minion;
    if(blocker?.cardId!=='million-year-008')continue;
    setCreatureTapped(draft,defendingPlayer,blocker,true,events,true);
    spendGrayCardTime(draft,defendingPlayer,30_000,events);
    checkClockExpiration(draft,events);
    if(draft.winner)return {state:draft,events};
  }
  for(const sourceId of assignedBlockerIds){
    const source=findMinionOnBoard(draft,sourceId)?.minion;
    const def=source&&findCardDef(source.cardId);
    if(source?.myrSeal||!def?.coBlockHealth)continue;
    for(const blockId of assignedBlockerIds){
      const ally=blockId!==sourceId?findMinionOnBoard(draft,blockId)?.minion:undefined;
      if(ally)buffCreature(draft,ally,0,def.coBlockHealth,true,undefined,events);
    }
  }
  for (const blkId of assignedBlockerIds) {
    const found = findMinionOnBoard(draft, blkId);
    if (found) {
      if(found.minion.cardId==='w7-white-023'&&Object.entries(draft.combat?.blockers??{}).some(([attacker,blockers])=>blockers.includes(blkId)&&(findMinionOnBoard(draft,attacker)?.minion.w7Sin??0)>0)){
        const before=found.minion.maxHealth;buffCreature(draft,found.minion,0,2,false,undefined,events);
        found.minion.combatHealthBonus=(found.minion.combatHealthBonus??0)+(found.minion.maxHealth-before);
      }
      if (found.minion.cardId === 'w7-white-003'  && (draft.players[defendingPlayer].w7?.faith ?? 0) >= 4) {
        const priorMax = found.minion.maxHealth;
        buffCreature(draft,found.minion,0,1,false,undefined,events);
        const gained = found.minion.maxHealth - priorMax;
        if (gained) found.minion.combatHealthBonus = (found.minion.combatHealthBonus??0)+gained;
      }
      for (const neighbor of getBoardMinions(draft.players[defendingPlayer])) {
        const buff=findCardDef(neighbor.cardId)?.adjacentBlockBuff;
        if (neighbor.myrSeal || !buff || Math.abs(neighbor.slotIndex-found.minion.slotIndex)!==1) continue;
        const priorMax = found.minion.maxHealth;
        buffCreature(draft,found.minion,0,buff.health,false,undefined,events);
        const increase = found.minion.maxHealth - priorMax;
        if (increase) found.minion.combatHealthBonus=(found.minion.combatHealthBonus??0)+increase;
      }
      resolveBleedingOnCombatAction(draft, found.minion, events);
    }
  }
  resolveDeaths(draft, events);
  checkHeroDeath(draft, events);

  if (draft.phase === 'GAME_OVER') {
    return { state: draft, events };
  }

  // Prune any blockers that died to Bleeding while preserving blockedSnapshot
  for (const attId of Object.keys(combat.blockers)) {
    combat.blockers[attId] = combat.blockers[attId].filter(
      (blkId) => findMinionOnBoard(draft, blkId) !== undefined,
    );
  }

  const defHasTrick = hasPlayableInstant(draft, defendingPlayer);
  const attHasTrick = hasPlayableInstant(draft, attackingPlayer);

  if (!defHasTrick && !attHasTrick) {
    resolveCombatDamage(draft, events);
    return { state: draft, events };
  }

  draft.turnStep = 'COMBAT_TRICKS';
  combat.tricksPassedBy = defHasTrick ? [] : [defendingPlayer];
  combat.priorityPlayer = defHasTrick ? defendingPlayer : attackingPlayer;
  draft.clock.turnRemainingMs = TURN_GUIDELINE_MS;
  syncActiveClockPlayer(draft);

  events.push({
    id: allocEventId(draft),
    type: 'PHASE_CHANGED',
    turnNumber: draft.turnNumber,
    from: 'DECLARE_BLOCKERS',
    to: 'COMBAT_TRICKS',
    priorityPlayer: combat.priorityPlayer,
  });
  emitClockUpdated(draft, events);

  return { state: draft, events };
}

export function handlePassCombatTricks(
  state: GameState,
  action: Extract<GameAction, { type: 'PASS_COMBAT_TRICKS' }>,
): { state: GameState; events: GameEvent[] } {
  if (state.phase !== 'PLAYING' || state.turnStep !== 'COMBAT_TRICKS' || !state.combat) {
    throw new Error('Can only pass combat tricks during COMBAT_TRICKS step');
  }
  if (state.combat.priorityPlayer !== action.playerId) {
    throw new Error(`It is "${state.combat.priorityPlayer}" priority, not "${action.playerId}"`);
  }

  const draft = cloneGameState(state);
  const events: GameEvent[] = [];
  const combat = draft.combat!;

  if (!combat.tricksPassedBy.includes(action.playerId)) {
    combat.tricksPassedBy.push(action.playerId);
  }

  const otherPlayer = getOpponentId(action.playerId);
  if (
    combat.tricksPassedBy.includes(otherPlayer) ||
    !hasPlayableInstant(draft, otherPlayer)
  ) {
    resolveCombatDamage(draft, events);
  } else {
    combat.priorityPlayer = otherPlayer;
    draft.clock.turnRemainingMs = TURN_GUIDELINE_MS;
    syncActiveClockPlayer(draft);
    events.push({
      id: allocEventId(draft),
      type: 'PHASE_CHANGED',
      turnNumber: draft.turnNumber,
      from: 'COMBAT_TRICKS',
      to: 'COMBAT_TRICKS',
      priorityPlayer: otherPlayer,
    });
    emitClockUpdated(draft, events);
  }

  return { state: draft, events };
}
