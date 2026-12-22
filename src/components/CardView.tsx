import {EmberCardTags} from './EmberCardTags';
import {EdenStatsLock} from './EdenStatsLock';
import { creatureSleepStacks } from '@/engine/greenHydraQueen';
import {getActiveCombatWear} from '@/engine/midasQueen';
import { isFrozen } from '@/engine/types';
import { cardText, useLocale } from '../i18n/Locale';
import { getColorDef } from '@/engine';
import { ManaCrest } from './ManaCrest';
import { GlassDomeCharge } from './GlassDomeCharge';
import { MidasComboTag } from './MidasComboTag';
import React, { useLayoutEffect, useRef } from 'react';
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
  Diamond,
  Swords,
  RotateCw,
  Shield,
  Droplet,
  AlertTriangle,
  Compass,
  Gem,
  Snowflake,
  Waves,
  Clock,
  Ban,
} from '@/components/ArcaneIcons';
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
import type { FxQuality } from '@/vfx/types';
import {
  BURN_DURATION_MS,
  findCardDef,
  getEffectiveCreatureStats,
  MANA_COLOR_ORDER,
} from '@/engine/index';
import { HIDDEN_CARD_ID } from '@/net/onlineClient';
import { useViewportMode } from '@/hooks/useViewportMode';
import { getAttackVector, type Point } from '@/vfx';
import { getCreatureStrikeMotion, COLOR_CONTACT_MS } from '@/vfx/colorCombat';
import { CardArtSvg } from './CardArtSvg';
import { FloatingIndicatorBadge } from './FloatingEffects';
import { BoardFlightAura } from './BoardFlightAura';
import './card-rarity.css';
import './board-card-depth.css';
import './board-keyword-badges.css';

const COLOR_HEX: Record<CardColor, string> = {
  YELLOW: '#eab308',
  WHITE: '#f5e6b3',
  BLUE: '#38bdf8',
  BLACK: '#a855f7',
  RED: '#ef4444',
  GREEN: '#22c55e',
  GRAY: '#94a3b8',
  MULTI: '#f5d061',
  COLORLESS: '#a8a29e',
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
  FIELD: {
    label: 'Field ✦',
    style: 'bg-teal-950/90 text-teal-200 border-teal-400/60',
  },
};

const KEYWORD_META: Record<
  Keyword,
  { th: string; en: string; badgeClass: string; icon: React.ReactNode }
> = {
  COMBO: {
    th: 'คอมโบ', en: 'Combo',
    badgeClass: 'bg-amber-950/95 text-amber-100 border-amber-400/80',
    icon: <Sparkles className="w-2.5 h-2.5" />,
  },
  FLYING: {
    th: 'บิน',
    en: 'Flying',
    badgeClass: 'bg-sky-900/95 text-sky-100 border-sky-400/80',
    icon: <Wind className="w-2.5 h-2.5" />,
  },
  TITAN: {
    th: 'ไททัน',
    en: 'Titan',
    badgeClass: 'bg-sky-950 text-sky-100 border-cyan-300/90',
    icon: <Crosshair className="w-2.5 h-2.5" />,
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
    th: 'เฝ้าระวัง (Flank เท่านั้น)',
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
  PREDATOR: {en:'Predator',th:'ผู้ล่า',badgeClass:'bg-emerald-950/95 text-lime-100 border-lime-400/80',icon:<Crosshair className="w-2.5 h-2.5" />},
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
  WALL: {
    th: 'กำแพง (บล็อกเท่านั้น)',
    en: 'Wall',
    badgeClass: 'bg-stone-800/95 text-stone-200 border-stone-300/80',
    icon: <Shield className="w-2.5 h-2.5" />,
  },
  HEALING: {
    th: 'ฟื้นฟู',
    en: 'Healing',
    badgeClass: 'bg-amber-800/95 text-amber-100 border-amber-200/80',
    icon: <Heart className="w-2.5 h-2.5" />,
  },
  FINAL_TRIGGER: {
    th: 'เสียงสุดท้าย (เมื่อตาย)',
    en: 'Final Trigger',
    badgeClass: 'bg-fuchsia-950/95 text-fuchsia-200 border-fuchsia-400/80',
    icon: <Sparkles className="w-2.5 h-2.5" />,
  },
  ARMOR_PIERCE: {
    th: 'เจาะเกราะ', en: 'Armor Pierce',
    badgeClass: 'bg-stone-900/95 text-stone-100 border-stone-300/80', icon: <Shield className="w-2.5 h-2.5" />,
  },
  INFLICT_POISON: {
    th: 'ทำให้ติดพิษ', en: 'Inflict Poison',
    badgeClass: 'bg-emerald-950/95 text-emerald-100 border-emerald-300/80', icon: <Sparkles className="w-2.5 h-2.5" />,
  },
  INFLICT_BLEED: {
    th: 'ทำให้เลือดไหล', en: 'Inflict Bleeding',
    badgeClass: 'bg-rose-950/95 text-rose-200 border-rose-300/80', icon: <Heart className="w-2.5 h-2.5" />,
  },
  UNTAPPABLE: {
    th: 'ไม่เหนื่อยล้า (ไม่ถูก Tap)', en: 'Untappable',
    badgeClass: 'bg-cyan-950/95 text-cyan-100 border-cyan-300/80', icon: <Shield className="w-2.5 h-2.5" />,
  },
  UNTIRING: {
    th: 'ไม่รู้จักเหน็ดเหนื่อย (กัน Sleep)',
    en: 'Untiring',
    badgeClass: 'bg-cyan-950/95 text-cyan-200 border-cyan-300/80',
    icon: <Sun className="w-2.5 h-2.5" />,
  },
};

function RaritySeal({ rarity }: { rarity: NonNullable<CardDefinition['rarity']> }) {
  return (
    <span className="rarity-seal" title={rarity} aria-label={rarity} role="img">
      {rarity === 'LEGENDARY' ? (
        <Crown aria-hidden="true" />
      ) : rarity === 'EPIC' ? (
        <Gem aria-hidden="true" />
      ) : rarity === 'RARE' ? (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
          <path d="M12 2 22 20H2L12 2Z M12 2v12m10 6-10-6L2 20" />
          <path d="m12 2 10 18-10-6Z" fill="currentColor" opacity=".35" />
        </svg>
      ) : <Diamond aria-hidden="true" fill="currentColor" />}
    </span>
  );
}

export const ManaCostPips: React.FC<{
  manaCost: ManaCost;
  size?: 'xs' | 'sm' | 'md';
  crystals?: boolean;
}> = ({ manaCost, size = 'sm', crystals = false }) => {
  const { t } = useLocale();
  const pipDim =
    size === 'md'
      ? 'w-5 h-5 text-[11px]'
      : size === 'xs'
      ? 'w-3.5 h-3.5 text-[8px]'
      : 'w-4 h-4 text-[9px]';

  const coloredPips: ManaColor[] = [];
  for (const color of MANA_COLOR_ORDER) {
    const count = manaCost.colored[color] ?? 0;
    for (let i = 0; i < (crystals && count > 0 ? 1 : count); i++) {
      coloredPips.push(color);
    }
  }

  const showZero =
    !manaCost.hasX && manaCost.generic === 0 && coloredPips.length === 0;

  return (
    <div className={`inline-flex items-center gap-0.5 flex-wrap justify-end ${crystals ? 'rarity-crystals' : ''}`}>
      {manaCost.hasX && <ManaCrest color={manaCost.xColor ?? "TOTAL"} value="X" title={t("X มานา (เลือกจำนวนได้)")} className={pipDim} />}
      {(manaCost.generic > 0 || showZero) && (
        <ManaCrest color="GENERIC" value={manaCost.generic} title={`Generic Mana: ${manaCost.generic}`} className={pipDim} />
      )}
      {coloredPips.map((color, idx) => (
        <ManaCrest key={`${color}-${idx}`} color={color}
          title={crystals ? `${getColorDef(color).nameEn} Mana: ${manaCost.colored[color]}` : getColorDef(color).nameEn}
          value={crystals ? manaCost.colored[color] : undefined} className={pipDim}/>
      ))}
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
  infectionProgress?: number;
  playable?: boolean;
  selected?: boolean;
  dimmed?: boolean;
  className?: string;
  onClick?: () => void;
  paintedFrame?: boolean;
  readOnlyPreview?: boolean;
}

const SIZE_CLASSES: Record<NonNullable<CardViewProps['size']>, string> = {
  xs: 'w-[104px] h-[148px]',
  sm: 'w-[126px] h-[180px]',
  md: 'w-[148px] h-[212px]',
  lg: 'w-[224px] h-[324px]',
};

const LARGE_RULES_FIT_STEPS: readonly { fontSize: number; lineHeight: number }[] = [
  { fontSize: 11, lineHeight: 1.3 },
  { fontSize: 10, lineHeight: 1.26 },
  { fontSize: 9.25, lineHeight: 1.22 },
  { fontSize: 8.5, lineHeight: 1.18 },
  { fontSize: 8, lineHeight: 1.15 },
  { fontSize: 7.5, lineHeight: 1.12 },
];

/**
 * Shrinks large-card rules typography step-by-step to fit inside `.rarity-rules`
 * without scrollbars, falling back to clean line-clamping only for ultra-long text.
 */
function fitLargeCardRules(rulesEl: HTMLDivElement, descEl: HTMLParagraphElement | null): void {
  rulesEl.style.removeProperty('--card-rules-fs');
  rulesEl.style.removeProperty('--card-rules-lh');
  rulesEl.removeAttribute('data-rules-compact');
  rulesEl.removeAttribute('data-rules-clamped');
  if (descEl) {
    descEl.style.display = '';
    descEl.style.webkitLineClamp = '';
    descEl.style.webkitBoxOrient = '';
    descEl.style.overflow = '';
  }

  if (rulesEl.clientHeight <= 0) return;

  for (const step of LARGE_RULES_FIT_STEPS) {
    rulesEl.style.setProperty('--card-rules-fs', `${step.fontSize}px`);
    rulesEl.style.setProperty('--card-rules-lh', String(step.lineHeight));
    if (step.fontSize <= 9.25) {
      rulesEl.setAttribute('data-rules-compact', 'true');
    } else {
      rulesEl.removeAttribute('data-rules-compact');
    }
    if (rulesEl.scrollHeight <= rulesEl.clientHeight + 1) {
      return;
    }
  }

  if (descEl && rulesEl.scrollHeight > rulesEl.clientHeight + 1) {
    const lastStep = LARGE_RULES_FIT_STEPS[LARGE_RULES_FIT_STEPS.length - 1];
    const linePx = lastStep.fontSize * lastStep.lineHeight;
    const otherHeight = Math.max(0, rulesEl.scrollHeight - descEl.scrollHeight);
    const availDescHeight = Math.max(linePx, rulesEl.clientHeight - otherHeight);
    const maxLines = Math.max(1, Math.floor(availDescHeight / linePx));
    rulesEl.setAttribute('data-rules-clamped', 'true');
    descEl.style.display = '-webkit-box';
    descEl.style.webkitBoxOrient = 'vertical';
    descEl.style.webkitLineClamp = String(maxLines);
    descEl.style.overflow = 'hidden';
  }
}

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
  infectionProgress,
  playable = false,
  selected = false,
  dimmed = false,
  className = '',
  onClick,
  paintedFrame = false,
}) => {
  const { locale, t } = useLocale();
  const rulesRef = useRef<HTMLDivElement>(null);
  const descRef = useRef<HTMLParagraphElement>(null);
  const isLarge = size === 'lg';
  const resolvedCard = cardProp ?? (cardId && cardId !== HIDDEN_CARD_ID ? findCardDef(cardId) : undefined);
  const resolvedDescText = resolvedCard ? cardText(locale, resolvedCard).description.trim() : '';
  const resolvedKeywordsCount = (effectiveKeywordsOverride ?? resolvedCard?.keywords ?? []).length;
  const statusSignature = statusesOverride
    ? `${statusesOverride.poison}:${statusesOverride.bleeding}:${statusesOverride.laceration}:${statusesOverride.burn}:${statusesOverride.wet}:${statusesOverride.freeze}:${statusesOverride.sleep}:${statusesOverride.bloodMark??0}:${statusesOverride.spore??0}`
    : '';

  useLayoutEffect(() => {
    const rulesEl = rulesRef.current;
    if (!isLarge || !rulesEl || !resolvedCard) return;

    const runFit = () => fitLargeCardRules(rulesEl, descRef.current);
    runFit();

    if (typeof ResizeObserver !== 'function') return;
    const observer = new ResizeObserver(runFit);
    observer.observe(rulesEl);
    return () => observer.disconnect();
  }, [
    isLarge,
    resolvedCard?.id,
    locale,
    resolvedDescText,
    resolvedKeywordsCount,
    statusSignature,
    paintedFrame,
  ]);

  if (!cardProp && cardId === HIDDEN_CARD_ID) {
    return (
      <div
        data-vfx-card-face
        onClick={onClick}
        aria-label={t("การ์ดคว่ำหน้า")}
        className={`relative rounded-xl p-[2px] select-none flex flex-col ${SIZE_CLASSES[size]} shadow-tavern-card border border-tavern-gold/70 bg-gradient-to-br from-[#4f1b24] via-[#2c1218] to-[#190a0d] ${className}`}
      >
        <div className="w-full h-full rounded-[9px] border border-tavern-gold/40 bg-tavern-gold/10 flex items-center justify-center">
          <div className="w-1/2 h-1/2 rounded-full border border-tavern-gold/45 bg-black/30" />
        </div>
      </div>
    );
  }

  const card = resolvedCard;
  if (!card) return null;

  const isCreature = card.type === 'CREATURE';
  const baseAtk = card.attack ?? 0;
  const baseHp = card.health ?? 0;
  const displayAtk = attackOverride ?? baseAtk;
  const displayHp = healthOverride ?? baseHp;
  const displayMaxHp = maxHealthOverride ?? baseHp;
  const displayArmor = armorOverride ?? card.baseArmor ?? 0;
  const cardKeywords = effectiveKeywordsOverride ?? card.keywords;
  const hasCombo = cardKeywords.includes('COMBO');
  const displayKeywords = cardKeywords.filter(keyword => keyword !== 'COMBO');
  const descText = resolvedDescText;

  const isBuffed = isCreature && (displayAtk > baseAtk || displayHp > baseHp);
  const isDamaged = isCreature && displayHp < displayMaxHp;

  const isSmall = size === 'xs' || size === 'sm';
  const isLegendary = card.rarity === 'LEGENDARY';
  const typeBadge = TYPE_BADGE[card.type];
  const rarity = card.rarity ?? 'COMMON';

  const hasStatuses =
    statusesOverride &&
    (statusesOverride.poison > 0 ||
      statusesOverride.bleeding > 0 ||
      statusesOverride.laceration > 0 ||
      (statusesOverride.bloodMark??0)>0 || (statusesOverride.spore??0)>0 ||
      statusesOverride.burn > 0 ||
      statusesOverride.wet > 0 ||
      statusesOverride.freeze > 0 ||
      statusesOverride.sleep > 0);

  return (
    <div
      data-vfx-card-face
      data-card-rarity={rarity}
      data-card-size={size}
      data-painted-frame={paintedFrame || undefined}
      data-card-kind={isCreature ? 'creature' : card.type.toLowerCase()}
      onClick={onClick}
      className={`rarity-frame relative rounded-xl p-[2px] select-none flex flex-col overflow-visible transition-all duration-150 ${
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
    >
      <div className="rarity-body relative w-full h-full flex flex-col overflow-visible">
        {/* Top Header Bar: Card Name (left) & MTGA Multi-Color Mana Pips (right) */}
        <div className="rarity-header px-1.5 pt-1.5 pb-1 flex items-center justify-between gap-1">
          <RaritySeal rarity={rarity} />
          <div className="rarity-name min-w-0 flex-1 py-0.5" title={cardText(locale, card).name}>
            <div
              className={`font-bold text-tavern-parchment leading-tight truncate ${
                isLarge ? 'text-xs' : isSmall ? 'text-[9px]' : 'text-[10px]'
              }`}
            >
              {cardText(locale, card).name}
            </div>
            {isLarge && locale === 'th' && (
              <div className="text-[9px] text-tavern-gold-bright/80 font-display tracking-wide truncate">
                {card.nameEn}
              </div>
            )}
          </div>
          <div className="rarity-cost flex-shrink-0">
            <ManaCostPips crystals manaCost={card.manaCost} size={isLarge ? 'md' : isSmall ? 'xs' : 'sm'} />
          </div>
        </div>

        {/* Full-Art Illustration Window */}
        <div className="rarity-art-wrap px-1.5 pb-1 flex flex-col items-center">
          <div
            className={`rarity-art relative w-full overflow-hidden border ${isLarge ? 'h-[112px]' : isSmall ? 'h-[58px]' : 'h-[72px]'}`}
          >
            <CardArtSvg framed={paintedFrame} art={card.art} cardId={card.id} className="w-full h-full" />

            {infectionProgress!==undefined && !!card.infectionThreshold && <span data-infection-progress={infectionProgress}
              className={`absolute top-1 left-1 z-20 rounded border px-1 py-0.5 text-[8px] font-bold ${infectionProgress>=card.infectionThreshold?'bg-lime-200 text-emerald-950 border-lime-400':'bg-emerald-950 text-lime-100 border-emerald-400'}`}
              title={t('การ์ดรับแต้มเมื่อครีเชอร์ฝ่ายเราที่ติด Spore ตายลงสุสาน','Gains a stack when your Spored creature dies into a graveyard')}>Infection {infectionProgress}/{card.infectionThreshold}</span>}
            {/* Bottom-left Daybreak / Nightfall / Position tags */}
            <div className="rarity-art-context absolute bottom-1 left-1 z-20 flex flex-col gap-0.5">
              {card.dayBonus && (
                <span
                  title={t(card.dayBonus.description)}
                  className="px-1 py-0.5 rounded bg-amber-950/85 border border-amber-300/70 text-[8px] font-bold text-amber-200 flex items-center gap-0.5 shadow"
                >
                  <Sun className="w-2.5 h-2.5 text-amber-300" />
                  {isLarge && <span>Day</span>}
                </span>
              )}
              {card.nightBonus && (
                <span
                  title={t(card.nightBonus.description)}
                  className="px-1 py-0.5 rounded bg-indigo-950/85 border border-indigo-300/70 text-[8px] font-bold text-indigo-200 flex items-center gap-0.5 shadow"
                >
                  <Moon className="w-2.5 h-2.5 text-indigo-300" />
                  {isLarge && <span>Night</span>}
                </span>
              )}
              {card.positionRule && (
                <span
                  title={t(card.positionRule.description)}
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
              <div className="rarity-art-keywords absolute bottom-1 right-1 z-20 flex items-center gap-0.5 flex-wrap justify-end max-w-[85%]">
                {displayKeywords.map((kw) => (
                  <span
                    key={kw}
                    title={kw === 'HEALING' ? t('Healing: ฟื้น HP ตัวเองครึ่งดาเมจต่อสู้ที่ถึง HP (ปัดลง)', 'Healing: Restore half the HP damage dealt in combat to this creature (round down)') : t(`${KEYWORD_META[kw].en} / ${KEYWORD_META[kw].th}`, KEYWORD_META[kw].en)}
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
        <div className="rarity-ribbon mx-1.5 -mt-0.5 z-10 flex items-center justify-between gap-1 px-1.5 py-0.5 rounded bg-black/55 border border-white/15">
          <span
            className={`px-1.5 py-0 rounded font-bold border ${typeBadge.style} ${
              isLarge ? 'text-[9px]' : 'text-[8px]'
            }`}
          >
            {typeBadge.label}
          </span>
          {isCreature && displayArmor > 0 && (
            <span
              title={`Armor ${displayArmor}`}
              className="creature-stat-ink creature-stat-ink--armor inline-flex items-center gap-0.5 text-[8px] font-bold"
            >
              <Shield className="w-2.5 h-2.5 text-sky-200" />
              <span>{displayArmor}</span>
            </span>
          )}
          {hasCombo ? <MidasComboTag /> : isLarge && <span className="rarity-label">{rarity}</span>}
        </div>

        {/* Parchment Rules & Lore Box */}
        <div
          ref={rulesRef}
          aria-label={isLarge ? t(`ข้อความการ์ด: ${cardText(locale, card).name}`, `Card text: ${cardText(locale, card).name}`) : undefined}
          role={isLarge ? 'region' : undefined}
          className={`rarity-rules flex-1 mx-1.5 mt-1 ${isCreature ? 'mb-4' : 'mb-2'} rounded-lg tavern-parchment border border-tavern-gold-dim/60 px-1.5 py-1 flex flex-col items-center text-center overflow-hidden ${isLarge ? 'justify-start' : 'justify-center'}`}
        >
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

          {isLarge && <EmberCardTags card={card} />}
          {descText && (
            <p
              ref={descRef}
              className={`rarity-description text-tavern-ink font-medium leading-snug break-words ${hasCombo || card.id.startsWith('dec13-ember-') ? 'whitespace-pre-line' : ''} ${
                isLarge
                  ? 'text-[11px]'
                  : isSmall
                  ? 'text-[8.5px] line-clamp-3'
                  : 'text-[9.5px] line-clamp-3'
              }`}
            >
              {descText}
            </p>
          )}

          {isLarge && !descText && card.activatedAbility && (
            <div className="mt-1 w-full rounded bg-sky-950/15 border border-sky-900/35 px-1.5 py-0.5 text-[9px] text-sky-950 font-semibold leading-tight">
              <span className="font-bold">{t("สกิล:") + " "}</span>
              {t(card.activatedAbility.description)}
            </div>
          )}

          {isLarge && !descText && card.fieldAura && (
            <div className="mt-1 w-full rounded bg-teal-950/15 border border-teal-900/35 px-1.5 py-0.5 text-[9px] text-teal-950 font-semibold leading-tight">
              <span className="font-bold">Field Aura: </span>
              {t(card.fieldAura.description)}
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
              {(statusesOverride.spore??0)>0&&<span className="rounded bg-emerald-950 px-1 text-lime-100" title={t('สปอร์','Spore')}>Spore</span>}
              {(statusesOverride.bloodMark??0)>0&&<span className="rounded bg-fuchsia-950 px-1 text-fuchsia-100" title={t('ตราโลหิต','Blood Mark')}>🩸{statusesOverride.bloodMark}</span>}
              {statusesOverride.laceration > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-amber-800 text-amber-100 text-[9px] font-bold">
                  Lacerate {statusesOverride.laceration}
                </span>
              )}
              {statusesOverride.burn > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-orange-700 text-orange-100 text-[9px] font-bold">
                  Burn {statusesOverride.burn} ({(statusesOverride.burnStacks?.reduce((sum, stack) => sum + stack.ticksLeft, 0) ?? statusesOverride.burn * 3)} ticks)
                </span>
              )}
              {statusesOverride.wet > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-sky-700 text-sky-100 text-[9px] font-bold">
                  Wet {statusesOverride.wet}
                </span>
              )}
              {statusesOverride.freeze > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-cyan-800 text-cyan-100 text-[9px] font-bold">
                  Freeze {statusesOverride.freeze}
                </span>
              )}
              {statusesOverride.sleep > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-indigo-800 text-indigo-100 text-[9px] font-bold">
                  Sleep {statusesOverride.sleep}
                </span>
              )}
            </div>
          )}
        </div>

        <span className="rarity-finial" aria-hidden="true" />
        {isCreature && (
          <>
            <div className="rarity-stat rarity-stat--attack" title={`ATK ${displayAtk}`}>
              <Swords aria-hidden="true" />{displayAtk}
            </div>
            <div className="rarity-stat rarity-stat--health" data-damaged={isDamaged} data-buffed={isBuffed} title={`HP ${displayHp}`}>
              <Droplet aria-hidden="true" />{displayHp}
            </div>
          </>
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

export const BoardMinionToken: React.FC<BoardMinionTokenProps> = ({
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
  const bloodMarks=minion.statuses.bloodMark??0;
  const sleepStacks=Math.max(creatureSleepStacks(minion),card.sleepsDuringDay&&gameState?.timeOfDay==='DAY'?1:0);
  const hasAnyStatus =
    bloodMarks>0||(minion.w7Sin??0)>0||Boolean(minion.w7Oath)||minion.graveClaimedBy!==undefined||minion.natureFinalLife||(minion.statuses.spore??0)>0||minion.schoolBladeWater||minion.schoolBladeIce||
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
                    } bg-black/75 backdrop-blur-[1px] text-center border-t border-tavern-gold/45`}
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
              {(minion.statuses.spore??0)>0&&<span title={t('สปอร์','Spore')} className="px-1 rounded-full bg-emerald-950 border border-lime-500 text-lime-100 text-[8px] font-bold">Spore</span>}
              {(minion.w7Sin??0)>0&&<span title="Sin" className="px-1 rounded-full bg-rose-950 border border-rose-300 text-rose-100 text-[8px] font-bold">Sin {minion.w7Sin}</span>}
              {minion.w7Oath&&<span title="Oath" className="px-1 rounded-full bg-amber-950 border border-amber-300 text-amber-100 text-[8px] font-bold">Oath</span>}
              {bloodMarks>0&&<span title={t(`ตราโลหิต ${bloodMarks}`,`Blood Mark: ${bloodMarks}`)}
                 className="px-1 rounded-full bg-fuchsia-950 border border-fuchsia-500 text-fuchsia-200 text-[8px] font-bold">🩸{bloodMarks}</span>}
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
