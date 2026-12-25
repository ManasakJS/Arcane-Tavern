import {drawGrokPrimary} from './grokMotion';
import type {GameEvent} from '@/engine/events';
import type {Point} from './types';
import type {SpellAnchors,SpellCue} from './spellShowcase';
import {cubic,ribbon} from './cathedralJudgment';
import vialUrl from './madness-vial.webp';
import stopperUrl from './madness-stopper.webp';
import injectorUrl from './madness-injector.webp';

export const MADNESS_ID='black-v2-151';
export const MADNESS_MS=3980,MADNESS_REDUCED_MS=680,MADNESS_EMPTY_MS=850;
export type MadnessEvent=Extract<GameEvent,{type:'MADNESS_INFUSION_RESOLVED'}>;
export type MadnessMark={stage:number;hpPaid:number;outcome:MadnessEvent['outcome'];hero:Point|null;buffs:{at:Point;amount:number}[]};
const tau=Math.PI*2,clamp=(x:number)=>Math.max(0,Math.min(1,x)),smooth=(x:number)=>{const t=clamp(x);return t*t*(3-2*t);};
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const urls=[vialUrl,stopperUrl,injectorUrl];
let art:HTMLImageElement[]|undefined;
export function warmMadness(){if(typeof Image==='undefined'||art)return;art=urls.map(src=>{const i=new Image();i.decoding='async';i.src=src;return i;});}
export function madnessDuration(outcome:MadnessEvent['outcome'],reduced:boolean){return reduced?MADNESS_REDUCED_MS:outcome==='paid'?MADNESS_MS:MADNESS_EMPTY_MS;}
export function planMadness(event:MadnessEvent,a:Pick<SpellAnchors,'hero'|'board'|'slot'>):SpellCue|null{
 const own=a.board(event.playerId)??a.hero(event.playerId),opponent=a.board(event.playerId==='player'?'ai':'player');
 if(!own)return null;
 const at=opponent?{x:(own.x+opponent.x)/2,y:(own.y+opponent.y)/2}:own;
 return {cardId:MADNESS_ID,cinematic:'madnessInfusion',kind:'ritual',motif:'shadow',signature:'invoke',at,width:Math.max(280,a.board(event.playerId)?.width??0),scale:1.24,delay:0,seed:151,glow:'#b82eff',accent:'#ff476a',core:'#fff2ff',
 madnessMark:{stage:event.stage,hpPaid:event.hpPaid,outcome:event.outcome,hero:a.hero(event.playerId),
 buffs:event.buffs.flatMap(b=>{const p=a.slot?.(event.playerId,b.slot);return p?[{at:p,amount:b.amount}]:[];})}};
}
function glow(c:CanvasRenderingContext2D,p:Point,r:number,col:string){const g=c.createRadialGradient(p.x,p.y,0,p.x,p.y,Math.max(1,r));g.addColorStop(0,col);g.addColorStop(1,'#3d004600');c.fillStyle=g;c.beginPath();c.arc(p.x,p.y,Math.max(1,r),0,tau);c.fill();}
function image(c:CanvasRenderingContext2D,i:number,p:Point,h:number,angle=0){const a=art?.[i];if(!a?.complete||!a.naturalWidth)return;const w=h*a.naturalWidth/a.naturalHeight;c.save();c.translate(p.x,p.y);c.rotate(angle);c.drawImage(a,-w/2,-h/2,w,h);c.restore();}
function text(c:CanvasRenderingContext2D,s:string,p:Point,size:number,color='#ffe0f5'){c.font='900 '+size+'px system-ui,sans-serif';c.textBaseline='middle';c.textAlign='center';c.lineWidth=4;c.strokeStyle='#1a061f';c.fillStyle=color;c.strokeText(s,p.x,p.y);c.fillText(s,p.x,p.y);}
function seal(c:CanvasRenderingContext2D,p:Point,r:number,ms:number,compact:boolean){c.save();c.translate(p.x,p.y);c.scale(1,.35);c.rotate(ms*.001);for(let k=0;k<3;k++){c.lineWidth=k===1?3:1.5;c.strokeStyle=k===1?'#ff91f8':'#b947de';c.beginPath();c.arc(0,0,Math.max(1,r*(.74+k*.13)),k*.3,k*.3+tau*.88);c.stroke();}for(let j=0;j<(compact?8:16);j++){let a=j*tau/(compact?8:16);c.save();c.rotate(a);c.translate(r*.82,0);c.strokeStyle='#ffa8d3';c.lineWidth=2;c.beginPath();c.moveTo(-6,0);c.lineTo(0,-9);c.lineTo(6,0);c.lineTo(0,9);c.closePath();c.stroke();c.restore();}c.restore();}
function path(a:Point,b:Point,lift:number,bend:number){return (q:number)=>cubic(a,{x:a.x+bend,y:a.y-lift},{x:b.x-bend*.50,y:b.y-lift},b,q);}
function stream(c:CanvasRenderingContext2D,curve:(t:number)=>Point,q:number,sz:number,compact:boolean,color:string,ms=0,tail=.40){
 // The flowing head, braided tendrils and drifting droplets share one advecting curve.
 // Each filament tapers into the same head and curls into the trailing wake.
 ribbon(c,curve,q,tail,sz,color,compact);
 for(const sign of [-1,1]){
  const braid=(u:number)=>{const p=curve(u),amp=Math.sin(Math.PI*clamp(u))*sz*(1.2+.3*Math.sin(u*11-ms*.006));return {x:p.x+Math.cos(u*18-ms*.011)*amp*sign,y:p.y+Math.sin(u*18-ms*.011)*amp*sign};};
  ribbon(c,braid,q,tail*.87,sz*.26,sign===1?'#ef53ff':'#ff487b',compact);
 }
 const n=compact?9:24;
 for(let j=0;j<n;j++){const t=q-j*tail/n;if(t<=0||t>=1)continue;const p=curve(t),r=Math.max(.6,sz*(1-j/n)*.25),off=Math.sin(j*2.4+ms*.014)*sz*(.4+j/n*.9);c.fillStyle=j%3?'#ffdbf9':'#ff6389';c.beginPath();c.ellipse(p.x+off,p.y+Math.cos(j*1.7+ms*.012)*sz*.6,r,r*.6,j,0,tau);c.fill();}
}
function spiral(c:CanvasRenderingContext2D,p:Point,r:number,ms:number,alpha:number,compact:boolean){
 c.save();c.globalAlpha*=alpha;
 for(let i=0;i<(compact?3:5);i++){
  const phase=ms*.004+i*tau/(compact?3:5);
  const curve=(u:number)=>{const theta=phase+u*4.5,rr=r*(1.0-u*.70);return {x:p.x+Math.cos(theta)*rr,y:p.y+Math.sin(theta)*rr*.43-r*(u-.3)*.33};};
  ribbon(c,curve,1,.94,Math.max(1,r*.023),'#c727fa',compact);
 }
 c.restore();
}
function clampPoint(p:Point,w:number,h:number,r:number){return {x:Math.max(r,Math.min(w-r,p.x)),y:Math.max(r,Math.min(h-r,p.y))};}
function ritualPose(center:Point,r:number,ms:number,reduced:boolean){
 const k=reduced?1:smooth(ms/520),unseal=reduced?1:smooth((ms-300)/720);
 const tiltPulse=reduced?0:smooth((ms-670)/540)*(1-smooth((ms-1560)/530));
 const release=reduced?1:smooth((ms-1650)/800),retreat=smooth((ms-2920)/850);
 const breath=reduced?0:Math.sin(ms*.006)*r*.033,roll=reduced?0:Math.sin(ms*.005+1)*.07;
 const swing=reduced?0:Math.sin(ms*.003)*r*.07;
 const bottle={x:center.x-r*(.54-.16*tiltPulse)+swing,y:center.y+r*(.28-.20*k-.085*tiltPulse)+breath+r*.12*retreat};
 const inject={x:center.x+r*(.48-.09*tiltPulse+.07*release)-swing*.45,y:center.y+r*(.30-.20*k-.18*release)+breath*.45};
 const tilt=.16*(1-k)+1.00*tiltPulse-.17*release+roll;
 const angle=-.75*(1-k)-.55*tiltPulse+.38*release-roll*.63;
 return {bottle,inject,tilt,angle,k,unseal,tiltPulse,release,retreat};
}
function injector(c:CanvasRenderingContext2D,p:Point,h:number,angle:number,compression:number){
 const a=art?.[2];if(!a?.complete||!a.naturalWidth)return;
 const sw=a.naturalWidth,sh=a.naturalHeight,w=h*sw/sh,cut=Math.floor(sh*.15),head=h*cut/sh;
 c.save();c.translate(p.x,p.y);c.rotate(angle);
 // Plunger travels independently; brass body remains anchored, fluid tube pulses.
 const lift=h*.065*compression;
 c.drawImage(a,0,cut,sw,sh-cut,-w/2,-h/2+head,w,h-head);
 c.drawImage(a,0,0,sw,cut,-w/2,-h/2-lift,w,head+lift);
 c.restore();
}
export function drawMadness(c:CanvasRenderingContext2D,at:Point,width:number,mark:MadnessMark,ms:number,compact:boolean,reduced:boolean){
 const life=madnessDuration(mark.outcome,reduced);if(ms<0||ms>=life)return;warmMadness();
 const w=c.canvas.clientWidth||c.canvas.width||960,h=c.canvas.clientHeight||c.canvas.height||540;
 const r=Math.min(w*.38,h*.38,Math.max(100,width*.32)),t=ms/life,fade=smooth(t/.06)*(1-smooth((t-.86)/.14));
 const center={x:Math.min(w-r*.67,Math.max(r*.67,at.x)),y:Math.min(h-r*.85,Math.max(r*.85,at.y))};
 const size=Math.min(25,Math.max(13,w*.032));c.save();c.globalAlpha=fade;
 if(mark.outcome!=='paid'){
  glow(c,center,r,'#7114b28a');seal(c,center,r*.65,ms,compact);
  text(c,'MADNESS INFUSION · '+mark.stage+'/3',{x:center.x,y:center.y-20},size);
  text(c,mark.outcome==='empty'?'NO CREATURES · NO HP SPENT':'INSUFFICIENT HP · ENDED',{x:center.x,y:center.y+10},compact?11:15,'#ffacc8');
  c.restore();return;
 }
 const bg=c.createRadialGradient(center.x,center.y,r*.15,center.x,center.y,Math.max(w,h)*.73);bg.addColorStop(0,'#72139144');bg.addColorStop(.5,'#290835a0');bg.addColorStop(1,'#0c0312d6');c.fillStyle=bg;c.fillRect(0,0,w,h);
 const grok=drawGrokPrimary(c,'madness',center,Math.min(w*.98,r*3.4),ms,Math.min(life,1840),reduced,mark);
 const pose=ritualPose(center,r,ms,reduced),{bottle,inject,tilt,angle,k,unseal,tiltPulse,release,retreat}=pose;
 const bottleH=r*1.15,stopH=bottleH*.30,injectH=r*1.52;
 const mouth={x:bottle.x+Math.sin(tilt)*bottleH*.46,y:bottle.y-Math.cos(tilt)*bottleH*.46};
 const tip={x:inject.x-Math.sin(angle)*injectH*.48,y:inject.y+Math.cos(angle)*injectH*.48};
 const ringAt={x:center.x,y:center.y+r*.48};if(!grok){glow(c,center,r*1.55,'#8700ba80');seal(c,ringAt,r*.94*k,ms,compact);
 c.globalAlpha=fade*k;
 if(!reduced){
  // Moving cauldron-like vortex, not a static picture behind the props.
  spiral(c,{x:center.x,y:center.y+r*.13},r*1.12,ms,.75*(1-retreat),compact);
  spiral(c,bottle,r*.53,ms*.85,.8*(1-release),compact);
  if(mark.hero&&ms>=65&&ms<=1030){let q=clamp((ms-65)/670);stream(c,path(mark.hero,mouth,r*.37,r*.44),q,Math.max(4,r*.044),compact,'#ed305b',ms,.56);}
  const count=compact?20:46;
  for(let j=0;j<count;j++){
   const q=(j*.137+ms*.00105)%1,a=j*2.399+ms*.0033+q*4.6,rad=r*(.22+.84*(1-q));
   const p={x:center.x+Math.cos(a)*rad,y:ringAt.y+Math.sin(a)*rad*.51-q*r*1.20};
   c.globalAlpha=fade*Math.sin(q*Math.PI)*.84;c.fillStyle=j%3?'#c45bff':'#ff5572';c.beginPath();c.ellipse(p.x,p.y,1.5+4*q,1+q,a+Math.PI/2,0,tau);c.fill();
  }
 }
 c.globalAlpha=fade*k*(1-.70*release);
 image(c,0,bottle,bottleH,tilt);
 // Cork follows a curved, easing trajectory with independent roll and a dissolving wake.
 const corkArc=clampPoint({x:mouth.x-r*.59*unseal-r*.10*Math.sin(Math.PI*unseal),y:mouth.y-stopH*.43-r*.19*Math.sin(Math.PI*unseal)},w,h,stopH*.58+9);
 if(!reduced&&unseal>0&&unseal<1)stream(c,path(mouth,corkArc,r*.10,r*.22),unseal,r*.018,compact,'#ef397b',ms,.65);
 c.globalAlpha=fade*k*(1-.67*release);image(c,1,corkArc,stopH,tilt-unseal*.93+Math.sin(ms*.006)*.10);
 // Real continuous surface motion in the vial: the world-level fluid sloshes, climbs toward its open neck,
 // and the visible glow transfers as the syringe fills. Clip to glass so no hard cut or detached stripe.
 if(!reduced){
  c.save();c.translate(bottle.x,bottle.y);c.rotate(tilt);
  c.beginPath();c.ellipse(0,bottleH*.13,bottleH*.25,bottleH*.19,0,0,tau);c.clip();
  c.globalAlpha=fade*k*(1-.85*release);
  glow(c,{x:Math.sin(ms*.008)*bottleH*.12,y:bottleH*(.16+.09*tiltPulse)},bottleH*.33,'#e828ffbd');
  for(let j=0;j<(compact?3:5);j++){
   const curve=(u:number)=>({x:mix(-bottleH*.34,bottleH*.34,u),y:bottleH*(.12+.036*j+.065*tiltPulse)+Math.sin(u*12-ms*.016+j*.8)*bottleH*.07+Math.sin(u*7+ms*.01)*bottleH*.029});
   ribbon(c,curve,1,1,bottleH*.012,'#db31ff',compact);
  }
  c.restore();
 }
 const compression=reduced?0:smooth((ms-1000)/620)*(1-smooth((ms-1720)/440));
 c.globalAlpha=fade*k;injector(c,inject,injectH,angle,compression);
 if(!reduced&&ms>=740&&ms<1950){
  const q=clamp((ms-740)/870),filling={x:inject.x+Math.sin(angle)*injectH*.07,y:inject.y-Math.cos(angle)*injectH*.07};
  // Several traveling pulses traverse the same continuous spiral into the moving glass.
  for(let j=0;j<3;j++){let v=clamp(q+j*.095);if(v>0)stream(c,path(mouth,filling,r*.46,-r*.32),v,Math.max(4,r*.05)*(1-j*.24),compact,'#c636ff',ms+j*120,.54);}
  glow(c,filling,r*.28*(.4+.6*Math.sin(ms*.013)**2),'#e733ffb8');
  spiral(c,filling,r*.32,ms*1.28,.6*tiltPulse,compact);
 }
 if(ms>1450||reduced){glow(c,tip,r*.36*(.55+.45*Math.sin(ms*.014)**2),'#f239ffac');if(!reduced)spiral(c,tip,r*.33,ms*1.6,.87*release,compact);}
 }
 if(grok&&mark.hero&&!reduced&&ms>=65&&ms<=1030){const q=clamp((ms-65)/670);stream(c,path(mark.hero,center,r*.37,r*.44),q,Math.max(4,r*.044),compact,'#ed305b',ms,.56);}
 // Fan out distinct arcs from the same injector to actual, public buff recipients.
 for(let i=0;i<mark.buffs.length;i++){
  const b=mark.buffs[i]!,launch=1840+i*140,q=reduced?1:clamp((ms-launch)/780);
  if(q<=0)continue;c.globalAlpha=fade;
  // Keep the travel origin fixed to the plunger release position; moving camera/prop cannot snap the trail.
  const launched=ritualPose(center,r,launch,false),origin={x:launched.inject.x-Math.sin(launched.angle)*injectH*.48,y:launched.inject.y+Math.cos(launched.angle)*injectH*.48};
  const lift=r*(.50+.10*i),bend=(i%2?-1:1)*r*.52;
  const base=path(grok?center:origin,b.at,lift,bend);
  const curve=(u:number)=>{const p=base(u),arc=Math.sin(Math.PI*u);return {x:p.x+Math.sin(u*8+ms*.008+i)*r*.075*arc,y:p.y+Math.cos(u*9-ms*.006+i)*r*.055*arc};};
  if(q<1){const v=smooth(q);stream(c,curve,v,Math.max(5,r*.064),compact,'#ed43ff',ms,.62);glow(c,curve(v),r*.25,'#ff75debc');}
  else {const age=reduced?180:ms-launch-780;glow(c,b.at,r*.36,'#e24dffac');if(!reduced){const v=clamp(age/740);spiral(c,b.at,r*(.24+.11*v),ms*1.7,1-v,compact);c.globalAlpha=fade*(1-v);seal(c,b.at,r*(.22+.15*v),ms,compact);for(let j=0;j<(compact?7:16);j++){const a=j*2.399+ms*.006,rr=r*(.14+v*.37);c.fillStyle=j%2?'#ffd1ff':'#e344ff';c.beginPath();c.ellipse(b.at.x+Math.cos(a)*rr,b.at.y+Math.sin(a)*rr*.42-v*r*.35,2+v,1.4,a,0,tau);c.fill();}}c.globalAlpha=fade;text(c,'+'+b.amount+' ATK',{x:b.at.x,y:Math.max(16,b.at.y-r*.27)},compact?13:19,'#ffcef9');}
 }
 c.globalAlpha=fade;
 if(mark.hero){text(c,'−'+mark.hpPaid+' HP',{x:mark.hero.x,y:Math.max(16,Math.min(h-18,mark.hero.y-30))},compact?13:19,'#ff8394');}
 text(c,'MADNESS INFUSION · '+mark.stage+'/3',{x:center.x,y:Math.max(20,center.y-r*.80)},size);
 text(c,mark.buffs.length?mark.buffs.length+' CREATURE'+(mark.buffs.length===1?'':'S')+' EMPOWERED · THIS TURN':'NO ATK GAIN',{x:center.x,y:Math.max(41,center.y-r*.80+25)},compact?10:14,'#ffc0f3');
 c.restore();
}
