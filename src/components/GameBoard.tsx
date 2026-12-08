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
  Sun,
  Moon,
  Check,
} from 'lucide-react';
import type { ManaColor, PlayerId, TargetRef } from '@/engine/types';
import {
  canAttackCreature,
  getCardDef,
  getEffectiveCreatureStats,
  hasPlayableInstant,
} from '@/engine/index';
import { ARENA_STONE_BG_URL } from '@/assets/mtga';
import { useGameStore } from '@/store/useGameStore';
import { HeroPortrait } from './HeroPortrait';
import { ManaTray } from './ManaTray';
import { Battlefield } from './Battlefield';
import { LandRow, ManaColorPickerStrip } from './LandRow';
import { RelicZone } from './RelicZone';
import { DeckGraveyardPile } from './DeckGraveyardPile';
import { GraveyardModal } from './GraveyardModal';
import { HandFan, OpponentHandBar, type HandDragStatus } from './HandFan';
import { TargetingArrow } from './TargetingArrow';
import { CombatLinksOverlay } from './CombatLinksOverlay';
import { FloatingEffects } from './FloatingEffects';
import { TurnRope } from './TurnRope';
import { ActionLog } from './ActionLog';
import { MulliganModal } from './MulliganModal';
import { GameOverModal } from './GameOverModal';
import { XCostPickerModal } from './XCostPickerModal';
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
  const xPicker = useGameStore((s) => s.xPicker);
  const damagedTargets = useGameStore((s) => s.damagedTargets);
  const hoveredCard = useGameStore((s) => s.hoveredCard);
  const boardShake = useGameStore((s) => s.boardShake);
  const settings = useGameStore((s) => s.settings);
  const turnSecondsLeft = useGameStore((s) => s.turnSecondsLeft);
  const graveyardModalPlayer = useGameStore((s) => s.graveyardModalPlayer);
  const activeEmotes = useGameStore((s) => s.activeEmotes);

  const pickTurnMana = useGameStore((s) => s.pickTurnMana);
  const commitTarget = useGameStore((s) => s.commitTarget);
  const commitSlotPlacement = useGameStore((s) => s.commitSlotPlacement);
  const activateAbility = useGameStore((s) => s.activateAbility);
  const cancelInteraction = useGameStore((s) => s.cancelInteraction);
  const confirmXPicker = useGameStore((s) => s.confirmXPicker);
  const cancelXPicker = useGameStore((s) => s.cancelXPicker);
  const openGraveyard = useGameStore((s) => s.openGraveyard);
  const closeGraveyard = useGameStore((s) => s.closeGraveyard);
  const sendEmote = useGameStore((s) => s.sendEmote);
  const enterCombat = useGameStore((s) => s.enterCombat);
  const attackWithAll = useGameStore((s) => s.attackWithAll);
  const confirmAttackers = useGameStore((s) => s.confirmAttackers);
  const confirmBlockers = useGameStore((s) => s.confirmBlockers);
  const passCombatTricks = useGameStore((s) => s.passCombatTricks);
  const endTurn = useGameStore((s) => s.endTurn);
  const concede = useGameStore((s) => s.concede);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const setHoveredCard = useGameStore((s) => s.setHoveredCard);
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
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (confirmConcedeOpen) {
          setConfirmConcedeOpen(false);
        } else if (interaction.mode !== 'IDLE') {
          cancelInteraction();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirmConcedeOpen, interaction.mode, cancelInteraction]);

  const state = displayState ?? gameState;
  if (!state) return null;

  const isDay = state.timeOfDay === 'DAY';

  const hoveredStillPresent =
    hoveredCard !== null &&
    (!hoveredCard.instanceId ||
      state.players.player.hand.some((c) => c.instanceId === hoveredCard.instanceId) ||
      state.players.player.board.some(
        (m) => m !== null && m.instanceId === hoveredCard.instanceId,
      ) ||
      state.players.ai.board.some(
        (m) => m !== null && m.instanceId === hoveredCard.instanceId,
      ) ||
      state.players.player.relics.some(
        (r) => r !== null && r.instanceId === hoveredCard.instanceId,
      ) ||
      state.players.ai.relics.some(
        (r) => r !== null && r.instanceId === hoveredCard.instanceId,
      ));

  const hoveredBoardMinion =
    hoveredStillPresent && hoveredCard?.instanceId
      ? state.players.player.board.find(
          (m) => m !== null && m.instanceId === hoveredCard.instanceId,
        ) ??
        state.players.ai.board.find(
          (m) => m !== null && m.instanceId === hoveredCard.instanceId,
        )
      : undefined;

  const hoveredEffective = hoveredBoardMinion
    ? getEffectiveCreatureStats(state, hoveredBoardMinion)
    : null;

  const isPlaying = state.phase === 'PLAYING';
  const isPlayerTurn = isPlaying && state.activePlayer === 'player';

  const priorityPlayer: PlayerId =
    state.turnStep === 'DECLARE_BLOCKERS' && state.combat
      ? state.combat.defendingPlayer
      : state.turnStep === 'COMBAT_TRICKS' && state.combat
      ? state.combat.priorityPlayer
      : state.activePlayer;

  const isHumanPriority = isPlaying && priorityPlayer === 'player';

  const validTargets =
    interaction.mode === 'CARD_TARGET' ||
    interaction.mode === 'ABILITY_TARGET' ||
    interaction.mode === 'BLOCK_TARGET'
      ? interaction.validTargets
      : [];

  const validRelicSlotPicks =
    interaction.mode === 'SLOT_PICK' && interaction.slotKind === 'RELIC'
      ? interaction.validSlots
      : [];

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
      (m) => m !== null && canAttackCreature(state, 'player', m.instanceId).valid,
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

  const primaryDeckColor: ManaColor =
    state.players.player.deckColors[0] ?? state.players.player.hero.color;

  const renderActionButtons = () => {
    if (!isPlaying || !isHumanPriority || isAnimating) {
      return (
        <button
          type="button"
          disabled
          className="mtga-action-btn px-6 py-2.5 font-display font-extrabold text-sm bg-stone-900/90 border-y border-amber-500/30 text-tavern-parchment/50 cursor-not-allowed flex items-center gap-1.5 shadow-lg"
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

    if (state.turnStep === 'MANA_PICK') {
      return (
        <button
          type="button"
          onClick={() => pickTurnMana(primaryDeckColor)}
          className="mtga-action-btn px-6 py-2.5 font-display font-extrabold text-sm bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 text-stone-950 hover:brightness-110 active:scale-95 shadow-[0_0_24px_rgba(251,191,36,0.55)] flex items-center gap-1.5 transition-all"
        >
          <Sparkles className="w-4 h-4" />
          <span>เลือกสีมานา</span>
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
              className="px-3.5 py-2 rounded-xl font-bold text-xs border border-amber-500/45 bg-stone-900/90 hover:brightness-110 text-tavern-parchment transition-all"
            >
              จบเทิร์น
            </button>
            <button
              type="button"
              onClick={() => enterCombat()}
              className="mtga-action-btn px-6 py-2.5 font-display font-extrabold text-sm bg-gradient-to-r from-rose-600 via-red-500 to-amber-500 text-white hover:brightness-110 active:scale-95 shadow-[0_0_24px_rgba(239,68,68,0.55)] flex items-center gap-1.5 transition-all"
            >
              <Swords className="w-4 h-4" />
              <span>เข้าสู่การต่อสู้</span>
            </button>
          </div>
        );
      }

      return (
        <button
          type="button"
          onClick={() => endTurn()}
          className="mtga-action-btn px-6 py-2.5 font-display font-extrabold text-sm bg-gradient-to-r from-amber-500 via-tavern-gold-bright to-amber-500 text-stone-950 hover:brightness-110 active:scale-95 shadow-[0_0_20px_rgba(212,168,79,0.5)] flex items-center gap-1.5 transition-all"
        >
          <Hourglass className="w-4 h-4" />
          <span>จบเทิร์น</span>
        </button>
      );
    }

    if (state.turnStep === 'DECLARE_ATTACKERS') {
      return (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => attackWithAll()}
            className="px-3.5 py-2 rounded-xl font-bold text-xs border border-rose-400/70 bg-rose-950/90 hover:bg-rose-900 text-rose-100 transition-all flex items-center gap-1"
          >
            <Swords className="w-3.5 h-3.5" />
            <span>โจมตีทั้งหมด</span>
          </button>
          <button
            type="button"
            onClick={() => confirmAttackers()}
            className="mtga-action-btn px-6 py-2.5 font-display font-extrabold text-sm bg-gradient-to-r from-rose-600 via-red-500 to-amber-500 text-white hover:brightness-110 active:scale-95 shadow-[0_0_24px_rgba(239,68,68,0.55)] flex items-center gap-1.5 transition-all"
          >
            <Swords className="w-4 h-4" />
            <span>
              {declaredAttackersCount > 0
                ? `ยืนยันการโจมตี (${declaredAttackersCount})`
                : 'ยืนยันการโจมตี'}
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
          className="mtga-action-btn px-6 py-2.5 font-display font-extrabold text-sm bg-gradient-to-r from-sky-600 via-blue-600 to-indigo-600 text-white hover:brightness-110 active:scale-95 shadow-[0_0_24px_rgba(56,189,248,0.55)] flex items-center gap-1.5 transition-all"
        >
          <Shield className="w-4 h-4" />
          <span>{hasAnyBlockers ? 'ยืนยันการบล็อก' : 'ยืนยันการบล็อก (ไม่บล็อก)'}</span>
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
            className="mtga-action-btn px-6 py-2.5 font-display font-extrabold text-sm bg-gradient-to-r from-amber-500 via-tavern-gold-bright to-amber-500 text-stone-950 hover:brightness-110 active:scale-95 shadow-[0_0_22px_rgba(212,168,79,0.55)] flex items-center gap-1.5 transition-all"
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
        className="mtga-action-btn px-6 py-2.5 font-display font-extrabold text-sm bg-gradient-to-r from-amber-500 via-tavern-gold-bright to-amber-500 text-stone-950 hover:brightness-110 active:scale-95 shadow-[0_0_20px_rgba(212,168,79,0.5)] flex items-center gap-1.5 transition-all"
      >
        <Hourglass className="w-4 h-4" />
        <span>จบเทิร์น</span>
      </button>
    );
  };

  return (
    <motion.div
      animate={shakeControls}
      data-time-of-day={state.timeOfDay}
      onClick={() => {
        if (performance.now() - lastDragEndRef.current < 160) {
          return;
        }
        if (interaction.mode !== 'IDLE') {
          cancelInteraction();
        }
      }}
      onContextMenu={(e) => {
        if (interaction.mode !== 'IDLE') {
          e.preventDefault();
          cancelInteraction();
        }
      }}
      className={`relative h-screen w-screen overflow-hidden flex flex-col justify-between px-3 py-1.5 select-none transition-colors duration-500 ${
        isDay
          ? 'bg-gradient-to-b from-[#1e1712] via-[#15110d] to-[#0f0b09]'
          : 'bg-gradient-to-b from-[#0b1024] via-[#090d1b] to-[#05070f]'
      }`}
    >
      {/* Dynamic Ambient Rim Light outside 3D plane */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 transition-opacity duration-700 ${
          isDay ? 'arena-day-mood opacity-100' : 'arena-night-mood opacity-100'
        }`}
      />

      {/* TOP UPRIGHT HUD: Day/Night Badge, Round Counter, Opponent Hand + Hero, Controls */}
      <header className="relative z-20 flex items-center justify-between gap-3 max-w-7xl w-full mx-auto">
        <div
          className="flex items-center gap-2 flex-wrap"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Day / Night Sun/Moon Badge */}
          <div
            title={
              isDay
                ? 'ช่วงกลางวัน (Day) — ครีเจอร์ Daybound / Day Crest ได้รับโบนัส'
                : 'ช่วงกลางคืน (Night) — ครีเจอร์ Nightbound / Night Crest ได้รับโบนัส'
            }
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-xs font-display font-bold shadow-md transition-colors duration-500 ${
              isDay
                ? 'bg-amber-950/85 border-amber-400/75 text-amber-200 shadow-[0_0_14px_rgba(251,191,36,0.3)]'
                : 'bg-indigo-950/90 border-cyan-400/65 text-cyan-100 shadow-[0_0_14px_rgba(34,211,238,0.28)]'
            }`}
          >
            {isDay ? (
              <Sun className="w-3.5 h-3.5 text-amber-300" />
            ) : (
              <Moon className="w-3.5 h-3.5 text-cyan-300" />
            )}
            <span>{isDay ? 'กลางวัน' : 'กลางคืน'}</span>
          </div>

          <div className="px-2.5 py-1 rounded-xl bg-black/45 border border-tavern-gold/35 text-xs font-display font-bold text-tavern-gold-bright">
            รอบ {state.roundNumber} • เทิร์น {state.turnNumber}
          </div>

          <span className="hidden xl:inline-block text-[11px] px-2 py-0.5 rounded-full bg-stone-900/80 border border-amber-500/30 text-tavern-parchment/80">
            AI: {state.aiDifficulty === 'hard' ? 'Hard' : 'Normal'}
          </span>

          <button
            type="button"
            role="switch"
            aria-checked={settings.autoPickPrimaryMana}
            onClick={() =>
              updateSettings({ autoPickPrimaryMana: !settings.autoPickPrimaryMana })
            }
            title="Auto-Pick สีมานาหลักเมื่อเริ่มเทิร์น"
            className={`hidden md:flex items-center gap-1 px-2 py-1 rounded-xl border text-[11px] font-bold transition-colors ${
              settings.autoPickPrimaryMana
                ? 'bg-emerald-950/85 border-emerald-400/70 text-emerald-200'
                : 'bg-stone-900/80 border-stone-600/70 text-stone-300 hover:border-amber-400/50'
            }`}
          >
            <span
              className={`w-3 h-3 rounded flex items-center justify-center border ${
                settings.autoPickPrimaryMana
                  ? 'bg-emerald-400 border-emerald-200 text-stone-950'
                  : 'border-stone-500'
              }`}
            >
              {settings.autoPickPrimaryMana && <Check className="w-2.5 h-2.5 stroke-[3]" />}
            </span>
            <span>Auto-Pick</span>
          </button>
        </div>

        {/* Centered Upright Opponent Hand + Medallion */}
        <div className="flex flex-col items-center gap-1">
          <OpponentHandBar count={state.players.ai.hand.length} />
          <HeroPortrait
            playerId="ai"
            hero={state.players.ai.hero}
            deckCount={state.players.ai.deck.length}
            handCount={state.players.ai.hand.length}
            isActiveTurn={isPlaying && state.activePlayer === 'ai'}
            isPriorityPlayer={isPlaying && priorityPlayer === 'ai'}
            turnStep={state.turnStep}
            isTargetable={
              interaction.mode !== 'IDLE' && isHeroTargetable(validTargets, 'ai')
            }
            floatingIndicators={aiHeroIndicators}
            activeEmote={activeEmotes.ai}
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

      {/* CENTER 3D TILTED STONE TABLETOP */}
      <main
        className={`relative ${
          attackingMinionId !== null ? 'z-30' : 'z-10'
        } flex-1 min-h-0 flex items-center justify-center arena-perspective-stage py-1`}
      >
        <div
          className={`relative w-full max-w-6xl h-full max-h-[600px] rounded-[28px] border-2 px-4 py-2 flex flex-col justify-between arena-tabletop-3d transition-all duration-700 ${
            isDay
              ? 'border-amber-400/50 shadow-[0_0_40px_rgba(251,191,36,0.14)]'
              : 'border-cyan-400/40 shadow-[0_0_40px_rgba(34,211,238,0.16)]'
          }`}
          style={{
            backgroundImage: `url("${ARENA_STONE_BG_URL}")`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
          }}
        >
          {/* Dynamic Day/Night Tabletop Mood Overlay */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 rounded-[26px] transition-all duration-700 ${
              isDay
                ? 'bg-gradient-to-b from-amber-500/10 via-transparent to-amber-700/10 ring-1 ring-inset ring-amber-300/25'
                : 'bg-gradient-to-b from-indigo-950/45 via-slate-950/25 to-cyan-950/35 ring-1 ring-inset ring-cyan-300/20'
            }`}
          />

          {/* AI Back Row: LandRow (Left) + RelicZone & Deck/Graveyard (Right) */}
          <div className="relative z-10 flex items-center justify-between gap-2 px-1">
            <LandRow
              playerId="ai"
              player={state.players.ai}
              isHumanPickStep={false}
              roundNumber={state.roundNumber}
              autoPickPrimaryMana={settings.autoPickPrimaryMana}
              onPickColor={pickTurnMana}
              onToggleAutoPick={(val) => updateSettings({ autoPickPrimaryMana: val })}
              compact
            />

            <div className="flex items-center gap-2">
              <RelicZone
                playerId="ai"
                relics={state.players.ai.relics}
                gameState={state}
                isHumanPriority={false}
                onHoverCard={setHoveredCard}
              />
              <DeckGraveyardPile
                playerId="ai"
                deckCount={state.players.ai.deck.length}
                graveyard={state.players.ai.graveyard}
                onOpenGraveyard={openGraveyard}
              />
            </div>
          </div>

          {/* 7-Slot Creature Battlefield */}
          <div className="relative z-10 flex-1 flex items-center justify-center min-h-0">
            <Battlefield
              gameState={state}
              isDraggingCard={dragStatus.isDragging}
              dragInsertIndex={dragStatus.insertIndex}
            />
          </div>

          {/* Player Back Row: LandRow (Left) + RelicZone & Deck/Graveyard (Right) */}
          <div className="relative z-10 flex items-end justify-between gap-2 px-1">
            <LandRow
              playerId="player"
              player={state.players.player}
              isHumanPickStep={false}
              roundNumber={state.roundNumber}
              autoPickPrimaryMana={settings.autoPickPrimaryMana}
              onPickColor={pickTurnMana}
              onToggleAutoPick={(val) => updateSettings({ autoPickPrimaryMana: val })}
              compact
            />

            <div className="flex items-center gap-2">
              <RelicZone
                playerId="player"
                relics={state.players.player.relics}
                gameState={state}
                isHumanPriority={isHumanPriority && !isAnimating}
                validSlotPicks={validRelicSlotPicks}
                onPickRelicSlot={commitSlotPlacement}
                onActivateRelic={(relic, origin) => {
                  const ab = getCardDef(relic.cardId).activatedAbility;
                  if (ab) {
                    activateAbility('RELIC', relic.instanceId, ab.id, origin);
                  }
                }}
                onHoverCard={setHoveredCard}
              />
              <DeckGraveyardPile
                playerId="player"
                deckCount={state.players.player.deck.length}
                graveyard={state.players.player.graveyard}
                onOpenGraveyard={openGraveyard}
              />
            </div>
          </div>
        </div>
      </main>

      {/* UPRIGHT 5-COLOR MANA PICKER STRIP (Floating centered right above footer HUD) */}
      <div
        className="relative z-30 w-full max-w-7xl mx-auto h-0 pointer-events-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="absolute bottom-1.5 left-1/2 -translate-x-1/2 flex justify-center w-max max-w-full">
          <ManaColorPickerStrip
            visible={isHumanPriority && !isAnimating && state.turnStep === 'MANA_PICK'}
            deckColors={state.players.player.deckColors}
            roundNumber={state.roundNumber}
            autoPickPrimaryMana={settings.autoPickPrimaryMana}
            onPickColor={pickTurnMana}
            onToggleAutoPick={(val) => updateSettings({ autoPickPrimaryMana: val })}
          />
        </div>
      </div>

      {/* BOTTOM UPRIGHT HUD: Player HeroPortrait, ManaTray, TurnRope, Primary Action & HandFan */}
      <footer
        className="relative z-20 flex flex-col items-center gap-0.5 max-w-7xl w-full mx-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-full flex flex-wrap items-center justify-between gap-2 px-1">
          <HeroPortrait
            playerId="player"
            hero={state.players.player.hero}
            deckCount={state.players.player.deck.length}
            handCount={state.players.player.hand.length}
            isActiveTurn={isPlayerTurn}
            isPriorityPlayer={isHumanPriority}
            turnStep={state.turnStep}
            isTargetable={
              interaction.mode !== 'IDLE' && isHeroTargetable(validTargets, 'player')
            }
            floatingIndicators={playerHeroIndicators}
            activeEmote={activeEmotes.player}
            onSendEmote={sendEmote}
            onHeroClick={() => handleHeroClick('player')}
          />

          <div className="flex items-center gap-2.5">
            <TurnRope
              enabled={settings.turnTimerEnabled}
              secondsLeft={turnSecondsLeft}
              isPlayerTurn={isHumanPriority}
            />

            <ManaTray
              manaPool={state.players.player.manaPool}
              maxManaPool={state.players.player.maxManaPool}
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

      {/* Card Zoom Inspector (Upright) */}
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
                attackOverride={hoveredEffective?.attack ?? hoveredCard.attack}
                healthOverride={hoveredEffective?.health ?? hoveredCard.health}
                maxHealthOverride={hoveredEffective?.maxHealth ?? hoveredCard.maxHealth}
                armorOverride={hoveredEffective?.armor ?? hoveredBoardMinion?.armor}
                effectiveKeywordsOverride={hoveredEffective?.keywords}
                statusesOverride={hoveredEffective?.statuses}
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

      {/* Overlays & Modals (Upright outside 3D plane) */}
      <CombatLinksOverlay />
      <VfxCanvas />
      <OpponentCardReveal />
      <TargetingArrow dragArrow={dragStatus.spellArrow} />
      <FloatingEffects />
      <ActionLog />

      <XCostPickerModal
        picker={xPicker}
        gameState={state}
        onConfirm={confirmXPicker}
        onCancel={cancelXPicker}
      />

      <GraveyardModal
        playerId={graveyardModalPlayer}
        gameState={state}
        onClose={closeGraveyard}
      />

      {state.phase === 'MULLIGAN' && <MulliganModal gameState={state} />}
      {state.phase === 'GAME_OVER' && <GameOverModal gameState={state} />}
    </motion.div>
  );
};
