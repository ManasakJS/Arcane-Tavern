import {drawGrokPrimary} from './grokMotion';
import type {GameEvent} from '@/engine/events';
import type {Point} from './types';
import type {SpellAnchors,SpellCue} from './spellShowcase';
import {ribbon,cubic} from './cathedralJudgment';
import skull from './skeleton-army-skull.webp';
import torso from './skeleton-army-torso.webp';
import arm from './skeleton-army-arm.webp';
import leg from './skeleton-army-leg.webp';
import fork from './skeleton-army-fork.webp';
import coffin from './skeleton-army-coffin.webp';

export const SKELETON_ARMY_ID='dec12-black-036';
export const SKELETON_ARMY_MS=4240,SKELETON_ARMY_REDUCED_MS=680;
type ArmyEvent=Extract<GameEvent,{type:'SKELETON_ARMY_RESOLVED'}>;
export type SkeletonArmyMark={grave:Point|null;summons:Point[];buffs:{at:Point;attack:number;health:number}[]};
const urls=[skull,torso,arm,leg,fork,coffin];let sprites:HTMLImageElement[]|undefined;
export function warmSkeletonArmy(){if(typeof Image==='undefined'||sprites)return;sprites=urls.map(src=>{const i=new Image();i.decoding='async';i.src=src;return i;});}
export function planSkeletonArmy(e:ArmyEvent,a:Pick<SpellAnchors,'board'|'hero'|'slot'|'graveyard'>):SpellCue|null {
 const own=a.board(e.playerId)??a.hero(e.playerId),other=a.board(e.playerId==='player'?'ai':'player');if(!own)return null;
 const at=other?{x:(own.x+other.x)/2,y:(own.y+other.y)/2}:own;
 return {cardId:SKELETON_ARMY_ID,cinematic:'skeletonArmy',kind:'ritual',motif:'shadow',signature:'invoke',at,width:Math.max(280,a.board(e.playerId)?.width??0),scale:1.3,delay:0,seed:36,glow:'#b149ff',accent:'#9488fe',core:'#ffe9ff',armyMark:{grave:a.graveyard?.(e.playerId)??null,
 summons:e.summons.flatMap(s=>{const p=a.slot?.(e.playerId,s.slot);return p?[p]:[]}),buffs:e.buffs.flatMap(s=>{const p=a.slot?.(e.playerId,s.slot);return p?[{at:p,attack:s.attack,health:s.health}]:[]})}};
}
const tau=Math.PI*2,clamp=(x:number)=>Math.max(0,Math.min(1,x)),ease=(x:number)=>{const t=clamp(x);return t*t*(3-2*t);};
function label(c:CanvasRenderingContext2D,s:string,p:Point,z:number,color='#e9d0ff'){c.font='900 '+z+'px system-ui,sans-serif';c.textAlign='center';c.textBaseline='middle';c.lineWidth=4;c.strokeStyle='#110720';c.fillStyle=color;c.strokeText(s,p.x,p.y);c.fillText(s,p.x,p.y);}
function glow(c:CanvasRenderingContext2D,p:Point,r:number,col:string){const g=c.createRadialGradient(p.x,p.y,0,p.x,p.y,Math.max(1,r));g.addColorStop(0,col);g.addColorStop(1,'#1b073200');c.fillStyle=g;c.beginPath();c.arc(p.x,p.y,Math.max(1,r),0,tau);c.fill();}
function sprite(c:CanvasRenderingContext2D,i:number,p:Point,h:number,angle=0,mirror=1,anchor=.5){const a=sprites?.[i];if(!a?.complete||!a.naturalWidth)return;const w=h*a.naturalWidth/a.naturalHeight;c.save();c.translate(p.x,p.y);c.rotate(angle);c.scale(mirror,1);c.drawImage(a,-w/2,-h*anchor,w,h);c.restore();}
function vortex(c:CanvasRenderingContext2D,p:Point,r:number,ms:number,compact:boolean,color='#a364ff',vertical=false){
 for(let i=0;i<(compact?3:5);i++){const phase=ms*.0035+i*tau/(compact?3:5);
  const curve=(u:number)=>{const a=phase+u*5.2,rr=r*(1-.57*u);return {x:p.x+Math.cos(a)*rr,y:p.y+Math.sin(a)*rr*(vertical?.86:.35)-r*u*.20};};
  ribbon(c,curve,1,.97,Math.max(1,r*.032),color,compact);
 }
}
function spectralSkull(c:CanvasRenderingContext2D,p:Point,h:number,ms:number,alpha:number){
 const a=sprites?.[0];if(!a?.complete||!a.naturalWidth)return;
 const w=h*a.naturalWidth/a.naturalHeight;
 c.save();c.translate(p.x,p.y);c.rotate(Math.sin(ms*.004)*.09);c.scale(.86+.14*Math.cos(ms*.004),1);c.globalAlpha*=alpha;
 // Overlap the two bands to flex the jaw subtly without a horizontal split in the skull.
 const sw=a.naturalWidth,sh=a.naturalHeight,cut=Math.floor(sh*.72),overlap=Math.floor(sh*.045),lo=cut-overlap;
 c.drawImage(a,0,0,sw,cut,-w/2,-h/2,w,h*cut/sh);
 const stretch=1+.035*Math.sin(ms*.008)**2;
 c.drawImage(a,0,lo,sw,sh-lo,-w/2,-h/2+h*lo/sh,w,h*(sh-lo)/sh*stretch);
 for(const side of [-1,1])glow(c,{x:side*w*.22,y:-h*.07},h*.14,'#bb72ff99');
 c.restore();
}
function debris(c:CanvasRenderingContext2D,p:Point,r:number,ms:number,compact:boolean,alpha:number){
 const n=compact?12:30;
 for(let j=0;j<n;j++){const q=(j*.143+ms*.0012)%1,a=j*2.399+ms*.0018+q*2.5,rad=r*(.19+.81*q);c.globalAlpha=alpha*Math.sin(q*Math.PI);c.fillStyle=j%4?'#b798ff':'#f0ddc5';c.beginPath();c.ellipse(p.x+Math.cos(a)*rad,p.y+Math.sin(a)*rad*.38-r*q*.95,1+q*3,1+q,a,0,tau);c.fill();}
}
function trail(c:CanvasRenderingContext2D,from:Point,to:Point,q:number,r:number,i:number,ms:number,compact:boolean){
 const lift=r*(.60+.075*i),bend=(i%2?1:-1)*r*.48;
 const curve=(u:number)=>{const p=cubic(from,{x:from.x+bend,y:from.y-lift},{x:to.x-bend,y:to.y-lift},to,u),a=Math.sin(Math.PI*u);return{x:p.x+Math.sin(u*9+ms*.008)*r*.055*a,y:p.y+Math.cos(u*10-ms*.008)*r*.06*a};};
 ribbon(c,curve,q,.65,Math.max(2,r*.038),'#9441ff',compact);
 for(const sign of [-1,1]){const braid=(u:number)=>{const p=curve(u),amp=Math.sin(Math.PI*u)*r*.067;return {x:p.x+Math.cos(u*18-ms*.013)*amp*sign,y:p.y+Math.sin(u*18-ms*.013)*amp*sign};};ribbon(c,braid,q,.58,Math.max(1,r*.014),'#d288ff',compact);}
 glow(c,curve(q),Math.max(12,r*.15),'#c997ffb8');
}
// Bone sprites have individual joints: each part spirals in rather than moving one flat skeleton.
// Knee/shoulder arcs unfold from a crouched position, fork and arms swing with follow-through.
function skeleton(c:CanvasRenderingContext2D,p:Point,h:number,ms:number,phase:number,reduced:boolean){
 const a=reduced?1:ease((ms-60)/790),rise=reduced?1:ease((ms-410)/620),sway=reduced?0:Math.sin(ms*.009+phase)*.035,spread=(1-a)*h*.59;
 const center={x:p.x,y:p.y+h*(-.08-.28*rise)};
 const part=(i:number,x:number,y:number,ht:number,ang:number,sign=1,anchor=.5,offset=0)=>{
  const t=reduced?1:ease((ms-offset)/660),orb=(1-t)*spread,theta=phase+i*2.35+ms*.009;
  sprite(c,i,{x:center.x+x*h+Math.cos(theta)*orb,y:center.y+y*h+Math.sin(theta)*orb*.55},ht*h,ang+Math.sin(theta)*(1-t)*1.3+sway,sign,anchor);
 };
 // feet first, then torso and skull; arms swing independently as the spine straightens.
 for(const side of [-1,1])part(3,side*.105,.15-.045*rise,.47,side*(.34*(1-rise)+sway*.65),side,0,10);
 part(1,0,.02,.49,-.18*(1-rise)+sway,1,.49,90);
 part(2,-.119,-.185,.36,.28+.60*(1-rise)+sway*3,-1,.06,140);
 part(2,.119,-.185,.36,-.28-.80*(1-rise)-sway*3,1,.06,180);
 part(0,0,-.266,.24,-.20*(1-rise)+sway*2,1,.46,230);
 part(4,.27,.01,.77,-.14-.85*(1-rise)-sway*2,1,.48,250);
}
export function drawSkeletonArmy(c:CanvasRenderingContext2D,at:Point,width:number,m:SkeletonArmyMark,ms:number,compact:boolean,reduced:boolean){
 const life=reduced?SKELETON_ARMY_REDUCED_MS:SKELETON_ARMY_MS;if(ms<0||ms>=life)return;warmSkeletonArmy();
 const w=c.canvas.clientWidth||c.canvas.width||960,h=c.canvas.clientHeight||c.canvas.height||540,t=ms/life;
 const r=Math.min(w*.39,h*.38,Math.max(110,width*.32)),fade=ease(t/.065)*(1-ease((t-.88)/.12));
 const p={x:Math.max(r*.7,Math.min(w-r*.7,at.x)),y:Math.max(r*.78,Math.min(h-r*.78,at.y))};
 c.save();c.globalAlpha=fade;
 const g=c.createRadialGradient(p.x,p.y,r*.12,p.x,p.y,Math.max(w,h)*.8);g.addColorStop(0,'#6041a94d');g.addColorStop(.52,'#1e124397');g.addColorStop(1,'#0b071ad9');c.fillStyle=g;c.fillRect(0,0,w,h);
 const grok=drawGrokPrimary(c,'skeleton',p,Math.min(w*.98,r*3.4),ms,life,reduced,m,1);
 const open=reduced?1:ease((ms-200)/760),swirlAt={x:p.x,y:p.y+r*.22},source=m.grave??swirlAt;
 glow(c,p,r*1.55,'#6a32c18c');
 if(!reduced){
  if(!grok){c.globalAlpha=fade*(1-.88*ease((ms-1800)/950));vortex(c,swirlAt,r*1.05,ms,compact,'#8f47ff');vortex(c,{x:p.x,y:p.y-r*.04},r*.77,ms*-.76,compact,'#c9a5ff',true);
  debris(c,swirlAt,r,ms,compact,fade*.82);}
  c.globalAlpha=fade*(1-ease((ms-1550)/800));
  // Sarcophagus moves aside as an opening ethereal rift expands beneath it.
  if(!grok)sprite(c,5,{x:p.x-r*.75*open,y:p.y+r*.11-r*.26*open},r*.83,.08+.62*open+Math.sin(ms*.014)*.017);
  c.globalAlpha=fade;glow(c,p,r*.47*open,'#bb81ffa6');
  // A single giant spectral skull is the ritual emblem, not another summoned unit.
  // The jaw articulates and the apparition breaks into the actual return paths.
  const emblem=ease((ms-320)/520)*(1-ease((ms-1240)/720));
  if(!grok&&emblem>0){glow(c,{x:p.x,y:p.y-r*.16},r*.83,'#b355ff88');spectralSkull(c,{x:p.x,y:p.y-r*.18+Math.sin(ms*.006)*r*.035},r*(.62+.58*open),ms,emblem*.92);}

  if(m.summons.length&&m.grave&&ms<1300){let q=clamp((ms-130)/740);if(q>0)trail(c,source,p,q,r,0,ms,compact);}
 }
 const n=m.summons.length,spacing=Math.max(31,Math.min(120,width/7)),skelH=Math.min(r*.9,spacing*(n>4?1.25:1.60));
 m.summons.forEach((dest,i)=>{
  const start=920+i*(n>4?80:128),q=reduced?1:clamp((ms-start)/740);if(q<=0)return;
  c.globalAlpha=fade;
  if(q<1){trail(c,p,dest,ease(q),r,i,ms,compact);return;}
  const age=reduced?1160:ms-start-740,assembly=ease(age/340),dissolve=reduced?0:ease((age-1170)/630);
  c.globalAlpha=fade*(1-dissolve);glow(c,dest,r*.34,'#ad72ffc2');vortex(c,dest,Math.max(15,skelH*.5),age*1.5,compact,'#b487ff');
  if(!reduced)debris(c,dest,skelH*.56,age,compact,fade*(1-dissolve)*.8);
  c.globalAlpha=fade*assembly*(1-dissolve);skeleton(c,dest,Math.max(42,skelH),age,i*1.7,reduced);
  if(age>780||reduced){c.globalAlpha=fade*(1-dissolve);glow(c,{x:dest.x,y:dest.y-skelH*.55},skelH*.24,'#c8a7ff73');}
 });
 m.buffs.forEach((b,i)=>{
  const q=reduced?1:clamp((ms-2800-i*55)/460);if(q<=0)return;
  c.globalAlpha=fade;glow(c,b.at,r*.31,'#b981ffb8');
  if(!reduced){vortex(c,b.at,r*(.18+.19*q),ms*.95,compact,'#d8b1ff');debris(c,b.at,r*.27,ms+i*79,compact,fade*(1-.5*q));}
  if(q>.68){c.globalAlpha=fade;label(c,'+'+b.attack+'/+'+b.health,{x:b.at.x,y:Math.max(16,b.at.y-r*.38)},compact?11:18,'#edc9ff');}
 });
 c.globalAlpha=fade;const ty=Math.max(20,p.y-r*.83);label(c,'SKELETON ARMY',{x:p.x,y:ty},Math.min(26,Math.max(14,w*.035)));
 label(c,n+' RETURNED · '+m.buffs.length+' EMPOWERED',{x:p.x,y:ty+24},compact?11:14);
 c.restore();
}
