import {drawGrokPrimary} from './grokMotion';
import type { GameEvent } from '@/engine/events';
import type { Point } from './types';
import type { SpellCue, SpellAnchors } from './spellShowcase';
import pillarArt from './infernal-pillar.webp';

export const INFERNAL_PILLARS_ID='gbr-v2-red-132';
export const INFERNAL_PILLAR_MS=920;
export const INFERNAL_PILLAR_REDUCED_MS=380;
export const INFERNAL_PILLAR_RISE_MS=120;
export type PillarEvent=Extract<GameEvent,{type:'INFERNAL_PILLAR_ERUPTED'}>;
export type PillarMark={index:number;power:number};
let pillar:HTMLImageElement|undefined;
export function warmInfernalPillar(){
  if(pillar||typeof Image==='undefined')return;
  pillar=new Image();pillar.decoding='async';pillar.src=pillarArt;
}
export function planInfernalPillar(event:PillarEvent,anchors:Pick<SpellAnchors,'slot'|'board'>):SpellCue|undefined{
  const row=anchors.board(event.ownerId);
  const at=anchors.slot?.(event.ownerId,event.slotIndex)??(row?{x:row.x+(event.slotIndex-3)*row.width/7,y:row.y}:null);
  if(!at)return;
  const first=anchors.slot?.(event.ownerId,0),last=anchors.slot?.(event.ownerId,6);
  const spacing=first&&last&&Math.abs(first.x-last.x)>12?Math.abs(first.x-last.x)/6:(row?.width??490)/7;
  return {kind:'wave',cinematic:'infernalPillar',cardId:INFERNAL_PILLARS_ID,at,width:spacing,pillarMark:{index:event.index,power:event.power},
    delay:0,scale:1,signature:'surge',motif:'fire',glow:'#d72c12',accent:'#ffac31',core:'#fff0b3',seed:event.index+132};
}
const clamp=(n:number)=>Math.max(0,Math.min(1,n));
const smooth=(n:number)=>{const t=clamp(n);return t*t*(3-2*t);};
const rand=(n:number)=>{const v=Math.sin(n*127.1+311.7)*43758.5453;return v-Math.floor(v);};
export function drawInfernalPillar(ctx:CanvasRenderingContext2D,at:Point,spacing:number,mark:PillarMark,elapsed:number,compact:boolean,reduced:boolean){
  warmInfernalPillar();
  const duration=reduced?INFERNAL_PILLAR_REDUCED_MS:INFERNAL_PILLAR_MS;
  if(elapsed<0||elapsed>=duration)return;
  const t=elapsed/duration,power=clamp(mark.power/12);
  const viewportW=ctx.canvas?.clientWidth||ctx.canvas?.width||960,viewportH=ctx.canvas?.clientHeight||ctx.canvas?.height||540;
  const w=Math.min(viewportW*.21,Math.max(22,spacing*(.77+.22*power)));
  const floor=Math.max(18,Math.min(viewportH-21,at.y+w*.18));
  const h=Math.max(18,Math.min(viewportH*.41,floor-5,w*(1.95+.9*power)));
  const x=Math.max(w*.5,Math.min(viewportW-w*.5,at.x));
  const rise=reduced?1:smooth(elapsed/INFERNAL_PILLAR_RISE_MS);
  const fade=reduced?1-smooth((t-.66)/.34):smooth(t/.06)*(1-smooth((t-.56)/.44));
  ctx.save();ctx.translate(x,floor);ctx.globalAlpha=fade;
  // Ground light is compact so neighbouring slots and cards remain readable.
  ctx.save();ctx.scale(1,.30);
  const g=ctx.createRadialGradient(0,0,0,0,0,w*.83);
  g.addColorStop(0,'#fff3a8c0');g.addColorStop(.34,'#ff711786');g.addColorStop(1,'#ff321000');
  ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,0,w*.83,0,Math.PI*2);ctx.fill();ctx.restore();
  if(drawGrokPrimary(ctx,'pillars',{x:0,y:-h*.43},h*1.85,elapsed,duration,reduced,mark)){ /* actual slot and power remain native */ }else if(pillar?.complete&&pillar.naturalWidth){
    // Reveal the generated floor seal first, then the full column rises directly from it.
    ctx.save();ctx.beginPath();ctx.rect(-w*.64,-h*(.22+.78*rise),w*1.28,h*(.35+.78*rise));ctx.clip();
    const sway=reduced?0:Math.sin(t*15+mark.index)*w*.018;
    ctx.drawImage(pillar,-w*.5+sway,-h,w,h*1.10);ctx.restore();
  }else{
    // Cold cache or image failure fallback, with the same height and timing.
    const heat=ctx.createLinearGradient(0,0,0,-h*rise);
    heat.addColorStop(0,'#ffcf55');heat.addColorStop(.5,'#f85416');heat.addColorStop(1,'#b9211000');
    ctx.fillStyle=heat;ctx.beginPath();ctx.moveTo(-w*.34,0);
    ctx.bezierCurveTo(-w*.62,-h*.22,w*.16,-h*.59*rise,0,-h*rise);
    ctx.bezierCurveTo(w*.5,-h*.55*rise,w*.22,-h*.18,w*.34,0);ctx.closePath();ctx.fill();
  }
  if(!reduced){
    for(let i=0;i<(compact?5:10);i++){
      const p=(rand(i+mark.index*17)+t*.8)%1;
      const px=(rand(i*13+mark.index)-.5)*w*(1.15+p*.35),py=-p*h*rise;
      ctx.globalAlpha=fade*Math.sin(Math.PI*p)*.85;ctx.strokeStyle=i%2?'#ff932f':'#fff6b7';
      ctx.lineWidth=compact?1:1.7;ctx.beginPath();ctx.moveTo(px,py);ctx.lineTo(px+w*.022,py-h*.055);ctx.stroke();
    }
  }
  ctx.globalAlpha=fade;
  const label=String(mark.index+1).padStart(2,'0')+'/14';
  const font=Math.max(9,Math.min(15,w*.25));
  ctx.font='800 '+font+'px system-ui,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
  const textW=Math.max(30,font*3.4),textH=font*1.45;
  ctx.beginPath();ctx.roundRect(-textW/2,3,textW,textH,4);ctx.fillStyle='#260b08e8';ctx.fill();ctx.strokeStyle='#ffb04b';ctx.lineWidth=1;ctx.stroke();
  ctx.fillStyle='#ffe5a5';ctx.fillText(label,0,3+textH/2);
  ctx.restore();
}
