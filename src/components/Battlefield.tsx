import './solar-wall-field.css';
import {solarWallActive} from '@/vfx/vfxStateQueries';
import {DiveSlotButton,SalvageChestSlot} from './SalvageControls';
import { isFrozen } from '@/engine/types';
import arenaDividerUrl from '@/assets/mtga/arena-divider.svg';
import { useLocale } from '../i18n/Locale';
import { AtmosphereFx } from './AtmosphereFx';
import React, { useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, Compass, Shield, Eye } from '@/components/ArcaneIcons';
import type {
  CardEffect,
  CombatState,
  GameState,
  MinionInstance,
  PlayerId,
  TargetRef,
} from '@/engine/types';
import {
  canActivateAbility,
  canAttackCreature,
  findCardDef,
  getCardDef,
  getEffectiveCreatureStats,
  getResourceMeta,
  getTargetRejectionReason,
  getValidBlockTargets,
  isCenterSlot,
  isFlankSlot,
  MAX_CREATURE_SLOTS,
} from '@/engine/index';
import { resolveCardVfxElement, vfxBus } from '@/vfx';
import { useGameStore } from '@/store/useGameStore';
import { useViewportMode } from '@/hooks/useViewportMode';
import { BoardMinionToken } from './BoardMinionToken';
import { CardArtSvg } from './CardArtSvg';
import solarWallSeal from '@/vfx/solar-wall-seal.webp';
import { PlacementLanding } from './PlacementLanding';
import type { ArenaProjectedAnchors, ScreenRect } from './arena3d';

function SolarWallPresence({style}:{style:React.CSSProperties}){
  return <div aria-hidden="true" data-solar-wall-present className="solar-wall-presence" style={style}>
    <div className="solar-wall-runes">{Array.from({length:9},(_,i)=><span key={i}/>)}</div>
    <img className="solar-wall-core" src={solarWallSeal} alt="" draggable={false}/>
  </div>;
}

interface BattlefieldProps {
  gameState: GameState;
  isDraggingCard: boolean;
  dragInsertIndex?: number | null;
  projectedAnchors?: ArenaProjectedAnchors | null;
}

function isTargetInList(validTargets: TargetRef[], minionId: string): boolean {
  return validTargets.some((t) => t.kind === 'MINION' && t.instanceId === minionId);
}

function isTargetRefInList(validTargets: TargetRef[], candidate: TargetRef): boolean {
  return validTargets.some((t) => {
    if (t.kind !== candidate.kind) return false;
    return t.kind === 'HERO' && candidate.kind === 'HERO'
      ? t.playerId === candidate.playerId
      : t.kind === 'MINION' && candidate.kind === 'MINION'
      ? t.instanceId === candidate.instanceId
      : false;
  });
}

function isBlockerAssigned(combat: CombatState | null, blockerId: string): boolean {
  if (!combat) return false;
  return Object.values(combat.blockers).some((list) => list.includes(blockerId));
}

function hasNeighborAdjacentAura(
  board: readonly (MinionInstance | null)[],
  slotIndex: number,
): boolean {
  const neighbors = [board[slotIndex - 1], board[slotIndex + 1]];
  return neighbors.some((n) => {
    if (!n) return false;
    const def = findCardDef(n.cardId);
    return def?.positionRule?.kind === 'ADJACENT_AURA';
  });
}

function isFriendlyBeneficialEffects(effects: readonly CardEffect[]): boolean {
  if (effects.length === 0) return false;
  return effects.every(
    (e) =>
      e.type === 'HEAL_TARGET' ||
      e.type === 'HEAL_HERO' ||
      e.type === 'BUFF_MINION' ||
      e.type === 'TEMP_BUFF_MINION' ||
      e.type === 'GAIN_ARMOR' ||
      e.type === 'PHASE_OUT_RETURN' ||
      e.type === 'INCREASE_MAX_HP',
  );
}

interface BlockerDragState {
  instanceId: string;
  cardId: string;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  lastTrailAt: number;
  origin: { x: number; y: number };
  isDragging: boolean;
}

function areBattlefieldPropsEqual(prev: BattlefieldProps, next: BattlefieldProps): boolean {
  if (
    prev.isDraggingCard !== next.isDraggingCard ||
    prev.dragInsertIndex !== next.dragInsertIndex ||
    prev.projectedAnchors !== next.projectedAnchors
  ) {
    return false;
  }
  const a = prev.gameState;
  const b = next.gameState;
  if (a === b) return true;
  return (
    a.matchId === b.matchId &&
    a.phase === b.phase &&
    a.turnNumber === b.turnNumber &&
    a.turnStep === b.turnStep &&
    a.activePlayer === b.activePlayer &&
    a.timeOfDay === b.timeOfDay &&
    a.combat === b.combat &&
    a.players === b.players &&
    a.gbrRedSolarWallUntil === b.gbrRedSolarWallUntil &&
    a.pendingBoardKeepChoice === b.pendingBoardKeepChoice &&
    a.pendingDrawHandChoice === b.pendingDrawHandChoice
  );
}

const BattlefieldInner: React.FC<BattlefieldProps> = ({
  gameState,
  isDraggingCard,
  dragInsertIndex = null,
  projectedAnchors = null,
}) => {
  const { t } = useLocale();
  const isAnimating = useGameStore((s) => s.isAnimating);
  const interaction = useGameStore((s) => s.interaction);
  const landingId = useGameStore((s) =>
    s.activeEvent?.type === 'MINION_SUMMONED' ? s.activeEvent.instanceId : null,
  );
  const attackingMinionId = useGameStore((s) => s.attackingMinionId);
  const attackTargetRef = useGameStore((s) => s.attackTargetRef);
  const damagedTargets = useGameStore((s) => s.damagedTargets);
  const buffedMinionIds = useGameStore((s) => s.buffedMinionIds);
  const aoePulseSide = useGameStore((s) => s.aoePulseSide);
  const fxQuality = useGameStore((s) => s.settings.fxQuality) ?? "high";

  const toggleAttacker = useGameStore((s) => s.toggleAttacker);
  const selectBlocker = useGameStore((s) => s.selectBlocker);
  const assignBlocker = useGameStore((s) => s.assignBlocker);
  const commitTarget = useGameStore((s) => s.commitTarget);
  const commitSlotPlacement = useGameStore((s) => s.commitSlotPlacement);
  const activateAbility = useGameStore((s) => s.activateAbility);
  const cancelInteraction = useGameStore((s) => s.cancelInteraction);
  const setHoveredCard = useGameStore((s) => s.setHoveredCard);
  const setInspectedCard = useGameStore((s) => s.setInspectedCard);
  const setPointerPos = useGameStore((s) => s.setPointerPos);
  const setInteractionOrigin = useGameStore((s) => s.setInteractionOrigin);

  const { isTouch, isMobile, isPortrait, isCompactLandscape } = useViewportMode();
  const usePhoneGrid = isMobile && isPortrait;
  const touchFirst = isTouch || isMobile;

  const isPlaying = gameState.phase === 'PLAYING';
  const isHumanPriority =
    isPlaying &&
    (gameState.turnStep === 'DECLARE_BLOCKERS'
      ? gameState.combat?.defendingPlayer === 'player'
      : gameState.turnStep === 'COMBAT_TRICKS'
      ? gameState.combat?.priorityPlayer === 'player'
      : gameState.activePlayer === 'player');

  const isAttackingStep =
    isPlaying &&
    gameState.activePlayer === 'player' &&
    gameState.turnStep === 'DECLARE_ATTACKERS';
  const isBlockingStep =
    isPlaying &&
    gameState.turnStep === 'DECLARE_BLOCKERS' &&
    gameState.combat?.defendingPlayer === 'player';

  const isCreatureSlotPick =
    interaction.mode === 'SLOT_PICK' && interaction.slotKind === 'CREATURE';
  const validSlotPicks = isCreatureSlotPick ? interaction.validSlots : [];
  const pickSide = isCreatureSlotPick ? interaction.moveDestinationOwner ?? 'player' : null;

  const validTargets =
    interaction.mode === 'CARD_TARGET' ||
    interaction.mode === 'ABILITY_TARGET' ||
    interaction.mode === 'RESOURCE_TARGET' ||
    interaction.mode === 'BLOCK_TARGET'
      ? interaction.validTargets
      : [];

  const blockerDragRef = useRef<BlockerDragState | null>(null);
  const dragCleanupRef = useRef<(() => void) | null>(null);
  const suppressClickRef = useRef(false);
  const previewTokenRef = useRef<HTMLDivElement | null>(null);

  const placedPreviewId =
    interaction.mode === 'CARD_TARGET' && interaction.isPlacedPreview
      ? interaction.instanceId
      : null;
  const placedPreviewCardId =
    interaction.mode === 'CARD_TARGET' && interaction.isPlacedPreview
      ? interaction.cardId
      : null;
  const placedPreviewIdx =
    interaction.mode === 'CARD_TARGET' && interaction.isPlacedPreview
      ? interaction.pendingSlotIndex ?? interaction.pendingBoardIndex ?? null
      : null;

  const pickingCardDef = isCreatureSlotPick
    ? findCardDef(interaction.cardId)
    : undefined;

  useEffect(() => {
    if (!placedPreviewId) return;
    const updateOrigin = () => {
      if (!previewTokenRef.current) return;
      const rect = previewTokenRef.current.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setInteractionOrigin({
          x: rect.left + rect.width / 2,
          y: rect.top + rect.height / 2,
        });
      }
    };
    updateOrigin();
    const rafId = window.requestAnimationFrame(updateOrigin);
    return () => window.cancelAnimationFrame(rafId);
  }, [placedPreviewId, placedPreviewIdx, setInteractionOrigin]);

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.();
    };
  }, []);

  const handleMinionPointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    minion: MinionInstance,
    ownerId: PlayerId,
  ) => {
    if (e.button !== 0 || ownerId !== 'player' || isAnimating) return;
    if (!isBlockingStep || interaction.mode !== 'IDLE') return;
    if (minion.tapped || isBlockerAssigned(gameState.combat, minion.instanceId)) return;
    if (getValidBlockTargets(gameState, minion.instanceId).length === 0) return;

    e.stopPropagation();
    dragCleanupRef.current?.();

    const rect = e.currentTarget.getBoundingClientRect();
    const origin = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };

    blockerDragRef.current = {
      instanceId: minion.instanceId,
      cardId: minion.cardId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      lastTrailAt: 0,
      origin,
      isDragging: false,
    };

    const handlePointerMove = (ev: PointerEvent) => {
      const curr = blockerDragRef.current;
      if (!curr) return;

      const dist = Math.hypot(ev.clientX - curr.startX, ev.clientY - curr.startY);
      if (!curr.isDragging && dist >= 10) {
        curr.isDragging = true;
        setHoveredCard(null);
        selectBlocker(curr.instanceId, curr.origin);
      }

      if (curr.isDragging) {
        setPointerPos({ x: ev.clientX, y: ev.clientY });
        const now = performance.now();
        if (now - curr.lastTrailAt >= 30) {
          vfxBus.emit({
            type: 'DRAG_TRAIL',
            at: { x: ev.clientX, y: ev.clientY },
            vx: ev.clientX - curr.lastX,
            vy: ev.clientY - curr.lastY,
            element: resolveCardVfxElement(curr.cardId),
          });
          curr.lastTrailAt = now;
        }
      }

      curr.lastX = ev.clientX;
      curr.lastY = ev.clientY;
    };

    const handlePointerUp = (ev: PointerEvent) => {
      const curr = blockerDragRef.current;
      blockerDragRef.current = null;
      cleanup();

      if (!curr || !curr.isDragging) return;

      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 0);

      const currentInteraction = useGameStore.getState().interaction;
      const targets =
        currentInteraction.mode === 'BLOCK_TARGET' ? currentInteraction.validTargets : [];
      const elements = document.elementsFromPoint(ev.clientX, ev.clientY);

      let matchedTarget: TargetRef | null = null;
      for (const el of elements) {
        const kind = el.getAttribute('data-target-kind');
        const targetId = el.getAttribute('data-target-id');
        if (kind === 'MINION' && targetId) {
          const candidate: TargetRef = { kind: 'MINION', instanceId: targetId };
          if (isTargetRefInList(targets, candidate)) {
            matchedTarget = candidate;
            break;
          }
        }
      }

      if (matchedTarget) {
        commitTarget(matchedTarget);
      } else {
        cancelInteraction();
      }
    };

    const handlePointerCancel = () => {
      const curr = blockerDragRef.current;
      blockerDragRef.current = null;
      cleanup();

      if (curr?.isDragging) {
        cancelInteraction();
      }
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerCancel);
      dragCleanupRef.current = null;
    };

    dragCleanupRef.current = cleanup;
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerCancel);
  };

  const handleMinionClick = (
    e: React.MouseEvent<HTMLButtonElement>,
    minion: MinionInstance,
    ownerId: PlayerId,
  ) => {
    e.stopPropagation();

    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }

    if (interaction.mode !== 'IDLE') {
      if (isTargetInList(validTargets, minion.instanceId)) {
        commitTarget({ kind: 'MINION', instanceId: minion.instanceId });
      }
      return;
    }

    if (isAnimating) return;

    if (ownerId === 'player') {
      if (isAttackingStep && canAttackCreature(gameState, 'player', minion.instanceId).valid) {
        toggleAttacker(minion.instanceId);
        return;
      }

      if (isBlockingStep) {
        if (!minion.keywords.includes('TITAN') && isBlockerAssigned(gameState.combat, minion.instanceId)) {
          assignBlocker(minion.instanceId, null);
          return;
        }
        if (!minion.tapped && getValidBlockTargets(gameState, minion.instanceId).length > 0) {
          const rect = e.currentTarget.getBoundingClientRect();
          selectBlocker(minion.instanceId, {
            x: rect.left + rect.width / 2,
            y: rect.top + rect.height / 2,
          });
          return;
        }
      }
    }

    if (touchFirst) {
      setInspectedCard({
        source: 'BOARD',
        instanceId: minion.instanceId,
        cardId: minion.cardId,
        ownerId,
      });
    }
  };

  const renderPreviewMinion = (cardId: string, instanceId: string, fitMobileSlot: boolean) => {
    const card = getCardDef(cardId);
    return (
      <motion.div
        key={`preview-${instanceId}`}
        ref={previewTokenRef}
        layout
        initial={{ scale: 0.65, opacity: 0 }}
        animate={{ scale: fitMobileSlot ? 1 : 1.04, opacity: 1 }}
        exit={{ scale: 0.5, opacity: 0 }}
        className={`relative flex flex-col items-center justify-center flex-shrink-0 pointer-events-none ${
          fitMobileSlot ? 'mobile-board-card-size' : isCompactLandscape
            ? 'w-[50px] h-[60px]'
            : 'w-[68px] h-[84px] sm:w-[90px] sm:h-[110px]'
        }`}
      >
        <div
          className={`relative rounded-[50%] overflow-hidden border-[3px] border-emerald-400 ring-4 ring-tavern-gold-bright/70 shadow-[0_0_24px_rgba(52,211,153,0.85)] ${
            fitMobileSlot ? 'w-full h-full' : isCompactLandscape
              ? 'w-[46px] h-[54px]'
              : 'w-[62px] h-[76px] sm:w-[80px] sm:h-[100px]'
          }`}
        >
          <CardArtSvg art={card.art} cardId={card.id} className="w-full h-full" />
          <div className="absolute inset-x-0 bottom-2.5 bg-black/80 px-1 py-0.5 text-center border-t border-emerald-400/60">
            <span className="block text-[9px] font-bold text-emerald-200 truncate">{t("เลือกเป้า...")}</span>
          </div>
        </div>
        <div className="absolute bottom-0 right-0 z-20 rounded-lg border-2 border-tavern-gold-bright px-2 py-0.5 font-display font-extrabold text-xs bg-stone-900 text-amber-100 shadow">
          {card.attack ?? 0}/{card.health ?? 0}
        </div>
      </motion.div>
    );
  };

  const is3DProjected = Boolean(projectedAnchors);

  const renderSlotLaneRow = (
    board: readonly (MinionInstance | null)[],
    ownerId: PlayerId,
    projectedRowRect?: ScreenRect,
    projectedSlotRects?: readonly ScreenRect[],
  ) => {
    const isPlayerRow = ownerId === 'player';

    // Identify whether a creature being dragged or picked grants/receives adjacent aura
    const activeAuraSlot =
      isPlayerRow && isDraggingCard && dragInsertIndex !== null
        ? dragInsertIndex
        : null;

    return (
      <div
        data-board-side={ownerId}
        className={
          projectedRowRect
            ? 'relative w-full h-full pointer-events-none'
            : usePhoneGrid
            ? 'phone-slot-row grid grid-cols-7 min-w-0 gap-0.5 px-0.5 py-1 items-center'
            : `grid grid-cols-7 items-center justify-items-center px-1 sm:px-2 ${
                isCompactLandscape
                  ? 'gap-1 min-h-[66px] md:min-h-[74px] py-0.5'
                  : 'gap-1 sm:gap-2 min-h-[110px] sm:min-h-[118px] py-1'
              }`
        }
      >
        {Array.from({ length: MAX_CREATURE_SLOTS }).map((_, idx) => {
          const minion = board[idx] ?? null;
          const isFlank = isFlankSlot(idx);
          const isCenter = isCenterSlot(idx);
          const isTitanLocked = board.some(creature => creature?.titanLockedSlot === idx);
          const isCitadelLocked=gameState.players[ownerId].slotLockedThroughTurn?.[idx]!==undefined;
          const isCenterLocked = isTitanLocked || isCitadelLocked || (isCenter && gameState.players[ownerId].centerLockedThroughTurn !== undefined);
          const isDragHoveredEmpty =
            !isCenterLocked &&
            isPlayerRow &&
            isDraggingCard &&
            dragInsertIndex === idx &&
            minion === null;
          const isSlotPickable =
            !isCenterLocked &&
            ownerId === pickSide &&
            isCreatureSlotPick &&
            validSlotPicks.includes(idx);
          const isPlacedHere =
            !isCenterLocked &&
            isPlayerRow &&
            placedPreviewId !== null &&
            placedPreviewCardId !== null &&
            placedPreviewIdx === idx &&
            minion === null;

          const receivesNeighborAura = hasNeighborAdjacentAura(board, idx);
          const isAdjacentToDragged =
            activeAuraSlot !== null && Math.abs(activeAuraSlot - idx) === 1;
          const isPickingBonusSlot =
            isSlotPickable &&
            Boolean(
              (pickingCardDef?.positionRule?.kind === 'FLANK' && isFlank) ||
                (pickingCardDef?.positionRule?.kind === 'CENTER' && isCenter) ||
                (pickingCardDef?.positionRule?.kind === 'ADJACENT_AURA' &&
                  (board[idx - 1] !== null || board[idx + 1] !== null)) ||
                receivesNeighborAura,
            );
          const showAuraShimmer =
            (isDragHoveredEmpty && receivesNeighborAura) ||
            (isAdjacentToDragged && minion !== null) ||
            isPickingBonusSlot ||
            (minion !== null && receivesNeighborAura);

          const slotRect = projectedRowRect && projectedSlotRects ? projectedSlotRects[idx] : undefined;
          const slotStyle: React.CSSProperties | undefined =
            projectedRowRect && slotRect
              ? {
                  position: 'absolute',
                  left: slotRect.left - projectedRowRect.left,
                  top: slotRect.top - projectedRowRect.top,
                  width: slotRect.width,
                  height: slotRect.height,
                }
              : undefined;

          const slotPadBase = slotStyle
            ? 'pointer-events-auto rounded-xl flex items-center justify-center transition-colors duration-150'
            : isCompactLandscape
            ? 'relative w-[52px] h-[64px] md:w-[60px] md:h-[72px] rounded-xl flex items-center justify-center transition-all duration-150'
            : usePhoneGrid
            ? 'phone-board-slot relative w-full aspect-[3/4] min-w-0 rounded-lg flex items-center justify-center transition-all duration-150'
            : 'relative w-[86px] sm:w-[96px] h-[106px] sm:h-[114px] rounded-2xl flex items-center justify-center transition-all duration-150';

          const chest=gameState.salvageChests?.find(c=>c.ownerId===ownerId&&c.slotIndex===idx);
          if(chest)return <SalvageChestSlot key={idx} state={gameState} chest={chest} style={slotStyle} className={slotPadBase}/>;
          if(minion?.diveState&&!(minion.cardId==='ccr-blue-115'&&gameState.turnStep==='DECLARE_BLOCKERS'))return <div key={idx} className={slotPadBase+' relative border border-cyan-500/60 bg-cyan-950/85'} style={slotStyle}
             title={getCardDef(minion.cardId).name} data-testid="submerged-creature">
             <span className="px-0.5 text-center text-[8px] leading-tight font-bold text-cyan-100">{minion.diveState.level==='ABYSSAL'?'Abyssal':'Deep Dive'}</span>
             <DiveSlotButton state={gameState} minion={minion}/>
          </div>;
          if (minion) {
            const effective = getEffectiveCreatureStats(gameState, minion);
            const cardDef = getCardDef(minion.cardId);
            const ability = cardDef.activatedAbility;
            const minionCanActivate =
              isPlayerRow &&
              isHumanPriority &&
              !isAnimating &&
              interaction.mode === 'IDLE' &&
              Boolean(ability) &&
              canActivateAbility(
                gameState,
                ownerId,
                'MINION',
                minion.instanceId,
                ability!.id,
              ).valid;

            const isTargetable =
              interaction.mode !== 'IDLE' &&
              isTargetInList(validTargets, minion.instanceId);

            let targetIntent: 'hostile' | 'friendly' | null = null;
            if (isTargetable) {
              if (interaction.mode === 'BLOCK_TARGET') {
                targetIntent = 'hostile';
              } else if (interaction.mode === 'RESOURCE_TARGET') {
                targetIntent = interaction.color === 'RED' ? 'hostile' : 'friendly';
              } else if (interaction.mode === 'CARD_TARGET') {
                const targetCard = findCardDef(interaction.cardId);
                const isFriendly =
                  targetCard?.targetRequirement === 'FRIENDLY_MINION' ||
                  (ownerId === 'player' &&
                    Boolean(targetCard && isFriendlyBeneficialEffects(targetCard.effects)));
                targetIntent = isFriendly ? 'friendly' : 'hostile';
              } else if (interaction.mode === 'ABILITY_TARGET') {
                const ab = findCardDef(interaction.cardId)?.activatedAbility;
                const isFriendly =
                  ab?.targetRequirement === 'FRIENDLY_MINION' ||
                  (ownerId === 'player' && Boolean(ab && isFriendlyBeneficialEffects(ab.effects)));
                targetIntent = isFriendly ? 'friendly' : 'hostile';
              }
            }

            const isDeclaredAttacker =
              gameState.combat?.attackers.includes(minion.instanceId) ?? false;
            const isAssignedBlocker = isBlockerAssigned(
              gameState.combat,
              minion.instanceId,
            );

            const isAttackable =
              isPlayerRow &&
              interaction.mode === 'IDLE' &&
              isAttackingStep &&
              !isAnimating &&
              !isDeclaredAttacker &&
              canAttackCreature(gameState, 'player', minion.instanceId).valid;

            const canUndeclareAttacker =
              isPlayerRow &&
              interaction.mode === 'IDLE' &&
              isAttackingStep &&
              !isAnimating &&
              isDeclaredAttacker;

            const isBlockable =
              isPlayerRow &&
              interaction.mode === 'IDLE' &&
              isBlockingStep &&
              !isAnimating &&
              !minion.tapped &&
              !isFrozen(minion.statuses) &&
              !isAssignedBlocker &&
              getValidBlockTargets(gameState, minion.instanceId).length > 0;

            let targetRejectionReason: string | null = null;
            if (!isTargetable && interaction.mode !== 'IDLE' && interaction.mode !== 'SLOT_PICK') {
              const targetRef: TargetRef = { kind: 'MINION', instanceId: minion.instanceId };
              if (interaction.mode === 'CARD_TARGET') {
                const targetCard = findCardDef(interaction.cardId);
                if (targetCard) {
                  targetRejectionReason = getTargetRejectionReason(
                    gameState,
                    'player',
                    targetCard,
                    targetRef,
                  );
                }
              } else if (interaction.mode === 'ABILITY_TARGET') {
                const ab = findCardDef(interaction.cardId)?.activatedAbility;
                if (ab) {
                  targetRejectionReason = getTargetRejectionReason(
                    gameState,
                    'player',
                    ab.targetRequirement,
                    targetRef,
                  );
                }
              } else if (interaction.mode === 'RESOURCE_TARGET') {
                const meta = getResourceMeta(interaction.color);
                targetRejectionReason = getTargetRejectionReason(
                  gameState,
                  'player',
                  meta.targetRequirement,
                  targetRef,
                );
              } else if (interaction.mode === 'BLOCK_TARGET') {
                if (ownerId === 'player') {
                  targetRejectionReason = t('ต้องเลือกตัวโจมตีฝ่ายศัตรูเพื่อบล็อก');
                } else if (!(gameState.combat?.attackers.includes(minion.instanceId))) {
                  targetRejectionReason = t('ไม่ได้สั่งโจมตีในรอบนี้');
                } else {
                  targetRejectionReason = t('ติด Flying (ต้องใช้ Flying หรือ Reach บล็อก)');
                }
              }
            } else if (
              interaction.mode === 'IDLE' &&
              isAttackingStep &&
              isPlayerRow &&
              !isAttackable &&
              !isDeclaredAttacker
            ) {
              targetRejectionReason =
                canAttackCreature(gameState, 'player', minion.instanceId).reason ?? null;
            } else if (
              interaction.mode === 'IDLE' &&
              isBlockingStep &&
              isPlayerRow &&
              !isBlockable &&
              !isAssignedBlocker
            ) {
              if (isFrozen(minion.statuses)) {
                targetRejectionReason = t('ถูกแช่แข็ง (Freeze) ไม่สามารถบล็อกได้');
              } else if (minion.tapped) {
                targetRejectionReason = t('ครีเชอร์เหนื่อยล้า ไม่สามารถบล็อกได้', 'Tapped creatures cannot block.');
              } else if (
                (gameState.combat?.attackers.length ?? 0) > 0 &&
                getValidBlockTargets(gameState, minion.instanceId).length === 0
              ) {
                targetRejectionReason = t('ไม่สามารถบล็อกตัวโจมตี Flying ได้');
              }
            }

            const isSelectedBlocker =
              interaction.mode === 'BLOCK_TARGET' &&
              interaction.blockerInstanceId === minion.instanceId;

            const indicators = damagedTargets.filter(
              (d) =>
                d.target.kind === 'MINION' && d.target.instanceId === minion.instanceId,
            );
            const isTakingDamage = indicators.some((d) => d.kind === 'damage');
            const isBuffed = buffedMinionIds.includes(minion.instanceId);

            return (
              <div
                key={`slot-${ownerId}-${idx}`}
                data-board-side={ownerId}
                data-slot-kind="CREATURE"
                data-slot-index={idx}
                onPointerEnter={(event) => {
                  if (event.pointerType !== 'mouse' || event.buttons !== 0) return;
                  const rect = event.currentTarget.getBoundingClientRect();
                  setHoveredCard({
                    cardId: minion.cardId,
                    instanceId: minion.instanceId,
                    previewSide: rect.left + rect.width / 2 < window.innerWidth / 2 ? 'right' : 'left',
                  });
                }}
                onPointerLeave={() => {
                  if (useGameStore.getState().hoveredCard?.instanceId === minion.instanceId) {
                    setHoveredCard(null);
                  }
                }}
                style={slotStyle}
                className={
                  slotStyle
                    ? `${slotPadBase} border border-transparent bg-transparent`
                    : `${slotPadBase} ${!isDragHoveredEmpty && !showAuraShimmer ? 'tavern-slot-engraved' : ''} border ${
                        showAuraShimmer
                          ? 'border-amber-300/65 bg-amber-950/15 adjacent-aura-shimmer'
                          : isFlank
                          ? 'border-amber-500/25 bg-black/20'
                          : isCenter
                          ? 'border-cyan-400/25 bg-black/20'
                          : 'border-white/10 bg-black/15'
                      }`
                }
              >
                {cardDef.diveOptions?.length?<DiveSlotButton state={gameState} minion={minion}/>:null}
                {isSlotPickable&&<button
                  type="button"
                  aria-label={t(`สลับกับช่อง ${idx+1}`,`Swap with slot ${idx+1}`)}
                  onClick={(e)=>{e.stopPropagation();commitSlotPlacement(idx);}}
                  className="absolute inset-0 z-30 flex items-end justify-center rounded-xl border-2 border-cyan-300 bg-cyan-950/20 pb-1 text-xs text-cyan-100"
                ><span className="rounded bg-black/80 px-1">{t('สลับ','Swap')}</span></button>}
                <PlacementLanding
                  key={minion.instanceId}
                  animate={landingId === minion.instanceId}
                  fillContainer={Boolean(slotStyle) || isMobile}
                  fitToSlot={isMobile && !slotStyle}
                >
                  <AnimatePresence initial={false}>
                    <BoardMinionToken
                      key={minion.instanceId}
                      minion={minion}
                      gameState={gameState}
                      render3DOverlay={Boolean(slotStyle)}
                      fitMobileSlot={isMobile}
                      fxQuality={fxQuality}
                      effectiveAttack={effective.attack}
                      effectiveHealth={effective.health}
                      effectiveKeywords={effective.keywords}
                      canActivateAbility={minionCanActivate}
                      onActivateAbility={(origin) => {
                        if (ability) {
                          activateAbility('MINION', minion.instanceId, ability.id, origin);
                        }
                      }}
                      isFlank={isFlank}
                      isCenter={isCenter}
                      isPlayerMinion={isPlayerRow}
                      isAttackable={isAttackable}
                      canUndeclareAttacker={canUndeclareAttacker}
                      isBlockable={isBlockable}
                      isDeclaredAttacker={isDeclaredAttacker}
                      isAssignedBlocker={isAssignedBlocker}
                      isTargetable={isTargetable}
                      targetIntent={targetIntent}
                      targetRejectionReason={targetRejectionReason}
                      isSelectedAttacker={isSelectedBlocker}
                      isAttacking={attackingMinionId === minion.instanceId}
                      attackTargetRef={
                        attackingMinionId === minion.instanceId ? attackTargetRef : null
                      }
                      isTakingDamage={isTakingDamage}
                      isBuffed={isBuffed}
                      floatingIndicators={indicators}
                      onClick={(e) => handleMinionClick(e, minion, ownerId)}
                      onPointerDown={(e) => handleMinionPointerDown(e, minion, ownerId)}
                    />
                  </AnimatePresence>
                </PlacementLanding>
                {touchFirst && !isTargetable && !isAttackable && !isBlockable && interaction.mode === 'IDLE' && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setInspectedCard({
                        source: 'BOARD',
                        instanceId: minion.instanceId,
                        cardId: minion.cardId,
                        ownerId,
                      });
                    }}
                    aria-label={t(`ดูรายละเอียด ${cardDef.name}`, `Inspect ${cardDef.nameEn}`)}
                    className="absolute -top-1.5 -left-1.5 z-30 w-6 h-6 rounded-full bg-stone-950/95 border border-amber-300/80 text-amber-200 flex items-center justify-center shadow-md active:scale-95"
                  >
                    <Eye className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          }

          if (isPlacedHere && placedPreviewCardId && placedPreviewId) {
            return (
              <div
                key={`slot-${ownerId}-${idx}`}
                data-board-side={ownerId}
                data-slot-kind="CREATURE"
                data-slot-index={idx}
                style={slotStyle}
                className={
                  slotStyle
                    ? `${slotPadBase} border border-transparent bg-transparent`
                    : `${slotPadBase} border border-emerald-400/65 bg-emerald-950/20`
                }
              >
                <div className={isMobile ? "w-full h-full mobile-board-card-frame" : "relative"}>
                  <AnimatePresence initial={false}>
                    {renderPreviewMinion(placedPreviewCardId, placedPreviewId, isMobile)}
                  </AnimatePresence>
                </div>
              </div>
            );
          }

          if (isSlotPickable) {
            return (
              <button
                key={`slot-${ownerId}-${idx}`}
                type="button"
                data-board-side={ownerId}
                data-slot-kind="CREATURE"
                data-slot-index={idx}
                style={slotStyle}
                onClick={(e) => {
                  e.stopPropagation();
                  commitSlotPlacement(idx);
                }}
                aria-label={t(`วางครีเจอร์ลงช่องที่ ${idx + 1}${
                  isFlank ? ' (Flank)' : isCenter ? ' (Center)' : ''
                }`, `Play creature in slot ${idx + 1}${isFlank ? ' (Flank)' : isCenter ? ' (Center)' : ''}`)}
                className={
                  slotStyle
                    ? `${slotPadBase} cursor-pointer flex-col gap-1 border border-transparent bg-transparent`
                    : `${slotPadBase} tavern-placement-available border-2 border-dashed border-emerald-300 bg-emerald-950/45 cursor-pointer flex-col gap-1 ${
                        showAuraShimmer ? 'adjacent-aura-shimmer' : ''
                      }`
                }
              >
                {(isFlank || isCenter) && (
                  <span
                    className={`px-1.5 py-0 rounded-full text-[8px] font-display font-bold tracking-wider uppercase border ${
                      isCenter
                        ? 'bg-cyan-950/90 border-cyan-400/70 text-cyan-200'
                        : 'bg-amber-950/90 border-amber-400/70 text-amber-200'
                    }`}
                  >
                    {isCenter ? 'CENTER' : 'FLANK'}
                  </span>
                )}
                <Sparkles className="w-4 h-4 text-emerald-300" />
                <span className="text-[10px] font-bold text-emerald-100">{t("วางช่อง") + " "}{idx + 1}
                </span>
              </button>
            );
          }

          return (
            <div
              key={`slot-${ownerId}-${idx}`}
              data-board-side={ownerId}
              data-slot-kind="CREATURE"
              data-slot-index={idx}
              style={slotStyle}
              className={
                slotStyle
                  ? `${slotPadBase} border border-transparent bg-transparent`
                  : `${slotPadBase} ${!isDragHoveredEmpty && !showAuraShimmer ? 'tavern-slot-engraved' : ''} border ${
                      isDragHoveredEmpty
                        ? 'tavern-placement-available tavern-placement-over border-2 border-dashed border-emerald-300 bg-emerald-950/45'
                        : showAuraShimmer
                        ? 'border-amber-400/55 bg-amber-950/15 adjacent-aura-shimmer'
                        : isFlank
                        ? 'border-amber-500/20 bg-black/20'
                        : isCenter
                        ? 'border-cyan-400/20 bg-black/20'
                        : 'border-white/10 bg-black/15'
                    }`
              }
            >
              {/* Subtle Flank / Center Rune Badge */}
              {isCenterLocked ? (
                <span role="status" className="rounded border border-cyan-300/70 bg-sky-950/90 px-1 text-center text-[9px] font-bold text-cyan-100">
                  {isTitanLocked ? t('ไททันล็อกช่องนี้', 'TITAN LOCKED') : isCitadelLocked?t('ช่องถูกล็อกชั่วคราว','SLOT SEALED'):t('ช่องกลางปิดชั่วคราว', 'CENTER LOCKED')}
                </span>
              ) : isDragHoveredEmpty ? (
                <div className="flex flex-col items-center gap-0.5 pointer-events-none text-emerald-200">
                  <Sparkles className="w-4 h-4" />
                  <span className="text-[10px] font-bold">{t("ลงช่อง") + " "}{idx + 1}</span>
                </div>
              ) : isFlank ? (
                <div className={`flex flex-col items-center gap-0.5 pointer-events-none ${slotStyle ? 'opacity-60' : 'opacity-70'} text-amber-200/90`}>
                  <Shield className="w-3.5 h-3.5" />
                  <span className="text-[8px] font-display font-bold tracking-wider">FLANK</span>
                </div>
              ) : isCenter ? (
                <div className={`flex flex-col items-center gap-0.5 pointer-events-none ${slotStyle ? 'opacity-60' : 'opacity-75'} text-cyan-200/90`}>
                  <Compass className="w-3.5 h-3.5" />
                  <span className="text-[8px] font-display font-bold tracking-wider">CENTER</span>
                </div>
              ) : (
                <span className={`text-[9px] font-display font-semibold pointer-events-none ${slotStyle ? 'text-stone-200/25' : 'text-stone-200/40'}`}>
                  {idx + 1}
                </span>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  if (is3DProjected && projectedAnchors) {
    const { boardRect, aiRowRect, playerRowRect, creatures } = projectedAnchors;
    const dividerY = (aiRowRect.top + aiRowRect.height + playerRowRect.top) / 2;

    return (
      <div className="pointer-events-none absolute inset-0 z-10">
        {solarWallActive(gameState)&&<SolarWallPresence style={{left:boardRect.cx,top:dividerY,width:Math.min(aiRowRect.width,playerRowRect.width)*.96,zIndex:1}}/>}
        {/* AoE Shockwave & Atmosphere inside 3D Board Bounds */}
        <div
          style={{
            left: boardRect.left,
            top: boardRect.top,
            width: boardRect.width,
            height: boardRect.height,
          }}
          className="pointer-events-none absolute overflow-hidden rounded-2xl"
        >
          <AnimatePresence>
            {aoePulseSide && (
              <motion.div
                key={aoePulseSide}
                initial={{ opacity: 0.7, scale: 0.6 }}
                animate={{ opacity: 0, scale: 1.35 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.45 }}
                className="pointer-events-none absolute inset-0 rounded-3xl"
                style={{
                  background:
                    aoePulseSide === 'ai'
                      ? 'radial-gradient(circle at 50% 28%, rgba(249, 115, 22, 0.42), rgba(220, 38, 38, 0.2) 55%, transparent 80%)'
                      : 'linear-gradient(180deg, rgba(249, 115, 22, 0.35), rgba(245, 158, 11, 0.15), rgba(220, 38, 38, 0.3))',
                }}
              />
            )}
          </AnimatePresence>
          <AtmosphereFx quality={fxQuality} />
        </div>

        {/* AI 7-Slot Creature Overlay */}
        <div
          style={{
            left: aiRowRect.left,
            top: aiRowRect.top,
            width: aiRowRect.width,
            height: aiRowRect.height,
          }}
          className="pointer-events-none absolute"
        >
          {renderSlotLaneRow(gameState.players.ai.board, 'ai', aiRowRect, creatures.ai)}
        </div>

        {/* Targeting / Slot-Pick Hint Pill between rows */}
        {interaction.mode !== 'IDLE' && (
          <div
            style={{
              left: boardRect.cx,
              top: dividerY,
            }}
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 z-30"
          >
            <span className="px-3.5 py-0.5 rounded-full bg-sky-950/95 border border-sky-400 text-sky-100 text-[11px] font-bold shadow-lg whitespace-nowrap">
              {interaction.mode === 'BLOCK_TARGET'
                ? t("คลิกครีเจอร์ศัตรูที่ต้องการบล็อก (คลิกขวา หรือกด Esc เพื่อยกเลิก)")
                : interaction.mode === 'SLOT_PICK'
                ? (interaction.moveDestinationOwner
                  ? t("เลือกช่องว่างติดกันที่ไฮไลต์เพื่อย้ายครีเจอร์ (กด Esc เพื่อยกเลิก)", "Choose a highlighted adjacent slot. Press Esc to cancel.")
                  : interaction.blockedSlot !== undefined
                  ? t(`ช่อง ${interaction.blockedSlot + 1} ไม่ว่างหรือถูกล็อก เลือกช่องที่ไฮไลต์`, `Slot ${interaction.blockedSlot + 1} is occupied or locked. Choose a highlighted slot.`)
                  : t("เลือกช่องสนาม 1–7 ที่ไฮไลต์เพื่อวางครีเจอร์ (คลิกขวา หรือกด Esc เพื่อยกเลิก)"))
                : interaction.mode === 'RESOURCE_TARGET'
                ? t(`เลือกเป้าหมายสำหรับ ${getResourceMeta(interaction.color).name} (คลิกขวา หรือกด Esc เพื่อยกเลิก)`, `Choose a target for ${getResourceMeta(interaction.color).nameEn}. Right-click or press Esc to cancel.`)
                : t("เลือกเป้าหมายที่ไฮไลต์ (คลิกขวา หรือกด Esc เพื่อยกเลิก)")}
            </span>
          </div>
        )}

        {/* Player 7-Slot Creature Drop-Zone Overlay */}
        <div
          data-drop-zone="player-board"
          style={{
            left: playerRowRect.left,
            top: playerRowRect.top,
            width: playerRowRect.width,
            height: playerRowRect.height,
          }}
          className="pointer-events-none absolute"
        >
          {renderSlotLaneRow(
            gameState.players.player.board,
            'player',
            playerRowRect,
            creatures.player,
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative isolate flex-1 flex flex-col justify-center w-full max-w-5xl mx-auto ${
        isCompactLandscape ? 'gap-0.5 px-1 py-0' : 'gap-1.5 px-2 py-1'
      }`}
    >
      {/* AoE Shockwave Overlay (overflow-hidden kept strictly inside this pointer-events-none wrapper) */}
      <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden rounded-3xl">
        <AnimatePresence>
          {aoePulseSide && (
            <motion.div
              key={aoePulseSide}
              initial={{ opacity: 0.7, scale: 0.6 }}
              animate={{ opacity: 0, scale: 1.35 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.45 }}
              className="pointer-events-none absolute inset-0 rounded-3xl"
              style={{
                background:
                  aoePulseSide === 'ai'
                    ? 'radial-gradient(circle at 50% 28%, rgba(249, 115, 22, 0.42), rgba(220, 38, 38, 0.2) 55%, transparent 80%)'
                    : 'linear-gradient(180deg, rgba(249, 115, 22, 0.35), rgba(245, 158, 11, 0.15), rgba(220, 38, 38, 0.3))',
              }}
            />
          )}
        </AnimatePresence>
      </div>

      <AtmosphereFx quality={fxQuality} />

      {/* AI 7-Slot Creature Row */}
      <div className="relative rounded-2xl bg-black/15 border border-amber-500/15">
        {renderSlotLaneRow(gameState.players.ai.board, 'ai')}
      </div>

      {/* Keep the engraved divider and targeting hint out of the slot hit areas. */}
      <div className="relative flex items-center justify-center my-0.5 min-h-px">
        {solarWallActive(gameState)&&<SolarWallPresence style={{left:'50%',top:'50%',width:'100%',zIndex:1}}/>}
        <img
          data-arena-divider="flat"
          aria-hidden="true"
          alt=""
          src={arenaDividerUrl}
          className="pointer-events-none absolute w-full h-4 object-fill opacity-85"
        />

        {interaction.mode !== 'IDLE' && (
          <span className="phone-target-hint pointer-events-none relative z-10 px-3.5 py-0.5 rounded-full bg-sky-950/95 border border-sky-400 text-sky-100 text-[11px] font-bold shadow-lg whitespace-nowrap">
            {interaction.mode === 'BLOCK_TARGET'
              ? t("คลิกครีเจอร์ศัตรูที่ต้องการบล็อก (คลิกขวา หรือกด Esc เพื่อยกเลิก)")
              : interaction.mode === 'SLOT_PICK'
              ? (interaction.moveDestinationOwner
                  ? t("เลือกช่องว่างติดกันที่ไฮไลต์เพื่อย้ายครีเจอร์ (กด Esc เพื่อยกเลิก)", "Choose a highlighted adjacent slot. Press Esc to cancel.")
                  : interaction.blockedSlot !== undefined
                  ? t(`ช่อง ${interaction.blockedSlot + 1} ไม่ว่างหรือถูกล็อก เลือกช่องที่ไฮไลต์`, `Slot ${interaction.blockedSlot + 1} is occupied or locked. Choose a highlighted slot.`)
                  : t("เลือกช่องสนาม 1–7 ที่ไฮไลต์เพื่อวางครีเจอร์ (คลิกขวา หรือกด Esc เพื่อยกเลิก)"))
              : interaction.mode === 'RESOURCE_TARGET'
              ? t(`เลือกเป้าหมายสำหรับ ${getResourceMeta(interaction.color).name} (คลิกขวา หรือกด Esc เพื่อยกเลิก)`, `Choose a target for ${getResourceMeta(interaction.color).nameEn}. Right-click or press Esc to cancel.`)
              : t("เลือกเป้าหมายที่ไฮไลต์ (คลิกขวา หรือกด Esc เพื่อยกเลิก)")}
          </span>
        )}
      </div>

      {/* Player 7-Slot Creature Row (Drop Zone) */}
      <div
        data-drop-zone="player-board"
        className={`relative rounded-2xl border transition-colors duration-150 ${
          isDraggingCard
            ? 'bg-emerald-900/25 border-emerald-400/80 shadow-[inset_0_0_24px_rgba(46,168,107,0.3)]'
            : pickSide === 'player'
            ? 'bg-emerald-950/20 border-emerald-400/60'
            : 'bg-black/15 border-amber-500/15'
        }`}
      >
        {renderSlotLaneRow(gameState.players.player.board, 'player')}
      </div>
    </div>
  );
};

export const Battlefield = React.memo(BattlefieldInner, areBattlefieldPropsEqual);
