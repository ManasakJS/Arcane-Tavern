import { useLocale } from '../../i18n/Locale';
import React, { useId, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import hellSunArt from '@/vfx/hell-sun.webp';
import type { ArenaTimeOfDay } from './FieldBiomeTerrain3D';

export interface SunMoonDialProps {
  timeOfDay: ArenaTimeOfDay;
  hellSunActive?: boolean;
  turnsUntilShift: number;
  cycleProgress: number;
  className?: string;
  docked?: boolean;
  anchored?: boolean;
  style?: React.CSSProperties;
}

const TOTAL_CYCLE_TURNS = 10;
const PHASE_NODE_COUNT = 5;

const SunHeroSvg: React.FC<{ size?: number }> = ({ size = 54 }) => {
  const coreId = useId();
  const rayId = useId();
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className="drop-shadow-[0_0_12px_rgba(251,191,36,0.85)]"
    >
      <defs>
        <radialGradient id={coreId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="45%" stopColor="#fef08a" />
          <stop offset="82%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#b45309" />
        </radialGradient>
        <linearGradient id={rayId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fef9c3" />
          <stop offset="55%" stopColor="#fbbf24" />
          <stop offset="100%" stopColor="#d97706" />
        </linearGradient>
      </defs>

      {/* Outer solar rays (slow spin) */}
      <g className="animate-dial-sun-spin">
        {/* 8 primary sharp rays */}
        {Array.from({ length: 8 }, (_, i) => (
          <polygon
            key={`long-${i}`}
            points="32,2 34.4,15 32,18 29.6,15"
            fill={`url(#${rayId})`}
            transform={`rotate(${i * 45} 32 32)`}
          />
        ))}
        {/* 8 secondary shorter rays */}
        {Array.from({ length: 8 }, (_, i) => (
          <polygon
            key={`short-${i}`}
            points="32,9 33.4,16.5 32,18.5 30.6,16.5"
            fill="#fde68a"
            opacity="0.9"
            transform={`rotate(${i * 45 + 22.5} 32 32)`}
          />
        ))}
      </g>

      {/* Filigree outer ring accents & cardinal diamond ticks */}
      <circle
        cx="32"
        cy="32"
        r="20.5"
        stroke="#fde68a"
        strokeWidth="0.8"
        strokeDasharray="2 3"
        opacity="0.72"
      />
      {Array.from({ length: 4 }, (_, i) => (
        <polygon
          key={`tick-${i}`}
          points="32,9.2 33.7,11.6 32,14 30.3,11.6"
          fill="#fef9c3"
          opacity="0.92"
          transform={`rotate(${i * 90} 32 32)`}
        />
      ))}

      {/* Outer concentric solar filigree ring */}
      <circle cx="32" cy="32" r="15.5" stroke="#fef08a" strokeWidth="1.2" opacity="0.88" />
      <circle cx="32" cy="32" r="13" stroke="#f59e0b" strokeWidth="1" opacity="0.72" />
      {/* Luminous solar disc */}
      <circle cx="32" cy="32" r="11.2" fill={`url(#${coreId})`} />
      <circle cx="32" cy="32" r="6.5" fill="#fffbeb" opacity="0.85" />
    </svg>
  );
};

const MoonHeroSvg: React.FC<{ size?: number }> = ({ size = 54 }) => {
  const maskId = useId();
  const glowId = useId();
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className="[filter:drop-shadow(0_0_3px_rgba(255,255,255,0.65))_drop-shadow(0_0_14px_rgba(125,211,252,0.95))]"
    >
      <defs>
        <radialGradient id={glowId} cx="42%" cy="42%" r="58%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="65%" stopColor="#e0f2fe" />
          <stop offset="100%" stopColor="#93c5fd" />
        </radialGradient>
        <mask id={maskId}>
          <rect width="64" height="64" fill="black" />
          <circle cx="31" cy="32" r="17.5" fill="white" />
          <circle cx="39.5" cy="28.5" r="14.5" fill="black" />
        </mask>
      </defs>

      {/* Soft celestial halo & subtle filigree starlight ring */}
      <circle cx="30" cy="32" r="22" fill="#60a5fa" opacity="0.16" />
      <circle
        cx="32"
        cy="32"
        r="21"
        stroke="#bae6fd"
        strokeWidth="0.75"
        strokeDasharray="1.8 3.4"
        opacity="0.52"
      />

      {/* Luminous crescent with crisp rim */}
      <circle cx="31" cy="32" r="17.5" fill={`url(#${glowId})`} mask={`url(#${maskId})`} />
      <circle
        cx="31"
        cy="32"
        r="17.3"
        stroke="#f8fafc"
        strokeWidth="0.75"
        opacity="0.78"
        mask={`url(#${maskId})`}
      />

      {/* Delicate 4-point star sparkles with gentle twinkle */}
      <path
        d="M46 19 L47.2 22.8 L51 24 L47.2 25.2 L46 29 L44.8 25.2 L41 24 L44.8 22.8 Z"
        fill="#f0f9ff"
        className="animate-dial-twinkle"
      />
      <path
        d="M41 37 L41.8 39.2 L44 40 L41.8 40.8 L41 43 L40.2 40.8 L38 40 L40.2 39.2 Z"
        fill="#bae6fd"
        opacity="0.9"
        className="animate-dial-twinkle"
        style={{ animationDelay: '0.9s' }}
      />
      <circle
        cx="49"
        cy="34"
        r="1.3"
        fill="#e0f2fe"
        opacity="0.9"
        className="animate-dial-twinkle"
        style={{ animationDelay: '1.7s' }}
      />
    </svg>
  );
};

interface PhaseBeadProps {
  index: number;
  isDay: boolean;
  isElapsed: boolean;
  isCurrent: boolean;
  isUrgent: boolean;
}

const PhaseBead: React.FC<PhaseBeadProps> = ({
  index,
  isDay,
  isElapsed,
  isCurrent,
  isUrgent,
}) => {
  const maskId = useId();
  const size = isCurrent ? 18 : 14;

  if (isDay) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 20 20"
        aria-hidden="true"
        className={`transition-all duration-300 ${
          isCurrent
            ? isUrgent
              ? 'drop-shadow-[0_0_8px_rgba(251,113,133,0.95)] scale-110'
              : 'drop-shadow-[0_0_7px_rgba(252,211,77,0.95)] scale-110'
            : ''
        }`}
      >
        <circle
          cx="10"
          cy="10"
          r={isCurrent ? 7.5 : 6}
          fill={isElapsed ? '#fbbf24' : isCurrent ? '#fef08a' : '#1b140d'}
          fillOpacity={isElapsed ? 0.9 : isCurrent ? 0.95 : 0.75}
          stroke={
            isCurrent
              ? isUrgent
                ? '#fda4af'
                : '#fffbeb'
              : isElapsed
              ? '#fde68a'
              : '#d4a84f'
          }
          strokeWidth={isCurrent ? 1.8 : 1.3}
        />
        {isCurrent && (
          <circle
            cx="10"
            cy="10"
            r="3"
            fill={isUrgent ? '#f43f5e' : '#f59e0b'}
          />
        )}
      </svg>
    );
  }

  // Night: 5 progressive lunar phases along the vertical spine
  const cutOffsets = [4.2, 6.2, 8.2, 10.8, 16];
  const cutOffset = cutOffsets[index] ?? 8;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      aria-hidden="true"
      className={`transition-all duration-300 ${
        isCurrent
          ? isUrgent
            ? 'drop-shadow-[0_0_8px_rgba(251,113,133,0.95)] scale-110'
            : 'drop-shadow-[0_0_8px_rgba(125,211,252,0.95)] scale-110'
          : ''
      }`}
    >
      <defs>
        <mask id={maskId}>
          <rect width="20" height="20" fill="black" />
          <circle cx="10" cy="10" r="6.2" fill="white" />
          {index < 4 && (
            <circle cx={10 + cutOffset} cy="10" r="5.6" fill="black" />
          )}
        </mask>
      </defs>
      {/* Subtle dark backdrop circle so the spine line doesn't cut awkwardly */}
      <circle
        cx="10"
        cy="10"
        r="6.6"
        fill="#0b1024"
        fillOpacity="0.88"
        stroke={
          isCurrent
            ? isUrgent
              ? '#fda4af'
              : '#bae6fd'
            : isElapsed
            ? '#93c5fd'
            : '#64748b'
        }
        strokeWidth={isCurrent ? 1.5 : 1.1}
      />
      <circle
        cx="10"
        cy="10"
        r="6.2"
        fill={isCurrent ? '#ffffff' : isElapsed ? '#bae6fd' : '#94a3b8'}
        fillOpacity={isCurrent ? 1 : isElapsed ? 0.9 : 0.45}
        mask={`url(#${maskId})`}
      />
    </svg>
  );
};

export const SunMoonDial: React.FC<SunMoonDialProps> = ({
  timeOfDay,
  hellSunActive=false,
  turnsUntilShift,
  cycleProgress,
  className = '',
  docked = false,
  anchored = false,
  style,
}) => {
  const { t } = useLocale();
  const [isOpen, setIsOpen] = useState(false);
  const tooltipId = useId();

  const isDay = timeOfDay === 'DAY';
  const infernal=hellSunActive&&isDay;
  const infernalTitle=t('แสงตะวันแห่งนรก','Sunlight of Hell');
  const clampedTurns = Math.max(0, Math.min(TOTAL_CYCLE_TURNS, Math.round(turnsUntilShift)));
  const isUrgent = clampedTurns <= 2;
  const clampedProgress = Math.max(0, Math.min(1, cycleProgress));
  const elapsedTurns = TOTAL_CYCLE_TURNS - clampedTurns;

  const currentPhaseEn = isDay ? "Day" : "Night";
  const nextPhaseEn = isDay ? "Night" : "Day";
  const nextPhaseTh = isDay ? t("กลางคืน (NIGHT)") : t("กลางวัน (DAY)");
  const currentPhaseTh = isDay ? t("กลางวัน (DAY)") : t("กลางคืน (NIGHT)");

  const wrapperPositionClass = docked
    ? 'relative z-20 shrink-0'
    : anchored
    ? 'absolute z-30 -translate-y-1/2'
    : 'fixed right-3 sm:right-4 top-1/2 -translate-y-1/2 z-30';

  return (
    <div
      style={style}
      className={`${wrapperPositionClass} pointer-events-auto select-none ${className}`}
      onMouseEnter={() => setIsOpen(true)}
      onMouseLeave={() => setIsOpen(false)}
    >
      <button
        type="button"
        aria-label={t(`สถานะเวลา ${currentPhaseTh} เหลืออีก ${clampedTurns} เทิร์นก่อนสลับเวลา`, `${currentPhaseEn}, ${clampedTurns} turns until the next phase`) + (infernal ? ` • ${infernalTitle}` : "")}
        aria-describedby={isOpen ? tooltipId : undefined}
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
        onFocus={() => setIsOpen(true)}
        onBlur={() => setIsOpen(false)}
        className={
          docked
            ? `group relative flex gap-1.5 px-2 py-1 items-center rounded-full border backdrop-blur-md transition-all duration-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
                isUrgent
                  ? isDay
                    ? 'border-amber-300/90 bg-amber-950/80 shadow-[0_0_16px_rgba(251,191,36,0.6)] animate-pulse'
                    : 'border-cyan-300/90 bg-indigo-950/85 shadow-[0_0_16px_rgba(56,189,248,0.65)] animate-pulse'
                  : isDay
                  ? 'border-amber-300/50 bg-[#0b1020]/80 shadow-[0_4px_14px_rgba(6,10,24,0.55)]'
                  : 'border-sky-300/45 bg-[#070b1a]/85 shadow-[0_4px_14px_rgba(4,8,22,0.6)]'
              }`
            : `group relative flex flex-col items-center py-2 px-1.5 rounded-full backdrop-blur-md border transition-all duration-300 hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
                isDay
                  ? 'bg-[#0b1020]/[0.68] border-amber-300/45 shadow-[0_8px_28px_rgba(6,10,24,0.65)] ring-1 ring-inset ring-amber-200/20'
                  : 'bg-[#070b1a]/75 border-sky-300/45 shadow-[0_8px_28px_rgba(4,8,22,0.75)] ring-1 ring-inset ring-sky-200/15'
              } ${isUrgent ? 'animate-pulse' : ''}`
        }
      >
        {!docked && (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-[3px] rounded-full border ${
              isDay ? 'border-amber-200/25' : 'border-sky-200/20'
            }`}
          />
        )}
        {docked ? (
          <>
            <div className="relative flex items-center justify-center w-6 h-6">
              {infernal ? <img data-hell-sun-dial src={hellSunArt} alt={infernalTitle} className="w-6 h-6 object-contain drop-shadow-[0_0_8px_#ff5a20]"/> : isDay ? <SunHeroSvg size={24} /> : <MoonHeroSvg size={24} />}
            </div>
            {infernal && <span data-hell-sun-active-badge className="shrink-0 rounded border border-orange-400/70 bg-red-950/85 px-1 py-0.5 text-center text-[8px] font-extrabold leading-none text-orange-100">Burn<br/>Lock</span>}
            <span
              className={`text-[11px] font-display font-extrabold tabular-nums ${
                isDay ? 'text-amber-200' : 'text-cyan-200'
              }`}
            >
              {clampedTurns}
            </span>
          </>
        ) : (
          <>
            {/* Top Celestial Hero Emblem (Sunburst or Crescent Moon) */}
            <div className="relative flex items-center justify-center w-[54px] h-[54px]">
              {infernal ? <img data-hell-sun-dial src={hellSunArt} alt={infernalTitle} className="w-[54px] h-[54px] object-contain drop-shadow-[0_0_10px_#ff5a20]"/> : isDay ? <SunHeroSvg size={54} /> : <MoonHeroSvg size={54} />}
            </div>
            {infernal && <span data-hell-sun-active-badge className="relative z-10 -mt-1 mb-1 rounded border border-orange-400/70 bg-red-950/90 px-1 py-0.5 text-[9px] font-extrabold leading-none text-orange-100">Burn Lock</span>}

            {/* Vertical Filigree Thread & 5 Celestial Phase Nodes */}
            <div className="relative flex flex-col items-center -mt-1 py-1.5">
              {/* Background vertical thread */}
              <div
                className={`absolute top-0 bottom-0 w-[1.5px] rounded-full ${
                  isDay
                    ? 'bg-gradient-to-b from-amber-300/80 via-amber-500/45 to-amber-300/60'
                    : 'bg-gradient-to-b from-sky-200/80 via-indigo-400/45 to-sky-200/60'
                }`}
              >
                <div
                  className={`w-full rounded-full transition-all duration-500 ${
                    isDay
                      ? 'bg-gradient-to-b from-amber-100 via-amber-300 to-amber-500 shadow-[0_0_6px_rgba(251,191,36,0.9)]'
                      : 'bg-gradient-to-b from-white via-sky-300 to-indigo-300 shadow-[0_0_6px_rgba(125,211,252,0.9)]'
                  }`}
                  style={{ height: `${Math.round(clampedProgress * 100)}%` }}
                />
              </div>

              <div className="relative z-10 flex flex-col items-center gap-[9px] my-1.5">
                {Array.from({ length: PHASE_NODE_COUNT }, (_, idx) => {
                  const isElapsed = elapsedTurns >= (idx + 1) * 2;
                  const isCurrent = !isElapsed && Math.floor(elapsedTurns / 2) === idx;
                  return (
                    <PhaseBead
                      key={idx}
                      index={idx}
                      isDay={isDay}
                      isElapsed={isElapsed}
                      isCurrent={isCurrent}
                      isUrgent={isUrgent}
                    />
                  );
                })}
              </div>
            </div>

            {/* Bottom 4-Point Celestial Finial Star */}
            <svg
              width="14"
              height="14"
              viewBox="0 0 16 16"
              aria-hidden="true"
              className={`-mt-0.5 ${
                isDay
                  ? 'text-amber-300 drop-shadow-[0_0_6px_rgba(251,191,36,0.85)]'
                  : 'text-sky-200 drop-shadow-[0_0_6px_rgba(125,211,252,0.85)]'
              }`}
            >
              <path
                d="M8 0.5 L9.8 6.2 L15.5 8 L9.8 9.8 L8 15.5 L6.2 9.8 L0.5 8 L6.2 6.2 Z"
                fill="currentColor"
              />
            </svg>

            {/* Minimal Turn Countdown Readout */}
            <span
              className={`mt-1 px-1.5 py-0 rounded-full text-[10px] font-display font-extrabold tabular-nums border backdrop-blur-sm ${
                isUrgent
                  ? 'border-rose-300/80 bg-rose-950/80 text-rose-100'
                  : isDay
                  ? 'border-amber-400/50 bg-black/55 text-amber-200'
                  : 'border-sky-300/50 bg-slate-950/65 text-sky-200'
              }`}
            >
              {clampedTurns}
            </span>
          </>
        )}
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
              )}{t("ช่วงเวลา:") + " "}{currentPhaseTh}
            </span>
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                isUrgent
                  ? 'bg-rose-500/25 text-rose-200 border border-rose-400/50'
                  : 'bg-white/10 text-amber-100'
              }`}
            >{t("อีก") + " "}{clampedTurns}/{TOTAL_CYCLE_TURNS}{" " + t("เทิร์น")}</span>
          </div>

          <p className="text-[11px] leading-relaxed text-[#e8dcc4] mb-2">
            {clampedTurns <= 1
              ? t(`สิ้นสุดเทิร์นนี้จะเปลี่ยนเข้าสู่ช่วง ${nextPhaseTh}`, `${nextPhaseEn} begins at the end of this turn.`)
              : t(`อีก ${clampedTurns} เทิร์น เวลาในอารีนาจะสลับเป็น ${nextPhaseTh}`, `${nextPhaseEn} begins in ${clampedTurns} turns.`)}
          </p>

          {infernal && <div data-hell-sun-info className="rounded-lg bg-red-950/70 border border-orange-400/60 px-2.5 py-2 mb-2 text-[11px] leading-relaxed text-orange-100">
            <strong className="text-orange-200">{infernalTitle}</strong>
            <p>{t('ครีเชอร์ทั้งสองฝ่าย รวมถึงตัวที่ดำน้ำ ได้รับ Burn ที่ลบไม่ได้เมื่อเข้าสนามและเริ่มเทิร์นเจ้าของ จนถึงกลางคืน','Both sides, including submerged creatures, gain locked Burn on entry and each owner turn until night.')}</p>
          </div>}
          <div className="rounded-lg bg-white/5 border border-white/10 px-2.5 py-2 text-[11px] leading-relaxed text-slate-200">
            <p className="font-semibold text-cyan-200 mb-0.5">{t("กฎการสลับวัน/คืน & สถานะหลับ (Sleep)")}</p>
            <p className="text-slate-300">{t("ทุกๆ 10 เทิร์น สนามรบจะสลับระหว่างกลางวันและกลางคืน มอนสเตอร์บางใบอาจเข้าสู่สถานะ") + " "}<strong>{t("หลับ (Sleep)")}</strong>{' '}{t("(ไม่สามารถโจมตีหรือป้องกันได้ชั่วคราว) หรือปลุกพลังเฉพาะช่วงเวลานั้นๆ")}</p>
          </div>
        </div>
      )}
    </div>
  );
};
