import { afterEach, describe, expect, it, vi } from 'vitest';
import { drawLegendaryIntro, refreshFrame, warmLegendaryIntro, LEGENDARY_REFRESH_IDS } from '../legendaryRefresh';

afterEach(()=>vi.unstubAllGlobals());
describe('Legendary native intro layers',()=>{
  it('covers only the requested 10 Legendary spells',()=>{
    expect(LEGENDARY_REFRESH_IDS.size).toBe(10);
    expect(LEGENDARY_REFRESH_IDS.has('ex-neutral-036')).toBe(false);
    expect(LEGENDARY_REFRESH_IDS.has('glo-pdf-grn-hydra-onslaught')).toBe(false);
    expect(LEGENDARY_REFRESH_IDS.has('dec12-yellow-035')).toBe(false);
    expect(LEGENDARY_REFRESH_IDS.has('dec11-white-052')).toBe(false);
  });
  it('matches the same frame in both HD pages and low fallback',()=>{
    expect(refreshFrame(.5,[true,true])).toEqual({page:1,x:0,y:0,width:768,height:432});
    expect(refreshFrame(.5,[true,false])).toEqual({page:-1,x:0,y:648,width:384,height:216});
    expect(refreshFrame(1,[true,true])).toBeUndefined();
    expect(refreshFrame(-.01,[true,true])).toBeUndefined();
  });
  it('keeps reduced motion quiet and does not request HD on the light path',()=>{
    const loads:string[]=[];
    vi.stubGlobal('Image',class {set src(url:string){loads.push(url);}});
    warmLegendaryIntro('dec11-blue-019',false);
    expect(loads).toEqual([expect.stringContaining('dec11-blue-019/low.webp')]);
    const ctx={ drawImage:vi.fn() } as unknown as CanvasRenderingContext2D;
    expect(drawLegendaryIntro(ctx,'dec11-blue-019',.5,{x:10,y:10,w:20,h:15},true,false)).toBe(false);
    expect(ctx.drawImage).not.toHaveBeenCalled();
  });
});
