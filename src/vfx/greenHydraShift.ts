import { HYDRA_QUEEN_NIGHT, isHydraQueenForm } from '@/engine/greenHydraQueen';
import type { GameState } from '@/engine/types';
import type { EresaShift } from './eresaShift';
import type { Point } from './types';
import { drawEffekseerLayer, prepareEffekseerLayer } from './effekseerSprites';

type BoardState=Pick<GameState,'matchId'|'players'>;
export function hydraQueenShifts(previous:BoardState|null,next:BoardState|null):EresaShift[] {
  if (!previous||!next||previous===next||previous.matchId!==next.matchId) return [];
  return (['player','ai'] as const).flatMap(side=>next.players[side].board.flatMap(m=>{
    if(!m||!isHydraQueenForm(m.cardId))return [];
    const old=previous.players[side].board.find(o=>o?.instanceId===m.instanceId);
    return old&&isHydraQueenForm(old.cardId)&&old.cardId!==m.cardId
      ?[{instanceId:m.instanceId,intoNight:m.cardId===HYDRA_QUEEN_NIGHT}]:[];
  }));
}
export function warmHydraQueenShift() {
  prepareEffekseerLayer('named-roots');prepareEffekseerLayer('growth');prepareEffekseerLayer('shadow');
}
export const hydraQueenShiftDuration=(reduce:boolean)=>reduce?340:1680;
const clamp=(n:number)=>Math.max(0,Math.min(1,n));
export function drawHydraQueenShift(
  ctx:CanvasRenderingContext2D,at:Point,age:number,intoNight:boolean,low:boolean,reduce:boolean,vw:number,vh:number,
) {
  const t=age/hydraQueenShiftDuration(reduce);
  if(t<0||t>=1)return;
  const width=Math.min(vw*.58,vh*.73,470);
  const envelope=Math.sin(Math.PI*t);
  const green=intoNight?'#67c69b':'#a7ff86', amber=intoNight?'#6b55c8':'#efd28a';
  ctx.save();ctx.translate(at.x,at.y);
  // Stable asymmetric green rim distinguishes this rite from a damage or poison cue.
  const r=width*.42;
  const light=ctx.createRadialGradient(0,0,0,0,0,r);
  light.addColorStop(0,amber);light.addColorStop(.44,green);light.addColorStop(1,'transparent');
  ctx.globalAlpha=envelope*(reduce?.22:.38);ctx.fillStyle=light;ctx.fillRect(-r,-r,r*2,r*2);
  ctx.restore();
  if(reduce)return;
  drawEffekseerLayer(ctx,'named-roots', t,at.x,at.y+r*.08,width,width*.72,envelope*.96,intoNight?0:Math.PI,low,!low);
  drawEffekseerLayer(ctx,intoNight?'shadow':'growth',clamp((t-.12)/.88),at.x,at.y-r*.30,width*.73,width*.85,envelope*.84,0,low,!low);
  // Three engraved snake-like crests rise from the roots in sequence, then peel into sparks.
  ctx.save();ctx.translate(at.x,at.y);ctx.globalCompositeOperation='lighter';
  ctx.lineCap='round';ctx.lineJoin='round';
  for(let crest=0;crest<3;crest++) {
    const local=clamp((t-.10-crest*.055)/.82);if(local<=0||local>=1)continue;
    const flip=intoNight?-1:1;
    const point=(u:number)=>[(crest-1)*r*.50+Math.sin(u*6+crest)*r*.14,
      (-u*r*.95*(crest===1?1.25:1)-r*(local-.30)*.38)*flip];
    const a=Math.sin(Math.PI*local)*envelope;
    ctx.globalAlpha=a*.83;ctx.strokeStyle=green;ctx.lineWidth=low?1.3:2.4;
    ctx.beginPath();ctx.moveTo((crest-1)*r*.38,0);
    const cap=Math.min(1,local*2.0);
    for(let n=0;n<=12;n++){const [x,y]=point(n/12*cap);ctx.lineTo(x,y);}
    ctx.stroke();
    const [x,y]=point(cap);ctx.strokeStyle=amber;
    ctx.beginPath();ctx.moveTo(x-r*.11,y+r*.02*flip);ctx.lineTo(x,y-r*.08*flip);ctx.lineTo(x+r*.11,y+r*.02*flip);ctx.stroke();
    ctx.fillStyle=amber;
    for(let n=0;n<(low?7:20);n++){
      const theta=n*2.399+crest;const reach=r*(.12+(n%7)*.055)*local;
      const px=x+Math.cos(theta)*reach,py=y+Math.sin(theta)*reach-local*r*.26*flip;
      const sz=(n%4===0?3:1.4)*(.4+.6*envelope);
      ctx.globalAlpha=a*(1-local)*(.4+(n%5)*.115);
      ctx.beginPath();ctx.moveTo(px,py-sz);ctx.lineTo(px+sz*.55,py);ctx.lineTo(px,py+sz);ctx.lineTo(px-sz*.55,py);ctx.closePath();ctx.fill();
    }
  }
  ctx.restore();
}
