import type {Point} from './types';

export const saturate=(x:number)=>Math.max(0,Math.min(1,x));
export const softStep=(x:number)=>{const p=saturate(x);return p*p*(3-2*p);};
const TAU=Math.PI*2;
type Curve=(p:number)=>Point;

/** Screen-space curved ribbon with a continuous taper; the final point is sharp.
 * Soft halo and narrow hot core are two fills, not a row of rigid line segments. */
export function magicRibbon(ctx:CanvasRenderingContext2D,curve:Curve,from:number,to:number,width:number,alpha:number,color='#91bbff',steps=22){
 if(to-from<.001||alpha<=.001)return;
 const pts=Array.from({length:steps+1},(_,i)=>curve(from+(to-from)*i/steps));
 ctx.save();ctx.globalCompositeOperation='lighter';
 for(const [weight,opacity] of [[2.6,.16],[1,.87],[.28,.83]] as const){
   const offsets=pts.map((_,i)=>{const p0=pts[Math.max(0,i-1)],p1=pts[Math.min(steps,i+1)],dx=p1.x-p0.x,dy=p1.y-p0.y,len=Math.hypot(dx,dy)||1,u=i/steps;
     const taper=Math.pow(Math.sin(Math.PI*u),.68)*(.3+.7*u),w=width*weight*taper;return {x:-dy/len*w,y:dx/len*w};});
   ctx.beginPath();ctx.moveTo(pts[0].x,pts[0].y);
   for(let i=1;i<=steps;i++)ctx.lineTo(pts[i].x+offsets[i].x,pts[i].y+offsets[i].y);
   for(let i=steps-1;i>=0;i--)ctx.lineTo(pts[i].x-offsets[i].x,pts[i].y-offsets[i].y);
   ctx.closePath();ctx.globalAlpha=alpha*opacity;ctx.fillStyle=weight===.28?'#f7faff':color;ctx.fill();
 }
 ctx.restore();
}

export function magicCurve(from:Point,to:Point,bend:number):Curve{
 const dx=to.x-from.x,dy=to.y-from.y,d=Math.hypot(dx,dy)||1;
 return u=>({x:from.x+dx*u-dy/d*Math.sin(Math.PI*u)*bend,y:from.y+dy*u+dx/d*Math.sin(Math.PI*u)*bend});
}

/** Feathered glow, shockwave and small curved sparks. No bright rectangular overlay. */
export function magicArrival(ctx:CanvasRenderingContext2D,at:Point,r:number,t:number,alpha:number,color='#aacbff',compact=false){
 if(t<=0||t>=1||alpha<=0)return;
 const f=Math.sin(Math.PI*t)*alpha;ctx.save();ctx.translate(at.x,at.y);ctx.globalCompositeOperation='lighter';
 const grad=ctx.createRadialGradient(0,0,0,0,0,r*(.65+t*.65));grad.addColorStop(0,'#e6f4ffb0');grad.addColorStop(.28,color+'88');grad.addColorStop(1,color+'00');ctx.globalAlpha=f*.54;ctx.fillStyle=grad;ctx.fillRect(-r*1.4,-r*1.4,r*2.8,r*2.8);
 for(let k=0;k<2;k++){const radius=r*(.15+t*(.9-k*.23));ctx.globalAlpha=f*(.75-k*.24);ctx.strokeStyle=k?'#efc994':color;ctx.lineWidth=1.6*(1-t)+.55;ctx.beginPath();ctx.ellipse(0,0,radius,radius*.79,0,0,TAU);ctx.stroke();}
 for(let i=0;i<(compact?7:14);i++){const a=i*2.39996,dist=r*(.2+.95*t)*(0.76+(i%5)*.06),curve=(u:number)=>({x:Math.cos(a+u*.5)*dist*u,y:Math.sin(a+u*.5)*dist*u*.83});magicRibbon(ctx,curve,.25,1,1.5,f*(1-t),i%4===0?'#f5ce8b':color,10);}
 ctx.restore();
}

export function temporalVortex(ctx:CanvasRenderingContext2D,r:number,t:number,fade:number,compact:boolean,inward=true){
 const n=compact?7:12;
 for(let i=0;i<n;i++){
   const dir=i%2===0?1:-1,a=i/n*TAU+dir*t*TAU*.65;
   const curve=(u:number)=>{const phase=inward?1-u:u,d=r*(.18+phase*1.24),angle=a+dir*u*2.5;return {x:Math.cos(angle)*d,y:Math.sin(angle)*d*.75};};
   magicRibbon(ctx,curve,0,1,r*.026,fade*.64,i%4===0?'#e8be86':'#91bbff',compact?15:24);
 }
}
