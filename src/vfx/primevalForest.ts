import type { Point } from './types';

export const PRIMEVAL_FOREST_ID='glo-clr-grn-03';
export const PRIMEVAL_FOREST_MS=1910;
export const PRIMEVAL_FOREST_IMPACT_MS=695;
export type PrimevalMark={at:Point;result:'grown'|'triggered'|'warded'};
const W=448,H=320,COLS=7,FRAMES=42,TAU=Math.PI*2;
let atlas:HTMLImageElement|undefined;
export function warmPrimevalForest(){
  if(atlas||typeof Image==='undefined')return;
  atlas=new Image();atlas.decoding='async';atlas.src=import.meta.env.BASE_URL+'fx/blender-primeval-forest.webp';
}
const cap=(n:number)=>Math.max(0,Math.min(1,n));

export function drawPrimevalForest(ctx:CanvasRenderingContext2D,center:Point,rowWidth:number,
  marks:readonly PrimevalMark[],elapsed:number,reduced:boolean,compact:boolean) {
  const t=elapsed/(reduced?390:PRIMEVAL_FOREST_MS);
  if(t<0||t>=1)return;
  const vw=ctx.canvas?.clientWidth||ctx.canvas?.width||960, vh=ctx.canvas?.clientHeight||ctx.canvas?.height||540;
  const w=Math.min(vw*.97,vh*1.18,Math.max(278,rowWidth*1.10)),h=w*H/W;
  const x=Math.max(w*.50,Math.min(vw-w*.50,center.x)), y=Math.max(h*.52,Math.min(vh-h*.51,center.y));
  ctx.save();
  if(!reduced&&atlas?.complete&&atlas.naturalWidth===W*COLS){
    const f=Math.floor(t*FRAMES);
    ctx.globalAlpha=cap(t*12)*cap((1-t)*6.5);
    ctx.drawImage(atlas,f%COLS*W,Math.floor(f/COLS)*H,W,H,x-w/2,y-h/2,w,h);
  }else{
    const r=w*(.075+.078*Math.sin(t*Math.PI));
    const ramp=ctx.createRadialGradient(x,y,0,x,y,r);
    ramp.addColorStop(0,'#d6feb5bd');ramp.addColorStop(.43,'#66cb89ab');ramp.addColorStop(1,'#18452d00');
    ctx.globalAlpha=Math.sin(t*Math.PI)*.80;ctx.fillStyle=ramp;
    ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();
  }
  for(let i=0;i<Math.min(marks.length,14);i++){
    const {at:p,result}=marks[i];
    const q=reduced?t:(t-.31-(i%4)*.026)/.55;
    if(q<=0||q>=1)continue;
    const a=Math.sin(Math.PI*q);
    const c=result==='triggered'?'#f595ad':result==='warded'?'#e9db9d':'#bafa9c';
    const r=(compact?23:33)*(.68+q*.53);
    if(!reduced&&q<.78){
      const k=cap(q/.78),from={x:x+(p.x-x)*Math.max(0,k-.39),y:y+(p.y-y)*Math.max(0,k-.39)+h*.095};
      const dest={x:x+(p.x-x)*k,y:y+(p.y-y)*k},bend=(i%2?1:-1)*(compact?12:26);
      for(const [width,alpha,col] of [[compact?5:7,.41,'#234b2e'],[compact?1.5:2.2,.84,c]] as const){
        ctx.lineWidth=width;ctx.globalAlpha=a*alpha;ctx.strokeStyle=col;
        ctx.beginPath();ctx.moveTo(from.x,from.y);
        ctx.quadraticCurveTo((from.x+dest.x)*.5+bend,(from.y+dest.y)*.5-12,dest.x,dest.y);ctx.stroke();
      }
    }
    ctx.lineWidth=result==='triggered'?2.6:1.7;ctx.strokeStyle=c;ctx.globalAlpha=a*.88;
    ctx.beginPath();ctx.ellipse(p.x,p.y,r,r*.66,0,0,TAU);ctx.stroke();
    if(reduced)continue;
    for(let j=0;j<(compact?6:11);j++){
      const b=j*2.399+i,d=r*(.89+(j%4)*.17);
      const px=p.x+Math.cos(b)*d,py=p.y+Math.sin(b)*d*.66-q*17;
      ctx.fillStyle=j%3?c:'#fff0b5';
      ctx.fillRect(px,py,j%3?2:3,j%4?2:4);
    }
  }
  ctx.restore();
}
