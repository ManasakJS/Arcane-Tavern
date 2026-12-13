import type { Point } from './types';

export const HYDRA_FEAST_ID = 'dec11-grn-hydra-carrion-feast';
export const HYDRA_FEAST_MS = 1750;
const W = 384, H = 288, COLS = 7, FRAMES = 42;
let atlas: HTMLImageElement | undefined;

export function warmHydraFeast() {
  if (atlas || typeof Image === 'undefined') return;
  atlas = new Image();
  atlas.decoding = 'async';
  atlas.src = import.meta.env.BASE_URL + 'fx/blender-hydra-feast.webp';
}

export function drawHydraFeast(ctx: CanvasRenderingContext2D, at: Point, from: Point | undefined,
  width: number, consumed: number, elapsed: number, reduced: boolean) {
  const t = elapsed / (reduced || !consumed ? 390 : HYDRA_FEAST_MS);
  if (t < 0 || t >= 1) return;
  const vw = ctx.canvas?.clientWidth || ctx.canvas?.width || 960;
  const vh = ctx.canvas?.clientHeight || ctx.canvas?.height || 540;
  const w = Math.min(vw * .85, vh * .93, Math.max(265, width * .85));
  const h = w * H / W;
  const x = Math.max(w * .49, Math.min(vw - w * .49, at.x));
  const y = Math.max(h * .49, Math.min(vh - h * .49, at.y));
  ctx.save();
  if (from && consumed && !reduced && t < .55) {
    const count = Math.min(6, consumed);
    for (let i = 0; i < count; i++) {
      const u = (t - i * .033) / .26;
      if (u < 0 || u > 1) continue;
      const px = from.x + (x - from.x) * u;
      const py = from.y + (y + h * .16 - from.y) * u - Math.sin(Math.PI * u) * h * .22;
      ctx.globalAlpha = Math.sin(Math.PI * u);
      ctx.fillStyle = i % 2 ? '#d8f8a5' : '#6ce287';
      ctx.beginPath();
      ctx.ellipse(px, py, 4, 2, Math.atan2(y - from.y, x - from.x), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  if (!reduced && consumed && atlas?.complete && atlas.naturalWidth === COLS * W) {
    const i = Math.min(FRAMES - 1, Math.floor(t * FRAMES));
    ctx.drawImage(atlas, (i % COLS) * W, Math.floor(i / COLS) * H, W, H, x - w / 2, y - h / 2, w, h);
  } else {
    // Graceful cue for cold cache, reduced motion, or nothing eligible to consume.
    const focus = reduced || !consumed ? from ?? { x, y } : { x, y };
    const radius = Math.min(86, w * (consumed && !reduced ? .2 : .10));
    const glow = ctx.createRadialGradient(focus.x, focus.y, 0, focus.x, focus.y, radius);
    glow.addColorStop(0, '#daffb3ac');
    glow.addColorStop(.47, '#46d48386');
    glow.addColorStop(1, '#194e2b00');
    ctx.globalAlpha = Math.sin(Math.PI * t);
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(focus.x, focus.y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
