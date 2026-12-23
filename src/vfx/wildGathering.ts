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
export function drawWildGathering(ctx:CanvasRenderingContext2D,at:Point,width:number,mark:WildGatheringMark,elapsed:number,compact:boolean,reduced:boolean){
 warmWildGathering();const duration=reduced?WILD_GATHERING_REDUCED_MS:WILD_GATHERING_MS;if(elapsed<0||elapsed>=duration)return;
 const w=ctx.canvas.clientWidth||ctx.canvas.width||960,h=ctx.canvas.clientHeight||ctx.canvas.height||540;
 const t=elapsed/duration,fade=ease(t/.10)*(1-ease((t-.89)/.11)),rise=reduced?1:ease(elapsed/650);
 const mw=Math.min(w*.96,h*1.17,Math.max(300,width*1.24)),mh=mw*2/3;
 const x=Math.max(mw*.5,Math.min(w-mw*.5,at.x)),y=Math.max(mh*.5,Math.min(h-mh*.5,at.y));
 const bottom=y+mh*.48,r=mw*.42;
 const destination={x:Math.max(14,Math.min(w-14,mark.destination.x)),y:Math.max(14,Math.min(h-14,mark.destination.y))};
 ctx.save();ctx.globalAlpha=fade;
 const shade=ctx.createRadialGradient(x,y,r*.12,x,y,Math.max(w,h)*.76);shade.addColorStop(0,'#72bd4e32');shade.addColorStop(.58,'#11382785');shade.addColorStop(1,'#02150ea6');ctx.fillStyle=shade;ctx.fillRect(0,0,w,h);
 halo(ctx,x,y,r*1.6,'#6acc7175',rise);
 // Sacred rings open beneath the emerging floating mountain.
 for(let i=0;i<3;i++){const rad=r*(.72+i*.15)*rise;ctx.globalAlpha=fade*(.85-i*.18);ctx.strokeStyle=i===0?'#ffdf90':'#74de82';ctx.lineWidth=compact?1.7:3;ctx.beginPath();ctx.ellipse(x,bottom-mh*.09,Math.max(1,rad),Math.max(1,rad*.24),0,t*tau+i*.55,t*tau+i*.55+tau*.87);ctx.stroke();}
 ctx.globalAlpha=fade;
 if(mountain?.complete&&mountain.naturalWidth){const scale=.66+.34*rise;const by=bottom+mh*.20*(1-rise)+(reduced?0:Math.sin(t*5)*3);ctx.drawImage(mountain,x-mw*scale/2,by-mh*scale,mw*scale,mh*scale);}
 if(!reduced)for(let i=0;i<(compact?14:34);i++){
  const p=(i*.137+t*.72)%1,a=i*2.399+t*1.8;ctx.globalAlpha=fade*Math.sin(p*Math.PI)*.8;ctx.fillStyle=i%3?'#a9fb94':'#ffe5a0';ctx.beginPath();ctx.ellipse(x+Math.cos(a)*r*(.15+p*.8),bottom-p*mh,1.6+p*2,1.3,a,0,tau);ctx.fill();
 }
 ctx.globalAlpha=fade;
 const n=mark.tiers.length,size=Math.max(30,Math.min(compact?48:68,mw*.115)),lanes=3;
 let landed=0;
 for(let i=0;i<n;i++){
  const group=Math.floor(i/4),idx=i%4;
  const sx=x+(idx-1.5)*Math.min(size*.96,mw*.19),sy=y-mh*.19+group*size*.78;
  const start=530+group*120+idx*50,launch=1300+i*85,flight=640;
  if(reduced){medallion(ctx,sx,sy,size*.64,mark.tiers[i]!,1,true);continue;}
  if(elapsed<start)continue;
  if(elapsed<launch){medallion(ctx,sx,sy+Math.sin(t*6+i)*4,size,mark.tiers[i]!,ease((elapsed-start)/200),false);continue;}
  const q=clamp((elapsed-launch)/flight);if(q>=1){landed++;if(elapsed<launch+flight+150)halo(ctx,destination.x,destination.y,size*.85,hues[mark.tiers[i]!]+'bb',1-(elapsed-launch-flight)/150);continue;}
  const f=ease(q),mid={x:(sx+destination.x)/2+(group-(lanes-1)/2)*size,y:(sy+destination.y)/2-mh*.22};
  const px=(1-f)*(1-f)*sx+2*f*(1-f)*mid.x+f*f*destination.x,py=(1-f)*(1-f)*sy+2*f*(1-f)*mid.y+f*f*destination.y;
  ctx.globalAlpha=fade*Math.sin(q*Math.PI)*.7;ctx.strokeStyle=hues[mark.tiers[i]!];ctx.lineWidth=compact?1.5:3;ctx.beginPath();ctx.moveTo(sx,sy);ctx.quadraticCurveTo(sx+(mid.x-sx)*f,sy+(mid.y-sy)*f,px,py);ctx.stroke();
  ctx.globalAlpha=fade;medallion(ctx,px,py,size*(1-.51*f),mark.tiers[i]!,1,q>.12);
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
