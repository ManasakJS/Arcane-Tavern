import { useLocale } from '../i18n/Locale';
import React from 'react';
import { Flame, Clock } from '@/components/ArcaneIcons';

interface TurnRopeProps {
  enabled: boolean;
  secondsLeft: number;
  isPlayerTurn: boolean;
}

export const TurnRope: React.FC<TurnRopeProps> = ({
  enabled,
  secondsLeft,
  isPlayerTurn,
}) => {
  const { t } = useLocale();
  if (!enabled || !isPlayerTurn) return null;

  const showRope = secondsLeft <= 15;
  const pct = Math.max(0, Math.min(100, (secondsLeft / 15) * 100));

  return (
    <div className="flex items-center gap-2">
      <div
        className={`tavern-counter flex items-center gap-1 px-2 py-0.5 rounded-full border text-xs font-bold tabular-nums ${
          showRope
            ? 'bg-red-950/90 border-orange-400 text-orange-200 animate-pulse'
            : 'bg-tavern-wood/85 border-tavern-gold/40 text-tavern-parchment/80'
        }`}
      >
        <Clock className="w-3.5 h-3.5" />
        <span>{secondsLeft}s</span>
      </div>

      {showRope && (
        <div
          className="relative w-32 h-2.5 rounded-full bg-stone-900 border border-amber-700/70 overflow-visible"
          aria-label={t(`เหลือเวลา ${secondsLeft} วินาที`, `${secondsLeft} seconds left`)}
        >
          <div
            className="h-full rounded-full bg-gradient-to-r from-amber-500 via-orange-500 to-red-500 transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
          <Flame
            className="w-4 h-4 text-yellow-300 absolute -top-1 -translate-x-1/2 drop-shadow-[0_0_6px_rgba(251,191,36,0.95)]"
            style={{ left: `${pct}%` }}
          />
        </div>
      )}
    </div>
  );
};
