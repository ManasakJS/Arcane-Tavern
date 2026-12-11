import { cardText, useLocale } from '../i18n/Locale';
import React, { useEffect, useId, useRef, useState } from 'react';
import { ScrollText, ChevronRight, ChevronLeft, Layers, X } from '@/components/ArcaneIcons';
import { useGameStore } from '@/store/useGameStore';
import { findCardDef } from '@/engine';
import { CardView } from './CardView';

export const ActionLog: React.FC<{ embedded?: boolean }> = ({ embedded = false }) => {
  const { locale, t } = useLocale();
  const actionLog = useGameStore((s) => s.actionLog);
  const isOnline = useGameStore((s) => s.gameMode === 'ONLINE');
  const [open, setOpen] = useState(false);
  const [hoveredId, setHoveredId] = useState<string>();
  const [pinnedId, setPinnedId] = useState<string>();
  const listRef = useRef<HTMLDivElement>(null);
  const previewId = useId();

  const lastEntryId = actionLog[actionLog.length - 1]?.id;
  const activeEntry = actionLog.find((entry) => entry.id === (pinnedId ?? hoveredId));
  const card = activeEntry?.previewCardId ? findCardDef(activeEntry.previewCardId) : undefined;

  useEffect(() => {
    const list = listRef.current;
    if (open && list) list.scrollTop = list.scrollHeight;
  }, [open, lastEntryId]);

  const dismiss = () => {
    setHoveredId(undefined);
    setPinnedId(undefined);
  };

  return (
    <div
      className={embedded ? 'phone-action-log relative flex items-center' : 'fixed left-2 top-[104px] z-30 flex items-start'}
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && card) {
          event.stopPropagation();
          dismiss();
        } else if (event.key === 'Escape' && open) {
          event.stopPropagation();
          setOpen(false);
        }
      }}
    >
      {open && (
        <aside
          aria-label={t("บันทึกการต่อสู้ (Action Log)")}
          className="phone-action-log-panel tavern-dialog flex max-h-[min(54dvh,calc(100dvh-112px))] w-[min(18rem,calc(100vw-4rem))] flex-col overflow-hidden rounded-2xl border-2 bg-tavern-wood/95 mr-1"
        >
          <div className="px-3 py-2 border-b border-tavern-gold/30 flex items-center justify-between bg-black/25">
            <div className="flex items-center gap-1.5 text-xs font-bold text-tavern-gold-bright">
              <ScrollText className="w-4 h-4" />
              <span>{t("บันทึกการต่อสู้ / Action Log")}</span>
            </div>
            <span className="text-[10px] text-tavern-parchment/60">{actionLog.length}</span>
          </div>

          <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto tavern-scroll p-2 space-y-1.5 text-xs">
            {actionLog.length === 0 ? (
              <p className="text-tavern-parchment/50 text-center py-6">{t("ยังไม่มีเหตุการณ์ในแมตช์นี้")}</p>
            ) : (
              actionLog.map((entry) => {
                const relatedCard = entry.previewCardId ? findCardDef(entry.previewCardId) : undefined;
                return (
                  <div
                    key={entry.id}
                    onPointerEnter={relatedCard ? (event) => {
                      if (event.pointerType === 'mouse') setHoveredId(entry.id);
                    } : undefined}
                    onPointerLeave={relatedCard ? () => setHoveredId((id) => id === entry.id ? undefined : id) : undefined}
                    className={`rounded-lg border leading-snug ${
                      entry.playerId === 'player'
                        ? 'bg-emerald-950/35 border-emerald-700/40'
                        : 'bg-rose-950/35 border-rose-700/40'
                    } ${relatedCard ? 'hover:border-tavern-gold/70' : ''}`}
                  >
                    <div className="flex items-center justify-between px-2 pt-1.5 text-[10px] text-tavern-gold/90">
                      <span>{entry.playerId === 'player' ? t("คุณ") : isOnline ? t("คู่ต่อสู้") : 'AI'}</span>
                      <span>Turn {entry.turn}</span>
                    </div>
                    {relatedCard ? (
                      <button
                        type="button"
                        className="flex w-full items-start justify-between gap-2 rounded-lg px-2 pb-1.5 pt-0.5 text-start text-tavern-parchment"
                        aria-label={t(`ดูการ์ด ${relatedCard.name}: ${t(entry.text, entry.textEn)}`, `View ${relatedCard.nameEn}: ${entry.textEn ?? entry.text}`)}
                        aria-expanded={card !== undefined && activeEntry?.id === entry.id}
                        aria-controls={card && activeEntry?.id === entry.id ? previewId : undefined}
                        onFocus={(event) => {
                          if (event.currentTarget.matches(':focus-visible')) setHoveredId(entry.id);
                        }}
                        onBlur={() => setHoveredId((id) => id === entry.id ? undefined : id)}
                        onClick={() => {
                          setHoveredId(undefined);
                          setPinnedId((id) => id === entry.id ? undefined : entry.id);
                        }}
                      >
                        <span>{t(entry.text, entry.textEn)}</span>
                        <Layers aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-tavern-gold-bright" />
                      </button>
                    ) : (
                      <p className="px-2 pb-1.5 pt-0.5 text-tavern-parchment">{t(entry.text, entry.textEn)}</p>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </aside>
      )}

      <button
        type="button"
        onClick={() => { dismiss(); setOpen(!open); }}
        aria-label={open ? t("ซ่อนบันทึกการต่อสู้") : t("เปิดบันทึกการต่อสู้")}
        aria-expanded={open}
        className="phone-action-log-toggle flex items-center gap-1 px-2 py-2.5 rounded-xl bg-tavern-wood/90 border border-tavern-gold/60 text-tavern-gold-bright hover:bg-tavern-wood-light shadow-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-tavern-gold-bright"
      >
        <ScrollText className="w-4 h-4" />
        {!embedded && (open ? <ChevronLeft className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />)}
      </button>

      {open && card && (
        <section
          id={previewId}
          aria-label={t(`ตัวอย่างการ์ด ${cardText(locale, card).name}`, `Preview card: ${cardText(locale, card).name}`)}
          className={`phone-action-log-preview tavern-dialog absolute left-0 top-0 z-10 max-h-[calc(100dvh-112px)] w-52 overflow-auto rounded-xl border p-2 shadow-xl sm:left-full sm:ml-2 ${pinnedId ? '' : 'pointer-events-none'}`}
        >
          {pinnedId && (
            <button
              type="button"
              aria-label={t("ปิดตัวอย่างการ์ด")}
              className="absolute right-1 top-1 z-10 rounded-lg border border-tavern-gold/60 bg-stone-950 p-2 text-tavern-gold-bright"
              onClick={dismiss}
            >
              <X className="h-4 w-4" />
            </button>
          )}
          <div className={`flex justify-center ${pinnedId ? 'pt-5' : ''}`}>
            <CardView card={card} paintedFrame size="md" />
          </div>
          <p className="mt-2 px-1 text-xs text-tavern-parchment">{cardText(locale, card).description}</p>
        </section>
      )}
    </div>
  );
};
