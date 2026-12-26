import type {Point} from './types';
import {disposeGrokVideoCache,getGrokVideoFrame,warmGrokVideo} from './grokVideo';

// Small, lazy-loaded keyed motion sheets. The video is decorative only:
// gameplay cues, targets, counters and results remain in the native renderer.
const art=import.meta.glob('./grok-motion/*.webp',{eager:true,query:'?url',import:'default'}) as Record<string,string>;
export const GROK_CUE_ASSETS:Record<string,string>={"ex-neutral-035":"armory","ex-neutral-036":"ledger","dec13-eden-029":"rice","million-year-003":"jurassic","million-year-004":"amber","gbr-v2-red-132":"pillars","gbr-v2-red-133":"wall","gbr-v2-red-131":"hell-sun","gbr-v2-red-130":"meteor","gbr-v2-red-134":"fate","gbr-v2-red-135":"dice","gbr-v2-green-151":"selection","ccr-green-147":"mountain","ccr-green-148":"grove","gbr-v2-green-150":"hedgehog","ccr-green-149":"barrow","ccr-green-152":"forest","ccr-green-153":"beasts","dec13-midas-037":"excalibur","ccr-yellow-126":"mobilize","ccr-yellow-128":"imperial","dec12-yellow-035":"retreat","dec13-midas-048":"king","ccr-yellow-129":"monument","dec13-midas-013":"castle","black-v2-151":"madness","black-v2-152":"sword","dec12-black-036":"skeleton","black-v2-155":"bloodarmy","black-v2-157":"restless","black-v2-156":"necro","dec12-black-051":"manor","manor-v2-009":"contract","dec11-blue-037":"sphere","dec11-blue-019":"codex","gbr-v2-blue-162":"school","dec13-frost-002":"academy","dec13-purple-017":"blackhole-V3","core-white-v2-157":"purge","dec11-white-052":"edict","dec13-eden-017":"tofu-dynamic-portal","dec13-eden-039":"garden","gray-v2-154":"wager","gray-v2-153":"jackpot","gray-v2-149":"phase","dec12-gray-032":"treaty","gray-v2-156":"hourglass","gray-v2-155":"timeline","dec12-gray-059":"chaos","dec12-gray-033":"outtime","gray-v2-141":"bouquet","gray-v2-142":"afk"};
const images=new Map<string,HTMLImageElement>();
const W=320,H=180,COLS=10,FRAMES=90;
const smooth=(n:number)=>{const t=Math.max(0,Math.min(1,n));return t*t*(3-2*t);};
export function grokMotionFrame(elapsed:number,duration:number){
 if(!Number.isFinite(elapsed)||!Number.isFinite(duration)||duration<=0||elapsed<0||elapsed>=duration)return null;
 const t=elapsed/duration,index=Math.floor(t*FRAMES);
 return {index,x:(index%COLS)*W,y:Math.floor(index/COLS)*H,alpha:smooth(t/.08)*(1-smooth((t-.72)/.28))};
}
function warmGrokAtlas(key:string){
 const url=art['./grok-motion/'+key+'.webp'];
 if(!url||typeof Image==='undefined')return undefined;
 let img=images.get(key);
 if(img){images.delete(key);images.set(key,img);return img;}
 img=new Image();img.decoding='async';img.src=url;images.set(key,img);
 // At most three decoded atlases (~60MB) instead of keeping every color in memory.
 if(images.size>3){const first=images.keys().next().value;if(first!==undefined)images.delete(first);}
 return img;
}
/** Release decoded Grok spritesheet atlases, scratch canvases & video decoders to curb RAM across matches. */
export function clearGrokMotionCache(): void {
  images.clear();
  lastTile = undefined;
  if (tileCanvas) {
    tileCanvas.width = 0;
    tileCanvas.height = 0;
    tileCanvas = undefined;
  }
  if (edgeMask) {
    edgeMask.width = 0;
    edgeMask.height = 0;
    edgeMask = undefined;
  }
  disposeGrokVideoCache();
}

export function getGrokAtlasCacheSize(): number {
  return images.size;
}

/** Preload the appropriate device tier, retaining the small atlas for unsupported
 * browsers. The actual high-res decoder is never shared with the fallback. */
export function warmGrokMotion(key:string){
 if(warmGrokVideo(key))return images.get(key);
 return warmGrokAtlas(key);
}
// Feather the generated clip at the tile edges; a solid rectangular video
// border must never look like a second panel pasted over the arena.
let tileCanvas:HTMLCanvasElement|undefined;
let edgeMask:HTMLCanvasElement|undefined;
let lastTile:{image:HTMLImageElement;index:number}|undefined;
function featheredTile(img:HTMLImageElement,frame:{index:number;x:number;y:number;width?:number;height?:number}){
 if(typeof document==='undefined')return undefined;
 const fw=frame.width??W,fh=frame.height??H;
 if(!tileCanvas||tileCanvas.width!==fw||tileCanvas.height!==fh){
  tileCanvas=document.createElement('canvas');tileCanvas.width=fw;tileCanvas.height=fh;lastTile=undefined;
  edgeMask=document.createElement('canvas');edgeMask.width=fw;edgeMask.height=fh;
  const m=edgeMask.getContext('2d');if(!m)return undefined;
  const x=m.createLinearGradient(0,0,fw,0);x.addColorStop(0,'#0000');x.addColorStop(.13,'#000');x.addColorStop(.87,'#000');x.addColorStop(1,'#0000');
  m.fillStyle=x;m.fillRect(0,0,fw,fh);
  m.globalCompositeOperation='destination-in';
  const y=m.createLinearGradient(0,0,0,fh);y.addColorStop(0,'#0000');y.addColorStop(.105,'#000');y.addColorStop(.895,'#000');y.addColorStop(1,'#0000');
  m.fillStyle=y;m.fillRect(0,0,fw,fh);
 }
 const c=tileCanvas.getContext('2d');if(!c||!edgeMask)return undefined;
 if(lastTile?.image!==img||lastTile.index!==frame.index){
  c.globalCompositeOperation='source-over';c.clearRect(0,0,fw,fh);
  c.drawImage(img,frame.x,frame.y,fw,fh,0,0,fw,fh);
  c.globalCompositeOperation='destination-in';c.drawImage(edgeMask,0,0);c.globalCompositeOperation='source-over';
  lastTile={image:img,index:frame.index};
 }
 return tileCanvas;
}
/** Keep authored art inside the visible canvas even when a field anchor is
 * near the viewport edge. Target-only hits retain their authoritative center. */
export function fitGrokScene(ctx:CanvasRenderingContext2D,at:Point,width:number,height:number,anchored=false){
 if(typeof ctx.getTransform!=='function'||!ctx.canvas?.width||!ctx.canvas?.height)return {at,width,height};
 const m=ctx.getTransform();if(!m)return {at,width,height};
 const det=m.a*m.d-m.b*m.c;
 if(!Number.isFinite(det)||Math.abs(det)<1e-8)return {at,width,height};
 const cx=m.a*at.x+m.c*at.y+m.e,cy=m.b*at.x+m.d*at.y+m.f;
 const W=ctx.canvas.width,H=ctx.canvas.height,margin=Math.min(W,H)*.025;
 const extX=(Math.abs(m.a)*width+Math.abs(m.c)*height)/2,extY=(Math.abs(m.b)*width+Math.abs(m.d)*height)/2;
 if(extX<=0||extY<=0)return {at,width,height};
 const limitX=anchored?Math.max(1,Math.min(cx-margin,W-margin-cx)):(W-2*margin)/2;
 const limitY=anchored?Math.max(1,Math.min(cy-margin,H-margin-cy)):(H-2*margin)/2;
 const scale=Math.max(.02,Math.min(1,limitX/extX,limitY/extY));
 const ex=extX*scale,ey=extY*scale;
 const tx=anchored?cx:Math.max(margin+ex,Math.min(W-margin-ex,cx));
 const ty=anchored?cy:Math.max(margin+ey,Math.min(H-margin-ey,cy));
 const dx=tx-cx,dy=ty-cy;
 return {at:{x:at.x+(m.d*dx-m.c*dy)/det,y:at.y+(-m.b*dx+m.a*dy)/det},width:width*scale,height:height*scale};
}
export function drawFeatheredMotionTile(ctx:CanvasRenderingContext2D,img:HTMLImageElement,frame:{index:number;x:number;y:number;width?:number;height?:number},at:Point,width:number,height:number){
 const tile=typeof CanvasRenderingContext2D!=='undefined'&&ctx instanceof CanvasRenderingContext2D?featheredTile(img,frame):undefined;
 if(tile)ctx.drawImage(tile,at.x-width/2,at.y-height/2,width,height);
 else ctx.drawImage(img,frame.x,frame.y,frame.width??W,frame.height??H,at.x-width/2,at.y-height/2,width,height);
}
export function drawGrokMotion(ctx:CanvasRenderingContext2D,key:string,at:Point,width:number,elapsed:number,duration:number,reduced:boolean,opacity=1,primaryImage?:HTMLImageElement){
 if(reduced)return false;
 const frame=grokMotionFrame(elapsed,duration);if(!frame)return false;
 const img=primaryImage??warmGrokAtlas(key);
 if(!img?.complete||img.naturalWidth!==W*COLS||img.naturalHeight!==H*Math.ceil(FRAMES/COLS))return false;
 const height=width*H/W;
 ctx.save();ctx.globalAlpha*=frame.alpha*opacity;
 const fitted=fitGrokScene(ctx,at,width,height,key==='meteor'||key==='pillars');
 drawFeatheredMotionTile(ctx,img,frame,fitted.at,fitted.width,fitted.height);
 ctx.restore();return true;
}

/**
 * A primary authored scene is selected once per authoritative visual mark.
 * Never change from the old art to Grok mid-cast when an atlas finishes loading.
 * Return true even after the authored scene has faded: callers keep the native
 * outcome routes, but must not resurrect the old focal object.
 */
const selectedPrimary=new WeakMap<object,HTMLImageElement|false>();
export function drawGrokPrimary(ctx:CanvasRenderingContext2D,key:string,at:Point,width:number,elapsed:number,duration:number,reduced:boolean,mark:object,opacity=1){
 if(reduced)return false;
 if(!selectedPrimary.has(mark)){
  const video=getGrokVideoFrame(ctx,key,mark,elapsed,duration,reduced);
  if(video){
   const frame=grokMotionFrame(elapsed,duration);
   if(video.frame&&frame){
    const fitted=fitGrokScene(ctx,at,width,width*video.frame.height/video.frame.width,key==='meteor'||key==='pillars');
    ctx.save();ctx.globalAlpha*=frame.alpha*opacity;ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
    ctx.drawImage(video.frame,fitted.at.x-fitted.width/2,fitted.at.y-fitted.height/2,fitted.width,fitted.height);ctx.restore();
   }
   return true;
  }
 }
 let chosen=selectedPrimary.get(mark);
 if(chosen===undefined){
  const img=warmGrokAtlas(key);
  // Preload during cue planning. Allow a short empty lead-in instead of
  // briefly showing the old cinematic and cross-fading into the new one.
  if(img?.complete&&img.naturalWidth===W*COLS&&img.naturalHeight===H*Math.ceil(FRAMES/COLS)){chosen=img;selectedPrimary.set(mark,img);}
  else if(elapsed<250&&typeof CanvasRenderingContext2D!=='undefined'&&ctx instanceof CanvasRenderingContext2D)return true;
  else{selectedPrimary.set(mark,false);return false;}
 }
 if(!chosen)return false;
 if(elapsed<duration)drawGrokMotion(ctx,key,at,width,elapsed,duration,reduced,opacity,chosen);
 return true;
}
