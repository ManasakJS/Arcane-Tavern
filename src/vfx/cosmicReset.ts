import type { GameEvent,PlayerId } from '@/engine';
import type { SpellCue } from './spellShowcase';
import type { Point } from './types';

export const COSMIC_RESET_ID='dec12-gray-029';
export const COSMIC_RESET_MS=1780;
const W=448,H=320,COLS=7,FRAMES=42,TAU=2*Math.PI;
let atlas:HTMLImageElement|undefined;
export function warmCosmicReset(){
  if(atlas||typeof Image==='undefined')return;
  atlas=new Image();atlas.decoding='async';atlas.src=import.meta.env.BASE_URL+'fx/blender-galactic-cosmic-clock.webp';
}
type ResetAnchors={hero(s:PlayerId):Point|null;clock(s:PlayerId):Point|null;board(s:PlayerId):Point|null};

export function planCosmicReset(event:Extract<GameEvent,{type:'COSMIC_CLOCK_RESET_RESOLVED'}>,
  anchors:ResetAnchors):SpellCue|undefined {
  const hero=anchors.hero(event.playerId),clock=anchors.clock(event.playerId),fallback=anchors.board(event.playerId);
  const to=(event.mode==='gray-life'?hero:clock)??fallback;
  if(!to)return;
  const from=(event.mode==='gray-life'?clock:hero)??undefined;
  const at=from?{x:(to.x+from.x)*.5,y:(to.y+from.y)*.5}:to;
  return {kind:'ritual',cinematic:'cosmicReset',cardId:COSMIC_RESET_ID,at,from,resetTo:to,
    resetMode:event.mode,width:394,signature:'restore',motif:'time',glow:'#a9c8ff',
    core:'#fff5df',accent:'#d9c47e',delay:0,scale:1,seed:54188};
}

export function drawCosmicReset(ctx:CanvasRenderingContext2D,cue:SpellCue,elapsed:number,reduced:boolean,compact:boolean){
  const t=elapsed/(reduced?390:COSMIC_RESET_MS);
  if(t<0||t>=1)return;
  const vw=ctx.canvas?.clientWidth||ctx.canvas?.width||960,vh=ctx.canvas?.clientHeight||ctx.canvas?.height||540;
  const w=Math.min(vw*.84,vh*1.13,compact?330:425),h=w*H/W;
  const x=Math.max(w*.51,Math.min(vw-w*.51,cue.at.x)),y=Math.max(h*.49,Math.min(vh-h*.49,cue.at.y));
  const tone=cue.resetMode==='gray-life'?'#ffe8b2':'#d3e5ff';
  const p=cue.resetTo??cue.at;
  ctx.save();
  if(!reduced&&atlas?.complete&&atlas.naturalWidth===W*COLS){
    const f=Math.floor(t*FRAMES);ctx.globalAlpha=Math.min(1,t*8,(1-t)*7);
    ctx.drawImage(atlas,f%COLS*W,Math.floor(f/COLS)*H,W,H,x-w/2,y-h/2,w,h);
  }else{
    const a=Math.sin(Math.PI*t);
    ctx.globalAlpha=a*.67;ctx.strokeStyle=tone;ctx.lineWidth=1.45;
    const r=compact?22:35;
    ctx.beginPath();ctx.moveTo(p.x-r,p.y);ctx.lineTo(p.x,p.y-r*.7);
    ctx.lineTo(p.x+r,p.y);ctx.lineTo(p.x,p.y+r*.7);ctx.closePath();ctx.stroke();
  }
  const q=reduced?t:(t-.35)/.52;
  if(q>0&&q<1){
    const a=Math.sin(Math.PI*q),r=(compact?23:32)*(reduced?1:.75+q*.50);
    ctx.globalAlpha=.90*a;ctx.strokeStyle=tone;ctx.lineWidth=1.65;
    for(let j=0;j<4;j++){
      const theta=j*TAU/4+Math.PI/4;
      const px=p.x+Math.cos(theta)*r,py=p.y+Math.sin(theta)*r*.8;
      ctx.beginPath();ctx.moveTo(px-4,py);ctx.lineTo(px,py-3);ctx.lineTo(px+4,py);ctx.stroke();
    }
    if(!reduced&&cue.from){
      const from=cue.from;
      for(let j=0;j<(compact?9:16);j++){
        const k=Math.min(1,Math.max(0,q*1.52-j*.038)),b=4*k*(1-k);
        const px=from.x+(p.x-from.x)*k+Math.cos(j*2.399)*b*25;
        const py=from.y+(p.y-from.y)*k-b*(22+j*.7);
        ctx.globalAlpha=a*(j%3?.64:.92);ctx.fillStyle=j%3?tone:'#fffdf6';
        ctx.beginPath();ctx.moveTo(px,py-3);ctx.lineTo(px+2,py);ctx.lineTo(px,py+3);ctx.lineTo(px-2,py);ctx.fill();
      }
    }
  }
  ctx.restore();
}
