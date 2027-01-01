import {withMidasCoatingCost} from '@/engine/mana';
import { CardArtSvg } from './CardArtSvg';
import {isGrayV2AutoTurn} from '@/engine/grayV2Timeline';
import {grayV2OutsideCountForSource} from '@/engine/grayV2';
import {BLOOD_CONTRACT} from '@/engine/manorBloodContract';
import {FreeCargoReturn} from './SalvageControls';
import {ConditionTracker} from './ConditionTracker';
import {TimeBellReadout} from './TimeWaveReadouts';
import {TIME_BANK,TIME_DRAGON} from './grayTimeIds';
import {TimeCastPicker} from './TimeCastPicker';
import {EmberChoiceModal} from './EmberChoiceModal';
import {EDEN_GARDEN_ID,hellSunActive} from '@/vfx/vfxStateQueries';
import {getActiveCombatWear} from '@/engine/midasQueen';
import { useLocale } from '../i18n/Locale';
import {BoardKeepChoiceModal} from './BoardKeepChoiceModal';
import React, { lazy, Suspense, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpen,
  Diamond,
  Flag,
  Hourglass,
  Sparkles,
  Swords,
  Shield,
  Zap,
  Sun,
  Moon,
  Check,
  Wifi,
  WifiOff,
  ChevronDown,
  ChevronUp,
  X,
  Layers,
  Skull,
  Loader2,
} from '@/components/ArcaneIcons';
import type { FieldBiome, ManaColor, PlayerId, TargetRef } from '@/engine/types';
import {
  canAttackCreature,
  DAY_NIGHT_CYCLE_TURNS,
  findCardDef,
  withInstanceManaCost,
  getEffectiveCreatureStats,
  getTotalAvailableMana,
  hasPlayableInstant,
} from '@/engine/index';
import { useGameStore } from '@/store/useGameStore';
import { onlineClient } from '@/net/onlineClient';
import { RankedPingBadge } from './RankedPingBadge';
import { useViewportMode } from '@/hooks/useViewportMode';
import { HeroPortrait } from './HeroPortrait';
import { ManaTray } from './ManaTray';
import { Battlefield } from './Battlefield';
import { ManaColorPickerStrip } from './LandRow';
import { FieldZone } from './FieldZone';
import { useFieldTransition } from './arena3d/FieldTransition';
import { Arena3DCanvas, ALTAR_SLOT_COUNT, CombatEmblem3DOverlay, SunMoonDial, type ArenaProjectedAnchors } from './arena3d';
import { markBoardMounted } from './arena3d/arenaBootPerf';
import { ENABLE_3D_COMBAT_EMBLEMS } from './arena3d/arenaVfxFlags';
import { LOCK_PRIMARY_TEMPLE_ARENA } from './arena3d/templeThemeConfig';
import { AudioControlsPopover } from './AudioControlsPopover';
import { VfxControlsPopover } from './VfxControlsPopover';
import { vfxClock } from '@/vfx/vfxClock';
import { sfx } from '@/audio/sfx';
import { ChessClockBar } from './ChessClockBar';
import { GraveyardResourceBar } from './GraveyardResourceBar';
import './GameBoardHud.css';
import { DeckGraveyardPile } from './DeckGraveyardPile';
import { GraveyardModal } from './GraveyardModal';
import { HandFan, OpponentHandBar, type HandDragStatus } from './HandFan';
import { TargetingArrow } from './TargetingArrow';
import { CombatLinksOverlay } from './CombatLinksOverlay';
import { FloatingEffects } from './FloatingEffects';
import { TurnRope } from './TurnRope';
import { ActionLog } from './ActionLog';
import { MulliganModal } from './MulliganModal';
import { DrawHandChoiceModal } from './DrawHandChoiceModal';
import { CastModePicker } from './CastModePicker';
import { MultiTargetPicker } from './MultiTargetPicker';
import { PVE_NPC_MATCHES } from '@/engine/pveNpcMatches';
import { XCostPickerModal } from './XCostPickerModal';
import { CardView } from './CardView';
import { BattlefieldCardPreview } from './BattlefieldCardPreview';
import { CardCutsceneOverlay } from './CardCutsceneOverlay';
const LazyGameOverModal = lazy(() =>
  import('./GameOverModal').then((m) => ({ default: m.GameOverModal })),
);
const LazyVfxCanvas = lazy(() =>
  import('./VfxCanvas').then((m) => ({ default: m.VfxCanvas })),
);
const LazyBloodContractIntro = lazy(() =>
  import('./BloodContractIntro').then((m) => ({ default: m.BloodContractIntro })),
);
import { isGrokCreatureCutsceneActive, subscribeCutsceneActivity } from '@/vfx/cardCutscenes';
import { OpponentCardReveal } from './OpponentCardReveal';
import { MobileCardSheet } from './MobileCardSheet';
import './arena-lanterns.css';

export { LOCK_PRIMARY_TEMPLE_ARENA };

function isHeroTargetable(validTargets: TargetRef[], playerId: PlayerId): boolean {
  return validTargets.some((t) => t.kind === 'HERO' && t.playerId === playerId);
}

export const GameBoard: React.FC = () => {
  const { t } = useLocale();
  const practiceCardId = useGameStore((s) => s.practiceCardId);
  const grokCreatureCutsceneActive = useSyncExternalStore(subscribeCutsceneActivity, isGrokCreatureCutsceneActive, () => false);
  const resetPractice = useGameStore((s) => s.rematch);
  const exitPractice = useGameStore((s) => s.returnToLobby);
  const displayState = useGameStore((s) => s.displayState);
  const pveNpcId = useGameStore((s) => s.pveActiveNpcId);
  const fieldCue = useGameStore((s) => s.activeEvent?.type === 'FIELD_PLAYED' ? s.activeEvent : null);
  const gameState = useGameStore((s) => s.gameState);
  const isAnimating = useGameStore((s) => s.isAnimating);
  const lethalClimaxPending = useGameStore((s) => s.lethalClimaxPending);
  const attackingMinionId = useGameStore((s) => s.attackingMinionId);
  const interaction = useGameStore((s) => s.interaction);
  const xPicker = useGameStore((s) => s.xPicker);
  const damagedTargets = useGameStore((s) => s.damagedTargets);
  const hoveredCard = useGameStore((s) => s.hoveredCard);
  const settings = useGameStore((s) => s.settings);
  const turnSecondsLeft = useGameStore((s) => s.turnSecondsLeft);
  const graveyardModalPlayer = useGameStore((s) => s.graveyardModalPlayer);
  const howToPlayOpen = useGameStore((s) => s.howToPlayOpen);
  const activeEmotes = useGameStore((s) => s.activeEmotes);
  const gameMode = useGameStore((s) => s.gameMode);
  const aiThinking = useGameStore((s) => s.aiThinking);
  const online = useGameStore((s) => s.online);

  const pickTurnMana = useGameStore((s) => s.pickTurnMana);
  const commitTarget = useGameStore((s) => s.commitTarget);
  const activateAbility = useGameStore((s) => s.activateAbility);
  const cancelInteraction = useGameStore((s) => s.cancelInteraction);
  const tickClock = useGameStore((s) => s.tickClock);
  const confirmXPicker = useGameStore((s) => s.confirmXPicker);
  const cancelXPicker = useGameStore((s) => s.cancelXPicker);
  const openGraveyard = useGameStore((s) => s.openGraveyard);
  const closeGraveyard = useGameStore((s) => s.closeGraveyard);
  const castSoulHarvest = useGameStore((s) => s.castSoulHarvest);
  const sendEmote = useGameStore((s) => s.sendEmote);
  const enterCombat = useGameStore((s) => s.enterCombat);
  const attackWithAll = useGameStore((s) => s.attackWithAll);
  const confirmAttackers = useGameStore((s) => s.confirmAttackers);
  const confirmBlockers = useGameStore((s) => s.confirmBlockers);
  const passCombatTricks = useGameStore((s) => s.passCombatTricks);
  const endTurn = useGameStore((s) => s.endTurn);
  const concede = useGameStore((s) => s.concede);
  const leaveOnlineMatch = useGameStore((s) => s.leaveOnlineMatch);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const setHoveredCard = useGameStore((s) => s.setHoveredCard);
  const setInspectedCard = useGameStore((s) => s.setInspectedCard);
  const setHowToPlayOpen = useGameStore((s) => s.setHowToPlayOpen);

  const { height, isTouch, isMobile, isPortrait, isCompactLandscape } = useViewportMode();
  const useSideHud = !isPortrait && height <= 720;
  const isMobilePortrait = isMobile && isPortrait;
  const isMobileLandscape = isMobile && isCompactLandscape;
  const phoneLayout = isMobilePortrait || isMobileLandscape;

  const [dragStatus, setDragStatus] = useState<HandDragStatus>({
    isDragging: false,
    insertIndex: null,
    spellArrow: null,
  });
  const [confirmConcedeOpen, setConfirmConcedeOpen] = useState(false);
  const [utilityDrawerOpen, setUtilityDrawerOpen] = useState(false);
  useEffect(() => {
    if (interaction.mode !== 'IDLE') setUtilityDrawerOpen(false);
  }, [interaction.mode]);
  const lastDragEndRef = useRef(0);
  const arenaStageRef = useRef<HTMLDivElement>(null);
  const arenaFrameRef = useRef<HTMLDivElement>(null);
  const shakeStageRef = useRef<HTMLDivElement>(null);
  const prevDraggingRef = useRef(false);

  // A2: Trauma-based board container shake (zero React re-renders, strictly resets to rest)
  useEffect(() => {
    const el = shakeStageRef.current;
    return vfxClock.subscribeShake(({ x, y }) => {
      const target = shakeStageRef.current ?? el;
      if (!target) return;
      target.style.translate =
        x === 0 && y === 0 ? '' : `${x.toFixed(2)}px ${y.toFixed(2)}px`;
    });
  }, []);
  const [arenaAnchors, setArenaAnchors] = useState<ArenaProjectedAnchors | null>(null);
  const [arenaReady, setArenaReady] = useState<boolean>(
    () => isMobilePortrait || settings.fxQuality === 'low',
  );
  const enable3DCards = !isMobilePortrait && settings.fxQuality !== 'low';
  const is3DHybridActive = enable3DCards && arenaAnchors !== null;

  useEffect(() => {
    markBoardMounted();
  }, []);

  useEffect(() => {
    if (arenaReady) return;
    // Safety fallback so deferred VFX & BloodContractIntro always mount even if WebGL delays Frame 1
    const timer = setTimeout(() => setArenaReady(true), 1200);
    return () => clearTimeout(timer);
  }, [arenaReady]);

  const handleDragStatusChange = useCallback((status: HandDragStatus) => {
    if (prevDraggingRef.current && !status.isDragging) {
      lastDragEndRef.current = performance.now();
    }
    prevDraggingRef.current = status.isDragging;
    setDragStatus(status);
  }, []);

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

  const clockPaused =
    !state ||
    isAnimating ||
    state.phase !== 'PLAYING' ||
    howToPlayOpen ||
    confirmConcedeOpen ||
    graveyardModalPlayer !== null ||
    gameMode === 'ONLINE';

  useEffect(() => {
    if (clockPaused) return;
    const id = window.setInterval(() => {
      tickClock(250);
    }, 250);
    return () => window.clearInterval(id);
  }, [clockPaused, tickClock]);

  const playerFieldBiome: FieldBiome = LOCK_PRIMARY_TEMPLE_ARENA
    ? 'STONE'
    : (state?.players.player.field?.biome ?? 'STONE');
  const aiFieldBiome: FieldBiome = LOCK_PRIMARY_TEMPLE_ARENA
    ? 'STONE'
    : (state?.players.ai.field?.biome ?? 'STONE');
  const effectiveFieldCue = LOCK_PRIMARY_TEMPLE_ARENA ? null : fieldCue;
  const { scene: fieldScene, shift: fieldShift, complete: completeFieldShift } = useFieldTransition({
    player: playerFieldBiome, ai: aiFieldBiome, cue: effectiveFieldCue,
    match: state?.matchId ?? null, frameRef: arenaFrameRef,
  });

  if (!state) return null;
  const bellTarget=gameState?.activePlayer==='player'?gameState.players.player.timeBellTarget:undefined;
  const pveSettled = Boolean(pveNpcId) && state.phase === 'GAME_OVER' && !isAnimating;
  const isDay = state.timeOfDay === 'DAY';
  const starterArena = fieldScene.player === 'STONE' && fieldScene.ai === 'STONE';
  const turnsUntilShift = Math.max(0, DAY_NIGHT_CYCLE_TURNS - state.dayNightTurnsElapsed);
  const cycleProgress = Math.max(0, Math.min(1, state.dayNightTurnsElapsed / DAY_NIGHT_CYCLE_TURNS));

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
      state.players.player.field?.instanceId === hoveredCard.instanceId ||
      state.players.ai.field?.instanceId === hoveredCard.instanceId);

  const hoveredTimeBank=[state.players.player.field,state.players.ai.field].find(f=>f?.cardId===TIME_BANK&&f.instanceId===hoveredCard?.instanceId);
  const hoveredGarden = hoveredCard?.instanceId
    ? ([state.players.player.field,state.players.ai.field]).find(field=>field?.instanceId===hoveredCard.instanceId&&field?.cardId===EDEN_GARDEN_ID)
    : undefined;
  const hoveredBoardMinion =
    hoveredStillPresent && hoveredCard?.instanceId
      ? state.players.player.board.find(
          (m) => m !== null && m.instanceId === hoveredCard.instanceId,
        ) ??
        state.players.ai.board.find(
          (m) => m !== null && m.instanceId === hoveredCard.instanceId,
        )
      : undefined;

  const hoveredField = hoveredCard?.instanceId ? [state.players.player.field, state.players.ai.field].find(field=>field?.instanceId===hoveredCard.instanceId) ?? undefined : undefined;
  const hoveredPrinted = hoveredStillPresent && hoveredCard ? findCardDef(hoveredCard.cardId) : undefined;
  const hoveredHandInstance = hoveredCard?.instanceId
    ? state.players.player.hand.find(c=>c.instanceId===hoveredCard.instanceId) : undefined;
  const hoveredCardDef = hoveredPrinted ? (hoveredHandInstance ? withInstanceManaCost(hoveredPrinted, hoveredHandInstance, state, 'player') : withMidasCoatingCost(hoveredPrinted,hoveredBoardMinion??undefined)) : undefined;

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

  const afkTurns = state.players.player.grayAfkOwnerTurnsRemaining??0;
  const aiTakeover=isGrayV2AutoTurn(state,'player');
  const isHumanPriority = !aiTakeover && !afkTurns && isPlaying && priorityPlayer === 'player' && !gameState?.pendingDrawHandChoice && !gameState?.pendingBoardKeepChoice;
  const canPickMana = !aiTakeover && !afkTurns && isPlayerTurn && !isAnimating && state.turnStep === 'MANA_PICK'
    && !state.players.player.manaPickedThisTurn;

  const validTargets =
    interaction.mode === 'CARD_TARGET' ||
    interaction.mode === 'ABILITY_TARGET' ||
    interaction.mode === 'RESOURCE_TARGET' ||
    interaction.mode === 'BLOCK_TARGET'
      ? interaction.validTargets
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

  const isOnlineMode = gameMode === 'ONLINE';
  const opponentDisplayName = isOnlineMode
    ? online.opponentName || t('คู่ต่อสู้')
    : pveNpcId ? PVE_NPC_MATCHES.find((npc) => npc.id === pveNpcId)?.npc : undefined;
  const playerDisplayName = isOnlineMode
    ? online.displayName || t('คุณ')
    : undefined;

  const playerManaTotal = getTotalAvailableMana(state.players.player.maxManaPool);
  const playerHasField = state.players.player.field !== null;
  const opponentManaTotal = getTotalAvailableMana(state.players.ai.maxManaPool);
  const opponentHasField = state.players.ai.field !== null;
  const showMobileUtilities = utilityDrawerOpen && interaction.mode === 'IDLE';


  const actionBtnSize = isCompactLandscape
    ? 'min-h-[44px] px-4 py-1.5 text-xs'
    : 'min-h-[44px] px-5 sm:px-6 py-2 sm:py-2.5 text-xs sm:text-sm';

  const renderActionButtons = () => {
    if(aiTakeover)return <button type="button" disabled className={`mtga-action-btn ${actionBtnSize} font-display font-bold border border-amber-500/45 bg-stone-900 text-tavern-parchment`}>🤖 {t('AI กำลังเล่นแทน','AI controls this turn')}</button>;
    if (afkTurns && isPlayerTurn && !isAnimating && !gameState?.pendingDrawHandChoice && !gameState?.pendingBoardKeepChoice) {
      return (
        <button type="button" onClick={endTurn}
          className={`mtga-action-btn ${actionBtnSize} font-display font-bold border border-amber-500/45 bg-stone-900 text-tavern-parchment`}>
          <span>AFK {afkTurns} · {t("จบเทิร์น")}</span>
        </button>
      );
    }
    if (!isPlaying || !isHumanPriority || isAnimating) {
      return (
        <button
          type="button"
          disabled
          className={`mtga-action-btn ${actionBtnSize} font-display font-extrabold bg-stone-900/90 border-y border-amber-500/30 text-tavern-parchment/50 cursor-not-allowed flex items-center gap-1.5 shadow-lg whitespace-nowrap`}
        >
          <Hourglass className="w-4 h-4 flex-shrink-0" />
          <span>
            {isAnimating && isPlayerTurn
              ? isMobilePortrait
                ? t("กำลังร่าย...")
                : t("กำลังดำเนินการ...")
              : isPlayerTurn
              ? t("รอคู่ต่อสู้...")
              : isMobilePortrait
              ? t("รอคู่แข่ง...")
              : isOnlineMode
              ? t("เทิร์นคู่ต่อสู้...")
              : t("เทิร์น AI...")}
          </span>
        </button>
      );
    }

    if (state.turnStep === 'MANA_PICK') {
      return (
        <button
          type="button"
          onClick={() => pickTurnMana(primaryDeckColor)}
          className={`mtga-action-btn ${actionBtnSize} font-display font-extrabold bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 text-stone-950 hover:brightness-110 active:scale-95 shadow-[0_0_24px_rgba(251,191,36,0.55)] flex items-center gap-1.5 transition-all`}
        >
          <Sparkles className="w-4 h-4" />
          <span className="whitespace-nowrap">{isMobilePortrait ? t("สีหลัก") : t("เลือกสีมานา")}</span>
        </button>
      );
    }

    if (state.turnStep === 'MAIN_1') {
      if (hasAttackableCreature) {
        return (
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => endTurn()}
              className="min-h-[44px] px-3 sm:px-3.5 py-2 rounded-xl font-bold text-xs border border-amber-500/45 bg-stone-900/90 hover:brightness-110 text-tavern-parchment transition-all"
            >{t("จบเทิร์น")}</button>
            <button
              type="button"
              onClick={() => enterCombat()}
              className={`mtga-action-btn ${actionBtnSize} font-display font-extrabold bg-gradient-to-r from-rose-600 via-red-500 to-amber-500 text-white hover:brightness-110 active:scale-95 shadow-[0_0_24px_rgba(239,68,68,0.55)] flex items-center gap-1.5 transition-all`}
            >
              <Swords className="w-4 h-4" />
              <span>{t("เข้าสู่การต่อสู้")}</span>
            </button>
          </div>
        );
      }

      return (
        <button
          type="button"
          onClick={() => endTurn()}
          className={`mtga-action-btn ${actionBtnSize} font-display font-extrabold bg-gradient-to-r from-amber-500 via-tavern-gold-bright to-amber-500 text-stone-950 hover:brightness-110 active:scale-95 shadow-[0_0_20px_rgba(212,168,79,0.5)] flex items-center gap-1.5 transition-all`}
        >
          <Hourglass className="w-4 h-4" />
          <span>{t("จบเทิร์น")}</span>
        </button>
      );
    }

    if (state.turnStep === 'DECLARE_ATTACKERS') {
      return (
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => attackWithAll()}
            className="min-h-[44px] px-3 sm:px-3.5 py-2 rounded-xl font-bold text-xs border border-rose-400/70 bg-rose-950/90 hover:bg-rose-900 text-rose-100 transition-all flex items-center gap-1"
          >
            <Swords className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{t("โจมตีทั้งหมด")}</span>
            <span className="sm:hidden">{t("ทั้งหมด")}</span>
          </button>
          <button
            type="button"
            onClick={() => confirmAttackers()}
            className={`mtga-action-btn ${actionBtnSize} font-display font-extrabold bg-gradient-to-r from-rose-600 via-red-500 to-amber-500 text-white hover:brightness-110 active:scale-95 shadow-[0_0_24px_rgba(239,68,68,0.55)] flex items-center gap-1.5 transition-all`}
          >
            <Swords className="w-4 h-4" />
            <span>
              {declaredAttackersCount > 0
                ? t(`ยืนยัน (${declaredAttackersCount})`, `Confirm (${declaredAttackersCount})`)
                : t("ยืนยันการโจมตี")}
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
          className={`mtga-action-btn ${actionBtnSize} font-display font-extrabold bg-gradient-to-r from-sky-600 via-blue-600 to-indigo-600 text-white hover:brightness-110 active:scale-95 shadow-[0_0_24px_rgba(56,189,248,0.55)] flex items-center gap-1.5 transition-all`}
        >
          <Shield className="w-4 h-4" />
          <span>{hasAnyBlockers ? t("ยืนยันการบล็อก") : t("ยืนยัน (ไม่บล็อก)")}</span>
        </button>
      );
    }

    if (state.turnStep === 'COMBAT_TRICKS') {
      return (
        <div className="flex items-center gap-1.5 sm:gap-2">
          {canCastTrickNow && (
            <span className="hidden sm:flex px-2.5 py-1 rounded-full bg-sky-950/90 border border-sky-400 text-sky-200 text-[11px] font-bold animate-pulse items-center gap-1">
              <Zap className="w-3 h-3 text-sky-300" />
              <span>{t("ใช้ Instant บนมือได้!")}</span>
            </span>
          )}
          <button
            type="button"
            onClick={() => passCombatTricks()}
            className={`mtga-action-btn ${actionBtnSize} font-display font-extrabold bg-gradient-to-r from-amber-500 via-tavern-gold-bright to-amber-500 text-stone-950 hover:brightness-110 active:scale-95 shadow-[0_0_22px_rgba(212,168,79,0.55)] flex items-center gap-1.5 transition-all`}
          >
            <Zap className="w-4 h-4" />
            <span>{t("ผ่าน / คำนวณดาเมจ")}</span>
          </button>
        </div>
      );
    }

    return (
      <button
        type="button"
        onClick={() => endTurn()}
        className={`mtga-action-btn ${actionBtnSize} font-display font-extrabold bg-gradient-to-r from-amber-500 via-tavern-gold-bright to-amber-500 text-stone-950 hover:brightness-110 active:scale-95 shadow-[0_0_20px_rgba(212,168,79,0.5)] flex items-center gap-1.5 transition-all`}
      >
        <Hourglass className="w-4 h-4" />
        <span>{t("จบเทิร์น")}</span>
      </button>
    );
  };

  const altarContent=(side:PlayerId,idx:number)=>{
    const a=state.players[side].altars?.[idx],def=a&&findCardDef(a.cardId);
    if(!a||!def)return <><Diamond className="w-2.5 h-2.5 opacity-45"/><span className="text-[8px] opacity-50">{t('แท่นบูชา','Altar')}</span></>;
    return <button type="button" title={t(def.name,def.nameEn)} aria-label={t(def.name,def.nameEn)}
      className="relative isolate pointer-events-auto rounded border border-amber-400/70 bg-indigo-950/85 text-amber-100 w-full h-full min-h-0 p-0 flex flex-col items-center justify-center overflow-hidden"
      onClick={()=>setInspectedCard({source:'ALTAR',instanceId:a.instanceId,cardId:a.cardId,ownerId:side})}>
      <span aria-hidden="true" className="absolute inset-0 pointer-events-none">
        <CardArtSvg art={def.art} cardId={def.id} className="w-full h-full" />
      </span>
      <span className="absolute inset-x-0 bottom-0 flex items-center gap-1 px-1 py-0.5 bg-black/75 pointer-events-none">
        <span className="flex-1 min-w-0 text-[9px] font-bold leading-tight truncate">{t(def.name,def.nameEn)}</span>
        {a.remaining!==undefined&&<span className="text-[10px] font-bold">{a.remaining}{a.cardId==='ccr-blue-141'?'/4':a.gbrRedGoal!==undefined?'/'+a.gbrRedGoal:''}</span>}
        {a.gbrRedCommand&&<span title={t('ทำภารกิจเผาการ์ด','Burn quest')} className="text-[9px] font-bold">{a.gbrRedCommand.player?.played??0}/3 · {a.gbrRedCommand.ai?.played??0}/3</span>}
        {a.cardId==='gray-v2-149'&&<span className="text-[10px] font-bold">{grayV2OutsideCountForSource(state,a.instanceId)}</span>}
        {a.cardId==='gray-v2-155'&&state.players[side].grayV2Timeline&&<span className="text-[10px] font-bold">{4-state.players[side].grayV2Timeline!.fired}/4</span>}
        {a.cardId==='tofu-campaign-010'&&<span title={t('แต้มเต้าหู้พักผ่อน','Resting Tofu points')} className="text-[10px] font-bold">{state.players[side].tofuRestPoints??0}/120</span>}
        {a.cardId==='midas-campaign-004'&&<span title={t('ระดับกบฏ','Rebel level')} className="text-[10px] font-bold">{state.players[side].midasRebel??0}/30</span>}
        {a.cardId==='million-year-004'&&<span className="text-[10px] font-bold">{state.players[side].myrAmber?.level??15}/15</span>}
      </span>
    </button>;
  };
  return (
    <div
      data-pve-settled={pveSettled || undefined}
      data-phone-layout={isMobilePortrait ? 'portrait' : isMobileLandscape ? 'landscape' : undefined}
      data-time-of-day={state.timeOfDay}
      data-field-shift={fieldShift?.biome}
      data-field-scene-player={fieldScene.player}
      data-field-scene-ai={fieldScene.ai}
      data-arena-starter={starterArena ? 'true' : undefined}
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
      className="tavern-battle relative isolate h-[100dvh] w-full pt-safe pb-safe px-safe overscroll-none overflow-hidden flex flex-col select-none bg-[#0a090d]"
    >
      {isOnlineMode && onlineClient.isRankedConnection() && (
        <div
          className="pointer-events-none relative z-20 flex h-4 shrink-0 items-center justify-end px-2 text-[10px] font-bold leading-none"
          title={t('เวลาไปกลับถึงเซิร์ฟเวอร์ Ranked', 'Round-trip latency to the Ranked server')}
        >
          <RankedPingBadge />
        </div>
      )}
      {gameState?.phase === 'PLAYING' && (
        <div className="pointer-events-none absolute top-[18%] right-2 z-20 flex max-w-[45%] flex-wrap justify-end gap-1.5" aria-live="polite">
          {gameState.gbrRedSolarWallUntil!==undefined&&gameState.gbrRedSolarWallUntil>=gameState.turnNumber&&(
            <span role="status" title={t('ครีเชอร์ทั้งสองฝ่ายที่โจมตีหรือ Block จะ -4/-4 (HP ต่ำสุด 1); ที่ HP 1 ยกเลิกและ Untap','Both sides: attackers and blockers get -4/-4; at 1 HP cancel and untap.')}
              className="rounded-md border border-orange-400/70 bg-stone-950/90 px-2 py-1 text-xs font-bold text-orange-100 shadow">
              ☀ {t('กำแพงแสงดวงตะวัน','Solar Wall')} · {t('ทั้งสองฝ่าย','Both sides')} · {gameState.gbrRedSolarWallUntil-gameState.turnNumber+1}T
            </span>
          )}
          {(['ai', 'player'] as const).flatMap(side =>
            (gameState.players[side].pendingMeteors ?? []).map((meteor, index) => (
              <span key={`${side}-${meteor.sourceInstanceId ?? index}`}
                className="rounded-md border border-orange-400/70 bg-stone-950/90 px-2 py-1 text-xs font-bold text-orange-100 shadow">
                ☄️ {t('อุกกาบาต', 'Meteor')} ({t(side === 'player' ? 'เรา' : 'คู่ต่อสู้', side === 'player' ? 'You' : 'Opponent')}):
                {' '}{Math.max(0, meteor.dueTurn - gameState.turnNumber)} {t('เทิร์น', 'turns')}
              </span>
            )),
          )}
        </div>
      )}
      <Arena3DCanvas
        paused={pveSettled || grokCreatureCutsceneActive}
        frameRef={arenaFrameRef}
        stageRef={arenaStageRef}
        enable3DCards={enable3DCards}
        projectedCardsReady={is3DHybridActive}
        gameState={state}
        isDraggingCard={dragStatus.isDragging}
        dragInsertIndex={dragStatus.insertIndex}
        onAnchorsChange={setArenaAnchors}
        onSceneReady={setArenaReady}
        timeOfDay={state.timeOfDay}
        fieldShift={fieldShift}
        onFieldShiftComplete={completeFieldShift}
        playerBiome={fieldScene.player}
        aiBiome={fieldScene.ai}
        fxQuality={settings.fxQuality}
        vfxPreset={settings.vfxPreset}
        cameraAngle={settings.arenaCameraAngle}
        turnsUntilShift={turnsUntilShift}
        cycleProgress={cycleProgress}
      />

      {/* Top readability scrim — airy sunlit veil on Day STONE, slate gradient on dark/elemental arenas */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-x-0 top-0 z-[5] transition-colors duration-700 ${
          fieldScene.player === 'STONE' &&
          fieldScene.ai === 'STONE' &&
          state.timeOfDay === 'DAY'
            ? 'h-24 bg-gradient-to-b from-slate-950/50 via-slate-950/20 to-transparent'
            : 'h-28 bg-gradient-to-b from-slate-950/75 via-slate-950/35 to-transparent'
        }`}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-[5] h-28 bg-gradient-to-t from-slate-950/55 via-slate-950/22 to-transparent"
      />
      <div
        ref={shakeStageRef}
        className={`phone-match-layout relative z-10 flex-1 min-h-0 w-full flex flex-col justify-between ${
          isCompactLandscape
            ? 'px-1.5 py-0'
            : isMobilePortrait
            ? 'px-1.5 py-1'
            : 'px-3 py-1.5'
        }`}
      >
      {/* TOP UPRIGHT HUD: Day/Night Badge, Round Counter, Online Badge, Opponent Hand + Hero, Controls */}
      <header
        className={`phone-match-header relative z-20 max-w-7xl w-full mx-auto ${
          isMobilePortrait
            ? 'flex flex-col gap-1'
            : isCompactLandscape
            ? 'flex items-center justify-between gap-2 py-0.5'
            : 'flex items-center justify-between gap-2 sm:gap-3'
        }`}
      >
        {practiceCardId && (
          <div role="region" aria-label={t('โหมดลองการ์ด', 'Card practice')}
            className="flex w-full max-w-full shrink-0 flex-wrap items-center justify-between gap-1 rounded-lg border border-amber-500/50 bg-slate-950/95 px-2 text-[11px] font-bold text-amber-200 sm:w-auto">
            <span>{t('สนามซ้อม', 'Practice')}</span>
            <div className="flex items-center gap-1">
              <button type="button" onClick={resetPractice} className="min-h-11 rounded px-2 hover:bg-amber-100/15 focus-visible:ring-2">
                {t('เริ่มใหม่', 'Reset')}
              </button>
              <button type="button" onClick={exitPractice} className="min-h-11 rounded px-2 hover:bg-amber-100/15 focus-visible:ring-2">
                {t('กลับคลังการ์ด', 'Back to collection')}
              </button>
            </div>
          </div>
        )}
        <div className="phone-hud-top flex items-center justify-between gap-1.5 w-full md:w-auto">
          <div
            className="phone-hud-status flex items-center gap-1.5 flex-wrap"
            onClick={(e) => e.stopPropagation()}
          >
            {state.pveObjective && (
              <div role="status" aria-label={t('ความคืบหน้าภารกิจ', 'Objective progress')}
                title={state.pveObjective.description}
                className="inline-flex max-w-[min(46vw,19rem)] items-center gap-1.5 rounded-lg border border-amber-500/55 bg-slate-950/95 px-2 py-0.5 text-[10px] font-bold leading-tight text-amber-100">
                <span className="truncate">{state.pveObjective.kind !== 'duel' && state.pveObjective.progress >= state.pveObjective.goal
                  ? t('เควสครบ · ชนะ NPC ต่อ', 'Quest done · Defeat NPC')
                  : state.pveObjective.label}</span>
                <span className="shrink-0 tabular-nums">{state.pveObjective.progress}/{state.pveObjective.goal}</span>
              </div>
            )}
            {(['player','ai'] as const).map(side=>{const w7=state.players[side].w7;return w7?<div key={side} role="status" aria-label={side==='player'?'Faith and Ring':'Opponent Faith and Ring'} className="rounded-lg bg-slate-950/95 border border-amber-400/70 px-2 py-0.5 text-[11px] font-bold text-amber-100"><span>{side==='ai'?'⚔ ':''}Faith {w7.faith}/10</span><span className="ml-2 text-sky-200">Ring {w7.ring}/7</span></div>:null;})}
            {/* Day / Night Sun/Moon Badge */}
            <div
              title={
                isDay
                  ? t("ช่วงกลางวัน (Day) — ครีเจอร์ Daybound / Day Crest ได้รับโบนัส")
                  : t("ช่วงกลางคืน (Night) — ครีเจอร์ Nightbound / Night Crest ได้รับโบนัส")
              }
              className={`flex items-center gap-1 px-2.5 py-1 rounded-xl border text-[11px] sm:text-xs font-display font-bold shadow-md transition-colors duration-500 ${
                isDay
                  ? 'bg-[#171312e6] border-[#d6b06b99] text-[#fbe3a6] shadow-[0_2px_12px_rgba(245,158,11,0.22),inset_0_1px_0_rgba(255,232,182,0.2)]'
                  : 'bg-[#0e1424eb] border-[#7b98d899] text-[#d6e7ff] shadow-[0_2px_12px_rgba(96,165,250,0.24),inset_0_1px_0_rgba(191,219,254,0.2)]'
              }`}
            >
              {isDay ? (
                <Sun className="w-3.5 h-3.5 text-amber-300" />
              ) : (
                <Moon className="w-3.5 h-3.5 text-cyan-300" />
              )}
              <span>{isDay ? t("กลางวัน") : t("กลางคืน")}</span>
            </div>

            <div className="tavern-counter px-2.5 py-1 rounded-xl bg-[#0e131ee6] border border-[#c8a3627a] text-[11px] sm:text-xs font-display font-bold text-[#f7dca0] whitespace-nowrap">{t("รอบ") + " "}{state.roundNumber} • T{state.turnNumber}
            </div>

            <ChessClockBar
              clock={state.clock}
              paused={clockPaused}
              compact={isCompactLandscape || isMobilePortrait}
              opponentName={opponentDisplayName || 'AI'}
            />
            {bellTarget!==undefined&&<TimeBellReadout target={bellTarget}/>}

            {isOnlineMode ? (
              <div className="flex items-center gap-1 px-2 py-1 rounded-xl bg-emerald-950/85 border border-emerald-400/60 text-[11px] font-bold text-emerald-100">
                {online.connectionStatus === 'CONNECTED' ? (
                  <Wifi className="w-3 h-3 text-emerald-300" />
                ) : (
                  <WifiOff className="w-3 h-3 text-rose-400 animate-pulse" />
                )}
                <span>{t("PvP ออนไลน์")}</span>
                {online.roomCode && (
                  <span className="px-1.5 py-0 rounded bg-black/45 border border-emerald-400/40 font-mono text-[10px] text-amber-200">
                    {online.roomCode}
                  </span>
                )}
              </div>
            ) : (
              <>
                <span className="hidden xl:inline-block text-[11px] px-2 py-0.5 rounded-full bg-stone-900/80 border border-amber-500/30 text-tavern-parchment/80">
                  AI: {state.aiDifficulty === 'nightmare' ? 'Nightmare' : state.aiDifficulty === 'master' ? 'Master' : state.aiDifficulty === 'hard' ? 'Hard' : 'Normal'}
                </span>
                {aiThinking && (
                  <span
                    role="status"
                    aria-live="polite"
                    data-testid="ai-thinking-badge"
                    className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-950/90 border border-amber-400/60 text-[11px] font-bold text-amber-200 shadow-sm pointer-events-none"
                  >
                    <span
                      aria-hidden="true"
                      className="w-2.5 h-2.5 rounded-full border-2 border-amber-400/35 border-t-amber-300 animate-spin"
                    />
                    <span>{t('บอทกำลังคิด…', 'Bot thinking…')}</span>
                  </span>
                )}
              </>
            )}

            {isOnlineMode && !isMobilePortrait && (
              <span className="hidden xl:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-stone-900/80 border border-amber-500/30 text-[11px] text-tavern-parchment/90">
                <span className="text-emerald-300 font-bold truncate max-w-[90px]">
                  {online.displayName}
                </span>
                <span className="text-amber-400">vs</span>
                <span className="text-rose-300 font-bold truncate max-w-[90px]">
                  {online.opponentName || t('คู่ต่อสู้')}
                </span>
              </span>
            )}

            <button
              type="button"
              role="switch"
              aria-checked={settings.autoPickPrimaryMana}
              onClick={() =>
                updateSettings({ autoPickPrimaryMana: !settings.autoPickPrimaryMana })
              }
              title={t("Auto-Pick สีมานาหลักเมื่อเริ่มเทิร์น")}
              className={`hidden md:flex items-center gap-1 px-2.5 py-1 rounded-xl border text-[11px] font-bold transition-colors ${
                settings.autoPickPrimaryMana
                  ? 'bg-[#0e1e1de8] border-emerald-400/70 text-emerald-200'
                  : 'bg-[#0e131ee6] border-[#c8a36266] text-stone-200 hover:border-[#e6c484]'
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

          {/* Mobile Portrait Right Controls (kept on Row 1) */}
          {isMobilePortrait && (
            <div className="phone-hud-tools flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
              <ActionLog embedded />
              <VfxControlsPopover
                compact
                buttonClassName={`arena-hud-button min-w-[40px] min-h-[44px] flex items-center justify-center rounded-xl border text-xs font-bold ${
                  settings.fxQuality === 'high'
                    ? 'bg-indigo-950/80 border-sky-400/60 text-sky-200'
                    : 'bg-tavern-wood/90 border-tavern-gold/40 text-tavern-parchment/75'
                }`}
              />
              <AudioControlsPopover buttonClassName="arena-hud-button min-w-[40px] min-h-[44px] flex items-center justify-center rounded-xl bg-tavern-wood/90 border border-tavern-gold/40 text-tavern-gold-bright" />
              <button
                type="button"
                onClick={() => {
                  sfx.play('click');
                  setHowToPlayOpen(true);
                }}
                aria-label={t("เปิดคู่มือการเล่น")}
                className="arena-hud-button min-w-[40px] min-h-[44px] flex items-center justify-center rounded-xl bg-tavern-wood/90 border border-tavern-gold/40 text-tavern-gold-bright"
              >
                <BookOpen className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  sfx.play('click');
                  setConfirmConcedeOpen(true);
                }}
                disabled={state.phase === 'GAME_OVER'}
                aria-label={t("ยอมแพ้ (Concede)")}
                className="arena-hud-button arena-hud-danger min-w-[40px] min-h-[44px] flex items-center justify-center rounded-xl bg-rose-950/80 border border-rose-500/50 text-rose-100 disabled:opacity-40"
              >
                <Flag className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Centered Upright Opponent Hand + Medallion */}
        <div
          className={`phone-opponent-hud flex items-center justify-center ${
            isCompactLandscape ? 'flex-row gap-2' : 'flex-col gap-0.5 sm:gap-1'
          }`}
        >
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
            displayNameOverride={opponentDisplayName}
            connectionStatus={
              isOnlineMode
                ? online.opponentConnected
                  ? 'connected'
                  : 'disconnected'
                : null
            }
            compact={isCompactLandscape || isMobilePortrait}
          />
        </div>

        {/* Desktop / Tablet / Landscape Right Controls */}
        {!isMobilePortrait && (
          <div className="phone-hud-tools flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
            {isMobileLandscape && <ActionLog embedded />}
            <VfxControlsPopover
              buttonClassName={`arena-hud-button flex items-center gap-1 px-2.5 py-2 rounded-xl border text-xs font-bold transition-colors ${
                isCompactLandscape ? 'min-h-[40px]' : ''
              } ${
                settings.fxQuality === 'high'
                  ? 'bg-indigo-950/80 border-sky-400/60 text-sky-200 hover:border-sky-300'
                  : 'bg-tavern-wood/90 border-tavern-gold/40 text-tavern-parchment/75 hover:border-tavern-gold-bright'
              }`}
            />

            <AudioControlsPopover buttonClassName="arena-hud-button p-2 rounded-xl bg-tavern-wood/90 border border-tavern-gold/40 hover:border-tavern-gold-bright text-tavern-gold-bright" />

            <button
              type="button"
              onClick={() => {
                sfx.play('click');
                setHowToPlayOpen(true);
              }}
              aria-label={t("เปิดคู่มือการเล่น")}
              className="arena-hud-button p-2 rounded-xl bg-tavern-wood/90 border border-tavern-gold/40 hover:border-tavern-gold-bright text-tavern-gold-bright"
            >
              <BookOpen className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                sfx.play('click');
                setConfirmConcedeOpen(true);
              }}
              disabled={state.phase === 'GAME_OVER'}
              aria-label={t("ยอมแพ้ (Concede)")}
              title={t("ยอมแพ้")}
              className="arena-hud-button arena-hud-danger flex items-center gap-1 px-2.5 py-2 rounded-xl bg-rose-950/80 border border-rose-500/50 hover:bg-rose-900 text-rose-100 text-xs font-bold disabled:opacity-40"
            >
              <Flag className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t("ยอมแพ้")}</span>
            </button>
          </div>
        )}
      </header>
      {isPortrait&&<ConditionTracker state={state}/>}

      {/* Online Opponent Disconnected Countdown Banner */}
      {isOnlineMode && !online.opponentConnected && state.phase !== 'GAME_OVER' && (
        <div
          role="status"
          className="relative z-30 mx-auto my-0.5 px-3 py-1 rounded-full bg-rose-950/95 border border-rose-400/80 text-rose-100 text-xs font-bold flex items-center gap-1.5 shadow-lg animate-pulse"
        >
          <WifiOff className="w-3.5 h-3.5 text-rose-300" />
          <span>{t("คู่แข่งหลุดการเชื่อมต่อ — รอกลับมาใน") + " "}{online.reconnectCountdown ?? 60}s
          </span>
        </div>
      )}

      {/* Portrait tools are available without occupying the field lanes. */}
      {isMobilePortrait && (
        <div
          className="phone-resource-summary relative z-20 mt-2 flex flex-col gap-1 w-full max-w-xl mx-auto px-0.5"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between gap-1.5">
            <button
              type="button"
              onClick={() => setUtilityDrawerOpen((prev) => !prev)}
              aria-expanded={showMobileUtilities}
              aria-label={showMobileUtilities ? t("ซ่อนแผงทรัพยากร") : t("เปิดแผงทรัพยากร")}
              className="tavern-counter min-h-[44px] flex-1 flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-xl bg-black/55 border border-amber-500/35 text-[11px] font-bold text-tavern-parchment"
            >
              <span className="flex items-center gap-2 flex-wrap">
                <span className="text-amber-200">{t("ทรัพยากร")}</span>
                <span className="text-emerald-300">{t("มานา:") + " "}{playerManaTotal}</span>
                <span className="text-teal-300">Field: {playerHasField ? '1/1' : '0/1'}</span>
                <span className="text-purple-300">{t("สุสาน:") + " "}{state.players.player.graveyard.length}</span>
                <span data-mobile-opponent-summary className="text-stone-400 text-[10px]">{t("(คู่แข่ง M:")}{opponentManaTotal} F:{opponentHasField ? '1/1' : '0/1'})
                </span>
              </span>
              {showMobileUtilities ? (
                <ChevronUp className="w-4 h-4 text-amber-300 flex-shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-amber-300 flex-shrink-0" />
              )}
            </button>

            <button
              type="button"
              data-graveyard-owner="player"
              onClick={() => openGraveyard('player')}
              aria-label={t("เปิดสุสานของคุณ")}
              className="min-h-[44px] px-2.5 py-1.5 rounded-xl bg-purple-950/75 border border-purple-400/50 text-purple-100 text-[11px] font-bold flex items-center gap-1"
            >
              <Skull className="w-3.5 h-3.5" />
              <span>{state.players.player.graveyard.length}</span>
            </button>

            <button
              type="button"
              data-graveyard-owner="ai"
              onClick={() => openGraveyard('ai')}
              aria-label={t("เปิดสุสานคู่ต่อสู้")}
              className="min-h-[44px] px-2.5 py-1.5 rounded-xl bg-stone-900/85 border border-rose-400/45 text-rose-200 text-[11px] font-bold flex items-center gap-1"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>{state.players.ai.graveyard.length}</span>
            </button>
            <SunMoonDial docked timeOfDay={state.timeOfDay} hellSunActive={hellSunActive(state)} turnsUntilShift={turnsUntilShift} cycleProgress={cycleProgress} />
          </div>
        </div>
      )}

      {/* FLAT 2D AI MANA BAR (Desktop — outside tilted 3D arena) */}
      {!useSideHud && !isMobilePortrait && (
        <div
          className="relative z-20 max-w-7xl w-full mx-auto flex items-center justify-between px-1 py-0.5 pointer-events-none"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="pointer-events-auto">
            <ManaTray
              playerId="ai"
              manaPool={state.players.ai.manaPool}
              maxManaPool={state.players.ai.maxManaPool}
              deckCount={state.players.ai.deck.length}
              fatigueCounter={state.players.ai.fatigueCounter}
              showDeck={false}
              compact
            />
          </div>
        </div>
      )}

      {/* CENTER 3D HYBRID TABLETOP STAGE */}
      <main
        className={`phone-battlefield-stage relative ${
          attackingMinionId !== null ? 'z-30' : 'z-10'
        } flex-1 min-h-0 flex items-stretch gap-1.5 ${
          isCompactLandscape ? 'py-0' : 'py-1'
        }`}
      >
        {!isPortrait&&<ConditionTracker state={state} rail/>}
        {/* Flat 2D Side HUD Controls for Compact Landscape (outside 3D arena) */}
        {useSideHud && (
          <div
            className="arena-side-hud-controls w-[104px] flex-shrink-0 flex flex-col justify-between gap-0.5 py-0.5 z-20"
            onClick={(e) => e.stopPropagation()}
          >
            <ManaTray
              playerId="ai"
              manaPool={state.players.ai.manaPool}
              maxManaPool={state.players.ai.maxManaPool}
              deckCount={state.players.ai.deck.length}
              fatigueCounter={state.players.ai.fatigueCounter}
              showDeck={false}
              compact
            />
            {isMobileLandscape ? (
              <>
                <button type="button" className="arena-hud-button phone-landscape-resources-toggle"
                  aria-expanded={showMobileUtilities}
                  aria-label={t('เปิดแผงทรัพยากร', 'Open resources')}
                  onClick={() => setUtilityDrawerOpen(open => !open)}>
                  <Skull className="w-4 h-4 shrink-0" />
                  <span>{t('ทรัพยากร', 'Resources')}</span>
                </button>
                {showMobileUtilities && (
                  <div className="phone-landscape-resources tavern-dialog">
                    <div className="phone-landscape-graves">
                      <button type="button" onClick={() => openGraveyard('player')} aria-label={t('เปิดสุสานของคุณ', 'Open your graveyard')}>
                        <Skull className="w-4 h-4" /> {state.players.player.graveyard.length}
                      </button>
                      <button type="button" onClick={() => openGraveyard('ai')} aria-label={t('เปิดสุสานคู่ต่อสู้', 'Open opponent graveyard')}>
                        <Layers className="w-4 h-4" /> {state.players.ai.graveyard.length}
                      </button>
                      <button type="button" className="ml-auto" onClick={() => setUtilityDrawerOpen(false)}
                        aria-label={t('ซ่อนแผงทรัพยากร', 'Hide resources')}>
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <GraveyardResourceBar gameState={state} isHumanPriority={isHumanPriority && !isAnimating} compact />
                  </div>
                )}
              </>
            ) : (
              <GraveyardResourceBar gameState={state} isHumanPriority={isHumanPriority && !isAnimating} compact inSideRail />
            )}
          </div>
        )}

        <div
          ref={arenaStageRef}
          className="relative flex-1 min-w-0 h-full flex items-center justify-center"
        >
          <div
            ref={arenaFrameRef}
            className={`relative w-full max-w-6xl h-full flex flex-col justify-between transition-colors duration-700 bg-transparent ${
              is3DHybridActive
                ? 'border-0 shadow-none pointer-events-none'
                : `tavern-arena-frame border-2 ${
                    useSideHud
                      ? 'arena-tabletop-compact rounded-[20px] px-2 py-1'
                      : isMobilePortrait
                      ? 'arena-tabletop-portrait rounded-[20px] px-1.5 py-1'
                      : 'max-h-[600px] arena-tabletop-3d rounded-[28px] px-4 py-2'
                  } ${
                    isDay
                      ? 'border-amber-400/50 shadow-[0_0_40px_rgba(251,191,36,0.14)]'
                      : 'border-cyan-400/40 shadow-[0_0_40px_rgba(34,211,238,0.16)]'
                  }`
            } ${!is3DHybridActive ? '' : useSideHud ? 'px-2 py-1' : 'max-h-[600px] px-4 py-2'}`}
          >
            <FreeCargoReturn state={state}/>
            {!is3DHybridActive && (
              <>
                <div aria-hidden="true" className="tavern-arena-engraving" />
                <div aria-hidden="true" className="arena-tabletop-mood">
                  <div className="arena-tabletop-day" />
                  <div className="arena-tabletop-night" />
                </div>
              </>
            )}

            {!is3DHybridActive && (
              useSideHud ? (
                <div className="relative z-10 flex-1 min-h-0 flex flex-row items-stretch gap-1.5">
                  {/* Center Column: 7-Slot Creature Battlefield */}
                  <div className={`${isCompactLandscape ? 'arena-side-hud-compact' : ''} arena-side-hud-lanes flex-1 min-w-0 flex items-center justify-center`}>
                    <Battlefield
                      gameState={state}
                      isDraggingCard={dragStatus.isDragging}
                      dragInsertIndex={dragStatus.insertIndex}
                    />
                  </div>

                  {/* Right Column: AI FieldZone + Deck/Graveyard (top) + Player FieldZone + Deck/Graveyard (bottom) */}
                  <div className="arena-ground-side-rail w-[118px] flex-shrink-0 flex flex-col justify-between items-end py-0.5">
                    <div className="phone-side-rail-stack flex flex-col items-end gap-0.5">
                      <FieldZone
                        playerId="ai"
                        field={state.players.ai.field}
                        gameState={state}
                        isHumanPriority={false}
                        onHoverCard={setHoveredCard}
                        onInspectField={setInspectedCard}
                        compact
                      />
                      <DeckGraveyardPile
                        playerId="ai"
                        deckCount={state.players.ai.deck.length}
                        graveyard={state.players.ai.graveyard}
                        onOpenGraveyard={openGraveyard}
                        compact
                        opponentNameOverride={opponentDisplayName}
                      />
                    </div>
                    <div className="phone-compact-dial"><SunMoonDial
                      docked
                      timeOfDay={state.timeOfDay} hellSunActive={hellSunActive(state)}
                      turnsUntilShift={turnsUntilShift}
                      cycleProgress={cycleProgress}
                    /></div>
                    <div className="phone-side-rail-stack flex flex-col items-end gap-0.5">
                      <FieldZone
                        playerId="player"
                        field={state.players.player.field}
                        gameState={state}
                        isHumanPriority={isHumanPriority && !isAnimating}
                        onActivateField={(field, origin, abilityId) => {
                          const ab = findCardDef(field.cardId)?.activatedAbility;
                          if (ab) {
                            activateAbility('FIELD', field.instanceId, abilityId??ab.id, origin);
                          }
                        }}
                        onHoverCard={setHoveredCard}
                        onInspectField={setInspectedCard}
                        compact
                      />
                      <DeckGraveyardPile
                        playerId="player"
                        deckCount={state.players.player.deck.length}
                        graveyard={state.players.player.graveyard}
                        onOpenGraveyard={openGraveyard}
                        compact
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  {/* AI Back Row (Flat 2D Fallback) */}
                  {isMobilePortrait && state.players.ai.altars?.some(Boolean) && (
                    <div className="relative z-20 flex justify-center gap-1" aria-label={t('แท่นบูชา','Altar')}>
                      {Array.from({length:ALTAR_SLOT_COUNT},(_,idx)=><div key={idx} data-board-side="ai" data-slot-kind="ALTAR" data-slot-index={idx} className="w-20 h-9 rounded border border-stone-600/60">{altarContent('ai',idx)}</div>)}
                    </div>
                  )}
                  {(!isMobilePortrait || showMobileUtilities) && (
                    <div className={`relative flex items-center justify-between gap-2 px-1 flex-wrap ${isMobilePortrait ? 'field-zone-utilities phone-field-tools phone-field-tools--opponent' : 'z-10'}`}>
                      {isMobilePortrait ? (
                        <ManaTray
                          playerId="ai"
                          manaPool={state.players.ai.manaPool}
                          maxManaPool={state.players.ai.maxManaPool}
                          deckCount={state.players.ai.deck.length}
                          fatigueCounter={state.players.ai.fatigueCounter}
                          showDeck={false}
                          compact
                        />
                      ) : (
                        <div
                          aria-label={t('โซนแท่นบูชาของคู่ต่อสู้', "Opponent's Altar zone")}
                          className="tavern-counter flex items-center gap-2 px-2 py-1 rounded-xl bg-black/60 border border-amber-500/25"
                        >
                          <span className="hidden xl:inline-block text-[9px] font-bold uppercase tracking-wider text-amber-300/65 pr-1.5 border-r border-amber-500/20">
                            {t('แท่นบูชา', 'Altar')}
                          </span>
                          {Array.from({ length: ALTAR_SLOT_COUNT }, (_, idx) => (
                            <div
                              key={`ai-altar-slot-${idx}`}
                              data-board-side="ai"
                              data-slot-kind="ALTAR"
                              data-slot-index={idx}
                              title={t(`ช่องแท่นบูชา ${idx + 1}`, `Altar slot ${idx + 1}`)}
                              className="w-16 h-14 rounded-lg border border-stone-600/45 bg-stone-950/55 shadow-inner flex flex-col items-center justify-center text-stone-500 gap-0.5"
                            >
                              {altarContent('ai',idx)}
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="flex items-center gap-1.5 sm:gap-2">
                        <FieldZone
                          playerId="ai"
                          field={state.players.ai.field}
                          gameState={state}
                          isHumanPriority={false}
                          onHoverCard={setHoveredCard}
                          onInspectField={setInspectedCard}
                          compact={isMobilePortrait}
                        />
                        <DeckGraveyardPile
                          playerId="ai"
                          deckCount={state.players.ai.deck.length}
                          graveyard={state.players.ai.graveyard}
                          onOpenGraveyard={openGraveyard}
                          compact={isMobilePortrait}
                          opponentNameOverride={opponentDisplayName}
                        />
                      </div>
                    </div>
                  )}

                  {/* 7-Slot Creature Battlefield */}
                  <div className={`relative z-10 flex-1 flex items-center justify-center min-h-0 ${isMobilePortrait ? 'arena-ground-mobile-lanes' : ''}`}>
                    <Battlefield
                      gameState={state}
                      isDraggingCard={dragStatus.isDragging}
                      dragInsertIndex={dragStatus.insertIndex}
                    />
                  </div>

                  {/* Player Back Row (Flat 2D Fallback) */}
                  {isMobilePortrait && state.players.player.altars?.some(Boolean) && (
                    <div className="relative z-20 flex justify-center gap-1" aria-label={t('แท่นบูชา','Altar')}>
                      {Array.from({length:ALTAR_SLOT_COUNT},(_,idx)=><div key={idx} data-board-side="player" data-slot-kind="ALTAR" data-slot-index={idx} className="w-20 h-9 rounded border border-stone-600/60">{altarContent('player',idx)}</div>)}
                    </div>
                  )}
                  {(!isMobilePortrait || showMobileUtilities) && (
                    <div className={`relative flex items-end justify-between gap-2 px-1 flex-wrap ${isMobilePortrait ? 'field-zone-utilities phone-field-tools phone-field-tools--player' : 'z-10'}`}>
                      {isMobilePortrait ? (
                        <GraveyardResourceBar
                          gameState={state}
                          isHumanPriority={isHumanPriority && !isAnimating}
                          compact={isMobilePortrait}
                          inSideRail={isMobilePortrait}
                        />
                      ) : (
                        <div
                          aria-label={t('โซนแท่นบูชาของคุณ', 'Your Altar zone')}
                          className="tavern-counter flex items-center gap-2 px-2 py-1 rounded-xl bg-black/60 border border-amber-500/25"
                        >
                          <span className="hidden xl:inline-block text-[9px] font-bold uppercase tracking-wider text-amber-300/65 pr-1.5 border-r border-amber-500/20">
                            {t('แท่นบูชา', 'Altar')}
                          </span>
                          {Array.from({ length: ALTAR_SLOT_COUNT }, (_, idx) => (
                            <div
                              key={`player-altar-slot-${idx}`}
                              data-board-side="player"
                              data-slot-kind="ALTAR"
                              data-slot-index={idx}
                              title={t(`ช่องแท่นบูชา ${idx + 1}`, `Altar slot ${idx + 1}`)}
                              className="w-16 h-14 rounded-lg border border-stone-600/45 bg-stone-950/55 shadow-inner flex flex-col items-center justify-center text-stone-500 gap-0.5"
                            >
                              {altarContent('player',idx)}
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="flex items-center gap-1.5 sm:gap-2">
                        <FieldZone
                          playerId="player"
                          field={state.players.player.field}
                          gameState={state}
                          isHumanPriority={isHumanPriority && !isAnimating}
                          onActivateField={(field, origin, abilityId) => {
                            const ab = findCardDef(field.cardId)?.activatedAbility;
                            if (ab) {
                              activateAbility('FIELD', field.instanceId, abilityId??ab.id, origin);
                            }
                          }}
                          onHoverCard={setHoveredCard}
                          onInspectField={setInspectedCard}
                          compact={isMobilePortrait}
                        />
                        <DeckGraveyardPile
                          playerId="player"
                          deckCount={state.players.player.deck.length}
                          graveyard={state.players.player.graveyard}
                          onOpenGraveyard={openGraveyard}
                          compact={isMobilePortrait}
                        />
                      </div>
                    </div>
                  )}
                </>
              )
            )}
          </div>

          {/* 3D HYBRID PROJECTED 2D OVERLAYS (Crisp, un-warped Screen-Space Anchors) */}
          {is3DHybridActive && arenaAnchors && (
            <>
              <Battlefield
                gameState={state}
                isDraggingCard={dragStatus.isDragging}
                dragInsertIndex={dragStatus.insertIndex}
                projectedAnchors={arenaAnchors}
              />

              {(['ai', 'player'] as const).map((side) =>
                arenaAnchors.altarSlots[side].map((rect, idx) => (
                  <div
                    key={`projected-altar-slot-${side}-${idx}`}
                    data-board-side={side}
                    data-slot-kind="ALTAR"
                    data-slot-index={idx}
                    aria-label={t(`ช่องแท่นบูชา ${idx + 1}`, `Altar slot ${idx + 1}`)}
                    title={t(`ช่องแท่นบูชา ${idx + 1}`, `Altar slot ${idx + 1}`)}
                    style={{
                      left: rect.left,
                      top: rect.top,
                      width: rect.width,
                      height: rect.height,
                      transformOrigin: '0 0',
                      transform: rect.planeTransform,
                    }}
                    className="pointer-events-auto absolute z-10 rounded-lg flex flex-col items-center justify-center text-stone-300/45 gap-0.5"
                  >
                    {altarContent(side,idx)}
                  </div>
                )),
              )}

              <div
                style={{
                  left: arenaAnchors.fields.ai.left,
                  top: arenaAnchors.fields.ai.top,
                  width: arenaAnchors.fields.ai.width,
                  height: arenaAnchors.fields.ai.height,
                }}
                className="pointer-events-none absolute z-20"
              >
                <FieldZone
                  playerId="ai"
                  field={state.players.ai.field}
                  gameState={state}
                  isHumanPriority={false}
                  onHoverCard={setHoveredCard}
                  onInspectField={setInspectedCard}
                  render3DOverlay
                />
              </div>

              <div
                style={{
                  left: arenaAnchors.fields.player.left,
                  top: arenaAnchors.fields.player.top,
                  width: arenaAnchors.fields.player.width,
                  height: arenaAnchors.fields.player.height,
                }}
                className="pointer-events-none absolute z-20"
              >
                <FieldZone
                  playerId="player"
                  field={state.players.player.field}
                  gameState={state}
                  isHumanPriority={isHumanPriority && !isAnimating}
                  onActivateField={(field, origin, abilityId) => {
                    const ab = findCardDef(field.cardId)?.activatedAbility;
                    if (ab) {
                      activateAbility('FIELD', field.instanceId, abilityId??ab.id, origin);
                    }
                  }}
                  onHoverCard={setHoveredCard}
                  onInspectField={setInspectedCard}
                  render3DOverlay
                />
              </div>

              <DeckGraveyardPile
                playerId="ai"
                deckCount={state.players.ai.deck.length}
                graveyard={state.players.ai.graveyard}
                onOpenGraveyard={openGraveyard}
                opponentNameOverride={opponentDisplayName}
                projectedOverlay={{
                  deckRect: arenaAnchors.decks.ai,
                  graveyardRect: arenaAnchors.graveyards.ai,
                }}
              />

              <DeckGraveyardPile
                playerId="player"
                deckCount={state.players.player.deck.length}
                graveyard={state.players.player.graveyard}
                onOpenGraveyard={openGraveyard}
                projectedOverlay={{
                  deckRect: arenaAnchors.decks.player,
                  graveyardRect: arenaAnchors.graveyards.player,
                }}
              />

              {!isMobilePortrait && (
                <SunMoonDial
                  anchored
                  timeOfDay={state.timeOfDay} hellSunActive={hellSunActive(state)}
                  turnsUntilShift={turnsUntilShift}
                  cycleProgress={cycleProgress}
                  style={{
                    left: Math.min(
                      arenaAnchors.stageWidth - 56,
                      arenaAnchors.boardRect.left + arenaAnchors.boardRect.width + 16,
                    ),
                    top: arenaAnchors.boardRect.cy,
                  }}
                />
              )}
            </>
          )}
        </div>

        {/* Floating SunMoonDial in 2D Fallback Mode (Desktop) */}
        {!is3DHybridActive && !useSideHud && !isMobilePortrait && (
          <SunMoonDial
            timeOfDay={state.timeOfDay} hellSunActive={hellSunActive(state)}
            turnsUntilShift={turnsUntilShift}
            cycleProgress={cycleProgress}
          />
        )}
      </main>

      {/* FLAT 2D PLAYER GRAVEYARD RESOURCE BAR (Desktop — outside tilted 3D arena) */}
      {!useSideHud && !isMobilePortrait && (
        <div
          className="relative z-20 max-w-7xl w-full mx-auto flex items-center justify-between px-1 py-0.5 pointer-events-none"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="pointer-events-auto">
            <GraveyardResourceBar
              gameState={state}
              isHumanPriority={isHumanPriority && !isAnimating}
            />
          </div>
        </div>
      )}

      {/* UPRIGHT 7-COLOR MANA PICKER STRIP (Floating centered right above footer HUD) */}
      <div
        className={`phone-mana-picker relative z-30 w-full max-w-7xl mx-auto pointer-events-none ${phoneLayout && canPickMana ? "phone-mana-picker--active" : "h-0"}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={phoneLayout && canPickMana ? 'flex justify-center w-full' : 'absolute bottom-1.5 left-1/2 -translate-x-1/2 flex justify-center w-max max-w-[calc(100vw-16px)]'}>
          <ManaColorPickerStrip
            ornate={starterArena}
            visible={canPickMana}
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
        className={`phone-match-footer relative z-20 flex flex-col items-center max-w-7xl w-full mx-auto ${
          isCompactLandscape ? 'gap-0' : 'gap-0.5'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="phone-player-controls w-full flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 px-0.5 sm:px-1">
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
            displayNameOverride={playerDisplayName}
            connectionStatus={
              isOnlineMode
                ? online.connectionStatus === 'CONNECTED'
                  ? 'connected'
                  : 'disconnected'
                : null
            }
            compact={isCompactLandscape || isMobilePortrait}
          />

          <div className="phone-player-actions flex items-center gap-1.5 sm:gap-2.5 ml-auto">
            <TurnRope
              enabled={settings.turnTimerEnabled}
              secondsLeft={turnSecondsLeft}
              isPlayerTurn={isHumanPriority}
            />

            <ManaTray
              playerId="player"
              manaPool={state.players.player.manaPool}
              maxManaPool={state.players.player.maxManaPool}
              deckCount={state.players.player.deck.length}
              fatigueCounter={state.players.player.fatigueCounter}
              compact={isCompactLandscape || isMobilePortrait}
              onPickColor={canPickMana && !phoneLayout ? pickTurnMana : undefined}
            />

            {phoneLayout && interaction.mode !== 'IDLE' && (
              <button type="button" className="phone-cancel-target arena-hud-button" aria-label={t('ยกเลิกการเลือก', 'Cancel selection')} onClick={cancelInteraction}>
                <X className="w-4 h-4" />
              </button>
            )}
            <div className="phone-primary-action">{renderActionButtons()}</div>
          </div>
        </div>

        {/* Arched Hand Fan */}
        <HandFan
          hand={state.players.player.hand}
          gameState={state}
          onDragStatusChange={handleDragStatusChange}
        />
      </footer>

      {/* Portal keeps the upright inspector out of the tilted board's transform. */}
      {hoveredStillPresent && hoveredCard &&
        (hoveredCard.previewSide || (!isTouch && !isMobile)) &&
        interaction.mode === 'IDLE' && !dragStatus.isDragging &&
        !howToPlayOpen && !graveyardModalPlayer && !xPicker &&
        createPortal(
          <div
            data-card-hover-preview={hoveredCard.previewSide ? 'battlefield' : 'hand'}
            data-preview-side={hoveredCard.previewSide ?? 'left'}
            className="arcane-card-hover-preview"
            aria-hidden={hoveredCardDef ? undefined : true}
          >
            {hoveredCardDef ? (
              <BattlefieldCardPreview
                card={hoveredCardDef}
                minion={hoveredBoardMinion ?? undefined}
                gameState={state}
                hand={hoveredHandInstance}
                field={hoveredField}
                w7={state.players[hoveredBoardMinion?.ownerId ?? hoveredField?.ownerId ?? 'player'].w7}
                timeOfDay={state.timeOfDay}
                combatWear={hoveredBoardMinion ? getActiveCombatWear(state,hoveredBoardMinion) : undefined}
                whiteDomeCharges={hoveredBoardMinion ? (hoveredBoardMinion.whiteDomeCharges ?? 0) : undefined}
                edenStatsLocked={hoveredBoardMinion?.edenStatsLocked}
                timeDragon={hoveredBoardMinion?.cardId===TIME_DRAGON?hoveredBoardMinion:undefined}
                timeTaxSeconds={hoveredTimeBank?.timeBankSeconds??(hoveredTimeBank?0:undefined)}
                timeReturnAmount={hoveredHandInstance?.timeReturnX}
                timeFlowerCard={hoveredHandInstance?.timeFlower?hoveredHandInstance:undefined}
                edenGardenCharges={hoveredGarden ? hoveredGarden.edenGardenStoredHealing??0 : undefined}
                attackOverride={hoveredEffective?.attack ?? hoveredCard.attack}
                healthOverride={hoveredEffective?.health ?? hoveredCard.health}
                maxHealthOverride={hoveredEffective?.maxHealth ?? hoveredCard.maxHealth}
                armorOverride={hoveredEffective?.armor ?? hoveredBoardMinion?.armor}
                effectiveKeywordsOverride={hoveredEffective?.keywords}
                statusesOverride={hoveredEffective?.statuses}
              />
            ) : <CardView
              cardId={hoveredCard.cardId}
              infectionProgress={hoveredHandInstance?hoveredHandInstance.infection??0:undefined}
              paintedFrame
              size="lg"
              readOnlyPreview
              className="arcane-card-hover-preview__face"
              attackOverride={hoveredEffective?.attack ?? hoveredCard.attack}
              healthOverride={hoveredEffective?.health ?? hoveredCard.health}
              maxHealthOverride={hoveredEffective?.maxHealth ?? hoveredCard.maxHealth}
              armorOverride={hoveredEffective?.armor ?? hoveredBoardMinion?.armor}
              effectiveKeywordsOverride={hoveredEffective?.keywords}
              statusesOverride={hoveredEffective?.statuses}
            />}
          </div>,
          document.body,
        )}

      {/* Reconnecting Overlay (Online PvP) */}
      {isOnlineMode &&
        online.connectionStatus === 'RECONNECTING' &&
        state.phase !== 'GAME_OVER' && (
          <div
            role="alert"
            aria-live="assertive"
            onClick={(e) => e.stopPropagation()}
            className="fixed inset-0 z-[55] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <div className="max-w-xs w-full rounded-2xl tavern-dialog tavern-wood-bg border-2 border-amber-400/80 p-5 text-center space-y-3 shadow-2xl">
              <Loader2 className="w-8 h-8 text-amber-300 animate-spin mx-auto" />
              <h2 className="font-display font-extrabold text-base text-tavern-gold-bright">{t("กำลังเชื่อมต่อใหม่...")}</h2>
              <p className="text-xs text-tavern-parchment/80">{t("ระบบกำลังกู้คืนสถานะแมตช์ของคุณจากเซิร์ฟเวอร์อัตโนมัติ")}</p>
              <button
                type="button"
                onClick={() => leaveOnlineMatch()}
                className="w-full min-h-[44px] py-2 px-4 rounded-xl bg-stone-900 border border-amber-500/45 text-tavern-parchment text-xs font-bold hover:brightness-110"
              >{t("กลับหน้าล็อบบี้")}</button>
            </div>
          </div>
        )}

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
            className="max-w-sm w-full rounded-2xl tavern-dialog tavern-wood-bg border-2 border-rose-400/80 p-5 shadow-2xl text-center space-y-4"
          >
            <h2
              id="concede-confirm-title"
              className="font-display font-extrabold text-lg text-tavern-parchment"
            >{t("ยืนยันการยอมแพ้?")}</h2>
            <p className="text-xs text-tavern-parchment/75">{t("หากคุณยอมแพ้ แมตช์นี้จะสิ้นสุดลงทันทีและนับเป็นความพ่ายแพ้")}</p>
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setConfirmConcedeOpen(false)}
                className="min-h-[44px] py-2.5 px-4 rounded-xl bg-tavern-wood-light border border-tavern-gold/50 text-tavern-parchment text-xs font-bold hover:brightness-110"
              >{t("ยกเลิก")}</button>
              <button
                type="button"
                onClick={() => {
                  setConfirmConcedeOpen(false);
                  concede();
                }}
                className="min-h-[44px] py-2.5 px-4 rounded-xl bg-rose-700 border border-rose-400 text-white text-xs font-bold hover:bg-rose-600"
              >{t("ยืนยันยอมแพ้")}</button>
            </div>
          </div>
        </div>
      )}

      {/* Overlays & Modals (Upright outside 3D plane) */}
      <CombatLinksOverlay />
      {!pveSettled && arenaReady && (
        <Suspense fallback={null}>
          <LazyVfxCanvas />
        </Suspense>
      )}
      {!pveSettled &&
        arenaReady &&
        (state.players.player.manorBloodContract ||
          state.players.ai.manorBloodContract ||
          practiceCardId === BLOOD_CONTRACT) && (
          <Suspense fallback={null}>
            <LazyBloodContractIntro
              state={state}
              practiceCardId={practiceCardId}
              ready={arenaReady}
            />
          </Suspense>
        )}
      {!pveSettled && <CardCutsceneOverlay />}
      {!pveSettled && ENABLE_3D_COMBAT_EMBLEMS && <CombatEmblem3DOverlay />}
      <OpponentCardReveal />
      <TargetingArrow dragArrow={dragStatus.spellArrow} />
      <FloatingEffects />
      {!phoneLayout && <ActionLog />}
      <MobileCardSheet />
      <MultiTargetPicker state={gameState} />
      <CastModePicker state={gameState} />
      <EmberChoiceModal state={gameState} />
      <TimeCastPicker state={gameState} />

      <XCostPickerModal
        picker={xPicker}
        gameState={state}
        onConfirm={confirmXPicker}
        onCancel={cancelXPicker}
      />

      <GraveyardModal
        playerId={graveyardModalPlayer}
        gameState={gameState ?? state}
        onClose={closeGraveyard}
        onSoulHarvest={isAnimating ? undefined : castSoulHarvest}
      />

      {gameState?.phase === 'PLAYING' && gameState.pendingBoardKeepChoice &&
        (!isAnimating || displayState?.pendingBoardKeepChoice?.sourceInstanceId === gameState.pendingBoardKeepChoice.sourceInstanceId) && (
        <BoardKeepChoiceModal key={`${gameState.pendingBoardKeepChoice.sourceInstanceId}:${gameState.pendingBoardKeepChoice.playerId}:${gameState.pendingBoardKeepChoice.outcome}:${gameState.pendingBoardKeepChoice.midasSecondMove??false}:${gameState.pendingBoardKeepChoice.pansaMask??0}:${gameState.pendingBoardKeepChoice.grayV2GachaPaid??0}:${gameState.pendingBoardKeepChoice.eligibleInstanceIds?.length??0}`} state={gameState} />
      )}
      {gameState?.phase === 'PLAYING' && gameState.pendingDrawHandChoice &&
        (!isAnimating || displayState?.pendingDrawHandChoice?.sourceInstanceId === gameState.pendingDrawHandChoice.sourceInstanceId) && (
        <DrawHandChoiceModal key={gameState.pendingDrawHandChoice.sourceInstanceId} state={gameState} />
      )}
      {state.phase === 'MULLIGAN' && <MulliganModal gameState={state} />}
      {state.phase === 'GAME_OVER' && !lethalClimaxPending && (!pveNpcId || pveSettled) && (
        <Suspense fallback={null}>
          <LazyGameOverModal gameState={state} />
        </Suspense>
      )}
      </div>
    </div>
  );
};
