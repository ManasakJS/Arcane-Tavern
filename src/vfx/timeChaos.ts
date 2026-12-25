import {drawGrokPrimary} from './grokMotion';
import {drawGrayResult,type GrayResultLine} from './grayResultSummary';
import { drawLegendaryIntro } from './legendaryRefresh';
import type { GameEvent } from '@/engine';
import type { SpellAnchors, SpellCue } from './spellShowcase';
import type { Point } from './types';
import {magicRibbon,magicCurve,magicArrival,temporalVortex,softStep} from './grayMagicMotion';
import {drawGrayV2Sprite,warmGrayV2Cinematic} from './grayV2Cinematic';

export const TIME_CHAOS_ID='dec12-gray-059';
export const TIME_CHAOS_MS=2700;
const W=448,H=320,TAU=2*Math.PI;
export type ChaosMark={at:Point;wave:number;grave:boolean};
export function warmTimeChaos(){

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
  const boardCount=waves.flat().filter(t=>t.zone==='BOARD').length,graveCount=waves.flat().filter(t=>t.zone==='GRAVE').length;
  const grayResult:GrayResultLine[]=[[`เกิด ${waves.length} ระลอก`,`${waves.length} waves resolved`],[`นำออกจากสนาม ${boardCount} ตัว · สุสาน ${graveCount} ใบ`,`Exile ${boardCount} creatures · ${graveCount} grave cards`]];
  return {grayResult,kind:'wave',cardId:TIME_CHAOS_ID,cinematic:'timeChaos',at,width:Math.max(a?.width??0,b?.width??0)||445,
    chaosMarks,chaosWaves:waves.length,signature:'rift',motif:'time',glow:'#a9b8f2',accent:'#c8b8ee',
    core:'#f4f5ff',delay:0,scale:1,seed:34901};
}

export function drawTimeChaos(ctx:CanvasRenderingContext2D,cue:SpellCue,elapsed:number,reduced:boolean,compact:boolean){
  const waves=cue.chaosWaves??0,motion=reduced||!waves?390:TIME_CHAOS_MS,t=elapsed/motion;
  if(t<0)return;
  if(t>=1){drawGrayResult(ctx,cue.grayResult,elapsed,motion,reduced);return;}
  const vw=ctx.canvas?.clientWidth||ctx.canvas?.width||960,vh=ctx.canvas?.clientHeight||ctx.canvas?.height||540;
  const w=Math.min(vw*.96,vh*1.25,Math.max(260,(cue.width??445)*1.04)),h=w*H/W;
  const x=Math.max(w*.5,Math.min(vw-w*.5,cue.at.x)),y=Math.max(h*.51,Math.min(vh-h*.51,cue.at.y));
  ctx.save();
  if(!(waves&&(drawGrokPrimary(ctx,'chaos',{x,y},w,elapsed,motion,reduced,cue)||drawLegendaryIntro(ctx,'dec12-gray-059',t,{x,y,w,h},reduced,!compact,Math.min(1,t*10,(1-t)*6.5))))) {
    ctx.globalAlpha=Math.sin(t*Math.PI)*.75;ctx.strokeStyle='#a7b5dd';ctx.lineWidth=1.6;
    ctx.beginPath();ctx.moveTo(x-20,y-18);ctx.lineTo(x-5,y-3);ctx.lineTo(x+9,y-10);
    ctx.lineTo(x+20,y+20);ctx.stroke();
  }
  const last=Math.max(1,waves-1),r=Math.min(w*.33,h*.46),fade=Math.min(1,t*7,(1-t)*6);
  warmGrayV2Cinematic();
  if(!reduced&&waves){
    ctx.save();ctx.translate(x,y);ctx.globalAlpha=fade*.78;temporalVortex(ctx,r,t,fade,compact,true);
    drawGrayV2Sprite(ctx,'portal',0,0,r*.85,t*TAU*.65,1,.82);ctx.restore();
  }
  for(let wave=0;wave<waves;wave++){
    const q=reduced?t:(t-.18-wave/last*.52)/.28;
    if(q<=0||q>=1)continue;
    magicArrival(ctx,{x,y},r*(.45+q*.35),q,fade,wave%2?'#cca9f4':'#9abfff',compact);
  }
  for(const {at:p,wave,grave} of cue.chaosMarks??[]){
    const q=reduced?t:(t-.18-wave/last*.52)/.37;
    if(q<=0||q>=1)continue;
    const a=softStep(q),color=grave?'#c6a0f6':'#b2d6ff';
    magicArrival(ctx,p,r*.27,q,fade,color,compact);
    if(reduced)continue;
    const curve=magicCurve(p,{x,y},(wave%2?1:-1)*r*.62);
    magicRibbon(ctx,curve,Math.max(0,a-.36),a,r*.038,fade*Math.sin(Math.PI*q),color,compact?14:24);
    const head=curve(a);drawGrayV2Sprite(ctx,grave?'ticket':'portal',head.x,head.y,r*.16*(1-a*.7),a*TAU*.65,1,Math.sin(Math.PI*q)*fade);
  }
  ctx.restore();
  drawGrayResult(ctx,cue.grayResult,elapsed,motion,reduced);
}
