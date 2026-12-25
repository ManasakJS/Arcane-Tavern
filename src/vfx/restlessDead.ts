import {drawGrokPrimary} from './grokMotion';
import type {GameEvent} from '@/engine/events';
import type {Point} from './types';
import type {SpellAnchors,SpellCue} from './spellShowcase';
import {ribbon,cubic} from './cathedralJudgment';
import witchUrl from './restless-dead-witch.webp';
import staffUrl from './restless-dead-staff.webp';
import soulUrl from './restless-dead-soul.webp';
import gateUrl from './restless-dead-gate.webp';
export const RESTLESS_DEAD_ID='black-v2-157';
export const RESTLESS_DEAD_MS=4380,RESTLESS_DEAD_REDUCED_MS=680;
type Result=Extract<GameEvent,{type:'RESTLESS_DEAD_RESOLVED'}>;
export type RestlessMark={grave:Point|null;returned:{at:Point;attack:number;health:number}[];overflow:number;buffs:{at:Point;attack:number;health:number}[]};
const urls=[witchUrl,staffUrl,soulUrl,gateUrl];let art:HTMLImageElement[]|undefined;
export function warmRestlessDead(){if(typeof Image==='undefined'||art)return;art=urls.map(src=>{const i=new Image();i.decoding='async';i.src=src;return i;});}
export function planRestlessDead(e:Result,a:Pick<SpellAnchors,'board'|'hero'|'graveyard'|'slot'>):SpellCue|null{
 const own=a.board(e.playerId)??a.hero(e.playerId),foe=a.board(e.playerId==='player'?'ai':'player');if(!own)return null;
 const at=foe?{x:(own.x+foe.x)/2,y:(own.y+foe.y)/2}:own;
 const merged=new Map<number,{attack:number;health:number}>();for(const b of e.buffs){const cur=merged.get(b.slot)??{attack:0,health:0};merged.set(b.slot,{attack:cur.attack+b.attack,health:cur.health+b.health});}
 return {cardId:RESTLESS_DEAD_ID,cinematic:'restlessDead',kind:'ritual',motif:'shadow',signature:'invoke',at,width:Math.max(280,a.board(e.playerId)?.width??0),scale:1.27,delay:0,seed:157,glow:'#a359ff',accent:'#e2b5ff',core:'#f5ebff',
 restlessMark:{grave:a.graveyard?.(e.playerId)??null,returned:e.returned.flatMap(b=>{const p=a.slot?.(e.playerId,b.slot);return p?[{at:p,attack:b.attack,health:b.health}]:[]}),overflow:e.overflow,buffs:[...merged].flatMap(([slot,b])=>{const p=a.slot?.(e.playerId,slot);return p?[{at:p,...b}]:[]})}};
}
const tau=Math.PI*2,clamp=(v:number)=>Math.max(0,Math.min(1,v)),ease=(v:number)=>{const t=clamp(v);return t*t*(3-2*t);};
function glow(c:CanvasRenderingContext2D,p:Point,r:number,col:string){const g=c.createRadialGradient(p.x,p.y,0,p.x,p.y,Math.max(1,r));g.addColorStop(0,col);g.addColorStop(1,'#22052d00');c.fillStyle=g;c.beginPath();c.arc(p.x,p.y,Math.max(1,r),0,tau);c.fill();}
function label(c:CanvasRenderingContext2D,s:string,p:Point,z:number,col='#f4dbff'){c.font='900 '+z+'px system-ui,sans-serif';c.textAlign='center';c.textBaseline='middle';c.strokeStyle='#1a0c2a';c.lineWidth=4;c.fillStyle=col;c.strokeText(s,p.x,p.y);c.fillText(s,p.x,p.y);}
function sprite(c:CanvasRenderingContext2D,n:number,p:Point,h:number,angle=0){const a=art?.[n];if(!a?.complete||!a.naturalWidth)return;const w=h*a.naturalWidth/a.naturalHeight;c.save();c.translate(p.x,p.y);c.rotate(angle);c.drawImage(a,-w/2,-h/2,w,h);c.restore();}
function cloth(c:CanvasRenderingContext2D,n:number,p:Point,h:number,ms:number,phase:number,compact:boolean,reduced:boolean){
 const a=art?.[n];if(!a?.complete||!a.naturalWidth)return;
 const w=h*a.naturalWidth/a.naturalHeight,breath=reduced?0:Math.sin(ms*.007+phase);
 c.save();c.translate(p.x,p.y);c.rotate(breath*.045);c.scale(1+breath*.024,1-breath*.018);
 // One coherent silhouette prevents seams on the translucent artwork.
 // Independent flowing ectoplasm forms the trailing cloth/ghost motion.
 c.drawImage(a,-w/2,-h/2,w,h);
 if(!reduced)for(let i=0;i<(compact?2:4);i++){
  const curve=(u:number)=>({x:-w*(.12+.46*u)+Math.sin(u*11+ms*.014+i)*w*.14*u,
    y:h*(.03+.34*u)+Math.cos(u*8-ms*.012+i)*h*.10*u+(i-1)*h*.07});
  ribbon(c,curve,1,.96,Math.max(1,h*(.022-i*.003)),'#d9a1ff',compact);
 }
 c.restore();
}
function wheel(c:CanvasRenderingContext2D,p:Point,r:number,ms:number,compact:boolean){
 for(let j=0;j<(compact?3:5);j++){const phase=ms*.0039+j*tau/(compact?3:5);const curve=(u:number)=>{const a=phase+u*5.8,rr=r*(.98-.61*u);return{x:p.x+Math.cos(a)*rr,y:p.y+Math.sin(a)*rr*.46-r*u*.33};};ribbon(c,curve,1,.96,Math.max(1,r*.026),'#a872ff',compact);}
}
function trail(c:CanvasRenderingContext2D,a:Point,b:Point,q:number,r:number,ms:number,compact:boolean,i:number){
 const base=(u:number)=>cubic(a,{x:a.x+r*.35*(i%2?1:-1),y:a.y-r*.52},{x:b.x+r*.25*(i%2?-1:1),y:b.y-r*.41},b,u);
 const curve=(u:number)=>{const p=base(u),amp=Math.sin(Math.PI*u)*r*.066;return{x:p.x+Math.cos(u*10-ms*.008+i)*amp,y:p.y+Math.sin(u*11+ms*.007+i)*amp*.77};};
 ribbon(c,curve,q,.65,Math.max(2,r*.037),'#b282ff',compact);
 for(const sign of [-1,1]){const twist=(u:number)=>{const p=curve(u),amp=Math.sin(Math.PI*u)*r*.045;return{x:p.x+Math.cos(u*20-ms*.010)*amp*sign,y:p.y+Math.sin(u*20-ms*.010)*amp*sign};};ribbon(c,twist,q,.57,Math.max(1,r*.012),'#e7c4ff',compact);}
 const p=curve(q);glow(c,p,r*.16,'#dcbbffb6');return p;
}
export function drawRestlessDead(c:CanvasRenderingContext2D,at:Point,width:number,m:RestlessMark,ms:number,compact:boolean,reduced:boolean){
 const life=reduced?RESTLESS_DEAD_REDUCED_MS:RESTLESS_DEAD_MS;if(ms<0||ms>=life)return;warmRestlessDead();
 const w=c.canvas.clientWidth||c.canvas.width||960,h=c.canvas.clientHeight||c.canvas.height||540,t=ms/life,fade=ease(t/.055)*(1-ease((t-.87)/.13)),r=Math.min(w*.39,h*.39,Math.max(105,width*.34));
 const p={x:Math.max(r*.66,Math.min(w-r*.66,at.x)),y:Math.max(r*.79,Math.min(h-r*.77,at.y))};c.save();c.globalAlpha=fade;
 const bg=c.createRadialGradient(p.x,p.y,r*.06,p.x,p.y,Math.max(w,h)*.79);bg.addColorStop(0,'#7043a95b');bg.addColorStop(.5,'#210d469e');bg.addColorStop(1,'#0b0619de');c.fillStyle=bg;c.fillRect(0,0,w,h);
 const grok=drawGrokPrimary(c,'restless',p,Math.min(w*.98,r*3.4),ms,life,reduced,m,1);
 const rise=reduced?1:ease(ms/600),summon=ease((ms-570)/850),release=ease((ms-1350)/1000),gate={x:p.x+r*.43,y:p.y+r*.14},floor={x:p.x,y:p.y+r*.53},source=m.grave??gate;
 glow(c,p,r*1.44,'#8248ce94');
 c.globalAlpha=fade*rise*(1-.68*release);
 if(!grok)sprite(c,3,{x:gate.x,y:gate.y+r*.21*(1-rise)},r*1.09);
 glow(c,gate,r*.56,'#bd8effb9');wheel(c,gate,r*.66,ms,compact);
 const witch={x:p.x-r*.34+Math.sin(ms*.003)*r*.028,y:p.y+r*(.16-.16*rise)},staff={x:witch.x-r*.37,y:witch.y-r*.09-r*.17*summon};
 if(!grok)cloth(c,0,witch,r*1.53,ms,0,compact,reduced);
 if(!grok)sprite(c,1,staff,r*1.18,-.20-.46*summon+.44*release+Math.sin(ms*.006)*.04);
 glow(c,{x:staff.x+Math.sin(.35)*r*.5,y:staff.y-r*.46},r*.26,'#fa7efe93');
 if(!reduced){c.globalAlpha=fade*(1-.63*release);wheel(c,floor,r*.91*rise,ms*1.04,compact);
  if(m.returned.length&&ms<1350){const q=ease((ms-170)/800);if(q>0)trail(c,source,gate,q,r,ms,compact,1);}
  for(let i=0;i<(compact?16:36);i++){const q=(i*.141+ms*.00086)%1,a=i*2.399+ms*.0025+q*3.3,rr=r*(.25+.71*q);c.globalAlpha=fade*Math.sin(q*Math.PI)*.68;c.fillStyle=i%3?'#cfa6ff':'#fff1db';c.beginPath();c.ellipse(gate.x+Math.cos(a)*rr,gate.y+Math.sin(a)*rr*.41-q*r*.81,1+q*2.8,1+q,a,0,tau);c.fill();}
 }
 const n=m.returned.length,size=Math.max(45,Math.min(r*.79,width/7*(n>4?1.32:1.67)));
 for(let i=0;i<n;i++){
  const b=m.returned[i]!,start=1190+i*(n>=5?85:140),q=reduced?1:clamp((ms-start)/950);if(q<=0)continue;c.globalAlpha=fade;
  if(q<1){const v=ease(q),pos=trail(c,gate,b.at,v,r,ms,compact,i);cloth(c,2,pos,size*(.56+.28*v),ms,i*.89,compact,reduced);}
  else{const age=reduced?180:ms-start-950,dissolve=reduced?0:ease((age-520)/880);c.globalAlpha=fade*(1-dissolve);glow(c,b.at,r*.28,'#d59bff9f');wheel(c,b.at,r*.28,ms*1.4+i*97,compact);cloth(c,2,{x:b.at.x,y:b.at.y-size*.17},size*.96,ms,i,compact,reduced);c.globalAlpha=fade;if(age>180||reduced)label(c,b.attack+'/'+b.health,{x:b.at.x,y:Math.max(14,b.at.y-size*.66)},compact?10:15);}
 }
 // Overflow remains in the grave; only its ACTUAL applied stat grant travels.
 if(m.overflow>0&&m.grave){c.globalAlpha=fade;label(c,m.overflow+' STAY IN GRAVE',{x:m.grave.x,y:Math.max(15,m.grave.y-34)},compact?9:13,'#e2c0ff');}
 for(let i=0;i<m.buffs.length;i++){
  const b=m.buffs[i]!,q=reduced?1:clamp((ms-2840-i*65)/720);if(q<=0)continue;c.globalAlpha=fade;
  if(q<1){const pos=trail(c,source,b.at,ease(q),r*.75,ms,compact,i);glow(c,pos,r*.15,'#efd2ffb8');}
  else{glow(c,b.at,r*.37,'#e0bbffa0');if(!reduced)wheel(c,b.at,r*.32,ms,compact);label(c,'+'+b.attack+'/+'+b.health,{x:b.at.x,y:Math.max(17,b.at.y-size*.94)},compact?12:18,'#ffe4ff');}
 }
 c.globalAlpha=fade;label(c,'RETURN OF THE RESTLESS DEAD',{x:p.x,y:Math.max(17,p.y-r*.92)},Math.min(24,Math.max(13,w*.029)));
 label(c,n+' RETURNED · '+m.overflow+' REMAIN IN GRAVE',{x:p.x,y:Math.max(41,p.y-r*.92+24)},compact?10:14);c.restore();
}
