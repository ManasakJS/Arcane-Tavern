import { greenShiftEchoChoreography, getLegendarySummon } from '../legendarySummon';
import { describe,expect,it } from 'vitest';
import { greenLegendaryBounds, greenLegendaryFrameAt, greenLegendaryArrival, greenLegendaryCardClip,
  type NativeAtlasTier } from '../greenLegendaryNative';

describe('Green Legendary HD/mobile atlas playback',()=>{
 const tier:NativeAtlasTier={width:480,height:270,columns:4,rows:2,pages:['a.webp','b.webp','c.webp']};
 it('tracks summon/field/spell kinds without picking an unrelated asset',()=>{
   expect(greenLegendaryArrival('dec13-green-001')).toBe('turtle-arrival');
   expect(greenLegendaryArrival('dec13-green-016')).toBe('queen-arrival');
   expect(greenLegendaryArrival('dec13-green-003')).toBeUndefined();
   expect(greenLegendaryCardClip('dec13-green-012')).toBe('sanctuary-arrival');
   expect(greenLegendaryCardClip('dec11-grn-hydra-carrion-feast')).toBe('hydra-feast');
 });
 it('advances frame pages deterministically and does not overrun a shortened low tier',()=>{
   expect(greenLegendaryFrameAt(tier,0,24,24)).toEqual({page:0,x:0,y:0});
   expect(greenLegendaryFrameAt(tier,340,24,24)).toEqual({page:1,x:0,y:0});
   expect(greenLegendaryFrameAt({...tier,fps:12,frames:9},700,24,24)).toEqual({page:1,x:0,y:0});
   expect(greenLegendaryFrameAt({...tier,fps:12,frames:9},750,24,24)).toBeUndefined();
   expect(greenLegendaryFrameAt(tier,1000,24,24)).toBeUndefined();
 });
 it('uses brighter dust only on the two Green Legendary summons and fully fades form previews',()=>{
   expect(getLegendarySummon('dec13-green-001')?.greenDissolve).toBe(true);
   expect(getLegendarySummon('dec13-green-015')?.greenDissolve).toBe(true);
   expect(getLegendarySummon('dec13-purple-018')?.greenDissolve).toBe(false);
   expect(greenShiftEchoChoreography(650,2250).opacity).toBeGreaterThan(.65);
   expect(greenShiftEchoChoreography(2250,2250)).toMatchObject({fade:1,opacity:0});
 });
 it('aligns the effect pivot to the card area and keeps the frame in both mobile orientations',()=>{
   expect(greenLegendaryBounds({x:470,y:400},tier,940,830,480,270))
     .toEqual({x:230,y:216.39999999999998,w:480,h:270});
   for(const [w,h] of [[393,852],[852,393]]){
     for(const p of [{x:22,y:44},{x:w-8,y:h-26}]){
       const b=greenLegendaryBounds(p,tier,w,h,600,410)!;
       expect(b.x).toBeGreaterThanOrEqual(4);
       expect(b.y).toBeGreaterThanOrEqual(4);
       expect(b.x+b.w).toBeLessThanOrEqual(w-4);
       expect(b.y+b.h).toBeLessThanOrEqual(h-4);
     }
   }
 });
});
