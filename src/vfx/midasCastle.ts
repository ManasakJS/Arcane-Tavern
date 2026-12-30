import {drawGrokPrimary} from './grokMotion';
import type{GameEvent}from '@/engine/events';import type{PlayerId}from '@/engine/types';import type{Point}from './types';import type{SpellCue,SpellAnchors}from './spellShowcase';import{cubic,ribbon}from './cathedralJudgment';
import palace from './midas-castle-palace.webp';import door from './midas-castle-door.webp';import ore from './midas-castle-ore.webp';import large from './midas-castle-large.webp';import miner from './midas-castle-miner.webp';import pick from './midas-castle-pick.webp';
export const MIDAS_CASTLE_ID='dec13-midas-013',CASTLE_ENTER_MS=3670,CASTLE_ROLL_MS=4380,CASTLE_REDUCED_MS=680;
type Roll=Extract<GameEvent,{type:'MIDAS_CASTLE_RESOLVED'}>;type Entry=Extract<GameEvent,{type:'FIELD_PLAYED'}>;
export type MidasCastleMark={mode:'enter'|'roll';field:Point;slots:Point[];small:number;large:number;odds:number;success:boolean};
type Anchors=Pick<SpellAnchors,'board'|'hero'|'field'|'slot'>;
function plan(side:PlayerId,id:string,a:Anchors,m:Omit<MidasCastleMark,'field'|'slots'>,slots:number[]):SpellCue|null{
 const own=a.board(side)??a.hero(side),other=a.board(side==='player'?'ai':'player'),field=a.field?.(id)??own;if(!field)return null;
 const at=own&&other?{x:(own.x+other.x)/2,y:(own.y+other.y)/2}:own??field;
 return{cardId:MIDAS_CASTLE_ID,cinematic:'midasCastle',kind:'ritual',motif:'steel',signature:'invoke',at,width:Math.max(280,a.board(side)?.width??0),scale:1.3,delay:0,seed:13,glow:'#ffbe43',accent:'#ffe6a0',core:'#fff5d4',castleMark:{...m,field,slots:slots.flatMap(i=>{const p=a.slot?.(side,i);return p?[p]:[]})}};
}
export const planMidasCastleEntry=(e:Entry,a:Anchors)=>e.cardId===MIDAS_CASTLE_ID?plan(e.playerId,e.instanceId,a,{mode:'enter',small:0,large:0,odds:0,success:false},[]):null;
export const planMidasCastleRoll=(e:Roll,a:Anchors)=>plan(e.playerId,e.instanceId,a,{mode:'roll',small:e.small,large:e.large,odds:e.odds,success:e.success},e.slots);
export const castleDuration=(mode:MidasCastleMark['mode'],reduced:boolean)=>reduced?CASTLE_REDUCED_MS:mode==='enter'?CASTLE_ENTER_MS:CASTLE_ROLL_MS;
const urls=[palace,door,ore,large,miner,pick];let imgs:HTMLImageElement[]|undefined;
export function warmMidasCastle(){if(typeof Image==='undefined'||imgs)return;imgs=urls.map(src=>{const i=new Image();i.decoding='async';i.src=src;return i;});}
const tau=Math.PI*2,clamp=(v:number)=>Math.max(0,Math.min(1,v)),ease=(v:number)=>{const t=clamp(v);return t*t*(3-2*t);};
function glow(c:CanvasRenderingContext2D,p:Point,r:number,col:string){r=Math.max(1,r);const g=c.createRadialGradient(p.x,p.y,0,p.x,p.y,r);g.addColorStop(0,col);g.addColorStop(1,'#ffd35f00');c.fillStyle=g;c.beginPath();c.arc(p.x,p.y,r,0,tau);c.fill();}
function text(c:CanvasRenderingContext2D,s:string,p:Point,z:number,col='#fff0bd'){c.font='900 '+z+'px system-ui,sans-serif';c.textAlign='center';c.textBaseline='middle';c.strokeStyle='#291a05';c.lineWidth=4;c.strokeText(s,p.x,p.y);c.fillStyle=col;c.fillText(s,p.x,p.y);}
function spr(c:CanvasRenderingContext2D,i:number,p:Point,h:number,a=0,sx=1){const x=imgs?.[i];if(!x?.complete||!x.naturalWidth||h<=0)return;const w=h*x.naturalWidth/x.naturalHeight;c.save();c.translate(p.x,p.y);c.rotate(a);c.scale(sx,1);c.drawImage(x,-w/2,-h/2,w,h);c.restore();}
function doors(c:CanvasRenderingContext2D,p:Point,h:number,open:number){const x=imgs?.[1];if(!x?.complete||!x.naturalWidth)return;const w=h*x.naturalWidth/x.naturalHeight,slim=Math.max(.16,Math.cos(open*1.40));for(const sign of[-1,1]){c.save();c.translate(p.x+sign*w*(.5+.48*open),p.y);c.transform(sign*slim,sign*open*.11,0,1,0,0);spr(c,1,{x:0,y:0},h);c.restore();}}
function wave(c:CanvasRenderingContext2D,p:Point,r:number,ms:number,compact:boolean,color='#ffc144'){for(let j=0;j<(compact?3:5);j++){const a=ms*.003+j*tau/5,curve=(u:number)=>{const angle=a+u*5,rr=r*(1-.48*u);return{x:p.x+Math.cos(angle)*rr,y:p.y+Math.sin(angle)*rr*.35-u*r*.27}};ribbon(c,curve,1,.9,r*.027,color,compact);}}
function worker(c:CanvasRenderingContext2D,p:Point,h:number,ms:number,reduced:boolean){const phase=reduced?0:Math.sin(ms*.016),lift=reduced?0:Math.abs(Math.cos(ms*.016))*h*.04;c.save();c.translate(p.x,p.y-lift);c.rotate(phase*.035);spr(c,4,{x:0,y:0},h);const hand={x:h*.12,y:h*.08};c.save();c.translate(hand.x,hand.y);c.rotate(-.34+phase*.44);spr(c,5,{x:h*.13,y:-h*.16},h*.72);c.restore();c.restore();}
export function drawMidasCastle(c:CanvasRenderingContext2D,at:Point,width:number,m:MidasCastleMark,ms:number,compact:boolean,reduced:boolean){
 const life=castleDuration(m.mode,reduced);if(ms<0||ms>=life)return;warmMidasCastle();const w=c.canvas.clientWidth||c.canvas.width||960,h=c.canvas.clientHeight||c.canvas.height||540,r=Math.min(w*.39,h*.40,Math.max(100,width*.45)),p={x:Math.max(r*.97,Math.min(w-r*.97,at.x)),y:Math.max(r*.94,Math.min(h-r*.94,at.y))},t=ms/life,fade=ease(t/.09)*(1-ease((t-.89)/.11)),rise=reduced?1:ease(ms/750),entry=m.mode==='enter',reveal=reduced?1:ease((ms-(entry?650:2000))/500),open=entry?reveal:m.success?reveal:0;
 c.save();c.globalAlpha=fade;const bg=c.createRadialGradient(p.x,p.y,r*.03,p.x,p.y,Math.max(w,h)*.72);bg.addColorStop(0,'#b4823555');bg.addColorStop(.48,'#48300ba5');bg.addColorStop(1,'#130c08ef');c.fillStyle=bg;c.fillRect(0,0,w,h);
 const grok=drawGrokPrimary(c,'castle',p,Math.min(w*.98,r*3.4),ms,life,reduced,m,1);
 glow(c,p,r*1.40,'#ffc76678');c.globalAlpha=fade*rise;if(!grok)spr(c,0,{x:p.x,y:p.y+(1-rise)*r*.42},r*1.70*rise,0,.87+.13*rise);
 const arch={x:p.x-r*.36,y:p.y+r*.23};c.globalAlpha=fade*rise;glow(c,arch,r*.52,'#fff2bf99');if(!grok)doors(c,arch,r*.69*rise,open);
 if(!grok&&!reduced)wave(c,{x:p.x,y:p.y+r*.54},r*.92,ms,compact);
 if(entry){const q=reduced?1:ease((ms-1880)/760);if(q>0){const dst=m.field,path=(u:number)=>cubic(arch,{x:arch.x+r*.6,y:arch.y-r*.70},{x:dst.x-r*.4,y:dst.y-r*.35},dst,u);c.globalAlpha=fade*(1-ease((ms-2900)/450));ribbon(c,path,q,.61,r*.039,'#ffd575',compact);glow(c,path(q),r*.22,'#fff4b4cc');}}
 else{
 const total=m.small+m.large,n=Math.min(total,10);for(let i=0;i<n;i++){const big=i<m.large,a=i*tau/Math.max(1,n)+ms*.0032,orbit={x:p.x+Math.cos(a)*r*.73,y:p.y+Math.sin(a)*r*.40},q=reduced?1:ease((ms-750-i*35)/1000);if(q<=0)continue;const to=arch,path=(u:number)=>cubic(orbit,{x:orbit.x,y:orbit.y-r*.4},{x:to.x+r*.26,y:to.y-r*.55},to,u),pos=path(q);c.globalAlpha=fade*(1-ease((ms-1860)/330));if(!reduced)ribbon(c,path,q,.52,r*.018,'#dfab52',compact);spr(c,big?3:2,pos,r*(big?.39:.25),ms*.002+i,.82+.18*Math.abs(Math.cos(ms*.005+i)));}
 c.globalAlpha=fade*reveal;glow(c,arch,r*(m.success?.82:.55),m.success?'#fff0a9c0':'#8d3159a4');if(!m.success&&reveal>0&&!reduced)wave(c,arch,r*.54,ms,compact,'#a66caa');
 m.slots.forEach((dst,i)=>{const start=2340+i*110,q=reduced?1:ease((ms-start)/700);if(q<=0)return;const route=(u:number)=>cubic(arch,{x:arch.x+(dst.x-arch.x)*.5,y:arch.y-r*.43},{x:dst.x-(dst.x-arch.x)*.17,y:dst.y-r*.45},dst,u);c.globalAlpha=fade;if(q<1&&!reduced){ribbon(c,route,q,.55,r*.028,'#ffc354',compact);worker(c,route(q),r*.40,ms+i*87,false);}else{const age=reduced?200:ms-start-700,dis=reduced?0:ease((age-350)/650);c.globalAlpha=fade*(1-dis);glow(c,dst,r*.34,'#ffe0a1bd');worker(c,dst,r*.35,age+i*53,reduced);}});
 }
 c.globalAlpha=fade;const ty=Math.max(20,p.y-r*.94);text(c,'MIDAS GOLDEN CASTLE',{x:p.x,y:ty},Math.min(26,Math.max(15,w*.038)));
 if(entry)text(c,'FIELD ESTABLISHED · +20 MOLTEN GOLD',{x:p.x,y:ty+23},compact?11:14);
 else{const suffix=reveal>.3?(m.success?' · SUCCESS':' · FAILED'):'';text(c,m.odds+'% CHANCE'+suffix,{x:p.x,y:ty+23},compact?12:16,m.success||reveal<.3?'#ffe6a0':'#e9b3df');text(c,m.small+' SMALL · '+m.large+' LARGE ORE',{x:p.x,y:Math.min(h-35,p.y+r*.77)},compact?11:14);if(reveal>.3)text(c,m.slots.length+' MINERS SUMMONED',{x:p.x,y:Math.min(h-15,p.y+r*.77+20)},compact?11:14);}
 c.restore();
}
