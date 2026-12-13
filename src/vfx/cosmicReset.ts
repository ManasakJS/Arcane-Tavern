import { drawLegendaryIntro } from './legendaryRefresh';
import type { GameEvent,PlayerId } from '@/engine';
import type { SpellCue } from './spellShowcase';
import type { Point } from './types';

export const COSMIC_RESET_ID='dec12-gray-029';
export const COSMIC_RESET_MS=2400;
const W=384,H=216,COLS=6,TAU=2*Math.PI, HD_PER=18, HD_COLS=3;
export function warmCosmicReset(_high=false){}

export function cosmicResetTile(frame:number,ready:readonly boolean[]){
  const sheet=Math.floor(frame/HD_PER);
  if(ready[sheet]){
    const f=frame%HD_PER,w=W*2,h=H*2;
    return {sheet,x:f%HD_COLS*w,y:Math.floor(f/HD_COLS)*h,w,h};
  }
  return {sheet:-1,x:frame%COLS*W,y:Math.floor(frame/COLS)*H,w:W,h:H};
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

const unit=(x:number)=>Math.min(1,Math.max(0,x));
function drawResetSeal(ctx:CanvasRenderingContext2D,p:Point,r:number,life:boolean,opacity:number,angle:number){
  ctx.save();
  ctx.translate(p.x,p.y);
  ctx.globalAlpha=opacity;
  ctx.strokeStyle=life?'#ffe3a1':'#baeaff';
  ctx.lineWidth=1.6;
  for(let i=0;i<(life?4:12);i++){
    const th=i*TAU/(life?4:12)+angle;
    ctx.beginPath();
    if(life)ctx.ellipse(0,0,r,r*.79,0,th,th+.88);
    else{ctx.moveTo(Math.cos(th)*r*.84,Math.sin(th)*r*.84);ctx.lineTo(Math.cos(th)*r,Math.sin(th)*r);}
    ctx.stroke();
  }
  ctx.lineWidth=2;
  ctx.beginPath();
  if(life){
    ctx.moveTo(0,r*.38);
    ctx.bezierCurveTo(-r*.82,-r*.05,-r*.48,-r*.58,0,-r*.24);
    ctx.bezierCurveTo(r*.48,-r*.58,r*.82,-r*.05,0,r*.38);
  }else{
    ctx.arc(0,0,r*.77,0,TAU);ctx.moveTo(0,0);
    ctx.lineTo(Math.sin(angle*3)*r*.61,-Math.cos(angle*3)*r*.61);
    ctx.moveTo(0,0);ctx.lineTo(-r*.42,r*.15);
  }
  ctx.stroke();ctx.restore();
}

export function drawCosmicReset(ctx:CanvasRenderingContext2D,cue:SpellCue,elapsed:number,reduced:boolean,compact:boolean){
  const t=elapsed/(reduced?390:COSMIC_RESET_MS);
  if(t<0||t>=1)return;
  const vw=ctx.canvas?.clientWidth||ctx.canvas?.width||960,vh=ctx.canvas?.clientHeight||ctx.canvas?.height||540;
  const w=Math.min(vw*.98,vh*1.48,compact?548:900),h=w*H/W;
  const x=Math.max(w*.50,Math.min(vw-w*.50,cue.at.x)),y=Math.max(h*.50,Math.min(vh-h*.50,cue.at.y));
  const life=cue.resetMode==='gray-life',tone=life?'#ffe6a6':'#a9eaff';
  const p=cue.resetTo??cue.at,center={x,y};
  ctx.save();
  if(!drawLegendaryIntro(ctx,COSMIC_RESET_ID,t,{x,y,w,h},reduced,!compact,unit((1-t)*10))&&!reduced){
    drawResetSeal(ctx,center,w*.13,false,Math.sin(Math.PI*t)*.58,-t*TAU);
  }
  const q=reduced?t:(t-.51)/.47;
  const pull=(t-.15)/.31;
  function sparks(from:Point,to:Point,pct:number,arriving:boolean){
    if(pct<=0||pct>=1)return;
    const total=compact?7:16,visible=Math.sin(Math.PI*pct);
    ctx.fillStyle=arriving?tone:(life?'#aedcff':'#f0bb83');
    for(let j=0;j<total;j++){
      const k=unit(pct*1.3-j*.022),bend=4*k*(1-k);
      const px=from.x+(to.x-from.x)*k+Math.cos(j*2.4)*bend*(compact?15:32);
      const py=from.y+(to.y-from.y)*k-bend*(18+j*.64);
      const r=(arriving?2.6:1.9)*(1+(j%3)*.25);
      ctx.globalAlpha=visible*(j%3?.63:.92);
      ctx.beginPath();ctx.moveTo(px,py-r);ctx.lineTo(px+r*.61,py);ctx.lineTo(px,py+r);ctx.lineTo(px-r*.61,py);ctx.fill();
    }
  }
  if(!reduced){
    if(cue.from)sparks(cue.from,center,pull,false);
    sparks(center,p,(t-.47)/.37,true);
  }
  if(q>0&&q<1){
    const r=(compact?24:39)*(reduced?1:.77+q*.50);
    drawResetSeal(ctx,p,r,life,Math.sin(Math.PI*q)*.95,life?Math.PI/4:-q*TAU*.78);
  }
  ctx.restore();
}
