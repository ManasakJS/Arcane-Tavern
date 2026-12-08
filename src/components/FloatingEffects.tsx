import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Flame, Shield } from 'lucide-react';
import { findCardDef } from '@/engine/index';
import { useGameStore, type FloatingIndicator } from '@/store/useGameStore';

export const FloatingIndicatorBadge: React.FC<{
  indicator: FloatingIndicator;
  className?: string;
}> = ({ indicator, className = '' }) => {
  const isDamage = indicator.kind === 'damage';
  const isArmor = indicator.kind === 'armor';

  return (
    <motion.div
      initial={{ opacity: 1, y: 0, scale: 0.75 }}
      animate={{ opacity: 0, y: -34, scale: 1.22 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.8, ease: 'easeOut' }}
      className={`pointer-events-none z-40 px-2.5 py-0.5 rounded-full font-display font-extrabold text-sm shadow-lg border flex items-center gap-1 ${
        isDamage
          ? 'bg-red-700/95 text-white border-red-300'
          : isArmor
          ? 'bg-gradient-to-r from-slate-600 via-sky-700 to-slate-700 text-sky-100 border-sky-200 shadow-[0_0_12px_rgba(186,230,253,0.7)]'
          : 'bg-emerald-700/95 text-white border-emerald-300'
      } ${className}`}
    >
      {isArmor && <Shield className="w-3.5 h-3.5 text-sky-200 fill-sky-300/30" />}
      <span>{isDamage ? `-${indicator.amount}` : `+${indicator.amount}`}</span>
    </motion.div>
  );
};

export const FloatingEffects: React.FC = () => {
  const turnBanner = useGameStore((s) => s.turnBanner);
  const burnedCardAlert = useGameStore((s) => s.burnedCardAlert);

  return (
    <>
      {/* Turn Banner */}
      <AnimatePresence>
        {turnBanner && (
          <motion.div
            key={turnBanner.id}
            initial={{ opacity: 0, scale: 0.75, y: -12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: -10 }}
            transition={{ type: 'spring', stiffness: 360, damping: 24 }}
            className="pointer-events-none fixed inset-x-0 top-14 sm:top-16 z-40 flex justify-center px-2"
          >
            <div
              className={`px-4 py-1.5 sm:px-8 sm:py-3 rounded-xl sm:rounded-2xl border-2 shadow-[0_14px_40px_rgba(0,0,0,0.85)] text-center backdrop-blur-md ${
                turnBanner.playerId === 'player'
                  ? 'bg-gradient-to-r from-[#2c1d11]/95 via-[#4b3119]/95 to-[#2c1d11]/95 border-tavern-gold-bright'
                  : 'bg-gradient-to-r from-[#291118]/95 via-[#491822]/95 to-[#291822]/95 border-rose-400/80'
              }`}
            >
              <div className="font-display font-extrabold text-sm sm:text-2xl text-tavern-gold-bright tracking-wide">
                {turnBanner.text}
              </div>
              <div className="text-[10px] sm:text-xs font-semibold text-tavern-parchment/85 mt-0.5">
                {turnBanner.subtext}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Card Burn Toast */}
      <AnimatePresence>
        {burnedCardAlert && (
          <motion.div
            key={burnedCardAlert.id}
            initial={{ opacity: 0, y: -24, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20 }}
            className="pointer-events-none fixed top-16 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-950/95 border-2 border-orange-400 text-orange-100 shadow-2xl"
          >
            <Flame className="w-4 h-4 text-orange-400 animate-pulse" />
            <span className="text-xs font-bold">
              {burnedCardAlert.playerId === 'player'
                ? 'มือเต็ม! การ์ดถูกเผา:'
                : 'มือคู่ต่อสู้เต็ม! เผาการ์ด:'}{' '}
              <span className="text-amber-300">
                {findCardDef(burnedCardAlert.cardId)?.name ?? 'การ์ด'}
              </span>
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
