import { EmberCardTags } from './EmberCardTags';
import { cardText, useLocale } from '../i18n/Locale';
import { getColorDef } from '@/data/colors';
import { ManaCrest } from './ManaCrest';
import { MidasComboTag } from './MidasComboTag';
import { hasActiveComboBadge } from '@/engine/comboRecipes';
import React, { useLayoutEffect, useRef } from 'react';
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
  Shield,
  Droplet,
  Compass,
  Gem,
} from '@/components/ArcaneIcons';
import type {
  CardColor,
  CardDefinition,
  CardType,
  Keyword,
  ManaColor,
  ManaCost,
  StatusEffects,
} from '@/engine/types';
import { findCardDef } from '@/engine/cardRegistry';
import { MANA_COLOR_ORDER } from '@/engine/manaBasics';
import { HIDDEN_CARD_ID } from '@/net/onlineClient';
import { CardArtSvg } from './CardArtSvg';
import './card-rarity.css';

export const COLOR_HEX: Record<CardColor, string> = {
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
  ALTAR: { label: 'Altar ✧', style: 'bg-indigo-950/90 text-amber-100 border-amber-400/60' },
  FIELD: {
    label: 'Field ✦',
    style: 'bg-teal-950/90 text-teal-200 border-teal-400/60',
  },
};

export const KEYWORD_META: Record<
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

export function RaritySeal({ rarity }: { rarity: NonNullable<CardDefinition['rarity']> }) {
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

const CardViewInner: React.FC<CardViewProps> = ({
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
  const showComboTag = hasCombo || hasActiveComboBadge(card.id);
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
            {card.food ? 'FOOD · '+typeBadge.label : typeBadge.label}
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
          {showComboTag ? <MidasComboTag cardId={card.id} /> : isLarge && <span className="rarity-label">{rarity}</span>}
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
              {(statusesOverride.spore??0)>0&&<span className="rounded bg-emerald-950 px-1 text-lime-100" title={t('สปอร์','Spore')}>Spore {statusesOverride.spore}</span>}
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

export const CardView = React.memo(CardViewInner);

