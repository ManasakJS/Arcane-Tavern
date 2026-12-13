import { beforeEach, describe, expect, it, vi } from 'vitest';
import { drawEffekseerLayer } from '../effekseerSprites';
import { drawHydraOnslaught } from '../hydraOnslaught';

vi.mock('../effekseerSprites', () => ({
  drawEffekseerLayer: vi.fn(),
  prepareEffekseerLayer: vi.fn(),
}));

const origin={x:65,y:605};
const hit={at:{x:355,y:140},guarded:false};
const guard={at:{x:411,y:202},guarded:true};
function ctx() {
  return Object.fromEntries(['save','restore','beginPath','ellipse','stroke','moveTo',
    'quadraticCurveTo','fillRect'].map(k=>[k,vi.fn()])) as unknown as CanvasRenderingContext2D;
}
const draw=vi.mocked(drawEffekseerLayer);
const layers=()=>draw.mock.calls.map(call=>call[1]);

describe('Hydra Onslaught Effekseer enhancement',()=>{
  beforeEach(()=>draw.mockClear());
  it('shows grounded particles but never an impact while the Blender heads travel',()=>{
    drawHydraOnslaught(ctx(),origin,[hit,guard],200,false,false);
    expect(layers()).toEqual(['growth']);
    expect(draw.mock.calls[0].slice(3,5)).toEqual([origin.x,origin.y-6]);
  });
  it('stamps different baked layers only at the real HP and armour contact points',()=>{
    drawHydraOnslaught(ctx(),origin,[hit,guard],500,false,true);
    expect(layers()).toEqual(['growth','grain-thorn','ward']);
    expect(draw.mock.calls[1].slice(3,5)).toEqual([hit.at.x,hit.at.y]);
    expect(draw.mock.calls[2].slice(3,5)).toEqual([guard.at.x,guard.at.y-9]);
    expect(draw.mock.calls.every(call=>call[9]===true&&call[10]===false)).toBe(true);
  });
  it('skips the baked additions for no hits and reduced motion',()=>{
    drawHydraOnslaught(ctx(),origin,[],200,false,false);
    drawHydraOnslaught(ctx(),origin,[hit,guard],200,true,false);
    expect(layers()).toEqual([]);
  });
});
