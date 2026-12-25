import {drawGrokPrimary,warmGrokMotion} from './grokMotion';
import flapUrl from './tofu-flap-atlas.webp';
import type {GameEvent} from '@/engine/events';
import type {GameState,PlayerId} from '@/engine/types';
import type {Point} from './types';
import type {SpellAnchors,SpellCue} from './spellShowcase';
import {ribbon,cubic} from './cathedralJudgment';
import portalUrl from './tofu-portal.webp';
import oneUrl from './tofu-step-one.webp';
import twoUrl from './tofu-step-two.webp';
import threeUrl from './tofu-step-three.webp';
export const TOFU_FAREWELL_ID='dec13-eden-017';
export const FAREWELL_MS=4200,FAREWELL_REDUCED_MS=660;
export type FarewellResult={side:PlayerId;count:number;maxGain:number;heal:number;boardSlots:number[];banned:boolean};
type Spirit={at:Point;count:number;publicBoard:boolean};
export type FarewellMark={heal:number;count:number;maxGain:number;banned:boolean;hero:Point|null;spirits:Spirit[]};
/** Compare public permanent-exile counter to actual max-HP reset. These can
 * differ when a creature is protected from exile. Never inspect hidden card IDs. */
export function farewellResult(before:GameState,after:GameState,side:PlayerId,instanceId:string,events:readonly GameEvent[]):FarewellResult|null{
 const i=events.findIndex(e=>e.type==='SPELL_CAST'&&e.cardId===TOFU_FAREWELL_ID&&e.instanceId===instanceId&&e.playerId===side);
 if(i<0)return null;
 let priorMax=before.players[side].hero.maxHp, count=0,heal=0;
 for(const e of events.slice(0,i))if(e.type==='HERO_HP_RESET'&&e.playerId===side)priorMax=e.maxHp;
 const slots:number[]=[];
 for(const e of events.slice(i+1)){
  if(e.type==='SPELL_CAST'||e.type==='ABILITY_ACTIVATED'||e.type==='TURN_STARTED')break;
  if(e.type==='HERO_HP_RESET'&&e.playerId===side)count=Math.max(count,e.maxHp-priorMax);
  if(e.type==='HEALING_DONE'&&e.sourceCardId===TOFU_FAREWELL_ID&&e.sourcePlayerId===side&&e.target.kind==='HERO'&&e.target.playerId===side)heal+=e.amount;
  if(e.type==='CREATURE_LEFT_BOARD'&&e.ownerId===side&&e.destination==='EXILE'){
   const m=before.players[side].board.find(m=>m?.instanceId===e.instanceId);
   if(m&&!slots.includes(m.slotIndex))slots.push(m.slotIndex);
  }
 }
 const maxGain=Math.max(0,count),actual=Math.min(maxGain,Math.max(slots.length,(after.permanentExileCount??0)-(before.permanentExileCount??0)));
 return {side,count:actual,maxGain,heal,boardSlots:slots.slice(0,actual),banned:Boolean(after.players[side].edenTofuBanned)};
}
export function planTofuFarewell(result:FarewellResult,a:Pick<SpellAnchors,'board'|'hero'|'slot'>):SpellCue|null{
 const own=a.board(result.side)??a.hero(result.side),foe=a.board(result.side==='player'?'ai':'player');if(!own)return null;
 const at=foe?{x:(own.x+foe.x)/2,y:(own.y+foe.y)/2}:own;
 const width=Math.max(a.board(result.side)?.width??300,280);
 const spirits:Spirit[]=result.boardSlots.flatMap(slot=>{const at=a.slot?.(result.side,slot);return at?[{at,count:1,publicBoard:true}]:[];});
 const others=Math.max(0,result.count-spirits.length),groups=Math.min(others,Math.max(1,11-spirits.length));
 for(let i=0;i<groups;i++)spirits.push({at:{x:own.x-width*.24+(i%4)*width*.085,y:own.y+Math.floor(i/4)*16},count:Math.floor(others/groups)+(i<others%groups?1:0),publicBoard:false});
 return {cardId:TOFU_FAREWELL_ID,cinematic:'tofuFarewell',kind:'ritual',motif:'light',signature:'rift',at,width,delay:0,seed:17,glow:'#ffc96f',accent:'#a4dbff',core:'#fff6d5',scale:1.2,
 farewellMark:{count:result.count,maxGain:result.maxGain,heal:result.heal,banned:result.banned,hero:a.hero(result.side),spirits}};
}
let flap:HTMLImageElement|undefined,portal:HTMLImageElement|undefined,poses:(HTMLImageElement|undefined)[]=[];
const load=(src:string)=>{if(typeof Image==='undefined')return;const i=new Image();i.decoding='async';i.src=src;return i;};
export function warmTofuFarewell(){warmGrokMotion('tofu-dynamic-portal');flap??=load(flapUrl);portal??=load(portalUrl);if(!poses.length)poses=[load(oneUrl),load(twoUrl),load(threeUrl)];}
const tau=Math.PI*2,clamp=(v:number)=>Math.max(0,Math.min(1,v)),ease=(v:number)=>{const f=clamp(v);return f*f*(3-2*f);};
function aura(c:CanvasRenderingContext2D,p:Point,r:number,color:string){const g=c.createRadialGradient(p.x,p.y,0,p.x,p.y,Math.max(1,r));g.addColorStop(0,color);g.addColorStop(1,'#fff5ce00');c.fillStyle=g;c.beginPath();c.arc(p.x,p.y,Math.max(1,r),0,tau);c.fill();}
function label(c:CanvasRenderingContext2D,s:string,p:Point,z:number,color='#fff2b4'){c.font='bold '+z+'px system-ui,sans-serif';c.textBaseline='middle';c.textAlign='center';c.lineWidth=4;c.strokeStyle='#171e36';c.fillStyle=color;c.strokeText(s,p.x,p.y);c.fillText(s,p.x,p.y);}
function ring(c:CanvasRenderingContext2D,p:Point,r:number,rot:number,flat:boolean,compact:boolean){c.save();c.translate(p.x,p.y);if(flat)c.scale(1,.35);c.rotate(rot);
 for(let i=0;i<3;i++){c.strokeStyle=i%2?'#c8eaff':'#ffe0a0';c.lineWidth=i%2?2.3:1.45;c.beginPath();c.arc(0,0,Math.max(1,r*(.76+i*.12)),i*.7,i*.7+tau*.96);c.stroke();}
 for(let i=0;i<(compact?8:16);i++){c.rotate(tau/(compact?8:16));c.fillStyle=i%2?'#f8cf85':'#bcf3e6';c.beginPath();c.moveTo(r*.79,0);c.quadraticCurveTo(r*.94,-9,r,0);c.quadraticCurveTo(r*.94,9,r*.79,0);c.fill();}c.restore();}
function sprite(c:CanvasRenderingContext2D,img:HTMLImageElement|undefined,p:Point,h:number){if(!img?.complete||!img.naturalWidth)return;const w=h*img.naturalWidth/img.naturalHeight;c.drawImage(img,p.x-w/2,p.y-h/2,w,h);}
// Three separately generated stepping/waving poses, plus a continuing gait in
// overlapping lower-body bands. The head/crown is never stretched or chopped.
function walk(c:CanvasRenderingContext2D,p:Point,h:number,phase:number,face:number,reduced:boolean,compact:boolean){
 if(!reduced&&flap?.complete&&flap.naturalWidth>=192*8){
  const tick=(Math.floor(phase*2)%14+14)%14,frame=tick<=7?tick:14-tick;
  c.save();c.translate(p.x,p.y);c.scale(face,1);c.drawImage(flap,frame*192,0,192,192,-h/2,-h/2,h,h);c.restore();return;
 }
 const cycle=Math.floor(phase/Math.PI*2)%4,idx=reduced?1:[0,1,2,1][(cycle+4)%4],img=poses[idx]??poses[1];
 if(!img?.complete||!img.naturalWidth)return;
 c.save();c.translate(p.x,p.y);c.scale(face,1);c.translate(0,reduced?0:-Math.abs(Math.sin(phase))*h*.055);
 const sw=img.naturalWidth,sh=img.naturalHeight,w=h*sw/sh,n=reduced?1:compact?6:10;
 for(let i=0;i<n;i++){const f=i/n,sy=Math.floor(f*sh),sH=Math.min(sh-sy,Math.ceil(sh/n)+2),leg=Math.max(0,(f-.53)/.47),dx=reduced?0:Math.sin(phase+f*9)*h*.035*leg;
 c.drawImage(img,0,sy,sw,sH,-w/2+dx,-h/2+f*h,w,h*sH/sh+1);}
 c.restore();
}
function petals(c:CanvasRenderingContext2D,p:Point,r:number,t:number,count:number,compact:boolean){for(let i=0;i<Math.min(count,compact?18:42);i++){const u=(i*.173+t*.38)%1,a=i*2.399+t*2,rr=r*(.32+u*.92);c.save();c.translate(p.x+Math.cos(a)*rr,p.y+Math.sin(a)*rr*.36-u*r*.7);c.rotate(a+u*3);c.globalAlpha*=Math.sin(u*Math.PI);c.fillStyle=i%3?'#fff1cf':'#a8e4ff';c.beginPath();c.moveTo(-4,0);c.quadraticCurveTo(1,-7,6,0);c.quadraticCurveTo(1,7,-4,0);c.fill();c.restore();}}
export function drawTofuFarewell(c:CanvasRenderingContext2D,at:Point,width:number,mark:FarewellMark,elapsed:number,compact:boolean,reduced:boolean){
 const life=reduced?FAREWELL_REDUCED_MS:FAREWELL_MS;if(elapsed<0||elapsed>=life)return;warmTofuFarewell();
 const w=c.canvas.clientWidth||c.canvas.width||960,h=c.canvas.clientHeight||c.canvas.height||540,
 t=elapsed/life,fade=ease(t/.08)*(1-ease((t-.93)/.07)),r=Math.max(70,Math.min(w*.43,h*.42,width*.44));
 const p={x:at.x+r*.23,y:at.y-r*.10},build=reduced?1:ease(t/.25),open=reduced?1:ease((t-.12)/.25),end=reduced?1:ease((t-.73)/.10);
 const floor={x:p.x,y:p.y+r*.55};
 c.save();c.globalAlpha=fade;const bg=c.createRadialGradient(p.x,p.y,r*.04,p.x,p.y,Math.max(w,h)*.88);
 bg.addColorStop(0,'#eee2aa59');bg.addColorStop(.36,'#176a7f90');bg.addColorStop(1,'#09172bdf');c.fillStyle=bg;c.fillRect(0,0,w,h);
 const archH=Math.max(70,Math.min(r*1.70,floor.y-43));
 const grok=drawGrokPrimary(c,'tofu-dynamic-portal',{x:p.x,y:floor.y-archH/2},archH*1.85,elapsed,life,reduced,mark);
 if(!grok){
 c.globalAlpha=fade*build;ring(c,floor,r*1.08,elapsed*.00102,true,compact);
 // Open the gate in depth: concentric aperture expands from a point, petals
 // tumble into the vortex, and the generated arch builds upward from the floor.
 if(open>0){aura(c,p,r*.84*open,'#f9efb5ca');circlePortal(c,p,r*.53*open,elapsed,reduced,compact);}
 c.save();c.beginPath();c.rect(0,floor.y-archH*build,w,archH*build+4);c.clip();
 sprite(c,portal,{x:p.x,y:floor.y-archH/2},archH);c.restore();
 petals(c,p,r*1.22,t*2.3,44,compact);
 }
 // The count comes only from real exile rewards. Public board spirits start
 // from their real slots; other spirits are anonymous, never show hidden zones.
 let arrived=0;
 for(let i=0;i<mark.spirits.length;i++){
  const spirit=mark.spirits[i],start=.24+i*Math.min(.036,.21/Math.max(1,mark.spirits.length-1)),q=reduced?1:clamp((t-start)/.30);if(q<=0)continue;
  const f=ease(q),curve=(u:number)=>cubic(spirit.at,{x:spirit.at.x-r*.20,y:spirit.at.y-r*.54},{x:p.x-r*.86+(i%3)*r*.13,y:p.y+r*.72},p,u);
  const pos=curve(f),prev=curve(Math.max(0,f-.035)),size=Math.max(42,r*(.46-.13*f))*Math.min(1,(1-f)*7);
  if(q<1){c.globalAlpha=fade;
   ribbon(c,curve,f,.42,r*.023,i%2?'#f7d186':'#a6e2ff',compact);aura(c,pos,Math.max(9,size*.38),'#fff2be75');
   for(let j=0;j<spirit.count;j++){const offset=(j-(spirit.count-1)/2)*Math.min(size*.30, r*.7/Math.max(1,spirit.count));walk(c,{x:pos.x+offset,y:pos.y+Math.sin(j*2.4)*size*.13},size,elapsed*.018+i*1.8+j*.64,pos.x>=prev.x?1:-1,reduced,compact);}
   if(spirit.count>1)label(c,'×'+spirit.count,{x:pos.x,y:pos.y-size*.52},compact?12:15);
  }else{arrived+=spirit.count;const age=clamp((t-start-.30)/.16);c.globalAlpha=fade*(1-age);aura(c,p,r*(.12+age*.38),'#fff6bbbf');petals(c,p,r*.37,age,15,compact);}
 }
 c.globalAlpha=fade;
 const tallyPos={x:p.x,y:Math.min(h-38,p.y+r*.67)};label(c,arrived+' / '+mark.count+' TOFU EXILED',tallyPos,compact?13:19);
 // The portal releases one coherent stream to the owning hero after the
 // actual sacrifices, with a public max-HP gain and separate actual heal.
 if((mark.maxGain>0||mark.heal>0)&&mark.hero&&end>0){const hero=mark.hero,curve=(q:number)=>cubic(p,{x:p.x+r*.78,y:p.y-r*.45},{x:hero.x-r*.27,y:hero.y-r*.44},hero,q);
  c.globalAlpha=fade;ribbon(c,curve,end,.78,r*.043,'#ffd994',compact);
  if(end<1)aura(c,curve(end),r*.14,'#fff8dccb');else{aura(c,hero,r*.32,'#edffcda9');ring(c,hero,r*.27,elapsed*.003,true,compact);label(c,'+'+mark.maxGain+' MAX HP',{x:hero.x,y:Math.max(20,hero.y-52)},compact?14:19,'#fff1b5');if(mark.heal)label(c,'+'+mark.heal+' HP',{x:hero.x,y:Math.max(39,hero.y-30)},compact?14:19,'#ddffce');}
 }
 c.globalAlpha=fade;label(c,'FAREWELL, TOFU',{x:at.x,y:Math.max(24,at.y-r*.95)},compact?18:29);
 if(mark.banned&&t>.83)label(c,'TOFU SEALED FOR THIS GAME',{x:at.x,y:Math.min(h-17,at.y+r*.94)},compact?11:15,'#c7e7ff');
 c.restore();
}
function circlePortal(c:CanvasRenderingContext2D,p:Point,r:number,ms:number,reduced:boolean,compact:boolean){
 c.save();c.translate(p.x,p.y);c.rotate(reduced?0:ms*.0014);const g=c.createRadialGradient(0,0,0,0,0,Math.max(1,r));g.addColorStop(0,'#ffffec');g.addColorStop(.22,'#ecfbff');g.addColorStop(.65,'#7abfd296');g.addColorStop(1,'#edce8440');c.fillStyle=g;c.beginPath();c.arc(0,0,Math.max(1,r),0,tau);c.fill();
 ring(c,{x:0,y:0},r*.96,reduced?0:-ms*.0022,false,compact);
 for(let i=0;i<6;i++){const a=i*tau/6;const curve=(t:number)=>({x:Math.cos(a+t*1.7)*r*t,y:Math.sin(a+t*1.7)*r*t});ribbon(c,curve,1,.89,r*.045,i%2?'#a8e6ff':'#ffe5a0',compact);}
 c.restore();
}
