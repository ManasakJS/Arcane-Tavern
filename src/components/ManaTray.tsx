import React from 'react';
import { AlertTriangle, Layers } from 'lucide-react';
import type { ManaColor, ManaPool } from '@/engine/types';
import { getColorDef, getTotalAvailableMana, MANA_COLOR_ORDER } from '@/engine';
import { useViewportMode } from '@/hooks/useViewportMode';

export interface ManaTrayProps {
  manaPool: ManaPool;
  maxManaPool: ManaPool;
  deckCount: number;
  fatigueCounter: number;
  compact?: boolean;
}

const COLOR_NOTATION: Record<ManaColor, string> = {
  WHITE: 'W',
  BLUE: 'U',
  BLACK: 'B',
  RED: 'R',
  GREEN: 'G',
};

const GEM_STYLE: Record<ManaColor, string> = {
  WHITE: 'from-amber-100 via-amber-300 to-amber-500 border-amber-100 text-amber-950',
  BLUE: 'from-cyan-300 via-sky-500 to-blue-700 border-sky-200 text-white',
  BLACK: 'from-purple-300 via-purple-600 to-purple-950 border-purple-200 text-white',
  RED: 'from-orange-300 via-red-500 to-rose-800 border-red-200 text-white',
  GREEN: 'from-emerald-300 via-green-500 to-emerald-800 border-emerald-200 text-white',
};

export const ManaTray: React.FC<ManaTrayProps> = ({
  manaPool,
  maxManaPool,
  deckCount,
  fatigueCounter,
  compact = false,
}) => {
  const { isMobile, isCompactLandscape } = useViewportMode();
  const isCompact = compact || isMobile || isCompactLandscape;
  const totalAvailable = getTotalAvailableMana(manaPool);
  const totalMax = getTotalAvailableMana(maxManaPool);
  const activeColors = MANA_COLOR_ORDER.filter(
    (c) => (maxManaPool[c] ?? 0) > 0 || (manaPool[c] ?? 0) > 0,
  );

  return (
    <div
      className={`tavern-counter flex items-center gap-2 rounded-2xl bg-slate-950/85 border border-amber-500/45 shadow-inner backdrop-blur-sm ${
        isCompact ? 'px-2 py-1' : 'px-3 py-1.5 gap-2.5'
      }`}
    >
      {/* Total Available / Max Mana */}
      <div className={`flex items-center gap-1.5 ${isCompact ? 'pr-1.5' : 'pr-2'} border-r border-amber-500/25`}>
        <div
          className={`${
            isCompact ? 'w-5 h-5 text-[10px]' : 'w-6 h-6 text-[11px]'
          } rounded-full bg-gradient-to-br from-cyan-300 to-blue-700 border border-amber-300 flex items-center justify-center font-display font-extrabold text-white shadow-[0_0_10px_rgba(56,189,248,0.55)]`}
        >
          M
        </div>
        <span
          className={`font-display font-extrabold text-sky-200 tabular-nums ${
            isCompact ? 'text-xs' : 'text-sm'
          }`}
        >
          {totalAvailable}/{totalMax}
        </span>
      </div>

      {/* Per-Color Mana Pips */}
      <div className="hidden md:flex items-center gap-1.5" aria-label={`มานารวม ${totalAvailable} จาก ${totalMax}`}>
        {activeColors.length === 0 ? (
          <span className="text-[10px] text-stone-400 italic">0 Mana</span>
        ) : (
          activeColors.map((color) => {
            const avail = manaPool[color] ?? 0;
            const max = maxManaPool[color] ?? 0;
            const def = getColorDef(color);

            return (
              <div
                key={color}
                title={`${def.name} (${def.nameEn}): ${avail}/${max}`}
                className={`flex items-center gap-1 px-1.5 py-0.5 rounded-full border text-[10px] font-bold tabular-nums ${
                  avail > 0
                    ? `bg-gradient-to-br ${GEM_STYLE[color]} shadow-sm`
                    : 'bg-stone-900/85 border-stone-700 text-stone-400'
                }`}
              >
                <span className="font-display">{COLOR_NOTATION[color]}</span>
                <span>
                  {avail}/{max}
                </span>
              </div>
            );
          })
        )}
      </div>

      {/* Deck & Fatigue Indicator */}
      <div className="pl-2 border-l border-amber-500/25 flex items-center gap-1.5 text-xs">
        {deckCount > 0 ? (
          <div
            className="flex items-center gap-1 text-tavern-parchment/85"
            title={`เหลือการ์ดในเด็ค ${deckCount} ใบ`}
          >
            <Layers className="w-3.5 h-3.5 text-tavern-gold" />
            <span className="font-semibold tabular-nums">{deckCount}</span>
          </div>
        ) : (
          <div
            className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-950/90 border border-rose-500/60 text-rose-200 text-[11px] font-bold animate-pulse"
            title="เด็คหมดแล้ว! จะโดนดาเมจความล้า (Fatigue) เมื่อจั่วการ์ด"
          >
            <AlertTriangle className="w-3 h-3 text-rose-400" />
            <span>ล้า {fatigueCounter + 1}</span>
          </div>
        )}
      </div>
    </div>
  );
};
