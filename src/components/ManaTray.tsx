import React from 'react';
import { AlertTriangle, Layers } from 'lucide-react';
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
}

const COLOR_NOTATION: Record<ManaColor, string> = {
  YELLOW: 'Y',
  WHITE: 'W',
  BLUE: 'U',
  BLACK: 'B',
  RED: 'R',
  GREEN: 'G',
  GRAY: 'C',
};

const GEM_STYLE: Record<ManaColor, string> = {
  YELLOW: 'from-yellow-200 via-amber-400 to-amber-600 border-yellow-100 text-amber-950',
  WHITE: 'from-white via-slate-100 to-slate-400 border-white text-slate-900',
  BLUE: 'from-cyan-300 via-sky-500 to-blue-700 border-sky-200 text-white',
  BLACK: 'from-purple-300 via-purple-600 to-purple-950 border-purple-200 text-white',
  RED: 'from-orange-300 via-red-500 to-rose-800 border-red-200 text-white',
  GREEN: 'from-emerald-300 via-green-500 to-emerald-800 border-emerald-200 text-white',
  GRAY: 'from-slate-200 via-slate-400 to-slate-700 border-slate-100 text-slate-950',
};

export const ManaTray: React.FC<ManaTrayProps> = ({
  manaPool,
  maxManaPool,
  deckCount,
  fatigueCounter,
  compact = false,
  playerId = 'player',
  showDeck = true,
}) => {
  const { isMobile, isCompactLandscape } = useViewportMode();
  const isCompact = compact || isMobile || isCompactLandscape;
  const totalAvailable = getTotalAvailableMana(manaPool);
  const totalMax = getTotalAvailableMana(maxManaPool);

  return (
    <div
      data-board-side={playerId}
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
        <div
          className={`${
            isCompact ? 'w-4 h-4 text-[9px]' : 'w-5 h-5 text-[10px]'
          } rounded-full bg-gradient-to-br from-cyan-300 to-blue-700 border border-amber-300 flex items-center justify-center font-display font-extrabold text-white shadow-[0_0_10px_rgba(56,189,248,0.55)]`}
        >
          M
        </div>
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
        className="flex items-center gap-1 flex-wrap"
        aria-label={`มานารวม ${totalAvailable} จาก ${totalMax}`}
      >
        {MANA_COLOR_ORDER.map((color) => {
          const avail = manaPool[color] ?? 0;
          const max = maxManaPool[color] ?? 0;
          const def = getColorDef(color);

          return (
            <div
              key={color}
              data-board-side={playerId}
              data-land-color={color}
              title={`${def.name} (${def.nameEn}): ${avail}/${max}`}
              className={`flex items-center gap-0.5 rounded-full border font-bold tabular-nums transition-opacity ${
                isCompact ? 'px-1 py-0 text-[9px]' : 'px-1.5 py-0.5 text-[10px]'
              } ${
                avail > 0
                  ? `bg-gradient-to-br ${GEM_STYLE[color]} shadow-sm`
                  : max > 0
                  ? 'bg-stone-900/90 border-stone-500/80 text-stone-300 opacity-85'
                  : 'bg-stone-950/75 border-stone-800/80 text-stone-500 opacity-60'
              }`}
            >
              <span className="font-display">{COLOR_NOTATION[color]}</span>
              <span>
                {avail}/{max}
              </span>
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
              title={`เหลือการ์ดในเด็ค ${deckCount} ใบ`}
            >
              <Layers className="w-3.5 h-3.5 text-tavern-gold" />
              <span className="font-semibold tabular-nums text-[11px]">{deckCount}</span>
            </div>
          ) : (
            <div
              className="flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-rose-950/90 border border-rose-500/60 text-rose-200 text-[10px] font-bold animate-pulse"
              title="เด็คหมดแล้ว! จะโดนดาเมจความล้า (Fatigue) เมื่อจั่วการ์ด"
            >
              <AlertTriangle className="w-3 h-3 text-rose-400" />
              <span>ล้า {fatigueCounter + 1}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
