import { Vector3, type PerspectiveCamera } from 'three';
import type { PlayerId } from '@/engine/types';

export const ARENA_HALF_WIDTH = 5.13;
export const ARENA_HALF_DEPTH = 3.58;
export const ARENA_SURFACE_Y = 0.114;

export const CARD_WIDTH = 1.0;
export const CARD_DEPTH = 1.3;
export const CARD_THICKNESS = 0.036;

export const SLOT_STEP_X = 1.3;
export const CREATURE_ROW_Z: Record<PlayerId, number> = {
  ai: -1.05,
  player: 1.05,
};

export const BACK_ROW_Z: Record<PlayerId, number> = {
  ai: -2.68,
  player: 2.68,
};

export const FIELD_SIZE = { width: 1.02, depth: 0.94 } as const;
export const FIELD_X = 2.34;

export const ALTAR_SLOT_COUNT = 3;
export const ALTAR_SLOT_SIZE = FIELD_SIZE;
export const ALTAR_SLOT_X = [
  -3 * SLOT_STEP_X,
  -2 * SLOT_STEP_X,
  -1 * SLOT_STEP_X,
] as const;

export const PILE_SIZE = { width: 0.78, depth: 1.04 } as const;
export const DECK_X = 3.46;
export const GRAVEYARD_X = 4.42;

export function getCreatureSlotWorldPos(
  side: PlayerId,
  slotIndex: number,
): [number, number, number] {
  return [(slotIndex - 3) * SLOT_STEP_X, ARENA_SURFACE_Y, CREATURE_ROW_Z[side]];
}

export function getFieldWorldPos(side: PlayerId): [number, number, number] {
  return [FIELD_X, ARENA_SURFACE_Y, BACK_ROW_Z[side]];
}

export function getAltarSlotWorldPos(
  side: PlayerId,
  slotIndex: number,
): [number, number, number] {
  const clampedIdx = Math.max(0, Math.min(ALTAR_SLOT_COUNT - 1, slotIndex));
  return [ALTAR_SLOT_X[clampedIdx], ARENA_SURFACE_Y, BACK_ROW_Z[side]];
}

export function getDeckWorldPos(side: PlayerId): [number, number, number] {
  return [DECK_X, ARENA_SURFACE_Y, BACK_ROW_Z[side]];
}

export function getGraveyardWorldPos(side: PlayerId): [number, number, number] {
  return [GRAVEYARD_X, ARENA_SURFACE_Y, BACK_ROW_Z[side]];
}

export function getHeroWorldPos(side: PlayerId): [number, number, number] {
  return [0, ARENA_SURFACE_Y, side === 'ai' ? -3.95 : 3.95];
}

export interface ScreenRect {
  planeTransform?: string;
  left: number;
  top: number;
  width: number;
  height: number;
  cx: number;
  cy: number;
}

export interface ArenaProjectedAnchors {
  stageWidth: number;
  stageHeight: number;
  boardRect: ScreenRect;
  aiRowRect: ScreenRect;
  playerRowRect: ScreenRect;
  creatures: {
    ai: ScreenRect[];
    player: ScreenRect[];
  };
  altarSlots: {
    ai: ScreenRect[];
    player: ScreenRect[];
  };
  fields: {
    ai: ScreenRect;
    player: ScreenRect;
  };
  decks: {
    ai: ScreenRect;
    player: ScreenRect;
  };
  graveyards: {
    ai: ScreenRect;
    player: ScreenRect;
  };
}

const _projVec = new Vector3();

function projectWorldPoint(
  camera: PerspectiveCamera,
  viewport: { width: number; height: number },
  stageOffset: { left: number; top: number },
  x: number,
  y: number,
  z: number,
): { x: number; y: number } {
  _projVec.set(x, y, z).project(camera);
  return {
    x: ((_projVec.x + 1) / 2) * viewport.width - stageOffset.left,
    y: ((1 - _projVec.y) / 2) * viewport.height - stageOffset.top,
  };
}

/**
 * Projects a horizontal world-space footprint centered at (cx, y, cz) into stage-local 2D screen bounds.
 */
export function projectFootprintToStage(
  camera: PerspectiveCamera,
  viewport: { width: number; height: number },
  stageOffset: { left: number; top: number },
  cx: number,
  y: number,
  cz: number,
  width: number,
  depth: number,
  alignPlane = false,
): ScreenRect {
  const hw = width / 2;
  const hd = depth / 2;
  const corners: [number, number][] = [
    [cx - hw, cz - hd],
    [cx + hw, cz - hd],
    [cx + hw, cz + hd],
    [cx - hw, cz + hd],
  ];

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  const projected = alignPlane ? new Array<{ x: number; y: number }>() : undefined;
  for (const [px, pz] of corners) {
    const pt = projectWorldPoint(camera, viewport, stageOffset, px, y, pz);
    projected?.push(pt);
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
  }

  const center = projectWorldPoint(camera, viewport, stageOffset, cx, y, cz);

  const rect: ScreenRect = {
    left: minX,
    top: minY,
    width: Math.max(0, maxX - minX),
    height: Math.max(0, maxY - minY),
    cx: center.x,
    cy: center.y,
  };
  if (projected && rect.width > 0 && rect.height > 0) {
    // Fit the CSS box to the projected board plane, relative to its top-left origin.
    const [a, b, c, d] = projected.map(pt => ({ x: pt.x - minX, y: pt.y - minY }));
    if (a && b && c && d) {
      const dx = a.x - b.x + c.x - d.x;
      const dy = a.y - b.y + c.y - d.y;
      const det = (b.x - c.x) * (d.y - c.y) - (d.x - c.x) * (b.y - c.y);
      if (Math.abs(det) > 1e-6) {
        const g = (dx * (d.y - c.y) - dy * (d.x - c.x)) / det;
        const h = (dy * (b.x - c.x) - dx * (b.y - c.y)) / det;
        const { width: w, height: t } = rect;
        rect.planeTransform = 'matrix3d(' + [
          (b.x * (1 + g) - a.x) / w, (b.y * (1 + g) - a.y) / w, 0, g / w,
          (d.x * (1 + h) - a.x) / t, (d.y * (1 + h) - a.y) / t, 0, h / t,
          0, 0, 1, 0, a.x, a.y, 0, 1,
        ].join(',') + ')';
      }
    }
  }
  return rect;
}

function unionRects(rects: readonly ScreenRect[], padding = 0): ScreenRect {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const r of rects) {
    if (r.left < minX) minX = r.left;
    if (r.top < minY) minY = r.top;
    if (r.left + r.width > maxX) maxX = r.left + r.width;
    if (r.top + r.height > maxY) maxY = r.top + r.height;
  }

  const left = minX - padding;
  const top = minY - padding;
  const width = Math.max(0, maxX - minX + padding * 2);
  const height = Math.max(0, maxY - minY + padding * 2);

  return {
    left,
    top,
    width,
    height,
    cx: left + width / 2,
    cy: top + height / 2,
  };
}

/**
 * Projects all 14 creature slots, 6 altar slots, 2 fields, 2 decks, and 2 graveyards into stage-local 2D screen rects.
 */
export function projectArenaAnchors(
  camera: PerspectiveCamera,
  viewport: { width: number; height: number },
  stageOffset: { left: number; top: number },
  stageSize?: { width: number; height: number },
): ArenaProjectedAnchors {
  const aiCreatures: ScreenRect[] = [];
  const playerCreatures: ScreenRect[] = [];
  const aiAltarSlots: ScreenRect[] = [];
  const playerAltarSlots: ScreenRect[] = [];

  for (let i = 0; i < 7; i += 1) {
    const [ax, ay, az] = getCreatureSlotWorldPos('ai', i);
    aiCreatures.push(
      projectFootprintToStage(camera, viewport, stageOffset, ax, ay, az, CARD_WIDTH, CARD_DEPTH),
    );
    const [px, py, pz] = getCreatureSlotWorldPos('player', i);
    playerCreatures.push(
      projectFootprintToStage(camera, viewport, stageOffset, px, py, pz, CARD_WIDTH, CARD_DEPTH),
    );
  }

  for (let i = 0; i < ALTAR_SLOT_COUNT; i += 1) {
    const [abx, aby, abz] = getAltarSlotWorldPos('ai', i);
    aiAltarSlots.push(
      projectFootprintToStage(
        camera,
        viewport,
        stageOffset,
        abx,
        aby,
        abz,
        ALTAR_SLOT_SIZE.width,
        ALTAR_SLOT_SIZE.depth,
        true,
      ),
    );
    const [pbx, pby, pbz] = getAltarSlotWorldPos('player', i);
    playerAltarSlots.push(
      projectFootprintToStage(
        camera,
        viewport,
        stageOffset,
        pbx,
        pby,
        pbz,
        ALTAR_SLOT_SIZE.width,
        ALTAR_SLOT_SIZE.depth,
        true,
      ),
    );
  }

  const [afx, afy, afz] = getFieldWorldPos('ai');
  const [pfx, pfy, pfz] = getFieldWorldPos('player');
  const [adx, ady, adz] = getDeckWorldPos('ai');
  const [pdx, pdy, pdz] = getDeckWorldPos('player');
  const [agx, agy, agz] = getGraveyardWorldPos('ai');
  const [pgx, pgy, pgz] = getGraveyardWorldPos('player');

  const boardRect = projectFootprintToStage(
    camera,
    viewport,
    stageOffset,
    0,
    ARENA_SURFACE_Y,
    0,
    ARENA_HALF_WIDTH * 2,
    ARENA_HALF_DEPTH * 2,
  );

  return {
    stageWidth: stageSize?.width ?? viewport.width,
    stageHeight: stageSize?.height ?? viewport.height,
    boardRect,
    aiRowRect: unionRects(aiCreatures, 6),
    playerRowRect: unionRects(playerCreatures, 6),
    creatures: {
      ai: aiCreatures,
      player: playerCreatures,
    },
    altarSlots: {
      ai: aiAltarSlots,
      player: playerAltarSlots,
    },
    fields: {
      ai: projectFootprintToStage(
        camera,
        viewport,
        stageOffset,
        afx,
        afy,
        afz,
        FIELD_SIZE.width,
        FIELD_SIZE.depth,
      ),
      player: projectFootprintToStage(
        camera,
        viewport,
        stageOffset,
        pfx,
        pfy,
        pfz,
        FIELD_SIZE.width,
        FIELD_SIZE.depth,
      ),
    },
    decks: {
      ai: projectFootprintToStage(
        camera,
        viewport,
        stageOffset,
        adx,
        ady,
        adz,
        PILE_SIZE.width,
        PILE_SIZE.depth,
      ),
      player: projectFootprintToStage(
        camera,
        viewport,
        stageOffset,
        pdx,
        pdy,
        pdz,
        PILE_SIZE.width,
        PILE_SIZE.depth,
      ),
    },
    graveyards: {
      ai: projectFootprintToStage(
        camera,
        viewport,
        stageOffset,
        agx,
        agy,
        agz,
        PILE_SIZE.width,
        PILE_SIZE.depth,
      ),
      player: projectFootprintToStage(
        camera,
        viewport,
        stageOffset,
        pgx,
        pgy,
        pgz,
        PILE_SIZE.width,
        PILE_SIZE.depth,
      ),
    },
  };
}

function isRectClose(a: ScreenRect, b: ScreenRect, eps: number): boolean {
  return (
    Math.abs(a.left - b.left) <= eps &&
    Math.abs(a.top - b.top) <= eps &&
    Math.abs(a.width - b.width) <= eps &&
    Math.abs(a.height - b.height) <= eps &&
    Math.abs(a.cx - b.cx) <= eps &&
    Math.abs(a.cy - b.cy) <= eps
  );
}

/**
 * Compares two projected anchor snapshots within pixel tolerance to avoid redundant React re-renders.
 */
export function areAnchorsClose(
  a: ArenaProjectedAnchors | null,
  b: ArenaProjectedAnchors | null,
  eps = 0.5,
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  if (
    Math.abs(a.stageWidth - b.stageWidth) > eps ||
    Math.abs(a.stageHeight - b.stageHeight) > eps
  ) {
    return false;
  }
  if (!isRectClose(a.boardRect, b.boardRect, eps)) return false;
  if (!isRectClose(a.aiRowRect, b.aiRowRect, eps)) return false;
  if (!isRectClose(a.playerRowRect, b.playerRowRect, eps)) return false;
  if (!isRectClose(a.fields.ai, b.fields.ai, eps)) return false;
  if (!isRectClose(a.fields.player, b.fields.player, eps)) return false;
  if (!isRectClose(a.decks.ai, b.decks.ai, eps)) return false;
  if (!isRectClose(a.decks.player, b.decks.player, eps)) return false;
  if (!isRectClose(a.graveyards.ai, b.graveyards.ai, eps)) return false;
  if (!isRectClose(a.graveyards.player, b.graveyards.player, eps)) return false;
  for (let i = 0; i < 7; i += 1) {
    if (!isRectClose(a.creatures.ai[i], b.creatures.ai[i], eps)) return false;
    if (!isRectClose(a.creatures.player[i], b.creatures.player[i], eps)) return false;
  }
  for (let i = 0; i < ALTAR_SLOT_COUNT; i += 1) {
    if (!isRectClose(a.altarSlots.ai[i], b.altarSlots.ai[i], eps)) return false;
    if (!isRectClose(a.altarSlots.player[i], b.altarSlots.player[i], eps)) return false;
  }
  return true;
}
