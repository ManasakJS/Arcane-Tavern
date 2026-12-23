import type {GameEvent} from '@/engine/events';
import type {GameState,PlayerId} from '@/engine/types';
import {findCardDef} from '@/engine/cardRegistry';
import {withInstanceManaCost} from '@/engine/mana';
import type {Point} from './types';
import type {SpellAnchors,SpellCue} from './spellShowcase';
import {ribbon,cubic} from './cathedralJudgment';
import islandUrl from './eden-garden-island.webp';
import fountainUrl from './eden-garden-fountain.webp';
import lilyUrl from './eden-garden-lily.webp';
export const GARDEN_ID='dec13-eden-039';
export const GARDEN_ENTER_MS=3700,GARDEN_TAP_MS=3650,GARDEN_REDUCED_MS=640,GARDEN_BANK_MS=880;
export type GardenDiscount={instanceId:string;amount:number};
export type GardenTapResult={side:PlayerId;before:number;after:number;heal:number;discounts:GardenDiscount[];privateHand:boolean};
export type GardenMark={mode:'enter'|'tap'|'bank';field:Point;hero:Point|null;from?:Point;before:number;after:number;heal:number;discounts:()=>readonly {at:Point;amount:number}[]};
type FieldEvent=Extract<GameEvent,{type:'FIELD_PLAYED'|'ABILITY_ACTIVATED'}>;
export function gardenBankDelta(s:GameState,e:GameEvent):{side:PlayerId;fieldId:string;before:number;after:number;gain:number}|null{
 if(e.type!=='HEALING_DONE'||e.sourceCardId===GARDEN_ID||e.amount<2)return null;
 const side=e.sourcePlayerId,field=s.players[side].field;if(field?.cardId!==GARDEN_ID)return null;
 const before=field.edenGardenStoredHealing??0,after=Math.min(80,before+Math.floor(e.amount/2));return after>before?{side,fieldId:field.instanceId,before,after,gain:after-before}:null;
}
/** Presentation follows the same public HEALING_DONE amount as engine. Both
 * source-side banking and own-garden release are mirrored without extra events. */
export function updateGardenVisualReserve(s:GameState,e:GameEvent){
 if(e.type!=='HEALING_DONE')return;
 const field=s.players[e.sourcePlayerId].field;if(field?.cardId!==GARDEN_ID)return;
 if(e.sourceCardId===GARDEN_ID&&e.target.kind==='HERO'&&e.target.playerId===e.sourcePlayerId){field.edenGardenStoredHealing=Math.max(0,(field.edenGardenStoredHealing??0)-e.amount);return;}
 const bank=gardenBankDelta(s,e);if(bank)field.edenGardenStoredHealing=bank.after;
}
export function gardenTapResult(before:GameState,after:GameState,e:FieldEvent,batch:readonly GameEvent[]):GardenTapResult|null{
 if(e.type!=='ABILITY_ACTIVATED'||e.sourceKind!=='FIELD'||e.cardId!==GARDEN_ID)return null;
 const side=e.playerId,field=before.players[side].field;
 if(!field||field.instanceId!==e.instanceId||field.cardId!==GARDEN_ID)return null;
 const i=batch.findIndex(x=>x.id===e.id);if(i<0)return null;
 let heal=0;
 for(const x of batch.slice(i+1)){
  if(x.type==='SPELL_CAST'||x.type==='ABILITY_ACTIVATED'||x.type==='TURN_STARTED')break;
  if(x.type==='HEALING_DONE'&&x.sourceCardId===GARDEN_ID&&x.sourcePlayerId===side&&x.target.kind==='HERO'&&x.target.playerId===side)heal+=x.amount;
 }
 const discounts:GardenDiscount[]=[];
 if(side==='player')for(const c of before.players.player.hand){
  const next=after.players.player.hand.find(n=>n.instanceId===c.instanceId),def=findCardDef(c.cardId);
  if(!next||!def||(next.coloredManaDiscount?.WHITE??0)<=(c.coloredManaDiscount?.WHITE??0))continue;
  const prev=withInstanceManaCost(def,c,before,'player').manaCost.colored.WHITE??0,now=withInstanceManaCost(def,next,after,'player').manaCost.colored.WHITE??0;
  if(prev>now)discounts.push({instanceId:c.instanceId,amount:prev-now});
 }
 const stored=field.edenGardenStoredHealing??0;
 return {side,before:stored,after:Math.max(0,stored-heal),heal,discounts,privateHand:side==='player'};
}
type Anchors=Pick<SpellAnchors,'board'|'hero'|'field'|'gardenHand'>;
const cue=(at:Point,width:number,mark:GardenMark):SpellCue=>({cardId:GARDEN_ID,cinematic:'edenGarden',kind:'ritual',motif:'light',signature:mark.mode==='enter'?'bloom':'restore',at,width,delay:0,seed:39,glow:'#caefad',accent:'#98e8f7',core:'#fff0b5',scale:1,gardenMark:mark});
function anchors(e:FieldEvent,a:Anchors){const own=a.board(e.playerId)??a.hero(e.playerId),foe=a.board(e.playerId==='player'?'ai':'player'),field=a.field?.(e.instanceId)??own;
 if(!field)return null;
 const at=own&&foe?{x:(own.x+foe.x)/2,y:(own.y+foe.y)/2}:own??field;
 return {at,field,width:Math.max(300,a.board(e.playerId)?.width??0),hero:a.hero(e.playerId)};
}
export function planGardenEntry(e:FieldEvent,a:Anchors):SpellCue|null{
 if(e.type!=='FIELD_PLAYED'||e.cardId!==GARDEN_ID)return null;const p=anchors(e,a);return p?cue(p.at,p.width,{mode:'enter',field:p.field,hero:p.hero,before:0,after:0,heal:0,discounts:()=>[]}):null;
}
export function planGardenTap(e:FieldEvent,a:Anchors,r:GardenTapResult):SpellCue|null{
 const p=anchors(e,a);if(!p)return null;
 return cue(p.at,p.width,{mode:'tap',field:p.field,hero:p.hero,before:r.before,after:r.after,heal:r.heal,discounts:()=>r.privateHand?(a.gardenHand?.(r.discounts)??[]):[]});
}
export function planGardenBank(mark:NonNullable<ReturnType<typeof gardenBankDelta>>,from:Point|null,to:Point|null):SpellCue|null{
 if(!from||!to)return null;return cue(to,120,{mode:'bank',field:to,hero:null,from,before:mark.before,after:mark.after,heal:0,discounts:()=>[]});
}
let island:HTMLImageElement|undefined,fountain:HTMLImageElement|undefined,lily:HTMLImageElement|undefined;
const load=(src:string)=>{if(typeof Image==='undefined')return;const img=new Image();img.decoding='async';img.src=src;return img;};
export function warmEdenGarden(){island??=load(islandUrl);fountain??=load(fountainUrl);lily??=load(lilyUrl);}
const tau=Math.PI*2,clamp=(v:number)=>Math.max(0,Math.min(1,v)),ease=(v:number)=>{const t=clamp(v);return t*t*(3-2*t);};
function light(c:CanvasRenderingContext2D,p:Point,r:number,col:string){const g=c.createRadialGradient(p.x,p.y,0,p.x,p.y,Math.max(1,r));g.addColorStop(0,col);g.addColorStop(1,'#efffcc00');c.fillStyle=g;c.beginPath();c.arc(p.x,p.y,Math.max(1,r),0,tau);c.fill();}
function title(c:CanvasRenderingContext2D,s:string,p:Point,z:number,col='#fff6ce'){c.font='bold '+z+'px system-ui,sans-serif';c.textAlign='center';c.textBaseline='middle';c.strokeStyle='#112d30';c.lineWidth=4;c.strokeText(s,p.x,p.y);c.fillStyle=col;c.fillText(s,p.x,p.y);}
function sprite(c:CanvasRenderingContext2D,img:HTMLImageElement|undefined,p:Point,h:number){if(!img?.complete||!img.naturalWidth)return;const w=h*img.naturalWidth/img.naturalHeight;c.drawImage(img,p.x-w/2,p.y-h/2,w,h);}
function ring(c:CanvasRenderingContext2D,p:Point,r:number,rot:number,compact:boolean,flat=true){c.save();c.translate(p.x,p.y);if(flat)c.scale(1,.34);c.rotate(rot);
 for(let i=0;i<3;i++){c.strokeStyle=i%2?'#c2eff5':'#f7d48b';c.lineWidth=i%2?2.7:1.5;c.beginPath();c.arc(0,0,Math.max(1,r*(.78+i*.11)),i*.7,i*.7+tau*.94);c.stroke();}
 for(let j=0;j<(compact?8:16);j++){c.rotate(tau/(compact?8:16));c.fillStyle=j%2?'#eff9b0':'#9ce3d5';c.beginPath();c.moveTo(r*.80,0);c.quadraticCurveTo(r*.95,-8,r,0);c.quadraticCurveTo(r*.95,8,r*.80,0);c.fill();}
 c.restore();}
function bloom(c:CanvasRenderingContext2D,p:Point,r:number,q:number,spin:number){
 c.save();c.translate(p.x,p.y);c.rotate(spin);
 const open=ease(q);for(let i=0;i<6;i++){const a=i*tau/6;c.save();c.rotate(a);c.fillStyle=i%2?'#fff0b8':'#fdfde5';c.beginPath();c.moveTo(0,0);c.bezierCurveTo(-r*.37*open,-r*.45,-r*.22,-r*.90*open,0,-r*open);c.bezierCurveTo(r*.22,-r*.90*open,r*.37*open,-r*.45,0,0);c.fill();c.restore();}
 c.globalAlpha*=open;sprite(c,lily,{x:0,y:0},r*1.48*open);c.restore();
}
function jet(c:CanvasRenderingContext2D,a:Point,b:Point,r:number,t:number,compact:boolean,flip=1){
 const curve=(q:number)=>cubic(a,{x:a.x+flip*r*.27,y:a.y-r*.34},{x:b.x-flip*r*.16,y:b.y-r*.1},b,q);
 for(let j=0;j<3;j++){const q=(t+j/3)%1;ribbon(c,curve,q,.30,r*.026,j%2?'#f4ffff':'#7edbe6',compact);const p=curve(q);light(c,p,r*.035,'#f5ffd7a0');}
}
function petals(c:CanvasRenderingContext2D,p:Point,r:number,t:number,compact:boolean){
 for(let i=0;i<(compact?24:55);i++){const q=(i*.173+t*.38)%1,a=i*2.399+t*2.4,rr=r*(.33+q*.86);c.save();c.translate(p.x+Math.cos(a)*rr,p.y+Math.sin(a)*rr*.48-q*r*.67);c.rotate(a+q*5);c.globalAlpha*=Math.sin(q*Math.PI);c.fillStyle=i%3?'#f7e7b2':'#b4ecdc';c.beginPath();c.moveTo(-4,0);c.quadraticCurveTo(0,-5,6,0);c.quadraticCurveTo(0,6,-4,0);c.fill();c.restore();}
}
function arc(c:CanvasRenderingContext2D,a:Point,b:Point,q:number,r:number,compact:boolean,col:string){
 const curve=(t:number)=>cubic(a,{x:a.x+r*.47,y:a.y-r*.58},{x:b.x-r*.26,y:b.y-r*.24},b,t);
 ribbon(c,curve,clamp(q),.65,r*.035,col,compact);if(q<1&&q>0)light(c,curve(q),r*.12,'#effff3cf');
}
export function drawEdenGarden(c:CanvasRenderingContext2D,at:Point,width:number,m:GardenMark,elapsed:number,compact:boolean,reduced:boolean){
 const duration=m.mode==='bank'?GARDEN_BANK_MS:reduced?GARDEN_REDUCED_MS:m.mode==='enter'?GARDEN_ENTER_MS:GARDEN_TAP_MS;
 if(elapsed<0||elapsed>=duration)return;warmEdenGarden();const t=elapsed/duration,fade=ease(t/.07)*(1-ease((t-.92)/.08));
 const w=c.canvas.clientWidth||c.canvas.width||960,h=c.canvas.clientHeight||c.canvas.height||540,r=Math.max(62,Math.min(w*.41,h*.42,width*.44));
 c.save();c.globalAlpha=fade;
 if(m.mode==='bank'){
  const q=reduced?1:ease(t/.72),from=m.from??m.field;arc(c,from,m.field,q,compact?55:80,compact,'#8cf1c6');
  if(q>=1){light(c,m.field,compact?26:46,'#e8ffdcb3');ring(c,m.field,compact?24:40,t*3,compact);title(c,'+'+(m.after-m.before)+'  GARDEN',{x:m.field.x,y:Math.max(18,m.field.y-30)},compact?11:15,'#ceffcf');}c.restore();return;
 }
 const p={x:at.x,y:at.y-r*.04},floor={x:p.x,y:p.y+r*.64};
 const rise=reduced?1:ease(t/.26),flow=reduced?1:ease((t-.20)/.24),release=reduced?1:ease((t-.57)/.27);
 const bg=c.createRadialGradient(p.x,p.y,r*.08,p.x,p.y,Math.max(w,h)*.75);bg.addColorStop(0,'#d5f0c969');bg.addColorStop(.42,'#2b756586');bg.addColorStop(1,'#081c2edb');c.fillStyle=bg;c.fillRect(0,0,w,h);
 light(c,p,r*1.6,'#d7ffda48');c.globalAlpha=fade*rise;ring(c,floor,r*1.18*rise,elapsed*.0011,compact);
 if(m.mode==='enter'){
  // The whole floating sanctuary emerges from the floor, its waterfalls and
  // foreground blossoms then animate independently as it settles into Field.
  const hIsland=Math.min(r*1.72,floor.y-34),center={x:p.x,y:floor.y-hIsland/2};
  c.save();c.beginPath();c.rect(0,floor.y-hIsland*rise,w,hIsland*rise+6);c.clip();sprite(c,island,center,hIsland);c.restore();
  if(flow>0){for(const [x,y,dx,dy] of [[.18,.14,.26,.74],[.46,-.19,.59,.39],[-.30,-.11,-.25,.28]] as const){
   const start={x:p.x+x*hIsland*.5,y:center.y+y*hIsland},end={x:p.x+dx*hIsland*.50,y:center.y+dy*hIsland*.65};
   c.globalAlpha=fade*flow*.90;jet(c,start,end,r*.39,reduced?.7:elapsed*.0013,compact,1);
  }}
  for(let i=0;i<5;i++){const a=i*tau/5+elapsed*.0004,rr=r*.94,f=reduced?1:ease((t-.22-i*.025)/.24);if(f<=0)continue;c.globalAlpha=fade*f;bloom(c,{x:floor.x+Math.cos(a)*rr,y:floor.y+Math.sin(a)*rr*.32},r*.16,f,elapsed*.0004+i);}
  if(release>0){c.globalAlpha=fade*release;arc(c,p,m.field,release,r,compact,'#aaeeca');if(release>=1){light(c,m.field,r*.29,'#e5ffdaa9');ring(c,m.field,r*.25,elapsed*.003,compact);}}
  c.globalAlpha=fade;title(c,'AURA ACTIVE  •  0 / 80',{x:p.x,y:Math.min(h-20,floor.y+r*.16)},compact?13:20);
 }else{
  // Each activation brings the raised fountain into focus. The visible
  // crystal and water ribbons circulate, then resolve only actual outcomes.
  const fountainP={x:p.x,y:p.y+(1-rise)*r*.4};
  sprite(c,fountain,fountainP,r*1.66);
  for(let i=0;i<5;i++){const a=(i-2)*.52,start={x:p.x,y:p.y-r*.38},end={x:p.x+Math.sin(a)*r*.58,y:p.y+r*.40+Math.abs(a)*r*.035};
   c.globalAlpha=fade*flow;jet(c,start,end,r*.79,(reduced?.7:elapsed*.0015)+i*.19,compact,i%2?1:-1);
  }
  for(let i=0;i<4;i++){const a=i*tau/4+elapsed*.001,cP={x:floor.x+Math.cos(a)*r*.85,y:floor.y+Math.sin(a)*r*.34};c.globalAlpha=fade*flow;bloom(c,cP,r*.13,flow,elapsed*.001+i);}
  c.globalAlpha=fade*flow;title(c,'RESERVE '+m.before+' → '+m.after+' / 80',{x:p.x,y:Math.min(h-27,floor.y+r*.11)},compact?13:20);
  const origin={x:p.x,y:p.y-r*.29};
  if(release>0&&m.heal>0&&m.hero){c.globalAlpha=fade;arc(c,origin,m.hero,release,r,compact,'#c1f5b0');if(release>=1){light(c,m.hero,r*.26,'#e6ffb8da');ring(c,m.hero,r*.21,elapsed*.002,compact);title(c,'+'+m.heal+' HP',{x:m.hero.x,y:Math.max(20,m.hero.y-34)},compact?16:23,'#e3ffca');}}
  for(const d of m.discounts()){if(release<=0)continue;c.globalAlpha=fade;arc(c,origin,d.at,release,r,compact,'#9ddcfb');if(release>=1){light(c,d.at,r*.10,'#e7f7ffaa');ring(c,d.at,r*.10,t*5,compact);title(c,'−'+d.amount+' WHITE',{x:d.at.x,y:Math.max(18,d.at.y-25)},compact?11:15,'#defbff');}}
 }
 c.globalAlpha=fade*rise;petals(c,p,r*1.27,t*2.4,compact);c.globalAlpha=fade;
 title(c,'GARDEN OF EDEN',{x:at.x,y:Math.max(24,at.y-r*.99)},Math.max(15,Math.min(28,w*.030)));
 c.restore();
}
