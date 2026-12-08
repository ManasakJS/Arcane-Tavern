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

export function getTargetCenter(target: TargetRef): Point | null {
  const id = target.kind === 'HERO' ? target.playerId : target.instanceId;
  return getElementCenter(
    `[data-target-kind="${target.kind}"][data-target-id="${escapeAttrValue(id)}"]`
  );
}

export function getHeroPowerCenter(playerId: PlayerId): Point | null {
  return getElementCenter(`[data-hero-power-owner="${escapeAttrValue(playerId)}"]`);
}

export function getBoardSideCenter(side: PlayerId): Point | null {
  return getElementCenter(`[data-board-side="${escapeAttrValue(side)}"]`);
}

export function getRelicCenter(relicInstanceId: string): Point | null {
  const escaped = escapeAttrValue(relicInstanceId);
  return (
    getElementCenter(`[data-relic-id="${escaped}"]`) ??
    getElementCenter(`[data-target-kind="RELIC"][data-target-id="${escaped}"]`)
  );
}

export function getSlotCenter(
  side: PlayerId,
  slotIndex: number,
  kind?: 'CREATURE' | 'RELIC'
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
