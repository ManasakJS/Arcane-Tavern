import {drawGrokPrimary} from './grokMotion';
import type {Point} from './types';
import type {SpellCue} from './spellShowcase';
import sunArt from './hell-sun.webp';

export const HELL_SUN_ID='gbr-v2-red-131';
export const HELL_SUN_MS=2640;
export const HELL_SUN_REDUCED_MS=950;
export const hellSunActive=(state:{phase:string;timeOfDay:string;gbrRedSolarOwner?:string})=>state.phase==='PLAYING'&&state.timeOfDay==='DAY'&&state.gbrRedSolarOwner!==undefined;
export type HellSunRow=Point&{width:number};
let sun:HTMLImageElement|undefined;
export function warmHellSun(){
  if(sun||typeof Image==='undefined')return;
  sun=new Image();sun.decoding='async';sun.src=sunArt;
}
export function planHellSun(own:HellSunRow|null,foe:HellSunRow|null):SpellCue[]{
  const rows=[own,foe].filter((p):p is HellSunRow=>Boolean(p));
  if(!rows.length)return [];
  const at={x:rows.reduce((a,r)=>a+r.x,0)/rows.length,y:rows.reduce((a,r)=>a+r.y,0)/rows.length};
  return [{kind:'wave',cinematic:'hellSun',cardId:HELL_SUN_ID,at,width:Math.max(280,...rows.map(r=>r.width)),hellSunRows:rows,delay:0,signature:'invoke',motif:'fire',glow:'#a21a10',accent:'#ff8a25',core:'#fff2b7',seed:131,scale:1.2}];
}
const clamp=(n:number)=>Math.max(0,Math.min(1,n));
const smooth=(n:number)=>{const t=clamp(n);return t*t*(3-2*t);};
const seed=(n:number)=>{const v=Math.sin(n*127.1+311.7)*43758.5453;return v-Math.floor(v);};
function disc(ctx:CanvasRenderingContext2D,x:number,y:number,r:number,paint:string|CanvasGradient){
  ctx.beginPath();ctx.arc(x,y,Math.max(.01,r),0,Math.PI*2);ctx.fillStyle=paint;ctx.fill();
}
/** A celestial illumination, not a simulated hit. Real Burn events retain their own status cues. */
export function drawHellSun(ctx:CanvasRenderingContext2D,at:Point,width:number,rows:readonly HellSunRow[],elapsed:number,compact:boolean,reduced:boolean){
  warmHellSun();
  const duration=reduced?HELL_SUN_REDUCED_MS:HELL_SUN_MS;
  if(elapsed<0||elapsed>=duration)return;
  const t=elapsed/duration,phase=reduced?.6:t;
  const vw=ctx.canvas?.clientWidth||ctx.canvas?.width||960,vh=ctx.canvas?.clientHeight||ctx.canvas?.height||540;
  const r=Math.min(vw*.35,vh*.31,width*.31),cx=Math.max(r,Math.min(vw-r,at.x));
  const cy=Math.max(r+5,Math.min(vh-r-55,at.y-r*.13));
  const appear=reduced?1:smooth(t/.22),flare=reduced?1:smooth((t-.19)/.22),fade=reduced?1-smooth((t-.71)/.29):smooth(t/.10)*(1-smooth((t-.81)/.19));
  const radius=r*(.38+.62*appear)*(reduced?1:1+.035*Math.sin(phase*8));
  ctx.save();ctx.globalAlpha=fade;
  // Warm eclipse vignette, deliberately translucent so the board remains visible.
  const shade=ctx.createRadialGradient(cx,cy,r*.22,cx,cy,Math.max(vw,vh)*.72);
  shade.addColorStop(0,'#7e190d80');shade.addColorStop(.4,'#48120c77');shade.addColorStop(1,'#14040b8b');
  ctx.fillStyle=shade;ctx.fillRect(0,0,vw,vh);
  const outer=ctx.createRadialGradient(cx,cy,r*.12,cx,cy,r*1.75);
  outer.addColorStop(0,'#fff6bb88');outer.addColorStop(.22,'#ffb33e70');outer.addColorStop(.48,'#eb471b58');outer.addColorStop(.76,'#9c1f1336');outer.addColorStop(1,'#f7410c00');
  ctx.globalAlpha=fade*(.55+.45*flare);disc(ctx,cx,cy,r*1.75,outer);
  // Two broad fans of sunlight, one to each row, including unoccupied slots. No damage labels.
  for(const row of rows){
    const rayAlpha=fade*flare;
    const rowWidth=Math.min(vw*.92,row.width*1.15),dir=row.y>=cy?1:-1;
    const y=row.y+dir*Math.min(vh*.055,28);
    const spread=ctx.createLinearGradient(cx,cy,row.x,y===cy?cy+1:y);
    spread.addColorStop(0,'#ffda6eb0');spread.addColorStop(.42,'#ff773744');spread.addColorStop(1,'#ff4b1715');
    ctx.globalAlpha=rayAlpha*.63;ctx.fillStyle=spread;
    ctx.beginPath();ctx.moveTo(cx-radius*.22,cy);ctx.lineTo(row.x-rowWidth/2,y);ctx.lineTo(row.x+rowWidth/2,y);ctx.lineTo(cx+radius*.22,cy);ctx.closePath();ctx.fill();
    // Soft heat haze and radiant sweep across the entire row (not individual hits).
    const rowGlow=ctx.createLinearGradient(0,y-36,0,y+36);
    rowGlow.addColorStop(0,'#ff500000');rowGlow.addColorStop(.5,'#ffb03b35');rowGlow.addColorStop(1,'#ff310000');
    ctx.globalAlpha=rayAlpha;ctx.fillStyle=rowGlow;ctx.fillRect(row.x-rowWidth/2,y-36,rowWidth,72);
    if(!reduced){
      for(let i=0;i<(compact?6:12);i++){
        const dx=(seed(i+row.y)-.5)*rowWidth,drift=Math.sin(phase*7+i)*rowWidth*.035;
        const px=row.x+dx+drift;
        ctx.strokeStyle=i%3===0?'#ffec9d65':'#ff8e3b40';ctx.lineWidth=1+seed(i+131)*2;
        ctx.globalAlpha=rayAlpha*(.3+seed(i+53)*.6);
        ctx.beginPath();ctx.moveTo(cx+(seed(i+31)-.5)*radius*.7,cy);ctx.lineTo(px,y);ctx.stroke();
      }
    }
  }
  ctx.globalAlpha=fade*appear;
  // Preserve the generated irregular fiery corona, with only a gentle rotation.
  if(drawGrokPrimary(ctx,'hell-sun',{x:cx,y:cy},r*3.7,elapsed,duration,reduced,at)){ /* keep real row lock cues */ }else if(sun?.complete&&sun.naturalWidth){
    ctx.save();ctx.translate(cx,cy);ctx.rotate(reduced?0:phase*.17);ctx.drawImage(sun,-radius,-radius,radius*2,radius*2);ctx.restore();
  }else{
    const core=ctx.createRadialGradient(cx,cy,0,cx,cy,radius);
    core.addColorStop(0,'#2b080d');core.addColorStop(.57,'#93160d');core.addColorStop(.76,'#f66017');core.addColorStop(.84,'#fff19b');core.addColorStop(.94,'#ff6b1a8b');core.addColorStop(1,'#ff230000');disc(ctx,cx,cy,radius,core);
  }
  if(!reduced){
    for(let i=0;i<(compact?18:42);i++){
      const angle=seed(i+77)*Math.PI*2+phase*.3,p=(seed(i+200)+phase*.67)%1,rr=radius*(.77+p*.76);
      const x=cx+Math.cos(angle)*rr,y=cy+Math.sin(angle)*rr;
      ctx.strokeStyle=i%4===0?'#fff0a0':'#ff7029';ctx.globalAlpha=fade*Math.sin(Math.PI*p)*flare;
      ctx.lineWidth=compact?1:1.5;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+Math.cos(angle)*radius*.065,y+Math.sin(angle)*radius*.065);ctx.stroke();
    }
  }
  const en=typeof document!=='undefined'&&document.documentElement.lang==='en';
  const labelW=Math.min(vw*.9,Math.max(220,width*.75)),labelH=Math.max(45,Math.min(76,vw*.067));
  const labelY=Math.min(vh-labelH-8,cy+radius*.83);
  ctx.globalAlpha=fade*(reduced?1:smooth((t-.30)/.17));
  ctx.beginPath();ctx.roundRect(cx-labelW/2,labelY,labelW,labelH,7);ctx.fillStyle='#240a0bea';ctx.fill();ctx.strokeStyle='#ffa649';ctx.lineWidth=1.5;ctx.stroke();
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fff0ab';ctx.font='900 '+Math.max(14,Math.min(27,labelW*.047))+'px system-ui,sans-serif';
  ctx.fillText(en?'SUNLIGHT OF HELL':'แสงตะวันแห่งนรก',cx,labelY+labelH*.30,labelW*.94);
  ctx.fillStyle='#ffd08b';ctx.font='700 '+Math.max(10,Math.min(16,labelW*.026))+'px system-ui,sans-serif';
  ctx.fillText(en?'DAY • Both sides • Locked Burn until night':'กลางวัน • ทั้งสองฝ่าย • Burn ลบไม่ได้จนกลางคืน',cx,labelY+labelH*.70,labelW*.94);
  ctx.restore();
}
