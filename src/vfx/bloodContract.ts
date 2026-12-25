import {drawGrokPrimary} from './grokMotion';
import {BLOOD_CONTRACT} from '@/engine/manorBloodContract';
import type {GameState,PlayerId,TargetRef} from '@/engine/types';
import type {GameEvent} from '@/engine/events';
import type {Point} from './types';
import type {SpellCue,SpellAnchors} from './spellShowcase';
import {ribbon,cubic} from './cathedralJudgment';
import signetUrl from './blood-contract-signet.webp';
import ringUrl from './blood-contract-ring.webp';
import scrollUrl from './blood-contract-scroll.webp';
import waxUrl from './blood-contract-wax.webp';
export const CONTRACT_INTRO_MS=4150,CONTRACT_REDUCED_MS=680,CONTRACT_PULSE_MS=850;
export type ContractPulse={mode:'gain'|'mark';from:Point;to:Point;amount:number;applied:number};
const urls=[signetUrl,ringUrl,scrollUrl,waxUrl];let art:HTMLImageElement[]|undefined;
export function warmBloodContract(){if(typeof Image==='undefined'||art)return;art=urls.map(src=>{const i=new Image();i.decoding='async';i.src=src;return i;});}
// The public authoritative hero/state flag is set before opening hands. Never
// infer a contract from a hidden deck, a private hand, or a cast event.
export function contractOpeningOwners(s:GameState|null,practiceCardId?:string|null):PlayerId[]{
 if(!s||s.phase!=='MULLIGAN'&&practiceCardId!==BLOOD_CONTRACT)return [];
 if(s.phase==='MULLIGAN'&&s.players.player.mulliganDone&&s.players.ai.mulliganDone)return [];
 return (['player','ai'] as const).filter(side=>s.players[side].manorBloodContract===true);
}
function sameTarget(a:TargetRef,b:TargetRef){return a.kind===b.kind&&(a.kind==='HERO'&&b.kind==='HERO'?a.playerId===b.playerId:a.kind==='MINION'&&b.kind==='MINION'?a.instanceId===b.instanceId:false);}
export function contractMarkAmount(e:Extract<GameEvent,{type:'RESOURCE_USED'}>,s:GameState,batch:readonly GameEvent[]){
 if(e.color!=='BLACK'||e.removedByOpponent||!e.target||!s.players[e.playerId].manorBloodContract)return null;
 const i=batch.findIndex(x=>x.id===e.id);if(i<0)return null;
 let applied=0;for(const x of batch.slice(i+1)){if(x.type==='RESOURCE_USED'||x.type==='SPELL_CAST'||x.type==='ABILITY_ACTIVATED'||x.type==='TURN_STARTED')break;
  if(x.type==='STATUS_APPLIED'&&x.status==='bloodMark'&&x.sourcePlayerId===e.playerId&&sameTarget(x.target,e.target))applied+=x.amount;}
 return applied;
}
type Anchors=Pick<SpellAnchors,'hero'|'target'>;
export function planContractGain(e:Extract<GameEvent,{type:'RESOURCE_GAINED'}>,a:Anchors):SpellCue|null{
 if(e.sourceCardId!==BLOOD_CONTRACT||e.amount<=0)return null;const p=a.hero(e.playerId);if(!p)return null;return pulse(p,{mode:'gain',from:p,to:p,amount:e.amount,applied:0});
}
export function planContractUse(e:Extract<GameEvent,{type:'RESOURCE_USED'}>,a:Anchors,applied:number):SpellCue|null{
 const from=a.hero(e.playerId),to=e.target?a.target(e.target):null;if(!from||!to)return null;return pulse(to,{mode:'mark',from,to,amount:e.costPaid,applied});
}
function pulse(at:Point,mark:ContractPulse):SpellCue{return {cardId:BLOOD_CONTRACT,cinematic:'contractPulse',kind:'ritual',motif:'shadow',signature:'invoke',at,width:120,scale:1,delay:0,seed:9,glow:'#dd315d',accent:'#edaa5b',core:'#ffeddb',contractMark:mark};}
const tau=Math.PI*2,clamp=(v:number)=>Math.max(0,Math.min(1,v)),ease=(v:number)=>{const t=clamp(v);return t*t*(3-2*t);};
function glow(c:CanvasRenderingContext2D,p:Point,r:number,col:string){const g=c.createRadialGradient(p.x,p.y,0,p.x,p.y,Math.max(1,r));g.addColorStop(0,col);g.addColorStop(1,'#21091400');c.fillStyle=g;c.beginPath();c.arc(p.x,p.y,Math.max(1,r),0,tau);c.fill();}
function label(c:CanvasRenderingContext2D,s:string,p:Point,z:number,col='#ffe7c7'){c.font='900 '+z+'px system-ui,sans-serif';c.textAlign='center';c.textBaseline='middle';c.lineWidth=4;c.strokeStyle='#2a0b15';c.fillStyle=col;c.strokeText(s,p.x,p.y);c.fillText(s,p.x,p.y);}
function image(c:CanvasRenderingContext2D,n:number,p:Point,h:number,angle=0,sx=1){const a=art?.[n];if(!a?.complete||!a.naturalWidth)return;const w=h*a.naturalWidth/a.naturalHeight;c.save();c.translate(p.x,p.y);c.rotate(angle);c.scale(sx,1);c.drawImage(a,-w/2,-h/2,w,h);c.restore();}
function scroll(c:CanvasRenderingContext2D,p:Point,h:number,open:number,ms:number,compact:boolean,reduced:boolean){
 const a=art?.[2];if(!a?.complete||!a.naturalWidth)return;const sw=a.naturalWidth,sh=a.naturalHeight,w=h*sw/sh;
 const roller=sw*.125,rollerW=w*.125,paperW=w-rollerW*2,extent=Math.max(1,paperW*open);
 c.save();c.translate(p.x,p.y);c.beginPath();c.rect(-extent/2,-h/2,extent,h);c.clip();
 c.drawImage(a,roller,0,sw-roller*2,sh,-paperW/2,-h/2,paperW,h);c.restore();
 // Two independent rollers physically move apart, exposing the parchment.
 for(const sign of [-1,1]){
  const x=p.x+sign*(extent/2+rollerW/2);c.save();c.translate(x,p.y);c.rotate(reduced?0:sign*Math.sin(Math.PI*open)*.09);
  c.drawImage(a,sign<0?0:sw-roller,0,roller,sh,-rollerW/2,-h/2,rollerW,h);c.restore();
  if(!reduced&&open<.98){const curve=(u:number)=>({x:x+Math.sin(Math.PI*u+ms*.008)*h*.04,y:p.y+(u-.5)*h});ribbon(c,curve,1,1,Math.max(1,h*.024),'#ecb47f',compact);}
 }
}
function wreath(c:CanvasRenderingContext2D,p:Point,r:number,ms:number,compact:boolean){
 for(let i=0;i<(compact?3:5);i++){const phase=ms*.0034+i*tau/(compact?3:5);const curve=(u:number)=>{const a=phase+u*5.5,rr=r*(1-.58*u);return{x:p.x+Math.cos(a)*rr,y:p.y+Math.sin(a)*rr*.43-r*u*.22};};ribbon(c,curve,1,.98,Math.max(1,r*.025),i%2?'#d0345b':'#edbd6e',compact);}
}
function stream(c:CanvasRenderingContext2D,a:Point,b:Point,r:number,q:number,ms:number,compact:boolean,col='#ed315c'){
 const path=(u:number)=>{const p=cubic(a,{x:a.x-r*.34,y:a.y-r*.54},{x:b.x+r*.29,y:b.y-r*.37},b,u),amp=Math.sin(Math.PI*u)*r*.055;return{x:p.x+Math.sin(u*12+ms*.008)*amp,y:p.y+Math.cos(u*11-ms*.008)*amp*.7};};
 ribbon(c,path,q,.66,Math.max(2,r*.04),col,compact);
 for(const sign of [-1,1]){const twist=(u:number)=>{const p=path(u),amp=Math.sin(Math.PI*u)*r*.04;return{x:p.x+Math.cos(u*18-ms*.011)*amp*sign,y:p.y+Math.sin(u*18-ms*.011)*amp*sign};};ribbon(c,twist,q,.52,Math.max(1,r*.013),'#ffcd92',compact);}
 glow(c,path(q),r*.17,'#ff799eb6');
}
export function drawContractOpening(c:CanvasRenderingContext2D,w:number,h:number,owners:readonly PlayerId[],ms:number,reduced:boolean,practice=false,visualMark:object=owners){
 const life=reduced?CONTRACT_REDUCED_MS:CONTRACT_INTRO_MS;if(ms<0||ms>=life||owners.length===0)return;warmBloodContract();
 const compact=w<640,r=Math.min(w*.37,h*.38),center={x:w*.50,y:h*.48},t=ms/life,fade=ease(t/.06)*(1-ease((t-.86)/.14));c.save();c.globalAlpha=fade;
 const bg=c.createRadialGradient(center.x,center.y,r*.08,center.x,center.y,Math.max(w,h)*.74);bg.addColorStop(0,'#771b3d72');bg.addColorStop(.44,'#2f0b229d');bg.addColorStop(1,'#10050fbd');c.fillStyle=bg;c.fillRect(0,0,w,h);
 const grok=drawGrokPrimary(c,'contract',center,Math.min(w*.98,r*3.4),ms,life,reduced,visualMark);
 if(!grok){
 const open=reduced?1:ease((ms-210)/880),meet=reduced?1:ease((ms-860)/1150),press=reduced?1:ease((ms-1730)/520),withdraw=reduced?1:ease((ms-2330)/580);
 const parchment={x:center.x,y:center.y+r*.34};
 glow(c,center,r*1.54,'#b51e437f');scroll(c,parchment,r*.75,open,ms,compact,reduced);wreath(c,parchment,r*.97,ms,compact);
 const signet={x:center.x-r*(.65-.54*meet)+r*.29*withdraw,y:center.y-r*.27+r*.46*press-r*.30*withdraw};
 const ring={x:center.x+r*(.66-.19*meet),y:center.y-r*.24-r*.11*Math.sin(meet*Math.PI)};
 c.globalAlpha=fade*ease(ms/410);
 image(c,0,signet,r*.62,-.66+.78*meet-.75*press+.42*withdraw,Math.max(.40,Math.abs(Math.cos(ms*.0016))));
 image(c,1,ring,r*.47,.46-.82*meet+Math.sin(ms*.004)*.13,Math.max(.45,Math.abs(Math.cos(ms*.0019+1))));
 if(ms>950&&!reduced&&ms<2150){const q=ease((ms-950)/870);stream(c,ring,signet,r,q,ms,compact,'#f6b16f');}
 if(ms>=1960||reduced){const stamp={x:parchment.x,y:parchment.y+r*.065};c.globalAlpha=fade*ease((ms-1950)/440);glow(c,stamp,r*.34,'#ff3b60b3');image(c,3,stamp,r*.39,-.07);if(!reduced)wreath(c,stamp,r*.51,ms*1.4,compact);}
 if(!reduced){const n=compact?12:30;for(let i=0;i<n;i++){const q=(i*.153+ms*.0009)%1,a=i*2.399+ms*.0017+q*4,rr=r*(.3+.68*q);c.globalAlpha=fade*Math.sin(q*Math.PI);c.fillStyle=i%3?'#d84a67':'#fbe0a5';c.beginPath();c.ellipse(center.x+Math.cos(a)*rr,center.y+Math.sin(a)*rr*.52-q*r*.55,1.4+2*q,1.1,a,0,tau);c.fill();}}
 }
 c.globalAlpha=fade;label(c,'BLOOD CONTRACT',{x:center.x,y:Math.max(20,center.y-r*.82)},Math.min(27,Math.max(15,w*.036)));
 label(c,practice?'PRACTICE · CONTRACT ACTIVE':owners.length===2?'BOTH PLAYERS · CONTRACT ACTIVE':owners[0]==='player'?'YOUR CONTRACT ACTIVE':'OPPONENT CONTRACT ACTIVE',{x:center.x,y:Math.max(45,center.y-r*.82+25)},compact?11:14);
 if(ms>2160||reduced){label(c,'CORPSES → BLOOD',{x:center.x,y:Math.min(h-45,center.y+r*.83)},compact?15:22,'#ffb9a9');label(c,'4 HP LOST → +2 BLOOD  |  MAX 2 TRIGGERS / TURN',{x:center.x,y:Math.min(h-19,center.y+r*.83+24)},compact?9:13);}
 c.restore();
}
export function drawContractPulse(c:CanvasRenderingContext2D,mark:ContractPulse,ms:number,compact:boolean,reduced:boolean){
 const life=reduced?430:CONTRACT_PULSE_MS;if(ms<0||ms>=life)return;warmBloodContract();const t=ms/life,fade=ease(t/.08)*(1-ease((t-.79)/.21));c.save();c.globalAlpha=fade;
 if(mark.mode==='gain'){glow(c,mark.to,72,'#f944668b');image(c,3,{x:mark.to.x,y:mark.to.y-36},42+Math.sin(t*Math.PI)*12,.06);if(!reduced)wreath(c,mark.to,58,ms,compact);label(c,'+'+mark.amount+' BLOOD',{x:mark.to.x,y:Math.max(15,mark.to.y-68)},compact?12:16,'#ffb9aa');}
 else{const q=reduced?1:ease(t/.70);if(!reduced)stream(c,mark.from,mark.to,86,q,ms,compact);if(q>.65){glow(c,mark.to,58,'#eb396185');image(c,3,mark.to,46,.14);label(c,mark.applied?'BLOOD MARK +'+mark.applied:'NO MARK',{x:mark.to.x,y:Math.max(15,mark.to.y-46)},compact?11:15);} }
 c.restore();
}
