import {drawGrokPrimary} from './grokMotion';
import { drawAuthoredLegendary, warmAuthoredSpell } from './authoredBattleSpells';
import { drawEffekseerLayer, prepareEffekseerLayer } from './effekseerSprites';
import type { Point } from './types';

export const LEGENDARY_METEOR_MS = 1580;
export const LEGENDARY_METEOR_IMPACT_MS = 503;
const tau = Math.PI * 2;
const clamp = (x: number) => Math.max(0, Math.min(x, 1));
const smooth = (x: number) => {const t=clamp(x);return t*t*(3-2*t);};
const ease = (x: number) => 1 - (1-clamp(x))**3;
const fade = (t: number, a: number, b: number, c: number) => smooth(t/a)*(1-smooth((t-b)/(c-b)));
const rnd = (i: number) => {const x=Math.sin(i*71.51+9.72)*43575.84;return x-Math.floor(x);};
let rock: HTMLImageElement | undefined;
export function warmLegendaryMeteor() {
  warmAuthoredSpell('meteor-legend');
  for(const name of ['meteor-legend-blast','fire','smoke'] as const) prepareEffekseerLayer(name);
  if(typeof Image==='undefined'||rock)return;
  rock=new Image();rock.decoding='async';rock.src=import.meta.env.BASE_URL+'fx/effekseer/meteor-legend-stone.webp';
}

export function legendaryMeteorFrame(at: Point, elapsed: number, low: boolean) {
  const u=clamp(elapsed/LEGENDARY_METEOR_IMPACT_MS);
  const p=u*u*(.53+.47*u);
  const offset=(1-p);
  return {
    x: at.x +(low?92:127)*offset+23*Math.sin(Math.PI*p),
    y: at.y -(low?180:267)*offset,
    p, u,
    impact: elapsed>=LEGENDARY_METEOR_IMPACT_MS,
    after: Math.max(0,(elapsed-LEGENDARY_METEOR_IMPACT_MS)/(LEGENDARY_METEOR_MS-LEGENDARY_METEOR_IMPACT_MS)),
    radius:(low?88:123),
  };
}

function light(c: CanvasRenderingContext2D,x:number,y:number,rx:number,ry:number,a:number,hot=false) {
  if(a<.012)return;
  c.save();c.globalCompositeOperation='screen';c.globalAlpha=a;c.translate(x,y);c.scale(rx,ry);
  const g=c.createRadialGradient(0,0,0,0,0,1);
  g.addColorStop(0,hot?'#ffe2adce':'#ff9c5358');g.addColorStop(.31,'#ff721c70');
  g.addColorStop(.66,'#df3e152b');g.addColorStop(1,'#df3e1500');
  c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
}
const debris = Array.from({length:46},(_,i)=>({a:rnd(i*23)*tau, speed:.44+.75*rnd(i*13+19),
  height:.12+.68*rnd(i*11+183)**1.5, size:.9+6.4*rnd(i*27+51)**2.3, lag:rnd(i*19+3)*.065,
  spin:rnd(i*31+22)*5.5-2.75, heat:rnd(i*41+72)}));
const veins = Array.from({length:7},(_,i)=>({a:i*tau/7+rnd(i)*.41,s:.55+.46*rnd(11+i),j:rnd(101+i)*.27+.06}));

function drawRock(c:CanvasRenderingContext2D,x:number,y:number,r:number,angle:number){
  c.save();c.globalCompositeOperation='source-over';c.translate(x,y);c.rotate(angle);
  if(rock?.complete && rock.naturalWidth)c.drawImage(rock,-r,-r,r*2,r*2);
  else {
    c.beginPath();c.moveTo(-.8*r,-.13*r);c.lineTo(-.32*r,-.66*r);c.lineTo(.33*r,-.63*r);
    c.lineTo(.77*r,-.24*r);c.lineTo(.72*r,.39*r);c.lineTo(.15*r,.65*r);c.lineTo(-.48*r,.53*r);c.closePath();
    c.fillStyle='#3a241f';c.fill();c.strokeStyle='#f7894e';c.lineWidth=1.8;c.stroke();
    c.beginPath();c.moveTo(.35*r,-.55*r);c.lineTo(-.035*r,-.18*r);c.lineTo(.21*r,.16*r);c.lineTo(-.16*r,.55*r);
    c.strokeStyle='#ffbd70';c.lineWidth=2;c.stroke();
  }
  c.restore();
}

export function drawLegendaryMeteor(c:CanvasRenderingContext2D, at: Point, elapsed: number, low: boolean){
  if(elapsed<0||elapsed>=LEGENDARY_METEOR_MS)return;
  warmLegendaryMeteor();
  const vw=c.canvas?.clientWidth||c.canvas?.width||960;
  if(drawGrokPrimary(c,'meteor',at,Math.min(vw*.94,640),elapsed,LEGENDARY_METEOR_MS,false,at))return;
  if(drawAuthoredLegendary(c,at,elapsed/LEGENDARY_METEOR_MS,low)) return;
  const f=legendaryMeteorFrame(at,elapsed,low),r=f.radius;
  const x=at.x,y=at.y;
  if(!f.impact){
    const heat=smooth(f.u/.2);
    light(c,x,y+15,r*.82,r*.22,f.p*.61);
    const future=legendaryMeteorFrame(at,Math.min(LEGENDARY_METEOR_IMPACT_MS,elapsed+8),low);
    const axis=Math.atan2(future.y-f.y,future.x-f.x)-Math.PI;
    const length=(low?128:221)*(.61+.39*f.p), w=(low?23:36)*(.75+.30*f.p);
    c.save();c.translate(f.x,f.y);c.rotate(axis);c.globalCompositeOperation='screen';
    // Flame fans follow the stone continuously, rather than spawning another core.
    drawEffekseerLayer(c,'fire',.10+f.u*.68,length*.31,-w*.15,length*.92,w*4.1,.82,0,low);
    if(!low)drawEffekseerLayer(c,'smoke',.22+f.u*.50,length*.66,w*.38,length*1.14,w*2.35,.37,-.06,false,false);
    for(let i=0;i<(low?3:6);i++){
      const v=i/5, reach=length*(.55+.45*rnd(i+9)), z=(v-.5)*w*1.55, bend=z+Math.sin(f.u*15+i)*w*.82;
      const g=c.createLinearGradient(0,0,reach,0);
      g.addColorStop(0,i<2?'#ffdca3f4':'#ff9a43db');g.addColorStop(.28,'#f76a228d');g.addColorStop(.70,'#f441181d');g.addColorStop(1,'#f4411800');
      c.globalAlpha=heat*(.40+.17*rnd(i+15));c.fillStyle=g;c.beginPath();
      c.moveTo(-w*.43,z*.38);c.bezierCurveTo(reach*.34,z-w*.46,reach*.64,bend-w*.13,reach,bend);
      c.bezierCurveTo(reach*.57,bend+w*.47,reach*.12,z+w*.46,-w*.43,z*.38);c.fill();
    }
    c.globalAlpha=heat;
    for(let i=0;i<(low?7:20);i++){
      const q=(f.u*(.52+rnd(i+3)) + rnd(i+19))%1;
      const tx=q*length,ty=(rnd(i+37)-.5)*w*(.68+2*q)+Math.sin(q*5+i)*w*.16;
      c.lineCap='round';c.lineWidth=1.1+2.3*rnd(i+87);
      c.strokeStyle=i%3?'#ff9c55':'#ffeaba';c.globalAlpha=(1-q)**1.35 *heat*.82;
      c.beginPath();c.moveTo(tx,ty);c.quadraticCurveTo(tx+8,ty+q*w*.16,tx+12+15*q,ty+q*w*.28);c.stroke();
    }
    c.restore();
    light(c,f.x,f.y,w*2.4,w*2.0,heat*.52,true);
    drawRock(c,f.x,f.y,(low?31:54)*(.77+.28*f.p),.24+f.u*.91);
    return;
  }
  const t=f.after;
  const cooling=fade(t,.09,.31,.99);
  const progress=ease(t/.63);
  light(c,x,y+8,r*(.51+.65*progress),r*.55,fade(t,.018,.048,.20)*.76,true);
  light(c,x,y+19,r*.93,r*.27,cooling*.78);
  if(!low)drawEffekseerLayer(c,'smoke',(.07+t*.88),x+27*progress,y+21,r*2.4,r*.81,cooling*.61,-.10,false,false);
  drawEffekseerLayer(c,'meteor-legend-blast',t*1.04,x,y-10,r*2.94,r*2.23,.99,0,low);
  if(!low){
    const thrust=fade(t,.055,.19,.54),lift=ease(t/.24);
    // Peel staggered flames and an ember column off the one contact point.
    // The bloom expands horizontally on the floor; the primary plume lifts.
    drawEffekseerLayer(c,'fire',.13+t*1.21,x-15*lift,y-27-r*.37*lift,r*1.47,r*2.12,thrust*.85,.29,false);
    drawEffekseerLayer(c,'fire',.22+t*1.26,x+29*lift,y-14-r*.22*lift,r*1.18,r*1.81,thrust*.70,-.57,false);
    light(c,x-7,y-32*lift,r*.85,r*(.58+.43*lift),thrust*.42,true);
    c.save();c.translate(x,y+8);c.globalCompositeOperation='screen';
    for(let i=0;i<7;i++){
      const v=(i-3)/3, side=v+.1*(rnd(i+63)-.5),q=(t-.006*i)/(.46+.017*i);
      if(q<=0||q>=1)continue;
      const high=r*(.18+.76*(1-Math.abs(v)*.57))*ease(q/.64);
      const bend=r*side*(.19+.75*ease(q))-.05*r;
      const w=(7+16*rnd(i+133))*(1-q*.55);
      const g=c.createLinearGradient(0,5,bend,-high);
      g.addColorStop(0,i%3?'#ffd493d8':'#fff0c8e8');g.addColorStop(.29,'#ff8b3ed7');
      g.addColorStop(.63,'#ff591f75');g.addColorStop(1,'#ff3c1000');
      c.globalAlpha=fade(q,.11,.27,1)*(.58+.22*rnd(i+17));c.fillStyle=g;
      c.beginPath();c.moveTo(-w*.83+side*11,2);c.bezierCurveTo(bend*.13-w,-high*.38,bend*.88-w*.7,-high*.72,bend,-high);
      c.bezierCurveTo(bend*.78+w*.43,-high*.62,bend*.6+w*.87,-high*.17,w*.83+side*11,3);c.fill();
    }
    c.restore();
  }
  c.save();c.translate(x,y);c.globalCompositeOperation='screen';
  for(let i=0;i<(low?1:2);i++){
    const q=(t-i*.075)/(.56+i*.08);
    if(q<=0||q>=1)continue;
    const k=fade(q,.09,.31,.99)*(i?.43:.77);
    const rad=r*(.12+.88*ease(q)), ry=rad*(.38+i*.06);
    c.lineWidth=(1+4*(1-q))*(i?.64:1);c.globalAlpha=k;
    c.strokeStyle=i?'#f46131':'#ffa258';c.beginPath();
    for(let j=0;j<=44;j++){
      const a=j*tau/44,h=1+.068*Math.cos(a*7+q*5)+.024*Math.sin(a*15-q*6);
      const px=Math.cos(a)*rad*h,py=19+Math.sin(a)*ry*h;
      j?c.lineTo(px,py):c.moveTo(px,py);
    }
    c.stroke();
  }
  for(const v of veins.slice(0,low?4:veins.length)){
    const r1=r*.90*v.s*ease(t/.17);
    if(r1<3)continue;
    c.globalAlpha=cooling*.64;c.strokeStyle='#f4773e';c.lineWidth=2.75*(1-t)+.25;
    const dx=Math.cos(v.a)*r1,dy=Math.sin(v.a)*r1*.48,z=v.j*r1;
    c.beginPath();c.moveTo(0,17);c.lineTo(dx*.29+z*.38,17+dy*.34);
    c.lineTo(dx*.58-z*.31,17+dy*.65-z*.25);c.lineTo(dx,17+dy);c.stroke();
  }
  c.restore();
  for(const p of debris.slice(0,low?18:46)){
    const q=(t-p.lag)/(.49+p.height*.44);
    if(q<=0||q>=1)continue;
    const d=ease(q)*p.speed*r, lift=Math.sin(Math.PI*q)*p.height*r;
    const rx=x+Math.cos(p.a)*d,ry=y+15+Math.sin(p.a)*d*.45-lift;
    c.save();c.translate(rx,ry);c.rotate(p.a+p.spin*q);c.globalAlpha=fade(q,.06,.43,1);
    c.lineWidth=.55+p.size*.19;c.strokeStyle=p.heat>.47?'#ffb76d':'#c75d35';
    c.beginPath();c.moveTo(-p.size*(1+3*(1-q)),p.size*.55);c.lineTo(1,0);c.stroke();
    if(p.size>2.5){
      c.fillStyle=p.heat>.52?'#b55934':'#63392d';c.beginPath();c.moveTo(-p.size*.67,-p.size*.51);
      c.lineTo(p.size*.54,-p.size*.28);c.lineTo(p.size*.34,p.size*.54);c.lineTo(-p.size*.37,p.size*.41);c.fill();
      c.strokeStyle='#ffbd7e';c.beginPath();c.moveTo(-p.size*.67,-p.size*.51);c.lineTo(p.size*.54,-p.size*.28);c.stroke();
    }
    c.restore();
  }
}
