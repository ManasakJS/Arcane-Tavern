import {drawGrokPrimary} from './grokMotion';
import type {GameEvent} from '@/engine/events';
import type {Point} from './types';
import type {SpellCue,SpellAnchors} from './spellShowcase';
import {cubic,ribbon} from './cathedralJudgment';
import king from './unclothed-king.webp';import cloak from './unclothed-cloak.webp';import crown from './unclothed-crown.webp';import gem from './unclothed-gem.webp';
export const UNCLOTHED_KING_ID='dec13-midas-048';
export const KING_CAST_MS=3900,KING_TEMP_MS=1500,KING_REDUCED_MS=580;
export type KingMark={mode:'max'|'temporary';amount:number;destination:Point};
export function kingDuration(mode:KingMark['mode'],reduced:boolean){return reduced?KING_REDUCED_MS:mode==='max'?KING_CAST_MS:KING_TEMP_MS;}
export function planUnclothedKing(e:Extract<GameEvent,{type:'KING_MANA_RESOLVED'}>,a:Pick<SpellAnchors,'board'|'hero'>):SpellCue|null{
 const own=a.board(e.playerId)??a.hero(e.playerId),foe=a.board(e.playerId==='player'?'ai':'player');if(!own)return null;
 const dest=a.hero(e.playerId)??own,at=e.mode==='max'&&foe?{x:(own.x+foe.x)/2,y:(own.y+foe.y)/2}:own;
 return{cardId:UNCLOTHED_KING_ID,cinematic:'unclothedKing',kind:'ritual',motif:'steel',signature:'invoke',at,width:Math.max(280,a.board(e.playerId)?.width??0),scale:1.2,delay:0,seed:48,glow:'#ffc146',accent:'#ffe8a7',core:'#fffbe9',kingMark:{mode:e.mode,amount:e.amount,destination:dest}};
}
const urls=[king,cloak,crown,gem];let sprites:HTMLImageElement[]|undefined;
export function warmUnclothedKing(){if(typeof Image==='undefined'||sprites)return;sprites=urls.map(src=>{const i=new Image();i.decoding='async';i.src=src;return i;});}
const tau=Math.PI*2,clamp=(x:number)=>Math.max(0,Math.min(1,x)),ease=(x:number)=>{const t=clamp(x);return t*t*(3-2*t);};
function light(c:CanvasRenderingContext2D,p:Point,r:number,color:string){r=Math.max(1,r);const g=c.createRadialGradient(p.x,p.y,0,p.x,p.y,r);g.addColorStop(0,color);g.addColorStop(1,'#f5c35400');c.fillStyle=g;c.beginPath();c.arc(p.x,p.y,r,0,tau);c.fill();}
function text(c:CanvasRenderingContext2D,s:string,p:Point,z:number){c.font='900 '+z+'px system-ui,sans-serif';c.textAlign='center';c.textBaseline='middle';c.strokeStyle='#291800';c.lineWidth=4;c.strokeText(s,p.x,p.y);c.fillStyle='#ffe8a0';c.fillText(s,p.x,p.y);}
function sprite(c:CanvasRenderingContext2D,i:number,p:Point,h:number,angle=0,sx=1){const a=sprites?.[i];if(!a?.complete||!a.naturalWidth||h<=0)return;const w=h*a.naturalWidth/a.naturalHeight;c.save();c.translate(p.x,p.y);c.rotate(angle);c.scale(sx,1);c.drawImage(a,-w/2,-h/2,w,h);c.restore();}
function silk(c:CanvasRenderingContext2D,p:Point,h:number,ms:number,release:number,reduced:boolean){const a=sprites?.[1];if(!a?.complete||!a.naturalWidth||h<=0)return;const w=h*a.naturalWidth/a.naturalHeight,n=reduced?1:36,sw=a.naturalWidth/n;
 c.save();c.translate(p.x,p.y);c.rotate(release*.62+Math.sin(ms*.004)*.025);
 for(let i=0;i<n;i++){const q=i/n,q2=(i+1)/n,phase=ms*.006-q*7;
 const dx=reduced?0:Math.sin(phase)*w*.02*q,next=reduced?0:Math.sin(ms*.006-q2*7)*w*.02*q2;
 const dy=reduced?0:Math.sin(phase)*h*.05*q;c.drawImage(a,i*sw,0,Math.min(a.naturalWidth-i*sw,sw+1),a.naturalHeight,q*w+dx,-h/2+dy,Math.max(1,(q2-q)*w+next-dx+1),h);}
 c.restore();
}
export function drawUnclothedKing(c:CanvasRenderingContext2D,at:Point,width:number,m:KingMark,ms:number,compact:boolean,reduced:boolean){
 const life=kingDuration(m.mode,reduced);if(ms<0||ms>=life)return;warmUnclothedKing();
 const w=c.canvas.clientWidth||c.canvas.width||960,h=c.canvas.clientHeight||c.canvas.height||540,t=ms/life,alpha=ease(t/.09)*(1-ease((t-.86)/.14));const r=Math.min(w*.39,h*.42,Math.max(90,width*.43));
 const p={x:Math.max(r*.9,Math.min(w-r*.9,at.x)),y:Math.max(r*.93,Math.min(h-r*.93,at.y))},temp=m.mode==='temporary',grow=reduced?1:ease(t/.23),release=reduced?1:ease((t-.30)/.30);
 c.save();c.globalAlpha=alpha;
 const bg=c.createRadialGradient(p.x,p.y,r*.07,p.x,p.y,Math.max(w,h)*.73);bg.addColorStop(0,'#b475324a');bg.addColorStop(.55,'#432708ba');bg.addColorStop(1,'#100805ed');c.fillStyle=bg;c.fillRect(0,0,w,h);
 const grok=drawGrokPrimary(c,'king',p,Math.min(w*.98,r*3.4),ms,life,reduced,m,1);
 if(!grok){
 light(c,p,r*1.27,'#e4ae5873');
 for(let i=0;i<(compact?3:5);i++){const a=ms*.003+i*tau/5,curve=(q:number)=>{const theta=a+q*4.8,rr=r*(.88-.42*q);return{x:p.x+Math.cos(theta)*rr,y:p.y+r*.48+Math.sin(theta)*rr*.29-q*r*.4}};ribbon(c,curve,1,.92,r*.025,'#ffc359',compact);}
 if(!temp){const body={x:p.x-r*.16,y:p.y+(1-grow)*r*.40};
 // The cape peels away in a broad curling arc, trailing the king's movement.
 c.globalAlpha=alpha*grow*(1-release*.5);
 silk(c,{x:body.x-r*.16+release*r*.58,y:body.y+r*.14-release*r*.33},r*1.25*grow,ms,release,reduced);
 c.globalAlpha=alpha*grow;sprite(c,0,body,r*1.55*grow,-Math.sin(ms*.004)*.027*(1-release));
 c.globalAlpha=alpha*release;light(c,{x:p.x+r*.37,y:p.y-r*.10},r*.42,'#fff1b395');sprite(c,2,{x:p.x+r*.37,y:p.y-r*.10},r*.65*release,-.16*Math.sin(ms*.005),.84+.16*Math.cos(ms*.006));}
 else{c.globalAlpha=alpha*grow;light(c,p,r*.9,'#ffe7a7b6');sprite(c,2,p,r*.75*grow,Math.sin(ms*.008)*.09);}
 }
 const count=Math.max(0,Math.min(4,m.amount));
 for(let i=0;i<count;i++){const angle=-Math.PI/2+i*tau/Math.max(1,count),o={x:p.x+Math.cos(angle)*r*.55,y:p.y+Math.sin(angle)*r*.39};const q=reduced?1:ease((t-(temp?.27:.49)-i*.035)/(temp?.38:.26));if(q<=0)continue;const dst=m.destination,curve=(u:number)=>cubic(o,{x:o.x+Math.cos(angle)*r*.5,y:o.y-r*.35},{x:dst.x+(i-1.5)*r*.22,y:dst.y-r*.50},dst,u);const point=curve(q);
 c.globalAlpha=alpha*(q>=.99?.67:1);if(!reduced&&q<1)ribbon(c,curve,q,.38,r*.026,'#ffc346',compact);
 light(c,point,r*.13,'#fff6ba99');sprite(c,3,point,r*.29,ms*.002+i*.5,.68+.32*Math.abs(Math.cos(ms*.006+i))); }
 c.globalAlpha=alpha;const ty=Math.max(18,p.y-r*.94);text(c,temp?'ROYAL MANA ARRIVES':'THE UNCLOTHED KING',{x:p.x,y:ty},Math.min(26,Math.max(14,w*.036)));
 text(c,'+'+m.amount+(temp?' TEMP YELLOW MANA':' MAX YELLOW MANA'),{x:p.x,y:ty+23},compact?12:16);
 c.restore();
}
