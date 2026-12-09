import { useLocale } from '../i18n/Locale';
import React from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { Flame, Shield } from '@/components/ArcaneIcons';
import { findCardDef } from '@/engine/index';
import { useGameStore, type FloatingIndicator } from '@/store/useGameStore';

export const FloatingIndicatorBadge: React.FC<{
  indicator: FloatingIndicator;
  className?: string;
}> = ({ indicator, className = '' }) => {
  const { t } = useLocale();
  const reduceMotion = useReducedMotion();
  const isDamage = indicator.kind === 'damage';
  const isGuard = indicator.kind === 'guard';
  const isShield = isGuard || indicator.kind === 'armor';

  return (
    <motion.div
      data-feedback={indicator.kind}
      initial={{ opacity: 1, y: 0, scale: reduceMotion ? 1 : (isDamage ? 0.67 : 0.9) }}
      animate={{
        opacity: [1, 1, 0],
        y: reduceMotion ? 0 : isDamage ? [4, -12, -39] : -9,
        scale: reduceMotion ? 1 : isDamage ? [0.67, 1.18, 1] : [0.9, 1, 1],
      }}
      exit={{ opacity: 0 }}
      transition={{ duration: isDamage ? 0.67 : 0.52, times: [0, 0.32, 1], ease: 'easeOut' }}
      className={`pointer-events-none z-40 flex items-center gap-1 whitespace-nowrap font-display font-extrabold tabular-nums ${
        isDamage
          ? 'px-0.5 text-xl leading-none tracking-tight text-[#ffe0ad] [text-shadow:0_2px_1px_#32121a,0_0_2px_#38101d,0_0_8px_#f05145] [-webkit-text-stroke:0.6px_#572224] sm:text-2xl'
          : `rounded-full border px-1.5 py-0.5 text-[10px] shadow-lg ${
            isGuard ? 'border-cyan-200/80 bg-[#142b3a] text-cyan-50'
            : isShield ? 'border-sky-200/80 bg-slate-800 text-sky-100'
            : 'border-emerald-300/80 bg-emerald-950 text-white'
          }`
      } ${className}`}
    >
      {isShield && <Shield className="h-3 w-3 fill-sky-300/25 text-sky-100" />}
      <span>{isGuard ? (indicator.amount > 0 ? t(`เกราะรับ ${indicator.amount}`, `Armor absorbed ${indicator.amount}`) : t("บล็อก")) : isDamage ? `-${indicator.amount}` : `+${indicator.amount}`}</span>
    </motion.div>
  );
};

export const FloatingEffects: React.FC = () => {
  const { t } = useLocale();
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
                {t(turnBanner.text, turnBanner.subtext)}
              </div>
              <div className="text-[10px] sm:text-xs font-semibold text-tavern-parchment/85 mt-0.5">
                {t(turnBanner.subtext, '')}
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
                ? t("มือเต็ม! การ์ดถูกเผา:")
                : t("มือคู่ต่อสู้เต็ม! เผาการ์ด:")}{' '}
              <span className="text-amber-300">
                {(() => { const card = findCardDef(burnedCardAlert.cardId); return card ? t(card.name, card.nameEn) : t('การ์ด'); })()}
              </span>
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
