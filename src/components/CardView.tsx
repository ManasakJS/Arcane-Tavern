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
  Sun,
  Crown,
  RotateCw,
  Shield,
  Droplet,
  AlertTriangle,
  Compass,
  Gem,
} from 'lucide-react';
import type {
  CardColor,
  CardDefinition,
  CardType,
  GameState,
  Keyword,
  ManaColor,
  ManaCost,
  MinionInstance,
  StatusEffects,
  TargetRef,
} from '@/engine/types';
import type { FloatingIndicator } from '@/store/useGameStore';
import { findCardDef, getEffectiveCreatureStats, MANA_COLOR_ORDER } from '@/engine/index';
import { HIDDEN_CARD_ID } from '@/net/onlineClient';
import { useViewportMode } from '@/hooks/useViewportMode';
import { getAttackVector, type Point } from '@/vfx';
import { getCreatureStrikeMotion, COLOR_CONTACT_MS } from '@/vfx/colorCombat';
import { CardArtSvg } from './CardArtSvg';

const COLOR_HEX: Record<ManaColor, string> = {
  WHITE: '#f5e6b3',
  BLUE: '#38bdf8',
  BLACK: '#a855f7',
  RED: '#ef4444',
  GREEN: '#22c55e',
};

const COLOR_FRAME: Record<
  CardColor,
  { border: string; bevel: string; bg: string; gem: string; pipBg: string }
> = {
  WHITE: {
    border: 'border-amber-200/90',
    bevel: 'linear-gradient(135deg, #fef3c7 0%, #ca8a04 48%, #78350f 100%)',
    bg: 'linear-gradient(160deg, #47391e 0%, #2c2212 60%, #1a140a 100%)',
    gem: 'from-amber-100 via-amber-300 to-amber-600 text-amber-950',
    pipBg: 'bg-amber-200 text-amber-950 border-amber-50',
  },
  BLUE: {
    border: 'border-sky-400/90',
    bevel: 'linear-gradient(135deg, #bae6fd 0%, #0284c7 48%, #1e3a8a 100%)',
    bg: 'linear-gradient(160deg, #132c4a 0%, #0d1d33 60%, #071120 100%)',
    gem: 'from-sky-300 via-blue-500 to-indigo-800 text-white',
    pipBg: 'bg-sky-500 text-white border-sky-200',
  },
  BLACK: {
    border: 'border-purple-400/85',
    bevel: 'linear-gradient(135deg, #e9d5ff 0%, #7e22ce 48%, #2e1065 100%)',
    bg: 'linear-gradient(160deg, #2b1838 0%, #1a0f24 60%, #100816 100%)',
    gem: 'from-purple-300 via-purple-600 to-slate-950 text-white',
    pipBg: 'bg-purple-700 text-purple-50 border-purple-300',
  },
  RED: {
    border: 'border-red-400/90',
    bevel: 'linear-gradient(135deg, #fecaca 0%, #dc2626 48%, #7f1d1d 100%)',
    bg: 'linear-gradient(160deg, #431714 0%, #2b0e0c 60%, #190706 100%)',
    gem: 'from-orange-300 via-red-600 to-rose-950 text-white',
    pipBg: 'bg-red-600 text-white border-red-200',
  },
  GREEN: {
    border: 'border-emerald-400/90',
    bevel: 'linear-gradient(135deg, #bbf7d0 0%, #16a34a 48%, #14532d 100%)',
    bg: 'linear-gradient(160deg, #133522 0%, #0c2216 60%, #06140c 100%)',
    gem: 'from-emerald-300 via-green-600 to-emerald-950 text-white',
    pipBg: 'bg-emerald-600 text-white border-emerald-200',
  },
  COLORLESS: {
    border: 'border-stone-400/85',
    bevel: 'linear-gradient(135deg, #e7e5e4 0%, #78716c 48%, #292524 100%)',
    bg: 'linear-gradient(160deg, #322c26 0%, #211d18 60%, #14110e 100%)',
    gem: 'from-stone-300 via-stone-500 to-stone-800 text-white',
    pipBg: 'bg-stone-600 text-stone-100 border-stone-300',
  },
  MULTI: {
    border: 'border-amber-300',
    bevel: 'linear-gradient(135deg, #fef08a 0%, #d97706 50%, #fde047 100%)',
    bg: 'linear-gradient(155deg, #3b2a14 0%, #1f1b24 55%, #121017 100%)',
    gem: 'from-amber-200 via-yellow-400 to-amber-700 text-amber-950',
    pipBg: 'bg-amber-400 text-amber-950 border-amber-100',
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
  RELIC: {
    label: 'Relic ✦',
    style: 'bg-teal-950/90 text-teal-200 border-teal-400/60',
  },
};

const KEYWORD_META: Record<
  Keyword,
  { th: string; en: string; badgeClass: string; icon: React.ReactNode }
> = {
  FLYING: {
    th: 'บิน',
    en: 'Flying',
    badgeClass: 'bg-sky-900/95 text-sky-100 border-sky-400/80',
    icon: <Wind className="w-2.5 h-2.5" />,
  },
  REACH: {
    th: 'สอยอากาศ',
    en: 'Reach',
    badgeClass: 'bg-emerald-900/95 text-emerald-100 border-emerald-400/80',
    icon: <Crosshair className="w-2.5 h-2.5" />,
  },
  TRAMPLE: {
    th: 'เหยียบย่ำ',
    en: 'Trample',
    badgeClass: 'bg-green-900/95 text-lime-200 border-lime-400/80',
    icon: <ChevronsUp className="w-2.5 h-2.5" />,
  },
  FIRST_STRIKE: {
    th: 'จู่โจมก่อน',
    en: 'First Strike',
    badgeClass: 'bg-amber-900/95 text-amber-200 border-amber-400/80',
    icon: <Zap className="w-2.5 h-2.5" />,
  },
  VIGILANCE: {
    th: 'เฝ้าระวัง',
    en: 'Vigilance',
    badgeClass: 'bg-yellow-900/95 text-yellow-100 border-yellow-300/80',
    icon: <Eye className="w-2.5 h-2.5" />,
  },
  LIFELINK: {
    th: 'ดูดเลือด',
    en: 'Lifelink',
    badgeClass: 'bg-rose-900/95 text-rose-100 border-rose-400/80',
    icon: <Heart className="w-2.5 h-2.5" />,
  },
  DEATHTOUCH: {
    th: 'พิษสังหาร',
    en: 'Deathtouch',
    badgeClass: 'bg-purple-950/95 text-purple-200 border-purple-400/80',
    icon: <Skull className="w-2.5 h-2.5" />,
  },
  HASTE: {
    th: 'ฉับพลัน',
    en: 'Haste',
    badgeClass: 'bg-red-900/95 text-orange-200 border-orange-400/80',
    icon: <Flame className="w-2.5 h-2.5" />,
  },
  CHARGE: {
    th: 'ฉับพลัน',
    en: 'Haste',
    badgeClass: 'bg-red-900/95 text-orange-200 border-orange-400/80',
    icon: <Flame className="w-2.5 h-2.5" />,
  },
  ETB: {
    th: 'เข้าสนาม',
    en: 'ETB',
    badgeClass: 'bg-indigo-900/95 text-indigo-100 border-indigo-400/80',
    icon: <Sparkles className="w-2.5 h-2.5" />,
  },
};

const MANA_PIP_SHORT: Record<ManaColor, { letter: string; cls: string; label: string }> = {
  WHITE: {
    letter: 'W',
    cls: 'bg-gradient-to-br from-amber-100 to-amber-400 text-amber-950 border-amber-50',
    label: 'White',
  },
  BLUE: {
    letter: 'U',
    cls: 'bg-gradient-to-br from-sky-300 to-blue-600 text-white border-sky-100',
    label: 'Blue',
  },
  BLACK: {
    letter: 'B',
    cls: 'bg-gradient-to-br from-purple-400 to-purple-950 text-purple-50 border-purple-200',
    label: 'Black',
  },
  RED: {
    letter: 'R',
    cls: 'bg-gradient-to-br from-orange-400 to-red-700 text-white border-red-200',
    label: 'Red',
  },
  GREEN: {
    letter: 'G',
    cls: 'bg-gradient-to-br from-emerald-300 to-green-700 text-white border-emerald-100',
    label: 'Green',
  },
};

function resolveDualMetallicGradient(colors: readonly ManaColor[], fallback: string): string {
  if (colors.length >= 2) {
    const c1 = COLOR_HEX[colors[0]];
    const c2 = COLOR_HEX[colors[1]];
    return `linear-gradient(125deg, ${c1} 0%, #f5d061 50%, ${c2} 100%)`;
  }
  return fallback;
}

function resolveCardBodyBackground(card: CardDefinition): string {
  if (card.color === 'MULTI' && card.colors.length >= 2) {
    return 'linear-gradient(160deg, #3c2e16 0%, #241b2e 52%, #110f17 100%)';
  }
  return (COLOR_FRAME[card.color] ?? COLOR_FRAME.COLORLESS).bg;
}

export const ManaCostPips: React.FC<{
  manaCost: ManaCost;
  size?: 'xs' | 'sm' | 'md';
}> = ({ manaCost, size = 'sm' }) => {
  const pipDim =
    size === 'md'
      ? 'w-5 h-5 text-[11px]'
      : size === 'xs'
      ? 'w-3.5 h-3.5 text-[8px]'
      : 'w-4 h-4 text-[9px]';

  const coloredPips: ManaColor[] = [];
  for (const color of MANA_COLOR_ORDER) {
    const count = manaCost.colored[color] ?? 0;
    for (let i = 0; i < count; i++) {
      coloredPips.push(color);
    }
  }

  const showZero =
    !manaCost.hasX && manaCost.generic === 0 && coloredPips.length === 0;

  return (
    <div className="inline-flex items-center gap-0.5 flex-wrap justify-end">
      {manaCost.hasX && (
        <span
          title="X มานา (เลือกจำนวนได้)"
          className={`${pipDim} rounded-full border border-cyan-200 bg-gradient-to-br from-cyan-300 via-sky-500 to-indigo-700 text-slate-950 font-display font-black flex items-center justify-center shadow`}
        >
          X
        </span>
      )}
      {(manaCost.generic > 0 || showZero) && (
        <span
          title={`Generic Mana: ${manaCost.generic}`}
          className={`${pipDim} rounded-full border border-stone-200 bg-gradient-to-br from-stone-400 to-stone-700 text-white font-display font-extrabold flex items-center justify-center shadow tabular-nums`}
        >
          {manaCost.generic}
        </span>
      )}
      {coloredPips.map((color, idx) => {
        const meta = MANA_PIP_SHORT[color];
        return (
          <span
            key={`${color}-${idx}`}
            title={meta.label}
            className={`${pipDim} rounded-full border font-display font-black flex items-center justify-center shadow ${meta.cls}`}
          >
            {meta.letter}
          </span>
        );
      })}
    </div>
  );
};

export interface CardViewProps {
  card?: CardDefinition;
  cardId?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  attackOverride?: number;
  healthOverride?: number;
  maxHealthOverride?: number;
  armorOverride?: number;
  statusesOverride?: StatusEffects;
  effectiveKeywordsOverride?: Keyword[];
  playable?: boolean;
  selected?: boolean;
  dimmed?: boolean;
  className?: string;
  onClick?: () => void;
}

const SIZE_CLASSES: Record<NonNullable<CardViewProps['size']>, string> = {
  xs: 'w-[104px] h-[148px]',
  sm: 'w-[126px] h-[180px]',
  md: 'w-[148px] h-[212px]',
  lg: 'w-[224px] h-[324px]',
};

export const CardView: React.FC<CardViewProps> = ({
  card: cardProp,
  cardId,
  size = 'md',
  attackOverride,
  healthOverride,
  maxHealthOverride,
  armorOverride,
  statusesOverride,
  effectiveKeywordsOverride,
  playable = false,
  selected = false,
  dimmed = false,
  className = '',
  onClick,
}) => {
  if (!cardProp && cardId === HIDDEN_CARD_ID) {
    return (
      <div
        onClick={onClick}
        aria-label="การ์ดคว่ำหน้า"
        className={`relative rounded-xl p-[2px] select-none flex flex-col ${SIZE_CLASSES[size]} shadow-tavern-card border border-tavern-gold/70 bg-gradient-to-br from-[#4f1b24] via-[#2c1218] to-[#190a0d] ${className}`}
      >
        <div className="w-full h-full rounded-[9px] border border-tavern-gold/40 bg-tavern-gold/10 flex items-center justify-center">
          <div className="w-1/2 h-1/2 rounded-full border border-tavern-gold/45 bg-black/30" />
        </div>
      </div>
    );
  }

  const card = cardProp ?? (cardId ? findCardDef(cardId) : undefined);
  if (!card) return null;

  const isCreature = card.type === 'CREATURE';
  const isRelic = card.type === 'RELIC';
  const baseAtk = card.attack ?? 0;
  const baseHp = card.health ?? 0;
  const displayAtk = attackOverride ?? baseAtk;
  const displayHp = healthOverride ?? baseHp;
  const displayMaxHp = maxHealthOverride ?? baseHp;
  const displayArmor = armorOverride ?? card.baseArmor ?? 0;
  const displayKeywords = effectiveKeywordsOverride ?? card.keywords;

  const isBuffed = isCreature && (displayAtk > baseAtk || displayHp > baseHp);
  const isDamaged = isCreature && displayHp < displayMaxHp;

  const isLarge = size === 'lg';
  const isSmall = size === 'xs' || size === 'sm';
  const isLegendary = card.rarity === 'LEGENDARY';
  const isToken = !card.collectible && card.id !== 'the_coin';
  const palette = COLOR_FRAME[card.color] ?? COLOR_FRAME.COLORLESS;
  const typeBadge = TYPE_BADGE[card.type];
  const metallicBorder =
    card.color === 'MULTI'
      ? resolveDualMetallicGradient(card.colors, palette.bevel)
      : palette.bevel;

  const hasStatuses =
    statusesOverride &&
    (statusesOverride.poison > 0 ||
      statusesOverride.bleeding > 0 ||
      statusesOverride.laceration > 0);

  return (
    <div
      onClick={onClick}
      className={`relative rounded-xl p-[2px] select-none flex flex-col overflow-visible transition-all duration-150 ${
        SIZE_CLASSES[size]
      } ${
        selected
          ? 'ring-2 ring-cyan-300 shadow-[0_0_26px_rgba(34,211,238,0.85),0_0_14px_rgba(244,207,117,0.75)]'
          : playable
          ? 'ring-2 ring-cyan-300/90 shadow-[0_0_22px_rgba(34,211,238,0.68),0_0_12px_rgba(251,191,36,0.5)]'
          : isLegendary
          ? 'shadow-[0_0_22px_rgba(251,191,36,0.6)]'
          : 'shadow-tavern-card'
      } ${dimmed ? 'opacity-60 saturate-75' : ''} ${className}`}
      style={{
        background: isToken
          ? 'linear-gradient(135deg, #f8fafc 0%, #fbbf24 50%, #f8fafc 100%)'
          : metallicBorder,
      }}
    >
      {/* Inner Card Surface */}
      <div
        className="relative w-full h-full rounded-[10px] flex flex-col overflow-visible"
        style={{ background: resolveCardBodyBackground(card) }}
      >
        {/* Legendary Ornate Golden Crown Crest */}
        {isLegendary && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-2.5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-gradient-to-r from-amber-600 via-yellow-300 to-amber-600 border border-amber-100 shadow-[0_2px_10px_rgba(251,191,36,0.85)]"
          >
            <Crown className={`${isLarge ? 'w-3.5 h-3.5' : 'w-2.5 h-2.5'} text-amber-950`} />
          </div>
        )}

        {/* Top Header Bar: Card Name (left) & MTGA Multi-Color Mana Pips (right) */}
        <div className="px-1.5 pt-1.5 pb-1 flex items-center justify-between gap-1">
          <div className="min-w-0 flex-1 rounded bg-black/45 border border-white/10 px-1.5 py-0.5">
            <div
              className={`font-bold text-tavern-parchment leading-tight truncate ${
                isLarge ? 'text-xs' : isSmall ? 'text-[9px]' : 'text-[10px]'
              }`}
            >
              {card.name}
            </div>
            {isLarge && (
              <div className="text-[9px] text-tavern-gold-bright/80 font-display tracking-wide truncate">
                {card.nameEn}
              </div>
            )}
          </div>
          <div className="flex-shrink-0">
            <ManaCostPips manaCost={card.manaCost} size={isLarge ? 'md' : isSmall ? 'xs' : 'sm'} />
          </div>
        </div>

        {/* Full-Art Illustration Window */}
        <div className="px-1.5 pb-1 flex flex-col items-center">
          <div
            className={`relative w-full overflow-hidden border border-tavern-gold/75 shadow-inner ${
              isCreature
                ? isToken
                  ? 'rounded-t-[48%] rounded-b-md'
                  : 'rounded-t-[36%] rounded-b-md'
                : isRelic
                ? 'rounded-xl border-teal-300/70'
                : 'rounded-md'
            } ${isLarge ? 'h-[112px]' : isSmall ? 'h-[58px]' : 'h-[72px]'}`}
          >
            <CardArtSvg art={card.art} cardId={card.id} className="w-full h-full" />

            {/* Bottom-left Daybreak / Nightfall / Position tags */}
            <div className="absolute bottom-1 left-1 z-20 flex flex-col gap-0.5">
              {card.dayBonus && (
                <span
                  title={card.dayBonus.description}
                  className="px-1 py-0.5 rounded bg-amber-950/85 border border-amber-300/70 text-[8px] font-bold text-amber-200 flex items-center gap-0.5 shadow"
                >
                  <Sun className="w-2.5 h-2.5 text-amber-300" />
                  {isLarge && <span>Day</span>}
                </span>
              )}
              {card.nightBonus && (
                <span
                  title={card.nightBonus.description}
                  className="px-1 py-0.5 rounded bg-indigo-950/85 border border-indigo-300/70 text-[8px] font-bold text-indigo-200 flex items-center gap-0.5 shadow"
                >
                  <Moon className="w-2.5 h-2.5 text-indigo-300" />
                  {isLarge && <span>Night</span>}
                </span>
              )}
              {card.positionRule && (
                <span
                  title={card.positionRule.description}
                  className="px-1 py-0.5 rounded bg-cyan-950/85 border border-cyan-300/70 text-[8px] font-bold text-cyan-200 flex items-center gap-0.5 shadow"
                >
                  <Compass className="w-2.5 h-2.5 text-cyan-300" />
                  {isLarge && (
                    <span>
                      {card.positionRule.kind === 'FLANK'
                        ? 'Flank'
                        : card.positionRule.kind === 'CENTER'
                        ? 'Center'
                        : 'Adjacent'}
                    </span>
                  )}
                </span>
              )}
            </div>

            {/* Bottom-right keyword icons inside art */}
            {displayKeywords.length > 0 && (
              <div className="absolute bottom-1 right-1 z-20 flex items-center gap-0.5 flex-wrap justify-end max-w-[85%]">
                {displayKeywords.map((kw) => (
                  <span
                    key={kw}
                    title={`${KEYWORD_META[kw].en} / ${KEYWORD_META[kw].th}`}
                    className={`w-4 h-4 rounded-full border flex items-center justify-center shadow ${KEYWORD_META[kw].badgeClass}`}
                  >
                    {KEYWORD_META[kw].icon}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Type Ribbon */}
        <div className="mx-1.5 -mt-0.5 z-10 flex items-center justify-between gap-1 px-1.5 py-0.5 rounded bg-black/55 border border-white/15">
          <span
            className={`px-1.5 py-0 rounded font-bold border ${typeBadge.style} ${
              isLarge ? 'text-[9px]' : 'text-[8px]'
            }`}
          >
            {typeBadge.label}
          </span>
          {displayArmor > 0 && (
            <span
              title={`Armor ${displayArmor}`}
              className="inline-flex items-center gap-0.5 px-1.5 py-0 rounded bg-slate-700/90 border border-slate-300/70 text-[8px] font-bold text-slate-100"
            >
              <Shield className="w-2.5 h-2.5 text-sky-200" />
              <span>{displayArmor}</span>
            </span>
          )}
          {isLarge && isLegendary && (
            <span className="px-1.5 py-0 rounded text-[8px] font-bold border bg-amber-600/95 text-amber-50 border-amber-300">
              LEGENDARY
            </span>
          )}
        </div>

        {/* Parchment Rules & Lore Box */}
        <div className="flex-1 mx-1.5 mt-1 mb-2 rounded-lg tavern-parchment border border-tavern-gold-dim/60 px-1.5 py-1 flex flex-col items-center justify-center text-center overflow-hidden">
          {isLarge && displayKeywords.length > 0 && (
            <div className="flex flex-wrap items-center justify-center gap-0.5 mb-1">
              {displayKeywords.map((kw) => (
                <span
                  key={kw}
                  className={`px-1 py-0 rounded text-[8px] font-bold border flex items-center gap-0.5 ${KEYWORD_META[kw].badgeClass}`}
                >
                  {KEYWORD_META[kw].icon}
                  <span>{KEYWORD_META[kw].en}</span>
                </span>
              ))}
            </div>
          )}

          <p
            className={`text-tavern-ink font-medium leading-snug ${
              isLarge
                ? 'text-[11px] line-clamp-5'
                : isSmall
                ? 'text-[8.5px] line-clamp-3'
                : 'text-[9.5px] line-clamp-3'
            }`}
          >
            {card.description}
          </p>

          {isLarge && card.activatedAbility && (
            <div className="mt-1 w-full rounded bg-sky-950/15 border border-sky-900/35 px-1.5 py-0.5 text-[9px] text-sky-950 font-semibold leading-tight">
              <span className="font-bold">สกิล: </span>
              {card.activatedAbility.description}
            </div>
          )}

          {isLarge && card.relicAura && (
            <div className="mt-1 w-full rounded bg-teal-950/15 border border-teal-900/35 px-1.5 py-0.5 text-[9px] text-teal-950 font-semibold leading-tight">
              <span className="font-bold">Aura: </span>
              {card.relicAura.description}
            </div>
          )}

          {isLarge && hasStatuses && statusesOverride && (
            <div className="mt-1 flex items-center justify-center gap-1 flex-wrap">
              {statusesOverride.poison > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-emerald-800 text-emerald-100 text-[9px] font-bold">
                  Poison {statusesOverride.poison}
                </span>
              )}
              {statusesOverride.bleeding > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-rose-800 text-rose-100 text-[9px] font-bold">
                  Bleed {statusesOverride.bleeding}
                </span>
              )}
              {statusesOverride.laceration > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-amber-800 text-amber-100 text-[9px] font-bold">
                  Lacerate {statusesOverride.laceration}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Bottom-Right MTGA Power / Toughness Pill */}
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
    </div>
  );
};

export interface BoardMinionTokenProps {
  minion: MinionInstance;
  isPlayerMinion: boolean;
  isAttackable: boolean;
  canUndeclareAttacker?: boolean;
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
  gameState?: GameState;
  effectiveAttack?: number;
  effectiveHealth?: number;
  effectiveKeywords?: Keyword[];
  canActivateAbility?: boolean;
  onActivateAbility?: (origin: Point) => void;
  tokenStackCount?: number;
  isFlank?: boolean;
  isCenter?: boolean;
}

export const BoardMinionToken: React.FC<BoardMinionTokenProps> = ({
  minion,
  isPlayerMinion,
  isAttackable,
  canUndeclareAttacker = false,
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
  gameState,
  effectiveAttack,
  effectiveHealth,
  effectiveKeywords: effectiveKeywordsProp,
  canActivateAbility = false,
  onActivateAbility,
  tokenStackCount,
  isFlank = false,
  isCenter = false,
}) => {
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

  const hasHaste =
    resolvedKeywords.includes('HASTE') || resolvedKeywords.includes('CHARGE');
  const showZzz = minion.summoningSickness && !hasHaste;
  const isStatBuffed =
    displayAtk > minion.baseAttack || displayHp > minion.baseHealth;
  const isHpDamaged = displayHp < displayMaxHp;
  const hasCombatWear =
    minion.attack < minion.baseAttack ||
    minion.maxHealth < minion.baseHealth ||
    Boolean(minion.combatWear);

  const isToken = card ? !card.collectible : false;
  const isMulti = card?.color === 'MULTI';
  const palette = (card ? COLOR_FRAME[card.color] : undefined) ?? COLOR_FRAME.COLORLESS;
  const frameGradient = isToken
    ? 'linear-gradient(135deg, #f8fafc 0%, #fbbf24 52%, #e2e8f0 100%)'
    : isMulti && card
    ? resolveDualMetallicGradient(card.colors, palette.bevel)
    : palette.bevel;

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

  const baseRotate = minion.tapped ? -12 : 0;
  const baseOpacity = minion.tapped ? 0.84 : 1;
  const impactTiming = {
    duration: 0.35,
    times: [0, 0.2, COLOR_CONTACT_MS / 350, 1],
    ease: 'easeInOut' as const,
  };

  const animateProps = attackVec
    ? {
        ...getCreatureStrikeMotion(card.color, attackVec.dx, attackVec.dy, baseRotate),
        opacity: baseOpacity,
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

  const interactiveGlow = isTargetable
    ? 'ring-2 ring-red-400 shadow-[0_0_22px_rgba(248,113,113,0.9)]'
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
    : card.rarity === 'LEGENDARY'
    ? 'shadow-[0_0_16px_rgba(251,191,36,0.55)]'
    : 'shadow-[0_8px_18px_rgba(0,0,0,0.85)]';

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
      className="relative flex-shrink-0"
    >
      <div
        className={`relative ${
          isCompactLandscape
            ? 'w-[54px] h-[64px]'
            : 'w-[76px] h-[90px] sm:w-[96px] sm:h-[110px]'
        }`}
      >
        <button
          type="button"
          data-target-kind="MINION"
          data-target-id={minion.instanceId}
          onClick={onClick}
          onPointerDown={onPointerDown}
          onMouseEnter={() => onHoverChange?.(true)}
          onMouseLeave={() => onHoverChange?.(false)}
          aria-label={`${card.name} (${card.nameEn}) ${displayAtk}/${displayHp}${
            displayArmor > 0 ? ` เกราะ ${displayArmor}` : ''
          }${minion.tapped ? ' แท็ป' : ''}`}
          className={`group relative w-full h-full flex flex-col items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-tavern-gold-bright transition-transform ${
            isAttackable ||
            canUndeclareAttacker ||
            isBlockable ||
            isTargetable ||
            isAssignedBlocker
              ? 'cursor-pointer hover:-translate-y-1'
              : 'cursor-default'
          }`}
        >
          {/* Compact MTGA Beveled Metallic Frame */}
          <div
            className={`relative ${
              isCompactLandscape
                ? 'w-[50px] h-[60px]'
                : 'w-[72px] h-[86px] sm:w-[90px] sm:h-[102px]'
            } p-[2px] sm:p-[2.5px] transition-all ${
              isToken ? 'rounded-t-[26px] sm:rounded-t-[34px] rounded-b-xl' : 'rounded-xl'
            } ${interactiveGlow}`}
            style={{ background: frameGradient }}
          >
            <div
              className={`relative w-full h-full overflow-hidden bg-stone-950 ${
                isToken ? 'rounded-t-[24px] sm:rounded-t-[31px] rounded-b-[9px]' : 'rounded-[9px]'
              }`}
            >
              <CardArtSvg art={card.art} cardId={card.id} className="w-full h-full" />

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
                <span className="absolute top-1 left-1/2 -translate-x-1/2 z-20 px-1.5 py-0 rounded-full bg-black/85 border border-amber-300 text-[9px] font-display font-black text-amber-200 shadow">
                  x{tokenStackCount}
                </span>
              )}

              {/* Creature Name Strip */}
              <div
                className={`absolute inset-x-0 ${
                  isCompactLandscape ? 'bottom-1.5 px-0.5 py-0' : 'bottom-2.5 px-1 py-0.5'
                } bg-black/75 backdrop-blur-[1px] text-center border-t border-tavern-gold/45`}
              >
                <span
                  className={`block ${
                    isCompactLandscape ? 'text-[7px]' : 'text-[8.5px]'
                  } font-semibold text-tavern-parchment truncate`}
                >
                  {card.name}
                </span>
              </div>

              {/* Semi-transparent Curved Tap Arrow Overlay when Tapped */}
              {minion.tapped && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-10 bg-slate-950/35 flex items-center justify-center"
                >
                  <RotateCw
                    className={`${
                      isCompactLandscape ? 'w-5 h-5' : 'w-6 h-6 sm:w-8 sm:h-8'
                    } text-sky-200/65 -rotate-45 drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]`}
                  />
                </div>
              )}
            </div>
          </div>

          {/* Bottom-Left Hexagonal Keyword Badges */}
          {resolvedKeywords.length > 0 && (
            <div
              className={`absolute bottom-0.5 -left-1 z-20 flex flex-wrap items-center gap-0.5 ${
                isCompactLandscape ? 'max-w-[26px]' : 'max-w-[38px] sm:max-w-[54px]'
              }`}
            >
              {resolvedKeywords.map((kw) => (
                <span
                  key={kw}
                  title={`${KEYWORD_META[kw].en} (${KEYWORD_META[kw].th})`}
                  style={{
                    clipPath:
                      'polygon(25% 5%, 75% 5%, 98% 50%, 75% 95%, 25% 95%, 2% 50%)',
                  }}
                  className={`${
                    isCompactLandscape ? 'w-[11px] h-[11px]' : 'w-[14px] h-[14px] sm:w-[17px] sm:h-[16px]'
                  } border flex items-center justify-center shadow ${KEYWORD_META[kw].badgeClass}`}
                >
                  {KEYWORD_META[kw].icon}
                </span>
              ))}
            </div>
          )}

          {/* Top-Right Status Counters (Poison, Bleeding, Laceration, Combat Wear) */}
          {(minion.statuses.poison > 0 ||
            minion.statuses.bleeding > 0 ||
            minion.statuses.laceration > 0 ||
            hasCombatWear) && (
            <div className="absolute -top-1.5 -right-1 z-20 flex flex-col items-end gap-0.5">
              {minion.statuses.poison > 0 && (
                <span
                  title={`Poison ${minion.statuses.poison}`}
                  className="px-1 py-0 rounded-full bg-emerald-900/95 border border-emerald-300 text-[8px] font-display font-extrabold text-emerald-100 flex items-center gap-0.5 shadow"
                >
                  <Skull className="w-2.5 h-2.5 text-emerald-300" />
                  {minion.statuses.poison}
                </span>
              )}
              {minion.statuses.bleeding > 0 && (
                <span
                  title={`Bleeding ${minion.statuses.bleeding}`}
                  className="px-1 py-0 rounded-full bg-rose-900/95 border border-rose-300 text-[8px] font-display font-extrabold text-rose-100 flex items-center gap-0.5 shadow"
                >
                  <Droplet className="w-2.5 h-2.5 text-rose-300" />
                  {minion.statuses.bleeding}
                </span>
              )}
              {minion.statuses.laceration > 0 && (
                <span
                  title={`Laceration ${minion.statuses.laceration}`}
                  className="px-1 py-0 rounded-full bg-amber-900/95 border border-amber-300 text-[8px] font-display font-extrabold text-amber-100 flex items-center gap-0.5 shadow"
                >
                  <AlertTriangle className="w-2.5 h-2.5 text-amber-300" />
                  {minion.statuses.laceration}
                </span>
              )}
              {hasCombatWear && (
                <span
                  title="Combat Wear (สึกหรอจากการต่อสู้)"
                  className="px-1 py-0 rounded-full bg-stone-800/95 border border-amber-200/70 text-[7px] font-display font-bold text-amber-200 shadow"
                >
                  WEAR
                </span>
              )}
            </div>
          )}

          {/* Summoning Sickness Zzz */}
          {showZzz && (
            <motion.span
              animate={{ y: [0, -2, 0], opacity: [0.8, 1, 0.8] }}
              transition={{ repeat: Infinity, duration: 2 }}
              title="เพิ่งลงสนาม (รอเทิร์นถัดไป)"
              className={`absolute ${
                isFlank || isCenter ? 'top-5 left-1' : 'top-1 left-1'
              } z-20 px-1.5 py-0.5 rounded-full bg-indigo-950/95 border border-indigo-400/70 text-[8px] font-bold text-indigo-200 flex items-center gap-0.5 shadow`}
            >
              <Moon className="w-2.5 h-2.5" />
              Zzz
            </motion.span>
          )}

          {/* Bottom-Right Armor Shield + MTGA Metallic ATK / HP Pill */}
          <div className="absolute -bottom-1 -right-1 z-20 flex items-center gap-0.5">
            {displayArmor > 0 && (
              <div
                title={`Armor ${displayArmor}`}
                className="rounded-md border border-slate-200 bg-gradient-to-br from-slate-500 via-slate-700 to-slate-900 px-1 py-0.5 font-display font-extrabold text-[10px] text-sky-100 shadow-md flex items-center gap-0.5 tabular-nums"
              >
                <Shield className="w-2.5 h-2.5 text-sky-200" />
                <span>{displayArmor}</span>
              </div>
            )}
            <div
              className={`rounded-lg border-2 border-tavern-gold-bright ${
                isCompactLandscape ? 'px-1 text-[8.5px]' : 'px-1 sm:px-1.5 text-[10px] sm:text-[11px]'
              } py-0.5 font-display font-extrabold shadow-lg tabular-nums ${
                isHpDamaged
                  ? 'bg-gradient-to-br from-rose-700 to-red-950 text-rose-200'
                  : isStatBuffed
                  ? 'bg-gradient-to-br from-emerald-700 to-emerald-950 text-emerald-200'
                  : 'bg-gradient-to-br from-stone-800 to-stone-950 text-amber-100'
              }`}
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
            title={card.activatedAbility.description}
            className="absolute -top-3 left-1/2 -translate-x-1/2 z-30 px-2 py-0.5 rounded-full bg-gradient-to-r from-cyan-500 via-sky-400 to-amber-300 hover:brightness-110 text-slate-950 font-bold text-[9px] border border-white shadow-[0_0_12px_rgba(34,211,238,0.9)] flex items-center gap-0.5 whitespace-nowrap"
          >
            <Gem className="w-2.5 h-2.5" />
            <span>ใช้สกิล</span>
          </button>
        )}
      </div>

      {/* Floating Damage / Heal / Armor Indicators */}
      <AnimatePresence>
        {floatingIndicators.map((ind) => (
          <motion.div
            key={ind.id}
            initial={{ opacity: 1, y: 0, scale: 0.7 }}
            animate={{ opacity: 0, y: -36, scale: 1.25 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.75, ease: 'easeOut' }}
            className={`pointer-events-none absolute left-1/2 top-1/3 -translate-x-1/2 z-40 px-2 py-0.5 rounded-full font-display font-extrabold text-base shadow-lg border flex items-center gap-0.5 ${
              ind.kind === 'damage'
                ? 'bg-red-700/95 text-white border-red-300'
                : ind.kind === 'armor'
                ? 'bg-slate-700/95 text-sky-100 border-sky-300'
                : 'bg-emerald-700/95 text-white border-emerald-300'
            }`}
          >
            {ind.kind === 'armor' && <Shield className="w-3.5 h-3.5 text-sky-200" />}
            <span>{ind.kind === 'damage' ? `-${ind.amount}` : `+${ind.amount}`}</span>
          </motion.div>
        ))}
      </AnimatePresence>
    </motion.div>
  );
};
