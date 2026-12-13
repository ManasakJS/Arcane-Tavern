import { greenLegendaryDuration } from './greenLegendaryNative';
import {drawEffekseerLayer,prepareEffekseerLayer} from './effekseerSprites';
import type { HydraStrike } from './hydraOnslaught';
import { drawLegendaryIntro } from './legendaryRefresh';
import type { Point } from './types';

export const HYDRA_FEAST_ID = 'dec11-grn-hydra-carrion-feast';
export const HYDRA_FEAST_MS = 1750;
const W = 384, H = 288;

export function warmHydraFeast() {
  prepareEffekseerLayer('grain-thorn');
}

export function drawHydraFeast(ctx: CanvasRenderingContext2D, at: Point, from: Point | undefined,
  width: number, consumed: number, elapsed: number, reduced: boolean, compact=false, strikes: readonly HydraStrike[]=[],authoredBackground=false) {
  const t = elapsed / (reduced || !consumed ? 390 : greenLegendaryDuration('hydra-feast',HYDRA_FEAST_MS));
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
  if(!authoredBackground&&!(consumed&&drawLegendaryIntro(ctx,'dec11-grn-hydra-carrion-feast',t,{x,y,w,h},reduced,!compact,1))) {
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
  // The heads gather over the enemy row first; only the actual creatures struck
  // get a simultaneous low-cost ground flash. Do not infer targets from slots.
  const beat = (t - (reduced ? .08 : .47)) / (reduced ? .85 : .48);
  if (beat >= 0 && beat < 1) {
    for (const strike of strikes) {
      const radius=Math.min(56, Math.max(19,width / 15))*(.35+beat*.75);
      if (!reduced) drawEffekseerLayer(ctx,'grain-thorn',beat,strike.at.x,strike.at.y,
        radius*2.4,radius*2, .85*(1-beat),0,compact,!compact);
      ctx.globalAlpha = (1-beat)*.65;
      ctx.strokeStyle=strike.guarded ? '#e6d981' : '#c3ffa2';
      ctx.lineWidth=compact ? 2 : 3;
      ctx.beginPath();
      ctx.ellipse(strike.at.x,strike.at.y,radius,radius*.38,0,0,Math.PI*2);
      ctx.stroke();
    }
  }
  ctx.restore();
}
