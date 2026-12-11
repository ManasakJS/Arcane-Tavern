import type { SpellCue } from './spellShowcase';

const TAU = 2 * Math.PI;
const clamp = (t: number) => Math.min(1, Math.max(0, t));
const ease = (t: number) => { const u = clamp(t); return u*u*(3-2*u); };
const stage = (t:number, a:number,b:number) => ease((t-a)/(b-a));
const fade = (t:number,a:number,b:number,c:number,d:number) => stage(t,a,b)*(1-stage(t,c,d));

export function armorySignature(c: SpellCue) {
  if (c.cardId === 'murder_blade' && c.kind === 'veil' && c.impact === 'hit') return 'blade';
  if (c.cardId === 'dec11-blue-023' && c.kind === 'ritual') return 'sling';
  if (c.cardId === 'glo-ctl-gry-10' && c.kind === 'shield' && c.confirmedSelection) return 'clock';
}
export const ARMORY_SIGNATURE_MS=1210;

function glow(g:CanvasRenderingContext2D,x:number,y:number,r:number,color:string,p:number) {
  if(p<=0) return;
  const q=g.createRadialGradient(x,y,0,x,y,r);
  q.addColorStop(0,color+'ad');q.addColorStop(.38,color+'43');q.addColorStop(1,color+'00');
  g.save();g.globalCompositeOperation='screen';g.globalAlpha=p;g.fillStyle=q;g.fillRect(x-r,y-r,r*2,r*2);g.restore();
}

type Path = (g: CanvasRenderingContext2D) => void;
function trail(g:CanvasRenderingContext2D,tint:string,core:string,alpha:number,weight:number,path:Path) {
  if(alpha<=.008) return;
  g.save();g.globalCompositeOperation='screen';g.lineCap='round';g.beginPath();path(g);
  g.globalAlpha=alpha*.19;g.strokeStyle=tint;g.lineWidth=weight*4.1;g.stroke();
  g.globalAlpha=alpha*.64;g.lineWidth=weight*1.95;g.stroke();
  g.globalAlpha=alpha;g.strokeStyle=core;g.lineWidth=weight*.52;g.stroke();g.restore();
}
function mark(g:CanvasRenderingContext2D,x:number,y:number,s:number,angle:number,color:string,alpha:number) {
  if(alpha<=.008)return;
  g.save();g.translate(x,y);g.rotate(angle);g.globalAlpha=alpha;g.fillStyle=color;
  g.beginPath();g.moveTo(0,-s);g.lineTo(s*.43,-s*.14);g.lineTo(0,s);g.lineTo(-s*.43,s*.14);g.closePath();g.fill();g.restore();
}
function pieces(g:CanvasRenderingContext2D,seed:number,t:number,small:boolean,color:string,n:number,spread:number) {
  if (t<=0||t>=1) return;
  for(let i=0;i<(small?Math.ceil(n*.44):n);i++){
    const h=((Math.imul((i+1)^seed,0x45d9f3b)>>>11)%1021)/1021;
    const a=i*2.39996+h*.31;
    const j=clamp((t-.12*h)/(1-.12*h)),r=(.18+.82*(1-(1-j)**2))*(.31+.69*h)*spread;
    mark(g,Math.cos(a)*r,Math.sin(a)*r*.56+j*j*15,(1.3+h*h*5)*(1-j*.6),a+j*3,color,Math.sin(j*Math.PI)*(.48+h*.47));
  }
}
function drawBlade(g:CanvasRenderingContext2D,t:number,small:boolean,seed:number) {
  const purple='#b342f4',ice='#f7d9ff';
  const show=fade(t,.02,.18,.67,.96);
  const swing=stage(t,.31,.56),pass=stage(t,.54,.70);
  const theta=-2.53+swing*2.67+pass*.33;
  const hx=-72+116*swing+48*pass,hy=-6-51*Math.sin(Math.PI*swing)+36*swing+4*pass;
  const gather=fade(t,.01,.16,.29,.49);
  glow(g,-59,-19,77,purple,gather*.83);
  trail(g,purple,ice,gather,2.3,q=>{q.ellipse(-61,-15,22,50,.45,.2,TAU-.4);});
  const energy=fade(t,.32,.53,.62,.85);
  g.save();g.globalCompositeOperation='screen';g.globalAlpha=energy*.88;
  const wing=g.createLinearGradient(-113,-68,117,38);
  wing.addColorStop(0,'#8a11c400');wing.addColorStop(.38,'#aa3bf3bd');wing.addColorStop(.64,'#f0b4ffff');wing.addColorStop(1,'#ec83f700');g.fillStyle=wing;
  g.beginPath();g.moveTo(-115,-37);g.bezierCurveTo(-72,-81,45,-69,117,45);g.bezierCurveTo(47,-9,-29,-54,-115,-37);g.fill();g.restore();
  trail(g,purple,ice,energy,2.7,q=>{q.moveTo(-104,-30);q.bezierCurveTo(-30,-74,37,-30,112,40);});
  const cross=fade(t,.50,.60,.70,.91);
  trail(g,'#d874ff',ice,cross,.98,q=>{q.moveTo(-77,29);q.quadraticCurveTo(8,27,75,-29);});
  glow(g,0,-7,95,purple,fade(t,.48,.56,.65,.84)*.93);
  if(show>.01){
    g.save();g.translate(hx,hy);g.rotate(theta);g.globalAlpha=show;g.globalCompositeOperation='source-over';
    const steel=g.createLinearGradient(0,-9,0,9);steel.addColorStop(0,'#f4d6ff');steel.addColorStop(.21,'#b88dd7');steel.addColorStop(.45,'#2a1437');steel.addColorStop(.62,'#583f78');steel.addColorStop(1,'#ecd9ff');
    g.fillStyle=steel;g.strokeStyle='#ead8ff';g.lineWidth=.9;
    g.beginPath();g.moveTo(-21,-6);g.lineTo(48,-7.7);g.lineTo(68,-1);g.lineTo(49,6);g.quadraticCurveTo(17,9,-22,6);g.closePath();g.fill();g.stroke();
    g.strokeStyle='#dd92ff';g.lineWidth=1.15;g.beginPath();g.moveTo(-19,0);g.lineTo(54,-.8);g.stroke();
    g.fillStyle='#211323';g.fillRect(-41,-3,23,6);g.strokeStyle='#cf9bed';g.strokeRect(-41,-3,23,6);
    for(let i=0;i<5;i++)mark(g,-8+i*10,-1,2.9,Math.PI/2,ice,.84);
    mark(g,-22,0,13,0,'#b46bd3',1);g.restore();
  }
  pieces(g,seed,(t-.43)/.54,small,'#e9afff',26,130);
}
function drawSling(g:CanvasRenderingContext2D,t:number,small:boolean,seed:number,side:number) {
  g.save();g.scale(side,1);
  const cyan='#319cff',light='#d8fbff';
  const summon=fade(t,.02,.23,.68,1);
  const draw=stage(t,.19,.55),release=stage(t,.55,.66),charge=fade(t,.12,.43,.58,.71);
  const pull=-13-38*draw+73*release,mid=12+16*draw-32*release;
  const open=stage(t,.03,.24),recoil=Math.sin(stage(t,.56,.78)*Math.PI)*9;
  glow(g,0,6,99,cyan,summon*.75);
  const p=stage(t,.06,.29);
  trail(g,cyan,light,summon,1.25,q=>q.ellipse(0,23,51*p,15*p,0,0,TAU));
  for(let i=0;i<(small?4:8);i++){
    const a=i*TAU/8+t*2.2;
    mark(g,Math.cos(a)*43,23+Math.sin(a)*11,4,a,light,summon*.92);
  }
  for(const k of [-1,1]){
    const anchor=k*25;
    const arm:Path=q=>{q.moveTo(-12+recoil,32);q.bezierCurveTo(14,anchor*.44,28+recoil,anchor-22,14+recoil,anchor-39*open);};
    // An engraved metal bow surface under the edge light.
    if(summon>.01){
      g.save();g.globalCompositeOperation='source-over';g.globalAlpha=summon;g.beginPath();arm(g);
      g.lineCap='round';g.strokeStyle='#103049';g.lineWidth=10;g.stroke();g.strokeStyle='#75aac0';g.lineWidth=7;g.stroke();g.restore();
    }
    trail(g,cyan,light,summon,2.25,arm);
    mark(g,14+recoil,anchor-39*open,9,0,light,summon);
    trail(g,cyan,light,summon*(1-release*.64),1.43,q=>{q.moveTo(14+recoil,anchor-39*open);q.quadraticCurveTo(pull+2,mid,pull,mid);});
  }
  for(let i=0;i<(small?6:14);i++){
    const a=t*8+i*TAU/14,r=(1-draw)*59+12+(i%3)*9;
    mark(g,pull+Math.cos(a)*r,mid+Math.sin(a)*r*.66,2+i%4,a,'#9fcfff',charge);
  }
  glow(g,pull,mid,34,cyan,charge);
  mark(g,pull,mid,12+draw*9,t*6,light,charge);
  // The projectile disappears into a caster-side conduit, not a guessed combat target.
  const q=clamp((t-.56)/.245), spark=fade(t,.55,.62,.76,.88);
  const x=-35+177*q,y=16-99*Math.sin(q*Math.PI/2);
  glow(g,x,y,34,cyan,spark);
  mark(g,x,y,14,Math.PI*.36,light,spark);
  trail(g,cyan,light,spark,2.8,b=>{b.moveTo(x-57,y+30);b.quadraticCurveTo(x-32,y-6,x,y);});
  const door=fade(t,.43,.62,.81,.99);
  glow(g,141,-82,35,cyan,door);
  trail(g,cyan,light,door,1.4,b=>b.ellipse(141,-82,12,24,.47,0,TAU));
  g.save();g.translate(139,-81);pieces(g,seed,(t-.73)/.26,small,light,17,51);g.restore();
  g.restore();
}
function drawClock(g:CanvasRenderingContext2D,t:number,small:boolean,seed:number) {
  const deep='#715df9',ice='#dbedff';
  const halo=fade(t,.01,.20,.82,1),close=stage(t,.47,.69),dim=1-stage(t,.81,1);
  glow(g,0,-18,110,deep,halo*.86);
  const dial=66*stage(t,.015,.29)-12*close;
  const turn=(1-stage(t,.20,.55))*.88;
  if(dial>1){
    g.save();g.translate(0,-23);
    for(let i=0;i<(small?6:12);i++){
      const a=i*TAU/(small?6:12)+turn-Math.PI/2;
      trail(g,deep,ice,halo*.78,1.48,q=>q.ellipse(0,0,dial,dial*.83,0,a+.02,a+TAU/(small?6:12)*.82));
      mark(g,Math.cos(a)*dial,Math.sin(a)*dial*.83,i%3===0?7:4,a+Math.PI/2,ice,halo*.89);
    }
    trail(g,deep,ice,halo*.49,1.2,q=>q.ellipse(0,0,dial*.76,dial*.64,0,0,TAU));
    const minute=-Math.PI/2-stage(1-t,.41,.93)*4.87;
    const hour=-Math.PI/2-stage(1-t,.43,.96)*.98;
    for(const [a,length,w] of [[minute,dial*.78,1.9],[hour,dial*.51,3]]) {
      trail(g,deep,ice,halo,w,q=>{q.moveTo(-Math.cos(a)*7,-Math.sin(a)*7);q.lineTo(Math.cos(a)*length,Math.sin(a)*length*.83);});
    }
    mark(g,0,0,8,0,ice,halo);g.restore();
  }
  const strike=fade(t,.55,.64,.76,.98);
  trail(g,deep,ice,strike,2.45,q=>q.ellipse(0,13,85*stage(t,.52,.78),28*stage(t,.52,.78),0,0,TAU));
  // The hour locks around the marked ally; this does not apply the delayed armor.
  for(let i=0;i<(small?3:6);i++){
    const a=i*TAU/6-Math.PI/2, x=Math.cos(a)*(79-30*close),y=Math.sin(a)*(68-24*close)-13;
    g.save();g.translate(x,y);g.rotate(a+Math.PI/2);
    g.globalAlpha=fade(t,.36,.56,.81,1);
    g.fillStyle='#161d3e';g.strokeStyle='#9aaffc';g.lineWidth=1.2;
    g.beginPath();g.moveTo(-11,-15);g.lineTo(-5,-22);g.lineTo(7,-22);g.lineTo(12,-9);g.lineTo(7,15);g.lineTo(0,20);g.lineTo(-10,13);g.closePath();g.fill();g.stroke();
    g.restore();
    mark(g,x,y,7,a,ice,strike*.91);
  }
  pieces(g,seed,(t-.55)/.44,small,ice,24,114*dim+30);
}

export function drawArmorySignature(g: CanvasRenderingContext2D,c:SpellCue,t:number,small:boolean) {
  const kind=armorySignature(c);
  if(!kind || t<0 || t>=1) return false;
  const k=(small?.66:1)*c.scale;
  const screenCenter = (g.canvas?.width ?? 960) / (Math.abs(g.getTransform()?.a ?? 1) || 1) / 2;
  g.save();g.translate(c.at.x,c.at.y);g.scale(k,k);
  g.globalCompositeOperation='source-over';
  if(kind==='blade') drawBlade(g,t,small,c.seed);
  else if(kind==='sling') drawSling(g,t,small,c.seed,c.at.x<screenCenter?1:-1);
  else drawClock(g,t,small,c.seed);
  g.restore();return true;
}
