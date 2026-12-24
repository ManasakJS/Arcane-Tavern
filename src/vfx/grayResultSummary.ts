/** Outcome-only outro. Keep the text visible after the last projectile lands;
 * the effect and panel overlap briefly, then the panel gently fades away.
 * All counts are public resolution data, never private hand identities. */
export function hasGrayResultOutro(cue:{cinematic?:string}){return cue.cinematic==='grayV2'||cue.cinematic==='timeDuel'||cue.cinematic==='timeChaos';}
export type GrayResultLine = readonly [th:string,en:string];
export const GRAY_RESULT_HOLD_MS=2350;
export const GRAY_RESULT_REDUCED_HOLD_MS=2000;
export const GRAY_RESULT_OVERLAP_MS=280;
export function grayResultDuration(motion:number,reduced:boolean,lines=1){
 const hold=Math.max(reduced?GRAY_RESULT_REDUCED_HOLD_MS:GRAY_RESULT_HOLD_MS,lines*520+750);
 return motion+hold;
}
export function drawGrayResult(ctx:CanvasRenderingContext2D,lines:readonly GrayResultLine[]|undefined,elapsed:number,motion:number,reduced:boolean){
 if(!lines?.length)return;
 const start=motion-GRAY_RESULT_OVERLAP_MS,duration=grayResultDuration(motion,reduced,lines.length);
 if(elapsed<=start||elapsed>=duration)return;
 const alpha=Math.min(1,(elapsed-start)/GRAY_RESULT_OVERLAP_MS,(duration-elapsed)/450);
 const en=typeof document!=='undefined'&&document.documentElement.lang==='en';
 const vw=ctx.canvas?.clientWidth||ctx.canvas?.width||960,vh=ctx.canvas?.clientHeight||ctx.canvas?.height||540;
 const width=Math.min(vw-24,560),font=Math.max(12,Math.min(19,width/29,vh/(lines.length+3)/1.6));
 const spacing=font*1.48,height=spacing*(lines.length+1)+font*1.55;
 const x=(vw-width)/2,y=Math.max(12,(vh-height)/2);
 ctx.save();ctx.globalAlpha=alpha;
 const panel=ctx.createLinearGradient(x,y,x,y+height);
 panel.addColorStop(0,'#182943f5');panel.addColorStop(1,'#081322f5');
 ctx.fillStyle=panel;ctx.strokeStyle='#d8b979';ctx.lineWidth=1.5;
 ctx.shadowColor='#071020';ctx.shadowBlur=12;
 ctx.beginPath();ctx.roundRect(x,y,width,height,12);ctx.fill();ctx.stroke();ctx.shadowBlur=0;
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#f2d39a';ctx.font=`bold ${font*1.16}px sans-serif`;
 ctx.fillText(en?'SPELL RESULT':'สรุปผลการใช้งาน',vw/2,y+font*1.65,width-20);
 ctx.strokeStyle='#b8935e88';ctx.beginPath();ctx.moveTo(x+14,y+font*2.55);ctx.lineTo(x+width-14,y+font*2.55);ctx.stroke();
 ctx.font=`600 ${font}px sans-serif`;ctx.fillStyle='#edf6ff';
 lines.forEach((line,i)=>ctx.fillText(line[en?1:0],vw/2,y+font*3.38+i*spacing,width-25));
 ctx.restore();
}
