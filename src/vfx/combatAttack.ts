import type { Point } from './types';

export type AttackStyle = 'blade' | 'orb' | 'light' | 'slam';
export const ATTACK_HIT_MS = 410;
export const ATTACK_TOTAL_MS = 660;

export function attackStyle(cardClass?: string): AttackStyle {
  switch (cardClass) {
    case 'WARRIOR': return 'blade';
    case 'MAGE': return 'orb';
    case 'PRIEST': return 'light';
    default: return 'slam';
  }
}

export function attackMotion(style: AttackStyle, {dx,dy}: {dx:number;dy:number}) {
  const n = Math.max(1, Math.hypot(dx,dy));
  const ux = dx/n, uy = dy/n;
  const contact = Math.max(0, n - Math.min(34, n * 0.16));
  const poses = {
    blade: { x:[0,-ux*13,ux*contact*.86,0], y:[0,-uy*13-12,uy*contact*.86,0], rotate:[0,-12,10,0], scale:[1,1.1,1.13,1] },
    orb: { x:[0,-ux*12,ux*15,0], y:[0,-uy*15,uy*15,0], rotate:[0,-8,5,0], scale:[1,1.1,1.04,1] },
    light: { x:[0,0,0,0], y:[0,-24,-27,0], rotate:[0,0,0,0], scale:[1,1.08,1.12,1] },
    slam: { x:[0,-ux*10,ux*contact,0], y:[0,-uy*10 + (uy < 0 ? -21 : 21),uy*contact,0], rotate:[0,0,0,0], scale:[1,1.12,1.06,1] },
  };
  return {...poses[style], times:[0,0.28,ATTACK_HIT_MS/ATTACK_TOTAL_MS,1]};
}

const TAU = Math.PI*2;
const clamp = (n:number) => Math.min(1, Math.max(0,n));
const lerp = (a:number,b:number,t:number) => a+(b-a)*t;

function ellipse(ctx: CanvasRenderingContext2D, x:number,y:number,rx:number,ry:number,angle=0) {
  ctx.beginPath();
  ctx.ellipse(x,y,rx,ry,angle,0,TAU);
}

export function drawClassAttack(
  ctx: CanvasRenderingContext2D, style: AttackStyle, from: Point, to: Point, ms: number, low: boolean
) {
  const prep = clamp(ms/ATTACK_HIT_MS);
  const after = clamp((ms-ATTACK_HIT_MS)/250);
  const hit = ms >= ATTACK_HIT_MS;
  const fade = hit ? 1-after : 1;
  const {x,y} = to;
  const palette = {blade:['#ffab57','#fff4ff','#bd75ff'],orb:['#bba0ff','#fff5ff','#63ccff'],light:['#ffd977','#fffbe5','#ffe19a'],slam:['#f8a660','#fff3d0','#df8a56']}[style];
  const [edge,core,accent] = palette;
  ctx.save();
  ctx.shadowBlur = low ? 0 : 10;
  ctx.shadowColor = edge;
  ctx.lineCap = 'round';
  const line = (color:string,width:number,alpha:number) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.globalAlpha = clamp(alpha);
    ctx.stroke();
  };
  const ring = (cx:number,cy:number,rx:number,ry:number,angle:number,color:string,alpha:number,width=2) => {
    ellipse(ctx,cx,cy,rx,ry,angle);
    line(color,width,alpha);
  };

  if (style === 'blade') {
    const s = clamp((prep-.35)/.65);
    const swing = -1.8 + 2.9*s;
    // Place the blade on the attacker's side and pass above the target's stat badges.
    const slashX = x, slashY = y-13;
    const angle = Math.atan2(to.y-from.y,to.x-from.x)+Math.PI/2;
    ctx.save();
    ctx.translate(slashX,slashY);
    ctx.rotate(angle);
    if (s > 0) {
      ctx.beginPath();
      ctx.ellipse(0,1,55,29,0,-1.85,swing);
      line(accent, low ? 6 : 12, .68*fade);
      line(edge,4,.94*fade);
      line(core,1.7,.93*fade);
    }
    ctx.restore();
    ctx.save();
    const travel = hit ? 1 : s*s;
    ctx.translate(lerp(from.x,x,travel),lerp(from.y-19,y-13,travel));
    ctx.rotate(angle+swing);
    ctx.globalAlpha = .88*fade*clamp(ms/100);
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.moveTo(10,-5); ctx.lineTo(48,-5); ctx.lineTo(62,0); ctx.lineTo(48,4); ctx.lineTo(10,4);
    ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(10,-9); ctx.lineTo(10,9); line(edge,3,fade);
    ctx.restore();
  } else if (style === 'orb') {
    const launch = clamp((prep-.31)/.69);
    const offset = Math.min(62, Math.hypot(x-from.x,y-from.y)*.26);
    const point = (t:number) => ({x:lerp(from.x,x,t),y:lerp(from.y-15,y,t)-Math.sin(Math.PI*t)*offset});
    if (prep < .55) {
      ring(from.x,from.y-15,14+prep*28,8+prep*15,prep*7,accent,(.55-prep)*1.6);
      ring(from.x,from.y-15,20+prep*30,13+prep*12,-prep*6,edge,(.55-prep)*1.5);
    }
    if (!hit) {
      for (let strand=0; strand<(low ? 1 : 2); strand++) {
        ctx.beginPath();
        for (let i=0;i<=16;i++) {
          const t = Math.max(0,launch-(16-i)*.026);
          const p = point(t);
          const wobble = Math.sin(t*38+strand*Math.PI)*8*(1-i/20);
          if (i===0) ctx.moveTo(p.x+wobble,p.y); else ctx.lineTo(p.x+wobble,p.y);
        }
        line(strand===0 ? accent : edge,2,.75);
      }
      const p=point(launch);
      const radius=7+Math.min(1,prep*4)*7;
      ellipse(ctx,p.x,p.y,radius,radius);
      ctx.fillStyle=edge; ctx.globalAlpha=.9; ctx.fill();
      ellipse(ctx,p.x,p.y,radius*.53,radius*.53);
      ctx.fillStyle=core; ctx.fill();
    }
  } else if (style === 'light') {
    const width=10+prep*27;
    const top=Math.max(22,y-108);
    ring(x,top,width,8,0,edge,.8*fade,3);
    ring(x,top,width*.71,11,prep*1.8,core,.75*fade);
    const lit=clamp((prep-.68)/.32);
    if (lit > 0) {
      for (const offset of (low ? [0] : [-1,0,1])) {
        ctx.beginPath(); ctx.moveTo(x+offset*width*.8,top);
        ctx.lineTo(x+offset*width*.14,lerp(top,y,lit));
        line(offset===0?core:edge,offset===0?5:2,lit*fade);
      }
    }
    if (hit && !low) {
      for (const sign of [-1,1]) {
        ctx.beginPath();
        ctx.moveTo(x,y); ctx.quadraticCurveTo(x+sign*(22+after*31),y-5,x+sign*(27+after*47),y-37);
        line(accent,3,fade);
      }
    }
  } else if (hit) {
    const r=8+after*47;
    ring(x,y+16,r,r*.41,0,edge,fade,4);
    ring(x,y+16,r*.66,r*.29,0,core,.76*fade);
  } else {
    // Short lead-in trails indicate the actual attack direction, even along one column.
    const s=clamp((prep-.48)/.52);
    if (s>0) {
      ctx.beginPath();
      ctx.moveTo(lerp(from.x,x,s*.68),lerp(from.y,y,s*.68));
      ctx.lineTo(lerp(from.x,x,s*.94),lerp(from.y,y,s*.94));
      line(edge,4,s*.65);
    }
  }

  if (hit) {
    const count = low ? 6 : (style==='slam' ? 18 : 12);
    for (let i=0;i<count;i++) {
      const a=i/count*TAU + .31;
      const distance=after*(27+(i%4)*10)+4;
      const pX=x+Math.cos(a)*distance;
      const pY=y+Math.sin(a)*distance+(style==='slam'? 24*after*after : 0);
      ctx.beginPath();
      ctx.moveTo(pX,pY);
      ctx.lineTo(pX+Math.cos(a)*(3+i%3),pY+Math.sin(a)*(3+i%3));
      line(i%3===0 ? core : edge,i%3===0 ? 2.5 : 1.5,fade);
    }
  }
  ctx.restore();
}
