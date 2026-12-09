import type { FxQuality, Point } from '@/vfx/types';

export interface GuardCrest {
  id: string;
  at: Point;
  age: number;
}

/** Optional presentation overlay; does not use or change the existing particle engine. */
export function drawGuardCrests(ctx: CanvasRenderingContext2D, crests: GuardCrest[], quality: FxQuality): void {
  for (const crest of crests) {
    const t = crest.age / 0.46;
    const opacity = (t < 0.12 ? t / 0.12 : 1) * Math.pow(1 - t, 0.72);
    ctx.save();
    ctx.translate(crest.at.x, crest.at.y);
    ctx.globalAlpha = opacity;
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.quadraticCurveTo(5, -8, 10, -7);
    ctx.quadraticCurveTo(10, 5, 0, 12);
    ctx.quadraticCurveTo(-10, 5, -10, -7);
    ctx.quadraticCurveTo(-5, -8, 0, -12);
    ctx.closePath();
    ctx.strokeStyle = '#89dcec';
    if (quality === 'high') {
      ctx.shadowColor = '#54cedb';
      ctx.shadowBlur = 7;
    }
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.moveTo(-4.5, -0.5);
    ctx.lineTo(-1, 3.5);
    ctx.lineTo(5, -3.5);
    ctx.strokeStyle = '#f1fcff';
    ctx.lineWidth = 1.45;
    ctx.stroke();
    if (quality === 'high') {
      for (const [dx, dy] of [[-13,-8],[13,-7],[0,14]]) {
        const x = dx * (1 + 0.45*t);
        const y = dy * (1 + 0.45*t);
        ctx.beginPath();
        ctx.moveTo(x,y-2);
        ctx.lineTo(x+1.5,y);
        ctx.lineTo(x,y+2);
        ctx.lineTo(x-1.5,y);
        ctx.closePath();
        ctx.fillStyle = '#d8fcff';
        ctx.fill();
      }
    }
    ctx.restore();
  }
}
