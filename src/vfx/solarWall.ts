import {drawGrokPrimary} from './grokMotion';
import type {Point} from './types';
import type {SpellCue} from './spellShowcase';
import flameArt from './solar-wall-flame.webp';
import sealArt from './solar-wall-seal.webp';

export const SOLAR_WALL_ID='gbr-v2-red-133';
export const SOLAR_WALL_MS=2650;
export const SOLAR_WALL_REDUCED_MS=1000;
export const SOLAR_WALL_HIT_MS=820;
export type SolarWallPenalty={attackDelta:number;healthDelta:number;canceled:boolean};
let flame:HTMLImageElement|undefined;
let seal:HTMLImageElement|undefined;
export function warmSolarWall(){
  if(typeof Image==='undefined')return;
  if(!flame){flame=new Image();flame.decoding='async';flame.src=flameArt;}
  if(!seal){seal=new Image();seal.decoding='async';seal.src=sealArt;}
}
const TAU=Math.PI*2;
const clamp=(n:number)=>Math.max(0,Math.min(1,n));
const smooth=(n:number)=>{const t=clamp(n);return t*t*(3-2*t);};
const seed=(n:number)=>{const v=Math.sin(n*127.1+311.7)*43758.5453;return v-Math.floor(v);};
const base={cardId:SOLAR_WALL_ID,glow:'#ff651c',accent:'#ffca56',core:'#fff4c2',motif:'fire',signature:'bind',scale:1.2,seed:133,delay:0} as const;

export function planSolarWall(own:Point|null,enemy:Point|null,width:number):SpellCue[]{
  const at=own&&enemy?{x:(own.x+enemy.x)/2,y:(own.y+enemy.y)/2}:own??enemy;
  return at?[{...base,kind:'wave',cinematic:'solarWall',at,width}]:[];
}
export function planSolarWallPenalty(at:Point,penalty:SolarWallPenalty,from?:Point|null):SpellCue{
  return {...base,kind:'veil',cinematic:'solarWallHit',at,from:from??undefined,solarWallPenalty:penalty,scale:.85};
}
export const solarWallActive=(state:{phase:string;turnNumber:number;gbrRedSolarWallUntil?:number}) =>
  state.phase==='PLAYING'&&state.gbrRedSolarWallUntil!==undefined&&state.turnNumber<=state.gbrRedSolarWallUntil;

function disk(ctx:CanvasRenderingContext2D,x:number,y:number,r:number,paint:string|CanvasGradient){
  ctx.beginPath();ctx.arc(x,y,Math.max(.01,r),0,TAU);ctx.fillStyle=paint;ctx.fill();
}
function ring(ctx:CanvasRenderingContext2D,r:number,color:string,width=1){
  ctx.beginPath();ctx.arc(0,0,Math.max(.01,r),0,TAU);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
}
function solarSeal(ctx:CanvasRenderingContext2D,x:number,y:number,r:number,t:number,compact:boolean){
  ctx.save();ctx.translate(x,y);
  const g=ctx.createRadialGradient(0,0,0,0,0,r*1.6);
  g.addColorStop(0,'#fffac6');g.addColorStop(.28,'#ffcb43b0');g.addColorStop(.56,'#f5631675');g.addColorStop(1,'#ff561000');
  disk(ctx,0,0,r*1.6,g);
  const ready=seal?.complete&&seal.naturalWidth;
  if(!ready){
    ring(ctx,r,'#fff0a0',Math.max(1,r*.018));ring(ctx,r*.86,'#ffb649',1.3);ring(ctx,r*.68,'#ffe5a0',1);
    const count=compact?16:28;
    for(let i=0;i<count;i++){
      const a=i/count*TAU+t*.13;
      ctx.save();ctx.rotate(a);
      ctx.beginPath();ctx.moveTo(-r*.026,-r*.97);ctx.quadraticCurveTo(-r*.09,-r*1.12,0,-r*(i%2===0?1.39:1.19));
      ctx.quadraticCurveTo(r*.09,-r*1.12,r*.026,-r*.97);ctx.closePath();
      ctx.fillStyle=i%2===0?'#fff0ae':'#ff9a3f';ctx.fill();ctx.restore();
      if(i%2===0){
        ctx.beginPath();ctx.moveTo(Math.cos(a)*r*.74,Math.sin(a)*r*.74);ctx.lineTo(Math.cos(a)*r*.83,Math.sin(a)*r*.83);ctx.strokeStyle='#fff4ce';ctx.lineWidth=1.2;ctx.stroke();
      }
    }
  }
  // Orbiting engraved rings and radiant lines of the sun inside the large crest.
  for(let i=0;i<3;i++){
    ctx.save();ctx.rotate(t*(i%2?-.8:.8)+i*TAU/3);
    ctx.strokeStyle=i===1?'#fff4c3':'#ffbc6a';ctx.lineWidth=Math.max(1,r*.018);
    ctx.beginPath();ctx.arc(0,0,r*(1.09+i*.065),-.44,.88);ctx.stroke();
    ctx.beginPath();ctx.arc(0,0,r*(1.09+i*.065),Math.PI-.44,Math.PI+.88);ctx.stroke();ctx.restore();
  }
  if(ready&&seal){
    // Keep the embossed illustration still while its surrounding sigils orbit.
    ctx.drawImage(seal,-r*1.42,-r*1.42,r*2.84,r*2.84);
    ctx.restore();return;
  }
  // Fallback: central solar crest: glowing disc, engraved double crown and compass.
  const coin=ctx.createLinearGradient(-r*.6,-r*.55,r*.5,r*.6);
  coin.addColorStop(0,'#fffacc');coin.addColorStop(.3,'#fcb843');coin.addColorStop(.55,'#a94c0e');coin.addColorStop(1,'#ffe6a0');
  disk(ctx,0,0,r*.59,coin);ring(ctx,r*.52,'#fff3b6',r*.013);
  ctx.fillStyle='#652408';ctx.beginPath();ctx.moveTo(-r*.36,r*.23);ctx.lineTo(-r*.42,-r*.17);ctx.lineTo(-r*.19,-r*.035);ctx.lineTo(0,-r*.37);ctx.lineTo(r*.19,-r*.035);ctx.lineTo(r*.42,-r*.17);ctx.lineTo(r*.36,r*.23);ctx.closePath();ctx.fill();
  ctx.strokeStyle='#ffefb6';ctx.lineWidth=r*.018;ctx.stroke();
  ctx.restore();
}

/** Curtain of solar plasma, built analytically (no opaque full-screen video or large atlas). */
export function drawSolarWall(ctx:CanvasRenderingContext2D,at:Point,boardWidth:number,elapsed:number,compact:boolean,reduced:boolean){
  warmSolarWall();
  const textured=Boolean(flame?.complete&&flame.naturalWidth);
  const duration=reduced?SOLAR_WALL_REDUCED_MS:SOLAR_WALL_MS;
  if(elapsed<0||elapsed>=duration)return;
  const t=elapsed/duration,phase=reduced?.48:t;
  const vw=ctx.canvas?.clientWidth||ctx.canvas?.width||960,vh=ctx.canvas?.clientHeight||ctx.canvas?.height||540;
  const w=Math.min(vw*.96,vh*1.65,Math.max(280,boardWidth*1.22));
  const h=Math.min(vh*.40,w*.32),cx=Math.max(w*.5,Math.min(vw-w*.5,at.x)),cy=Math.max(h*.68,Math.min(vh-h*.55,at.y));
  const envelope=reduced?1-smooth((t-.78)/.22):smooth(t/.12)*(1-smooth((t-.88)/.12));
  const rise=reduced?1:smooth((t-.07)/.25);
  ctx.save();ctx.translate(cx,cy);ctx.globalAlpha=envelope;
  const shade=ctx.createRadialGradient(0,0,0,0,0,w*.66);
  shade.addColorStop(0,'#220807dc');shade.addColorStop(.52,'#41130ac0');shade.addColorStop(1,'#14060600');
  ctx.fillStyle=shade;ctx.fillRect(-w*.66,-h*1.6,w*1.32,h*3.2);
  const grok=drawGrokPrimary(ctx,'wall',{x:0,y:-h*.12},w,elapsed,duration,reduced,at);
  const baseY=h*.25;
 if(!grok){
  ctx.save();ctx.translate(0,baseY);ctx.scale(w*.55,h*.45);
  const glow=ctx.createRadialGradient(0,0,0,0,0,1);
  glow.addColorStop(0,'#fff2afcc');glow.addColorStop(.22,'#ffb74499');glow.addColorStop(.55,'#ee3c1160');glow.addColorStop(1,'#ff5b0800');
  disk(ctx,0,0,1,glow);ctx.restore();
  // Ground inscriptions travel outward from the middle, then the vertical flame wall rises.
  const spread=reduced?1:smooth(t/.22),left=-w*.48*spread,right=w*.48*spread;
  ctx.lineCap='round';ctx.lineJoin='round';
  for(const [offset,color,line] of [[0,'#ff5c19',h*.075],[-h*.045,'#ffce54',h*.018],[h*.04,'#ffdb81',h*.009]] as const){
    ctx.strokeStyle=color;ctx.lineWidth=line;ctx.shadowColor='#ff681b';ctx.shadowBlur=compact?6:18;
    ctx.beginPath();ctx.moveTo(left,baseY+offset);ctx.quadraticCurveTo(0,baseY+offset+h*.065,right,baseY+offset);ctx.stroke();
  }
  ctx.shadowBlur=0;
  const sigils=compact?7:11;
  for(let i=0;i<sigils;i++){
    const x=left+(right-left)*i/(sigils-1);
    ctx.save();ctx.translate(x,baseY);ctx.scale(1,.35);ring(ctx,h*.075,'#ffe49b',h*.007);
    ctx.rotate(Math.PI*.25);ctx.strokeStyle='#ffb65a';ctx.lineWidth=h*.01;ctx.strokeRect(-h*.045,-h*.045,h*.09,h*.09);ctx.restore();
  }
  if(rise>0){
    const wallTop=baseY-h*rise;
    const wall=ctx.createLinearGradient(0,wallTop,0,baseY+h*.08);
    wall.addColorStop(0,'#ff9a3d00');wall.addColorStop(.19,'#fa5e1c66');wall.addColorStop(.48,'#ff6a2099');wall.addColorStop(.86,'#ffcc46e0');wall.addColorStop(.98,'#fff9c7');wall.addColorStop(1,'#ff831800');
    ctx.globalAlpha=envelope*(textured?.16:1);
    ctx.beginPath();ctx.moveTo(left,baseY);ctx.lineTo(left,wallTop+h*.16);
    const n=compact?22:44;
    for(let i=0;i<=n;i++){
      const x=left+(right-left)*i/n;
      const tip=wallTop+rise*h*(.12+.15*Math.sin(i*1.4+phase*38)+.12*seed(i));
      const nextX=left+(right-left)*(i+1)/n;
      if(i===0)ctx.lineTo(x,tip);else ctx.quadraticCurveTo(x,tip,(x+Math.min(right,nextX))/2,tip+h*.045);
    }
    ctx.lineTo(right,baseY);ctx.closePath();ctx.fillStyle=wall;ctx.fill();
    // Three layers of flowing hot plasma: dark red silhouettes, gold tongues, white filament cores.
    for(let layer=0;layer<(textured?1:3);layer++){
      const count=compact?14:26;
      for(let i=0;i<count;i++){
        const a=i+layer*113,dx=(right-left)/count,x=left+(i+.5)*dx;
        const sway=Math.sin(phase*22+seed(a+5)*TAU);
        const fh=h*rise*(.48+seed(a)*.52)*(layer===2?.74:1);
        const fw=dx*(1.20+seed(a+1)*.48)*(layer===2?.27:1);
        const y=baseY+layer*h*.014,tipX=x+sway*dx*.9,tipY=y-fh;
        const gradient=ctx.createLinearGradient(x,tipY,x,y);
        gradient.addColorStop(0,'#ffec7600');
        gradient.addColorStop(.24,layer===0?'#e9421980':layer===1?'#ff8a2caa':'#ffd35b90');
        gradient.addColorStop(.68,layer===0?'#ff5419b0':layer===1?'#ffb338cc':'#fff6b5dc');
        gradient.addColorStop(1,layer===0?'#e22b0e':layer===1?'#ff9b24':'#fff9da');
        ctx.beginPath();ctx.moveTo(x-fw*.52,y);
        ctx.bezierCurveTo(x-fw*.85,y-fh*.28,tipX-fw*.34,tipY+fh*.34,tipX,tipY);
        ctx.bezierCurveTo(tipX+fw*.18,tipY+fh*.28,x+fw*.78,y-fh*.32,x+fw*.52,y);
        ctx.closePath();ctx.fillStyle=gradient;ctx.fill();
      }
    }
    if(textured&&flame){
      // Layer the existing authored plasma cutout with varying phase, hot edges and parallax.
      // Image is decoded in advance; vector base above is the cold-cache fallback.
      ctx.save();ctx.globalCompositeOperation='screen';
      for(let layer=0;layer<2;layer++){
        const count=compact?9:16;
        for(let i=0;i<count;i++){
          const k=i+layer*131,x=left+(right-left)*(i+.5+(layer===1?.38:0))/count;
          const breathing=reduced?1:.85+.15*Math.sin(phase*24+k*2.1);
          const height=h*rise*(.89+seed(k+13)*.38)*breathing*(layer===0?1:.88);
          const width=(right-left)/count*(2.45+seed(k+88)*.65);
          ctx.save();ctx.translate(x,baseY+h*.045);ctx.rotate(reduced?0:Math.sin(phase*18+k)*.085);
          ctx.globalAlpha=envelope*(layer===0?.83:.48);
          if(i%2)ctx.scale(-1,1);
          ctx.drawImage(flame,-width/2,-height,width,height);
          ctx.restore();
        }
      }
      ctx.restore();
    }
    ctx.globalAlpha=envelope*(textured?.50:1);
    // Scrolling molten lattice and branching white-hot power filaments.
    ctx.save();ctx.beginPath();ctx.rect(left,wallTop,right-left,h*rise+h*.065);ctx.clip();
    const filaments=compact?17:34;
    for(let i=0;i<filaments;i++){
      const x=left+(right-left)*seed(i+197);
      const lift=(.27+seed(i+300)*.71)*h*rise;
      const y=baseY-h*.05;
      const g=ctx.createLinearGradient(x,y,x,y-lift);g.addColorStop(0,'#fff6c7');g.addColorStop(.35,'#ffdf69bb');g.addColorStop(1,'#ffb75000');
      ctx.beginPath();ctx.moveTo(x,y);
      for(let j=1;j<=9;j++){
        const p=j/9,bend=Math.sin(p*13+phase*35+i)*w*.007*(1+p)+Math.sin(p*6+i)*w*.006;
        ctx.lineTo(x+bend,y-lift*p);
      }
      ctx.strokeStyle=g;ctx.lineWidth=Math.max(.7,w*.0016)*(1+seed(i)*.5);ctx.stroke();
    }
    ctx.restore();
    ctx.globalAlpha=envelope;
  }
  // Crown the wall with a solar invocation; makes this distinct from a plain fire AOE.
  const sealR=Math.min(w*.097,h*.35);
  ctx.globalAlpha=envelope*(reduced?1:smooth((t-.12)/.20));
  solarSeal(ctx,0,baseY-h*.77*rise,sealR,phase,compact);
  ctx.globalAlpha=envelope;
  if(!reduced){
    const count=compact?42:105;
    for(let i=0;i<count;i++){
      const p=(seed(i+201)+phase*(.65+seed(i+77)*.57))%1;
      const x=(seed(i+101)-.5)*w*.96+Math.sin(p*5+i)*w*.026;
      const y=baseY-p*h*(1.05+seed(i+80)*.65);
      const opacity=Math.sin(Math.PI*p)*rise;
      ctx.globalAlpha=envelope*opacity;ctx.strokeStyle=i%4===0?'#fff5bb':'#ff9d41';
      ctx.lineWidth=compact?1:1.3+seed(i+99)*1.6;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+w*.004,y+h*(.015+seed(i+40)*.037));ctx.stroke();
    }
    if(t>.29&&t<.54){
      const q=clamp((t-.29)/.25);
      ctx.globalAlpha=envelope*(1-q)*.60;ctx.strokeStyle='#fff4bd';ctx.lineWidth=Math.max(1,w*.009*(1-q));
      ctx.beginPath();ctx.ellipse(0,baseY,w*.48*(.35+.65*q),h*.19+q*h*.16,0,0,TAU);ctx.stroke();
    }
  }
  }
  const english=typeof document!=='undefined'&&document.documentElement.lang==='en';
  const labelAlpha=reduced?1:smooth((t-.28)/.13);
  ctx.globalAlpha=envelope*labelAlpha;
  const boxW=Math.min(w*.82,Math.max(220,w*.70)),boxH=Math.max(48,w*.073),boxY=Math.min(vh-cy-boxH-6,baseY+h*.40);
  const box=ctx.createLinearGradient(0,boxY,0,boxY+boxH);box.addColorStop(0,'#35130bfa');box.addColorStop(1,'#14080af7');
  ctx.beginPath();ctx.roundRect(-boxW/2,boxY,boxW,boxH,Math.max(6,w*.01));ctx.fillStyle=box;ctx.fill();ctx.strokeStyle='#ffc76c';ctx.lineWidth=1.5;ctx.stroke();
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fff0b4';ctx.font=`900 ${Math.max(14,Math.min(25,w*.035))}px system-ui,sans-serif`;
  ctx.fillText(english?'WALL OF SOLAR LIGHT':'กำแพงแสงดวงตะวัน',0,boxY+boxH*.29,boxW*.94);
  ctx.fillStyle='#ffc88a';ctx.font=`700 ${Math.max(11,Math.min(18,w*.023))}px system-ui,sans-serif`;
  ctx.fillText(english?'Both sides · 3 turns · Attack / Block −4/−4':'ทั้งสองฝ่าย • 3 เทิร์น • โจมตี / Block −4/−4',0,boxY+boxH*.68,boxW*.94);
  ctx.restore();
}

export function drawSolarWallHit(ctx:CanvasRenderingContext2D,at:Point,from:Point|undefined,p:SolarWallPenalty,elapsed:number,compact:boolean,reduced:boolean){
  if(elapsed<0||elapsed>=SOLAR_WALL_HIT_MS)return;
  const t=elapsed/SOLAR_WALL_HIT_MS;
  const fade=smooth(t/.12)*(1-smooth((t-.74)/.26)),r=compact?36:54;
  const en=typeof document!=='undefined'&&document.documentElement.lang==='en';
  ctx.save();ctx.translate(at.x,at.y);ctx.globalAlpha=fade;
  if(!reduced&&from){
    const x=from.x-at.x,y=from.y-at.y;
    const g=ctx.createLinearGradient(x,y,0,0);g.addColorStop(0,'#ff721900');g.addColorStop(.7,'#ffb747');g.addColorStop(1,'#fff5bc');
    ctx.strokeStyle=g;ctx.lineWidth=compact?3:5;ctx.beginPath();ctx.moveTo(x*(1-t),y*(1-t));ctx.quadraticCurveTo(x*.32+Math.sin(t*12)*12,y*.42,0,0);ctx.stroke();
  }
  const burst=ctx.createRadialGradient(0,0,0,0,0,r*(1.3+t*.4));
  burst.addColorStop(0,'#ffd99100');burst.addColorStop(.48,'#ff9b3630');burst.addColorStop(.71,'#ffdf81ba');burst.addColorStop(1,'#ff5c1000');
  disk(ctx,0,0,r*(1.3+t*.4),burst);
  ring(ctx,r*(.83+t*.35),'#ffe09c',2);
  for(let i=0;i<(compact?12:20)&&!reduced;i++){
    const a=i*2.39996,rr=r*(.45+t*.86);ctx.beginPath();ctx.moveTo(Math.cos(a)*rr,Math.sin(a)*rr);ctx.lineTo(Math.cos(a)*(rr+r*.13),Math.sin(a)*(rr+r*.13));ctx.strokeStyle='#ffa54c';ctx.lineWidth=1.7;ctx.stroke();
  }
  const text=`${p.attackDelta}/${p.healthDelta}`,boxW=compact?132:175;
  ctx.beginPath();ctx.roundRect(-boxW/2,-r*.28,boxW,Math.max(30,r*.82),6);ctx.fillStyle='#230b09ec';ctx.fill();ctx.strokeStyle='#ffbf64';ctx.lineWidth=1;ctx.stroke();
  ctx.fillStyle='#ffebb1';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font=`800 ${compact?14:19}px system-ui,sans-serif`;ctx.fillText(text,0,-r*.03,boxW*.94);
  ctx.fillStyle='#ffc08a';ctx.font=`700 ${compact?10:13}px system-ui,sans-serif`;
  ctx.fillText(p.canceled?(en?'CANCELED · UNTAP':'ยกเลิก · Untap'):(en?'SOLAR WALL':'กำแพงแสงดวงตะวัน'),0,r*.28,boxW*.94);
  ctx.restore();
}
