import {HEDGEHOG_HAVEN,KING_HEDGEHOG} from '@/engine/greenV2';
import {getEffectiveCreatureStats} from '@/engine/positioning';
import type {GameState,PlayerId} from '@/engine/types';
import type {GameEvent} from '@/engine/events';
import type {SpellAnchors,SpellCue} from './spellShowcase';
import type {Point} from './types';
import kingArt from './haven-king.webp';
import throneArt from './haven-throne.webp';
import quillArt from './haven-quill.webp';
export const HEDGEHOG_HAVEN_ID=HEDGEHOG_HAVEN;
export const HAVEN_MS=3140,HAVEN_REDUCED_MS=720,HAVEN_LACERATION_MS=720;
type Penalty={slot:number;amount:number;stacks:number};
export type HavenResult={side:PlayerId;king:{from:number;to:number;swap:boolean}|null;penalties:Penalty[]};
export type HavenMark={king:{from:Point;to:Point;swap:boolean}|null;penalties:{at:Point;amount:number;stacks:number}[]};
let king:HTMLImageElement|undefined,throne:HTMLImageElement|undefined,quill:HTMLImageElement|undefined;
const other=(side:PlayerId):PlayerId=>side==='player'?'ai':'player';
export function warmHedgehogHaven(){
 if(typeof Image==='undefined'||king)return;
 const load=(src:string)=>{const im=new Image();im.decoding='async';im.src=src;return im;};
 king=load(kingArt);throne=load(throneArt);quill=load(quillArt);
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
export function drawHedgehogHaven(ctx:CanvasRenderingContext2D,at:Point,width:number,mark:HavenMark,elapsed:number,compact:boolean,reduced:boolean){
 warmHedgehogHaven();const duration=reduced?HAVEN_REDUCED_MS:HAVEN_MS;if(elapsed<0||elapsed>=duration)return;
 const w=ctx.canvas.clientWidth||ctx.canvas.width||960,h=ctx.canvas.clientHeight||ctx.canvas.height||540,t=elapsed/duration,fade=ease(t/.09)*(1-ease((t-.88)/.12)),rise=reduced?1:ease(elapsed/520);
 const tw=Math.min(w*.95,h*1.12,Math.max(290,width*1.2)),th=tw*2/3,x=Math.max(tw*.5,Math.min(w-tw*.5,at.x)),y=Math.max(th*.5,Math.min(h-th*.5,at.y)),bottom=y+th*.48,r=tw*.43;
 ctx.save();ctx.globalAlpha=fade;const shade=ctx.createRadialGradient(x,y,r*.10,x,y,Math.max(w,h)*.76);shade.addColorStop(0,'#568f4038');shade.addColorStop(.62,'#213c2689');shade.addColorStop(1,'#07160eb8');ctx.fillStyle=shade;ctx.fillRect(0,0,w,h);halo(ctx,x,y,r*1.5,'#aaf37875',rise);
 for(let i=0;i<3;i++){let rad=r*(.65+i*.15)*rise;ctx.globalAlpha=fade*(.8-i*.17);ctx.strokeStyle=i===0?'#ffe5a3':'#91e78a';ctx.lineWidth=compact?1.5:3;ctx.beginPath();ctx.ellipse(x,bottom-th*.10,Math.max(1,rad),Math.max(1,rad*.24),0,t*tau+i*.4,t*tau+i*.4+tau*.88);ctx.stroke();}
 ctx.globalAlpha=fade;
 if(throne?.complete&&throne.naturalWidth){const s=.65+.35*rise;ctx.drawImage(throne,x-tw*s/2,bottom-th*s+th*.18*(1-rise),tw*s,th*s);}
 if(mark.king){const a=mark.king.from,b=mark.king.to,moves=a.x!==b.x||a.y!==b.y,entry=reduced?1:ease((elapsed-320)/580),exit=reduced?0:ease((elapsed-1730)/900),big=Math.min(tw*.76,h*.69),ratio=king?.naturalWidth&&king.naturalHeight?king.naturalHeight/king.naturalWidth:.68;
  const size=big*(.45+.55*entry)*(1-exit)+Math.min(120,tw*.24)*exit,kx=(a.x+(x-a.x)*entry)*(1-exit)+b.x*exit,ky=(a.y+(y+th*.14-a.y)*entry)*(1-exit)+b.y*exit;
  if(entry>0&&exit<.99){ctx.globalAlpha=fade*entry;halo(ctx,kx,ky,size*.72,'#e9ffad89',1);if(king?.complete&&king.naturalWidth)ctx.drawImage(king,kx-size/2,ky-size*ratio/2,size,size*ratio);}
  if(moves){ctx.globalAlpha=fade*.8;ctx.strokeStyle='#ffedab';ctx.lineWidth=compact?2:3;ctx.setLineDash([7,6]);ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.quadraticCurveTo((a.x+b.x)/2,Math.min(a.y,b.y)-th*.12,b.x,b.y);ctx.stroke();if(mark.king.swap){ctx.strokeStyle='#96f3b1';ctx.beginPath();ctx.moveTo(b.x,b.y);ctx.quadraticCurveTo((a.x+b.x)/2,Math.max(a.y,b.y)+th*.13,a.x,a.y);ctx.stroke();}ctx.setLineDash([]);}
 }
 for(let i=0;i<mark.penalties.length;i++){const m=mark.penalties[i]!,p=m.at,q=reduced?1:clamp((elapsed-1000-i*70)/640);if(q<=0)continue;const f=ease(q);
  if(q<1){const px=x+(p.x-x)*f,py=y-th*.14+(p.y-y+th*.14)*f;ctx.globalAlpha=fade*Math.sin(q*Math.PI);ctx.strokeStyle='#e2c469';ctx.lineWidth=compact?1.5:3;ctx.beginPath();ctx.moveTo(x,y-th*.14);ctx.lineTo(px,py);ctx.stroke();halo(ctx,px,py,18,'#ffc78dba',1);}
  else{ctx.globalAlpha=fade;const s=Math.max(32,Math.min(compact?53:77,tw*.12));halo(ctx,p.x,p.y,s*.85,'#ec676ba3',.85);if(quill?.complete&&quill.naturalWidth)ctx.drawImage(quill,p.x-s/2,p.y-s/2,s,s);label(ctx,m.amount?'-'+m.amount+' ATK':'BLEED ×'+m.stacks,p.x,Math.max(12,p.y-s*.6),Math.max(11,compact?13:17),'#ffc8a6');}
 }
 ctx.globalAlpha=fade;const font=Math.max(12,Math.min(compact?17:24,w*.029)),ly=Math.min(h-45,bottom+4);label(ctx,"KING HEDGEHOG'S HAVEN",x,ly,font);
 const status=mark.king?(mark.king.from.x===mark.king.to.x&&mark.king.from.y===mark.king.to.y?'KING HOLDS POSITION':mark.king.swap?'KING SWAPS TO CENTER':'KING MOVES TO CENTER'):'AURA ACTIVE · NO KING';
 label(ctx,status+' · THIS TURN',x,ly+font,Math.max(10,font*.61));ctx.restore();
}
export function drawHavenLaceration(ctx:CanvasRenderingContext2D,at:Point,elapsed:number,reduced:boolean){
 warmHedgehogHaven();const t=elapsed/HAVEN_LACERATION_MS;if(t<0||t>=1)return;ctx.save();ctx.globalAlpha=Math.sin(t*Math.PI);const s=reduced?45:40+50*ease(t/.35);halo(ctx,at.x,at.y,s*.86,'#ff776b9c',.8);if(quill?.complete&&quill.naturalWidth)ctx.drawImage(quill,at.x-s/2,at.y-s/2,s,s);label(ctx,'LACERATION · -6 ATK',at.x,Math.max(14,at.y-s*.65),reduced?12:15,'#ffdbba');ctx.restore();
}
