import type { SpellCue } from './spellShowcase';
export type EffekseerLayer='meteor'|'fire'|'frost'|'water'|'lightning'|'ward'|'growth'|'restore'|'shadow'|'steel'|'clock'|'arcane'|'burst'|'smoke'|'meteor-legend-blast'|'grain-ember'|'grain-tide'|'grain-crystal'|'grain-thorn'|'grain-gold'|'grain-ash'|'grain-clock'|'named-watch'|'named-roots';
const images=new Map<EffekseerLayer,HTMLImageElement>();
const frameSize=144, columns=6,frameCount=24;
const motifs:Record<SpellCue['motif'],EffekseerLayer>={
 fire:'fire',water:'water',frost:'frost',lightning:'lightning',vine:'growth',
 shadow:'shadow',light:'restore',steel:'steel',time:'clock',arcane:'arcane',
};
export function effekseerLayerFor(cue:SpellCue):EffekseerLayer{
 if(cue.signature==='countdown')return 'clock';
 if(cue.kind==='shield'||cue.signature==='ward')return 'ward';
 if(cue.signature==='restore')return cue.motif==='vine'?'growth':'restore';
 if(cue.signature==='rift')return cue.motif==='time'?'clock':'shadow';
 if(cue.signature==='insight'&&cue.motif!=='fire')return cue.motif==='time'?'clock':'arcane';
 return motifs[cue.motif];
}
export function prepareEffekseerLayer(layer:EffekseerLayer):HTMLImageElement|undefined{
 if(typeof Image==='undefined')return;
 const previous=images.get(layer);if(previous)return previous;
 const image=new Image();image.decoding='async';
 image.src=import.meta.env.BASE_URL+'fx/effekseer/'+layer+'.webp';
 images.set(layer,image);
 return image;
}
function load(layer:EffekseerLayer){
 const image=prepareEffekseerLayer(layer);
 return image?.complete&&image.naturalWidth===frameSize*columns&&image.naturalHeight===frameSize*4?image:undefined;
}
export function effekseerFrame(t:number,compact=false){
 const frame=Math.max(0,Math.min(frameCount-1,Math.floor(t*(frameCount-1))));
 return compact?Math.floor(frame/2)*2:frame;
}
export function effekseerFrameBlend(t:number,compact:boolean,smoothFrames:boolean) {
 const progress=Math.max(0,Math.min(1,t))*(frameCount-1);
 const first=effekseerFrame(t,compact);
 const portion=!compact&&smoothFrames?progress-first:0;
 const second=Math.min(frameCount-1,first+1);
 return {first,second,portion};
}
export function drawEffekseerLayer(ctx:CanvasRenderingContext2D,layer:EffekseerLayer,t:number,
 x:number,y:number,w:number,h:number,alpha=1,rotation=0,compact=false,smoothFrames=true):boolean{
 if(t<0 || t>=1 || alpha<=.009||w<=0||h<=0)return false;
 const art=load(layer);if(!art)return false;
 const {first,second,portion}=effekseerFrameBlend(t,compact,smoothFrames);
 ctx.save();ctx.globalCompositeOperation=layer==='smoke'?'source-over':'screen';
 ctx.translate(x,y);if(rotation)ctx.rotate(rotation);
 const stamp=(frame:number,weight:number)=>{
   ctx.globalAlpha=alpha*weight;
   ctx.drawImage(art,(frame%columns)*frameSize,Math.floor(frame/columns)*frameSize,frameSize,frameSize,-w*.5,-h*.5,w,h);
 };
 // Display temporal blends on focal sprites only. Wide multi-emitter spells and
 // compact FX don't double their sprite bottleneck.
 if(portion>.085&&portion<.915&&second!==first){stamp(first,1-portion);stamp(second,portion);}
 else stamp(portion>=.915?second:first,1);
 ctx.restore();return true;
}
const cap=(t:number)=>Math.min(1,Math.max(0,t));
const smooth=(t:number)=>{const u=cap(t);return u*u*(3-2*u);};
export function spellGroundLight(kind:SpellCue['kind'], phase:number){
 const start=kind==='bolt'?.025:kind==='wave'?.16:.075;
 const time=(phase-start)/(1-start);
 return smooth(time/.19)*(1-smooth((time-.26)/.74));
}
function groundLight(ctx:CanvasRenderingContext2D,c:SpellCue,t:number,r:number,small:boolean){
 if(small)return;
 const a=spellGroundLight(c.kind,t);
 if(a<.025)return;
 const span=c.width?Math.min(c.width*.5,r*5.3):r*1.23;
 const rise=r*(c.kind==='shield'?.37:.46);
 ctx.save();ctx.globalCompositeOperation='screen';
 ctx.translate(c.at.x,c.at.y+r*.40);ctx.scale(span,rise);
 const g=ctx.createRadialGradient(0,0,0,0,0,1);
 const rgba=(hex:string,v:number)=>hex+Math.round(v*255).toString(16).padStart(2,'0');
 g.addColorStop(0,rgba(c.accent,a*.28));g.addColorStop(.28,rgba(c.glow,a*.21));
 g.addColorStop(.61,rgba(c.glow,a*.078));g.addColorStop(1,rgba(c.glow,0));
 ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
}
/** Art baked from Effekseer, projected through the same confirmed game anchors.
 * Distinct spell types move the artwork differently instead of changing its color alone. */
export function drawEffekseerCue(ctx:CanvasRenderingContext2D,cue:SpellCue,t:number,r:number,small:boolean){
 const layer=effekseerLayerFor(cue),{x,y}=cue.at;
 if(cue.kind!=='bolt')groundLight(ctx,cue,t,r,small);
 if(cue.kind==='bolt'){
   const contact=cue.motif==='lightning'?.31:.43;
   const dt=(t-contact)/(1-contact);
   if(dt<0)return false;
   groundLight(ctx,cue,dt,r,small);
   const angle=cue.from?Math.atan2(y-cue.from.y,x-cue.from.x)*.14:0;
   return drawEffekseerLayer(ctx,layer,dt,x,y,r*3.17,r*2.86,.91,angle,small);
 }
 if(cue.width&&(cue.kind==='wave'||cue.kind==='growth')){
   // Stay on the actual affected row. Advance a few staggered fronts rather than
   // stretching a single emitter across the battlefield.
   const n=small?1:3, span=Math.min(cue.width*.38,r*5.1);
   const w=Math.min(r*3.20,cue.width*(small?.76:.50));
   let justDrew=false;
   for(let i=0;i<n;i++){
     const k=n===1?0:(i/(n-1)*2-1)*1.0;
     const q=(t-i*.095)/(.86+i*.025);
     const cross=seedDir(cue.seed)*Math.min(w*.24,r*.68)*(cap(q)-.45);
     justDrew=drawEffekseerLayer(ctx,layer,q,x+k*span+cross,y-r*(cue.kind==='growth'?.36:.07),w,
       r*(cue.kind==='growth'?2.70:2.13),.86-i*.075,k*.15,small,false)||justDrew;
   }
   return justDrew;
 }
 const w=r*(cue.kind==='shield'?2.98:2.78);
 return drawEffekseerLayer(ctx,layer,t,x,y-r*(cue.kind==='shield'?.06:.20),w,w*.94,.85,
   cue.kind==='shield'?0:seedDir(cue.seed)*.14*cap(t),small);
}
const seedDir=(s:number)=>(s%2===0?1:-1);
