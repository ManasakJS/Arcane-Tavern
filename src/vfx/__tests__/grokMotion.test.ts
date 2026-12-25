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
