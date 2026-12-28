import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, Plus, Swords, X } from '@/components/ArcaneIcons';
import type { CardDefinition } from '@/engine/types';
import { cardText, useLocale } from '../i18n/Locale';
import { CardView, ManaCostPips } from './CardView';
import { ComboRecipePanel } from './ComboRecipePanel';
import { RelatedCardsPanel } from './RelatedCardsPanel';
import './DeckCardDetail.css';

export interface DeckDetailAction {
  onAdd: () => void;
  copies: number;
  copyLimit: number;
  total: number;
  deckLimit: number;
}

export function DeckCardDetail({
  card,
  onClose,
  deckAction,
  getCardDeckAction,
  onPractice,
  onPracticeCard,
  canPracticeCard,
}: {
  card: CardDefinition;
  onClose: () => void;
  deckAction?: DeckDetailAction;
  getCardDeckAction?: (target: CardDefinition) => DeckDetailAction | undefined;
  onPractice?: () => void;
  onPracticeCard?: (target: CardDefinition) => void;
  canPracticeCard?: (target: CardDefinition) => boolean;
}) {
  const { locale, t } = useLocale();
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [navStack, setNavStack] = useState<CardDefinition[]>([]);

  useEffect(() => {
    setNavStack([]);
  }, [card.id]);

  const activeCard = navStack.length > 0 ? navStack[navStack.length - 1]! : card;
  const previousCard = navStack.length > 1
    ? navStack[navStack.length - 2]!
    : navStack.length === 1
      ? card
      : undefined;

  const activeDeckAction = navStack.length > 0
    ? (activeCard.collectible ? getCardDeckAction?.(activeCard) : undefined)
    : (deckAction ?? (activeCard.collectible ? getCardDeckAction?.(activeCard) : undefined));

  const activePracticeHandler = navStack.length > 0
    ? (onPracticeCard && (canPracticeCard ? canPracticeCard(activeCard) : true)
      ? () => onPracticeCard(activeCard)
      : undefined)
    : (onPractice ?? (onPracticeCard && (canPracticeCard ? canPracticeCard(activeCard) : true)
      ? () => onPracticeCard(activeCard)
      : undefined));

  const { name, description } = cardText(locale, activeCard);
  const activated = activeCard.activatedAbility ? t(activeCard.activatedAbility.description) : undefined;
  const secondaryActivated = activeCard.secondaryActivatedAbility ? t(activeCard.secondaryActivatedAbility.description) : undefined;
  const aura = activeCard.fieldAura ? t(activeCard.fieldAura.description) : undefined;
  const yellowToken = !activeCard.collectible && activeCard.type === 'CREATURE' && activeCard.colors.includes('YELLOW');
  const addBlocked = activeDeckAction && (activeDeckAction.total >= activeDeckAction.deckLimit
    ? t('เด็คเต็มแล้ว', 'Deck is full')
    : activeDeckAction.copies >= activeDeckAction.copyLimit
      ? t('ครบจำนวนซ้ำของการ์ดใบนี้แล้ว', 'Copy limit reached')
      : undefined);
  const type = {
    CREATURE: t('ครีเชอร์', 'Creature'), INSTANT: t('เวทฉับพลัน', 'Instant'),
    SORCERY: t('เวทมนตร์', 'Sorcery'), FIELD: t('ฟิลด์', 'Field'), ALTAR: t('แท่นบูชา', 'Altar'), RELIC: t('รีลิก', 'Relic'),
  }[activeCard.type];
  const cardSetBadge = activeCard.cardSet === 'STANDARD'
    ? { label: t('มาตรฐาน', 'Standard'), className: 'border-emerald-400/50 bg-emerald-950/70 text-emerald-200' }
    : activeCard.cardSet === 'CAMPAIGN'
      ? { label: t('แคมเปญ', 'Campaign'), className: 'border-indigo-400/50 bg-indigo-950/70 text-indigo-200' }
      : undefined;

  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (typeof element.showModal === 'function') element.showModal();
    else element.setAttribute('open', '');
    heading.current?.focus({ preventScroll: true });
    return () => { if (element.open && typeof element.close === 'function') element.close(); };
  }, []);

  const handleInspectRelated = (target: CardDefinition) => {
    if (target.id === activeCard.id) return;
    setNavStack((prev) => [...prev, target]);
    dialog.current?.scrollTo?.({ top: 0, behavior: 'smooth' });
    heading.current?.focus({ preventScroll: true });
  };

  const handleBack = () => {
    setNavStack((prev) => prev.slice(0, -1));
    dialog.current?.scrollTo?.({ top: 0, behavior: 'smooth' });
    heading.current?.focus({ preventScroll: true });
  };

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
            {previousCard && (
              <button
                type="button"
                onClick={handleBack}
                className="mb-1.5 inline-flex items-center gap-1 rounded-md border border-tavern-gold/40 bg-black/35 px-2 py-0.5 text-xs font-semibold text-amber-200 hover:bg-black/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tavern-gold-bright"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="truncate">
                  {t(`กลับไปที่ ${cardText(locale, previousCard).name}`, `Back to ${cardText(locale, previousCard).name}`)}
                </span>
              </button>
            )}
            <div className="flex flex-wrap items-center gap-1.5">
              <p className="text-xs font-bold text-tavern-gold-bright">{type} · {activeCard.rarity ?? 'Common'}</p>
              {cardSetBadge && (
                <span className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-bold leading-none ${cardSetBadge.className}`}>
                  {cardSetBadge.label}
                </span>
              )}
            </div>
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
            <CardView card={activeCard} size="lg" paintedFrame readOnlyPreview className="deck-card-detail__face" />
          </div>
          <section aria-labelledby="deck-card-detail-rules" className="deck-card-detail__effects">
            <div className="deck-card-detail__effects-header">
              <h3 id="deck-card-detail-rules" className="text-sm font-bold text-tavern-gold-bright">
                {t('เอฟเฟกต์การ์ด', 'Card effects')}
              </h3>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                <span className="font-bold">{t('ค่าร่าย', 'Cost')}</span>
                <ManaCostPips manaCost={activeCard.manaCost} size="sm" />
                {activeCard.type === 'CREATURE' && (
                  <span className="font-semibold tabular-nums">{activeCard.attack} ATK · {activeCard.health} HP</span>
                )}
              </div>
            </div>
            {description ? <p>{description}</p> : !activated && !aura && (
              <p>{t('ไม่มีความสามารถเพิ่มเติม', 'No additional abilities')}</p>
            )}
            {activated && !description.includes(activated) && (
              <p>
                <strong>
                  {activeCard.secondaryActivatedAbility && activeCard.activatedAbility?.name
                    ? `${t('ความสามารถ 1', 'Ability 1')} (${t(activeCard.activatedAbility.name)})`
                    : t('ความสามารถกดใช้', 'Activated ability')}
                  :{' '}
                </strong>
                {activated}
              </p>
            )}
            {secondaryActivated && !description.includes(secondaryActivated) && (
              <p>
                <strong>
                  {activeCard.secondaryActivatedAbility?.name
                    ? `${t('ความสามารถ 2', 'Ability 2')} (${t(activeCard.secondaryActivatedAbility.name)})`
                    : t('ความสามารถกดใช้ 2', 'Activated ability 2')}
                  :{' '}
                </strong>
                {secondaryActivated}
              </p>
            )}
            {aura && !description.includes(aura) && (
              <p><strong>{t('ออร่าสนาม', 'Field aura')}: </strong>{aura}</p>
            )}
            {(activeCard.combatWear || yellowToken) && (
              <p><strong>{t('สึกหรอ', 'Combat Wear')}: </strong>
                {activeCard.combatWear
                  ? `ATK ${activeCard.combatWear.attackDelta} / DEF ${activeCard.combatWear.healthDelta}`
                  : t('สุ่ม ATK −1 หรือ DEF −1 เมื่อสร้างโทเคน', 'Rolls either ATK −1 or DEF −1 when summoned')}
              </p>
            )}
          </section>
          <ComboRecipePanel
            card={activeCard}
            onInspectCard={handleInspectRelated}
            getCardDeckAction={getCardDeckAction}
          />
          <RelatedCardsPanel
            card={activeCard}
            onInspectCard={handleInspectRelated}
          />
        </div>
        {activePracticeHandler && (
          <footer className="deck-card-detail__actions">
            <p className="text-xs text-tavern-parchment/80">
              {t('มานาพร้อมและมีเป้าทดสอบ ไม่กระทบเด็คจริง', 'Mana and targets are ready. Your decks stay unchanged.')}
            </p>
            <button type="button" onClick={activePracticeHandler}
              className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg border border-amber-300/75 bg-amber-300 px-4 py-2 text-sm font-bold text-amber-950 hover:bg-amber-200 focus-visible:ring-2 focus-visible:ring-amber-100">
              <Swords className="h-4 w-4" aria-hidden="true" />
              {t('ลองการ์ด', 'Try card')}
            </button>
          </footer>
        )}
        {activeDeckAction && (
          <footer className="deck-card-detail__actions">
            <div className="min-w-0 text-xs text-tavern-parchment/80" aria-live="polite" aria-atomic="true">
              <p>{t('ใบนี้ในเด็ค', 'Copies in deck')}: <strong>{activeDeckAction.copies}/{activeDeckAction.copyLimit}</strong>
                {' · '}{t('เด็ค', 'Deck')}: <strong>{activeDeckAction.total}/{activeDeckAction.deckLimit}</strong></p>
              {addBlocked && <p className="mt-0.5 text-tavern-gold-bright">{addBlocked}</p>}
            </div>
            <button type="button" disabled={Boolean(addBlocked)} onClick={activeDeckAction.onAdd}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-amber-300/75 bg-amber-300 px-4 py-2 text-sm font-bold text-amber-950 shadow-md enabled:hover:bg-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-100 disabled:opacity-45">
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t('เพิ่มเข้าเด็ค', 'Add to deck')}
            </button>
          </footer>
        )}
      </article>
    </dialog>
  );
}
