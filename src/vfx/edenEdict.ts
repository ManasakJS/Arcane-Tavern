import {drawGrokPrimary} from './grokMotion';
import type {GameEvent} from '@/engine/events';
import type {GameState,PlayerId,ManaColor} from '@/engine/types';
import {findCardDef} from '@/engine/cardRegistry';
import {withInstanceManaCost,MANA_COLOR_ORDER} from '@/engine/mana';
import type {Point} from './types';
import type {SpellAnchors,SpellCue} from './spellShowcase';
import {ribbon,cubic} from './cathedralJudgment';
import angelUrl from './edict-angel.webp';
import leftUrl from './edict-wing-left.webp';
import rightUrl from './edict-wing-right.webp';
import scrollUrl from './edict-scroll.webp';

export const EDEN_EDICT_ID='dec11-white-052';
export const EDICT_MS=4200,EDICT_REDUCED_MS=660;
export type EdictDiscount={instanceId:string;color:ManaColor;amount:number};
export type EdictResult={side:PlayerId;heal:number;discounts:EdictDiscount[];privateHand:boolean};
export type EdictMark={side:PlayerId;heal:number;hero:Point|null;hand:Point|null;privateHand:boolean;discounts:()=>readonly {at:Point;color:ManaColor;amount:number}[]};
/** Only local visible hand identities are ever inspected. The public heal is
 * isolated by actual spell and source; zero or capped gains aren't invented. */
export function edictResult(before:GameState,after:GameState,side:PlayerId,instanceId:string,events:readonly GameEvent[]):EdictResult|null{
 const cast=events.findIndex(e=>e.type==='SPELL_CAST'&&e.cardId===EDEN_EDICT_ID&&e.instanceId===instanceId&&e.playerId===side);
 if(cast<0)return null;
 let heal=0;
 for(const e of events.slice(cast+1)){if(e.type==='SPELL_CAST')break;
  if(e.type==='HEALING_DONE'&&e.sourceCardId===EDEN_EDICT_ID&&e.sourcePlayerId===side&&e.target.kind==='HERO'&&e.target.playerId===side)heal+=e.amount;
 }
 const discounts:EdictDiscount[]=[];
 if(side==='player')for(const c of before.players.player.hand){
  if(c.instanceId===instanceId)continue;
  const next=after.players.player.hand.find(n=>n.instanceId===c.instanceId),def=findCardDef(c.cardId);
  if(!next||!def)continue;
  for(const color of MANA_COLOR_ORDER){
   if((next.coloredManaDiscount?.[color]??0)<=(c.coloredManaDiscount?.[color]??0))continue;
   const prior=withInstanceManaCost(def,c,before,'player').manaCost.colored[color]??0;
   const now=withInstanceManaCost(def,next,after,'player').manaCost.colored[color]??0;
   const amount=Math.max(0,prior-now);if(amount>0)discounts.push({instanceId:c.instanceId,color,amount});
  }
 }
 return {side,heal,discounts,privateHand:side==='player'};
}
export function planEdenEdict(result:EdictResult,a:Pick<SpellAnchors,'board'|'hero'|'draw'|'edictHand'>):SpellCue|null{
 const own=a.board(result.side)??a.hero(result.side),foe=a.board(result.side==='player'?'ai':'player');if(!own)return null;
 const at=foe?{x:(own.x+foe.x)/2,y:(own.y+foe.y)/2}:own;
 return {cardId:EDEN_EDICT_ID,cinematic:'edenEdict',kind:'ritual',motif:'light',signature:'restore',at,width:Math.max(300,a.board(result.side)?.width??0),delay:0,seed:52,glow:'#ffdc96',accent:'#86caff',core:'#fff4d5',scale:1.2,
  edictMark:{side:result.side,heal:result.heal,hero:a.hero(result.side),hand:a.draw?.(result.side)??null,privateHand:result.privateHand,discounts:()=>result.privateHand?(a.edictHand?.(result.discounts)??[]):[]}};
}
let angel:HTMLImageElement|undefined,left:HTMLImageElement|undefined,right:HTMLImageElement|undefined,scroll:HTMLImageElement|undefined;
function load(url:string){if(typeof Image==='undefined')return;const i=new Image();i.decoding='async';i.src=url;return i;}
export function warmEdenEdict(){angel??=load(angelUrl);left??=load(leftUrl);right??=load(rightUrl);scroll??=load(scrollUrl);}
const tau=Math.PI*2,clamp=(n:number)=>Math.max(0,Math.min(1,n)),ease=(n:number)=>{const t=clamp(n);return t*t*(3-2*t);};
function glow(c:CanvasRenderingContext2D,p:Point,r:number,col:string){const g=c.createRadialGradient(p.x,p.y,0,p.x,p.y,Math.max(1,r));g.addColorStop(0,col);g.addColorStop(1,'#fff3ca00');c.fillStyle=g;c.beginPath();c.arc(p.x,p.y,Math.max(1,r),0,tau);c.fill();}
function label(c:CanvasRenderingContext2D,s:string,p:Point,z:number,col='#fff4cf'){c.font='bold '+z+'px system-ui,sans-serif';c.textAlign='center';c.textBaseline='middle';c.strokeStyle='#142240';c.lineWidth=4;c.strokeText(s,p.x,p.y);c.fillStyle=col;c.fillText(s,p.x,p.y);}
function sprite(c:CanvasRenderingContext2D,img:HTMLImageElement|undefined,p:Point,h:number){if(!img?.complete||!img.naturalWidth)return;const w=h*img.naturalWidth/img.naturalHeight;c.drawImage(img,p.x-w/2,p.y-h/2,w,h);}
function circle(c:CanvasRenderingContext2D,p:Point,r:number,phase:number,flat:boolean,compact:boolean){
 c.save();c.translate(p.x,p.y);if(flat)c.scale(1,.34);c.rotate(phase);
 for(let i=0;i<3;i++){c.strokeStyle=i===1?'#d8f1ff':'#ffd78d';c.lineWidth=i===1?2.4:1;c.beginPath();c.arc(0,0,Math.max(1,r*(.80+i*.10)),i*.8,i*.8+tau*.94);c.stroke();}
 for(let j=0;j<(compact?8:16);j++){c.rotate(tau/(compact?8:16));c.beginPath();c.moveTo(r*.80,0);c.lineTo(r*.90,-7);c.lineTo(r,0);c.lineTo(r*.90,7);c.closePath();c.fillStyle=j%2?'#eec57e':'#9bdcff';c.fill();}
 c.restore();
}
// Wing halves pivot at independent scapulae; overlapping groups of feathers
// bend in a staggered flap instead of dragging one unchanged image.
function wing(c:CanvasRenderingContext2D,img:HTMLImageElement|undefined,root:Point,h:number,side:number,phase:number,spread:number,reduced:boolean,compact:boolean){
 if(!img?.complete||!img.naturalWidth)return;
 const sw=img.naturalWidth,sh=img.naturalHeight,w=h*sw/sh;
 c.save();c.translate(root.x,root.y);
 c.rotate(side*(.58*(1-spread)+(reduced?0:Math.sin(phase)*.18)));
 c.scale(.42+.58*spread,1);
 const n=reduced?1:compact?5:10;
 for(let i=0;i<n;i++){const q=i/n,sz=Math.min(sw-i*sw/n,Math.ceil(sw/n)+1.5),sx=i*sw/n,far=side<0?1-q:q;
  const bend=reduced?0:Math.sin(phase-far*2.3)*h*.055*far;
  c.drawImage(img,sx,0,sz,sh,(side<0?-w:0)+q*w,-h*.52+bend,sz/sw*w+.8,h);
 }
 c.restore();
}
// Keep the face and upper armor stable, animate flowing gown cloth in bands.
function body(c:CanvasRenderingContext2D,p:Point,h:number,phase:number,reduced:boolean,compact:boolean){
 if(!angel?.complete||!angel.naturalWidth)return;
 const sw=angel.naturalWidth,sh=angel.naturalHeight,w=h*sw/sh;
 if(reduced){sprite(c,angel,p,h);return;}
 const n=compact?10:18;
 for(let i=0;i<n;i++){const q=i/n,sy=i*sh/n,hh=Math.min(sh-sy,Math.ceil(sh/n)+2),cloth=Math.max(0,(q-.43)/.57),dx=Math.sin(phase+q*7)*h*.032*cloth;
  c.drawImage(angel,0,sy,sw,hh,p.x-w/2+dx,p.y-h/2+q*h,w,h*hh/sh+1);
 }
}
function ray(c:CanvasRenderingContext2D,from:Point,to:Point,q:number,r:number,side:number,compact:boolean,color:string){
 const curve=(q:number)=>cubic(from,{x:from.x+side*r*.8,y:from.y-r*.47},{x:to.x-side*r*.4,y:to.y+r*.15},to,q);
 ribbon(c,curve,clamp(q),.58,r*.035,color,compact);
 if(q>0&&q<1)glow(c,curve(q),r*.10,'#fff6d8b8');
}
function recipient(c:CanvasRenderingContext2D,p:Point,r:number,q:number,compact:boolean){c.save();c.globalAlpha*=1-clamp(q)*.58;glow(c,p,r*(.75+q),'#fff4ca9f');circle(c,p,r*(.55+q*.7),q*3,true,compact);
 for(let i=0;i<(compact?8:16);i++){const a=i*2.399,x=p.x+Math.cos(a)*r*(.30+q),y=p.y+Math.sin(a)*r*.36-q*r;c.fillStyle=i%2?'#fff4bf':'#adf0ff';c.beginPath();c.ellipse(x,y,2.5,1.2,a,0,tau);c.fill();}c.restore();}
export function drawEdenEdict(c:CanvasRenderingContext2D,at:Point,width:number,mark:EdictMark,elapsed:number,compact:boolean,reduced:boolean){
 const life=reduced?EDICT_REDUCED_MS:EDICT_MS;if(elapsed<0||elapsed>=life)return;warmEdenEdict();
 const w=c.canvas.clientWidth||c.canvas.width||960,h=c.canvas.clientHeight||c.canvas.height||540,t=elapsed/life,fade=ease(t/.08)*(1-ease((t-.87)/.13));
 const r=Math.min(w*.43,h*.46,Math.max(130,width*.48)),p={x:at.x,y:at.y},dir=(mark.hero?.y??h*.9)>p.y?1:-1;
 const appear=reduced?1:ease((t-.08)/.26),spread=reduced?1:ease((t-.18)/.24),edict=reduced?1:ease((t-.40)/.20);
 const altitude=reduced?0:Math.sin(elapsed*.004)*r*.032;
 const angelP={x:p.x-r*.10,y:p.y-r*.07+(1-appear)*(-r*.55)+altitude},bodyH=r*1.32,phase=elapsed*.010;
 const scrollP={x:p.x+r*.55,y:p.y-r*.04+Math.sin(elapsed*.004)*r*.035};
 c.save();c.globalAlpha=fade;
 const bg=c.createRadialGradient(p.x,p.y,r*.04,p.x,p.y,Math.max(w,h)*.76);bg.addColorStop(0,'#c5dfff64');bg.addColorStop(.40,'#243f65c1');bg.addColorStop(1,'#080e22f0');c.fillStyle=bg;c.fillRect(0,0,w,h);
 const grok=drawGrokPrimary(c,'edict',p,Math.min(w*.98,r*3.4),elapsed,life,reduced,mark,1);
 const portal={x:p.x,y:p.y-r*.19};
 if(!grok){glow(c,portal,r*1.46,'#aad3ff62');
 // Heavenly aperture resolves in several rotating layers; the luminous opening
 // widens and emits feather-like comets that move out from its circumference.
 c.globalAlpha=fade*appear;circle(c,portal,r*(.52+.35*spread),elapsed*.00090,false,compact);
 circle(c,portal,r*(.72+.36*spread),-elapsed*.00055,false,compact);
 for(let i=0;i<(compact?8:14);i++){const a=i*tau/(compact?8:14)+elapsed*.00050,rr=r*(.56+.30*spread);
  const q=reduced?.8:(i*.112+t*1.5)%1,curve=(u:number)=>({x:portal.x+Math.cos(a+u*.27)*rr*(.6+u),y:portal.y+Math.sin(a+u*.27)*rr*(.6+u)});
  c.globalAlpha=fade*appear*.64;ribbon(c,curve,q,.54,r*.024,i%2?'#fbd891':'#92d2ff',compact);
 }
 if(appear>0){c.globalAlpha=fade*appear;const jointY=angelP.y-bodyH*.17;
  wing(c,left,{x:angelP.x-r*.06,y:jointY},r*1.11,-1,phase,spread,reduced,compact);
  wing(c,right,{x:angelP.x+r*.07,y:jointY},r*1.11,1,phase+.40,spread,reduced,compact);
  body(c,angelP,bodyH,phase,reduced,compact);
 }
 if(edict>0){
  c.globalAlpha=fade*edict;glow(c,scrollP,r*.79,'#ffe4ae8f');
  c.save();c.translate(scrollP.x,scrollP.y);c.rotate((1-edict)*-.23+Math.sin(elapsed*.004)*.015);c.scale(1,.24+.76*edict);sprite(c,scroll,{x:0,y:0},r*.82);c.restore();
  circle(c,scrollP,r*.48,elapsed*.0014,false,compact);
 }
 }
 // Scroll and wing motion launch the real healing and owner-only card rays.
 const start={x:scrollP.x,y:scrollP.y+r*.12};
 if(mark.heal>0&&mark.hero){const q=reduced?1:clamp((t-.50)/.28);if(q>0){c.globalAlpha=fade;
  for(let i=0;i<3;i++)ray(c,start,mark.hero,clamp(q+i*.035),r*(.85+i*.10),i%2?1:-1,compact,i%2?'#b7eeff':'#ffd687');
  if(q>=1){recipient(c,mark.hero,r*.20,clamp((t-.78)/.22),compact);label(c,'+'+mark.heal+' HP',{x:mark.hero.x,y:Math.max(16,mark.hero.y-dir*r*.16)},compact?17:24,'#deffbd');}}
 }
 const targets=mark.discounts();
 if(mark.privateHand){
  for(let i=0;i<targets.length;i++){const hit=targets[i],q=reduced?1:clamp((t-.59-i*.012)/.23);if(q<=0)continue;c.globalAlpha=fade;
   ray(c,start,hit.at,q,r,i%2?1:-1,compact,'#98d4ff');
   if(q>=1){recipient(c,hit.at,r*.10,clamp((t-.82)/.18),compact);label(c,'−'+hit.amount,{x:hit.at.x,y:Math.max(14,hit.at.y-19)},compact?13:17,'#e6f5ff');}
  }
 }else if(mark.hand){ // Public spell intent only: no count, discount, slot or hidden card ID.
  const q=reduced?1:clamp((t-.60)/.23);if(q>0){c.globalAlpha=fade*.8;ray(c,start,mark.hand,q,r,1,compact,'#a8ceff');if(q>=1)recipient(c,mark.hand,r*.19,clamp((t-.83)/.17),compact);}
 }
 for(let i=0;i<(compact?22:54);i++){const u=reduced?.65:(i*.163+t*1.7)%1,a=i*2.399+elapsed*.0008,rr=r*(.34+u*1.04),x=p.x+Math.cos(a)*rr,y=p.y+Math.sin(a)*rr*.42-u*r*.91;
  c.globalAlpha=fade*appear*Math.sin(u*Math.PI);c.fillStyle=i%3?'#ffefb2':'#b0dfff';c.beginPath();c.ellipse(x,y,2+u*4,1.3,a,0,tau);c.fill();}
 c.globalAlpha=fade;label(c,'EDICT FROM THE ANGELS OF EDEN',{x:p.x,y:Math.max(20,p.y-r*.96)},Math.max(13,Math.min(26,w*.027)));
 c.restore();
}
