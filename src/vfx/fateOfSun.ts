import {drawGrokPrimary} from './grokMotion';
import type {GameEvent} from '@/engine/events';
import type {PlayerId} from '@/engine/types';
import type {Point} from './types';
import type {SpellCue} from './spellShowcase';
import headsArt from './fate-coin-heads.webp';
import tailsArt from './fate-coin-tails.webp';

export const FATE_SUN_ID='gbr-v2-red-134';
export const FATE_SUN_MS=2800;
export const FATE_SUN_LAND_MS=1420;
export const FATE_SUN_REDUCED_MS=1400;
export type CoinFace='heads'|'tails';
export const fateCoinArt:Record<CoinFace,string>={heads:headsArt,tails:tailsArt};
const coinImages:Partial<Record<CoinFace,HTMLImageElement>>={};
/** Warm both faces before the toss without delaying either the result or gameplay. */
export function warmFateCoinArt(){
  if(typeof Image==='undefined')return;
  for(const face of ['heads','tails'] as const){
    if(coinImages[face])continue;
    const image=new Image();image.decoding='async';image.src=fateCoinArt[face];coinImages[face]=image;
  }
}

export type FateSunResult=Extract<GameEvent,{type:'FATE_SUN_RESOLVED'}>;
export type FateCoinOutcome={result:CoinFace;guesses:Record<PlayerId,CoinFace>};
const TAU=Math.PI*2;
const clamp=(x:number)=>Math.max(0,Math.min(1,x));
const smooth=(x:number)=>{const t=clamp(x);return t*t*(3-2*t);};
const other=(side:PlayerId):PlayerId=>side==='player'?'ai':'player';
const oppositeFace=(face:CoinFace):CoinFace=>face==='heads'?'tails':'heads';
export const fateFaceLabel=(face:CoinFace,en=false)=>face==='heads'?(en?'Heads':'หัว'):(en?'Tails':'ก้อย');
export const fateGuessResults=(event:FateCoinOutcome)=>(['player','ai'] as const).map(side=>{
  const correct=event.guesses[side]===event.result;
  return {side,guess:event.guesses[side],correct,target:correct?other(side):side};
});
const angle=(elapsed:number)=>TAU*3.8*(1-clamp(elapsed/FATE_SUN_LAND_MS))**2.4;
export const visibleFateFace=(face:CoinFace,elapsed:number)=>Math.cos(angle(elapsed))>=0?face:oppositeFace(face);
export function planFateSun(event:FateSunResult,own:Point|null,foe:Point|null,width:number):SpellCue{
  const at=own&&foe?{x:(own.x+foe.x)/2,y:(own.y+foe.y)/2}:own??foe??{x:0,y:0};
  return {kind:'ritual',cinematic:'fateSun',cardId:FATE_SUN_ID,fateCoin:{result:event.result,guesses:{...event.guesses}},at,width,
    delay:0,glow:'#ff762f',accent:'#f9bf53',core:'#ffefaa',motif:'fire',signature:'invoke',scale:1.25,seed:event.result==='heads'?134:135};
}
function circle(ctx:CanvasRenderingContext2D,r:number,fill?:string|CanvasGradient,stroke?:string,width=1){
  ctx.beginPath();ctx.arc(0,0,r,0,TAU);if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
}
function faceCoin(ctx:CanvasRenderingContext2D,r:number,face:CoinFace,t:number,compact:boolean,en:boolean){
  warmFateCoinArt();
  const art=coinImages[face];
  if(art?.complete&&art.naturalWidth){
    ctx.shadowColor=face==='heads'?'#ff971f':'#b0c4ff';ctx.shadowBlur=compact?r*.04:r*.09;
    ctx.drawImage(art,-r,-r,r*2,r*2);ctx.shadowBlur=0;
    // Keep both authored faces intact. The label lives below the portrait.
    drawFaceLabel(ctx,r,face,en);
    return;
  }
  const heads=face==='heads';
  const gold=ctx.createLinearGradient(-r*.88,-r*.96,r*.8,r*.9);
  gold.addColorStop(0,'#fff2b3');gold.addColorStop(.12,'#c17a26');gold.addColorStop(.28,'#6d3013');
  gold.addColorStop(.48,'#e9ac48');gold.addColorStop(.61,'#a8611c');gold.addColorStop(.83,'#472010');gold.addColorStop(1,'#f7cf7b');
  ctx.shadowColor='#ff971f';ctx.shadowBlur=compact?r*.05:r*.09;
  circle(ctx,r,gold,'#ffdf8b',r*.035);ctx.shadowBlur=0;
  circle(ctx,r*.91,'#4b1c0e','#fce1a0',r*.016);
  const plate=ctx.createRadialGradient(-r*.21,-r*.29,r*.05,0,0,r*.81);
  if(heads){plate.addColorStop(0,'#d0832e');plate.addColorStop(.57,'#894012');plate.addColorStop(1,'#3a130a');}
  else{plate.addColorStop(0,'#824c43');plate.addColorStop(.55,'#322026');plate.addColorStop(1,'#100b13');}
  circle(ctx,r*.79,plate,'#bc7d31',r*.018);
  circle(ctx,r*.73,undefined,'#ffe0a168',r*.008);
  // Bevel reeds, dots and engraved crown rays give the coin depth and a distinctive face.
  for(let i=0;i<(compact?40:64);i++){
    const a=i/(compact?40:64)*TAU;
    ctx.beginPath();ctx.moveTo(Math.cos(a)*r*.91,Math.sin(a)*r*.91);ctx.lineTo(Math.cos(a)*r*.974,Math.sin(a)*r*.974);
    ctx.strokeStyle=i%3===0?'#fff0b8':'#7a4214';ctx.lineWidth=r*.012;ctx.stroke();
  }
  for(let i=0;i<16;i++){
    const a=i/16*TAU;
    ctx.save();ctx.translate(Math.cos(a)*r*.675,Math.sin(a)*r*.675);ctx.rotate(a);
    ctx.fillStyle='#f5bd68';ctx.beginPath();ctx.moveTo(-r*.02,0);ctx.lineTo(0,-r*.027);ctx.lineTo(r*.035,0);ctx.lineTo(0,r*.027);ctx.closePath();ctx.fill();ctx.restore();
  }
  ctx.save();ctx.translate(0,-r*.06);
  // Heraldic relief: solar phoenix with a crown of fire, versus a silver lunar dragon.
  // All details are vector relief rather than a flat glyph, so the coin remains crisp at any scale.
  ctx.scale(r,r);
  const metal=ctx.createLinearGradient(-.50,-.54,.40,.45);
  const stops=heads?['#fff9cf','#f8c45c','#975019','#ffe3a0','#b45b19','#6b2c11']:
    ['#f9f9ff','#bacce9','#526589','#e4e9ee','#8e9cb8','#354259'];
  [0,.18,.36,.47,.72,1].forEach((x,i)=>metal.addColorStop(x,stops[i]));
  const relief=(path:()=>void)=>{
    ctx.beginPath();path();ctx.closePath();
    ctx.shadowColor='#100708';ctx.shadowBlur=.018*r;ctx.shadowOffsetY=.016*r;
    ctx.fillStyle=metal;ctx.fill();ctx.shadowBlur=0;ctx.shadowOffsetY=0;
    ctx.strokeStyle=heads?'#ffe9a8':'#e9f1ff';ctx.lineWidth=.007;ctx.stroke();
  };
  const engrave=(path:()=>void)=>{
    ctx.beginPath();path();ctx.strokeStyle=heads?'#744018':'#4a5674';ctx.lineWidth=.012;ctx.stroke();
    ctx.save();ctx.translate(0,.012);ctx.beginPath();path();ctx.strokeStyle=heads?'#fff0ab':'#dce6f7';ctx.lineWidth=.004;ctx.stroke();ctx.restore();
  };
  // Outer celestial compass, scalloped etching, four jeweled anchor points.
  circle(ctx,.586,undefined,heads?'#e5a24c':'#a5adc6',.008);
  circle(ctx,.557,undefined,heads?'#ffdc7c66':'#b6d1f066',.006);
  for(let i=0;i<24;i++){
    const a=i*TAU/24;ctx.save();ctx.rotate(a);
    relief(()=>{ctx.moveTo(0,-.60);ctx.lineTo(.014,-.575);ctx.lineTo(0,-.55);ctx.lineTo(-.014,-.575);});
    ctx.restore();
  }
  if(heads){
    // Sunburst behind a heraldic bird. Long flames alternate with engraved short rays.
    for(let i=0;i<12;i++){
      const a=i*TAU/12;ctx.save();ctx.rotate(a);
      relief(()=>{ctx.moveTo(-.042,-.355);ctx.quadraticCurveTo(-.063,-.42,0,-.535);ctx.quadraticCurveTo(.025,-.44,.043,-.355);});
      ctx.restore();
    }
    circle(ctx,.355,'#793815','#ffe6a1',.013);circle(ctx,.322,undefined,'#d9913e',.009);
    for(const side of [-1,1]){
      ctx.save();ctx.scale(side,1);
      // Five layered feathers sweep from a raised shoulder to hooked wing tips.
      for(let i=0;i<5;i++){
        const y=-.16+i*.065,x=.44-i*.041;
        relief(()=>{ctx.moveTo(.055,.105+i*.018);ctx.quadraticCurveTo(.24,y+.025,x,y-.10);ctx.quadraticCurveTo(x-.015,y+.075,x-.10,y+.12);ctx.quadraticCurveTo(.20,.18+i*.012,.055,.105+i*.018);});
        engrave(()=>{ctx.moveTo(.12,.12+i*.012);ctx.quadraticCurveTo(.27,y+.08,x-.045,y-.01);});
      }
      ctx.restore();
    }
    // Crowned phoenix head, hooked beak, raised breast, and split tail feathers.
    relief(()=>{ctx.moveTo(-.04,-.12);ctx.quadraticCurveTo(-.115,-.25,-.035,-.30);ctx.lineTo(-.04,-.40);
      ctx.lineTo(.015,-.335);ctx.lineTo(.07,-.42);ctx.lineTo(.09,-.30);ctx.quadraticCurveTo(.18,-.30,.19,-.205);
      ctx.lineTo(.27,-.17);ctx.lineTo(.14,-.14);ctx.quadraticCurveTo(.105,-.035,.075,.04);
      ctx.quadraticCurveTo(.20,.15,0,.37);ctx.quadraticCurveTo(-.20,.15,-.075,.04);ctx.quadraticCurveTo(-.025,-.015,-.04,-.12);});
    relief(()=>{ctx.moveTo(-.085,.14);ctx.quadraticCurveTo(-.15,.28,-.18,.36);ctx.lineTo(-.09,.335);ctx.lineTo(0,.45);ctx.lineTo(.09,.335);ctx.lineTo(.18,.36);ctx.quadraticCurveTo(.15,.28,.085,.14);});
    for(let i=0;i<4;i++)engrave(()=>{const y=.015+i*.045;ctx.moveTo(-.06,y);ctx.quadraticCurveTo(0,y+.06,.06,y);});
    ctx.fillStyle='#4c1d0a';ctx.beginPath();ctx.arc(.087,-.241,.015,0,TAU);ctx.fill();
    ctx.fillStyle='#fff4b5';ctx.beginPath();ctx.arc(.091,-.246,.005,0,TAU);ctx.fill();
  }else{
    // Crescent of cold forged silver, ringed by stars; a lunar serpent curls around the inner rim.
    circle(ctx,.354,'#111929','#adbad6',.009);
    relief(()=>{ctx.arc(0,0,.48,Math.PI*.29,Math.PI*1.71);ctx.bezierCurveTo(-.12,-.35,-.18,-.11,-.14,.10);ctx.bezierCurveTo(-.105,.30,.025,.38,Math.cos(Math.PI*.29)*.48,Math.sin(Math.PI*.29)*.48);});
    engrave(()=>{ctx.arc(0,0,.425,Math.PI*.43,Math.PI*1.57);});
    for(let i=0;i<11;i++){
      const a=(.59+i*.082)*Math.PI;
      ctx.save();ctx.rotate(a);
      engrave(()=>{ctx.moveTo(.365,-.018);ctx.quadraticCurveTo(.41,-.05,.454,.005);});
      ctx.restore();
    }
    // A dragon carved in the open lunar crescent: neck, horn, muzzle and fins.
    relief(()=>{ctx.moveTo(-.09,.33);ctx.bezierCurveTo(.28,.34,.38,.04,.12,-.09);ctx.quadraticCurveTo(-.035,-.17,.035,-.31);
      ctx.lineTo(.105,-.405);ctx.lineTo(.12,-.295);ctx.lineTo(.225,-.37);ctx.lineTo(.205,-.25);
      ctx.quadraticCurveTo(.28,-.24,.29,-.17);ctx.lineTo(.39,-.13);ctx.lineTo(.32,-.068);
      ctx.lineTo(.22,-.09);ctx.bezierCurveTo(.41,.13,.28,.43,-.09,.33);});
    for(let i=0;i<5;i++)engrave(()=>{const y=.04+i*.055;ctx.moveTo(.30-i*.018,y);ctx.quadraticCurveTo(.26-i*.03,y+.035,.20-i*.045,y+.018);});
    ctx.fillStyle='#121a35';ctx.beginPath();ctx.arc(.244,-.181,.016,0,TAU);ctx.fill();
    ctx.fillStyle='#edfbff';ctx.beginPath();ctx.arc(.248,-.185,.006,0,TAU);ctx.fill();
    for(const [x,y,z] of [[.08,-.11,.067],[.40,-.24,.045],[.08,.13,.042]]){
      ctx.save();ctx.translate(x,y);relief(()=>{ctx.moveTo(0,-z);ctx.lineTo(z*.25,-z*.25);ctx.lineTo(z,0);ctx.lineTo(z*.25,z*.25);ctx.lineTo(0,z);ctx.lineTo(-z*.25,z*.25);ctx.lineTo(-z,0);ctx.lineTo(-z*.25,-z*.25);});ctx.restore();
    }
  }
  // Moving specular reflection stays on the embossed coin surface.
  ctx.restore();ctx.save();ctx.beginPath();ctx.arc(0,0,r*.77,0,TAU);ctx.clip();
  const light=ctx.createLinearGradient(-r,-r*.6,r,r*.6);
  const q=.32+.2*Math.sin(t*7);
  light.addColorStop(0,'#fff0b300');light.addColorStop(Math.max(0,q-.16),'#fff0b300');
  light.addColorStop(q,'#fff0b335');light.addColorStop(Math.min(1,q+.16),'#fff0b300');light.addColorStop(1,'#fff0b300');
  ctx.fillStyle=light;ctx.fillRect(-r,-r,2*r,2*r);ctx.restore();
  drawFaceLabel(ctx,r,face,en);
}
function drawFaceLabel(ctx:CanvasRenderingContext2D,r:number,face:CoinFace,en:boolean){
  ctx.beginPath();ctx.roundRect(-r*.28,r*.590,r*.56,r*.215,r*.06);
  ctx.fillStyle='#190e13ec';ctx.fill();ctx.strokeStyle='#e7bd75';ctx.lineWidth=r*.010;ctx.stroke();
  ctx.fillStyle='#fff1c1';ctx.font=`800 ${r*.16}px system-ui,sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillText(fateFaceLabel(face,en),0,r*.70,r*.48);
}
function panel(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,heading:string,sub:string,correct:boolean){
  const g=ctx.createLinearGradient(x,y,x,y+h);g.addColorStop(0,correct?'#35482a':'#6d2618');g.addColorStop(.22,'#2b160d');g.addColorStop(1,'#170a08');
  ctx.beginPath();ctx.roundRect(x,y,w,h,Math.max(6,w*.025));ctx.fillStyle=g;ctx.fill();
  ctx.strokeStyle=correct?'#f4d078':'#ff7848';ctx.lineWidth=2;ctx.stroke();
  ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.font=`bold ${Math.max(12,Math.min(h*.29,w*.065))}px system-ui,sans-serif`;ctx.fillStyle='#fff2c6';ctx.fillText(heading,x+w/2,y+h*.32,w*.94);
  ctx.font=`650 ${Math.max(11,Math.min(h*.25,w*.055))}px system-ui,sans-serif`;ctx.fillStyle=correct?'#ffe18d':'#ffc19f';ctx.fillText(sub,x+w/2,y+h*.72,w*.94);
}
export function drawFateSun(ctx:CanvasRenderingContext2D,at:Point,boardWidth:number,outcome:FateCoinOutcome,elapsed:number,compact:boolean,reduced:boolean){
  const duration=reduced?FATE_SUN_REDUCED_MS:FATE_SUN_MS;
  if(elapsed<0||elapsed>=duration)return;
  const t=elapsed/duration;
  const revealed=reduced||elapsed>=FATE_SUN_LAND_MS;
  const reveal=reduced?1:smooth((elapsed-FATE_SUN_LAND_MS)/160);
  const alpha=reduced?1-smooth((t-.83)/.17):smooth(t/.09)*(1-smooth((t-.90)/.10));
  const vw=ctx.canvas?.clientWidth||ctx.canvas?.width||960,vh=ctx.canvas?.clientHeight||ctx.canvas?.height||540;
  const w=Math.min(vw*.96,vh*1.40,Math.max(310,boardWidth*1.14));
  const cx=Math.max(w*.47,Math.min(vw-w*.47,at.x)),cy=Math.max(w*.32,Math.min(vh-w*.34,at.y));
  const r=w*.18,field=w*.46;
  const en=typeof document!=='undefined'&&document.documentElement.lang==='en';
  ctx.save();ctx.translate(cx,cy);ctx.globalAlpha=alpha;
  const bg=ctx.createRadialGradient(0,-w*.08,field*.10,0,-w*.08,field*1.22);
  bg.addColorStop(0,'#1d0b09ee');bg.addColorStop(.53,'#2f0e0ee6');bg.addColorStop(.81,'#68271266');bg.addColorStop(1,'#450f0000');
  ctx.fillStyle=bg;ctx.fillRect(-field*1.4,-field*1.2,field*2.8,field*2.6);
  const grok=drawGrokPrimary(ctx,'fate',{x:0,y:-w*.08},w,elapsed,duration,reduced,outcome);
  ctx.save();ctx.translate(0,-w*.08);
  if(!grok){
  const eclipse=ctx.createRadialGradient(0,0,r*.92,0,0,field*.98);
  eclipse.addColorStop(0,'#13080a00');eclipse.addColorStop(.22,'#ff6a1b50');eclipse.addColorStop(.44,'#ffd073b0');eclipse.addColorStop(.68,'#fd5d2050');eclipse.addColorStop(1,'#ff6b1200');
  circle(ctx,field*.98,eclipse);circle(ctx,field*.79,undefined,'#eaa13b70',2);
  circle(ctx,field*.72,undefined,'#fadb8ba0',Math.max(1,w*.002));
  for(let i=0;i<24;i++){
    const a=i/24*TAU+(reduced?0:t*.45);
    const q=i%3===0?.96:.87;
    ctx.beginPath();ctx.moveTo(Math.cos(a)*field*.80,Math.sin(a)*field*.80);ctx.lineTo(Math.cos(a)*field*q,Math.sin(a)*field*q);
    ctx.strokeStyle=i%3===0?'#f8d998':'#d67235';ctx.lineWidth=i%3===0?2:1;ctx.stroke();
  }
  if(!reduced){
    ctx.lineCap='round';
    for(let j=0;j<5;j++){
      const a=j*TAU/5+t*2.5,rad=field*(.58+.09*Math.sin(j+t*TAU));
      const g=ctx.createLinearGradient(Math.cos(a)*rad,Math.sin(a)*rad,Math.cos(a+.8)*rad,Math.sin(a+.8)*rad);
      g.addColorStop(0,'#ff572000');g.addColorStop(.6,'#ff9945b0');g.addColorStop(.85,'#ffe6ac');g.addColorStop(1,'#ffb64300');
      ctx.strokeStyle=g;ctx.lineWidth=w*.009;ctx.shadowColor='#ff711c';ctx.shadowBlur=compact?5:14;
      ctx.beginPath();ctx.arc(0,0,rad,a,a+.98);ctx.stroke();ctx.shadowBlur=0;
    }
    const count=compact?28:64;
    for(let i=0;i<count;i++){
      const a=i*2.399963+t*.5,phase=(i*23%101/101+t*(.65+i%5*.09))%1;
      const rad=field*(.3+phase*.7),x=Math.cos(a)*rad,y=Math.sin(a)*rad;
      ctx.globalAlpha=alpha*Math.sin(Math.PI*phase)*.86;ctx.strokeStyle=i%3===0?'#fff0b6':'#ff914b';ctx.lineWidth=1+i%3*.5;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-Math.cos(a)*w*.022,y-Math.sin(a)*w*.022);ctx.stroke();
    }
    ctx.globalAlpha=alpha;
    if(revealed){const q=clamp((elapsed-FATE_SUN_LAND_MS)/450);ctx.globalAlpha=alpha*(1-q)*.85;circle(ctx,r*(1+q*1.7),undefined,'#fff1c3',Math.max(1,w*.011*(1-q)));ctx.globalAlpha=alpha;}
  }
  }
  // Throw and flip the coin in 3D projection. Its final face is entirely engine-driven.
  const a=reduced?0:angle(elapsed),flip=Math.max(.065,Math.abs(Math.cos(a))),face=reduced?outcome.result:visibleFateFace(outcome.result,elapsed);
  const flight=reduced||revealed?0:Math.sin(clamp(elapsed/FATE_SUN_LAND_MS)*Math.PI)*w*.065;
  ctx.save();ctx.translate(0,-flight);ctx.rotate(reduced?0:Math.sin(a)*.28*(1-clamp(elapsed/FATE_SUN_LAND_MS)));
  const thickness=r*(.045+Math.abs(Math.sin(a))*.14);
  ctx.save();ctx.translate(thickness*.45,thickness*.40);ctx.scale(flip,1);circle(ctx,r,'#874116','#f5ab4a',r*.027);ctx.restore();
  ctx.scale(flip,1);faceCoin(ctx,r,face,t,compact,en);ctx.restore();
  ctx.restore();
  if(revealed){
    ctx.globalAlpha=alpha*reveal;
    ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillStyle='#fff1b8';ctx.font=`900 ${Math.max(20,w*.046)}px system-ui,sans-serif`;
    ctx.fillText(en?`RESULT: ${fateFaceLabel(outcome.result,true)}`:`ผลเหรียญ: ${fateFaceLabel(outcome.result)}`,0,-w*.30,w*.9);
    const outcomes=fateGuessResults(outcome);
    const pw=w*.45,ph=Math.max(40,w*.095),py=w*.205;
    for(let i=0;i<outcomes.length;i++){
      const o=outcomes[i],who=o.side==='player'?(en?'You':'ฝ่ายเรา'):(en?'Opponent':'คู่แข่ง');
      const target=o.target==='player'?(en?'Your creatures':'ครีเชอร์ฝ่ายเรา'):(en?'Enemy creatures':'ครีเชอร์คู่แข่ง');
      panel(ctx,(i===0?-pw-w*.012:w*.012),py,pw,ph,
        `${who}: ${fateFaceLabel(o.guess,en)} • ${o.correct?(en?'Correct':'ถูก'):(en?'Wrong':'ผิด')}`,
        en?`${target} • 9 damage`:`${target} • 9 ดาเมจ`,o.correct);
    }
  }
  ctx.restore();
}
