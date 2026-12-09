import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Trophy, Skull, Scale, RotateCcw, Home, Palette, Loader2, Swords } from 'lucide-react';
import type { GameState } from '@/engine/types';
import { getColorDef } from '@/engine/index';
import { useGameStore } from '@/store/useGameStore';
import { HeroSelectModal } from './HeroSelectModal';

interface GameOverModalProps {
  gameState: GameState;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({ gameState }) => {
  const gameMode = useGameStore((s) => s.gameMode);
  const online = useGameStore((s) => s.online);
  const rematch = useGameStore((s) => s.rematch);
  const returnToLobby = useGameStore((s) => s.returnToLobby);
  const requestRematch = useGameStore((s) => s.requestRematch);
  const leaveOnlineMatch = useGameStore((s) => s.leaveOnlineMatch);
  const getDeckList = useGameStore((s) => s.getDeckList);
  const [heroSelectOpen, setHeroSelectOpen] = useState(false);

  const isOnline = gameMode === 'ONLINE';
  const { winner, endReason, stats } = gameState;
  const isWin = winner === 'PLAYER_WIN';
  const isDraw = winner === 'DRAW';

  const aiDeck = getDeckList().find((d) => d.id === gameState.players.ai.deckId);
  const aiColors = gameState.players.ai.hero.colors;
  const aiTitle = aiDeck
    ? `${aiDeck.name} (AI)`
    : aiColors.length > 1
    ? `${aiColors.map((c) => getColorDef(c).name).join(' / ')} (AI)`
    : getColorDef(gameState.players.ai.hero.color).aiTitle;

  const opponentLabel = isOnline
    ? online.opponentName?.trim() || 'คู่ต่อสู้'
    : aiTitle;

  const title = isWin
    ? 'ชัยชนะ! (VICTORY)'
    : isDraw
    ? 'เสมอ! (DRAW)'
    : 'พ่ายแพ้ (DEFEAT)';

  const subtitle =
    endReason === 'CLOCK_EXPIRED'
      ? isWin
        ? `${opponentLabel} หมดเวลาการแข่งขัน (Clock Expired)! คุณได้รับชัยชนะ`
        : isDraw
        ? 'ทั้งสองฝ่ายหมดเวลาการแข่งขันพร้อมกัน'
        : 'เวลาการแข่งขันของคุณหมดลงแล้ว (Clock Expired)'
      : endReason === 'CONCEDE'
      ? isWin
        ? `${opponentLabel} ขอยอมแพ้! คุณได้รับชัยชนะ`
        : 'คุณยอมแพ้ในแมตช์นี้'
      : isWin
      ? `คุณเอาชนะ ${opponentLabel} ได้สำเร็จ!`
      : isDraw
      ? 'ทั้งสองฝ่ายพลังชีวิตหมดพร้อมกัน'
      : isOnline
      ? `พ่ายแพ้ให้ ${opponentLabel} — ลองขอรีแมตช์หรือปรับเด็คใหม่ได้เลย!`
      : 'พลังชีวิตของคุณหมดลงแล้ว ลองปรับกลยุทธ์หรือจัดเด็คใหม่ในแมตช์ถัดไป!';

  const statRows = [
    {
      label: 'HP คงเหลือ (จาก 30)',
      player: `${Math.max(0, gameState.players.player.hero.hp)} HP`,
      ai: `${Math.max(0, gameState.players.ai.hero.hp)} HP`,
    },
    { label: 'จำนวนเทิร์นทั้งหมด', player: stats.turnsPlayed, ai: stats.turnsPlayed },
    { label: 'การ์ดที่เล่นไป', player: stats.cardsPlayed.player, ai: stats.cardsPlayed.ai },
    { label: 'ความเสียหายที่ทำได้', player: stats.damageDealt.player, ai: stats.damageDealt.ai },
    { label: 'ครีเจอร์ที่ทำลาย', player: stats.minionsDestroyed.player, ai: stats.minionsDestroyed.ai },
  ];

  const rematchLabel = online.rematchRequestedBySelf
    ? 'รอคู่ต่อสู้ตอบรับ...'
    : online.rematchRequestedByOpponent
    ? 'คู่ต่อสู้ขอรีแมตช์! กดเพื่อเริ่ม'
    : 'ขอรีแมตช์ (Rematch)';

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="gameover-title"
        className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.85, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 320, damping: 24 }}
          className={`w-[calc(100vw-24px)] max-w-md max-h-[92dvh] overflow-y-auto tavern-scroll rounded-3xl tavern-dialog tavern-wood-bg border-2 p-4 sm:p-6 shadow-[0_24px_64px_rgba(0,0,0,0.95)] space-y-4 sm:space-y-5 ${
            isWin
              ? 'border-tavern-gold-bright'
              : isDraw
              ? 'border-amber-400'
              : 'border-rose-500/80'
          }`}
        >
          {/* Banner */}
          <div className="text-center space-y-2">
            <div
              className={`mx-auto w-14 h-14 sm:w-16 sm:h-16 rounded-full border-2 flex items-center justify-center shadow-lg ${
                isWin
                  ? 'bg-amber-500/20 border-tavern-gold-bright text-tavern-gold-bright'
                  : isDraw
                  ? 'bg-sky-500/20 border-sky-300 text-sky-300'
                  : 'bg-rose-500/20 border-rose-400 text-rose-400'
              }`}
            >
              {isWin ? (
                <Trophy className="w-7 h-7 sm:w-8 sm:h-8" />
              ) : isDraw ? (
                <Scale className="w-7 h-7 sm:w-8 sm:h-8" />
              ) : (
                <Skull className="w-7 h-7 sm:w-8 sm:h-8" />
              )}
            </div>
            <h2 id="gameover-title" className="font-display font-extrabold text-2xl sm:text-3xl text-tavern-parchment">
              {title}
            </h2>
            <p className="text-xs text-tavern-parchment/80">{subtitle}</p>
          </div>

          {/* Statistics Table */}
          <div className="rounded-2xl bg-black/35 border border-tavern-gold/30 overflow-hidden">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-black/30 text-tavern-gold-bright border-b border-tavern-gold/25">
                  <th className="py-2 px-3 text-left font-bold">สถิติแมตช์ (Stats)</th>
                  <th className="py-2 px-3 text-center font-bold">คุณ</th>
                  <th className="py-2 px-3 text-center font-bold truncate max-w-[120px]">
                    {isOnline ? opponentLabel : 'AI'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-tavern-gold/15">
                {statRows.map((row) => (
                  <tr key={row.label}>
                    <td className="py-2 px-3 text-tavern-parchment/85">{row.label}</td>
                    <td className="py-2 px-3 text-center font-display font-bold text-emerald-300 tabular-nums">
                      {row.player}
                    </td>
                    <td className="py-2 px-3 text-center font-display font-bold text-rose-300 tabular-nums">
                      {row.ai}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Action Buttons */}
          {isOnline ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                disabled={online.rematchRequestedBySelf}
                onClick={() => requestRematch()}
                className={`min-h-[46px] py-3 px-4 rounded-xl font-display font-extrabold text-xs sm:text-sm border flex items-center justify-center gap-2 shadow-lg transition-all ${
                  online.rematchRequestedBySelf
                    ? 'bg-sky-950/80 border-sky-400/60 text-sky-200 cursor-wait'
                    : online.rematchRequestedByOpponent
                    ? 'bg-gradient-to-r from-emerald-500 to-cyan-500 hover:brightness-110 border-emerald-200 text-slate-950 animate-pulse'
                    : 'bg-gradient-to-r from-amber-600 to-tavern-gold hover:brightness-110 border-tavern-gold-bright text-tavern-ink'
                }`}
              >
                {online.rematchRequestedBySelf ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : online.rematchRequestedByOpponent ? (
                  <Swords className="w-4 h-4" />
                ) : (
                  <RotateCcw className="w-4 h-4" />
                )}
                <span>{rematchLabel}</span>
              </button>

              <button
                type="button"
                onClick={() => leaveOnlineMatch()}
                className="min-h-[46px] py-3 px-4 rounded-xl bg-tavern-wood-light hover:bg-tavern-wood text-tavern-parchment font-bold text-xs sm:text-sm border border-tavern-gold/50 flex items-center justify-center gap-2"
              >
                <Home className="w-4 h-4" />
                <span>กลับหน้าล็อบบี้</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => rematch()}
                className="min-h-[44px] py-3 px-3 rounded-xl bg-gradient-to-r from-amber-600 to-tavern-gold hover:brightness-110 text-tavern-ink font-display font-extrabold text-xs border border-tavern-gold-bright flex items-center justify-center gap-1.5 shadow-lg"
              >
                <RotateCcw className="w-4 h-4" />
                <span>เล่นซ้ำเด็คเดิม</span>
              </button>
              <button
                type="button"
                onClick={() => setHeroSelectOpen(true)}
                className="min-h-[44px] py-3 px-3 rounded-xl bg-indigo-900/90 hover:bg-indigo-800 text-sky-100 font-bold text-xs border border-sky-400/60 flex items-center justify-center gap-1.5 shadow"
              >
                <Palette className="w-4 h-4" />
                <span>เปลี่ยนเด็ค / เล่นอีกครั้ง</span>
              </button>
              <button
                type="button"
                onClick={() => returnToLobby()}
                className="min-h-[44px] py-3 px-3 rounded-xl bg-tavern-wood-light hover:bg-tavern-wood text-tavern-parchment font-bold text-xs border border-tavern-gold/50 flex items-center justify-center gap-1.5"
              >
                <Home className="w-4 h-4" />
                <span>กลับหน้าหลัก</span>
              </button>
            </div>
          )}
        </motion.div>
      </div>

      {!isOnline && (
        <HeroSelectModal
          open={heroSelectOpen}
          onClose={() => setHeroSelectOpen(false)}
        />
      )}
    </>
  );
};
