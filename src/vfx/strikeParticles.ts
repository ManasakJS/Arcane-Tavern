import type { CardColor } from '@/engine';

const TAU=Math.PI*2;
const clamp=(x:number)=>Math.min(1,Math.max(0,x));
const smooth=(x:number)=>x*x*(3-2*x);
const visual = {
  YELLOW: { spread:.40, gravity:6, lift:10 },
  WHITE: { spread:.39, gravity:3, lift:5 },
  BLUE: { spread:.45, gravity:17, lift:4 },
  BLACK: { spread:.32, gravity:1, lift:23 },
  RED: { spread:.41, gravity:4, lift:19 },
  GREEN: { spread:.37, gravity:12, lift:12 },
  GRAY: { spread:.42, gravity:10, lift:14 },
  COLORLESS: { spread:.40, gravity:46, lift:5 },
  MULTI: { spread:.44, gravity:7, lift:18 },
} satisfies Record<CardColor,{spread:number;gravity:number;lift:number}>;

export function getStrikeMoteCount(damage:number, low:boolean) {
  return low ? 7 : damage>=5 ? 21 : 14;
}

export function getStrikeMote(color:CardColor, i:number, count:number, force:number, progress:number) {
  const theme=visual[color];
  const delay=(i%4)*.031;
  const t=clamp((progress-delay)/(.78-.019*(i%5)));
  const a=(i+.19*(i%3))/count*TAU+.33;
  const speed=.56+(i%6)*.12;
  const radius=force*theme.spread*speed*(1-(1-t)**2.5);
  const drift=Math.sin(t*Math.PI)*(i%2?-1:1)*(3+i%5);
  const fadeIn=smooth(clamp(t/.14));
  const fadeOut=1-smooth(clamp((t-.2)/.8));
  const alpha=fadeIn*fadeOut*(.62+(i%5)*.08);
  return {
    x:Math.cos(a)*radius-Math.sin(a)*drift,
    y:Math.sin(a)*radius+Math.cos(a)*drift+(theme.gravity*t*t-theme.lift*t),
    angle:a+(i%2?1:-1)*t*(1.3+(i%4)*.78),
    size:(1.8+(i%5)*.58)*(1-.54*t),
    alpha,
  };
}

type Ink={core:string;edge:string;shadow:string};

export function drawStrikeMotes(ctx:CanvasRenderingContext2D,color:CardColor,ink:Ink,force:number,progress:number,damage:number,low:boolean){
  const count=getStrikeMoteCount(damage,low);
  ctx.save();
  ctx.shadowBlur=0;
  for(let i=0;i<count;i++){
    const p=getStrikeMote(color,i,count,force,progress);
    if(p.alpha<.015)continue;
    const sparks=color==='WHITE'||color==='RED'||color==='MULTI';
    const size=p.size*(i%4===0?1.27:1);
    ctx.save();
    ctx.translate(p.x,p.y);
    ctx.rotate(p.angle);
    // A small underglow only: no new large trail or flash over the card.
    if(!low && i%3===0){
      ctx.globalAlpha=p.alpha*.22;
      ctx.fillStyle=color==='MULTI' ? (i%2===0 ? '#f4cf75' : '#818cf8') : ink.edge;
      ctx.beginPath();ctx.ellipse(0,0,size*2.1,size*1.12,0,0,TAU);ctx.fill();
    }
    ctx.globalAlpha=p.alpha;
    ctx.fillStyle=i%4===0?ink.core:(color==='MULTI' ? (i%2===0 ? '#f4cf75' : '#7dd3fc') : ink.edge);
    ctx.beginPath();
    if(color==='WHITE'||color==='MULTI'){
      ctx.moveTo(-size,0);ctx.lineTo(-size*.22,-size*.20);ctx.lineTo(0,-size*.86);
      ctx.lineTo(size*.22,-size*.20);ctx.lineTo(size,0);ctx.lineTo(size*.22,size*.20);
      ctx.lineTo(0,size*.86);ctx.lineTo(-size*.22,size*.20);
    } else if(color==='BLUE'){
      ctx.moveTo(-size,-size*.10);ctx.lineTo(size*.64,-size*.54);
      ctx.lineTo(size,size*.05);ctx.lineTo(-size*.53,size*.59);
    } else if(color==='GREEN'){
      ctx.moveTo(-size,.25);ctx.quadraticCurveTo(-size*.27,-size*.96,size,0);
      ctx.quadraticCurveTo(size*.25,size*.86,-size,.25);
    } else if(color==='BLACK'){
      ctx.moveTo(-size*1.2,size*.31);ctx.quadraticCurveTo(-size*.25,-size*.73,size*1.1,0);
      ctx.quadraticCurveTo(size*.27,size*.03,-size*1.2,size*.31);
    } else if(color==='RED'){
      ctx.ellipse(0,0,size*1.17,size*.48,0,0,TAU);
    } else {
      ctx.moveTo(-size*.96,-size*.26);ctx.lineTo(size*.16,-size*.65);
      ctx.lineTo(size*.91,-size*.12);ctx.lineTo(size*.38,size*.69);
      ctx.lineTo(-size*.59,size*.54);
    }
    ctx.closePath();
    if(color==='COLORLESS'&&i%3!==0){ctx.globalCompositeOperation='source-over';ctx.fillStyle='#867a70';}
    ctx.fill();
    if((color==='BLUE'||color==='COLORLESS'||sparks)&&i%3===0){
      ctx.globalAlpha=p.alpha*.64;
      ctx.strokeStyle=ink.core;
      ctx.lineWidth=.65;
      ctx.beginPath();ctx.moveTo(-size*.52,0);ctx.lineTo(size*.42,0);ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}
