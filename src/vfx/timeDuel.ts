import { drawEffekseerLayer,prepareEffekseerLayer } from './effekseerSprites';
import type { GameEvent } from '@/engine';
import type { SpellAnchors,SpellCue } from './spellShowcase';
import type { Point } from './types';

export const TIME_DUEL_ID='dec12-gray-033';
export const TIME_DUEL_MS=1850;
export const TIME_DUEL_IMPACT_MS=595;
export type DuelDeckMark={at:Point;count:number};
const W=448,H=320,COLS=7,FRAMES=42,TAU=2*Math.PI;
let atlas:HTMLImageElement|undefined;
export function warmTimeDuel(){
  if(typeof Image==='undefined')return;
  prepareEffekseerLayer('clock');
  prepareEffekseerLayer('named-watch');
  prepareEffekseerLayer('grain-clock');
  if(atlas)return;
  atlas=new Image();atlas.decoding='async';atlas.src=import.meta.env.BASE_URL+'fx/blender-duel-beyond-time.webp';
}

export function planTimeDuel(cast:Extract<GameEvent,{type:'SPELL_CAST'}>,anchors:SpellAnchors,events:readonly GameEvent[]):SpellCue|undefined{
  const a=anchors.board('player'),b=anchors.board('ai');
  const at=a&&b?{x:(a.x+b.x)*.5,y:(a.y+b.y)*.5}:a??b??anchors.hero(cast.playerId);
  if(!at)return;
  const heroMarks:Point[]=[],deckMarks:DuelDeckMark[]=[];
  const start=events.findIndex(e=>e.id===cast.id);
  for(let i=start+1;start>=0&&i<events.length;i++){
    const e=events[i];
    if(e.type==='SPELL_CAST'||e.type==='CARD_PLAYED')break;
    if(e.type==='HERO_HP_RESET'){
      const p=anchors.hero(e.playerId);
      if(p)heroMarks.push(p);
    }
    if(e.type==='EXILE_TIMELINE_RESTORED'){
      for(const side of ['player','ai'] as const){
        const count=e.returned[side],p=count?anchors.deck?.(side):null;
        if(p&&count>0)deckMarks.push({at:p,count});
      }
      break;
    }
  }
  return {kind:'ritual',cinematic:'timeDuel',cardId:TIME_DUEL_ID,at,width:Math.max(a?.width??0,b?.width??0)||445,
    duelHeroMarks:heroMarks,duelDeckMarks:deckMarks,signature:'restore',motif:'time',
    glow:'#a3c9ff',accent:'#c1a0f3',core:'#f2ebff',delay:0,scale:1,seed:91231};
}

export function drawTimeDuel(ctx:CanvasRenderingContext2D,cue:SpellCue,elapsed:number,reduced:boolean,compact:boolean){
  const t=elapsed/(reduced?390:TIME_DUEL_MS);
  if(t<0||t>=1)return;
  const vw=ctx.canvas?.clientWidth||ctx.canvas?.width||960,vh=ctx.canvas?.clientHeight||ctx.canvas?.height||540;
  const w=Math.min(vw*.96,vh*1.27,Math.max(270,(cue.width??445)*1.04)),h=w*H/W;
  const x=Math.max(w*.50,Math.min(vw-w*.5,cue.at.x)),y=Math.max(h*.5,Math.min(vh-h*.5,cue.at.y));
  ctx.save();
  if(!reduced){
    // The existing native Effekseer clock bake is projected on the broken arena floor.
    const ring=(t-.10)/.89;
    drawEffekseerLayer(ctx,'clock',ring,x,y+h*.12,w*.91,h*.60,.54,-.10,compact,false);
  }
  if(!reduced&&atlas?.complete&&atlas.naturalWidth===W*COLS){
    const f=Math.floor(t*FRAMES);ctx.globalAlpha=Math.min(1,t*10,(1-t)*6.5);
    ctx.drawImage(atlas,f%COLS*W,Math.floor(f/COLS)*H,W,H,x-w/2,y-h/2,w,h);
  }else{
    ctx.globalAlpha=Math.sin(Math.PI*t)*.52;ctx.strokeStyle='#9cc3eb';ctx.lineWidth=1.4;
    ctx.beginPath();ctx.moveTo(x-w*.06,y+h*.12);ctx.lineTo(x+w*.024,y+h*.011);
    ctx.lineTo(x-w*.026,y-h*.043);ctx.lineTo(x+w*.045,y-h*.14);ctx.stroke();
  }
  if(!reduced){
    const wind=(t-.16)/.72;
    if(wind>0&&wind<1){
      const alpha=Math.sin(wind*Math.PI);
      const cy=y-h*.105, size=Math.min(w*.61, h*.85);
      // Reverse the original Effekseer dial sequence. Clip at display time so
      // each fragment can peel away from the center of the existing rift.
      const parts=compact?2:3;
      for(let i=0;i<parts;i++){
        const a=i*TAU/parts +wind*.49,span=TAU/parts;
        const mid=a+span/2, gap=size*(.014+wind*.070);
        const cx=x+gap*Math.cos(mid), dy=cy+gap*Math.sin(mid);
        ctx.save();
        ctx.beginPath();ctx.moveTo(cx,dy);
        ctx.arc(cx,dy,size*.7,a+.035,a+span-.035);
        ctx.closePath();ctx.clip();
        drawEffekseerLayer(ctx,'named-watch',1-wind,cx,dy,size,size,alpha*.86,-wind*.92,compact,false);
        ctx.restore();
      }
      drawEffekseerLayer(ctx,'grain-clock',1-wind,x,cy+h*.02,size*1.14,size*.97,alpha*.77,wind*1.02,compact,false);
    }
  }
  const q=reduced?t:(t-.32)/.60;
  if(q>0&&q<1){
    const alpha=Math.sin(Math.PI*q);
    for(const p of cue.duelHeroMarks??[]){
      const r=(compact?21:29)*(reduced?1:.77+q*.38);
      ctx.globalAlpha=alpha*.8;ctx.strokeStyle='#e1e5fb';ctx.lineWidth=1.5;
      for(let j=0;j<4;j++){
        const a=j*TAU/4+Math.PI/4;
        ctx.beginPath();ctx.ellipse(p.x,p.y,r,r*.76,0,a,a+.53);ctx.stroke();
      }
    }
    if(!reduced)for(const {at:p,count} of cue.duelDeckMarks??[]){
      for(let j=0;j<Math.min(compact?3:5,count);j++){
        const k=Math.max(0,Math.min(1,q*1.18-j*.052)),b=4*k*(1-k);
        const px=x+(p.x-x)*k+b*(j%2?1:-1)*(7+j*4),py=y+(p.y-y)*k-b*(16+j*5);
        ctx.globalAlpha=alpha*.77;ctx.strokeStyle=j%2?'#bfa5f3':'#c5e6ff';ctx.lineWidth=1.25;
        ctx.beginPath();ctx.moveTo(px-4,py-5);ctx.lineTo(px+3,py-6);
        ctx.lineTo(px+4,py+4);ctx.lineTo(px-3,py+5);ctx.closePath();ctx.stroke();
      }
    }
  }
  ctx.restore();
}
