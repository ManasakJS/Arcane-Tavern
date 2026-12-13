import type { Point } from './types';
import { drawEffekseerLayer, prepareEffekseerLayer } from './effekseerSprites';

export const HYDRA_ONSLAUGHT_ID = 'glo-pdf-grn-hydra-onslaught';
export const HYDRA_ONSLAUGHT_MS = 1470;
export type HydraStrike = { at: Point; guarded: boolean };
const SIZE = 256, COLUMNS = 6, FRAMES = 18;
let atlas: HTMLImageElement | undefined;

export function warmHydraOnslaught() {
  if (atlas || typeof Image === 'undefined') return;
  atlas = new Image();
  atlas.decoding = 'async';
  atlas.src = import.meta.env.BASE_URL + 'fx/blender-hydra-onslaught.webp';
  prepareEffekseerLayer('growth');
  prepareEffekseerLayer('grain-thorn');
  prepareEffekseerLayer('ward');
}

const limit = (x: number) => Math.max(0, Math.min(1, x));
const ease = (x: number) => 1 - (1 - limit(x)) ** 2;
const TAU = Math.PI * 2;

export function drawHydraOnslaught(ctx: CanvasRenderingContext2D, origin: Point,
  strikes: readonly HydraStrike[], elapsed: number, reduced: boolean, compact: boolean) {
  if (elapsed < 0) return;
  ctx.save();
  if (!strikes.length || reduced) {
    const life = limit(elapsed / 390);
    const seen = new Set<string>();
    for (const p of strikes.length ? strikes.map(s => s.at) : [origin]) {
      const key = `${p.x},${p.y}`;
      if (seen.has(key)) continue;
      seen.add(key);
      ctx.strokeStyle = '#a4e99b';
      ctx.lineWidth = 2;
      ctx.globalAlpha = Math.sin(Math.PI * life) * .66;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, 19, 11, 0, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  const spacing = Math.min(158, 880 / Math.max(1, strikes.length - 1));
  const size = compact ? 104 : 158;
  const air = compact ? 22 : 39;
  const hasAtlas = atlas?.complete && atlas.naturalWidth === SIZE * COLUMNS;
  const portal = Math.sin(Math.PI * limit(elapsed / 805));
  if (portal > 0) {
    // Ground wisps use the existing Effekseer bake only when the spell has real strikes.
    const w = compact ? 82 : 122;
    drawEffekseerLayer(ctx, 'growth', elapsed / 805, origin.x, origin.y - 6,
      w, w * .79, portal * .76, 0, compact, false);
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = '#90e4a0';
    ctx.globalAlpha = portal * .68;
    for (const r of [18, 27]) {
      ctx.beginPath();
      ctx.ellipse(origin.x, origin.y, r, r * .49, 0, 0, TAU);
      ctx.stroke();
    }
  }
  for (let i = 0; i < strikes.length; i++) {
    const age = elapsed - 45 - i * spacing;
    if (age < 0 || age >= 500) continue;
    const { at, guarded } = strikes[i];
    const t = age / 500;
    const q = ease(t / .62);
    const dx = at.x - origin.x, dy = at.y - origin.y;
    const curve = (i % 3 - 1) * (compact ? 8 : 15);
    const position = (u: number) => ({
      x: origin.x + dx * u + curve * Math.sin(Math.PI * u),
      y: origin.y + dy * u - air * Math.sin(Math.PI * u),
    });
    const p = position(q);
    const alpha = ease(t / .17) * (1 - ease((t - .66) / .34));
    ctx.globalAlpha = alpha * .66;
    ctx.strokeStyle = i % 2 ? '#bedf75' : '#5cdb92';
    ctx.lineWidth = compact ? 2 : 3;
    ctx.beginPath();
    const back = position(Math.max(0, q - .30));
    const mid = position(Math.max(0, q - .15));
    ctx.moveTo(back.x, back.y);
    ctx.quadraticCurveTo(mid.x, mid.y - air * .13, p.x, p.y);
    ctx.stroke();
    if (hasAtlas && atlas) {
      // A short native-size flipbook; canvas flips it toward the actual side hit.
      const f = Math.min(FRAMES - 1, Math.floor(t * FRAMES));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y - size * .03);
      ctx.scale(dx > 0 ? -1 : 1, 1);
      ctx.rotate(dy < 0 ? .12 : -.08);
      const w = size * (.70 + .30 * q);
      ctx.drawImage(atlas, f % COLUMNS * SIZE, Math.floor(f / COLUMNS) * SIZE,
        SIZE, SIZE, -w * .24, -w * .38, w, w);
      ctx.restore();
    }
    const impact = (t - .56) / .44;
    if (impact < 0) continue;
    const power = Math.sin(Math.PI * limit(impact));
    // Match the recorded damage result. Armour contacts get a gold flash rather
    // than reproducing an HP hit. Disable crossfades on the repeated emitters.
    const w = guarded ? (compact ? 70 : 88) : (compact ? 80 : 112);
    drawEffekseerLayer(ctx, guarded ? 'ward' : 'grain-thorn', impact,
      at.x, at.y - (guarded ? 9 : 0), w, w * (guarded ? .84 : .94),
      power * (guarded ? .57 : .84), guarded ? 0 : curve * .018, compact, false);
    ctx.strokeStyle = guarded ? '#e8d8a1' : '#d8fbad';
    ctx.globalAlpha = power * .90;
    ctx.lineWidth = guarded ? 2.8 : 1.6;
    const radius = (compact ? 23 : 34) * (.48 + impact * .52);
    ctx.beginPath();
    ctx.ellipse(at.x, at.y, radius, radius * .52, 0, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = guarded ? '#ffe5aa' : '#bcffa7';
    for (let j = 0; j < (compact ? 5 : 11); j++) {
      const a = j * 2.399 + i, dist = radius * (1 + (j % 3) * .26);
      const x = at.x + Math.cos(a) * dist, y = at.y + Math.sin(a) * dist * .65;
      ctx.fillRect(x, y, j % 3 ? 2 : 3, j % 2 ? 2 : 4);
    }
  }
  ctx.restore();
}
