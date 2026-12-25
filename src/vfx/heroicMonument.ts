import {drawGrokPrimary} from './grokMotion';
import type{GameEvent}from '@/engine/events';import type{PlayerId}from '@/engine/types';import type{Point}from './types';import type{SpellCue,SpellAnchors}from './spellShowcase';import{cubic,ribbon}from './cathedralJudgment';
import statue from './monument-statue.webp';import laurel from './monument-laurel.webp';import shield from './monument-shield.webp';import medal from './monument-medal.webp';import plinth from './monument-plinth.webp';import spirit from './monument-spirit.webp';import cardBack from './imperial-card.webp';
export const MONUMENT_ID='ccr-yellow-129',MONUMENT_ENTRY_MS=3900,MONUMENT_CHOICE_MS=3980,MONUMENT_PULSE_MS=980,MONUMENT_REDUCED_MS=650;
type Result=Extract<GameEvent,{type:'MONUMENT_VFX'}>;type Mode='enter'|Result['mode'];
export type MonumentMark={mode:Mode;field:Point;hero:Point;hand:Point;points:number;cost:number;source:Point|null;buffs:{at:Point;attack:number;health:number}[];discounts:number[];armor:number;cardCount:number;};
type Anchors=Pick<SpellAnchors,'board'|'hero'|'field'|'slot'|'draw'>;
function plan(side:PlayerId,id:string|undefined,a:Anchors,mode:Mode,meta?:Result):SpellCue|null{
 const own=a.board(side)??a.hero(side),other=a.board(side==='player'?'ai':'player'),hero=a.hero(side)??own,field=(id?a.field?.(id):null)??own;
 if(!own||!field||!hero)return null;
 return{cardId:MONUMENT_ID,cinematic:'heroicMonument',kind:'ritual',motif:'steel',signature:'invoke',at:mode==='point'||mode==='double'?field:other?{x:(own.x+other.x)/2,y:(own.y+other.y)/2}:own,width:Math.max(280,a.board(side)?.width??0),delay:0,scale:1.3,seed:129,glow:'#e6c16e',accent:'#fff0aa',core:'#fff8e5',monumentMark:{mode,field,hero,hand:a.draw?.(side)??hero,points:meta?.points??0,cost:meta?.cost??0,source:meta?.sourceSlot!==undefined?a.slot?.(side,meta.sourceSlot)??null:null,buffs:meta?.buffs?.flatMap(b=>{const x=a.slot?.(side,b.slot);return x?[{at:x,attack:b.attack,health:b.health}]:[]})??[],discounts:meta?.discounts??[],armor:meta?.armor??0,cardCount:meta?.cardCount??0}};
}
export const planMonumentEntry=(e:Extract<GameEvent,{type:'FIELD_PLAYED'}>,a:Anchors)=>e.cardId===MONUMENT_ID?plan(e.playerId,e.instanceId,a,'enter'):null;
export const planMonumentResult=(e:Result,a:Anchors)=>plan(e.playerId,e.instanceId,a,e.mode,e);
export function monumentDuration(mode:Mode,reduced:boolean){return reduced?mode==='point'||mode==='double'?380:MONUMENT_REDUCED_MS:mode==='point'||mode==='double'?MONUMENT_PULSE_MS:mode==='enter'?MONUMENT_ENTRY_MS:MONUMENT_CHOICE_MS;}
const urls=[statue,laurel,shield,medal,plinth,spirit,cardBack];let imgs:HTMLImageElement[]|undefined;
export function warmMonument(){if(typeof Image==='undefined'||imgs)return;imgs=urls.map(src=>{const i=new Image();i.decoding='async';i.src=src;return i;});}
const tau=Math.PI*2,clamp=(v:number)=>Math.max(0,Math.min(1,v)),ease=(v:number)=>{const t=clamp(v);return t*t*(3-2*t);};
function glow(c:CanvasRenderingContext2D,p:Point,r:number,col:string){r=Math.max(1,r);const g=c.createRadialGradient(p.x,p.y,0,p.x,p.y,r);g.addColorStop(0,col);g.addColorStop(1,'#fff0a200');c.fillStyle=g;c.beginPath();c.arc(p.x,p.y,r,0,tau);c.fill();}
function text(c:CanvasRenderingContext2D,s:string,p:Point,z:number){c.font='900 '+z+'px system-ui,sans-serif';c.textAlign='center';c.textBaseline='middle';c.strokeStyle='#282023';c.lineWidth=4;c.strokeText(s,p.x,p.y);c.fillStyle='#fff3c2';c.fillText(s,p.x,p.y);}
function spr(c:CanvasRenderingContext2D,i:number,p:Point,h:number,angle=0,sx=1){const a=imgs?.[i];if(!a?.complete||!a.naturalWidth||h<=0)return;const w=h*a.naturalWidth/a.naturalHeight;c.save();c.translate(p.x,p.y);c.rotate(angle);c.scale(sx,1);c.drawImage(a,-w/2,-h/2,w,h);c.restore();}
function orbit(c:CanvasRenderingContext2D,p:Point,r:number,ms:number,compact:boolean){for(let i=0;i<(compact?3:5);i++){const a=ms*.0037+i*tau/5,curve=(u:number)=>{const ang=a+u*5,rr=r*(1-.48*u);return{x:p.x+Math.cos(ang)*rr,y:p.y+Math.sin(ang)*rr*.34-u*r*.25}};ribbon(c,curve,1,.85,r*.025,'#ffd689',compact);}}
function path(from:Point,to:Point,r:number,i=0){return(u:number)=>cubic(from,{x:from.x+(to.x-from.x)*.32,y:from.y-r*.55},{x:to.x+(i%2?1:-1)*r*.25,y:to.y-r*.40},to,u);}
function beam(c:CanvasRenderingContext2D,from:Point,to:Point,r:number,q:number,compact:boolean,i=0){const route=path(from,to,r,i);ribbon(c,route,q,.55,r*.028,'#ffda7b',compact);return route(q);}
export function drawHeroicMonument(c:CanvasRenderingContext2D,at:Point,width:number,m:MonumentMark,ms:number,compact:boolean,reduced:boolean){
 const life=monumentDuration(m.mode,reduced);if(ms<0||ms>=life)return;warmMonument();const w=c.canvas.clientWidth||c.canvas.width||960,h=c.canvas.clientHeight||c.canvas.height||540,t=ms/life,alpha=ease(t/.09)*(1-ease((t-.89)/.11)),r=Math.min(w*.39,h*.41,Math.max(95,width*.43));const p={x:Math.max(r*.94,Math.min(w-r*.94,at.x)),y:Math.max(r*.94,Math.min(h-r*.94,at.y))};
 c.save();c.globalAlpha=alpha;
 if(m.mode==='point'||m.mode==='double'){
  // Tiny overlay, never interrupts battles or dims the whole board.
  const dst=m.mode==='point'?m.field:m.hero,from=m.source??m.field,sz=Math.min(80,w*.15),q=reduced?1:ease(t/.70),where=beam(c,from,dst,sz,q,compact);
  if(m.mode==='point')spr(c,5,where,sz*.8,Math.sin(t*tau)*.25);
  glow(c,dst,sz,'#ffd981b5');spr(c,m.mode==='point'?3:2,dst,sz*.73,ms*.003,.72+.28*Math.abs(Math.cos(ms*.009)));
  if(q>.65)text(c,m.mode==='point'?'+1 HEROISM · '+m.points:'ARMOR ×2: +'+m.armor,{x:Math.max(75,Math.min(w-75,dst.x)),y:Math.max(18,dst.y-sz*.7)},compact?11:14);
  c.restore();return;
 }
 const bg=c.createRadialGradient(p.x,p.y,r*.04,p.x,p.y,Math.max(w,h)*.74);bg.addColorStop(0,'#abb6ca48');bg.addColorStop(.49,'#50412da8');bg.addColorStop(1,'#0d111aeb');c.fillStyle=bg;c.fillRect(0,0,w,h);
 const grok=drawGrokPrimary(c,'monument',p,Math.min(w*.98,r*3.4),ms,life,reduced,m,1);
 const rise=reduced?1:ease(ms/780),halo=reduced?1:ease((ms-540)/670),charge=reduced?1:ease((ms-1100)/570);
 const base={x:p.x,y:p.y+r*.47};
 if(!grok){glow(c,p,r*1.38,'#fff4ac72');
 c.globalAlpha=alpha*rise;spr(c,4,{x:base.x,y:base.y+(1-rise)*r*.35},r*.51*rise);spr(c,0,{x:p.x,y:p.y-r*.13+(1-rise)*r*.41},r*1.20*rise,0,1);
 c.globalAlpha=alpha*halo;spr(c,1,{x:p.x,y:p.y-r*.04},r*1.35*halo,Math.sin(ms*.003)*.037,Math.max(.2,halo));if(!reduced)orbit(c,base,r*.91,ms,compact);}
 const origin={x:p.x,y:p.y+r*.14};
 if(m.cost>0){const n=Math.min(m.cost,8),q=reduced?1:ease((ms-800)/820);
  for(let i=0;i<n;i++){const a=i*tau/n+ms*.002,from={x:p.x+Math.cos(a)*r*.83,y:p.y+r*.07+Math.sin(a)*r*.47},pos=beam(c,from,origin,r,q,compact,i);c.globalAlpha=alpha*(1-ease((ms-1780)/290));spr(c,3,pos,r*.25,ms*.002+i,.8+.2*Math.abs(Math.cos(ms*.006+i)));}
 }
 c.globalAlpha=alpha*charge;
 if(m.mode==='enter'){const q=reduced?1:ease((ms-1900)/760);if(q>0){const pos=beam(c,origin,m.field,r,q,compact);spr(c,3,pos,r*.36,ms*.003);}}
 if(m.mode==='arm'||m.mode==='reward'){
  const q=reduced?1:ease((ms-1750)/760);if(q>0){const pos=beam(c,origin,m.hero,r,q,compact);glow(c,pos,r*.30,'#ffedb59a');spr(c,2,pos,r*.59,Math.sin(q*Math.PI)*.18);if(q>.85)text(c,m.mode==='arm'?'NEXT ARMOR ×2':'+'+m.armor+' ARMOR',{x:Math.max(85,Math.min(w-85,m.hero.x)),y:Math.max(16,m.hero.y-r*.30)},compact?12:17);}
  if(m.mode==='reward'&&m.cardCount){const f=reduced?1:ease((ms-2300)/730);if(f>0){const pos=beam(c,origin,m.hand,r,f,compact,1);spr(c,6,pos,r*.44,-.5*Math.sin(f*Math.PI),.67+.33*Math.abs(Math.cos(f*tau)));}}
 }
 if(m.mode==='discount')m.discounts.forEach((d,i)=>{const q=reduced?1:ease((ms-1800-i*175)/710);if(q<=0)return;const dest={x:m.hand.x+(i-(m.discounts.length-1)/2)*Math.min(50,r*.28),y:m.hand.y-r*.15},pos=beam(c,origin,dest,r,q,compact,i);spr(c,6,pos,r*.45,-.35*Math.sin(q*Math.PI),.65+.35*Math.abs(Math.cos(q*tau)));if(q>.75)text(c,'−'+d,{x:pos.x,y:Math.max(16,pos.y-r*.26)},compact?12:17);});
 if(m.mode==='buff')m.buffs.forEach((b,i)=>{const q=reduced?1:ease((ms-1620-i*80)/690);if(q<=0)return;const pos=beam(c,origin,b.at,r,q,compact,i);spr(c,2,pos,r*.35,.4*Math.sin(q*Math.PI));if(q>.85){glow(c,b.at,r*.30,'#ffe3ad9e');text(c,'+'+b.attack+'/+'+b.health,{x:b.at.x,y:Math.max(15,b.at.y-r*.25)},compact?11:17);}});
 c.globalAlpha=alpha;const ty=Math.max(20,p.y-r*.94);text(c,'MONUMENT OF HEROES',{x:p.x,y:ty},Math.min(26,Math.max(15,w*.038)));
 const labels:Record<Exclude<Mode,'point'|'double'>,string>={enter:'FIELD ESTABLISHED',arm:'NEXT ARMOR GAIN ×2',discount:m.discounts.length+' CARDS DISCOUNTED',buff:m.buffs.length+' CREATURES TEMPORARILY BUFFED',reward:'+'+m.armor+' ARMOR · '+m.cardCount+' CARD'};
 text(c,labels[m.mode],{x:p.x,y:ty+23},compact?11:14);if(m.cost>0)text(c,'−'+m.cost+' HEROISM · '+m.points+' LEFT',{x:p.x,y:Math.min(h-15,p.y+r*.89)},compact?11:15);c.restore();
}
