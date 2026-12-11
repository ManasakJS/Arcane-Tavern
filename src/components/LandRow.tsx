import { useLocale } from '../i18n/Locale';
import { ManaCrest } from './ManaCrest';
import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, Check } from '@/components/ArcaneIcons';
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

export const ManaColorPickerStrip: React.FC<ManaColorPickerStripProps> = ({
  visible,
  ornate = false,
  deckColors,
  roundNumber,
  autoPickPrimaryMana,
  onPickColor,
  onToggleAutoPick,
}) => {
  const { t } = useLocale();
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
          className="phone-mana-strip z-30 flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 max-w-[calc(100vw-16px)] px-2.5 sm:px-3.5 py-2 rounded-2xl bg-[#0e131ee8] border border-[#c9a36299] shadow-[0_8px_28px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,232,182,0.22)] backdrop-blur-md pointer-events-auto"
        >
          <div className="flex items-center gap-1.5 pr-2 border-r border-amber-400/30">
            <Sparkles className="w-3.5 h-3.5 text-amber-300 animate-pulse" />
            <span className="text-[11px] font-bold text-amber-200 whitespace-nowrap">{t("เลือกสีมานา")}</span>
            <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-stone-950 font-display font-extrabold text-[10px] leading-none tabular-nums">
              +{turnGain}
            </span>
          </div>

          <div className="phone-mana-colors flex items-center gap-1.5 sm:gap-2 flex-wrap justify-center">
            {MANA_COLOR_ORDER.map((color) => {
              const isDeckColor = deckColors.includes(color);
              const def = getColorDef(color);

              return (
                <button
                  key={color}
                  type="button"
                  data-board-side="player"
                  data-land-color={color}
                  data-starter-mana={ornate ? 'true' : undefined}
                  onClick={() => onPickColor(color)}
                  title={t(`เลือกมานาสี${def.name} (${def.nameEn}) +${turnGain}`, `Choose ${def.nameEn} Mana (+${turnGain})`)}
                  aria-label={t(`เลือกมานาสี${def.name} (+${turnGain})`, `Choose ${def.nameEn} Mana (+${turnGain})`)}
                  className={`mana-crest-choice group relative flex flex-col items-center gap-0.5 px-1.5 py-1 rounded-xl border transition-all hover:-translate-y-1 hover:scale-105 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 cursor-pointer ${
                    isDeckColor
                      ? 'border-amber-300/90 bg-amber-950/45 ring-1 ring-amber-300/60'
                      : 'border-stone-700/80 bg-stone-900/75 opacity-90 hover:opacity-100 hover:border-amber-400/60'
                  }`}
                >
                  <ManaCrest color={color} className="w-8 h-8" />
                  <span className="text-[9px] font-bold text-tavern-parchment leading-none">
                    {t(def.name, def.nameEn)}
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
            title={t("เลือกสีมานาหลักของเด็คให้อัตโนมัติเมื่อเริ่มเทิร์น")}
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
            <span>{t("Auto-Pick สีหลัก")}</span>
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
