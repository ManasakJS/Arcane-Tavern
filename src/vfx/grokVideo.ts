/**
 * Adaptive high-resolution cinematics. Original H.264 footage is decoded
 * on demand at desktop HD or mobile 360p; the WebGL keyer removes the dark
 * matte without reducing the decoded frame to a tiny intermediate canvas.
 * The event-driven native renderer continues to own targets and outcomes.
 */
export type GrokVideoTier='desktop'|'mobile';
export function selectGrokVideoTier(width:number,height:number,mobileDevice=false,coarsePointer=false):GrokVideoTier{
 return mobileDevice||(coarsePointer&&Math.min(width,height)<900)?'mobile':'desktop';
}
export function grokVideoPath(key:string,tier:GrokVideoTier){
 return import.meta.env.BASE_URL+'vfx/grok-motion/'+tier+'/'+key+'.mp4';
}
function browserTier():GrokVideoTier{
 const mobile=typeof navigator!=='undefined'&&(/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)||Boolean((navigator as Navigator&{userAgentData?:{mobile?:boolean}}).userAgentData?.mobile));
 const coarse=typeof matchMedia==='function'&&matchMedia('(pointer: coarse)').matches;
 return selectGrokVideoTier(window.innerWidth,window.innerHeight,mobile,coarse);
}
const vertexSrc=`attribute vec2 pos;
varying vec2 uv;
void main(){uv=(pos+1.0)*0.5;gl_Position=vec4(pos,0.0,1.0);}`;
const fragmentSrc=`precision mediump float;
uniform sampler2D frame;
uniform float topFeather;
varying vec2 uv;
void main(){
 vec3 color=texture2D(frame,uv).rgb;
 float light=max(max(color.r,color.g),color.b);
 float matte=smoothstep(0.028,0.135,light);
 float edge=smoothstep(0.0,0.15,uv.x)*smoothstep(0.0,0.15,1.0-uv.x)*
            smoothstep(0.0,0.17,uv.y)*smoothstep(0.0,topFeather,1.0-uv.y);
 vec3 clean=clamp(color/max(0.45,matte),0.0,1.0);
 gl_FragColor=vec4(clean,matte*edge);
}`;
type Keyer={canvas:HTMLCanvasElement;gl:WebGLRenderingContext;texture:WebGLTexture;topFeather:WebGLUniformLocation|null;lastVideo?:HTMLVideoElement;lastTime?:number};
let keyer:Keyer|false|undefined;
function getKeyer():Keyer|undefined{
 if(keyer!==undefined)return keyer||undefined;
 if(typeof document==='undefined'||typeof WebGLRenderingContext==='undefined')return undefined;
 try{
  const canvas=document.createElement('canvas');
  const gl=canvas.getContext('webgl',{alpha:true,premultipliedAlpha:false,preserveDrawingBuffer:true,antialias:false,powerPreference:'high-performance'});
  if(!gl){keyer=false;return undefined;}
  const compile=(type:number,source:string)=>{
   const shader=gl.createShader(type);if(!shader)throw Error('shader unavailable');
   gl.shaderSource(shader,source);gl.compileShader(shader);
   if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error('shader compile failed');
   return shader;
  };
  const program=gl.createProgram();if(!program)throw Error('program unavailable');
  gl.attachShader(program,compile(gl.VERTEX_SHADER,vertexSrc));gl.attachShader(program,compile(gl.FRAGMENT_SHADER,fragmentSrc));gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('shader link failed');
  gl.useProgram(program);
  const buf=gl.createBuffer(),texture=gl.createTexture();
  if(!buf||!texture)throw Error('GPU resource unavailable');
  gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
  const pos=gl.getAttribLocation(program,'pos');gl.enableVertexAttribArray(pos);gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.uniform1i(gl.getUniformLocation(program,'frame'),0);
  canvas.addEventListener('webglcontextlost',()=>{keyer=false;});
  return keyer={canvas,gl,texture,topFeather:gl.getUniformLocation(program,'topFeather')};
 }catch{keyer=false;return undefined;}
}
export function keyGrokFrame(video:HTMLVideoElement):HTMLCanvasElement|undefined{
 const k=getKeyer();if(!k)return undefined;
 if(video.readyState<2||video.seeking||video.videoWidth<1||video.videoHeight<1)return k.lastVideo===video?k.canvas:undefined;
 const {canvas,gl,texture}=k;
 if(canvas.width!==video.videoWidth||canvas.height!==video.videoHeight){canvas.width=video.videoWidth;canvas.height=video.videoHeight;k.lastVideo=undefined;}
 const frameTime=Math.floor(video.currentTime*24);
 if(k.lastVideo===video&&k.lastTime===frameTime)return canvas;
 try{
  gl.viewport(0,0,canvas.width,canvas.height);gl.uniform1f(k.topFeather,video.src.includes('/wall.mp4')?.26:.17);gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,video);
  gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
  if(gl.getError()!==gl.NO_ERROR)return undefined;
  k.lastVideo=video;k.lastTime=frameTime;
  return canvas;
 }catch{return undefined;}
}
type Entry={video:HTMLVideoElement;tier:GrokVideoTier;owner?:object;endAt:number;failed:boolean;lastSeek:number};
const cache=new Map<string,Entry>(),choices=new WeakMap<object,Entry|false>();
const MAX_ENTRIES=3,READY_WAIT_MS=550;

export function disposeGrokVideoCache(): void {
  for (const entry of cache.values()) {
    try {
      entry.video.pause();
      entry.video.removeAttribute('src');
      entry.video.load();
    } catch {
      // Best-effort decoder teardown.
    }
  }
  cache.clear();
  if (keyer && typeof keyer === 'object') {
    keyer.lastVideo = undefined;
    keyer.lastTime = undefined;
  }
}

export function getGrokVideoCacheSize(): number {
  return cache.size;
}

export function warmGrokVideo(key:string):Entry|undefined{
 if(typeof window==='undefined'||!getKeyer())return undefined;
 const tier=browserTier(),id=key+':'+tier;
 const present=cache.get(id);if(present){cache.delete(id);cache.set(id,present);return present;}
 // Limit active video decoders and don't evict an effect that is playing.
 const now=performance.now();
 for(const [old,e] of cache){if(cache.size<MAX_ENTRIES)break;if(e.endAt<=now||e.failed||e.video.ended){e.video.pause();e.video.removeAttribute('src');e.video.load();cache.delete(old);}}
 if(cache.size>=MAX_ENTRIES)return undefined;
 const video=document.createElement('video');
 video.muted=true;video.playsInline=true;video.preload='auto';video.disablePictureInPicture=true;
 if(!video.canPlayType('video/mp4'))return undefined;
 const entry:Entry={video,tier,endAt:0,failed:false,lastSeek:-Infinity};
 video.addEventListener('error',()=>{entry.failed=true;});
 video.src=grokVideoPath(key,tier);cache.set(id,entry);
 return entry;
}
export type GrokVideoFrame={owned:true;frame?:HTMLCanvasElement;tier?:GrokVideoTier};
/**
 * Select a source once per cast, rather than changing from the atlas to a
 * video halfway through. No await in the render loop. A late/unsupported
 * stream falls back to the existing single-primary scene.
 */
export function getGrokVideoFrame(ctx:CanvasRenderingContext2D,key:string,mark:object,elapsed:number,duration:number,reduced:boolean):GrokVideoFrame|undefined{
 if(reduced||typeof CanvasRenderingContext2D==='undefined'||!(ctx instanceof CanvasRenderingContext2D)||!getKeyer())return undefined;
 let e=choices.get(mark);
 if(e===undefined){
  const prepared=warmGrokVideo(key);
  if(!prepared||prepared.failed){choices.set(mark,false);return undefined;}
  if(prepared.video.readyState<2||!Number.isFinite(prepared.video.duration)||prepared.video.duration<=0){
   // Initial brief load window, before deciding the one stable fallback.
   if(elapsed<Math.min(READY_WAIT_MS,duration*.18))return {owned:true,tier:prepared.tier};
   choices.set(mark,false);return undefined;
  }
  e=prepared;choices.set(mark,e);
 }
 if(!e)return undefined;
 if(elapsed>=duration){if(e.owner===mark){e.video.pause();e.endAt=0;e.owner=undefined;}return {owned:true,tier:e.tier};}
 if(e.failed){choices.set(mark,false);return undefined;}
 const v=e.video,now=performance.now(),ratio=Math.max(0,Math.min(.997,elapsed/duration));
 // Repeated slot-local pillar cues may share a decoded clip; every cue
 // retains its own fade and authoritative target. Avoid competing seeks.
 if(!e.owner||e.endAt<=now||(v.ended&&e.owner!==mark)){
  e.owner=mark;e.endAt=now+Math.max(0,duration-elapsed)+120;
  try{
   v.playbackRate=Math.max(.25,Math.min(8,v.duration*1000/duration));
   const want=Math.min(v.duration-.04,ratio*v.duration);if(Math.abs(want-v.currentTime)>.075)v.currentTime=want;
   e.lastSeek=now;
   const assigned=e;void v.play().catch(()=>{assigned.failed=true;});
  }catch{e.failed=true;return undefined;}
 }else if(e.owner===mark&&!v.seeking){
  const wanted=ratio*v.duration;
  if(Math.abs(wanted-v.currentTime)>.80&&now-e.lastSeek>350){try{v.currentTime=Math.min(v.duration-.012,wanted);e.lastSeek=now;}catch{/* keep decoding the next moving frame */}}
 }
 if(v.ended)return {owned:true,tier:e.tier};
 const frame=keyGrokFrame(v);
 return {owned:true,frame,tier:e.tier};
}
