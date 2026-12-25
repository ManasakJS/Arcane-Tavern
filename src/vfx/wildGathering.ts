import {drawGrokPrimary} from './grokMotion';
import {getRandomCollectibleCards} from '@/engine/cardRegistry';
import type {PlayerId} from '@/engine/types';
import type {Point} from './types';
import type {SpellAnchors,SpellCue} from './spellShowcase';
import mountainArt from './wild-gathering-mountain.webp';
import crestArt from './wild-gathering-crest.webp';
export const WILD_GATHERING_ID='ccr-green-147';
export const WILD_GATHERING_MS=3240;
export const WILD_GATHERING_REDUCED_MS=680;
type Tier='COMMON'|'RARE'|'EPIC';
export type WildGatheringMark={tiers:Tier[];destination:Point};
let mountain:HTMLImageElement|undefined,crest:HTMLImageElement|undefined;
export function warmWildGathering(){
 if(typeof Image==='undefined'||mountain)return;
 mountain=new Image();mountain.decoding='async';mountain.src=mountainArt;
 crest=new Image();crest.decoding='async';crest.src=crestArt;
}
/** Count only the public eligible pool, exactly as the shuffle effect does.
 * No deck contents, chosen card IDs or draw outcomes are read or revealed. */
export function gatheringTiers():Tier[]{
 const pool=getRandomCollectibleCards().filter(d=>d.type==='CREATURE'&&d.color==='GREEN'&&(d.manaCost.colored.GREEN??0)>0&&!d.manaCost.generic&&Object.keys(d.manaCost.colored).length===1);
 return (['COMMON','RARE','EPIC'] as const).flatMap(r=>Array<Tier>(Math.min(4,pool.filter(d=>d.rarity===r).length)).fill(r));
}
export function planWildGathering(side:PlayerId,anchors:Pick<SpellAnchors,'board'|'hero'|'deck'>):SpellCue[]{
 const own=anchors.board(side)??anchors.hero(side),foe=anchors.board(side==='player'?'ai':'player')??anchors.hero(side==='player'?'ai':'player');
 if(!own&&!foe)return [];
 const destination=anchors.deck?.(side);
 // Do not pretend the effect adds cards to the hero or opponent's hand.
 if(!destination)return [];
 const at=own&&foe?{x:(own.x+foe.x)/2,y:(own.y+foe.y)/2}:own??foe!;
 return [{cardId:WILD_GATHERING_ID,cinematic:'wildGathering',kind:'ritual',motif:'vine',signature:'bloom',at,width:Math.max(300,anchors.board(side)?.width??0),scale:1.18,delay:0,seed:147,glow:'#287b4a',accent:'#9df58b',core:'#ffe5a6',wildGathering:{tiers:gatheringTiers(),destination}}];
}
const clamp=(t:number)=>Math.max(0,Math.min(1,t));
const ease=(v:number)=>{const t=clamp(v);return t*t*(3-2*t);};
const tau=Math.PI*2;
const hues:Record<Tier,string>={COMMON:'#d9e7c8',RARE:'#67d4ff',EPIC:'#dc96ff'};
function halo(ctx:CanvasRenderingContext2D,x:number,y:number,r:number,color:string,alpha:number){
 ctx.save();ctx.globalAlpha*=clamp(alpha);const g=ctx.createRadialGradient(x,y,0,x,y,Math.max(1,r));g.addColorStop(0,color);g.addColorStop(1,'#1a492800');ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,Math.max(1,r),0,tau);ctx.fill();ctx.restore();
}
function medallion(ctx:CanvasRenderingContext2D,x:number,y:number,size:number,tier:Tier,opacity:number,card:boolean){
 ctx.save();ctx.globalAlpha*=clamp(opacity);
 halo(ctx,x,y,size*.7,hues[tier]+'a0',.8);
 if(card){ctx.fillStyle='#102a24';ctx.strokeStyle=hues[tier];ctx.lineWidth=2.1;ctx.beginPath();ctx.roundRect(x-size*.32,y-size*.45,size*.64,size*.9,5);ctx.fill();ctx.stroke();}
 if(crest?.complete&&crest.naturalWidth){const d=size*(card ? .72 : 1);ctx.drawImage(crest,x-d/2,y-d/2,d,d);}
 else{ctx.strokeStyle=hues[tier];ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y,size*.28,0,tau);ctx.stroke();}
 ctx.restore();
}
// Time-based deterministic geometry: each scene owns its own motion, not a loop of random frames.
const turn=(n:number)=>n-Math.floor(n);
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const scatter=(i:number)=>turn(Math.sin(i*127.1+311.7)*43758.5453);
function terrainRitual(ctx:CanvasRenderingContext2D,x:number,y:number,r:number,mh:number,elapsed:number,fade:number,compact:boolean){
 const open=ease(elapsed/470),phase=elapsed/1000;
 // Three independently rotating etched rings.
 for(let j=0;j<3;j++){
  const rad=Math.max(1,r*(.65+j*.16)*open),ry=Math.max(1,rad*.26),angle=phase*(j%2?-.9:.72)+j*.41;
  ctx.globalAlpha=fade*(.75-j*.13);ctx.strokeStyle=j===0?'#ffd98d':'#85f5ac';ctx.lineWidth=compact?1.5:2.6;
  ctx.beginPath();ctx.ellipse(x,y,rad,ry,0,angle,angle+tau*.86);ctx.stroke();
  for(let i=0;i<(compact?14:24);i++){
   const a=angle+i*tau/(compact?14:24),px=x+Math.cos(a)*rad,py=y+Math.sin(a)*ry;
   ctx.lineWidth=i%4===0?2.5:1;ctx.beginPath();ctx.moveTo(px,py);ctx.lineTo(x+Math.cos(a)*(rad+6),y+Math.sin(a)*(ry+3));ctx.stroke();
  }
 }
 // Rupture cracks and flying chunks rise from the summoning plane rather than sliding an image.
 if(elapsed<1080){
  const pulse=ease(elapsed/260)*(1-ease((elapsed-700)/380));
  for(let i=0;i<(compact?8:13);i++){
   const angle=i*tau/(compact?8:13),len=r*(.35+.58*scatter(i+9))*open;
   ctx.globalAlpha=fade*pulse;ctx.strokeStyle=i%2?'#6bf596':'#f7e49b';ctx.lineWidth=compact?1.5:2.5;ctx.beginPath();ctx.moveTo(x,y);
   for(let k=1;k<=4;k++){const v=k/4,off=(scatter(i*7+k)-.5)*r*.15;
    ctx.lineTo(x+Math.cos(angle)*len*v+Math.sin(angle)*off*v,y+Math.sin(angle)*len*v*.26+Math.cos(angle)*off*.18);}
   ctx.stroke();
  }
  for(let i=0;i<(compact?10:18);i++){
   const start=110+scatter(i+40)*220,q=clamp((elapsed-start)/(480+scatter(i+12)*240));if(q<=0||q>=1)continue;
   const a=i*2.399,dist=r*(.17+.82*q)*scatter(i+51),px=x+Math.cos(a)*dist,py=y+Math.sin(a)*dist*.24-Math.sin(q*Math.PI)*mh*(.08+scatter(i+23)*.23),sz=3+scatter(i+8)*6;
   ctx.globalAlpha=fade*Math.sin(q*Math.PI);ctx.fillStyle=i%3?'#3d6d4b':'#bee28d';ctx.beginPath();
   ctx.moveTo(px+Math.cos(a+q*4)*sz,py+Math.sin(a+q*4)*sz);ctx.lineTo(px+Math.cos(a+q*4+2.4)*sz,py+Math.sin(a+q*4+2.4)*sz);ctx.lineTo(px+Math.cos(a+q*4+4.7)*sz,py+Math.sin(a+q*4+4.7)*sz);ctx.closePath();ctx.fill();
  }
 }
}
function waterfallMotion(ctx:CanvasRenderingContext2D,left:number,top:number,w:number,h:number,elapsed:number,fade:number,compact:boolean){
 // Normalized against the actual generated art's five visible waterfall channels.
 const falls=[[.508,.417,.015,.175],[.480,.632,-.032,.216],[.282,.680,-.004,.215],[.064,.529,-.015,.181],[.883,.552,.012,.122]] as const;
 for(let j=0;j<falls.length;j++){
  const [sx,sy,dx,dy]=falls[j]!;
  for(let i=0;i<(compact?4:8);i++){
   const q=turn(i/(compact?4:8)+elapsed*(.0011+j*.00005)),spread=(scatter(i*31+j*5)-.5)*.018,px=left+w*(sx+dx*q+spread),py=top+h*(sy+dy*q);
   ctx.globalAlpha=fade*Math.sin(q*Math.PI)*.54;ctx.strokeStyle=i%3===0?'#effff8':'#8ae9dc';ctx.lineWidth=compact?1.1:1.8;ctx.beginPath();ctx.moveTo(px,py);ctx.lineTo(px+w*dx*.12,py+h*(.017+q*.018));ctx.stroke();
  }
  // Animated mist blooms outward from every point where falling water meets the terraces.
  for(let n=0;n<4;n++){
   const v=turn(n/4+elapsed*.001),px=left+w*(sx+dx+(n%2?1:-1)*v*.038),py=top+h*(sy+dy-v*.013);
   ctx.globalAlpha=fade*(1-v)*.35;halo(ctx,px,py,h*(.012+v*.024),'#b5fff2a0',1);
  }
 }
}
// A flock of unidentifiable nature spirits circles the summit; only public rarity marks become cards.
function orbitPoint(x:number,y:number,r:number,mh:number,i:number,n:number,elapsed:number){
 const a=i*tau/Math.max(n,1)+elapsed*.0031,rad=r*(.62+.16*Math.sin(i*1.9+elapsed*.002));
 return {x:x+Math.cos(a)*rad,y:y-mh*.09+Math.sin(a)*mh*.24};
}
export function drawWildGathering(ctx:CanvasRenderingContext2D,at:Point,width:number,mark:WildGatheringMark,elapsed:number,compact:boolean,reduced:boolean){
 warmWildGathering();const duration=reduced?WILD_GATHERING_REDUCED_MS:WILD_GATHERING_MS;if(elapsed<0||elapsed>=duration)return;
 const w=ctx.canvas.clientWidth||ctx.canvas.width||960,h=ctx.canvas.clientHeight||ctx.canvas.height||540;
 const t=elapsed/duration,fade=ease(t/.10)*(1-ease((t-.92)/.08)),rise=reduced?1:ease(elapsed/650);
 const mw=Math.min(w*.96,h*1.17,Math.max(300,width*1.24)),mh=mw*2/3;
 const x=Math.max(mw*.5,Math.min(w-mw*.5,at.x)),y=Math.max(mh*.5,Math.min(h-mh*.5,at.y));
 const bottom=y+mh*.48,r=mw*.42;
 const destination={x:Math.max(14,Math.min(w-14,mark.destination.x)),y:Math.max(14,Math.min(h-14,mark.destination.y))};
 ctx.save();ctx.globalAlpha=fade;
 const shade=ctx.createRadialGradient(x,y,r*.12,x,y,Math.max(w,h)*.76);shade.addColorStop(0,'#72bd4e32');shade.addColorStop(.58,'#11382785');shade.addColorStop(1,'#02150ea6');ctx.fillStyle=shade;ctx.fillRect(0,0,w,h);
 const grok=drawGrokPrimary(ctx,'mountain',{x,y},Math.min(w*.98,mw*1.60),elapsed,duration,reduced,mark,1);
 if(!grok){
 halo(ctx,x,y,r*1.6,'#6acc7175',rise);
 if(!reduced)terrainRitual(ctx,x,bottom-mh*.09,r,mh,elapsed,fade,compact);
 const scale=reduced?1:.68+.32*rise,by=bottom+mh*.62*(1-rise)+(reduced?0:Math.sin(elapsed*.006)*4);
 const ml=x-mw*scale/2,mt=by-mh*scale,aw=mw*scale,ah=mh*scale;
 ctx.globalAlpha=fade*(reduced?1:ease((elapsed-85)/400));
 if(!grok&&mountain?.complete&&mountain.naturalWidth){ctx.drawImage(mountain,ml,mt,aw,ah);}
 if(!reduced&&elapsed>280){
  waterfallMotion(ctx,ml,mt,aw,ah,elapsed,fade*rise,compact);
  const throneX=ml+aw*.547,throneY=mt+ah*.374;
  ctx.globalAlpha=fade*rise;halo(ctx,throneX,throneY,mh*(.10+.04*Math.sin(elapsed*.009)),'#fff59be0',.55);
  for(let i=0;i<(compact?10:20);i++){
   const q=turn(i*.149+elapsed*.00071),a=i*2.399+elapsed*.0018,px=throneX+Math.cos(a)*r*(.09+.91*q),py=throneY+Math.sin(a)*mh*.24*q-mh*.2*q;
   ctx.globalAlpha=fade*rise*Math.sin(q*Math.PI)*.82;ctx.fillStyle=i%3?'#a9fb94':'#ffe5a0';ctx.beginPath();ctx.ellipse(px,py,1.6+q*2,1.3,a,0,tau);ctx.fill();
  }
 }
 }
 ctx.globalAlpha=fade;
 const n=mark.tiers.length,size=Math.max(30,Math.min(compact?48:68,mw*.115));
 let landed=0;
 for(let i=0;i<n;i++){
  const tier=mark.tiers[i]!,group=Math.floor(i/4),idx=i%4;
  const sx=x+(idx-1.5)*Math.min(size*.96,mw*.19),sy=y-mh*.19+group*size*.78;
  const start=530+i*40,launch=1300+i*85,flight=640;
  if(reduced){medallion(ctx,sx,sy,size*.64,tier,1,true);continue;}
  if(elapsed<start)continue;
  const orb=orbitPoint(x,y,r,mh,i,n,Math.min(elapsed,launch));
  if(elapsed<launch){
   const emerge=ease((elapsed-start)/260),px=mix(x,orb.x,emerge),py=mix(y+mh*.05,orb.y,emerge),flap=.55+.45*Math.abs(Math.sin(elapsed*.022+i));
   // Winged spirit silhouette actively flutters until condensed into an anonymous rarity crest.
   ctx.globalAlpha=fade*emerge*.78;ctx.strokeStyle=hues[tier];ctx.lineWidth=compact?1.4:2.1;ctx.beginPath();ctx.moveTo(px-size*.30,py-size*.24*flap);ctx.quadraticCurveTo(px-size*.19,py+size*.08,px,py);ctx.quadraticCurveTo(px+size*.19,py+size*.08,px+size*.30,py-size*.24*flap);ctx.stroke();
   halo(ctx,px,py,size*.42,hues[tier]+'90',.9);medallion(ctx,px,py,size*(.51+.24*emerge),tier,emerge*.92,false);continue;
  }
  const q=clamp((elapsed-launch)/flight);
  if(q>=1){landed++;const hit=elapsed-launch-flight;if(hit<190){ctx.globalAlpha=fade;halo(ctx,destination.x,destination.y,size*.94,hues[tier]+'cc',1-hit/190);const r2=size*(.28+.8*ease(hit/190));ctx.globalAlpha=fade*(1-hit/190);ctx.strokeStyle=hues[tier];ctx.lineWidth=compact?1.4:2.4;ctx.beginPath();ctx.ellipse(destination.x,destination.y,r2,r2*.48,0,0,tau);ctx.stroke();}continue;}
  const f=ease(q),mid={x:(orb.x+destination.x)/2+(group-1)*size,y:Math.min(orb.y,destination.y)-mh*.22};
  const px=(1-f)*(1-f)*orb.x+2*f*(1-f)*mid.x+f*f*destination.x,py=(1-f)*(1-f)*orb.y+2*f*(1-f)*mid.y+f*f*destination.y;
  // Trail actually follows the curve, with a fading segmented tail instead of a static connecting line.
  for(let j=1;j<=5;j++){const u=Math.max(0,f-j*.07),vx=(1-u)*(1-u)*orb.x+2*u*(1-u)*mid.x+u*u*destination.x,vy=(1-u)*(1-u)*orb.y+2*u*(1-u)*mid.y+u*u*destination.y;
   ctx.globalAlpha=fade*Math.sin(q*Math.PI)*(1-j*.18);ctx.strokeStyle=hues[tier];ctx.lineWidth=compact?1.5:3;ctx.beginPath();ctx.moveTo(vx,vy);ctx.lineTo(px,py);ctx.stroke();}
  const flip=ease((q-.08)/.27),sz=size*(1-.51*f);
  ctx.save();ctx.globalAlpha=fade;ctx.translate(px,py);ctx.rotate(Math.sin(q*Math.PI)*.20*(i%2?1:-1));
  // Midair flip: collapse to a narrow edge then rotate outward as a card back.
  ctx.scale(Math.max(.12,Math.abs(Math.cos(flip*Math.PI))),1);
  medallion(ctx,0,0,sz,tier,1,flip>.5);ctx.restore();
 }
 ctx.globalAlpha=fade;ctx.textAlign='center';ctx.textBaseline='middle';
 const font=Math.max(11,Math.min(compact?16:24,w*.028));
 const labelY=Math.min(h-45,bottom+9);
 ctx.font='800 '+font+'px system-ui,sans-serif';ctx.fillStyle='#edffcc';ctx.strokeStyle='#071b13';ctx.lineWidth=4;
 const label='MOUNT OF THE WILD GATHERING';ctx.strokeText(label,x,labelY);ctx.fillText(label,x,labelY);
 ctx.font='800 '+Math.max(10,font*.67)+'px system-ui,sans-serif';
 const count=reduced?n:landed;const detail=count+'/'+n+' CREATURES → DECK';ctx.strokeText(detail,x,labelY+font);ctx.fillText(detail,x,labelY+font);
 ctx.restore();
}
