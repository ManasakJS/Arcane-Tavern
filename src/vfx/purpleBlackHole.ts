import {drawGrokPrimary,warmGrokMotion} from './grokMotion';
import type { Point } from './types';

export const PURPLE_BLACK_HOLE_MS = 3400;
export const PURPLE_BLACK_HOLE_EXILE_VISUAL_MS = 1320;
type Layer = 'core' | 'rune-silence';
const atlases = new Map<string, HTMLImageElement>();
const atlasInfo = (layer: Layer, hd: boolean) => ({
  width: layer === 'core' ? (hd ? 960 : 240) : hd ? 240 : 120,
  height: layer === 'core' ? (hd ? 540 : 135) : hd ? 240 : 120,
  frames: hd ? 28 : 24, columns: hd ? 4 : 6,
});

function atlas(layer: Layer, hd: boolean) {
  const key = `${layer}-${hd ? 'hd' : 'low'}`;
  if (atlases.has(key)) return atlases.get(key);
  if (typeof Image === 'undefined') return undefined;
  const bitmap = new Image();
  bitmap.src = new URL(`fx/purple-black-hole/${key}.webp`, document.baseURI).href;
  atlases.set(key,bitmap);
  return bitmap;
}

export function warmPurpleBlackHole(hd: boolean) {
  warmGrokMotion('blackhole-V3');
  atlas('core', hd);
  atlas('rune-silence', hd);
}

const clamp = (n:number) => Math.min(1,Math.max(0,n));
function smooth(a:number,b:number,t:number) {
  const u = clamp((t - a) / (b - a));
  return u * u * (3 - 2 * u);
}

function drawAtlas(ctx:CanvasRenderingContext2D, layer:Layer, hd:boolean, t:number, at:Point, w:number, h:number) {
  const b = atlas(layer,hd);
  if (!b?.complete || !b.naturalWidth) return false;
  const {width,height,frames,columns} = atlasInfo(layer,hd);
  const i = Math.min(frames - 1, Math.floor(clamp(t) * frames));
  ctx.drawImage(b,(i % columns)*width,Math.floor(i / columns)*height,width,height,at.x-w/2,at.y-h/2,w,h);
  return true;
}

export function drawPurpleBlackHole(ctx: CanvasRenderingContext2D, core: Point, width: number, exiles: readonly Point[],
  elapsed: number, hd: boolean, reduced: boolean, seed: number) {
  const t = elapsed/(reduced ? 390 : PURPLE_BLACK_HOLE_MS);
  if (!Number.isFinite(t) || t < 0 || t >= 1 || !Number.isFinite(core.x) || !Number.isFinite(core.y)) return;
  const boardWidth = Number.isFinite(width) && width > 0 ? width : 380;
  const canvasWidth = ctx.canvas?.clientWidth || ctx.canvas?.width;
  const viewport = Number.isFinite(canvasWidth) && canvasWidth > 0 ? canvasWidth : boardWidth;
  const maxWidth = Math.min(viewport * 1.14, Math.max(380,boardWidth * 1.48));
  const rim = Math.max(28,maxWidth*.07);
  ctx.save();
  if (reduced || (!drawGrokPrimary(ctx,'blackhole-V3',core,maxWidth,elapsed,PURPLE_BLACK_HOLE_MS,reduced,exiles)&&!drawAtlas(ctx,'core',hd,t,core,maxWidth,maxWidth*.5625))) {
    const fade = Math.sin(Math.PI*t);
    const r = rim*(.9+.4*fade);
    const ring = ctx.createRadialGradient(core.x,core.y,r*.58,core.x,core.y,r);
    ring.addColorStop(0,'#06040dff'); ring.addColorStop(.63,'#10091aff');
    ring.addColorStop(.79,'#ccb4e4bb');ring.addColorStop(1,'#5a377b00');
    ctx.globalAlpha = fade * .88;
    ctx.fillStyle = ring;ctx.beginPath();ctx.arc(core.x,core.y,r,0,Math.PI*2);ctx.fill();
    ctx.globalAlpha = 1;
  }
  if (reduced) {ctx.restore();return;}
  for (const [idx, source] of exiles.entries()) {
    const size = Math.max(38,Math.min(112,maxWidth*.13));
    if(!reduced) drawAtlas(ctx,'rune-silence',hd,t,source,size,size);
    const p = smooth(.30+idx*.009,.69+idx*.004,t);
    const a = smooth(.26,.43,t)*(1-smooth(.64,.72,t));
    if (p <= 0 || a <= 0) continue;
    const dx=core.x-source.x,dy=core.y-source.y,length=Math.max(1,Math.hypot(dx,dy));
    const ox=-dy/length,oy=dx/length;
    for(let k=0;k<(hd&&!reduced?16:5);k++){
      const jitter=Math.sin((seed%91)+idx*5.12+k*5.29)*27;
      const q=clamp(p+(k%7)*.033-.09), whirl=Math.sin(Math.PI*q)*jitter;
      const tx=source.x+dx*q+ox*whirl,ty=source.y+dy*q+oy*whirl;
      const tail=clamp(q-.06-(k%4)*.024),tw=Math.sin(Math.PI*tail)*jitter;
      ctx.beginPath();
      ctx.moveTo(source.x+dx*tail+ox*tw,source.y+dy*tail+oy*tw);
      ctx.quadraticCurveTo((source.x+dx*(tail+q)/2)+ox*Math.sin(Math.PI*(tail+q)/2)*jitter,(source.y+dy*(tail+q)/2)+oy*Math.sin(Math.PI*(tail+q)/2)*jitter,tx,ty);
      ctx.lineWidth=.5+k%3*.36;
      ctx.globalAlpha=a*(.33+k%5*.09)*(1-q*.8);
      ctx.strokeStyle=k%3?'#b69add':'#eee4fb';
      ctx.stroke();
    }
  }
  ctx.restore();
}
