import {drawGrokPrimary} from './grokMotion';
import {HEDGEHOG_HAVEN,KING_HEDGEHOG} from '@/engine/greenV2';
import {getEffectiveCreatureStats} from '@/engine/positioning';
import type {GameState,PlayerId} from '@/engine/types';
import type {GameEvent} from '@/engine/events';
import type {SpellAnchors,SpellCue} from './spellShowcase';
import type {Point} from './types';
import kingArt from './haven-king.webp';
import throneArt from './haven-throne.webp';
import quillArt from './haven-quill.webp';
import projectileArt from './haven-projectile.webp';
export const HEDGEHOG_HAVEN_ID=HEDGEHOG_HAVEN;
export const HAVEN_MS=3740,HAVEN_REDUCED_MS=720,HAVEN_LACERATION_MS=720;
type Penalty={slot:number;amount:number;stacks:number};
export type HavenResult={side:PlayerId;king:{from:number;to:number;swap:boolean}|null;penalties:Penalty[]};
export type HavenMark={king:{from:Point;to:Point;swap:boolean}|null;penalties:{at:Point;amount:number;stacks:number}[]};
let king:HTMLImageElement|undefined,throne:HTMLImageElement|undefined,quill:HTMLImageElement|undefined,projectile:HTMLImageElement|undefined;
const other=(side:PlayerId):PlayerId=>side==='player'?'ai':'player';
export function warmHedgehogHaven(){
 if(typeof Image==='undefined'||king)return;
 const load=(src:string)=>{const im=new Image();im.decoding='async';im.src=src;return im;};
 king=load(kingArt);throne=load(throneArt);quill=load(quillArt);projectile=load(projectileArt);
}
// Read public board movement and actual stat differences, never invent a king or target.
export function havenResult(before:GameState,after:GameState,side:PlayerId,instanceId:string,events:readonly GameEvent[]):HavenResult|null{
 if(!events.some(e=>e.type==='SPELL_CAST'&&e.cardId===HEDGEHOG_HAVEN&&e.playerId===side&&e.instanceId===instanceId)||after.players[side].hedgehogHavenThroughTurn!==after.turnNumber)return null;
 const old=before.players[side].board.find(m=>m?.cardId===KING_HEDGEHOG&&!m.diveState&&m.health>0);
 const current=old&&after.players[side].board.find(m=>m?.instanceId===old.instanceId&&!m.diveState&&m.health>0);
 const king=old&&current?{from:old.slotIndex,to:current.slotIndex,swap:old.slotIndex!==current.slotIndex&&!!before.players[side].board[current.slotIndex]&&after.players[side].board[old.slotIndex]?.instanceId===before.players[side].board[current.slotIndex]?.instanceId}:null;
 const without={...after,players:{...after.players,[side]:{...after.players[side],hedgehogHavenThroughTurn:undefined}}};
 const penalties=after.players[other(side)].board.flatMap(m=>{
  if(!m||m.health<=0||m.diveState?.level==='ABYSSAL'||m.statuses.bleeding<=0)return [];
  return [{slot:m.slotIndex,stacks:m.statuses.bleeding,amount:Math.max(0,getEffectiveCreatureStats(without,m).attack-getEffectiveCreatureStats(after,m).attack)}];
 });
 return {side,king,penalties};
}
export function havenLacerations(before:GameState,events:readonly GameEvent[]):Set<string>{
 const active=new Set<PlayerId>((['player','ai'] as const).filter(s=>before.players[s].hedgehogHavenThroughTurn===before.turnNumber)),result=new Set<string>();
 for(const e of events){
  if(e.type==='TURN_STARTED')active.clear();
  if(e.type==='SPELL_CAST'&&e.cardId===HEDGEHOG_HAVEN)active.add(e.playerId);
  if(e.type==='STATUS_EVOLVED'&&e.toStatus==='laceration'&&e.target.kind==='MINION'&&active.has(other(e.playerId)))result.add(e.id);
 }
 return result;
}
export function planHedgehogHaven(result:HavenResult,a:Pick<SpellAnchors,'board'|'hero'|'slot'>):SpellCue|null{
 const own=a.board(result.side)??a.hero(result.side),foe=a.board(other(result.side))??a.hero(other(result.side));if(!own&&!foe)return null;
 const at=own&&foe?{x:(own.x+foe.x)/2,y:(own.y+foe.y)/2}:own??foe!;
 const from=result.king&&a.slot?.(result.side,result.king.from),to=result.king&&a.slot?.(result.side,result.king.to);
 const k=from&&to&&result.king?{from,to,swap:result.king.swap}:null;
 const penalties=result.penalties.flatMap(p=>{const at=a.slot?.(other(result.side),p.slot);return at?[{at,amount:p.amount,stacks:p.stacks}]:[];});
 return {cardId:HEDGEHOG_HAVEN,cinematic:'hedgehogHaven',kind:'ritual',motif:'vine',signature:'bloom',at,width:Math.max(300,a.board(result.side)?.width??0),scale:1.15,delay:0,seed:150,glow:'#2e8945',accent:'#baff92',core:'#ffde9d',havenMark:{king:k,penalties}};
}
const clamp=(v:number)=>Math.max(0,Math.min(1,v)),ease=(v:number)=>{const t=clamp(v);return t*t*(3-2*t);},tau=Math.PI*2;
function halo(ctx:CanvasRenderingContext2D,x:number,y:number,r:number,c:string,a:number){ctx.save();ctx.globalAlpha*=clamp(a);const g=ctx.createRadialGradient(x,y,0,x,y,Math.max(1,r));g.addColorStop(0,c);g.addColorStop(1,'#18391e00');ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,Math.max(1,r),0,tau);ctx.fill();ctx.restore();}
function label(ctx:CanvasRenderingContext2D,text:string,x:number,y:number,size:number,c='#ecffd1'){ctx.font='800 '+size+'px system-ui,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineWidth=4;ctx.strokeStyle='#102016';ctx.fillStyle=c;ctx.strokeText(text,x,y);ctx.fillText(text,x,y);}
// Branches extend out of the floor, with individual leaf buds and travelling energy.
function growThorns(ctx:CanvasRenderingContext2D,x:number,y:number,r:number,h:number,ms:number,compact:boolean,alpha:number){
 const count=compact?8:14;
 for(let i=0;i<count;i++){
  const direction=i%2?1:-1,spread=(i+2)/count,phase=ease((ms-i*20)/650);if(phase<=0)continue;
  const ox=x+direction*r*.08,oy=y,ex=x+direction*r*(.48+spread*.55)*phase,ey=y-h*(.25+spread*.47)*phase;
  const mx=ox+direction*r*.52*phase,my=y-h*.11*phase;
  ctx.save();ctx.globalAlpha=alpha*(.6+.4*Math.sin(i*2+ms*.006)**2);ctx.lineCap='round';
  for(const [color,stroke] of [['#41351e',compact?7:11],['#79bd46',compact?2:3],['#ffdb7a',1]] as const){ctx.strokeStyle=color;ctx.lineWidth=stroke;ctx.beginPath();ctx.moveTo(ox,oy);ctx.quadraticCurveTo(mx,my,ex,ey);ctx.stroke();}
  for(let k=1;k<=4;k++){const q=k/5,px=(1-q)**2*ox+2*(1-q)*q*mx+q*q*ex,py=(1-q)**2*oy+2*(1-q)*q*my+q*q*ey;
   ctx.fillStyle=k%2?'#a2df62':'#d9b764';ctx.beginPath();ctx.moveTo(px,py);ctx.lineTo(px-direction*(6+q*15)*phase,py-(14+q*8)*phase);ctx.lineTo(px+direction*5,py-3);ctx.fill();
   if(!compact&&k%2===0){const pulse=(ms*.0016+k*.20+i*.13)%1;halo(ctx,px,py,12,'#c4ff8c99',Math.sin(pulse*Math.PI));}
  }
  ctx.restore();
 }
}
// Flexible horizontal strips: feet stay grounded while fur/quills bristle and sway.
function animatedKing(ctx:CanvasRenderingContext2D,x:number,y:number,size:number,ratio:number,ms:number,reduced:boolean){
 if(!king?.complete||!king.naturalWidth)return;
 const H=size*ratio;
 if(reduced){ctx.drawImage(king,x-size/2,y-H/2,size,H);return;}
 ctx.save();ctx.translate(x,y);ctx.rotate(Math.sin(ms*.004)*.025);
 const strips=10,sw=king.naturalWidth,sh=king.naturalHeight;
 for(let i=strips-1;i>=0;i--){const q=i/strips,sy=Math.floor(sh*q),sourceH=Math.min(sh-sy,Math.ceil(sh/strips)+2),weight=1-q;
  const dx=Math.sin(ms*.009+i*.28)*size*.014*weight,dy=Math.sin(ms*.006+i*.15)*H*.018*weight;
  ctx.drawImage(king,0,sy,sw,sourceH,-size/2+dx,-H/2+H*q+dy,size,H*sourceH/sh+1);
 }
 ctx.restore();
}
function quillShot(ctx:CanvasRenderingContext2D,from:Point,target:Point,q:number,len:number,compact:boolean){
 const dx=target.x-from.x,dy=target.y-from.y,arc=Math.min(105,Math.hypot(dx,dy)*.38),curve=(v:number)=>({x:from.x+dx*v,y:from.y+dy*v-Math.sin(v*Math.PI)*arc});
 const p=curve(q),prev=curve(Math.max(0,q-.035)),angle=Math.atan2(p.y-prev.y,p.x-prev.x);
 // Curved travel streak with a hot tip, plus the independently generated barbed quill.
 ctx.save();ctx.lineCap='round';const start=curve(Math.max(0,q-.25));
 for(const [color,w] of [['#477a32',compact?5:9],['#b7f06b',compact?2.6:4.6],['#fff4b2',1.4]] as const){ctx.strokeStyle=color;ctx.lineWidth=w;ctx.beginPath();ctx.moveTo(start.x,start.y);for(let i=1;i<=6;i++){const z=curve(Math.max(0,q-.25)+Math.min(.25,q)*i/6);ctx.lineTo(z.x,z.y);}ctx.stroke();}
 halo(ctx,p.x,p.y,len*.32,'#e9ff9ac0',1);ctx.translate(p.x,p.y);ctx.rotate(angle);
 if(projectile?.complete&&projectile.naturalWidth)ctx.drawImage(projectile,-len*.82,-len*.33,len,len*.66);
 else {ctx.fillStyle='#ffe6a3';ctx.beginPath();ctx.moveTo(len*.12,0);ctx.lineTo(-len*.65,-3);ctx.lineTo(-len*.65,3);ctx.fill();}
 ctx.restore();
}
function impactSpikes(ctx:CanvasRenderingContext2D,p:Point,age:number,size:number,compact:boolean){
 const f=clamp(age/450);if(f>=1)return;ctx.save();ctx.globalAlpha*=1-f;ctx.strokeStyle='#e9e47f';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(p.x,p.y,size*(.25+f),size*(.17+f*.46),0,0,tau);ctx.stroke();
 for(let i=0;i<(compact?8:16);i++){const a=i*tau/(compact?8:16),r=size*(.14+.6*f),px=p.x+Math.cos(a)*r,py=p.y+Math.sin(a)*r;ctx.strokeStyle=i%3?'#a9f56b':'#ffb2a5';ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(px,py);ctx.lineTo(px+Math.cos(a)*size*.23*(1-f),py+Math.sin(a)*size*.23*(1-f));ctx.stroke();}ctx.restore();
}
export function drawHedgehogHaven(ctx:CanvasRenderingContext2D,at:Point,width:number,mark:HavenMark,elapsed:number,compact:boolean,reduced:boolean){
 warmHedgehogHaven();const duration=reduced?HAVEN_REDUCED_MS:HAVEN_MS;if(elapsed<0||elapsed>=duration)return;
 const w=ctx.canvas.clientWidth||ctx.canvas.width||960,h=ctx.canvas.clientHeight||ctx.canvas.height||540,t=elapsed/duration,fade=ease(t/.09)*(1-ease((t-.88)/.12)),rise=reduced?1:ease(elapsed/520);
 const tw=Math.min(w*.95,h*1.12,Math.max(290,width*1.2)),th=tw*2/3,x=Math.max(tw*.5,Math.min(w-tw*.5,at.x)),y=Math.max(th*.5,Math.min(h-th*.5,at.y)),bottom=y+th*.48,r=tw*.43;
 ctx.save();ctx.globalAlpha=fade;const shade=ctx.createRadialGradient(x,y,r*.10,x,y,Math.max(w,h)*.76);shade.addColorStop(0,'#568f4038');shade.addColorStop(.62,'#213c2689');shade.addColorStop(1,'#07160eb8');ctx.fillStyle=shade;ctx.fillRect(0,0,w,h);
 const grok=drawGrokPrimary(ctx,'hedgehog',{x,y},Math.min(w*.98,r*3.4),elapsed,duration,reduced,mark,1);
 if(!grok){
 halo(ctx,x,y,r*1.5,'#aaf37875',rise);
 for(let i=0;i<3;i++){let rad=r*(.65+i*.15)*rise;ctx.globalAlpha=fade*(.8-i*.17);ctx.strokeStyle=i===0?'#ffe5a3':'#91e78a';ctx.lineWidth=compact?1.5:3;ctx.beginPath();ctx.ellipse(x,bottom-th*.10,Math.max(1,rad),Math.max(1,rad*.24),0,t*tau+i*.4,t*tau+i*.4+tau*.88);ctx.stroke();}
 ctx.globalAlpha=fade;
 if(!reduced)growThorns(ctx,x,bottom-th*.05,r,th*.95,elapsed,compact,fade);
 ctx.globalAlpha=fade;if(!grok&&throne?.complete&&throne.naturalWidth){const s=.60+.40*rise,bob=reduced?0:Math.sin(elapsed*.004)*2.5;ctx.drawImage(throne,x-tw*s/2,bottom-th*s+th*.18*(1-rise)+bob,tw*s,th*s);}
 if(!reduced){for(let i=0;i<(compact?18:34);i++){const p=(i*.137+t*1.9)%1,a=i*2.399+t*3,rr=r*(.3+.7*p);ctx.globalAlpha=fade*Math.sin(p*Math.PI)*.85;ctx.fillStyle=i%3?'#b6f57a':'#ffe2a3';ctx.beginPath();ctx.ellipse(x+Math.cos(a)*rr,bottom-p*th,1.8+p*2.5,1.3,a,0,tau);ctx.fill();}}
 }
 if(mark.king){const a=mark.king.from,b=mark.king.to,moves=a.x!==b.x||a.y!==b.y,entry=reduced?1:ease((elapsed-320)/580),exit=reduced?0:ease((elapsed-2260)/960),big=Math.min(tw*.76,h*.69),ratio=king?.naturalWidth&&king.naturalHeight?king.naturalHeight/king.naturalWidth:.68;
  const size=big*(.45+.55*entry)*(1-exit)+Math.min(120,tw*.24)*exit,kx=(a.x+(x-a.x)*entry)*(1-exit)+b.x*exit,ky=(a.y+(y+th*.14-a.y)*entry)*(1-exit)+b.y*exit;
  if(entry>0&&exit<.99){ctx.globalAlpha=fade*entry;halo(ctx,kx,ky,size*.72,'#e9ffad89',1);animatedKing(ctx,kx,ky,size,ratio,elapsed,reduced);}
  if(moves){ctx.globalAlpha=fade*.8;ctx.strokeStyle='#ffedab';ctx.lineWidth=compact?2:3;ctx.setLineDash([7,6]);ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.quadraticCurveTo((a.x+b.x)/2,Math.min(a.y,b.y)-th*.12,b.x,b.y);ctx.stroke();if(mark.king.swap){ctx.strokeStyle='#96f3b1';ctx.beginPath();ctx.moveTo(b.x,b.y);ctx.quadraticCurveTo((a.x+b.x)/2,Math.max(a.y,b.y)+th*.13,a.x,a.y);ctx.stroke();}ctx.setLineDash([]);}
 }
 for(let i=0;i<mark.penalties.length;i++){const m=mark.penalties[i]!,p=m.at,start=1120+i*105,q=reduced?1:clamp((elapsed-start)/640);if(q<=0)continue;const f=ease(q);
  if(q<1){ctx.globalAlpha=fade*Math.min(1,f*4+.15);quillShot(ctx,{x,y:y-th*.14},p,q,Math.max(75,Math.min(compact?100:164,tw*.26)),compact);}
  else{ctx.globalAlpha=fade;const s=Math.max(32,Math.min(compact?53:77,tw*.12));if(!reduced)impactSpikes(ctx,p,elapsed-start-640,s*1.7,compact);halo(ctx,p.x,p.y,s*.85,'#ec676ba3',.85);if(quill?.complete&&quill.naturalWidth)ctx.drawImage(quill,p.x-s/2,p.y-s/2,s,s);label(ctx,m.amount?'-'+m.amount+' ATK':'BLEED ×'+m.stacks,p.x,Math.max(12,p.y-s*.6),Math.max(11,compact?13:17),'#ffc8a6');}
 }
 ctx.globalAlpha=fade;const font=Math.max(12,Math.min(compact?17:24,w*.029)),ly=Math.min(h-45,bottom+4);label(ctx,"KING HEDGEHOG'S HAVEN",x,ly,font);
 const status=mark.king?(mark.king.from.x===mark.king.to.x&&mark.king.from.y===mark.king.to.y?'KING HOLDS POSITION':mark.king.swap?'KING SWAPS TO CENTER':'KING MOVES TO CENTER'):'AURA ACTIVE · NO KING';
 label(ctx,status+' · THIS TURN',x,ly+font,Math.max(10,font*.61));ctx.restore();
}
export function drawHavenLaceration(ctx:CanvasRenderingContext2D,at:Point,elapsed:number,reduced:boolean){
 warmHedgehogHaven();const t=elapsed/HAVEN_LACERATION_MS;if(t<0||t>=1)return;ctx.save();ctx.globalAlpha=Math.sin(t*Math.PI);const s=reduced?45:40+50*ease(t/.35);if(!reduced)impactSpikes(ctx,at,elapsed,s*1.5,false);halo(ctx,at.x,at.y,s*.86,'#ff776b9c',.8);if(quill?.complete&&quill.naturalWidth)ctx.drawImage(quill,at.x-s/2,at.y-s/2,s,s);label(ctx,'LACERATION · -6 ATK',at.x,Math.max(14,at.y-s*.65),reduced?12:15,'#ffdbba');ctx.restore();
}
