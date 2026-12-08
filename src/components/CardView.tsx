import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Shield, Zap, Sparkles, Sword, Droplet, Moon, Crown } from 'lucide-react';
import type { CardDefinition, Keyword, MinionInstance, TargetRef } from '@/engine/types';
import type { FloatingIndicator } from '@/store/useGameStore';
import { getCardDef } from '@/engine/index';
import { getAttackVector } from '@/vfx';
import { ATTACK_TOTAL_MS, attackMotion, attackStyle } from '@/vfx/combatAttack';
import { CardArtSvg } from './CardArtSvg';

const KEYWORD_LABELS: Record<Keyword, { th: string; en: string; color: string }> = {
  TAUNT: { th: 'ยั่วยุ', en: 'TAUNT', color: 'bg-slate-700/90 text-slate-100 border-slate-400/60' },
  CHARGE: { th: 'พุ่งชน', en: 'CHARGE', color: 'bg-amber-900/90 text-amber-200 border-amber-400/60' },
  BATTLECRY: { th: 'คำรามศึก', en: 'BATTLECRY', color: 'bg-indigo-900/90 text-indigo-200 border-indigo-400/60' },
};

export interface CardViewProps {
  card?: CardDefinition;
  cardId?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  attackOverride?: number;
  healthOverride?: number;
  maxHealthOverride?: number;
  playable?: boolean;
  selected?: boolean;
  dimmed?: boolean;
  className?: string;
  onClick?: () => void;
}

const SIZE_CLASSES: Record<NonNullable<CardViewProps['size']>, string> = {
  xs: 'w-[104px] h-[148px]',
  sm: 'w-[122px] h-[174px]',
  md: 'w-[144px] h-[206px]',
  lg: 'w-[210px] h-[300px]',
};

export const CardView: React.FC<CardViewProps> = ({
  card: cardProp,
  cardId,
  size = 'md',
  attackOverride,
  healthOverride,
  maxHealthOverride,
  playable = false,
  selected = false,
  dimmed = false,
  className = '',
  onClick,
}) => {
  const card = cardProp ?? (cardId ? getCardDef(cardId) : undefined);
  if (!card) return null;

  const isMinion = card.type === 'MINION';
  const baseAtk = card.attack ?? 0;
  const baseHp = card.health ?? 0;
  const displayAtk = attackOverride ?? baseAtk;
  const displayHp = healthOverride ?? baseHp;
  const displayMaxHp = maxHealthOverride ?? baseHp;

  const isAtkBuffed = isMinion && displayAtk > baseAtk;
  const isHpDamaged = isMinion && displayHp < displayMaxHp;
  const isHpBuffed = isMinion && !isHpDamaged && displayHp > baseHp;

  const isLarge = size === 'lg';
  const isSmall = size === 'xs' || size === 'sm';
  const isLegendary = card.rarity === 'LEGENDARY';

  return (
    <div
      onClick={onClick}
      className={`relative rounded-xl border-2 select-none flex flex-col overflow-visible transition-shadow duration-150 ${
        SIZE_CLASSES[size]
      } ${
        selected
          ? 'border-tavern-gold-bright ring-2 ring-tavern-gold-bright shadow-[0_0_24px_rgba(244,207,117,0.75)]'
          : playable
          ? 'border-emerald-400 playable-glow'
          : isLegendary
          ? 'border-amber-300 shadow-[0_0_20px_rgba(251,191,36,0.55)]'
          : 'border-tavern-gold/80 shadow-tavern-card'
      } ${dimmed ? 'opacity-65' : ''} ${className}`}
      style={{
        background: isLegendary
          ? 'linear-gradient(160deg, #4b3214 0%, #2b1a0b 55%, #160c05 100%)'
          : card.type === 'SPELL'
          ? 'linear-gradient(160deg, #272038 0%, #1a1524 60%, #120d18 100%)'
          : 'linear-gradient(160deg, #3c2a1b 0%, #271a10 60%, #19100a 100%)',
      }}
    >
      {/* Legendary Ornate Golden Crown Crest */}
      {isLegendary && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-gradient-to-r from-amber-600 via-yellow-300 to-amber-600 border border-amber-100 shadow-[0_2px_10px_rgba(251,191,36,0.85)]"
        >
          <Crown className={`${isLarge ? 'w-3.5 h-3.5' : 'w-2.5 h-2.5'} text-amber-950`} />
        </div>
      )}
      {/* Top-Left Mana Crystal */}
      <div
        className={`absolute -top-2 -left-2 z-20 rounded-full bg-gradient-to-br from-sky-300 via-blue-500 to-indigo-800 border-2 border-tavern-gold-bright flex items-center justify-center font-display font-extrabold text-white shadow-[0_3px_10px_rgba(14,165,233,0.65)] ${
          isLarge ? 'w-10 h-10 text-lg' : isSmall ? 'w-7 h-7 text-xs' : 'w-8 h-8 text-sm'
        }`}
      >
        {card.cost}
      </div>

      {/* Card Type / Art Window */}
      <div className="px-2 pt-2 pb-1 flex flex-col items-center">
        <div
          className={`relative w-full overflow-hidden border border-tavern-gold/70 shadow-inner ${
            card.type === 'SPELL' ? 'rounded-lg' : 'rounded-t-[44%] rounded-b-xl'
          } ${isLarge ? 'h-[118px]' : isSmall ? 'h-[62px]' : 'h-[78px]'}`}
        >
          <CardArtSvg art={card.art} className="w-full h-full" />
          {/* Type badge in art corner */}
          <div className="absolute bottom-1 right-1 z-20 flex items-center gap-0.5">
            {card.keywords.includes('TAUNT') && (
              <span
                title="Taunt / ยั่วยุ"
                className="w-4 h-4 rounded-full bg-slate-900/85 border border-slate-300/70 flex items-center justify-center text-slate-200"
              >
                <Shield className="w-2.5 h-2.5" />
              </span>
            )}
            {card.keywords.includes('CHARGE') && (
              <span
                title="Charge / พุ่งชน"
                className="w-4 h-4 rounded-full bg-amber-950/90 border border-amber-400/70 flex items-center justify-center text-amber-300"
              >
                <Zap className="w-2.5 h-2.5" />
              </span>
            )}
            {card.keywords.includes('BATTLECRY') && (
              <span
                title="Battlecry / คำรามศึก"
                className="w-4 h-4 rounded-full bg-indigo-950/90 border border-indigo-400/70 flex items-center justify-center text-indigo-300"
              >
                <Sparkles className="w-2.5 h-2.5" />
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Ribbon Name Banner */}
      <div className="relative mx-1.5 -mt-2 z-10 rounded-md bg-gradient-to-r from-[#3a2515] via-[#54361d] to-[#3a2515] border border-tavern-gold/80 px-1.5 py-0.5 text-center shadow-md">
        {isLegendary && (
          <span
            aria-hidden="true"
            className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-2.5 h-2.5 rotate-45 bg-gradient-to-br from-amber-200 via-amber-400 to-orange-600 border border-amber-100 shadow"
          />
        )}
        <div
          className={`font-bold text-tavern-parchment leading-tight truncate ${
            isLarge ? 'text-sm' : isSmall ? 'text-[10px]' : 'text-[11px]'
          }`}
        >
          {card.name}
        </div>
        {isLarge && (
          <div className="text-[10px] text-tavern-gold-bright/85 font-display tracking-wide truncate">
            {card.nameEn}
          </div>
        )}
      </div>

      {/* Parchment Description Box */}
      <div className="flex-1 mx-1.5 mt-1 mb-2.5 rounded-lg tavern-parchment border border-tavern-gold-dim/60 px-1.5 py-1 flex flex-col items-center justify-center text-center overflow-hidden">
        {isLarge && (
          <div className="flex flex-wrap items-center justify-center gap-1 mb-1">
            {isLegendary && (
              <span className="px-1.5 py-0.5 rounded text-[9px] font-bold border bg-amber-600/95 text-amber-50 border-amber-300 shadow-sm">
                ตำนาน / LEGENDARY
              </span>
            )}
            {card.type === 'SPELL' && (
              <span className="px-1.5 py-0.5 rounded text-[9px] font-bold border bg-purple-900/90 text-purple-100 border-purple-400/60">
                เวทมนตร์ / SPELL
              </span>
            )}
            {card.keywords.map((kw) => (
              <span
                key={kw}
                className={`px-1.5 py-0.5 rounded text-[9px] font-bold border ${KEYWORD_LABELS[kw].color}`}
              >
                {KEYWORD_LABELS[kw].en} / {KEYWORD_LABELS[kw].th}
              </span>
            ))}
          </div>
        )}
        <p
          className={`text-tavern-ink font-medium leading-snug line-clamp-3 ${
            isLarge ? 'text-xs line-clamp-5' : isSmall ? 'text-[9px]' : 'text-[10px]'
          }`}
        >
          {card.description}
        </p>
      </div>

      {/* Bottom Stats for Minions */}
      {isMinion && (
        <>
          <div
            className={`absolute -bottom-2 -left-2 z-20 rounded-full bg-gradient-to-br from-amber-500 to-amber-800 border-2 border-tavern-gold-bright flex items-center justify-center gap-0.5 font-display font-extrabold shadow-md ${
              isLarge ? 'w-10 h-10 text-base' : isSmall ? 'w-7 h-7 text-xs' : 'w-8 h-8 text-sm'
            } ${isAtkBuffed ? 'text-emerald-200' : 'text-white'}`}
          >
            {isLarge && <Sword className="w-3 h-3 opacity-85" />}
            <span>{displayAtk}</span>
          </div>
          <div
            className={`absolute -bottom-2 -right-2 z-20 rounded-full bg-gradient-to-br from-rose-600 to-red-900 border-2 border-tavern-gold-bright flex items-center justify-center gap-0.5 font-display font-extrabold shadow-md ${
              isLarge ? 'w-10 h-10 text-base' : isSmall ? 'w-7 h-7 text-xs' : 'w-8 h-8 text-sm'
            } ${
              isHpDamaged
                ? 'text-rose-200 ring-1 ring-red-400'
                : isHpBuffed
                ? 'text-emerald-300'
                : 'text-white'
            }`}
          >
            {isLarge && <Droplet className="w-3 h-3 opacity-85" />}
            <span>{displayHp}</span>
          </div>
        </>
      )}
    </div>
  );
};

export interface BoardMinionTokenProps {
  minion: MinionInstance;
  isPlayerMinion: boolean;
  isAttackable: boolean;
  isTargetable: boolean;
  isSelectedAttacker: boolean;
  isAttacking: boolean;
  attackTargetRef?: TargetRef | null;
  isTakingDamage: boolean;
  isBuffed: boolean;
  floatingIndicators: FloatingIndicator[];
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
  onPointerDown?: (e: React.PointerEvent<HTMLButtonElement>) => void;
  onHoverChange?: (hovering: boolean) => void;
}

export const BoardMinionToken: React.FC<BoardMinionTokenProps> = ({
  minion,
  isPlayerMinion,
  isAttackable,
  isTargetable,
  isSelectedAttacker,
  isAttacking,
  attackTargetRef,
  isTakingDamage,
  isBuffed,
  floatingIndicators,
  onClick,
  onPointerDown,
  onHoverChange,
}) => {
  const card = getCardDef(minion.cardId);
  const hasTaunt = minion.keywords.includes('TAUNT');
  const hasCharge = minion.keywords.includes('CHARGE');
  const isAtkBuffed = minion.attack > minion.baseAttack;
  const isHpDamaged = minion.health < minion.maxHealth;
  const isHpBuffed = !isHpDamaged && minion.health > minion.baseHealth;

  const attackVec = React.useMemo(
    () => isAttacking && attackTargetRef
      ? getAttackVector(minion.instanceId, attackTargetRef) ?? {dx:0,dy:isPlayerMinion ? -54 : 54}
      : null,
    [isAttacking, attackTargetRef, minion.instanceId, isPlayerMinion]
  );
  const attackPose = attackVec ? attackMotion(attackStyle(card.cardClass), attackVec) : null;
  const animateProps = attackPose
    ? {x:attackPose.x, y:attackPose.y, rotate:attackPose.rotate, scale:attackPose.scale, opacity:1, zIndex:50}
    : {
        scale: isSelectedAttacker ? 1.08 : 1,
        opacity: 1,
        rotate: 0,
        y: 0,
        x: isTakingDamage ? [0, -7, 7, -5, 5, 0] : 0,
        zIndex: isSelectedAttacker ? 30 : 1,
      };
  const attackTiming = attackPose
    ? {duration:ATTACK_TOTAL_MS / 1000, times:attackPose.times, ease:'easeInOut' as const}
    : undefined;

  return (
    <motion.div
      layout
      initial={{ scale: 0.45, opacity: 0, y: isPlayerMinion ? 20 : -20 }}
      animate={animateProps}
      exit={{ scale: 0.25, opacity: 0, transition: { duration: 0.2 } }}
      transition={{
        layout: { type: 'spring', stiffness: 360, damping: 28 },
        y: attackTiming ?? { type: 'spring', stiffness: 420, damping: 22 },
        x: attackTiming ?? { duration: 0.3 },
        scale: attackTiming ?? { duration: 0.18 },
        rotate: attackTiming ?? { duration: 0.18 },
      }}
      className="relative flex-shrink-0"
    >
      <button
        type="button"
        data-target-kind="MINION"
        data-target-id={minion.instanceId}
        onClick={onClick}
        onPointerDown={onPointerDown}
        onMouseEnter={() => onHoverChange?.(true)}
        onMouseLeave={() => onHoverChange?.(false)}
        aria-label={`${card.name} (${card.nameEn}) ATK ${minion.attack} HP ${minion.health}${
          hasTaunt ? ' ยั่วยุ' : ''
        }`}
        className={`group relative w-[86px] h-[108px] sm:w-[94px] sm:h-[116px] flex flex-col items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-tavern-gold-bright transition-transform ${
          isAttackable || isTargetable ? 'cursor-pointer hover:-translate-y-1' : 'cursor-default'
        }`}
      >
        {/* Taunt Shield Outer Frame */}
        {hasTaunt && (
          <div
            className="absolute inset-0 rounded-[46%] border-[3px] border-slate-300/90 bg-slate-800/40 shadow-[0_0_12px_rgba(203,213,225,0.45)] pointer-events-none"
            style={{
              clipPath: 'polygon(50% 0%, 96% 14%, 92% 74%, 50% 100%, 8% 74%, 4% 14%)',
            }}
          />
        )}

        {/* Main Oval Minion Portrait */}
        <div
          className={`relative w-[78px] h-[98px] sm:w-[84px] sm:h-[104px] rounded-[50%] overflow-hidden border-[3px] transition-all ${
            isTargetable
              ? 'border-red-400 targetable-glow'
              : isSelectedAttacker
              ? 'border-tavern-gold-bright ring-4 ring-tavern-gold-bright/70 shadow-[0_0_24px_rgba(244,207,117,0.9)]'
              : isAttackable
              ? 'border-emerald-400 playable-glow'
              : isBuffed
              ? 'border-amber-300 ring-4 ring-amber-400/75'
              : hasTaunt
              ? 'border-slate-300'
              : 'border-tavern-gold/85'
          } shadow-[0_8px_18px_rgba(0,0,0,0.85)]`}
        >
          <CardArtSvg art={card.art} className="w-full h-full" />

          {/* Minion Name Strip */}
          <div className="absolute inset-x-0 bottom-3 bg-black/75 backdrop-blur-[1px] px-1 py-0.5 text-center border-t border-tavern-gold/40">
            <span className="block text-[9px] font-semibold text-tavern-parchment truncate">
              {card.name}
            </span>
          </div>
        </div>

        {/* Charge Lightning Badge */}
        {hasCharge && !minion.summoningSickness && isAttackable && (
          <span
            title="พุ่งชน (Charge)"
            className="absolute -top-1 left-1 z-20 w-5 h-5 rounded-full bg-amber-900 border border-amber-300 flex items-center justify-center text-amber-300 shadow"
          >
            <Zap className="w-3 h-3" />
          </span>
        )}

        {/* Taunt Badge */}
        {hasTaunt && (
          <span
            title="ยั่วยุ (Taunt)"
            className="absolute -top-1.5 left-1/2 -translate-x-1/2 z-20 px-1.5 py-0.5 rounded-full bg-slate-800 border border-slate-300 flex items-center gap-0.5 text-[9px] font-bold text-slate-100 shadow"
          >
            <Shield className="w-2.5 h-2.5" />
          </span>
        )}

        {/* Summoning Sickness Zzz */}
        {minion.summoningSickness && (
          <motion.span
            animate={{ y: [0, -3, 0], opacity: [0.75, 1, 0.75] }}
            transition={{ repeat: Infinity, duration: 2 }}
            title="เพิ่งลงสนาม (รอเทิร์นถัดไป)"
            className="absolute top-1 right-0 z-20 px-1.5 py-0.5 rounded-full bg-indigo-950/90 border border-indigo-400/60 text-[9px] font-bold text-indigo-200 flex items-center gap-0.5 shadow"
          >
            <Moon className="w-2.5 h-2.5" />
            Zzz
          </motion.span>
        )}

        {/* Attack Stat (Bottom Left) */}
        <div
          className={`absolute bottom-0 left-0 z-20 w-7 h-7 rounded-full bg-gradient-to-br from-amber-500 to-amber-800 border-2 border-tavern-gold-bright flex items-center justify-center font-display font-extrabold text-xs shadow-lg ${
            isAtkBuffed ? 'text-emerald-200' : 'text-white'
          }`}
        >
          {minion.attack}
        </div>

        {/* Health Stat (Bottom Right) */}
        <div
          className={`absolute bottom-0 right-0 z-20 w-7 h-7 rounded-full bg-gradient-to-br from-rose-600 to-red-900 border-2 border-tavern-gold-bright flex items-center justify-center font-display font-extrabold text-xs shadow-lg ${
            isHpDamaged ? 'text-rose-200' : isHpBuffed ? 'text-emerald-300' : 'text-white'
          }`}
        >
          {minion.health}
        </div>
      </button>

      {/* Floating Damage / Heal Indicators */}
      <AnimatePresence>
        {floatingIndicators.map((ind) => (
          <motion.div
            key={ind.id}
            initial={{ opacity: 1, y: 0, scale: 0.7 }}
            animate={{ opacity: 0, y: -36, scale: 1.25 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.75, ease: 'easeOut' }}
            className={`pointer-events-none absolute left-1/2 top-1/3 -translate-x-1/2 z-40 px-2 py-0.5 rounded-full font-display font-extrabold text-base shadow-lg border ${
              ind.kind === 'damage'
                ? 'bg-red-700/95 text-white border-red-300'
                : 'bg-emerald-700/95 text-white border-emerald-300'
            }`}
          >
            {ind.kind === 'damage' ? `-${ind.amount}` : `+${ind.amount}`}
          </motion.div>
        ))}
      </AnimatePresence>
    </motion.div>
  );
};
