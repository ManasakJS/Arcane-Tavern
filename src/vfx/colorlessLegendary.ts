import {drawGrokPrimary} from './grokMotion';
import type { GameEvent } from '@/engine/events';
import type { ManaColor } from '@/engine/types';
import type { Point } from './types';
import type { SpellAnchors,SpellCue } from './spellShowcase';
import { cubic,ribbon } from './cathedralJudgment';
import gate from './armory-gate.webp';import door from './armory-door.webp';import crest from './armory-crest.webp';import card from './armory-card.webp';
import wok from './rice-wok.webp';import spatula from './rice-spatula.webp';import mound from './rice-mound.webp';import grains from './rice-grains.webp';import crystal from './rice-crystal.webp';import plate from './rice-plate.webp';
export const ARMORY_ID='ex-neutral-035',FRIED_RICE_ID='dec13-eden-029';
export const ARMORY_MS=3650,RICE_MS=3750,COLORLESS_REDUCED_MS=390;
export type ArmoryMark={origin:Point;hand:()=>Point|null;deck:Point|null;returned:boolean;drawn:number};
export type RiceMark={amount:number;color:ManaColor|null;destination:Point};
type Cast=Extract<GameEvent,{type:'SPELL_CAST'}>;
export function planArmory(cast:Cast,a:SpellAnchors,events:readonly GameEvent[]):SpellCue|null{
 const e=events.find((v):v is Extract<GameEvent,{type:'ARMORY_RETURN_RESOLVED'}>=>v.type==='ARMORY_RETURN_RESOLVED'&&v.instanceId===cast.instanceId&&v.playerId===cast.playerId);
 if(!e)return null;
 const origin=a.slot?.(e.ownerId,e.slot)??(cast.target?a.target(cast.target):null)??a.board(e.ownerId)??a.hero(e.ownerId);
 const own=a.board(cast.playerId)??a.hero(cast.playerId),foe=a.board(cast.playerId==='player'?'ai':'player');
 if(!origin||!own)return null;
 const at=foe?{x:(own.x+foe.x)/2,y:(own.y+foe.y)/2}:own;
 return{cardId:ARMORY_ID,kind:'ritual',cinematic:'returnArmory',at,width:Math.max(280,a.board(cast.playerId)?.width??0),motif:'steel',signature:'invoke',delay:0,scale:1,seed:35072,glow:'#99d9f9',accent:'#c9b8a0',core:'#f7fcff',armoryMark:{origin,returned:e.returned,drawn:e.drawn,deck:a.deck?.(e.ownerId)??null,hand:()=>a.draw?.(e.ownerId)??a.hero(e.ownerId)}};
}
export function planFriedRice(cast:Cast,a:SpellAnchors,events:readonly GameEvent[]):SpellCue|null{
 const e=events.find((v):v is Extract<GameEvent,{type:'FRIED_RICE_RESOLVED'}>=>v.type==='FRIED_RICE_RESOLVED'&&v.instanceId===cast.instanceId&&v.playerId===cast.playerId);
 if(!e)return null;
 const own=a.board(cast.playerId)??a.hero(cast.playerId);if(!own)return null;
 const foe=a.board(cast.playerId==='player'?'ai':'player'),at=foe?{x:(own.x+foe.x)/2,y:(own.y+foe.y)/2}:own;
 return{cardId:FRIED_RICE_ID,kind:'ritual',cinematic:'friedRice',at,width:Math.max(280,a.board(cast.playerId)?.width??0),motif:'light',signature:'mana',delay:0,scale:1,seed:29072,glow:'#ffc565',accent:'#ffdfaf',core:'#fff9da',riceMark:{amount:e.amount,color:e.color,destination:(e.color?a.resource?.(e.playerId,e.color):null)??a.hero(e.playerId)??own}};
}
const urls=[gate,door,crest,card,wok,spatula,mound,grains,crystal,plate];let imgs:HTMLImageElement[]|undefined;
export function warmColorless(){if(imgs||typeof Image==='undefined')return;imgs=urls.map(src=>{const i=new Image();i.decoding='async';i.src=src;return i;});}
const tau=Math.PI*2,clamp=(v:number)=>Math.max(0,Math.min(1,v)),ease=(v:number)=>{const q=clamp(v);return q*q*(3-2*q);};
const stage=(ms:number,a:number,b:number)=>ease((ms-a)/(b-a));
function glow(c:CanvasRenderingContext2D,p:Point,r:number,color:string){r=Math.max(r,1);const g=c.createRadialGradient(p.x,p.y,0,p.x,p.y,r);g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');c.fillStyle=g;c.beginPath();c.arc(p.x,p.y,r,0,tau);c.fill();}
function sprite(c:CanvasRenderingContext2D,i:number,p:Point,h:number,a=0,sx=1,sy=1){const img=imgs?.[i];if(!img?.complete||!img.naturalWidth||h<=0)return;const w=h*img.naturalWidth/img.naturalHeight;c.save();c.translate(p.x,p.y);c.rotate(a);c.scale(sx,sy);c.drawImage(img,-w/2,-h/2,w,h);c.restore();}
function label(c:CanvasRenderingContext2D,s:string,p:Point,z:number){c.font='900 '+z+'px system-ui,sans-serif';c.textAlign='center';c.textBaseline='middle';c.lineWidth=4;c.strokeStyle='#17141a';c.strokeText(s,p.x,p.y);c.fillStyle='#fff2cc';c.fillText(s,p.x,p.y);}
function setup(c:CanvasRenderingContext2D,at:Point,width:number,t:number,theme:string){
 const w=c.canvas.clientWidth||c.canvas.width||960,h=c.canvas.clientHeight||c.canvas.height||540,r=Math.min(w*.39,h*.41,Math.max(90,width*.45));
 const p={x:Math.max(r*.92,Math.min(w-r*.92,at.x)),y:Math.max(r*.95,Math.min(h-r*.95,at.y))},alpha=ease(t/.08)*(1-ease((t-.87)/.13));
 c.save();c.globalAlpha=alpha;const grad=c.createRadialGradient(p.x,p.y,r*.03,p.x,p.y,Math.max(w,h)*.78);grad.addColorStop(0,theme+'48');grad.addColorStop(.49,'#25212bb5');grad.addColorStop(1,'#0b1017ee');c.fillStyle=grad;c.fillRect(0,0,w,h);
 return {w,h,p,r,alpha};
}
function orbit(c:CanvasRenderingContext2D,p:Point,r:number,ms:number,color:string,compact:boolean){
 for(let i=0;i<(compact?3:6);i++){const a=ms*.003+i*tau/6,curve=(q:number)=>{const ang=a+q*5.3,rr=r*(.95-q*.57);return{x:p.x+Math.cos(ang)*rr,y:p.y+r*.44+Math.sin(ang)*rr*.32-q*r*.47}};ribbon(c,curve,1,.78,r*.022,color,compact);}
 for(let i=0;i<(compact?9:20);i++){const a=i*2.399+ms*.0013,rr=r*(.38+.59*(i%7)/6),y=p.y+Math.sin(a)*rr*.62;const k=.8+2*(1+Math.sin(ms*.005+i))*.5;c.fillStyle='#fff2c4';c.beginPath();c.arc(p.x+Math.cos(a)*rr,y,k,0,tau);c.fill();}
}
function transfer(c:CanvasRenderingContext2D,from:Point,to:Point,q:number,r:number,i:number,ink:string,compact:boolean,alpha:number){
 if(q<=0||q>=1)return;const dir=from.x<to.x?1:-1,route=(u:number)=>cubic(from,{x:from.x+dir*r*.49,y:from.y-r*.70},{x:to.x-dir*r*.30,y:to.y-r*.46},to,u),v=route(q);
 c.globalAlpha=alpha*(1-ease((q-.92)/.08));if(q<1)ribbon(c,route,q,.48,r*.027,ink,compact);glow(c,v,r*.19,ink+'85');sprite(c,i,v,r*.36*(1-.2*q),.43*Math.sin(q*Math.PI)*dir,.65+.35*Math.abs(Math.cos(q*tau)));
 if(q>.75){c.globalAlpha=alpha*(1-ease((q-.75)/.25));glow(c,to,r*.38,ink+'a0');}
}
export function drawArmory(c:CanvasRenderingContext2D,at:Point,width:number,m:ArmoryMark,ms:number,compact:boolean,reduced:boolean){
 const life=reduced?COLORLESS_REDUCED_MS:ARMORY_MS;if(ms<0||ms>=life)return;warmColorless();
 const t=ms/life,{p,r,w,alpha}=setup(c,at,width,t,'#76b0d2');
 const reveal=reduced?1:stage(ms,80,820),open=reduced?1:stage(ms,550,1380),close=reduced?0:stage(ms,2650,3330),angle=(open-close)*1.46;
 c.globalAlpha=alpha*reveal;
 const centre={x:p.x,y:p.y+r*.08},hh=r*1.48*reveal;
 const grok=drawGrokPrimary(c,'armory',p,Math.min(w*.95,r*3.4),ms,life,reduced,m);
 if(!grok){glow(c,p,r*1.2,'#a1ddfca5');if(!reduced)orbit(c,p,r,ms,'#9edaff',compact);
 sprite(c,0,centre,hh,Math.sin(ms*.003)*.008);
 for(const sign of [-1,1]){const d=r*.24*Math.sin(angle),dp={x:p.x+sign*(r*.185+d),y:p.y+r*.13};sprite(c,1,dp,r*.96*reveal,sign*.025*Math.sin(angle),sign*Math.max(.09,Math.cos(angle)));}
 c.globalAlpha=alpha*open*(1-close);const cp={x:p.x,y:p.y-r*.47};sprite(c,2,cp,r*.47,-.07*Math.sin(ms*.004));}
 if(m.returned){const q=reduced?1:stage(ms,960,1840);c.globalAlpha=alpha;transfer(c,m.origin,centre,q,r,3,'#a4defe',compact,alpha);if(q>.8)glow(c,centre,r*.44,'#d8f8ffbf');}
 const dest=m.hand();if(reduced&&dest&&(m.returned||m.drawn)){glow(c,dest,r*.33,'#c7e4ffd0');if(m.returned)glow(c,m.origin,r*.27,'#c7e4ffa0');}
 if(dest&&m.returned)transfer(c,centre,dest,reduced?1:stage(ms,1840,2530),r,3,'#a6d7ff',compact,alpha);
 if(dest&&m.drawn){transfer(c,m.deck??centre,dest,reduced?1:stage(ms,2390,3180),r,3,'#efcc94',compact,alpha);}
 c.globalAlpha=alpha;const y=Math.max(18,p.y-r*.95);label(c,'RETURN TO THE ARMORY',{x:p.x,y},Math.min(26,Math.max(14,w*.035)));label(c,(m.returned?'CREATURE RETURNED':'NO CREATURE RETURNED')+'  ·  DRAW '+m.drawn,{x:p.x,y:y+22},compact?11:15);c.restore();
}
const manaInk:Record<ManaColor,string>={WHITE:'#fff7da',BLUE:'#4fb8ff',RED:'#ff573d',GREEN:'#6fe174',YELLOW:'#ffdb47',BLACK:'#c16bff',GRAY:'#b9c4d4'};
export function drawFriedRice(c:CanvasRenderingContext2D,at:Point,width:number,m:RiceMark,ms:number,compact:boolean,reduced:boolean){
 const life=reduced?COLORLESS_REDUCED_MS:RICE_MS;if(ms<0||ms>=life)return;warmColorless();const t=ms/life,{p,r,w,alpha}=setup(c,at,width,t,'#cf9444');
 const reveal=reduced?1:stage(ms,50,650),serve=reduced?1:stage(ms,1690,2390),lift=reduced?0:Math.sin(Math.PI*clamp((ms-580)/1090));
 const spin=reduced?0:Math.sin((ms-460)*.016)*lift,base={x:p.x,y:p.y+r*.26};c.globalAlpha=alpha*reveal;
 c.globalAlpha=alpha*reveal*(1-serve);
 const grok=drawGrokPrimary(c,'rice',p,Math.min(w*.95,r*3.4),ms,Math.min(life,1690),reduced,m);
 if(!grok){glow(c,base,r*1.15,'#ffbe647d');if(!reduced)orbit(c,p,r,ms,'#ffc76c',compact);
 sprite(c,4,{x:base.x,y:base.y+lift*r*.16},r*.73,spin*.12);
 const spat={x:p.x+r*.44-spin*r*.36,y:p.y-r*.21-lift*r*.12};sprite(c,5,spat,r*.97,-.45-spin*.65);
 const count=compact?4:8;
 for(let i=0;i<count;i++){const q=clamp((ms-500-i*55)/950),arc=Math.sin(Math.PI*q),a=q*3.9+i*.82;
   if(q<=0||q>=1||reduced)continue;const x=p.x+Math.cos(a)*r*.48*arc,y=base.y-r*.84*arc; c.globalAlpha=alpha*arc*(1-serve);sprite(c,7,{x,y},r*.16+.12*r*(i%3),a*.3);glow(c,{x,y},r*.07,'#ffcb687a'); }
 c.globalAlpha=alpha*reveal*(1-serve);sprite(c,6,{x:p.x,y:base.y-r*.18-lift*r*.54},r*.47,spin*.19);}
 c.globalAlpha=alpha*serve;const dish={x:p.x,y:p.y+r*.25};sprite(c,9,dish,r*.43);sprite(c,6,{x:dish.x,y:dish.y-r*.18},r*.55*serve,Math.sin(ms*.004)*.02);
 const ink=m.color?manaInk[m.color]:'#fff4d6';
 if(reduced&&m.amount){glow(c,m.destination,r*.33,ink+'c0');sprite(c,8,m.destination,r*.28);}
 for(let i=0;i<m.amount;i++){const q=reduced?1:stage(ms,2280+i*120,3090+i*120),a=i*tau/Math.max(1,m.amount);if(q<=0)continue;
 const from={x:p.x+Math.cos(a)*r*.25,y:p.y-r*.12+Math.sin(a)*r*.17};transfer(c,from,m.destination,q,r,8,ink,compact,alpha);}
 c.globalAlpha=alpha;const y=Math.max(18,p.y-r*.95);label(c,'HEAVENLY FRIED RICE',{x:p.x,y},Math.min(26,Math.max(14,w*.039)));label(c,m.amount?'+'+m.amount+' TEMP '+m.color+' MANA':'NO MANA GAINED',{x:p.x,y:y+22},compact?11:15);c.restore();
}
