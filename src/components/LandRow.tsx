import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { RotateCw, Sparkles, Check } from 'lucide-react';
import type { ManaColor, PlayerId, PlayerState } from '@/engine/types';
import {
  getColorDef,
  getTurnManaGain,
  LAND_INFO,
  MANA_COLOR_ORDER,
} from '@/engine';
import { LAND_ART_URLS } from '@/assets/mtga';
import { useViewportMode } from '@/hooks/useViewportMode';

export interface LandRowProps {
  playerId: PlayerId;
  player: PlayerState;
  isHumanPickStep: boolean;
  roundNumber: number;
  autoPickPrimaryMana: boolean;
  onPickColor: (color: ManaColor) => void;
  onToggleAutoPick: (val: boolean) => void;
  compact?: boolean;
}

export interface ManaColorPickerStripProps {
  visible: boolean;
  deckColors: ManaColor[];
  roundNumber: number;
  autoPickPrimaryMana: boolean;
  onPickColor: (color: ManaColor) => void;
  onToggleAutoPick: (val: boolean) => void;
}

const COLOR_RING: Record<ManaColor, string> = {
  WHITE: 'border-amber-200/85 shadow-[0_0_12px_rgba(253,230,138,0.35)]',
  BLUE: 'border-sky-400/85 shadow-[0_0_12px_rgba(56,189,248,0.35)]',
  BLACK: 'border-purple-400/85 shadow-[0_0_12px_rgba(168,85,247,0.35)]',
  RED: 'border-red-400/85 shadow-[0_0_12px_rgba(239,68,68,0.35)]',
  GREEN: 'border-emerald-400/85 shadow-[0_0_12px_rgba(34,197,94,0.35)]',
};

const COLOR_CHIP_BG: Record<ManaColor, string> = {
  WHITE: 'bg-amber-200 text-amber-950',
  BLUE: 'bg-sky-500 text-white',
  BLACK: 'bg-purple-700 text-purple-50',
  RED: 'bg-red-600 text-white',
  GREEN: 'bg-emerald-600 text-white',
};

export const ManaColorPickerStrip: React.FC<ManaColorPickerStripProps> = ({
  visible,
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
          className="z-30 flex flex-wrap items-center justify-center gap-1.5 max-w-[calc(100vw-16px)] px-2 sm:px-3 py-1.5 rounded-2xl bg-slate-950/95 border border-amber-400/85 shadow-[0_0_26px_rgba(245,158,11,0.42)] backdrop-blur-md pointer-events-auto"
        >
          <div className="flex items-center gap-1 pr-1.5 border-r border-amber-400/30">
            <Sparkles className="w-3.5 h-3.5 text-amber-300 animate-pulse" />
            <span className="text-[11px] font-bold text-amber-200 whitespace-nowrap">
              เลือกสี Land
            </span>
            <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-stone-950 font-display font-extrabold text-[10px] leading-none">
              +{turnGain}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {MANA_COLOR_ORDER.map((color) => {
              const isDeckColor = deckColors.includes(color);
              const def = getColorDef(color);
              const landInfo = LAND_INFO[color];

              return (
                <button
                  key={color}
                  type="button"
                  onClick={() => onPickColor(color)}
                  title={`เลือก ${landInfo.name} (${landInfo.nameEn}) +${turnGain} ${def.name}`}
                  aria-label={`เลือกมานาสี${def.name} (+${turnGain})`}
                  className={`group relative w-11 h-[56px] rounded-lg overflow-hidden border-2 transition-all hover:-translate-y-1 hover:scale-105 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 cursor-pointer ${
                    isDeckColor
                      ? `${COLOR_RING[color]} ring-2 ring-amber-300/65`
                      : 'border-stone-500/70 opacity-90 hover:opacity-100'
                  }`}
                >
                  <img
                    src={LAND_ART_URLS[color]}
                    alt={landInfo.nameEn}
                    className="w-full h-10 object-cover"
                    draggable={false}
                  />
                  <span
                    className={`block w-full text-center text-[8px] font-extrabold leading-tight py-0.5 ${COLOR_CHIP_BG[color]}`}
                  >
                    {def.nameEn}
                  </span>
                  {isDeckColor && (
                    <span className="absolute top-0.5 right-0.5 w-2 h-2 rounded-full bg-amber-300 shadow-[0_0_6px_rgba(253,224,71,0.95)]" />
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
            className={`ml-0.5 sm:ml-1 flex items-center gap-1 px-2.5 py-1.5 sm:py-1 min-h-[44px] sm:min-h-0 rounded-lg border text-[10px] font-bold transition-colors cursor-pointer ${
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

export const LandRow: React.FC<LandRowProps> = ({
  playerId,
  player,
  isHumanPickStep,
  roundNumber,
  autoPickPrimaryMana,
  onPickColor,
  onToggleAutoPick,
  compact = false,
}) => {
  const { isCompactLandscape } = useViewportMode();
  const ownedColors = MANA_COLOR_ORDER.filter(
    (c) => (player.maxManaPool[c] ?? 0) > 0 || (player.manaPool[c] ?? 0) > 0,
  );
  const isTinyLandscape = compact && isCompactLandscape;
  const cardWidth = isTinyLandscape
    ? 'w-9 h-10'
    : compact
    ? 'w-11 h-14'
    : 'w-12 h-16';

  return (
    <div
      data-board-side={playerId}
      className="relative flex flex-col items-start gap-1"
    >
      {isHumanPickStep && playerId === 'player' && (
        <ManaColorPickerStrip
          visible
          deckColors={player.deckColors}
          roundNumber={roundNumber}
          autoPickPrimaryMana={autoPickPrimaryMana}
          onPickColor={onPickColor}
          onToggleAutoPick={onToggleAutoPick}
        />
      )}

      {/* Stacked Land Piles */}
      <div className={`flex items-center flex-wrap ${isTinyLandscape ? 'gap-1' : 'gap-2'}`}>
        {ownedColors.length === 0 ? (
          <div
            className={`${
              isTinyLandscape ? 'px-1.5 py-0.5 text-[9px]' : 'px-2.5 py-1 text-[10px]'
            } rounded-lg bg-black/30 border border-stone-700/50 text-stone-400/80 italic`}
          >
            {isTinyLandscape ? '0 Land' : 'ยังไม่มี Land ในสนาม'}
          </div>
        ) : (
          ownedColors.map((color) => {
            const total = player.maxManaPool[color] ?? 0;
            const avail = player.manaPool[color] ?? 0;
            const tappedCount = Math.max(
              0,
              Math.min(total, player.tappedLands[color] ?? Math.max(0, total - avail)),
            );
            const allTapped = total > 0 && avail === 0;
            const hasTapped = tappedCount > 0;
            const landInfo = LAND_INFO[color];
            const colorDef = getColorDef(color);

            return (
              <div
                key={color}
                data-board-side={playerId}
                data-land-color={color}
                title={`${landInfo.name} (${landInfo.nameEn}) — พร้อมใช้ ${avail}/${total} ${colorDef.name}`}
                className="relative flex items-center select-none"
              >
                {/* Background stacked card shadow when count > 1 */}
                {total > 1 && (
                  <div
                    className={`absolute -top-0.5 -left-0.5 ${cardWidth} rounded-lg border border-stone-600/70 bg-stone-900/90 opacity-75 pointer-events-none`}
                  />
                )}

                {/* Tapped rear ghost layer if partially tapped */}
                {hasTapped && !allTapped && (
                  <div
                    className={`absolute -right-1.5 top-0.5 ${cardWidth} rounded-lg overflow-hidden border border-stone-500/80 rotate-[14deg] brightness-50 pointer-events-none`}
                  >
                    <img
                      src={LAND_ART_URLS[color]}
                      alt=""
                      className="w-full h-full object-cover"
                      draggable={false}
                    />
                  </div>
                )}

                {/* Primary Land Card */}
                <div
                  className={`relative ${cardWidth} rounded-lg overflow-hidden border-2 transition-transform duration-200 ${
                    COLOR_RING[color]
                  } ${
                    allTapped ? 'rotate-[13deg] brightness-65 saturate-75' : 'brightness-100'
                  }`}
                >
                  <img
                    src={LAND_ART_URLS[color]}
                    alt={`${landInfo.nameEn} (${colorDef.name})`}
                    className="w-full h-full object-cover"
                    draggable={false}
                  />

                  {/* Top-Right Stack Count xN Pill */}
                  <span className="absolute top-0.5 right-0.5 px-1 py-0 rounded bg-black/90 border border-stone-500/70 text-[9px] font-extrabold text-amber-100 leading-tight shadow">
                    x{total}
                  </span>

                  {/* Translucent Curved Tap Arrow when tapped */}
                  {hasTapped && (
                    <div
                      className="absolute inset-0 flex items-center justify-center bg-black/25 pointer-events-none"
                      aria-label={`แท็ป ${tappedCount} ใบ`}
                    >
                      <RotateCw className="w-5 h-5 text-white/75 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]" />
                    </div>
                  )}

                  {/* Bottom Available/Total Readout */}
                  <div className="absolute inset-x-0 bottom-0 bg-black/85 px-1 py-0.5 flex items-center justify-between text-[9px] font-bold tabular-nums border-t border-white/15">
                    <span className={avail > 0 ? 'text-emerald-300' : 'text-stone-400'}>
                      {avail}/{total}
                    </span>
                    {hasTapped && (
                      <span className="text-[8px] text-amber-300/80">T{tappedCount}</span>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
