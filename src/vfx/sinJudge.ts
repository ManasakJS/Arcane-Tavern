import { drawEffekseerLayer,prepareEffekseerLayer } from './effekseerSprites';
import type { Point } from './types';

export const SIN_JUDGE_ID='dec12-black-034';
export const SIN_JUDGE_MS=1770;
export const SIN_JUDGE_VERDICT_MS=705;
export type VerdictMark={at:Point; mercy:boolean};
export type Verdict={marks:readonly VerdictMark[]; hero?:Point; heal:number; backlash:number};
const W=448,H=320,COLS=8,FRAMES=38,TAU=Math.PI*2;
let atlas: HTMLImageElement|undefined;

export function warmSinJudge(){
  if(typeof Image==='undefined')return;
  for(const layer of ['shadow','restore','grain-ash','grain-gold'] as const)prepareEffekseerLayer(layer);
  if(atlas)return;
  atlas=new Image();atlas.decoding='async';atlas.src=import.meta.env.BASE_URL+'fx/blender-sin-judge.webp';
}
const cap=(v:number)=>Math.max(0,Math.min(1,v));
function seal(ctx:CanvasRenderingContext2D,p:Point,r:number,color:string,a:number,ornate:boolean){
  ctx.strokeStyle=color;ctx.globalAlpha=a;ctx.lineWidth=ornate?1.8:1.35;
  ctx.beginPath();ctx.ellipse(p.x,p.y,r,r*.67,0,0,TAU);ctx.stroke();
  if(!ornate)return;
  ctx.beginPath();ctx.ellipse(p.x,p.y,r*.79,r*.52,0,0,TAU);
  for(let j=0;j<6;j++){
    const a0=j*TAU/6,x=p.x+Math.cos(a0)*r,y=p.y+Math.sin(a0)*r*.67;
    ctx.moveTo(x,y-4);ctx.lineTo(x+3,y);ctx.lineTo(x,y+4);ctx.lineTo(x-3,y);ctx.closePath();
  }
  ctx.stroke();
}
export function drawSinJudge(ctx:CanvasRenderingContext2D,at:Point,width:number,v:Verdict,
  elapsed:number,reduced:boolean,compact:boolean){
  const t=elapsed/(reduced?390:SIN_JUDGE_MS);
  if(t<0||t>=1)return;
  const vw=ctx.canvas?.clientWidth||ctx.canvas?.width||960, vh=ctx.canvas?.clientHeight||ctx.canvas?.height||540;
  const w=Math.min(vw*.95,vh*1.22,Math.max(278,width*1.11)),h=w*H/W;
  const x=Math.max(w*.5,Math.min(vw-w*.5,at.x)),y=Math.max(h*.50,Math.min(vh-h*.52,at.y-h*.08));
  ctx.save();
  if(!reduced){
    const rise=(t-.12)/.73;
    if(rise>0&&rise<1)drawEffekseerLayer(ctx,'shadow',rise,x,y+h*.12,w*.75,h*.74,
      Math.sin(rise*Math.PI)*.38,-.12,compact,false);
  }
  if(!reduced&&atlas?.complete&&atlas.naturalWidth===W*COLS){
    const f=Math.floor(t*FRAMES);
    ctx.globalAlpha=cap(t*12)*cap((1-t)*6.5);
    ctx.drawImage(atlas,f%COLS*W,Math.floor(f/COLS)*H,W,H,x-w/2,y-h/2,w,h);
  }else{
    seal(ctx,{x,y},w*(.10+.052*t),'#d4a4f8',Math.sin(Math.PI*t)*.77,!reduced);
  }
  const marks=v.marks.slice(0,14);
  for(let i=0;i<marks.length;i++){
    const m=marks[i],color=m.mercy?'#95efd2':'#ff8fb9';
    const q=reduced?t:(t-.31-(i%4)*.018)/.51;
    if(q<=0||q>=1)continue;
    const a=Math.sin(Math.PI*q), r=(compact?24:34)*(.71+q*.40);
    seal(ctx,m.at,r,color,a*.86,!reduced);
    if(reduced)continue;
    // One atlas sample per resolved target, keeping Legendary survivors untouched.
    if(!compact||i%2===0){
      const dust=(q-.18)/.82,span=compact?75:105;
      if(dust>0&&dust<1)drawEffekseerLayer(ctx,m.mercy?'grain-gold':'grain-ash',dust,
        m.at.x,m.at.y-q*14,span,span*.87,a*.70,i%2?.16:-.16,compact,false);
    }
    if(q<.65){
      const k=q/.65,dx=x-m.at.x,dy=y+h*.19-m.at.y,d=(i%2?1:-1)*(compact?13:26);
      ctx.globalAlpha=a*.82;ctx.strokeStyle=color;ctx.lineWidth=compact?1.5:2.85;
      ctx.beginPath();ctx.moveTo(m.at.x+dx*k*.64,m.at.y+dy*k*.64);
      ctx.quadraticCurveTo(m.at.x+dx*k*.87+d,m.at.y+dy*k*.86-11,m.at.x+dx*k,m.at.y+dy*k);
      ctx.stroke();
    }
    ctx.fillStyle=color;
    for(let j=0;j<(compact?4:7);j++){
      const z=j*2.399+i,d=r*(.93+(j%4)*.19);
      ctx.fillRect(m.at.x+Math.cos(z)*d,m.at.y+Math.sin(z)*d*.64-10*q,2,j%2?2:4);
    }
  }
  if(v.hero)for(const [n,color,offset] of [[v.heal,'#91ffca',.54],[v.backlash,'#ff79b0',.67]] as const){
    if(!n)continue;
    const q=reduced?t:(t-offset)/.29;
    if(q<=0||q>=1)continue;
    const a=Math.sin(Math.PI*q),p=v.hero;
    if(!reduced){
      const k=cap(q*1.8),f=Math.max(0,k-.35),dx=p.x-x,dy=p.y-(y+h*.20);
      ctx.globalAlpha=a*.87;ctx.strokeStyle=color;ctx.lineWidth=compact?3:4;
      ctx.beginPath();ctx.moveTo(x+dx*f,y+h*.20+dy*f);
      ctx.quadraticCurveTo(x+dx*(f+k)/2+(color==='#91ffca'?24:-24),y+h*.20+dy*(f+k)/2-15,x+dx*k,y+h*.20+dy*k);
      ctx.stroke();
    }
    if(!reduced){
      const span=compact?86:120;
      drawEffekseerLayer(ctx,color==='#91ffca'?'restore':'shadow',q,p.x,p.y-10,
        span,span,a*.74,color==='#91ffca'?-.16:.13,compact,false);
    }
    seal(ctx,p,(compact?22:30)*(1+q*.23),color,a*.92,!reduced);
  }
  ctx.restore();
}
