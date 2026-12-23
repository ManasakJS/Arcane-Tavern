import {ANIMAL_GRAVE,FOREST_WRATH,WILD_WRATH} from '@/engine/batchTwenty';
import type {GameState,PlayerId} from '@/engine/types';
import type {GameEvent} from '@/engine/events';
import type {SpellAnchors,SpellCue} from './spellShowcase';
import type {Point} from './types';
import tombArt from './barrow-tomb.webp';
import forestArt from './barrow-forest.webp';
import beastArt from './barrow-beast.webp';
export {ANIMAL_GRAVE as ANIMAL_BARROW_ID};
export const BARROW_MS=3300;
export const BARROW_REDUCED_MS=760;
type Reward=typeof FOREST_WRATH|typeof WILD_WRATH;
export type BarrowResult={side:PlayerId;count:8|16|24;rewards:Reward[]};
export type BarrowMark=BarrowResult&{origin:Point;destination:Point};
let tomb:HTMLImageElement|undefined,forest:HTMLImageElement|undefined,beast:HTMLImageElement|undefined;
export function warmAnimalBarrow(){
 if(typeof Image==='undefined'||tomb)return;
 const load=(src:string)=>{const img=new Image();img.decoding='async';img.src=src;return img;};
 tomb=load(tombArt);forest=load(forestArt);beast=load(beastArt);
}
/** The grave selection is a separate action. Use the public pending choice and actual removed
 * cards event, not the cast itself. Combined bot queues can also contain the original cast. */
export function barrowResolutionEvents(before:GameState,events:readonly GameEvent[]):Map<string,BarrowResult>{
 const result=new Map<string,BarrowResult>();
 let pending=before.pendingBoardKeepChoice?.outcome==='ANIMAL_GRAVE'?before.pendingBoardKeepChoice.playerId:undefined;
 for(const e of events){
  if(e.type==='SPELL_CAST'){if(e.cardId===ANIMAL_GRAVE)pending=e.playerId;else if(e.playerId===pending)pending=undefined;}
  if(e.type==='ABILITY_ACTIVATED'&&e.playerId===pending)pending=undefined;
  if(e.type!=='GRAVEYARD_UPDATED'||e.playerId!==pending||!e.removedCardIds?.length)continue;
  const count=e.removedCardIds.length;if(count!==8&&count!==16&&count!==24)continue;
  const rewards:Reward[]=[];if(count===8||count===24)rewards.push(FOREST_WRATH);if(count===16||count===24)rewards.push(WILD_WRATH);
  result.set(e.id,{side:e.playerId,count,rewards});pending=undefined;
 }
 return result;
}
export function planAnimalBarrow(result:BarrowResult,anchors:Pick<SpellAnchors,'board'|'hero'|'graveyard'|'draw'>):SpellCue|null{
 const own=anchors.board(result.side)??anchors.hero(result.side),other=anchors.board(result.side==='ai'?'player':'ai')??anchors.hero(result.side==='ai'?'player':'ai');
 const origin=anchors.graveyard?.(result.side),destination=anchors.draw?.(result.side)??anchors.hero(result.side);
 if((!own&&!other)||!origin||!destination)return null;
 const at=own&&other?{x:(own.x+other.x)/2,y:(own.y+other.y)/2}:own??other!;
 return {cardId:ANIMAL_GRAVE,cinematic:'animalBarrow',kind:'ritual',motif:'vine',signature:'bloom',at,width:Math.max(320,anchors.board(result.side)?.width??0),scale:1.18,delay:0,seed:149,glow:'#1d6e42',accent:'#b1f6ae',core:'#dfffc4',barrowMark:{...result,origin,destination}};
}
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
const ease=(v:number)=>{const t=clamp(v);return t*t*(3-2*t);};
const tau=Math.PI*2;
function glow(ctx:CanvasRenderingContext2D,x:number,y:number,r:number,color:string,a:number){ctx.save();ctx.globalAlpha*=clamp(a);const g=ctx.createRadialGradient(x,y,0,x,y,Math.max(1,r));g.addColorStop(0,color);g.addColorStop(1,'#194f3600');ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,Math.max(1,r),0,tau);ctx.fill();ctx.restore();}
function rewardIcon(ctx:CanvasRenderingContext2D,reward:Reward,x:number,y:number,size:number,alpha:number,card:boolean){
 ctx.save();ctx.globalAlpha*=clamp(alpha);const isForest=reward===FOREST_WRATH,art=isForest?forest:beast,hue=isForest?'#a9fb7e':'#ffde8e';
 glow(ctx,x,y,size*.85,hue+'a8',.8);
 if(card){ctx.fillStyle='#143626';ctx.strokeStyle=hue;ctx.lineWidth=2.5;ctx.beginPath();ctx.roundRect(x-size*.37,y-size*.48,size*.74,size*.96,6);ctx.fill();ctx.stroke();}
 if(art?.complete&&art.naturalWidth){const d=size*(card ? .77 : 1);ctx.drawImage(art,x-d/2,y-d/2,d,d);}else{ctx.fillStyle=hue;ctx.beginPath();ctx.arc(x,y,size*.25,0,tau);ctx.fill();}
 ctx.restore();
}
function spirit(ctx:CanvasRenderingContext2D,x:number,y:number,size:number,opacity:number){
 ctx.save();ctx.globalAlpha*=clamp(opacity);glow(ctx,x,y,size*1.6,'#bbffbea0',.72);ctx.fillStyle='#c9ffd1';ctx.beginPath();ctx.moveTo(x,y-size*.6);ctx.quadraticCurveTo(x+size*.5,y+size*.15,x,y+size*.6);ctx.quadraticCurveTo(x-size*.5,y+size*.15,x,y-size*.6);ctx.fill();ctx.restore();
}
/** Offering flies from the caster's graveyard into the barrow. Only the confirmed
 * 8/16/24 sacrifice produces the corresponding public reward(s) into the caster's hand. */
export function drawAnimalBarrow(ctx:CanvasRenderingContext2D,at:Point,width:number,mark:BarrowMark,elapsed:number,compact:boolean,reduced:boolean){
 warmAnimalBarrow();const duration=reduced?BARROW_REDUCED_MS:BARROW_MS;if(elapsed<0||elapsed>=duration)return;
 const w=ctx.canvas.clientWidth||ctx.canvas.width||960,h=ctx.canvas.clientHeight||ctx.canvas.height||540;
 const t=elapsed/duration,fade=ease(t/.08)*(1-ease((t-.89)/.11)),rise=reduced?1:ease(elapsed/500);
 const tw=Math.min(w*.96,h*1.12,Math.max(290,width*1.18)),th=tw*2/3;
 const x=Math.max(tw*.5,Math.min(w-tw*.5,at.x)),y=Math.max(th*.5,Math.min(h-th*.5,at.y)),bottom=y+th*.48,r=tw*.43;
 const bounded=(p:Point)=>({x:Math.max(12,Math.min(w-12,p.x)),y:Math.max(12,Math.min(h-12,p.y))});
 const from=bounded(mark.origin),goal=bounded(mark.destination),gate={x,y:y+th*.14};
 ctx.save();ctx.globalAlpha=fade;
 const shade=ctx.createRadialGradient(x,y,r*.12,x,y,Math.max(w,h)*.74);shade.addColorStop(0,'#4e946530');shade.addColorStop(.5,'#163b2a9e');shade.addColorStop(1,'#020b0bd0');ctx.fillStyle=shade;ctx.fillRect(0,0,w,h);
 glow(ctx,x,y,r*1.25,'#8bffac65',rise);
 for(let i=0;i<3;i++){const rad=r*(.55+i*.18)*rise;ctx.globalAlpha=fade*(.7-i*.16);ctx.strokeStyle=i===0?'#d8ffa8':'#79e2ae';ctx.lineWidth=compact?1.5:3;ctx.beginPath();ctx.ellipse(x,bottom-th*.06,Math.max(1,rad),Math.max(1,rad*.23),0,-t*tau+i*.6,-t*tau+i*.6+tau*.9);ctx.stroke();}
 ctx.globalAlpha=fade;
 if(tomb?.complete&&tomb.naturalWidth){const scale=.65+.35*rise;ctx.drawImage(tomb,x-tw*scale/2,bottom-th*scale+th*.19*(1-rise),tw*scale,th*scale);}
 let landed=0;const step=mark.count>16?34:mark.count>8?48:80;
 for(let i=0;i<mark.count;i++){
  const start=500+i*step,flight=620,size=Math.max(10,Math.min(compact?17:26,tw*.044));
  if(reduced){const row=Math.floor(i/8),col=i%8;spirit(ctx,x+(col-3.5)*size*.84,gate.y+row*size*.65,size*.54,1);continue;}
  if(elapsed<start)continue;
  const q=clamp((elapsed-start)/flight);if(q>=1){landed++;if(elapsed<start+flight+100)glow(ctx,gate.x,gate.y,size*2,'#baffc380',1-(elapsed-start-flight)/100);continue;}
  const f=ease(q),mid={x:(from.x+gate.x)/2+(i%5-2)*size*2,y:Math.min(from.y,gate.y)-th*.27};
  const px=(1-f)*(1-f)*from.x+2*f*(1-f)*mid.x+f*f*gate.x,py=(1-f)*(1-f)*from.y+2*f*(1-f)*mid.y+f*f*gate.y;
  ctx.globalAlpha=fade*Math.sin(q*Math.PI)*.7;ctx.strokeStyle='#b6fbc8';ctx.lineWidth=compact?1.5:2.4;ctx.beginPath();ctx.moveTo(from.x,from.y);ctx.quadraticCurveTo(from.x+(mid.x-from.x)*f,from.y+(mid.y-from.y)*f,px,py);ctx.stroke();ctx.globalAlpha=fade;spirit(ctx,px,py,size*(1-.45*f),1);
 }
 const complete=reduced||landed===mark.count;
 if(complete){ctx.globalAlpha=fade;const pulse=reduced?1:Math.max(0,1-Math.abs(elapsed-1960)/350);glow(ctx,gate.x,gate.y,r*.85,'#d1ffbce0',pulse);}
 const icon=Math.max(64,Math.min(compact?110:170,tw*.24)),n=mark.rewards.length;
 for(let i=0;i<n;i++){
  const reward=mark.rewards[i]!,spawn=2040+i*90,launch=2500+i*70,flight=540,sx=x+(i-(n-1)/2)*icon*1.5,sy=y-th*.06;
  if(reduced){rewardIcon(ctx,reward,sx,sy-th*.20,icon*.64,1,true);continue;}
  if(elapsed<spawn||!complete)continue;
  if(elapsed<launch){rewardIcon(ctx,reward,sx,sy,icon,ease((elapsed-spawn)/200),false);continue;}
  const q=clamp((elapsed-launch)/flight);if(q>=1){if(elapsed<launch+flight+180)glow(ctx,goal.x,goal.y,icon*.5,'#d7ffaeb0',1-(elapsed-launch-flight)/180);continue;}
  const f=ease(q),mid={x:(sx+goal.x)/2+(i-(n-1)/2)*icon,y:(sy+goal.y)/2-th*.15};
  rewardIcon(ctx,reward,(1-f)*(1-f)*sx+2*f*(1-f)*mid.x+f*f*goal.x,(1-f)*(1-f)*sy+2*f*(1-f)*mid.y+f*f*goal.y,icon*(1-.60*f),1,true);
 }
 ctx.globalAlpha=fade;ctx.textAlign='center';ctx.textBaseline='middle';const font=Math.max(12,Math.min(compact?17:25,w*.032)),labelY=Math.min(h-62,bottom+2);
 ctx.font='800 '+font+'px system-ui,sans-serif';ctx.fillStyle='#e9ffcb';ctx.strokeStyle='#071a13';ctx.lineWidth=4;
 ctx.strokeText('BARROW OF THE BEASTS',x,labelY);ctx.fillText('BARROW OF THE BEASTS',x,labelY);
 ctx.font='800 '+Math.max(11,font*.67)+'px system-ui,sans-serif';
 const countLabel=(reduced?mark.count:landed)+'/'+mark.count+' CREATURES EXILED';ctx.strokeText(countLabel,x,labelY+font);ctx.fillText(countLabel,x,labelY+font);
 if(complete){const rewardLabel=mark.count===8?'FOREST FLOOR WRATH':mark.count===16?'WILD BEAST WRATH':'BOTH WRATH SPELLS';ctx.strokeText(rewardLabel+' → HAND',x,labelY+font*1.8);ctx.fillText(rewardLabel+' → HAND',x,labelY+font*1.8);}
 ctx.restore();
}
