import {drawGrokPrimary} from './grokMotion';
import type {GameEvent} from '@/engine/events';
import type {SpellAnchors,SpellCue} from './spellShowcase';
import type {Point} from './types';
import {cubic,ribbon} from './cathedralJudgment';
import { getCardIllustrationUrl } from '@/components/cardArtRegistry';
import cardBack from './imperial-card.webp';
import die from './gray-v2-die.webp';
import hourglass from './gray-v2-hourglass.webp';
export const JURASSIC_ID='million-year-003',AMBER_ID='million-year-004';
const jurassic = getCardIllustrationUrl(JURASSIC_ID) ?? '';
const amber = getCardIllustrationUrl(AMBER_ID) ?? '';
const egg = getCardIllustrationUrl('million-year-token-dino-egg') ?? '';
type Result=Extract<GameEvent,{type:'MILLION_YEAR_RESOLVED'}>;
type Mode=Result['mode']|'enter';
export type MillionYearMark={mode:Mode; field:Point;hero:Point;deck:Point;hand:Point;graveyard:Point;cards:number;affected?:number;roll?:number;waitingChoice:boolean;time:number;green:number;amber:number;stage?:number;era?:number;bonus?:Result['bonus'];};
type Anchors=Pick<SpellAnchors,'board'|'hero'|'deck'|'field'|'graveyard'|'draw'>;
export const millionYearDuration=(reduced:boolean)=>reduced?2400:4450;
function plan(cardId:string,side:Result['playerId'],instanceId:string|undefined,a:Anchors,mode:Mode,meta?:Result):SpellCue|null{
 const board=a.board(side),hero=a.hero(side)??board,other=a.board(side==='player'?'ai':'player');
 if(!hero||!board)return null;
 const at=other?{x:(board.x+other.x)/2,y:(board.y+other.y)/2}:board;
 return {cardId,cinematic:'millionYear',kind:'ritual',motif:'vine',signature:'invoke',at,width:Math.max(280,board.width),delay:0,scale:1.4,seed:cardId===JURASSIC_ID?303:404,glow:'#66b49b',accent:'#efbe63',core:'#fff5d1',millionYearMark:{mode,field:(instanceId?a.field?.(instanceId):null)??board,hero,deck:a.deck?.(side)??board,hand:a.draw?.(side)??hero,graveyard:a.graveyard?.(side)??hero,cards:meta?.cards??0,affected:meta?.affected,roll:meta?.roll,waitingChoice:!!meta?.waitingChoice,time:meta?.time??0,green:meta?.green??0,amber:meta?.amber??0,stage:meta?.stage,era:meta?.era,bonus:meta?.bonus}};
}
export const planMillionYearEntry=(e:Extract<GameEvent,{type:'FIELD_PLAYED'}>,a:Anchors)=>e.cardId===JURASSIC_ID?plan(e.cardId,e.playerId,e.instanceId,a,'enter'):null;
export const planMillionYearResult=(e:Result,a:Anchors)=>plan(e.cardId,e.playerId,e.instanceId,a,e.mode,e);
export function millionYearSummary(m:MillionYearMark):readonly string[]{
 const affected=(label:string)=>m.affected===undefined?label:`${label} ×${m.affected}`;
 const bonus=m.bonus==='GREEN'?'โบนัส เสียอีก 45 วิ · เร่งไข่ 2 จังหวะ · เขียว +4':m.bonus==='RESIN'?'โบนัส เขียว −10 · +1/+1 ซ้ำ · รับยางไม้':m.bonus==='FEAST'?'โบนัส รับแทะอำพันเอาอาหาร 1 ใบ':undefined;
 switch(m.mode){
 case 'enter':return ['อาณาจักรจูราสสิกเปิดใช้งาน','Tap เพื่อเลือกผลและโบนัส 60%'];
 case 'start':return ['มหาอำพันตื่นขึ้น · 15 ขั้น','ได้รับการ์ดรางวัล 1 ใบ'];
 case 'threshold':return [`อำพันเหลือ ${m.stage??0} ขั้น`,'ความคืบหน้าลดลง'];
 case 'amber-eggs':return [`สับไข่ลงเด็ค ${m.cards} ใบ`,affected('เร่งการฟักไข่')];
 case 'amber-buff':return [`จั่ว ${m.cards} ใบ`,affected('ไดโนเสาร์บนมือ +1/+1')];
 case 'field-time':return [`เสียเวลา ${m.time} วินาที · สับไข่ ${m.cards} ใบ`,affected('เร่งการฟักไข่'),...(bonus?[bonus]:[])];
 case 'field-hand':return [`จ่ายทรัพยากรเขียว ${m.green}`,affected('ไดโนเสาร์บนมือ +1/+1'),...(bonus?[bonus]:[])];
 case 'field-roll':return [`นำอำพันออก ${m.amber} · ทอยได้ ${m.roll}`,m.waitingChoice?'รอเลือกการ์ดพิเศษ':`รับการ์ด ${m.cards} ใบ`,...(bonus?[bonus]:[])];
 case 'field-era':return [['ไทรแอสซิก','จูราสซิก','ครีเทเชียส','กาลเวลาแทรกแซง'][m.era??0],['ลดค่าร่ายเขียว–เทาใบแรก','เลือกไดโนเสาร์รับ +2/+2','สุ่มโจมตีศัตรู 4','ครีเชอร์ไม่มีมานาเทารับ 1'][m.era??0]];
 case 'field-choice':return [`รับการ์ดที่เลือก ${m.cards} ใบ`,'เข้ามือ'];
 }
}
const urls=[jurassic,amber,egg,cardBack,die,hourglass];let imgs:HTMLImageElement[]|undefined;
export function warmMillionYear(){if(typeof Image==='undefined'||imgs)return;imgs=urls.map(src=>{const i=new Image();i.decoding='async';i.src=src;return i;});}
const clamp=(v:number)=>Math.max(0,Math.min(1,v)),smooth=(v:number)=>{const t=clamp(v);return t*t*(3-2*t);};
function sprite(c:CanvasRenderingContext2D,i:number,p:Point,h:number,angle=0,sx=1){const im=imgs?.[i];if(!im?.complete||!im.naturalWidth||h<=0)return;c.save();c.translate(p.x,p.y);c.rotate(angle);c.scale(sx,1);const w=h*im.naturalWidth/im.naturalHeight;c.drawImage(im,-w/2,-h/2,w,h);c.restore();}
function text(c:CanvasRenderingContext2D,s:string,p:Point,z:number){c.font='800 '+z+'px system-ui,sans-serif';c.textAlign='center';c.textBaseline='middle';c.strokeStyle='#121710';c.lineWidth=4;c.strokeText(s,p.x,p.y);c.fillStyle='#fff4cf';c.fillText(s,p.x,p.y);}
function glow(c:CanvasRenderingContext2D,p:Point,r:number,col:string){const g=c.createRadialGradient(p.x,p.y,0,p.x,p.y,Math.max(1,r));g.addColorStop(0,col);g.addColorStop(1,'#edb86b00');c.fillStyle=g;c.beginPath();c.arc(p.x,p.y,r,0,Math.PI*2);c.fill();}
function flow(c:CanvasRenderingContext2D,from:Point,to:Point,q:number,r:number,i:number,compact:boolean){const route=(u:number)=>cubic(from,{x:from.x+(to.x-from.x)*.25+(i%2?1:-1)*r*.23,y:from.y-r*.45},{x:to.x+(i%2?-1:1)*r*.31,y:to.y-r*.23},to,u);ribbon(c,route,q,.46,r*.019,i%2?'#8be8b8':'#f5b951',compact);return route(clamp(q));}
export function drawMillionYear(c:CanvasRenderingContext2D,at:Point,width:number,m:MillionYearMark,ms:number,compact:boolean,reduced:boolean){
 const life=millionYearDuration(reduced);if(ms<0||ms>=life)return;warmMillionYear();
 const w=c.canvas.clientWidth||c.canvas.width||960,h=c.canvas.clientHeight||c.canvas.height||540,r=Math.min(w*.43,h*.36,Math.max(110,width*.43)),p={x:Math.max(r*.95,Math.min(w-r*.95,at.x)),y:Math.max(r*.99,Math.min(h-r*.99,at.y))},t=ms/life;
 const alpha=smooth(t/.07)*(1-smooth((t-.88)/.12)),isField=m.mode==='enter'||m.mode.startsWith('field-'),vis=smooth(ms/(reduced?180:650));
 c.save();c.globalAlpha=alpha;
 const bg=c.createRadialGradient(p.x,p.y,0,p.x,p.y,Math.hypot(w,h)*.66);bg.addColorStop(0,'#324c3788');bg.addColorStop(.50,'#172a20b0');bg.addColorStop(1,'#080e15e8');c.fillStyle=bg;c.fillRect(0,0,w,h);
 // Moving landscape portal; fog and rippling curved strands orbit independently of the source art.
 const grok=drawGrokPrimary(c,isField?'jurassic':'amber',p,Math.min(w*.97,r*3.5),ms,life,reduced,m);
 if(!grok){c.save();c.beginPath();c.ellipse(p.x,p.y-r*.12,r*.86*vis,r*.61*vis,0,0,Math.PI*2);c.clip();c.globalAlpha=alpha*.76;sprite(c,isField?0:1,{x:p.x+Math.sin(ms*.0013)*r*.06,y:p.y-r*.12},r*1.34*(.98+.10*vis));c.restore();}
 if(!grok){glow(c,p,r*1.20,'#a7e9ad40');
 if(!reduced)for(let i=0;i<(compact?5:9);i++){const phase=ms*.0021+i*Math.PI*2/9;const route=(u:number)=>{const a=phase+u*4.7,rr=r*(.98-.46*u);return{x:p.x+Math.cos(a)*rr,y:p.y-r*.14+Math.sin(a)*rr*.66-u*r*.10};};ribbon(c,route,1,.85,r*.015,i%2?'#8ef0b8':'#ffc46c',compact);const dot=route(.96);glow(c,dot,r*.064,'#ffdc8590');}
 }
 const origin={x:p.x,y:p.y-r*.04},q=reduced?1:smooth((ms-560)/780),q2=reduced?1:smooth((ms-900)/800);
 const travel=(from:Point,to:Point,count:number,symbol:number)=>{for(let i=0;i<Math.min(8,count);i++){const f=reduced?1:smooth((ms-600-i*85)/740);if(f<=0)continue;const dest={x:to.x+(i-(Math.min(8,count)-1)/2)*r*.1,y:to.y};const pos=flow(c,from,dest,f,r,i,compact);if(f<.98)sprite(c,symbol,pos,r*.27,.45*Math.sin(f*Math.PI),.55+.45*Math.abs(Math.cos(f*Math.PI)));}};
 if(m.mode==='enter')travel(origin,m.field,1,3);
 if(m.mode==='start')travel(origin,m.hero,1,5);
 if(m.mode==='threshold'||m.mode==='field-time'||m.mode==='amber-eggs')travel(origin,m.deck,m.cards,m.mode==='threshold'?3:2);
 if(m.mode==='field-time'||m.mode==='amber-eggs'){if((m.affected??0)>0)for(const [i,dst] of (m.mode==='field-time'?[m.field]:[m.deck,m.hand,m.field]).entries())flow(c,origin,dst,q2,r,i,compact);}
 if(m.mode==='field-hand'||m.mode==='amber-buff'){if(m.cards)travel(m.deck,m.hand,m.cards,3);travel(origin,m.hand,m.affected??0,3);}
 if(m.mode==='field-roll'){travel(m.graveyard,origin,m.amber,3);if(q>0){sprite(c,4,{x:p.x,y:p.y-r*.05},r*.58,(1-q)*Math.PI*3,Math.max(.2,Math.abs(Math.cos((1-q)*Math.PI*3))));if(q>.92)text(c,String(m.roll),{x:p.x,y:p.y-r*.05},Math.min(44,r*.29));if(m.cards)travel(origin,m.hand,m.cards,3);}}
 if(m.mode==='field-choice')travel(origin,m.hand,m.cards,3);
 const show=reduced?1:smooth((ms-1250)/350);c.globalAlpha=alpha*show;
 const lines=millionYearSummary(m),font=Math.max(13,Math.min(19,w/26,r*.12)),panelW=Math.min(w-20,Math.max(270,r*2.03)),panelH=font*(lines.length+1)*1.52;
 const y=Math.max(panelH/2+8,Math.min(h-panelH/2-8,p.y+r*.66));
 c.fillStyle='#101b16e8';c.fillRect(p.x-panelW/2,y-panelH/2,panelW,panelH);c.strokeStyle='#dcb671';c.lineWidth=1;c.strokeRect(p.x-panelW/2,y-panelH/2,panelW,panelH);
 text(c,isField?'JURASSIC KINGDOM':'ANCIENT AMBER',{x:p.x,y:y-panelH/2+font*.83},font);
 lines.forEach((line,i)=>text(c,line,{x:p.x,y:y-panelH/2+font*(2.2+i*1.38)},font));
 c.restore();
}
