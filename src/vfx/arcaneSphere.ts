import { drawEffekseerLayer,prepareEffekseerLayer } from './effekseerSprites';
import type { Point } from './types';

export const ARCANE_SPHERE_ID = 'dec11-blue-037';
export const ARCANE_SPHERE_MS = 1785;
export const ARCANE_SPHERE_IMPACT_MS = 900; // Visual event queue only.
export type SphereHit = { at: Point; guarded: boolean };
const W=448,H=320,COLS=7,FRAMES=42,TAU=Math.PI*2;
let atlas: HTMLImageElement | undefined;

export function warmArcaneSphere() {
  if(typeof Image==='undefined')return;
  for(const layer of ['arcane','grain-crystal','grain-gold'] as const)prepareEffekseerLayer(layer);
  if(atlas)return;
  atlas=new Image();
  atlas.decoding='async';
  atlas.src=import.meta.env.BASE_URL+'fx/blender-arcane-mass-orb.webp';
}

function cap(n:number) { return Math.max(0,Math.min(1,n)); }

export function drawArcaneSphere(ctx:CanvasRenderingContext2D, center:Point, rowWidth:number,
  mana:number, hits:readonly SphereHit[], age:number, reduced:boolean, compact:boolean) {
  const t=age/(reduced ? 390 : ARCANE_SPHERE_MS);
  if(t<0||t>=1)return;
  const vw=ctx.canvas?.clientWidth||ctx.canvas?.width||960, vh=ctx.canvas?.clientHeight||ctx.canvas?.height||540;
  const charge=cap(mana/40);
  const w=Math.min(vw*.97,vh*1.32,Math.max(248,rowWidth*(.70+.37*Math.sqrt(charge))));
  const h=w*H/W;
  const x=Math.max(w/2,Math.min(vw-w/2,center.x)), y=Math.max(h*.45,Math.min(vh-h*.45,center.y));
  ctx.save();
  if(!reduced){
    const seal=(t-.06)/.68;
    if(seal>0&&seal<1)drawEffekseerLayer(ctx,'arcane',seal,x,y+h*.10,w*.83,h*.73,
      Math.sin(Math.PI*seal)*(.35+charge*.20),-seal*.20,compact,false);
  }
  if(!reduced && atlas?.complete && atlas.naturalWidth===W*COLS){
    const f=Math.min(FRAMES-1,Math.floor(t*FRAMES));
    ctx.globalAlpha=Math.min(1,t*12)*cap((1-t)*6); 
    ctx.drawImage(atlas,f%COLS*W,Math.floor(f/COLS)*H,W,H,x-w/2,y-h/2,w,h);
  }else{
    const r=(reduced?.10:.07+.14*Math.sin(t*Math.PI))*w;
    const gl=ctx.createRadialGradient(x,y,0,x,y,r);
    gl.addColorStop(0,'#eef7ffea');gl.addColorStop(.33,'#85d4faca');gl.addColorStop(.73,'#7550e1ab');gl.addColorStop(1,'#38228400');
    ctx.globalAlpha=Math.sin(Math.PI*t)*.83;ctx.fillStyle=gl;
    ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();
  }
  for(let i=0;i<hits.length;i++){
    const hit=hits[i],p=hit.at;
    const q=reduced?t:(t-.55-(i%4)*.017)/.37;
    if(q<=0||q>=1)continue;
    const glow=Math.sin(Math.PI*q);
    if(!reduced&&q<.60){
      const k=q/.60, dx=p.x-x,dy=p.y-y;
      const bend=(i%2?1:-1)*(compact?11:22);
      const sx=x+dx*k,sy=y+dy*k, px=x+dx*Math.max(0,k-.44),py=y+dy*Math.max(0,k-.44);
      ctx.globalAlpha=glow*.84;ctx.strokeStyle=i%3?'#87d6ff':'#c7a9ff';ctx.lineWidth=compact?1.6:2.8;
      ctx.beginPath();ctx.moveTo(px,py);ctx.quadraticCurveTo((px+sx)*.5+bend,(py+sy)*.5-9,sx,sy);ctx.stroke();
    }
    const r=(compact?22:36)*(reduced?1:.62+q*.53);
    ctx.strokeStyle=hit.guarded?'#e8cf91':'#b7e8ff';ctx.globalAlpha=glow*.84;ctx.lineWidth=hit.guarded?2.4:1.6;
    ctx.beginPath();ctx.ellipse(p.x,p.y,r,r*.64,0,0,TAU);ctx.stroke();
    if(reduced)continue;
    if(!compact||i%2===0){
      const spread=(compact?75:110)*(.80+charge*.39);
      drawEffekseerLayer(ctx,hit.guarded?'grain-gold':'grain-crystal',q,p.x,p.y-q*11,
        spread,spread*.84,glow*.72,i%2?.17:-.17,compact,false);
    }
    ctx.fillStyle=i%3?'#dbf3ff':'#d8bbff';
    for(let j=0;j<(compact?4:8);j++){
      const a=2.399*j+i, d=r*(1.02+(j%3)*.21);
      ctx.fillRect(p.x+Math.cos(a)*d,p.y+Math.sin(a)*d*.73, j%3?2:3,j%2?2:3);
    }
  }
  ctx.restore();
}
