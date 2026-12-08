import React from 'react';
import { AlertTriangle, Layers } from 'lucide-react';
import { MAX_MANA_CAP } from '@/engine/types';

interface ManaTrayProps {
  mana: number;
  maxMana: number;
  tempMana: number;
  deckCount: number;
  fatigueCounter: number;
}

export const ManaTray: React.FC<ManaTrayProps> = ({
  mana,
  maxMana,
  tempMana,
  deckCount,
  fatigueCounter,
}) => {
  const totalSlots = Math.max(maxMana, mana, 1);

  return (
    <div className="flex items-center gap-3 px-3 py-1.5 rounded-2xl bg-tavern-wood/90 border border-tavern-gold/50 shadow-inner">
      {/* Numeric Mana Badge */}
      <div className="flex items-center gap-1.5 pr-2 border-r border-tavern-gold/30">
        <div className="w-6 h-6 rounded-full bg-gradient-to-br from-cyan-300 to-blue-700 border border-tavern-gold-bright flex items-center justify-center text-[11px] font-display font-extrabold text-white shadow-[0_0_10px_rgba(56,189,248,0.6)]">
          M
        </div>
        <span className="font-display font-bold text-sm text-sky-200 tabular-nums">
          {mana}/{maxMana}
        </span>
        {tempMana > 0 && (
          <span
            title="มานาชั่วคราวจากเหรียญทอง"
            className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-400/40"
          >
            +{tempMana}
          </span>
        )}
      </div>

      {/* 10 Mana Crystals Bar */}
      <div className="hidden md:flex items-center gap-1" aria-label={`มานา ${mana} จาก ${maxMana}`}>
        {Array.from({ length: MAX_MANA_CAP }).map((_, idx) => {
          const isAvailable = idx < mana;
          const isTempCrystal = isAvailable && idx >= maxMana;
          const isUnlocked = idx < totalSlots;

          return (
            <div
              key={idx}
              className={`w-3.5 h-4 rotate-45 rounded-[3px] border transition-all duration-200 ${
                isTempCrystal
                  ? 'bg-gradient-to-br from-amber-300 to-amber-500 border-amber-100 shadow-[0_0_8px_rgba(251,191,36,0.9)]'
                  : isAvailable
                  ? 'bg-gradient-to-br from-cyan-300 via-sky-500 to-blue-700 border-cyan-100 shadow-[0_0_8px_rgba(56,189,248,0.85)]'
                  : isUnlocked
                  ? 'bg-slate-900/90 border-sky-800/70'
                  : 'bg-black/40 border-tavern-gold/15 opacity-40'
              }`}
            />
          );
        })}
      </div>

      {/* Deck & Fatigue Indicator */}
      <div className="pl-2 border-l border-tavern-gold/30 flex items-center gap-1.5 text-xs">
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
