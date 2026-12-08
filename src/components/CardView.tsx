import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Wind,
  Crosshair,
  ChevronsUp,
  Zap,
  Eye,
  Heart,
  Skull,
  Flame,
  Sparkles,
  Moon,
  Crown,
  RotateCw,
} from 'lucide-react';
import type {
  CardColor,
  CardDefinition,
  CardType,
  Keyword,
  MinionInstance,
  TargetRef,
} from '@/engine/types';
import type { FloatingIndicator } from '@/store/useGameStore';
import { getCardDef } from '@/engine/index';
import { getAttackVector } from '@/vfx';
import { CardArtSvg } from './CardArtSvg';

const COLOR_FRAME: Record<
  CardColor,
  { border: string; bg: string; gem: string }
> = {
  WHITE: {
    border: 'border-amber-200/85',
    bg: 'linear-gradient(160deg, #47391e 0%, #2c2212 60%, #1a140a 100%)',
    gem: 'from-amber-100 via-amber-300 to-amber-600 text-amber-950',
  },
  BLUE: {
    border: 'border-sky-400/85',
    bg: 'linear-gradient(160deg, #132c4a 0%, #0d1d33 60%, #071120 100%)',
    gem: 'from-sky-300 via-blue-500 to-indigo-800 text-white',
  },
  BLACK: {
    border: 'border-purple-400/80',
    bg: 'linear-gradient(160deg, #2b1838 0%, #1a0f24 60%, #100816 100%)',
    gem: 'from-purple-300 via-purple-600 to-slate-950 text-white',
  },
  RED: {
    border: 'border-red-400/85',
    bg: 'linear-gradient(160deg, #431714 0%, #2b0e0c 60%, #190706 100%)',
    gem: 'from-orange-300 via-red-600 to-rose-950 text-white',
  },
  GREEN: {
    border: 'border-emerald-400/85',
    bg: 'linear-gradient(160deg, #133522 0%, #0c2216 60%, #06140c 100%)',
    gem: 'from-emerald-300 via-green-600 to-emerald-950 text-white',
  },
  COLORLESS: {
    border: 'border-stone-400/80',
    bg: 'linear-gradient(160deg, #322c26 0%, #211d18 60%, #14110e 100%)',
    gem: 'from-stone-300 via-stone-500 to-stone-800 text-white',
  },
};

const TYPE_BADGE: Record<CardType, { label: string; style: string }> = {
  CREATURE: {
    label: 'Creature',
    style: 'bg-amber-950/90 text-amber-200 border-amber-500/50',
  },
  INSTANT: {
    label: 'Instant ⚡',
    style: 'bg-sky-950/90 text-sky-200 border-sky-400/60',
  },
  SORCERY: {
    label: 'Sorcery',
    style: 'bg-purple-950/90 text-purple-200 border-purple-400/55',
  },
};

const KEYWORD_META: Record<
  Keyword,
  { th: string; en: string; badgeClass: string; icon: React.ReactNode }
> = {
  FLYING: {
    th: 'บิน',
    en: 'Flying',
    badgeClass: 'bg-sky-900/90 text-sky-100 border-sky-400/70',
    icon: <Wind className="w-2.5 h-2.5" />,
  },
  REACH: {
    th: 'สอยอากาศ',
    en: 'Reach',
    badgeClass: 'bg-emerald-900/90 text-emerald-100 border-emerald-400/70',
    icon: <Crosshair className="w-2.5 h-2.5" />,
  },
  TRAMPLE: {
    th: 'เหยียบย่ำ',
    en: 'Trample',
    badgeClass: 'bg-green-900/90 text-lime-200 border-lime-400/70',
    icon: <ChevronsUp className="w-2.5 h-2.5" />,
  },
  FIRST_STRIKE: {
    th: 'จู่โจมก่อน',
    en: 'First Strike',
    badgeClass: 'bg-amber-900/90 text-amber-200 border-amber-400/70',
    icon: <Zap className="w-2.5 h-2.5" />,
  },
  VIGILANCE: {
    th: 'เฝ้าระวัง',
    en: 'Vigilance',
    badgeClass: 'bg-yellow-900/90 text-yellow-100 border-yellow-300/70',
    icon: <Eye className="w-2.5 h-2.5" />,
  },
  LIFELINK: {
    th: 'ดูดเลือด',
    en: 'Lifelink',
    badgeClass: 'bg-rose-900/90 text-rose-100 border-rose-400/70',
    icon: <Heart className="w-2.5 h-2.5" />,
  },
  DEATHTOUCH: {
    th: 'พิษสังหาร',
    en: 'Deathtouch',
    badgeClass: 'bg-purple-950/90 text-purple-200 border-purple-400/70',
    icon: <Skull className="w-2.5 h-2.5" />,
  },
  HASTE: {
    th: 'ฉับพลัน',
    en: 'Haste',
    badgeClass: 'bg-red-900/90 text-orange-200 border-orange-400/70',
    icon: <Flame className="w-2.5 h-2.5" />,
  },
  CHARGE: {
    th: 'ฉับพลัน',
    en: 'Haste',
    badgeClass: 'bg-red-900/90 text-orange-200 border-orange-400/70',
    icon: <Flame className="w-2.5 h-2.5" />,
  },
  ETB: {
    th: 'เข้าสนาม',
    en: 'ETB',
    badgeClass: 'bg-indigo-900/90 text-indigo-100 border-indigo-400/70',
    icon: <Sparkles className="w-2.5 h-2.5" />,
  },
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

  const isCreature = card.type === 'CREATURE';
  const baseAtk = card.attack ?? 0;
  const baseHp = card.health ?? 0;
  const displayAtk = attackOverride ?? baseAtk;
  const displayHp = healthOverride ?? baseHp;
  const displayMaxHp = maxHealthOverride ?? baseHp;

  const isBuffed = isCreature && (displayAtk > baseAtk || displayHp > baseHp);
  const isDamaged = isCreature && displayHp < displayMaxHp;

  const isLarge = size === 'lg';
  const isSmall = size === 'xs' || size === 'sm';
  const isLegendary = card.rarity === 'LEGENDARY';
  const palette = COLOR_FRAME[card.color] ?? COLOR_FRAME.COLORLESS;
  const typeBadge = TYPE_BADGE[card.type];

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
          : `${palette.border} shadow-tavern-card`
      } ${dimmed ? 'opacity-65' : ''} ${className}`}
      style={{ background: palette.bg }}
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
        className={`absolute -top-2 -left-2 z-20 rounded-full bg-gradient-to-br ${palette.gem} border-2 border-tavern-gold-bright flex items-center justify-center font-display font-extrabold shadow-[0_3px_10px_rgba(0,0,0,0.65)] ${
          isLarge ? 'w-10 h-10 text-lg' : isSmall ? 'w-7 h-7 text-xs' : 'w-8 h-8 text-sm'
        }`}
      >
        {card.cost}
      </div>

      {/* Card Type / Art Window */}
      <div className="px-2 pt-2 pb-1 flex flex-col items-center">
        <div
          className={`relative w-full overflow-hidden border border-tavern-gold/70 shadow-inner ${
            isCreature ? 'rounded-t-[44%] rounded-b-xl' : 'rounded-lg'
          } ${isLarge ? 'h-[116px]' : isSmall ? 'h-[60px]' : 'h-[76px]'}`}
        >
          <CardArtSvg art={card.art} className="w-full h-full" />

          {/* Keyword mini-icons inside bottom-right of art */}
          {card.keywords.length > 0 && (
            <div className="absolute bottom-1 right-1 z-20 flex items-center gap-0.5">
              {card.keywords.slice(0, 3).map((kw) => (
                <span
                  key={kw}
                  title={`${KEYWORD_META[kw].en} / ${KEYWORD_META[kw].th}`}
                  className={`w-4 h-4 rounded-full border flex items-center justify-center ${KEYWORD_META[kw].badgeClass}`}
                >
                  {KEYWORD_META[kw].icon}
                </span>
              ))}
            </div>
          )}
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
        <div className="flex flex-wrap items-center justify-center gap-0.5 mb-0.5">
          {isLarge && isLegendary && (
            <span className="px-1.5 py-0.5 rounded text-[9px] font-bold border bg-amber-600/95 text-amber-50 border-amber-300 shadow-sm">
              ตำนาน / LEGENDARY
            </span>
          )}
          <span
            className={`px-1 py-0 rounded font-bold border ${typeBadge.style} ${
              isLarge ? 'text-[9px]' : 'text-[8px]'
            }`}
          >
            {typeBadge.label}
          </span>
          {isLarge &&
            card.keywords.map((kw) => (
              <span
                key={kw}
                className={`px-1 py-0 rounded text-[9px] font-bold border flex items-center gap-0.5 ${KEYWORD_META[kw].badgeClass}`}
              >
                {KEYWORD_META[kw].icon}
                <span>{KEYWORD_META[kw].en}</span>
              </span>
            ))}
        </div>
        <p
          className={`text-tavern-ink font-medium leading-snug ${
            isLarge ? 'text-xs line-clamp-4' : isSmall ? 'text-[9px] line-clamp-3' : 'text-[10px] line-clamp-3'
          }`}
        >
          {card.description}
        </p>
      </div>

      {/* Bottom-Right MTG Power / Toughness Badge */}
      {isCreature && (
        <div
          className={`absolute -bottom-2 -right-1.5 z-20 rounded-lg border-2 border-tavern-gold-bright px-2 py-0.5 font-display font-extrabold shadow-lg tabular-nums ${
            isLarge ? 'text-base' : isSmall ? 'text-xs' : 'text-sm'
          } ${
            isDamaged
              ? 'bg-gradient-to-br from-rose-700 to-red-950 text-rose-200'
              : isBuffed
              ? 'bg-gradient-to-br from-emerald-700 to-emerald-950 text-emerald-200'
              : 'bg-gradient-to-br from-stone-800 to-stone-950 text-amber-100'
          }`}
        >
          {displayAtk}/{displayHp}
        </div>
      )}
    </div>
  );
};

export interface BoardMinionTokenProps {
  minion: MinionInstance;
  isPlayerMinion: boolean;
  isAttackable: boolean;
  isBlockable?: boolean;
  isDeclaredAttacker?: boolean;
  isAssignedBlocker?: boolean;
  isTargetable: boolean;
  isSelectedAttacker?: boolean;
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
  isBlockable = false,
  isDeclaredAttacker = false,
  isAssignedBlocker = false,
  isTargetable,
  isSelectedAttacker = false,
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
  const effectiveKeywords = Array.from(
    new Set<Keyword>([...minion.keywords, ...minion.tempKeywords]),
  );
  const hasHaste =
    effectiveKeywords.includes('HASTE') || effectiveKeywords.includes('CHARGE');
  const showZzz = minion.summoningSickness && !hasHaste;
  const isStatBuffed =
    minion.attack > minion.baseAttack || minion.health > minion.baseHealth;
  const isHpDamaged = minion.health < minion.maxHealth;

  const attackVec =
    isAttacking && attackTargetRef
      ? getAttackVector(minion.instanceId, attackTargetRef)
      : null;

  const baseRotate = minion.tapped ? 12 : 0;
  const baseOpacity = minion.tapped ? 0.85 : 1;

  const animateProps = isAttacking
    ? attackVec
      ? {
          scale: [1, 0.95, 1.15, 1],
          opacity: baseOpacity,
          rotate: baseRotate,
          x: [0, -attackVec.dx * 0.1, attackVec.dx * 0.78, 0],
          y: [0, -attackVec.dy * 0.1, attackVec.dy * 0.78, 0],
          zIndex: 50,
        }
      : {
          scale: 1.08,
          opacity: baseOpacity,
          rotate: baseRotate,
          y: isPlayerMinion ? -44 : 44,
          x: 0,
          zIndex: 50,
        }
    : {
        scale: isSelectedAttacker || isDeclaredAttacker ? 1.06 : 1,
        opacity: baseOpacity,
        rotate: baseRotate,
        y: isDeclaredAttacker ? (isPlayerMinion ? -8 : 8) : 0,
        x: isTakingDamage ? [0, -7, 7, -5, 5, 0] : 0,
        zIndex: isSelectedAttacker || isDeclaredAttacker ? 30 : 1,
      };

  return (
    <motion.div
      layout
      initial={{ scale: 0.45, opacity: 0, y: isPlayerMinion ? 20 : -20 }}
      animate={animateProps}
      exit={{ scale: 0.25, opacity: 0, transition: { duration: 0.2 } }}
      transition={{
        layout: { type: 'spring', stiffness: 360, damping: 28 },
        rotate: { type: 'spring', stiffness: 300, damping: 22 },
        y:
          isAttacking && attackVec
            ? { duration: 0.36, ease: 'easeInOut' }
            : { type: 'spring', stiffness: 420, damping: 22 },
        x:
          isAttacking && attackVec
            ? { duration: 0.36, ease: 'easeInOut' }
            : { duration: 0.3 },
        scale:
          isAttacking && attackVec
            ? { duration: 0.36, ease: 'easeInOut' }
            : { duration: 0.18 },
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
        aria-label={`${card.name} (${card.nameEn}) ${minion.attack}/${minion.health}${
          minion.tapped ? ' แท็ป' : ''
        }`}
        className={`group relative w-[86px] h-[108px] sm:w-[94px] sm:h-[116px] flex flex-col items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-tavern-gold-bright transition-transform ${
          isAttackable || isBlockable || isTargetable || isAssignedBlocker
            ? 'cursor-pointer hover:-translate-y-1'
            : 'cursor-default'
        }`}
      >
        {/* Main Oval Creature Portrait */}
        <div
          className={`relative w-[78px] h-[98px] sm:w-[84px] sm:h-[104px] rounded-[50%] overflow-hidden border-[3px] transition-all ${
            isTargetable
              ? 'border-red-400 targetable-glow'
              : isDeclaredAttacker
              ? 'border-rose-400 ring-4 ring-rose-500/75 shadow-[0_0_22px_rgba(244,63,94,0.85)]'
              : isAssignedBlocker
              ? 'border-sky-300 ring-4 ring-sky-400/80 shadow-[0_0_22px_rgba(56,189,248,0.85)]'
              : isSelectedAttacker
              ? 'border-tavern-gold-bright ring-4 ring-tavern-gold-bright/70 shadow-[0_0_24px_rgba(244,207,117,0.9)]'
              : isAttackable
              ? 'border-emerald-400 playable-glow'
              : isBlockable
              ? 'border-sky-400 shadow-[0_0_16px_rgba(56,189,248,0.75)]'
              : isBuffed
              ? 'border-amber-300 ring-4 ring-amber-400/75'
              : card.rarity === 'LEGENDARY'
              ? 'border-amber-300 shadow-[0_0_14px_rgba(251,191,36,0.55)]'
              : 'border-tavern-gold/85'
          } shadow-[0_8px_18px_rgba(0,0,0,0.85)]`}
        >
          <CardArtSvg art={card.art} className="w-full h-full" />

          {/* Keyword mini badges inside top of token */}
          {effectiveKeywords.length > 0 && (
            <div className="absolute top-2 left-1/2 -translate-x-1/2 z-20 flex items-center gap-0.5">
              {effectiveKeywords.slice(0, 3).map((kw) => (
                <span
                  key={kw}
                  title={`${KEYWORD_META[kw].en} (${KEYWORD_META[kw].th})`}
                  className={`w-4 h-4 rounded-full border flex items-center justify-center shadow ${KEYWORD_META[kw].badgeClass}`}
                >
                  {KEYWORD_META[kw].icon}
                </span>
              ))}
            </div>
          )}

          {/* Creature Name Strip */}
          <div className="absolute inset-x-0 bottom-3 bg-black/75 backdrop-blur-[1px] px-1 py-0.5 text-center border-t border-tavern-gold/40">
            <span className="block text-[9px] font-semibold text-tavern-parchment truncate">
              {card.name}
            </span>
          </div>
        </div>

        {/* Tapped Badge */}
        {minion.tapped && (
          <span
            title="แท็ปแล้ว (Tapped)"
            className="absolute -top-1 left-0 z-20 w-5 h-5 rounded-full bg-stone-900/95 border border-stone-400 flex items-center justify-center text-stone-200 shadow"
          >
            <RotateCw className="w-3 h-3" />
          </span>
        )}

        {/* Summoning Sickness Zzz */}
        {showZzz && (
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

        {/* Bottom-Right Power / Toughness Pill */}
        <div
          className={`absolute bottom-0 right-0 z-20 rounded-lg border-2 border-tavern-gold-bright px-2 py-0.5 font-display font-extrabold text-xs shadow-lg tabular-nums ${
            isHpDamaged
              ? 'bg-gradient-to-br from-rose-700 to-red-950 text-rose-200'
              : isStatBuffed
              ? 'bg-gradient-to-br from-emerald-700 to-emerald-950 text-emerald-200'
              : 'bg-gradient-to-br from-stone-800 to-stone-950 text-amber-100'
          }`}
        >
          {minion.attack}/{minion.health}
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
