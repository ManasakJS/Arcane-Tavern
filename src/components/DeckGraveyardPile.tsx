import { useLocale } from '../i18n/Locale';
import React from 'react';
import { AlertTriangle, Skull } from '@/components/ArcaneIcons';
import type { CardInstance, PlayerId } from '@/engine/types';
import { findCardDef } from '@/engine';
import { CARD_BACK_URL } from '@/assets/mtga';
import { useViewportMode } from '@/hooks/useViewportMode';
import { CardArtSvg } from './CardArtSvg';
import type { ScreenRect } from './arena3d';

export interface DeckGraveyardPileProps {
  playerId: PlayerId;
  deckCount: number;
  graveyard: CardInstance[];
  onOpenGraveyard: (playerId: PlayerId) => void;
  compact?: boolean;
  opponentNameOverride?: string;
  projectedOverlay?: {
    deckRect: ScreenRect;
    graveyardRect: ScreenRect;
  };
}

export const DeckGraveyardPile: React.FC<DeckGraveyardPileProps> = ({
  playerId,
  deckCount,
  graveyard,
  onOpenGraveyard,
  compact = false,
  opponentNameOverride,
  projectedOverlay,
}) => {
  const { t } = useLocale();
  const { isCompactLandscape } = useViewportMode();
  const isCompact = compact || isCompactLandscape;
  const pileSize = isCompactLandscape
    ? 'w-8 h-9'
    : isCompact
    ? 'w-10 h-12'
    : 'w-12 h-16';

  const topGraveCard = graveyard.length > 0 ? graveyard[graveyard.length - 1] : null;
  const topGraveDef = topGraveCard ? findCardDef(topGraveCard.cardId) : null;
  const sideLabel =
    playerId === 'player'
      ? t("ของคุณ")
      : opponentNameOverride
      ? t(`ของ ${opponentNameOverride}`, `${opponentNameOverride}’s`)
      : t("ของ AI");

  if (projectedOverlay) {
    const { deckRect, graveyardRect } = projectedOverlay;
    return (
      <>
        <div
          data-board-side={playerId}
          data-deck-owner={playerId}
          title={t(`กองการ์ด${sideLabel}: เหลือ ${deckCount} ใบ`, `${sideLabel} Deck: ${deckCount} cards left`)}
          aria-label={t(`กองการ์ด${sideLabel} ${deckCount} ใบ`, `${sideLabel} Deck: ${deckCount} cards left`)}
          style={{
            left: deckRect.left,
            top: deckRect.top,
            width: deckRect.width,
            height: deckRect.height,
          }}
          className="pointer-events-auto absolute z-20 rounded-lg select-none"
        >
          {deckCount === 0 && (
            <div className="w-full h-full rounded-lg border-2 border-rose-500/80 bg-rose-950/60 flex flex-col items-center justify-center text-rose-300">
              <AlertTriangle className="w-4 h-4 animate-pulse" />
              <span className="text-[8px] font-bold mt-0.5">{t("หมด")}</span>
            </div>
          )}
          <span
            className={`absolute -bottom-1 -right-1 px-1.5 py-0 rounded-full text-[10px] font-display font-extrabold tabular-nums border shadow-md ${
              deckCount === 0
                ? 'bg-rose-800 border-rose-300 text-white'
                : 'bg-black/90 border-amber-400/80 text-amber-200'
            }`}
          >
            {deckCount}
          </span>
        </div>

        <button
          type="button"
          data-board-side={playerId}
          data-graveyard-owner={playerId}
          onClick={(e) => {
            e.stopPropagation();
            onOpenGraveyard(playerId);
          }}
          title={t(`เปิดดูสุสาน${sideLabel} (${graveyard.length} ใบ)`, `Open ${sideLabel} Graveyard (${graveyard.length} cards)`)}
          aria-label={t(`เปิดสุสาน${sideLabel} ${graveyard.length} ใบ`, `Open ${sideLabel} Graveyard (${graveyard.length} cards)`)}
          style={{
            left: graveyardRect.left,
            top: graveyardRect.top,
            width: graveyardRect.width,
            height: graveyardRect.height,
          }}
          className="pointer-events-auto absolute z-20 rounded-lg select-none transition-shadow hover:ring-2 hover:ring-amber-300/80 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
        >
          {graveyard.length === 0 && (
            <div className="w-full h-full flex flex-col items-center justify-center text-stone-400/60">
              <Skull className="w-3.5 h-3.5 opacity-60" />
              <span className="text-[8px] font-semibold mt-0.5">{t("สุสาน")}</span>
            </div>
          )}
          <span className="absolute -top-1 -left-1 w-4 h-4 rounded-full bg-black/85 border border-purple-400/75 flex items-center justify-center text-purple-200 shadow">
            <Skull className="w-2.5 h-2.5" />
          </span>
          <span className="absolute -bottom-1 -right-1 px-1.5 py-0 rounded-full bg-black/90 border border-purple-400/80 text-[10px] font-display font-extrabold tabular-nums text-purple-100 shadow-md">
            {graveyard.length}
          </span>
        </button>
      </>
    );
  }

  return (
    <div
      data-board-side={playerId}
      className="relative z-20 flex items-center gap-1.5 sm:gap-2 select-none pointer-events-auto"
    >
      {/* Library (Deck Stack) */}
      <div data-deck-owner={playerId}
        title={t(`กองการ์ด${sideLabel}: เหลือ ${deckCount} ใบ`, `${sideLabel} Deck: ${deckCount} cards left`)}
        aria-label={t(`กองการ์ด${sideLabel} ${deckCount} ใบ`, `${sideLabel} Deck: ${deckCount} cards left`)}
        className={`relative ${pileSize}`}
      >
        {deckCount > 8 && (
          <div className={`absolute -top-1 -left-1 ${pileSize} rounded-lg border border-amber-700/70 bg-stone-900 shadow-md`} />
        )}
        {deckCount > 2 && (
          <div className={`absolute -top-0.5 -left-0.5 ${pileSize} rounded-lg border border-amber-600/80 bg-stone-900 shadow-md`} />
        )}

        <div
          className={`relative ${pileSize} rounded-lg overflow-hidden border-2 shadow-lg ${
            deckCount === 0
              ? 'border-rose-500/80 bg-rose-950/60'
              : 'border-amber-500/75 bg-stone-950'
          }`}
        >
          {deckCount > 0 ? (
            <img
              src={CARD_BACK_URL}
              alt="Library"
              className="w-full h-full object-cover"
              draggable={false}
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center text-rose-300">
              <AlertTriangle className="w-4 h-4 animate-pulse" />
              <span className="text-[8px] font-bold mt-0.5">{t("หมด")}</span>
            </div>
          )}

          <span
            className={`absolute bottom-0.5 right-0.5 px-1.5 py-0 rounded-full text-[10px] font-display font-extrabold tabular-nums border shadow ${
              deckCount === 0
                ? 'bg-rose-800 border-rose-300 text-white'
                : 'bg-black/90 border-amber-400/70 text-amber-200'
            }`}
          >
            {deckCount}
          </span>
        </div>
      </div>

      {/* Graveyard Pile (Clickable) */}
      <button
        type="button"
        data-graveyard-owner={playerId}
        onClick={(e) => {
          e.stopPropagation();
          onOpenGraveyard(playerId);
        }}
        title={t(`เปิดดูสุสาน${sideLabel} (${graveyard.length} ใบ)`, `Open ${sideLabel} Graveyard (${graveyard.length} cards)`)}
        aria-label={t(`เปิดสุสาน${sideLabel} ${graveyard.length} ใบ`, `Open ${sideLabel} Graveyard (${graveyard.length} cards)`)}
        className={`group relative ${pileSize} rounded-lg overflow-hidden border-2 border-purple-400/55 bg-stone-950/85 hover:border-amber-300 hover:-translate-y-0.5 transition-all shadow-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300`}
      >
        {topGraveDef ? (
          <>
            <CardArtSvg art={topGraveDef.art} cardId={topGraveDef.id} className="w-full h-full opacity-85 group-hover:opacity-100" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-black/30" />
          </>
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-stone-500">
            <Skull className="w-4 h-4 opacity-50" />
            <span className="text-[8px] font-semibold mt-0.5 opacity-60">{t("สุสาน")}</span>
          </div>
        )}

        <span className="absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-black/75 border border-purple-400/60 flex items-center justify-center text-purple-200">
          <Skull className="w-2.5 h-2.5" />
        </span>

        <span className="absolute bottom-0.5 right-0.5 px-1.5 py-0 rounded-full bg-black/90 border border-purple-400/70 text-[10px] font-display font-extrabold tabular-nums text-purple-100 shadow">
          {graveyard.length}
        </span>
      </button>
    </div>
  );
};
