import {drawGrokPrimary} from './grokMotion';
import type {GameEvent} from '@/engine/events';
import type {PlayerId} from '@/engine/types';
import type {Point} from './types';
import type {SpellAnchors,SpellCue} from './spellShowcase';
import {cubic,ribbon} from './cathedralJudgment';
import cityUrl from './necropolis-city.webp';
import archUrl from './necropolis-arch.webp';
import doorUrl from './necropolis-door.webp';
import spiritUrl from './necropolis-spirit.webp';

export const NECROPOLIS_ID='black-v2-156';
export const NECROPOLIS_ENTER_MS=4060,NECROPOLIS_RECYCLE_MS=3680,NECROPOLIS_AURA_MS=850,NECROPOLIS_REDUCED_MS=660;
type Transfer=Extract<GameEvent,{type:'NECROPOLIS_ZONE_TRANSFER'}>;
type FieldEvent=Extract<GameEvent,{type:'FIELD_PLAYED'}>;
type Anchors=Pick<SpellAnchors,'board'|'hero'|'field'|'graveyard'|'deck'|'draw'>;
export type NecropolisMark={mode:'enter'|Transfer['mode'];field:Point;grave:Point|null;deck:Point|null;hand:Point|null;count:number};
const urls=[cityUrl,archUrl,doorUrl,spiritUrl];let art:HTMLImageElement[]|undefined;
export function warmNecropolis(){if(typeof Image==='undefined'||art)return;art=urls.map(src=>{const i=new Image();i.decoding='async';i.src=src;return i;});}
function plan(side:PlayerId,instanceId:string,a:Anchors,mode:NecropolisMark['mode'],count:number):SpellCue|null{
 const own=a.board(side)??a.hero(side),foe=a.board(side==='player'?'ai':'player'),field=a.field?.(instanceId)??own;
 if(!field)return null;
 const at=mode==='mill'||mode==='draw'?field:own&&foe?{x:(own.x+foe.x)/2,y:(own.y+foe.y)/2}:own??field;
 return {cardId:NECROPOLIS_ID,cinematic:'forgottenNecropolis',kind:'ritual',motif:'shadow',signature:'invoke',at,width:Math.max(270,a.board(side)?.width??0),scale:1.24,delay:0,seed:156,glow:'#66209e',accent:'#e58adc',core:'#feebff',
 necropolisMark:{mode,field,grave:a.graveyard?.(side)??null,deck:a.deck?.(side)??null,hand:a.draw?.(side)??null,count}};
}
export function planNecropolisEntry(e:FieldEvent,a:Anchors){return e.cardId===NECROPOLIS_ID?plan(e.playerId,e.instanceId,a,'enter',0):null;}
export function planNecropolisTransfer(e:Transfer,a:Anchors){return e.count>0?plan(e.playerId,e.instanceId,a,e.mode,e.count):null;}
export function necropolisDuration(mode:NecropolisMark['mode'],reduced:boolean){return reduced?NECROPOLIS_REDUCED_MS:mode==='enter'?NECROPOLIS_ENTER_MS:mode==='recycle'?NECROPOLIS_RECYCLE_MS:NECROPOLIS_AURA_MS;}
const tau=Math.PI*2,clamp=(v:number)=>Math.max(0,Math.min(1,v)),ease=(v:number)=>{const t=clamp(v);return t*t*(3-2*t);};
function label(c:CanvasRenderingContext2D,s:string,p:Point,z:number,col='#f3d6ff'){c.font='900 '+z+'px system-ui,sans-serif';c.textAlign='center';c.textBaseline='middle';c.strokeStyle='#180a23';c.lineWidth=4;c.fillStyle=col;c.strokeText(s,p.x,p.y);c.fillText(s,p.x,p.y);}
function light(c:CanvasRenderingContext2D,p:Point,r:number,color:string){const g=c.createRadialGradient(p.x,p.y,0,p.x,p.y,Math.max(1,r));g.addColorStop(0,color);g.addColorStop(1,'#190e3100');c.fillStyle=g;c.beginPath();c.arc(p.x,p.y,Math.max(1,r),0,tau);c.fill();}
function sprite(c:CanvasRenderingContext2D,n:number,p:Point,h:number,scaleX=1){const a=art?.[n];if(!a?.complete||!a.naturalWidth)return;const w=h*a.naturalWidth/a.naturalHeight;c.save();c.translate(p.x,p.y);c.scale(scaleX,1);c.drawImage(a,-w/2,-h/2,w,h);c.restore();}
function door(c:CanvasRenderingContext2D,hinge:Point,h:number,open:number,side:number){
 const a=art?.[2];if(!a?.complete||!a.naturalWidth)return;
 const w=h*a.naturalWidth/a.naturalHeight;c.save();c.translate(hinge.x,hinge.y);c.scale(side,1);
 const fold=Math.max(.13,Math.cos(open*1.36));c.transform(fold,-open*.1,0,1,0,0);
 c.drawImage(a,0,-h/2,w,h);c.restore();
}
function portal(c:CanvasRenderingContext2D,p:Point,r:number,ms:number,compact:boolean,open:number){
 light(c,p,r*.94,'#962cf2bc');c.save();c.globalAlpha*=open;
 for(let j=0;j<(compact?3:5);j++){
  const phase=ms*.0033+j*tau/(compact?3:5);
  const curve=(u:number)=>{const a=phase+u*5.5,rr=r*(.86-.57*u);return{x:p.x+Math.cos(a)*rr*.68,y:p.y+Math.sin(a)*rr*.94};};
  ribbon(c,curve,1,.97,Math.max(1,r*.024),'#b36bff',compact);
 }
 c.restore();
}
function ghost(c:CanvasRenderingContext2D,p:Point,h:number,ms:number,phase:number,reduced:boolean){
 const a=art?.[3];if(!a?.complete||!a.naturalWidth)return;
 const sw=a.naturalWidth,sh=a.naturalHeight,w=h*sw/sh,bands=reduced?1:13;
 c.save();c.translate(p.x,p.y);c.rotate(reduced?0:Math.sin(ms*.006+phase)*.10);
 for(let j=0;j<bands;j++){
  const q=j/bands,sy=Math.floor(sh*q),shPart=Math.min(sh-sy,Math.ceil(sh/bands)+2),amount=Math.max(0,(q-.22)/.78);
  const dx=reduced?0:Math.sin(ms*.013+q*9+phase)*w*.19*amount,dy=reduced?0:Math.cos(ms*.010+q*11+phase)*h*.018*amount;
  c.drawImage(a,0,sy,sw,shPart,-w/2+dx,-h/2+q*h+dy,w,h*shPart/sh+1);
 }
 c.restore();
}
function flow(c:CanvasRenderingContext2D,a:Point,b:Point,r:number,q:number,ms:number,compact:boolean,i=0){
 const base=(u:number)=>cubic(a,{x:a.x+r*.38*(i%2?1:-1),y:a.y-r*.53},{x:b.x-r*.24,y:b.y-r*.42},b,u);
 const curve=(u:number)=>{const p=base(u),envelope=Math.sin(Math.PI*u);return{x:p.x+Math.sin(u*11+ms*.009+i)*r*.060*envelope,y:p.y+Math.cos(u*9-ms*.010+i)*r*.040*envelope}};
 ribbon(c,curve,q,.61,Math.max(2,r*.041),'#b162ff',compact);
 for(const sign of [-1,1]){const helix=(u:number)=>{const p=curve(u),amp=Math.sin(Math.PI*u)*r*.046;return{x:p.x+Math.cos(u*19-ms*.012)*amp*sign,y:p.y+Math.sin(u*19-ms*.012)*amp*sign};};ribbon(c,helix,q,.53,Math.max(1,r*.012),'#eaa9ff',compact);}
 return curve(q);
}
function motes(c:CanvasRenderingContext2D,p:Point,r:number,ms:number,compact:boolean,alpha:number){
 const n=compact?12:34;for(let j=0;j<n;j++){const q=(j*.133+ms*.0009)%1,a=j*2.399+ms*.0017+q*4,rr=r*(.21+.83*q);c.globalAlpha=alpha*Math.sin(q*Math.PI);c.fillStyle=j%3?'#c792ff':'#ff8baf';c.beginPath();c.ellipse(p.x+Math.cos(a)*rr,p.y+Math.sin(a)*rr*.42-q*r*.76,1.3+q*3,1+q,a,0,tau);c.fill();}
}
function cardBack(c:CanvasRenderingContext2D,p:Point,h:number,rot:number){c.save();c.translate(p.x,p.y);c.rotate(rot);const w=h*.65,g=c.createLinearGradient(-w/2,0,w/2,0);g.addColorStop(0,'#1e0f35');g.addColorStop(.5,'#653686');g.addColorStop(1,'#200b31');c.fillStyle=g;c.strokeStyle='#e6b7ff';c.lineWidth=2;c.beginPath();c.roundRect(-w/2,-h/2,w,h,Math.max(2,w*.09));c.fill();c.stroke();c.restore();}
export function drawNecropolis(c:CanvasRenderingContext2D,at:Point,width:number,m:NecropolisMark,ms:number,compact:boolean,reduced:boolean){
 const life=necropolisDuration(m.mode,reduced);if(ms<0||ms>=life)return;warmNecropolis();
 const w=c.canvas.clientWidth||c.canvas.width||960,h=c.canvas.clientHeight||c.canvas.height||540,t=ms/life,fade=ease(t/.065)*(1-ease((t-.84)/.16));c.save();c.globalAlpha=fade;
 if(m.mode==='mill'||m.mode==='draw'){
  // Both seats see public counts only; card faces/identity are never drawn.
  const dest=m.mode==='mill'?m.grave:m.hand,from=m.deck??m.field,to=dest??m.field;
  const q=reduced?1:ease(ms/570);light(c,m.field,38,'#ce83ffb0');portal(c,m.field,42,ms,compact,.8);
  if(!reduced){const pos=flow(c,from,to,Math.min(95,w*.17),q,ms,compact);light(c,pos,25,'#ba63ffc9');cardBack(c,pos,40,Math.sin(ms*.009)*.42);}
  label(c,m.mode==='mill'?'MILL '+m.count:'DRAW '+m.count,{x:to.x,y:Math.max(14,to.y-36)},compact?11:14);c.restore();return;
 }
 const r=Math.min(w*.38,h*.43,Math.max(105,width*.34)),p={x:Math.max(r*.65,Math.min(w-r*.65,at.x)),y:Math.max(r*.76,Math.min(h-r*.74,at.y))};
 const g=c.createRadialGradient(p.x,p.y,r*.06,p.x,p.y,Math.max(w,h)*.76);g.addColorStop(0,'#71349955');g.addColorStop(.44,'#240d409b');g.addColorStop(1,'#080514da');c.fillStyle=g;c.fillRect(0,0,w,h);
 const grok=drawGrokPrimary(c,'necro',p,Math.min(w*.98,r*3.4),ms,life,reduced,m,1);
 const rise=reduced?1:ease(ms/730),opening=reduced?1:ease((ms-510)/850)*(1-ease((ms-3000)/650));
 const gate={x:p.x,y:p.y+r*.02},base={x:p.x,y:p.y+r*.58};light(c,p,r*1.65,'#6c25a7a2');
 c.globalAlpha=fade*rise;
 // City layers rise from mist at different depths; the foreground gate's leaves are hinged.
 const drift=reduced?0:Math.sin(ms*.002)*r*.045;
 if(!grok)sprite(c,0,{x:p.x-r*.58+drift,y:p.y+r*(.22-.27*rise)},r*.95);
 if(!grok)sprite(c,0,{x:p.x+r*.60-drift,y:p.y+r*(.31-.25*rise)},r*.82,-1);
 const gh=r*1.54;
 portal(c,gate,r*.82,ms,compact,Math.max(.04,opening));
 if(!reduced){motes(c,base,r,ms,compact,fade*.70);c.globalAlpha=fade*rise;}
 if(!grok)door(c,{x:gate.x-r*.29,y:gate.y+r*.10},gh*.64,opening,1);
 if(!grok)door(c,{x:gate.x+r*.29,y:gate.y+r*.10},gh*.64,opening,-1);
 if(!grok)sprite(c,1,gate,gh);
 if(m.mode==='enter'){
  // Symbolic spectres enter through the gate; these are field ambience, not creature summons.
  for(let i=0;i<(compact?3:5);i++){const q=reduced?.63:clamp((ms-980-i*130)/1450);if(q<=0||q>=1)continue;const a=Math.sin(q*Math.PI);c.globalAlpha=fade*a*.84;
   const from={x:gate.x+(i-2)*r*.04,y:gate.y+r*.15},dest={x:p.x+(i-2)*r*.36,y:p.y+r*.61},pos={x:from.x+(dest.x-from.x)*ease(q)+Math.sin(q*6+i)*r*.04,y:from.y+(dest.y-from.y)*ease(q)-Math.sin(q*Math.PI)*r*.14};
   ghost(c,pos,r*(.28+.24*q),ms,i*.83,reduced);
  }
  if(ms>2300&&!reduced){c.globalAlpha=fade;const q=ease((ms-2300)/1000);flow(c,gate,m.field,r,q,ms,compact);}
  c.globalAlpha=fade;label(c,'FORGOTTEN NECROPOLIS',{x:p.x,y:Math.max(19,p.y-r*.81)},Math.min(25,Math.max(14,w*.031)));
  label(c,'FIELD AWAKENED',{x:p.x,y:Math.max(43,p.y-r*.81+25)},compact?10:14);
 }else{
  // Exactly count successful public transfers, anonymous spirits and card backs.
  for(let i=0;i<m.count;i++){const q=reduced?1:clamp((ms-720-i*210)/2050);if(q<=0)continue;c.globalAlpha=fade;
   const first=m.grave??m.field,second=m.deck??m.field;
   const q1=ease(q*2),q2=ease((q-.5)*2),pos=q<.5?flow(c,first,gate,r,q1,ms,compact,i):flow(c,gate,second,r,q2,ms,compact,i);
   if(q<1){ghost(c,pos,r*.43,ms,i*.9,reduced);cardBack(c,{x:pos.x,y:pos.y+r*.09},r*.20,Math.sin(ms*.008+i)*.35);}
   else light(c,second,r*.28,'#e6b0ffae');
  }
  c.globalAlpha=fade;label(c,'FORGOTTEN NECROPOLIS',{x:p.x,y:Math.max(19,p.y-r*.81)},Math.min(25,Math.max(14,w*.031)));
  label(c,m.count+' CARD'+(m.count===1?'':'S')+' RETURNED TO DECK',{x:p.x,y:Math.max(43,p.y-r*.81+25)},compact?11:14);
 }
 c.restore();
}
