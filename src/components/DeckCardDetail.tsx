import { useLayoutEffect, useRef } from 'react';
import { X } from '@/components/ArcaneIcons';
import type { CardDefinition } from '@/engine/types';
import { cardText, useLocale } from '../i18n/Locale';
import { CardView, ManaCostPips } from './CardView';

export function DeckCardDetail({
  card, onClose,
}: { card: CardDefinition; onClose: () => void }) {
  const { locale, t } = useLocale();
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const { name, description } = cardText(locale, card);
  const type = {
    CREATURE: t('ครีเชอร์', 'Creature'), INSTANT: t('เวทฉับพลัน', 'Instant'),
    SORCERY: t('เวทมนตร์', 'Sorcery'), FIELD: t('ฟิลด์', 'Field'), RELIC: t('รีลิก', 'Relic'),
  }[card.type];

  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (typeof element.showModal === 'function') element.showModal();
    else element.setAttribute('open', '');
    heading.current?.focus({ preventScroll: true });
    return () => { if (element.open && typeof element.close === 'function') element.close(); };
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-modal="true"
      aria-labelledby="deck-card-detail-title"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation(); event.preventDefault(); onClose(); } }}
      onClick={(event) => {
        event.stopPropagation();
        if (event.target === event.currentTarget) onClose();
      }}
      className="m-auto max-h-[86dvh] w-[calc(100%-1.5rem)] max-w-[42rem] overflow-y-auto rounded-2xl border border-tavern-gold-bright tavern-dialog tavern-wood-bg text-tavern-parchment shadow-2xl backdrop:bg-black/80 overscroll-contain"
    >
      <article className="min-w-0 p-4 sm:p-5">
        <header className="flex min-w-0 items-start justify-between gap-3 border-b border-tavern-gold/30 pb-3">
          <div className="min-w-0">
            <p className="text-xs font-bold text-tavern-gold-bright">{type} · {card.rarity ?? 'Common'}</p>
            <h2 id="deck-card-detail-title" ref={heading} tabIndex={-1}
              className="break-words font-display text-xl font-extrabold sm:text-2xl">
              {name}
            </h2>
          </div>
          <button type="button" onClick={onClose} aria-label={t('ปิดรายละเอียดการ์ด', 'Close card details')}
            className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg border border-tavern-gold/50 bg-black/30 hover:bg-black/60 focus-visible:ring-2 focus-visible:ring-tavern-gold-bright">
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>
        <div className="mt-4 grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-[auto_minmax(0,1fr)]">
          <div className="order-last flex items-start justify-center sm:order-first" aria-hidden="true">
            <CardView card={card} size="sm" />
          </div>
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <span className="font-bold">{t('ค่าร่าย', 'Cost')}</span>
              <ManaCostPips manaCost={card.manaCost} size="sm" />
              {card.type === 'CREATURE' && (
                <span className="font-semibold tabular-nums">{card.attack} ATK · {card.health} HP</span>
              )}
            </div>
            <section aria-labelledby="deck-card-detail-rules" className="rounded-lg border border-tavern-gold/30 bg-black/30 p-3 sm:p-4">
              <h3 id="deck-card-detail-rules" className="mb-2 text-sm font-bold text-tavern-gold-bright">
                {t('ความสามารถ', 'Card rules')}
              </h3>
              <p className="whitespace-pre-wrap break-words text-base leading-relaxed">
                {description || t('ไม่มีความสามารถเพิ่มเติม', 'No additional abilities')}
              </p>
              {card.activatedAbility && !description.includes(t(card.activatedAbility.description)) && (
                <p className="mt-3 border-t border-tavern-gold/25 pt-3 whitespace-pre-wrap break-words text-base leading-relaxed">
                  {t(card.activatedAbility.description)}
                </p>
              )}
            </section>
          </div>
        </div>
      </article>
    </dialog>
  );
}
