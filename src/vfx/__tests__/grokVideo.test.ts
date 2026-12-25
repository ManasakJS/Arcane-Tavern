import {describe,it,expect} from 'vitest';
import {readdirSync} from 'node:fs';
import {selectGrokVideoTier,grokVideoPath} from '../grokVideo';
import {GROK_CUE_ASSETS} from '../grokMotion';
describe('adaptive Grok resolution',()=>{
 it('serves desktop HD and mobile 640 without downloading both',()=>{
  expect(selectGrokVideoTier(1920,1080)).toBe('desktop');
  expect(selectGrokVideoTier(1280,720,false,false)).toBe('desktop');
  expect(selectGrokVideoTier(390,844,true,true)).toBe('mobile');
  expect(selectGrokVideoTier(844,390,true,true)).toBe('mobile');
  expect(selectGrokVideoTier(844,390,false,true)).toBe('mobile');
  expect(grokVideoPath('meteor','desktop')).toMatch(/\/desktop\/meteor\.mp4$/);
  expect(grokVideoPath('meteor','mobile')).toMatch(/\/mobile\/meteor\.mp4$/);
 });
 it('has exactly one desktop and mobile clip for every registered Grok primary',()=>{
  const list=(tier:string)=>readdirSync('public/vfx/grok-motion/'+tier).filter(p=>p.endsWith('.mp4')).map(p=>p.replace('.mp4','')).sort();
  const desktop=list('desktop'),mobile=list('mobile');
  expect(desktop).toEqual(Object.values(GROK_CUE_ASSETS).sort());
  expect(mobile).toEqual(desktop);
 });
});
