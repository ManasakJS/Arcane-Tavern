import {drawGrokPrimary} from './grokMotion';
import type {GameEvent} from '@/engine/events';
import type {GameState,PlayerId} from '@/engine/types';
import type {Point} from './types';
import type {SpellAnchors,SpellCue} from './spellShowcase';
import {ribbon,cubic} from './cathedralJudgment';
import poleUrl from './no-retreat-pole.webp';
import flagUrl from './no-retreat-flag.webp';
import shieldUrl from './no-retreat-shield.webp';
import swordUrl from './no-retreat-sword.webp';

export const NO_RETREAT_ID='dec12-yellow-035';
export const NO_RETREAT_MS=4080,NO_RETREAT_REDUCED_MS=650;
type Buff={slot:number;attack:number;health:number};
export type NoRetreatResult={side:PlayerId;buffs:Buff[]};
export type NoRetreatMark={buffs:{at:Point;attack:number;health:number}[];direction:number};
export function noRetreatResult(before:GameState,side:PlayerId,instanceId:string,events:readonly GameEvent[]):NoRetreatResult|null {
 const i=events.findIndex(e=>e.type==='SPELL_CAST'&&e.cardId===NO_RETREAT_ID&&e.instanceId===instanceId&&e.playerId===side);
 if(i<0)return null;
 const buffs:Buff[]=[];
 for(const e of events.slice(i+1)){
  if(e.type==='SPELL_CAST'||e.type==='TURN_STARTED'||e.type==='FINAL_TRIGGER_FIRED'||e.type==='ABILITY_ACTIVATED')break;
  if(e.type!=='MINION_BUFFED'||e.playerId!==side||e.temporary||e.attackDelta!==4||e.healthDelta!==4)continue;
  const m=before.players[side].board.find(m=>m?.instanceId===e.targetInstanceId);
  if(m&&!buffs.some(b=>b.slot===m.slotIndex))buffs.push({slot:m.slotIndex,attack:e.attackDelta,health:e.healthDelta});
 }
 return {side,buffs};
}
export function planNoRetreat(result:NoRetreatResult,a:Pick<SpellAnchors,'board'|'hero'|'slot'>):SpellCue|null {
 const own=a.board(result.side)??a.hero(result.side),opp=a.board(result.side==='player'?'ai':'player');if(!own)return null;
 const at=opp?{x:(own.x+opp.x)/2,y:(own.y+opp.y)/2}:own;
 return {cardId:NO_RETREAT_ID,cinematic:'noRetreat',kind:'ritual',motif:'steel',signature:'surge',at,width:Math.max(280,a.board(result.side)?.width??0),scale:1.2,delay:0,seed:35,glow:'#ffc448',accent:'#ffdc8d',core:'#fffae0',noRetreatMark:{direction:Math.sign(own.y-at.y)||1,buffs:result.buffs.flatMap(b=>{const p=a.slot?.(result.side,b.slot);return p?[{at:p,attack:b.attack,health:b.health}]:[]})}};
}
const urls=[poleUrl,flagUrl,shieldUrl,swordUrl];let sprites:HTMLImageElement[]|undefined;
export function warmNoRetreat(){if(typeof Image==='undefined'||sprites)return;sprites=urls.map(src=>{const i=new Image();i.decoding='async';i.src=src;return i;});}
const tau=Math.PI*2,clamp=(x:number)=>Math.max(0,Math.min(1,x)),ease=(x:number)=>{const t=clamp(x);return t*t*(3-2*t);};
function glow(c:CanvasRenderingContext2D,p:Point,r:number,col:string){r=Math.max(1,r);const g=c.createRadialGradient(p.x,p.y,0,p.x,p.y,r);g.addColorStop(0,col);g.addColorStop(1,'#f0b50000');c.fillStyle=g;c.beginPath();c.arc(p.x,p.y,r,0,tau);c.fill();}
function label(c:CanvasRenderingContext2D,s:string,p:Point,z:number){c.font='900 '+z+'px system-ui,sans-serif';c.textAlign='center';c.textBaseline='middle';c.strokeStyle='#291a06';c.lineWidth=4;c.strokeText(s,p.x,p.y);c.fillStyle='#fff1b0';c.fillText(s,p.x,p.y);}
function sprite(c:CanvasRenderingContext2D,i:number,p:Point,h:number,rot=0,scale=1){const a=sprites?.[i];if(!a?.complete||!a.naturalWidth||h<=0)return;const w=h*a.naturalWidth/a.naturalHeight;c.save();c.translate(p.x,p.y);c.rotate(rot);c.scale(scale,1);c.drawImage(a,-w/2,-h/2,w,h);c.restore();}
// Column bands bend continuously with wind, anchored at the hoist. Each
// column's vertical displacement is smooth in x and time, with no gaps.
function flag(c:CanvasRenderingContext2D,p:Point,h:number,unfurl:number,ms:number,reduced:boolean){
 const a=sprites?.[1];if(!a?.complete||!a.naturalWidth||h<=0)return;const w=h*a.naturalWidth/a.naturalHeight*unfurl;
 const n=reduced?1:40,sw=a.naturalWidth/n;
 c.save();c.translate(p.x,p.y);
 for(let i=0;i<n;i++){const q=i/n,q2=(i+1)/n,phase=ms*.006-q*6.4;
  const dy=reduced?0:Math.sin(phase)*h*.05*q,dx=reduced?0:Math.sin(phase)*w*.025*q;
  const next=reduced?0:Math.sin(ms*.006-q2*6.4)*w*.025*q2;
  c.drawImage(a,i*sw,0,Math.min(a.naturalWidth-i*sw,sw+1),a.naturalHeight,q*w+dx,-h/2+dy,Math.max(1,(q2-q)*w+next-dx+1),h);
 }
 c.restore();
}
function swirl(c:CanvasRenderingContext2D,p:Point,r:number,ms:number,compact:boolean){for(let j=0;j<(compact?3:5);j++){const a=ms*.004+j*tau/5;const curve=(q:number)=>{const ang=a+q*5,rr=r*(.9-.52*q);return{x:p.x+Math.cos(ang)*rr,y:p.y+Math.sin(ang)*rr*.35-q*r*.22}};ribbon(c,curve,1,.86,Math.max(1,r*.028),'#ffca52',compact);}}
function sparks(c:CanvasRenderingContext2D,p:Point,r:number,age:number,compact:boolean){const q=clamp(age/850);for(let i=0;i<(compact?12:26);i++){const a=i*2.399963,rr=r*(.12+q*.82);c.fillStyle=i%3?'#ffcd67':'#fff7d2';c.beginPath();c.ellipse(p.x+Math.cos(a)*rr,p.y+Math.sin(a)*rr*.54-q*r*.5,Math.max(.5,3.0*(1-q)),1.2,a,0,tau);c.fill();}}
export function drawNoRetreat(c:CanvasRenderingContext2D,at:Point,width:number,m:NoRetreatMark,ms:number,compact:boolean,reduced:boolean){
 const life=reduced?NO_RETREAT_REDUCED_MS:NO_RETREAT_MS;if(ms<0||ms>=life)return;warmNoRetreat();
 const w=c.canvas.clientWidth||c.canvas.width||960,h=c.canvas.clientHeight||c.canvas.height||540,t=ms/life,alpha=ease(t/.10)*(1-ease((t-.88)/.12));
 const r=Math.min(w*.40,h*.42,Math.max(95,width*.46));const p={x:Math.max(r*.85,Math.min(w-r*.85,at.x)),y:Math.max(r*.93,Math.min(h-r*.93,at.y))};
 const grow=reduced?1:ease(ms/730),open=reduced?1:ease((ms-380)/910),swing=reduced?0:Math.sin(ms*.006)*.026;
 c.save();c.globalAlpha=alpha;
 const bg=c.createRadialGradient(p.x,p.y,r*.08,p.x,p.y,Math.max(w,h)*.7);bg.addColorStop(0,'#c69a3e40');bg.addColorStop(.48,'#362308b5');bg.addColorStop(1,'#0d0805ee');c.fillStyle=bg;c.fillRect(0,0,w,h);
 const grok=drawGrokPrimary(c,'retreat',p,Math.min(w*.98,r*3.4),ms,life,reduced,m,1);
 const staff={x:p.x-r*.28,y:p.y+(1-grow)*r*.50};glow(c,p,r*1.45,'#ffb83046');
 c.globalAlpha=alpha*grow;swirl(c,{x:p.x,y:p.y+r*.64},r*.93,ms,compact);
 // A planted standard anticipates the silk release; the flag follows with a
 // progressive horizontal unfurl and living wind deformation.
 if(!grok){sprite(c,0,staff,r*1.64*grow,swing);flag(c,{x:staff.x+r*.015,y:staff.y-r*.16},r*1.14,open,ms,reduced);}
 const charge=reduced?1:ease((ms-950)/580);
 c.globalAlpha=alpha*charge;glow(c,{x:p.x,y:p.y+r*.36},r*.72,'#ffd78791');
 if(!grok&&!reduced)swirl(c,{x:p.x,y:p.y+r*.32},r*.65,ms*1.4,compact);
 m.buffs.forEach((b,i)=>{
  const start=1370+i*(m.buffs.length>4?70:100),q=reduced?1:ease((ms-start)/650);if(q<=0)return;
  const origin={x:staff.x,y:staff.y-r*.29},dest=b.at,curve=(u:number)=>cubic(origin,{x:origin.x+(dest.x-origin.x)*.3,y:origin.y-r*.8},{x:dest.x-(dest.x-origin.x)*.22,y:dest.y-m.direction*r*.7},dest,u);
  c.globalAlpha=alpha;
  if(!reduced&&q<1){ribbon(c,curve,q,.38,r*.033,'#ffaa23',compact);const tip=curve(q);glow(c,tip,r*.14,'#fff8cbb7');return;}
  const age=reduced?430:ms-start-650,u=reduced?1:ease(age/270),v=reduced?0:ease((age-720)/550),s=Math.min(compact?48:72,r*.36);
  c.globalAlpha=alpha*(1-v);glow(c,dest,s*(.9+u),'#ffdb68a4');
  if(!reduced){swirl(c,dest,s*.84,age*1.3,compact);sparks(c,dest,s,age,compact);}
  // Crossed sword and shield converge over the affected creature, then
  // settle into the actual buff label rather than covering the battlefield.
  c.globalAlpha=alpha*u*(1-v);sprite(c,3,{x:dest.x-s*.26*(1-u),y:dest.y-s*.06},s*.84,-.78*(1-u)-.25,.9);
  sprite(c,2,{x:dest.x+s*.20*(1-u),y:dest.y},s*.78,.36*(1-u),.92);
  c.globalAlpha=alpha*(1-v);if(u>.52)label(c,'+'+b.attack+'/+'+b.health,{x:dest.x,y:Math.max(15,dest.y-s*.73)},compact?13:19);
 });
 c.globalAlpha=alpha;const ty=Math.max(22,p.y-r*.93);label(c,'ORDER: NO RETREAT',{x:p.x,y:ty},Math.min(26,Math.max(15,w*.039)));
 label(c,m.buffs.length+' CREATURE'+(m.buffs.length===1?'':'S')+' EMPOWERED',{x:p.x,y:ty+23},compact?11:14);
 c.restore();
}
