import {drawGrokPrimary} from './grokMotion';
import type {GameEvent} from '@/engine/events';
import type {Point} from './types';
import type {SpellAnchors,SpellCue} from './spellShowcase';
import {cubic,ribbon} from './cathedralJudgment';
import hiltUrl from './skeleton-sword-hilt.webp';
import bladeUrl from './skeleton-sword-blade.webp';
import shardUrl from './skeleton-sword-shard.webp';
import altarUrl from './skeleton-sword-altar.webp';
export const SKELETON_SWORD_ID='black-v2-152';
export const SKELETON_SWORD_MS=4120,SKELETON_SWORD_REDUCED_MS=660;
type SwordEvent=Extract<GameEvent,{type:'SKELETON_SWORD_RESOLVED'}>;
export type SkeletonSwordMark={grave:Point|null;target:Point;exiled:number;damage:number;armor:number};
const urls=[hiltUrl,bladeUrl,shardUrl,altarUrl];let art:HTMLImageElement[]|undefined;
export function warmSkeletonSword(){if(typeof Image==='undefined'||art)return;art=urls.map(src=>{const i=new Image();i.decoding='async';i.src=src;return i;});}
export function planSkeletonSword(e:SwordEvent,a:Pick<SpellAnchors,'board'|'hero'|'target'|'graveyard'>):SpellCue|null{
 const target=a.target(e.target),own=a.board(e.playerId)??a.hero(e.playerId),enemy=a.board(e.playerId==='player'?'ai':'player');if(!target||!own)return null;
 const at=enemy?{x:(own.x+enemy.x)/2,y:(own.y+enemy.y)/2}:own;
 return {cardId:SKELETON_SWORD_ID,cinematic:'skeletonSword',kind:'ritual',motif:'shadow',signature:'impact',at,width:Math.max(280,a.board(e.playerId)?.width??0),scale:1.35,delay:0,seed:152,glow:'#ac38f0',accent:'#fac4b4',core:'#fff5ed',
 swordMark:{grave:a.graveyard?.(e.playerId)??null,target,exiled:e.exiled,damage:e.damage,armor:e.armor}};
}
const tau=Math.PI*2,clamp=(v:number)=>Math.max(0,Math.min(1,v)),ease=(v:number)=>{const t=clamp(v);return t*t*(3-2*t);};
function glow(c:CanvasRenderingContext2D,p:Point,r:number,color:string){const g=c.createRadialGradient(p.x,p.y,0,p.x,p.y,Math.max(1,r));g.addColorStop(0,color);g.addColorStop(1,'#25072f00');c.fillStyle=g;c.beginPath();c.arc(p.x,p.y,Math.max(1,r),0,tau);c.fill();}
function label(c:CanvasRenderingContext2D,s:string,p:Point,z:number,col='#f4d5ff'){c.font='900 '+z+'px system-ui,sans-serif';c.textAlign='center';c.textBaseline='middle';c.strokeStyle='#200b28';c.lineWidth=4;c.fillStyle=col;c.strokeText(s,p.x,p.y);c.fillText(s,p.x,p.y);}
function image(c:CanvasRenderingContext2D,n:number,p:Point,h:number,angle=0){const a=art?.[n];if(!a?.complete||!a.naturalWidth)return;const w=h*a.naturalWidth/a.naturalHeight;c.save();c.translate(p.x,p.y);c.rotate(angle);c.drawImage(a,-w/2,-h/2,w,h);c.restore();}
function sword(c:CanvasRenderingContext2D,p:Point,h:number,angle:number,assembled:number,ms:number){
 c.save();c.translate(p.x,p.y);c.rotate(angle);
 const hilt=h*.30,blade=h*.78,join=-h*.20;
 image(c,0,{x:-(1-assembled)*h*.24,y:join-hilt*.41-(1-assembled)*h*.20},hilt,-(1-assembled)*.55);
 image(c,1,{x:(1-assembled)*h*.12,y:join+blade*.46+(1-assembled)*h*.24},blade,(1-assembled)*.42);
 glow(c,{x:0,y:join},h*.22,'#ef80ff94');
 for(let i=0;i<2;i++){const curve=(u:number)=>({x:Math.sin(u*12+ms*.013+i*Math.PI)*h*.060*Math.sin(Math.PI*u),y:join+blade*u});ribbon(c,curve,1,.97,Math.max(1,h*.019),'#ca62ff',false);}
 c.restore();
}
function coil(c:CanvasRenderingContext2D,p:Point,r:number,ms:number,compact:boolean){
 for(let i=0;i<(compact?3:5);i++){const a=ms*.004+i*tau/(compact?3:5);const curve=(u:number)=>{const ang=a+u*5.1,rr=r*(1-.65*u);return{x:p.x+Math.cos(ang)*rr,y:p.y+Math.sin(ang)*rr*.37-r*u*.28};};ribbon(c,curve,1,.97,Math.max(1,r*.026),'#a449ff',compact);}
}
function trail(c:CanvasRenderingContext2D,curve:(u:number)=>Point,q:number,r:number,ms:number,compact:boolean,col='#b947ff'){
 ribbon(c,curve,q,.61,Math.max(3,r*.050),col,compact);
 for(const sign of [-1,1]){const helix=(u:number)=>{const p=curve(u),amp=Math.sin(Math.PI*u)*r*.057;return{x:p.x+Math.cos(u*20-ms*.012)*amp*sign,y:p.y+Math.sin(u*20-ms*.012)*amp*sign};};ribbon(c,helix,q,.54,Math.max(1,r*.015),'#f1b0ff',compact);}
 const pos=curve(q);glow(c,pos,r*.21,'#e882ffac');
}
function path(a:Point,b:Point,r:number,i:number){return (u:number)=>cubic(a,{x:a.x+r*(i%2?-.35:.35),y:a.y-r*.57},{x:b.x+r*(i%2?.27:-.27),y:b.y-r*.38},b,u);}
export function drawSkeletonSword(c:CanvasRenderingContext2D,at:Point,width:number,m:SkeletonSwordMark,ms:number,compact:boolean,reduced:boolean){
 const life=reduced?SKELETON_SWORD_REDUCED_MS:SKELETON_SWORD_MS;if(ms<0||ms>=life)return;warmSkeletonSword();
 const w=c.canvas.clientWidth||c.canvas.width||960,h=c.canvas.clientHeight||c.canvas.height||540,t=ms/life,fade=ease(t/.055)*(1-ease((t-.87)/.13));
 const r=Math.min(w*.40,h*.38,Math.max(100,width*.35)),center={x:Math.max(r*.63,Math.min(w-r*.63,at.x)),y:Math.max(r*.85,Math.min(h-r*.85,at.y))};
 c.save();c.globalAlpha=fade;
 const bg=c.createRadialGradient(center.x,center.y,r*.07,center.x,center.y,Math.max(w,h)*.78);bg.addColorStop(0,'#7b329c44');bg.addColorStop(.44,'#2a0c419e');bg.addColorStop(1,'#100419dc');c.fillStyle=bg;c.fillRect(0,0,w,h);
 const grok=drawGrokPrimary(c,'sword',center,Math.min(w*.98,r*3.4),ms,Math.min(life,2250),reduced,m,1);
 const start=reduced?1:ease(ms/500),assembly=reduced?1:ease((ms-760)/930),charge=ease((ms-1460)/800),flight=reduced?1:clamp((ms-2250)/1000);
 const floor={x:center.x,y:center.y+r*.54},source=m.grave??floor,forge={x:center.x,y:center.y-r*.06};
 glow(c,forge,r*1.55,'#6b1eb292');
 if(!reduced){
  c.globalAlpha=fade*start*(1-.80*ease((ms-2100)/750));
  if(!grok)image(c,3,{x:floor.x,y:floor.y+r*.2*(1-start)},r*.47,Math.sin(ms*.005)*.022);
  if(!grok)coil(c,floor,r*.98,ms,compact);
  // Bone fragments emerge from the grave and swirl into the forging altar.
  const visible=Math.min(m.exiled,compact?7:12);
  for(let i=0;i<visible;i++){
   const q=clamp((ms-170-i*(visible>7?35:65))/950);if(q<=0||q>=1)continue;
   const curve=path(source,forge,r,i),v=ease(q),position=curve(v);
   c.globalAlpha=fade;trail(c,curve,v,r*.63,ms+i*85,compact,'#a448ff');
   image(c,2,position,r*(.25-.09*v),i*.7+ms*.006+v*2);
  }
  const particles=compact?14:33;
  for(let i=0;i<particles;i++){const q=(i*.137+ms*.0010)%1,a=i*2.399+ms*.0028+q*3.2,rr=r*(.12+.86*q);c.globalAlpha=fade*Math.sin(q*Math.PI)*(1-flight);c.fillStyle=i%3?'#b47cff':'#fff0cc';c.beginPath();c.ellipse(forge.x+Math.cos(a)*rr,forge.y+Math.sin(a)*rr*.56-r*q*.47,1+q*2.6,1+q,a,0,tau);c.fill();}
 }
 const swordH=r*1.68;
 if(flight===0){c.globalAlpha=fade*start;const swing=-.17+Math.sin(ms*.005)*.075-charge*.74;if(!grok)sword(c,{x:forge.x,y:forge.y-r*.04*charge},swordH,swing,assembly,ms);if(!reduced){coil(c,forge,r*.52*charge+8,ms*1.5,compact);}}
 else if(flight<1){
  // Anticipation -> approach with edge held back -> high-velocity rotational slash
  // -> follow-through. At the contact phase the blade crosses the actual target.
  // Unlike a projectile, the blade sweeps about its hilt, not tip-first.
  const launch={x:forge.x,y:forge.y-r*.04},dx=m.target.x-launch.x,dy=m.target.y-launch.y,dist=Math.max(1,Math.hypot(dx,dy));
  const unit={x:dx/dist,y:dy/dist},normal={x:-unit.y,y:unit.x},dir=unit.x>=0?1:-1;
  const size=swordH*.77,tipLen=size*.549;
  const pivot={x:m.target.x-unit.x*tipLen,y:m.target.y-unit.y*tipLen};
  const contactAngle=Math.atan2(unit.y,unit.x)-Math.PI/2;
  const windup=contactAngle-dir*1.52,follow=contactAngle+dir*1.52;
  if(ms<2680){
   const q=ease((ms-2250)/430),arc=(u:number)=>cubic(launch,{x:launch.x-normal.x*r*.35,y:launch.y-normal.y*r*.35},{x:pivot.x+normal.x*r*.18,y:pivot.y+normal.y*r*.18},pivot,u);
   const pos=arc(q),angle=-.91+(windup+.91)*q;c.globalAlpha=fade;
   trail(c,arc,q,r*.58,ms,compact);sword(c,pos,size,angle,1,ms);
  }else{
   const q=clamp((ms-2680)/570),sweep=ease(q);
   // Cross the target exactly at the middle of the slash. The hilt subtly follows
   // through perpendicular to the target vector while the blade edge swings.
   const angleAt=(u:number)=>windup+(follow-windup)*u;
   const pivotAt=(u:number)=>({x:pivot.x+normal.x*(u-.5)*r*.16,y:pivot.y+normal.y*(u-.5)*r*.16});
   const tipAt=(u:number)=>{const a=angleAt(u),v=pivotAt(u);return{x:v.x-Math.sin(a)*tipLen,y:v.y+Math.cos(a)*tipLen};};
   // Travel along the actual arc of the blade edge; long luminous crescent and
   // braided secondary wake move with the sword, ending in a pointed slash tip.
   c.globalAlpha=fade;const sweepCurve=(u:number)=>tipAt(u);ribbon(c,sweepCurve,sweep,.87,Math.max(4,r*.075),'#d06aff',compact);
   const edge=(u:number)=>{const v=tipAt(u),d=pivotAt(u);return{x:v.x+(d.x-v.x)*.14,y:v.y+(d.y-v.y)*.14};};
   ribbon(c,edge,sweep,.74,Math.max(2,r*.026),'#f7c4ff',compact);
   const pos=pivotAt(sweep),theta=angleAt(sweep);
   sword(c,pos,size,theta,1,ms);
   if(sweep>.43&&sweep<.78)glow(c,m.target,r*.46*(1-Math.abs(sweep-.55)),'#ffb4ffe8');
   for(let i=0;i<(compact?7:17);i++){const u=Math.max(0,sweep-i*.036),v=tipAt(u);c.globalAlpha=fade*(1-i/(compact?8:18));c.fillStyle=i%3?'#f1acff':'#fff0dc';c.beginPath();c.ellipse(v.x+Math.sin(i*3.14+ms*.01)*r*.045,v.y+Math.cos(i*2.09)*r*.04,1+i*.15,1.5,i,0,tau);c.fill();}
  }
 }else{
  const age=reduced?80:ms-3250,q=clamp(age/730);
  glow(c,m.target,r*(.27+.40*q),'#de8dffab');
  if(!reduced){const curve=(u:number)=>({x:m.target.x+(u-.5)*r*.85,y:m.target.y+(u-.5)*r*.64+Math.sin(u*Math.PI)*r*.12});c.globalAlpha=fade*(1-q);ribbon(c,curve,ease(age/180),1,r*.05,'#e9bdff',compact);coil(c,m.target,r*(.26+.28*q),ms*1.5,compact);}
  c.globalAlpha=fade;
  label(c,m.damage>0?'−'+m.damage+' HP':m.armor>0?'BLOCKED':'NO DAMAGE',{x:m.target.x,y:Math.max(16,m.target.y-r*.34)},compact?13:20,'#ffe5ef');
  if(m.armor>0)label(c,m.armor+' ARMOR',{x:m.target.x,y:Math.max(36,m.target.y-r*.34+23)},compact?10:13,'#e7ceff');
 }
 c.globalAlpha=fade;label(c,'SKELETON SWORD',{x:center.x,y:Math.max(18,center.y-r*.84)},Math.min(25,Math.max(14,w*.033)));
 label(c,m.exiled+' SKELETON'+(m.exiled===1?'':'S')+' EXILED',{x:center.x,y:Math.max(42,center.y-r*.84+24)},compact?11:14);
 c.restore();
}
