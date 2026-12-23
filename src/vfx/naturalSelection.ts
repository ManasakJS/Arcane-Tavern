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
function seedGem(ctx:CanvasRenderingContext2D,p:Point,size:number,tier:Tier,alpha:number,cardForm:boolean){
 ctx.save();ctx.globalAlpha*=clamp(alpha);
 radial(ctx,p.x,p.y,size*.85,hues[tier]+'c0','#338b3600',.70);
 if(cardForm){
  ctx.fillStyle='#10241eea';ctx.strokeStyle=hues[tier];ctx.lineWidth=2;ctx.beginPath();ctx.roundRect(p.x-size*.30,p.y-size*.45,size*.60,size*.9,5);ctx.fill();ctx.stroke();
 }
 if(seed?.complete&&seed.naturalWidth){const s=cardForm?size*.76:size;ctx.drawImage(seed,p.x-s/2,p.y-s/2,s,s);}
 else{ctx.fillStyle=hues[tier];ctx.beginPath();ctx.ellipse(p.x,p.y,size*.16,size*.27,.1,0,tau);ctx.fill();}
 ctx.restore();
}
/** One large generated tree, actual rewards emerge as ten seeds, then gather only into the caster's hand. */
export function drawNaturalSelection(ctx:CanvasRenderingContext2D,at:Point,width:number,mark:NaturalSelectionMark,elapsed:number,compact:boolean,reduced:boolean){
 warmNaturalSelection();
 const duration=reduced?NATURAL_SELECTION_REDUCED_MS:NATURAL_SELECTION_MS;
 if(elapsed<0||elapsed>=duration)return;
 const w=ctx.canvas?.clientWidth||ctx.canvas?.width||960,h=ctx.canvas?.clientHeight||ctx.canvas?.height||540;
 const t=elapsed/duration,appear=reduced?1:smooth(elapsed/440);
 const fade=smooth(t/.11)*(1-smooth((t-.87)/.13));
 const tw=Math.min(w*.94,h*1.04,Math.max(280,width*1.2)),th=tw*2/3;
 const x=Math.max(tw*.49,Math.min(w-tw*.49,at.x)),y=Math.max(th*.51,Math.min(h-th*.51,at.y));
 const bottom=y+th*.48,r=tw*.45;
 ctx.save();ctx.globalAlpha=fade;
 const shade=ctx.createRadialGradient(x,y,r*.12,x,y,Math.max(w,h)*.73);shade.addColorStop(0,'#39711e49');shade.addColorStop(.55,'#0f42296e');shade.addColorStop(1,'#04160d96');
 ctx.fillStyle=shade;ctx.fillRect(0,0,w,h);
 radial(ctx,x,bottom-th*.38,r*1.25,'#b5ff8680','#22652300',.8);
 // Wide root seal, opening like a living spiral. Warm rim remains visible on bright arenas.
 for(let i=0;i<3;i++){
  const radius=r*(.60+.15*i)*appear;ctx.globalAlpha=fade*(.75-.15*i);ctx.strokeStyle=i===0?'#fcf0a3':'#87dc6d';ctx.lineWidth=compact?2:3.2;
  ctx.beginPath();ctx.ellipse(x,bottom-th*.08,radius,Math.max(1,radius*.25),0,i*.6+t*2,i*.6+t*2+tau*.88);ctx.stroke();
 }
 ctx.globalAlpha=fade;
 if(tree?.complete&&tree.naturalWidth){
  const scale=.55+.45*appear;
  ctx.drawImage(tree,x-tw*scale*.5,bottom-th*scale,tw*scale,th*scale);
 }else{radial(ctx,x,y,r,'#70c452b0','#1e4c0e00',appear);}
 if(!reduced){
  for(let i=0;i<(compact?14:30);i++){
   const phase=(rng(i+45)+t*.62)%1,a=i*tau/13+t*3,rr=r*(.20+.47*phase);
   const px=x+Math.cos(a)*rr,py=bottom-th*.90*phase;
   ctx.globalAlpha=fade*Math.sin(phase*Math.PI)*.8;ctx.fillStyle=i%3?'#9cf464':'#ffec99';ctx.beginPath();ctx.ellipse(px,py,2.2+phase*2,1.4,a,0,tau);ctx.fill();
  }
 }
 ctx.globalAlpha=fade;
 const n=Math.min(10,mark.tiers.length),size=Math.max(30,Math.min(compact?53:80,tw*.11));
 const goal={x:Math.max(12,Math.min(w-12,mark.destination.x)),y:Math.max(12,Math.min(h-12,mark.destination.y))};
 let landed=0;
 for(let i=0;i<n;i++){
  const spawn=350+i*45,launch=1150+i*85,flight=650;
  if(reduced){const px=x+(i-(n-1)/2)*Math.min(size*.52,w*.075);seedGem(ctx,{x:px,y:y+th*.27},size*.65,mark.tiers[i]!,fade,true);continue;}
  if(elapsed<spawn)continue;
  const angle=-Math.PI/2+i*tau/Math.max(n,1);
  const start={x:x+Math.cos(angle)*r*.78,y:y-Math.sin(angle)*th*.20-th*.15};
  const show=smooth((elapsed-spawn)/160);
  if(elapsed<launch){seedGem(ctx,{x:start.x,y:start.y+Math.sin(t*7+i)*5},size,mark.tiers[i]!,fade*show,false);continue;}
  const q=clamp((elapsed-launch)/flight);
  if(q>=1){landed++;if(elapsed<launch+flight+130)radial(ctx,goal.x,goal.y,size*.7,hues[mark.tiers[i]!],'#67da4500',fade*(1-clamp((elapsed-launch-flight)/130)));continue;}
  const f=smooth(q),bend=(i-(n-1)/2)*Math.min(28,tw*.05);
  const mid={x:(start.x+goal.x)/2+bend,y:(start.y+goal.y)/2-th*.10};
  const p={x:(1-f)*(1-f)*start.x+2*f*(1-f)*mid.x+f*f*goal.x,y:(1-f)*(1-f)*start.y+2*f*(1-f)*mid.y+f*f*goal.y};
  ctx.globalAlpha=fade*Math.sin(q*Math.PI)*.8;ctx.strokeStyle=hues[mark.tiers[i]!];ctx.lineWidth=compact?1.5:2.4;
  ctx.beginPath();ctx.moveTo(start.x,start.y);ctx.quadraticCurveTo(start.x+(mid.x-start.x)*f,start.y+(mid.y-start.y)*f,p.x,p.y);ctx.stroke();
  ctx.globalAlpha=fade;seedGem(ctx,p,size*(1-.48*f),mark.tiers[i]!,1-.3*f,q>.25);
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
