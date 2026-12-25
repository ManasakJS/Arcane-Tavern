import {drawGrokPrimary} from './grokMotion';
import type {GameEvent} from '@/engine/events';
import type {Point} from './types';
import type {SpellAnchors,SpellCue} from './spellShowcase';
import {ribbon,cubic} from './cathedralJudgment';
import avatarUrl from './blood-army-avatar.webp';
import leftUrl from './blood-army-cape-left.webp';
import rightUrl from './blood-army-cape-right.webp';
import moonUrl from './blood-army-moon.webp';
export const BLOOD_ARMY_ID='black-v2-155';
export const BLOOD_ARMY_MS=4260,BLOOD_ARMY_REDUCED_MS=680;
type BloodEvent=Extract<GameEvent,{type:'BLOOD_ARMY_RESOLVED'}>;
export type BloodArmyMark={hero:Point|null;hpPaid:number;refund:number;summons:{at:Point;attack:number;health:number}[]};
const urls=[avatarUrl,leftUrl,rightUrl,moonUrl];let art:HTMLImageElement[]|undefined;
export function warmBloodArmy(){if(typeof Image==='undefined'||art)return;art=urls.map(src=>{const i=new Image();i.decoding='async';i.src=src;return i;});}
export function planBloodArmy(e:BloodEvent,a:Pick<SpellAnchors,'board'|'hero'|'slot'>):SpellCue|null{
 const own=a.board(e.playerId)??a.hero(e.playerId),foe=a.board(e.playerId==='player'?'ai':'player');if(!own)return null;
 const at=foe?{x:(own.x+foe.x)/2,y:(own.y+foe.y)/2}:own;
 return {cardId:BLOOD_ARMY_ID,cinematic:'bloodArmy',kind:'ritual',motif:'shadow',signature:'invoke',at,width:Math.max(280,a.board(e.playerId)?.width??0),scale:1.32,delay:0,seed:155,glow:'#d51e4d',accent:'#b94eff',core:'#ffdbd5',
 bloodArmyMark:{hero:a.hero(e.playerId),hpPaid:e.hpPaid,refund:e.refund,summons:e.summons.flatMap(s=>{const p=a.slot?.(e.playerId,s.slot);return p?[{at:p,attack:s.attack,health:s.health}]:[]})}};
}
const tau=Math.PI*2,clamp=(v:number)=>Math.max(0,Math.min(1,v)),ease=(v:number)=>{const t=clamp(v);return t*t*(3-2*t);};
function glow(c:CanvasRenderingContext2D,p:Point,r:number,col:string){const g=c.createRadialGradient(p.x,p.y,0,p.x,p.y,Math.max(1,r));g.addColorStop(0,col);g.addColorStop(1,'#27071200');c.fillStyle=g;c.beginPath();c.arc(p.x,p.y,Math.max(1,r),0,tau);c.fill();}
function label(c:CanvasRenderingContext2D,s:string,p:Point,z:number,col='#ffe2ec'){c.font='900 '+z+'px system-ui,sans-serif';c.textAlign='center';c.textBaseline='middle';c.strokeStyle='#320d1c';c.lineWidth=4;c.fillStyle=col;c.strokeText(s,p.x,p.y);c.fillText(s,p.x,p.y);}
function sprite(c:CanvasRenderingContext2D,n:number,p:Point,h:number,angle=0){const a=art?.[n];if(!a?.complete||!a.naturalWidth)return;const w=h*a.naturalWidth/a.naturalHeight;c.save();c.translate(p.x,p.y);c.rotate(angle);c.drawImage(a,-w/2,-h/2,w,h);c.restore();}
function stream(c:CanvasRenderingContext2D,a:Point,b:Point,q:number,r:number,ms:number,compact:boolean,i:number,col='#ed2756'){
 const curve=(u:number)=>{const p=cubic(a,{x:a.x+(i%2?-1:1)*r*.59,y:a.y-r*.52},{x:b.x+(i%2?1:-1)*r*.25,y:b.y-r*.52},b,u),amp=Math.sin(Math.PI*u)*r*.062;return{x:p.x+Math.sin(u*13+ms*.010+i)*amp,y:p.y+Math.cos(u*12-ms*.009+i)*amp*.75};};
 ribbon(c,curve,q,.62,Math.max(3,r*.042),col,compact);
 for(const sign of [-1,1]){const helix=(u:number)=>{const p=curve(u),a=Math.sin(Math.PI*u)*r*.053;return{x:p.x+Math.cos(u*21-ms*.012)*a*sign,y:p.y+Math.sin(u*21-ms*.012)*a*sign};};ribbon(c,helix,q,.55,Math.max(1,r*.012),'#c56aff',compact);}
 const p=curve(q);glow(c,p,r*.19,'#f85a8cba');return p;
}
function vortex(c:CanvasRenderingContext2D,p:Point,r:number,ms:number,compact:boolean){
 for(let i=0;i<(compact?3:6);i++){const phase=ms*.0037+i*tau/(compact?3:6);const curve=(u:number)=>{const a=phase+u*5.6,rr=r*(1-.65*u);return{x:p.x+Math.cos(a)*rr,y:p.y+Math.sin(a)*rr*.43-r*u*.46};};ribbon(c,curve,1,.96,Math.max(1,r*.028),i%2?'#e53a66':'#b052f1',compact);}
}
// Each cape panel attaches independently at a shoulder. Horizontal strips
// deform with trailing cloth waves; hand/head remain stable and unobstructed.
function cape(c:CanvasRenderingContext2D,n:number,p:Point,h:number,ms:number,phase:number,side:number,open:number,reduced:boolean){
 const a=art?.[n];if(!a?.complete||!a.naturalWidth)return;
 const sw=a.naturalWidth,sh=a.naturalHeight,w=h*sw/sh*.39,hh=h*.57,bands=reduced?1:24;
 c.save();c.translate(p.x,p.y);c.rotate(side*(.18*(1-open)+Math.sin(ms*.006+phase)*.09));
 for(let j=0;j<bands;j++){const u=j/bands,sx=Math.floor(sw*u),part=Math.min(sw-sx,Math.ceil(sw/bands)+5),trail=side<0?1-u:u;
  const dy=reduced?0:Math.sin(ms*.011+trail*6+phase)*hh*.067*trail,dx=reduced?0:Math.cos(ms*.009+trail*5+phase)*w*.025*trail;
  c.drawImage(a,sx,0,part,sh,(side<0?-w:0)+w*u+dx,-hh*.08+dy,w*part/sw+2,hh);
 }
 c.restore();
}
function vampire(c:CanvasRenderingContext2D,p:Point,h:number,ms:number,phase:number,reduced:boolean,form:number){
 const step=reduced?0:Math.sin(ms*.010+phase),lift=reduced?0:Math.abs(Math.cos(ms*.012+phase))*h*.025;
 const center={x:p.x,y:p.y-lift};
 c.save();c.translate(center.x,center.y);c.rotate(step*.024);
 cape(c,1,{x:-h*.095,y:-h*.23},h,ms,phase,-1,form,reduced);
 cape(c,2,{x:h*.095,y:-h*.23},h,ms,phase+1.6,1,form,reduced);
 sprite(c,0,{x:0,y:0},h,step*.021);
 glow(c,{x:0,y:-h*.24},h*.19,'#ff436e84');c.restore();
}
export function drawBloodArmy(c:CanvasRenderingContext2D,at:Point,width:number,m:BloodArmyMark,ms:number,compact:boolean,reduced:boolean){
 const life=reduced?BLOOD_ARMY_REDUCED_MS:BLOOD_ARMY_MS;if(ms<0||ms>=life)return;warmBloodArmy();
 const w=c.canvas.clientWidth||c.canvas.width||960,h=c.canvas.clientHeight||c.canvas.height||540,t=ms/life,fade=ease(t/.06)*(1-ease((t-.88)/.12));
 const r=Math.min(w*.38,h*.42,Math.max(105,width*.35)),p={x:Math.max(r*.65,Math.min(w-r*.65,at.x)),y:Math.max(r*.84,Math.min(h-r*.77,at.y))};
 c.save();c.globalAlpha=fade;
 const bg=c.createRadialGradient(p.x,p.y,r*.07,p.x,p.y,Math.max(w,h)*.77);bg.addColorStop(0,'#90244755');bg.addColorStop(.48,'#340c289b');bg.addColorStop(1,'#10061cdb');c.fillStyle=bg;c.fillRect(0,0,w,h);
 const grok=drawGrokPrimary(c,'bloodarmy',p,Math.min(w*.98,r*3.4),ms,life,reduced,m,1);
 const rise=reduced?1:ease(ms/900),moon={x:p.x,y:p.y+r*(.26-.38*rise)},origin={x:p.x,y:p.y+r*.16};
 glow(c,moon,r*1.3,'#da244c95');
 c.globalAlpha=fade*rise*(1-.60*ease((ms-2650)/800));if(!grok)sprite(c,3,moon,r*(1.20+.21*rise),Math.sin(ms*.0015)*.09);
 if(!grok&&!reduced){vortex(c,origin,r*.99,ms,compact);const n=compact?22:48;for(let i=0;i<n;i++){const q=(i*.137+ms*.0011)%1,a=i*2.399+ms*.003+q*4,rr=r*(.26+.74*q);c.globalAlpha=fade*Math.sin(q*Math.PI)*.78;c.fillStyle=i%3?'#fb5278':'#c77cff';c.beginPath();c.ellipse(origin.x+Math.cos(a)*rr,origin.y+Math.sin(a)*rr*.52-q*r*.67,1.5+q*3,1.1,a,0,tau);c.fill();}}
 c.globalAlpha=fade;
 if(m.hero&&m.hpPaid>0&&!reduced&&ms<1350){const q=ease((ms-130)/950);if(q>0)stream(c,m.hero,origin,q,r,ms,compact,0,'#f7284e');}
 const n=m.summons.length,size=Math.max(45,Math.min(r*.84,width/7*(n>=5?1.4:1.65)));
 for(let i=0;i<n;i++){
  const b=m.summons[i]!,launch=1280+i*(n>=5?105:145),q=reduced?1:clamp((ms-launch)/1150);if(q<=0)continue;c.globalAlpha=fade;
  if(q<1){
   const v=ease(q),pos=stream(c,origin,b.at,v,r,ms,compact,i);
   // The blood coalesces progressively into the actual summoned creature.
   c.globalAlpha=fade*ease((q-.1)/.38);vampire(c,pos,size*(.60+.36*v),ms,i*1.3,reduced,ease(q));
  }else{
   const age=reduced?200:ms-launch-1150,dissolve=reduced?0:ease((age-490)/980);
   c.globalAlpha=fade*(1-dissolve);glow(c,b.at,r*.38,'#e84688b1');if(!reduced)vortex(c,b.at,r*.33,ms*1.3+i*91,compact);
   vampire(c,{x:b.at.x,y:b.at.y-size*.23},size,ms,i*1.3,reduced,1);
   c.globalAlpha=fade;if(age>160||reduced)label(c,b.attack+'/'+b.health,{x:b.at.x,y:Math.max(15,b.at.y-size*.86)},compact?11:17,'#ffeaf2');
  }
 }
 if(m.hero&&m.refund>0){const q=reduced?1:ease((ms-2770)/870);if(q>0){c.globalAlpha=fade;if(!reduced)stream(c,origin,m.hero,q,r,ms,compact,2,'#f2a865');if(q>.70)label(c,'+'+m.refund+' HP REFUND',{x:m.hero.x,y:Math.max(17,m.hero.y-54)},compact?11:14,'#ffd0a6');}}
 c.globalAlpha=fade;if(m.hero)label(c,'−'+m.hpPaid+' HP',{x:m.hero.x,y:Math.max(16,Math.min(h-18,m.hero.y-28))},compact?13:19,'#ff93a6');
 label(c,'BLOOD VAMPIRE ARMY',{x:p.x,y:Math.max(18,p.y-r*.82)},Math.min(25,Math.max(14,w*.032)));label(c,n+' BLOOD AVATAR'+(n===1?'':'S')+' SUMMONED',{x:p.x,y:Math.max(42,p.y-r*.82+24)},compact?10:14);
 c.restore();
}
