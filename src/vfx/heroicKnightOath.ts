// Slot-bound oath scene for glo-yel-014. Coordinates are CSS pixels.
const TAU=Math.PI*2;
const clamp=(x:number)=>Math.max(0,Math.min(1,x));
const ease=(x:number)=>{x=clamp(x);return x*x*(3-2*x);};
const out=(x:number)=>1-(1-clamp(x))**3;
const fade=(t:number,a:number,b:number,c:number,d:number)=>ease((t-a)/(b-a))*(1-ease((t-c)/(d-c)));
function hash(i:number){const x=Math.sin(i*127.1+311.7)*43758.5453;return x-Math.floor(x);}
const glyphs=['ᛋ','ᛟ','ᚾ','ᚦ','ᚷ','ᛏ','ᚱ','ᛚ','ᛗ','ᚠ','ᛉ','ᛞ'];
export const HEROIC_KNIGHT_ID = 'glo-yel-014';
export const HEROIC_KNIGHT_DURATION = 4;
// Keep the ground seal near the occupied slot while fitting the head and cape.
export function knightOathLayout(at: {x:number;y:number}, width:number, height:number, compact:boolean) {
  const y = Math.min(height-12,Math.max(34,at.y+(compact?10:16)));
  const scale = Math.min(compact?.62:1.06,(width-16)/470,(y-12)/406);
  const margin = 150*scale+8;
  return { x: Math.min(width-margin,Math.max(margin,at.x)), y, scale };
}
function phases(t:number){
 return {inscribe:ease(t/.68),arrival:out((t-.49)/.7),land:Math.exp(-Math.max(0,t-1.43)*6)*ease((t-1.39)/.055),
   dissolve:ease((t-2.48)/1.34),exit:ease((t-3.55)/.45)};
}
function ellipse(ctx:CanvasRenderingContext2D,x:number,y:number,rx:number,ry:number,start=0,finish=TAU){
 ctx.beginPath(); ctx.ellipse(x,y,Math.max(.1,rx),Math.max(.1,ry),0,start,finish);
}
function glow(ctx:CanvasRenderingContext2D,x:number,y:number,rx:number,ry:number,inner:string,outer:string,alpha:number){
 ctx.save();ctx.translate(x,y);ctx.scale(1,ry/rx);const g=ctx.createRadialGradient(0,0,0,0,0,rx);
 g.addColorStop(0,inner);g.addColorStop(1,outer);ctx.globalAlpha=alpha;ctx.fillStyle=g;ctx.fillRect(-rx,-rx,rx*2,rx*2);ctx.restore();
}
function stroke(ctx:CanvasRenderingContext2D, color:string, blur:number, alpha:number, width:number){
 ctx.globalAlpha=alpha;ctx.shadowBlur=blur;ctx.shadowColor=color;ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
}
export function drawHeroicKnightOath(
 ctx:CanvasRenderingContext2D,t:number,x:number,y:number,S:number,sprite:HTMLImageElement | undefined,compact:boolean,
){
 if(t<0 || t>=HEROIC_KNIGHT_DURATION || S<=0) return;
 const d=phases(t);
 ctx.save();ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;
 glow(ctx,x,y,260*S,81*S,'#ff8739','#ff873900',Math.min(.6, .19*d.inscribe+.37*d.land)*(1-d.exit));
 // Two-pass inscription resolves into an embossed seal rather than a color shockwave.
 for(const [rx,ry,rot,lag] of [[147,34,-1.04,0],[127,29,.92,.12],[110,24,-.73,.22]]){
  const write=ease((t-lag)/.67);
  if (write>.001){ellipse(ctx,x,y,rx*S,ry*S,rot,rot+TAU*write);
   stroke(ctx,'#e89a4b',10*S,.78*(1-d.exit),2*S);
   stroke(ctx,'#ffdda4',0,.82*(1-d.exit),.7*S);}
 }
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.font=`${12*S}px serif`;
 for(let i=0;i<12;i++){
  const a=(i+1)*TAU/12, k=ease((d.inscribe-(i/12))/.18)*(1-d.exit);
  ctx.globalAlpha=k*.88;ctx.fillStyle='#ffd39c';ctx.shadowBlur=6*S;ctx.shadowColor='#fca65e';
  ctx.fillText(glyphs[i],x+Math.cos(a)*136*S,y+Math.sin(a)*30*S);
 }
 ctx.shadowBlur=0;ctx.globalAlpha=1;
 // Dust threads draw inward while the knight emerges, then fan away on the blade impact.
 const dust=compact?36:94;
 for(let i=0;i<dust;i++){
  const a=hash(i*5+3)*TAU,q=hash(i+21), travel=clamp((t-1.42)/(1.05+q*.52));
  const ring=(215+q*114)*S;
  const pull=ease(t/(1.01+q*.31)),flight=out(travel);
  const rr=ring*(1-pull)+ring*.84*flight+18*S;
  const py=y+Math.sin(a)*rr*.27 - (38+q*95)*S*travel*(1-travel);
  const px=x+Math.cos(a)*rr;
  const alpha=fade(t,0,.28,1.01,1.31)*(.22+q*.54)+fade(t,1.40,1.62,2.10,2.91)*q;
  ctx.globalAlpha=alpha;ctx.fillStyle=i%5===0?'#c0d6ff':'#f7b96d';ctx.fillRect(px,py,(i%4===0?2.5:1.45)*S,(i%4===0?2.5:1.45)*S);
 }
 // Halo columns cross with a colder rear light; bounded to retain the original silhouette.
 const beam=fade(t,.33,.68,1.45,2.01)+d.land*.82;
 ctx.globalAlpha=1;
 if(beam>.001){glow(ctx,x,y-132*S,110*S,220*S,'#ffd293','#ffd29300',beam*.34);
  glow(ctx,x-23*S,y-129*S,74*S,256*S,'#a9b8e8','#a9b8e800',beam*.28);}
 // Display original artwork with a moving isolated cape strip. No face reconstruction.
 if(sprite?.naturalWidth&&t>.43&&d.dissolve<1) {
  const crouch=(Math.sin(clamp((t-.72)/.74)*Math.PI)*.065 + d.land*.023)*(1-d.dissolve);
  const h=(316 - 64*(1-d.arrival))*S*(1-crouch),w=h*sprite.naturalWidth/sprite.naturalHeight;
  const px=x-w*.6-(1-d.arrival)*45*S, py=y-h-(1-d.arrival)*108*S;
  glow(ctx,x,y+4*S,147*S,24*S,'#080711','#08071100',d.arrival*.64*(1-d.dissolve));
  const alpha=ease((t-.43)/.22)*(1-ease((d.dissolve-.14)/.86));
  const sw=sprite.naturalWidth,sh=sprite.naturalHeight;
  ctx.globalAlpha=alpha;
  ctx.drawImage(sprite,sw*.29,0,sw*.71,sh,px+w*.29,py,w*.71,h);
  const strips=compact?14:34;
  for(let i=0;i<strips;i++){
   const u=i/strips, dy=u*h, motion=Math.sin(t*5.8-u*5.3)*(2.1+u*8.8)*S*(.78-d.dissolve*.64);
   ctx.drawImage(sprite,0,u*sh,sw*.29,sh/strips+1,px+motion,py+dy,Math.max(1,w*.29-motion),h/strips+1);
  }
 }
 if(d.land>.004){
  ctx.save();ctx.globalCompositeOperation='screen';
  glow(ctx,x,y-13*S,148*S,43*S,'#fff4ce','#ffd06400',d.land*.92);
  const q=clamp((t-1.41)/.45);
  ctx.beginPath();ctx.moveTo(x,y-222*S*(.38+q));ctx.lineTo(x-5*S,y);ctx.lineTo(x+6*S,y);ctx.closePath();
  ctx.globalAlpha=d.land*.77;ctx.fillStyle='#ffdeaa';ctx.fill();
  ctx.restore();
 }
 // Inscription fractures have an asymmetric blade-aligned vector, with one delayed softer layer.
 for(let i=0;i<16;i++){
  const k=hash(i+48), q=ease((t-1.41-k*.13)/(.36+k*.52));if(q<=0||q>=1)continue;
  const a=.24+i*.57, r=q*(120+95*k)*S;
  ctx.beginPath();ctx.moveTo(x+Math.cos(a)*r*.2,y+Math.sin(a)*r*.07);
  ctx.lineTo(x+Math.cos(a)*r*.65,y+Math.sin(a)*r*.19+6*S);
  ctx.lineTo(x+Math.cos(a)*r,y+Math.sin(a)*r*.285);
  stroke(ctx,'#ffd997',9*S,.83*Math.sin(q*Math.PI),.9*S);
 }
 // Gold fragments peel upward from the cape, curve toward the seal, then end in rune sparks.
 for(let i=0;i<(compact?53:108);i++){
  const u=hash(i+200), v=hash(i+311), q=clamp((t-2.43-(1-v)*.44)/(.47+u*.54));
  if(q<=0||q>=1)continue;
  const xx=x+(u-.52)*S*(144+q*116)+Math.cos(i*.3+q*2.1)*q*14*S;
  const yy=y-(48+v*242)*S-q*(16+v*57)*S;
  const a=Math.sin(q*Math.PI)*(1-d.exit*.65);
  ctx.globalAlpha=a;ctx.fillStyle=i%6===0?'#deebff':'#ffd590';
  ctx.fillRect(xx,yy,(1+u*2.35)*S,(1+u*2.35)*S);
 }
 ctx.globalAlpha=1;ctx.shadowBlur=0;ctx.restore();
}
