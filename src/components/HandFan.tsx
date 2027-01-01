import {tofuCreatureBonus} from '@/engine/tofuCampaignRules';
import { BurnEdge } from './BurnEdge';
import {TimeTravelerReadout,TimeFlowerResult} from './TimeWaveReadouts';
import {queenCreatureBonus} from '@/engine/midasQueen';
import { useLocale } from '../i18n/Locale';
import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { END_TURN_HAND_LIMIT, type CardInstance, type GameState, type TargetRef } from '@/engine/types';
import { getHandBurnSeconds } from '@/engine/handBurn';
import { canPlayCard, findCardDef, getValidTargetsForCard, withInstanceManaCost } from '@/engine/index';
import { useViewportMode } from '@/hooks/useViewportMode';
import { HIDDEN_CARD_ID } from '@/net/onlineClient';
import { resolveCardVfxElement, vfxBus, type VfxElement } from '@/vfx';
import { useGameStore } from '@/store/useGameStore';
import { sfx } from '@/audio/sfx';
import { CardView } from './CardView';
import type { DragArrowOverride } from './TargetingArrow';

const DRAG_DISTANCE = 18;

interface DragState {
  instanceId: string;
  cardId: string;
  canPlay: boolean;
  isCreature: boolean;
  isField: boolean;
  isAltar: boolean;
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

function isOverFieldZone(clientX: number, clientY: number): boolean {
  const fieldZone = document.querySelector('[data-drop-zone="player-field"]');
  if (!fieldZone) return false;
  const elements = document.elementsFromPoint(clientX, clientY);
  return elements.some((el) => fieldZone.contains(el));
}

export const HandFan: React.FC<HandFanProps> = ({
  hand,
  gameState,
  onDragStatusChange,
}) => {
  const { t } = useLocale();
  const isAnimating = useGameStore((s) => s.isAnimating);
  const interaction = useGameStore((s) => s.interaction);
  const inspectedCard = useGameStore((s) => s.inspectedCard);
  const selectHandCard = useGameStore((s) => s.selectHandCard);
  const playCard = useGameStore((s) => s.playCard);
  const startSlotPlacement = useGameStore((s) => s.startSlotPlacement);
  const setHoveredCard = useGameStore((s) => s.setHoveredCard);
  const setInspectedCard = useGameStore((s) => s.setInspectedCard);
  const setPointerPos = useGameStore((s) => s.setPointerPos);
  const viewport = useViewportMode();

  const [dragState, setDragState] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const suppressClickRef = useRef(false);
  const onDragStatusChangeRef = useRef(onDragStatusChange);
  onDragStatusChangeRef.current = onDragStatusChange;
  const inspectedCardRef = useRef(inspectedCard);
  inspectedCardRef.current = inspectedCard;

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
    // Listen before pointerdown so a fast release cannot beat the next render.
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

      const activeDrag = curr.canPlay && (curr.isDragging || (dist >= DRAG_DISTANCE && upward >= 10));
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
        spellArrow: activeDrag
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
      if (!curr) return;
      dragRef.current = null;
      setDragState(null);
      onDragStatusChange?.({ isDragging: false, insertIndex: null, spellArrow: null });

      const phoneTap = (viewport.isTouch || viewport.isMobile) && !curr.isDragging;
      // A phone tap is handled by the native button click. The window listener
      // may attach after an especially quick touch, so do not require it to inspect.
      if (phoneTap) return;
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

        const overAltar=curr.isAltar&&elements.some(el=>el.closest('[data-board-side="player"][data-slot-kind="ALTAR"]'));
        if (curr.isTargetedSpell) {
          if (droppedTarget) {
            playCard(curr.instanceId, { target: droppedTarget });
          } else if(overAltar){selectHandCard(curr.instanceId,curr.origin);}
          return;
        }

        const finalSlotIndex = curr.isCreature
          ? computeBoardSlotIndex(e.clientX, e.clientY) ?? undefined
          : undefined;

        if (finalSlotIndex !== undefined && !droppedTarget &&
            !canPlayCard(gameState, 'player', curr.instanceId, undefined, finalSlotIndex).valid) {
          startSlotPlacement(curr.instanceId, curr.origin, finalSlotIndex);
          return;
        }

        const overBoard =
          elements.some(
            (el) =>
              el.getAttribute('data-drop-zone') === 'player-board' ||
              el.getAttribute('data-drop-zone') === 'player-field',
          ) || (curr.isField && isOverFieldZone(e.clientX, e.clientY)) || overAltar;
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

      const isTouchOrMobile = viewport.isTouch || viewport.isMobile;
      const tapThreshold = isTouchOrMobile ? 12 : DRAG_DISTANCE;
      if (dist < tapThreshold) {
        if (isTouchOrMobile) {
          const currentInspected = inspectedCardRef.current;
          if (
            currentInspected?.source === 'HAND' &&
            currentInspected.instanceId === curr.instanceId &&
            curr.canPlay
          ) {
            setInspectedCard(null);
            selectHandCard(curr.instanceId, curr.origin);
          } else {
            setInspectedCard({
              source: 'HAND',
              instanceId: curr.instanceId,
              cardId: curr.cardId,
              ownerId: 'player',
            });
          }
        } else if (curr.canPlay) {
          selectHandCard(curr.instanceId, curr.origin);
        }
      }
    };

    const handlePointerCancel = () => {
      const curr = dragRef.current;
      if (!curr) return;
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
  }, [
    gameState,
    onDragStatusChange,
    playCard,
    startSlotPlacement,
    selectHandCard,
    setHoveredCard,
    setInspectedCard,
    setPointerPos,
    viewport.isTouch,
    viewport.isMobile,
  ]);

  const placedPreviewId =
    interaction.mode === 'CARD_TARGET' && interaction.isPlacedPreview
      ? interaction.instanceId
      : null;
  const visibleHand = placedPreviewId
    ? hand.filter((c) => c.instanceId !== placedPreviewId)
    : hand;

  const isTouchOrMobile = viewport.isTouch || viewport.isMobile;
  const isCompactLandscape = viewport.isCompactLandscape;
  const isCompactHand = viewport.isMobile || isCompactLandscape;
  const cardSize: 'xs' | 'sm' = isCompactHand ? 'xs' : 'sm';
  const count = visibleHand.length;
  const center = (count - 1) / 2;
  // Keep closely packed cards level so each card has an exposed tap strip.
  const flatHand = viewport.isMobile || isCompactLandscape || count >= 8;
  const baseOverlap = flatHand ? (viewport.isMobile ? 6 : -32) : count >= 6 ? -22 : -8;

  const hasPlayerPriority =
    gameState.phase === 'PLAYING' &&
    ((gameState.activePlayer === 'player' &&
      (gameState.turnStep === 'MAIN_1' || gameState.turnStep === 'MAIN_2')) ||
      (gameState.turnStep === 'COMBAT_TRICKS' &&
        gameState.combat?.priorityPlayer === 'player'));

  const handContainerClasses = viewport.isMobile
    ? 'relative w-full min-w-0 max-w-5xl mx-auto pointer-events-none'
    : isCompactLandscape
    ? 'relative flex items-end justify-center h-[116px] pt-0 pb-0.5 w-full max-w-4xl mx-auto pointer-events-none'
    : 'relative flex items-end justify-center h-[188px] pt-1 pb-4 w-full max-w-4xl mx-auto pointer-events-none';

  return (
    <div className={handContainerClasses} data-player-hand>
      <div
        className="phone-hand-track relative flex w-full min-w-0 items-end justify-center"
        data-hand-size={cardSize}
        style={{
          '--hand-other-count': Math.max(1, count - 1),
          '--hand-focus-layer': count + 3,
          '--hand-base-margin': `${baseOverlap}px`,
        } as React.CSSProperties}
      >
        <AnimatePresence initial={false}>
          {visibleHand.map((cardInst, idx) => {
            const isHiddenCard = cardInst.cardId === HIDDEN_CARD_ID;
            const burnSeconds = isHiddenCard ? undefined : getHandBurnSeconds(gameState, 'player', cardInst);
            const burnTurns = isHiddenCard || cardInst.gbrRedExpiryTurn === undefined
              ? undefined
              : Math.max(0, Math.ceil((cardInst.gbrRedExpiryTurn - gameState.turnNumber) / 2));
            // เผาไหม้มือ expires on the third owner turn. Never advance it on a wall clock.
            const exileBurn = cardInst.gbrRedExpiryExile ? burnTurns : undefined;
            const burnProgress = exileBurn !== undefined
              ? Math.max(0, Math.min(1, (4 - exileBurn) / 3))
              : burnSeconds === undefined ? undefined : 1 - burnSeconds / 90;
            const baseDef = isHiddenCard ? undefined : findCardDef(cardInst.cardId);
            const cardDef = baseDef ? withInstanceManaCost(baseDef, cardInst, gameState, 'player') : undefined;
            const queenBonus = queenCreatureBonus(gameState.players.player,baseDef);
            const tofuBonus=tofuCreatureBonus(gameState.players.player,baseDef);
            const check =
              !isAnimating && cardDef
                ? canPlayCard(gameState, 'player', cardInst.instanceId)
                : { valid: false, requiresTarget: false };
            const isSelected =
              (interaction.mode === 'CARD_TARGET' || interaction.mode === 'SLOT_PICK') &&
              interaction.instanceId === cardInst.instanceId;
            const isInspectedOnTouch =
              isTouchOrMobile &&
              inspectedCard?.source === 'HAND' &&
              inspectedCard.instanceId === cardInst.instanceId;
            const isBeingDragged =
              dragState?.isDragging && dragState.instanceId === cardInst.instanceId;

            const offset = idx - center;
            const rotateDeg = flatHand ? 0 : Math.max(-9, Math.min(9, offset * 1.8));
            const lifted = isSelected || isInspectedOnTouch;
            const targetY = flatHand
              ? lifted ? -16 : 0
              : lifted ? -26 : Math.pow(Math.abs(offset), 1.3) * 0.85 - 12;
            const targetScale = !viewport.isMobile && isCompactLandscape
              ? lifted ? 0.82 : 0.76
              : !flatHand && lifted ? 1.08 : 1;

            return (
              <motion.div
                key={cardInst.instanceId}
                layout
                initial={{ opacity: 0, y: 24, scale: 0.85 }}
                animate={{
                  opacity: isBeingDragged ? 0.25 : 1,
                  y: targetY,
                  rotate: isSelected || isInspectedOnTouch ? 0 : rotateDeg,
                  scale: targetScale,
                }}
                exit={{ opacity: 0, y: -24, scale: 0.7, transition: { duration: 0.18 } }}
                whileHover={
                  !isTouchOrMobile && !isBeingDragged
                    ? {
                        y: -30,
                        rotate: 0,
                        scale: 1.14,
                        zIndex: count + 1,
                        transition: { type: 'spring', stiffness: 420, damping: 26 },
                      }
                    : undefined
                }
                transition={{ type: 'spring', stiffness: 320, damping: 26 }}
                style={{ zIndex: lifted ? count + 2 : idx + 1 }}
                data-hand-card={cardInst.instanceId}
                className="relative origin-bottom shrink-0 touch-none select-none pointer-events-auto"
                onMouseEnter={() => {
                  if (!isTouchOrMobile && !dragState?.isDragging && cardDef) {
                    sfx.play('hover');
                    setHoveredCard({ cardId: cardInst.cardId, instanceId: cardInst.instanceId });
                  }
                }}
                onMouseLeave={() => {
                  if (!isTouchOrMobile) {
                    setHoveredCard(null);
                  }
                }}
                onPointerDown={(e) => {
                  if (e.button !== 0 || !cardDef) return;
                  if (!isTouchOrMobile && !check.valid) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  const now = performance.now();
                  const isTargetedSpell =
                    cardDef.type !== 'CREATURE' && cardDef.targetRequirement !== 'NONE';
                  const next: DragState = {
                    instanceId: cardInst.instanceId,
                    cardId: cardInst.cardId,
                    canPlay: check.valid,
                    isCreature: cardDef.type === 'CREATURE',
                    isField: cardDef.type === 'FIELD',
                    isAltar: cardDef.type === 'ALTAR',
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
                  style={ashStyle(burnProgress)}
                  data-ash={burnProgress !== undefined || undefined}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (suppressClickRef.current) {
                      suppressClickRef.current = false;
                      return;
                    }
                    if ((!isTouchOrMobile && e.detail !== 0) || !cardDef) return;
                    if (isTouchOrMobile) {
                      if (
                        inspectedCard?.source === 'HAND' &&
                        inspectedCard.instanceId === cardInst.instanceId &&
                        check.valid
                      ) {
                        const rect = e.currentTarget.getBoundingClientRect();
                        setInspectedCard(null);
                        selectHandCard(cardInst.instanceId, {
                          x: rect.left + rect.width / 2,
                          y: rect.top + rect.height / 2,
                        });
                      } else {
                        setInspectedCard({
                          source: 'HAND',
                          instanceId: cardInst.instanceId,
                          cardId: cardInst.cardId,
                          ownerId: 'player',
                        });
                      }
                      return;
                    }
                    if (!check.valid) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    selectHandCard(cardInst.instanceId, {
                      x: rect.left + rect.width / 2,
                      y: rect.top + rect.height / 2,
                    });
                  }}
                  aria-label={
                    cardDef
                      ? t(`${cardDef.name} (${cardDef.nameEn}) ค่าร่าย ${cardDef.cost}`, `${cardDef.nameEn}, cost ${cardDef.cost}`)
                      : t("การ์ดคว่ำหน้า")
                  }
                  className={`block touch-none text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-tavern-gold-bright rounded-xl ${
                    check.valid ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer sm:cursor-default'
                  }`}
                >
                  <CardView
                    card={cardDef}
                    infectionProgress={cardInst.infection??0}
                    attackOverride={queenBonus || tofuBonus.attack || cardInst.handAttackBonus !== undefined ? (cardDef?.attack ?? 0) + (cardInst.handAttackBonus ?? 0) + queenBonus+tofuBonus.attack : undefined}
                    healthOverride={queenBonus || tofuBonus.health || cardInst.handHealthBonus !== undefined || cardInst.handHealthPenalty !== undefined ? Math.max(0,(cardDef?.health ?? 0) + (cardInst.handHealthBonus ?? 0) + queenBonus+tofuBonus.health - (cardInst.handHealthPenalty ?? 0)) : undefined}
                    cardId={cardDef ? undefined : cardInst.cardId}
                    paintedFrame
                    size={cardSize}
                    className="phone-hand-card"
                    playable={check.valid}
                    selected={isSelected || isInspectedOnTouch}
                    dimmed={hasPlayerPriority && !check.valid}
                  />
                  {cardInst.timeReturnX!==undefined&&<span className="pointer-events-none absolute left-1 top-7 z-30"><TimeTravelerReadout amount={cardInst.timeReturnX} compact/></span>}
                  {cardInst.timeFlower&&<span className="pointer-events-none absolute left-1 top-7 z-30"><TimeFlowerResult card={cardInst} compact/></span>}
                  {burnProgress !== undefined && (exileBurn !== undefined || burnSeconds !== 0) && (
                    <BurnEdge hand strength={1 + 5 * burnProgress} />
                  )}
                  {burnSeconds !== undefined && exileBurn === undefined && (
                    <span className="absolute top-7 right-1 z-30 pointer-events-none rounded bg-rose-950/95 border border-rose-400 px-1.5 py-0.5 text-[10px] font-bold text-rose-100">
                      {t(`สลายใน ${burnSeconds} วิ`, `Expires in ${burnSeconds}s`)}
                    </span>
                  )}
                  {!isHiddenCard && (burnTurns !== undefined || cardInst.gbrRedCommandMark) && (
                    <span className="absolute top-7 right-1 z-30 pointer-events-none rounded bg-rose-950/95 border border-rose-400 px-1 text-[10px] font-bold text-rose-100">
                      { cardInst.gbrRedCommandMark ? t('ถูกเผา • กำหนด '+(gameState.players.player.gbrRedCommandExpires??0)+' เทิร์น','Marked • '+(gameState.players.player.gbrRedCommandExpires??0)+' turns') : t('สลายใน '+burnTurns+' เทิร์นเรา','Expires in '+burnTurns+' owner turns') }
                    </span>
                  )}
                  {burnProgress === undefined && cardInst.expiresAtTurn !== undefined && (
                    <span className="absolute top-7 right-1 z-30 pointer-events-none rounded bg-rose-950/95 border border-rose-400 px-1.5 py-0.5 text-[10px] font-bold text-rose-100">
                      {t(
                        `สลายใน ${Math.max(0, cardInst.expiresAtTurn - gameState.turnNumber)} เทิร์น`,
                        `Expires in ${Math.max(0, cardInst.expiresAtTurn - gameState.turnNumber)} turns`,
                      )}
                    </span>
                  )}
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
          <CardView cardId={dragState.cardId} card={(() => {
            const def = findCardDef(dragState.cardId);
            return def ? withInstanceManaCost(def, hand.find(c=>c.instanceId===dragState.instanceId), gameState, 'player') : undefined;
          })()} size={cardSize} paintedFrame playable />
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

export const OpponentHandBar: React.FC<{ count: number; hand?: CardInstance[] }> = ({
  count,
  hand,
}) => {
  const { t } = useLocale();
  const displayCount = Math.max(0, hand ? hand.length : count);
  const visualCount = Math.min(displayCount, END_TURN_HAND_LIMIT);
  return (
    <div
      className="flex items-center justify-center gap-0.5 h-7 sm:h-8"
      data-opponent-hand
      aria-label={t(`การ์ดบนมือคู่ต่อสู้ ${displayCount} ใบ`, `${displayCount} cards in opponent’s hand`)}
    >
      {Array.from({ length: visualCount }).map((_, idx) => (
        <div
          key={hand?.[idx]?.instanceId ?? idx}
          data-card-id={hand?.[idx]?.cardId ?? HIDDEN_CARD_ID}
          className="w-5 h-7 sm:w-7 sm:h-10 -mx-0.5 sm:-mx-1 rounded-md border border-tavern-gold/70 bg-gradient-to-br from-[#4f1b24] via-[#2c1218] to-[#190a0d] shadow-md flex items-center justify-center"
          style={{
            transform: `rotate(${(idx - (visualCount - 1) / 2) * 2.2}deg)`,
          }}
        >
          <div className="w-3 h-4 sm:w-4 sm:h-6 rounded-sm border border-tavern-gold/40 bg-tavern-gold/10" />
        </div>
      ))}
      {displayCount > visualCount && (
        <span aria-hidden="true" className="ml-1 text-xs font-bold text-tavern-gold-bright">
          +{displayCount - visualCount}
        </span>
      )}
    </div>
  );
};

function ashStyle(progress: number | undefined) {
  if (progress === undefined) return undefined;
  const p = Math.max(0, Math.min(1, progress));
  const depth = 4 * p + 8 * p ** 3;
  const left = [0, .3, .1, .84, .35, .6, .08, .43, 1, .48, .67, .15, 0];
  const right = [0, .15, .64, .28, .4, .12, .91, .62, .28, .58, .23, .44, 0];
  const edge = (points: number[], side: number) => points.map((value, i) =>
    (side ? 100 - depth * value : depth * value) + '% ' + (side ? 18 + i * 6 : 90 - i * 6) + '%'
  ).join(', ');
  return {
    '--ash-cut': 'polygon(0 0,100% 0,' + edge(right, 1) + ',100% 100%,0 100%,' +
      edge([...left].reverse(), 0) + ')',
    '--ash-depth': depth + '%',
  } as React.CSSProperties;
}
