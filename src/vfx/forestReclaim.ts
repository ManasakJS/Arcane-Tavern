import { drawEffekseerLayer,prepareEffekseerLayer } from './effekseerSprites';
import type { Point } from './types';

export const FOREST_RECLAIM_ID = 'glo-ctl-grn-15';
export const FOREST_RECLAIM_MS = 1790;
export const FOREST_RECLAIM_IMPACT_MS = 645;

const WIDTH=448, HEIGHT=320, COLUMNS=7, FRAMES=42, TAU=2*Math.PI;
let atlas:HTMLImageElement|undefined;
export function warmForestReclaim(){
  if(typeof Image==='undefined')return;
  prepareEffekseerLayer('growth');prepareEffekseerLayer('named-roots');prepareEffekseerLayer('grain-thorn');
  if(atlas)return;
  atlas=new Image();
  atlas.decoding='async';
  atlas.src=import.meta.env.BASE_URL+'fx/blender-forest-reclaim-v2.webp';
}

export function drawForestReclaim(ctx:CanvasRenderingContext2D, center:Point, rowWidth:number,
  marks:readonly Point[], elapsed:number, reduced:boolean, compact:boolean){
  const t=elapsed/(reduced||!marks.length?390:FOREST_RECLAIM_MS);
  if(t<0||t>=1)return;
  const vw=ctx.canvas?.clientWidth||ctx.canvas?.width||960, vh=ctx.canvas?.clientHeight||ctx.canvas?.height||540;
  const w=Math.min(vw*.97,vh*1.26,Math.max(255,rowWidth*1.03)),h=w*HEIGHT/WIDTH;
  const x=Math.max(w*.5,Math.min(vw-w*.5,center.x));
  const y=Math.max(h*.52,Math.min(vh-h*.51,center.y+h*.18));
  ctx.save();
  if(!reduced&&marks.length){
    const g=(t-.13)/.78;
    if(g>0&&g<1){
      // Native Effekseer living growth washes under the Blender roots.
      drawEffekseerLayer(ctx,'growth',g,x,y+h*.14,w*.79,h*.57,Math.sin(g*Math.PI)*.38,-.17,compact,false);
    }
  }
  if(!reduced&&marks.length&&atlas?.complete&&atlas.naturalWidth===WIDTH*COLUMNS){
    const f=Math.floor(t*FRAMES);
    ctx.globalAlpha=Math.min(1,t*11,(1-t)*7);
    ctx.drawImage(atlas,f%COLUMNS*WIDTH,Math.floor(f/COLUMNS)*HEIGHT,WIDTH,HEIGHT,x-w/2,y-h/2,w,h);
  }else{
    const r=(marks.length?46:29)*(1+Math.sin(t*Math.PI));
    const g=ctx.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,'#f0a89bc4');g.addColorStop(.36,'#9c365993');g.addColorStop(1,'#53283700');
    ctx.globalAlpha=Math.sin(t*Math.PI)*.8;ctx.fillStyle=g;
    ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();
  }
  for(let i=0;i<Math.min(7,marks.length);i++){
    const p=marks[i],q=reduced?t:(t-.30-i*.023)/.55;
    if(q<=0||q>=1)continue;
    const a=Math.sin(Math.PI*q);
    const r=compact?19:28;
    const grow=reduced?1:Math.min(1,q*2.75);
    if(!reduced){
      // Follow the actual status event positions. On phones the dust is
      // drawn for alternating targets; every creature still gets a root grip.
      const aim=i%2?.12:-.12,extent=compact?87:117;
      drawEffekseerLayer(ctx,'named-roots',q,p.x,p.y+r*.42,extent,extent,a*.66,aim,compact,false);
      if(!compact||i%2===0){
        const release=(q-.31)/.69;
        if(release>0&&release<1)
          drawEffekseerLayer(ctx,'grain-thorn',release,p.x,p.y-q*r*.64,extent*1.32,extent*1.24,a*.72,aim,compact,false);
      }
    }
    for(const side of [-1,1]){
      const origins=[{x:side*1.40,y:1.11},{x:side*1.17,y:.55},{x:side*.64,y:.35},
        {x:side*.88,y:-.18},{x:side*.72,y:-.62},{x:side*.24,y:-.91}];
      const tip=Math.min(4,Math.floor(grow*5));
      const part=grow*5-tip;
      const points=origins.slice(0,tip+1);
      points.push({x:origins[tip].x+(origins[tip+1].x-origins[tip].x)*part,
        y:origins[tip].y+(origins[tip+1].y-origins[tip].y)*part});
      const map=(pt:Point)=>({x:p.x+pt.x*r,y:p.y+pt.y*r});
      for(let j=1;j<points.length;j++){
        const from=map(points[j-1]),to=map(points[j]);
        ctx.lineCap='round';
        for(const [width,col,alpha] of [[(compact?5:7)*(1-j*.14),'#26382b',.95],
          [Math.max(.8,1.72-j*.17),'#db7180',.85]] as const){
          ctx.globalAlpha=a*alpha;ctx.strokeStyle=col;ctx.lineWidth=width;
          ctx.beginPath();ctx.moveTo(from.x,from.y);
          ctx.quadraticCurveTo((from.x+to.x)/2+side*r*.08,(from.y+to.y)/2-r*.10,to.x,to.y);ctx.stroke();
        }
        if(!reduced&&j>1){
          ctx.globalAlpha=a*.82;ctx.fillStyle=j%2?'#a4c878':'#c55264';
          ctx.beginPath();ctx.moveTo(from.x,from.y+2);
          ctx.lineTo(from.x+side*r*.24,from.y-r*.32);
          ctx.lineTo(from.x+side*r*.11,from.y+r*.03);ctx.fill();
        }
      }
      if(reduced)continue;
      for(let j=0;j<(compact?3:7);j++){
        const u=(j+1)/(compact?4:8),px=p.x+side*r*(.49+(j%4)*.24+q*.38),py=p.y+r*(1.14-u*1.47-q*.74);
        ctx.globalAlpha=a*(.28+u*.65);ctx.fillStyle=j%3?'#ed8090':'#ccebb1';
        ctx.beginPath();ctx.moveTo(px,py-2.5);ctx.lineTo(px+side*2.8,py+1);ctx.lineTo(px,py+3);ctx.fill();
      }
    }
  }
  ctx.restore();
}
