import {drawSpellParticles, prepareSpellParticles} from './spellParticles';
import type {SpellCue} from './spellShowcase';
import { drawEffekseerLayer } from './effekseerSprites';
/** Presentation only: the game emits METEOR_IMPACT after the public countdown. */
export const METEOR_DURATION_MS = 1430;
export const METEOR_IMPACT_T = .288;
export type MeteorBoard = {x:number;y:number;w:number;h:number};
const TAU=Math.PI*2;
const clamp=(x:number)=>Math.max(0,Math.min(1,x));
const smooth=(x:number)=>{x=clamp(x);return x*x*(3-2*x);};
const out=(x:number)=>1-(1-clamp(x))**2.55;
const rand=(seed:number)=>{const n=Math.sin(seed*127.1+78.233)*43758.5453;return n-Math.floor(n);};
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t;
export function meteorFrame(b:MeteorBoard,t:number){
  const center={x:b.x+b.w*.51,y:b.y+b.h*.535};
  const p=clamp(t/METEOR_IMPACT_T), travel=p*p*(.62+.38*p);
  const elapsed=Math.max(0,t-METEOR_IMPACT_T);
  const q=out(elapsed/.55);
  return {center,travel,elapsed,rock:{
    x:lerp(b.x+b.w*.83,center.x,travel),y:lerp(b.y-b.h*.26,center.y,travel),
    r:Math.max(12,Math.min(b.w*.059,b.h*.187))*(.65+.35*travel),
  },impact:smooth(elapsed/.11)*(1-smooth((t-.67)/.33)),
  wave:{rx:b.w*(.044+.61*q),ry:b.h*(.025+.68*q)}};
}

function glow(c:CanvasRenderingContext2D,x:number,y:number,rx:number,ry:number,k:number,core='#ffe1a8'){
  if(k<.015)return;
  c.save();c.translate(x,y);c.scale(rx,ry);
  const g=c.createRadialGradient(0,0,0,0,0,1);
  g.addColorStop(0,core+'d9');g.addColorStop(.29,'#ff942778');
  g.addColorStop(.65,'#ed3c191f');g.addColorStop(1,'#ff2a0000');
  c.globalAlpha=k;c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
}

const rim=Array.from({length:12},(_,i)=>{const a=i*TAU/12,r=.77+rand(i*17)*.32;return [Math.cos(a)*r,Math.sin(a)*r] as const;});
const shards=Array.from({length:44},(_,i)=>({x:rand(i*23)*2-1,y:rand(i*313)*2-1,tint:rand(i*449),r:.02+rand(i*259)**2*.19}));
const veins=[[-.83,-.29,-.39,-.44,-.18,-.12,.04,-.16,.27,.22,.71,.14],
  [-.4,-.44,-.32,-.67,-.2,-.89],[-.18,-.12,-.34,.12,-.15,.36,-.25,.69],
  [.04,-.16,.24,-.42,.67,-.54],[.27,.22,.43,.48,.72,.62],[-.34,.12,-.69,.34,-.71,.6]];
function stone(c:CanvasRenderingContext2D,x:number,y:number,r:number,t:number,low:boolean){
  c.save();c.globalCompositeOperation='source-over';c.translate(x,y);c.rotate(-.29-t*1.2);c.scale(r,r);
  c.beginPath();rim.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();
  const shade=c.createLinearGradient(-.72,.75,.72,-.82);
  shade.addColorStop(0,'#f4832c');shade.addColorStop(.16,'#71301b');shade.addColorStop(.45,'#211812');shade.addColorStop(1,'#493224');
  c.fillStyle=shade;c.fill();c.lineWidth=.033;c.strokeStyle='#ffb867';c.stroke();c.clip();
  const cx=-.18,cy=-.17;
  for(let i=0;i<rim.length;i++){
    const a=rim[i],b=rim[(i+1)%rim.length],v=.24+.52*rand(i*39);
    c.beginPath();c.moveTo(cx,cy);c.lineTo(...a);c.lineTo(...b);c.closePath();
    c.fillStyle=i<6?'rgba(255,183,113,'+(v*.22)+')':'rgba(0,0,0,'+(v*.71)+')';c.fill();
  }
  if(!low) for(const p of shards){
    c.beginPath();c.moveTo(p.x,p.y);c.lineTo(p.x+p.r,p.y+p.r*.35);c.lineTo(p.x+p.r*.53,p.y-p.r*.55);
    c.fillStyle=p.tint>.6?'#ad75444e':'#0e0b0ac1';c.fill();
  }
  veins.forEach((line,i)=>{
    c.beginPath();for(let j=0;j<line.length;j+=2)j?c.lineTo(line[j],line[j+1]):c.moveTo(line[j],line[j+1]);
    c.strokeStyle='#c24e1e';c.lineWidth=i?.055:.084;c.stroke();
    c.strokeStyle=i%2?'#ff9438':'#ffdda0';c.lineWidth=i?.021:.037;c.stroke();
  });c.restore();
}

function trail(c:CanvasRenderingContext2D,f:ReturnType<typeof meteorFrame>,b:MeteorBoard,t:number,low:boolean){
  const {x,y,r}=f.rock;
  const vx=b.w*.31,vy=b.h*.8,axis=Math.atan2(-vy,vx),n=low?3:7;
  const fade=smooth(t/.075);
  c.save();c.globalCompositeOperation='screen';c.translate(x,y);c.rotate(axis);
  const reach=Math.min(b.w*.42,b.h*1.25)*(1.08+.33*f.travel),width=r*(1.05+.39*f.travel);
  for(let i=0;i<n;i++){
    const k=i/(n-1),tail=reach*(.68+.37*rand(i*37));
    const bend=Math.sin(t*39+i*1.5)*width*.85+(k-.5)*width*1.1;
    const g=c.createLinearGradient(0,0,tail,0);
    g.addColorStop(0,i%3===0?'#ffe3b3f2':'#ffb04ee8');g.addColorStop(.28,'#ff6d258c');
    g.addColorStop(.65,'#eb3b191f');g.addColorStop(1,'#ff5c1300');
    c.globalAlpha=fade*(i===0?.9:.46);
    c.fillStyle=g;c.beginPath();c.moveTo(-r*.41,(k-.5)*width*.67);
    c.bezierCurveTo(tail*.16,-width*(.61-.35*k),tail*.6,bend-width*.3,tail,bend);
    c.bezierCurveTo(tail*.49,bend+width*.35,tail*.13,width*(.69-k*.29),-r*.41,(k-.5)*width*.67);
    c.fill();
  }c.restore();
  glow(c,x,y,r*2.9,r*2.55,fade*.70);
  stone(c,x,y,r,t,low);
}

function ring(c:CanvasRenderingContext2D,x:number,y:number,rx:number,ry:number,t:number,k:number,index:number,low:boolean){
  if(k<.014)return;
  const n=low?40:78;
  const pts=Array.from({length:n+1},(_,j)=>{
    const a=j*TAU/n;
    const m=1+.042*Math.sin(a*7-index+t*9)+.023*Math.cos(a*15+t*17-index);
    return {x:x+rx*Math.cos(a)*m,y:y+ry*Math.sin(a)*m,th:2+7*Math.max(0,Math.sin(a*8-t*9+index))};
  });
  const fire=c.createLinearGradient(0,y-ry,0,y+ry);
  fire.addColorStop(0,'#ce3218');fire.addColorStop(.48,'#ff7b22');fire.addColorStop(1,index===0?'#ffc785':'#ff9141');
  c.beginPath();pts.forEach((p,i)=>i?c.lineTo(p.x,p.y-p.th):c.moveTo(p.x,p.y-p.th));
  for(let i=pts.length-1;i>=0;i--)c.lineTo(pts[i].x,pts[i].y+pts[i].th*.6);
  c.closePath();c.fillStyle=fire;c.globalAlpha=k*(low?.39:.63);c.fill();
  c.beginPath();pts.forEach((p,i)=>i?c.lineTo(p.x,p.y-p.th*.6):c.moveTo(p.x,p.y-p.th*.6));
  c.strokeStyle=index%2?'#ff8546':'#ffe3aa';c.globalAlpha=k*.69;c.lineWidth=index?1.2:1.8;c.stroke();
  if (low || index===2) return;
  // The crest rolls up into short wisps instead of glowing as one uniform outline.
  for(let i=0;i<8;i++){
    const j=Math.floor((i+.38+rand(i*41+index)*.36)*n/8),p=pts[j],next=pts[j+1];
    const sway=(next.x-p.x)*(.7+t*.8);
    const h=(9+23*rand(i*199+index))*k;
    if(h<1)continue;
    const g=c.createLinearGradient(p.x,p.y,p.x+sway,p.y-h);
    g.addColorStop(0,'#ffd09479');g.addColorStop(.33,'#ff801d48');g.addColorStop(1,'#ec4a1800');
    c.globalAlpha=k*(.50+.44*rand(i*51));c.fillStyle=g;
    c.beginPath();c.moveTo(p.x-4,p.y);
    c.bezierCurveTo(p.x-9,p.y-h*.29,p.x+sway+5,p.y-h*.64,p.x+sway,p.y-h);
    c.bezierCurveTo(p.x+sway+10,p.y-h*.72,p.x+9,p.y-h*.42,p.x+6,p.y);
    c.closePath();c.fill();
  }
}

const sparks=Array.from({length:105},(_,i)=>({a:rand(i*11+21)*TAU,range:.19+.94*rand(i*13+22),
  size:.72+rand(i*21+11)**3*4.7,loft:.08+.54*rand(i*17+44)**1.8,delay:rand(i*19+2)*.19,
  life:.39+.46*rand(i*31+20),bend:rand(i*29+7)*.36-.18,tone:rand(i*13+5)}));
const cataclysmGrains=(x:number,y:number,w:number,seed:number):SpellCue=>({
 kind:'wave',at:{x,y},width:w,delay:0,glow:'#db4b28',accent:'#ff9c48',core:'#ffe3af',motif:'fire',seed,scale:1.30,impact:'sweep',signature:'surge',
});
export function prepareCataclysmGrains(){return prepareSpellParticles(cataclysmGrains(0,0,360,87));}
export function drawMeteorCataclysm(c:CanvasRenderingContext2D,b:MeteorBoard,t:number,low:boolean){
  if(t<=0||t>=1||b.w<20||b.h<20)return;
  const f=meteorFrame(b,t),{x,y}=f.center;
  c.save();c.globalCompositeOperation='screen';
  if(t<METEOR_IMPACT_T) {
    glow(c,x,y,b.w*.15,b.h*.10,smooth(t/.23)*.25,'#ffac68');
    // The native Effekseer trajectory is baked against the impact-centered field.
    // Keep the authored lava trail as a fallback when its graphic is still loading.
    const w=Math.min(b.w*.40,b.h*1.03),phase=t/METEOR_IMPACT_T;
    // Use a native Effekseer flame envelope attached behind the modeled
    // stone; don't show a second bright core or a second trajectory.
    drawEffekseerLayer(c,'fire',phase*.77,f.rock.x+f.rock.r*.54,
      f.rock.y-f.rock.r*.77,w,w,.69,-.58,low);
    trail(c,f,b,t,low);
    c.restore();return;
  }
  const e=f.elapsed, artW=Math.min(b.w*.62,b.h*1.5);
  if(!low){
    const dusk=(e-.095)/.655;
    const settle=smooth(dusk/.27)*(1-smooth((dusk-.41)/.59));
    drawEffekseerLayer(c,'smoke',dusk,x+b.w*.058*out(dusk),y+b.h*.041,artW*1.55,artW*.53,settle*.72,-.07,false,false);
  }
  drawEffekseerLayer(c,'burst',e/.53,x,y,artW,artW*.8,.90,0,low);
  if(!low){
    drawEffekseerLayer(c,'meteor',.74+e*.66,x,y+b.h*.025,artW,artW*.76,.55);
    drawEffekseerLayer(c,'fire',(e-.065)/.62,x,y+b.h*.035,artW*.7,artW*.73,.61);
  }
  const flash=smooth(e/.022)*(1-smooth((e-.033)/.21));
  glow(c,x,y,b.w*(.09+.26*out(e/.33)),b.h*(.12+.24*out(e/.36)),flash*(low?.53:.82));
  const burn=(1-smooth((e-.22)/.41))*smooth(e/.1);
  glow(c,x,y,b.w*.28,b.h*.16,burn*.46,'#ff8f45');
  // One sharp leading edge, then a softer rolling secondary flame and a fading floor ripple.
  for(let i=0;i<(low?1:4);i++){
    const age=e-i*.083;
    if(age<=0)continue;
    const k=smooth(age/.074)*(1-smooth((age-.115)/(.45-i*.034)))*(1-i*.22);
    const w=meteorFrame(b,METEOR_IMPACT_T+age).wave;
    ring(c,x,y,w.rx*(1-i*.045),w.ry*(1-i*.06),t,k,i,low);
  }
  if(!low && e<.58){
    // An upward corona and glowing fractures sell the weight without a screen-wide flash.
    const burst=smooth(e/.10)*(1-smooth((e-.14)/.41)), rise=out(e/.34);
    for(let i=0;i<8;i++){
      const sign=i%2?1:-1, n=rand(i*91+4);
      const width=b.w*(.014+.027*n), height=b.h*(.14+.29*n)*rise;
      const sx=x+sign*b.w*(.011+.021*i)*rise,sy=y+b.h*.013;
      const g=c.createLinearGradient(sx,sy,sx+sign*width*2.5,sy-height);
      g.addColorStop(0,'#ffc887cc');g.addColorStop(.3,'#f55e2288');g.addColorStop(1,'#ff4b0d00');
      c.globalAlpha=burst*(.55+.32*n);c.fillStyle=g;
      c.beginPath();c.moveTo(sx-width,sy);
      c.bezierCurveTo(sx+sign*width*.45,sy-height*.23,sx+sign*width*.15,sy-height*.68,sx+sign*width*2.5,sy-height);
      c.bezierCurveTo(sx+sign*width*1.35,sy-height*.49,sx+width*1.18,sy-height*.22,sx+width*.58,sy);
      c.closePath();c.fill();
      const direction=i*TAU/8+.17*n,length=b.w*(.025+.1*n)*rise;
      const dx=Math.cos(direction)*length,dy=Math.sin(direction)*length*.43;
      c.beginPath();c.moveTo(x,y);c.lineTo(x+dx*.26+dy*.12,y+dy*.29);
      c.lineTo(x+dx*.53-dy*.28,y+dy*.48-dx*.04);c.lineTo(x+dx,y+dy);
      c.strokeStyle='#ff9c4a';c.globalAlpha=burst*.65;c.lineWidth=1.65;c.stroke();
    }
    c.globalAlpha=1;
  }
  if(!low&&e<.48) {
    for(let i=0;i<7;i++){
      const a=i/7*TAU+rand(i*187),u=out(e/(.31+i*.023));
      const cx=x+Math.cos(a)*b.w*u*.22,cy=y+Math.sin(a)*b.h*u*.27;
      glow(c,cx,cy,b.w*(.064+.075*u),b.h*(.047+.081*u),burn*(.16+.13*rand(i*90)));
    }
  }
  for(let i=0;i<(low?27:sparks.length);i++){
    const s=sparks[i],q=(e-s.delay)/s.life;if(q<=0||q>=1)continue;
    const r=out(q)*s.range,a=s.a+s.bend*q;
    const dx=Math.cos(a)*b.w*.53*r, dy=Math.sin(a)*b.h*.58*r;
    const lift=b.h*s.loft*Math.sin(q*2.18), px=x+dx,py=y+dy-lift;
    const alpha=smooth(q/.1)*(1-smooth((q-.27)/.73))*(.49+s.tone*.50);
    const thick=s.size*(.75-.45*q);
    c.lineCap='round';c.globalAlpha=alpha;c.strokeStyle=s.tone>.78?'#ffe8ba':s.tone>.4?'#ffb663':'#fe6031';
    c.lineWidth=Math.min(low?2:3.7,thick);
    c.beginPath();c.moveTo(px-dx*.13*(1-q),py+(lift-dy)*.12*(1-q));
    c.quadraticCurveTo(px-dx*.042,py+lift*.046,px,py);c.stroke();
    if(!low&&thick>1.75){c.globalAlpha=alpha*.66;c.fillStyle='#fff0bc';c.beginPath();c.ellipse(px,py,thick*.52,thick*.38,a,0,TAU);c.fill();}
  }
  c.restore();
  const impactMs=e*METEOR_DURATION_MS;
  for(let i=0;i<2;i++){
    const row=cataclysmGrains(x,y+(i?1:-1)*b.h*.23,b.w*.76,10239+i*1130);
    drawSpellParticles(c,row,impactMs+(i?109:138),low);
  }
}
