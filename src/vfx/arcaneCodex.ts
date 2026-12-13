import type { GameState } from '@/engine/types';
import type { Point } from './types';

export const ARCANE_CODEX_ID = 'dec11-blue-019';
export const ARCANE_CODEX_MS = 2100;
export const CODEX_GENERATED_IDS = ['dec11-blue-016','dec11-blue-017','dec11-blue-018'] as const;
export type CodexHandMark = { at: Point; tier: number };

const W = 448, H = 320, COLS = 7, FRAMES = 42, TAU = Math.PI * 2;
let atlas: HTMLImageElement | undefined;

export function warmArcaneCodex() {
  if (atlas || typeof Image === 'undefined') return;
  atlas = new Image();
  atlas.decoding = 'async';
  atlas.src = import.meta.env.BASE_URL + 'fx/blender-supreme-arcane-codex.webp';
}

/** Keep this helper on the locally controlled player's side. No opponent-hand lookup. */
export function getNewCodexHandIds(before: GameState, after: GameState): {instanceId:string;tier:number}[] {
  const old = new Set(before.players.player.hand.map(c=>c.instanceId));
  return CODEX_GENERATED_IDS.flatMap((id,tier)=>{
    const card = after.players.player.hand.find(c=>c.cardId===id&&!old.has(c.instanceId));
    return card ? [{instanceId:card.instanceId,tier}] : [];
  });
}

export function codexHandCardPoint(id: string): Point | null {
  if (typeof document === 'undefined') return null;
  const escaped = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(id) : id.replace(/["\\]/g, '\\$&');
  const r = document.querySelector(`[data-hand-card="${escaped}"]`)?.getBoundingClientRect();
  if (!r || !Number.isFinite(r.left) || !Number.isFinite(r.top) || r.width<=0 || r.height<=0) return null;
  return {x:r.left+r.width*.5,y:r.top+Math.min(r.height*.28,32)};
}

const cap = (v:number)=>Math.max(0,Math.min(1,v));
const colors = ['#95f0ff','#cfb2ff','#ffe5ba'];
const glyphs = [4,6,8];
function mark(ctx:CanvasRenderingContext2D,p:Point,r:number,a:number,tier:number,reduced:boolean) {
  ctx.save();
  ctx.translate(p.x,p.y);
  const n = glyphs[tier] ?? 6;
  ctx.strokeStyle = colors[tier] ?? '#d1ebff';
  ctx.lineWidth = reduced ? 1.55 : 2.0;
  ctx.globalAlpha = a;
  ctx.beginPath();
  ctx.ellipse(0,0,r,r*.72,0,0,TAU);
  ctx.stroke();
  ctx.beginPath();
  for (let i=0;i<n*2;i++) {
    const p=i*TAU/(n*2)-Math.PI/2, v=r*(i%2===0?.78:.34);
    const x=Math.cos(p)*v,y=Math.sin(p)*v*.79;
    if(!i)ctx.moveTo(x,y); else ctx.lineTo(x,y);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

export function drawArcaneCodex(ctx: CanvasRenderingContext2D, at: Point,
  resolveTargets: (()=>readonly CodexHandMark[]) | undefined, width: number,
  elapsed: number, reduced: boolean, compact: boolean) {
  if (elapsed<0) return;
  const t=elapsed/(reduced?390:ARCANE_CODEX_MS);
  if(t>=1)return;
  const vw=ctx.canvas?.clientWidth||ctx.canvas?.width||960, vh=ctx.canvas?.clientHeight||ctx.canvas?.height||540;
  const w=Math.min(vw*.96,vh*1.26,Math.max(286,width*1.05)),h=w*H/W;
  const x=Math.max(w*.5,Math.min(vw-w*.5,at.x));
  const y=Math.max(h*.52,Math.min(vh-h*.52,at.y-h*.07));
  ctx.save();
  if (!reduced && atlas?.complete && atlas.naturalWidth===W*COLS) {
    const f=Math.floor(t*FRAMES);
    ctx.globalAlpha=cap(t*17)*cap((1-t)*8);
    ctx.drawImage(atlas,f%COLS*W,Math.floor(f/COLS)*H,W,H,x-w*.5,y-h*.5,w,h);
  } else {
    const a=Math.sin(Math.PI*t),r=w*(reduced?.10:.076+.085*t);
    mark(ctx,{x,y},r,a*.71,0,reduced);
    if (!reduced) mark(ctx,{x,y},r*.68,a*.55,1,false);
  }
  const targets=resolveTargets&&(reduced||(t>.54&&t<.99))?resolveTargets().slice(0,3):[];
  for (const {at:p,tier} of targets) {
    if(p.x<0||p.x>vw||p.y<0||p.y>vh)continue;
    const v=reduced?t:(t-.54-tier*.041)/.37;
    if(v<=0||v>=1)continue;
    const a=Math.sin(Math.PI*v),r=(compact?18:26)*(.81+v*.34);
    if(!reduced&&v<.68) {
      const f=cap(v/.68), fx=x+(tier-1)*w*.13, fy=y+h*.04;
      const cx=fx+(p.x-fx)*f,cy=fy+(p.y-fy)*f;
      const b=(tier-1)*Math.min(50,Math.abs(p.y-fy)*.21);
      ctx.globalAlpha=Math.sin(f*Math.PI)*.70;
      ctx.lineWidth=compact?1.7:2.5;ctx.strokeStyle=colors[tier]??colors[0];
      ctx.beginPath();
      ctx.moveTo(cx,cy);
      ctx.quadraticCurveTo((cx+p.x)*.5+b,(cy+p.y)*.5-16,p.x,p.y);
      ctx.stroke();
    }
    mark(ctx,p,r,a*.92,tier,reduced);
  }
  ctx.restore();
}
