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
function stream(c:CanvasRenderingContext2D,curve:(t:number)=>Point,q:number,sz:number,compact:boolean,color:string){ribbon(c,curve,q,.40,sz,color,compact);const n=compact?7:16;for(let j=0;j<n;j++){const t=q-j*.025;if(t<=0||t>=1)continue;const p=curve(t);const radius=Math.max(.7,sz*(1-j/n)*.21);c.fillStyle=j%3?'#ffdbf9':'#ff6389';c.beginPath();c.ellipse(p.x+Math.sin(j*2.4+q*6)*sz*.6,p.y+Math.cos(j*1.7)*sz*.4,radius,radius*.6,j,0,tau);c.fill();}}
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
 const start=smooth(ms/450),unseal=reduced?1:smooth((ms-350)/650),pour=reduced?1:smooth((ms-950)/720),fire=reduced?1:smooth((ms-1770)/900);
 const bottleH=r*1.18,stopH=bottleH*.32,injectH=r*1.56;
 const bottle={x:center.x-r*.42,y:center.y+r*.06},inject={x:center.x+r*.43,y:center.y+r*.035};
 const tilt=-.21*pour+.20*fire,ang=-.45+.90*pour-.35*fire;
 const mouth={x:bottle.x+Math.sin(tilt)*bottleH*.46,y:bottle.y-Math.cos(tilt)*bottleH*.46};
 const tip={x:inject.x-Math.sin(ang)*injectH*.48,y:inject.y+Math.cos(ang)*injectH*.48};
 const ringAt={x:center.x,y:center.y+r*.57};glow(c,center,r*1.55,'#8700ba80');seal(c,ringAt,r*.94*start,ms,compact);
 c.globalAlpha=fade*start;
 if(!reduced){
  // Actual HP payment fuels the ritual. Draw a traveling stream from the caster only.
  if(mark.hero&&ms>=100&&ms<1050){const q=clamp((ms-100)/650);stream(c,path(mark.hero,mouth,r*.32,r*.38),q,Math.max(3,r*.027),compact,'#ed305b');}
  const count=compact?14:38;for(let j=0;j<count;j++){const a=j*2.399+ms*.0017,q=(j*.173+ms*.00072)%1,rad=r*(.6+.40*q),p={x:center.x+Math.cos(a)*rad,y:ringAt.y+Math.sin(a)*rad*.33-q*r*1.17};c.globalAlpha=fade*Math.sin(q*Math.PI)*.7;c.fillStyle=j%3?'#b94bff':'#ff5572';c.beginPath();c.ellipse(p.x,p.y,1.5+3*q,1+q,a,0,tau);c.fill();}
 }
 c.globalAlpha=fade*(1-.78*fire);image(c,0,bottle,bottleH,tilt);image(c,1,{x:mouth.x-r*.48*unseal,y:Math.max(stopH*.58+12,mouth.y-stopH*.40-r*.12*unseal)},stopH,tilt-unseal*.73);
 // Fluid ripples in the opened glass; the cap is a separate moving sprite.
 if(!reduced){c.save();c.translate(bottle.x,bottle.y);c.rotate(tilt);c.beginPath();c.ellipse(0,bottleH*.13,bottleH*.25,bottleH*.19,0,0,tau);c.clip();for(let j=0;j<3;j++){const curve=(u:number)=>({x:mix(-bottleH*.30,bottleH*.30,u),y:bottleH*(.14+.04*j)+Math.sin(u*9-ms*.009+j)*bottleH*.065});ribbon(c,curve,1,1,bottleH*.009,'#ca25ff',compact);}c.restore();}
 c.globalAlpha=fade*(.55+.45*pour);image(c,2,inject,injectH,ang);
 if(!reduced&&ms>=850&&ms<1900){const q=clamp((ms-850)/650);stream(c,path(mouth,{x:inject.x+Math.sin(ang)*injectH*.06,y:inject.y-injectH*.09},r*.45,-r*.25),q,Math.max(4,r*.045),compact,'#b920ff');}
 if(ms>1500||reduced)glow(c,tip,r*.32*(.55+.45*Math.sin(ms*.014)**2),'#f239ffac');
 // Fan out distinct arcs from the same injector to actual, public buff recipients.
 for(let i=0;i<mark.buffs.length;i++){
  const b=mark.buffs[i]!,launch=1840+i*140,q=reduced?1:clamp((ms-launch)/780);
  if(q<=0)continue;c.globalAlpha=fade;
  const curve=path(tip,b.at,r*(.36+.10*i),(i%2?-1:1)*r*.36);
  if(q<1){const v=smooth(q);stream(c,curve,v,Math.max(4,r*.047),compact,'#ed43ff');
    // Twin smaller filaments braid around the traveling energy, tapering to a common tip.
    for(const sign of [-1,1]){const helix=(u:number)=>{const p=curve(u),amp=Math.sin(Math.PI*u)*r*.048;return {x:p.x+Math.cos(u*12-ms*.01)*amp*sign,y:p.y+Math.sin(u*12-ms*.01)*amp*sign};};ribbon(c,helix,v,.32,Math.max(1,r*.014),'#f888fb',compact);}
    glow(c,curve(v),r*.20,'#ff75debc');}
  else {const age=reduced?180:ms-launch-780;glow(c,b.at,r*.36,'#e24dffac');if(!reduced){const v=clamp(age/740);c.globalAlpha=fade*(1-v);seal(c,b.at,r*(.22+.15*v),ms,compact);for(let j=0;j<(compact?7:16);j++){const a=j*2.399+ms*.006,rr=r*(.14+v*.37);c.fillStyle=j%2?'#ffd1ff':'#e344ff';c.beginPath();c.ellipse(b.at.x+Math.cos(a)*rr,b.at.y+Math.sin(a)*rr*.42-v*r*.35,2+v,1.4,a,0,tau);c.fill();}}c.globalAlpha=fade;text(c,'+'+b.amount+' ATK',{x:b.at.x,y:Math.max(16,b.at.y-r*.27)},compact?13:19,'#ffcef9');}
 }
 c.globalAlpha=fade;
 if(mark.hero){text(c,'−'+mark.hpPaid+' HP',{x:mark.hero.x,y:Math.max(16,Math.min(h-18,mark.hero.y-30))},compact?13:19,'#ff8394');}
 text(c,'MADNESS INFUSION · '+mark.stage+'/3',{x:center.x,y:Math.max(20,center.y-r*.80)},size);
 text(c,mark.buffs.length?mark.buffs.length+' CREATURE'+(mark.buffs.length===1?'':'S')+' EMPOWERED · THIS TURN':'NO ATK GAIN',{x:center.x,y:Math.max(41,center.y-r*.80+25)},compact?10:14,'#ffc0f3');
 c.restore();
}
