import type { GameEvent } from '@/engine';
import type { SpellAnchors, SpellCue } from './spellShowcase';

export const TIME_FIELD_ID='glo-clr-gry-03';
export const TIME_FIELD_MS=1820;
const W=448,H=320,COLS=7,FRAMES=42,TAU=2*Math.PI;
let atlas:HTMLImageElement|undefined;
export function warmTimeField(){
  if(atlas||typeof Image==='undefined')return;
  atlas=new Image();atlas.decoding='async';atlas.src=import.meta.env.BASE_URL+'fx/blender-time-field.webp';
}

export function isTimeFieldPhase(event:GameEvent):event is Extract<GameEvent,{type:'CREATURE_PHASED_OUT'}> & {sourceSpellId:typeof TIME_FIELD_ID}{
  return event.type==='CREATURE_PHASED_OUT'&&event.sourceSpellId===TIME_FIELD_ID;
}

export function planTimeFieldImpact(events:readonly GameEvent[], anchors:Pick<SpellAnchors,'board'|'target'>):SpellCue|undefined{
  const phased=events.filter(isTimeFieldPhase);
  if(!phased.length)return;
  const a=anchors.board('player'), b=anchors.board('ai');
  const marks=phased.slice(0,14).flatMap(e=>{
    const p=anchors.target({kind:'MINION',instanceId:e.instanceId});
    return p?[p]:[];
  });
  const at=a&&b?{x:(a.x+b.x)/2,y:(a.y+b.y)/2}:a??b??marks[0];
  if(!at)return;
  return {kind:'wave',cardId:TIME_FIELD_ID,cinematic:'timeField',at,timeMarks:marks,
    width:Math.max(a?.width??0,b?.width??0)||410,
    signature:'rift',motif:'time',glow:'#adcbff',accent:'#bd9df9',core:'#ebf7ff',delay:0,scale:1,seed:93117};
}

export function drawTimeField(ctx:CanvasRenderingContext2D, cue:SpellCue,elapsed:number,reduced:boolean,compact:boolean){
  const t=elapsed/(reduced?390:TIME_FIELD_MS);
  if(t<0||t>=1)return;
  const vw=ctx.canvas?.clientWidth||ctx.canvas?.width||960,vh=ctx.canvas?.clientHeight||ctx.canvas?.height||540;
  const w=Math.min(vw*.96,vh*1.28,Math.max(255,(cue.width??410)*1.08)),h=w*H/W;
  const x=Math.max(w*.5,Math.min(vw-w*.5,cue.at.x)),y=Math.max(h*.51,Math.min(vh-h*.51,cue.at.y));
  ctx.save();
  if(!reduced&&atlas?.complete&&atlas.naturalWidth===W*COLS){
    const f=Math.floor(t*FRAMES);
    ctx.globalAlpha=Math.min(1,t*10,(1-t)*6.5);
    ctx.drawImage(atlas,f%COLS*W,Math.floor(f/COLS)*H,W,H,x-w/2,y-h/2,w,h);
  }else{
    ctx.globalAlpha=Math.sin(t*Math.PI)*.78;ctx.strokeStyle='#b9dcff';ctx.lineWidth=1.5;
    ctx.beginPath();ctx.ellipse(x,y,w*.29,h*.29,0,0,TAU);ctx.stroke();
    ctx.beginPath();ctx.ellipse(x,y,w*.24,h*.23,0,0,TAU);ctx.stroke();
  }
  for(let i=0;i<(cue.timeMarks?.length??0);i++){
    const p=cue.timeMarks![i],q=reduced?t:(t-(i%3)*.029)/.64;
    if(q<=0||q>=1)continue;
    const a=Math.sin(q*Math.PI),r=(compact?19:29)*(reduced?1:1.12-q*.47);
    ctx.globalAlpha=a*.88;ctx.strokeStyle='#d9e7ff';ctx.lineWidth=1.55;
    ctx.beginPath();ctx.ellipse(p.x,p.y,r,r*.78,0,0,TAU);ctx.stroke();
    if(reduced)continue;
    ctx.globalAlpha=a*.73;ctx.strokeStyle='#ab92ff';ctx.beginPath();
    ctx.moveTo(p.x-r*.48,p.y-r*.62);ctx.lineTo(p.x-r*.17,p.y-r*.11);ctx.lineTo(p.x+r*.23,p.y-r*.20);
    ctx.lineTo(p.x+r*.47,p.y+r*.55);ctx.stroke();
    for(let j=0;j<(compact?4:7);j++){
      const theta=j*2.399+i+q,d=r*(.90+q*.72);
      ctx.fillStyle=j%3?'#c4e5ff':'#debcff';
      ctx.fillRect(p.x+Math.cos(theta)*d,p.y+Math.sin(theta)*d*.81-q*10,j%3?1.8:3,j%4?2:4);
    }
  }
  ctx.restore();
}
