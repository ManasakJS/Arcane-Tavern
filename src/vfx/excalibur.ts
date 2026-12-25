import {drawGrokPrimary} from './grokMotion';
import type{GameEvent}from '@/engine/events';import type{Point}from './types';import type{SpellCue,SpellAnchors}from './spellShowcase';import{cubic,ribbon}from './cathedralJudgment';
import sword from './excalibur-sword.webp';import altar from './excalibur-altar.webp';import crest from './excalibur-crest.webp';import shards from './excalibur-shards.webp';
export const EXCALIBUR_ID='dec13-midas-037',EXCALIBUR_MS=4260,EXCALIBUR_REDUCED_MS=650;
export type ExcaliburMark={mode:'wave'|'legendary';targets:Point[];count:number;direction:number};
export function planExcalibur(e:Extract<GameEvent,{type:'EXCALIBUR_RESOLVED'}>,a:Pick<SpellAnchors,'board'|'hero'|'slot'>):SpellCue|null{
 const enemy=e.playerId==='player'?'ai':'player',own=a.board(e.playerId)??a.hero(e.playerId),opp=a.board(enemy)??a.hero(enemy);if(!own||!opp)return null;
 return{cardId:EXCALIBUR_ID,cinematic:'excalibur',kind:'ritual',motif:'steel',signature:'impact',at:{x:(own.x+opp.x)/2,y:(own.y+opp.y)/2},width:Math.max(280,a.board(e.playerId)?.width??0),delay:0,seed:37,scale:1.2,glow:'#ffe295',accent:'#8fb9ff',core:'#fffdf0',excaliburMark:{mode:e.mode,targets:e.destroyed.flatMap(i=>{const p=a.slot?.(enemy,i);return p?[p]:[]}),count:e.destroyed.length,direction:Math.sign(opp.y-own.y)||-1}};
}
const urls=[sword,altar,crest,shards];let imgs:HTMLImageElement[]|undefined;
export function warmExcalibur(){if(typeof Image==='undefined'||imgs)return;imgs=urls.map(src=>{const i=new Image();i.decoding='async';i.src=src;return i;});}
const tau=Math.PI*2,clamp=(v:number)=>Math.max(0,Math.min(1,v)),ease=(v:number)=>{const t=clamp(v);return t*t*(3-2*t);};
function glow(c:CanvasRenderingContext2D,p:Point,r:number,color:string){r=Math.max(1,r);const g=c.createRadialGradient(p.x,p.y,0,p.x,p.y,r);g.addColorStop(0,color);g.addColorStop(1,'#ffde7000');c.fillStyle=g;c.beginPath();c.arc(p.x,p.y,r,0,tau);c.fill();}
function text(c:CanvasRenderingContext2D,s:string,p:Point,z:number){c.font='900 '+z+'px system-ui,sans-serif';c.textAlign='center';c.textBaseline='middle';c.strokeStyle='#201605';c.lineWidth=4;c.strokeText(s,p.x,p.y);c.fillStyle='#fff3bc';c.fillText(s,p.x,p.y);}
function spr(c:CanvasRenderingContext2D,i:number,p:Point,h:number,a=0,sx=1){const img=imgs?.[i];if(!img?.complete||!img.naturalWidth||h<=0)return;const w=h*img.naturalWidth/img.naturalHeight;c.save();c.translate(p.x,p.y);c.rotate(a);c.scale(sx,1);c.drawImage(img,-w/2,-h/2,w,h);c.restore();}
// The sprite rotates around the handle, never its center. The blade tip
// draws a real arc with acceleration, a bright curved slash and follow-through.
function blade(c:CanvasRenderingContext2D,pivot:Point,h:number,angle:number){const a=imgs?.[0];if(!a?.complete||!a.naturalWidth||h<=0)return;const w=h*a.naturalWidth/a.naturalHeight;c.save();c.translate(pivot.x,pivot.y);c.rotate(angle);c.drawImage(a,-w/2,-h*.15,w,h);c.restore();}
function tip(p:Point,len:number,angle:number):Point{return{x:p.x-Math.sin(angle)*len,y:p.y+Math.cos(angle)*len};}
function impact(c:CanvasRenderingContext2D,p:Point,r:number,ms:number,compact:boolean,reduced:boolean){const q=reduced?.42:clamp(ms/650);c.save();c.globalAlpha*=1-q*.65;glow(c,p,r*(.30+.64*q),'#fff2a8e0');for(let i=0;i<(compact?3:5);i++){const a=ms*.006+i*tau/5,curve=(u:number)=>{const theta=a+u*5,rr=r*(.24+q*.55)*(1-u*.4);return{x:p.x+Math.cos(theta)*rr,y:p.y+Math.sin(theta)*rr*.55-q*r*.25}};ribbon(c,curve,1,.8,r*.026,'#ffd66d',compact);}spr(c,3,{x:p.x,y:p.y-r*q*.2},r*(.34+q*.62),q*.6);c.restore();}
export function drawExcalibur(c:CanvasRenderingContext2D,at:Point,width:number,m:ExcaliburMark,ms:number,compact:boolean,reduced:boolean){
 const life=reduced?EXCALIBUR_REDUCED_MS:EXCALIBUR_MS;if(ms<0||ms>=life)return;warmExcalibur();const w=c.canvas.clientWidth||c.canvas.width||960,h=c.canvas.clientHeight||c.canvas.height||540,r=Math.min(w*.39,h*.40,Math.max(100,width*.46)),p={x:Math.max(r*.94,Math.min(w-r*.94,at.x)),y:Math.max(r*.94,Math.min(h-r*.94,at.y))},t=ms/life,fade=ease(t/.08)*(1-ease((t-.89)/.11)),rise=reduced?1:ease(ms/820),power=reduced?1:ease((ms-800)/550);
 c.save();c.globalAlpha=fade;const bg=c.createRadialGradient(p.x,p.y,r*.04,p.x,p.y,Math.max(w,h)*.74);bg.addColorStop(0,'#a8814070');bg.addColorStop(.45,'#263154ba');bg.addColorStop(1,'#070915ee');c.fillStyle=bg;c.fillRect(0,0,w,h);
 const grok=drawGrokPrimary(c,'excalibur',p,Math.min(w*.98,r*3.4),ms,Math.min(life,1450),reduced,m,1);
 if(!grok){
 glow(c,p,r*1.43,'#ffe9b475');
 c.globalAlpha=fade*rise;spr(c,1,{x:p.x,y:p.y+r*.48+(1-rise)*r*.22},r*.92*rise,0,1);
 c.globalAlpha=fade*power;spr(c,2,{x:p.x,y:p.y-r*.08},r*1.14*power,ms*.0008,.9);
 }
 const center={x:p.x,y:p.y-r*.33};
 if(!grok&&(!m.targets.length||(!reduced&&ms<1450))){c.globalAlpha=fade*rise;blade(c,{x:center.x,y:center.y+(1-rise)*r*.34},r*1.43*rise,-.40*Math.sin(power*Math.PI));}
 if(m.targets.length&&(reduced||ms>=1450)){
  if(m.mode==='wave'){
   const q=reduced?1:ease((ms-1450)/760),base=m.direction<0?Math.PI:0,angle=base-1.75+q*3.45;const pivot={x:p.x,y:p.y-m.direction*r*.22};c.globalAlpha=fade*(1-ease((ms-2600)/540));
   if(!reduced){const arc=(u:number)=>tip(pivot,r*1.24,base-1.75+u*3.45);ribbon(c,arc,q,.62,r*.069,'#ffce55',compact);blade(c,pivot,r*1.46,angle);}
   // Each actual destroyed slot receives its own travelling crescent,
   // leaving non-target Legendary units completely untouched.
   m.targets.forEach((dst,i)=>{const start=1900+i*68,q=reduced?1:ease((ms-start)/650);if(q<=0)return;const route=(u:number)=>cubic(pivot,{x:pivot.x+(dst.x-pivot.x)*.38,y:pivot.y+m.direction*r*.6},{x:dst.x-(dst.x-pivot.x)*.2,y:dst.y-m.direction*r*.40},dst,u);c.globalAlpha=fade;if(q<1&&!reduced){ribbon(c,route,q,.58,r*.035,'#ffd476',compact);glow(c,route(q),r*.13,'#fff8d2be');}else{const age=reduced?320:ms-start-650;c.globalAlpha=fade*(1-ease((age-780)/520));impact(c,dst,r*.50,age,compact,reduced);text(c,'DESTROYED',{x:dst.x,y:Math.max(14,dst.y-r*.27)},compact?10:14);}});
  }else{
   const dst=m.targets[0],q=reduced?1:ease((ms-1450)/960),length=r*1.24;
   // Approach the target with the hilt leading back, then rotate through a
   // true contact point where the blade's tip lands on the chosen slot.
   const dx=dst.x-center.x,dy=dst.y-center.y,contactAngle=Math.atan2(-dx,dy),angle=contactAngle+(q<.55?(-1.10*(1-ease(q/.55))):.85*ease((q-.55)/.45)),contactPivot={x:dst.x+Math.sin(contactAngle)*length,y:dst.y-Math.cos(contactAngle)*length};
   const pivot=cubic(center,{x:center.x-r*.35,y:center.y-r*.35},contactPivot,contactPivot,Math.min(1,q/.55));const actual=q<.55?pivot:contactPivot;
   c.globalAlpha=fade*(1-ease((ms-3030)/650));if(!reduced){const arc=(u:number)=>tip(contactPivot,length,contactAngle-1.1+1.95*u);ribbon(c,arc,Math.min(1,q),.54,r*.065,'#ffe15e',compact);blade(c,actual,r*1.46,angle);}
   if(q>=.55){const age=reduced?310:Math.max(0,ms-1940);c.globalAlpha=fade;impact(c,dst,r*.64,age,compact,reduced);text(c,'LEGENDARY DESTROYED',{x:Math.max(90,Math.min(w-90,dst.x)),y:Math.max(16,dst.y-r*.30)},compact?10:15);}
  }
 }
 c.globalAlpha=fade;const ty=Math.max(20,p.y-r*.94);text(c,'EXCALIBUR',{x:p.x,y:ty},Math.min(32,Math.max(17,w*.046)));text(c,(m.mode==='wave'?'ROYAL SWEEP':'LEGENDARY EXECUTION')+' · '+m.count+' DESTROYED',{x:p.x,y:ty+23},compact?10:14);if(m.count>0)text(c,'FINAL TRIGGER SUPPRESSED',{x:p.x,y:Math.min(h-16,p.y+r*.90)},compact?10:13);c.restore();
}
