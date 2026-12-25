import {drawGrokPrimary} from './grokMotion';
import {ANIMAL_GRAVE,FOREST_WRATH,WILD_WRATH} from '@/engine/batchTwenty';
import type {GameState,PlayerId} from '@/engine/types';
import type {GameEvent} from '@/engine/events';
import type {SpellAnchors,SpellCue} from './spellShowcase';
import type {Point} from './types';
import tombArt from './barrow-tomb.webp';
import forestArt from './barrow-forest.webp';
import beastArt from './barrow-beast.webp';
export {ANIMAL_GRAVE as ANIMAL_BARROW_ID};
export const BARROW_MS=3300;
export const BARROW_REDUCED_MS=760;
type Reward=typeof FOREST_WRATH|typeof WILD_WRATH;
export type BarrowResult={side:PlayerId;count:8|16|24;rewards:Reward[]};
export type BarrowMark=BarrowResult&{origin:Point;destination:Point};
let tomb:HTMLImageElement|undefined,forest:HTMLImageElement|undefined,beast:HTMLImageElement|undefined;
export function warmAnimalBarrow(){
 if(typeof Image==='undefined'||tomb)return;
 const load=(src:string)=>{const img=new Image();img.decoding='async';img.src=src;return img;};
 tomb=load(tombArt);forest=load(forestArt);beast=load(beastArt);
}
/** The grave selection is a separate action. Use the public pending choice and actual removed
 * cards event, not the cast itself. Combined bot queues can also contain the original cast. */
export function barrowResolutionEvents(before:GameState,events:readonly GameEvent[]):Map<string,BarrowResult>{
 const result=new Map<string,BarrowResult>();
 let pending=before.pendingBoardKeepChoice?.outcome==='ANIMAL_GRAVE'?before.pendingBoardKeepChoice.playerId:undefined;
 for(const e of events){
  if(e.type==='SPELL_CAST'){if(e.cardId===ANIMAL_GRAVE)pending=e.playerId;else if(e.playerId===pending)pending=undefined;}
  if(e.type==='ABILITY_ACTIVATED'&&e.playerId===pending)pending=undefined;
  if(e.type!=='GRAVEYARD_UPDATED'||e.playerId!==pending||!e.removedCardIds?.length)continue;
  const count=e.removedCardIds.length;if(count!==8&&count!==16&&count!==24)continue;
  const rewards:Reward[]=[];if(count===8||count===24)rewards.push(FOREST_WRATH);if(count===16||count===24)rewards.push(WILD_WRATH);
  result.set(e.id,{side:e.playerId,count,rewards});pending=undefined;
 }
 return result;
}
export function planAnimalBarrow(result:BarrowResult,anchors:Pick<SpellAnchors,'board'|'hero'|'graveyard'|'draw'>):SpellCue|null{
 const own=anchors.board(result.side)??anchors.hero(result.side),other=anchors.board(result.side==='ai'?'player':'ai')??anchors.hero(result.side==='ai'?'player':'ai');
 const origin=anchors.graveyard?.(result.side),destination=anchors.draw?.(result.side)??anchors.hero(result.side);
 if((!own&&!other)||!origin||!destination)return null;
 const at=own&&other?{x:(own.x+other.x)/2,y:(own.y+other.y)/2}:own??other!;
 return {cardId:ANIMAL_GRAVE,cinematic:'animalBarrow',kind:'ritual',motif:'vine',signature:'bloom',at,width:Math.max(320,anchors.board(result.side)?.width??0),scale:1.18,delay:0,seed:149,glow:'#1d6e42',accent:'#b1f6ae',core:'#dfffc4',barrowMark:{...result,origin,destination}};
}
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
const ease=(v:number)=>{const t=clamp(v);return t*t*(3-2*t);};
const tau=Math.PI*2;
function glow(ctx:CanvasRenderingContext2D,x:number,y:number,r:number,color:string,a:number){ctx.save();ctx.globalAlpha*=clamp(a);const g=ctx.createRadialGradient(x,y,0,x,y,Math.max(1,r));g.addColorStop(0,color);g.addColorStop(1,'#194f3600');ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,Math.max(1,r),0,tau);ctx.fill();ctx.restore();}
function rewardIcon(ctx:CanvasRenderingContext2D,reward:Reward,x:number,y:number,size:number,alpha:number,card:boolean){
 ctx.save();ctx.globalAlpha*=clamp(alpha);const isForest=reward===FOREST_WRATH,art=isForest?forest:beast,hue=isForest?'#a9fb7e':'#ffde8e';
 glow(ctx,x,y,size*.85,hue+'a8',.8);
 if(card){ctx.fillStyle='#143626';ctx.strokeStyle=hue;ctx.lineWidth=2.5;ctx.beginPath();ctx.roundRect(x-size*.37,y-size*.48,size*.74,size*.96,6);ctx.fill();ctx.stroke();}
 if(art?.complete&&art.naturalWidth){const d=size*(card ? .77 : 1);ctx.drawImage(art,x-d/2,y-d/2,d,d);}else{ctx.fillStyle=hue;ctx.beginPath();ctx.arc(x,y,size*.25,0,tau);ctx.fill();}
 ctx.restore();
}
const noise=(i:number)=>{const n=Math.sin(i*127.1+311.7)*43758.5453;return n-Math.floor(n);};
function curve(a:Point,b:Point,c:Point,t:number):Point{
 const u=1-t;return {x:u*u*a.x+2*u*t*b.x+t*t*c.x,y:u*u*a.y+2*u*t*b.y+t*t*c.y};
}
function spirit(ctx:CanvasRenderingContext2D,x:number,y:number,size:number,opacity:number,angle=0,hue='#c9ffd1'){
 ctx.save();ctx.globalAlpha*=clamp(opacity);glow(ctx,x,y,size*1.6,hue+'a0',.72);
 ctx.translate(x,y);ctx.rotate(angle);
 // A tapered spectral ember, with flowing wisps rather than a cartoon face.
 const shade=ctx.createRadialGradient(size*.24,-size*.08,0,size*.15,0,size*.98);shade.addColorStop(0,'#f3fff0');shade.addColorStop(.48,hue+'c0');shade.addColorStop(1,hue+'00');
 ctx.fillStyle=shade;ctx.beginPath();ctx.moveTo(size*.67,0);ctx.bezierCurveTo(size*.23,-size*.68,-size*.64,-size*.25,-size*1.08,-size*.26);
 ctx.bezierCurveTo(-size*.53,size*.08,-size*.53,size*.38,-size*1.08,size*.35);
 ctx.bezierCurveTo(-size*.28,size*.58,size*.42,size*.54,size*.67,0);ctx.fill();
 ctx.strokeStyle=hue+'a0';ctx.lineWidth=Math.max(.7,size*.055);
 for(let i=0;i<2;i++){const offset=(i-.5)*size*.35;ctx.beginPath();ctx.moveTo(size*.33,offset*.2);ctx.quadraticCurveTo(-size*.14,offset*2,-size*.94,offset);ctx.stroke();}
 ctx.restore();
}
/** Branches rise and curl around the ritual; their tips keep growing with every offering. */
function growingRoots(ctx:CanvasRenderingContext2D,gate:Point,r:number,th:number,elapsed:number,charge:number,fade:number,compact:boolean){
 const count=compact?6:10,progress=ease((elapsed-40)/600);
 for(let i=0;i<count;i++){
  const side=i%2?1:-1,k=Math.floor(i/2),seed=noise(i+87),spread=r*(.28+k*.15),segments=9;
  const life=clamp(progress*(.85+k*.04)+charge*.18),phase=elapsed*.003+k*1.73;
  const root=Array.from({length:segments+1},(_,j)=>{
   const t=j/segments,arc=Math.sin(t*Math.PI*.72);
   return {x:gate.x+side*(r*.08+spread*arc+Math.sin(phase+t*5)*r*.055*t*t),y:gate.y+th*.24-th*(.15+k*.021)*t-th*.23*arc};
  });
  const n=Math.max(1,Math.ceil(segments*life));ctx.save();ctx.globalAlpha=fade*(.45+charge*.32)*progress;
  ctx.lineCap='round';ctx.lineJoin='round';
  for(let pass=0;pass<2;pass++){ctx.strokeStyle=pass?'#a1e99a':'#102e21';ctx.lineWidth=pass?(compact?1.3:2.1):(compact?4:6);ctx.beginPath();ctx.moveTo(root[0]!.x,root[0]!.y);for(let j=1;j<=n;j++)ctx.lineTo(root[j]!.x,root[j]!.y);ctx.stroke();}
  for(let j=3;j<n;j+=3){const q=root[j]!,p=root[j-1]!,dx=q.x-p.x,dy=q.y-p.y;
   ctx.strokeStyle='#8ece8a';ctx.lineWidth=compact?1.1:1.6;ctx.beginPath();ctx.moveTo(q.x,q.y);ctx.quadraticCurveTo(q.x+side*r*.08,q.y-th*.06,q.x+dx*.6+side*r*.11,q.y+dy*.6-th*(.05+.06*seed));ctx.stroke();
  }
  const tip=root[n]!;glow(ctx,tip.x,tip.y,r*.045,'#cdffc697',.78);ctx.restore();
 }
}
/** The specific earned spell releases a distinct local flourish, not fictitious combat damage. */
function rewardBurst(ctx:CanvasRenderingContext2D,reward:Reward,x:number,y:number,size:number,q:number,fade:number,compact:boolean){
 if(q<=0||q>=1)return;
 const forestReward=reward===FOREST_WRATH,hue=forestReward?'#bafa8b':'#f6cf82';
 const alpha=Math.sin(q*Math.PI);ctx.save();ctx.globalAlpha=fade*alpha*.92;ctx.strokeStyle=hue;ctx.lineWidth=compact?1.6:2.5;
 if(forestReward){
  const count=compact?6:10;for(let i=0;i<count;i++){
   const a=i*tau/count+q*.8,rr=size*(.23+q*.65),dx=Math.cos(a),dy=Math.sin(a);
   ctx.beginPath();ctx.moveTo(x+dx*size*.15,y+dy*size*.15);ctx.quadraticCurveTo(x+dx*rr-dy*size*.19,y+dy*rr+dx*size*.19,x+dx*rr,y+dy*rr);ctx.stroke();
   glow(ctx,x+dx*rr,y+dy*rr,size*.07,'#efffa0b0',.75);
  }
 }else{
  for(let i=0;i<3;i++){const shift=(i-1)*size*.21,rr=size*(.32+.6*q);ctx.beginPath();ctx.moveTo(x-rr*.7+shift,y+rr*.46);ctx.quadraticCurveTo(x+shift*.7,y-rr*.65,x+rr*.57+shift,y-rr*.48);ctx.stroke();}
  for(let i=0;i<(compact?8:15);i++){const a=i*tau/15+q*1.5,rr=size*(.15+q*(.6+noise(i+34)*.5));glow(ctx,x+Math.cos(a)*rr,y+Math.sin(a)*rr,size*.045,'#ffe0a4a0',.78);}
 }
 ctx.restore();
}
/** Offering flies from the caster's graveyard into the barrow. Only the confirmed
 * 8/16/24 sacrifice produces the corresponding public reward(s) into the caster's hand. */
export function drawAnimalBarrow(ctx:CanvasRenderingContext2D,at:Point,width:number,mark:BarrowMark,elapsed:number,compact:boolean,reduced:boolean){
 warmAnimalBarrow();const duration=reduced?BARROW_REDUCED_MS:BARROW_MS;if(elapsed<0||elapsed>=duration)return;
 const w=ctx.canvas.clientWidth||ctx.canvas.width||960,h=ctx.canvas.clientHeight||ctx.canvas.height||540;
 const t=elapsed/duration,fade=ease(t/.08)*(1-ease((t-.89)/.11)),rise=reduced?1:ease(elapsed/500);
 const tw=Math.min(w*.96,h*1.12,Math.max(290,width*1.18)),th=tw*2/3;
 const x=Math.max(tw*.5,Math.min(w-tw*.5,at.x)),y=Math.max(th*.5,Math.min(h-th*.5,at.y)),bottom=y+th*.48,r=tw*.43;
 const bounded=(p:Point)=>({x:Math.max(12,Math.min(w-12,p.x)),y:Math.max(12,Math.min(h-12,p.y))});
 const from=bounded(mark.origin),goal=bounded(mark.destination),gate={x,y:y+th*.14};
 ctx.save();ctx.globalAlpha=fade;
 const shade=ctx.createRadialGradient(x,y,r*.12,x,y,Math.max(w,h)*.74);shade.addColorStop(0,'#4e946530');shade.addColorStop(.5,'#163b2a9e');shade.addColorStop(1,'#020b0bd0');ctx.fillStyle=shade;ctx.fillRect(0,0,w,h);
 const grok=drawGrokPrimary(ctx,'barrow',{x,y},Math.min(w*.98,tw*1.65),elapsed,duration,reduced,mark,1);
 if(!grok){
 glow(ctx,x,y,r*1.25,'#8bffac65',rise);
 for(let i=0;i<3;i++){const rad=r*(.55+i*.18)*rise;ctx.globalAlpha=fade*(.7-i*.16);ctx.strokeStyle=i===0?'#d8ffa8':'#79e2ae';ctx.lineWidth=compact?1.5:3;ctx.beginPath();ctx.ellipse(x,bottom-th*.06,Math.max(1,rad),Math.max(1,rad*.23),0,-t*tau+i*.6,-t*tau+i*.6+tau*.9);ctx.stroke();}
 ctx.globalAlpha=fade;
 if(!grok&&tomb?.complete&&tomb.naturalWidth){const scale=.65+.35*rise+(reduced?0:Math.sin(elapsed*.005)*.012*rise);const lift=reduced?0:Math.sin(elapsed*.0048)*th*.016*rise;ctx.drawImage(tomb,x-tw*scale/2,bottom-th*scale+th*.19*(1-rise)+lift,tw*scale,th*scale);}
 }
 let landed=0;const step=mark.count>16?34:mark.count>8?48:80;
 for(let i=0;i<mark.count;i++){
  const start=450+i*step,flight=670,size=Math.max(10,Math.min(compact?17:26,tw*.044));const group=Math.floor(i/8),hue=['#cafddd','#e3ffb4','#b6efef'][group]!;
  if(reduced){const row=Math.floor(i/8),col=i%8;spirit(ctx,x+(col-3.5)*size*.84,gate.y+row*size*.65,size*.54,1);continue;}
  if(elapsed<start)continue;
  const q=clamp((elapsed-start)/flight);if(q>=1){landed++;if(elapsed<start+flight+100)glow(ctx,gate.x,gate.y,size*2,'#baffc380',1-(elapsed-start-flight)/100);continue;}
  const f=ease(q),mid={x:(from.x+gate.x)/2+(i%5-2)*size*2+(group-1)*r*.2,y:Math.min(from.y,gate.y)-th*(.17+.08*group)};
  const path=(u:number)=>{const a=curve(from,mid,gate,clamp(u)),wave=Math.sin(u*Math.PI);return {x:a.x+Math.sin(i*1.4+u*tau*2)*size*.7*wave,y:a.y+Math.cos(i*.9+u*tau*2)*size*.55*wave};};
  const p=path(f),prev=path(f-.025),angle=Math.atan2(p.y-prev.y,p.x-prev.x),trail=compact?4:7;
  ctx.save();ctx.globalAlpha=fade*Math.sin(q*Math.PI)*.86;ctx.lineCap='round';
  for(let k=trail;k>0;k--){const a=path(f-k*.038),b=path(f-(k-1)*.038);ctx.strokeStyle=hue;ctx.lineWidth=(compact?1.6:2.8)*(1-k/(trail+2));ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();}
  ctx.restore();ctx.globalAlpha=fade;spirit(ctx,p.x,p.y,size*(.75+.30*Math.sin(q*Math.PI)),1,angle,hue);
 }
 const complete=reduced||landed===mark.count,charge=reduced?1:landed/mark.count;
 if(!reduced){
  growingRoots(ctx,gate,r,th,elapsed,charge,fade,compact);
  ctx.globalAlpha=fade;
  const rg=r*(.11+.26*charge);
  glow(ctx,gate.x,gate.y,Math.max(1,rg),'#c0ffc5c7',.3+.44*charge);
  for(let i=0;i<(compact?10:18);i++){const phase=(noise(i+19)+elapsed*.0008)%1,a=i*tau/18+elapsed*.0022,rr=rg*(.7+.5*phase);
   const px=gate.x+Math.cos(a)*rr,py=gate.y+Math.sin(a)*rr*.64-th*.18*phase;ctx.globalAlpha=fade*Math.sin(phase*Math.PI)*(.45+.5*charge);ctx.fillStyle=i%3?'#a4f1ad':'#ffe6a6';ctx.beginPath();ctx.ellipse(px,py,1.5+2*phase,1.1+phase,a,0,tau);ctx.fill();
  }
  if(complete){const phase=clamp((elapsed-1905)/640);ctx.globalAlpha=fade*Math.sin(phase*Math.PI);ctx.strokeStyle='#ceffd0';ctx.lineWidth=compact?2:3;ctx.beginPath();ctx.ellipse(gate.x,gate.y,r*(.12+.84*phase),r*(.06+.35*phase),0,0,tau);ctx.stroke();}
 }
 if(complete){ctx.globalAlpha=fade;const pulse=reduced?1:Math.max(0,1-Math.abs(elapsed-1960)/350);glow(ctx,gate.x,gate.y,r*.85,'#d1ffbce0',pulse);}
 ctx.globalAlpha=fade;
 const icon=Math.max(64,Math.min(compact?110:170,tw*.24)),n=mark.rewards.length;
 for(let i=0;i<n;i++){
  const reward=mark.rewards[i]!,spawn=2040+i*90,launch=2500+i*70,flight=540,sx=x+(i-(n-1)/2)*icon*1.5,sy=y-th*.06;
  if(reduced){rewardIcon(ctx,reward,sx,sy-th*.20,icon*.64,1,true);continue;}
  if(elapsed<spawn||!complete)continue;
  if(elapsed<launch){const q=ease((elapsed-spawn)/240),drift=Math.sin((elapsed-spawn)*.012+i)*icon*.035;
   const px=gate.x+(sx-gate.x)*q,py=gate.y+(sy-gate.y)*q-icon*.10*Math.sin(q*Math.PI)+drift;
   rewardBurst(ctx,reward,px,py,icon,clamp((elapsed-spawn)/380),fade,compact);
   ctx.globalAlpha=fade;rewardIcon(ctx,reward,px,py,icon*(.35+.65*q),q,false);continue;}
  const q=clamp((elapsed-launch)/flight);if(q>=1){if(elapsed<launch+flight+180)glow(ctx,goal.x,goal.y,icon*.5,'#d7ffaeb0',1-(elapsed-launch-flight)/180);continue;}
  const f=ease(q),mid={x:(sx+goal.x)/2+(i-(n-1)/2)*icon,y:(sy+goal.y)/2-th*.15};
  const startPoint={x:sx,y:sy},p=curve(startPoint,mid,goal,f),hue=reward===FOREST_WRATH?'#bcff89':'#ffe19d';
  ctx.save();ctx.globalAlpha=fade*Math.sin(q*Math.PI)*.8;ctx.strokeStyle=hue;ctx.lineWidth=compact?2:3;ctx.beginPath();
  for(let k=6;k>=0;k--){const prev=curve(startPoint,mid,goal,clamp(f-k*.045));if(k===6)ctx.moveTo(prev.x,prev.y);else ctx.lineTo(prev.x,prev.y);}
  ctx.stroke();ctx.restore();ctx.globalAlpha=fade;rewardIcon(ctx,reward,p.x,p.y,icon*(1-.60*f),1,true);
 }
 ctx.globalAlpha=fade;ctx.textAlign='center';ctx.textBaseline='middle';const font=Math.max(12,Math.min(compact?17:25,w*.032)),labelY=Math.min(h-62,bottom+2);
 ctx.font='800 '+font+'px system-ui,sans-serif';ctx.fillStyle='#e9ffcb';ctx.strokeStyle='#071a13';ctx.lineWidth=4;
 ctx.strokeText('BARROW OF THE BEASTS',x,labelY);ctx.fillText('BARROW OF THE BEASTS',x,labelY);
 ctx.font='800 '+Math.max(11,font*.67)+'px system-ui,sans-serif';
 const countLabel=(reduced?mark.count:landed)+'/'+mark.count+' CREATURES EXILED';ctx.strokeText(countLabel,x,labelY+font);ctx.fillText(countLabel,x,labelY+font);
 if(complete){const rewardLabel=mark.count===8?'FOREST FLOOR WRATH':mark.count===16?'WILD BEAST WRATH':'BOTH WRATH SPELLS';ctx.strokeText(rewardLabel+' → HAND',x,labelY+font*1.8);ctx.fillText(rewardLabel+' → HAND',x,labelY+font*1.8);}
 ctx.restore();
}
