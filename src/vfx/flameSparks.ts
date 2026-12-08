import type { Point } from './types';

const clamp=(x:number)=>Math.max(0,Math.min(1,x));
const smooth=(x:number)=>x*x*(3-2*x);

export function getFlameSpark(from:Point,to:Point,index:number,ms:number,contactMs=190) {
  const dx=to.x-from.x,dy=to.y-from.y;
  const distance=Math.hypot(dx,dy);
  const ux=distance>0?dx/distance:1,uy=distance>0?dy/distance:0;
  const lane=index===0?0:((index%2===0?1:-1)*(.34+((index*7)%11)/12));
  const spread=Math.min(33,distance*.17+7);
  const delay=index===0?0:(index%6)*6;
  const flight=contactMs+(index===0?0:((index*11)%27)-10);
  const t=clamp((ms-delay)/flight);
  const progress=t**1.17;
  // A target-local fan follows the heading; the lead ember always arrives at the chosen center.
  const across=lane*spread*(Math.sin(Math.PI*t)*.92+t*.4);
  const after=clamp((ms-delay-flight)/83);
  const alpha=smooth(clamp(t/.19))*(1-smooth(after));
  return {
    x:from.x+dx*progress-uy*across,
    y:from.y+dy*progress+ux*across,
    angle:Math.atan2(uy,ux)+lane*.31*Math.cos(Math.PI*t),
    alpha,
    length:(index===0?13:4+(index*5)%10)*(.46+.54*t)*(1-.42*after),
    width:(index===0?2.8:1+((index*13)%9)*.16)*(1-.35*after),
  };
}

export function drawFlameSparks(ctx:CanvasRenderingContext2D,from:Point,to:Point,ms:number,damage:number,low:boolean,contactMs:number){
  const count=low?9:damage>=5?23:16;
  ctx.save();
  ctx.globalCompositeOperation='lighter';
  ctx.shadowBlur=low?0:5;
  ctx.shadowColor='#ef532c';
  for(let i=count-1;i>=0;i--){
    const s=getFlameSpark(from,to,i,ms,contactMs);
    if(s.alpha<=.01)continue;
    ctx.save();
    ctx.translate(s.x,s.y);ctx.rotate(s.angle);
    ctx.globalAlpha=s.alpha;
    const gradient=ctx.createLinearGradient(-s.length,0,s.width,0);
    gradient.addColorStop(0,'#e8351700');
    gradient.addColorStop(.49,i%4===0?'#ff622cbb':'#ff4a1c90');
    gradient.addColorStop(1,i%3===0?'#fff3bd':'#ffa653');
    ctx.fillStyle=gradient;
    ctx.beginPath();
    ctx.moveTo(-s.length,-s.width*.12);
    ctx.quadraticCurveTo(-s.length*.29,-s.width*.86,s.width,0);
    ctx.quadraticCurveTo(-s.length*.25,s.width*.97,-s.length,-s.width*.12);
    ctx.fill();
    if(i%5===0){
      ctx.fillStyle='#fff7ce';
      ctx.beginPath();ctx.ellipse(0,0,s.width*.53,s.width*.26,0,0,Math.PI*2);ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();
}

export function drawFlameSprite(ctx:CanvasRenderingContext2D, art:HTMLImageElement, from:Point,to:Point,ms:number,damage:number,low:boolean,contactMs:number) {
  if (('complete' in art && !art.complete) || !(art.naturalWidth > 0) || !(art.naturalHeight > 0)) return;
  const distance=Math.hypot(to.x-from.x,to.y-from.y);
  // Right-facing art: anchor on the hot head, keeping the flared tail behind the aim vector.
  const size=Math.min(91,42+Math.min(6,Math.max(0,damage))*6+distance*.075)*(low?.77:1);
  for(const i of low?[0]:[1,2,0]) {
    const delay=i===0?0:9;
    if(ms<delay||ms>contactMs+45)continue;
    const frame=getFlameSpark(from,to,i,ms-delay,contactMs);
    const growth=.50+.50*smooth(clamp((ms-delay)/76));
    const w=size*growth*(i===0?1:.37);
    const h=w*art.naturalHeight/art.naturalWidth;
    const fade=1-smooth(clamp((ms-contactMs+6)/43));
    ctx.save();
    ctx.translate(frame.x,frame.y);
    ctx.rotate(frame.angle);
    ctx.globalCompositeOperation='source-over';
    ctx.globalAlpha=frame.alpha*fade*(i===0?1:.69);
    ctx.drawImage(art,-w*.89,-h*.51,w,h);
    ctx.restore();
  }
}

// A compact burst layer; the longer-lived sparks and shockwave stay separate.
export function drawFlameBurst(ctx:CanvasRenderingContext2D, ms:number, size:number, low:boolean) {
  if(ms<0 || ms>=170)return;
  const t=ms/170;
  const spread=1-(1-t)**2.4;
  const scale=Math.min(1.2,size/182);
  const count=low?4:7;
  const fade=(1-t)**1.65;
  for(let i=0;i<count;i++){
    const reach=(12+((i*11)%9))*scale;
    const drift=(i%2===0?1:-1)*(.12+.42*spread);
    const r=(5+reach*spread);
    const tail=(10+(i%3)*4)*scale*(1-.56*t);
    const width=(4+i%3)*scale*(1-.62*t);
    ctx.save();
    ctx.rotate(i*2*Math.PI/count+drift);
    const ink=ctx.createLinearGradient(r-tail,0,r+3,0);
    ink.addColorStop(0,'#e4351200');
    ink.addColorStop(.32,'#e63a20cb');
    ink.addColorStop(.7,'#ff8d38');
    ink.addColorStop(1,'#fff1bd');
    ctx.globalAlpha=fade*.88;
    ctx.fillStyle=ink;
    ctx.beginPath();
    ctx.moveTo(r-tail,-width*.1);
    ctx.bezierCurveTo(r-tail*.4,-width*.8,r-width,-width*1.35,r+3,0);
    ctx.bezierCurveTo(r+1,width*.94,r-tail*.5,width*1.04,r-tail,-width*.1);
    ctx.fill();
    ctx.restore();
  }
}

export function drawFlameRing(ctx:CanvasRenderingContext2D, art:CanvasImageSource, to:Point, ms:number, size:number) {
  const duration=365;
  if(ms<0 || ms>=duration)return;
  if('complete' in art && (!art.complete || art.naturalWidth<=0 || art.naturalHeight<=0))return;
  const t=ms/duration;
  const expansion=1-(1-t)**2.6;
  const diameter=Math.min(195,size)*(.38+.70*expansion);
  ctx.save();
  ctx.translate(to.x,to.y);
  ctx.rotate(t*.26);
  ctx.globalCompositeOperation='source-over';
  ctx.globalAlpha=.91*smooth(clamp(ms/28))*(1-t)**.9;
  ctx.drawImage(art,-diameter/2,-diameter/2,diameter,diameter);
  ctx.restore();
}

export function drawFlameImpact(ctx:CanvasRenderingContext2D, to:Point,angle:number,ms:number,size:number,low:boolean) {
  if(ms<0 || ms>=270)return;
  const t=clamp(ms/270), fade=(1-t)**2;
  const radius=size*(.24+.69*(1-(1-t)**2));
  ctx.save();
  ctx.translate(to.x,to.y);
  ctx.rotate(angle);
  ctx.globalCompositeOperation='lighter';
  const flash=ctx.createRadialGradient(0,0,0,0,0,radius*.7);
  flash.addColorStop(0,'#fff0b9ad');
  flash.addColorStop(.28,'#fd8a33a2');
  flash.addColorStop(.65,'#c43b2734');
  flash.addColorStop(1,'#61230f00');
  ctx.globalAlpha=fade*.83;
  ctx.fillStyle=flash;
  ctx.fillRect(-radius,-radius,radius*2,radius*2);

  drawFlameBurst(ctx,ms,size,low);

  // Two broken shockwave arcs: strongest at contact, thinning as they expand along the shot.
  ctx.lineCap='round';
  for(let j=0;j<(low?1:2);j++){
    const r=radius*(j===0?.65:.49);
    ctx.globalAlpha=fade*(j===0?.77:.47);
    ctx.lineWidth=(j===0?2.7:1.5)*(1-t*.66);
    ctx.strokeStyle=j===0?'#ffab56':'#df4823';
    ctx.beginPath();
    ctx.ellipse(r*.16,0,r*.48,r,.06, -1.18+j*.28, 1.12+j*.34);
    ctx.stroke();
  }
  ctx.restore();
}
