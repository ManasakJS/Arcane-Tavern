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
export function drawGrokMotion(ctx:CanvasRenderingContext2D,key:string,at:Point,width:number,elapsed:number,duration:number,reduced:boolean,opacity=1){
 if(reduced)return false;
 const frame=grokMotionFrame(elapsed,duration);if(!frame)return false;
 const img=warmGrokMotion(key);
 if(!img?.complete||img.naturalWidth!==W*COLS||img.naturalHeight!==H*Math.ceil(FRAMES/COLS))return false;
 const height=width*H/W;
 ctx.save();ctx.globalAlpha*=frame.alpha*opacity;
 ctx.drawImage(img,frame.x,frame.y,W,H,at.x-width/2,at.y-height/2,width,height);
 ctx.restore();return true;
}
