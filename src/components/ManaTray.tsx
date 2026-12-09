import { useLocale } from '../i18n/Locale';
import { ManaCrest } from './ManaCrest';
import React from 'react';
import { AlertTriangle, Layers } from '@/components/ArcaneIcons';
import type { ManaColor, ManaPool, PlayerId } from '@/engine/types';
import { getColorDef, getTotalAvailableMana, MANA_COLOR_ORDER } from '@/engine';
import { useViewportMode } from '@/hooks/useViewportMode';

export interface ManaTrayProps {
  manaPool: ManaPool;
  maxManaPool: ManaPool;
  deckCount: number;
  fatigueCounter: number;
  compact?: boolean;
  playerId?: PlayerId;
  showDeck?: boolean;
  onPickColor?: (color: ManaColor) => void;
}

export const ManaTray: React.FC<ManaTrayProps> = ({
  manaPool,
  maxManaPool,
  deckCount,
  fatigueCounter,
  compact = false,
  playerId = 'player',
  showDeck = true,
  onPickColor,
}) => {
  const { t } = useLocale();
  const { isMobile, isCompactLandscape } = useViewportMode();
  const isCompact = compact || isMobile || isCompactLandscape;
  const totalAvailable = getTotalAvailableMana(manaPool);
  const totalMax = getTotalAvailableMana(maxManaPool);

  return (
    <div
      data-board-side={playerId}
      data-mana-tray
      data-mana-pick={onPickColor ? 'true' : undefined}
      className={`tavern-counter flex items-center gap-1.5 rounded-2xl bg-slate-950/85 border border-amber-500/45 shadow-inner backdrop-blur-sm ${
        isCompact ? 'px-2 py-0.5' : 'px-2.5 py-1 gap-2'
      }`}
    >
      {/* Total Available / Max Mana */}
      <div
        className={`flex items-center gap-1 ${
          isCompact ? 'pr-1.5' : 'pr-2'
        } border-r border-amber-500/25`}
      >
        <ManaCrest color="TOTAL" className={isCompact ? 'w-4 h-4' : 'w-5 h-5'} title={t("มานารวม")} />
        <span
          className={`font-display font-extrabold text-sky-200 tabular-nums ${
            isCompact ? 'text-[11px]' : 'text-xs'
          }`}
        >
          {totalAvailable}/{totalMax}
        </span>
      </div>

      {/* All 7 Color Mana Gems */}
      <div
        className="flex items-center gap-1 flex-wrap min-w-0"
        aria-label={t(`มานารวม ${totalAvailable} จาก ${totalMax}`, `Total Mana: ${totalAvailable} of ${totalMax}`)}
      >
        {onPickColor && <span className="mana-tray__hint">{t("แตะสีเพื่อรับมานา")}</span>}
        {MANA_COLOR_ORDER.map((color) => {
          const avail = manaPool[color] ?? 0;
          const max = maxManaPool[color] ?? 0;
          const def = getColorDef(color);

          const contents = (
            <>
              <ManaCrest color={color} className={isCompact ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
              <span>{avail}/{max}</span>
            </>
          );
          const title = t(`${def.name} (${def.nameEn}): ${avail}/${max}`, `${def.nameEn}: ${avail}/${max}`);
          const data = { 'data-board-side': playerId, 'data-land-color': color };
          return onPickColor ? (
            <button
              key={color}
              type="button"
              {...data}
              className="mana-tray__choice font-bold tabular-nums"
              title={t(`แตะเพื่อรับมานาสี${def.name} • ${title}`, `Tap to gain ${def.nameEn} Mana • ${title}`)}
              aria-label={t(`รับมานาสี${def.name} จากแถบมานา`, `Gain ${def.nameEn} Mana`)}
              onClick={() => onPickColor(color)}
            >
              {contents}
            </button>
          ) : (
            <div
              key={color}
              {...data}
              title={title}
              className={`flex items-center gap-0.5 rounded-full border font-bold tabular-nums transition-opacity ${
                isCompact ? 'px-1 py-0 text-[9px]' : 'px-1.5 py-0.5 text-[10px]'
              } ${
                avail > 0
                  ? 'bg-[#2b2334] border-amber-200/35 text-amber-50 shadow-sm'
                  : max > 0
                  ? 'bg-stone-900/90 border-stone-500/80 text-stone-300 opacity-85'
                  : 'bg-stone-950/75 border-stone-800/80 text-stone-500 opacity-60'
              }`}
            >
              {contents}
            </div>
          );
        })}
      </div>

      {/* Deck & Fatigue Indicator */}
      {showDeck && (
        <div className="pl-1.5 border-l border-amber-500/25 flex items-center gap-1 text-xs">
          {deckCount > 0 ? (
            <div
              className="flex items-center gap-1 text-tavern-parchment/85"
              title={t(`เหลือการ์ดในเด็ค ${deckCount} ใบ`, `${deckCount} cards left in deck`)}
            >
              <Layers className="w-3.5 h-3.5 text-tavern-gold" />
              <span className="font-semibold tabular-nums text-[11px]">{deckCount}</span>
            </div>
          ) : (
            <div
              className="flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-rose-950/90 border border-rose-500/60 text-rose-200 text-[10px] font-bold animate-pulse"
              title={t("เด็คหมดแล้ว! จะโดนดาเมจความล้า (Fatigue) เมื่อจั่วการ์ด")}
            >
              <AlertTriangle className="w-3 h-3 text-rose-400" />
              <span>{t("ล้า") + " "}{fatigueCounter + 1}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
