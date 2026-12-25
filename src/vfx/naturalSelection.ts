import {drawGrokPrimary} from './grokMotion';
import {findCardDef} from '@/engine/cardRegistry';
import type {GameState,PlayerId} from '@/engine/types';
import type {GameEvent} from '@/engine/events';
import type {Point} from './types';
import type {SpellCue,SpellAnchors} from './spellShowcase';
import treeArt from './natural-selection-tree.webp';
import seedArt from './natural-selection-seed.webp';

export const NATURAL_SELECTION_ID='gbr-v2-green-151';
export const NATURAL_SELECTION_MS=2880;
export const NATURAL_SELECTION_REDUCED_MS=660;
type Tier='COMMON'|'RARE'|'EPIC'|'HIDDEN';
export type NaturalSelectionResult={tiers:Tier[];enhanced:boolean};
export type NaturalSelectionMark=NaturalSelectionResult&{destination:Point};
let tree:HTMLImageElement|undefined,seed:HTMLImageElement|undefined;
export function warmNaturalSelection(){
 if(typeof Image==='undefined'||tree)return;
 tree=new Image();tree.decoding='async';tree.src=treeArt;
 seed=new Image();seed.decoding='async';seed.src=seedArt;
}
/** The spell grants cards directly to hand. Inspect only our own actual new instances;
 * for the opponent, read only public hand counts, never their hidden card IDs/rarities. */
export function selectionResults(before:GameState,after:GameState,side:PlayerId,instanceId:string,events:readonly GameEvent[]):NaturalSelectionResult{
 const casts=events.filter(e=>e.type==='SPELL_CAST'&&e.cardId===NATURAL_SELECTION_ID&&e.playerId===side);
 const cast=casts.find(e=>e.type==='SPELL_CAST'&&e.instanceId===instanceId);
 if(!cast)return {tiers:[],enhanced:false};
 const old=before.players[side].hand;
 const played=events.filter(e=>e.type==='CARD_PLAYED'&&e.playerId===side).length;
 const delta=Math.max(0,Math.min(10,after.players[side].hand.length-old.length+played));
 if(side==='ai'||casts.length!==1)return {tiers:Array<Tier>(delta).fill('HIDDEN'),enhanced:false};
 const existing=new Set(old.map(c=>c.instanceId));
 const tiers:Tier[]=after.players.player.hand.flatMap(c=>{
  if(existing.has(c.instanceId)||!c.createdToken)return [];
  const d=findCardDef(c.cardId);
  return d?.type==='CREATURE'&&d.colors.length===1&&d.colors[0]==='GREEN'&&(d.rarity==='COMMON'||d.rarity==='RARE'||d.rarity==='EPIC')?[d.rarity]:[];
 }).slice(0,10);
 return {tiers,enhanced:(old.find(c=>c.instanceId===instanceId)?.infection??0)>=20};
}
export function planNaturalSelection(side:PlayerId,anchors:Pick<SpellAnchors,'board'|'hero'|'draw'>,result:NaturalSelectionResult):SpellCue[]{
 const own=anchors.board(side)??anchors.hero(side),other=anchors.board(side==='player'?'ai':'player')??anchors.hero(side==='player'?'ai':'player');
 if(!own&&!other)return [];
 const at=own&&other?{x:(own.x+other.x)/2,y:(own.y+other.y)/2}:own??other!;
 const width=Math.max(320,anchors.board(side)?.width??0,anchors.board(side==='player'?'ai':'player')?.width??0);
 const goal=anchors.draw?.(side)??anchors.hero(side)??own??at;
 return [{cardId:NATURAL_SELECTION_ID,cinematic:'naturalSelection',kind:'ritual',motif:'vine',signature:'bloom',at,width,scale:1.18,delay:0,seed:151,glow:'#308726',accent:'#b7f972',core:'#f5ffbd',naturalSelection:{...result,destination:goal}}];
}
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
const smooth=(v:number)=>{const t=clamp(v);return t*t*(3-2*t);};
const tau=Math.PI*2;
const hues:Record<Tier,string>={COMMON:'#c9f2a4',RARE:'#50c7ff',EPIC:'#dba0ff',HIDDEN:'#e8db91'};
const rng=(k:number)=>{const n=Math.sin(k*127.1+311.7)*43758.5453;return n-Math.floor(n);};
function radial(ctx:CanvasRenderingContext2D,x:number,y:number,r:number,inner:string,outer:string,alpha:number){
 ctx.save();ctx.globalAlpha*=clamp(alpha);const g=ctx.createRadialGradient(x,y,0,x,y,Math.max(1,r));g.addColorStop(0,inner);g.addColorStop(1,outer);ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,Math.max(1,r),0,tau);ctx.fill();ctx.restore();
}
/** Tapered, moving spline strokes give the growth real changing geometry, not just image scaling. */
function strand(ctx:CanvasRenderingContext2D,a:Point,b:Point,c:Point,progress:number,width:number,color:string,alpha:number,from=0){
 if(progress<=from)return;
 const sample=(t:number)=>({x:(1-t)*(1-t)*a.x+2*t*(1-t)*b.x+t*t*c.x,y:(1-t)*(1-t)*a.y+2*t*(1-t)*b.y+t*t*c.y});
 ctx.save();ctx.globalAlpha*=clamp(alpha);ctx.strokeStyle=color;ctx.lineCap='round';ctx.lineWidth=width;
 ctx.beginPath();const first=sample(from);ctx.moveTo(first.x,first.y);
 for(let j=1;j<=10;j++){const p=sample(from+(progress-from)*j/10);ctx.lineTo(p.x,p.y);}ctx.stroke();ctx.restore();
}
function leaf(ctx:CanvasRenderingContext2D,x:number,y:number,size:number,angle:number,color:string,alpha:number){
 ctx.save();ctx.globalAlpha*=clamp(alpha);ctx.translate(x,y);ctx.rotate(angle);ctx.fillStyle=color;
 ctx.beginPath();ctx.moveTo(-size,0);ctx.quadraticCurveTo(0,-size*.62,size,0);ctx.quadraticCurveTo(0,size*.62,-size,0);ctx.fill();
 ctx.strokeStyle='#f0ffb7';ctx.lineWidth=.7;ctx.beginPath();ctx.moveTo(-size*.7,0);ctx.lineTo(size*.65,0);ctx.stroke();ctx.restore();
}
/** A root web actually sprouts, forks and unfurls leaves from its moving tips. */
function growRoots(ctx:CanvasRenderingContext2D,x:number,bottom:number,r:number,elapsed:number,fade:number,compact:boolean){
 const n=compact?7:12,spirit={x,y:bottom};
 for(let i=0;i<n;i++){
  const a=i*tau/n+.11,dx=Math.cos(a),dy=Math.sin(a);
  const len=r*(.92+.27*rng(i+20)),tip={x:x+dx*len,y:bottom+dy*len*.23};
  const bend={x:x+dx*len*.42-dy*r*.09,y:bottom+dy*r*.14+Math.cos(i*2.4)*r*.05};
  const grow=smooth((elapsed-i*18)/420),alpha=fade*(.7+.28*Math.sin(elapsed*.004+i));
  if(!grow)continue;
  strand(ctx,spirit,bend,tip,grow,compact?3:6,'#355a24',alpha*.8);
  strand(ctx,spirit,bend,tip,grow,compact?1.2:2.2,'#e3ff85',alpha*.85,Math.max(0,grow-.52));
  const forkStart={x:x+(tip.x-x)*.62,y:bottom+(tip.y-bottom)*.62};
  const forkGrow=smooth((elapsed-230-i*20)/310);
  for(const direction of [-1,1]){
   const forkEnd={x:tip.x-dy*r*.16*direction,y:tip.y+dx*r*.065*direction};
   const forkBend={x:forkStart.x+(forkEnd.x-forkStart.x)*.4+dx*r*.05,y:forkStart.y+(forkEnd.y-forkStart.y)*.4-dy*r*.07};
   strand(ctx,forkStart,forkBend,forkEnd,forkGrow,compact?1:2,'#9dda66',alpha*.8);
   if(forkGrow>.65)leaf(ctx,forkEnd.x,forkEnd.y,(compact?4:7)*smooth((forkGrow-.65)/.35),a+direction*.8,'#9de76d',alpha);
  }
 }
}
function seedGem(ctx:CanvasRenderingContext2D,p:Point,size:number,tier:Tier,alpha:number,cardForm:number,spin:number){
 const morph=smooth(cardForm),widthFactor=.17+.83*Math.abs(Math.cos(spin));
 ctx.save();ctx.globalAlpha*=clamp(alpha);radial(ctx,p.x,p.y,size*.9,hues[tier]+'c0','#338b3600',.75);
 ctx.translate(p.x,p.y);ctx.rotate((1-morph)*Math.sin(spin)*.35);ctx.scale(widthFactor,1);
 if(morph>0){
  ctx.save();ctx.globalAlpha*=morph;ctx.fillStyle='#10241eea';ctx.strokeStyle=hues[tier];ctx.lineWidth=2;
  ctx.beginPath();ctx.roundRect(-size*.30*morph,-size*.45,size*.60*morph,size*.9,5);ctx.fill();ctx.stroke();ctx.strokeStyle='#f3ffe0';
  const flare=size*.26*(1-morph);ctx.beginPath();ctx.moveTo(-flare,0);ctx.lineTo(flare,0);ctx.stroke();ctx.restore();
 }
 if(seed?.complete&&seed.naturalWidth){const s=size*(1-.24*morph);ctx.drawImage(seed,-s/2,-s/2,s,s);}
 else{ctx.fillStyle=hues[tier];ctx.beginPath();ctx.ellipse(0,0,size*.16,size*.27,.1,0,tau);ctx.fill();}
 ctx.restore();
}
/** One large generated tree, actual rewards emerge as ten seeds, then gather only into the caster's hand. */
export function drawNaturalSelection(ctx:CanvasRenderingContext2D,at:Point,width:number,mark:NaturalSelectionMark,elapsed:number,compact:boolean,reduced:boolean){
 warmNaturalSelection();
 const duration=reduced?NATURAL_SELECTION_REDUCED_MS:NATURAL_SELECTION_MS;
 if(elapsed<0||elapsed>=duration)return;
 const w=ctx.canvas?.clientWidth||ctx.canvas?.width||960,h=ctx.canvas?.clientHeight||ctx.canvas?.height||540;
 const t=elapsed/duration,appear=reduced?1:smooth((elapsed-110)/540);
 const fade=smooth(t/.11)*(1-smooth((t-.87)/.13));
 const tw=Math.min(w*.94,h*1.04,Math.max(280,width*1.2)),th=tw*2/3;
 const x=Math.max(tw*.49,Math.min(w-tw*.49,at.x)),y=Math.max(th*.51,Math.min(h-th*.51,at.y));
 const bottom=y+th*.48,r=tw*.45;
 ctx.save();ctx.globalAlpha=fade;
 const shade=ctx.createRadialGradient(x,y,r*.12,x,y,Math.max(w,h)*.73);shade.addColorStop(0,'#39711e49');shade.addColorStop(.55,'#0f42296e');shade.addColorStop(1,'#04160d96');
 ctx.fillStyle=shade;ctx.fillRect(0,0,w,h);
 const grok=drawGrokPrimary(ctx,'selection',{x,y},Math.min(w*.98,tw*1.65),elapsed,duration,reduced,mark,1);
 if(!grok){
 radial(ctx,x,bottom-th*.38,r*1.25,'#b5ff8680','#22652300',.8);
 // Wide root seal, opening like a living spiral. Warm rim remains visible on bright arenas.
 for(let i=0;i<3;i++){
  const radius=r*(.60+.15*i)*(reduced?1:smooth(elapsed/360));ctx.globalAlpha=fade*(.75-.15*i);ctx.strokeStyle=i===0?'#fcf0a3':'#87dc6d';ctx.lineWidth=compact?2:3.2;
  ctx.beginPath();ctx.ellipse(x,bottom-th*.08,radius,Math.max(1,radius*.25),0,i*.6+t*2,i*.6+t*2+tau*.88);ctx.stroke();
 }
 ctx.globalAlpha=fade;
 if(!reduced)growRoots(ctx,x,bottom-th*.06,r,elapsed,fade,compact);
 if(!grok&&tree?.complete&&tree.naturalWidth){
  const scale=.22+.78*appear;
  const pulse=reduced?0:Math.sin(elapsed*.007)*.018*smooth((elapsed-450)/280);
  ctx.save();ctx.globalAlpha*=reduced?1:smooth(elapsed/200);
  ctx.translate(x,bottom);ctx.rotate(reduced?0:Math.sin(elapsed*.004)*.018*appear);ctx.scale(scale*(1+pulse),scale*(1-pulse*.6));
  ctx.drawImage(tree,-tw*.5,-th,tw,th);ctx.restore();
 }else{radial(ctx,x,y,r,'#70c452b0','#1e4c0e00',appear);}
 if(!reduced){
  // Traveling veins climb from the roots and split into the crown as the tree wakes.
  const trunk={x,y:bottom-th*.09},heart={x,y:bottom-th*.56};
  const stem=smooth((elapsed-160)/360);
  strand(ctx,trunk,{x:x-tw*.08,y:bottom-th*.38},heart,stem,compact?2:3.5,'#f7ffc3',fade*.84,Math.max(0,stem-.38));
  for(let j=0;j<(compact?5:9);j++){
   const a=-Math.PI+(j+.5)*Math.PI/(compact?5:9);
   const end={x:x+Math.cos(a)*r*.88,y:heart.y+Math.sin(a)*th*.40};
   const branch=smooth((elapsed-340-j*21)/330),bend={x:x+Math.cos(a)*r*.45,y:heart.y-th*.10};
   strand(ctx,heart,bend,end,branch,compact?1.4:2.5,'#c8ff84',fade*.65,Math.max(0,branch-.45));
   if(branch>.86&&elapsed<1000){radial(ctx,end.x,end.y,(compact?11:18)*(1+.45*Math.sin(elapsed*.02+j)), '#e8ffadbd','#398a3100',fade*.75*(1-smooth((elapsed-700)/300)));}
  }
  for(let i=0;i<(compact?14:30);i++){
   const phase=(rng(i+45)+t*.97)%1,a=i*tau/13+t*6,rr=r*(.15+.56*phase);
   const px=x+Math.cos(a)*rr,py=bottom-th*.9*phase;
   leaf(ctx,px,py,2+phase*(compact?2.5:4),a+phase*4,i%3?'#9cf464':'#ffec99',fade*Math.sin(phase*Math.PI)*.74*appear);
  }
 }
 }
 ctx.globalAlpha=fade;
 const n=Math.min(10,mark.tiers.length),size=Math.max(30,Math.min(compact?53:80,tw*.11));
 const goal={x:Math.max(12,Math.min(w-12,mark.destination.x)),y:Math.max(12,Math.min(h-12,mark.destination.y))};
 let landed=0;
 for(let i=0;i<n;i++){
  const spawn=460+i*40,launch=1100+i*85,flight=650,tier=mark.tiers[i]!;
  if(reduced){const px=x+(i-(n-1)/2)*Math.min(size*.52,w*.075);seedGem(ctx,{x:px,y:y+th*.27},size*.65,tier,fade,1,0);continue;}
  // Each of the actual seeds blooms on a moving canopy branch, then follows its own
  // curved trajectory. A short traveling growth filament precedes the visible seed.
  const base=-Math.PI/2+i*tau/Math.max(n,1),orbit=(time:number)=>{
   const a=base+(time-spawn)*.0023;
   return {x:x+Math.cos(a)*r*.78,y:y+Math.sin(a)*th*.19-th*.11};
  };
  if(elapsed>=spawn-120&&elapsed<spawn){
   const q=smooth((elapsed-spawn+120)/120),where=orbit(spawn);
   strand(ctx,{x,y:y+th*.10},{x:x+Math.cos(base)*r*.35,y:y-th*.10},where,q,compact?1.4:2.5,hues[tier],fade*.8,Math.max(0,q-.40));
  }
  if(elapsed<spawn)continue;
  const show=smooth((elapsed-spawn)/200);
  if(elapsed<launch){
   const pos=orbit(elapsed);const previous=orbit(Math.max(spawn,elapsed-90));
   strand(ctx,previous,{x:(previous.x+pos.x)/2,y:(previous.y+pos.y)/2-4},pos,1,compact?1.3:2.4,hues[tier],fade*show*.75);
   radial(ctx,pos.x,pos.y,size*(.25+show*.5),hues[tier]+'9b','#338b3600',fade*show*.7);
   seedGem(ctx,pos,size*(.20+.80*show),tier,fade*show,0,Math.sin(elapsed*.011+i)*.9);continue;
  }
  const q=clamp((elapsed-launch)/flight);
  if(q>=1){
   landed++;
   const age=elapsed-launch-flight;
   if(age<170){
    const spark=1-age/170;radial(ctx,goal.x,goal.y,size*(.18+.75*(1-spark)),hues[tier]+'bd','#67da4500',fade*spark);
    ctx.save();ctx.globalAlpha=fade*spark;ctx.strokeStyle=hues[tier];ctx.lineWidth=compact?1.3:2.1;ctx.beginPath();ctx.ellipse(goal.x,goal.y,Math.max(1,size*(.15+.5*(1-spark))),Math.max(1,size*(.08+.20*(1-spark))),0,0,tau);ctx.stroke();ctx.restore();
    if(!compact)for(let j=0;j<4;j++){const a=j*tau/4+i;leaf(ctx,goal.x+Math.cos(a)*size*(1-spark)*.65,goal.y+Math.sin(a)*size*(1-spark)*.42,3,a,hues[tier],fade*spark);}
   }
   continue;
  }
  const start=orbit(launch),f=smooth(q),bend=(i-(n-1)/2)*Math.min(38,tw*.06),mid={x:(start.x+goal.x)/2+bend,y:(start.y+goal.y)/2+(goal.y<y?1:-1)*th*.16};
  const point=(u:number)=>({x:(1-u)*(1-u)*start.x+2*u*(1-u)*mid.x+u*u*goal.x,y:(1-u)*(1-u)*start.y+2*u*(1-u)*mid.y+u*u*goal.y});
  const p=point(f),tail=Math.max(0,f-.26);
  strand(ctx,start,mid,goal,f,compact?2:4.2,hues[tier],fade*Math.sin(q*Math.PI)*.8,tail);
  strand(ctx,start,mid,goal,f,compact?.9:1.4,'#f5ffe0',fade*Math.sin(q*Math.PI)*.85,Math.max(tail,f-.14));
  for(let j=1;j<=(compact?2:4);j++){
   const u=Math.max(tail,f-j*.045),ghost=point(u),a=base+q*8+j;
   leaf(ctx,ghost.x+Math.cos(a)*size*.07*j,ghost.y+Math.sin(a)*size*.07*j,Math.max(1,4-j*.58),a,hues[tier],fade*(1-j/5)*Math.sin(q*Math.PI));
  }
  ctx.globalAlpha=fade;
  seedGem(ctx,p,size*(1-.48*f),tier,1-.3*f,smooth((q-.10)/.42),Math.sin(q*Math.PI*3+i*.24)*1.12);

 }
 ctx.globalAlpha=fade;ctx.textAlign='center';ctx.textBaseline='middle';
 const label=mark.enhanced?'NATURAL SELECTION · INFECTION 20':'NATURAL SELECTION';
 const font=Math.max(12,Math.min(compact?17:26,w*.034));
 ctx.font='800 '+font+'px system-ui,sans-serif';ctx.fillStyle='#f0ffd2';ctx.lineWidth=4;ctx.strokeStyle='#071a11';
 const labelY=Math.min(h-52,bottom+8);
 ctx.strokeText(label,x,labelY);ctx.fillText(label,x,labelY);
 if(n){ctx.font='800 '+Math.max(11,font*.65)+'px system-ui,sans-serif';const count=reduced?n:landed;
  const text=String(count)+'/'+n+' CREATURES → HAND';ctx.strokeText(text,x,labelY+font);ctx.fillText(text,x,labelY+font);
 }
 ctx.restore();
}
