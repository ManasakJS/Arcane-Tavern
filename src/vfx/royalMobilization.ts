import {drawGrokPrimary} from './grokMotion';
import type{GameEvent}from '@/engine/events';import type{Point}from './types';import type{SpellCue,SpellAnchors}from './spellShowcase';
import{ribbon,cubic}from './cathedralJudgment';
import gate from './mobilize-gate.webp';import horn from './mobilize-horn.webp';import knight from './mobilize-knight.webp';import shield from './mobilize-shield.webp';
export const ROYAL_MOBILIZATION_ID='ccr-yellow-126';
export const MOBILIZE_MS=4380,MOBILIZE_REDUCED_MS=680;
export type MobilizeMark={summons:Point[];missed:number;buffs:{at:Point;attack:number;health:number}[]};
export function planMobilize(e:Extract<GameEvent,{type:'ROYAL_MOBILIZATION_RESOLVED'}>,a:Pick<SpellAnchors,'board'|'hero'|'slot'>):SpellCue|null{
 const own=a.board(e.playerId)??a.hero(e.playerId),opp=a.board(e.playerId==='player'?'ai':'player');if(!own)return null;
 return{cardId:ROYAL_MOBILIZATION_ID,cinematic:'royalMobilization',kind:'ritual',motif:'steel',signature:'invoke',at:opp?{x:(own.x+opp.x)/2,y:(own.y+opp.y)/2}:own,width:Math.max(280,a.board(e.playerId)?.width??0),delay:0,seed:126,scale:1.2,glow:'#f7c162',accent:'#ffdfa5',core:'#fff5d5',mobilizeMark:{summons:e.summons.flatMap(s=>{const p=a.slot?.(e.playerId,s);return p?[p]:[]}),missed:e.missed,buffs:e.buffs.flatMap(b=>{const p=a.slot?.(e.playerId,b.slot);return p?[{at:p,attack:b.attack,health:b.health}]:[]})}};
}
const urls=[gate,horn,knight,shield];let imgs:HTMLImageElement[]|undefined;
export function warmMobilize(){if(typeof Image==='undefined'||imgs)return;imgs=urls.map(src=>{const i=new Image();i.decoding='async';i.src=src;return i;});}
const tau=Math.PI*2,clamp=(v:number)=>Math.max(0,Math.min(1,v)),ease=(v:number)=>{const t=clamp(v);return t*t*(3-2*t);};
function glow(c:CanvasRenderingContext2D,p:Point,r:number,color:string){r=Math.max(1,r);const g=c.createRadialGradient(p.x,p.y,0,p.x,p.y,r);g.addColorStop(0,color);g.addColorStop(1,'#ffde7000');c.fillStyle=g;c.beginPath();c.arc(p.x,p.y,r,0,tau);c.fill();}
function text(c:CanvasRenderingContext2D,s:string,p:Point,z:number){c.font='900 '+z+'px system-ui,sans-serif';c.textAlign='center';c.textBaseline='middle';c.strokeStyle='#30200a';c.lineWidth=4;c.strokeText(s,p.x,p.y);c.fillStyle='#fff0b8';c.fillText(s,p.x,p.y);}
function spr(c:CanvasRenderingContext2D,i:number,p:Point,h:number,a=0,sx=1){const img=imgs?.[i];if(!img?.complete||!img.naturalWidth||h<=0)return;const w=h*img.naturalWidth/img.naturalHeight;c.save();c.translate(p.x,p.y);c.rotate(a);c.scale(sx,1);c.drawImage(img,-w/2,-h/2,w,h);c.restore();}
// The stationary torso, articulated forward and back legs and overlapping
// lower skirt bands give the royal herald a marching gait. This is a
// symbol of recruitment, not a substitute portrait for the random card.
function marcher(c:CanvasRenderingContext2D,p:Point,h:number,phase:number,reduced:boolean){const a=imgs?.[2];if(!a?.complete||!a.naturalWidth)return;const w=h*a.naturalWidth/a.naturalHeight,sh=a.naturalHeight,sw=a.naturalWidth,cut=Math.round(sh*.65),gait=reduced?0:Math.sin(phase),bob=reduced?0:Math.abs(Math.cos(phase))*h*.028;
 c.save();c.translate(p.x,p.y-bob);c.rotate(gait*.027);
 c.drawImage(a,0,0,sw,cut+3,-w/2,-h/2,w,h*(cut+3)/sh);
 for(let j=0;j<2;j++){const x=j*sw/2,dx=Math.sin(phase+j*Math.PI)*w*.13,dy=Math.max(0,Math.cos(phase+j*Math.PI))*h*.035;c.drawImage(a,x,cut,sw/2,sh-cut,-w/2+j*w/2+dx,-h/2+h*cut/sh-dy,w/2,h*(sh-cut)/sh+1);}
 c.restore();
}
function wave(c:CanvasRenderingContext2D,p:Point,r:number,ms:number,compact:boolean){for(let j=0;j<(compact?3:5);j++){const a=ms*.0038+j*tau/5,curve=(u:number)=>{const theta=a+u*4.9,rr=r*(.91-.48*u);return{x:p.x+Math.cos(theta)*rr,y:p.y+Math.sin(theta)*rr*.36-u*r*.32}};ribbon(c,curve,1,.85,r*.026,'#ffd169',compact);}}
export function drawMobilize(c:CanvasRenderingContext2D,at:Point,width:number,m:MobilizeMark,ms:number,compact:boolean,reduced:boolean){
 const life=reduced?MOBILIZE_REDUCED_MS:MOBILIZE_MS;if(ms<0||ms>=life)return;warmMobilize();
 const w=c.canvas.clientWidth||c.canvas.width||960,h=c.canvas.clientHeight||c.canvas.height||540,r=Math.min(w*.39,h*.42,Math.max(95,width*.45)),p={x:Math.max(r*.94,Math.min(w-r*.94,at.x)),y:Math.max(r*.94,Math.min(h-r*.94,at.y))},t=ms/life,fade=ease(t/.08)*(1-ease((t-.88)/.12)),rise=reduced?1:ease(ms/820),sound=reduced?1:ease((ms-630)/550);
 c.save();c.globalAlpha=fade;const bg=c.createRadialGradient(p.x,p.y,r*.04,p.x,p.y,Math.max(w,h)*.72);bg.addColorStop(0,'#bb914632');bg.addColorStop(.45,'#433113b0');bg.addColorStop(1,'#100d08ec');c.fillStyle=bg;c.fillRect(0,0,w,h);
 const grok=drawGrokPrimary(c,'mobilize',p,Math.min(w*.98,r*3.4),ms,life,reduced,m,1);
 if(!grok){
 const door={x:p.x,y:p.y+(1-rise)*r*.42};glow(c,door,r*1.32,'#e8be6178');c.globalAlpha=fade*rise;spr(c,0,door,r*1.44*rise,0,.85+.15*rise);
 c.globalAlpha=fade*sound;const hornP={x:p.x+r*.48,y:p.y-r*.21};spr(c,1,hornP,r*.77,-.12+Math.sin(ms*.009)*.055*sound);
 if(!reduced)wave(c,{x:p.x,y:p.y+r*.3},r*.94,ms,compact);
 }
 const origin={x:p.x,y:p.y+r*.24};
 m.summons.forEach((dst,i)=>{const start=1150+i*(m.summons.length>4?84:145),q=reduced?1:ease((ms-start)/860);if(q<=0)return;
 const curve=(u:number)=>cubic(origin,{x:origin.x+(dst.x-origin.x)*.45,y:origin.y+r*.55},{x:dst.x-(dst.x-origin.x)*.17,y:dst.y-r*.32},dst,u);
 c.globalAlpha=fade;if(!reduced&&q<1){ribbon(c,curve,q,.57,r*.034,'#ffc459',compact);const point=curve(q);glow(c,point,r*.19,'#fff2c39c');marcher(c,point,r*(.39-.08*q),ms*.022+i*1.4,reduced);return;}
 const age=reduced?350:ms-start-860,dis=reduced?0:ease((age-240)/670);c.globalAlpha=fade*(1-dis);glow(c,dst,r*(.30+.24*dis),'#ffe1a89c');marcher(c,dst,r*.31,age*.012+i,reduced);if(!reduced)wave(c,dst,r*.29,age,compact);
 });
 m.buffs.forEach((b,i)=>{const start=2780+i*45,q=reduced?1:ease((ms-start)/350);if(q<=0)return;const age=ms-start,tail=reduced?0:ease((age-580)/400);c.globalAlpha=fade*(1-tail);glow(c,b.at,r*.27,'#ffd970c0');spr(c,3,b.at,Math.min(r*.31,compact?42:63)*q,.18*(1-q));if(!reduced)wave(c,b.at,r*.30,ms,compact);if(q>.52)text(c,'+'+b.attack+'/+'+b.health,{x:b.at.x,y:Math.max(15,b.at.y-r*.25)},compact?12:17);});
 c.globalAlpha=fade;const ty=Math.max(20,p.y-r*.94);text(c,'ROYAL MOBILIZATION',{x:p.x,y:ty},Math.min(26,Math.max(15,w*.039)));text(c,m.summons.length+' SUMMONED · '+m.missed+' UNPLACED',{x:p.x,y:ty+23},compact?11:14);c.restore();
}
