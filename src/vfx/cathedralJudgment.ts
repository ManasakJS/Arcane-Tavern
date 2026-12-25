import {drawGrokPrimary} from './grokMotion';
import type {GameEvent} from '@/engine/events';
import type {GameState,PlayerId} from '@/engine/types';
import type {Point} from './types';
import type {SpellAnchors,SpellCue} from './spellShowcase';
import cathedralArt from './judgment-cathedral.webp';
import scalesArt from './judgment-scales.webp';
import spearArt from './judgment-spear.webp';
import leftGate from './judgment-gate-left.webp';
import rightGate from './judgment-gate-right.webp';
import roseArt from './judgment-rose.webp';

export const CATHEDRAL_JUDGMENT_ID='core-white-v2-157';
export const JUDGMENT_INTRO_MS=4000,JUDGMENT_REDUCED_MS=560;
type Damage=Extract<GameEvent,{type:'DAMAGE_DEALT'}>;
export type JudgmentLedger={side:PlayerId;damage:number;healed:number;net:number};
export type JudgmentMark={rows:(JudgmentLedger&{at:Point})[]};
export type JudgmentShot={flight:number;ordinal:number;amount:number;armor:number};
const other=(side:PlayerId):PlayerId=>side==='player'?'ai':'player';
export function judgmentLedger(s:GameState,side:PlayerId):JudgmentLedger[]{
 return [side,other(side)].map(side=>{const p=s.players[side],damage=p.coreWhiteCardDamage??0,healed=p.coreWhiteFriendlyHeal??0;return {side,damage,healed,net:Math.max(0,damage-healed)};});
}
export function isJudgmentHit(e:GameEvent):e is Damage{
 return e.type==='DAMAGE_DEALT'&&e.sourceCardId===CATHEDRAL_JUDGMENT_ID&&e.target.kind==='MINION'&&(e.amount>0||(e.armorAbsorbed??0)>0);
}
export const judgmentFlight=(count:number)=>Math.max(105,Math.min(390,Math.round(3600/Math.max(1,count))));
const base={cardId:CATHEDRAL_JUDGMENT_ID,kind:'ritual',motif:'light',signature:'surge',delay:0,scale:1,glow:'#fdc66e',accent:'#ffe4ac',core:'#fffdf3'} as const;
export function planCathedralJudgment(side:PlayerId,a:Pick<SpellAnchors,'board'|'hero'>,ledger:readonly JudgmentLedger[]):SpellCue|null{
 const own=a.board(side)??a.hero(side),foe=a.board(other(side))??a.hero(other(side));if(!own&&!foe)return null;
 const at=own&&foe?{x:(own.x+foe.x)/2,y:(own.y+foe.y)/2}:own??foe!;
 return {...base,cinematic:'cathedralJudgment',at,width:Math.max(a.board(side)?.width??0,a.board(other(side))?.width??0,280),seed:157,
  judgmentMark:{rows:ledger.flatMap(row=>{const at=a.board(row.side)??a.hero(row.side);return at?[{...row,at}]:[];})}};
}
// Called only as each authoritative damage packet is about to be displayed.
// Never pre-roll targets: death triggers and freshly summoned creatures may intervene.
export function planJudgmentShot(e:GameEvent,a:Point|null,origin:Point,count:number,ordinal:number):SpellCue|null{
 if(!isJudgmentHit(e)||!a)return null;
 return {...base,cinematic:'judgmentShot',kind:'bolt',at:a,from:origin,seed:ordinal,
  judgmentShot:{flight:judgmentFlight(count),ordinal,amount:e.amount,armor:e.armorAbsorbed??0}};
}
let cathedral:HTMLImageElement|undefined,scales:HTMLImageElement|undefined,spear:HTMLImageElement|undefined,gateL:HTMLImageElement|undefined,gateR:HTMLImageElement|undefined,rose:HTMLImageElement|undefined;
function load(url:string){if(typeof Image==='undefined')return;const i=new Image();i.decoding='async';i.src=url;return i;}
export function warmCathedralJudgment(){cathedral??=load(cathedralArt);scales??=load(scalesArt);spear??=load(spearArt);gateL??=load(leftGate);gateR??=load(rightGate);rose??=load(roseArt);}
const tau=Math.PI*2,clamp=(n:number)=>Math.max(0,Math.min(1,n)),ease=(n:number)=>{const t=clamp(n);return t*t*(3-2*t);};
function glow(c:CanvasRenderingContext2D,p:Point,r:number,col:string){const g=c.createRadialGradient(p.x,p.y,0,p.x,p.y,Math.max(1,r));g.addColorStop(0,col);g.addColorStop(1,'#ffe5a000');c.fillStyle=g;c.beginPath();c.arc(p.x,p.y,Math.max(1,r),0,tau);c.fill();}
function sprite(c:CanvasRenderingContext2D,img:HTMLImageElement|undefined,p:Point,h:number){if(!img?.complete||!img.naturalWidth)return;const w=h*img.naturalWidth/img.naturalHeight;c.drawImage(img,p.x-w/2,p.y-h/2,w,h);}
function text(c:CanvasRenderingContext2D,s:string,p:Point,z:number,col='#fff3bd'){c.font='bold '+z+'px system-ui,sans-serif';c.textAlign='center';c.textBaseline='middle';c.strokeStyle='#20172b';c.lineWidth=4;c.strokeText(s,p.x,p.y);c.fillStyle=col;c.fillText(s,p.x,p.y);}
function seal(c:CanvasRenderingContext2D,p:Point,r:number,t:number,compact:boolean){
 c.save();c.translate(p.x,p.y);c.scale(1,.40);c.rotate(t);
 for(let i=0;i<3;i++){c.strokeStyle=i===1?'#fffbe4':'#e3b55e';c.lineWidth=i===1?2.5:1.5;c.beginPath();c.arc(0,0,Math.max(1,r*(.7+i*.14)),i*.6,i*.6+tau);c.stroke();}
 for(let i=0;i<(compact?8:16);i++){c.rotate(tau/(compact?8:16));c.strokeStyle='#ffe9a9';c.lineWidth=1.6;c.beginPath();c.moveTo(r*.73,0);c.lineTo(r*.82,-7);c.lineTo(r*.91,0);c.lineTo(r*.82,7);c.closePath();c.stroke();}
 c.restore();
}
// A curved, tapered ribbon is filled from both edges, not a fat line with
// abrupt round caps. Its bright inner filament and soft outer sheath travel
// as one coherent spell. Both the beginning and the leading tip pinch to zero.
export function ribbon(c:CanvasRenderingContext2D,curve:(t:number)=>Point,q:number,tail:number,width:number,color:string,compact:boolean){
 const a=Math.max(0,q-tail),b=Math.min(1,q);if(b-a<.001)return;
 const steps=compact?18:34;
 for(const [mult,ink] of [[1.9,color+'22'],[1,color+'b0'],[.30,'#fffdf0ed']] as const){
  const left:Point[]=[],right:Point[]=[];
  for(let j=0;j<=steps;j++){const u=j/steps,t=a+(b-a)*u,p=curve(t),lo=curve(clamp(t-.003)),hi=curve(clamp(t+.003)),dx=hi.x-lo.x,dy=hi.y-lo.y,l=Math.max(.001,Math.hypot(dx,dy));
   const d=width*mult*Math.pow(Math.sin(Math.PI*u),.72)*(.36+.64*u);
   left.push({x:p.x-dy/l*d,y:p.y+dx/l*d});right.push({x:p.x+dy/l*d,y:p.y-dx/l*d});
  }
  c.fillStyle=ink;c.beginPath();c.moveTo(left[0].x,left[0].y);for(const p of left.slice(1))c.lineTo(p.x,p.y);for(const p of right.reverse())c.lineTo(p.x,p.y);c.closePath();c.fill();
 }
}
export function cubic(a:Point,b:Point,d:Point,e:Point,t:number):Point{
 const j=1-t;return {x:j*j*j*a.x+3*j*j*t*b.x+3*j*t*t*d.x+t*t*t*e.x,y:j*j*j*a.y+3*j*j*t*b.y+3*j*t*t*d.y+t*t*t*e.y};
}
function glassWheel(c:CanvasRenderingContext2D,p:Point,r:number,phase:number,alpha:number){
 c.save();c.globalAlpha*=alpha;c.translate(p.x,p.y);c.rotate(phase);sprite(c,rose,{x:0,y:0},r*2);c.restore();
}
function door(c:CanvasRenderingContext2D,img:HTMLImageElement|undefined,p:Point,h:number,opening:number,side:number){
 c.save();c.translate(p.x,p.y);c.transform(Math.max(.19,Math.cos(opening*1.18)),side*opening*.085,0,1,0,0);sprite(c,img,{x:0,y:0},h);c.restore();
}
export function drawCathedralJudgment(c:CanvasRenderingContext2D,at:Point,width:number,mark:JudgmentMark,ms:number,compact:boolean,reduced:boolean){
 const life=reduced?JUDGMENT_REDUCED_MS:JUDGMENT_INTRO_MS;if(ms<0||ms>=life)return;warmCathedralJudgment();
 const w=c.canvas.clientWidth||c.canvas.width||960,h=c.canvas.clientHeight||c.canvas.height||540;
 const t=ms/life,alpha=ease(t/.07)*(1-ease((t-.90)/.10)),r=Math.max(70,Math.min(width*.52,w*.46,h*.43)),p={x:at.x,y:at.y};
 const build=reduced?1:ease(t/.22),open=reduced?1:ease((t-.18)/.25),weigh=reduced?1:ease((t-.42)/.23),release=reduced?1:ease((t-.74)/.15);
 const floor={x:p.x,y:p.y+r*.60},center={x:p.x,y:p.y-r*.06};
 c.save();c.globalAlpha=alpha;
 const bg=c.createRadialGradient(p.x,p.y,r*.04,p.x,p.y,Math.max(w,h)*.8);
 bg.addColorStop(0,'#335e8e99');bg.addColorStop(.37,'#192845c7');bg.addColorStop(1,'#050712f7');c.fillStyle=bg;c.fillRect(0,0,w,h);
 const grok=drawGrokPrimary(c,'purge',p,Math.min(w*.98,r*3.4),ms,life,reduced,mark);
 if(!grok){
 // A three-dimensional doorway advances toward the board, surrounded by a rotating,
 // independently animated stained-glass wheel and architectural silhouette.
 for(let i=0;i<11;i++){const ang=i*tau/11+ms*.00032,q=reduced?.7:(t*1.9+i*.21)%1,rr=r*(.45+q*1.72);
  c.save();c.translate(center.x,center.y);c.rotate(ang);c.globalAlpha=alpha*build*(.13+.27*Math.sin(q*Math.PI));const g=c.createLinearGradient(0,rr,0,rr+r*.64);g.addColorStop(0,'#e8c77900');g.addColorStop(.44,i%3?'#f8d57b':'#92d4ff');g.addColorStop(1,'#fffbe600');c.fillStyle=g;c.beginPath();c.moveTo(0,rr);c.quadraticCurveTo(r*.11,rr+r*.38,0,rr+r*.82);c.quadraticCurveTo(-r*.11,rr+r*.38,0,rr);c.fill();c.restore();
 }
 glow(c,center,r*1.44,'#c6d7ff48');
 c.save();c.globalAlpha=alpha*.52*build;
 const ch=Math.min(h*.9,r*1.96),cp={x:p.x,y:p.y-r*.13};
 sprite(c,cathedral,cp,ch);c.restore();
 c.globalAlpha=alpha*build;seal(c,floor,r*1.26*build,ms*.0015,compact);
 const wheelRadius=r*(.30+.41*open)*build;
 if(open>0){glow(c,center,r*(.62+.38*open),'#fff4b28f');glassWheel(c,center,wheelRadius,reduced?0:ms*.00075,open*.93);}
 const doorHeight=r*1.62*build,doorY=p.y+r*.03+(1-build)*r*.60,dx=r*(.34+.67*open);
 c.globalAlpha=alpha*build;
 door(c,gateL,{x:p.x-dx,y:doorY},doorHeight,open,-1);door(c,gateR,{x:p.x+dx,y:doorY},doorHeight,open,1);
 // The opened gate throws two luminous, sweeping ribbons across the field.
 for(let i=0;i<2;i++){const sign=i===0?-1:1;const curve=(q:number)=>cubic(center,{x:p.x+sign*r*.65,y:p.y-r*.80},{x:p.x+sign*r*1.5,y:p.y+r*.85},{x:p.x+sign*r*1.64,y:p.y+r*.28},q);
  c.globalAlpha=alpha*open*.68;ribbon(c,curve,reduced?1:clamp(open*1.2),.88,r*.034,i?'#79c8ff':'#ffd179',compact);
 }
 }
 // Net balance is read from real public game counters. Energy from each board
 // half curls inward toward its corresponding pan before judgment is released.
 const a=mark.rows[0]?.net??0,b=mark.rows[1]?.net??0,tilt=(b-a)/Math.max(1,a+b)*.22;
 const scaleP={x:p.x,y:p.y+r*.15+(1-weigh)*r*.32};
 if(!grok&&weigh>0){c.globalAlpha=alpha*weigh;glow(c,scaleP,r*.75,'#fff0b2ba');c.save();c.translate(scaleP.x,scaleP.y);
  c.rotate(reduced?tilt:tilt*weigh+Math.sin(ms*.014)*.15*(1-weigh));sprite(c,scales,{x:0,y:0},r*1.30);c.restore();}
 for(let i=0;i<mark.rows.length;i++){const row=mark.rows[i],sign=i===0?-1:1,pan={x:scaleP.x+sign*r*.31,y:scaleP.y+r*.19};
  const sideT=reduced?1:clamp((t-.34)/.39);
  if(row.damage>0&&sideT>0&&sideT<1){for(let strand=0;strand<(compact?2:3);strand++){
   const curve=(q:number)=>cubic({x:row.at.x+sign*r*.29,y:row.at.y},{x:row.at.x+sign*r*(1.02+strand*.19),y:row.at.y+(pan.y-row.at.y)*.2},{x:pan.x-sign*r*.64,y:pan.y+(strand-1)*r*.6},pan,q);
   const progress=clamp(sideT*1.25-strand*.09);c.globalAlpha=alpha*(1-release)*.92;
   ribbon(c,curve,progress,.54,r*.023,i?'#84cfff':'#f9bb65',compact);if(progress>0&&progress<1)glow(c,curve(progress),r*.08,'#fff4dba4');
  }}
  if(weigh>0){c.globalAlpha=alpha*weigh;glow(c,pan,r*.12+(row.net>0?r*.08:0),row.net>0?'#ffd987be':'#91c7f199');}
  const y=Math.min(h-30,Math.max(28,row.at.y+(row.at.y<p.y?-r*.16:r*.16))),x=Math.min(w-78,Math.max(78,row.at.x));
  c.globalAlpha=alpha*weigh;text(c,(row.side==='player'?'YOU':'OPPONENT')+'  •  '+row.damage+' − '+row.healed+' = '+row.net,{x,y},compact?14:19);
 }
 if(!reduced)for(let i=0;i<(compact?28:72);i++){const q=(i*.137+t*1.6)%1,ang=i*2.399+ms*.0012,rr=r*(.46+1.02*q),x=p.x+Math.cos(ang)*rr,y=floor.y+Math.sin(ang)*rr*.34-q*r*1.58;
  c.globalAlpha=alpha*open*Math.sin(q*Math.PI);c.fillStyle=i%3?'#f7cb74':'#92d9ff';c.beginPath();c.ellipse(x,y,2+q*4,1.2,ang,0,tau);c.fill();}
 // The altar condenses to a single luminous origin rather than firing
 // unverified targets during the introductory stage.
 if(release>0){c.globalAlpha=alpha*release;glow(c,center,r*(.6+.3*release),'#fff8e6ad');glassWheel(c,center,r*(.50-.22*release),-ms*.0015,.8);}
 c.globalAlpha=alpha;text(c,'PURGING SINS',{x:p.x,y:Math.max(23,p.y-r*1.02)},compact?19:29,'#fff2c2');
 c.restore();
}
export function drawJudgmentShot(c:CanvasRenderingContext2D,from:Point,to:Point,shot:JudgmentShot,ms:number,compact:boolean,reduced:boolean){
 const flight=shot.flight,life=flight+360;if(ms<0||ms>=life)return;warmCathedralJudgment();
 const t=reduced?1:clamp(ms/flight),q=Math.pow(t,1.42),age=Math.max(0,ms-flight),arc=Math.min(100,Math.hypot(to.x-from.x,to.y-from.y)*.31+28);
 const sign=shot.ordinal%2?1:-1;
 const track=(t:number)=>cubic(from,{x:from.x+sign*arc*.65,y:from.y-arc},{x:to.x-sign*arc*.32,y:to.y-arc*.32},to,t);
 c.save();
 if(t<1){
  c.globalAlpha=.85;glow(c,from,compact?38:68,'#a6d8ff82');glassWheel(c,from,compact?20:32,ms*.004,.85);
  const pos=track(q),prior=track(Math.max(0,q-.022));c.globalAlpha=1;
  ribbon(c,track,q,.74,compact?9:16,'#ffc969',compact);
  const sideCurve=(t:number)=>{const p=track(t),osc=Math.sin(t*Math.PI)*Math.sin(t*8+shot.ordinal)*18;return {x:p.x+osc,y:p.y-osc*.6};};ribbon(c,sideCurve,q,.6,compact?3:6,'#8bcdff',compact);
  glow(c,pos,compact?38:62,'#fff6cadf');c.translate(pos.x,pos.y);c.rotate(Math.atan2(pos.y-prior.y,pos.x-prior.x)-Math.PI/2);
  sprite(c,spear,{x:0,y:-(compact?35:59)},compact?78:130);
 }else{const f=clamp(age/360),r=compact?42:68;c.globalAlpha=1-f;glow(c,to,r*(1+f),'#fff7bedb');
  if(f<.4){c.globalAlpha=(1-f/.4)*.86;ribbon(c,track,1,.40,compact?8:14,'#ffcc80',compact);}
  c.globalAlpha=1-f;seal(c,to,r*(.45+f),shot.ordinal*.4+ms*.003,compact);
  if(!reduced)for(let i=0;i<(compact?11:26);i++){const a=i*2.399+shot.ordinal,rr=r*(.20+f*1.23),x=to.x+Math.cos(a)*rr,y=to.y+Math.sin(a)*rr*.65-f*r*.4;
    c.fillStyle=i%3?'#fff0ac':'#9fdaff';c.beginPath();c.moveTo(x,y);c.lineTo(x+Math.cos(a+.3)*12*(1-f),y+Math.sin(a+.3)*10*(1-f));c.lineTo(x+Math.cos(a)*28*(1-f),y+Math.sin(a)*23*(1-f));c.closePath();c.fill();}
 }
 c.restore();
}
