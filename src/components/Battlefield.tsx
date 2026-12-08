import React, { useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import type { GameState, MinionInstance, PlayerId, TargetRef } from '@/engine/types';
import { canMinionAttack, getCardDef } from '@/engine/index';
import { resolveCardVfxElement, vfxBus } from '@/vfx';
import { useGameStore } from '@/store/useGameStore';
import { BoardMinionToken } from './CardView';
import { CardArtSvg } from './CardArtSvg';

interface BattlefieldProps {
  gameState: GameState;
  isDraggingCard: boolean;
  dragInsertIndex?: number | null;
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

interface MinionDragState {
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
  const selectAttacker = useGameStore((s) => s.selectAttacker);
  const commitTarget = useGameStore((s) => s.commitTarget);
  const cancelInteraction = useGameStore((s) => s.cancelInteraction);
  const setHoveredCard = useGameStore((s) => s.setHoveredCard);
  const setPointerPos = useGameStore((s) => s.setPointerPos);
  const setInteractionOrigin = useGameStore((s) => s.setInteractionOrigin);

  const isPlayerTurn = gameState.phase === 'PLAYING' && gameState.activePlayer === 'player';
  const validTargets = interaction.mode !== 'IDLE' ? interaction.validTargets : [];

  const minionDragRef = useRef<MinionDragState | null>(null);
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
    if (e.button !== 0) return;
    if (ownerId !== 'player' || !isPlayerTurn || isAnimating) return;
    if (interaction.mode !== 'IDLE') return;
    if (!canMinionAttack(gameState, 'player', minion.instanceId).valid) return;

    e.stopPropagation();
    dragCleanupRef.current?.();

    const rect = e.currentTarget.getBoundingClientRect();
    const origin = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };

    minionDragRef.current = {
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
      const curr = minionDragRef.current;
      if (!curr) return;

      const dist = Math.hypot(ev.clientX - curr.startX, ev.clientY - curr.startY);
      if (!curr.isDragging && dist >= 10) {
        curr.isDragging = true;
        setHoveredCard(null);
        selectAttacker(curr.instanceId, curr.origin);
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
      const curr = minionDragRef.current;
      minionDragRef.current = null;
      cleanup();

      if (!curr || !curr.isDragging) return;

      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 0);

      const currentInteraction = useGameStore.getState().interaction;
      const targets =
        currentInteraction.mode === 'ATTACK_TARGET' ? currentInteraction.validTargets : [];
      const elements = document.elementsFromPoint(ev.clientX, ev.clientY);

      let matchedTarget: TargetRef | null = null;
      for (const el of elements) {
        const kind = el.getAttribute('data-target-kind');
        const targetId = el.getAttribute('data-target-id');
        if (kind === 'HERO' && (targetId === 'player' || targetId === 'ai')) {
          const candidate: TargetRef = { kind: 'HERO', playerId: targetId };
          if (isTargetRefInList(targets, candidate)) {
            matchedTarget = candidate;
            break;
          }
        } else if (kind === 'MINION' && targetId) {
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

    const cleanup = () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
      dragCleanupRef.current = null;
    };

    dragCleanupRef.current = cleanup;
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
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

    if (ownerId === 'player' && isPlayerTurn && !isAnimating) {
      const check = canMinionAttack(gameState, 'player', minion.instanceId);
      if (check.valid) {
        const rect = e.currentTarget.getBoundingClientRect();
        selectAttacker(minion.instanceId, {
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
        <div className="absolute bottom-0 left-0 z-20 w-7 h-7 rounded-full bg-gradient-to-br from-amber-500 to-amber-800 border-2 border-tavern-gold-bright flex items-center justify-center font-display font-extrabold text-xs text-white shadow">
          {card.attack ?? 0}
        </div>
        <div className="absolute bottom-0 right-0 z-20 w-7 h-7 rounded-full bg-gradient-to-br from-rose-600 to-red-900 border-2 border-tavern-gold-bright flex items-center justify-center font-display font-extrabold text-xs text-white shadow">
          {card.health ?? 0}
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
      const isAttackable =
        isPlayerRow &&
        interaction.mode === 'IDLE' &&
        isPlayerTurn &&
        !isAnimating &&
        canMinionAttack(gameState, 'player', minion.instanceId).valid;
      const isSelectedAttacker =
        interaction.mode === 'ATTACK_TARGET' &&
        interaction.attackerInstanceId === minion.instanceId;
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
          isTargetable={isTargetable}
          isSelectedAttacker={isSelectedAttacker}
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
                : 'สนามฝั่งคุณว่าง (ลงมินเนียนสูงสุด 7 ตัว)'
              : 'สนามคู่ต่อสู้ว่าง'}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="relative flex-1 flex flex-col justify-center gap-1.5 mx-auto w-full max-w-5xl px-4 py-1.5 rounded-3xl tavern-felt-board border-2 border-tavern-gold/40 overflow-hidden">
      {/* AoE Shockwave Overlay */}
      <AnimatePresence>
        {aoePulseSide && (
          <motion.div
            key={aoePulseSide}
            initial={{ opacity: 0.7, scale: 0.6 }}
            animate={{ opacity: 0, scale: 1.35 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.45 }}
            className="pointer-events-none absolute inset-0 z-30 rounded-3xl"
            style={{
              background:
                aoePulseSide === 'ai'
                  ? 'radial-gradient(circle at 50% 28%, rgba(249, 115, 22, 0.42), rgba(220, 38, 38, 0.2) 55%, transparent 80%)'
                  : 'linear-gradient(180deg, rgba(249, 115, 22, 0.35), rgba(245, 158, 11, 0.15), rgba(220, 38, 38, 0.3))',
            }}
          />
        )}
      </AnimatePresence>

      {/* AI Minion Row */}
      <div className="relative rounded-2xl bg-black/15 border border-tavern-gold/15 py-0.5">
        {renderMinionRow(gameState.players.ai.board, 'ai')}
      </div>

      {/* Tavern Center Divider / Targeting Hint */}
      <div className="relative flex items-center justify-center my-0.5">
        <div className="h-[1px] w-full bg-gradient-to-r from-transparent via-tavern-gold/45 to-transparent" />
        {interaction.mode !== 'IDLE' ? (
          <span className="pointer-events-none absolute px-3.5 py-0.5 rounded-full bg-sky-950/95 border border-sky-400 text-sky-100 text-[11px] font-bold shadow-lg whitespace-nowrap">
            เลือกเป้าหมายที่ไฮไลต์สีแดง (คลิกขวา หรือกด Esc เพื่อยกเลิก)
          </span>
        ) : (
          <span className="absolute px-3 py-0.5 rounded-full bg-tavern-wood border border-tavern-gold/40 text-[10px] font-display tracking-widest text-tavern-gold/85 uppercase">
            Arcane Tavern
          </span>
        )}
      </div>

      {/* Player Minion Row (Drop Zone) */}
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
