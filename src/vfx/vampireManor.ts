import {drawGrokPrimary} from './grokMotion';
import type {GameEvent} from '@/engine/events';
import type {PlayerId} from '@/engine/types';
import type {Point} from './types';
import type {SpellAnchors,SpellCue} from './spellShowcase';
import {ribbon,cubic} from './cathedralJudgment';
import castle from './vampire-manor-castle.webp';
import butler from './vampire-manor-butler.webp';
import maid from './vampire-manor-maid.webp';
import crest from './vampire-manor-crest.webp';

export const VAMPIRE_MANOR_ID='dec12-black-051';
export const MANOR_ENTER_MS=4040,MANOR_ABILITY_MS=4200,MANOR_REDUCED_MS=680;
type Entry=Extract<GameEvent,{type:'FIELD_PLAYED'}>;
type Result=Extract<GameEvent,{type:'VAMPIRE_MANOR_RESOLVED'}>;
export type ManorMark={mode:'enter'|Result['choice'];field:Point;hero:Point|null;hand:Point|null;slots:Point[];hpPaid:number;rewardCount:number};
type Anchors=Pick<SpellAnchors,'board'|'hero'|'field'|'slot'|'draw'>;
const urls=[castle,butler,maid,crest];let art:HTMLImageElement[]|undefined;
export function warmVampireManor(){if(typeof Image==='undefined'||art)return;art=urls.map(src=>{const i=new Image();i.decoding='async';i.src=src;return i;});}
function plan(side:PlayerId,id:string,a:Anchors,mode:ManorMark['mode'],hpPaid:number,slots:number[],rewardCount:number):SpellCue|null{
 const own=a.board(side)??a.hero(side),other=a.board(side==='player'?'ai':'player'),field=a.field?.(id)??own;if(!field)return null;
 const at=own&&other?{x:(own.x+other.x)/2,y:(own.y+other.y)/2}:own??field;
 return {cardId:VAMPIRE_MANOR_ID,cinematic:'vampireManor',kind:'ritual',motif:'shadow',signature:'invoke',at,width:Math.max(280,a.board(side)?.width??0),scale:1.3,delay:0,seed:51,glow:'#dc244b',accent:'#e1a677',core:'#ffe3ce',
 manorMark:{mode,field,hero:a.hero(side),hand:a.draw?.(side)??null,slots:slots.flatMap(i=>{const p=a.slot?.(side,i);return p?[p]:[]}),hpPaid,rewardCount}};
}
export const planManorEntry=(e:Entry,a:Anchors)=>e.cardId===VAMPIRE_MANOR_ID?plan(e.playerId,e.instanceId,a,'enter',0,[],0):null;
export const planManorResult=(e:Result,a:Anchors)=>plan(e.playerId,e.instanceId,a,e.choice,e.hpPaid,e.summonSlots,e.rewardCount);
export function manorDuration(mode:ManorMark['mode'],reduced:boolean){return reduced?MANOR_REDUCED_MS:mode==='enter'?MANOR_ENTER_MS:MANOR_ABILITY_MS;}
const tau=Math.PI*2,clamp=(v:number)=>Math.max(0,Math.min(1,v)),ease=(v:number)=>{const t=clamp(v);return t*t*(3-2*t);};
function glow(c:CanvasRenderingContext2D,p:Point,r:number,color:string){const g=c.createRadialGradient(p.x,p.y,0,p.x,p.y,Math.max(1,r));g.addColorStop(0,color);g.addColorStop(1,'#21081200');c.fillStyle=g;c.beginPath();c.arc(p.x,p.y,Math.max(1,r),0,tau);c.fill();}
function label(c:CanvasRenderingContext2D,s:string,p:Point,z:number,col='#ffe7d9'){c.font='900 '+z+'px system-ui,sans-serif';c.textAlign='center';c.textBaseline='middle';c.strokeStyle='#2d0c17';c.lineWidth=4;c.fillStyle=col;c.strokeText(s,p.x,p.y);c.fillText(s,p.x,p.y);}
function sprite(c:CanvasRenderingContext2D,n:number,p:Point,h:number,angle=0,face=1){const a=art?.[n];if(!a?.complete||!a.naturalWidth)return;const w=h*a.naturalWidth/a.naturalHeight;c.save();c.translate(p.x,p.y);c.rotate(angle);c.scale(face,1);c.drawImage(a,-w/2,-h/2,w,h);c.restore();}
function livingSeal(c:CanvasRenderingContext2D,p:Point,h:number,ms:number,opening:number,reduced:boolean){
 const a=art?.[3];if(!a?.complete||!a.naturalWidth)return;
 const sw=a.naturalWidth,sh=a.naturalHeight,w=h*sw/sh,mid=sw/2,span=sw*.26;
 c.save();c.translate(p.x,p.y);c.rotate(reduced?0:Math.sin(ms*.004)*.058);
 // Each metallic bat wing opens from its own hinge; center ruby and ornament stay intact.
 for(const sign of [-1,1]){
  const sx=sign<0?0:mid+span/2,part=mid-span/2,ww=w*part/sw;
  const open=reduced?1:Math.max(.26,opening*(.84+.16*Math.sin(ms*.009+sign*.2)));
  c.save();c.translate(sign*w*.13,0);c.rotate(sign*(1-open)*.46);c.scale(open,1);
  c.drawImage(a,sx,0,part,sh,sign<0?-ww:0,-h/2,ww,h);c.restore();
 }
 c.drawImage(a,mid-span/2,0,span,sh,-w*span/sw/2,-h/2,w*span/sw,h);
 glow(c,{x:0,y:-h*.02},h*.31,'#ff30576e');c.restore();
}
function roseWind(c:CanvasRenderingContext2D,p:Point,r:number,ms:number,compact:boolean,alpha:number){
 const n=compact?18:42;
 for(let i=0;i<n;i++){const q=(i*.163+ms*.00082)%1,a=i*2.399+ms*.0017+q*3.8,rr=r*(.27+.75*q),x=p.x+Math.cos(a)*rr,y=p.y+Math.sin(a)*rr*.48-r*q*.65;
  c.save();c.translate(x,y);c.rotate(a+Math.sin(ms*.01+i));c.globalAlpha=alpha*Math.sin(q*Math.PI);c.fillStyle=i%4?'#ce294e':'#efc18e';c.beginPath();c.moveTo(0,-4-q*3);c.quadraticCurveTo(5+q*2,-1,0,5+q*3);c.quadraticCurveTo(-3-q*2,0,0,-4-q*3);c.fill();c.restore();}
}
function bloodRing(c:CanvasRenderingContext2D,p:Point,r:number,ms:number,compact:boolean){
 for(let i=0;i<(compact?3:5);i++){const phase=ms*.004+i*tau/(compact?3:5);const curve=(u:number)=>{const a=phase+u*5.4,rr=r*(1-u*.58);return{x:p.x+Math.cos(a)*rr,y:p.y+Math.sin(a)*rr*.39-r*u*.26}};ribbon(c,curve,1,.95,Math.max(1,r*.025),i%2?'#ed9a77':'#cf1b53',compact);}
}
function journey(c:CanvasRenderingContext2D,a:Point,b:Point,q:number,ms:number,r:number,compact:boolean,i:number,col='#eb315b'){
 const bend=r*(i%2?-.40:.40),base=(u:number)=>cubic(a,{x:a.x+bend,y:a.y-r*.47},{x:b.x-bend*.65,y:b.y-r*.58},b,u);
 const curve=(u:number)=>{const p=base(u),amp=Math.sin(Math.PI*u)*r*.052;return{x:p.x+Math.sin(u*9+ms*.009+i)*amp,y:p.y+Math.cos(u*11-ms*.009+i)*amp*.69};};
 ribbon(c,curve,q,.56,Math.max(3,r*.043),col,compact);
 for(const sign of [-1,1]){const twist=(u:number)=>{const p=curve(u),a=Math.sin(Math.PI*u)*r*.043;return{x:p.x+Math.cos(u*20-ms*.013)*a*sign,y:p.y+Math.sin(u*20-ms*.013)*a*sign};};ribbon(c,twist,q,.49,Math.max(1,r*.012),'#ffd2a6',compact);}
 return curve(q);
}
// Tailcoat, sleeves and skirt react to the gait in independent overlapping bands.
// The head remains intact and the feet counter-swing instead of sliding one flat image.
function attendant(c:CanvasRenderingContext2D,n:number,p:Point,h:number,ms:number,phase:number,face:number,reduced:boolean){
 const a=art?.[n];if(!a?.complete||!a.naturalWidth)return;
 const sw=a.naturalWidth,sh=a.naturalHeight,w=h*sw/sh,bands=reduced?1:14,step=reduced?0:Math.sin(ms*.018+phase);
 c.save();c.translate(p.x,p.y-(reduced?0:Math.abs(Math.cos(ms*.018+phase))*h*.034));c.scale(face,1);c.rotate(step*.025);
 for(let j=0;j<bands;j++){
  const q=j/bands,sy=Math.floor(sh*q),sH=Math.min(sh-sy,Math.ceil(sh/bands)+2),cloth=Math.max(0,(q-.29)/.71);
  const dx=reduced?0:Math.sin(ms*.013+q*11+phase)*w*.105*cloth,dy=reduced?0:Math.cos(ms*.017+q*8+phase)*h*.017*cloth;
  if(!reduced&&q>.70&&n===1){for(let k=0;k<2;k++){const x=k*sw/2,ww=Math.min(sw-x,Math.ceil(sw/2)+2),swing=Math.sin(ms*.018+phase+k*Math.PI)*w*.065*cloth;c.drawImage(a,x,sy,ww,sH,-w/2+w*k/2+dx+swing,-h/2+h*q+dy,w*ww/sw,h*sH/sh+1);}}
  else c.drawImage(a,0,sy,sw,sH,-w/2+dx,-h/2+h*q+dy,w,h*sH/sh+1);
 }
 c.restore();
}
function cardBack(c:CanvasRenderingContext2D,p:Point,h:number,angle:number){c.save();c.translate(p.x,p.y);c.rotate(angle);const w=h*.65;const g=c.createLinearGradient(-w/2,0,w/2,0);g.addColorStop(0,'#2b0f1d');g.addColorStop(.5,'#a63b4f');g.addColorStop(1,'#270c20');c.fillStyle=g;c.strokeStyle='#f9c399';c.lineWidth=2;c.beginPath();c.roundRect(-w/2,-h/2,w,h,4);c.fill();c.stroke();sprite(c,3,{x:0,y:0},h*.55);c.restore();}
export function drawVampireManor(c:CanvasRenderingContext2D,at:Point,width:number,m:ManorMark,ms:number,compact:boolean,reduced:boolean){
 const life=manorDuration(m.mode,reduced);if(ms<0||ms>=life)return;warmVampireManor();
 const w=c.canvas.clientWidth||c.canvas.width||960,h=c.canvas.clientHeight||c.canvas.height||540,t=ms/life,fade=ease(t/.055)*(1-ease((t-.87)/.13));
 const r=Math.min(w*.39,h*.41,Math.max(110,width*.34)),p={x:Math.max(r*.65,Math.min(w-r*.65,at.x)),y:Math.max(r*.78,Math.min(h-r*.75,at.y))};
 const rise=reduced?1:ease(ms/680),floor={x:p.x,y:p.y+r*.54};c.save();c.globalAlpha=fade;
 const bg=c.createRadialGradient(p.x,p.y,r*.05,p.x,p.y,Math.max(w,h)*.77);bg.addColorStop(0,'#81172b45');bg.addColorStop(.44,'#41101da4');bg.addColorStop(1,'#10060fcf');c.fillStyle=bg;c.fillRect(0,0,w,h);
 const grok=drawGrokPrimary(c,'manor',p,Math.min(w*.98,r*3.4),ms,life,reduced,m,1);
 glow(c,p,r*1.55,'#b9205094');bloodRing(c,floor,r*.93*rise,ms,compact);roseWind(c,floor,r,ms,compact,fade*.85);
 c.globalAlpha=fade*rise;
 if(m.mode==='enter'){
  // Moon rises behind the mansion, scarlet mist flows through its gothic entry; the sigil ascends from the doorway.
  const moon={x:p.x-r*.57,y:p.y-r*.50-r*.12*rise};glow(c,moon,r*.52,'#eed8d6a2');
  c.fillStyle='#e3d5d2b8';c.beginPath();c.arc(moon.x,moon.y,r*.25,0,tau);c.fill();
  const base={x:p.x,y:p.y+r*.15*(1-rise)};
  if(!grok)sprite(c,0,base,r*1.66);
  if(!reduced)glow(c,{x:base.x,y:base.y-r*.27},r*.30,'#fb305644');
  const entry={x:p.x,y:p.y+r*.25},open=ease((ms-600)/650),riseSeal=reduced?1:ease((ms-1340)/950),sealAt={x:entry.x,y:entry.y-r*.72*riseSeal};
  glow(c,entry,r*.49*open,'#f83c53c8');
  if(!reduced){bloodRing(c,entry,r*.55*open,ms*1.16,compact);for(let i=0;i<3;i++){const curve=(u:number)=>({x:entry.x+Math.sin(u*8+ms*.008+i)*r*.28*Math.sin(Math.PI*u),y:entry.y-r*.67*u});ribbon(c,curve,ease((ms-820)/860),.9,r*.022,'#ef4568',compact);}}
  c.globalAlpha=fade*riseSeal;if(!grok)livingSeal(c,sealAt,r*.70,ms,riseSeal,reduced);
  if(!reduced&&ms>2380){const q=ease((ms-2380)/950);journey(c,sealAt,m.field,q,ms,r,compact,0);}
  c.globalAlpha=fade;label(c,'VAMPIRE MANOR',{x:p.x,y:Math.max(19,p.y-r*.82)},Math.min(26,Math.max(15,w*.036)));label(c,'FIELD AWAKENED',{x:p.x,y:Math.max(43,p.y-r*.82+24)},compact?11:14);
 }else{
  const chosen=m.mode==='valerian'?1:2,ink=m.mode==='valerian'?'#e1324d':'#d14790',sigil={x:p.x,y:p.y-r*.13+Math.sin(ms*.006)*r*.035};
  const open=reduced?1:ease((ms-380)/870),burst=ease((ms-1720)/720),sealSize=r*(.65+.24*open-.18*burst);
  if(m.hero&&m.hpPaid>0&&!reduced&&ms<1300){const q=ease((ms-120)/910);if(q>0)journey(c,m.hero,sigil,q,ms,r,compact,0,'#df1940');}
  c.globalAlpha=fade*rise;glow(c,sigil,r*.78,'#ff3457a0');bloodRing(c,sigil,r*.75,ms*1.25,compact);
  if(!grok)livingSeal(c,sigil,sealSize,ms,open,reduced);
  for(let i=0;i<m.slots.length;i++){
   const b=m.slots[i]!,launch=1440+i*210,q=reduced?1:clamp((ms-launch)/1350);if(q<=0)continue;c.globalAlpha=fade;
   const size=Math.min(r*.83,Math.max(70,width/7*1.42));
   if(q<1){const v=ease(q),pos=journey(c,sigil,b,v,ms,r,compact,i,ink);attendant(c,chosen,pos,size*(.65+.22*v),ms,i*2.1,b.x>=sigil.x?1:-1,reduced);}
   else{const age=reduced?150:ms-launch-1350,dissolve=ease(age/900);c.globalAlpha=fade*(1-dissolve);glow(c,b,r*.36,'#eb3a739c');bloodRing(c,b,r*.32,ms,compact);attendant(c,chosen,{x:b.x,y:b.y-size*.23},size*.88,ms,i*2.1,b.x>=sigil.x?1:-1,reduced);}
  }
  if(m.rewardCount>0){
   const dest=m.hand??m.field,q=reduced?1:ease((ms-2050)/1150);if(q>0){c.globalAlpha=fade;const pos=journey(c,sigil,dest,q,ms,r,compact,2,'#eab47a');if(q<1)cardBack(c,pos,r*.34,Math.sin(ms*.008)*.34);else glow(c,dest,r*.27,'#ffbd9bac');label(c,'+'+m.rewardCount+' CARD',{x:dest.x,y:Math.max(17,dest.y-r*.26)},compact?11:15);}
  }
  c.globalAlpha=fade;
  if(m.hero&&m.hpPaid>0)label(c,'−'+m.hpPaid+' HP',{x:m.hero.x,y:Math.max(16,Math.min(h-18,m.hero.y-30))},compact?13:18,'#ff9da6');
  label(c,m.mode==='valerian'?'VALERIAN · EVEN':'EVANGELINE · ODD',{x:p.x,y:Math.max(19,p.y-r*.82)},Math.min(25,Math.max(14,w*.033)));
  label(c,m.slots.length+' SERVANT'+(m.slots.length===1?'':'S')+' SUMMONED · '+m.rewardCount+' CARD',{x:p.x,y:Math.max(44,p.y-r*.82+25)},compact?10:14);
 }
 c.restore();
}
