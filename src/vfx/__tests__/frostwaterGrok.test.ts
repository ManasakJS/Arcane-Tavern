import {describe,it,expect,vi} from 'vitest';
import type {GameEvent} from '@/engine/events';
import type {TargetRef} from '@/engine/types';
import {frostwaterGrokFrame,drawFrostwaterGrokLayer,planFrostwaterStrike,frostwaterStormLifetime,FROSTWATER_STORM_MS} from '../frostwaterSwords';

describe('Frostwater Grok hybrid',()=>{
 it('advances the transparent 24 fps atlas by elapsed milliseconds and never exceeds its bounds',()=>{
  expect(frostwaterGrokFrame(0)).toEqual({x:0,y:0,width:384,height:211});
  expect(frostwaterGrokFrame(1000)).toEqual({x:0,y:633,width:384,height:211});
  expect(frostwaterGrokFrame(99999)).toEqual({x:2688,y:1477,width:384,height:211});
 });
 it('draws one centered atlas tile but safely falls back when not loaded or motion is reduced',()=>{
  const drawImage=vi.fn(),save=vi.fn(),restore=vi.fn();
  const ctx={drawImage,save,restore,globalAlpha:1} as unknown as CanvasRenderingContext2D;
  const image={complete:true,naturalWidth:3072,naturalHeight:1688} as HTMLImageElement;
  expect(drawFrostwaterGrokLayer(ctx,undefined,{x:480,y:270},160,1000,false)).toBe(false);
  expect(drawFrostwaterGrokLayer(ctx,image,{x:480,y:270},160,1000,true)).toBe(false);
  expect(drawImage).not.toHaveBeenCalled();
  expect(drawFrostwaterGrokLayer(ctx,image,{x:480,y:270},160,1000,false)).toBe(true);
  expect(drawImage).toHaveBeenCalledTimes(1);
  const args=drawImage.mock.calls[0]!;
  expect(args.slice(1,5)).toEqual([0,633,384,211]);
  expect(args[5]+args[7]/2).toBeCloseTo(480);
  expect(args[6]+args[8]/2).toBeCloseTo(270);
  expect(save).toHaveBeenCalledTimes(1);
  expect(restore).toHaveBeenCalledTimes(1);
 });
 it('summarizes only the completed authoritative volley, including immunity and a prior same-source wave',()=>{
  const anchors={board:()=>({x:480,y:270,width:720}),hero:()=>null,target:()=>({x:300,y:200})};
  const target:TargetRef={kind:'HERO',playerId:'player'};
  const wave=(prefix:string,blocked:number)=>Array.from({length:14},(_,index)=>({type:'FROSTWATER_SWORD_STRUCK',id:prefix+index,playerId:'player',instanceId:'source',target,status:'wet',index,statusEventId:index<blocked?undefined:prefix+'s'+index} as Extract<GameEvent,{type:'FROSTWATER_SWORD_STRUCK'}>));
  const first=wave('a',0),second=wave('b',3);
  const batch:GameEvent[]=[...first,...second];
  const cues=planFrostwaterStrike(second[13]!,anchors,batch);
  const summary=cues.find(c=>c.frostwaterMark?.summary);
  expect(summary?.frostwaterMark?.summary).toEqual({attempted:14,applied:11});
  expect(frostwaterStormLifetime(summary?.frostwaterMark,false)).toBeGreaterThanOrEqual(2350);
  expect(frostwaterStormLifetime(summary?.frostwaterMark,true)).toBeGreaterThanOrEqual(2000);
  expect(frostwaterStormLifetime(undefined,false)).toBe(FROSTWATER_STORM_MS);
  expect(cues.find(c=>c.cinematic==='frostwaterSword')?.at).toEqual({x:300,y:200});
  expect(planFrostwaterStrike(second[12]!,anchors,batch).some(c=>c.frostwaterMark?.summary)).toBe(false);
 });
});
