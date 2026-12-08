import { describe, expect, it, vi } from 'vitest';
import {
  ALL_COLOR_ATTACK_COLORS,
  COLOR_ATTACK_COLORS,
  drawColorStrike,
  getColorAttackFrame,
  getColorAttackSize,
  getColorAttackStyle,
  getCreatureStrikeMotion,
} from '../colorCombat';
import { ParticleEngine } from '../particleEngine';

describe('color combat VFX', () => {
  it('maps every creature color to its own artwork, including MULTI iridescent style and colorless fallback', () => {
    const frames = COLOR_ATTACK_COLORS.map(c => getColorAttackStyle(c));
    expect(frames.map(x=>x.cell)).toEqual([0,1,2,3,4,5]);
    expect(new Set(frames.map(x=>x.kind)).size).toBe(6);
    expect(getColorAttackStyle('MULTI').kind).toBe('prismatic-surge');
    expect(getColorAttackStyle(undefined)).toBe(getColorAttackStyle('COLORLESS'));
  });
  it('lands at the resolved target along any angle and scales impact with damage across all 7 CardColors', () => {
    for (const color of ALL_COLOR_ATTACK_COLORS) {
      const from = {x:80,y:240}, to = {x:200,y:40};
      expect(getColorAttackFrame(color,from,to,190).center).toEqual(to);
      expect(getColorAttackFrame(color,from,to,670).alpha).toBe(0);
      expect(getColorAttackSize(7,false)).toBeGreaterThan(getColorAttackSize(1,false));
      expect(getColorAttackSize(7,true)).toBeLessThan(getColorAttackSize(7,false));
      const motion = getCreatureStrikeMotion(color, 120, -200, 0);
      expect(motion.x).toHaveLength(4);
      expect(motion.y).toHaveLength(4);
    }
  });
  it('removes expired strikes and clears active strikes on match reset', () => {
    const engine = new ParticleEngine();
    engine.setQuality('low');
    const fx={type:'COLOR_STRIKE',color:'BLACK',from:{x:10,y:10},to:{x:20,y:40},damage:3} as const;
    engine.spawn(fx);
    expect(engine.getActiveCount()).toBe(1);
    for (let i=0;i<20;i++) engine.step(.05,i*50);
    expect(engine.getActiveCount()).toBe(0);
    engine.spawn(fx);
    engine.spawn({type:'CLEAR_ALL'});
    expect(engine.getActiveCount()).toBe(0);
  });
  it('safely skips unloaded or zero-dimension sprite artwork without throwing or producing NaN', () => {
    const createMockCtx = () => ({
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      rotate: vi.fn(),
      beginPath: vi.fn(),
      ellipse: vi.fn(),
      stroke: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      quadraticCurveTo: vi.fn(),
      closePath: vi.fn(),
      fill: vi.fn(),
      drawImage: vi.fn(),
      lineCap: 'round' as CanvasLineCap,
      globalCompositeOperation: 'source-over' as GlobalCompositeOperation,
      globalAlpha: 1,
      shadowBlur: 0,
      shadowColor: '',
      strokeStyle: '',
      fillStyle: '',
      lineWidth: 1,
    });

    const unloaded = {
      complete: false,
      naturalWidth: 0,
      naturalHeight: 0,
      width: 0,
      height: 0,
    } as unknown as CanvasImageSource;
    const zeroDim = {
      complete: true,
      naturalWidth: 0,
      naturalHeight: 0,
      width: 0,
      height: 0,
    } as unknown as CanvasImageSource;
    const unloadedClaw = {
      complete: false,
      naturalWidth: 256,
      naturalHeight: 128,
      width: 256,
      height: 128,
    } as unknown as CanvasImageSource;

    for (const [color, art, clawArt] of [
      ['WHITE', unloaded, undefined],
      ['BLUE', zeroDim, undefined],
      ['BLACK', undefined, unloadedClaw],
    ] as const) {
      const mock = createMockCtx();
      const ctx = mock as unknown as CanvasRenderingContext2D;
      expect(() =>
        drawColorStrike(ctx, {
          color,
          from: { x: 40, y: 120 },
          to: { x: 200, y: 80 },
          damage: 3,
          ms: 210,
          light: false,
          art,
          clawArt,
        })
      ).not.toThrow();
      expect(mock.drawImage).not.toHaveBeenCalled();
      for (const call of [...mock.translate.mock.calls, ...mock.rotate.mock.calls, ...mock.ellipse.mock.calls]) {
        for (const arg of call) {
          if (typeof arg === 'number') {
            expect(Number.isFinite(arg)).toBe(true);
          }
        }
      }
    }

    const readyArt = {
      complete: true,
      naturalWidth: 300,
      naturalHeight: 200,
      width: 300,
      height: 200,
    } as unknown as CanvasImageSource;
    const readyMock = createMockCtx();
    drawColorStrike(readyMock as unknown as CanvasRenderingContext2D, {
      color: 'WHITE',
      from: { x: 40, y: 120 },
      to: { x: 200, y: 80 },
      damage: 3,
      ms: 210,
      light: false,
      art: readyArt,
    });
    expect(readyMock.drawImage).toHaveBeenCalledTimes(1);
    for (const arg of readyMock.drawImage.mock.calls[0].slice(1)) {
      expect(Number.isFinite(arg as number)).toBe(true);
    }

    // MULTI renders procedural iridescent strike without drawing mono-color atlas sprite or producing NaN
    const multiMock = createMockCtx();
    expect(() =>
      drawColorStrike(multiMock as unknown as CanvasRenderingContext2D, {
        color: 'MULTI',
        from: { x: 40, y: 120 },
        to: { x: 200, y: 80 },
        damage: 5,
        ms: 210,
        light: false,
        art: readyArt,
      })
    ).not.toThrow();
    expect(multiMock.drawImage).not.toHaveBeenCalled();
    expect(multiMock.stroke).toHaveBeenCalled();
  });
});
