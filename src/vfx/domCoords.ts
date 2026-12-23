import type { ManaColor, PlayerId, TargetRef } from '@/engine';
import type { Point } from './types';
import { vfxClock } from './vfxClock';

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

const STAT_BADGE_SELECTOR = '.board-creature-stats, [data-vfx-stat-badge]';
let cachedStatRects: Array<{ x: number; y: number; w: number; h: number }> = [];
let cachedStatRectsTs = 0;

/** Invalidates cached DOM layout rectangles (called on resize / viewport changes). */
export function invalidateVfxRectCache(): void {
  cachedStatRects = [];
  cachedStatRectsTs = 0;
}

/**
 * R6 + R11: Clears ONLY creature ATK/HP/Armor stat badges from the 2D VFX canvas
 * so live combat numbers remain 100% readable without erasing the entire card face,
 * caching layout reads for 120ms to avoid per-frame getBoundingClientRect thrashing.
 */
export function clearStatBadges(
  ctx: CanvasRenderingContext2D,
  canvasRect: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>,
  nowMs = typeof performance !== 'undefined' ? performance.now() : 0,
): void {
  if (typeof document === 'undefined') return;
  if (cachedStatRectsTs === 0 || nowMs - cachedStatRectsTs >= 120) {
    const next: Array<{ x: number; y: number; w: number; h: number }> = [];
    for (const badge of document.querySelectorAll(STAT_BADGE_SELECTOR)) {
      const r = badge.getBoundingClientRect();
      const x = r.left - canvasRect.left;
      const y = r.top - canvasRect.top;
      if (
        r.width <= 0 ||
        r.height <= 0 ||
        x >= canvasRect.width ||
        y >= canvasRect.height ||
        x + r.width <= 0 ||
        y + r.height <= 0
      ) {
        continue;
      }
      next.push({ x: x - 2, y: y - 2, w: r.width + 4, h: r.height + 4 });
    }
    cachedStatRects = next;
    cachedStatRectsTs = nowMs || 1;
  }
  for (let i = 0; i < cachedStatRects.length; i += 1) {
    const b = cachedStatRects[i];
    ctx.clearRect(b.x, b.y, b.w, b.h);
  }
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

/** A3: Tactile hero-hit feedback — crisp 200ms portrait recoil + soft 250ms crimson rim pulse scaled by damage. */
export function reactToHeroHit(
  target: Extract<TargetRef, { kind: 'HERO' }>,
  damage = 6,
): void {
  if (typeof window === 'undefined' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const portrait = document.querySelector<HTMLElement>(targetSelector(target));
  if (!portrait?.animate) return;

  const allowShake = !vfxClock.isReduceShake();
  const reduceFlashes = vfxClock.isReduceFlashes();
  const amp = allowShake ? Math.min(6, Math.max(2, Math.round(damage * 0.75))) : 0;
  const crimsonAlpha = reduceFlashes ? 0.25 : Math.min(0.68, 0.3 + damage * 0.055);
  const brightPeak = reduceFlashes ? 1.08 : Math.min(1.28, 1.12 + damage * 0.025);

  recoilByElement.get(portrait)?.cancel();
  recoilByElement.set(
    portrait,
    portrait.animate(
      [
        { translate: '0 0', filter: 'none' },
        {
          translate: `${amp}px ${amp > 0 ? 2 : 0}px`,
          filter: `brightness(${brightPeak}) drop-shadow(0 0 12px rgba(239, 68, 68, ${crimsonAlpha}))`,
          offset: 0.22,
        },
        {
          translate: `${-Math.round(amp * 0.65)}px ${amp > 0 ? -1 : 0}px`,
          filter: `drop-shadow(0 0 8px rgba(220, 38, 38, ${crimsonAlpha * 0.65}))`,
          offset: 0.56,
        },
        { translate: '0 0', filter: 'none' },
      ],
      { duration: 240, easing: 'ease-out' },
    ),
  );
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
