import { useLocale } from '../i18n/Locale';
import React, { useEffect, useId, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { RotateCcw, Home, Palette, Loader2, Swords } from 'lucide-react';
import type { CardDefinition, GameState } from '@/engine/types';
import { getColorDef } from '@/engine/index';
import { PVE_NPC_MATCHES } from '@/engine/pveNpcMatches';
import { useGameStore } from '@/store/useGameStore';
import { HeroSelectModal } from './HeroSelectModal';
import { DeckCardDetail } from './DeckCardDetail';
import { MatchTurningPoints } from './MatchTurningPoints';
import './GameOverModal.css';
import victoryScene from '@/assets/match-end-victory.webp';
import defeatScene from '@/assets/match-end-defeat.webp';
import drawScene from '@/assets/match-end-draw.webp';

interface GameOverModalProps {
  gameState: GameState;
}

type Verdict = 'victory' | 'defeat' | 'draw';
const sceneByVerdict = { victory: victoryScene, defeat: defeatScene, draw: drawScene };
const motes = [[10,27],[16,59],[25,14],[33,76],[38,34],[45,19],[50,61],[54,42],[61,18],[70,60],[76,24],[86,50]] as const;
const crestColors = ['#f8cd61', '#f8eee1', '#7be2f6', '#b296f5', '#ff8f7d', '#9ddd8c', '#b9bfcb'];

function VerdictSeal({ verdict }: { verdict: Verdict }) {
  const gradient = useId();
  const bloom = useId();
  const shape = verdict === 'victory'
    ? 'M86 71 99 83 110 64 121 83 134 71 130 100H90Z M93 106h34'
    : verdict === 'defeat'
    ? 'M110 64 136 76V91Q136 109 110 119Q84 109 84 91V76Z M115 68 101 88 115 91 103 111'
    : 'M110 65v50m-14 0h28m-38-35h48m-38 0-11 20h22Zm28 0-11 20h22Z';
  return (
    <svg className="match-end-seal" viewBox="0 0 220 186" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={gradient} x1="0" x2=".78" y1="0" y2="1" gradientUnits="objectBoundingBox">
          <stop stopColor="var(--end-bright)" />
          <stop offset=".46" stopColor="var(--end-accent)" />
          <stop offset="1" stopColor="var(--end-metal)" />
        </linearGradient>
        <radialGradient id={bloom}>
          <stop stopColor="var(--end-accent)" stopOpacity=".30" />
          <stop offset="1" stopColor="var(--end-accent)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="110" cy="92" rx="106" ry="90" fill={`url(#${bloom})`}/>
      <g className="match-end-seal-rays" fill="currentColor">
        {Array.from({ length: 12 }, (_, i) => (
          <path key={i} d={i%3===0 ? 'M110 4l3 33h-6Z' : 'M110 12l1.1 28h-2.2Z'}
            opacity={i%3===0 ? .30 : .18} transform={`rotate(${i*30} 110 92)`}/>
        ))}
      </g>
      <g fill="none" stroke="currentColor">
        <circle cx="110" cy="92" r="80" strokeOpacity=".27" strokeDasharray="1.4 4.8" />
        <circle cx="110" cy="92" r="68" strokeOpacity=".56" />
        <circle cx="110" cy="92" r="75" strokeOpacity=".3" />
        <path d="M18 92h28m128 0h28M110 1v23m0 136v23M47 30l20 20m86 84 20 20m0-124-20 20m-86 84-20 20" strokeOpacity=".38" />
        <path d="M110 37 158 64v55l-48 27-48-27V64Z" stroke={`url(#${gradient})`} strokeWidth="2" fill="#100f19" />
        <path d="M110 44 152 68v47l-42 24-42-24V68Z" strokeOpacity=".35" />
        <path d={shape} stroke={`url(#${gradient})`} strokeWidth="4.1" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      {verdict === 'victory' && (
        <g fill="currentColor" opacity=".76">
          {[1, -1].map((side) => (
            <g key={side} transform={side === 1 ? undefined : 'translate(220 0) scale(-1 1)'}>
              <path d="M98 143Q67 133 61 104" fill="none" stroke="currentColor" strokeWidth="1.25"/>
              <path d="M91 140q-14 4-22-4 13-2 22 4Zm-11-6q-12 0-17-10 12 1 17 10Zm-9-8q-11-3-13-14 11 5 13 14Zm11 8q-7-5-6-13 8 4 6 13Zm-10-8q-5-8-2-15 7 6 2 15Z"/>
            </g>
          ))}
        </g>
      )}
      <g stroke="#130e16" strokeWidth="1.4">
        {crestColors.map((color, i) => {
          const angle = -Math.PI/2 + (i * 2 * Math.PI)/crestColors.length;
          return <rect key={color} x={-4} y={-4} width="8" height="8" rx="1.2" fill={color}
            transform={`translate(${110+68*Math.cos(angle)} ${92+68*Math.sin(angle)}) rotate(45)`}/>;
        })}
      </g>
    </svg>
  );
}

export const GameOverModal: React.FC<GameOverModalProps> = ({ gameState }) => {
  const { t } = useLocale();
  const gameMode = useGameStore((s) => s.gameMode);
  const practice = useGameStore((s) => s.practiceCardId !== null);
  const online = useGameStore((s) => s.online);
  const rematch = useGameStore((s) => s.rematch);
  const returnToLobby = useGameStore((s) => s.returnToLobby);
  const returnToPveCampaign = useGameStore((s) => s.returnToPveCampaign);
  const pveNpcId = useGameStore((s) => s.pveActiveNpcId);
  const pveAccount = useGameStore(s => s.pveAccountId);
  const pveSaving = useGameStore(s => s.pveSaving);
  const pveSaveError = useGameStore(s => s.pveSaveError);
  const pveResult = useGameStore((s) => s.pveLastResult);
  const requestRematch = useGameStore((s) => s.requestRematch);
  const leaveOnlineMatch = useGameStore((s) => s.leaveOnlineMatch);
  const getDeckList = useGameStore((s) => s.getDeckList);
  const [heroSelectOpen, setHeroSelectOpen] = useState(false);
  const [recapCard, setRecapCard] = useState<CardDefinition | null>(null);
  const recapTrigger = useRef<HTMLButtonElement | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const reduceMotion = useReducedMotion();
  const titleId = useId();
  const detailId = useId();
  useEffect(() => {
    if (!heroSelectOpen) {
      headingRef.current?.focus({ preventScroll: true });
      return;
    }
    document.getElementById('hero-select-title')?.closest('[role="dialog"]')
      ?.querySelector('button')?.focus({ preventScroll: true });
  }, [heroSelectOpen]);

  const closeRecapCard = () => {
    setRecapCard(null);
    requestAnimationFrame(() => recapTrigger.current?.focus({ preventScroll: true }));
  };

  const isOnline = gameMode === 'ONLINE';
  const { winner, endReason, stats } = gameState;
  const isWin = winner === 'PLAYER_WIN';
  const isDraw = winner === 'DRAW';

  const pveOpponent = pveNpcId ? PVE_NPC_MATCHES.find((npc) => npc.id === pveNpcId) : undefined;
  const opponentLabel = (() => {
    if (isOnline) return online.opponentName?.trim() || t('คู่ต่อสู้');
    if (pveOpponent) return pveOpponent.npc;
    const aiDeck = getDeckList().find((d) => d.id === gameState.players.ai.deckId);
    if (aiDeck) return `${t(aiDeck.name, aiDeck.nameEn)} (AI)`;
    const aiColors = gameState.players.ai.hero.colors;
    return aiColors.length > 1
      ? `${aiColors.map((c) => t(getColorDef(c).name, getColorDef(c).nameEn)).join(' / ')} (AI)`
      : t(getColorDef(gameState.players.ai.hero.color).aiTitle);
  })();

  const pveIncomplete = Boolean(pveNpcId) && isWin && gameState.pveObjective?.status !== 'WON';
  const verdict: Verdict = pveIncomplete ? 'draw' : isWin ? 'victory' : isDraw ? 'draw' : 'defeat';
  const title = pveIncomplete ? t('ยังไม่ผ่าน Episode', 'Episode incomplete')
    : isWin ? t("ชัยชนะ!") : isDraw ? t("เสมอ!") : t("พ่ายแพ้");

  const subtitle =
    pveIncomplete
      ? t('ชนะ NPC แล้ว แต่ภารกิจยังไม่ครบ จึงยังไม่ผ่าน Episode', 'You won the duel, but the Episode objective is incomplete.')
      : endReason === 'PVE_OBJECTIVE' && gameState.pveObjective
      ? gameState.pveObjective.resultDetail ?? (isWin ? t('ทำภารกิจสำเร็จ', 'Objective completed') : t('ภารกิจไม่สำเร็จ', 'Objective failed'))
      : endReason === 'CLOCK_EXPIRED'
      ? isWin
        ? t(`${opponentLabel} หมดเวลาการแข่งขัน (Clock Expired)! คุณได้รับชัยชนะ`, `${opponentLabel} ran out of time. You win!`)
        : isDraw
        ? t("ทั้งสองฝ่ายหมดเวลาการแข่งขันพร้อมกัน")
        : t("เวลาการแข่งขันของคุณหมดลงแล้ว (Clock Expired)")
      : endReason === 'CONCEDE'
      ? isWin
        ? t(`${opponentLabel} ขอยอมแพ้! คุณได้รับชัยชนะ`, `${opponentLabel} conceded. You win!`)
        : t("คุณยอมแพ้ในแมตช์นี้")
      : isWin
      ? t(`คุณเอาชนะ ${opponentLabel} ได้สำเร็จ!`, `You defeated ${opponentLabel}!`)
      : isDraw
      ? t("ทั้งสองฝ่ายพลังชีวิตหมดพร้อมกัน")
      : isOnline
      ? t(`พ่ายแพ้ให้ ${opponentLabel} — ลองขอรีแมตช์หรือปรับเด็คใหม่ได้เลย!`, `You lost to ${opponentLabel}. Try a rematch or adjust your deck!`)
      : t("พลังชีวิตของคุณหมดลงแล้ว ลองปรับกลยุทธ์หรือจัดเด็คใหม่ในแมตช์ถัดไป!");

  const statRows = [
    {
      label: t('HP คงเหลือ', 'Remaining HP'),
      player: `${Math.max(0, gameState.players.player.hero.hp)} HP`,
      ai: `${Math.max(0, gameState.players.ai.hero.hp)} HP`,
    },
    { label: 'จำนวนเทิร์นทั้งหมด', player: stats.turnsPlayed, ai: stats.turnsPlayed },
    { label: 'การ์ดที่เล่นไป', player: stats.cardsPlayed.player, ai: stats.cardsPlayed.ai },
    { label: 'ความเสียหายที่ทำได้', player: stats.damageDealt.player, ai: stats.damageDealt.ai },
    { label: 'ครีเจอร์ที่ทำลาย', player: stats.minionsDestroyed.player, ai: stats.minionsDestroyed.ai },
  ];

  const rematchLabel = online.rematchRequestedBySelf
    ? t("รอคู่ต่อสู้ตอบรับ...")
    : online.rematchRequestedByOpponent
    ? t("คู่ต่อสู้ขอรีแมตช์! กดเพื่อเริ่ม")
    : t("ขอรีแมตช์ (Rematch)");

  return (
    <>
      <div className="match-end-overlay" data-verdict={verdict} data-pve-result={Boolean(pveNpcId) || undefined} role={heroSelectOpen || recapCard ? undefined : 'dialog'}
        aria-modal={heroSelectOpen || recapCard ? undefined : true} aria-labelledby={titleId} aria-describedby={detailId}
        aria-hidden={heroSelectOpen || !!recapCard || undefined}
        onKeyDown={(event) => {
          if (event.key !== 'Tab' || heroSelectOpen || recapCard) return;
          const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled):not([hidden] *)'));
          const first = buttons[0], last = buttons[buttons.length - 1];
          if (!first || !last) return;
          if (event.shiftKey && (document.activeElement === first || document.activeElement === headingRef.current)) {
            event.preventDefault(); last.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault(); first.focus();
          }
        }}
      >
        <motion.div className="match-end-frame"
          initial={reduceMotion ? false : pveNpcId ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 12 }}
          animate={pveNpcId ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: pveNpcId ? 0.16 : 0.35, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="match-end-cinematic" aria-hidden="true">
            <img src={sceneByVerdict[verdict]} alt="" decoding="async" />
            {!pveNpcId && <div className="match-end-motes">
              {motes.map(([x,y],i) => (
                <i key={x} style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${i * -.38}s` }} />
              ))}
            </div>}
          </div>
          <span className="match-end-corner" data-corner="tl" aria-hidden="true" />
          <span className="match-end-corner" data-corner="tr" aria-hidden="true" />
          <span className="match-end-corner" data-corner="bl" aria-hidden="true" />
          <span className="match-end-corner" data-corner="br" aria-hidden="true" />
          <div className="match-end-layout">
            <div className="match-end-banner">
              <div className="match-end-brand">THE SEVEN CRESTS</div>
              <VerdictSeal verdict={verdict}/>
              <div className="match-end-kicker" aria-hidden="true">{verdict}</div>
              <h2 id={titleId} tabIndex={-1} ref={headingRef}>{title}</h2>
              <p id={detailId}>{subtitle}</p>
              {isOnline && online.pvpReward && (
                <p role="status" className="rounded-lg border border-amber-400/50 bg-amber-950/60 px-3 py-1 font-bold text-amber-100">
                  {t('รางวัล PvP','PvP reward')} +{online.pvpReward.amount} Gold
                  {online.pvpReward.timeBonus > 0 && <> · {t('รวมโบนัสเวลา','Time included')} +{online.pvpReward.timeBonus}</>}
                  {online.pvpReward.streak > 0 && <> · {t('ชนะต่อเนื่อง','Win streak')} {online.pvpReward.streak}</>}
                  {online.pvpReward.streak >= 5 && online.pvpReward.amount > 0 && ' ×1.5'}
                </p>
              )}
              {isOnline && isWin && online.midasPvpGold !== undefined && (
                <p role="status" className="rounded-lg border border-amber-400/50 bg-amber-950/60 px-3 py-1 font-bold text-amber-100">
                  {online.midasPvpGold > 0
                    ? t(`สมบัติไมดาสมอบ +${online.midasPvpGold} ทองเข้าบัญชี`, `Midas’s treasure grants +${online.midasPvpGold} Gold to your account.`)
                    : t('สมบัติไมดาสไม่มอบทองในแมตช์นี้','Midas’s treasure granted no Gold this match.')}
                </p>
              )}
              {pveNpcId && pveSaving && <p role="status">{t('กำลังบันทึกผลแมตช์…','Saving match result…')}</p>}
              {pveNpcId && pveSaveError && <p role="alert">{t('ยังไม่บันทึก กลับแผนที่เพื่อลองใหม่','Not saved. Retry on the campaign map.')}</p>}
              {pveNpcId && pveResult?.npcId === pveNpcId && pveResult.goldAwarded > 0 && (
                <p className="rounded-lg border border-amber-400/50 bg-amber-950/60 px-3 py-1 font-bold text-amber-100">
                  {pveAccount ? t('รางวัลเข้าบัญชีแล้ว +' + pveResult.goldAwarded + ' ทอง', 'Account credited +' + pveResult.goldAwarded + ' Gold') : t(`รางวัลเคลียร์บทครั้งแรก +${pveResult.goldAwarded} ทอง (เซฟในเครื่อง)`, `First chapter clear +${pveResult.goldAwarded} Gold (local)`)}
                </p>
              )}
            </div>

            <div className="match-end-report">
              <div className="match-end-report-heading">
                <span className="match-end-kicker">BATTLE RECORD</span>
                <h3>{t("สถิติแมตช์")}</h3>
              </div>
              <table className="match-end-stats">
                <thead>
                  <tr>
                    <th scope="col">{t("รายการ")}</th>
                    <th scope="col">{t("คุณ")}</th>
                    <th scope="col" title={isOnline ? opponentLabel : undefined}>{isOnline ? opponentLabel : 'AI'}</th>
                  </tr>
                </thead>
                <tbody>
                  {statRows.map((row) => (
                    <tr key={row.label}>
                      <th scope="row">{row.label}</th>
                      <td>{row.player}</td>
                      <td>{row.ai}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <MatchTurningPoints key={gameState.matchId} opponentLabel={isOnline ? opponentLabel : 'AI'} onInspect={(card, trigger) => {
            recapTrigger.current = trigger;
            setRecapCard(card);
          }} />
          <div className="match-end-actions" data-mode={isOnline ? 'online' : 'bot'}>
            {isOnline ? (
              <>
                <button type="button" className="match-end-action match-end-action-primary"
                  data-ready={online.rematchRequestedByOpponent && !online.rematchRequestedBySelf || undefined}
                  disabled={online.rematchRequestedBySelf || heroSelectOpen} onClick={() => requestRematch()}>
                  {online.rematchRequestedBySelf
                    ? <Loader2 className="match-end-spinner" aria-hidden="true" />
                    : online.rematchRequestedByOpponent
                    ? <Swords aria-hidden="true" />
                    : <RotateCcw aria-hidden="true" />}
                  <span aria-live="polite">{rematchLabel}</span>
                </button>
                <button type="button" className="match-end-action" onClick={() => leaveOnlineMatch()}>
                  <Home aria-hidden="true" />{" " + t("กลับหน้าล็อบบี้")}</button>
              </>
            ) : (
              <>
                <button type="button" className="match-end-action match-end-action-primary"
                  disabled={heroSelectOpen} onClick={() => rematch()}>
                  <RotateCcw aria-hidden="true" />{" " + (pveNpcId ? t("เลือกด่านเดิมแล้วอ่านบทอีกครั้ง", "Replay episode with dialogue") : practice ? t("ลองการ์ดอีกครั้ง", "Try again") : t("เล่นซ้ำเด็คเดิม"))}</button>
                {!practice && !pveNpcId && <button type="button" className="match-end-action match-end-action-alt"
                  disabled={heroSelectOpen} onClick={() => setHeroSelectOpen(true)}>
                  <Palette aria-hidden="true" />{" " + t("เปลี่ยนเด็ค / เล่นอีกครั้ง")}</button>}
                <button type="button" className="match-end-action" disabled={heroSelectOpen} onClick={() => pveNpcId ? returnToPveCampaign() : returnToLobby()}>
                  <Home aria-hidden="true" />{" " + (pveNpcId ? t("กลับแผนที่ PvE", "Back to PvE map") : practice ? t("กลับคลังการ์ด", "Back to collection") : t("กลับหน้าหลัก"))}</button>
              </>
            )}
          </div>
        </motion.div>
      </div>
      {recapCard && <DeckCardDetail card={recapCard} onClose={closeRecapCard} />}
      {!isOnline && !practice && !pveNpcId && <HeroSelectModal open={heroSelectOpen} onClose={() => setHeroSelectOpen(false)} />}
    </>
  );
};
