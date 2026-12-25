import {drawGrokPrimary} from './grokMotion';
import {GIANT_PANSA,PANSA_GROVE,pansaPrice} from '@/engine/pansaGrove';
import type {GameState,PlayerId} from '@/engine/types';
import type {GameEvent} from '@/engine/events';
import type {SpellAnchors,SpellCue} from './spellShowcase';
import type {Point} from './types';
import treantArt from './grove-pansa.webp';
import archArt from './grove-arch.webp';
export const ANCIENT_GROVE_ID=PANSA_GROVE;
export const GROVE_MS=2920;
export const GROVE_REDUCED_MS=620;
type Payment='free'|'resource'|'life'|'exile';
export type GroveSummon={side:PlayerId;kind:Payment;cost:number;ordinal:number;slot:number};
export type GroveMark=GroveSummon&{origin:Point;destination:Point};
let treant:HTMLImageElement|undefined,arch:HTMLImageElement|undefined;
export function warmAncientGrove(){
 if(typeof Image==='undefined'||treant)return;
 const load=(src:string)=>{const im=new Image();im.decoding='async';im.src=src;return im;};
 treant=load(treantArt);arch=load(archArt);
}
const bit:Record<Payment,number>={free:0,resource:1,life:2,exile:4};
/** A cinematic is tied to a real MINION_SUMMONED event, not the selected modal
 * option. No reward appears for Stop, opening the exile picker, or a full board. */
export function groveSummonEvents(before:GameState,events:readonly GameEvent[]):Map<string,GroveSummon>{
 const result=new Map<string,GroveSummon>();const p=before.pendingBoardKeepChoice;
 let side:PlayerId|undefined=p?.outcome==='PANSA_MODE'||p?.outcome==='PANSA_EXILE'?p.playerId:undefined;
 let mask=side?p?.pansaMask??0:0,payment:Payment|undefined;
 const hp={player:before.players.player.hero.hp,ai:before.players.ai.hero.hp};
 for(const e of events){
  if(e.type==='CARD_PLAYED'&&e.playerId===side&&e.cardId!==PANSA_GROVE){side=undefined;payment=undefined;}
  if(e.type==='SPELL_CAST'){if(e.cardId===PANSA_GROVE){side=e.playerId;mask=0;payment='free';}else if(e.playerId===side){side=undefined;payment=undefined;}}
  if(e.type==='ABILITY_ACTIVATED'&&e.playerId===side){side=undefined;payment=undefined;}
  if(e.type==='RESOURCE_USED'&&e.playerId===side&&e.color==='GREEN'&&e.costPaid===pansaPrice(mask)&&!(mask&1))payment='resource';
  if(e.type==='HERO_HP_RESET'){if(e.playerId===side&&hp[e.playerId]-e.hp===pansaPrice(mask)&&!(mask&2))payment='life';hp[e.playerId]=e.hp;}
  if(e.type==='DAMAGE_DEALT'&&e.target.kind==='HERO')hp[e.target.playerId]=e.remainingHp;
  if(e.type==='HEALING_DONE'&&e.target.kind==='HERO')hp[e.target.playerId]=e.newHp;
  if(e.type==='GRAVEYARD_UPDATED'&&e.playerId===side&&e.removedCardIds?.length===pansaPrice(mask)&&!e.addedCardIds?.length&&!(mask&4))payment='exile';
  if(e.type==='MINION_SUMMONED'&&e.playerId===side&&e.cardId===GIANT_PANSA&&e.isToken&&payment){
   result.set(e.id,{side,kind:payment,cost:payment==='free'?0:pansaPrice(mask),ordinal:payment==='free'?1:2+[1,2,4].filter(b=>mask&b).length,slot:e.slotIndex});
   mask|=bit[payment];payment=undefined;
  }
 }
 return result;
}
type GroveAnchors=Pick<SpellAnchors,'board'|'hero'|'slot'|'graveyard'>&{resource?:(side:PlayerId)=>Point|null};
export function planAncientGrove(m:GroveSummon,anchors:GroveAnchors):SpellCue|null{
 const own=anchors.board(m.side)??anchors.hero(m.side),foe=anchors.board(m.side==='player'?'ai':'player')??anchors.hero(m.side==='player'?'ai':'player');
 const destination=anchors.slot?.(m.side,m.slot);if((!own&&!foe)||!destination)return null;
 const at=own&&foe?{x:(own.x+foe.x)/2,y:(own.y+foe.y)/2}:own??foe!;
 const origin=(m.kind==='exile'?anchors.graveyard?.(m.side):m.kind==='resource'?anchors.resource?.(m.side):m.kind==='life'?anchors.hero(m.side):at)??own??at;
 return {cardId:PANSA_GROVE,cinematic:'ancientGrove',kind:'ritual',motif:'vine',signature:'bloom',at,width:Math.max(300,anchors.board(m.side)?.width??0),scale:1.2,delay:0,seed:148+m.ordinal,glow:'#1e7e43',accent:'#a2ef83',core:'#fff3bd',groveMark:{...m,origin,destination}};
}
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
const ease=(v:number)=>{let t=clamp(v);return t*t*(3-2*t);};const tau=Math.PI*2;
const hues:Record<Payment,string>={free:'#e4ffac',resource:'#b4ff64',life:'#ff876f',exile:'#bcf6d9'};
function halo(ctx:CanvasRenderingContext2D,x:number,y:number,r:number,color:string,alpha:number){ctx.save();ctx.globalAlpha*=clamp(alpha);const g=ctx.createRadialGradient(x,y,0,x,y,Math.max(1,r));g.addColorStop(0,color);g.addColorStop(1,'#133a2200');ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,Math.max(1,r),0,tau);ctx.fill();ctx.restore();}
// The artwork is still the original sculpted sanctuary and Pansa; the layers below
// make them a living scene instead of two rigid images. Motion is time-based and
// deterministic, so a dropped frame or mirrored board cannot change the actual slot.
function rootPoint(x:number,y:number,a:number,len:number,spread:number,t:number,seed:number):Point{
 const r=len*t, bend=Math.sin(t*4.7+seed)*spread*t;
 return {x:x+Math.cos(a)*r+Math.sin(a)*bend,y:y+Math.sin(a)*r*.46+Math.cos(a)*bend*.46};
}
function growingRoots(ctx:CanvasRenderingContext2D,x:number,y:number,r:number,growth:number,seconds:number,alpha:number,compact:boolean){
 const n=compact?6:10;ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
 for(let i=0;i<n;i++){
  const a=i*tau/n+.13,seed=i*.87,len=r*(.85+.13*Math.sin(i*2.1)),q=clamp((growth-i*.036)*1.3),steps=Math.max(2,Math.ceil(q*12));if(q<=0)continue;
  const points=Array.from({length:steps+1},(_,j)=>rootPoint(x,y,a,len,r*.19,j/steps*q,seed));
  for(const [stroke,size,op] of [['#193922',8,.97],['#478548',4,.95],['#d2ff8d',1.4,.86]] as const){ctx.globalAlpha=alpha*op;ctx.strokeStyle=stroke;ctx.lineWidth=size*(compact?.68:1);ctx.beginPath();ctx.moveTo(points[0]!.x,points[0]!.y);for(const p of points.slice(1))ctx.lineTo(p.x,p.y);ctx.stroke();}
  for(let k=1;k<points.length-1;k+=3){const p=points[k]!,branch=a+((k+i)%2?-.86:.86),l=r*.11*(k/points.length);ctx.globalAlpha=alpha*.82;ctx.strokeStyle='#70bf55';ctx.lineWidth=compact?1.5:2.2;ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.quadraticCurveTo(p.x+Math.cos(branch)*l*.5,p.y+Math.sin(branch)*l*.25,p.x+Math.cos(branch)*l,p.y+Math.sin(branch)*l*.43);ctx.stroke();}
  const head=points[points.length-1]!,spark=1+Math.sin(seconds*9+i)*.22;halo(ctx,head.x,head.y,(compact?12:17)*spark,'#d4ff90ce',alpha*.8);ctx.globalAlpha=alpha;ctx.fillStyle='#f3ffca';ctx.beginPath();ctx.arc(head.x,head.y,compact?1.8:2.5,0,tau);ctx.fill();
 }
 ctx.restore();
}
function leaf(ctx:CanvasRenderingContext2D,x:number,y:number,size:number,a:number,hue:string,alpha:number){
 ctx.save();ctx.globalAlpha*=clamp(alpha);ctx.translate(x,y);ctx.rotate(a);ctx.fillStyle=hue;ctx.beginPath();ctx.moveTo(-size,0);ctx.quadraticCurveTo(-size*.15,-size*.85,size,0);ctx.quadraticCurveTo(size*.12,size*.77,-size,0);ctx.fill();ctx.restore();
}
function portalFilaments(ctx:CanvasRenderingContext2D,x:number,y:number,rx:number,ry:number,seconds:number,alpha:number,growth:number,compact:boolean){
 ctx.save();ctx.lineCap='round';const n=compact?4:7;
 for(let i=0;i<n;i++){
  const spin=seconds*2.15*(i%2?1:-1)+i*tau/n,arc=4.4*growth;
  if(arc<=.01)continue;
  ctx.globalAlpha=alpha*(.4+.18*Math.sin(i+seconds*5));ctx.strokeStyle=i%3?'#9dff82':'#ffe5a4';ctx.lineWidth=(compact?1.4:2.5)*(1-i/n*.4);ctx.beginPath();
  for(let j=0;j<=18;j++){const q=j/18,a=spin+q*arc,ring=.29+.61*q,bx=x+Math.cos(a)*rx*ring,by=y+Math.sin(a)*ry*ring;if(j===0)ctx.moveTo(bx,by);else ctx.lineTo(bx,by);}ctx.stroke();
  const a=spin+arc,hx=x+Math.cos(a)*rx*.9,hy=y+Math.sin(a)*ry*.9;halo(ctx,hx,hy,compact?8:12,'#e7ffb1c0',alpha*.8);
 }
 ctx.restore();
}
function pansaPose(ctx:CanvasRenderingContext2D,im:HTMLImageElement,x:number,y:number,w:number,h:number,seconds:number,anticipate:number,flight:number,compact:boolean){
 // Smooth segmented sway: root-feet stay planted, leafy chest/shoulders breathe
 // and lean into the leap; bounded slices retain the generated character silhouette.
 const sh=im.naturalHeight,sw=im.naturalWidth;if(!sw||!sh)return;
 const bob=Math.sin(seconds*6.4)*(1-flight)*.012, squash=1-anticipate*.085+bob,stretch=1+anticipate*.035-bob*.35;
 const tilt=Math.sin(seconds*4.4)*.025*(1-flight),n=compact?7:12;
 ctx.save();ctx.translate(x,y+h*.50);ctx.rotate(tilt);ctx.scale(stretch,squash);ctx.translate(0,-h*.5);
 // Draw lower sections first to keep the overlap hidden at the horizontal edges.
 for(let i=n-1;i>=0;i--){const q=i/n,end=(i+1)/n,upper=1-(q+end)/2,weight=upper*upper;
  const shift=w*weight*(Math.sin(seconds*5.1+upper*2.1)*.023+anticipate*.035);
  const sy=Math.floor(sh*q),ey=Math.min(sh,Math.ceil(sh*end)+1),dh=(ey-sy)/sh*h;
  ctx.drawImage(im,0,sy,sw,ey-sy,-w/2+shift,-h/2+h*sy/sh,w,dh);
 }
 ctx.restore();
}
function paymentMote(ctx:CanvasRenderingContext2D,x:number,y:number,s:number,a:number,kind:Payment,hue:string,alpha:number){
 if(kind==='resource'){leaf(ctx,x,y,s,a,hue,alpha);return;}
 ctx.save();ctx.translate(x,y);ctx.rotate(a);ctx.globalAlpha*=clamp(alpha);ctx.strokeStyle=hue;ctx.fillStyle=hue;ctx.lineWidth=1.5;ctx.beginPath();
 if(kind==='life'){ctx.moveTo(0,-s);ctx.quadraticCurveTo(s*.8,-s*.1,s*.72,s*.32);ctx.quadraticCurveTo(0,s*1.2,-s*.72,s*.32);ctx.quadraticCurveTo(-s*.8,-s*.1,0,-s);ctx.fill();}
 else{ctx.moveTo(-s*.62,-s);ctx.lineTo(s*.44,-s*.74);ctx.lineTo(s*.68,s*.84);ctx.lineTo(-s*.42,s);ctx.closePath();ctx.stroke();ctx.globalAlpha*=.6;ctx.fill();}
 ctx.restore();
}
export function drawAncientGrove(ctx:CanvasRenderingContext2D,at:Point,width:number,mark:GroveMark,elapsed:number,compact:boolean,reduced:boolean){
 warmAncientGrove();const duration=reduced?GROVE_REDUCED_MS:GROVE_MS;if(elapsed<0||elapsed>=duration)return;
 const w=ctx.canvas.clientWidth||ctx.canvas.width||960,h=ctx.canvas.clientHeight||ctx.canvas.height||540;
 const t=elapsed/duration,seconds=elapsed/1000,fade=ease(t/.10)*(1-ease((t-.89)/.11)),rise=reduced?1:ease(elapsed/520);
 const aw=Math.min(w*.96,h*1.12,Math.max(270,width*1.18)),ah=aw*2/3;
 const x=Math.max(aw*.5,Math.min(w-aw*.5,at.x)),y=Math.max(ah*.5,Math.min(h-ah*.5,at.y)),bottom=y+ah*.47,r=aw*.43;
 const bound=(p:Point)=>({x:Math.max(12,Math.min(w-12,p.x)),y:Math.max(12,Math.min(h-12,p.y))}),origin=bound(mark.origin),goal=bound(mark.destination),hue=hues[mark.kind];
 ctx.save();ctx.globalAlpha=fade;
 const shade=ctx.createRadialGradient(x,y,r*.10,x,y,Math.max(w,h)*.76);shade.addColorStop(0,'#70b13d40');shade.addColorStop(.65,'#16482e88');shade.addColorStop(1,'#06170fbd');ctx.fillStyle=shade;ctx.fillRect(0,0,w,h);
 const grok=drawGrokPrimary(ctx,'grove',{x,y},Math.min(w*.98,aw*1.65),elapsed,duration,reduced,mark,1);
 if(!grok){
 halo(ctx,x,y,r*(1.12+(reduced?0:.08*Math.sin(seconds*5))),'#9af47775',rise);
 for(let i=0;i<3;i++){const radius=r*(.57+i*.17)*rise;ctx.globalAlpha=fade*(.75-i*.14);ctx.strokeStyle=i===0?'#ffe6a5':'#8cf398';ctx.lineWidth=compact?1.7:3;ctx.beginPath();ctx.ellipse(x,bottom-ah*.07,Math.max(1,radius),Math.max(1,radius*.26),0,t*tau+i*.6,t*tau+i*.6+tau*.9);ctx.stroke();}
 // Roots draw outward from the ground, then the doorway fills with spinning filaments.
 if(!reduced){growingRoots(ctx,x,bottom-ah*.08,r*1.06,ease(elapsed/690),seconds,fade*.96,compact);portalFilaments(ctx,x,y+ah*.09,aw*.32,ah*.40,seconds,fade*.82,rise,compact);}
 ctx.globalAlpha=fade;
 if(!grok&&arch?.complete&&arch.naturalWidth){const s=.68+.32*rise,lean=reduced?0:Math.sin(seconds*3.2)*.012*rise;ctx.save();ctx.translate(x,bottom+ah*.18*(1-rise));ctx.rotate(lean);ctx.drawImage(arch,-aw*s/2,-ah*s,aw*s,ah*s);ctx.restore();}
 if(!reduced)portalFilaments(ctx,x,y+ah*.035,aw*.19,ah*.30,seconds+.4,fade*.72,rise,compact);
 }
 // Distinct payment magic carries the actual resource/life/exile cost to the portal.
 // The number of decorative motes is art budget, not a new game effect or count.
 if(mark.kind!=='free'&&!reduced){const n=compact?8:14;for(let i=0;i<n;i++){
  const q=clamp((elapsed-90-i*35)/690);if(q<=0||q>=1)continue;
  const f=ease(q),mid={x:(origin.x+x)/2+(i%3-1)*aw*.11,y:(origin.y+y)/2-ah*.27};
  const point=(s:number)=>({x:(1-s)*(1-s)*origin.x+2*s*(1-s)*mid.x+s*s*x,y:(1-s)*(1-s)*origin.y+2*s*(1-s)*mid.y+s*s*y});
  const end=point(f);ctx.globalAlpha=fade*Math.sin(q*Math.PI);ctx.strokeStyle=hue;ctx.lineWidth=compact?1.5:2.6;ctx.lineCap='round';ctx.beginPath();
  for(let j=0;j<=6;j++){const prev=point(Math.max(0,f-.26+j*.26/6));if(j===0)ctx.moveTo(prev.x,prev.y);else ctx.lineTo(prev.x,prev.y);}ctx.stroke();halo(ctx,end.x,end.y,compact?13:21,hue+'d0',1);
  paymentMote(ctx,end.x,end.y,compact?5:8,seconds*4+i,mark.kind,hue,1);
 }}
 // A brief resource-colored charge as the Pansa emerges, then the leafy body
 // visibly anticipates, crouches and leaps to the actual summoned slot.
 if(!reduced){const charge=Math.max(0,1-Math.abs(elapsed-720)/280);halo(ctx,x,y+ah*.07,aw*.33,hue+'ad',charge*fade);}
 const emerge=reduced?1:ease((elapsed-470)/550), flight=reduced?0:ease((elapsed-1810)/830),anticipate=reduced?0:Math.sin(Math.PI*clamp((elapsed-1380)/480));
 const fullH=Math.min(h*.72,ah*1.19),fullW=fullH*(treant?.naturalWidth&&treant.naturalHeight?treant.naturalWidth/treant.naturalHeight:.78);
 const finalH=Math.max(64,Math.min(compact?110:150,h*.19)),hh=(fullH*(.45+.55*emerge))*(1-flight)+finalH*flight;
 const ww=hh*(fullW/Math.max(1,fullH)),px=x+(goal.x-x)*flight,py=(bottom-fullH*.49+ah*.17*(1-emerge))*(1-flight)+(goal.y-hh*.12)*flight-(reduced?0:Math.sin(flight*Math.PI)*ah*.16);
 if(!reduced&&flight>0&&flight<1){const tail=Math.min(r*.5,Math.hypot(goal.x-x,goal.y-y)*flight*.32);portalFilaments(ctx,px,py,Math.max(10,tail),Math.max(10,tail*.63),seconds,fade*.8,1,compact);}
 if(emerge>0&&flight<.985){ctx.globalAlpha=fade*emerge;halo(ctx,px,py,hh*.53,'#b8fb7c82',1);if(treant?.complete&&treant.naturalWidth){if(reduced)ctx.drawImage(treant,px-ww/2,py-hh/2,ww,hh);else pansaPose(ctx,treant,px,py,ww,hh,seconds,anticipate,flight,compact);}}
 if(!reduced){
  for(let i=0;i<(compact?15:30);i++){const p=(i*.137+t*.95)%1,a=i*2.399+seconds*3.2,spread=r*(.15+.8*p);const lx=x+Math.cos(a)*spread,ly=bottom-p*ah*1.13+Math.sin(a*2)*ah*.06;leaf(ctx,lx,ly,2.7+p*3,a+seconds*2,i%4?'#b6f59a':'#ffdb8b',fade*Math.sin(p*Math.PI)*.9);}
  // Actual landing point: a travelling root network from gate to the real slot,
  // then local outwards shock rings and leaf debris, never at a fake/adjacent slot.
  const route=clamp((elapsed-1760)/825),routeHead={x:x+(goal.x-x)*route,y:bottom-ah*.07+(goal.y-bottom+ah*.07)*route};
  if(route>0&&route<1){ctx.globalAlpha=fade*Math.sin(route*Math.PI)*.96;ctx.strokeStyle='#b5ff84';ctx.lineWidth=compact?2.4:4;ctx.beginPath();ctx.moveTo(x,bottom-ah*.07);ctx.quadraticCurveTo((x+routeHead.x)/2,Math.min(bottom,routeHead.y)-ah*.09,routeHead.x,routeHead.y);ctx.stroke();halo(ctx,routeHead.x,routeHead.y,compact?17:25,'#ecff9cd0',1);}
  const land=clamp((elapsed-2470)/390);if(land>0){growingRoots(ctx,goal.x,goal.y+finalH*.22,finalH*.76,ease(land),seconds,fade*(1-land*.4),compact);for(let i=0;i<3;i++){const q=clamp((elapsed-2550-i*42)/280);if(q<=0||q>=1)continue;const rad=finalH*(.22+1.13*q);ctx.globalAlpha=fade*(1-q)*.95;ctx.strokeStyle=i===0?'#fff4ba':'#98fc87';ctx.lineWidth=3*(1-q)+.7;ctx.beginPath();ctx.ellipse(goal.x,goal.y+finalH*.22,rad,rad*.28,0,0,tau);ctx.stroke();}
   for(let i=0;i<(compact?8:16);i++){const q=clamp((elapsed-2570-i%3*18)/300);if(q<=0||q>=1)continue;const a=i*2.399,dx=Math.cos(a)*finalH*q,dy=Math.sin(a)*finalH*q*.37-Math.sin(q*Math.PI)*finalH*.46;leaf(ctx,goal.x+dx,goal.y+finalH*.22+dy,3+3*(1-q),a+q*4,i%3?'#d6ff99':'#ffeb9b',fade*(1-q));}}
 }
 ctx.globalAlpha=fade;const landPulse=reduced?0:Math.max(0,1-Math.abs(elapsed-2620)/240);
 if(landPulse){halo(ctx,goal.x,goal.y,Math.max(55,finalH*.77),'#d9ff98bd',landPulse);ctx.strokeStyle='#edffbe';ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(goal.x,goal.y+finalH*.28,finalH*.47,finalH*.18,0,0,tau);ctx.stroke();}
 ctx.globalAlpha=fade;const fs=Math.max(11,Math.min(compact?16:24,w*.028)),labelY=Math.min(h-46,bottom+4);ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='800 '+fs+'px system-ui,sans-serif';ctx.fillStyle='#edffd4';ctx.strokeStyle='#071c12';ctx.lineWidth=4;
 const title='SANCTUARY OF THE ANCIENT GROVE';ctx.strokeText(title,x,labelY);ctx.fillText(title,x,labelY);
 ctx.font='800 '+Math.max(10,fs*.65)+'px system-ui,sans-serif';ctx.fillStyle=hue;
 const mode=mark.kind==='free'?'INITIAL SUMMON':mark.kind==='resource'?mark.cost+' FERTILIZER':mark.kind==='life'?mark.cost+' HERO HP':mark.cost+' GRAVEYARD CARDS';
 const info=mode+'  ·  GIANT PANSA #'+mark.ordinal;ctx.strokeText(info,x,labelY+fs);ctx.fillText(info,x,labelY+fs);
 ctx.restore();
}
