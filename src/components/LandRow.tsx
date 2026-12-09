import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, Check, Sun, Droplets, Skull, Flame, Sprout, Gem, Sparkle } from 'lucide-react';
import type { ManaColor } from '@/engine/types';
import { getColorDef, getTurnManaGain, MANA_COLOR_ORDER } from '@/engine';

export interface ManaColorPickerStripProps {
  visible: boolean;
  ornate?: boolean;
  deckColors: ManaColor[];
  roundNumber: number;
  autoPickPrimaryMana: boolean;
  onPickColor: (color: ManaColor) => void;
  onToggleAutoPick: (val: boolean) => void;
}

const ORB_GRADIENT: Record<ManaColor, string> = {
  YELLOW: 'from-yellow-200 via-amber-400 to-amber-700 border-yellow-200 text-amber-950 shadow-[0_0_16px_rgba(250,204,21,0.55)]',
  WHITE: 'from-white via-slate-100 to-slate-400 border-white text-slate-900 shadow-[0_0_16px_rgba(248,250,252,0.55)]',
  BLUE: 'from-cyan-200 via-sky-500 to-blue-800 border-sky-200 text-white shadow-[0_0_16px_rgba(56,189,248,0.55)]',
  BLACK: 'from-fuchsia-300 via-purple-600 to-purple-950 border-purple-300 text-purple-50 shadow-[0_0_16px_rgba(168,85,247,0.55)]',
  RED: 'from-orange-300 via-red-500 to-rose-900 border-red-200 text-white shadow-[0_0_16px_rgba(239,68,68,0.55)]',
  GREEN: 'from-lime-200 via-emerald-500 to-green-900 border-emerald-200 text-white shadow-[0_0_16px_rgba(34,197,94,0.55)]',
  GRAY: 'from-slate-200 via-slate-400 to-slate-700 border-slate-200 text-slate-950 shadow-[0_0_16px_rgba(148,163,184,0.55)]',
};

const MANA_ICON = { YELLOW: Sun, WHITE: Sparkle, BLUE: Droplets, BLACK: Skull, RED: Flame, GREEN: Sprout, GRAY: Gem };

const ORB_SHORT: Record<ManaColor, string> = {
  YELLOW: 'Y',
  WHITE: 'W',
  BLUE: 'U',
  BLACK: 'B',
  RED: 'R',
  GREEN: 'G',
  GRAY: 'C',
};

export const ManaColorPickerStrip: React.FC<ManaColorPickerStripProps> = ({
  visible,
  ornate = false,
  deckColors,
  roundNumber,
  autoPickPrimaryMana,
  onPickColor,
  onToggleAutoPick,
}) => {
  const turnGain = getTurnManaGain(roundNumber);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, y: 10, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 8, scale: 0.96 }}
          transition={{ duration: 0.16 }}
          onClick={(e) => e.stopPropagation()}
          className="z-30 flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 max-w-[calc(100vw-16px)] px-2.5 sm:px-3.5 py-2 rounded-2xl bg-slate-950/95 border border-amber-400/85 shadow-[0_0_26px_rgba(245,158,11,0.42)] backdrop-blur-md pointer-events-auto"
        >
          <div className="flex items-center gap-1.5 pr-2 border-r border-amber-400/30">
            <Sparkles className="w-3.5 h-3.5 text-amber-300 animate-pulse" />
            <span className="text-[11px] font-bold text-amber-200 whitespace-nowrap">
              เลือกสีมานา
            </span>
            <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-stone-950 font-display font-extrabold text-[10px] leading-none tabular-nums">
              +{turnGain}
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap justify-center">
            {MANA_COLOR_ORDER.map((color) => {
              const isDeckColor = deckColors.includes(color);
              const def = getColorDef(color);
              const ManaIcon = MANA_ICON[color];

              return (
                <button
                  key={color}
                  type="button"
                  data-board-side="player"
                  data-land-color={color}
                  data-starter-mana={ornate ? 'true' : undefined}
                  onClick={() => onPickColor(color)}
                  title={`เลือกมานาสี${def.name} (${def.nameEn}) +${turnGain}`}
                  aria-label={`เลือกมานาสี${def.name} (+${turnGain})`}
                  className={`group relative flex flex-col items-center gap-0.5 px-1.5 py-1 rounded-xl border transition-all hover:-translate-y-1 hover:scale-105 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 cursor-pointer ${
                    isDeckColor
                      ? 'border-amber-300/90 bg-amber-950/45 ring-1 ring-amber-300/60'
                      : 'border-stone-700/80 bg-stone-900/75 opacity-90 hover:opacity-100 hover:border-amber-400/60'
                  }`}
                >
                  <div
                    className={`relative w-8 h-8 rounded-full border-2 bg-gradient-to-br flex items-center justify-center font-display font-black text-xs transition-transform group-hover:scale-105 ${ORB_GRADIENT[color]}`}
                  >
                    {ornate ? <ManaIcon className="h-[21px] w-[21px] drop-shadow-sm" aria-hidden="true"/> : <span className="drop-shadow-sm">{ORB_SHORT[color]}</span>}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute top-1 left-1.5 w-2.5 h-1.5 rounded-full bg-white/55 blur-[0.5px] -rotate-12"
                    />
                  </div>
                  <span className="text-[9px] font-bold text-tavern-parchment leading-none">
                    {def.name}
                  </span>
                  {isDeckColor && (
                    <span
                      aria-hidden="true"
                      className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-300 border border-stone-950 shadow-[0_0_8px_rgba(253,224,71,0.95)]"
                    />
                  )}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={autoPickPrimaryMana}
            onClick={() => onToggleAutoPick(!autoPickPrimaryMana)}
            className={`ml-0.5 sm:ml-1 flex items-center gap-1 px-2.5 py-1.5 sm:py-1 min-h-[40px] sm:min-h-0 rounded-lg border text-[10px] font-bold transition-colors cursor-pointer ${
              autoPickPrimaryMana
                ? 'bg-emerald-900/80 border-emerald-400 text-emerald-100'
                : 'bg-stone-900/80 border-stone-600 text-stone-300 hover:border-amber-400/60'
            }`}
            title="เลือกสีมานาหลักของเด็คให้อัตโนมัติเมื่อเริ่มเทิร์น"
          >
            <span
              className={`w-3 h-3 rounded flex items-center justify-center border ${
                autoPickPrimaryMana
                  ? 'bg-emerald-400 border-emerald-200 text-stone-950'
                  : 'border-stone-500'
              }`}
            >
              {autoPickPrimaryMana && <Check className="w-2.5 h-2.5 stroke-[3]" />}
            </span>
            <span>Auto-Pick สีหลัก</span>
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
