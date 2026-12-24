import { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Heart,
  Layers,
  Sparkles,
  Swords,
} from '@/components/ArcaneIcons';
import {
  getCardRelatedInfo,
  type RelatedCardEntry,
  type RelatedCardPool,
  type RelatedCardRole,
} from '@/engine/relatedCards';
import type { CardDefinition } from '@/engine/types';
import { cardText, useLocale } from '@/i18n/Locale';
import { getCardIllustrationUrl } from './cardArtRegistry';
import { ManaCostPips } from './CardView';

const COLLAPSE_POOL_THRESHOLD = 4;

interface RelatedCardsPanelProps {
  card: CardDefinition;
  compact?: boolean;
  onInspectCard?: (target: CardDefinition) => void;
}

function roleBadgeStyle(role: RelatedCardRole): string {
  switch (role) {
    case 'SUMMON':
      return 'border-rose-400/45 bg-rose-950/75 text-rose-200';
    case 'HAND':
      return 'border-sky-400/45 bg-sky-950/75 text-sky-200';
    case 'DECK':
      return 'border-violet-400/45 bg-violet-950/75 text-violet-200';
    case 'GRAVEYARD':
      return 'border-stone-400/45 bg-stone-900/80 text-stone-200';
    case 'TRANSFORM':
      return 'border-amber-400/50 bg-amber-950/80 text-amber-200';
  }
}

function formatRoleLabel(
  entry: RelatedCardEntry,
  t: (th: string, en?: string) => string,
): string {
  const countSuffix = entry.count && entry.count > 1 ? ` ×${entry.count}` : '';
  switch (entry.role) {
    case 'SUMMON':
      return t(`เรียก${countSuffix}`, `Summon${countSuffix}`);
    case 'HAND':
      return t(`รับขึ้นมือ${countSuffix}`, `To hand${countSuffix}`);
    case 'DECK':
      return t(`เข้าเด็ค${countSuffix}`, `To deck${countSuffix}`);
    case 'GRAVEYARD':
      return t(`ลงสุสาน${countSuffix}`, `To grave${countSuffix}`);
    case 'TRANSFORM':
      return entry.noteTh ? t(entry.noteTh, entry.noteEn) : t('ร่างแปลง', 'Alt form');
  }
}

function CardArtThumb({
  card,
  className,
}: {
  card: CardDefinition;
  className: string;
}) {
  const url = getCardIllustrationUrl(card.id, { fitted: true });
  return (
    <div
      className={`${className} shrink-0 overflow-hidden border border-tavern-gold/45 bg-slate-900`}
      style={card.art?.bgGradient ? { background: card.art.bgGradient } : undefined}
      aria-hidden="true"
    >
      {url ? (
        <img src={url} alt="" className="h-full w-full object-cover" loading="lazy" />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-amber-200/75">
          <Sparkles className="h-3.5 w-3.5" />
        </div>
      )}
    </div>
  );
}

function DirectEntryTile({
  entry,
  onInspectCard,
}: {
  entry: RelatedCardEntry;
  onInspectCard?: (target: CardDefinition) => void;
}) {
  const { locale, t } = useLocale();
  const { name, description } = cardText(locale, entry.card);
  const badge = formatRoleLabel(entry, t);
  const extraNote =
    entry.role !== 'TRANSFORM' && entry.noteTh
      ? t(entry.noteTh, entry.noteEn)
      : undefined;
  const oneLineSummary = description
    ? description.replace(/\s*\n+\s*/g, ' • ')
    : entry.card.activatedAbility
      ? t(entry.card.activatedAbility.description)
      : undefined;

  const inner = (
    <div className="flex min-w-0 flex-1 items-center gap-3 text-left">
      <CardArtThumb card={entry.card} className="h-14 w-16 rounded-lg" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <p className="truncate text-sm font-bold leading-snug text-tavern-parchment">
            {name}
          </p>
          <span
            className={`inline-flex shrink-0 items-center rounded-md border px-1.5 py-0.5 text-[10px] font-bold leading-none ${roleBadgeStyle(entry.role)}`}
          >
            {badge}
          </span>
          {extraNote && (
            <span className="inline-flex shrink-0 items-center rounded-md border border-tavern-gold/30 bg-black/40 px-1.5 py-0.5 text-[10px] font-medium leading-none text-tavern-parchment/80">
              {extraNote}
            </span>
          )}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-tavern-parchment/80">
          <ManaCostPips manaCost={entry.card.manaCost} size="sm" />
          {entry.card.type === 'CREATURE' && (
            <span className="inline-flex items-center gap-1.5 font-bold tabular-nums">
              <span className="inline-flex items-center gap-0.5 text-amber-200">
                <Swords className="h-3 w-3" aria-hidden="true" />
                {entry.card.attack}
              </span>
              <span className="inline-flex items-center gap-0.5 text-rose-300">
                <Heart className="h-3 w-3" aria-hidden="true" />
                {entry.card.health}
              </span>
            </span>
          )}
        </div>
        {oneLineSummary && (
          <p className="mt-1 line-clamp-1 text-xs leading-snug text-tavern-parchment/75">
            {oneLineSummary}
          </p>
        )}
      </div>
      {onInspectCard && (
        <ChevronRight
          className="h-4 w-4 shrink-0 text-tavern-gold/70"
          aria-hidden="true"
        />
      )}
    </div>
  );

  if (!onInspectCard) {
    return (
      <div className="rounded-xl border border-tavern-gold/35 bg-black/30 p-2.5">
        {inner}
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onInspectCard(entry.card)}
      aria-label={t(`ดูรายละเอียด ${name}`, `Inspect ${name}`)}
      className="flex w-full items-center rounded-xl border border-tavern-gold/35 bg-black/30 p-2.5 transition-colors hover:border-tavern-gold-bright/80 hover:bg-black/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tavern-gold-bright"
    >
      {inner}
    </button>
  );
}

function PoolCardCell({
  target,
  onInspectCard,
}: {
  target: CardDefinition;
  onInspectCard?: (card: CardDefinition) => void;
}) {
  const { locale, t } = useLocale();
  const { name } = cardText(locale, target);
  const inner = (
    <div className="flex min-w-0 flex-1 items-center gap-2 text-left">
      <CardArtThumb card={target} className="h-10 w-12 rounded-md" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-bold leading-snug text-tavern-parchment">
          {name}
        </p>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-tavern-parchment/75">
          <ManaCostPips manaCost={target.manaCost} size="sm" />
          {target.type === 'CREATURE' && (
            <span className="font-bold tabular-nums text-amber-200/90">
              {target.attack}/{target.health}
            </span>
          )}
        </div>
      </div>
    </div>
  );

  if (!onInspectCard) {
    return (
      <div className="rounded-lg border border-tavern-gold/25 bg-black/30 p-1.5">
        {inner}
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onInspectCard(target)}
      aria-label={t(`ดูรายละเอียด ${name}`, `Inspect ${name}`)}
      className="flex w-full items-center rounded-lg border border-tavern-gold/25 bg-black/30 p-1.5 transition-colors hover:border-tavern-gold-bright/75 hover:bg-black/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tavern-gold-bright"
    >
      {inner}
    </button>
  );
}

function PoolDrawer({
  pool,
  onInspectCard,
}: {
  pool: RelatedCardPool;
  onInspectCard?: (target: CardDefinition) => void;
}) {
  const { t } = useLocale();
  const startsCollapsed = pool.cards.length > COLLAPSE_POOL_THRESHOLD;
  const [expanded, setExpanded] = useState(!startsCollapsed);

  useEffect(() => {
    setExpanded(pool.cards.length <= COLLAPSE_POOL_THRESHOLD);
  }, [pool.id, pool.cards.length]);

  const title = t(pool.titleTh, pool.titleEn);
  const pickNote = pool.pickNoteTh ? t(pool.pickNoteTh, pool.pickNoteEn) : undefined;
  const previewCards = pool.cards.slice(0, 4);

  return (
    <div className="rounded-xl border border-tavern-gold/30 bg-black/25">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="flex w-full flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-left transition-colors hover:bg-black/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tavern-gold-bright"
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-bold text-tavern-gold-bright">{title}</span>
            <span className="rounded-full border border-tavern-gold/40 bg-amber-950/70 px-1.5 py-0.5 text-[10px] font-bold text-amber-200 tabular-nums">
              {t(`${pool.cards.length} ใบ`, `${pool.cards.length}`)}
            </span>
          </div>
          {pickNote && (
            <p className="mt-0.5 text-[11px] text-tavern-parchment/70">{pickNote}</p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {!expanded && (
            <div className="flex items-center -space-x-2" aria-hidden="true">
              {previewCards.map((c) => (
                <CardArtThumb
                  key={c.id}
                  card={c}
                  className="h-7 w-7 rounded-md ring-1 ring-stone-950"
                />
              ))}
            </div>
          )}
          <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-amber-200">
            {expanded ? t('ซ่อน', 'Hide') : t('ดูทั้งหมด', 'Show all')}
            {expanded ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </span>
        </div>
      </button>

      {expanded && (
        <div className="border-t border-tavern-gold/20 p-2.5">
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {pool.cards.map((item) => (
              <PoolCardCell
                key={item.id}
                target={item}
                onInspectCard={onInspectCard}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function RelatedCardsPanel({
  card,
  compact = false,
  onInspectCard,
}: RelatedCardsPanelProps) {
  const { locale, t } = useLocale();
  const info = getCardRelatedInfo(card.id);
  const [activeTab, setActiveTab] = useState(0);

  useEffect(() => {
    setActiveTab(0);
  }, [card.id]);

  if (!info || info.groups.length === 0) return null;

  if (compact) {
    const allDirect: RelatedCardEntry[] = [];
    const seen = new Set<string>();
    for (const g of info.groups) {
      for (const entry of g.direct) {
        const key = `${entry.card.id}:${entry.role}`;
        if (!seen.has(key)) {
          seen.add(key);
          allDirect.push(entry);
        }
      }
    }
    const allPools = info.groups.flatMap((g) => g.pools);
    const shownDirect = allDirect.slice(0, 4);

    return (
      <div
        className="mt-2 rounded-xl border border-tavern-gold/35 bg-black/30 p-2 text-xs text-tavern-parchment"
        aria-label={t('โทเคนและการ์ดที่ได้รับ', 'Tokens and generated cards')}
      >
        <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold text-tavern-gold-bright">
          <Layers className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{t('โทเคน & การ์ดที่ได้รับ', 'Tokens & Generated Cards')}</span>
        </div>

        {shownDirect.length > 0 && (
          <div className="space-y-1">
            {shownDirect.map((entry) => {
              const { name } = cardText(locale, entry.card);
              return (
                <div
                  key={`${entry.card.id}:${entry.role}`}
                  className="flex min-w-0 items-center gap-2 rounded-lg border border-tavern-gold/25 bg-black/35 px-2 py-1"
                >
                  <CardArtThumb card={entry.card} className="h-7 w-9 rounded" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[11px] font-bold leading-tight text-tavern-parchment">
                      {name}
                    </p>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-tavern-parchment/75">
                      <span
                        className={`rounded border px-1 py-px font-bold leading-none ${roleBadgeStyle(entry.role)}`}
                      >
                        {formatRoleLabel(entry, t)}
                      </span>
                      {entry.card.type === 'CREATURE' && (
                        <span className="font-bold tabular-nums text-amber-200">
                          {entry.card.attack}/{entry.card.health}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {allPools.length > 0 && (
          <div className={shownDirect.length > 0 ? 'mt-1.5 space-y-1' : 'space-y-1'}>
            {allPools.map((pool) => (
              <div
                key={pool.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-tavern-gold/20 bg-amber-950/20 px-2 py-1 text-[11px]"
              >
                <span className="truncate text-tavern-parchment/85">
                  {t(pool.titleTh, pool.titleEn)}
                </span>
                <span className="shrink-0 font-bold text-amber-200 tabular-nums">
                  {t(`${pool.cards.length} ใบ`, `${pool.cards.length}`)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  const safeIndex = Math.min(activeTab, info.groups.length - 1);
  const currentGroup = info.groups[safeIndex]!;
  const hasTabs = info.groups.length > 1;

  return (
    <section
      aria-labelledby="related-cards-panel-heading"
      className="deck-card-detail__related rounded-xl border border-tavern-gold/40 bg-gradient-to-br from-[#2d211d] to-[#171314] p-3.5"
    >
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-tavern-gold/25 pb-2">
        <h3
          id="related-cards-panel-heading"
          className="flex items-center gap-1.5 text-sm font-bold text-tavern-gold-bright"
        >
          <Layers className="h-4 w-4 text-amber-300" aria-hidden="true" />
          <span>{t('โทเคน & การ์ดที่ได้รับ', 'Tokens & Generated Cards')}</span>
        </h3>
        {onInspectCard && (
          <span className="text-[11px] text-tavern-parchment/65">
            {t('คลิกเพื่อดูรายละเอียดแต่ละใบ', 'Click any card to inspect')}
          </span>
        )}
      </div>

      {hasTabs && (
        <div
          role="tablist"
          aria-label={t('เลือกตัวเลือกความสามารถ', 'Select ability option')}
          className="mb-3 grid grid-cols-2 gap-1.5 rounded-xl border border-tavern-gold/25 bg-black/35 p-1"
        >
          {info.groups.map((group, idx) => {
            const isSelected = idx === safeIndex;
            const totalItems =
              group.direct.length +
              group.pools.reduce((sum, p) => sum + p.cards.length, 0);
            return (
              <button
                key={group.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setActiveTab(idx)}
                className={`flex min-h-9 items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tavern-gold-bright ${
                  isSelected
                    ? 'border border-amber-300/60 bg-amber-900/55 text-amber-100 shadow-sm'
                    : 'text-tavern-parchment/75 hover:bg-black/30 hover:text-tavern-parchment'
                }`}
              >
                <span className="truncate">{t(group.titleTh, group.titleEn)}</span>
                <span className="shrink-0 rounded-full bg-black/45 px-1.5 py-0.5 text-[10px] tabular-nums text-amber-200/90">
                  {totalItems}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <div className="space-y-2.5">
        {currentGroup.direct.length > 0 && (
          <div className="space-y-2">
            {currentGroup.direct.map((entry) => (
              <DirectEntryTile
                key={`${entry.card.id}:${entry.role}`}
                entry={entry}
                onInspectCard={onInspectCard}
              />
            ))}
          </div>
        )}

        {currentGroup.pools.length > 0 && (
          <div className="space-y-2">
            {currentGroup.pools.map((pool) => (
              <PoolDrawer
                key={pool.id}
                pool={pool}
                onInspectCard={onInspectCard}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
