import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MessageSquare, Shield, Skull, Droplet, Scissors } from 'lucide-react';
import type { HeroState, PlayerId, TurnStep } from '@/engine/types';
import { getColorDef } from '@/engine/index';
import type { EmoteBanner, FloatingIndicator } from '@/store/useGameStore';
import { HeroAvatarSvg } from './HeroAvatarSvg';
import { FloatingIndicatorBadge } from './FloatingEffects';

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
}) => {
  const [emoteMenuOpen, setEmoteMenuOpen] = useState(false);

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
      ? hero.colors.map((c) => getColorDef(c).name).join(' / ')
      : colorDef.name;
  const displayTitle = isAi ? colorDef.aiTitle : `ผู้ท้าชิง (${displayColors})`;

  const hasPoison = hero.statuses.poison > 0;
  const hasBleeding = hero.statuses.bleeding > 0;
  const hasLaceration = hero.statuses.laceration > 0;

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
          onClick={onHeroClick}
          aria-label={`${displayTitle} Life ${hero.hp}/${hero.maxHp}${
            hero.armor > 0 ? ` Armor ${hero.armor}` : ''
          }`}
          className={`group relative flex items-center justify-center rounded-full p-1 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-tavern-gold-bright ${
            isTargetable
              ? 'ring-4 ring-red-400 bg-red-950/60 targetable-glow cursor-pointer hover:scale-105'
              : isPriorityPlayer
              ? 'ring-2 ring-amber-300 shadow-[0_0_22px_rgba(251,191,36,0.5)]'
              : isActiveTurn
              ? 'ring-2 ring-emerald-400/80 shadow-[0_0_16px_rgba(52,211,153,0.4)]'
              : 'ring-1 ring-amber-500/45'
          } ${!isTargetable ? 'cursor-default' : ''}`}
        >
          <div className="relative rounded-full bg-stone-950/90 p-0.5 border-2 border-amber-400/75 shadow-[0_8px_22px_rgba(0,0,0,0.85)]">
            <HeroAvatarSvg color={hero.color} isAi={isAi} size="md" />
          </div>

          {/* Large Bottom-Center Life Gem */}
          <div
            className={`absolute -bottom-2.5 left-1/2 -translate-x-1/2 z-20 min-w-[38px] px-1.5 h-7 rounded-full border-2 border-amber-200 flex items-center justify-center font-display font-extrabold text-sm shadow-[0_4px_12px_rgba(0,0,0,0.85)] tabular-nums ${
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
              title={`เกราะ (Armor): ${hero.armor}`}
              className="absolute -bottom-1.5 -right-2 z-20 flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-gradient-to-b from-slate-300 via-slate-500 to-slate-700 border border-slate-100 text-slate-950 font-display font-extrabold text-[11px] shadow-md tabular-nums"
            >
              <Shield className="w-3 h-3 fill-slate-100 text-slate-900" />
              <span>{hero.armor}</span>
            </div>
          )}

          {/* Hero Status Pills */}
          {(hasPoison || hasBleeding || hasLaceration) && (
            <div className="absolute -top-2 left-1/2 -translate-x-1/2 z-20 flex items-center gap-0.5">
              {hasPoison && (
                <span
                  title={`พิษ (Poison) ${hero.statuses.poison}`}
                  className="px-1 py-0 rounded-full bg-purple-950/95 border border-purple-400 text-[9px] font-bold text-purple-200 flex items-center gap-0.5 shadow"
                >
                  <Skull className="w-2.5 h-2.5" />
                  {hero.statuses.poison}
                </span>
              )}
              {hasBleeding && (
                <span
                  title={`เลือดไหล (Bleeding) ${hero.statuses.bleeding}`}
                  className="px-1 py-0 rounded-full bg-rose-950/95 border border-rose-400 text-[9px] font-bold text-rose-200 flex items-center gap-0.5 shadow"
                >
                  <Droplet className="w-2.5 h-2.5" />
                  {hero.statuses.bleeding}
                </span>
              )}
              {hasLaceration && (
                <span
                  title={`ฉีกขาด (Laceration) ${hero.statuses.laceration}`}
                  className="px-1 py-0 rounded-full bg-orange-950/95 border border-orange-400 text-[9px] font-bold text-orange-200 flex items-center gap-0.5 shadow"
                >
                  <Scissors className="w-2.5 h-2.5" />
                  {hero.statuses.laceration}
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
                className="absolute -top-3 right-0"
              />
            ))}
          </AnimatePresence>
        </button>

        {/* Nameplate, Meta & Horizontal Turn-Phase Pip Bar */}
        <div className="flex flex-col gap-1 min-w-[160px]">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-bold text-tavern-parchment leading-none truncate max-w-[155px]">
              {displayTitle}
            </span>
            {isPriorityPlayer && (
              <span
                className="w-2 h-2 rounded-full bg-amber-300 animate-pulse shadow-[0_0_8px_rgba(252,211,77,0.95)]"
                title="กำลังถือสิทธิ์ดำเนินการ (Priority)"
              />
            )}
            <span className="text-[10px] text-tavern-parchment/65 tabular-nums">
              • มือ {handCount} • เด็ค {deckCount}
            </span>
          </div>

          {/* Horizontal Turn-Phase Pip Bar */}
          {turnStep && (
            <div
              className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-black/55 border border-amber-500/30 w-fit"
              aria-label={`เฟสปัจจุบัน: ${turnStep}`}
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
                      title={pip.label}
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
              aria-label="ส่งข้อความ Emote"
              aria-expanded={emoteMenuOpen}
              title="ส่งข้อความ Emote"
              className={`p-1.5 rounded-full border transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
                emoteMenuOpen
                  ? 'bg-amber-500 border-amber-200 text-stone-950'
                  : 'bg-stone-900/85 border-amber-500/50 text-amber-200 hover:border-amber-300'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
            </button>

            <AnimatePresence>
              {emoteMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.85, y: 6 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.85, y: 6 }}
                  transition={{ duration: 0.14 }}
                  className="absolute bottom-full left-0 mb-2 z-50 flex flex-col gap-1 p-1.5 rounded-2xl bg-stone-950/95 border border-amber-400/75 shadow-2xl backdrop-blur-md min-w-[126px]"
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
                      className="px-2.5 py-1 rounded-xl text-left text-xs font-bold text-amber-100 hover:bg-amber-500 hover:text-stone-950 transition-colors whitespace-nowrap"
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
