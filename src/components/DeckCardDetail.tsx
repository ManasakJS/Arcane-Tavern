import { useLayoutEffect, useRef } from 'react';
import { X } from '@/components/ArcaneIcons';
import type { CardDefinition } from '@/engine/types';
import { cardText, useLocale } from '../i18n/Locale';
import { CardView, ManaCostPips } from './CardView';
import './DeckCardDetail.css';

export function DeckCardDetail({
  card, onClose,
}: { card: CardDefinition; onClose: () => void }) {
  const { locale, t } = useLocale();
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const { name, description } = cardText(locale, card);
  const activated = card.activatedAbility ? t(card.activatedAbility.description) : undefined;
  const aura = card.fieldAura ? t(card.fieldAura.description) : undefined;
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
      className="deck-card-detail m-auto max-w-[38rem] overflow-y-auto rounded-2xl border border-tavern-gold-bright tavern-dialog tavern-wood-bg text-tavern-parchment shadow-2xl backdrop:bg-black/80 overscroll-contain"
    >
      <article className="min-w-0">
        <header className="deck-card-detail__header flex min-w-0 items-start justify-between gap-3 border-b border-tavern-gold/30">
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
        <div className="deck-card-detail__content">
          <div className="deck-card-detail__card" aria-hidden="true">
            <CardView card={card} size="lg" paintedFrame readOnlyPreview className="deck-card-detail__face" />
          </div>
          <section aria-labelledby="deck-card-detail-rules" className="deck-card-detail__effects">
            <div className="deck-card-detail__effects-header">
              <h3 id="deck-card-detail-rules" className="text-sm font-bold text-tavern-gold-bright">
                {t('เอฟเฟกต์การ์ด', 'Card effects')}
              </h3>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                <span className="font-bold">{t('ค่าร่าย', 'Cost')}</span>
                <ManaCostPips manaCost={card.manaCost} size="sm" />
                {card.type === 'CREATURE' && (
                  <span className="font-semibold tabular-nums">{card.attack} ATK · {card.health} HP</span>
                )}
              </div>
            </div>
            {description ? <p>{description}</p> : !activated && !aura && (
              <p>{t('ไม่มีความสามารถเพิ่มเติม', 'No additional abilities')}</p>
            )}
            {activated && !description.includes(activated) && (
              <p><strong>{t('ความสามารถกดใช้', 'Activated ability')}: </strong>{activated}</p>
            )}
            {aura && !description.includes(aura) && (
              <p><strong>{t('ออร่าสนาม', 'Field aura')}: </strong>{aura}</p>
            )}
          </section>
        </div>
      </article>
    </dialog>
  );
}
