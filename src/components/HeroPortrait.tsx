import { useLocale } from '../i18n/Locale';
import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Crosshair,
  Droplet,
  Flame,
  MessageSquare,
  Scissors,
  Shield,
  Skull,
  Snowflake,
  Waves,
} from '@/components/ArcaneIcons';
import type { HeroState, PlayerId, TurnStep } from '@/engine/types';
import { getColorDef } from '@/engine/index';
import type { EmoteBanner, FloatingIndicator } from '@/store/useGameStore';
import { useViewportMode } from '@/hooks/useViewportMode';
import { HeroAvatarSvg } from './HeroAvatarSvg';
import { FloatingIndicatorBadge } from './FloatingEffects';
import './board-keyword-badges.css';

const EMOTE_OPTIONS = [
  'Nice!',
  'Good Game!',
  'Oops!',
  'Thinking...',
  'Hello!',
] as const;

const PHASE_PIPS: Array<{ step: TurnStep; short: string; label: string }> = [
  { step: 'MANA_PICK', short: 'Mana', label: 'เลือกสีมานา' },
  { step: 'MAIN_1', short: 'M1', label: 'Main Phase 1' },
  { step: 'DECLARE_ATTACKERS', short: 'Atk', label: 'ประกาศโจมตี' },
  { step: 'DECLARE_BLOCKERS', short: 'Blk', label: 'ประกาศบล็อก' },
  { step: 'COMBAT_TRICKS', short: 'Tricks', label: 'Combat Tricks' },
  { step: 'MAIN_2', short: 'M2', label: 'Main Phase 2' },
];

export interface HeroPortraitProps {
  playerId: PlayerId;
  hero: HeroState;
  deckCount: number;
  handCount: number;
  isActiveTurn: boolean;
  isPriorityPlayer?: boolean;
  turnStep?: TurnStep;
  isTargetable: boolean;
  floatingIndicators: FloatingIndicator[];
  activeEmote?: EmoteBanner | null;
  onSendEmote?: (text: string) => void;
  onHeroClick: () => void;
  displayNameOverride?: string;
  connectionStatus?: 'connected' | 'disconnected' | null;
  compact?: boolean;
}

export const HeroPortrait: React.FC<HeroPortraitProps> = ({
  playerId,
  hero,
  deckCount,
  handCount,
  isActiveTurn,
  isPriorityPlayer = false,
  turnStep,
  isTargetable,
  floatingIndicators,
  activeEmote = null,
  onSendEmote,
  onHeroClick,
  displayNameOverride,
  connectionStatus = null,
  compact = false,
}) => {
  const { t } = useLocale();
  const [emoteMenuOpen, setEmoteMenuOpen] = useState(false);
  const { isMobile, isCompactLandscape, isTouch } = useViewportMode();
  const isCompact = compact || isMobile || isCompactLandscape;

  useEffect(() => {
    if (!emoteMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setEmoteMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [emoteMenuOpen]);

  const isAi = playerId === 'ai';
  const isDamaged = hero.hp < hero.maxHp;
  const isLowHp = hero.hp <= 7;

  const colorDef = getColorDef(hero.color);
  const displayColors =
    hero.colors && hero.colors.length > 1
      ? hero.colors.map((c) => t(getColorDef(c).name, getColorDef(c).nameEn)).join(' / ')
      : t(colorDef.name, colorDef.nameEn);
  const fallbackTitle = isAi ? t(colorDef.aiTitle) : t(`ผู้ท้าชิง (${displayColors})`, `Challenger (${displayColors})`);
  const displayTitle =
    displayNameOverride && displayNameOverride.trim().length > 0
      ? displayNameOverride
      : fallbackTitle;
  const currentPhasePip = PHASE_PIPS.find((p) => p.step === turnStep);

  const hasPoison = hero.statuses.poison > 0;
  const hasBleeding = hero.statuses.bleeding > 0;
  const bloodMarks=hero.statuses.bloodMark??0;
  const hasLaceration = hero.statuses.laceration > 0;
  const hasBurn = hero.statuses.burn > 0;
  const hasWet = hero.statuses.wet > 0;
  const hasFreeze = hero.statuses.freeze > 0;

  return (
    <div
      className="relative flex items-center gap-2.5 select-none"
      onClick={(e) => {
        if (emoteMenuOpen) {
          e.stopPropagation();
        }
      }}
    >
      {/* Emote Speech Bubble */}
      <AnimatePresence>
        {activeEmote && (
          <motion.div
            key={activeEmote.id}
            initial={{ opacity: 0, scale: 0.7, y: isAi ? -6 : 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.85 }}
            transition={{ type: 'spring', stiffness: 420, damping: 24 }}
            className={`pointer-events-none absolute z-50 px-3 py-1.5 rounded-2xl bg-parchment bg-amber-50 text-stone-900 font-display font-extrabold text-xs border-2 border-amber-400 shadow-[0_8px_24px_rgba(0,0,0,0.65)] whitespace-nowrap ${
              isAi ? 'left-full ml-2 top-1' : 'left-full ml-2 -top-2'
            }`}
          >
            {activeEmote.text}
          </motion.div>
        )}
      </AnimatePresence>

      {/* MTGA Circular Portrait Medallion */}
      <div className="relative flex items-center gap-2.5">
        <button
          type="button"
          data-target-kind="HERO"
          data-target-id={playerId}
          onClick={(e) => {
            if (isTargetable) {
              e.stopPropagation();
            }
            onHeroClick();
          }}
          aria-label={`${displayTitle} Life ${hero.hp}/${hero.maxHp}${
            hero.armor > 0 ? ` Armor ${hero.armor}` : ''
          }`}
          className={`group relative flex items-center justify-center rounded-full p-1 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-tavern-gold-bright ${
            isTargetable
              ? 'ring-4 ring-red-500 bg-red-950/65 targetable-glow cursor-pointer hover:scale-105'
              : isPriorityPlayer
              ? 'ring-2 ring-amber-300 shadow-[0_0_22px_rgba(251,191,36,0.5)]'
              : isActiveTurn
              ? 'ring-2 ring-emerald-400/80 shadow-[0_0_16px_rgba(52,211,153,0.4)]'
              : 'ring-1 ring-amber-500/45'
          } ${!isTargetable ? 'cursor-default' : ''}`}
        >
          {isTargetable && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -top-2 -right-1 z-30 w-5 h-5 rounded-full bg-red-600 border-2 border-white text-white flex items-center justify-center shadow-[0_0_12px_rgba(239,68,68,0.95)] animate-pulse"
            >
              <Crosshair className="w-3 h-3" />
            </span>
          )}
          <div className="arena-hero-bezel relative rounded-full p-0.5 border-2 shadow-[0_8px_22px_rgba(0,0,0,0.85)]">
            <HeroAvatarSvg color={hero.color} isAi={isAi} size={isCompact ? 'sm' : 'md'} />
            {hasFreeze && (
              <span aria-hidden="true" data-hero-freeze-rim="true" className="freeze-hero-rim" />
            )}
          </div>

          {/* Large Bottom-Center Life Gem */}
          <div
            className={`pointer-events-none absolute left-1/2 -translate-x-1/2 z-20 px-1.5 arena-life-gem rounded-md border-2 border-amber-200 flex items-center justify-center font-display font-extrabold shadow-[0_4px_12px_rgba(0,0,0,0.85)] tabular-nums ${
              isCompactLandscape
                ? '-bottom-1.5 min-w-[28px] h-5 text-[11px]'
                : isCompact
                ? '-bottom-2 min-w-[30px] h-5 text-xs'
                : '-bottom-2.5 min-w-[38px] h-7 text-sm'
            } ${
              isLowHp
                ? 'bg-gradient-to-b from-red-500 to-red-900 text-white animate-pulse'
                : isDamaged
                ? 'bg-gradient-to-b from-rose-600 to-red-950 text-rose-50'
                : 'bg-gradient-to-b from-emerald-600 to-emerald-950 text-emerald-50'
            }`}
            title={`Life: ${hero.hp}/${hero.maxHp}`}
          >
            {hero.hp}
          </div>

          {/* Metallic Armor Shield Badge */}
          {hero.armor > 0 && (
            <div
              title={t(`เกราะ (Armor): ${hero.armor}`, `Armor: ${hero.armor}`)}
              className="pointer-events-none absolute -bottom-1.5 -right-2 z-20 flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-gradient-to-b from-slate-300 via-slate-500 to-slate-700 border border-slate-100 text-slate-950 font-display font-extrabold text-[11px] shadow-md tabular-nums"
            >
              <Shield className="w-3 h-3 fill-slate-100 text-slate-900" />
              <span>{hero.armor}</span>
            </div>
          )}

          {(hero.statuses.moltenArmor??0)>0 && (
            <div title={t('เกราะหลอมเหลว','Molten Armor')} className="pointer-events-none absolute -bottom-1.5 -left-2 z-20 flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-red-950 border border-red-400 text-red-100 font-extrabold text-[11px]">
              <Shield className="w-3 h-3 fill-red-600 text-red-200" /><span>{hero.statuses.moltenArmor}</span>
            </div>
          )}
          {/* Hero Status Pills */}
          {(hasPoison || hasBleeding || hasLaceration || hasBurn || hasWet || hasFreeze || bloodMarks>0) && (
            <div className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 z-20 flex items-center gap-0.5">
              {hasPoison && (
                <span
                  title={t(`พิษ (Poison) ${hero.statuses.poison} เทิร์น`, `Poison: ${hero.statuses.poison} turns`)}
                  className="px-1 py-0 rounded-full bg-emerald-950/95 border border-emerald-400 text-[9px] font-bold text-emerald-200 flex items-center gap-0.5 shadow"
                >
                  <Skull className="w-2.5 h-2.5" />
                  {hero.statuses.poison}
                </span>
              )}
              {hasBleeding && (
                <span
                  title={t(`เลือดไหล (Bleeding) ${hero.statuses.bleeding}`, `Bleeding: ${hero.statuses.bleeding}`)}
                  className="px-1 py-0 rounded-full bg-rose-950/95 border border-rose-400 text-[9px] font-bold text-rose-200 flex items-center gap-0.5 shadow"
                >
                  <Droplet className="w-2.5 h-2.5" />
                  {hero.statuses.bleeding}
                </span>
              )}
              {hero.manorBloodContract&&<span title={t('ตราประจำตรระกลูวาเลเรียนและแหวนแต่งงานของเอวานเจลีน: ใช้ทรัพยากรเลือด','Blood Contract: Valerian Seal and Evangeline’s Wedding Ring')} className="text-[10px] font-bold rounded border border-rose-500 text-rose-200 bg-rose-950/80 px-1">Blood Contract</span>}
              {bloodMarks>0&&<span title={t(`ตราโลหิต ${bloodMarks}`,`Blood Mark: ${bloodMarks}`)}
                className="px-1 rounded-full bg-fuchsia-950 border border-fuchsia-400 text-fuchsia-200 text-[9px] font-bold">🩸{bloodMarks}</span>}
              {hasLaceration && (
                <span
                  title={t(`ฉีกขาด (Laceration) ${hero.statuses.laceration}`, `Laceration: ${hero.statuses.laceration}`)}
                  className="px-1 py-0 rounded-full bg-orange-950/95 border border-orange-400 text-[9px] font-bold text-orange-200 flex items-center gap-0.5 shadow"
                >
                  <Scissors className="w-2.5 h-2.5" />
                  {hero.statuses.laceration}
                </span>
              )}
              {hasBurn && (
                <span
                  title={t(`เผาไหม้ (Burn) ${hero.statuses.burn} (${(hero.statuses.burnStacks?.reduce((sum, stack) => sum + stack.ticksLeft, 0) ?? hero.statuses.burn * 3)} ticks)`, `Burn: ${hero.statuses.burn} (${(hero.statuses.burnStacks?.reduce((sum, stack) => sum + stack.ticksLeft, 0) ?? hero.statuses.burn * 3)} ticks)`)}
                  className="px-1 py-0 rounded-full bg-orange-900/95 border border-amber-300 text-[9px] font-bold text-amber-100 flex items-center gap-0.5 shadow"
                >
                  <Flame className="w-2.5 h-2.5" />
                  {hero.statuses.burn}
                </span>
              )}
              {hasWet && (
                <span
                  title={t(`เปียกน้ำ (Wet) ${hero.statuses.wet}`, `Wet: ${hero.statuses.wet}`)}
                  className="px-1 py-0 rounded-full bg-sky-950/95 border border-sky-400 text-[9px] font-bold text-sky-200 flex items-center gap-0.5 shadow"
                >
                  <Waves className="w-2.5 h-2.5" />
                  {hero.statuses.wet}
                </span>
              )}
              {hasFreeze && (
                <span
                  data-hero-freeze-badge="true"
                  title={t(`แช่แข็ง (Freeze) ${hero.statuses.freeze}`, `Freeze: ${hero.statuses.freeze}`)}
                  className="freeze-status-pill px-1.5 py-[1px] rounded-full text-[9.5px] leading-none font-display font-black flex items-center gap-0.5 whitespace-nowrap"
                >
                  <Snowflake className="w-3 h-3 text-white flex-shrink-0 drop-shadow-[0_0_3px_rgba(125,211,252,0.95)]" />
                  <span>{hero.statuses.freeze}</span>
                </span>
              )}
            </div>
          )}

          {/* Floating Damage / Heal / Armor Indicators */}
          <AnimatePresence>
            {floatingIndicators.map((ind) => (
              <FloatingIndicatorBadge
                key={ind.id}
                indicator={ind}
                className={ind.kind === 'damage' ? 'absolute top-0 right-0' : 'absolute bottom-full right-0 mb-1'}
              />
            ))}
          </AnimatePresence>
        </button>

        {/* Nameplate, Meta & Horizontal Turn-Phase Pip Bar */}
        <div
          className={`flex flex-col rounded-xl bg-slate-950/90 border border-amber-300/25 shadow-[0_6px_18px_rgba(0,0,0,0.5)] ${
            isCompact ? 'min-w-0 gap-0.5 px-2 py-0.5' : 'min-w-[160px] gap-1 px-2.5 py-1'
          }`}
        >
          <div className="flex items-center gap-1.5">
            {connectionStatus && (
              <span
                className={`w-2 h-2 rounded-full flex-shrink-0 ${
                  connectionStatus === 'connected'
                    ? 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.9)]'
                    : 'bg-rose-500 animate-pulse shadow-[0_0_6px_rgba(244,63,94,0.9)]'
                }`}
                title={
                  connectionStatus === 'connected'
                    ? t("เชื่อมต่ออยู่")
                    : t("หลุดการเชื่อมต่อ")
                }
                aria-label={
                  connectionStatus === 'connected'
                    ? t("เชื่อมต่ออยู่")
                    : t("หลุดการเชื่อมต่อ")
                }
              />
            )}
            <span
              className={`text-xs font-bold text-amber-50 leading-none truncate ${
                isCompact ? 'max-w-[115px] sm:max-w-[140px]' : 'max-w-[155px]'
              }`}
            >
              {displayTitle}
            </span>
            {isPriorityPlayer && (
              <span
                className="w-2 h-2 rounded-full bg-amber-300 animate-pulse shadow-[0_0_8px_rgba(252,211,77,0.95)] flex-shrink-0"
                title={t("กำลังถือสิทธิ์ดำเนินการ (Priority)")}
              />
            )}
            <span className="text-[10px] text-amber-100/80 tabular-nums whitespace-nowrap">{t("• มือ") + " "}{handCount}{" " + t("• เด็ค") + " "}{deckCount}
            </span>
          </div>

          {/* Horizontal Turn-Phase Pip Bar */}
          {turnStep && (
            <>
              <div
                className={`${
                  isCompact ? 'hidden lg:flex' : 'flex'
                } items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-black/55 border border-amber-500/30 w-fit`}
                aria-label={t(`เฟสปัจจุบัน: ${turnStep}`, `Current phase: ${currentPhasePip?.label ? t(currentPhasePip.label) : turnStep}`)}
              >
                {PHASE_PIPS.map((pip, idx) => {
                  const isCurrent = turnStep === pip.step;
                  const highlight = isCurrent && (isActiveTurn || isPriorityPlayer);

                  return (
                    <React.Fragment key={pip.step}>
                      {idx > 0 && (
                        <span className="text-[8px] text-amber-500/35 px-0.5">›</span>
                      )}
                      <span
                        title={t(pip.label)}
                        className={`px-1.5 py-0 rounded-full text-[9px] font-bold transition-all ${
                          highlight
                            ? 'bg-amber-400 text-stone-950 shadow-[0_0_8px_rgba(251,191,36,0.85)]'
                            : isCurrent
                            ? 'bg-stone-700 text-amber-200 border border-amber-400/50'
                            : 'text-stone-400/75'
                        }`}
                      >
                        {pip.short}
                      </span>
                    </React.Fragment>
                  );
                })}
              </div>

              {isCompact && currentPhasePip && (
                <div
                  className="inline-flex lg:hidden items-center gap-1 px-1.5 py-0 rounded-full bg-black/55 border border-amber-500/30 w-fit text-[9px] font-bold"
                  aria-label={t(`เฟสปัจจุบัน: ${turnStep}`, `Current phase: ${currentPhasePip?.label ? t(currentPhasePip.label) : turnStep}`)}
                >
                  <span
                    className={
                      isActiveTurn || isPriorityPlayer
                        ? 'text-amber-300'
                        : 'text-stone-300/80'
                    }
                  >
                    {currentPhasePip.short} • {t(currentPhasePip.label)}
                  </span>
                </div>
              )}
            </>
          )}
        </div>

        {/* Clickable Emote Radial Menu Trigger (Player Portrait only) */}
        {!isAi && onSendEmote && (
          <div className="relative">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setEmoteMenuOpen((prev) => !prev);
              }}
              aria-label={t("ส่งข้อความ Emote")}
              aria-expanded={emoteMenuOpen}
              title={t("ส่งข้อความ Emote")}
              className={`flex items-center justify-center rounded-full border transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
                isCompact || isTouch
                  ? 'min-w-[44px] min-h-[44px] p-2'
                  : 'p-1.5'
              } ${
                emoteMenuOpen
                  ? 'bg-amber-500 border-amber-200 text-stone-950'
                  : 'bg-stone-900/85 border-amber-500/50 text-amber-200 hover:border-amber-300'
              }`}
            >
              <MessageSquare className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
            </button>

            <AnimatePresence>
              {emoteMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.85, y: 6 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.85, y: 6 }}
                  transition={{ duration: 0.14 }}
                  className="absolute bottom-full left-0 mb-2 z-50 flex flex-col gap-1 p-1.5 rounded-2xl bg-stone-950/95 border border-amber-400/75 shadow-2xl min-w-[136px]"
                >
                  {EMOTE_OPTIONS.map((emote) => (
                    <button
                      key={emote}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSendEmote(emote);
                        setEmoteMenuOpen(false);
                      }}
                      className={`px-3 rounded-xl text-left text-xs font-bold text-amber-100 hover:bg-amber-500 hover:text-stone-950 transition-colors whitespace-nowrap ${
                        isCompact || isTouch ? 'min-h-[44px] py-2' : 'py-1'
                      }`}
                    >
                      {emote}
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
      </div>
    </div>
  );
};
