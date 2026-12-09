import React, { useId, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import type { ArenaTimeOfDay } from './FieldBiomeTerrain3D';

export interface SunMoonDialProps {
  timeOfDay: ArenaTimeOfDay;
  turnsUntilShift: number;
  cycleProgress: number;
  className?: string;
  docked?: boolean;
}

const TOTAL_CYCLE_TURNS = 10;

export const SunMoonDial: React.FC<SunMoonDialProps> = ({
  timeOfDay,
  turnsUntilShift,
  cycleProgress,
  className = '',
  docked = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const tooltipId = useId();

  const isDay = timeOfDay === 'DAY';
  const clampedTurns = Math.max(0, Math.min(TOTAL_CYCLE_TURNS, Math.round(turnsUntilShift)));
  const isUrgent = clampedTurns <= 2;
  const clampedProgress = Math.max(0, Math.min(1, cycleProgress));
  const elapsedNodes = TOTAL_CYCLE_TURNS - clampedTurns;

  const nextPhaseTh = isDay ? 'กลางคืน (NIGHT)' : 'กลางวัน (DAY)';
  const currentPhaseTh = isDay ? 'กลางวัน (DAY)' : 'กลางคืน (NIGHT)';

  return (
    <div
      className={`${docked ? 'relative z-20 shrink-0' : 'fixed right-2.5 sm:right-3.5 top-1/2 -translate-y-1/2 z-20'} pointer-events-auto select-none ${className}`}
      onMouseEnter={() => setIsOpen(true)}
      onMouseLeave={() => setIsOpen(false)}
    >
      <button
        type="button"
        aria-label={`สถานะเวลา ${currentPhaseTh} เหลืออีก ${clampedTurns} เทิร์นก่อนสลับเวลา`}
        aria-describedby={isOpen ? tooltipId : undefined}
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
        onFocus={() => setIsOpen(true)}
        onBlur={() => setIsOpen(false)}
        className={`group relative flex ${docked ? 'gap-1.5 p-1' : 'flex-col gap-1.5 px-1.5 py-2'} items-center rounded-full border backdrop-blur-md transition-all duration-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
          isUrgent
            ? isDay
              ? 'border-amber-300/90 bg-amber-950/75 shadow-[0_0_20px_rgba(251,191,36,0.6)] animate-pulse'
              : 'border-cyan-300/90 bg-indigo-950/80 shadow-[0_0_20px_rgba(56,189,248,0.65)] animate-pulse'
            : isDay
              ? 'border-amber-500/45 bg-[#20160f]/80 shadow-[0_8px_24px_rgba(0,0,0,0.65)]'
              : 'border-indigo-400/45 bg-[#0b1024]/85 shadow-[0_8px_24px_rgba(0,0,0,0.75)]'
        }`}
      >
        {/* Top Active Celestial Orb (Sun in Day, Crescent Moon in Night) */}
        <div
          className={`relative flex items-center justify-center ${docked ? 'w-6 h-6' : 'w-9 h-9'} rounded-full border transition-all duration-700 ${
            isDay
              ? 'border-amber-300/80 bg-gradient-to-br from-amber-300 via-amber-500 to-orange-600 text-amber-950 shadow-[0_0_16px_rgba(251,191,36,0.75)]'
              : 'border-cyan-300/80 bg-gradient-to-br from-indigo-900 via-slate-900 to-cyan-950 text-cyan-200 shadow-[0_0_16px_rgba(56,189,248,0.65)]'
          }`}
        >
          {isDay ? (
            <Sun className="w-5 h-5 stroke-[2.2] drop-shadow-sm" />
          ) : (
            <Moon className="w-4.5 h-4.5 stroke-[2.2] drop-shadow-[0_0_6px_rgba(125,211,252,0.9)]" />
          )}
        </div>

        {/* Vertical Orbital Chain (10-turn cycle) */}
        {!docked && <div className="relative flex flex-col items-center py-1">
          {/* Continuous background progress rail */}
          <div className="absolute top-1 bottom-1 w-[2px] rounded-full bg-white/10 overflow-hidden">
            <div
              className={`w-full transition-all duration-500 rounded-full ${
                isDay
                  ? 'bg-gradient-to-b from-amber-300 via-amber-500 to-indigo-400'
                  : 'bg-gradient-to-b from-cyan-300 via-indigo-400 to-amber-300'
              }`}
              style={{ height: `${Math.round(clampedProgress * 100)}%` }}
            />
          </div>

          <div className="relative z-10 flex flex-col items-center gap-[5px]">
            {Array.from({ length: TOTAL_CYCLE_TURNS }, (_, idx) => {
              const isElapsed = idx < elapsedNodes;
              const isCurrent = idx === elapsedNodes;
              return (
                <span
                  key={idx}
                  className={`block rounded-full transition-all duration-300 ${
                    isCurrent
                      ? isUrgent
                        ? 'w-2.5 h-2.5 bg-rose-400 ring-2 ring-rose-300/70 shadow-[0_0_8px_rgba(251,113,133,0.95)]'
                        : isDay
                          ? 'w-2.5 h-2.5 bg-amber-300 ring-2 ring-amber-200/60 shadow-[0_0_8px_rgba(252,211,77,0.9)]'
                          : 'w-2.5 h-2.5 bg-cyan-300 ring-2 ring-cyan-200/60 shadow-[0_0_8px_rgba(103,232,249,0.9)]'
                      : isElapsed
                        ? isDay
                          ? 'w-1.5 h-1.5 bg-amber-500/80'
                          : 'w-1.5 h-1.5 bg-indigo-400/80'
                        : 'w-1.5 h-1.5 bg-white/25 border border-white/20'
                  }`}
                />
              );
            })}
          </div>
        </div>}

        {/* Turns Remaining Counter Badge */}
        <div
          className={`px-1.5 py-0.5 rounded-full text-[11px] font-bold tabular-nums leading-tight border ${
            isUrgent
              ? 'border-rose-300/80 bg-rose-500/30 text-rose-100'
              : isDay
                ? 'border-amber-400/40 bg-amber-950/70 text-amber-200'
                : 'border-cyan-400/40 bg-indigo-950/75 text-cyan-200'
          }`}
        >
          {clampedTurns}
        </div>

        {/* Bottom Upcoming Celestial Emblem */}
        {!docked && <div
          className={`flex items-center justify-center w-6 h-6 rounded-full border opacity-80 transition-colors duration-500 ${
            isDay
              ? 'border-indigo-400/40 bg-indigo-950/70 text-cyan-300'
              : 'border-amber-400/40 bg-amber-950/70 text-amber-300'
          }`}
        >
          {isDay ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
        </div>}
      </button>

      {/* Thai Tooltip Explaining Day/Night Shift & Sleep Rule */}
      {isOpen && (
        <div
          id={tooltipId}
          role="tooltip"
          className="absolute right-full mr-3 top-1/2 -translate-y-1/2 w-64 sm:w-72 rounded-xl border border-amber-400/40 bg-[#120d16]/95 px-3.5 py-3 text-left text-xs text-[#f3e7cf] shadow-[0_14px_34px_rgba(0,0,0,0.85)] backdrop-blur-md"
        >
          <div className="flex items-center justify-between gap-2 pb-1.5 mb-2 border-b border-white/10">
            <span className="font-semibold text-amber-200 flex items-center gap-1.5">
              {isDay ? (
                <Sun className="w-3.5 h-3.5 text-amber-400" />
              ) : (
                <Moon className="w-3.5 h-3.5 text-cyan-300" />
              )}
              ช่วงเวลา: {currentPhaseTh}
            </span>
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                isUrgent
                  ? 'bg-rose-500/25 text-rose-200 border border-rose-400/50'
                  : 'bg-white/10 text-amber-100'
              }`}
            >
              อีก {clampedTurns}/{TOTAL_CYCLE_TURNS} เทิร์น
            </span>
          </div>

          <p className="text-[11px] leading-relaxed text-[#e8dcc4] mb-2">
            {clampedTurns <= 1
              ? `สิ้นสุดเทิร์นนี้จะเปลี่ยนเข้าสู่ช่วง ${nextPhaseTh}`
              : `อีก ${clampedTurns} เทิร์น เวลาในอารีนาจะสลับเป็น ${nextPhaseTh}`}
          </p>

          <div className="rounded-lg bg-white/5 border border-white/10 px-2.5 py-2 text-[11px] leading-relaxed text-slate-200">
            <p className="font-semibold text-cyan-200 mb-0.5">
              กฎการสลับวัน/คืน &amp; สถานะหลับ (Sleep)
            </p>
            <p className="text-slate-300">
              ทุกๆ 10 เทิร์น สนามรบจะสลับระหว่างกลางวันและกลางคืน
              มอนสเตอร์บางใบอาจเข้าสู่สถานะ <strong>หลับ (Sleep)</strong>{' '}
              (ไม่สามารถโจมตีหรือป้องกันได้ชั่วคราว) หรือปลุกพลังเฉพาะช่วงเวลานั้นๆ
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
