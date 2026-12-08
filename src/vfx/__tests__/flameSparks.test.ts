import { describe, expect, it, vi } from 'vitest';
import { drawFlameBurst, drawFlameImpact, drawFlameRing, drawFlameSprite, getFlameSpark } from '../flameSparks';

describe('directed flame sparks', () => {
  it('aims its leading spark at any target angle without changing timing', () => {
    const origin={x:120,y:180};
    for(const [dx,dy] of [[160,0],[-160,0],[0,160],[0,-160],[100,-110],[-100,110]]){
      const aim={x:origin.x+dx,y:origin.y+dy};
      expect(getFlameSpark(origin,aim,0,190).x).toBeCloseTo(aim.x);
      expect(getFlameSpark(origin,aim,0,190).y).toBeCloseTo(aim.y);
      const mid=getFlameSpark(origin,aim,0,95);
      const progress=((mid.x-origin.x)*dx+(mid.y-origin.y)*dy)/(dx*dx+dy*dy);
      expect(progress).toBeGreaterThan(0);
      expect(progress).toBeLessThan(1);
    }
  });
  it('rotates the same artwork toward all eight headings and meets the target', () => {
    const art={naturalWidth:448,naturalHeight:158} as HTMLImageElement;
    const from={x:20,y:30};
    for(let i=0;i<8;i++){
      const angle=i*Math.PI/4-Math.PI/2;
      const to={x:from.x+Math.cos(angle)*200,y:from.y+Math.sin(angle)*200};
      const renderer={save:vi.fn(),restore:vi.fn(),translate:vi.fn(),rotate:vi.fn(),drawImage:vi.fn()};
      drawFlameSprite(renderer as unknown as CanvasRenderingContext2D,art,from,to,190,5,true,190);
      expect(renderer.translate).toHaveBeenCalledWith(to.x,to.y);
      expect(renderer.rotate.mock.calls[0][0]).toBeCloseTo(Math.atan2(to.y-from.y,to.x-from.x));
      expect(renderer.drawImage.mock.calls[0][0]).toBe(art);
      expect(renderer.restore).toHaveBeenCalledTimes(1);
    }
  });
  it('shows only a brief burst at impact and draws fewer tongues in low quality', () => {
    const mock={save:vi.fn(),restore:vi.fn(),rotate:vi.fn(),createLinearGradient:()=>({addColorStop:vi.fn()}),
      beginPath:vi.fn(),moveTo:vi.fn(),bezierCurveTo:vi.fn(),fill:vi.fn()};
    const ctx=mock as unknown as CanvasRenderingContext2D;
    drawFlameBurst(ctx,-1,177,false);
    drawFlameBurst(ctx,170,177,false);
    expect(mock.fill).not.toHaveBeenCalled();
    drawFlameBurst(ctx,25,177,true);
    expect(mock.fill).toHaveBeenCalledTimes(4);
    drawFlameBurst(ctx,25,177,false);
    expect(mock.fill).toHaveBeenCalledTimes(11);
    expect(mock.restore).toHaveBeenCalledTimes(11);
  });
  it('expands a circular image from the impact center and clears it after the fade', () => {
    const art={} as CanvasImageSource;
    const target={x:90,y:110};
    const mock={save:vi.fn(),restore:vi.fn(),translate:vi.fn(),rotate:vi.fn(),drawImage:vi.fn()};
    const ctx=mock as unknown as CanvasRenderingContext2D;
    drawFlameRing(ctx,art,target,-1,177);
    drawFlameRing(ctx,art,target,30,177);
    drawFlameRing(ctx,art,target,170,177);
    drawFlameRing(ctx,art,target,365,177);
    expect(mock.drawImage).toHaveBeenCalledTimes(2);
    expect(mock.translate).toHaveBeenNthCalledWith(1,90,110);
    const [,x,y,w,h]=mock.drawImage.mock.calls[1];
    expect(w).toBeGreaterThan(mock.drawImage.mock.calls[0][3]);
    expect(w).toEqual(h);
    expect(x).toEqual(-w/2);
    expect(y).toEqual(-h/2);
  });
  it('fades and safely handles identical start and target', () => {
    const origin={x:0,y:0};
    expect(getFlameSpark(origin,origin,0,0).alpha).toBe(0);
    expect(getFlameSpark(origin,origin,0,290).alpha).toBe(0);
    expect(Number.isFinite(getFlameSpark(origin,origin,5,100).angle)).toBe(true);
  });
  it('skips unloaded or zero-dimension images in drawFlameSprite and drawFlameRing', () => {
    const mock = { save: vi.fn(), restore: vi.fn(), translate: vi.fn(), rotate: vi.fn(), drawImage: vi.fn() };
    const ctx = mock as unknown as CanvasRenderingContext2D;
    const from = { x: 20, y: 30 };
    const to = { x: 180, y: 90 };

    drawFlameSprite(ctx, { complete: false, naturalWidth: 448, naturalHeight: 158 } as HTMLImageElement, from, to, 190, 5, false, 190);
    drawFlameSprite(ctx, { complete: true, naturalWidth: 0, naturalHeight: 0 } as HTMLImageElement, from, to, 190, 5, false, 190);
    drawFlameRing(ctx, { complete: false, naturalWidth: 128, naturalHeight: 128 } as unknown as CanvasImageSource, to, 40, 160);
    drawFlameRing(ctx, { complete: true, naturalWidth: 0, naturalHeight: 128 } as unknown as CanvasImageSource, to, 40, 160);

    expect(mock.drawImage).not.toHaveBeenCalled();
  });
  it('returns early in drawFlameImpact when ms is negative or past duration', () => {
    const mock = {
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      rotate: vi.fn(),
      createRadialGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
      fillRect: vi.fn(),
      beginPath: vi.fn(),
      ellipse: vi.fn(),
      stroke: vi.fn(),
    };
    const ctx = mock as unknown as CanvasRenderingContext2D;

    drawFlameImpact(ctx, { x: 100, y: 100 }, 0, -5, 160, false);
    drawFlameImpact(ctx, { x: 100, y: 100 }, 0, 270, 160, false);

    expect(mock.save).not.toHaveBeenCalled();
    expect(mock.fillRect).not.toHaveBeenCalled();
  });
});
