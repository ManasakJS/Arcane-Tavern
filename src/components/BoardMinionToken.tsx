import { BurnEdge } from './BurnEdge';
import { EdenStatsLock } from './EdenStatsLock';
import { CompactNewStatusBadges, getNewCreatureStatuses } from './CardStatusReadout';
import { creatureSleepStacks } from '@/engine/greenHydraQueen';
import { getActiveCombatWear } from '@/engine/midasQueen';
import { isFrozen } from '@/engine/types';
import { cardText, useLocale } from '../i18n/Locale';
import { GlassDomeCharge } from './GlassDomeCharge';
import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Crosshair,
  Skull,
  Flame,
  Moon,
  RotateCw,
  Shield,
  Droplet,
  AlertTriangle,
  Gem,
  Snowflake,
  Waves,
  Clock,
  Ban,
} from '@/components/ArcaneIcons';
import type {
  GameState,
  Keyword,
  MinionInstance,
  TargetRef,
} from '@/engine/types';
import type { FloatingIndicator } from '@/store/useGameStore';
import type { FxQuality } from '@/vfx/types';
import {
  BURN_DURATION_MS,
  findCardDef,
  getEffectiveCreatureStats,
} from '@/engine/index';
import { useViewportMode } from '@/hooks/useViewportMode';
import { getAttackVector, type Point } from '@/vfx';
import { getCreatureStrikeMotion, COLOR_CONTACT_MS } from '@/vfx/colorCombat';
import { CardArtSvg } from './CardArtSvg';
import { FloatingIndicatorBadge } from './FloatingEffects';
import { BoardFlightAura } from './BoardFlightAura';
import { COLOR_HEX, KEYWORD_META, RaritySeal } from './CardView';
import './board-card-depth.css';
import './board-keyword-badges.css';

export interface BoardMinionTokenProps {
  minion: MinionInstance;
  isPlayerMinion: boolean;
  isAttackable: boolean;
  canUndeclareAttacker?: boolean;
  isBlockable?: boolean;
  isDeclaredAttacker?: boolean;
  isAssignedBlocker?: boolean;
  isTargetable: boolean;
  targetIntent?: 'hostile' | 'friendly' | null;
  targetRejectionReason?: string | null;
  isSelectedAttacker?: boolean;
  isAttacking: boolean;
  attackTargetRef?: TargetRef | null;
  isTakingDamage: boolean;
  isBuffed: boolean;
  floatingIndicators: FloatingIndicator[];
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
  onPointerDown?: (e: React.PointerEvent<HTMLButtonElement>) => void;
  onHoverChange?: (hovering: boolean) => void;
  gameState?: GameState;
  effectiveAttack?: number;
  effectiveHealth?: number;
  effectiveKeywords?: Keyword[];
  canActivateAbility?: boolean;
  onActivateAbility?: (origin: Point) => void;
  tokenStackCount?: number;
  isFlank?: boolean;
  isCenter?: boolean;
  render3DOverlay?: boolean;
  fitMobileSlot?: boolean;
  fxQuality?: FxQuality;
}

const BoardMinionTokenInner: React.FC<BoardMinionTokenProps> = ({
  minion,
  isPlayerMinion,
  isAttackable,
  canUndeclareAttacker = false,
  isBlockable = false,
  isDeclaredAttacker = false,
  isAssignedBlocker = false,
  isTargetable,
  targetIntent = null,
  targetRejectionReason = null,
  isSelectedAttacker = false,
  isAttacking,
  attackTargetRef,
  isTakingDamage,
  isBuffed,
  floatingIndicators,
  onClick,
  onPointerDown,
  onHoverChange,
  gameState,
  effectiveAttack,
  effectiveHealth,
  effectiveKeywords: effectiveKeywordsProp,
  canActivateAbility = false,
  onActivateAbility,
  tokenStackCount,
  isFlank = false,
  isCenter = false,
  render3DOverlay = false,
  fitMobileSlot = false,
  fxQuality = 'high',
}) => {
  const { locale, t } = useLocale();
  const { isCompactLandscape } = useViewportMode();
  const card = findCardDef(minion.cardId);
  const computedEffective = React.useMemo(
    () => (gameState ? getEffectiveCreatureStats(gameState, minion) : null),
    [gameState, minion],
  );

  const displayAtk = effectiveAttack ?? computedEffective?.attack ?? minion.attack;
  const displayHp = effectiveHealth ?? computedEffective?.health ?? minion.health;
  const displayMaxHp = computedEffective?.maxHealth ?? minion.maxHealth;
  const displayArmor = computedEffective?.armor ?? minion.armor;

  const resolvedKeywords = React.useMemo(
    () =>
      effectiveKeywordsProp ??
      computedEffective?.keywords ??
      Array.from(new Set<Keyword>([...minion.keywords, ...minion.tempKeywords])),
    [effectiveKeywordsProp, computedEffective, minion.keywords, minion.tempKeywords],
  );

  const flying = resolvedKeywords.includes('FLYING');

  // Charge and Haste use the same icon and label; prioritize the most immediate combat cues.
  const badgeKeywords = [...new Set(resolvedKeywords.map((kw) => kw === 'CHARGE' ? 'HASTE' : kw))];
  const prominentKeywords = (['HASTE', 'FLYING'] as const).filter((kw) => badgeKeywords.includes(kw));
  const orderedBadges = [...prominentKeywords, ...badgeKeywords.filter((kw) => kw !== 'HASTE' && kw !== 'FLYING')];
  const keywordSummary = orderedBadges.map((kw) =>
    t(`${KEYWORD_META[kw].en} (${KEYWORD_META[kw].th})`, KEYWORD_META[kw].en),
  ).join(', ');
  const visibleBadges = orderedBadges.length > 3 ? orderedBadges.slice(0, 2) : orderedBadges;
  const extraBadges = orderedBadges.length - visibleBadges.length;

  const hasHaste =
    resolvedKeywords.includes('HASTE') || resolvedKeywords.includes('CHARGE');
  const showZzz = minion.summoningSickness && !hasHaste;
  const isStatBuffed =
    displayAtk > minion.baseAttack || displayHp > minion.baseHealth;
  const isHpDamaged = displayHp < displayMaxHp;
  const combatWear = gameState ? getActiveCombatWear(gameState,minion) : minion.combatWear;
  const hasCombatWear = Boolean(combatWear);

  const isToken = card ? !card.collectible : false;
  const boardRarity = card?.rarity ?? 'COMMON';
  const attackVec = React.useMemo(
    () =>
      isAttacking && attackTargetRef
        ? getAttackVector(minion.instanceId, attackTargetRef) ?? {
            dx: 0,
            dy: isPlayerMinion ? -62 : 62,
          }
        : null,
    [isAttacking, attackTargetRef, minion.instanceId, isPlayerMinion],
  );

  if (!card) return null;

  const baseRotate = minion.tapped && !fitMobileSlot ? -12 : 0;
  const baseOpacity = minion.tapped ? 0.84 : 1;
  const impactTiming = {
    duration: 0.35,
    times: [0, 0.2, COLOR_CONTACT_MS / 350, 1],
    ease: 'easeInOut' as const,
  };

  const animateProps = render3DOverlay
    ? {
        scale: 1,
        opacity: 1,
        rotate: 0,
        y: 0,
        x: 0,
        zIndex: isSelectedAttacker || isDeclaredAttacker ? 30 : 1,
      }
    : attackVec
    ? {
        ...getCreatureStrikeMotion(card.color, attackVec.dx, attackVec.dy, baseRotate),
        opacity: baseOpacity,
        zIndex: 50,
      }
    : {
        scale: !fitMobileSlot && (isSelectedAttacker || isDeclaredAttacker) ? 1.06 : 1,
        opacity: baseOpacity,
        rotate: baseRotate,
        y: !fitMobileSlot && isDeclaredAttacker ? (isPlayerMinion ? -8 : 8) : 0,
        x: isTakingDamage ? [0, -7, 7, -5, 5, 0] : 0,
        zIndex: isSelectedAttacker || isDeclaredAttacker ? 30 : 1,
      };

  const isFriendlyTarget = isTargetable && targetIntent === 'friendly';
  const isHostileTarget = isTargetable && !isFriendlyTarget;
  const interactiveGlow = isFriendlyTarget
    ? 'ring-4 ring-emerald-400 shadow-[0_0_24px_rgba(52,211,153,0.95),0_0_12px_rgba(251,191,36,0.75)]'
    : isHostileTarget
    ? 'ring-4 ring-red-500 targetable-glow shadow-[0_0_26px_rgba(239,68,68,0.95)]'
    : isDeclaredAttacker
    ? 'ring-3 ring-rose-400 shadow-[0_0_22px_rgba(244,63,94,0.85)]'
    : isAssignedBlocker
    ? 'ring-3 ring-sky-300 shadow-[0_0_22px_rgba(56,189,248,0.85)]'
    : isSelectedAttacker
    ? 'ring-3 ring-amber-300 shadow-[0_0_24px_rgba(244,207,117,0.9)]'
    : isAttackable || isBlockable || canActivateAbility
    ? 'ring-2 ring-cyan-300 shadow-[0_0_20px_rgba(34,211,238,0.8),0_0_12px_rgba(251,191,36,0.55)]'
    : isBuffed
    ? 'ring-2 ring-amber-300 shadow-[0_0_18px_rgba(251,191,36,0.75)]'
    : card.rarity === 'EPIC'
    ? 'shadow-[0_0_15px_rgba(168,85,247,0.52)]'
    : card.rarity === 'LEGENDARY'
    ? 'shadow-[0_0_16px_rgba(251,191,36,0.55)]'
    : 'shadow-[0_8px_18px_rgba(0,0,0,0.85)]';

  const burnPct =
    minion.statuses.burn > 0
      ? Math.max(0, Math.min(100, Math.round((minion.statuses.burnRemainingMs / BURN_DURATION_MS) * 100)))
      : 0;
  const domeCharges = card.whiteGlassDome ? minion.whiteDomeCharges ?? 0 : undefined;
  const hasNewStatuses = getNewCreatureStatuses(card,minion,gameState).length > 0;
  const sleepStacks=Math.max(creatureSleepStacks(minion),card.sleepsDuringDay&&gameState?.timeOfDay==='DAY'?1:0);
  const hasAnyStatus =
    hasNewStatuses||minion.graveClaimedBy!==undefined||minion.natureFinalLife||minion.schoolBladeWater||minion.schoolBladeIce||
    minion.statuses.poison > 0 ||
    minion.statuses.bleeding > 0 ||
    minion.statuses.laceration > 0 ||
    minion.statuses.burn > 0 ||
    minion.statuses.wet > 0 ||
    isFrozen(minion.statuses) ||
    sleepStacks > 0 ||
    (minion.statuses.vulnerable > 0 || minion.statuses.innateVulnerable) || minion.statuses.weakened > 0 ||
    hasCombatWear;

  return (
    <motion.div
      layout
      initial={{ scale: 0.45, opacity: 0, y: isPlayerMinion ? 20 : -20 }}
      animate={animateProps}
      exit={{ scale: 0.25, opacity: 0, transition: { duration: 0.2 } }}
      transition={{
        layout: { type: 'spring', stiffness: 360, damping: 28 },
        rotate: attackVec ? impactTiming : { type: 'spring', stiffness: 300, damping: 22 },
        y: attackVec ? impactTiming : { type: 'spring', stiffness: 420, damping: 22 },
        x: attackVec ? impactTiming : { duration: 0.3 },
        scale: attackVec ? impactTiming : { duration: 0.18 },
      }}
      className={render3DOverlay || fitMobileSlot ? 'relative w-full h-full' : 'relative flex-shrink-0'}
    >
      <div
        className={`relative ${
          render3DOverlay || fitMobileSlot
            ? 'w-full h-full'
            : isCompactLandscape
            ? 'w-[54px] h-[64px]'
            : 'w-[76px] h-[90px] sm:w-[96px] sm:h-[110px]'
        }`}
      >
        <button
          type="button"
          data-target-kind="MINION"
          data-target-id={minion.instanceId}
          data-mobile-board-fit={fitMobileSlot || undefined}
          data-board-flight={flying ? (isAttacking ? 'strike' : 'idle') : undefined}
          data-board-depth={
            render3DOverlay
              ? undefined
              : isAttacking
              ? 'strike'
              : isSelectedAttacker || isDeclaredAttacker || isAssignedBlocker
              ? 'raised'
              : 'rest'
          }
          onClick={onClick}
          onPointerDown={onPointerDown}
          onMouseEnter={() => onHoverChange?.(true)}
          onMouseLeave={() => onHoverChange?.(false)}
          aria-label={`${cardText(locale, card).name}${locale === 'th' ? ` (${card.nameEn})` : ''} ${displayAtk}/${displayHp}${
            displayArmor > 0 ? t(` เกราะ ${displayArmor}`, ` Armor ${displayArmor}`) : ''
          }${minion.tapped ? t(' เหนื่อยล้า', ' Tapped') : ''}${keywordSummary ? `, ${keywordSummary}` : ''}`}
          className={`group relative w-full h-full flex flex-col items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-tavern-gold-bright transition-transform ${
            isAttackable ||
            canUndeclareAttacker ||
            isBlockable ||
            isTargetable ||
            isAssignedBlocker
              ? 'cursor-pointer'
              : 'cursor-default'
          }`}
        >
          {render3DOverlay ? (
            <>
              {(isFlank || isCenter) && (
                <span
                  className={`absolute top-0.5 left-0.5 z-20 px-1 py-0 rounded text-[7px] font-display font-black tracking-wider border shadow ${
                    isCenter
                      ? 'bg-amber-950/90 text-amber-200 border-amber-400/70'
                      : 'bg-cyan-950/90 text-cyan-200 border-cyan-400/70'
                  }`}
                >
                  {isCenter ? 'CENTER' : 'FLANK'}
                </span>
              )}
              {isToken && tokenStackCount && tokenStackCount > 1 && (
                <span className="creature-stat-ink absolute top-0.5 left-1/2 -translate-x-1/2 z-20 px-1.5 py-0 text-[9px] font-display font-black text-amber-200">
                  x{tokenStackCount}
                </span>
              )}
              {minion.tapped && (
                <span
                  aria-hidden="true"
                  title={t("เหนื่อยล้า", "Tapped")}
                  className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-10 w-6 h-6 rounded-full bg-slate-950/60 border border-sky-300/60 flex items-center justify-center shadow"
                >
                  <RotateCw className="w-3.5 h-3.5 text-sky-200 -rotate-45" />
                </span>
              )}
            </>
          ) : (
            <>
              <span className="board-card-ground-shadow" aria-hidden="true" />
              {/* Depth stays on the artwork shell, leaving the click target and HUD in place. */}
              <div
                data-board-rarity={boardRarity}
                className={`rarity-board board-card-depth-face relative ${
                  fitMobileSlot ? 'mobile-board-card-size' : isCompactLandscape
                    ? 'w-[50px] h-[60px]'
                    : 'w-[72px] h-[86px] sm:w-[90px] sm:h-[102px]'
                } p-[2px] sm:p-[2.5px] transition-all ${
                  isToken ? 'rounded-t-[26px] sm:rounded-t-[34px] rounded-b-xl' : 'rounded-xl'
                } ${interactiveGlow}`}
                style={isToken ? { background: 'linear-gradient(135deg, #f8fafc, #fbbf24 52%, #e2e8f0)' } : undefined}
              >
                <div
                  style={isToken ? undefined : { borderBottom: `1px solid ${COLOR_HEX[card.color]}` }}
                  className={`relative w-full h-full overflow-hidden bg-stone-950 ${
                    isToken ? 'rounded-t-[24px] sm:rounded-t-[31px] rounded-b-[9px]' : 'rounded-[9px]'
                  }`}
                >
                  <CardArtSvg art={card.art} cardId={card.id} className="w-full h-full" />
                  {minion.statuses.burn > 0 && <BurnEdge strength={minion.statuses.burn} />}
                  {!isToken && <RaritySeal rarity={boardRarity} />}

                  {/* Subtle Flank / Center Badge */}
                  {(isFlank || isCenter) && (
                    <span
                      className={`absolute top-0.5 left-0.5 sm:top-1 sm:left-1 z-20 px-1 py-0 rounded ${
                        isCompactLandscape ? 'text-[6px]' : 'text-[7px]'
                      } font-display font-black tracking-wider border shadow ${
                        isCenter
                          ? 'bg-amber-950/90 text-amber-200 border-amber-400/70'
                          : 'bg-cyan-950/90 text-cyan-200 border-cyan-400/70'
                      }`}
                    >
                      {isCenter ? 'CENTER' : 'FLANK'}
                    </span>
                  )}

                  {/* Token Stack Count Pill */}
                  {isToken && tokenStackCount && tokenStackCount > 1 && (
                    <span className="creature-stat-ink absolute top-1 left-1/2 -translate-x-1/2 z-20 px-1.5 py-0 text-[9px] font-display font-black text-amber-200">
                      x{tokenStackCount}
                    </span>
                  )}

                  {/* Creature Name Strip */}
                  <div
                    className={`absolute inset-x-0 ${
                      isCompactLandscape ? 'bottom-1.5 px-0.5 py-0' : 'bottom-2.5 px-1 py-0.5'
                    } bg-black/82 text-center border-t border-tavern-gold/45`}
                  >
                    <span
                      className={`block ${
                        isCompactLandscape ? 'text-[7px]' : 'text-[8.5px]'
                      } font-semibold text-tavern-parchment truncate`}
                    >
                      {cardText(locale, card).name}
                    </span>
                  </div>

                  {/* Semi-transparent Curved Tap Arrow Overlay when Tapped */}
                  {minion.tapped && (
                    <div
                      aria-hidden="true"
                      title={t("เหนื่อยล้า", "Tapped")}
                      className="pointer-events-none absolute inset-0 z-10 bg-slate-950/35 flex items-center justify-center"
                    >
                      <RotateCw
                        className={`${
                          isCompactLandscape ? 'w-5 h-5' : 'w-6 h-6 sm:w-8 sm:h-8'
                        } text-sky-200/65 -rotate-45 drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]`}
                      />
                    </div>
                  )}

                  {/* Freeze / Wet / Sleep subtle visual overlays */}
                  {isFrozen(minion.statuses) && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 z-10 bg-cyan-400/20 border-2 border-cyan-200/70"
                    />
                  )}
                  {sleepStacks > 0 && !isFrozen(minion.statuses) && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 z-10 bg-indigo-950/35"
                    />
                  )}
                </div>
              </div>
            </>
          )}

          {flying && <BoardFlightAura quiet={fxQuality === 'low'} />}

          {/* Pulsing Hostile Crosshair Badge */}
          {isHostileTarget && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 z-30 w-5 h-5 rounded-full bg-red-600 border-2 border-white text-white flex items-center justify-center shadow-[0_0_12px_rgba(239,68,68,0.95)] animate-pulse"
            >
              <Crosshair className="w-3 h-3" />
            </span>
          )}

          {/* Hover Rejection Tooltip when not targetable during targeting/attack/block */}
          {!isTargetable && targetRejectionReason && (
            <div
              role="tooltip"
              className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-100 absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 z-50 px-2 py-1 rounded-lg bg-stone-950/95 border border-rose-400/80 text-[10px] font-bold text-rose-100 shadow-xl whitespace-nowrap flex items-center gap-1"
            >
              <Ban className="w-3 h-3 text-rose-400 flex-shrink-0" />
              <span>{t(targetRejectionReason)}</span>
            </div>
          )}

          {/* Side rail leaves the artwork, combat stats, and status counters unobstructed. */}
          {visibleBadges.length > 0 && (
            <div className="board-keyword-rail" aria-hidden="true">
              {visibleBadges.map((kw) => (
                <span key={kw} data-keyword={kw} className="board-keyword-crest">
                  {KEYWORD_META[kw].icon}
                </span>
              ))}
              {extraBadges > 0 && (
                <span data-keyword-overflow className="board-keyword-crest board-keyword-crest--more">
                  +{extraBadges}
                </span>
              )}
            </div>
          )}

          {/* Top-Right Status Counters (Poison, Bleeding, Laceration, Burn+Bar, Wet, Freeze, Sleep, Wear) */}
          {minion.souls!==undefined && (
            <span className="pointer-events-none absolute bottom-[21%] left-1/2 z-20 -translate-x-1/2 rounded-full border border-emerald-300/80 bg-slate-950/95 px-1.5 text-[10px] font-bold text-emerald-100 whitespace-nowrap"
              aria-label={t(`วิญญาณ ${minion.souls} จาก 6 คืนชีพแล้ว ${minion.royalReturns??0} จาก 3`,`Souls ${minion.souls}/6, revivals ${minion.royalReturns??0}/3`)}>
              <svg viewBox="0 0 16 18" width="11" height="13" className="inline-block align-middle" aria-hidden="true"><path fill="#60ffce" d="M8 0C10 6 15 7 15 11a7 7 0 1 1-14 0C1 7 7 6 8 0Z"/><path fill="#104c52" d="M4 9l3 2v2H5zm8 0-3 2v2h2z"/></svg>
              {minion.souls}/6 <span className="text-amber-200">↻{minion.royalReturns??0}/3</span>
            </span>
          )}
          {(hasAnyStatus || domeCharges !== undefined || minion.edenStatsLocked) && (
            <div className="absolute -top-1.5 -right-1 z-20 flex flex-col items-end gap-0.5">
              {minion.edenStatsLocked && <EdenStatsLock compact />}
              {domeCharges !== undefined && <GlassDomeCharge charges={domeCharges} compact />}
              {minion.statuses.poison > 0 && (
                <span
                  title={t(`Poison: ตายอัตโนมัติใน ${minion.statuses.poison} เทิร์น`, `Poison: Dies in ${minion.statuses.poison} turns`)}
                  className="px-1 py-0 rounded-full bg-emerald-900/95 border border-emerald-300 text-[8px] font-display font-extrabold text-emerald-100 flex items-center gap-0.5 shadow"
                >
                  <Skull className="w-2.5 h-2.5 text-emerald-300" />
                  <span>{minion.statuses.poison}T</span>
                </span>
              )}
              {minion.statuses.bleeding > 0 && (
                <span
                  title={t(`Bleeding ${minion.statuses.bleeding} (ครบ 4 → Laceration)`, `Bleeding ${minion.statuses.bleeding} (4 stacks → Laceration)`)}
                  className="px-1 py-0 rounded-full bg-rose-900/95 border border-rose-300 text-[8px] font-display font-extrabold text-rose-100 flex items-center gap-0.5 shadow"
                >
                  <Droplet className="w-2.5 h-2.5 text-rose-300" />
                  {minion.statuses.bleeding}
                </span>
              )}
              {minion.schoolBladeWater&&<span title={t('ดาบวารี: Wet 2 เมื่อทำดาเมจถึง HP ในการต่อสู้','Water School: 2 Wet on combat HP damage')} className="px-1 rounded-full bg-cyan-950 text-cyan-100 border border-cyan-400 text-[8px] font-bold">Wet +2</span>}
              {minion.schoolBladeIce&&<span title={t('ดาบเหมันต์: Freeze เมื่อทำดาเมจถึง HP ในการต่อสู้','Ice School: Freeze on combat HP damage')} className="px-1 rounded-full bg-sky-950 text-sky-100 border border-sky-400 text-[8px] font-bold">Freeze</span>}
              {minion.graveClaimedBy!==undefined&&<span title={t('เมื่อตายจะลงสุสานอีกฝั่ง','Death sends it to the opposite graveyard')} className="px-1 rounded-full bg-violet-950 border border-violet-400 text-violet-100 text-[8px] font-bold">{t('ตราสุสาน','Grave Mark')}</span>}
              {minion.natureFinalLife&&<span title={t('นำออกจากเกมเมื่อตาย','Exile on death')} className="px-1 rounded-full bg-emerald-950 border border-lime-500 text-lime-100 text-[8px] font-bold">{t('ชีวิตสุดท้าย','Last Life')}</span>}
              <CompactNewStatusBadges card={card} minion={minion} gameState={gameState} />
              {minion.statuses.laceration > 0 && (
                <span
                  title={t(`Laceration ${minion.statuses.laceration} (ทะลุเกราะต้นเทิร์น)`, `Laceration ${minion.statuses.laceration} (bypasses Armor at turn start)`)}
                  className="px-1 py-0 rounded-full bg-amber-900/95 border border-amber-300 text-[8px] font-display font-extrabold text-amber-100 flex items-center gap-0.5 shadow"
                >
                  <AlertTriangle className="w-2.5 h-2.5 text-amber-300" />
                  {minion.statuses.laceration}
                </span>
              )}
              {minion.statuses.burn > 0 && (
                <div
                  title={`Burn ${minion.statuses.burn} (${(minion.statuses.burnStacks?.reduce((sum, stack) => sum + stack.ticksLeft, 0) ?? minion.statuses.burn * 3)} ticks)`}
                  className="flex flex-col items-end gap-[1px]"
                >
                  <span className="px-1 py-0 rounded-full bg-orange-900/95 border border-orange-300 text-[8px] font-display font-extrabold text-orange-100 flex items-center gap-0.5 shadow">
                    <Flame className="w-2.5 h-2.5 text-orange-300" />
                    {minion.statuses.burn}
                  </span>
                  <span className="w-7 h-1 rounded-full bg-black/70 overflow-hidden border border-orange-400/50">
                    <span
                      className="block h-full bg-gradient-to-r from-red-500 to-amber-300"
                      style={{ width: `${burnPct}%` }}
                    />
                  </span>
                </div>
              )}
              {minion.statuses.wet > 0 && (
                <span
                  title={t(`Wet ${minion.statuses.wet} (เปียกน้ำ — +2 ดาเมจต่อสแต็กเมื่อ Freeze ทริกเกอร์)`, `Wet ${minion.statuses.wet} (+2 damage per stack when Freeze triggers)`)}
                  className="px-1 py-0 rounded-full bg-sky-900/95 border border-sky-300 text-[8px] font-display font-extrabold text-sky-100 flex items-center gap-0.5 shadow"
                >
                  <Waves className="w-2.5 h-2.5 text-sky-300" />
                  {minion.statuses.wet}
                </span>
              )}
              {isFrozen(minion.statuses) && (
                <span
                  title={minion.statuses.prisonFreezeThroughTurn!==undefined?t('คุกน้ำแข็ง: แช่แข็งจนหมดผล','Ice Prison: frozen for the effect duration'):t(`Freeze ${minion.statuses.innateFreeze ? '∞' : minion.statuses.freeze} (แช่แข็ง — ห้ามโจมตี/บล็อก/ใช้สกิล)`, `Freeze ${minion.statuses.innateFreeze ? '∞' : minion.statuses.freeze} (cannot attack, block or use tap abilities)`)}
                  className="px-1 py-0 rounded-full bg-cyan-900/95 border border-cyan-200 text-[8px] font-display font-extrabold text-cyan-100 flex items-center gap-0.5 shadow"
                >
                  <Snowflake className="w-2.5 h-2.5 text-cyan-200" />
                  {minion.statuses.prisonFreezeThroughTurn!==undefined?t('คุก','Lock'):minion.statuses.innateFreeze ? '∞' : minion.statuses.freeze}
                </span>
              )}
              {sleepStacks > 0 && (
                <span
                  title={t(`Sleep ${sleepStacks} (หลับจากการสลับวัน/คืน — ห้ามโจมตี)`, `Sleep ${sleepStacks} (Day/Night change; cannot attack)`)}
                  className="px-1 py-0 rounded-full bg-indigo-900/95 border border-indigo-300 text-[8px] font-display font-extrabold text-indigo-100 flex items-center gap-0.5 shadow"
                >
                  <Clock className="w-2.5 h-2.5 text-indigo-200" />
                  {sleepStacks}
                </span>
              )}
              {(minion.statuses.vulnerable > 0 || minion.statuses.innateVulnerable) && <span title={t("เปราะบาง: รับดาเมจสองเท่า", "Vulnerable: takes double damage")} className="px-1 rounded-full bg-rose-950 text-rose-200 text-[8px]">×2</span>}
              {minion.statuses.weakened > 0 && <span title={t("อ่อนกำลัง: ATK ลดครึ่งหนึ่ง", "Weakened: ATK halved")} className="px-1 rounded-full bg-violet-950 text-violet-200 text-[8px]">ATK½</span>}
              {hasCombatWear && (
                <span
                  title={combatWear
                    ? t(`สึกหรอ ATK ${combatWear.attackDelta} / DEF ${combatWear.healthDelta}`, `Combat Wear: ATK ${combatWear.attackDelta} / DEF ${combatWear.healthDelta}`)
                    : t("สึกหรอจากการต่อสู้", "Combat Wear")}
                  className="px-1 py-0 rounded-full bg-stone-800/95 border border-amber-200/70 text-[7px] font-display font-bold text-amber-200 shadow"
                >
                  {t("สึกหรอ", "Wear")} {combatWear && `${combatWear.attackDelta}/${combatWear.healthDelta}`}
                </span>
              )}
            </div>
          )}

          {/* Summoning Sickness Zzz */}
          {showZzz && (
            <motion.span
              animate={{ y: [0, -2, 0], opacity: [0.8, 1, 0.8] }}
              transition={{ repeat: Infinity, duration: 2 }}
              title={t("เพิ่งลงสนาม (รอเทิร์นถัดไป)")}
              className={`absolute ${
                isFlank || isCenter ? 'top-5 left-1' : 'top-1 left-1'
              } z-20 px-1.5 py-0.5 rounded-full bg-indigo-950/95 border border-indigo-400/70 text-[8px] font-bold text-indigo-200 flex items-center gap-0.5 shadow`}
            >
              <Moon className="w-2.5 h-2.5" />
              Zzz
            </motion.span>
          )}

          {/* Live outlined stat ink, shared by 2D and projected 3D cards. */}
          <div className="board-creature-stats" data-compact={isCompactLandscape || fitMobileSlot || undefined}>
            {displayArmor > 0 && (
              <div title={`Armor ${displayArmor}`} className="creature-stat-ink creature-stat-ink--armor board-creature-armor">
                <Shield aria-hidden="true" />
                <span>{displayArmor}</span>
              </div>
            )}
            <div
              className="creature-stat-ink board-creature-combat"
              data-damaged={isHpDamaged}
              data-buffed={isStatBuffed}
              title={`ATK ${displayAtk} / HP ${displayHp}`}
            >
              {displayAtk}/{displayHp}
            </div>
          </div>
        </button>

        {/* Inline Activated Ability Button (Sibling to Creature Button to avoid nested buttons) */}
        {canActivateAbility && card.activatedAbility && onActivateAbility && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              const rect = e.currentTarget.getBoundingClientRect();
              onActivateAbility({
                x: rect.left + rect.width / 2,
                y: rect.top + rect.height / 2,
              });
            }}
            title={t(card.activatedAbility.description)}
            className="absolute -top-3 left-1/2 -translate-x-1/2 z-30 px-2 py-0.5 rounded-full bg-gradient-to-r from-cyan-500 via-sky-400 to-amber-300 hover:brightness-110 text-slate-950 font-bold text-[9px] border border-white shadow-[0_0_12px_rgba(34,211,238,0.9)] flex items-center gap-0.5 whitespace-nowrap"
          >
            <Gem className="w-2.5 h-2.5" />
            <span>{t("ใช้สกิล")}</span>
          </button>
        )}
      </div>

      {/* Floating Damage / Heal / Armor Indicators */}
      <div className="pointer-events-none absolute inset-x-0 bottom-full z-40 flex justify-center pb-1">
        <AnimatePresence>
          {floatingIndicators.filter((ind) => ind.kind !== 'damage').map((ind) => (
            <FloatingIndicatorBadge key={ind.id} indicator={ind} />
          ))}
        </AnimatePresence>
      </div>
      <div className="pointer-events-none absolute inset-x-0 top-[32%] z-40 flex justify-center">
        <AnimatePresence>
          {floatingIndicators.filter((ind) => ind.kind === 'damage').map((ind) => (
            <FloatingIndicatorBadge key={ind.id} indicator={ind} />
          ))}
        </AnimatePresence>
      </div>
    </motion.div>
  );
};

export const BoardMinionToken = React.memo(BoardMinionTokenInner);
