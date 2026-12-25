import {drawFeatheredMotionTile,fitGrokScene} from './grokMotion';
import type {GameEvent} from '@/engine/events';
import type {GameState} from '@/engine/types';
import type {Point} from './types';
import type {SpellAnchors,SpellCue} from './spellShowcase';
import waterSwordArt from './frostwater-water-sword.webp';
import iceSwordArt from './frostwater-ice-sword.webp';
import grokStormArt from './frostwater-grok-storm.webp';

export const FROSTWATER_ID='gbr-v2-blue-153';
export const FROSTWATER_STORM_MS=2680;
export const FROSTWATER_REDUCED_MS=650;
export const FROSTWATER_SWORD_MS=690;
export const FROSTWATER_SWORD_REDUCED_MS=260;
export const FROSTWATER_FIRST_MS=580;
export const FROSTWATER_FLIGHT_MS=145;
export type FrostwaterEvent=Extract<GameEvent,{type:'FROSTWATER_SWORD_STRUCK'}>;
type Element=FrostwaterEvent['status'];
export type FrostwaterMark={status:Element;index:number;applied:boolean;summary?:{attempted:number;applied:number}};
const GROK_TILE_W=384,GROK_TILE_H=211,GROK_COLUMNS=8,GROK_FRAMES=64,GROK_FPS=24;
const FROSTWATER_SUMMARY_MS=2680;
let grokStormImage:HTMLImageElement|undefined;
let swordImages:Partial<Record<Element,HTMLImageElement>>={};
export function warmFrostwaterSwords(){
 if(typeof Image==='undefined')return;
 if(!swordImages.wet){const a=new Image();a.decoding='async';a.src=waterSwordArt;swordImages.wet=a;}
 if(!swordImages.freeze){const a=new Image();a.decoding='async';a.src=iceSwordArt;swordImages.freeze=a;}
 if(!grokStormImage){const a=new Image();a.decoding='async';a.src=grokStormArt;grokStormImage=a;}
}
export function frostwaterRemaining(s:GameState){
 if(s.phase!=='PLAYING')return [];
 return (['player','ai'] as const).flatMap(side=>(s.players[side].scheduledBlueEffects??[])
  .filter(e=>e.cardId===FROSTWATER_ID&&e.turns>0)
  .map(e=>({side,source:e.sourceInstanceId,remaining:e.turns})));
}
export function planFrostwaterStrike(event:FrostwaterEvent,anchors:Pick<SpellAnchors,'board'|'hero'|'target'>,batch:readonly GameEvent[]=[]):SpellCue[]{
 const own=anchors.board('player')??anchors.hero('player'),foe=anchors.board('ai')??anchors.hero('ai');
 const center=own&&foe?{x:(own.x+foe.x)/2,y:(own.y+foe.y)/2}:own??foe;
 const at=anchors.target(event.target);
 if(!center&&!at)return [];
 const origin=center??at!;
 const width=Math.max(280,anchors.board('player')?.width??0,anchors.board('ai')?.width??0);
 const base={cardId:FROSTWATER_ID,signature:'invoke' as const,motif:event.status==='wet'?'water' as const:'frost' as const,
  glow:event.status==='wet'?'#126ac6':'#6ac8ff',accent:'#afeeff',core:'#f5ffff',scale:1,seed:153+event.index,width,
  frostwaterMark:{status:event.status,index:event.index,applied:!!event.statusEventId}};
 const cues:SpellCue[]=[];
 if(event.index===0)cues.push({...base,kind:'ritual',cinematic:'frostwaterStorm',at:origin,delay:0});
 if(at)cues.push({...base,kind:'bolt',cinematic:'frostwaterSword',at,from:origin,delay:event.index===0?FROSTWATER_FIRST_MS-FROSTWATER_FLIGHT_MS:0});
 // A completed volley is summarized from its own public markers only. Multiple
 // scheduled waves can share a source; walk back to this wave's index zero.
 if(event.index===13){
  const end=batch.findIndex(e=>e.id===event.id);
  const marks:FrostwaterEvent[]=[];
  for(let i=end;i>=0;i--){
   const e=batch[i];
   if(e?.type!=='FROSTWATER_SWORD_STRUCK'||e.instanceId!==event.instanceId||e.status!==event.status)continue;
   if(e.index!==13-marks.length)break;
   marks.push(e);if(e.index===0)break;
  }
  if(marks.length===14)cues.push({...base,kind:'ritual',cinematic:'frostwaterStorm',at:origin,
   delay:FROSTWATER_FLIGHT_MS+330,frostwaterMark:{...base.frostwaterMark,summary:{attempted:marks.length,applied:marks.filter(m=>!!m.statusEventId).length}}});
 }
 return cues;
}
const clamp=(a:number)=>Math.max(0,Math.min(1,a));
const smooth=(a:number)=>{const t=clamp(a);return t*t*(3-2*t);};
const tau=Math.PI*2;
const rnd=(seed:number)=>{const n=Math.sin(seed*127.1+311.7)*43758.5453;return n-Math.floor(n);};
const viewport=(ctx:CanvasRenderingContext2D)=>({w:ctx.canvas?.clientWidth||ctx.canvas?.width||960,h:ctx.canvas?.clientHeight||ctx.canvas?.height||540});
/** Frame selection is deterministic and does not depend on video autoplay, network timing or engine RNG. */
export function frostwaterGrokFrame(elapsed:number){
 const index=Math.max(0,Math.min(GROK_FRAMES-1,Math.floor((Number.isFinite(elapsed)?elapsed:0)*GROK_FPS/1000)));
 return {x:(index%GROK_COLUMNS)*GROK_TILE_W,y:Math.floor(index/GROK_COLUMNS)*GROK_TILE_H,width:GROK_TILE_W,height:GROK_TILE_H};
}
export function drawFrostwaterGrokLayer(ctx:CanvasRenderingContext2D,image:HTMLImageElement|undefined,at:Point,r:number,elapsed:number,reduced:boolean){
 if(reduced||elapsed<0||elapsed>=FROSTWATER_STORM_MS||!image?.complete||
   image.naturalWidth!==GROK_TILE_W*GROK_COLUMNS||image.naturalHeight!==GROK_TILE_H*(GROK_FRAMES/GROK_COLUMNS))return false;
 const f=frostwaterGrokFrame(elapsed),w=r*3.5,h=w*f.height/f.width;
 ctx.save();ctx.globalCompositeOperation='lighter';
 ctx.globalAlpha*=.82*smooth(elapsed/180)*(1-smooth((elapsed-1700)/980));
 const fitted=fitGrokScene(ctx,at,w,h);
 drawFeatheredMotionTile(ctx,image,{...f,index:(f.y/GROK_TILE_H)*GROK_COLUMNS+f.x/GROK_TILE_W},fitted.at,fitted.width,fitted.height);
 ctx.restore();return true;
}
export function frostwaterStormLifetime(mark:FrostwaterMark|undefined,reduced:boolean){
 return mark?.summary?FROSTWATER_SUMMARY_MS:reduced?FROSTWATER_REDUCED_MS:FROSTWATER_STORM_MS;
}
/** Public wave accounting; no claim that immune targets received the status. */
export function drawFrostwaterSummary(ctx:CanvasRenderingContext2D,mark:FrostwaterMark,elapsed:number,reduced:boolean){
 if(!mark.summary||elapsed<0||elapsed>=FROSTWATER_SUMMARY_MS)return;
 const {w,h}=viewport(ctx),width=Math.min(w-24,510),height=118,x=(w-width)/2,y=(h-height)/2;
 const fade=(reduced?1:smooth(elapsed/170))*(1-smooth((elapsed-2200)/480));
 const en=typeof document!=='undefined'&&document.documentElement.lang==='en';
 const {attempted,applied}=mark.summary;
 ctx.save();ctx.globalAlpha=fade;ctx.fillStyle='#0a2138ee';ctx.strokeStyle='#85caff';ctx.lineWidth=1.5;
 ctx.beginPath();ctx.roundRect(x,y,width,height,12);ctx.fill();ctx.stroke();
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#e5f8ff';
 ctx.font='800 '+Math.min(22,width/17)+'px system-ui,sans-serif';
 ctx.fillText(en?'FROSTWATER RESULT':'สรุปผลพายุดาบเหมันต์วารี',w/2,y+25,width-16);
 ctx.font='800 '+Math.min(18,width/22)+'px system-ui,sans-serif';ctx.fillStyle='#a9e8ff';
 ctx.fillText((mark.status==='wet'?'WET +2':'FREEZE +1')+'  ·  '+attempted+'/14',w/2,y+59,width-16);
 ctx.font='600 '+Math.min(14,width/26)+'px system-ui,sans-serif';ctx.fillStyle='#d5e9f5';
 ctx.fillText(en?'Applied '+applied+' · Immune '+(attempted-applied):'ติดสถานะ '+applied+' ครั้ง · ไม่ติด '+(attempted-applied)+' ครั้ง',w/2,y+91,width-16);
 ctx.restore();
}
function blade(ctx:CanvasRenderingContext2D,kind:Element,x:number,y:number,h:number,angle:number,alpha:number){
 ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.globalAlpha*=clamp(alpha);
 const img=swordImages[kind],w=h*2/3;
 if(img?.complete&&img.naturalWidth){ctx.drawImage(img,-w/2,-h/2,w,h);}
 else{ // Only during image load failure; never blocks the spell.
  ctx.fillStyle=kind==='freeze'?'#d8f9ff':'#3bbdff';ctx.beginPath();ctx.moveTo(0,-h*.49);ctx.lineTo(w*.12,h*.18);ctx.lineTo(-w*.12,h*.18);ctx.closePath();ctx.fill();
  ctx.fillStyle='#d8eafe';ctx.fillRect(-w*.22,h*.16,w*.44,h*.06);ctx.fillStyle='#2a577c';ctx.fillRect(-w*.05,h*.20,w*.1,h*.27);
 }
 ctx.restore();
}
function glow(ctx:CanvasRenderingContext2D,x:number,y:number,r:number,kind:Element,alpha:number){
 const g=ctx.createRadialGradient(x,y,0,x,y,Math.max(1,r));
 g.addColorStop(0,kind==='wet'?'#62c9ffee':'#e4fbffee');g.addColorStop(.35,kind==='wet'?'#158de971':'#8edbff87');g.addColorStop(1,'#2592d000');
 ctx.save();ctx.globalAlpha*=clamp(alpha);ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,Math.max(1,r),0,tau);ctx.fill();ctx.restore();
}
/** Opening twin-blade crest and rotating full-field storm; actual impacts use the public marks separately. */
const primaryStorm=new WeakMap<object,boolean>();
export function drawFrostwaterStorm(ctx:CanvasRenderingContext2D,at:Point,width:number,kind:Element,elapsed:number,compact:boolean,reduced:boolean,mark:object=at){
 warmFrostwaterSwords();const duration=reduced?FROSTWATER_REDUCED_MS:FROSTWATER_STORM_MS;
 if(elapsed<0||elapsed>=duration)return;
 const {w,h}=viewport(ctx),t=elapsed/duration,r=Math.max(25,Math.min(w*.36,h*.30,width*.30));
 const x=Math.max(r*.8,Math.min(w-r*.8,at.x)),y=Math.max(r*.75,Math.min(h-r*.75,at.y));
 const fade=reduced?1-smooth((t-.65)/.35):smooth(elapsed/180)*(1-smooth((t-.79)/.21));
 ctx.save();ctx.globalAlpha=fade;
 const shade=ctx.createRadialGradient(x,y,r*.08,x,y,Math.max(w,h)*.72);shade.addColorStop(0,'#143d6260');shade.addColorStop(.48,'#0c42764a');shade.addColorStop(1,'#02112476');
 ctx.fillStyle=shade;ctx.fillRect(0,0,w,h);
 glow(ctx,x,y,r*1.5,kind,.7);
 // Generated motion is atmosphere only; native sword cues still own the actual hits.
 let hybrid=!reduced&&primaryStorm.get(mark)===true;
 if(!reduced&&!primaryStorm.has(mark)){
   const ready=grokStormImage?.complete&&grokStormImage.naturalWidth===GROK_TILE_W*GROK_COLUMNS&&grokStormImage.naturalHeight===GROK_TILE_H*(GROK_FRAMES/GROK_COLUMNS);
   hybrid=!!ready;
   if(ready||elapsed>=250||typeof CanvasRenderingContext2D==='undefined'||!(ctx instanceof CanvasRenderingContext2D))primaryStorm.set(mark,hybrid);
   else hybrid=true; // short loading lead-in, no flash of the old opening
 }
 if(hybrid)drawFrostwaterGrokLayer(ctx,grokStormImage,{x,y},r,elapsed,reduced);
 if(!hybrid){
 const rotate=reduced?0:t*7;
 for(let i=0;i<4;i++){
  const rr=r*(.55+i*.18+(!reduced?.03*Math.sin(t*12+i):0));
  ctx.globalAlpha=fade*(.7-i*.10);ctx.strokeStyle=i%2?'#45b6ef':'#dcf7ff';ctx.lineWidth=compact?1.4:2.4;
  ctx.beginPath();ctx.ellipse(x,y,rr*1.35,rr*.46,rotate*.15,rotate+i*.9,rotate+i*.9+tau*.78);ctx.stroke();
 }
 const opening=reduced?1:1-smooth((elapsed-660)/320);
 const height=Math.min(h*.57,w*.51,r*1.95);
 ctx.globalAlpha=fade;
 // Both generated swords cross at the beginning; the selected volley gets the dominant tint.
 const angle=.58+(!reduced?.12*Math.sin(elapsed*.008):0);
 blade(ctx,'wet',x-r*.13,y-r*.10,height,angle,opening*(kind==='wet'?1:.82));
 blade(ctx,'freeze',x+r*.13,y-r*.10,height,-angle,opening*(kind==='freeze'?1:.82));
 }
 // The bright rift is the single launch point for every sword in this volley.
 const launchGlow=(reduced?.75:.60+.20*Math.sin(elapsed*.025));
 glow(ctx,x,y,r*.30,kind,launchGlow);
 ctx.globalAlpha=fade*.85;ctx.fillStyle='#e8fbff';ctx.beginPath();ctx.arc(x,y,Math.max(3,r*.025),0,tau);ctx.fill();
 if(!hybrid&&!reduced)for(let i=0;i<(compact?16:30);i++){
  const a=rnd(i+153)*tau+t*10,rr=r*(.55+rnd(i*7+41)*1.1),px=x+Math.cos(a)*rr,py=y+Math.sin(a)*rr*.45;
  ctx.globalAlpha=fade*(.2+.55*rnd(i+2));ctx.strokeStyle=i%3?'#8de3ff':'#f0fbff';ctx.lineWidth=compact?1:1.7;
  ctx.beginPath();ctx.moveTo(px,py);ctx.lineTo(px+Math.sin(a)*14,py-Math.cos(a)*8);ctx.stroke();
 }
 ctx.globalAlpha=fade;
 const font=Math.max(12,Math.min(compact?15:26,w*.033));const label=kind==='wet'?'WATER SWORD · WET +2':'ICE SWORD · FREEZE +1';
 ctx.font='800 '+font+'px system-ui,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineWidth=4;ctx.strokeStyle='#071c35';ctx.fillStyle='#e5f8ff';
 const titleY=Math.min(h-40,y+r*.65);
 ctx.strokeText(label,x,titleY);ctx.fillText(label,x,titleY);
 ctx.restore();
}
/** A blade tip arrives on the exact target at the authoritative status timing. */
export function drawFrostwaterSword(ctx:CanvasRenderingContext2D,at:Point,origin:Point,kind:Element,index:number,applied:boolean,elapsed:number,compact:boolean,reduced:boolean){
 warmFrostwaterSwords();const lifetime=reduced?FROSTWATER_SWORD_REDUCED_MS:FROSTWATER_SWORD_MS;
 if(elapsed<0||elapsed>=lifetime)return;
 const {w,h}=viewport(ctx),size=Math.max(42,Math.min(compact?104:164,h*.25,w*.25));
 const px=Math.max(6,Math.min(w-6,at.x)),py=Math.max(8,Math.min(h-8,at.y));
 // All blades launch from the identical glowing source. Each takes a distinct curved
 // path out of the rift, then homes in on the authoritative target (including repeats).
 const sx=origin.x,sy=origin.y;
 const dx=px-sx,dy=py-sy,dist=Math.max(1,Math.hypot(dx,dy));
 const bend=(index%2===0?1:-1)*Math.min(dist*.32,Math.min(w,h)*.16)*(0.65+(index%4)*.10);
 const cx=(sx+px)/2-dy/dist*bend,cy=(sy+py)/2+dx/dist*bend;
 const fly=reduced?1:smooth(elapsed/FROSTWATER_FLIGHT_MS),inv=1-fly;
 const tipX=inv*inv*sx+2*inv*fly*cx+fly*fly*px;
 const tipY=inv*inv*sy+2*inv*fly*cy+fly*fly*py;
 const vx=2*inv*(cx-sx)+2*fly*(px-cx),vy=2*inv*(cy-sy)+2*fly*(py-cy);
 const speed=Math.max(1,Math.hypot(vx,vy)),ux=vx/speed,uy=vy/speed;
 const angle=Math.atan2(speed<1.01?1:vy,vx)+Math.PI/2;
 const post=Math.max(0,elapsed-FROSTWATER_FLIGHT_MS),impact=reduced?1:clamp(post/260);
 const fade=1-smooth((elapsed-lifetime*.57)/(lifetime*.43));
 ctx.save();ctx.globalAlpha=fade;
 if(!reduced&&elapsed<=FROSTWATER_FLIGHT_MS){
  const g=ctx.createLinearGradient(sx,sy,tipX-ux*size*.12,tipY-uy*size*.12);
  g.addColorStop(0,'#52caff00');g.addColorStop(.7,kind==='wet'?'#2cb9eea0':'#b3eeffd0');g.addColorStop(1,'#f0fdff');
  // De Casteljau partial curve: every luminous trail visibly branches from the same origin.
  const qx=sx+(cx-sx)*fly,qy=sy+(cy-sy)*fly;
  ctx.lineCap='round';ctx.beginPath();ctx.moveTo(sx,sy);ctx.quadraticCurveTo(qx,qy,tipX,tipY);
  ctx.strokeStyle=kind==='wet'?'#169dff50':'#8bdcff45';ctx.lineWidth=compact?10:16;ctx.stroke();
  ctx.strokeStyle=g;ctx.lineWidth=compact?3.5:5.5;ctx.stroke();
 }
 // Sprite points up; rotate with trajectory. Anchor tip, so blade lands exactly on selected target.
 const bladeFade=reduced?.75:elapsed<FROSTWATER_FLIGHT_MS?1:1-smooth(post/180);
 blade(ctx,kind,tipX-ux*size*.43,tipY-uy*size*.43,size,angle,bladeFade);
 if(reduced||elapsed>=FROSTWATER_FLIGHT_MS){
  const r=Math.max(12,size*.45)*(reduced?.7:.35+impact*.9);
  glow(ctx,px,py,r,kind,.65*(1-impact*.5));
  ctx.globalAlpha=fade*.85;ctx.strokeStyle=applied?(kind==='wet'?'#47caff':'#c9f7ff'):'#b3c5d5';ctx.lineWidth=compact?1.3:2.2;
  ctx.beginPath();ctx.ellipse(px,py,r*.85,r*.38,0,0,tau);ctx.stroke();
  if(!reduced)for(let j=0;j<(compact?5:9);j++){
   const dir=angle+j*tau/9,rad=r*(.2+impact*.9),xx=px+Math.cos(dir)*rad,yy=py+Math.sin(dir)*rad*.72;
   ctx.beginPath();ctx.moveTo(px+Math.cos(dir)*rad*.55,py+Math.sin(dir)*rad*.44);ctx.lineTo(xx,yy);ctx.stroke();
  }
  // Do not display damage numbers or claim a status on an immune target.
  const label=String(index+1).padStart(2,'0')+'/14'+(applied?(kind==='wet'?' · Wet +2':' · Freeze +1'):' · Immune');
  ctx.globalAlpha=fade;const f=compact?10:13;ctx.font='800 '+f+'px system-ui,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.strokeStyle='#07192e';ctx.lineWidth=3;ctx.fillStyle='#effcff';
  const labelX=Math.max(65,Math.min(w-65,px)),labelY=Math.max(13,Math.min(h-15,py+size*.28));
  ctx.strokeText(label,labelX,labelY);ctx.fillText(label,labelX,labelY);
 }
 ctx.restore();
}
