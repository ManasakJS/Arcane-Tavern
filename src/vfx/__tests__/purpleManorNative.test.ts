import {expect,it} from 'vitest';
import {purpleNativeFrame} from '../purpleManorNative';
it('uses native frame coordinates across 18-frame HD pages and independent Low sheets',()=>{
  const hd={width:768,height:432,columns:3,rows:6,pages:['1','2','3']};
  const low={width:384,height:216,columns:6,rows:6,pages:['1','2']};
  expect(purpleNativeFrame(17,hd)).toEqual({page:0,x:1536,y:2160,width:768,height:432});
  expect(purpleNativeFrame(18,hd)).toEqual({page:1,x:0,y:0,width:768,height:432});
  expect(purpleNativeFrame(18,low)).toEqual({page:0,x:0,y:648,width:384,height:216});
  expect(purpleNativeFrame(54,hd)).toBeUndefined();
  expect(purpleNativeFrame(-1,hd)).toBeUndefined();
});
