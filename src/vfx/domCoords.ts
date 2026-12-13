import type { ManaColor, PlayerId, TargetRef } from '@/engine';
import type { Point } from './types';

function escapeAttrValue(value: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(value);
  }
  return value.replace(/["\\]/g, '\\$&');
}

function getElementCenter(selector: string): Point | null {
  if (typeof document === 'undefined') {
    return null;
  }
  const el = document.querySelector(selector);
  if (!el) {
    return null;
  }
  const rect = el.getBoundingClientRect();
  if (!Number.isFinite(rect.left) || !Number.isFinite(rect.top)) {
    return null;
  }
  return {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
  };
}

function targetSelector(target: TargetRef): string {
  const id = target.kind === 'HERO' ? target.playerId : target.instanceId;
  return `[data-target-kind="${target.kind}"][data-target-id="${escapeAttrValue(id)}"]`;
}

export function getTargetCenter(target: TargetRef): Point | null {
  return getElementCenter(targetSelector(target));
}

/** Small guard crest beside the defender, rather than over its artwork. */
export function getGuardAnchor(target: TargetRef): Point | null {
  if (typeof document === 'undefined') return null;
  const rect = document.querySelector(targetSelector(target))?.getBoundingClientRect();
  if (!rect || rect.width <= 0) return null;
  const x = rect.right + 28 <= window.innerWidth ? rect.right + 13 : rect.left - 13;
  return { x, y: rect.top + Math.min(24, rect.height / 2) };
}

const CARD_FACE_SELECTOR =
  '[data-vfx-card-face], [data-card-id], [data-target-kind="MINION"], [data-target-kind="FIELD"], [data-target-kind="HERO"]';

export function forEachCardFace(
  viewport: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>,
  visit: (x: number, y: number, width: number, height: number) => void,
): void {
  for (const card of document.querySelectorAll(CARD_FACE_SELECTOR)) {
    const r = card.getBoundingClientRect();
    const x = r.left - viewport.left;
    const y = r.top - viewport.top;
    if (r.width <= 0 || r.height <= 0 || x >= viewport.width || y >= viewport.height ||
        x + r.width <= 0 || y + r.height <= 0) continue;
    visit(x - 1, y - 1, r.width + 2, r.height + 2);
  }
}

export function clearCardFaces(ctx: CanvasRenderingContext2D, canvasRect: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>): void {
  // Clear after all drawing: overlapping cards stay protected too, unlike an XOR clip.
  forEachCardFace(canvasRect, (x, y, w, h) => ctx.clearRect(x, y, w, h));
}

export function stopAtCardEdge(origin: Point, tip: Point): Point {
  if (typeof document === 'undefined' || !document.elementsFromPoint) return tip;
  const card = document.elementsFromPoint(tip.x, tip.y)
    .map((el) => el.closest(CARD_FACE_SELECTOR)).find(Boolean);
  const r = card?.getBoundingClientRect();
  if (!r || !r.width || !r.height || (origin.x >= r.left && origin.x <= r.right &&
      origin.y >= r.top && origin.y <= r.bottom)) return tip;
  const dx = tip.x - origin.x;
  const dy = tip.y - origin.y;
  const nearX = dx > 0 ? (r.left - origin.x) / dx : dx < 0 ? (r.right - origin.x) / dx : -Infinity;
  const nearY = dy > 0 ? (r.top - origin.y) / dy : dy < 0 ? (r.bottom - origin.y) / dy : -Infinity;
  const end = Math.max(0, Math.min(1, Math.max(nearX, nearY) - 4 / Math.max(1, Math.hypot(dx, dy))));
  return { x: origin.x + dx * end, y: origin.y + dy * end };
}

const recoilByElement = new WeakMap<HTMLElement, Animation>();

export function reactToCardHit(target: TargetRef, magnitude: number): void {
  if (target.kind !== 'MINION' || magnitude <= 0 || typeof window === 'undefined') return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const card = document.querySelector<HTMLElement>(targetSelector(target));
  if (!card?.animate) return;

  const offset = Math.min(5, Math.max(2, magnitude));
  recoilByElement.get(card)?.cancel();
  // Animate the individual translate property, not transform (owned by Framer Motion).
  recoilByElement.set(card, card.animate([
    { translate: '0 0' },
    { translate: `${offset}px 1px`, offset: 0.21 },
    { translate: `${-Math.max(1, offset - 2)}px 0`, offset: 0.53 },
    { translate: '0 0' },
  ], { duration: 172, easing: 'ease-out' }));
}

/** Highlight the struck medallion without moving it or the battlefield. */
export function reactToHeroHit(target: Extract<TargetRef, { kind: 'HERO' }>): void {
  if (typeof window === 'undefined' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const portrait = document.querySelector<HTMLElement>(targetSelector(target));
  if (!portrait?.animate) return;

  recoilByElement.get(portrait)?.cancel();
  recoilByElement.set(portrait, portrait.animate([
    { filter: 'none' },
    { filter: 'brightness(1.32)', offset: 0.28 },
    { filter: 'none' },
  ], { duration: 160, easing: 'ease-out' }));
}

export function getMatchClockCenter(side:PlayerId):Point|null {
  return getElementCenter(`[data-match-clock-owner="${escapeAttrValue(side)}"]`);
}

export function getHeroPowerCenter(playerId: PlayerId): Point | null {
  return getElementCenter(`[data-hero-power-owner="${escapeAttrValue(playerId)}"]`);
}

export function getDeckCenter(side:PlayerId):Point|null {
  return getElementCenter(`[data-deck-owner="${escapeAttrValue(side)}"]`);
}

export function getGraveyardCenter(side: PlayerId): Point | null {
  return getElementCenter(`[data-graveyard-owner="${escapeAttrValue(side)}"]`);
}

export function getBoardSideCenter(side: PlayerId): Point | null {
  return getElementCenter(`[data-board-side="${escapeAttrValue(side)}"]`);
}

export function getFieldCenter(fieldInstanceId: string): Point | null {
  const escaped = escapeAttrValue(fieldInstanceId);
  return (
    getElementCenter(`[data-field-id="${escaped}"]`) ??
    getElementCenter(`[data-target-kind="FIELD"][data-target-id="${escaped}"]`)
  );
}

export function getRelicCenter(relicInstanceId: string): Point | null {
  const escaped = escapeAttrValue(relicInstanceId);
  return (
    getFieldCenter(relicInstanceId) ??
    getElementCenter(`[data-relic-id="${escaped}"]`) ??
    getElementCenter(`[data-target-kind="RELIC"][data-target-id="${escaped}"]`)
  );
}

export function getSlotCenter(
  side: PlayerId,
  slotIndex: number,
  kind?: 'CREATURE' | 'FIELD'
): Point | null {
  const safeSide = escapeAttrValue(side);
  const safeSlot = escapeAttrValue(String(slotIndex));
  if (kind) {
    const exact = getElementCenter(
      `[data-board-side="${safeSide}"][data-slot-kind="${kind}"][data-slot-index="${safeSlot}"]`
    );
    if (exact) return exact;
  }
  return (
    getElementCenter(`[data-board-side="${safeSide}"][data-slot-index="${safeSlot}"]`) ??
    getElementCenter(`[data-slot-index="${safeSlot}"]`)
  );
}

export function getLandCenter(color: ManaColor, side?: PlayerId): Point | null {
  const safeColor = escapeAttrValue(color);
  if (side) {
    const sideMatch = getElementCenter(
      `[data-board-side="${escapeAttrValue(side)}"][data-land-color="${safeColor}"]`
    );
    if (sideMatch) return sideMatch;
  }
  return getElementCenter(`[data-land-color="${safeColor}"]`);
}

export function getAttackVector(
  attackerInstanceId: string,
  target: TargetRef
): { dx: number; dy: number } | null {
  const from = getTargetCenter({ kind: 'MINION', instanceId: attackerInstanceId });
  const to = getTargetCenter(target);
  if (!from || !to) {
    return null;
  }
  return {
    dx: to.x - from.x,
    dy: to.y - from.y,
  };
}
