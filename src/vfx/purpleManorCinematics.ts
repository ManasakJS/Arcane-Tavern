import type { GameState } from '@/engine/types';
import type { Point } from './types';
import { drawEffekseerLayer, prepareEffekseerLayer } from './effekseerSprites';

export const EVANGELINE_VAMPIRE = 'dec13-purple-001';
export const EVANGELINE_HUMAN = 'dec13-purple-002';
export const EVANGELINE_CHAMBER = 'dec13-purple-010';
export const PURPLE_BLACK_HOLE = 'dec13-purple-017';
export const ROTTEN_BLOOD_QUEEN = 'dec13-purple-018';
export const EVANGELINE_FIELD_MS = 1850;
type BoardState = Pick<GameState,'matchId'|'players'>;
export interface EvangelineShift { instanceId: string; intoNight: boolean; }
const evangeline = new Set([EVANGELINE_VAMPIRE, EVANGELINE_HUMAN]);
const TAU = Math.PI * 2;
const clamp = (x:number) => Math.max(0, Math.min(1,x));
const smooth = (x:number) => { const n=clamp(x);return n*n*(3-2*n); };
const mix = (a:number,b:number,t:number) => a+(b-a)*t;

export function evangelineShifts(before:BoardState|null, after:BoardState|null): EvangelineShift[] {
  if (!before || !after || before===after || before.matchId!==after.matchId) return [];
  const shifts:EvangelineShift[]=[];
  for (const side of ['player','ai'] as const) {
    const old=before.players[side].board;
    for (const creature of after.players[side].board) {
      if (!creature || !evangeline.has(creature.cardId)) continue;
      const previous=old.find(c=>c?.instanceId===creature.instanceId);
      if (previous && evangeline.has(previous.cardId) && previous.cardId!==creature.cardId)
        shifts.push({instanceId:creature.instanceId,intoNight:creature.cardId===EVANGELINE_VAMPIRE});
    }
  }
  return shifts;
}

export function preparePurpleManorFx() {
  for (const layer of ['shadow','restore','ward','grain-thorn'] as const) prepareEffekseerLayer(layer);
}
export const evangelineShiftDuration = (reduce:boolean) => reduce ? 350 : 1450;

function glow(ctx: CanvasRenderingContext2D,x:number,y:number,r:number,ink:string,alpha:number) {
  if (r<=0 || alpha<=0) return;
  const g=ctx.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,ink+'ba');g.addColorStop(.42,ink+'51');g.addColorStop(1,ink+'00');
  ctx.save();ctx.globalAlpha=alpha;ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);ctx.restore();
}
function pathLine(ctx:CanvasRenderingContext2D,points:Point[],close=false) {
  if (!points.length) return;
  ctx.beginPath();ctx.moveTo(points[0].x,points[0].y);
  for (const p of points.slice(1)) ctx.lineTo(p.x,p.y);
  if(close)ctx.closePath();
}
function ellipse(ctx:CanvasRenderingContext2D,x:number,y:number,rx:number,ry:number,angle=0,start=0,end=TAU) {
  ctx.beginPath();ctx.ellipse(x,y,Math.max(.1,rx),Math.max(.1,ry),angle,start,end);
}
function diamond(ctx:CanvasRenderingContext2D,x:number,y:number,r:number) {
  pathLine(ctx,[{x,y:y-r},{x:x+r*.62,y},{x,y:y+r},{x:x-r*.62,y}],true);ctx.fill();
}

/** Two joined crescents close at dusk and separate at dawn. Only this instance is marked. */
export function drawEvangelineShift(ctx:CanvasRenderingContext2D,at:Point,age:number,intoNight:boolean,
  compact:boolean,reduce:boolean,vw:number,vh:number) {
  const t=age/evangelineShiftDuration(reduce);
  if(t<0||t>=1)return;
  const r=Math.min(138,vw*.24,vh*.24);
  const fit=Math.sin(Math.PI*t);
  const ink=intoNight?'#ed365e':'#c49af0';
  const light=intoNight?'#ffbdc6':'#fff2d4';
  ctx.save();
  ctx.translate(at.x,at.y);
  glow(ctx,0,0,r,ink,fit*(reduce?.3:.54));
  if(reduce){ctx.restore();return;}
  drawEffekseerLayer(ctx,intoNight?'shadow':'restore',t,0,-r*.12,r*2.24,r*2.08,.72*fit,0,compact,false);
  const dir=intoNight?1:-1;
  const stage=intoNight?smooth(t/.7):1-smooth(t/.74);
  const sides=compact?2:4;
  for(let k=0;k<sides;k++){
    const a=(k%2?1:-1)*(1-stage)*.89 + dir*(t-.5)*.42;
    ctx.save();ctx.rotate(a);ctx.scale(k%2?-1:1,1);
    ctx.globalAlpha=fit*(k<2?.92:.34);
    ctx.strokeStyle=k<2?light:ink;ctx.lineWidth=k<2?1.6:1;
    const w=r*(.62+k*.056), h=r*(.91+k*.03);
    ctx.beginPath();ctx.moveTo(0,-h);
    ctx.bezierCurveTo(-w,h*-.83,-w*.96,h*.77,0,h);
    ctx.bezierCurveTo(-w*.34,h*.51,-w*.39,-h*.47,0,-h);
    ctx.stroke();ctx.restore();
  }
  ctx.fillStyle=light;
  for(let i=0;i<(compact?13:25);i++){
    const theta=i*2.399963+dir*t*1.55;
    const distance=r*(.14+(i%7)/9)*(intoNight?mix(1.24,.46,stage):mix(.45,1.22,1-stage));
    ctx.globalAlpha=fit*(.29 + i%4*.13);
    diamond(ctx,Math.cos(theta)*distance,Math.sin(theta)*distance,1.3+i%3*.67);
  }
  ctx.restore();
}

/** Solely cast decoration: no summoned creature marker and no influence on rules. */
export function drawEvangelineChamber(ctx:CanvasRenderingContext2D,at:Point,age:number,
  compact:boolean,reduce:boolean,vw:number,vh:number) {
  const limit=reduce?340:EVANGELINE_FIELD_MS, t=age/limit;
  if(t<0||t>=1)return;
  const r=Math.min(159, vw*.236, vh*.265), aura=Math.sin(Math.PI*t);
  const open=smooth((t-.2)/.54), close=1-smooth((t-.78)/.2), alpha=smooth(t/.15)*close;
  ctx.save();ctx.translate(at.x,at.y);
  glow(ctx,0,-r*.16,r*1.2,'#bd2754',aura*.59);
  if(reduce){ctx.restore();return;}
  drawEffekseerLayer(ctx,'ward',t,0,-r*.18,r*2.18,r*2.28,aura*.6,0,compact,false);
  ctx.globalAlpha=alpha;
  ctx.strokeStyle='#ebb97f';ctx.lineWidth=2;
  const arch=()=>{
    ctx.beginPath();ctx.moveTo(-r*.60,r*.59);ctx.lineTo(-r*.60,-r*.29);
    ctx.bezierCurveTo(-r*.60,-r*.66,-r*.34,-r*.93,0,-r*1.03);
    ctx.bezierCurveTo(r*.34,-r*.93,r*.60,-r*.66,r*.60,-r*.29);
    ctx.lineTo(r*.60,r*.59);ctx.closePath();
  };
  const velvet=ctx.createLinearGradient(-r*.60,-r*.83,r*.60,r*.71);
  velvet.addColorStop(0,'#290e2bea');velvet.addColorStop(.52,'#b11545ed');velvet.addColorStop(1,'#210713ef');
  ctx.fillStyle=velvet;arch();ctx.fill();
  ctx.save();arch();ctx.clip();
  glow(ctx,0,-r*.20,r*.84,'#fe5576',(.25+.69*open)*alpha);
  for (const sign of [-1,1]) {
    const fold=r*.45*open, x=sign*fold;
    const panel=ctx.createLinearGradient(sign*r*.59,0,x,0);
    panel.addColorStop(0,'#1a0923');panel.addColorStop(.52,'#59132b');panel.addColorStop(1,'#210714');
    pathLine(ctx,[{x:sign*r*.60,y:-r*.98},{x,y:-r*.63},{x,y:r*.58},{x:sign*r*.60,y:r*.61}],true);
    ctx.fillStyle=panel;ctx.fill(); ctx.strokeStyle='#a37159';ctx.lineWidth=1;ctx.stroke();
    for(let j=1;j<(compact?4:7);j++){
      const frac=j/(compact?4:7);
      const xf=mix(x,sign*r*.59,frac);
      ctx.beginPath();ctx.moveTo(xf,-r*.82);ctx.bezierCurveTo(xf-sign*r*.044,-r*.25,xf+sign*r*.09,r*.25,xf,r*.62);
      ctx.strokeStyle=j%2?'#ca567c92':'#170b238a';ctx.lineWidth=j%2?1:2;ctx.stroke();
    }
  }
  ctx.restore();
  arch();ctx.strokeStyle='#dc9a6e';ctx.lineWidth=2.4;ctx.stroke();
  ctx.fillStyle='#ffe0ad';
  for(let i=0;i<(compact?9:16);i++){
    const a=Math.PI+(i/(compact?8:15))*Math.PI;
    diamond(ctx,Math.cos(a)*r*.61,Math.sin(a)*r*.69-r*.32,1.7);
  }
  ctx.globalAlpha=aura*.78;
  ctx.strokeStyle='#e65e8a';ctx.lineWidth=1.2;
  for(let i=0;i<3;i++){const q=clamp(t*1.5-i*.17);ellipse(ctx,0,r*.54,r*(.5+q*.57),r*(.10+q*.13));ctx.stroke();}
  ctx.restore();
}

/** A distinct wine-red gravitational lens over the existing Blender core. */
export function drawPurpleBlackHoleLens(ctx:CanvasRenderingContext2D,at:Point,width:number,elapsed:number,compact:boolean,reduce:boolean) {
  const t=elapsed/(reduce?390:2000);
  if(t<0||t>=1)return;
  const vw=ctx.canvas?.clientWidth || ctx.canvas?.width || 960;
  const vh=ctx.canvas?.clientHeight || ctx.canvas?.height || 540;
  const r=Math.min(vw*.37,vh*.50,Math.max(105,width*.42));
  const alpha=Math.sin(Math.PI*t);
  ctx.save();ctx.translate(at.x,at.y);
  glow(ctx,0,0,r*.5,'#ed4378',alpha*(reduce?.31:.43));
  if(reduce){ctx.restore();return;}
  drawEffekseerLayer(ctx,'shadow',t,0,0,r*2.25,r*1.15,.55*alpha,.15,compact,false);
  for(let ring=0;ring<(compact?3:6);ring++){
    const spin=t*2.8+ring*.7;
    const rr=r*(.31+ring*.093)*(.78+.22*smooth(t/.44));
    ctx.globalAlpha=alpha*(ring<3?.68:.34);
    ctx.strokeStyle=ring%3===0?'#ffcad1':ring%3===1?'#dc437a':'#b483ef';
    ctx.lineWidth=ring<2?1.8:1.05;
    ellipse(ctx,0,0,rr,rr*(ring%2?.34:.45),-.17,spin,spin+Math.PI*(1.11+ring*.05));ctx.stroke();
  }
  ctx.fillStyle='#ffbed0';
  for(let i=0;i<(compact?16:35);i++){
    const spin=i*2.39996+t*(2+(i%5)*.17), wr=r*(.87-i%11*.05)*mix(1.03,.37,smooth(t/.8));
    ctx.globalAlpha=alpha*(.22+(i%5)*.12);
    diamond(ctx,Math.cos(spin)*wr,Math.sin(spin)*wr*.47,1.2+(i%3)*.58);
  }
  ctx.restore();
}
