import {TimeDragonWakeReadout,TimeTravelerReadout,TimeFlowerResult,TimeTaxReadout} from './TimeWaveReadouts';
import {TIME_BANK,TIME_DRAGON} from './grayTimeIds';
import {EdenStatsLock} from './EdenStatsLock';
import {GardenHealingCharge} from './GardenHealingCharge';
import {EDEN_GARDEN_ID} from '@/vfx/edenLegendaryNative';
import { creatureSleepStacks } from '@/engine/greenHydraQueen';
import { MidasComboTag } from './MidasComboTag';
import {getActiveCombatWear,queenCreatureBonus} from '@/engine/midasQueen';
import { isFrozen } from '@/engine/types';
import { cardText, useLocale } from '../i18n/Locale';
import React, { useEffect } from 'react';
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
  Skull,
  Droplet,
  AlertTriangle,
  RotateCw,
  Flame,
  Waves,
  Snowflake,
  Clock,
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

  useEffect(() => {
    if (!inspectedCard) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setInspectedCard(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [inspectedCard, setInspectedCard]);

  const state = displayState ?? gameState;
  const printed = inspectedCard ? findCardDef(inspectedCard.cardId) : undefined;
  const handInstance = inspectedCard?.source === 'HAND'
    ? state?.players[inspectedCard.ownerId].hand.find(c=>c.instanceId===inspectedCard.instanceId)
    : undefined;
  const queenBonus = state && handInstance && inspectedCard ? queenCreatureBonus(state.players[inspectedCard.ownerId],printed) : 0;
  const cardDef = printed ? withInstanceManaCost(printed, handInstance, state ?? undefined, inspectedCard?.ownerId) : undefined;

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

  const ownerLabel = isPlayerOwner
    ? t("การ์ดของคุณ")
    : gameMode === 'ONLINE'
    ? t(`การ์ดของ ${online.opponentName || 'คู่ต่อสู้'}`, `${online.opponentName ? online.opponentName + '’s Card' : 'Opponent’s Card'}`)
    : t("การ์ดของ AI");

  const hasStatuses = Boolean(
    boardMinion &&
      (effective?.armor ||
        boardMinion.statuses.poison > 0 ||
        boardMinion.statuses.bleeding > 0 ||
        (boardMinion.w7Sin??0)>0||Boolean(boardMinion.w7Oath)||boardMinion.graveClaimedBy!==undefined || boardMinion.natureFinalLife || (boardMinion.statuses.bloodMark??0)>0 || (boardMinion.statuses.spore??0)>0 ||
        boardMinion.statuses.laceration > 0 ||
        boardMinion.statuses.burn > 0 ||
        boardMinion.statuses.wet > 0 ||
        isFrozen(boardMinion.statuses) ||
        creatureSleepStacks(boardMinion) > 0 ||
        combatWear ||
        boardMinion.tapped ||
        boardMinion.summoningSickness),
  );

  const closeSheet = () => setInspectedCard(null);

  return (
    <AnimatePresence>
      <motion.div
        key="mobile-card-sheet-backdrop"
        role="dialog"
        aria-modal="true"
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
              {boardField?.cardId==='ccr-yellow-129' && <span className="rounded bg-amber-950 px-2 py-0.5 text-xs text-amber-200">{t('แต้มวีรชน','Heroism')} {boardField.heroicPoints??0}</span>}
              {boardField?.cardId==='emerald_canopy_field' && <span className="rounded bg-emerald-950 px-2 py-0.5 text-xs text-lime-200">Infection {boardField.canopyInfection??0}/30</span>}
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
                attackOverride={effective?.attack ?? (queenBonus || handInstance?.handAttackBonus !== undefined ? (cardDef.attack ?? 0) + (handInstance?.handAttackBonus ?? 0) + queenBonus : undefined)}
                healthOverride={effective?.health ?? (queenBonus || handInstance?.handHealthBonus !== undefined || handInstance?.handHealthPenalty !== undefined ? Math.max(0,(cardDef.health ?? 0) + (handInstance?.handHealthBonus ?? 0) + queenBonus - (handInstance?.handHealthPenalty ?? 0)) : undefined)}
                maxHealthOverride={effective?.maxHealth}
                armorOverride={effective?.armor ?? boardMinion?.armor}
                effectiveKeywordsOverride={effective?.keywords}
                statusesOverride={effective?.statuses ?? boardMinion?.statuses}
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
                {cardDef.keywords.includes('COMBO') && <MidasComboTag />}
                <p className={`text-tavern-parchment/90 leading-relaxed ${cardDef.keywords.includes('COMBO') || cardDef.id.startsWith('dec13-ember-') ? 'whitespace-pre-line' : ''}`}>
                  {cardText(locale, cardDef).description}
                </p>
              </div>

              {/* Combat & Status Badges */}
              {hasStatuses && boardMinion && (
                <div className="rounded-xl bg-black/35 border border-white/10 p-2.5 flex flex-wrap gap-1.5">
                  {(effective?.armor ?? boardMinion.armor) > 0 && (
                    <span className="creature-stat-ink creature-stat-ink--armor inline-flex items-center gap-1 px-2 py-0.5 font-bold">
                      <Shield className="w-3.5 h-3.5" />
                      Armor {effective?.armor ?? boardMinion.armor}
                    </span>
                  )}
                  {boardMinion.statuses.poison > 0 && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-950 border border-emerald-400/70 text-emerald-200 font-bold">
                      <Skull className="w-3.5 h-3.5" />
                      Poison {boardMinion.statuses.poison}
                    </span>
                  )}
                  {boardMinion.statuses.bleeding > 0 && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-rose-950 border border-rose-400/70 text-rose-200 font-bold">
                      <Droplet className="w-3.5 h-3.5" />
                      Bleeding {boardMinion.statuses.bleeding}
                    </span>
                  )}
                  {boardMinion.graveClaimedBy!==undefined&&<span className="rounded bg-violet-950 px-1.5 py-0.5 text-violet-100">{t('ตราสุสาน','Grave Mark')}</span>}
                  {boardMinion.natureFinalLife&&<span className="rounded bg-emerald-950 px-1.5 py-0.5 text-lime-100">{t('ชีวิตสุดท้าย','Last Life')}</span>}
                  {(boardMinion.statuses.spore??0)>0&&(<span className="rounded bg-emerald-950 px-1.5 py-0.5 text-lime-100">{t('สปอร์','Spore')}</span>)}
                  {(boardMinion.w7Sin??0)>0&&<span className="rounded bg-rose-950 px-1.5 py-0.5 text-rose-100">Sin {boardMinion.w7Sin}</span>}
                  {boardMinion.w7Oath&&<span className="rounded bg-amber-950 px-1.5 py-0.5 text-amber-100">Oath</span>}
                  {(boardMinion.statuses.bloodMark??0)>0&&(
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-fuchsia-950 border border-fuchsia-500/70 text-fuchsia-100 font-bold">
                      {t('ตราโลหิต','Blood Mark')} {boardMinion.statuses.bloodMark}
                    </span>
                  )}
                  {boardMinion.statuses.laceration > 0 && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-orange-950 border border-orange-400/70 text-orange-200 font-bold">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Laceration {boardMinion.statuses.laceration}
                    </span>
                  )}
                  {boardMinion.statuses.burn > 0 && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-orange-900 border border-amber-300/70 text-amber-100 font-bold">
                      <Flame className="w-3.5 h-3.5" />
                      Burn {boardMinion.statuses.burn} ({(boardMinion.statuses.burnStacks?.reduce((sum, stack) => sum + stack.ticksLeft, 0) ?? boardMinion.statuses.burn * 3)} ticks)
                    </span>
                  )}
                  {boardMinion.statuses.wet > 0 && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-sky-950 border border-sky-400/70 text-sky-200 font-bold">
                      <Waves className="w-3.5 h-3.5" />
                      Wet {boardMinion.statuses.wet}
                    </span>
                  )}
                  {isFrozen(boardMinion.statuses) && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-cyan-950 border border-cyan-300/70 text-cyan-100 font-bold">
                      <Snowflake className="w-3.5 h-3.5" />
                      {boardMinion.statuses.prisonFreezeThroughTurn!==undefined?t('คุกน้ำแข็ง','Ice Prison'):`Freeze ${boardMinion.statuses.innateFreeze ? '∞' : boardMinion.statuses.freeze}`}
                    </span>
                  )}
                  {creatureSleepStacks(boardMinion) > 0 && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-indigo-950 border border-indigo-400/70 text-indigo-200 font-bold">
                      <Clock className="w-3.5 h-3.5" />
                      Sleep {creatureSleepStacks(boardMinion)}
                    </span>
                  )}
                  {combatWear && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-stone-800 border border-amber-300/60 text-amber-200 font-bold">{t("สึกหรอ", "Combat Wear")} {combatWear.attackDelta}/{combatWear.healthDelta}</span>
                  )}
                  {boardMinion.tapped && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-900 border border-sky-400/50 text-sky-200 font-bold">
                      <RotateCw className="w-3.5 h-3.5" />{t("เหนื่อยล้า", "Tapped")}</span>
                  )}
                  {boardMinion.summoningSickness && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-indigo-950 border border-indigo-400/60 text-indigo-200 font-bold">
                      <Moon className="w-3.5 h-3.5" />
                      Summoning Sickness (Zzz)
                    </span>
                  )}
                </div>
              )}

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
                  {t(abilityDef.description)}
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

                {canUseFieldAbility && boardField && abilityDef && (
                  <button
                    type="button"
                    onClick={() => {
                      closeSheet();
                      activateAbility('FIELD', boardField.instanceId, abilityDef.id);
                    }}
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-teal-400 border border-cyan-100 text-slate-950 font-display font-extrabold text-sm shadow-lg flex items-center justify-center gap-2 active:scale-[0.98]"
                  >
                    <Gem className="w-4 h-4" />
                    <span>{t("เปิดใช้งาน Field")}</span>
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
