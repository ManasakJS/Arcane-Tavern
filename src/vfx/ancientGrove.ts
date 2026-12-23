import {GIANT_PANSA,PANSA_GROVE,pansaPrice} from '@/engine/pansaGrove';
import type {GameState,PlayerId} from '@/engine/types';
import type {GameEvent} from '@/engine/events';
import type {SpellAnchors,SpellCue} from './spellShowcase';
import type {Point} from './types';
import treantArt from './grove-pansa.webp';
import archArt from './grove-arch.webp';
export const ANCIENT_GROVE_ID=PANSA_GROVE;
export const GROVE_MS=2920;
export const GROVE_REDUCED_MS=620;
type Payment='free'|'resource'|'life'|'exile';
export type GroveSummon={side:PlayerId;kind:Payment;cost:number;ordinal:number;slot:number};
export type GroveMark=GroveSummon&{origin:Point;destination:Point};
let treant:HTMLImageElement|undefined,arch:HTMLImageElement|undefined;
export function warmAncientGrove(){
 if(typeof Image==='undefined'||treant)return;
 const load=(src:string)=>{const im=new Image();im.decoding='async';im.src=src;return im;};
 treant=load(treantArt);arch=load(archArt);
}
const bit:Record<Payment,number>={free:0,resource:1,life:2,exile:4};
/** A cinematic is tied to a real MINION_SUMMONED event, not the selected modal
 * option. No reward appears for Stop, opening the exile picker, or a full board. */
export function groveSummonEvents(before:GameState,events:readonly GameEvent[]):Map<string,GroveSummon>{
 const result=new Map<string,GroveSummon>();const p=before.pendingBoardKeepChoice;
 let side:PlayerId|undefined=p?.outcome==='PANSA_MODE'||p?.outcome==='PANSA_EXILE'?p.playerId:undefined;
 let mask=side?p?.pansaMask??0:0,payment:Payment|undefined;
 const hp={player:before.players.player.hero.hp,ai:before.players.ai.hero.hp};
 for(const e of events){
  if(e.type==='CARD_PLAYED'&&e.playerId===side&&e.cardId!==PANSA_GROVE){side=undefined;payment=undefined;}
  if(e.type==='SPELL_CAST'){if(e.cardId===PANSA_GROVE){side=e.playerId;mask=0;payment='free';}else if(e.playerId===side){side=undefined;payment=undefined;}}
  if(e.type==='ABILITY_ACTIVATED'&&e.playerId===side){side=undefined;payment=undefined;}
  if(e.type==='RESOURCE_USED'&&e.playerId===side&&e.color==='GREEN'&&e.costPaid===pansaPrice(mask)&&!(mask&1))payment='resource';
  if(e.type==='HERO_HP_RESET'){if(e.playerId===side&&hp[e.playerId]-e.hp===pansaPrice(mask)&&!(mask&2))payment='life';hp[e.playerId]=e.hp;}
  if(e.type==='DAMAGE_DEALT'&&e.target.kind==='HERO')hp[e.target.playerId]=e.remainingHp;
  if(e.type==='HEALING_DONE'&&e.target.kind==='HERO')hp[e.target.playerId]=e.newHp;
  if(e.type==='GRAVEYARD_UPDATED'&&e.playerId===side&&e.removedCardIds?.length===pansaPrice(mask)&&!e.addedCardIds?.length&&!(mask&4))payment='exile';
  if(e.type==='MINION_SUMMONED'&&e.playerId===side&&e.cardId===GIANT_PANSA&&e.isToken&&payment){
   result.set(e.id,{side,kind:payment,cost:payment==='free'?0:pansaPrice(mask),ordinal:payment==='free'?1:2+[1,2,4].filter(b=>mask&b).length,slot:e.slotIndex});
   mask|=bit[payment];payment=undefined;
  }
 }
 return result;
}
type GroveAnchors=Pick<SpellAnchors,'board'|'hero'|'slot'|'graveyard'>&{resource?:(side:PlayerId)=>Point|null};
export function planAncientGrove(m:GroveSummon,anchors:GroveAnchors):SpellCue|null{
 const own=anchors.board(m.side)??anchors.hero(m.side),foe=anchors.board(m.side==='player'?'ai':'player')??anchors.hero(m.side==='player'?'ai':'player');
 const destination=anchors.slot?.(m.side,m.slot);if((!own&&!foe)||!destination)return null;
 const at=own&&foe?{x:(own.x+foe.x)/2,y:(own.y+foe.y)/2}:own??foe!;
 const origin=(m.kind==='exile'?anchors.graveyard?.(m.side):m.kind==='resource'?anchors.resource?.(m.side):m.kind==='life'?anchors.hero(m.side):at)??own??at;
 return {cardId:PANSA_GROVE,cinematic:'ancientGrove',kind:'ritual',motif:'vine',signature:'bloom',at,width:Math.max(300,anchors.board(m.side)?.width??0),scale:1.2,delay:0,seed:148+m.ordinal,glow:'#1e7e43',accent:'#a2ef83',core:'#fff3bd',groveMark:{...m,origin,destination}};
}
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
const ease=(v:number)=>{let t=clamp(v);return t*t*(3-2*t);};const tau=Math.PI*2;
const hues:Record<Payment,string>={free:'#e4ffac',resource:'#b4ff64',life:'#ff876f',exile:'#bcf6d9'};
function halo(ctx:CanvasRenderingContext2D,x:number,y:number,r:number,color:string,alpha:number){ctx.save();ctx.globalAlpha*=clamp(alpha);const g=ctx.createRadialGradient(x,y,0,x,y,Math.max(1,r));g.addColorStop(0,color);g.addColorStop(1,'#133a2200');ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,Math.max(1,r),0,tau);ctx.fill();ctx.restore();}
export function drawAncientGrove(ctx:CanvasRenderingContext2D,at:Point,width:number,mark:GroveMark,elapsed:number,compact:boolean,reduced:boolean){
 warmAncientGrove();const duration=reduced?GROVE_REDUCED_MS:GROVE_MS;if(elapsed<0||elapsed>=duration)return;
 const w=ctx.canvas.clientWidth||ctx.canvas.width||960,h=ctx.canvas.clientHeight||ctx.canvas.height||540;
 const t=elapsed/duration,fade=ease(t/.10)*(1-ease((t-.89)/.11)),rise=reduced?1:ease(elapsed/520);
 const aw=Math.min(w*.96,h*1.12,Math.max(270,width*1.18)),ah=aw*2/3;
 const x=Math.max(aw*.5,Math.min(w-aw*.5,at.x)),y=Math.max(ah*.5,Math.min(h-ah*.5,at.y)),bottom=y+ah*.47,r=aw*.43;
 const bound=(p:Point)=>({x:Math.max(12,Math.min(w-12,p.x)),y:Math.max(12,Math.min(h-12,p.y))}),origin=bound(mark.origin),goal=bound(mark.destination),hue=hues[mark.kind];
 ctx.save();ctx.globalAlpha=fade;
 const shade=ctx.createRadialGradient(x,y,r*.10,x,y,Math.max(w,h)*.76);shade.addColorStop(0,'#70b13d40');shade.addColorStop(.65,'#16482e88');shade.addColorStop(1,'#06170fbd');ctx.fillStyle=shade;ctx.fillRect(0,0,w,h);
 halo(ctx,x,y,r*1.2,'#9af47775',rise);
 for(let i=0;i<3;i++){const radius=r*(.57+i*.17)*rise;ctx.globalAlpha=fade*(.75-i*.14);ctx.strokeStyle=i===0?'#ffe6a5':'#8cf398';ctx.lineWidth=compact?1.7:3;ctx.beginPath();ctx.ellipse(x,bottom-ah*.07,Math.max(1,radius),Math.max(1,radius*.26),0,t*tau+i*.6,t*tau+i*.6+tau*.9);ctx.stroke();}
 ctx.globalAlpha=fade;
 if(arch?.complete&&arch.naturalWidth){const s=.68+.32*rise;ctx.drawImage(arch,x-aw*s/2,bottom-ah*s+ah*.18*(1-rise),aw*s,ah*s);}
 // Payment magic is visual only, and reflects the canonical payment event.
 if(mark.kind!=='free'&&!reduced){const n=compact?8:14;for(let i=0;i<n;i++){
  const q=clamp((elapsed-100-i*34)/560);if(q<=0||q>=1)continue;
  const f=ease(q),mid={x:(origin.x+x)/2+(i%3-1)*aw*.08,y:(origin.y+y)/2-ah*.22};
  const px=(1-f)*(1-f)*origin.x+2*f*(1-f)*mid.x+f*f*x,py=(1-f)*(1-f)*origin.y+2*f*(1-f)*mid.y+f*f*y;
  ctx.globalAlpha=fade*Math.sin(q*Math.PI);ctx.strokeStyle=hue;ctx.lineWidth=compact?1.5:2.6;ctx.beginPath();ctx.moveTo(origin.x,origin.y);ctx.quadraticCurveTo(origin.x+(mid.x-origin.x)*f,origin.y+(mid.y-origin.y)*f,px,py);ctx.stroke();halo(ctx,px,py,compact?13:21,hue+'d0',1);
 }}
 // Large separate cutout emerges through the arch and lands at the exact summoned slot.
 const emerge=reduced?1:ease((elapsed-470)/550),flight=reduced?0:ease((elapsed-1810)/830);
 const fullH=Math.min(h*.72,ah*1.19),fullW=fullH*(treant?.naturalWidth&&treant.naturalHeight?treant.naturalWidth/treant.naturalHeight:.78);
 const finalH=Math.max(64,Math.min(compact?110:150,h*.19)),hh=(fullH*(.45+.55*emerge))*(1-flight)+finalH*flight;
 const ww=hh*(fullW/Math.max(1,fullH)),px=x+(goal.x-x)*flight,py=(bottom-fullH*.49+ah*.17*(1-emerge))*(1-flight)+(goal.y-hh*.12)*flight;
 if(emerge>0&&flight<.985){ctx.globalAlpha=fade*emerge;halo(ctx,px,py,hh*.53,'#b8fb7c82',1);if(treant?.complete&&treant.naturalWidth)ctx.drawImage(treant,px-ww/2,py-hh/2,ww,hh);}
 if(!reduced){for(let i=0;i<(compact?12:26);i++){const p=(i*.137+t*.8)%1,a=i*2.399+t*2.5;ctx.globalAlpha=fade*Math.sin(p*Math.PI)*.9;ctx.fillStyle=i%4?'#b6f59a':'#ffdb8b';ctx.beginPath();ctx.ellipse(x+Math.cos(a)*r*(.15+.8*p),bottom-p*ah*1.1,2.2+p*2,1.4,a,0,tau);ctx.fill();}}
 ctx.globalAlpha=fade;const landPulse=reduced?0:Math.max(0,1-Math.abs(elapsed-2620)/240);
 if(landPulse){halo(ctx,goal.x,goal.y,Math.max(55,finalH*.77),'#d9ff98bd',landPulse);ctx.strokeStyle='#edffbe';ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(goal.x,goal.y+finalH*.28,finalH*.47,finalH*.18,0,0,tau);ctx.stroke();}
 ctx.globalAlpha=fade;const fs=Math.max(11,Math.min(compact?16:24,w*.028)),labelY=Math.min(h-46,bottom+4);ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='800 '+fs+'px system-ui,sans-serif';ctx.fillStyle='#edffd4';ctx.strokeStyle='#071c12';ctx.lineWidth=4;
 const title='SANCTUARY OF THE ANCIENT GROVE';ctx.strokeText(title,x,labelY);ctx.fillText(title,x,labelY);
 ctx.font='800 '+Math.max(10,fs*.65)+'px system-ui,sans-serif';ctx.fillStyle=hue;
 const mode=mark.kind==='free'?'INITIAL SUMMON':mark.kind==='resource'?mark.cost+' FERTILIZER':mark.kind==='life'?mark.cost+' HERO HP':mark.cost+' GRAVEYARD CARDS';
 const info=mode+'  ·  GIANT PANSA #'+mark.ordinal;ctx.strokeText(info,x,labelY+fs);ctx.fillText(info,x,labelY+fs);
 ctx.restore();
}
