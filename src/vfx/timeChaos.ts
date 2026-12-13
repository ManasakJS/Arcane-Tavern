import type { GameEvent } from '@/engine';
import type { SpellAnchors, SpellCue } from './spellShowcase';
import type { Point } from './types';

export const TIME_CHAOS_ID='dec12-gray-059';
export const TIME_CHAOS_MS=1850;
const W=448,H=320,COLS=7,FRAMES=42,TAU=2*Math.PI;
export type ChaosMark={at:Point;wave:number;grave:boolean};
let atlas:HTMLImageElement|undefined;
export function warmTimeChaos(){
  if(atlas||typeof Image==='undefined')return;
  atlas=new Image();atlas.decoding='async';atlas.src=import.meta.env.BASE_URL+'fx/blender-great-temporal-chaos.webp';
}

export function planTimeChaos(cast:Extract<GameEvent,{type:'SPELL_CAST'}>,anchors:SpellAnchors,
  events:readonly GameEvent[]):SpellCue|undefined {
  const a=anchors.board('player'),b=anchors.board('ai');
  const at=a&&b?{x:(a.x+b.x)/2,y:(a.y+b.y)/2}:a??b??anchors.hero(cast.playerId);
  if(!at)return;
  const start=events.findIndex(e=>e.id===cast.id);
  let waves:Extract<GameEvent,{type:'TEMPORAL_CHAOS_RESOLVED'}>['waves']=[];
  for(let i=start+1;start>=0&&i<events.length;i++){
    const e=events[i];
    if(e.type==='SPELL_CAST'||e.type==='CARD_PLAYED')break;
    if(e.type==='TEMPORAL_CHAOS_RESOLVED'){waves=e.waves;break;}
  }
  const chaosMarks:ChaosMark[]=[];
  waves.forEach((targets,wave)=>{
    for(const t of targets){
      const grave=t.zone==='GRAVE';
      const p=grave?anchors.graveyard?.(t.ownerId):anchors.target({kind:'MINION',instanceId:t.instanceId});
      if(p)chaosMarks.push({at:p,wave,grave});
    }
  });
  return {kind:'wave',cardId:TIME_CHAOS_ID,cinematic:'timeChaos',at,width:Math.max(a?.width??0,b?.width??0)||445,
    chaosMarks,chaosWaves:waves.length,signature:'rift',motif:'time',glow:'#a9b8f2',accent:'#c8b8ee',
    core:'#f4f5ff',delay:0,scale:1,seed:34901};
}

export function drawTimeChaos(ctx:CanvasRenderingContext2D,cue:SpellCue,elapsed:number,reduced:boolean,compact:boolean){
  const waves=cue.chaosWaves??0, t=elapsed/(reduced||!waves?390:TIME_CHAOS_MS);
  if(t<0||t>=1)return;
  const vw=ctx.canvas?.clientWidth||ctx.canvas?.width||960,vh=ctx.canvas?.clientHeight||ctx.canvas?.height||540;
  const w=Math.min(vw*.96,vh*1.25,Math.max(260,(cue.width??445)*1.04)),h=w*H/W;
  const x=Math.max(w*.5,Math.min(vw-w*.5,cue.at.x)),y=Math.max(h*.51,Math.min(vh-h*.51,cue.at.y));
  ctx.save();
  if(!reduced&&waves&&atlas?.complete&&atlas.naturalWidth===W*COLS){
    const f=Math.floor(t*FRAMES);ctx.globalAlpha=Math.min(1,t*10,(1-t)*6.5);
    ctx.drawImage(atlas,f%COLS*W,Math.floor(f/COLS)*H,W,H,x-w/2,y-h/2,w,h);
  }else{
    ctx.globalAlpha=Math.sin(t*Math.PI)*.75;ctx.strokeStyle='#a7b5dd';ctx.lineWidth=1.6;
    ctx.beginPath();ctx.moveTo(x-20,y-18);ctx.lineTo(x-5,y-3);ctx.lineTo(x+9,y-10);
    ctx.lineTo(x+20,y+20);ctx.stroke();
  }
  const last=Math.max(1,waves-1);
  for(let wave=0;!reduced&&wave<waves;wave++){
    const q=(t-.26-wave/last*.42)/.24;
    if(q<=0||q>=1)continue;
    const r=(15+q*58)*Math.max(.44,1-wave*.091);
    ctx.globalAlpha=Math.sin(q*Math.PI)*.46;ctx.strokeStyle=wave%2?'#c2a9f7':'#cfdfff';ctx.lineWidth=1.5;
    for(let j=0;j<3;j++){
      const a=j*TAU/3+q*.82;ctx.beginPath();ctx.ellipse(x,y,r,r*.71,.22,a,a+.82);ctx.stroke();
    }
  }
  for(const {at:p,wave,grave} of cue.chaosMarks??[]){
    const q=reduced?t:(t-.26-wave/last*.42)/.34;
    if(q<=0||q>=1)continue;
    const a=Math.sin(Math.PI*q),r=(compact?11:17)*(1-.5*q);
    ctx.globalAlpha=a*.88;ctx.strokeStyle=grave?'#dbbafa':'#d3e8fd';ctx.lineWidth=1.65;
    ctx.beginPath();ctx.moveTo(p.x-r,p.y);ctx.lineTo(p.x,p.y-r);ctx.lineTo(p.x+r,p.y);ctx.lineTo(p.x,p.y+r);ctx.closePath();ctx.stroke();
    if(reduced)continue;
    for(let j=0;j<(compact?4:8);j++){
      const k=Math.min(1,Math.max(0,q*1.33-j*.045)),b=4*k*(1-k),offset=(j%2?1:-1)*b*(6+j*2);
      const px=p.x+(x-p.x)*k+offset,py=p.y+(y-p.y)*k-b*(18+j*4);
      ctx.globalAlpha=a*(.8-j*.055);ctx.fillStyle=j%3?ctx.strokeStyle:'#f4f8ff';
      ctx.beginPath();ctx.moveTo(px-2,py);ctx.lineTo(px,py-3.5);ctx.lineTo(px+2,py);ctx.lineTo(px,py+2.5);ctx.fill();
    }
  }
  ctx.restore();
}
