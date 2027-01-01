import {tofuCreatureBonus} from '@/engine/tofuCampaignRules';
import {TimeDragonWakeReadout,TimeTravelerReadout,TimeFlowerResult,TimeTaxReadout} from './TimeWaveReadouts';
import {TIME_BANK,TIME_DRAGON} from './grayTimeIds';
import {EdenStatsLock} from './EdenStatsLock';
import {GardenHealingCharge} from './GardenHealingCharge';
import {EDEN_GARDEN_ID} from '@/vfx/edenLegendaryNative';
import { MidasComboTag } from './MidasComboTag';
import { ComboRecipePanel } from './ComboRecipePanel';
import { RelatedCardsPanel } from './RelatedCardsPanel';
import { hasActiveComboBadge } from '@/engine/comboRecipes';
import {withMidasCoatingCost} from '@/engine/mana';
import {MIDAS_CASTLE_ID} from '@/engine/midasCampaignRules';
import {getActiveCombatWear,queenCreatureBonus} from '@/engine/midasQueen';
import { cardText, useLocale } from '../i18n/Locale';
import React, { useEffect, useState } from 'react';
import {ManorAbilityChoice,VAMPIRE_MANOR_ID} from './ManorAbilityChoice';
import { AnimatePresence, motion } from 'framer-motion';
import {
  X,
  Sparkles,
  Swords,
  Shield,
  Crosshair,
  Gem,
  Sun,
  Moon,
  Compass,
  RotateCw,
} from '@/components/ArcaneIcons';
import type { PlayerId, TargetRef } from '@/engine/types';
import {
  canActivateAbility,
  canAttackCreature,
  canPlayCard,
  findCardDef,
  getEffectiveCreatureStats,
  getValidBlockTargets,
  isCenterSlot,
  isFlankSlot,
  withInstanceManaCost,
} from '@/engine/index';
import { useGameStore } from '@/store/useGameStore';
import { useViewportMode } from '@/hooks/useViewportMode';
import { CardView } from './CardView';
import { CardStatusReadout } from './CardStatusReadout';
import { GlassDomeCharge } from './GlassDomeCharge';

function isMinionTargetable(validTargets: TargetRef[], instanceId: string): boolean {
  return validTargets.some((t) => t.kind === 'MINION' && t.instanceId === instanceId);
}

function translatePlayReason(reason: string | undefined, t: (th: string, en?: string) => string): string {
  if (!reason) return t('ยังไม่สามารถร่ายได้ในขณะนี้');
  const lower = reason.toLowerCase();
  if (lower.includes('mana')) return t('มานาไม่เพียงพอ');
  if (lower.includes('board is full')) return t('สนามครีเจอร์เต็มแล้ว (7/7)');
  if (lower.includes('no valid targets')) return t('ไม่มีเป้าหมายที่ถูกต้อง');
  if (lower.includes('main phase')) return t('ร่ายได้เฉพาะช่วง Main Phase');
  if (lower.includes('priority')) return t('รอสิทธิ์ดำเนินการ (Priority)');
  const remaining = reason.match(/^ยังไม่สามารถเปลี่ยนช่วงเวลากลางวัน\/กลางคืนได้ \(คูลดาวน์อีก (\d+) รอบ\)$/);
  return remaining ? t(reason, `Day/Night cannot change yet (${remaining[1]} rounds until ready).`) : t(reason);
}

export const MobileCardSheet: React.FC = () => {
  const { locale, t } = useLocale();
  const inspectedCard = useGameStore((s) => s.inspectedCard);
  const displayState = useGameStore((s) => s.displayState);
  const gameState = useGameStore((s) => s.gameState);
  const isAnimating = useGameStore((s) => s.isAnimating);
  const interaction = useGameStore((s) => s.interaction);
  const gameMode = useGameStore((s) => s.gameMode);
  const online = useGameStore((s) => s.online);

  const setInspectedCard = useGameStore((s) => s.setInspectedCard);
  const selectHandCard = useGameStore((s) => s.selectHandCard);
  const activateAbility = useGameStore((s) => s.activateAbility);
  const toggleAttacker = useGameStore((s) => s.toggleAttacker);
  const selectBlocker = useGameStore((s) => s.selectBlocker);
  const assignBlocker = useGameStore((s) => s.assignBlocker);
  const commitTarget = useGameStore((s) => s.commitTarget);

  const { isCompactLandscape } = useViewportMode();
  const [manorChoice,setManorChoice]=useState<{instanceId:string;turn:number}|null>(null);

  useEffect(() => {
    if (!inspectedCard) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if(manorChoice)setManorChoice(null);
        else setInspectedCard(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [inspectedCard, setInspectedCard, manorChoice]);

  const state = displayState ?? gameState;
  const printed = inspectedCard ? findCardDef(inspectedCard.cardId) : undefined;
  const handInstance = inspectedCard?.source === 'HAND'
    ? state?.players[inspectedCard.ownerId].hand.find(c=>c.instanceId===inspectedCard.instanceId)
    : undefined;
  const queenBonus = state && handInstance && inspectedCard ? queenCreatureBonus(state.players[inspectedCard.ownerId],printed) : 0;
  const tofuBonus=state&&inspectedCard?tofuCreatureBonus(state.players[inspectedCard.ownerId],printed):{attack:0,health:0};
  const zoneInstance=inspectedCard&&state?(inspectedCard.source==='BOARD'
    ?state.players[inspectedCard.ownerId].board.find(m=>m?.instanceId===inspectedCard.instanceId)
    :inspectedCard.source==='GRAVEYARD'?state.players[inspectedCard.ownerId].graveyard.find(c=>c.instanceId===inspectedCard.instanceId):undefined):undefined;
  const cardDef = printed ? (handInstance?withInstanceManaCost(printed, handInstance, state ?? undefined, inspectedCard?.ownerId):withMidasCoatingCost(printed,zoneInstance??undefined)) : undefined;

  if (!inspectedCard || !state || !cardDef) {
    return null;
  }

  const ownerId: PlayerId = inspectedCard.ownerId;
  const isPlayerOwner = ownerId === 'player';

  const priorityPlayer: PlayerId =
    state.turnStep === 'DECLARE_BLOCKERS' && state.combat
      ? state.combat.defendingPlayer
      : state.turnStep === 'COMBAT_TRICKS' && state.combat
      ? state.combat.priorityPlayer
      : state.activePlayer;

  const isHumanPriority =
    state.phase === 'PLAYING' && priorityPlayer === 'player' && !isAnimating;

  const handCard =
    inspectedCard.source === 'HAND'
      ? state.players[ownerId].hand.find(
          (c) => c.instanceId === inspectedCard.instanceId,
        )
      : undefined;

  let boardSlotIndex = -1;
  const boardMinion =
    inspectedCard.source === 'BOARD'
      ? state.players[ownerId].board.find((m, idx) => {
          if (m !== null && m.instanceId === inspectedCard.instanceId) {
            boardSlotIndex = idx;
            return true;
          }
          return false;
        }) ?? undefined
      : undefined;

  const boardField =
    inspectedCard.source === 'FIELD' &&
    state.players[ownerId].field?.instanceId === inspectedCard.instanceId
      ? state.players[ownerId].field
      : undefined;

  const effective = boardMinion ? getEffectiveCreatureStats(state, boardMinion) : null;
  const isDay = state.timeOfDay === 'DAY';

  const combatWear = boardMinion ? getActiveCombatWear(state,boardMinion) : undefined;

  const isDeclaredAttacker = Boolean(
    boardMinion && state.combat?.attackers.includes(boardMinion.instanceId),
  );
  const isAssignedBlocker = Boolean(
    boardMinion &&
      state.combat &&
      Object.values(state.combat.blockers).some((list) =>
        list.includes(boardMinion.instanceId),
      ),
  );

  // Action eligibility
  const playCheck =
    inspectedCard.source === 'HAND' && isPlayerOwner && handCard
      ? canPlayCard(state, 'player', handCard.instanceId)
      : null;

  const canCastFromHand = Boolean(isHumanPriority && playCheck?.valid);

  const validTargets =
    interaction.mode === 'CARD_TARGET' ||
    interaction.mode === 'ABILITY_TARGET' ||
    interaction.mode === 'RESOURCE_TARGET' ||
    interaction.mode === 'BLOCK_TARGET'
      ? interaction.validTargets
      : [];

  const canCommitAsTarget =
    inspectedCard.source === 'BOARD' &&
    isHumanPriority &&
    interaction.mode !== 'IDLE' &&
    isMinionTargetable(validTargets, inspectedCard.instanceId);

  const abilityDef = cardDef.activatedAbility;
  const canUseBoardAbility = Boolean(
    inspectedCard.source === 'BOARD' &&
      isPlayerOwner &&
      isHumanPriority &&
      interaction.mode === 'IDLE' &&
      boardMinion &&
      abilityDef &&
      canActivateAbility(state, 'player', 'MINION', boardMinion.instanceId, abilityDef.id)
        .valid,
  );

  const canToggleAttack = Boolean(
    inspectedCard.source === 'BOARD' &&
      isPlayerOwner &&
      isHumanPriority &&
      interaction.mode === 'IDLE' &&
      boardMinion &&
      state.turnStep === 'DECLARE_ATTACKERS' &&
      state.activePlayer === 'player' &&
      canAttackCreature(state, 'player', boardMinion.instanceId).valid,
  );

  const canBlockSelect = Boolean(
    inspectedCard.source === 'BOARD' &&
      isPlayerOwner &&
      isHumanPriority &&
      interaction.mode === 'IDLE' &&
      boardMinion &&
      state.turnStep === 'DECLARE_BLOCKERS' &&
      state.combat?.defendingPlayer === 'player' &&
      !isAssignedBlocker &&
      !boardMinion.tapped &&
      getValidBlockTargets(state, boardMinion.instanceId).length > 0,
  );

  const canUnassignBlocker = Boolean(
    inspectedCard.source === 'BOARD' &&
      isPlayerOwner &&
      isHumanPriority &&
      interaction.mode === 'IDLE' &&
      boardMinion &&
      state.turnStep === 'DECLARE_BLOCKERS' &&
      state.combat?.defendingPlayer === 'player' &&
      isAssignedBlocker,
  );

  const canUseFieldAbility = Boolean(
    inspectedCard.source === 'FIELD' &&
      isPlayerOwner &&
      isHumanPriority &&
      interaction.mode === 'IDLE' &&
      boardField &&
      abilityDef &&
      canActivateAbility(state, 'player', 'FIELD', boardField.instanceId, abilityDef.id)
        .valid,
  );

  const manorChoiceOpen=Boolean(canUseFieldAbility&&boardField&&cardDef.id===VAMPIRE_MANOR_ID&&manorChoice?.instanceId===boardField.instanceId&&manorChoice.turn===state.turnNumber);

  const ownerLabel = isPlayerOwner
    ? t("การ์ดของคุณ")
    : gameMode === 'ONLINE'
    ? t(`การ์ดของ ${online.opponentName || 'คู่ต่อสู้'}`, `${online.opponentName ? online.opponentName + '’s Card' : 'Opponent’s Card'}`)
    : t("การ์ดของ AI");

  const closeSheet = () => {setManorChoice(null);setInspectedCard(null);};

  return (
    <AnimatePresence>
      <motion.div
        key="mobile-card-sheet-backdrop"
        role="dialog"
        aria-modal={!manorChoiceOpen}
        aria-hidden={manorChoiceOpen||undefined}
        aria-label={t(`รายละเอียดการ์ด ${cardText(locale, cardDef).name}`, `Card details: ${cardText(locale, cardDef).name}`)}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.16 }}
        onClick={(e) => {
          e.stopPropagation();
          closeSheet();
        }}
        className="fixed inset-0 z-[65] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-2 sm:p-4 pt-safe pb-safe px-safe"
      >
        <motion.div
          initial={{ opacity: 0, y: 24, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 24, scale: 0.96 }}
          transition={{ duration: 0.18 }}
          onClick={(e) => e.stopPropagation()}
          className="phone-card-sheet relative w-full max-w-lg max-h-[92dvh] overflow-y-auto tavern-scroll rounded-2xl tavern-dialog tavern-wood-bg border-2 border-tavern-gold/80 shadow-[0_20px_60px_rgba(0,0,0,0.9)] p-3 sm:p-4"
        >
          {/* Header Row */}
          <div className="phone-card-sheet__header flex items-center justify-between gap-2 pb-2 mb-3 border-b border-amber-500/25">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                  isPlayerOwner
                    ? 'bg-emerald-950/90 border-emerald-400/60 text-emerald-200'
                    : 'bg-rose-950/90 border-rose-400/60 text-rose-200'
                }`}
              >
                {ownerLabel}
              </span>
              {boardSlotIndex >= 0 && (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-stone-900/90 border border-amber-500/40 text-amber-200 flex items-center gap-1">
                  <Compass className="w-3 h-3 text-amber-300" />
                  <span>{t("ช่อง") + " "}{boardSlotIndex + 1}
                    {isFlankSlot(boardSlotIndex)
                      ? ' • FLANK'
                      : isCenterSlot(boardSlotIndex)
                      ? ' • CENTER'
                      : ''}
                  </span>
                </span>
              )}
              {boardField?.cardId===MIDAS_CASTLE_ID&&<><span className="rounded bg-amber-950 px-2 py-0.5 text-xs text-amber-200">{t('ทองหลอมเหลว','Molten gold')} {state.players[ownerId].midasMoltenGold??0}/100</span><span className="rounded bg-red-950 px-2 py-0.5 text-xs text-orange-100">Burn {state.players[ownerId].midasCastleBurn??0}/12</span></>}
              {boardField?.cardId==='ccr-yellow-129'  && <span className="rounded bg-amber-950 px-2 py-0.5 text-xs text-amber-200">{t('แต้มวีรชน','Heroism')} {boardField.heroicPoints??0}</span>}
              {boardField?.cardId==='emerald_canopy_field' && <span className="rounded bg-emerald-950 px-2 py-0.5 text-xs text-lime-200">Infection {boardField.canopyInfection??0}/21</span>}
              {boardField && (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-stone-900/90 border border-teal-400/50 text-teal-200">
                  Field ({boardField.biome})
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={closeSheet}
              aria-label={t("ปิดหน้าต่างดูการ์ด")}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-stone-900/90 border border-amber-500/40 text-tavern-parchment hover:border-amber-300"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Card + Details Content */}
          <div
            className={`flex gap-3 items-center ${
              isCompactLandscape ? 'flex-row items-start' : 'flex-col sm:flex-row sm:items-start'
            }`}
          >
            <div className="phone-card-sheet__image flex-shrink-0 flex justify-center">
              <CardView
                card={cardDef}
                infectionProgress={handInstance?handInstance.infection??0:undefined}
                paintedFrame
                size={isCompactLandscape ? 'md' : 'lg'}
                attackOverride={effective?.attack ?? (queenBonus || tofuBonus.attack || handInstance?.handAttackBonus !== undefined ? (cardDef.attack ?? 0) + (handInstance?.handAttackBonus ?? 0) + queenBonus+tofuBonus.attack : undefined)}
                healthOverride={effective?.health ?? (queenBonus || tofuBonus.health || handInstance?.handHealthBonus !== undefined || handInstance?.handHealthPenalty !== undefined ? Math.max(0,(cardDef.health ?? 0) + (handInstance?.handHealthBonus ?? 0) + queenBonus+tofuBonus.health - (handInstance?.handHealthPenalty ?? 0)) : undefined)}
                maxHealthOverride={effective?.maxHealth}
                armorOverride={effective?.armor ?? boardMinion?.armor}
                effectiveKeywordsOverride={effective?.keywords}
              />
            </div>

            {/* Detailed Statuses / Day-Night / Position / Actions */}
            <div className="flex-1 w-full min-w-0 flex flex-col gap-2.5 text-xs">
              <div className="rounded-xl bg-black/35 border border-amber-500/25 p-2.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display font-bold text-sm text-tavern-gold-bright truncate">
                    {cardText(locale, cardDef).name}
                  </span>
                  {locale === 'th' && <span className="text-[11px] text-tavern-parchment/60 truncate">{cardDef.nameEn}</span>}
                </div>
                {boardMinion?.cardId===TIME_DRAGON&&<TimeDragonWakeReadout minion={boardMinion}/>}
                {handInstance?.timeReturnX!==undefined&&<TimeTravelerReadout amount={handInstance.timeReturnX}/>}
                {handInstance?.timeFlower&&<TimeFlowerResult card={handInstance}/>}
                {boardField?.cardId===TIME_BANK&&<TimeTaxReadout seconds={boardField.timeBankSeconds??0}/>}
                {boardField?.cardId===EDEN_GARDEN_ID && <GardenHealingCharge charges={boardField.edenGardenStoredHealing??0} />}
                {cardDef.whiteGlassDome && boardMinion && (
                  <GlassDomeCharge charges={boardMinion.whiteDomeCharges ?? 0} />
                )}
                {boardMinion?.edenStatsLocked && <EdenStatsLock />}
                {(cardDef.keywords.includes('COMBO') || hasActiveComboBadge(cardDef.id)) && (
                  <MidasComboTag cardId={cardDef.id} />
                )}
                <p className={`text-tavern-parchment/90 leading-relaxed ${cardDef.keywords.includes('COMBO') || cardDef.id.startsWith('dec13-ember-') ? 'whitespace-pre-line' : ''}`}>
                  {cardText(locale, cardDef).description}
                </p>
                <ComboRecipePanel card={cardDef} compact />
                <RelatedCardsPanel card={cardDef} compact />
              </div>

              <CardStatusReadout card={cardDef} minion={boardMinion} hand={handInstance}
                field={boardField} gameState={state} w7={state.players[ownerId].w7} timeOfDay={state.timeOfDay}
                statuses={effective?.statuses ?? boardMinion?.statuses} armor={effective?.armor ?? boardMinion?.armor}
                combatWear={combatWear} />

              {/* Field Status */}
              {boardField && (
                <div className="rounded-xl bg-black/35 border border-teal-500/30 p-2.5 flex flex-wrap gap-1.5">
                  {cardDef.fieldAura && (
                    <div className="w-full text-teal-200">
                      <span className="font-bold">Field Aura: </span>
                      {t(cardDef.fieldAura.description)}
                    </div>
                  )}
                  {boardField.tapped && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-900 border border-stone-500 text-stone-200 font-bold">
                      <RotateCw className="w-3 h-3" />{t("แท็ปแล้วในเทิร์นนี้")}</span>
                  )}
                </div>
              )}

              {/* Day / Night / Position Rules */}
              {(cardDef.dayBonus || cardDef.nightBonus || cardDef.positionRule) && (
                <div className="rounded-xl bg-black/35 border border-white/10 p-2.5 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-tavern-parchment/75">
                    {isDay ? (
                      <Sun className="w-3.5 h-3.5 text-amber-300" />
                    ) : (
                      <Moon className="w-3.5 h-3.5 text-cyan-300" />
                    )}
                    <span>{t("สภาพเวลาปัจจุบัน:") + " "}{isDay ? t("กลางวัน (Day)") : t("กลางคืน (Night)")}</span>
                  </div>
                  {cardDef.dayBonus && (
                    <div
                      className={`px-2 py-1 rounded-lg border text-[11px] ${
                        isDay
                          ? 'bg-amber-950/80 border-amber-400/70 text-amber-100 font-semibold'
                          : 'bg-stone-900/60 border-stone-700 text-stone-400'
                      }`}
                    >
                      <span className="font-bold">Daybreak: </span>
                      {t(cardDef.dayBonus.description)}
                    </div>
                  )}
                  {cardDef.nightBonus && (
                    <div
                      className={`px-2 py-1 rounded-lg border text-[11px] ${
                        !isDay
                          ? 'bg-indigo-950/80 border-cyan-400/70 text-cyan-100 font-semibold'
                          : 'bg-stone-900/60 border-stone-700 text-stone-400'
                      }`}
                    >
                      <span className="font-bold">Nightfall: </span>
                      {t(cardDef.nightBonus.description)}
                    </div>
                  )}
                  {cardDef.positionRule && (
                    <div className="px-2 py-1 rounded-lg border bg-cyan-950/60 border-cyan-400/50 text-cyan-100 text-[11px]">
                      <span className="font-bold">Position ({cardDef.positionRule.kind}): </span>
                      {t(cardDef.positionRule.description)}
                    </div>
                  )}
                </div>
              )}

              {/* Activated Ability Info */}
              {abilityDef && (
                <div className="rounded-xl bg-sky-950/40 border border-sky-400/40 p-2.5 text-sky-100">
                  <span className="font-bold text-sky-300">Activated Ability: </span>
                  {locale==='en'?abilityDef.descriptionEn??t(abilityDef.description):abilityDef.description}
                </div>
              )}

              {/* Unplayable Hand Reason */}
              {inspectedCard.source === 'HAND' && isPlayerOwner && !canCastFromHand && playCheck && (
                <div className="px-3 py-2 rounded-xl bg-stone-900/85 border border-stone-600/70 text-stone-300 text-center font-semibold">
                  {translatePlayReason(playCheck.reason, t)}
                </div>
              )}

              {/* Big >= 44px Touch Action Buttons */}
              <div className="phone-card-sheet__actions flex flex-col gap-2 pt-1">
                {canCommitAsTarget && (
                  <button
                    type="button"
                    onClick={() => {
                      commitTarget({ kind: 'MINION', instanceId: inspectedCard.instanceId });
                      closeSheet();
                    }}
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-rose-600 to-red-500 border border-rose-300 text-white font-display font-extrabold text-sm shadow-lg flex items-center justify-center gap-2 active:scale-[0.98]"
                  >
                    <Crosshair className="w-4 h-4" />
                    <span>{t("เลือกเป้าหมายนี้")}</span>
                  </button>
                )}

                {canCastFromHand && handCard && (
                  <button
                    type="button"
                    onClick={() => {
                      closeSheet();
                      selectHandCard(handCard.instanceId);
                    }}
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-500 border border-emerald-200 text-stone-950 font-display font-extrabold text-sm shadow-lg flex items-center justify-center gap-2 active:scale-[0.98]"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>{t("ร่ายการ์ด")}</span>
                  </button>
                )}

                {canUseBoardAbility && boardMinion && abilityDef && (
                  <button
                    type="button"
                    onClick={() => {
                      closeSheet();
                      activateAbility('MINION', boardMinion.instanceId, abilityDef.id);
                    }}
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-sky-500 border border-cyan-100 text-slate-950 font-display font-extrabold text-sm shadow-lg flex items-center justify-center gap-2 active:scale-[0.98]"
                  >
                    <Gem className="w-4 h-4" />
                    <span>{t("ใช้สกิล")}</span>
                  </button>
                )}

                {canToggleAttack && boardMinion && (
                  <button
                    type="button"
                    onClick={() => {
                      toggleAttacker(boardMinion.instanceId);
                      closeSheet();
                    }}
                    className={`w-full min-h-[44px] px-4 py-2.5 rounded-xl border font-display font-extrabold text-sm shadow-lg flex items-center justify-center gap-2 active:scale-[0.98] ${
                      isDeclaredAttacker
                        ? 'bg-stone-800 border-rose-400 text-rose-100'
                        : 'bg-gradient-to-r from-rose-600 to-amber-500 border-amber-200 text-white'
                    }`}
                  >
                    <Swords className="w-4 h-4" />
                    <span>
                      {isDeclaredAttacker
                        ? t("เลือกโจมตี / ยกเลิก (กำลังโจมตี)")
                        : t("เลือกโจมตี / ยกเลิก")}
                    </span>
                  </button>
                )}

                {canBlockSelect && boardMinion && (
                  <button
                    type="button"
                    onClick={() => {
                      closeSheet();
                      selectBlocker(boardMinion.instanceId);
                    }}
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-sky-600 to-indigo-600 border border-sky-200 text-white font-display font-extrabold text-sm shadow-lg flex items-center justify-center gap-2 active:scale-[0.98]"
                  >
                    <Shield className="w-4 h-4" />
                    <span>{t("เลือกบล็อก")}</span>
                  </button>
                )}

                {canUnassignBlocker && boardMinion && (
                  <button
                    type="button"
                    onClick={() => {
                      assignBlocker(boardMinion.instanceId, null);
                      closeSheet();
                    }}
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-stone-800 border border-sky-400 text-sky-100 font-display font-extrabold text-sm shadow-lg flex items-center justify-center gap-2 active:scale-[0.98]"
                  >
                    <Shield className="w-4 h-4" />
                    <span>{t("ยกเลิกบล็อก")}</span>
                  </button>
                )}

                {boardField && cardDef.id!==VAMPIRE_MANOR_ID && cardDef.secondaryActivatedAbility && isPlayerOwner && isHumanPriority && interaction.mode==='IDLE' && canActivateAbility(state,'player','FIELD',boardField.instanceId,cardDef.secondaryActivatedAbility.id).valid && (
                   <button type="button" className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-violet-950 border border-violet-300 text-violet-50 font-bold" onClick={()=>{closeSheet();activateAbility('FIELD',boardField.instanceId,cardDef.secondaryActivatedAbility!.id);}}>{cardDef.secondaryActivatedAbility.id==='necropolis-giant'?t('เรียกโครงกระดูกยักษ์: Corpsecraft 8','Summon Giant Skeleton: Corpsecraft 8'):cardDef.secondaryActivatedAbility.id==='white-church-oath'?t('ปฏิญาณแห่งแสง','Oath of Light'):t('รับใช้เอวานเจลีน','Serve Evangeline')}</button>
                )}
                {canUseFieldAbility && boardField && cardDef.id===VAMPIRE_MANOR_ID && (
                  <button type="button" className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-violet-950 border border-violet-300 text-violet-50 font-bold" onClick={()=>setManorChoice({instanceId:boardField.instanceId,turn:state.turnNumber})}>{t('เลือกความสามารถคฤหาสน์','Choose Vampire Manor ability')}</button>
                )}
                {manorChoiceOpen && boardField && (
                  <ManorAbilityChoice field={boardField} state={state} onCancel={()=>setManorChoice(null)} onChoose={id=>{
                    if(canActivateAbility(state,'player','FIELD',boardField.instanceId,id).valid){closeSheet();activateAbility('FIELD',boardField.instanceId,id);}
                  }}/>
                )}
                {canUseFieldAbility && boardField && abilityDef && cardDef.id!==VAMPIRE_MANOR_ID && (
                  <button
                    type="button"
                    onClick={() => {
                      closeSheet();
                      activateAbility('FIELD', boardField.instanceId, abilityDef.id);
                    }}
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-teal-400 border border-cyan-100 text-slate-950 font-display font-extrabold text-sm shadow-lg flex items-center justify-center gap-2 active:scale-[0.98]"
                  >
                    <Gem className="w-4 h-4" />
                    <span>{abilityDef.id==='manor-valerian'?t('รับใช้วาเลเรียน','Serve Valerian'):t("เปิดใช้งาน Field")}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={closeSheet}
                  className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-stone-900/90 border border-amber-500/45 text-tavern-parchment font-bold text-sm hover:brightness-110"
                >{t("ปิด")}</button>
              </div>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
};
