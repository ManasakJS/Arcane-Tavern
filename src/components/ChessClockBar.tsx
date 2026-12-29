import { useLocale } from '../i18n/Locale';
import React from 'react';
import { Clock, Pause, Timer } from '@/components/ArcaneIcons';
import type { MatchClockState, PlayerId } from '@/engine/types';
import { MATCH_CLOCK_MS, TURN_GUIDELINE_MS } from '@/engine';

export interface ChessClockBarProps {
  clock: MatchClockState;
  paused?: boolean;
  compact?: boolean;
  opponentName?: string;
}

function formatClockMs(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

const ChessClockBarInner: React.FC<ChessClockBarProps> = ({
  clock,
  paused = false,
  compact = false,
  opponentName = 'AI',
}) => {
  const { t } = useLocale();
  const active: PlayerId | null = clock.activeClockPlayer;
  const playerMs = clock.remainingMs.player ?? MATCH_CLOCK_MS;
  const aiMs = clock.remainingMs.ai ?? MATCH_CLOCK_MS;
  const turnMs = clock.turnRemainingMs ?? TURN_GUIDELINE_MS;

  const turnSec = Math.max(0, Math.ceil(turnMs / 1000));
  const turnPct = Math.max(0, Math.min(100, (turnMs / TURN_GUIDELINE_MS) * 100));
  const isTurnCrimson = turnSec <= 20;
  const isTurnAmber = !isTurnCrimson && turnSec <= 30;

  const isPlayerLow = playerMs <= 60_000;
  const isAiLow = aiMs <= 60_000;

  return (
    <div
      className={`tavern-counter flex items-center gap-1.5 sm:gap-2 rounded-xl bg-slate-950/92 border border-amber-500/40 shadow-md select-none ${
        compact ? 'px-2 py-1 text-[10px]' : 'px-2.5 py-1 text-[11px]'
      }`}
      aria-label={t("นาฬิกาการแข่งขัน (Chess Clock)")}
    >
      {/* AI / Opponent Match Clock */}
      <div data-match-clock-owner="ai"
        title={t(`เวลาคงเหลือของ ${opponentName}: ${formatClockMs(aiMs)}`, `${opponentName} — Time remaining: ${formatClockMs(aiMs)}`)}
        className={`flex items-center gap-1 px-1.5 py-0.5 rounded-lg border tabular-nums font-display font-bold transition-colors ${
          active === 'ai'
            ? isAiLow
              ? 'bg-rose-950/90 border-rose-400 text-rose-100 animate-pulse'
              : 'bg-rose-950/65 border-rose-400/75 text-rose-200 shadow-[0_0_10px_rgba(244,63,94,0.3)]'
            : 'bg-black/40 border-stone-700/70 text-stone-300/80'
        }`}
      >
        <Clock className="w-3 h-3 flex-shrink-0" />
        <span className="hidden sm:inline max-w-[54px] truncate">{opponentName}</span>
        <span>{formatClockMs(aiMs)}</span>
      </div>

      {/* Turn 1:30 Guideline Bar */}
      <div
        title={t(`เวลาแนะนำต่อเทิร์น (1:30): เหลือ ${formatClockMs(turnMs)}`, `Turn reminder (1:30): ${formatClockMs(turnMs)} left`)}
        className={`flex flex-col justify-center gap-0.5 min-w-[66px] sm:min-w-[84px] px-1.5 py-0.5 rounded-lg border transition-colors ${
          paused
            ? 'bg-stone-900/80 border-stone-600/60 text-stone-300'
            : isTurnCrimson
            ? 'bg-rose-950/90 border-rose-400 text-rose-100 animate-pulse shadow-[0_0_12px_rgba(239,68,68,0.65)]'
            : isTurnAmber
            ? 'bg-amber-950/85 border-amber-400/80 text-amber-100 shadow-[0_0_10px_rgba(245,158,11,0.4)]'
            : 'bg-black/45 border-sky-400/40 text-sky-100'
        }`}
      >
        <div className="flex items-center justify-between gap-1 leading-none">
          <span className="flex items-center gap-0.5 text-[9px] font-bold opacity-85">
            {paused ? <Pause className="w-2.5 h-2.5" /> : <Timer className="w-2.5 h-2.5" />}
            <span>{paused ? t("พัก") : t("เทิร์น")}</span>
          </span>
          <span className="font-display font-extrabold tabular-nums text-[10px]">
            {formatClockMs(turnMs)}
          </span>
        </div>
        <div className="w-full h-1 rounded-full bg-black/60 overflow-hidden">
          <div
            className={`h-full transition-all duration-200 rounded-full ${
              paused
                ? 'bg-stone-400'
                : isTurnCrimson
                ? 'bg-gradient-to-r from-red-500 to-rose-300'
                : isTurnAmber
                ? 'bg-gradient-to-r from-amber-500 to-yellow-300'
                : 'bg-gradient-to-r from-sky-500 to-cyan-300'
            }`}
            style={{ width: `${turnPct}%` }}
          />
        </div>
      </div>

      {/* Player Match Clock */}
      <div data-match-clock-owner="player"
        title={t(`เวลาคงเหลือของคุณ: ${formatClockMs(playerMs)}`, `Your time remaining: ${formatClockMs(playerMs)}`)}
        className={`flex items-center gap-1 px-1.5 py-0.5 rounded-lg border tabular-nums font-display font-bold transition-colors ${
          active === 'player'
            ? isPlayerLow
              ? 'bg-rose-950/90 border-rose-400 text-rose-100 animate-pulse'
              : 'bg-emerald-950/75 border-emerald-400/80 text-emerald-100 shadow-[0_0_10px_rgba(52,211,153,0.35)]'
            : 'bg-black/40 border-stone-700/70 text-stone-300/80'
        }`}
      >
        <Clock className="w-3 h-3 flex-shrink-0" />
        <span className="hidden sm:inline">{t("คุณ")}</span>
        <span>{formatClockMs(playerMs)}</span>
      </div>
    </div>
  );
};

export const ChessClockBar = React.memo(ChessClockBarInner);
