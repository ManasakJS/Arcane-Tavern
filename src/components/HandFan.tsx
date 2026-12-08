import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import type { CardInstance, GameState, TargetRef } from '@/engine/types';
import { canPlayCard, getCardDef, getValidTargetsForCard } from '@/engine/index';
import { resolveCardVfxElement, vfxBus, type VfxElement } from '@/vfx';
import { useGameStore } from '@/store/useGameStore';
import { CardView } from './CardView';
import type { DragArrowOverride } from './TargetingArrow';

interface DragState {
  instanceId: string;
  cardId: string;
  isCreature: boolean;
  isRelic: boolean;
  isTargetedSpell: boolean;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  lastTime: number;
  lastTrailAt: number;
  x: number;
  y: number;
  tiltDeg: number;
  isDragging: boolean;
  showSpellArrow: boolean;
  insertIndex: number | null;
  origin: { x: number; y: number };
}

export interface HandDragStatus {
  isDragging: boolean;
  insertIndex: number | null;
  spellArrow: DragArrowOverride | null;
}

export interface HandFanProps {
  hand: CardInstance[];
  gameState: GameState;
  onDragStatusChange?: (status: HandDragStatus) => void;
}

function isTargetMatch(validTargets: TargetRef[], candidate: TargetRef): boolean {
  return validTargets.some((t) => {
    if (t.kind !== candidate.kind) return false;
    return t.kind === 'HERO' && candidate.kind === 'HERO'
      ? t.playerId === candidate.playerId
      : t.kind === 'MINION' && candidate.kind === 'MINION'
      ? t.instanceId === candidate.instanceId
      : false;
  });
}

function parseSlotIndexAttr(el: Element | null | undefined): number | null {
  if (!el) return null;
  const raw = el.getAttribute('data-slot-index');
  if (raw === null) return null;
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed >= 0 && parsed <= 6 ? parsed : null;
}

function computeBoardSlotIndex(clientX: number, clientY: number): number | null {
  const dropZone = document.querySelector('[data-drop-zone="player-board"]');
  if (!dropZone) return null;

  // 1. Exact element hit test on [data-slot-index] inside player-board
  const elements = document.elementsFromPoint(clientX, clientY);
  for (const el of elements) {
    if (dropZone.contains(el)) {
      const direct = parseSlotIndexAttr(el);
      if (direct !== null) return direct;
      const closestSlot = el.closest('[data-slot-index]');
      if (closestSlot && dropZone.contains(closestSlot)) {
        const idx = parseSlotIndexAttr(closestSlot);
        if (idx !== null) return idx;
      }
    }
  }

  // 2. Fallback to nearest slot pad center if pointer is near player-board
  const zoneRect = dropZone.getBoundingClientRect();
  const isNearBoard =
    clientX >= zoneRect.left - 24 &&
    clientX <= zoneRect.right + 24 &&
    clientY >= zoneRect.top - 48 &&
    clientY <= zoneRect.bottom + 36;
  if (!isNearBoard) return null;

  const slotEls = Array.from(dropZone.querySelectorAll('[data-slot-index]'));
  if (slotEls.length > 0) {
    let bestIdx: number | null = null;
    let bestDist = Infinity;
    for (const slotEl of slotEls) {
      const idx = parseSlotIndexAttr(slotEl);
      if (idx === null) continue;
      const r = slotEl.getBoundingClientRect();
      const dist = Math.hypot(clientX - (r.left + r.width / 2), clientY - (r.top + r.height / 2));
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = idx;
      }
    }
    return bestIdx;
  }

  return 3;
}

function computeRelicSlotIndex(clientX: number, clientY: number): number | undefined {
  const relicZone = document.querySelector('[data-drop-zone="player-relics"]');
  if (!relicZone) return undefined;
  const elements = document.elementsFromPoint(clientX, clientY);
  for (const el of elements) {
    if (relicZone.contains(el)) {
      const slotEl = el.hasAttribute('data-slot-index')
        ? el
        : el.closest('[data-slot-index]');
      if (slotEl && relicZone.contains(slotEl)) {
        const raw = slotEl.getAttribute('data-slot-index');
        const idx = raw !== null ? Number(raw) : NaN;
        if (Number.isInteger(idx) && idx >= 0 && idx <= 2) {
          return idx;
        }
      }
    }
  }
  return undefined;
}

export const HandFan: React.FC<HandFanProps> = ({
  hand,
  gameState,
  onDragStatusChange,
}) => {
  const isAnimating = useGameStore((s) => s.isAnimating);
  const interaction = useGameStore((s) => s.interaction);
  const selectHandCard = useGameStore((s) => s.selectHandCard);
  const playCard = useGameStore((s) => s.playCard);
  const setHoveredCard = useGameStore((s) => s.setHoveredCard);
  const setPointerPos = useGameStore((s) => s.setPointerPos);

  const [dragState, setDragState] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const suppressClickRef = useRef(false);
  const onDragStatusChangeRef = useRef(onDragStatusChange);
  onDragStatusChangeRef.current = onDragStatusChange;

  useEffect(() => {
    dragRef.current = dragState;
  }, [dragState]);

  useEffect(() => {
    return () => {
      if (dragRef.current?.isDragging) {
        dragRef.current = null;
        onDragStatusChangeRef.current?.({
          isDragging: false,
          insertIndex: null,
          spellArrow: null,
        });
      }
    };
  }, []);

  useEffect(() => {
    if (!dragState) return;

    const handlePointerMove = (e: PointerEvent) => {
      const curr = dragRef.current;
      if (!curr) return;

      const now = performance.now();
      const dtFrames = Math.max(0.5, (now - curr.lastTime) / 16);
      const vx = (e.clientX - curr.lastX) / dtFrames;
      const vy = (e.clientY - curr.lastY) / dtFrames;
      const tiltDeg = Math.max(-22, Math.min(22, vx * 0.85));

      const dx = e.clientX - curr.startX;
      const dy = e.clientY - curr.startY;
      const dist = Math.hypot(dx, dy);
      const upward = curr.startY - e.clientY;

      setPointerPos({ x: e.clientX, y: e.clientY });

      const activeDrag = curr.isDragging || (dist >= 18 && upward >= 10);
      if (!activeDrag) return;

      if (!curr.isDragging) {
        setHoveredCard(null);
      }

      const showSpellArrow = curr.isTargetedSpell && upward >= 44;
      const insertIndex =
        curr.isCreature && !showSpellArrow
          ? computeBoardSlotIndex(e.clientX, e.clientY)
          : null;

      let lastTrailAt = curr.lastTrailAt;
      if (now - lastTrailAt >= 30) {
        const elem: VfxElement = resolveCardVfxElement(curr.cardId);
        vfxBus.emit({
          type: 'DRAG_TRAIL',
          at: { x: e.clientX, y: e.clientY },
          vx,
          vy,
          element: elem,
        });
        lastTrailAt = now;
      }

      const next: DragState = {
        ...curr,
        x: e.clientX,
        y: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        lastTime: now,
        lastTrailAt,
        tiltDeg,
        isDragging: true,
        showSpellArrow,
        insertIndex,
      };
      dragRef.current = next;
      setDragState(next);

      onDragStatusChange?.({
        isDragging: true,
        insertIndex,
        spellArrow: showSpellArrow
          ? {
              origin: curr.origin,
              target: { x: e.clientX, y: e.clientY },
              element: resolveCardVfxElement(curr.cardId),
            }
          : null,
      });
    };

    const handlePointerUp = (e: PointerEvent) => {
      const curr = dragRef.current;
      dragRef.current = null;
      setDragState(null);
      onDragStatusChange?.({ isDragging: false, insertIndex: null, spellArrow: null });

      if (!curr) return;

      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 0);

      const dist = Math.hypot(e.clientX - curr.startX, e.clientY - curr.startY);

      if (curr.isDragging) {
        const elements = document.elementsFromPoint(e.clientX, e.clientY);
        const validTargets = getValidTargetsForCard(gameState, 'player', curr.instanceId);
        let droppedTarget: TargetRef | undefined;

        for (const el of elements) {
          const kind = el.getAttribute('data-target-kind');
          const targetId = el.getAttribute('data-target-id');
          if (kind === 'HERO' && (targetId === 'player' || targetId === 'ai')) {
            const candidate: TargetRef = { kind: 'HERO', playerId: targetId };
            if (isTargetMatch(validTargets, candidate)) {
              droppedTarget = candidate;
              break;
            }
          } else if (kind === 'MINION' && targetId) {
            const candidate: TargetRef = { kind: 'MINION', instanceId: targetId };
            if (isTargetMatch(validTargets, candidate)) {
              droppedTarget = candidate;
              break;
            }
          }
        }

        if (curr.isTargetedSpell) {
          if (droppedTarget) {
            playCard(curr.instanceId, { target: droppedTarget });
          }
          return;
        }

        const finalSlotIndex = curr.isCreature
          ? computeBoardSlotIndex(e.clientX, e.clientY) ?? undefined
          : curr.isRelic
          ? computeRelicSlotIndex(e.clientX, e.clientY)
          : undefined;

        const overBoard = elements.some(
          (el) =>
            el.getAttribute('data-drop-zone') === 'player-board' ||
            el.getAttribute('data-drop-zone') === 'player-relics',
        );
        const aboveHandArea = curr.startY - e.clientY >= 56;

        if (droppedTarget) {
          playCard(curr.instanceId, {
            slotIndex: finalSlotIndex,
            target: droppedTarget,
          });
        } else if (overBoard || aboveHandArea || finalSlotIndex !== undefined) {
          playCard(curr.instanceId, { slotIndex: finalSlotIndex });
        }
        return;
      }

      if (dist < 8) {
        selectHandCard(curr.instanceId, curr.origin);
      }
    };

    const handlePointerCancel = () => {
      const curr = dragRef.current;
      dragRef.current = null;
      setDragState(null);
      if (curr?.isDragging) {
        onDragStatusChange?.({ isDragging: false, insertIndex: null, spellArrow: null });
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerCancel);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerCancel);
    };
  }, [dragState !== null, gameState, onDragStatusChange, playCard, selectHandCard, setHoveredCard, setPointerPos]);

  const placedPreviewId =
    interaction.mode === 'CARD_TARGET' && interaction.isPlacedPreview
      ? interaction.instanceId
      : null;
  const visibleHand = placedPreviewId
    ? hand.filter((c) => c.instanceId !== placedPreviewId)
    : hand;

  const count = visibleHand.length;
  const center = (count - 1) / 2;
  const maxOverlapMargin = count >= 8 ? -32 : count >= 6 ? -22 : -8;

  const hasPlayerPriority =
    gameState.phase === 'PLAYING' &&
    ((gameState.activePlayer === 'player' &&
      (gameState.turnStep === 'MAIN_1' || gameState.turnStep === 'MAIN_2')) ||
      (gameState.turnStep === 'COMBAT_TRICKS' &&
        gameState.combat?.priorityPlayer === 'player'));

  return (
    <div className="relative flex items-end justify-center h-[188px] pt-1 pb-4 w-full max-w-4xl mx-auto px-4 pointer-events-none">
      <div className="relative flex items-end justify-center pointer-events-auto">
        <AnimatePresence initial={false}>
          {visibleHand.map((cardInst, idx) => {
            const cardDef = getCardDef(cardInst.cardId);
            const check = !isAnimating
              ? canPlayCard(gameState, 'player', cardInst.instanceId)
              : { valid: false, requiresTarget: false };
            const isSelected =
              (interaction.mode === 'CARD_TARGET' || interaction.mode === 'SLOT_PICK') &&
              interaction.instanceId === cardInst.instanceId;
            const isBeingDragged =
              dragState?.isDragging && dragState.instanceId === cardInst.instanceId;

            const offset = idx - center;
            const rotateDeg = count <= 1 ? 0 : Math.max(-9, Math.min(9, offset * 1.8));
            const arcY = Math.pow(Math.abs(offset), 1.3) * 0.85 - 12;

            return (
              <motion.div
                key={cardInst.instanceId}
                layout
                initial={{ opacity: 0, y: 40, scale: 0.8 }}
                animate={{
                  opacity: isBeingDragged ? 0.25 : 1,
                  y: isSelected ? -26 : arcY,
                  rotate: isSelected ? 0 : rotateDeg,
                  scale: isSelected ? 1.08 : 1,
                }}
                exit={{ opacity: 0, y: -30, scale: 0.7, transition: { duration: 0.18 } }}
                whileHover={
                  !isBeingDragged
                    ? {
                        y: -30,
                        rotate: 0,
                        scale: 1.14,
                        zIndex: 40,
                        transition: { type: 'spring', stiffness: 420, damping: 26 },
                      }
                    : undefined
                }
                transition={{ type: 'spring', stiffness: 320, damping: 26 }}
                style={{
                  marginLeft: idx === 0 ? 0 : `${maxOverlapMargin}px`,
                  zIndex: isSelected ? 45 : idx + 1,
                }}
                className="relative origin-bottom"
                onMouseEnter={() => {
                  if (!dragState?.isDragging) {
                    setHoveredCard({ cardId: cardInst.cardId, instanceId: cardInst.instanceId });
                  }
                }}
                onMouseLeave={() => setHoveredCard(null)}
                onPointerDown={(e) => {
                  if (e.button !== 0 || !check.valid) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  const now = performance.now();
                  const isTargetedSpell =
                    cardDef.type !== 'CREATURE' && cardDef.targetRequirement !== 'NONE';
                  const next: DragState = {
                    instanceId: cardInst.instanceId,
                    cardId: cardInst.cardId,
                    isCreature: cardDef.type === 'CREATURE',
                    isRelic: cardDef.type === 'RELIC',
                    isTargetedSpell,
                    startX: e.clientX,
                    startY: e.clientY,
                    lastX: e.clientX,
                    lastY: e.clientY,
                    lastTime: now,
                    lastTrailAt: 0,
                    x: e.clientX,
                    y: e.clientY,
                    tiltDeg: 0,
                    isDragging: false,
                    showSpellArrow: false,
                    insertIndex: null,
                    origin: {
                      x: rect.left + rect.width / 2,
                      y: rect.top + rect.height / 2,
                    },
                  };
                  dragRef.current = next;
                  setDragState(next);
                }}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    if (suppressClickRef.current) {
                      suppressClickRef.current = false;
                      return;
                    }
                    if (e.detail !== 0 || !check.valid) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    selectHandCard(cardInst.instanceId, {
                      x: rect.left + rect.width / 2,
                      y: rect.top + rect.height / 2,
                    });
                  }}
                  aria-label={`${cardDef.name} (${cardDef.nameEn}) ค่าร่าย ${cardDef.cost}`}
                  className={`block text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-tavern-gold-bright rounded-xl ${
                    check.valid ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
                  }`}
                >
                  <CardView
                    card={cardDef}
                    size="sm"
                    playable={check.valid}
                    selected={isSelected}
                    dimmed={hasPlayerPriority && !check.valid}
                  />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>

      {dragState?.isDragging && !dragState.showSpellArrow && (
        <div
          className="fixed z-50 pointer-events-none -translate-x-1/2 -translate-y-1/2 opacity-95 drop-shadow-[0_18px_28px_rgba(0,0,0,0.85)] transition-transform duration-75"
          style={{
            left: dragState.x,
            top: dragState.y,
            transform: `translate(-50%, -50%) rotate(${dragState.tiltDeg.toFixed(1)}deg)`,
          }}
        >
          <CardView cardId={dragState.cardId} size="sm" playable />
        </div>
      )}

      {dragState?.isDragging && dragState.showSpellArrow && (
        <div
          className="fixed z-40 pointer-events-none -translate-x-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-sky-300/80 border border-white shadow-[0_0_14px_rgba(56,189,248,0.95)]"
          style={{ left: dragState.x, top: dragState.y }}
        />
      )}
    </div>
  );
};

export const OpponentHandBar: React.FC<{ count: number }> = ({ count }) => {
  return (
    <div className="flex items-center justify-center gap-0.5 h-8" aria-label={`การ์ดบนมือคู่ต่อสู้ ${count} ใบ`}>
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="w-7 h-10 -mx-1 rounded-md border border-tavern-gold/70 bg-gradient-to-br from-[#4f1b24] via-[#2c1218] to-[#190a0d] shadow-md flex items-center justify-center"
          style={{
            transform: `rotate(${(idx - (count - 1) / 2) * 2.2}deg)`,
          }}
        >
          <div className="w-4 h-6 rounded-sm border border-tavern-gold/40 bg-tavern-gold/10" />
        </div>
      ))}
    </div>
  );
};
