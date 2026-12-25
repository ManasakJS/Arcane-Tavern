import {drawGrokPrimary} from './grokMotion';
import {FOREST_WRATH} from '@/engine/batchTwenty';
import type {GameState,PlayerId} from '@/engine/types';
import type {GameEvent} from '@/engine/events';
import type {Point} from './types';
import type {SpellAnchors,SpellCue} from './spellShowcase';
import rootsArt from './forest-wrath-roots.webp';
export const FOREST_WRATH_ID=FOREST_WRATH;
export const WRATH_MS=3520,WRATH_REDUCED_MS=680;
type Hit={slot:number;stacks:number;laceration:boolean};
export type WrathResult={side:PlayerId;hits:Hit[]};
export type WrathMark={hits:{at:Point;stacks:number;laceration:boolean}[]};
let roots:HTMLImageElement|undefined;
export function warmForestWrath(){if(typeof Image==='undefined'||roots)return;roots=new Image();roots.decoding='async';roots.src=rootsArt;}
const other=(s:PlayerId):PlayerId=>s==='player'?'ai':'player';
// The spell emits one STATUS_APPLIED per eligible opponent. Retain the slot even if
// the subsequent Laceration kills it. Do not derive targets from board occupancy alone.
export function forestWrathResult(before:GameState,side:PlayerId,instanceId:string,events:readonly GameEvent[]):WrathResult|null{
 const i=events.findIndex(e=>e.type==='SPELL_CAST'&&e.cardId===FOREST_WRATH&&e.instanceId===instanceId&&e.playerId===side);if(i<0)return null;
 const hits=new Map<string,Hit>();
 for(const e of events.slice(i+1)){
  if(e.type==='SPELL_CAST'||e.type==='TURN_STARTED'||e.type==='FINAL_TRIGGER_FIRED'||e.type==='ABILITY_ACTIVATED')break;
  if(e.type==='STATUS_APPLIED'&&e.sourcePlayerId===side&&e.status==='bleeding'&&e.amount===1&&e.target.kind==='MINION'){
   const id=e.target.instanceId,m=before.players[other(side)].board.find(m=>m?.instanceId===id);
   if(m&&(!e.sourceCardId||e.sourceCardId===FOREST_WRATH)&&!hits.has(id))hits.set(id,{slot:m.slotIndex,stacks:e.totalStacks,laceration:false});
  }
  if(e.type==='STATUS_EVOLVED'&&e.playerId===other(side)&&e.toStatus==='laceration'&&e.target.kind==='MINION'){
   const hit=hits.get(e.target.instanceId);if(hit){hit.laceration=true;hit.stacks=e.totalStacks;}
  }
 }
 return {side,hits:[...hits.values()]};
}
export function planForestWrath(result:WrathResult,a:Pick<SpellAnchors,'board'|'slot'|'hero'>):SpellCue|null{
 const own=a.board(result.side)??a.hero(result.side),foe=a.board(other(result.side))??a.hero(other(result.side));if(!own&&!foe)return null;
 const at=own&&foe?{x:(own.x+foe.x)/2,y:(own.y+foe.y)/2}:own??foe!;
 const hits=result.hits.flatMap(h=>{const p=a.slot?.(other(result.side),h.slot);return p?[{at:p,stacks:h.stacks,laceration:h.laceration}]:[]});
 return {cardId:FOREST_WRATH,cinematic:'forestWrath',kind:'ritual',motif:'vine',signature:'bloom',at,width:Math.max(280,a.board(result.side)?.width??0),scale:1.1,delay:0,seed:152,glow:'#268549',accent:'#a6ed70',core:'#e7d6a4',wrathMark:{hits}};
}
const tau=Math.PI*2,clamp=(v:number)=>Math.max(0,Math.min(1,v)),ease=(v:number)=>{const q=clamp(v);return q*q*(3-2*q);};
function glow(c:CanvasRenderingContext2D,p:Point,r:number,color:string){const g=c.createRadialGradient(p.x,p.y,0,p.x,p.y,Math.max(r,1));g.addColorStop(0,color);g.addColorStop(1,'#193d1600');c.fillStyle=g;c.beginPath();c.arc(p.x,p.y,Math.max(1,r),0,tau);c.fill();}
function label(c:CanvasRenderingContext2D,s:string,p:Point,z:number,color='#d8ffb1'){c.font='900 '+z+'px system-ui';c.textAlign='center';c.textBaseline='middle';c.strokeStyle='#131811';c.lineWidth=4;c.strokeText(s,p.x,p.y);c.fillStyle=color;c.fillText(s,p.x,p.y);}
function tendril(c:CanvasRenderingContext2D,from:Point,to:Point,q:number,seed:number,size:number,compact:boolean){
 if(q<=0)return;
 const dx=to.x-from.x,dy=to.y-from.y,dist=Math.hypot(dx,dy),bend=Math.min(140,dist*.38)*(seed%2?1:-1),norm=dist||1;
 const path=(v:number)=>({x:from.x+dx*v+Math.sin(v*Math.PI)*(-dy/norm)*bend,y:from.y+dy*v+Math.sin(v*Math.PI)*(dx/norm)*bend});
 c.lineCap='round';c.lineJoin='round';
 for(const [color,w] of [['#24180e',size],['#78673a',size*.66],['#8cce48',size*.25],['#e9ff90',size*.08]] as const){c.strokeStyle=color;c.lineWidth=w;c.beginPath();c.moveTo(from.x,from.y);for(let k=1;k<=20;k++){const p=path(q*k/20);c.lineTo(p.x,p.y);}c.stroke();}
 for(let k=1;k<=9;k++){const v=k/10;if(v>q)break;const p=path(v),a=path(v+.022),angle=Math.atan2(a.y-p.y,a.x-p.x),side=k%2?1:-1,sz=size*(1.9+Math.sin(k*2)*.55)*ease((q-v)*8);
  c.save();c.translate(p.x,p.y);c.rotate(angle);c.fillStyle='#342b1c';c.beginPath();c.moveTo(-size*.4,side*size*.18);c.quadraticCurveTo(-size*.3,side*sz*.62,sz*.85,side*sz);c.lineTo(size*.7,side*size*.12);c.fill();c.strokeStyle='#92cc53';c.lineWidth=compact?1:2;c.stroke();c.restore();
 }
 const p=path(q);if(q<1){glow(c,p,size*3,'#b4ff7bc7');const b=path(Math.max(0,q-.04));c.save();c.translate(p.x,p.y);c.rotate(Math.atan2(p.y-b.y,p.x-b.x));c.fillStyle='#d1ed9c';c.beginPath();c.moveTo(size*2,0);c.lineTo(-size,-size*.55);c.lineTo(-size,size*.55);c.closePath();c.fill();c.restore();}
}
export function drawForestWrath(c:CanvasRenderingContext2D,at:Point,width:number,mark:WrathMark,elapsed:number,compact:boolean,reduced:boolean){
 const duration=reduced?WRATH_REDUCED_MS:WRATH_MS;if(elapsed<0||elapsed>=duration)return;warmForestWrath();
 const w=c.canvas.clientWidth||c.canvas.width||960,h=c.canvas.clientHeight||c.canvas.height||540,t=elapsed/duration,fade=ease(t/.08)*(1-ease((t-.86)/.14)),r=Math.min(w*.40,h*.56,Math.max(width*.46,120)),p={x:at.x,y:at.y};
 c.save();c.globalAlpha=fade;
 const bg=c.createRadialGradient(p.x,p.y,r*.1,p.x,p.y,Math.max(w,h)*.75);bg.addColorStop(0,'#69a83939');bg.addColorStop(.56,'#22371989');bg.addColorStop(1,'#09140dcb');c.fillStyle=bg;c.fillRect(0,0,w,h);
 const grok=drawGrokPrimary(c,'forest',p,Math.min(w*.98,r*3.4),elapsed,duration,reduced,mark,1);
 if(!grok){
 const rise=reduced?1:ease(elapsed/800);glow(c,p,r*1.4,'#96ea5482');
 if(!reduced){for(let i=0;i<(compact?9:16);i++){
  const a=i*tau/(compact?9:16),q=ease((elapsed-i*27)/720),rad=r*(.6+.35*Math.sin(i*2.3)**2),tip={x:p.x+Math.cos(a)*rad,y:p.y+Math.sin(a)*rad*.42};
  tendril(c,p,tip,q,i,compact?5:8,compact);
 }}
 // Reveal organically from the forest floor, then split the roots toward real targets.
 if(!grok&&roots?.complete&&roots.naturalWidth){const ar=roots.naturalHeight/roots.naturalWidth,aw=r*1.9,ah=Math.min(h*.54,aw*ar);c.save();c.beginPath();c.rect(p.x-aw/2,p.y+ah*.42-ah*rise,aw,ah*rise+1);c.clip();c.drawImage(roots,p.x-aw/2,p.y-ah*.58+Math.sin(elapsed*.005)*2,aw,ah);c.restore();}
 if(!reduced){for(let i=0;i<3;i++){c.globalAlpha=fade*(.8-i*.18);c.strokeStyle=i===0?'#dffeb1':'#79b944';c.lineWidth=compact?1.5:2.6;c.beginPath();c.ellipse(p.x,p.y+r*.16,Math.max(1,r*(.56+i*.16)*rise),Math.max(1,r*(.16+i*.04)*rise),0,t*tau+i,t*tau+i+tau*.81);c.stroke();}
 for(let i=0;i<(compact?24:50);i++){const u=(i*.127+t*1.85)%1,a=i*2.399+t*2,cx=p.x+Math.cos(a)*r*(.25+.75*u),cy=p.y+Math.sin(a)*r*.33-u*r*.63;c.globalAlpha=fade*Math.sin(u*Math.PI);c.fillStyle=i%3?'#a9ed6c':'#e8cc7b';c.beginPath();c.ellipse(cx,cy,2+u*3,1.3,a,0,tau);c.fill();}}
 }
 for(let i=0;i<mark.hits.length;i++){
  const hit=mark.hits[i]!,start=1000+i*105,q=reduced?1:clamp((elapsed-start)/700);if(q<=0)continue;
  c.globalAlpha=fade*(q<1?1:Math.max(.15,1-(elapsed-start-700)/800));tendril(c,p,hit.at,ease(q),i,compact?8:13,compact);
  if(q===1){const age=reduced?150:elapsed-start-700,f=clamp(age/680),s=Math.max(23,Math.min(65,r*.19));c.globalAlpha=fade;glow(c,hit.at,s*1.5,hit.laceration?'#ff493eab':'#ce7959aa');
   if(!reduced&&f<1){for(let k=0;k<(compact?9:18);k++){const a=k*tau/(compact?9:18),rr=s*(.2+f*1.6);c.globalAlpha=fade*(1-f);c.strokeStyle=k%3?'#bded85':'#ff926d';c.lineWidth=2;c.beginPath();c.moveTo(hit.at.x+Math.cos(a)*rr,hit.at.y+Math.sin(a)*rr);c.lineTo(hit.at.x+Math.cos(a)*(rr+s*.45*(1-f)),hit.at.y+Math.sin(a)*(rr+s*.45*(1-f)));c.stroke();}}
   c.globalAlpha=fade;label(c,hit.laceration?'LACERATION':'BLEEDING +1',{x:hit.at.x,y:Math.max(15,hit.at.y-s*.85)},compact?12:17,'#ffccae');
  }
 }
 c.globalAlpha=fade;label(c,'FOREST WRATH',{x:p.x,y:Math.min(h-38,p.y+r*.51)},Math.max(14,Math.min(26,w*.035)));
 label(c,mark.hits.length?mark.hits.length+' CREATURE'+(mark.hits.length===1?'':'S')+' AFFECTED':'NO ELIGIBLE TARGETS',{x:p.x,y:Math.min(h-17,p.y+r*.51+22)},compact?11:14);
 c.restore();
}
