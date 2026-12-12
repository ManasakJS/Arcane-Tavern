import type { Point } from './types';

export const DOOM_SPELL_ID = 'dec12-black-030';
export const DOOM_BLACK_HOLE_MS = 2000;
export const DOOM_EXILE_VISUAL_MS = 545; // Board projection only: the cast resolves immediately in the engine.
const width = 384, height = 256, columns = 8, frames = 48;
let atlas: HTMLImageElement | undefined;

export function warmDoomBlackHole() {
  if (atlas || typeof Image === 'undefined') return;
  atlas = new Image();
  atlas.decoding = 'async';
  atlas.src = import.meta.env.BASE_URL + 'fx/blender-doom-black-hole.webp';
}

const cap = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (x: number) => { const t = cap(x); return t * t * (3 - 2 * t); };

export function drawDoomBlackHole(
  ctx: CanvasRenderingContext2D, at: Point, boardWidth: number, infall: readonly Point[],
  elapsed: number, compact: boolean, reduced: boolean,
) {
  const t = elapsed / (reduced ? 390 : DOOM_BLACK_HOLE_MS);
  if (t < 0 || t >= 1) return;
  const vw = ctx.canvas?.clientWidth || ctx.canvas?.width || 960;
  const vh = ctx.canvas?.clientHeight || ctx.canvas?.height || 540;
  const w = Math.min(vw * .97, vh * 1.56, Math.max(274, boardWidth * 1.08));
  const h = w * height / width;
  const focus = smooth(t / .23) * (1 - smooth((t - .73) / .26));
  ctx.save();
  ctx.translate(at.x, at.y);
  const hasAtlas = !reduced && atlas?.complete && atlas.naturalWidth === columns * width;
  if (hasAtlas && atlas) {
    // Darken only the immediate board, then layer the transparent Blender render.
    ctx.save();
    ctx.scale(w * .61, h * .57);
    const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    shade.addColorStop(0, '#100818b8');
    shade.addColorStop(.48, '#12081a4f');
    shade.addColorStop(1, '#12081a00');
    ctx.globalAlpha = focus * .66;
    ctx.fillStyle = shade;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
    const i = Math.floor(t * frames);
    ctx.drawImage(atlas, (i % columns) * width, Math.floor(i / columns) * height,
      width, height, -w / 2, -h / 2, w, h);
  } else {
    // Even a cold cache gives visible feedback; reduced motion uses a stationary halo.
    const r = (reduced ? .11 : .125 + .035 * focus) * w;
    const halo = ctx.createRadialGradient(0, 0, r * .58, 0, 0, r * 1.47);
    halo.addColorStop(0, '#090410df');
    halo.addColorStop(.37, '#25143dcf');
    halo.addColorStop(.57, '#ac63d890');
    halo.addColorStop(1, '#9c5ef600');
    ctx.globalAlpha = reduced ? Math.sin(Math.PI * t) * .68 : focus;
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.47, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  if (!reduced && t > .075 && t < .64) {
    for (let i = 0; i < infall.length; i++) {
      const aim = infall[i];
      const x = aim.x - at.x, y = aim.y - at.y;
      const q = cap((t - .075 - (i % 4) * .018) / .50);
      const k = 1 - q * q;
      const a = smooth(q / .18) * (1 - smooth((q - .59) / .38));
      if (a <= .02) continue;
      const bend = i % 2 === 0 ? 1 : -1;
      ctx.globalAlpha = a * .8;
      ctx.strokeStyle = i % 3 === 0 ? '#e7a8fb' : '#a671ff';
      ctx.lineWidth = compact ? 1.25 : 1.8;
      ctx.beginPath();
      ctx.moveTo(x * (k + .14), y * (k + .14));
      ctx.quadraticCurveTo(x * k - y * .24 * bend, y * k + x * .19 * bend, x * k * .64, y * k * .64);
      ctx.stroke();
    }
  }
  ctx.restore();
}
