import type { CardColor } from '@/engine';
import type { Point } from './types';
import { drawStrikeMotes } from './strikeParticles';
import { drawFlameImpact, drawFlameRing, drawFlameSparks, drawFlameSprite } from './flameSparks';

export const COLOR_ATTACK_COLORS = ['WHITE','BLUE','BLACK','RED','GREEN','COLORLESS'] as const;
export const ALL_COLOR_ATTACK_COLORS = ['YELLOW','WHITE','BLUE','BLACK','RED','GREEN','GRAY','COLORLESS','MULTI'] as const;
export const COLOR_CONTACT_MS = 190;
export const COLOR_EFFECT_MS = 670;
const TAU = Math.PI * 2;

const styles = {
  YELLOW: {cell:0,kind:'sun-cleave', core:'#fefce8', edge:'#facc15', shadow:'#ca8a04'},
  WHITE: {cell:0,kind:'solar-slash', core:'#fffdf0', edge:'#ffd469', shadow:'#e99938'},
  BLUE: {cell:1,kind:'frost-cyclone', core:'#edfcff', edge:'#8ddcff', shadow:'#367aff'},
  BLACK: {cell:2,kind:'shadow-rake', core:'#f8ddff', edge:'#c18aff', shadow:'#6d2bd9'},
  RED: {cell:3,kind:'ember-volley', core:'#fff2b5', edge:'#ff933e', shadow:'#ef4626'},
  GREEN: {cell:4,kind:'thorn-claw', core:'#eeffc3', edge:'#a3f266', shadow:'#24aa5a'},
  GRAY: {cell:5,kind:'chrono-pulse', core:'#f8fafc', edge:'#cbd5e1', shadow:'#6366f1'},
  COLORLESS: {cell:5,kind:'iron-impact', core:'#feecd1', edge:'#dcb489', shadow:'#bd7951'},
  MULTI: {cell:0,kind:'prismatic-surge', core:'#fffdf5', edge:'#f4cf75', shadow:'#818cf8'},
} as const satisfies Record<CardColor, {cell:number;kind:string;core:string;edge:string;shadow:string}>;

export function getColorAttackStyle(color: CardColor | undefined) {
  return styles[color ?? 'COLORLESS'] ?? styles.COLORLESS;
}

const clamp = (n:number) => Math.max(0,Math.min(1,n));
const mix = (a:number,b:number,t:number) => a+(b-a)*t;
const smooth = (t:number) => t*t*(3-2*t);

export function getColorAttackSize(damage:number, light:boolean) {
  return (112 + Math.min(6, Math.max(0,damage)) * 13) * (light ? .73 : 1);
}

export function getColorAttackFrame(color:CardColor, from:Point, to:Point, ms:number) {
  const warm = clamp(ms/COLOR_CONTACT_MS), cool = clamp((ms-COLOR_CONTACT_MS)/(COLOR_EFFECT_MS-COLOR_CONTACT_MS));
  const travel = color === 'RED' ? warm*warm : smooth(warm);
  const side = color==='BLUE' ? -1 : color==='BLACK' ? 1 : color==='MULTI' ? Math.cos(travel*TAU)*.65 : 0;
  const dx=to.x-from.x, dy=to.y-from.y, dist=Math.max(1,Math.hypot(dx,dy));
  const bend=side*Math.sin(Math.PI*travel)*Math.min(36,dist*.15);
  const center= ms >= COLOR_CONTACT_MS ? to : {x:mix(from.x,to.x,travel)-dy/dist*bend,y:mix(from.y,to.y,travel)+dx/dist*bend};
  return {center,warm,cool,alpha:ms>=COLOR_CONTACT_MS ? (1-cool)**1.25 : clamp(warm*2),angle:Math.atan2(dy,dx)};
}

export function getCreatureStrikeMotion(color:CardColor,dx:number,dy:number,baseRotate:number) {
  const n=Math.max(1,Math.hypot(dx,dy)), ux=dx/n,uy=dy/n;
  const melee=color==='YELLOW'||color==='WHITE'||color==='GREEN'||color==='COLORLESS'||color==='MULTI';
  const strike=color==='MULTI' ? Math.max(0,n-28) : melee ? Math.max(0,n-32) : Math.min(23,n*.15);
  const prep=color==='COLORLESS'||color==='GRAY'?14:color==='MULTI'?11:9;
  return {
    x:[0,-ux*prep,ux*strike,0],
    y:[0,-uy*prep+(color==='BLUE'||color==='BLACK'?-12:0),uy*strike,0],
    rotate:[baseRotate,baseRotate+(color==='WHITE'||color==='YELLOW'?-10:color==='BLACK'?7:color==='MULTI'?-7:0),baseRotate+(color==='MULTI'?4:0),baseRotate],
    scale:[1,1.06,melee?1.12:1.03,1],
  };
}

type Props={color:CardColor;from:Point;to:Point;damage:number;ms:number;light:boolean;art?:CanvasImageSource|null;clawArt?:CanvasImageSource|null;flameArt?:HTMLImageElement|null;flameRing?:CanvasImageSource|null};

export function drawColorStrike(ctx:CanvasRenderingContext2D, {color,from,to,damage,ms,light,art,clawArt,flameArt,flameRing}:Props) {
  const style=getColorAttackStyle(color);
  const f=getColorAttackFrame(color,from,to,ms);
  if(f.alpha<=0)return;
  const hit=ms>=COLOR_CONTACT_MS;
  const size=getColorAttackSize(damage,light);
  const {x,y}=f.center;
  if(color==='RED') {
    drawFlameSparks(ctx,from,to,ms,damage,light,COLOR_CONTACT_MS);
    if(flameArt) drawFlameSprite(ctx,flameArt,from,to,ms,damage,light,COLOR_CONTACT_MS);
    if(hit) {
      const sinceImpact=ms-COLOR_CONTACT_MS;
      if(flameRing) drawFlameRing(ctx,flameRing,to,sinceImpact,size);
      drawFlameImpact(ctx,to,f.angle,sinceImpact,size,light);
    }
  }
  ctx.save();
  ctx.translate(x,y);
  ctx.lineCap='round';
  const stroke=(line:string,w:number,alpha:number)=>{
    ctx.strokeStyle=line;ctx.lineWidth=w;ctx.globalAlpha=clamp(alpha*f.alpha);ctx.stroke();
  };
  const ellipse=(x0:number,y0:number,rx:number,ry:number,tilt:number,first=0,last=TAU)=>{
    ctx.beginPath();ctx.ellipse(x0,y0,Math.max(.1,rx),Math.max(.1,ry),tilt,first,last);
  };

  // Rotate or travel the generated sprite with the strike, rather than stamp it on the whole board.
  const useClawArt = !!clawArt && (color==='BLACK'||color==='GREEN');
  const sprite = useClawArt ? clawArt : art;
  if (sprite && color!=='RED' && color!=='MULTI' && (hit || color==='BLUE' || color==='WHITE')) {
    const raw=sprite as {width:number;height:number;naturalWidth?:number;naturalHeight?:number;complete?:boolean};
    const isReady = !('complete' in raw) || Boolean(raw.complete);
    const cols=useClawArt?2:3, rows=useClawArt?1:2;
    const w=(raw.naturalWidth??raw.width)/cols, h=(raw.naturalHeight??raw.height)/rows;
    if (isReady && w > 0 && h > 0) {
      const cell=useClawArt?(color==='BLACK'?0:1):style.cell;
      const sz=size*(hit ? .78+f.cool*.57 : .34+f.warm*.46)*(useClawArt?1.08:1);
      const fit=Math.max(w,h);
      const drawW=sz*w/fit,drawH=sz*h/fit;
      const direction=color==='BLUE'?f.warm*1.3+f.cool*1.4:color==='WHITE'?f.angle+Math.PI*.19:0;
      ctx.save();ctx.rotate(direction);
      ctx.globalCompositeOperation='source-over';
      ctx.globalAlpha=f.alpha*(hit ? .92 : .7);
      ctx.drawImage(sprite,(cell%cols)*w,Math.floor(cell/cols)*h,w,h,-drawW/2,-drawH/2,drawW,drawH);
      ctx.restore();
    }
  }

  ctx.globalCompositeOperation='lighter';
  ctx.shadowBlur=light?0:6;ctx.shadowColor=style.shadow;
  if (color==='WHITE') {
    const end=-1.4+2.7*f.warm;
    ellipse(0,0,size*.44,size*.25,f.angle,-1.45,end);
    stroke(style.edge,light?3:5,.75);
    stroke(style.core,1.5,.87);
    if(hit){ellipse(0,0,size*(.18+.2*f.cool),size*(.11+.2*f.cool),-.2);stroke(style.edge,1.3,.5);}
  } else if (color==='BLUE') {
    for(let k=0;k<(light?1:3);k++){
      const q=f.warm*2.9+f.cool*1.8+k*TAU/3;
      ellipse(0,0,size*(.2+.2*f.cool),size*(.1+.09*f.cool),q,-.55,1.5);
      stroke(k===0?style.core:style.edge,k===0?2.4:1.7,.72);
    }
  } else if (color==='BLACK'||color==='GREEN') {
    ctx.rotate(color==='BLACK' ? -.60 : -.59+f.cool*.15);
    for(let k=-1;k<=1;k++){
      const draw=clamp((f.warm-.28-k*.13)/.46);
      if(draw<=0)continue;
      const left=-size*.28, right=left+size*.57*draw, mid=(left+right)/2, centerY=k*11;
      const bladeWidth=(light?2.3:4.6)*Math.sin(draw*Math.PI*.52);
      ctx.beginPath();ctx.moveTo(left,centerY+7);
      ctx.quadraticCurveTo(mid,centerY-bladeWidth-6,right,centerY-8);
      ctx.quadraticCurveTo(mid,centerY+bladeWidth,left,centerY+7);ctx.closePath();
      ctx.fillStyle=style.edge;ctx.globalAlpha=(useClawArt && hit?.33:.62)*draw*f.alpha;ctx.fill();
      ctx.beginPath();ctx.moveTo(left+3,centerY+6);
      ctx.quadraticCurveTo(mid,centerY-3,right,centerY-8);
      stroke(style.core,1,(useClawArt && hit?.38:.77)*draw);
    }
  } else if (color==='RED') {
    // Launch and travel come from the individual embers; impact motes use the shared particles.
  } else if (color==='MULTI') {
    const end = -1.35 + 2.75 * f.warm;
    ellipse(0,0,size*.45,size*.24,f.angle,-1.4,end);
    stroke('#f4cf75',light?2.8:4.6,.78);
    ellipse(0,0,size*.38,size*.21,f.angle+Math.PI*.32,-1.2,end);
    stroke('#818cf8',light?2.2:3.6,.72);
    stroke(style.core,1.6,.9);
    if (hit) {
      ellipse(0,0,size*(.18+.24*f.cool),size*(.12+.22*f.cool),f.cool*1.4);
      stroke('#7dd3fc',1.8,.62);
      ellipse(0,0,size*(.14+.16*f.cool),size*(.14+.16*f.cool),0);
      stroke('#f4cf75',1.5,.68);
    }
  } else if (hit) {
    const r=size*(.1+f.cool*.42);
    ellipse(0,size*.14,r,r*.30,0);stroke(style.edge,3,.8);
    ellipse(0,size*.14,r*.72,r*.24,0);stroke(style.core,1.5,.8);
  }
  if(hit) drawStrikeMotes(ctx,color,style,size,f.cool,damage,light);
  ctx.restore();
}
