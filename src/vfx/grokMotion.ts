import type {Point} from './types';

// Small, lazy-loaded keyed motion sheets. The video is decorative only:
// gameplay cues, targets, counters and results remain in the native renderer.
const art=import.meta.glob('./grok-motion/*.webp',{eager:true,query:'?url',import:'default'}) as Record<string,string>;
const images=new Map<string,HTMLImageElement>();
const W=320,H=180,COLS=10,FRAMES=90;
const smooth=(n:number)=>{const t=Math.max(0,Math.min(1,n));return t*t*(3-2*t);};
export function grokMotionFrame(elapsed:number,duration:number){
 if(!Number.isFinite(elapsed)||!Number.isFinite(duration)||duration<=0||elapsed<0||elapsed>=duration)return null;
 const t=elapsed/duration,index=Math.floor(t*FRAMES);
 return {index,x:(index%COLS)*W,y:Math.floor(index/COLS)*H,alpha:smooth(t/.08)*(1-smooth((t-.72)/.28))};
}
export function warmGrokMotion(key:string){
 const url=art['./grok-motion/'+key+'.webp'];
 if(!url||typeof Image==='undefined')return undefined;
 let img=images.get(key);
 if(img){images.delete(key);images.set(key,img);return img;}
 img=new Image();img.decoding='async';img.src=url;images.set(key,img);
 // At most three decoded atlases (~60MB) instead of keeping every color in memory.
 if(images.size>3){const first=images.keys().next().value;if(first!==undefined)images.delete(first);}
 return img;
}
// Feather the generated clip at the tile edges; a solid rectangular video
// border must never look like a second panel pasted over the arena.
let tileCanvas:HTMLCanvasElement|undefined;
let edgeMask:HTMLCanvasElement|undefined;
let lastTile:{image:HTMLImageElement;index:number}|undefined;
function featheredTile(img:HTMLImageElement,frame:NonNullable<ReturnType<typeof grokMotionFrame>>){
 if(typeof document==='undefined')return undefined;
 if(!tileCanvas){
  tileCanvas=document.createElement('canvas');tileCanvas.width=W;tileCanvas.height=H;
  edgeMask=document.createElement('canvas');edgeMask.width=W;edgeMask.height=H;
  const m=edgeMask.getContext('2d');if(!m)return undefined;
  const x=m.createLinearGradient(0,0,W,0);x.addColorStop(0,'#0000');x.addColorStop(.13,'#000');x.addColorStop(.87,'#000');x.addColorStop(1,'#0000');
  m.fillStyle=x;m.fillRect(0,0,W,H);
  m.globalCompositeOperation='destination-in';
  const y=m.createLinearGradient(0,0,0,H);y.addColorStop(0,'#0000');y.addColorStop(.105,'#000');y.addColorStop(.895,'#000');y.addColorStop(1,'#0000');
  m.fillStyle=y;m.fillRect(0,0,W,H);
 }
 const c=tileCanvas.getContext('2d');if(!c||!edgeMask)return undefined;
 if(lastTile?.image!==img||lastTile.index!==frame.index){
  c.globalCompositeOperation='source-over';c.clearRect(0,0,W,H);
  c.drawImage(img,frame.x,frame.y,W,H,0,0,W,H);
  c.globalCompositeOperation='destination-in';c.drawImage(edgeMask,0,0);c.globalCompositeOperation='source-over';
  lastTile={image:img,index:frame.index};
 }
 return tileCanvas;
}
export function drawGrokMotion(ctx:CanvasRenderingContext2D,key:string,at:Point,width:number,elapsed:number,duration:number,reduced:boolean,opacity=1,primaryImage?:HTMLImageElement){
 if(reduced)return false;
 const frame=grokMotionFrame(elapsed,duration);if(!frame)return false;
 const img=primaryImage??warmGrokMotion(key);
 if(!img?.complete||img.naturalWidth!==W*COLS||img.naturalHeight!==H*Math.ceil(FRAMES/COLS))return false;
 const height=width*H/W;
 ctx.save();ctx.globalAlpha*=frame.alpha*opacity;
 const tile=typeof CanvasRenderingContext2D!=='undefined'&&ctx instanceof CanvasRenderingContext2D?featheredTile(img,frame):undefined;
 if(tile)ctx.drawImage(tile,at.x-width/2,at.y-height/2,width,height);
 else ctx.drawImage(img,frame.x,frame.y,W,H,at.x-width/2,at.y-height/2,width,height);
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
 let chosen=selectedPrimary.get(mark);
 if(chosen===undefined){
  const img=warmGrokMotion(key);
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
