import type { PlayerId, TargetRef } from '@/engine';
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
