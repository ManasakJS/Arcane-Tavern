import { resolveTofuEffect,advanceTofuTurn,noteTofuDiscard } from './tofuCampaign';
import { hasTofuPot,isTofuCreatureDef,tofuCardId,changeTofuPoints } from './tofuCampaignRules';
import { isMidasWorker, midasCurrentCost } from './midasCampaignRules';
import { advanceMidasCampaignTurn, resolveMidasCampaignEffect, changeMidasRebel, resolveMidasNewWorkerDraw, resolveMidasStatueDeath } from './midasCampaign';
import {resolveMyr,myrDamage,myrEndure,takeStrike,copyVictim,tryRevive,beforePhase,advanceEggs,myrStart,noteAmber,eggId,rollNewMyrEgg} from './millionYearCampaign';
import {resolveEffectClash} from './combat';
import {MILLION_YEAR_AMBER,millionYearAmberLimit,MILLION_YEAR_RAPTOR,MILLION_YEAR_RAPTOR_EGG} from './millionYear';
import {settleGrayV2HeirClock,initializeGrayV2Heir,resetGrayV2HeirOnReturn} from './grayV2Heir';
import {beginGrayV2AutoTurn,advanceGrayV2TimelineOnClock} from './grayV2Timeline';
import {resolveGrayV2,grayV2OnReturn,advanceGrayV2Jobs,advanceGrayV2Outside,resumeGrayV2OwlDraw,grayV2OnDraw,grayV2AltarFinished} from './grayV2';
import {isWhiteCoreModeChoice,isWhiteCorePrivateChoice,type WhiteCorePrivateChoice,type WhiteCoreModeChoice} from './whiteCoreChoices';
import {resolveGreenV2,monoGreenCreaturePool} from './greenV2';
import {isAnimalCard} from './predator';
import {resolveGbrBlue, GBR_XINGLING,applyGbrFreezeField} from './gbrBlue';
import {gbrRedEntry,gbrRedExpiry,gbrRedId,isMonoRed,gbrRedCommandLethal,gbrRedDiscard,gbrRedCleanEmptyRay,gbrRedStoreSolarBurn,isGbrRedPatchAltar,gbrRedAltarFinished} from './redGbr';
import {getAdjacentMinions} from './positioning';
import { awardNaturalFaith,addW7Faith,loseW7Faith,addW7Sin,judgmentW7,spendW7Faith,ringW7,isW7Card,createW7State,type W7OathKind,type W7Oath } from './w7Mechanics';
import {recordManorBloodLoss} from './manorBloodContract';
import {openBatchTwentyTwoChoice,isVampireCreature,openBlackV2Choice,canBlackV2Spirit,openManorPrivateChoice} from './batchTwentyTwo';
import {advancePansaSeeds,offerPansaPayment,summonPansa} from './pansaGrove';
import {HEROIC_MONUMENT,chooseAnimalGraveCount,isMonoYellow,weightedYellow} from './batchTwenty';
import {SPIRIT_POT,isUndeadOrDarkness,GRAVE_SKELETON} from './batchNineteen';
import {advanceCanopyInfection,ageSeasonalFruit,canopyEnemies,FRUIT_IDS} from './batchEighteen';
import {floorIndex,resolveSeventeen} from './batchSeventeen';
import {enterDive,settleDiveOwnersTurn,settleSalvageNow} from './salvage';
import {fifteenGraveCandidates,isFifteenRend,hauntedSlots} from './batchFifteen';
import {manaCapFor} from './mana';
import {natureGraveCandidates,scoutCards} from './refreshChoices';
import {CITADEL_SOLDIER,citadelFallen,citadelReserves,citadelSealSlots} from './citadelOrders';
import {triggerPredators} from './predator';
import {addInfection,greenGraveCreatures,pickSeabedMill,SPORE_HEART_ID,SPORE_BLOOM_ID,BLOOD_SAPLING_ID} from './sporeCycle';
import { batchNineGraveCards, batchNineHandCards, healthSwapCandidates } from './batchNineChoices';
import {greatBladePayment} from './greatBlades';
import { awardSoulsForCreatureDeaths, soulHarvestThreshold } from './soulHarvest';
import {SKELETON_KING_ID,royalTargets} from './skeletonKing';
import {TIME_DRAGON,timeAct,timeBeforeStart,timeManaSpent,timeTurnStart} from './grayTimeWave';
import {getAdjacentMoveSlots} from './validation';
import {resolveFrostEffect} from './frostWave';
import { HYDRA_QUEEN_DAY, HYDRA_QUEEN_NIGHT, HYDRA_ROYAL_GUARD, isHydraQueenForm, syncHydraQueenForms, hatchHydraEgg } from './greenHydraQueen';
import {advanceMidasTurn, resolveMidasEffect, debitMidasTemporaryMana, expireMidasTemporaryMana, midasPlayableMana, spendMidasCrown} from './midas';
import {isQueenDamageReduced, isQueenYellowCreature, offerExcaliburChoice} from './midasQueen';
import {armMidasRaid,hasMidasRaid,markMidasRaidKill,MIDAS_RAID_ID} from './midasRaid';
import { hasMidasRedeploySpace, midasVillageCandidates, MIDAS_SUPPORT_IDS } from './midasSupport';
import {advanceGrayDragon,phaseGrayDragonBreath,scheduleGrayDragonClaw} from './grayDragon';
import {grayDragonEyesBounds} from './grayDragonEyes';
import {advanceGrayPugs,resolveGreatTimeChaos} from './grayChaos';
import {EMBER_SUNFORGE,emberAfterDamage,emberBurnExtra,emberDaybreak,emberDeathPulse,emberEndTurn,emberLoseHP,emberPactPrevents,emberPactPrice,emberStartTurn,resolveEmber} from './redEmber';
import {bankEdenHealing,edenBlocksCard,isTofu,resolveEdenEffect} from './whiteEden';
import {recordPermanentExile,restoreExileTimeline} from './grayTimeline';
import {offerGrayModeChoice} from './grayModeChoice';
import {isGrayAfk} from './grayClockControl';
import {advanceGrayTempo,expireGrayCoins,forfeitSpeedrunners,resolveGrayTempo} from './grayTempo';
import {advanceGrayTrain,getGrayTrainDueTurn,summonGrayTrain} from './grayTrain';
import {advanceGrayCoreAtStart,offerGrayPhaseSlotChoice,resolveGrayCore,spendGrayCardTime} from './grayCore';
import {ageEvangelineCosts,resolveEvangelineEffect,syncEvangelineForms,toVampireBase,isEvangeline,isValerian} from './purpleEvangeline';
import {ERESA_DAY,ERESA_NIGHT,syncEresaForms,LEVIATHAN_PIECES,combineLeviathanHand} from './glojoConfirmed';
import { awakenWhiteDamageCrest, preventsWhiteCreatureDamage, randomWhiteIndex, setWhiteZone, storeWhiteHealing, WHITE_DOME_CHARGE_CAP, WHITE_STATUS_CLEANSE, whiteRemielMultiplier } from './whiteTime';
import { findCardDefView, findCardDef, getCardDef, getAllCards, getCollectibleCards, getRandomCollectibleCards } from './cardRegistry';
import type { GameEvent } from './events';
import {
  applyTurnStartManaAndUntap,
  cloneManaPool,
  getTotalAvailableMana,
  MANA_COLOR_ORDER,
  spendManaAutoTap,
  withInstanceManaCost,
} from './mana';
import {
  getBoardMinions,
  getEffectiveCreatureStats,
  chooseTitanLockSlot,
  getFreeBoardSlots,
  getOctopusGrappleTarget,
  isBoardSlotAvailable,
  isFlankSlot,
  isCenterSlot,
} from './positioning';
import { nextInt, shuffleWithRng } from './rng';
import { applyHandBurnMark, canChooseForgeDrill } from './handBurn';
import {
  applyDamageWithArmorAndLaceration,
  applyHealingWithLaceration,heroHealingForTurn,
  createEmptyStatuses,
  addFrostResistance, creatureFreezeChance,
  consumeArmor,
  resolveStartOfTurnStatuses,
  resolveWetFreezeTick,
  resolveBleedingOnCombatAction,
  consumeBleeding, awardForestReclaimLethal,
  getBleedingDamage, getWetTurns, getBurnStacks, setBurnStacks, syncValerianSunlightBurn,
} from './status';
import {
  BURN_COMBUSTION_BONUS,
  isFrozen,
  BURN_IMMUNITY_OWNER_TURNS,
  BURN_MAX_TICKS,
  BURN_COMBUSTION_STACKS,
  DAY_NIGHT_CYCLE_TURNS,
  DAY_NIGHT_SHIFT_COOLDOWN_ROUNDS,
  MAX_MANA_PER_COLOR,
  MAX_TIME_EXTENSIONS_PER_MATCH,
  TURN_GUIDELINE_MS,
  WET_OWNER_TURNS,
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
  type StatusKind,
  type StatusEffects,
  MAX_CREATURE_SLOTS,
  type TargetRef,
} from './types';
import { getOpponentId, hasKeyword } from './validation';

const WILD_FOOD_IDS = ['glo-pdf-tok-fruit','glo-tok-grn-boar-meat','dec13-green-007','red-rework-raw-meat'] as const;

/** Place in first free back-row slot without occupying the creature board. */
export function placeAltar(player: PlayerState, card: CardInstance, extra?: Partial<import('./types').AltarInstance>): boolean {
  const slots=player.altars??(player.altars=[null,null,null]);
  const i=slots.findIndex(a=>a===null);
  if(i<0)return false;
  slots[i]={instanceId:card.instanceId,cardId:card.cardId,...(card.createdToken&&{createdToken:true}),...extra};
  return true;
}

export function settleAltars(draft:GameState,events:GameEvent[]):void {
  for(const side of ['player','ai'] as const){
    const p=draft.players[side];
    if(p.coreWhitePacts)p.coreWhitePacts=p.coreWhitePacts.filter(pact=>pact.kind!=='BUFF_ENEMY'||(pact.targetId&&getBoardMinions(draft.players[getOpponentId(side)]).some(m=>m.instanceId===pact.targetId&&m.health>0&&!m.diveState)));
    for(const [i,a] of (p.altars??[]).entries()){
      if(!a||a.cardId==='million-year-004')continue;
      let finish=false;
      if([10,26,27,31,57].some(row=>a.cardId===tofuCardId(row)))finish=false;
      else if([60,85].some(row=>a.cardId===tofuCardId(row)))finish=(a.remaining??0)<=0;
      else if(a.cardId==='ccr-green-074')finish=false;
      else if(a.cardId==='ccr-yellow-035'||a.cardId==='ccr-blue-141')finish=(a.remaining??0)<=0;
      else if(isGbrRedPatchAltar(a.cardId))finish=gbrRedAltarFinished(draft,side,a);
      else if(a.cardId==='midas-campaign-033')finish=(p.midasNoAttackThrough??-1)<draft.turnNumber;
      else if(a.cardId==='midas-campaign-004'||a.cardId==='midas-campaign-011'||a.cardId==='midas-campaign-016'||a.cardId==='dec13-midas-034'||a.cardId==='dec13-midas-037')finish=false;
      else if(a.cardId==='gray-v2-155'||a.cardId==='gray-v2-149'||a.cardId==='gray-v2-142'||a.cardId==='gray-v2-141')finish=grayV2AltarFinished(draft,side,a);
      else if(a.cardId==='million-year-047'||a.cardId==='million-year-026'||a.cardId==='gbr-v2-blue-153'){
        const job=p.scheduledBlueEffects?.find(entry=>entry.sourceInstanceId===a.instanceId);
        finish=!job;
        if(job)a.remaining=job.dueTurn===undefined?job.turns:Math.max(0,Math.ceil((job.dueTurn-draft.turnNumber)/(job.ownerOnly?2:1)));
      }
      else if(a.cardId==='gbr-v2-red-131')finish=draft.timeOfDay==='NIGHT';
      else if(a.cardId==='core-white-v2-126')finish=!getBoardMinions(p).some(m=>m.coreWhiteOath?.groupId===a.instanceId&&!m.diveState&&m.health>0);
      else if(a.cardId==='core-white-v2-083')finish=!getBoardMinions(p).some(m=>m.instanceId===a.targetId&&m.coreWhitePriestDueTurn!==undefined&&!m.diveState&&m.health>0);
      else finish=!Object.values(draft.players).some(x=>x.coreWhitePacts?.some(pact=>pact.sourceId===a.instanceId));
      if(finish){
        p.altars![i]=null;
        const {remaining,targetId,oathBroken,gbrRedSide,gbrRedSlots,gbrRedGoal,gbrRedDrawIds,gbrRedCommand,...card}=a;
        addCardToGraveyard(draft,side,card,events,!!findCardDef(a.cardId)?.collectible);
      }
    }
  }
}

export function advanceAltarOwnerTurn(draft:GameState,side:PlayerId,events:GameEvent[]):void {
  for(const a of draft.players[side].altars??[]){
    if(a?.cardId==='ccr-yellow-035'&&a.remaining){gainResource(draft,side,'YELLOW',2,a.cardId,events);a.remaining--;continue;}
    if(a?.cardId!=='ccr-blue-141'||!a.remaining)continue;
    const p=draft.players[side];
    p.maxManaPool.BLUE=Math.max(0,p.maxManaPool.BLUE-2);
    p.manaPool.BLUE=Math.min(p.maxManaPool.BLUE,p.manaPool.BLUE);
    a.remaining--;
    emitManaUpdated(draft,side,events);
  }
  settleAltars(draft,events);
}

function cloneStatuses(s: PlayerState['hero']['statuses']): typeof s {
  return { ...s,
    ...(s.bleedingDamage && {bleedingDamage:[...s.bleedingDamage]}),
    ...(s.bleedingForestReclaim && {bleedingForestReclaim:[...s.bleedingForestReclaim]}),
    ...(s.wetTurns && {wetTurns:[...s.wetTurns]}),
    ...(s.burnStacks && {burnStacks:s.burnStacks.map(stack => ({...stack}))}),
  };
}

function clonePlayerState(player: PlayerState): PlayerState {
  return {
    ...player,
    ...(player.tofuRestedIds&&{tofuRestedIds:[...player.tofuRestedIds]}),
    ...(player.tofuAwardedIds&&{tofuAwardedIds:[...player.tofuAwardedIds]}),
    ...(player.tofuCookJob&&{tofuCookJob:{...player.tofuCookJob,ingredients:player.tofuCookJob.ingredients.map(c=>({...c})),menus:[...player.tofuCookJob.menus],usedRows:[...player.tofuCookJob.usedRows],scores:player.tofuCookJob.scores.map(c=>({...c}))}}),
    ...(player.tofuCookReport&&{tofuCookReport:{...player.tofuCookReport,menus:[...player.tofuCookReport.menus],rewards:[...player.tofuCookReport.rewards],scores:player.tofuCookReport.scores.map(c=>({...c}))}}),
    ...(player.midasQueenCostBands&&{midasQueenCostBands:{...player.midasQueenCostBands}}),
    ...(player.altars&&{altars:player.altars.map(a=>a?{...a,gbrRedSlots:a.gbrRedSlots&&[...a.gbrRedSlots],gbrRedDrawIds:a.gbrRedDrawIds&&[...a.gbrRedDrawIds],
      gbrRedCommand:a.gbrRedCommand&&Object.fromEntries(Object.entries(a.gbrRedCommand).map(([side,q])=>[side,{...q,ids:[...q.ids]}]))}:null)}),
    ...(player.coreWhitePacts&&{coreWhitePacts:player.coreWhitePacts.map(p=>({...p,targetIds:p.targetIds&&[...p.targetIds],violatedIds:p.violatedIds&&[...p.violatedIds]}))}),
    ...(player.coreWhiteLastHeroDamage&&{coreWhiteLastHeroDamage:{...player.coreWhiteLastHeroDamage,ids:[...player.coreWhiteLastHeroDamage.ids]}}),
    ...(player.coreWhiteLastAttackers&&{coreWhiteLastAttackers:{...player.coreWhiteLastAttackers,ids:[...player.coreWhiteLastAttackers.ids]}}),
    ...(player.gbrRedRaySlots&&{gbrRedRaySlots:{...player.gbrRedRaySlots}}),
    ...(player.gbrRedMarkedSlots&&{gbrRedMarkedSlots:[...player.gbrRedMarkedSlots]}),
    ...(player.blackMadnessInfusions&&{blackMadnessInfusions:player.blackMadnessInfusions.map(x=>({...x}))}),
    ...(player.w7 ? { w7: { ...player.w7, faithTurn: { ...player.w7.faithTurn } } } : {}),
    ...(player.salvageSlots&&{salvageSlots:[...player.salvageSlots]}),
    ...(player.kingReturns&&{kingReturns:{...player.kingReturns}}),
    ...(player.returningKings&&{returningKings:[...player.returningKings]}),
    ...(player.grayV2SheepBeds&&{grayV2SheepBeds:[...player.grayV2SheepBeds]}),
    ...(player.grayV2OutsideFields&&{grayV2OutsideFields:player.grayV2OutsideFields.map(f=>({...f}))}),
    ...(player.grayV2BankDamageJobs&&{grayV2BankDamageJobs:player.grayV2BankDamageJobs.map(j=>({...j}))}),
    ...(player.grayV2OrderGroups&&{grayV2OrderGroups:player.grayV2OrderGroups.map(g=>[...g])}),
    ...(player.grayV2Deliveries&&{grayV2Deliveries:player.grayV2Deliveries.map(j=>({...j,card:{...j.card}}))}),
    ...(player.grayV2Boxes&&{grayV2Boxes:player.grayV2Boxes.map(j=>({...j,card:{...j.card}}))}),
    ...(player.grayV2ExileJobs&&{grayV2ExileJobs:player.grayV2ExileJobs.map(j=>({...j}))}),
    ...(player.grayV2WheelJobs&&{grayV2WheelJobs:player.grayV2WheelJobs.map(j=>({...j}))}),
    ...(player.grayV2Luggage&&{grayV2Luggage:player.grayV2Luggage.map(j=>({...j,card:{...j.card}}))}),
    ...(player.grayV2BouquetHeld&&{grayV2BouquetHeld:player.grayV2BouquetHeld.map(j=>({...j,card:{...j.card,...(j.card.myrEgg&&{myrEgg:{...j.card.myrEgg}}),...(j.card.coloredManaDiscount&&{coloredManaDiscount:{...j.card.coloredManaDiscount}})}}))}),
    ...(player.grayV2SlotJobs&&{grayV2SlotJobs:player.grayV2SlotJobs.map(job=>({...job}))}),
    ...(player.grayV2ClockJobs&&{grayV2ClockJobs:player.grayV2ClockJobs.map(job=>({...job}))}),
    ...(player.grayV2DisturbJobs&&{grayV2DisturbJobs:player.grayV2DisturbJobs.map(j=>({...j}))}),
    ...(player.grayV2Timeline&&{grayV2Timeline:{...player.grayV2Timeline,powers:[...player.grayV2Timeline.powers]}}),
    ...(player.grayV2AfkJobs&&{grayV2AfkJobs:player.grayV2AfkJobs.map(job=>({...job}))}),
    ...(player.timeJobs&&{timeJobs:player.timeJobs.map(j=>({...j}))}),
    ...(player.evangelineCostTurns && {evangelineCostTurns:[...player.evangelineCostTurns]}),
    ...(player.purpleBloodRain && {purpleBloodRain:player.purpleBloodRain.map(entry=>({...entry}))}),
    ...(player.scheduledGrayCore && {scheduledGrayCore:player.scheduledGrayCore.map(entry=>({...entry}))}),
    ...(player.frostStoneReward && {frostStoneReward:{...player.frostStoneReward}}),
    ...(player.scheduledBlueEffects && { scheduledBlueEffects:player.scheduledBlueEffects.map(entry => ({...entry, effects:[...entry.effects]})) }),
    ...(player.pendingCreatureEchoes ? {pendingCreatureEchoes:[...player.pendingCreatureEchoes]} : {}),
    ...(player.allyDeathSummonUsage ? {allyDeathSummonUsage:{...player.allyDeathSummonUsage}} : {}),
    hero: {
      ...player.hero,
      colors: [...player.hero.colors],
      statuses: cloneStatuses(player.hero.statuses),
    },
    manaPool: cloneManaPool(player.manaPool),
    ...(player.oncePerMatchEffectsUsed ? { oncePerMatchEffectsUsed: [...player.oncePerMatchEffectsUsed] } : {}),
    maxManaPool: cloneManaPool(player.maxManaPool),
    tappedLands: cloneManaPool(player.tappedLands),
    resources: cloneManaPool(player.resources),
    resourceUsesThisTurn: cloneManaPool(player.resourceUsesThisTurn),
    ...(player.exiledCards && { exiledCards: player.exiledCards.map(card => ({ ...card,
      ...(card.coloredManaDiscount && {coloredManaDiscount:{...card.coloredManaDiscount}}),
    })) }),
    deck: player.deck.map((c) => ({ ...c })),
    hand: player.hand.map((c) => ({ ...c })),
    graveyard: player.graveyard.map((c) => ({ ...c })),
    phasedOut: player.phasedOut.map((p) => ({
      ...p,
      minion: {
        ...p.minion,
        ...(p.minion.w7Oath&&{w7Oath:{...p.minion.w7Oath}}),
        ...(p.minion.coreWhiteOath&&{coreWhiteOath:{...p.minion.coreWhiteOath}}),
        ...(p.minion.w7Burden&&{w7Burden:{...p.minion.w7Burden}}),
        keywords: [...p.minion.keywords],
        tempKeywords: [...p.minion.tempKeywords],
        statuses: cloneStatuses(p.minion.statuses),
        combatWear: p.minion.combatWear ? { ...p.minion.combatWear } : undefined,
        ...(p.minion.timedArmor ? { timedArmor: p.minion.timedArmor.map((e) => ({ ...e })) } : {}),
        ...(p.minion.timedKeywords ? { timedKeywords: p.minion.timedKeywords.map((e) => ({ ...e })) } : {}),
        ...(p.minion.pendingEndTurnArmor ? { pendingEndTurnArmor: p.minion.pendingEndTurnArmor.map((e) => ({ ...e })) } : {}),
        ...(p.minion.timedAttackReductions ? { timedAttackReductions: p.minion.timedAttackReductions.map((e) => ({ ...e })) } : {}),
      },
    })),
    ...(player.pendingMeteors ? { pendingMeteors: player.pendingMeteors.map((meteor) => ({ ...meteor })) } : {}),
    ...(player.scheduledDraws ? { scheduledDraws: player.scheduledDraws.map((draw) => ({ ...draw })) } : {}),
    deckColors: [...player.deckColors],
    board: player.board.map((m) =>
      m
        ? {
            ...m,
            ...(m.w7Oath&&{w7Oath:{...m.w7Oath}}),
            ...(m.coreWhiteOath&&{coreWhiteOath:{...m.coreWhiteOath}}),
            ...(m.w7Burden&&{w7Burden:{...m.w7Burden}}),
            keywords: [...m.keywords],
            tempKeywords: [...m.tempKeywords],
            statuses: cloneStatuses(m.statuses),
            combatWear: m.combatWear ? { ...m.combatWear } : undefined,
            ...(m.timedArmor ? { timedArmor: m.timedArmor.map((e) => ({ ...e })) } : {}),
            ...(m.timedKeywords ? { timedKeywords: m.timedKeywords.map((e) => ({ ...e })) } : {}),
            ...(m.pendingEndTurnArmor ? { pendingEndTurnArmor: m.pendingEndTurnArmor.map((e) => ({ ...e })) } : {}),
            ...(m.timedAttackReductions ? { timedAttackReductions: m.timedAttackReductions.map((e) => ({ ...e })) } : {}),
          }
        : null,
    ),
    field: player.field ? { ...player.field } : null,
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
    ...(combat.heroRedirectUsedIds ? { heroRedirectUsedIds: [...combat.heroRedirectUsedIds] } : {}),
    ...(combat.whiteReflectedIds ? {whiteReflectedIds:[...combat.whiteReflectedIds]} : {}),
    ...(combat.zeroAttackIds ? { zeroAttackIds: [...combat.zeroAttackIds] } : {}),
    ...(combat.attackReductions ? { attackReductions: { ...combat.attackReductions } } : {}),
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
    ...(state.abyssalStrikes&&{abyssalStrikes:state.abyssalStrikes.map(x=>({...x}))}),
    ...(state.salvageChests&&{salvageChests:state.salvageChests.map(c=>({...c,...(c.source&&{source:{...c.source}})}))}),
    ...(state.searingCenterAuras && {searingCenterAuras: state.searingCenterAuras.map(aura => ({
      ...aura, seenInstanceIds: [...aura.seenInstanceIds],
    }))}),
    ...(state.w7QueuedChoices&&{w7QueuedChoices:state.w7QueuedChoices.map(c=>({...c,eligibleInstanceIds:[...(c.eligibleInstanceIds??[])]}))}),
    ...(state.pendingBoardKeepChoice ? { pendingBoardKeepChoice: {
      ...state.pendingBoardKeepChoice,
      ...(state.pendingBoardKeepChoice.grayV2ContractSnapshot&&{grayV2ContractSnapshot:{player:{...state.pendingBoardKeepChoice.grayV2ContractSnapshot.player},ai:{...state.pendingBoardKeepChoice.grayV2ContractSnapshot.ai}}}),
      ...(state.pendingBoardKeepChoice.midasMoveIds ? {midasMoveIds: [...state.pendingBoardKeepChoice.midasMoveIds] as [string,string]} : {}),
      ...(state.pendingBoardKeepChoice.casterKept ? {casterKept: [...state.pendingBoardKeepChoice.casterKept]} : {}),
      ...(state.pendingBoardKeepChoice.eligibleInstanceIds ? {eligibleInstanceIds: [...state.pendingBoardKeepChoice.eligibleInstanceIds]} : {}),
    } } : {}),
    ...(state.pendingDrawHandChoice ? { pendingDrawHandChoice: { ...state.pendingDrawHandChoice } } : {}),
    clock: {
      remainingMs: { ...state.clock.remainingMs },
      ...(state.clock.ownerTurnElapsedMs && { ownerTurnElapsedMs: { ...state.clock.ownerTurnElapsedMs } }),
      turnRemainingMs: state.clock.turnRemainingMs,
      activeClockPlayer: state.clock.activeClockPlayer,
    },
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
export function hasHydraName(definition?: CardDefinition): boolean {
  return !!definition && (/ไฮดร้?า/.test(definition.name) || /\bhydra\b/i.test(definition.nameEn));
}

/** Selection has been validated against the owner's graveyard by the reducer. */
export function resolveHydraGraveDamage(
  draft: GameState, side: PlayerId, sourceInstanceId: string, def: CardDefinition,
  selectedIds: readonly string[], events: GameEvent[],
) {
  const effect = def.effects.find(e => e.type === 'HYDRA_GRAVE_DAMAGE');
  if (!effect || !selectedIds.length) return;
  const player = draft.players[side];
  const selected = new Set(selectedIds);
  const exiled = player.graveyard.filter(card => selected.has(card.instanceId) && hasHydraName(findCardDef(card.cardId)) && (effect.mode!=='BLEED'||findCardDef(card.cardId)?.type==='CREATURE'));
  if (!exiled.length) return;
  const exileIds = new Set(exiled.map(card=>card.instanceId));
  player.graveyard = player.graveyard.filter(card=>!exileIds.has(card.instanceId));
  events.push({id:allocEventId(draft),type:'SPELL_CAST',playerId:side,instanceId:sourceInstanceId,cardId:def.id});
  for (const card of exiled) recordPermanentExile(draft,side,card);
  events.push({id:allocEventId(draft),type:'GRAVEYARD_UPDATED',playerId:side,
    count:player.graveyard.length,removedCardIds:exiled.map(card=>card.cardId)});
  const enemy = draft.players[getOpponentId(side)];
  if(effect.mode==='BLEED'){
    for(const spent of exiled){
      const pool=getBoardMinions(enemy).filter(m=>m.health>0&&getEffectiveCreatureStats(draft,m).health>0&&m.diveState?.level!=='ABYSSAL');
      if(!pool.length)break;
      const roll=nextInt(draft.rngState,pool.length);
      draft.rngState=roll.nextState;
      applyStatus(draft,side,{kind:'MINION',instanceId:pool[roll.value].instanceId},'bleeding',1,events,
        Math.max(0,findCardDef(spent.cardId)?.attack??0));
      resolveDeaths(draft,events);
    }
    return;
  }
  const living = () => getBoardMinions(enemy).filter(m=>getEffectiveCreatureStats(draft,m).health>0);
  const hit = (m: MinionInstance, amount: number) =>
    applyDamage(draft,side,sourceInstanceId,def.id,{kind:'MINION',instanceId:m.instanceId},amount,events);
  if (effect.mode === 'BOARD') {
    for (const m of living()) hit(m,exiled.length);
    return;
  }
  for (let i=0;i<exiled.length;i++) {
    const pool=living();
    if (!pool.length) break; // no fallback damage to heroes
    const roll=nextInt(draft.rngState,pool.length);
    draft.rngState=roll.nextState;
    hit(pool[roll.value],1);
  }
}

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
 * Updates `clock.activeClockPlayer` to whoever currently holds decision responsibility.
 */
export function syncActiveClockPlayer(draft: GameState): void {
  if (draft.phase !== 'PLAYING') {
    draft.clock.activeClockPlayer = null;
    return;
  }
  if (draft.pendingBoardKeepChoice) {
    draft.clock.activeClockPlayer = draft.pendingBoardKeepChoice.playerId;
    return;
  }
  if (draft.pendingDrawHandChoice) {
    draft.clock.activeClockPlayer = draft.pendingDrawHandChoice.playerId;
    return;
  }
  if (draft.turnStep === 'DECLARE_BLOCKERS' && draft.combat) {
    draft.clock.activeClockPlayer = draft.combat.defendingPlayer;
    return;
  }
  if (draft.turnStep === 'COMBAT_TRICKS' && draft.combat) {
    draft.clock.activeClockPlayer = draft.combat.priorityPlayer;
    return;
  }
  draft.clock.activeClockPlayer = draft.activePlayer;
}

/**
 * Emits a CLOCK_UPDATED event reflecting current remaining match & turn guideline timers.
 */
export function emitClockUpdated(draft: GameState, events: GameEvent[]): void {
  noteAmber(draft,'player',0,events);noteAmber(draft,'ai',0,events);
  settleGrayV2HeirClock(draft,events);
  advanceGrayV2TimelineOnClock(draft,events);
  events.push({
    id: allocEventId(draft),
    type: 'CLOCK_UPDATED',
    remainingMs: { ...draft.clock.remainingMs },
    ...(draft.clock.ownerTurnElapsedMs && { ownerTurnElapsedMs: { ...draft.clock.ownerTurnElapsedMs } }),
    turnRemainingMs: draft.clock.turnRemainingMs,
    activeClockPlayer: draft.clock.activeClockPlayer,
  });
}

/**
 * Checks whether either player's match chess clock has hit <= 0 and ends the match if so.
 */
export function checkClockExpiration(draft: GameState, events: GameEvent[]): void {
  if (draft.phase === 'GAME_OVER') {
    return;
  }
  const playerOut = draft.clock.remainingMs.player <= 0;
  const aiOut = draft.clock.remainingMs.ai <= 0;
  if (!playerOut && !aiOut) {
    return;
  }

  const winner =
    playerOut && aiOut ? 'DRAW' : aiOut ? 'PLAYER_WIN' : 'AI_WIN';

  draft.winner = winner;
  draft.endReason = 'CLOCK_EXPIRED';
  draft.phase = 'GAME_OVER';
  delete draft.pendingDrawHandChoice;
  delete draft.pendingBoardKeepChoice;
  draft.combat = null;
  draft.clock.activeClockPlayer = null;

  events.push({
    id: allocEventId(draft),
    type: 'GAME_OVER',
    winner,
    reason: 'CLOCK_EXPIRED',
    turnNumber: draft.turnNumber,
  });
}

/**
 * Emits a standardized MANA_UPDATED event reflecting both 7-color pools and total scalar mana.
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
 * while consuming temporary mana before tapping permanent mana. Returns total mana spent.
 */
export function spendPlayerMana(
  draft: GameState,
  playerId: PlayerId,
  cost: ManaCost,
  effectiveX: number,
  events: GameEvent[],
  actionInstanceId?: string,
): number {
  const player = draft.players[playerId];
  const prevPool = cloneManaPool(player.manaPool);
  const prevTapped = cloneManaPool(player.tappedLands);

  const available=midasPlayableMana(player,actionInstanceId);
  const locked=prevPool.YELLOW-available.YELLOW;
  const result = spendManaAutoTap(
    available,
    player.tappedLands,
    cost,
    effectiveX,
    player.deckColors,
  );

  const crownUsed=spendMidasCrown(player,available.YELLOW-result.manaPool.YELLOW,actionInstanceId);
  result.manaPool.YELLOW+=locked;
  player.manaPool = result.manaPool;
  if(player.grayCoinManaThisTurn){
    const remainder=Math.max(0,player.grayCoinManaThisTurn-(prevPool.GRAY-result.manaPool.GRAY));
    if(remainder)player.grayCoinManaThisTurn=remainder;
    else delete player.grayCoinManaThisTurn;
  }
  const spentBlue = prevPool.BLUE - result.manaPool.BLUE;
  if (spentBlue > 0) {
    player.blueManaSpent = (player.blueManaSpent ?? 0) + spentBlue;
    if (player.flaskBlueThisTurn) player.flaskBlueThisTurn = Math.max(0, player.flaskBlueThisTurn - spentBlue);
  }
  for (const color of MANA_COLOR_ORDER) {
    const prevTemp = Math.max(
      0,
      prevPool[color] - Math.max(0, player.maxManaPool[color] - prevTapped[color]),
    );
    const spentFromColor = prevPool[color] - result.manaPool[color];
    timeManaSpent(draft,playerId,color,spentFromColor);
    const landSpent = Math.max(0, spentFromColor - prevTemp);
    debitMidasTemporaryMana(player,color,spentFromColor-(color==='YELLOW'?crownUsed:0));
    if(player.edenTemporaryMana?.[color])player.edenTemporaryMana={...player.edenTemporaryMana,[color]:Math.max(0,player.edenTemporaryMana[color]-spentFromColor)};
    player.tappedLands[color] = Math.min(
      player.maxManaPool[color],
      prevTapped[color] + landSpent,
    );
  }

  emitManaUpdated(draft, playerId, events);
  if(prevPool.WHITE>0&&result.manaPool.WHITE===0)breakCoreWhitePacts(draft,playerId,"MANA",events);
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

export function removeCreatureFromCombatTracking(draft: GameState, instanceId: string): void {
  for(const p of Object.values(draft.players))if(p.scheduledBlueEffects)p.scheduledBlueEffects=p.scheduledBlueEffects.filter(e=>!(e.sourceInstanceId===instanceId&&e.cardId==='dec12-black-047'));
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
 * Determines which Graveyard Resource color a card converts into based on majority colored pips
 * (deterministic RNG tiebreak via `nextInt`, colorless fallback to `player.hero.color`).
 */
function resolveResourceColorForCard(
  draft: GameState,
  ownerId: PlayerId,
  cardId: string,
): ManaColor {
  const player = draft.players[ownerId];
  const def = findCardDef(cardId);
  if (!def) {
    return player.hero.color;
  }

  let maxPip = 0;
  for (const color of MANA_COLOR_ORDER) {
    const pip = def.manaCost.colored[color] ?? 0;
    if (pip > maxPip) {
      maxPip = pip;
    }
  }

  if (maxPip <= 0) {
    return def.manaCost.xColor ?? (def.resourceOnTokenDeath && def.colors.length===1 ? def.colors[0] : player.hero.color);
  }

  const tied: ManaColor[] = [];
  for (const color of MANA_COLOR_ORDER) {
    if ((def.manaCost.colored[color] ?? 0) === maxPip) {
      tied.push(color);
    }
  }

  if (tied.length === 1) {
    return tied[0];
  }

  const roll = nextInt(draft.rngState, tied.length);
  draft.rngState = roll.nextState;
  return tied[roll.value];
}

export function spendSupplementalResource(draft:GameState,playerId:PlayerId,color:ManaColor,amount:number,events:GameEvent[]) {
  const player=draft.players[playerId];
  player.resources[color]-=amount;
  if(color==='GREEN'&&amount>0)noteAmber(draft,playerId,amount,events);
  events.push({id:allocEventId(draft),type:'RESOURCE_USED',playerId,color,costPaid:amount,
    remaining:player.resources[color],usesThisTurn:player.resourceUsesThisTurn[color]});
  if(color==="WHITE"&&amount>0)breakCoreWhitePacts(draft,playerId,"LIGHT",events);
}

export function getGraveResourceAmount(printedCost: number): number {
  return 1 + [8, 12, 16, 20, 24, 30].filter(threshold => printedCost >= threshold).length;
}

export function gainResource(draft: GameState, playerId: PlayerId, color: ManaColor, amount: number, sourceCardId: string, events: GameEvent[],explicitBloodConversion=false): void {
  const owner=draft.players[playerId];
  if(color==='BLACK'&&owner.manorBloodContract&&!explicitBloodConversion)return;
  const resources = owner.resources;
  resources[color] = (resources[color] ?? 0) + amount;
  events.push({ id: allocEventId(draft), type: 'RESOURCE_GAINED', playerId, color, amount,
    newTotal: resources[color], sourceCardId });
  if(color==='GREEN')advancePansaSeeds(draft,playerId,amount,events);
}

/**
 * Appends a card to `ownerId`'s graveyard, emits GRAVEYARD_UPDATED, converts it into
 * Graveyard Resources of its majority colored pip when eligible, and emits RESOURCE_GAINED.
 */
function advanceGraveyardFog(draft: GameState): void {
  for (const player of Object.values(draft.players)) {
    if (draft.timeOfDay === 'DAY') delete player.graveyardFogActive;
    else if (player.graveyardFogWaiting) {
      player.graveyardFogActive = true;
      delete player.graveyardFogWaiting;
    }
  }
}

/** Applies the public grave ward only to an actual cross-grave transfer. */
export function transferGraveCards(draft:GameState, from:PlayerId, to:PlayerId, requested:readonly CardInstance[], events:GameEvent[]):number {
  if(from===to)return 0;
  const source=draft.players[from],dest=draft.players[to];
  const wanted=new Set(requested.map(c=>c.instanceId));
  const moved=source.graveyard.filter(c=>wanted.has(c.instanceId));
  if(!moved.length)return 0;
  if(source.blackGraveWard!==undefined){
    if(moved.length<=source.blackGraveWard)return 0;
    delete source.blackGraveWard;
  }
  source.graveyard=source.graveyard.filter(c=>!wanted.has(c.instanceId));
  dest.graveyard.push(...moved.map(c=>({...c,graveyardOriginalOwnerId:c.graveyardOriginalOwnerId??from})));
  const ids=moved.map(c=>c.cardId);
  events.push({id:allocEventId(draft),type:'GRAVEYARD_UPDATED',playerId:from,count:source.graveyard.length,removedCardIds:ids});
  events.push({id:allocEventId(draft),type:'GRAVEYARD_UPDATED',playerId:to,count:dest.graveyard.length,addedCardIds:ids});
  return moved.length;
}

export function addCardToGraveyard(
  draft: GameState,
  ownerId: PlayerId,
  card: CardInstance,
  events: GameEvent[],
  grantResource = true,
  graveyardOwnerId = ownerId,
): void {
  if(hasTofuPot(draft.players[ownerId])&&isTofuCreatureDef(findCardDef(card.cardId))){recordPermanentExile(draft,ownerId,card);return;}
  const graveyard = draft.players[graveyardOwnerId].graveyard;
  graveyard.push({
    instanceId: card.instanceId,
    cardId: card.cardId,
    ...(card.myrEgg&&{myrEgg:{...card.myrEgg}}),
    ...(card.myrHatch&&{myrHatch:card.myrHatch}),
    ...(card.midasStatueCost!==undefined&&{midasStatueCost:card.midasStatueCost}),
    ...(card.midasCoatingCost!==undefined&&{midasCoatingCost:card.midasCoatingCost}),
    ...(card.cardId===SPIRIT_POT && {potBuriedWithoutCast:card.potBuriedWithoutCast??true}),
    ...(card.soulHarvestRecasts && {soulHarvestRecasts:card.soulHarvestRecasts}),
    ...(card.gbrXinglingMask!==undefined&&{gbrXinglingMask:card.gbrXinglingMask}),
    ...(card.gbrXinglingUsedTurn!==undefined&&{gbrXinglingUsedTurn:card.gbrXinglingUsedTurn}),
    ...(graveyardOwnerId !== ownerId && {graveyardOriginalOwnerId:ownerId}),
    ...(card.createdToken && {createdToken:true}),
    ...(card.coloredManaDiscount && {coloredManaDiscount: {...card.coloredManaDiscount}}),
    ...(card.coreWhiteGenericCost!==undefined&&{coreWhiteGenericCost:card.coreWhiteGenericCost}),
    ...(card.fixedManaPip && {fixedManaPip:card.fixedManaPip}),
  });
  events.push({
    id: allocEventId(draft),
    type: 'GRAVEYARD_UPDATED',
    playerId: graveyardOwnerId,
    count: graveyard.length,
    addedCardIds: [card.cardId],
  });

  if (!grantResource||card.cardId===eggId) return;
  const resourceColor = resolveResourceColorForCard(draft, ownerId, card.cardId);
  const amount = getGraveResourceAmount(midasCurrentCost(findCardDef(card.cardId)?.cost??0,card));
  gainResource(draft,ownerId,resourceColor,amount,card.cardId,events);
}

/**
 * Draws `count` cards for `playerId`, handling fatigue damage when the deck is empty.
 */
export function drawCards(
  draft: GameState,
  playerId: PlayerId,
  count: number,
  events: GameEvent[],
  firstIndex: number | 'BOTTOM' = 0,
  drawOrigin?:'NORMAL'|'RESOURCE',
): CardInstance[] {
  const player = draft.players[playerId];
  const addedToHand: CardInstance[] = [];

  const fromBottom = firstIndex === 'BOTTOM';
  let nextIndex = typeof firstIndex === 'number' ? firstIndex : 0;
  for (let i = 0; i < count; i++) {
    if (player.deck.length === 0) {
      player.fatigueCounter += 1;
      const damage = player.fatigueCounter;
      const previousHp=player.hero.hp;
      player.hero.hp -= damage;
      recordManorBloodLoss(draft,playerId,Math.min(Math.max(0,previousHp),damage),events);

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

    const treasure = !fromBottom&&(arguments.length===4||drawOrigin==='RESOURCE')?floorIndex(draft,playerId,1):-1;
    const drawn = fromBottom ? player.deck.pop()! : player.deck.splice(treasure>=0?treasure:nextIndex, 1)[0]!;
    nextIndex = 0;
    if(edenBlocksCard(draft,playerId,drawn.cardId)){recordPermanentExile(draft,playerId,drawn);continue;}
    const definition = findCardDef(drawn.cardId);
    if(definition?.id==='midas-campaign-aux-31'){resolveMidasNewWorkerDraw(draft,playerId,events);i--;continue;}
    if (definition?.id==='ccr-blue-141') {
      if(!placeAltar(player,drawn,{remaining:4})){
        resolveEffects(draft,playerId,definition,drawn.instanceId,undefined,events,0,
          [{type:'MODIFY_COLOR_MAX_MANA',color:'BLUE',amount:-8}]);
        addCardToGraveyard(draft,playerId,drawn,events,false);
      }
      continue;
    }
    if (definition?.autoCastOnDraw) {
      events.push({ id:allocEventId(draft), type:'SPELL_CAST', playerId, instanceId:drawn.instanceId, cardId:drawn.cardId });
      resolveEffects(draft,playerId,definition,drawn.instanceId,undefined,events);
      addCardToGraveyard(draft,playerId,drawn,events,false);
      if (FRUIT_IDS.some(id=>id===drawn.cardId) && player.hero.hp<=0) break;
      i--; // The auto-cast token replaces this draw (all iterations consume a deck card).
      continue;
    }
    grayV2OnDraw(draft,playerId,drawn);
    player.hand.push(drawn);
    addedToHand.push(drawn);
    events.push({
      id: allocEventId(draft),
      type: 'CARD_DRAWN',
      playerId,
      instanceId: drawn.instanceId,
      cardId: drawn.cardId,
      handCount: player.hand.length,
      deckRemaining: player.deck.length,
    });
    if(drawn.cardId==='dec12-black-078')i--;
  }

  if(!drawOrigin&&addedToHand.length>0)for(const pact of [...(player.coreWhitePacts??[])])if((pact.kind==='NO_EXTRA_DRAW'&&pact.throughTurn===draft.turnNumber)||(pact.kind==='VIRTUE_DRAW'&&playerId===draft.activePlayer&&pact.throughTurn>=draft.turnNumber)){
    finishCoreWhitePact(draft,playerId,pact,false,events);
  }
  return addedToHand;
}

function resolveRedExpiry(draft: GameState, events: GameEvent[]): void {
  for (const ownerId of ['player', 'ai'] as const) {
    const player = draft.players[ownerId];
    const before = player.hand.length + player.deck.length;
    const isUnexpired = (card: CardInstance) =>
      card.expiresAtTurn === undefined || card.expiresAtTurn > draft.turnNumber;
    for(const card of [...player.hand,...player.deck]) if(!isUnexpired(card)) recordPermanentExile(draft,ownerId,card);
    player.hand = player.hand.filter(isUnexpired);
    // Moving an unplayed card to the bottom with Green does not disarm the mark.
    player.deck = player.deck.filter(isUnexpired);
    const expired = before - player.hand.length - player.deck.length;
    if (expired === 0) continue;
    player.resources.RED += expired;
    player.hiddenZoneEpoch=(player.hiddenZoneEpoch??0)+1;
    // Expiring a card is not a discard. Do not reveal its ID or call addCardToGraveyard.
    events.push({
      id: allocEventId(draft),
      type: 'RESOURCE_GAINED',
      playerId: ownerId,
      color: 'RED',
      amount: expired,
      newTotal: player.resources.RED,
    });
  }
}

function resolveScheduledDraws(draft: GameState, events: GameEvent[]): void {
  for (const ownerId of ['player', 'ai'] as const) {
    const player = draft.players[ownerId];
    if (!player.scheduledDraws) continue;
    const due = player.scheduledDraws.filter((draw) => draw.dueTurn <= draft.turnNumber);
    if (due.length === 0) continue;
    player.scheduledDraws = player.scheduledDraws.filter((draw) => draw.dueTurn > draft.turnNumber);
    for (const draw of due) drawCards(draft, ownerId, draw.count, events);
  }
}

/**
 * Heals a Hero (strictly capped at maxHp) or Creature (strictly capped at maxHealth),
 * factoring in Laceration healing reduction and friendly HEALING_BONUS Field auras.
 */
/** Public resource hooks only run for W7 decks; each Seraph triggers once in a global turn. */
export function gainNaturalW7Faith(draft:GameState, ownerId:PlayerId, condition:import('./w7Mechanics').FaithSource, eligible:boolean, events:GameEvent[]) {
  const p=draft.players[ownerId];
  if (!p.w7) return;
  const before=p.w7.faith;
  p.w7=awardNaturalFaith(p.w7,condition,draft.turnNumber,eligible);
  if(p.w7.faith>before) triggerW7Seraph(draft,ownerId,events);
}
export function triggerW7Seraph(draft:GameState,ownerId:PlayerId,events:GameEvent[]) {
  const player=draft.players[ownerId];
  for(const seraph of getBoardMinions(player)) {
    if(seraph.cardId !== 'w7-white-008'||seraph.w7SeraphFaithTurn===draft.turnNumber||seraph.diveState) continue;
    // Deterministic fallback while the optional trigger choice UI is being built.
    const choices = getBoardMinions(player).filter(m=>!m.diveState&&m.health>0&&m.health<m.maxHealth)
      .map(m=>({target:{kind:'MINION',instanceId:m.instanceId} as TargetRef,missing:m.maxHealth-m.health}));
    if(player.hero.hp>0&&player.hero.hp<player.hero.maxHp)
      choices.unshift({target:{kind:'HERO',playerId:ownerId},missing:player.hero.maxHp-player.hero.hp});
    const best=choices.sort((a,b)=>b.missing-a.missing)[0];
    if(!best)continue;
    seraph.w7SeraphFaithTurn=draft.turnNumber;
    healTarget(draft,ownerId,seraph.cardId,best.target,1,events);
  }
}
export function grantW7Faith(draft:GameState,side:PlayerId,amount:number,events:GameEvent[]) {
  const p=draft.players[side];
  if(!p.w7)return;
  const prev=p.w7.faith;
  p.w7=addW7Faith(p.w7,amount);
  if(p.w7.faith>prev)triggerW7Seraph(draft,side,events);
}
/** The main White set has its own oath state; retired W7 card IDs are never used. */
export function startCoreWhiteOath(draft:GameState,m:MinionInstance,kind:import('./types').CoreWhiteOathKind,groupId?:string){
  if(m.coreWhiteOath||m.diveState)return false;
  m.coreWhiteOath={kind,startedTurn:draft.turnNumber,remaining:['FLAG','SPEAR','ARMY'].includes(kind)?2:3,...(groupId&&{groupId})};
  return true;
}
function coreWhiteGrowHeroMax(draft:GameState,side:PlayerId,amount:number,events:GameEvent[]){
  const hero=draft.players[side].hero;if(amount<=0)return;
  hero.maxHp+=amount;
  events.push({id:allocEventId(draft),type:'HERO_HP_RESET',playerId:side,hp:hero.hp,maxHp:hero.maxHp});
}
function coreWhiteAllies(draft:GameState,side:PlayerId){
  return getBoardMinions(draft.players[side]).filter(m=>!m.diveState&&getEffectiveCreatureStats(draft,m).health>0);
}
function coreWhiteOathReaction(draft:GameState,m:MinionInstance,sources:MinionInstance[],success:boolean,events:GameEvent[]){
  for(const a of sources){
    if(a.cardId==='core-white-v2-146'){
      const delta=success?1:-1;buffCreature(draft,m,delta,delta,false,undefined,events);
    }else if(a.cardId==='dec11-white-055'){
      if(success)a.coreWhiteOathHealing=(a.coreWhiteOathHealing??0)+1;
      else buffCreature(draft,a,-2,-1,false,undefined,events);
    }else if(a.cardId==='core-white-v2-115'){
      if(!success){applyDamage(draft,m.ownerId,a.instanceId,a.cardId,{kind:'MINION',instanceId:a.instanceId},2,events,{nonCard:true});continue;}
      if(a.coreWhiteCommanderTurn!==draft.turnNumber){a.coreWhiteCommanderTurn=draft.turnNumber;a.coreWhiteCommanderUsed=0;}
      if((a.coreWhiteCommanderUsed??0)>=2)continue;
      const candidates=coreWhiteAllies(draft,m.ownerId).filter(t=>t.instanceId!==a.instanceId);
      if(candidates.length){a.coreWhiteCommanderUsed=(a.coreWhiteCommanderUsed??0)+1;queueW7Choice(draft,m.ownerId,a.cardId,a.instanceId,candidates.map(t=>t.instanceId),1,'W7_BUFF',{casterMustMaximize:true});}
    }
  }
}
function breakCoreWhiteOath(draft:GameState,m:MinionInstance,events:GameEvent[]){
  const oath=m.coreWhiteOath;if(!oath)return;
  delete m.coreWhiteOath;
  const sources=coreWhiteAllies(draft,m.ownerId);
  if(oath.kind==='FLAG'||oath.kind==='SPEAR')buffCreature(draft,m,-3,-3,false,undefined,events);
  else if(oath.kind==='JUSTICE')for(const ally of sources)buffCreature(draft,ally,-3,0,false,undefined,events);
  else if(oath.kind==='AURELIA'){buffCreature(draft,m,-6,-6,false,undefined,events);emberLoseHP(draft,m.ownerId,6,events);}
  else if(oath.kind==='ARMY'){
    const altar=draft.players[m.ownerId].altars?.find(a=>a?.instanceId===oath.groupId);
    if(altar)altar.oathBroken=true;
    applyDamage(draft,m.ownerId,m.instanceId,'core-white-v2-126',{kind:'MINION',instanceId:m.instanceId},2,events,{nonCard:true});
  }
  coreWhiteOathReaction(draft,m,sources,false,events);
}
export function declareCoreWhiteAttack(draft:GameState,side:PlayerId,attackers:string[],events:GameEvent[]){
  let broke=false;
  for(const m of getBoardMinions(draft.players[side]))if(attackers.includes(m.instanceId)&&(m.coreWhiteNoAttackThroughTurn??-1)>=draft.turnNumber){m.coreWhiteJudgmentAttackTurn=draft.turnNumber;delete m.coreWhiteNoAttackThroughTurn;}
  for(const id of attackers)if(declareCoreWhiteWatchedAction(draft,side,id,events))broke=true;
  if(attackers.length)for(const p of [...(draft.players[side].coreWhitePacts??[])]){
    if(p.kind==='CHURCH_OATH'&&p.throughTurn===draft.turnNumber&&attackers.some(id=>p.targetIds?.includes(id)))finishCoreWhitePact(draft,side,p,false,events);
    if((p.kind==='PEACEFUL_NEXT'||p.kind==='PEACE_WARD')&&p.throughTurn===draft.turnNumber)
      finishCoreWhitePact(draft,side,p,false,events);
    if(p.kind==='NO_COMBAT'&&p.throughTurn===draft.turnNumber+2){
      finishCoreWhitePact(draft,side,p,false,events);broke=true;
    }
  }
  for(const m of getBoardMinions(draft.players[side]))if(m.coreWhiteOath&&attackers.includes(m.instanceId)){breakCoreWhiteOath(draft,m,events);broke=true;}
  return broke;
}
export function settleCoreWhiteOaths(draft:GameState,side:PlayerId,events:GameEvent[]){
  const p=draft.players[side],groups=new Map<string,MinionInstance[]>();
  for(const phased of p.phasedOut)delete phased.minion.coreWhiteOath;
  for(const m of getBoardMinions(p)){
    const oath=m.coreWhiteOath;
    if(!oath||oath.startedTurn>=draft.turnNumber||oath.lastCountedTurn===draft.turnNumber)continue;
    if(!coreWhiteAllies(draft,side).some(a=>a.instanceId===m.instanceId)){delete m.coreWhiteOath;continue;}
    oath.lastCountedTurn=draft.turnNumber;
    oath.remaining--;if(oath.remaining>0)continue;
    delete m.coreWhiteOath;
    const sources=coreWhiteAllies(draft,side);
    if(oath.kind==='FLAG'&&!m.keywords.includes('FLYING'))m.keywords.push('FLYING');
    if(oath.kind==='SPEAR'&&!m.keywords.includes('UNTIRING'))m.keywords.push('UNTIRING');
    if(oath.kind==='JUSTICE')for(const foe of coreWhiteAllies(draft,getOpponentId(side)))buffCreature(draft,foe,-3,0,false,undefined,events);
    if(oath.kind==='AURELIA'){buffCreature(draft,m,3,3,false,undefined,events);coreWhiteGrowHeroMax(draft,side,6,events);}
    if(oath.kind==='ARMY'){buffCreature(draft,m,4,4,false,undefined,events);if(oath.groupId){groups.set(oath.groupId,[...(groups.get(oath.groupId)??[]),m]);}}
    coreWhiteOathReaction(draft,m,sources,true,events);
  }
  for(const [groupId,group] of groups)if(group.length>0&&!p.altars?.find(a=>a?.instanceId===groupId)?.oathBroken&&!getBoardMinions(p).some(m=>m.coreWhiteOath?.groupId===groupId))for(const m of group){
    if(!m.keywords.includes('VIGILANCE'))m.keywords.push('VIGILANCE');
    const def=getCardDef('core-white-v2-126');resolveEffects(draft,side,def,'white-army',{kind:'MINION',instanceId:m.instanceId},events,0,WHITE_STATUS_CLEANSE.map(status=>({type:'REMOVE_CREATURE_STATUS',status,amount:'ALL'})));
  }
}

function finishCoreWhitePact(draft:GameState,side:PlayerId,pact:import('./types').CoreWhitePact,success:boolean,events:GameEvent[]){
  const p=draft.players[side];
  p.coreWhitePacts=p.coreWhitePacts?.filter(x=>x!==pact)??[];
  if(!success){
    if(pact.kind==='LIGHT')applyDamage(draft,side,pact.sourceId,pact.cardId,{kind:'HERO',playerId:side},4,events,{piercing:true,nonCard:true});
    if(pact.kind==='PEACE_WARD'){
      const targets=coreWhiteAllies(draft,side).sort((a,b)=>getEffectiveCreatureStats(draft,b).attack-getEffectiveCreatureStats(draft,a).attack||a.slotIndex-b.slotIndex).slice(0,3);
      for(const m of targets)m.coreWhiteZeroThroughTurn=draft.turnNumber+1;
    }
    if(pact.kind==='CHURCH_OATH')for(const m of coreWhiteAllies(draft,side))buffCreature(draft,m,-1,0,false,undefined,events);
    if(pact.kind==='NO_EXTRA_DRAW'){
      if(p.hand.length){const i=randomWhiteIndex(draft,p.hand.length),[card]=p.hand.splice(i,1);addCardToGraveyard(draft,side,card,events);}
      applyDamage(draft,getOpponentId(side),pact.sourceId,pact.cardId,{kind:'HERO',playerId:side},3,events);
    }
    if(pact.kind==='NO_COMBAT')for(const m of coreWhiteAllies(draft,side))applyDamage(draft,side,pact.sourceId,pact.cardId,{kind:'MINION',instanceId:m.instanceId},4,events);
    return;
  }
  if(pact.kind==='LIGHT')gainResource(draft,side,'WHITE',4,pact.cardId,events);
  else if(pact.kind==='BUFF_ENEMY'){
    const target=pact.targetId&&findMinionOnBoard(draft,pact.targetId);
    if(!target||target.minion.diveState||target.minion.health<=0)return;
    healTarget(draft,side,pact.cardId,{kind:'HERO',playerId:side},6,events);
    const eligible=p.hand.filter(c=>findCardDef(c.cardId)?.type==='CREATURE'&&!findCardDef(c.cardId)?.cannotGainStats);
    if(!eligible.length)drawCards(draft,side,2,events);
    else {const shuffled=shuffleWithRng(eligible,draft.rngState);draft.rngState=shuffled.nextState;
      for(const c of shuffled.items.slice(0,3))c.handAttackBonus=(c.handAttackBonus??0)+3;}
  }else if(['VIRTUE_HEAL','VIRTUE_DRAW','VIRTUE_DAMAGE'].includes(pact.kind)){
    const m=pact.targetId?findMinionOnBoard(draft,pact.targetId)?.minion:undefined;
    if(m&&m.ownerId===side&&m.health>0&&!m.diveState){buffCreature(draft,m,4,4,false,undefined,events);if(!m.keywords.includes('VIGILANCE'))m.keywords.push('VIGILANCE');}
  }else if(pact.kind==='NO_ENEMY_HERO_HP'){
    draft.w7QueuedChoices=[...(draft.w7QueuedChoices??[]),{casterId:side,playerId:side,casterCardId:pact.cardId,sourceInstanceId:pact.sourceId,outcome:'WHITE_REWARD',limit:1,casterMustMaximize:true}];
  }else if(pact.kind==='CHURCH_OATH'){
    const candidates=coreWhiteAllies(draft,side),lowest=Math.min(Infinity,...candidates.map(m=>getEffectiveCreatureStats(draft,m).attack));
    const tied=candidates.filter(m=>getEffectiveCreatureStats(draft,m).attack===lowest);
    if(tied.length){const m=tied[randomWhiteIndex(draft,tied.length)];buffCreature(draft,m,1,0,false,undefined,events);healTarget(draft,side,pact.cardId,{kind:'MINION',instanceId:m.instanceId},2,events);}
  }else if(pact.kind==='NO_EXTRA_DRAW'){
    const max=Math.max(...MANA_COLOR_ORDER.map(c=>p.manaPool[c])),colors=MANA_COLOR_ORDER.filter(c=>p.manaPool[c]===max);
    const color=colors[randomWhiteIndex(draft,colors.length)];
    const candidates=getRandomCollectibleCards().filter(c=>c.color===color&&c.cost<=4&&(c.rarity==='COMMON'||c.rarity==='RARE'));
    const shuffled=shuffleWithRng(candidates,draft.rngState);draft.rngState=shuffled.nextState;
    for(const c of shuffled.items.slice(0,2))p.hand.push({cardId:c.id,instanceId:allocInstanceId(draft)});
  }else if(pact.kind==='WATCH_HIGH'){
    healTarget(draft,getOpponentId(side),pact.cardId,{kind:'HERO',playerId:side},2,events);
  }else if(pact.kind==='PEACE_WARD'){
    p.coreWhiteWardThroughTurn=draft.turnNumber+1;
  }else if(pact.kind==='NO_COMBAT'){
    for(const m of coreWhiteAllies(draft,getOpponentId(side)))applyDamage(draft,side,pact.sourceId,pact.cardId,{kind:'MINION',instanceId:m.instanceId},4,events);
  }else if(pact.kind==='PEACEFUL_NEXT'){
    healTarget(draft,side,pact.cardId,{kind:'HERO',playerId:side},6,events);
    const candidates=coreWhiteAllies(draft,side);
    if(candidates.length){const shuffled=shuffleWithRng(candidates,draft.rngState);draft.rngState=shuffled.nextState;
      for(const m of shuffled.items.slice(0,2))buffCreature(draft,m,2,2,false,undefined,events);}
    else drawCards(draft,side,2,events);
  }else{
    p.maxManaPool.WHITE=Math.min(manaCapFor(p,'WHITE'),p.maxManaPool.WHITE+1);
    emitManaUpdated(draft,side,events);
  }
}
export function breakCoreWhitePacts(draft:GameState,side:PlayerId,kind:'LIGHT'|'MANA',events:GameEvent[]){
  if(draft.activePlayer!==side)return;
  for(const pact of [...(draft.players[side].coreWhitePacts??[])])
    if(pact.kind===kind&&draft.turnNumber<=pact.throughTurn)finishCoreWhitePact(draft,side,pact,false,events);
}
function recordCoreWhiteEnemyHeal(draft:GameState,side:PlayerId,amount:number,events:GameEvent[]){
  if(amount<=0)return;
  for(const pact of [...(draft.players[side].coreWhitePacts??[])])
    if((pact.kind==='HEAL_ENEMY'||pact.kind==='VIRTUE_HEAL')&&draft.turnNumber<=pact.throughTurn){
      pact.progress+=amount;
      if(pact.progress>=(pact.kind==='VIRTUE_HEAL'?12:3))finishCoreWhitePact(draft,side,pact,true,events);
    }
}
export function settleCoreWhitePacts(draft:GameState,side:PlayerId,events:GameEvent[]){
  for(const p of Object.values(draft.players))for(const pact of [...(p.coreWhitePacts??[])])if((pact.kind==='NO_ENEMY_HERO_HP'||pact.kind==='VIRTUE_HEAL')&&pact.throughTurn<=draft.turnNumber)finishCoreWhitePact(draft,p.id,pact,pact.kind==='NO_ENEMY_HERO_HP',events);
  for(const pact of [...(draft.players[side].coreWhitePacts??[])])
    if(pact.kind!=='NO_COMBAT'&&pact.kind!=='NO_ENEMY_HERO_HP'&&pact.kind!=='VIRTUE_HEAL'&&draft.turnNumber>=pact.throughTurn)
      finishCoreWhitePact(draft,side,pact,pact.kind!=='HEAL_ENEMY'&&(pact.kind!=='WATCH_HIGH'||!pact.violatedIds?.length),events);
}
export function recordCoreWhiteEnemyHeroDamage(draft:GameState,side:PlayerId,receiver:PlayerId,amount:number,events:GameEvent[]){
  if(side===receiver||amount<=0)return;
  for(const p of [...(draft.players[side].coreWhitePacts??[])])if((p.kind==='NO_ENEMY_HERO_HP'||p.kind==='VIRTUE_DAMAGE')&&p.throughTurn>=draft.turnNumber)finishCoreWhitePact(draft,side,p,false,events);
}
export function declareCoreWhiteWatchedAction(draft:GameState,side:PlayerId,id:string,events:GameEvent[]){
  let violated=false;
  for(const p of draft.players[side].coreWhitePacts??[])if(p.kind==='WATCH_HIGH'&&p.throughTurn===draft.turnNumber&&p.targetIds?.includes(id)&&!p.violatedIds?.includes(id)){
    (p.violatedIds??=[]).push(id);violated=true;
    applyDamage(draft,getOpponentId(side),p.sourceId,p.cardId,{kind:'MINION',instanceId:id},4,events);
  }
  return violated;
}
export function settleCoreWhiteAttackSentence(draft:GameState,side:PlayerId,events:GameEvent[]){
  for(const m of getBoardMinions(draft.players[side]))if(m.coreWhiteJudgmentAttackTurn===draft.turnNumber){
    delete m.coreWhiteJudgmentAttackTurn;setCreatureTapped(draft,side,m,true,events);
    if(m.tapped)m.skipUntapOwnerTurns=(m.skipUntapOwnerTurns??0)+1;
  }
}
export function declareCoreWhiteBlock(draft:GameState,side:PlayerId,blockers:string[],events:GameEvent[]){
  let broke=false;
  if(blockers.length)for(const p of [...(draft.players[side].coreWhitePacts??[])])
    if(p.kind==='NO_COMBAT'&&p.throughTurn===draft.turnNumber+1){finishCoreWhitePact(draft,side,p,false,events);broke=true;}
  return broke;
}
export function startW7Oath(draft:GameState,m:MinionInstance,kind:W7OathKind,reward:W7Oath['reward'],groupId?:string) {
  if(m.w7Oath || m.diveState)return false;
  m.w7Oath={kind,reward,dueTurn:draft.turnNumber+(draft.activePlayer===m.ownerId?2:1),...(groupId&&{groupId})};
  return true;
}
function markW7Sin(m:MinionInstance,amount:number){
  if(!m.diveState&&m.health>0)m.w7Sin=addW7Sin(m.w7Sin??0,amount);
}
function spendW7Sin(draft:GameState,side:PlayerId,m:MinionInstance,amount:number,events:GameEvent[]):boolean {
 if(!amount||m.diveState||(m.w7Sin??0)<amount)return false;
 m.w7Sin=judgmentW7(m.w7Sin??0,amount);
 for(const a of getBoardMinions(draft.players[side]))if(a.cardId==="w7-white-028"&&!a.diveState&&a.health>0&&a.w7AngelJudgmentTurn!==draft.turnNumber){a.w7AngelJudgmentTurn=draft.turnNumber;grantW7Faith(draft,side,1,events);}
 return true;
}
const W7_CHIME_IDS=new Set(['w7-white-033','w7-white-035','w7-white-038','w7-white-040']);
function executeW7Chime(draft:GameState,m:MinionInstance,chime:3|5|7,cycle:number,events:GameEvent[],michaelChoice=1){
 const side=m.ownerId,player=draft.players[side],hero:TargetRef={kind:'HERO',playerId:side};
 if(m.diveState||m.health<=0||!W7_CHIME_IDS.has(m.cardId))return;
 if(chime===3)m.w7LastChime3Cycle=cycle;
 const allies=getBoardMinions(player).filter(a=>!a.diveState&&a.health>0);
 if(m.cardId==='w7-white-033'){
   if(chime===3&&!m.w7ChimePermanent3){m.w7ChimePermanent3=true;buffCreature(draft,m,1,0,false,undefined,events);}
   if(chime===7&&!m.w7ChimePermanent7){m.w7ChimePermanent7=true;if(!m.keywords.includes('VIGILANCE'))m.keywords.push('VIGILANCE');}
 }else if(m.cardId==='w7-white-035'){
   if(chime===3)healTarget(draft,side,m.cardId,hero,2,events);
   else if(chime===5)grantW7Faith(draft,side,1,events);
   else drawCards(draft,side,1,events);
 }else if(m.cardId==='w7-white-038'){
   if(chime===3)for(const a of allies.filter(a=>Math.abs(a.slotIndex-m.slotIndex)===1))buffCreature(draft,a,0,2,true,undefined,events);
   else if(chime===5)for(const a of allies)healTarget(draft,side,m.cardId,{kind:'MINION',instanceId:a.instanceId},1,events);
   else if(chime===7){
     queueW7Choice(draft,side,m.cardId,m.instanceId,allies.map(a=>a.instanceId),1,'W7_BUFF',{w7Untap:true,casterMustMaximize:true});
   }
 }else if(m.cardId==='w7-white-040'){
   if(chime===3)grantW7Faith(draft,side,2,events);
   else if(chime===5)resolveEffects(draft,side,getCardDef(m.cardId),m.instanceId,undefined,events,0,[{type:'REDUCE_ATTACK',amount:1,duration:'NEXT_OWNER_TURN',target:'ALL_ENEMY_MINIONS'}]);
   else if(michaelChoice===2){for(const foe of getBoardMinions(draft.players[getOpponentId(side)]))markW7Sin(foe,2);}
   else if(michaelChoice===3){grantW7Faith(draft,side,5,events);for(const ally of allies)if(ally.instanceId!==m.instanceId)buffCreature(draft,ally,2,2,true,['FLYING'],events);}
   else {
     healTarget(draft,side,m.cardId,hero,4,events);
     const order:StatusKind[]=['poison','bleeding','laceration','burn','freeze','sleep','wet','vulnerable','weakened','bloodMark','spore'];
     const heroStatus=order.find(k=>player.hero.statuses[k]>0);
     if(heroStatus)resolveEffects(draft,side,getCardDef(m.cardId),m.instanceId,hero,events,0,[{type:'REMOVE_CREATURE_STATUS',status:heroStatus,amount:'ALL',allowHero:true}]);
     for(const a of allies){
       const ref:TargetRef={kind:'MINION',instanceId:a.instanceId};
       healTarget(draft,side,m.cardId,ref,4,events);
       const kind=order.find(k=>a.statuses[k]>0);
       if(kind)resolveEffects(draft,side,getCardDef(m.cardId),m.instanceId,ref,events,0,[{type:'REMOVE_CREATURE_STATUS',status:kind,amount:'ALL'}]);
     }
   }
 }
}
export function applyW7Ring(draft:GameState,side:PlayerId,amount:number,events:GameEvent[],michaelChoice=1){
 const p=draft.players[side];
 if(!p.w7)return [];
 const window=draft.activePlayer===side?draft.turnNumber:Math.max(0,draft.turnNumber-1);
 const result=ringW7(p.w7,amount,window);
 p.w7=result.state;
 for(const c of result.chimes)for(const m of getBoardMinions(p))executeW7Chime(draft,m,c.threshold,c.cycle,events,michaelChoice);
 return result.chimes;
}
/** Choices are authoritative and queued so simultaneous Chimes/Oaths cannot overwrite one another. */
export function w7GraveChoices(draft:GameState,side:PlayerId,maxCost:number){
 const p=draft.players[side];
 if(chooseFreeBoardSlot(p)===undefined)return [];
 return p.graveyard.filter(c=>{const d=findCardDef(c.cardId);
   return !c.soulHarvestSpent&&!c.createdToken&&d?.collectible&&!d.retired&&d.type==='CREATURE'&&d.colors.length===1&&d.colors[0]==='WHITE'&&d.cost<=maxCost;
 });
}
export function w7ReturnCreature(draft:GameState,side:PlayerId,instanceId:string,maxCost:number,events:GameEvent[]){
 const p=draft.players[side],c=w7GraveChoices(draft,side,maxCost).find(c=>c.instanceId===instanceId),slot=chooseFreeBoardSlot(p);
 if(!c||slot===undefined)return;
 p.graveyard=p.graveyard.filter(g=>g.instanceId!==instanceId);
 events.push({id:allocEventId(draft),type:'GRAVEYARD_UPDATED',playerId:side,count:p.graveyard.length,removedCardIds:[c.cardId]});
 const m=placeMinionInSlot(draft,side,getCardDef(c.cardId),instanceId,slot,{soulHarvestSpent:true},events);m.health=1;
 const summoned=events.find(e=>e.type==='MINION_SUMMONED'&&e.instanceId===instanceId);
 if(summoned?.type==='MINION_SUMMONED')summoned.health=1;
 setCreatureTapped(draft,side,m,true,events);
}
function whiteCorePrivateCandidates(draft:GameState,side:PlayerId,mode:WhiteCorePrivateChoice):CardInstance[]{
  const p=draft.players[side];
  switch(mode){
    case 'WHITE_TUTOR':return p.deck.filter(c=>{const d=findCardDef(c.cardId);return d?.type==='CREATURE'&&(d.manaCost.colored.WHITE??0)>0&&d.cost<=3&&!d.retired;});
    case 'WHITE_REPLACE':return p.hand;
    case 'WHITE_TOP_THREE':return p.deck.slice(0,3);
    case 'WHITE_SPIRIT':return chooseFreeBoardSlot(p)===undefined?[]:p.graveyard.filter(c=>{const d=findCardDef(c.cardId);return (c.graveyardOriginalOwnerId??side)===side&&d?.type==='CREATURE'&&!d.retired&&!c.soulHarvestSpent;});
    case 'WHITE_GRAVE_RETURN':return p.graveyard.filter(c=>{const d=findCardDef(c.cardId);return (c.graveyardOriginalOwnerId??side)===side&&d?.type==='CREATURE'&&(d.rarity==='COMMON'||d.rarity==='RARE')&&!d.retired;});
    case 'WHITE_REWARD':{const shuffled=shuffleWithRng(p.deck,draft.rngState);draft.rngState=shuffled.nextState;return shuffled.items.slice(0,3);}
    default:return [];
  }
}
function offerWhiteCorePrivate(draft:GameState,side:PlayerId,sourceCard:string,sourceId:string,mode:WhiteCorePrivateChoice,provided?:CardInstance[]){
  if(draft.pendingBoardKeepChoice||draft.pendingDrawHandChoice){
    if(mode==='WHITE_REWARD')draft.w7QueuedChoices=[...(draft.w7QueuedChoices??[]),{casterId:side,playerId:side,casterCardId:sourceCard,sourceInstanceId:sourceId,outcome:mode,limit:1,casterMustMaximize:true}];
    return;
  }
  const cards=provided??whiteCorePrivateCandidates(draft,side,mode);if(!cards.length)return;
  draft.pendingBoardKeepChoice={casterId:side,playerId:side,casterCardId:sourceCard,sourceInstanceId:sourceId,outcome:mode,limit:1,casterMustMaximize:true,privateCards:cards.map(c=>({...c}))};
  draft.clock.turnRemainingMs=TURN_GUIDELINE_MS;syncActiveClockPlayer(draft);
}
type WhiteOffer=NonNullable<import('./types').PendingBoardKeepChoice['whiteOffer']>;
function whiteOfferPending(draft:GameState,caster:PlayerId,side:PlayerId,sourceId:string,mode:WhiteCorePrivateChoice|WhiteCoreModeChoice,offer:WhiteOffer,options:string[],cards?:CardInstance[]){
  draft.pendingBoardKeepChoice={casterId:caster,playerId:side,casterCardId:'core-white-v2-129',sourceInstanceId:sourceId,outcome:mode,limit:1,casterMustMaximize:true,opponentMustMaximize:true,whiteOffer:{...offer},...(cards?{privateCards:cards.map(c=>({...c}))}:{eligibleInstanceIds:options})};
  draft.clock.turnRemainingMs=TURN_GUIDELINE_MS;syncActiveClockPlayer(draft);
}
function whiteOfferTransfer(draft:GameState,from:PlayerId,card:CardInstance){
  const p=draft.players[from],q=draft.players[getOpponentId(from)];const d=findCardDef(card.cardId);
  if(!d||d.rarity==='LEGENDARY'||!p.hand.includes(card))return;
  const cost=withInstanceManaCost(d,card,draft,from).cost;
  p.hand=p.hand.filter(c=>c.instanceId!==card.instanceId);
  delete card.fixedManaPip;delete card.coloredManaDiscount;card.coreWhiteGenericCost=cost;q.hand.push(card);
  p.hiddenZoneEpoch=(p.hiddenZoneEpoch??0)+1;q.hiddenZoneEpoch=(q.hiddenZoneEpoch??0)+1;
}
function advanceWhiteOffer(draft:GameState,caster:PlayerId,sourceId:string,offer:WhiteOffer,events:GameEvent[]){
  const stage=offer.stage??0;if(stage>=2)return;
  const side=stage===0?caster:getOpponentId(caster);
  if(offer.firstAccept&&offer.secondAccept){
    const drawn=drawCards(draft,side,3,events).filter(c=>draft.players[side].hand.includes(c));
    if(offer.kind===1&&drawn.length>1){whiteOfferPending(draft,caster,side,sourceId,'WHITE_OFFER_KEEP',offer,[],drawn);return;}
    if(offer.kind===2){const eligible=drawn.filter(c=>findCardDef(c.cardId)?.rarity!=='LEGENDARY');if(eligible.length){whiteOfferPending(draft,caster,side,sourceId,'WHITE_OFFER_GIVE',offer,[],eligible);return;}}
    advanceWhiteOffer(draft,caster,sourceId,{...offer,stage:stage+1},events);
  }else{
    const accepts=side===caster?offer.secondAccept:offer.firstAccept;
    drawCards(draft,side,accepts?2:1,events);
    whiteOfferPending(draft,caster,side,sourceId,'WHITE_OFFER_COLOR',offer,MANA_COLOR_ORDER.map(c=>'white-color-'+c));
  }
}
export function settleWhiteCoreMode(draft:GameState,side:PlayerId,selected:string,events:GameEvent[]){
  const pending=draft.pendingBoardKeepChoice;if(!pending||!isWhiteCoreModeChoice(pending.outcome)||pending.playerId!==side)return;
  delete draft.pendingBoardKeepChoice;
  if(pending.outcome==='WHITE_VIRTUE_MODE'){
    const owner=pending.casterId,p=draft.players[owner],target=findMinionOnBoard(draft,pending.sourceInstanceId)?.minion;
    if(target?.ownerId===owner){
      const kind=selected==='white-virtue-heal'?'VIRTUE_HEAL':selected==='white-virtue-draw'?'VIRTUE_DRAW':'VIRTUE_DAMAGE';
      p.coreWhitePacts=[...(p.coreWhitePacts??[]),{kind,sourceId:pending.sourceInstanceId,cardId:'core-white-v2-116',targetId:target.instanceId,throughTurn:draft.turnNumber+(kind==='VIRTUE_HEAL'?5:2),progress:0}];
    }
  }else{
    const offer=pending.whiteOffer!;const caster=pending.casterId,source=pending.sourceInstanceId;
    if(pending.outcome==='WHITE_OFFER_REPLY'){
      const accepts=selected==='white-accept';
      if(offer.firstAccept===undefined){
        whiteOfferPending(draft,caster,caster,source,'WHITE_OFFER_REPLY',{...offer,firstAccept:accepts},accepts?['white-accept','white-reject']:['white-reject','white-accept']);return;
      }
      const next={...offer,secondAccept:accepts,stage:0};
      if(next.firstAccept&&next.secondAccept&&next.kind===3){
        const sides=[caster,getOpponentId(caster)];
        for(const s of sides)drawCards(draft,s,4,events);
        const given=sides.map(s=>{const p=draft.players[s],pool=p.hand.filter(c=>findCardDef(c.cardId)?.rarity!=='LEGENDARY');return pool.length?pool[randomWhiteIndex(draft,pool.length)]:undefined;});
        sides.forEach((s,i)=>{const c=given[i];if(c)whiteOfferTransfer(draft,s,c);});
      }else advanceWhiteOffer(draft,caster,source,next,events);
    }else{
      const color=selected.slice('white-color-'.length) as ManaColor;
      if(MANA_COLOR_ORDER.includes(color)){
        const accepts=side===caster?offer.secondAccept:offer.firstAccept;
        for(const c of draft.players[side].hand){const d=findCardDef(c.cardId);if(d&&(withInstanceManaCost(d,c,draft,side).manaCost.colored[color]??0)>0)c.coloredManaDiscount={...c.coloredManaDiscount,[color]:(c.coloredManaDiscount?.[color]??0)+(accepts?1:2)};}
      }
      advanceWhiteOffer(draft,caster,source,{...offer,stage:(offer.stage??0)+1},events);
    }
  }
  syncActiveClockPlayer(draft);emitClockUpdated(draft,events);
}
export function settleWhiteCorePrivate(draft:GameState,side:PlayerId,selectedId:string|undefined,events:GameEvent[]){
  const pending=draft.pendingBoardKeepChoice;
  if(!pending||!isWhiteCorePrivateChoice(pending.outcome)||pending.playerId!==side)return;
  delete draft.pendingBoardKeepChoice;
  const p=draft.players[side],mode=pending.outcome;
  if(mode==='WHITE_OFFER_KEEP'||mode==='WHITE_OFFER_DISCARD'||mode==='WHITE_OFFER_GIVE'){
    const offer=pending.whiteOffer!,caster=pending.casterId,source=pending.sourceInstanceId;
    const candidates=(pending.privateCards??[]).map(card=>p.hand.find(c=>c.instanceId===card.instanceId)).filter((c):c is CardInstance=>!!c);
    const selected=candidates.find(c=>c.instanceId===selectedId);
    if(mode==='WHITE_OFFER_KEEP'&&selected){
      const remaining=candidates.filter(c=>c!==selected);
      if(remaining.length){whiteOfferPending(draft,caster,side,source,'WHITE_OFFER_DISCARD',offer,[],remaining);return;}
    }
    if(mode==='WHITE_OFFER_DISCARD'&&selected){
      p.hand=p.hand.filter(c=>!candidates.includes(c));addCardToGraveyard(draft,side,selected,events);
      for(const c of candidates)if(c!==selected)p.deck.push(c);
      p.hiddenZoneEpoch=(p.hiddenZoneEpoch??0)+1;
    }
    if(mode==='WHITE_OFFER_GIVE'&&selected)whiteOfferTransfer(draft,side,selected);
    advanceWhiteOffer(draft,caster,source,{...offer,stage:(offer.stage??0)+1},events);syncActiveClockPlayer(draft);return;
  }
  const source=mode==='WHITE_REPLACE'||mode==='WHITE_GIVE_DRAW'?p.hand:mode==='WHITE_GRAVE_RETURN'||mode==='WHITE_SPIRIT'?p.graveyard:p.deck;
  const idx=source.findIndex(c=>c.instanceId===selectedId);
  if(idx>=0){
    const [card]=source.splice(idx,1);
    if(mode==='WHITE_SPIRIT'){
      const d=findCardDef(card.cardId),slot=chooseFreeBoardSlot(p);
      if(d&&slot!==undefined){
        const spirit=placeMinionInSlot(draft,side,getCardDef('core-white-v2-spirit-form'),card.instanceId,slot,{isToken:card.createdToken??!d.collectible,bonusHealth:Math.max(0,(d.health??1)-1),coloredManaDiscount:card.coloredManaDiscount,coreWhiteGenericCost:card.coreWhiteGenericCost,fixedManaPip:card.fixedManaPip},events);
        spirit.coreWhiteSpiritOriginalId=card.cardId;
        if(card.gbrXinglingMask!==undefined)spirit.gbrXinglingMask=card.gbrXinglingMask;
        if(card.gbrXinglingUsedTurn!==undefined)spirit.gbrXinglingUsedTurn=card.gbrXinglingUsedTurn;
      }else source.splice(idx,0,card);
    }else if(mode==='WHITE_GIVE_DRAW')draft.players[getOpponentId(side)].hand.push(card);
    else if(mode==='WHITE_GRAVE_RETURN'||mode==='WHITE_REPLACE')p.deck.push(card);
    else p.hand.push(card);
    if(mode==='WHITE_TUTOR'||mode==='WHITE_TOP_THREE'||mode==='WHITE_GRAVE_RETURN'||mode==='WHITE_REPLACE'){
      const shuffled=shuffleWithRng(p.deck,draft.rngState);p.deck=shuffled.items;draft.rngState=shuffled.nextState;
    }
    p.hiddenZoneEpoch=(p.hiddenZoneEpoch??0)+1;
    if(mode==='WHITE_GIVE_DRAW'){const q=draft.players[getOpponentId(side)];q.hiddenZoneEpoch=(q.hiddenZoneEpoch??0)+1;}
    if(mode==='WHITE_REPLACE')drawCards(draft,side,1,events);
    if(mode==='WHITE_GRAVE_RETURN'||mode==='WHITE_SPIRIT')events.push({id:allocEventId(draft),type:'GRAVEYARD_UPDATED',playerId:side,count:p.graveyard.length,removedCardIds:[card.cardId]});
  }
  promoteW7Choice(draft);syncActiveClockPlayer(draft);emitClockUpdated(draft,events);
}
export function promoteW7Choice(draft:GameState){
 if(draft.phase!=='PLAYING'||draft.pendingBoardKeepChoice||draft.pendingDrawHandChoice)return;
 while(draft.w7QueuedChoices?.length){
   const [choice,...rest]=draft.w7QueuedChoices;draft.w7QueuedChoices=rest;
   if(choice.outcome==='WHITE_REWARD'){offerWhiteCorePrivate(draft,choice.playerId,choice.casterCardId!,choice.sourceInstanceId,choice.outcome);if(draft.pendingBoardKeepChoice)break;continue;}
   const ids=choice.outcome==='W7_RETURN'?w7GraveChoices(draft,choice.playerId,choice.graveCost??0).map(c=>c.instanceId):
     getBoardMinions(draft.players[choice.outcome==='MANOR_MARK_THREE'?getOpponentId(choice.playerId):choice.playerId]).filter(m=>!m.diveState&&m.health>0).map(m=>m.instanceId);
   choice.eligibleInstanceIds=choice.eligibleInstanceIds?.filter(id=>ids.includes(id))??[];
   if(!choice.eligibleInstanceIds.length)continue;
   draft.pendingBoardKeepChoice=choice;draft.clock.turnRemainingMs=TURN_GUIDELINE_MS;syncActiveClockPlayer(draft);break;
 }
 if(!draft.w7QueuedChoices?.length)delete draft.w7QueuedChoices;
}
function queueW7Choice(draft:GameState,side:PlayerId,sourceCard:string,sourceId:string,ids:string[],limit:number,outcome:'W7_BUFF'|'W7_RETURN'|'MANOR_MARK_THREE',options:{w7Untap?:true;graveCost?:number;casterMustMaximize?:true}={}){
 if(!ids.length)return;
 draft.w7QueuedChoices=[...(draft.w7QueuedChoices??[]),{casterId:side,playerId:side,casterCardId:sourceCard,sourceInstanceId:sourceId,eligibleInstanceIds:ids,limit,outcome,...options}];
 promoteW7Choice(draft);
}
function w7OathReaction(draft:GameState,side:PlayerId,success:boolean,events:GameEvent[]) {
  for(const m of getBoardMinions(draft.players[side])){
    if(m.diveState)continue;
    if(success&&m.cardId==='w7-white-013'&&m.w7OathReactionTurn!==draft.turnNumber){
      m.w7OathReactionTurn=draft.turnNumber; healTarget(draft,side,m.cardId,{kind:'MINION',instanceId:m.instanceId},2,events);
    }
    if(m.cardId==='w7-white-018'){
      if(success&&m.w7OathReactionTurn!==draft.turnNumber){
        m.w7OathReactionTurn=draft.turnNumber;
        const allies=getBoardMinions(draft.players[side]).filter(a=>a.instanceId!==m.instanceId&&!a.diveState&&a.health>0);
        queueW7Choice(draft,side,m.cardId,m.instanceId,allies.map(a=>a.instanceId),1,'W7_BUFF',{casterMustMaximize:true});
      }else if(!success)applyDamage(draft,side,m.instanceId,m.cardId,{kind:'MINION',instanceId:m.instanceId},2,events,{nonCard:true,w7Redirected:true});
    }
  }
}
export function breakW7Oath(draft:GameState,m:MinionInstance,events:GameEvent[]) {
  const oath=m.w7Oath;if(!oath)return;
  delete m.w7Oath;
  const p=draft.players[m.ownerId];if(p.w7)p.w7=loseW7Faith(p.w7);
  if(oath.reward===11||oath.reward===19||oath.reward===20){
    if(oath.reward===20)m.keywords=m.keywords.filter(k=>k!=='VIGILANCE');
    applyDamage(draft,m.ownerId,undefined,'w7-oath',{kind:'MINION',instanceId:m.instanceId},oath.reward===11?1:oath.reward===19?2:3,events,{nonCard:true,w7Redirected:true});
  }else if(oath.reward===12||oath.reward===16){
    setCreatureTapped(draft,m.ownerId,m,true,events);
    if(oath.reward===16)m.skipUntapOwnerTurns=Math.max(m.skipUntapOwnerTurns??0,1);
  }else if(oath.reward===15){
    m.keywords=m.keywords.filter(k=>k!=='FIRST_STRIKE');
    m.tempKeywords=m.tempKeywords.filter(k=>k!=='FIRST_STRIKE');
    m.timedAttackReductions=[...(m.timedAttackReductions??[]),{amount:1,throughTurn:draft.turnNumber+(draft.activePlayer===m.ownerId?2:1)}];
  }
  w7OathReaction(draft,m.ownerId,false,events);
}
export function declareW7Attack(draft:GameState,side:PlayerId,attackers:string[],events:GameEvent[]) {
  if(!attackers.length)return;
  for(const m of getBoardMinions(draft.players[side]))
    if(m.w7Oath?.kind==='OWNER_ATTACK'||(m.w7Oath?.kind==='SELF_ATTACK'&&attackers.includes(m.instanceId)))breakW7Oath(draft,m,events);
}
function noteW7CreatureDamage(draft:GameState,id:string|undefined,amount:number,events:GameEvent[]) {
  if(!id||amount<=0)return;
  const m=findMinionOnBoard(draft,id)?.minion;
  if(m?.w7Oath?.kind==='SELF_DAMAGE')breakW7Oath(draft,m,events);
}
export function settleW7Oaths(draft:GameState,side:PlayerId,events:GameEvent[]) {
  const p=draft.players[side],completedGroups=new Map<string,number>();
  // Phasing removes an oath without reward, like leaving the battlefield.
  for(const phased of p.phasedOut)delete phased.minion.w7Oath;
  for(const m of getBoardMinions(p)){
    const o=m.w7Oath;if(!o||o.dueTurn>draft.turnNumber)continue;
    delete m.w7Oath;if(m.health<=0||m.diveState)continue;
    if(o.reward===11)buffCreature(draft,m,1,1,false,undefined,events);
    else if(o.reward===12){grantW7Faith(draft,side,2,events);healTarget(draft,side,m.cardId,{kind:'HERO',playerId:side},2,events);}
    else if(o.reward===15){buffCreature(draft,m,2,0,false,undefined,events);if(!m.keywords.includes('FIRST_STRIKE'))m.keywords.push('FIRST_STRIKE');}
    else if(o.reward===16){drawCards(draft,side,1,events);grantW7Faith(draft,side,1,events);}
    else if(o.reward===19){buffCreature(draft,m,2,2,false,undefined,events);if(o.groupId)completedGroups.set(o.groupId,(completedGroups.get(o.groupId)??0)+1);}
    else if(o.reward===20){for(const ally of getBoardMinions(p))if(ally.instanceId!==m.instanceId)buffCreature(draft,ally,1,1,false,undefined,events);grantW7Faith(draft,side,3,events);}
    w7OathReaction(draft,side,true,events);
  }
  for(const count of completedGroups.values())if(count===3)drawCards(draft,side,1,events);
}
export function redirectW7Damage(draft:GameState,m:MinionInstance,source:PlayerId,sourceId:string|undefined,sourceCard:string|undefined,amount:number,events:GameEvent[],piercing=false):number {
  const ward=m.w7Burden;if(!ward||amount<=0)return amount;
  const protector=findMinionOnBoard(draft,ward.protectorId)?.minion;
  if(!protector||protector.ownerId!==m.ownerId||protector.health<=0){delete m.w7Burden;return amount;}
  const redirected=Math.min(amount,ward.remaining);
  ward.remaining-=redirected;if(ward.remaining<=0)delete m.w7Burden;
  applyDamage(draft,source,sourceId,sourceCard,{kind:'MINION',instanceId:protector.instanceId},redirected,events,{piercing,nonCard:true,w7Redirected:true});
  if(getEffectiveCreatureStats(draft,protector).health<=0)grantW7Faith(draft,m.ownerId,2,events);
  return amount-redirected;
}
export function triggerW7MiracleSpend(draft:GameState,side:PlayerId,amount:number,events:GameEvent[]) {
  if(amount<3)return;
  for(const seraph of getBoardMinions(draft.players[side]))
    if(seraph.cardId==='w7-white-008'&&seraph.w7SeraphSpendTurn!==draft.turnNumber&&!seraph.diveState) {
      seraph.w7SeraphSpendTurn=draft.turnNumber;buffCreature(draft,seraph,1,0,true,undefined,events);
    }
}
function triggerW7Blessing(draft:GameState,side:PlayerId,healed:MinionInstance,events:GameEvent[]) {
  for(const weaver of getBoardMinions(draft.players[side])) {
    if(weaver.cardId!=='w7-white-005'||weaver.w7BlessingTurn===draft.turnNumber||weaver.diveState)continue;
    const adjacent=getAdjacentMinions(draft.players[side].board,healed.slotIndex)
      .filter(m=>!m.diveState&&m.health>0&&m.health<m.maxHealth).sort((a,b)=>a.health-b.health||a.slotIndex-b.slotIndex)[0];
    if(!adjacent)continue;
    weaver.w7BlessingTurn=draft.turnNumber;
    healTarget(draft,side,weaver.cardId,{kind:'MINION',instanceId:adjacent.instanceId},1,events);
  }
}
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

  let effectiveAmount = amount;
  const sourceField = draft.players[sourcePlayerId].field;
  if (sourceField) {
    const fieldDef = findCardDef(sourceField.cardId);
    if (fieldDef?.fieldAura?.kind === 'HEALING_BONUS') {
      effectiveAmount += fieldDef.fieldAura.amount;
    }
  }

  if (target.kind === 'HERO') {
    const receiver = draft.players[target.playerId];
    const hero = receiver.hero;
    // Remiel doubles incoming healing for its own side, including source-less Lifelink.
    effectiveAmount *= whiteRemielMultiplier(draft,target.playerId,'HEAL');
    const res = applyHealingWithLaceration(hero,heroHealingForTurn(draft,target.playerId,effectiveAmount));
    storeWhiteHealing(draft,res.healedAmount);
    if(target.playerId===sourcePlayerId&&res.healedAmount>0){const p=draft.players[sourcePlayerId];p.coreWhiteFriendlyHeal=(p.coreWhiteFriendlyHeal??0)+res.healedAmount;}
    bankEdenHealing(draft,sourcePlayerId,sourceCardId,res.healedAmount);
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
      if(target.playerId===sourcePlayerId)gainNaturalW7Faith(draft,sourcePlayerId,'HEAL',true,events);
      else recordCoreWhiteEnemyHeal(draft,sourcePlayerId,res.healedAmount,events);
    }
    return;
  }

  const found = findMinionOnBoard(draft, target.instanceId);
  if (!found||found.minion.diveState?.level==='ABYSSAL') {
    return;
  }
  effectiveAmount *= whiteRemielMultiplier(draft,found.ownerId,'HEAL');
  const prevention = found.minion.nextHealPrevention;
  if (prevention) {
    if (prevention.throughTurn >= draft.turnNumber) effectiveAmount = Math.max(0, effectiveAmount - prevention.amount);
    delete found.minion.nextHealPrevention;
  }
  const res = applyHealingWithLaceration(found.minion, effectiveAmount);
  storeWhiteHealing(draft,res.healedAmount);
  if(found.ownerId===sourcePlayerId&&res.healedAmount>0){const p=draft.players[sourcePlayerId];p.coreWhiteFriendlyHeal=(p.coreWhiteFriendlyHeal??0)+res.healedAmount;}
  bankEdenHealing(draft,sourcePlayerId,sourceCardId,res.healedAmount);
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
    if(found.minion.ownerId===sourcePlayerId){
      gainNaturalW7Faith(draft,sourcePlayerId,'HEAL',true,events);
      triggerW7Blessing(draft,sourcePlayerId,found.minion,events);
    }
  }
}

/**
 * Applies damage to a target hero or creature (handling Armor & Laceration) and emits DAMAGE_DEALT.
 */
function thawInnateFreeze(
  draft: GameState, sourcePlayerId: PlayerId, minion: MinionInstance, events: GameEvent[],
): void {
  delete minion.statuses.innateFreeze;
  if(!isFrozen(minion.statuses)&&minion.health>0)addFrostResistance(minion.statuses);
  events.push({ id: allocEventId(draft), type: 'STATUS_REMOVED', sourcePlayerId,
    target: { kind: 'MINION', instanceId: minion.instanceId }, status: 'freeze',
    amount: 1, totalStacks: minion.statuses.freeze, innateFreeze: true });
}

function healBloodQueenDamage(
  draft: GameState, owner: PlayerId, opposing: PlayerId, sourceInstanceId: string | undefined,
  sourceCardId: string | undefined, damage: number, events: GameEvent[],
): void {
  if (sourceCardId!=='dec13-purple-018' || !sourceInstanceId || owner===opposing || damage<2) return;
  const queen=findMinionOnBoard(draft,sourceInstanceId)?.minion;
  const hp=draft.players[owner].hero.hp;
  if(queen?.cardId===sourceCardId && queen.ownerId===owner && hp>0 && hp<=10)
    healTarget(draft,owner,sourceCardId,{kind:'HERO',playerId:owner},Math.floor(damage/2),events);
}

/** Consume exactly the target's current Marks, and only after real HP damage.
 * Attack and explicitly authorised spell callers share this resolver. */
export function consumeBloodMarks(
  draft:GameState,owner:PlayerId,cardId:string,target:TargetRef,statuses:StatusEffects,hpDamage:number,events:GameEvent[],
):void {
  const marks=statuses.bloodMark??0;
  if(hpDamage<=0||marks<=0)return;
  statuses.bloodMark=0;
  events.push({id:allocEventId(draft),type:'STATUS_REMOVED',sourcePlayerId:owner,target,status:'bloodMark',amount:marks,totalStacks:0});
  healTarget(draft,owner,cardId,{kind:'HERO',playerId:owner},marks,events);
}
export function drainBloodMarks(
  draft:GameState,owner:PlayerId,sourceId:string|undefined,target:TargetRef,statuses:StatusEffects,hpDamage:number,events:GameEvent[],
):void {
  if(hpDamage<=0)return;
  const source=sourceId&&findMinionOnBoard(draft,sourceId);
  if(!source||source.ownerId!==owner)return;
  const def=findCardDef(source.minion.cardId);
  if(!def?.bloodDrain&&!(def?.bloodDrainAtNight&&draft.timeOfDay==='NIGHT'))return;
  consumeBloodMarks(draft,owner,source.minion.cardId,target,statuses,hpDamage,events);
}

function recordCoreWhiteDamage(draft:GameState,side:PlayerId,cardId:string|undefined,nonCard:boolean|undefined,amount:number){
  const def=cardId&&findCardDef(cardId);
  if(!def||nonCard||amount<=0||def.type==='FIELD')return;
  const p=draft.players[side];p.coreWhiteCardDamage=(p.coreWhiteCardDamage??0)+amount;
}
export function applyDamage(
  draft: GameState,
  sourcePlayerId: PlayerId,
  sourceInstanceId: string | undefined,
  sourceCardId: string | undefined,
  target: TargetRef,
  amount: number,
  events: GameEvent[],
  opts?: { piercing?: boolean; nonCard?: boolean; combatAttack?: boolean; cap?:number; w7Redirected?:boolean },
): number {
  if (amount <= 0) {
    return 0;
  }

  const strike=opts?.combatAttack?takeStrike(draft,sourceInstanceId):undefined;
  if(strike)amount+=12;
  if (sourceCardId && !opts?.nonCard && !opts?.combatAttack)
    amount *= whiteRemielMultiplier(draft,sourcePlayerId,'DAMAGE');
  if (target.kind === 'HERO') {
    const hero = draft.players[target.playerId].hero;
    const hpBefore=hero.hp;
    const res = applyDamageWithArmorAndLaceration(hero, amount, opts);
    recordManorBloodLoss(draft,target.playerId,Math.min(Math.max(0,hpBefore),res.hpDamage),events);
    recordCoreWhiteDamage(draft,sourcePlayerId,sourceCardId,opts?.nonCard,Math.min(Math.max(0,hpBefore),res.hpDamage));
    recordCoreWhiteEnemyHeroDamage(draft,sourcePlayerId,target.playerId,res.hpDamage,events);
    if (target.playerId !== sourcePlayerId) {
      draft.stats.damageDealt[sourcePlayerId] += res.hpDamage;
    }

    events.push({
      id: allocEventId(draft),
      type: 'DAMAGE_DEALT',
      sourcePlayerId,
      sourceInstanceId,
      sourceCardId,
      target,
      amount: res.hpDamage,
      armorAbsorbed: res.armorAbsorbed > 0 ? res.armorAbsorbed : undefined,
      ...(res.moltenArmorAbsorbed&&{moltenArmorAbsorbed:res.moltenArmorAbsorbed}),
      piercing: opts?.piercing || undefined,
      remainingHp: res.remainingHp,
    });
    if(target.playerId!==sourcePlayerId&&res.hpDamage+res.armorAbsorbed>0&&sourceInstanceId){
      const source=findMinionOnBoard(draft,sourceInstanceId)?.minion;
      if(source?.ownerId===sourcePlayerId){
        const p=draft.players[sourcePlayerId];if(p.coreWhiteLastHeroDamage?.turn!==draft.turnNumber)p.coreWhiteLastHeroDamage={turn:draft.turnNumber,ids:[]};
        if(!p.coreWhiteLastHeroDamage.ids.includes(sourceInstanceId))p.coreWhiteLastHeroDamage.ids.push(sourceInstanceId);
      }
      if(source?.ownerId===sourcePlayerId)for(const c of getBoardMinions(draft.players[target.playerId]))
        if(c.cardId==='w7-white-022'&&!c.diveState&&c.health>0&&c.w7ConfessorTurn!==draft.turnNumber){
          c.w7ConfessorTurn=draft.turnNumber;markW7Sin(source,1);
        }
    }
    noteW7CreatureDamage(draft,sourceInstanceId,res.hpDamage+res.armorAbsorbed,events);
    if (target.playerId!==sourcePlayerId && res.armorAbsorbed+res.hpDamage>0) settleWhiteCovenants(draft,sourcePlayerId,events);
    if (target.playerId === sourcePlayerId && sourceCardId && findCardDef(sourceCardId) &&
        !opts?.nonCard && !opts?.combatAttack && res.hpDamage > 0) {
      for (const doctor of getBoardMinions(draft.players[sourcePlayerId])) {
        if (doctor.cardId !== 'dec13-purple-023' || (doctor.purplePainBuffs ?? 0) >= 3) continue;
        doctor.purplePainBuffs = (doctor.purplePainBuffs ?? 0) + 1;
        buffCreature(draft,doctor,2,2,false,undefined,events);
      }
    }
    if(res.hpDamage>0&&target.playerId!==sourcePlayerId&&sourceInstanceId&&findMinionOnBoard(draft,sourceInstanceId)?.minion.cardId==='manor-v2-059')applyStatus(draft,sourcePlayerId,target,'bloodMark',1,events);
    if(!opts?.nonCard&&target.playerId!==sourcePlayerId)drainBloodMarks(draft,sourcePlayerId,sourceInstanceId,target,hero.statuses,res.hpDamage,events);
    emberAfterDamage(draft,sourceInstanceId,undefined,target,res.hpDamage,opts?.combatAttack,events);
    healBloodQueenDamage(draft,sourcePlayerId,target.playerId,sourceInstanceId,sourceCardId,res.hpDamage,events);
    return res.hpDamage;
  }

  const found = findMinionOnBoard(draft, target.instanceId);
  if(found?.minion.diveState?.level==='ABYSSAL'&&!opts?.combatAttack)return 0;
  if (!found) {
    return 0;
  }

  if(found.minion.cardId===gbrRedId(124)&&sourcePlayerId!==found.ownerId&&sourceCardId&&!opts?.nonCard&&isMonoRed(findCardDef(sourceCardId)))return 0;
  if (preventsWhiteCreatureDamage(draft,found.minion)) return 0;
  if(opts?.combatAttack&&sourceInstanceId&&draft.combat?.blockers[sourceInstanceId]?.includes(found.minion.instanceId)&&
      draft.players[sourcePlayerId].coreWhitePacts?.some(p=>p.kind==='BUFF_ENEMY'&&p.targetId===found.minion.instanceId&&p.throughTurn>=draft.turnNumber))return 0;
  if(!opts?.w7Redirected)amount=redirectW7Damage(draft,found.minion,sourcePlayerId,sourceInstanceId,sourceCardId,amount,events,opts?.piercing);
  if (sourceInstanceId && findCardDef(found.minion.cardId)?.midasHalfFlyingDamage) {
    const source = findMinionOnBoard(draft,sourceInstanceId)?.minion;
    if (source && hasKeyword(source,'FLYING',draft)) amount = Math.floor(amount / 2);
  }
  if (amount <= 0) return 0;
  const canTrackRaid = sourceCardId && hasMidasRaid(draft,sourcePlayerId) &&
    found.ownerId !== sourcePlayerId && getEffectiveCreatureStats(draft,found.minion).health>0;
  const hpBefore=getEffectiveCreatureStats(draft,found.minion).health;
  const res = applyDamageWithArmorAndLaceration(found.minion, amount, {...opts, third: isQueenDamageReduced(found.minion)&&!opts?.combatAttack&&!opts?.nonCard});
  const prevented=res.hpDamage>0?emberPactPrevents(draft,found.minion):0;
  if(prevented){res.hpDamage=Math.max(0,res.hpDamage-prevented);res.remainingHp=getEffectiveCreatureStats(draft,found.minion).health;}
  if (canTrackRaid && res.hpDamage>0 && getEffectiveCreatureStats(draft,found.minion).health<=0) {
    markMidasRaidKill(draft,sourcePlayerId,sourceCardId,found.minion);
  }
  recordCoreWhiteDamage(draft,sourcePlayerId,sourceCardId,opts?.nonCard,Math.min(Math.max(0,hpBefore),res.hpDamage));
  awakenWhiteDamageCrest(draft,found.minion,res.hpDamage);
  if (found.ownerId !== sourcePlayerId) {
    draft.stats.damageDealt[sourcePlayerId] += res.hpDamage;
  }

  events.push({
    id: allocEventId(draft),
    type: 'DAMAGE_DEALT',
    sourcePlayerId,
    sourceInstanceId,
    sourceCardId,
    target,
    amount: res.hpDamage,
    armorAbsorbed: res.armorAbsorbed > 0 ? res.armorAbsorbed : undefined,
      ...(res.moltenArmorAbsorbed&&{moltenArmorAbsorbed:res.moltenArmorAbsorbed}),
    piercing: opts?.piercing || undefined,
    remainingHp: res.remainingHp,
  });
  if(prevented)emberPactPrice(draft,found.minion,events);
  if(res.w7SavedHeal)healTarget(draft,found.ownerId,'w7-white-007',target,res.w7SavedHeal,events);
  if (res.hpDamage > 0 && found.minion.statuses.innateFreeze && sourceCardId) {
    const cost = findCardDef(sourceCardId)?.manaCost;
    if ((cost?.colored.RED ?? 0) > 0 || (cost?.hasX && cost.xColor === 'RED')) {
      thawInnateFreeze(draft, sourcePlayerId, found.minion, events);
    }
  }
  noteW7CreatureDamage(draft,sourceInstanceId,res.hpDamage+res.armorAbsorbed,events);
  if (found.ownerId!==sourcePlayerId && res.armorAbsorbed+res.hpDamage>0) settleWhiteCovenants(draft,sourcePlayerId,events);
  if(opts?.combatAttack&&res.hpDamage>0){
    if(found.minion.health>0)found.minion.survivedCombatHpDamage=true;
  }
  if(!opts?.nonCard&&found.ownerId!==sourcePlayerId)drainBloodMarks(draft,sourcePlayerId,sourceInstanceId,target,found.minion.statuses,res.hpDamage,events);
  if(res.hpDamage>0&&found.ownerId!==sourcePlayerId&&sourceInstanceId&&findMinionOnBoard(draft,sourceInstanceId)?.minion.cardId==='manor-v2-059')applyStatus(draft,sourcePlayerId,target,'bloodMark',1,events);
  if(strike&&res.hpDamage>0)copyVictim(draft,strike,found.minion,events);
  if(res.hpDamage>0)myrEndure(draft,found.minion,events);
  if(res.hpDamage>0)myrDamage(draft,found.minion,events);
  if(res.hpDamage>0)triggerPredators(draft,getOpponentId(found.ownerId),events);
  emberAfterDamage(draft,sourceInstanceId,found.minion,target,res.hpDamage,opts?.combatAttack,events,res.hpDamage+res.armorAbsorbed);
  healBloodQueenDamage(draft,sourcePlayerId,found.ownerId,sourceInstanceId,sourceCardId,res.hpDamage,events);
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
    const owner=draft.players[target.playerId];
    const hero=owner.hero;
    if(owner.doubleNextHeroArmor){amount*=2;delete owner.doubleNextHeroArmor;events.push({id:allocEventId(draft),type:'MONUMENT_VFX',playerId:target.playerId,instanceId:owner.field?.cardId===HEROIC_MONUMENT?owner.field.instanceId:undefined,mode:'double',points:owner.field?.cardId===HEROIC_MONUMENT?owner.field.heroicPoints??0:0,armor:amount});}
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
 * Applies statuses and resolves four-stack conversions immediately.
 */
export function applyStatus(
  draft: GameState,
  sourcePlayerId: PlayerId,
  target: TargetRef,
  status: StatusKind,
  amount: number,
  events: GameEvent[],
  bleedingSourceDamage?: number,
  permanentBurn?: true,
  exactBleeding?: { damagePerStack: number; forestReclaim?: true },
  gbrRedCommandBurn?:true,
  freezeChanceFloor?:number,
): void {
  if (amount <= 0) {
    return;
  }

  let statuses = undefined;
  let targetOwnerId: PlayerId = sourcePlayerId;
  let isMinion = false;

  if (target.kind === 'HERO') {
    if(status==='burn' && (draft.players[target.playerId].hero.statuses.moltenArmor??0)>0)return;
    const redField=draft.players[target.playerId].field;
    if(status==='burn'&&redField?.cardId===gbrRedId(136)){gbrRedStoreSolarBurn(draft,target.playerId,amount,events);return;}
    statuses = draft.players[target.playerId].hero.statuses;
    targetOwnerId = target.playerId;
  } else {
    const found = findMinionOnBoard(draft, target.instanceId);
    if (!found) {
      return;
    }
    if(found.minion.diveState&&(found.minion.diveState.level==='ABYSSAL'||status==='sleep'))return;
    const statusDef=findCardDef(found.minion.cardId);
    if(status==='sleep'&&found.minion.cardId===TIME_DRAGON&&found.minion.timeDragonAwake)return;
    if(found.minion.cardId===GBR_XINGLING&&(status==='wet'||status==='freeze'))return;
    if ((status==='burn'&&statusDef?.burnImmune)||(status==='poison'&&statusDef?.poisonImmune))return;
    if (status === 'burn' && found.minion.statuses.innateFreeze) {
      // Intercept the attempt before it can register a stack or cause Combustion.
      thawInnateFreeze(draft, sourcePlayerId, found.minion, events);
      return;
    }
    statuses = found.minion.statuses;
    targetOwnerId = found.ownerId;
    isMinion = true;
  }

  if ((status === 'vulnerable'||status==='spore') && !isMinion) return;
  if (status === 'burn' && (statuses.burnImmunityOwnerTurns ?? 0) > 0) return;
  if (status === 'poison' && isMinion) {
    if (statuses.poison <= 0) {
      statuses.poison = Math.max(1, 3 - (amount - 1));
    } else {
      statuses.poison = Math.max(1, statuses.poison - amount);
    }
    events.push({
      id: allocEventId(draft),
      type: 'STATUS_APPLIED',
      sourcePlayerId,
      target,
      status,
      amount,
      totalStacks: statuses.poison,
    });
    return;
  }

  switch (status) {
    case 'spore': statuses.spore=1; break;
    case 'bleeding': {
      const damage = Math.max(1, Math.floor(exactBleeding?.damagePerStack ?? (bleedingSourceDamage ?? 0) / 3));
      if (exactBleeding?.forestReclaim || statuses.bleedingForestReclaim) {
        statuses.bleedingForestReclaim = [
          ...(statuses.bleedingForestReclaim ?? Array<boolean>(statuses.bleeding).fill(false)),
          ...Array<boolean>(amount).fill(exactBleeding?.forestReclaim === true),
        ];
      }
      statuses.bleedingDamage = [...getBleedingDamage(statuses), ...Array.from({length:amount}, () => damage)];
      statuses.bleeding = statuses.bleedingDamage.length;
      break;
    }
    case 'wet':
      statuses.wetTurns = [...getWetTurns(statuses), ...Array.from({length:amount}, () => WET_OWNER_TURNS)];
      statuses.wet = statuses.wetTurns.length;
      break;
    case 'freeze':
      if(isFrozen(statuses))return;
      if(isMinion){
        const roll=nextInt(draft.rngState,100);
        draft.rngState=roll.nextState;
        if(roll.value>=Math.max(creatureFreezeChance(statuses),freezeChanceFloor??0))return;
      }
      if (!statuses.freeze) statuses.freezeHasTriggered = false;
      statuses.freeze += amount;
      if (isMinion) draft.creatureFreezeApplications = (draft.creatureFreezeApplications ?? 0) + 1;
      break;
    case 'burn':
      setBurnStacks(statuses, [...getBurnStacks(statuses, getOpponentId(targetOwnerId)),
        ...Array.from({length:amount}, () => ({
          sourcePlayerId, ticksLeft:BURN_MAX_TICKS, ownElapsedMs:0, opposingElapsedMs:0,
          ...(permanentBurn && {permanent:permanentBurn}),
          ...(gbrRedCommandBurn&&{gbrRedCommandBurn}),
        }))], targetOwnerId);
      break;
    default: statuses[status] = (statuses[status] ?? 0) + amount;
  }

  events.push({
    id: allocEventId(draft), type: 'STATUS_APPLIED', sourcePlayerId, target,
    status, amount, totalStacks: statuses[status],
  });

  if (status === 'bleeding') {
    while (statuses.bleeding >= 4) {
      const all = getBleedingDamage(statuses);
      const damage = 2 + all.slice(0, 4).reduce((sum, d) => sum + d, 0);
      const fromForest = statuses.bleedingForestReclaim?.slice(0, 4).some(Boolean);
      if (statuses.bleedingForestReclaim) {
        const remainder = statuses.bleedingForestReclaim.slice(4);
        statuses.bleedingForestReclaim = remainder.some(Boolean) ? remainder : undefined;
      }
      statuses.bleedingDamage = all.slice(4);
      statuses.bleeding = statuses.bleedingDamage.length;
      events.push({
        id: allocEventId(draft), type: 'STATUS_EVOLVED', playerId: targetOwnerId,
        target, fromStatus: 'bleeding', toStatus: 'laceration', stacks: 4, totalStacks: statuses.bleeding, damage,
      });
      const creature = target.kind === 'MINION' ? findMinionOnBoard(draft, target.instanceId)?.minion : undefined;
      if(creature && draft.players[getOpponentId(creature.ownerId)].hedgehogHavenThroughTurn===draft.turnNumber){const prior=creature.turnAttackReduction?.turnNumber===draft.turnNumber?creature.turnAttackReduction.amount:0;creature.turnAttackReduction={turnNumber:draft.turnNumber,amount:prior+6};}
      const alive = creature && creature.health > 0 && getEffectiveCreatureStats(draft, creature).health > 0;
      applyDamage(draft, sourcePlayerId, undefined, undefined, target, damage, events, {piercing:true});
      if (fromForest && alive && creature && (creature.health <= 0 || getEffectiveCreatureStats(draft, creature).health <= 0)) {
        awardForestReclaimLethal(draft, getOpponentId(targetOwnerId), events);
      }
    }
  } else if (status === 'burn' && statuses.burn >= BURN_COMBUSTION_STACKS &&
      (target.kind!=='HERO'||draft.players[targetOwnerId].field?.cardId!==EMBER_SUNFORGE)) {
    const all = getBurnStacks(statuses,getOpponentId(targetOwnerId));
    const ordinary = all.filter(stack=>!stack.sunlight&&!stack.gbrSolarLock);
    if(ordinary.length<BURN_COMBUSTION_STACKS) return;
    const stacks = ordinary.slice(0,BURN_COMBUSTION_STACKS);
    const sunlight = all.filter(stack=>stack.sunlight||stack.gbrSolarLock);
    const damage = stacks.reduce((sum, s) => sum + s.ticksLeft, BURN_COMBUSTION_BONUS);
    setBurnStacks(statuses,sunlight,targetOwnerId);
    statuses.burnImmunityOwnerTurns = BURN_IMMUNITY_OWNER_TURNS;
    events.push({
      id: allocEventId(draft), type: 'STATUS_EVOLVED', playerId: targetOwnerId,
      target, fromStatus: 'burn', toStatus: 'combustion', stacks: stacks.length, totalStacks: sunlight.length, damage,
    });
    const commandVictim=target.kind==='MINION'?findMinionOnBoard(draft,target.instanceId)?.minion:undefined;
    const wasAlive=commandVictim&&getEffectiveCreatureStats(draft,commandVictim).health>0;
    applyDamage(draft, sourcePlayerId, undefined, undefined, target, damage, events);
    if(wasAlive&&commandVictim&&stacks.some(k=>k.gbrRedCommandBurn)&&getEffectiveCreatureStats(draft,commandVictim).health<=0)gbrRedCommandLethal(draft,events);
  }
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
  combatDeclaration = false,
): void {
  if (minion.tapped === tapped || (!tapped && (minion.skipUntapOwnerTurns !== undefined||!!minion.millionYearDevourMarks?.length)) || (tapped && hasKeyword(minion, 'UNTAPPABLE', draft))) {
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
  if (tapped && !combatDeclaration) resolveBleedingOnCombatAction(draft, minion, events);
}

/**
 * Returns a creature from its board slot to its owner's hand (or burns it if hand is full).
 */
export function isNonLegendaryBounceCandidate(minion: MinionInstance) {
  const def = findCardDef(minion.cardId);
  return def?.collectible === true && def.rarity !== 'LEGENDARY';
}

function boardCardIdInOtherZone(cardId: string): string {
  if (cardId === HYDRA_QUEEN_NIGHT) return HYDRA_QUEEN_DAY;
  if (cardId === ERESA_NIGHT) return ERESA_DAY;
  if(toVampireBase(cardId)!==cardId) return toVampireBase(cardId);
  if (cardId === 'dec12-black-3201' || cardId === 'dec12-black-3202') return 'dec12-black-032';
  return cardId;
}

export function bounceCreature(
  draft: GameState,
  targetInstanceId: string,
  events: GameEvent[],
): void {
  const found = findMinionOnBoard(draft, targetInstanceId);
  if (!found||found.minion.diveState?.level==='ABYSSAL') {
    return;
  }

  if (found.minion.soulHarvestSpent) {
    exileCreature(draft, found.minion.instanceId, events);
    return;
  }
  const { ownerId, minion, index } = found;
  const owner = draft.players[ownerId];
  owner.board[index] = null;
  if(isMidasWorker(minion.cardId))changeMidasRebel(owner,1);
  removeCreatureFromCombatTracking(draft, minion.instanceId);

  owner.hand.push({
    instanceId: minion.instanceId,
    cardId: boardCardIdInOtherZone(minion.coreWhiteSpiritOriginalId??minion.cardId),
    ...(minion.midasCoatingCost!==undefined&&{midasCoatingCost:minion.midasCoatingCost}),
    ...(minion.myrEgg&&{myrEgg:{...minion.myrEgg}}),
    ...(minion.myrHatch&&{myrHatch:minion.myrHatch}),
    ...(minion.createdToken && {createdToken:true}),
    ...(minion.activatedUseCount !== undefined && {activatedUseCount:minion.activatedUseCount}),
    ...(minion.grayV2LuckWins!==undefined&&{grayV2LuckWins:minion.grayV2LuckWins}),
    ...(minion.grayV2LuckFailures!==undefined&&{grayV2LuckFailures:minion.grayV2LuckFailures}),
    ...(minion.grayV2CatScent&&{grayV2CatScent:true}),
    ...(minion.grayV2AfkUses!==undefined&&{grayV2AfkUses:minion.grayV2AfkUses}),
    ...(minion.grayV2BrideMask!==undefined&&{grayV2BrideMask:minion.grayV2BrideMask}),
    ...(minion.gbrXinglingMask!==undefined&&{gbrXinglingMask:minion.gbrXinglingMask}),
    ...(minion.gbrXinglingUsedTurn!==undefined&&{gbrXinglingUsedTurn:minion.gbrXinglingUsedTurn}),
    ...(minion.coloredManaDiscount && {coloredManaDiscount: {...minion.coloredManaDiscount}}),
    ...(minion.coreWhiteGenericCost!==undefined&&{coreWhiteGenericCost:minion.coreWhiteGenericCost}),
    ...(minion.fixedManaPip && {fixedManaPip:minion.fixedManaPip}),
    ...(minion.diveBonusUsed&&{diveBonusUsed:true as const}),
  });

  events.push({
    id: allocEventId(draft),
    type: 'CREATURE_BOUNCED',
    ownerId,
    instanceId: minion.instanceId,
    cardId: minion.cardId,
    burned: false,
  });
  const tokenId = findCardDef(minion.cardId)?.onEffectBounceSummonTokenId;
  const token = tokenId ? findCardDef(tokenId) : undefined;
  const slot = token ? chooseFreeBoardSlot(owner,index) : undefined;
  if (token && slot !== undefined && slot !== -1) {
    placeMinionInSlot(draft,ownerId,token,allocInstanceId(draft),slot,{isToken:true},events);
  }
}

export function recordExiledBoardCard(draft:GameState,minion:MinionInstance):void {
  recordPermanentExile(draft,minion.ownerId,{cardId:boardCardIdInOtherZone(minion.coreWhiteSpiritOriginalId??minion.cardId),instanceId:minion.instanceId,
    midasCoatingCost:minion.midasCoatingCost,coloredManaDiscount:minion.coloredManaDiscount,coreWhiteGenericCost:minion.coreWhiteGenericCost,fixedManaPip:minion.fixedManaPip,activatedUseCount:minion.activatedUseCount,soulHarvestSpent:minion.soulHarvestSpent,gbrXinglingMask:minion.gbrXinglingMask,gbrXinglingUsedTurn:minion.gbrXinglingUsedTurn});
}

export function exileCreature(draft: GameState, instanceId: string, events: GameEvent[]): void {
  const found = findMinionOnBoard(draft, instanceId);
  if (!found||found.minion.diveState?.level==='ABYSSAL') return;
  const {ownerId, index, minion} = found;
  draft.players[ownerId].board[index] = null;
  if(isMidasWorker(minion.cardId))changeMidasRebel(draft.players[ownerId],1);
  removeCreatureFromCombatTracking(draft, instanceId);
  recordExiledBoardCard(draft,minion);
  events.push({id:allocEventId(draft), type:'CREATURE_LEFT_BOARD',
    ownerId, instanceId, cardId:minion.cardId, destination:'EXILE'});
}

export function moveCreatureToOwnGraveyard(draft:GameState,minion:MinionInstance,events:GameEvent[]):void {
  if (minion.soulHarvestSpent) {
    exileCreature(draft, minion.instanceId, events);
    return;
  }
  const {ownerId,instanceId,cardId,coloredManaDiscount,coreWhiteGenericCost,fixedManaPip,activatedUseCount}=minion;
  draft.players[ownerId].board[minion.slotIndex]=null;
  if(isMidasWorker(minion.cardId))changeMidasRebel(draft.players[ownerId],1);
  removeCreatureFromCombatTracking(draft,instanceId);
  addCardToGraveyard(draft,ownerId,{instanceId,cardId:boardCardIdInOtherZone(minion.coreWhiteSpiritOriginalId??cardId),midasCoatingCost:minion.midasCoatingCost,coloredManaDiscount,coreWhiteGenericCost,fixedManaPip,activatedUseCount,gbrXinglingMask:minion.gbrXinglingMask,gbrXinglingUsedTurn:minion.gbrXinglingUsedTurn},events,false);
  events.push({id:allocEventId(draft),type:'CREATURE_LEFT_BOARD',ownerId,instanceId,cardId,destination:'GRAVEYARD'});
}

export function phaseCreature(
  draft: GameState, instanceId: string, events: GameEvent[],
  options: {turns?: number; bonusAttack?: number; bonusHealth?: number;
    retryIfBoardFull?: true; exileIfBoardFull?:true; returnAt?: 'END'; grantOnReturn?:Keyword; chooseGraySlot?:true; grayPugAway?:true;
    sourceSpellId?:string} = {retryIfBoardFull: true},
): void {
  const found = findMinionOnBoard(draft, instanceId);
  if (!found||found.minion.diveState?.level==='ABYSSAL') return;
  if(!beforePhase(draft,found.minion,events))return;
  if (found.minion.soulHarvestSpent) {
    exileCreature(draft, found.minion.instanceId, events);
    return;
  }
  const {ownerId, minion, index} = found;
  const owner = draft.players[ownerId];
  owner.board[index] = null;
  if(isMidasWorker(minion.cardId))changeMidasRebel(owner,1);
  removeCreatureFromCombatTracking(draft, minion.instanceId);
  minion.tapped = false;
  delete minion.millionYearDevourMarks;
  delete minion.statuses.frostResistance;
  minion.summoningSickness = false;
  delete minion.emberAfterburnAt;delete minion.emberLastBreath;delete minion.emberLastBreathAttack;
  const turns = options.grayPugAway ? 0 : Math.max(1, options.turns ?? 1);
  owner.phasedOut.push({
    minion, turnsRemaining: turns,
    ...(options.grayPugAway ? {grayPugAway:true} : {}),
    bonusAttack: options.bonusAttack ?? 0, bonusHealth: options.bonusHealth ?? 0,
    ...(options.retryIfBoardFull ? {retryIfBoardFull: true} : {}),
    ...(options.exileIfBoardFull ? {exileIfBoardFull:true} : {}),
    ...(options.returnAt ? {returnAt: options.returnAt} : {}),
    ...(options.grantOnReturn ? {grantOnReturn:options.grantOnReturn} : {}),
    ...(options.chooseGraySlot ? {chooseGraySlot:true} : {}),
  });
  events.push({id: allocEventId(draft), type: 'CREATURE_PHASED_OUT',
    ownerId, instanceId: minion.instanceId, cardId: minion.cardId, turns,
    ...(options.sourceSpellId ? {sourceSpellId:options.sourceSpellId} : {})});
}

function necropolisOverflow(draft:GameState,owner:PlayerId,events:GameEvent[],count:number){
  const p=draft.players[owner];if(p.field?.cardId!=='black-v2-079')return;
  for(let i=0;i<count;i++){const pool=getBoardMinions(p).filter(m=>m.health>0&&!m.diveState&&!m.myrSeal);if(!pool.length)return;const r=nextInt(draft.rngState,pool.length);draft.rngState=r.nextState;const stat=nextInt(draft.rngState,2);draft.rngState=stat.nextState;buffCreature(draft,pool[r.value]!,stat.value===0?1:0,stat.value===1?1:0,false,undefined,events);}
}
export function buffCreature(
  draft: GameState,
  minion: MinionInstance,
  attackDelta: number,
  healthDelta: number,
  temporary: boolean,
  grantKeywords: Keyword[] | undefined,
  events: GameEvent[],
): void {
  if(minion.diveState?.level==='ABYSSAL')return;
  const accelerateRaptor=minion.cardId===MILLION_YEAR_RAPTOR_EGG?Math.max(0,attackDelta):0;
  const accelerateDino=minion.cardId===eggId?Math.max(0,attackDelta):0;
  if(accelerateRaptor||accelerateDino)attackDelta=0;
  if(findCardDef(minion.cardId)?.cannotGainAttack)attackDelta=Math.min(0,attackDelta);
  if (minion.edenStatsLocked || findCardDef(minion.cardId)?.cannotGainStats) {
    attackDelta = Math.min(0, attackDelta);
    healthDelta = Math.min(0, healthDelta);
    if (attackDelta === 0 && healthDelta === 0 && !grantKeywords?.length) return;
  }
  minion.attack = Math.max(0, minion.attack + attackDelta);
  minion.health += healthDelta;
  minion.maxHealth = Math.max(1, minion.maxHealth + healthDelta);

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
  if(accelerateRaptor&&minion.millionYearRaptorEggTurns!==undefined){
    minion.millionYearRaptorEggTurns=Math.max(0,minion.millionYearRaptorEggTurns-accelerateRaptor);
    if(minion.millionYearRaptorEggTurns===0)resolveEffects(draft,minion.ownerId,getCardDef(minion.cardId),minion.instanceId,undefined,events,0,[{type:'EVOLVE_CREATURE',intoCardId:MILLION_YEAR_RAPTOR,recipient:'SELF'}]);
  }
  if(accelerateDino&&minion.myrEgg){const total=(minion.myrEgg.attackBuffRemainder??0)+accelerateDino;minion.myrEgg.attackBuffRemainder=total%2;const turns=Math.floor(total/2);if(turns)advanceEggs(draft,minion.ownerId,events,turns,undefined,true,minion.instanceId);}
  hatchHydraEgg(draft,minion);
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
export function applySearingCenter(draft: GameState, minion: MinionInstance, events: GameEvent[]): void {
  if (!isCenterSlot(minion.slotIndex)) return;
  for (const aura of draft.searingCenterAuras ?? []) {
    if (draft.turnNumber > aura.throughTurn || aura.seenInstanceIds.includes(minion.instanceId)) continue;
    // An aura touches an instance once, even if that creature resists or later cleanses the Burn.
    aura.seenInstanceIds.push(minion.instanceId);
    applyStatus(draft, aura.sourcePlayerId, {kind:'MINION', instanceId:minion.instanceId},
      'burn', 1, events, undefined, true);
  }
}

/** A once-per-stay reward: moving back out of the flank does not remove it. */
export function grantFirstFlankEntry(draft:GameState,minion:MinionInstance,events:GameEvent[]):void {
  if (minion.flankVeteranGranted || !isFlankSlot(minion.slotIndex) || !findCardDef(minion.cardId)?.grantFlankVeteran) return;
  minion.flankVeteranGranted=true;
  if (!minion.keywords.includes('FIRST_STRIKE')) minion.keywords.push('FIRST_STRIKE');
  buffCreature(draft,minion,1,0,false,undefined,events);
}

export function placeMinionInSlot(
  draft: GameState,
  ownerId: PlayerId,
  cardDef: CardDefinition,
  instanceId: string,
  slotIndex: number,
  opts?: {
    bonusAttack?: number;
    bonusHealth?: number;
    startingHealthPenalty?: number;
    midasCoatingCost?:number;
    coloredManaDiscount?: CardInstance['coloredManaDiscount'];
    fixedManaPip?: CardInstance['fixedManaPip'];
    coreWhiteGenericCost?:number;
    isToken?: boolean;
    tokenSource?: CardDefinition;
    royalRite?:'army'|'command'|'return';
    royalSource?:string;
    soulHarvestSpent?:true;
    souls?:number;
    myrEgg?:CardInstance['myrEgg'];
    myrHatch?:CardInstance['myrHatch'];
  },
  events?: GameEvent[],
): MinionInstance {
  if (isHydraQueenForm(cardDef.id)) {
    cardDef = getCardDef(draft.timeOfDay==='NIGHT' ? HYDRA_QUEEN_NIGHT : HYDRA_QUEEN_DAY);
  }
  const player = draft.players[ownerId];
  gbrRedCleanEmptyRay(draft);
  if(cardDef.id==='manor-v2-015'&&getBoardMinions(player).some(m=>m.cardId===cardDef.id))throw new Error('Only one Elder Manor Vampire Trainer per side');
  if(isW7Card(cardDef.id)&&!player.w7)player.w7=createW7State();
  const allowedBonus = (value = 0) => cardDef.cannotGainStats ? Math.min(0, value) : value;
  const blessing = isEvangeline(cardDef.id)?player.manorEvangelineStatBonus??0:0;
  const atk = Math.max(0, (cardDef.attack ?? 0) + (cardDef.cannotGainAttack?Math.min(0,(opts?.bonusAttack??0)+blessing):allowedBonus(opts?.bonusAttack) + blessing));
  const hp = Math.max(1, (cardDef.health ?? 1) + allowedBonus(opts?.bonusHealth) + blessing);
  const dayArmor =
    draft.timeOfDay === 'DAY' ? (cardDef.dayBonus?.armorOnEnter ?? 0) : 0;

  const isToken = opts?.isToken ?? !cardDef.collectible;
  const hasYellow = (definition?: CardDefinition) =>
    definition?.color === 'YELLOW' || definition?.colors.includes('YELLOW');
  let wear = isToken ? opts?.tokenSource?.combatWear ?? cardDef.combatWear : cardDef.combatWear;
  if (!wear && isToken && !cardDef.noDefaultTokenCombatWear && (hasYellow(cardDef) || hasYellow(opts?.tokenSource))) {
    const roll = nextInt(draft.rngState, 2);
    draft.rngState = roll.nextState;
    wear = roll.value === 0 ? {attackDelta:-1, healthDelta:0} : {attackDelta:0, healthDelta:-1};
  }

  const trainDue=getGrayTrainDueTurn(cardDef.id,draft.turnNumber);
  const minion: MinionInstance = {
    instanceId,
    ...(trainDue===undefined?{}:{grayTrainDueTurn:trainDue}),
    ...(opts?.soulHarvestSpent && {soulHarvestSpent:true}),
    ...(isToken&&{createdToken:true}),
    cardId: cardDef.id,
    ...(opts?.midasCoatingCost!==undefined&&{midasCoatingCost:opts.midasCoatingCost}),
    ...(opts?.coloredManaDiscount && {coloredManaDiscount: {...opts.coloredManaDiscount}}),
    ...(opts?.coreWhiteGenericCost!==undefined&&{coreWhiteGenericCost:opts.coreWhiteGenericCost}),
    ...(opts?.fixedManaPip && {fixedManaPip:opts.fixedManaPip}),
    ownerId,
    slotIndex,
    enteredBoardAtTurn:draft.turnNumber,
    attack: atk,
    health: Math.max(0, hp - (opts?.startingHealthPenalty ?? 0)),
    maxHealth: Math.max(1, hp - (opts?.startingHealthPenalty ?? 0)),
    baseAttack: cardDef.attack ?? 0,
    baseHealth: cardDef.health ?? 1,
    armor: (cardDef.baseArmor ?? 0) + dayArmor,
    keywords: [...cardDef.keywords],
    tempAttackBonus: 0,
    tempHealthBonus: 0,
    tempKeywords: [],
    statuses: { ...createEmptyStatuses(), ...(cardDef.emberMoltenArmor && {moltenArmor:cardDef.emberMoltenArmor}), ...((cardDef.id===TIME_DRAGON||cardDef.id==='dec13-time-005')&&{sleep:1}), ...(cardDef.startsWithInnateFreeze && { innateFreeze: true }), ...(cardDef.startsWithInnateVulnerable && { innateVulnerable: true }) },
    tapped: false,
    summoningSickness: false,
    activatedUsedThisTurn: false,
    ...(wear ? {combatWear:{...wear}} : {}),
  };

  if(edenBlocksCard(draft,ownerId,cardDef.id)) {recordPermanentExile(draft,ownerId,{instanceId,cardId:cardDef.id,soulHarvestSpent:opts?.soulHarvestSpent});return minion;}
  if(cardDef.id===SKELETON_KING_ID){
    minion.souls=opts?.souls??0;
    minion.royalReturns=player.kingReturns?.[instanceId]??0;
  }
  applyGbrFreezeField(draft,minion);
  if (minion.keywords.includes('TITAN')) minion.titanLockedSlot = chooseTitanLockSlot(player, slotIndex);
  player.board[slotIndex] = minion;
  if(cardDef.id===eggId){minion.myrEgg=opts?.myrEgg?{...opts.myrEgg}:rollNewMyrEgg(draft);if(opts?.myrHatch)minion.myrHatch=opts.myrHatch;}
  if(cardDef.id===MILLION_YEAR_RAPTOR){
    const roll=nextInt(draft.rngState,0x100000000);draft.rngState=roll.nextState;minion.millionYearRaptorSeed=roll.value;
  }
  if(cardDef.id===MILLION_YEAR_RAPTOR_EGG)minion.millionYearRaptorEggTurns=2;
  initializeGrayV2Heir(draft,minion);
  if(cardDef.whiteCoreOath)startCoreWhiteOath(draft,minion,cardDef.whiteCoreOath);
  minion.summoningSickness = cardDef.id==='dec13-ember-007'||!hasKeyword(minion, 'HASTE', draft);

  if (events) {
    events.push({
      id: allocEventId(draft),
      type: 'MINION_SUMMONED',
      ...(opts?.royalRite&&{royalRite:opts.royalRite,royalSource:opts.royalSource}),
      ...(minion.souls!==undefined&&{souls:minion.souls,royalReturns:minion.royalReturns}),
      playerId: ownerId,
      instanceId: minion.instanceId,
      cardId: minion.cardId,
      boardIndex: slotIndex,
      slotIndex,
      attack: minion.attack,
      health: minion.health,
      keywords: [...minion.keywords],
      isToken,
    });
  }

  syncValerianSunlightBurn(draft,events,minion);
  if (cardDef.selfBurnOnEnter) {
    applyStatus(draft, ownerId, {kind:'MINION',instanceId}, 'burn',
      cardDef.selfBurnOnEnter.stacks, events ?? [], undefined, cardDef.selfBurnOnEnter.permanent);
  }

  if(cardDef.colors.length===1&&cardDef.colors[0]==='WHITE'){
    for(const council of getBoardMinions(player))if(council.instanceId!==minion.instanceId&&council.cardId==='core-white-v2-117'&&!council.diveState&&council.health>0)
      buffCreature(draft,minion,0,2,false,undefined,events??[]);
  }
  applySearingCenter(draft, minion, events ?? []);
  grantFirstFlankEntry(draft,minion,events ?? []);
  gbrRedEntry(draft,minion,events ?? []);
  hatchHydraEgg(draft,minion);
  return minion;
}

export function getNightDrainBonus(
  draft: GameState,
  playerId: PlayerId,
  cardDef?: CardDefinition,
): number {
  if (draft.timeOfDay !== 'NIGHT') return 0;
  let bonus = cardDef?.nightBonus?.drainBonus ?? 0;
  const field = draft.players[playerId].field;
  if (field) {
    const fieldDef = findCardDef(field.cardId);
    if (fieldDef?.fieldAura?.kind === 'NIGHT_DRAIN_BONUS') {
      bonus += fieldDef.fieldAura.amount;
    }
  }
  return bonus;
}

/**
 * Resolves a list of CardEffects (either from cardDef.effects, an activated ability,
 * bonusEffects, or finalTrigger).
 */
function resolveBlackInfusionStage(draft:GameState,owner:PlayerId,sourceId:string,stage:number,events:GameEvent[]):boolean {
  const player=draft.players[owner];
  const candidates=getBoardMinions(player).filter(m=>getEffectiveCreatureStats(draft,m).health>0);
  const amount=stage*2;
  // Public, presentation-only marker precedes the existing HP and buff events.
  // No additional selection, RNG draw or gameplay state mutation.
  const marker:Extract<GameEvent,{type:'MADNESS_INFUSION_RESOLVED'}>={
    id:allocEventId(draft),type:'MADNESS_INFUSION_RESOLVED',playerId:owner,cardId:'black-v2-151',
    instanceId:sourceId,stage,hpPaid:0,outcome:'empty',buffs:[],
  };
  events.push(marker);
  if(!candidates.length)return true;
  if(player.hero.hp<=amount){marker.outcome='ended';return false;}
  const hpBefore=player.hero.hp;
  emberLoseHP(draft,owner,amount,events);
  marker.hpPaid=hpBefore-player.hero.hp;marker.outcome='paid';
  for(let i=0;i<stage&&candidates.length;i++){
    const roll=nextInt(draft.rngState,candidates.length);draft.rngState=roll.nextState;
    const chosen=candidates.splice(roll.value,1)[0]!;
    const before=events.length;
    buffCreature(draft,chosen,amount,0,true,undefined,events);
    const actual=events.slice(before).find(e=>e.type==='MINION_BUFFED'&&e.targetInstanceId===chosen.instanceId);
    if(actual?.type==='MINION_BUFFED'&&actual.attackDelta>0)
      marker.buffs.push({slot:chosen.slotIndex,amount:actual.attackDelta});
  }
  return true;
}

export function resolveEffects(
  draft: GameState,
  sourcePlayerId: PlayerId,
  cardDef: CardDefinition,
  sourceInstanceId: string,
  target: TargetRef | undefined,
  events: GameEvent[],
  xValue = 0,
  effectsOverride?: readonly CardEffect[],
  selectedSlot?: number,
  departedAttack?: number,
  departedDome?: number,
  selectedSide?: PlayerId,
  departedMidasRefund?: number,
): Set<string> {
  const destroyMarked = new Set<string>();
  const markDestroyedByCard=(instanceId:string)=>{
    if (hasMidasRaid(draft,sourcePlayerId)) {
      const found=findMinionOnBoard(draft,instanceId);
      if (found) markMidasRaidKill(draft,sourcePlayerId,cardDef.id,found.minion);
    }
    destroyMarked.add(instanceId);
  };
  const player = draft.players[sourcePlayerId];
  const opponentId = getOpponentId(sourcePlayerId);
  const enemy = draft.players[opponentId];
  if(cardDef.type==='CREATURE'&&edenBlocksCard(draft,sourcePlayerId,cardDef.id))return destroyMarked;
  if(cardDef.type==='CREATURE'){const origin=findMinionOnBoard(draft,sourceInstanceId)?.minion;if(origin?.cardId===cardDef.id&&origin.myrSeal)return destroyMarked;}
  const priorTofuAttack=new Map(getBoardMinions(player).filter(m=>isTofu(m.cardId)).map(m=>[m.instanceId,getEffectiveCreatureStats(draft,m).attack]));
  const effectsList = effectsOverride ?? cardDef.effects;
  const ledgerArmor:{side:PlayerId;amount:number}[]=[];let ledgerDrawn=0;
  const strictHpCost=effectsList.reduce((sum,e)=>sum+(e.type==='PAY_HP'&&e.strictCost?e.amount:0),0);
  if(strictHpCost>0&&player.hero.hp<=strictHpCost)return destroyMarked;
  const fromEvent = events.length;
  const damageFromThisEffect = (ref: TargetRef) => {
    if (cardDef.type !== 'CREATURE' && whiteRemielMultiplier(draft,sourcePlayerId,'DAMAGE')===1) return undefined;
    return events.slice(fromEvent).reverse().find((e): e is Extract<GameEvent, {type:'DAMAGE_DEALT'}> =>
      e.type === 'DAMAGE_DEALT' && e.sourceInstanceId === sourceInstanceId &&
      (ref.kind === 'HERO'
        ? e.target.kind === 'HERO' && e.target.playerId === ref.playerId
        : e.target.kind === 'MINION' && e.target.instanceId === ref.instanceId)
    )?.amount;
  };

  for (const effect of effectsList) {
    switch (effect.type) {
      case 'BLACK_MANOR_V2': {
        const mode=effect.mode;
        if(mode==='MANOR_PREPARE_ROYALS'||mode==='MANOR_PRIVATE_DINNER'){
          const cards=mode==='MANOR_PREPARE_ROYALS'?(xValue===8?['dec12-black-079','dec12-black-079']:xValue===7?['dec13-purple-008','dec13-purple-008']:xValue===15?['dec12-black-079','dec13-purple-008']:[]):(xValue===5?['dec12-black-085','dec12-black-082']:xValue===4?['dec12-black-084','dec12-black-083']:[]);
          if(mode==='MANOR_PREPARE_ROYALS'){
            player.deck.push(...cards.map(id=>({cardId:id,instanceId:allocInstanceId(draft),createdToken:true as const})));
            const sh=shuffleWithRng(player.deck,draft.rngState);player.deck=sh.items;draft.rngState=sh.nextState;player.hiddenZoneEpoch=(player.hiddenZoneEpoch??0)+1;
          }else for(const id of cards)player.hand.push({cardId:id,instanceId:allocInstanceId(draft),createdToken:true});
        }else if(mode==='MANOR_CALL_DECK'||mode==='MANOR_CREATE_MAIDS'){
          openManorPrivateChoice(draft,sourcePlayerId,sourceInstanceId,cardDef.id,mode);
        }else if(mode==='MANOR_ORDER'){
          const statuses=target?.kind==='HERO'?draft.players[target.playerId].hero.statuses:target?.kind==='MINION'?findMinionOnBoard(draft,target.instanceId)?.minion.statuses:undefined;
          const marks=statuses?.bloodMark??0;
          if(target&&statuses&&marks>0&&(xValue===4||xValue===5)){
            applyDamage(draft,sourcePlayerId,sourceInstanceId,cardDef.id,target,marks*(xValue===4?2:1),events);
            healTarget(draft,sourcePlayerId,cardDef.id,{kind:'HERO',playerId:sourcePlayerId},marks*(xValue===4?1:2),events);
            statuses.bloodMark=0;
            events.push({id:allocEventId(draft),type:'STATUS_REMOVED',sourcePlayerId,target,status:'bloodMark',amount:marks,totalStacks:0});
          }
        }else if(mode==='MANOR_CLOSE_GATES'){
          const m=target?.kind==='MINION'?findMinionOnBoard(draft,target.instanceId)?.minion:undefined;
          if(m&&draft.combat?.attackers.includes(m.instanceId)&&draft.combat.defendingPlayer===sourcePlayerId){
            draft.combat.attackers=draft.combat.attackers.filter(id=>id!==m.instanceId);
            delete draft.combat.blockers[m.instanceId];delete draft.combat.blockedSnapshot[m.instanceId];
            setCreatureTapped(draft,m.ownerId,m,false,events);
          }
        }else if(mode==='MANOR_CHEF_ORDER'){
          offerGrayModeChoice(draft,sourcePlayerId,cardDef.id,sourceInstanceId,events);
        }else if(mode==='MANOR_CHEF_SPECIAL'){
          const chef=findMinionOnBoard(draft,sourceInstanceId)?.minion;
          if(chef?.cardId==='dec12-black-047'){
            const dishes=['dec12-black-085','dec12-black-082','dec12-black-084','dec12-black-083'];
            const roll=nextInt(draft.rngState,dishes.length);draft.rngState=roll.nextState;
            player.hand.push({cardId:dishes[roll.value]!,instanceId:allocInstanceId(draft),createdToken:true});
          }
        }else if(mode==='MANOR_EVA_DISCOUNT_1'){
          player.manorEvangelineCostDelta=(player.manorEvangelineCostDelta??0)-1;
        }else if(mode==='MANOR_WEDDING_PHOTO'){
          const penalty=getBoardMinions(player).some(m=>m.cardId==='dec12-black-044'&&isCenterSlot(m.slotIndex));
          for(const m of getBoardMinions(player))if(isValerian(m.cardId)||isEvangeline(m.cardId))
            buffCreature(draft,m,penalty?-2:isValerian(m.cardId)?2:0,penalty?-2:isEvangeline(m.cardId)?2:0,false,undefined,events);
        }else if(mode==='MANOR_EVEN_REMOVAL'){
          const m=target?.kind==='MINION'?findMinionOnBoard(draft,target.instanceId)?.minion:undefined;
          const d=m&&findCardDef(m.cardId);
          if(m&&m.ownerId!==sourcePlayerId&&d&&d.cost%2===0&&d.rarity!=='LEGENDARY'&&(d.rarity!=='EPIC'||getBoardMinions(player).some(c=>isEvangeline(c.cardId))))markDestroyedByCard(m.instanceId);
        }else if(mode==='MANOR_GUEST_WAIT'){
          const m=target?.kind==='MINION'?findMinionOnBoard(draft,target.instanceId)?.minion:undefined;
          if(player.field?.cardId==='dec12-black-051'&&m&&m.ownerId!==sourcePlayerId){setCreatureTapped(draft,m.ownerId,m,true,events);if(m.tapped){m.skipUntapOwnerTurns=Math.max(m.skipUntapOwnerTurns??0,1);m.manorGuestWaitUntil={owner:sourcePlayerId,afterTurn:draft.turnNumber};}}
        }else if(mode==='MANOR_NO_GUESTS'){
          if(target?.kind==='MINION')applyDamage(draft,sourcePlayerId,sourceInstanceId,cardDef.id,target,getBoardMinions(player).filter(m=>findCardDef(m.cardId)?.name.includes('คฤหาสน์แวมไพร์')).length,events);
        }else if(mode==='MANOR_ENTRANCE'){
          const past=new Set(getBoardMinions(player).map(m=>m.instanceId));
          resolveEffects(draft,sourcePlayerId,cardDef,sourceInstanceId,undefined,events,0,[{type:'SUMMON_TOKEN',tokenCardId:'dec12-black-080',count:2}]);
          for(const m of getBoardMinions(player))if(!past.has(m.instanceId)&&m.cardId==='dec12-black-080')buffCreature(draft,m,0,1,false,undefined,events);
        }else if(mode==='MANOR_MAID_PRIDE'){
          for(const m of getBoardMinions(player)){
            if(m.cardId==='dec12-black-044')buffCreature(draft,m,3,3,true,undefined,events);
            else if(findCardDef(m.cardId)?.name.includes('คฤหาสน์แวมไพร์'))buffCreature(draft,m,-1,-1,false,undefined,events);
          }
        }else if(mode==='MANOR_MAID_FETCH'){
          const before=player.deck.length;
          resolveEffects(draft,sourcePlayerId,cardDef,sourceInstanceId,undefined,events,0,[{type:'RECYCLE_MANOR_MAID',cardId:'dec12-black-044',allowHand:true}]);
          if(player.deck.length>before){
            for(let i=0;i<2;i++){const found=player.deck.findIndex(c=>findCardDef(c.cardId)?.name.includes('ขวด'));if(found<0)break;player.hand.push(player.deck.splice(found,1)[0]!);}
            player.hiddenZoneEpoch=(player.hiddenZoneEpoch??0)+1;
          }
        }else if(mode==='MANOR_BUTLER_DECK'||mode==='MANOR_CLUMSY_HAND'||mode==='MANOR_OFFER_VAL'||mode==='MANOR_OFFER_EVA'){
          openManorPrivateChoice(draft,sourcePlayerId,sourceInstanceId,cardDef.id,mode);
        }else if(mode==='MANOR_BUTLER_ATTACK'){
          const buff=getBoardMinions(player).some(m=>m.cardId==='manor-v2-011'&&isCenterSlot(m.slotIndex));
          const past=new Set(getBoardMinions(player).map(m=>m.instanceId));
          resolveEffects(draft,sourcePlayerId,cardDef,sourceInstanceId,undefined,events,0,[{type:'SUMMON_TOKEN',tokenCardId:'manor-v2-060',count:2,resolveEntryEffects:true},{type:'SUMMON_TOKEN',tokenCardId:'manor-v2-061',count:2}]);
          if(buff)for(const m of getBoardMinions(player))if(!past.has(m.instanceId)&&['manor-v2-060','manor-v2-061'].includes(m.cardId))buffCreature(draft,m,2,2,false,undefined,events);
        }else if(mode==='MANOR_HEAD_MAID_SEARCH'){
          const removed:CardInstance[]=[];let pulledDeck=false;
          for(let i=0;i<2;i++){
            const j=player.deck.findIndex(c=>c.cardId==='manor-v2-025');
            if(j>=0){player.hand.push(player.deck.splice(j,1)[0]!);pulledDeck=true;continue;}
            const g=player.graveyard.findIndex(c=>c.cardId==='manor-v2-025'&&(c.graveyardOriginalOwnerId??sourcePlayerId)===sourcePlayerId);
            if(g>=0){const c=player.graveyard.splice(g,1)[0]!;removed.push(c);player.hand.push({...c,handHealthBonus:(c.handHealthBonus??0)+2});}
          }
          if(pulledDeck){const sh=shuffleWithRng(player.deck,draft.rngState);player.deck=sh.items;draft.rngState=sh.nextState;player.hiddenZoneEpoch=(player.hiddenZoneEpoch??0)+1;}
          if(removed.length)events.push({id:allocEventId(draft),type:'GRAVEYARD_UPDATED',playerId:sourcePlayerId,count:player.graveyard.length,removedCardIds:removed.map(c=>c.cardId)});
        }else if(mode==='MANOR_HEAD_MAID_MOBILIZE'){
          const support=getBoardMinions(player).some(m=>m.cardId==='dec13-purple-004');
          resolveEffects(draft,sourcePlayerId,cardDef,sourceInstanceId,undefined,events,0,[{type:'SUMMON_TOKEN',tokenCardId:'manor-v2-025',count:4,resolveEntryEffects:true},...(support?[{type:'SUMMON_TOKEN' as const,tokenCardId:'manor-v2-014',count:1}]:[])]);
        }else if(mode==='MANOR_EVA_DISCOUNT_2'){
          player.manorEvangelineCostDelta=(player.manorEvangelineCostDelta??0)-2;
        }else if(mode==='MANOR_VAL_TAX_2'){
          player.manorValerianCostDelta=(player.manorValerianCostDelta??0)+2;
        }else if(mode==='MANOR_ARMOR_DISCOUNT_2'){
          player.manorArmorDiscount=(player.manorArmorDiscount??0)+2;
        }else if(mode==='MANOR_DRESS_DISCOUNT_1'){
          player.manorDressDiscount=(player.manorDressDiscount??0)+1;
        }else if(mode==='MANOR_DRESS_BUFF_1'){
          player.manorDressBuff=(player.manorDressBuff??0)+1;
        }else if(mode==='MANOR_VAL_ARMOR'||mode==='MANOR_EVA_DRESS'){
          const m=target?.kind==='MINION'?findMinionOnBoard(draft,target.instanceId)?.minion:undefined;
          if(m?.ownerId===sourcePlayerId&&(mode==='MANOR_VAL_ARMOR'?isValerian(m.cardId):isEvangeline(m.cardId))){
            const n=mode==='MANOR_VAL_ARMOR'?7:3+(player.manorDressBuff??0);
            buffCreature(draft,m,n,n,false,undefined,events);
            if(mode==='MANOR_EVA_DRESS'&&!m.keywords.includes('INFLICT_BLEED'))m.keywords.push('INFLICT_BLEED');
          }
        }else if(mode==='MANOR_EVA_CLOTHES'){
          player.manorEvangelineCostDelta=(player.manorEvangelineCostDelta??0)-5;
          player.manorEvangelineStatBonus=(player.manorEvangelineStatBonus??0)+3;
          for(const m of getBoardMinions(player))if(isEvangeline(m.cardId))buffCreature(draft,m,3,3,false,undefined,events);
        }else if(mode==='MANOR_VAL_DISCOUNT_1'||mode==='MANOR_VAL_DISCOUNT_2'){
          player.manorValerianCostDelta=(player.manorValerianCostDelta??0)-(mode==='MANOR_VAL_DISCOUNT_1'?1:2);
        }else if(mode==='MANOR_EVA_TAX_1'||mode==='MANOR_EVA_TAX_2'){
          player.manorEvangelineCostDelta=(player.manorEvangelineCostDelta??0)+(mode==='MANOR_EVA_TAX_1'?1:2);
        }else if(mode==='MANOR_EVEN_REWARD'||mode==='MANOR_ODD_REWARD'){
          const parity=mode==='MANOR_EVEN_REWARD'?0:1;
          const candidates=getCollectibleCards().filter(c=>c.rarity!=='LEGENDARY'&&c.name.includes('คฤหาสน์แวมไพร์')&&c.cost>0&&c.cost<=40&&!c.manaCost.hasX&&c.cost%2===parity&&c.id!==player.field?.cardId);
          if(candidates.length){
            const roll=nextInt(draft.rngState,candidates.length);draft.rngState=roll.nextState;
            player.hand.push({cardId:candidates[roll.value]!.id,instanceId:allocInstanceId(draft),createdToken:true});
            // The reward's identity is private; only the public successful count travels to the renderer.
            const marker=events.find(e=>e.type==='VAMPIRE_MANOR_RESOLVED'&&e.instanceId===sourceInstanceId&&e.playerId===sourcePlayerId);
            if(marker?.type==='VAMPIRE_MANOR_RESOLVED')marker.rewardCount+=1;
          }
        }else if(mode==='MANOR_BLOODWING'){
          for(const m of getBoardMinions(enemy)){
            const ref={kind:'MINION' as const,instanceId:m.instanceId};
            const damage=applyDamage(draft,sourcePlayerId,sourceInstanceId,cardDef.id,ref,(m.statuses.bloodMark??0)>0?3:2,events);
            consumeBloodMarks(draft,sourcePlayerId,cardDef.id,ref,m.statuses,damage,events);
          }
        }else if(mode==='MANOR_TREASURY'){
          const colors:ManaColor[]=['YELLOW','GREEN','BLUE','RED','BLACK','WHITE','GRAY'];
          const roll=shuffleWithRng(colors,draft.rngState);draft.rngState=roll.nextState;
          for(const color of roll.items.slice(0,2))gainResource(draft,sourcePlayerId,color,1,cardDef.id,events,true);
        }else if(mode==='MANOR_INTRUDERS'){
          for(const m of getBoardMinions(enemy))applyDamage(draft,sourcePlayerId,sourceInstanceId,cardDef.id,{kind:'MINION',instanceId:m.instanceId},draft.timeOfDay==='DAY'?2:3,events);
        }else if(mode==='MANOR_MARK_THREE'){
          const ids=getBoardMinions(enemy).filter(m=>!m.diveState&&m.health>0).map(m=>m.instanceId);
          queueW7Choice(draft,sourcePlayerId,cardDef.id,sourceInstanceId,ids,3,'MANOR_MARK_THREE');
        }else if(mode==='SPIRIT_BLIND'){
          if(canBlackV2Spirit(draft,sourcePlayerId))draft.pendingBoardKeepChoice={outcome:'SPIRIT_BLIND_ATTACKERS',casterId:sourcePlayerId,playerId:sourcePlayerId,sourceInstanceId,casterCardId:cardDef.id,limit:2,casterMustMaximize:true};
        }else if(mode==='GRAVE_DEAL'){
          offerGrayModeChoice(draft,sourcePlayerId,cardDef.id,sourceInstanceId,events);
        }else if(mode==='GRAVE_WARD'){
          player.blackGraveWard=(player.blackGraveWard??0)+100;
        }else if(mode==='MARK_ENEMIES'){
          for(const m of getBoardMinions(enemy))if(getEffectiveCreatureStats(draft,m).health>0)
            applyStatus(draft,sourcePlayerId,{kind:'MINION',instanceId:m.instanceId},'bloodMark',1,events);
        }else if(mode==='DAY_SELF_DAMAGE'){
          if(draft.timeOfDay==='DAY')applyDamage(draft,sourcePlayerId,sourceInstanceId,cardDef.id,
            {kind:'MINION',instanceId:sourceInstanceId},1,events,{nonCard:true});
        }else if(mode==='VAMPIRE_FEAST'||mode==='SOUL_MANA'){
          const victim=target?.kind==='MINION'?findMinionOnBoard(draft,target.instanceId):undefined;
          if(!victim||victim.ownerId!==sourcePlayerId)break;
          const rarity=findCardDef(victim.minion.cardId)?.rarity;
          if(mode==='VAMPIRE_FEAST'&&(draft.timeOfDay!=='NIGHT'||rarity==='LEGENDARY'))break;
          if(mode==='SOUL_MANA'&&rarity!=='EPIC'&&(draft.timeOfDay!=='NIGHT'||rarity!=='RARE'))break;
          const hp=Math.max(0,getEffectiveCreatureStats(draft,victim.minion).health);
          const vid=victim.minion.instanceId,from=events.length;
          markDestroyedByCard(vid);
          resolveDeaths(draft,events,new Set([vid]));destroyMarked.delete(vid);
          if(!events.slice(from).some(e=>e.type==='MINION_DIED'&&e.instanceId===vid))break;
          if(mode==='SOUL_MANA')player.blackManaNextTurn=(player.blackManaNextTurn??0)+3;
          else {
            const vampires=getBoardMinions(player).filter(m=>isVampireCreature(m.cardId)&&getEffectiveCreatureStats(draft,m).health>0);
            if(!vampires.length)break;
            const heal=Math.max(1,Math.floor(hp/vampires.length));
            for(const m of vampires){
              healTarget(draft,sourcePlayerId,cardDef.id,{kind:'MINION',instanceId:m.instanceId},heal,events);
              if(draft.timeOfDay==='NIGHT')buffCreature(draft,m,0,1,false,undefined,events);
            }
          }
        }else if(mode==='GUARD_RITUAL'){
          const victim=target?.kind==='MINION'?findMinionOnBoard(draft,target.instanceId):undefined;
          if(!victim||victim.ownerId!==sourcePlayerId)break;
          const from=events.length,vid=victim.minion.instanceId;
          markDestroyedByCard(vid);resolveDeaths(draft,events,new Set([vid]));destroyMarked.delete(vid);
          if(!events.slice(from).some(e=>e.type==='MINION_DIED'&&e.instanceId===vid))break;
          let spawned=0;
          for(;spawned<4;spawned++){
            const slot=chooseFreeBoardSlot(player);if(slot===undefined)break;
            placeMinionInSlot(draft,sourcePlayerId,getCardDef(GRAVE_SKELETON),allocInstanceId(draft),slot,{isToken:true,tokenSource:cardDef},events);
          }
          const allies=getBoardMinions(player);
          for(let i=spawned;i<4&&allies.length;i++){
            const roll=nextInt(draft.rngState,allies.length);draft.rngState=roll.nextState;
            buffCreature(draft,allies[roll.value]!,1,1,false,undefined,events);
          }
        }else if(mode==='ZOMBIE_EXPERIMENT'){
          const zombie=getCardDef('black-v2-131');
          for(let i=0;i<4;i++){
            const oppSlot=chooseFreeBoardSlot(enemy);
            const side=oppSlot===undefined?sourcePlayerId:opponentId;
            const slot=oppSlot??chooseFreeBoardSlot(player);
            if(slot===undefined)break;
            placeMinionInSlot(draft,side,zombie,allocInstanceId(draft),slot,{isToken:true,tokenSource:cardDef},events);
          }
        }else if(mode==='VAMPIRE_PETS'){
          const pool=['ccr-black-062','ccr-black-019','ex-black-004','black-v2-107','black-v2-132','black-v2-133'];
          for(let i=0;i<4;i++){
            const slot=chooseFreeBoardSlot(player);if(slot===undefined)break;
            const roll=nextInt(draft.rngState,pool.length);draft.rngState=roll.nextState;
            placeMinionInSlot(draft,sourcePlayerId,getCardDef(pool[roll.value]!),allocInstanceId(draft),slot,{isToken:true,tokenSource:cardDef},events);
          }
        }else if(mode==='VAMPIRE_SEARCH'||mode==='CORPSE_DOLL'||mode==='SKELETON_SWORD'){
          openBlackV2Choice(draft,sourcePlayerId,sourceInstanceId,cardDef.id,mode,target);
        }else if(mode==='NECROPOLIS_BUFF'){
          for(const m of [...getBoardMinions(player),...getBoardMinions(enemy)])if(m.cardId===GRAVE_SKELETON)
            buffCreature(draft,m,1,1,false,undefined,events);
        }else if(mode==='NECROPOLIS_CALL'){
          const token=getCardDef(GRAVE_SKELETON);
          const count=Math.max(1,Math.min(5,1+(player.field?.activatedUseCount??1))-(draft.timeOfDay==='DAY'?1:0));
          for(let i=0;i<count;i++){
            const slot=chooseFreeBoardSlot(player);if(slot===undefined){addCardToGraveyard(draft,sourcePlayerId,{cardId:token.id,instanceId:allocInstanceId(draft),createdToken:true},events,false);necropolisOverflow(draft,sourcePlayerId,events,1);continue;}
            placeMinionInSlot(draft,sourcePlayerId,token,allocInstanceId(draft),slot,{isToken:true,tokenSource:cardDef},events);
          }
        }else if(mode==='FORGOTTEN_RECYCLE'){
          const candidates=player.graveyard.filter(c=>{
            const d=findCardDef(c.cardId);return d?.collectible&&!d.retired&&d.rarity!=='LEGENDARY'&&!c.createdToken&&(c.graveyardOriginalOwnerId??sourcePlayerId)===sourcePlayerId;
          });
          if(!candidates.length)break;
          const selected:typeof candidates=[];
          for(let i=0;i<6&&candidates.length;i++){
            const roll=nextInt(draft.rngState,candidates.length);draft.rngState=roll.nextState;
            selected.push(candidates.splice(roll.value,1)[0]!);
          }
          // Public count only: shuffled cards and deck order stay hidden.
          events.push({id:allocEventId(draft),type:'NECROPOLIS_ZONE_TRANSFER',playerId:sourcePlayerId,
            cardId:cardDef.id,instanceId:sourceInstanceId,mode:'recycle',count:selected.length});
          const ids=new Set(selected.map(c=>c.instanceId));player.graveyard=player.graveyard.filter(c=>!ids.has(c.instanceId));
          const shuffled=shuffleWithRng([...player.deck,...selected],draft.rngState);
          player.deck=shuffled.items;draft.rngState=shuffled.nextState;player.hiddenZoneEpoch=(player.hiddenZoneEpoch??0)+1;
          events.push({id:allocEventId(draft),type:'GRAVEYARD_UPDATED',playerId:sourcePlayerId,count:player.graveyard.length,removedCardIds:selected.map(c=>c.cardId)});
        }else if(mode==='MAD_PATIENTS'){
          const slots=getFreeBoardSlots(player).slice(0,7).sort((a,b)=>a-b);
          const cost=2*(7-slots.length);
          if(player.hero.hp<=cost)break;
          if(cost>0)emberLoseHP(draft,sourcePlayerId,cost,events);
          const def=getCardDef('black-v2-130'),created:string[]=[];
          for(const slot of slots){
            const id=allocInstanceId(draft);
            placeMinionInSlot(draft,sourcePlayerId,def,id,slot,{isToken:true,tokenSource:cardDef},events);
            created.push(id);
          }
          for(const id of created){
            if(!findMinionOnBoard(draft,id))continue;
            const lethal=resolveEffects(draft,sourcePlayerId,def,id,undefined,events);
            resolveDeaths(draft,events,lethal);
          }
        }else if(mode==='PATIENT_ROLL'){
          const source=findMinionOnBoard(draft,sourceInstanceId)?.minion;if(!source)break;
          const roll=nextInt(draft.rngState,5);draft.rngState=roll.nextState;
          if(roll.value===0)markDestroyedByCard(sourceInstanceId);
          else if(roll.value===4){
            if(player.hero.hp>2)emberLoseHP(draft,sourcePlayerId,2,events);
          }else{
            const options=roll.value===1?getBoardMinions(enemy):
              roll.value===2?getBoardMinions(player).filter(m=>m.instanceId!==sourceInstanceId):
              getBoardMinions(player).filter(m=>m.cardId===source.cardId&&m.instanceId!==sourceInstanceId&&Math.abs(m.slotIndex-source.slotIndex)===1);
            const live=options.filter(m=>getEffectiveCreatureStats(draft,m).health>0);
            if(live.length){
              const pick=nextInt(draft.rngState,live.length);draft.rngState=pick.nextState;
              applyDamage(draft,sourcePlayerId,sourceInstanceId,source.cardId,{kind:'MINION',instanceId:live[pick.value]!.instanceId},
                getEffectiveCreatureStats(draft,source).attack,events,{nonCard:true});
            }
          }
        }else if(mode==='MADNESS_INFUSION'){
          if(resolveBlackInfusionStage(draft,sourcePlayerId,sourceInstanceId,1,events))
            (player.blackMadnessInfusions??=[]).push({sourceId:sourceInstanceId,stage:2});
        }else if(mode==='BLOOD_ARMY'){
          const slots=getFreeBoardSlots(player).slice(0,7);
          if(player.hero.hp<=14||!slots.length)break;
          const marker:Extract<GameEvent,{type:'BLOOD_ARMY_RESOLVED'}>={id:allocEventId(draft),type:'BLOOD_ARMY_RESOLVED',
            playerId:sourcePlayerId,cardId:cardDef.id,instanceId:sourceInstanceId,hpPaid:0,refund:0,summons:[]};
          events.push(marker);
          const beforeHp=player.hero.hp;
          emberLoseHP(draft,sourcePlayerId,14,events,false);
          marker.hpPaid=beforeHp-player.hero.hp;
          const def=getCardDef('black-v2-158');
          for(const slot of slots){
            const id=allocInstanceId(draft),before=events.length;
            placeMinionInSlot(draft,sourcePlayerId,def,id,slot,{isToken:true,tokenSource:cardDef},events);
            const summon=events.slice(before).find(e=>e.type==='MINION_SUMMONED'&&e.instanceId===id);
            if(summon?.type==='MINION_SUMMONED')marker.summons.push({slot:summon.slotIndex,attack:summon.attack,health:summon.health});
          }
          const refund=2*(7-slots.length);
          recordManorBloodLoss(draft,sourcePlayerId,14-refund,events);
          if(refund){
            const hp=player.hero.hp;player.hero.hp+=refund;marker.refund=player.hero.hp-hp;
            events.push({id:allocEventId(draft),type:'HERO_HP_RESET',playerId:sourcePlayerId,hp:player.hero.hp,maxHp:player.hero.maxHp});
          }
        }else if(mode==='RESTLESS_DEAD'){
          const candidates=player.graveyard.filter(c=>{
            const d=findCardDef(c.cardId);return d?.type==='CREATURE'&&d.collectible&&!d.retired&&d.rarity!=='LEGENDARY'&&!c.createdToken&&(c.graveyardOriginalOwnerId??sourcePlayerId)===sourcePlayerId;
          });
          const selected:typeof candidates=[];
          for(let i=0;i<7&&candidates.length;i++){
            const roll=nextInt(draft.rngState,candidates.length);draft.rngState=roll.nextState;
            selected.push(candidates.splice(roll.value,1)[0]!);
          }
          const marker:Extract<GameEvent,{type:'RESTLESS_DEAD_RESOLVED'}>={id:allocEventId(draft),type:'RESTLESS_DEAD_RESOLVED',
            playerId:sourcePlayerId,cardId:cardDef.id,instanceId:sourceInstanceId,returned:[],overflow:0,buffs:[]};
          events.push(marker);
          const restored:MinionInstance[]=[],removed:string[]=[],overflow:typeof candidates=[];
          for(const c of selected){
            const slot=chooseFreeBoardSlot(player);
            if(slot===undefined||(c.cardId==='manor-v2-015'&&getBoardMinions(player).some(m=>m.cardId===c.cardId))){overflow.push(c);continue;}
            const d=getCardDef(c.cardId);
            player.graveyard=player.graveyard.filter(card=>card.instanceId!==c.instanceId);
            removed.push(c.cardId);
            const before=events.length;
            restored.push(placeMinionInSlot(draft,sourcePlayerId,d,c.instanceId,slot,{
              bonusAttack:c.handAttackBonus,bonusHealth:c.handHealthBonus,midasCoatingCost:c.midasCoatingCost,coloredManaDiscount:c.coloredManaDiscount,
              fixedManaPip:c.fixedManaPip,
            },events));
            const actual=events.slice(before).find(e=>e.type==='MINION_SUMMONED'&&e.instanceId===c.instanceId);
            if(actual?.type==='MINION_SUMMONED')marker.returned.push({slot:actual.slotIndex,attack:actual.attack,health:actual.health});
          }
          if(removed.length)events.push({id:allocEventId(draft),type:'GRAVEYARD_UPDATED',playerId:sourcePlayerId,
            count:player.graveyard.length,removedCardIds:removed});
          marker.overflow=overflow.length;
          for(const c of overflow){
            const live=restored.filter(m=>findMinionOnBoard(draft,m.instanceId)&&getEffectiveCreatureStats(draft,m).health>0);
            if(!live.length)break;
            const roll=nextInt(draft.rngState,live.length);draft.rngState=roll.nextState;
            const d=getCardDef(c.cardId),recipient=live[roll.value]!,before=events.length;
            buffCreature(draft,recipient,d.attack??0,d.health??0,false,undefined,events);
            const actual=events.slice(before).find(e=>e.type==='MINION_BUFFED'&&e.targetInstanceId===recipient.instanceId);
            if(actual?.type==='MINION_BUFFED'&&(actual.attackDelta||actual.healthDelta))
              marker.buffs.push({slot:recipient.slotIndex,attack:actual.attackDelta,health:actual.healthDelta});
          }
        }else if(mode==='END_SELF_HP'){
          if(player.hero.hp>2)emberLoseHP(draft,sourcePlayerId,2,events);
        }else if(mode==='HEAL_DEPARTED_ATTACK'){
          healTarget(draft,sourcePlayerId,cardDef.id,{kind:'HERO',playerId:sourcePlayerId},Math.max(0,departedAttack??0),events);
        }
        break;
      }
      case 'W7_RING': {
        const beforeCycle=player.w7?.ringCycle;
        const m=target?.kind==='MINION'?findMinionOnBoard(draft,target.instanceId)?.minion:undefined;
        const chimes=applyW7Ring(draft,sourcePlayerId,effect.amount,events,xValue||1);
        const thresholds=chimes.map(c=>c.threshold);
        if(cardDef.id==='w7-white-034'&&m?.ownerId===sourcePlayerId){
          buffCreature(draft,m,0,2,true,undefined,events);
          if(thresholds.includes(3))setCreatureTapped(draft,sourcePlayerId,m,false,events);
        }else if(cardDef.id==='w7-white-036'){
          for(const threshold of thresholds)if(threshold===7)drawCards(draft,sourcePlayerId,1,events);
          else healTarget(draft,sourcePlayerId,cardDef.id,{kind:'HERO',playerId:sourcePlayerId},2,events);
        }else if(cardDef.id==='w7-white-037'&&m?.ownerId===sourcePlayerId&&beforeCycle!==undefined&&player.w7?.ringCycle===beforeCycle&&m.w7LastChime3Cycle===beforeCycle){
          executeW7Chime(draft,m,3,beforeCycle,events);
        }else if(cardDef.id==='w7-white-039'){
          if(m?.ownerId===sourcePlayerId)healTarget(draft,sourcePlayerId,cardDef.id,target!,Math.max(0,m.maxHealth-m.health),events);
          if(thresholds.includes(7))resolveEffects(draft,sourcePlayerId,cardDef,sourceInstanceId,undefined,events,0,[{type:'W7_RETURN_ONCE',maxCost:3}]);
        }
        break;
      }
      case 'W7_SIN': {
        const targets=effect.allEnemies?getBoardMinions(enemy):target?.kind==='MINION'?[findMinionOnBoard(draft,target.instanceId)?.minion]:[];
        for(const m of targets)if(m?.ownerId===opponentId)markW7Sin(m,effect.amount+(effect.attackingBonus&&draft.combat?.attackers.includes(m.instanceId)?1:0));
        break;
      }
      case 'W7_JUDGMENT': {
        if(effect.outcome==='FAITH'){grantW7Faith(draft,sourcePlayerId,1,events);break;}
        const m=target?.kind==='MINION'?findMinionOnBoard(draft,target.instanceId)?.minion:undefined;
        if(!m||m.ownerId!==opponentId||m.diveState)break;
        const hero:TargetRef={kind:'HERO',playerId:sourcePlayerId};
        if(effect.outcome==='MERCY'){
          const sins=m.w7Sin??0; m.w7Sin=0;
          resolveEffects(draft,sourcePlayerId,cardDef,sourceInstanceId,target,events,0,[{type:'REDUCE_ATTACK',amount:3,duration:'TURN'}]);
          if(sins)healTarget(draft,sourcePlayerId,cardDef.id,hero,sins,events);break;
        }
        const amount=effect.outcome==='RECKONING'?3:effect.outcome==='AZRAEL'?xValue:2;
        if(effect.outcome==='RECKONING'){
          if(!player.w7||player.w7.faith<2||(m.w7Sin??0)<3)break;
          player.w7=spendW7Faith(player.w7,2);
        }
        if(!spendW7Sin(draft,sourcePlayerId,m,amount,events))break;
        if(effect.outcome==='MAGISTRATE'){setCreatureTapped(draft,sourcePlayerId,m,true,events);m.skipUntapOwnerTurns=Math.max(m.skipUntapOwnerTurns??0,1);}
        else if(effect.outcome==='CONFESSION'){drawCards(draft,sourcePlayerId,1,events);healTarget(draft,sourcePlayerId,cardDef.id,hero,2,events);}
        else if(effect.outcome==='DAMAGE')applyDamage(draft,sourcePlayerId,sourceInstanceId,cardDef.id,target!,5,events);
        else if(effect.outcome==='RECKONING'||(effect.outcome==='AZRAEL'&&amount===3))exileCreature(draft,m.instanceId,events);
        else if(effect.outcome==='AZRAEL'&&amount===2){setCreatureTapped(draft,sourcePlayerId,m,true,events);drawCards(draft,sourcePlayerId,1,events);}
        else if(effect.outcome==='AZRAEL'&&amount===1)healTarget(draft,sourcePlayerId,cardDef.id,hero,2,events);
        break;
      }
      case 'W7_OATH': {
        const m=target?.kind==='MINION'?findMinionOnBoard(draft,target.instanceId)?.minion:undefined;
        if(m?.ownerId===sourcePlayerId)startW7Oath(draft,m,'SELF_ATTACK',effect.reward,effect.reward===19?sourceInstanceId:undefined);
        break;
      }
      case 'W7_SHIELD_OF_PROMISE': {
        const m=target?.kind==='MINION'?findMinionOnBoard(draft,target.instanceId)?.minion:undefined;
        if(m?.ownerId===sourcePlayerId)m.w7DamageWard=(m.w7DamageWard??0)+(m.w7Oath?5:3);
        break;
      }
      case 'W7_CLERIC_HEAL': {
        const recipient = target?.kind === 'MINION' ? findMinionOnBoard(draft,target.instanceId)?.minion : undefined;
        if (recipient && recipient.ownerId===sourcePlayerId && recipient.instanceId!==sourceInstanceId)
          healTarget(draft,sourcePlayerId,cardDef.id,target!,getEffectiveCreatureStats(draft,recipient).health===1 ? 3 : 2,events);
        break;
      }
      case 'W7_TEARS': {
        const before=events.length;
        healTarget(draft,sourcePlayerId,cardDef.id,{kind:'HERO',playerId:sourcePlayerId},3,events);
        const healed=events.slice(before).reduce((total,e)=>total+(e.type==='HEALING_DONE'&&e.sourceCardId===cardDef.id&&e.target.kind==='HERO'&&e.target.playerId===sourcePlayerId?e.amount:0),0);
        if(healed&&target?.kind==='MINION') healTarget(draft,sourcePlayerId,cardDef.id,target,healed,events);
        break;
      }
      case 'W7_LAST_MOMENT': {
        const recipient=target?.kind==='MINION'?findMinionOnBoard(draft,target.instanceId)?.minion:undefined;
        if(recipient?.ownerId===sourcePlayerId)recipient.w7LastMomentHeal=effect.heal;
        break;
      }
      case 'W7_SECOND_DAWN': {
        const order:StatusKind[]=['poison','bleeding','laceration','burn','freeze','sleep','wet','vulnerable','weakened','bloodMark','spore'];
        for(const m of getBoardMinions(player)){
          if(m.diveState)continue;
          const ref:TargetRef={kind:'MINION',instanceId:m.instanceId};
          healTarget(draft,sourcePlayerId,cardDef.id,ref,3,events);
          const kind=order.find(k=>m.statuses[k]>0);
          if(kind) resolveEffects(draft,sourcePlayerId,cardDef,sourceInstanceId,ref,events,0,[{type:'REMOVE_CREATURE_STATUS',status:kind,amount:'ALL'}]);
        }
        break;
      }
      case 'W7_DAWN_BUFF': {
        const healed = new Set(events.slice(fromEvent).flatMap(e=>e.type==='HEALING_DONE'&&e.sourceCardId===cardDef.id&&e.target.kind==='MINION'&&e.amount>0?[e.target.instanceId]:[]));
        const eligible=getBoardMinions(player).filter(m=>healed.has(m.instanceId)&&!m.diveState&&m.health>0);
        queueW7Choice(draft,sourcePlayerId,cardDef.id,sourceInstanceId??cardDef.id,eligible.map(m=>m.instanceId),2,'W7_BUFF');
        break;
      }
      case 'W7_RETURN_ONCE': {
        const eligible=w7GraveChoices(draft,sourcePlayerId,effect.maxCost);
        queueW7Choice(draft,sourcePlayerId,cardDef.id,sourceInstanceId??cardDef.id,eligible.map(c=>c.instanceId),1,'W7_RETURN',{graveCost:effect.maxCost});
        break;
      }
      case 'W7_PREVENT_DAMAGE': {
        const recipient = target?.kind === 'MINION' ? findMinionOnBoard(draft,target.instanceId)?.minion : undefined;
        if (recipient?.ownerId===sourcePlayerId) recipient.w7PreventDamage=(recipient.w7PreventDamage??0)+effect.amount;
        break;
      }

      case 'ROYAL_RAISE': {
        const king=player.board.find(m=>m?.instanceId===sourceInstanceId);
        if(!king||king.cardId!==SKELETON_KING_ID)break;
        const picks=royalTargets(draft,sourcePlayerId,effect.command);
        if(!picks.length)break;
        if(effect.command){
          if((king.souls??0)<2)break;
          king.souls=king.souls!-2;
        }
        for(const card of picks){
          const slot=chooseFreeBoardSlot(player,king.slotIndex);
          if(slot===undefined)break;
          player.graveyard.splice(player.graveyard.indexOf(card),1);
          events.push({id:allocEventId(draft),type:'GRAVEYARD_UPDATED',playerId:sourcePlayerId,
            count:player.graveyard.length,removedCardIds:[card.cardId]});
          const raised=placeMinionInSlot(draft,sourcePlayerId,getCardDef(card.cardId),card.instanceId,slot,
            {isToken:card.createdToken||!getCardDef(card.cardId).collectible,midasCoatingCost:card.midasCoatingCost,
             royalRite:effect.command?'command':'army',royalSource:king.instanceId},events);
          raised.royalExile=true;
        }
        break;
      }
      case 'FROST_WAVE':
        resolveFrostEffect(draft,sourcePlayerId,cardDef,sourceInstanceId,target,events,xValue,effect);
        break;
      case 'PURPLE_SIDE': {
        const ownHero:TargetRef={kind:'HERO',playerId:sourcePlayerId};
        if (effect.action==='FIRE_SKELETONS') {
          const picks=player.graveyard.filter(c=>c.cardId===cardDef.graveyardCardX).slice(0,xValue);
          if (target?.kind!=='MINION' || findMinionOnBoard(draft,target.instanceId)?.ownerId!==opponentId || picks.length!==xValue || !picks.length) break;
          const ids=new Set(picks.map(c=>c.instanceId));
          player.graveyard=player.graveyard.filter(c=>!ids.has(c.instanceId));
          for (const card of picks) recordPermanentExile(draft,sourcePlayerId,card);
          events.push({id:allocEventId(draft),type:'GRAVEYARD_UPDATED',playerId:sourcePlayerId,count:player.graveyard.length,removedCardIds:picks.map(c=>c.cardId)});
          applyDamage(draft,sourcePlayerId,sourceInstanceId,cardDef.id,target,Math.floor(xValue/3),events);
        } else if (effect.action==='DARKNESS') {
          if (draft.timeOfDay==='NIGHT') break;
          draft.purpleDarknessRestore ??= {timeOfDay:draft.timeOfDay,atTurn:draft.turnNumber};
          const from=draft.timeOfDay;
          draft.timeOfDay='NIGHT';
          syncEresaForms(draft);
          syncEvangelineForms(draft);
          syncHydraQueenForms(draft);
          syncValerianSunlightBurn(draft,events);
          events.push({id:allocEventId(draft),type:'TIME_OF_DAY_CHANGED',from,to:'NIGHT',
            roundNumber:draft.roundNumber,turnNumber:draft.turnNumber,reason:'CARD_EFFECT'});
        } else if (effect.action==='PAIN_SPELL') {
          const before=player.hero.hp;
          if (before>30 || target?.kind!=='MINION' || findMinionOnBoard(draft,target.instanceId)?.ownerId!==opponentId) break;
          applyDamage(draft,sourcePlayerId,sourceInstanceId,cardDef.id,ownHero,5,events,{piercing:true});
          applyDamage(draft,sourcePlayerId,sourceInstanceId,cardDef.id,target,before<=15?7:5,events);
        } else if (effect.action==='RISK_HEALING') {
          if (player.hero.hp>15) break;
          const beforeHp=player.hero.hp;
          player.hero.hp=Math.floor(player.hero.hp/2);
          recordManorBloodLoss(draft,sourcePlayerId,beforeHp-player.hero.hp,events);
          player.purplePainHealThroughTurn=draft.turnNumber;
          events.push({id:allocEventId(draft),type:'HERO_HP_RESET',playerId:sourcePlayerId,hp:player.hero.hp,maxHp:player.hero.maxHp});
        } else if (effect.action==='BLOODY_GRIN') {
          const found=target?.kind==='MINION'?findMinionOnBoard(draft,target.instanceId):undefined;
          if (found?.ownerId!==sourcePlayerId || player.hero.hp<=6) break;
          emberLoseHP(draft,sourcePlayerId,6,events);
          const temporary=player.hero.hp>10;
          buffCreature(draft,found.minion,5,5,temporary,undefined,events);
          if(temporary) found.minion.purpleGrinBuffTurn=draft.turnNumber;
        }
        break;
      }
      case 'TOFU_CAMPAIGN':
        resolveTofuEffect(draft,sourcePlayerId,cardDef,sourceInstanceId,target,events,effect.row,effect.stage);
        break;
      case 'MIDAS_CAMPAIGN':
        resolveMidasCampaignEffect(draft,sourcePlayerId,cardDef,sourceInstanceId,effect.card,effect.stage,target,events,(effect.card===9||effect.card===14)?-1:xValue,departedAttack);
        break;
      case 'MIDAS':
        resolveMidasEffect(draft,sourcePlayerId,cardDef,sourceInstanceId,effect.action,target,events,departedMidasRefund);
        break;
      case 'MIDAS_RAID':
        armMidasRaid(draft,sourcePlayerId,effect.turns,effect.count);
        break;
      case 'YELLOW_REINFORCEMENT': {
        const initial=new Set(getBoardMinions(player).map(m=>m.instanceId));
        resolveEffects(draft,sourcePlayerId,cardDef,sourceInstanceId,undefined,events,0,
          [{type:'SUMMON_TOKEN',tokenCardId:CITADEL_SOLDIER,count:4}]);
        const newcomers=getBoardMinions(player).filter(m=>m.cardId===CITADEL_SOLDIER&&!initial.has(m.instanceId));
        if(effect.mode==='WAR'){
          if(newcomers.length<4)gainResource(draft,sourcePlayerId,'YELLOW',2*(4-newcomers.length),cardDef.id,events);
        } else {
          const limit=Math.min(newcomers.length,Math.floor(player.resources.YELLOW/2));
          if(limit>0)draft.pendingBoardKeepChoice={casterId:sourcePlayerId,playerId:sourcePlayerId,sourceInstanceId,
            casterCardId:cardDef.id,outcome:'CITADEL_FORT',limit,eligibleInstanceIds:newcomers.map(c=>c.instanceId)};
          syncActiveClockPlayer(draft);
        }
        break;
      }
      case 'BATCH_SEVENTEEN':
        if(effect.mode==='FISH_ABYSSAL'){
          const m=findMinionOnBoard(draft,sourceInstanceId)?.minion;
          if(m)enterDive(draft,m,{level:'ABYSSAL'},events);
        }else resolveSeventeen(draft,sourcePlayerId,cardDef,sourceInstanceId,target,events,effect.mode);
        break;
      case 'SALVAGE_NOW':
        settleSalvageNow(draft,sourcePlayerId,cardDef.id,sourceInstanceId,events);
        break;
      case 'SALVAGE_ENTER_DEEP': {
        const m=findMinionOnBoard(draft,sourceInstanceId)?.minion;
        if(m)enterDive(draft,m,{level:'DEEP'},events);
        break;
      }
      case 'BLUE_CAP':
        player.blueManaCapBonus=(player.blueManaCapBonus??0)+effect.amount;
        emitManaUpdated(draft,sourcePlayerId,events);
        break;
      case 'HAUNTED_PASSAGE': {
        const m=target?.kind==='MINION'?findMinionOnBoard(draft,target.instanceId)?.minion:undefined;
        if(!m||m.ownerId!==sourcePlayerId)break;
        const roll=nextInt(draft.rngState,2);draft.rngState=roll.nextState;
        if(roll.value===0){destroyMarked.add(m.instanceId);break;}
        const slots=hauntedSlots(player,m.slotIndex);
        if(!slots.length)break;
        const next=nextInt(draft.rngState,slots.length);draft.rngState=next.nextState;
        const from=m.slotIndex,to=slots[next.value]!,swap=player.board[to];
        player.board[from]=swap??null;player.board[to]=m;
        if(swap)swap.slotIndex=from;
        m.slotIndex=to;
        break;
      }
      case 'REFRESH_CHOICE': {
        const outcome=effect.mode==='SCOUT_RANDOM'?'SCOUT_RESULT':effect.mode;
        const pending={casterId:sourcePlayerId,playerId:sourcePlayerId,sourceInstanceId,
          casterCardId:cardDef.id,outcome,limit:0} as NonNullable<GameState['pendingBoardKeepChoice']>;
        if(outcome==='SCOUT_RESULT'){
          pending.privateCards=scoutCards(draft,sourcePlayerId,'RANDOM');
          if(!pending.privateCards.length)break;
        }else if(outcome==='SCOUT_MODE'){
          if(!enemy.hand.length)break;
          pending.limit=1;pending.casterMustMaximize=true;
        }else if(outcome==='DECK_SEVEN'||outcome==='DECK_SPLIT'){
          pending.privateCards=player.deck.slice(0,outcome==='DECK_SEVEN'?7:4).map(c=>({cardId:c.cardId,instanceId:c.instanceId}));
          if(!pending.privateCards.length)break;
          pending.limit=outcome==='DECK_SEVEN'?3:2;
        }else if(isFifteenRend(outcome)){
          const cards=fifteenGraveCandidates(draft,sourcePlayerId,outcome);
          if(cards.length<(outcome==='REND_TWIN'?14:1))break;
          pending.limit=outcome==='REND_TWIN'?14:7;
          if(outcome==='REND_TWIN')pending.casterMustMaximize=true;
        }else if(outcome==='NATURE'){
          pending.eligibleInstanceIds=natureGraveCandidates(draft,sourcePlayerId).map(c=>c.instanceId);
          if(!pending.eligibleInstanceIds.length)break;
          pending.limit=1;
        }else if(outcome==='GRAVE_MARK'){
          if(!getBoardMinions(enemy).length)break;
          pending.limit=1;pending.casterMustMaximize=true;
        }else if(outcome==='GOLEM'){
          if(player.hero.hp<=4||chooseFreeBoardSlot(player)===undefined||player.graveyard.reduce((n,c)=>n+(findCardDef(c.cardId)?.cost??0),0)<4)break;
          pending.limit=player.graveyard.length;pending.graveCost=4;
        }
        draft.pendingBoardKeepChoice=pending;
        syncActiveClockPlayer(draft);
        break;
      }
      case 'MARK_ENEMY_DECK':{
        const creatures=enemy.deck.filter(c=>findCardDef(c.cardId)?.type==='CREATURE');
        if(!creatures.length)break;
        const roll=nextInt(draft.rngState,creatures.length);draft.rngState=roll.nextState;
        const c=creatures[roll.value]!;c.hiddenDeckBloodMarks=(c.hiddenDeckBloodMarks??0)+2;
        break;
      }
      case 'YELLOW_CHOICE': {
        const option=effect.mode==='TRIBUTE'?citadelFallen(draft,sourcePlayerId):
          effect.mode==='RESERVE'?citadelReserves(draft,sourcePlayerId):citadelSealSlots(draft,sourcePlayerId);
        if(!option.length)break;
        const outcome=effect.mode==='TRIBUTE'?'CITADEL_TRIBUTE':effect.mode==='RESERVE'?'CITADEL_RESERVE':'CITADEL_LOCK';
        draft.pendingBoardKeepChoice={casterId:sourcePlayerId,playerId:sourcePlayerId,sourceInstanceId,limit:2,
          casterCardId:cardDef.id,outcome,...(effect.mode!=='TRIBUTE'&&{casterMustMaximize:true as const})};
        syncActiveClockPlayer(draft);
        break;
      }
      case 'MIDAS_REDEPLOY': {
        if (!hasMidasRedeploySpace(draft,sourcePlayerId)) break;
        draft.pendingBoardKeepChoice={casterId:sourcePlayerId,playerId:sourcePlayerId,sourceInstanceId,
          casterCardId:cardDef.id,outcome:'MIDAS_REDEPLOY_PAIR',limit:2,casterMustMaximize:true};
        draft.clock.turnRemainingMs=TURN_GUIDELINE_MS;
        syncActiveClockPlayer(draft);
        break;
      }
      case 'MIDAS_REACH_VOLLEY': {
        const reachers = getBoardMinions(player).filter(m => {
          const stats = getEffectiveCreatureStats(draft,m);
          return stats.health > 0 && stats.keywords.includes('REACH');
        }).length;
        for (const m of getBoardMinions(enemy)) {
          applyDamage(draft,sourcePlayerId,sourceInstanceId,cardDef.id,{kind:'MINION',instanceId:m.instanceId},2+reachers,events);
        }
        break;
      }
      case 'MIDAS_SKY_SHOTS': {
        const targets = getBoardMinions(enemy).filter(m => {
          const stats = getEffectiveCreatureStats(draft,m);
          return stats.health > 0 && stats.keywords.includes('FLYING');
        });
        for (let shot=0;shot<3 && targets.length;shot++) {
          const roll = nextInt(draft.rngState,targets.length);
          draft.rngState=roll.nextState;
          const [victim] = targets.splice(roll.value,1);
          applyDamage(draft,sourcePlayerId,sourceInstanceId,cardDef.id,{kind:'MINION',instanceId:victim.instanceId},4,events);
        }
        break;
      }
      case 'MIDAS_TEMP_YELLOW': {
        const previous=player.manaPool.YELLOW;
        player.manaPool.YELLOW=Math.min(MAX_MANA_PER_COLOR,player.manaPool.YELLOW+effect.amount);
        if(cardDef.id==='dec13-midas-048')events.push({id:allocEventId(draft),type:'KING_MANA_RESOLVED',playerId:sourcePlayerId,cardId:cardDef.id,mode:'temporary',amount:Math.max(0,player.manaPool.YELLOW-previous)});
        emitManaUpdated(draft,sourcePlayerId,events);
        break;
      }
      case 'MIDAS_VILLAGE_EXILE': {
        if (midasVillageCandidates(draft, sourcePlayerId).length<2) break;
        draft.pendingBoardKeepChoice={casterId:sourcePlayerId,playerId:sourcePlayerId,sourceInstanceId,
          casterCardId:cardDef.id,outcome:'MIDAS_VILLAGE_EXILE',limit:2,casterMustMaximize:true};
        draft.clock.turnRemainingMs=TURN_GUIDELINE_MS;
        syncActiveClockPlayer(draft);
        break;
      }
      case 'MIDAS_CIVILIANS': {
        const {villager,farmer}=MIDAS_SUPPORT_IDS;
        if (player.graveyard.filter(c=>c.cardId===villager||c.cardId===farmer).length>2) break;
        for (let i=0;i<4;i++) {
          const slot=chooseFreeBoardSlot(player);
          if (slot===undefined) break;
          const roll=nextInt(draft.rngState,2);
          draft.rngState=roll.nextState;
          const def=getCardDef(roll.value===0?villager:farmer);
          placeMinionInSlot(draft,sourcePlayerId,def,allocInstanceId(draft),slot,{isToken:true,tokenSource:cardDef},events);
        }
        break;
      }
      case 'WHITE_CORE_PACT': {
        if(effect.kind==='NO_ENEMY_HERO_HP'){
          healTarget(draft,sourcePlayerId,cardDef.id,{kind:'HERO',playerId:opponentId},4,events);
          player.coreWhitePacts=[...(player.coreWhitePacts??[]),{kind:effect.kind,sourceId:sourceInstanceId,cardId:cardDef.id,throughTurn:draft.turnNumber+1,progress:0}];
          break;
        }
        if(effect.kind==='CHURCH_OATH'){
          const possible=coreWhiteAllies(draft,sourcePlayerId),highest=Math.max(-1,...possible.map(m=>getEffectiveCreatureStats(draft,m).attack));
          player.coreWhitePacts=[...(player.coreWhitePacts??[]),{kind:effect.kind,sourceId:sourceInstanceId,cardId:cardDef.id,throughTurn:draft.turnNumber,progress:0,targetIds:possible.filter(m=>getEffectiveCreatureStats(draft,m).attack===highest).map(m=>m.instanceId)}];
          break;
        }
        if(effect.kind==='NO_EXTRA_DRAW'){
          for(const side of [sourcePlayerId,opponentId]){
            const p=draft.players[side];p.coreWhitePacts=[...(p.coreWhitePacts??[]),{kind:effect.kind,sourceId:sourceInstanceId,cardId:cardDef.id,throughTurn:draft.turnNumber+(side===sourcePlayerId?2:1),progress:0}];
          }
          break;
        }
        if(effect.kind==='WATCH_HIGH'){
          enemy.coreWhitePacts=[...(enemy.coreWhitePacts??[]),{kind:effect.kind,sourceId:sourceInstanceId,cardId:cardDef.id,throughTurn:draft.turnNumber+1,progress:0}];
          break;
        }
        if(effect.kind==='PEACE_WARD'){
          for(const side of [sourcePlayerId,opponentId]){
            const p=draft.players[side];p.coreWhitePacts=[...(p.coreWhitePacts??[]),{kind:effect.kind,sourceId:sourceInstanceId,cardId:cardDef.id,throughTurn:draft.turnNumber+(side===sourcePlayerId?0:1),progress:0}];
          }
          break;
        }
        if(effect.kind==='PEACEFUL_NEXT')healTarget(draft,sourcePlayerId,cardDef.id,{kind:'HERO',playerId:opponentId},6,events);
        if(effect.kind==='BUFF_ENEMY'&&target?.kind!=='MINION')break;
        player.coreWhitePacts=[...(player.coreWhitePacts??[]),{kind:effect.kind,sourceId:sourceInstanceId,cardId:cardDef.id,throughTurn:draft.turnNumber+(['LIGHT','PEACEFUL_NEXT','NO_COMBAT'].includes(effect.kind)?2:effect.kind==='BUFF_ENEMY'?6:4),progress:0,...(target?.kind==='MINION'&&{targetId:target.instanceId})}];
        break;
      }
      case 'WHITE_CORE_MODE': {
        if(effect.mode==='VIRTUE'){
          draft.pendingBoardKeepChoice={casterId:sourcePlayerId,playerId:opponentId,casterCardId:cardDef.id,sourceInstanceId,outcome:'WHITE_VIRTUE_MODE',limit:1,opponentMustMaximize:true,eligibleInstanceIds:['white-virtue-heal','white-virtue-draw','white-virtue-damage']};
          draft.clock.turnRemainingMs=TURN_GUIDELINE_MS;syncActiveClockPlayer(draft);
        }else{
          const kind=1+randomWhiteIndex(draft,3);whiteOfferPending(draft,sourcePlayerId,opponentId,sourceInstanceId,'WHITE_OFFER_REPLY',{kind},['white-accept','white-reject']);
        }
        break;
      }
      case 'WHITE_CORE_PRIVATE': {
        const provided=effect.mode==='WHITE_GIVE_DRAW'?drawCards(draft,sourcePlayerId,3,events):undefined;
        offerWhiteCorePrivate(draft,sourcePlayerId,cardDef.id,sourceInstanceId,effect.mode,provided?.filter(c=>player.hand.includes(c)));
        break;
      }
      case 'WHITE_CORE_ATTACK_SENTENCE': {
        const m=target?.kind==='MINION'?findMinionOnBoard(draft,target.instanceId)?.minion:undefined;
        if(m?.ownerId===opponentId)m.coreWhiteNoAttackThroughTurn=draft.turnNumber+1;
        break;
      }
      case 'WHITE_CORE_RETRIBUTION': {
        if(effect.mode==='AT_MOST_HIGHEST'){
          const foe=target?.kind==='MINION'?findMinionOnBoard(draft,target.instanceId)?.minion:undefined;
          if(foe?.ownerId===opponentId&&coreWhiteAllies(draft,sourcePlayerId).some(m=>getEffectiveCreatureStats(draft,m).attack>=getEffectiveCreatureStats(draft,foe).attack))destroyMarked.add(foe.instanceId);
        }else if(effect.mode==='HERO_DAMAGE'){
          const foe=target?.kind==='MINION'?findMinionOnBoard(draft,target.instanceId)?.minion:undefined;
          const history=enemy.coreWhiteLastHeroDamage;
          if(foe?.ownerId===opponentId&&history?.turn===draft.turnNumber-1&&history.ids.includes(foe.instanceId)&&findCardDef(foe.cardId)?.rarity!=='LEGENDARY'){
            if(getEffectiveCreatureStats(draft,foe).attack>=6)drawCards(draft,opponentId,1,events);
            destroyMarked.add(foe.instanceId);
          }
        }else{
          const history=enemy.coreWhiteLastAttackers;
          if(history?.turn===draft.turnNumber-1)for(const m of getBoardMinions(enemy))if(history.ids.includes(m.instanceId))destroyMarked.add(m.instanceId);
        }
        break;
      }
      case 'WHITE_CORE_FINAL_JUDGMENT': {
        const totals=Object.fromEntries(([sourcePlayerId,opponentId] as const).map(side=>{
          const p=draft.players[side];return [side,Math.max(0,(p.coreWhiteCardDamage??0)-(p.coreWhiteFriendlyHeal??0))];
        }));
        for(const side of [sourcePlayerId,opponentId])for(let i=0;i<totals[side]&&!draft.winner;i++){
          const candidates=coreWhiteAllies(draft,side);
          if(!candidates.length)break;
          const victim=candidates[randomWhiteIndex(draft,candidates.length)];
          applyDamage(draft,side,sourceInstanceId,cardDef.id,{kind:'MINION',instanceId:victim.instanceId},1,events,{nonCard:true});
          resolveDeaths(draft,events);
          checkHeroDeath(draft,events);if(draft.winner)break;
        }
        break;
      }
      case 'WHITE_CORE_HEAL_DRAW': {
        drawCards(draft,sourcePlayerId,draft.coreWhiteLastHealTurn===draft.turnNumber?2:1,events);
        break;
      }
      case 'WHITE_CORE_OATH': {
        const m=target?.kind==='MINION'?findMinionOnBoard(draft,target.instanceId)?.minion:undefined;
        if(m?.ownerId===sourcePlayerId)startCoreWhiteOath(draft,m,'ARMY',sourceInstanceId);
        break;
      }
      case 'WHITE_CORE_MAX_HP': {
        coreWhiteGrowHeroMax(draft,sourcePlayerId,effect.amount,events);
        break;
      }
      case 'WHITE_CORE_SUPPORT': {
        if(effect.mode==='MASS_HEAL'){
          for(const side of [sourcePlayerId,opponentId]){
            healTarget(draft,sourcePlayerId,cardDef.id,{kind:'HERO',playerId:side},2,events);
            for(const m of getBoardMinions(draft.players[side]))if(m.health>0)
              healTarget(draft,sourcePlayerId,cardDef.id,{kind:'MINION',instanceId:m.instanceId},2,events);
          }
        }else if(effect.mode==='TEACHINGS'){
          const roll=shuffleWithRng(['core-white-v2-048','core-white-v2-049','core-white-v2-050','core-white-v2-051'],draft.rngState);
          draft.rngState=roll.nextState;
          for(const id of roll.items.slice(0,2))player.deck.push({cardId:id,instanceId:allocInstanceId(draft)});
          const shuffled=shuffleWithRng(player.deck,draft.rngState);player.deck=shuffled.items;draft.rngState=shuffled.nextState;
          player.hiddenZoneEpoch=(player.hiddenZoneEpoch??0)+1;
        }else if(effect.mode==='CHAPTER_HEAL'&&target){
          const chapter=Number(cardDef.id.slice(-3));
          const earlier=[48,49,50].filter(n=>n<chapter);
          const amount=2+earlier.reduce((sum,n)=>sum+(player.graveyard.some(c=>c.cardId==='core-white-v2-'+String(n).padStart(3,'0'))?(n===48?1:3):0),0);
          healTarget(draft,sourcePlayerId,cardDef.id,target,amount,events);
        }else if(effect.mode==='PRIEST_TRIAL'){
          const slot=chooseFreeBoardSlot(player);
          if(slot!==undefined){
            const m=placeMinionInSlot(draft,sourcePlayerId,getCardDef('core-white-v2-098'),allocInstanceId(draft),slot,{isToken:true,tokenSource:cardDef},events);
            m.coreWhitePriestDueTurn=draft.turnNumber+4;
            const altar=player.altars?.find(a=>a?.instanceId===sourceInstanceId);if(altar)altar.targetId=m.instanceId;
          }
        }else if(effect.mode==='COUNCIL'){
          for(const m of coreWhiteAllies(draft,sourcePlayerId)){
            const def=findCardDef(m.cardId);
            if(m.instanceId!==sourceInstanceId&&def?.colors.length===1&&def.colors[0]==='WHITE')buffCreature(draft,m,0,2,false,undefined,events);
          }
        }else if(effect.mode==='CATHEDRAL_SEARCH'){
          const id='dec11-white-028',index=player.deck.findIndex(c=>c.cardId===id);
          if(index>=0){
            const c=player.deck.splice(index,1)[0];c.coloredManaDiscount={...c.coloredManaDiscount,WHITE:(c.coloredManaDiscount?.WHITE??0)+2};
            player.hand.push(c);player.hiddenZoneEpoch=(player.hiddenZoneEpoch??0)+1;
            events.push({id:allocEventId(draft),type:'CARD_DRAWN',playerId:sourcePlayerId,cardId:id,instanceId:c.instanceId,handCount:player.hand.length,deckRemaining:player.deck.length});
          }else{
            player.deck.push({cardId:id,instanceId:allocInstanceId(draft)});
            const shuffled=shuffleWithRng(player.deck,draft.rngState);player.deck=shuffled.items;draft.rngState=shuffled.nextState;player.hiddenZoneEpoch=(player.hiddenZoneEpoch??0)+1;
          }
        }else if(effect.mode==='FIELD_HEAL'){
          const field=player.field&&findCardDef(player.field.cardId);
          const amount=field?.colors.length===1&&field.colors[0]==='WHITE'?5:3;
          for(const m of getBoardMinions(player))if(m.health>0)healTarget(draft,sourcePlayerId,cardDef.id,{kind:'MINION',instanceId:m.instanceId},amount,events);
        }
        break;
      }
      case 'WHITE_TREAT_BURN': {
        const s = target?.kind === 'HERO' ? draft.players[target.playerId].hero.statuses
          : target ? findMinionOnBoard(draft,target.instanceId)?.minion.statuses : undefined;
        if (!target || !s || s.burn<=0) break;
        const stacks=s.burn;
        resolveEffects(draft,sourcePlayerId,cardDef,sourceInstanceId,target,events,0,[{type:'REMOVE_CREATURE_STATUS',status:'burn',amount:'ALL',allowHero:true}]);
        healTarget(draft,sourcePlayerId,cardDef.id,target,stacks*3,events);
        break;
      }
      case 'WHITE_UPGRADE_LIGHT':
        player.whiteResourceHealBonus=(player.whiteResourceHealBonus??0)+effect.amount;
        break;
      case 'WHITE_ALTARS': {
        const altars=[{slot:0,id:'dec11-white-022'},{slot:3,id:'dec11-white-021'},{slot:6,id:'dec11-white-023'}];
        let placed=0;
        for (const {slot,id} of altars) {
          const d=findCardDef(id);
          if (!d || !isBoardSlotAvailable(player,slot)) continue;
          placeMinionInSlot(draft,sourcePlayerId,d,allocInstanceId(draft),slot,undefined,events);
          placed++;
        }
        if (placed===3) resolveEffects(draft,sourcePlayerId,cardDef,sourceInstanceId,undefined,events,0,[{type:'HEAL_ALL_FRIENDLY_CREATURES',amount:5}]);
        break;
      }
      case 'WHITE_SLOT_ZONE': {
        if (selectedSlot === undefined || selectedSlot < 0 || selectedSlot >= MAX_CREATURE_SLOTS) break;
        const side=effect.zone==='DAYLIGHT' && selectedSide ? selectedSide : sourcePlayerId;
        setWhiteZone(draft,side,selectedSlot,effect.zone,sourcePlayerId,cardDef.id,draft.turnNumber+(effect.zone==='HEAL'?6:2));
        if(effect.zone==='BOUNDARY') {
          draft.pendingBoardKeepChoice={playerId:opponentId,casterId:sourcePlayerId,sourceInstanceId,casterCardId:cardDef.id,
            outcome:'WHITE_BOUNDARY_SLOT',limit:1,opponentMustMaximize:true,casterKept:[]};
          draft.clock.turnRemainingMs=TURN_GUIDELINE_MS;
          syncActiveClockPlayer(draft);
        }
        break;
      }
      case 'WHITE_REFLECTION':
        player.whiteReflectionThroughTurn=draft.turnNumber;
        break;
      case 'WHITE_INFRIMARY':
        player.whiteInfirmaryOwnerEnds=3;
        break;
      case 'WHITE_COVENANT':
        draft.whiteCovenants=[...(draft.whiteCovenants??[]),{caster:sourcePlayerId,cardId:cardDef.id,throughTurn:draft.turnNumber+2}];
        break;
      case 'WHITE_GROUND_FLIERS':
        for(const m of [...getBoardMinions(player),...getBoardMinions(enemy)]) {
          if (getEffectiveCreatureStats(draft,m).keywords.includes('FLYING')) m.whiteGroundedBuffThroughTurn=draft.turnNumber+2;
          m.whiteGroundedThroughTurn=draft.turnNumber+2;
        }
        break;
      case 'WHITE_DESTROY_SOURCE':
        destroyMarked.add(sourceInstanceId);
        break;
      case 'WHITE_RELEASE_DOME': {
        const count=Math.max(0,Math.min(WHITE_DOME_CHARGE_CAP,departedDome??0));
        for(let i=0;i<count;i++) {
          const alive=getBoardMinions(enemy).filter(m=>getEffectiveCreatureStats(draft,m).health>0);
          const index=alive.length ? randomWhiteIndex(draft,alive.length) : -1;
          const to:TargetRef=index<0?{kind:'HERO',playerId:opponentId}:{kind:'MINION',instanceId:alive[index]!.instanceId};
          applyDamage(draft,sourcePlayerId,sourceInstanceId,cardDef.id,to,1,events);
        }
        break;
      }
      case 'WHITE_AURELIA': {
        const m=findMinionOnBoard(draft,sourceInstanceId)?.minion;
        if (!m || !Number.isInteger(xValue) || xValue<1 || xValue>7) break;
        const previous=m.whiteAureliaMask??0;
        const next=previous ^ xValue;
        // Preserve accumulated damage; removing +6 Max HP can be lethal.
        const hpDelta=((next&1)?6:0)-((previous&1)?6:0);
        m.health+=hpDelta;
        m.maxHealth+=hpDelta;
        m.attack+=hpDelta;
        m.whiteAureliaMask=next;
        break;
      }
      case 'WHITE_BUTTERFLY_HEAL': {
        const before=player.graveyard,spent=before.filter(c=>c.cardId==='dec11-white-064');
        if(!spent.length) break;
        player.graveyard=before.filter(c=>c.cardId!=='dec11-white-064');
        for(const card of spent)recordPermanentExile(draft,sourcePlayerId,card);
        events.push({id:allocEventId(draft),type:'GRAVEYARD_UPDATED',playerId:sourcePlayerId,count:player.graveyard.length,removedCardIds:spent.map(c=>c.cardId)});
        for(let i=0;i<spent.length;i++) {
          const wounded=getBoardMinions(player).filter(m=>!m.diveState && m.health>0 && m.health<m.maxHealth);
          const index=wounded.length?randomWhiteIndex(draft,wounded.length):-1;
          const to:TargetRef=index<0?{kind:'HERO',playerId:sourcePlayerId}:{kind:'MINION',instanceId:wounded[index]!.instanceId};
          healTarget(draft,sourcePlayerId,cardDef.id,to,2,events);
        }
        break;
      }
      case 'WHITE_BOTTOM_GENERATED': {
        if (!findCardDef(effect.cardId)) break;
        for (let i=0;i<effect.count;i++) player.deck.push({cardId:effect.cardId,instanceId:allocInstanceId(draft)});
        player.hiddenZoneEpoch=(player.hiddenZoneEpoch??0)+1;
        break;
      }
      case 'WHITE_HEAL_ENEMY_HERO':
        healTarget(draft,sourcePlayerId,cardDef.id,{kind:'HERO',playerId:opponentId},effect.amount,events);
        break;
      case 'WHITE_GRANT_KEYWORD': {
        const m=target?.kind==='MINION'?findMinionOnBoard(draft,target.instanceId)?.minion:undefined;
        if (m && !m.keywords.includes(effect.keyword)) m.keywords=[...m.keywords,effect.keyword];
        break;
      }
      case 'WHITE_BOTTOM_CREATURE_HEAL': {
        const m=target?.kind==='MINION'?findMinionOnBoard(draft,target.instanceId)?.minion:undefined;
        const def=m && findCardDef(m.cardId);
        if (!m || m.ownerId!==sourcePlayerId || !def?.collectible || !(def.manaCost.colored.WHITE??0) || def.rarity==='LEGENDARY') break;
        resolveEffects(draft,sourcePlayerId,cardDef,sourceInstanceId,target,events,0,[{type:'PUT_CREATURE_UNDER_DECK'}]);
        healTarget(draft,sourcePlayerId,cardDef.id,{kind:'HERO',playerId:sourcePlayerId},def.cost,events);
        break;
      }
      case 'WHITE_OATH_WARD': {
        const m=target?.kind==='MINION'?findMinionOnBoard(draft,target.instanceId)?.minion:undefined;
        if (!m || m.ownerId!==sourcePlayerId) break;
        m.whiteWard={throughTurn:draft.turnNumber+(draft.activePlayer===sourcePlayerId?2:1)};
        break;
      }
      case 'WHITE_RESTORE_CREATURE': {
        if (target?.kind!=='MINION') break;
        const m=findMinionOnBoard(draft,target.instanceId)?.minion;
        if (!m || m.ownerId!==sourcePlayerId) break;
        resolveEffects(draft,sourcePlayerId,cardDef,sourceInstanceId,target,events,0,WHITE_STATUS_CLEANSE.map(status=>({type:'REMOVE_CREATURE_STATUS',status,amount:'ALL'})));
        healTarget(draft,sourcePlayerId,cardDef.id,target,Math.max(0,m.maxHealth-m.health),events);
        break;
      }
      case 'GRAY_TIME_WAVE':timeAct(draft,sourcePlayerId,cardDef,sourceInstanceId,events,effect.action,xValue);break;
      case 'RED_EMBER':
        resolveEmber(draft,sourcePlayerId,cardDef,sourceInstanceId,target,events,effect.action,xValue,selectedSlot);
        break;
      case 'EDEN_COOK_FUEL': {
        if(target?.kind!=='MINION')break;
        const selected=findMinionOnBoard(draft,target.instanceId);
        if(selected?.ownerId===sourcePlayerId&&isTofu(selected.minion.cardId))exileCreature(draft,target.instanceId,events);
        break;
      }
      case 'WHITE_EDEN':
        resolveEdenEffect(draft,sourcePlayerId,cardDef,sourceInstanceId,target,events,effect.action);
        break;
      case 'WHITE_DISCOUNT_LEGENDARIES':
        if (player.hero.hp >= 15) break;
        for (const inHand of player.hand) {
          const def=findCardDef(inHand.cardId);
          if (def?.rarity!=='LEGENDARY') continue;
          const pips=Object.entries(def.manaCost.colored) as [ManaColor,number][];
          const eligible=pips.filter(([c,cost])=>Math.max(0,cost-(inHand.coloredManaDiscount?.[c]??0))>1);
          if (!eligible.length) continue;
          const {value,nextState}=nextInt(draft.rngState,eligible.length);
          draft.rngState=nextState;
          const [c,cost]=eligible[value]!;
          const old=inHand.coloredManaDiscount?.[c]??0;
          inHand.coloredManaDiscount={...inHand.coloredManaDiscount,[c]:old+Math.floor((cost-old)/2)};
        }
        break;
      case 'WHITE_SEVEN_BELLS': {
        const rank={LEGENDARY:4,EPIC:3,RARE:2,COMMON:1} as const;
        for (const [owner,side] of [[sourcePlayerId,player],[opponentId,enemy]] as const) {
          for (const m of getBoardMinions(side)) {
            const rarity=findCardDef(m.cardId)?.rarity??'COMMON';
            const amount=owner===sourcePlayerId?Math.max(1,Math.floor(rank[rarity]/2)):rank[rarity];
            m.timedAttackReductions=[...(m.timedAttackReductions??[]),{amount,throughTurn:draft.turnNumber+3}];
          }
        }
        break;
      }
      case 'ERESA_DAY_AURA': {
        const from=findMinionOnBoard(draft,sourceInstanceId)?.minion;
        if(!from || from.cardId!==ERESA_DAY || draft.timeOfDay!=='DAY' || draft.activePlayer!==sourcePlayerId) break;
        const priorHp=enemy.hero.hp;
        const amount=applyDamage(draft,sourcePlayerId,sourceInstanceId,cardDef.id,{kind:'HERO',playerId:opponentId},4,events,{piercing:true});
        healTarget(draft,sourcePlayerId,cardDef.id,{kind:'HERO',playerId:sourcePlayerId},Math.max(0,Math.min(priorHp,amount)),events);
        if(enemy.hero.hp<=0)break;
        const allies=getBoardMinions(player).filter(m=>getEffectiveCreatureStats(draft,m).health>0);
        if(allies.length===1) buffCreature(draft,allies[0]!,0,4,false,undefined,events);
        else if(allies.length>1 && !draft.pendingBoardKeepChoice){
          draft.pendingBoardKeepChoice={casterId:sourcePlayerId,playerId:sourcePlayerId,sourceInstanceId,
            casterCardId:cardDef.id,outcome:'ERESA_HP_BUFF',limit:1,casterMustMaximize:true,
            eligibleInstanceIds:allies.map(m=>m.instanceId)};
          draft.clock.turnRemainingMs=TURN_GUIDELINE_MS;
          syncActiveClockPlayer(draft);
        }
        break;
      }
      case 'WHITE_COUNCIL_PULSE': {
        const allied=getBoardMinions(player), all=[...allied,...getBoardMinions(enemy)];
        for (const m of all) applyDamage(draft,sourcePlayerId,sourceInstanceId,cardDef.id,{kind:'MINION',instanceId:m.instanceId},effect.amount,events);
        for (const m of allied) if (getEffectiveCreatureStats(draft,m).health>0)
          healTarget(draft,sourcePlayerId,cardDef.id,{kind:'MINION',instanceId:m.instanceId},effect.amount,events);
        break;
      }
      case 'WHITE_HEAL_FROM_DECEASED_ATK':
        healTarget(draft,sourcePlayerId,cardDef.id,{kind:'HERO',playerId:sourcePlayerId},departedAttack??0,events);
        break;
      case 'WHITE_DRAW_MONO': {
        const index=player.deck.findIndex(card=>{
          const d=findCardDef(card.cardId);
          return !!d && d.colors.length===1 && d.colors[0]==='WHITE' && d.cost<=effect.maxCost;
        });
        if (index>=0) drawCards(draft,sourcePlayerId,1,events,index);
        break;
      }
      case 'MODIFY_COLOR_MAX_MANA': {
        const color = effect.color;
        const oldMax = player.maxManaPool[color];
        const oldTapped = player.tappedLands[color];
        const nextMax = Math.max(0, Math.min(manaCapFor(player,color), oldMax + effect.amount));
        if (nextMax < oldMax) {
          const beforeUntapped = Math.max(0,oldMax-oldTapped);
          const nextTapped = Math.min(oldTapped,nextMax);
          const removedUntapped = beforeUntapped - (nextMax-nextTapped);
          player.manaPool[color] = Math.max(0,player.manaPool[color]-removedUntapped);
          player.tappedLands[color] = nextTapped;
        }
        player.maxManaPool[color] = nextMax;
        if(cardDef.id==='dec13-midas-048'&&color==='YELLOW')events.push({id:allocEventId(draft),type:'KING_MANA_RESOLVED',playerId:sourcePlayerId,cardId:cardDef.id,mode:'max',amount:Math.max(0,nextMax-oldMax)});
        if (effect.refillGain && nextMax > oldMax) player.manaPool[color] += nextMax - oldMax;
        emitManaUpdated(draft, sourcePlayerId, events);
        break;
      }
      case 'REMOVE_ENEMY_KEYWORD_THIS_TURN':
        for (const minion of getBoardMinions(enemy)) {
          minion.timedKeywords = [...(minion.timedKeywords ?? []), { throughTurn:draft.turnNumber, keyword:effect.keyword, operation:'REMOVE' }];
        }
        break;
      case 'BUFF_FRIENDLY_BLOCKERS_THIS_TURN': {
        const blockers = draft.combat?.defendingPlayer === sourcePlayerId
          ? new Set(Object.values(draft.combat.blockers).flat()) : new Set<string>();
        for (const minion of getBoardMinions(player)) if (blockers.has(minion.instanceId)) {
          buffCreature(draft,minion,0,effect.health,true,undefined,events);
        }
        break;
      }
      case 'BUFF_SOURCE': {
        const minion = findMinionOnBoard(draft,sourceInstanceId)?.minion;
        if (minion) buffCreature(draft,minion,effect.attack,effect.health,false,undefined,events);
        break;
      }
      case 'SCHEDULE_TURN_EFFECTS':
        if (effect.replaceSameCard) player.scheduledBlueEffects = player.scheduledBlueEffects?.filter(entry => entry.cardId !== cardDef.id);
        (player.scheduledBlueEffects ??= []).push({
          turns:effect.turns, cardId:cardDef.id, sourceInstanceId, effects:[...effect.effects],
          ...(effect.repeatOnOwnerTurns && {ownerOnly:true}),
          ...(effect.onceOn && {
            dueTurn: draft.turnNumber + effect.turns, ownerOnly: effect.onceOn === 'NEXT_OWNER_TURN',
          }),
        });
        break;
      case 'GBR_BLUE':
        resolveGbrBlue(draft,sourcePlayerId,cardDef,sourceInstanceId,events,effect.mode,xValue);break;
      case 'SCHOOL_BLADE': {
        const found=target?.kind==='MINION'?findMinionOnBoard(draft,target.instanceId):undefined;
        if(found?.ownerId!==sourcePlayerId)break;
        if(effect.mode!=='ICE')found.minion.schoolBladeWater=true;
        if(effect.mode!=='WATER')found.minion.schoolBladeIce=true;
        break;
      }
      case 'GREEN_V2':
        resolveGreenV2(draft,sourcePlayerId,cardDef,sourceInstanceId,target,effect,events);
        break;
      case 'GRANT_PREDATOR':
        for(const m of getBoardMinions(player)){
          if(m.predatorFrenzy)continue;
          if(!m.keywords.includes('PREDATOR'))m.keywords.push('PREDATOR');
          m.predatorFrenzy='READY';
        }
        break;
      case 'FORCE_PREDATOR':
        triggerPredators(draft,sourcePlayerId,events,true);
        break;
      case 'WATER_RATION_DRINK':
        break; // An instance with stored water resolves HEAL_HERO via its effective card definition.
      case 'WATER_RATION': {
        const n=Math.floor(Math.min(20,xValue)/2);
        if(n)(player.waterRations??=[]).push({turns:n,heal:n});
        else player.hand.push({cardId:'ccr-blue-058',instanceId:allocInstanceId(draft),createdToken:true,reservedWaterHeal:0});
        break;
      }
      case 'SPORE_CAST': {
        const creatures=effect.mode==='BLOOM'?[...getBoardMinions(player),...getBoardMinions(enemy)]:getBoardMinions(enemy);
        for(const m of creatures){
          const ref={kind:'MINION' as const,instanceId:m.instanceId};
          const wasMarked=(m.statuses.spore??0)>0;
          if(!wasMarked){
            delete m.sporeHeartOwners;delete m.sporeBloomOwners;
            applyStatus(draft,sourcePlayerId,ref,'spore',1,events);
          }
          if(effect.mode==='WITHER')buffCreature(draft,m,effect.enhanced?-4:-2,effect.enhanced?-2:0,true,undefined,events);
          if(effect.mode==='HEART')m.sporeHeartOwners=[...new Set([...(m.sporeHeartOwners??[]),sourcePlayerId])];
          if(effect.mode==='BLOOM'){
            m.sporeBloomOwners=[...new Set([...(m.sporeBloomOwners??[]),sourcePlayerId])];
            if(effect.enhanced)applyStatus(draft,sourcePlayerId,ref,'bleeding',2,events,undefined,undefined,{damagePerStack:2});
          }
        }
        if(effect.mode==='HEART'&&effect.enhanced){
          const colors=MANA_COLOR_ORDER.filter(c=>c!=='GREEN');
          const roll=nextInt(draft.rngState,colors.length);draft.rngState=roll.nextState;
          gainResource(draft,sourcePlayerId,colors[roll.value],2,cardDef.id,events);
        }
        break;
      }
      case 'INFECTION_EXILE': {
        if(greenGraveCreatures(draft,sourcePlayerId).length<8)break;
        draft.pendingBoardKeepChoice={casterId:sourcePlayerId,playerId:sourcePlayerId,sourceInstanceId,
          outcome:'INFECTION_GRAVE',limit:8,casterMustMaximize:true,casterCardId:cardDef.id};
        syncActiveClockPlayer(draft);
        break;
      }
      case 'OCEAN_DIVE_CHOICE':
        offerGrayModeChoice(draft,sourcePlayerId,cardDef.id,sourceInstanceId,events);
        break;
      case 'SEABED_MILL': {
        const picked=pickSeabedMill(draft,player.deck);
        const ids=new Set(picked.map(c=>c.instanceId));
        player.deck=player.deck.filter(c=>!ids.has(c.instanceId));
        for(const card of picked)addCardToGraveyard(draft,sourcePlayerId,card,events,false);
        break;
      }
      case 'RAINSTORM_TICK':
        for(const m of [...getBoardMinions(player),...getBoardMinions(enemy)]){
          const ref={kind:'MINION' as const,instanceId:m.instanceId};
          const removed=m.statuses.burn;
          if(removed){
            setBurnStacks(m.statuses,[],m.ownerId);
            events.push({id:allocEventId(draft),type:'STATUS_REMOVED',sourcePlayerId,target:ref,status:'burn',amount:removed,totalStacks:0});
          }
          applyStatus(draft,sourcePlayerId,ref,'wet',1,events);
        }
        break;
      case 'REVERSE_RAIN_TICK': {
        let removed = 0;
        for (const creature of getBoardMinions(player)) {
          if (!creature.statuses.wet) continue;
          resolveEffects(draft,sourcePlayerId,cardDef,sourceInstanceId,{kind:'MINION',instanceId:creature.instanceId},events,0,
            [{type:'REMOVE_CREATURE_STATUS',status:'wet',amount:1}]);
          removed++;
        }
        for (const card of player.hand) {
          const def = findCardDef(card.cardId);
          if (def?.color !== 'BLUE') continue;
          const max = def.manaCost.colored.BLUE ?? 0;
          const next = (card.temporaryBlueManaDiscount ?? 0) + 1;
          if (max > 0) card.temporaryBlueManaDiscount = Math.min(max,next);
        }
        break;
      }
      case 'ARCANE_ARCHMAGE_TIDE': {
        const source=findMinionOnBoard(draft,sourceInstanceId)?.minion;
        if(!source)break;
        if(draft.timeOfDay==='NIGHT')source.gbrBlueBank=Math.min(100,(source.gbrBlueBank??0)+18);
        else if((source.gbrBlueBank??0)>=12){
          source.gbrBlueBank=(source.gbrBlueBank??0)-12;
          const n=Math.min(12, player.tappedLands.BLUE, Math.max(0,player.maxManaPool.BLUE-player.manaPool.BLUE));
          player.tappedLands.BLUE-=n;player.manaPool.BLUE+=n;emitManaUpdated(draft,sourcePlayerId,events);
        }
        break;
      }
      case 'STORE_BLUE_MANA':
        // The reducer keeps the same instance in hand after this first cast.
        break;
      case 'REFRESH_BLUE_MANA': {
        const n = Math.min(effect.amount, Math.max(0,player.maxManaPool.BLUE-player.manaPool.BLUE));
        player.manaPool.BLUE += n;
        if (n) player.flaskBlueThisTurn = (player.flaskBlueThisTurn ?? 0) + n;
        emitManaUpdated(draft,sourcePlayerId,events);
        break;
      }
      case 'MANA_SLINGSHOT': {
        const max = Math.min(7,xValue,player.maxManaPool.BLUE);
        player.maxManaPool.BLUE -= max;
        const beforeClamp = player.manaPool.BLUE;
        player.manaPool.BLUE = Math.min(beforeClamp,player.maxManaPool.BLUE);
        if (player.flaskBlueThisTurn) {
          player.flaskBlueThisTurn = Math.max(0, player.flaskBlueThisTurn - (beforeClamp - player.manaPool.BLUE));
        }
        player.tappedLands.BLUE = Math.min(player.tappedLands.BLUE,player.maxManaPool.BLUE-player.manaPool.BLUE);
        emitManaUpdated(draft,sourcePlayerId,events);
        for (let i=0;i<max;i++) {
          const targets = getBoardMinions(enemy).filter(m=>getEffectiveCreatureStats(draft,m).health>0);
          if (!targets.length) break;
          const {value:index,nextState} = nextInt(draft.rngState,targets.length);
          draft.rngState = nextState;
          applyDamage(draft,sourcePlayerId,sourceInstanceId,cardDef.id,{kind:'MINION',instanceId:targets[index]!.instanceId},1,events);
        }
        break;
      }
      case 'RESTORE_EXILE_TIMELINE':
        restoreExileTimeline(draft,events);
        break;
      case 'GREAT_TIME_CHAOS':
        resolveGreatTimeChaos(draft,events);
        break;
      case 'ARCANE_SPHERE_DAMAGE':
        for (const m of [...getBoardMinions(player), ...getBoardMinions(enemy)]) {
          const damage = Math.floor(xValue/2);
          if (damage) applyDamage(draft,sourcePlayerId,sourceInstanceId,cardDef.id,{kind:'MINION',instanceId:m.instanceId},damage,events);
        }
        break;
      case 'RANDOM_GENERATED_CARD': {
        if (!effect.cardIds.length) break;
        const {value:index,nextState} = nextInt(draft.rngState,effect.cardIds.length);
        draft.rngState = nextState;
        const cardId = effect.cardIds[index];
        if (cardId) resolveEffects(draft,sourcePlayerId,cardDef,sourceInstanceId,undefined,events,0,[{type:'ADD_GENERATED_CARD_TO_HAND',cardId}]);
        break;
      }
      case 'LEVIATHAN_PICK_PAIR': {
        if(!Number.isInteger(xValue)||xValue<1||xValue>15)break;
        for(const [i,id] of LEVIATHAN_PIECES.entries()) if(xValue&(1<<i)){
          player.hand.push({instanceId:allocInstanceId(draft),cardId:id});
          player.hand=combineLeviathanHand(player.hand,()=>allocInstanceId(draft));
        }
        break;
      }
      case 'LEVIATHAN_FREEZE_SLOTS':
        for(const slot of effect.slots){
          const m=enemy.board[slot];
          if(m)applyStatus(draft,sourcePlayerId,{kind:'MINION',instanceId:m.instanceId},'freeze',1,events);
        }
        break;
      case 'LEVIATHAN_DANCE': {
        for(const m of getBoardMinions(enemy)){
          const ref={kind:'MINION' as const,instanceId:m.instanceId};
          applyStatus(draft,sourcePlayerId,ref,'wet',3,events);
          const from=events.length;
          applyStatus(draft,sourcePlayerId,ref,'freeze',1,events);
          if(!events.slice(from).some(ev=>ev.type==='STATUS_APPLIED'&&ev.status==='freeze'))continue;
          const wet=m.statuses.wet;
          resolveEffects(draft,sourcePlayerId,cardDef,sourceInstanceId,ref,events,0,[{type:'REMOVE_CREATURE_STATUS',status:'wet',amount:'ALL'}]);
          applyDamage(draft,sourcePlayerId,sourceInstanceId,cardDef.id,ref,2*wet,events);
          if(findMinionOnBoard(draft,m.instanceId)&&getEffectiveCreatureStats(draft,m).health>0)
            resolveEffects(draft,sourcePlayerId,cardDef,sourceInstanceId,ref,events,0,[{type:'REMOVE_CREATURE_STATUS',status:'freeze',amount:'ALL'}]);
        }
        break;
      }
      case 'LEVIATHAN_TAIL': {
        const refs=[{target:{kind:'HERO',playerId:opponentId} as TargetRef,amount:enemy.hero.statuses.wet},
          ...getBoardMinions(enemy).map(m=>({target:{kind:'MINION',instanceId:m.instanceId} as TargetRef,amount:m.statuses.wet}))];
        for(const {target,amount} of refs)if(amount>0){
          resolveEffects(draft,sourcePlayerId,cardDef,sourceInstanceId,target,events,0,[{type:'REMOVE_CREATURE_STATUS',status:'wet',amount:'ALL',allowHero:true}]);
          applyDamage(draft,sourcePlayerId,sourceInstanceId,cardDef.id,target,2*amount,events);
        }
        break;
      }
      case 'COLLAPSE_ENEMY_WET_FREEZE':
        for (const m of getBoardMinions(enemy)) {
          const ref = {kind:'MINION',instanceId:m.instanceId} as const;
          const amount = m.statuses.wet + m.statuses.freeze;
          resolveEffects(draft,sourcePlayerId,cardDef,sourceInstanceId,ref,events,0,
            [{type:'REMOVE_CREATURE_STATUS',status:'wet',amount:'ALL'},{type:'REMOVE_CREATURE_STATUS',status:'freeze',amount:'ALL'}]);
          if (amount) applyDamage(draft,sourcePlayerId,sourceInstanceId,cardDef.id,ref,amount,events);
        }
        break;
      case 'RANDOM_GRAVE_RESOURCE': {
        if (!effect.colors.length) break;
        const {value:index,nextState} = nextInt(draft.rngState,effect.colors.length);
        draft.rngState = nextState;
        const color = effect.colors[index];
        if (color) resolveEffects(draft,sourcePlayerId,cardDef,sourceInstanceId,undefined,events,0,[{type:'GAIN_GRAVEYARD_RESOURCE',color,amount:effect.amount}]);
        break;
      }
      case 'WET_OR_DAMAGE': {
        if (target?.kind !== 'MINION') break;
        const m = findMinionOnBoard(draft,target.instanceId)?.minion;
        if (m?.statuses.wet) applyDamage(draft,sourcePlayerId,sourceInstanceId,cardDef.id,target,1,events);
        else if (m) applyStatus(draft,sourcePlayerId,target,'wet',1,events);
        break;
      }
      case 'SEASONAL_FRUIT': {
        const target = {kind:'HERO',playerId:sourcePlayerId} as const;
        if (effect.stage === 2) healTarget(draft,sourcePlayerId,cardDef.id,target,4,events);
        else if (effect.stage === 3) emberLoseHP(draft,sourcePlayerId,4,events);
        else {
          const roll=nextInt(draft.rngState,4);draft.rngState=roll.nextState;
          const amount=(roll.value%2)+1;
          if(roll.value<2) healTarget(draft,sourcePlayerId,cardDef.id,target,amount,events);
          else emberLoseHP(draft,sourcePlayerId,amount,events);
        }
        break;
      }
      case 'CANOPY_THORNS':
      case 'THORNSEED_RAIN': {
        const foes=canopyEnemies(enemy);
        const pairs=foes.flatMap(m=>foes.filter(n=>n.slotIndex===m.slotIndex+1).map(n=>[m,n]));
        const pool=effect.type==='THORNSEED_RAIN' && pairs.length ? pairs : foes.map(m=>[m]);
        if (!pool.length) break;
        const roll=nextInt(draft.rngState,pool.length);draft.rngState=roll.nextState;
        for (const m of pool[roll.value]!) {
          const target={kind:'MINION',instanceId:m.instanceId} as const;
          applyStatus(draft,sourcePlayerId,target,'bleeding',1,events);
          if(effect.type==='CANOPY_THORNS'){
            const spore=nextInt(draft.rngState,100);draft.rngState=spore.nextState;
            if(spore.value<10 && m.health>0) applyStatus(draft,sourcePlayerId,target,'spore',1,events);
          }
        }
        break;
      }
      case 'RANDOM_HEAL_HERO': {
        const {value:index,nextState} = nextInt(draft.rngState,effect.maximum-effect.minimum+1);
        draft.rngState = nextState;
        healTarget(draft,sourcePlayerId,cardDef.id,{kind:'HERO',playerId:sourcePlayerId},effect.minimum+index,events);
        break;
      }
      case 'DRAW_ONE_PER_CARD_TYPE':
        for (const type of effect.cardTypes) {
          const index = player.deck.findIndex(c => findCardDef(c.cardId)?.type === type);
          if (index >= 0) {
            player.hiddenZoneEpoch = (player.hiddenZoneEpoch ?? 0) + 1;
            drawCards(draft,sourcePlayerId,1,events,index);
          }
        }
        break;
      case 'GAIN_X_GRAVE_RESOURCE':
        resolveEffects(draft,sourcePlayerId,cardDef,sourceInstanceId,undefined,events,0,[{type:'GAIN_GRAVEYARD_RESOURCE',color:effect.color,amount:xValue}]);
        break;
      case 'UPGRADE_FERTILIZER_FOR_MATCH': {
        player.fertilizerUpgradedForMatch = true;
        break;
      }
      case 'HYDRA_QUEEN_SACRIFICE': {
        if (target?.kind!=='MINION') break;
        const sacrificed=findMinionOnBoard(draft,target.instanceId);
        const sacrificedDef=sacrificed&&findCardDef(sacrificed.minion.cardId);
        if (!sacrificed||sacrificed.ownerId!==sourcePlayerId||!sacrificedDef||
          hasHydraName(sacrificedDef)) break;
        const stats=getEffectiveCreatureStats(draft,sacrificed.minion);
        resolveDeaths(draft,events,new Set([target.instanceId]));
        const landing=chooseFreeBoardSlot(player,sacrificed.index);
        if (landing===undefined) break;
        const guard=getCardDef(HYDRA_ROYAL_GUARD), id=allocInstanceId(draft);
        placeMinionInSlot(draft,sourcePlayerId,{...guard,attack:Math.max(0,stats.attack),health:Math.max(1,stats.health)},id,landing,{isToken:true},events);
        events.push({id:allocEventId(draft),cardId:guard.id,type:'BATTLECRY_TRIGGERED',sourceInstanceId:id,playerId:sourcePlayerId});
        for(const marked of resolveEffects(draft,sourcePlayerId,guard,id,undefined,events)) destroyMarked.add(marked);
        break;
      }
      case 'UPGRADE_FLAME_FOR_MATCH': {
        player.flameUpgradedForMatch = true;
        break;
      }

      case 'GRANT_FRONT_DAMAGE_FINAL': {
        const ally = target?.kind === 'MINION' ? findMinionOnBoard(draft,target.instanceId)?.minion : undefined;
        if (ally?.ownerId === sourcePlayerId) ally.grantedFrontDamageFinal = (ally.grantedFrontDamageFinal ?? 0) + effect.amount;
        break;
      }
      case 'REMOVE_ENEMY_RESOURCE': {
        const lost = Math.min(enemy.resources[effect.color], effect.amount);
        if (lost <= 0) break;
        enemy.resources[effect.color] -= lost;
        events.push({id:allocEventId(draft),type:'RESOURCE_USED',playerId:opponentId,color:effect.color,
          costPaid:lost,remaining:enemy.resources[effect.color],usesThisTurn:enemy.resourceUsesThisTurn[effect.color],removedByOpponent:true});
        if (effect.flamePer) resolveEffects(draft,sourcePlayerId,cardDef,sourceInstanceId,undefined,events,0,
          [{type:'GAIN_GRAVEYARD_RESOURCE',color:'RED',amount:Math.floor(lost/effect.flamePer)}]);
        break;
      }
      case 'EXILE_HASTE_FROM_GRAVEYARD': {
        const picks = player.graveyard.filter(entry=>{
          const def=findCardDef(entry.cardId);
          return def?.type==='CREATURE' && def.keywords.includes('HASTE');
        }).slice(0,effect.count);
        if(picks.length!==effect.count) break;
        const ids=new Set(picks.map(x=>x.instanceId));
        player.graveyard=player.graveyard.filter(x=>!ids.has(x.instanceId));
        for (const card of picks) recordPermanentExile(draft,sourcePlayerId,card);
        events.push({id:allocEventId(draft),type:'GRAVEYARD_UPDATED',playerId:sourcePlayerId,count:player.graveyard.length,removedCardIds:picks.map(x=>x.cardId)});
        drawCards(draft,sourcePlayerId,effect.draw,events);
        break;
      }
      case 'BURN_OWN_GRAVEYARD': {
        const removed = player.graveyard.splice(0);
        if (removed.length) {
          for(const card of removed) recordPermanentExile(draft,sourcePlayerId,card);
          events.push({ id: allocEventId(draft), type: 'GRAVEYARD_UPDATED', playerId: sourcePlayerId,
            count: 0, removedCardIds: removed.map(({ cardId }) => cardId) });
          gainResource(draft, sourcePlayerId, 'RED', removed.length, cardDef.id, events);
        }
        break;
      }
      case 'SCHEDULE_METEOR': {
        (player.pendingMeteors ??= []).push({ dueTurn: draft.turnNumber + effect.turns,
          amount: effect.amount, cardId: cardDef.id, sourceInstanceId });
        break;
      }
      case 'RANDOM_ENEMY_CHARACTER_DAMAGE':
      case 'RANDOM_SPLIT_DAMAGE_BOTH_SIDES': {
        for(let i=0;i<effect.count;i++){
          const choices:TargetRef[]=[];
          const sides: PlayerId[] = effect.type === 'RANDOM_ENEMY_CHARACTER_DAMAGE' ? [getOpponentId(sourcePlayerId)] : ['player', 'ai'];
          for (const side of sides) {
            if(draft.players[side].hero.hp>0) choices.push({kind:'HERO',playerId:side});
            for(const m of getBoardMinions(draft.players[side])){
              if(m.health>0 && getEffectiveCreatureStats(draft,m).health>0)
                choices.push({kind:'MINION',instanceId:m.instanceId});
            }
          }
          if(!choices.length) break;
          const draw=nextInt(draft.rngState,choices.length);draft.rngState=draw.nextState;
          applyDamage(draft,sourcePlayerId,sourceInstanceId,cardDef.id,choices[draw.value],effect.type === 'RANDOM_ENEMY_CHARACTER_DAMAGE' ? effect.amount : 1,events);
          // Each independent hit is a resolution boundary: death summons may
          // enter the target pool before the next roll, not after the whole volley.
          resolveDeaths(draft,events);
        }
        break;
      }
      case 'RANDOM_ENEMY_CREATURE_STATUS': {
        const choices=getBoardMinions(enemy).filter(m=>m.health>0 && getEffectiveCreatureStats(draft,m).health>0);
        if(!choices.length) break;
        const draw=nextInt(draft.rngState,choices.length);draft.rngState=draw.nextState;
        applyStatus(draft,sourcePlayerId,{kind:'MINION',instanceId:choices[draw.value].instanceId},effect.status,effect.amount,events);
        break;
      }
      case 'DAMAGE': {
        if (target) {
          const spill = effect.adjacentIfStatus;
          const struck = spill && target.kind === 'MINION' ? findMinionOnBoard(draft,target.instanceId) : undefined;
          const neighbors = struck && spill && struck.minion.statuses[spill.status] > 0
            ? getBoardMinions(draft.players[struck.ownerId]).filter(m=>Math.abs(m.slotIndex-struck.index)===1)
            : [];
          const conditionalBonus = effect.bonusIfTargetStatus;
          const targetStatuses = conditionalBonus
            ? target.kind === 'HERO'
              ? draft.players[target.playerId].hero.statuses
              : findMinionOnBoard(draft, target.instanceId)?.minion.statuses
            : undefined;
          const bonus = conditionalBonus && (targetStatuses?.[conditionalBonus.status] ?? 0) > 0
            ? conditionalBonus.amount
            : 0;
          applyDamage(
            draft,
            sourcePlayerId,
            sourceInstanceId,
            cardDef.id,
            target,
            effect.amount + bonus,
            events,
          );
          if (spill) {
            for (const neighbor of neighbors) {
              applyDamage(draft,sourcePlayerId,sourceInstanceId,cardDef.id,
                {kind:'MINION',instanceId:neighbor.instanceId},spill.amount,events);
            }
          }
        }
        break;
      }

      case 'BATCH_TWENTY_TWO': {
        openBatchTwentyTwoChoice(draft,sourcePlayerId,cardDef.id,sourceInstanceId,target);
        break;
      }
      case 'EVANGELINE': {
        resolveEvangelineEffect(draft,sourcePlayerId,effect.action,events);
        break;
      }
      case 'GRANT_PERMANENT_BLEED_BUFF': {
        const m=target?.kind==='MINION'?findMinionOnBoard(draft,target.instanceId)?.minion:undefined;
        if(m?.ownerId===sourcePlayerId && findCardDef(m.cardId)?.name.includes('คฤหาสน์แวมไพร์')){
          buffCreature(draft,m,effect.attack,effect.health,false,undefined,events);
          if(!m.keywords.includes('INFLICT_BLEED'))m.keywords.push('INFLICT_BLEED');
        }
        break;
      }
      case 'SCHEDULE_BLOOD_RAIN': {
        (player.purpleBloodRain ??= []).push({sourceInstanceId,damageStartsRemaining:3});
        break;
      }
      case 'HEAL_HERO_PER_GRAVE_COPY': {
        const copies = player.graveyard.filter(c=>c.cardId===cardDef.id && c.instanceId!==sourceInstanceId).length;
        healTarget(draft,sourcePlayerId,cardDef.id,{kind:'HERO',playerId:sourcePlayerId},effect.base + effect.perCopy*copies,events);
        break;
      }
      case 'GAIN_RANDOM_SOURCE_KEYWORD': {
        const source=findMinionOnBoard(draft,sourceInstanceId)?.minion;
        if (!source || source.ownerId!==sourcePlayerId || !effect.keywords.length) break;
        const roll=nextInt(draft.rngState,effect.keywords.length);
        draft.rngState=roll.nextState;
        const keyword=effect.keywords[roll.value];
        if (!source.keywords.includes(keyword)) source.keywords.push(keyword);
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

      case 'BUFF_CENTER_HP': {
        const found=target?.kind === 'MINION' ? findMinionOnBoard(draft,target.instanceId) : undefined;
        if (found?.ownerId===sourcePlayerId)
          buffCreature(draft,found.minion,0,isCenterSlot(found.index)?effect.center:effect.normal,false,undefined,events);
        break;
      }
      case 'HERO_ARMOR_OR_WALL_HP': {
        if (target?.kind==='HERO' && target.playerId===sourcePlayerId)
          gainArmor(draft,sourcePlayerId,target,effect.amount,events);
        else if (target?.kind==='MINION') {
          const found=findMinionOnBoard(draft,target.instanceId);
          if (found?.ownerId===sourcePlayerId && hasKeyword(found.minion,'WALL',draft))
            buffCreature(draft,found.minion,0,effect.amount,false,undefined,events);
        }
        break;
      }
      case 'BUFF_WALL_FORMATION': {
        const walls=getBoardMinions(player).filter(m=>hasKeyword(m,'WALL',draft));
        const slots=new Set(walls.map(m=>m.slotIndex));
        for (const wall of walls) buffCreature(draft,wall,0,
          slots.has(wall.slotIndex-1)||slots.has(wall.slotIndex+1)?effect.adjacent:effect.normal,false,undefined,events);
        break;
      }
      case 'FORBID_COMBAT': {
        const found=target?.kind==='MINION'?findMinionOnBoard(draft,target.instanceId):undefined;
        if (found) found.minion.cannotFightThroughTurn=Math.max(found.minion.cannotFightThroughTurn??0,
          draft.turnNumber+(found.ownerId===draft.activePlayer?0:1));
        break;
      }
      case 'WEAKEN_HIGH_ATTACK_THIS_TURN': {
        for (const minion of getBoardMinions(enemy)) {
          if (getEffectiveCreatureStats(draft,minion).attack<effect.minAttack) continue;
          minion.weakenedThisTurn=draft.turnNumber;
          events.push({id:allocEventId(draft),type:'STATUS_APPLIED',sourcePlayerId,
            target:{kind:'MINION',instanceId:minion.instanceId},status:'weakened',amount:1,
            totalStacks:Math.max(1,minion.statuses.weakened)});
        }
        break;
      }
      case 'RANDOM_GROUNDED_ENEMY_DAMAGE': {
        const targets=getBoardMinions(enemy).filter(m=>!hasKeyword(m,'FLYING',draft));
        if (!targets.length) break;
        const roll=nextInt(draft.rngState,targets.length);draft.rngState=roll.nextState;
        applyDamage(draft,sourcePlayerId,sourceInstanceId,cardDef.id,
          {kind:'MINION',instanceId:targets[roll.value].instanceId},effect.amount,events);
        break;
      }
      case 'DESTROY_WALLS_AND_DAMAGE_PER_TAPPED': {
        const walls=getBoardMinions(player).filter(m=>hasKeyword(m,'WALL',draft));
        const damage=walls.filter(m=>m.tapped).length*effect.damagePerTapped;
        for (const wall of walls) markDestroyedByCard(wall.instanceId);
        if (damage) {
          for (const minion of getBoardMinions(enemy).filter(m=>!hasKeyword(m,'FLYING',draft))) {
            applyDamage(draft,sourcePlayerId,sourceInstanceId,cardDef.id,{kind:'MINION',instanceId:minion.instanceId},damage,events);
          }
        }
        break;
      }
      case 'PAY_SCRAP_FOR_ARMOR_AND_SORCERY': {
        if (player.resources.YELLOW < effect.cost) break;
        spendSupplementalResource(draft,sourcePlayerId,'YELLOW',effect.cost,events);
        gainArmor(draft,sourcePlayerId,{kind:'HERO',playerId:sourcePlayerId},effect.armor,events);
        const index=player.deck.findIndex(c=>findCardDef(c.cardId)?.type==='SORCERY');
        if (index>=0) {
          drawCards(draft,sourcePlayerId,1,events,index);
          player.hiddenZoneEpoch=(player.hiddenZoneEpoch??0)+1;
        }
        break;
      }

      case 'HEAL_ALL_FRIENDLY_CREATURES': {
        for (const minion of getBoardMinions(player)) {
          healTarget(draft, sourcePlayerId, cardDef.id, {kind:'MINION',instanceId:minion.instanceId}, effect.amount, events);
        }
        break;
      }

      case 'ARMOR_PER_FULL_HEALTH_ALLY': {
        const count = getBoardMinions(player).filter(minion => minion.health > 0 && minion.health >= minion.maxHealth).length;
        gainArmor(draft, sourcePlayerId, {kind:'HERO',playerId:sourcePlayerId}, count * effect.armor, events);
        break;
      }

      case 'OCTOPUS_GRAPPLE': {
        const source = findMinionOnBoard(draft, sourceInstanceId)?.minion;
        const target = source && getOctopusGrappleTarget(draft, source);
        if (!source || !target) break;
        source.skipUntapOwnerTurns = Math.max(source.skipUntapOwnerTurns ?? 0, 2);
        target.skipUntapOwnerTurns = Math.max(target.skipUntapOwnerTurns ?? 0, 1);
        setCreatureTapped(draft, target.ownerId, target, true, events);
        break;
      }

      case 'LOCK_CENTER_SLOTS': {
        for (const side of [player, enemy]) {
          const until=draft.turnNumber+effect.upcomingTurns;
          side.centerLockedThroughTurn = Math.max(side.centerLockedThroughTurn ?? 0, until);
          if(effect.freezeOccupants)for(const m of getBoardMinions(side).filter(x=>isCenterSlot(x.slotIndex)&&x.cardId!==GBR_XINGLING)){
            m.statuses.prisonFreezeThroughTurn=Math.max(m.statuses.prisonFreezeThroughTurn??0,until);
            events.push({id:allocEventId(draft),type:'STATUS_APPLIED',sourcePlayerId,target:{kind:'MINION',instanceId:m.instanceId},
              status:'freeze',amount:1,totalStacks:Math.max(1,m.statuses.freeze),sourceCardId:cardDef.id,sourceInstanceId});
          }
        }
        break;
      }

      case 'BATCH_NINE_HAND': {
        if(!batchNineHandCards(draft,sourcePlayerId,effect.mode,sourceInstanceId).length)break;
        draft.pendingDrawHandChoice={playerId:sourcePlayerId,destination:effect.mode,sourceInstanceId};
        syncActiveClockPlayer(draft);
        break;
      }
      case 'BONE_BANK': {
        const cards=batchNineGraveCards(draft,sourcePlayerId,'BONE_BANK');
        if(!cards.length)break;
        draft.pendingBoardKeepChoice={casterId:sourcePlayerId,playerId:sourcePlayerId,sourceInstanceId,
          outcome:'BONE_BANK',limit:3,casterCardId:cardDef.id};
        syncActiveClockPlayer(draft);
        break;
      }
      case 'SWAP_TWO_HEALTH': {
        if(healthSwapCandidates(draft).length<2)break;
        draft.pendingBoardKeepChoice={casterId:sourcePlayerId,playerId:sourcePlayerId,sourceInstanceId,
          outcome:'SWAP_TWO_HEALTH',limit:2,casterMustMaximize:true,casterCardId:cardDef.id};
        syncActiveClockPlayer(draft);
        break;
      }
      case 'GUARD_NEXT_SLEEP': {
        const found=target?.kind==='MINION'?findMinionOnBoard(draft,target.instanceId):undefined;
        if(found)found.minion.guardNextCycleSleep=true;
        break;
      }
      case 'HYDRA_GRAVE_DAMAGE': {
        const eligibleInstanceIds = player.graveyard.filter(card=>hasHydraName(findCardDef(card.cardId))&&(effect.mode!=='BLEED'||findCardDef(card.cardId)?.type==='CREATURE')).map(card=>card.instanceId);
        if (!eligibleInstanceIds.length) break;
        draft.pendingBoardKeepChoice={casterId:sourcePlayerId,playerId:sourcePlayerId,sourceInstanceId,
          outcome:'HYDRA_GRAVE',limit:effect.mode==='BLEED'?6:eligibleInstanceIds.length,eligibleInstanceIds,casterCardId:cardDef.id};
        syncActiveClockPlayer(draft);
        break;
      }

      case 'FOREST_RECLAIM_BLEEDING': {
        for (const minion of getBoardMinions(enemy)) {
          applyStatus(draft,sourcePlayerId,{kind:'MINION',instanceId:minion.instanceId},'bleeding',effect.count,events,
            undefined,undefined,{damagePerStack:effect.damagePerStack,forestReclaim:true});
        }
        break;
      }

      case 'TRIGGER_OR_APPLY_BOARD_BLEEDING': {
        const targets = [...getBoardMinions(player), ...getBoardMinions(enemy)];
        for (const minion of targets) {
          const ref = {kind:'MINION' as const,instanceId:minion.instanceId};
          if (minion.statuses.bleeding > 0) {
            consumeBleeding(draft,minion.ownerId,minion,ref,events,effect.multiplier,sourcePlayerId);
          } else {
            applyStatus(draft,sourcePlayerId,ref,'bleeding',effect.count,events,
              undefined,undefined,{damagePerStack:effect.damagePerStack});
          }
        }
        break;
      }

      case 'QUILL_BURST': {
        const source = findMinionOnBoard(draft,sourceInstanceId)?.minion;
        if (!source || source.ownerId !== sourcePlayerId) break;
        const quillAttack = getEffectiveCreatureStats(draft,source).attack;
        const targets=getBoardMinions(enemy).filter(m=>isCenterSlot(source.slotIndex)||Math.abs(source.slotIndex-m.slotIndex)<=1);
        for (const m of targets) applyStatus(draft,sourcePlayerId,{kind:'MINION',instanceId:m.instanceId},'bleeding',1,events,undefined,undefined,{damagePerStack:quillAttack});
        const extra=getBoardMinions(enemy).filter(m=>m.health>0&&!m.diveState);
        for(let i=0;i<3&&extra.length;i++){const roll=nextInt(draft.rngState,extra.length);draft.rngState=roll.nextState;const [m]=extra.splice(roll.value,1);applyStatus(draft,sourcePlayerId,{kind:'MINION',instanceId:m.instanceId},'bleeding',1,events,undefined,undefined,{damagePerStack:quillAttack});}
        break;
      }

      case 'MARK_END_TURN_DEATH': {
        const found=target?.kind==='MINION' ? findMinionOnBoard(draft,target.instanceId) : undefined;
        if (found?.ownerId===sourcePlayerId) found.minion.purpleGrinDeathTurn=draft.turnNumber;
        break;
      }
      case 'RANDOM_COMMON_CREATURES_TO_GRAVE': {
        const candidates=getRandomCollectibleCards().filter(def=>def.type==='CREATURE'&&def.rarity==='COMMON');
        const number=nextInt(draft.rngState,effect.max-effect.min+1);
        draft.rngState=number.nextState;
        const count=Math.min(candidates.length,number.value+effect.min);
        // Sample distinct definitions; no copied instance ids or grave entry rewards.
        for (let n=0; n<count; n++) {
          const pick=nextInt(draft.rngState,candidates.length);
          draft.rngState=pick.nextState;
          const [chosen]=candidates.splice(pick.value,1);
          addCardToGraveyard(draft,sourcePlayerId,{cardId:chosen.id,instanceId:allocInstanceId(draft)},events,false);
        }
        break;
      }
      case 'ADD_GENERATED_CARD_TO_GRAVEYARD': {
        if (!findCardDef(effect.cardId)) break;
        for (let n=0;n<effect.count;n++) {
          addCardToGraveyard(draft,sourcePlayerId,{instanceId:allocInstanceId(draft),cardId:effect.cardId},events,false);
        }
        break;
      }

      case 'DAMAGE_OPPOSING_HERO': {
        applyDamage(draft,sourcePlayerId,sourceInstanceId,cardDef.id,{kind:'HERO',playerId:opponentId},effect.amount,events);
        break;
      }

      case 'HEAL_HERO_IF_TARGET_SURVIVES': {
        if (target?.kind !== 'MINION' || destroyMarked.has(target.instanceId)) break;
        const selected = findMinionOnBoard(draft, target.instanceId)?.minion;
        if (selected && getEffectiveCreatureStats(draft, selected).health > 0) {
          healTarget(draft, sourcePlayerId, cardDef.id, { kind: 'HERO', playerId: sourcePlayerId }, effect.amount, events);
        }
        break;
      }

      case 'DRAW_RANDOM_FIELD': {
        const matching = player.deck.flatMap((card,index) =>
          findCardDef(card.cardId)?.type === 'FIELD' ? [index] : []);
        if (matching.length) {
          const roll = nextInt(draft.rngState, matching.length);
          draft.rngState = roll.nextState;
          player.hiddenZoneEpoch = (player.hiddenZoneEpoch ?? 0) + 1;
          drawCards(draft, sourcePlayerId, 1, events, matching[roll.value]);
        } else if(cardDef.id==='dec13-green-001') drawCards(draft,sourcePlayerId,1,events);
        break;
      }
      case 'BUFF_FRIENDLY_WALL_HP': {
        for (const minion of getBoardMinions(player)) {
          if (hasKeyword(minion, 'WALL', draft)) {
            buffCreature(draft, minion, 0, effect.amount, false, undefined, events);
          }
        }
        break;
      }
      case 'BUFF_CREATURES_IN_HAND': {
        for (const card of player.hand) {
          const def = findCardDef(card.cardId);
          if (def?.type === 'CREATURE' && (!def.cannotGainStats || (effect.attack <= 0 && (effect.health ?? 0) <= 0))) {
            card.handAttackBonus = (card.handAttackBonus ?? 0) + effect.attack;
            if (effect.health) card.handHealthBonus = (card.handHealthBonus ?? 0) + effect.health;
          }
        }
        break;
      }

      case 'MARK_GRAVE_RESOURCE_DENIAL': {
        const minion = target?.kind === 'MINION' ? findMinionOnBoard(draft, target.instanceId)?.minion : undefined;
        if (minion) minion.denyGraveResourceThroughTurn = draft.turnNumber + (draft.activePlayer === minion.ownerId ? 2 : 1);
        break;
      }

      case 'PREVENT_NEXT_HEAL': {
        const minion = target?.kind === 'MINION' ? findMinionOnBoard(draft, target.instanceId)?.minion : undefined;
        if (minion) minion.nextHealPrevention = { amount: effect.amount,
          throughTurn: draft.turnNumber + (draft.activePlayer === minion.ownerId ? 2 : 1) };
        break;
      }

      case 'HEAL_TARGET': {
        if (target) {
          const bonus = draft.timeOfDay === 'DAY' ? (effect.dayBonus ?? 0) : 0;
          const hpBonus = effect.maxHpIfFriendlyDied ?? 0;
          if (hpBonus && target.kind === 'MINION' && player.lastCreatureDeathTurn === draft.turnNumber) {
            const minion = findMinionOnBoard(draft, target.instanceId)?.minion;
            if (minion && minion.ownerId === sourcePlayerId && !minion.edenStatsLocked && !findCardDef(minion.cardId)?.cannotGainStats) minion.maxHealth += hpBonus;
          }
          healTarget(draft, sourcePlayerId, cardDef.id, target, effect.amount + bonus + (target.kind==='MINION'?(effect.creatureBonus??0):0), events);
        }
        break;
      }

      case 'ARMOR_PER_NAMED_DEATH': {
        const history = draft.recentCreatureDeaths;
        const amount = history?.turn === draft.turnNumber
          ? history.cardIds.filter(id => findCardDef(id)?.name.includes(effect.nameIncludes)).length : 0;
        if (amount) resolveEffects(draft, sourcePlayerId, cardDef, sourceInstanceId, undefined, events, 0,
          [{type:'GAIN_ARMOR',target:'SELF_HERO',amount}]);
        break;
      }
      case 'SKELETON_ARMY_FROM_GRAVE': {
        const token=findCardDef(effect.cardId);
        if(!token)break;
        const marker:Extract<GameEvent,{type:'SKELETON_ARMY_RESOLVED'}>|undefined=cardDef.id==='dec12-black-036'?{
          id:allocEventId(draft),type:'SKELETON_ARMY_RESOLVED',playerId:sourcePlayerId,cardId:cardDef.id,
          instanceId:sourceInstanceId,summons:[],buffs:[],
        }:undefined;
        if(marker)events.push(marker);
        const removed:string[]=[];
        for(const copy of player.graveyard.filter(c=>c.cardId===effect.cardId&&(c.graveyardOriginalOwnerId??sourcePlayerId)===sourcePlayerId)) {
          const slot=chooseFreeBoardSlot(player);
          if(slot===undefined)break;
          player.graveyard=player.graveyard.filter(c=>c.instanceId!==copy.instanceId);
          removed.push(copy.cardId);
          const beforeSummon=events.length;
          placeMinionInSlot(draft,sourcePlayerId,token,copy.instanceId,slot,{
            isToken:copy.createdToken,bonusAttack:copy.handAttackBonus,bonusHealth:copy.handHealthBonus,
            coloredManaDiscount:copy.coloredManaDiscount,fixedManaPip:copy.fixedManaPip,
          },events);
          if(marker&&events.slice(beforeSummon).some(e=>e.type==='MINION_SUMMONED'&&e.instanceId===copy.instanceId))marker.summons.push({slot});
        }
        if(removed.length)events.push({id:allocEventId(draft),type:'GRAVEYARD_UPDATED',playerId:sourcePlayerId,
          count:player.graveyard.length,removedCardIds:removed});
        for(const m of getBoardMinions(player))if(findCardDef(m.cardId)?.name.includes('โครงกระดูก')){
          const beforeBuff=events.length;
          buffCreature(draft,m,effect.attack,effect.health,false,undefined,events);
          const actual=events.slice(beforeBuff).find(e=>e.type==='MINION_BUFFED'&&e.targetInstanceId===m.instanceId);
          if(marker&&actual?.type==='MINION_BUFFED'&&(actual.attackDelta||actual.healthDelta))
            marker.buffs.push({slot:m.slotIndex,attack:actual.attackDelta,health:actual.healthDelta});
        }
        break;
      }
      case 'FILL_BOARD_FROM_GRAVE_COST': {
        const token = findCardDef(effect.cardId);
        const fuel = player.graveyard.filter(entry=>entry.cardId!==effect.cardId).slice(0,effect.count);
        if (!token || fuel.length!==effect.count) break;
        const ids=new Set(fuel.map(entry=>entry.instanceId));
        player.graveyard=player.graveyard.filter(entry=>!ids.has(entry.instanceId));
        for (const card of fuel) recordPermanentExile(draft,sourcePlayerId,card);
        events.push({id:allocEventId(draft),type:'GRAVEYARD_UPDATED',playerId:sourcePlayerId,
          count:player.graveyard.length,removedCardIds:fuel.map(entry=>entry.cardId)});
        for (let n=0; n<player.board.length; n++) {
          const slot = chooseFreeBoardSlot(player);
          if (slot === undefined || slot < 0) break;
          placeMinionInSlot(draft,sourcePlayerId,token,allocInstanceId(draft),slot,{isToken:true,tokenSource:cardDef,bonusAttack:effect.attack,bonusHealth:effect.health},events);
        }
        break;
      }
      case 'NIGHT_SKELETON_WAVE': {
        if (draft.timeOfDay !== 'NIGHT') break;
        const token = findCardDef(effect.cardId);
        if (!token) break;
        const summoned: MinionInstance[] = [];
        for (let i=0; i<effect.count; i++) {
          const slot = chooseFreeBoardSlot(player);
          if (slot === undefined || slot < 0) break;
          summoned.push(placeMinionInSlot(draft,sourcePlayerId,token,allocInstanceId(draft),slot,{isToken:true,tokenSource:cardDef},events));
        }
        const bonus = effect.count-summoned.length;
        if (bonus) for (const m of summoned) buffCreature(draft,m,bonus,bonus,false,undefined,events);
        break;
      }
      case 'BOARD_DAMAGE_HEAL_PER_KILLED': {
        const amount=draft.timeOfDay==='NIGHT'?(effect.nightDamage??effect.amount):effect.amount;
        const victims = [...getBoardMinions(player), ...getBoardMinions(enemy)];
        const killed = new Set<string>();
        for (const minion of victims) {
          const before = getEffectiveCreatureStats(draft,minion).health;
          applyDamage(draft,sourcePlayerId,sourceInstanceId,cardDef.id,{kind:'MINION',instanceId:minion.instanceId},amount,events);
          if (before>0 && getEffectiveCreatureStats(draft,minion).health<=0) killed.add(minion.instanceId);
        }
        if (killed.size) {
          resolveDeaths(draft,events,killed);
          const power = draft.timeOfDay==='NIGHT' ? effect.nightHeal : effect.heal;
          if(power>0)healTarget(draft,sourcePlayerId,cardDef.id,{kind:'HERO',playerId:sourcePlayerId},power*killed.size,events);
        }
        break;
      }
      case 'DESTROY_BOARD_BY_COST': {
        for (const minion of [...getBoardMinions(player), ...getBoardMinions(enemy)]) {
          const def = findCardDef(minion.cardId);
          if (def && midasCurrentCost(def.cost,minion) <= effect.maxCost) markDestroyedByCard(minion.instanceId);
        }
        break;
      }
      case 'ADD_HAND_CARD_IF_SOURCE': {
        if (findMinionOnBoard(draft,sourceInstanceId)?.ownerId === sourcePlayerId) {
          resolveEffects(draft,sourcePlayerId,cardDef,sourceInstanceId,undefined,events,0,
            [{type:'ADD_GENERATED_CARD_TO_HAND',cardId:effect.cardId}]);
        }
        break;
      }
      case 'STEAL_NON_LEGENDARY_GRAVE_CARDS': {
        const eligible = enemy.graveyard.filter(card => {
          const definition = findCardDef(card.cardId);
          return definition !== undefined && definition.rarity !== 'LEGENDARY';
        });
        if (!eligible.length) break;
        const picked = eligible.length > effect.count ? shuffleWithRng(eligible, draft.rngState) : undefined;
        if (picked) draft.rngState = picked.nextState;
        const stolen = (picked?.items ?? eligible).slice(0, effect.count);
        transferGraveCards(draft,opponentId,sourcePlayerId,stolen,events);
        break;
      }
      case 'EXILE_NON_LEGENDARY_BOARD': {
        const board = [...getBoardMinions(player), ...getBoardMinions(enemy)];
        for (const minion of board) {
          const definition = findCardDef(minion.cardId);
          if (definition && definition.rarity !== 'LEGENDARY') exileCreature(draft,minion.instanceId,events);
        }
        break;
      }
      case 'EXILE_BOARD_BY_COST': {
        for (const minion of [...getBoardMinions(player), ...getBoardMinions(enemy)]) {
          const def = findCardDef(minion.cardId);
          if (def && midasCurrentCost(def.cost,minion) <= effect.maxCost) exileCreature(draft, minion.instanceId, events);
        }
        break;
      }
      case 'STRIP_BOARD_ARMOR': {
        for (const minion of [...getBoardMinions(player), ...getBoardMinions(enemy)]) {
          const amount = minion.armor;
          if (amount <= 0) continue;
          consumeArmor(minion, amount);
          events.push({id:allocEventId(draft), type:'ARMOR_REMOVED', sourcePlayerId,
            target:{kind:'MINION',instanceId:minion.instanceId}, amount, newArmor:minion.armor});
        }
        break;
      }
      case 'DENY_ENEMY_DEATH_RESOURCES': {
        for (const minion of getBoardMinions(enemy)) minion.denyDeathResources = true;
        break;
      }
      case 'MARK_DARK_CHAINS': {
        const minion = target?.kind === 'MINION' ? findMinionOnBoard(draft,target.instanceId)?.minion : undefined;
        if (minion && findCardDef(minion.cardId)?.rarity !== 'LEGENDARY')
          minion.darkChainsCasters = [...(minion.darkChainsCasters ?? []),sourcePlayerId];
        break;
      }
      case 'SIN_JUDGE': {
        const victims = [...getBoardMinions(player),...getBoardMinions(enemy)].filter(m=>findCardDef(m.cardId)?.rarity!=='LEGENDARY');
        let heal = 0, recoil = 0;
        for (const victim of victims) {
          const stats = getEffectiveCreatureStats(draft,victim);
          if (victim.ownerId===sourcePlayerId) heal += Math.max(0,stats.health);
          else recoil += stats.attack;
        }
        if (victims.length) resolveDeaths(draft,events,new Set(victims.map(m=>m.instanceId)));
        const self:TargetRef = {kind:'HERO',playerId:sourcePlayerId};
        if (heal > 0) healTarget(draft,sourcePlayerId,cardDef.id,self,heal,events);
        if (recoil > 0) applyDamage(draft,sourcePlayerId,sourceInstanceId,cardDef.id,self,recoil,events);
        break;
      }
      case 'SKELETON_QUEEN_CALL': {
        const titan=findCardDef(effect.cardId);
        if(!titan)break;
        for(let i=0;i<player.board.length;i++){
          const slot=chooseFreeBoardSlot(player);
          if(slot===undefined)break;
          placeMinionInSlot(draft,sourcePlayerId,titan,allocInstanceId(draft),slot,{isToken:true,tokenSource:cardDef},events);
        }
        let total=0,deckChanged=false;
        const graveRemoved:string[]=[];
        for(const zone of ['graveyard','deck','hand'] as const){
          const copies=player[zone].filter(c=>findCardDef(c.cardId)?.name.includes('โครงกระดูก'));
          const ids=new Set(copies.map(c=>c.instanceId));
          if(!ids.size)continue;
          player[zone]=player[zone].filter(c=>!ids.has(c.instanceId));
          for(const copy of copies)recordPermanentExile(draft,sourcePlayerId,copy);
          total+=copies.length;
          if(zone==='graveyard')graveRemoved.push(...copies.map(c=>c.cardId));
          else deckChanged=true;
        }
        if(deckChanged)player.hiddenZoneEpoch=(player.hiddenZoneEpoch??0)+1;
        if(graveRemoved.length)events.push({id:allocEventId(draft),type:'GRAVEYARD_UPDATED',playerId:sourcePlayerId,
          count:player.graveyard.length,removedCardIds:graveRemoved});
        const targets=getBoardMinions(player);
        for(let i=0;i<total&&targets.length;i++){
          const roll=nextInt(draft.rngState,targets.length);draft.rngState=roll.nextState;
          buffCreature(draft,targets[roll.value],1,1,false,undefined,events);
        }
        break;
      }
      case 'SHUFFLE_GENERATED_CARDS': {
        if (!findCardDef(effect.cardId)) break;
        for (let i=0;i<effect.count;i++) {
          player.deck.push({cardId:effect.cardId,instanceId:allocInstanceId(draft),
            ...(effect.greenDiscount && {coloredManaDiscount:{GREEN:effect.greenDiscount}})});
        }
        const shuffled=shuffleWithRng(player.deck,draft.rngState);
        draft.rngState=shuffled.nextState;
        player.deck=shuffled.items;
        player.hiddenZoneEpoch=(player.hiddenZoneEpoch??0)+1;
        break;
      }
      case 'SERPENT_CONSTRICT': {
        const source=findMinionOnBoard(draft,sourceInstanceId)?.minion;
        const victim=target?.kind==='MINION' ? findMinionOnBoard(draft,target.instanceId)?.minion : undefined;
        if (source?.ownerId===sourcePlayerId && victim && victim.ownerId!==sourcePlayerId &&
            findCardDef(victim.cardId)?.rarity!=='LEGENDARY') {
          buffCreature(draft,source,0,-effect.amount,false,undefined,events);
          buffCreature(draft,victim,0,-effect.amount,false,undefined,events);
        }
        break;
      }
      case 'SUMMON_GREEN_STAMPEDE': {
        const creatures = getRandomCollectibleCards().filter(c=>c.type==='CREATURE' &&
          c.color==='GREEN' && c.colors.length===1 && c.manaCost.colored.GREEN !== undefined && c.cost<=8);
        for (const rarity of ['EPIC','RARE','COMMON'] as const) {
          const slot = chooseFreeBoardSlot(player);
          if (slot === undefined) break;
          const pool = creatures.filter(c=>c.rarity===rarity);
          if (!pool.length) continue;
          const roll = nextInt(draft.rngState,pool.length);
          draft.rngState = roll.nextState;
          placeMinionInSlot(draft,sourcePlayerId,pool[roll.value],allocInstanceId(draft),slot,{isToken:true},events);
        }
        break;
      }
      case 'SUMMON_LION_ROSTER': {
        const pool=monoGreenCreaturePool().filter(c=>isAnimalCard(c.id)&&(c.rarity==='COMMON'||c.rarity==='EPIC')).map(c=>c.id);
        while (pool.length) {
          const slot=chooseFreeBoardSlot(player);
          if (slot===undefined) break;
          const roll=nextInt(draft.rngState,pool.length);
          draft.rngState=roll.nextState;
          const id=pool[roll.value]!;
          const tokenDef=getCardDef(id), tokenId=allocInstanceId(draft);
          placeMinionInSlot(draft,sourcePlayerId,tokenDef,tokenId,slot,{isToken:true},events);
          for (const id of resolveEffects(draft,sourcePlayerId,tokenDef,tokenId,undefined,events)) destroyMarked.add(id);
        }
        break;
      }
      case 'SHUFFLE_RANDOM_NAMED_CARDS': {
        const pool=getAllCards().filter(c=>!c.retired && c.name.includes(effect.nameIncludes));
        if (!pool.length) break;
        for (let i=0;i<effect.count;i++) {
          const roll=nextInt(draft.rngState,pool.length);
          draft.rngState=roll.nextState;
          player.deck.push({cardId:pool[roll.value].id,instanceId:allocInstanceId(draft)});
        }
        const shuffled=shuffleWithRng(player.deck,draft.rngState);
        draft.rngState=shuffled.nextState;
        player.deck=shuffled.items;
        player.hiddenZoneEpoch=(player.hiddenZoneEpoch??0)+1;
        break;
      }
      case 'GENERATE_RANDOM_NAMED_CARD': {
        const pool = getRandomCollectibleCards().filter(c =>
          !c.startOfGameContract && !effect.excludedCardIds?.includes(c.id) && c.name.includes(effect.nameIncludes));
        if (!pool.length) break;
        const roll = nextInt(draft.rngState, pool.length);
        draft.rngState = roll.nextState;
        resolveEffects(draft, sourcePlayerId, cardDef, sourceInstanceId, undefined, events, 0,
          [{type:'TAKE_NAMED_CARDS', cardId:pool[roll.value].id, count:1}]);
        break;
      }
      case 'GRAVE_OFFERING': {
        const found=target?.kind==='MINION'?findMinionOnBoard(draft,target.instanceId):undefined;
        if(found?.ownerId!==sourcePlayerId) break;
        const budget=midasCurrentCost(findCardDef(found.minion.cardId)?.cost??0,found.minion);
        markDestroyedByCard(found.minion.instanceId);
        const privateCards=player.deck.filter(c=>(findCardDef(c.cardId)?.cost??Infinity)<budget
          && !findCardDef(c.cardId)?.autoCastOnDraw)
          .map(c=>({cardId:c.cardId,instanceId:c.instanceId}));
        if(privateCards.length && !draft.pendingBoardKeepChoice && !draft.pendingDrawHandChoice){
          draft.pendingBoardKeepChoice={outcome:'GRAVE_OFFERING',playerId:sourcePlayerId,casterId:sourcePlayerId,
            casterCardId:cardDef.id,sourceInstanceId,limit:1,casterMustMaximize:true,privateCards};
          syncActiveClockPlayer(draft);
        }
        break;
      }
      case 'CARRION_RAT': {
        const victims=player.graveyard.filter(c=>findCardDef(c.cardId)?.type==='CREATURE'&&!isUndeadOrDarkness(c.cardId));
        if(victims.length && !draft.pendingBoardKeepChoice && !draft.pendingDrawHandChoice){
          draft.pendingBoardKeepChoice={outcome:'CARRION_RAT',playerId:sourcePlayerId,casterId:sourcePlayerId,
            casterCardId:cardDef.id,sourceInstanceId,limit:1,casterMustMaximize:true};
          syncActiveClockPlayer(draft);
        }
        break;
      }
      case 'BONE_DIGESTION': {
        const found = target?.kind === 'MINION' ? findMinionOnBoard(draft, target.instanceId) : undefined;
        if (!found || found.ownerId !== sourcePlayerId || isUndeadOrDarkness(found.minion.cardId)) break;
        const count = midasCurrentCost(findCardDef(found.minion.cardId)?.cost??0,found.minion);
        const victimId=found.minion.instanceId;
        const before=events.length;
        markDestroyedByCard(victimId);
        resolveDeaths(draft,events,new Set([victimId]));
        destroyMarked.delete(victimId);
        if(events.slice(before).some(event=>event.type==='MINION_DIED'&&event.instanceId===victimId))
          resolveEffects(draft, sourcePlayerId, cardDef, sourceInstanceId, undefined, events, 0,
            [{type:'ADD_GENERATED_CARD_TO_GRAVEYARD',cardId:effect.cardId,count}]);
        break;
      }
      case 'GRAY_DRAGON_EYES': {
        // Can resolve without a prompt on an empty deck.
        if (!grayDragonEyesBounds(player)) break;
        if (draft.pendingDrawHandChoice || draft.pendingBoardKeepChoice) throw new Error('A choice is already pending');
        draft.pendingDrawHandChoice={playerId:sourcePlayerId,destination:'GRAY_DRAGON_EYES',sourceInstanceId};
        syncActiveClockPlayer(draft);
        break;
      }
      case 'MANOR_HOUSEKEEPER': {
        if (player.deck.length >= 3) {
          if (draft.pendingDrawHandChoice || draft.pendingBoardKeepChoice) throw new Error('A choice is already pending');
          draft.pendingDrawHandChoice={playerId:sourcePlayerId,destination:'HOUSEKEEPER_BOTTOM',sourceInstanceId};
          syncActiveClockPlayer(draft);
        } else if (player.deck.length === 2) {
          player.deck.sort((a,b)=>(findCardDef(a.cardId)?.cost??0)-(findCardDef(b.cardId)?.cost??0));
          player.hiddenZoneEpoch=(player.hiddenZoneEpoch??0)+1;
        }
        break;
      }
      case 'BOTTOM_GENERATED': {
        if (!findCardDef(effect.cardId)) break;
        for (let i=0;i<effect.count;i++) player.deck.push({cardId:effect.cardId,instanceId:allocInstanceId(draft)});
        player.hiddenZoneEpoch=(player.hiddenZoneEpoch??0)+1;
        break;
      }
      case 'ARM_GRAVEYARD_FOG':
        player.graveyardFogWaiting=true;
        break;
      case 'PROUD_MANOR_MAIDS': {
        for (const maid of getBoardMinions(player).filter(m=>m.cardId===effect.cardId)) {
          buffCreature(draft,maid,3,3,true,undefined,events);
          maid.proudMaidCasts=(maid.proudMaidCasts??0)+1;
        }
        break;
      }
      case 'LAZY_MANOR_MAIDS': {
        const maids=getBoardMinions(player).filter(m=>m.cardId===effect.cardId && !m.tapped);
        if (!maids.length) break;
        for (const maid of maids) setCreatureTapped(draft,sourcePlayerId,maid,true,events);
        const paid=maids.filter(m=>m.tapped).length;
        if (!paid) break;
        for (const c of [...player.hand,...player.deck]) {
          const def=findCardDef(c.cardId);
          if (def?.type!=='CREATURE'||def.rarity!=='LEGENDARY'||!def.name.includes('คฤหาสน์แวมไพร์')) continue;
          const colors=def.colors.filter(color=>(def.manaCost.colored[color]??0)>(c.coloredManaDiscount?.[color]??0));
          if (!colors.length) continue;
          const roll=nextInt(draft.rngState,colors.length);
          draft.rngState=roll.nextState;
          const color=colors[roll.value];
          c.coloredManaDiscount={...c.coloredManaDiscount,[color]:Math.min(def.manaCost.colored[color]??0,(c.coloredManaDiscount?.[color]??0)+paid)};
        }
        break;
      }
      case 'RECYCLE_MANOR_MAID': {
        const maid=target?.kind==='MINION' ? getBoardMinions(player).find(m=>m.instanceId===target.instanceId && m.cardId===effect.cardId)
          : effect.allowHand ? getBoardMinions(player).find(m=>m.cardId===effect.cardId) : undefined;
        const handIndex = effect.allowHand && !maid ? player.hand.findIndex(c=>c.cardId===effect.cardId) : -1;
        if (maid) {
          player.board[maid.slotIndex]=null;
          removeCreatureFromCombatTracking(draft,maid.instanceId);
          player.deck.push({cardId:maid.cardId,instanceId:maid.instanceId,
            ...(maid.coloredManaDiscount && {coloredManaDiscount:maid.coloredManaDiscount})});
          events.push({id:allocEventId(draft),type:'CREATURE_LEFT_BOARD',ownerId:sourcePlayerId,instanceId:maid.instanceId,
            cardId:maid.cardId,destination:'DECK_SHUFFLE'});
        } else if (handIndex>=0) {
          player.deck.push(player.hand.splice(handIndex,1)[0]);
        } else break;
        const shuffled=shuffleWithRng(player.deck,draft.rngState);
        draft.rngState=shuffled.nextState;
        player.deck=shuffled.items;
        player.hiddenZoneEpoch=(player.hiddenZoneEpoch??0)+1;
        if (effect.chance===undefined) break;
        const roll=nextInt(draft.rngState,100);
        draft.rngState=roll.nextState;
        if (roll.value<effect.chance) {
          if (effect.surpriseCardId) resolveEffects(draft,sourcePlayerId,cardDef,sourceInstanceId,undefined,events,0,
            [{type:'TAKE_NAMED_CARDS',cardId:effect.surpriseCardId,count:effect.surpriseCount??1}]);
          else if (effect.surpriseDraw) drawCards(draft,sourcePlayerId,effect.surpriseDraw,events);
        } else {
          // The deck was just shuffled; the first matching physical copy is random.
          const vial=player.deck.find(c=>findCardDef(c.cardId)?.name.includes('ขวดโลหิต'));
          if(vial) resolveEffects(draft,sourcePlayerId,cardDef,sourceInstanceId,undefined,events,0,
            [{type:'TAKE_NAMED_CARDS',cardId:vial.cardId,count:1,fromDeck:true}]);
        }
        break;
      }
      case 'WATER_SWORD_SPEED': {
        const blades=player.graveyard.filter(c=>c.cardId===effect.cardId||c.cardId===effect.knifeCardId).slice(0,effect.count);
        if (!blades.length) break;
        const ids=new Set(blades.map(c=>c.instanceId));
        player.graveyard=player.graveyard.filter(c=>!ids.has(c.instanceId));
        for (const card of blades) recordPermanentExile(draft,sourcePlayerId,card);
        events.push({id:allocEventId(draft),type:'GRAVEYARD_UPDATED',playerId:sourcePlayerId,
          count:player.graveyard.length,removedCardIds:blades.map(c=>c.cardId)});
        let power=1;
        for (const _ of blades) {
          const targets=getBoardMinions(enemy);
          if (!targets.length) break;
          const roll=nextInt(draft.rngState,targets.length);
          draft.rngState=roll.nextState;
          const victim=targets[roll.value];
          applyDamage(draft,sourcePlayerId,sourceInstanceId,cardDef.id,{kind:'MINION',instanceId:victim.instanceId},power,events);
          if (getEffectiveCreatureStats(draft,victim).health<=0) {
            resolveDeaths(draft,events);
            power++;
          }
        }
        break;
      }
      case 'SWORD_GRAVE_DISARM': {
        const swords=player.graveyard.filter(c=>c.cardId===effect.cardId).slice(0,effect.count);
        if (swords.length!==effect.count) break;
        const ids=new Set(swords.map(c=>c.instanceId));
        player.graveyard=player.graveyard.filter(c=>!ids.has(c.instanceId));
        for (const card of swords) recordPermanentExile(draft,sourcePlayerId,card);
        events.push({id:allocEventId(draft),type:'GRAVEYARD_UPDATED',playerId:sourcePlayerId,
          count:player.graveyard.length,removedCardIds:swords.map(c=>c.cardId)});
        for(const m of getBoardMinions(enemy)) applyStatus(draft,sourcePlayerId,{kind:'MINION',instanceId:m.instanceId},'weakened',1,events);
        break;
      }
      case 'WATER_KNIFE_VOLLEY': {
        const targets = getBoardMinions(enemy);
        const picked = effect.count && effect.count < targets.length ? shuffleWithRng(targets,draft.rngState) : undefined;
        if (picked) draft.rngState = picked.nextState;
        for (const minion of (picked ? picked.items.slice(0,effect.count) : targets)) {
          const ref: TargetRef = {kind:'MINION',instanceId:minion.instanceId};
          if (effect.alwaysWet || minion.statuses.wet > 0) applyDamage(draft,sourcePlayerId,sourceInstanceId,cardDef.id,ref,1,events);
          if (effect.alwaysWet || minion.statuses.wet <= 0) applyStatus(draft,sourcePlayerId,ref,'wet',effect.wet,events);
        }
        break;
      }
      case 'SUMMON_WITH_OVERFLOW_ATTACK': {
        const before = getBoardMinions(player).length;
        resolveEffects(draft,sourcePlayerId,cardDef,sourceInstanceId,undefined,events,0,
          [{type:'SUMMON_TOKEN',tokenCardId:effect.cardId,count:effect.count}]);
        const shortfall = effect.count - (getBoardMinions(player).length - before);
        const source = findMinionOnBoard(draft,sourceInstanceId)?.minion;
        if (source && shortfall > 0) buffCreature(draft,source,shortfall,0,false,undefined,events);
        break;
      }
      case 'DEBUFF_BLOCKED_ATTACKER': {
        for (const [attacker, blockers] of Object.entries(draft.combat?.blockers ?? {})) {
          if (!blockers.includes(sourceInstanceId)) continue;
          const found = findMinionOnBoard(draft,attacker);
          if (found && found.ownerId === opponentId) buffCreature(draft,found.minion,-effect.attack,0,false,undefined,events);
        }
        break;
      }
      case 'FIND_DECK_CARD': {
        if (effect.chance !== undefined) {
          const roll = nextInt(draft.rngState,100);
          draft.rngState=roll.nextState;
          if (roll.value >= effect.chance) break;
        }
        const card = player.deck.find(({cardId}) => {
          const def = findCardDef(cardId);
          return def && (!effect.nameIncludes || def.name.includes(effect.nameIncludes))
            && (!effect.cardType || def.type === effect.cardType)
            && (!effect.rarity || def.rarity === effect.rarity)
            && (effect.maxCost === undefined || def.cost <= effect.maxCost);
        });
        if (card) resolveEffects(draft, sourcePlayerId, cardDef, sourceInstanceId, undefined, events, 0,
          [{type:'TAKE_NAMED_CARDS',cardId:card.cardId,count:1,fromDeck:true}]);
        break;
      }
      case 'MARK_OPPONENT_HERO': {
        applyStatus(draft,sourcePlayerId,{kind:'HERO',playerId:opponentId},'bloodMark',effect.amount,events);
        break;
      }
      case 'HEAL_COMBAT_SURVIVOR': {
        const pool=getBoardMinions(player).filter(m=>m.survivedCombatHpDamage&&m.health>0&&m.health<m.maxHealth);
        if(pool.length){
          const roll=nextInt(draft.rngState,pool.length);draft.rngState=roll.nextState;
          healTarget(draft,sourcePlayerId,cardDef.id,{kind:'MINION',instanceId:pool[roll.value].instanceId},1,events);
        }
        break;
      }
      case 'GREAT_BLADE_FUEL': {
        const paid=greatBladePayment(player.hand,effect.mode);
        if(!paid) break;
        const ids=new Set(paid.map(c=>c.instanceId));
        player.hand=player.hand.filter(c=>!ids.has(c.instanceId));
        for(const card of paid)addCardToGraveyard(draft,sourcePlayerId,card,events,false);
        player.hiddenZoneEpoch=(player.hiddenZoneEpoch??0)+1;
        for(const m of getBoardMinions(enemy)){
          const ref:TargetRef={kind:'MINION',instanceId:m.instanceId};
          const frozen=Boolean(m.statuses.freeze||m.statuses.innateFreeze);
          if(effect.mode!=='FROST')applyStatus(draft,sourcePlayerId,ref,'wet',2,events);
          if(effect.mode==='BOTH'&&frozen)applyDamage(draft,sourcePlayerId,sourceInstanceId,cardDef.id,ref,2,events);
          else if(effect.mode!=='WATER')applyStatus(draft,sourcePlayerId,ref,'freeze',1,events);
        }
        break;
      }
      case 'COUNTERSTROKE_BLOCKERS': {
        if (draft.combat?.defendingPlayer!==sourcePlayerId) break;
        const ids=new Set(Object.values(draft.combat.blockers).flat());
        for (const m of getBoardMinions(player)) if(ids.has(m.instanceId)){
          const old=m.attack;
          buffCreature(draft,m,2,0,true,undefined,events);
          m.counterstrokeAttack=(m.counterstrokeAttack??0)+m.attack-old;
        }
        break;
      }
      case 'UNTAP_MINION': {
        const found=target?.kind==='MINION'?findMinionOnBoard(draft,target.instanceId):undefined;
        if(found?.ownerId===sourcePlayerId&&found.minion.tapped)setCreatureTapped(draft,sourcePlayerId,found.minion,false,events);
        break;
      }
      case 'SCENT_COST_TO_THIRD': {
        if(selectedSlot===undefined||selectedSlot<0||selectedSlot>12)break;
        const slots=player.deck.flatMap((card,index)=>findCardDef(card.cardId)?.cost===selectedSlot?[index]:[]);
        if(!slots.length)break;
        const picked=nextInt(draft.rngState,slots.length);
        draft.rngState=picked.nextState;
        const [card]=player.deck.splice(slots[picked.value],1);
        player.deck.splice(Math.min(2,player.deck.length),0,card);
        player.hiddenZoneEpoch=(player.hiddenZoneEpoch??0)+1;
        break;
      }
      case 'REDUCE_TARGET_HEALTH': {
        const found=target?.kind==='MINION'?findMinionOnBoard(draft,target.instanceId):undefined;
        if(found)buffCreature(draft,found.minion,0,-effect.amount,false,undefined,events);
        break;
      }
      case 'TRIGGER_WET_FREEZE_TARGET': {
        const found=target?.kind==='MINION'?findMinionOnBoard(draft,target.instanceId):undefined;
        if(!found||!target||(effect.requireBoth&&(!found.minion.statuses.wet||!found.minion.statuses.freeze)))break;
        resolveWetFreezeTick(draft,found.ownerId,found.minion,target,events);
        break;
      }
      case 'BURY_HAND_CREATURE': {
        if(player.hand.some(c=>findCardDef(c.cardId)?.type==='CREATURE')){
          draft.pendingDrawHandChoice={playerId:sourcePlayerId,destination:'BURY_CREATURE',sourceInstanceId};
          syncActiveClockPlayer(draft);
        }
        break;
      }
      case 'UNTAP_CHOSEN_FIELD': {
        const field=selectedSide && draft.players[selectedSide].field;
        if (field?.tapped && selectedSide) {
          field.tapped=false;
          events.push({id:allocEventId(draft),type:'FIELD_UNTAPPED',ownerId:selectedSide,instanceId:field.instanceId,sourceCardId:cardDef.id});
        }
        break;
      }
      case 'ADD_WILD_FOOD': {
        const pool=WILD_FOOD_IDS.filter(id=>!findCardDef(id)?.retired);if(!pool.length)break;
        for (let i=0;i<effect.count;i++) {
          const roll=nextInt(draft.rngState,pool.length);
          draft.rngState=roll.nextState;
          player.hand.push({cardId:pool[roll.value],instanceId:allocInstanceId(draft)});
        }
        break;
      }
      case 'SHUFFLE_GREEN_GATHERING': {
        const mono=getRandomCollectibleCards().filter(def=>def.type==='CREATURE' && def.color==='GREEN' &&
          (def.manaCost.colored.GREEN ?? 0)>0 && !def.manaCost.generic && Object.keys(def.manaCost.colored).length===1);
        for (const rarity of ['COMMON','RARE','EPIC'] as const) {
          const pool=mono.filter(def=>def.rarity===rarity);
          const count=Math.min(4,pool.length);
          for (let n=0;n<count;n++) {
            const pick=nextInt(draft.rngState,pool.length);
            draft.rngState=pick.nextState;
            const [card]=pool.splice(pick.value,1);
            player.deck.push({cardId:card.id,instanceId:allocInstanceId(draft)});
          }
        }
        const shuffled=shuffleWithRng(player.deck,draft.rngState);
        draft.rngState=shuffled.nextState; player.deck=shuffled.items;
        player.hiddenZoneEpoch=(player.hiddenZoneEpoch??0)+1;
        break;
      }
      case 'DISCOUNT_RANDOM_HAND_COLOR': {
        const {color}=effect;
        const choices=player.hand.filter(card=>{
          const def=findCardDef(card.cardId);
          return def && !card.fixedManaPip && (withInstanceManaCost(def,card,draft,sourcePlayerId).manaCost.colored[color]??0)>0;
        });
        for (let i=0;i<effect.count&&choices.length;i++){
          const roll=nextInt(draft.rngState,choices.length);
          draft.rngState=roll.nextState;
          const [card]=choices.splice(roll.value,1);
          card.coloredManaDiscount={...card.coloredManaDiscount,[color]:(card.coloredManaDiscount?.[color]??0)+effect.amount};
        }
        break;
      }
      case 'RETURN_NAMED_GRAVE_TO_HAND': {
        const selected=player.graveyard.filter(card=>card.cardId===effect.cardId &&
          (card.graveyardOriginalOwnerId??sourcePlayerId)===sourcePlayerId).slice(0,effect.count);
        if (!selected.length) break;
        const ids=new Set(selected.map(card=>card.instanceId));
        player.graveyard=player.graveyard.filter(card=>!ids.has(card.instanceId));
        player.hand.push(...selected);
        events.push({id:allocEventId(draft),type:'GRAVEYARD_UPDATED',playerId:sourcePlayerId,count:player.graveyard.length,removedCardIds:selected.map(card=>card.cardId)});
        break;
      }
      case 'TAX_OWN_GRAVE_CREATURES': {
        let candidates=player.graveyard.filter(card=>findCardDef(card.cardId)?.type==='CREATURE');
        if(candidates.length>12) {
          const selected=[] as typeof candidates;
          for(let i=0;i<12;i++) {
            const roll=nextInt(draft.rngState,candidates.length);
            draft.rngState=roll.nextState;
            selected.push(candidates.splice(roll.value,1)[0]);
          }
          candidates=selected;
        }
        for (const card of candidates) {
          // Signed per-instance adjustment follows existing zone transitions and nets against discounts.
          card.coloredManaDiscount={...card.coloredManaDiscount,BLACK:(card.coloredManaDiscount?.BLACK??0)-effect.amount};
        }
        break;
      }
      case 'SHUFFLE_RANDOM_FOODS': {
        const food = WILD_FOOD_IDS.filter(id=>!findCardDef(id)?.retired);if(!food.length)break;
        const count = 1 + player.graveyard.filter(card => card.cardId === effect.perGraveCardId).length;
        for (let i = 0; i < count; i++) {
          const roll = nextInt(draft.rngState, food.length);
          draft.rngState = roll.nextState;
          player.deck.push({cardId:food[roll.value],instanceId:allocInstanceId(draft)});
        }
        const shuffled = shuffleWithRng(player.deck,draft.rngState);
        player.deck = shuffled.items;
        draft.rngState = shuffled.nextState;
        player.hiddenZoneEpoch = (player.hiddenZoneEpoch ?? 0) + 1;
        break;
      }

      case 'SHUFFLE_GENERATED_INTO_DECK': {
        if (!findCardDef(effect.cardId) || effect.count <= 0) break;
        for (let i=0; i<effect.count; i++) player.deck.push({cardId:effect.cardId,instanceId:allocInstanceId(draft)});
        const shuffled = shuffleWithRng(player.deck,draft.rngState);
        player.deck = shuffled.items;
        draft.rngState = shuffled.nextState;
        player.hiddenZoneEpoch = (player.hiddenZoneEpoch ?? 0) + 1;
        break;
      }
      case 'RECYCLE_NAMED_BUFF': {
        const returned = player.graveyard.filter(card=>card.cardId===effect.cardId);
        if (!returned.length) break;
        player.graveyard=player.graveyard.filter(card=>card.cardId!==effect.cardId);
        player.deck.push(...returned.map(card=>({...card,handAttackBonus:(card.handAttackBonus??0)+effect.attack,handHealthBonus:(card.handHealthBonus??0)+effect.health})));
        const shuffled=shuffleWithRng(player.deck,draft.rngState);
        player.deck=shuffled.items;
        draft.rngState=shuffled.nextState;
        player.hiddenZoneEpoch=(player.hiddenZoneEpoch??0)+1;
        events.push({id:allocEventId(draft),type:'GRAVEYARD_UPDATED',playerId:sourcePlayerId,
          count:player.graveyard.length,removedCardIds:returned.map(card=>card.cardId)});
        break;
      }
      case 'CLUMSY_DRAW': {
        const extra=nextInt(draft.rngState,100);
        const discard=nextInt(extra.nextState,100);
        draft.rngState=discard.nextState;
        const drawn=drawCards(draft,sourcePlayerId,extra.value<20?4:3,events);
        if (discard.value<80) {
          const cleared=new Set(drawn.map(card=>card.instanceId));
          player.hand=player.hand.filter(card=>!cleared.has(card.instanceId));
          for (const card of drawn){addCardToGraveyard(draft,sourcePlayerId,card,events,false);gbrRedDiscard(draft,sourcePlayerId,card,events);noteTofuDiscard(draft,sourcePlayerId,card,events);}
        }
        break;
      }
      case 'RANDOM_BLOOD_VIAL': {
        const ref: TargetRef | undefined = effect.alwaysSelf ? {kind:'HERO',playerId:sourcePlayerId} : target;
        if (!ref || effect.maxAmount < 1) break;
        const outcome = nextInt(draft.rngState, 2);
        const power = nextInt(outcome.nextState, effect.maxAmount);
        draft.rngState = power.nextState;
        if (outcome.value === 0) healTarget(draft,sourcePlayerId,cardDef.id,ref,power.value+1,events);
        else applyDamage(draft,sourcePlayerId,sourceInstanceId,cardDef.id,ref,power.value+1,events);
        break;
      }
      case 'DRAIN_TARGET': {
        if (effect.onlyAt && draft.timeOfDay !== effect.onlyAt) break;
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
              cardDef.id==='dec13-green-012'&&!hasHydraName(findCardDef(found.minion.cardId)),
              undefined,
              events,
            );
          }
        }
        break;
      }

      case 'REDUCE_ATTACK': {
        const selected = target?.kind === 'MINION' ? findMinionOnBoard(draft, target.instanceId)?.minion : undefined;
        const board = [...getBoardMinions(player),...getBoardMinions(enemy)];
        const targets = effect.target === 'ALL_ENEMY_MINIONS' ? getBoardMinions(enemy)
          : effect.target === 'HIGHEST_ATTACK_ENEMIES' ? getBoardMinions(enemy)
              .filter(m => getEffectiveCreatureStats(draft, m).health > 0)
              .sort((a,b) => getEffectiveCreatureStats(draft,b).attack - getEffectiveCreatureStats(draft,a).attack || a.slotIndex-b.slotIndex)
              .slice(0,2)
          : effect.target === 'BLOCKED_ENEMY_ATTACKERS' ? getBoardMinions(enemy).filter(m =>
              draft.combat?.attackingPlayer === opponentId && draft.combat.blockedSnapshot[m.instanceId])
          : effect.target === 'BLEEDING_ENEMIES' ? getBoardMinions(enemy).filter(m => m.statuses.bleeding > 0)
          : effect.target === 'ENEMY_FLANKS' ? getBoardMinions(enemy).filter(m => isFlankSlot(m.slotIndex))
          : effect.target === 'ENEMY_CENTER_AND_FLANKS' ? getBoardMinions(enemy).filter(m => isCenterSlot(m.slotIndex) || isFlankSlot(m.slotIndex))
          : effect.target === 'BOTH_ROWS' ? board
          : effect.target === 'BOTH_FLANKS' ? board.filter(m=>isFlankSlot(m.slotIndex))
          : effect.target === 'TARGET_AND_ALLIED_NEIGHBORS' && selected
            ? getBoardMinions(draft.players[selected.ownerId]).filter(m=>Math.abs(m.slotIndex-selected.slotIndex)<=1)
            : selected ? [selected] : [];
        const amount = ((draft.timeOfDay === 'NIGHT' ? effect.nightAmount : undefined) ?? effect.amount)
          * (effect.perDeclaredFriendlyAttacker
            ? (draft.combat?.attackingPlayer === sourcePlayerId ? draft.combat.attackers.length : 0)
            : 1);
        if (amount <= 0) break;
        const replacementKey = effect.replaceSameCard ? `${sourcePlayerId}:${cardDef.id}` : undefined;
        if (replacementKey) {
          const affected = effect.target === 'ALL_ENEMY_MINIONS'
            ? [...targets, ...enemy.phasedOut.map(({ minion }) => minion)]
            : effect.target === 'BOTH_ROWS' ? [...targets,...player.phasedOut.map(p=>p.minion),...enemy.phasedOut.map(p=>p.minion)] : targets;
          for (const minion of affected) {
            const retained = minion.timedAttackReductions?.filter((entry) => entry.replacementKey !== replacementKey);
            if (retained?.length) minion.timedAttackReductions = retained;
            else delete minion.timedAttackReductions;
          }
        }
        for (const minion of targets) {
          if (minion.health <= 0 || getEffectiveCreatureStats(draft, minion).health <= 0) continue;
          if (effect.duration === 'COMBAT') {
            if (!draft.combat || draft.turnStep !== 'COMBAT_TRICKS') break;
            const reductions = draft.combat.attackReductions ??= {};
            reductions[minion.instanceId] = (reductions[minion.instanceId] ?? 0) + amount;
          } else if (effect.duration === 'TURN') {
            const previous = minion.turnAttackReduction?.turnNumber === draft.turnNumber
              ? minion.turnAttackReduction.amount : 0;
            minion.turnAttackReduction = { turnNumber: draft.turnNumber, amount: previous + amount };
          } else {
            // Alternate turns globally. A cast during the owner's current turn
            // expires at the end of their following turn, not their current one.
            const throughTurn = effect.duration === 'FOUR_TURNS'
              ? draft.turnNumber + 3 // Current turn plus the next three global turns.
              : effect.duration === 'UNTIL_CASTER_START'
                ? draft.turnNumber + (draft.activePlayer === sourcePlayerId ? 1 : 0)
                : draft.turnNumber + (draft.activePlayer === minion.ownerId ? 2 : 1);
            minion.timedAttackReductions = [...(minion.timedAttackReductions ?? []), {
              throughTurn, amount, ...(replacementKey ? { replacementKey } : {}),
            }];
          }
        }
        break;
      }

      case 'COMBAT_ARMOR_WITH_ZERO_ATTACK': {
        if (!draft.combat || draft.turnStep !== 'COMBAT_TRICKS' || target?.kind !== 'MINION') break;
        const minion = findMinionOnBoard(draft, target.instanceId)?.minion;
        if (!minion) break;
        (draft.combat.zeroAttackIds ??= []).push(minion.instanceId);
        if(cardDef.type==='CREATURE')break;
        minion.timedArmor = [...(minion.timedArmor ?? []), { throughTurn: draft.turnNumber, amount: effect.amount, expiresAfterCombat: true }];
        gainArmor(draft, sourcePlayerId, target, effect.amount, events);
        break;
      }

      case 'TIMED_KEYWORD':
      case 'COMBAT_HEALTH_BUFF':
      case 'TIMED_CREATURE_ARMOR':
      case 'ARMOR_HERO_IF_TARGET_KEYWORD': {
        if (target?.kind !== 'MINION') break;
        const minion = findMinionOnBoard(draft, target.instanceId)?.minion;
        if (!minion) break;
        if (effect.type === 'TIMED_KEYWORD') {
          const throughTurn = effect.duration === 'NEXT_OWNER_TURN'
            ? draft.turnNumber + (draft.activePlayer === minion.ownerId ? 2 : 1)
            : draft.turnNumber + (effect.duration === 'TWO_GLOBAL_TURNS' || draft.activePlayer === sourcePlayerId ? 1 : 0);
          minion.timedKeywords = [...(minion.timedKeywords ?? []), {
            throughTurn, keyword: effect.keyword, operation: effect.operation,
          }];
        } else if (effect.type === 'COMBAT_HEALTH_BUFF') {
          if (!draft.combat || draft.turnStep !== 'COMBAT_TRICKS') break;
          const priorMax = minion.maxHealth;
          buffCreature(draft, minion, 0, effect.amount, false, undefined, events);
          const increase = minion.maxHealth - priorMax;
          if (increase) minion.combatHealthBonus = (minion.combatHealthBonus ?? 0) + increase;
          if (effect.flankHeal && isFlankSlot(minion.slotIndex)) {
            healTarget(draft, sourcePlayerId, cardDef.id, target, effect.flankHeal, events);
          }
        } else if (effect.type === 'TIMED_CREATURE_ARMOR') {
          if(cardDef.type==='CREATURE')break;
          if (effect.atCasterTurnEnd) {
            const atTurn = draft.turnNumber + (draft.activePlayer === sourcePlayerId ? 0 : 1);
            minion.pendingEndTurnArmor = [...(minion.pendingEndTurnArmor ?? []), {
              atTurn, ownerId: sourcePlayerId, amount: effect.amount,
            }];
            break;
          }
          const throughTurn = draft.turnNumber +
            (effect.duration === 'UNTIL_CASTER_TURN' && draft.activePlayer === sourcePlayerId ? 1 : 0);
          minion.timedArmor = [...(minion.timedArmor ?? []), { throughTurn, amount: effect.amount }];
          gainArmor(draft, sourcePlayerId, target, effect.amount, events);
        } else if (getEffectiveCreatureStats(draft, minion).keywords.includes(effect.keyword)) {
          gainArmor(draft, sourcePlayerId, { kind: 'HERO', playerId: sourcePlayerId }, effect.amount, events);
        }
        break;
      }

      case 'TEMP_BUFF_MINION': {
        if (target && target.kind === 'MINION') {
          const found = findMinionOnBoard(draft, target.instanceId);
          if (found) {
            const times=effect.scaleByFriendlyBoard?getBoardMinions(player).length:1;
            buffCreature(
              draft,
              found.minion,
              effect.attack * times,
              effect.health * times,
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
        for (const minion of [...getBoardMinions(player), ...(effect.includeEnemies ? getBoardMinions(enemy) : [])]) {
          const before=minion.tempHealthBonus;
          buffCreature(
            draft,
            minion,
            effect.attack,
            effect.health,
            temporary,
            effect.grantKeywords,
            events,
          );
          if (temporary && effect.expireGrantedHealth) {
            minion.expireGrantedHealth=(minion.expireGrantedHealth??0)+minion.tempHealthBonus-before;
          }
        }
        break;
      }

      case 'DRAW_MATCHING_DECK': {
        for (let n=0; n<effect.count; n++) {
          const indices=player.deck.flatMap((card,index)=>{
            const def=findCardDef(card.cardId);
            return def && !def.autoCastOnDraw && !edenBlocksCard(draft,sourcePlayerId,card.cardId)
              && effect.cardTypes.includes(def.type) && def.cost<=effect.maxCost
              && (!effect.color || (def.manaCost.colored[effect.color] ?? 0)>0) ? [index] : [];
          });
          if (!indices.length) break;
          let pick=0;
          if (effect.random) {
            const roll=nextInt(draft.rngState,indices.length);
            draft.rngState=roll.nextState;
            pick=roll.value;
          }
          const card=player.deck[indices[pick]];
          if (effect.discount && (withInstanceManaCost(getCardDef(card.cardId),card,draft,sourcePlayerId).manaCost.colored[effect.discount.color]??0)>0) {
            const {color,amount}=effect.discount;
            card.coloredManaDiscount={...card.coloredManaDiscount,[color]:(card.coloredManaDiscount?.[color]??0)+amount};
          }
          drawCards(draft,sourcePlayerId,1,events,indices[pick]);
          player.hiddenZoneEpoch=(player.hiddenZoneEpoch??0)+1;
        }
        break;
      }
      case 'DRAW_CARDS': {
        if (effect.minMaxMana && player.maxManaPool[effect.minMaxMana.color] < effect.minMaxMana.amount) break;
        if (effect.minGraveResource && player.resources[effect.minGraveResource.color] < effect.minGraveResource.amount) break;
        const drawn=drawCards(draft, sourcePlayerId, effect.count, events, effect.fromBottom ? 'BOTTOM' : 0);
        if(cardDef.id==='ex-neutral-036')ledgerDrawn+=drawn.length;
        break;
      }

      case 'DRAW_CARDS_WITH_RED_EXPIRY': {
        const drawn = drawCards(draft, sourcePlayerId, effect.count, events);
        if (drawn.length > 0) {
          // Only one of the cards from this specific draw receives the mark.
          const roll = nextInt(draft.rngState, drawn.length);
          draft.rngState = roll.nextState;
          drawn[roll.value].expiresAtTurn = draft.turnNumber + effect.turns;
        }
        break;
      }

      case 'DRAW_AND_MARK_BORROWED_EMBER': {
        const drawn = drawCards(draft, sourcePlayerId, effect.count, events);
        if (drawn.length) {
          const roll = nextInt(draft.rngState, drawn.length);
          draft.rngState = roll.nextState;
          applyHandBurnMark(draft, sourcePlayerId, drawn[roll.value], 'BORROWED');
        }
        break;
      }

      case 'TRAIN_MARKED_HAND_CREATURE': {
        if (draft.phase === 'PLAYING' && player.hand.some(canChooseForgeDrill)) {
          if (draft.pendingDrawHandChoice) throw new Error('A hand choice is already pending');
          draft.pendingDrawHandChoice = { playerId: sourcePlayerId, destination: 'FORGE_DRILL', sourceInstanceId };
          syncActiveClockPlayer(draft);
        }
        break;
      }

      case 'DRAW_THEN_CHOOSE_HAND_CARD': {
        if (draft.pendingDrawHandChoice) {
          throw new Error('A draw hand choice is already pending');
        }
        const drawn=drawCards(draft, sourcePlayerId, effect.count, events);
        const eligible=drawn.filter(c=>player.hand.some(h=>h.instanceId===c.instanceId)).map(c=>c.instanceId);
        if (draft.phase === 'PLAYING' && (effect.drawnOnly?eligible.length:player.hand.length) > 0) {
          draft.pendingDrawHandChoice = {
            playerId: sourcePlayerId,
            destination: effect.destination,
            ...(effect.drawnOnly&&{eligibleInstanceIds:eligible}),
            sourceInstanceId,
          };
          syncActiveClockPlayer(draft);
        }
        break;
      }

      case 'DRAW_HIGHEST_CREATURE_BOTH_SIDES': {
        for (const ownerId of [sourcePlayerId, getOpponentId(sourcePlayerId)]) {
          const owner = draft.players[ownerId];
          let highest = -1;
          let tied: number[] = [];
          owner.deck.forEach((card,index)=>{
            const def = findCardDef(card.cardId);
            if (!def) return;
            const cost = withInstanceManaCost(def,card).cost;
            if (cost > highest) { highest = cost; tied = [index]; }
            else if (cost === highest) tied.push(index);
          });
          if (!tied.length) continue;
          const select = (count: number) => {
            if (count === 1) return 0;
            const roll = nextInt(draft.rngState,count);
            draft.rngState = roll.nextState;
            return roll.value;
          };
          const index = tied[select(tied.length)];
          const [drawn] = drawCards(draft,ownerId,1,events,index);
          owner.hiddenZoneEpoch = (owner.hiddenZoneEpoch ?? 0) + 1;
          if (!drawn) continue;
          const cost = withInstanceManaCost(getCardDef(drawn.cardId),drawn).manaCost;
          const colors = MANA_COLOR_ORDER.filter(color=>(cost.colored[color] ?? 0)>0);
          if (!colors.length) continue;
          const color = colors[select(colors.length)];
          drawn.coloredManaDiscount = {...drawn.coloredManaDiscount,
            [color]:(drawn.coloredManaDiscount?.[color] ?? 0)+Math.min(2,cost.colored[color]!)};
        }
        break;
      }

      case 'FETCH_OR_GENERATE_DISCOUNTED_CREATURE': {
        const index = player.deck.findIndex(c=>c.cardId === effect.deckCardId);
        const card: CardInstance = index < 0
          ? {instanceId:allocInstanceId(draft),cardId:effect.generatedCardId}
          : player.deck.splice(index,1)[0];
        if (index >= 0) player.hiddenZoneEpoch = (player.hiddenZoneEpoch ?? 0) + 1;
        card.coloredManaDiscount = {...card.coloredManaDiscount,
          [effect.color]:(card.coloredManaDiscount?.[effect.color] ?? 0)+2};
        player.hand.push(card);
        if (index >= 0) events.push({id:allocEventId(draft),type:'CARD_DRAWN',playerId:sourcePlayerId,
          cardId:card.cardId,instanceId:card.instanceId,handCount:player.hand.length,deckRemaining:player.deck.length});
        break;
      }

      case 'SCHEDULE_DRAW_CARDS': {
        (player.scheduledDraws ??= []).push({
          dueTurn: draft.turnNumber + effect.turns,
          count: effect.count,
        });
        break;
      }

      case 'COOK_RANDOM_MEAT': {
        const chef = findMinionOnBoard(draft, sourceInstanceId)?.minion;
        if (!chef || chef.ownerId !== sourcePlayerId) break;
        const roll = nextInt(draft.rngState, 3);
        draft.rngState = roll.nextState;
        if (roll.value === 2) {
          // Burnt meat is an immediate mishap, rather than an extra inert card.
          applyDamage(draft, sourcePlayerId, sourceInstanceId, cardDef.id,
            { kind: 'HERO', playerId: sourcePlayerId }, getEffectiveCreatureStats(draft, chef).attack, events);
        } else {
          const cardId = roll.value === 0 ? effect.rawCardId : effect.excellentCardId;
          if (findCardDef(cardId)) player.hand.push({ instanceId: allocInstanceId(draft), cardId });
        }
        break;
      }

      case 'TRANSFORM_MEAT_IN_HAND': {
        if (!findCardDef(effect.intoCardId)) break;
        player.hand = player.hand.map(instance => {
          const current = findCardDef(instance.cardId);
          return current?.type === 'SORCERY' && current.name.includes('เนื้อ')
            ? { ...instance, cardId: effect.intoCardId }
            : instance;
        });
        break;
      }

      case 'ADD_GENERATED_CARD_TO_HAND': {
        if (!findCardDef(effect.cardId)||edenBlocksCard(draft,sourcePlayerId,effect.cardId)) break;
        for (let i=0;i<(effect.count ?? 1);i++) {
          player.hand.push({ instanceId: allocInstanceId(draft), cardId: effect.cardId });
        }
        break;
      }

      case 'SUMMON_TOKEN': {
        if (effect.ifAnyCreatureDiedThisTurn && ![player,enemy].some(p=>p.lastCreatureDeathTurn === draft.turnNumber)) break;
        const count=effect.scaleByFriendlyBoard?Math.min(effect.count,getBoardMinions(player).length):
          effect.count+(effect.plusPerOwnGraveCopy ? player.graveyard.filter(c=>c.cardId===cardDef.id).length : 0);
        if (effect.buffSameCardIfNoSlot && chooseFreeBoardSlot(player) === undefined) {
          const options = getBoardMinions(player).filter(minion => minion.cardId === effect.tokenCardId && minion.health > 0);
          if (options.length) {
            const roll = nextInt(draft.rngState, options.length);
            draft.rngState = roll.nextState;
            buffCreature(draft,options[roll.value],1,1,false,undefined,events);
          }
          break;
        }
        const tokenDef = getCardDef(effect.tokenCardId);
        const summoner = findMinionOnBoard(draft, sourceInstanceId);
        let preferredSlot =
          summoner && summoner.ownerId === sourcePlayerId ? summoner.index + 1 : undefined;

        for (let i = 0; i < count; i++) {
          const slot = chooseFreeBoardSlot(player, preferredSlot);
          if (slot === undefined) {
            if(tokenDef.id===GRAVE_SKELETON)necropolisOverflow(draft,sourcePlayerId,events,count-i);if(isTofuCreatureDef(tokenDef))changeTofuPoints(player,count-i);break;
          }
          const tokenId = allocInstanceId(draft);
          placeMinionInSlot(
            draft,
            sourcePlayerId,
            tokenDef,
            tokenId,
            slot,
            { isToken: true, tokenSource: effect.useSummonedCardWear ? { ...cardDef, combatWear: undefined } : cardDef },
            events,
          );
          if (effect.resolveEntryEffects) {
            if(tokenDef.id==='ccr-black-022'){
              // Each summoned Attendant picks its own enemy; the same enemy can be marked twice.
              const ids=getBoardMinions(enemy).filter(m=>!m.diveState&&m.health>0).map(m=>m.instanceId);
              queueW7Choice(draft,sourcePlayerId,tokenDef.id,tokenId,ids,1,'MANOR_MARK_THREE',{casterMustMaximize:true});
            }else{
              const nested = resolveEffects(draft,sourcePlayerId,tokenDef,tokenId,undefined,events);
              for (const id of nested) destroyMarked.add(id);
            }
          }
          preferredSlot = slot + 1;
        }
        break;
      }

      case 'AFFECT_FILTERED_CREATURES': {
        const rows = effect.scope === 'FRIENDLY' ? [player] : effect.scope === 'ENEMY' ? [enemy] : [player, enemy];
        const targets = rows.flatMap(getBoardMinions).filter(minion => {
          const stats = getEffectiveCreatureStats(draft, minion);
          const filter = effect.filter;
          return (filter.maxAttack === undefined || stats.attack <= filter.maxAttack)
            && (!filter.notLegendary || findCardDef(minion.cardId)?.rarity!=='LEGENDARY')
            && (filter.maxCurrentHp === undefined || stats.health <= filter.maxCurrentHp)
            && (filter.minCurrentHp === undefined || stats.health >= filter.minCurrentHp)
            && (filter.status === undefined || minion.statuses[filter.status] >= (filter.minStatusStacks ?? 1))
            && (!filter.anyStatus || filter.anyStatus.some(status=>minion.statuses[status]>0))
            && (!filter.flank || isFlankSlot(minion.slotIndex))
            && (!filter.center || isCenterSlot(minion.slotIndex))
            && (!filter.centerOrFlank || isCenterSlot(minion.slotIndex) || isFlankSlot(minion.slotIndex))
            && (!filter.keyword || stats.keywords.includes(filter.keyword));
        });
        // Snapshot all eligible creatures first. Individual resolution cannot
        // retroactively change who was selected for this single area effect.
        let killedByDamage = 0;
        for (const minion of targets) {
          const ref: TargetRef = {kind:'MINION',instanceId:minion.instanceId};
          const action = effect.action;
          if (action.kind === 'DAMAGE') {
            const alive = minion.health > 0 && getEffectiveCreatureStats(draft,minion).health > 0;
            applyDamage(draft, sourcePlayerId, sourceInstanceId, cardDef.id, ref, action.amount, events);
            if (action.flamePerKilled && alive && (minion.health <= 0 || getEffectiveCreatureStats(draft,minion).health <= 0)) killedByDamage++;
          }
          else if (action.kind === 'STATUS') applyStatus(draft, sourcePlayerId, ref, action.status, action.amount, events, damageFromThisEffect(ref));
          else if(action.kind === 'BOUNCE') bounceCreature(draft,minion.instanceId,events);
          else markDestroyedByCard(minion.instanceId);
        }
        if (effect.action.kind === 'DAMAGE' && effect.action.flamePerKilled && killedByDamage) {
          resolveEffects(draft,sourcePlayerId,cardDef,sourceInstanceId,undefined,events,0,
            [{type:'GAIN_GRAVEYARD_RESOURCE',color:'RED',amount:killedByDamage*effect.action.flamePerKilled}]);
        }
        if (effect.action.kind === 'DESTROY' && effect.action.resolveTogether) {
          resolveDeaths(draft, events, new Set(targets.map(minion=>minion.instanceId)));
          for(const minion of targets) destroyMarked.delete(minion.instanceId);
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
          manaCapFor(player,primaryColor),
          player.manaPool[primaryColor] + effect.amount,
        );
        emitManaUpdated(draft, sourcePlayerId, events);
        break;
      }

      case 'GAIN_MAX_MANA': {
        const primaryColor: ManaColor = player.deckColors[0] ?? player.hero.color;
        player.maxManaPool[primaryColor] = Math.min(
          manaCapFor(player,primaryColor),
          player.maxManaPool[primaryColor] + effect.amount,
        );
        player.manaPool[primaryColor] = Math.min(
          manaCapFor(player,primaryColor),
          player.manaPool[primaryColor] + effect.amount,
        );
        emitManaUpdated(draft, sourcePlayerId, events);
        break;
      }

      case 'HOLD_CREATURE_TIME': {
        const minion = target?.kind === 'MINION' ? findMinionOnBoard(draft,target.instanceId)?.minion : undefined;
        if (minion) minion.heldTime = {timeOfDay:draft.timeOfDay,
          throughTurn:draft.turnNumber + (draft.activePlayer === minion.ownerId ? 1 : 0)};
        break;
      }

      case 'FLANKS_STRIKE_ADJACENT': {
        const hits = ([ [0, 1], [6, 5] ] as const).flatMap(([outer, inner]) => {
          const a = enemy.board[outer];
          const b = enemy.board[inner];
          if (!a || !b) return [];
          return [
            { source: a, target: b, amount: getEffectiveCreatureStats(draft,a).attack },
            { source: b, target: a, amount: getEffectiveCreatureStats(draft,b).attack },
          ];
        });
        // Snapshot both attacks before applying either; a lethal first hit does not cancel its return hit.
        for (const {source,target: victim,amount} of hits) {
          applyDamage(draft,opponentId,source.instanceId,source.cardId,{kind:'MINION',instanceId:victim.instanceId},amount,events,{nonCard:true});
        }
        break;
      }

      case 'GRANT_POISON': {
        const ally = target?.kind === 'MINION' ? findMinionOnBoard(draft,target.instanceId)?.minion : undefined;
        if (ally?.ownerId === sourcePlayerId) ally.poisonGrantOwnerTurns = WET_OWNER_TURNS;
        break;
      }

      case 'RALLY_ALLIES': {
        for (const minion of getBoardMinions(player)) {
          setCreatureTapped(draft,sourcePlayerId,minion,false,events);
          minion.statuses.sleep = 0;
          buffCreature(draft,minion,0,effect.health,true,undefined,events);
        }
        break;
      }

      case 'SHUFFLE_CREATURE_ECHOES': {
        const minion = target?.kind === 'MINION' ? findMinionOnBoard(draft,target.instanceId)?.minion : undefined;
        const id = minion ? 'glo-echo-' + minion.cardId.replace(/^glo-echo-/, '') : '';
        if (!findCardDef(id)) break;
        for (let i=0; i<effect.count; i++) player.deck.push({cardId:id,instanceId:allocInstanceId(draft)});
        const shuffled = shuffleWithRng(player.deck,draft.rngState);
        player.deck = shuffled.items;
        draft.rngState = shuffled.nextState;
        player.hiddenZoneEpoch = (player.hiddenZoneEpoch ?? 0) + 1;
        break;
      }

      case 'TAKE_NAMED_CARDS': {
        if(effect.fromDeck&&effect.fallbackDrawCount&&!player.deck.some(c=>c.cardId===effect.cardId)){
          drawCards(draft,sourcePlayerId,effect.fallbackDrawCount,events);
          break;
        }
        for (let i = 0; i < effect.count; i++) {
          const index = effect.fromDeck ? player.deck.findIndex(c => c.cardId === effect.cardId) : -1;
          if (effect.fromDeck && index < 0) break;
          const card = index < 0 ? {cardId:effect.cardId,instanceId:allocInstanceId(draft)} : player.deck.splice(index,1)[0];
          player.hand.push(card);
          if (index >= 0) player.hiddenZoneEpoch = (player.hiddenZoneEpoch ?? 0) + 1;
          events.push({ id:allocEventId(draft), type:'CARD_DRAWN', playerId:sourcePlayerId, cardId:card.cardId, instanceId:card.instanceId, handCount:player.hand.length, deckRemaining:player.deck.length });
        }
        break;
      }

      case 'SCHEDULE_ECHO_CREATURE': {
        const minion = target?.kind === 'MINION' ? findMinionOnBoard(draft,target.instanceId)?.minion : undefined;
        if (minion) (player.pendingCreatureEchoes ??= []).push(minion.cardId.replace(/^glo-echo-/, ''));
        break;
      }

      case 'MARK_ALLY_DEATH_SUMMON': {
        for (const minion of getBoardMinions(player)) {
          minion.allyDeathSummons = [...(minion.allyDeathSummons ?? []), {sourceId:sourceInstanceId,cardId:effect.tokenCardId,limit:effect.limit,sourceCardId:cardDef.id}];
        }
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

      case 'SEARING_CENTER_BURN': {
        (draft.searingCenterAuras ??= []).push({
          sourcePlayerId, throughTurn:draft.turnNumber + 1, seenInstanceIds:[],
        });
        for (const owner of Object.values(draft.players)) {
          for (const minion of getBoardMinions(owner)) applySearingCenter(draft, minion, events);
        }
        break;
      }

      case 'EXILE_SELECTED_DRAW': {
        if (draft.pendingBoardKeepChoice || draft.pendingDrawHandChoice) throw new Error('A choice is already pending');
        if (!getBoardMinions(player).length) break;
        draft.pendingBoardKeepChoice = {
          casterId: sourcePlayerId, playerId: sourcePlayerId, sourceInstanceId,
          outcome: 'EXILE_SELECTED_DRAW', limit: 4, casterCardId: cardDef.id,
        };
        syncActiveClockPlayer(draft);
        break;
      }

      case 'BOTH_CHOOSE_SURVIVORS': {
        if (draft.pendingBoardKeepChoice || draft.pendingDrawHandChoice) throw new Error('A choice is already pending');
        draft.pendingBoardKeepChoice = {
          casterId: sourcePlayerId, playerId: sourcePlayerId, sourceInstanceId,
          outcome: effect.outcome, limit: effect.limit, opponentMustMaximize: effect.opponentMustMaximize,
          casterMustMaximize: effect.casterMustMaximize, damage: effect.damage, casterCardId: cardDef.id,
        };
        if ((effect.outcome === 'BOTTOM_SELECTED' &&
              !getBoardMinions(player).some(m => getEffectiveCreatureStats(draft,m).attack >= 4))
          || (effect.outcome === 'BOUNCE_HIGHEST' && !getBoardMinions(player).some(m => findCardDef(m.cardId)?.collectible))
          || (effect.outcome === 'BOUNCE_NONLEGENDARY' && !getBoardMinions(player).some(isNonLegendaryBounceCandidate))) {
          const opponentHasCandidate = effect.outcome === 'BOTTOM_SELECTED'
            ? getBoardMinions(enemy).some(m => getEffectiveCreatureStats(draft, m).attack >= 4)
            : effect.outcome === 'BOUNCE_NONLEGENDARY'
              ? getBoardMinions(enemy).some(isNonLegendaryBounceCandidate)
              : getBoardMinions(enemy).some(m => findCardDef(m.cardId)?.collectible);
          if (!opponentHasCandidate) {
            delete draft.pendingBoardKeepChoice;
          } else {
            draft.pendingBoardKeepChoice.playerId = opponentId;
            draft.pendingBoardKeepChoice.casterKept = [];
            draft.clock.turnRemainingMs = TURN_GUIDELINE_MS;
            syncActiveClockPlayer(draft);
          }
        }
        break;
      }

      case 'PUT_CREATURE_UNDER_DECK': {
        if (target?.kind !== 'MINION') break;
        const found = findMinionOnBoard(draft, target.instanceId);
        if (!found) break;
        if (found.minion.soulHarvestSpent) {
          exileCreature(draft, found.minion.instanceId, events);
          break;
        }
        const {ownerId, minion, index} = found;
        const owner = draft.players[ownerId];
        owner.board[index] = null;
        if(isMidasWorker(minion.cardId))changeMidasRebel(owner,1);
        removeCreatureFromCombatTracking(draft, minion.instanceId);
        const bottomed = findCardDef(minion.cardId)?.collectible === true;
        if (bottomed) {
          owner.deck.push({instanceId: minion.instanceId, cardId: boardCardIdInOtherZone(minion.coreWhiteSpiritOriginalId??minion.cardId),...(minion.midasCoatingCost!==undefined&&{midasCoatingCost:minion.midasCoatingCost}), ...(minion.gbrXinglingMask!==undefined&&{gbrXinglingMask:minion.gbrXinglingMask}),...(minion.gbrXinglingUsedTurn!==undefined&&{gbrXinglingUsedTurn:minion.gbrXinglingUsedTurn}), ...(minion.coloredManaDiscount && {coloredManaDiscount: {...minion.coloredManaDiscount}}),...(minion.coreWhiteGenericCost!==undefined&&{coreWhiteGenericCost:minion.coreWhiteGenericCost}),...(minion.fixedManaPip&&{fixedManaPip:minion.fixedManaPip})});
          owner.hiddenZoneEpoch = (owner.hiddenZoneEpoch ?? 0) + 1;
        }
        events.push({id: allocEventId(draft), type: 'CREATURE_LEFT_BOARD', ownerId,
          instanceId: minion.instanceId, cardId: minion.cardId,
          destination: bottomed ? 'DECK_BOTTOM' : 'DISSIPATED'});
        break;
      }

      case 'MOVE_CREATURE_ADJACENT': {
        if (target?.kind !== 'MINION' || selectedSlot === undefined) break;
        const found = findMinionOnBoard(draft, target.instanceId);
        if (!found || (!effect.anyEmptySlot && !effect.edgeOnly && Math.abs(found.index - selectedSlot) !== 1)) break;
        if(effect.edgeOnly&&!getAdjacentMoveSlots(draft,target,cardDef).includes(selectedSlot))break;
        const other=effect.frostSwap?draft.players[found.ownerId].board[selectedSlot]:undefined;
        if(other&&!getAdjacentMoveSlots(draft,target,cardDef).includes(selectedSlot))break;
        if(!other&&!isBoardSlotAvailable(draft.players[found.ownerId],selectedSlot))break;
        const board = draft.players[found.ownerId].board;
        // Finish both position changes before enforcing position-dependent effects.
        board[found.index] = other??null;
        board[selectedSlot] = found.minion;
        found.minion.slotIndex = selectedSlot;
        if(other){
          other.slotIndex=found.index;
          events.push({id:allocEventId(draft),type:'CREATURE_MOVED',ownerId:found.ownerId,instanceId:other.instanceId,cardId:other.cardId,fromSlot:selectedSlot,toSlot:found.index});
          applySearingCenter(draft,other,events);
          grantFirstFlankEntry(draft,other,events);
        }
        events.push({id: allocEventId(draft), type: 'CREATURE_MOVED', ownerId: found.ownerId,
          instanceId: found.minion.instanceId, cardId: found.minion.cardId,
          fromSlot: found.index, toSlot: selectedSlot});
        applySearingCenter(draft, found.minion, events);
        grantFirstFlankEntry(draft,found.minion,events);
        if(cardDef.type!=='CREATURE')gainArmor(draft, sourcePlayerId, target, effect.armor, events);
        break;
      }

      case 'BOUNCE_MINION': {
        if (target && target.kind === 'MINION') {
          const found = findMinionOnBoard(draft, target.instanceId);
          const owner = found?.ownerId;
          const beforeBounce = events.length;
          bounceCreature(draft, target.instanceId, events);
          const returned = events.slice(beforeBounce).some(e=>e.type==='CREATURE_BOUNCED' && e.instanceId===target.instanceId && !e.burned);
          if (owner && effect.permanentColoredDiscount) {
            const returned = draft.players[owner].hand.find(c => c.instanceId === target.instanceId);
            if (returned) {
              const remainingCost = withInstanceManaCost(getCardDef(returned.cardId), returned).manaCost;
              const remainingPips = remainingCost.colored;
              const discounts = { ...returned.coloredManaDiscount };
              let remainingDiscount = effect.permanentColoredDiscount;
              for (const color of MANA_COLOR_ORDER) {
                const save = Math.min(remainingPips[color] ?? 0, remainingDiscount);
                if (save) discounts[color] = (discounts[color] ?? 0) + save;
                remainingDiscount -= save;
                if (!remainingDiscount) break;
              }
              const saveGeneric = Math.min(remainingCost.generic, remainingDiscount);
              if (saveGeneric) discounts.GENERIC = (discounts.GENERIC ?? 0) + saveGeneric;
              if (Object.keys(discounts).length) returned.coloredManaDiscount = discounts;
            }
          }
          const drawn = owner && effect.ownerDraws ? drawCards(draft, owner, effect.ownerDraws, events).length : 0;
          if(cardDef.id==='ex-neutral-035' && found && owner)
            events.push({id:allocEventId(draft),type:'ARMORY_RETURN_RESOLVED',playerId:sourcePlayerId,instanceId:sourceInstanceId,ownerId:owner,slot:found.index,returned,drawn});
        }
        break;
      }

      case 'QUEEN_YELLOW_BLESSING': {
        player.queenYellowCreatureBonus = (player.queenYellowCreatureBonus ?? 0) + 5;
        const creatures = [...getBoardMinions(player), ...player.phasedOut.map(entry => entry.minion)];
        for (const minion of creatures) {
          if (isQueenYellowCreature(findCardDef(minion.cardId))) buffCreature(draft,minion,5,5,false,undefined,events);
        }
        break;
      }

      case 'EXCALIBUR_CHOICE':
        offerExcaliburChoice(draft,sourcePlayerId,sourceInstanceId);
        break;

      case 'DESTROY_MINION': {
        if (target && target.kind === 'MINION') {
          markDestroyedByCard(target.instanceId);
        }
        break;
      }

      case 'REMOVE_CREATURE_ARMOR': {
        if (target?.kind !== 'MINION') break;
        const found = findMinionOnBoard(draft, target.instanceId);
        if (!found) break;
        const amount = Math.min(found.minion.armor, Math.max(0, effect.amount));
        if (amount <= 0) break;
        consumeArmor(found.minion, amount);
        events.push({
          id: allocEventId(draft), type: 'ARMOR_REMOVED', sourcePlayerId,
          target, amount, newArmor: found.minion.armor,
        });
        break;
      }

      case 'MILLION_YEAR_AMBER_CONSUME': {
        if(effect.count<1||effect.count>millionYearAmberLimit(player))break;
        const removed=player.graveyard.filter(c=>c.cardId===MILLION_YEAR_AMBER).slice(0,effect.count);
        const removedIds=new Set(removed.map(c=>c.instanceId));
        player.graveyard=player.graveyard.filter(c=>!removedIds.has(c.instanceId));
        for(const card of removed)recordPermanentExile(draft,sourcePlayerId,card);
        events.push({id:allocEventId(draft),type:'GRAVEYARD_UPDATED',playerId:sourcePlayerId,count:player.graveyard.length,removedCardIds:removed.map(c=>c.cardId)});
        for(const color of ['GREEN','GRAY'] as const)gainResource(draft,sourcePlayerId,color,removed.length,cardDef.id,events);
        break;
      }

      case 'MILLION_YEAR_TARGET_DAMAGE': {
        if(effect.turns!==undefined&&target?.kind==='MINION'){
          (player.scheduledBlueEffects??=[]).push({turns:effect.turns,dueTurn:draft.turnNumber+effect.turns*2,ownerOnly:true,sourceInstanceId,cardId:cardDef.id,effects:[
            {type:'MILLION_YEAR_TARGET_DAMAGE',targetId:target.instanceId,amount:effect.amount}
          ]});
        }else if(effect.targetId&&findMinionOnBoard(draft,effect.targetId)){
          applyDamage(draft,sourcePlayerId,sourceInstanceId,cardDef.id,{kind:'MINION',instanceId:effect.targetId},effect.amount,events);
        }
        break;
      }

      case 'MYR':
        resolveMyr(draft,sourcePlayerId,cardDef,sourceInstanceId,target,events,effect.num,effect.mode);
        break;
      case 'MILLION_YEAR': {
        if (effect.mode === 'SAICHANIA_DEATH') {
          const roll = nextInt(draft.rngState, 100); draft.rngState = roll.nextState;
          if (roll.value < 50) gainResource(draft, sourcePlayerId, 'GREEN', 1, cardDef.id, events);
        } else if (effect.mode==='DEVOUR_MARK') {
          const m=target?.kind==='MINION'?findMinionOnBoard(draft,target.instanceId)?.minion:undefined;
          if(!m)break;
          setCreatureTapped(draft,m.ownerId,m,true,events);
          if(m.tapped)m.millionYearDevourMarks=[...(m.millionYearDevourMarks??[]),{casterId:sourcePlayerId,sourceId:sourceInstanceId}];
        } else if (effect.mode==='PACHYCEPHALOSAURUS_ETB') {
          const source=findMinionOnBoard(draft,sourceInstanceId)?.minion;
          const victim=target?.kind==='MINION'?findMinionOnBoard(draft,target.instanceId)?.minion:undefined;
          if(source&&victim&&victim.ownerId!==sourcePlayerId)resolveEffectClash(draft,source,victim,events);
        } else if (effect.mode==='ALLOSAURUS_CLASH') {
          if(target?.kind!=='MINION')break;
          for(let i=0;i<3;i++){
            const source=findMinionOnBoard(draft,target.instanceId)?.minion;
            if(!source||source.ownerId!==sourcePlayerId||source.diveState||getEffectiveCreatureStats(draft,source).health<=0)break;
            const choices=[...getBoardMinions(player),...getBoardMinions(enemy)].filter(m=>m.instanceId!==source.instanceId&&!m.diveState&&getEffectiveCreatureStats(draft,m).health>0);
            if(!choices.length)break;
            const roll=nextInt(draft.rngState,choices.length);draft.rngState=roll.nextState;
            const victim=choices[roll.value],cost=midasCurrentCost(findCardDef(victim.cardId)?.cost??0,victim);
            const {defenderKilled}=resolveEffectClash(draft,source,victim,events);
            if(defenderKilled&&cost>0)healTarget(draft,sourcePlayerId,cardDef.id,{kind:'HERO',playerId:sourcePlayerId},cost,events);
            if(draft.winner)break;
          }
        } else if (effect.mode==='ARGENTINOSAURUS_ETB') {
          for(const m of getBoardMinions(player)){
            if(findCardDef(m.cardId)?.tribe==='DINOSAUR')buffCreature(draft,m,2,2,false,undefined,events);
          }
          for(const c of [...player.deck,...player.hand]){
            const def=findCardDef(c.cardId);
            if(def?.tribe!=='DINOSAUR'||def.type!=='CREATURE'||def.cannotGainStats)continue;
            if(!def.cannotGainAttack)c.handAttackBonus=(c.handAttackBonus??0)+2;
            c.handHealthBonus=(c.handHealthBonus??0)+2;
          }
        } else if (effect.mode==='THERIZINOSAURUS_ETB') {
          const source=findMinionOnBoard(draft,sourceInstanceId)?.minion;
          if(!source)break;
          const power=getEffectiveCreatureStats(draft,source).attack;
          for(let slot=0;slot<enemy.board.length;slot++){
            const minion=enemy.board[slot];
            if(!minion||minion.diveState||getEffectiveCreatureStats(draft,minion).health<=0)continue;
            const victim:TargetRef={kind:'MINION',instanceId:minion.instanceId};
            if(slot<=3)applyDamage(draft,sourcePlayerId,sourceInstanceId,cardDef.id,victim,3,events);
            if(slot>=3&&getEffectiveCreatureStats(draft,minion).health>0)applyStatus(draft,sourcePlayerId,victim,'bleeding',1,events,power);
          }
        } else if (effect.mode==='ANKYLOSAURUS_ETB') {
          const m=findMinionOnBoard(draft,sourceInstanceId)?.minion;
          if(!m || m.millionYearAnkylosaurus)break;
          const roll=nextInt(draft.rngState,2);draft.rngState=roll.nextState;
          m.millionYearAnkylosaurus=roll.value===0?'WALL':'BLEED';
          const keyword=m.millionYearAnkylosaurus==='WALL'?'WALL':'INFLICT_BLEED';
          if(!m.keywords.includes(keyword))m.keywords.push(keyword);
        } else if (effect.mode==='ANKYLOSAURUS_DEATH') {
          // The departed instance's chosen mode is resolved in the death queue.
          break;
        } else {
          const drawn = drawCards(draft,sourcePlayerId,3,events);
          const kept = drawn.filter(c=>player.hand.some(h=>h.instanceId===c.instanceId));
          const nonLegendary = kept.filter(c=>findCardDef(c.cardId)?.rarity!=='LEGENDARY');
          // Exile never touches an earlier hand card. The only exception to the
          // Legendary protection stated by the sheet is three actual Legendary draws.
          const candidates = effect.mode==='DRAW_BOTTOM' ? kept
            : nonLegendary.length ? nonLegendary : kept.length===3 ? kept : [];
          if (candidates.length) {
            const roll=nextInt(draft.rngState,candidates.length);draft.rngState=roll.nextState;
            const chosen=candidates[roll.value];
            player.hand=player.hand.filter(c=>c.instanceId!==chosen.instanceId);
            if(effect.mode==='DRAW_EXILE')recordPermanentExile(draft,sourcePlayerId,chosen);
            else player.deck.push(chosen);
            player.hiddenZoneEpoch=(player.hiddenZoneEpoch??0)+1;
          }
        }
        break;
      }

      case 'GAIN_GRAVEYARD_RESOURCE': {
        if (effect.amount <= 0) break;
        gainResource(draft,sourcePlayerId,effect.color,effect.amount,cardDef.id,events);
        break;
      }

      case 'GAIN_ARMOR': {
        if (effect.target === 'BOTH_HEROES') {
          for (const playerId of ['player', 'ai'] as const) {
            const prior=draft.players[playerId].hero.armor;
            gainArmor(draft, sourcePlayerId, { kind: 'HERO', playerId }, effect.amount, events);
            if(cardDef.id==='ex-neutral-036'){const amount=draft.players[playerId].hero.armor-prior;if(amount>0)ledgerArmor.push({side:playerId,amount});}
          }
          break;
        }
        if (effect.onlyWithEmptyFriendlyBoard && getBoardMinions(player).length > 0) break;
        if (effect.ifTargetKeyword) {
          const found = target?.kind === 'MINION' ? findMinionOnBoard(draft,target.instanceId) : undefined;
          if (!found || !hasKeyword(found.minion,effect.ifTargetKeyword,draft)) break;
        }
        const armorTarget: TargetRef | undefined =
          effect.target === 'SELF_HERO'
            ? { kind: 'HERO', playerId: sourcePlayerId }
            : effect.target === 'OPPONENT_HERO'
              ? { kind: 'HERO', playerId: opponentId }
              : target;
        if (armorTarget && !(cardDef.type==='CREATURE'&&armorTarget.kind==='MINION')) {
          const blockers = draft.combat?.defendingPlayer === sourcePlayerId
            ? new Set(Object.values(draft.combat.blockers).flat()).size : 0;
          const bonus=player.lastCreatureDeathTurn===draft.turnNumber ? (effect.bonusIfFriendlyDeath ?? 0) : 0;
          gainArmor(draft, sourcePlayerId, armorTarget, effect.amount+bonus+blockers*(effect.bonusPerDeclaredFriendlyBlocker ?? 0), events);
        }
        break;
      }

      case 'APPLY_STATUS': {
        const statusTarget: TargetRef | undefined = effect.applyToSource ? { kind:'MINION', instanceId:sourceInstanceId } : target;
        if (!statusTarget || (effect.onlyAt && draft.timeOfDay !== effect.onlyAt)) break;
        let receiver = statusTarget;
        if (effect.onBlockedAttacker) {
          if (statusTarget.kind !== 'MINION') break;
          const blockerId = statusTarget.instanceId;
          const opponent = Object.entries(draft.combat?.blockers ?? {}).find(([,blockers])=>blockers.includes(blockerId))?.[0];
          if (!opponent || !draft.combat?.attackers.includes(opponent)) break;
          receiver = {kind:'MINION',instanceId:opponent};
        }
        if (effect.survivingTargetOnly && receiver.kind === 'MINION') {
          const found = findMinionOnBoard(draft,receiver.instanceId);
          if (!found || destroyMarked.has(receiver.instanceId) || getEffectiveCreatureStats(draft,found.minion).health <= 0) break;
        }
        applyStatus(draft,sourcePlayerId,receiver,effect.status,effect.amount,events,damageFromThisEffect(receiver));
        break;
      }

      case 'APPLY_STATUS_BY_TARGET_STATE': {
        if(target?.kind !== 'MINION') break;
        const found=findMinionOnBoard(draft,target.instanceId);
        if (!found) break;
        const status = found.minion.statuses[effect.ifStatus] > 0 ? effect.present : effect.absent;
        applyStatus(draft,sourcePlayerId,target,status,effect.amount,events,damageFromThisEffect(target));
        break;
      }

      case 'REMOVE_CREATURE_STATUS': {
        if (target?.kind === 'HERO' && effect.allowHero) {
          const statuses=draft.players[target.playerId].hero.statuses;
          const removed=effect.amount==='ALL'?statuses[effect.status]:Math.min(statuses[effect.status],Math.max(0,effect.amount));
          if (!removed) break;
          if(effect.status==='wet') statuses.wetTurns=getWetTurns(statuses).slice(removed);
          if(effect.status==='bleeding') { statuses.bleedingDamage=getBleedingDamage(statuses).slice(removed); statuses.bleedingForestReclaim=statuses.bleedingForestReclaim?.slice(removed); }
          if (effect.status==='burn') setBurnStacks(statuses,
            getBurnStacks(statuses,getOpponentId(target.playerId)).slice(removed),target.playerId);
          else statuses[effect.status]-=removed;
          if(effect.status==='freeze' && !statuses.freeze) statuses.freezeHasTriggered=false;
          events.push({id:allocEventId(draft),type:'STATUS_REMOVED',sourcePlayerId,target,status:effect.status,amount:removed,totalStacks:statuses[effect.status]});
          break;
        }
        if (target?.kind !== 'MINION') break;
        const found = findMinionOnBoard(draft, target.instanceId);
        if (!found) break;
        const status = found.minion.statuses;
        const temporaryWeakened=effect.status==='weakened' && found.minion.weakenedThisTurn===draft.turnNumber;
        const raw=effect.status==='burn'
          ? getBurnStacks(status,getOpponentId(found.ownerId)).filter(stack=>!stack.sunlight&&!stack.gbrSolarLock).length
          : status[effect.status];
        // A creature's Poison value is a lethal countdown, not a count of
        // poison stacks. A cleanse must never move the countdown toward zero.
        const partialPoison=effect.status==='poison' && effect.amount!=='ALL';
        const total=partialPoison&&raw>0?Math.max(1,4-raw):raw+(temporaryWeakened?1:0);
        const removed=effect.amount==='ALL'?total:Math.min(total,Math.max(0,effect.amount));
        if (temporaryWeakened && removed) delete found.minion.weakenedThisTurn;
        if (removed === 0) break;
        if (effect.status === 'bleeding') {
          status.bleedingDamage = getBleedingDamage(status).slice(removed);
          const remainder = status.bleedingForestReclaim?.slice(removed);
          status.bleedingForestReclaim = remainder?.some(Boolean) ? remainder : undefined;
        }
        if (effect.status === 'wet') status.wetTurns = getWetTurns(status).slice(removed);
        if (effect.status === 'burn') {
          let left=removed;
          setBurnStacks(status,getBurnStacks(status,getOpponentId(found.ownerId)).filter(stack=>stack.sunlight || stack.gbrSolarLock || left--<=0),found.ownerId);
        } else if (partialPoison) {
          status.poison=removed===total ? 0 : Math.min(3,raw+removed);
        } else {
          status[effect.status] -= removed - (temporaryWeakened ? 1 : 0);
        }
        if (effect.status === 'freeze' && !status.freeze) {
          status.freezeHasTriggered=false;
          if(raw>0&&!isFrozen(status)&&found.minion.health>0)addFrostResistance(status);
        }
        events.push({
          id: allocEventId(draft), type: 'STATUS_REMOVED', sourcePlayerId,
          target, status: effect.status, amount: removed, totalStacks: status[effect.status],
        });
        if (effect.healIfRemoved) {
          healTarget(draft, sourcePlayerId, cardDef.id, target, effect.healIfRemoved, events);
        }
        break;
      }

      case 'GAIN_COLOR_MANA': {
        const targetColor: ManaColor =
          effect.color === 'PRIMARY'
            ? (player.deckColors[0] ?? player.hero.color)
            : effect.color;
        if (effect.refreshUntilTurnEnd || effect.temporaryUntilTurnEnd) {
          const cap = effect.refreshUntilTurnEnd ? player.maxManaPool[targetColor] : manaCapFor(player,targetColor);
          const gained = Math.max(0, Math.min(effect.amount, cap - player.manaPool[targetColor]));
          if (gained) {
            player.manaPool[targetColor] += gained;
            // The existing turn-only color pool is debited as spent, then expires at cleanup.
            player.edenTemporaryMana = {...player.edenTemporaryMana,
              [targetColor]:(player.edenTemporaryMana?.[targetColor] ?? 0) + gained};
          }
          emitManaUpdated(draft,sourcePlayerId,events);
          break;
        }
        player.manaPool[targetColor] = Math.min(
          manaCapFor(player,targetColor),
          player.manaPool[targetColor] + effect.amount,
        );
        if (effect.permanent) {
          player.maxManaPool[targetColor] = Math.min(
            manaCapFor(player,targetColor),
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

      case 'RANDOM_ENEMY_CREATURE_DAMAGE': {
        const candidates = getBoardMinions(enemy).filter(minion => getEffectiveCreatureStats(draft,minion).health > 0 &&
          (effect.requiredStatus === undefined || minion.statuses[effect.requiredStatus] > 0));
        for (let i = 0; i < effect.count && candidates.length > 0; i++) {
          const roll = nextInt(draft.rngState, candidates.length);
          draft.rngState = roll.nextState;
          const [minion] = candidates.splice(roll.value, 1);
          applyDamage(draft, sourcePlayerId, sourceInstanceId, cardDef.id, { kind:'MINION', instanceId:minion.instanceId }, effect.amount, events);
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
          resolveDeaths(draft, events, new Set([sacrificed.minion.instanceId]));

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
        if (effect.resetCycle && draft.timeOfDay === effect.timeOfDay) draft.dayNightTurnsElapsed = 0;
        if (
          (effect.force || draft.dayNightShiftCooldownRounds === 0) &&
          draft.timeOfDay !== effect.timeOfDay
        ) {
          const prev = draft.timeOfDay;
          draft.timeOfDay = effect.timeOfDay;
          emberDaybreak(draft,prev,events);
          advanceGraveyardFog(draft);
          syncEresaForms(draft);
          syncEvangelineForms(draft);
          syncHydraQueenForms(draft);
          draft.dayNightTurnsElapsed = 0;
          draft.dayNightShiftCooldownRounds = DAY_NIGHT_SHIFT_COOLDOWN_ROUNDS;
          events.push({
            id: allocEventId(draft),
            type: 'TIME_OF_DAY_CHANGED',
            from: prev,
            to: effect.timeOfDay,
            roundNumber: draft.roundNumber,
            turnNumber: draft.turnNumber,
            reason: 'CARD_EFFECT',
          });
          syncValerianSunlightBurn(draft,events);
          resolveCreatureEchoes(draft,events);
        }
        break;
      }

      case 'INCREASE_MAX_HP': {
        if (effect.amount > 0) {
          player.hero.maxHp += effect.amount;
          player.hero.hp += effect.amount;
          bankEdenHealing(draft,sourcePlayerId,cardDef.id,effect.amount);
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

      case 'EVOLVE_CREATURE': {
        const id = effect.recipient === 'TARGET'
          ? target?.kind === 'MINION' ? target.instanceId : undefined
          : sourceInstanceId;
        const evolving = id ? findMinionOnBoard(draft, id)?.minion : undefined;
        const form = findCardDef(effect.intoCardId);
        if (!evolving || form?.type !== 'CREATURE') break;

        // Keep the same board object with its wounds, modifiers and status durations.
        // Future abilities and combat triggers are resolved from the new definition.
        const nextAttack = form.attack ?? 0;
        const nextHealth = form.health ?? 1;
        const healthDelta = nextHealth - evolving.baseHealth;
        if ((evolving.edenStatsLocked || findCardDef(evolving.cardId)?.cannotGainStats) &&
            (nextAttack > evolving.baseAttack || healthDelta > 0)) break;
        evolving.attack = Math.max(0, evolving.attack + nextAttack - evolving.baseAttack);
        evolving.maxHealth = Math.max(1, evolving.maxHealth + healthDelta);
        evolving.health = Math.min(evolving.maxHealth, evolving.health + healthDelta);
        evolving.baseAttack = nextAttack;
        evolving.baseHealth = nextHealth;
        if(findCardDef(evolving.cardId)?.cannotGainAttack)evolving.attack=nextAttack;
        evolving.cardId = form.id;
        if(form.id===MILLION_YEAR_RAPTOR){
          const roll=nextInt(draft.rngState,0x100000000);draft.rngState=roll.nextState;evolving.millionYearRaptorSeed=roll.value;
          delete evolving.millionYearRaptorEggTurns;
        }
        evolving.keywords = [...form.keywords];
        evolving.combatWear = form.combatWear ? {...form.combatWear} : undefined;
        break;
      }

      case 'SWAP_ATK_HP': {
        const swapRef =
          target && target.kind === 'MINION'
            ? findMinionOnBoard(draft, target.instanceId)
            : findMinionOnBoard(draft, sourceInstanceId);
        if (swapRef) {
          const m = swapRef.minion;
          const prevAtk = m.attack;
          const prevHp = m.health;
          const nextAtk = Math.max(0, prevHp);
          const nextHp = prevAtk;
          if ((m.edenStatsLocked || findCardDef(m.cardId)?.cannotGainStats) &&
              (nextAtk > prevAtk || nextHp > prevHp || nextHp > m.maxHealth)) break;
          m.attack = nextAtk;
          m.health = nextHp;
          if (nextHp >= 1) {
            m.maxHealth = nextHp;
          }
          events.push({
            id: allocEventId(draft),
            type: 'MINION_BUFFED',
            playerId: m.ownerId,
            targetInstanceId: m.instanceId,
            attackDelta: nextAtk - prevAtk,
            healthDelta: nextHp - prevHp,
            newAttack: m.attack,
            newHealth: m.health,
            newMaxHealth: m.maxHealth,
          });
        }
        break;
      }

      case 'MANA_CONVERSION': {
        let sacrificed = 0;
        const cap = Math.max(0, effect.maxSacrifice);

        if (effect.color === 'ANY') {
          while (sacrificed < cap) {
            let bestColor: ManaColor | null = null;
            let bestMax = 0;
            for (const c of MANA_COLOR_ORDER) {
              const val = player.maxManaPool[c] ?? 0;
              if (val > bestMax) {
                bestMax = val;
                bestColor = c;
              }
            }
            if (!bestColor || bestMax <= 0) break;
            player.maxManaPool[bestColor] -= 1;
            player.manaPool[bestColor] = Math.min(
              player.manaPool[bestColor],
              player.maxManaPool[bestColor],
            );
            player.tappedLands[bestColor] = Math.min(
              player.tappedLands[bestColor],
              player.maxManaPool[bestColor],
            );
            sacrificed += 1;
          }
        } else {
          const targetColor: ManaColor =
            effect.color === 'PRIMARY'
              ? (player.deckColors[0] ?? player.hero.color)
              : effect.color;
          const avail = player.maxManaPool[targetColor] ?? 0;
          sacrificed = Math.min(avail, cap);
          if (sacrificed > 0) {
            player.maxManaPool[targetColor] -= sacrificed;
            player.manaPool[targetColor] = Math.min(
              player.manaPool[targetColor],
              player.maxManaPool[targetColor],
            );
            player.tappedLands[targetColor] = Math.min(
              player.tappedLands[targetColor],
              player.maxManaPool[targetColor],
            );
          }
        }

        if (sacrificed > 0) {
          emitManaUpdated(draft, sourcePlayerId, events);
          const dmgTarget: TargetRef = target ?? { kind: 'HERO', playerId: opponentId };
          applyDamage(
            draft,
            sourcePlayerId,
            sourceInstanceId,
            cardDef.id,
            dmgTarget,
            sacrificed * effect.damagePerMana,
            events,
          );
        }
        break;
      }

      case 'PAY_HP':
      case 'SELF_DAMAGE': {
        if(effect.type==='PAY_HP'&&effect.strictCost) {
          if(effect.amount>0&&player.hero.hp>effect.amount)emberLoseHP(draft,sourcePlayerId,effect.amount,events);
          else if(effect.amount>0)return destroyMarked;
          break;
        }
        if (effect.amount > 0) {
          applyDamage(
            draft,
            sourcePlayerId,
            sourceInstanceId,
            cardDef.id,
            { kind: 'HERO', playerId: sourcePlayerId },
            effect.amount,
            events,
            { piercing: effect.type === 'PAY_HP' || effect.piercing === true, nonCard: effect.type === 'PAY_HP' },
          );
        }
        break;
      }

      case 'GRAY_CLOCK_CONTROL': {
        if (effect.action === 'AFK') player.grayAfkOwnerTurnsRemaining = 3;
        else advanceDelayedClock(draft, events);
        break;
      }
      case 'GRAY_DRAGON_CLAW':
        scheduleGrayDragonClaw(draft,sourcePlayerId,sourceInstanceId);
        break;
      case 'GRAY_DRAGON_BREATH':
        phaseGrayDragonBreath(draft,events);
        break;
      case 'GRAY_TEMPO':
        resolveGrayTempo(draft,sourcePlayerId,sourceInstanceId,target,effect.action,events);
        break;
      case 'GRAY_TRAIN_SUMMON':
        summonGrayTrain(draft,sourcePlayerId,events);
        break;
      case 'PANSA_GROVE':
        summonPansa(draft,sourcePlayerId,events);
        offerPansaPayment(draft,sourcePlayerId,sourceInstanceId,0);
        break;
      case 'ROUND_TWENTY': {
        if(effect.mode==='MOBILIZE'){
          const pool=getRandomCollectibleCards().filter(c=>c.type==='CREATURE'&&isMonoYellow(c)&&c.rarity!=='LEGENDARY'
            && !edenBlocksCard(draft,sourcePlayerId,c.id));
          const byRarity={COMMON:pool.filter(c=>c.rarity==='COMMON'),RARE:pool.filter(c=>c.rarity==='RARE'),EPIC:pool.filter(c=>c.rarity==='EPIC')};
          let missed=0;const summons:number[]=[],buffs:{slot:number;attack:number;health:number}[]=[];
          for(let n=0;n<7;n++){
            const slot=chooseFreeBoardSlot(player);
            if(slot===undefined){missed+=7-n;break;}
            const grade=nextInt(draft.rngState,100);draft.rngState=grade.nextState;
            const bucket=byRarity[weightedYellow(grade.value)];
            if(!bucket.length){missed++;continue;}
            const roll=nextInt(draft.rngState,bucket.length);draft.rngState=roll.nextState;
            const id=allocInstanceId(draft);placeMinionInSlot(draft,sourcePlayerId,bucket[roll.value]!,id,slot,{isToken:true},events);
            if(events.some(e=>e.type==='MINION_SUMMONED'&&e.instanceId===id&&e.playerId===sourcePlayerId))summons.push(slot);
            else missed++;
          }
          // Each unplaced summon rolls separately for every allied creature.
          // Preserve the actual aggregate per slot in the cinematic result.
          for(let n=0;n<missed;n++)for(const friend of getBoardMinions(player)){
            const roll=nextInt(draft.rngState,2);draft.rngState=roll.nextState;
            const start=events.length;
            buffCreature(draft,friend,roll.value===0?1:0,roll.value===1?1:0,false,undefined,events);
            const e=events.slice(start).find(e=>e.type==='MINION_BUFFED'&&e.targetInstanceId===friend.instanceId);
            if(e?.type==='MINION_BUFFED'&&(e.attackDelta||e.healthDelta)){
              const prior=buffs.find(b=>b.slot===friend.slotIndex);
              if(prior){prior.attack+=e.attackDelta;prior.health+=e.healthDelta;}
              else buffs.push({slot:friend.slotIndex,attack:e.attackDelta,health:e.healthDelta});
            }
          }
          events.push({id:allocEventId(draft),type:'ROYAL_MOBILIZATION_RESOLVED',playerId:sourcePlayerId,cardId:cardDef.id,instanceId:sourceInstanceId,summons,missed,buffs});
        }else if(effect.mode==='DECREE'){
          const drawn=drawCards(draft,sourcePlayerId,3,events);
          player.imperialDiscounts=[4,3,2];
          events.push({id:allocEventId(draft),type:'IMPERIAL_COMMAND_RESOLVED',playerId:sourcePlayerId,cardId:cardDef.id,instanceId:sourceInstanceId,drawn:drawn.length,discounts:[...player.imperialDiscounts]});
        }else if(effect.mode==='ANIMAL_GRAVE'){
          const limit=chooseAnimalGraveCount(greenGraveCreatures(draft,sourcePlayerId).length);
          if(limit && !draft.pendingBoardKeepChoice&&!draft.pendingDrawHandChoice){
            draft.pendingBoardKeepChoice={playerId:sourcePlayerId,casterId:sourcePlayerId,sourceInstanceId,
              casterCardId:cardDef.id,outcome:'ANIMAL_GRAVE',limit};
            syncActiveClockPlayer(draft);
          }
        }else if(effect.mode==='THORN_WRATH'){
          for(const m of getBoardMinions(enemy))applyStatus(draft,sourcePlayerId,{kind:'MINION',instanceId:m.instanceId},
            'bleeding',1,events,undefined,undefined,{damagePerStack:3});
        }else{
          for(const m of getBoardMinions(player))buffCreature(draft,m,3,0,true,undefined,events);
        }
        break;
      }
      case 'GRAY_MODE_CHOICE':
        offerGrayModeChoice(draft,sourcePlayerId,cardDef.id,sourceInstanceId,events);
        break;
      case 'GRAY_V2':
        resolveGrayV2(draft,sourcePlayerId,cardDef,sourceInstanceId,target,effect.action,events,xValue);
        break;
      case 'GRAY_CORE':
        resolveGrayCore(draft,sourcePlayerId,cardDef,sourceInstanceId,target,effect,events);
        break;

      case 'SPEND_CLOCK_BUFF': {
        spendGrayCardTime(draft,sourcePlayerId,effect.seconds*1000,events,cardDef.effects.includes(effect));
        checkClockExpiration(draft, events);

        const targetMinion =
          target && target.kind === 'MINION'
            ? findMinionOnBoard(draft, target.instanceId)
            : findMinionOnBoard(draft, sourceInstanceId);
        if (targetMinion) {
          buffCreature(
            draft,
            targetMinion.minion,
            effect.attack,
            effect.health,
            false,
            undefined,
            events,
          );
        }
        break;
      }

      case 'PHASE_TARGET_UNTIL_OWNER_TURN':
      case 'PHASE_OUT_RETURN': {
        const original = effect.type === 'PHASE_OUT_RETURN';
        const instanceId = target?.kind === 'MINION' ? target.instanceId : original ? sourceInstanceId : undefined;
        if (instanceId) {
          phaseCreature(draft, instanceId, events, original
            ? {turns: effect.turns, bonusAttack: effect.bonusAttack, bonusHealth: effect.bonusHealth}
            : {retryIfBoardFull: true, returnAt: effect.returnAt});
        }
        break;
      }

      case 'GAIN_CLOCK_IF_BEHIND_ONCE': {
        if (effect.seconds <= 0 || player.oncePerMatchEffectsUsed?.includes(cardDef.id)
          || draft.clock.remainingMs[sourcePlayerId] >= draft.clock.remainingMs[opponentId]) break;
        (player.oncePerMatchEffectsUsed ??= []).push(cardDef.id);
        draft.clock.remainingMs[sourcePlayerId] += effect.seconds * 1000;
        emitClockUpdated(draft,events);
        break;
      }
      case 'CAP_COMBAT_ATTACK_UNTIL_CASTER_START': {
        if (!Number.isFinite(effect.attackCap) || effect.attackCap < 0) break;
        player.combatAttackCap = Math.trunc(effect.attackCap);
        break;
      }
      case 'GAIN_CLOCK_TIME': {
        if (
          effect.seconds > 0 &&
          player.timeExtensionsUsed < MAX_TIME_EXTENSIONS_PER_MATCH
        ) {
          player.timeExtensionsUsed += 1;
          draft.clock.remainingMs[sourcePlayerId] += effect.seconds * 1000;
          emitClockUpdated(draft, events);
        }
        break;
      }

      case 'TIME_FOR_MANA': {
        spendGrayCardTime(draft,sourcePlayerId,effect.seconds*1000,events,cardDef.effects.includes(effect));
        checkClockExpiration(draft, events);

        if (effect.manaAmount > 0) {
          const targetColor: ManaColor =
            !effect.color || effect.color === 'PRIMARY'
              ? (player.deckColors[0] ?? player.hero.color)
              : effect.color;
          player.maxManaPool[targetColor] = Math.min(
            manaCapFor(player,targetColor),
            player.maxManaPool[targetColor] + effect.manaAmount,
          );
          player.manaPool[targetColor] = Math.min(
            manaCapFor(player,targetColor),
            player.manaPool[targetColor] + effect.manaAmount,
          );
          emitManaUpdated(draft, sourcePlayerId, events);
        }
        break;
      }
    }
  }

  if(cardDef.id==='ex-neutral-036')events.push({id:allocEventId(draft),type:'LEDGER_RESOLVED',playerId:sourcePlayerId,instanceId:sourceInstanceId,armor:ledgerArmor,drawn:ledgerDrawn});
  emberBurnExtra(draft,sourcePlayerId,cardDef.id,events,fromEvent);
  for(const m of getBoardMinions(player)){
    const before=priorTofuAttack.get(m.instanceId);
    if(before!==undefined&&getEffectiveCreatureStats(draft,m).attack<before)m.edenAttackLoweredFrom??=before;
  }
  for(const id of destroyMarked)if(findMinionOnBoard(draft,id)?.minion.diveState?.level==='ABYSSAL')destroyMarked.delete(id);
  return destroyMarked;
}

function reactToCreatureDeaths(
  draft: GameState,
  events: GameEvent[],
  deaths: Record<PlayerId, number>,
  combatDeaths: boolean,
  deadList: readonly { ownerId: PlayerId; minion: MinionInstance }[],
): void {
  emberDeathPulse(draft,deadList,events);
  for (const ownerId of ['player', 'ai'] as const) {
    const owner = draft.players[ownerId];
    // Snapshot surviving listeners: summons don't retroactively see this batch.
    for (const minion of getBoardMinions(owner)) {
      const def = findCardDef(minion.cardId);
      const reaction = def?.creatureDeathReaction;
      if (!def || !reaction) continue;
      const side = reaction.trigger === 'FRIENDLY_DEATH' ? ownerId : getOpponentId(ownerId);
      if (reaction.trigger === 'ENEMY_COMBAT_DEATH' && !combatDeaths) continue;
      const color = reaction.requiredManaColor;
      const count = reaction.trigger==='ANY_DEATH' ? deaths.player+deaths.ai : color ? deadList.filter(d => d.ownerId === side &&
        (findCardDef(d.minion.cardId)?.manaCost.colored[color] ?? 0) > 0).length : deaths[side];
      const used = minion.lastDeathReaction?.turnNumber === draft.turnNumber
        ? minion.lastDeathReaction.count : 0;
      const lifetimeUsed = minion.totalDeathReactions ?? 0;
      const runs = Math.min(count, reaction.usesPerTurn - used, (reaction.usesPerInstance ?? Infinity) - lifetimeUsed);
      for (let i = 0; i < runs; i++) {
        const action = reaction.action;
        if (action.type === 'PERMANENT_SELF_BUFF') {
          buffCreature(draft, minion, action.attack, action.health, false, undefined, events);
        } else {
          resolveEffects(draft, ownerId, def, minion.instanceId, undefined, events, 0,
            [{ type: 'SUMMON_TOKEN', tokenCardId: action.tokenCardId, count: 1 }]);
        }
        minion.lastDeathReaction = { turnNumber: draft.turnNumber, count: used + i + 1 };
      }
      if (runs > 0 && reaction.usesPerInstance !== undefined) minion.totalDeathReactions = lifetimeUsed + runs;
    }
  }
}

/** Keep the original order within each priority group; summon triggers win
 * ties across both seats without changing simultaneous lethal detection. */
export function finalTriggerPriority(cardId: string): number {
  const def=findCardDef(cardId);
  return def?.deathTransformCardId || def?.finalTrigger?.some(effect =>
    effect.type==='SUMMON_TOKEN' || effect.type==='SUMMON_WITH_OVERFLOW_ATTACK' ||
    effect.type==='SUMMON_LION_ROSTER' || effect.type==='SUMMON_GREEN_STAMPEDE' ||
    effect.type==='GRAY_TRAIN_SUMMON') ? 0 : 1;
}

/**
 * Removes all creatures with effective health <= 0 or marked for lethal destruction
 * from both boards (iterating until aura cascade deaths & Final Triggers stabilize,
 * with recursion guard <= 8), moves dead creatures to owner's graveyard
 * (granting resources), cleans combat tracking, and emits MINION_DIED + FINAL_TRIGGER_FIRED.
 */
export function resolveDeaths(
  draft: GameState,
  events: GameEvent[],
  markedForDeath?: ReadonlySet<string>,
  cause?: 'COMBAT',
  suppressFinalTriggers?: ReadonlySet<string>,
): void {
  const pendingMarked = new Set<string>(markedForDeath ?? []);
  let cascadeDepth = 0;

  while (cascadeDepth <= 8) {
    const deadList: Array<{
      ownerId: PlayerId;
      slotIndex: number;
      minion: MinionInstance;
      attackAtDeath: number;
      replacement?: CardDefinition;

    }> = [];

    for (const ownerId of ['player', 'ai'] as const) {
      const player = draft.players[ownerId];
      for (let slotIndex = 0; slotIndex < player.board.length; slotIndex++) {
        const minion = player.board[slotIndex];
        if (!minion) continue;

        const effective = getEffectiveCreatureStats(draft, minion);
        if (
          effective.health <= 0 ||
          pendingMarked.has(minion.instanceId) ||
          (draft.timeOfDay === 'DAY' && findCardDef(minion.cardId)?.diesInDaylight === true)
        ) {
          const suppressFinal = !!minion.myrSeal || (suppressFinalTriggers?.has(minion.instanceId) ?? false);
          if(!suppressFinal&&tryRevive(draft,minion,events))continue;
          const replacementId = suppressFinal || minion.royalExile || minion.soulHarvestSpent ? undefined : findCardDef(minion.cardId)?.deathTransformCardId;
          const replacement = replacementId ? findCardDef(replacementId) : undefined;
          deadList.push({ownerId, slotIndex, minion, attackAtDeath:effective.attack,
            ...(replacement?.type === 'CREATURE' && {replacement}),
          });
        }
      }
    }

    if (deadList.length === 0) {
      break;
    }

    for(const dead of deadList){
      if(pendingMarked.has(dead.minion.instanceId))continue;
      const cause=events.slice().reverse().find(e=>e.type==='DAMAGE_DEALT'&&e.target.kind==='MINION'&&e.target.instanceId===dead.minion.instanceId&&e.amount>0&&e.remainingHp<=0);
      if(cause?.type!=='DAMAGE_DEALT'||cause.sourcePlayerId===dead.ownerId||!cause.sourceInstanceId)continue;
      const killer=findMinionOnBoard(draft,cause.sourceInstanceId)?.minion;
      if(!killer||killer.ownerId!==cause.sourcePlayerId)continue;
      for(const angel of getBoardMinions(draft.players[dead.ownerId]))
        if(angel.cardId==='w7-white-028'&&angel.health>0&&!angel.diveState&&!angel.myrSeal&&!deadList.some(d=>d.minion===angel)&&angel.w7AngelDeathTurn!==draft.turnNumber){
          angel.w7AngelDeathTurn=draft.turnNumber;markW7Sin(killer,2);
        }
    }
    pendingMarked.clear();
    const previousDeaths = draft.recentCreatureDeaths?.turn === draft.turnNumber ? draft.recentCreatureDeaths.cardIds : [];
    draft.recentCreatureDeaths = {turn:draft.turnNumber,cardIds:[...previousDeaths,...deadList.map(({minion})=>minion.cardId)]};
    const deaths = { player: 0, ai: 0 };
    const graveDeaths = { player: 0, ai: 0 };
    const sporeDeaths:MinionInstance[]=[];
    const priorGraveLengths = {
      player: draft.players.player.graveyard.length,
      ai: draft.players.ai.graveyard.length,
    };

    for (const { ownerId, slotIndex, minion, replacement } of deadList) {
      const player = draft.players[ownerId];
      const opponentId = getOpponentId(ownerId);
      player.board[slotIndex] = null;
      if(isMidasWorker(minion.cardId))changeMidasRebel(player,1);
      gbrRedCleanEmptyRay(draft);
      deaths[ownerId] += 1;
      player.lastCreatureDeathTurn = draft.turnNumber;
      if(player.field?.cardId===HEROIC_MONUMENT){player.field.heroicPoints=(player.field.heroicPoints??0)+1;events.push({id:allocEventId(draft),type:'MONUMENT_VFX',playerId:ownerId,instanceId:player.field.instanceId,mode:'point',points:player.field.heroicPoints,sourceSlot:slotIndex});}
      draft.stats.minionsDestroyed[opponentId] += 1;
      removeCreatureFromCombatTracking(draft, minion.instanceId);

      const harvestedBy:string[]=[];
      if(!minion.createdToken){
        for(const side of Object.values(draft.players))for(const m of side.board){
          if(m?.cardId!==SKELETON_KING_ID||m.myrSeal||deadList.some(d=>d.minion===m)||(m.souls??0)>=6)continue;
          m.souls=(m.souls??0)+1;
          harvestedBy.push(m.instanceId);
        }
      }
      const waiting=minion.cardId===SKELETON_KING_ID&&!minion.myrSeal&&!minion.royalExile&&!minion.soulHarvestSpent&&
        !suppressFinalTriggers?.has(minion.instanceId)&&(minion.souls??0)>=3&&
        (player.kingReturns?.[minion.instanceId]??0)<3;
      events.push({
        id: allocEventId(draft),
        type: 'MINION_DIED',
        ...(harvestedBy.length&&{harvestedBy}),
        ...(waiting?{royalFate:'waiting' as const}:minion.royalExile?{royalFate:'exile' as const}:{}),
        ownerId,
        instanceId: minion.instanceId,
        cardId: minion.cardId,
        boardIndex: slotIndex,
        slotIndex,
      });

      if (minion.midasRaidKillSource && hasMidasRaid(draft,opponentId)) {
        gainResource(draft,opponentId,'YELLOW',2,MIDAS_RAID_ID,events);
      }
      const graveCardId = boardCardIdInOtherZone(minion.coreWhiteSpiritOriginalId??minion.cardId);
      const def = findCardDef(minion.coreWhiteSpiritOriginalId?minion.cardId:graveCardId);
      if(waiting){
        (player.returningKings??=[]).push({instanceId:minion.instanceId,slot:slotIndex,souls:minion.souls!-3,token:minion.createdToken});
        events.push({id:allocEventId(draft),type:'FINAL_TRIGGER_FIRED',playerId:ownerId,
          sourceInstanceId:minion.instanceId,cardId:minion.cardId});
      }else if(minion.royalExile || minion.soulHarvestSpent){
        recordExiledBoardCard(draft,minion);
        events.push({id:allocEventId(draft),type:'CREATURE_LEFT_BOARD',ownerId,instanceId:minion.instanceId,
          cardId:minion.cardId,destination:'EXILE'});
      }else if (!replacement && def?.finalTriggerExilesSelf && !suppressFinalTriggers?.has(minion.instanceId)) {
        recordExiledBoardCard(draft,minion);
        events.push({id:allocEventId(draft),type:'FINAL_TRIGGER_FIRED',playerId:ownerId,
          sourceInstanceId:minion.instanceId,cardId:minion.cardId});
        events.push({id:allocEventId(draft),type:'CREATURE_LEFT_BOARD',ownerId,instanceId:minion.instanceId,
          cardId:minion.cardId,destination:'EXILE'});
      } else if (!replacement && def) {
        addCardToGraveyard(
          draft,
          ownerId,
          { instanceId: minion.instanceId, cardId: graveCardId, gbrXinglingMask:minion.gbrXinglingMask,gbrXinglingUsedTurn:minion.gbrXinglingUsedTurn,myrEgg:minion.myrEgg, myrHatch:minion.myrHatch, midasStatueCost:minion.midasStatueCost,midasCoatingCost:minion.midasCoatingCost, coloredManaDiscount: minion.coloredManaDiscount,coreWhiteGenericCost:minion.coreWhiteGenericCost,fixedManaPip:minion.fixedManaPip,...(minion.createdToken&&{createdToken:true}) },
          events,
          ((minion.coreWhiteSpiritOriginalId?findCardDef(graveCardId)?.collectible:def.collectible) || def.resourceOnTokenDeath === true) && !['dec13-midas-020','dec13-midas-021'].includes(def.id) && !minion.denyDeathResources && (minion.denyGraveResourceThroughTurn ?? -1) < draft.turnNumber,
          minion.graveClaimedBy ?? (draft.players[opponentId].graveyardFogActive ? opponentId : ownerId),
        );
        graveDeaths[ownerId] += 1;
        if(!suppressFinalTriggers?.has(minion.instanceId)&&!minion.myrSeal)resolveMidasStatueDeath(draft,ownerId,minion,events);
        if(minion.statuses.spore>0)sporeDeaths.push(minion);
      }
    }
    for(const owner of Object.values(draft.players)){
      const greenDeaths=deadList.filter(({minion})=>minion.ownerId===owner.id&&(findCardDef(minion.cardId)?.manaCost.colored.GREEN??0)>0).length;
      if(!greenDeaths)continue;
      for(const altar of owner.altars??[]){
        const def=altar&&findCardDef(altar.cardId);
        if(!altar||!def?.harvestGreenDeaths)continue;
        const total=(altar.harvestGreenDeathRemainder??0)+greenDeaths;
        const triggers=Math.floor(total/3);
        altar.harvestGreenDeathRemainder=total%3;
        if(triggers){
          gainResource(draft,owner.id,'GREEN',3*triggers,def.id,events);
          const foods=getAllCards().filter(c=>c.food&&!c.retired&&!c.foodRandomExcluded);
          for(let i=0;i<triggers&&foods.length;i++){
            const roll=nextInt(draft.rngState,foods.length);draft.rngState=roll.nextState;
            owner.hand.push({cardId:foods[roll.value]!.id,instanceId:allocInstanceId(draft)});
          }
        }
      }
    }
    const threshold = soulHarvestThreshold(findCardDefView);
    for (const ownerId of ['player', 'ai'] as const) {
      if (!graveDeaths[ownerId]) continue;
      const owner = draft.players[ownerId];
      owner.graveyard = awardSoulsForCreatureDeaths(
        owner.graveyard, priorGraveLengths[ownerId], ownerId, graveDeaths[ownerId], threshold,
      );
    }

    // The Forgotten Necropolis sees only this batch of real deaths, never milling itself.
    for(const side of ['player','ai'] as const){
      const owner=draft.players[side];
      if(owner.field?.cardId==='black-v2-125')owner.field.necropolisDeaths=(owner.field.necropolisDeaths??0)+deaths[side];
      if(owner.field?.cardId!=='black-v2-156')continue;
      for(let i=0;i<graveDeaths[side];i++){
        owner.field.forgottenDeaths=(owner.field.forgottenDeaths??0)+1;
        if(!owner.deck.length)continue;
        const mode=owner.field.forgottenDeaths%2===0&&findCardDef(owner.deck[0]!.cardId)?.rarity==='LEGENDARY'?'draw':'mill';
        const marker:Extract<GameEvent,{type:'NECROPOLIS_ZONE_TRANSFER'}>={id:allocEventId(draft),type:'NECROPOLIS_ZONE_TRANSFER',
          playerId:side,cardId:'black-v2-156',instanceId:owner.field.instanceId,mode,count:0};
        events.push(marker);
        const before=owner.deck.length;
        if(mode==='draw')drawCards(draft,side,1,events);
        else{
          const card=owner.deck.shift()!;
          owner.hiddenZoneEpoch=(owner.hiddenZoneEpoch??0)+1;
          addCardToGraveyard(draft,side,card,events,false);
        }
        marker.count=Math.max(0,before-owner.deck.length);
      }
    }

    // Only deaths that actually entered a grave grant progress; settle outside the death loop.
    for(const dead of sporeDeaths){
      addInfection(draft.players[dead.ownerId].hand,1);
      advanceCanopyInfection(draft.players[dead.ownerId]);
      for(const side of dead.sporeHeartOwners??[]){
        gainResource(draft,side,'GREEN',1,SPORE_HEART_ID,events);
        const rng=nextInt(draft.rngState,100);draft.rngState=rng.nextState;
        if(rng.value<10){
          const colors=MANA_COLOR_ORDER.filter(c=>c!=='GREEN');
          const roll=nextInt(draft.rngState,colors.length);draft.rngState=roll.nextState;
          gainResource(draft,side,colors[roll.value],1,SPORE_HEART_ID,events);
        }
      }
    }

    // Reserve the dead creature's own slot before incidental death summons can
    // use it. Clear all simultaneous deaths first so neither form is mistaken
    // for one of the creatures in the same lethal batch.
    for (const {ownerId, slotIndex, minion, replacement} of deadList) {
      if (!replacement) continue;
      events.push({
        id: allocEventId(draft),
        type: 'FINAL_TRIGGER_FIRED',
        playerId: ownerId,
        sourceInstanceId: minion.instanceId,
        cardId: minion.cardId,
      });
      const nextId=allocInstanceId(draft);
      placeMinionInSlot(draft, ownerId, replacement, nextId, slotIndex, undefined, events);
    }

    if (cascadeDepth < 8) {
      reactToCreatureDeaths(draft, events, deaths, cause === 'COMBAT' && cascadeDepth === 0, deadList);
      for (const ownerId of ['player','ai'] as const) {
        for (const minion of getBoardMinions(draft.players[ownerId])) {
          const def = findCardDef(minion.cardId);
          if (def?.summonsOnAnyCreatureDeath) resolveEffects(draft,ownerId,def,minion.instanceId,undefined,events,0,
            [{type:'SUMMON_TOKEN',tokenCardId:def.summonsOnAnyCreatureDeath,count:deadList.length}]);
        }
      }
      for(const dead of sporeDeaths)for(const side of dead.sporeBloomOwners??[]){
        resolveEffects(draft,side,getCardDef(SPORE_BLOOM_ID),dead.instanceId,undefined,events,0,
          [{type:'SUMMON_TOKEN',tokenCardId:BLOOD_SAPLING_ID,count:1}]);
      }
      // Incidental death summons also settle before damage Final Triggers.
      for (const { ownerId, minion } of deadList) {
        const owner = draft.players[ownerId];
        for (const hook of minion.allyDeathSummons ?? []) {
          const usage = owner.allyDeathSummonUsage ??= {};
          const previous = usage[hook.sourceId]?.turnNumber === draft.turnNumber ? usage[hook.sourceId].count : 0;
          const token = findCardDef(hook.cardId);
          const slot = chooseFreeBoardSlot(owner);
          if (previous >= hook.limit || !token || slot === undefined) continue;
          usage[hook.sourceId] = {turnNumber:draft.turnNumber,count:previous+1};
          placeMinionInSlot(draft,ownerId,token,allocInstanceId(draft),slot,{isToken:true,tokenSource:hook.sourceCardId ? findCardDef(hook.sourceCardId) : undefined},events);
        }
      }
      const triggerOrder=[...deadList].sort((a,b)=>finalTriggerPriority(a.minion.cardId)-finalTriggerPriority(b.minion.cardId));
      for (const { ownerId, slotIndex, minion, replacement, attackAtDeath } of triggerOrder) {
        const def = findCardDef(minion.cardId);
        if (!minion.myrSeal && !minion.natureFinalLife && !suppressFinalTriggers?.has(minion.instanceId) && def && ((def.finalTrigger?.length ?? 0)>0 || minion.grantedFrontDamageFinal)) {
          if (!replacement) events.push({
            id: allocEventId(draft),
            type: 'FINAL_TRIGGER_FIRED',
            playerId: ownerId,
            sourceInstanceId: minion.instanceId,
            cardId: minion.cardId,
          });
          if (minion.grantedFrontDamageFinal) {
            const opposite = draft.players[getOpponentId(ownerId)].board[slotIndex];
            if (opposite) applyDamage(draft,ownerId,minion.instanceId,def.id,{kind:'MINION',instanceId:opposite.instanceId},minion.grantedFrontDamageFinal,events);
          }
          const nested = resolveEffects(
            draft,
            ownerId,
            def,
            minion.instanceId,
            undefined,
            events,
            0,
            def.id==="dec12-gray-026"?[{type:"GAIN_CLOCK_TIME",seconds:20*(minion.grayV2PhaseActual??0)}]:
            def.id==='million-year-036' ? (minion.millionYearAnkylosaurus==='WALL' ?
              [{type:'GAIN_ARMOR',target:'SELF_HERO',amount:4}] : minion.millionYearAnkylosaurus==='BLEED' ?
              [{type:'ADD_GENERATED_CARD_TO_HAND',cardId:'million-year-token-ankylosaurus-tail'}] : []) : (def.finalTrigger??[]),
            slotIndex,
            attackAtDeath+(minion.cardId==='dec11-white-055'?(minion.coreWhiteOathHealing??0):0),
            minion.whiteDomeCharges,
            undefined,
            minion.midasBonusRefund,
          );
          for (const id of nested) {
            pendingMarked.add(id);
          }
        }
      }
    }

    cascadeDepth += 1;
  }
  gbrRedCleanEmptyRay(draft);
  for (const owner of Object.values(draft.players)) {
    for (const survivor of getBoardMinions(owner)) delete survivor.midasRaidKillSource;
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
  delete draft.pendingDrawHandChoice;
  delete draft.pendingBoardKeepChoice;
  draft.combat = null;
  draft.clock.activeClockPlayer = null;

  events.push({
    id: allocEventId(draft),
    type: 'GAME_OVER',
    winner,
    reason: 'HP_ZERO',
    turnNumber: draft.turnNumber,
  });
}

/**
 * Triggers END_OF_TURN_ARMOR and END_OF_TURN_DAMAGE for the active Field belonging to `playerId`.
 */
export function tagEndTurnBloodMarks(draft:GameState,owner:PlayerId,events:GameEvent[]):void {
  const enemy=draft.players[getOpponentId(owner)];
  for(const leech of getBoardMinions(draft.players[owner])){
    if(leech.myrSeal||!findCardDef(leech.cardId)?.endTurnBloodMark||getEffectiveCreatureStats(draft,leech).health<=0)continue;
    const choices=getBoardMinions(enemy).filter(m=>getEffectiveCreatureStats(draft,m).health>0);
    if(!choices.length)continue;
    const roll=nextInt(draft.rngState,choices.length);draft.rngState=roll.nextState;
    applyStatus(draft,owner,{kind:'MINION',instanceId:choices[roll.value].instanceId},'bloodMark',1,events);
  }
}

export function triggerOwnerTurnEndCreatureEffects(draft:GameState,owner:PlayerId,events:GameEvent[],marked:ReadonlySet<string>):void {
  for(const side of Object.values(draft.players))for(const m of getBoardMinions(side)){
    if(m.diveState||marked.has(m.instanceId)||getEffectiveCreatureStats(draft,m).health<=0)continue;
    for(const mark of m.millionYearDevourMarks??[]){
      if(mark.casterId!==owner||getEffectiveCreatureStats(draft,m).health<=0)continue;
      buffCreature(draft,m,0,-2,false,undefined,events);
      healTarget(draft,owner,'million-year-045',{kind:'HERO',playerId:owner},2,events);
    }
  }
  for(const m of getBoardMinions(draft.players[owner])){
    if(m.myrSeal||marked.has(m.instanceId)||getEffectiveCreatureStats(draft,m).health<=0)continue;
    const def=findCardDef(m.cardId);
    if(def?.ownerTurnEndEffects?.length){
      const lethal=resolveEffects(draft,owner,def,m.instanceId,undefined,events,0,def.ownerTurnEndEffects);
      if(lethal.size)resolveDeaths(draft,events,lethal);
    }
  }
}

export function triggerEndOfTurnFields(
  draft: GameState,
  playerId: PlayerId,
  events: GameEvent[],
): void {
  const field = draft.players[playerId].field;
  if (!field) return;

  const opponentId = getOpponentId(playerId);
  const def = findCardDef(field.cardId);
  const aura = def?.fieldAura;
  if (!aura) return;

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
      field.instanceId,
      field.cardId,
      { kind: 'HERO', playerId: opponentId },
      aura.amount,
      events,
    );
  }
}

/**
 * Clears all temporary end-of-turn buffs/keywords across both boards, clamps health <= maxHealth
 * (NO auto-heal at EOT!), and clears Sleep on `activePlayerId`'s creatures so each player
 * experiences exactly 1 restrained attack turn.
 */
export function cleanupEndOfTurn(
  draft: GameState,
  events: GameEvent[],
  activePlayerId?: PlayerId,
): void {
  forfeitSpeedrunners(draft,events);
  expireMidasTemporaryMana(draft,events);
  emberEndTurn(draft,activePlayerId,events);
  for(const p of Object.values(draft.players))if(p.edenTemporaryMana){
    for(const color of Object.keys(p.edenTemporaryMana) as ManaColor[])p.manaPool[color]=Math.max(0,p.manaPool[color]-(p.edenTemporaryMana[color]??0));
    delete p.edenTemporaryMana;emitManaUpdated(draft,p.id,events);
  }
  const grinDeaths=new Set(Object.values(draft.players).flatMap(getBoardMinions)
    .filter(m=>m.purpleGrinDeathTurn!==undefined && m.purpleGrinDeathTurn<=draft.turnNumber).map(m=>m.instanceId));
  if(grinDeaths.size) resolveDeaths(draft,events,grinDeaths);
  for(const p of Object.values(draft.players)){
    if((p.purplePainHealThroughTurn??Infinity)<=draft.turnNumber)delete p.purplePainHealThroughTurn;
  }
  const darkness=draft.purpleDarknessRestore;
  if (darkness && darkness.atTurn<=draft.turnNumber) {
    delete draft.purpleDarknessRestore;
    const from=draft.timeOfDay;
    draft.timeOfDay=darkness.timeOfDay;
    emberDaybreak(draft,from,events);
    if (from!==darkness.timeOfDay){
      syncEresaForms(draft);
      syncEvangelineForms(draft);
      syncHydraQueenForms(draft);
      syncValerianSunlightBurn(draft,events);
      events.push({id:allocEventId(draft),type:'TIME_OF_DAY_CHANGED',from,to:darkness.timeOfDay,
        roundNumber:draft.roundNumber,turnNumber:draft.turnNumber,reason:'CARD_EFFECT'});
    }
  }
  let clearedBuffCount = 0;

  for (const ownerId of ['player', 'ai'] as const) {
    const owner = draft.players[ownerId];
    for (const minion of [...getBoardMinions(owner), ...owner.phasedOut.map(({ minion }) => minion)]) {
      if ((minion.cannotFightThroughTurn ?? Infinity) <= draft.turnNumber) delete minion.cannotFightThroughTurn;
      if ((minion.weakenedThisTurn ?? Infinity) <= draft.turnNumber) delete minion.weakenedThisTurn;
      for (const pending of minion.pendingEndTurnArmor ?? []) {
        if (pending.atTurn !== draft.turnNumber || pending.ownerId !== activePlayerId ||
          !owner.board.some((entry) => entry === minion)) continue;
        minion.timedArmor = [...(minion.timedArmor ?? []), { throughTurn: draft.turnNumber + 1, amount: pending.amount }];
        gainArmor(draft, pending.ownerId, { kind: 'MINION', instanceId: minion.instanceId }, pending.amount, events);
      }
      if (minion.pendingEndTurnArmor) {
        const future = minion.pendingEndTurnArmor.filter(({ atTurn }) => atTurn > draft.turnNumber);
        if (future.length) minion.pendingEndTurnArmor = future;
        else delete minion.pendingEndTurnArmor;
      }
    }
    const grinPhased = new Set(owner.phasedOut
      .filter(({minion}) => (minion.purpleGrinDeathTurn ?? Infinity) <= draft.turnNumber)
      .map(({minion}) => minion.instanceId));
    // Phase-out protects an absent creature from board effects, not their expiry.
    const expiringPhased = owner.phasedOut.filter(entry => entry.retryIfBoardFull || entry.minion.proudMaidCasts ||
      entry.minion.expireGrantedHealth || grinPhased.has(entry.minion.instanceId) ||
      (entry.minion.purpleGrinBuffTurn??Infinity)<=draft.turnNumber).map(entry => entry.minion);
    for (const {minion} of owner.phasedOut) {
      if (grinPhased.has(minion.instanceId)) delete minion.purpleGrinDeathTurn;
    }
    for (const minion of [...getBoardMinions(owner), ...expiringPhased]) {
      if ((minion.purpleGrinBuffTurn??Infinity)<=draft.turnNumber) delete minion.purpleGrinBuffTurn;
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

      if (minion.expireGrantedHealth) {
        minion.health-=minion.expireGrantedHealth;
        delete minion.expireGrantedHealth;
      }
      if (minion.proudMaidCasts) {
        const casts = minion.proudMaidCasts;
        delete minion.proudMaidCasts;
        minion.health -= 3 * casts; // Remove the temporary added HP before the penalty.
        buffCreature(draft,minion,-6*casts,-6*casts,false,undefined,events);
      }
      if (minion.health > minion.maxHealth) {
        minion.health = minion.maxHealth;
      }

      if (activePlayerId === ownerId && minion.statuses.sleep > 0) {
        minion.statuses.sleep = 0;
      }
    }
  }

  events.push({
    id: allocEventId(draft),
    type: 'END_OF_TURN_CLEANUP',
    turnNumber: draft.turnNumber,
    healedCount: 0,
    clearedBuffCount,
  });
}

export function putPhasedCreatureBack(
  draft:GameState,playerId:PlayerId,entry:PlayerState['phasedOut'][number],slot:number,events:GameEvent[],
):void {
  resetGrayV2HeirOnReturn(draft,entry);
  const updatedPlayer=draft.players[playerId];
  const returning = entry.minion;
  returning.slotIndex = slot;
  const locked = returning.edenStatsLocked || findCardDef(returning.cardId)?.cannotGainStats;
  const attackBonus = locked ? Math.min(0, entry.bonusAttack) : entry.bonusAttack;
  const healthBonus = locked ? Math.min(0, entry.bonusHealth) : entry.bonusHealth;
  returning.attack = Math.max(0, returning.attack + attackBonus);
  returning.health = Math.max(1, returning.health + healthBonus);
  returning.maxHealth = Math.max(1, returning.maxHealth + healthBonus);
  if(returning.myrRevivalHp){returning.health=returning.maxHealth=13;delete returning.myrRevivalHp;}
  returning.tapped = returning.skipUntapOwnerTurns !== undefined;
  returning.summoningSickness = false;
  returning.enteredBoardAtTurn=draft.turnNumber;
  if(entry.grantOnReturn&&!returning.keywords.includes(entry.grantOnReturn))returning.keywords.push(entry.grantOnReturn);
  if(returning.myrReturnTraits){for(const kw of returning.myrReturnTraits)if(!returning.keywords.includes(kw))returning.keywords.push(kw);delete returning.myrReturnTraits;}
  returning.activatedUsedThisTurn = false;
  if (returning.keywords.includes('TITAN')) returning.titanLockedSlot = chooseTitanLockSlot(updatedPlayer, slot);
  updatedPlayer.board[slot] = returning;
  applyGbrFreezeField(draft,returning);

  events.push({
    id: allocEventId(draft),
    type: 'CREATURE_PHASED_IN',
    ownerId: playerId,
    instanceId: returning.instanceId,
    cardId: returning.cardId,
    slotIndex: slot,
    attack: returning.attack,
    health: returning.health,
  });
  applySearingCenter(draft, returning, events);
  grantFirstFlankEntry(draft,returning,events);
  grayV2OnReturn(draft,returning,events);
}

/** Process the phasing countdown only at the selected owner-turn boundary. */
export function returnPhasedCreatures(
  draft: GameState, playerId: PlayerId, events: GameEvent[], boundary: 'START' | 'END',
): void {
  const updatedPlayer = draft.players[playerId];
  if (updatedPlayer.phasedOut.length > 0) {
    const remainingPhased = [];
    for (const entry of updatedPlayer.phasedOut) {
      if(entry.tofuReturnTurn!==undefined||entry.grayV2Outside||entry.minion.timePhase || entry.grayPugAway || entry.grayTempoDueTurn!==undefined || entry.grayDragonReturnTurn!==undefined){remainingPhased.push(entry);continue;}
      if ((entry.returnAt ?? 'START') !== boundary) {
        remainingPhased.push(entry);
        continue;
      }
      entry.turnsRemaining = Math.max(0, entry.turnsRemaining - 1);
      if (entry.turnsRemaining > 0) {
        remainingPhased.push(entry);
        continue;
      }

      if(entry.chooseGraySlot){remainingPhased.push(entry);continue;}
      const slot = chooseFreeBoardSlot(updatedPlayer, entry.minion.slotIndex);
      if (slot !== undefined) {
        putPhasedCreatureBack(draft,playerId,entry,slot,events);
      } else if (entry.exileIfBoardFull) {
        recordExiledBoardCard(draft,entry.minion);
        events.push({id:allocEventId(draft),type:"CREATURE_LEFT_BOARD",ownerId:playerId,instanceId:entry.minion.instanceId,cardId:entry.minion.cardId,destination:"EXILE"});
      } else if (entry.retryIfBoardFull) {
        // Keep the original instance and board-only state when the board is full.
        // Retry at the next matching owner-turn boundary; neither draw, death nor ETB has occurred.
        remainingPhased.push(entry);
      } else {
        updatedPlayer.hand.push({
          instanceId: entry.minion.instanceId,
          cardId: entry.minion.cardId,
        });
        events.push({
          id: allocEventId(draft),
          type: 'CREATURE_PHASED_IN',
          ownerId: playerId,
          instanceId: entry.minion.instanceId,
          cardId: entry.minion.cardId,
          slotIndex: -1,
          attack: entry.minion.attack,
          health: entry.minion.health,
          bounced: true,
        });
      }
    }
    updatedPlayer.phasedOut = remainingPhased;
  }

}

/**
 * Starts a turn for `playerId`:
 * - Advances `dayNightTurnsElapsed` (10-turn Day/Night cycle; flips timeOfDay & applies Sleep)
 * - Resets turnStep = 'MANA_PICK', clears combat, resets turnRemainingMs & syncs clock
 * - Untaps creatures/Field, refills manaPool, resets resourceUsesThisTurn
 * - Returns phasedOut minions whose countdown expired
 * - Resolves start-of-turn Laceration & Freeze/Wet triggers
 * - Resolves global hand expiries and delayed draws for both players
 * - Draws 1 card & checks deaths/hero death
 */
function resolveCreatureEchoes(draft:GameState,events:GameEvent[]):void {
  for (const ownerId of ['player','ai'] as const) {
    const owner = draft.players[ownerId];
    const queued = owner.pendingCreatureEchoes ?? [];
    delete owner.pendingCreatureEchoes;
    for (const source of queued) {
      const definition = findCardDef('glo-echo-'+source);
      const slot = chooseFreeBoardSlot(owner);
      if (definition && slot !== undefined) {
        placeMinionInSlot(draft,ownerId,definition,allocInstanceId(draft),slot,{isToken:true},events);
      }
    }
  }
}

function resolveScheduledBlueEffects(draft: GameState, events: GameEvent[], beforeStatusExpiry: boolean, deadlinesOnly = false): void {
  for (const ownerId of ['player','ai'] as const) {
    const owner = draft.players[ownerId];
    const due = owner.scheduledBlueEffects?.filter(entry =>
      (!deadlinesOnly || (entry.dueTurn !== undefined && !entry.ownerOnly)) &&
      entry.effects.some(effect => effect.type === 'REVERSE_RAIN_TICK') === beforeStatusExpiry &&
      (!entry.ownerOnly || ownerId === draft.activePlayer) &&
      (entry.dueTurn === undefined || entry.dueTurn <= draft.turnNumber)) ?? [];
    if (!due.length) continue;
    owner.scheduledBlueEffects = owner.scheduledBlueEffects?.filter(entry => !due.includes(entry)) ?? [];
    for (const entry of due) {
      if (entry.dueTurn === undefined && entry.turns > 1) owner.scheduledBlueEffects.push({...entry,turns:entry.turns-1});
      const def = findCardDef(entry.cardId);
      if (!def) continue;
      const marked = resolveEffects(draft, ownerId, def, entry.sourceInstanceId, undefined, events, 0, entry.effects);
      resolveDeaths(draft,events,marked);
      checkHeroDeath(draft,events);
      if (draft.winner) break;
    }
    if (draft.winner) break;
  }
}

function resolveScheduledMeteors(draft: GameState, events: GameEvent[]): void {
  for (const ownerId of ['player', 'ai'] as const) {
    const owner = draft.players[ownerId];
    const due = owner.pendingMeteors?.filter(meteor => meteor.dueTurn <= draft.turnNumber) ?? [];
    if (due.length) owner.pendingMeteors = owner.pendingMeteors?.filter(meteor => meteor.dueTurn > draft.turnNumber);
    for (const meteor of due) {
      const source = findCardDef(meteor.cardId);
      if (!source) continue;
      events.push({ id: allocEventId(draft), type: 'METEOR_IMPACT', playerId: ownerId, cardId: meteor.cardId });
      const marked = resolveEffects(draft, ownerId, source, meteor.sourceInstanceId, undefined, events, 0, [
        { type: 'AFFECT_FILTERED_CREATURES', scope: 'BOTH', filter: {}, action: { kind: 'DAMAGE', amount: meteor.amount } },
      ]);
      resolveDeaths(draft, events, marked);
      checkHeroDeath(draft, events);
      if (draft.winner) return;
    }
  }
}

/** Only already-scheduled results age. Owner-bound callbacks retain their required real boundary. */
function advanceDelayedClock(draft: GameState, events: GameEvent[]): void {
  advanceEggs(draft,'player',events,2);advanceEggs(draft,'ai',events,2);
  for (const owner of Object.values(draft.players)) {
    const earlier = (turn: number) => Math.max(draft.turnNumber, turn - 2);
    owner.grayV2BankDamageJobs?.forEach(j=>{j.dueTurn=earlier(j.dueTurn);});
    owner.grayV2Deliveries?.forEach(j=>{j.dueTurn=earlier(j.dueTurn);});
    owner.grayV2ExileJobs?.forEach(j=>{j.dueTurn=earlier(j.dueTurn);});
    owner.grayV2WheelJobs?.forEach(j=>{j.dueTurn=earlier(j.dueTurn);});
    owner.grayV2SlotJobs?.forEach(j=>{j.dueTurn=earlier(j.dueTurn);});
    owner.grayV2ClockJobs?.forEach(j=>{j.dueTurn=earlier(j.dueTurn);});
    owner.grayV2Luggage?.forEach(j=>{j.dueTurn=earlier(j.dueTurn);});
    owner.timeJobs?.forEach(j=>{if(j.kind!=="WATCH")j.turns=Math.max(1,j.turns-1);});
    owner.scheduledDraws?.forEach(draw => { draw.dueTurn = earlier(draw.dueTurn); });
    owner.pendingMeteors?.forEach(meteor => { meteor.dueTurn = earlier(meteor.dueTurn); });
    owner.scheduledBlueEffects?.forEach(effect => {
      if (effect.dueTurn !== undefined) effect.dueTurn = earlier(effect.dueTurn);
    });
    if (owner.scheduledGrayManaTurns) owner.scheduledGrayManaTurns = owner.scheduledGrayManaTurns.map(earlier);
    if (owner.scheduledGrayDragonClaws) owner.scheduledGrayDragonClaws=owner.scheduledGrayDragonClaws.map(entry=>({...entry,dueTurn:earlier(entry.dueTurn)}));
    for (const entry of owner.scheduledGrayCore ?? []) entry.turns = Math.max(1, entry.turns - 1);
    const trainParts = getBoardMinions(owner);
    for (const entry of owner.phasedOut) {
      trainParts.push(entry.minion);
      if(entry.grayDragonReturnTurn!==undefined) entry.grayDragonReturnTurn=earlier(entry.grayDragonReturnTurn);
      else if (entry.grayTempoDueTurn !== undefined) entry.grayTempoDueTurn = earlier(entry.grayTempoDueTurn);
      else entry.turnsRemaining = entry.turnsRemaining > 1 ? entry.turnsRemaining - 1 : entry.turnsRemaining;
    }
    for (const minion of trainParts) {
      if (minion.grayTrainDueTurn !== undefined) minion.grayTrainDueTurn = earlier(minion.grayTrainDueTurn);
    }
  }
  advanceGrayDragon(draft,events);
  if(draft.winner)return;
  advanceGrayTempo(draft,events);
  advanceGrayTrain(draft,events);
  resolveScheduledMeteors(draft,events);
  if (draft.winner) return;
  resolveScheduledDraws(draft,events);
  if (draft.winner) return;
  resolveScheduledBlueEffects(draft,events,false,true);
}

export function startTurn(
  draft: GameState,
  playerId: PlayerId,
  events: GameEvent[],
): void {
  for(const side of Object.values(draft.players))for(const m of getBoardMinions(side)){
    if(m.manorGuestWaitUntil?.owner===playerId&&draft.turnNumber>m.manorGuestWaitUntil.afterTurn){
      delete m.manorGuestWaitUntil;
      if((m.skipUntapOwnerTurns??0)===0){delete m.skipUntapOwnerTurns;setCreatureTapped(draft,m.ownerId,m,false,events);}
    }
  }
  for(const pact of [...(draft.players[playerId].coreWhitePacts??[])])if(pact.kind==="NO_COMBAT"&&draft.turnNumber>=pact.throughTurn)finishCoreWhitePact(draft,playerId,pact,true,events);
  timeBeforeStart(draft,playerId);
  expireGrayCoins(draft,events);
  for (const owner of Object.values(draft.players)) {
    for (const card of owner.hand) delete card.temporaryBlueManaDiscount;
    if (owner.flaskBlueThisTurn) {
      owner.manaPool.BLUE = Math.max(0, owner.manaPool.BLUE - owner.flaskBlueThisTurn);
      emitManaUpdated(draft, owner.id, events);
    }
    delete owner.flaskBlueThisTurn;
  }
  if (draft.searingCenterAuras) {
    const active = draft.searingCenterAuras.filter(aura => aura.throughTurn >= draft.turnNumber);
    if (active.length) draft.searingCenterAuras = active;
    else delete draft.searingCenterAuras;
  }
  for (const side of Object.values(draft.players)) {
    if((side.coreWhiteWardThroughTurn??Infinity)<draft.turnNumber)delete side.coreWhiteWardThroughTurn;
    for(const m of [...getBoardMinions(side),...side.phasedOut.map(p=>p.minion)]){
      if((m.coreWhiteZeroThroughTurn??Infinity)<draft.turnNumber)delete m.coreWhiteZeroThroughTurn;
      if((m.coreWhiteNoAttackThroughTurn??Infinity)<draft.turnNumber)delete m.coreWhiteNoAttackThroughTurn;
      if(m.statuses.prisonFreezeThroughTurn!==undefined&&m.statuses.prisonFreezeThroughTurn<draft.turnNumber){
        delete m.statuses.prisonFreezeThroughTurn;
        if(!isFrozen(m.statuses)){
          if(m.health>0)addFrostResistance(m.statuses);
          events.push({id:allocEventId(draft),type:'STATUS_REMOVED',sourcePlayerId:playerId,
            target:{kind:'MINION',instanceId:m.instanceId},status:'freeze',amount:1,totalStacks:0});
        }
      }
    }
    if(side.slotLockedThroughTurn){
      const surviving=Object.entries(side.slotLockedThroughTurn).filter(([,through])=>through!==undefined&&through>=draft.turnNumber);
      if(surviving.length)side.slotLockedThroughTurn=Object.fromEntries(surviving);
      else delete side.slotLockedThroughTurn;
    }
    if (side.centerLockedThroughTurn !== undefined && side.centerLockedThroughTurn < draft.turnNumber) {
      delete side.centerLockedThroughTurn;
    }
  }
  delete draft.players[playerId].combatAttackCap;
  const prevBoard = draft.players[playerId].board;
  const previouslyTappedIds = new Set(
    prevBoard
      .filter((m): m is MinionInstance => m !== null && m.tapped)
      .map((m) => m.instanceId),
  );

  // AFK Bride's Altar delegates every remaining owner turn to actual AI.
  if((draft.players[playerId].grayV2BrideAfkTurnsRemaining??0)>0)beginGrayV2AutoTurn(draft,playerId);
  // AFK still starts a normal turn but offers no discretionary mana selection.
  draft.turnStep = isGrayAfk(draft, playerId) ? 'MAIN_1' : 'MANA_PICK';
  draft.combat = null;
  draft.clock.turnRemainingMs = TURN_GUIDELINE_MS;
  syncActiveClockPlayer(draft);

  for (const owner of Object.values(draft.players)) {
    const creatures = [...getBoardMinions(owner), ...owner.phasedOut.map(({ minion }) => minion)];
    for (const minion of creatures) {
      if(minion.grayKeywordRemoval?.length){
        const active=minion.grayKeywordRemoval.filter(rule=>rule.throughTurn>=draft.turnNumber);
        if(active.length)minion.grayKeywordRemoval=active;
        else delete minion.grayKeywordRemoval;
      }
      if(minion.grayHealthLayers?.length){
        const active = minion.grayHealthLayers.filter(layer=>layer.throughTurn>=draft.turnNumber);
        const expired= minion.grayHealthLayers.filter(layer=>layer.throughTurn<draft.turnNumber);
        if(expired.length){
          const loss=expired.reduce((sum,layer)=>sum+layer.amount,0);
          buffCreature(draft,minion,0,-loss,false,undefined,events);
        }
        if(active.length)minion.grayHealthLayers=active;
        else delete minion.grayHealthLayers;
      }
      if (minion.timedArmor) {
        const active = minion.timedArmor.filter(({ throughTurn }) => throughTurn >= draft.turnNumber);
        const expired = minion.timedArmor.filter(({ throughTurn }) => throughTurn < draft.turnNumber);
        minion.armor = Math.max(0, minion.armor - expired.reduce((sum, layer) => sum + layer.amount, 0));
        if (active.length) minion.timedArmor = active;
        else delete minion.timedArmor;
      }
      if (minion.timedKeywords) {
        const active = minion.timedKeywords.filter(({ throughTurn }) => throughTurn >= draft.turnNumber);
        if (active.length) minion.timedKeywords = active;
        else delete minion.timedKeywords;
      }
      if (!minion.timedAttackReductions) continue;
      const active = minion.timedAttackReductions.filter(({ throughTurn }) => throughTurn >= draft.turnNumber);
      if (active.length) minion.timedAttackReductions = active;
      else delete minion.timedAttackReductions;
    }
  }

  // Day/Night 10-turn cycle
  draft.dayNightTurnsElapsed += 1;
  if (draft.dayNightTurnsElapsed >= DAY_NIGHT_CYCLE_TURNS) {
    const prevTime = draft.timeOfDay;
    draft.timeOfDay = prevTime === 'DAY' ? 'NIGHT' : 'DAY';
    emberDaybreak(draft,prevTime,events);
    advanceGraveyardFog(draft);
    syncEresaForms(draft);
          syncEvangelineForms(draft);
          syncHydraQueenForms(draft);
    draft.dayNightTurnsElapsed = 0;

    events.push({
      id: allocEventId(draft),
      type: 'TIME_OF_DAY_CHANGED',
      from: prevTime,
      to: draft.timeOfDay,
      roundNumber: draft.roundNumber,
      turnNumber: draft.turnNumber,
      reason: 'AUTO_CYCLE',
    });

    for (const boardOwner of ['player', 'ai'] as const) {
      for (const minion of getBoardMinions(draft.players[boardOwner])) {
        if(minion.guardNextCycleSleep) {
          delete minion.guardNextCycleSleep;
          continue;
        }
        if (!(minion.cardId===TIME_DRAGON&&minion.timeDragonAwake) && !isHydraQueenForm(minion.cardId) && !(minion.heldTime && minion.heldTime.throughTurn >= draft.turnNumber) && !hasKeyword(minion, 'UNTIRING', draft)) {
          minion.statuses.sleep = 1;
          events.push({
            id: allocEventId(draft),
            type: 'STATUS_APPLIED',
            sourcePlayerId: playerId,
            target: { kind: 'MINION', instanceId: minion.instanceId },
            status: 'sleep',
            amount: 1,
            totalStacks: minion.statuses.sleep,
          });
        }
      }
    }
  }

  if (events.some(event => event.type === 'TIME_OF_DAY_CHANGED' && event.reason === 'AUTO_CYCLE' && event.turnNumber === draft.turnNumber)) resolveCreatureEchoes(draft,events);

  const updatedPlayer = applyTurnStartManaAndUntap(draft.players[playerId]);
  draft.players[playerId] = updatedPlayer;
  if(updatedPlayer.field?.cardId==='dec13-green-012'){
    const candidates=getBoardMinions(updatedPlayer).filter(m=>!m.diveState&&!m.myrSeal&&getEffectiveCreatureStats(draft,m).health>0&&hasHydraName(findCardDef(m.cardId)));
    for(let i=0;i<4&&candidates.length;i++){
      const roll=nextInt(draft.rngState,candidates.length);draft.rngState=roll.nextState;
      const m=candidates.splice(roll.value,1)[0]!;
      buffCreature(draft,m,0,0,true,['TRAMPLE'],events);
    }
  }
  const soulMana=updatedPlayer.blackManaNextTurn??0;
  if(soulMana>0){
    delete updatedPlayer.blackManaNextTurn;
    const gained=Math.max(0,Math.min(soulMana,manaCapFor(updatedPlayer,'BLACK')-updatedPlayer.manaPool.BLACK));
    updatedPlayer.manaPool.BLACK+=gained;
    updatedPlayer.edenTemporaryMana={...updatedPlayer.edenTemporaryMana,BLACK:(updatedPlayer.edenTemporaryMana?.BLACK??0)+gained};
    emitManaUpdated(draft,playerId,events);
  }
  if(updatedPlayer.blackMadnessInfusions?.length){
    const due=updatedPlayer.blackMadnessInfusions;
    delete updatedPlayer.blackMadnessInfusions;
    for(const entry of due)if(resolveBlackInfusionStage(draft,playerId,entry.sourceId,entry.stage,events)&&entry.stage<3)
      (updatedPlayer.blackMadnessInfusions??=[]).push({...entry,stage:entry.stage+1});
  }
  ageSeasonalFruit(updatedPlayer.deck);
  if(updatedPlayer.waterRations?.length){
    const pending:NonNullable<PlayerState['waterRations']>=[];
    for(const ration of updatedPlayer.waterRations){
      if(ration.turns>1)pending.push({...ration,turns:ration.turns-1});
      else updatedPlayer.hand.push({cardId:'ccr-blue-058',instanceId:allocInstanceId(draft),createdToken:true,reservedWaterHeal:ration.heal});
    }
    updatedPlayer.waterRations=pending;
  }
  advanceMidasTurn(draft,playerId,events);
  advanceMidasCampaignTurn(draft,playerId,events);
  advanceTofuTurn(draft,playerId,events);
  ageEvangelineCosts(updatedPlayer);
  settleDiveOwnersTurn(draft,playerId,events);

  for (const minion of getBoardMinions(updatedPlayer)) {
    if (!minion.tapped && previouslyTappedIds.has(minion.instanceId)) {
      events.push({
        id: allocEventId(draft),
        type: 'CREATURE_TAPPED',
        ownerId: playerId,
        instanceId: minion.instanceId,
        tapped: false,
      });
    }
  }

  myrStart(draft,playerId,events);
  advanceAltarOwnerTurn(draft,playerId,events);
  advanceGrayCoreAtStart(draft,playerId,events);
  returnPhasedCreatures(draft, playerId, events, 'START');
  advanceGrayV2Jobs(draft,playerId,events);
  for(const egg of getBoardMinions(draft.players[playerId])){
    if(egg.myrSeal||egg.cardId!==MILLION_YEAR_RAPTOR_EGG||egg.millionYearRaptorEggTurns===undefined||egg.health<=0)continue;
    egg.millionYearRaptorEggTurns=Math.max(0,egg.millionYearRaptorEggTurns-1);
    if(egg.millionYearRaptorEggTurns===0)resolveEffects(draft,playerId,getCardDef(egg.cardId),egg.instanceId,undefined,events,0,[{type:'EVOLVE_CREATURE',intoCardId:MILLION_YEAR_RAPTOR,recipient:'SELF'}]);
  }
  syncValerianSunlightBurn(draft,events);
  advanceGrayTempo(draft,events);
  advanceGrayTrain(draft,events);

  events.push({
    id: allocEventId(draft),
    type: 'TURN_STARTED',
    turnNumber: draft.turnNumber,
    roundNumber: draft.roundNumber,
    activePlayer: playerId,
    timeOfDay: draft.timeOfDay,
    dayNightTurnsElapsed: draft.dayNightTurnsElapsed,
  });

  emitManaUpdated(draft, playerId, events);
  emitClockUpdated(draft, events);

  advanceGrayDragon(draft,events);
  if(draft.winner)return;
  resolveScheduledMeteors(draft,events);
  if (draft.winner) return;

  if (draft.phase === 'PLAYING') {
    resolveScheduledBlueEffects(draft,events,true);
  }
  if (draft.phase === 'PLAYING' && updatedPlayer.purpleBloodRain?.length) {
    const pending = updatedPlayer.purpleBloodRain;
    delete updatedPlayer.purpleBloodRain;
    for (const rain of pending) {
      const target:TargetRef={kind:'HERO',playerId};
      if (rain.damageStartsRemaining) {
        (updatedPlayer.purpleBloodRain ??= []).push({...rain,damageStartsRemaining:rain.damageStartsRemaining-1});
        applyDamage(draft,playerId,rain.sourceInstanceId,'dec13-purple-024',target,4,events,{piercing:true});
        checkHeroDeath(draft,events);
        if (draft.winner) return;
      } else healTarget(draft,playerId,'dec13-purple-024',target,16,events);
    }
  }
  resolveStartOfTurnStatuses(draft, playerId, events);
  if(draft.phase==="PLAYING")advanceGrayV2Outside(draft,events);
  resolveDeaths(draft, events);
  checkHeroDeath(draft, events);

  if (draft.phase === 'PLAYING') {
    // Bring phased creatures and newly transformed creatures up to the current time.
    const eresaChanged=syncEresaForms(draft);
    const hydraQueenChanged=syncHydraQueenForms(draft);
    if(syncEvangelineForms(draft)||eresaChanged||hydraQueenChanged) {
      resolveDeaths(draft,events);
      checkHeroDeath(draft,events);
      if(draft.winner)return;
    }
    advanceGrayPugs(draft,playerId,events);
    timeTurnStart(draft,playerId,events);
    emberStartTurn(draft,playerId,events);
    checkHeroDeath(draft,events);if(draft.winner)return;
    for(const pact of draft.players[playerId].coreWhitePacts??[])if(pact.kind==='WATCH_HIGH'&&pact.throughTurn===draft.turnNumber){
      const possible=coreWhiteAllies(draft,playerId),highest=Math.max(-1,...possible.map(m=>getEffectiveCreatureStats(draft,m).attack));
      pact.targetIds=possible.filter(m=>getEffectiveCreatureStats(draft,m).attack===highest).map(m=>m.instanceId);
      pact.violatedIds=[];
    }
    // Priest trials reward only the exact continuously present token, after mana refresh.
    for(const m of getBoardMinions(draft.players[playerId])){
      if(m.coreWhitePriestDueTurn===undefined||draft.turnNumber<m.coreWhitePriestDueTurn||m.diveState)continue;
      delete m.coreWhitePriestDueTurn;
      const p=draft.players[playerId];p.maxManaPool.WHITE=Math.min(manaCapFor(p,'WHITE'),p.maxManaPool.WHITE+1);
      emitManaUpdated(draft,playerId,events);
      exileCreature(draft,m.instanceId,events);
      healTarget(draft,playerId,'core-white-v2-083',{kind:'HERO',playerId},2,events);
    }
    const otherSide=getOpponentId(playerId);
    for(const priest of coreWhiteAllies(draft,otherSide))if(priest.cardId==='core-white-v2-098'&&!priest.myrSeal){
      const options:TargetRef[]=[{kind:'HERO',playerId:'player'},{kind:'HERO',playerId:'ai'}];
      for(const side of ['player','ai'] as const)for(const m of coreWhiteAllies(draft,side))options.push({kind:'MINION',instanceId:m.instanceId});
      if(options.length)healTarget(draft,otherSide,priest.cardId,options[randomWhiteIndex(draft,options.length)],2,events);
    }
    // Start triggers only see creatures still present after start-of-turn statuses.
    for (const minion of getBoardMinions(draft.players[playerId])) {
      if (minion.myrSeal || !findMinionOnBoard(draft, minion.instanceId)) continue;
      const def = findCardDef(minion.cardId);
      if(def?.edenNightSleep&&draft.timeOfDay==='NIGHT'&&!minion.statuses.sleep){const chance=nextInt(draft.rngState,2);draft.rngState=chance.nextState;if(chance.value===0)applyStatus(draft,playerId,{kind:'MINION',instanceId:minion.instanceId},'sleep',1,events);}
      if (!def?.ownerTurnStartEffects?.length) continue;
      const marked = resolveEffects(draft, playerId, def, minion.instanceId, undefined, events,
        0, def.ownerTurnStartEffects);
      resolveDeaths(draft, events, marked);
      checkHeroDeath(draft, events);
      if (draft.winner) break;
    }
  }
  if (draft.phase === 'PLAYING') {
    const owner=draft.players[playerId];
    for(const z of owner.whiteZones??[]) {
      if (z.zone!=='HEAL'||z.caster!==playerId||z.throughTurn<draft.turnNumber) continue;
      const m=owner.board[z.slot];
      if(m) healTarget(draft,playerId,z.cardId,{kind:'MINION',instanceId:m.instanceId},3,events);
    }
    resolveRedExpiry(draft, events);
    gbrRedExpiry(draft,playerId,events);
    const due=owner.returningKings;
    if(due){
      delete owner.returningKings;
      for(const entry of due){
        const slot=chooseFreeBoardSlot(owner,entry.slot);
        if(slot===undefined){
          addCardToGraveyard(draft,playerId,{cardId:SKELETON_KING_ID,instanceId:entry.instanceId,createdToken:entry.token},events,false);
          continue;
        }
        const counts=owner.kingReturns??={};
        counts[entry.instanceId]=(counts[entry.instanceId]??0)+1;
        placeMinionInSlot(draft,playerId,getCardDef(SKELETON_KING_ID),entry.instanceId,slot,
          {isToken:!!entry.token,royalRite:'return',souls:entry.souls},events);
      }
    }
    resolveScheduledDraws(draft, events);
    resolveScheduledBlueEffects(draft,events,false);
    checkHeroDeath(draft, events);
  }
  if (draft.phase === 'PLAYING') {
    if((draft.players[playerId].grayV2OwlPending??0)>0){draft.players[playerId].grayV2NormalDrawPending=true;resumeGrayV2OwlDraw(draft,events);}
    else regularTurnDraw(draft,playerId,events);
  }
  settleAltars(draft,events);
}

export function regularTurnDraw(draft:GameState,playerId:PlayerId,events:GameEvent[]):void{
    // 100% fair top-deck draw for ALL difficulties including Nightmare (zero deck rigging)
    drawCards(draft, playerId, 1, events, 0, 'NORMAL');
    checkHeroDeath(draft, events);
    offerGrayPhaseSlotChoice(draft,events);
}

function applyWhiteDiscount(draft:GameState,owner:PlayerId,amount:number) {
  const color=MANA_COLOR_ORDER[randomWhiteIndex(draft,MANA_COLOR_ORDER.length)];
  for (const inHand of draft.players[owner].hand) {
    const def=findCardDef(inHand.cardId);
    if(!def)continue;
    const remaining=withInstanceManaCost(def,inHand,draft,owner).manaCost;
    if((remaining.colored[color]??0)>0)
      inHand.coloredManaDiscount={...inHand.coloredManaDiscount,[color]:(inHand.coloredManaDiscount?.[color]??0)+amount};
  }
}
export function settleWhiteCovenants(draft:GameState,attacker:PlayerId,events:GameEvent[]) {
  const active=(draft.whiteCovenants??[]).filter(c=>c.throughTurn>=draft.turnNumber);
  if(!active.length)return;
  draft.whiteCovenants=[];
  const other=getOpponentId(attacker);
  for(const c of active) {
    applyDamage(draft,other,undefined,c.cardId,{kind:'HERO',playerId:attacker},12,events,{nonCard:true});
    healTarget(draft,other,c.cardId,{kind:'HERO',playerId:other},12,events);
    applyWhiteDiscount(draft,other,2);
  }
}
export function resolveDarkChainsEndTurn(draft:GameState,owner:PlayerId,events:GameEvent[]):void {
  for (const minion of getBoardMinions(draft.players[owner])) {
    for (const caster of minion.darkChainsCasters ?? []) {
      buffCreature(draft,minion,0,-2,false,undefined,events);
      healTarget(draft,caster,'dec12-black-026',{kind:'HERO',playerId:caster},2,events);
    }
  }
}

export function resolveWhiteEndTurn(draft:GameState,events:GameEvent[]) {
  for(const [owner,p] of Object.entries(draft.players) as [PlayerId,PlayerState][]) {
    if(owner===draft.activePlayer&&(p.whiteInfirmaryOwnerEnds??0)>0) {
      p.whiteInfirmaryOwnerEnds=(p.whiteInfirmaryOwnerEnds??0)-1;
      const def=findCardDef('dec11-white-041');
      if(def) {
        const targets:TargetRef[]=[{kind:'HERO',playerId:owner},...getBoardMinions(p).map(m=>({kind:'MINION' as const,instanceId:m.instanceId}))];
        for(const ref of targets) resolveEffects(draft,owner,def,'white-infirmary',ref,events,0,
          WHITE_STATUS_CLEANSE.map(status=>({type:'REMOVE_CREATURE_STATUS',status,amount:'ALL',allowHero:true})));
      }
    }
    if(p.whiteZones) p.whiteZones=p.whiteZones.filter(z=>z.throughTurn>draft.turnNumber);
  }
  const due=(draft.whiteCovenants??[]).filter(c=>c.throughTurn<=draft.turnNumber);
  if(due.length) draft.whiteCovenants=(draft.whiteCovenants??[]).filter(c=>c.throughTurn>draft.turnNumber);
  for(const c of due) for(const owner of ['player','ai'] as const) {
    healTarget(draft,owner,c.cardId,{kind:'HERO',playerId:owner},12,events);
    applyWhiteDiscount(draft,owner,2);
    drawCards(draft,owner,2,events);
  }
}
