import { cardText, useLocale } from '../i18n/Locale';
import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { RefreshCw, Check, Coins, Loader2 } from '@/components/ArcaneIcons';
import type { GameState } from '@/engine/types';
import { getCardDef } from '@/engine/index';
import { useViewportMode } from '@/hooks/useViewportMode';
import { useGameStore } from '@/store/useGameStore';
import { CardView } from './CardView';

interface MulliganModalProps {
  gameState: GameState;
}

export const MulliganModal: React.FC<MulliganModalProps> = ({ gameState }) => {
  const { locale, t } = useLocale();
  const gameMode = useGameStore((s) => s.gameMode);
  const confirmMulligan = useGameStore((s) => s.confirmMulligan);
  const { isMobile } = useViewportMode();
  const [markedIds, setMarkedIds] = useState<string[]>([]);

  const isFirst = gameState.firstPlayer === 'player';
  const hand = gameState.players.player.hand;
  const isWaitingForOpponent =
    gameMode === 'ONLINE' && gameState.players.player.mulliganDone;

  const toggleCard = (instanceId: string) => {
    if (isWaitingForOpponent) return;
    setMarkedIds((prev) =>
      prev.includes(instanceId)
        ? prev.filter((id) => id !== instanceId)
        : [...prev, instanceId],
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="mulligan-title"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.92, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="max-w-3xl w-full max-h-[92dvh] overflow-y-auto tavern-scroll rounded-3xl tavern-dialog tavern-wood-bg border-2 border-tavern-gold-bright p-4 sm:p-6 shadow-[0_24px_60px_rgba(0,0,0,0.9)] text-center space-y-4 sm:space-y-5"
      >
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-tavern-wood-light border border-tavern-gold/60 text-xs font-bold text-tavern-gold-bright">
            {isFirst ? (
              <span>คุณได้เล่นเป็นคนแรก (First Player • {hand.length}{" " + t("ใบ)")}</span>
            ) : (
              <span className="flex items-center gap-1.5">
                <Coins className="w-3.5 h-3.5 text-amber-300" />
                <span>
                  คุณได้เล่นเป็นคนที่สอง (Second Player • {hand.length} ใบ + เหรียญทองนำโชค)
                </span>
              </span>
            )}
          </div>
          <h2 id="mulligan-title" className="font-display font-extrabold text-xl sm:text-2xl text-tavern-parchment">{t("เลือกเปลี่ยนการ์ดเริ่มต้น (Mulligan)")}</h2>
          <p className="text-xs text-tavern-parchment/75">{t("คลิกที่การ์ดที่ต้องการเปลี่ยนกลับเข้าเด็ค เพื่อจั่วใบใหม่ก่อนเข้าสู่ช่วงเลือกมานาเทิร์นที่ 1")}</p>
        </div>

        {/* Opening Hand Cards */}
        <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-4 py-1 sm:py-2">
          {hand.map((cardInst) => {
            const isMarked = markedIds.includes(cardInst.instanceId);
            const cardDef = getCardDef(cardInst.cardId);

            return (
              <button
                key={cardInst.instanceId}
                type="button"
                disabled={isWaitingForOpponent}
                onClick={() => toggleCard(cardInst.instanceId)}
                aria-pressed={isMarked}
                aria-label={`${cardText(locale, cardDef).name} ${isMarked ? t('(เลือกเปลี่ยน)') : t('(เก็บไว้)')}`}
                className={`relative group focus:outline-none focus-visible:ring-2 focus-visible:ring-tavern-gold-bright rounded-xl transition-transform ${
                  isWaitingForOpponent ? 'opacity-80 cursor-default' : 'hover:-translate-y-1'
                }`}
              >
                <CardView card={cardDef} size={isMobile ? 'sm' : 'md'} dimmed={isMarked} />
                {isMarked && (
                  <div className="absolute inset-0 rounded-xl bg-rose-950/65 border-2 border-rose-400 flex flex-col items-center justify-center gap-1 z-30">
                    <RefreshCw className="w-8 h-8 text-rose-200 animate-spin" style={{ animationDuration: '3s' }} />
                    <span className="px-2.5 py-0.5 rounded-full bg-rose-700 text-white text-xs font-bold shadow">{t("เปลี่ยน / Replace")}</span>
                  </div>
                )}
              </button>
            );
          })}

          {!isFirst && (
            <div className="flex flex-col items-center gap-1 opacity-90" title={t("ผู้เล่นคนที่สองจะได้รับเหรียญทอง 0 มานาเมื่อเริ่มเกม")}>
              <CardView cardId="the_coin" size={isMobile ? 'xs' : 'sm'} />
              <span className="text-[10px] font-bold text-amber-300">{t("โบนัสเล่นหลัง")}</span>
            </div>
          )}
        </div>

        {/* Confirm Button or Waiting Banner */}
        <div className="pt-2 flex items-center justify-center gap-3">
          {isWaitingForOpponent ? (
            <div
              role="status"
              className="w-full sm:w-auto px-6 py-3 rounded-2xl bg-sky-950/85 border-2 border-sky-400/75 text-sky-100 font-display font-bold text-sm sm:text-base flex items-center justify-center gap-2.5 shadow-lg"
            >
              <Loader2 className="w-5 h-5 text-sky-300 animate-spin flex-shrink-0" />
              <span>{t("ยืนยันแล้ว — กำลังรอคู่ต่อสู้เลือก Mulligan...")}</span>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => confirmMulligan(markedIds)}
              className="min-h-[46px] px-6 sm:px-8 py-3 rounded-2xl bg-gradient-to-r from-emerald-600 to-emerald-500 hover:brightness-110 text-white font-display font-extrabold text-sm sm:text-base border-2 border-emerald-300 shadow-[0_8px_24px_rgba(16,185,129,0.45)] flex items-center gap-2 transition-all"
            >
              <Check className="w-5 h-5" />
              <span>{t("ยืนยันมือเริ่มต้น (")}{markedIds.length > 0 ? t(`เปลี่ยน ${markedIds.length} ใบ`, `Replace ${markedIds.length} cards`) : t("เก็บทั้งหมด")})
              </span>
            </button>
          )}
        </div>
      </motion.div>
    </div>
  );
};
