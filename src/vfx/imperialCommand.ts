import {drawGrokPrimary} from './grokMotion';
import type {GameEvent} from '@/engine/events';
import type {Point} from './types';
import type {SpellAnchors,SpellCue} from './spellShowcase';
import {cubic,ribbon} from './cathedralJudgment';
import scroll from './imperial-scroll.webp';import stamp from './imperial-seal.webp';import crest from './imperial-crest.webp';import back from './imperial-card.webp';
export const IMPERIAL_COMMAND_ID='ccr-yellow-128';
export const IMPERIAL_MS=4100,IMPERIAL_REDUCED_MS=650;
export type ImperialMark={count:number;discounts:readonly number[];deck:Point|null;hand:Point};
export function planImperialCommand(e:Extract<GameEvent,{type:'IMPERIAL_COMMAND_RESOLVED'}>,a:Pick<SpellAnchors,'board'|'hero'|'deck'|'draw'>):SpellCue|null{
 const own=a.board(e.playerId)??a.hero(e.playerId),foe=a.board(e.playerId==='player'?'ai':'player');if(!own)return null;
 return {cardId:IMPERIAL_COMMAND_ID,cinematic:'imperialCommand',kind:'ritual',motif:'steel',signature:'invoke',at:foe?{x:(own.x+foe.x)/2,y:(own.y+foe.y)/2}:own,width:Math.max(280,a.board(e.playerId)?.width??0),delay:0,seed:128,scale:1.2,glow:'#e4af4f',accent:'#ffdda1',core:'#fff8da',imperialMark:{count:e.drawn,discounts:e.discounts,deck:a.deck?.(e.playerId)??null,hand:a.draw?.(e.playerId)??a.hero(e.playerId)??own}};
}
const urls=[scroll,stamp,crest,back];let imgs:HTMLImageElement[]|undefined;
export function warmImperial(){if(typeof Image==='undefined'||imgs)return;imgs=urls.map(src=>{const i=new Image();i.decoding='async';i.src=src;return i;});}
const tau=Math.PI*2,clamp=(v:number)=>Math.max(0,Math.min(1,v)),ease=(v:number)=>{const t=clamp(v);return t*t*(3-2*t);};
function glow(c:CanvasRenderingContext2D,p:Point,r:number,color:string){r=Math.max(1,r);const g=c.createRadialGradient(p.x,p.y,0,p.x,p.y,r);g.addColorStop(0,color);g.addColorStop(1,'#f5cb4a00');c.fillStyle=g;c.beginPath();c.arc(p.x,p.y,r,0,tau);c.fill();}
function text(c:CanvasRenderingContext2D,s:string,p:Point,z:number){c.font='900 '+z+'px system-ui,sans-serif';c.textAlign='center';c.textBaseline='middle';c.strokeStyle='#2b1800';c.lineWidth=4;c.strokeText(s,p.x,p.y);c.fillStyle='#ffe9aa';c.fillText(s,p.x,p.y);}
function spr(c:CanvasRenderingContext2D,i:number,p:Point,h:number,a=0,sx=1){const img=imgs?.[i];if(!img?.complete||!img.naturalWidth||h<=0)return;const w=h*img.naturalWidth/img.naturalHeight;c.save();c.translate(p.x,p.y);c.rotate(a);c.scale(sx,1);c.drawImage(img,-w/2,-h/2,w,h);c.restore();}
function unroll(c:CanvasRenderingContext2D,p:Point,h:number,q:number){const img=imgs?.[0];if(!img?.complete||!img.naturalWidth||h<=0)return;const sw=img.naturalWidth,sh=img.naturalHeight,w=h*sw/sh,roller=sw*.19,d=w*.19,open=Math.max(.03,q),inner=w*(1-.38)*open;
 c.drawImage(img,0,0,roller,sh,p.x-inner/2-d,p.y-h/2,d,h);
 c.drawImage(img,roller,0,sw-roller*2,sh,p.x-inner/2,p.y-h/2,inner,h);
 c.drawImage(img,sw-roller,0,roller,sh,p.x+inner/2,p.y-h/2,d,h);
}
export function drawImperialCommand(c:CanvasRenderingContext2D,at:Point,width:number,m:ImperialMark,ms:number,compact:boolean,reduced:boolean){
 const life=reduced?IMPERIAL_REDUCED_MS:IMPERIAL_MS;if(ms<0||ms>=life)return;warmImperial();
 const w=c.canvas.clientWidth||c.canvas.width||960,h=c.canvas.clientHeight||c.canvas.height||540,r=Math.min(w*.39,h*.41,Math.max(90,width*.46)),p={x:Math.max(r*.9,Math.min(w-r*.9,at.x)),y:Math.max(r*.93,Math.min(h-r*.93,at.y))},t=ms/life,alpha=ease(t/.09)*(1-ease((t-.87)/.13)),open=reduced?1:ease((ms-150)/950),press=reduced?1:ease((ms-1000)/460),lift=reduced?1:ease((ms-1500)/420);
 c.save();c.globalAlpha=alpha;const bg=c.createRadialGradient(p.x,p.y,r*.04,p.x,p.y,Math.max(w,h)*.74);bg.addColorStop(0,'#9e6b394a');bg.addColorStop(.46,'#452807c1');bg.addColorStop(1,'#0f0804eb');c.fillStyle=bg;c.fillRect(0,0,w,h);
 const grok=drawGrokPrimary(c,'imperial',p,Math.min(w*.98,r*3.4),ms,life,reduced,m,1);
 if(!grok){
 glow(c,p,r*1.38,'#e7b65b65');c.globalAlpha=alpha*open;
 for(let j=0;j<(compact?3:5);j++){const a=ms*.003+j*tau/5,curve=(u:number)=>{const angle=a+u*5.4,rr=r*(1-u*.54);return{x:p.x+Math.cos(angle)*rr,y:p.y+r*.48+Math.sin(angle)*rr*.31-u*r*.21}};ribbon(c,curve,1,.87,r*.028,'#ffc15b',compact);}
 }
 const paper={x:p.x,y:p.y+r*.09};if(!grok)unroll(c,paper,r*1.05,open);
 const stampP={x:Math.min(w-r*.58,p.x+r*.12+lift*r*.62),y:p.y-r*.58+press*r*.49-lift*r*.47};
 c.globalAlpha=alpha*open*(1-lift*.60);if(!grok)spr(c,1,stampP,r*.96,-.35+.45*press+.34*lift);
 c.globalAlpha=alpha*press;glow(c,paper,r*.42,'#fff3a9b5');if(!grok)spr(c,2,{x:p.x,y:p.y+r*.13},r*.44*press,0,1);
 const n=m.discounts.length;
 for(let i=0;i<n;i++){const q=reduced?1:ease((ms-1620-i*110)/520);if(q<=0)continue;const dst={x:p.x+(i-(n-1)/2)*r*.50,y:p.y+r*.59},route=(u:number)=>cubic(paper,{x:paper.x,y:paper.y-r*.42},{x:dst.x,y:dst.y-r*.4},dst,u);const pos=route(q);c.globalAlpha=alpha;if(q<1&&!reduced)ribbon(c,route,q,.7,r*.021,'#ffd17b',compact);spr(c,2,pos,r*.45,Math.sin(ms*.003+i)*.07,.82+.18*Math.abs(Math.cos(ms*.003+i)));if(q>.8)text(c,'−'+m.discounts[i],pos,compact?14:21);}
 for(let i=0;i<m.count;i++){const q=reduced?1:ease((ms-2230-i*135)/730);if(q<=0)continue;const start=m.deck??{x:p.x-r*.66,y:p.y-r*.15},dst=m.hand,route=(u:number)=>cubic(start,{x:p.x-r*.3+i*r*.17,y:p.y-r*.92},{x:dst.x+(i-1)*r*.15,y:dst.y-r*.70},dst,u),pos=route(q);
 c.globalAlpha=alpha*(q>.97?.15:1);if(!reduced&&q<1){ribbon(c,route,q,.4,r*.024,'#ffb84c',compact);glow(c,pos,r*.19,'#ffd885a5');}spr(c,3,pos,r*.44,-.55*Math.sin(q*Math.PI),.55+.45*Math.abs(Math.cos(q*tau)));}
 c.globalAlpha=alpha;const ty=Math.max(20,p.y-r*.94);text(c,'IMPERIAL COMMAND',{x:p.x,y:ty},Math.min(26,Math.max(15,w*.039)));text(c,m.count+' DRAWN · NEXT '+m.discounts.length+' PLAYS',{x:p.x,y:ty+22},compact?11:14);c.restore();
}
