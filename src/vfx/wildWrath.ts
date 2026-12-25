import {drawGrokPrimary} from './grokMotion';
import {WILD_WRATH} from '@/engine/batchTwenty';
import type {GameState,PlayerId} from '@/engine/types';
import type {GameEvent} from '@/engine/events';
import type {Point} from './types';
import type {SpellAnchors,SpellCue} from './spellShowcase';
import beastsArt from './wild-wrath-beasts.webp';
export const WILD_WRATH_ID=WILD_WRATH;
export const WILD_WRATH_MS=3760,WILD_WRATH_REDUCED_MS=680;
export type WildWrathResult={side:PlayerId;buffs:{slot:number;amount:number}[]};
export type WildWrathMark={buffs:{at:Point;amount:number}[]};
let atlas:HTMLImageElement|undefined;
export function warmWildWrath(){if(typeof Image==='undefined'||atlas)return;atlas=new Image();atlas.decoding='async';atlas.src=beastsArt;}
const other=(s:PlayerId):PlayerId=>s==='player'?'ai':'player';
// Honor the actual MINION_BUFFED messages, including stat locks and Abyssal,
// rather than guessing a recipient from every occupied slot.
export function wildWrathResult(before:GameState,side:PlayerId,instanceId:string,events:readonly GameEvent[]):WildWrathResult|null{
 const i=events.findIndex(e=>e.type==='SPELL_CAST'&&e.cardId===WILD_WRATH&&e.instanceId===instanceId&&e.playerId===side);if(i<0)return null;
 const targets=new Map<string,{slot:number;amount:number}>();
 for(const e of events.slice(i+1)){
  if(e.type==='SPELL_CAST'||e.type==='TURN_STARTED'||e.type==='FINAL_TRIGGER_FIRED'||e.type==='ABILITY_ACTIVATED')break;
  if(e.type!=='MINION_BUFFED'||e.playerId!==side||!e.temporary||e.attackDelta!==3||e.healthDelta!==0)continue;
  const id=e.targetInstanceId,m=before.players[side].board.find(m=>m?.instanceId===id);
  if(m&&!targets.has(id))targets.set(id,{slot:m.slotIndex,amount:e.attackDelta});
 }
 return {side,buffs:[...targets.values()]};
}
export function planWildWrath(result:WildWrathResult,a:Pick<SpellAnchors,'board'|'hero'|'slot'>):SpellCue|null{
 const own=a.board(result.side)??a.hero(result.side),foe=a.board(other(result.side))??a.hero(other(result.side));if(!own&&!foe)return null;
 const at=own&&foe?{x:(own.x+foe.x)/2,y:(own.y+foe.y)/2}:own??foe!;
 const buffs=result.buffs.flatMap(b=>{const p=a.slot?.(result.side,b.slot);return p?[{at:p,amount:b.amount}]:[]});
 return {cardId:WILD_WRATH,cinematic:'wildWrath',kind:'ritual',motif:'vine',signature:'bloom',at,width:Math.max(280,a.board(result.side)?.width??0),scale:1.2,delay:0,seed:153,glow:'#2b9855',accent:'#c8f199',core:'#f7dc8a',wildWrathMark:{buffs}};
}
const tau=Math.PI*2,clamp=(v:number)=>Math.max(0,Math.min(1,v)),ease=(f:number)=>{const t=clamp(f);return t*t*(3-2*t);};
function aura(c:CanvasRenderingContext2D,p:Point,r:number,col:string){const g=c.createRadialGradient(p.x,p.y,0,p.x,p.y,Math.max(1,r));g.addColorStop(0,col);g.addColorStop(1,'#17351c00');c.fillStyle=g;c.beginPath();c.arc(p.x,p.y,Math.max(1,r),0,tau);c.fill();}
function title(c:CanvasRenderingContext2D,s:string,p:Point,z:number,col='#e1ffc0'){c.font='900 '+z+'px system-ui,sans-serif';c.textAlign='center';c.textBaseline='middle';c.lineWidth=4;c.strokeStyle='#152019';c.fillStyle=col;c.strokeText(s,p.x,p.y);c.fillText(s,p.x,p.y);}
function ring(c:CanvasRenderingContext2D,p:Point,r:number,phase:number,compact:boolean){c.save();c.translate(p.x,p.y);c.scale(1,.37);c.rotate(phase);for(let i=0;i<3;i++){c.strokeStyle=i===1?'#ffe19a':'#96ed89';c.lineWidth=compact?2.8:4;c.beginPath();c.arc(0,0,Math.max(1,r*(.74+i*.12)),i*.45,i*.45+tau*.85);c.stroke();}const n=compact?8:16;for(let i=0;i<n;i++){const a=i*tau/n;c.save();c.rotate(a);c.translate(r*.80,0);c.strokeStyle=i%2?'#dbffa8':'#f9d68c';c.lineWidth=2;c.beginPath();c.moveTo(-7,0);c.lineTo(0,-12);c.lineTo(7,0);c.lineTo(0,12);c.closePath();c.stroke();c.restore();}c.restore();}
// Each cutout is articulated in overlapping horizontal bands. Body motion follows
// a gallop cycle; legs swing with alternating stride phases instead of sliding a still.
function spirit(c:CanvasRenderingContext2D,p:Point,size:number,species:number,phase:number,face:number,reduced:boolean){
 if(!atlas?.complete||!atlas.naturalWidth)return;
 const sw=atlas.naturalWidth/3,sh=atlas.naturalHeight,ar=sh/sw,hh=size*ar;
 c.save();c.translate(p.x,p.y);c.scale(face,1);
 const stride=reduced?0:Math.sin(phase),lift=reduced?0:Math.abs(Math.cos(phase))*size*.065;c.translate(0,-lift);c.rotate(stride*.045);
 const rows=reduced?1:12;
 for(let i=0;i<rows;i++){
  const q=i/rows,sy=Math.floor(sh*q),sH=Math.min(sh-sy,Math.ceil(sh/rows)+2),leg=Math.max(0,(q-.47)/.53),head=Math.max(0,1-q*3);
  const sway=reduced?0:size*(Math.sin(phase+i*.5)*.028*leg+Math.cos(phase*.5)*.018*head),dy=reduced?0:hh*Math.cos(phase+i*.65)*.022*leg;
  if(!reduced&&q>.58){
   // Front and rear paws flex out of phase; feather the seam with overlap.
   for(let half=0;half<2;half++){const sx=half*sw/2,part=Math.min(sw-sx,sw/2+3),strideShift=Math.sin(phase+half*Math.PI+i*.15)*size*.09*leg;
    c.drawImage(atlas,species*sw+sx,sy,part,sH,-size/2+size*half/2+sway+strideShift,-hh/2+hh*q+dy+Math.cos(phase+half*Math.PI)*hh*.035*leg,part/sw*size,hh*sH/sh+1);}
  }else c.drawImage(atlas,species*sw,sy,sw,sH,-size/2+sway,-hh/2+hh*q+dy,size,hh*sH/sh+1);
 }
 c.restore();
}
function path(from:Point,to:Point,q:number,i:number){const arc=Math.min(130,Math.hypot(to.x-from.x,to.y-from.y)*.40+36);return {x:from.x+(to.x-from.x)*q+(i%2?1:-1)*Math.sin(q*Math.PI)*arc*.24,y:from.y+(to.y-from.y)*q-Math.sin(q*Math.PI)*arc};}
function trail(c:CanvasRenderingContext2D,from:Point,to:Point,q:number,i:number,size:number,compact:boolean){c.lineCap='round';for(const [color,width] of [['#4ea75a55',size*.25],['#b5f390ac',size*.08],['#fff1b9',size*.021]] as const){c.strokeStyle=color;c.lineWidth=Math.max(1,width);c.beginPath();const init=Math.max(0,q-.28);for(let j=0;j<=12;j++){const p=path(from,to,init+(q-init)*j/12,i);if(j===0)c.moveTo(p.x,p.y);else c.lineTo(p.x,p.y);}c.stroke();}for(let k=0;k<(compact?7:15);k++){const v=Math.max(0,q-k*.018),p=path(from,to,v,i),a=k*2.399+i; c.fillStyle=k%3?'#b1ff8a':'#f5df91';c.beginPath();c.ellipse(p.x+Math.cos(a)*size*.08,p.y+Math.sin(a)*size*.10,2.3,1.4,a,0,tau);c.fill();}}
function impact(c:CanvasRenderingContext2D,p:Point,age:number,s:number,compact:boolean,reduced:boolean){
 const q=reduced?.4:clamp(age/780);c.save();aura(c,p,s*(1+q),'#b0ff8b9c');
 if(!reduced&&q<1){
  c.globalAlpha*=1-q;ring(c,p,s*(.45+q),age*.006,compact);
  for(let j=0;j<(compact?10:22);j++){const a=j*2.399,rr=s*(.2+q),px=p.x+Math.cos(a)*rr,py=p.y+Math.sin(a)*rr*.45-q*s*.9;c.fillStyle=j%3?'#b4ff99':'#ffe9a5';c.beginPath();c.ellipse(px,py,2+q*2,1.7,a,0,tau);c.fill();}
 }
 c.restore();
}
export function drawWildWrath(c:CanvasRenderingContext2D,at:Point,width:number,mark:WildWrathMark,elapsed:number,compact:boolean,reduced:boolean){
 const life=reduced?WILD_WRATH_REDUCED_MS:WILD_WRATH_MS;if(elapsed<0||elapsed>=life)return;warmWildWrath();
 const w=c.canvas.clientWidth||c.canvas.width||960,h=c.canvas.clientHeight||c.canvas.height||540,t=elapsed/life,fade=ease(t/.08)*(1-ease((t-.86)/.14)),r=Math.min(w*.4,h*.54,Math.max(120,width*.45));
 const p={x:at.x,y:at.y},rise=reduced?1:ease(elapsed/650),floor={x:p.x,y:p.y+r*.18};
 c.save();c.globalAlpha=fade;const bg=c.createRadialGradient(p.x,p.y,r*.05,p.x,p.y,Math.max(w,h)*.74);bg.addColorStop(0,'#81b3433f');bg.addColorStop(.45,'#224b2c87');bg.addColorStop(1,'#081a11c5');c.fillStyle=bg;c.fillRect(0,0,w,h);
 const grok=drawGrokPrimary(c,'beasts',p,Math.min(w*.98,r*3.4),elapsed,Math.min(life,1750),reduced,mark);
 if(!grok){
 aura(c,p,r*1.7,'#8dec797a');
 c.globalAlpha=fade*rise;ring(c,floor,r*.86*rise,elapsed*.0017,compact);
 if(!reduced){
  // Wind, golden spores, and rising pillars of light open the woodland gate.
  for(let i=0;i<(compact?14:32);i++){const a=i*2.399+elapsed*.0014,q=(i*.137+elapsed*.00085)%1,rr=r*(.38+q*.62);c.globalAlpha=fade*Math.sin(q*Math.PI);c.fillStyle=i%3?'#baf89a':'#ffe49c';c.beginPath();c.ellipse(p.x+Math.cos(a)*rr,floor.y+Math.sin(a)*rr*.36-r*q*.78,2+q*3,1.5,a,0,tau);c.fill();}
  for(let i=0;i<5;i++){const a=i*tau/5+elapsed*.0013,px=floor.x+Math.cos(a)*r*.54,py=floor.y+Math.sin(a)*r*.20,high=r*(.25+.3*Math.sin(elapsed*.004+i)**2)*rise;c.globalAlpha=fade*.32;const g=c.createLinearGradient(px,py-high,px,py);g.addColorStop(0,'#b9f37a00');g.addColorStop(1,'#d5ff9c99');c.fillStyle=g;c.beginPath();c.moveTo(px-4,py);c.lineTo(px-18,py-high);c.lineTo(px+18,py-high);c.lineTo(px+4,py);c.closePath();c.fill();}
 }
 }
 // The three spirit types run in formation around the opening, then break off
 // individually toward the actual friendly recipients. No summon or enemy hit implied.
 const size=Math.max(75,Math.min(compact?130:220,r*.63));
 const formationFade=reduced?1:1-ease((elapsed-970)/550);
 if(!grok&&formationFade>0)for(let i=0;i<3;i++){
  const q=reduced?1:ease((elapsed-160-i*100)/550);if(q<=0)continue;
  const a=(i-1)*.87+Math.sin(elapsed*.0025)*.20,fx=p.x+Math.sin(a)*r*.72*q,fy=p.y-r*.04+Math.cos(a)*r*.14;
  c.globalAlpha=fade*q*formationFade;aura(c,{x:fx,y:fy},size*.60,'#a8ff7e70');spirit(c,{x:fx,y:fy},size*(.55+.45*q),i,elapsed*.020+i*1.2,i===0?-1:1,reduced);
 }
 for(let i=0;i<mark.buffs.length;i++){
  const b=mark.buffs[i]!,start=(grok?1750:1090)+i*95,q=reduced?1:clamp((elapsed-start)/880);if(q<=0)continue;
  const from={x:p.x+(i%3-1)*r*.34,y:p.y+r*.06};
  if(q<1){const v=ease(q),pos=path(from,b.at,v,i),prev=path(from,b.at,Math.max(0,v-.045),i);c.globalAlpha=fade;trail(c,from,b.at,v,i,size,compact);aura(c,pos,size*.48,'#bafc90a0');spirit(c,pos,size*(.8-.37*v),i%3,elapsed*.026+i*1.3,pos.x>=prev.x?1:-1,false);}
  else{const age=reduced?140:elapsed-start-880,s=Math.max(28,Math.min(compact?48:76,r*.20));c.globalAlpha=fade;
   // At contact, dissolve the beast into a spiraling halo of green-gold energy.
   if(!reduced&&age<340){c.globalAlpha*=1-age/340;spirit(c,{x:b.at.x,y:b.at.y-age*.09},size*(.43-age*.00055),i%3,elapsed*.025, b.at.x>=from.x?1:-1,false);}
   c.globalAlpha=fade;impact(c,b.at,age,s,compact,reduced);title(c,'+'+b.amount+' ATK',{x:b.at.x,y:Math.max(14,b.at.y-s*.90)},compact?13:18,'#e5ffc7');
  }
 }
 c.globalAlpha=fade;const y=Math.min(h-40,p.y-r*.56);title(c,'WRATH OF THE WILD BEASTS',{x:p.x,y:Math.max(22,y)},Math.max(13,Math.min(24,w*.032)));
 title(c,mark.buffs.length?mark.buffs.length+' CREATURE'+(mark.buffs.length===1?'':'S')+' EMPOWERED · THIS TURN':'NO ELIGIBLE CREATURES',{x:p.x,y:Math.max(22,y)+22},compact?10:13);
 c.restore();
}
