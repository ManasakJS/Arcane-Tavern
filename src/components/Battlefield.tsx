import React, { useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import type {
  CombatState,
  GameState,
  MinionInstance,
  PlayerId,
  TargetRef,
  TurnStep,
} from '@/engine/types';
import {
  canAttackCreature,
  getCardDef,
  getValidBlockTargets,
} from '@/engine/index';
import { resolveCardVfxElement, vfxBus } from '@/vfx';
import { useGameStore } from '@/store/useGameStore';
import { BoardMinionToken } from './CardView';
import { CardArtSvg } from './CardArtSvg';

interface BattlefieldProps {
  gameState: GameState;
  isDraggingCard: boolean;
  dragInsertIndex?: number | null;
}

const PHASE_STEPS: Array<{ step: TurnStep; label: string }> = [
  { step: 'MAIN_1', label: 'Main 1' },
  { step: 'DECLARE_ATTACKERS', label: 'ประกาศบุก' },
  { step: 'DECLARE_BLOCKERS', label: 'ประกาศบล็อก' },
  { step: 'COMBAT_TRICKS', label: 'Instant' },
  { step: 'MAIN_2', label: 'Main 2' },
];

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

function getPriorityOwner(state: GameState): PlayerId {
  if (state.turnStep === 'DECLARE_BLOCKERS' && state.combat) {
    return state.combat.defendingPlayer;
  }
  if (state.turnStep === 'COMBAT_TRICKS' && state.combat) {
    return state.combat.priorityPlayer;
  }
  return state.activePlayer;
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

export const Battlefield: React.FC<BattlefieldProps> = ({
  gameState,
  isDraggingCard,
  dragInsertIndex = null,
}) => {
  const isAnimating = useGameStore((s) => s.isAnimating);
  const interaction = useGameStore((s) => s.interaction);
  const attackingMinionId = useGameStore((s) => s.attackingMinionId);
  const attackTargetRef = useGameStore((s) => s.attackTargetRef);
  const damagedTargets = useGameStore((s) => s.damagedTargets);
  const buffedMinionIds = useGameStore((s) => s.buffedMinionIds);
  const aoePulseSide = useGameStore((s) => s.aoePulseSide);
  const toggleAttacker = useGameStore((s) => s.toggleAttacker);
  const selectBlocker = useGameStore((s) => s.selectBlocker);
  const assignBlocker = useGameStore((s) => s.assignBlocker);
  const commitTarget = useGameStore((s) => s.commitTarget);
  const cancelInteraction = useGameStore((s) => s.cancelInteraction);
  const setHoveredCard = useGameStore((s) => s.setHoveredCard);
  const setPointerPos = useGameStore((s) => s.setPointerPos);
  const setInteractionOrigin = useGameStore((s) => s.setInteractionOrigin);

  const isPlaying = gameState.phase === 'PLAYING';
  const isAttackingStep =
    isPlaying &&
    gameState.activePlayer === 'player' &&
    gameState.turnStep === 'DECLARE_ATTACKERS';
  const isBlockingStep =
    isPlaying &&
    gameState.turnStep === 'DECLARE_BLOCKERS' &&
    gameState.combat?.defendingPlayer === 'player';

  const validTargets = interaction.mode !== 'IDLE' ? interaction.validTargets : [];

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
      ? interaction.pendingBoardIndex ?? gameState.players.player.board.length
      : null;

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

    if (ownerId !== 'player' || isAnimating) return;

    if (isAttackingStep) {
      if (canAttackCreature(gameState, 'player', minion.instanceId).valid) {
        toggleAttacker(minion.instanceId);
      }
      return;
    }

    if (isBlockingStep) {
      if (isBlockerAssigned(gameState.combat, minion.instanceId)) {
        assignBlocker(minion.instanceId, null);
        return;
      }
      if (!minion.tapped && getValidBlockTargets(gameState, minion.instanceId).length > 0) {
        const rect = e.currentTarget.getBoundingClientRect();
        selectBlocker(minion.instanceId, {
          x: rect.left + rect.width / 2,
          y: rect.top + rect.height / 2,
        });
      }
    }
  };

  const renderDropSlot = () => (
    <motion.div
      key="board-drop-slot"
      layout
      initial={{ scale: 0.7, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      exit={{ scale: 0.7, opacity: 0 }}
      transition={{ duration: 0.12 }}
      className="w-14 h-24 rounded-2xl border-2 border-dashed border-emerald-300 bg-emerald-500/15 shadow-[0_0_16px_rgba(52,211,153,0.45)] flex items-center justify-center flex-shrink-0 pointer-events-none"
    >
      <span className="text-[10px] font-bold text-emerald-200">ลงตรงนี้</span>
    </motion.div>
  );

  const renderPreviewMinion = (cardId: string, instanceId: string) => {
    const card = getCardDef(cardId);
    return (
      <motion.div
        key={`preview-${instanceId}`}
        ref={previewTokenRef}
        layout
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1.06, opacity: 1 }}
        exit={{ scale: 0.5, opacity: 0 }}
        className="relative w-[86px] h-[108px] sm:w-[94px] sm:h-[116px] flex flex-col items-center justify-center flex-shrink-0 pointer-events-none"
      >
        <div className="relative w-[78px] h-[98px] sm:w-[84px] sm:h-[104px] rounded-[50%] overflow-hidden border-[3px] border-emerald-400 ring-4 ring-tavern-gold-bright/70 shadow-[0_0_24px_rgba(52,211,153,0.85)]">
          <CardArtSvg art={card.art} className="w-full h-full" />
          <div className="absolute inset-x-0 bottom-3 bg-black/80 px-1 py-0.5 text-center border-t border-emerald-400/60">
            <span className="block text-[9px] font-bold text-emerald-200 truncate">
              เลือกเป้า...
            </span>
          </div>
        </div>
        <div className="absolute bottom-0 right-0 z-20 rounded-lg border-2 border-tavern-gold-bright px-2 py-0.5 font-display font-extrabold text-xs bg-stone-900 text-amber-100 shadow">
          {card.attack ?? 0}/{card.health ?? 0}
        </div>
      </motion.div>
    );
  };

  const renderMinionRow = (minions: MinionInstance[], ownerId: PlayerId) => {
    const isPlayerRow = ownerId === 'player';
    const showInsertSlot =
      isPlayerRow && dragInsertIndex !== null && dragInsertIndex !== undefined;
    const showPlacedPreview =
      isPlayerRow && placedPreviewId !== null && placedPreviewCardId !== null;
    const clampedPreviewIdx = showPlacedPreview
      ? Math.max(0, Math.min(minions.length, placedPreviewIdx ?? minions.length))
      : -1;

    const items: React.ReactNode[] = [];
    minions.forEach((minion, idx) => {
      if (showInsertSlot && dragInsertIndex === idx) {
        items.push(renderDropSlot());
      }
      if (showPlacedPreview && clampedPreviewIdx === idx) {
        items.push(renderPreviewMinion(placedPreviewCardId, placedPreviewId));
      }

      const isTargetable =
        interaction.mode !== 'IDLE' && isTargetInList(validTargets, minion.instanceId);
      const isDeclaredAttacker =
        gameState.combat?.attackers.includes(minion.instanceId) ?? false;
      const isAssignedBlocker = isBlockerAssigned(gameState.combat, minion.instanceId);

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
        !isAssignedBlocker &&
        getValidBlockTargets(gameState, minion.instanceId).length > 0;

      const isSelectedBlocker =
        interaction.mode === 'BLOCK_TARGET' &&
        interaction.blockerInstanceId === minion.instanceId;

      const indicators = damagedTargets.filter(
        (d) => d.target.kind === 'MINION' && d.target.instanceId === minion.instanceId,
      );
      const isTakingDamage = indicators.some((d) => d.kind === 'damage');
      const isBuffed = buffedMinionIds.includes(minion.instanceId);

      items.push(
        <BoardMinionToken
          key={minion.instanceId}
          minion={minion}
          isPlayerMinion={isPlayerRow}
          isAttackable={isAttackable}
          canUndeclareAttacker={canUndeclareAttacker}
          isBlockable={isBlockable}
          isDeclaredAttacker={isDeclaredAttacker}
          isAssignedBlocker={isAssignedBlocker}
          isTargetable={isTargetable}
          isSelectedAttacker={isSelectedBlocker}
          isAttacking={attackingMinionId === minion.instanceId}
          attackTargetRef={attackingMinionId === minion.instanceId ? attackTargetRef : null}
          isTakingDamage={isTakingDamage}
          isBuffed={isBuffed}
          floatingIndicators={indicators}
          onClick={(e) => handleMinionClick(e, minion, ownerId)}
          onPointerDown={(e) => handleMinionPointerDown(e, minion, ownerId)}
          onHoverChange={(hovering) => {
            if (hovering) {
              setHoveredCard({
                cardId: minion.cardId,
                instanceId: minion.instanceId,
                attack: minion.attack,
                health: minion.health,
                maxHealth: minion.maxHealth,
              });
            } else {
              setHoveredCard(null);
            }
          }}
        />,
      );
    });

    if (showInsertSlot && dragInsertIndex >= minions.length) {
      items.push(renderDropSlot());
    }
    if (showPlacedPreview && clampedPreviewIdx >= minions.length) {
      items.push(renderPreviewMinion(placedPreviewCardId, placedPreviewId));
    }

    return (
      <div
        data-board-side={ownerId}
        className="flex items-center justify-center gap-2 sm:gap-3 min-h-[106px] px-3"
      >
        <AnimatePresence initial={false}>{items}</AnimatePresence>

        {minions.length === 0 && !showInsertSlot && !showPlacedPreview && (
          <div className="text-xs text-tavern-parchment/30 italic tracking-wide pointer-events-none">
            {isPlayerRow
              ? isDraggingCard
                ? 'วางการ์ดที่นี่เพื่อลงสนาม'
                : 'สนามฝั่งคุณว่าง (ลงครีเจอร์สูงสุด 7 ตัว)'
              : 'สนามคู่ต่อสู้ว่าง'}
          </div>
        )}
      </div>
    );
  };

  const priorityOwner = getPriorityOwner(gameState);

  return (
    <div className="relative flex-1 flex flex-col justify-center gap-1.5 mx-auto w-full max-w-5xl px-4 py-1.5 rounded-3xl tavern-felt-board border-2 border-tavern-gold/40">
      {/* AoE Shockwave Overlay */}
      <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden rounded-3xl">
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

      {/* AI Creature Row */}
      <div className="relative rounded-2xl bg-black/15 border border-tavern-gold/15 py-0.5">
        {renderMinionRow(gameState.players.ai.board, 'ai')}
      </div>

      {/* Tavern Center Divider: 5-Step MTG Phase Stepper OR Targeting Hint */}
      <div className="relative flex items-center justify-center my-0.5">
        <div className="h-[1px] w-full bg-gradient-to-r from-transparent via-tavern-gold/45 to-transparent" />
        {interaction.mode !== 'IDLE' ? (
          <span className="pointer-events-none absolute px-3.5 py-0.5 rounded-full bg-sky-950/95 border border-sky-400 text-sky-100 text-[11px] font-bold shadow-lg whitespace-nowrap">
            {interaction.mode === 'BLOCK_TARGET'
              ? 'คลิกครีเจอร์ศัตรูที่ต้องการบล็อก (คลิกขวา หรือกด Esc เพื่อยกเลิก)'
              : 'เลือกเป้าหมายที่ไฮไลต์สีแดง (คลิกขวา หรือกด Esc เพื่อยกเลิก)'}
          </span>
        ) : (
          <div className="pointer-events-none absolute flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-tavern-wood/95 border border-tavern-gold/50 shadow-md">
            {PHASE_STEPS.map((item, idx) => {
              const active = gameState.turnStep === item.step;
              return (
                <React.Fragment key={item.step}>
                  {idx > 0 && <span className="text-[9px] text-tavern-gold/40">→</span>}
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold transition-colors ${
                      active
                        ? 'bg-tavern-gold text-tavern-ink shadow-sm'
                        : 'text-tavern-parchment/55'
                    }`}
                  >
                    {item.label}
                  </span>
                </React.Fragment>
              );
            })}
            <span className="ml-1 pl-1.5 border-l border-tavern-gold/30 text-[10px] font-bold">
              สิทธิ์:{' '}
              <span className={priorityOwner === 'player' ? 'text-emerald-300' : 'text-rose-300'}>
                {priorityOwner === 'player' ? 'คุณ' : 'AI'}
              </span>
            </span>
          </div>
        )}
      </div>

      {/* Player Creature Row (Drop Zone) */}
      <div
        data-drop-zone="player-board"
        className={`relative rounded-2xl border py-0.5 transition-colors duration-150 ${
          isDraggingCard
            ? 'bg-emerald-900/25 border-emerald-400/80 shadow-[inset_0_0_24px_rgba(46,168,107,0.3)]'
            : 'bg-black/15 border-tavern-gold/15'
        }`}
      >
        {renderMinionRow(gameState.players.player.board, 'player')}
      </div>
    </div>
  );
};
