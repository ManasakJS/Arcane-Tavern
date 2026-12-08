import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { RefreshCw, Check, Coins } from 'lucide-react';
import type { GameState } from '@/engine/types';
import { getCardDef } from '@/engine/index';
import { useGameStore } from '@/store/useGameStore';
import { CardView } from './CardView';

interface MulliganModalProps {
  gameState: GameState;
}

export const MulliganModal: React.FC<MulliganModalProps> = ({ gameState }) => {
  const confirmMulligan = useGameStore((s) => s.confirmMulligan);
  const [markedIds, setMarkedIds] = useState<string[]>([]);

  const isFirst = gameState.firstPlayer === 'player';
  const hand = gameState.players.player.hand;

  const toggleCard = (instanceId: string) => {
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
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.92, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="max-w-3xl w-full max-h-[90vh] overflow-y-auto tavern-scroll rounded-3xl tavern-wood-bg border-2 border-tavern-gold-bright p-6 shadow-[0_24px_60px_rgba(0,0,0,0.9)] text-center space-y-5"
      >
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-tavern-wood-light border border-tavern-gold/60 text-xs font-bold text-tavern-gold-bright">
            {isFirst ? (
              <span>คุณได้เล่นเป็นคนแรก (First Player • {hand.length} ใบ)</span>
            ) : (
              <span className="flex items-center gap-1.5">
                <Coins className="w-3.5 h-3.5 text-amber-300" />
                <span>
                  คุณได้เล่นเป็นคนที่สอง (Second Player • {hand.length} ใบ + เหรียญทองนำโชค)
                </span>
              </span>
            )}
          </div>
          <h2 id="mulligan-title" className="font-display font-extrabold text-2xl text-tavern-parchment">
            เลือกเปลี่ยนการ์ดเริ่มต้น (Mulligan)
          </h2>
          <p className="text-xs text-tavern-parchment/75">
            คลิกที่การ์ดที่ต้องการเปลี่ยนกลับเข้าเด็ค เพื่อจั่วใบใหม่ก่อนเข้าสู่ช่วงเลือกมานาเทิร์นที่ 1
          </p>
        </div>

        {/* Opening Hand Cards */}
        <div className="flex flex-wrap items-center justify-center gap-4 py-2">
          {hand.map((cardInst) => {
            const isMarked = markedIds.includes(cardInst.instanceId);
            const cardDef = getCardDef(cardInst.cardId);

            return (
              <button
                key={cardInst.instanceId}
                type="button"
                onClick={() => toggleCard(cardInst.instanceId)}
                aria-pressed={isMarked}
                aria-label={`${cardDef.name} ${isMarked ? '(เลือกเปลี่ยน)' : '(เก็บไว้)'}`}
                className="relative group focus:outline-none focus-visible:ring-2 focus-visible:ring-tavern-gold-bright rounded-xl transition-transform hover:-translate-y-1"
              >
                <CardView card={cardDef} size="md" dimmed={isMarked} />
                {isMarked && (
                  <div className="absolute inset-0 rounded-xl bg-rose-950/65 border-2 border-rose-400 flex flex-col items-center justify-center gap-1 z-30">
                    <RefreshCw className="w-8 h-8 text-rose-200 animate-spin" style={{ animationDuration: '3s' }} />
                    <span className="px-2.5 py-0.5 rounded-full bg-rose-700 text-white text-xs font-bold shadow">
                      เปลี่ยน / Replace
                    </span>
                  </div>
                )}
              </button>
            );
          })}

          {!isFirst && (
            <div className="flex flex-col items-center gap-1 opacity-90" title="ผู้เล่นคนที่สองจะได้รับเหรียญทอง 0 มานาเมื่อเริ่มเกม">
              <CardView cardId="the_coin" size="sm" />
              <span className="text-[10px] font-bold text-amber-300">โบนัสเล่นหลัง</span>
            </div>
          )}
        </div>

        {/* Confirm Button */}
        <div className="pt-2 flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => confirmMulligan(markedIds)}
            className="px-8 py-3 rounded-2xl bg-gradient-to-r from-emerald-600 to-emerald-500 hover:brightness-110 text-white font-display font-extrabold text-base border-2 border-emerald-300 shadow-[0_8px_24px_rgba(16,185,129,0.45)] flex items-center gap-2 transition-all"
          >
            <Check className="w-5 h-5" />
            <span>
              ยืนยันมือเริ่มต้น ({markedIds.length > 0 ? `เปลี่ยน ${markedIds.length} ใบ` : 'เก็บทั้งหมด'})
            </span>
          </button>
        </div>
      </motion.div>
    </div>
  );
};
