import {tofuDefaultChoice} from './tofuCampaign';
import {isWhiteCoreModeChoice,isWhiteCorePrivateChoice} from './whiteCoreChoices';
import {isGbrRedHandChoice,gbrRedId} from './redGbr';
import {isBatchTwentyTwoHand,isBlackV2PrivateChoice,blackV2ChoiceDefault,LEECH_SUMMON} from './batchTwentyTwo';
import {salvageCandidates,canSetDive,divingTargets,chestOptions,hasCargoShip} from './salvage';
import {creatureFreezeChance} from './status';
import {manaCapFor} from './mana';
import {isFifteenRend} from './batchFifteen';
import {deckOrderCards,isDeckOrder,orderKind,scoutModes} from './refreshChoices';
import {CITADEL_SLOT_PREFIX,citadelSealSlots} from './citadelOrders';
import {batchNineGraveCards,batchNineHandCards,isBatchNineHand,printedCost} from './batchNineChoices';
import {
  chooseMaster,
  DEFAULT_MASTER_CONFIG,
  NIGHTMARE_MASTER_CONFIG,
  type MasterSearchConfig,
} from './masterAi';
import { masterMulligan, resolveMasterBoardKeepChoice } from './masterChoices';
import {
  buildFairSimSnapshot,
  cardHasModernOrComplexEffect,
  evaluateActionViaFairSim,
  hasModernOrComplexEffect,
  pickBestTargetViaFairSim,
} from './aiSimEval';
import { evaluateMasterState } from './masterEvaluator';
import {timeId} from './grayTimeWave';
import {EMBER_EMPEROR,EMBER_SPIRIT,getEmberSpiritFuel} from './redEmber';
import {EDEN_BURNT,edenHandCandidates,edenHandBounds,isEdenHandChoice} from './whiteEden';
import {FROST_AVATAR_RITUAL,getFrostAvatarOptions} from './frostWave';
import { creatureSleepStacks } from './greenHydraQueen';
import {isMidasHandChoice,autoMidasHandChoice} from './midas';
import {EXCALIBUR_WAVE, getActiveCombatWear} from './midasQueen';
import { MIDAS_REDEPLOY_SLOT, midasRedeployDestinations } from './midasSupport';
import {chooseEndTurnDiscards} from './endTurnHandLimit';
import {chooseGrayDragonEyesForBot} from './grayDragonEyes';
import {isGrayAfk} from './grayClockControl';
import {GRAY_SLOT_PREFIX, grayFreeReturnSlots} from './grayCore';
import {hardOpeningMulligan} from './hardOpeningPlan';
import type { BotReplayProfile } from './botReplayProfile';
import { presetPlayAdjustment, presetSacrificeBonus, presetWetTargetGain } from './botPresetPlans';
import { grayPlayAdjustment } from './grayBotStrategy';
import { pickGrayMode } from './grayModeChoice';
import {chooseLeviathanMask} from './glojoConfirmed';
import { isFrozen } from './types';
import { getBoardKeepChoiceCandidates, getHydraGraveChoiceCandidates,getW7GraveChoiceCandidates } from './reducer';
import { hasHydraName } from './effects';
import { findCardDefView as findCardDef, getCardDefView as getCardDef } from './cardRegistry';
import { canChooseForgeDrill } from './handBurn';
import { planVisibleTurn, planBotAttack, planBotBlocks, proveSpellFinish, shouldDeepenCounterattack, type ReplayCandidateInspection } from './aiTactics';
import { scoreTwoPlayPlan } from './aiStrategy';
import { nextRandom, shuffleWithRng } from './rng';
import {
  canAffordManaCost,
  cloneManaPool,
  getMaxAffordableX,
  getMinimumX,
  getTotalAvailableMana,
  getTurnManaGain,
  withInstanceManaCost,
  MANA_COLOR_ORDER,
} from './mana';
import {
  getActiveField,
  getBoardMinions,
  getEffectiveCreatureStats,
  chooseTitanLockSlot,
  getFreeBoardSlots,
  isBoardSlotOpen,
  isCenterSlot,
  isFlankSlot,
} from './positioning';
import {
  MATCH_CLOCK_MS,
  END_TURN_HAND_LIMIT,
  MAX_MANA_PER_COLOR,
  MAX_TIME_EXTENSIONS_PER_MATCH,
  type ActivatedAbility,
  type AiDifficulty,
  type CardDefinition,
  type CardEffect,
  type CardInstance,
  type FieldInstance,
  type GameAction,
  type GameState,
  type HeroState,
  type Keyword,
  type ManaColor,
  type ManaCost,
  type MinionInstance,
  type PlayerId,
  type TargetRef,
  type TargetRequirement,
} from './types';
import {
  canActivateAbility,
  canAttackCreature,
  canBlockAttacker,
  canPlayCard,
  canUseGraveyardResource,
  waterDropAppliesWet,
  flameAppliesBurn,
  getValidGraveyardResourceTargets,
  getAdjacentMoveSlots,
  getEffectiveXCost,
  getValidTargetsForCard,
  getMultiCreatureSelections,
  getBoardSlotPairOptions,
  getBoardSlotPairTargets,
  getValidAbilityTargets,
  hasKeyword,
  isTargetInList,
} from './validation';

/**
 * Selects cards to replace during the AI's Mulligan phase.
 * Hard plans with seen cards; other cases use the standard redraw heuristic.
 */
export function computeAiMulligan(
  state:GameState,playerId:PlayerId='ai',difficulty:AiDifficulty=state.aiDifficulty,
):string[] {
  if(difficulty!=='normal'&&state.phase==='MULLIGAN'){
    const planned=hardOpeningMulligan(state,playerId);
    if(planned)return planned;
    if(difficulty==='master'||difficulty==='nightmare')return masterMulligan(state,playerId);
  }
  const player = state.players[playerId];
  const opening = player.hand.map(card => ({card, def:getCardDef(card.cardId)}));
  const hasStarter = opening.some(({def}) => def.type === 'CREATURE' && def.cost <= 3);
  // A hand of cheap reactions with no creature is still a poor opening.
  // Keep one early interaction for protection while digging for a body.
  const rescue = !hasStarter ? opening
    .filter(({def}) => def.cost <= 3 && def.type === 'INSTANT')
    .sort((a,b) => a.def.cost - b.def.cost)[0]?.card : undefined;
  return opening.filter(({card,def}) => def.cost >= 4 || (!hasStarter && card !== rescue))
    .map(({card}) => card.instanceId);
}

interface PlayableCardInfo {
  emberGraveIds?:string[];
  instance: CardInstance;
  def: CardDefinition;
  requiresTarget: boolean;
  xValue: number;
  mainTargets?:readonly TargetRef[];
}

interface ActivatableAbilityInfo {
  sourceKind: 'MINION' | 'FIELD';
  instanceId: string;
  def: CardDefinition;
  ability: ActivatedAbility;
  paymentMode?: import('./types').AbilityPaymentMode;
  requiresTarget: boolean;
  xValue: number;
}

function getMaxPayableX(
  state: GameState,
  playerId: PlayerId,
  def: CardDefinition,
  cost: ManaCost,
): number {
  if (!cost.hasX) return 0;
  const player = state.players[playerId];
  if (!canAffordManaCost(player.manaPool, cost, 0)) {
    return 0;
  }
  if (def.graveyardCardX) return player.graveyard.filter(c=>c.cardId===def.graveyardCardX).length;
  if (def.maxManaX) return Math.min(def.maxManaX.cap,player.maxManaPool[def.maxManaX.color]);
  const baseMax = getMaxAffordableX(player.manaPool, cost);
  if(def.id==='manor-v2-010')return Math.min(baseMax,player.resources.BLACK);
  const discount = state.timeOfDay === 'NIGHT' ? (def.nightBonus?.xDiscount ?? 0) : 0;
  return baseMax + discount;
}

function getRawDamageToKill(
  targetHealth: number,
  targetArmor: number,
  targetLaceration: number,
): number {
  return Math.max(1, targetHealth + Math.max(0, targetArmor) - Math.max(0, targetLaceration));
}

function getEffectiveDamageDealt(
  rawDamage: number,
  targetArmor: number,
  targetLaceration: number,
): number {
  if (rawDamage <= 0) return 0;
  return Math.max(0, rawDamage + Math.max(0, targetLaceration) - Math.max(0, targetArmor));
}

function getEffectiveHeroSurvivability(hero: HeroState): number {
  return hero.hp + Math.max(0, hero.armor) - Math.max(0, hero.statuses.laceration);
}

function getBleedDamageOnCombat(minion: MinionInstance): number {
  if (minion.statuses.bleeding <= 0) return 0;
  return minion.statuses.bleeding + Math.max(0, minion.statuses.laceration);
}

function diesToBleedOnCombat(state: GameState, minion: MinionInstance): boolean {
  const bleed = getBleedDamageOnCombat(minion);
  if (bleed <= 0) return false;
  const eff = getEffectiveCreatureStats(state, minion);
  return minion.health - bleed <= 0 || eff.health - bleed <= 0;
}

function getCombatWearHealthDelta(state:GameState, minion: MinionInstance, role: 'ATTACK' | 'BLOCK'): number {
  const wear = getActiveCombatWear(state,minion);
  if (!wear) return 0;
  const triggersBoth = wear.onAttack === undefined && wear.onBlock === undefined;
  const shouldTrigger =
    triggersBoth ||
    (role === 'ATTACK' && Boolean(wear.onAttack)) ||
    (role === 'BLOCK' && Boolean(wear.onBlock));
  if (!shouldTrigger) return 0;
  // Combat wear never lowers health below 1
  return Math.max(1 - minion.health, wear.healthDelta);
}

function getCreatureValueScore(state: GameState, minion: MinionInstance): number {
  const def = findCardDef(minion.cardId);
  const eff = getEffectiveCreatureStats(state, minion);
  const cost = def?.cost ?? 2;
  let bonus = 0;

  if (hasKeyword(minion, 'FLYING', state)) bonus += 1.5;
  if (hasKeyword(minion, 'FIRST_STRIKE', state)) bonus += 1.5;
  if (hasKeyword(minion, 'DEATHTOUCH', state)) bonus += 2.0;
  if (hasKeyword(minion, 'LIFELINK', state)) bonus += 1.2;
  if (hasKeyword(minion, 'TRAMPLE', state)) bonus += 1.0;
  if (hasKeyword(minion, 'VIGILANCE', state)) bonus += 1.0;
  if (hasKeyword(minion, 'WALL', state)) bonus += 0.8;
  if (hasKeyword(minion, 'UNTIRING', state)) bonus += 0.7;
  if (hasKeyword(minion, 'FINAL_TRIGGER', state) || (def?.finalTrigger?.length ?? 0) > 0) {
    bonus += 1.1;
  }

  if (def?.onDamageStatuses) {
    bonus += (def.onDamageStatuses.poison ?? 0) * 1.2;
    bonus += (def.onDamageStatuses.bleeding ?? 0) * 0.8;
    bonus += (def.onDamageStatuses.laceration ?? 0) * 0.9;
    bonus += (def.onDamageStatuses.burn ?? 0) * 1.1;
    bonus += (def.onDamageStatuses.wet ?? 0) * 0.7;
    bonus += (def.onDamageStatuses.freeze ?? 0) * 1.3;
  }
  if (def?.positionRule?.kind === 'ADJACENT_AURA') {
    bonus += 1.5;
  }
  if (def?.activatedAbility) {
    bonus += 1.2;
  }

  const poisonThreat =
    minion.statuses.poison > 0 ? Math.max(0.5, 4 - minion.statuses.poison) * 1.1 : 0;
  const statusPenalty =
    poisonThreat +
    minion.statuses.bleeding * 0.6 +
    minion.statuses.laceration * 0.7 +
    minion.statuses.burn * 0.9 +
    minion.statuses.freeze * 1.2 +
    creatureSleepStacks(minion) * 0.5;

  return Math.max(
    0.5,
    eff.attack * 2.1 +
      eff.health * 0.9 +
      eff.armor * 0.7 +
      cost * 0.6 +
      bonus -
      statusPenalty,
  );
}

function getCardClockCostMs(def: CardDefinition): number {
  let ms = def.selfClockCostMs ?? 0;
  for (const eff of def.effects) {
    if (eff.type === 'SPEND_CLOCK_BUFF' || eff.type === 'TIME_FOR_MANA') {
      ms += eff.seconds * 1000;
    }
  }
  return ms;
}

function getCardSelfHpCost(def: CardDefinition): number {
  let hpCost = 0;
  for (const eff of def.effects) {
    if (eff.type === 'PAY_HP') {
      hpCost += eff.amount;
    }
  }
  return hpCost;
}

function pickTurnManaColor(state: GameState): ManaColor {
  const ai = state.players.ai;
  const gain = getTurnManaGain(state.roundNumber);
  const activeField = getActiveField(ai);
  const aura = activeField && findCardDef(activeField.cardId)?.fieldAura;
  const fieldBonusFor = (color: ManaColor) => aura?.kind === 'MANA_BONUS_ON_PICK' &&
    (!aura.targetColor || aura.targetColor === color) ? aura.amount : 0;

  const hand = ai.hand.map(card => {
    const def = withInstanceManaCost(getCardDef(card.cardId), card, state, 'ai');
    const cost = def.manaCost;
    const x = getEffectiveXCost(state, def, getMinimumX(cost));
    return {def, cost, x};
  });
  const candidateSet = new Set<ManaColor>(ai.deckColors);
  for (const {cost, x} of hand) {
    for (const color of MANA_COLOR_ORDER) {
      if ((cost.colored[color] ?? 0) > 0 || (color === cost.xColor && x > 0)) {
        candidateSet.add(color);
      }
    }
  }
  if (candidateSet.size === 0) {
    for (const c of MANA_COLOR_ORDER) {
      candidateSet.add(c);
    }
  }

  const allCandidates = [...candidateSet].filter(
    (c) => ai.maxManaPool[c] < manaCapFor(ai,c),
  );
  const candidates =
    allCandidates.length > 0
      ? allCandidates
      : [ai.deckColors[0] ?? ai.hero.color];

  let bestColor = candidates[0];
  let bestScore = -Infinity;

  const nextRoundGain = getTurnManaGain(state.roundNumber + 1);
  const avgDeckMax =
    ai.deckColors.length > 0
      ? ai.deckColors.reduce((s, c) => s + ai.maxManaPool[c], 0) / ai.deckColors.length
      : 0;

  for (const color of candidates) {
    let score = ai.deckColors.includes(color) ? 5 : 0;
    if (color === ai.deckColors[0]) score += 0.5;

    const totalGain = gain + fieldBonusFor(color);
    const simPool = cloneManaPool(ai.manaPool);
    simPool[color] = Math.min(manaCapFor(ai,color), simPool[color] + totalGain);

    const nextPool = cloneManaPool(ai.maxManaPool);
    nextPool[color] = Math.min(manaCapFor(ai,color), nextPool[color] + gain);

    for (const {def, cost, x} of hand) {
      const wasAffordable = canAffordManaCost(ai.manaPool, cost, x);
      const nowAffordable = canAffordManaCost(simPool, cost, x);

      if (!wasAffordable && nowAffordable) {
        let cardWeight = 25 + Math.max(0, 8 - def.cost) * 1.5;
        if (def.type === 'CREATURE' || def.type === 'FIELD') cardWeight += 6;
        if (def.effects.some((e) => e.type === 'GAIN_COLOR_MANA' || e.type === 'GAIN_MAX_MANA')) {
          cardWeight += 8;
        }
        score += cardWeight;
      } else if (!nowAffordable) {
        const reqPip = (cost.colored[color] ?? 0) + (cost.xColor === color ? x : 0);
        const currentPip = ai.manaPool[color];
        const pipGap = Math.max(0, reqPip - currentPip);
        if (pipGap > 0) {
          const totalNeeded =
            Object.values(cost.colored).reduce((s, n) => s + (n ?? 0), 0) +
            cost.generic + x;
          const totalHave = getTotalAvailableMana(ai.manaPool);
          const closeness = Math.max(1, 10 - Math.max(0, totalNeeded - totalHave));
          score += Math.min(totalGain, pipGap) * (4 + closeness * 0.5);
        }

        const futurePool = cloneManaPool(nextPool);
        for (const dc of ai.deckColors) {
          if (dc === color || ai.deckColors.length === 1) {
            futurePool[dc] = Math.min(manaCapFor(ai,dc), futurePool[dc] + nextRoundGain + fieldBonusFor(dc));
            break;
          }
        }
        if (canAffordManaCost(futurePool, cost, x)) {
          score += 5;
        }
      } else if (def.manaCost.hasX) {
        score += 3;
      }
    }

    if (ai.deckColors.includes(color) && ai.deckColors.length > 1) {
      score += (avgDeckMax - ai.maxManaPool[color]) * 4;
    }

    if (score > bestScore) {
      bestScore = score;
      bestColor = color;
    }
  }

  return bestColor;
}

function chooseCreatureSlotIndex(state: GameState, def: CardDefinition): number {
  const ai = state.players.ai;
  const titan = def.keywords.includes('TITAN');
  const freeSlots = getFreeBoardSlots(ai).filter(i => !titan || chooseTitanLockSlot(ai, i)!==undefined);
  if (!freeSlots.length && titan) return ai.board.reduce<number[]>((slots,m,i) => {
    if (m && isBoardSlotOpen(ai,i) && chooseTitanLockSlot(ai,i)!==undefined) slots.push(i);
    return slots;
  },[]).sort((a,b)=>getCreatureValueScore(state,ai.board[a]!)-getCreatureValueScore(state,ai.board[b]!))[0] ?? 0;
  if (freeSlots.length === 0) return 0;

  const hasFlankInHand = ai.hand.some(
    (c) => {
      const cd = getCardDef(c.cardId);
      return cd.positionRule?.kind === 'FLANK' || cd.keywords.includes('VIGILANCE');
    },
  );
  const hasCenterInHand = ai.hand.some(
    (c) => getCardDef(c.cardId).positionRule?.kind === 'CENTER',
  );
  const wantsFlank = def.positionRule?.kind === 'FLANK' || def.keywords.includes('VIGILANCE');

  let bestSlot = freeSlots[0];
  let bestScore = -Infinity;

  for (const slot of freeSlots) {
    let score = 0;

    if (wantsFlank) {
      if (isFlankSlot(slot)) {
        score += 120;
      } else {
        score -= Math.min(slot, 6 - slot) * 4;
      }
    } else if (def.positionRule?.kind === 'CENTER') {
      if (isCenterSlot(slot)) {
        score += 120;
      } else {
        score -= Math.abs(slot - 3) * 4;
      }
    } else if (def.positionRule?.kind === 'ADJACENT_AURA') {
      const left = slot - 1 >= 0 ? ai.board[slot - 1] : null;
      const right = slot + 1 < ai.board.length ? ai.board[slot + 1] : null;
      if (left) score += 30 + getCreatureValueScore(state, left) * 0.5;
      if (right) score += 30 + getCreatureValueScore(state, right) * 0.5;
      if (def.effects.some((e) => e.type === 'SUMMON_TOKEN')) {
        if (slot + 1 < ai.board.length && ai.board[slot + 1] === null) {
          score += 22;
        }
        if (slot - 1 >= 0 && ai.board[slot - 1] === null) {
          score += 10;
        }
      }
    } else {
      if (hasFlankInHand && isFlankSlot(slot) && freeSlots.some((s) => !isFlankSlot(s))) {
        score -= 8;
      }
      if (hasCenterInHand && isCenterSlot(slot) && freeSlots.some((s) => !isCenterSlot(s))) {
        score -= 10;
      }
    }

    for (const neighborIdx of [slot - 1, slot + 1]) {
      if (neighborIdx < 0 || neighborIdx >= ai.board.length) continue;
      const neighbor = ai.board[neighborIdx];
      if (!neighbor) continue;
      const neighborDef = findCardDef(neighbor.cardId);
      if (neighborDef?.positionRule?.kind === 'ADJACENT_AURA') {
        score += 45;
      } else {
        score += 3;
      }
    }

    score -= Math.abs(slot - 3) * 0.4;

    if (score > bestScore) {
      bestScore = score;
      bestSlot = slot;
    }
  }

  return bestSlot;
}

function chooseOptimalPlayXValue(
  state: GameState,
  def: CardDefinition,
): number | null {
  if(def.id===FROST_AVATAR_RITUAL)return Math.max(0,...getFrostAvatarOptions(state,"ai"))||null;
  const maxX = getMaxPayableX(state, 'ai', def, def.manaCost);
  if (!def.manaCost.hasX) return 0;
  if(def.id==='manor-v2-022'||def.id==='dec12-black-081'||def.id==='manor-v2-010'){const list=def.id==='manor-v2-022'?[7,8,15]:[4,5];return list.filter(v=>v<=maxX).slice(-1)[0]??null;}
  if (def.graveyardCardX) return maxX>=3 ? maxX - maxX%3 : null;
  if (def.maxManaX) {
    if (!getBoardMinions(state.players.player).length) return null;
    const save = Math.max(0,state.players.ai.maxManaPool[def.maxManaX.color]-1);
    const value = Math.min(maxX,save);
    return value > 0 ? value : null;
  }
  if (def.xMustUseAllOf) {
    const full = Math.min(40,state.players.ai.manaPool[def.xMustUseAllOf]);
    return full > 0 && full <= maxX ? full : null;
  }

  const ai = state.players.ai;
  const enemy = state.players.player;

  if (def.id === 'mind_tide_x') {
    if (maxX < 1 || ai.deck.length === 0) {
      return null;
    }
    // Prefer more options before cleanup, but do not drain every mana pip just to discard.
    const idealCount = Math.max(2, END_TURN_HAND_LIMIT - (ai.hand.length - 1));
    return Math.min(maxX, idealCount, ai.deck.length);
  }

  if (def.id === 'blaze_x_invocation') {
    if (maxX < 1) return null;
    const lethalHeroRaw = getRawDamageToKill(
      enemy.hero.hp,
      enemy.hero.armor,
      enemy.hero.statuses.laceration,
    );
    const xForHeroLethal = Math.ceil(lethalHeroRaw / 2);
    if (xForHeroLethal <= maxX) {
      return Math.max(1, xForHeroLethal);
    }
    return maxX;
  }

  if (def.id === 'radiant_aegis_x') {
    if (maxX === 0 && ai.hero.hp > 5) return null;
    return maxX;
  }

  return maxX >= 1 ? maxX : null;
}

/** Scoped to one ranked position; never cache an authoritative/mutable board. */
function mainCardTargets(state:GameState,info:PlayableCardInfo):readonly TargetRef[] {
  return info.mainTargets??=(getValidTargetsForCard(state,'ai',info.instance.instanceId));
}
function chooseCleanseMode(state: GameState, info: PlayableCardInfo) {
  let best: { target: TargetRef; castMode: string; score: number } | undefined;
  const targets = mainCardTargets(state,info);
  for (const creature of getBoardMinions(state.players.ai)) {
    const target: TargetRef = { kind: 'MINION', instanceId: creature.instanceId };
    if (!isTargetInList(targets, target)) continue;
    for (const mode of info.def.cleanseModes ?? []) {
      const amount = creature.statuses[mode.status];
      const removed = mode.amount === 'ALL' ? amount : Math.min(amount, mode.amount);
      const score = removed * (mode.status === 'freeze' ? 4 : mode.status === 'wet' ? 1 : 2);
      if (score > (best?.score ?? 0)) best = { target, castMode: mode.status, score };
    }
  }
  return best;
}

function getPlayableCards(state: GameState, playerId: PlayerId): PlayableCardInfo[] {
  const player = state.players[playerId];
  const result: PlayableCardInfo[] = [];

  const hasCreatureSlot=getFreeBoardSlots(player).length>0;
  for (const instance of player.hand) {
    // Rollout draws are unknown to the bot; do not enumerate fake candidates.
    if (instance.instanceId.startsWith('forecast-')) continue;
    const base=getCardDef(instance.cardId);
    const gross=withInstanceManaCost(base,instance,state,playerId);
    const needed=base.id===EMBER_SPIRIT?Math.max(0,(gross.manaCost.colored.RED??0)-player.manaPool.RED):0;
    const fuel=needed>0?getEmberSpiritFuel(state,playerId).slice(0,Math.min(5,needed)).map(c=>c.instanceId):undefined;
    const def=needed?withInstanceManaCost(base,instance,state,playerId,fuel?.length):gross;
    // The effective printed cost is an unconditional lower bound even for X.
    // Reject impossible casts before scanning targets, zones, and special modes.
    if ((def.type==='CREATURE'&&!hasCreatureSlot&&!def.keywords.includes('TITAN')) || !canAffordManaCost(player.manaPool,def.manaCost,0)) continue;
    let xValue = 0;
    if (def.manaCost.hasX) {
      const chosenX = chooseOptimalPlayXValue(state, def);
      if (chosenX === null) continue;
      xValue = chosenX;
    }
    const check = canPlayCard(state, playerId, instance.instanceId, xValue,undefined,fuel);
    if (check.valid) {
      result.push({
        instance,
        emberGraveIds:fuel,
        def,
        requiresTarget: check.requiresTarget,
        xValue,
      });
    }
  }
  return result;
}

function getActivatableAbilities(
  state: GameState,
  playerId: PlayerId,
): ActivatableAbilityInfo[] {
  const player = state.players[playerId];
  const result: ActivatableAbilityInfo[] = [];

  const checkSource = (
    sourceKind: 'MINION' | 'FIELD',
    instance: MinionInstance | FieldInstance,
  ) => {
    const def = findCardDef(instance.cardId);
    if(def?.secondaryActivatedAbility){
      const secondary=def.secondaryActivatedAbility;
      const check=canActivateAbility(state,playerId,sourceKind,instance.instanceId,secondary.id);
      if(check.valid)result.push({sourceKind,instanceId:instance.instanceId,def,ability:secondary,requiresTarget:check.requiresTarget,xValue:0});
    }
    const ability = def?.activatedAbility;
    if (!def || !ability) return;

    let xValue = def.id===EMBER_EMPEROR?2:0;
    if (ability.cost.hasX) {
      const maxX = getMaxPayableX(state, playerId, def, ability.cost);
      if (maxX < 1) return;
      if (ability.id === 'aegis_ward') {
        if (maxX >= 2) {
          xValue = maxX;
        } else if (player.hero.hp <= 10 || getTotalAvailableMana(player) <= 3) {
          xValue = 1;
        } else {
          return;
        }
      } else {
        xValue = maxX;
      }
    }

    if(def.whiteAurelia){
      xValue=[1,2,4].find(bit=>
        !((player.board.find(m=>m?.instanceId===instance.instanceId)?.whiteAureliaMask??0)&bit)&&
        canActivateAbility(state,playerId,sourceKind,instance.instanceId,ability.id,bit).valid)??0;
      if(xValue===0)return; // Don't restore crests merely because the ability is free.
    }
    const paymentMode = ability.paymentOptions && [...ability.paymentOptions]
      .sort((a,b)=>Number(a.mode==='MAX_MANA')-Number(b.mode==='MAX_MANA'))
      .find(option=>canActivateAbility(state,playerId,sourceKind,instance.instanceId,ability.id,0,option.mode).valid)?.mode;
    if (ability.paymentOptions && !paymentMode) return;
    const check = canActivateAbility(
      state,
      playerId,
      sourceKind,
      instance.instanceId,
      ability.id,
      xValue,
      paymentMode,
    );
    if (check.valid) {
      result.push({
        sourceKind,
        instanceId: instance.instanceId,
        def,
        ability,
        paymentMode,
        requiresTarget: check.requiresTarget,
        xValue,
      });
    }
  };

  for (const m of getBoardMinions(player)) {
    checkSource('MINION', m);
  }
  const activeField = getActiveField(player);
  if (activeField) {
    checkSource('FIELD', activeField);
  }

  return result;
}

function selectBestFriendlyBuffTarget(
  state: GameState,
  board: readonly MinionInstance[],
  combatIds?: ReadonlySet<string>,
): MinionInstance | undefined {
  if (board.length === 0) return undefined;
  return [...board].sort((a, b) => {
    const effA = getEffectiveCreatureStats(state, a);
    const effB = getEffectiveCreatureStats(state, b);
    const inCombatA = combatIds?.has(a.instanceId) ? 5 : 0;
    const inCombatB = combatIds?.has(b.instanceId) ? 5 : 0;
    const flyA = hasKeyword(a, 'FLYING', state) ? 2 : 0;
    const flyB = hasKeyword(b, 'FLYING', state) ? 2 : 0;
    const wallA = hasKeyword(a, 'WALL', state) ? -3 : 0;
    const wallB = hasKeyword(b, 'WALL', state) ? -3 : 0;
    const scoreA = inCombatA + flyA + wallA + effA.attack * 1.4 + effA.health;
    const scoreB = inCombatB + flyB + wallB + effB.attack * 1.4 + effB.health;
    return scoreB - scoreA;
  })[0];
}

function selectBestSacrificeTarget(
  state: GameState,
  board: readonly MinionInstance[],
  excludeInstanceId?: string,
): MinionInstance | undefined {
  const candidates = board.filter((m) => m.instanceId !== excludeInstanceId);
  const pool = candidates.length > 0 ? candidates : board;
  if (pool.length === 0) return undefined;

  return [...pool].sort((a, b) => {
    const dyingA =
      diesToBleedOnCombat(state, a) || a.statuses.poison === 1 ? -50 : 0;
    const dyingB =
      diesToBleedOnCombat(state, b) || b.statuses.poison === 1 ? -50 : 0;
    const ftA = (findCardDef(a.cardId)?.finalTrigger?.length ?? 0) > 0 ? -4 : 0;
    const ftB = (findCardDef(b.cardId)?.finalTrigger?.length ?? 0) > 0 ? -4 : 0;
    const scoreA = dyingA + ftA + getCreatureValueScore(state, a) - (a.ownerId === 'ai' ? presetSacrificeBonus(state, a) : 0);
    const scoreB = dyingB + ftB + getCreatureValueScore(state, b) - (b.ownerId === 'ai' ? presetSacrificeBonus(state, b) : 0);
    return scoreA - scoreB;
  })[0];
}

function isSpellPointlessInMain(
  state: GameState,
  def: CardDefinition,
  validTargets?: readonly TargetRef[],
): boolean {
  const ai = state.players.ai;
  const enemy = state.players.player;
  const aiBoard = getBoardMinions(ai);
  const enemyBoard = getBoardMinions(enemy);

  // Black HP safety: avoid killing self with PAY_HP unless no other play or immediate lethal
  const selfHpCost = getCardSelfHpCost(def);
  if (selfHpCost > 0 && ai.hero.hp <= selfHpCost + 2) {
    return true;
  }

  // Gray clock conservation: avoid spending too much clock when remaining time is low
  const clockCostMs = getCardClockCostMs(def);
  if (clockCostMs > 0 && state.clock.remainingMs.ai - clockCostMs < 60_000) {
    return true;
  }

  // Don't waste GAIN_CLOCK_TIME when extensions are maxed or clock is still > 14:00
  if (def.effects.some((e) => e.type === 'GAIN_CLOCK_TIME') && def.type !== 'CREATURE') {
    if (
      ai.timeExtensionsUsed >= MAX_TIME_EXTENSIONS_PER_MATCH ||
      state.clock.remainingMs.ai > MATCH_CLOCK_MS - 60_000
    ) {
      return true;
    }
  }

  if(def.type!=='CREATURE'&&def.effects.length>0&&def.effects.every(e=>e.type==='APPLY_STATUS'&&e.status==='freeze')&&
     !enemyBoard.some(m=>!isFrozen(m.statuses)&&(!validTargets||isTargetInList(validTargets,{kind:'MINION',instanceId:m.instanceId})))) return true;
  for (const effect of def.effects) {
    if (effect.type === 'EXCALIBUR_CHOICE' && enemyBoard.length === 0) return true;
    if (effect.type === 'AOE_ENEMY_MINIONS' && def.type !== 'CREATURE' && enemyBoard.length === 0) {
      return true;
    }
    if (effect.type === 'TAP_ALL_ENEMIES' && def.type !== 'CREATURE' && enemyBoard.every((m) => m.tapped)) {
      return true;
    }
    if (effect.type === 'BUFF_ALL_FRIENDLY' && def.type !== 'CREATURE' && aiBoard.length === 0) {
      return true;
    }
    if (effect.type === 'DRAW_CARDS' && def.type !== 'CREATURE') {
      if (ai.deck.length === 0) return true;
    }
    if (effect.type === 'X_DRAW' && def.type !== 'CREATURE') {
      if (ai.deck.length === 0) return true;
    }
    if (effect.type === 'TAP_MINION' && def.type !== 'CREATURE') {
      if (enemyBoard.every((m) => m.tapped)) return true;
    }
    if (effect.type === 'PHASE_OUT_RETURN' && def.type !== 'CREATURE' && aiBoard.length === 0) {
      return true;
    }
    if (effect.type === 'SWAP_ATK_HP' && def.type !== 'CREATURE') {
      const hasWorthwhileSwap = [...aiBoard, ...enemyBoard].some((m) => m.health > m.attack + 1);
      if (!hasWorthwhileSwap) return true;
    }
    if (effect.type === 'MANA_CONVERSION' && def.type !== 'CREATURE') {
      if (getTotalAvailableMana(ai.maxManaPool) <= 2) return true;
    }
  }

  if (
    def.targetRequirement === 'ANY_MINION' &&
    def.effects.some((e) => e.type === 'BOUNCE_MINION' || e.type === 'DESTROY_MINION')
  ) {
    const validEnemyIds = new Set(enemyBoard.map((m) => m.instanceId));
    const hasLegalEnemyTarget =
      validTargets !== undefined
        ? validTargets.some((t) => t.kind === 'MINION' && validEnemyIds.has(t.instanceId))
        : enemyBoard.length > 0;
    if (!hasLegalEnemyTarget) {
      return true;
    }
  }

  if (def.id === 'giant_growth' && aiBoard.length === 0) {
    return true;
  }

  if (def.id === 'blood_ritual') {
    const fodder = selectBestSacrificeTarget(state, aiBoard);
    if (!fodder) return true;
    if (aiBoard.length === 1 && getCreatureValueScore(state, fodder) > 8) return true;
  }

  return false;
}

/** A high-stat creature is not always the most important one to remove. */
function removalThreatScore(state:GameState,minion:MinionInstance):number {
  const eff=getEffectiveCreatureStats(state,minion);
  const value=getCreatureValueScore(state,minion);
  if (isFrozen(minion.statuses) || creatureSleepStacks(minion)>0 ||
      (minion.cannotFightThroughTurn??-1)>=state.turnNumber+1) return value-12;
  if (eff.keywords.includes('WALL') || eff.attack<=0) return value-5;
  const allies=getBoardMinions(state.players.ai);
  const open=allies.every(blocker=>!canBlockAttacker(blocker,minion,state));
  const lethal=open && eff.attack >= state.players.ai.hero.hp +
    (eff.keywords.includes('ARMOR_PIERCE')?0:state.players.ai.hero.armor);
  return value+(lethal?28:open?Math.min(eff.attack,7):0);
}

function pickTargetForEffects(
  state: GameState,
  req: TargetRequirement,
  effects: readonly CardEffect[],
  validTargets: readonly TargetRef[],
  xValue = 0,
  sourceMinionId?: string,
): TargetRef | undefined {
  if (validTargets.length === 0) return undefined;

  const ai = state.players.ai;
  const enemy = state.players.player;
  const aiBoard = getBoardMinions(ai);
  const enemyBoard = getBoardMinions(enemy);
  const legalEnemyBoard = enemyBoard.filter((m) =>
    isTargetInList(validTargets, { kind: 'MINION', instanceId: m.instanceId }),
  );

  if (effects.some((e) => e.type === 'SACRIFICE_FRIENDLY_FOR' || e.type==='HYDRA_QUEEN_SACRIFICE')) {
    const legalAllies = aiBoard.filter((m) =>
      isTargetInList(validTargets, { kind: 'MINION', instanceId: m.instanceId }));
    const sac = selectBestSacrificeTarget(state, legalAllies, sourceMinionId);
    if (sac) {
      const ref: TargetRef = { kind: 'MINION', instanceId: sac.instanceId };
      if (isTargetInList(validTargets, ref)) return ref;
    }
    return validTargets[0];
  }

  if (effects.some((e) => e.type === 'SWAP_ATK_HP')) {
    const friendlyGain = aiBoard
      .filter((m) => isTargetInList(validTargets, { kind: 'MINION', instanceId: m.instanceId }))
      .sort((a, b) => (b.health - b.attack) - (a.health - a.attack))[0];
    if (friendlyGain && friendlyGain.health > friendlyGain.attack) {
      return { kind: 'MINION', instanceId: friendlyGain.instanceId };
    }
    const enemyWeak = legalEnemyBoard.sort((a, b) => (b.attack - b.health) - (a.attack - a.health))[0];
    if (enemyWeak) {
      return { kind: 'MINION', instanceId: enemyWeak.instanceId };
    }
    return validTargets[0];
  }

  if (effects.some((e) => e.type === 'PHASE_OUT_RETURN')) {
    const bestFriendly = selectBestFriendlyBuffTarget(state, aiBoard);
    if (bestFriendly) {
      const ref: TargetRef = { kind: 'MINION', instanceId: bestFriendly.instanceId };
      if (isTargetInList(validTargets, ref)) return ref;
    }
    return validTargets[0];
  }

  if (
    req === 'FRIENDLY_MINION' ||
    req === 'FRIENDLY' ||
    effects.some(
      (e) =>
        e.type === 'TEMP_BUFF_MINION' ||
        e.type === 'BUFF_MINION' ||
        e.type === 'SPEND_CLOCK_BUFF' ||
        e.type === 'HEAL_TARGET',
    )
  ) {
    const best = selectBestFriendlyBuffTarget(state, aiBoard);
    if (best) {
      const ref: TargetRef = { kind: 'MINION', instanceId: best.instanceId };
      if (isTargetInList(validTargets, ref)) return ref;
    }
    return validTargets[0];
  }

  if (effects.some((e) => e.type === 'DESTROY_MINION' || e.type === 'BOUNCE_MINION' || e.type === 'PUT_CREATURE_UNDER_DECK' ||
    (e.type === 'MOVE_CREATURE_ADJACENT' && req === 'ENEMY_MINION') ||
    (e.type === 'PHASE_TARGET_UNTIL_OWNER_TURN' && req === 'ENEMY_MINION'))) {
    const topEnemy = [...legalEnemyBoard].sort(
      (a, b) => removalThreatScore(state, b) - removalThreatScore(state, a),
    )[0];
    if (topEnemy) {
      return { kind: 'MINION', instanceId: topEnemy.instanceId };
    }
    return validTargets[0];
  }

  if (effects.some((e) => e.type === 'TAP_MINION')) {
    const untappedEnemy = legalEnemyBoard
      .filter((m) => !m.tapped)
      .sort((a, b) => getCreatureValueScore(state, b) - getCreatureValueScore(state, a))[0];
    const anyEnemy = [...legalEnemyBoard].sort(
      (a, b) => getCreatureValueScore(state, b) - getCreatureValueScore(state, a),
    )[0];
    const chosen = untappedEnemy ?? anyEnemy;
    if (chosen) {
      return { kind: 'MINION', instanceId: chosen.instanceId };
    }
    return validTargets[0];
  }

  if (effects.some((e) => e.type === 'APPLY_STATUS')) {
    const statusEff = effects.find((e) => e.type === 'APPLY_STATUS');
    if (statusEff && statusEff.type === 'APPLY_STATUS') {
      if (statusEff.status === 'wet') {
        const ranked = [...legalEnemyBoard].map(m=>({m,gain:presetWetTargetGain(state,m,statusEff.amount)}))
          .sort((a,b)=>b.gain-a.gain || removalThreatScore(state,b.m)-removalThreatScore(state,a.m));
        if (ranked[0]?.gain>0) return {kind:'MINION',instanceId:ranked[0].m.instanceId};
      }

      if (statusEff.status === 'freeze') {
        // Ordinary Freeze is probabilistic; reapplying an existing Freeze has no effect.
        const freezeValue=(m:MinionInstance)=>isFrozen(m.statuses)?-1:
          Math.max(0,getCreatureValueScore(state,m)+(m.statuses.wet>0?4:0)+(m.tapped?-2:3))
            * creatureFreezeChance(m.statuses)/100;
        const bestFreeze=[...legalEnemyBoard].sort((a,b)=>freezeValue(b)-freezeValue(a))[0];
        if (bestFreeze) return { kind: 'MINION', instanceId: bestFreeze.instanceId };
      }

      if (statusEff.status === 'burn') {
        // Prioritize live Burn stacks and never prefer an immune target for Burn alone.
        const nearCombust = legalEnemyBoard
          .filter((m) => m.statuses.burn >= 1 && (m.statuses.burnImmunityOwnerTurns ?? 0) === 0)
          .sort((a, b) => b.statuses.burn - a.statuses.burn)[0];
        if (nearCombust) return { kind: 'MINION', instanceId: nearCombust.instanceId };
        if (
          (req === 'ANY' || req === 'ENEMY') &&
          (state.players.player.hero.statuses.burnImmunityOwnerTurns ?? 0) === 0 &&
          isTargetInList(validTargets, { kind: 'HERO', playerId: 'player' })
        ) {
          return { kind: 'HERO', playerId: 'player' };
        }
      }

      if (req === 'ENEMY' && statusEff.status === 'poison') {
        const tanky = [...legalEnemyBoard].sort((a, b) => {
          const effA = getEffectiveCreatureStats(state, a);
          const effB = getEffectiveCreatureStats(state, b);
          return (effB.armor * 2 + effB.health) - (effA.armor * 2 + effA.health);
        })[0];
        if (tanky && getCreatureValueScore(state, tanky) >= 6) {
          return { kind: 'MINION', instanceId: tanky.instanceId };
        }
        return { kind: 'HERO', playerId: 'player' };
      }

      const topEnemy = [...legalEnemyBoard].sort(
        (a, b) => getCreatureValueScore(state, b) - getCreatureValueScore(state, a),
      )[0];
      if (topEnemy) {
        return { kind: 'MINION', instanceId: topEnemy.instanceId };
      }
    }
  }

  let rawDmg = 0;
  for (const e of effects) {
    if (e.type === 'DAMAGE' || e.type === 'DRAIN_TARGET') rawDmg += e.amount;
    if (e.type === 'X_DAMAGE') rawDmg += xValue * e.multiplier;
    if (e.type === 'MANA_CONVERSION') rawDmg += e.maxSacrifice * e.damagePerMana;
  }
  if (rawDmg <= 0) rawDmg = 1;

  if (
    (req === 'ANY' || req === 'ENEMY') &&
    getEffectiveDamageDealt(rawDmg, enemy.hero.armor, enemy.hero.statuses.laceration) >= enemy.hero.hp &&
    isTargetInList(validTargets, { kind: 'HERO', playerId: 'player' })
  ) {
    return { kind: 'HERO', playerId: 'player' };
  }

  const killableEnemy = legalEnemyBoard
    .filter((m) => {
      const eff = getEffectiveCreatureStats(state, m);
      return getEffectiveDamageDealt(rawDmg, eff.armor, m.statuses.laceration) >= eff.health;
    })
    .sort((a, b) => removalThreatScore(state, b) - removalThreatScore(state, a))[0];

  if (killableEnemy) {
    return { kind: 'MINION', instanceId: killableEnemy.instanceId };
  }

  if (req === 'ENEMY_MINION' || (req==='ANY_MINION'&&effects.some(e=>e.type==='DAMAGE'))) {
    const topThreat = [...legalEnemyBoard].sort(
      (a, b) => getCreatureValueScore(state, b) - getCreatureValueScore(state, a),
    )[0];
    if (topThreat) {
      return { kind: 'MINION', instanceId: topThreat.instanceId };
    }
    return validTargets[0];
  }

  if ((req === 'ANY' || req === 'ENEMY') && isTargetInList(validTargets, { kind: 'HERO', playerId: 'player' })) {
    return { kind: 'HERO', playerId: 'player' };
  }

  return validTargets[0];
}

function pickPoisonMushroomTarget(state: GameState): MinionInstance | undefined {
  if (!getBoardMinions(state.players.player).length) return undefined;
  const candidates=getBoardMinions(state.players.ai).filter(m=>{
    const def=findCardDef(m.cardId);
    return !m.statuses.poison && !hasKeyword(m,'INFLICT_POISON',state) && !m.summoningSickness &&
      !m.tapped && !m.statuses.sleep && !isFrozen(m.statuses) &&
      getEffectiveCreatureStats(state,m).attack>0 && !hasKeyword(m,'WALL',state) &&
      !hasKeyword(m,'FLYING',state) && (def?.cost??99)<=4;
  });
  return candidates.sort((a,b)=>Number(hasKeyword(b,'FINAL_TRIGGER',state))-Number(hasKeyword(a,'FINAL_TRIGGER',state)) ||
    (findCardDef(a.cardId)?.cost??0)-(findCardDef(b.cardId)?.cost??0))[0];
}

function pickTargetForMainCard(
  state: GameState,
  cardInfo: PlayableCardInfo,
): TargetRef | undefined {
  if (!cardInfo.requiresTarget) return undefined;
  if (cardInfo.def.id==='dec13-green-005') {
    const candidate=pickPoisonMushroomTarget(state);
    return candidate ? {kind:'MINION',instanceId:candidate.instanceId} : undefined;
  }
  const validTargets = mainCardTargets(state,cardInfo);
  const id=cardInfo.def.id;
  const preferred=(units:MinionInstance[],value:(m:MinionInstance)=>number)=>{
    let best:TargetRef|undefined, rank=0;
    for(const m of units){
      const target:TargetRef={kind:'MINION',instanceId:m.instanceId};
      if(!isTargetInList(validTargets,target))continue;
      const v=value(m);
      if(v>rank){best=target;rank=v;}
    }
    return best;
  };
  const own=state.players.ai;
  const foe=state.players.player;
  const direct=cardInfo.def.effects.find(e=>e.type==='DAMAGE'||e.type==='DRAIN_TARGET');
  const face:TargetRef={kind:'HERO',playerId:'player'};
  if(direct&&isTargetInList(validTargets,face)&&
     getEffectiveDamageDealt(direct.amount,foe.hero.armor,foe.hero.statuses.laceration)>=foe.hero.hp)return face;
  // A low-value blocker may be the only answer to a lethal flying attack.
  if(state.turnStep==='MAIN_1'&&state.aiDifficulty==='hard'&&
     (direct||cardInfo.def.effects.some(e=>e.type==='DESTROY_MINION'||e.type==='TAP_MINION'||
       e.type==='BOUNCE_MINION'||(e.type==='APPLY_STATUS'&&e.status==='freeze')))){
    const guards=getBoardMinions(foe).filter(b=>!b.tapped&&!isFrozen(b.statuses));
    const hitters=getBoardMinions(own).filter(m=>canAttackCreature(state,'ai',m.instanceId).valid&&!diesToBleedOnCombat(state,m))
      .map(m=>({atk:getEffectiveCreatureStats(state,m).attack,blocks:guards.filter(b=>canBlockAttacker(b,m,state))}));
    const need=getEffectiveHeroSurvivability(foe.hero)-hitters.reduce((v,x)=>v+(x.blocks.length?0:x.atk),0);
    if(need>0){
      const unlock=preferred(guards,b=>{
        const stats=getEffectiveCreatureStats(state,b);
        if(direct&&getEffectiveDamageDealt(direct.amount,stats.armor,b.statuses.laceration)<stats.health)return 0;
        const freed=hitters.reduce((v,x)=>v+(x.blocks.length===1&&x.blocks[0]===b?x.atk:0),0);
        return freed>=need?freed:0;
      });
      if(unlock)return unlock;
    }
  }
  if(id==='dec13-ember-009'||id==='ex-multi-021'||id==='ex-red-023'||id==='dec13-green-020'){
    const choice=preferred(getBoardMinions(state.players.player),m=>{
      const stats=getEffectiveCreatureStats(state,m);
      const raw=id==='dec13-ember-009'?Math.min(m.statuses.burn*2,6):
        id==='dec13-green-020'?3:m.statuses.burn?4:2;
      const hit=getEffectiveDamageDealt(raw,stats.armor,m.statuses.laceration);
      return hit>=stats.health?40+stats.attack+stats.health:hit*2;
    });
    if(choice)return choice;
  }
  if(id==='time_investment'||id==='glo-grn-024'){
    const guards=getBoardMinions(state.players.player).filter(m=>!m.tapped&&!isFrozen(m.statuses));
    const choice=preferred(getBoardMinions(own),m=>{
      if(!canAttackCreature(state,'ai',m.instanceId).valid||diesToBleedOnCombat(state,m))return 0;
      const stats=getEffectiveCreatureStats(state,m);
      const open=!guards.some(b=>canBlockAttacker(b,m,state));
      return (open?35:stats.keywords.includes('TRAMPLE')?16:0)+stats.attack+1;
    });
    if(choice)return choice;
  }
  if((id==='red-rework-flame-wizard'||id==='searing_ignition')&&
     own.hand.some(c=>['dec13-ember-009','ex-multi-021','ex-red-023'].includes(c.cardId))){
    const choice=preferred(getBoardMinions(state.players.player),m=>{
      const stats=getEffectiveCreatureStats(state,m);
      const hp=stats.health+stats.armor-(id==='searing_ignition'?1:0);
      if(hp<=0)return 0;
      const reach=own.hand.some(c=>c.cardId==='ex-multi-021'||c.cardId==='ex-red-023')?4:2;
      return (hp<=reach?30:0)+(m.statuses.burn?0:6)+Math.min(12,stats.attack);
    });
    if(choice)return choice;
  }

  return pickTargetForEffects(
    state,
    cardInfo.def.targetRequirement,
    cardInfo.def.effects,
    validTargets,
    cardInfo.xValue,
  );
}

function selectAttackers(state: GameState, difficulty: AiDifficulty): string[] {
  const ai = state.players.ai;
  const enemy = state.players.player;
  const aiBoard = getBoardMinions(ai);
  const enemyBoard = getBoardMinions(enemy);

  const ready = aiBoard.filter(
    (m) =>
      canAttackCreature(state, 'ai', m.instanceId).valid &&
      !diesToBleedOnCombat(state, m),
  );
  if (ready.length === 0) return [];

  const untappedBlockers = enemyBoard.filter((m) => !m.tapped && !isFrozen(m.statuses));
  const enemyEffectiveHp = getEffectiveHeroSurvivability(enemy.hero);

  let guaranteedUnblockedDmg = 0;
  const unblockableIds: string[] = [];
  for (const att of ready) {
    const effAtt = getEffectiveCreatureStats(state, att);
    const canBeBlocked = untappedBlockers.some((blk) => canBlockAttacker(blk, att, state));
    if (!canBeBlocked && effAtt.attack > 0) {
      guaranteedUnblockedDmg += effAtt.attack;
      unblockableIds.push(att.instanceId);
    }
  }
  if (guaranteedUnblockedDmg >= enemyEffectiveHp) {
    return unblockableIds;
  }

  if (ready.length > untappedBlockers.length) {
    const sortedAttacks = ready
      .map((m) => getEffectiveCreatureStats(state, m).attack)
      .sort((a, b) => b - a);
    const worstCaseUnblocked = sortedAttacks
      .slice(untappedBlockers.length)
      .reduce((s, a) => s + a, 0);
    if (worstCaseUnblocked >= enemyEffectiveHp) {
      return ready.map((m) => m.instanceId);
    }
  }

  if (difficulty === 'normal') {
    return ready
      .filter((att) => {
        const effAtt = getEffectiveCreatureStats(state, att);
        if (effAtt.attack <= 0) return false;
        const wearHp = getCombatWearHealthDelta(state,att, 'ATTACK');
        if (effAtt.health - getBleedDamageOnCombat(att) + wearHp <= 0) return false;

        const legalBlockers = untappedBlockers.filter((b) => canBlockAttacker(b, att, state));
        if (legalBlockers.length === 0) return true;
        if (hasKeyword(att, 'VIGILANCE', state)) return true;

        const attPostBleedHp = effAtt.health - getBleedDamageOnCombat(att);
        return !legalBlockers.some((b) => {
          if (diesToBleedOnCombat(state, b)) return false;
          const effB = getEffectiveCreatureStats(state, b);
          const dmgToAtt = getEffectiveDamageDealt(effB.attack, effAtt.armor, att.statuses.laceration);
          const dmgToBlk = getEffectiveDamageDealt(effAtt.attack, effB.armor, b.statuses.laceration);
          const attDies = dmgToAtt >= attPostBleedHp;
          const blkDies = hasKeyword(att, 'DEATHTOUCH', state)
            ? dmgToBlk > 0
            : dmgToBlk >= effB.health - getBleedDamageOnCombat(b);
          return attDies && !blkDies;
        });
      })
      .map((m) => m.instanceId);
  }

  const chosen: string[] = [];
  for (const att of ready) {
    const effAtt = getEffectiveCreatureStats(state, att);
    if (effAtt.attack <= 0) continue;

    const attBleed = getBleedDamageOnCombat(att);
    const attWearHp = getCombatWearHealthDelta(state,att, 'ATTACK');
    const attPostBleedHp = effAtt.health - attBleed;

    const legalBlockers = untappedBlockers.filter((b) => canBlockAttacker(b, att, state));
    if (legalBlockers.length === 0) {
      chosen.push(att.instanceId);
      continue;
    }

    const attFs = hasKeyword(att, 'FIRST_STRIKE', state);
    const attDt = hasKeyword(att, 'DEATHTOUCH', state);
    const attVig = hasKeyword(att, 'VIGILANCE', state);

    let badBlockExists = false;
    for (const blk of legalBlockers) {
      if (diesToBleedOnCombat(state, blk)) continue;

      const effBlk = getEffectiveCreatureStats(state, blk);
      const blkBleed = getBleedDamageOnCombat(blk);
      const blkPostBleedHp = effBlk.health - blkBleed;

      const blkFs = hasKeyword(blk, 'FIRST_STRIKE', state);
      const blkDt = hasKeyword(blk, 'DEATHTOUCH', state);

      const dmgAttToBlk = getEffectiveDamageDealt(effAtt.attack, effBlk.armor, blk.statuses.laceration);
      const dmgBlkToAtt = getEffectiveDamageDealt(effBlk.attack, effAtt.armor, att.statuses.laceration);

      const attKillsBlk = (attDt && dmgAttToBlk > 0) || dmgAttToBlk >= blkPostBleedHp;
      const blkKillsAtt =
        (blkDt && dmgBlkToAtt > 0) || dmgBlkToAtt - attWearHp >= attPostBleedHp;

      if (attFs && !blkFs && attKillsBlk) continue;
      if (blkFs && !attFs && blkKillsAtt) {
        badBlockExists = true;
        break;
      }
      if (blkKillsAtt && !attKillsBlk) {
        badBlockExists = true;
        break;
      }
      if (blkKillsAtt && attKillsBlk) {
        if (getCreatureValueScore(state, att) > getCreatureValueScore(state, blk) + 2 && !attVig) {
          badBlockExists = true;
          break;
        }
      }
    }

    if (!badBlockExists || (ready.length >= untappedBlockers.length + 2 && effAtt.attack >= 2)) {
      chosen.push(att.instanceId);
    }
  }

  return chosen;
}

function selectBlockers(state: GameState, difficulty: AiDifficulty, side: PlayerId = 'ai'): Record<string, string[]> {
  const assignments: Record<string, string[]> = {};
  if (!state.combat) return assignments;

  const ai = state.players[side];
  const enemy = state.players[side === 'ai' ? 'player' : 'ai'];
  const aiBoard = getBoardMinions(ai);
  const enemyBoard = getBoardMinions(enemy);

  const attackers = state.combat.attackers
    .map((id) => enemyBoard.find((m) => m.instanceId === id))
    .filter((m): m is MinionInstance => m !== undefined);

  for (const att of attackers) {
    assignments[att.instanceId] = [];
  }

  // WALL and SLEEP creatures CAN block; frozen and tapped CANNOT block
  const availableBlockers = aiBoard.filter((m) => !m.tapped && !isFrozen(m.statuses));
  if (availableBlockers.length === 0 || attackers.length === 0) {
    return assignments;
  }

  const usedBlockers = new Map<string,number>();
  const exhausted = (m:MinionInstance) => (usedBlockers.get(m.instanceId) ?? 0) >= (hasKeyword(m,'TITAN',state)?2:1);
  const markBlocker = (m:MinionInstance) => usedBlockers.set(m.instanceId,(usedBlockers.get(m.instanceId) ?? 0)+1);
  const blockedAttackers = new Set<string>();

  const sortedAttackers = [...attackers].sort((a, b) => {
    const effA = getEffectiveCreatureStats(state, a);
    const effB = getEffectiveCreatureStats(state, b);
    const defA = findCardDef(a.cardId);
    const defB = findCardDef(b.cardId);
    const statusA = defA?.onDamageStatuses ? 3 : 0;
    const statusB = defB?.onDamageStatuses ? 3 : 0;
    const scoreA =
      effA.attack * 2 +
      statusA +
      (hasKeyword(a, 'TRAMPLE', state) ? 3 : 0) +
      (hasKeyword(a, 'LIFELINK', state) ? 2 : 0) +
      (hasKeyword(a, 'FLYING', state) ? 1 : 0);
    const scoreB =
      effB.attack * 2 +
      statusB +
      (hasKeyword(b, 'TRAMPLE', state) ? 3 : 0) +
      (hasKeyword(b, 'LIFELINK', state) ? 2 : 0) +
      (hasKeyword(b, 'FLYING', state) ? 1 : 0);
    return scoreB - scoreA;
  });

  // Pass 1: Profitable blocks (WALL defenders excel at stalling!)
  for (const att of sortedAttackers) {
    const effAtt = getEffectiveCreatureStats(state, att);
    const attFs = hasKeyword(att, 'FIRST_STRIKE', state);
    const attDt = hasKeyword(att, 'DEATHTOUCH', state);

    let bestBlk: MinionInstance | null = null;
    let bestScore = 0;

    for (const blk of availableBlockers) {
      if (exhausted(blk)) continue;
      if (!canBlockAttacker(blk, att, state)) continue;
      if (diesToBleedOnCombat(state, blk)) continue;

      const effBlk = getEffectiveCreatureStats(state, blk);
      const blkPostBleedHp = effBlk.health - getBleedDamageOnCombat(blk);
      const blkWearHp = getCombatWearHealthDelta(state,blk, 'BLOCK');

      const blkFs = hasKeyword(blk, 'FIRST_STRIKE', state);
      const blkDt = hasKeyword(blk, 'DEATHTOUCH', state);

      const dmgBlkToAtt = getEffectiveDamageDealt(effBlk.attack, effAtt.armor, att.statuses.laceration);
      const dmgAttToBlk = getEffectiveDamageDealt(effAtt.attack, effBlk.armor, blk.statuses.laceration);

      const blkCanKillAtt = (blkDt && dmgBlkToAtt > 0) || dmgBlkToAtt >= effAtt.health;
      const attCanKillBlk =
        (attDt && dmgAttToBlk > 0) || dmgAttToBlk - blkWearHp >= blkPostBleedHp;

      const blkKillsFirst = blkFs && !attFs && blkCanKillAtt;
      const attKillsFirst = attFs && !blkFs && attCanKillBlk;
      const blkKillsAtt = !attKillsFirst && blkCanKillAtt;
      const attKillsBlk = !blkKillsFirst && attCanKillBlk;

      const wallBonus = hasKeyword(blk, 'WALL', state) ? 12 : 0;

      let score = 0;
      if (blkKillsAtt && !attKillsBlk) {
        score = 100 + getCreatureValueScore(state, att) * 2 - effBlk.attack + wallBonus;
      } else if (blkKillsAtt && attKillsBlk) {
        const valDiff = getCreatureValueScore(state, att) - getCreatureValueScore(state, blk);
        if (valDiff >= 0 || (blkDt && effAtt.attack >= 3)) {
          score = 50 + valDiff * 3;
        }
      } else if (!attKillsBlk && !hasKeyword(att, 'TRAMPLE', state) && effAtt.attack >= 2) {
        score = 20 + effAtt.attack + wallBonus;
      }

      if (score > bestScore) {
        bestScore = score;
        bestBlk = blk;
      }
    }

    if (bestBlk) {
      assignments[att.instanceId].push(bestBlk.instanceId);
      markBlocker(bestBlk);
      blockedAttackers.add(att.instanceId);
    }
  }

  // Pass 2 (Hard AI): 2-creature Multi-Block
  if (difficulty === 'hard') {
    for (const att of sortedAttackers) {
      if (blockedAttackers.has(att.instanceId)) continue;
      const effAtt = getEffectiveCreatureStats(state, att);
      if (effAtt.attack < 4 && !hasKeyword(att, 'LIFELINK', state)) continue;

      const candidates = availableBlockers
        .filter(
          (b) =>
            !exhausted(b) &&
            canBlockAttacker(b, att, state) &&
            !diesToBleedOnCombat(state, b),
        )
        .sort(
          (a, b) =>
            getEffectiveCreatureStats(state, a).attack -
            getEffectiveCreatureStats(state, b).attack,
        );

      if (candidates.length < 2) continue;

      for (let i = 0; i < candidates.length; i++) {
        let foundPair = false;
        for (let j = i + 1; j < candidates.length; j++) {
          const b1 = candidates[i];
          const b2 = candidates[j];
          const effB1 = getEffectiveCreatureStats(state, b1);
          const effB2 = getEffectiveCreatureStats(state, b2);

          const attFs = hasKeyword(att, 'FIRST_STRIKE', state);
          const attDt = hasKeyword(att, 'DEATHTOUCH', state);
          const b1Fs = hasKeyword(b1, 'FIRST_STRIKE', state);
          const b2Fs = hasKeyword(b2, 'FIRST_STRIKE', state);

          const b1PostBleedHp = effB1.health - getBleedDamageOnCombat(b1);
          const b2PostBleedHp = effB2.health - getBleedDamageOnCombat(b2);

          const b1LethalNeeded = attDt
            ? Math.max(1, effB1.armor + 1 - b1.statuses.laceration)
            : b1PostBleedHp <= 0
              ? 0
              : Math.max(1, b1PostBleedHp + effB1.armor - b1.statuses.laceration);
          const b2LethalNeeded = attDt
            ? Math.max(1, effB2.armor + 1 - b2.statuses.laceration)
            : b2PostBleedHp <= 0
              ? 0
              : Math.max(1, b2PostBleedHp + effB2.armor - b2.statuses.laceration);

          const attFsRem = attFs ? Math.max(0, effAtt.attack - b1LethalNeeded) : 0;
          const b1DiesInFs = attFs && effAtt.attack > 0 && effAtt.attack >= b1LethalNeeded;
          const b2DiesInFs = attFs && attFsRem > 0 && attFsRem >= b2LethalNeeded;

          const b1Strikes = b1Fs || !b1DiesInFs;
          const b2Strikes = b2Fs || !b2DiesInFs;
          const b1LethalDt =
            b1Strikes &&
            effB1.attack > 0 &&
            hasKeyword(b1, 'DEATHTOUCH', state) &&
            getEffectiveDamageDealt(effB1.attack, effAtt.armor, att.statuses.laceration) > 0;
          const b2LethalDt =
            b2Strikes &&
            effB2.attack > 0 &&
            hasKeyword(b2, 'DEATHTOUCH', state) &&
            getEffectiveDamageDealt(effB2.attack, effAtt.armor, att.statuses.laceration) > 0;

          const combinedRaw = (b1Strikes ? effB1.attack : 0) + (b2Strikes ? effB2.attack : 0);
          const combinedEffective =
            (b1Strikes ? getEffectiveDamageDealt(effB1.attack, effAtt.armor, att.statuses.laceration) : 0) +
            (b2Strikes ? getEffectiveDamageDealt(effB2.attack, effAtt.armor, att.statuses.laceration) : 0);

          if (b1LethalDt || b2LethalDt || (combinedRaw > 0 && combinedEffective >= effAtt.health)) {
            const attVal = getCreatureValueScore(state, att);
            const sacVal = getCreatureValueScore(state, b1);
            if (attVal >= sacVal) {
              assignments[att.instanceId].push(b1.instanceId, b2.instanceId);
              markBlocker(b1);
              markBlocker(b2);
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

  // Pass 3: Prevent lethal damage by chump blocking
  const calcRemainingHpDamage = (): number => {
    let armorLeft = Math.max(0, ai.hero.armor);
    let hpDmg = 0;

    const takeHeroStrike = (raw: number) => {
      if (raw <= 0) return;
      const eff = raw + Math.max(0, ai.hero.statuses.laceration);
      const absorbed = Math.min(armorLeft, eff);
      armorLeft -= absorbed;
      hpDmg += eff - absorbed;
    };

    for (const att of attackers) {
      const effAtt = getEffectiveCreatureStats(state, att);
      const assignedIds = assignments[att.instanceId] ?? [];
      if (assignedIds.length === 0) {
        takeHeroStrike(effAtt.attack);
      } else if (hasKeyword(att, 'TRAMPLE', state)) {
        const survivingAssigned = assignedIds
          .map((id) => availableBlockers.find((b) => b.instanceId === id))
          .filter((b): b is MinionInstance => b !== undefined && !diesToBleedOnCombat(state, b));
        const totalBlkLethal = survivingAssigned.reduce((sum, blk) => {
          const effB = getEffectiveCreatureStats(state, blk);
          const needed = hasKeyword(att, 'DEATHTOUCH', state)
            ? Math.max(1, effB.armor + 1 - blk.statuses.laceration)
            : effB.health <= 0
              ? 0
              : Math.max(1, effB.health + effB.armor - blk.statuses.laceration);
          return sum + needed;
        }, 0);
        takeHeroStrike(Math.max(0, effAtt.attack - totalBlkLethal));
      }
    }
    return hpDmg;
  };

  while (calcRemainingHpDamage() >= ai.hero.hp) {
    const unblocked = sortedAttackers.filter((a) => !blockedAttackers.has(a.instanceId));
    if (unblocked.length === 0) break;

    let assignedAny = false;
    for (const att of unblocked) {
      const isTrample = hasKeyword(att, 'TRAMPLE', state);
      const chump = availableBlockers
        .filter((b) => {
          if (exhausted(b) || !canBlockAttacker(b, att, state)) return false;
          if (isTrample && diesToBleedOnCombat(state, b)) return false;
          return true;
        })
        .sort((a, b) => getCreatureValueScore(state, a) - getCreatureValueScore(state, b))[0];

      if (chump) {
        assignments[att.instanceId].push(chump.instanceId);
        markBlocker(chump);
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
  state: GameState,
  myCreature: MinionInstance,
  enemyCreature: MinionInstance,
  effect: { attack: number; health: number; grantKeywords?: Keyword[] },
  armorGrant = 0,
): boolean {
  const effMy = getEffectiveCreatureStats(state, myCreature);
  const effEnemy = getEffectiveCreatureStats(state, enemyCreature);

  const myFs = hasKeyword(myCreature, 'FIRST_STRIKE', state);
  const myDt = hasKeyword(myCreature, 'DEATHTOUCH', state);
  const enemyFs = hasKeyword(enemyCreature, 'FIRST_STRIKE', state);
  const enemyDt = hasKeyword(enemyCreature, 'DEATHTOUCH', state);
  const grantsFs = effect.grantKeywords?.includes('FIRST_STRIKE') ?? false;

  const dmgMyToEnemy = getEffectiveDamageDealt(effMy.attack, effEnemy.armor, enemyCreature.statuses.laceration);
  const dmgEnemyToMy = getEffectiveDamageDealt(effEnemy.attack, effMy.armor, myCreature.statuses.laceration);

  const myKillsBase = (myDt && dmgMyToEnemy > 0) || dmgMyToEnemy >= effEnemy.health;
  const enemyKillsBase = (enemyDt && dmgEnemyToMy > 0) || dmgEnemyToMy >= effMy.health;

  const myKillsFirst = myFs && !enemyFs && myKillsBase;
  const enemyKillsFirst = enemyFs && !myFs && enemyKillsBase;
  const currentlyDies = !myKillsFirst && enemyKillsBase;
  const currentlyKills = !enemyKillsFirst && myKillsBase;

  const buffedAtk = effMy.attack + effect.attack;
  const buffedHp = effMy.health + effect.health;
  const buffedArmor = effMy.armor + armorGrant;
  const buffedMyFs = grantsFs || myFs;

  const buffedDmgMyToEnemy = getEffectiveDamageDealt(buffedAtk, effEnemy.armor, enemyCreature.statuses.laceration);
  const buffedDmgEnemyToMy = getEffectiveDamageDealt(effEnemy.attack, buffedArmor, myCreature.statuses.laceration);

  const buffedMyKillsBase =
    (myDt && buffedDmgMyToEnemy > 0) || buffedDmgMyToEnemy >= effEnemy.health;
  const buffedEnemyKillsBase =
    (enemyDt && buffedDmgEnemyToMy > 0) || buffedDmgEnemyToMy >= buffedHp;

  const buffedMyKillsFirst = buffedMyFs && !enemyFs && buffedMyKillsBase;
  const buffedEnemyKillsFirst = enemyFs && !buffedMyFs && buffedEnemyKillsBase;

  const nowSurvives = buffedMyKillsFirst || !buffedEnemyKillsBase;
  const nowKills = !buffedEnemyKillsFirst && buffedMyKillsBase;

  return (currentlyDies && nowSurvives) || (!currentlyKills && nowKills && nowSurvives);
}

function chooseMultiCreaturePlay(state: GameState, card: PlayableCardInfo) {
  const targets = getMultiCreatureSelections(state, 'ai', card.instance.instanceId)[0];
  if (!targets || (targets.length === 0 && card.def.effects.length === 0)) return undefined;
  return targets;
}

// The engine stays deterministic for a replay: variation depends on the match
// seed and the current decision, without consuming the card-draw RNG stream.
function aiDecisionSeed(state: GameState): number {
  return state.rngState ^ Math.imul(state.nextEventNum, 0x9e3779b9);
}

function computeCombatTrickAction(state: GameState): GameAction {
  if (!state.combat) {
    return { type: 'PASS_COMBAT_TRICKS', playerId: 'ai' };
  }

  const ai = state.players.ai;
  const enemy = state.players.player;
  const aiBoard = getBoardMinions(ai);
  const enemyBoard = getBoardMinions(enemy);
  const combat = state.combat;
  const isAiAttacking = combat.attackingPlayer === 'ai';
  // Preserve tactical priority tiers, but vary the order of spells within a tier.
  const playable = shuffleWithRng(getPlayableCards(state, 'ai'), aiDecisionSeed(state)).items;
  const playableInstants = playable.filter(
    (c) => (c.def.type === 'INSTANT' || c.def.alsoCombatTricks) && !c.def.multiCreatureTargets && !c.def.cleanseModes,
  );

  // Only spend combat mana on multi-target cards tied to this fight, rather than
  // unfocused buffs. Main-phase scoring considers the remaining multi-target instants.
  for (const card of playable) {
    if (!card.def.multiCreatureTargets || card.def.castWindow !== 'COMBAT_TRICKS') continue;
    const targets = chooseMultiCreaturePlay(state, card);
    if (targets) return {
      type: 'PLAY_CARD', playerId: 'ai', instanceId: card.instance.instanceId, targets,
      ...(card.def.manaCost.hasX ? { xValue: card.xValue } : {}),
    };
  }

  const cleanse = playable
    .filter((card) => card.def.type === 'INSTANT' && card.def.cleanseModes)
    .flatMap((card) => {
      const choice = chooseCleanseMode(state, card);
      return choice ? [{ ...choice, instanceId: card.instance.instanceId }] : [];
    })
    .sort((a, b) => b.score - a.score)[0];
  if (cleanse && playableInstants.length === 0) return {
    type: 'PLAY_CARD', playerId: 'ai', instanceId: cleanse.instanceId,
    castMode: cleanse.castMode, target: cleanse.target,
  };
  if (playableInstants.length === 0) {
    return { type: 'PASS_COMBAT_TRICKS', playerId: 'ai' };
  }

  // 1. Immediate lethal burn spell
  for (const card of playableInstants) {
    const dmgEffect = card.def.effects.find(
      (e) => e.type === 'DAMAGE' || e.type === 'DRAIN_TARGET' || e.type === 'X_DAMAGE',
    );
    if (!dmgEffect) continue;

    let rawAmount = 0;
    if (dmgEffect.type === 'DAMAGE' || dmgEffect.type === 'DRAIN_TARGET') {
      rawAmount = dmgEffect.amount;
    } else if (dmgEffect.type === 'X_DAMAGE') {
      rawAmount = card.xValue * dmgEffect.multiplier;
    }

    if (
      rawAmount > 0 &&
      (card.def.targetRequirement === 'ANY' || card.def.targetRequirement === 'ENEMY') &&
      getEffectiveDamageDealt(rawAmount, enemy.hero.armor, enemy.hero.statuses.laceration) >=
        enemy.hero.hp
    ) {
      const target: TargetRef = { kind: 'HERO', playerId: 'player' };
      const xVal =
        dmgEffect.type === 'X_DAMAGE'
          ? Math.max(
              1,
              Math.ceil(
                getRawDamageToKill(enemy.hero.hp, enemy.hero.armor, enemy.hero.statuses.laceration) /
                  dmgEffect.multiplier,
              ),
            )
          : 0;
      const finalX = Math.min(card.xValue, xVal);
      if (canPlayCard(state, 'ai', card.instance.instanceId, finalX).valid) {
        return {
          type: 'PLAY_CARD',
          playerId: 'ai',
          instanceId: card.instance.instanceId,
          target,
          ...(card.def.manaCost.hasX ? { xValue: finalX } : {}),
        };
      }
    }
  }

  // 2. Buff tricks
  const buffTricks = playableInstants.filter((c) =>
    c.def.effects.some((e) => e.type === 'TEMP_BUFF_MINION'),
  );
  for (const trick of buffTricks) {
    const effect = trick.def.effects.find((e) => e.type === 'TEMP_BUFF_MINION');
    if (!effect || effect.type !== 'TEMP_BUFF_MINION') continue;
    const armorEff = trick.def.effects.find((e) => e.type === 'GAIN_ARMOR');
    const armorGrant = armorEff && armorEff.type === 'GAIN_ARMOR' ? armorEff.amount : 0;

    for (const attId of combat.attackers) {
      const blkIds = combat.blockers[attId] ?? [];
      if (blkIds.length === 0) continue;

      if (isAiAttacking) {
        const aiAtt = aiBoard.find((m) => m.instanceId === attId);
        const enemyBlk = enemyBoard.find((m) => m.instanceId === blkIds[0]);
        if (!aiAtt || !enemyBlk) continue;

        if (shouldCastBuffTrick(state, aiAtt, enemyBlk, effect, armorGrant)) {
          return {
            type: 'PLAY_CARD',
            playerId: 'ai',
            instanceId: trick.instance.instanceId,
            target: { kind: 'MINION', instanceId: aiAtt.instanceId },
          };
        }
      } else {
        const enemyAtt = enemyBoard.find((m) => m.instanceId === attId);
        const aiBlk = aiBoard.find((m) => m.instanceId === blkIds[0]);
        if (!enemyAtt || !aiBlk) continue;

        if (shouldCastBuffTrick(state, aiBlk, enemyAtt, effect, armorGrant)) {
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

  // 3. Removal / Damage Instants during combat
  const combatEnemyMinions = isAiAttacking
    ? Object.values(combat.blockers)
        .flat()
        .map((id) => enemyBoard.find((m) => m.instanceId === id))
        .filter((m): m is MinionInstance => m !== undefined)
    : combat.attackers
        .map((id) => enemyBoard.find((m) => m.instanceId === id))
        .filter((m): m is MinionInstance => m !== undefined);

  if (combatEnemyMinions.length > 0) {
    const doesAttackerDieToBlocker = (att: MinionInstance, blk: MinionInstance): boolean => {
      const effAtt = getEffectiveCreatureStats(state, att);
      const effBlk = getEffectiveCreatureStats(state, blk);
      const dmgAttToBlk = getEffectiveDamageDealt(effAtt.attack, effBlk.armor, blk.statuses.laceration);
      const dmgBlkToAtt = getEffectiveDamageDealt(effBlk.attack, effAtt.armor, att.statuses.laceration);

      const attKillsBlkFirst =
        hasKeyword(att, 'FIRST_STRIKE', state) &&
        !hasKeyword(blk, 'FIRST_STRIKE', state) &&
        ((hasKeyword(att, 'DEATHTOUCH', state) && dmgAttToBlk > 0) || dmgAttToBlk >= effBlk.health);
      if (attKillsBlkFirst) return false;
      return (hasKeyword(blk, 'DEATHTOUCH', state) && dmgBlkToAtt > 0) || dmgBlkToAtt >= effAtt.health;
    };

    if (isAiAttacking) {
      for (const card of playableInstants) {
        if (card.def.targetRequirement !== 'FRIENDLY_MINION' ||
            !card.def.effects.some(e => e.type === 'PHASE_TARGET_UNTIL_OWNER_TURN')) continue;
        const validTargets = getValidTargetsForCard(state, 'ai', card.instance.instanceId);
        const target = aiBoard
          .filter(att => combat.attackers.includes(att.instanceId) &&
            (combat.blockers[att.instanceId] ?? []).some(id =>
              combatEnemyMinions.some(blk => blk.instanceId === id && doesAttackerDieToBlocker(att, blk))) &&
            isTargetInList(validTargets, {kind: 'MINION', instanceId: att.instanceId}))
          .sort((a, b) => getCreatureValueScore(state, b) - getCreatureValueScore(state, a))[0];
        if (target) return {
          type: 'PLAY_CARD', playerId: 'ai', instanceId: card.instance.instanceId,
          target: {kind: 'MINION', instanceId: target.instanceId},
        };
      }
    }

    const removalTargets = isAiAttacking
      ? combatEnemyMinions.filter((blk) => {
          if (hasKeyword(blk, 'LIFELINK', state)) return true;
          const blockedAtt = combat.attackers
            .filter((attId) => (combat.blockers[attId] ?? []).includes(blk.instanceId))
            .map((attId) => aiBoard.find((m) => m.instanceId === attId))
            .find((m): m is MinionInstance => m !== undefined);
          return (
            blockedAtt !== undefined &&
            (hasKeyword(blockedAtt, 'TRAMPLE', state) ||
              doesAttackerDieToBlocker(blockedAtt, blk))
          );
        })
      : combatEnemyMinions;

    for (const card of playableInstants) {
      const validCardTargets = getValidTargetsForCard(state, 'ai', card.instance.instanceId);
      const legalRemoval = [...removalTargets]
        .filter((m) => isTargetInList(validCardTargets, { kind: 'MINION', instanceId: m.instanceId }))
        .sort((a, b) => getCreatureValueScore(state, b) - getCreatureValueScore(state, a))[0];

      if (
        legalRemoval &&
        card.def.effects.some(
          (e) =>
            e.type === 'DESTROY_MINION' ||
            e.type === 'BOUNCE_MINION' ||
            (e.type === 'PHASE_TARGET_UNTIL_OWNER_TURN' &&
              card.def.targetRequirement !== 'FRIENDLY_MINION'),
        )
      ) {
        return {
          type: 'PLAY_CARD',
          playerId: 'ai',
          instanceId: card.instance.instanceId,
          target: { kind: 'MINION', instanceId: legalRemoval.instanceId },
        };
      }

      const dmgEffect = card.def.effects.find(
        (e) => e.type === 'DAMAGE' || e.type === 'DRAIN_TARGET' || e.type === 'X_DAMAGE',
      );
      if (dmgEffect) {
        const rawAvail =
          dmgEffect.type === 'X_DAMAGE'
            ? card.xValue * dmgEffect.multiplier
            : dmgEffect.type === 'DAMAGE' || dmgEffect.type === 'DRAIN_TARGET'
              ? dmgEffect.amount
              : 0;
        const killable = [...combatEnemyMinions]
          .filter((m) => {
            const eff = getEffectiveCreatureStats(state, m);
            return (
              isTargetInList(validCardTargets, { kind: 'MINION', instanceId: m.instanceId }) &&
              getEffectiveDamageDealt(rawAvail, eff.armor, m.statuses.laceration) >= eff.health
            );
          })
          .sort((a, b) => getCreatureValueScore(state, b) - getCreatureValueScore(state, a))[0];

        if (killable) {
          const eff = getEffectiveCreatureStats(state, killable);
          const xNeeded =
            dmgEffect.type === 'X_DAMAGE'
              ? Math.max(
                  1,
                  Math.min(
                    card.xValue,
                    Math.ceil(
                      getRawDamageToKill(eff.health, eff.armor, killable.statuses.laceration) /
                        dmgEffect.multiplier,
                    ),
                  ),
                )
              : undefined;
          return {
            type: 'PLAY_CARD',
            playerId: 'ai',
            instanceId: card.instance.instanceId,
            target: { kind: 'MINION', instanceId: killable.instanceId },
            ...(xNeeded !== undefined ? { xValue: xNeeded } : {}),
          };
        }
      }
    }
  }

  // 4. Emergency survival shield
  if (!isAiAttacking) {
    let incomingRaw = 0;
    for (const attId of combat.attackers) {
      const att = enemyBoard.find((m) => m.instanceId === attId);
      if (!att) continue;
      const effAtt = getEffectiveCreatureStats(state, att);
      const blkIds = combat.blockers[attId] ?? [];
      if (blkIds.length === 0) {
        incomingRaw += effAtt.attack;
      } else if (hasKeyword(att, 'TRAMPLE', state)) {
        const totalBlkHp = blkIds
          .map((id) => aiBoard.find((b) => b.instanceId === id))
          .filter((b): b is MinionInstance => b !== undefined)
          .reduce((s, b) => {
            const eb = getEffectiveCreatureStats(state, b);
            return s + Math.max(0, eb.health + eb.armor - b.statuses.laceration);
          }, 0);
        incomingRaw += Math.max(0, effAtt.attack - totalBlkHp);
      }
    }

    if (incomingRaw >= ai.hero.hp + ai.hero.armor) {
      const aegis = playableInstants.find((c) => c.def.id === 'radiant_aegis_x');
      if (aegis) {
        return {
          type: 'PLAY_CARD',
          playerId: 'ai',
          instanceId: aegis.instance.instanceId,
          xValue: aegis.xValue,
        };
      }
    }
  }

  if (cleanse) return {
    type: 'PLAY_CARD', playerId: 'ai', instanceId: cleanse.instanceId,
    castMode: cleanse.castMode, target: cleanse.target,
  };
  return { type: 'PASS_COMBAT_TRICKS', playerId: 'ai' };
}

function scoreFieldCard(state: GameState, def: CardDefinition): number {
  const ai = state.players.ai;
  const aiBoard = getBoardMinions(ai);
  let score = 15 + def.cost * 1.8;

  if (def.fieldAura?.kind === 'MANA_BONUS_ON_PICK') score += 8;
  if (def.fieldAura?.kind === 'FRIENDLY_CREATURES_BUFF') score += 6 + aiBoard.length * 2.5;
  if (def.fieldAura?.kind === 'END_OF_TURN_ARMOR' || def.fieldAura?.kind === 'END_OF_TURN_DAMAGE') {
    score += 5;
  }
  if (def.fieldAura?.kind === 'HEALING_BONUS' || def.fieldAura?.kind === 'BURN_AMPLIFY') {
    score += 6;
  }
  if (
    def.effects.some(
      (e) =>
        e.type === 'SET_TIME_OF_DAY' &&
        e.timeOfDay !== state.timeOfDay &&
        state.dayNightShiftCooldownRounds === 0,
    )
  ) {
    score += 4;
  }
  return score;
}

function scoreBoardSlotPair(state: GameState, def: CardDefinition) {
  if (!def.boardSlotPair) return undefined;
  const grantArmor = def.effects.filter((effect) => effect.type === 'GAIN_ARMOR' &&
    effect.target === 'SELF_HERO' && (!effect.onlyWithEmptyFriendlyBoard || getBoardMinions(state.players.ai).length === 0))
    .reduce((total, effect) => total + (effect.type === 'GAIN_ARMOR' ? effect.amount : 0), 0);
  const bottomMinAttack = def.boardSlotPair.ownerOrdersBelowDeckMinAttack;
  return getBoardSlotPairOptions('ai', def.boardSlotPair, state).map((pair) => {
    const targets = new Set(getBoardSlotPairTargets(state, pair, def.boardSlotPair).map((target) => target.instanceId));
    let score = grantArmor;
    if (def.boardSlotPair?.scope==='TAPPED_FIELD') score+=pair.side==='ai'?6:-6;
    for (const side of ['player', 'ai'] as const) {
      for (const minion of getBoardMinions(state.players[side])) {
        if (!targets.has(minion.instanceId)) continue;
        const stats = getEffectiveCreatureStats(state, minion);
        let impact = def.boardSlotPair!.effects.reduce((sum, effect) => {
          if (effect.type === 'REDUCE_ATTACK') return sum + Math.min(effect.amount, stats.attack);
          if (effect.type === 'DAMAGE') {
            const damage = getEffectiveDamageDealt(effect.amount, stats.armor, stats.statuses.laceration);
            return sum + Math.min(damage, stats.health) + (damage >= stats.health ? 3 : 0);
          }
          return sum;
        }, 0);
        if (bottomMinAttack !== undefined && stats.attack >= bottomMinAttack) {
          impact += getCreatureValueScore(state, minion);
        }
        score += side === 'player' ? impact : -impact;
      }
    }
    return { pair, score };
  }).sort((a, b) => b.score - a.score)[0];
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
  const aiBoard = getBoardMinions(ai);
  const enemyBoard = getBoardMinions(enemy);
  const validTargets = cardInfo.requiresTarget
    ? mainCardTargets(state,cardInfo)
    : undefined;

  if (def.boardSlotPair) return scoreBoardSlotPair(state, def)?.score ?? -10;

  if (def.multiCreatureTargets) {
    const targets = chooseMultiCreaturePlay(state, cardInfo);
    return targets ? 2 + targets.length * 3 : -10;
  }

  if (def.id==='dec13-green-005') return willEnterCombat && pickPoisonMushroomTarget(state) ? 6 : -30;
  if (def.id==='dec13-green-009') {
    const free=getFreeBoardSlots(ai).length;
    return free>=2 ? free>=3 ? 24 : 13 : -25;
  }

  // Do not save a legal finishing spell for combat tricks or Main 2.
  const canTargetHero = validTargets?.some((t) => t.kind === 'HERO' && t.playerId === 'player');
  if (!def.manaCost.hasX && def.effects.some(e =>
    (e.type === 'AOE_ALL_ENEMIES' || (canTargetHero && (e.type === 'DAMAGE' || e.type === 'DRAIN_TARGET'))) &&
    getEffectiveDamageDealt(e.amount,enemy.hero.armor,enemy.hero.statuses.laceration) >= enemy.hero.hp)) {
    return 180;
  }

  if (isSpellPointlessInMain(state, def, validTargets)) {
    return -10;
  }

  // Hold a plain removal Instant when it cannot meaningfully swing the
  // current board. The lethal check above always wins over resource saving.
  if (difficulty==='normal' && def.type==='INSTANT' && def.effects.length===1 &&
      !def.manaCost.hasX && enemy.hero.hp>8 && ai.hero.hp+ai.hero.armor>8 &&
      !willEnterCombat && !getBoardMinions(ai).some(m=>m.summoningSickness && m.attack>0)) {
    const only=def.effects[0];
    const bareRemoval=only.type==='DAMAGE'||only.type==='DESTROY_MINION'||only.type==='BOUNCE_MINION';
    if (bareRemoval && (validTargets?.length ?? 0)>0 && !enemyBoard.some(m=>{
      if (!isTargetInList(validTargets!,{kind:'MINION',instanceId:m.instanceId}))return false;
      const stats=getEffectiveCreatureStats(state,m);
      return stats.attack>=2 || Boolean(findCardDef(m.cardId)?.activatedAbility) ||
        stats.keywords.includes('DEATHTOUCH') || stats.keywords.includes('FLYING');
    })) return -2;
  }

  if (difficulty === 'hard' && step === 'MAIN_1' && willEnterCombat) {
    if (def.type === 'INSTANT') {
      if (
        def.effects.some((e) => e.type === 'TAP_MINION' || (e.type === 'APPLY_STATUS' && e.status === 'freeze')) &&
        enemyBoard.some((m) => !m.tapped && !isFrozen(m.statuses))
      ) {
        return 12;
      }
      // Spend removal before combat when it actually takes a live blocker
      // off the board, instead of guaranteeing a blocked attack and losing tempo.
      const direct = def.effects.find(e => e.type === 'DAMAGE' || e.type === 'DRAIN_TARGET');
      const canRemove = def.effects.some(e => e.type === 'DESTROY_MINION' || e.type === 'BOUNCE_MINION');
      const target = pickTargetForMainCard(state, cardInfo);
      const blocker = target?.kind === 'MINION' ? enemyBoard.find(m=>m.instanceId===target.instanceId) : undefined;
      if (blocker && !blocker.tapped && !isFrozen(blocker.statuses) &&
        aiBoard.some(m=>canAttackCreature(state,'ai',m.instanceId).valid && canBlockAttacker(blocker,m,state))) {
        const stats=getEffectiveCreatureStats(state,blocker);
        if(canRemove||(direct&&(direct.type==='DAMAGE'||direct.type==='DRAIN_TARGET')&&
          getEffectiveDamageDealt(direct.amount,stats.armor,blocker.statuses.laceration)>=stats.health)) {
          return 20 + Math.min(12, getCreatureValueScore(state,blocker) * 0.55);
        }
      }
      const isCombatTrick = def.effects.some(e => e.type === 'TEMP_BUFF_MINION' ||
        e.type === 'SPEND_CLOCK_BUFF');
      if (isCombatTrick) return -1;
    }
    // Do not stall ordinary creature development just because a possible attack exists.
  }

  if (def.type === 'ALTAR') {
    return scoreFieldCard(state,def);
  }
  if (def.type === 'FIELD') {
    const newScore = scoreFieldCard(state, def);
    const currentField = getActiveField(ai);
    if (!currentField) {
      return newScore;
    }
    const currentDef = findCardDef(currentField.cardId);
    const currentScore = currentDef ? scoreFieldCard(state, currentDef) : 0;
    return newScore > currentScore + 3 ? newScore - 6 : -1;
  }

  if (def.type === 'CREATURE') {
    let atk = def.attack ?? 0;
    let hp = def.health ?? 0;
    if (state.timeOfDay === 'DAY' && def.dayBonus) {
      atk += def.dayBonus.attackBonus ?? 0;
      hp += def.dayBonus.healthBonus ?? 0;
    }
    if (state.timeOfDay === 'NIGHT' && def.nightBonus) {
      atk += def.nightBonus.attackBonus ?? 0;
      hp += def.nightBonus.healthBonus ?? 0;
    }
    if (def.lowHpBonus && ai.hero.hp <= def.lowHpBonus.threshold) {
      atk += def.lowHpBonus.attackBonus ?? 0;
      hp += def.lowHpBonus.healthBonus ?? 0;
    }

    if(def.id==='dec13-purple-018'&&ai.hero.hp<=20)atk+=7;
    let score = atk * 2 + hp * 1.6 + def.cost * 1.5 + (def.baseArmor ?? 0) * 0.8;
    if(def.keywords.includes('TITAN')&&!getFreeBoardSlots(ai).length){
      const slot=chooseCreatureSlotIndex(state,def),old=ai.board[slot];
      if(old)score-=getCreatureValueScore(state,old)*1.5;
    }
    if (def.keywords.includes('HASTE') || def.keywords.includes('CHARGE')) score += 4;
    if (def.keywords.includes('ETB')) score += 3;
    if (def.keywords.includes('FLYING')) score += 2.5;
    if (def.keywords.includes('WALL')) score += enemyBoard.length > aiBoard.length ? 3 : 1;
    if (def.keywords.includes('FINAL_TRIGGER') || (def.finalTrigger?.length ?? 0) > 0) score += 2.5;
    if (def.keywords.includes('UNTIRING')) score += 1.5;
    if (def.onDamageStatuses) score += 2.5;
    if (def.positionRule) score += 2;
    if (!aiBoard.length && atk > 0) score += 6;
    if (enemyBoard.length > aiBoard.length && ai.hero.hp + ai.hero.armor <= 12) {
      score += Math.min(10, hp + (def.baseArmor ?? 0) + (def.keywords.includes('REACH') ? 2 : 0));
    }
    if (aiBoard.length >= 4) {
      const synergy = def.globalFriendlyAura || def.namedFriendlyAura || def.groupAttackBuff ||
        def.effects.some(e => e.type === 'BUFF_ALL_FRIENDLY');
      if (synergy) score += 5;
    }
    if (
      def.effects.some(
        (e) => e.type === 'SET_TIME_OF_DAY' && e.timeOfDay !== state.timeOfDay,
      ) &&
      state.dayNightShiftCooldownRounds === 0
    ) {
      score += 3;
    }
    return score;
  }

  // Generic Sorcery / Instant scoring (works across all 7 colors + new v3 cards)
  let score = def.cost * 2.4 + 4;
  for (const eff of def.effects) {
    switch (eff.type) {
      case 'EXCALIBUR_CHOICE': {
        const value = (m:MinionInstance) => getCreatureValueScore(state,m);
        const legendary = enemyBoard.filter(m=>findCardDef(m.cardId)?.rarity === 'LEGENDARY');
        const other = enemyBoard.filter(m=>findCardDef(m.cardId)?.rarity !== 'LEGENDARY');
        score += Math.max(0, ...legendary.map(value), other.reduce((sum,m)=>sum+value(m),0));
        break;
      }
      case 'AOE_ENEMY_MINIONS':
      case 'AOE_ALL_ENEMIES': {
        const kills = enemyBoard.filter((m) => {
          const stats = getEffectiveCreatureStats(state, m);
          return getEffectiveDamageDealt(eff.amount, stats.armor, m.statuses.laceration) >= stats.health;
        }).length;
        score += kills * 7 + enemyBoard.length * 3;
        break;
      }
      case 'DESTROY_MINION':
      case 'BOUNCE_MINION': {
        if ((validTargets?.length ?? 0) > 0) score += 12;
        break;
      }
      case 'APPLY_STATUS': {
        if (eff.status === 'freeze') {
          const possible=enemyBoard.filter(m=>!isFrozen(m.statuses)&&(!validTargets||isTargetInList(validTargets,{kind:'MINION',instanceId:m.instanceId})));
          score += possible.length?Math.max(...possible.map(m=>(m.statuses.wet>0?15:10)*creatureFreezeChance(m.statuses)/75)):-10;
        } else if (eff.status === 'wet') {
          score += enemyBoard.length > 0 ? 8 : -5;
        } else if (eff.status === 'burn') {
          const burning = enemyBoard.some((m) => m.statuses.burn >= 2) || enemy.hero.statuses.burn >= 2;
          score += burning ? 14 : 9;
        } else {
          score += enemyBoard.length > 0 ? 8 : 5;
        }
        break;
      }
      case 'DAMAGE':
      case 'DRAIN_TARGET': {
        const lethalHero =
          getEffectiveDamageDealt(eff.amount, enemy.hero.armor, enemy.hero.statuses.laceration) >= enemy.hero.hp;
        const killsCreature = enemyBoard.some((m) => {
          const stats = getEffectiveCreatureStats(state, m);
          return getEffectiveDamageDealt(eff.amount, stats.armor, m.statuses.laceration) >= stats.health;
        });
        score += lethalHero ? 40 : killsCreature ? 12 : 4;
        break;
      }
      case 'STORE_BLUE_MANA':
        score += getTotalAvailableMana(ai) >= 4 ? 6 : -4;
        break;
      case 'REFRESH_BLUE_MANA':
        score += ai.maxManaPool.BLUE-ai.manaPool.BLUE >= 2 ? 10 : -20;
        break;
      case 'MANA_SLINGSHOT':
        score += enemyBoard.length > 0 && cardInfo.xValue < ai.maxManaPool.BLUE ? 4 + enemyBoard.length : -16;
        break;
      case 'ARCANE_SPHERE_DAMAGE': {
        const damage = Math.floor(cardInfo.xValue / 2);
        const loss = (board: MinionInstance[]) => board.reduce((sum,m) => {
          const stats = getEffectiveCreatureStats(state,m);
          const dealt = getEffectiveDamageDealt(damage,stats.armor,m.statuses.laceration);
          return sum + (dealt >= stats.health ? getCreatureValueScore(state,m) : dealt);
        },0);
        score += loss(enemyBoard) - loss(aiBoard) - 4;
        break;
      }
      case 'MODIFY_COLOR_MAX_MANA':
        score += eff.amount > 0 ? 7 * eff.amount : 0;
        break;
      case 'DRAW_ONE_PER_CARD_TYPE':
        score += ai.deck.length > 0 ? (ai.hand.length < END_TURN_HAND_LIMIT ? 12 : 5) : -8;
        break;
      case 'X_DAMAGE': {
        const dmg = cardInfo.xValue * eff.multiplier;
        const lethalHero =
          getEffectiveDamageDealt(dmg, enemy.hero.armor, enemy.hero.statuses.laceration) >= enemy.hero.hp;
        score += lethalHero ? 40 : cardInfo.xValue >= 2 ? 10 : 3;
        break;
      }
      case 'HEAL_HERO':
      case 'INCREASE_MAX_HP': {
        const missing = Math.max(0, ai.hero.maxHp - ai.hero.hp);
        score += eff.type === 'INCREASE_MAX_HP' ? 11 : missing >= eff.amount ? 10 : 2;
        break;
      }
      case 'SCHEDULE_METEOR': {
        score += (enemyBoard.length - aiBoard.length) * 3;
        break;
      }
      case 'BURN_OWN_GRAVEYARD': {
        score += Math.min(12, ai.graveyard.length * 2) - 4;
        break;
      }
      case 'HYDRA_GRAVE_DAMAGE': {
        const fuel=ai.graveyard.filter(c=>hasHydraName(findCardDef(c.cardId))&&(eff.mode!=='BLEED'||findCardDef(c.cardId)?.type==='CREATURE')).length;
        if (!fuel||!enemyBoard.length) { score-=35; break; }
        if (eff.mode==='SPLIT') score+=Math.min(fuel,enemyBoard.length*5)*2.5-4;
        else score+=enemyBoard.reduce((value,m)=>{
          const {health,armor}=getEffectiveCreatureStats(state,m);
          return value+(fuel>=health+armor ? getCreatureValueScore(state,m):Math.min(fuel,health+armor));
        },0)-5;
        break;
      }
      case 'EXILE_SELECTED_DRAW': {
        score += ai.deck.length >= 3 && ai.hand.length <= 5 && pickForgeSacrifice(state) ? 13 : -18;
        break;
      }
      case 'DRAW_CARDS':
        if (eff.minMaxMana && ai.maxManaPool[eff.minMaxMana.color] < eff.minMaxMana.amount) break;
        score += 10;
        break;
      case 'X_DRAW': {
        score += 10;
        break;
      }
      case 'GAIN_COLOR_MANA':
      case 'GAIN_MAX_MANA':
      case 'TIME_FOR_MANA': {
        score += 11;
        break;
      }
      case 'GAIN_CLOCK_TIME': {
        score += state.clock.remainingMs.ai < 450_000 ? 14 : 5;
        break;
      }
      case 'BOTH_CHOOSE_SURVIVORS': {
        const removed = (board: MinionInstance[]) => board.map(m => getCreatureValueScore(state,m))
          .sort((a,b)=>b-a).slice(eff.limit).reduce((sum,v)=>sum+v,0);
        score += removed(enemyBoard) - removed(aiBoard) - 2;
        break;
      }
      case 'PUT_CREATURE_UNDER_DECK': {
        score += 14;
        break;
      }
      case 'MOVE_CREATURE_ADJACENT': {
        score += 5;
        break;
      }
      case 'PHASE_TARGET_UNTIL_OWNER_TURN': {
        // A defensive friendly phase is better kept for a combat reaction.
        score += def.targetRequirement === 'ENEMY_MINION' && enemyBoard.length > 0 ? 9 : -20;
        break;
      }
      case 'PHASE_OUT_RETURN': {
        score += aiBoard.length > 0 ? 9 : -5;
        break;
      }
      case 'SPEND_CLOCK_BUFF': {
        score += aiBoard.length > 0 ? 11 : -5;
        break;
      }
      case 'MANA_CONVERSION': {
        score += enemyBoard.length > 0 || enemy.hero.hp <= 12 ? 11 : -2;
        break;
      }
      // Modern expansion effect families (Million Year, Manor V2, GBR V2, White Core V2, Gray V2, Ember, Frost)
      case 'ADD_GENERATED_CARD_TO_HAND':
      case 'TAKE_NAMED_CARDS':
      case 'DRAW_MATCHING_DECK':
      case 'ADD_WILD_FOOD': {
        score += ai.hand.length < END_TURN_HAND_LIMIT ? 9 : 3;
        break;
      }
      case 'ADD_GENERATED_CARD_TO_GRAVEYARD':
      case 'SHUFFLE_GENERATED_CARDS':
      case 'GAIN_GRAVEYARD_RESOURCE': {
        score += 7;
        break;
      }
      case 'SCHEDULE_TURN_EFFECTS':
      case 'WHITE_CORE_PACT':
      case 'WHITE_CORE_SUPPORT':
      case 'WHITE_CORE_PRIVATE':
      case 'WHITE_CORE_RETRIBUTION':
      case 'W7_OATH':
      case 'W7_SECOND_DAWN':
      case 'W7_DAWN_BUFF':
      case 'W7_SHIELD_OF_PROMISE':
      case 'GRAY_TIME_WAVE':
      case 'GRAY_CORE':
      case 'GRAY_TEMPO':
      case 'FROST_WAVE':
      case 'BLUE_CAP':
      case 'SCHOOL_BLADE':
      case 'GREAT_BLADE_FUEL':
      case 'REFRESH_CHOICE':
      case 'SPORE_CAST':
      case 'SEASONAL_FRUIT':
      case 'ROUND_TWENTY':
      case 'BATCH_SEVENTEEN':
      case 'SALVAGE_NOW':
      case 'GREEN_V2':
      case 'GBR_BLUE':
      case 'RED_EMBER':
      case 'BLACK_MANOR_V2':
      case 'MANOR_HOUSEKEEPER':
      case 'PROUD_MANOR_MAIDS':
      case 'RECYCLE_MANOR_MAID':
      case 'LAZY_MANOR_MAIDS':
      case 'MYR':
      case 'MILLION_YEAR': {
        const hasBoardTargets = enemyBoard.length > 0 || aiBoard.length > 0;
        const needsEnemy = def.targetRequirement === 'ENEMY_MINION';
        const needsAlly = def.targetRequirement === 'FRIENDLY_MINION';
        if (needsEnemy && enemyBoard.length === 0) score -= 18;
        else if (needsAlly && aiBoard.length === 0) score -= 18;
        else score += hasBoardTargets ? 8 : 5;
        break;
      }
      case 'AFFECT_FILTERED_CREATURES': {
        score += eff.scope === 'FRIENDLY' ? (aiBoard.length > 0 ? 6 + aiBoard.length * 2.5 : -12) : (enemyBoard.length > 0 ? 6 + enemyBoard.length * 3 : -12);
        break;
      }
      case 'REMOVE_CREATURE_STATUS': {
        score += aiBoard.some((m) => isFrozen(m.statuses) || m.statuses.burn > 0 || m.statuses.poison > 0 || m.statuses.bleeding > 0) ? 10 : -8;
        break;
      }
      case 'TRIGGER_WET_FREEZE_TARGET': {
        score += enemyBoard.some((m) => m.statuses.wet > 0) ? 13 : enemyBoard.length > 0 ? 6 : -10;
        break;
      }
      case 'RANDOM_ENEMY_CREATURE_DAMAGE': {
        score += enemyBoard.length > 0 ? 7 + Math.min(6, enemyBoard.length * 2) : -12;
        break;
      }
      default:
        break;
    }
  }

  if (def.type === 'INSTANT' && step === 'MAIN_1') {
    score -= 3;
  }

  return score;
}

function scoreActivatableAbility(
  state: GameState,
  info: ActivatableAbilityInfo,
  step: 'MAIN_1' | 'MAIN_2',
  willEnterCombat: boolean,
  attackerIdsSet: ReadonlySet<string>,
): { score: number; target?: TargetRef } {
  if (info.paymentMode) {
    const optionsNeeded = END_TURN_HAND_LIMIT - state.players.ai.hand.length;
    if (info.paymentMode === 'MAX_MANA') return {score:optionsNeeded>=4 && state.players.ai.maxManaPool.BLUE>=7 ? 9 : -20};
    return {score:optionsNeeded>=2 ? 8 : -20};
  }
  const ai = state.players.ai;
  const enemy = state.players.player;
  const aiBoard = getBoardMinions(ai);
  const enemyBoard = getBoardMinions(enemy);
  const validTargets = getValidAbilityTargets(state, 'ai', info.ability, info.instanceId);
  if(info.def.id==='w7-white-030'){
    const targets=enemyBoard.filter(m=>validTargets.some(t=>t.kind==='MINION'&&t.instanceId===m.instanceId)).sort((a,b)=>(b.w7Sin??0)-(a.w7Sin??0)||b.attack+b.health-a.attack-a.health);
    const m=targets[0];return m?{score:7+(m.w7Sin??0)*3,target:{kind:'MINION',instanceId:m.instanceId}}:{score:-30};
  }
  if(info.def.id==='w7-white-032')return {score:(ai.w7?.ringUsed??0)<3?8:-30};

  if (
    step === 'MAIN_1' &&
    willEnterCombat &&
    info.sourceKind === 'MINION' &&
    info.ability.tapSelf &&
    attackerIdsSet.has(info.instanceId)
  ) {
    return { score: -1 };
  }

  if (info.ability.effects.some(effect=>effect.type==='HYDRA_QUEEN_SACRIFICE')) {
    const target=pickTargetForEffects(state,info.ability.targetRequirement,info.ability.effects,validTargets,0,info.instanceId);
    const victim=target?.kind==='MINION'?aiBoard.find(m=>m.instanceId===target.instanceId):undefined;
    if(!victim)return {score:-1};
    if(victim.attack+victim.health>12&&!getCardDef(victim.cardId).finalTrigger?.length)return {score:-1};
    return {score:step==='MAIN_2'?14:9,target};
  }
  if (info.ability.id === 'vampire-manor') {
    const cost = info.ability.effects.reduce((n, fx) => n + (fx.type === 'SELF_DAMAGE' ? fx.amount : 0), 0);
    // This Manor damage pierces armor. Pay for board value only when there is enough actual HP left.
    const spareHp = ai.hero.hp - cost, slots = getFreeBoardSlots(ai).length;
    if (spareHp <= 0 || slots === 0) return { score: -1 };
    const pressure = enemyBoard.reduce((n, m) => n + (m.tapped ? 0 : Math.max(0, m.attack)), 0);
    if (spareHp <= 7 && pressure >= spareHp + Math.max(0, ai.hero.armor) && slots < 2) return { score: -1 };
    return { score: spareHp <= 6 ? 3 : slots >= 2 ? 16 : 8 };
  }
  if (info.ability.id === 'geode_spark' || info.ability.id === 'tide_channel') {
    const simPool = cloneManaPool(ai.manaPool);
    const gainColor = info.ability.id === 'tide_channel' ? 'BLUE' : (ai.deckColors[0] ?? ai.hero.color);
    const cost = info.ability.cost;
    if (!canAffordManaCost(simPool, cost, 0)) return { score: -1 };
    simPool[gainColor] = Math.min(MAX_MANA_PER_COLOR, simPool[gainColor] + 1);
    const helpsCard = ai.hand.some((c) => {
      const cDef = getCardDef(c.cardId);
      return (
        !canAffordManaCost(ai.manaPool, cDef.manaCost, 0) &&
        canAffordManaCost(simPool, cDef.manaCost, 0)
      );
    });
    const helpsX = ai.hand.some((c) => getCardDef(c.cardId).manaCost.hasX);
    if (!helpsCard && !helpsX) return { score: -1 };
    return { score: 17 };
  }

  if (info.ability.id === 'forge_spark') {
    if (getFreeBoardSlots(ai).length === 0) return { score: -1 };
    return { score: step === 'MAIN_1' ? 19 : 13 };
  }

  if (info.ability.id === 'astral_surge') {
    if (info.xValue < 1) return { score: -1 };
    if (step === 'MAIN_1' && willEnterCombat && ai.hand.some((c) => getCardDef(c.cardId).type === 'INSTANT')) {
      return { score: -1 };
    }
    return { score: step === 'MAIN_2' ? 15 + info.xValue : 11 };
  }

  if (info.ability.id === 'aegis_ward') {
    if (info.xValue < 1) return { score: -1 };
    if (step === 'MAIN_1' && willEnterCombat) return { score: -1 };
    return { score: 14 + info.xValue };
  }

  if (info.ability.effects.some((e) => e.type === 'SACRIFICE_FRIENDLY_FOR')) {
    const sac = selectBestSacrificeTarget(state, aiBoard, info.instanceId);
    if (!sac) return { score: -1 };
    if (sac.instanceId !== info.instanceId && (getCreatureValueScore(state, sac) <= 5 || ai.hero.hp <= 12)) {
      return { score: 13, target: { kind: 'MINION', instanceId: sac.instanceId } };
    }
    return { score: -1 };
  }

  if (info.ability.effects.some((e) => e.type === 'TAP_MINION' || (e.type === 'APPLY_STATUS' && e.status === 'freeze'))) {
    const untapped = enemyBoard.filter((m) => !m.tapped && !isFrozen(m.statuses));
    if (untapped.length === 0) return { score: -1 };
  }

  const target = info.requiresTarget
    ? pickTargetForEffects(
        state,
        info.ability.targetRequirement,
        info.ability.effects,
        validTargets,
        info.xValue,
        info.instanceId,
      )
    : undefined;

  if (info.requiresTarget && !target) {
    return { score: -1 };
  }

  return { score: step === 'MAIN_2' ? 12 : 10, target };
}

function evaluateGraveyardResourceActions(
  state: GameState,
  step: 'MAIN_1' | 'MAIN_2',
): Array<{ color: ManaColor; score: number; target?: TargetRef }> {
  const ai = state.players.ai;
  const enemy = state.players.player;
  const aiBoard = getBoardMinions(ai);
  const enemyBoard = getBoardMinions(enemy);
  const candidates: Array<{ color: ManaColor; score: number; target?: TargetRef }> = [];

  for (const color of MANA_COLOR_ORDER) {
    const check = canUseGraveyardResource(state, 'ai', color);
    if (!check.valid) continue;
    const legalTargets = check.requiresTarget ? getValidGraveyardResourceTargets(state, 'ai', color) : [];
    const canTarget = (m: MinionInstance) => isTargetInList(legalTargets, { kind: 'MINION', instanceId: m.instanceId });

    switch (color) {
      case 'YELLOW': {
        candidates.push({ color, score: ai.hero.hp <= 15 ? 15 : 11 });
        break;
      }
      case 'GREEN': {
        if(ai.fertilizerUpgradedForMatch) {
          candidates.push({color,score:step==='MAIN_2'?13:7});
          break;
        }
        const target = selectBestFriendlyBuffTarget(state, aiBoard.filter(canTarget));
        if (target) {
          candidates.push({
            color,
            score: step === 'MAIN_1' ? 14 : 10,
            target: { kind: 'MINION', instanceId: target.instanceId },
          });
        }
        break;
      }
      case 'BLUE': {
        if (waterDropAppliesWet(state,'ai')) {
          const wetTargets = enemyBoard.filter(canTarget);
          const target = wetTargets.find(m=>m.statuses.wet < 1) ?? wetTargets[0];
          if (target) candidates.push({color,score:9,target:{kind:'MINION',instanceId:target.instanceId}});
          break;
        }
        const damagedOrBest =
          aiBoard.find((m) => canTarget(m) && m.health < m.maxHealth) ??
          selectBestFriendlyBuffTarget(state, aiBoard.filter(canTarget));
        if (damagedOrBest) {
          candidates.push({
            color,
            score: damagedOrBest.health < damagedOrBest.maxHealth ? 13 : 9,
            target: { kind: 'MINION', instanceId: damagedOrBest.instanceId },
          });
        }
        break;
      }
      case 'RED': {
        const dmg = 1 + check.bonusAmount;
        const burn = flameAppliesBurn(state, 'ai');
        const canTargetHero = legalTargets.some(target => target.kind === 'HERO');
        const heroLethal = !burn && canTargetHero &&
          getEffectiveDamageDealt(dmg, enemy.hero.armor, enemy.hero.statuses.laceration) >= enemy.hero.hp;
        if (heroLethal) {
          candidates.push({
            color,
            score: 45,
            target: { kind: 'HERO', playerId: 'player' },
          });
        } else {
          const killable = !burn && enemyBoard.find((m) => {
            if (!canTarget(m)) return false;
            const eff = getEffectiveCreatureStats(state, m);
            return getEffectiveDamageDealt(dmg, eff.armor, m.statuses.laceration) >= eff.health;
          });
          if (killable) {
            candidates.push({
              color,
              score: 16,
              target: { kind: 'MINION', instanceId: killable.instanceId },
            });
          } else if (step === 'MAIN_2' && canTargetHero) {
            candidates.push({
              color,
              score: 8,
              target: { kind: 'HERO', playerId: 'player' },
            });
          }
        }
        break;
      }
      case 'BLACK': {
        if(ai.manorBloodContract){
          const target=getValidGraveyardResourceTargets(state,'ai','BLACK').find(t=>t.kind==='MINION')??{kind:'HERO' as const,playerId:'player' as const};
          candidates.push({color,score:12,target});break;
        }
        // Black HP safety: only pay HP for cards when the hand still needs options.
        if (ai.hero.hp >= 8 && ai.hand.length < END_TURN_HAND_LIMIT - 1 && ai.deck.length > 0) {
          candidates.push({ color, score: ai.hand.length <= 3 ? 13 : 8 });
        }
        break;
      }
      case 'WHITE': {
        if (ai.hero.hp < ai.hero.maxHp) {
          candidates.push({ color, score: ai.hero.hp <= 15 ? 16 : 10 });
        }
        break;
      }
      case 'GRAY': {
        // Conserve Gray Time resource unless clock has actually run down
        if (state.clock.remainingMs.ai < MATCH_CLOCK_MS - 120_000) {
          candidates.push({ color, score: state.clock.remainingMs.ai < 300_000 ? 18 : 9 });
        }
        break;
      }
    }
  }

  return candidates;
}

/**
 * Computes the next legal GameAction for the AI whenever the AI has turn or combat priority,
 * or null if it is currently the human player's decision.
 */
function pickForgeSacrifice(state: GameState): MinionInstance | undefined {
  return getBoardMinions(state.players.ai)
    .filter(minion => {
      const def = findCardDef(minion.cardId);
      return def && (def.cost <= 3 || def.finalTrigger?.length || def.deathTransformCardId);
    })
    .sort((a, b) => {
      const loss = (minion: MinionInstance) => findCardDef(minion.cardId)?.deathTransformCardId
        ? 0 : getCreatureValueScore(state, minion);
      return loss(a) - loss(b);
    })[0];
}

/** Legal options at this point in a turn. Rollouts call the same rules again
 * after setup, so newly enabled abilities/targets can be found without recursion.
 */
function rankMainPhaseOptions(state:GameState,effectiveDifficulty:AiDifficulty,limit:number,simulated=false,emergency=false):
  {action:GameAction;score:number}[] {
  if (state.turnStep!=='MAIN_1' && state.turnStep!=='MAIN_2') return [];
  const step = state.turnStep;
  const plannedAttackers = step === 'MAIN_1' ? selectAttackers(state, effectiveDifficulty) : [];
  const willEnterCombat = step === 'MAIN_1' && plannedAttackers.length > 0;
  const attackerSet = new Set(plannedAttackers);

  const cardCandidates = getPlayableCards(state, 'ai')
    .map((info) => {
      const score = info.def.cleanseModes ? (chooseCleanseMode(state, info)?.score ?? 0)
        : scoreMainPhaseCard(state, info, step, effectiveDifficulty, willEnterCombat);
      const adjustment = score > 0 && score < 150 && !info.def.cleanseModes
        ? presetPlayAdjustment(state, info.def, info.instance.instanceId) + grayPlayAdjustment(state,info.def.id) : 0;
      return { kind: 'CARD' as const, info, score: score + adjustment };
    })
    .filter((entry) => entry.score > 0);

  const abilityCandidates = getActivatableAbilities(state, 'ai')
    .map((info) => {
      const evalResult = scoreActivatableAbility(
        state,
        info,
        step,
        willEnterCombat,
        attackerSet,
      );
      return {
        kind: 'ABILITY' as const,
        info,
        score: evalResult.score,
        target: evalResult.target,
      };
    })
    .filter((entry) => entry.score > 0);

  const resourceCandidates = evaluateGraveyardResourceActions(state, step).map((res) => ({
    kind: 'RESOURCE' as const,
    color: res.color,
    score: res.score,
    target: res.target,
  }));

  const spread = effectiveDifficulty === 'hard' ? 0.35 : 1.5;
  let decisionSeed = aiDecisionSeed(state);
  // Only nudge positive card plays; clear tactical preferences still rank higher.
  const variedCards = cardCandidates.map((candidate) => {
    const random = nextRandom(decisionSeed);
    decisionSeed = random.nextState;
    return { ...candidate, score: candidate.score + random.value * spread };
  });
  if (!simulated && effectiveDifficulty === 'hard' && variedCards.length > 1) {
    const player = state.players.ai;
    const slots = getFreeBoardSlots(player).length;
    // Keep the search bounded to six good legal plays. Extra score rewards
    // holding the right color for a second useful play instead of spending it all.
    const top = [...variedCards].sort((a,b)=>b.score-a.score).slice(0,6);
    const lines = top.map(({info,score}) => ({
      manaCost:info.def.manaCost, x:getEffectiveXCost(state,info.def,info.xValue),
      score, addsCreature:info.def.type==='CREATURE',
    }));
    const scores = lines.map(line=>scoreTwoPlayPlan(
      line,lines,player.manaPool,player.tappedLands,player.deckColors,slots,
    ));
    top.forEach((entry,i)=>{entry.score=scores[i];});
  }
  const combined = [...variedCards, ...abilityCandidates, ...resourceCandidates].sort(
    (a, b) => b.score - a.score,
  );

  // Build concrete legal actions + optional root-level fair reducer-simulation re-ranking on Hard+.
  // This ensures ALL modern expansion cards (Million Year, Manor V2, GBR V2, White Core V2, Gray V2,
  // Ember, Frost, etc.) are valued by their ACTUAL engine board/HP/resource/delayed-payoff impact!
  let ordered=combined;
  if(emergency&&!simulated&&combined.length>1&&combined[0].score<150){
    const hasFlyer=getBoardMinions(state.players.player).some(m=>hasKeyword(m,'FLYING',state)&&!isFrozen(m.statuses));
    const answer=combined.find(option=>{
      if(option.kind==='RESOURCE')return false;
      const def=option.info.def;
      if(option.kind==='CARD'&&def.type==='CREATURE'&&
        (!hasFlyer||def.keywords.includes('REACH')||def.keywords.includes('FLYING'))&&!def.cannotBlock)return true;
      const effects=option.kind==='ABILITY'?option.info.ability.effects:def.effects;
      return effects.some(e=>e.type==='DAMAGE'||e.type==='DESTROY_MINION'||e.type==='BOUNCE_MINION'||
        e.type==='HEAL_HERO'||e.type==='AOE_ENEMY_MINIONS'||e.type==='AOE_ALL_ENEMIES'||
        (e.type==='APPLY_STATUS'&&e.status==='freeze'));
    });
    // Do not bury a reasonable defense under a high-scoring expensive cast.
    if(answer&&answer!==combined[0])ordered=[combined[0],answer,...combined.slice(1).filter(x=>x!==answer)];
  }
  const useRootFairSim = !simulated && effectiveDifficulty === 'hard';
  const simWorld = useRootFairSim ? buildFairSimSnapshot(state) : undefined;
  const simBaseEval = simWorld ? evaluateMasterState(simWorld) : 0;
  const evalCap = useRootFairSim ? Math.max(limit + 4, 8) : limit;
  const lines: {action:GameAction;score:number}[] = [];
  for (const best of ordered) {
    if (lines.length >= evalCap || (!useRootFairSim && !emergency && lines.length && combined[0].score - best.score > 15)) break;
    if (best.kind === 'CARD') {
      const chosen = best.info;
      const targets = chosen.def.multiCreatureTargets ? chooseMultiCreaturePlay(state, chosen) : undefined;
      if (chosen.def.multiCreatureTargets && !targets) continue;
      const mode = chosen.def.cleanseModes ? chooseCleanseMode(state, chosen) : undefined;
      if (chosen.def.cleanseModes && !mode) continue;
      const boardSlotPair = scoreBoardSlotPair(state, chosen.def)?.pair;
      let target = mode?.target ?? (chosen.def.multiCreatureTargets || boardSlotPair ? undefined : pickTargetForMainCard(state, chosen));
      if (chosen.requiresTarget && !target && !targets && !boardSlotPair) continue;

      const slotIndex =
        chosen.def.type === 'CREATURE'
          ? chooseCreatureSlotIndex(state, chosen.def)
          : target && chosen.def.effects.some(e => e.type === 'MOVE_CREATURE_ADJACENT')
            ? getAdjacentMoveSlots(state, target, chosen.def)[0]
            : undefined;

      const buildCardAction = (chosenTarget: TargetRef | undefined): GameAction => {
        const redMode = chosen.def.id===gbrRedId(104)
          ? (state.players.ai.field ? 'red-destroy-field' : 'red-basic')
          : chosen.def.id===gbrRedId(27) || chosen.def.id===gbrRedId(62)
            ? chosenTarget?.kind==='MINION' && state.players.ai.board.some(m=>m?.instanceId===chosenTarget.instanceId) ? 'red-buff' : 'red-damage'
            : undefined;
        return {
          type: 'PLAY_CARD',
          playerId: 'ai',
          instanceId: chosen.instance.instanceId,
          ...(boardSlotPair ? { boardSlotPair } : targets ? { targets } : { target: chosenTarget }),
          ...(mode ? { castMode: mode.castMode } : {}),
          ...(chosen.def.w7MiracleCost!==undefined&&(state.players.ai.w7?.faith??0)>=chosen.def.w7MiracleCost?{castMode:'w7-miracle'}:{}),
          ...(redMode?{castMode:redMode}:chosen.def.w7CastModes&&chosenTarget?.kind==='MINION'?{castMode:chosen.def.w7CastModes.filter(m=>m.minSinBefore<=(state.players.player.board.find(a=>a?.instanceId===chosenTarget.instanceId)?.w7Sin??0)).reverse()[0]?.id}:{}),
          ...(chosen.emberGraveIds?.length?{emberGraveIds:chosen.emberGraveIds}:{}),
          ...(chosen.def.emberOverheat&&!chosen.instance.soulHarvestSpent&&worthwhileOverheat(state,chosen.def)?(chosen.def.id!==gbrRedId(73)&&state.players.ai.resources.RED>=chosen.def.emberOverheat?{overheat:'FLAME' as const}:state.players.ai.hero.hp>chosen.def.emberOverheat+7?{overheat:true}:{}):{}),
          ...(slotIndex !== undefined ? { slotIndex } : {}),
          ...(chosen.def.manaCost.hasX ? { xValue: chosen.xValue } : {}),
          ...(chosen.def.id==='gray-v2-154'?{xValue:Math.max(1,Math.min(60,Math.floor(state.clock.remainingMs.ai/2000))),timeMode:'HEADS' as const}:{}),
          ...(chosen.def.id===timeId(2)?{xValue:1,timeMode:'HEADS' as const}:{}),
          ...(chosen.def.id===timeId(10)?{xValue:5}:{}),
          ...(chosen.def.id===timeId(12)?{timeMode:'UNDER' as const}:{}),
        };
      };

      let finalScore = best.score;
      let action = buildCardAction(target);

      if (simWorld && best.score < 150) {
        const isModernCard = cardHasModernOrComplexEffect(chosen.def);
        const targetMinionId = target?.kind === 'MINION' ? target.instanceId : undefined;
        const hasTacticalSacrifice =
          targetMinionId !== undefined &&
          state.players.ai.board.some(
            (m) => m !== null && m.instanceId === targetMinionId && presetSacrificeBonus(state, m) > 0,
          );
        const probabilisticFreeze=chosen.def.effects.some(e=>e.type==='APPLY_STATUS'&&e.status==='freeze');
        if (isModernCard && chosen.requiresTarget && !targets && !boardSlotPair && !mode && !hasTacticalSacrifice&&!probabilisticFreeze) {
          const allValidTargets = mainCardTargets(state, chosen);
          if (allValidTargets.length > 1) {
            const simTarget = pickBestTargetViaFairSim(
              simWorld,
              simBaseEval,
              (t) => buildCardAction(t),
              allValidTargets,
            );
            if (simTarget) {
              target = simTarget.target;
              action = buildCardAction(target);
              if (simTarget.lethal) {
                return [{ action, score: 220 }];
              }
              if (chosen.def.type !== 'CREATURE' && simTarget.delta <= -3) {
                continue;
              }
              finalScore = Math.max(1, best.score * 0.45 + simTarget.delta * 1.15);
            }
          } else {
            const simRes = evaluateActionViaFairSim(simWorld, action, simBaseEval);
            if (simRes?.lethal) return [{ action, score: 220 }];
            if (simRes?.selfLethal) continue;
            if (simRes) {
              if (chosen.def.type !== 'CREATURE' && simRes.delta <= -3) continue;
              finalScore = Math.max(1, best.score * 0.45 + simRes.delta * 1.15);
            }
          }
        } else if (isModernCard || chosen.def.type !== 'CREATURE') {
          const simRes = evaluateActionViaFairSim(simWorld, action, simBaseEval);
          if (simRes?.lethal) return [{ action, score: 220 }];
          if (simRes?.selfLethal) continue;
          if (simRes) {
            // Prevent wasting modern/non-creature spells that actively lose board/tempo on an empty board
            if (chosen.def.type !== 'CREATURE' && simRes.delta <= -4.5) continue;
            finalScore = Math.max(1, best.score * 0.55 + simRes.delta * 0.95);
          }
        }
      }

      if (finalScore>=150)return [{action,score:finalScore}];
      lines.push({action,score:finalScore}); continue;
    }

    if (best.kind === 'RESOURCE') {
      const resCheck = canUseGraveyardResource(state, 'ai', best.color);
      if (!resCheck.valid) continue;
      if (resCheck.requiresTarget && !best.target) continue;

      const action: GameAction = {
        type: 'USE_GRAVEYARD_RESOURCE',
        playerId: 'ai',
        color: best.color,
        ...(best.target ? { target: best.target } : {}),
      };
      if (best.score>=150)return [{action,score:best.score}];
      lines.push({action,score:best.score}); continue;
    }

    const abilityInfo = best.info;
    if (abilityInfo.requiresTarget && !best.target) continue;

    let abilityTarget = best.target;
    const buildAbilityAction = (t: TargetRef | undefined): GameAction => ({
      type: 'ACTIVATE_ABILITY',
      playerId: 'ai',
      sourceKind: abilityInfo.sourceKind,
      instanceId: abilityInfo.instanceId,
      abilityId: abilityInfo.ability.id,
      ...(abilityInfo.paymentMode && {paymentMode:abilityInfo.paymentMode}),
      ...(abilityInfo.ability.effects.some(e=>e.type==='LEVIATHAN_PICK_PAIR') ? {xValue:chooseLeviathanMask(state.players.ai.hand,state.players.ai.board.find(m=>m?.instanceId===abilityInfo.instanceId)??undefined)} : (abilityInfo.def.whiteAurelia||abilityInfo.def.id===EMBER_EMPEROR) ? {xValue:abilityInfo.xValue} : abilityInfo.ability.cost.hasX ? { xValue: abilityInfo.xValue } : {}),
      ...(t ? { target: t } : {}),
      ...(abilityInfo.def.id==='w7-white-030'&&t?.kind==='MINION'?{xValue:state.players.player.board.find(m=>m?.instanceId===(t as {instanceId:string}).instanceId)?.w7Sin??1}:{}),
    });

    let abilityScore = best.score;
    let action = buildAbilityAction(abilityTarget);

    if (simWorld && hasModernOrComplexEffect(abilityInfo.ability.effects)) {
      if (abilityInfo.requiresTarget) {
        const validAbTargets = getValidAbilityTargets(state, 'ai', abilityInfo.ability, abilityInfo.instanceId);
        if (validAbTargets.length > 1) {
          const simT = pickBestTargetViaFairSim(simWorld, simBaseEval, buildAbilityAction, validAbTargets, undefined, 6);
          if (simT) {
            abilityTarget = simT.target;
            action = buildAbilityAction(abilityTarget);
            if (simT.lethal) return [{ action, score: 220 }];
            if (simT.delta <= -3) continue;
            abilityScore = Math.max(1, best.score * 0.45 + simT.delta * 1.1);
          }
        } else {
          const simRes = evaluateActionViaFairSim(simWorld, action, simBaseEval);
          if (simRes?.lethal) return [{ action, score: 220 }];
          if (simRes?.selfLethal || (simRes && simRes.delta <= -3)) continue;
          if (simRes) abilityScore = Math.max(1, best.score * 0.45 + simRes.delta * 1.1);
        }
      } else {
        const simRes = evaluateActionViaFairSim(simWorld, action, simBaseEval);
        if (simRes?.lethal) return [{ action, score: 220 }];
        if (simRes?.selfLethal || (simRes && simRes.delta <= -3)) continue;
        if (simRes) abilityScore = Math.max(1, best.score * 0.45 + simRes.delta * 1.1);
      }
    }

    if (abilityScore>=150)return [{action,score:abilityScore}];
    lines.push({action,score:abilityScore});
  }

  if (useRootFairSim && lines.length > 1) {
    lines.sort((a, b) => b.score - a.score);
    if (lines.length > limit) lines.length = limit;
  }


  if (step === 'MAIN_1') {
    const readyGroup = getBoardMinions(state.players.ai)
      .filter(m=>canAttackCreature(state,'ai',m.instanceId).valid);
    const groupTrigger = getBoardMinions(state.players.ai).some(m=>{
      const group=findCardDef(m.cardId)?.groupAttackBuff;
      return !!group&&group.minimum<=readyGroup.length;
    });
    if (plannedAttackers.length>0 || groupTrigger) {
      if (!lines.length || (!simulated && lines[0].score<19)) {
        lines.push({action:{type:'ENTER_COMBAT',playerId:'ai'},score:0});
      }
      return lines;
    }
  }

  if (!lines.length || (!simulated && lines[0].score<11 && state.players.ai.hand.some(c=>findCardDef(c.cardId)?.type==='INSTANT'))) {
    lines.push({action:{type:'END_TURN',playerId:'ai'},score:0});
  }
  return lines;
}

function finishingSpellActions(state:GameState):GameAction[] {
  const hero:TargetRef={kind:'HERO',playerId:'player'};
  const canFinish=(def:CardDefinition)=>{
    return (def.type==='INSTANT'||def.type==='SORCERY') &&
      !def.cleanseModes&&!def.boardSlotPair&&!def.multiCreatureTargets &&
      def.effects.every(e=>['DAMAGE','DRAIN_TARGET','X_DAMAGE','AOE_ALL_ENEMIES','APPLY_STATUS'].includes(e.type)) && def.effects.some(e=>
        e.type==='DAMAGE'||e.type==='DRAIN_TARGET'||e.type==='X_DAMAGE'||e.type==='AOE_ALL_ENEMIES');
  };
  if(!state.players.ai.hand.some(c=>!c.instanceId.startsWith('forecast-')&&canFinish(getCardDef(c.cardId))))return [];
  return getPlayableCards(state,'ai').flatMap(info=>{
    if(!canFinish(info.def))return [];
    const aoe=!info.requiresTarget&&info.def.effects.some(e=>e.type==='AOE_ALL_ENEMIES');
    if(!aoe&&(!info.requiresTarget||!isTargetInList(mainCardTargets(state,info),hero)))return [];
    return [{type:'PLAY_CARD',playerId:'ai',instanceId:info.instance.instanceId,
      ...(aoe?{}:{target:hero}),
      ...(info.def.manaCost.hasX?{xValue:info.xValue}:{})} satisfies GameAction];
  });
}

/** Offline audit uses this exact check, with replayable rules and no hidden inputs. */
export function inspectHardSpellFinish(state:GameState):GameAction|undefined {
  return proveSpellFinish(state,finishingSpellActions);
}

// Do not pay for a symmetric sweep when it kills more of our own board.
function worthwhileOverheat(s:GameState,def:CardDefinition){
  if(def.id!=='dec13-ember-015')return true;
  const value=(m:MinionInstance)=>{
    const stats=getEffectiveCreatureStats(s,m);
    const hit=getEffectiveDamageDealt(2,stats.armor,m.statuses.laceration);
    return hit>=stats.health?stats.attack+stats.health:hit;
  };
  const total=(ms:MinionInstance[])=>ms.reduce((n,m)=>n+value(m),0);
  return total(getBoardMinions(s.players.player))>total(getBoardMinions(s.players.ai));
}

// Optional blue mechanics: only choose legal public actions, preserve a combat
// board, and never strand a creature underwater or take the diver's 80% death roll deliberately.
function chooseBlueMechanic(state:GameState):GameAction|null {
  if(state.activePlayer!=='ai'||!['MAIN_1','MAIN_2'].includes(state.turnStep))return null;
  const own=state.players.ai, board=getBoardMinions(own), foes=divingTargets(state,'ai');
  for(const chest of state.salvageChests??[]){
    const candidates=salvageCandidates(state,'ai',chest).sort((a,b)=>getCreatureValueScore(state,a)-getCreatureValueScore(state,b));
    const best=candidates[0];
    if(best&&(chest.remaining<=4||candidates.length>=2)){
      const picks=candidates.slice(0,2);
      if(board.filter(m=>!m.diveState&&!m.tapped).length>picks.length||chest.remaining<=2)
        return {type:'RECOVER_SALVAGE',playerId:'ai',chestId:chest.id,instanceIds:picks.map(m=>m.instanceId)};
    }
  }
  for(const m of board){
    if(canSetDive(state,'ai',m)&&m.diveState){
      const target=foes.find(e=>e.instanceId===m.diveState?.target);
      if(m.cardId!=='ccr-blue-074'||!target)
        return {type:'SET_DIVE',playerId:'ai',instanceId:m.instanceId};
    }
    if(m.cardId==='ccr-blue-074'&&foes.length&&board.filter(x=>!x.diveState&&!x.tapped).length>=2&&canSetDive(state,'ai',m,'DEEP')){
      const target=[...foes].sort((a,b)=>getCreatureValueScore(state,b)-getCreatureValueScore(state,a))[0];
      return {type:'SET_DIVE',playerId:'ai',instanceId:m.instanceId,level:'DEEP',targetInstanceId:target.instanceId};
    }
    if(m.statuses.burn>=2&&board.filter(x=>!x.diveState&&!x.tapped).length>=2&&canSetDive(state,'ai',m,'DEEP')){
      return {type:'SET_DIVE',playerId:'ai',instanceId:m.instanceId,level:'DEEP'};
    }
  }
  const returning=own.hand.find(c=>c.cardId==='ccr-blue-126'&&hasCargoShip(state,'ai'));
  if(returning)return {type:'CAST_SALVAGE',playerId:'ai',instanceId:returning.instanceId,slot:-1,amount:0};
  // Deploy a chest only where already-present allied creatures can recover it.
  if((state.salvageChests??[]).some(c=>c.ownerId==='ai')||own.hero.hp<=10)return null;
  for(const c of own.hand){
    const def=findCardDef(c.cardId);if(!def?.salvageSpell||!canPlayCard(state,'ai',c.instanceId).valid)continue;
    const opts=chestOptions(state,'ai',c.cardId).filter(o=>o.amount<=6&&board.filter(m=>!m.diveState&&Math.abs(m.slotIndex-o.slot)===1).length>=2&&!state.players.player.board[o.slot]);
    if(opts.length){const o=opts.sort((a,b)=>a.amount-b.amount)[0];return {type:'CAST_SALVAGE',playerId:'ai',instanceId:c.instanceId,slot:o.slot,amount:o.amount};}
  }
  return null;
}

function mainPlanCandidates(state:GameState,difficulty:AiDifficulty) {
  const crowded=getBoardMinions(state.players.ai).length+getBoardMinions(state.players.player).length>7;
  const emergency=difficulty==='hard'&&shouldDeepenCounterattack(state);
  // Late PvE opponents consider more public-information lines. Keep existing
  // crowding/emergency limits, so standard matches and busy turns stay unchanged.
  const lateStage=state.pveNpcStage??0;
  const hardChoices=lateStage>=9?5:lateStage>=7?4:3;
  const options=rankMainPhaseOptions(state,difficulty,emergency?4:crowded?(difficulty==='hard'?2:1):difficulty==='hard'?hardChoices:2,false,emergency);

  if(options.length<=1 || options[0].score>=150) return options.slice(0,1);
  const second=options[1];
  const holdBranch=second.action.type==='ENTER_COMBAT'||second.action.type==='END_TURN';
  return !emergency && !holdBranch && options[0].score-second.score>(difficulty==='hard'?12:7)
    ? options.slice(0,1):options;
}

/** Local replay curator only. The caller compares the observed human move to
 * action, and persists only the numeric features. No live logging/upload.
 */
export function inspectReplayTurnOptions(state:GameState,difficulty:AiDifficulty):ReplayCandidateInspection[] {
  if (state.phase!=='PLAYING'||state.activePlayer!=='ai'||state.pendingBoardKeepChoice||state.pendingDrawHandChoice) return [];
  if (difficulty==='hard'&&inspectHardSpellFinish(state)) return [];
  const legal=mainPlanCandidates(state,difficulty);
  if (legal.length<2) return [];
  const rows:ReplayCandidateInspection[]=[];
  planVisibleTurn(state,legal,difficulty,after=>rankMainPhaseOptions(after,difficulty,1,true),
    selectAttackers,selectBlockers,undefined,row=>rows.push(row));
  return rows.some(row=>row.features.baselineScore===160)?[]:rows;
}

export function computeNextAiAction(
  state: GameState,
  difficulty?: AiDifficulty,
  profile?: BotReplayProfile,
  masterConfig?: Partial<MasterSearchConfig>,
): GameAction | null {
  if (state.phase !== 'PLAYING') {
    return null;
  }

  const requestedDifficulty = difficulty ?? state.aiDifficulty;

  if (requestedDifficulty==='master' || requestedDifficulty==='nightmare') {
    if (state.pendingBoardKeepChoice?.playerId === 'ai') {
      const smartChoice = resolveMasterBoardKeepChoice(state);
      if (smartChoice) return smartChoice;
    }
    const view:GameState={...state,aiDifficulty:'hard'};
    if(state.pendingBoardKeepChoice||state.pendingDrawHandChoice||isGrayAfk(state,'ai'))
      return computeNextAiAction(view,'hard',profile);
    const baseCfg = requestedDifficulty==='nightmare' ? NIGHTMARE_MASTER_CONFIG : DEFAULT_MASTER_CONFIG;
    const config:MasterSearchConfig = masterConfig ? {...baseCfg, ...masterConfig} : baseCfg;
    const started=config.timeBudgetMs!==undefined?performance.now():undefined;
    if(config.timeBudgetMs!==undefined&&config.timeBudgetMs<=5){
      // Tiny budget: skip deep root evaluation; use legal fast actions only.
      if(view.activePlayer==='ai'&&(view.turnStep==='MAIN_1'||view.turnStep==='MAIN_2'))
        return rankMainPhaseOptions(view,'hard',1,true)[0]?.action??null;
      if(view.activePlayer==='ai'&&view.turnStep==='DECLARE_ATTACKERS')
        return {type:'CONFIRM_ATTACKERS',playerId:'ai',attackerInstanceIds:selectAttackers(view,'hard')};
      if(view.turnStep==='DECLARE_BLOCKERS'&&view.combat?.defendingPlayer==='ai')
        return {type:'CONFIRM_BLOCKERS',playerId:'ai',assignments:selectBlockers(view,'hard')};
      return computeNextAiAction(view,'hard',profile);
    }
    if(state.activePlayer==='ai'&&(state.turnStep==='MAIN_1'||state.turnStep==='MAIN_2')){
      const finish=inspectHardSpellFinish(view);
      if(finish)return finish;
    }
    let base:GameAction|null;
    let preRanked:GameAction[]|undefined;
    if(state.activePlayer==='ai'&&(state.turnStep==='MAIN_1'||state.turnStep==='MAIN_2')){
      const blueMove=chooseBlueMechanic(view);
      if(blueMove)return blueMove;
      const ranked=rankMainPhaseOptions(view,'hard',config.maxCandidates,false,true);
      if(ranked.length<=1)return ranked[0]?.action??null;
      preRanked=ranked.map(x=>x.action);
      // Include Hard's planVisibleTurn choice as candidate #0 so Master/Nightmare strictly refine it
      base=planVisibleTurn(view,ranked.slice(0,3),'hard',after=>rankMainPhaseOptions(after,'hard',1,true),selectAttackers,selectBlockers,profile);
    } else if(state.turnStep==='DECLARE_ATTACKERS'&&state.activePlayer==='ai'){
      base={type:'CONFIRM_ATTACKERS',playerId:'ai',attackerInstanceIds:selectAttackers(view,'hard')};
    } else if(state.turnStep==='DECLARE_BLOCKERS'&&state.combat?.defendingPlayer==='ai'){
      base={type:'CONFIRM_BLOCKERS',playerId:'ai',assignments:selectBlockers(view,'hard')};
    } else {
      base=computeNextAiAction(view,'hard',profile);
    }
    if(!base)return null;
    const remaining=started===undefined?undefined:config.timeBudgetMs!-Math.max(0,performance.now()-started);
    if(remaining!==undefined&&remaining<=0)return base;
    return chooseMaster(
      view,
      base,
      masterFastMove,
      s=>s===view&&preRanked?preRanked:rankMainPhaseOptions(s,'hard',config.maxCandidates,true,true).map(x=>x.action),
      selectBlockers,
      remaining===undefined?config:{...config,timeBudgetMs:remaining},
    );
  }

  if (state.pendingBoardKeepChoice) {
    if (state.pendingBoardKeepChoice.playerId !== 'ai') return null;
    if (requestedDifficulty === 'hard') {
      const smartChoice = resolveMasterBoardKeepChoice(state);
      if (smartChoice) return smartChoice;
    }
    const p=state.pendingBoardKeepChoice;
    if(isBlackV2PrivateChoice(p.outcome))return {type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:blackV2ChoiceDefault(state)};
    if(isWhiteCoreModeChoice(p.outcome))return {type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:(p.eligibleInstanceIds??[]).slice(0,1)};
    if(p.outcome==='GBR_RED_VALKARIAN_HAND'){
      const cards=[...(p.privateCards??[])].sort((a,b)=>getCardDef(b.cardId).cost-getCardDef(a.cardId).cost);
      return {type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:cards.slice(0,1).map(c=>c.instanceId)};
    }
    if(isWhiteCorePrivateChoice(p.outcome)||isBatchTwentyTwoHand(p.outcome)||isGbrRedHandChoice(p.outcome))return {type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:(p.privateCards??[]).slice(0,p.limit).map(c=>c.instanceId)};
    if(p.outcome==='LEECH_BREED_MODE')return {type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:[state.players.ai.hero.hp>16&&getFreeBoardSlots(state.players.ai).length>=2?LEECH_SUMMON:p.eligibleInstanceIds![0]!]};
    if(p.outcome==='PANSA_MODE'){
      const ids=p.eligibleInstanceIds??[];
      const chosen=['pansa-resource','pansa-exile'].find(id=>ids.includes(id))??'pansa-stop';
      return {type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:[chosen]};
    }
    if(p.outcome==='PANSA_EXILE')return {type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',
      instanceIds:state.players.ai.graveyard.slice(0,p.limit).map(c=>c.instanceId)};
    if(p.outcome==='ANIMAL_GRAVE'||p.outcome==='CARRION_RAT')
      return {type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:batchNineGraveCards(state,'ai',p.outcome).slice(0,p.limit).map(c=>c.instanceId)};
    if(p.outcome==='GRAVE_OFFERING'||p.outcome==='HEROIC_DISCOUNT')
      return {type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:(p.privateCards??[]).slice(0,p.limit).map(c=>c.instanceId)};
    if(isDeckOrder(p.outcome)){
      const cards=deckOrderCards(p.privateCards??[],p.outcome);
      const chosen=p.outcome==='DECK_SEVEN'?cards.slice(0,3):[cards.find(c=>orderKind(c)==='CREATURE'),cards.find(c=>orderKind(c)==='SPELL')].filter(c=>c!==undefined);
      return {type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:chosen.map(c=>c.instanceId)};
    }
    if(p.outcome==='SCOUT_MODE'||p.outcome==='SCOUT_RESULT')
      return {type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:p.outcome==='SCOUT_MODE'?[scoutModes[1]]:[]};
    if(p.outcome==='NATURE')return {type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:batchNineGraveCards(state,'ai','NATURE').slice(0,1).map(c=>c.instanceId)};
    if(p.outcome==='W7_RETURN')return {type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:getW7GraveChoiceCandidates(state,'ai').sort((a,b)=>getCardDef(b.cardId).cost-getCardDef(a.cardId).cost).slice(0,1).map(c=>c.instanceId)};
    if(p.outcome==='W7_BUFF')return {type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:getBoardKeepChoiceCandidates(state,'ai').sort((a,b)=>Number(b.tapped)-Number(a.tapped)||b.attack+b.health-a.attack-a.health).slice(0,p.limit).map(c=>c.instanceId)};
    if(p.outcome==='GRAVE_MARK')return {type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:getBoardKeepChoiceCandidates(state,'ai').sort((a,b)=>b.attack-a.attack).slice(0,1).map(m=>m.instanceId)};
    if(p.outcome==='CITADEL_LOCK')return {type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:citadelSealSlots(state,'ai').slice(0,2).map(s=>CITADEL_SLOT_PREFIX+s)};
    if(p.outcome==='CITADEL_TRIBUTE')return {type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:batchNineGraveCards(state,'ai',p.outcome).sort((a,b)=>printedCost(b)-printedCost(a)).slice(0,2).map(c=>c.instanceId)};
    if(p.outcome==='INFECTION_GRAVE')return {type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:batchNineGraveCards(state,'ai',p.outcome).slice(0,8).map(c=>c.instanceId)};
    if(p.outcome==='ABYSSAL_STRIKE')return {type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:getBoardKeepChoiceCandidates(state,'ai').slice(0,1).map(m=>m.instanceId)};
    if(p.outcome==='BONE_ARMOR')return {type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:batchNineGraveCards(state,'ai',p.outcome).slice(0,p.limit).map(c=>c.instanceId)};
    if(isFifteenRend(p.outcome))return {type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:batchNineGraveCards(state,'ai',p.outcome).slice(0,p.limit).map(c=>c.instanceId)};
    if(p.outcome==='CORPSECRAFT'||p.outcome==='BONE_BANK'||p.outcome==='GOLEM'||p.outcome==='CORPSE_RECAST'){
      const cards=batchNineGraveCards(state,'ai',p.outcome).sort((a,b)=>printedCost(a)-printedCost(b));
      const picks:string[]=[];
      let total=0;
      for(const c of cards){
        if(p.outcome!=='BONE_BANK'&&!printedCost(c))continue;
        picks.push(c.instanceId);total+=printedCost(c);
        if(p.outcome==='BONE_BANK'?picks.length===3:total>=(p.graveCost??0))break;
      }
      return {type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:picks};
    }
    if(p.outcome==='SWAP_TWO_HEALTH'){
      const candidates=getBoardKeepChoiceCandidates(state,'ai').sort((a,b)=>
        (a.ownerId==='ai'?a.health:-a.health)-(b.ownerId==='ai'?b.health:-b.health));
      const ally=candidates.find(m=>m.ownerId==='ai');
      const foe=candidates.find(m=>m.ownerId==='player');
      return {type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:(ally&&foe?[ally,foe]:candidates.slice(0,2)).map(m=>m.instanceId)};
    }
    if (state.pendingBoardKeepChoice.outcome==='HYDRA_GRAVE') {
      const candidates=getHydraGraveChoiceCandidates(state,'ai');
      const enemies=getBoardMinions(state.players.player).map(m=>getEffectiveCreatureStats(state,m));
      const effect=findCardDef(state.pendingBoardKeepChoice.casterCardId??'')?.effects.find(e=>e.type==='HYDRA_GRAVE_DAMAGE');
      const health=enemies.map(m=>Math.max(0,m.health+m.armor));
      const useful=effect?.mode==='BOARD' ? Math.max(0,...health) : health.reduce((sum,h)=>sum+h,0);
      return {type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:candidates.slice(0,Math.min(useful,p.limit)).map(c=>c.instanceId)};
    }
    if (state.pendingBoardKeepChoice.outcome==='EXCALIBUR_CHOICE') {
      const value = (m:MinionInstance) => getCreatureValueScore(state,m);
      const best = getBoardKeepChoiceCandidates(state,'ai').sort((a,b)=>value(b)-value(a))[0];
      const cascadeValue = getBoardMinions(state.players.player).filter(m=>findCardDef(m.cardId)?.rarity !== 'LEGENDARY')
        .reduce((sum,m)=>sum+value(m),0);
      return {type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',
        instanceIds:[best && value(best)>cascadeValue ? best.instanceId : EXCALIBUR_WAVE]};
    }
    if(p.tofuPick)return {type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:tofuDefaultChoice(state,'ai',p)};
    if(p.outcome==='GRAY_V2_TIMELINE_SETUP')return {type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:(p.eligibleInstanceIds??[]).slice(0,1)};
    if(p.outcome==='GRAY_V2_SLOT')return {type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:[...(p.eligibleInstanceIds??[])].sort((a,b)=>Math.abs(Number(a.slice('gray-v2-slot-'.length))-3)-Math.abs(Number(b.slice('gray-v2-slot-'.length))-3)).slice(0,p.limit)};
    if(p.outcome==='GRAY_V2_ORDER')return {type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:(p.privateCards??[]).map(c=>c.instanceId)};
    if(p.outcome==='GRAY_V2_OWL'||p.outcome==='GRAY_V2_PICK')return {type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:(p.privateCards??[]).slice(0,p.midasPick?p.limit:1).map(c=>c.instanceId)};
    if(p.outcome==='GRAY_V2_GRAVE')return {type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:(p.privateCards??[]).slice(0,p.limit).map(c=>c.instanceId)};
    if (state.pendingBoardKeepChoice.outcome==='GRAY_MODE_CHOICE') {
      const pending=state.pendingBoardKeepChoice;
      const option=pickGrayMode(state,pending.casterCardId,pending.casterId,'ai');
      return option?{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:[option]}:null;
    }
    if (state.pendingBoardKeepChoice.outcome==='MIDAS_REDEPLOY_SLOT') {
      const slots=midasRedeployDestinations(state,'ai').sort((a,b)=>Math.abs(a-3)-Math.abs(b-3)||a-b);
      return {type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:slots.length?[MIDAS_REDEPLOY_SLOT+slots[0]]:[]};
    }
    if (state.pendingBoardKeepChoice.outcome==='MIDAS_VILLAGE_EXILE') {
      const ranked=getBoardKeepChoiceCandidates(state,'ai').sort((a,b)=>{
        const value=(m:MinionInstance)=>getCreatureValueScore(state,m)*(m.ownerId==='ai'?-1:1);
        return value(b)-value(a);
      });
      return {type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:ranked.slice(0,2).map(m=>m.instanceId)};
    }
    if (state.pendingBoardKeepChoice.outcome==='GRAY_PHASE_SLOT') {
      const slots=grayFreeReturnSlots(state,'ai').sort((a,b)=>Math.abs(a-3)-Math.abs(b-3)||a-b);
      return {type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:slots.length?[GRAY_SLOT_PREFIX+slots[0]]:[]};
    }
    if (state.pendingBoardKeepChoice.outcome==='WHITE_BOUNDARY_SLOT') {
      const best=getBoardMinions(state.players.ai).sort((a,b)=>getEffectiveCreatureStats(state,b).health-getEffectiveCreatureStats(state,a).health)[0];
      return {type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:['white-slot-'+(best?.slotIndex??3)]};
    }
    if (state.pendingBoardKeepChoice.outcome === 'EXILE_SELECTED_DRAW') {
      const sacrifice = pickForgeSacrifice(state);
      return {type: 'RESOLVE_BOARD_KEEP_CHOICE', playerId: 'ai', instanceIds: sacrifice ? [sacrifice.instanceId] : []};
    }
    const chooseLoss = state.pendingBoardKeepChoice.outcome === 'BOTTOM_SELECTED' ||
      state.pendingBoardKeepChoice.outcome === 'BOUNCE_HIGHEST' || state.pendingBoardKeepChoice.outcome === 'BOUNCE_NONLEGENDARY';
    const ranked = getBoardKeepChoiceCandidates(state, 'ai')
      .sort((a,b) => (chooseLoss ? -1 : 1) * (getCreatureValueScore(state,b) - getCreatureValueScore(state,a)));
    return {type: 'RESOLVE_BOARD_KEEP_CHOICE', playerId: 'ai',
      instanceIds: ranked.slice(0,state.pendingBoardKeepChoice.limit).map(m => m.instanceId)};
  }

  if (state.pendingDrawHandChoice) {
    if (state.pendingDrawHandChoice.playerId !== 'ai') return null;
    if(isEdenHandChoice(state.pendingDrawHandChoice.destination)){
      const mode=state.pendingDrawHandChoice.destination;
      const choices=edenHandCandidates(state,'ai',mode);
      if(mode==='EDEN_DISCARD')choices.sort((a,b)=>Number(b.cardId===EDEN_BURNT)-Number(a.cardId===EDEN_BURNT)||getCardDef(b.cardId).cost-getCardDef(a.cardId).cost);
      const ids=choices.slice(0,edenHandBounds(state,'ai',mode).min).map(c=>c.instanceId);
      return {type:'RESOLVE_DRAW_HAND_CHOICE',playerId:'ai',instanceId:ids[0]??'',instanceIds:ids};
    }
    if(isMidasHandChoice(state.pendingDrawHandChoice.destination)){
      const ids=autoMidasHandChoice(state,'ai');
      return {type:'RESOLVE_DRAW_HAND_CHOICE',playerId:'ai',instanceId:ids[0]??'',instanceIds:ids};
    }
    if (state.pendingDrawHandChoice.destination==='GRAY_DRAGON_EYES') {
      const ids=chooseGrayDragonEyesForBot(state,'ai');
      return {type:'RESOLVE_DRAW_HAND_CHOICE',playerId:'ai',instanceId:ids[0]??'',instanceIds:ids};
    }
    if (state.pendingDrawHandChoice.destination==='HOUSEKEEPER_BOTTOM') {
      const picked=state.players.ai.deck.slice(0,3).sort((a,b)=>getCardDef(b.cardId).cost-getCardDef(a.cardId).cost)[0];
      return picked ? {type:'RESOLVE_DRAW_HAND_CHOICE',playerId:'ai',instanceId:picked.instanceId} : null;
    }
    if (state.pendingDrawHandChoice.destination === 'END_TURN_DISCARD') {
      const ids = chooseEndTurnDiscards(state, 'ai');
      return {type:'RESOLVE_DRAW_HAND_CHOICE',playerId:'ai',instanceId:ids[0] ?? '',instanceIds:ids};
    }
    const training = state.pendingDrawHandChoice.destination === 'FORGE_DRILL';
    const hand = isBatchNineHand(state.pendingDrawHandChoice.destination)?batchNineHandCards(state,'ai',state.pendingDrawHandChoice.destination):state.players.ai.hand.filter(card => (!state.pendingDrawHandChoice?.eligibleInstanceIds||state.pendingDrawHandChoice.eligibleInstanceIds.includes(card.instanceId))&&(!training || canChooseForgeDrill(card)) &&
      (state.pendingDrawHandChoice?.destination!=='BURY_CREATURE'||findCardDef(card.cardId)?.type==='CREATURE'));
    const availableMana = getTotalAvailableMana(state.players.ai);
    // Discard expensive cards; when training, prefer an affordable Creature that survives the penalty.
    const score = (card: CardInstance) => {
      const def = getCardDef(card.cardId);
      if (training) {
        const hp = (def.health ?? 0) - (card.handHealthPenalty ?? 0);
        return (hp > 1 ? 20 : 0) - Math.max(0, def.cost - availableMana) * 2 + Math.min(5, hp);
      }
      const duplicates = hand.filter((item) => item.cardId === card.cardId).length - 1;
      return Math.max(0, def.cost - availableMana) * 1.2 + duplicates;
    };
    const choice = hand.reduce<CardInstance | undefined>(
      (best, item) => !best || score(item) > score(best) ? item : best,
      undefined,
    );
    return choice
      ? { type: 'RESOLVE_DRAW_HAND_CHOICE', playerId: 'ai', instanceId: choice.instanceId }
      : null;
  }

  if (isGrayAfk(state,'ai')) {
    return state.activePlayer === 'ai' && (state.turnStep === 'MAIN_1' || state.turnStep === 'MAIN_2')
      ? {type:'END_TURN',playerId:'ai'} : null;
  }
  if(state.activePlayer==='ai'&&(state.turnStep==='MAIN_1'||state.turnStep==='MAIN_2')){
    const finish=requestedDifficulty==='hard'?inspectHardSpellFinish(state):undefined;
    if(finish)return finish;
    const blueMove=chooseBlueMechanic(state);
    if(blueMove)return blueMove;
  }
  const effectiveDifficulty = difficulty ?? state.aiDifficulty;

  if (state.turnStep === 'DECLARE_BLOCKERS' && state.combat?.defendingPlayer === 'ai') {
    const assignments = planBotBlocks(state, effectiveDifficulty, selectBlockers);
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

  if (state.turnStep === 'MANA_PICK') {
    const color = pickTurnManaColor(state);
    return {
      type: 'PICK_TURN_MANA',
      playerId: 'ai',
      color,
    };
  }

  if (state.turnStep === 'DECLARE_ATTACKERS') {
    const attackerInstanceIds = planBotAttack(state, effectiveDifficulty, selectAttackers, selectBlockers);
    return {
      type: 'CONFIRM_ATTACKERS',
      playerId: 'ai',
      attackerInstanceIds,
    };
  }

  if (state.turnStep === 'MAIN_1' || state.turnStep === 'MAIN_2') {
    const options=mainPlanCandidates(state,effectiveDifficulty);
    if (options.length<=1) return options[0]?.action??null;
    return planVisibleTurn(state,options,effectiveDifficulty,
      after=>rankMainPhaseOptions(after,effectiveDifficulty,1,true),selectAttackers,selectBlockers,profile);
  }

  return null;
}

/** Fast, fair rollout policy for both seats inside Master/Nightmare multi-turn search. */
function masterFastMove(s:GameState):GameAction|null {
  if(s.pendingBoardKeepChoice?.playerId==='ai'){
    const smart=resolveMasterBoardKeepChoice(s);
    if(smart)return smart;
  }
  if(s.pendingBoardKeepChoice||s.pendingDrawHandChoice||isGrayAfk(s,'ai'))
    return computeNextAiAction(s,'hard');
  if(s.turnStep==='MAIN_1'||s.turnStep==='MAIN_2')
    return inspectHardSpellFinish(s)??rankMainPhaseOptions(s,'hard',1,true)[0]?.action??null;
  if(s.turnStep==='DECLARE_ATTACKERS')
    return {type:'CONFIRM_ATTACKERS',playerId:'ai',attackerInstanceIds:selectAttackers(s,'hard')};
  if(s.turnStep==='DECLARE_BLOCKERS')
    return {type:'CONFIRM_BLOCKERS',playerId:'ai',assignments:selectBlockers(s,'hard')};
  return computeNextAiAction(s,'hard');
}
