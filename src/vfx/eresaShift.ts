import { ERESA_DAY, ERESA_NIGHT } from '@/engine/glojoConfirmed';
import type { GameState } from '@/engine/types';
import type { Point } from './types';

const forms = new Set([ERESA_DAY, ERESA_NIGHT]);
type BoardState = Pick<GameState, 'matchId' | 'players'>;
export type EresaShift = { instanceId: string; intoNight: boolean };

export function eresaShifts(previous: BoardState | null, next: BoardState | null): EresaShift[] {
  if (!previous || !next || previous === next || previous.matchId !== next.matchId) return [];
  const shifts: EresaShift[] = [];
  for (const side of ['player', 'ai'] as const) {
    const before = previous.players[side].board;
    const after = next.players[side].board;
    if (before === after) continue;
    for (const creature of after) {
      if (!creature || !forms.has(creature.cardId)) continue;
      const old = before.find(m => m?.instanceId === creature.instanceId);
      if (old && old.cardId !== creature.cardId && forms.has(old.cardId)) {
        shifts.push({ instanceId: creature.instanceId, intoNight: creature.cardId === ERESA_NIGHT });
      }
    }
  }
  return shifts;
}

const frameSize = 256;
const columns = 6;
const frames = 36;
let atlas: HTMLImageElement | undefined;
export function prepareEresaShift() {
  if (atlas || typeof Image === 'undefined') return;
  atlas = new Image();
  atlas.decoding = 'async';
  atlas.src = import.meta.env.BASE_URL + 'fx/eresa-blood-rite.webp';
}
export function eresaShiftDuration(reduce: boolean) { return reduce ? 360 : 1500; }

export function drawEresaShift(
  ctx: CanvasRenderingContext2D, at: Point, age: number, intoNight: boolean, low: boolean, reduce: boolean,
  viewportW: number, viewportH: number,
) {
  const t = Math.max(0, age / eresaShiftDuration(reduce));
  if (t >= 1) return;
  const size = Math.min(255, viewportW * .43, viewportH * .54);
  const drawAtlas = !reduce && atlas?.complete && atlas.naturalWidth === columns * frameSize;
  ctx.save();
  ctx.translate(at.x, at.y);
  if (drawAtlas && atlas) {
    const position = Math.min(frames - 1, Math.floor((intoNight ? t : 1 - t) * frames));
    const frame = low ? Math.floor(position / 2) * 2 : position;
    ctx.globalAlpha = Math.max(0, Math.min(1, t * 18, (1 - t) * 7));
    ctx.drawImage(atlas, frame % columns * frameSize, Math.floor(frame / columns) * frameSize,
      frameSize, frameSize, -size / 2, -size / 2, size, size);
  } else {
    // For reduced motion or a still-loading atlas, a fixed soft glow fades without flashes.
    const radius = size * .40;
    const glow = ctx.createRadialGradient(0, 0, radius * .17, 0, 0, radius);
    ctx.globalAlpha = Math.sin(Math.PI * t) * .48;
    glow.addColorStop(0, 'transparent');
    glow.addColorStop(.58, intoNight ? '#db1745' : '#9a3bd1');
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
  }
  ctx.restore();
}
