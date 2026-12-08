import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence, useAnimationControls } from 'framer-motion';
import {
  BookOpen,
  Flag,
  Volume2,
  VolumeX,
  Hourglass,
  Sparkles,
  Swords,
  Shield,
  Zap,
} from 'lucide-react';
import type { PlayerId, TargetRef } from '@/engine/types';
import { canAttackCreature, hasPlayableInstant } from '@/engine/index';
import { useGameStore } from '@/store/useGameStore';
import { HeroPortrait } from './HeroPortrait';
import { ManaTray } from './ManaTray';
import { Battlefield } from './Battlefield';
import { HandFan, OpponentHandBar, type HandDragStatus } from './HandFan';
import { TargetingArrow } from './TargetingArrow';
import { CombatLinksOverlay } from './CombatLinksOverlay';
import { FloatingEffects } from './FloatingEffects';
import { TurnRope } from './TurnRope';
import { ActionLog } from './ActionLog';
import { MulliganModal } from './MulliganModal';
import { GameOverModal } from './GameOverModal';
import { CardView } from './CardView';
import { VfxCanvas } from './VfxCanvas';
import { OpponentCardReveal } from './OpponentCardReveal';

function isHeroTargetable(validTargets: TargetRef[], playerId: PlayerId): boolean {
  return validTargets.some((t) => t.kind === 'HERO' && t.playerId === playerId);
}

export const GameBoard: React.FC = () => {
  const displayState = useGameStore((s) => s.displayState);
  const gameState = useGameStore((s) => s.gameState);
  const isAnimating = useGameStore((s) => s.isAnimating);
  const attackingMinionId = useGameStore((s) => s.attackingMinionId);
  const interaction = useGameStore((s) => s.interaction);
  const damagedTargets = useGameStore((s) => s.damagedTargets);
  const hoveredCard = useGameStore((s) => s.hoveredCard);
  const boardShake = useGameStore((s) => s.boardShake);
  const settings = useGameStore((s) => s.settings);
  const turnSecondsLeft = useGameStore((s) => s.turnSecondsLeft);

  const commitTarget = useGameStore((s) => s.commitTarget);
  const cancelInteraction = useGameStore((s) => s.cancelInteraction);
  const enterCombat = useGameStore((s) => s.enterCombat);
  const attackWithAll = useGameStore((s) => s.attackWithAll);
  const confirmAttackers = useGameStore((s) => s.confirmAttackers);
  const confirmBlockers = useGameStore((s) => s.confirmBlockers);
  const passCombatTricks = useGameStore((s) => s.passCombatTricks);
  const endTurn = useGameStore((s) => s.endTurn);
  const concede = useGameStore((s) => s.concede);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const setHowToPlayOpen = useGameStore((s) => s.setHowToPlayOpen);

  const [dragStatus, setDragStatus] = useState<HandDragStatus>({
    isDragging: false,
    insertIndex: null,
    spellArrow: null,
  });
  const [confirmConcedeOpen, setConfirmConcedeOpen] = useState(false);
  const shakeControls = useAnimationControls();
  const lastDragEndRef = useRef(0);
  const prevDraggingRef = useRef(false);

  const handleDragStatusChange = useCallback((status: HandDragStatus) => {
    if (prevDraggingRef.current && !status.isDragging) {
      lastDragEndRef.current = performance.now();
    }
    prevDraggingRef.current = status.isDragging;
    setDragStatus(status);
  }, []);

  useEffect(() => {
    if (settings.fxQuality === 'low' || !boardShake) {
      shakeControls.set({ x: 0, y: 0 });
      return;
    }
    const shakePx =
      boardShake.intensity === 'heavy'
        ? 11
        : boardShake.intensity === 'medium'
        ? 6
        : 3;
    void shakeControls.start({
      x: [0, -shakePx, shakePx, -shakePx * 0.6, shakePx * 0.6, 0],
      y: [0, shakePx * 0.5, -shakePx * 0.5, shakePx * 0.3, 0],
      transition: { duration: 0.24, ease: 'easeOut' },
    });
  }, [boardShake, settings.fxQuality, shakeControls]);

  useEffect(() => {
    if (!confirmConcedeOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setConfirmConcedeOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirmConcedeOpen]);

  const state = displayState ?? gameState;
  if (!state) return null;

  const hoveredStillPresent =
    hoveredCard !== null &&
    (!hoveredCard.instanceId ||
      state.players.player.hand.some((c) => c.instanceId === hoveredCard.instanceId) ||
      state.players.player.board.some((m) => m.instanceId === hoveredCard.instanceId) ||
      state.players.ai.board.some((m) => m.instanceId === hoveredCard.instanceId));

  const isPlaying = state.phase === 'PLAYING';
  const isPlayerTurn = isPlaying && state.activePlayer === 'player';

  const isHumanPriority =
    isPlaying &&
    (state.turnStep === 'DECLARE_BLOCKERS'
      ? state.combat?.defendingPlayer === 'player'
      : state.turnStep === 'COMBAT_TRICKS'
      ? state.combat?.priorityPlayer === 'player'
      : state.activePlayer === 'player');

  const validTargets = interaction.mode !== 'IDLE' ? interaction.validTargets : [];

  const handleHeroClick = (playerId: PlayerId) => {
    if (interaction.mode !== 'IDLE' && isHeroTargetable(validTargets, playerId)) {
      commitTarget({ kind: 'HERO', playerId });
    }
  };

  const aiHeroIndicators = damagedTargets.filter(
    (d) => d.target.kind === 'HERO' && d.target.playerId === 'ai',
  );
  const playerHeroIndicators = damagedTargets.filter(
    (d) => d.target.kind === 'HERO' && d.target.playerId === 'player',
  );

  const hasAttackableCreature =
    isPlayerTurn &&
    state.turnStep === 'MAIN_1' &&
    state.players.player.board.some(
      (m) => canAttackCreature(state, 'player', m.instanceId).valid,
    );

  const declaredAttackersCount = state.combat?.attackers.length ?? 0;
  const hasAnyBlockers = Object.values(state.combat?.blockers ?? {}).some(
    (list) => list.length > 0,
  );
  const canCastTrickNow =
    isPlaying &&
    state.turnStep === 'COMBAT_TRICKS' &&
    state.combat?.priorityPlayer === 'player' &&
    hasPlayableInstant(state, 'player');

  const renderActionButtons = () => {
    if (!isPlaying || !isHumanPriority || isAnimating) {
      return (
        <button
          type="button"
          disabled
          className="px-5 py-2.5 rounded-2xl font-display font-extrabold text-sm border-2 bg-tavern-wood border-tavern-gold/30 text-tavern-parchment/50 cursor-not-allowed flex items-center gap-1.5"
        >
          <Hourglass className="w-4 h-4" />
          <span>
            {isAnimating && isPlayerTurn
              ? 'กำลังดำเนินการ...'
              : isPlayerTurn
              ? 'รอคู่ต่อสู้...'
              : 'เทิร์น AI...'}
          </span>
        </button>
      );
    }

    if (state.turnStep === 'MAIN_1') {
      if (hasAttackableCreature) {
        return (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => endTurn()}
              className="px-3.5 py-2.5 rounded-2xl font-bold text-xs border border-tavern-gold/45 bg-tavern-wood-light hover:brightness-110 text-tavern-parchment transition-all"
            >
              จบเทิร์น
            </button>
            <button
              type="button"
              onClick={() => enterCombat()}
              className="px-5 py-2.5 rounded-2xl font-display font-extrabold text-sm border-2 bg-gradient-to-r from-rose-600 via-red-500 to-amber-500 border-amber-300 text-white hover:brightness-110 active:scale-95 shadow-[0_0_20px_rgba(239,68,68,0.5)] flex items-center gap-1.5 transition-all"
            >
              <Swords className="w-4 h-4" />
              <span>เข้าสู่การโจมตี</span>
            </button>
          </div>
        );
      }

      return (
        <button
          type="button"
          onClick={() => endTurn()}
          className="px-5 py-2.5 rounded-2xl font-display font-extrabold text-sm border-2 bg-gradient-to-r from-amber-500 via-tavern-gold to-amber-500 border-tavern-gold-bright text-tavern-ink hover:brightness-110 active:scale-95 shadow-[0_0_20px_rgba(212,168,79,0.5)] flex items-center gap-1.5 transition-all"
        >
          <Hourglass className="w-4 h-4" />
          <span>จบเทิร์น (End Turn)</span>
        </button>
      );
    }

    if (state.turnStep === 'DECLARE_ATTACKERS') {
      return (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => attackWithAll()}
            className="px-3.5 py-2.5 rounded-2xl font-bold text-xs border border-rose-400/70 bg-rose-950/90 hover:bg-rose-900 text-rose-100 transition-all flex items-center gap-1"
          >
            <Swords className="w-3.5 h-3.5" />
            <span>โจมตีทั้งหมด</span>
          </button>
          <button
            type="button"
            onClick={() => confirmAttackers()}
            className="px-5 py-2.5 rounded-2xl font-display font-extrabold text-sm border-2 bg-gradient-to-r from-rose-600 via-red-500 to-amber-500 border-amber-300 text-white hover:brightness-110 active:scale-95 shadow-[0_0_20px_rgba(239,68,68,0.5)] flex items-center gap-1.5 transition-all"
          >
            <Swords className="w-4 h-4" />
            <span>
              {declaredAttackersCount > 0
                ? `ยืนยันโจมตี (${declaredAttackersCount})`
                : 'ข้ามการโจมตี'}
            </span>
          </button>
        </div>
      );
    }

    if (state.turnStep === 'DECLARE_BLOCKERS') {
      return (
        <button
          type="button"
          onClick={() => confirmBlockers()}
          className="px-5 py-2.5 rounded-2xl font-display font-extrabold text-sm border-2 bg-gradient-to-r from-sky-600 via-blue-600 to-indigo-600 border-sky-300 text-white hover:brightness-110 active:scale-95 shadow-[0_0_20px_rgba(56,189,248,0.55)] flex items-center gap-1.5 transition-all"
        >
          <Shield className="w-4 h-4" />
          <span>{hasAnyBlockers ? 'ยืนยันการบล็อก' : 'ไม่บล็อก (รับดาเมจ)'}</span>
        </button>
      );
    }

    if (state.turnStep === 'COMBAT_TRICKS') {
      return (
        <div className="flex items-center gap-2">
          {canCastTrickNow && (
            <span className="px-2.5 py-1 rounded-full bg-sky-950/90 border border-sky-400 text-sky-200 text-[11px] font-bold animate-pulse flex items-center gap-1">
              <Zap className="w-3 h-3 text-sky-300" />
              <span>ใช้ Instant บนมือได้!</span>
            </span>
          )}
          <button
            type="button"
            onClick={() => passCombatTricks()}
            className="px-5 py-2.5 rounded-2xl font-display font-extrabold text-sm border-2 bg-gradient-to-r from-amber-500 via-tavern-gold to-amber-500 border-tavern-gold-bright text-tavern-ink hover:brightness-110 active:scale-95 shadow-[0_0_20px_rgba(212,168,79,0.55)] flex items-center gap-1.5 transition-all"
          >
            <Zap className="w-4 h-4" />
            <span>ผ่าน / คำนวณดาเมจ</span>
          </button>
        </div>
      );
    }

    return (
      <button
        type="button"
        onClick={() => endTurn()}
        className="px-5 py-2.5 rounded-2xl font-display font-extrabold text-sm border-2 bg-gradient-to-r from-amber-500 via-tavern-gold to-amber-500 border-tavern-gold-bright text-tavern-ink hover:brightness-110 active:scale-95 shadow-[0_0_20px_rgba(212,168,79,0.5)] flex items-center gap-1.5 transition-all"
      >
        <Hourglass className="w-4 h-4" />
        <span>จบเทิร์น (End Turn)</span>
      </button>
    );
  };

  return (
    <motion.div
      animate={shakeControls}
      onClick={() => {
        if (performance.now() - lastDragEndRef.current < 160) {
          return;
        }
        if (interaction.mode !== 'IDLE') {
          cancelInteraction();
        }
      }}
      className="relative h-screen w-screen overflow-hidden flex flex-col justify-between tavern-wood-bg px-3 py-2 select-none"
    >
      {/* Top Bar: Opponent Hand, AI Hero, Match Controls */}
      <header className="relative z-20 flex items-center justify-between gap-3 max-w-6xl w-full mx-auto">
        <div className="flex items-center gap-2">
          <div className="px-2.5 py-1 rounded-xl bg-black/35 border border-tavern-gold/30 text-xs font-display font-bold text-tavern-gold-bright">
            เทิร์น {state.turnNumber}
          </div>
          <span className="hidden sm:inline-block text-[11px] px-2 py-0.5 rounded-full bg-tavern-wood-light border border-tavern-gold/30 text-tavern-parchment/80">
            AI: {state.aiDifficulty === 'hard' ? 'Hard' : 'Normal'}
          </span>
        </div>

        <div className="flex flex-col items-center gap-1">
          <OpponentHandBar count={state.players.ai.hand.length} />
          <HeroPortrait
            playerId="ai"
            hero={state.players.ai.hero}
            deckCount={state.players.ai.deck.length}
            handCount={state.players.ai.hand.length}
            isActiveTurn={isPlaying && state.activePlayer === 'ai'}
            isTargetable={
              interaction.mode !== 'IDLE' && isHeroTargetable(validTargets, 'ai')
            }
            floatingIndicators={aiHeroIndicators}
            onHeroClick={() => handleHeroClick('ai')}
          />
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() =>
              updateSettings({
                fxQuality: settings.fxQuality === 'high' ? 'low' : 'high',
              })
            }
            aria-label={`คุณภาพเอฟเฟกต์ ${settings.fxQuality === 'high' ? 'สูง' : 'เบา'}`}
            title="สลับคุณภาพเอฟเฟกต์ (FX Quality)"
            className={`flex items-center gap-1 px-2.5 py-2 rounded-xl border text-xs font-bold transition-colors ${
              settings.fxQuality === 'high'
                ? 'bg-indigo-950/80 border-sky-400/60 text-sky-200 hover:border-sky-300'
                : 'bg-tavern-wood/90 border-tavern-gold/40 text-tavern-parchment/75 hover:border-tavern-gold-bright'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">
              FX: {settings.fxQuality === 'high' ? 'สูง' : 'เบา'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => updateSettings({ muted: !settings.muted })}
            aria-label={settings.muted ? 'เปิดเสียง' : 'ปิดเสียง'}
            className="p-2 rounded-xl bg-tavern-wood/90 border border-tavern-gold/40 hover:border-tavern-gold-bright text-tavern-gold-bright"
          >
            {settings.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => setHowToPlayOpen(true)}
            aria-label="เปิดคู่มือการเล่น"
            className="p-2 rounded-xl bg-tavern-wood/90 border border-tavern-gold/40 hover:border-tavern-gold-bright text-tavern-gold-bright"
          >
            <BookOpen className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setConfirmConcedeOpen(true)}
            disabled={state.phase === 'GAME_OVER'}
            aria-label="ยอมแพ้ (Concede)"
            title="ยอมแพ้"
            className="flex items-center gap-1 px-2.5 py-2 rounded-xl bg-rose-950/80 border border-rose-500/50 hover:bg-rose-900 text-rose-100 text-xs font-bold disabled:opacity-40"
          >
            <Flag className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">ยอมแพ้</span>
          </button>
        </div>
      </header>

      {/* Center Battlefield */}
      <main
        className={`relative ${
          attackingMinionId !== null ? 'z-30' : 'z-10'
        } flex-1 min-h-0 flex items-center justify-center py-1`}
      >
        <Battlefield
          gameState={state}
          isDraggingCard={dragStatus.isDragging}
          dragInsertIndex={dragStatus.insertIndex}
        />
      </main>

      {/* Bottom HUD & Player Hand */}
      <footer
        className="relative z-20 flex flex-col items-center gap-1 max-w-6xl w-full mx-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-full flex flex-wrap items-center justify-between gap-2 px-1">
          <HeroPortrait
            playerId="player"
            hero={state.players.player.hero}
            deckCount={state.players.player.deck.length}
            handCount={state.players.player.hand.length}
            isActiveTurn={isPlayerTurn}
            isTargetable={
              interaction.mode !== 'IDLE' && isHeroTargetable(validTargets, 'player')
            }
            floatingIndicators={playerHeroIndicators}
            onHeroClick={() => handleHeroClick('player')}
          />

          <div className="flex items-center gap-2.5">
            <TurnRope
              enabled={settings.turnTimerEnabled}
              secondsLeft={turnSecondsLeft}
              isPlayerTurn={isHumanPriority}
            />

            <ManaTray
              mana={state.players.player.mana}
              maxMana={state.players.player.maxMana}
              tempMana={state.players.player.tempMana}
              deckCount={state.players.player.deck.length}
              fatigueCounter={state.players.player.fatigueCounter}
            />

            {renderActionButtons()}
          </div>
        </div>

        {/* Arched Hand Fan */}
        <HandFan
          hand={state.players.player.hand}
          gameState={state}
          onDragStatusChange={handleDragStatusChange}
        />
      </footer>

      {/* Card Zoom Inspector */}
      <AnimatePresence>
        {hoveredStillPresent &&
          hoveredCard &&
          interaction.mode === 'IDLE' &&
          !dragStatus.isDragging && (
            <motion.div
              key={hoveredCard.instanceId ?? hoveredCard.cardId}
              initial={{ opacity: 0, scale: 0.9, x: -12 }}
              animate={{ opacity: 1, scale: 1, x: 0 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ duration: 0.12 }}
              className="pointer-events-none fixed left-4 top-1/2 -translate-y-1/2 z-40 hidden lg:block drop-shadow-[0_18px_36px_rgba(0,0,0,0.9)]"
            >
              <CardView
                cardId={hoveredCard.cardId}
                size="lg"
                attackOverride={hoveredCard.attack}
                healthOverride={hoveredCard.health}
                maxHealthOverride={hoveredCard.maxHealth}
              />
            </motion.div>
          )}
      </AnimatePresence>

      {/* Concede Confirmation Dialog */}
      {confirmConcedeOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="concede-confirm-title"
          onClick={() => setConfirmConcedeOpen(false)}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-sm w-full rounded-2xl tavern-wood-bg border-2 border-rose-400/80 p-5 shadow-2xl text-center space-y-4"
          >
            <h2
              id="concede-confirm-title"
              className="font-display font-extrabold text-lg text-tavern-parchment"
            >
              ยืนยันการยอมแพ้?
            </h2>
            <p className="text-xs text-tavern-parchment/75">
              หากคุณยอมแพ้ แมตช์นี้จะสิ้นสุดลงทันทีและนับเป็นความพ่ายแพ้
            </p>
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setConfirmConcedeOpen(false)}
                className="py-2.5 px-4 rounded-xl bg-tavern-wood-light border border-tavern-gold/50 text-tavern-parchment text-xs font-bold hover:brightness-110"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmConcedeOpen(false);
                  concede();
                }}
                className="py-2.5 px-4 rounded-xl bg-rose-700 border border-rose-400 text-white text-xs font-bold hover:bg-rose-600"
              >
                ยืนยันยอมแพ้
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Overlays & Modals */}
      <CombatLinksOverlay />
      <VfxCanvas />
      <OpponentCardReveal />
      <TargetingArrow dragArrow={dragStatus.spellArrow} />
      <FloatingEffects />
      <ActionLog />

      {state.phase === 'MULLIGAN' && <MulliganModal gameState={state} />}
      {state.phase === 'GAME_OVER' && <GameOverModal gameState={state} />}
    </motion.div>
  );
};
