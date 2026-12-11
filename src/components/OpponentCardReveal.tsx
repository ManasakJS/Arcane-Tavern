import { useLocale } from '../i18n/Locale';
import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Eye } from '@/components/ArcaneIcons';
import { useGameStore } from '@/store/useGameStore';
import { CardView } from './CardView';

export const OpponentCardReveal: React.FC = () => {
  const { t } = useLocale();
  const opponentRevealCard = useGameStore((s) => s.opponentRevealCard);
  const setOpponentRevealPinned = useGameStore((s) => s.setOpponentRevealPinned);

  return (
    <div className="phone-opponent-reveal fixed left-16 top-[104px] z-40 pointer-events-none">
      <AnimatePresence>
        {opponentRevealCard && (
          <motion.div
            key={opponentRevealCard.id}
            initial={{ opacity: 0, scale: 0.72, x: -24 }}
            animate={{ opacity: 1, scale: 1, x: 0 }}
            exit={{ opacity: 0, scale: 0.85, x: -16 }}
            transition={{ type: 'spring', stiffness: 360, damping: 24 }}
            onMouseEnter={() => setOpponentRevealPinned(true)}
            onMouseLeave={() => setOpponentRevealPinned(false)}
            className="pointer-events-auto flex flex-col items-center gap-1.5 p-2 rounded-2xl bg-black/75 border-2 border-rose-400/80 shadow-[0_14px_38px_rgba(0,0,0,0.88)] backdrop-blur-md"
          >
            <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-rose-950/90 border border-rose-400/60 text-[11px] font-bold text-rose-100">
              <Eye className="w-3.5 h-3.5 text-rose-300" />
              <span>{t("คู่ต่อสู้เล่นการ์ด")}</span>
              <span className="font-display font-extrabold text-sky-300">
                ({opponentRevealCard.manaSpent}{" " + t("มานา)")}</span>
            </div>
            <CardView cardId={opponentRevealCard.cardId} size="md" />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
