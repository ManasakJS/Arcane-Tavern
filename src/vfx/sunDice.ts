import {drawGrokPrimary} from './grokMotion';
import type { GameEvent } from '@/engine/events';
import type { Point } from './types';
import type { SpellCue } from './spellShowcase';

export const SUN_DICE_ID = 'gbr-v2-red-135';
export const SUN_DICE_MS = 2400;
export const SUN_DICE_LAND_MS = 1390;
export const SUN_DICE_REDUCED_MS = 900;
export type SunDiceRoll = Extract<GameEvent,{type:'SUN_DICE_ROLLED'}>;
export type DieFace = 1|2|3|4|5|6;
type Vec = [number,number,number];
type Face = {value:DieFace; normal:Vec; u:Vec; v:Vec};
const TAU=Math.PI*2;
const unit=(t:number)=>Math.max(0,Math.min(1,t));
const ease=(t:number)=>{const x=unit(t);return x*x*(3-2*x);};
const out=(t:number)=>1-(1-unit(t))**3;

const faces:Face[]=[
  {value:1,normal:[0,0,1],u:[1,0,0],v:[0,1,0]},
  {value:6,normal:[0,0,-1],u:[-1,0,0],v:[0,1,0]},
  {value:2,normal:[0,-1,0],u:[1,0,0],v:[0,0,1]},
  {value:5,normal:[0,1,0],u:[1,0,0],v:[0,0,-1]},
  {value:3,normal:[1,0,0],u:[0,0,-1],v:[0,1,0]},
  {value:4,normal:[-1,0,0],u:[0,0,1],v:[0,1,0]},
];
const patterns: Record<DieFace, [number,number][]> = {
  1:[[0,0]],2:[[-.5,-.5],[.5,.5]],3:[[-.5,-.5],[0,0],[.5,.5]],
  4:[[-.5,-.5],[.5,-.5],[-.5,.5],[.5,.5]],
  5:[[-.5,-.5],[.5,-.5],[0,0],[-.5,.5],[.5,.5]],
  6:[[-.5,-.55],[.5,-.55],[-.5,0],[.5,0],[-.5,.55],[.5,.55]],
};
export const sunDicePips=(face:DieFace)=>patterns[face];
export const sunDiceOutcome=(face:DieFace,en=false)=> (en?[
  'Destroy top card (draw Legendaries first)','Mark 2 hand cards • 2 turns','Lose 3 minutes if possible',
  'All creatures take 4 damage','All creatures gain permanent +5 ATK','Both heroes take 6 damage',
]:[
  'ทำลายใบบนเด็ค (จั่ว Legendary ก่อน)','สุ่มเผาการ์ดบนมือ 2 ใบ • 2 เทิร์น','ลดเวลาแข่ง 3 นาที หากเวลาเพียงพอ',
  'ครีเชอร์ทุกตัวรับ 4 ดาเมจ','ครีเชอร์ทุกตัว +5 ATK ถาวร','ฮีโร่ทั้งสองฝ่ายรับ 6 ดาเมจ',
])[face-1];

const rotation = (p:Vec,x:number,y:number,z:number):Vec=>{
  const cx=Math.cos(x),sx=Math.sin(x),cy=Math.cos(y),sy=Math.sin(y),cz=Math.cos(z),sz=Math.sin(z);
  const a:Vec=[p[0],p[1]*cx-p[2]*sx,p[1]*sx+p[2]*cx];
  const b:Vec=[a[0]*cy+a[2]*sy,a[1],-a[0]*sy+a[2]*cy];
  return [b[0]*cz-b[1]*sz,b[0]*sz+b[1]*cz,b[2]];
};
const frontAngle:Record<DieFace,[number,number]>={1:[0,0],2:[-Math.PI/2,0],3:[0,-Math.PI/2],4:[0,Math.PI/2],5:[Math.PI/2,0],6:[0,Math.PI]};
export function sunDiceFrontFace(face:DieFace,elapsed:number):DieFace{
  return [...faces].sort((a,b)=>pose(b.normal,face,elapsed)[2]-pose(a.normal,face,elapsed)[2])[0].value;
}
function pose(p:Vec,face:DieFace,elapsed:number):Vec{
  const [x,y]=frontAngle[face];
  const t=out(elapsed/SUN_DICE_LAND_MS);
  // The authoritative rolled face determines the final orientation, not a second PRNG.
  const base=rotation(p,x,y,0);
  return rotation(base,(1-t)*TAU*2.4-.36,(1-t)*TAU*2.8+.43,(1-t)*TAU*.7-.07);
}
export function planSunDiceRoll(event:SunDiceRoll,own:Point|null,foe:Point|null,width:number):SpellCue {
  const at=own&&foe?{x:(own.x+foe.x)/2,y:(own.y+foe.y)/2}:own??foe??{x:0,y:0};
  return {kind:'ritual',cinematic:'sunDice',cardId:SUN_DICE_ID,sunDiceFace:event.face,at,width,
    glow:'#ff6530',accent:'#ffb544',core:'#fff4ba',motif:'fire',signature:'invoke',delay:0,scale:1.25,seed:event.face};
}

const facePoint=(f:Face,u:number,v:number):Vec=>[
  f.normal[0]+f.u[0]*u+f.v[0]*v,
  f.normal[1]+f.u[1]*u+f.v[1]*v,
  f.normal[2]+f.u[2]*u+f.v[2]*v,
];
function path(ctx:CanvasRenderingContext2D,pts:Point[]){
  ctx.beginPath();ctx.moveTo(pts[0].x,pts[0].y);
  for(const p of pts.slice(1))ctx.lineTo(p.x,p.y);ctx.closePath();
}
function ring(ctx:CanvasRenderingContext2D,r:number,color:string,width:number){
  ctx.beginPath();ctx.ellipse(0,0,r,r*.53,0,0,TAU);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
}
function renderCube(ctx:CanvasRenderingContext2D,face:DieFace,elapsed:number,size:number,dy:number){
  const view=(v:Vec)=>pose(v,face,elapsed);
  const project=(p:Vec):Point=>{
    const v=view(p), lens=5.2/(5.2-v[2]);
    return {x:v[0]*size*lens,y:dy+v[1]*size*lens};
  };
  for(const f of faces.map(f=>({f,n:view(f.normal)})).filter(({n})=>n[2]>.025).sort((a,b)=>a.n[2]-b.n[2])){
    const corners=(r:number)=>[[-r,-r],[r,-r],[r,r],[-r,r]].map(([u,v])=>project(facePoint(f.f,u,v)));
    const hull=corners(1),inset=corners(.82);
    const shade=unit(f.n[2]*.65-f.n[1]*.25+.15);
    const grad=ctx.createLinearGradient(hull[0].x,hull[0].y,hull[2].x,hull[2].y);
    grad.addColorStop(0,shade>.62?'#ffd477':'#c57123');
    grad.addColorStop(.13,'#55210e');grad.addColorStop(.37,shade>.62?'#ac4c18':'#702309');
    grad.addColorStop(.72,'#220c0b');grad.addColorStop(1,'#e89437');
    path(ctx,hull);ctx.fillStyle=grad;ctx.fill();ctx.lineJoin='round';ctx.lineWidth=Math.max(1.5,size*.041);ctx.strokeStyle=shade>.62?'#ffe5a0':'#d6943e';ctx.stroke();
    path(ctx,inset);ctx.lineWidth=Math.max(1,size*.014);ctx.strokeStyle='#e2a047';ctx.stroke();
    // Engraved, hot metal: filigree along the bevel and fissures in the dark bronze.
    ctx.save();path(ctx,hull);ctx.clip();
    for(let i=0;i<4;i++){
      const signU=i%2===0?-1:1,signV=i<2?-1:1;
      const uv=[ [.88*signU,.56*signV],[.88*signU,.88*signV],[.56*signU,.88*signV] ];
      const line=uv.map(([u,v])=>project(facePoint(f.f,u,v)));
      ctx.beginPath();ctx.moveTo(line[0].x,line[0].y);line.slice(1).forEach(p=>ctx.lineTo(p.x,p.y));
      ctx.strokeStyle='#ffe0a070';ctx.lineWidth=Math.max(1,size*.022);ctx.stroke();
    }
    for(let i=0;i<10;i++){
      const u=Math.sin(i*4.71+f.f.value)*.73,v=Math.cos(i*6.29+f.f.value)*.73;
      const q=[project(facePoint(f.f,u,v)),project(facePoint(f.f,u+.08,v-.03)),project(facePoint(f.f,u+.15,v+.05))];
      ctx.beginPath();ctx.moveTo(q[0].x,q[0].y);ctx.lineTo(q[1].x,q[1].y);ctx.lineTo(q[2].x,q[2].y);
      ctx.strokeStyle=i%3===0?'#ff9f3c70':'#250a0860';ctx.lineWidth=Math.max(.7,size*.008);ctx.stroke();
    }
    ctx.restore();
    for(const [u,v] of patterns[f.f.value]){
      // Project the engraved pip as a polygon on the die face, so it rotates with the die.
      const pts=Array.from({length:18},(_,i)=>{
        const a=i/18*TAU;return project(facePoint(f.f,u+Math.cos(a)*.135,v+Math.sin(a)*.135));
      });
      path(ctx,pts);ctx.fillStyle='#ffca61';ctx.shadowColor='#ff9b25';ctx.shadowBlur=size*.12;ctx.fill();
      ctx.shadowBlur=0;ctx.lineWidth=Math.max(1,size*.013);ctx.strokeStyle='#ffedb2';ctx.stroke();
      const center=project(facePoint(f.f,u,v));
      const edge=project(facePoint(f.f,u+.09,v));
      const pipRadius=Math.max(1,Math.hypot(edge.x-center.x,edge.y-center.y));
      ctx.save();path(ctx,pts);ctx.clip();
      const heat=ctx.createRadialGradient(center.x,center.y,pipRadius*.1,center.x,center.y,pipRadius*1.55);
      heat.addColorStop(0,'#fff9d2');heat.addColorStop(.48,'#ffd263');heat.addColorStop(1,'#b75a18');
      ctx.fillStyle=heat;ctx.fillRect(center.x-pipRadius*2,center.y-pipRadius*2,pipRadius*4,pipRadius*4);ctx.restore();
    }
  }
}

/** Full-board solar forge ritual; one deterministic animation for all six authoritative outcomes. */
export function drawSunDice(ctx:CanvasRenderingContext2D,at:Point,boardWidth:number,face:DieFace,elapsed:number,compact:boolean,reduced:boolean){
  const duration=reduced?SUN_DICE_REDUCED_MS:SUN_DICE_MS;
  if(elapsed<0||elapsed>=duration)return;
  const t=elapsed/duration;
  const vw=ctx.canvas?.clientWidth||ctx.canvas?.width||960;
  const vh=ctx.canvas?.clientHeight||ctx.canvas?.height||540;
  const w=Math.min(vw*.94,vh*1.42,Math.max(290,boardWidth*1.12));
  const landed=reduced||elapsed>=SUN_DICE_LAND_MS;
  const reveal=reduced?1:ease((elapsed-SUN_DICE_LAND_MS)/140);
  const alpha=reduced?1-ease((t-.8)/.2):ease(t/.10)*(1-ease((t-.88)/.12));
  const r=w*.44,cy=Math.max(w*.3,Math.min(vh-w*.33,at.y));
  const cx=Math.max(w*.45,Math.min(vw-w*.45,at.x));
  ctx.save();ctx.translate(cx,cy);ctx.globalAlpha=alpha;

  const shade=ctx.createRadialGradient(0,0,r*.18,0,0,r*1.22);
  shade.addColorStop(0,'#160704f2');shade.addColorStop(.5,'#381006df');shade.addColorStop(.82,'#66210b55');shade.addColorStop(1,'#520e0000');
  ctx.fillStyle=shade;ctx.fillRect(-r*1.3,-r*1.25,r*2.6,r*2.5);
  const grok=drawGrokPrimary(ctx,'dice',{x:0,y:0},w,elapsed,duration,reduced,at);
  if(!grok){
  ctx.save();ctx.translate(0,w*.13);
  ctx.shadowColor='#ff9a32';ctx.shadowBlur=compact?6:19;
  ring(ctx,r*.92,'#e68029b0',Math.max(2,w*.005));
  ring(ctx,r*.82,'#ffd18d',Math.max(1,w*.003));
  ring(ctx,r*.62,'#f87224b8',Math.max(1,w*.004));
  ctx.shadowBlur=0;
  // Tangential streams of heated plasma circle the solar gate, rather than a flat ring alone.
  if(!reduced){
    ctx.save();ctx.scale(1,.53);ctx.lineCap='round';
    for(let i=0;i<7;i++){
      const a=i*TAU/7+t*2.4;
      const rr=r*(.69+.11*Math.sin(t*TAU+i*1.7));
      const arc=ctx.createLinearGradient(Math.cos(a)*rr,Math.sin(a)*rr,Math.cos(a+.65)*rr,Math.sin(a+.65)*rr);
      arc.addColorStop(0,'#fd4b1000');arc.addColorStop(.42,'#ff5e1dcc');arc.addColorStop(.8,'#ffda70');arc.addColorStop(1,'#fff3b000');
      ctx.strokeStyle=arc;ctx.shadowColor='#ff6320';ctx.shadowBlur=compact?6:16;
      ctx.lineWidth=w*(.009+.003*Math.sin(i));
      ctx.beginPath();ctx.arc(0,0,rr,a,a+.78);ctx.stroke();
      ctx.shadowBlur=0;
      ctx.strokeStyle='#fff0a2c0';ctx.lineWidth=Math.max(1,w*.002);
      ctx.beginPath();ctx.arc(0,0,rr,a+.38,a+.64);ctx.stroke();
    }
    ctx.restore();
  }
  // Rotating solar rays and etched segments establish a board-wide, furnace-like scale.
  for(let i=0;i<24;i++){
    const a=i/24*TAU+(reduced?0:t*.75);
    const x=Math.cos(a),y=Math.sin(a)*.53,k=i%3===0?.99:.88;
    ctx.beginPath();ctx.moveTo(x*r*.84,y*r*.84);ctx.lineTo(x*r*k,y*r*k);
    ctx.strokeStyle=i%3===0?'#fff0b3':'#ffa343';ctx.lineWidth=i%3===0?2:1;ctx.stroke();
  }
  if(!reduced&&landed){
    const q=unit((elapsed-SUN_DICE_LAND_MS)/480);
    ctx.globalAlpha=alpha*(1-q)*.9;ring(ctx,r*(.30+q*1.05),'#ffe0a3',w*.012*(1-q)+1);
    ctx.globalAlpha=alpha;
  }
  ctx.restore();

  if(!reduced){
    const count=compact?25:58;
    for(let i=0;i<count;i++){
      const a=i*2.399963+t*.56;
      const speed=.35+((i*37)%100)/180;
      const phase=(t*1.67*speed+(i*13%100)/100)%1;
      const len=r*(.30+phase*.84);
      const x=Math.cos(a)*len,y=Math.sin(a)*len*.59 - phase*w*.09;
      ctx.globalAlpha=alpha*Math.sin(phase*Math.PI)*.84;
      ctx.strokeStyle=i%3===0?'#fff0b0':'#ff8c30';ctx.lineWidth=1+(i%3)*.6;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-Math.cos(a)*w*.018,y-Math.sin(a)*w*.009+4);ctx.stroke();
    }
    ctx.globalAlpha=alpha;
  }
  }
  const rolling=unit(elapsed/SUN_DICE_LAND_MS);
  const scale=w*(.115+.018*(reduced?1:ease(rolling/.25)));
  const dy=reduced||landed?-w*.065:-w*(.065+.13*Math.abs(Math.sin(rolling*Math.PI*3))*(1-rolling));
  renderCube(ctx,face,reduced?SUN_DICE_LAND_MS:elapsed,scale,dy);
  if(landed){
    ctx.globalAlpha=alpha*reveal;
    const en=typeof document!=='undefined'&&document.documentElement.lang==='en';
    const label=sunDiceOutcome(face,en);
    const labelY=w*.245;
    const plaqueW=w*.78,plaqueH=Math.max(34,w*.086);
    const plaque=ctx.createLinearGradient(0,labelY-plaqueH/2,0,labelY+plaqueH/2);
    plaque.addColorStop(0,'#9d4518');plaque.addColorStop(.18,'#3b1208');plaque.addColorStop(1,'#160806');
    ctx.fillStyle=plaque;ctx.strokeStyle='#f5bb55';ctx.lineWidth=Math.max(1.3,w*.003);
    ctx.beginPath();ctx.roundRect(-plaqueW/2,labelY-plaqueH/2,plaqueW,plaqueH,Math.max(5,w*.012));ctx.fill();ctx.stroke();
    ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillStyle='#fff0b3';ctx.font=`bold ${Math.max(15,w*.036)}px system-ui,sans-serif`;
    ctx.fillText(`${face}  •  ${label}`,0,labelY,plaqueW*.94);
    ctx.fillStyle='#ffdf9a';ctx.font=`bold ${Math.max(12,w*.024)}px system-ui,sans-serif`;
    ctx.fillText(en?'SUN DICE · BOTH SIDES':'ลูกเต๋าดวงอาทิตย์ · ทั้งสองฝ่าย',0,-w*.27,w*.78);
  }
  ctx.restore();
}
