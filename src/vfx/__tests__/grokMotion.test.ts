import {describe,it,expect} from 'vitest';
import {grokMotionFrame} from '../grokMotion';
describe('Grok hybrid motion',()=>{
 it('keeps advancing decoded frame indices throughout the opacity fade',()=>{
  const life=4200;
  const frames=Array.from({length:28},(_,i)=>grokMotionFrame(3024+i*40,life)!);
  expect(frames.every(Boolean)).toBe(true);
  expect(frames.every((f,i)=>i===0||f.index>=frames[i-1].index)).toBe(true);
  expect(new Set(frames.map(f=>f.index)).size).toBeGreaterThanOrEqual(22);
  expect(frames[frames.length-1]!.alpha).toBeLessThan(.05);
 });
 it('does not clamp or hold the final frame',()=>{
  expect(grokMotionFrame(4200,4200)).toBeNull();
  expect(grokMotionFrame(-1,4200)).toBeNull();
  expect(grokMotionFrame(0,0)).toBeNull();
  expect(grokMotionFrame(NaN,4200)).toBeNull();
 });
 it('uses valid 320 by 180 tiles in the motion atlas',()=>{
  for(let i=0;i<90;i++){
   const f=grokMotionFrame(i+.1,90)!;
   expect(f.index).toBe(i);
   expect(f.x).toBeLessThanOrEqual(2880);
   expect(f.y).toBeLessThanOrEqual(1440);
  }
 });
});

import {vi} from 'vitest';
import {drawGrokPrimary,warmGrokMotion,GROK_CUE_ASSETS,fitGrokScene} from '../grokMotion';
describe('single primary cinematic ownership',()=>{
 it('never resurrects the old art after the selected animation fades or its atlas is evicted',()=>{
  class ReadyImage {complete=true;naturalWidth=3200;naturalHeight=1620;src='';decoding='';}
  vi.stubGlobal('Image',ReadyImage);
  try{
   const drawImage=vi.fn(),ctx={globalAlpha:1,drawImage,save:vi.fn(),restore:vi.fn()} as unknown as CanvasRenderingContext2D;
   const mark={},at={x:250,y:150};
   expect(drawGrokPrimary(ctx,'garden',at,500,400,3000,false,mark)).toBe(true);
   expect(drawImage).toHaveBeenCalledTimes(1);
   for(const key of ['retreat','selection','sword','necro'])warmGrokMotion(key);
   expect(drawGrokPrimary(ctx,'garden',at,500,2500,3000,false,mark)).toBe(true);
   expect(drawImage).toHaveBeenCalledTimes(2);
   expect(drawGrokPrimary(ctx,'garden',at,500,3000,3000,false,mark)).toBe(true);
   expect(drawImage).toHaveBeenCalledTimes(2);
  }finally{vi.unstubAllGlobals();}
 });
 it('does not switch a cast from native fallback to Grok mid-animation',()=>{
  class SlowImage {complete=false;naturalWidth=0;naturalHeight=0;src='';decoding='';}
  vi.stubGlobal('Image',SlowImage);
  try{
   const drawImage=vi.fn(),ctx={globalAlpha:1,drawImage,save:vi.fn(),restore:vi.fn()} as unknown as CanvasRenderingContext2D;
   const mark={},at={x:250,y:150};
   const img=warmGrokMotion('castle')!;
   expect(drawGrokPrimary(ctx,'castle',at,500,400,3000,false,mark)).toBe(false);
   Object.assign(img,{complete:true,naturalWidth:3200,naturalHeight:1620});
   expect(drawGrokPrimary(ctx,'castle',at,500,800,3000,false,mark)).toBe(false);
   expect(drawImage).not.toHaveBeenCalled();
  }finally{vi.unstubAllGlobals();}
 });
});

it('registers every one of the 52 motion atlases exactly once',()=>{
 const keys=Object.keys(import.meta.glob('../grok-motion/*.webp')).map(p=>p.split('/').pop()!.replace('.webp',''));
 expect(keys).toHaveLength(52);
 expect(Object.values(GROK_CUE_ASSETS).sort()).toEqual(keys.sort());
});

it('fits primary cinematics within canvas safe margins, including DPR and translated contexts',()=>{
 const ctx={canvas:{width:720,height:1280},getTransform:()=>({a:2,b:0,c:0,d:2,e:40,f:100})} as unknown as CanvasRenderingContext2D;
 const scene=fitGrokScene(ctx,{x:10,y:8},480,270);
 const left=2*(scene.at.x-scene.width/2)+40,top=2*(scene.at.y-scene.height/2)+100;
 expect(left).toBeGreaterThanOrEqual(17.99);expect(top).toBeGreaterThanOrEqual(17.99);
 expect(2*(scene.at.x+scene.width/2)+40).toBeLessThanOrEqual(702.01);
 const target=fitGrokScene(ctx,{x:80,y:160},480,270,true);
 expect(target.at).toEqual({x:80,y:160});expect(target.width).toBeLessThan(480);
});
